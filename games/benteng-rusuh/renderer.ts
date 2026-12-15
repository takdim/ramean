import * as THREE from 'three';
import { escapeHtml, isLowQualityMode } from '../_shared/canvas';
import type { BentengStageDef } from './levels';
import {
  getBentengPlayerProgressPct,
  type BentengExpression,
  type BentengPlayerState,
  type BentengRusuhState,
} from './simulation';

interface PlayerRig {
  group: THREE.Group;
  bodyPivot: THREE.Group;
  facePlane: THREE.Mesh;
  leftFoot: THREE.Mesh;
  rightFoot: THREE.Mesh;
  leftArm: THREE.Mesh;
  rightArm: THREE.Mesh;
  shadowDisc: THREE.Mesh;
  turboAura: THREE.Mesh;
  lastExpression: BentengExpression;
  materials: THREE.Material[];
}

interface BurstParticle {
  mesh: THREE.Mesh;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
  rotSpeed: number;
}

interface SplashRing {
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
  life: number;
  maxLife: number;
}

function makeFaceTexture(expression: BentengExpression): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, 128, 128);

  // Rosy cheeks
  ctx.fillStyle = 'rgba(255, 110, 120, 0.38)';
  ctx.beginPath();
  ctx.arc(28, 78, 12, 0, Math.PI * 2);
  ctx.arc(100, 78, 12, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = '#111111';
  ctx.fillStyle = '#111111';
  ctx.lineWidth = 7;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  if (expression === 'panic') {
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.arc(42, 50, 17, 0, Math.PI * 2);
    ctx.arc(86, 50, 17, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#111111';
    ctx.beginPath();
    ctx.arc(42, 50, 5, 0, Math.PI * 2);
    ctx.arc(86, 50, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#38BDF8';
    ctx.beginPath();
    ctx.arc(108, 34, 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#DC2626';
    ctx.beginPath();
    ctx.ellipse(64, 92, 16, 20, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  } else if (expression === 'bonk') {
    const drawX = (cx: number, cy: number) => {
      ctx.beginPath();
      ctx.moveTo(cx - 11, cy - 11);
      ctx.lineTo(cx + 11, cy + 11);
      ctx.moveTo(cx + 11, cy - 11);
      ctx.lineTo(cx - 11, cy + 11);
      ctx.stroke();
    };
    drawX(42, 54);
    drawX(86, 54);
    ctx.beginPath();
    ctx.arc(64, 98, 13, Math.PI * 1.15, Math.PI * 1.85);
    ctx.stroke();
  } else if (expression === 'dive') {
    ctx.beginPath();
    ctx.moveTo(26, 48);
    ctx.lineTo(54, 54);
    ctx.lineTo(28, 60);
    ctx.moveTo(102, 48);
    ctx.lineTo(74, 54);
    ctx.lineTo(100, 60);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(42, 86);
    ctx.quadraticCurveTo(64, 102, 88, 84);
    ctx.stroke();
  } else if (expression === 'focus') {
    ctx.beginPath();
    ctx.moveTo(28, 42);
    ctx.lineTo(54, 52);
    ctx.moveTo(100, 42);
    ctx.lineTo(74, 52);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(42, 59, 8.5, 0, Math.PI * 2);
    ctx.arc(86, 59, 8.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(46, 90);
    ctx.quadraticCurveTo(64, 78, 82, 90);
    ctx.stroke();
  } else if (expression === 'victory') {
    ctx.beginPath();
    ctx.arc(42, 56, 12, Math.PI * 1.1, Math.PI * 1.9);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(86, 56, 12, Math.PI * 1.1, Math.PI * 1.9);
    ctx.stroke();
    ctx.fillStyle = '#FF595E';
    ctx.beginPath();
    ctx.arc(64, 78, 22, 0, Math.PI);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else {
    ctx.beginPath();
    ctx.arc(42, 55, 9, 0, Math.PI * 2);
    ctx.arc(86, 55, 9, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.arc(45, 51, 3.2, 0, Math.PI * 2);
    ctx.arc(89, 51, 3.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(64, 80, 16, 0.12 * Math.PI, 0.88 * Math.PI);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeSeamlessNoiseTexture(size = 256): THREE.DataTexture {
  const perm = new Uint8Array(size * size);
  let seed = 884213;
  for (let i = 0; i < perm.length; i += 1) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    perm[i] = (seed >>> 24) & 255;
  }

  const hashGrid = (gx: number, gy: number, period: number, salt: number): number => {
    const x = ((gx % period) + period) % period;
    const y = ((gy % period) + period) % period;
    const idx = (y * 57 + x * 131 + salt * 977) & (perm.length - 1);
    return (perm[idx] ?? 0) / 255;
  };

  const samplePeriodic = (u: number, v: number, period: number, salt: number): number => {
    const fx = u * period;
    const fy = v * period;
    const ix = Math.floor(fx);
    const iy = Math.floor(fy);
    const tx = fx - ix;
    const ty = fy - iy;
    const ux = tx * tx * (3 - 2 * tx);
    const uy = ty * ty * (3 - 2 * ty);
    const a = hashGrid(ix, iy, period, salt);
    const b = hashGrid(ix + 1, iy, period, salt);
    const c = hashGrid(ix, iy + 1, period, salt);
    const d = hashGrid(ix + 1, iy + 1, period, salt);
    return (a + (b - a) * ux) * (1 - uy) + (c + (d - c) * ux) * uy;
  };

  const fbmPeriodic = (u: number, v: number, salt: number): number => {
    let val = 0;
    let amp = 0.52;
    let freq = 4;
    let norm = 0;
    for (let oct = 0; oct < 4; oct += 1) {
      val += amp * samplePeriodic(u, v, freq, salt + oct * 19);
      norm += amp;
      amp *= 0.5;
      freq *= 2;
    }
    return val / norm;
  };

  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y += 1) {
    const v = y / size;
    for (let x = 0; x < size; x += 1) {
      const u = x / size;
      const o = (y * size + x) * 4;
      data[o] = Math.round(fbmPeriodic(u, v, 1) * 255);
      data[o + 1] = Math.round(fbmPeriodic(u, v, 7) * 255);
      data[o + 2] = Math.round(fbmPeriodic(u, v, 13) * 255);
      data[o + 3] = 255;
    }
  }

  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.needsUpdate = true;
  return tex;
}

function makeFluidShaderMaterial(
  noiseTex: THREE.DataTexture,
  stage: BentengStageDef,
): THREE.ShaderMaterial {
  // Smooth flowing domain-warped liquid shader (mud, water, magma, or ice lake) without circular/dot artifacts
  const isLava = stage.liquidType === 'lava';
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uNoiseTex: { value: noiseTex },
      uCrustColor: { value: new THREE.Color(stage.liquidCrustHex) },
      uBaseColor: { value: new THREE.Color(stage.liquidBaseHex) },
      uGlowColor: { value: new THREE.Color(stage.liquidGlowHex) },
      uHotColor: { value: new THREE.Color(stage.liquidHotHex) },
      uFogColor: { value: new THREE.Color(stage.fogHex) },
      uFogDensity: { value: stage.fogDensity },
      uIsLava: { value: isLava ? 1.0 : 0.0 },
    },
    vertexShader: /* glsl */ `
      uniform float uTime;
      varying vec2 vWorldXZ;
      varying float vWave;
      varying float vCamDist;

      void main() {
        vec4 worldPos = modelMatrix * vec4(position, 1.0);
        float w1 = sin(worldPos.x * 0.22 + uTime * 1.1) * cos(worldPos.z * 0.18 - uTime * 0.78);
        float w2 = sin((worldPos.x - worldPos.z) * 0.14 + uTime * 0.65);
        float wave = (w1 * 0.6 + w2 * 0.4) * 0.18;
        worldPos.y += wave;
        vWorldXZ = worldPos.xz;
        vWave = wave;
        vec4 mvPos = viewMatrix * worldPos;
        vCamDist = -mvPos.z;
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform sampler2D uNoiseTex;
      uniform vec3 uCrustColor;
      uniform vec3 uBaseColor;
      uniform vec3 uGlowColor;
      uniform vec3 uHotColor;
      uniform vec3 uFogColor;
      uniform float uFogDensity;
      uniform float uIsLava;

      varying vec2 vWorldXZ;
      varying float vWave;
      varying float vCamDist;

      void main() {
        vec2 uv = vWorldXZ * 0.042;
        vec3 s1 = texture2D(uNoiseTex, uv + vec2(uTime * 0.015, -uTime * 0.011)).rgb;
        vec2 warp1 = (s1.rg - 0.5) * 0.34;
        vec3 s2 = texture2D(uNoiseTex, uv * 1.38 + warp1 + vec2(-uTime * 0.012, uTime * 0.014)).rgb;
        vec2 warp2 = (s2.gb - 0.5) * 0.25;
        float n = texture2D(uNoiseTex, uv * 1.2 + warp1 + warp2 + vec2(uTime * 0.008, uTime * 0.006)).r;

        vec3 col = mix(uCrustColor, uBaseColor, smoothstep(0.22, 0.56, n));
        float ridge = 1.0 - abs(n * 2.0 - 1.0);
        float sheen = smoothstep(0.62, 0.94, ridge) * (uIsLava > 0.5 ? 1.15 : 0.72);
        col = mix(col, uGlowColor, clamp(smoothstep(0.55, 0.85, n) * 0.65 + sheen * 0.55, 0.0, 1.0));
        col = mix(col, uHotColor, smoothstep(0.84, 0.98, ridge) * (uIsLava > 0.5 ? 0.9 : 0.42));
        col += vec3(vWave * 0.16);

        float fogFactor = 1.0 - exp(-uFogDensity * uFogDensity * vCamDist * vCamDist);
        col = mix(col, uFogColor, clamp(fogFactor, 0.0, 1.0));
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
}

function makeDeckTexture(primaryHex: string, trimHex: string, striped = false): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = primaryHex;
  ctx.fillRect(0, 0, 256, 256);

  if (striped) {
    ctx.fillStyle = trimHex;
    for (let i = -256; i < 512; i += 44) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i + 20, 0);
      ctx.lineTo(i + 20 + 64, 256);
      ctx.lineTo(i + 64, 256);
      ctx.closePath();
      ctx.fill();
    }
  } else {
    // Crisp wooden plank / tile grid lines
    ctx.strokeStyle = 'rgba(0,0,0,0.16)';
    ctx.lineWidth = 4;
    for (let y = 32; y < 256; y += 32) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(256, y);
      ctx.stroke();
    }
    ctx.strokeStyle = trimHex;
    ctx.lineWidth = 10;
    ctx.strokeRect(5, 5, 246, 246);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

function makeConveyorTexture(tintHex: string, dirX: number, dirZ: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = tintHex;
  ctx.fillRect(0, 0, 256, 256);

  // Chevrons pointing in conveyor push direction
  ctx.strokeStyle = '#FACC15';
  ctx.lineWidth = 14;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.save();
  ctx.translate(128, 128);
  const angle = Math.atan2(dirX, -dirZ);
  ctx.rotate(angle);
  for (let y = -128; y <= 128; y += 64) {
    ctx.beginPath();
    ctx.moveTo(-58, y + 20);
    ctx.lineTo(0, y - 18);
    ctx.lineTo(58, y + 20);
    ctx.stroke();
  }
  ctx.restore();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

function makeCheckeredTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  const step = 32;
  for (let y = 0; y < 256; y += step) {
    for (let x = 0; x < 256; x += step) {
      ctx.fillStyle = ((x / step + y / step) % 2 === 0) ? '#111111' : '#FFFFFF';
      ctx.fillRect(x, y, step, step);
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

function makeSkyTexture(topHex: string, bottomHex: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 4;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0, topHex);
  grad.addColorStop(1, bottomHex);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 4, 256);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeBannerTexture(text: string, bgHex: string, fgHex: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = bgHex;
  ctx.fillRect(0, 0, 512, 128);
  ctx.strokeStyle = '#111111';
  ctx.lineWidth = 10;
  ctx.strokeRect(5, 5, 502, 118);
  ctx.fillStyle = fgHex;
  ctx.font = '900 40px "Nunito", "Arial Black", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, 256, 66);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export class BentengRusuhRenderer {
  private container: HTMLElement | null = null;
  private threeHost: HTMLDivElement | null = null;
  private hudLayer: HTMLDivElement | null = null;
  private labelLayer: HTMLDivElement | null = null;
  private renderer: THREE.WebGLRenderer | null = null;
  private scene: THREE.Scene | null = null;
  private camera: THREE.PerspectiveCamera | null = null;
  private resizeObserver: ResizeObserver | null = null;

  private builtStageId: string | null = null;
  private builtSeed = -1;
  private fluidMat: THREE.ShaderMaterial | null = null;
  private noiseTex: THREE.DataTexture | null = null;
  private faceTextures = new Map<BentengExpression, THREE.CanvasTexture>();
  private playerRigs = new Map<string, PlayerRig>();
  private platformMeshes = new Map<string, { group: THREE.Group; conveyorTex?: THREE.CanvasTexture; vx: number; vz: number }>();
  private stoneMeshes = new Map<string, { group: THREE.Group; topMat: THREE.MeshStandardMaterial }>();
  private ballMeshes = new Map<string, THREE.Group>();
  private sweeperMeshes = new Map<string, THREE.Group>();
  private puncherMeshes = new Map<string, { head: THREE.Mesh; shaft: THREE.Mesh }>();
  private doorMeshes = new Map<string, THREE.Group>();
  private boulderMeshes = new Map<string, THREE.Mesh>();
  private coinMeshes = new Map<string, THREE.Group>();
  private cpBeacons = new Map<number, THREE.MeshStandardMaterial[]>();
  private windStreaks: THREE.Mesh[] = [];
  private particles: BurstParticle[] = [];
  private splashRings: SplashRing[] = [];
  private camFocusX = 0;
  private camFocusZ = 6;
  private hudTick = 0;
  private projVec = new THREE.Vector3();

  mount(container: HTMLElement): void {
    if (!container) return;
    this.dispose();
    this.container = container;
    container.innerHTML = '';
    container.style.position = 'relative';
    container.style.overflow = 'hidden';

    const threeHost = document.createElement('div');
    threeHost.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;';
    container.appendChild(threeHost);
    this.threeHost = threeHost;

    const labelLayer = document.createElement('div');
    labelLayer.style.cssText = 'position:absolute;inset:0;pointer-events:none;overflow:hidden;z-index:10;';
    container.appendChild(labelLayer);
    this.labelLayer = labelLayer;

    const hudLayer = document.createElement('div');
    hudLayer.style.cssText = 'position:absolute;inset:0;pointer-events:none;z-index:20;';
    container.appendChild(hudLayer);
    this.hudLayer = hudLayer;

    const lowQ = isLowQualityMode();
    const renderer = new THREE.WebGLRenderer({
      antialias: !lowQ,
      powerPreference: 'high-performance',
      alpha: false,
    });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, lowQ ? 1.25 : 2));
    renderer.shadowMap.enabled = !lowQ;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.06;
    renderer.domElement.style.cssText = 'width:100%;height:100%;display:block;';
    threeHost.appendChild(renderer.domElement);
    this.renderer = renderer;

    const scene = new THREE.Scene();
    this.scene = scene;

    const width = Math.max(320, container.clientWidth || 1280);
    const height = Math.max(240, container.clientHeight || 720);
    const camera = new THREE.PerspectiveCamera(48, width / height, 0.5, 280);
    this.camera = camera;
    renderer.setSize(width, height, false);

    if (typeof ResizeObserver !== 'undefined') {
      this.resizeObserver = new ResizeObserver(() => this.handleResize());
      this.resizeObserver.observe(container);
    }

    const expressions: BentengExpression[] = ['happy', 'focus', 'panic', 'dive', 'bonk', 'victory'];
    for (const expr of expressions) {
      this.faceTextures.set(expr, makeFaceTexture(expr));
    }
    this.noiseTex = makeSeamlessNoiseTexture(256);
  }

  private handleResize(): void {
    if (!this.container || !this.renderer || !this.camera) return;
    const width = Math.max(320, this.container.clientWidth || 1280);
    const height = Math.max(240, this.container.clientHeight || 720);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height, false);
  }

  private clearWorld(): void {
    if (!this.scene) return;
    while (this.scene.children.length > 0) {
      this.scene.remove(this.scene.children[0]!);
    }
    this.playerRigs.clear();
    this.platformMeshes.clear();
    this.stoneMeshes.clear();
    this.ballMeshes.clear();
    this.sweeperMeshes.clear();
    this.puncherMeshes.clear();
    this.doorMeshes.clear();
    this.boulderMeshes.clear();
    this.coinMeshes.clear();
    this.cpBeacons.clear();
    this.windStreaks = [];
    this.particles = [];
    this.splashRings = [];
    this.fluidMat = null;
  }

  private buildStageWorld(state: BentengRusuhState): void {
    if (!this.scene || !this.noiseTex) return;
    this.clearWorld();
    const scene = this.scene;
    const stage = state.stage;
    const lowQ = isLowQualityMode();

    scene.background = makeSkyTexture(stage.skyTopHex, stage.skyBottomHex);
    scene.fog = new THREE.FogExp2(stage.fogHex, stage.fogDensity);

    // Lighting
    const hemi = new THREE.HemisphereLight(
      stage.liquidType === 'lava' ? 0xfdba74 : 0xffffff,
      stage.liquidType === 'lava' ? 0x7c2d12 : 0x5b6b7a,
      stage.liquidType === 'lava' ? 0.95 : 1.15,
    );
    scene.add(hemi);

    const sun = new THREE.DirectionalLight(
      stage.liquidType === 'lava' ? 0xffedd5 : 0xfffbeb,
      stage.liquidType === 'lava' ? 1.55 : 1.45,
    );
    sun.position.set(22, 42, 24);
    if (!lowQ) {
      sun.castShadow = true;
      sun.shadow.mapSize.set(1024, 1024);
      sun.shadow.camera.near = 5;
      sun.shadow.camera.far = 160;
      sun.shadow.camera.left = -28;
      sun.shadow.camera.right = 28;
      sun.shadow.camera.top = 45;
      sun.shadow.camera.bottom = -45;
    }
    scene.add(sun);

    // Giant flowing liquid basin beneath the entire obstacle course (worldZ = -simZ)
    const fluidGeo = new THREE.PlaneGeometry(180, stage.finishZ + 120, lowQ ? 28 : 48, lowQ ? 36 : 64);
    fluidGeo.rotateX(-Math.PI / 2);
    const fluidMat = makeFluidShaderMaterial(this.noiseTex, stage);
    const fluidMesh = new THREE.Mesh(fluidGeo, fluidMat);
    fluidMesh.position.set(0, state.config.liquidSurfaceY, -(stage.finishZ * 0.5));
    scene.add(fluidMesh);
    this.fluidMat = fluidMat;

    // 1) Platforms (solid, moving, conveyor, turntable)
    const defaultDeckTex = makeDeckTexture(stage.deckPrimaryHex, stage.deckTrimHex);
    for (const pl of state.platforms) {
      const group = new THREE.Group();
      const thick = pl.thickness ?? 0.95;
      let conveyorTex: THREE.CanvasTexture | undefined;

      if (pl.roundRadius) {
        const topTex = makeDeckTexture(pl.tintHex ?? stage.deckPrimaryHex, stage.accentHex, true);
        const discGeo = new THREE.CylinderGeometry(pl.roundRadius, pl.roundRadius * 0.94, thick, 32);
        const topMat = new THREE.MeshStandardMaterial({ map: topTex, roughness: 0.55 });
        const sideMat = new THREE.MeshStandardMaterial({ color: stage.deckTrimHex, roughness: 0.65 });
        const disc = new THREE.Mesh(discGeo, [sideMat, topMat, sideMat]);
        disc.position.y = -thick * 0.5;
        disc.receiveShadow = true;
        group.add(disc);

        // Support piling into liquid
        const pillar = new THREE.Mesh(
          new THREE.CylinderGeometry(1.4, 1.8, 3.2, 16),
          new THREE.MeshStandardMaterial({ color: '#334155', roughness: 0.8 }),
        );
        pillar.position.y = -thick - 1.5;
        group.add(pillar);
      } else {
        let topMat: THREE.MeshStandardMaterial;
        if (pl.kind === 'conveyor') {
          conveyorTex = makeConveyorTexture(pl.tintHex ?? '#1E293B', pl.conveyorVx ?? 0, pl.conveyorVz ?? 0);
          conveyorTex.repeat.set(Math.max(1, pl.width / 3.5), Math.max(1, pl.depth / 3.5));
          topMat = new THREE.MeshStandardMaterial({ map: conveyorTex, roughness: 0.5 });
        } else {
          const tex = pl.tintHex ? makeDeckTexture(pl.tintHex, stage.deckTrimHex) : defaultDeckTex;
          topMat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.62 });
        }
        const sideMat = new THREE.MeshStandardMaterial({ color: stage.deckTrimHex, roughness: 0.72 });
        const box = new THREE.Mesh(
          new THREE.BoxGeometry(pl.width, thick, pl.depth),
          [sideMat, sideMat, topMat, sideMat, sideMat, sideMat],
        );
        box.position.y = -thick * 0.5;
        box.receiveShadow = true;
        box.castShadow = true;
        group.add(box);

        // Side guard rail stripes on start/checkpoint/finish decks
        if (pl.kind === 'solid') {
          const trimGeo = new THREE.BoxGeometry(0.24, 0.28, pl.depth);
          const trimMat = new THREE.MeshStandardMaterial({ color: stage.accentHex, roughness: 0.45 });
          const leftRail = new THREE.Mesh(trimGeo, trimMat);
          leftRail.position.set(-pl.width * 0.5 + 0.12, 0.08, 0);
          const rightRail = new THREE.Mesh(trimGeo, trimMat);
          rightRail.position.set(pl.width * 0.5 - 0.12, 0.08, 0);
          group.add(leftRail, rightRail);
        }

        // Corner pilings descending into the liquid
        if (pl.kind !== 'moving') {
          const postMat = new THREE.MeshStandardMaterial({ color: '#475569', roughness: 0.8 });
          const postGeo = new THREE.CylinderGeometry(0.28, 0.34, 3.0, 8);
          for (const sx of [-1, 1]) {
            for (const sz of [-1, 1]) {
              const post = new THREE.Mesh(postGeo, postMat);
              post.position.set(
                sx * (pl.width * 0.5 - 0.55),
                -thick - 1.3,
                sz * (pl.depth * 0.5 - 0.55),
              );
              group.add(post);
            }
          }
        }
      }

      group.position.set(pl.currentX, pl.y, -pl.currentZ);
      scene.add(group);
      this.platformMeshes.set(pl.id, {
        group,
        conveyorTex,
        vx: pl.conveyorVx ?? 0,
        vz: pl.conveyorVz ?? 0,
      });
    }

    // 2) Stepping Stones
    const stoneSideColor = stage.liquidType === 'ice' ? '#38BDF8' : stage.liquidType === 'lava' ? '#292524' : '#57534E';
    const stoneTopColor = stage.liquidType === 'ice' ? '#E0F2FE' : stage.liquidType === 'lava' ? '#57534E' : '#A8A29E';
    for (const st of state.stones) {
      const group = new THREE.Group();
      const topMat = new THREE.MeshStandardMaterial({ color: stoneTopColor, roughness: 0.72 });
      const sideMat = new THREE.MeshStandardMaterial({ color: stoneSideColor, roughness: 0.85 });
      const cap = new THREE.Mesh(
        new THREE.CylinderGeometry(st.radius, st.radius * 0.86, 0.56, 8),
        [sideMat, topMat, sideMat],
      );
      cap.position.y = -0.28;
      cap.receiveShadow = true;
      cap.castShadow = true;
      group.add(cap);

      // Subtle ring rim
      const rim = new THREE.Mesh(
        new THREE.TorusGeometry(st.radius * 0.94, 0.08, 6, 16),
        new THREE.MeshStandardMaterial({
          color: stage.liquidType === 'ice' ? '#7DD3FC' : '#D6D3D1',
          roughness: 0.5,
        }),
      );
      rim.rotation.x = Math.PI / 2;
      rim.position.y = -0.02;
      group.add(rim);

      group.position.set(st.x, st.y, -st.z);
      scene.add(group);
      this.stoneMeshes.set(st.id, { group, topMat });
    }

    // 3) Wipeout Big Red Bounce Balls!
    for (const b of state.bounceBalls) {
      const group = new THREE.Group();
      const sphereMat = new THREE.MeshStandardMaterial({
        color: b.colorHex,
        roughness: 0.18,
        metalness: 0.08,
      });
      const sphere = new THREE.Mesh(new THREE.SphereGeometry(b.radius, 24, 20), sphereMat);
      sphere.castShadow = true;
      sphere.receiveShadow = true;
      group.add(sphere);

      // Bright glossy highlight band around the ball equator
      const band = new THREE.Mesh(
        new THREE.TorusGeometry(b.radius * 0.98, 0.09, 10, 28),
        new THREE.MeshStandardMaterial({ color: '#FFFFFF', roughness: 0.25 }),
      );
      band.rotation.x = Math.PI / 2;
      group.add(band);

      // Floating support ring in liquid underneath
      const cradle = new THREE.Mesh(
        new THREE.CylinderGeometry(0.45, 0.65, 2.4, 12),
        new THREE.MeshStandardMaterial({ color: '#1E293B', roughness: 0.7 }),
      );
      cradle.position.y = -b.radius - 0.95;
      group.add(cradle);

      group.position.set(b.x, b.y, -b.z);
      scene.add(group);
      this.ballMeshes.set(b.id, group);
    }

    // 4) Sweeper Bars
    for (const sw of state.sweepers) {
      const pivot = new THREE.Group();
      // Central hub turret
      const hub = new THREE.Mesh(
        new THREE.CylinderGeometry(0.75, 0.95, 1.35, 16),
        new THREE.MeshStandardMaterial({ color: '#1E293B', roughness: 0.45, metalness: 0.3 }),
      );
      hub.position.y = 0.65;
      hub.castShadow = true;
      pivot.add(hub);

      const cap = new THREE.Mesh(
        new THREE.SphereGeometry(0.76, 16, 12),
        new THREE.MeshStandardMaterial({ color: sw.colorHex, roughness: 0.35 }),
      );
      cap.position.y = 1.32;
      pivot.add(cap);

      const barTex = makeDeckTexture(sw.colorHex, '#111111', true);
      barTex.repeat.set(3, 1);
      const barMat = new THREE.MeshStandardMaterial({ map: barTex, roughness: 0.38 });
      const endCapMat = new THREE.MeshStandardMaterial({ color: '#FACC15', roughness: 0.35 });

      for (let a = 0; a < sw.arms; a += 1) {
        const armHolder = new THREE.Group();
        armHolder.rotation.y = -(a * Math.PI * 2) / sw.arms;
        const bar = new THREE.Mesh(
          new THREE.CylinderGeometry(sw.armRadius, sw.armRadius, sw.armLength, 14),
          barMat,
        );
        bar.rotation.z = Math.PI / 2;
        bar.position.set(sw.armLength * 0.5, sw.barHeight, 0);
        bar.castShadow = true;
        armHolder.add(bar);

        const tip = new THREE.Mesh(new THREE.SphereGeometry(sw.armRadius * 1.15, 12, 10), endCapMat);
        tip.position.set(sw.armLength, sw.barHeight, 0);
        armHolder.add(tip);

        pivot.add(armHolder);
      }

      pivot.position.set(sw.x, sw.y, -sw.z);
      scene.add(pivot);
      this.sweeperMeshes.set(sw.id, pivot);
    }

    // 5) Wall Punchers (Hydraulic Boxing Pistons!)
    for (const pu of state.punchers) {
      const dir = pu.side === 'left' ? 1 : -1;
      // Outer fortress wall housing
      const housing = new THREE.Mesh(
        new THREE.BoxGeometry(1.5, pu.height + 0.9, pu.depth + 0.7),
        new THREE.MeshStandardMaterial({ color: '#334155', roughness: 0.65 }),
      );
      housing.position.set(pu.wallX - dir * 0.75, pu.y + (pu.height + 0.9) * 0.5, -pu.z);
      housing.castShadow = true;
      scene.add(housing);

      // Padded ram head
      const ramTex = makeDeckTexture(pu.colorHex, '#FACC15', true);
      const head = new THREE.Mesh(
        new THREE.BoxGeometry(pu.width, pu.height, pu.depth),
        new THREE.MeshStandardMaterial({ map: ramTex, roughness: 0.38 }),
      );
      head.position.set(pu.headCenterX, pu.y + pu.height * 0.5, -pu.z);
      head.castShadow = true;
      scene.add(head);

      // Steel hydraulic shaft connecting housing to ram head
      const shaft = new THREE.Mesh(
        new THREE.CylinderGeometry(0.28, 0.28, 3.6, 10),
        new THREE.MeshStandardMaterial({ color: '#CBD5E1', metalness: 0.65, roughness: 0.25 }),
      );
      shaft.rotation.z = Math.PI / 2;
      shaft.position.set(pu.wallX, pu.y + pu.height * 0.5, -pu.z);
      scene.add(shaft);

      this.puncherMeshes.set(pu.id, { head, shaft });
    }

    // 6) Door Dash Rows!
    const renderedRowFrames = new Set<string>();
    for (const d of state.doors) {
      if (!renderedRowFrames.has(d.rowId)) {
        renderedRowFrames.add(d.rowId);
        // Overhead Japanese/Wipeout gate header spanning the door row
        const header = new THREE.Mesh(
          new THREE.BoxGeometry(10.6, 0.65, 0.75),
          new THREE.MeshStandardMaterial({ color: stage.accentHex, roughness: 0.45 }),
        );
        header.position.set(0, d.y + d.height + 0.35, -d.z);
        header.castShadow = true;
        scene.add(header);

        // Two tall side pillars framing the row
        for (const sx of [-5.1, 5.1]) {
          const pillar = new THREE.Mesh(
            new THREE.BoxGeometry(0.65, d.height + 0.8, 0.75),
            new THREE.MeshStandardMaterial({ color: stage.deckTrimHex, roughness: 0.55 }),
          );
          pillar.position.set(sx, d.y + (d.height + 0.8) * 0.5, -d.z);
          pillar.castShadow = true;
          scene.add(pillar);
        }
      }

      const doorGroup = new THREE.Group();
      const panelColor =
        stage.liquidType === 'ice'
          ? '#67E8F9'
          : stage.liquidType === 'lava'
            ? '#B45309'
            : stage.liquidType === 'water'
              ? '#FB7185'
              : '#FDE68A';
      const frameColor = stage.deckTrimHex;

      // Door leaf
      const leaf = new THREE.Mesh(
        new THREE.BoxGeometry(d.width - 0.14, d.height - 0.14, 0.24),
        new THREE.MeshStandardMaterial({ color: panelColor, roughness: 0.55 }),
      );
      leaf.position.y = d.height * 0.5;
      leaf.castShadow = true;
      doorGroup.add(leaf);

      // Decorative cross-frame on door (Takeshi shoji paper / fortress door style)
      const trimMat = new THREE.MeshStandardMaterial({ color: frameColor, roughness: 0.5 });
      const topBar = new THREE.Mesh(new THREE.BoxGeometry(d.width, 0.2, 0.3), trimMat);
      topBar.position.y = d.height - 0.1;
      const midBar = new THREE.Mesh(new THREE.BoxGeometry(d.width, 0.16, 0.3), trimMat);
      midBar.position.y = d.height * 0.5;
      const leftBar = new THREE.Mesh(new THREE.BoxGeometry(0.18, d.height, 0.3), trimMat);
      leftBar.position.set(-d.width * 0.5 + 0.09, d.height * 0.5, 0);
      const rightBar = new THREE.Mesh(new THREE.BoxGeometry(0.18, d.height, 0.3), trimMat);
      rightBar.position.set(d.width * 0.5 - 0.09, d.height * 0.5, 0);
      doorGroup.add(topBar, midBar, leftBar, rightBar);

      // Center crest emblem
      const crest = new THREE.Mesh(
        new THREE.CylinderGeometry(0.32, 0.32, 0.32, 12),
        new THREE.MeshStandardMaterial({ color: '#FACC15', roughness: 0.35, metalness: 0.25 }),
      );
      crest.rotation.x = Math.PI / 2;
      crest.position.y = d.height * 0.55;
      doorGroup.add(crest);

      doorGroup.position.set(d.x, d.y, -d.z);
      scene.add(doorGroup);
      this.doorMeshes.set(d.id, doorGroup);
    }

    // 7) Rolling Boulders
    for (const b of state.boulders) {
      const boulder = new THREE.Mesh(
        new THREE.DodecahedronGeometry(b.radius, 1),
        new THREE.MeshStandardMaterial({
          color: b.colorHex,
          roughness: stage.liquidType === 'ice' ? 0.3 : 0.85,
          flatShading: true,
        }),
      );
      boulder.position.set(b.x, b.y + b.radius, -b.currentZ);
      boulder.castShadow = true;
      scene.add(boulder);
      this.boulderMeshes.set(b.id, boulder);
    }

    // 8) Collectible Lampions / Star Coins
    for (const c of state.coins) {
      const group = new THREE.Group();
      const body = new THREE.Mesh(
        new THREE.OctahedronGeometry(c.golden ? 0.55 : 0.44, 0),
        new THREE.MeshStandardMaterial({
          color: c.golden ? '#FACC15' : '#FB923C',
          emissive: c.golden ? '#D97706' : '#EA580C',
          emissiveIntensity: 0.45,
          roughness: 0.25,
          metalness: 0.3,
        }),
      );
      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(c.golden ? 0.72 : 0.58, 0.06, 8, 20),
        new THREE.MeshBasicMaterial({ color: c.golden ? '#FEF08A' : '#FED7AA' }),
      );
      group.add(body, ring);
      group.position.set(c.x, c.y, -c.z);
      scene.add(group);
      this.coinMeshes.set(c.id, group);
    }

    // 9) Checkpoint Arches
    for (const cp of stage.checkpoints) {
      const arch = new THREE.Group();
      const postMat = new THREE.MeshStandardMaterial({ color: stage.accentHex, roughness: 0.45 });
      const beaconMats: THREE.MeshStandardMaterial[] = [];

      for (const sx of [-cp.width * 0.48, cp.width * 0.48]) {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.32, 4.6, 12), postMat);
        post.position.set(sx, 2.3, 0);
        post.castShadow = true;
        arch.add(post);

        const bulbMat = new THREE.MeshStandardMaterial({
          color: '#F87171',
          emissive: '#EF4444',
          emissiveIntensity: 0.6,
        });
        beaconMats.push(bulbMat);
        const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.42, 12, 10), bulbMat);
        bulb.position.set(sx, 4.75, 0);
        arch.add(bulb);
      }

      const bannerTex = makeBannerTexture(`CHECKPOINT ${cp.index}`, '#111111', '#FACC15');
      const banner = new THREE.Mesh(
        new THREE.BoxGeometry(cp.width * 0.96, 0.95, 0.35),
        new THREE.MeshStandardMaterial({ map: bannerTex, roughness: 0.45 }),
      );
      banner.position.set(0, 4.1, 0);
      arch.add(banner);

      arch.position.set(0, cp.y, -cp.z);
      scene.add(arch);
      this.cpBeacons.set(cp.index, beaconMats);
    }

    // 10) Grand Gerbang Raja Benteng (Finish Castle Gate!)
    this.buildFinishCastleGate(scene, stage);

    // 11) Stage-themed environmental decorations flanking the pond
    this.buildStageScenery(scene, stage);

    // 12) Crosswind visual streaks for Snow Castle
    if (stage.windZones.length > 0) {
      const streakMat = new THREE.MeshBasicMaterial({
        color: '#FFFFFF',
        transparent: true,
        opacity: 0.65,
      });
      for (const wz of stage.windZones) {
        for (let i = 0; i < 16; i += 1) {
          const m = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.08, 0.08), streakMat);
          const zSpan = wz.zEnd - wz.zStart;
          m.position.set(
            -6 + (i % 4) * 4,
            0.8 + (i % 3) * 0.9,
            -(wz.zStart + (i / 16) * zSpan),
          );
          m.visible = false;
          scene.add(m);
          this.windStreaks.push(m);
        }
      }
    }

    // 13) Build player rigs
    for (const p of state.players) {
      this.ensurePlayerRig(p);
    }
  }

  private buildFinishCastleGate(scene: THREE.Scene, stage: BentengStageDef): void {
    const gate = new THREE.Group();
    const pillarMat = new THREE.MeshStandardMaterial({ color: '#DC2626', roughness: 0.4 });
    const roofMat = new THREE.MeshStandardMaterial({ color: '#1E293B', roughness: 0.55 });
    const goldMat = new THREE.MeshStandardMaterial({
      color: '#FACC15',
      emissive: '#B45309',
      emissiveIntensity: 0.35,
      metalness: 0.45,
      roughness: 0.25,
    });

    // Checkered finish strip on deck
    const stripTex = makeCheckeredTexture();
    stripTex.repeat.set(6, 1);
    const strip = new THREE.Mesh(
      new THREE.PlaneGeometry(11.6, 1.8),
      new THREE.MeshStandardMaterial({ map: stripTex, roughness: 0.6 }),
    );
    strip.rotation.x = -Math.PI / 2;
    strip.position.set(0, 0.04, 0);
    gate.add(strip);

    // Twin fortress towers
    for (const sx of [-5.2, 5.2]) {
      const col = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.68, 6.2, 14), pillarMat);
      col.position.set(sx, 3.1, 0);
      col.castShadow = true;
      gate.add(col);

      const base = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.9, 1.6), roofMat);
      base.position.set(sx, 0.45, 0);
      gate.add(base);
    }

    // Pagoda double roof beam
    const beam = new THREE.Mesh(new THREE.BoxGeometry(12.6, 0.9, 1.4), pillarMat);
    beam.position.set(0, 5.6, 0);
    gate.add(beam);

    const lowerRoof = new THREE.Mesh(new THREE.BoxGeometry(14.2, 0.55, 2.5), roofMat);
    lowerRoof.position.set(0, 6.35, 0);
    gate.add(lowerRoof);

    const upperRoof = new THREE.Mesh(new THREE.ConeGeometry(4.2, 2.2, 4), roofMat);
    upperRoof.rotation.y = Math.PI / 4;
    upperRoof.position.set(0, 7.7, 0);
    gate.add(upperRoof);

    const crownOrb = new THREE.Mesh(new THREE.OctahedronGeometry(0.85, 0), goldMat);
    crownOrb.position.set(0, 9.2, 0);
    gate.add(crownOrb);

    const bannerTex = makeBannerTexture('🏯 GERBANG RAJA FINIS!', '#FACC15', '#111111');
    const sign = new THREE.Mesh(
      new THREE.BoxGeometry(9.2, 1.35, 0.35),
      new THREE.MeshStandardMaterial({ map: bannerTex, roughness: 0.38 }),
    );
    sign.position.set(0, 4.9, 0.65);
    gate.add(sign);

    gate.position.set(0, stage.finishY, -stage.finishZ);
    scene.add(gate);
  }

  private buildStageScenery(scene: THREE.Scene, stage: BentengStageDef): void {
    const lowQ = isLowQualityMode();
    const stepZ = lowQ ? 24 : 16;

    for (let z = 6; z <= stage.finishZ + 12; z += stepZ) {
      for (const side of [-1, 1]) {
        const x = side * (11.8 + ((z * 7) % 5));
        const deco = new THREE.Group();

        if (stage.id === 'takeshi') {
          // Pagoda festival banner pole + red lantern
          const pole = new THREE.Mesh(
            new THREE.CylinderGeometry(0.18, 0.24, 9.5, 8),
            new THREE.MeshStandardMaterial({ color: '#78350F', roughness: 0.8 }),
          );
          pole.position.y = 2.5;
          deco.add(pole);

          const flag = new THREE.Mesh(
            new THREE.BoxGeometry(0.12, 3.2, 1.3),
            new THREE.MeshStandardMaterial({ color: z % 32 === 6 ? '#DC2626' : '#FACC15', roughness: 0.5 }),
          );
          flag.position.set(-side * 0.75, 5.2, 0);
          deco.add(flag);

          const lantern = new THREE.Mesh(
            new THREE.SphereGeometry(0.55, 10, 8),
            new THREE.MeshStandardMaterial({ color: '#EF4444', emissive: '#DC2626', emissiveIntensity: 0.55 }),
          );
          lantern.position.set(-side * 0.75, 3.1, 0);
          deco.add(lantern);
        } else if (stage.id === 'wipeout') {
          // Tropical palm / beach umbrella buoy tower
          const buoy = new THREE.Mesh(
            new THREE.CylinderGeometry(1.6, 2.0, 2.2, 12),
            new THREE.MeshStandardMaterial({ color: '#FFFFFF', roughness: 0.4 }),
          );
          buoy.position.y = -1.6;
          deco.add(buoy);

          const pole = new THREE.Mesh(
            new THREE.CylinderGeometry(0.14, 0.14, 5.0, 8),
            new THREE.MeshStandardMaterial({ color: '#F8FAFC' }),
          );
          pole.position.y = 1.6;
          deco.add(pole);

          const umbrella = new THREE.Mesh(
            new THREE.ConeGeometry(2.3, 1.2, 8),
            new THREE.MeshStandardMaterial({ color: side > 0 ? '#EF4444' : '#FACC15', roughness: 0.45 }),
          );
          umbrella.position.y = 4.2;
          deco.add(umbrella);
        } else if (stage.id === 'kawah') {
          // Jagged volcanic basalt crag + glowing brazier flame
          const rock = new THREE.Mesh(
            new THREE.ConeGeometry(2.4 + (z % 3) * 0.5, 8.5 + (z % 4), 6),
            new THREE.MeshStandardMaterial({ color: '#292524', roughness: 0.92, flatShading: true }),
          );
          rock.position.y = 1.6;
          deco.add(rock);

          const flame = new THREE.Mesh(
            new THREE.OctahedronGeometry(0.65, 0),
            new THREE.MeshStandardMaterial({ color: '#FACC15', emissive: '#F97316', emissiveIntensity: 0.9 }),
          );
          flame.position.set(-side * 1.4, 3.2, 0);
          deco.add(flame);
        } else {
          // Snow-capped pine tree & crystal spire
          const trunk = new THREE.Mesh(
            new THREE.CylinderGeometry(0.32, 0.42, 2.5, 8),
            new THREE.MeshStandardMaterial({ color: '#78350F' }),
          );
          trunk.position.y = -0.5;
          deco.add(trunk);

          const tier1 = new THREE.Mesh(
            new THREE.ConeGeometry(2.1, 3.4, 7),
            new THREE.MeshStandardMaterial({ color: '#0F766E', roughness: 0.75 }),
          );
          tier1.position.y = 2.0;
          const tier2 = new THREE.Mesh(
            new THREE.ConeGeometry(1.5, 2.6, 7),
            new THREE.MeshStandardMaterial({ color: '#F8FAFC', roughness: 0.5 }),
          );
          tier2.position.y = 4.0;
          deco.add(tier1, tier2);
        }

        deco.position.set(x, 0, -z);
        scene.add(deco);
      }
    }
  }

  private ensurePlayerRig(p: BentengPlayerState): PlayerRig {
    const existing = this.playerRigs.get(p.id);
    if (existing) return existing;

    const group = new THREE.Group();
    const bodyPivot = new THREE.Group();
    group.add(bodyPivot);

    const bodyMat = new THREE.MeshStandardMaterial({ color: p.color, roughness: 0.36 });
    const shoeMat = new THREE.MeshStandardMaterial({ color: '#1E293B', roughness: 0.5 });
    const materials: THREE.Material[] = [bodyMat, shoeMat];

    // Chunky bean body
    const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.42, 0.44, 8, 16), bodyMat);
    body.position.y = 0.72;
    body.castShadow = true;
    bodyPivot.add(body);

    // Little Takeshi headband!
    const bandMat = new THREE.MeshStandardMaterial({ color: '#FFFFFF', roughness: 0.4 });
    materials.push(bandMat);
    const headband = new THREE.Mesh(new THREE.TorusGeometry(0.39, 0.06, 8, 20), bandMat);
    headband.rotation.x = Math.PI / 2;
    headband.position.y = 1.03;
    bodyPivot.add(headband);

    // Expressive face decal (faces camera / forward direction)
    const faceMat = new THREE.MeshBasicMaterial({
      map: this.faceTextures.get('happy'),
      transparent: true,
      depthWrite: false,
    });
    materials.push(faceMat);
    const facePlane = new THREE.Mesh(new THREE.PlaneGeometry(0.62, 0.62), faceMat);
    facePlane.position.set(0, 0.84, 0.41);
    bodyPivot.add(facePlane);

    // Arms & Feet
    const armGeo = new THREE.CapsuleGeometry(0.11, 0.24, 6, 8);
    const leftArm = new THREE.Mesh(armGeo, bodyMat);
    leftArm.position.set(-0.5, 0.72, 0);
    const rightArm = new THREE.Mesh(armGeo, bodyMat);
    rightArm.position.set(0.5, 0.72, 0);
    bodyPivot.add(leftArm, rightArm);

    const footGeo = new THREE.SphereGeometry(0.18, 10, 8);
    const leftFoot = new THREE.Mesh(footGeo, shoeMat);
    leftFoot.position.set(-0.2, 0.18, 0);
    const rightFoot = new THREE.Mesh(footGeo, shoeMat);
    rightFoot.position.set(0.2, 0.18, 0);
    bodyPivot.add(leftFoot, rightFoot);

    // Ground shadow disc (essential for 3D jump landing clarity!)
    const shadowMat = new THREE.MeshBasicMaterial({
      color: '#000000',
      transparent: true,
      opacity: 0.34,
      depthWrite: false,
    });
    materials.push(shadowMat);
    const shadowDisc = new THREE.Mesh(new THREE.CircleGeometry(0.54, 18), shadowMat);
    shadowDisc.rotation.x = -Math.PI / 2;
    shadowDisc.position.y = 0.04;
    group.add(shadowDisc);

    // Golden turbo aura ring
    const auraMat = new THREE.MeshBasicMaterial({
      color: '#FACC15',
      transparent: true,
      opacity: 0.75,
      side: THREE.DoubleSide,
    });
    materials.push(auraMat);
    const turboAura = new THREE.Mesh(new THREE.RingGeometry(0.58, 0.78, 24), auraMat);
    turboAura.rotation.x = -Math.PI / 2;
    turboAura.position.y = 0.12;
    turboAura.visible = false;
    group.add(turboAura);

    this.scene?.add(group);
    const rig: PlayerRig = {
      group,
      bodyPivot,
      facePlane,
      leftFoot,
      rightFoot,
      leftArm,
      rightArm,
      shadowDisc,
      turboAura,
      lastExpression: 'happy',
      materials,
    };
    this.playerRigs.set(p.id, rig);
    return rig;
  }

  spawnBurst(
    simX: number,
    y: number,
    simZ: number,
    colorHex: string,
    count = 10,
    speed = 7.5,
  ): void {
    if (!this.scene) return;
    const mat = new THREE.MeshBasicMaterial({ color: colorHex });
    const geo = new THREE.BoxGeometry(0.24, 0.24, 0.24);
    for (let i = 0; i < count; i += 1) {
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(simX, y, -simZ);
      const ang = (Math.PI * 2 * i) / count + Math.random() * 0.4;
      const spd = speed * (0.45 + Math.random() * 0.75);
      this.scene.add(mesh);
      this.particles.push({
        mesh,
        vx: Math.cos(ang) * spd,
        vy: 3.5 + Math.random() * speed * 0.85,
        vz: Math.sin(ang) * spd,
        life: 0,
        maxLife: 0.55 + Math.random() * 0.35,
        rotSpeed: (Math.random() - 0.5) * 14,
      });
    }
  }

  spawnSplash(simX: number, simZ: number, colorHex: string, surfaceY: number): void {
    if (!this.scene) return;
    this.spawnBurst(simX, surfaceY + 0.35, simZ, colorHex, 16, 9.2);
    const mat = new THREE.MeshBasicMaterial({
      color: colorHex,
      transparent: true,
      opacity: 0.88,
      side: THREE.DoubleSide,
    });
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.55, 1.05, 24), mat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(simX, surfaceY + 0.14, -simZ);
    this.scene.add(ring);
    this.splashRings.push({ mesh: ring, mat, life: 0, maxLife: 0.72 });
  }

  render(
    state: BentengRusuhState,
    phase: 'idle' | 'countdown' | 'playing' | 'finished',
    countdownSec: number,
    dt: number,
  ): void {
    if (!this.renderer || !this.scene || !this.camera) return;

    if (this.builtStageId !== state.stage.id || this.builtSeed !== state.seed) {
      this.buildStageWorld(state);
      this.builtStageId = state.stage.id;
      this.builtSeed = state.seed;
      this.camFocusX = 0;
      this.camFocusZ = 5;
    }

    // Animate fluid shader
    if (this.fluidMat?.uniforms.uTime) {
      this.fluidMat.uniforms.uTime.value = state.elapsed;
    }

    // Update moving platforms & scrolling conveyor textures
    for (const pl of state.platforms) {
      const vis = this.platformMeshes.get(pl.id);
      if (!vis) continue;
      vis.group.position.set(pl.currentX, pl.y, -pl.currentZ);
      if (vis.conveyorTex) {
        vis.conveyorTex.offset.x -= vis.vx * dt * 0.22;
        vis.conveyorTex.offset.y += vis.vz * dt * 0.22;
      }
    }

    // Update stepping stones
    for (const st of state.stones) {
      const vis = this.stoneMeshes.get(st.id);
      if (!vis) continue;
      const wobbleX = st.state === 'wobble' ? Math.sin(state.elapsed * 55) * 0.12 : 0;
      const wobbleRot = st.state === 'wobble' ? Math.sin(state.elapsed * 45) * 0.14 : 0;
      vis.group.position.set(st.x + wobbleX, st.y + st.sinkY, -st.z);
      vis.group.rotation.z = wobbleRot;
      vis.group.visible = st.sinkY > -2.45;
      if (st.state === 'wobble') {
        vis.topMat.emissive.set('#EA580C');
        vis.topMat.emissiveIntensity = 0.55;
      } else {
        vis.topMat.emissive.set('#000000');
        vis.topMat.emissiveIntensity = 0;
      }
    }

    // Update bounce balls squash & stretch
    for (const b of state.bounceBalls) {
      const grp = this.ballMeshes.get(b.id);
      if (!grp) continue;
      const bob = Math.sin(state.elapsed * 2.6 + b.z * 0.4) * 0.08;
      grp.position.y = b.y + bob;
      if (b.squashTimer > 0) {
        const s = Math.sin((b.squashTimer / 0.28) * Math.PI);
        grp.scale.set(1 + s * 0.28, 1 - s * 0.26, 1 + s * 0.28);
      } else {
        grp.scale.set(1, 1, 1);
      }
    }

    // Update sweepers (worldZ = -simZ -> negate rotation angle)
    for (const sw of state.sweepers) {
      const grp = this.sweeperMeshes.get(sw.id);
      if (!grp) continue;
      grp.rotation.y = -sw.angle;
    }

    // Update wall punchers
    for (const pu of state.punchers) {
      const vis = this.puncherMeshes.get(pu.id);
      if (!vis) continue;
      vis.head.position.x = pu.headCenterX;
      const shaftMidX = (pu.wallX + pu.headCenterX) * 0.5;
      vis.shaft.position.x = shaftMidX;
      const shaftLen = Math.max(0.2, Math.abs(pu.headCenterX - pu.wallX));
      vis.shaft.scale.set(1, shaftLen / 3.6, 1);
    }

    // Update Door Dash panels
    for (const d of state.doors) {
      const grp = this.doorMeshes.get(d.id);
      if (!grp) continue;
      grp.visible = !d.broken;
      if (!d.broken) {
        const shake = d.bonkShakeTimer > 0 ? Math.sin(state.elapsed * 65) * 0.14 : 0;
        grp.position.set(d.x, d.y, -d.z + shake);
      }
    }

    // Update rolling boulders
    for (const b of state.boulders) {
      const mesh = this.boulderMeshes.get(b.id);
      if (!mesh) continue;
      mesh.position.set(b.x, b.y + b.radius, -b.currentZ);
      mesh.rotation.x = b.rollAngle;
    }

    // Update coins
    for (const c of state.coins) {
      const grp = this.coinMeshes.get(c.id);
      if (!grp) continue;
      grp.visible = !c.collected;
      if (!c.collected) {
        grp.rotation.y = state.elapsed * 2.8 + c.z;
        grp.position.y = c.y + Math.sin(state.elapsed * 3.4 + c.x) * 0.22;
      }
    }

    // Update checkpoint beacons when anyone passes them
    const maxCp = state.players.reduce((m, p) => Math.max(m, p.lastCheckpointIdx), 0);
    for (const [idx, mats] of this.cpBeacons.entries()) {
      const unlocked = maxCp >= idx;
      for (const m of mats) {
        m.color.set(unlocked ? '#22C55E' : '#F87171');
        m.emissive.set(unlocked ? '#16A34A' : '#EF4444');
      }
    }

    // Update crosswind streaks
    const anyWind = state.windZones.some((w) => w.active);
    for (const m of this.windStreaks) {
      m.visible = anyWind;
      if (anyWind) {
        m.position.x += dt * 18;
        if (m.position.x > 8) m.position.x = -8;
      }
    }

    // Update players
    for (const p of state.players) {
      const rig = this.ensurePlayerRig(p);
      const visible = p.alive && p.respawnTimer <= 0;
      rig.group.visible = visible;
      if (!visible) continue;

      // Flicker subtly during spawn invulnerability
      if (p.invulnTimer > 0) {
        rig.bodyPivot.visible = Math.floor(state.elapsed * 16) % 2 === 0;
      } else {
        rig.bodyPivot.visible = true;
      }

      rig.group.position.set(p.x, p.y, -p.z);

      // Rotate character toward facing direction (worldZ = -simZ)
      const targetYaw = Math.atan2(p.facingX, -p.facingZ);
      rig.bodyPivot.rotation.y = targetYaw;

      // Dive belly-flop / Stun tilt / Run bob
      if (p.diveTimer > 0) {
        rig.bodyPivot.rotation.x = 1.05;
        rig.bodyPivot.position.y = 0.1;
      } else if (p.stunTimer > 0) {
        rig.bodyPivot.rotation.x = -0.35;
        rig.bodyPivot.rotation.z = Math.sin(state.elapsed * 34) * 0.3;
        rig.bodyPivot.position.y = 0;
      } else {
        rig.bodyPivot.rotation.x = 0;
        rig.bodyPivot.rotation.z = 0;
        const speed = Math.hypot(p.vx, p.vz);
        const bob = p.grounded && speed > 0.5 ? Math.abs(Math.sin(p.runCycle)) * 0.14 : 0;
        rig.bodyPivot.position.y = p.finished ? Math.abs(Math.sin(p.runCycle)) * 0.32 : bob;
      }

      // Pumping limbs & shove arms
      const swing = Math.sin(p.runCycle) * 0.55;
      rig.leftFoot.position.z = swing * 0.35;
      rig.rightFoot.position.z = -swing * 0.35;
      if (p.shoveAnimTimer > 0) {
        rig.leftArm.rotation.x = -1.45;
        rig.rightArm.rotation.x = -1.45;
      } else if (p.finished) {
        rig.leftArm.rotation.z = 2.4;
        rig.rightArm.rotation.z = -2.4;
        rig.leftArm.rotation.x = 0;
        rig.rightArm.rotation.x = 0;
      } else {
        rig.leftArm.rotation.z = 0;
        rig.rightArm.rotation.z = 0;
        rig.leftArm.rotation.x = -swing * 0.8;
        rig.rightArm.rotation.x = swing * 0.8;
      }

      // Shadow disc stays glued to deck below player (approx y=0.05) and fades with jump height
      const shadowHeight = Math.max(0, p.y);
      rig.shadowDisc.position.y = Math.max(-p.y + 0.06, -3.0);
      const sScale = Math.max(0.45, 1 - shadowHeight * 0.14);
      rig.shadowDisc.scale.set(sScale, sScale, 1);
      rig.shadowDisc.visible = p.y > -0.3;

      // Turbo aura
      rig.turboAura.visible = p.turboTimer > 0;
      if (p.turboTimer > 0) {
        rig.turboAura.rotation.z = state.elapsed * 6;
      }

      // Dynamic facial expression swap
      if (rig.lastExpression !== p.expression) {
        rig.lastExpression = p.expression;
        const faceMat = rig.facePlane.material as THREE.MeshBasicMaterial;
        faceMat.map = this.faceTextures.get(p.expression) ?? null;
        faceMat.needsUpdate = true;
      }
    }

    // Update burst particles
    for (let i = this.particles.length - 1; i >= 0; i -= 1) {
      const pt = this.particles[i]!;
      pt.life += dt;
      if (pt.life >= pt.maxLife) {
        this.scene.remove(pt.mesh);
        this.particles.splice(i, 1);
        continue;
      }
      pt.vy -= 20 * dt;
      pt.mesh.position.x += pt.vx * dt;
      pt.mesh.position.y += pt.vy * dt;
      pt.mesh.position.z += pt.vz * dt;
      pt.mesh.rotation.x += pt.rotSpeed * dt;
      pt.mesh.rotation.y += pt.rotSpeed * dt;
      const scale = Math.max(0.01, 1 - pt.life / pt.maxLife);
      pt.mesh.scale.setScalar(scale);
    }

    // Update splash rings
    for (let i = this.splashRings.length - 1; i >= 0; i -= 1) {
      const sr = this.splashRings[i]!;
      sr.life += dt;
      if (sr.life >= sr.maxLife) {
        this.scene.remove(sr.mesh);
        sr.mat.dispose();
        this.splashRings.splice(i, 1);
        continue;
      }
      const prog = sr.life / sr.maxLife;
      sr.mesh.scale.setScalar(1 + prog * 3.4);
      sr.mat.opacity = (1 - prog) * 0.85;
    }

    // Dynamic 3/4 TV broadcast camera following leader + active pack
    const active = state.players.filter((p) => p.alive);
    let targetZ = 5;
    let targetX = 0;
    if (active.length > 0) {
      const sortedZ = [...active].map((p) => p.z).sort((a, b) => b - a);
      const leaderZ = sortedZ[0] ?? 5;
      const avgZ = active.reduce((s, p) => s + p.z, 0) / active.length;
      // Bias strongly toward leader so front action is always framed, while gently tracking pack
      targetZ = leaderZ * 0.72 + avgZ * 0.28;
      targetX = active.reduce((s, p) => s + p.x, 0) / active.length;
    }
    const smooth = Math.min(1, dt * 4.5);
    this.camFocusZ += (targetZ - this.camFocusZ) * smooth;
    this.camFocusX += (targetX * 0.35 - this.camFocusX) * smooth;

    const shakeX = state.cameraShake > 0 ? (Math.random() - 0.5) * state.cameraShake * 0.8 : 0;
    const shakeY = state.cameraShake > 0 ? (Math.random() - 0.5) * state.cameraShake * 0.8 : 0;

    this.camera.position.set(
      this.camFocusX + shakeX,
      11.6 + shakeY,
      -this.camFocusZ + 14.8,
    );
    this.camera.lookAt(this.camFocusX * 0.7, 0.8, -this.camFocusZ - 7.5);

    this.renderer.render(this.scene, this.camera);

    // Project floating player labels & comic speech bubbles
    this.updateFloatingLabels(state);

    // Throttle HUD DOM updates (~12 Hz) for zero frame stutter
    this.hudTick += dt;
    if (this.hudTick >= 0.08 || phase === 'countdown') {
      this.hudTick = 0;
      this.updateHud(state, phase, countdownSec);
    }
  }

  private updateFloatingLabels(state: BentengRusuhState): void {
    if (!this.labelLayer || !this.camera || !this.container) return;
    const w = this.container.clientWidth || 1280;
    const h = this.container.clientHeight || 720;

    let html = '';
    for (const p of state.players) {
      if (!p.alive || p.respawnTimer > 0) continue;
      this.projVec.set(p.x, p.y + 1.65, -p.z);
      this.projVec.project(this.camera);
      if (this.projVec.z > 1) continue;
      const sx = (this.projVec.x * 0.5 + 0.5) * w;
      const sy = (-this.projVec.y * 0.5 + 0.5) * h;
      if (sx < -80 || sx > w + 80 || sy < -60 || sy > h + 60) continue;

      const hearts =
        state.mode === 'gugur' ? ` ${'❤️'.repeat(Math.max(0, p.lives))}` : '';
      const bubble = p.speech
        ? `<div style="margin-bottom:3px;background:#FFF8E7;color:#111111;border:2px solid #111111;border-radius:999px;padding:2px 8px;font-size:11px;font-weight:900;white-space:nowrap;box-shadow:2px 2px 0 #111111;">${escapeHtml(p.speech)}</div>`
        : '';

      html += `<div style="position:absolute;left:${sx.toFixed(1)}px;top:${sy.toFixed(1)}px;transform:translate(-50%,-100%);display:flex;flex-direction:column;align-items:center;">
        ${bubble}
        <div style="background:${escapeHtml(p.color)};color:#111111;border:2px solid #111111;border-radius:999px;padding:1px 8px;font-size:11px;font-weight:900;white-space:nowrap;box-shadow:2px 2px 0 #111111;">${escapeHtml(p.name)}${hearts}</div>
      </div>`;
    }
    this.labelLayer.innerHTML = html;
  }

  private updateHud(
    state: BentengRusuhState,
    phase: 'idle' | 'countdown' | 'playing' | 'finished',
    countdownSec: number,
  ): void {
    if (!this.hudLayer) return;

    const timeLeft =
      state.firstFinishElapsed !== null
        ? Math.max(
            0,
            Math.ceil(state.config.finishGraceSec - (state.elapsed - state.firstFinishElapsed)),
          )
        : Math.max(0, Math.ceil(state.config.maxMatchSec - state.elapsed));

    const isGrace = state.firstFinishElapsed !== null;
    const anyWind = state.windZones.some((w) => w.active);
    const windWarn = state.windZones.some((w) => w.warning);

    const maxZ = state.players.reduce((m, p) => Math.max(m, p.z), 0);
    const zoneIdx = maxZ < 45 ? 0 : maxZ < 90 ? 1 : 2;
    const zoneTitle = state.stage.zoneTitles[zoneIdx];

    // Mini race progress bar for all players
    const dotsHtml = state.players
      .map((p) => {
        const pct = getBentengPlayerProgressPct(state, p);
        const opacity = p.alive ? 1 : 0.35;
        return `<div style="position:absolute;left:${pct}%;top:50%;transform:translate(-50%,-50%);width:18px;height:18px;border-radius:999px;background:${escapeHtml(p.color)};border:2.5px solid #111111;opacity:${opacity};box-shadow:0 2px 0 #111111;" title="${escapeHtml(p.name)}"></div>`;
      })
      .join('');

    const windPill = anyWind
      ? `<div style="margin-top:6px;display:inline-flex;align-items:center;gap:6px;background:#38BDF8;color:#111111;border:2.5px solid #111111;border-radius:999px;padding:3px 11px;font-size:12px;font-weight:900;box-shadow:3px 3px 0 #111111;">💨 ANGIN KENCANG ➡️➡️</div>`
      : windWarn
        ? `<div style="margin-top:6px;display:inline-flex;align-items:center;gap:6px;background:#FACC15;color:#111111;border:2.5px solid #111111;border-radius:999px;padding:3px 11px;font-size:12px;font-weight:900;box-shadow:3px 3px 0 #111111;">⚠️ AWAS ANGIN SAMPING!</div>`
        : '';

    const bannerHtml =
      state.announcementTimer > 0 && state.announcement
        ? `<div style="position:absolute;top:76px;left:50%;transform:translateX(-50%);background:#FFD23F;color:#111111;border:3px solid #111111;border-radius:999px;padding:6px 18px;font-size:15px;font-weight:900;white-space:nowrap;box-shadow:4px 4px 0 #111111;">${escapeHtml(state.announcement)}</div>`
        : '';

    const countdownOverlay =
      phase === 'countdown'
        ? `<div style="position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;background:rgba(17,17,17,0.38);">
            <div style="background:#FFF8E7;color:#111111;border:4px solid #111111;border-radius:24px;padding:18px 34px;text-align:center;box-shadow:8px 8px 0 #111111;">
              <div style="font-size:15px;font-weight:900;letter-spacing:0.06em;text-transform:uppercase;color:#B45309;">${escapeHtml(state.stage.emoji)} ${escapeHtml(state.stage.name)}</div>
              <div style="font-size:74px;font-weight:900;line-height:1;margin:4px 0;color:#DC2626;">${countdownSec}</div>
              <div style="font-size:13px;font-weight:800;color:#334155;">${escapeHtml(state.stage.mechanicSummary)}</div>
            </div>
          </div>`
        : '';

    this.hudLayer.innerHTML = `
      <div style="position:absolute;top:14px;left:16px;display:flex;flex-direction:column;align-items:flex-start;">
        <div style="background:#FFF8E7;color:#111111;border:3px solid #111111;border-radius:16px;padding:6px 14px;box-shadow:4px 4px 0 #111111;">
          <div style="font-size:13px;font-weight:900;">${escapeHtml(state.stage.emoji)} ${escapeHtml(state.stage.name)}</div>
          <div style="font-size:11px;font-weight:800;color:#64748B;">Zona ${zoneIdx + 1}/3 · ${escapeHtml(zoneTitle)}</div>
        </div>
        ${windPill}
      </div>

      <div style="position:absolute;top:14px;left:50%;transform:translateX(-50%);">
        <div style="background:${isGrace ? '#EF4444' : '#111111'};color:${isGrace ? '#FFFFFF' : '#FFD23F'};border:3px solid #111111;border-radius:999px;padding:6px 20px;font-size:20px;font-weight:900;box-shadow:4px 4px 0 rgba(0,0,0,0.28);letter-spacing:0.04em;">
          ${isGrace ? `🔥 ${timeLeft}s` : `⏱ ${timeLeft}s`}
        </div>
      </div>

      <div style="position:absolute;top:14px;right:16px;width:230px;background:#FFF8E7;border:3px solid #111111;border-radius:16px;padding:8px 14px;box-shadow:4px 4px 0 #111111;">
        <div style="display:flex;justify-content:space-between;font-size:11px;font-weight:900;color:#111111;margin-bottom:8px;">
          <span>START</span>
          <span>🏯 GERBANG RAJA</span>
        </div>
        <div style="position:relative;height:8px;background:#E2E8F0;border:2px solid #111111;border-radius:999px;">
          <div style="position:absolute;left:33%;top:-4px;width:3px;height:12px;background:#F59E0B;"></div>
          <div style="position:absolute;left:66%;top:-4px;width:3px;height:12px;background:#F59E0B;"></div>
          ${dotsHtml}
        </div>
      </div>

      ${bannerHtml}
      ${countdownOverlay}
    `;
  }

  dispose(): void {
    this.resizeObserver?.disconnect();
    this.resizeObserver = null;
    for (const tex of this.faceTextures.values()) {
      tex.dispose();
    }
    this.faceTextures.clear();
    this.noiseTex?.dispose();
    this.noiseTex = null;
    this.clearWorld();
    if (this.renderer) {
      this.renderer.dispose();
      this.renderer = null;
    }
    this.scene = null;
    this.camera = null;
    if (this.container) {
      this.container.innerHTML = '';
    }
    this.container = null;
    this.threeHost = null;
    this.hudLayer = null;
    this.labelLayer = null;
    this.builtStageId = null;
    this.builtSeed = -1;
  }
}
