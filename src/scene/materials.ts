import * as THREE from 'three';

export interface MaterialLibrary {
  textures: THREE.Texture[];
  materials: THREE.Material[];
  maxAnisotropy: number;
  armorPlate: (color: number, roughness?: number, metalness?: number) => THREE.MeshStandardMaterial;
  wetAsphalt: () => THREE.MeshStandardMaterial;
  hazardStripe: () => THREE.MeshStandardMaterial;
  cityFacade: () => THREE.MeshStandardMaterial;
  waterfallFlow: () => THREE.ShaderMaterial;
  hologramScreen: (title: string, subtitle: string) => THREE.MeshBasicMaterial;
  volumetricHolo: (colorHex: number, title: string, subtitle: string) => THREE.ShaderMaterial;
  holoBlueprintMat: (colorHex: number) => THREE.ShaderMaterial;
  contactShadow: () => THREE.MeshBasicMaterial;
  steamMist: () => THREE.MeshBasicMaterial;
  emissiveGlow: (color: number, intensity?: number) => THREE.MeshStandardMaterial;
  glassShowcase: (isSoftwareGl?: boolean) => THREE.Material;
  concreteWall: (color?: number) => THREE.MeshStandardMaterial;
  seabedRock: () => THREE.MeshStandardMaterial;
  grassCoast: () => THREE.MeshStandardMaterial;
  sandShore: () => THREE.MeshStandardMaterial;
  portConcrete: (color?: number) => THREE.MeshStandardMaterial;
  dispose: () => void;
}

function createArmorCanvasTexture(): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  // Weathered naval steel base with subtle tonal panel variation (PDF Page 2)
  ctx.fillStyle = '#aebbc6';
  ctx.fillRect(0, 0, 512, 512);

  const grad = ctx.createLinearGradient(0, 0, 512, 512);
  grad.addColorStop(0, 'rgba(255, 255, 255, 0.08)');
  grad.addColorStop(0.5, 'rgba(20, 32, 44, 0.08)');
  grad.addColorStop(1, 'rgba(12, 22, 32, 0.14)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 512);

  // Heavy industrial panel seams & beveled armor borders
  ctx.strokeStyle = 'rgba(9, 18, 28, 0.68)';
  ctx.lineWidth = 5;
  ctx.strokeRect(4, 4, 504, 504);
  ctx.beginPath();
  ctx.moveTo(0, 256);
  ctx.lineTo(512, 256);
  ctx.moveTo(256, 0);
  ctx.lineTo(256, 256);
  ctx.moveTo(92, 256);
  ctx.lineTo(92, 512);
  ctx.moveTo(358, 0);
  ctx.lineTo(358, 512);
  ctx.moveTo(0, 126);
  ctx.lineTo(256, 126);
  ctx.moveTo(256, 384);
  ctx.lineTo(512, 384);
  ctx.stroke();

  // Edge-highlight bevel reflection along panel lines
  ctx.strokeStyle = 'rgba(232, 246, 255, 0.24)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(6, 259);
  ctx.lineTo(506, 259);
  ctx.moveTo(259, 6);
  ctx.lineTo(259, 252);
  ctx.stroke();

  // Subtle recessed access hatches & industrial warning stencils
  ctx.fillStyle = 'rgba(255, 255, 255, 0.14)';
  ctx.fillRect(14, 14, 228, 104);
  ctx.fillStyle = 'rgba(10, 18, 26, 0.24)';
  ctx.fillRect(268, 268, 230, 108);
  ctx.fillStyle = 'rgba(255, 148, 56, 0.22)';
  ctx.fillRect(22, 466, 118, 14);
  ctx.fillRect(380, 22, 92, 11);

  // Rivets & maintenance bolts along panel edges
  ctx.fillStyle = 'rgba(15, 26, 38, 0.84)';
  for (let i = 24; i < 492; i += 32) {
    ctx.beginPath();
    ctx.arc(i, 18, 3.3, 0, Math.PI * 2);
    ctx.arc(i, 494, 3.3, 0, Math.PI * 2);
    ctx.arc(i, 244, 2.5, 0, Math.PI * 2);
    ctx.fill();
  }

  // Rust spots, scorch wear, scratches & rain grime streaks
  for (let i = 0; i < 140; i++) {
    const x = (i * 79) % 512;
    const y = (i * 137) % 512;
    if (i % 7 === 0) {
      ctx.fillStyle = 'rgba(156, 82, 34, 0.15)';
      ctx.fillRect(x, y, 14, 22 + (i % 24));
    } else {
      ctx.fillStyle = i % 3 === 0 ? 'rgba(6, 12, 18, 0.18)' : 'rgba(236, 246, 255, 0.12)';
      ctx.fillRect(x, y, i % 4 === 0 ? 32 : 3, i % 4 === 0 ? 2 : 24 + (i % 42));
    }
  }
  return canvas;
}

function createArmorBumpCanvas(): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, 512, 512);

  // Recessed grooves for panel seams
  ctx.strokeStyle = '#202020';
  ctx.lineWidth = 6;
  ctx.strokeRect(4, 4, 504, 504);
  ctx.beginPath();
  ctx.moveTo(0, 256);
  ctx.lineTo(512, 256);
  ctx.moveTo(256, 0);
  ctx.lineTo(256, 256);
  ctx.moveTo(92, 256);
  ctx.lineTo(92, 512);
  ctx.moveTo(358, 0);
  ctx.lineTo(358, 512);
  ctx.stroke();

  // Raised rivets & micro grain
  ctx.fillStyle = '#d8d8d8';
  for (let i = 24; i < 492; i += 32) {
    ctx.beginPath();
    ctx.arc(i, 18, 3.4, 0, Math.PI * 2);
    ctx.arc(i, 494, 3.4, 0, Math.PI * 2);
    ctx.arc(i, 244, 2.6, 0, Math.PI * 2);
    ctx.fill();
  }
  for (let i = 0; i < 120; i++) {
    const x = (i * 97) % 512;
    const y = (i * 53) % 512;
    ctx.fillStyle = i % 2 === 0 ? '#666666' : '#9c9c9c';
    ctx.fillRect(x, y, i % 3 === 0 ? 24 : 2, 16);
  }
  return canvas;
}

function createArmorRoughnessCanvas(): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#828282';
  ctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 90; i++) {
    const x = (i * 47) % 256;
    const y = (i * 89) % 256;
    ctx.fillStyle = i % 2 === 0 ? '#555555' : '#b8b8b8';
    ctx.fillRect(x, y, 22, 6 + (i % 20));
  }
  ctx.strokeStyle = '#d4d4d4';
  ctx.lineWidth = 3;
  ctx.strokeRect(4, 4, 248, 248);
  return canvas;
}

function createWetAsphaltCanvasTexture(): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;
  // Sunlit coastal military concrete apron base (reads crisply in daylight & sunset)
  ctx.fillStyle = '#4c5964';
  ctx.fillRect(0, 0, 512, 512);

  // Subtle weathered concrete aggregate grain
  for (let i = 0; i < 240; i++) {
    const gx = (i * 73) % 512;
    const gy = (i * 139) % 512;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(218, 232, 240, 0.08)' : 'rgba(28, 38, 46, 0.1)';
    ctx.fillRect(gx, gy, 18 + (i % 18), 10 + (i % 12));
  }

  // Heavy concrete apron slab joints & expansion lines
  ctx.strokeStyle = 'rgba(30, 42, 52, 0.42)';
  ctx.lineWidth = 3;
  for (let p = 0; p <= 512; p += 128) {
    ctx.beginPath();
    ctx.moveTo(p, 0);
    ctx.lineTo(p, 512);
    ctx.moveTo(0, p);
    ctx.lineTo(512, p);
    ctx.stroke();
  }

  // Faint reflective moisture patches catching sky & floodlights
  for (let i = 0; i < 14; i++) {
    const x = ((i * 157) % 420) + 46;
    const y = ((i * 211) % 420) + 46;
    const r = 48 + (i % 4) * 26;
    const grad = ctx.createRadialGradient(x, y, 6, x, y, r);
    grad.addColorStop(0, i % 2 === 0 ? 'rgba(130, 178, 200, 0.22)' : 'rgba(54, 68, 80, 0.22)');
    grad.addColorStop(1, 'rgba(76, 89, 100, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  return canvas;
}

function createGrassCanvasTexture(): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#47763e';
  ctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 320; i++) {
    const x = (i * 67) % 256;
    const y = (i * 113) % 256;
    const r = 6 + (i % 14);
    ctx.fillStyle = i % 3 === 0 ? 'rgba(98, 146, 70, 0.36)' : i % 3 === 1 ? 'rgba(52, 86, 44, 0.34)' : 'rgba(128, 160, 82, 0.24)';
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  return canvas;
}

function createSandCanvasTexture(): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#ccb68e';
  ctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 260; i++) {
    const x = (i * 83) % 256;
    const y = (i * 151) % 256;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(232, 218, 184, 0.32)' : 'rgba(164, 140, 102, 0.28)';
    ctx.fillRect(x, y, 8 + (i % 12), 4 + (i % 8));
  }
  return canvas;
}

function createSeabedCanvasTexture(): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#0d1d26';
  ctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 120; i++) {
    const x = (i * 61) % 256;
    const y = (i * 107) % 256;
    const r = 6 + (i % 16);
    ctx.fillStyle = i % 3 === 0 ? 'rgba(22, 62, 78, 0.45)' : 'rgba(7, 15, 22, 0.48)';
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  return canvas;
}

function createHazardCanvasTexture(): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 64;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#141e26';
  ctx.fillRect(0, 0, 256, 64);
  ctx.fillStyle = '#eb8428';
  for (let x = -64; x < 320; x += 32) {
    ctx.beginPath();
    ctx.moveTo(x, 64);
    ctx.lineTo(x + 16, 64);
    ctx.lineTo(x + 48, 0);
    ctx.lineTo(x + 32, 0);
    ctx.closePath();
    ctx.fill();
  }
  return canvas;
}

function createCityFacadeCanvasTexture(): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;
  // Sunlit coastal glass-and-concrete high-rise facade
  ctx.fillStyle = '#4e6478';
  ctx.fillRect(0, 0, 256, 512);

  // Structural vertical mullions
  ctx.fillStyle = '#6f8596';
  for (let x = 0; x < 256; x += 32) {
    ctx.fillRect(x, 0, 6, 512);
  }

  // Reflective daylight sky-blue glass windows + occasional warm interior panes
  for (let row = 12; row < 500; row += 16) {
    for (let col = 10; col < 246; col += 16) {
      if ((col + row) % 32 === 0) continue;
      const hash = ((row * 31 + col * 17) % 19);
      if (hash < 4) {
        ctx.fillStyle = 'rgba(255, 214, 152, 0.85)';
      } else if (hash < 10) {
        ctx.fillStyle = 'rgba(148, 208, 238, 0.88)';
      } else if (hash < 14) {
        ctx.fillStyle = 'rgba(94, 142, 178, 0.9)';
      } else {
        ctx.fillStyle = 'rgba(54, 82, 108, 0.92)';
      }
      ctx.fillRect(col, row, 9, 8);
    }
  }
  return canvas;
}

function createHologramCanvasTexture(title: string, subtitle: string): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = 'rgba(3, 20, 34, 0.92)';
  ctx.fillRect(0, 0, 512, 256);

  ctx.strokeStyle = '#4beeff';
  ctx.lineWidth = 4;
  ctx.strokeRect(8, 8, 496, 240);

  // Tactical background grid
  ctx.strokeStyle = 'rgba(63, 226, 255, 0.18)';
  ctx.lineWidth = 1;
  for (let x = 32; x < 512; x += 32) {
    ctx.beginPath();
    ctx.moveTo(x, 12);
    ctx.lineTo(x, 244);
    ctx.stroke();
  }
  for (let y = 32; y < 256; y += 32) {
    ctx.beginPath();
    ctx.moveTo(12, y);
    ctx.lineTo(500, y);
    ctx.stroke();
  }

  // Detailed Jaeger Wireframe Schematic on right side (PDF Page 4 & 7)
  ctx.strokeStyle = '#6cf4ff';
  ctx.lineWidth = 2.2;
  // Conn-pod helmet
  ctx.beginPath();
  ctx.moveTo(382, 20);
  ctx.lineTo(404, 20);
  ctx.lineTo(410, 38);
  ctx.lineTo(376, 38);
  ctx.closePath();
  ctx.stroke();
  // Angled pauldrons & armored chest
  ctx.beginPath();
  ctx.moveTo(340, 44);
  ctx.lineTo(446, 44);
  ctx.lineTo(434, 108);
  ctx.lineTo(412, 124);
  ctx.lineTo(374, 124);
  ctx.lineTo(352, 108);
  ctx.closePath();
  ctx.stroke();
  // Left & Right gauntlets
  ctx.strokeRect(322, 54, 24, 68);
  ctx.strokeRect(440, 54, 24, 68);
  // Legs & knee drums
  ctx.strokeRect(360, 128, 26, 88);
  ctx.strokeRect(400, 128, 26, 88);
  // Glowing vortex chest turbine
  ctx.beginPath();
  ctx.arc(393, 78, 15, 0, Math.PI * 2);
  ctx.arc(393, 78, 7, 0, Math.PI * 2);
  ctx.stroke();

  // Telemetry circular dial on left-center
  ctx.strokeStyle = '#5fe8ff';
  ctx.beginPath();
  ctx.arc(268, 150, 26, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeStyle = '#ffb36d';
  ctx.beginPath();
  ctx.arc(268, 150, 26, -Math.PI * 0.5, Math.PI * 0.9);
  ctx.stroke();

  // Telemetry waveform
  ctx.strokeStyle = '#ffb36d';
  ctx.lineWidth = 2;
  ctx.beginPath();
  for (let wx = 26; wx <= 228; wx += 10) {
    const wy = 212 + Math.sin(wx * 0.16) * 14 + Math.cos(wx * 0.08) * 6;
    if (wx === 26) ctx.moveTo(wx, wy);
    else ctx.lineTo(wx, wy);
  }
  ctx.stroke();

  ctx.fillStyle = '#6cf2ff';
  ctx.font = 'bold 24px Arial, sans-serif';
  ctx.fillText(title, 24, 52);
  ctx.fillStyle = '#ffb36d';
  ctx.font = 'bold 15px Arial, sans-serif';
  ctx.fillText(subtitle, 24, 82);
  ctx.fillStyle = '#b4e4f2';
  ctx.font = '13px monospace';
  ctx.fillText('REACTOR VORTEX: EN LÍNEA // 96%', 24, 118);
  ctx.fillText('SISTEMA HIDRÁULICO: PRESIÓN NOMINAL', 24, 144);
  ctx.fillText('SENSORES COSTEROS: BRECHA RASTREADA', 24, 170);
  return canvas;
}

function createContactShadowCanvas(): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(64, 64, 10, 64, 64, 62);
  grad.addColorStop(0, 'rgba(0, 0, 0, 0.75)');
  grad.addColorStop(0.55, 'rgba(0, 0, 0, 0.36)');
  grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);
  return canvas;
}

function createMistCanvas(): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(64, 64, 6, 64, 64, 62);
  grad.addColorStop(0, 'rgba(170, 226, 244, 0.42)');
  grad.addColorStop(0.5, 'rgba(120, 192, 218, 0.16)');
  grad.addColorStop(1, 'rgba(90, 160, 190, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);
  return canvas;
}

export function createMaterialLibrary(renderer: THREE.WebGLRenderer): MaterialLibrary {
  const maxAnisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy() || 1);
  const textures: THREE.Texture[] = [];
  const materials: THREE.Material[] = [];

  const registerTexture = (canvas: HTMLCanvasElement, repeatX = 1, repeatY = 1, isSrgb = true) => {
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = isSrgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    tex.anisotropy = maxAnisotropy;
    if (repeatX !== 1 || repeatY !== 1) {
      tex.wrapS = THREE.RepeatWrapping;
      tex.wrapT = THREE.RepeatWrapping;
      tex.repeat.set(repeatX, repeatY);
    }
    textures.push(tex);
    return tex;
  };

  const armorTex = registerTexture(createArmorCanvasTexture(), 1, 1, true);
  const armorBumpTex = registerTexture(createArmorBumpCanvas(), 1, 1, false);
  const armorRoughTex = registerTexture(createArmorRoughnessCanvas(), 1, 1, false);
  const asphaltTex = registerTexture(createWetAsphaltCanvasTexture(), 22, 22, true);
  const seabedTex = registerTexture(createSeabedCanvasTexture(), 14, 14, true);
  const hazardTex = registerTexture(createHazardCanvasTexture(), 6, 1, true);
  const cityTex = registerTexture(createCityFacadeCanvasTexture(), 1, 2, true);
  const grassTex = registerTexture(createGrassCanvasTexture(), 14, 14, true);
  const sandTex = registerTexture(createSandCanvasTexture(), 12, 12, true);
  const shadowTex = registerTexture(createContactShadowCanvas(), 1, 1, true);
  const mistTex = registerTexture(createMistCanvas(), 1, 1, true);

  return {
    textures,
    materials,
    maxAnisotropy,
    armorPlate(color: number, roughness = 0.42, metalness = 0.74) {
      const mat = new THREE.MeshStandardMaterial({
        color,
        map: armorTex,
        bumpMap: armorBumpTex,
        bumpScale: 0.045,
        roughnessMap: armorRoughTex,
        roughness,
        metalness,
        envMapIntensity: 1.25
      });
      materials.push(mat);
      return mat;
    },
    wetAsphalt() {
      const mat = new THREE.MeshStandardMaterial({
        color: 0xffffff,
        map: asphaltTex,
        roughness: 0.52,
        metalness: 0.14,
        envMapIntensity: 0.85
      });
      materials.push(mat);
      return mat;
    },
    hazardStripe() {
      const mat = new THREE.MeshStandardMaterial({
        color: 0xffffff,
        map: hazardTex,
        roughness: 0.52,
        metalness: 0.25
      });
      materials.push(mat);
      return mat;
    },
    cityFacade() {
      const mat = new THREE.MeshStandardMaterial({
        color: 0xdbe6ef,
        map: cityTex,
        emissive: 0xffe4bd,
        emissiveMap: cityTex,
        emissiveIntensity: 0.28,
        roughness: 0.42,
        metalness: 0.35
      });
      materials.push(mat);
      return mat;
    },
    waterfallFlow() {
      const mat = new THREE.ShaderMaterial({
        uniforms: {
          uTime: { value: 0 }
        },
        vertexShader: `
          varying vec2 vUv;
          void main() {
            vUv = uv;
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          }
        `,
        fragmentShader: `
          uniform float uTime;
          varying vec2 vUv;
          void main() {
            float flowA = sin(vUv.x * 26.0 + sin(vUv.y * 8.0 + uTime * 3.0)) * 0.5 + 0.5;
            float flowB = sin(vUv.y * 18.0 + uTime * 6.5) * 0.5 + 0.5;
            float foam = smoothstep(0.32, 0.92, flowA * 0.6 + flowB * 0.5);
            float baseFade = smoothstep(0.0, 0.22, vUv.y) * smoothstep(1.0, 0.85, vUv.y);
            vec3 col = mix(vec3(0.24, 0.62, 0.78), vec3(0.76, 0.95, 1.0), foam);
            float alpha = clamp(0.25 + foam * 0.45 + (1.0 - vUv.y) * 0.2, 0.15, 0.78) * (0.55 + baseFade * 0.45);
            gl_FragColor = vec4(col, alpha);
          }
        `,
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide
      });
      materials.push(mat);
      return mat;
    },
    hologramScreen(title: string, subtitle: string) {
      const tex = registerTexture(createHologramCanvasTexture(title, subtitle), 1, 1, true);
      const mat = new THREE.MeshBasicMaterial({
        map: tex,
        transparent: true,
        opacity: 0.9,
        side: THREE.DoubleSide
      });
      materials.push(mat);
      return mat;
    },
    volumetricHolo(colorHex: number, title: string, subtitle: string) {
      const tex = registerTexture(createHologramCanvasTexture(title, subtitle), 1, 1, true);
      const mat = new THREE.ShaderMaterial({
        uniforms: {
          uTime: { value: 0 },
          uTex: { value: tex },
          uColor: { value: new THREE.Color(colorHex) }
        },
        vertexShader: `
          varying vec2 vUv;
          varying vec3 vNormalView;
          varying vec3 vViewPos;
          void main() {
            vUv = uv;
            vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
            vViewPos = -mvPos.xyz;
            vNormalView = normalize(normalMatrix * normal);
            gl_Position = projectionMatrix * mvPos;
          }
        `,
        fragmentShader: `
          uniform float uTime;
          uniform sampler2D uTex;
          uniform vec3 uColor;
          varying vec2 vUv;
          varying vec3 vNormalView;
          varying vec3 vViewPos;
          void main() {
            vec4 tex = texture2D(uTex, vUv);
            float scan = 0.78 + 0.22 * sin(vUv.y * 120.0 - uTime * 5.0);
            float sweep = smoothstep(0.08, 0.0, abs(fract(vUv.y - uTime * 0.22) - 0.5));
            vec3 viewDir = normalize(vViewPos);
            float fresnel = pow(1.0 - abs(dot(viewDir, vNormalView)), 2.2);
            vec3 col = tex.rgb * 1.15 * scan + uColor * (fresnel * 0.65 + sweep * 0.4);
            float alpha = clamp(tex.a * 0.84 + sweep * 0.16 + fresnel * 0.2, 0.12, 0.94);
            gl_FragColor = vec4(col, alpha);
          }
        `,
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending
      });
      materials.push(mat);
      return mat;
    },
    holoBlueprintMat(colorHex: number) {
      const mat = new THREE.ShaderMaterial({
        uniforms: {
          uTime: { value: 0 },
          uColor: { value: new THREE.Color(colorHex) }
        },
        vertexShader: `
          varying vec2 vUv;
          varying vec3 vWorldY;
          void main() {
            vUv = uv;
            vec4 worldPos = modelMatrix * vec4(position, 1.0);
            vWorldY = worldPos.xyz;
            gl_Position = projectionMatrix * viewMatrix * worldPos;
          }
        `,
        fragmentShader: `
          uniform float uTime;
          uniform vec3 uColor;
          varying vec2 vUv;
          varying vec3 vWorldY;
          void main() {
            float rings = smoothstep(0.35, 0.98, sin(vWorldY.y * 7.0 - uTime * 3.5) * 0.5 + 0.5);
            float edge = smoothstep(0.0, 0.2, vUv.y) * smoothstep(1.0, 0.75, vUv.y);
            float alpha = (0.14 + rings * 0.24) * edge;
            gl_FragColor = vec4(uColor * (1.1 + rings * 0.5), alpha);
          }
        `,
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending
      });
      materials.push(mat);
      return mat;
    },
    contactShadow() {
      const mat = new THREE.MeshBasicMaterial({
        map: shadowTex,
        transparent: true,
        opacity: 0.56,
        depthWrite: false
      });
      materials.push(mat);
      return mat;
    },
    steamMist() {
      const mat = new THREE.MeshBasicMaterial({
        map: mistTex,
        transparent: true,
        opacity: 0.24,
        depthWrite: false,
        side: THREE.DoubleSide
      });
      materials.push(mat);
      return mat;
    },
    emissiveGlow(color: number, intensity = 1.9) {
      const mat = new THREE.MeshStandardMaterial({
        color,
        emissive: color,
        emissiveIntensity: intensity,
        roughness: 0.22,
        metalness: 0.2
      });
      materials.push(mat);
      return mat;
    },
    glassShowcase(isSoftwareGl = false) {
      const mat = isSoftwareGl
        ? new THREE.MeshStandardMaterial({
            color: 0x62d9f2,
            transparent: true,
            opacity: 0.24,
            roughness: 0.12,
            metalness: 0.35,
            depthWrite: false
          })
        : new THREE.MeshPhysicalMaterial({
            color: 0x76e4f7,
            transparent: true,
            opacity: 0.28,
            roughness: 0.08,
            metalness: 0.1,
            transmission: 0.45,
            ior: 1.45,
            reflectivity: 0.8,
            depthWrite: false
          });
      materials.push(mat);
      return mat;
    },
    concreteWall(color = 0x1b2732) {
      const mat = new THREE.MeshStandardMaterial({
        color,
        map: armorTex,
        bumpMap: armorBumpTex,
        bumpScale: 0.035,
        roughness: 0.86,
        metalness: 0.12
      });
      materials.push(mat);
      return mat;
    },
    seabedRock() {
      const mat = new THREE.MeshStandardMaterial({
        color: 0xffffff,
        map: seabedTex,
        roughness: 0.92,
        metalness: 0.06
      });
      materials.push(mat);
      return mat;
    },
    grassCoast() {
      const mat = new THREE.MeshStandardMaterial({
        color: 0xffffff,
        map: grassTex,
        roughness: 0.92,
        metalness: 0.02
      });
      materials.push(mat);
      return mat;
    },
    sandShore() {
      const mat = new THREE.MeshStandardMaterial({
        color: 0xffffff,
        map: sandTex,
        roughness: 0.95,
        metalness: 0.0
      });
      materials.push(mat);
      return mat;
    },
    portConcrete(color = 0x8a939c) {
      const mat = new THREE.MeshStandardMaterial({
        color,
        map: armorTex,
        bumpMap: armorBumpTex,
        bumpScale: 0.025,
        roughness: 0.84,
        metalness: 0.08
      });
      materials.push(mat);
      return mat;
    },
    dispose() {
      for (const m of materials) m.dispose();
      for (const t of textures) t.dispose();
    }
  };
}
