import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import type { JaegerId, KaijuSpec } from './game-systems';

export interface ArticulatedMech {
  root: THREE.Group;
  pelvis: THREE.Group;
  torso: THREE.Group;
  head: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  reactorRing: THREE.Mesh;
  pulseRing: THREE.Mesh;
  shieldAura: THREE.Mesh;
  armorMaterials: THREE.MeshStandardMaterial[];
  glowMaterial: THREE.MeshStandardMaterial;
  mixer: THREE.AnimationMixer | null;
}

export interface ArticulatedKaiju {
  root: THREE.Group;
  torso: THREE.Group;
  head: THREE.Group;
  jaw: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  tailSegments: THREE.Group[];
  extraLimbs: THREE.Group[];
  warningRing: THREE.Mesh;
  skinMaterials: THREE.MeshStandardMaterial[];
  bioMaterial: THREE.MeshStandardMaterial;
  mixer: THREE.AnimationMixer | null;
}

const loader = new GLTFLoader();
const loadGeneration = new WeakMap<THREE.Group, number>();

function disposeObject(root: THREE.Object3D) {
  root.traverse((object) => {
    const mesh = object as THREE.Mesh;
    if (!mesh.isMesh) return;
    mesh.geometry.dispose();
    const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    materials.forEach((material) => material.dispose());
  });
}

/**
 * Adds the GLB beside (not instead of) the procedural rig. This preserves every
 * public joint/effect reference used by gameplay even after the async load.
 */
export function tryAttachGlb(
  url: string,
  targetRoot: THREE.Group,
  proceduralRoot: THREE.Group,
  onLoaded: (mixer: THREE.AnimationMixer, clips: THREE.AnimationClip[]) => void,
  onError?: (error: unknown) => void
): () => void {
  const generation = (loadGeneration.get(targetRoot) ?? 0) + 1;
  loadGeneration.set(targetRoot, generation);
  let cancelled = false;
  let loadedScene: THREE.Group | null = null;

  loader.load(
    url,
    (gltf) => {
      if (cancelled || loadGeneration.get(targetRoot) !== generation) {
        disposeObject(gltf.scene);
        return;
      }

      gltf.scene.traverse((object) => {
        const mesh = object as THREE.Mesh;
        if (mesh.isMesh) {
          mesh.castShadow = true;
          mesh.receiveShadow = true;
        }
      });

      // Blender exports can have different origins/scales. Keep the asset
      // mounted separately so the game can tune its transform without breaking joints.
      const mount = new THREE.Group();
      mount.name = 'GLB_ASSET_MOUNT';
      mount.add(gltf.scene);
      targetRoot.add(mount);
      loadedScene = mount;
      proceduralRoot.visible = false;

      const mixer = new THREE.AnimationMixer(gltf.scene);
      onLoaded(mixer, gltf.animations);
    },
    undefined,
    (error) => {
      if (!cancelled && loadGeneration.get(targetRoot) === generation) onError?.(error);
      // Procedural rig remains visible as the reliable fallback.
    }
  );

  return () => {
    cancelled = true;
    if (loadGeneration.get(targetRoot) === generation) {
      loadGeneration.set(targetRoot, generation + 1);
    }
    if (loadedScene) {
      targetRoot.remove(loadedScene);
      disposeObject(loadedScene);
      loadedScene = null;
    }
  };
}

function part(
  parent: THREE.Object3D,
  geometry: THREE.BufferGeometry,
  material: THREE.Material,
  position: [number, number, number],
  rotation: [number, number, number] = [0, 0, 0]
): THREE.Mesh {
  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.set(...position);
  mesh.rotation.set(...rotation);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

function standard(color: THREE.ColorRepresentation, metalness: number, roughness: number) {
  return new THREE.MeshStandardMaterial({ color, metalness, roughness });
}

function glow(color: THREE.ColorRepresentation, intensity = 2.4) {
  return new THREE.MeshStandardMaterial({
    color,
    emissive: color,
    emissiveIntensity: intensity,
    roughness: 0.18,
    metalness: 0.2
  });
}

function playPreferredClip(mixer: THREE.AnimationMixer, clips: THREE.AnimationClip[], preferred: string[]) {
  if (!clips.length) return;
  const normalized = (name: string) => name.toLowerCase().replace(/[^a-z0-9]/g, '');
  const clip = preferred.map((name) => clips.find((item) => normalized(item.name).includes(normalized(name))))
    .find((item): item is THREE.AnimationClip => Boolean(item)) ?? clips[0];
  mixer.clipAction(clip).reset().play();
}

export function buildArticulatedJaeger(archetype: JaegerId): ArticulatedMech {
  const palette: Record<JaegerId, { hull: number; glow: number }> = {
    gipsy: { hull: 0x1b4d63, glow: 0x45e8ff },
    striker: { hull: 0x7b6a30, glow: 0xffdf6e },
    cherno: { hull: 0x2f453e, glow: 0x6dffaa }
  };
  const colors = palette[archetype];
  const armor = standard(colors.hull, 0.78, 0.34);
  const steel = standard(0x18222a, 0.86, 0.46);
  const hazard = standard(0xc95a1e, 0.42, 0.4);
  const light = glow(colors.glow);

  const root = new THREE.Group();
  root.name = `JAEGER_${archetype.toUpperCase()}`;
  const procedural = new THREE.Group();
  procedural.name = 'PROCEDURAL_FALLBACK';
  root.add(procedural);

  const pelvis = new THREE.Group();
  pelvis.position.set(0, 2.35, 0);
  procedural.add(pelvis);
  part(pelvis, new THREE.BoxGeometry(1.75, 0.72, 1.15), steel, [0, 0, 0]);
  part(pelvis, new THREE.BoxGeometry(0.65, 0.55, 1.24), armor, [0, -0.08, 0.05]);
  for (const side of [-1, 1]) {
    part(pelvis, new THREE.CylinderGeometry(0.13, 0.13, 0.78, 12), hazard, [side * 0.58, 0.42, 0.25]);
  }

  const torso = new THREE.Group();
  torso.position.set(0, 0.45, 0);
  pelvis.add(torso);
  const width = archetype === 'cherno' ? 2.65 : archetype === 'gipsy' ? 2.28 : 2.05;
  part(torso, new THREE.BoxGeometry(width, 1.72, 1.45), armor, [0, 0.95, 0]);
  part(torso, new THREE.BoxGeometry(width * 0.84, 0.52, 1.56), steel, [0, 1.48, 0.04]);
  part(torso, new THREE.BoxGeometry(1.55, 1.32, 0.65), steel, [0, 1.05, -0.82]);
  for (const side of [-1, 1]) {
    part(torso, new THREE.CylinderGeometry(0.18, 0.22, 0.35, 12), light, [side * 0.45, 1.15, -1.12], [Math.PI / 2, 0, 0]);
  }
  const reactorRing = part(torso, new THREE.TorusGeometry(0.36, 0.09, 12, 28), light, [0, 1.02, 0.76]);
  part(torso, new THREE.CylinderGeometry(0.28, 0.28, 0.18, 20), light, [0, 1.02, 0.7], [Math.PI / 2, 0, 0]);

  const head = new THREE.Group();
  head.position.set(0, 1.92, 0.06);
  torso.add(head);
  if (archetype === 'cherno') {
    part(head, new THREE.BoxGeometry(1.35, 1.05, 1.25), armor, [0, 0.42, 0]);
    part(head, new THREE.BoxGeometry(0.95, 0.16, 0.16), light, [0, 0.35, 0.65]);
  } else {
    part(head, new THREE.BoxGeometry(0.95, 0.74, 0.95), armor, [0, 0.36, 0]);
    part(head, new THREE.BoxGeometry(0.68, 0.15, 0.14), light, [0, 0.38, 0.49]);
    if (archetype === 'striker') {
      for (const side of [-1, 1]) part(head, new THREE.BoxGeometry(0.14, 0.42, 0.32), hazard, [side * 0.46, 0.64, -0.08]);
    }
  }

  const makeArm = (side: -1 | 1) => {
    const arm = new THREE.Group();
    arm.position.set(side * (width * 0.5 + 0.45), 1.48, 0);
    torso.add(arm);
    part(arm, new THREE.BoxGeometry(0.95, 0.85, 1.1), armor, [side * 0.18, 0.15, 0], [0, 0, side * -0.18]);
    part(arm, new THREE.CylinderGeometry(0.26, 0.26, 0.95, 12), steel, [side * 0.22, -0.58, 0]);
    part(arm, new THREE.BoxGeometry(0.72, 1.15, 0.82), armor, [side * 0.24, -1.38, 0.14]);
    part(arm, new THREE.BoxGeometry(0.62, 0.45, 0.68), steel, [side * 0.24, -2.08, 0.18]);
    part(arm, new THREE.BoxGeometry(0.15, 0.45, 0.15), light, [side * 0.58, -1.35, 0.25]);
    if (archetype === 'striker') part(arm, new THREE.BoxGeometry(0.12, 1.05, 0.36), light, [side * 0.62, -1.55, 0.36]);
    return arm;
  };
  const leftArm = makeArm(-1);
  const rightArm = makeArm(1);

  const makeLeg = (side: -1 | 1) => {
    const leg = new THREE.Group();
    leg.position.set(side * 0.66, -0.15, 0);
    pelvis.add(leg);
    part(leg, new THREE.BoxGeometry(0.82, 1.08, 0.9), steel, [0, -0.58, 0]);
    part(leg, new THREE.CylinderGeometry(0.18, 0.18, 0.85, 12), hazard, [side * 0.34, -0.95, -0.25]);
    part(leg, new THREE.BoxGeometry(0.88, 1.12, 0.98), armor, [0, -1.56, 0.06]);
    part(leg, new THREE.BoxGeometry(1.04, 0.34, 1.48), steel, [0, -2.08, 0.22]);
    return leg;
  };
  const leftLeg = makeLeg(-1);
  const rightLeg = makeLeg(1);

  const pulseRing = new THREE.Mesh(new THREE.RingGeometry(1.4, 2.1, 40),
    new THREE.MeshBasicMaterial({ color: colors.glow, transparent: true, opacity: 0.8, side: THREE.DoubleSide }));
  pulseRing.rotation.x = -Math.PI / 2;
  pulseRing.position.y = 0.25;
  pulseRing.visible = false;
  root.add(pulseRing);

  const shieldAura = new THREE.Mesh(new THREE.SphereGeometry(2.95, 24, 16),
    new THREE.MeshBasicMaterial({ color: colors.glow, transparent: true, opacity: 0.18, wireframe: true }));
  shieldAura.position.y = 2.6;
  shieldAura.visible = false;
  root.add(shieldAura);

  const model: ArticulatedMech = {
    root, pelvis, torso, head, leftArm, rightArm, leftLeg, rightLeg,
    reactorRing, pulseRing, shieldAura,
    armorMaterials: [armor, steel, hazard], glowMaterial: light, mixer: null
  };

  const file = archetype === 'gipsy' ? 'titan_alpha.glb' : archetype === 'striker' ? 'striker_mark3.glb' : 'cherno_mark4.glb';
  tryAttachGlb(`/models/${file}`, root, procedural, (mixer, clips) => {
    model.mixer = mixer;
    playPreferredClip(mixer, clips, ['idle', 'stand', 'breath']);
  });
  return model;
}

export function buildArticulatedKaiju(
  spec: KaijuSpec,
  silhouette: 'armored' | 'serpent' | 'articulated'
): ArticulatedKaiju {
  const skin = standard(spec.color, 0.14, 0.28);
  const plates = standard(0x161c22, 0.25, 0.38);
  const bio = glow(spec.accent, 2.1);
  const root = new THREE.Group();
  root.name = `KAIJU_${spec.id.toUpperCase()}`;
  const procedural = new THREE.Group();
  procedural.name = 'PROCEDURAL_FALLBACK';
  root.add(procedural);

  const torso = new THREE.Group();
  torso.position.set(0, 2.75, 0);
  procedural.add(torso);
  const head = new THREE.Group();
  const jaw = new THREE.Group();
  const tailSegments: THREE.Group[] = [];
  const extraLimbs: THREE.Group[] = [];

  if (silhouette === 'serpent') {
    part(torso, new THREE.CapsuleGeometry(0.95, 2.6, 8, 16), skin, [0, 0.3, 0], [0.28, 0, 0]);
    for (let i = 0; i < 6; i++) part(torso, new THREE.ConeGeometry(0.28, 1.1, 7), bio,
      [0, 1.25 - i * 0.38, -0.65 - i * 0.25], [-0.95, 0, 0]);
    head.position.set(0, 1.9, 0.95);
    torso.add(head);
    part(head, new THREE.ConeGeometry(0.95, 1.85, 8), skin, [0, 0.25, 0.45], [Math.PI / 2, 0, 0]);
    jaw.position.set(0, -0.25, 0.1);
    head.add(jaw);
    part(jaw, new THREE.BoxGeometry(1, 0.35, 1.35), plates, [0, -0.15, 0.48]);
  } else if (silhouette === 'articulated') {
    part(torso, new THREE.DodecahedronGeometry(1.45, 1), skin, [0, 0.4, 0]);
    part(torso, new THREE.SphereGeometry(0.62, 16, 12), bio, [0, 0.25, 1.05]);
    head.position.set(0, 1.85, 0.55);
    torso.add(head);
    part(head, new THREE.ConeGeometry(1.15, 1.9, 7), plates, [0, 0.55, 0.15], [-0.25, 0, 0]);
    jaw.position.set(0, -0.25, 0.4);
    head.add(jaw);
    part(jaw, new THREE.BoxGeometry(0.9, 0.32, 0.9), skin, [0, -0.12, 0.25]);
    for (let i = 0; i < 4; i++) {
      const side: -1 | 1 = i % 2 === 0 ? -1 : 1;
      const limb = new THREE.Group();
      limb.position.set(side * 1.2, 0.1, i < 2 ? 0.55 : -0.55);
      torso.add(limb);
      part(limb, new THREE.BoxGeometry(0.38, 2.3, 0.38), plates, [side * 0.75, -0.45, 0], [0, 0, side * 0.55]);
      part(limb, new THREE.ConeGeometry(0.28, 2.2, 7), skin, [side * 1.35, -1.85, 0], [Math.PI, 0, 0]);
      extraLimbs.push(limb);
    }
  } else {
    part(torso, new THREE.BoxGeometry(2.85, 2.55, 2.35), skin, [0, 0.15, 0]);
    for (let i = 0; i < 4; i++) part(torso, new THREE.BoxGeometry(1.65 - i * 0.22, 0.55, 0.78), plates,
      [0, 1.45 - i * 0.25, -0.2 - i * 0.48], [-0.45, 0, 0]);
    head.position.set(0, 1.45, 1.25);
    torso.add(head);
    part(head, new THREE.BoxGeometry(1.65, 1.05, 1.55), plates, [0, 0.25, 0.35]);
    jaw.position.set(0, -0.25, 0.15);
    head.add(jaw);
    part(jaw, new THREE.BoxGeometry(1.4, 0.45, 1.35), skin, [0, -0.15, 0.4]);
  }

  for (const side of [-1, 1]) part(head, new THREE.BoxGeometry(0.22, 0.16, 0.22), bio, [side * 0.42, 0.32, 0.92]);

  const makeArm = (side: -1 | 1) => {
    const arm = new THREE.Group();
    arm.position.set(side * 1.6, 0.75, 0.35);
    torso.add(arm);
    part(arm, new THREE.BoxGeometry(0.82, 1.9, 0.88), plates, [side * 0.22, -0.75, 0.18]);
    part(arm, new THREE.ConeGeometry(0.32, 0.75, 6), bio, [side * 0.22, -1.85, 0.38], [Math.PI, 0, 0]);
    return arm;
  };
  const leftArm = makeArm(-1);
  const rightArm = makeArm(1);

  let tailParent: THREE.Object3D = torso;
  for (let i = 0; i < 3; i++) {
    const segment = new THREE.Group();
    segment.position.set(0, i === 0 ? -0.45 : 0, i === 0 ? -1.25 : -1.15);
    tailParent.add(segment);
    part(segment, new THREE.ConeGeometry(0.72 - i * 0.18, 1.4, 8), i % 2 === 0 ? skin : plates,
      [0, 0, -0.5], [-Math.PI / 2, 0, 0]);
    tailSegments.push(segment);
    tailParent = segment;
  }

  part(procedural, new THREE.BoxGeometry(0.95, 1.95, 1.15), plates, [-0.95, 1, 0]);
  part(procedural, new THREE.BoxGeometry(0.95, 1.95, 1.15), plates, [0.95, 1, 0]);

  const warningRing = new THREE.Mesh(new THREE.RingGeometry(3.1, 3.8, 40),
    new THREE.MeshBasicMaterial({ color: spec.accent, transparent: true, opacity: 0.8, side: THREE.DoubleSide }));
  warningRing.rotation.x = -Math.PI / 2;
  warningRing.position.y = 0.18;
  warningRing.visible = false;
  root.add(warningRing);

  const model: ArticulatedKaiju = {
    root, torso, head, jaw, leftArm, rightArm, tailSegments, extraLimbs,
    warningRing, skinMaterials: [skin, plates], bioMaterial: bio, mixer: null
  };
  tryAttachGlb(`/models/${spec.id}.glb`, root, procedural, (mixer, clips) => {
    model.mixer = mixer;
    playPreferredClip(mixer, clips, ['idle', 'breath', 'stand']);
  });
  return model;
}
