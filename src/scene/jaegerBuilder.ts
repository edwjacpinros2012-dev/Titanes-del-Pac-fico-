import * as THREE from 'three';
import type { JaegerId, JaegerModuleSlot } from '../game-systems';
import type { JaegerModularVisual3d } from '../titan-core/titanCoreEngine';
import type { MaterialLibrary } from './materials';

export type JaegerFinishId = 'standard' | 'obsidian' | 'pacific_gold' | 'arctic_steel';

export interface JaegerRig {
  id: JaegerId;
  root: THREE.Group;
  bodyPivot: THREE.Group;
  waist: THREE.Group;
  torso: THREE.Group;
  neck: THREE.Group;
  head: THREE.Group;
  leftShoulder: THREE.Group;
  rightShoulder: THREE.Group;
  leftForearm: THREE.Group;
  rightForearm: THREE.Group;
  leftWrist: THREE.Group;
  rightWrist: THREE.Group;
  leftHip: THREE.Group;
  rightHip: THREE.Group;
  leftKnee: THREE.Group;
  rightKnee: THREE.Group;
  leftAnkle: THREE.Group;
  rightAnkle: THREE.Group;
  chestCore: THREE.Mesh;
  turbineRotor: THREE.Group;
  thrusterFlames: THREE.Mesh[];
  pistonLinks: THREE.Mesh[];
  gearMeshes: THREE.Mesh[];
  emblemMeshes: THREE.Mesh[];
  shieldDome: THREE.Mesh;
  reactorLights: THREE.PointLight[];
  primaryMaterials: THREE.MeshStandardMaterial[];
  accentMaterials: THREE.MeshStandardMaterial[];
  moduleGroups: Record<JaegerModuleSlot, [THREE.Group, THREE.Group, THREE.Group]>;
  plasmaBlade: THREE.Group;
  lastStepSign: number;
  setFinish: (finish: JaegerFinishId) => void;
  setCustomColors: (primaryHex?: string, accentHex?: string) => void;
  applyModules: (levels: Record<JaegerModuleSlot, number>) => void;
  dispose: () => void;
}

const JAEGER_PALETTES: Record<JaegerId, { primary: number; secondary: number; accent: number; core: number }> = {
  gipsy: { primary: 0x346782, secondary: 0x192b3a, accent: 0xf27d2e, core: 0x45f2ff },
  striker: { primary: 0x6f7f8c, secondary: 0x222f3b, accent: 0xebb13c, core: 0x6bf6ff },
  sentinel: { primary: 0x2a5c73, secondary: 0x162b38, accent: 0x52e0c8, core: 0x68f4ff },
  cherno: { primary: 0x455a49, secondary: 0x1c2720, accent: 0xf06b24, core: 0x57e6ff }
};

const FINISH_OVERRIDES: Record<JaegerFinishId, { primary?: number; accent?: number }> = {
  standard: {},
  obsidian: { primary: 0x181f27, accent: 0xff5a2c },
  pacific_gold: { primary: 0x2e4c5e, accent: 0xffc642 },
  arctic_steel: { primary: 0x8ea3b2, accent: 0x4de8ff }
};

function createExtrudedSilhouette(
  points: Array<[number, number]>,
  depth: number,
  bevelThickness = 0.06,
  bevelSize = 0.045,
  bevelSegments = 2
): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(points[0][0], points[0][1]);
  for (let i = 1; i < points.length; i++) {
    shape.lineTo(points[i][0], points[i][1]);
  }
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: true,
    bevelThickness,
    bevelSize,
    bevelSegments
  });
  geo.center();
  return geo;
}

function createBeveledArmorPlate(w: number, h: number, depth: number, chamfer = 0.14): THREE.ExtrudeGeometry {
  const hw = w * 0.5;
  const hh = h * 0.5;
  return createExtrudedSilhouette(
    [
      [-hw + chamfer, -hh],
      [hw - chamfer, -hh],
      [hw, -hh + chamfer],
      [hw, hh - chamfer * 1.35],
      [hw - chamfer * 1.25, hh],
      [-hw + chamfer * 1.25, hh],
      [-hw, hh - chamfer * 1.35],
      [-hw, -hh + chamfer]
    ],
    depth,
    0.055,
    0.045,
    2
  );
}

function createTaperedLimbShell(topW: number, botW: number, h: number, depth: number): THREE.ExtrudeGeometry {
  const th = topW * 0.5;
  const bh = botW * 0.5;
  const hh = h * 0.5;
  return createExtrudedSilhouette(
    [
      [-bh * 0.85, -hh],
      [bh * 0.85, -hh],
      [bh, -hh * 0.65],
      [th, hh * 0.62],
      [th * 0.82, hh],
      [-th * 0.82, hh],
      [-th, hh * 0.62],
      [-bh, -hh * 0.65]
    ],
    depth,
    0.06,
    0.05,
    2
  );
}

function createLatheTurbineRim(outerR: number, innerR: number, depth: number): THREE.LatheGeometry {
  const pts = [
    new THREE.Vector2(innerR, -depth * 0.52),
    new THREE.Vector2(outerR * 0.92, -depth * 0.5),
    new THREE.Vector2(outerR * 1.07, -depth * 0.12),
    new THREE.Vector2(outerR * 1.04, depth * 0.22),
    new THREE.Vector2(outerR * 0.88, depth * 0.52),
    new THREE.Vector2(innerR, depth * 0.45)
  ];
  return new THREE.LatheGeometry(pts, 22);
}

function createHydraulicCable(pts: Array<[number, number, number]>, radius = 0.058): THREE.TubeGeometry {
  const curve = new THREE.CatmullRomCurve3(pts.map(([x, y, z]) => new THREE.Vector3(x, y, z)));
  return new THREE.TubeGeometry(curve, 12, radius, 6, false);
}

export function buildArticulatedJaeger(
  id: JaegerId,
  lib: MaterialLibrary,
  withLights = true,
  finish: JaegerFinishId = 'standard',
  modular?: Partial<JaegerModularVisual3d>
): JaegerRig {
  const palette = JAEGER_PALETTES[id];
  const geometries: THREE.BufferGeometry[] = [];
  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    geometries.push(g);
    return g;
  };

  const primaryMat = lib.armorPlate(palette.primary, 0.36, 0.72);
  const secondaryMat = lib.armorPlate(palette.secondary, 0.46, 0.72);
  const jointMat = lib.armorPlate(0x11181f, 0.58, 0.64);
  const trimSteel = lib.armorPlate(0x8fa1ae, 0.25, 0.88);
  const accentMat = lib.emissiveGlow(palette.accent, 1.65);
  const coreMat = lib.emissiveGlow(palette.core, 2.6);
  const flameMat = lib.emissiveGlow(0x4cf0ff, 2.3);

  const emblemMeshes: THREE.Mesh[] = [];
  const thrusterFlames: THREE.Mesh[] = [];
  const pistonLinks: THREE.Mesh[] = [];
  const gearMeshes: THREE.Mesh[] = [];

  const mkTiers = (): [THREE.Group, THREE.Group, THREE.Group] => [new THREE.Group(), new THREE.Group(), new THREE.Group()];
  const moduleGroups: Record<JaegerModuleSlot, [THREE.Group, THREE.Group, THREE.Group]> = {
    armor: mkTiers(),
    weapons: mkTiers(),
    reactor: mkTiers(),
    sensors: mkTiers(),
    thrusters: mkTiers()
  };

  const mkMesh = (
    geo: THREE.BufferGeometry,
    mat: THREE.Material,
    pos: [number, number, number],
    rot?: [number, number, number]
  ) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(...pos);
    if (rot) m.rotation.set(...rot);
    m.castShadow = true;
    m.receiveShadow = true;
    return m;
  };

  const root = new THREE.Group();
  root.name = `Jaeger_${id}`;

  const shadowPlane = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(6.4, 6.4)), lib.contactShadow());
  shadowPlane.rotation.x = -Math.PI / 2;
  shadowPlane.position.y = 0.04;
  root.add(shadowPlane);

  const bodyPivot = new THREE.Group();
  root.add(bodyPivot);

  // ── 1. Sculpted Pelvis & Multi-Plate Hip Girdle (PDF Page 2) ──
  const pelvisCore = mkMesh(
    trackGeo(createTaperedLimbShell(2.35, 1.68, 0.86, 1.44)),
    secondaryMat,
    [0, 3.24, 0]
  );
  const codpiece = mkMesh(
    trackGeo(createExtrudedSilhouette([[-0.48, -0.5], [0.48, -0.5], [0.58, 0.16], [0.32, 0.54], [-0.32, 0.54], [-0.58, 0.16]], 0.56)),
    primaryMat,
    [0, 3.12, 0.64],
    [0.08, 0, 0]
  );
  const pelvisRearPlate = mkMesh(trackGeo(createBeveledArmorPlate(1.75, 0.72, 0.36, 0.16)), primaryMat, [0, 3.22, -0.74], [-0.1, 0, 0]);
  bodyPivot.add(pelvisCore, codpiece, pelvisRearPlate);

  // Articulated waist + 3-tier segmented abdominal core + dual hydraulic waist pistons
  const waist = new THREE.Group();
  waist.position.set(0, 3.68, 0);
  bodyPivot.add(waist);

  const waistGimbal = mkMesh(trackGeo(new THREE.CylinderGeometry(0.86, 0.98, 0.34, 16)), jointMat, [0, 0.04, 0]);
  waist.add(waistGimbal);
  for (let seg = 0; seg < 3; seg++) {
    const absPlate = mkMesh(
      trackGeo(createBeveledArmorPlate(1.62 - seg * 0.08, 0.24, 1.18 - seg * 0.04, 0.1)),
      seg % 2 === 0 ? secondaryMat : jointMat,
      [0, 0.18 + seg * 0.2, 0.08]
    );
    waist.add(absPlate);
  }
  for (const s of [-1, 1]) {
    const waistPiston = mkMesh(trackGeo(new THREE.CylinderGeometry(0.11, 0.14, 0.74, 10)), trimSteel, [s * 0.76, 0.26, 0.42], [0.06, 0, s * -0.18]);
    const hipTasset = mkMesh(trackGeo(createBeveledArmorPlate(0.68, 0.66, 0.88, 0.14)), primaryMat, [s * 1.18, -0.22, 0.06], [0, 0, s * 0.22]);
    waist.add(waistPiston, hipTasset);
    pistonLinks.push(waistPiston);
  }

  // ── 2. Sculpted Multi-Layered Torso, Cowl, Spine & Vortex Turbine ──
  const torso = new THREE.Group();
  torso.position.set(0, 0.56, 0);
  waist.add(torso);

  const chestWidth = id === 'cherno' ? 3.38 : id === 'sentinel' ? 3.2 : id === 'striker' ? 2.86 : 3.08;
  const chestDepth = id === 'cherno' ? 2.22 : 1.94;

  // Tapered main chassis hull (narrower waist -> broad flared upper thorax)
  const chestChassis = mkMesh(
    trackGeo(createTaperedLimbShell(chestWidth, chestWidth * 0.66, 2.08, chestDepth)),
    primaryMat,
    [0, 1.04, 0]
  );

  // Split angled pectoral armor plates framing the recessed Vortex Turbine (PDF Page 1 & 2)
  const leftPec = mkMesh(
    trackGeo(createExtrudedSilhouette([[-0.68, -0.58], [0.42, -0.34], [0.68, 0.54], [-0.52, 0.62], [-0.78, 0.08]], 0.44)),
    primaryMat,
    [-0.86, 1.24, chestDepth * 0.44],
    [-0.14, -0.22, 0]
  );
  const rightPec = mkMesh(
    trackGeo(createExtrudedSilhouette([[-0.42, -0.34], [0.68, -0.58], [0.78, 0.08], [0.52, 0.62], [-0.68, 0.54]], 0.44)),
    primaryMat,
    [0.86, 1.24, chestDepth * 0.44],
    [-0.14, 0.22, 0]
  );

  // High armored collar cowl framing the Conn-Pod head
  const collarCowl = mkMesh(
    trackGeo(createExtrudedSilhouette([[-1.08, -0.25], [1.08, -0.25], [0.88, 0.36], [-0.88, 0.36]], 1.48, 0.08, 0.06, 2)),
    secondaryMat,
    [0, 2.1, -0.06],
    [0.12, 0, 0]
  );
  const clavicularStrip = mkMesh(trackGeo(createBeveledArmorPlate(0.92, 0.2, 0.16, 0.06)), accentMat, [0, 1.94, chestDepth * 0.51]);
  emblemMeshes.push(clavicularStrip);
  torso.add(chestChassis, leftPec, rightPec, collarCowl, clavicularStrip);

  // Dorsal Spinal Vertebrae Column & Hydraulic Cables (PDF Page 2 Back View)
  for (let v = 0; v < 4; v++) {
    const vert = mkMesh(
      trackGeo(createBeveledArmorPlate(0.62 - v * 0.04, 0.36, 0.42, 0.09)),
      v % 2 === 0 ? trimSteel : secondaryMat,
      [0, 0.45 + v * 0.42, -chestDepth * 0.54],
      [-0.12, 0, 0]
    );
    torso.add(vert);
  }
  for (const s of [-1, 1]) {
    const ribVent = mkMesh(trackGeo(createBeveledArmorPlate(0.46, 0.72, 0.28, 0.08)), jointMat, [s * 0.96, 0.68, chestDepth * 0.46], [0, s * -0.24, 0]);
    const ventGlow = mkMesh(trackGeo(createBeveledArmorPlate(0.32, 0.12, 0.32, 0.04)), accentMat, [s * 0.96, 0.84, chestDepth * 0.48]);
    torso.add(ribVent, ventGlow);

    const cable = mkMesh(
      trackGeo(
        createHydraulicCable([
          [s * 0.44, 0.22, -chestDepth * 0.46],
          [s * 0.88, 1.06, -chestDepth * 0.72],
          [s * 0.56, 1.88, -chestDepth * 0.44]
        ])
      ),
      jointMat,
      [0, 0, 0]
    );
    torso.add(cable);
  }

  // Stepped Vortex Chest Turbine + Slotted Cage + 6-Blade Spinning Rotor
  const turbineZ = chestDepth * 0.52;
  const reactorHousing = mkMesh(
    trackGeo(createLatheTurbineRim(0.66, 0.44, 0.34)),
    secondaryMat,
    [0, 1.24, turbineZ],
    [Math.PI / 2, 0, 0]
  );
  const reactorInnerRim = mkMesh(trackGeo(new THREE.TorusGeometry(0.47, 0.07, 10, 24)), trimSteel, [0, 1.24, turbineZ + 0.1]);
  const chestCore = mkMesh(trackGeo(new THREE.CylinderGeometry(0.38, 0.38, 0.16, 22)), coreMat, [0, 1.24, turbineZ + 0.06], [Math.PI / 2, 0, 0]);
  const turbineRotor = new THREE.Group();
  turbineRotor.position.set(0, 1.24, turbineZ + 0.14);
  for (let b = 0; b < 6; b++) {
    const blade = mkMesh(
      trackGeo(createBeveledArmorPlate(0.68, 0.08, 0.05, 0.02)),
      jointMat,
      [0, 0, 0],
      [0.24, 0, (b * Math.PI) / 3]
    );
    turbineRotor.add(blade);
  }
  torso.add(reactorHousing, reactorInnerRim, chestCore, turbineRotor);

  const beamMat = new THREE.MeshBasicMaterial({
    color: 0x8beeff,
    transparent: true,
    opacity: 0.11,
    depthWrite: false,
    side: THREE.DoubleSide
  });

  // Twin Sculpted Dorsal Jet-Thruster Packs w/ Cyan Vertical Vent Slits & Flame Plumes
  for (const side of [-1, 1]) {
    const pack = mkMesh(
      trackGeo(createTaperedLimbShell(0.86, 0.64, 1.65, 0.72)),
      secondaryMat,
      [side * 0.78, 1.16, -chestDepth * 0.58],
      [-0.08, side * 0.12, 0]
    );
    const dorsalVent = mkMesh(trackGeo(createBeveledArmorPlate(0.3, 1.05, 0.16, 0.05)), coreMat, [side * 0.78, 1.18, -chestDepth * 0.58 - 0.34]);
    const thrusterNozzle = mkMesh(trackGeo(new THREE.CylinderGeometry(0.24, 0.34, 0.36, 12)), jointMat, [side * 0.78, 0.28, -chestDepth * 0.66], [0.44, 0, 0]);
    const flame = mkMesh(trackGeo(new THREE.ConeGeometry(0.22, 1.2, 8)), flameMat, [side * 0.78, -0.22, -chestDepth * 0.88], [Math.PI + 0.44, 0, 0]);
    flame.visible = false;
    thrusterFlames.push(flame);

    const shoulderVent = mkMesh(trackGeo(createBeveledArmorPlate(0.46, 0.2, 0.62, 0.05)), accentMat, [side * (chestWidth * 0.44), 1.9, 0.26]);
    const lampHousing = mkMesh(trackGeo(new THREE.CylinderGeometry(0.15, 0.18, 0.28, 10)), jointMat, [side * (chestWidth * 0.45), 2.2, 0.54], [Math.PI / 2, 0, 0]);
    const lampLens = mkMesh(trackGeo(new THREE.SphereGeometry(0.12, 8, 8)), coreMat, [side * (chestWidth * 0.45), 2.2, 0.68]);
    const beamCone = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(1.4, 7.0, 12, 1, true)), beamMat);
    beamCone.position.set(side * (chestWidth * 0.45), 1.45, 4.1);
    beamCone.rotation.x = -Math.PI * 0.43;
    torso.add(pack, dorsalVent, thrusterNozzle, flame, shoulderVent, lampHousing, lampLens, beamCone);

    if (id === 'striker') {
      const wing = mkMesh(
        trackGeo(createExtrudedSilhouette([[0, -0.9], [0.95, -0.25], [1.25, 0.95], [0.22, 0.85]], 0.22)),
        primaryMat,
        [side * 1.22, 2.2, -0.82],
        [-0.38, side * 0.22, side * -0.22]
      );
      const wingTrim = mkMesh(trackGeo(createBeveledArmorPlate(0.12, 1.48, 0.14, 0.03)), accentMat, [side * 1.32, 2.2, -1.25], [-0.38, 0, side * -0.22]);
      torso.add(wing, wingTrim);
    } else if (id === 'sentinel') {
      const radarPod = mkMesh(trackGeo(createBeveledArmorPlate(0.74, 0.56, 0.92, 0.12)), secondaryMat, [side * 1.36, 2.4, -0.18]);
      const radarGlow = mkMesh(trackGeo(createBeveledArmorPlate(0.48, 0.2, 0.14, 0.04)), coreMat, [side * 1.36, 2.42, 0.32]);
      torso.add(radarPod, radarGlow);
    } else if (id === 'cherno') {
      const pylon = mkMesh(trackGeo(new THREE.CylinderGeometry(0.28, 0.38, 1.28, 12)), accentMat, [side * 1.32, 2.44, -0.34]);
      const pylonCap = mkMesh(trackGeo(new THREE.CylinderGeometry(0.36, 0.32, 0.24, 12)), secondaryMat, [side * 1.32, 3.06, -0.34]);
      torso.add(pylon, pylonCap);
    }
  }

  // ── 3. Articulated Neck + Distinct Conn-Pod Head Sculpt ──
  const neck = new THREE.Group();
  neck.position.set(0, 2.34, 0.08);
  torso.add(neck);
  neck.add(mkMesh(trackGeo(new THREE.CylinderGeometry(0.34, 0.46, 0.34, 12)), jointMat, [0, 0.08, 0]));

  const head = new THREE.Group();
  head.position.set(0, 0.18, 0);
  neck.add(head);

  if (id === 'cherno') {
    const tower = mkMesh(
      trackGeo(
        new THREE.LatheGeometry(
          [
            new THREE.Vector2(0.88, 0),
            new THREE.Vector2(0.76, 0.88),
            new THREE.Vector2(0.64, 1.38),
            new THREE.Vector2(0.42, 1.56),
            new THREE.Vector2(0, 1.62)
          ],
          16
        )
      ),
      primaryMat,
      [0, -0.05, 0]
    );
    const visor = mkMesh(trackGeo(createBeveledArmorPlate(0.96, 0.18, 0.26, 0.04)), accentMat, [0, 0.56, 0.68]);
    const ventGrill = mkMesh(trackGeo(createBeveledArmorPlate(0.68, 0.3, 0.18, 0.05)), jointMat, [0, 0.24, 0.72]);
    head.add(tower, visor, ventGrill);
  } else {
    const helm = mkMesh(
      trackGeo(createExtrudedSilhouette([[-0.46, -0.38], [0.46, -0.38], [0.54, 0.12], [0.34, 0.44], [-0.34, 0.44], [-0.54, 0.12]], 1.02, 0.06, 0.05, 2)),
      primaryMat,
      [0, 0.42, 0]
    );
    const brow = mkMesh(trackGeo(createBeveledArmorPlate(0.88, 0.2, 0.44, 0.07)), secondaryMat, [0, 0.68, 0.36], [0.22, 0, 0]);
    const mandible = mkMesh(trackGeo(createBeveledArmorPlate(0.72, 0.24, 0.4, 0.08)), secondaryMat, [0, 0.2, 0.38], [-0.14, 0, 0]);
    const crest = mkMesh(trackGeo(createBeveledArmorPlate(0.28, 0.3, 0.96, 0.07)), secondaryMat, [0, 0.9, -0.04]);
    const visor = mkMesh(trackGeo(createBeveledArmorPlate(0.74, 0.16, 0.2, 0.04)), coreMat, [0, 0.46, 0.5]);
    head.add(helm, brow, mandible, crest, visor);

    if (id === 'striker') {
      head.add(
        mkMesh(trackGeo(new THREE.CylinderGeometry(0.035, 0.075, 1.02, 6)), accentMat, [-0.36, 0.98, -0.24], [-0.2, 0, 0.1]),
        mkMesh(trackGeo(new THREE.CylinderGeometry(0.035, 0.075, 1.02, 6)), accentMat, [0.36, 0.98, -0.24], [-0.2, 0, -0.1])
      );
    } else if (id === 'sentinel') {
      head.add(
        mkMesh(trackGeo(createBeveledArmorPlate(0.18, 0.24, 0.38, 0.04)), coreMat, [-0.48, 0.54, 0.26]),
        mkMesh(trackGeo(createBeveledArmorPlate(0.18, 0.24, 0.38, 0.04)), coreMat, [0.48, 0.54, 0.26])
      );
    }
  }

  // ── 4. Sculpted Articulated Arms (Layered Pauldrons + Hydraulic Pistons + Gauntlets + Articulated Fists) ──
  const buildArm = (side: -1 | 1) => {
    const shoulder = new THREE.Group();
    shoulder.position.set(side * (chestWidth * 0.5 + 0.54), 1.72, 0);
    torso.add(shoulder);

    const pW = id === 'cherno' ? 1.48 : id === 'sentinel' ? 1.38 : id === 'striker' ? 1.24 : 1.34;
    const pH = id === 'cherno' ? 1.32 : id === 'striker' ? 0.98 : 1.14;
    const pauldronGeo = createExtrudedSilhouette(
      [
        [-pW * 0.48, -pH * 0.44],
        [pW * 0.48, -pH * 0.44],
        [pW * 0.56, pH * 0.14],
        [pW * 0.28, pH * 0.52],
        [-pW * 0.34, pH * 0.52],
        [-pW * 0.54, pH * 0.1]
      ],
      id === 'cherno' ? 1.58 : 1.42,
      0.07,
      0.05,
      2
    );
    const pauldron = mkMesh(trackGeo(pauldronGeo), primaryMat, [side * 0.16, 0.18, 0], [0, 0, side * -0.18]);
    const pauldronCowl = mkMesh(trackGeo(createBeveledArmorPlate(pW * 0.78, 0.34, 1.24, 0.1)), secondaryMat, [side * 0.22, 0.62, 0], [0, 0, side * -0.22]);
    const pauldronStripe = mkMesh(trackGeo(createBeveledArmorPlate(0.88, 0.14, 0.22, 0.04)), accentMat, [side * 0.18, 0.48, 0.62]);
    emblemMeshes.push(pauldronStripe);
    const shoulderJoint = mkMesh(trackGeo(new THREE.CylinderGeometry(0.42, 0.42, 0.82, 14)), jointMat, [0, -0.1, 0], [0, 0, Math.PI / 2]);

    // Tapered sculptural upper arm shell instead of box
    const upperArm = mkMesh(trackGeo(createTaperedLimbShell(0.82, 0.68, 1.54, 0.88)), secondaryMat, [side * 0.08, -0.92, 0]);
    const upperArmPlate = mkMesh(trackGeo(createBeveledArmorPlate(0.56, 1.18, 0.28, 0.1)), primaryMat, [side * 0.24, -0.92, 0.42]);
    const pistonRod = mkMesh(trackGeo(new THREE.CylinderGeometry(0.11, 0.13, 1.25, 10)), trimSteel, [side * 0.38, -0.82, -0.28]);
    pistonLinks.push(pistonRod);
    const armHose = mkMesh(
      trackGeo(
        createHydraulicCable(
          [
            [side * -0.15, -0.2, -0.38],
            [side * 0.3, -0.9, -0.52],
            [side * 0.12, -1.65, -0.3]
          ],
          0.056
        )
      ),
      jointMat,
      [0, 0, 0]
    );
    shoulder.add(pauldron, pauldronCowl, pauldronStripe, shoulderJoint, upperArm, upperArmPlate, pistonRod, armHose);

    const forearm = new THREE.Group();
    forearm.position.set(side * 0.08, -1.72, 0);
    shoulder.add(forearm);

    const elbow = mkMesh(trackGeo(new THREE.CylinderGeometry(0.32, 0.32, 0.84, 14)), jointMat, [0, 0, 0], [0, 0, Math.PI / 2]);
    const elbowGear = mkMesh(trackGeo(new THREE.TorusGeometry(0.36, 0.06, 8, 14)), trimSteel, [side * 0.44, 0, 0], [0, Math.PI / 2, 0]);
    gearMeshes.push(elbowGear);
    const lowerArm = mkMesh(trackGeo(createTaperedLimbShell(0.96, 0.74, 1.58, 1.02)), primaryMat, [0, -0.78, 0.08]);
    const forearmHeat = mkMesh(trackGeo(createBeveledArmorPlate(0.22, 0.92, 0.44, 0.05)), accentMat, [side * 0.44, -0.76, 0.26]);
    const forearmRidge = mkMesh(trackGeo(createBeveledArmorPlate(0.44, 1.18, 0.24, 0.08)), secondaryMat, [0, -0.76, 0.56]);
    forearm.add(elbow, elbowGear, lowerArm, forearmHeat, forearmRidge);

    const wrist = new THREE.Group();
    wrist.position.set(0, -1.62, 0.08);
    forearm.add(wrist);

    const wristCollar = mkMesh(trackGeo(new THREE.CylinderGeometry(0.34, 0.38, 0.26, 12)), trimSteel, [0, 0, 0]);
    const palm = mkMesh(trackGeo(createBeveledArmorPlate(0.78, 0.44, 0.78, 0.12)), jointMat, [0, -0.26, 0.06]);
    wrist.add(wristCollar, palm);

    // 4 sculpted articulated fingers + thumb
    for (let f = 0; f < 4; f++) {
      wrist.add(mkMesh(trackGeo(createBeveledArmorPlate(0.14, 0.42, 0.22, 0.03)), secondaryMat, [-0.27 + f * 0.18, -0.56, 0.24], [0.24, 0, 0]));
    }
    wrist.add(mkMesh(trackGeo(createBeveledArmorPlate(0.16, 0.34, 0.2, 0.03)), trimSteel, [-side * 0.42, -0.34, 0.28], [0.2, 0, side * 0.38]));

    if (id === 'striker') {
      const blade = mkMesh(
        trackGeo(createExtrudedSilhouette([[-0.08, -0.68], [0.08, -0.68], [0.18, 0.35], [0, 0.85], [-0.12, 0.35]], 0.12, 0.02, 0.02, 1)),
        coreMat,
        [side * 0.48, 0.18, 0.38],
        [0.24, 0, 0]
      );
      wrist.add(blade);
    } else if (id === 'sentinel') {
      if (side === -1) {
        const arcShield = mkMesh(trackGeo(createBeveledArmorPlate(0.22, 1.48, 1.02, 0.14)), secondaryMat, [-0.54, 0.56, 0.16], [0, 0, 0.12]);
        const arcRim = mkMesh(trackGeo(createBeveledArmorPlate(0.12, 1.26, 0.84, 0.1)), coreMat, [-0.62, 0.56, 0.16], [0, 0, 0.12]);
        forearm.add(arcShield, arcRim);
      } else {
        const railBarrel = mkMesh(trackGeo(new THREE.CylinderGeometry(0.14, 0.18, 1.48, 10)), trimSteel, [0.46, -0.82, 0.56], [0.12, 0, 0]);
        const railGlow = mkMesh(trackGeo(createBeveledArmorPlate(0.1, 1.1, 0.14, 0.03)), coreMat, [0.46, -0.82, 0.7]);
        forearm.add(railBarrel, railGlow);
      }
    } else if (id === 'cherno') {
      const piston = mkMesh(trackGeo(new THREE.CylinderGeometry(0.36, 0.44, 0.96, 12)), secondaryMat, [0, -0.3, 0.16]);
      const teslaRing = mkMesh(trackGeo(new THREE.TorusGeometry(0.42, 0.05, 8, 16)), accentMat, [0, -0.58, 0.16], [Math.PI / 2, 0, 0]);
      wrist.add(piston, teslaRing);
    }

    return { shoulder, forearm, wrist };
  };

  const leftArmRig = buildArm(-1);
  const rightArmRig = buildArm(1);

  // Retractable Glowing Plasma Chain-Sword mounted on right forearm (reference video weapon!)
  const plasmaBlade = new THREE.Group();
  plasmaBlade.position.set(0.56, 0.25, 0.42);
  plasmaBlade.rotation.set(0.22, 0, -0.05);
  const bladeHilt = mkMesh(trackGeo(createBeveledArmorPlate(0.22, 0.9, 0.46, 0.04)), trimSteel, [0, -0.1, 0]);
  const bladeCore = mkMesh(
    trackGeo(createExtrudedSilhouette([[-0.06, -0.2], [0.06, -0.2], [0.22, 2.35], [0, 3.15], [-0.14, 2.2]], 0.1, 0.02, 0.02, 1)),
    lib.emissiveGlow(0x4bf4ff, 2.9),
    [0, 1.35, 0.12]
  );
  const bladeEdge = mkMesh(
    trackGeo(createExtrudedSilhouette([[0.04, 0], [0.16, 0.2], [0.3, 2.28], [0.06, 2.95], [0.04, 2.2]], 0.06, 0.015, 0.015, 1)),
    lib.emissiveGlow(0xffc93b, 2.5),
    [0, 1.35, 0.14]
  );
  plasmaBlade.add(bladeHilt, bladeCore, bladeEdge);
  plasmaBlade.scale.set(0.95, 0.35, 0.95); // Stowed sleekly until slash/combat
  rightArmRig.wrist.add(plasmaBlade);

  // ── 5. Sculpted Articulated Legs & Broad Multi-Toe Anchor Boots ──
  const buildLeg = (side: -1 | 1) => {
    const hip = new THREE.Group();
    hip.position.set(side * 0.92, 3.04, 0);
    bodyPivot.add(hip);

    const hipJoint = mkMesh(trackGeo(new THREE.SphereGeometry(0.46, 14, 14)), jointMat, [0, 0, 0]);
    const thigh = mkMesh(trackGeo(createTaperedLimbShell(1.12, 0.86, 1.54, 1.12)), primaryMat, [0, -0.78, 0]);
    const thighPlate = mkMesh(trackGeo(createBeveledArmorPlate(0.86, 1.2, 0.34, 0.15)), secondaryMat, [0, -0.74, 0.56], [-0.05, 0, 0]);
    const legPiston = mkMesh(trackGeo(new THREE.CylinderGeometry(0.13, 0.16, 1.38, 10)), trimSteel, [side * 0.48, -0.82, -0.35]);
    pistonLinks.push(legPiston);
    hip.add(hipJoint, thigh, thighPlate, legPiston);

    const knee = new THREE.Group();
    knee.position.set(0, -1.52, 0);
    hip.add(knee);

    const kneeJoint = mkMesh(trackGeo(new THREE.CylinderGeometry(0.42, 0.42, 1.04, 14)), jointMat, [0, 0, 0.08], [0, 0, Math.PI / 2]);
    const kneeGear = mkMesh(trackGeo(new THREE.TorusGeometry(0.44, 0.06, 8, 14)), trimSteel, [side * 0.52, 0, 0.08], [0, Math.PI / 2, 0]);
    gearMeshes.push(kneeGear);
    const kneeCap = mkMesh(trackGeo(createBeveledArmorPlate(0.8, 0.66, 0.38, 0.14)), accentMat, [0, 0.1, 0.58]);
    const shin = mkMesh(trackGeo(createTaperedLimbShell(1.06, 0.86, 1.4, 1.24)), secondaryMat, [0, -0.72, -0.04]);
    const shinArmor = mkMesh(trackGeo(createBeveledArmorPlate(0.92, 1.16, 0.36, 0.16)), primaryMat, [0, -0.68, 0.6], [0.08, 0, 0]);
    knee.add(kneeJoint, kneeGear, kneeCap, shin, shinArmor);

    const ankle = new THREE.Group();
    ankle.position.set(0, -1.32, 0.08);
    knee.add(ankle);

    const ankleJoint = mkMesh(trackGeo(new THREE.CylinderGeometry(0.32, 0.38, 0.78, 12)), jointMat, [0, 0.05, 0], [0, 0, Math.PI / 2]);
    const foot = mkMesh(trackGeo(createBeveledArmorPlate(1.26, 0.36, 1.66, 0.18)), jointMat, [0, -0.06, 0.18]);
    const heel = mkMesh(trackGeo(createBeveledArmorPlate(1.14, 0.32, 0.6, 0.1)), secondaryMat, [0, -0.06, -0.68]);
    const toeL = mkMesh(trackGeo(createBeveledArmorPlate(0.48, 0.28, 0.72, 0.08)), primaryMat, [-0.34, -0.1, 0.96], [0, 0.08, 0]);
    const toeR = mkMesh(trackGeo(createBeveledArmorPlate(0.48, 0.28, 0.72, 0.08)), primaryMat, [0.34, -0.1, 0.96], [0, -0.08, 0]);
    ankle.add(ankleJoint, foot, heel, toeL, toeR);

    return { hip, knee, ankle };
  };

  const leftLegRig = buildLeg(-1);
  const rightLegRig = buildLeg(1);

  // ── 6. Installable 3D Upgrade Module Meshes (Slots 1..5) ──
  torso.add(moduleGroups.armor[0], moduleGroups.armor[1], moduleGroups.armor[2]);
  moduleGroups.armor[0].add(
    mkMesh(trackGeo(createBeveledArmorPlate(chestWidth * 0.96, 0.68, 0.36, 0.14)), trimSteel, [0, 0.45, chestDepth * 0.52])
  );
  for (const s of [-1, 1]) {
    moduleGroups.armor[1].add(
      mkMesh(trackGeo(createBeveledArmorPlate(1.52, 0.62, 1.56, 0.16)), accentMat, [s * (chestWidth * 0.56), 2.18, 0], [0, 0, s * -0.22])
    );
    moduleGroups.armor[2].add(
      mkMesh(trackGeo(createBeveledArmorPlate(1.12, 1.48, 0.42, 0.14)), trimSteel, [s * 0.52, -0.78, 0.18])
    );
  }
  const armorKneeL = mkMesh(trackGeo(createBeveledArmorPlate(0.95, 0.82, 0.45, 0.16)), trimSteel, [0, 0.12, 0.68]);
  const armorKneeR = mkMesh(trackGeo(createBeveledArmorPlate(0.95, 0.82, 0.45, 0.16)), trimSteel, [0, 0.12, 0.68]);
  leftLegRig.knee.add(armorKneeL);
  rightLegRig.knee.add(armorKneeR);

  leftArmRig.forearm.add(moduleGroups.weapons[0]);
  rightArmRig.forearm.add(moduleGroups.weapons[1]);
  torso.add(moduleGroups.weapons[2]);
  moduleGroups.weapons[0].add(
    mkMesh(trackGeo(createBeveledArmorPlate(0.14, 1.55, 0.38, 0.04)), coreMat, [-0.52, -0.82, 0.38], [0.16, 0, 0])
  );
  moduleGroups.weapons[1].add(
    mkMesh(trackGeo(createBeveledArmorPlate(0.14, 1.55, 0.38, 0.04)), coreMat, [0.52, -0.82, 0.38], [0.16, 0, 0]),
    mkMesh(trackGeo(new THREE.CylinderGeometry(0.18, 0.22, 1.15, 8)), trimSteel, [0.46, -0.95, 0.56])
  );
  for (const s of [-1, 1]) {
    moduleGroups.weapons[2].add(
      mkMesh(trackGeo(createBeveledArmorPlate(0.75, 0.58, 0.95, 0.12)), secondaryMat, [s * (chestWidth * 0.42), 2.48, -0.2]),
      mkMesh(trackGeo(createBeveledArmorPlate(0.55, 0.24, 0.14, 0.04)), accentMat, [s * (chestWidth * 0.42), 2.52, 0.28])
    );
  }

  torso.add(moduleGroups.reactor[0], moduleGroups.reactor[1], moduleGroups.reactor[2]);
  moduleGroups.reactor[0].add(
    mkMesh(trackGeo(new THREE.TorusGeometry(0.72, 0.075, 8, 24)), coreMat, [0, 1.24, turbineZ + 0.12])
  );
  for (const s of [-1, 1]) {
    moduleGroups.reactor[1].add(
      mkMesh(trackGeo(new THREE.CylinderGeometry(0.22, 0.26, 1.45, 10)), coreMat, [s * 0.82, 1.48, -chestDepth * 0.72])
    );
  }
  moduleGroups.reactor[2].add(
    mkMesh(trackGeo(new THREE.TorusGeometry(0.9, 0.06, 8, 28)), accentMat, [0, 1.24, turbineZ + 0.08])
  );

  head.add(moduleGroups.sensors[0]);
  torso.add(moduleGroups.sensors[1], moduleGroups.sensors[2]);
  moduleGroups.sensors[0].add(
    mkMesh(trackGeo(createBeveledArmorPlate(1.06, 0.16, 0.22, 0.04)), coreMat, [0, 0.62, 0.54]),
    mkMesh(trackGeo(new THREE.CylinderGeometry(0.03, 0.05, 0.75, 6)), trimSteel, [0.46, 0.96, -0.15])
  );
  moduleGroups.sensors[1].add(
    mkMesh(trackGeo(new THREE.CylinderGeometry(0.06, 0.09, 1.45, 8)), trimSteel, [-0.55, 2.75, -0.45]),
    mkMesh(trackGeo(new THREE.SphereGeometry(0.14, 8, 8)), coreMat, [-0.55, 3.48, -0.45])
  );
  moduleGroups.sensors[2].add(
    mkMesh(trackGeo(new THREE.CylinderGeometry(0.32, 0.14, 0.28, 12)), coreMat, [0.72, 2.55, -0.38], [0.45, 0, 0])
  );

  torso.add(moduleGroups.thrusters[0], moduleGroups.thrusters[1], moduleGroups.thrusters[2]);
  for (const s of [-1, 1]) {
    moduleGroups.thrusters[0].add(
      mkMesh(trackGeo(new THREE.CylinderGeometry(0.3, 0.42, 0.58, 10)), trimSteel, [s * 1.18, 0.65, -chestDepth * 0.65], [0.35, 0, 0])
    );
    const auxFlame = mkMesh(trackGeo(new THREE.ConeGeometry(0.24, 1.35, 8)), flameMat, [s * 1.18, 0.05, -chestDepth * 0.92], [Math.PI + 0.35, 0, 0]);
    auxFlame.visible = false;
    thrusterFlames.push(auxFlame);
    moduleGroups.thrusters[1].add(auxFlame);
    moduleGroups.thrusters[2].add(
      mkMesh(trackGeo(createBeveledArmorPlate(0.24, 1.35, 0.85, 0.1)), accentMat, [s * 1.38, 1.45, -chestDepth * 0.62], [-0.25, 0, s * -0.18])
    );
  }

  // Energy Shield Dome
  const shieldMat = new THREE.MeshBasicMaterial({
    color: palette.core,
    transparent: true,
    opacity: 0.0,
    wireframe: true,
    depthWrite: false
  });
  const shieldDome = new THREE.Mesh(trackGeo(new THREE.IcosahedronGeometry(3.9, 1)), shieldMat);
  shieldDome.position.set(0, 4.3, 0.5);
  shieldDome.visible = false;
  root.add(shieldDome);

  const reactorLights: THREE.PointLight[] = [];
  if (withLights) {
    const chestLight = new THREE.PointLight(palette.core, 4.0, 19, 1.45);
    chestLight.position.set(0, 1.24, 2.0);
    torso.add(chestLight);
    reactorLights.push(chestLight);
  }

  const rig: JaegerRig = {
    id,
    root,
    bodyPivot,
    waist,
    torso,
    neck,
    head,
    leftShoulder: leftArmRig.shoulder,
    rightShoulder: rightArmRig.shoulder,
    leftForearm: leftArmRig.forearm,
    rightForearm: rightArmRig.forearm,
    leftWrist: leftArmRig.wrist,
    rightWrist: rightArmRig.wrist,
    leftHip: leftLegRig.hip,
    rightHip: rightLegRig.hip,
    leftKnee: leftLegRig.knee,
    rightKnee: rightLegRig.knee,
    leftAnkle: leftLegRig.ankle,
    rightAnkle: rightLegRig.ankle,
    chestCore,
    turbineRotor,
    thrusterFlames,
    pistonLinks,
    gearMeshes,
    emblemMeshes,
    shieldDome,
    reactorLights,
    primaryMaterials: [primaryMat],
    accentMaterials: [accentMat],
    moduleGroups,
    plasmaBlade,
    lastStepSign: 0,
    setFinish(nextFinish: JaegerFinishId) {
      const ov = FINISH_OVERRIDES[nextFinish] || {};
      primaryMat.color.setHex(ov.primary ?? palette.primary);
      accentMat.color.setHex(ov.accent ?? palette.accent);
      accentMat.emissive.setHex(ov.accent ?? palette.accent);
    },
    setCustomColors(primaryHex?: string, accentHex?: string) {
      if (primaryHex && /^#[0-9a-f]{6}$/i.test(primaryHex)) {
        primaryMat.color.set(primaryHex);
      }
      if (accentHex && /^#[0-9a-f]{6}$/i.test(accentHex)) {
        accentMat.color.set(accentHex);
        accentMat.emissive.set(accentHex);
      }
    },
    applyModules(levels: Record<JaegerModuleSlot, number>) {
      (['armor', 'weapons', 'reactor', 'sensors', 'thrusters'] as JaegerModuleSlot[]).forEach(slot => {
        const lvl = levels[slot] || 0;
        moduleGroups[slot][0].visible = lvl >= 1;
        moduleGroups[slot][1].visible = lvl >= 2;
        moduleGroups[slot][2].visible = lvl >= 3;
      });
      const armorLvl = levels.armor || 0;
      armorKneeL.visible = armorLvl >= 3;
      armorKneeR.visible = armorLvl >= 3;
    },
    dispose() {
      shieldMat.dispose();
      beamMat.dispose();
      for (const g of geometries) g.dispose();
    }
  };

  // ── 7. Modular TITAN CORE 3D Overrides (Head / Torso / Arms / Legs) ──
  if (modular?.headStyle === 'crest') {
    head.add(
      mkMesh(trackGeo(createExtrudedSilhouette([[-0.1, 0], [0.92, 0.48], [0.58, 0.68], [-0.15, 0.25]], 0.14)), accentMat, [0.46, 0.88, 0.12], [0, 0, -0.18]),
      mkMesh(trackGeo(createExtrudedSilhouette([[-0.92, 0.48], [0.1, 0], [0.15, 0.25], [-0.58, 0.68]], 0.14)), accentMat, [-0.46, 0.88, 0.12], [0, 0, 0.18])
    );
  } else if (modular?.headStyle === 'dome') {
    head.add(
      mkMesh(trackGeo(new THREE.SphereGeometry(0.62, 14, 12, 0, Math.PI * 2, 0, Math.PI * 0.62)), primaryMat, [0, 0.62, 0.02]),
      mkMesh(trackGeo(new THREE.CylinderGeometry(0.14, 0.18, 0.3, 10)), coreMat, [-0.24, 0.56, 0.54], [Math.PI / 2, 0, 0]),
      mkMesh(trackGeo(new THREE.CylinderGeometry(0.14, 0.18, 0.3, 10)), coreMat, [0.24, 0.56, 0.54], [Math.PI / 2, 0, 0])
    );
  } else if (modular?.headStyle === 'radar') {
    head.add(
      mkMesh(trackGeo(new THREE.CylinderGeometry(0.42, 0.12, 0.28, 12)), trimSteel, [0.46, 0.94, -0.12], [0.52, 0, -0.22]),
      mkMesh(trackGeo(new THREE.CylinderGeometry(0.035, 0.055, 1.15, 6)), coreMat, [-0.44, 1.12, -0.18])
    );
  }

  if (modular?.torsoStyle === 'v_core') {
    torso.add(
      mkMesh(trackGeo(createBeveledArmorPlate(1.55, 0.26, 0.34, 0.06)), accentMat, [-0.52, 1.56, chestDepth * 0.52], [0, 0, -0.45]),
      mkMesh(trackGeo(createBeveledArmorPlate(1.55, 0.26, 0.34, 0.06)), accentMat, [0.52, 1.56, chestDepth * 0.52], [0, 0, 0.45])
    );
  } else if (modular?.torsoStyle === 'bastion') {
    torso.add(
      mkMesh(trackGeo(createBeveledArmorPlate(chestWidth * 0.88, 1.08, 0.42, 0.14)), secondaryMat, [0, 1.32, chestDepth * 0.55]),
      mkMesh(trackGeo(createBeveledArmorPlate(1.38, 0.32, 0.52, 0.08)), coreMat, [0, 1.88, chestDepth * 0.48])
    );
  } else if (modular?.torsoStyle === 'fortress') {
    for (const s of [-1, 1]) {
      torso.add(
        mkMesh(trackGeo(new THREE.CylinderGeometry(0.28, 0.36, 1.36, 10)), secondaryMat, [s * 1.24, 2.52, -0.32]),
        mkMesh(trackGeo(new THREE.CylinderGeometry(0.32, 0.28, 0.24, 10)), accentMat, [s * 1.24, 3.18, -0.32])
      );
    }
  }

  if (modular?.armStyle === 'blades') {
    for (const [grp, s] of [[leftArmRig.wrist, -1], [rightArmRig.wrist, 1]] as const) {
      grp.add(
        mkMesh(
          trackGeo(createExtrudedSilhouette([[-0.08, -0.78], [0.08, -0.78], [0.22, 0.44], [0, 1.05], [-0.14, 0.44]], 0.12, 0.02, 0.02, 1)),
          coreMat,
          [s * 0.5, 0.2, 0.42],
          [0.24, 0, 0]
        )
      );
    }
  } else if (modular?.armStyle === 'railgun') {
    rightArmRig.forearm.add(
      mkMesh(trackGeo(new THREE.CylinderGeometry(0.16, 0.2, 1.82, 10)), trimSteel, [0.5, -0.92, 0.62], [0.1, 0, 0]),
      mkMesh(trackGeo(createBeveledArmorPlate(0.14, 1.32, 0.18, 0.03)), coreMat, [0.5, -0.92, 0.78])
    );
  } else if (modular?.armStyle === 'tesla') {
    for (const grp of [leftArmRig.wrist, rightArmRig.wrist]) {
      grp.add(
        mkMesh(trackGeo(new THREE.TorusGeometry(0.46, 0.06, 8, 16)), accentMat, [0, -0.46, 0.18], [Math.PI / 2, 0, 0]),
        mkMesh(trackGeo(new THREE.TorusGeometry(0.38, 0.05, 8, 14)), coreMat, [0, -0.18, 0.18], [Math.PI / 2, 0, 0])
      );
    }
  }

  if (modular?.legStyle === 'interceptor') {
    for (const [knee, s] of [[leftLegRig.knee, -1], [rightLegRig.knee, 1]] as const) {
      knee.add(
        mkMesh(trackGeo(createExtrudedSilhouette([[0, -0.7], [0.54, -0.2], [0.68, 0.65], [0.1, 0.55]], 0.16)), accentMat, [s * 0.66, -0.45, -0.25], [0, s * 0.35, s * -0.15])
      );
    }
  } else if (modular?.legStyle === 'heavy') {
    for (const [knee, s] of [[leftLegRig.knee, -1], [rightLegRig.knee, 1]] as const) {
      knee.add(
        mkMesh(trackGeo(createBeveledArmorPlate(1.16, 1.05, 0.52, 0.16)), primaryMat, [0, -0.35, 0.74]),
        mkMesh(trackGeo(createBeveledArmorPlate(0.42, 0.9, 0.88, 0.1)), trimSteel, [s * 0.64, -0.65, 0.1])
      );
    }
  }

  rig.setFinish(finish);
  if (modular?.primaryColor || modular?.accentColor) {
    rig.setCustomColors(modular.primaryColor, modular.accentColor);
  }
  rig.applyModules({ armor: 0, weapons: 0, reactor: 0, sensors: 0, thrusters: 0 });
  return rig;
}

export interface JaegerAnimOptions {
  inWaterDepth?: number;
  submerged?: boolean;
  hangarIdle?: boolean;
  airborne?: boolean;
  onStepImpact?: (side: 'left' | 'right') => void;
}

export function animateJaegerRig(
  rig: JaegerRig,
  time: number,
  moveRatio: number,
  attackProgress: number,
  pulseProgress: number,
  guarding: boolean,
  opts: JaegerAnimOptions = {}
) {
  const submerged = Boolean(opts.submerged);
  const airborne = Boolean(opts.airborne);
  const waterDepth = Math.max(0, opts.inWaterDepth || 0);
  const stride = Math.min(1.5, moveRatio);

  const walkFreq = submerged ? 3.2 : waterDepth > 0.4 ? 3.8 : 4.5 + stride * 1.4;
  const phase = time * walkFreq;
  const swingSin = Math.sin(phase);
  const swing = airborne ? 0.14 : swingSin * (submerged ? 0.25 : 0.44) * Math.min(1.2, stride);
  const counterSwing = airborne ? -0.22 : -swing;

  if (stride > 0.25 && !submerged && !airborne) {
    const sign = swingSin >= 0 ? 1 : -1;
    if (rig.lastStepSign !== 0 && sign !== rig.lastStepSign) {
      opts.onStepImpact?.(sign > 0 ? 'left' : 'right');
    }
    rig.lastStepSign = sign;
  } else {
    rig.lastStepSign = 0;
  }

  rig.turbineRotor.rotation.z = time * (pulseProgress > 0 || airborne ? 18 : 4.8 + stride * 4.2);
  for (const gear of rig.gearMeshes) {
    gear.rotation.x = time * (1.2 + stride * 3.5);
  }

  const idleBreath = Math.sin(time * 2.0) * 0.055;
  if (opts.hangarIdle && stride < 0.05) {
    rig.head.rotation.y = Math.sin(time * 0.75) * 0.18;
    rig.head.rotation.x = Math.sin(time * 1.1) * 0.05;
  } else {
    rig.head.rotation.y *= 0.85;
    rig.head.rotation.x = submerged ? -0.18 : airborne ? -0.12 : 0.04;
  }

  rig.leftHip.rotation.x = airborne ? -0.38 : swing;
  rig.rightHip.rotation.x = airborne ? -0.2 : counterSwing;
  rig.leftKnee.rotation.x = airborne ? 0.68 : submerged ? 0.35 + swing * 0.4 : Math.max(0, -swing * 0.76);
  rig.rightKnee.rotation.x = airborne ? 0.42 : submerged ? 0.35 + counterSwing * 0.4 : Math.max(0, -counterSwing * 0.76);
  rig.leftAnkle.rotation.x = airborne ? 0.48 : submerged ? 0.45 : -swing * 0.38;
  rig.rightAnkle.rotation.x = airborne ? 0.34 : submerged ? 0.45 : -counterSwing * 0.38;

  const stepBounce = airborne ? 0 : Math.abs(Math.cos(phase)) * 0.17 * Math.min(1.2, stride);
  const swimHover = submerged ? Math.sin(time * 2.4) * 0.22 : 0;
  rig.bodyPivot.position.y = stepBounce + idleBreath + swimHover;
  rig.waist.rotation.y = Math.sin(phase) * 0.09 * Math.min(1.1, stride);
  rig.torso.rotation.z = Math.sin(phase) * 0.045 * Math.min(1.1, stride);

  const thrustersOn = submerged || airborne || pulseProgress > 0 || stride > 0.75;
  for (const flame of rig.thrusterFlames) {
    flame.visible = thrustersOn;
    if (thrustersOn) {
      const fScale = airborne ? 1.55 + Math.sin(time * 28) * 0.25 : submerged ? 1.2 + Math.sin(time * 24) * 0.25 : 0.75 + Math.sin(time * 22) * 0.2;
      flame.scale.set(1, fScale, 1);
    }
  }

  let lShoulderX = counterSwing * 0.48 - (submerged ? 0.45 : 0.1);
  let rShoulderX = swing * 0.48 - (submerged ? 0.45 : 0.1);
  let lForearmX = submerged ? -0.55 : -0.36;
  let rForearmX = submerged ? -0.55 : -0.36;
  let lWristX = 0;
  let rWristX = 0;
  let torsoYaw = 0;

  if (guarding) {
    lShoulderX = -1.12;
    rShoulderX = -1.12;
    lForearmX = -1.28;
    rForearmX = -1.28;
    lWristX = -0.35;
    rWristX = -0.35;
    rig.shieldDome.visible = true;
    const shieldMat = rig.shieldDome.material as THREE.MeshBasicMaterial;
    shieldMat.opacity = 0.25 + Math.sin(time * 8) * 0.07;
    rig.shieldDome.rotation.y = time * 0.9;
  } else {
    rig.shieldDome.visible = false;
  }

  if (attackProgress > 0) {
    const punchCurve = Math.sin(attackProgress * Math.PI);
    rShoulderX = -1.7 * punchCurve;
    rForearmX = -0.1 * (1 - punchCurve);
    rWristX = -0.25 * punchCurve;
    torsoYaw = -0.36 * punchCurve;
    rig.plasmaBlade.scale.set(1.0 + punchCurve * 0.25, 0.85 + punchCurve * 0.65, 1.0);
  } else {
    rig.plasmaBlade.scale.set(0.95, 0.35 + (opts.hangarIdle ? 0 : 0.2), 0.95);
  }

  if (pulseProgress > 0) {
    const flare = Math.sin(pulseProgress * Math.PI);
    lShoulderX = -1.0 * flare;
    rShoulderX = -1.0 * flare;
    rig.torso.rotation.x = -0.2 * flare;
  } else {
    rig.torso.rotation.x = submerged ? 0.34 : 0.06 * stride;
  }

  rig.leftShoulder.rotation.x = lShoulderX;
  rig.rightShoulder.rotation.x = rShoulderX;
  rig.leftForearm.rotation.x = lForearmX;
  rig.rightForearm.rotation.x = rForearmX;
  rig.leftWrist.rotation.x = lWristX;
  rig.rightWrist.rotation.x = rWristX;
  rig.torso.rotation.y = torsoYaw;

  const coreIntensity = pulseProgress > 0 ? 5.2 : 2.3 + Math.sin(time * 4.2) * 0.35;
  (rig.chestCore.material as THREE.MeshStandardMaterial).emissiveIntensity = coreIntensity;
  for (const l of rig.reactorLights) l.intensity = pulseProgress > 0 ? 7.5 : 3.5;
}
