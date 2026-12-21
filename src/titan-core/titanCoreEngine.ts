import type { KaijuArchetype } from '../scene/kaijuBuilder';
import type { JaegerId, ResourceKey } from '../game-systems';

export type TitanCoreRole = 'director' | 'engineer' | 'commander' | 'scientist' | 'tech_admin';

export type TitanCoreCapability =
  | 'supervise_all'
  | 'diagnostics'
  | 'build_structure'
  | 'forge_jaeger'
  | 'forge_kaiju'
  | 'generate_mission'
  | 'generate_npc_bot'
  | 'generate_tech'
  | 'evolve_world'
  | 'approve_economic'
  | 'rollback_backup'
  | 'automation_config';

export type TitanCoreCreationKind =
  | 'building'
  | 'module'
  | 'jaeger'
  | 'kaiju'
  | 'npc'
  | 'bot'
  | 'mission'
  | 'contract'
  | 'tech'
  | 'zone';

export type JaegerHeadStyle = 'visor' | 'crest' | 'dome' | 'radar';
export type JaegerTorsoStyle = 'turbine' | 'v_core' | 'bastion' | 'fortress';
export type JaegerArmStyle = 'balanced' | 'blades' | 'railgun' | 'tesla';
export type JaegerLegStyle = 'standard' | 'interceptor' | 'heavy';

export interface JaegerModularVisual3d {
  chassis: JaegerId;
  headStyle: JaegerHeadStyle;
  torsoStyle: JaegerTorsoStyle;
  armStyle: JaegerArmStyle;
  legStyle: JaegerLegStyle;
  primaryColor: string;
  accentColor: string;
  scale?: number;
}

export interface KaijuModularVisual3d {
  archetype: KaijuArchetype;
  colorHex: string;
  armorHex: string;
  dorsalSpines: number;
  scale: number;
}

export interface CreationVisual3d {
  chassis?: JaegerId;
  headStyle?: JaegerHeadStyle;
  torsoStyle?: JaegerTorsoStyle;
  armStyle?: JaegerArmStyle;
  legStyle?: JaegerLegStyle;
  archetype?: KaijuArchetype;
  primaryColor?: string;
  accentColor?: string;
  colorHex?: string;
  armorHex?: string;
  dorsalSpines?: number;
  scale?: number;
  posX?: number;
  posZ?: number;
  station?: 'patrol' | 'workshop' | 'research' | 'hangar' | 'comms' | 'medical';
}

export interface TitanCoreVersionSnapshot {
  version: number;
  ts: number;
  name: string;
  description: string;
  stats: Record<string, number>;
  cost: Partial<Record<ResourceKey, number>>;
  visual3d: CreationVisual3d;
}

export interface TitanCoreCreationItem {
  id: string;
  kind: TitanCoreCreationKind;
  name: string;
  description: string;
  stats: Record<string, number>;
  cost: Partial<Record<ResourceKey, number>>;
  unlockLevel: number;
  visual3d: CreationVisual3d;
  status: 'proposed' | 'approved' | 'implemented' | 'reverted';
  version: number;
  previousVersions: TitanCoreVersionSnapshot[];
  createdByRole: TitanCoreRole;
  createdAt: number;
  requiresConfirmation: boolean;
}

export interface TitanCoreAuditEntry {
  id: string;
  ts: number;
  role: TitanCoreRole;
  action: string;
  outcome: 'ok' | 'blocked' | 'pending' | 'reverted' | 'error';
  details: string;
  rollbackId?: string;
}

export interface TitanCoreErrorEntry {
  id: string;
  ts: number;
  module: string;
  severity: 'warn' | 'error';
  message: string;
  resolved: boolean;
}

export interface TitanCoreTask {
  id: string;
  ts: number;
  role: TitanCoreRole;
  action: string;
  label: string;
  kind: 'implement_creation' | 'evolve_track' | 'repair_base' | 'deploy_campaign' | 'economic_grant';
  payloadId?: string;
  cost: Partial<Record<ResourceKey, number>>;
  requiresConfirmation: boolean;
  status: 'pending_confirmation' | 'queued' | 'executed' | 'rejected' | 'failed';
  retries: number;
  maxRetries: number;
  lastError?: string;
}

export interface TitanCoreRollbackPoint {
  id: string;
  ts: number;
  label: string;
  role: TitanCoreRole;
  saveJson: string;
}

export interface TitanCoreModuleHealth {
  id: string;
  name: string;
  status: 'nominal' | 'warning' | 'disconnected';
  detail: string;
}

export interface TitanCoreAutomationConfig {
  enabled: boolean;
  autoDiagnose: boolean;
  autoProposeCampaigns: boolean;
  autoProposeEvolution: boolean;
  autoScheduleRepairs: boolean;
  cycleCount: number;
  lastCycleAt: number;
}

export interface TitanCoreState {
  activeRole: TitanCoreRole;
  creations: TitanCoreCreationItem[];
  pendingConfirmations: TitanCoreTask[];
  taskQueue: TitanCoreTask[];
  auditLog: TitanCoreAuditEntry[];
  errorLog: TitanCoreErrorEntry[];
  rollbackPoints: TitanCoreRollbackPoint[];
  automation: TitanCoreAutomationConfig;
  lastAiSummary: string;
  lastAiMode: 'local_rules' | 'gemini' | 'error';
}

export const TITAN_CORE_ROLE_META: Record<
  TitanCoreRole,
  { label: string; badge: string; scope: string; capabilities: TitanCoreCapability[] }
> = {
  director: {
    label: 'Director Supremo',
    badge: 'DIR-01',
    scope: 'Supervisión general, aprobaciones económicas, campañas y evolución global',
    capabilities: [
      'supervise_all',
      'diagnostics',
      'build_structure',
      'forge_jaeger',
      'forge_kaiju',
      'generate_mission',
      'generate_npc_bot',
      'generate_tech',
      'evolve_world',
      'approve_economic',
      'automation_config'
    ]
  },
  engineer: {
    label: 'Ingeniero Jefe',
    badge: 'ING-02',
    scope: 'Edificios, módulos, infraestructura Shatterdome, bots constructores y reparaciones',
    capabilities: ['diagnostics', 'build_structure', 'forge_jaeger', 'generate_npc_bot', 'automation_config']
  },
  commander: {
    label: 'Comandante Táctico',
    badge: 'CMD-03',
    scope: 'Campañas, niveles, misiones, variantes Kaiju, patrullas y defensa costera',
    capabilities: ['diagnostics', 'forge_kaiju', 'generate_mission', 'generate_npc_bot', 'evolve_world']
  },
  scientist: {
    label: 'Científico Drift',
    badge: 'CIE-04',
    scope: 'Tecnologías I+D, bioforja abisal, evolución genética y calibración de Jaegers',
    capabilities: ['diagnostics', 'forge_jaeger', 'forge_kaiju', 'generate_tech', 'evolve_world']
  },
  tech_admin: {
    label: 'Admin Técnico',
    badge: 'SYS-05',
    scope: 'Diagnóstico del sistema, logs de errores, backups, rollbacks y cola de tareas',
    capabilities: ['supervise_all', 'diagnostics', 'rollback_backup', 'automation_config', 'approve_economic']
  }
};

export function createDefaultTitanCoreState(): TitanCoreState {
  return {
    activeRole: 'director',
    creations: [],
    pendingConfirmations: [],
    taskQueue: [],
    auditLog: [
      {
        id: 'tc-init-1',
        ts: Date.now(),
        role: 'director',
        action: 'core_boot',
        outcome: 'ok',
        details: 'TITAN CORE inicializado. Supervisión de módulos, forja 3D y registro de auditoría activos.'
      }
    ],
    errorLog: [],
    rollbackPoints: [],
    automation: {
      enabled: true,
      autoDiagnose: true,
      autoProposeCampaigns: true,
      autoProposeEvolution: true,
      autoScheduleRepairs: false,
      cycleCount: 0,
      lastCycleAt: 0
    },
    lastAiSummary: 'TITAN CORE en línea. Usa órdenes tácticas o ejecuta una auditoría autónoma.',
    lastAiMode: 'local_rules'
  };
}

export function canRolePerform(role: TitanCoreRole, capability: TitanCoreCapability): { allowed: boolean; reason?: string } {
  const meta = TITAN_CORE_ROLE_META[role];
  if (!meta) return { allowed: false, reason: 'Rol desconocido.' };
  if (meta.capabilities.includes(capability)) return { allowed: true };
  return {
    allowed: false,
    reason: `Permiso denegado: el rol ${meta.label} no tiene autorización para '${capability}'.`
  };
}

export function capabilityForCreationKind(kind: TitanCoreCreationKind): TitanCoreCapability {
  switch (kind) {
    case 'building':
    case 'module':
    case 'zone':
      return 'build_structure';
    case 'jaeger':
      return 'forge_jaeger';
    case 'kaiju':
      return 'forge_kaiju';
    case 'mission':
    case 'contract':
      return 'generate_mission';
    case 'npc':
    case 'bot':
      return 'generate_npc_bot';
    case 'tech':
      return 'generate_tech';
  }
}

export function isDestructiveOrEconomicCreation(kind: TitanCoreCreationKind, cost: Partial<Record<ResourceKey, number>>): boolean {
  const totalCost = Object.values(cost).reduce((acc, v) => acc + (Number(v) || 0), 0);
  if (totalCost > 0) return true;
  return kind === 'building' || kind === 'jaeger' || kind === 'zone' || kind === 'contract';
}

const PREFIXES = ['Aegis', 'Valkiria', 'Cronos', 'Kestrel', 'Bastión', 'Tifón', 'Abismo', 'Solaris', 'Nautilus', 'Obsidiana'];
const SUFFIXES = ['Apex', 'Delta', 'Mk-IX', 'Sigma', 'Omega', 'Vector', 'Arco', 'Norte', 'Trinchera', 'Prime'];

export function buildProceduralCreation(
  kind: TitanCoreCreationKind,
  seedIndex: number,
  baseLevel: number,
  unlockedMission: number,
  role: TitanCoreRole,
  customPrompt = ''
): TitanCoreCreationItem {
  const idx = Math.abs(seedIndex) % PREFIXES.length;
  const idx2 = (Math.abs(seedIndex) * 3 + 2) % SUFFIXES.length;
  const tag = `${PREFIXES[idx]} ${SUFFIXES[idx2]}`;
  const cleanHint = customPrompt.replace(/[^\w\sáéíóúñÁÉÍÓÚÑ-]/g, '').trim().slice(0, 26);
  const ts = Date.now();
  const id = `tc-${kind}-${ts}-${Math.floor(Math.random() * 999)}`;
  const unlockLevel = Math.max(1, kind === 'mission' ? unlockedMission + (seedIndex % 3) : baseLevel);

  const headStyles: JaegerHeadStyle[] = ['visor', 'crest', 'dome', 'radar'];
  const torsoStyles: JaegerTorsoStyle[] = ['turbine', 'v_core', 'bastion', 'fortress'];
  const armStyles: JaegerArmStyle[] = ['balanced', 'blades', 'railgun', 'tesla'];
  const legStyles: JaegerLegStyle[] = ['standard', 'interceptor', 'heavy'];
  const chassisList: JaegerId[] = ['gipsy', 'striker', 'sentinel', 'cherno'];
  const archetypes: KaijuArchetype[] = ['armored', 'serpent', 'colossus'];
  const stations: CreationVisual3d['station'][] = ['hangar', 'workshop', 'research', 'comms', 'medical', 'patrol'];

  if (kind === 'jaeger') {
    const ch = chassisList[seedIndex % chassisList.length];
    return {
      id,
      kind,
      name: (cleanHint || `TITÁN ${tag}`).toUpperCase(),
      description: `Jaeger modular generación TITAN CORE sobre chasis ${ch.toUpperCase()} con módulos reforzados.`,
      stats: {
        armorBonus: 28 + (seedIndex % 4) * 14,
        powerBonus: 16 + (seedIndex % 3) * 8,
        agilityBonus: 14 + (seedIndex % 4) * 6,
        reactorBonus: 22 + (seedIndex % 3) * 12
      },
      cost: { alloy: 180, components: 20, credits: 140 },
      unlockLevel,
      visual3d: {
        chassis: ch,
        headStyle: headStyles[seedIndex % headStyles.length],
        torsoStyle: torsoStyles[(seedIndex + 1) % torsoStyles.length],
        armStyle: armStyles[(seedIndex + 2) % armStyles.length],
        legStyle: legStyles[seedIndex % legStyles.length],
        primaryColor: ['#266b8c', '#475f70', '#2b6b59', '#6e472b'][seedIndex % 4],
        accentColor: ['#ff842e', '#4ef2ff', '#ffcb47', '#ff5238'][seedIndex % 4],
        scale: 1.02
      },
      status: 'proposed',
      version: 1,
      previousVersions: [],
      createdByRole: role,
      createdAt: ts,
      requiresConfirmation: true
    };
  }

  if (kind === 'kaiju') {
    const arch = archetypes[seedIndex % archetypes.length];
    const hp = Math.round(210 + unlockedMission * 28 + (seedIndex % 5) * 45);
    const dmg = Math.round(16 + unlockedMission * 1.8 + (seedIndex % 4) * 3);
    return {
      id,
      kind,
      name: cleanHint || `Engendro ${tag}`,
      description: `Variante Kaiju ${arch} sintetizada para escalar el frente táctico nivel ${unlockedMission}.`,
      stats: { hp, damage: dmg, waveCount: (seedIndex % 3) + 1 },
      cost: {},
      unlockLevel,
      visual3d: {
        archetype: arch,
        colorHex: ['#3ae2ff', '#ff4928', '#52f79d', '#e852ff'][seedIndex % 4],
        armorHex: ['#223634', '#152c3d', '#2c1b22', '#262138'][seedIndex % 4],
        dorsalSpines: 4 + (seedIndex % 5),
        scale: Number((1.12 + (seedIndex % 4) * 0.14).toFixed(2))
      },
      status: 'proposed',
      version: 1,
      previousVersions: [],
      createdByRole: role,
      createdAt: ts,
      requiresConfirmation: false
    };
  }

  if (kind === 'mission') {
    const targetLevel = Math.max(unlockedMission, 1) + (seedIndex % 4);
    const arch = archetypes[seedIndex % archetypes.length];
    return {
      id,
      kind,
      name: (cleanHint || `OPERACIÓN ${tag}`).toUpperCase(),
      description: `Campaña táctica autónoma en Sector ${10 + targetLevel}: intercepta oleadas ${arch} antes del muro.`,
      stats: {
        targetLevel,
        kaijuHp: Math.round(180 + targetLevel * 28),
        kaijuDamage: Math.round(14 + targetLevel * 1.9),
        waveCount: targetLevel % 5 === 0 ? 3 : 2,
        rewardAlloy: 260 + targetLevel * 45,
        rewardEnergy: 200 + targetLevel * 35,
        rewardCredits: 220 + targetLevel * 40
      },
      cost: {},
      unlockLevel: targetLevel,
      visual3d: {
        archetype: arch,
        colorHex: '#ff5c38',
        scale: 1.25
      },
      status: 'proposed',
      version: 1,
      previousVersions: [],
      createdByRole: role,
      createdAt: ts,
      requiresConfirmation: false
    };
  }

  if (kind === 'building' || kind === 'zone') {
    const side = seedIndex % 2 === 0 ? -1 : 1;
    const posX = side * (24 + (seedIndex % 3) * 8);
    const posZ = 6 + (seedIndex % 4) * 7;
    return {
      id,
      kind,
      name: cleanHint || (kind === 'zone' ? `Sector ${tag}` : `Módulo ${tag}`),
      description:
        kind === 'zone'
          ? `Nueva zona explorable del perímetro costero (${posX}m, ${posZ}m) con nodo de patrulla y suministros.`
          : `Instalación PPDC modular que aumenta producción de aleación/energía y aparece en el Shatterdome 3D.`,
      stats: {
        alloyPerHour: 18 + baseLevel * 4,
        energyPerHour: 16 + baseLevel * 3,
        defenseBonus: kind === 'zone' ? 12 : 18
      },
      cost: { alloy: 190, materials: 140, credits: 110 },
      unlockLevel,
      visual3d: {
        primaryColor: kind === 'zone' ? '#3ce8a4' : '#45e8ff',
        accentColor: '#ff9238',
        posX,
        posZ,
        scale: 1.0
      },
      status: 'proposed',
      version: 1,
      previousVersions: [],
      createdByRole: role,
      createdAt: ts,
      requiresConfirmation: true
    };
  }

  if (kind === 'npc' || kind === 'bot') {
    const st = stations[seedIndex % stations.length] || 'hangar';
    return {
      id,
      kind,
      name: cleanHint || (kind === 'bot' ? `BOT-${tag.toUpperCase()}` : `Esp. ${tag}`),
      description:
        kind === 'bot'
          ? `Dron constructor autónomo asignado a reparaciones y montaje rápido en ${st}.`
          : `Especialista PPDC asignado al sector ${st} para impulsar eficiencia de base.`,
      stats: {
        efficiencyPct: 12 + (seedIndex % 4) * 4,
        repairBonus: kind === 'bot' ? 15 : 8
      },
      cost: { credits: 140, components: 12 },
      unlockLevel,
      visual3d: {
        primaryColor: kind === 'bot' ? '#ffb347' : '#52ebff',
        station: st,
        posX: (seedIndex % 2 === 0 ? 1 : -1) * (10 + (seedIndex % 5) * 3),
        posZ: 4 + (seedIndex % 4) * 4
      },
      status: 'proposed',
      version: 1,
      previousVersions: [],
      createdByRole: role,
      createdAt: ts,
      requiresConfirmation: true
    };
  }

  if (kind === 'tech') {
    return {
      id,
      kind,
      name: cleanHint || `Protocolo ${tag}`,
      description: `Investigación Drift/Reactor que optimiza el daño de pulso y regeneración energética.`,
      stats: {
        pulseBonus: 12 + baseLevel * 3,
        energyRegenBonus: 1.2
      },
      cost: { research: 12, energy: 120, credits: 95 },
      unlockLevel,
      visual3d: { primaryColor: '#5fe8ff' },
      status: 'proposed',
      version: 1,
      previousVersions: [],
      createdByRole: role,
      createdAt: ts,
      requiresConfirmation: true
    };
  }

  if (kind === 'module') {
    return {
      id,
      kind,
      name: cleanHint || `Módulo Táctico ${tag}`,
      description: `Mejora estructural de instalación que incrementa la capacidad de almacén y blindaje base.`,
      stats: { armorBonus: 18, storageBonus: 450 },
      cost: { alloy: 140, components: 18, credits: 90 },
      unlockLevel,
      visual3d: { primaryColor: '#7be8ff', accentColor: '#ffaa44' },
      status: 'proposed',
      version: 1,
      previousVersions: [],
      createdByRole: role,
      createdAt: ts,
      requiresConfirmation: true
    };
  }

  // contract
  return {
    id,
    kind: 'contract',
    name: cleanHint || `Contrato ${tag}`,
    description: `Envío logístico prioritario del Pacífico con retorno alto en créditos y datos.`,
    stats: {
      costAlloy: 110,
      rewardCredits: 280,
      rewardResearch: 10
    },
    cost: { alloy: 110 },
    unlockLevel,
    visual3d: { primaryColor: '#ffd07b' },
    status: 'proposed',
    version: 1,
    previousVersions: [],
    createdByRole: role,
    createdAt: ts,
    requiresConfirmation: true
  };
}

export interface DiagnosticInput {
  baseLevel: number;
  storageCap: number;
  resources: Record<ResourceKey, number>;
  avgBuildingIntegrity: number;
  selectedJaegerMaint: number;
  idleBotsCount: number;
  evolutionPoints: number;
  unlockedMission: number;
  jaegerPower: number;
  recommendedPower: number;
  supabaseConfigured: boolean;
  supabaseAuthenticated: boolean;
  isOnline: boolean;
  geminiConfigured: boolean;
}

export function evaluateWorldDiagnostics(input: DiagnosticInput): {
  health: TitanCoreModuleHealth[];
  warnings: Array<{ module: string; severity: 'warn' | 'error'; message: string }>;
  recommendations: string[];
} {
  const warnings: Array<{ module: string; severity: 'warn' | 'error'; message: string }> = [];
  const recommendations: string[] = [];

  const nearCap =
    input.resources.alloy >= input.storageCap * 0.9 ||
    input.resources.energy >= input.storageCap * 0.9 ||
    input.resources.materials >= input.storageCap * 0.9;

  if (nearCap) {
    warnings.push({
      module: 'Economía PPDC',
      severity: 'warn',
      message: `Almacén al límite (${input.storageCap}). Mejora Almacén o invierte recursos.`
    });
    recommendations.push('Mejora el Almacén o construye nuevos módulos para evitar pérdidas de producción.');
  }

  if (input.avgBuildingIntegrity < 85) {
    warnings.push({
      module: 'Shatterdome 3D',
      severity: input.avgBuildingIntegrity < 60 ? 'error' : 'warn',
      message: `Integridad estructural media baja (${Math.round(input.avgBuildingIntegrity)}%).`
    });
    recommendations.push('Asigna bots constructores a tareas de reparación en el Shatterdome.');
  }

  if (input.selectedJaegerMaint < 75) {
    warnings.push({
      module: 'Hangar y Jaegers',
      severity: input.selectedJaegerMaint < 50 ? 'error' : 'warn',
      message: `Mantenimiento del Jaeger activo en ${Math.round(input.selectedJaegerMaint)}%.`
    });
    recommendations.push('Ejecuta mantenimiento preventivo del Jaeger antes del próximo despliegue.');
  }

  if (input.idleBotsCount > 0) {
    recommendations.push(`Hay ${input.idleBotsCount} robot(s) constructor(es) disponibles para obras o mejoras.`);
  }

  if (input.evolutionPoints >= 2) {
    recommendations.push(`Tienes ${input.evolutionPoints} ADN de Evolución listo para escalar Jaeger, Base o Amenaza.`);
  }

  if (input.jaegerPower < input.recommendedPower * 0.85) {
    warnings.push({
      module: 'Campaña Táctica',
      severity: 'warn',
      message: `Potencia del Jaeger (${Math.round(input.jaegerPower)}) por debajo de lo sugerido para Nivel ${input.unlockedMission}.`
    });
    recommendations.push('Instala módulos en Hangar o diseña un Jaeger superior en la Forja 3D.');
  }

  const health: TitanCoreModuleHealth[] = [
    {
      id: 'eco',
      name: 'Economía PPDC',
      status: nearCap ? 'warning' : 'nominal',
      detail: nearCap ? `Cerca de tope (${input.storageCap})` : `Flujo estable · Almacén ${input.storageCap}`
    },
    {
      id: 'base3d',
      name: 'Shatterdome 3D',
      status: input.avgBuildingIntegrity < 80 ? 'warning' : 'nominal',
      detail: `Base Nv.${input.baseLevel} · Integridad ${Math.round(input.avgBuildingIntegrity)}%`
    },
    {
      id: 'jaeger',
      name: 'Hangar y Forja 3D',
      status: input.selectedJaegerMaint < 70 ? 'warning' : 'nominal',
      detail: `Mantenimiento ${Math.round(input.selectedJaegerMaint)}% · Potencia ${Math.round(input.jaegerPower)}`
    },
    {
      id: 'bots',
      name: 'NPCs y Robots',
      status: 'nominal',
      detail: `${input.idleBotsCount} robot(es) en espera operativa`
    },
    {
      id: 'campaign',
      name: 'Campaña (1 → ∞)',
      status: input.jaegerPower < input.recommendedPower * 0.85 ? 'warning' : 'nominal',
      detail: `Frente activo: Nivel ${input.unlockedMission}`
    },
    {
      id: 'supabase',
      name: 'Persistencia y Supabase',
      status: !input.supabaseConfigured ? 'disconnected' : input.supabaseAuthenticated ? 'nominal' : 'warning',
      detail: !input.supabaseConfigured
        ? 'Modo localStorage activo (sin variables VITE_SUPABASE_*)'
        : input.supabaseAuthenticated
          ? 'Sesión Supabase sincronizada'
          : 'Supabase configurado; pendiente iniciar sesión'
    },
    {
      id: 'ai',
      name: 'Cerebro IA Backend',
      status: input.geminiConfigured ? 'nominal' : 'warning',
      detail: input.geminiConfigured
        ? 'Gemini backend conectado'
        : input.isOnline
          ? 'Motor local de reglas activo (GEMINI_API_KEY sin configurar)'
          : 'Modo offline: reglas locales activas'
    }
  ];

  return { health, warnings, recommendations };
}

export function interpretLocalCommand(
  command: string,
  role: TitanCoreRole,
  ctx: { baseLevel: number; unlockedMission: number; diagRecommendations: string[] }
): {
  summary: string;
  recommendations: string[];
  proposedKinds: TitanCoreCreationKind[];
  diagnosticExplanation: string;
} {
  const lower = command.toLowerCase();
  const proposedKinds: TitanCoreCreationKind[] = [];
  const recommendations = [...ctx.diagRecommendations];

  if (/campa|misi[oó]n|nivel|oleada|ataque/.test(lower)) proposedKinds.push('mission');
  if (/jaeger|titan|tit[aá]n|mecha|armadura|robot gigante/.test(lower)) proposedKinds.push('jaeger');
  if (/kaiju|monstruo|bestia|amenaza|jefe/.test(lower)) proposedKinds.push('kaiju');
  if (/edificio|obra|base|hangar|reactor|zona|sector/.test(lower)) proposedKinds.push('building');
  if (/npc|especialista|piloto|bot|dron/.test(lower)) proposedKinds.push('npc');
  if (/tecnolog|i\+d|invest|drift/.test(lower)) proposedKinds.push('tech');
  if (/contrato|econom|cr[eé]dito|mercado/.test(lower)) proposedKinds.push('contract');

  if (proposedKinds.length === 0) {
    if (/diagn|error|estado|salud|auditor/.test(lower)) {
      return {
        summary: `Auditoría completa ejecutada bajo rol ${TITAN_CORE_ROLE_META[role].label}. Base Nv.${ctx.baseLevel}, frente Nivel ${ctx.unlockedMission}.`,
        recommendations: recommendations.length ? recommendations : ['Todos los subsistemas principales operan en rango nominal.'],
        proposedKinds: [],
        diagnosticExplanation: 'Análisis determinista local: integridad de guardado, bots, economía PPDC y red verificados.'
      };
    }
    proposedKinds.push('mission', 'jaeger', 'kaiju');
  }

  return {
    summary: `TITAN CORE (${TITAN_CORE_ROLE_META[role].label}) generó ${proposedKinds.length} propuesta(s) tácticas listas para revisar o implementar con control de permisos.`,
    recommendations,
    proposedKinds,
    diagnosticExplanation: `Las operaciones económicas o estructurales pasan a cola de confirmación humana antes de modificar el estado del jugador.`
  };
}
