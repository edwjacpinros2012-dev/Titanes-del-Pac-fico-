import * as THREE from 'three';
import type { MaterialLibrary } from './materials';

export const SEA_LEVEL = -1.15;

export function getGroundHeightAt(x: number, z: number): number {
  // Explorable PPDC concrete base deck (z >= -18)
  if (z >= -18) return 0;

  // Center seawall deployment breach ramp (x in [-12, 12], z in [-28, -18])
  if (z >= -28 && Math.abs(x) <= 12.5) {
    const t = (-18 - z) / 10; // 0 at top -> 1 at water bottom
    return -1.85 * Math.min(1, Math.max(0, t));
  }

  // Shallow surf shelf (z in [-42, -18])
  if (z >= -42) {
    const t = (-18 - z) / 24;
    return -1.85 - 3.65 * Math.min(1, Math.max(0, t));
  }

  // Deep ocean floor & Abyssal Breach basin (z < -42)
  const deepBase = -5.5 - 6.0 * Math.min(1, (-42 - z) / 28);
  // Breach trench crater centered around (0, -78)
  const breachDist = Math.hypot(x, z + 78);
  if (breachDist < 18) {
    const pit = (1 - breachDist / 18) * 3.8;
    return deepBase - pit;
  }
  return deepBase;
}

export function getWaveHeightAt(x: number, z: number, time: number): number {
  const waveA = Math.sin(x * 0.14 + time * 1.8) * 0.34;
  const waveB = Math.cos(z * 0.17 - time * 1.45) * 0.28;
  const waveC = Math.sin((x + z) * 0.08 + time * 2.3) * 0.16;
  return SEA_LEVEL + waveA + waveB + waveC;
}

export type SkyMood = 'day' | 'sunset' | 'storm';

export interface OceanAndBreachHandle {
  root: THREE.Group;
  oceanUniforms: { uTime: { value: number }; uAlert: { value: number } };
  breachGlow: THREE.Mesh;
  spawnSplash: (x: number, y: number, z: number, intensity?: number) => void;
  spawnWake: (x: number, z: number, scale?: number) => void;
  spawnUnderwaterBubbles: (x: number, y: number, z: number, intensity?: number) => void;
  setUnderwaterMode: (submerged: boolean, camPos: THREE.Vector3) => void;
  setSkyMood: (mood: SkyMood) => void;
  setArenaRing: (visible: boolean, x?: number, z?: number, radius?: number) => void;
  update: (time: number, dt: number, alertActive: boolean, waveLevel: number) => void;
  dispose: () => void;
}

interface SplashParticle {
  mesh: THREE.Mesh;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
}

interface WakeRing {
  mesh: THREE.Mesh;
  life: number;
  maxLife: number;
  baseScale: number;
}

export function buildOceanAndBreach(
  parent: THREE.Group,
  lib: MaterialLibrary,
  isSoftwareGl: boolean
): OceanAndBreachHandle {
  const root = new THREE.Group();
  root.name = 'PacificOceanAndBreach';
  parent.add(root);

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

  const steelDark = lib.armorPlate(0x2d3b46, 0.5, 0.68);
  const steelMid = lib.armorPlate(0x4a6070, 0.44, 0.72);
  const concreteMat = lib.portConcrete(0x88919a);
  const grassMat = lib.grassCoast();
  const sandMat = lib.sandShore();
  const seabedMat = lib.seabedRock();
  const cyanGlow = lib.emissiveGlow(0x3ce8ff, 2.5);
  const amberGlow = lib.emissiveGlow(0xffa438, 2.2);
  const crimsonGlow = lib.emissiveGlow(0xff3426, 2.5);

  // 0. Procedural Sky Dome with drifting sunlit clouds & sun disc (Day / Sunset / Storm)
  const skyUniforms = {
    uTime: { value: 0 },
    uTopColor: { value: new THREE.Color(0x2b78c7) },
    uHorizonColor: { value: new THREE.Color(0xbce4f7) },
    uCloudColor: { value: new THREE.Color(0xffffff) },
    uSunColor: { value: new THREE.Color(0xfff1c9) },
    uSunDir: { value: new THREE.Vector3(0.45, 0.48, -0.75).normalize() },
    uCloudDensity: { value: 0.48 }
  };
  const skyMat = trackMat(
    new THREE.ShaderMaterial({
      uniforms: skyUniforms,
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      vertexShader: `
        varying vec3 vWorldDir;
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldDir = normalize(position);
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: `
        uniform float uTime;
        uniform vec3 uTopColor;
        uniform vec3 uHorizonColor;
        uniform vec3 uCloudColor;
        uniform vec3 uSunColor;
        uniform vec3 uSunDir;
        uniform float uCloudDensity;
        varying vec3 vWorldDir;

        float cloudWave(vec2 p) {
          float n = sin(p.x * 1.15 + uTime * 0.03) * cos(p.y * 0.92 - uTime * 0.02);
          n += 0.5 * sin(p.x * 2.4 - uTime * 0.05 + p.y * 1.7);
          n += 0.25 * cos(p.x * 4.6 + p.y * 3.1 + uTime * 0.04);
          return n * 0.57 + 0.5;
        }

        void main() {
          vec3 d = normalize(vWorldDir);
          float h = clamp(d.y, 0.0, 1.0);
          vec3 col = mix(uHorizonColor, uTopColor, pow(h, 0.58));

          // Soft procedural sunlit cloud bands above horizon
          if (d.y > 0.03) {
            vec2 uv = d.xz / (d.y + 0.26) * 1.45;
            float c = cloudWave(uv);
            float cloudMask = smoothstep(1.0 - uCloudDensity, 0.92, c) * smoothstep(0.03, 0.24, d.y);
            col = mix(col, uCloudColor, cloudMask * 0.72);
          }

          // Golden sun disc & atmospheric scattering halo
          float sunDot = max(dot(d, normalize(uSunDir)), 0.0);
          col += uSunColor * pow(sunDot, 10.0) * 0.34;
          col += uSunColor * smoothstep(0.9965, 0.9992, sunDot) * 1.35;

          // Subtle darker lower hemisphere ocean reflection tint
          if (d.y < 0.0) {
            col = mix(uHorizonColor, vec3(0.08, 0.32, 0.45), clamp(-d.y * 3.2, 0.0, 1.0));
          }
          gl_FragColor = vec4(col, 1.0);
        }
      `
    })
  );
  const skyDome = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(260, 28, 18)), skyMat);
  skyDome.name = 'ProceduralSkyDome';
  root.add(skyDome);

  // 1. Sloped Coastal Deployment Ramp through Seawall Center (z = -18 -> -28)
  const rampGeo = trackGeo(new THREE.BoxGeometry(24.5, 1.4, 11.2));
  const rampMesh = new THREE.Mesh(rampGeo, lib.wetAsphalt());
  rampMesh.position.set(0, -1.55, -23.1);
  rampMesh.rotation.x = 0.175;
  rampMesh.receiveShadow = true;
  root.add(rampMesh);

  // Ramp hazard edge curbing
  for (const s of [-1, 1]) {
    const curb = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.9, 0.48, 11.0)), lib.hazardStripe());
    curb.position.set(s * 11.8, -0.78, -23.1);
    curb.rotation.x = 0.175;
    root.add(curb);
  }

  // 2. Textured Seabed Terrain from z = -22 down to -138
  const segX = isSoftwareGl ? 36 : 64;
  const segZ = isSoftwareGl ? 28 : 52;
  const seabedGeo = trackGeo(new THREE.PlaneGeometry(280, 128, segX, segZ));
  seabedGeo.rotateX(-Math.PI / 2);
  const sbPos = seabedGeo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < sbPos.count; i++) {
    const wx = sbPos.getX(i);
    const wz = sbPos.getZ(i) - 82;
    const h = getGroundHeightAt(wx, wz);
    const micro = Math.sin(wx * 0.25) * Math.cos(wz * 0.21) * 0.25;
    sbPos.setY(i, h + micro);
  }
  seabedGeo.computeVertexNormals();
  const seabedMesh = new THREE.Mesh(seabedGeo, seabedMat);
  seabedMesh.position.set(0, 0, -82);
  seabedMesh.receiveShadow = true;
  root.add(seabedMesh);

  // 3. Animated Pacific Ocean Surface (Vertex Wave Shader + Foam + Subsea Transparency)
  const oceanUniforms = {
    uTime: { value: 0 },
    uAlert: { value: 0 }
  };

  const oceanMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x168cb4,
      roughness: 0.18,
      metalness: 0.28,
      transparent: true,
      opacity: 0.88,
      side: THREE.DoubleSide,
      envMapIntensity: 1.25
    })
  );
  oceanMat.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = oceanUniforms.uTime;
    shader.vertexShader = `uniform float uTime;\n` + shader.vertexShader;
    shader.vertexShader = shader.vertexShader.replace(
      '#include <begin_vertex>',
      `
      #include <begin_vertex>
      vec4 wPosPre = modelMatrix * vec4(transformed, 1.0);
      float wA = sin(wPosPre.x * 0.14 + uTime * 1.8) * 0.34;
      float wB = cos(wPosPre.z * 0.17 - uTime * 1.45) * 0.28;
      float wC = sin((wPosPre.x + wPosPre.z) * 0.08 + uTime * 2.3) * 0.16;
      transformed.z += wA + wB + wC;
      `
    );
  };

  const oceanGeo = trackGeo(new THREE.PlaneGeometry(360, 190, isSoftwareGl ? 40 : 72, isSoftwareGl ? 28 : 54));
  const ocean = new THREE.Mesh(oceanGeo, oceanMat);
  ocean.rotation.x = -Math.PI / 2;
  ocean.position.set(0, SEA_LEVEL, -98);
  ocean.receiveShadow = true;
  root.add(ocean);

  // Bright coastal surf whitewater foam strip along seawall & ramp entrance
  const foamMat = trackMat(new THREE.MeshBasicMaterial({ color: 0xe6f8ff, transparent: true, opacity: 0.48, depthWrite: false }));
  const foamStrip = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(168, 5.4)), foamMat);
  foamStrip.rotation.x = -Math.PI / 2;
  foamStrip.position.set(0, SEA_LEVEL + 0.09, -22.2);
  root.add(foamStrip);

  // Yellow Tactical Boss Combat Perimeter Ring (matches reference video yellow arena ring!)
  const arenaRingMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0xffd026,
      transparent: true,
      opacity: 0.68,
      side: THREE.DoubleSide,
      depthWrite: false
    })
  );
  const arenaRing = new THREE.Mesh(trackGeo(new THREE.RingGeometry(0.92, 1.0, 48)), arenaRingMat);
  arenaRing.rotation.x = -Math.PI / 2;
  arenaRing.position.set(0, 0.09, -46);
  arenaRing.scale.setScalar(22);
  arenaRing.visible = false;
  root.add(arenaRing);

  // Lush Green Coastal Grassy Headlands & Sandy Beaches framing the sunlit battlefield
  const sandL = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(36, 44, 2.2, 14)), sandMat);
  sandL.position.set(-76, SEA_LEVEL + 0.5, -18);
  sandL.scale.set(1.2, 1, 0.85);
  sandL.receiveShadow = true;
  const grassL = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(30, 34, 3.2, 12)), grassMat);
  grassL.position.set(-80, SEA_LEVEL + 1.8, -14);
  grassL.scale.set(1.25, 1, 0.9);
  grassL.receiveShadow = true;
  const sandR = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(36, 44, 2.2, 14)), sandMat);
  sandR.position.set(76, SEA_LEVEL + 0.5, -20);
  sandR.scale.set(1.2, 1, 0.85);
  sandR.receiveShadow = true;
  const grassR = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(30, 34, 3.2, 12)), grassMat);
  grassR.position.set(80, SEA_LEVEL + 1.8, -16);
  grassR.scale.set(1.25, 1, 0.9);
  grassR.receiveShadow = true;
  root.add(sandL, grassL, sandR, grassR);

  // Sculpted Green Pacific Archipelago Islands & Outpost Beacons framing the open combat sea
  const islandRockMat = lib.armorPlate(0x525a54, 0.9, 0.06);
  const islandSpecs: Array<{ x: number; z: number; r: number; h: number; beaconColor: THREE.Material }> = [
    { x: -82, z: -60, r: 17.5, h: 16.5, beaconColor: amberGlow },
    { x: 84, z: -66, r: 18.5, h: 18.5, beaconColor: cyanGlow },
    { x: -58, z: -112, r: 21.5, h: 21.0, beaconColor: crimsonGlow },
    { x: 60, z: -112, r: 20.5, h: 20.5, beaconColor: amberGlow }
  ];
  for (const isl of islandSpecs) {
    const islGrp = new THREE.Group();
    islGrp.position.set(isl.x, SEA_LEVEL - 1.4, isl.z);
    const sandBase = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(isl.r * 0.95, isl.r * 1.12, 2.4, 12)), sandMat);
    sandBase.position.y = 1.6;
    const baseMass = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(isl.r, isl.h, 8)), islandRockMat);
    baseMass.position.y = isl.h * 0.42;
    baseMass.rotation.y = isl.x * 0.1;
    const greenCrown = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(isl.r * 0.84, isl.h * 0.62, 8)), grassMat);
    greenCrown.position.y = isl.h * 0.56;
    const ridge = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(isl.r * 0.62, isl.h * 0.72, 7)), grassMat);
    ridge.position.set(isl.r * 0.32, isl.h * 0.36, -isl.r * 0.18);
    const cliffPlatform = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(3.2, 4.0, 1.4, 8)), steelDark);
    cliffPlatform.position.set(0, isl.h * 0.78, 0);
    const outpostMast = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.28, 0.42, 5.2, 6)), steelMid);
    outpostMast.position.set(0, isl.h * 0.78 + 3.1, 0);
    const outpostBeacon = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.62, 8, 8)), isl.beaconColor);
    outpostBeacon.position.set(0, isl.h * 0.78 + 5.9, 0);
    const shoreFoam = new THREE.Mesh(trackGeo(new THREE.RingGeometry(isl.r * 1.0, isl.r * 1.24, 22)), foamMat);
    shoreFoam.rotation.x = -Math.PI / 2;
    shoreFoam.position.y = 1.54;
    islGrp.add(sandBase, baseMass, greenCrown, ridge, cliffPlatform, outpostMast, outpostBeacon, shoreFoam);
    root.add(islGrp);
  }

  // Instanced Coastal Pine Trees dotting the grassy headlands (scale & tint variation)
  const treeSpots: Array<[number, number, number]> = [
    [-68, 2.3, -10], [-74, 2.3, -18], [-82, 2.3, -8], [-88, 2.3, -22], [-72, 2.3, -26],
    [-86, 2.3, -12], [-94, 2.3, -16], [-64, 2.3, -22], [-78, 2.3, -2], [-92, 2.3, -4],
    [68, 2.3, -12], [75, 2.3, -20], [83, 2.3, -10], [89, 2.3, -24], [73, 2.3, -28],
    [87, 2.3, -14], [95, 2.3, -18], [65, 2.3, -24], [79, 2.3, -4], [93, 2.3, -6]
  ];
  const trunkGeo = trackGeo(new THREE.CylinderGeometry(0.28, 0.42, 2.8, 6));
  const trunkMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x6b4f35, roughness: 0.92 }));
  const canopyGeo = trackGeo(new THREE.ConeGeometry(2.1, 5.4, 7));
  const canopyMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x3b6e39, roughness: 0.88 }));
  const trunkInst = new THREE.InstancedMesh(trunkGeo, trunkMat, treeSpots.length);
  const canopyInst = new THREE.InstancedMesh(canopyGeo, canopyMat, treeSpots.length);
  const treeDummy = new THREE.Object3D();
  const tintColor = new THREE.Color();
  treeSpots.forEach(([tx, ty, tz], idx) => {
    const sc = 0.86 + (idx % 4) * 0.14;
    treeDummy.position.set(tx, ty + 1.2 * sc, tz);
    treeDummy.scale.setScalar(sc);
    treeDummy.rotation.set(0, idx * 0.9, 0);
    treeDummy.updateMatrix();
    trunkInst.setMatrixAt(idx, treeDummy.matrix);
    treeDummy.position.set(tx, ty + 4.0 * sc, tz);
    treeDummy.updateMatrix();
    canopyInst.setMatrixAt(idx, treeDummy.matrix);
    tintColor.setHex(idx % 3 === 0 ? 0x3b7236 : idx % 3 === 1 ? 0x4b8740 : 0x2f5f2e);
    canopyInst.setColorAt(idx, tintColor);
  });
  trunkInst.instanceMatrix.needsUpdate = true;
  canopyInst.instanceMatrix.needsUpdate = true;
  if (canopyInst.instanceColor) canopyInst.instanceColor.needsUpdate = true;
  root.add(trunkInst, canopyInst);

  // 4. Underwater 3 Interconnected Geodesic Research Domes + Patrolling Submarines (PDF Page 8 left)
  const subseaLightMat = trackMat(new THREE.MeshBasicMaterial({ color: 0x52ebff, transparent: true, opacity: 0.22 }));
  const domeCageMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0x5beaff,
      wireframe: true,
      transparent: true,
      opacity: 0.42
    })
  );
  const domeCoords: Array<[number, number, number, number]> = [
    [-30, getGroundHeightAt(-30, -56), -56, 1.0],
    [-12, getGroundHeightAt(-12, -62), -62, 0.85],
    [28, getGroundHeightAt(28, -60), -60, 1.05]
  ];
  for (const [dx, dy, dz, dScale] of domeCoords) {
    const domeGrp = new THREE.Group();
    domeGrp.position.set(dx, dy, dz);
    domeGrp.scale.setScalar(dScale);
    const pad = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(6.8, 7.6, 1.4, 16)), concreteMat);
    pad.position.y = 0.7;
    const shell = new THREE.Mesh(
      trackGeo(new THREE.SphereGeometry(5.2, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.55)),
      lib.glassShowcase(isSoftwareGl)
    );
    shell.position.y = 1.2;
    const cage = new THREE.Mesh(trackGeo(new THREE.IcosahedronGeometry(5.32, 1)), domeCageMat);
    cage.position.y = 1.2;
    const innerCore = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(1.5, 1.8, 3.6, 10)), steelMid);
    innerCore.position.y = 2.6;
    const ring = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(5.25, 0.22, 8, 24)), cyanGlow);
    ring.rotation.x = Math.PI / 2;
    ring.position.y = 1.3;
    const amberLowerRing = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(6.2, 0.16, 8, 24)), amberGlow);
    amberLowerRing.rotation.x = Math.PI / 2;
    amberLowerRing.position.y = 0.85;
    const spire = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.18, 0.25, 4.5, 6)), steelDark);
    spire.position.y = 6.2;
    const beacon = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.42, 8, 8)), cyanGlow);
    beacon.position.y = 8.6;
    domeGrp.add(pad, shell, cage, innerCore, ring, amberLowerRing, spire, beacon);
    root.add(domeGrp);

    const conduit = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.28, 0.28, 32, 8)), cyanGlow);
    conduit.position.set(dx * 0.86, dy + 0.65, dz + 16);
    conduit.rotation.x = Math.PI / 2 - 0.18;
    root.add(conduit);
  }
  // Pressurized transit tunnel connecting Dome 1 <-> Dome 2 <-> Dome 3
  const tunnelCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-30, domeCoords[0][1] + 2.2, -56),
    new THREE.Vector3(-12, domeCoords[1][1] + 2.2, -62),
    new THREE.Vector3(28, domeCoords[2][1] + 2.2, -60)
  ]);
  const transitTunnel = new THREE.Mesh(trackGeo(new THREE.TubeGeometry(tunnelCurve, 24, 0.85, 8, false)), steelMid);
  root.add(transitTunnel);

  // 2 Patrolling Submarines w/ twin bright volumetric headlight cones (PDF Page 8)
  const subBeamMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0x9bf4ff,
      transparent: true,
      opacity: 0.24,
      depthWrite: false,
      side: THREE.DoubleSide
    })
  );
  const submarines: Array<{ group: THREE.Group; cx: number; cz: number; rx: number; rz: number; y: number; speed: number; phase: number }> = [];
  for (const spec of [
    { cx: -14, cz: -56, rx: 22, rz: 14, y: -5.2, speed: 0.28, phase: 0 },
    { cx: 14, cz: -66, rx: 24, rz: 12, y: -6.4, speed: -0.24, phase: Math.PI * 0.8 }
  ]) {
    const sub = new THREE.Group();
    const hull = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.75, 0.95, 5.2, 12)), steelDark);
    hull.rotation.x = Math.PI / 2;
    const nose = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.78, 10, 10)), steelMid);
    nose.position.z = 2.55;
    const cockpit = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.46, 8, 8)), cyanGlow);
    cockpit.position.set(0, 0.24, 2.7);
    const tower = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.58, 0.9, 1.35)), steelMid);
    tower.position.set(0, 1.05, 0.2);
    sub.add(hull, nose, cockpit, tower);
    for (const s of [-1, 1]) {
      const cone = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(1.45, 7.6, 10, 1, true)), subBeamMat);
      cone.rotation.x = -Math.PI / 2;
      cone.position.set(s * 0.45, 0.1, 6.6);
      sub.add(cone);
    }
    root.add(sub);
    submarines.push({ group: sub, ...spec });
  }

  // 5. Offshore Coastal Defense & Drilling Rig (PDF Page 8 right)
  const rigGrp = new THREE.Group();
  rigGrp.position.set(36, 0, -48);
  const rigDeck = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(14, 1.8, 12)), steelDark);
  rigDeck.position.y = 3.2;
  rigDeck.castShadow = true;
  rigGrp.add(rigDeck);
  for (const px of [-5.2, 5.2]) {
    for (const pz of [-4.4, 4.4]) {
      const leg = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.65, 0.85, 13, 8)), steelMid);
      leg.position.set(px, -3.2, pz);
      rigGrp.add(leg);
    }
  }
  const rigTower = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(3.8, 6.2, 3.8)), steelMid);
  rigTower.position.set(-2.5, 7.1, 0);
  const rigHeli = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(3.1, 3.1, 0.3, 12)), lib.hazardStripe());
  rigHeli.position.set(3.8, 4.2, 1.2);
  const rigBeacon = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.55, 8, 8)), amberGlow);
  rigBeacon.position.set(-2.5, 10.6, 0);
  rigGrp.add(rigTower, rigHeli, rigBeacon);
  root.add(rigGrp);

  // Floating navigation channel buoys leading toward the Breach
  for (const [bx, bz] of [[-14, -34], [14, -34], [-15, -52], [15, -52]] as const) {
    const buoy = new THREE.Group();
    buoy.position.set(bx, SEA_LEVEL + 0.2, bz);
    const body = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.55, 0.85, 1.8, 8)), lib.armorPlate(0xc95a2b, 0.5, 0.4));
    const lamp = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.26, 8, 8)), amberGlow);
    lamp.position.y = 1.4;
    buoy.add(body, lamp);
    root.add(buoy);
  }

  // 6. Multi-Ring 3D Abyssal Breach Rift (at z = -78 on seabed)
  const breachY = getGroundHeightAt(0, -78) + 0.35;
  const breachGroup = new THREE.Group();
  breachGroup.position.set(0, breachY, -78);
  root.add(breachGroup);

  const breachGlowMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0x2ae4ff,
      transparent: true,
      opacity: 0.82,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending
    })
  );
  const breachGlow = new THREE.Mesh(trackGeo(new THREE.RingGeometry(4.2, 11.8, 36)), breachGlowMat);
  breachGlow.rotation.x = -Math.PI / 2;
  breachGroup.add(breachGlow);

  const breachCoreDisc = new THREE.Mesh(
    trackGeo(new THREE.CircleGeometry(4.4, 28)),
    trackMat(
      new THREE.MeshBasicMaterial({
        color: 0x76f8ff,
        transparent: true,
        opacity: 0.72,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending
      })
    )
  );
  breachCoreDisc.rotation.x = -Math.PI / 2;
  breachCoreDisc.position.y = 0.06;
  breachGroup.add(breachCoreDisc);

  const vortexShaderMat = lib.holoBlueprintMat(0x28d6ff);
  const breachVortex = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(8.5, 4.2, 16, 24, 1, true)), vortexShaderMat);
  breachVortex.position.y = 7.8;
  breachGroup.add(breachVortex);

  const innerRing = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(6.8, 0.25, 8, 28)), crimsonGlow);
  innerRing.rotation.x = Math.PI / 2;
  innerRing.position.y = 0.4;
  breachGroup.add(innerRing);

  // Jagged glowing trench lips framing the Breach
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2;
    const spike = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(1.6, 5.2, 5)), lib.armorPlate(0x111920, 0.85, 0.12));
    spike.position.set(Math.cos(a) * 11.4, 1.4, Math.sin(a) * 11.4);
    spike.rotation.z = Math.cos(a) * -0.45;
    spike.rotation.x = Math.sin(a) * 0.45;
    breachGroup.add(spike);
  }

  const breachLight = new THREE.PointLight(0x2fe2ff, isSoftwareGl ? 18 : 34, 65, 1.3);
  breachLight.position.set(0, 6.5, 0);
  breachGroup.add(breachLight);

  // Hydrothermal seabed vents framing the underwater combat arena
  const tentacleMat = lib.armorPlate(0x161d24, 0.76, 0.16);
  for (const [vx, vz] of [[-18, -46], [18, -46], [-12, -64], [12, -64]] as const) {
    const vy = getGroundHeightAt(vx, vz);
    const vent = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(1.4, 3.6, 7)), tentacleMat);
    vent.position.set(vx, vy + 1.4, vz);
    const ventGlow = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.45, 6, 6)), cyanGlow);
    ventGlow.position.set(vx, vy + 3.1, vz);
    root.add(vent, ventGlow);
  }

  // Colossal Sculpted Abyssal Horizon Tentacles arching from the Breach perimeter (TubeGeometry)
  const abyssalTentacles: THREE.Group[] = [];
  for (const [tx, tz, tilt, sc] of [
    [-21, -56, 1, 1.08],
    [21, -58, -1, 1.22],
    [-27, -72, 1, 0.98],
    [27, -74, -1, 1.12]
  ] as const) {
    const tGrp = new THREE.Group();
    tGrp.position.set(tx, SEA_LEVEL - 1.2, tz);
    tGrp.scale.setScalar(sc);
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(tilt * 2.2, 4.2, 0.6),
      new THREE.Vector3(tilt * 4.4, 8.8, -0.4),
      new THREE.Vector3(tilt * 3.1, 12.6, 1.2),
      new THREE.Vector3(tilt * 1.4, 15.2, 2.0)
    ]);
    const tentMesh = new THREE.Mesh(trackGeo(new THREE.TubeGeometry(curve, 18, 0.72, 8, false)), tentacleMat);
    const veinMesh = new THREE.Mesh(trackGeo(new THREE.TubeGeometry(curve, 18, 0.16, 6, false)), crimsonGlow);
    veinMesh.position.z = 0.52;
    const tipGlow = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.42, 8, 8)), crimsonGlow);
    tipGlow.position.set(tilt * 1.4, 15.2, 2.0);
    tGrp.add(tentMesh, veinMesh, tipGlow);
    tGrp.visible = false;
    root.add(tGrp);
    abyssalTentacles.push(tGrp);
  }
  let currentSkyMood: SkyMood = 'day';

  // 7. Underwater Ambient Bubbles / Silt Points (visible when submerged)
  const bubbleCount = isSoftwareGl ? 80 : 180;
  const bubblePositions = new Float32Array(bubbleCount * 3);
  for (let i = 0; i < bubbleCount; i++) {
    bubblePositions[i * 3] = (Math.random() - 0.5) * 90;
    bubblePositions[i * 3 + 1] = -12 + Math.random() * 10.5;
    bubblePositions[i * 3 + 2] = -25 - Math.random() * 75;
  }
  const bubbleGeo = trackGeo(new THREE.BufferGeometry());
  bubbleGeo.setAttribute('position', new THREE.BufferAttribute(bubblePositions, 3));
  const bubbleMat = trackMat(
    new THREE.PointsMaterial({
      color: 0x8ef5ff,
      size: 0.42,
      transparent: true,
      opacity: 0.45,
      depthWrite: false
    })
  );
  const bubblePoints = new THREE.Points(bubbleGeo, bubbleMat);
  root.add(bubblePoints);

  // 8. Pooled Splash Drops & Wake Rings for Live Water Interaction
  const splashGeo = trackGeo(new THREE.BoxGeometry(0.28, 0.34, 0.28));
  const splashMat = trackMat(new THREE.MeshBasicMaterial({ color: 0xb6f4ff, transparent: true, opacity: 0.85 }));
  const wakeGeo = trackGeo(new THREE.RingGeometry(0.9, 1.45, 22));
  const wakeMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0x9aeaff,
      transparent: true,
      opacity: 0.75,
      side: THREE.DoubleSide,
      depthWrite: false
    })
  );

  const splashes: SplashParticle[] = [];
  const wakes: WakeRing[] = [];
  const maxSplashes = isSoftwareGl ? 24 : 56;
  const maxWakes = isSoftwareGl ? 10 : 20;

  return {
    root,
    oceanUniforms,
    breachGlow,
    spawnSplash(x: number, y: number, z: number, intensity = 1) {
      const count = Math.min(maxSplashes - splashes.length, Math.round(6 * intensity));
      for (let i = 0; i < count; i++) {
        const mesh = new THREE.Mesh(splashGeo, splashMat);
        mesh.position.set(x + (Math.random() - 0.5) * 1.4, y + 0.2, z + (Math.random() - 0.5) * 1.4);
        root.add(mesh);
        const angle = Math.random() * Math.PI * 2;
        const spd = (1.6 + Math.random() * 3.4) * intensity;
        splashes.push({
          mesh,
          vx: Math.cos(angle) * spd,
          vy: (3.8 + Math.random() * 4.5) * intensity,
          vz: Math.sin(angle) * spd,
          life: 0.65,
          maxLife: 0.65
        });
      }
    },
    spawnWake(x: number, z: number, scale = 1.2) {
      if (wakes.length >= maxWakes) return;
      const mesh = new THREE.Mesh(wakeGeo, wakeMat.clone());
      mesh.rotation.x = -Math.PI / 2;
      mesh.position.set(x, SEA_LEVEL + 0.14, z);
      mesh.scale.setScalar(scale);
      root.add(mesh);
      wakes.push({ mesh, life: 1.0, maxLife: 1.0, baseScale: scale });
    },
    spawnUnderwaterBubbles(x: number, y: number, z: number, intensity = 1) {
      const count = Math.min(maxSplashes - splashes.length, Math.round(5 * intensity));
      for (let i = 0; i < count; i++) {
        const mesh = new THREE.Mesh(splashGeo, bubbleMat);
        mesh.position.set(x + (Math.random() - 0.5) * 1.8, y + Math.random() * 1.1, z + (Math.random() - 0.5) * 1.8);
        root.add(mesh);
        splashes.push({
          mesh,
          vx: (Math.random() - 0.5) * 1.4,
          vy: 2.2 + Math.random() * 2.8,
          vz: (Math.random() - 0.5) * 1.4,
          life: 0.9,
          maxLife: 0.9
        });
      }
    },
    setUnderwaterMode(submerged: boolean, camPos: THREE.Vector3) {
      const isUnder = submerged || camPos.y < SEA_LEVEL - 0.2;
      bubbleMat.opacity = submerged || camPos.y < SEA_LEVEL + 0.5 ? 0.78 : 0.25;
      oceanMat.opacity = submerged || camPos.y < SEA_LEVEL ? 0.68 : 0.88;
      subseaLightMat.opacity = submerged ? 0.35 : 0.22;
      skyDome.visible = !(submerged || camPos.y < SEA_LEVEL - 0.5);
      const showTentacles = currentSkyMood === 'storm' || isUnder;
      for (const tent of abyssalTentacles) {
        tent.visible = showTentacles;
      }
    },
    setSkyMood(mood: SkyMood) {
      currentSkyMood = mood;
      const showTentacles = mood === 'storm';
      for (const tent of abyssalTentacles) {
        tent.visible = showTentacles;
      }
      if (mood === 'sunset') {
        skyUniforms.uTopColor.value.setHex(0x2a4576);
        skyUniforms.uHorizonColor.value.setHex(0xf2a365);
        skyUniforms.uCloudColor.value.setHex(0xffc994);
        skyUniforms.uSunColor.value.setHex(0xffae52);
        skyUniforms.uSunDir.value.set(0.55, 0.16, -0.82).normalize();
        skyUniforms.uCloudDensity.value = 0.58;
        oceanMat.color.setHex(0x1e6080);
      } else if (mood === 'storm') {
        skyUniforms.uTopColor.value.setHex(0x0b1a28);
        skyUniforms.uHorizonColor.value.setHex(0x234459);
        skyUniforms.uCloudColor.value.setHex(0x416075);
        skyUniforms.uSunColor.value.setHex(0x88c8e8);
        skyUniforms.uSunDir.value.set(0.25, 0.58, -0.78).normalize();
        skyUniforms.uCloudDensity.value = 0.76;
        oceanMat.color.setHex(0x0b364a);
      } else {
        skyUniforms.uTopColor.value.setHex(0x2b78c7);
        skyUniforms.uHorizonColor.value.setHex(0xbce4f7);
        skyUniforms.uCloudColor.value.setHex(0xffffff);
        skyUniforms.uSunColor.value.setHex(0xfff1c9);
        skyUniforms.uSunDir.value.set(0.45, 0.48, -0.75).normalize();
        skyUniforms.uCloudDensity.value = 0.48;
        oceanMat.color.setHex(0x168cb4);
      }
    },
    setArenaRing(visible: boolean, x = 0, z = -42, radius = 22) {
      arenaRing.visible = visible;
      arenaRing.position.set(x, Math.max(SEA_LEVEL + 0.22, getGroundHeightAt(x, z) + 0.18), z);
      arenaRing.scale.setScalar(radius);
    },
    update(time: number, dt: number, alertActive: boolean, waveLevel: number) {
      oceanUniforms.uTime.value = time;
      oceanUniforms.uAlert.value = alertActive ? 1 : 0;
      skyUniforms.uTime.value = time;
      if (arenaRing.visible) {
        arenaRingMat.opacity = 0.48 + Math.sin(time * 3.8) * 0.18;
      }

      if (vortexShaderMat.uniforms?.uTime) vortexShaderMat.uniforms.uTime.value = time;
      breachGlow.rotation.z = time * 0.35;
      innerRing.rotation.z = -time * 0.55;
      const breachPulse = 0.62 + Math.sin(time * (alertActive ? 4.2 : 2.1)) * 0.24;
      breachGlowMat.opacity = breachPulse;
      breachGlowMat.color.setHex(alertActive ? 0xff6247 : 0x2ae4ff);
      breachLight.color.setHex(alertActive ? 0xff5a3d : 0x2fe2ff);
      breachLight.intensity = (isSoftwareGl ? 18 : 34) * (0.9 + waveLevel * 0.08 + Math.sin(time * 3) * 0.15);

      foamMat.opacity = 0.24 + Math.sin(time * 2.8) * 0.12;

      abyssalTentacles.forEach((tent, idx) => {
        tent.rotation.z = Math.sin(time * 0.7 + idx * 1.4) * 0.09;
        tent.rotation.x = Math.cos(time * 0.55 + idx * 0.9) * 0.07;
      });

      for (const s of submarines) {
        const angle = time * s.speed + s.phase;
        const nextAngle = angle + (s.speed >= 0 ? 0.05 : -0.05);
        const px = s.cx + Math.cos(angle) * s.rx;
        const pz = s.cz + Math.sin(angle) * s.rz;
        const nx = s.cx + Math.cos(nextAngle) * s.rx;
        const nz = s.cz + Math.sin(nextAngle) * s.rz;
        s.group.position.set(px, s.y + Math.sin(time * 1.2 + s.phase) * 0.45, pz);
        s.group.lookAt(nx, s.group.position.y, nz);
      }

      // Animate rising subsea bubbles
      const bArr = bubbleGeo.attributes.position.array as Float32Array;
      for (let i = 0; i < bubbleCount; i++) {
        bArr[i * 3 + 1] += dt * (1.2 + (i % 3) * 0.35);
        if (bArr[i * 3 + 1] > SEA_LEVEL - 0.15) {
          bArr[i * 3 + 1] = -12.0;
        }
      }
      bubbleGeo.attributes.position.needsUpdate = true;

      // Update splash droplets
      for (let i = splashes.length - 1; i >= 0; i--) {
        const s = splashes[i];
        s.life -= dt;
        if (s.life <= 0) {
          root.remove(s.mesh);
          splashes.splice(i, 1);
        } else {
          s.vy -= 14.5 * dt;
          s.mesh.position.x += s.vx * dt;
          s.mesh.position.y += s.vy * dt;
          s.mesh.position.z += s.vz * dt;
          const sc = Math.max(0.15, s.life / s.maxLife);
          s.mesh.scale.setScalar(sc);
        }
      }

      // Update expanding ocean wakes
      for (let i = wakes.length - 1; i >= 0; i--) {
        const w = wakes[i];
        w.life -= dt;
        if (w.life <= 0) {
          root.remove(w.mesh);
          (w.mesh.material as THREE.Material).dispose();
          wakes.splice(i, 1);
        } else {
          const p = 1 - w.life / w.maxLife;
          w.mesh.scale.setScalar(w.baseScale * (1 + p * 2.4));
          (w.mesh.material as THREE.MeshBasicMaterial).opacity = 0.65 * (1 - p);
        }
      }
    },
    dispose() {
      for (const w of wakes) (w.mesh.material as THREE.Material).dispose();
      for (const g of geometries) g.dispose();
      for (const m of materials) m.dispose();
    }
  };
}
