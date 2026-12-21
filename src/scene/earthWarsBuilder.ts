import * as THREE from 'three';
import type { MaterialLibrary } from './materials';
import type { CloudBaseItem } from '../firebase';

export type EarthWarsStructureKind =
  | 'hq_node'
  | 'extractor_alloy'
  | 'reactor_energy'
  | 'turret_laser'
  | 'turret_missile'
  | 'wall_block'
  | 'shield_gen'
  | 'repair_bay';

export interface EarthWarsCatalogEntry {
  kind: EarthWarsStructureKind;
  name: string;
  shortName: string;
  category: 'defense' | 'resource' | 'support';
  desc: string;
  costAlloy: number;
  costEnergy: number;
  maxLevel: number;
  accentHex: string;
  range?: number;
  dps?: number;
  alloyPerMin?: number;
  energyPerMin?: number;
  shieldPct?: number;
  healPerSec?: number;
}

export const EARTH_WARS_CELL_SIZE = 6;
export const EARTH_WARS_MAX_ITEMS = 60;

export const EARTH_WARS_CATALOG: EarthWarsCatalogEntry[] = [
  {
    kind: 'turret_laser',
    name: 'Torreta Láser PPDC',
    shortName: 'LÁSER',
    category: 'defense',
    desc: 'Dispara haces de plasma cian contra Kaijus en rango.',
    costAlloy: 90,
    costEnergy: 45,
    maxLevel: 20,
    accentHex: '#45e8ff',
    range: 72,
    dps: 18
  },
  {
    kind: 'turret_missile',
    name: 'Batería de Misiles',
    shortName: 'MISILES',
    category: 'defense',
    desc: 'Lanza salvas explosivas ámbar de largo alcance.',
    costAlloy: 140,
    costEnergy: 70,
    maxLevel: 20,
    accentHex: '#ff9b36',
    range: 92,
    dps: 30
  },
  {
    kind: 'wall_block',
    name: 'Muro Blindado Costero',
    shortName: 'MURO',
    category: 'defense',
    desc: 'Fortificación de acero que refuerza el perímetro.',
    costAlloy: 45,
    costEnergy: 10,
    maxLevel: 20,
    accentHex: '#f2b705',
    shieldPct: 2
  },
  {
    kind: 'shield_gen',
    name: 'Generador Escudo Aegis',
    shortName: 'ESCUDO',
    category: 'support',
    desc: 'Proyecta cúpula protectora y reduce el daño recibido.',
    costAlloy: 160,
    costEnergy: 120,
    maxLevel: 20,
    accentHex: '#3ce3ff',
    shieldPct: 8
  },
  {
    kind: 'repair_bay',
    name: 'Bahía de Reparación',
    shortName: 'REPARAR',
    category: 'support',
    desc: 'Repara automáticamente el blindaje del Jaeger activo.',
    costAlloy: 150,
    costEnergy: 100,
    maxLevel: 20,
    accentHex: '#41f09a',
    healPerSec: 4.5
  },
  {
    kind: 'extractor_alloy',
    name: 'Extractor de Aleación',
    shortName: 'ALEACIÓN',
    category: 'resource',
    desc: 'Produce aleación industrial continuamente para la base.',
    costAlloy: 80,
    costEnergy: 40,
    maxLevel: 20,
    accentHex: '#f2a43b',
    alloyPerMin: 24
  },
  {
    kind: 'reactor_energy',
    name: 'Reactor Arc Auxiliar',
    shortName: 'REACTOR',
    category: 'resource',
    desc: 'Suministra energía limpia para torretas y escudos.',
    costAlloy: 110,
    costEnergy: 25,
    maxLevel: 20,
    accentHex: '#4fe0ff',
    energyPerMin: 26
  },
  {
    kind: 'hq_node',
    name: 'Nodo de Mando Táctico',
    shortName: 'NODO HQ',
    category: 'support',
    desc: 'Aumenta producción global y coordinación de la base.',
    costAlloy: 200,
    costEnergy: 150,
    maxLevel: 20,
    accentHex: '#f2d04e',
    alloyPerMin: 12,
    energyPerMin: 12,
    shieldPct: 4
  }
];

export const EARTH_WARS_CATALOG_MAP: Record<EarthWarsStructureKind, EarthWarsCatalogEntry> =
  Object.fromEntries(EARTH_WARS_CATALOG.map((c) => [c.kind, c])) as Record<
    EarthWarsStructureKind,
    EarthWarsCatalogEntry
  >;

export function getEarthWarsCost(kind: EarthWarsStructureKind, level = 1): { alloy: number; energy: number } {
  const entry = EARTH_WARS_CATALOG_MAP[kind];
  const scale = 1 + Math.max(0, level - 1) * 0.48;
  return {
    alloy: Math.round(entry.costAlloy * scale),
    energy: Math.round(entry.costEnergy * scale)
  };
}

export function gridToWorld(gx: number, gz: number): [number, number] {
  return [gx * EARTH_WARS_CELL_SIZE, gz * EARTH_WARS_CELL_SIZE];
}

export function worldToGrid(x: number, z: number): [number, number] {
  return [Math.round(x / EARTH_WARS_CELL_SIZE), Math.round(z / EARTH_WARS_CELL_SIZE)];
}

// Existing fixed building exclusion zones (in world coords with margin)
const FIXED_OBSTACLES: Array<{ x: number; z: number; rx: number; rz: number }> = [
  // Hangar Bay 01 & Launchpad + Avenue
  { x: 0, z: 12, rx: 16.5, rz: 30.5 },
  // Shop 3D
  { x: -11.8, z: 1.0, rx: 6.5, rz: 6.5 },
  // West facilities
  { x: -26, z: 22, rx: 5.5, rz: 5.5 },
  { x: -26, z: 8, rx: 5.5, rz: 5.5 },
  { x: -26, z: -5, rx: 5.5, rz: 5.5 },
  { x: -44, z: 15, rx: 5.5, rz: 5.5 },
  { x: -44, z: 2, rx: 5.5, rz: 5.5 },
  { x: -44, z: 31, rx: 6.2, rz: 5.8 },
  { x: -43, z: -13, rx: 5.8, rz: 5.2 },
  { x: -35, z: -14, rx: 5.2, rz: 5.2 },
  { x: -21, z: -14, rx: 5.0, rz: 5.0 },
  // East facilities
  { x: 26, z: 22, rx: 5.5, rz: 5.5 },
  { x: 26, z: 8, rx: 5.5, rz: 5.5 },
  { x: 26, z: -5, rx: 5.5, rz: 5.5 },
  { x: 44, z: 15, rx: 5.5, rz: 5.5 },
  { x: 44, z: 1, rx: 5.5, rz: 5.5 },
  { x: 44, z: -11, rx: 5.5, rz: 5.5 },
  { x: 34, z: 8, rx: 5.5, rz: 5.5 },
  { x: 33, z: -14, rx: 5.2, rz: 5.2 },
  { x: 21, z: -14, rx: 5.0, rz: 5.0 },
  { x: 14, z: -13, rx: 4.8, rz: 4.8 }
];

export function isValidBuildCell(gx: number, gz: number): boolean {
  if (!Number.isInteger(gx) || !Number.isInteger(gz)) return false;
  if (gx < -10 || gx > 10 || gz < -2 || gz > 7) return false;
  const [wx, wz] = gridToWorld(gx, gz);
  // Keep inside concrete Shatterdome deck with margin
  if (Math.abs(wx) > 63 || wz < -15 || wz > 44) return false;
  for (const ob of FIXED_OBSTACLES) {
    if (Math.abs(wx - ob.x) < ob.rx && Math.abs(wz - ob.z) < ob.rz) return false;
  }
  return true;
}

export function getAllValidBuildCells(): Array<[number, number]> {
  const cells: Array<[number, number]> = [];
  for (let gx = -10; gx <= 10; gx++) {
    for (let gz = -2; gz <= 7; gz++) {
      if (isValidBuildCell(gx, gz)) cells.push([gx, gz]);
    }
  }
  return cells;
}

export function getStarterEarthWarsBase(): CloudBaseItem[] {
  const candidates: Array<{ id: string; kind: EarthWarsStructureKind; gx: number; gz: number; level: number; rotSteps: number }> = [
    { id: 'ew-start-laser-w', kind: 'turret_laser', gx: -9, gz: -2, level: 1, rotSteps: 0 },
    { id: 'ew-start-missile-e', kind: 'turret_missile', gx: 9, gz: -2, level: 1, rotSteps: 0 },
    { id: 'ew-start-alloy-w', kind: 'extractor_alloy', gx: -9, gz: 1, level: 1, rotSteps: 0 },
    { id: 'ew-start-shield-e', kind: 'shield_gen', gx: 9, gz: 1, level: 1, rotSteps: 0 }
  ];
  return candidates.filter((c) => isValidBuildCell(c.gx, c.gz));
}

export function findFreeBuildSlot(existing: CloudBaseItem[], preferredSide: 'west' | 'east' | 'front' = 'front'): [number, number] | null {
  const occupied = new Set(existing.map((i) => `${i.gx},${i.gz}`));
  const cells = getAllValidBuildCells().filter(([gx, gz]) => !occupied.has(`${gx},${gz}`));
  if (cells.length === 0) return null;
  cells.sort((a, b) => {
    const score = ([gx, gz]: [number, number]) => {
      if (preferredSide === 'west') return (gx < 0 ? 0 : 100) + Math.abs(gz - 1) + Math.abs(gx + 9);
      if (preferredSide === 'east') return (gx > 0 ? 0 : 100) + Math.abs(gz - 1) + Math.abs(gx - 9);
      return gz * 3 + Math.abs(Math.abs(gx) - 9);
    };
    return score(a) - score(b);
  });
  return cells[0];
}

export function computeEarthWarsBonuses(items: CloudBaseItem[]): {
  alloyPerMin: number;
  energyPerMin: number;
  shieldPct: number;
  healPerSec: number;
  turretCount: number;
} {
  let alloyPerMin = 0;
  let energyPerMin = 0;
  let shieldPct = 0;
  let healPerSec = 0;
  let turretCount = 0;
  for (const item of items) {
    const entry = EARTH_WARS_CATALOG_MAP[item.kind as EarthWarsStructureKind];
    if (!entry) continue;
    const mult = 1 + Math.max(0, item.level - 1) * 0.35;
    if (entry.alloyPerMin) alloyPerMin += entry.alloyPerMin * mult;
    if (entry.energyPerMin) energyPerMin += entry.energyPerMin * mult;
    if (entry.shieldPct) shieldPct += entry.shieldPct * (1 + Math.max(0, item.level - 1) * 0.25);
    if (entry.healPerSec) healPerSec += entry.healPerSec * mult;
    if (item.kind === 'turret_laser' || item.kind === 'turret_missile') turretCount += 1;
  }
  return {
    alloyPerMin: Math.round(alloyPerMin),
    energyPerMin: Math.round(energyPerMin),
    shieldPct: Math.min(55, Math.round(shieldPct)),
    healPerSec: Number(healPerSec.toFixed(1)),
    turretCount
  };
}

interface PlacedVisual {
  item: CloudBaseItem;
  group: THREE.Group;
  turretHead?: THREE.Group;
  spinner?: THREE.Object3D;
  pulseMesh?: THREE.Mesh;
  cooldown: number;
  muzzleHeight: number;
}

export interface EarthWarsBuilderHandle {
  group: THREE.Group;
  syncItems(items: CloudBaseItem[], selectedId: string | null): void;
  setBuildMode(active: boolean): void;
  setGhost(kind: EarthWarsStructureKind | null, gx: number, gz: number, rotSteps: number, valid: boolean): void;
  update(
    time: number,
    dt: number,
    opts: {
      inCombat: boolean;
      targetPositions: THREE.Vector3[];
      onTurretFire?: (from: THREE.Vector3, to: THREE.Vector3, kind: 'turret_laser' | 'turret_missile', level: number) => void;
    }
  ): void;
  pickGridCell(raycaster: THREE.Raycaster): [number, number] | null;
  pickStructureId(raycaster: THREE.Raycaster): string | null;
  dispose(): void;
}

export function createEarthWarsBuilder(
  scene: THREE.Scene,
  lib: MaterialLibrary,
  isSoftwareGl: boolean
): EarthWarsBuilderHandle {
  const root = new THREE.Group();
  root.name = 'earth-wars-builder-root';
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

  // Shared materials
  const steelDark = lib.armorPlate(0x253441, 0.52, 0.72);
  const steelMid = lib.armorPlate(0x4b6476, 0.44, 0.76);
  const steelLight = lib.armorPlate(0x6d8494, 0.4, 0.7);
  const hazardMat = lib.hazardStripe();
  const cyanGlow = lib.emissiveGlow(0x45e8ff, 2.2);
  const amberGlow = lib.emissiveGlow(0xff9b36, 2.1);
  const goldGlow = lib.emissiveGlow(0xf2c94c, 2.0);
  const greenGlow = lib.emissiveGlow(0x41f09a, 2.1);
  const shieldDomeMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0x3ce3ff,
      transparent: true,
      opacity: 0.14,
      wireframe: false,
      depthWrite: false,
      side: THREE.DoubleSide
    })
  );
  const shieldWireMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0x7ef2ff,
      transparent: true,
      opacity: 0.28,
      wireframe: true,
      depthWrite: false
    })
  );
  const selectRingMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0xf2b705,
      transparent: true,
      opacity: 0.9,
      side: THREE.DoubleSide,
      depthWrite: false
    })
  );

  // Invisible raycast ground plane at y=0.05
  const rayPlane = new THREE.Mesh(
    trackGeo(new THREE.PlaneGeometry(140, 80)),
    trackMat(new THREE.MeshBasicMaterial({ visible: false }))
  );
  rayPlane.rotation.x = -Math.PI / 2;
  rayPlane.position.set(0, 0.05, 14);
  root.add(rayPlane);

  // Glowing tactical build grid tiles (visible only in build mode)
  const gridOverlay = new THREE.Group();
  gridOverlay.visible = false;
  root.add(gridOverlay);

  const validCells = getAllValidBuildCells();
  const tileGeo = trackGeo(new THREE.PlaneGeometry(EARTH_WARS_CELL_SIZE - 0.35, EARTH_WARS_CELL_SIZE - 0.35));
  const tileBorderGeo = trackGeo(new THREE.EdgesGeometry(tileGeo));
  const tileMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0x38d9ff,
      transparent: true,
      opacity: 0.12,
      side: THREE.DoubleSide,
      depthWrite: false
    })
  );
  const tileLineMat = trackMat(
    new THREE.LineBasicMaterial({
      color: 0x5beaff,
      transparent: true,
      opacity: 0.48
    })
  );
  for (const [gx, gz] of validCells) {
    const [wx, wz] = gridToWorld(gx, gz);
    const tile = new THREE.Mesh(tileGeo, tileMat);
    tile.rotation.x = -Math.PI / 2;
    tile.position.set(wx, 0.09, wz);
    gridOverlay.add(tile);
    const line = new THREE.LineSegments(tileBorderGeo, tileLineMat);
    line.position.copy(tile.position);
    line.rotation.copy(tile.rotation);
    gridOverlay.add(line);
  }

  // Placement ghost
  const ghostGroup = new THREE.Group();
  ghostGroup.visible = false;
  root.add(ghostGroup);
  const ghostValidMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0x41f09a,
      transparent: true,
      opacity: 0.42,
      depthWrite: false
    })
  );
  const ghostInvalidMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0xff4c4c,
      transparent: true,
      opacity: 0.42,
      depthWrite: false
    })
  );
  const ghostBase = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(5.2, 0.38, 5.2)), ghostValidMat);
  ghostBase.position.y = 0.2;
  const ghostBody = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(3.8, 3.2, 3.8)), ghostValidMat);
  ghostBody.position.y = 1.9;
  const ghostArrow = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(0.65, 1.3, 4)), ghostValidMat);
  ghostArrow.rotation.x = -Math.PI / 2;
  ghostArrow.position.set(0, 1.6, -2.5);
  ghostGroup.add(ghostBase, ghostBody, ghostArrow);

  // Placed structures container
  const structuresGroup = new THREE.Group();
  root.add(structuresGroup);

  // Selection ring
  const selectionRing = new THREE.Mesh(trackGeo(new THREE.RingGeometry(2.8, 3.35, 24)), selectRingMat);
  selectionRing.rotation.x = -Math.PI / 2;
  selectionRing.position.y = 0.16;
  selectionRing.visible = false;
  root.add(selectionRing);

  const placedMap = new Map<string, PlacedVisual>();
  let placedSignature = '';

  const tagOwner = (obj: THREE.Object3D, id: string) => {
    obj.traverse((child) => {
      child.userData.ewId = id;
    });
  };

  function buildMeshForKind(kind: EarthWarsStructureKind, level: number): {
    group: THREE.Group;
    turretHead?: THREE.Group;
    spinner?: THREE.Object3D;
    pulseMesh?: THREE.Mesh;
    muzzleHeight: number;
  } {
    const grp = new THREE.Group();
    const lvScale = 1 + Math.min(8, Math.max(0, level - 1)) * 0.045;
    let turretHead: THREE.Group | undefined;
    let spinner: THREE.Object3D | undefined;
    let pulseMesh: THREE.Mesh | undefined;
    let muzzleHeight = 3.2;

    // Armored plinth shared by all structures
    const plinth = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(5.1, 0.42, 5.1)), steelDark);
    plinth.position.y = 0.21;
    plinth.receiveShadow = true;
    grp.add(plinth);
    const rim = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(5.3, 0.14, 0.45)), hazardMat);
    rim.position.set(0, 0.34, -2.45);
    grp.add(rim);

    const addBox = (w: number, h: number, d: number, x: number, y: number, z: number, mat: THREE.Material, parent: THREE.Object3D = grp) => {
      const m = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(w, h, d)), mat);
      m.position.set(x, y, z);
      m.castShadow = !isSoftwareGl;
      m.receiveShadow = true;
      parent.add(m);
      return m;
    };

    if (kind === 'turret_laser') {
      const base = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(1.75, 2.15, 1.55, 8)), steelMid);
      base.position.y = 1.15;
      base.castShadow = !isSoftwareGl;
      grp.add(base);
      const collar = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(1.42, 0.14, 8, 16)), cyanGlow);
      collar.rotation.x = Math.PI / 2;
      collar.position.y = 1.98;
      grp.add(collar);

      turretHead = new THREE.Group();
      turretHead.position.set(0, 2.55, 0);
      addBox(2.0, 1.15, 2.3, 0, 0, 0, steelDark, turretHead);
      addBox(0.32, 0.32, 2.8, -0.58, 0.08, -1.9, steelLight, turretHead);
      addBox(0.32, 0.32, 2.8, 0.58, 0.08, -1.9, steelLight, turretHead);
      addBox(0.38, 0.38, 0.55, -0.58, 0.08, -3.25, cyanGlow, turretHead);
      addBox(0.38, 0.38, 0.55, 0.58, 0.08, -3.25, cyanGlow, turretHead);
      addBox(1.4, 0.24, 1.4, 0, 0.68, 0.1, cyanGlow, turretHead);
      grp.add(turretHead);
      muzzleHeight = 2.75 * lvScale;
    } else if (kind === 'turret_missile') {
      addBox(3.4, 1.65, 3.4, 0, 1.24, 0, steelMid);
      addBox(3.7, 0.26, 3.7, 0, 2.15, 0, hazardMat);

      turretHead = new THREE.Group();
      turretHead.position.set(0, 2.95, 0);
      addBox(2.5, 1.45, 2.0, 0, 0, 0.1, steelDark, turretHead);
      // Dual 3-tube missile pods
      for (const sx of [-1.45, 1.45]) {
        addBox(0.85, 1.2, 2.2, sx, 0.2, -0.35, steelLight, turretHead);
        for (const ty of [-0.26, 0.26]) {
          const cap = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.18, 0.18, 0.18, 8)), amberGlow);
          cap.rotation.x = Math.PI / 2;
          cap.position.set(sx, 0.2 + ty, -1.48);
          turretHead.add(cap);
        }
      }
      addBox(0.7, 0.45, 0.7, 0, 0.9, 0.2, amberGlow, turretHead);
      grp.add(turretHead);
      muzzleHeight = 3.25 * lvScale;
    } else if (kind === 'wall_block') {
      addBox(5.2, 2.8, 1.6, 0, 1.8, 0, steelDark);
      addBox(5.25, 0.42, 1.72, 0, 2.75, 0, hazardMat);
      addBox(4.8, 0.18, 1.8, 0, 1.35, 0, goldGlow);
      // Angled buttresses
      for (const sx of [-1.8, 0, 1.8]) {
        const b = addBox(0.55, 2.1, 2.1, sx, 1.25, -0.2, steelMid);
        b.rotation.x = 0.24;
      }
    } else if (kind === 'shield_gen') {
      const base = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(2.1, 2.45, 1.2, 8)), steelDark);
      base.position.y = 1.02;
      grp.add(base);
      const spire = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.45, 0.95, 3.3, 8)), steelLight);
      spire.position.y = 2.9;
      grp.add(spire);
      const core = new THREE.Mesh(trackGeo(new THREE.OctahedronGeometry(0.85, 0)), cyanGlow);
      core.position.y = 4.55;
      grp.add(core);
      spinner = core;

      const dome = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(3.45, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.55)), shieldDomeMat);
      dome.position.y = 0.35;
      grp.add(dome);
      const wire = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(3.49, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.55)), shieldWireMat);
      wire.position.y = 0.35;
      grp.add(wire);
      pulseMesh = dome;
    } else if (kind === 'repair_bay') {
      addBox(4.4, 0.35, 4.4, 0, 0.58, 0, steelMid);
      const pad = new THREE.Mesh(trackGeo(new THREE.RingGeometry(1.0, 1.85, 24)), greenGlow);
      pad.rotation.x = -Math.PI / 2;
      pad.position.y = 0.78;
      grp.add(pad);
      // Cross symbol
      addBox(1.8, 0.14, 0.48, 0, 0.78, 0, greenGlow);
      addBox(0.48, 0.14, 1.8, 0, 0.78, 0, greenGlow);
      // 4 repair gantry arms
      for (const [sx, sz] of [[-1.7, -1.7], [1.7, -1.7], [-1.7, 1.7], [1.7, 1.7]] as const) {
        addBox(0.42, 3.1, 0.42, sx, 2.0, sz, steelDark);
        addBox(0.54, 0.32, 0.54, sx, 3.55, sz, greenGlow);
      }
      const beacon = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.18, 0.18, 4.6, 8)), trackMat(new THREE.MeshBasicMaterial({ color: 0x41f09a, transparent: true, opacity: 0.35 })));
      beacon.position.y = 3.0;
      grp.add(beacon);
      pulseMesh = beacon;
    } else if (kind === 'extractor_alloy') {
      addBox(3.8, 1.8, 3.8, 0, 1.32, 0, steelMid);
      const silo1 = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.75, 0.85, 3.8, 12)), steelLight);
      silo1.position.set(-1.1, 2.35, -0.5);
      const silo2 = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.75, 0.85, 3.2, 12)), steelLight);
      silo2.position.set(1.1, 2.05, 0.5);
      grp.add(silo1, silo2);
      const ring = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(1.1, 0.14, 8, 20)), amberGlow);
      ring.rotation.x = Math.PI / 2;
      ring.position.set(0, 2.6, 0);
      grp.add(ring);
      const drill = new THREE.Group();
      drill.position.set(0, 3.1, -0.6);
      const shaft = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.32, 0.14, 2.2, 6)), amberGlow);
      drill.add(shaft);
      grp.add(drill);
      spinner = drill;
    } else if (kind === 'reactor_energy') {
      const base = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(2.0, 2.3, 1.0, 12)), steelDark);
      base.position.y = 0.9;
      grp.add(base);
      const core = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(1.05, 1.05, 3.4, 16)), cyanGlow);
      core.position.y = 2.7;
      grp.add(core);
      const coilGrp = new THREE.Group();
      coilGrp.position.y = 2.7;
      for (const ry of [-0.95, 0, 0.95]) {
        const torus = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(1.42, 0.16, 8, 20)), steelLight);
        torus.rotation.x = Math.PI / 2;
        torus.position.y = ry;
        coilGrp.add(torus);
      }
      grp.add(coilGrp);
      spinner = coilGrp;
      const cap = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(1.5, 1.8, 0.55, 12)), steelDark);
      cap.position.y = 4.65;
      grp.add(cap);
    } else {
      // hq_node
      addBox(4.3, 2.1, 4.3, 0, 1.48, 0, steelDark);
      addBox(3.4, 1.6, 3.4, 0, 3.1, 0, steelMid);
      addBox(3.6, 0.25, 3.6, 0, 3.95, 0, goldGlow);
      const dish = new THREE.Group();
      dish.position.set(0, 4.75, 0);
      const mast = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.18, 0.28, 1.2, 8)), steelLight);
      const bowl = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(1.15, 0.35, 0.55, 12)), goldGlow);
      bowl.position.set(0, 0.65, 0);
      bowl.rotation.x = 0.45;
      dish.add(mast, bowl);
      grp.add(dish);
      spinner = dish;
    }

    // Level indicator pips on plinth front
    const pips = Math.min(5, Math.max(1, Math.ceil(level / 2)));
    for (let i = 0; i < pips; i++) {
      const pip = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(0.55, 0.22, 0.22)),
        level >= 5 ? goldGlow : cyanGlow
      );
      pip.position.set((i - (pips - 1) / 2) * 0.78, 0.55, 2.55);
      grp.add(pip);
    }

    grp.scale.setScalar(lvScale);
    return { group: grp, turretHead, spinner, pulseMesh, muzzleHeight };
  }

  return {
    group: root,
    syncItems(items: CloudBaseItem[], selectedId: string | null) {
      const sig = items.map((i) => `${i.id}:${i.kind}:${i.gx}:${i.gz}:${i.level}:${i.rotSteps}`).join('|');
      if (sig !== placedSignature) {
        placedSignature = sig;
        for (const pv of placedMap.values()) {
          structuresGroup.remove(pv.group);
        }
        placedMap.clear();
        for (const item of items) {
          const kind = (EARTH_WARS_CATALOG_MAP[item.kind as EarthWarsStructureKind]
            ? item.kind
            : 'turret_laser') as EarthWarsStructureKind;
          const built = buildMeshForKind(kind, item.level);
          const [wx, wz] = gridToWorld(item.gx, item.gz);
          built.group.position.set(wx, 0, wz);
          built.group.rotation.y = (item.rotSteps % 4) * (Math.PI / 2);
          tagOwner(built.group, item.id);
          structuresGroup.add(built.group);
          placedMap.set(item.id, {
            item: { ...item, kind },
            group: built.group,
            turretHead: built.turretHead,
            spinner: built.spinner,
            pulseMesh: built.pulseMesh,
            cooldown: 0.4 + Math.random() * 0.8,
            muzzleHeight: built.muzzleHeight
          });
        }
      }
      if (selectedId && placedMap.has(selectedId)) {
        const pv = placedMap.get(selectedId)!;
        selectionRing.visible = true;
        selectionRing.position.set(pv.group.position.x, 0.16, pv.group.position.z);
      } else {
        selectionRing.visible = false;
      }
    },
    setBuildMode(active: boolean) {
      gridOverlay.visible = active;
      if (!active) ghostGroup.visible = false;
    },
    setGhost(kind, gx, gz, rotSteps, valid) {
      if (!kind) {
        ghostGroup.visible = false;
        return;
      }
      ghostGroup.visible = true;
      const [wx, wz] = gridToWorld(gx, gz);
      ghostGroup.position.set(wx, 0, wz);
      ghostGroup.rotation.y = (rotSteps % 4) * (Math.PI / 2);
      const mat = valid ? ghostValidMat : ghostInvalidMat;
      ghostBase.material = mat;
      ghostBody.material = mat;
      ghostArrow.material = mat;
    },
    update(time, dt, opts) {
      const tmpFrom = new THREE.Vector3();
      for (const pv of placedMap.values()) {
        if (pv.spinner) {
          pv.spinner.rotation.y += dt * (pv.item.kind === 'extractor_alloy' ? 2.4 : 0.9);
        }
        if (pv.pulseMesh) {
          const s = 1 + Math.sin(time * 2.8) * 0.04;
          pv.pulseMesh.scale.set(s, s, s);
        }
        if (pv.turretHead && (pv.item.kind === 'turret_laser' || pv.item.kind === 'turret_missile')) {
          const entry = EARTH_WARS_CATALOG_MAP[pv.item.kind];
          const maxRange = entry.range || 75;
          let nearest: THREE.Vector3 | null = null;
          let nearestDistSq = maxRange * maxRange;
          for (const t of opts.targetPositions) {
            const dx = t.x - pv.group.position.x;
            const dz = t.z - pv.group.position.z;
            const dSq = dx * dx + dz * dz;
            if (dSq < nearestDistSq) {
              nearestDistSq = dSq;
              nearest = t;
            }
          }
          if (nearest) {
            const worldYaw = Math.atan2(pv.group.position.x - nearest.x, pv.group.position.z - nearest.z);
            const localYaw = worldYaw - pv.group.rotation.y;
            pv.turretHead.rotation.y = THREE.MathUtils.lerp(pv.turretHead.rotation.y, localYaw, Math.min(1, dt * 6));
            pv.cooldown -= dt;
            if (opts.inCombat && pv.cooldown <= 0 && opts.onTurretFire) {
              pv.cooldown = pv.item.kind === 'turret_laser' ? 1.15 : 2.35;
              tmpFrom.set(pv.group.position.x, pv.muzzleHeight, pv.group.position.z);
              opts.onTurretFire(tmpFrom.clone(), nearest.clone().add(new THREE.Vector3(0, 3.2, 0)), pv.item.kind, pv.item.level);
            }
          } else {
            pv.turretHead.rotation.y = Math.sin(time * 0.55 + pv.group.position.x) * 0.55;
            pv.cooldown = Math.max(0.2, pv.cooldown - dt * 0.5);
          }
        }
      }
      if (selectionRing.visible) {
        const s = 1 + Math.sin(time * 5.2) * 0.06;
        selectionRing.scale.set(s, s, 1);
      }
    },
    pickGridCell(raycaster: THREE.Raycaster): [number, number] | null {
      const hits = raycaster.intersectObject(rayPlane, false);
      if (!hits.length) return null;
      const pt = hits[0].point;
      const [gx, gz] = worldToGrid(pt.x, pt.z);
      if (!isValidBuildCell(gx, gz)) return null;
      return [gx, gz];
    },
    pickStructureId(raycaster: THREE.Raycaster): string | null {
      const hits = raycaster.intersectObjects(structuresGroup.children, true);
      for (const h of hits) {
        const id = h.object.userData?.ewId as string | undefined;
        if (id) return id;
      }
      return null;
    },
    dispose() {
      scene.remove(root);
      for (const g of geometries) g.dispose();
      for (const m of materials) m.dispose();
    }
  };
}
