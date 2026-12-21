import * as THREE from 'three';
import type { MaterialLibrary } from './materials';
import {
  createBaseFacilities,
  type BaseInteractableZone,
  type BuildingObstacleBox
} from './baseFacilities';
import { buildOceanAndBreach, type OceanAndBreachHandle } from './oceanAndBreach';

export type BuildingId =
  | 'command'
  | 'hangar'
  | 'launchpad'
  | 'reactor'
  | 'workshop'
  | 'research'
  | 'warehouse'
  | 'medical'
  | 'academy'
  | 'port'
  | 'comms'
  | 'construction'
  | 'training'
  | 'dorms'
  | 'canteen'
  | 'sonar'
  | 'refinery'
  | 'artillery';

export interface ActiveConstructionTaskRef {
  targetBuilding: string;
  progress: number;
}

export interface TurretKaijuTarget {
  pos: THREE.Vector3;
  radius: number;
}

export interface ShatterdomeUpdateOpts {
  blastDoorsOpen?: boolean;
  elevatorY?: number;
  alertActive?: boolean;
  waveLevel?: number;
  nearestKaijuPos?: THREE.Vector3 | null;
  activeKaijus?: TurretKaijuTarget[];
  turretInterval?: number;
  onTurretHit?: (kaijuIndex: number, hitPos: THREE.Vector3) => void;
  activeBuilderTasks?: ActiveConstructionTaskRef[];
  baseLevel?: number;
}

export interface ShatterdomeWorldHandle {
  root: THREE.Group;
  buildingGroups: Record<string, THREE.Group>;
  buildingPositions: Record<string, THREE.Vector3>;
  interactables: BaseInteractableZone[];
  interactColliders: THREE.Mesh[];
  obstacles: BuildingObstacleBox[];
  gantryCranes: THREE.Group[];
  oceanSystem: OceanAndBreachHandle;
  breachGlow: THREE.Mesh;
  oceanUniforms: { uTime: { value: number }; uAlert: { value: number } };
  rainPoints: THREE.LineSegments;
  update: (time: number, dt: number, opts?: ShatterdomeUpdateOpts) => void;
  refreshBuildings: (levels: Record<string, number>, baseLevel?: number, activeTaskTargets?: string[]) => void;
  syncDynamicStructures: (
    items: Array<{
      id: string;
      name: string;
      kind: string;
      posX: number;
      posZ: number;
      primaryColor: string;
      accentColor: string;
      level: number;
    }>
  ) => void;
  dispose: () => void;
}

export function buildShatterdomeWorld(
  scene: THREE.Scene,
  lib: MaterialLibrary,
  isSoftwareGl: boolean
): ShatterdomeWorldHandle {
  const root = new THREE.Group();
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

  const steelDark = lib.armorPlate(0x283845, 0.5, 0.68);
  const steelMid = lib.armorPlate(0x4b6273, 0.44, 0.72);
  const concreteMat = lib.portConcrete(0x88919a);
  const asphaltMat = lib.wetAsphalt();
  const hazardMat = lib.hazardStripe();
  const cyanGlow = lib.emissiveGlow(0x45e8ff, 2.0);
  const amberGlow = lib.emissiveGlow(0xff9b36, 1.95);
  const crimsonGlow = lib.emissiveGlow(0xff3824, 2.25);

  const mkBox = (
    parent: THREE.Object3D,
    size: [number, number, number],
    pos: [number, number, number],
    mat: THREE.Material,
    rot?: [number, number, number],
    shadow = true
  ) => {
    const mesh = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(...size)), mat);
    mesh.position.set(...pos);
    if (rot) mesh.rotation.set(...rot);
    mesh.castShadow = shadow && !isSoftwareGl;
    mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  };

  // 1. Expanded Coastal Military Apron & Walkable Plaza (x in [-68,68], z in [-18, 48])
  const deck = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(138, 0.9, 66)), asphaltMat);
  deck.position.set(0, -0.45, 15);
  deck.receiveShadow = true;
  root.add(deck);

  // Subtle tactical guide grid on apron
  const grid = new THREE.GridHelper(124, 62, 0x2689a3, 0x163242);
  grid.position.set(0, 0.02, 13);
  const gridMats = Array.isArray(grid.material) ? grid.material : [grid.material];
  for (const gm of gridMats) {
    gm.transparent = true;
    gm.opacity = 0.22;
  }
  root.add(grid);

  // Illuminated avenue road strips connecting Main Gate (z=42) -> Hangar -> Seawall Ramp (z=-18)
  for (const x of [-9.2, 9.2]) {
    mkBox(root, [0.32, 0.08, 60], [x, 0.04, 12], cyanGlow, undefined, false);
  }
  for (let z = 36; z >= -15; z -= 6.5) {
    for (const x of [-7.5, 7.5]) {
      mkBox(root, [0.22, 0.9, 0.22], [x, 0.45, z], steelMid, undefined, false);
      mkBox(root, [0.42, 0.2, 0.42], [x, 0.96, z], z < 0 ? amberGlow : cyanGlow, undefined, false);
    }
  }

  // 2. Mechanical Jaeger Elevator Platform & Deployment Launchpad (x=0, z=19)
  const launchPad = new THREE.Group();
  launchPad.position.set(0, 0.04, 19);
  root.add(launchPad);
  const elevatorDeck = mkBox(launchPad, [12.0, 0.24, 12.0], [0, 0.1, 0], steelDark, undefined, false);
  mkBox(elevatorDeck, [12.6, 0.14, 1.1], [0, 0.14, -5.8], hazardMat, undefined, false);
  mkBox(elevatorDeck, [12.6, 0.14, 1.1], [0, 0.14, 5.8], hazardMat, undefined, false);
  for (const s of [-1, 1]) {
    mkBox(elevatorDeck, [0.38, 0.18, 10.4], [s * 5.7, 0.16, 0], cyanGlow, undefined, false);
  }

  // 3. Monumental Shatterdome Hangar Bay 01 (z = 11 to 32)
  const hangar = new THREE.Group();
  hangar.position.set(0, 0, 21.5);
  root.add(hangar);

  for (const zOff of [-9.5, -3.2, 3.2, 9.5]) {
    for (const s of [-1, 1]) {
      mkBox(hangar, [2.2, 21.5, 2.2], [s * 14.0, 10.75, zOff], steelDark);
      mkBox(hangar, [1.5, 11.8, 1.6], [s * 17.0, 5.4, zOff], steelMid, [0, 0, s * 0.28]);
    }
    mkBox(hangar, [30.5, 2.2, 1.8], [0, 21.6, zOff], steelDark);
    mkBox(hangar, [26.8, 0.4, 0.45], [0, 20.2, zOff], cyanGlow, undefined, false);
  }
  // Diagonal roof trusses & arched portal bracing (PDF Page 4)
  for (const s of [-1, 1]) {
    for (const zSpan of [-6.35, 0, 6.35]) {
      mkBox(hangar, [0.42, 0.42, 7.6], [s * 11.2, 20.6, zSpan], steelMid, [0.42, 0, 0], false);
      mkBox(hangar, [0.42, 0.42, 7.6], [s * 11.2, 20.6, zSpan], steelMid, [-0.42, 0, 0], false);
    }
  }
  // Rear Hangar Blast Wall & Roof Louvers
  mkBox(hangar, [29, 21, 1.8], [0, 10.5, 11.5], steelDark);
  mkBox(hangar, [29, 1.4, 23], [0, 22.8, 0], steelDark);
  for (let i = -2; i <= 2; i++) {
    mkBox(hangar, [22, 0.22, 0.85], [0, 21.9, i * 4.2], cyanGlow, undefined, false);
  }

  // Automated Sliding Armored Blast Doors at Hangar Mouth (zOff = -10.4)
  const blastDoorLeft = mkBox(hangar, [13.2, 18.0, 1.1], [-12.5, 9.0, -10.5], steelMid);
  const blastDoorRight = mkBox(hangar, [13.2, 18.0, 1.1], [12.5, 9.0, -10.5], steelMid);
  mkBox(blastDoorLeft, [12.8, 0.45, 1.25], [0, -7.8, 0], hazardMat, undefined, false);
  mkBox(blastDoorRight, [12.8, 0.45, 1.25], [0, -7.8, 0], hazardMat, undefined, false);

  // Multi-level Maintenance Catwalks & Diagonal Access Stairs (PDF Page 4)
  for (const s of [-1, 1]) {
    for (const tierY of [4.2, 9.0, 13.8]) {
      mkBox(hangar, [3.8, 0.35, 17.5], [s * 10.2, tierY, -1.5], steelMid);
      mkBox(hangar, [0.16, 1.0, 17.5], [s * 8.4, tierY + 0.65, -1.5], steelDark, undefined, false);
      mkBox(hangar, [0.18, 0.18, 12.5], [s * 8.4, tierY + 0.2, -1.5], amberGlow, undefined, false);
    }
    // Catwalk stairs connecting floor -> tier 1 -> tier 2
    mkBox(hangar, [1.4, 0.25, 6.4], [s * 10.6, 2.2, -8.5], steelDark, [-0.68, 0, 0], false);
    mkBox(hangar, [1.4, 0.25, 6.8], [s * 10.6, 6.6, 5.2], steelDark, [0.68, 0, 0], false);
  }

  // Multi-Angle 3D Volumetric Hologram Screens & Rotating Diagnostic Cylinder around Launchpad (PDF Page 4)
  const holoShaderLeft = lib.volumetricHolo(0x4beeff, 'TELEMETRÍA JAEGER', 'SHATTERDOME BAHÍA 01');
  const holoLeft = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(8.4, 4.2)), holoShaderLeft);
  holoLeft.position.set(-8.6, 7.8, -4.5);
  holoLeft.rotation.y = Math.PI - Math.PI * 0.12;
  hangar.add(holoLeft);

  const holoShaderRight = lib.volumetricHolo(0x4beeff, 'MONITOR DE BRECHA', 'PACÍFICO SECTOR 07');
  const holoRight = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(8.4, 4.2)), holoShaderRight);
  holoRight.position.set(8.6, 7.8, -4.5);
  holoRight.rotation.y = Math.PI + Math.PI * 0.12;
  hangar.add(holoRight);

  const holoBlueprintMat = lib.holoBlueprintMat(0x48ebff);
  const holoDiagRing = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(6.0, 6.0, 1.35, 32, 1, true)), holoBlueprintMat);
  holoDiagRing.position.set(0, 0.78, -2.5);
  hangar.add(holoDiagRing);

  // Overhead Gantry Cranes carrying suspended armor modules
  const gantryCranes: THREE.Group[] = [];
  for (const [idx, zPos] of [
    [-1, -5.5],
    [1, 2.5]
  ] as const) {
    const crane = new THREE.Group();
    crane.position.set(idx * 4.5, 19.4, zPos);
    mkBox(crane, [3.2, 0.9, 1.8], [0, 0, 0], steelMid);
    mkBox(crane, [0.12, 5.0, 0.12], [-0.9, -2.6, 0], steelDark, undefined, false);
    mkBox(crane, [0.12, 5.0, 0.12], [0.9, -2.6, 0], steelDark, undefined, false);
    mkBox(crane, [3.0, 1.35, 1.7], [0, -5.5, 0], steelDark);
    mkBox(crane, [2.8, 0.18, 1.75], [0, -4.75, 0], amberGlow, undefined, false);
    hangar.add(crane);
    gantryCranes.push(crane);
  }

  // Hangar Volumetric Skylight Light-Shafts
  const hangarShaftMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0x7ae8ff,
      transparent: true,
      opacity: 0.065,
      depthWrite: false,
      side: THREE.DoubleSide
    })
  );
  for (const sx of [-5.2, 0, 5.2]) {
    const shaft = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(4.8, 22, 12, 1, true)), hangarShaftMat);
    shaft.position.set(sx, 11.4, -3.5);
    shaft.rotation.z = sx * -0.03;
    hangar.add(shaft);
  }

  // Tiny Hangar Crew Silhouettes along catwalks & apron for monumental Jaeger scale (PDF Page 4)
  const crewGeo = trackGeo(new THREE.CylinderGeometry(0.16, 0.22, 0.88, 6));
  const crewMat = lib.armorPlate(0xcfdbe6, 0.65, 0.2);
  const crewSpots: Array<[number, number, number]> = [
    [-8.9, 4.82, -5.5], [-8.9, 4.82, -1.2], [-9.1, 4.82, 3.2],
    [8.9, 4.82, -4.5], [8.9, 4.82, 0.4], [9.1, 9.62, -2.5],
    [-8.9, 9.62, 1.8], [-5.2, 0.44, 15.2], [5.4, 0.44, 14.8]
  ];
  const crewInst = new THREE.InstancedMesh(crewGeo, crewMat, crewSpots.length);
  const crewDummy = new THREE.Object3D();
  crewSpots.forEach(([cx, cy, cz], idx) => {
    crewDummy.position.set(cx, cy, cz);
    crewDummy.updateMatrix();
    crewInst.setMatrixAt(idx, crewDummy.matrix);
  });
  crewInst.instanceMatrix.needsUpdate = true;
  hangar.add(crewInst);

  // Drifting Hangar Steam / Cooling Mist planes around launchpad
  const mistMat = lib.steamMist();
  const mistPlanes: THREE.Mesh[] = [];
  for (const [mx, mz, sc] of [
    [-4.8, -5.2, 6.2],
    [4.8, -4.4, 6.4],
    [-3.2, 2.2, 5.4],
    [3.6, 2.8, 5.6]
  ] as const) {
    const mist = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(sc, sc)), mistMat);
    mist.rotation.x = -Math.PI / 2;
    mist.position.set(mx, 0.28, mz);
    hangar.add(mist);
    mistPlanes.push(mist);
  }

  // Hangar Armored Support Rovers & Cargo Loaders for Jaeger scale (PDF Page 4)
  for (const [rx, rz, rot] of [
    [-7.4, 15.5, 0.35],
    [7.4, 13.5, -0.45],
    [-9.5, 5.2, 0.15],
    [8.2, 26.5, -0.25]
  ] as const) {
    const rover = new THREE.Group();
    rover.position.set(rx, 0, rz);
    rover.rotation.y = rot;
    mkBox(rover, [1.05, 0.45, 2.1], [0, 0.36, 0], steelMid);
    mkBox(rover, [0.95, 0.36, 0.9], [0, 0.72, 0.25], steelDark);
    mkBox(rover, [0.22, 0.14, 0.1], [-0.32, 0.4, -1.06], amberGlow, undefined, false);
    mkBox(rover, [0.22, 0.14, 0.1], [0.32, 0.4, -1.06], amberGlow, undefined, false);
    root.add(rover);
  }

  // Dramatic Hangar Point Lights
  const hangarWarmLeft = new THREE.PointLight(0xff7e2b, 26, 40, 1.4);
  hangarWarmLeft.position.set(-10, 7.5, 19);
  root.add(hangarWarmLeft);

  const hangarWarmRight = new THREE.PointLight(0xff7e2b, 26, 40, 1.4);
  hangarWarmRight.position.set(10, 7.5, 19);
  root.add(hangarWarmRight);

  const hangarCyanTop = new THREE.PointLight(0x4beeff, 30, 46, 1.3);
  hangarCyanTop.position.set(0, 17, 19);
  root.add(hangarCyanTop);

  // 4. All Base Facilities + Physical 3D Shop + Defenses
  const facilities = createBaseFacilities(root, lib, isSoftwareGl, trackGeo, trackMat);
  const buildingGroups: Record<string, THREE.Group> = {
    ...facilities.buildingGroups,
    hangar,
    launchpad: launchPad
  };
  const buildingPositions: Record<string, THREE.Vector3> = {
    ...facilities.buildingPositions,
    hangar: new THREE.Vector3(0, 0, 21.5),
    launchpad: new THREE.Vector3(0, 0, 19)
  };

  // Add hangar & launchpad interactables + wall obstacles (leaving doorway wide open!)
  const obstacles: BuildingObstacleBox[] = [
    ...facilities.obstacles,
    { id: 'hangar_w', minX: -17.5, maxX: -12.2, minZ: 11, maxZ: 32 },
    { id: 'hangar_e', minX: 12.2, maxX: 17.5, minZ: 11, maxZ: 32 },
    { id: 'hangar_back', minX: -14, maxX: 14, minZ: 31.5, maxZ: 34.5 }
  ];
  const interactables: BaseInteractableZone[] = [
    ...facilities.interactables,
    {
      id: 'hangar',
      label: 'Hangar Principal PPDC',
      prompt: 'Configurar Escuadrón Jaeger y Blindaje',
      panel: 'hangar',
      position: new THREE.Vector3(0, 0, 19),
      radius: 8.5
    }
  ];

  // 5. Flanking Coastal Anti-Kaiju Seawall Bastions (leaving x in [-12, 12] open for the Deployment Breach Ramp!)
  for (const s of [-1, 1]) {
    mkBox(root, [58, 4.4, 3.2], [s * 41.2, -0.4, -19.0], concreteMat);
    // Tall monumental Anti-Kaiju Seawall buttresses flanking outer coastline
    mkBox(root, [36, 14.5, 4.8], [s * 68, 5.2, -32.0], concreteMat);
    mkBox(root, [36, 1.2, 5.2], [s * 68, 12.6, -32.0], steelDark);
    mkBox(root, [34, 0.45, 5.4], [s * 68, 12.2, -32.0], hazardMat, undefined, false);
  }
  const waterfallMat = lib.waterfallFlow();
  for (let x = -54; x <= 54; x += 12) {
    if (Math.abs(x) < 13) continue;
    mkBox(root, [2.2, 4.8, 3.0], [x, 0.5, -19.0], steelDark);
    mkBox(root, [0.45, 0.35, 0.45], [x, 3.05, -19.0], amberGlow, undefined, false);
    const fall = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(3.5, 3.2)), waterfallMat);
    fall.position.set(x + (x < 0 ? -5 : 5), -0.4, -20.55);
    fall.rotation.y = Math.PI;
    root.add(fall);
  }

  // Amber dock edge strips along pier
  for (const ax of [-44, -24, 24, 44]) {
    mkBox(root, [9.5, 0.18, 0.45], [ax, 0.1, -17.4], amberGlow, undefined, false);
  }

  // Yellow Industrial Port Gantry Cranes overlooking the sunlit harbor (matches reference video port!)
  const craneYellowMat = lib.armorPlate(0xe5a922, 0.48, 0.38);
  const craneDarkMat = lib.armorPlate(0x2c363f, 0.55, 0.62);
  for (const [cx, cz, yaw] of [
    [-28, -14.8, 0],
    [-42, -14.8, 0],
    [28, -14.8, 0],
    [42, -14.8, 0]
  ] as const) {
    const portCrane = new THREE.Group();
    portCrane.position.set(cx, 0, cz);
    portCrane.rotation.y = yaw;
    for (const lx of [-2.4, 2.4]) {
      for (const lz of [-1.8, 1.8]) {
        mkBox(portCrane, [0.65, 13.5, 0.65], [lx, 6.75, lz], craneYellowMat);
      }
      mkBox(portCrane, [0.7, 0.7, 4.4], [lx, 4.2, 0], craneYellowMat, undefined, false);
    }
    mkBox(portCrane, [5.8, 1.1, 4.8], [0, 13.6, 0], craneYellowMat);
    mkBox(portCrane, [1.8, 1.3, 18.0], [0, 14.5, -5.2], craneYellowMat);
    mkBox(portCrane, [2.1, 1.8, 2.4], [0, 12.6, -2.5], craneDarkMat, undefined, false);
    // Support tension cables
    mkBox(portCrane, [0.16, 4.2, 0.16], [-0.6, 16.5, 0], craneDarkMat, undefined, false);
    mkBox(portCrane, [0.16, 4.2, 0.16], [0.6, 16.5, 0], craneDarkMat, undefined, false);
    mkBox(portCrane, [0.12, 0.12, 11.2], [-0.6, 16.5, -5.2], craneDarkMat, [-0.34, 0, 0], false);
    mkBox(portCrane, [0.12, 0.12, 11.2], [0.6, 16.5, -5.2], craneDarkMat, [-0.34, 0, 0], false);
    root.add(portCrane);
  }

  // Colorful Stacked Shipping Containers along dockyard pier flanks (red / blue / green / orange / yellow)
  const containerColors = [0xc93b2b, 0x2665a8, 0x2f874f, 0xdc7a24, 0xd8a620];
  const containerMats = containerColors.map((hex) => lib.armorPlate(hex, 0.62, 0.25));
  const containerGeo = trackGeo(new THREE.BoxGeometry(2.2, 1.85, 5.2));
  const containerSpots: Array<[number, number, number, number]> = [
    [-34, 0.92, -10.5, 0], [-36.6, 0.92, -10.5, 1], [-34, 2.78, -10.5, 2],
    [-39.2, 0.92, -10.5, 3], [-39.2, 2.78, -10.5, 4], [-36.6, 2.78, -10.5, 0],
    [34, 0.92, -10.5, 1], [36.6, 0.92, -10.5, 0], [34, 2.78, -10.5, 4],
    [39.2, 0.92, -10.5, 2], [39.2, 2.78, -10.5, 3], [36.6, 2.78, -10.5, 2],
    [-51, 0.92, -8.5, 4], [-51, 2.78, -8.5, 1], [-53.6, 0.92, -8.5, 0],
    [51, 0.92, -8.5, 3], [51, 2.78, -8.5, 2], [53.6, 0.92, -8.5, 1]
  ];
  containerSpots.forEach(([sx, sy, sz, cIdx]) => {
    const box = new THREE.Mesh(containerGeo, containerMats[cIdx % containerMats.length]);
    box.position.set(sx, sy, sz);
    box.castShadow = !isSoftwareGl;
    box.receiveShadow = true;
    root.add(box);
  });

  // Right-flank Coastal Warning Lighthouse (PDF Pages 1 & 10)
  const lighthouse = new THREE.Group();
  lighthouse.position.set(52, 0, -24);
  mkBox(lighthouse, [3.4, 2.6, 3.4], [0, 1.3, 0], concreteMat);
  const towerCyl = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.65, 1.1, 10.5, 10)), steelMid);
  towerCyl.position.set(0, 7.2, 0);
  const beaconCap = mkBox(lighthouse, [1.5, 0.95, 1.5], [0, 12.8, 0], crimsonGlow, undefined, false);
  lighthouse.add(towerCyl, beaconCap);
  root.add(lighthouse);

  // Sweeping Coastal Searchlights
  const searchBeamMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0x92eeff,
      transparent: true,
      opacity: 0.11,
      depthWrite: false,
      side: THREE.DoubleSide
    })
  );
  const searchBeams: THREE.Group[] = [];
  for (const sx of [-28, 28]) {
    const pivot = new THREE.Group();
    pivot.position.set(sx, 3.1, -19.0);
    const beam = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(3.2, 26, 12, 1, true)), searchBeamMat);
    beam.position.set(0, 4.2, -11.5);
    beam.rotation.x = Math.PI * 0.4;
    pivot.add(beam);
    root.add(pivot);
    searchBeams.push(pivot);
  }

  // 6. Stepped Art-Deco Coastal City Skyline, Coastal Highway & Animated Spillways
  const cityMat = lib.cityFacade();
  const towerPositions: Array<[number, number, number, number]> = [
    [-58, -24, 27, 5.6],
    [-48, -32, 35, 6.4],
    [-64, -10, 22, 5.2],
    [-58, 12, 24, 5.2],
    [58, -24, 29, 5.6],
    [48, -34, 37, 6.4],
    [64, -12, 23, 5.2],
    [58, 14, 23, 5.0],
    [-68, -38, 40, 6.8],
    [68, -38, 42, 6.8],
    [-40, -44, 32, 6.0],
    [40, -44, 33, 6.0],
    // Extended Outer Coastal City Districts
    [-82, 22, 34, 7.2],
    [-86, 44, 44, 8.0],
    [-78, 60, 29, 6.6],
    [82, 24, 36, 7.4],
    [86, 46, 46, 8.2],
    [78, 60, 31, 6.6],
    [-48, 64, 28, 6.5],
    [48, 64, 30, 6.5],
    [0, 74, 38, 9.2]
  ];
  for (let i = 0; i < towerPositions.length; i++) {
    const [x, z, h, w] = towerPositions[i];
    const tower = new THREE.Group();
    tower.position.set(x, 0, z);
    root.add(tower);
    mkBox(tower, [w, h, w * 0.85], [0, h / 2 - 2, 0], cityMat, undefined, false);
    mkBox(tower, [w * 0.68, h * 0.24, w * 0.62], [0, h * 0.88 - 1.5, 0], steelDark, undefined, false);
    mkBox(tower, [w * 0.72, 0.35, w * 0.66], [0, h * 0.99 - 1.5, 0], i % 2 === 0 ? amberGlow : cyanGlow, undefined, false);
    mkBox(tower, [0.3, 4.2, 0.3], [0, h + 0.4, 0], crimsonGlow, undefined, false);
  }

  // Coastal Logistics Highway & Perimeter Roadway (z = 44.5 connecting West & East City Districts)
  mkBox(root, [216, 0.36, 8.4], [0, 0.02, 44.5], asphaltMat, undefined, false);
  mkBox(root, [216, 0.08, 0.32], [0, 0.22, 44.5], amberGlow, undefined, false);
  for (let hx = -92; hx <= 92; hx += 16) {
    mkBox(root, [0.22, 3.4, 0.22], [hx, 1.7, 40.5], steelMid, undefined, false);
    mkBox(root, [0.7, 0.22, 0.45], [hx, 3.35, 40.9], cyanGlow, undefined, false);
  }

  // Autonomous Illuminated Highway Logistics Convoys
  const convoyVehicles: Array<{ mesh: THREE.Group; speed: number; laneZ: number; offset: number }> = [];
  for (let c = 0; c < 4; c++) {
    const veh = new THREE.Group();
    const laneZ = c % 2 === 0 ? 42.8 : 46.2;
    const dir = c % 2 === 0 ? 1 : -1;
    mkBox(veh, [3.2, 1.1, 1.45], [0, 0.75, 0], steelMid, undefined, false);
    mkBox(veh, [1.2, 0.85, 1.38], [dir * 1.9, 0.65, 0], steelDark, undefined, false);
    mkBox(veh, [0.16, 0.25, 1.15], [dir * 2.52, 0.58, 0], cyanGlow, undefined, false);
    mkBox(veh, [0.14, 0.22, 1.15], [-dir * 1.62, 0.65, 0], crimsonGlow, undefined, false);
    veh.position.set(-70 + c * 42, 0.15, laneZ);
    root.add(veh);
    convoyVehicles.push({ mesh: veh, speed: dir * (8.5 + (c % 2) * 3.2), laneZ, offset: c * 36 });
  }

  for (const fx of [-48, -36, 36, 48]) {
    const fall = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(3.2, 12.0)), waterfallMat);
    fall.position.set(fx, 4.4, -26.5);
    fall.rotation.y = Math.PI;
    root.add(fall);
  }

  // Instanced coastal basalt rocks
  const rockGeo = trackGeo(new THREE.DodecahedronGeometry(2.6, 0));
  const rockMat = lib.armorPlate(0x141d24, 0.9, 0.08);
  const rockCoords: Array<[number, number, number, number]> = [
    [-25, -1.2, -24, 1.3],
    [-17, -1.6, -24, 0.9],
    [17, -1.5, -24, 1.0],
    [26, -1.1, -24, 1.4],
    [-52, 1.0, -27, 2.3],
    [52, 1.2, -27, 2.4],
    [-40, -2.5, -52, 1.9],
    [40, -2.5, -52, 2.0],
    [-64, 2.0, -2, 2.6],
    [64, 2.0, -2, 2.6]
  ];
  const rockInst = new THREE.InstancedMesh(rockGeo, rockMat, rockCoords.length);
  const dummy = new THREE.Object3D();
  rockCoords.forEach(([x, y, z, s], idx) => {
    dummy.position.set(x, y, z);
    dummy.scale.set(s * 1.3, s * 0.9, s);
    dummy.rotation.set(idx * 0.4, idx * 1.1, 0);
    dummy.updateMatrix();
    rockInst.setMatrixAt(idx, dummy.matrix);
  });
  rockInst.instanceMatrix.needsUpdate = true;
  rockInst.computeBoundingSphere();
  root.add(rockInst);

  // 7. Ocean Surface, Seabed, Subsea Research Domes, Rig & Breach Rift
  const oceanSystem = buildOceanAndBreach(root, lib, isSoftwareGl);

  // 8. Stormy Rain Streaks
  const rainCount = isSoftwareGl ? 180 : 420;
  const rainPositions = new Float32Array(rainCount * 6);
  for (let i = 0; i < rainCount; i++) {
    const rx = (Math.random() - 0.5) * 120;
    const ry = Math.random() * 28;
    const rz = (Math.random() - 0.5) * 120;
    rainPositions[i * 6] = rx;
    rainPositions[i * 6 + 1] = ry;
    rainPositions[i * 6 + 2] = rz;
    rainPositions[i * 6 + 3] = rx - 0.18;
    rainPositions[i * 6 + 4] = ry - 1.1;
    rainPositions[i * 6 + 5] = rz;
  }
  const rainGeo = trackGeo(new THREE.BufferGeometry());
  rainGeo.setAttribute('position', new THREE.BufferAttribute(rainPositions, 3));
  const rainMat = trackMat(new THREE.LineBasicMaterial({ color: 0x7cb9cc, transparent: true, opacity: 0.24 }));
  const rainPoints = new THREE.LineSegments(rainGeo, rainMat);
  rainPoints.visible = false; // Enabled dynamically only in storm weather mood
  root.add(rainPoints);

  // Tracer bolt material for Coastal Defense Turrets
  const boltGeo = trackGeo(new THREE.BoxGeometry(0.28, 0.28, 2.4));
  const boltMat = trackMat(new THREE.MeshBasicMaterial({ color: 0x62f5ff }));
  let turretFireCooldown = 0;

  const dynamicStructuresGroup = new THREE.Group();
  dynamicStructuresGroup.name = 'TitanCoreDynamicStructures';
  root.add(dynamicStructuresGroup);
  let dynSignature = '';

  return {
    root,
    buildingGroups,
    buildingPositions,
    interactables,
    interactColliders: facilities.anim.interactColliders,
    obstacles,
    gantryCranes,
    oceanSystem,
    breachGlow: oceanSystem.breachGlow,
    oceanUniforms: oceanSystem.oceanUniforms,
    rainPoints,
    update(time: number, dt: number, opts: ShatterdomeUpdateOpts = {}) {
      const doorsOpen = opts.blastDoorsOpen ?? true;
      const targetDoorOffset = doorsOpen ? 16.8 : 6.6;
      blastDoorLeft.position.x = THREE.MathUtils.lerp(blastDoorLeft.position.x, -targetDoorOffset, Math.min(1, dt * 3.5));
      blastDoorRight.position.x = THREE.MathUtils.lerp(blastDoorRight.position.x, targetDoorOffset, Math.min(1, dt * 3.5));
      elevatorDeck.position.y = THREE.MathUtils.lerp(elevatorDeck.position.y, opts.elevatorY ?? 0.1, Math.min(1, dt * 4));

      if (holoShaderLeft.uniforms?.uTime) holoShaderLeft.uniforms.uTime.value = time;
      if (holoShaderRight.uniforms?.uTime) holoShaderRight.uniforms.uTime.value = time;
      if (holoBlueprintMat.uniforms?.uTime) holoBlueprintMat.uniforms.uTime.value = time;
      holoDiagRing.rotation.y = time * 0.4;

      oceanSystem.update(time, dt, Boolean(opts.alertActive), opts.waveLevel ?? 1);
      if (waterfallMat.uniforms?.uTime) waterfallMat.uniforms.uTime.value = time;
      mistPlanes.forEach((m, idx) => {
        m.rotation.z = time * (idx % 2 === 0 ? 0.14 : -0.12);
        m.position.y = 0.24 + Math.sin(time * 0.8 + idx) * 0.08;
      });

      gantryCranes.forEach((crane, idx) => {
        crane.position.x = (idx === 0 ? -4.5 : 4.5) + Math.sin(time * 0.35 + idx * 1.5) * 2.6;
      });

      for (const v of convoyVehicles) {
        v.mesh.position.x += v.speed * dt;
        if (v.mesh.position.x > 96) v.mesh.position.x = -96;
        else if (v.mesh.position.x < -96) v.mesh.position.x = 96;
      }

      const anim = facilities.anim;
      if (anim.vtolRotor) anim.vtolRotor.rotation.y = time * 14;
      for (const dish of anim.radarDishes) dish.rotation.y = time * 0.9;
      for (const ring of anim.reactorRings) ring.rotation.z = time * 1.4;
      if (anim.bioCore) {
        anim.bioCore.rotation.y = time * 0.95;
        anim.bioCore.position.y = 2.5 + Math.sin(time * 2.2) * 0.25;
      }
      anim.shopShowcaseMeshes.forEach((m, idx) => {
        m.rotation.y = time * 1.2 + idx * 0.7;
        m.position.y = 1.58 + Math.sin(time * 2.4 + idx) * 0.08;
      });
      anim.harborVessels.forEach((v, idx) => {
        v.position.y = -0.58 + Math.sin(time * 1.6 + idx) * 0.16;
        v.rotation.z = Math.sin(time * 1.2 + idx) * 0.025;
      });

      // Coastal Artillery Turrets track Kaijus & fire plasma tracer bolts that deal real damage during active alerts
      turretFireCooldown = Math.max(0, turretFireCooldown - dt);
      const fireCadence = Math.max(1.0, opts.turretInterval ?? 2.4);
      let firedThisTick = false;
      anim.turretHeads.forEach((head, idx) => {
        if (head.parent && !head.parent.visible) return;
        if (opts.nearestKaijuPos) {
          const parentPos = head.parent?.position || new THREE.Vector3();
          const dx = opts.nearestKaijuPos.x - parentPos.x;
          const dz = opts.nearestKaijuPos.z - parentPos.z;
          const desiredYaw = Math.atan2(dx, dz) + Math.PI;
          head.rotation.y = THREE.MathUtils.lerp(head.rotation.y, desiredYaw, Math.min(1, dt * 3.5));
          if (turretFireCooldown <= 0 && !firedThisTick && opts.alertActive && (idx === 0 || idx === 2 || Math.random() < 0.6)) {
            firedThisTick = true;
            turretFireCooldown = fireCadence;
            const bolt = new THREE.Mesh(boltGeo, boltMat);
            bolt.position.set(parentPos.x, 3.2, parentPos.z - 2.5);
            const dir = new THREE.Vector3(dx, (opts.nearestKaijuPos.y + 3.2) - 3.2, dz).normalize();
            bolt.lookAt(bolt.position.clone().add(dir));
            root.add(bolt);
            anim.tracerBolts.push({ mesh: bolt, vel: dir.multiplyScalar(48), life: 1.85 });
          }
        } else {
          head.rotation.y = Math.sin(time * 0.45 + idx) * 0.38;
        }
      });

      for (let i = anim.tracerBolts.length - 1; i >= 0; i--) {
        const b = anim.tracerBolts[i];
        b.life -= dt;
        let hitIdx = -1;
        if (opts.activeKaijus && opts.activeKaijus.length > 0) {
          for (let kIdx = 0; kIdx < opts.activeKaijus.length; kIdx++) {
            const target = opts.activeKaijus[kIdx];
            const distSq =
              (b.mesh.position.x - target.pos.x) ** 2 +
              (b.mesh.position.z - target.pos.z) ** 2;
            if (distSq <= target.radius * target.radius) {
              hitIdx = kIdx;
              break;
            }
          }
        }
        if (hitIdx >= 0) {
          opts.onTurretHit?.(hitIdx, b.mesh.position.clone());
          root.remove(b.mesh);
          anim.tracerBolts.splice(i, 1);
        } else if (b.life <= 0) {
          root.remove(b.mesh);
          anim.tracerBolts.splice(i, 1);
        } else {
          b.mesh.position.addScaledVector(b.vel, dt);
        }
      }

      searchBeams.forEach((beamPivot, idx) => {
        beamPivot.rotation.y = Math.sin(time * 0.55 + idx * 2.1) * 0.48;
      });

      anim.watchBeams.forEach((beamPivot, idx) => {
        beamPivot.rotation.y = Math.sin(time * 0.72 + idx * 1.45) * 0.65;
      });

      // Real-time 7-Phase Construction Sites animation
      const taskMap = new Map<string, number>();
      if (opts.activeBuilderTasks) {
        for (const t of opts.activeBuilderTasks) {
          const prev = taskMap.get(t.targetBuilding) ?? 0;
          if (t.progress > prev) taskMap.set(t.targetBuilding, t.progress);
        }
      }
      for (const [bId, site] of Object.entries(anim.constructionSites)) {
        if (!site) continue;
        const activeProg = taskMap.get(bId);
        if (activeProg !== undefined) {
          site.siteGroup.visible = true;
          site.stakeCorners.visible = true;
          site.phase1Prep.visible = activeProg >= 0.01;
          site.phase2Slab.visible = activeProg >= 0.14;
          site.phase3Frame.visible = activeProg >= 0.28;
          site.phase4Walls.visible = activeProg >= 0.45;
          site.phase5Tech.visible = activeProg >= 0.62;
          site.phase6Trim.visible = activeProg >= 0.78;
          site.phase7Pulse.visible = activeProg >= 0.88;
          if (site.phase7Pulse.visible) {
            const pulse = 1 + Math.sin(time * 6) * 0.04;
            site.phase7Pulse.scale.set(pulse, 1, pulse);
          }
        } else {
          site.phase1Prep.visible = false;
          site.phase2Slab.visible = false;
          site.phase3Frame.visible = false;
          site.phase4Walls.visible = false;
          site.phase5Tech.visible = false;
          site.phase6Trim.visible = false;
          site.phase7Pulse.visible = false;
        }
      }

      // Rain streaks
      const posAttr = rainGeo.getAttribute('position') as THREE.BufferAttribute;
      const arr = posAttr.array as Float32Array;
      const fall = dt * 26;
      for (let i = 0; i < rainCount; i++) {
        const base = i * 6;
        arr[base + 1] -= fall;
        arr[base + 4] -= fall;
        if (arr[base + 1] < 0) {
          const resetY = 26 + Math.random() * 4;
          arr[base + 1] = resetY;
          arr[base + 4] = resetY - 1.1;
        }
      }
      posAttr.needsUpdate = true;
    },
    refreshBuildings(levels: Record<string, number>, baseLevel = 1, activeTaskTargets: string[] = []) {
      const anim = facilities.anim;
      anim.shopCompactGrp.visible = baseLevel < 3;
      anim.shopExpandedGrp.visible = baseLevel >= 3;
      const hangar2Active = baseLevel >= 5 || (levels.hangar || 1) >= 3;
      anim.hangar2ActiveMeshes.visible = hangar2Active;
      anim.hangar2StubMeshes.visible = !hangar2Active;
      anim.seaDefenseUpgrades.visible = baseLevel >= 6;

      for (const [id, group] of Object.entries(buildingGroups)) {
        if (
          id === 'hangar' ||
          id === 'hangar2' ||
          id === 'launchpad' ||
          id === 'defense' ||
          id === 'defense_east' ||
          id === 'evacuation' ||
          id === 'shop3d'
        ) {
          group.visible = true;
          continue;
        }
        const lvl = levels[id] || 0;
        const isBuilding = activeTaskTargets.includes(id);
        group.visible = lvl > 0;
        if (lvl > 0) {
          const scale = Math.max(0.84, 0.86 + lvl * 0.08);
          group.scale.set(scale, Math.max(0.86, 0.88 + lvl * 0.11), scale);
        }
        const site = anim.constructionSites[id as BuildingId];
        if (site) {
          site.siteGroup.visible = lvl === 0 || isBuilding;
          site.stakeCorners.visible = lvl === 0 || isBuilding;
        }
      }
    },
    syncDynamicStructures(items) {
      const nextSig = items.map(i => `${i.id}:${i.level}:${i.posX}:${i.posZ}`).join('|');
      if (nextSig === dynSignature) return;
      dynSignature = nextSig;

      while (dynamicStructuresGroup.children.length > 0) {
        const child = dynamicStructuresGroup.children[0];
        dynamicStructuresGroup.remove(child);
      }

      for (const item of items) {
        const grp = new THREE.Group();
        grp.position.set(THREE.MathUtils.clamp(item.posX, -58, 58), 0, THREE.MathUtils.clamp(item.posZ, -12, 36));
        const priColor = /^#[0-9a-f]{6}$/i.test(item.primaryColor) ? item.primaryColor : '#45e8ff';
        const accColor = /^#[0-9a-f]{6}$/i.test(item.accentColor) ? item.accentColor : '#ff9238';
        const glowM = trackMat(lib.emissiveGlow(parseInt(priColor.slice(1), 16), 2.1));
        const accM = trackMat(lib.emissiveGlow(parseInt(accColor.slice(1), 16), 1.9));
        const h = 3.2 + Math.min(4, item.level) * 0.7;

        if (item.kind === 'zone') {
          const pad = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(3.8, 4.2, 0.36, 12)), steelMid);
          pad.position.y = 0.18;
          const ring = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(3.4, 0.12, 8, 24)), glowM);
          ring.rotation.x = Math.PI / 2;
          ring.position.y = 0.44;
          const pylon = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.32, 0.46, h, 8)), steelDark);
          pylon.position.set(2.4, h * 0.5, 0);
          const beacon = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.42, 10, 10)), accM);
          beacon.position.set(2.4, h + 0.35, 0);
          grp.add(pad, ring, pylon, beacon);
        } else {
          const plinth = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(5.2, 0.45, 5.2)), steelDark);
          plinth.position.y = 0.22;
          const hull = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(4.2, h, 4.2)), steelMid);
          hull.position.y = 0.45 + h * 0.5;
          hull.castShadow = !isSoftwareGl;
          hull.receiveShadow = true;
          const crown = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(4.5, 0.32, 4.5)), glowM);
          crown.position.y = 0.45 + h + 0.16;
          const dish = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.95, 0.4, 0.65, 10)), accM);
          dish.position.set(0, 0.45 + h + 0.75, 0);
          grp.add(plinth, hull, crown, dish);
        }
        dynamicStructuresGroup.add(grp);
      }
    },
    dispose() {
      oceanSystem.dispose();
      for (const g of geometries) g.dispose();
      for (const m of materials) m.dispose();
    }
  };
}
