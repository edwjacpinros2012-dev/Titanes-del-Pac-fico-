import * as THREE from 'three';
import type { MaterialLibrary } from './materials';
import type { BuildingId } from './shatterdomeWorld';

export type BasePanelTarget =
  | 'missions'
  | 'hangar'
  | 'base'
  | 'build'
  | 'upgrades'
  | 'shop'
  | 'alliance';

export interface BaseInteractableZone {
  id: string;
  label: string;
  prompt: string;
  panel: BasePanelTarget;
  subTab?: string;
  position: THREE.Vector3;
  radius: number;
}

export interface BuildingObstacleBox {
  id: string;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

export interface ConstructionSiteVisual {
  siteGroup: THREE.Group;
  stakeCorners: THREE.Group;
  phase1Prep: THREE.Group;
  phase2Slab: THREE.Mesh;
  phase3Frame: THREE.Group;
  phase4Walls: THREE.Group;
  phase5Tech: THREE.Group;
  phase6Trim: THREE.Group;
  phase7Pulse: THREE.Mesh;
}

export interface FacilityAnimations {
  vtolRotor: THREE.Group | null;
  turretHeads: THREE.Group[];
  radarDishes: THREE.Group[];
  watchBeams: THREE.Group[];
  reactorRings: THREE.Mesh[];
  shopShowcaseMeshes: THREE.Object3D[];
  harborVessels: THREE.Group[];
  bioCore: THREE.Mesh | null;
  tracerBolts: Array<{ mesh: THREE.Mesh; vel: THREE.Vector3; life: number }>;
  interactColliders: THREE.Mesh[];
  shopCompactGrp: THREE.Group;
  shopExpandedGrp: THREE.Group;
  hangar2ActiveMeshes: THREE.Group;
  hangar2StubMeshes: THREE.Group;
  seaDefenseUpgrades: THREE.Group;
  constructionSites: Partial<Record<BuildingId, ConstructionSiteVisual>>;
}

export function createBaseFacilities(
  root: THREE.Group,
  lib: MaterialLibrary,
  isSoftwareGl: boolean,
  trackGeo: <T extends THREE.BufferGeometry>(g: T) => T,
  trackMat: <T extends THREE.Material>(m: T) => T
): {
  buildingGroups: Record<string, THREE.Group>;
  buildingPositions: Record<string, THREE.Vector3>;
  interactables: BaseInteractableZone[];
  obstacles: BuildingObstacleBox[];
  anim: FacilityAnimations;
} {
  const steelDark = lib.armorPlate(0x16242f, 0.5, 0.74);
  const steelMid = lib.armorPlate(0x274154, 0.44, 0.76);
  const scaffoldMat = lib.armorPlate(0xd99b2e, 0.55, 0.55);
  const concreteMat = lib.concreteWall(0x1c2730);
  const gravelMat = lib.armorPlate(0x2d3238, 0.92, 0.08);
  const hazardMat = lib.hazardStripe();
  const cyanGlow = lib.emissiveGlow(0x45e8ff, 2.3);
  const amberGlow = lib.emissiveGlow(0xff9238, 2.15);
  const crimsonGlow = lib.emissiveGlow(0xff3b28, 2.4);
  const emeraldGlow = lib.emissiveGlow(0x3ce8a4, 2.0);
  const glassMat = lib.glassShowcase(isSoftwareGl);
  const colliderMat = trackMat(new THREE.MeshBasicMaterial({ visible: false }));

  const buildingGroups: Record<string, THREE.Group> = {};
  const buildingPositions: Record<string, THREE.Vector3> = {};
  const interactables: BaseInteractableZone[] = [];
  const obstacles: BuildingObstacleBox[] = [];
  const interactColliders: THREE.Mesh[] = [];
  const constructionSites: Partial<Record<BuildingId, ConstructionSiteVisual>> = {};

  const turretHeads: THREE.Group[] = [];
  const radarDishes: THREE.Group[] = [];
  const watchBeams: THREE.Group[] = [];
  const reactorRings: THREE.Mesh[] = [];
  const shopShowcaseMeshes: THREE.Object3D[] = [];
  const harborVessels: THREE.Group[] = [];
  let vtolRotor: THREE.Group | null = null;
  let bioCore: THREE.Mesh | null = null;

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

  const addSign = (parent: THREE.Object3D, label: string, y: number, w = 5.4) => {
    const c = document.createElement('canvas');
    c.width = 340;
    c.height = 72;
    const ctx = c.getContext('2d');
    if (!ctx) return;
    ctx.fillStyle = 'rgba(5, 17, 27, 0.88)';
    ctx.fillRect(0, 0, 340, 72);
    ctx.strokeStyle = '#4be2ff';
    ctx.lineWidth = 3;
    ctx.strokeRect(3, 3, 334, 66);
    ctx.fillStyle = '#e5fbff';
    ctx.font = 'bold 20px Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(label, 170, 44);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    const sprite = new THREE.Sprite(trackMat(new THREE.SpriteMaterial({ map: tex, transparent: true })));
    sprite.position.set(0, y, 0);
    sprite.scale.set(w, w * 0.22, 1);
    parent.add(sprite);
  };

  const registerBoxCollider = (id: string, cx: number, cz: number, hw: number, hd: number) => {
    obstacles.push({ id, minX: cx - hw, maxX: cx + hw, minZ: cz - hd, maxZ: cz + hd });
  };

  const addClickCollider = (parent: THREE.Object3D, zoneId: string, panel: BasePanelTarget, label: string, subTab?: string) => {
    const hit = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(7.5, 6.5, 7.5)), colliderMat);
    hit.position.set(0, 3.2, 0);
    hit.userData.facilityId = zoneId;
    hit.userData.panel = panel;
    hit.userData.label = label;
    if (subTab) hit.userData.subTab = subTab;
    parent.add(hit);
    interactColliders.push(hit);
  };

  const createConstructionSite = (pos: [number, number, number], label: string): ConstructionSiteVisual => {
    const siteGroup = new THREE.Group();
    siteGroup.position.set(...pos);
    root.add(siteGroup);

    // Idle solar markers when building is level 0
    const stakeCorners = new THREE.Group();
    for (const sx of [-2.8, 2.8]) {
      for (const sz of [-2.6, 2.6]) {
        mkBox(stakeCorners, [0.22, 1.1, 0.22], [sx, 0.55, sz], steelDark, undefined, false);
        mkBox(stakeCorners, [0.3, 0.22, 0.3], [sx, 1.15, sz], amberGlow, undefined, false);
      }
    }
    mkBox(stakeCorners, [5.6, 0.08, 5.2], [0, 0.04, 0], gravelMat, undefined, false);
    addSign(stakeCorners, `SOLAR: ${label}`, 2.6, 4.6);
    siteGroup.add(stakeCorners);

    // Phase 1: Terrain prep & warning cones
    const phase1Prep = new THREE.Group();
    mkBox(phase1Prep, [6.2, 0.14, 5.6], [0, 0.07, 0], gravelMat, undefined, false);
    for (const cx of [-2.9, 2.9]) {
      mkBox(phase1Prep, [0.45, 0.35, 0.45], [cx, 0.3, -2.5], amberGlow, undefined, false);
      mkBox(phase1Prep, [0.45, 0.35, 0.45], [cx, 0.3, 2.5], amberGlow, undefined, false);
    }
    phase1Prep.visible = false;
    siteGroup.add(phase1Prep);

    // Phase 2: Concrete foundation slab
    const phase2Slab = mkBox(siteGroup, [6.4, 0.52, 5.8], [0, 0.26, 0], concreteMat);
    phase2Slab.visible = false;

    // Phase 3: Steel structural frame & yellow scaffolding
    const phase3Frame = new THREE.Group();
    for (const sx of [-2.4, 2.4]) {
      for (const sz of [-2.1, 2.1]) {
        mkBox(phase3Frame, [0.32, 4.2, 0.32], [sx, 2.4, sz], scaffoldMat);
      }
    }
    mkBox(phase3Frame, [5.2, 0.28, 0.28], [0, 4.5, -2.1], steelMid);
    mkBox(phase3Frame, [5.2, 0.28, 0.28], [0, 4.5, 2.1], steelMid);
    mkBox(phase3Frame, [0.28, 0.28, 4.5], [-2.4, 4.5, 0], steelMid);
    mkBox(phase3Frame, [0.28, 0.28, 4.5], [2.4, 4.5, 0], steelMid);
    phase3Frame.visible = false;
    siteGroup.add(phase3Frame);

    // Phase 4: Armored walls & roof deck
    const phase4Walls = new THREE.Group();
    mkBox(phase4Walls, [4.9, 3.6, 4.3], [0, 2.3, 0], steelMid);
    mkBox(phase4Walls, [5.3, 0.42, 4.7], [0, 4.35, 0], steelDark);
    phase4Walls.visible = false;
    siteGroup.add(phase4Walls);

    // Phase 5: Tech conduits & cyan power coils
    const phase5Tech = new THREE.Group();
    mkBox(phase5Tech, [1.2, 1.4, 1.2], [0, 5.0, 0], cyanGlow, undefined, false);
    mkBox(phase5Tech, [5.1, 0.22, 0.26], [0, 3.3, 2.24], cyanGlow, undefined, false);
    phase5Tech.visible = false;
    siteGroup.add(phase5Tech);

    // Phase 6: Finishing hazard trim & floodlights
    const phase6Trim = new THREE.Group();
    mkBox(phase6Trim, [5.4, 0.24, 5.0], [0, 0.62, 0], hazardMat, undefined, false);
    mkBox(phase6Trim, [0.55, 0.4, 0.55], [-2.2, 4.8, 1.8], amberGlow, undefined, false);
    mkBox(phase6Trim, [0.55, 0.4, 0.55], [2.2, 4.8, 1.8], amberGlow, undefined, false);
    phase6Trim.visible = false;
    siteGroup.add(phase6Trim);

    // Phase 7: Activation pulse ring
    const phase7Pulse = new THREE.Mesh(
      trackGeo(new THREE.TorusGeometry(3.4, 0.16, 8, 28)),
      cyanGlow
    );
    phase7Pulse.rotation.x = Math.PI / 2;
    phase7Pulse.position.set(0, 1.2, 0);
    phase7Pulse.visible = false;
    siteGroup.add(phase7Pulse);

    return {
      siteGroup,
      stakeCorners,
      phase1Prep,
      phase2Slab,
      phase3Frame,
      phase4Walls,
      phase5Tech,
      phase6Trim,
      phase7Pulse
    };
  };

  // --- A. Physical 3D Tienda Militar PPDC (Evolving from Nv.1 Booth -> Nv.3 Showroom at x=-16.5, z=1.0) ---
  const shopGrp = new THREE.Group();
  shopGrp.position.set(-16.5, 0, 1.0);
  root.add(shopGrp);
  buildingGroups.shop3d = shopGrp;
  buildingPositions.shop3d = new THREE.Vector3(-16.5, 0, 1.0);
  registerBoxCollider('shop3d', -18.3, 1.0, 2.8, 5.4);

  const shopCompactGrp = new THREE.Group();
  mkBox(shopCompactGrp, [6.4, 0.24, 6.2], [0, 0.12, 0], steelDark, undefined, false);
  mkBox(shopCompactGrp, [6.6, 0.36, 6.4], [0, 3.6, 0], steelMid);
  mkBox(shopCompactGrp, [0.35, 3.4, 6.2], [-3.0, 1.8, 0], steelDark);
  mkBox(shopCompactGrp, [1.0, 1.05, 3.4], [-1.6, 0.65, 0], steelMid);
  mkBox(shopCompactGrp, [1.1, 0.1, 3.5], [-1.6, 1.2, 0], amberGlow, undefined, false);
  mkBox(shopCompactGrp, [0.22, 0.7, 6.0], [3.1, 3.1, 0], amberGlow, undefined, false);
  addSign(shopCompactGrp, 'PUESTO SUMINISTROS NV.1', 5.2, 5.2);
  shopGrp.add(shopCompactGrp);

  const shopExpandedGrp = new THREE.Group();
  mkBox(shopExpandedGrp, [9.2, 0.28, 10.6], [0, 0.14, 0], steelDark, undefined, false);
  mkBox(shopExpandedGrp, [9.6, 0.5, 11.0], [0, 5.2, 0], steelMid);
  mkBox(shopExpandedGrp, [0.45, 5.0, 10.4], [-4.4, 2.6, 0], steelDark);
  mkBox(shopExpandedGrp, [9.0, 5.0, 0.45], [0, 2.6, -5.1], steelDark);
  mkBox(shopExpandedGrp, [9.0, 5.0, 0.45], [0, 2.6, 5.1], steelDark);
  mkBox(shopExpandedGrp, [0.22, 1.4, 10.6], [4.5, 4.4, 0], amberGlow, undefined, false);
  const shopHoloSign = new THREE.Mesh(
    trackGeo(new THREE.PlaneGeometry(7.2, 2.0)),
    lib.volumetricHolo(0x4be8ff, 'TIENDA MILITAR PPDC', 'EQUIPO JAEGER Y SUMINISTROS')
  );
  shopHoloSign.position.set(4.75, 6.45, 0);
  shopHoloSign.rotation.y = Math.PI / 2;
  shopExpandedGrp.add(shopHoloSign);
  addSign(shopExpandedGrp, 'TIENDA MILITAR PPDC', 8.2, 6.2);
  mkBox(shopExpandedGrp, [1.1, 1.15, 4.4], [-1.8, 0.68, 0], steelMid);
  mkBox(shopExpandedGrp, [1.22, 0.12, 4.5], [-1.8, 1.28, 0], cyanGlow, undefined, false);
  for (const rz of [-3.6, 3.6]) {
    mkBox(shopExpandedGrp, [4.5, 2.6, 0.55], [-0.4, 1.4, rz], steelMid);
    mkBox(shopExpandedGrp, [1.4, 0.9, 0.4], [-0.8, 1.6, rz + (rz < 0 ? 0.35 : -0.35)], amberGlow, undefined, false);
  }
  shopGrp.add(shopExpandedGrp);

  // 6 Rotating 3D Showcase Product Pedestals (always visible inside Shop)
  const prodPositions: Array<[number, number, number]> = [
    [1.4, 0, -2.5],
    [1.4, 0, 0],
    [1.4, 0, 2.5],
    [2.9, 0, -2.5],
    [2.9, 0, 0],
    [2.9, 0, 2.5]
  ];
  prodPositions.forEach(([px, py, pz], idx) => {
    mkBox(shopGrp, [0.92, 0.96, 0.92], [px, py + 0.5, pz], steelDark);
    const glassCase = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.86, 1.0, 0.86)), glassMat);
    glassCase.position.set(px, py + 1.54, pz);
    shopGrp.add(glassCase);

    let prop: THREE.Mesh;
    if (idx === 0) {
      prop = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(0.26, 0.09, 8, 16)), cyanGlow);
    } else if (idx === 1) {
      prop = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.48, 0.54, 0.16)), lib.armorPlate(0x88b4cc, 0.25, 0.9));
    } else if (idx === 2) {
      prop = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.14, 0.18, 0.62, 10)), amberGlow);
    } else if (idx === 3) {
      prop = new THREE.Mesh(trackGeo(new THREE.OctahedronGeometry(0.28, 0)), cyanGlow);
    } else if (idx === 4) {
      prop = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.5, 0.34, 0.36)), emeraldGlow);
    } else {
      prop = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(0.26, 0.58, 6)), amberGlow);
    }
    prop.position.set(px, py + 1.54, pz);
    shopGrp.add(prop);
    shopShowcaseMeshes.push(prop);
  });

  if (!isSoftwareGl) {
    const shopLight = new THREE.PointLight(0xffb466, 18, 22, 1.4);
    shopLight.position.set(1.2, 4.3, 0);
    shopGrp.add(shopLight);
  }

  addClickCollider(shopGrp, 'shop3d', 'shop', 'Tienda Militar PPDC');
  interactables.push({
    id: 'shop3d',
    label: 'Tienda Militar PPDC (3D)',
    prompt: 'Hablar con Kael Vance e inspeccionar productos 3D',
    panel: 'shop',
    subTab: 'store3d',
    position: new THREE.Vector3(-11.8, 0, 1.0),
    radius: 6.8
  });

  // --- B. Modular PPDC Facilities (15 Build-Driven Structures + 7-Phase Construction Sites) ---
  const specs: Array<{
    id: string;
    pos: [number, number, number];
    color: number;
    label: string;
    panel: BasePanelTarget;
    subTab?: string;
    size: [number, number];
    hasSite?: BuildingId;
  }> = [
    { id: 'command', pos: [-26, 0, 22], color: 0x2f5166, label: 'CENTRO DE MANDO', panel: 'missions', size: [4.2, 4.2], hasSite: 'command' },
    { id: 'research', pos: [-26, 0, 8], color: 0x2d4f6e, label: 'LABORATORIO KAIJU', panel: 'upgrades', subTab: 'tech', size: [4.0, 4.0], hasSite: 'research' },
    { id: 'medical', pos: [-26, 0, -5], color: 0x336070, label: 'CENTRO MÉDICO', panel: 'base', size: [4.0, 4.0], hasSite: 'medical' },
    { id: 'academy', pos: [-44, 0, 15], color: 0x315972, label: 'ACADEMIA PILOTOS', panel: 'upgrades', subTab: 'pilots', size: [4.2, 4.2], hasSite: 'academy' },
    { id: 'canteen', pos: [-44, 0, 2], color: 0x4b5c63, label: 'COMEDOR PPDC', panel: 'base', size: [4.0, 3.8], hasSite: 'canteen' },
    { id: 'dorms', pos: [-44, 0, 31], color: 0x355066, label: 'DORMITORIOS', panel: 'upgrades', subTab: 'pilots', size: [5.4, 4.8], hasSite: 'dorms' },
    { id: 'port', pos: [-43, 0, -13], color: 0x455f6e, label: 'PUERTO Y MUELLES', panel: 'shop', subTab: 'market', size: [4.4, 4.2], hasSite: 'port' },
    { id: 'reactor', pos: [26, 0, 22], color: 0x266575, label: 'REACTOR ARC', panel: 'base', size: [4.0, 4.0], hasSite: 'reactor' },
    { id: 'workshop', pos: [26, 0, 8], color: 0x355060, label: 'TALLER MECÁNICO', panel: 'build', size: [4.0, 4.0], hasSite: 'workshop' },
    { id: 'warehouse', pos: [26, 0, -5], color: 0x455966, label: 'ALMACÉN Y SILOS', panel: 'shop', subTab: 'market', size: [4.2, 4.0], hasSite: 'warehouse' },
    { id: 'comms', pos: [44, 0, 15], color: 0x2f6478, label: 'COMUNICACIONES', panel: 'alliance', size: [3.8, 3.8], hasSite: 'comms' },
    { id: 'construction', pos: [44, 0, 1], color: 0x615035, label: 'CONSTRUCCIÓN BOTS', panel: 'build', size: [4.0, 4.0], hasSite: 'construction' },
    { id: 'training', pos: [44, 0, -11], color: 0x495b6e, label: 'ENTRENAMIENTO', panel: 'upgrades', subTab: 'combat', size: [4.2, 4.0], hasSite: 'training' },
    { id: 'sonar', pos: [-35, 0, -14], color: 0x255e72, label: 'SONAR ABISAL', panel: 'build', size: [3.8, 3.8], hasSite: 'sonar' },
    { id: 'refinery', pos: [34, 0, 8], color: 0x5c4b2f, label: 'REFINERÍA BIOMASA', panel: 'build', size: [4.0, 4.0], hasSite: 'refinery' },
    { id: 'artillery', pos: [33, 0, -14], color: 0x3b596d, label: 'BATERÍA PLASMA', panel: 'build', size: [3.8, 3.8], hasSite: 'artillery' },
    { id: 'defense', pos: [-21, 0, -14], color: 0x3c586b, label: 'ARTILLERÍA COSTERA', panel: 'upgrades', size: [3.4, 3.4] },
    { id: 'defense_east', pos: [21, 0, -14], color: 0x3c586b, label: 'ARTILLERÍA ESTE', panel: 'upgrades', size: [3.4, 3.4] },
    { id: 'evacuation', pos: [14, 0, -13], color: 0x6f5b43, label: 'HELIPUERTO VTOL', panel: 'missions', size: [3.5, 3.5] }
  ];

  for (const spec of specs) {
    const grp = new THREE.Group();
    grp.position.set(...spec.pos);
    root.add(grp);
    buildingGroups[spec.id] = grp;
    if (spec.id !== 'defense_east') {
      buildingPositions[spec.id] = new THREE.Vector3(...spec.pos);
    }
    registerBoxCollider(spec.id, spec.pos[0], spec.pos[2], spec.size[0], spec.size[1]);
    addClickCollider(grp, spec.id, spec.panel, spec.label, spec.subTab);
    interactables.push({
      id: spec.id,
      label: spec.label,
      prompt: `Acceder a ${spec.label}`,
      panel: spec.panel,
      subTab: spec.subTab,
      position: new THREE.Vector3(spec.pos[0], 0, spec.pos[2]),
      radius: 7.4
    });

    if (spec.hasSite) {
      constructionSites[spec.hasSite] = createConstructionSite(spec.pos, spec.label);
    }

    const mat = lib.armorPlate(spec.color, 0.46, 0.68);

    if (spec.id === 'defense' || spec.id === 'defense_east' || spec.id === 'artillery') {
      mkBox(grp, [5.8, 2.2, 5.8], [0, 1.1, 0], concreteMat);
      const turretHead = new THREE.Group();
      turretHead.position.set(0, 2.8, 0);
      mkBox(turretHead, [3.6, 1.5, 3.8], [0, 0, 0], mat);
      for (const xOff of [-0.74, 0.74]) {
        mkBox(turretHead, [0.46, 0.46, 4.9], [xOff, 0.25, -2.5], steelDark, [-0.12, 0, 0]);
        mkBox(turretHead, [0.22, 0.22, 0.65], [xOff, 0.56, -4.95], spec.id === 'artillery' ? amberGlow : cyanGlow, [-0.12, 0, 0], false);
      }
      mkBox(turretHead, [0.44, 0.34, 0.44], [0, 0.96, 0], spec.id === 'artillery' ? cyanGlow : amberGlow, undefined, false);
      grp.add(turretHead);
      turretHeads.push(turretHead);
    } else if (spec.id === 'sonar') {
      mkBox(grp, [6.2, 0.5, 6.2], [0, 0.25, 0], steelDark);
      const tower = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(1.1, 1.65, 5.4, 12)), mat);
      tower.position.set(0, 2.95, 0);
      grp.add(tower);
      const sonarRing = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(1.8, 0.14, 8, 22)), cyanGlow);
      sonarRing.rotation.x = Math.PI / 2;
      sonarRing.position.set(0, 5.0, 0);
      grp.add(sonarRing);
      reactorRings.push(sonarRing);
      const dish = new THREE.Group();
      dish.position.set(0, 6.4, 0);
      mkBox(dish, [3.2, 0.4, 0.36], [0, 0, 0], cyanGlow, undefined, false);
      mkBox(dish, [0.4, 1.1, 0.4], [0, -0.45, 0], steelMid, undefined, false);
      grp.add(dish);
      radarDishes.push(dish);
    } else if (spec.id === 'refinery') {
      mkBox(grp, [6.6, 0.45, 6.4], [0, 0.22, 0], concreteMat);
      for (const tx of [-1.5, 1.5]) {
        const tank = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(1.05, 1.05, 3.8, 12)), mat);
        tank.position.set(tx, 2.1, -0.5);
        grp.add(tank);
        const cap = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(1.08, 0.12, 8, 18)), amberGlow);
        cap.rotation.x = Math.PI / 2;
        cap.position.set(tx, 3.5, -0.5);
        grp.add(cap);
      }
      mkBox(grp, [4.6, 0.45, 0.55], [0, 2.7, 1.2], amberGlow, undefined, false);
      mkBox(grp, [1.8, 2.6, 1.8], [0, 1.5, 1.4], steelMid);
    } else if (spec.id === 'evacuation') {
      mkBox(grp, [6.6, 0.6, 6.6], [0, 0.3, 0], concreteMat);
      mkBox(grp, [6.0, 0.14, 6.0], [0, 0.65, 0], hazardMat, undefined, false);
      mkBox(grp, [2.1, 1.6, 2.1], [-2.2, 1.1, 2.2], mat);
      mkBox(grp, [0.35, 0.25, 0.35], [-2.2, 2.05, 2.2], cyanGlow, undefined, false);

      const vtol = new THREE.Group();
      vtol.position.set(0.4, 1.25, -0.3);
      vtol.rotation.y = 0.5;
      mkBox(vtol, [1.1, 0.9, 2.9], [0, 0, 0], steelMid);
      mkBox(vtol, [0.32, 0.35, 2.2], [0, 0.15, 2.1], steelDark);
      mkBox(vtol, [2.8, 0.22, 0.65], [0, 0.32, -0.15], mat);
      mkBox(vtol, [0.7, 0.35, 0.6], [0, 0.1, -1.35], cyanGlow, undefined, false);
      vtolRotor = new THREE.Group();
      vtolRotor.position.set(0, 0.65, -0.1);
      mkBox(vtolRotor, [3.8, 0.06, 0.18], [0, 0, 0], steelDark, undefined, false);
      mkBox(vtolRotor, [0.18, 0.06, 3.8], [0, 0, 0], steelDark, undefined, false);
      vtol.add(vtolRotor);
      grp.add(vtol);
    } else if (spec.id === 'medical') {
      mkBox(grp, [6.2, 0.5, 6.2], [0, 0.25, 0], steelDark);
      const dome = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(2.5, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.55)), mat);
      dome.position.set(0, 0.45, 0);
      const domeRing = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(2.5, 0.14, 8, 22)), emeraldGlow);
      domeRing.rotation.x = Math.PI / 2;
      domeRing.position.set(0, 0.55, 0);
      mkBox(grp, [1.6, 0.28, 0.42], [0, 2.95, 0], emeraldGlow, undefined, false);
      mkBox(grp, [0.42, 0.28, 1.6], [0, 2.95, 0], emeraldGlow, undefined, false);
      grp.add(dome, domeRing);
    } else if (spec.id === 'research') {
      mkBox(grp, [6.4, 0.5, 6.4], [0, 0.25, 0], steelDark);
      mkBox(grp, [5.4, 3.6, 1.6], [0, 2.2, -1.6], mat);
      const bioTank = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(1.5, 1.5, 3.8, 16)), glassMat);
      bioTank.position.set(0, 2.4, 1.1);
      bioCore = new THREE.Mesh(trackGeo(new THREE.OctahedronGeometry(0.75, 1)), cyanGlow);
      bioCore.position.set(0, 2.5, 1.1);
      mkBox(grp, [3.6, 0.4, 3.6], [0, 4.4, 1.1], steelMid);
      grp.add(bioTank, bioCore);
    } else if (spec.id === 'reactor') {
      mkBox(grp, [6.4, 0.5, 6.4], [0, 0.25, 0], steelDark);
      const coreCyl = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(1.35, 1.7, 5.6, 14)), mat);
      coreCyl.position.set(0, 2.9, 0);
      grp.add(coreCyl);
      const ring = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(1.68, 0.18, 8, 24)), cyanGlow);
      ring.rotation.x = Math.PI / 2;
      ring.position.set(0, 4.2, 0);
      grp.add(ring);
      reactorRings.push(ring);
    } else if (spec.id === 'command') {
      mkBox(grp, [7.2, 0.5, 6.6], [0, 0.25, 0], steelDark);
      mkBox(grp, [5.8, 4.4, 4.8], [0, 2.5, 0], mat);
      mkBox(grp, [6.2, 1.3, 3.4], [0, 5.3, 0.4], steelMid);
      mkBox(grp, [5.2, 0.7, 0.2], [0, 5.3, 2.15], cyanGlow, undefined, false);
      const dish = new THREE.Group();
      dish.position.set(0, 6.3, -0.8);
      mkBox(dish, [2.4, 0.35, 0.45], [0, 0.3, 0], steelMid);
      mkBox(dish, [0.3, 0.8, 0.3], [0, 0, 0], cyanGlow, undefined, false);
      grp.add(dish);
      radarDishes.push(dish);
    } else if (spec.id === 'comms') {
      mkBox(grp, [5.4, 0.45, 5.4], [0, 0.22, 0], steelDark);
      mkBox(grp, [2.9, 4.6, 2.9], [0, 2.5, 0], mat);
      mkBox(grp, [0.24, 4.8, 0.24], [0, 7.0, 0], steelMid, undefined, false);
      const dish = new THREE.Group();
      dish.position.set(0, 8.6, 0);
      mkBox(dish, [2.6, 0.26, 0.3], [0, 0, 0], cyanGlow, undefined, false);
      grp.add(dish);
      radarDishes.push(dish);
    } else if (spec.id === 'warehouse') {
      mkBox(grp, [6.8, 0.35, 6.4], [0, 0.18, 0], steelDark);
      mkBox(grp, [2.4, 2.1, 4.6], [-1.5, 1.2, 0], lib.armorPlate(0x883b2c, 0.6, 0.3));
      mkBox(grp, [2.4, 2.1, 4.6], [1.5, 1.2, 0], lib.armorPlate(0x285f78, 0.6, 0.3));
      mkBox(grp, [2.2, 1.8, 4.2], [0, 3.1, 0], lib.armorPlate(0xc27b2b, 0.55, 0.3));
    } else if (spec.id === 'port') {
      mkBox(grp, [7.6, 0.5, 6.8], [0, 0.25, 0], concreteMat);
      mkBox(grp, [4.6, 3.2, 4.0], [0.8, 1.8, 0.8], mat);
      // Port gantry crane + sea pier jetty extending into water
      mkBox(grp, [0.7, 8.2, 0.7], [-2.4, 4.1, -1.6], lib.armorPlate(0xc95f24, 0.5, 0.6));
      mkBox(grp, [5.8, 0.6, 0.6], [-2.4, 7.9, -3.4], lib.armorPlate(0xc95f24, 0.5, 0.6), [0.18, 0, 0]);
      mkBox(grp, [4.2, 0.6, 12.0], [0, -0.35, -11.5], concreteMat, undefined, false);
      mkBox(grp, [4.3, 0.15, 0.4], [0, 0.05, -17.3], amberGlow, undefined, false);
    } else if (spec.id === 'dorms') {
      mkBox(grp, [10.4, 0.4, 8.6], [0, 0.2, 0], concreteMat);
      mkBox(grp, [9.2, 5.8, 7.0], [0, 3.1, 0], mat);
      for (const wy of [2.0, 4.1]) {
        mkBox(grp, [7.6, 0.65, 7.2], [0, wy, 0], amberGlow, undefined, false);
      }
      mkBox(grp, [5.0, 2.2, 2.0], [0, 1.3, -3.9], glassMat);
    } else if (spec.id === 'canteen') {
      mkBox(grp, [7.4, 0.35, 6.6], [0, 0.18, 0], concreteMat);
      mkBox(grp, [6.2, 3.4, 4.4], [-0.4, 1.9, -0.6], mat);
      mkBox(grp, [5.4, 1.8, 0.22], [-0.4, 1.8, 1.65], glassMat);
      mkBox(grp, [5.8, 0.22, 0.45], [-0.4, 3.4, 1.75], amberGlow, undefined, false);
      // Outdoor dining benches & tables for NPC sitting routines
      for (const tx of [-1.8, 1.4]) {
        mkBox(grp, [1.6, 0.16, 1.0], [tx, 0.85, 2.55], steelMid, undefined, false);
        mkBox(grp, [1.5, 0.12, 0.4], [tx, 0.48, 1.95], steelDark, undefined, false);
        mkBox(grp, [1.5, 0.12, 0.4], [tx, 0.48, 3.15], steelDark, undefined, false);
      }
    } else if (spec.id === 'training') {
      mkBox(grp, [7.6, 0.4, 7.0], [0, 0.2, 0], steelDark);
      mkBox(grp, [6.2, 0.35, 5.4], [0, 0.55, 0], hazardMat, undefined, false);
      mkBox(grp, [5.6, 3.8, 2.4], [0, 2.4, -1.6], mat);
      const holoDummy = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.65, 0.8, 2.6, 12)), cyanGlow);
      holoDummy.position.set(0, 2.0, 1.35);
      grp.add(holoDummy);
    } else {
      mkBox(grp, [6.0, 0.45, 5.4], [0, 0.22, 0], steelDark);
      mkBox(grp, [4.6, 3.8, 4.0], [0, 2.2, 0], mat);
      mkBox(grp, [4.9, 0.38, 4.3], [0, 4.2, 0], steelMid);
      mkBox(grp, [0.42, 0.5, 0.42], [0, 4.65, 0], amberGlow, undefined, false);
    }

    addSign(grp, spec.label, spec.id === 'comms' ? 10.0 : spec.id === 'dorms' ? 7.2 : 6.4, 4.8);
  }

  // --- C. Secondary Hangar Bay 02 (Unlocks at Base Level >= 5 or Hangar >= 3) ---
  const hangar2 = new THREE.Group();
  hangar2.position.set(44, 0, 31);
  root.add(hangar2);
  buildingGroups.hangar2 = hangar2;
  registerBoxCollider('hangar2', 44, 31, 6.2, 5.8);

  const hangar2StubMeshes = new THREE.Group();
  mkBox(hangar2StubMeshes, [11.5, 0.25, 10.8], [0, 0.12, 0], gravelMat, undefined, false);
  for (const sx of [-5.2, 5.2]) {
    for (const sz of [-4.6, 4.6]) {
      mkBox(hangar2StubMeshes, [0.4, 2.0, 0.4], [sx, 1.0, sz], scaffoldMat, undefined, false);
    }
  }
  addSign(hangar2StubMeshes, 'HANGAR 02 (BASE NV.5)', 4.2, 5.4);
  hangar2.add(hangar2StubMeshes);

  const hangar2ActiveMeshes = new THREE.Group();
  mkBox(hangar2ActiveMeshes, [11.5, 0.4, 10.8], [0, 0.2, 0], steelDark);
  mkBox(hangar2ActiveMeshes, [1.2, 11.5, 10.6], [-5.2, 5.8, 0], steelMid);
  mkBox(hangar2ActiveMeshes, [1.2, 11.5, 10.6], [5.2, 5.8, 0], steelMid);
  mkBox(hangar2ActiveMeshes, [11.6, 1.1, 10.8], [0, 11.6, 0], steelDark);
  mkBox(hangar2ActiveMeshes, [10.4, 9.6, 0.8], [0, 5.0, 5.0], steelDark);
  mkBox(hangar2ActiveMeshes, [8.6, 0.28, 0.4], [0, 10.6, -4.8], amberGlow, undefined, false);
  mkBox(hangar2ActiveMeshes, [3.2, 4.8, 1.8], [0, 3.6, 0.5], steelMid);
  addSign(hangar2ActiveMeshes, 'HANGAR SECUNDARIO 02', 12.8, 5.6);
  hangar2ActiveMeshes.visible = false;
  hangar2.add(hangar2ActiveMeshes);

  interactables.push({
    id: 'hangar2',
    label: 'Hangar Secundario 02',
    prompt: 'Inspeccionar Bahía Auxiliar y Escuadrón Jaeger',
    panel: 'hangar',
    position: new THREE.Vector3(44, 0, 23.5),
    radius: 7.0
  });

  // --- D. Civilian Survivors Zone (Refugio y Comunidad Civil, x=-28, z=36) ---
  const survivors = new THREE.Group();
  survivors.position.set(-28, 0, 36);
  root.add(survivors);
  registerBoxCollider('survivors', -28, 36, 5.8, 4.2);
  mkBox(survivors, [11.4, 0.24, 8.0], [0, 0.12, 0], concreteMat, undefined, false);
  for (const sx of [-3.4, 0.6]) {
    const shelter = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(1.85, 2.05, 3.6, 10, 1, false, 0, Math.PI)),
      lib.armorPlate(0x416075, 0.62, 0.3)
    );
    shelter.rotation.z = Math.PI / 2;
    shelter.position.set(sx, 0.24, -1.6);
    survivors.add(shelter);
  }
  for (const bx of [-3.0, 2.4]) {
    mkBox(survivors, [1.8, 0.18, 0.9], [bx, 0.82, 2.1], steelMid, undefined, false);
    mkBox(survivors, [1.7, 0.14, 0.36], [bx, 0.48, 1.5], steelDark, undefined, false);
    mkBox(survivors, [1.7, 0.14, 0.36], [bx, 0.48, 2.7], steelDark, undefined, false);
  }
  mkBox(survivors, [1.5, 1.2, 1.4], [4.2, 0.72, -1.4], lib.armorPlate(0xb87430, 0.6, 0.3));
  mkBox(survivors, [0.4, 0.3, 0.4], [4.2, 1.55, -1.4], amberGlow, undefined, false);
  addSign(survivors, 'ZONA DE SUPERVIVIENTES', 4.6, 5.4);
  interactables.push({
    id: 'survivors',
    label: 'Zona de Supervivientes',
    prompt: 'Coordinar refugio civil y personal',
    panel: 'base',
    position: new THREE.Vector3(-28, 0, 30.5),
    radius: 6.2
  });

  // --- E. 4 Perimeter Watchtowers with Sweeping Searchlights ---
  const watchSearchMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0x99f2ff,
      transparent: true,
      opacity: 0.11,
      depthWrite: false,
      side: THREE.DoubleSide
    })
  );
  const watchCoords: Array<[number, number]> = [
    [-56, 36],
    [56, 36],
    [-54, -15],
    [54, -15]
  ];
  for (const [wx, wz] of watchCoords) {
    const wt = new THREE.Group();
    wt.position.set(wx, 0, wz);
    mkBox(wt, [2.8, 1.2, 2.8], [0, 0.6, 0], concreteMat);
    for (const lx of [-0.95, 0.95]) {
      for (const lz of [-0.95, 0.95]) {
        mkBox(wt, [0.24, 9.6, 0.24], [lx, 5.4, lz], steelDark, undefined, false);
      }
    }
    mkBox(wt, [3.2, 2.0, 3.2], [0, 10.8, 0], steelMid);
    mkBox(wt, [3.3, 0.35, 3.3], [0, 10.0, 0], cyanGlow, undefined, false);
    const beamPivot = new THREE.Group();
    beamPivot.position.set(0, 11.4, 0);
    const beamCone = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(2.6, 22, 10, 1, true)), watchSearchMat);
    beamCone.position.set(0, -3.5, wz < 0 ? -9.5 : 9.5);
    beamCone.rotation.x = wz < 0 ? Math.PI * 0.38 : -Math.PI * 0.38;
    beamPivot.add(beamCone);
    wt.add(beamPivot);
    watchBeams.push(beamPivot);
    root.add(wt);
    registerBoxCollider(`watch_${wx}_${wz}`, wx, wz, 2.0, 2.0);
  }

  // --- F. Base Level 6+ Sea Defenses & Offshore Upgrade Bastions ---
  const seaDefenseUpgrades = new THREE.Group();
  for (const sx of [-32, 32]) {
    const bastion = new THREE.Group();
    bastion.position.set(sx, -0.4, -27);
    mkBox(bastion, [5.6, 2.8, 5.6], [0, 0.8, 0], steelDark);
    mkBox(bastion, [4.0, 1.2, 4.0], [0, 2.6, 0], steelMid);
    mkBox(bastion, [0.55, 0.55, 5.6], [-0.9, 2.9, -2.6], steelDark, [-0.14, 0, 0]);
    mkBox(bastion, [0.55, 0.55, 5.6], [0.9, 2.9, -2.6], steelDark, [-0.14, 0, 0]);
    mkBox(bastion, [2.6, 0.28, 2.6], [0, 3.4, 0], cyanGlow, undefined, false);
    seaDefenseUpgrades.add(bastion);
  }
  seaDefenseUpgrades.visible = false;
  root.add(seaDefenseUpgrades);

  // --- G. Main Armored Monumental Entrance Gate (z = 44) ---
  const gate = new THREE.Group();
  gate.position.set(0, 0, 44);
  root.add(gate);
  for (const s of [-1, 1]) {
    mkBox(gate, [4.8, 11.2, 4.4], [s * 12.5, 5.6, 0], steelDark);
    mkBox(gate, [5.2, 0.5, 4.6], [s * 12.5, 10.4, 0], amberGlow, undefined, false);
    mkBox(gate, [42.0, 4.4, 2.2], [s * 35.0, 2.2, 0], concreteMat);
    registerBoxCollider(`gate_${s}`, s * 22, 44, 16, 2.4);
  }
  mkBox(gate, [24.0, 2.8, 3.6], [0, 9.8, 0], steelMid);
  mkBox(gate, [18.0, 0.38, 3.8], [0, 8.2, 0], cyanGlow, undefined, false);
  addSign(gate, 'ACCESO MONUMENTAL SHATTERDOME', 12.6, 7.6);

  // --- H. Docked Military Ships & Naval Patrol Vessels in the Harbor ---
  const mkVessel = (x: number, z: number, rotY: number, isCargo: boolean) => {
    const ship = new THREE.Group();
    ship.position.set(x, -0.55, z);
    ship.rotation.y = rotY;
    if (isCargo) {
      mkBox(ship, [16, 2.8, 4.8], [0, 0.6, 0], steelDark);
      mkBox(ship, [3.6, 3.4, 3.6], [-4.8, 3.5, 0], steelMid);
      mkBox(ship, [6.2, 1.6, 3.4], [1.6, 2.6, 0], lib.armorPlate(0x6e3529, 0.65, 0.35));
      mkBox(ship, [0.45, 0.35, 0.45], [-4.8, 5.5, 0], amberGlow, undefined, false);
    } else {
      mkBox(ship, [9.5, 1.5, 2.6], [0, 0.4, 0], steelMid);
      mkBox(ship, [2.4, 1.8, 1.9], [-1.2, 1.8, 0], steelDark);
      mkBox(ship, [0.4, 0.4, 1.8], [2.4, 1.3, 0], cyanGlow, undefined, false);
    }
    root.add(ship);
    harborVessels.push(ship);
  };
  mkVessel(-38, -32, 0.25, true);
  mkVessel(-52, -38, -0.18, false);
  mkVessel(28, -33, -0.32, false);

  return {
    buildingGroups,
    buildingPositions,
    interactables,
    obstacles,
    anim: {
      vtolRotor,
      turretHeads,
      radarDishes,
      watchBeams,
      reactorRings,
      shopShowcaseMeshes,
      harborVessels,
      bioCore,
      tracerBolts: [],
      interactColliders,
      shopCompactGrp,
      shopExpandedGrp,
      hangar2ActiveMeshes,
      hangar2StubMeshes,
      seaDefenseUpgrades,
      constructionSites
    }
  };
}
