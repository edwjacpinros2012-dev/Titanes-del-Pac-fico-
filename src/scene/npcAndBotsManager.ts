import * as THREE from 'three';
import type { BuildingId } from './shatterdomeWorld';
import type { BuildingObstacleBox } from './baseFacilities';
import type { MaterialLibrary } from './materials';

export type NpcProfession =
  | 'Ingeniero mecánico'
  | 'Técnico de mantenimiento'
  | 'Operador de comunicaciones'
  | 'Personal médico'
  | 'Investigador'
  | 'Piloto'
  | 'Supervisor'
  | 'Personal logístico'
  | 'Intendente de Tienda';

export type AssignmentFacility = 'patrol' | 'workshop' | 'research' | 'hangar' | 'comms' | 'medical';

export interface BaseNpcDefinition {
  id: string;
  name: string;
  profession: NpcProfession;
  color: number;
  defaultStation: AssignmentFacility;
  home: [number, number, number];
  waypoints: [number, number, number][];
  dialogue: string;
  bonusLabel: string;
}

export interface BuilderBotDefinition {
  id: 'atlas' | 'hephaestus' | 'goliath';
  name: string;
  specialty: string;
  color: number;
  home: [number, number, number];
}

export const BASE_NPC_DEFINITIONS: BaseNpcDefinition[] = [
  {
    id: 'mara',
    name: 'Mara Vélez',
    profession: 'Ingeniero mecánico',
    color: 0xe6842e,
    defaultStation: 'workshop',
    home: [18, 0, 8],
    waypoints: [
      [18, 0, 8],
      [14, 0, 14],
      [19, 0, 3]
    ],
    dialogue: 'Ajustando turbinas de aleación. Un taller calibrado duplica nuestra reserva.',
    bonusLabel: '+18% producción de aleación y componentes'
  },
  {
    id: 'dante',
    name: 'Dante León',
    profession: 'Técnico de mantenimiento',
    color: 0xd9a632,
    defaultStation: 'hangar',
    home: [-7, 0, 18],
    waypoints: [
      [-7, 0, 18],
      [7, 0, 18],
      [-6, 0, 12]
    ],
    dialogue: 'Revisando sellos hidráulicos del Jaeger en la plataforma central.',
    bonusLabel: '+15% velocidad de mantenimiento e integridad de hangar'
  },
  {
    id: 'ivo',
    name: 'Ivo Soria',
    profession: 'Operador de comunicaciones',
    color: 0x3bc8eb,
    defaultStation: 'comms',
    home: [36, 0, 15],
    waypoints: [
      [36, 0, 15],
      [12, 0, 19],
      [33, 0, 20]
    ],
    dialogue: 'Antenas alineadas con el sector 07. Las señales de la brecha llegan nítidas.',
    bonusLabel: '+20% créditos de contratos y enlace PPDC'
  },
  {
    id: 'yara',
    name: 'Dra. Yara Solís',
    profession: 'Personal médico',
    color: 0x3ed992,
    defaultStation: 'medical',
    home: [-18, 0, -4],
    waypoints: [
      [-18, 0, -4],
      [-13, 0, 2],
      [-19, 0, 3]
    ],
    dialogue: 'Triaje y cápsulas de evacuación listas para recibir personal y pilotos.',
    bonusLabel: '+15% rescate civil y recuperación de pilotos'
  },
  {
    id: 'lina',
    name: 'Dra. Lina Arce',
    profession: 'Investigador',
    color: 0x9b72f2,
    defaultStation: 'research',
    home: [-18, 0, 8],
    waypoints: [
      [-18, 0, 8],
      [-14, 0, 12],
      [-19, 0, 4]
    ],
    dialogue: 'Cada muestra Kaiju nos acerca a nuevas tecnologías defensivas.',
    bonusLabel: '+22% generación de datos de investigación'
  },
  {
    id: 'mateo',
    name: 'Mateo Ríos',
    profession: 'Piloto',
    color: 0x3f95eb,
    defaultStation: 'patrol',
    home: [-10, 0, 13],
    waypoints: [
      [-10, 0, 13],
      [-34, 0, 17],
      [-5, 0, 8]
    ],
    dialogue: 'Sincronía neuronal estable. Cuando el Shatterdome suena, nosotros respondemos.',
    bonusLabel: '+8% estabilidad Drift y agilidad en combate'
  },
  {
    id: 'torres',
    name: 'Lina Torres',
    profession: 'Piloto',
    color: 0x4adbf5,
    defaultStation: 'hangar',
    home: [10, 0, 13],
    waypoints: [
      [10, 0, 13],
      [5, 0, 9],
      [-34, 0, 22]
    ],
    dialogue: 'Hicimos pruebas en el simulador de la Academia; listos para el despliegue.',
    bonusLabel: '+8% potencia de impacto de Jaeger'
  },
  {
    id: 'sena',
    name: 'Cmdte. Sena Cruz',
    profession: 'Supervisor',
    color: 0xd9463e,
    defaultStation: 'comms',
    home: [-17, 0, 22],
    waypoints: [
      [-17, 0, 22],
      [0, 0, 8],
      [17, 0, 20]
    ],
    dialogue: 'Supervisando toda la bahía. Mantén las cuadrillas coordinadas.',
    bonusLabel: '+10% eficiencia global de la base'
  },
  {
    id: 'tarek',
    name: 'Tarek Mena',
    profession: 'Personal logístico',
    color: 0xc2b846,
    defaultStation: 'workshop',
    home: [18, 0, -4],
    waypoints: [
      [18, 0, -4],
      [12, 0, 3],
      [-33, 0, -11]
    ],
    dialogue: 'Convoyes de suministros y contenedores etiquetados entre el almacén y el puerto.',
    bonusLabel: '+12% capacidad de carga y descuento de mercado'
  },
  {
    id: 'eva',
    name: 'Eva Paredes',
    profession: 'Personal logístico',
    color: 0xeb88a2,
    defaultStation: 'medical',
    home: [-34, 0, -10],
    waypoints: [
      [-34, 0, -10],
      [-16, 0, -5],
      [-10, 0, -10]
    ],
    dialogue: 'Coordinando embarques y refugios costeros para la población civil.',
    bonusLabel: '+10% moral ciudadana y recompensas civiles'
  }
];

export const BUILDER_BOT_DEFINITIONS: BuilderBotDefinition[] = [
  { id: 'atlas', name: 'ATLAS-01', specialty: 'Obras pesadas y estructura', color: 0xf0a629, home: [36, 0, 2] },
  { id: 'hephaestus', name: 'HEPHAESTUS-02', specialty: 'Soldadura y mantenimiento Jaeger', color: 0xe67b24, home: [36, 0, -3] },
  { id: 'goliath', name: 'GOLIATH-03', specialty: 'Logística, carga y reparaciones', color: 0x52c8e8, home: [33, 0, -6] }
];

interface NpcActor {
  def: BaseNpcDefinition;
  group: THREE.Group;
  bodyGroup: THREE.Group;
  leftLeg: THREE.Mesh;
  rightLeg: THREE.Mesh;
  leftArm: THREE.Mesh;
  rightArm: THREE.Mesh;
  sparkMesh: THREE.Mesh;
  target: THREE.Vector3;
  waypointIdx: number;
  waitTimer: number;
  station: AssignmentFacility;
  statusText: string;
}

type AmbientRole = 'guard' | 'engineer' | 'medic' | 'civilian' | 'family' | 'youth' | 'officer';
type AmbientMode = 'patrol' | 'sit' | 'converse' | 'weld';

interface AmbientCrewActor {
  role: AmbientRole;
  mode: AmbientMode;
  group: THREE.Group;
  bodyGroup: THREE.Group;
  leftLeg: THREE.Mesh;
  rightLeg: THREE.Mesh;
  leftArm: THREE.Mesh;
  rightArm: THREE.Mesh;
  crateMesh: THREE.Mesh | null;
  sparkMesh: THREE.Mesh;
  route: [number, number][];
  routeIdx: number;
  speed: number;
  waitTimer: number;
  fixedYaw?: number;
}

interface BotActor {
  def: BuilderBotDefinition;
  group: THREE.Group;
  armPivot: THREE.Group;
  gripperL: THREE.Mesh;
  gripperR: THREE.Mesh;
  weldLight: THREE.Mesh;
  scanCone: THREE.Mesh;
  cargoCrate: THREE.Mesh;
  beaconLight: THREE.Mesh;
  target: THREE.Vector3;
  working: boolean;
  unlocked: boolean;
  taskLabel: string;
}

export interface NpcInteractionInfo {
  kind: 'npc' | 'bot' | 'shopVendor';
  id: string;
  name: string;
  role: string;
  dialogue: string;
  position: THREE.Vector3;
}

export interface NpcAndBotsHandle {
  root: THREE.Group;
  interactColliders: THREE.Mesh[];
  update: (
    time: number,
    dt: number,
    assignments: Record<string, AssignmentFacility>,
    buildingPositions: Record<string, THREE.Vector3>,
    activeTasks: Array<{ botId: string; targetBuilding: string; label: string }>,
    obstacles?: BuildingObstacleBox[],
    alertActive?: boolean,
    unlockedBotIds?: string[]
  ) => void;
  setDensityScale: (density: number) => void;
  syncDynamicCrew: (
    crew: Array<{
      id: string;
      name: string;
      kind: 'npc' | 'bot';
      station: AssignmentFacility;
      primaryColor: string;
      posX: number;
      posZ: number;
    }>
  ) => void;
  getNpcPosition: (id: string) => THREE.Vector3 | null;
  getBotPosition: (id: string) => THREE.Vector3 | null;
  getNearestInteractable: (pos: THREE.Vector3, maxDist: number) => NpcInteractionInfo | null;
  dispose: () => void;
}

function avoidObstacles(
  px: number,
  pz: number,
  dx: number,
  dz: number,
  obstacles: BuildingObstacleBox[]
): [number, number] {
  let sx = dx;
  let sz = dz;
  const pad = 0.85;
  for (const box of obstacles) {
    if (px > box.minX - pad && px < box.maxX + pad && pz > box.minZ - pad && pz < box.maxZ + pad) {
      const cx = (box.minX + box.maxX) * 0.5;
      const cz = (box.minZ + box.maxZ) * 0.5;
      const pushX = px - cx;
      const pushZ = pz - cz;
      const len = Math.hypot(pushX, pushZ) || 1;
      sx += (pushX / len) * 1.4;
      sz += (pushZ / len) * 1.4;
    }
  }
  return [sx, sz];
}

export function buildNpcAndBotsSystem(scene: THREE.Scene, lib: MaterialLibrary): NpcAndBotsHandle {
  const root = new THREE.Group();
  root.name = 'ShatterdomePersonnelAndBots';
  scene.add(root);

  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];
  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    geometries.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    materials.push(m);
    return m;
  };

  const interactColliders: THREE.Mesh[] = [];
  const skinMat = lib.armorPlate(0xd9b398, 0.72, 0.05);
  const darkPants = lib.armorPlate(0x16212b, 0.8, 0.2);
  const botDark = lib.armorPlate(0x1b242c, 0.55, 0.72);
  const steelTrim = lib.armorPlate(0x7c90a0, 0.35, 0.8);
  const weldGlow = lib.emissiveGlow(0x52f2ff, 2.8);
  const sparkGlow = lib.emissiveGlow(0xffb44d, 3.0);
  const crateMat = lib.armorPlate(0xc27f32, 0.65, 0.25);
  const scanMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0x4beeff,
      transparent: true,
      opacity: 0.14,
      depthWrite: false,
      side: THREE.DoubleSide
    })
  );
  const colliderMat = trackMat(new THREE.MeshBasicMaterial({ visible: false }));

  const buildHumanRig = (suitColor: number, hasCrate = false, scale = 1.0, helmeted = true) => {
    const grp = new THREE.Group();
    grp.scale.setScalar(scale);
    const bodyGroup = new THREE.Group();
    grp.add(bodyGroup);
    const suitMat = lib.armorPlate(suitColor, 0.65, 0.25);

    const torso = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.46, 0.62, 0.28)), suitMat);
    torso.position.y = 1.08;
    torso.castShadow = true;

    const head = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.17, 10, 10)), skinMat);
    head.position.y = 1.56;

    const helmet = new THREE.Mesh(
      trackGeo(new THREE.SphereGeometry(0.19, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.52)),
      helmeted ? suitMat : darkPants
    );
    helmet.position.y = 1.6;

    const leftLeg = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.17, 0.72, 0.19)), darkPants);
    leftLeg.position.set(-0.12, 0.36, 0);

    const rightLeg = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.17, 0.72, 0.19)), darkPants);
    rightLeg.position.set(0.12, 0.36, 0);

    const leftArm = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.14, 0.55, 0.15)), suitMat);
    leftArm.position.set(-0.31, 1.06, 0);

    const rightArm = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.14, 0.55, 0.15)), suitMat);
    rightArm.position.set(0.31, 1.06, 0);

    const sparkMesh = new THREE.Mesh(trackGeo(new THREE.OctahedronGeometry(0.1, 0)), sparkGlow);
    sparkMesh.position.set(0.32, 0.96, 0.45);
    sparkMesh.visible = false;

    let crateMesh: THREE.Mesh | null = null;
    if (hasCrate) {
      crateMesh = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.38, 0.28, 0.34)), crateMat);
      crateMesh.position.set(0, 1.0, 0.36);
      bodyGroup.add(crateMesh);
    }

    bodyGroup.add(torso, head, helmet, leftLeg, rightLeg, leftArm, rightArm, sparkMesh);
    return { grp, bodyGroup, leftLeg, rightLeg, leftArm, rightArm, sparkMesh, crateMesh };
  };

  // 1. Named Core Staff (10 characters)
  const npcs: NpcActor[] = [];
  for (const def of BASE_NPC_DEFINITIONS) {
    const rig = buildHumanRig(def.color);
    rig.grp.position.set(...def.home);
    root.add(rig.grp);

    const hitBox = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.25, 2.3, 1.25)), colliderMat);
    hitBox.position.y = 1.15;
    hitBox.userData.npcId = def.id;
    rig.grp.add(hitBox);
    interactColliders.push(hitBox);

    npcs.push({
      def,
      group: rig.grp,
      bodyGroup: rig.bodyGroup,
      leftLeg: rig.leftLeg,
      rightLeg: rig.rightLeg,
      leftArm: rig.leftArm,
      rightArm: rig.rightArm,
      sparkMesh: rig.sparkMesh,
      target: new THREE.Vector3(...def.home),
      waypointIdx: 0,
      waitTimer: Math.random() * 2,
      station: def.defaultStation,
      statusText: 'En servicio'
    });
  }

  // 2. Physical 3D Shop Quartermaster behind Tienda Militar counter
  const vendorRig = buildHumanRig(0xf09232);
  vendorRig.grp.position.set(-19.3, 0.28, 1.0);
  vendorRig.grp.rotation.y = Math.PI / 2;
  root.add(vendorRig.grp);
  const vendorHit = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.8, 2.4, 2.6)), colliderMat);
  vendorHit.position.set(0.6, 1.2, 0);
  vendorHit.userData.shopVendor = true;
  vendorRig.grp.add(vendorHit);
  interactColliders.push(vendorHit);

  // 3. Ambient Populated Base Community: Workers, Guards, Medics, Families, Youth & Canteen Diners
  const ambientConfigs: Array<{
    role: AmbientRole;
    mode: AmbientMode;
    color: number;
    hasCrate?: boolean;
    scale?: number;
    helmeted?: boolean;
    route: [number, number][];
    speed: number;
    fixedYaw?: number;
  }> = [
    // Perimeter guards & watch patrols
    { role: 'guard', mode: 'patrol', color: 0x264458, route: [[-5, 39], [5, 39], [5, 33], [-5, 33]], speed: 2.1 },
    { role: 'guard', mode: 'patrol', color: 0x264458, route: [[-11, -14], [11, -14], [11, -6], [-11, -6]], speed: 2.3 },
    { role: 'guard', mode: 'patrol', color: 0x264458, route: [[-15, -14], [-35, -12], [-22, -9]], speed: 2.2 },
    // Crate carriers & welders
    { role: 'engineer', mode: 'patrol', color: 0xe6892e, hasCrate: true, route: [[14, 10], [8, 17], [16, 17]], speed: 2.0 },
    { role: 'engineer', mode: 'weld', color: 0xd99e2e, route: [[-6.5, 17.5]], speed: 1.9, fixedYaw: Math.PI * 0.5 },
    { role: 'engineer', mode: 'weld', color: 0x4bc8e8, route: [[6.5, 19.5]], speed: 2.1, fixedYaw: -Math.PI * 0.5 },
    { role: 'engineer', mode: 'patrol', color: 0xe87b24, hasCrate: true, route: [[19, -2], [35, 1], [19, 6]], speed: 2.2 },
    { role: 'engineer', mode: 'patrol', color: 0x52c8e8, hasCrate: true, route: [[14, -12], [11, -6], [17, -4]], speed: 2.0 },
    // Medics
    { role: 'medic', mode: 'patrol', color: 0x3ed992, route: [[-20, -4], [-13, -8], [-16, 2]], speed: 2.1 },
    { role: 'medic', mode: 'patrol', color: 0x3ed992, route: [[-31, -6], [-21, -2], [-29, 4]], speed: 2.0 },
    // Officers conversing near Plaza / Command
    { role: 'officer', mode: 'converse', color: 0x3a6482, route: [[12.8, 22.0]], speed: 1.8, fixedYaw: -0.4 },
    { role: 'officer', mode: 'converse', color: 0x4e7b9c, route: [[11.6, 23.2]], speed: 1.8, fixedYaw: Math.PI - 0.4 },
    // Families & Youth at Survivor Zone (-28, 0, 36) & Canteen (-42, 0, 2)
    { role: 'family', mode: 'sit', color: 0xc28a74, helmeted: false, route: [[-28.4, 35.8]], speed: 1.5, fixedYaw: Math.PI },
    { role: 'youth', mode: 'sit', color: 0x76b8d9, scale: 0.72, helmeted: false, route: [[-27.5, 35.8]], speed: 1.6, fixedYaw: Math.PI },
    { role: 'family', mode: 'converse', color: 0x9aaec0, helmeted: false, route: [[-24.2, 34.0]], speed: 1.6, fixedYaw: 0.6 },
    { role: 'family', mode: 'converse', color: 0xb8a368, helmeted: false, route: [[-23.1, 34.7]], speed: 1.6, fixedYaw: -Math.PI + 0.6 },
    { role: 'youth', mode: 'patrol', color: 0xeb986c, scale: 0.74, helmeted: false, route: [[-30, 34], [-22, 33], [-26, 37]], speed: 2.0 },
    // Canteen Terrace Diners & Plaza Civilians
    { role: 'civilian', mode: 'sit', color: 0x6ea3ba, helmeted: false, route: [[-42.2, 6.6]], speed: 1.5, fixedYaw: Math.PI },
    { role: 'civilian', mode: 'patrol', color: 0x89a8b8, helmeted: false, route: [[-38, 8], [-22, 8], [-22, 2], [-38, 2]], speed: 1.75 },
    { role: 'civilian', mode: 'patrol', color: 0xc2a96e, helmeted: false, route: [[-9, 34], [-9, 24], [6, 30]], speed: 1.85 }
  ];

  const ambientCrew: AmbientCrewActor[] = ambientConfigs.map((cfg, idx) => {
    const rig = buildHumanRig(cfg.color, cfg.hasCrate, cfg.scale ?? 1.0, cfg.helmeted ?? true);
    const start = cfg.route[0];
    rig.grp.position.set(start[0], 0, start[1]);
    if (cfg.fixedYaw !== undefined) rig.grp.rotation.y = cfg.fixedYaw;
    root.add(rig.grp);
    return {
      role: cfg.role,
      mode: cfg.mode,
      group: rig.grp,
      bodyGroup: rig.bodyGroup,
      leftLeg: rig.leftLeg,
      rightLeg: rig.rightLeg,
      leftArm: rig.leftArm,
      rightArm: rig.rightArm,
      crateMesh: rig.crateMesh,
      sparkMesh: rig.sparkMesh,
      route: cfg.route,
      routeIdx: 1 % cfg.route.length,
      speed: cfg.speed,
      waitTimer: (idx % 4) * 0.6,
      fixedYaw: cfg.fixedYaw
    };
  });

  // 4. 3 Articulated Heavy Constructor Bots (dual grippers, welding arc, scanner cone, carried crate)
  const bots: BotActor[] = [];
  for (const def of BUILDER_BOT_DEFINITIONS) {
    const grp = new THREE.Group();
    grp.position.set(...def.home);
    root.add(grp);

    const paintMat = lib.armorPlate(def.color, 0.4, 0.68);

    // Heavy caterpillar treads + dual wheels
    const treads = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.55, 0.44, 1.98)), botDark);
    treads.position.y = 0.22;
    treads.castShadow = true;
    for (const s of [-1, 1]) {
      for (const wz of [-0.65, 0, 0.65]) {
        const roller = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.18, 0.18, 0.18, 10)), steelTrim);
        roller.rotation.z = Math.PI / 2;
        roller.position.set(s * 0.78, 0.2, wz);
        grp.add(roller);
      }
    }

    const chassis = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.32, 0.76, 1.66)), paintMat);
    chassis.position.y = 0.8;
    chassis.castShadow = true;

    const cab = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.88, 0.56, 0.82)), botDark);
    cab.position.set(0, 1.44, 0.25);

    const sensorBar = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.72, 0.15, 0.16)), weldGlow);
    sensorBar.position.set(0, 1.5, 0.67);

    const beaconLight = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.1, 0.12, 0.22, 8)), sparkGlow);
    beaconLight.position.set(0, 1.82, 0.25);

    // Carried Supply Crate on rear cargo rack (visible when transporting/building)
    const cargoCrate = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.95, 0.58, 0.78)), crateMat);
    cargoCrate.position.set(0, 1.38, -0.54);
    cargoCrate.visible = false;

    // Articulated Multi-Joint Boom + Gripper Claws + Scanner Beam + Welding Spark
    const armPivot = new THREE.Group();
    armPivot.position.set(0, 1.28, -0.1);
    const boom = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.26, 1.55, 0.26)), paintMat);
    boom.position.set(0, 0.7, 0.36);
    boom.rotation.x = 0.45;
    const jib = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.2, 0.22, 1.2)), botDark);
    jib.position.set(0, 1.28, 0.98);
    const gripperL = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.1, 0.16, 0.44)), steelTrim);
    gripperL.position.set(-0.22, 1.25, 1.58);
    const gripperR = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.1, 0.16, 0.44)), steelTrim);
    gripperR.position.set(0.22, 1.25, 1.58);
    const weldLight = new THREE.Mesh(trackGeo(new THREE.OctahedronGeometry(0.22, 0)), sparkGlow);
    weldLight.position.set(0, 1.22, 1.72);
    const scanCone = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(0.85, 2.2, 10, 1, true)), scanMat);
    scanCone.position.set(0, 0.25, 1.85);
    scanCone.rotation.x = Math.PI * 0.2;
    scanCone.visible = false;
    armPivot.add(boom, jib, gripperL, gripperR, weldLight, scanCone);

    const hitBox = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(2.1, 2.7, 2.3)), colliderMat);
    hitBox.position.y = 1.2;
    hitBox.userData.botId = def.id;
    interactColliders.push(hitBox);

    grp.add(treads, chassis, cab, sensorBar, beaconLight, cargoCrate, armPivot, hitBox);

    bots.push({
      def,
      group: grp,
      armPivot,
      gripperL,
      gripperR,
      weldLight,
      scanCone,
      cargoCrate,
      beaconLight,
      target: new THREE.Vector3(...def.home),
      working: false,
      unlocked: def.id !== 'goliath',
      taskLabel: 'En espera'
    });
  }

  const stationToBuilding: Record<Exclude<AssignmentFacility, 'patrol'>, BuildingId> = {
    workshop: 'workshop',
    research: 'research',
    hangar: 'hangar',
    comms: 'comms',
    medical: 'medical'
  };

  let visibleDensity = 1.0;

  interface DynamicCrewActor {
    id: string;
    kind: 'npc' | 'bot';
    group: THREE.Group;
    leftLeg?: THREE.Mesh;
    rightLeg?: THREE.Mesh;
    armPivot?: THREE.Group;
    homeX: number;
    homeZ: number;
    station: AssignmentFacility;
  }
  const dynamicCrewGroup = new THREE.Group();
  dynamicCrewGroup.name = 'TitanCoreDynamicCrew';
  root.add(dynamicCrewGroup);
  const dynamicActors: DynamicCrewActor[] = [];
  let dynamicCrewSig = '';

  return {
    root,
    interactColliders,
    update(time, dt, assignments, buildingPositions, activeTasks, obstacles = [], alertActive = false, unlockedBotIds) {
      const maxVisibleNpcs = Math.max(4, Math.round(npcs.length * visibleDensity));
      const maxAmbient = Math.max(6, Math.round(ambientCrew.length * visibleDensity));
      const unlockedSet = new Set(unlockedBotIds || ['atlas', 'hephaestus', 'goliath']);
      // Shift cycle every ~45s so workers alternate between routine patrol and rest/canteen pauses
      const shiftRest = Math.sin(time * 0.08) > 0.72;

      // Shop Quartermaster counter gestures
      vendorRig.leftArm.rotation.x = -0.35 + Math.sin(time * 2.1) * 0.12;
      vendorRig.rightArm.rotation.x = -0.35 + Math.cos(time * 2.4) * 0.14;

      npcs.forEach((npc, idx) => {
        npc.group.visible = idx < maxVisibleNpcs;
        if (!npc.group.visible) return;

        const assigned = assignments[npc.def.id] || npc.def.defaultStation;
        if (assigned !== npc.station) {
          npc.station = assigned;
          npc.waitTimer = 0;
        }

        if (alertActive && (npc.def.profession === 'Piloto' || npc.def.profession === 'Supervisor')) {
          npc.target.set(idx % 2 === 0 ? -7.5 : 7.5, 0, 14 + (idx % 3));
        } else if (shiftRest && !alertActive && (npc.def.profession === 'Piloto' || npc.def.profession === 'Personal logístico')) {
          // Shift break near Canteen outdoor terrace
          npc.target.set(-39 + (idx % 3) * 2.0, 0, 6.2 + (idx % 2) * 1.5);
        } else if (assigned !== 'patrol') {
          const bId = stationToBuilding[assigned];
          const bPos = buildingPositions[bId];
          if (bPos) {
            const angle = (idx * 1.45) % (Math.PI * 2);
            npc.target.set(bPos.x + Math.cos(angle) * 5.2, 0, bPos.z + Math.sin(angle) * 5.2);
            if (bId === 'hangar') {
              npc.target.set(idx % 2 === 0 ? -8.2 : 8.2, 0, 15 + (idx % 3) * 2.8);
            }
          }
        } else {
          if (npc.group.position.distanceTo(npc.target) < 0.5) {
            npc.waitTimer -= dt;
            if (npc.waitTimer <= 0) {
              npc.waypointIdx = (npc.waypointIdx + 1) % npc.def.waypoints.length;
              const wp = npc.def.waypoints[npc.waypointIdx];
              npc.target.set(wp[0], wp[1], wp[2]);
              npc.waitTimer = 2.0 + (idx % 3);
            }
          }
        }

        const dx = npc.target.x - npc.group.position.x;
        const dz = npc.target.z - npc.group.position.z;
        const dist = Math.hypot(dx, dz);

        if (dist > 0.4) {
          npc.sparkMesh.visible = false;
          const [ax, az] = avoidObstacles(npc.group.position.x, npc.group.position.z, dx / dist, dz / dist, obstacles);
          const aLen = Math.hypot(ax, az) || 1;
          const step = Math.min(dist, (alertActive ? 3.2 : 2.3) * dt);
          npc.group.position.x += (ax / aLen) * step;
          npc.group.position.z += (az / aLen) * step;
          npc.group.rotation.y = Math.atan2(ax, az);

          const swing = Math.sin(time * 7.5 + idx) * 0.45;
          npc.leftLeg.rotation.x = swing;
          npc.rightLeg.rotation.x = -swing;
          npc.leftArm.rotation.x = -swing * 0.6;
          npc.rightArm.rotation.x = swing * 0.6;
        } else {
          npc.leftLeg.rotation.x = 0;
          npc.rightLeg.rotation.x = 0;
          npc.leftArm.rotation.x = -0.65 + Math.sin(time * 3.4 + idx) * 0.12;
          npc.rightArm.rotation.x = -0.75 + Math.cos(time * 4.2 + idx) * 0.22;
          const isEngineer =
            npc.def.profession === 'Ingeniero mecánico' || npc.def.profession === 'Técnico de mantenimiento';
          npc.sparkMesh.visible = isEngineer && !shiftRest && Math.sin(time * 18 + idx) > 0.35;
        }
      });

      // Ambient community routines (sitting on benches, conversing, welding, crate hauling, alert sprints)
      ambientCrew.forEach((actor, idx) => {
        actor.group.visible = idx < maxAmbient;
        if (!actor.group.visible) return;

        let targetX = actor.route[actor.routeIdx][0];
        let targetZ = actor.route[actor.routeIdx][1];
        let forceSprint = false;

        if (alertActive) {
          if (actor.role === 'civilian' || actor.role === 'family' || actor.role === 'youth' || actor.role === 'medic') {
            targetX = -19 + (idx % 3) * 1.4;
            targetZ = -4 + (idx % 2) * 1.2;
            forceSprint = true;
          } else if (actor.role === 'guard') {
            targetX = idx % 2 === 0 ? -15 : 15;
            targetZ = -11;
            forceSprint = true;
          }
        }

        const dx = targetX - actor.group.position.x;
        const dz = targetZ - actor.group.position.z;
        const dist = Math.hypot(dx, dz);

        if (dist > 0.55) {
          actor.bodyGroup.position.y = 0;
          actor.sparkMesh.visible = false;
          const [ax, az] = avoidObstacles(actor.group.position.x, actor.group.position.z, dx / dist, dz / dist, obstacles);
          const aLen = Math.hypot(ax, az) || 1;
          const step = Math.min(dist, (forceSprint ? actor.speed * 1.55 : actor.speed) * dt);
          actor.group.position.x += (ax / aLen) * step;
          actor.group.position.z += (az / aLen) * step;
          actor.group.rotation.y = Math.atan2(ax, az);

          const swing = Math.sin(time * (forceSprint ? 10 : 6.8) + idx) * 0.42;
          actor.leftLeg.rotation.x = swing;
          actor.rightLeg.rotation.x = -swing;
          if (actor.crateMesh) {
            actor.leftArm.rotation.x = -0.95;
            actor.rightArm.rotation.x = -0.95;
          } else {
            actor.leftArm.rotation.x = -swing * 0.55;
            actor.rightArm.rotation.x = swing * 0.55;
          }
        } else if (actor.mode === 'sit' && !alertActive) {
          if (actor.fixedYaw !== undefined) actor.group.rotation.y = actor.fixedYaw;
          actor.bodyGroup.position.y = -0.26;
          actor.leftLeg.rotation.x = -Math.PI * 0.46;
          actor.rightLeg.rotation.x = -Math.PI * 0.46;
          actor.leftArm.rotation.x = -0.35 + Math.sin(time * 1.4 + idx) * 0.08;
          actor.rightArm.rotation.x = -0.35 + Math.cos(time * 1.6 + idx) * 0.08;
          actor.sparkMesh.visible = false;
        } else if (actor.mode === 'converse' && !alertActive) {
          if (actor.fixedYaw !== undefined) actor.group.rotation.y = actor.fixedYaw;
          actor.bodyGroup.position.y = 0;
          actor.leftLeg.rotation.x = 0;
          actor.rightLeg.rotation.x = 0;
          actor.leftArm.rotation.x = -0.25 + Math.sin(time * 2.8 + idx) * 0.22;
          actor.rightArm.rotation.x = -0.35 + Math.cos(time * 3.1 + idx) * 0.26;
          actor.sparkMesh.visible = false;
        } else if (actor.mode === 'weld' && !alertActive) {
          if (actor.fixedYaw !== undefined) actor.group.rotation.y = actor.fixedYaw;
          actor.bodyGroup.position.y = 0;
          actor.leftLeg.rotation.x = 0;
          actor.rightLeg.rotation.x = 0;
          actor.leftArm.rotation.x = -0.78;
          actor.rightArm.rotation.x = -0.85 + Math.sin(time * 4.5 + idx) * 0.16;
          actor.sparkMesh.visible = Math.sin(time * 20 + idx) > 0.2;
        } else if (!alertActive) {
          actor.bodyGroup.position.y = 0;
          actor.leftLeg.rotation.x = 0;
          actor.rightLeg.rotation.x = 0;
          actor.sparkMesh.visible = false;
          actor.waitTimer -= dt;
          if (actor.waitTimer <= 0) {
            actor.routeIdx = (actor.routeIdx + 1) % actor.route.length;
            actor.waitTimer = 1.4 + (idx % 3) * 0.8;
          }
        } else {
          actor.bodyGroup.position.y = 0;
          actor.leftLeg.rotation.x = 0;
          actor.rightLeg.rotation.x = 0;
          actor.sparkMesh.visible = false;
        }
      });

      // Constructor Bots
      bots.forEach((bot, idx) => {
        bot.unlocked = unlockedSet.has(bot.def.id);
        const task = bot.unlocked ? activeTasks.find(t => t.botId === bot.def.id) : undefined;
        bot.beaconLight.visible = bot.unlocked;

        if (!bot.unlocked) {
          bot.working = false;
          bot.taskLabel = 'Bloqueado (Requiere Base Nv.2)';
          bot.target.set(bot.def.home[0], bot.def.home[1], bot.def.home[2]);
          bot.cargoCrate.visible = false;
          bot.weldLight.visible = false;
          bot.scanCone.visible = false;
          bot.armPivot.rotation.set(0.25, 0, 0);
          return;
        }

        if (task) {
          bot.working = true;
          bot.taskLabel = task.label;
          const bId = task.targetBuilding as BuildingId;
          const bPos = buildingPositions[bId] || buildingPositions.hangar;
          const offX = idx === 0 ? -5.4 : idx === 1 ? 5.4 : 0;
          const offZ = bId === 'hangar' ? -9.5 : 5.6;
          bot.target.set(bPos.x + offX, 0, bPos.z + offZ);
        } else {
          bot.working = false;
          bot.taskLabel = 'En espera';
          bot.target.set(bot.def.home[0], bot.def.home[1], bot.def.home[2] + Math.sin(time * 0.5 + idx) * 2.2);
        }

        const dx = bot.target.x - bot.group.position.x;
        const dz = bot.target.z - bot.group.position.z;
        const dist = Math.hypot(dx, dz);

        if (dist > 0.48) {
          const [ax, az] = avoidObstacles(bot.group.position.x, bot.group.position.z, dx / dist, dz / dist, obstacles);
          const aLen = Math.hypot(ax, az) || 1;
          const step = Math.min(dist, 3.8 * dt);
          bot.group.position.x += (ax / aLen) * step;
          bot.group.position.z += (az / aLen) * step;
          bot.group.rotation.y = Math.atan2(ax, az);
          bot.weldLight.visible = false;
          bot.scanCone.visible = bot.working;
          bot.cargoCrate.visible = bot.working;
          bot.armPivot.rotation.x = 0;
          bot.armPivot.rotation.y = Math.sin(time * 2 + idx) * 0.15;
          bot.gripperL.position.x = -0.22;
          bot.gripperR.position.x = 0.22;
        } else if (bot.working) {
          const bId = (task?.targetBuilding || 'hangar') as BuildingId;
          const lookAt = buildingPositions[bId];
          if (lookAt) {
            bot.group.rotation.y = Math.atan2(lookAt.x - bot.group.position.x, lookAt.z - bot.group.position.z);
          }
          bot.cargoCrate.visible = false;
          bot.scanCone.visible = true;
          bot.armPivot.rotation.x = Math.sin(time * 4.2 + idx) * 0.22;
          bot.armPivot.rotation.y = Math.cos(time * 2.8 + idx) * 0.38;
          const pinch = Math.sin(time * 5 + idx) * 0.05;
          bot.gripperL.position.x = -0.2 + pinch;
          bot.gripperR.position.x = 0.2 - pinch;
          bot.weldLight.visible = Math.sin(time * 22 + idx) > 0;
        } else {
          bot.cargoCrate.visible = false;
          bot.scanCone.visible = false;
          bot.weldLight.visible = false;
          bot.armPivot.rotation.x = 0;
          bot.armPivot.rotation.y = Math.sin(time * 0.8 + idx) * 0.2;
        }
      });

      // TITAN CORE Dynamic Crew Animation
      dynamicActors.forEach((act, idx) => {
        const angle = time * (act.kind === 'bot' ? 0.55 : 0.72) + idx * 1.4;
        const radius = act.kind === 'bot' ? 2.6 : 2.1;
        const tx = act.homeX + Math.cos(angle) * radius;
        const tz = act.homeZ + Math.sin(angle) * radius;
        const dx = tx - act.group.position.x;
        const dz = tz - act.group.position.z;
        act.group.position.x += dx * Math.min(1, dt * 1.8);
        act.group.position.z += dz * Math.min(1, dt * 1.8);
        if (Math.hypot(dx, dz) > 0.05) {
          act.group.rotation.y = Math.atan2(dx, dz);
        }
        if (act.leftLeg && act.rightLeg) {
          const swing = Math.sin(time * 6.5 + idx) * 0.4;
          act.leftLeg.rotation.x = swing;
          act.rightLeg.rotation.x = -swing;
        }
        if (act.armPivot) {
          act.armPivot.rotation.y = Math.sin(time * 2.2 + idx) * 0.32;
        }
      });
    },
    setDensityScale(density: number) {
      visibleDensity = THREE.MathUtils.clamp(density, 0.35, 1.0);
    },
    syncDynamicCrew(crew) {
      const sig = crew.map(c => `${c.id}:${c.station}:${c.posX}:${c.posZ}`).join('|');
      if (sig === dynamicCrewSig) return;
      dynamicCrewSig = sig;
      while (dynamicCrewGroup.children.length > 0) {
        dynamicCrewGroup.remove(dynamicCrewGroup.children[0]);
      }
      dynamicActors.length = 0;

      for (const c of crew) {
        const colHex = /^#[0-9a-f]{6}$/i.test(c.primaryColor) ? parseInt(c.primaryColor.slice(1), 16) : 0x52ebff;
        if (c.kind === 'bot') {
          const grp = new THREE.Group();
          grp.position.set(c.posX, 0, c.posZ);
          const paintMat = trackMat(lib.armorPlate(colHex, 0.4, 0.68));
          const treads = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.3, 0.36, 1.6)), botDark);
          treads.position.y = 0.18;
          const chassis = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.05, 0.64, 1.32)), paintMat);
          chassis.position.y = 0.68;
          const beacon = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.14, 8, 8)), weldGlow);
          beacon.position.y = 1.25;
          const armPivot = new THREE.Group();
          armPivot.position.set(0, 1.05, 0);
          const boom = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.22, 0.9, 0.22)), paintMat);
          boom.position.set(0, 0.4, 0.3);
          boom.rotation.x = 0.45;
          armPivot.add(boom);
          grp.add(treads, chassis, beacon, armPivot);
          dynamicCrewGroup.add(grp);
          dynamicActors.push({ id: c.id, kind: 'bot', group: grp, armPivot, homeX: c.posX, homeZ: c.posZ, station: c.station });
        } else {
          const rig = buildHumanRig(colHex, false, 1.02, true);
          rig.grp.position.set(c.posX, 0, c.posZ);
          dynamicCrewGroup.add(rig.grp);
          dynamicActors.push({
            id: c.id,
            kind: 'npc',
            group: rig.grp,
            leftLeg: rig.leftLeg,
            rightLeg: rig.rightLeg,
            homeX: c.posX,
            homeZ: c.posZ,
            station: c.station
          });
        }
      }
    },
    getNpcPosition(id: string) {
      const found = npcs.find(n => n.def.id === id);
      return found ? found.group.position.clone() : null;
    },
    getBotPosition(id: string) {
      const found = bots.find(b => b.def.id === id);
      return found ? found.group.position.clone() : null;
    },
    getNearestInteractable(pos: THREE.Vector3, maxDist: number) {
      let best: NpcInteractionInfo | null = null;
      let bestDist = maxDist;

      const dVendor = pos.distanceTo(vendorRig.grp.position);
      if (dVendor < bestDist) {
        bestDist = dVendor;
        best = {
          kind: 'shopVendor',
          id: 'tienda',
          name: 'Intendente Kael Vance',
          role: 'Tienda Militar PPDC',
          dialogue: 'Equipamiento de titanio, celdas de arco, mejoras Jaeger y suministros disponibles.',
          position: vendorRig.grp.position.clone()
        };
      }

      for (const npc of npcs) {
        if (!npc.group.visible) continue;
        const d = pos.distanceTo(npc.group.position);
        if (d < bestDist) {
          bestDist = d;
          best = {
            kind: 'npc',
            id: npc.def.id,
            name: npc.def.name,
            role: npc.def.profession,
            dialogue: npc.def.dialogue,
            position: npc.group.position.clone()
          };
        }
      }

      for (const bot of bots) {
        const d = pos.distanceTo(bot.group.position);
        if (d < bestDist) {
          bestDist = d;
          best = {
            kind: 'bot',
            id: bot.def.id,
            name: bot.def.name,
            role: bot.def.specialty,
            dialogue: !bot.unlocked
              ? 'Unidad estacionada. Requiere Base Nv.2 / Obras Nv.2 para activarse.'
              : bot.working
                ? `En curso: ${bot.taskLabel}`
                : 'Listo en plataforma de construcción para recibir órdenes.',
            position: bot.group.position.clone()
          };
        }
      }
      return best;
    },
    dispose() {
      for (const g of geometries) g.dispose();
      for (const m of materials) m.dispose();
    }
  };
}
