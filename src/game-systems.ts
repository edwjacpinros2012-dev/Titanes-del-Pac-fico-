import type { KaijuArchetype } from './scene/kaijuBuilder';
import type { BuildingId } from './scene/shatterdomeWorld';
import type { CloudBaseItem } from './firebase';
import { safeStorage } from './platform/safeStorage';
import {
  EARTH_WARS_CATALOG_MAP,
  EARTH_WARS_MAX_ITEMS,
  computeEarthWarsBonuses,
  findFreeBuildSlot,
  getEarthWarsCost,
  getStarterEarthWarsBase,
  isValidBuildCell,
  type EarthWarsStructureKind
} from './scene/earthWarsBuilder';
import {
  BASE_NPC_DEFINITIONS,
  BUILDER_BOT_DEFINITIONS,
  type AssignmentFacility
} from './scene/npcAndBotsManager';
import {
  buildProceduralCreation,
  canRolePerform,
  capabilityForCreationKind,
  createDefaultTitanCoreState,
  evaluateWorldDiagnostics,
  isDestructiveOrEconomicCreation,
  TITAN_CORE_ROLE_META,
  type CreationVisual3d,
  type DiagnosticInput,
  type JaegerArmStyle,
  type JaegerHeadStyle,
  type JaegerLegStyle,
  type JaegerTorsoStyle,
  type TitanCoreAutomationConfig,
  type TitanCoreCreationItem,
  type TitanCoreCreationKind,
  type TitanCoreRole,
  type TitanCoreState,
  type TitanCoreTask
} from './titan-core/titanCoreEngine';

export type ResourceKey = 'alloy' | 'energy' | 'components' | 'materials' | 'research' | 'credits';
export type JaegerId = 'gipsy' | 'striker' | 'sentinel' | 'cherno';
export type JaegerModuleSlot = 'armor' | 'weapons' | 'reactor' | 'sensors' | 'thrusters';
export type AlliancePerk = 'armor' | 'energy' | 'credits';

export interface AllianceState {
  name: string;
  tag: string;
  level: number;
  perk: AlliancePerk;
  contributionXp: number;
}

export interface TacticalChatEntry {
  id: string;
  ts: number;
  channel: 'base' | 'system';
  author: string;
  body: string;
}

export interface DirectorConfig {
  freeSandbox: boolean;
  godMode: boolean;
  infiniteEnergy: boolean;
  ecoMult: number;
  timeScale: number;
  kaijuEvolutionLevel: number;
}

export interface EvolutionState {
  points: number;
  jaegerTier: number;
  baseTier: number;
  kaijuTier: number;
}

export interface CustomJaegerBlueprint {
  id: string;
  name: string;
  chassis: JaegerId;
  finish: 'standard' | 'obsidian' | 'pacific_gold' | 'arctic_steel';
  primaryColor: string;
  accentColor: string;
  headStyle?: JaegerHeadStyle;
  torsoStyle?: JaegerTorsoStyle;
  armStyle?: JaegerArmStyle;
  legStyle?: JaegerLegStyle;
  armorBonus: number;
  powerBonus: number;
  agilityBonus: number;
  reactorBonus: number;
  evolutionLevel: number;
}

export interface CustomKaijuBlueprint {
  id: string;
  name: string;
  archetype: KaijuArchetype;
  tier: string;
  hp: number;
  damage: number;
  scale: number;
  waveCount: number;
  colorHex: string;
  armorHex?: string;
  dorsalSpines?: number;
  evolutionLevel: number;
}

export interface DynamicStructureRecord {
  id: string;
  name: string;
  kind: 'building' | 'zone' | 'module';
  alloyPerHour: number;
  energyPerHour: number;
  defenseBonus: number;
  storageBonus: number;
  posX: number;
  posZ: number;
  primaryColor: string;
  accentColor: string;
  level: number;
}

export interface DynamicCrewRecord {
  id: string;
  name: string;
  kind: 'npc' | 'bot';
  station: AssignmentFacility;
  efficiencyPct: number;
  repairBonus: number;
  primaryColor: string;
  posX: number;
  posZ: number;
}

export interface CustomMissionRecord {
  id: string;
  numericId: number;
  name: string;
  sector: string;
  description: string;
  archetype: KaijuArchetype;
  kaijuName: string;
  kaijuHp: number;
  kaijuDamage: number;
  waveCount: number;
  rewardAlloy: number;
  rewardEnergy: number;
  rewardCredits: number;
  unlockLevel: number;
  completedCount: number;
}

export interface CustomTechRecord {
  id: string;
  name: string;
  description: string;
  pulseBonus: number;
  energyRegenBonus: number;
}

export interface DynamicSupplyContract {
  id: string;
  title: string;
  desc: string;
  cost: Partial<Record<ResourceKey, number>>;
  reward: Partial<Record<ResourceKey, number>>;
}

export interface BuilderTask {
  id: string;
  botId: 'atlas' | 'hephaestus' | 'goliath';
  targetBuilding: BuildingId | 'jaeger';
  action: 'build' | 'upgrade' | 'repair' | 'transport' | 'maintain_jaeger';
  label: string;
  cost: Partial<Record<ResourceKey, number>>;
  startedAt: number;
  durationMs: number;
  endsAt: number;
}

export interface JaegerModuleTask {
  id: string;
  jaegerId: JaegerId;
  slot: JaegerModuleSlot;
  targetLevel: number;
  label: string;
  startedAt: number;
  durationMs: number;
  endsAt: number;
}

export interface ActiveShipment {
  id: string;
  routeName: string;
  reward: Partial<Record<ResourceKey, number>>;
  startedAt: number;
  endsAt: number;
}

export interface TransactionEntry {
  id: string;
  ts: number;
  kind: 'market' | 'contract' | 'mission' | 'building' | 'upgrade' | 'alliance' | 'builder' | 'inventory' | 'research';
  summary: string;
}

export interface PlayerTradeOffer {
  id: string;
  author: string;
  offering: { key: ResourceKey; amount: number };
  requesting: { key: ResourceKey; amount: number };
  status: 'open' | 'filled' | 'cancelled';
  createdAt: number;
}

export interface Shop3dCatalogItem {
  id: string;
  name: string;
  category: 'consumable' | 'module' | 'finish' | 'material';
  desc: string;
  cost: Partial<Record<ResourceKey, number>>;
  initialStock: number;
  minBaseLevel: number;
  compat: string;
  modelType: 'arc_core' | 'titanium_plate' | 'piston' | 'sensor' | 'repair_case' | 'crate' | 'emblem';
  finishId?: 'standard' | 'obsidian' | 'pacific_gold' | 'arctic_steel';
  grantItem?: 'repairKit' | 'armorParts' | 'researchData';
  grantResources?: Partial<Record<ResourceKey, number>>;
}

export const CONSTRUCTION_PHASES = [
  '1. Preparación del terreno',
  '2. Cimentación',
  '3. Estructura',
  '4. Paredes y cubierta',
  '5. Instalación tecnológica',
  '6. Acabados',
  '7. Activación'
] as const;

export function getConstructionPhaseInfo(progress01: number): { index: number; label: string; pct: number } {
  const p = Math.max(0, Math.min(1, progress01));
  let idx = 0;
  if (p >= 0.94) idx = 6;
  else if (p >= 0.8) idx = 5;
  else if (p >= 0.64) idx = 4;
  else if (p >= 0.46) idx = 3;
  else if (p >= 0.28) idx = 2;
  else if (p >= 0.14) idx = 1;
  return { index: idx, label: CONSTRUCTION_PHASES[idx], pct: Math.round(p * 100) };
}

export interface JaegerModuleMeta {
  slot: JaegerModuleSlot;
  name: string;
  desc: string;
  visualChange: string;
  maxLevel: number;
  baseCost: Partial<Record<ResourceKey, number>>;
  installSeconds: number;
}

export const JAEGER_MODULE_CATALOG: JaegerModuleMeta[] = [
  {
    slot: 'armor',
    name: 'Blindaje Reactivo ERA',
    desc: '+24 Integridad máx. por nivel en chasis y hombreras.',
    visualChange: 'Añade placas reactivas en hombros, pecho y grebas 3D.',
    maxLevel: 3,
    baseCost: { alloy: 150, materials: 90, credits: 95 },
    installSeconds: 7
  },
  {
    slot: 'weapons',
    name: 'Armamento Pesado PPDC',
    desc: '+7 Daño cuerpo a cuerpo y +10 Daño de Pulso por nivel.',
    visualChange: 'Acopla cañones de plasma y vainas ofensivas en antebrazos 3D.',
    maxLevel: 3,
    baseCost: { alloy: 165, components: 22, credits: 110 },
    installSeconds: 8
  },
  {
    slot: 'reactor',
    name: 'Estabilizador de Reactor',
    desc: '+18 Energía máx. y +1.4/s regeneración por nivel.',
    visualChange: 'Instala anillo pectoral secundario y condensadores dorsales 3D.',
    maxLevel: 3,
    baseCost: { energy: 140, components: 24, credits: 115 },
    installSeconds: 8
  },
  {
    slot: 'sensors',
    name: 'Matriz de Sensores Drift',
    desc: '+8 Estabilidad y mejora el alcance táctico del radar.',
    visualChange: 'Despliega antenas Drift y visor telemétrico sobre el Conn-Pod 3D.',
    maxLevel: 3,
    baseCost: { energy: 110, research: 6, credits: 90 },
    installSeconds: 6
  },
  {
    slot: 'thrusters',
    name: 'Propulsores Vectoriales',
    desc: '+0.65 Movilidad terrestre y +18% velocidad submarina por nivel.',
    visualChange: 'Monta toberas vectoriales dobles y aletas hidráulicas en piernas 3D.',
    maxLevel: 3,
    baseCost: { alloy: 145, components: 18, energy: 95 },
    installSeconds: 7
  }
];

export const SHOP_3D_CATALOG: Shop3dCatalogItem[] = [
  {
    id: 'arc_cell_pack',
    name: 'Celda de Arco Nuclear',
    category: 'module',
    desc: '+15 Energía Máx. y +1.2/s recarga permanente para todos los Jaegers.',
    cost: { credits: 200, components: 14 },
    initialStock: 3,
    minBaseLevel: 1,
    compat: 'Gipsy / Striker / Centinela / Cherno',
    modelType: 'arc_core'
  },
  {
    id: 'titanium_kit_3d',
    name: 'Placa Blindaje Titanio MK-IV',
    category: 'consumable',
    desc: 'Añade 1x Placas de Armadura al inventario táctico.',
    cost: { credits: 120, alloy: 95 },
    initialStock: 12,
    minBaseLevel: 1,
    compat: 'Todos los Jaegers',
    modelType: 'titanium_plate',
    grantItem: 'armorParts'
  },
  {
    id: 'hydraulic_piston_3d',
    name: 'Pistón Hidráulico Pesado',
    category: 'module',
    desc: '+8 Daño de impacto cuerpo a cuerpo en combate.',
    cost: { credits: 220, alloy: 140 },
    initialStock: 3,
    minBaseLevel: 1,
    compat: 'Brazos articulados MK-I..V',
    modelType: 'piston'
  },
  {
    id: 'industrial_alloy_bundle',
    name: 'Lote Aleación Industrial',
    category: 'material',
    desc: 'Entrega inmediata de +220 Aleación y +180 Materiales de obra.',
    cost: { credits: 135 },
    initialStock: 15,
    minBaseLevel: 1,
    compat: 'Obras e Ingeniería Base',
    modelType: 'crate',
    grantResources: { alloy: 220, materials: 180 }
  },
  {
    id: 'drift_sensor_3d',
    name: 'Núcleo Sensor Drift',
    category: 'consumable',
    desc: 'Añade 1x Datos de Investigación tácticos al inventario.',
    cost: { credits: 105, energy: 70 },
    initialStock: 10,
    minBaseLevel: 1,
    compat: 'Laboratorio y Conn-Pod',
    modelType: 'sensor',
    grantItem: 'researchData'
  },
  {
    id: 'repair_case_3d',
    name: 'Maletín Reparación PPDC',
    category: 'consumable',
    desc: 'Añade 1x Kit de Reparación instantáneo para el campo.',
    cost: { credits: 110 },
    initialStock: 16,
    minBaseLevel: 1,
    compat: 'Sistemas de emergencia',
    modelType: 'repair_case',
    grantItem: 'repairKit'
  },
  {
    id: 'finish_obsidian',
    name: 'Acabado Obsidiana Táctica',
    category: 'finish',
    desc: 'Desbloquea blindaje negro obsidiana y acentos naranja en el Hangar 3D.',
    cost: { credits: 240 },
    initialStock: 2,
    minBaseLevel: 2,
    compat: 'Personalización Hangar 3D',
    modelType: 'emblem',
    finishId: 'obsidian'
  },
  {
    id: 'finish_pacific_gold',
    name: 'Emblema Dorado del Pacífico',
    category: 'finish',
    desc: 'Desbloquea acentos dorados de comandancia PPDC en el Hangar 3D.',
    cost: { credits: 270 },
    initialStock: 2,
    minBaseLevel: 1,
    compat: 'Personalización Hangar 3D',
    modelType: 'emblem',
    finishId: 'pacific_gold'
  },
  {
    id: 'finish_arctic_steel',
    name: 'Blindaje Acero Ártico',
    category: 'finish',
    desc: 'Desbloquea aleación plateada y visores cian brillante.',
    cost: { credits: 240 },
    initialStock: 2,
    minBaseLevel: 3,
    compat: 'Personalización Hangar 3D',
    modelType: 'emblem',
    finishId: 'arctic_steel'
  }
];

export interface TitanesSave {
  version: 2;
  lastSavedAt: number;
  resources: Record<ResourceKey, number>;
  unlockedMissions: number;
  completedMissions: number[];
  selectedJaeger: JaegerId;
  jaegerLevels: Record<JaegerId, number>;
  jaegerModules: Record<JaegerId, Record<JaegerModuleSlot, number>>;
  jaegerMaintenance: Record<JaegerId, number>;
  jaegerUpgradeTasks: JaegerModuleTask[];
  upgrades: Record<string, number>;
  inventory: Record<string, number>;
  buildings: Record<BuildingId, number>;
  buildingIntegrity: Record<BuildingId, number>;
  npcAssignments: Record<string, AssignmentFacility>;
  builderTasks: BuilderTask[];
  shipments: ActiveShipment[];
  claimedContracts: string[];
  researchedTechs: string[];
  activePilotPair: string;
  completedBaseOps: string[];
  purchasedShopItems: string[];
  shopStock: Record<string, number>;
  activeJaegerFinish: 'standard' | 'obsidian' | 'pacific_gold' | 'arctic_steel';
  tradeOffers: PlayerTradeOffer[];
  transactions: TransactionEntry[];
  marketStock: Record<'alloy' | 'components' | 'materials' | 'research', number>;
  contractCycle: number;
  alliance: AllianceState;
  tacticalChat: TacticalChatEntry[];
  bestCombo: number;
  bestWave: number;
  totalKaijusDefeated: number;
  totalParries: number;
  totalOverdrives: number;
  dailyStreak: number;
  lastDailyClaimDay: string;
  claimedAchievements: string[];
  civiliansRescued: number;
  xp: number;
  director: DirectorConfig;
  evolution: EvolutionState;
  customJaegers: CustomJaegerBlueprint[];
  activeCustomJaegerId: string;
  customKaijus: CustomKaijuBlueprint[];
  dynamicStructures: DynamicStructureRecord[];
  dynamicCrew: DynamicCrewRecord[];
  customMissions: CustomMissionRecord[];
  customTechs: CustomTechRecord[];
  titanCore: TitanCoreState;
  earthWarsBase: CloudBaseItem[];
  audioSettings: {
    musicVolume: number;
    sfxVolume: number;
    muted: boolean;
    quality: 'auto' | 'high' | 'medium' | 'eco';
  };
}

export interface DailyRewardTier {
  day: number;
  label: string;
  resources: Partial<Record<ResourceKey, number>>;
  item?: 'repairKit' | 'armorParts' | 'researchData';
  itemCount?: number;
}

export interface AchievementStatus {
  id: string;
  title: string;
  category: 'combat' | 'base' | 'campaign' | 'social';
  desc: string;
  progress: number;
  target: number;
  unlocked: boolean;
  claimed: boolean;
  reward: Partial<Record<ResourceKey, number>>;
  xpReward: number;
}

export const DAILY_REWARD_TRACK: DailyRewardTier[] = [
  { day: 1, label: 'Día 1 · Suministro', resources: { alloy: 140, energy: 90, credits: 80 } },
  { day: 2, label: 'Día 2 · Taller', resources: { alloy: 180, components: 25, credits: 110 }, item: 'repairKit', itemCount: 1 },
  { day: 3, label: 'Día 3 · Reactor', resources: { energy: 220, materials: 140, credits: 150 } },
  { day: 4, label: 'Día 4 · Blindaje', resources: { alloy: 260, components: 35, credits: 190 }, item: 'armorParts', itemCount: 1 },
  { day: 5, label: 'Día 5 · Laboratorio', resources: { research: 12, energy: 240, credits: 240 }, item: 'researchData', itemCount: 1 },
  { day: 6, label: 'Día 6 · Alianza', resources: { alloy: 360, materials: 260, credits: 320 }, item: 'repairKit', itemCount: 2 },
  { day: 7, label: 'Día 7 · Cofre Apex', resources: { alloy: 600, energy: 450, research: 20, credits: 600 }, item: 'armorParts', itemCount: 2 }
];

export interface MissionScenario {
  id: number;
  kaijuName: string;
  archetype: KaijuArchetype;
  tier: string;
  waveCount: number;
  kaijuHp: number;
  kaijuDamage: number;
  civilians: number;
  isBoss: boolean;
}

export interface BuildingCatalogEntry {
  id: BuildingId;
  name: string;
  shortDesc: string;
  roleDesc: string;
  maxLevel: number;
  unlockBaseLevel: number;
  baseCost: Partial<Record<ResourceKey, number>>;
  buildSeconds: number;
}

const STORAGE_KEY = 'pacific-rim-titanes-save-v1';
const RESOURCE_KEYS: ResourceKey[] = ['alloy', 'energy', 'components', 'materials', 'research', 'credits'];

export const RESOURCE_LABELS: Record<ResourceKey, string> = {
  alloy: 'Aleación',
  energy: 'Energía',
  components: 'Componentes',
  materials: 'Materiales',
  research: 'Datos Inv.',
  credits: 'Créditos PPDC'
};

export const BUILDING_CATALOG: BuildingCatalogEntry[] = [
  {
    id: 'command',
    name: 'Centro de mando PPDC',
    shortDesc: 'Telemetría, moral y coordinación táctica.',
    roleDesc: '+2 Datos Inv./h por nivel y desbloquea capacidad de base.',
    maxLevel: 999,
    unlockBaseLevel: 1,
    baseCost: { alloy: 170, materials: 120, energy: 90 },
    buildSeconds: 10
  },
  {
    id: 'hangar',
    name: 'Hangar principal',
    shortDesc: 'Bahía monumental y grúas de servicio Jaeger.',
    roleDesc: '+12 Armadura Jaeger por nivel; Nv.3+ habilita Hangar Secundario 02.',
    maxLevel: 999,
    unlockBaseLevel: 1,
    baseCost: { alloy: 180, materials: 130, energy: 90 },
    buildSeconds: 10
  },
  {
    id: 'launchpad',
    name: 'Plataforma de despliegue',
    shortDesc: 'Rampa hidráulica con deflectores hacia la costa.',
    roleDesc: '+10 Energía inicial y carga de escudo en despliegue.',
    maxLevel: 999,
    unlockBaseLevel: 1,
    baseCost: { alloy: 150, materials: 110, components: 15 },
    buildSeconds: 9
  },
  {
    id: 'reactor',
    name: 'Reactor de energía',
    shortDesc: 'Núcleo de arco azul para toda la instalación.',
    roleDesc: '+45 Energía/h, +8 Energía máx. y +0.9/s regeneración.',
    maxLevel: 999,
    unlockBaseLevel: 1,
    baseCost: { alloy: 145, materials: 105, components: 16 },
    buildSeconds: 9
  },
  {
    id: 'workshop',
    name: 'Taller mecánico',
    shortDesc: 'Forja de blindaje y piezas hidráulicas.',
    roleDesc: '+35 Aleación/h, +8 Componentes/h y +4 Daño Jaeger.',
    maxLevel: 999,
    unlockBaseLevel: 1,
    baseCost: { alloy: 135, materials: 110, energy: 65 },
    buildSeconds: 8
  },
  {
    id: 'warehouse',
    name: 'Almacén de recursos',
    shortDesc: 'Silos blindados y patio de contenedores.',
    roleDesc: '+1,500 capacidad de almacenamiento por nivel.',
    maxLevel: 999,
    unlockBaseLevel: 1,
    baseCost: { alloy: 120, materials: 125, energy: 55 },
    buildSeconds: 8
  },
  {
    id: 'construction',
    name: 'Centro de construcción',
    shortDesc: 'Bahía de recarga para robots ATLAS, HEPHAESTUS y GOLIATH.',
    roleDesc: '+14% velocidad de obra; Nv.2 activa al robot pesado GOLIATH-03.',
    maxLevel: 999,
    unlockBaseLevel: 1,
    baseCost: { alloy: 140, materials: 120, components: 18 },
    buildSeconds: 9
  },
  {
    id: 'artillery',
    name: 'Batería costera de plasma',
    shortDesc: 'Torreta pesada automatizada sobre el rompeolas este.',
    roleDesc: 'Desbloquea Base Nv.2 · +6 Daño real de artillería 3D y mayor cadencia.',
    maxLevel: 999,
    unlockBaseLevel: 2,
    baseCost: { alloy: 165, components: 20, energy: 95 },
    buildSeconds: 10
  },
  {
    id: 'sonar',
    name: 'Matriz de sonar abisal',
    shortDesc: 'Baliza acústica submarina para rastrear la Brecha.',
    roleDesc: 'Desbloquea Base Nv.2 · +18m radar, +8% velocidad submarina y debilita coraza Kaiju.',
    maxLevel: 999,
    unlockBaseLevel: 2,
    baseCost: { alloy: 140, energy: 125, components: 18 },
    buildSeconds: 9
  },
  {
    id: 'dorms',
    name: 'Dormitorios y Refugio',
    shortDesc: 'Alojamiento para pilotos, ingenieros y familias civiles.',
    roleDesc: 'Desbloquea Base Nv.2 · +8% eficiencia productiva y moral civil.',
    maxLevel: 999,
    unlockBaseLevel: 2,
    baseCost: { alloy: 155, materials: 145, energy: 75 },
    buildSeconds: 10
  },
  {
    id: 'training',
    name: 'Centro de entrenamiento',
    shortDesc: 'Gimnasio táctico de combate cuerpo a cuerpo para pilotos.',
    roleDesc: 'Desbloquea Base Nv.2 · +4 Daño de impacto y +4 Estabilidad.',
    maxLevel: 999,
    unlockBaseLevel: 2,
    baseCost: { alloy: 165, materials: 130, energy: 85 },
    buildSeconds: 10
  },
  {
    id: 'refinery',
    name: 'Refinería de biomasa Kaiju',
    shortDesc: 'Planta de procesamiento de tejido abisal y sangre azul.',
    roleDesc: 'Desbloquea Base Nv.3 · +45 Aleación/h, +3 Datos/h y botín extra por Kaiju.',
    maxLevel: 999,
    unlockBaseLevel: 3,
    baseCost: { alloy: 175, materials: 145, components: 22 },
    buildSeconds: 11
  },
  {
    id: 'canteen',
    name: 'Comedor y Logística',
    shortDesc: 'Cantina operativa con mesas, cocinas y área de descanso.',
    roleDesc: 'Desbloquea Base Nv.3 · Reduce 12% el desgaste de mantenimiento.',
    maxLevel: 999,
    unlockBaseLevel: 3,
    baseCost: { alloy: 150, materials: 140, energy: 80 },
    buildSeconds: 9
  },
  {
    id: 'medical',
    name: 'Centro médico',
    shortDesc: 'Triaje, recuperación de pilotos y zona de evacuación civil.',
    roleDesc: 'Desbloquea Base Nv.3 · +15% rescate civil y bonificación de XP.',
    maxLevel: 999,
    unlockBaseLevel: 3,
    baseCost: { alloy: 160, materials: 130, energy: 90 },
    buildSeconds: 10
  },
  {
    id: 'port',
    name: 'Puerto industrial y Muelles',
    shortDesc: 'Muelle de carga pesada, grúas portuarias y convoyes marítimos.',
    roleDesc: 'Desbloquea Base Nv.3 · +Stock del Mercado PPDC y convoyes.',
    maxLevel: 999,
    unlockBaseLevel: 3,
    baseCost: { alloy: 200, materials: 190, energy: 90 },
    buildSeconds: 12
  },
  {
    id: 'research',
    name: 'Laboratorio de investigación',
    shortDesc: 'Laboratorio avanzado de análisis de muestras Kaiju y la Brecha.',
    roleDesc: 'Desbloquea Base Nv.4 · +5 Datos Inv./h y árbol tecnológico.',
    maxLevel: 999,
    unlockBaseLevel: 4,
    baseCost: { alloy: 210, energy: 150, components: 30 },
    buildSeconds: 12
  },
  {
    id: 'academy',
    name: 'Academia de pilotos',
    shortDesc: 'Simuladores neuronales avanzados de enlace Drift.',
    roleDesc: 'Desbloquea Base Nv.4 · +Estabilidad, +Movilidad Jaeger y Drift.',
    maxLevel: 999,
    unlockBaseLevel: 4,
    baseCost: { alloy: 200, materials: 140, components: 25, energy: 110 },
    buildSeconds: 12
  },
  {
    id: 'comms',
    name: 'Centro de comunicaciones',
    shortDesc: 'Red satelital de alerta temprana, alianzas y defensa marítima.',
    roleDesc: 'Desbloquea Base Nv.4 · +Créditos en contratos y defensa costera.',
    maxLevel: 999,
    unlockBaseLevel: 4,
    baseCost: { alloy: 190, components: 35, energy: 120 },
    buildSeconds: 11
  }
];

export interface TechNode {
  id: string;
  name: string;
  desc: string;
  cost: Partial<Record<ResourceKey, number>>;
  requires?: string;
  bonusText: string;
}

export const TECH_TREE: TechNode[] = [
  {
    id: 'basic_scanning',
    name: 'Escaneo costero',
    desc: 'Calibra los sensores de brecha del Laboratorio de Investigación.',
    cost: { alloy: 120, research: 8, energy: 90 },
    bonusText: '+10% Datos de investigación obtenidos'
  },
  {
    id: 'reinforced_titanium',
    name: 'Titanio laminado PPDC',
    desc: 'Aleación multicapa para el torso y hombreras del Jaeger.',
    cost: { alloy: 220, components: 35, research: 14 },
    requires: 'basic_scanning',
    bonusText: '+28 Resistencia máxima en todos los Jaegers'
  },
  {
    id: 'arc_capacitors',
    name: 'Condensadores de arco',
    desc: 'Sobrecarga limpia para el reactor pectoral y pulso de choque.',
    cost: { energy: 240, components: 40, research: 18 },
    requires: 'basic_scanning',
    bonusText: '+18 Daño de Pulso y +1.8/s recarga energética'
  },
  {
    id: 'drift_harmonics',
    name: 'Armónicos Drift',
    desc: 'Reduce el tiempo de reacción articular y mejora el bloqueo.',
    cost: { alloy: 240, research: 24, credits: 180 },
    requires: 'reinforced_titanium',
    bonusText: '+12% Movilidad y Estabilidad en combate'
  }
];

export const PILOT_PAIRS = [
  {
    id: 'pair_aurora',
    pilotA: 'Lina Torres',
    pilotB: 'Mateo Ríos',
    jaeger: 'Gipsy / Boreal',
    syncBonus: '+10% Movilidad y +12% Velocidad de despliegue',
    driftStability: 94
  },
  {
    id: 'pair_pacific',
    pilotA: 'Ken Vidal',
    pilotB: 'Nadia Volkov',
    jaeger: 'Striker / Cherno',
    syncBonus: '+14% Daño de impacto y +10% Estabilidad de escudo',
    driftStability: 91
  },
  {
    id: 'pair_vanguard',
    pilotA: 'Noa Vega',
    pilotB: 'Izan Cruz',
    jaeger: 'Escuadrón Completo',
    syncBonus: '+12% Energía de reactor y +15% XP de misión',
    driftStability: 89
  }
];

export const SUPPLY_CONTRACTS = [
  {
    id: 'contract_hull',
    title: 'Blindaje para la Escollera',
    desc: 'Entrega 160 de aleación para reforzar las compuertas del muro norte.',
    cost: { alloy: 160 } as Partial<Record<ResourceKey, number>>,
    reward: { credits: 260, research: 8, components: 22 } as Partial<Record<ResourceKey, number>>
  },
  {
    id: 'contract_cells',
    title: 'Celdas de Emergencia',
    desc: 'Transfiere 140 de energía al corredor civil costero.',
    cost: { energy: 140 } as Partial<Record<ResourceKey, number>>,
    reward: { credits: 220, materials: 130, research: 6 } as Partial<Record<ResourceKey, number>>
  },
  {
    id: 'contract_logistics',
    title: 'Envío de Componentes al Puerto',
    desc: 'Prepara 30 componentes mecánicos y 100 materiales de obra.',
    cost: { components: 30, materials: 100 } as Partial<Record<ResourceKey, number>>,
    reward: { credits: 390, alloy: 180, research: 12 } as Partial<Record<ResourceKey, number>>
  }
];

export const SHATTERDOME_OPS = [
  {
    id: 'op_inspect',
    title: 'Inspección de instalaciones',
    desc: 'Construye o mejora al menos 1 instalación mediante un robot constructor.',
    reward: { credits: 180, alloy: 140, research: 6 }
  },
  {
    id: 'op_maint',
    title: 'Mantenimiento de Jaeger',
    desc: 'Asigna un robot al mantenimiento del Jaeger o instala un módulo 3D.',
    reward: { credits: 160, components: 25, energy: 120 }
  },
  {
    id: 'op_crew',
    title: 'Coordinación de personal',
    desc: 'Reasigna a un NPC del Shatterdome a un puesto estratégico.',
    reward: { credits: 150, materials: 110, research: 5 }
  },
  {
    id: 'op_port',
    title: 'Transporte de suministros',
    desc: 'Completa una compra o venta en la Tienda/Mercado PPDC o despacha un convoy.',
    reward: { credits: 210, alloy: 120, components: 18 }
  },
  {
    id: 'op_research',
    title: 'Investigación de la Brecha',
    desc: 'Desbloquea o procesa datos en el Laboratorio de Investigación.',
    reward: { credits: 240, research: 12, energy: 140 }
  },
  {
    id: 'op_training',
    title: 'Entrenamiento de pilotos',
    desc: 'Sincroniza una pareja de pilotos en la Academia.',
    reward: { credits: 190, energy: 150, research: 8 }
  }
];

export const MARKET_PRICES: Record<
  'alloy' | 'components' | 'materials' | 'research',
  { label: string; buyCredits: number; sellCredits: number; batch: number }
> = {
  alloy: { label: 'Aleación estructural', buyCredits: 55, sellCredits: 34, batch: 50 },
  components: { label: 'Componentes mecánicos', buyCredits: 85, sellCredits: 52, batch: 15 },
  materials: { label: 'Materiales de construcción', buyCredits: 48, sellCredits: 30, batch: 50 },
  research: { label: 'Datos de investigación', buyCredits: 110, sellCredits: 68, batch: 5 }
};

function defaultNpcAssignments(): Record<string, AssignmentFacility> {
  const out: Record<string, AssignmentFacility> = {};
  for (const npc of BASE_NPC_DEFINITIONS) out[npc.id] = npc.defaultStation;
  return out;
}

function defaultShopStock(): Record<string, number> {
  const out: Record<string, number> = {};
  for (const item of SHOP_3D_CATALOG) out[item.id] = item.initialStock;
  return out;
}

const defaultModules = (): Record<JaegerModuleSlot, number> => ({
  armor: 0,
  weapons: 0,
  reactor: 0,
  sensors: 0,
  thrusters: 0
});

const START: TitanesSave = {
  version: 2,
  lastSavedAt: 0,
  resources: {
    alloy: 680,
    energy: 520,
    components: 70,
    materials: 460,
    research: 10,
    credits: 620
  },
  unlockedMissions: 1,
  completedMissions: [],
  selectedJaeger: 'gipsy',
  jaegerLevels: { gipsy: 1, striker: 1, sentinel: 1, cherno: 1 },
  jaegerModules: {
    gipsy: defaultModules(),
    striker: defaultModules(),
    sentinel: defaultModules(),
    cherno: defaultModules()
  },
  jaegerMaintenance: { gipsy: 100, striker: 100, sentinel: 100, cherno: 100 },
  jaegerUpgradeTasks: [],
  upgrades: { defense: 0, reactor: 0, training: 0 },
  inventory: { repairKit: 2, armorParts: 1, researchData: 1 },
  // Base Level 1 starter configuration: basic Hangar, small Warehouse, elemental Workshop, Starter Core
  buildings: {
    command: 1,
    hangar: 1,
    launchpad: 1,
    reactor: 1,
    workshop: 1,
    warehouse: 1,
    construction: 1,
    dorms: 0,
    training: 0,
    canteen: 0,
    medical: 0,
    port: 0,
    research: 0,
    academy: 0,
    comms: 0,
    sonar: 0,
    refinery: 0,
    artillery: 0
  },
  buildingIntegrity: {
    command: 100,
    hangar: 100,
    launchpad: 100,
    reactor: 100,
    workshop: 100,
    warehouse: 100,
    construction: 100,
    dorms: 100,
    training: 100,
    canteen: 100,
    medical: 100,
    port: 100,
    research: 100,
    academy: 100,
    comms: 100,
    sonar: 100,
    refinery: 100,
    artillery: 100
  },
  npcAssignments: defaultNpcAssignments(),
  builderTasks: [],
  shipments: [],
  claimedContracts: [],
  researchedTechs: [],
  activePilotPair: 'pair_aurora',
  completedBaseOps: [],
  purchasedShopItems: [],
  shopStock: defaultShopStock(),
  activeJaegerFinish: 'standard',
  tradeOffers: [
    {
      id: 'offer-npc-1',
      author: 'Cmdte. Vance (Shatterdome Norte)',
      offering: { key: 'components', amount: 25 },
      requesting: { key: 'alloy', amount: 120 },
      status: 'open',
      createdAt: 1765000000000
    },
    {
      id: 'offer-npc-2',
      author: 'Dra. Reyes (Bahía Osaka)',
      offering: { key: 'research', amount: 8 },
      requesting: { key: 'energy', amount: 150 },
      status: 'open',
      createdAt: 1765000000000
    }
  ],
  transactions: [],
  marketStock: { alloy: 450, components: 160, materials: 420, research: 45 },
  contractCycle: 0,
  alliance: {
    name: '',
    tag: '',
    level: 1,
    perk: 'armor',
    contributionXp: 0
  },
  tacticalChat: [
    {
      id: 'sys-init-1',
      ts: 1765000000000,
      channel: 'system',
      author: 'CENTRAL PPDC',
      body: 'Canal táctico del Shatterdome activo. Escribe /ayuda para ver comandos de base y estado en vivo.'
    }
  ],
  bestCombo: 0,
  bestWave: 0,
  totalKaijusDefeated: 0,
  totalParries: 0,
  totalOverdrives: 0,
  dailyStreak: 0,
  lastDailyClaimDay: '',
  claimedAchievements: [],
  civiliansRescued: 0,
  xp: 0,
  director: {
    freeSandbox: false,
    godMode: false,
    infiniteEnergy: false,
    ecoMult: 1,
    timeScale: 1,
    kaijuEvolutionLevel: 0
  },
  evolution: {
    points: 2,
    jaegerTier: 1,
    baseTier: 1,
    kaijuTier: 1
  },
  customJaegers: [],
  activeCustomJaegerId: '',
  customKaijus: [],
  dynamicStructures: [],
  dynamicCrew: [],
  customMissions: [],
  customTechs: [],
  titanCore: createDefaultTitanCoreState(),
  earthWarsBase: getStarterEarthWarsBase(),
  audioSettings: {
    musicVolume: 0.45,
    sfxVolume: 0.65,
    muted: false,
    quality: 'auto'
  }
};

const cloneStart = (): TitanesSave => JSON.parse(JSON.stringify(START)) as TitanesSave;
const clamp = (n: number, min: number, max: number) => Math.max(min, Math.min(max, n));
const consecutiveMissionCount = (completed: number[]) => {
  let count = 0;
  while (completed.includes(count + 1) && count < 999999) count += 1;
  return count;
};

function isValidResourceMap(values: Partial<Record<ResourceKey, number>>): boolean {
  return Object.entries(values).every(
    ([key, value]) =>
      RESOURCE_KEYS.includes(key as ResourceKey) &&
      typeof value === 'number' &&
      Number.isSafeInteger(value) &&
      value >= 0
  );
}

export class TitanesSystems {
  private data: TitanesSave;
  public offlineReport = '';

  constructor() {
    this.data = this.load();
    this.applyOfflineProgress();
  }

  private load(): TitanesSave {
    const normalize = (value: unknown): TitanesSave | null => {
      if (!value || typeof value !== 'object') return null;
      const parsed = value as Record<string, unknown>;
      if (parsed.version !== 1 && parsed.version !== 2) return null;

      const safe = cloneStart();
      safe.lastSavedAt = Math.max(0, Number(parsed.lastSavedAt) || 0);
      const rawRes = (parsed.resources && typeof parsed.resources === 'object' ? parsed.resources : {}) as Record<string, unknown>;
      for (const k of RESOURCE_KEYS) {
        const val = Number(rawRes[k]);
        if (Number.isFinite(val)) safe.resources[k] = clamp(Math.floor(val), 0, 9999999);
      }
      if (parsed.version === 1 && rawRes.intel !== undefined) {
        safe.resources.research = Math.max(safe.resources.research, clamp(Math.floor(Number(rawRes.intel) || 0), 0, 999999));
      }

      if (Array.isArray(parsed.completedMissions)) {
        safe.completedMissions = [
          ...new Set(parsed.completedMissions.map(Number).filter(id => Number.isInteger(id) && id > 0 && id <= 999999))
        ];
      }
      let nextMission = 1;
      while (safe.completedMissions.includes(nextMission) && nextMission < 999999) nextMission += 1;
      safe.unlockedMissions = nextMission;

      safe.selectedJaeger =
        parsed.selectedJaeger === 'striker' || parsed.selectedJaeger === 'sentinel' || parsed.selectedJaeger === 'cherno'
          ? parsed.selectedJaeger
          : 'gipsy';

      const mergeNumMap = (src: unknown, target: Record<string, number>, minVal = 0, maxVal = 999999) => {
        if (!src || typeof src !== 'object') return;
        const rec = src as Record<string, unknown>;
        for (const key of Object.keys(target)) {
          const n = Number(rec[key]);
          if (Number.isFinite(n)) target[key] = clamp(Math.floor(n), minVal, maxVal);
        }
      };

      mergeNumMap(parsed.jaegerLevels, safe.jaegerLevels, 1, 9999);
      mergeNumMap(parsed.jaegerMaintenance, safe.jaegerMaintenance, 15, 100);
      mergeNumMap(parsed.upgrades, safe.upgrades, 0, 9999);
      mergeNumMap(parsed.inventory, safe.inventory, 0, 99999);
      mergeNumMap(parsed.buildings, safe.buildings, 0, 9999);
      mergeNumMap(parsed.buildingIntegrity, safe.buildingIntegrity, 15, 100);
      mergeNumMap(parsed.marketStock, safe.marketStock, 0, 99999);
      mergeNumMap(parsed.shopStock, safe.shopStock, 0, 999);

      if (parsed.jaegerModules && typeof parsed.jaegerModules === 'object') {
        const jm = parsed.jaegerModules as Record<string, unknown>;
        for (const jId of ['gipsy', 'striker', 'sentinel', 'cherno'] as JaegerId[]) {
          mergeNumMap(jm[jId], safe.jaegerModules[jId], 0, 3);
        }
      }

      if (parsed.npcAssignments && typeof parsed.npcAssignments === 'object') {
        const rec = parsed.npcAssignments as Record<string, unknown>;
        const validStations: AssignmentFacility[] = ['patrol', 'workshop', 'research', 'hangar', 'comms', 'medical'];
        for (const npc of BASE_NPC_DEFINITIONS) {
          const val = rec[npc.id] as AssignmentFacility;
          if (validStations.includes(val)) safe.npcAssignments[npc.id] = val;
        }
      }

      if (Array.isArray(parsed.builderTasks)) {
        safe.builderTasks = (parsed.builderTasks as BuilderTask[]).filter(
          t => t && typeof t.id === 'string' && typeof t.endsAt === 'number' && t.durationMs > 0
        );
      }
      if (Array.isArray(parsed.jaegerUpgradeTasks)) {
        safe.jaegerUpgradeTasks = (parsed.jaegerUpgradeTasks as JaegerModuleTask[]).filter(
          t => t && typeof t.id === 'string' && typeof t.endsAt === 'number' && t.durationMs > 0
        );
      }
      if (Array.isArray(parsed.shipments)) {
        safe.shipments = (parsed.shipments as ActiveShipment[]).filter(s => s && typeof s.id === 'string' && typeof s.endsAt === 'number');
      }
      if (Array.isArray(parsed.claimedContracts)) {
        safe.claimedContracts = parsed.claimedContracts.filter((x): x is string => typeof x === 'string');
      }
      if (Array.isArray(parsed.researchedTechs)) {
        safe.researchedTechs = parsed.researchedTechs.filter((x): x is string => typeof x === 'string');
      }
      if (typeof parsed.activePilotPair === 'string') {
        safe.activePilotPair = parsed.activePilotPair;
      }
      if (Array.isArray(parsed.completedBaseOps)) {
        safe.completedBaseOps = parsed.completedBaseOps.filter((x): x is string => typeof x === 'string');
      }
      if (Array.isArray(parsed.purchasedShopItems)) {
        safe.purchasedShopItems = parsed.purchasedShopItems.filter((x): x is string => typeof x === 'string');
      }
      if (
        parsed.activeJaegerFinish === 'obsidian' ||
        parsed.activeJaegerFinish === 'pacific_gold' ||
        parsed.activeJaegerFinish === 'arctic_steel'
      ) {
        safe.activeJaegerFinish = parsed.activeJaegerFinish;
      }
      if (Array.isArray(parsed.tradeOffers) && parsed.tradeOffers.length > 0) {
        safe.tradeOffers = (parsed.tradeOffers as PlayerTradeOffer[]).slice(0, 20);
      }
      if (Array.isArray(parsed.transactions)) {
        safe.transactions = (parsed.transactions as TransactionEntry[]).slice(0, 40);
      }
      safe.contractCycle = clamp(Math.floor(Number(parsed.contractCycle) || 0), 0, 999999);
      if (parsed.alliance && typeof parsed.alliance === 'object') {
        const al = parsed.alliance as Record<string, unknown>;
        const perk = al.perk === 'energy' || al.perk === 'credits' ? al.perk : 'armor';
        safe.alliance = {
          name: typeof al.name === 'string' ? al.name.slice(0, 28) : '',
          tag: typeof al.tag === 'string' ? al.tag.slice(0, 5) : '',
          level: clamp(Math.floor(Number(al.level) || 1), 1, 999),
          perk,
          contributionXp: clamp(Math.floor(Number(al.contributionXp) || 0), 0, 9999999)
        };
      }
      if (Array.isArray(parsed.tacticalChat) && parsed.tacticalChat.length > 0) {
        safe.tacticalChat = (parsed.tacticalChat as TacticalChatEntry[])
          .filter(m => m && typeof m.body === 'string' && typeof m.author === 'string')
          .slice(-45);
      }
      safe.bestCombo = clamp(Math.floor(Number(parsed.bestCombo) || 0), 0, 9999);
      safe.bestWave = clamp(Math.floor(Number(parsed.bestWave) || 0), 0, 9999);
      safe.totalKaijusDefeated = clamp(Math.floor(Number(parsed.totalKaijusDefeated) || 0), 0, 9999999);
      safe.totalParries = clamp(Math.floor(Number(parsed.totalParries) || 0), 0, 9999999);
      safe.totalOverdrives = clamp(Math.floor(Number(parsed.totalOverdrives) || 0), 0, 9999999);
      safe.dailyStreak = clamp(Math.floor(Number(parsed.dailyStreak) || 0), 0, 999);
      safe.lastDailyClaimDay = typeof parsed.lastDailyClaimDay === 'string' ? parsed.lastDailyClaimDay.slice(0, 12) : '';
      if (Array.isArray(parsed.claimedAchievements)) {
        safe.claimedAchievements = parsed.claimedAchievements.filter((x): x is string => typeof x === 'string').slice(0, 64);
      }

      if (parsed.audioSettings && typeof parsed.audioSettings === 'object') {
        const au = parsed.audioSettings as Record<string, unknown>;
        safe.audioSettings = {
          musicVolume: clamp(Number(au.musicVolume ?? 0.45), 0, 1),
          sfxVolume: clamp(Number(au.sfxVolume ?? 0.65), 0, 1),
          muted: Boolean(au.muted),
          quality: au.quality === 'high' || au.quality === 'medium' || au.quality === 'eco' ? au.quality : 'auto'
        };
      }

      safe.civiliansRescued = clamp(Math.floor(Number(parsed.civiliansRescued) || 0), 0, 999999);
      safe.xp = clamp(Math.floor(Number(parsed.xp) || 0), 0, 99999999);

      if (parsed.director && typeof parsed.director === 'object') {
        const dr = parsed.director as Record<string, unknown>;
        safe.director = {
          freeSandbox: Boolean(dr.freeSandbox),
          godMode: Boolean(dr.godMode),
          infiniteEnergy: Boolean(dr.infiniteEnergy),
          ecoMult: clamp(Number(dr.ecoMult) || 1, 1, 10),
          timeScale: clamp(Number(dr.timeScale) || 1, 1, 4),
          kaijuEvolutionLevel: clamp(Math.floor(Number(dr.kaijuEvolutionLevel) || 0), 0, 999)
        };
      }
      if (parsed.evolution && typeof parsed.evolution === 'object') {
        const ev = parsed.evolution as Record<string, unknown>;
        safe.evolution = {
          points: clamp(Math.floor(Number(ev.points) ?? 2), 0, 999999),
          jaegerTier: clamp(Math.floor(Number(ev.jaegerTier) || 1), 1, 999),
          baseTier: clamp(Math.floor(Number(ev.baseTier) || 1), 1, 999),
          kaijuTier: clamp(Math.floor(Number(ev.kaijuTier) || 1), 1, 999)
        };
      }
      if (Array.isArray(parsed.customJaegers)) {
        safe.customJaegers = (parsed.customJaegers as CustomJaegerBlueprint[])
          .filter(j => j && typeof j.id === 'string' && typeof j.name === 'string')
          .slice(0, 24);
      }
      if (typeof parsed.activeCustomJaegerId === 'string') {
        safe.activeCustomJaegerId = parsed.activeCustomJaegerId;
      }
      if (Array.isArray(parsed.customKaijus)) {
        safe.customKaijus = (parsed.customKaijus as CustomKaijuBlueprint[])
          .filter(k => k && typeof k.id === 'string' && typeof k.name === 'string')
          .slice(0, 24);
      }
      if (Array.isArray(parsed.dynamicStructures)) {
        safe.dynamicStructures = (parsed.dynamicStructures as DynamicStructureRecord[])
          .filter(s => s && typeof s.id === 'string' && typeof s.name === 'string')
          .slice(0, 20);
      }
      if (Array.isArray(parsed.dynamicCrew)) {
        safe.dynamicCrew = (parsed.dynamicCrew as DynamicCrewRecord[])
          .filter(c => c && typeof c.id === 'string' && typeof c.name === 'string')
          .slice(0, 20);
      }
      if (Array.isArray(parsed.customMissions)) {
        safe.customMissions = (parsed.customMissions as CustomMissionRecord[])
          .filter(m => m && typeof m.id === 'string' && typeof m.name === 'string')
          .slice(0, 24);
      }
      if (Array.isArray(parsed.customTechs)) {
        safe.customTechs = (parsed.customTechs as CustomTechRecord[])
          .filter(t => t && typeof t.id === 'string' && typeof t.name === 'string')
          .slice(0, 24);
      }
      if (parsed.titanCore && typeof parsed.titanCore === 'object') {
        const tc = parsed.titanCore as Partial<TitanCoreState>;
        const baseTc = createDefaultTitanCoreState();
        const validRoles: TitanCoreRole[] = ['director', 'engineer', 'commander', 'scientist', 'tech_admin'];
        safe.titanCore = {
          activeRole: validRoles.includes(tc.activeRole as TitanCoreRole) ? (tc.activeRole as TitanCoreRole) : 'director',
          creations: Array.isArray(tc.creations) ? tc.creations.slice(0, 40) : [],
          pendingConfirmations: Array.isArray(tc.pendingConfirmations) ? tc.pendingConfirmations.slice(0, 20) : [],
          taskQueue: Array.isArray(tc.taskQueue) ? tc.taskQueue.slice(0, 30) : [],
          auditLog: Array.isArray(tc.auditLog) && tc.auditLog.length > 0 ? tc.auditLog.slice(0, 80) : baseTc.auditLog,
          errorLog: Array.isArray(tc.errorLog) ? tc.errorLog.slice(0, 50) : [],
          rollbackPoints: Array.isArray(tc.rollbackPoints) ? tc.rollbackPoints.slice(0, 8) : [],
          automation: {
            ...baseTc.automation,
            ...(tc.automation && typeof tc.automation === 'object' ? tc.automation : {})
          },
          lastAiSummary: typeof tc.lastAiSummary === 'string' ? tc.lastAiSummary : baseTc.lastAiSummary,
          lastAiMode: tc.lastAiMode === 'gemini' || tc.lastAiMode === 'error' ? tc.lastAiMode : 'local_rules'
        };
      }
      if (Array.isArray(parsed.earthWarsBase)) {
        const seen = new Set<string>();
        const cleaned: CloudBaseItem[] = [];
        for (const rawItem of parsed.earthWarsBase) {
          if (!rawItem || typeof rawItem !== 'object') continue;
          const it = rawItem as Record<string, unknown>;
          const kind = String(it.kind || '') as EarthWarsStructureKind;
          if (!EARTH_WARS_CATALOG_MAP[kind]) continue;
          const gx = Math.floor(Number(it.gx));
          const gz = Math.floor(Number(it.gz));
          if (!isValidBuildCell(gx, gz)) continue;
          const key = `${gx},${gz}`;
          if (seen.has(key)) continue;
          seen.add(key);
          cleaned.push({
            id: String(it.id || `ew-${gx}-${gz}`).slice(0, 48),
            kind,
            gx,
            gz,
            level: clamp(Math.floor(Number(it.level) || 1), 1, 20),
            rotSteps: clamp(Math.floor(Number(it.rotSteps) || 0) % 4, 0, 3)
          });
          if (cleaned.length >= EARTH_WARS_MAX_ITEMS) break;
        }
        safe.earthWarsBase = cleaned;
      } else {
        safe.earthWarsBase = getStarterEarthWarsBase();
      }
      return safe;
    };

    try {
      const raw = safeStorage.getItem(STORAGE_KEY);
      if (raw) {
        const current = normalize(JSON.parse(raw));
        if (current) return current;
      }
    } catch {
      /* fallback */
    }
    try {
      const backup = safeStorage.getItem(STORAGE_KEY + '-backup');
      if (backup) {
        const recovered = normalize(JSON.parse(backup));
        if (recovered) {
          try {
            safeStorage.setItem(STORAGE_KEY, JSON.stringify(recovered));
          } catch {
            /* ignore */
          }
          return recovered;
        }
      }
    } catch {
      /* ignore */
    }
    return cloneStart();
  }

  private applyOfflineProgress(now = Date.now()) {
    const prevSaved = this.data.lastSavedAt || 0;
    const botMsgs = this.tickBuilderTasks(now);
    const modMsgs = this.tickJaegerModuleTasks(now);
    const shipMsgs = this.tickShipments(now);

    const summaries: string[] = [...botMsgs, ...modMsgs, ...shipMsgs];

    if (prevSaved > 0 && now > prevSaved) {
      const elapsedSec = (now - prevSaved) / 1000;
      if (elapsedSec >= 20) {
        const elapsedHours = clamp(elapsedSec / 3600, 0, 12);
        const rates = this.productionRates();
        const cap = this.storageCapacity();
        const gained = {
          alloy: Math.min(Math.floor(rates.alloy * elapsedHours), Math.max(0, cap - this.data.resources.alloy)),
          energy: Math.min(Math.floor(rates.energy * elapsedHours), Math.max(0, cap - this.data.resources.energy)),
          components: Math.min(Math.floor(rates.components * elapsedHours), Math.max(0, cap - this.data.resources.components)),
          materials: Math.min(Math.floor(rates.materials * elapsedHours), Math.max(0, cap - this.data.resources.materials)),
          research: Math.min(Math.floor(rates.research * elapsedHours), Math.max(0, cap - this.data.resources.research)),
          credits: Math.floor(rates.credits * elapsedHours)
        };
        if (gained.alloy + gained.energy + gained.credits > 0) {
          this.transact({}, gained);
          const mins = Math.max(1, Math.round(elapsedSec / 60));
          summaries.unshift(`Progreso offline (${mins} min): +${gained.alloy} Aleación, +${gained.energy} Energía, +${gained.credits} Créditos.`);
        }
      }
    }

    this.offlineReport = summaries.slice(0, 2).join(' · ');
    this.save();
  }

  public flushSave() {
    this.save();
  }

  private save() {
    this.data.lastSavedAt = Date.now();
    try {
      const prev = safeStorage.getItem(STORAGE_KEY);
      if (prev) {
        try {
          const parsed = JSON.parse(prev) as { version?: number };
          if (parsed && (parsed.version === 1 || parsed.version === 2)) {
            safeStorage.setItem(STORAGE_KEY + '-backup', prev);
          }
        } catch {
          /* ignore */
        }
      }
      safeStorage.setItem(STORAGE_KEY, JSON.stringify(this.data));
    } catch {
      /* ignore */
    }
  }

  private logTx(kind: TransactionEntry['kind'], summary: string) {
    this.data.transactions.unshift({
      id: `${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      ts: Date.now(),
      kind,
      summary
    });
    if (this.data.transactions.length > 40) this.data.transactions.length = 40;
  }

  snapshot(): Readonly<TitanesSave> {
    return JSON.parse(JSON.stringify(this.data)) as TitanesSave;
  }

  getBaseLevel(): number {
    const sumLevels = Object.values(this.data.buildings).reduce((acc, v) => acc + (v || 0), 0);
    const upSum = (this.data.upgrades.defense || 0) + (this.data.upgrades.reactor || 0) + (this.data.upgrades.training || 0);
    const progressPoints = Math.max(0, sumLevels - 7) + upSum;
    if (progressPoints >= 16) return 6 + Math.floor((progressPoints - 16) / 5);
    if (progressPoints >= 11) return 5;
    if (progressPoints >= 7) return 4;
    if (progressPoints >= 4) return 3;
    if (progressPoints >= 1) return 2;
    return 1;
  }

  getUnlockedBotIds(): Array<'atlas' | 'hephaestus' | 'goliath'> {
    const baseLvl = this.getBaseLevel();
    const conLvl = this.data.buildings.construction || 1;
    if (baseLvl >= 2 || conLvl >= 2) return ['atlas', 'hephaestus', 'goliath'];
    return ['atlas', 'hephaestus'];
  }

  getAudioSettings() {
    return { ...this.data.audioSettings };
  }

  updateAudioSettings(partial: Partial<TitanesSave['audioSettings']>) {
    this.data.audioSettings = {
      ...this.data.audioSettings,
      ...partial,
      musicVolume: clamp(partial.musicVolume ?? this.data.audioSettings.musicVolume, 0, 1),
      sfxVolume: clamp(partial.sfxVolume ?? this.data.audioSettings.sfxVolume, 0, 1)
    };
    this.save();
  }

  getNpcBonuses() {
    const counts: Record<AssignmentFacility, number> = {
      patrol: 0,
      workshop: 0,
      research: 0,
      hangar: 0,
      comms: 0,
      medical: 0
    };
    for (const station of Object.values(this.data.npcAssignments)) {
      counts[station] = (counts[station] || 0) + 1;
    }
    return {
      counts,
      alloyMult: 1 + counts.workshop * 0.16,
      researchMult: 1 + counts.research * 0.22,
      hangarArmorBonus: counts.hangar * 12,
      commsCreditsMult: 1 + counts.comms * 0.18,
      medicalRescueMult: 1 + counts.medical * 0.15
    };
  }

  assignNpc(npcId: string, facility: AssignmentFacility) {
    if (!BASE_NPC_DEFINITIONS.some(n => n.id === npcId)) return false;
    this.data.npcAssignments[npcId] = facility;
    this.completeBaseOp('op_crew');
    this.save();
    return true;
  }

  getAllianceBonuses() {
    const al = this.data.alliance;
    if (!al?.name) {
      return { active: false, armorBonus: 0, energyBonus: 0, creditsMult: 1 };
    }
    return {
      active: true,
      armorBonus: al.perk === 'armor' ? 14 + al.level * 12 : 4 + al.level * 2,
      energyBonus: al.perk === 'energy' ? 12 + al.level * 10 : 4 + al.level * 2,
      creditsMult: al.perk === 'credits' ? 1 + 0.1 + al.level * 0.05 : 1 + al.level * 0.02
    };
  }

  combatStats(id: JaegerId = this.data.selectedJaeger) {
    const base = JAEGERS[id];
    const jLvl = this.data.jaegerLevels[id] || 1;
    const mods = this.data.jaegerModules[id] || defaultModules();
    const maintPct = (this.data.jaegerMaintenance[id] ?? 100) / 100;
    const maintMult = 0.72 + maintPct * 0.28;
    const defLvl = this.data.upgrades.defense || 0;
    const reactLvl = this.data.upgrades.reactor || 0;
    const trainLvl = this.data.upgrades.training || 0;
    const b = this.data.buildings;
    const npc = this.getNpcBonuses();
    const allianceBonus = this.getAllianceBonuses();
    const hasTitanium = this.data.researchedTechs.includes('reinforced_titanium');
    const hasArc = this.data.researchedTechs.includes('arc_capacitors');
    const hasDrift = this.data.researchedTechs.includes('drift_harmonics');
    const hasShopArc = this.data.purchasedShopItems.includes('arc_cell_pack');
    const hasShopPiston = this.data.purchasedShopItems.includes('hydraulic_piston_3d');
    const sonarLvl = b.sonar || 0;
    const artLvl = b.artillery || 0;
    const activeCustom = this.getActiveCustomJaeger();
    const evoJ = Math.max(0, (this.data.evolution?.jaegerTier || 1) - 1);
    const evoB = Math.max(0, (this.data.evolution?.baseTier || 1) - 1);
    const customLvlMult = activeCustom ? 1 + (activeCustom.evolutionLevel - 1) * 0.14 : 1;
    const evoMult = (1 + evoJ * 0.14) * customLvlMult;
    const dynDefenseBonus = (this.data.dynamicStructures || []).reduce((acc, s) => acc + (s.defenseBonus || 0), 0);
    const dynTechPulse = (this.data.customTechs || []).reduce((acc, t) => acc + (t.pulseBonus || 0), 0);
    const dynTechRegen = (this.data.customTechs || []).reduce((acc, t) => acc + (t.energyRegenBonus || 0), 0);

    return {
      maxArmor: Math.round(
        (base.resistance * 1.65 +
          (jLvl - 1) * 18 +
          mods.armor * 24 +
          defLvl * 14 +
          (b.hangar || 1) * 12 +
          npc.hangarArmorBonus +
          allianceBonus.armorBonus +
          (activeCustom?.armorBonus || 0) +
          (hasTitanium ? 28 : 0)) *
          maintMult *
          evoMult
      ),
      maxEnergy: Math.round(
        (base.energyStat * 1.45 +
          (jLvl - 1) * 10 +
          mods.reactor * 18 +
          reactLvl * 12 +
          (b.reactor || 1) * 8 +
          (b.launchpad || 1) * 10 +
          allianceBonus.energyBonus +
          (activeCustom?.reactorBonus || 0) +
          (hasShopArc ? 15 : 0)) *
          (1 + evoJ * 0.1)
      ),
      attackDamage: Math.round(
        (base.power * 0.38 +
          (jLvl - 1) * 6 +
          mods.weapons * 7 +
          trainLvl * 5 +
          (b.workshop || 1) * 4 +
          (b.training || 0) * 4 +
          (activeCustom?.powerBonus || 0) +
          (hasShopPiston ? 8 : 0)) *
          maintMult *
          evoMult
      ),
      pulseDamage: Math.round(
        (base.power * 0.72 +
          (jLvl - 1) * 9 +
          mods.weapons * 10 +
          mods.reactor * 5 +
          reactLvl * 6 +
          trainLvl * 5 +
          (b.research || 0) * 3 +
          (activeCustom?.powerBonus || 0) * 1.4 +
          dynTechPulse +
          (hasArc ? 18 : 0)) *
          evoMult
      ),
      moveSpeed:
        5.5 +
        (base.mobility + (b.academy || 0) * 3 + (hasDrift ? 10 : 0) + (activeCustom?.agilityBonus || 0)) / 18 +
        mods.thrusters * 0.65 +
        evoJ * 0.35,
      underwaterSpeedBonus: 1 + sonarLvl * 0.08 + mods.thrusters * 0.14 + evoJ * 0.05,
      sonarArmorShred: Math.min(0.45, sonarLvl * 0.05 + evoB * 0.03),
      turretDamage: 8 + defLvl * 4 + artLvl * 7 + evoB * 8 + Math.round(dynDefenseBonus * 0.35),
      turretInterval: Math.max(0.75, 2.4 - artLvl * 0.22 - Math.min(0.4, defLvl * 0.05) - Math.min(0.4, evoB * 0.08)),
      energyRegen:
        (6.5 + reactLvl * 1.5 + mods.reactor * 1.4 + (b.reactor || 1) * 0.9 + dynTechRegen + (hasArc ? 1.8 : 0) + (hasShopArc ? 1.2 : 0)) *
        (1 + evoJ * 0.08),
      stabilityBonus:
        base.stability + (b.academy || 0) * 4 + (b.training || 0) * 4 + mods.sensors * 8 + (hasDrift ? 12 : 0) + evoJ * 5,
      sensorRange: 95 + mods.sensors * 28 + (b.command || 1) * 8 + sonarLvl * 18 + evoB * 15,
      visualScale: 1 + Math.min(0.32, evoJ * 0.04 + ((activeCustom?.evolutionLevel || 1) - 1) * 0.03),
      maintenance: this.data.jaegerMaintenance[id] ?? 100
    };
  }

  getJaegerModuleCost(slot: JaegerModuleSlot, currentLevel: number): Partial<Record<ResourceKey, number>> {
    const meta = JAEGER_MODULE_CATALOG.find(m => m.slot === slot);
    if (!meta) return { alloy: 150 };
    const scale = 1 + currentLevel * 0.5;
    const out: Partial<Record<ResourceKey, number>> = {};
    for (const [k, v] of Object.entries(meta.baseCost)) {
      out[k as ResourceKey] = Math.round((v || 0) * scale);
    }
    return out;
  }

  installJaegerModule(
    jaegerId: JaegerId,
    slot: JaegerModuleSlot,
    instant = false
  ): { ok: boolean; msg: string } {
    const meta = JAEGER_MODULE_CATALOG.find(m => m.slot === slot);
    if (!meta) return { ok: false, msg: 'Módulo desconocido.' };
    const mods = this.data.jaegerModules[jaegerId] || defaultModules();
    const curLvl = mods[slot] || 0;
    if (curLvl >= meta.maxLevel) return { ok: false, msg: `${meta.name} ya está al nivel máximo.` };
    if (this.data.jaegerUpgradeTasks.some(t => t.jaegerId === jaegerId && t.slot === slot)) {
      return { ok: false, msg: 'Instalación de módulo ya en curso en el Hangar.' };
    }
    const cost = this.getJaegerModuleCost(slot, curLvl);
    if (!this.transact(cost, {})) {
      return { ok: false, msg: 'Recursos insuficientes para fabricar este módulo.' };
    }
    if (instant) {
      this.data.jaegerModules[jaegerId][slot] = curLvl + 1;
      this.data.xp += 35;
      this.completeBaseOp('op_maint');
      this.logTx('upgrade', `${JAEGERS[jaegerId].name}: ${meta.name} Nv.${curLvl + 1} instalado`);
      this.save();
      return { ok: true, msg: `${meta.name} Nv.${curLvl + 1} instalado y visible en el Jaeger 3D.` };
    }
    const now = Date.now();
    const speedBonus = 1 + (this.data.buildings.workshop || 1) * 0.12;
    const durationMs = Math.max(3500, Math.round((meta.installSeconds * 1000) / speedBonus));
    const task: JaegerModuleTask = {
      id: `mod-${now}-${Math.floor(Math.random() * 999)}`,
      jaegerId,
      slot,
      targetLevel: curLvl + 1,
      label: `${meta.name} Nv.${curLvl + 1} (${JAEGERS[jaegerId].name})`,
      startedAt: now,
      durationMs,
      endsAt: now + durationMs
    };
    this.data.jaegerUpgradeTasks.push(task);
    this.logTx('upgrade', `Instalación iniciada: ${task.label}`);
    this.save();
    return { ok: true, msg: `Instalando ${task.label} en el Hangar 3D (${Math.ceil(durationMs / 1000)}s).` };
  }

  tickJaegerModuleTasks(now = Date.now()): string[] {
    const doneMsgs: string[] = [];
    const remaining: JaegerModuleTask[] = [];
    for (const task of this.data.jaegerUpgradeTasks) {
      if (now >= task.endsAt) {
        this.data.jaegerModules[task.jaegerId][task.slot] = Math.max(
          this.data.jaegerModules[task.jaegerId][task.slot] || 0,
          task.targetLevel
        );
        this.data.xp += 35;
        this.completeBaseOp('op_maint');
        const msg = `Módulo instalado en ${JAEGERS[task.jaegerId].name}: ${task.label}.`;
        doneMsgs.push(msg);
      } else {
        remaining.push(task);
      }
    }
    if (doneMsgs.length > 0) {
      this.data.jaegerUpgradeTasks = remaining;
      for (const m of doneMsgs) this.logTx('upgrade', m);
      this.save();
    }
    return doneMsgs;
  }

  repairJaegerMaintenance(jaegerId: JaegerId, free = false): { ok: boolean; msg: string } {
    const cur = this.data.jaegerMaintenance[jaegerId] ?? 100;
    if (cur >= 100 && !free) return { ok: false, msg: 'El mantenimiento estructural ya está al 100%.' };
    if (!free && !this.data.director?.freeSandbox && !this.transact({ alloy: 65, energy: 45 }, {})) {
      return { ok: false, msg: 'Requiere 65 Aleación y 45 Energía para mantenimiento completo.' };
    }
    this.data.jaegerMaintenance[jaegerId] = 100;
    this.completeBaseOp('op_maint');
    this.logTx('upgrade', `Mantenimiento 100% completado para ${JAEGERS[jaegerId].name}`);
    this.save();
    return { ok: true, msg: `${JAEGERS[jaegerId].name} restaurado al 100% de mantenimiento.` };
  }

  recordMissionWear(jaegerId: JaegerId, wearAmount = 8) {
    const canteenReduction = Math.min(0.45, (this.data.buildings.canteen || 0) * 0.12);
    const actualWear = Math.max(2, Math.round(wearAmount * (1 - canteenReduction)));
    this.data.jaegerMaintenance[jaegerId] = clamp((this.data.jaegerMaintenance[jaegerId] ?? 100) - actualWear, 35, 100);
    this.save();
  }

  upgradeJaeger(id: JaegerId) {
    const lvl = this.data.jaegerLevels[id] || 1;
    const cost: Partial<Record<ResourceKey, number>> = {
      alloy: 150 + lvl * 85,
      components: 18 + lvl * 12,
      energy: 95 + lvl * 55
    };
    if (!this.spendResources(cost)) return { ok: false, reason: 'Faltan Aleación, Componentes o Energía.', level: lvl };
    this.data.jaegerLevels[id] = lvl + 1;
    this.logTx('upgrade', `Jaeger ${JAEGERS[id].name} mejorado al Nivel ${lvl + 1}`);
    this.save();
    return { ok: true, level: lvl + 1 };
  }

  setJaeger(id: JaegerId) {
    const required: Record<JaegerId, number> = { gipsy: 0, striker: 2, sentinel: 3, cherno: 4 };
    if (!this.data.director?.freeSandbox && consecutiveMissionCount(this.data.completedMissions) < required[id]) return false;
    this.data.selectedJaeger = id;
    this.data.activeCustomJaegerId = '';
    this.save();
    return true;
  }

  storageCapacity() {
    const dynStorage = (this.data.dynamicStructures || []).reduce((acc, s) => acc + (s.storageBonus || 0), 0);
    return 2400 + (this.data.buildings.warehouse || 1) * 1500 + dynStorage;
  }

  productionRates() {
    const b = this.data.buildings;
    const npc = this.getNpcBonuses();
    const scanMult = this.data.researchedTechs.includes('basic_scanning') ? 1.1 : 1.0;
    const dormMult = 1 + (b.dorms || 0) * 0.08;
    const evoBaseMult = 1 + Math.max(0, (this.data.evolution?.baseTier || 1) - 1) * 0.22;
    const crewEffMult = 1 + Math.min(0.8, (this.data.dynamicCrew || []).reduce((acc, c) => acc + (c.efficiencyPct || 0) / 100, 0));
    const dirMult = Math.max(1, this.data.director?.ecoMult || 1) * evoBaseMult * crewEffMult;
    const dynAlloy = (this.data.dynamicStructures || []).reduce((acc, s) => acc + (s.alloyPerHour || 0), 0);
    const dynEnergy = (this.data.dynamicStructures || []).reduce((acc, s) => acc + (s.energyPerHour || 0), 0);
    const ewBonus = computeEarthWarsBonuses(this.data.earthWarsBase || []);
    return {
      alloy: Math.round(((b.workshop || 0) * 35 + (b.refinery || 0) * 45 + dynAlloy + ewBonus.alloyPerMin * 60) * npc.alloyMult * dormMult * dirMult),
      energy: Math.round(((b.reactor || 0) * 45 + dynEnergy + ewBonus.energyPerMin * 60) * dormMult * dirMult),
      components: Math.round(((b.workshop || 0) * 8 + (b.refinery || 0) * 4) * npc.alloyMult * dirMult),
      materials: Math.round(((b.construction || 0) * 28 + (b.port || 0) * 22) * dormMult * dirMult),
      research: Math.round(((b.command || 0) * 2 + (b.research || 0) * 5 + (b.refinery || 0) * 3) * npc.researchMult * scanMult * dirMult),
      credits: Math.round(((b.command || 0) * 12 + (b.port || 0) * 30 + (b.comms || 0) * 25) * npc.commsCreditsMult * dirMult)
    };
  }

  addResources(values: Partial<Record<ResourceKey, number>>) {
    if (!isValidResourceMap(values)) return false;
    const capacity = this.storageCapacity();
    for (const key of RESOURCE_KEYS) {
      const amount = values[key] ?? 0;
      const cap = key === 'credits' ? 9999999 : capacity;
      this.data.resources[key] = Math.min(cap, this.data.resources[key] + amount);
    }
    this.save();
    return true;
  }

  spendResources(cost: Partial<Record<ResourceKey, number>>) {
    if (!isValidResourceMap(cost)) return false;
    for (const key of RESOURCE_KEYS) {
      if (this.data.resources[key] < (cost[key] ?? 0)) return false;
    }
    for (const key of RESOURCE_KEYS) this.data.resources[key] -= cost[key] ?? 0;
    this.save();
    return true;
  }

  private transact(cost: Partial<Record<ResourceKey, number>>, reward: Partial<Record<ResourceKey, number>>) {
    if (!isValidResourceMap(cost) || !isValidResourceMap(reward)) return false;
    for (const key of RESOURCE_KEYS) {
      if (this.data.resources[key] < (cost[key] ?? 0)) return false;
    }
    const capacity = this.storageCapacity();
    for (const key of RESOURCE_KEYS) {
      const next = this.data.resources[key] - (cost[key] ?? 0) + (reward[key] ?? 0);
      const cap = key === 'credits' ? 9999999 : capacity;
      this.data.resources[key] = Math.min(cap, next);
    }
    this.save();
    return true;
  }

  getBuildingUpgradeCost(id: BuildingId): Partial<Record<ResourceKey, number>> {
    const entry = BUILDING_CATALOG.find(b => b.id === id);
    const lvl = this.data.buildings[id] || 0;
    const scale = lvl === 0 ? 0.85 : 1 + lvl * 0.42;
    const out: Partial<Record<ResourceKey, number>> = {};
    if (!entry) return { alloy: 140, energy: 80 };
    for (const [k, v] of Object.entries(entry.baseCost)) {
      out[k as ResourceKey] = Math.round((v || 0) * scale);
    }
    return out;
  }

  startBuilderTask(
    botId: 'atlas' | 'hephaestus' | 'goliath',
    targetBuilding: BuildingId | 'jaeger',
    action: BuilderTask['action']
  ): { ok: boolean; reason?: string; task?: BuilderTask } {
    if (!this.getUnlockedBotIds().includes(botId)) {
      return { ok: false, reason: `${botId.toUpperCase()} requiere Base Nivel 2 o Centro Construcción Nv.2.` };
    }
    if (this.data.builderTasks.some(t => t.botId === botId)) {
      return { ok: false, reason: `${botId.toUpperCase()} ya está ocupado en otra obra.` };
    }

    let cost: Partial<Record<ResourceKey, number>> = {};
    let label = '';
    let baseSeconds = 9;

    if (action === 'maintain_jaeger' || targetBuilding === 'jaeger') {
      cost = { alloy: 70, components: 8, energy: 50 };
      label = `Mantenimiento ${JAEGERS[this.data.selectedJaeger].name}`;
      baseSeconds = 8;
    } else if (action === 'transport') {
      cost = { energy: 45 };
      label = `Transporte logístico a ${BUILDING_CATALOG.find(b => b.id === targetBuilding)?.name || targetBuilding}`;
      baseSeconds = 7;
    } else if (action === 'repair') {
      cost = { alloy: 65, materials: 55 };
      label = `Reparación de ${BUILDING_CATALOG.find(b => b.id === targetBuilding)?.name || targetBuilding}`;
      baseSeconds = 8;
    } else {
      const meta = BUILDING_CATALOG.find(b => b.id === targetBuilding);
      if (!meta) return { ok: false, reason: 'Instalación desconocida.' };
      if (this.getBaseLevel() < meta.unlockBaseLevel) {
        return { ok: false, reason: `Requiere Base Nivel ${meta.unlockBaseLevel}.` };
      }
      const curLvl = this.data.buildings[targetBuilding] || 0;
      if (curLvl >= meta.maxLevel) return { ok: false, reason: 'Instalación al nivel máximo.' };
      if (this.data.builderTasks.some(t => t.targetBuilding === targetBuilding)) {
        return { ok: false, reason: 'Ya hay una cuadrilla construyendo esta instalación.' };
      }
      cost = this.getBuildingUpgradeCost(targetBuilding);
      label = `${curLvl === 0 ? 'Construir' : 'Ampliar Nv.' + (curLvl + 1)}: ${meta.name}`;
      baseSeconds = meta.buildSeconds;
    }

    if (!this.transact(cost, {})) {
      return { ok: false, reason: 'Recursos insuficientes para iniciar esta obra.' };
    }

    const speedBonus = 1 + (this.data.buildings.construction || 1) * 0.14;
    const durationMs = Math.max(4500, Math.round((baseSeconds * 1000) / speedBonus));
    const now = Date.now();
    const task: BuilderTask = {
      id: `task-${now}-${Math.floor(Math.random() * 999)}`,
      botId,
      targetBuilding,
      action: (this.data.buildings[targetBuilding as BuildingId] || 0) === 0 && action === 'upgrade' ? 'build' : action,
      label,
      cost,
      startedAt: now,
      durationMs,
      endsAt: now + durationMs
    };

    this.data.builderTasks.push(task);
    this.logTx('builder', `Asignado ${botId.toUpperCase()}: ${label}`);
    this.save();
    return { ok: true, task };
  }

  tickBuilderTasks(now = Date.now()): string[] {
    const completedMessages: string[] = [];
    const remaining: BuilderTask[] = [];

    for (const task of this.data.builderTasks) {
      if (now >= task.endsAt) {
        if (task.action === 'maintain_jaeger' || task.targetBuilding === 'jaeger') {
          this.data.inventory.repairKit = (this.data.inventory.repairKit || 0) + 1;
          this.data.jaegerMaintenance[this.data.selectedJaeger] = 100;
          this.data.xp += 35;
          this.completeBaseOp('op_maint');
          completedMessages.push(`${task.botId.toUpperCase()} completó mantenimiento Jaeger (+1 Kit y 100% estado).`);
        } else if (task.action === 'transport') {
          this.transact({}, { alloy: 110, materials: 95, credits: 75 });
          this.completeBaseOp('op_port');
          completedMessages.push(`${task.botId.toUpperCase()} entregó lote de suministros (+110 Aleación, +95 Mat.).`);
        } else if (task.action === 'repair') {
          const bId = task.targetBuilding as BuildingId;
          this.data.buildingIntegrity[bId] = 100;
          this.completeBaseOp('op_inspect');
          completedMessages.push(`${task.botId.toUpperCase()} restauró al 100% ${bId.toUpperCase()}.`);
        } else {
          const bId = task.targetBuilding as BuildingId;
          const prevBase = this.getBaseLevel();
          const nextLvl = (this.data.buildings[bId] || 0) + 1;
          this.data.buildings[bId] = nextLvl;
          this.data.buildingIntegrity[bId] = 100;
          this.data.xp += 50;
          this.completeBaseOp('op_inspect');
          const nextBase = this.getBaseLevel();
          const lvlNote = nextBase > prevBase ? ` · ¡BASE ASCENDIDA A NIVEL ${nextBase}!` : '';
          completedMessages.push(`${task.botId.toUpperCase()} completó fase 7/7: ${bId.toUpperCase()} Nv.${nextLvl}${lvlNote}`);
        }
      } else {
        remaining.push(task);
      }
    }

    if (completedMessages.length > 0) {
      this.data.builderTasks = remaining;
      for (const m of completedMessages) this.logTx('builder', m);
      this.save();
    }
    return completedMessages;
  }

  cancelBuilderTask(taskId: string): { ok: boolean; reason?: string } {
    const idx = this.data.builderTasks.findIndex(t => t.id === taskId);
    if (idx === -1) return { ok: false, reason: 'Tarea no encontrada.' };
    const task = this.data.builderTasks[idx];
    const refund: Partial<Record<ResourceKey, number>> = {};
    for (const [k, v] of Object.entries(task.cost)) {
      refund[k as ResourceKey] = Math.floor((v || 0) * 0.75);
    }
    this.data.builderTasks.splice(idx, 1);
    this.transact({}, refund);
    this.logTx('builder', `Tarea cancelada (${task.label}) · 75% reembolsado`);
    this.save();
    return { ok: true };
  }

  upgradeBuilding(id: BuildingId): { ok: boolean; level: number; reason?: string; cost?: Partial<Record<ResourceKey, number>> } {
    const cur = this.data.buildings[id] || 0;
    const meta = BUILDING_CATALOG.find(b => b.id === id);
    if (!meta) return { ok: false, level: cur, reason: 'Instalación desconocida.' };
    if (this.getBaseLevel() < meta.unlockBaseLevel) {
      return { ok: false, level: cur, reason: `Requiere Base Nivel ${meta.unlockBaseLevel}.` };
    }
    if (cur >= meta.maxLevel) return { ok: false, level: cur, reason: 'Nivel máximo alcanzado.' };
    const cost = this.getBuildingUpgradeCost(id);
    if (!this.transact(cost, {})) return { ok: false, level: cur, reason: 'Recursos insuficientes.' };
    this.data.buildings[id] = cur + 1;
    this.data.buildingIntegrity[id] = 100;
    this.logTx('building', `${meta.name} ${cur === 0 ? 'construido' : 'mejorado al Nivel ' + (cur + 1)}`);
    this.save();
    return { ok: true, level: cur + 1, cost };
  }

  buyMarketGood(good: keyof typeof MARKET_PRICES): { ok: boolean; msg: string } {
    const item = MARKET_PRICES[good];
    const portDiscount = Math.max(0.75, 1 - (this.data.buildings.port || 0) * 0.04);
    const price = Math.round(item.buyCredits * portDiscount);
    if ((this.data.marketStock[good] || 0) < item.batch) {
      return { ok: false, msg: 'Sin existencias suficientes en el Mercado PPDC.' };
    }
    if (!this.transact({ credits: price }, { [good]: item.batch })) {
      return { ok: false, msg: `Necesitas ${price} Créditos PPDC.` };
    }
    this.data.marketStock[good] -= item.batch;
    this.completeBaseOp('op_port');
    this.logTx('market', `Compra: +${item.batch} ${item.label} por ${price} Créditos`);
    this.save();
    return { ok: true, msg: `Compraste +${item.batch} ${item.label} por ${price} Créditos.` };
  }

  sellMarketGood(good: keyof typeof MARKET_PRICES): { ok: boolean; msg: string } {
    const item = MARKET_PRICES[good];
    if (!this.transact({ [good]: item.batch }, { credits: item.sellCredits })) {
      return { ok: false, msg: `Necesitas ${item.batch} de ${item.label} para vender.` };
    }
    this.data.marketStock[good] = Math.min(999, (this.data.marketStock[good] || 0) + item.batch);
    this.completeBaseOp('op_port');
    this.logTx('market', `Venta: -${item.batch} ${item.label} por +${item.sellCredits} Créditos`);
    this.save();
    return { ok: true, msg: `Vendiste ${item.batch} ${item.label} por +${item.sellCredits} Créditos.` };
  }

  getActiveContracts(): DynamicSupplyContract[] {
    const cycle = this.data.contractCycle || 0;
    const scale = 1 + cycle * 0.35;
    return SUPPLY_CONTRACTS.map((base, idx) => {
      const id = cycle === 0 ? base.id : `${base.id}_c${cycle}`;
      const cost: Partial<Record<ResourceKey, number>> = {};
      const reward: Partial<Record<ResourceKey, number>> = {};
      for (const [k, v] of Object.entries(base.cost)) {
        cost[k as ResourceKey] = Math.round((v || 0) * scale);
      }
      for (const [k, v] of Object.entries(base.reward)) {
        reward[k as ResourceKey] = Math.round((v || 0) * (1 + cycle * 0.4));
      }
      return {
        id,
        title: cycle === 0 ? base.title : `${base.title} · Lote #${cycle + 1}.${idx + 1}`,
        desc: cycle === 0 ? base.desc : `Contrato operativo renovado (Ciclo ${cycle + 1}).`,
        cost,
        reward
      };
    });
  }

  claimContract(contractId: string): { ok: boolean; msg: string } {
    if (this.data.claimedContracts.includes(contractId)) {
      return { ok: false, msg: 'Contrato ya completado.' };
    }
    const active = this.getActiveContracts();
    const c = active.find(x => x.id === contractId);
    if (!c) return { ok: false, msg: 'Contrato no encontrado.' };
    const mult = this.getNpcBonuses().commsCreditsMult * this.getAllianceBonuses().creditsMult;
    const reward = { ...c.reward };
    if (reward.credits) reward.credits = Math.round(reward.credits * mult);
    if (!this.transact(c.cost, reward)) {
      return { ok: false, msg: 'Faltan suministros para cumplir este contrato.' };
    }
    this.data.claimedContracts.push(contractId);
    this.data.xp += 55 + (this.data.contractCycle || 0) * 15;
    this.logTx('contract', `Contrato cumplido: ${c.title}`);

    // If all contracts in current cycle are claimed, advance to a fresh cycle automatically
    if (active.every(item => this.data.claimedContracts.includes(item.id))) {
      this.data.contractCycle = (this.data.contractCycle || 0) + 1;
      this.logTx('contract', `Nuevos contratos PPDC disponibles (Ciclo ${this.data.contractCycle + 1})`);
    }
    this.save();
    return { ok: true, msg: `Contrato ${c.title} completado y acreditado.` };
  }

  startShipment(): { ok: boolean; msg: string } {
    if ((this.data.buildings.port || 0) <= 0) {
      return { ok: false, msg: 'Construye el Puerto Industrial (Base Nv.3) para despachar convoyes.' };
    }
    if (this.data.shipments.length >= 2) {
      return { ok: false, msg: 'Máximo 2 convoyes simultáneos en tránsito.' };
    }
    if (!this.transact({ credits: 90, energy: 60 }, {})) {
      return { ok: false, msg: 'Requiere 90 Créditos y 60 Energía para fletar el buque.' };
    }
    const portLvl = this.data.buildings.port || 1;
    const now = Date.now();
    const duration = Math.max(8000, 16000 - portLvl * 1500);
    const shipment: ActiveShipment = {
      id: `ship-${now}`,
      routeName: `Convoy Costa Norte #${Math.floor((now / 1000) % 900) + 100}`,
      reward: {
        alloy: 140 + portLvl * 25,
        materials: 120 + portLvl * 20,
        components: 18 + portLvl * 4
      },
      startedAt: now,
      endsAt: now + duration
    };
    this.data.shipments.push(shipment);
    this.completeBaseOp('op_port');
    this.logTx('market', `Convoy despachado: ${shipment.routeName}`);
    this.save();
    return { ok: true, msg: `${shipment.routeName} zarpó desde el Puerto Industrial.` };
  }

  tickShipments(now = Date.now()): string[] {
    const arrived: string[] = [];
    const active: ActiveShipment[] = [];
    for (const s of this.data.shipments) {
      if (now >= s.endsAt) {
        this.transact({}, s.reward);
        for (const item of SHOP_3D_CATALOG) {
          if (item.category === 'consumable' || item.category === 'material') {
            this.data.shopStock[item.id] = Math.min(25, (this.data.shopStock[item.id] || 0) + 2);
          }
        }
        arrived.push(`${s.routeName} arribó al puerto (+${s.reward.alloy} Aleación, +${s.reward.materials} Mat.).`);
      } else {
        active.push(s);
      }
    }
    if (arrived.length > 0) {
      this.data.shipments = active;
      for (const m of arrived) this.logTx('market', m);
      this.save();
    }
    return arrived;
  }

  createTradeOffer(offeringKey: ResourceKey, offeringAmt: number, requestingKey: ResourceKey, requestingAmt: number) {
    if (offeringKey === requestingKey || offeringAmt <= 0 || requestingAmt <= 0) {
      return { ok: false, msg: 'Selecciona dos recursos distintos y cantidades válidas.' };
    }
    if (!this.transact({ [offeringKey]: offeringAmt }, {})) {
      return { ok: false, msg: 'No tienes saldo suficiente para publicar esta oferta.' };
    }
    this.data.tradeOffers.unshift({
      id: `offer-${Date.now()}`,
      author: 'Tú (Shatterdome Principal)',
      offering: { key: offeringKey, amount: offeringAmt },
      requesting: { key: requestingKey, amount: requestingAmt },
      status: 'open',
      createdAt: Date.now()
    });
    this.logTx('market', `Oferta publicada: ${offeringAmt} ${RESOURCE_LABELS[offeringKey]} ↔ ${requestingAmt} ${RESOURCE_LABELS[requestingKey]}`);
    this.save();
    return { ok: true, msg: 'Oferta de intercambio publicada en la red PPDC.' };
  }

  acceptTradeOffer(offerId: string) {
    const offer = this.data.tradeOffers.find(o => o.id === offerId && o.status === 'open');
    if (!offer) return { ok: false, msg: 'Oferta no disponible.' };
    if (offer.author.startsWith('Tú')) {
      return { ok: false, msg: 'No puedes aceptar tu propia oferta; puedes cancelarla para recuperar tus recursos.' };
    }
    if (!this.transact({ [offer.requesting.key]: offer.requesting.amount }, { [offer.offering.key]: offer.offering.amount })) {
      return { ok: false, msg: `Necesitas ${offer.requesting.amount} de ${RESOURCE_LABELS[offer.requesting.key]}.` };
    }
    offer.status = 'filled';
    this.logTx('market', `Intercambio con ${offer.author}: +${offer.offering.amount} ${RESOURCE_LABELS[offer.offering.key]}`);
    this.save();
    return { ok: true, msg: `Intercambio completado con ${offer.author}.` };
  }

  unlockTech(techId: string) {
    if ((this.data.buildings.research || 0) <= 0) {
      return { ok: false, msg: 'Construye primero el Laboratorio de Investigación (Base Nv.4).' };
    }
    const tech = TECH_TREE.find(t => t.id === techId);
    if (!tech) return { ok: false, msg: 'Tecnología desconocida.' };
    if (this.data.researchedTechs.includes(techId)) return { ok: false, msg: 'Tecnología ya investigada.' };
    if (tech.requires && !this.data.researchedTechs.includes(tech.requires)) {
      return { ok: false, msg: 'Requiere investigar primero el nodo anterior.' };
    }
    if (!this.transact(tech.cost, {})) {
      return { ok: false, msg: 'Faltan recursos o datos de investigación.' };
    }
    this.data.researchedTechs.push(techId);
    this.data.xp += 85;
    this.completeBaseOp('op_research');
    this.logTx('research', `Tecnología desbloqueada: ${tech.name}`);
    this.save();
    return { ok: true, msg: `Tecnología ${tech.name} activa en el Shatterdome.` };
  }

  setActivePilotPair(pairId: string) {
    if (!PILOT_PAIRS.some(p => p.id === pairId)) return false;
    this.data.activePilotPair = pairId;
    this.completeBaseOp('op_training');
    this.save();
    return true;
  }

  completeBaseOp(opId: string) {
    if (this.data.completedBaseOps.includes(opId)) return false;
    const op = SHATTERDOME_OPS.find(o => o.id === opId);
    if (!op) return false;
    this.data.completedBaseOps.push(opId);
    this.transact({}, op.reward);
    this.data.xp += 60;
    this.logTx('mission', `Operación de base completada: ${op.title}`);
    this.save();
    return true;
  }

  buyItem(item: 'repairKit' | 'armorParts' | 'researchData', cost: Partial<Record<ResourceKey, number>>) {
    if (!isValidResourceMap(cost)) return false;
    if (!this.transact(cost, {})) return false;
    this.data.inventory[item] = (this.data.inventory[item] || 0) + 1;
    this.logTx('inventory', `Adquirido: ${item}`);
    this.save();
    return true;
  }

  buyShop3dItem(itemId: string): { ok: boolean; msg: string } {
    const item = SHOP_3D_CATALOG.find(i => i.id === itemId);
    if (!item) return { ok: false, msg: 'Artículo no encontrado en el catálogo 3D.' };
    const isOneTime = item.category === 'module' || item.category === 'finish';
    if (isOneTime && this.data.purchasedShopItems.includes(item.id)) {
      if (item.finishId) {
        this.data.activeJaegerFinish = item.finishId;
        this.save();
        return { ok: true, msg: `Acabado ${item.name} equipado en el Hangar.` };
      }
      return { ok: false, msg: 'Módulo ya instalado en este Jaeger.' };
    }
    if (this.getBaseLevel() < item.minBaseLevel) {
      return { ok: false, msg: `Requiere Base Nivel ${item.minBaseLevel} para adquirir este artículo.` };
    }
    const stock = this.data.shopStock[item.id] ?? item.initialStock;
    if (stock <= 0) {
      return { ok: false, msg: 'Sin existencias en la Tienda 3D. Despacha un convoy para reponer.' };
    }
    if (!this.transact(item.cost, item.grantResources || {})) {
      return { ok: false, msg: 'Recursos o Créditos PPDC insuficientes.' };
    }
    this.data.shopStock[item.id] = Math.max(0, stock - 1);
    if (item.grantItem) {
      this.data.inventory[item.grantItem] = (this.data.inventory[item.grantItem] || 0) + 1;
    }
    if (isOneTime) {
      this.data.purchasedShopItems.push(item.id);
    }
    if (item.finishId) {
      this.data.activeJaegerFinish = item.finishId;
    }
    this.data.xp += 25;
    this.completeBaseOp('op_port');
    this.logTx('market', `Tienda Militar 3D: ${item.name}`);
    this.save();
    return { ok: true, msg: `${item.name} adquirido y aplicado.` };
  }

  setJaegerFinish(finish: 'standard' | 'obsidian' | 'pacific_gold' | 'arctic_steel'): boolean {
    if (finish !== 'standard') {
      const unlocked = SHOP_3D_CATALOG.some(
        i => i.finishId === finish && this.data.purchasedShopItems.includes(i.id)
      );
      if (!unlocked) return false;
    }
    this.data.activeJaegerFinish = finish;
    this.save();
    return true;
  }

  consumeItem(item: 'repairKit' | 'armorParts' | 'researchData'): boolean {
    const count = this.data.inventory[item] || 0;
    if (count <= 0) return false;
    this.data.inventory[item] = count - 1;
    if (item === 'researchData') {
      this.data.xp += 45;
      this.addResources({ research: 4 });
      this.completeBaseOp('op_research');
    }
    this.save();
    return true;
  }

  upgrade(key: keyof TitanesSave['upgrades']) {
    if (!Object.hasOwn(this.data.upgrades, key)) return { ok: false, cost: { alloy: 0, energy: 0 }, level: 0 };
    const level = this.data.upgrades[key] ?? 0;
    const cost = { alloy: 160 + level * 130, energy: 100 + level * 90 };
    if (!this.transact(cost, {})) return { ok: false, cost, level };
    this.data.upgrades[key] = level + 1;
    this.logTx('upgrade', `Sistema ${key} mejorado al Nivel ${level + 1}`);
    this.save();
    return { ok: true, cost, level: level + 1 };
  }

  collectProduction() {
    const rates = this.productionRates();
    const productionKey = STORAGE_KEY + '-production-last-claim';
    let lastClaim = 0;
    try {
      lastClaim = Math.max(0, Number(safeStorage.getItem(productionKey)) || 0);
    } catch {
      /* ignore */
    }
    const now = Date.now();
    const elapsedHours = lastClaim > 0 ? clamp((now - lastClaim) / 3600000, 0, 8) : 1;
    if (elapsedHours < 0.03) {
      return {
        ok: false,
        reward: { alloy: 0, energy: 0, components: 0, materials: 0, research: 0, credits: 0 },
        reason: 'La producción todavía se está acumulando.'
      };
    }
    const capacity = this.storageCapacity();
    const reward = {
      alloy: Math.min(Math.floor(rates.alloy * elapsedHours), Math.max(0, capacity - this.data.resources.alloy)),
      energy: Math.min(Math.floor(rates.energy * elapsedHours), Math.max(0, capacity - this.data.resources.energy)),
      components: Math.min(Math.floor(rates.components * elapsedHours), Math.max(0, capacity - this.data.resources.components)),
      materials: Math.min(Math.floor(rates.materials * elapsedHours), Math.max(0, capacity - this.data.resources.materials)),
      research: Math.min(Math.floor(rates.research * elapsedHours), Math.max(0, capacity - this.data.resources.research)),
      credits: Math.floor(rates.credits * elapsedHours)
    };
    if (!this.transact({}, reward)) {
      return { ok: false, reward, reason: 'Almacén lleno o error de cobro.' };
    }
    try {
      safeStorage.setItem(productionKey, String(now));
    } catch {
      /* ignore */
    }
    this.logTx('building', `Producción reclamada: +${reward.alloy} Aleación, +${reward.energy} Energía, +${reward.credits} Créditos`);
    this.save();
    return { ok: true, reward };
  }

  rescueCivilians(count: number) {
    if (!Number.isSafeInteger(count) || count < 0) return { ok: false, rescued: 0, total: this.data.civiliansRescued };
    const mult = this.getNpcBonuses().medicalRescueMult;
    const adjusted = Math.round(count * mult);
    const reward = { alloy: adjusted * 8, energy: adjusted * 4, credits: adjusted * 3 };
    this.data.civiliansRescued += adjusted;
    this.data.xp += adjusted * 5;
    this.transact({}, reward);
    this.save();
    return { ok: true, rescued: adjusted, total: this.data.civiliansRescued };
  }

  createOrUpdateAlliance(name: string, tag?: string, perk?: AlliancePerk): { ok: boolean; msg: string } {
    const cleanName = name.replace(/\s+/g, ' ').trim().slice(0, 28);
    if (cleanName.length < 3) {
      return { ok: false, msg: 'El nombre de la alianza debe tener al menos 3 caracteres.' };
    }
    const cleanTag = (tag || cleanName.replace(/[^a-zA-Z0-9]/g, '').slice(0, 4) || 'PPDC').toUpperCase();
    this.data.alliance = {
      ...this.data.alliance,
      name: cleanName,
      tag: cleanTag,
      perk: perk || this.data.alliance.perk || 'armor'
    };
    this.logTx('alliance', `Alianza activa: [${cleanTag}] ${cleanName}`);
    this.save();
    return { ok: true, msg: `Alianza [${cleanTag}] ${cleanName} guardada con bonificación táctica.` };
  }

  setAlliancePerk(perk: AlliancePerk) {
    this.data.alliance.perk = perk;
    this.save();
  }

  upgradeAlliance(): { ok: boolean; msg: string; level: number } {
    if (!this.data.alliance.name) {
      return { ok: false, msg: 'Crea o registra una alianza antes de mejorar su estructura.', level: 1 };
    }
    const lvl = this.data.alliance.level || 1;
    const cost: Partial<Record<ResourceKey, number>> = {
      credits: 140 + lvl * 95,
      alloy: 120 + lvl * 75,
      energy: 90 + lvl * 55
    };
    if (!this.transact(cost, {})) {
      return { ok: false, msg: `Requiere ${cost.credits} CR, ${cost.alloy} AL y ${cost.energy} EN.`, level: lvl };
    }
    this.data.alliance.level = lvl + 1;
    this.data.alliance.contributionXp += 120;
    this.data.xp += 65;
    this.logTx('alliance', `Estructura de Alianza [${this.data.alliance.tag}] ascendida a Nv.${lvl + 1}`);
    this.save();
    return { ok: true, msg: `Estructura de Alianza ascendida a Nivel ${lvl + 1}.`, level: lvl + 1 };
  }

  recordCombatStats(kills: number, maxCombo: number) {
    if (kills > 0) this.data.totalKaijusDefeated += kills;
    if (maxCombo > this.data.bestCombo) this.data.bestCombo = maxCombo;
    this.save();
  }

  postTacticalMessage(raw: string): { ok: boolean; msg: string; entry?: TacticalChatEntry } {
    const clean = raw.replace(/\s+/g, ' ').trim();
    if (!clean) return { ok: false, msg: 'Escribe un comando o mensaje táctico.' };
    if (clean.length > 240) return { ok: false, msg: 'El mensaje supera 240 caracteres.' };

    const pushEntry = (channel: 'base' | 'system', author: string, body: string) => {
      const entry: TacticalChatEntry = {
        id: `tc-${Date.now()}-${Math.floor(Math.random() * 999)}`,
        ts: Date.now(),
        channel,
        author,
        body
      };
      this.data.tacticalChat.push(entry);
      if (this.data.tacticalChat.length > 45) {
        this.data.tacticalChat = this.data.tacticalChat.slice(-45);
      }
      this.save();
      return entry;
    };

    if (clean.startsWith('/')) {
      const cmd = clean.split(' ')[0].toLowerCase();
      if (cmd === '/limpiar') {
        this.data.tacticalChat = [
          {
            id: `sys-${Date.now()}`,
            ts: Date.now(),
            channel: 'system',
            author: 'CENTRAL PPDC',
            body: 'Registro táctico depurado. Comandos: /estado, /jaeger, /base, /mision, /convoy.'
          }
        ];
        this.save();
        return { ok: true, msg: 'Canal táctico depurado.' };
      }
      if (cmd === '/ayuda') {
        const entry = pushEntry(
          'system',
          'CENTRAL PPDC',
          'Comandos tácticos reales: /estado (recursos y récord), /jaeger (stats en combate), /base (obras y producción), /mision (nivel activo), /convoy (zarpar barco), /limpiar.'
        );
        return { ok: true, msg: 'Lista de comandos publicada.', entry };
      }
      if (cmd === '/estado') {
        const s = this.data;
        const entry = pushEntry(
          'system',
          'CENTRAL PPDC',
          `Base Nv.${this.getBaseLevel()} · Nivel Desbloq. ${s.unlockedMissions} · Bajas Kaiju: ${s.totalKaijusDefeated} · Combo Máx.: ${s.bestCombo}x · Recursos: ${s.resources.alloy} AL / ${s.resources.energy} EN / ${s.resources.credits} CR.${s.alliance.name ? ` Alianza [${s.alliance.tag}] Nv.${s.alliance.level}.` : ''}`
        );
        return { ok: true, msg: 'Estado táctico reportado.', entry };
      }
      if (cmd === '/jaeger') {
        const st = this.combatStats();
        const j = JAEGERS[this.data.selectedJaeger];
        const lvl = this.data.jaegerLevels[this.data.selectedJaeger] || 1;
        const entry = pushEntry(
          'system',
          'TELEMETRÍA JAEGER',
          `${j.label} (Nv.${lvl}) · Armadura ${st.maxArmor} · Energía ${st.maxEnergy} (+${st.energyRegen.toFixed(1)}/s) · Golpe ${st.attackDamage} · Pulso ${st.pulseDamage} · Vel. ${st.moveSpeed.toFixed(1)} m/s · Mant. ${st.maintenance}%.`
        );
        return { ok: true, msg: 'Telemetría Jaeger consultada.', entry };
      }
      if (cmd === '/base') {
        const rates = this.productionRates();
        const builtCount = Object.values(this.data.buildings).filter(v => (v || 0) > 0).length;
        const entry = pushEntry(
          'system',
          'INGENIERÍA SHATTERDOME',
          `${builtCount}/${BUILDING_CATALOG.length} estructuras activas · Obras en curso: ${this.data.builderTasks.length} · Prod/h: +${rates.alloy} AL, +${rates.energy} EN, +${rates.research} Inv., +${rates.credits} CR.`
        );
        return { ok: true, msg: 'Resumen de base publicado.', entry };
      }
      if (cmd === '/mision') {
        const mId = this.data.unlockedMissions;
        const def = getMissionDefinition(mId);
        const scen = getMissionScenario(mId);
        const entry = pushEntry(
          'system',
          'RADAR DE BRECHA',
          `Nivel ${mId} (${def.sector}): ${def.name} · ${scen.waveCount}x ${scen.kaijuName} (Clase ${scen.tier}, ${scen.kaijuHp} HP${scen.isBoss ? ', JEFE APEX' : ''}).`
        );
        return { ok: true, msg: 'Lectura de brecha actualizada.', entry };
      }
      if (cmd === '/convoy') {
        const r = this.startShipment();
        const entry = pushEntry('system', 'CONTROL PORTUARIO', r.msg);
        return { ok: r.ok, msg: r.msg, entry };
      }
      const entry = pushEntry('system', 'CENTRAL PPDC', `Comando desconocido "${cmd}". Usa /ayuda.`);
      return { ok: false, msg: `Comando desconocido "${cmd}".`, entry };
    }

    const entry = pushEntry('base', 'Comandante (Shatterdome)', clean);
    return { ok: true, msg: 'Bitácora táctica guardada.', entry };
  }

  completeMission(missionId: number, maxComboRun = 0) {
    const freeSandbox = Boolean(this.data.director?.freeSandbox);
    if (!Number.isInteger(missionId) || missionId < 1 || (!freeSandbox && missionId > this.data.unlockedMissions)) {
      return { ok: false, reward: { alloy: 0, energy: 0, research: 0, credits: 0, xp: 0 }, unlocks: [] as string[] };
    }
    const alreadyDone = this.data.completedMissions.includes(missionId);
    const fullReward = getMissionReward(missionId);
    const scen = getMissionScenario(missionId);
    const refineryLvl = this.data.buildings.refinery || 0;
    const allianceCreditsMult = this.getAllianceBonuses().creditsMult;
    const ecoMult = Math.max(1, this.data.director?.ecoMult || 1);
    const kaijuEvoBonus = 1 + Math.max(0, (this.data.evolution?.kaijuTier || 1) - 1) * 0.2;
    const factor = (alreadyDone ? 0.5 : 1) * ecoMult * kaijuEvoBonus;

    const reward = {
      alloy: Math.round((fullReward.alloy + refineryLvl * 35 * scen.waveCount) * factor),
      energy: Math.round(fullReward.energy * factor),
      research: Math.max(2, Math.round((fullReward.research + refineryLvl * scen.waveCount) * factor)),
      credits: Math.round(fullReward.credits * allianceCreditsMult * factor),
      xp: Math.round(fullReward.xp * factor)
    };

    const previouslyUnlocked = getCampaignUnlocks(this.data.completedMissions);
    this.transact(
      {},
      {
        alloy: reward.alloy,
        energy: reward.energy,
        research: reward.research,
        credits: reward.credits,
        components: 10 + Math.min(60, missionId * 2),
        materials: 60 + Math.min(400, missionId * 12)
      }
    );
    if (!alreadyDone) {
      this.data.completedMissions.push(missionId);
      this.data.unlockedMissions = Math.max(this.data.unlockedMissions, missionId + 1);
    }
    this.data.totalKaijusDefeated += scen.waveCount;
    if (maxComboRun > this.data.bestCombo) this.data.bestCombo = maxComboRun;
    this.data.xp += reward.xp;
    const evoGain = (scen.isBoss ? 3 : 1) + (refineryLvl > 0 ? 1 : 0);
    this.data.evolution.points += evoGain;
    this.recordMissionWear(this.data.selectedJaeger, Math.min(18, 6 + Math.floor(missionId / 2)));
    const unlocks = getCampaignUnlocks(this.data.completedMissions).filter(item => !previouslyUnlocked.includes(item));
    this.logTx('mission', `Nivel ${missionId} completado (+${reward.credits} CR, +${reward.xp} XP, +${evoGain} ADN Evo)`);
    this.save();
    return { ok: true, reward, unlocks, evoGain };
  }

  missionStatus(id: number) {
    const completed = this.data.completedMissions.includes(id);
    const unlocked = Boolean(this.data.director?.freeSandbox) || id <= this.data.unlockedMissions;
    return {
      unlocked,
      completed,
      current: id === this.data.unlockedMissions && !completed,
      reward: getMissionReward(id),
      unlocks: getMissionMilestones(id)
    };
  }

  campaignProgress() {
    const completed = consecutiveMissionCount(this.data.completedMissions);
    const rank = getCampaignRank(this.data.xp);
    return {
      completed,
      total: Math.max(12, this.data.unlockedMissions),
      storyTotal: 12,
      endlessTier: Math.max(0, completed - 12),
      highestUnlocked: this.data.unlockedMissions,
      xp: this.data.xp,
      rank,
      campaignComplete: completed >= 12,
      unlockedJaegers: getUnlockedJaegers(this.data.completedMissions)
    };
  }

  // --- Unified Director Admin, Creation Studio & Multi-Track Evolution ---

  getDirectorConfig(): DirectorConfig {
    return { ...this.data.director };
  }

  setDirectorConfig(partial: Partial<DirectorConfig>) {
    this.data.director = {
      ...this.data.director,
      ...partial,
      ecoMult: clamp(Number(partial.ecoMult ?? this.data.director.ecoMult) || 1, 1, 10),
      timeScale: clamp(Number(partial.timeScale ?? this.data.director.timeScale) || 1, 1, 4),
      kaijuEvolutionLevel: clamp(Math.floor(Number(partial.kaijuEvolutionLevel ?? this.data.director.kaijuEvolutionLevel) || 0), 0, 999)
    };
    this.save();
    return this.getDirectorConfig();
  }

  adminGrantResources(values: Partial<Record<ResourceKey, number>>, evolutionPoints = 0) {
    for (const key of RESOURCE_KEYS) {
      const amt = Math.floor(values[key] || 0);
      if (amt > 0) {
        this.data.resources[key] = clamp(this.data.resources[key] + amt, 0, 9999999);
      }
    }
    if (evolutionPoints > 0) {
      this.data.evolution.points = clamp(this.data.evolution.points + Math.floor(evolutionPoints), 0, 999999);
    }
    this.logTx('upgrade', `Director PPDC: inyección de recursos (+${evolutionPoints} ADN Evo)`);
    this.save();
  }

  adminCompleteAllTasks(): number {
    const future = Date.now() + 999999999;
    const b = this.tickBuilderTasks(future).length;
    const m = this.tickJaegerModuleTasks(future).length;
    const s = this.tickShipments(future).length;
    return b + m + s;
  }

  adminJumpToMission(missionId: number): number {
    const target = clamp(Math.floor(missionId) || 1, 1, 9999);
    this.data.unlockedMissions = Math.max(this.data.unlockedMissions, target);
    for (let i = 1; i < Math.min(target, 500); i++) {
      if (!this.data.completedMissions.includes(i)) this.data.completedMissions.push(i);
    }
    this.logTx('mission', `Director PPDC: frente táctico fijado en Nivel ${target}`);
    this.save();
    return target;
  }

  getActiveCustomJaeger(): CustomJaegerBlueprint | null {
    if (!this.data.activeCustomJaegerId) return null;
    return this.data.customJaegers.find(j => j.id === this.data.activeCustomJaegerId) || null;
  }

  createCustomJaeger(input: {
    name: string;
    chassis: JaegerId;
    finish?: CustomJaegerBlueprint['finish'];
    primaryColor?: string;
    accentColor?: string;
    headStyle?: JaegerHeadStyle;
    torsoStyle?: JaegerTorsoStyle;
    armStyle?: JaegerArmStyle;
    legStyle?: JaegerLegStyle;
    armorBonus?: number;
    powerBonus?: number;
    agilityBonus?: number;
    reactorBonus?: number;
  }): { ok: boolean; msg: string; blueprint?: CustomJaegerBlueprint } {
    const cleanName = input.name.replace(/\s+/g, ' ').trim().slice(0, 26);
    if (cleanName.length < 2) {
      return { ok: false, msg: 'El nombre del Jaeger personalizado debe tener al menos 2 caracteres.' };
    }
    const cost = this.data.director.freeSandbox ? {} : { alloy: 180, components: 20, credits: 140 };
    if (!this.transact(cost, {})) {
      return { ok: false, msg: 'Faltan 180 Aleación, 20 Comp. y 140 Créditos para ensamblar este Jaeger.' };
    }
    const blueprint: CustomJaegerBlueprint = {
      id: `cj-${Date.now()}-${Math.floor(Math.random() * 999)}`,
      name: cleanName.toUpperCase(),
      chassis: input.chassis,
      finish: input.finish || 'standard',
      primaryColor: /^#[0-9a-f]{6}$/i.test(input.primaryColor || '') ? String(input.primaryColor) : '#2f6c8a',
      accentColor: /^#[0-9a-f]{6}$/i.test(input.accentColor || '') ? String(input.accentColor) : '#ff7b2e',
      headStyle: input.headStyle || 'visor',
      torsoStyle: input.torsoStyle || 'turbine',
      armStyle: input.armStyle || 'balanced',
      legStyle: input.legStyle || 'standard',
      armorBonus: clamp(Math.floor(input.armorBonus ?? 24), 0, 200),
      powerBonus: clamp(Math.floor(input.powerBonus ?? 14), 0, 120),
      agilityBonus: clamp(Math.floor(input.agilityBonus ?? 16), 0, 120),
      reactorBonus: clamp(Math.floor(input.reactorBonus ?? 20), 0, 200),
      evolutionLevel: 1
    };
    this.data.customJaegers.unshift(blueprint);
    if (this.data.customJaegers.length > 24) this.data.customJaegers = this.data.customJaegers.slice(0, 24);
    this.data.selectedJaeger = blueprint.chassis;
    this.data.activeCustomJaegerId = blueprint.id;
    this.data.activeJaegerFinish = blueprint.finish;
    this.logTx('upgrade', `Forja Custom: ${blueprint.name} (${JAEGERS[blueprint.chassis].name})`);
    this.save();
    return { ok: true, msg: `Jaeger personalizado ${blueprint.name} creado y equipado en 3D.`, blueprint };
  }

  selectCustomJaeger(id: string): boolean {
    const found = this.data.customJaegers.find(j => j.id === id);
    if (!found) return false;
    this.data.selectedJaeger = found.chassis;
    this.data.activeCustomJaegerId = found.id;
    this.data.activeJaegerFinish = found.finish;
    this.save();
    return true;
  }

  evolveCustomJaeger(id: string): { ok: boolean; msg: string; level: number } {
    const found = this.data.customJaegers.find(j => j.id === id);
    if (!found) return { ok: false, msg: 'Plano Jaeger no encontrado.', level: 1 };
    const evoCost = this.data.director.freeSandbox ? 0 : 1 + Math.floor(found.evolutionLevel / 2);
    if (this.data.evolution.points < evoCost) {
      return { ok: false, msg: `Requiere ${evoCost} ADN de Evolución.`, level: found.evolutionLevel };
    }
    this.data.evolution.points -= evoCost;
    found.evolutionLevel += 1;
    found.armorBonus += 12;
    found.powerBonus += 6;
    found.reactorBonus += 10;
    this.logTx('upgrade', `Evolución Jaeger Custom: ${found.name} → Mk.${found.evolutionLevel}`);
    this.save();
    return { ok: true, msg: `${found.name} evolucionado a Mk.${found.evolutionLevel}!`, level: found.evolutionLevel };
  }

  createCustomKaiju(input: {
    name: string;
    archetype: KaijuArchetype;
    hp?: number;
    damage?: number;
    scale?: number;
    waveCount?: number;
    colorHex?: string;
    armorHex?: string;
    dorsalSpines?: number;
  }): { ok: boolean; msg: string; kaiju?: CustomKaijuBlueprint } {
    const cleanName = input.name.replace(/\s+/g, ' ').trim().slice(0, 28);
    if (cleanName.length < 2) {
      return { ok: false, msg: 'Escribe un nombre válido para el Kaiju.' };
    }
    const kaiju: CustomKaijuBlueprint = {
      id: `ck-${Date.now()}-${Math.floor(Math.random() * 999)}`,
      name: cleanName,
      archetype: input.archetype,
      tier: Number(input.hp || 180) >= 340 ? 'OMEGA' : Number(input.hp || 180) >= 220 ? 'IV' : 'II',
      hp: clamp(Math.floor(input.hp ?? 220), 60, 5000),
      damage: clamp(Math.floor(input.damage ?? 16), 4, 250),
      scale: clamp(Number(input.scale ?? 1.25), 0.75, 2.4),
      waveCount: clamp(Math.floor(input.waveCount ?? 1), 1, 5),
      colorHex: /^#[0-9a-f]{6}$/i.test(input.colorHex || '') ? String(input.colorHex) : '#ff4928',
      armorHex: /^#[0-9a-f]{6}$/i.test(input.armorHex || '') ? String(input.armorHex) : '#223634',
      dorsalSpines: clamp(Math.floor(input.dorsalSpines ?? 5), 2, 10),
      evolutionLevel: 1
    };
    this.data.customKaijus.unshift(kaiju);
    if (this.data.customKaijus.length > 24) this.data.customKaijus = this.data.customKaijus.slice(0, 24);
    this.logTx('mission', `Bioforja Kaiju creada: ${kaiju.name} (${kaiju.hp} HP)`);
    this.save();
    return { ok: true, msg: `Kaiju ${kaiju.name} creado en el catálogo abisal.`, kaiju };
  }

  evolveCustomKaiju(id: string): { ok: boolean; msg: string; level: number } {
    const found = this.data.customKaijus.find(k => k.id === id);
    if (!found) return { ok: false, msg: 'Kaiju no encontrado.', level: 1 };
    const evoCost = this.data.director.freeSandbox ? 0 : 1;
    if (this.data.evolution.points < evoCost) {
      return { ok: false, msg: 'Requiere 1 ADN de Evolución.', level: found.evolutionLevel };
    }
    this.data.evolution.points -= evoCost;
    found.evolutionLevel += 1;
    found.hp = Math.round(found.hp * 1.25);
    found.damage = Math.round(found.damage * 1.15);
    found.scale = clamp(Number((found.scale + 0.08).toFixed(2)), 0.75, 2.5);
    found.tier = found.evolutionLevel >= 4 ? `OMEGA-${found.evolutionLevel - 3}` : 'APEX';
    this.logTx('mission', `Mutación Abisal: ${found.name} → Gen ${found.evolutionLevel}`);
    this.save();
    return { ok: true, msg: `${found.name} mutado a Gen ${found.evolutionLevel} (${found.hp} HP).`, level: found.evolutionLevel };
  }

  evolveTrack(track: 'jaeger' | 'base' | 'kaiju', freeOverride = false): { ok: boolean; msg: string; tier: number } {
    const curTier =
      track === 'jaeger'
        ? this.data.evolution.jaegerTier
        : track === 'base'
          ? this.data.evolution.baseTier
          : this.data.evolution.kaijuTier;
    const cost = freeOverride || this.data.director.freeSandbox ? 0 : curTier;
    if (this.data.evolution.points < cost) {
      return { ok: false, msg: `Requiere ${cost} ADN de Evolución (tienes ${this.data.evolution.points}).`, tier: curTier };
    }
    this.data.evolution.points -= cost;
    if (track === 'jaeger') {
      this.data.evolution.jaegerTier += 1;
      this.logTx('upgrade', `Evolución Jaeger Global → Era ${this.data.evolution.jaegerTier}`);
    } else if (track === 'base') {
      this.data.evolution.baseTier += 1;
      this.logTx('building', `Evolución Bastión Shatterdome → Era ${this.data.evolution.baseTier}`);
    } else {
      this.data.evolution.kaijuTier += 1;
      this.data.director.kaijuEvolutionLevel = Math.max(this.data.director.kaijuEvolutionLevel, this.data.evolution.kaijuTier - 1);
      this.logTx('mission', `Evolución Amenaza Abisal → Fase ${this.data.evolution.kaijuTier}`);
    }
    this.save();
    return { ok: true, msg: `Rama ${track.toUpperCase()} evolucionada a Era ${curTier + 1}.`, tier: curTier + 1 };
  }

  exportSaveJson(): string {
    return JSON.stringify(this.data, null, 2);
  }

  importSaveJson(rawJson: string): { ok: boolean; msg: string } {
    try {
      const parsed = JSON.parse(rawJson);
      if (!parsed || typeof parsed !== 'object' || (parsed.version !== 1 && parsed.version !== 2)) {
        return { ok: false, msg: 'JSON inválido o versión incompatible.' };
      }
      safeStorage.setItem(STORAGE_KEY, JSON.stringify(parsed));
      this.data = this.load();
      this.save();
      return { ok: true, msg: 'Estado de partida importado y aplicado correctamente.' };
    } catch {
      return { ok: false, msg: 'Error leyendo el JSON de respaldo.' };
    }
  }

  // --- TITAN CORE: Cerebro Autónomo, RBAC, Forja Versionada, Auditoría y Rollback ---

  getTitanCoreState(): TitanCoreState {
    return JSON.parse(JSON.stringify(this.data.titanCore)) as TitanCoreState;
  }

  private pushTitanCoreAudit(
    action: string,
    outcome: 'ok' | 'blocked' | 'pending' | 'reverted' | 'error',
    details: string,
    rollbackId?: string
  ) {
    this.data.titanCore.auditLog.unshift({
      id: `aud-${Date.now()}-${Math.floor(Math.random() * 999)}`,
      ts: Date.now(),
      role: this.data.titanCore.activeRole,
      action,
      outcome,
      details,
      rollbackId
    });
    if (this.data.titanCore.auditLog.length > 80) {
      this.data.titanCore.auditLog = this.data.titanCore.auditLog.slice(0, 80);
    }
  }

  setTitanCoreRole(role: TitanCoreRole): { ok: boolean; msg: string } {
    if (!TITAN_CORE_ROLE_META[role]) return { ok: false, msg: 'Rol TITAN CORE inválido.' };
    this.data.titanCore.activeRole = role;
    this.pushTitanCoreAudit('role_switch', 'ok', `Rol operativo cambiado a ${TITAN_CORE_ROLE_META[role].label} (${TITAN_CORE_ROLE_META[role].badge}).`);
    this.save();
    return { ok: true, msg: `Rol activo: ${TITAN_CORE_ROLE_META[role].label}.` };
  }

  setTitanCoreAutomation(partial: Partial<TitanCoreAutomationConfig>): {
    ok: boolean;
    msg: string;
    config: TitanCoreAutomationConfig;
  } {
    const check = canRolePerform(this.data.titanCore.activeRole, 'automation_config');
    if (!check.allowed) {
      this.pushTitanCoreAudit('automation_config', 'blocked', check.reason || 'Sin permiso');
      this.save();
      return { ok: false, msg: check.reason || 'Sin permiso.', config: { ...this.data.titanCore.automation } };
    }
    this.data.titanCore.automation = {
      ...this.data.titanCore.automation,
      ...partial
    };
    this.pushTitanCoreAudit(
      'automation_config',
      'ok',
      `Automatización ${this.data.titanCore.automation.enabled ? 'ACTIVADA' : 'PAUSADA'} (diagnóstico: ${this.data.titanCore.automation.autoDiagnose ? 'Sí' : 'No'}).`
    );
    this.save();
    return { ok: true, msg: 'Configuración de automatización guardada.', config: { ...this.data.titanCore.automation } };
  }

  recordTitanCoreError(module: string, message: string, severity: 'warn' | 'error' = 'error') {
    const existing = this.data.titanCore.errorLog.find(e => !e.resolved && e.module === module && e.message === message);
    if (existing) return;
    this.data.titanCore.errorLog.unshift({
      id: `err-${Date.now()}-${Math.floor(Math.random() * 999)}`,
      ts: Date.now(),
      module: module.slice(0, 40),
      severity,
      message: message.slice(0, 220),
      resolved: false
    });
    if (this.data.titanCore.errorLog.length > 50) {
      this.data.titanCore.errorLog = this.data.titanCore.errorLog.slice(0, 50);
    }
    this.save();
  }

  resolveTitanCoreError(errorId: string): boolean {
    const found = this.data.titanCore.errorLog.find(e => e.id === errorId);
    if (!found) return false;
    found.resolved = true;
    this.pushTitanCoreAudit('resolve_error', 'ok', `Incidencia resuelta en ${found.module}: ${found.message}`);
    this.save();
    return true;
  }

  logAiInteraction(summary: string, mode: 'local_rules' | 'gemini' | 'error') {
    this.data.titanCore.lastAiSummary = summary.slice(0, 420);
    this.data.titanCore.lastAiMode = mode;
    this.pushTitanCoreAudit('ai_command', mode === 'error' ? 'error' : 'ok', `[${mode}] ${summary.slice(0, 160)}`);
    this.save();
  }

  runTitanCoreDiagnostics(env?: Partial<DiagnosticInput>) {
    const integrityVals = Object.values(this.data.buildingIntegrity || {});
    const avgBuildingIntegrity =
      integrityVals.length > 0 ? integrityVals.reduce((a, b) => a + b, 0) / integrityVals.length : 100;
    const busyBots = new Set(this.data.builderTasks.map(t => t.botId));
    const idleBotsCount = this.getUnlockedBotIds().filter(id => !busyBots.has(id)).length;
    const stats = this.combatStats();
    const scen = getMissionScenario(this.data.unlockedMissions);
    const jaegerPower = stats.maxArmor * 0.45 + stats.attackDamage * 2.2 + stats.pulseDamage * 1.4;
    const recommendedPower = scen.kaijuHp * 0.8 + scen.kaijuDamage * 4;

    const diag = evaluateWorldDiagnostics({
      baseLevel: this.getBaseLevel(),
      storageCap: this.storageCapacity(),
      resources: { ...this.data.resources },
      avgBuildingIntegrity,
      selectedJaegerMaint: stats.maintenance,
      idleBotsCount,
      evolutionPoints: this.data.evolution.points,
      unlockedMission: this.data.unlockedMissions,
      jaegerPower,
      recommendedPower,
      supabaseConfigured: Boolean(env?.supabaseConfigured),
      supabaseAuthenticated: Boolean(env?.supabaseAuthenticated),
      isOnline: env?.isOnline ?? (typeof navigator !== 'undefined' ? navigator.onLine : true),
      geminiConfigured: Boolean(env?.geminiConfigured)
    });

    for (const w of diag.warnings) {
      this.recordTitanCoreError(w.module, w.message, w.severity);
    }
    this.pushTitanCoreAudit(
      'system_diagnostics',
      'ok',
      `Diagnóstico completo: ${diag.warnings.length} alerta(s), ${diag.recommendations.length} recomendación(es).`
    );
    this.save();
    return diag;
  }

  proposeTitanCoreContent(
    kind: TitanCoreCreationKind,
    customPrompt = ''
  ): { ok: boolean; msg: string; item?: TitanCoreCreationItem } {
    const cap = capabilityForCreationKind(kind);
    const check = canRolePerform(this.data.titanCore.activeRole, cap);
    if (!check.allowed) {
      this.pushTitanCoreAudit(`propose_${kind}`, 'blocked', check.reason || 'Sin permisos.');
      this.save();
      return { ok: false, msg: check.reason || 'Permiso denegado.' };
    }
    const seed = this.data.titanCore.creations.length + this.data.xp + Date.now() % 97;
    const item = buildProceduralCreation(
      kind,
      seed,
      this.getBaseLevel(),
      this.data.unlockedMissions,
      this.data.titanCore.activeRole,
      customPrompt
    );
    this.data.titanCore.creations.unshift(item);
    if (this.data.titanCore.creations.length > 40) {
      this.data.titanCore.creations = this.data.titanCore.creations.slice(0, 40);
    }
    this.pushTitanCoreAudit(
      `propose_${kind}`,
      'ok',
      `Propuesta ${item.kind.toUpperCase()} generada: ${item.name} (v${item.version}).`
    );
    this.save();
    return { ok: true, msg: `Propuesta "${item.name}" generada en TITAN CORE.`, item };
  }

  updateTitanCoreCreation(
    id: string,
    patch: {
      name?: string;
      description?: string;
      stats?: Record<string, number>;
      visual3d?: CreationVisual3d;
    }
  ): { ok: boolean; msg: string; item?: TitanCoreCreationItem } {
    const item = this.data.titanCore.creations.find(c => c.id === id);
    if (!item) return { ok: false, msg: 'Creación no encontrada.' };
    const check = canRolePerform(this.data.titanCore.activeRole, capabilityForCreationKind(item.kind));
    if (!check.allowed) {
      this.pushTitanCoreAudit('update_creation', 'blocked', check.reason || 'Sin permiso');
      this.save();
      return { ok: false, msg: check.reason || 'Permiso denegado.' };
    }

    item.previousVersions.unshift({
      version: item.version,
      ts: Date.now(),
      name: item.name,
      description: item.description,
      stats: { ...item.stats },
      cost: { ...item.cost },
      visual3d: { ...item.visual3d }
    });
    if (item.previousVersions.length > 6) item.previousVersions = item.previousVersions.slice(0, 6);

    item.version += 1;
    if (patch.name) item.name = patch.name.trim().slice(0, 32) || item.name;
    if (patch.description) item.description = patch.description.trim().slice(0, 180) || item.description;
    if (patch.stats) item.stats = { ...item.stats, ...patch.stats };
    if (patch.visual3d) item.visual3d = { ...item.visual3d, ...patch.visual3d };
    item.status = 'proposed';

    this.pushTitanCoreAudit('version_creation', 'ok', `${item.name} actualizado a v${item.version}.`);
    this.save();
    return { ok: true, msg: `${item.name} actualizado a versión v${item.version}.`, item };
  }

  createModularJaegerWithCore(input: {
    name: string;
    chassis: JaegerId;
    headStyle: JaegerHeadStyle;
    torsoStyle: JaegerTorsoStyle;
    armStyle: JaegerArmStyle;
    legStyle: JaegerLegStyle;
    primaryColor: string;
    accentColor: string;
    armorBonus?: number;
    powerBonus?: number;
    agilityBonus?: number;
    reactorBonus?: number;
  }): { ok: boolean; msg: string; blueprint?: CustomJaegerBlueprint; item?: TitanCoreCreationItem } {
    const check = canRolePerform(this.data.titanCore.activeRole, 'forge_jaeger');
    if (!check.allowed) {
      this.pushTitanCoreAudit('forge_modular_jaeger', 'blocked', check.reason || 'Permiso denegado.');
      this.save();
      return { ok: false, msg: check.reason || 'Permiso denegado.' };
    }
    const created = this.createCustomJaeger({
      name: input.name,
      chassis: input.chassis,
      primaryColor: input.primaryColor,
      accentColor: input.accentColor,
      headStyle: input.headStyle,
      torsoStyle: input.torsoStyle,
      armStyle: input.armStyle,
      legStyle: input.legStyle,
      armorBonus: input.armorBonus,
      powerBonus: input.powerBonus,
      agilityBonus: input.agilityBonus,
      reactorBonus: input.reactorBonus
    });
    if (!created.ok || !created.blueprint) {
      return { ok: false, msg: created.msg };
    }
    const item: TitanCoreCreationItem = {
      id: `tc-jgr-${Date.now()}`,
      kind: 'jaeger',
      name: created.blueprint.name,
      description: `Jaeger modular 3D (${input.headStyle}/${input.torsoStyle}/${input.armStyle}/${input.legStyle}) equipado en el Hangar.`,
      stats: {
        armorBonus: created.blueprint.armorBonus,
        powerBonus: created.blueprint.powerBonus,
        agilityBonus: created.blueprint.agilityBonus,
        reactorBonus: created.blueprint.reactorBonus
      },
      cost: this.data.director.freeSandbox ? {} : { alloy: 180, components: 20, credits: 140 },
      unlockLevel: this.getBaseLevel(),
      visual3d: {
        chassis: created.blueprint.chassis,
        headStyle: input.headStyle,
        torsoStyle: input.torsoStyle,
        armStyle: input.armStyle,
        legStyle: input.legStyle,
        primaryColor: created.blueprint.primaryColor,
        accentColor: created.blueprint.accentColor,
        scale: 1
      },
      status: 'implemented',
      version: 1,
      previousVersions: [],
      createdByRole: this.data.titanCore.activeRole,
      createdAt: Date.now(),
      requiresConfirmation: false
    };
    this.data.titanCore.creations.unshift(item);
    this.pushTitanCoreAudit('forge_modular_jaeger', 'ok', `Jaeger modular 3D forjado y equipado: ${created.blueprint.name}.`);
    this.save();
    return { ok: true, msg: created.msg, blueprint: created.blueprint, item };
  }

  private captureRollbackPoint(label: string): string {
    const id = `rb-${Date.now()}-${Math.floor(Math.random() * 999)}`;
    const snapshotCopy = JSON.parse(JSON.stringify(this.data)) as TitanesSave;
    // Do not nest deep rollback JSON inside rollback snapshots
    snapshotCopy.titanCore.rollbackPoints = [];
    this.data.titanCore.rollbackPoints.unshift({
      id,
      ts: Date.now(),
      label: label.slice(0, 80),
      role: this.data.titanCore.activeRole,
      saveJson: JSON.stringify(snapshotCopy)
    });
    if (this.data.titanCore.rollbackPoints.length > 8) {
      this.data.titanCore.rollbackPoints = this.data.titanCore.rollbackPoints.slice(0, 8);
    }
    return id;
  }

  private applyCreationToWorld(item: TitanCoreCreationItem): { ok: boolean; msg: string } {
    if (item.kind === 'jaeger') {
      const bp: CustomJaegerBlueprint = {
        id: `cj-${Date.now()}-${Math.floor(Math.random() * 999)}`,
        name: item.name.slice(0, 26).toUpperCase(),
        chassis: item.visual3d.chassis || 'gipsy',
        finish: 'standard',
        primaryColor: item.visual3d.primaryColor || '#266b8c',
        accentColor: item.visual3d.accentColor || '#ff842e',
        headStyle: item.visual3d.headStyle || 'visor',
        torsoStyle: item.visual3d.torsoStyle || 'turbine',
        armStyle: item.visual3d.armStyle || 'balanced',
        legStyle: item.visual3d.legStyle || 'standard',
        armorBonus: Math.round(item.stats.armorBonus || 24),
        powerBonus: Math.round(item.stats.powerBonus || 14),
        agilityBonus: Math.round(item.stats.agilityBonus || 16),
        reactorBonus: Math.round(item.stats.reactorBonus || 20),
        evolutionLevel: item.version
      };
      this.data.customJaegers.unshift(bp);
      this.data.selectedJaeger = bp.chassis;
      this.data.activeCustomJaegerId = bp.id;
      this.logTx('upgrade', `TITAN CORE implementó Jaeger 3D ${bp.name}`);
      return { ok: true, msg: `Jaeger ${bp.name} ensamblado y equipado en el Hangar 3D.` };
    }

    if (item.kind === 'kaiju') {
      const ck: CustomKaijuBlueprint = {
        id: `ck-${Date.now()}-${Math.floor(Math.random() * 999)}`,
        name: item.name.slice(0, 28),
        archetype: item.visual3d.archetype || 'armored',
        tier: (item.stats.hp || 200) >= 320 ? 'OMEGA' : 'IV',
        hp: Math.round(item.stats.hp || 220),
        damage: Math.round(item.stats.damage || 18),
        scale: Number(item.visual3d.scale || 1.2),
        waveCount: Math.round(item.stats.waveCount || 1),
        colorHex: item.visual3d.colorHex || '#3ae2ff',
        armorHex: item.visual3d.armorHex || '#223634',
        dorsalSpines: item.visual3d.dorsalSpines || 5,
        evolutionLevel: item.version
      };
      this.data.customKaijus.unshift(ck);
      this.logTx('mission', `TITAN CORE registró Kaiju ${ck.name}`);
      return { ok: true, msg: `Kaiju ${ck.name} desplegable desde el catálogo abisal.` };
    }

    if (item.kind === 'building' || item.kind === 'zone' || item.kind === 'module') {
      const idx = this.data.dynamicStructures.length;
      const side = idx % 2 === 0 ? -1 : 1;
      const rec: DynamicStructureRecord = {
        id: item.id,
        name: item.name,
        kind: item.kind,
        alloyPerHour: Math.round(item.stats.alloyPerHour || 14),
        energyPerHour: Math.round(item.stats.energyPerHour || 12),
        defenseBonus: Math.round(item.stats.defenseBonus || item.stats.armorBonus || 12),
        storageBonus: Math.round(item.stats.storageBonus || (item.kind === 'module' ? 450 : 200)),
        posX: item.visual3d.posX ?? side * (25 + (idx % 3) * 7),
        posZ: item.visual3d.posZ ?? 8 + (idx % 4) * 6,
        primaryColor: item.visual3d.primaryColor || '#45e8ff',
        accentColor: item.visual3d.accentColor || '#ff9238',
        level: item.version
      };
      const existingIdx = this.data.dynamicStructures.findIndex(s => s.id === rec.id);
      if (existingIdx >= 0) this.data.dynamicStructures[existingIdx] = rec;
      else this.data.dynamicStructures.unshift(rec);
      if (this.data.dynamicStructures.length > 16) this.data.dynamicStructures = this.data.dynamicStructures.slice(0, 16);
      this.logTx('building', `TITAN CORE construyó ${rec.name} en Shatterdome 3D`);
      return { ok: true, msg: `${rec.name} construido y visible en el Shatterdome 3D.` };
    }

    if (item.kind === 'npc' || item.kind === 'bot') {
      const idx = this.data.dynamicCrew.length;
      const rec: DynamicCrewRecord = {
        id: item.id,
        name: item.name,
        kind: item.kind,
        station: item.visual3d.station || 'hangar',
        efficiencyPct: Math.round(item.stats.efficiencyPct || 12),
        repairBonus: Math.round(item.stats.repairBonus || 8),
        primaryColor: item.visual3d.primaryColor || '#52ebff',
        posX: item.visual3d.posX ?? ((idx % 2 === 0 ? 1 : -1) * (11 + (idx % 4) * 3)),
        posZ: item.visual3d.posZ ?? (6 + (idx % 3) * 4)
      };
      this.data.dynamicCrew.unshift(rec);
      if (this.data.dynamicCrew.length > 16) this.data.dynamicCrew = this.data.dynamicCrew.slice(0, 16);
      this.logTx('builder', `TITAN CORE asignó ${rec.name} al sector ${rec.station}`);
      return { ok: true, msg: `${rec.name} desplegado en el Shatterdome 3D (${rec.station}).` };
    }

    if (item.kind === 'mission') {
      const numericId = Math.max(this.data.unlockedMissions, Math.round(item.stats.targetLevel || this.data.unlockedMissions));
      const cm: CustomMissionRecord = {
        id: item.id,
        numericId,
        name: item.name,
        sector: `SECTOR TC-${numericId}`,
        description: item.description,
        archetype: item.visual3d.archetype || 'colossus',
        kaijuName: `Alfa ${item.name.split(' ').slice(1).join(' ') || 'Abisal'}`,
        kaijuHp: Math.round(item.stats.kaijuHp || 220),
        kaijuDamage: Math.round(item.stats.kaijuDamage || 16),
        waveCount: Math.round(item.stats.waveCount || 2),
        rewardAlloy: Math.round(item.stats.rewardAlloy || 300),
        rewardEnergy: Math.round(item.stats.rewardEnergy || 240),
        rewardCredits: Math.round(item.stats.rewardCredits || 260),
        unlockLevel: item.unlockLevel,
        completedCount: 0
      };
      this.data.customMissions.unshift(cm);
      if (this.data.customMissions.length > 16) this.data.customMissions = this.data.customMissions.slice(0, 16);
      this.logTx('mission', `Campaña TITAN CORE añadida: ${cm.name}`);
      return { ok: true, msg: `Campaña ${cm.name} lista para desplegar en combate.` };
    }

    if (item.kind === 'tech') {
      const ct: CustomTechRecord = {
        id: item.id,
        name: item.name,
        description: item.description,
        pulseBonus: Math.round(item.stats.pulseBonus || 12),
        energyRegenBonus: Number(item.stats.energyRegenBonus || 1.2)
      };
      this.data.customTechs.unshift(ct);
      if (this.data.customTechs.length > 16) this.data.customTechs = this.data.customTechs.slice(0, 16);
      this.logTx('research', `Tecnología I+D integrada: ${ct.name}`);
      return { ok: true, msg: `Tecnología ${ct.name} activa en todos los Jaegers.` };
    }

    // contract
    const rewardCredits = Math.round(item.stats.rewardCredits || 260);
    const rewardResearch = Math.round(item.stats.rewardResearch || 8);
    this.transact({}, { credits: rewardCredits, research: rewardResearch });
    this.logTx('contract', `Contrato TITAN CORE completado: +${rewardCredits} CR, +${rewardResearch} Inv.`);
    return { ok: true, msg: `Contrato ${item.name} liquidado (+${rewardCredits} CR).` };
  }

  requestImplementCreation(creationId: string): {
    ok: boolean;
    queuedForConfirmation: boolean;
    msg: string;
    task?: TitanCoreTask;
  } {
    const item = this.data.titanCore.creations.find(c => c.id === creationId);
    if (!item) return { ok: false, queuedForConfirmation: false, msg: 'Creación no encontrada.' };

    const check = canRolePerform(this.data.titanCore.activeRole, capabilityForCreationKind(item.kind));
    if (!check.allowed) {
      this.pushTitanCoreAudit('implement_creation', 'blocked', check.reason || 'Permiso denegado.');
      this.save();
      return { ok: false, queuedForConfirmation: false, msg: check.reason || 'Permiso denegado.' };
    }

    const needsConfirm =
      item.requiresConfirmation || isDestructiveOrEconomicCreation(item.kind, item.cost);

    if (needsConfirm) {
      const existing = this.data.titanCore.pendingConfirmations.find(t => t.payloadId === item.id);
      if (existing) {
        return {
          ok: true,
          queuedForConfirmation: true,
          task: existing,
          msg: `La tarea "${existing.label}" ya espera confirmación humana.`
        };
      }
      const task: TitanCoreTask = {
        id: `tct-${Date.now()}-${Math.floor(Math.random() * 999)}`,
        ts: Date.now(),
        role: this.data.titanCore.activeRole,
        action: `implement_${item.kind}`,
        label: `Implementar ${item.kind.toUpperCase()}: ${item.name}`,
        kind: 'implement_creation',
        payloadId: item.id,
        cost: { ...item.cost },
        requiresConfirmation: true,
        status: 'pending_confirmation',
        retries: 0,
        maxRetries: 2
      };
      this.data.titanCore.pendingConfirmations.unshift(task);
      this.pushTitanCoreAudit('queue_confirmation', 'pending', `En espera de confirmación: ${task.label}`);
      this.save();
      return {
        ok: true,
        queuedForConfirmation: true,
        task,
        msg: `"${item.name}" requiere confirmación humana antes de aplicarse.`
      };
    }

    const rbId = this.captureRollbackPoint(`Antes de ${item.name}`);
    const applied = this.applyCreationToWorld(item);
    item.status = 'implemented';
    this.pushTitanCoreAudit('implement_creation', 'ok', applied.msg, rbId);
    this.save();
    return { ok: applied.ok, queuedForConfirmation: false, msg: applied.msg };
  }

  approveTitanCoreTask(taskId: string): { ok: boolean; msg: string } {
    const role = this.data.titanCore.activeRole;
    const perm = canRolePerform(role, 'approve_economic');
    if (!perm.allowed && role !== 'director' && role !== 'tech_admin') {
      this.pushTitanCoreAudit('approve_task', 'blocked', perm.reason || 'Solo Director o Admin Técnico pueden aprobar.');
      this.save();
      return { ok: false, msg: perm.reason || 'Solo Director Supremo o Admin Técnico pueden aprobar.' };
    }

    const idx = this.data.titanCore.pendingConfirmations.findIndex(t => t.id === taskId);
    if (idx < 0) return { ok: false, msg: 'Solicitud pendiente no encontrada.' };
    const task = this.data.titanCore.pendingConfirmations[idx];

    const cost = this.data.director.freeSandbox ? {} : task.cost;
    for (const k of RESOURCE_KEYS) {
      if (this.data.resources[k] < (cost[k] ?? 0)) {
        task.retries += 1;
        task.lastError = `Recursos insuficientes para ${task.label} (${RESOURCE_LABELS[k]}).`;
        this.recordTitanCoreError('Cola TITAN CORE', task.lastError, 'warn');
        this.pushTitanCoreAudit('approve_task', 'error', task.lastError);
        this.save();
        return { ok: false, msg: task.lastError };
      }
    }

    const rbId = this.captureRollbackPoint(`Aprobación: ${task.label}`);
    if (!this.transact(cost, {})) {
      return { ok: false, msg: 'Error al procesar el coste económico.' };
    }

    let resultMsg = `${task.label} ejecutada.`;
    if (task.kind === 'implement_creation' && task.payloadId) {
      const item = this.data.titanCore.creations.find(c => c.id === task.payloadId);
      if (item) {
        const res = this.applyCreationToWorld(item);
        item.status = 'implemented';
        resultMsg = res.msg;
      }
    } else if (task.kind === 'repair_base') {
      for (const bId of Object.keys(this.data.buildingIntegrity) as BuildingId[]) {
        this.data.buildingIntegrity[bId] = 100;
      }
      resultMsg = 'Integridad estructural de todo el Shatterdome restaurada al 100%.';
    } else if (task.kind === 'evolve_track' && (task.payloadId === 'jaeger' || task.payloadId === 'base' || task.payloadId === 'kaiju')) {
      const evoRes = this.evolveTrack(task.payloadId, true);
      resultMsg = evoRes.msg;
    }

    this.data.titanCore.pendingConfirmations.splice(idx, 1);
    task.status = 'executed';
    this.data.titanCore.taskQueue.unshift(task);
    if (this.data.titanCore.taskQueue.length > 30) this.data.titanCore.taskQueue = this.data.titanCore.taskQueue.slice(0, 30);

    this.pushTitanCoreAudit('approve_task', 'ok', `${resultMsg} (Backup ${rbId})`, rbId);
    this.save();
    return { ok: true, msg: resultMsg };
  }

  rejectTitanCoreTask(taskId: string): { ok: boolean; msg: string } {
    const idx = this.data.titanCore.pendingConfirmations.findIndex(t => t.id === taskId);
    if (idx < 0) return { ok: false, msg: 'Tarea no encontrada.' };
    const [task] = this.data.titanCore.pendingConfirmations.splice(idx, 1);
    task.status = 'rejected';
    this.data.titanCore.taskQueue.unshift(task);
    this.pushTitanCoreAudit('reject_task', 'ok', `Solicitud rechazada por el usuario: ${task.label}`);
    this.save();
    return { ok: true, msg: `Solicitud "${task.label}" rechazada sin modificar el mundo.` };
  }

  queueBaseRepairConfirmation(): { ok: boolean; msg: string; task?: TitanCoreTask } {
    const task: TitanCoreTask = {
      id: `tct-rep-${Date.now()}`,
      ts: Date.now(),
      role: this.data.titanCore.activeRole,
      action: 'repair_base',
      label: 'Reparación general del Shatterdome al 100%',
      kind: 'repair_base',
      cost: { alloy: 110, materials: 90 },
      requiresConfirmation: true,
      status: 'pending_confirmation',
      retries: 0,
      maxRetries: 2
    };
    this.data.titanCore.pendingConfirmations.unshift(task);
    this.pushTitanCoreAudit('queue_repair', 'pending', 'Reparación general propuesta en cola de confirmación.');
    this.save();
    return { ok: true, msg: 'Reparación general enviada a confirmación.', task };
  }

  rollbackTitanCorePoint(rollbackId: string): { ok: boolean; msg: string } {
    const role = this.data.titanCore.activeRole;
    const perm = canRolePerform(role, 'rollback_backup');
    if (!perm.allowed && role !== 'director') {
      this.pushTitanCoreAudit('rollback', 'blocked', perm.reason || 'Solo Admin Técnico o Director Supremo pueden revertir.');
      this.save();
      return { ok: false, msg: perm.reason || 'Permiso insuficiente para revertir estado.' };
    }
    const point = this.data.titanCore.rollbackPoints.find(p => p.id === rollbackId);
    if (!point) return { ok: false, msg: 'Punto de reversión no encontrado.' };

    const keptRollbacks = this.data.titanCore.rollbackPoints.filter(p => p.id !== rollbackId);
    const prevLogs = [...this.data.titanCore.auditLog];
    const res = this.importSaveJson(point.saveJson);
    if (!res.ok) return res;
    this.data.titanCore.rollbackPoints = keptRollbacks;
    this.data.titanCore.auditLog = prevLogs;
    this.pushTitanCoreAudit('rollback', 'reverted', `Estado revertido al punto "${point.label}".`, rollbackId);
    this.save();
    return { ok: true, msg: `Reversión aplicada: ${point.label}.` };
  }

  completeCustomMission(missionId: string): { ok: boolean; msg: string; reward?: { alloy: number; energy: number; credits: number; xp: number } } {
    const m = this.data.customMissions.find(c => c.id === missionId);
    if (!m) return { ok: false, msg: 'Misión TITAN CORE no encontrada.' };
    const reward = {
      alloy: m.rewardAlloy,
      energy: m.rewardEnergy,
      credits: m.rewardCredits,
      xp: 120 + m.unlockLevel * 25
    };
    this.transact({}, { alloy: reward.alloy, energy: reward.energy, credits: reward.credits, research: 6 });
    m.completedCount += 1;
    this.data.xp += reward.xp;
    this.data.totalKaijusDefeated += m.waveCount;
    this.data.evolution.points += 2;
    this.pushTitanCoreAudit('complete_custom_mission', 'ok', `Campaña autónoma ${m.name} completada (+${reward.credits} CR, +2 ADN).`);
    this.save();
    return { ok: true, msg: `Campaña ${m.name} completada!`, reward };
  }

  runTitanCoreCycle(env?: Partial<DiagnosticInput>): { ran: boolean; summary: string } {
    const auto = this.data.titanCore.automation;
    if (!auto.enabled) return { ran: false, summary: 'Automatización TITAN CORE en pausa.' };
    auto.cycleCount += 1;
    auto.lastCycleAt = Date.now();
    let diagCount = 0;
    if (auto.autoDiagnose) {
      const diag = this.runTitanCoreDiagnostics(env);
      diagCount = diag.warnings.length;
    }
    let proposedNote = '';
    if (auto.autoProposeCampaigns && this.data.titanCore.creations.filter(c => c.kind === 'mission' && c.status === 'proposed').length < 2) {
      const item = buildProceduralCreation(
        'mission',
        auto.cycleCount + this.data.unlockedMissions,
        this.getBaseLevel(),
        this.data.unlockedMissions,
        'commander'
      );
      this.data.titanCore.creations.unshift(item);
      if (this.data.titanCore.creations.length > 40) this.data.titanCore.creations = this.data.titanCore.creations.slice(0, 40);
      proposedNote = ` Nueva campaña propuesta: ${item.name}.`;
    }
    const summary = `Ciclo autónomo #${auto.cycleCount} completado (${diagCount} alertas).${proposedNote} Sin cambios económicos silenciosos.`;
    this.data.titanCore.lastAiSummary = summary;
    this.pushTitanCoreAudit('autonomous_cycle', 'ok', summary);
    this.save();
    return { ran: true, summary };
  }

  // --- Transformers: Earth Wars 3D Base Builder ---

  getEarthWarsBase(): CloudBaseItem[] {
    return (this.data.earthWarsBase || []).map((it) => ({ ...it }));
  }

  setEarthWarsBase(items: CloudBaseItem[]) {
    const seen = new Set<string>();
    const cleaned: CloudBaseItem[] = [];
    for (const rawItem of items) {
      const kind = String(rawItem.kind || '') as EarthWarsStructureKind;
      if (!EARTH_WARS_CATALOG_MAP[kind]) continue;
      const gx = Math.floor(rawItem.gx);
      const gz = Math.floor(rawItem.gz);
      if (!isValidBuildCell(gx, gz)) continue;
      const key = `${gx},${gz}`;
      if (seen.has(key)) continue;
      seen.add(key);
      cleaned.push({
        id: String(rawItem.id || `ew-${Date.now()}-${gx}-${gz}`).slice(0, 48),
        kind,
        gx,
        gz,
        level: clamp(Math.floor(rawItem.level || 1), 1, 20),
        rotSteps: clamp(Math.floor(rawItem.rotSteps || 0) % 4, 0, 3)
      });
      if (cleaned.length >= EARTH_WARS_MAX_ITEMS) break;
    }
    this.data.earthWarsBase = cleaned;
    this.save();
  }

  getEarthWarsBonuses() {
    return computeEarthWarsBonuses(this.data.earthWarsBase || []);
  }

  placeEarthWarsStructure(
    kind: EarthWarsStructureKind,
    gx: number,
    gz: number,
    rotSteps = 0,
    free = false
  ): { ok: boolean; msg: string; item?: CloudBaseItem } {
    const entry = EARTH_WARS_CATALOG_MAP[kind];
    if (!entry) return { ok: false, msg: 'Estructura inválida.' };
    if (!isValidBuildCell(gx, gz)) return { ok: false, msg: 'Casilla bloqueada o fuera del perímetro.' };
    const list = this.data.earthWarsBase || [];
    if (list.length >= EARTH_WARS_MAX_ITEMS) {
      return { ok: false, msg: `Límite máximo alcanzado (${EARTH_WARS_MAX_ITEMS} estructuras).` };
    }
    if (list.some((it) => it.gx === gx && it.gz === gz)) {
      return { ok: false, msg: 'Esa casilla ya está ocupada.' };
    }
    const cost = getEarthWarsCost(kind, 1);
    if (!free && !this.data.director?.freeSandbox) {
      if (!this.spendResources({ alloy: cost.alloy, energy: cost.energy })) {
        return { ok: false, msg: `Requiere ${cost.alloy} AL y ${cost.energy} EN.` };
      }
    }
    const item: CloudBaseItem = {
      id: `ew-${Date.now().toString(36)}-${Math.floor(Math.random() * 999)}`,
      kind,
      gx,
      gz,
      level: 1,
      rotSteps: ((rotSteps % 4) + 4) % 4
    };
    this.data.earthWarsBase = [...list, item];
    this.data.xp += 35;
    this.logTx('building', `${entry.name} construida en [${gx},${gz}]`);
    this.save();
    return { ok: true, msg: `${entry.name} desplegada.`, item };
  }

  placeRecommendedEarthWarsStructure(kind: EarthWarsStructureKind, preferredSide: 'west' | 'east' | 'front' = 'front') {
    const slot = findFreeBuildSlot(this.data.earthWarsBase || [], preferredSide);
    if (!slot) return { ok: false, msg: 'No quedan casillas libres en la base.' };
    return this.placeEarthWarsStructure(kind, slot[0], slot[1], 0, false);
  }

  upgradeEarthWarsStructure(id: string): { ok: boolean; msg: string; item?: CloudBaseItem } {
    const list = this.data.earthWarsBase || [];
    const target = list.find((it) => it.id === id);
    if (!target) return { ok: false, msg: 'Estructura no encontrada.' };
    const entry = EARTH_WARS_CATALOG_MAP[target.kind as EarthWarsStructureKind];
    if (!entry) return { ok: false, msg: 'Catálogo inválido.' };
    if (target.level >= entry.maxLevel) return { ok: false, msg: `${entry.name} ya está en Nivel Máx.` };
    const cost = getEarthWarsCost(target.kind as EarthWarsStructureKind, target.level + 1);
    if (!this.data.director?.freeSandbox) {
      if (!this.spendResources({ alloy: cost.alloy, energy: cost.energy })) {
        return { ok: false, msg: `Requiere ${cost.alloy} AL y ${cost.energy} EN.` };
      }
    }
    target.level += 1;
    this.data.xp += 25 * target.level;
    this.logTx('building', `${entry.name} mejorada a Nv.${target.level}`);
    this.save();
    return { ok: true, msg: `${entry.name} mejorada a Nv.${target.level}.`, item: { ...target } };
  }

  rotateEarthWarsStructure(id: string): { ok: boolean; msg: string } {
    const target = (this.data.earthWarsBase || []).find((it) => it.id === id);
    if (!target) return { ok: false, msg: 'Estructura no encontrada.' };
    target.rotSteps = (target.rotSteps + 1) % 4;
    this.save();
    return { ok: true, msg: `Rotada a ${target.rotSteps * 90}°.` };
  }

  moveEarthWarsStructure(id: string, gx: number, gz: number): { ok: boolean; msg: string } {
    if (!isValidBuildCell(gx, gz)) return { ok: false, msg: 'Casilla no válida.' };
    const list = this.data.earthWarsBase || [];
    const target = list.find((it) => it.id === id);
    if (!target) return { ok: false, msg: 'Estructura no encontrada.' };
    if (list.some((it) => it.id !== id && it.gx === gx && it.gz === gz)) {
      return { ok: false, msg: 'Casilla ocupada por otra estructura.' };
    }
    target.gx = gx;
    target.gz = gz;
    this.save();
    return { ok: true, msg: `Estructura reubicada a [${gx},${gz}].` };
  }

  demolishEarthWarsStructure(id: string): { ok: boolean; msg: string; refundAlloy: number; refundEnergy: number } {
    const list = this.data.earthWarsBase || [];
    const target = list.find((it) => it.id === id);
    if (!target) return { ok: false, msg: 'Estructura no encontrada.', refundAlloy: 0, refundEnergy: 0 };
    const entry = EARTH_WARS_CATALOG_MAP[target.kind as EarthWarsStructureKind];
    const baseCost = entry ? getEarthWarsCost(target.kind as EarthWarsStructureKind, target.level) : { alloy: 60, energy: 30 };
    const refundAlloy = Math.round(baseCost.alloy * 0.6);
    const refundEnergy = Math.round(baseCost.energy * 0.6);
    this.data.earthWarsBase = list.filter((it) => it.id !== id);
    this.addResources({ alloy: refundAlloy, energy: refundEnergy });
    this.logTx('building', `Demolida ${entry?.name || target.kind} (+${refundAlloy} AL / +${refundEnergy} EN)`);
    this.save();
    return { ok: true, msg: `Demolida (+${refundAlloy} AL, +${refundEnergy} EN).`, refundAlloy, refundEnergy };
  }

  private todayKey(now = new Date()): string {
    return now.toISOString().slice(0, 10);
  }

  private yesterdayKey(now = new Date()): string {
    const d = new Date(now.getTime() - 86_400_000);
    return d.toISOString().slice(0, 10);
  }

  getDailyRewardStatus(now = new Date()) {
    const today = this.todayKey(now);
    const yesterday = this.yesterdayKey(now);
    const alreadyClaimed = this.data.lastDailyClaimDay === today;
    const isConsecutive = this.data.lastDailyClaimDay === yesterday;
    const currentStreak = alreadyClaimed ? this.data.dailyStreak : isConsecutive ? this.data.dailyStreak : 0;
    const nextDayNumber = alreadyClaimed
      ? Math.max(1, ((this.data.dailyStreak - 1) % DAILY_REWARD_TRACK.length) + 1)
      : (currentStreak % DAILY_REWARD_TRACK.length) + 1;
    return {
      canClaim: !alreadyClaimed,
      alreadyClaimed,
      streak: currentStreak,
      nextDayNumber,
      tier: DAILY_REWARD_TRACK[nextDayNumber - 1],
      track: DAILY_REWARD_TRACK
    };
  }

  claimDailyReward(now = new Date()): { ok: boolean; msg: string; day: number; streak: number } {
    const today = this.todayKey(now);
    if (this.data.lastDailyClaimDay === today) {
      return { ok: false, msg: 'Ya reclamaste el suministro diario de hoy.', day: 0, streak: this.data.dailyStreak };
    }
    const yesterday = this.yesterdayKey(now);
    const nextStreak = this.data.lastDailyClaimDay === yesterday ? this.data.dailyStreak + 1 : 1;
    const dayIndex = ((nextStreak - 1) % DAILY_REWARD_TRACK.length);
    const tier = DAILY_REWARD_TRACK[dayIndex];
    this.data.dailyStreak = nextStreak;
    this.data.lastDailyClaimDay = today;
    this.addResources(tier.resources);
    if (tier.item && tier.itemCount) {
      this.data.inventory[tier.item] = (this.data.inventory[tier.item] || 0) + tier.itemCount;
    }
    this.data.xp += 60 + dayIndex * 20;
    this.logTx('contract', `Suministro diario ${tier.label} (Racha ${nextStreak})`);
    this.save();
    return {
      ok: true,
      msg: `¡${tier.label} reclamado! Racha: ${nextStreak} día${nextStreak === 1 ? '' : 's'}.`,
      day: tier.day,
      streak: nextStreak
    };
  }

  recordParry() {
    this.data.totalParries = (this.data.totalParries || 0) + 1;
    this.data.xp += 12;
    this.save();
  }

  recordOverdrive() {
    this.data.totalOverdrives = (this.data.totalOverdrives || 0) + 1;
    this.data.xp += 15;
    this.save();
  }

  recordWaveSurvival(wave: number, kills: number, maxCombo: number) {
    if (wave > (this.data.bestWave || 0)) this.data.bestWave = wave;
    if (kills > 0) this.data.totalKaijusDefeated += kills;
    if (maxCombo > this.data.bestCombo) this.data.bestCombo = maxCombo;
    this.save();
  }

  getAchievements(): AchievementStatus[] {
    const d = this.data;
    const ewCount = (d.earthWarsBase || []).length;
    const completedCount = d.completedMissions.length;
    const techsCount = d.researchedTechs.length;
    const baseLvl = this.getBaseLevel();
    const defs: Array<Omit<AchievementStatus, 'unlocked' | 'claimed'>> = [
      {
        id: 'ach_first_blood',
        title: 'Primera Baja',
        category: 'combat',
        desc: 'Derrota a tu primer Kaiju en la costa.',
        progress: Math.min(1, d.totalKaijusDefeated),
        target: 1,
        reward: { alloy: 120, credits: 100 },
        xpReward: 100
      },
      {
        id: 'ach_hunter_10',
        title: 'Cazador del Pacífico',
        category: 'combat',
        desc: 'Neutraliza 10 Kaijus en total.',
        progress: Math.min(10, d.totalKaijusDefeated),
        target: 10,
        reward: { alloy: 280, energy: 180, credits: 220 },
        xpReward: 240
      },
      {
        id: 'ach_combo_8',
        title: 'Ritmo de Combate (8x)',
        category: 'combat',
        desc: 'Alcanza un combo mínimo de 8x en batalla.',
        progress: Math.min(8, d.bestCombo),
        target: 8,
        reward: { credits: 250, energy: 200 },
        xpReward: 200
      },
      {
        id: 'ach_parry_3',
        title: 'Escudo Implacable',
        category: 'combat',
        desc: 'Ejecuta 3 Bloqueos Perfectos (Parry).',
        progress: Math.min(3, d.totalParries || 0),
        target: 3,
        reward: { alloy: 220, components: 20, credits: 180 },
        xpReward: 180
      },
      {
        id: 'ach_overdrive_3',
        title: 'Furia del Reactor',
        category: 'combat',
        desc: 'Activa el modo Overdrive [V] 3 veces.',
        progress: Math.min(3, d.totalOverdrives || 0),
        target: 3,
        reward: { energy: 280, credits: 220 },
        xpReward: 200
      },
      {
        id: 'ach_wave_3',
        title: 'Muro de Hierro',
        category: 'combat',
        desc: 'Sobrevive hasta la Oleada 3 en Oleada Infinita.',
        progress: Math.min(3, d.bestWave || 0),
        target: 3,
        reward: { alloy: 320, credits: 280, research: 8 },
        xpReward: 260
      },
      {
        id: 'ach_wave_6',
        title: 'Leyenda del Abismo',
        category: 'combat',
        desc: 'Alcanza la Oleada 6 en Oleada Infinita.',
        progress: Math.min(6, d.bestWave || 0),
        target: 6,
        reward: { alloy: 600, energy: 420, credits: 520, research: 15 },
        xpReward: 480
      },
      {
        id: 'ach_campaign_5',
        title: 'Guardián de Costa',
        category: 'campaign',
        desc: 'Completa 5 niveles de la Campaña.',
        progress: Math.min(5, completedCount),
        target: 5,
        reward: { alloy: 380, credits: 340, research: 10 },
        xpReward: 320
      },
      {
        id: 'ach_ew_builder',
        title: 'Arquitecto Earth Wars',
        category: 'base',
        desc: 'Despliega 8 estructuras en tu Constructor 3D.',
        progress: Math.min(8, ewCount),
        target: 8,
        reward: { alloy: 320, materials: 220, credits: 260 },
        xpReward: 280
      },
      {
        id: 'ach_base_lvl4',
        title: 'Fortaleza Shatterdome',
        category: 'base',
        desc: 'Eleva tu nivel de base a Nivel 4.',
        progress: Math.min(4, baseLvl),
        target: 4,
        reward: { alloy: 420, energy: 300, credits: 350 },
        xpReward: 360
      },
      {
        id: 'ach_tech_2',
        title: 'Mente Drift',
        category: 'base',
        desc: 'Investiga 2 tecnologías en I+D.',
        progress: Math.min(2, techsCount),
        target: 2,
        reward: { research: 12, energy: 220, credits: 240 },
        xpReward: 220
      },
      {
        id: 'ach_alliance',
        title: 'Pacto Pan-Pacífico',
        category: 'social',
        desc: 'Funda o únete a una Alianza PPDC.',
        progress: d.alliance?.name ? 1 : 0,
        target: 1,
        reward: { alloy: 200, credits: 300, research: 6 },
        xpReward: 200
      }
    ];
    const claimedSet = new Set(d.claimedAchievements || []);
    return defs.map((def) => ({
      ...def,
      unlocked: def.progress >= def.target,
      claimed: claimedSet.has(def.id)
    }));
  }

  claimAchievement(id: string): { ok: boolean; msg: string } {
    const ach = this.getAchievements().find((a) => a.id === id);
    if (!ach) return { ok: false, msg: 'Medalla no encontrada.' };
    if (ach.claimed) return { ok: false, msg: 'Medalla ya reclamada.' };
    if (!ach.unlocked) return { ok: false, msg: `Progreso: ${ach.progress}/${ach.target}.` };
    this.data.claimedAchievements = [...(this.data.claimedAchievements || []), id];
    this.addResources(ach.reward);
    this.data.xp += ach.xpReward;
    this.logTx('contract', `Medalla desbloqueada: ${ach.title} (+${ach.xpReward} XP)`);
    this.save();
    return { ok: true, msg: `¡Medalla «${ach.title}» reclamada! (+${ach.xpReward} XP)` };
  }

  reset() {
    this.data = cloneStart();
    this.save();
  }
}

export const JAEGERS: Record<
  JaegerId,
  {
    code: string;
    name: string;
    label: string;
    role: string;
    description: string;
    armor: number;
    power: number;
    agility: number;
    resistance: number;
    mobility: number;
    energyStat: number;
    stability: number;
    specialName: string;
    specialDesc: string;
  }
> = {
  gipsy: {
    code: 'MK-03',
    name: 'GIPSY-CLASS',
    label: 'GIPSY-CLASS · MARK-III',
    role: 'Jaeger equilibrado · Turbina nuclear central',
    description: 'Chasis versátil de combate costero con núcleo de arco central, pistones hidráulicos reforzados y hojas térmicas de respuesta rápida.',
    armor: 76,
    power: 72,
    agility: 66,
    resistance: 76,
    mobility: 66,
    energyStat: 74,
    stability: 80,
    specialName: 'Pulso de Turbina Nuclear',
    specialDesc: 'Onda expansiva 360° que interrumpe ataques Kaiju telegrafiados.'
  },
  striker: {
    code: 'MK-05',
    name: 'STRIKER-CLASS',
    label: 'STRIKER-CLASS · MARK-V',
    role: 'Interceptor de alta velocidad · Hojas Sting',
    description: 'Diseño aerodinámico Mark-V con aletas dorsales estabilizadoras, cuchillas retráctiles de titanio y respuesta cinética superior.',
    armor: 68,
    power: 88,
    agility: 94,
    resistance: 68,
    mobility: 94,
    energyStat: 86,
    stability: 74,
    specialName: 'Descarga Sting Térmica',
    specialDesc: 'Combina desplazamiento veloz con ráfaga crítica de corto alcance.'
  },
  sentinel: {
    code: 'MK-04',
    name: 'CENTINELA-IV',
    label: 'CENTINELA-IV · MARK-IV',
    role: 'Bastión costero · Cañón de riel y escudo de arco',
    description: 'Unidad táctica de defensa costera equipada con buckler proyector de arco, cañón de riel en antebrazo derecho y radar dorsal de largo alcance.',
    armor: 86,
    power: 84,
    agility: 62,
    resistance: 86,
    mobility: 62,
    energyStat: 84,
    stability: 90,
    specialName: 'Descarga Bastión Costero',
    specialDesc: 'Combina sobrecarga magnética de escudo con pulso de contención frontal.'
  },
  cherno: {
    code: 'MK-01',
    name: 'CHERNO-CLASS',
    label: 'CHERNO-CLASS · MARK-I',
    role: 'Asalto pesado · Torre nuclear blindada',
    description: 'Fortaleza ambulante de primera generación con torre de mando blindada, pistones Tesla en antebrazos y máxima estabilidad frente a colosos.',
    armor: 98,
    power: 82,
    agility: 48,
    resistance: 98,
    mobility: 48,
    energyStat: 78,
    stability: 96,
    specialName: 'Puño Sísmico Tesla',
    specialDesc: 'Absorbe impactos masivos con escudo reforzado y contraataca con alto aturdimiento.'
  }
};

export const MISSION_LIST = [
  { id: 1, name: 'DEFENSA DE LA COSTA', sector: 'SECTOR 07', description: 'Intercepta a Bruma Abismal antes de que alcance el muro costero.' },
  { id: 2, name: 'ALERTA EN EL PUERTO', sector: 'SECTOR 08', description: 'Mantarraya Trueno amenaza las grúas portuarias y buques de carga.' },
  { id: 3, name: 'BRECHA DE CONTENCIÓN', sector: 'SECTOR 09', description: 'Contén a Rompeolas frente a la escollera norte del Shatterdome.' },
  { id: 4, name: 'CIUDAD EN PELIGRO', sector: 'SECTOR 10', description: 'Vigía de Basalto avanza hacia la avenida costera.' },
  { id: 5, name: 'OPERACIÓN DE RESCATE', sector: 'SECTOR 11', description: 'Protege el corredor de evacuación frente a Coral Rey.' },
  { id: 6, name: 'RUTA DE SUMINISTROS', sector: 'SECTOR 12', description: 'Incursión doble en el canal marítimo.' },
  { id: 7, name: 'ALERTA DE FRONTERA', sector: 'SECTOR 13', description: 'Taladro de Fosa emerge junto a las plataformas de defensa.' },
  { id: 8, name: 'RECUPERACIÓN DE DATOS', sector: 'SECTOR 14', description: 'Neutraliza a Serpiente Térmica y recupera núcleos de inteligencia.' },
  { id: 9, name: 'DEFENSA DEL SHATTERDOME', sector: 'SECTOR 15', description: 'Oleada coordinada contra la rampa de despliegue.' },
  { id: 10, name: 'EVACUACIÓN COSTERA', sector: 'SECTOR 16', description: 'Protege la evacuación masiva frente a Tortuga Muralla.' },
  { id: 11, name: 'PATRULLA DE LA BRECHA', sector: 'SECTOR 17', description: 'Asalto múltiple junto a la grieta abisal.' },
  { id: 12, name: 'ÚLTIMA LÍNEA', sector: 'SECTOR 18', description: 'Enfrenta al Alfa Anguila Cristal en la batalla decisiva.' }
] as const;

export const MISSION_SCENARIOS: Record<number, MissionScenario> = {
  1: { id: 1, kaijuName: 'Bruma Abismal', archetype: 'armored', tier: 'I', waveCount: 1, kaijuHp: 110, kaijuDamage: 10, civilians: 14, isBoss: false },
  2: { id: 2, kaijuName: 'Mantarraya Trueno', archetype: 'serpent', tier: 'I', waveCount: 2, kaijuHp: 95, kaijuDamage: 11, civilians: 18, isBoss: false },
  3: { id: 3, kaijuName: 'Rompeolas', archetype: 'armored', tier: 'II', waveCount: 2, kaijuHp: 135, kaijuDamage: 13, civilians: 22, isBoss: false },
  4: { id: 4, kaijuName: 'Vigía de Basalto', archetype: 'armored', tier: 'II', waveCount: 2, kaijuHp: 155, kaijuDamage: 14, civilians: 26, isBoss: false },
  5: { id: 5, kaijuName: 'Coral Rey', archetype: 'colossus', tier: 'III', waveCount: 2, kaijuHp: 190, kaijuDamage: 16, civilians: 34, isBoss: true },
  6: { id: 6, kaijuName: 'Polilla de Niebla', archetype: 'serpent', tier: 'II', waveCount: 3, kaijuHp: 125, kaijuDamage: 13, civilians: 28, isBoss: false },
  7: { id: 7, kaijuName: 'Taladro de Fosa', archetype: 'colossus', tier: 'III', waveCount: 2, kaijuHp: 175, kaijuDamage: 16, civilians: 30, isBoss: false },
  8: { id: 8, kaijuName: 'Serpiente Térmica', archetype: 'serpent', tier: 'III', waveCount: 2, kaijuHp: 185, kaijuDamage: 17, civilians: 32, isBoss: false },
  9: { id: 9, kaijuName: 'Escuadrón Rompeolas', archetype: 'armored', tier: 'III', waveCount: 3, kaijuHp: 165, kaijuDamage: 16, civilians: 40, isBoss: false },
  10: { id: 10, kaijuName: 'Tortuga Muralla', archetype: 'armored', tier: 'III', waveCount: 3, kaijuHp: 195, kaijuDamage: 17, civilians: 48, isBoss: false },
  11: { id: 11, kaijuName: 'Vanguardia Abisal', archetype: 'colossus', tier: 'III', waveCount: 3, kaijuHp: 210, kaijuDamage: 18, civilians: 42, isBoss: false },
  12: { id: 12, kaijuName: 'Anguila Cristal (Alfa)', archetype: 'colossus', tier: 'IV', waveCount: 3, kaijuHp: 260, kaijuDamage: 21, civilians: 65, isBoss: true }
};

export interface MissionReward {
  alloy: number;
  energy: number;
  research: number;
  credits: number;
  xp: number;
}
const CAMPAIGN_MILESTONES: Record<number, string[]> = {
  2: ['Jaeger Striker disponible en hangar'],
  3: ['Jaeger Centinela-IV disponible en hangar'],
  4: ['Jaeger Cherno disponible en hangar'],
  12: ['Campaña base completada · Sector Abisal Infinito (13→∞) desbloqueado']
};

const ENDLESS_OP_NAMES = [
  'BRECHA ABISAL',
  'MAREA CARMESÍ',
  'TRINCHERA PROFUNDA',
  'IMPACTO EN LA FOSA',
  'PROTOCOLO APEX',
  'CONTENCIÓN DEL PACÍFICO'
];

const ENDLESS_KAIJU_NAMES = [
  'Leviatán Abisal',
  'Hidra de Cobalto',
  'Coloso Tectónico',
  'Quimera de la Fosa',
  'Kraken de Obsidiana',
  'Depredador Alfa'
];

export function getMissionDefinition(id: number): { id: number; name: string; sector: string; description: string } {
  const safeId = Math.max(1, Math.floor(id));
  if (safeId <= 12) return MISSION_LIST[safeId - 1];
  const idx = safeId - 13;
  const isApex = safeId % 5 === 0;
  const scen = getMissionScenario(safeId);
  return {
    id: safeId,
    sector: `SECTOR ${6 + safeId}`,
    name: isApex ? `APEX ABISAL · NV.${safeId}` : `${ENDLESS_OP_NAMES[idx % ENDLESS_OP_NAMES.length]} · NV.${safeId}`,
    description: isApex
      ? `Amenaza Jefe ${scen.kaijuName} emerge de la grieta profunda.`
      : `Incursión abisal nivel ${safeId} en el corredor marítimo.`
  };
}

export function getMissionScenario(id: number): MissionScenario {
  const safeId = Math.max(1, Math.floor(id));
  if (safeId <= 12) return MISSION_SCENARIOS[safeId];
  const idx = safeId - 13;
  const archetypes: KaijuArchetype[] = ['armored', 'serpent', 'colossus'];
  const archetype = safeId % 5 === 0 ? 'colossus' : archetypes[idx % archetypes.length];
  const isBoss = safeId % 5 === 0;
  const waveCount = isBoss ? 3 : 2 + ((idx + 1) % 2);
  const tierIndex = Math.floor((safeId - 1) / 5);
  const tier =
    tierIndex <= 2 ? 'IV' : tierIndex === 3 ? 'V' : tierIndex === 4 ? 'VI' : `OMEGA-${tierIndex - 4}`;
  const kaijuName = `${ENDLESS_KAIJU_NAMES[idx % ENDLESS_KAIJU_NAMES.length]} Nv.${safeId}`;
  return {
    id: safeId,
    kaijuName,
    archetype,
    tier,
    waveCount,
    kaijuHp: Math.round(235 + (safeId - 12) * 34 + (isBoss ? 85 : 0)),
    kaijuDamage: Math.round(20 + (safeId - 12) * 2.1 + (isBoss ? 5 : 0)),
    civilians: 46 + (idx % 6) * 8,
    isBoss
  };
}

export function getMissionReward(id: number): MissionReward {
  if (!Number.isInteger(id) || id < 1) return { alloy: 0, energy: 0, research: 0, credits: 0, xp: 0 };
  const bossBonus = id > 12 && id % 5 === 0 ? 1.35 : 1;
  return {
    alloy: Math.round((240 + id * 60) * bossBonus),
    energy: Math.round((180 + id * 40) * bossBonus),
    research: Math.round((4 + id * 2) * bossBonus),
    credits: Math.round((180 + id * 45) * bossBonus),
    xp: Math.round((100 + id * 25) * bossBonus)
  };
}

export function getMissionMilestones(id: number): string[] {
  if (CAMPAIGN_MILESTONES[id]) return [...CAMPAIGN_MILESTONES[id]];
  if (id > 12 && id % 5 === 0) return [`Jefe Apex Nivel ${id} · Botín +35%`];
  return [];
}

export function getCampaignUnlocks(completed: number[]): string[] {
  return Object.entries(CAMPAIGN_MILESTONES)
    .filter(([mission]) => completed.includes(Number(mission)))
    .flatMap(([, items]) => items);
}

export function getUnlockedJaegers(completed: number[]): JaegerId[] {
  const count = consecutiveMissionCount(completed);
  return (['gipsy', 'striker', 'sentinel', 'cherno'] as JaegerId[]).filter(
    id => count >= { gipsy: 0, striker: 2, sentinel: 3, cherno: 4 }[id]
  );
}

export function getCampaignRank(xp: number): string {
  if (xp >= 18000) return 'CENTINELA OMEGA';
  if (xp >= 8000) return 'COMANDANTE SUPREMO';
  if (xp >= 3000) return 'MARSHAL';
  if (xp >= 1600) return 'VETERANO';
  if (xp >= 800) return 'PILOTO ELITE';
  if (xp >= 300) return 'PILOTO';
  return 'CADETE';
}
