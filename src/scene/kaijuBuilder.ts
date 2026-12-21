import * as THREE from 'three';
import type { KaijuModularVisual3d } from '../titan-core/titanCoreEngine';
import type { MaterialLibrary } from './materials';

export type KaijuArchetype = 'armored' | 'serpent' | 'colossus';

export interface KaijuRig {
  root: THREE.Group;
  body: THREE.Group;
  head: THREE.Group;
  jaw: THREE.Group;
  tailSegments: THREE.Group[];
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  telegraphRing: THREE.Mesh;
  emissiveParts: THREE.MeshStandardMaterial[];
  armorMat: THREE.MeshStandardMaterial;
  baseColor: number;
  hitFlashTimer: number;
  archetype: KaijuArchetype;
  emergeProgress: number;
  dispose: () => void;
}

function createExtrudedOrganic(points: Array<[number, number]>, depth: number, bevel = 0.08): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(points[0][0], points[0][1]);
  for (let i = 1; i < points.length; i++) shape.lineTo(points[i][0], points[i][1]);
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: true,
    bevelThickness: bevel,
    bevelSize: bevel * 0.85,
    bevelSegments: 2
  });
  geo.center();
  return geo;
}

function createDorsalFinGeo(width: number, height: number, depth = 0.2): THREE.ExtrudeGeometry {
  return createExtrudedOrganic(
    [
      [0, 0],
      [width, 0.16 * height],
      [width * 0.65, 0.72 * height],
      [width * 0.32, height],
      [-width * 0.22, height * 0.62]
    ],
    depth,
    0.045
  );
}

function createTentacleTube(pts: Array<[number, number, number]>, radius = 0.22): THREE.TubeGeometry {
  const curve = new THREE.CatmullRomCurve3(pts.map(([x, y, z]) => new THREE.Vector3(x, y, z)));
  return new THREE.TubeGeometry(curve, 14, radius, 7, false);
}

export function buildArticulatedKaiju(
  archetype: KaijuArchetype,
  scaleFactor: number,
  lib: MaterialLibrary,
  customOpts?: Partial<KaijuModularVisual3d>
): KaijuRig {
  const geometries: THREE.BufferGeometry[] = [];
  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    geometries.push(g);
    return g;
  };

  const palettes: Record<KaijuArchetype, { armor: number; under: number; glow: number }> = {
    armored: { armor: 0x1d3436, under: 0x0f1f20, glow: 0x26e8ff },
    serpent: { armor: 0x173145, under: 0x0b1a26, glow: 0x45f5ff },
    colossus: { armor: 0x1a2634, under: 0x0e141c, glow: 0x3ef0ff }
  };
  const pal = palettes[archetype];
  const parsedArmor =
    customOpts?.armorHex && /^#[0-9a-f]{6}$/i.test(customOpts.armorHex)
      ? parseInt(customOpts.armorHex.slice(1), 16)
      : pal.armor;
  const parsedGlow =
    customOpts?.colorHex && /^#[0-9a-f]{6}$/i.test(customOpts.colorHex)
      ? parseInt(customOpts.colorHex.slice(1), 16)
      : pal.glow;

  const armorMat = lib.armorPlate(parsedArmor, 0.72, 0.18);
  const underMat = lib.armorPlate(pal.under, 0.84, 0.12);
  const glowMat = lib.emissiveGlow(parsedGlow, 2.45);
  const eyeMat = lib.emissiveGlow(customOpts?.colorHex ? parsedGlow : archetype === 'serpent' ? 0x62f7ff : 0xff3e24, 3.0);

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
  root.scale.setScalar(scaleFactor);

  const shadow = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(7.8, 7.8)), lib.contactShadow());
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.04;
  root.add(shadow);

  const ringMat = new THREE.MeshBasicMaterial({
    color: 0xff4228,
    transparent: true,
    opacity: 0,
    side: THREE.DoubleSide,
    depthWrite: false
  });
  const telegraphRing = new THREE.Mesh(trackGeo(new THREE.RingGeometry(2.7, 3.8, 32)), ringMat);
  telegraphRing.rotation.x = -Math.PI / 2;
  telegraphRing.position.y = 0.08;
  root.add(telegraphRing);

  const body = new THREE.Group();
  root.add(body);

  const head = new THREE.Group();
  const jaw = new THREE.Group();
  const leftArm = new THREE.Group();
  const rightArm = new THREE.Group();
  const tailSegments: THREE.Group[] = [];

  if (archetype === 'serpent') {
    // Elongated bioluminescent abyssal serpent w/ webbed glowing dorsal/pectoral fins (PDF Page 3 center)
    const lowerCoil = mkMesh(
      trackGeo(new THREE.LatheGeometry([new THREE.Vector2(1.7, 0), new THREE.Vector2(1.45, 1.4), new THREE.Vector2(1.12, 2.9)], 14)),
      armorMat,
      [0, 0.15, -0.4],
      [0.24, 0, 0]
    );
    const midSpine = mkMesh(
      trackGeo(new THREE.LatheGeometry([new THREE.Vector2(1.18, 0), new THREE.Vector2(1.06, 1.6), new THREE.Vector2(0.88, 3.2)], 14)),
      armorMat,
      [0, 2.55, 0.25],
      [-0.22, 0, 0]
    );
    const upperNeck = mkMesh(
      trackGeo(new THREE.LatheGeometry([new THREE.Vector2(0.92, 0), new THREE.Vector2(0.8, 1.3), new THREE.Vector2(0.66, 2.4)], 14)),
      underMat,
      [0, 4.95, -0.2],
      [0.34, 0, 0]
    );
    body.add(lowerCoil, midSpine, upperNeck);

    // Translucent glowing webbed dorsal fins & bioluminescent flank nodes
    for (let i = 0; i < 8; i++) {
      const fin = mkMesh(
        trackGeo(createDorsalFinGeo(0.75 + (i % 2) * 0.18, 1.42, 0.14)),
        glowMat,
        [0, 1.0 + i * 0.68, -0.86 + i * 0.14],
        [-0.52, Math.PI / 2, 0]
      );
      body.add(fin);
      if (i % 2 === 0) {
        for (const s of [-1, 1]) {
          body.add(mkMesh(trackGeo(new THREE.SphereGeometry(0.18, 8, 8)), glowMat, [s * 0.96, 1.9 + i * 0.55, 0.3]));
          body.add(mkMesh(trackGeo(new THREE.ConeGeometry(0.13, 1.15, 5)), glowMat, [s * 1.02, 2.0 + i * 0.55, 0.22], [0, 0, s * -0.95]));
        }
      }
    }

    head.position.set(0, 6.25, 0.96);
    const skull = mkMesh(
      trackGeo(createExtrudedOrganic([[-0.68, -0.34], [0.68, -0.34], [0.82, 0.16], [0.48, 0.52], [-0.48, 0.52], [-0.82, 0.16]], 2.1, 0.1)),
      armorMat,
      [0, 0.14, 0.58]
    );
    const snout = mkMesh(trackGeo(createExtrudedOrganic([[-0.44, -0.2], [0.44, -0.2], [0.28, 0.28], [-0.28, 0.28]], 1.05, 0.06)), underMat, [0, 0.08, 1.6]);
    const crestHornL = mkMesh(trackGeo(new THREE.ConeGeometry(0.24, 1.25, 6)), armorMat, [-0.56, 0.68, -0.1], [-0.68, 0, 0.22]);
    const crestHornR = mkMesh(trackGeo(new THREE.ConeGeometry(0.24, 1.25, 6)), armorMat, [0.56, 0.68, -0.1], [-0.68, 0, -0.22]);
    const mawGlow = mkMesh(trackGeo(new THREE.SphereGeometry(0.42, 10, 10)), glowMat, [0, -0.18, 1.02]);
    jaw.position.set(0, -0.34, 0.15);
    jaw.add(mkMesh(trackGeo(createExtrudedOrganic([[-0.52, -0.18], [0.52, -0.18], [0.62, 0.2], [-0.62, 0.2]], 1.9, 0.06)), underMat, [0, -0.18, 0.52]));
    for (const s of [-1, 1]) {
      head.add(mkMesh(trackGeo(new THREE.SphereGeometry(0.18, 8, 8)), eyeMat, [s * 0.68, 0.28, 1.32]));
      head.add(mkMesh(trackGeo(new THREE.ConeGeometry(0.09, 1.75, 5)), glowMat, [s * 0.76, -0.3, 1.38], [0.85, 0, s * -0.45]));
      jaw.add(mkMesh(trackGeo(new THREE.ConeGeometry(0.09, 0.42, 4)), glowMat, [s * 0.44, 0.1, 1.32]));
    }
    head.add(skull, snout, crestHornL, crestHornR, mawGlow, jaw);
    body.add(head);

    leftArm.position.set(-1.18, 4.15, 0.35);
    rightArm.position.set(1.18, 4.15, 0.35);
    leftArm.add(mkMesh(trackGeo(createDorsalFinGeo(1.05, 2.25, 0.14)), glowMat, [-0.5, -0.85, 0.5], [0.65, 0, 0.52]));
    rightArm.add(mkMesh(trackGeo(createDorsalFinGeo(1.05, 2.25, 0.14)), glowMat, [0.5, -0.85, 0.5], [0.65, 0, -0.52]));
    for (const s of [-1, 1]) {
      for (let g = 0; g < 3; g++) {
        body.add(mkMesh(trackGeo(createDorsalFinGeo(0.42, 0.72, 0.1)), underMat, [s * 0.94, 4.25 + g * 0.44, 0.48], [0.22, 0, s * 0.35]));
      }
    }
    body.add(leftArm, rightArm);
  } else if (archetype === 'colossus') {
    // Towering flared-crown apex Kaiju w/ 6 jointed legs, blazing crimson chest core & 4 curling tentacles (PDF Pages 1, 3 right & 6)
    const torsoHull = mkMesh(
      trackGeo(
        new THREE.LatheGeometry(
          [
            new THREE.Vector2(1.15, 0),
            new THREE.Vector2(1.92, 1.35),
            new THREE.Vector2(2.35, 2.55),
            new THREE.Vector2(1.65, 3.65),
            new THREE.Vector2(0.95, 4.1)
          ],
          14
        )
      ),
      armorMat,
      [0, 1.85, 0]
    );
    const chestCore = mkMesh(trackGeo(new THREE.OctahedronGeometry(1.05, 1)), glowMat, [0, 3.85, 1.48]);
    chestCore.scale.set(0.75, 1.48, 0.45);
    body.add(torsoHull, chestCore);

    // Sculpted rib plates framing glowing crimson sternum fissures
    for (let r = 0; r < 3; r++) {
      for (const s of [-1, 1]) {
        body.add(
          mkMesh(
            trackGeo(createExtrudedOrganic([[-0.45, -0.2], [0.55, -0.1], [0.65, 0.25], [-0.35, 0.25]], 0.7, 0.06)),
            underMat,
            [s * 1.18, 2.95 + r * 0.65, 1.05],
            [0.2, s * -0.35, s * 0.22]
          )
        );
      }
    }

    // 6 Jointed Chitinous Legs (PDF Page 3 right)
    const legSpecs: Array<[number, number, number, number]> = [
      [-1, 1.08, 0.45, 0.1],
      [1, 1.08, 0.45, -0.1],
      [-1, 2.08, -0.15, 0.35],
      [1, 2.08, -0.15, -0.35],
      [-1, 2.75, -0.78, 0.55],
      [1, 2.75, -0.78, -0.55]
    ];
    for (const [s, xMag, zOff, tilt] of legSpecs) {
      const upperLeg = mkMesh(trackGeo(new THREE.CylinderGeometry(0.36, 0.46, 1.85, 8)), armorMat, [s * xMag, 1.75, zOff], [0.18, 0, tilt]);
      const lowerLeg = mkMesh(trackGeo(new THREE.CylinderGeometry(0.28, 0.16, 1.95, 8)), underMat, [s * (xMag + 0.45), 0.72, zOff + 0.2], [-0.12, 0, -tilt * 0.45]);
      const legVein = mkMesh(trackGeo(new THREE.ConeGeometry(0.16, 0.95, 5)), glowMat, [s * (xMag + 0.32), 1.45, zOff + 0.3], [0.25, 0, tilt]);
      body.add(upperLeg, lowerLeg, legVein);
    }

    // 4 Curling Glowing Dorsal Tentacles (PDF Page 1, 3 right & 10)
    for (const s of [-1, 1]) {
      const tentA = mkMesh(
        trackGeo(createTentacleTube([[s * 1.0, 4.3, -0.6], [s * 2.4, 5.8, -1.6], [s * 3.1, 7.2, -0.9], [s * 2.6, 8.2, 0.2]], 0.24)),
        armorMat,
        [0, 0, 0]
      );
      const tentB = mkMesh(
        trackGeo(createTentacleTube([[s * 0.85, 3.3, -0.9], [s * 2.7, 4.4, -2.0], [s * 3.5, 5.4, -1.2], [s * 3.1, 6.2, -0.1]], 0.2)),
        underMat,
        [0, 0, 0]
      );
      const tentNode = mkMesh(trackGeo(new THREE.SphereGeometry(0.28, 8, 8)), glowMat, [s * 2.65, 8.15, 0.15]);
      const tentNodeB = mkMesh(trackGeo(new THREE.SphereGeometry(0.22, 8, 8)), glowMat, [s * 3.1, 6.15, -0.1]);
      body.add(tentA, tentB, tentNode, tentNodeB);
    }

    head.position.set(0, 6.28, 0.72);
    // Iconic Slattern-class Hammerhead / Horned Crest Skull (matches reference video Category-V!)
    const hammerBar = mkMesh(
      trackGeo(createExtrudedOrganic([[-2.45, -0.32], [2.45, -0.32], [2.12, 0.48], [0.95, 0.62], [-0.95, 0.62], [-2.12, 0.48]], 0.88, 0.12)),
      armorMat,
      [0, 0.56, 0.25]
    );
    const crown = mkMesh(
      trackGeo(createExtrudedOrganic([[-1.65, -0.35], [1.65, -0.35], [2.22, 0.92], [0.78, 1.75], [0, 1.38], [-0.78, 1.75], [-2.22, 0.92]], 0.72, 0.08)),
      armorMat,
      [0, 1.05, -0.35],
      [-0.28, 0, 0]
    );
    const face = mkMesh(
      trackGeo(createExtrudedOrganic([[-0.76, -0.45], [0.76, -0.45], [0.92, 0.24], [0.54, 0.64], [-0.54, 0.64], [-0.92, 0.24]], 1.62, 0.1)),
      underMat,
      [0, 0.04, 0.42]
    );
    const coreEye = mkMesh(trackGeo(createExtrudedOrganic([[-0.64, -0.1], [0.64, -0.1], [0.46, 0.12], [-0.46, 0.12]], 0.28, 0.03)), eyeMat, [0, 0.2, 1.18]);
    // Outer hammerhead glowing eyes
    for (const s of [-1, 1]) {
      head.add(mkMesh(trackGeo(new THREE.SphereGeometry(0.22, 8, 8)), eyeMat, [s * 2.05, 0.56, 0.72]));
      head.add(mkMesh(trackGeo(new THREE.ConeGeometry(0.28, 1.65, 6)), glowMat, [s * 2.15, 1.08, 0.05], [-0.45, 0, s * -0.58]));
    }
    const mawGlow = mkMesh(trackGeo(new THREE.SphereGeometry(0.54, 10, 10)), glowMat, [0, -0.38, 0.98]);
    jaw.position.set(0, -0.48, 0.28);
    jaw.add(mkMesh(trackGeo(createExtrudedOrganic([[-0.64, -0.2], [0.64, -0.2], [0.72, 0.22], [-0.72, 0.22]], 1.38, 0.06)), armorMat, [0, -0.16, 0.4]));
    head.add(hammerBar, crown, face, coreEye, mawGlow, jaw);
    body.add(head);

    leftArm.position.set(-2.35, 4.65, 0.22);
    rightArm.position.set(2.35, 4.65, 0.22);
    for (const [grp, s] of [
      [leftArm, -1],
      [rightArm, 1]
    ] as const) {
      grp.add(mkMesh(trackGeo(new THREE.CylinderGeometry(0.64, 0.46, 2.75, 10)), armorMat, [s * 0.24, -1.1, 0.36], [-0.35, 0, s * -0.16]));
      grp.add(mkMesh(trackGeo(new THREE.ConeGeometry(0.52, 2.25, 6)), glowMat, [s * 0.4, -2.75, 1.08], [0.55, 0, 0]));
    }
    body.add(leftArm, rightArm);
  } else {
    // Massive armored goliath w/ hunched carapace plates & cyan throat/rib fissures (PDF Page 3 left)
    const torsoSculpt = mkMesh(
      trackGeo(
        new THREE.LatheGeometry(
          [
            new THREE.Vector2(1.25, 0),
            new THREE.Vector2(1.98, 1.25),
            new THREE.Vector2(2.24, 2.35),
            new THREE.Vector2(1.75, 3.25),
            new THREE.Vector2(1.12, 3.7)
          ],
          14
        )
      ),
      armorMat,
      [0, 1.55, -0.1],
      [0.24, 0, 0]
    );
    const carapaceCap = mkMesh(
      trackGeo(createExtrudedOrganic([[-1.95, -0.85], [1.95, -0.85], [1.55, 1.05], [0, 1.38], [-1.55, 1.05]], 2.1, 0.14)),
      underMat,
      [0, 3.88, -0.12],
      [0.32, 0, 0]
    );
    const chestCore = mkMesh(trackGeo(new THREE.SphereGeometry(0.76, 12, 12)), glowMat, [0, 3.05, 1.38]);
    body.add(torsoSculpt, carapaceCap, chestCore);

    // Jagged basalt dorsal spine plates down the hunched back
    const spineCount = Math.max(2, Math.min(10, Math.round(customOpts?.dorsalSpines ?? 6)));
    for (let i = 0; i < spineCount; i++) {
      const plate = mkMesh(
        trackGeo(createDorsalFinGeo(1.05 - i * 0.06, 1.85, 0.26)),
        i % 2 === 1 && customOpts?.dorsalSpines ? glowMat : armorMat,
        [0, 4.82 - i * 0.36, -0.45 - i * 0.42],
        [-0.48, Math.PI / 2, 0]
      );
      body.add(plate);
    }

    // Thick armored hind legs (sculpted cylinders + knee claws, no boxes)
    for (const s of [-1, 1]) {
      body.add(mkMesh(trackGeo(new THREE.CylinderGeometry(0.68, 0.78, 2.15, 10)), underMat, [s * 1.18, 1.05, 0]));
      body.add(mkMesh(trackGeo(new THREE.CylinderGeometry(0.55, 0.72, 1.15, 10)), armorMat, [s * 1.18, 0.42, 0.22]));
    }

    head.position.set(0, 4.66, 1.42);
    const skull = mkMesh(
      trackGeo(createExtrudedOrganic([[-0.92, -0.45], [0.92, -0.45], [1.04, 0.22], [0.58, 0.68], [-0.58, 0.68], [-1.04, 0.22]], 1.98, 0.12)),
      armorMat,
      [0, 0.26, 0.4]
    );
    const throatGlow = mkMesh(trackGeo(new THREE.SphereGeometry(0.52, 10, 10)), glowMat, [0, -0.14, 0.94]);
    jaw.position.set(0, -0.38, 0.25);
    jaw.add(mkMesh(trackGeo(createExtrudedOrganic([[-0.76, -0.22], [0.76, -0.22], [0.84, 0.22], [-0.84, 0.22]], 1.72, 0.08)), underMat, [0, -0.22, 0.45]));
    for (const s of [-1, 1]) {
      head.add(mkMesh(trackGeo(new THREE.SphereGeometry(0.16, 8, 8)), eyeMat, [s * 0.7, 0.36, 1.4]));
      head.add(mkMesh(trackGeo(new THREE.ConeGeometry(0.11, 0.48, 5)), glowMat, [s * 0.54, -0.18, 1.32], [Math.PI, 0, 0]));
      jaw.add(mkMesh(trackGeo(new THREE.ConeGeometry(0.11, 0.42, 5)), glowMat, [s * 0.46, 0.1, 1.24]));
    }
    head.add(skull, throatGlow, jaw);
    body.add(head);

    leftArm.position.set(-2.22, 3.74, 0.35);
    rightArm.position.set(2.22, 3.74, 0.35);
    for (const [grp, s] of [
      [leftArm, -1],
      [rightArm, 1]
    ] as const) {
      grp.add(mkMesh(trackGeo(new THREE.CylinderGeometry(0.66, 0.54, 2.38, 10)), armorMat, [s * 0.2, -1.0, 0.25], [-0.15, 0, s * -0.1]));
      grp.add(mkMesh(trackGeo(new THREE.ConeGeometry(0.54, 1.45, 6)), underMat, [s * 0.25, -2.4, 0.58], [0.45, 0, 0]));
      for (let c = -1; c <= 1; c++) {
        grp.add(mkMesh(trackGeo(new THREE.ConeGeometry(0.16, 0.98, 5)), glowMat, [s * 0.22 + c * 0.32, -2.8, 0.85], [0.65, 0, 0]));
      }
    }
    for (const s of [-1, 1]) {
      body.add(mkMesh(trackGeo(createDorsalFinGeo(0.92, 1.55, 0.22)), armorMat, [s * 1.18, 4.65, 0.65], [-0.2, s * 0.45, 0]));
    }
    body.add(leftArm, rightArm);
  }

  // Tapered organic segmented whip tail (CylinderGeometry + dorsal spines)
  const tailRoots = archetype === 'colossus' ? [-0.95, 0, 0.95] : [0];
  for (const xOff of tailRoots) {
    let parentTail: THREE.Group = body;
    for (let i = 0; i < 4; i++) {
      const seg = new THREE.Group();
      seg.position.set(i === 0 ? xOff : 0, i === 0 ? 1.85 : 0, i === 0 ? -1.4 : -1.28);
      if (i === 0 && xOff !== 0) seg.rotation.y = xOff * 0.35;
      const rTop = Math.max(0.14, (xOff === 0 ? 0.58 : 0.38) - i * 0.09);
      const rBot = Math.max(0.09, (xOff === 0 ? 0.46 : 0.28) - i * 0.08);
      const mesh = mkMesh(
        trackGeo(new THREE.CylinderGeometry(rBot, rTop, 1.52, 9)),
        i % 2 === 0 ? armorMat : underMat,
        [0, 0, -0.64],
        [Math.PI / 2, 0, 0]
      );
      const spike = mkMesh(trackGeo(createDorsalFinGeo(0.36, 0.82 - i * 0.12, 0.1)), glowMat, [0, rTop * 0.95, -0.6], [-0.4, Math.PI / 2, 0]);
      seg.add(mesh, spike);
      parentTail.add(seg);
      tailSegments.push(seg);
      parentTail = seg;
    }
  }

  return {
    root,
    body,
    head,
    jaw,
    tailSegments,
    leftArm,
    rightArm,
    telegraphRing,
    emissiveParts: [glowMat, eyeMat],
    armorMat,
    baseColor: parsedArmor,
    hitFlashTimer: 0,
    archetype,
    emergeProgress: 0,
    dispose() {
      ringMat.dispose();
      for (const g of geometries) g.dispose();
    }
  };
}

export function animateKaijuRig(
  rig: KaijuRig,
  time: number,
  dt: number,
  isMoving: boolean,
  telegraphRatio: number,
  inOcean = false
) {
  const swaySpeed = rig.archetype === 'serpent' ? 4.4 : 2.7;
  rig.emergeProgress = Math.min(1, rig.emergeProgress + dt * 0.72);
  const emergeEase = 1 - Math.pow(1 - rig.emergeProgress, 2);
  const emergeDrop = (1 - emergeEase) * -7.4;

  rig.body.position.y = Math.sin(time * swaySpeed) * (isMoving || inOcean ? 0.28 : 0.08) + emergeDrop;
  rig.body.rotation.z = isMoving || inOcean ? Math.sin(time * swaySpeed * 0.5) * 0.045 : 0;
  rig.head.rotation.x = Math.sin(time * 2.1) * 0.1 + telegraphRatio * -0.34;
  rig.jaw.rotation.x = 0.08 + telegraphRatio * 0.68 + (rig.emergeProgress < 0.9 ? 0.42 : 0);

  const armSwing = isMoving || inOcean ? Math.sin(time * 3.8) * 0.38 : Math.sin(time * 1.8) * 0.1;
  rig.leftArm.rotation.x = armSwing - telegraphRatio * 0.92;
  rig.rightArm.rotation.x = -armSwing - telegraphRatio * 0.92;

  rig.tailSegments.forEach((seg, idx) => {
    seg.rotation.y = Math.sin(time * (inOcean ? 4.8 : 3.4) - idx * 0.72) * (inOcean ? 0.32 : 0.24);
  });

  const pulseGlow = 1.95 + Math.sin(time * 3.2) * 0.45 + telegraphRatio * 1.3;
  for (const em of rig.emissiveParts) em.emissiveIntensity = pulseGlow;

  const ringMat = rig.telegraphRing.material as THREE.MeshBasicMaterial;
  if (telegraphRatio > 0.02) {
    ringMat.opacity = 0.28 + telegraphRatio * 0.64;
    const pulseScale = 0.8 + telegraphRatio * 0.58;
    rig.telegraphRing.scale.setScalar(pulseScale);
  } else {
    ringMat.opacity = 0;
  }

  if (rig.hitFlashTimer > 0) {
    rig.hitFlashTimer = Math.max(0, rig.hitFlashTimer - dt);
    if (rig.hitFlashTimer <= 0) {
      rig.armorMat.color.setHex(rig.baseColor);
      rig.armorMat.emissive.setHex(0x000000);
    }
  }
}
