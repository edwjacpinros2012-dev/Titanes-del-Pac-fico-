import type {
  AlliancePerk,
  CustomKaijuBlueprint,
  CustomMissionRecord,
  JaegerId,
  JaegerModuleSlot,
  ResourceKey,
  Shop3dCatalogItem,
  TitanesSystems
} from './game-systems';
import {
  JAEGERS,
  JAEGER_MODULE_CATALOG,
  BUILDING_CATALOG,
  RESOURCE_LABELS,
  SHOP_3D_CATALOG,
  TECH_TREE,
  PILOT_PAIRS,
  SHATTERDOME_OPS,
  MARKET_PRICES,
  getMissionDefinition,
  getMissionScenario,
  getConstructionPhaseInfo
} from './game-systems';
import { BASE_NPC_DEFINITIONS, BUILDER_BOT_DEFINITIONS, type AssignmentFacility } from './scene/npcAndBotsManager';
import type { JaegerFinishId } from './scene/jaegerBuilder';
import type { KaijuArchetype } from './scene/kaijuBuilder';
import {
  evaluateWorldDiagnostics,
  interpretLocalCommand,
  TITAN_CORE_ROLE_META,
  type JaegerArmStyle,
  type JaegerHeadStyle,
  type JaegerLegStyle,
  type JaegerModularVisual3d,
  type JaegerTorsoStyle,
  type TitanCoreCreationKind,
  type TitanCoreRole
} from './titan-core/titanCoreEngine';
import { musicEngine, type MusicTrackId } from './scene/musicEngine';
import { sfx } from './scene/audioSfx';
import { onlineClient, type ChatChannel, type OnlineAllianceSummary, type OnlineChatMessage } from './online/supabaseClient';
import { platformController, detectDeviceCapabilities } from './platform/pwaAndPlatform';
import { fetchWithTimeout } from './platform/safeFetch';

export interface PanelCallbacks {
  onJaegerSelected?: (id: JaegerId) => void;
  onJaegerFinishChanged?: (finish: JaegerFinishId) => void;
  onBuildingUpgraded?: (id: string) => void;
  onMissionDeploy?: (missionId: number) => void;
  onDeployCustomMission?: (mission: CustomMissionRecord) => void;
  onDeployWaveDefense?: () => void;
  onPreviewModularJaeger?: (modular: JaegerModularVisual3d) => void;
  onUseItem?: (item: 'repairKit' | 'armorParts' | 'researchData') => string;
  onCameraPreset?: (mode: 'combat' | 'hangar' | 'coast' | 'explore' | 'heli' | 'build') => void;
  onToggleHangarSpin?: () => boolean;
  onQualityChange?: (quality: 'auto' | 'high' | 'medium' | 'eco') => void;
  onSpawnCustomKaiju?: (blueprint: CustomKaijuBlueprint) => void;
  onDirectorUpdated?: (healNow?: boolean) => void;
  onBuildRecommendedStructure?: (
    kind: 'turret_laser' | 'turret_missile' | 'shield_gen' | 'repair_bay' | 'extractor_alloy' | 'reactor_energy'
  ) => void;
}

export interface PanelHandle {
  openPanel: (which: string, subTab?: string) => void;
  closePanel: () => void;
  refreshIfOpen: () => void;
}

const ARCHIPELAGO_COORDS: Array<{ x: number; y: number }> = [
  { x: 46, y: 122 },
  { x: 96, y: 108 },
  { x: 142, y: 124 },
  { x: 184, y: 88 },
  { x: 235, y: 74 },
  { x: 278, y: 102 },
  { x: 325, y: 66 },
  { x: 374, y: 86 },
  { x: 416, y: 118 },
  { x: 468, y: 92 },
  { x: 515, y: 68 },
  { x: 562, y: 105 }
];

const ITEM_ICONS = {
  repairKit: `<svg class="tp-item-icon" viewBox="0 0 64 64" aria-hidden="true"><rect x="10" y="18" width="44" height="32" rx="3" fill="#0d2534" stroke="#5fe6ff" stroke-width="2.5"/><path d="M24 18v-5h16v5" fill="none" stroke="#ffb36d" stroke-width="2.5"/><path d="M32 25v18M23 34h18" stroke="#5fe6ff" stroke-width="3.2"/></svg>`,
  armorParts: `<svg class="tp-item-icon" viewBox="0 0 64 64" aria-hidden="true"><polygon points="32,8 52,18 48,42 32,56 16,42 12,18" fill="#102938" stroke="#ffb36d" stroke-width="2.5"/><polygon points="32,16 44,23 41,38 32,46 23,38 20,23" fill="none" stroke="#5fe6ff" stroke-width="2"/></svg>`,
  researchData: `<svg class="tp-item-icon" viewBox="0 0 64 64" aria-hidden="true"><circle cx="32" cy="32" r="20" fill="#0d2331" stroke="#5fe6ff" stroke-width="2.5"/><circle cx="32" cy="32" r="9" fill="#17495e" stroke="#ffb36d" stroke-width="2"/><path d="M32 12v8M32 44v8M12 32h8M44 32h8" stroke="#5fe6ff" stroke-width="2.2"/></svg>`,
  audioCore: `<svg class="tp-item-icon" viewBox="0 0 64 64" aria-hidden="true"><rect x="12" y="14" width="40" height="36" rx="4" fill="#0d2331" stroke="#5fe6ff" stroke-width="2.5"/><path d="M20 38V26m6 15V22m6 18V20m6 15V25m6 12V28" stroke="#ffb36d" stroke-width="3" stroke-linecap="round"/></svg>`
};

function fmtCost(cost: Partial<Record<ResourceKey, number>>): string {
  return Object.entries(cost)
    .map(([k, v]) => `${v} ${(RESOURCE_LABELS[k as ResourceKey] || k).toUpperCase()}`)
    .join(' · ');
}

function renderArchipelagoMap(systems: TitanesSystems, pageStart: number): string {
  const pathPoints = ARCHIPELAGO_COORDS.map(n => `${n.x},${n.y}`).join(' ');
  const pins = ARCHIPELAGO_COORDS.map((coord, idx) => {
    const id = pageStart + idx;
    const st = systems.missionStatus(id);
    const scen = getMissionScenario(id);
    const fill = st.completed ? '#3de8b0' : st.unlocked ? '#ffb36d' : '#ff4d36';
    const cls = st.unlocked ? 'tp-map-pin clickable' : 'tp-map-pin locked';
    const radius = scen.isBoss ? 8.5 : 6.5;
    return `<g class="${cls}" data-map-mission="${id}" style="cursor:${st.unlocked ? 'pointer' : 'not-allowed'}">
      ${st.current ? `<circle cx="${coord.x}" cy="${coord.y}" r="14" fill="none" stroke="#5fe8ff" stroke-width="1.5" stroke-dasharray="3 3"/>` : ''}
      <circle cx="${coord.x}" cy="${coord.y}" r="${radius}" fill="${fill}" stroke="#06141f" stroke-width="2"/>
      <text x="${coord.x}" y="${coord.y - 12}" text-anchor="middle" fill="#bfefff" font-size="9" font-family="Rajdhani,sans-serif" font-weight="700">N${id}</text>
    </g>`;
  }).join('');

  return `<div class="tp-map-box">
    <div class="tp-map-head"><span>MAPA TÁCTICO DEL ARCHIPIÉLAGO · NIVELES ${pageStart}–${pageStart + 11}</span><span>VERDE: COMPLETADO · ÁMBAR: ACTIVO · ROJO: BRECHA</span></div>
    <svg viewBox="0 0 610 170" class="tp-map-svg" role="img" aria-label="Mapa costero de sectores de misión">
      <defs>
        <pattern id="tp-grid" width="24" height="24" patternUnits="userSpaceOnUse">
          <path d="M 24 0 L 0 0 0 24" fill="none" stroke="rgba(85,220,245,0.12)" stroke-width="1"/>
        </pattern>
      </defs>
      <rect width="610" height="170" fill="#061522"/>
      <rect width="610" height="170" fill="url(#tp-grid)"/>
      <path d="M18,140 Q70,88 135,105 T260,82 T395,100 T525,74 L585,120 L585,158 L18,158 Z" fill="#102a3a" stroke="#2c677d" stroke-width="1.5"/>
      <path d="M210,34 Q275,18 345,42 T480,35 L495,58 L205,54 Z" fill="#0d2332" stroke="#265466" stroke-width="1"/>
      <polyline points="${pathPoints}" fill="none" stroke="#47d8f2" stroke-width="1.6" stroke-dasharray="5 4" opacity="0.72"/>
      ${pins}
    </svg>
  </div>`;
}

export function mountGamePanels(systems: TitanesSystems, callbacks: PanelCallbacks = {}): PanelHandle {
  const existing = document.getElementById('titan-panels');
  if (existing) existing.remove();

  const host = document.createElement('div');
  host.id = 'titan-panels';
  host.innerHTML = `
    <nav class="tp-nav">
      <button data-panel="missions">CAMPAÑA</button>
      <button data-panel="hangar">HANGAR</button>
      <button data-panel="base">BASE Y NPC</button>
      <button data-panel="build">OBRAS</button>
      <button data-panel="upgrades">I+D / PILOTOS</button>
      <button data-panel="shop">TIENDA 3D</button>
      <button data-panel="alliance">ALIANZA</button>
      <button data-panel="rewards">LOGROS</button>
      <button data-panel="admin">DIRECTOR</button>
    </nav>
    <section class="tp-window" aria-live="polite"><button class="tp-close" aria-label="Cerrar panel">×</button><div class="tp-content"></div></section>`;
  document.body.appendChild(host);

  const windowEl = host.querySelector('.tp-window') as HTMLElement;
  const content = host.querySelector('.tp-content') as HTMLElement;

  let activePanel = '';
  let activeShopTab = 'store3d';
  let activeUpgradeTab = 'combat';
  let activeMissionTab = 'campaign';
  let missionPageStart = 1;
  let activeCommsTab: 'tactical' | 'global' | 'alliance' | 'register' = 'tactical';
  let activeAdminTab: 'core' | 'create' | 'evolve' | 'registry' | 'control' = 'core';
  let adminStatusMsg = '';
  let adminJsonDraft = '';
  let aiPromptDraft = '';
  let aiKindDraft: TitanCoreCreationKind = 'building';
  let aiStatusFetched = false;
  let aiBackendInfo: { geminiConfigured: boolean; model?: string; status?: string } = {
    geminiConfigured: false,
    status: 'Verificando enlace IA...'
  };
  let authMode: 'login' | 'signup' = 'login';
  let chatDraft = '';
  let inspectedShopItemId = '';
  let onlineAlliances: OnlineAllianceSummary[] = [];
  let onlineMessages: OnlineChatMessage[] = [];
  let onlineChatChannel: ChatChannel = 'global';
  let onlineStatusMsg = '';
  let realtimeAttached = false;

  const shopModelIcon = (modelType: Shop3dCatalogItem['modelType']): string => {
    if (modelType === 'arc_core') return ITEM_ICONS.researchData;
    if (modelType === 'titanium_plate' || modelType === 'emblem') return ITEM_ICONS.armorParts;
    if (modelType === 'sensor') return ITEM_ICONS.audioCore;
    return ITEM_ICONS.repairKit;
  };

  const close = () => {
    windowEl.classList.remove('open');
    activePanel = '';
    host.querySelectorAll('.tp-nav button').forEach(b => b.classList.remove('active'));
  };

  host.querySelector('.tp-close')?.addEventListener('click', close);
  host.querySelectorAll('[data-panel]').forEach(btn =>
    btn.addEventListener('click', () => {
      const target = btn.getAttribute('data-panel') || 'base';
      if (target === 'hangar') callbacks.onCameraPreset?.('hangar');
      render(target);
    })
  );

  function render(which: string, subTab?: string) {
    activePanel = which;
    if (which === 'shop' && subTab) activeShopTab = subTab;
    if (which === 'upgrades' && subTab) activeUpgradeTab = subTab;
    if (which === 'missions' && subTab) activeMissionTab = subTab;
    if (which === 'alliance' && (subTab === 'tactical' || subTab === 'global' || subTab === 'alliance' || subTab === 'register')) {
      activeCommsTab = subTab;
      if (subTab === 'global' || subTab === 'alliance') onlineChatChannel = subTab;
    }
    if (which === 'admin' && (subTab === 'core' || subTab === 'create' || subTab === 'evolve' || subTab === 'registry' || subTab === 'control')) {
      activeAdminTab = subTab;
    }

    windowEl.classList.add('open');
    host.querySelectorAll('.tp-nav button').forEach(b => {
      const isAct = b.getAttribute('data-panel') === which;
      b.classList.toggle('active', isAct);
      if (isAct) (b as HTMLElement).scrollIntoView?.({ inline: 'center', block: 'nearest' });
    });

    systems.tickBuilderTasks();
    systems.tickJaegerModuleTasks();
    systems.tickShipments();

    const s = systems.snapshot();
    const baseLevel = systems.getBaseLevel();
    const unlockedBots = systems.getUnlockedBotIds();
    const cap = systems.storageCapacity();
    const rates = systems.productionRates();
    const res = `<div class="tp-res"><span>▰ ALEACIÓN <b>${s.resources.alloy}</b></span><span>◈ ENERGÍA <b>${s.resources.energy}</b></span><span>⚙ COMP. <b>${s.resources.components}</b></span><span>🧱 MAT. <b>${s.resources.materials}</b></span><span>⌖ DATOS <b>${s.resources.research}</b></span><span>₡ CRÉDITOS <b>${s.resources.credits}</b></span></div><p class="tp-storage">BASE NV.${baseLevel} · ALMACÉN ${cap.toLocaleString('es-ES')} · PROD/H: +${rates.alloy} AL · +${rates.energy} EN · +${rates.credits} CR · CIVILES: ${s.civiliansRescued} · XP: ${s.xp}</p>`;

    if (which === 'base') {
      const stats = systems.combatStats();
      const stationOpts: Array<{ id: AssignmentFacility; label: string }> = [
        { id: 'hangar', label: 'Hangar' },
        { id: 'workshop', label: 'Taller' },
        { id: 'research', label: 'Investigación' },
        { id: 'comms', label: 'Comunicaciones' },
        { id: 'medical', label: 'Médico' },
        { id: 'patrol', label: 'Patrulla' }
      ];
      const roadmap = [
        { lvl: 1, label: 'Campamento Inicial + Tienda Nv.1 + 2 Bots' },
        { lvl: 2, label: 'GOLIATH-03 + Dormitorios + Entrenamiento' },
        { lvl: 3, label: 'Tienda Expandida + Comedor + Médico + Puerto' },
        { lvl: 4, label: 'Lab. I+D + Academia Drift + Antenas' },
        { lvl: 5, label: 'Hangar Secundario + Escuadrón Avanzado' },
        { lvl: 6, label: 'Baterías Pesadas de Defensa Costera' }
      ];
      content.innerHTML =
        res +
        `<small>PPDC / SHATTERDOME</small><h2>BASE NIVEL ${baseLevel} Y COMUNIDAD</h2>
        <div class="tp-roadmap">${roadmap
          .map(
            r => `<div class="${baseLevel >= r.lvl ? 'unlocked' : ''}"><b>BASE NV.${r.lvl} ${baseLevel >= r.lvl ? '✔' : '🔒'}</b><span>${r.label}</span></div>`
          )
          .join('')}</div>
        <div class="tp-grid">
          <article><b>Centro de mando</b><span>Operaciones y coordinación global</span><strong>NIVEL ${baseLevel}</strong></article>
          <article><b>Hangar principal</b><span>${JAEGERS[s.selectedJaeger].label} · Nv.${s.jaegerLevels[s.selectedJaeger] || 1} · Mant. ${stats.maintenance}%</span><strong>ARMADURA ${stats.maxArmor} · DAÑO ${stats.attackDamage}</strong></article>
          <article><b>Reactor de arco</b><span>Regeneración de energía en combate</span><strong>NIVEL ${s.buildings.reactor || 1} · +${stats.energyRegen.toFixed(1)}/s</strong></article>
          <article><b>Comunidad y Refugio</b><span>Civiles, familias y personal operativo</span><strong>${s.civiliansRescued} RESCATADOS</strong></article>
        </div>
        <div class="tp-actions">
          <button data-up="defense">REFORZAR PERÍMETRO</button>
          <button id="tp-production">RECLAMAR PRODUCCIÓN</button>
          <button id="tp-explore-btn">EXPLORAR BASE EN 3D</button>
        </div>
        <h3>PERSONAL DEL SHATTERDOME (${BASE_NPC_DEFINITIONS.length} ESPECIALISTAS)</h3>
        <div class="tp-grid">${BASE_NPC_DEFINITIONS.map(npc => {
          const cur = s.npcAssignments[npc.id] || npc.defaultStation;
          return `<article><b>${npc.name}</b><span>${npc.profession} · ${npc.bonusLabel}</span><small class="tp-cost">"${npc.dialogue}"</small><select class="tp-select" data-npc-assign="${npc.id}">${stationOpts
            .map(o => `<option value="${o.id}" ${cur === o.id ? 'selected' : ''}>Puesto: ${o.label}</option>`)
            .join('')}</select></article>`;
        }).join('')}</div>
        <p class="tp-note" id="tp-msg">Construye o mejora instalaciones en OBRAS para subir el Nivel de Base y expandir el mundo 3D.</p>`;

      content.querySelectorAll('[data-up]').forEach(b =>
        b.addEventListener('click', () => {
          const r = systems.upgrade(b.getAttribute('data-up') as 'defense' | 'reactor' | 'training');
          if (r.ok) callbacks.onBuildingUpgraded?.('command');
          render('base');
          const notice = content.querySelector('#tp-msg');
          if (notice) notice.textContent = r.ok ? 'Perímetro reforzado. Nivel ' + r.level : 'Faltan recursos.';
        })
      );
      content.querySelector('#tp-production')?.addEventListener('click', () => {
        const result = systems.collectProduction();
        render('base');
        const notice = content.querySelector('#tp-msg');
        if (notice)
          notice.textContent = result.ok
            ? `Producción cobrada: +${result.reward.alloy} aleación, +${result.reward.energy} energía, +${result.reward.credits} créditos.`
            : result.reason || 'Sin producción acumulada aún.';
      });
      content.querySelector('#tp-explore-btn')?.addEventListener('click', () => {
        close();
        callbacks.onCameraPreset?.('explore');
      });
      content.querySelectorAll('[data-npc-assign]').forEach(sel =>
        sel.addEventListener('change', () => {
          const npcId = sel.getAttribute('data-npc-assign') || '';
          const station = (sel as HTMLSelectElement).value as AssignmentFacility;
          if (systems.assignNpc(npcId, station)) {
            callbacks.onJaegerSelected?.(s.selectedJaeger);
            render('base');
            const notice = content.querySelector('#tp-msg');
            if (notice) notice.textContent = 'Especialista reasignado en el Shatterdome 3D.';
          }
        })
      );
    } else if (which === 'build') {
      const activeTasks = s.builderTasks;
      const now = Date.now();
      content.innerHTML =
        res +
        `<small>INGENIERÍA PPDC / CONSTRUCCIÓN EN 7 FASES</small><h2>OBRAS Y ROBOTS CONSTRUCTORES</h2>
        <p>Base Nivel ${baseLevel}: asigna cuadrillas para construir en 7 fases visibles en tiempo real sobre el terreno 3D.</p>
        <div class="tp-grid">${BUILDER_BOT_DEFINITIONS.map(bot => {
          const unlocked = unlockedBots.includes(bot.id);
          const task = activeTasks.find(t => t.botId === bot.id);
          const prog01 = task ? Math.min(1, Math.max(0, (now - task.startedAt) / task.durationMs)) : 0;
          const phase = task ? getConstructionPhaseInfo(prog01) : null;
          return `<article class="${!unlocked ? 'locked' : ''}"><b>${bot.name}</b><span>${bot.specialty}</span><strong>${
            !unlocked
              ? 'BLOQUEADO · REQUIERE BASE NV.2'
              : task && phase
                ? `${phase.label} (${phase.pct}%)`
                : 'DISPONIBLE EN BAHÍA'
          }</strong>${task && phase ? `<div class="tp-phase-bar"><b style="width:${phase.pct}%"></b></div><small class="tp-cost">${task.label}</small>` : ''}${
            !unlocked
              ? `<button disabled>REQUIERE BASE NV.2</button>`
              : task
                ? `<button data-cancel-bot="${task.id}">CANCELAR (75% REEMBOLSO)</button>`
                : `<div class="tp-actions"><button data-bot-task="${bot.id}:jaeger:maintain_jaeger">MANTENER JAEGER</button><button data-bot-task="${bot.id}:workshop:transport">CARGA LOGÍSTICA</button></div>`
          }</article>`;
        }).join('')}</div>
        <div class="tp-grid tp-build-grid">${BUILDING_CATALOG.map(entry => {
          const level = s.buildings[entry.id] || 0;
          const reqLocked = baseLevel < entry.unlockBaseLevel;
          const activeTask = activeTasks.find(t => t.targetBuilding === entry.id);
          const activePhase = activeTask
            ? getConstructionPhaseInfo(Math.min(1, Math.max(0, (now - activeTask.startedAt) / activeTask.durationMs)))
            : null;
          const costMap = systems.getBuildingUpgradeCost(entry.id);
          const freeUnlockedBot = BUILDER_BOT_DEFINITIONS.some(
            bot => unlockedBots.includes(bot.id) && !activeTasks.some(t => t.botId === bot.id)
          );
          return `<article class="${reqLocked ? 'locked' : ''}"><b>${entry.name}</b><span>${entry.shortDesc} ${entry.roleDesc}</span><div class="tp-badge-row"><span class="tp-badge ${reqLocked ? 'warn' : 'ok'}">${reqLocked ? `REQUIERE BASE NV.${entry.unlockBaseLevel}` : level === 0 ? 'SOLAR EN TERRENO' : `NIVEL ${level}${level >= 8 ? ' · MAESTRÍA' : ''}`}</span>${activePhase ? `<span class="tp-badge">${activePhase.label}</span>` : ''}</div><small class="tp-cost">COSTE: ${fmtCost(costMap)}</small><div class="tp-actions"><button data-build="${entry.id}" ${reqLocked || activeTask ? 'disabled' : ''}>${level === 0 ? 'CONSTRUIR YA' : `MEJORAR NV.${level + 1}`}</button><button data-bot-upgrade="${entry.id}" ${reqLocked || activeTask || !freeUnlockedBot ? 'disabled' : ''}>${activeTask ? 'EN OBRA 7 FASES' : 'OBRA 7 FASES (BOT)'}</button></div></article>`;
        }).join('')}</div>
        <p class="tp-note" id="tp-msg">Los robots transportan cargas y completan las 7 fases visibles directamente sobre el solar 3D.</p>`;

      content.querySelectorAll('[data-build]').forEach(b =>
        b.addEventListener('click', () => {
          const id = b.getAttribute('data-build') as keyof typeof s.buildings;
          const result = systems.upgradeBuilding(id);
          if (result.ok) callbacks.onBuildingUpgraded?.(id);
          render('build');
          const msg = content.querySelector('#tp-msg');
          if (msg) msg.textContent = result.ok ? `Instalación actualizada al nivel ${result.level}. Base Nv.${systems.getBaseLevel()}.` : result.reason || 'Error.';
        })
      );
      content.querySelectorAll('[data-bot-task]').forEach(b =>
        b.addEventListener('click', () => {
          const [botId, target, action] = (b.getAttribute('data-bot-task') || '').split(':');
          const resTask = systems.startBuilderTask(
            botId as 'atlas' | 'hephaestus' | 'goliath',
            target as keyof typeof s.buildings | 'jaeger',
            action as 'maintain_jaeger' | 'transport'
          );
          render('build');
          const msg = content.querySelector('#tp-msg');
          if (msg) msg.textContent = resTask.ok ? `${botId.toUpperCase()} en ruta.` : resTask.reason || 'Error.';
        })
      );
      content.querySelectorAll('[data-bot-upgrade]').forEach(b =>
        b.addEventListener('click', () => {
          const bId = b.getAttribute('data-bot-upgrade') as keyof typeof s.buildings;
          const freeBot = BUILDER_BOT_DEFINITIONS.find(
            bot => unlockedBots.includes(bot.id) && !s.builderTasks.some(t => t.botId === bot.id)
          );
          if (!freeBot) {
            const msg = content.querySelector('#tp-msg');
            if (msg) msg.textContent = 'Todos los robots desbloqueados están ocupados.';
            return;
          }
          const resTask = systems.startBuilderTask(freeBot.id, bId, 'upgrade');
          if (resTask.ok) callbacks.onBuildingUpgraded?.(bId);
          render('build');
          const msg = content.querySelector('#tp-msg');
          if (msg) msg.textContent = resTask.ok ? `${freeBot.name} inició construcción en 7 fases de ${bId}.` : resTask.reason || 'Error.';
        })
      );
      content.querySelectorAll('[data-cancel-bot]').forEach(b =>
        b.addEventListener('click', () => {
          systems.cancelBuilderTask(b.getAttribute('data-cancel-bot') || '');
          callbacks.onBuildingUpgraded?.('command');
          render('build');
        })
      );
    } else if (which === 'upgrades') {
      const upgrades: Array<{ id: 'defense' | 'reactor' | 'training'; name: string; desc: string }> = [
        { id: 'defense', name: 'Blindaje del perímetro', desc: 'Eleva el nivel de base (+14 armadura y desbloqueos).' },
        { id: 'reactor', name: 'Optimización del reactor', desc: 'Mejora la energía máxima (+12) y recarga (+1.5/s).' },
        { id: 'training', name: 'Simulador de pilotos', desc: 'Aumenta el daño de impacto y pulso (+5 por nivel).' }
      ];
      content.innerHTML =
        res +
        `<small>LABORATORIO I+D / ACADEMIA DRIFT</small><h2>TECNOLOGÍA, MEJORAS Y PILOTOS</h2>
        <div class="tp-tabs">
          <button data-utab="combat" class="${activeUpgradeTab === 'combat' ? 'active' : ''}">MEJORAS COMBATE</button>
          <button data-utab="tech" class="${activeUpgradeTab === 'tech' ? 'active' : ''}">ÁRBOL TECNOLÓGICO</button>
          <button data-utab="pilots" class="${activeUpgradeTab === 'pilots' ? 'active' : ''}">PAREJAS DRIFT</button>
        </div>` +
        (activeUpgradeTab === 'tech'
          ? `<div class="tp-grid">${TECH_TREE.map(t => {
              const done = s.researchedTechs.includes(t.id);
              const reqOk = !t.requires || s.researchedTechs.includes(t.requires);
              return `<article class="${!reqOk && !done ? 'locked' : ''}"><b>${t.name}</b><span>${t.desc} · ${t.bonusText}</span><strong>${done ? 'INVESTIGADA' : reqOk ? 'DISPONIBLE' : 'BLOQUEADA'}</strong><small class="tp-cost">COSTE: ${fmtCost(t.cost)}</small><button data-tech="${t.id}" ${done || !reqOk ? 'disabled' : ''}>${done ? 'ACTIVA' : 'INVESTIGAR'}</button></article>`;
            }).join('')}</div>`
          : activeUpgradeTab === 'pilots'
            ? `<div class="tp-grid">${PILOT_PAIRS.map(p => {
                const active = s.activePilotPair === p.id;
                return `<article class="${active ? 'selected' : ''}"><b>${p.pilotA} & ${p.pilotB}</b><span>Especialidad: ${p.jaeger} · ${p.syncBonus}</span><strong>ESTABILIDAD DRIFT: ${p.driftStability}%</strong><button data-pair="${p.id}">${active ? 'ENLACE ACTIVO' : 'SINCRONIZAR PAREJA'}</button></article>`;
              }).join('')}</div>`
            : `<div class="tp-grid tp-upgrade-grid">${upgrades
                .map(u => {
                  const level = s.upgrades[u.id] || 0;
                  return `<article><b>${u.name}</b><span>${u.desc}</span><strong>NIVEL ${level}</strong><small class="tp-cost">COSTE: ${180 + level * 140} ALEACIÓN · ${120 + level * 100} ENERGÍA</small><button data-upgrade="${u.id}">MEJORAR SISTEMA</button></article>`;
                })
                .join('')}</div>`) +
        `<p class="tp-note" id="tp-msg">Los beneficios se sincronizan de inmediato con el Jaeger activo.</p>`;

      content.querySelectorAll('[data-utab]').forEach(b =>
        b.addEventListener('click', () => {
          activeUpgradeTab = b.getAttribute('data-utab') || 'combat';
          render('upgrades');
        })
      );
      content.querySelectorAll('[data-upgrade]').forEach(b =>
        b.addEventListener('click', () => {
          const id = b.getAttribute('data-upgrade') as 'defense' | 'reactor' | 'training';
          const result = systems.upgrade(id);
          callbacks.onJaegerSelected?.(s.selectedJaeger);
          render('upgrades');
          const msg = content.querySelector('#tp-msg');
          if (msg) msg.textContent = result.ok ? 'Sistema mejorado al nivel ' + result.level : 'Recursos insuficientes.';
        })
      );
      content.querySelectorAll('[data-tech]').forEach(b =>
        b.addEventListener('click', () => {
          const r = systems.unlockTech(b.getAttribute('data-tech') || '');
          callbacks.onJaegerSelected?.(s.selectedJaeger);
          render('upgrades');
          const msg = content.querySelector('#tp-msg');
          if (msg) msg.textContent = r.msg;
        })
      );
      content.querySelectorAll('[data-pair]').forEach(b =>
        b.addEventListener('click', () => {
          systems.setActivePilotPair(b.getAttribute('data-pair') || '');
          callbacks.onJaegerSelected?.(s.selectedJaeger);
          render('upgrades');
        })
      );
    } else if (which === 'missions') {
      const progress = systems.campaignProgress();
      const activeContracts = systems.getActiveContracts();
      const openContractCount = activeContracts.filter(c => !s.claimedContracts.includes(c.id)).length;
      const pageIds = Array.from({ length: 12 }, (_, idx) => missionPageStart + idx);
      const maxUnlocked = s.unlockedMissions;
      const curDef = getMissionDefinition(maxUnlocked);
      const curScen = getMissionScenario(maxUnlocked);

      content.innerHTML =
        res +
        `<small>OPERACIONES / SECTOR INFINITO 1→∞</small><h2>CAMPAÑA INFINITA Y CONTRATOS PPDC</h2>
        <div class="tp-tabs">
          <button data-mtab="campaign" class="${activeMissionTab === 'campaign' ? 'active' : ''}">MAPA Y NIVELES (1→∞)</button>
          <button data-mtab="contracts" class="${activeMissionTab === 'contracts' ? 'active' : ''}">CONTRATOS (${openContractCount}) · CICLO ${s.contractCycle + 1}</button>
          <button data-mtab="ops" class="${activeMissionTab === 'ops' ? 'active' : ''}">OPERACIONES BASE</button>
        </div>` +
        (activeMissionTab === 'contracts'
          ? `<p>Los contratos se renuevan automáticamente al completar los 3 lotes del ciclo actual.</p><div class="tp-grid">${activeContracts.map(c => {
              const claimed = s.claimedContracts.includes(c.id);
              return `<article class="${claimed ? 'done' : ''}"><b>${c.title}</b><span>${c.desc}</span><small class="tp-cost">ENTREGA: ${fmtCost(c.cost)}</small><strong>RECOMPENSA: ${fmtCost(c.reward)}</strong><button data-contract="${c.id}" ${claimed ? 'disabled' : ''}>${claimed ? 'COMPLETADO' : 'ENTREGAR SUMINISTRO'}</button></article>`;
            }).join('')}</div>`
          : activeMissionTab === 'ops'
            ? `<div class="tp-grid">${SHATTERDOME_OPS.map(op => {
                const done = s.completedBaseOps.includes(op.id);
                return `<article class="${done ? 'done' : ''}"><b>${op.title}</b><span>${op.desc}</span><strong>RECOMPENSA: ${fmtCost(op.reward)}</strong><small class="tp-cost">${done ? '✔ OPERACIÓN COMPLETADA' : 'PENDIENTE EN EL SHATTERDOME'}</small></article>`;
              }).join('')}</div>`
            : `<p>RANGO <b>${progress.rank}</b> · ${progress.completed} NIVELES COMPLETADOS · DESBLOQUEADO HASTA <b>NIVEL ${maxUnlocked}</b> (${progress.campaignComplete ? 'MODO ABISAL ∞ ACTIVO' : 'CAMPAÑA BASE 1-12'}).</p>
               <div class="tp-inspect-box" style="margin:8px 0 12px">
                 <div>
                   <h4>FRENTE ACTIVO // NIVEL ${maxUnlocked}: ${curDef.name}</h4>
                   <p>${curDef.sector} · ${curScen.waveCount}x ${curScen.kaijuName} (Clase ${curScen.tier} · ${curScen.kaijuHp} HP${curScen.isBoss ? ' · JEFE APEX' : ''})</p>
                   <div class="tp-actions">
                     <button data-deploy="${maxUnlocked}" class="primary">▶ DESPLEGAR NIVEL ${maxUnlocked}</button>
                     <button id="tp-wave-defense" class="tp-wave-btn">∞ OLEADA INFINITA (RÉCORD: ${s.bestWave || 0})</button>
                     <button id="tp-page-prev" ${missionPageStart <= 1 ? 'disabled' : ''}>◀ NIVELES ANT.</button>
                     <button id="tp-page-cur">IR A ACTIVO (${maxUnlocked})</button>
                     <button id="tp-page-next">SIG. 12 NIVELES ▶</button>
                   </div>
                 </div>
               </div>
               ${renderArchipelagoMap(systems, missionPageStart)}
               <div class="tp-missions">${pageIds.map(id => {
                 const m = getMissionDefinition(id);
                 const st = systems.missionStatus(id);
                 const scen = getMissionScenario(id);
                 const reward = st.reward;
                 const milestone = st.unlocks.length ? '<strong>DESBLOQUEO: ' + st.unlocks.join(' · ') + '</strong>' : '';
                 const btnLabel = st.completed ? 'REPETIR NIVEL' : st.unlocked ? 'DESPLEGAR NIVEL' : 'BLOQUEADO';
                 return `<article class="${st.completed ? 'done' : st.unlocked ? 'active' : 'locked'}"><div><small>${m.sector} · NIVEL ${m.id} · CLASE ${scen.tier}${scen.isBoss ? ' · JEFE' : ''}</small><b>${m.name}</b><span>${m.description} (${scen.waveCount}x ${scen.kaijuName})</span><span>RECOMPENSA: +${reward.alloy} ALEACIÓN · +${reward.credits} CRÉDITOS · +${reward.xp} XP</span>${milestone}</div><button data-deploy="${m.id}" ${st.unlocked ? '' : 'disabled'}>${btnLabel}</button></article>`;
                }).join('')}</div>
                ${
                  (s.customMissions || []).length
                    ? `<h3>CAMPAÑAS AUTÓNOMAS // TITAN CORE (${s.customMissions.length})</h3>
                       <div class="tp-grid">${s.customMissions
                         .map(
                           cm => `<article>
                             <b>${cm.name}</b>
                             <span>${cm.sector} · ${cm.waveCount}x ${cm.kaijuName} (${cm.kaijuHp} HP) · Completada ${cm.completedCount}x</span>
                             <strong>RECOMPENSA: +${cm.rewardAlloy} AL · +${cm.rewardEnergy} EN · +${cm.rewardCredits} CR · +2 ADN</strong>
                             <button data-deploy-cm="${cm.id}" class="primary">▶ DESPLEGAR CAMPAÑA IA</button>
                           </article>`
                         )
                         .join('')}</div>`
                    : ''
                }`) +
        `<p class="tp-note" id="tp-msg"></p>`;

      content.querySelectorAll('[data-mtab]').forEach(b =>
        b.addEventListener('click', () => {
          activeMissionTab = b.getAttribute('data-mtab') || 'campaign';
          render('missions');
        })
      );
      content.querySelector('#tp-page-prev')?.addEventListener('click', () => {
        missionPageStart = Math.max(1, missionPageStart - 12);
        render('missions');
      });
      content.querySelector('#tp-page-next')?.addEventListener('click', () => {
        missionPageStart += 12;
        render('missions');
      });
      content.querySelector('#tp-wave-defense')?.addEventListener('click', () => {
        close();
        callbacks.onDeployWaveDefense?.();
      });
      content.querySelector('#tp-page-cur')?.addEventListener('click', () => {
        missionPageStart = Math.floor((maxUnlocked - 1) / 12) * 12 + 1;
        render('missions');
      });
      content.querySelectorAll('[data-deploy]').forEach(b =>
        b.addEventListener('click', () => {
          const id = Number(b.getAttribute('data-deploy'));
          if (!Number.isInteger(id)) return;
          close();
          callbacks.onMissionDeploy?.(id);
        })
      );
      content.querySelectorAll('[data-deploy-cm]').forEach(b =>
        b.addEventListener('click', () => {
          const cmId = b.getAttribute('data-deploy-cm') || '';
          const cm = systems.snapshot().customMissions.find(m => m.id === cmId);
          if (!cm) return;
          close();
          callbacks.onDeployCustomMission?.(cm);
        })
      );
      content.querySelectorAll('[data-map-mission]').forEach(pin =>
        pin.addEventListener('click', () => {
          const id = Number(pin.getAttribute('data-map-mission'));
          if (!Number.isInteger(id) || !systems.missionStatus(id).unlocked) return;
          close();
          callbacks.onMissionDeploy?.(id);
        })
      );
      content.querySelectorAll('[data-contract]').forEach(b =>
        b.addEventListener('click', () => {
          const r = systems.claimContract(b.getAttribute('data-contract') || '');
          render('missions');
          const msg = content.querySelector('#tp-msg');
          if (msg) msg.textContent = r.msg;
        })
      );
    } else if (which === 'hangar') {
      const jaegerUnlocks: Record<string, number> = { gipsy: 0, striker: 2, sentinel: 3, cherno: 4 };
      const campaignCompleted = systems.campaignProgress().completed;
      const artMap: Record<JaegerId, string> = {
        gipsy: './assets/jaeger-gipsy.svg',
        striker: './assets/jaeger-striker.svg',
        sentinel: './assets/jaeger-sentinel.svg',
        cherno: './assets/jaeger-cherno.svg'
      };
      const activeStats = systems.combatStats(s.selectedJaeger);
      const jLvl = s.jaegerLevels[s.selectedJaeger] || 1;
      const activeMods = s.jaegerModules[s.selectedJaeger];
      const modTasks = s.jaegerUpgradeTasks.filter(t => t.jaegerId === s.selectedJaeger);
      const finishes: Array<{ id: JaegerFinishId; label: string }> = [
        { id: 'standard', label: 'Estándar PPDC' },
        { id: 'obsidian', label: 'Obsidiana' },
        { id: 'pacific_gold', label: 'Dorado Pacífico' },
        { id: 'arctic_steel', label: 'Acero Ártico' }
      ];
      const energyPct = Math.min(100, Math.round(activeStats.maxEnergy / 2.2));
      const maintPct = Math.min(100, Math.round(activeStats.maintenance));
      content.innerHTML =
        res +
        `<small>UNIDADES / JAEGER PROGRAM</small><h2>HANGAR DEL SHATTERDOME</h2>
        <div class="tp-telemetry-strip">
          <svg width="60" height="60" viewBox="0 0 64 64" aria-hidden="true"><rect x="4" y="4" width="56" height="56" fill="#061420" stroke="#35748c" stroke-width="1.5"/><rect x="22" y="10" width="20" height="10" fill="none" stroke="#62f0ff" stroke-width="1.6"/><rect x="18" y="22" width="28" height="22" fill="none" stroke="#62f0ff" stroke-width="1.8"/><circle cx="32" cy="32" r="5" fill="#46e8ff"/><line x1="18" y1="24" x2="10" y2="40" stroke="#62f0ff" stroke-width="2"/><line x1="46" y1="24" x2="54" y2="40" stroke="#62f0ff" stroke-width="2"/><line x1="25" y1="44" x2="23" y2="57" stroke="#62f0ff" stroke-width="2.2"/><line x1="39" y1="44" x2="41" y2="57" stroke="#62f0ff" stroke-width="2.2"/></svg>
          <div class="tp-telemetry-bars"><small>RADAR Y TELEMETRÍA · ${JAEGERS[s.selectedJaeger].label} (NV.${jLvl}) · MANTENIMIENTO ${activeStats.maintenance}%</small>
            <div class="tp-stat-bars"><div><label>NÚCLEO ARC <em>${activeStats.maxEnergy} MW</em></label><i><b style="width:${energyPct}%"></b></i></div><div><label>VELOCIDAD / SENSORES <em>${activeStats.moveSpeed.toFixed(1)} m/s · ${activeStats.sensorRange}m</em></label><i><b style="width:${Math.min(100, Math.round(activeStats.sensorRange / 2))}%"></b></i></div></div>
          </div>
          <div class="tp-telemetry-dials" aria-hidden="true">
            <svg width="40" height="40" viewBox="0 0 40 40"><circle cx="20" cy="20" r="15" fill="none" stroke="#183e50" stroke-width="3.5"/><circle cx="20" cy="20" r="15" fill="none" stroke="#5fe8ff" stroke-width="3.5" stroke-dasharray="94.2" stroke-dashoffset="${Math.round(94.2 * (1 - energyPct / 100))}" transform="rotate(-90 20 20)"/><text x="20" y="23" text-anchor="middle" fill="#bfefff" font-size="9" font-family="Rajdhani,sans-serif" font-weight="700">${energyPct}%</text></svg>
            <svg width="40" height="40" viewBox="0 0 40 40"><circle cx="20" cy="20" r="15" fill="none" stroke="#183e50" stroke-width="3.5"/><circle cx="20" cy="20" r="15" fill="none" stroke="#ffb36d" stroke-width="3.5" stroke-dasharray="94.2" stroke-dashoffset="${Math.round(94.2 * (1 - maintPct / 100))}" transform="rotate(-90 20 20)"/><text x="20" y="23" text-anchor="middle" fill="#ffd9ad" font-size="9" font-family="Rajdhani,sans-serif" font-weight="700">${maintPct}%</text></svg>
            <div class="tp-telemetry-wave"><span style="height:40%"></span><span style="height:75%"></span><span style="height:55%"></span><span style="height:95%"></span><span style="height:68%"></span><span style="height:82%"></span></div>
          </div>
        </div>
        <div class="tp-actions">
          <button id="tp-upgrade-jaeger">⬆ CHASIS ${JAEGERS[s.selectedJaeger].name} NV.${jLvl + 1}</button>
          <button id="tp-repair-maint" ${activeStats.maintenance >= 100 ? 'disabled' : ''}>🔧 REPARAR MANT. (${activeStats.maintenance}%)</button>
          <button id="tp-spin-cam">⟳ ROTACIÓN 360° HANGAR</button>
          <button id="tp-combat-cam">VOLVER A COMBATE</button>
        </div>
        <div class="tp-actions">${finishes
          .map(f => {
            const owned =
              f.id === 'standard' ||
              SHOP_3D_CATALOG.some(i => i.finishId === f.id && s.purchasedShopItems.includes(i.id));
            return `<button data-finish="${f.id}" ${!owned ? 'disabled' : ''}>${s.activeJaegerFinish === f.id ? '★ ' : ''}${f.label}${!owned ? ' (Tienda 3D)' : ''}</button>`;
          })
          .join('')}</div>
        <h3>MÓDULOS 3D INSTALABLES EN ${JAEGERS[s.selectedJaeger].name.toUpperCase()}</h3>
        <div class="tp-grid">${JAEGER_MODULE_CATALOG.map(mod => {
          const lvl = activeMods[mod.slot] || 0;
          const maxed = lvl >= mod.maxLevel;
          const pending = modTasks.find(t => t.slot === mod.slot);
          const cost = systems.getJaegerModuleCost(mod.slot, lvl);
          return `<article class="${lvl > 0 ? 'selected' : ''}"><b>${mod.name} · NV.${lvl}/${mod.maxLevel}</b><span>${mod.desc}</span><small class="tp-cost">${mod.visualChange}</small><small class="tp-cost">COSTE: ${maxed ? 'MÁXIMO' : fmtCost(cost)}</small>${
            pending
              ? `<button disabled>INSTALANDO (${Math.max(1, Math.ceil((pending.endsAt - Date.now()) / 1000))}s)</button>`
              : `<div class="tp-actions"><button data-mod-install="${mod.slot}:instant" ${maxed ? 'disabled' : ''}>${maxed ? 'MÁXIMO' : 'INSTALAR YA (3D)'}</button><button data-mod-install="${mod.slot}:timed" ${maxed ? 'disabled' : ''}>TALLER (${mod.installSeconds}s)</button></div>`
          }</article>`;
        }).join('')}</div>
        <h3>ESCUADRÓN JAEGER</h3>
        <div class="tp-grid tp-jaegers">${Object.entries(JAEGERS)
          .map(([id, j]) => {
            const jId = id as JaegerId;
            const unlocked = campaignCompleted >= (jaegerUnlocks[id] || 0);
            const stats = systems.combatStats(jId);
            const active = s.selectedJaeger === id;
            return `<article class="${unlocked ? (active ? 'selected' : '') : 'locked'}"><img class="tp-jaeger-thumb" src="${artMap[jId]}" alt="${j.label}"><b>${j.label}</b><span>${j.role} · ${unlocked ? `NV.${s.jaegerLevels[jId] || 1} · Mant.${stats.maintenance}%` : 'BLOQUEADO (' + jaegerUnlocks[id] + ' MIS.)'}</span><div class="tp-stat-bars"><div><label>INTEGRIDAD <em>${stats.maxArmor}</em></label><i><b style="width:${Math.min(100, Math.round(stats.maxArmor / 2.5))}%"></b></i></div><div><label>IMPACTO <em>${stats.attackDamage}</em></label><i><b style="width:${Math.min(100, stats.attackDamage * 1.7)}%"></b></i></div></div><button data-jaeger="${id}" ${unlocked ? '' : 'disabled'}>${active ? 'SELECCIONADO' : 'SELECCIONAR'}</button></article>`;
          })
          .join('')}</div>
        <p class="tp-note" id="tp-msg">Los módulos instalados aparecen físicamente sobre el Jaeger en la escena 3D y en combate.</p>`;

      content.querySelectorAll('[data-jaeger]').forEach(b =>
        b.addEventListener('click', () => {
          const id = b.getAttribute('data-jaeger') as JaegerId;
          if (systems.setJaeger(id)) {
            callbacks.onJaegerSelected?.(id);
            render('hangar');
          }
        })
      );
      content.querySelector('#tp-upgrade-jaeger')?.addEventListener('click', () => {
        const resUp = systems.upgradeJaeger(s.selectedJaeger);
        if (resUp.ok) callbacks.onJaegerSelected?.(s.selectedJaeger);
        render('hangar');
        const msg = content.querySelector('#tp-msg');
        if (msg) msg.textContent = resUp.ok ? `Jaeger mejorado al Nivel ${resUp.level}.` : resUp.reason || 'Error.';
      });
      content.querySelector('#tp-repair-maint')?.addEventListener('click', () => {
        const r = systems.repairJaegerMaintenance(s.selectedJaeger);
        if (r.ok) callbacks.onJaegerSelected?.(s.selectedJaeger);
        render('hangar');
        const msg = content.querySelector('#tp-msg');
        if (msg) msg.textContent = r.msg;
      });
      content.querySelectorAll('[data-mod-install]').forEach(b =>
        b.addEventListener('click', () => {
          const [slot, mode] = (b.getAttribute('data-mod-install') || '').split(':');
          const r = systems.installJaegerModule(s.selectedJaeger, slot as JaegerModuleSlot, mode === 'instant');
          if (r.ok) {
            sfx.playShopPurchase();
            callbacks.onJaegerSelected?.(s.selectedJaeger);
          }
          render('hangar');
          const msg = content.querySelector('#tp-msg');
          if (msg) msg.textContent = r.msg;
        })
      );
      content.querySelectorAll('[data-finish]').forEach(b =>
        b.addEventListener('click', () => {
          const finish = b.getAttribute('data-finish') as JaegerFinishId;
          if (systems.setJaegerFinish(finish)) {
            callbacks.onJaegerFinishChanged?.(finish);
            render('hangar');
          }
        })
      );
      content.querySelector('#tp-spin-cam')?.addEventListener('click', () => {
        const spinning = callbacks.onToggleHangarSpin?.();
        const msg = content.querySelector('#tp-msg');
        if (msg) msg.textContent = spinning ? 'Inspección automática 360° activada.' : 'Rotación automática pausada.';
      });
      content.querySelector('#tp-combat-cam')?.addEventListener('click', () => {
        close();
        callbacks.onCameraPreset?.('combat');
      });
    } else if (which === 'shop') {
      const kits = s.inventory.repairKit || 0;
      const parts = s.inventory.armorParts || 0;
      const dataPacks = s.inventory.researchData || 0;
      const mState = musicEngine.getState();
      const inspectedItem = SHOP_3D_CATALOG.find(i => i.id === inspectedShopItemId) || null;

      content.innerHTML =
        res +
        `<small>PABELLÓN MILITAR 3D · INTENDENTE KAEL VANCE</small><h2>TIENDA MILITAR 3D Y CONTROL</h2>
        <div class="tp-tabs">
          <button data-stab="store3d" class="${activeShopTab === 'store3d' ? 'active' : ''}">TIENDA MILITAR 3D</button>
          <button data-stab="market" class="${activeShopTab === 'market' ? 'active' : ''}">MERCADO Y PUERTO</button>
          <button data-stab="audio" class="${activeShopTab === 'audio' ? 'active' : ''}">INVENTARIO Y AUDIO</button>
        </div>` +
        (activeShopTab === 'store3d'
          ? `<p>Inspecciona artículos en vitrina, comprueba existencias y compatibilidad, y equipa mejoras para tu Base Nv.${baseLevel} o Jaeger.</p>
            ${
              inspectedItem
                ? (() => {
                    const st = s.shopStock[inspectedItem.id] ?? inspectedItem.initialStock;
                    const reqOk = baseLevel >= inspectedItem.minBaseLevel;
                    const owned = (inspectedItem.category === 'module' || inspectedItem.category === 'finish') && s.purchasedShopItems.includes(inspectedItem.id);
                    return `<div class="tp-inspect-box">
                      ${shopModelIcon(inspectedItem.modelType)}
                      <div>
                        <h4>INSPECCIÓN 3D // ${inspectedItem.name.toUpperCase()}</h4>
                        <p>${inspectedItem.desc}</p>
                        <div class="tp-badge-row">
                          <span class="tp-badge ${st > 0 ? 'ok' : 'warn'}">STOCK: ${st} U.</span>
                          <span class="tp-badge ${reqOk ? 'ok' : 'warn'}">REQ: BASE NV.${inspectedItem.minBaseLevel}</span>
                          <span class="tp-badge">COMPAT: ${inspectedItem.compat}</span>
                        </div>
                        <div class="tp-actions">
                          <button data-buy3d="${inspectedItem.id}" ${(!reqOk || (st <= 0 && !owned)) ? 'disabled' : ''}>${owned && inspectedItem.finishId ? 'EQUIPAR EN HANGAR' : owned ? 'YA INSTALADO' : `COMPRAR (${fmtCost(inspectedItem.cost)})`}</button>
                          <button id="tp-close-inspect">CERRAR INSPECCIÓN</button>
                        </div>
                      </div>
                    </div>`;
                  })()
                : ''
            }
            <div class="tp-grid">${SHOP_3D_CATALOG.map(item => {
              const isOneTime = item.category === 'module' || item.category === 'finish';
              const owned = isOneTime && s.purchasedShopItems.includes(item.id);
              const equipped = item.finishId && s.activeJaegerFinish === item.finishId;
              const stock = s.shopStock[item.id] ?? item.initialStock;
              const reqOk = baseLevel >= item.minBaseLevel;
              const blocked = !reqOk || (!owned && stock <= 0);
              return `<article class="${equipped ? 'selected' : !reqOk ? 'locked' : ''}"><b>${item.name}</b><span>${item.desc}</span><div class="tp-badge-row"><span class="tp-badge ${stock > 0 ? 'ok' : 'warn'}">STOCK: ${stock}</span><span class="tp-badge ${reqOk ? '' : 'warn'}">BASE NV.${item.minBaseLevel}</span><span class="tp-badge">${item.compat}</span></div><strong>${equipped ? 'EQUIPADO EN HANGAR' : owned ? 'ADQUIRIDO' : fmtCost(item.cost)}</strong><div class="tp-actions"><button data-inspect3d="${item.id}">INSPECCIONAR 3D</button><button data-buy3d="${item.id}" ${blocked ? 'disabled' : ''}>${equipped ? 'ACTIVO' : owned && item.finishId ? 'EQUIPAR' : owned ? 'INSTALADO' : stock <= 0 ? 'AGOTADO' : 'COMPRAR'}</button></div></article>`;
            }).join('')}</div>`
          : activeShopTab === 'market'
            ? `<div class="tp-actions"><button id="tp-start-shipment">🚢 DESPACHAR CONVOY PORTUARIO (90 CR + 60 EN)</button></div>
              ${s.shipments.length ? `<p class="tp-storage">CONVOYES EN TRÁNSITO: ${s.shipments.map(sh => `${sh.routeName} (${Math.max(1, Math.ceil((sh.endsAt - Date.now()) / 1000))}s)`).join(' · ')}</p>` : ''}
              <div class="tp-grid">${(Object.keys(MARKET_PRICES) as Array<keyof typeof MARKET_PRICES>)
                .map(k => {
                  const m = MARKET_PRICES[k];
                  return `<article><b>${m.label}</b><span>Lote de ${m.batch} u. · Stock puerto: ${s.marketStock[k] || 0}</span><strong>COMPRA ${m.buyCredits} CR · VENTA +${m.sellCredits} CR</strong><div class="tp-actions"><button data-mbuy="${k}">COMPRAR</button><button data-msell="${k}">VENDER</button></div></article>`;
                })
                .join('')}</div>
              <h3>INTERCAMBIO P2P PPDC</h3>
              <div class="tp-grid">${s.tradeOffers
                .filter(o => o.status === 'open')
                .slice(0, 4)
                .map(
                  o => `<article><b>${o.author}</b><span>Ofrece ${o.offering.amount} ${RESOURCE_LABELS[o.offering.key]}</span><strong>Pide: ${o.requesting.amount} ${RESOURCE_LABELS[o.requesting.key]}</strong><button data-trade-accept="${o.id}">ACEPTAR INTERCAMBIO</button></article>`
                )
                .join('')}</div>`
            : `<div class="tp-grid">
                <article>${ITEM_ICONS.repairKit}<b>Kit de reparación · x${kits}</b><span>Restaura +45% de integridad al Jaeger en combate</span><strong>180 ALEACIÓN</strong><div class="tp-actions"><button data-buy="repair">COMPRAR</button><button data-use="repairKit" ${kits <= 0 ? 'disabled' : ''}>USAR AHORA</button></div></article>
                <article>${ITEM_ICONS.armorParts}<b>Placas de armadura · x${parts}</b><span>Refuerza +25 de blindaje y repara +20 integridad</span><strong>240 ALEACIÓN + 90 ENERGÍA</strong><div class="tp-actions"><button data-buy="armor">COMPRAR</button><button data-use="armorParts" ${parts <= 0 ? 'disabled' : ''}>APLICAR</button></div></article>
                <article>${ITEM_ICONS.researchData}<b>Datos de investigación · x${dataPacks}</b><span>Procesa +45 XP y +4 datos tácticos</span><strong>120 ENERGÍA</strong><div class="tp-actions"><button data-buy="intel">COMPRAR</button><button data-use="researchData" ${dataPacks <= 0 ? 'disabled' : ''}>PROCESAR</button></div></article>
                <article>${ITEM_ICONS.audioCore}<b>Audio, Gráficos y App PWA</b><span>${mState.customTrackName ? 'MP3 local (IndexedDB): ' + mState.customTrackName : 'Sintetizador en vivo. Puedes cargar tu MP3 local.'}</span>
                  <div class="tp-vol-row"><span>MÚSICA</span><input id="tp-vol-slider" type="range" min="0" max="100" value="${Math.round(mState.volume * 100)}"></div>
                  <div class="tp-vol-row"><span>EFECTOS</span><input id="tp-sfx-slider" type="range" min="0" max="100" value="${Math.round(sfx.volume * 100)}"></div>
                  <div class="tp-actions"><button id="tp-music-toggle">${mState.playing ? 'PAUSAR' : 'REPRODUCIR'}</button><button data-track="main">TEMA</button><button data-track="explore">BASE</button><button data-track="combat">COMBATE</button>${mState.hasCustomTrack ? '<button data-track="custom">MI MP3</button>' : ''}<label class="tp-file-btn">CARGAR MP3<input id="tp-mp3-input" type="file" accept="audio/*"></label></div>
                  <div class="tp-actions">${(['auto', 'high', 'medium', 'eco'] as const)
                    .map(q => `<button data-quality="${q}">${s.audioSettings.quality === q ? '★ ' : ''}${q.toUpperCase()}</button>`)
                    .join('')}</div>
                  ${(() => {
                    const pwa = platformController.getState();
                    const cap = detectDeviceCapabilities(false);
                    const pendingSync = onlineClient.getPendingSyncCount();
                    return `<div class="tp-badge-row">
                      <span class="tp-badge ok">${platformController.isOnline() ? 'EN LÍNEA' : 'OFFLINE LOCAL'}</span>
                      <span class="tp-badge">PERFIL: ${cap.cores}C / ${cap.memoryGb}GB · REC: ${cap.recommendedQuality.toUpperCase()}</span>
                      ${pendingSync > 0 ? `<span class="tp-badge warn">COLA SYNC: ${pendingSync}</span>` : ''}
                    </div>
                    <div class="tp-actions">
                      ${!pwa.isInstalled ? `<button id="tp-pwa-install">${pwa.isIOS ? '⬇ INSTALAR EN IOS' : '⬇ INSTALAR APP'}</button>` : '<span class="tp-badge ok">APP INSTALADA</span>'}
                      ${pwa.updateReady ? '<button id="tp-pwa-update">↻ ACTUALIZAR VERSIÓN</button>' : ''}
                    </div>`;
                  })()}
                </article>
              </div>`) +
        `<p id="tp-msg" class="tp-note">La Tienda 3D evoluciona al Nivel 3 de Base y se repone con convoyes del Puerto Industrial.</p>`;

      content.querySelectorAll('[data-stab]').forEach(b =>
        b.addEventListener('click', () => {
          activeShopTab = b.getAttribute('data-stab') || 'store3d';
          render('shop');
        })
      );
      content.querySelectorAll('[data-inspect3d]').forEach(b =>
        b.addEventListener('click', () => {
          inspectedShopItemId = b.getAttribute('data-inspect3d') || '';
          sfx.playRadioChime();
          render('shop');
        })
      );
      content.querySelector('#tp-close-inspect')?.addEventListener('click', () => {
        inspectedShopItemId = '';
        render('shop');
      });
      content.querySelectorAll('[data-buy3d]').forEach(b =>
        b.addEventListener('click', () => {
          const itemId = b.getAttribute('data-buy3d') || '';
          const res3d = systems.buyShop3dItem(itemId);
          if (res3d.ok) {
            sfx.playShopPurchase();
            callbacks.onJaegerSelected?.(s.selectedJaeger);
            callbacks.onJaegerFinishChanged?.(systems.snapshot().activeJaegerFinish);
          }
          render('shop');
          const msg = content.querySelector('#tp-msg');
          if (msg) msg.textContent = res3d.msg;
        })
      );
      content.querySelectorAll('[data-mbuy]').forEach(b =>
        b.addEventListener('click', () => {
          const r = systems.buyMarketGood(b.getAttribute('data-mbuy') as keyof typeof MARKET_PRICES);
          if (r.ok) sfx.playShopPurchase();
          render('shop');
          const msg = content.querySelector('#tp-msg');
          if (msg) msg.textContent = r.msg;
        })
      );
      content.querySelectorAll('[data-msell]').forEach(b =>
        b.addEventListener('click', () => {
          const r = systems.sellMarketGood(b.getAttribute('data-msell') as keyof typeof MARKET_PRICES);
          render('shop');
          const msg = content.querySelector('#tp-msg');
          if (msg) msg.textContent = r.msg;
        })
      );
      content.querySelector('#tp-start-shipment')?.addEventListener('click', () => {
        const r = systems.startShipment();
        render('shop');
        const msg = content.querySelector('#tp-msg');
        if (msg) msg.textContent = r.msg;
      });
      content.querySelectorAll('[data-trade-accept]').forEach(b =>
        b.addEventListener('click', () => {
          const r = systems.acceptTradeOffer(b.getAttribute('data-trade-accept') || '');
          render('shop');
          const msg = content.querySelector('#tp-msg');
          if (msg) msg.textContent = r.msg;
        })
      );
      content.querySelectorAll('[data-buy]').forEach(b =>
        b.addEventListener('click', () => {
          const kind = b.getAttribute('data-buy');
          let ok = false;
          if (kind === 'repair') ok = systems.buyItem('repairKit', { alloy: 180 });
          if (kind === 'armor') ok = systems.buyItem('armorParts', { alloy: 240, energy: 90 });
          if (kind === 'intel') ok = systems.buyItem('researchData', { energy: 120 });
          if (ok) sfx.playShopPurchase();
          render('shop');
          const msg = content.querySelector('#tp-msg');
          if (msg) msg.textContent = ok ? 'Suministro añadido al inventario.' : 'Recursos insuficientes.';
        })
      );
      content.querySelectorAll('[data-use]').forEach(b =>
        b.addEventListener('click', () => {
          const item = b.getAttribute('data-use') as 'repairKit' | 'armorParts' | 'researchData';
          const feedback = callbacks.onUseItem?.(item) || 'Objeto procesado.';
          render('shop');
          const msg = content.querySelector('#tp-msg');
          if (msg) msg.textContent = feedback;
        })
      );
      content.querySelector('#tp-music-toggle')?.addEventListener('click', () => {
        musicEngine.togglePlay();
        render('shop');
      });
      content.querySelector('#tp-vol-slider')?.addEventListener('input', ev => {
        const val = Number((ev.target as HTMLInputElement).value) / 100;
        musicEngine.setVolume(val);
        systems.updateAudioSettings({ musicVolume: val });
      });
      content.querySelector('#tp-sfx-slider')?.addEventListener('input', ev => {
        const val = Number((ev.target as HTMLInputElement).value) / 100;
        sfx.setVolume(val);
        systems.updateAudioSettings({ sfxVolume: val });
      });
      content.querySelectorAll('[data-track]').forEach(b =>
        b.addEventListener('click', () => {
          musicEngine.setTrack(b.getAttribute('data-track') as MusicTrackId);
          if (!musicEngine.getState().playing) musicEngine.play();
          render('shop');
        })
      );
      content.querySelectorAll('[data-quality]').forEach(b =>
        b.addEventListener('click', () => {
          const q = b.getAttribute('data-quality') as 'auto' | 'high' | 'medium' | 'eco';
          systems.updateAudioSettings({ quality: q });
          callbacks.onQualityChange?.(q);
          render('shop');
        })
      );
      content.querySelector('#tp-mp3-input')?.addEventListener('change', async ev => {
        const input = ev.target as HTMLInputElement;
        const file = input.files?.[0];
        if (!file) return;
        await musicEngine.loadCustomFile(file);
        render('shop');
        const msg = content.querySelector('#tp-msg');
        if (msg) msg.textContent = `Pista guardada localmente en este navegador: ${file.name}`;
      });
      content.querySelector('#tp-pwa-install')?.addEventListener('click', async () => {
        const res = await platformController.triggerInstall();
        render('shop');
        const msg = content.querySelector('#tp-msg');
        if (msg && res === 'installed') msg.textContent = 'Titanes del Abismo instalado como app independiente.';
      });
      content.querySelector('#tp-pwa-update')?.addEventListener('click', async () => {
        await platformController.applyUpdate();
      });
    } else if (which === 'alliance') {
      const sbConfigured = onlineClient.isConfigured();
      const sbAuth = onlineClient.isAuthenticated();
      const isOnline = platformController.isOnline();
      const pendingSync = onlineClient.getPendingSyncCount();
      const alliance = s.alliance;
      const allianceBonus = systems.getAllianceBonuses();
      const perkLabel: Record<AlliancePerk, string> = {
        armor: `Bastión (+${allianceBonus.armorBonus} Armadura)`,
        energy: `Red Arc (+${allianceBonus.energyBonus} Energía)`,
        credits: `Logística (+${Math.round((allianceBonus.creditsMult - 1) * 100)}% Créditos)`
      };
      const isMuted = activeCommsTab === 'global' || activeCommsTab === 'alliance' ? onlineClient.isMuted(activeCommsTab) : false;

      const renderTacticalChat = () => `
        <div class="tp-chat-cmd-bar">
          <button data-cmd="/estado">/estado</button>
          <button data-cmd="/jaeger">/jaeger</button>
          <button data-cmd="/base">/base</button>
          <button data-cmd="/mision">/mision</button>
          <button data-cmd="/convoy">/convoy</button>
          <button data-cmd="/ayuda">/ayuda</button>
        </div>
        <div class="tp-chat-box" id="tp-chat-feed">${s.tacticalChat
          .map(m => `<div class="tp-chat-row ${m.channel === 'system' ? 'sys' : ''}"><span><b>${m.author}:</b> ${m.body}</span></div>`)
          .join('')}</div>
        <div class="tp-chat-composer">
          <input id="tp-tact-input" maxlength="240" placeholder="Escribe bitácora o comando (/estado, /jaeger, /convoy)..." value="${chatDraft.replace(/"/g, '&quot;')}">
          <button id="tp-tact-send">ENVIAR</button>
        </div>`;

      const renderOnlineChat = (ch: 'global' | 'alliance') => {
        if (!sbConfigured) {
          return `<div class="tp-lock"><b>CANAL ${ch.toUpperCase()} SUPABASE NO CONFIGURADO</b><p>Define VITE_SUPABASE_URL y VITE_SUPABASE_ANON_KEY para habilitar salas multiusuario en tiempo real. Mientras tanto usa <b>TÁCTICO BASE</b> para comandos y bitácora persistente.</p></div>`;
        }
        if (!sbAuth) {
          return `<div class="tp-lock"><b>INICIA SESIÓN O CREA CUENTA PARA EL CANAL ${ch.toUpperCase()}</b><p>Las salas Global y Alianza usan autenticación y moderación real en Supabase.</p></div>`;
        }
        const filteredMsgs = onlineMessages.filter(m => m.channel === ch);
        return `
          <div class="tp-actions">
            <button id="tp-sb-load-chat">↻ SINCRONIZAR</button>
            <button id="tp-sb-mute-ch">${isMuted ? '🔇 SILENCIADO (ACTIVAR)' : '🔊 SILENCIAR CANAL'}</button>
          </div>
          <div class="tp-chat-box" id="tp-chat-feed">${
            isMuted
              ? '<p>Canal silenciado localmente. Pulsa ACTIVAR para ver los mensajes.</p>'
              : filteredMsgs.length
                ? filteredMsgs
                    .map(m => {
                      const canModerate = Boolean(m.sender_id && m.sender_id !== onlineClient.userId);
                      return `<div class="tp-chat-row ${m.isSystem ? 'sys' : ''}"><span><b>${m.sender_name}${m.pending ? ' (pendiente)' : ''}:</b> ${m.body}</span>${
                        canModerate
                          ? `<span class="tp-chat-mod"><button data-report-msg="${m.id}" data-report-user="${m.sender_id}">Reportar</button><button data-block-user="${m.sender_id}">Bloquear</button></span>`
                          : ''
                      }</div>`;
                    })
                    .join('')
                : '<p>Sin mensajes visibles en este canal.</p>'
          }</div>
          <div class="tp-chat-composer">
            <input id="tp-chat-input" maxlength="240" placeholder="Mensaje moderado en canal ${ch.toUpperCase()}..." value="${chatDraft.replace(/"/g, '&quot;')}">
            <button id="tp-chat-send">ENVIAR</button>
          </div>`;
      };

      const renderRegisterLog = () => `
        <div class="tp-grid">
          <article><b>Estadísticas de Combate</b><span>Bajas Kaiju totales: ${s.totalKaijusDefeated} · Mejor Combo: ${s.bestCombo}x · Civiles: ${s.civiliansRescued}</span><strong>RANGO: ${systems.campaignProgress().rank}</strong></article>
          <article><b>Sincronización Offline</b><span>${pendingSync > 0 ? `${pendingSync} evento(s) pendientes` : 'Todo guardado en localStorage y listo'}</span><button id="tp-sync-now">↻ SINCRONIZAR COLA</button></article>
        </div>
        <h3>REGISTRO DE OPERACIONES DEL SHATTERDOME</h3>
        <div class="tp-chat-box">${s.transactions.length ? s.transactions.map(t => `<div class="tp-chat-row sys"><span><b>[${t.kind.toUpperCase()}]</b> ${t.summary}</span></div>`).join('') : '<p>Sin registros recientes.</p>'}</div>`;

      content.innerHTML =
        res +
        `<small>DEFENSA COLECTIVA / ESTRUCTURA DE COMUNICACIONES</small><h2>ALIANZAS Y COMMS MULTICANAL</h2>
        <div class="tp-tabs">
          <button data-ctab="tactical" class="${activeCommsTab === 'tactical' ? 'active' : ''}">TÁCTICO BASE</button>
          <button data-ctab="global" class="${activeCommsTab === 'global' ? 'active' : ''}">GLOBAL ONLINE</button>
          <button data-ctab="alliance" class="${activeCommsTab === 'alliance' ? 'active' : ''}">CHAT ALIANZA</button>
          <button data-ctab="register" class="${activeCommsTab === 'register' ? 'active' : ''}">REGISTRO / RED</button>
        </div>
        ${
          activeCommsTab === 'tactical'
            ? renderTacticalChat()
            : activeCommsTab === 'register'
              ? renderRegisterLog()
              : renderOnlineChat(activeCommsTab)
        }
        <h3>ESTRUCTURA DE ALIANZA Y CUENTA PPDC</h3>
        <div class="tp-grid">
          <article>
            <b>${alliance.name ? `[${alliance.tag}] ${alliance.name} · NV.${alliance.level}` : 'Escuadrón / Alianza del Pacífico'}</b>
            <span>${alliance.name ? `Ventaja activa: ${perkLabel[alliance.perk]}` : 'Registra tu alianza para activar bonificaciones permanentes de armadura, energía o créditos.'}</span>
            <div class="tp-actions" style="flex-wrap:nowrap">
              <input id="tp-alliance-name" maxlength="24" placeholder="Nombre de alianza" value="${alliance.name.replace(/"/g, '&quot;')}">
              <input id="tp-alliance-tag" maxlength="4" style="max-width:84px" placeholder="TAG" value="${alliance.tag.replace(/"/g, '&quot;')}">
            </div>
            <select class="tp-select" id="tp-alliance-perk">
              <option value="armor" ${alliance.perk === 'armor' ? 'selected' : ''}>Estructura Bastión (+Armadura Jaeger)</option>
              <option value="energy" ${alliance.perk === 'energy' ? 'selected' : ''}>Red Arc (+Energía Reactor)</option>
              <option value="credits" ${alliance.perk === 'credits' ? 'selected' : ''}>Logística (+Créditos PPDC)</option>
            </select>
            <div class="tp-actions">
              <button id="tp-create-alliance">${alliance.name ? 'GUARDAR ALIANZA' : 'CREAR ALIANZA'}</button>
              <button id="tp-upgrade-alliance" ${!alliance.name ? 'disabled' : ''}>⬆ MEJORAR NV.${alliance.level + 1}</button>
            </div>
          </article>
          <article>
            <b>Cuenta Supabase PPDC (${isOnline ? 'En línea' : 'Offline'})</b>
            <span>${sbAuth ? `Conectado: ${onlineClient.userEmail}` : sbConfigured ? 'Inicia sesión o registra alias para salas online.' : 'Modo offline/local activo (sin variables VITE_SUPABASE_*)'}</span>
            ${
              sbAuth
                ? `<div class="tp-actions"><button id="tp-sb-load-alliances">EXPLORAR ALIANZAS</button><button id="tp-sb-logout">CERRAR SESIÓN</button></div>`
                : `<div class="tp-tabs" style="margin:4px 0"><button data-amode="login" class="${authMode === 'login' ? 'active' : ''}">ENTRAR</button><button data-amode="signup" class="${authMode === 'signup' ? 'active' : ''}">REGISTRO</button></div>
                   ${authMode === 'signup' ? '<input id="tp-sb-handle" maxlength="20" placeholder="Alias piloto (3-20 chars)">' : ''}
                   <input id="tp-sb-email" type="email" placeholder="Correo electrónico">
                   <input id="tp-sb-pass" type="password" placeholder="Contraseña (10+ caracteres)">
                   <button id="tp-sb-auth" ${!sbConfigured ? 'disabled' : ''}>${authMode === 'signup' ? 'CREAR CUENTA' : 'INICIAR SESIÓN'}</button>`
            }
          </article>
        </div>
        ${
          sbAuth && onlineAlliances.length
            ? `<div class="tp-grid">${onlineAlliances
                .slice(0, 4)
                .map(a => `<article><b>[${a.tag}] ${a.name}</b><span>${a.description}</span><button data-join-alliance="${a.id}">SOLICITAR INGRESO</button></article>`)
                .join('')}</div>`
            : ''
        }
        <p class="tp-note" id="tp-alliance-msg">${onlineStatusMsg}</p>`;

      const feed = content.querySelector('#tp-chat-feed');
      if (feed) feed.scrollTop = feed.scrollHeight;

      content.querySelectorAll('[data-ctab]').forEach(b =>
        b.addEventListener('click', () => {
          const next = b.getAttribute('data-ctab') as 'tactical' | 'global' | 'alliance' | 'register';
          activeCommsTab = next;
          if (next === 'global' || next === 'alliance') onlineChatChannel = next;
          render('alliance');
        })
      );

      content.querySelectorAll('[data-amode]').forEach(b =>
        b.addEventListener('click', () => {
          authMode = (b.getAttribute('data-amode') as 'login' | 'signup') || 'login';
          render('alliance');
        })
      );

      const submitTactical = () => {
        const input = content.querySelector('#tp-tact-input') as HTMLInputElement | null;
        const raw = input?.value ?? chatDraft;
        const r = systems.postTacticalMessage(raw);
        onlineStatusMsg = r.msg;
        if (r.ok) chatDraft = '';
        render('alliance');
        const reInput = content.querySelector('#tp-tact-input') as HTMLInputElement | null;
        reInput?.focus();
      };
      const tactInput = content.querySelector('#tp-tact-input') as HTMLInputElement | null;
      tactInput?.addEventListener('input', () => {
        chatDraft = tactInput.value;
      });
      tactInput?.addEventListener('keydown', ev => {
        if (ev.key === 'Enter') {
          ev.preventDefault();
          submitTactical();
        }
      });
      content.querySelector('#tp-tact-send')?.addEventListener('click', submitTactical);
      content.querySelectorAll('[data-cmd]').forEach(b =>
        b.addEventListener('click', () => {
          const cmd = b.getAttribute('data-cmd') || '/estado';
          const r = systems.postTacticalMessage(cmd);
          onlineStatusMsg = r.msg;
          render('alliance');
        })
      );

      const submitOnlineChat = async () => {
        const input = content.querySelector('#tp-chat-input') as HTMLInputElement | null;
        const body = input?.value ?? chatDraft;
        const r = await onlineClient.sendOnlineChat(body, onlineChatChannel, alliance.name);
        onlineStatusMsg = r.msg;
        if (r.ok && r.entry) {
          chatDraft = '';
          onlineMessages.push(r.entry);
        }
        render('alliance');
      };
      const onlineInput = content.querySelector('#tp-chat-input') as HTMLInputElement | null;
      onlineInput?.addEventListener('input', () => {
        chatDraft = onlineInput.value;
      });
      onlineInput?.addEventListener('keydown', ev => {
        if (ev.key === 'Enter') {
          ev.preventDefault();
          submitOnlineChat();
        }
      });
      content.querySelector('#tp-chat-send')?.addEventListener('click', submitOnlineChat);

      content.querySelector('#tp-sb-mute-ch')?.addEventListener('click', () => {
        if (activeCommsTab === 'global' || activeCommsTab === 'alliance') {
          const mutedNow = onlineClient.toggleMuteChannel(activeCommsTab);
          onlineStatusMsg = mutedNow ? `Canal ${activeCommsTab.toUpperCase()} silenciado.` : `Canal ${activeCommsTab.toUpperCase()} reactivado.`;
          render('alliance');
        }
      });

      content.querySelectorAll('[data-block-user]').forEach(b =>
        b.addEventListener('click', () => {
          const uid = b.getAttribute('data-block-user') || '';
          onlineClient.blockUser(uid);
          onlineMessages = onlineMessages.filter(m => m.sender_id !== uid);
          onlineStatusMsg = `Usuario ${uid.slice(0, 6)} bloqueado localmente y en Supabase.`;
          render('alliance');
        })
      );

      content.querySelectorAll('[data-report-msg]').forEach(b =>
        b.addEventListener('click', async () => {
          const msgId = b.getAttribute('data-report-msg') || '';
          const uid = b.getAttribute('data-report-user');
          const numericId = Number(msgId);
          onlineStatusMsg = await onlineClient.reportMessage(uid, Number.isFinite(numericId) ? numericId : msgId, 'Reporte táctico desde cliente');
          render('alliance');
        })
      );

      content.querySelector('#tp-sync-now')?.addEventListener('click', async () => {
        const resSync = await onlineClient.syncPendingState();
        onlineStatusMsg = resSync.msg;
        render('alliance');
      });

      content.querySelector('#tp-create-alliance')?.addEventListener('click', async () => {
        const name = (content.querySelector('#tp-alliance-name') as HTMLInputElement)?.value.trim() || '';
        const tag = (content.querySelector('#tp-alliance-tag') as HTMLInputElement)?.value.trim() || '';
        const perk = ((content.querySelector('#tp-alliance-perk') as HTMLSelectElement)?.value as AlliancePerk) || 'armor';
        const r = systems.createOrUpdateAlliance(name, tag, perk);
        onlineStatusMsg = r.msg;
        if (r.ok) {
          callbacks.onJaegerSelected?.(s.selectedJaeger);
          if (sbAuth && platformController.isOnline()) {
            const sbRes = await onlineClient.createOnlineAlliance(name, tag || name.slice(0, 4).toUpperCase(), 'Escuadrón Costero PPDC');
            if (sbRes.ok) onlineAlliances = await onlineClient.fetchPublicAlliances();
            onlineStatusMsg = `${r.msg} · ${sbRes.msg}`;
          } else if (!platformController.isOnline()) {
            onlineClient.queueOfflineSyncNote(`Alianza local: ${name}`);
          }
        }
        render('alliance');
      });

      content.querySelector('#tp-alliance-perk')?.addEventListener('change', ev => {
        const perk = (ev.target as HTMLSelectElement).value as AlliancePerk;
        systems.setAlliancePerk(perk);
        callbacks.onJaegerSelected?.(s.selectedJaeger);
        onlineStatusMsg = 'Bonificación táctica de Alianza actualizada.';
        render('alliance');
      });

      content.querySelector('#tp-upgrade-alliance')?.addEventListener('click', () => {
        const r = systems.upgradeAlliance();
        onlineStatusMsg = r.msg;
        if (r.ok) callbacks.onJaegerSelected?.(s.selectedJaeger);
        render('alliance');
      });

      content.querySelector('#tp-sb-auth')?.addEventListener('click', async () => {
        const email = (content.querySelector('#tp-sb-email') as HTMLInputElement)?.value || '';
        const pass = (content.querySelector('#tp-sb-pass') as HTMLInputElement)?.value || '';
        if (authMode === 'signup') {
          const handle = (content.querySelector('#tp-sb-handle') as HTMLInputElement)?.value.trim() || '';
          const r = await onlineClient.signUp(email, pass, handle);
          onlineStatusMsg = r.msg;
        } else {
          const r = await onlineClient.signIn(email, pass);
          onlineStatusMsg = r.msg;
          if (r.ok) {
            onlineAlliances = await onlineClient.fetchPublicAlliances();
            onlineMessages = await onlineClient.fetchChannelMessages(onlineChatChannel);
            if (!realtimeAttached) {
              realtimeAttached = true;
              onlineClient.connectRealtime(msg => {
                onlineMessages.push(msg);
                if (activePanel === 'alliance') render('alliance');
              });
            }
          }
        }
        render('alliance');
      });

      content.querySelector('#tp-sb-logout')?.addEventListener('click', () => {
        onlineClient.signOut();
        onlineStatusMsg = 'Sesión cerrada.';
        render('alliance');
      });
      content.querySelector('#tp-sb-load-alliances')?.addEventListener('click', async () => {
        onlineAlliances = await onlineClient.fetchPublicAlliances();
        render('alliance');
      });
      content.querySelector('#tp-sb-load-chat')?.addEventListener('click', async () => {
        onlineMessages = await onlineClient.fetchChannelMessages(onlineChatChannel);
        render('alliance');
      });
      content.querySelectorAll('[data-join-alliance]').forEach(b =>
        b.addEventListener('click', async () => {
          const r = await onlineClient.requestJoinOnlineAlliance(b.getAttribute('data-join-alliance') || '');
          onlineStatusMsg = r.msg;
          render('alliance');
        })
      );
    } else if (which === 'admin') {
      if (!aiStatusFetched) {
        aiStatusFetched = true;
        fetchWithTimeout('/api/titan-core/status', {}, 6000)
          .then(r => (r.ok ? r.json() : null))
          .then(data => {
            if (data) {
              aiBackendInfo = {
                geminiConfigured: Boolean(data.geminiConfigured),
                model: String(data.model || 'gemini-2.5-flash'),
                status: String(data.message || '')
              };
              if (activePanel === 'admin' && activeAdminTab === 'core') render('admin');
            }
          })
          .catch(() => {
            aiBackendInfo = { geminiConfigured: false, status: 'Sin servidor API: motor local de reglas activo' };
          });
      }

      const dir = systems.getDirectorConfig();
      const evo = s.evolution;
      const tc = systems.getTitanCoreState();
      const customJaegers = s.customJaegers || [];
      const customKaijus = s.customKaijus || [];
      const customMissions = s.customMissions || [];
      const activeCj = systems.getActiveCustomJaeger();
      const statsNow = systems.combatStats();
      const integrityVals = Object.values(s.buildingIntegrity || {});
      const avgIntegrity = integrityVals.length ? integrityVals.reduce((a, b) => a + b, 0) / integrityVals.length : 100;
      const busyBots = new Set(s.builderTasks.map(t => t.botId));
      const idleBotsCount = unlockedBots.filter(id => !busyBots.has(id)).length;
      const curScen = getMissionScenario(s.unlockedMissions);
      const diagNow = evaluateWorldDiagnostics({
        baseLevel,
        storageCap: cap,
        resources: s.resources,
        avgBuildingIntegrity: avgIntegrity,
        selectedJaegerMaint: statsNow.maintenance,
        idleBotsCount,
        evolutionPoints: evo.points,
        unlockedMission: s.unlockedMissions,
        jaegerPower: statsNow.maxArmor * 0.45 + statsNow.attackDamage * 2.2 + statsNow.pulseDamage * 1.4,
        recommendedPower: curScen.kaijuHp * 0.8 + curScen.kaijuDamage * 4,
        supabaseConfigured: onlineClient.isConfigured(),
        supabaseAuthenticated: onlineClient.isAuthenticated(),
        isOnline: platformController.isOnline(),
        geminiConfigured: aiBackendInfo.geminiConfigured
      });

      const activeRoleMeta = TITAN_CORE_ROLE_META[tc.activeRole];
      const unresolvedErrors = tc.errorLog.filter(e => !e.resolved);

      const renderCoreTab = () => `
        <div class="tc-banner">
          <div>
            <small>CEREBRO CENTRAL // TITAN CORE BUILD DIRECTOR</small>
            <h3>ROL ACTIVO: ${activeRoleMeta.label.toUpperCase()} (${activeRoleMeta.badge})</h3>
            <p>${activeRoleMeta.scope} · Ciclos autónomos: ${tc.automation.cycleCount}</p>
          </div>
          <div class="tp-badge-row">
            <span class="tp-badge ok">CONFIRMACIONES: ${tc.pendingConfirmations.length}</span>
            <span class="tp-badge ${unresolvedErrors.length ? 'warn' : 'ok'}">ALERTAS: ${unresolvedErrors.length}</span>
            <span class="tp-badge">${aiBackendInfo.geminiConfigured ? 'GEMINI 4 HYDROGEN' : 'REGLAS LOCALES'}</span>
          </div>
        </div>
        <div class="tc-role-bar" aria-label="Control de acceso basado en roles TITAN CORE">
          ${(Object.keys(TITAN_CORE_ROLE_META) as TitanCoreRole[])
            .map(rId => {
              const rm = TITAN_CORE_ROLE_META[rId];
              return `<button data-tc-role="${rId}" class="${tc.activeRole === rId ? 'active' : ''}">${rm.badge} · ${rm.label}</button>`;
            })
            .join('')}
        </div>
        <div class="tc-ai-box">
          <div class="tp-badge-row">
            <span class="tp-badge ok">INTÉRPRETE IA + AUDITORÍA</span>
            <span class="tp-badge">${tc.lastAiMode === 'gemini' ? 'MODO: GEMINI BACKEND' : 'MODO: DETERMINISTA LOCAL'}</span>
          </div>
          <div class="tp-chat-composer" style="margin:8px 0">
            <input id="tc-ai-input" maxlength="240" placeholder="Ordena a TITAN CORE (ej. 'Diseña campaña en fosa abisal y nuevo Jaeger blindado')..." value="${aiPromptDraft.replace(/"/g, '&quot;')}">
            <button id="tc-ai-send">INTERPRETAR</button>
          </div>
          <div class="tp-actions">
            <button id="tc-run-diag">🔍 DIAGNÓSTICO TOTAL</button>
            <button id="tc-queue-repair">🔧 PROPONER REPARACIÓN BASE (COLA)</button>
            <button id="tc-run-cycle">⚡ EJECUTAR CICLO AUTÓNOMO</button>
            <button id="tc-open-builder">🧱 MODO CONSTRUIR [Y]</button>
            <button id="tc-ai-place-turret">🛡 DESPLEGAR TORRETA IA (3D)</button>
          </div>
          <p id="tc-ai-summary">${tc.lastAiSummary}</p>
        </div>
        <h3>MATRIZ DE SUPERVISIÓN DEL JUEGO (${diagNow.health.length} MÓDULOS)</h3>
        <div class="tc-health-grid">
          ${diagNow.health
            .map(
              h => `<div class="tc-health-card ${h.status}">
                <b>${h.name} · ${h.status === 'nominal' ? 'OK' : h.status === 'warning' ? 'AVISO' : 'DESCONECTADO'}</b>
                <span>${h.detail}</span>
              </div>`
            )
            .join('')}
        </div>
        ${
          diagNow.recommendations.length
            ? `<div class="tc-diff-box"><b>RECOMENDACIONES ACTIVAS:</b> ${diagNow.recommendations.join(' · ')}</div>`
            : ''
        }
        <h3>COLA DE CONFIRMACIÓN HUMANA (${tc.pendingConfirmations.length})</h3>
        <div class="tp-grid">${
          tc.pendingConfirmations.length
            ? tc.pendingConfirmations
                .map(
                  task => `<article>
                    <b>${task.label}</b>
                    <span>Solicitado por ${TITAN_CORE_ROLE_META[task.role].label} · ${Object.keys(task.cost).length ? `Coste: ${fmtCost(task.cost)}` : 'Sin coste económico'}</span>
                    <div class="tp-actions">
                      <button data-tc-approve="${task.id}" class="primary">✔ APROBAR Y EJECUTAR</button>
                      <button data-tc-reject="${task.id}">✖ RECHAZAR</button>
                    </div>
                  </article>`
                )
                .join('')
            : '<article><b>Sin acciones pendientes</b><span>Las propuestas económicas, estructurales o de reparación aparecerán aquí para aprobación humana antes de aplicarse.</span></article>'
        }</div>`;

      const creationKinds: Array<{ id: TitanCoreCreationKind; label: string }> = [
        { id: 'building', label: 'Edificio Shatterdome 3D' },
        { id: 'module', label: 'Módulo de Hangar/Puerto' },
        { id: 'zone', label: 'Zona / Sector Defensivo 3D' },
        { id: 'jaeger', label: 'Jaeger Modular 3D' },
        { id: 'kaiju', label: 'Kaiju Abisal 3D' },
        { id: 'npc', label: 'NPC Especialista 3D' },
        { id: 'bot', label: 'Bot Constructor 3D' },
        { id: 'mission', label: 'Campaña / Nivel Jugable' },
        { id: 'tech', label: 'Tecnología I+D' },
        { id: 'contract', label: 'Contrato Económico PPDC' }
      ];

      const renderCreateTab = () => `
        <div class="tp-grid">
          <article>
            <b>Forja Modular Jaeger 3D en Tiempo Real</b>
            <span>Combina cabeza, torso, brazos, piernas, colores reales y visualiza la unidad en vivo en el Hangar 3D.</span>
            <label class="tp-field-label" for="tp-cj-name">Nombre de Unidad</label>
            <input id="tp-cj-name" maxlength="24" placeholder="Ej. OMEGA-TITÁN MK-IX">
            <label class="tp-field-label" for="tp-cj-chassis">Chasis Base 3D</label>
            <select id="tp-cj-chassis" class="tp-select">
              <option value="gipsy">Gipsy-Class (Mark-III Equilibrado)</option>
              <option value="striker">Striker-Class (Mark-V Interceptor)</option>
              <option value="sentinel">Centinela-IV (Mark-IV Cañón Riel)</option>
              <option value="cherno">Cherno-Class (Mark-I Asalto Pesado)</option>
            </select>
            <div class="tp-grid" style="grid-template-columns:1fr 1fr;gap:6px;margin:4px 0">
              <div><label class="tp-field-label" for="tp-cj-head">Cabeza Conn-Pod</label><select id="tp-cj-head" class="tp-select"><option value="visor">Visor Gipsy</option><option value="crest">Cresta Striker</option><option value="dome">Domo Cherno</option><option value="radar">Radar Centinela</option></select></div>
              <div><label class="tp-field-label" for="tp-cj-torso">Núcleo de Torso</label><select id="tp-cj-torso" class="tp-select"><option value="turbine">Turbina Nuclear</option><option value="v_core">Núcleo en V</option><option value="bastion">Bastión Frontal</option><option value="fortress">Fortaleza Pesada</option></select></div>
              <div><label class="tp-field-label" for="tp-cj-arm">Armamento Brazos</label><select id="tp-cj-arm" class="tp-select"><option value="balanced">Equilibrado</option><option value="blades">Cuchillas Sting</option><option value="railgun">Cañón de Riel</option><option value="tesla">Puños Tesla</option></select></div>
              <div><label class="tp-field-label" for="tp-cj-leg">Piernas / Tren</label><select id="tp-cj-leg" class="tp-select"><option value="standard">Estándar</option><option value="interceptor">Interceptor Ágil</option><option value="heavy">Blindaje Pesado</option></select></div>
            </div>
            <div class="tp-color-row">
              <label>Blindaje <input id="tp-cj-primary" type="color" value="#246e91"></label>
              <label>Acentos <input id="tp-cj-accent" type="color" value="#ff7e29"></label>
            </div>
            <div class="tp-stat-sliders">
              <label><span class="tp-slider-head"><span>Bono Armadura</span><em>+<i id="tp-val-armor">30</i></em></span><input id="tp-cj-armor" type="range" min="0" max="150" step="5" value="30"></label>
              <label><span class="tp-slider-head"><span>Bono Daño</span><em>+<i id="tp-val-power">18</i></em></span><input id="tp-cj-power" type="range" min="0" max="100" step="2" value="18"></label>
              <label><span class="tp-slider-head"><span>Bono Agilidad</span><em>+<i id="tp-val-agility">16</i></em></span><input id="tp-cj-agility" type="range" min="0" max="80" step="2" value="16"></label>
              <label><span class="tp-slider-head"><span>Bono Reactor</span><em>+<i id="tp-val-reactor">25</i></em></span><input id="tp-cj-reactor" type="range" min="0" max="150" step="5" value="25"></label>
            </div>
            <div class="tp-actions">
              <button id="tp-cj-preview">👁 VISTA PREVIA 3D EN HANGAR</button>
              <button id="tp-cj-create" class="primary">FORJAR Y EQUIPAR EN 3D</button>
            </div>
          </article>
          <article>
            <b>Bioforja de Encuentros Kaiju 3D</b>
            <span>Diseña morfología, caparazón, bioluminiscencia y espinas dorsales para combate costero y abisal.</span>
            <label class="tp-field-label" for="tp-ck-name">Designación del Kaiju</label>
            <input id="tp-ck-name" maxlength="26" placeholder="Ej. LEVIATÁN SOLAR">
            <label class="tp-field-label" for="tp-ck-arch">Morfología 3D</label>
            <select id="tp-ck-arch" class="tp-select">
              <option value="armored">Acorazado Costero (Armored)</option>
              <option value="serpent">Serpiente Veloz (Serpent)</option>
              <option value="colossus">Coloso Alfa (Colossus)</option>
            </select>
            <div class="tp-stat-sliders">
              <label><span class="tp-slider-head"><span>Vida Base</span><em><i id="tp-val-ckhp">260</i> HP</em></span><input id="tp-ck-hp" type="range" min="80" max="1800" step="20" value="260"></label>
              <label><span class="tp-slider-head"><span>Daño</span><em><i id="tp-val-ckdmg">18</i></em></span><input id="tp-ck-dmg" type="range" min="6" max="90" step="2" value="18"></label>
              <label><span class="tp-slider-head"><span>Escala 3D</span><em><i id="tp-val-ckscale">1.35</i>x</em></span><input id="tp-ck-scale" type="range" min="0.8" max="2.3" step="0.05" value="1.35"></label>
              <label><span class="tp-slider-head"><span>Oleada / Espinas</span><em><i id="tp-val-ckwaves">1</i>x · <i id="tp-val-ckspines">6</i> esp.</em></span>
                <div style="display:flex;gap:6px"><input id="tp-ck-waves" type="range" min="1" max="5" step="1" value="1"><input id="tp-ck-spines" type="range" min="2" max="10" step="1" value="6"></div>
              </label>
            </div>
            <div class="tp-color-row">
              <label>Bioluminiscencia <input id="tp-ck-color" type="color" value="#ff4626"></label>
              <label>Caparazón <input id="tp-ck-armor" type="color" value="#223634"></label>
            </div>
            <button id="tp-ck-create" class="primary">FORJAR KAIJU EN CATÁLOGO</button>
          </article>
        </div>
        <h3>GENERADOR PROCEDURAL TITAN CORE (10 TIPOS + VERSIONES)</h3>
        <div class="tp-inspect-box">
          <div style="width:100%">
            <div class="tp-actions" style="flex-wrap:wrap">
              <select id="tc-gen-kind" class="tp-select" style="max-width:250px">
                ${creationKinds.map(k => `<option value="${k.id}" ${aiKindDraft === k.id ? 'selected' : ''}>${k.label}</option>`).join('')}
              </select>
              <input id="tc-gen-hint" maxlength="40" placeholder="Nombre o temática opcional..." style="flex:1;min-width:160px;background:#061522;border:1px solid #315365;color:#e9fbff;padding:8px 10px">
              <button id="tc-gen-btn" class="primary">+ GENERAR PROPUESTA</button>
            </div>
          </div>
        </div>
        <div class="tp-grid">${
          tc.creations.length
            ? tc.creations
                .slice(0, 12)
                .map(c => {
                  const prev = c.previousVersions[0];
                  const diffLines = prev
                    ? Object.keys(c.stats)
                        .filter(k => prev.stats[k] !== c.stats[k])
                        .map(k => `${k}: ${prev.stats[k] ?? 0} → ${c.stats[k]}`)
                        .join(' · ') || 'Descripción/visual ajustada'
                    : '';
                  return `<article class="${c.status === 'implemented' ? 'selected' : ''}">
                    <b>[${c.kind.toUpperCase()}] ${c.name} · v${c.version}</b>
                    <span>${c.description}</span>
                    <div class="tp-badge-row">
                      <span class="tp-badge ${c.status === 'implemented' ? 'ok' : ''}">${c.status.toUpperCase()}</span>
                      ${Object.keys(c.cost).length ? `<span class="tp-badge">COSTE: ${fmtCost(c.cost)}</span>` : '<span class="tp-badge ok">SIN COSTE</span>'}
                    </div>
                    ${diffLines ? `<div class="tc-diff-box"><b>DIFF v${prev.version}→v${c.version}:</b> ${diffLines}</div>` : ''}
                    <div class="tp-actions">
                      <button data-tc-bump="${c.id}">↻ EVOLUCIONAR v${c.version + 1}</button>
                      <button data-tc-impl="${c.id}" class="${c.status === 'implemented' ? '' : 'primary'}" ${c.status === 'implemented' ? 'disabled' : ''}>${c.status === 'implemented' ? 'IMPLEMENTADO' : '▶ IMPLEMENTAR'}</button>
                    </div>
                  </article>`;
                })
                .join('')
            : '<article><b>Sin creaciones en cola</b><span>Genera edificios, módulos, NPCs, bots, campañas o tecnologías desde el selector superior.</span></article>'
        }</div>
        <h3>JAEGERS PERSONALIZADOS (${customJaegers.length})</h3>
        <div class="tp-grid">${
          customJaegers.length
            ? customJaegers
                .map(
                  cj => `<article class="${activeCj?.id === cj.id ? 'selected' : ''}">
                    <b><span class="tp-swatch" style="background:${cj.primaryColor}"></span><span class="tp-swatch" style="background:${cj.accentColor}"></span>${cj.name} · Mk.${cj.evolutionLevel}</b>
                    <span>Chasis ${JAEGERS[cj.chassis].name} · +${cj.armorBonus} ARM · +${cj.powerBonus} DAÑO · +${cj.agilityBonus} AGI · +${cj.reactorBonus} EN</span>
                    <div class="tp-actions">
                      <button data-select-cj="${cj.id}" class="${activeCj?.id === cj.id ? 'primary' : ''}">${activeCj?.id === cj.id ? 'EQUIPADO EN 3D' : 'EQUIPAR 3D'}</button>
                      <button data-evolve-cj="${cj.id}">🧬 EVOLUCIONAR (${dir.freeSandbox ? 'GRATIS' : `${1 + Math.floor(cj.evolutionLevel / 2)} ADN`})</button>
                    </div>
                  </article>`
                )
                .join('')
            : '<article><b>Sin Jaegers Custom</b><span>Usa la Forja Modular superior para ensamblar tu primer Titán a medida.</span></article>'
        }</div>
        <h3>BIOFORJA KAIJU CREADA (${customKaijus.length})</h3>
        <div class="tp-grid">${
          customKaijus.length
            ? customKaijus
                .map(
                  ck => `<article>
                    <b><span class="tp-swatch" style="background:${ck.colorHex}"></span>${ck.name} · Gen ${ck.evolutionLevel}</b>
                    <span>Clase ${ck.tier} (${ck.archetype}) · ${ck.hp} HP · ${ck.damage} Daño · ${ck.scale}x escala · ${ck.waveCount}x oleada</span>
                    <div class="tp-actions">
                      <button data-spawn-ck="${ck.id}" class="primary">⚔ DESPLEGAR EN 3D</button>
                      <button data-evolve-ck="${ck.id}">🧬 MUTAR (${dir.freeSandbox ? 'GRATIS' : '1 ADN'})</button>
                    </div>
                  </article>`
                )
                .join('')
            : '<article><b>Sin Kaijus Forjados</b><span>Crea un Kaiju personalizado arriba y pulsa DESPLEGAR EN 3D.</span></article>'
        }</div>`;

      const renderEvolveTab = () => `
        <div class="tp-evo-banner">
          <div>
            <small>LABORATORIO EVOLUTIVO & AUTOMATIZACIÓN DEL PACÍFICO</small>
            <h3>ADN DE EVOLUCIÓN DISPONIBLE: <b>${evo.points}</b></h3>
            <p>Ganas ADN al completar misiones (+1 normal, +3 Jefe, +2 Campaña TITAN CORE) o desde CONTROL.</p>
          </div>
          <div class="tp-badge-row">
            <span class="tp-badge ok">JAEGER ACTIVO: ${activeCj ? activeCj.name : JAEGERS[s.selectedJaeger].name}</span>
            <span class="tp-badge">ESCALA 3D: ${statsNow.visualScale.toFixed(2)}x</span>
            <span class="tp-badge">ARMADURA: ${statsNow.maxArmor} · DAÑO: ${statsNow.attackDamage}</span>
          </div>
        </div>
        <div class="tp-grid">
          <article>
            <b>Evolución Jaeger Global · Era ${evo.jaegerTier}</b>
            <span>+18% Armadura, +14% Daño, +12% Energía, +0.3 Velocidad y escala física progresiva en 3D.</span>
            <strong>BONO ACTUAL: +${(evo.jaegerTier - 1) * 18}% ARM · ESCALA ${(1 + Math.min(0.45, (evo.jaegerTier - 1) * 0.045)).toFixed(2)}x</strong>
            <button data-evo-track="jaeger" class="primary">🧬 EVOLUCIONAR JAEGER (${dir.freeSandbox ? 'GRATIS' : `${evo.jaegerTier} ADN`})</button>
          </article>
          <article>
            <b>Evolución Bastión Shatterdome · Era ${evo.baseTier}</b>
            <span>+20% Producción de recursos y mayor cadencia/daño en Artillería Costera 3D.</span>
            <strong>BONO ACTUAL: +${(evo.baseTier - 1) * 20}% PRODUCCIÓN Y DEFENSA</strong>
            <button data-evo-track="base" class="primary">🧬 EVOLUCIONAR BASTIÓN (${dir.freeSandbox ? 'GRATIS' : `${evo.baseTier} ADN`})</button>
          </article>
          <article>
            <b>Evolución Amenaza Abisal · Fase ${evo.kaijuTier}</b>
            <span>Escala los Kaijus de campaña (+16% HP, +10% daño y mayor escala 3D) para retos extremos.</span>
            <strong>FASE ACTUAL: +${(evo.kaijuTier - 1) * 16}% HP KAIJU</strong>
            <button data-evo-track="kaiju" class="primary">🧬 EVOLUCIONAR KAIJUS (${dir.freeSandbox ? 'GRATIS' : `${evo.kaijuTier} ADN`})</button>
          </article>
        </div>
        <h3>POLÍTICAS AUTÓNOMAS DE TITAN CORE</h3>
        <div class="tp-toggle-grid">
          <button data-tc-auto="enabled" class="${tc.automation.enabled ? 'on' : ''}">
            <b>SUPERVISIÓN AUTÓNOMA</b>
            <span>${tc.automation.enabled ? 'ACTIVA · Ciclos periódicos sin gasto silencioso' : 'PAUSADA'}</span>
          </button>
          <button data-tc-auto="autoDiagnose" class="${tc.automation.autoDiagnose ? 'on' : ''}">
            <b>AUTO-DIAGNÓSTICO</b>
            <span>${tc.automation.autoDiagnose ? 'ACTIVO · Revisa módulos cada ciclo' : 'INACTIVO'}</span>
          </button>
          <button data-tc-auto="autoProposeCampaigns" class="${tc.automation.autoProposeCampaigns ? 'on' : ''}">
            <b>AUTO-PROPUESTA CAMPAÑAS</b>
            <span>${tc.automation.autoProposeCampaigns ? 'ACTIVA · Propone campañas adaptativas' : 'MANUAL'}</span>
          </button>
        </div>
        <h3>CAMPAÑAS PERSONALIZADAS ACTIVAS (${customMissions.length})</h3>
        <div class="tp-grid">${
          customMissions.length
            ? customMissions
                .map(
                  cm => `<article>
                    <b>${cm.name}</b>
                    <span>${cm.sector} · ${cm.waveCount}x ${cm.kaijuName} (${cm.kaijuHp} HP) · +${cm.rewardCredits} CR</span>
                    <button data-deploy-cm="${cm.id}" class="primary">▶ DESPLEGAR EN COMBATE 3D</button>
                  </article>`
                )
                .join('')
            : '<article><b>Sin campañas implementadas</b><span>Implementa una campaña desde el Generador TITAN CORE para desplegarla aquí.</span></article>'
        }</div>`;

      const renderRegistryTab = () => `
        <h3>PUNTOS DE REVERSIÓN (ROLLBACK SEGURO · ${tc.rollbackPoints.length})</h3>
        <div class="tp-grid">${
          tc.rollbackPoints.length
            ? tc.rollbackPoints
                .map(
                  rb => `<article>
                    <b>${rb.label}</b>
                    <span>Rol: ${TITAN_CORE_ROLE_META[rb.role].label} · ${new Date(rb.ts).toLocaleTimeString('es-ES')}</span>
                    <button data-tc-rollback="${rb.id}">↺ REVERTIR A ESTE PUNTO</button>
                  </article>`
                )
                .join('')
            : '<article><b>Sin snapshots aún</b><span>Cada aprobación o cambio crítico guarda automáticamente un punto de restauración aquí.</span></article>'
        }</div>
        <h3>REGISTRO DE ERRORES Y ALERTAS (${tc.errorLog.length})</h3>
        <div class="tp-grid">${
          tc.errorLog.length
            ? tc.errorLog
                .slice(0, 8)
                .map(
                  err => `<article class="${err.resolved ? 'done' : ''}">
                    <b>[${err.severity.toUpperCase()}] ${err.module}</b>
                    <span>${err.message}</span>
                    <button data-tc-resolve-err="${err.id}" ${err.resolved ? 'disabled' : ''}>${err.resolved ? '✔ RESUELTO' : 'MARCAR RESUELTO'}</button>
                  </article>`
                )
                .join('')
            : '<article><b>Cero errores detectados</b><span>Todos los sistemas 3D, economía y red operan sin excepciones.</span></article>'
        }</div>
        <h3>BITÁCORA DE AUDITORÍA TITAN CORE (${tc.auditLog.length})</h3>
        <div class="tp-chat-box">${
          tc.auditLog.length
            ? tc.auditLog
                .slice(0, 30)
                .map(
                  a => `<div class="tp-chat-row sys"><span><b>[${a.outcome.toUpperCase()} · ${TITAN_CORE_ROLE_META[a.role].badge}]</b> ${a.action}: ${a.details}</span></div>`
                )
                .join('')
            : '<p>Sin eventos de auditoría todavía.</p>'
        }</div>`;

      const renderControlTab = () => `
        <div class="tp-toggle-grid">
          <button data-dir-toggle="freeSandbox" class="${dir.freeSandbox ? 'on' : ''}">
            <b>MODO SANDBOX LIBRE</b>
            <span>${dir.freeSandbox ? 'ACTIVO · Todo desbloqueado y costo 0' : 'INACTIVO · Progresión estándar'}</span>
          </button>
          <button data-dir-toggle="godMode" class="${dir.godMode ? 'on' : ''}">
            <b>BLINDAJE INMORTAL</b>
            <span>${dir.godMode ? 'ACTIVO · Sin daño en combate' : 'INACTIVO · Daño normal'}</span>
          </button>
          <button data-dir-toggle="infiniteEnergy" class="${dir.infiniteEnergy ? 'on' : ''}">
            <b>ENERGÍA INFINITA</b>
            <span>${dir.infiniteEnergy ? 'ACTIVO · Pulso y turbo ilimitados' : 'INACTIVO · Consumo de reactor'}</span>
          </button>
        </div>
        <div class="tp-grid">
          <article>
            <b>Inyección Directa de Recursos</b>
            <span>Suma instantánea de Aleación, Energía, Comp., Materiales, Datos, Créditos y ADN de Evolución.</span>
            <div class="tp-actions">
              <button id="tp-dir-grant" class="primary">+2,500 RECURSOS Y +10 ADN</button>
              <button id="tp-dir-finish">COMPLETAR OBRAS Y MÓDULOS</button>
              <button id="tp-dir-heal">CURAR Y RECARGAR JAEGER</button>
            </div>
          </article>
          <article>
            <b>Multiplicadores y Ritmo de Mundo</b>
            <span>Producción de base (${dir.ecoMult}x) y velocidad de simulación 3D (${dir.timeScale}x).</span>
            <label class="tp-field-label" for="tp-dir-ecomult">Multiplicador Economía PPDC</label>
            <select id="tp-dir-ecomult" class="tp-select">
              ${[1, 2, 5, 10].map(m => `<option value="${m}" ${dir.ecoMult === m ? 'selected' : ''}>Economía ${m}x</option>`).join('')}
            </select>
            <label class="tp-field-label" for="tp-dir-timescale">Velocidad Simulación Combate</label>
            <select id="tp-dir-timescale" class="tp-select">
              ${[1, 2, 4].map(t => `<option value="${t}" ${dir.timeScale === t ? 'selected' : ''}>Tiempo ${t}x</option>`).join('')}
            </select>
          </article>
          <article>
            <b>Selector de Frente Táctico (1 → ∞)</b>
            <span>Nivel máximo desbloqueado actual: Nivel ${s.unlockedMissions}. Salta y despliega cualquier sector al instante.</span>
            <div class="tp-chat-composer" style="margin:4px 0">
              <input id="tp-dir-level-input" type="number" min="1" max="9999" value="${s.unlockedMissions}" aria-label="Nivel de misión destino">
              <button id="tp-dir-jump-btn">DESPLEGAR NIVEL</button>
            </div>
          </article>
          <article>
            <b>Respaldo JSON de Partida</b>
            <span>Exporta o importa el estado completo (base, Jaegers, Kaijus y evoluciones).</span>
            <textarea id="tp-dir-json" class="tp-json-box" placeholder="Pulsa EXPORTAR JSON o pega aquí un respaldo...">${adminJsonDraft.replace(/</g, '&lt;')}</textarea>
            <div class="tp-actions">
              <button id="tp-dir-export">EXPORTAR JSON</button>
              <button id="tp-dir-import">IMPORTAR JSON</button>
              <button id="tp-dir-reset">RESTAURAR FÁBRICA</button>
            </div>
          </article>
        </div>`;

      content.innerHTML =
        res +
        `<small>DIRECTOR SUPREMO // TITAN CORE [O]</small><h2>TITAN CORE: ADMINISTRACIÓN, FORJA 3D Y EVOLUCIÓN</h2>
        <div class="tp-tabs">
          <button data-admtab="core" class="${activeAdminTab === 'core' ? 'active' : ''}">TITAN CORE (${tc.pendingConfirmations.length})</button>
          <button data-admtab="create" class="${activeAdminTab === 'create' ? 'active' : ''}">FORJA 3D & GENERADOR</button>
          <button data-admtab="evolve" class="${activeAdminTab === 'evolve' ? 'active' : ''}">EVOLUCIÓN & CAMPAÑAS</button>
          <button data-admtab="registry" class="${activeAdminTab === 'registry' ? 'active' : ''}">AUDITORÍA & ROLLBACK</button>
          <button data-admtab="control" class="${activeAdminTab === 'control' ? 'active' : ''}">CONTROL SANDBOX</button>
        </div>
        ${
          activeAdminTab === 'core'
            ? renderCoreTab()
            : activeAdminTab === 'create'
              ? renderCreateTab()
              : activeAdminTab === 'evolve'
                ? renderEvolveTab()
                : activeAdminTab === 'registry'
                  ? renderRegistryTab()
                  : renderControlTab()
        }
        <p class="tp-note" id="tp-admin-msg">${adminStatusMsg || 'TITAN CORE supervisa todos los módulos, protege la economía con confirmación humana y aplica cambios reales en 3D.'}</p>`;

      content.querySelectorAll('[data-admtab]').forEach(b =>
        b.addEventListener('click', () => {
          activeAdminTab = (b.getAttribute('data-admtab') as 'core' | 'create' | 'evolve' | 'registry' | 'control') || 'core';
          render('admin');
        })
      );

      // TITAN CORE Role Switcher, AI Command Console, Diagnostics, Confirmation & Rollback
      content.querySelectorAll('[data-tc-role]').forEach(b =>
        b.addEventListener('click', () => {
          const role = b.getAttribute('data-tc-role') as TitanCoreRole;
          systems.setTitanCoreRole(role);
          adminStatusMsg = `Rol cambiado a ${TITAN_CORE_ROLE_META[role].label}.`;
          render('admin');
        })
      );

      const aiInput = content.querySelector('#tc-ai-input') as HTMLInputElement | null;
      aiInput?.addEventListener('input', () => {
        aiPromptDraft = aiInput.value;
      });
      const submitAiCommand = async () => {
        const cmd = (aiInput?.value ?? aiPromptDraft).trim();
        if (!cmd) {
          adminStatusMsg = 'Escribe una instrucción para TITAN CORE.';
          render('admin');
          return;
        }
        aiPromptDraft = '';
        adminStatusMsg = 'TITAN CORE interpretando orden...';
        let summary = '';
        let mode: 'local_rules' | 'gemini' | 'error' = 'local_rules';
        let proposedKinds: TitanCoreCreationKind[] = [];
        try {
          const resp = await fetchWithTimeout('/api/titan-core/interpret', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              command: cmd,
              role: systems.getTitanCoreState().activeRole,
              worldContext: {
                baseLevel: systems.getBaseLevel(),
                unlockedMission: systems.snapshot().unlockedMissions,
                recommendations: diagNow.recommendations
              }
            })
          });
          const data = await resp.json();
          summary = String(data.summary || '');
          mode = data.mode === 'gemini' ? 'gemini' : 'local_rules';
          proposedKinds = Array.isArray(data.proposedKinds) ? (data.proposedKinds as TitanCoreCreationKind[]) : [];
        } catch {
          const localRes = interpretLocalCommand(cmd, systems.getTitanCoreState().activeRole, {
            baseLevel: systems.getBaseLevel(),
            unlockedMission: systems.snapshot().unlockedMissions,
            diagRecommendations: diagNow.recommendations
          });
          summary = localRes.summary;
          proposedKinds = localRes.proposedKinds;
        }
        systems.logAiInteraction(summary, mode);
        const createdNames: string[] = [];
        for (const kind of proposedKinds.slice(0, 3)) {
          const prop = systems.proposeTitanCoreContent(kind, cmd);
          if (prop.ok && prop.item) createdNames.push(`${prop.item.name} [${prop.item.kind}]`);
        }
        adminStatusMsg = createdNames.length
          ? `${summary} Propuestas listas: ${createdNames.join(', ')}.`
          : summary;
        render('admin');
      };
      aiInput?.addEventListener('keydown', ev => {
        if (ev.key === 'Enter') {
          ev.preventDefault();
          void submitAiCommand();
        }
      });
      content.querySelector('#tc-ai-send')?.addEventListener('click', () => {
        void submitAiCommand();
      });

      content.querySelector('#tc-run-diag')?.addEventListener('click', () => {
        const resDiag = systems.runTitanCoreDiagnostics({
          supabaseConfigured: onlineClient.isConfigured(),
          supabaseAuthenticated: onlineClient.isAuthenticated(),
          isOnline: platformController.isOnline(),
          geminiConfigured: aiBackendInfo.geminiConfigured
        });
        adminStatusMsg = `Diagnóstico completado: ${resDiag.warnings.length} alerta(s), ${resDiag.recommendations.length} recomendación(es).`;
        render('admin');
      });

      content.querySelector('#tc-queue-repair')?.addEventListener('click', () => {
        const resRep = systems.queueBaseRepairConfirmation();
        adminStatusMsg = resRep.msg;
        render('admin');
      });

      content.querySelector('#tc-run-cycle')?.addEventListener('click', () => {
        const resCycle = systems.runTitanCoreCycle({
          supabaseConfigured: onlineClient.isConfigured(),
          supabaseAuthenticated: onlineClient.isAuthenticated(),
          isOnline: platformController.isOnline(),
          geminiConfigured: aiBackendInfo.geminiConfigured
        });
        adminStatusMsg = resCycle.summary;
        render('admin');
      });

      content.querySelector('#tc-open-builder')?.addEventListener('click', () => {
        callbacks.onCameraPreset?.('build');
        close();
      });

      content.querySelector('#tc-ai-place-turret')?.addEventListener('click', () => {
        const items = systems.getEarthWarsBase();
        const lasers = items.filter(i => i.kind === 'turret_laser').length;
        const missiles = items.filter(i => i.kind === 'turret_missile').length;
        const shields = items.filter(i => i.kind === 'shield_gen').length;
        const pick =
          lasers <= missiles ? 'turret_laser' : shields < 1 ? 'shield_gen' : 'turret_missile';
        callbacks.onBuildRecommendedStructure?.(pick);
        callbacks.onCameraPreset?.('build');
        close();
      });

      content.querySelectorAll('[data-tc-approve]').forEach(b =>
        b.addEventListener('click', () => {
          const resApp = systems.approveTitanCoreTask(b.getAttribute('data-tc-approve') || '');
          adminStatusMsg = resApp.msg;
          if (resApp.ok) {
            callbacks.onDirectorUpdated?.(true);
            void onlineClient.syncTitanCoreState(systems.getTitanCoreState());
          }
          render('admin');
        })
      );

      content.querySelectorAll('[data-tc-reject]').forEach(b =>
        b.addEventListener('click', () => {
          const resRej = systems.rejectTitanCoreTask(b.getAttribute('data-tc-reject') || '');
          adminStatusMsg = resRej.msg;
          render('admin');
        })
      );

      content.querySelector('#tc-gen-kind')?.addEventListener('change', ev => {
        aiKindDraft = ((ev.target as HTMLSelectElement).value as TitanCoreCreationKind) || 'building';
      });

      content.querySelector('#tc-gen-btn')?.addEventListener('click', () => {
        const kind = ((content.querySelector('#tc-gen-kind') as HTMLSelectElement)?.value as TitanCoreCreationKind) || aiKindDraft;
        const hint = (content.querySelector('#tc-gen-hint') as HTMLInputElement)?.value || '';
        const resProp = systems.proposeTitanCoreContent(kind, hint);
        adminStatusMsg = resProp.msg;
        render('admin');
      });

      content.querySelectorAll('[data-tc-bump]').forEach(b =>
        b.addEventListener('click', () => {
          const id = b.getAttribute('data-tc-bump') || '';
          const curItem = systems.getTitanCoreState().creations.find(c => c.id === id);
          if (!curItem) return;
          const bumpedStats: Record<string, number> = {};
          for (const [k, v] of Object.entries(curItem.stats)) {
            bumpedStats[k] = Math.round(v * 1.15);
          }
          const resUpd = systems.updateTitanCoreCreation(id, { stats: bumpedStats });
          adminStatusMsg = resUpd.msg;
          render('admin');
        })
      );

      content.querySelectorAll('[data-tc-impl]').forEach(b =>
        b.addEventListener('click', () => {
          const id = b.getAttribute('data-tc-impl') || '';
          const resImpl = systems.requestImplementCreation(id);
          adminStatusMsg = resImpl.msg;
          if (resImpl.ok && !resImpl.queuedForConfirmation) {
            callbacks.onDirectorUpdated?.(true);
            void onlineClient.syncTitanCoreState(systems.getTitanCoreState());
          }
          render('admin');
        })
      );

      content.querySelectorAll('[data-tc-auto]').forEach(b =>
        b.addEventListener('click', () => {
          const key = b.getAttribute('data-tc-auto') as 'enabled' | 'autoDiagnose' | 'autoProposeCampaigns';
          const curAuto = systems.getTitanCoreState().automation;
          systems.setTitanCoreAutomation({ [key]: !curAuto[key] });
          adminStatusMsg = `Automatización ${key}: ${!curAuto[key] ? 'ACTIVADA' : 'DESACTIVADA'}.`;
          render('admin');
        })
      );

      content.querySelectorAll('[data-deploy-cm]').forEach(b =>
        b.addEventListener('click', () => {
          const cmId = b.getAttribute('data-deploy-cm') || '';
          const cm = systems.snapshot().customMissions.find(m => m.id === cmId);
          if (!cm) return;
          close();
          callbacks.onDeployCustomMission?.(cm);
        })
      );

      content.querySelectorAll('[data-tc-rollback]').forEach(b =>
        b.addEventListener('click', () => {
          const rbId = b.getAttribute('data-tc-rollback') || '';
          const resRb = systems.rollbackTitanCorePoint(rbId);
          adminStatusMsg = resRb.msg;
          if (resRb.ok) callbacks.onDirectorUpdated?.(true);
          render('admin');
        })
      );

      content.querySelectorAll('[data-tc-resolve-err]').forEach(b =>
        b.addEventListener('click', () => {
          const errId = b.getAttribute('data-tc-resolve-err') || '';
          systems.resolveTitanCoreError(errId);
          adminStatusMsg = 'Alerta marcada como resuelta.';
          render('admin');
        })
      );

      content.querySelectorAll('[data-dir-toggle]').forEach(b =>
        b.addEventListener('click', () => {
          const key = b.getAttribute('data-dir-toggle') as 'freeSandbox' | 'godMode' | 'infiniteEnergy';
          const cur = systems.getDirectorConfig();
          systems.setDirectorConfig({ [key]: !cur[key] });
          adminStatusMsg = `Parámetro ${key} ${!cur[key] ? 'ACTIVADO' : 'DESACTIVADO'}.`;
          callbacks.onDirectorUpdated?.(key === 'godMode' || key === 'infiniteEnergy');
          render('admin');
        })
      );

      content.querySelector('#tp-dir-grant')?.addEventListener('click', () => {
        systems.adminGrantResources(
          { alloy: 2500, energy: 2500, components: 2500, materials: 2500, research: 500, credits: 2500 },
          10
        );
        adminStatusMsg = 'Inyectados +2,500 en todos los recursos (+500 Datos) y +10 ADN de Evolución.';
        callbacks.onDirectorUpdated?.(false);
        render('admin');
      });

      content.querySelector('#tp-dir-finish')?.addEventListener('click', () => {
        const count = systems.adminCompleteAllTasks();
        adminStatusMsg = count > 0 ? `Completadas al instante ${count} tareas de obra, módulos y convoyes.` : 'No había tareas pendientes; instalaciones sincronizadas.';
        callbacks.onDirectorUpdated?.(false);
        render('admin');
      });

      content.querySelector('#tp-dir-heal')?.addEventListener('click', () => {
        systems.repairJaegerMaintenance(s.selectedJaeger, true);
        adminStatusMsg = 'Jaeger reparado al 100%, armadura completa y reactor cargado.';
        callbacks.onDirectorUpdated?.(true);
        render('admin');
      });

      content.querySelector('#tp-dir-ecomult')?.addEventListener('change', ev => {
        const val = Number((ev.target as HTMLSelectElement).value) || 1;
        systems.setDirectorConfig({ ecoMult: val });
        adminStatusMsg = `Multiplicador económico establecido en ${val}x.`;
        callbacks.onDirectorUpdated?.(false);
        render('admin');
      });

      content.querySelector('#tp-dir-timescale')?.addEventListener('change', ev => {
        const val = Number((ev.target as HTMLSelectElement).value) || 1;
        systems.setDirectorConfig({ timeScale: val });
        adminStatusMsg = `Velocidad de simulación 3D fijada en ${val}x.`;
        render('admin');
      });

      content.querySelector('#tp-dir-jump-btn')?.addEventListener('click', () => {
        const input = content.querySelector('#tp-dir-level-input') as HTMLInputElement | null;
        const target = systems.adminJumpToMission(Number(input?.value) || 1);
        adminStatusMsg = `Desplegando frente táctico Nivel ${target}...`;
        close();
        callbacks.onMissionDeploy?.(target);
      });

      content.querySelector('#tp-dir-export')?.addEventListener('click', () => {
        adminJsonDraft = systems.exportSaveJson();
        adminStatusMsg = 'Respaldo JSON exportado en el cuadro inferior.';
        render('admin');
      });

      content.querySelector('#tp-dir-import')?.addEventListener('click', () => {
        const box = content.querySelector('#tp-dir-json') as HTMLTextAreaElement | null;
        const raw = box?.value ?? adminJsonDraft;
        const resImp = systems.importSaveJson(raw);
        adminStatusMsg = resImp.msg;
        if (resImp.ok) callbacks.onDirectorUpdated?.(true);
        render('admin');
      });

      content.querySelector('#tp-dir-reset')?.addEventListener('click', () => {
        systems.reset();
        adminJsonDraft = '';
        adminStatusMsg = 'Progreso restaurado a estado inicial de fábrica.';
        callbacks.onDirectorUpdated?.(true);
        render('admin');
      });

      const bindRangeLabel = (inputId: string, labelId: string) => {
        const inp = content.querySelector(inputId) as HTMLInputElement | null;
        const lbl = content.querySelector(labelId);
        inp?.addEventListener('input', () => {
          if (lbl) lbl.textContent = inp.value;
        });
      };
      bindRangeLabel('#tp-cj-armor', '#tp-val-armor');
      bindRangeLabel('#tp-cj-power', '#tp-val-power');
      bindRangeLabel('#tp-cj-agility', '#tp-val-agility');
      bindRangeLabel('#tp-cj-reactor', '#tp-val-reactor');
      bindRangeLabel('#tp-ck-hp', '#tp-val-ckhp');
      bindRangeLabel('#tp-ck-dmg', '#tp-val-ckdmg');
      bindRangeLabel('#tp-ck-scale', '#tp-val-ckscale');
      bindRangeLabel('#tp-ck-waves', '#tp-val-ckwaves');
      bindRangeLabel('#tp-ck-spines', '#tp-val-ckspines');

      const readModularForm = (): JaegerModularVisual3d => ({
        chassis: ((content.querySelector('#tp-cj-chassis') as HTMLSelectElement)?.value as JaegerId) || 'gipsy',
        headStyle: ((content.querySelector('#tp-cj-head') as HTMLSelectElement)?.value as JaegerHeadStyle) || 'visor',
        torsoStyle: ((content.querySelector('#tp-cj-torso') as HTMLSelectElement)?.value as JaegerTorsoStyle) || 'turbine',
        armStyle: ((content.querySelector('#tp-cj-arm') as HTMLSelectElement)?.value as JaegerArmStyle) || 'balanced',
        legStyle: ((content.querySelector('#tp-cj-leg') as HTMLSelectElement)?.value as JaegerLegStyle) || 'standard',
        primaryColor: (content.querySelector('#tp-cj-primary') as HTMLInputElement)?.value || '#246e91',
        accentColor: (content.querySelector('#tp-cj-accent') as HTMLInputElement)?.value || '#ff7e29'
      });

      content.querySelector('#tp-cj-preview')?.addEventListener('click', () => {
        const modular = readModularForm();
        callbacks.onPreviewModularJaeger?.(modular);
        adminStatusMsg = `Vista previa 3D aplicada en el Hangar (${modular.chassis} · ${modular.headStyle}/${modular.armStyle}).`;
        const msgEl = content.querySelector('#tp-admin-msg');
        if (msgEl) msgEl.textContent = adminStatusMsg;
      });

      content.querySelector('#tp-cj-create')?.addEventListener('click', () => {
        const name = (content.querySelector('#tp-cj-name') as HTMLInputElement)?.value || '';
        const modular = readModularForm();
        const armorBonus = Number((content.querySelector('#tp-cj-armor') as HTMLInputElement)?.value || 30);
        const powerBonus = Number((content.querySelector('#tp-cj-power') as HTMLInputElement)?.value || 18);
        const agilityBonus = Number((content.querySelector('#tp-cj-agility') as HTMLInputElement)?.value || 16);
        const reactorBonus = Number((content.querySelector('#tp-cj-reactor') as HTMLInputElement)?.value || 25);
        const resCj = systems.createModularJaegerWithCore({
          name,
          chassis: modular.chassis,
          headStyle: modular.headStyle,
          torsoStyle: modular.torsoStyle,
          armStyle: modular.armStyle,
          legStyle: modular.legStyle,
          primaryColor: modular.primaryColor,
          accentColor: modular.accentColor,
          armorBonus,
          powerBonus,
          agilityBonus,
          reactorBonus
        });
        adminStatusMsg = resCj.msg;
        if (resCj.ok) {
          callbacks.onDirectorUpdated?.(true);
        }
        render('admin');
      });

      content.querySelectorAll('[data-select-cj]').forEach(b =>
        b.addEventListener('click', () => {
          const id = b.getAttribute('data-select-cj') || '';
          if (systems.selectCustomJaeger(id)) {
            adminStatusMsg = 'Jaeger personalizado equipado y reconstruido en 3D.';
            callbacks.onDirectorUpdated?.(true);
            render('admin');
          }
        })
      );

      content.querySelectorAll('[data-evolve-cj]').forEach(b =>
        b.addEventListener('click', () => {
          const id = b.getAttribute('data-evolve-cj') || '';
          const resEvo = systems.evolveCustomJaeger(id);
          adminStatusMsg = resEvo.msg;
          if (resEvo.ok) callbacks.onDirectorUpdated?.(true);
          render('admin');
        })
      );

      content.querySelector('#tp-ck-create')?.addEventListener('click', () => {
        const name = (content.querySelector('#tp-ck-name') as HTMLInputElement)?.value || '';
        const archetype = ((content.querySelector('#tp-ck-arch') as HTMLSelectElement)?.value as KaijuArchetype) || 'armored';
        const hp = Number((content.querySelector('#tp-ck-hp') as HTMLInputElement)?.value || 260);
        const damage = Number((content.querySelector('#tp-ck-dmg') as HTMLInputElement)?.value || 18);
        const scale = Number((content.querySelector('#tp-ck-scale') as HTMLInputElement)?.value || 1.35);
        const waveCount = Number((content.querySelector('#tp-ck-waves') as HTMLInputElement)?.value || 1);
        const colorHex = (content.querySelector('#tp-ck-color') as HTMLInputElement)?.value || '#ff4626';
        const armorHex = (content.querySelector('#tp-ck-armor') as HTMLInputElement)?.value || '#223634';
        const dorsalSpines = Number((content.querySelector('#tp-ck-spines') as HTMLInputElement)?.value || 6);
        const resCk = systems.createCustomKaiju({
          name,
          archetype,
          hp,
          damage,
          scale,
          waveCount,
          colorHex,
          armorHex,
          dorsalSpines
        });
        adminStatusMsg = resCk.msg;
        render('admin');
      });

      content.querySelectorAll('[data-spawn-ck]').forEach(b =>
        b.addEventListener('click', () => {
          const id = b.getAttribute('data-spawn-ck') || '';
          const bp = systems.snapshot().customKaijus.find(k => k.id === id);
          if (!bp) return;
          adminStatusMsg = `Desplegando encuentro 3D: ${bp.name}...`;
          close();
          callbacks.onSpawnCustomKaiju?.(bp);
        })
      );

      content.querySelectorAll('[data-evolve-ck]').forEach(b =>
        b.addEventListener('click', () => {
          const id = b.getAttribute('data-evolve-ck') || '';
          const resEvo = systems.evolveCustomKaiju(id);
          adminStatusMsg = resEvo.msg;
          render('admin');
        })
      );

      content.querySelectorAll('[data-evo-track]').forEach(b =>
        b.addEventListener('click', () => {
          const track = b.getAttribute('data-evo-track') as 'jaeger' | 'base' | 'kaiju';
          const resTr = systems.evolveTrack(track);
          adminStatusMsg = resTr.msg;
          if (resTr.ok) callbacks.onDirectorUpdated?.(track === 'jaeger');
          render('admin');
        })
      );
    } else if (which === 'rewards') {
      const daily = systems.getDailyRewardStatus();
      const achs = systems.getAchievements();
      const claimedCount = achs.filter(a => a.claimed).length;
      const readyCount = achs.filter(a => a.unlocked && !a.claimed).length;

      content.innerHTML =
        res +
        `<small>RECOMPENSAS Y PROGRESO PPDC</small>
        <h2>DIARIO DE 7 DÍAS Y MEDALLAS (${claimedCount}/${achs.length})</h2>
        <div class="tp-inspect-box" style="margin:6px 0 12px">
          <div>
            <h4>RACHA DIARIA · ${daily.streak} DÍA${daily.streak === 1 ? '' : 'S'}</h4>
            <p>${daily.canClaim ? `Siguiente entrega disponible: <b>${daily.tier.label}</b> (${fmtCost(daily.tier.resources)}).` : 'Ya reclamaste el suministro de hoy. ¡Vuelve mañana para mantener tu racha!'}</p>
            <div class="tp-actions">
              <button id="tp-claim-daily" class="primary" ${daily.canClaim ? '' : 'disabled'}>${daily.canClaim ? `★ RECLAMAR ${daily.tier.label.toUpperCase()}` : '✔ RECLAMADO HOY'}</button>
              <button id="tp-go-wave" class="tp-wave-btn">∞ JUGAR OLEADA INFINITA (RÉCORD: ${s.bestWave || 0})</button>
            </div>
          </div>
        </div>
        <div class="tp-daily-strip">${daily.track
          .map(t => {
            const isToday = t.day === daily.nextDayNumber;
            const isPast = daily.alreadyClaimed ? t.day <= daily.nextDayNumber : t.day < daily.nextDayNumber;
            return `<div class="tp-daily-card ${isPast ? 'done' : isToday ? 'ready' : ''}">
              <b>DÍA ${t.day}</b>
              <small>${fmtCost(t.resources)}</small>
              ${t.item ? `<span>+${t.itemCount || 1}x ${t.item === 'repairKit' ? 'Kit' : t.item === 'armorParts' ? 'Blind.' : 'Datos'}</span>` : ''}
            </div>`;
          })
          .join('')}</div>
        <h3>MEDALLAS Y LOGROS DE COMBATE (${readyCount} LISTAS PARA RECLAMAR)</h3>
        <div class="tp-grid">${achs
          .map(a => {
            const pct = Math.min(100, Math.round((a.progress / Math.max(1, a.target)) * 100));
            return `<article class="${a.claimed ? 'done' : a.unlocked ? 'selected' : ''}">
              <b>${a.title}</b>
              <span>${a.desc}</span>
              <div class="tp-stat-bars"><div><label>${a.category.toUpperCase()} <em>${a.progress}/${a.target}</em></label><i><b style="width:${pct}%"></b></i></div></div>
              <small class="tp-cost">RECOMPENSA: ${fmtCost(a.reward)} · +${a.xpReward} XP</small>
              <button data-claim-ach="${a.id}" ${a.unlocked && !a.claimed ? '' : 'disabled'}>${a.claimed ? '✔ RECLAMADA' : a.unlocked ? '★ RECLAMAR' : 'EN PROGRESO'}</button>
            </article>`;
          })
          .join('')}</div>
        <p class="tp-note" id="tp-rewards-msg">Bajas totales: <b>${s.totalKaijusDefeated}</b> · Parries perfectos: <b>${s.totalParries || 0}</b> · Furias activadas: <b>${s.totalOverdrives || 0}</b> · Combo máx.: <b>${s.bestCombo}x</b> · Mejor oleada: <b>${s.bestWave || 0}</b>.</p>`;

      content.querySelector('#tp-claim-daily')?.addEventListener('click', () => {
        const resDaily = systems.claimDailyReward();
        sfx.playRadioChime();
        render('rewards');
        const msg = content.querySelector('#tp-rewards-msg');
        if (msg) msg.textContent = resDaily.msg;
      });
      content.querySelector('#tp-go-wave')?.addEventListener('click', () => {
        close();
        callbacks.onDeployWaveDefense?.();
      });
      content.querySelectorAll('[data-claim-ach]').forEach(b =>
        b.addEventListener('click', () => {
          const id = b.getAttribute('data-claim-ach') || '';
          const resAch = systems.claimAchievement(id);
          if (resAch.ok) sfx.playRadioChime();
          render('rewards');
          const msg = content.querySelector('#tp-rewards-msg');
          if (msg) msg.textContent = resAch.msg;
        })
      );
    }
  }

  return {
    openPanel: (which: string, subTab?: string) => render(which, subTab),
    closePanel: close,
    refreshIfOpen: () => {
      if (activePanel) render(activePanel);
    }
  };
}
