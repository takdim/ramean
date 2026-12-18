import * as THREE from 'three';
import { escapeHtml, isLowQualityMode } from '../_shared/canvas';
import {
  UBIN_TILE_COLORS,
  getUbinTileColor,
  type UbinTileColorDef,
  type UbinTileColorId,
} from './config';
import {
  getSafeColorMeta,
  type UbinExpression,
  type UbinHexTile,
  type UbinLavaState,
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
  auraRing: THREE.Mesh;
  lastExpression: UbinExpression;
  materials: THREE.Material[];
}

interface TileVisual {
  mesh: THREE.Mesh;
  topMat: THREE.MeshStandardMaterial;
  sideMat: THREE.MeshStandardMaterial;
  lastColorId: UbinTileColorId;
  layer: number;
  baseVisible: boolean;
}

interface GemVisual {
  group: THREE.Group;
  gemMesh: THREE.Mesh;
  ringMesh: THREE.Mesh;
  layer: number;
}

interface MeteorVisual {
  group: THREE.Group;
  rockMesh: THREE.Mesh;
  targetRing: THREE.Mesh;
  layer: number;
}

interface LayerCamState {
  camY: number;
  camZ: number;
  lookY: number;
}

interface ProjectedLabelPos {
  visible: boolean;
  sx: number;
  sy: number;
}

interface SplashVisual {
  group: THREE.Group;
  ring: THREE.Mesh;
  ringMat: THREE.MeshBasicMaterial;
  particles: Array<{ mesh: THREE.Mesh; vx: number; vy: number; vz: number }>;
}

function makeFaceTexture(expression: UbinExpression): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, 128, 128);

  // Rosy cheeks
  ctx.fillStyle = 'rgba(255, 110, 120, 0.36)';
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
    ctx.arc(42, 52, 16, 0, Math.PI * 2);
    ctx.arc(86, 52, 16, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#111111';
    ctx.beginPath();
    ctx.arc(42, 52, 5.5, 0, Math.PI * 2);
    ctx.arc(86, 52, 5.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#D90429';
    ctx.beginPath();
    ctx.ellipse(64, 93, 15, 19, 0, 0, Math.PI * 2);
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
  } else if (expression === 'dive' || expression === 'focus') {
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
  // Periodic 2D smooth value noise + 4-octave fBm baked once into a seamless RGBA texture
  // Channel R & G store two decorrelated fBm fields for blazing-fast GPU domain warping
  const perm = new Uint8Array(size * size);
  let seed = 133742;
  for (let i = 0; i < perm.length; i += 1) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    perm[i] = (seed >>> 24) & 255;
  }

  const hashGrid = (gx: number, gy: number, period: number, salt: number): number => {
    const x = ((gx % period) + period) % period;
    const y = ((gy % period) + period) % period;
    const idx = ((y * 57 + x * 131 + salt * 977) & (perm.length - 1));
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
      const r = Math.round(fbmPeriodic(u, v, 1) * 255);
      const g = Math.round(fbmPeriodic(u, v, 7) * 255);
      const b = Math.round(fbmPeriodic(u, v, 13) * 255);
      const o = (y * size + x) * 4;
      data[o] = r;
      data[o + 1] = g;
      data[o + 2] = b;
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

function makeLavaShaderMaterial(
  noiseTex: THREE.DataTexture,
  crustColor: string,
  baseColor: string,
  glowColor: string,
  hotColor: string,
  fogColor: string,
  fogDensity: number,
): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uNoiseTex: { value: noiseTex },
      uCrustColor: { value: new THREE.Color(crustColor) },
      uBaseColor: { value: new THREE.Color(baseColor) },
      uGlowColor: { value: new THREE.Color(glowColor) },
      uHotColor: { value: new THREE.Color(hotColor) },
      uFogColor: { value: new THREE.Color(fogColor) },
      uFogDensity: { value: fogDensity },
    },
    vertexShader: /* glsl */ `
      uniform float uTime;
      varying vec2 vWorldXZ;
      varying float vWave;
      varying float vCamDist;

      void main() {
        vec4 worldPos = modelMatrix * vec4(position, 1.0);
        float w1 = sin(worldPos.x * 0.24 + uTime * 0.85) * cos(worldPos.z * 0.20 - uTime * 0.62);
        float w2 = sin((worldPos.x - worldPos.z) * 0.15 + uTime * 0.52);
        float wave = (w1 * 0.65 + w2 * 0.35) * 0.20;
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

      varying vec2 vWorldXZ;
      varying float vWave;
      varying float vCamDist;

      void main() {
        vec2 uv = vWorldXZ * 0.048;
        // 3-sample texture domain warping: real-time flowing molten rivers & fissures at 60 FPS
        vec3 s1 = texture2D(uNoiseTex, uv + vec2(uTime * 0.014, -uTime * 0.009)).rgb;
        vec2 warp1 = (s1.rg - 0.5) * 0.36;
        vec3 s2 = texture2D(uNoiseTex, uv * 1.45 + warp1 + vec2(-uTime * 0.011, uTime * 0.013)).rgb;
        vec2 warp2 = (s2.gb - 0.5) * 0.28;
        float n = texture2D(uNoiseTex, uv * 1.25 + warp1 + warp2 + vec2(uTime * 0.006, uTime * 0.005)).r;

        // Ridged incandescent veins flowing between dark basalt crust currents
        float ridge = 1.0 - abs(n * 2.0 - 1.0);
        float veins = pow(clamp(ridge, 0.0, 1.0), 2.65);
        float broadRiver = smoothstep(0.34, 0.84, s2.r * 0.55 + n * 0.45);

        // Subtle heat boost below the arena while keeping deep volcanic crust & red-orange fissures visible
        float distFromCenter = length(vWorldXZ);
        float arenaHeat = smoothstep(24.0, 4.0, distFromCenter) * 0.075;

        float heat = clamp(veins * 0.66 + broadRiver * 0.30 + arenaHeat + vWave * 0.25, 0.0, 1.0);
        float pulse = 0.94 + 0.06 * sin(uTime * 2.2 + n * 7.0);

        vec3 col = mix(uCrustColor, uBaseColor, smoothstep(0.14, 0.46, heat));
        col = mix(col, uGlowColor, smoothstep(0.50, 0.80, heat));
        col = mix(col, uHotColor, smoothstep(0.82, 0.98, heat));
        col *= pulse;

        // Exponential fog matching Three.js FogExp2
        float fogFactor = 1.0 - exp(-pow(vCamDist * uFogDensity, 2.0));
        col = mix(col, uFogColor, clamp(fogFactor, 0.0, 1.0));

        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
}

function makeLavaFallShaderMaterial(
  baseColor: string,
  glowColor: string,
  hotColor: string,
): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uBaseColor: { value: new THREE.Color(baseColor) },
      uGlowColor: { value: new THREE.Color(glowColor) },
      uHotColor: { value: new THREE.Color(hotColor) },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform vec3 uBaseColor;
      uniform vec3 uGlowColor;
      uniform vec3 uHotColor;
      varying vec2 vUv;

      void main() {
        float wobble = sin(vUv.y * 9.0 + uTime * 2.6) * 0.09;
        float xNorm = clamp(vUv.x + wobble, 0.0, 1.0);
        float edge = 1.0 - abs(xNorm * 2.0 - 1.0);
        float flow1 = sin(vUv.y * 16.0 + uTime * 4.4 + sin(vUv.x * 6.0) * 1.1) * 0.5 + 0.5;
        float flow2 = sin(vUv.y * 28.0 + uTime * 6.8 - vUv.x * 4.0) * 0.5 + 0.5;
        float core = smoothstep(0.10, 0.85, edge) * (0.55 + 0.45 * (flow1 * 0.65 + flow2 * 0.35));
        vec3 col = mix(uBaseColor, uGlowColor, smoothstep(0.24, 0.70, core));
        col = mix(col, uHotColor, smoothstep(0.70, 0.95, core));
        float alpha = smoothstep(0.05, 0.34, edge);
        gl_FragColor = vec4(col, alpha);
      }
    `,
    transparent: true,
    side: THREE.DoubleSide,
  });
}

function drawHexPath(ctx: CanvasRenderingContext2D, cx: number, cy: number, radius: number): void {
  ctx.beginPath();
  for (let i = 0; i < 6; i += 1) {
    const theta = (i * Math.PI) / 3;
    const px = cx + Math.sin(theta) * radius;
    const py = cy - Math.cos(theta) * radius;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
}

function makeTileTopTexture(colorDef: UbinTileColorDef, icy: boolean): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = colorDef.hex;
  ctx.fillRect(0, 0, 128, 128);

  // Bright glossy radial highlight
  const grad = ctx.createRadialGradient(64, 52, 8, 64, 64, 62);
  grad.addColorStop(0, icy ? 'rgba(255,255,255,0.52)' : 'rgba(255,255,255,0.34)');
  grad.addColorStop(0.72, 'rgba(255,255,255,0.04)');
  grad.addColorStop(1, 'rgba(0,0,0,0.18)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);

  // Crisp beveled hexagonal rim matching 6-sided CylinderGeometry top UV
  drawHexPath(ctx, 64, 64, 57);
  ctx.strokeStyle = 'rgba(17,17,17,0.32)';
  ctx.lineWidth = 6;
  ctx.stroke();

  drawHexPath(ctx, 64, 64, 50);
  ctx.strokeStyle = icy ? 'rgba(255,255,255,0.72)' : 'rgba(255,255,255,0.46)';
  ctx.lineWidth = 4;
  ctx.stroke();

  // Distinct accessibility symbol in center
  ctx.fillStyle = 'rgba(255,255,255,0.88)';
  ctx.strokeStyle = 'rgba(17,17,17,0.36)';
  ctx.lineWidth = 3;

  ctx.beginPath();
  if (colorDef.symbol === 'circle') {
    ctx.arc(64, 64, 18, 0, Math.PI * 2);
  } else if (colorDef.symbol === 'triangle') {
    ctx.moveTo(64, 43);
    ctx.lineTo(85, 81);
    ctx.lineTo(43, 81);
    ctx.closePath();
  } else if (colorDef.symbol === 'diamond') {
    ctx.moveTo(64, 41);
    ctx.lineTo(85, 64);
    ctx.lineTo(64, 87);
    ctx.lineTo(43, 64);
    ctx.closePath();
  } else if (colorDef.symbol === 'square') {
    ctx.rect(48, 48, 32, 32);
  } else if (colorDef.symbol === 'bolt') {
    ctx.moveTo(70, 41);
    ctx.lineTo(49, 66);
    ctx.lineTo(62, 66);
    ctx.lineTo(56, 87);
    ctx.lineTo(79, 60);
    ctx.lineTo(66, 60);
    ctx.closePath();
  } else {
    // star
    for (let i = 0; i < 10; i += 1) {
      const r = i % 2 === 0 ? 21 : 10;
      const a = (i * Math.PI) / 5 - Math.PI / 2;
      const px = 64 + Math.cos(a) * r;
      const py = 64 + Math.sin(a) * r;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
  }
  ctx.fill();
  ctx.stroke();

  if (icy) {
    ctx.strokeStyle = 'rgba(255,255,255,0.62)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(26, 40);
    ctx.lineTo(46, 24);
    ctx.moveTo(84, 102);
    ctx.lineTo(102, 86);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export class UbinLavaRenderer {
  private container: HTMLElement | null = null;
  private rootEl: HTMLDivElement | null = null;
  private canvasWrap: HTMLDivElement | null = null;
  private layerChromeEl: HTMLDivElement | null = null;
  private hudTopEl: HTMLDivElement | null = null;
  private hudOverlayEl: HTMLDivElement | null = null;
  private labelLayerEl: HTMLDivElement | null = null;

  private renderer: THREE.WebGLRenderer | null = null;
  private scene: THREE.Scene | null = null;
  private camera: THREE.PerspectiveCamera | null = null;
  private arenaGroup: THREE.Group | null = null;
  private tileGroup: THREE.Group | null = null;
  private builtKey: string | null = null;

  private lavaNoiseTex: THREE.DataTexture | null = null;
  private lavaMat: THREE.ShaderMaterial | null = null;
  private lavaFallMat: THREE.ShaderMaterial | null = null;
  private lavaLight: THREE.PointLight | null = null;
  private brazierFlames: Array<{ mesh: THREE.Mesh; baseY: number; phase: number }> = [];
  private tileTopTextures = new Map<string, THREE.CanvasTexture>();
  private faceTextures = new Map<UbinExpression, THREE.CanvasTexture>();
  private tileGeo: THREE.CylinderGeometry | null = null;
  private tileVisuals = new Map<string, TileVisual>();
  private playerRigs = new Map<string, PlayerRig>();
  private gemVisuals = new Map<number, GemVisual>();
  private meteorVisuals = new Map<number, MeteorVisual>();
  private splashVisuals = new Map<number, SplashVisual>();
  private sweeperMeshes: Array<{ group: THREE.Group; layer: number }> = [];
  private windStreaks: THREE.Mesh[] = [];
  private embers: Array<{ mesh: THREE.Mesh; speed: number; baseX: number; baseZ: number; phase: number }> = [];
  private bouncePadMeshes: Array<{ mesh: THREE.Mesh; layer: number }> = [];

  private labelNodes = new Map<string, HTMLDivElement>();
  private lastHudKey = '';
  private lastOverlayKey = '';
  private lastLayerChromeKey = '';
  private resizeObserver: ResizeObserver | null = null;
  private layerGraceTimers = new Map<number, number>();
  private lastActiveLayers: number[] = [2];
  private layerCamStates = new Map<number, LayerCamState>();
  private playerShadowInfo = new Map<string, { hasShadow: boolean; groundY: number }>();

  mount(container: HTMLElement): void {
    if (!container) return;
    this.dispose();
    this.container = container;
    container.innerHTML = '';

    const root = document.createElement('div');
    root.className = 'relative w-full h-full min-h-0 overflow-hidden select-none bg-[#1B0A10]';
    root.innerHTML = `
      <div data-role="canvas-wrap" class="absolute inset-0"></div>
      <div data-role="layer-chrome" class="pointer-events-none absolute inset-0 overflow-hidden z-[5]"></div>
      <div data-role="labels" class="pointer-events-none absolute inset-0 overflow-hidden z-[8]"></div>
      <div data-role="hud-top" class="pointer-events-none absolute top-3 left-3 right-3 flex items-start justify-between gap-2 z-10"></div>
      <div data-role="hud-overlay" class="pointer-events-none absolute inset-0 flex items-center justify-center p-4 z-20"></div>
    `;
    container.appendChild(root);

    this.rootEl = root;
    this.canvasWrap = root.querySelector('[data-role="canvas-wrap"]');
    this.layerChromeEl = root.querySelector('[data-role="layer-chrome"]');
    this.labelLayerEl = root.querySelector('[data-role="labels"]');
    this.hudTopEl = root.querySelector('[data-role="hud-top"]');
    this.hudOverlayEl = root.querySelector('[data-role="hud-overlay"]');

    const lowQ = isLowQualityMode();
    const renderer = new THREE.WebGLRenderer({
      antialias: !lowQ,
      alpha: false,
      powerPreference: 'high-performance',
    });
    renderer.setPixelRatio(Math.min(lowQ ? 1.2 : 2, window.devicePixelRatio || 1));
    renderer.shadowMap.enabled = !lowQ;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.domElement.className = 'block w-full h-full';

    this.canvasWrap?.appendChild(renderer.domElement);
    this.renderer = renderer;

    const scene = new THREE.Scene();
    this.scene = scene;

    const camera = new THREE.PerspectiveCamera(44, 16 / 9, 0.5, 140);
    camera.position.set(0, 16.5, 16.5);
    camera.lookAt(0, 2.2, 0);
    this.camera = camera;

    const expressions: UbinExpression[] = ['happy', 'focus', 'panic', 'dive', 'bonk', 'victory'];
    for (const exp of expressions) {
      this.faceTextures.set(exp, makeFaceTexture(exp));
    }

    this.handleResize();
    if (typeof ResizeObserver !== 'undefined' && this.canvasWrap) {
      this.resizeObserver = new ResizeObserver(() => this.handleResize());
      this.resizeObserver.observe(this.canvasWrap);
    }
  }

  private handleResize(): void {
    if (!this.renderer || !this.camera || !this.canvasWrap) return;
    const w = Math.max(320, this.canvasWrap.clientWidth || 960);
    const h = Math.max(200, this.canvasWrap.clientHeight || 540);
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  private buildArenaEnvironment(state: UbinLavaState): void {
    if (!this.scene) return;
    if (this.arenaGroup) {
      this.scene.remove(this.arenaGroup);
      this.arenaGroup = null;
    }
    if (this.tileGroup) {
      this.scene.remove(this.tileGroup);
      this.tileGroup = null;
    }
    this.tileVisuals.clear();
    this.sweeperMeshes = [];
    this.windStreaks = [];
    this.embers = [];
    this.bouncePadMeshes = [];
    this.brazierFlames = [];
    this.lavaNoiseTex?.dispose();
    this.lavaNoiseTex = null;
    this.lavaMat?.dispose();
    this.lavaMat = null;
    this.lavaFallMat?.dispose();
    this.lavaFallMat = null;
    this.lavaLight = null;

    const arena = state.arena;
    const fogDensity = 0.0115;
    this.scene.background = new THREE.Color(arena.skyColor);
    this.scene.fog = new THREE.FogExp2(arena.fogColor, fogDensity);

    const group = new THREE.Group();
    this.arenaGroup = group;
    this.scene.add(group);

    // Lighting — crisp key + cool/warm sky hemi + pulsing magma under-glow
    const hemi = new THREE.HemisphereLight(arena.ambientColor, arena.lavaBaseColor, arena.ambientIntensity + 0.14);
    group.add(hemi);

    const sun = new THREE.DirectionalLight(arena.sunColor, arena.sunIntensity + 0.18);
    sun.position.set(11, 23, 13);
    sun.castShadow = !isLowQualityMode();
    sun.shadow.mapSize.set(1024, 1024);
    sun.shadow.camera.near = 2;
    sun.shadow.camera.far = 55;
    sun.shadow.camera.left = -14;
    sun.shadow.camera.right = 14;
    sun.shadow.camera.top = 14;
    sun.shadow.camera.bottom = -14;
    group.add(sun);

    const rimLight = new THREE.DirectionalLight(arena.id === 'es_api' ? '#7DD3FC' : '#FFD08A', 0.65);
    rimLight.position.set(-14, 15, -16);
    group.add(rimLight);

    // Upward magma glow light
    const lavaLight = new THREE.PointLight(arena.lavaGlowColor, 3.0, 38);
    lavaLight.position.set(0, state.config.lavaDeathY + 1.2, 0);
    group.add(lavaLight);
    this.lavaLight = lavaLight;

    // Animated Procedural Molten Magma Sea (GLSL domain-warped flowing rivers & basalt crust)
    const crustColor =
      arena.id === 'candi'
        ? '#231026'
        : arena.id === 'pabrik'
          ? '#24130F'
          : arena.id === 'es_api'
            ? '#240B1C'
            : '#2A0D0A';
    const hotColor =
      arena.id === 'candi'
        ? '#FEF9C3'
        : arena.id === 'es_api'
          ? '#FFE8A3'
          : '#FFF3A8';

    if (!this.lavaNoiseTex) {
      this.lavaNoiseTex = makeSeamlessNoiseTexture(256);
    }
    this.lavaMat = makeLavaShaderMaterial(
      this.lavaNoiseTex,
      crustColor,
      arena.lavaBaseColor,
      arena.lavaGlowColor,
      hotColor,
      arena.fogColor,
      fogDensity,
    );
    const lavaSegs = isLowQualityMode() ? 20 : 36;
    const lavaGeo = new THREE.PlaneGeometry(116, 116, lavaSegs, lavaSegs);
    const lavaMesh = new THREE.Mesh(lavaGeo, this.lavaMat);
    lavaMesh.rotation.x = -Math.PI / 2;
    lavaMesh.position.y = state.config.lavaDeathY - 0.38;
    group.add(lavaMesh);

    // Outer Volcanic Caldera Cliffs + Flowing Lava Waterfalls (open front camera arc)
    const cliffMat = new THREE.MeshStandardMaterial({
      color: arena.id === 'es_api' ? '#1E3A5F' : arena.id === 'candi' ? '#261A38' : '#2E1E22',
      roughness: arena.id === 'es_api' ? 0.38 : 0.9,
      metalness: arena.id === 'pabrik' ? 0.35 : 0.08,
      flatShading: true,
    });
    this.lavaFallMat = makeLavaFallShaderMaterial(arena.lavaBaseColor, arena.lavaGlowColor, hotColor);

    const cliffCount = 16;
    for (let i = 0; i < cliffCount; i += 1) {
      const a = (i / cliffCount) * Math.PI * 2 + 0.1;
      if (Math.sin(a) > 0.35) continue; // Keep camera foreground completely unobstructed
      const dist = 21.5 + (i % 3) * 2.2;
      const h = 11.5 + (i % 4) * 3.4;
      const rad = 3.2 + (i % 3) * 0.9;
      const cliff = new THREE.Mesh(new THREE.ConeGeometry(rad, h, 7), cliffMat);
      cliff.position.set(Math.cos(a) * dist, state.config.lavaDeathY + h * 0.38, Math.sin(a) * dist);
      cliff.rotation.y = a + i * 0.7;
      cliff.scale.set(1.25, 1, 0.85);
      group.add(cliff);

      // Glowing magma waterfall streaming down every 3rd back cliff into the lava pit
      if (i % 3 === 0 && Math.sin(a) < -0.15) {
        const fallW = 1.65;
        const fallH = h * 0.78;
        const fall = new THREE.Mesh(new THREE.PlaneGeometry(fallW, fallH), this.lavaFallMat);
        const inward = dist - rad * 0.62;
        fall.position.set(
          Math.cos(a) * inward,
          state.config.lavaDeathY + fallH * 0.46,
          Math.sin(a) * inward,
        );
        fall.lookAt(0, fall.position.y, 0);
        fall.rotateX(-0.18);
        group.add(fall);
      }
    }

    // Sculpted Perimeter Pillars with Lava Collar & Flickering Brazier Flames
    const pillarCount = 10;
    const rimRadius = 15.0;
    const pillarMat = new THREE.MeshStandardMaterial({
      color: arena.pillarColor,
      roughness: arena.id === 'es_api' ? 0.25 : 0.84,
      metalness: arena.id === 'pabrik' ? 0.55 : 0.15,
      flatShading: true,
    });
    const collarMat = new THREE.MeshBasicMaterial({
      color: arena.lavaGlowColor,
      transparent: true,
      opacity: 0.45,
      depthWrite: false,
    });
    const flameMat = new THREE.MeshBasicMaterial({
      color: arena.id === 'es_api' ? '#7DD3FC' : '#FFE066',
    });
    const flameCoreMat = new THREE.MeshBasicMaterial({
      color: arena.id === 'es_api' ? '#E0F2FE' : '#FF7B00',
      transparent: true,
      opacity: 0.85,
    });

    for (let i = 0; i < pillarCount; i += 1) {
      const a = (i / pillarCount) * Math.PI * 2 + 0.22;
      if (Math.sin(a) > 0.42) continue; // Keep camera foreground completely clear
      const dist = rimRadius + (i % 2) * 1.9;
      const height = 7.2 + (i % 3) * 2.8;
      const px = Math.cos(a) * dist;
      const pz = Math.sin(a) * dist;

      // Tapered faceted stone/obsidian column
      const col = new THREE.Mesh(
        arena.id === 'es_api'
          ? new THREE.ConeGeometry(1.35, height, 6)
          : new THREE.CylinderGeometry(0.95, 1.65, height, arena.id === 'candi' ? 4 : 6),
        pillarMat,
      );
      col.position.set(px, state.config.lavaDeathY + height * 0.46, pz);
      col.rotation.y = a;
      group.add(col);

      // Glowing molten collar where pillar rises out of the lava sea
      const collar = new THREE.Mesh(new THREE.RingGeometry(1.5, 2.25, 16), collarMat);
      collar.rotation.x = -Math.PI / 2;
      collar.position.set(px, state.config.lavaDeathY + 0.05, pz);
      group.add(collar);

      // Brazier crown + animated flickering flame crystal
      const topY = state.config.lavaDeathY + height * 0.92;
      if (arena.id !== 'es_api') {
        const bowl = new THREE.Mesh(new THREE.CylinderGeometry(1.25, 0.85, 0.45, 6), pillarMat);
        bowl.position.set(px, topY + 0.12, pz);
        group.add(bowl);
      }
      const flameOuter = new THREE.Mesh(new THREE.OctahedronGeometry(0.62, 0), flameCoreMat);
      flameOuter.position.set(px, topY + 0.78, pz);
      flameOuter.scale.set(0.9, 1.45, 0.9);
      const flameInner = new THREE.Mesh(new THREE.OctahedronGeometry(0.36, 0), flameMat);
      flameInner.position.set(0, -0.05, 0);
      flameOuter.add(flameInner);
      group.add(flameOuter);
      this.brazierFlames.push({ mesh: flameOuter, baseY: topY + 0.78, phase: i * 1.3 });
    }

    // Rising Glowing Ember Sparks (varied sizes & warm volcanic palette)
    const emberCount = isLowQualityMode() ? 22 : 44;
    const emberGeo = new THREE.OctahedronGeometry(0.11, 0);
    const emberColors =
      arena.id === 'es_api'
        ? ['#7DD3FC', '#E0F2FE', '#FFD166']
        : ['#FFF3A8', '#FFD166', '#FF8C1A', '#FF5722'];
    const emberMats = emberColors.map((c) => new THREE.MeshBasicMaterial({ color: c }));
    for (let i = 0; i < emberCount; i += 1) {
      const mesh = new THREE.Mesh(emberGeo, emberMats[i % emberMats.length]);
      const ang = (i / emberCount) * Math.PI * 2 + (i % 5) * 0.25;
      const rad = 3.2 + (i % 8) * 1.85;
      const bx = Math.cos(ang) * rad;
      const bz = Math.sin(ang) * rad;
      const sc = 0.65 + (i % 4) * 0.32;
      mesh.scale.setScalar(sc);
      mesh.position.set(bx, state.config.lavaDeathY + (i % 12), bz);
      group.add(mesh);
      this.embers.push({
        mesh,
        speed: 1.35 + (i % 5) * 0.55,
        baseX: bx,
        baseZ: bz,
        phase: i * 0.85,
      });
    }

    // Bounce Pads Visuals
    const padMat = new THREE.MeshStandardMaterial({
      color: '#38BDF8',
      emissive: '#0284C7',
      emissiveIntensity: 0.45,
      roughness: 0.3,
    });
    const padRingMat = new THREE.MeshBasicMaterial({ color: '#FDE047' });
    for (const pad of arena.bouncePads) {
      const padLayer = state.mode === 'warna' ? 0 : pad.layer;
      const padY = padLayer * state.config.layerHeight + 0.12;
      const padMesh = new THREE.Mesh(new THREE.CylinderGeometry(pad.radius * 0.85, pad.radius, 0.24, 16), padMat);
      padMesh.position.set(pad.x, padY, pad.z);
      const ring = new THREE.Mesh(new THREE.TorusGeometry(pad.radius * 0.65, 0.08, 8, 20), padRingMat);
      ring.rotation.x = Math.PI / 2;
      ring.position.y = 0.14;
      padMesh.add(ring);
      group.add(padMesh);
      this.bouncePadMeshes.push({ mesh: padMesh, layer: padLayer });
    }

    // Candi Sweeper Beam Visuals
    if (arena.hasSweeperBeam) {
      const beamLayers = state.mode === 'runtuh' ? [0, 1] : [0];
      const beamMat = new THREE.MeshStandardMaterial({
        color: '#F59E0B',
        emissive: '#B45309',
        emissiveIntensity: 0.4,
        roughness: 0.35,
        metalness: 0.5,
      });
      const hubMat = new THREE.MeshStandardMaterial({ color: '#1E1B4B', roughness: 0.5 });
      for (const bLayer of beamLayers) {
        const beamGroup = new THREE.Group();
        beamGroup.position.set(0, bLayer * state.config.layerHeight + 0.52, 0);
        const bar = new THREE.Mesh(
          new THREE.BoxGeometry(arena.sweeperLength * 2, 0.42, 0.46),
          beamMat,
        );
        beamGroup.add(bar);
        const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 0.72, 0.9, 8), hubMat);
        beamGroup.add(hub);
        group.add(beamGroup);
        this.sweeperMeshes.push({ group: beamGroup, layer: bLayer });
      }
    }

    // Pabrik Wind Streaks
    if (arena.hasWindGusts) {
      const streakGeo = new THREE.BoxGeometry(2.6, 0.09, 0.09);
      const streakMat = new THREE.MeshBasicMaterial({
        color: '#E2E8F0',
        transparent: true,
        opacity: 0.55,
      });
      for (let i = 0; i < 14; i += 1) {
        const m = new THREE.Mesh(streakGeo, streakMat);
        m.position.set((i - 7) * 1.4, (i % 3) * state.config.layerHeight + 1.1, ((i * 2.3) % 10) - 5);
        m.visible = false;
        group.add(m);
        this.windStreaks.push(m);
      }
    }

    // Prepare Tile Top Textures for current arena (icy vs volcanic)
    const isIcy = arena.id === 'es_api';
    for (const c of UBIN_TILE_COLORS) {
      const key = `${c.id}-${isIcy ? 'ice' : 'volc'}`;
      if (!this.tileTopTextures.has(key)) {
        this.tileTopTextures.set(key, makeTileTopTexture(c, isIcy));
      }
    }

    // Build Tile Group
    this.tileGeo?.dispose();
    this.tileGeo = new THREE.CylinderGeometry(
      state.config.tileRadius,
      state.config.tileRadius * 0.92,
      0.34,
      6,
    );
    const tileGroup = new THREE.Group();
    this.tileGroup = tileGroup;
    this.scene.add(tileGroup);
  }

  private syncTiles(state: UbinLavaState): void {
    if (!this.tileGroup || !this.tileGeo) return;
    const isIcy = state.arena.id === 'es_api';

    // Remove stale tiles if round rebuilt
    const activeIds = new Set(state.tiles.map((t) => t.id));
    for (const [id, vis] of this.tileVisuals) {
      if (!activeIds.has(id)) {
        this.tileGroup.remove(vis.mesh);
        vis.topMat.dispose();
        vis.sideMat.dispose();
        this.tileVisuals.delete(id);
      }
    }

    for (const tile of state.tiles) {
      let vis = this.tileVisuals.get(tile.id);
      if (!vis) {
        const cDef = getUbinTileColor(tile.colorId);
        const texKey = `${tile.colorId}-${isIcy ? 'ice' : 'volc'}`;
        const sideMat = new THREE.MeshStandardMaterial({
          color: cDef.darkHex,
          roughness: isIcy ? 0.25 : 0.65,
        });
        const topMat = new THREE.MeshStandardMaterial({
          map: this.tileTopTextures.get(texKey) ?? null,
          roughness: isIcy ? 0.18 : 0.45,
          metalness: isIcy ? 0.15 : 0.05,
        });
        const mesh = new THREE.Mesh(this.tileGeo, [sideMat, topMat, sideMat]);
        mesh.receiveShadow = !isLowQualityMode();
        mesh.rotation.y = Math.PI / 6; // Pointy-top hex alignment with hexToWorld!
        this.tileGroup.add(mesh);
        vis = { mesh, topMat, sideMat, lastColorId: tile.colorId, layer: tile.layer, baseVisible: true };
        this.tileVisuals.set(tile.id, vis);
      }

      // Color update when warna mode reshuffles
      if (vis.lastColorId !== tile.colorId) {
        const cDef = getUbinTileColor(tile.colorId);
        const texKey = `${tile.colorId}-${isIcy ? 'ice' : 'volc'}`;
        vis.topMat.map = this.tileTopTextures.get(texKey) ?? null;
        vis.topMat.needsUpdate = true;
        vis.sideMat.color.set(cDef.darkHex);
        vis.lastColorId = tile.colorId;
      }

      if (tile.state === 'gone') {
        vis.baseVisible = false;
        vis.mesh.visible = false;
        continue;
      }

      vis.baseVisible = true;
      vis.mesh.visible = true;
      let shakeX = 0;
      let shakeZ = 0;
      let rotX = 0;
      let rotZ = 0;

      if (tile.state === 'crumbling') {
        const urgency = 1 - Math.max(0, tile.crumbleTimer / state.config.tileCrumbleSec);
        const amp = 0.04 + urgency * 0.09;
        shakeX = Math.sin(state.elapsed * 42 + tile.shakeSeed) * amp;
        shakeZ = Math.cos(state.elapsed * 37 + tile.shakeSeed) * amp;
        vis.topMat.emissive.set('#FF5500');
        vis.topMat.emissiveIntensity = 0.25 + urgency * 0.75;
      } else if (tile.state === 'falling') {
        const dropDist = Math.max(0, tile.baseY - tile.y);
        rotX = Math.sin(tile.shakeSeed) * dropDist * 0.22;
        rotZ = Math.cos(tile.shakeSeed) * dropDist * 0.22;
        vis.topMat.emissive.set('#FF3300');
        vis.topMat.emissiveIntensity = 0.55;
      } else if (
        state.mode === 'warna' &&
        state.warnaPhase === 'announce' &&
        tile.colorId === state.safeColorId
      ) {
        // Gentle golden highlight pulse on safe tiles in last 1.2s
        const pulse = 0.14 + 0.14 * Math.sin(state.elapsed * 9);
        vis.topMat.emissive.set('#FFFFFF');
        vis.topMat.emissiveIntensity = pulse;
      } else if (
        state.mode === 'warna' &&
        state.warnaPhase === 'announce' &&
        tile.colorId !== state.safeColorId &&
        state.warnaTimer < 1.0
      ) {
        // Unsafe tiles jitter right before drop!
        shakeX = Math.sin(state.elapsed * 48 + tile.shakeSeed) * 0.06;
        shakeZ = Math.cos(state.elapsed * 44 + tile.shakeSeed) * 0.06;
        vis.topMat.emissive.set('#000000');
        vis.topMat.emissiveIntensity = 0;
      } else {
        vis.topMat.emissive.set('#000000');
        vis.topMat.emissiveIntensity = 0;
      }

      vis.mesh.position.set(tile.x + shakeX, tile.y - 0.17, tile.z + shakeZ);
      vis.mesh.rotation.set(rotX, Math.PI / 6, rotZ);
    }
  }

  private getOrCreatePlayerRig(id: string, color: string): PlayerRig {
    const existing = this.playerRigs.get(id);
    if (existing) return existing;

    const group = new THREE.Group();
    const bodyPivot = new THREE.Group();
    group.add(bodyPivot);

    const materials: THREE.Material[] = [];
    const bodyMat = new THREE.MeshStandardMaterial({ color, roughness: 0.42, metalness: 0.08 });
    const darkMat = new THREE.MeshStandardMaterial({ color: '#1E293B', roughness: 0.6 });
    const faceMat = new THREE.MeshBasicMaterial({
      map: this.faceTextures.get('happy') ?? null,
      transparent: true,
    });
    const ringMat = new THREE.MeshBasicMaterial({
      color,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.72,
    });
    const shadowMat = new THREE.MeshBasicMaterial({
      color: '#000000',
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
    });
    materials.push(bodyMat, darkMat, faceMat, ringMat, shadowMat);

    // Chunky bean body
    const bodyMesh = new THREE.Mesh(new THREE.CapsuleGeometry(0.4, 0.42, 8, 14), bodyMat);
    bodyMesh.position.y = 0.64;
    bodyMesh.castShadow = !isLowQualityMode();
    bodyPivot.add(bodyMesh);

    // Cute volcano explorer visor/band
    const bandMesh = new THREE.Mesh(
      new THREE.TorusGeometry(0.39, 0.055, 8, 18),
      new THREE.MeshStandardMaterial({ color: '#FFFFFF', roughness: 0.3 }),
    );
    bandMesh.rotation.x = Math.PI / 2;
    bandMesh.position.y = 0.88;
    bodyPivot.add(bandMesh);

    // Face decal plane
    const facePlane = new THREE.Mesh(new THREE.PlaneGeometry(0.56, 0.56), faceMat);
    facePlane.position.set(0, 0.72, 0.41);
    bodyPivot.add(facePlane);

    // Arms & feet
    const limbGeo = new THREE.SphereGeometry(0.13, 8, 8);
    const leftArm = new THREE.Mesh(limbGeo, bodyMat);
    leftArm.position.set(-0.46, 0.62, 0.05);
    const rightArm = new THREE.Mesh(limbGeo, bodyMat);
    rightArm.position.set(0.46, 0.62, 0.05);
    const leftFoot = new THREE.Mesh(limbGeo, darkMat);
    leftFoot.position.set(-0.18, 0.14, 0);
    const rightFoot = new THREE.Mesh(limbGeo, darkMat);
    rightFoot.position.set(0.18, 0.14, 0);
    bodyPivot.add(leftArm, rightArm, leftFoot, rightFoot);

    // Colored player base ring
    const auraRing = new THREE.Mesh(new THREE.RingGeometry(0.46, 0.6, 20), ringMat);
    auraRing.rotation.x = -Math.PI / 2;
    auraRing.position.y = 0.04;
    group.add(auraRing);

    // Ground drop shadow disc (independent in scene so it stays on tile below player!)
    const shadowDisc = new THREE.Mesh(new THREE.CircleGeometry(0.46, 16), shadowMat);
    shadowDisc.rotation.x = -Math.PI / 2;
    this.scene?.add(shadowDisc);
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
      auraRing,
      lastExpression: 'happy',
      materials,
    };
    this.playerRigs.set(id, rig);
    return rig;
  }

  private findShadowGroundY(state: UbinLavaState, x: number, y: number, z: number): number | null {
    const r = state.config.tileRadius * 1.02;
    let bestY = -Infinity;
    for (const tile of state.tiles) {
      if (tile.state !== 'solid' && tile.state !== 'crumbling') continue;
      if (tile.y > y + 0.15) continue;
      const dx = x - tile.x;
      const dz = z - tile.z;
      if (dx * dx + dz * dz <= r * r && tile.y > bestY) {
        bestY = tile.y;
      }
    }
    return bestY > -Infinity ? bestY : null;
  }

  private syncGemsAndMeteors(state: UbinLavaState): void {
    if (!this.scene) return;

    // Gems
    const activeGemIds = new Set(state.gems.map((g) => g.id));
    for (const [id, vis] of this.gemVisuals) {
      if (!activeGemIds.has(id)) {
        this.scene.remove(vis.group);
        this.gemVisuals.delete(id);
      }
    }
    for (const g of state.gems) {
      let vis = this.gemVisuals.get(g.id);
      if (!vis) {
        const group = new THREE.Group();
        const gemMesh = new THREE.Mesh(
          new THREE.OctahedronGeometry(0.36, 0),
          new THREE.MeshStandardMaterial({
            color: '#FDE047',
            emissive: '#F59E0B',
            emissiveIntensity: 0.65,
            roughness: 0.15,
            metalness: 0.35,
          }),
        );
        const ringMesh = new THREE.Mesh(
          new THREE.RingGeometry(0.35, 0.52, 16),
          new THREE.MeshBasicMaterial({ color: '#FEF08A', side: THREE.DoubleSide, transparent: true, opacity: 0.7 }),
        );
        ringMesh.rotation.x = -Math.PI / 2;
        ringMesh.position.y = -0.62;
        group.add(gemMesh, ringMesh);
        this.scene.add(group);
        vis = { group, gemMesh, ringMesh, layer: g.layer };
        this.gemVisuals.set(g.id, vis);
      }
      vis.layer = g.layer;
      vis.group.position.set(g.x, g.y + Math.sin(g.bobPhase) * 0.18, g.z);
      vis.gemMesh.rotation.y = g.bobPhase * 0.9;
    }

    // Meteors
    const activeMeteorIds = new Set(state.meteors.map((m) => m.id));
    for (const [id, vis] of this.meteorVisuals) {
      if (!activeMeteorIds.has(id)) {
        this.scene.remove(vis.group);
        this.meteorVisuals.delete(id);
      }
    }
    for (const m of state.meteors) {
      let vis = this.meteorVisuals.get(m.id);
      if (!vis) {
        const group = new THREE.Group();
        const rockMesh = new THREE.Mesh(
          new THREE.DodecahedronGeometry(0.55, 0),
          new THREE.MeshStandardMaterial({
            color: '#EA580C',
            emissive: '#FF4500',
            emissiveIntensity: 0.9,
            roughness: 0.4,
          }),
        );
        const targetRing = new THREE.Mesh(
          new THREE.RingGeometry(0.65, 1.05, 20),
          new THREE.MeshBasicMaterial({ color: '#EF4444', side: THREE.DoubleSide, transparent: true, opacity: 0.85 }),
        );
        targetRing.rotation.x = -Math.PI / 2;
        group.add(rockMesh, targetRing);
        this.scene.add(group);
        vis = { group, rockMesh, targetRing, layer: m.layer };
        this.meteorVisuals.set(m.id, vis);
      }
      vis.layer = m.layer;
      vis.rockMesh.position.set(m.x, m.y, m.z);
      vis.rockMesh.rotation.x += 0.12;
      vis.rockMesh.rotation.z += 0.09;
      vis.targetRing.position.set(m.x, m.targetY + 0.05, m.z);
      const pulse = 0.85 + 0.25 * Math.sin(state.elapsed * 22);
      vis.targetRing.scale.setScalar(pulse);
    }

    // Splashes
    const activeSplashIds = new Set(state.splashes.map((s) => s.id));
    for (const [id, vis] of this.splashVisuals) {
      if (!activeSplashIds.has(id)) {
        this.scene.remove(vis.group);
        vis.ringMat.dispose();
        this.splashVisuals.delete(id);
      }
    }
    for (const sp of state.splashes) {
      let vis = this.splashVisuals.get(sp.id);
      if (!vis) {
        const group = new THREE.Group();
        group.position.set(sp.x, sp.y, sp.z);
        const ringMat = new THREE.MeshBasicMaterial({
          color: sp.color,
          side: THREE.DoubleSide,
          transparent: true,
          opacity: 0.9,
        });
        const ring = new THREE.Mesh(new THREE.RingGeometry(0.25, 0.55, 18), ringMat);
        ring.rotation.x = -Math.PI / 2;
        group.add(ring);

        const particles: SplashVisual['particles'] = [];
        const pGeo = new THREE.SphereGeometry(0.14, 6, 6);
        const pMat = new THREE.MeshBasicMaterial({ color: sp.color });
        for (let i = 0; i < 8; i += 1) {
          const ang = (i / 8) * Math.PI * 2;
          const mesh = new THREE.Mesh(pGeo, pMat);
          group.add(mesh);
          particles.push({
            mesh,
            vx: Math.cos(ang) * (2.2 + (i % 3)),
            vy: 3.2 + (i % 3) * 1.4,
            vz: Math.sin(ang) * (2.2 + (i % 3)),
          });
        }
        this.scene.add(group);
        vis = { group, ring, ringMat, particles };
        this.splashVisuals.set(sp.id, vis);
      }
      const t = Math.min(1, sp.age / sp.duration);
      vis.ring.scale.setScalar(1 + t * 2.8);
      vis.ringMat.opacity = (1 - t) * 0.9;
      for (const pt of vis.particles) {
        pt.mesh.position.set(
          pt.vx * sp.age,
          pt.vy * sp.age - 4.8 * sp.age * sp.age,
          pt.vz * sp.age,
        );
        pt.mesh.scale.setScalar(Math.max(0.05, 1 - t));
      }
    }
  }

  private computeActiveLayers(state: UbinLavaState, dt: number): number[] {
    if (state.mode !== 'runtuh') {
      this.layerGraceTimers.clear();
      this.lastActiveLayers = [0];
      return this.lastActiveLayers;
    }

    if (state.roundElapsed < 0.12) {
      this.layerGraceTimers.clear();
      this.layerGraceTimers.set(2, 0.45);
      this.lastActiveLayers = [2];
      return this.lastActiveLayers;
    }

    const occupied = new Set<number>();
    for (const p of state.players) {
      if (p.alive) {
        occupied.add(p.currentLayer);
        this.layerGraceTimers.set(p.currentLayer, 0.42);
      }
    }

    if (occupied.size > 0) {
      for (const [layer, timer] of Array.from(this.layerGraceTimers.entries())) {
        if (!occupied.has(layer)) {
          const next = timer - dt;
          if (next <= 0) {
            this.layerGraceTimers.delete(layer);
          } else {
            this.layerGraceTimers.set(layer, next);
          }
        }
      }
      const active = Array.from(this.layerGraceTimers.keys()).sort((a, b) => b - a);
      if (active.length > 0) {
        this.lastActiveLayers = active;
      }
    }

    return this.lastActiveLayers.length > 0 ? this.lastActiveLayers : [2];
  }

  private applyLayerMask(state: UbinLavaState, panelLayer: number): void {
    const maxVisiblePlayerY = (panelLayer + 0.92) * state.config.layerHeight;
    const maxShadowY = panelLayer * state.config.layerHeight + 0.35;

    for (const vis of this.tileVisuals.values()) {
      vis.mesh.visible = vis.baseVisible && vis.layer <= panelLayer;
    }
    for (const pad of this.bouncePadMeshes) {
      pad.mesh.visible = pad.layer <= panelLayer;
    }
    for (const sw of this.sweeperMeshes) {
      sw.group.visible = sw.layer <= panelLayer;
    }
    for (const gem of this.gemVisuals.values()) {
      gem.group.visible = gem.layer <= panelLayer;
    }
    for (const met of this.meteorVisuals.values()) {
      met.group.visible = met.layer <= panelLayer;
    }
    for (const p of state.players) {
      const rig = this.playerRigs.get(p.id);
      if (!rig) continue;
      const showPlayer = p.alive && (state.mode !== 'runtuh' || p.y <= maxVisiblePlayerY);
      rig.group.visible = showPlayer;
      const shadowInfo = this.playerShadowInfo.get(p.id);
      rig.shadowDisc.visible = Boolean(
        showPlayer &&
          shadowInfo?.hasShadow &&
          (state.mode !== 'runtuh' || shadowInfo.groundY <= maxShadowY),
      );
    }
  }

  private updateLayerChrome(state: UbinLavaState, activeLayers: number[], w: number): void {
    if (!this.layerChromeEl) return;
    if (state.mode !== 'runtuh') {
      if (this.lastLayerChromeKey !== 'none') {
        this.lastLayerChromeKey = 'none';
        this.layerChromeEl.innerHTML = '';
      }
      return;
    }

    const counts = new Map<number, number>();
    for (const p of state.players) {
      if (p.alive) {
        counts.set(p.currentLayer, (counts.get(p.currentLayer) ?? 0) + 1);
      }
    }

    const sig = `${activeLayers.map((l) => `${l}:${counts.get(l) ?? 0}`).join('|')}|${Math.round(w)}`;
    if (sig === this.lastLayerChromeKey) return;
    this.lastLayerChromeKey = sig;

    const LAYER_META: Record<number, { label: string; bg: string; emoji: string }> = {
      2: { label: 'LANTAI 3 · ATAS', bg: '#7C3AED', emoji: '🟣' },
      1: { label: 'LANTAI 2 · TENGAH', bg: '#16A34A', emoji: '🟢' },
      0: { label: 'LANTAI 1 · BAWAH', bg: '#DC2626', emoji: '🔴' },
    };

    const count = activeLayers.length;
    const parts: string[] = [];

    // Crisp comic divider lines between split layer viewports
    for (let i = 1; i < count; i += 1) {
      const leftPx = Math.floor((i * w) / count);
      parts.push(
        `<div class="absolute top-0 bottom-0 w-[4px] -translate-x-1/2 bg-[#111] shadow-[0_0_0_1px_rgba(255,255,255,0.45)]" style="left:${leftPx}px"></div>`,
      );
    }

    // Bottom floor indicator pill centered inside each layer viewport
    for (let i = 0; i < count; i += 1) {
      const layer = activeLayers[i]!;
      const meta = LAYER_META[layer] ?? LAYER_META[0]!;
      const panelX = Math.floor((i * w) / count);
      const panelW = Math.floor(((i + 1) * w) / count) - panelX;
      const centerX = panelX + panelW * 0.5;
      const plyCount = counts.get(layer) ?? 0;
      const playerBadge = plyCount > 0 ? ` · 👥 ${plyCount}` : '';
      const dangerTag = layer === 0 ? ' · AWAS LAVA!' : '';
      parts.push(
        `<div class="absolute bottom-3 -translate-x-1/2 px-3 py-1 rounded-full text-white border-[2.5px] border-[#111] shadow-[3px_3px_0_#111] text-[11px] font-black tracking-wide whitespace-nowrap flex items-center gap-1.5" style="left:${centerX.toFixed(1)}px;background:${meta.bg}">
          <span>${meta.emoji}</span>
          <span>${meta.label}${count === 1 ? dangerTag : ''}${playerBadge}</span>
        </div>`,
      );
    }

    this.layerChromeEl.innerHTML = parts.join('');
  }

  private updateLabels(
    state: UbinLavaState,
    projectedLabels: Map<string, ProjectedLabelPos>,
  ): void {
    if (!this.labelLayerEl) return;

    const activeIds = new Set(state.players.map((p) => p.id));
    for (const [id, node] of this.labelNodes) {
      if (!activeIds.has(id)) {
        node.remove();
        this.labelNodes.delete(id);
      }
    }

    for (const p of state.players) {
      let node = this.labelNodes.get(p.id);
      if (!node) {
        node = document.createElement('div');
        node.className = 'absolute -translate-x-1/2 -translate-y-full flex flex-col items-center gap-0.5';
        this.labelLayerEl.appendChild(node);
        this.labelNodes.set(p.id, node);
      }
      const pos = projectedLabels.get(p.id);
      if (!p.alive || !pos || !pos.visible) {
        node.style.display = 'none';
        continue;
      }

      node.style.display = 'flex';
      node.style.left = `${pos.sx.toFixed(1)}px`;
      node.style.top = `${pos.sy.toFixed(1)}px`;

      const bubbleHtml = p.bubbleText
        ? `<div class="px-2 py-0.5 rounded-full bg-white text-[#111] border-2 border-[#111] text-[11px] font-black shadow whitespace-nowrap">${escapeHtml(p.bubbleText)}</div>`
        : '';
      const nextHtml = `${bubbleHtml}<div class="px-2 py-0.5 rounded-full text-white border-2 border-[#111] text-[11px] font-black shadow whitespace-nowrap" style="background:${escapeHtml(p.color)}">${escapeHtml(p.name)}</div>`;
      if (node.dataset.html !== nextHtml) {
        node.innerHTML = nextHtml;
        node.dataset.html = nextHtml;
      }
    }
  }

  private updateHud(
    state: UbinLavaState,
    phase: 'idle' | 'countdown' | 'playing' | 'finished',
    countdownSec: number,
  ): void {
    if (this.hudTopEl) {
      const aliveCount = state.players.filter((p) => p.alive).length;
      const safeColor = getSafeColorMeta(state);
      const timerDisp =
        state.mode === 'warna'
          ? state.warnaPhase === 'announce'
            ? `${Math.max(0, state.warnaTimer).toFixed(1)}d`
            : state.warnaPhase === 'drop'
              ? 'JATUH!'
              : 'SIAP...'
          : `${Math.max(0, Math.ceil(state.config.maxRoundDurationSec - state.roundElapsed))}d`;

      const sorted = [...state.players].sort((a, b) => b.score - a.score).slice(0, 4);
      const scoreSig = sorted.map((p) => `${p.id}:${Math.round(p.score)}:${p.alive ? 1 : 0}`).join(',');
      const hudKey = `${state.round}|${state.mode}|${state.warnaPhase}|${state.safeColorId}|${state.warnaWave}|${timerDisp}|${aliveCount}|${state.windActive ? 1 : 0}|${scoreSig}`;

      if (hudKey !== this.lastHudKey) {
        this.lastHudKey = hudKey;
        const centerCard =
          state.mode === 'warna'
            ? `<div class="px-4 py-2 rounded-2xl border-[3px] border-[#111] shadow-[4px_4px_0_#111] flex items-center gap-3" style="background:${state.warnaPhase === 'drop' ? '#111827' : safeColor.hex}; color:${safeColor.id === 'kuning' && state.warnaPhase !== 'drop' ? '#111' : '#FFF'}">
                <div class="text-2xl leading-none">${safeColor.emoji}</div>
                <div>
                  <div class="text-[10px] font-black uppercase tracking-wider opacity-90">Gelombang ${state.warnaWave}/${state.config.warnaMaxWaves} · ${state.warnaPhase === 'drop' ? 'UBIN LAIN JATUH!' : 'WARNA AMAN'}</div>
                  <div class="font-display text-2xl leading-none tracking-wide">${safeColor.label} · ${timerDisp}</div>
                </div>
              </div>`
            : `<div class="px-4 py-2 rounded-2xl bg-[#FFF3CD] text-[#111] border-[3px] border-[#111] shadow-[4px_4px_0_#111] flex items-center gap-3">
                <div class="text-2xl leading-none">🧱</div>
                <div>
                  <div class="text-[10px] font-black uppercase tracking-wider text-[#7C2D12]">Lantai Runtuh 3 Tingkat</div>
                  <div class="font-display text-xl leading-none">Babak ${state.round}/${state.totalRounds} · ${aliveCount}/${state.players.length} Hidup · ⏱ ${timerDisp}</div>
                </div>
              </div>`;

        const windBadge =
          state.arena.hasWindGusts && state.windActive
            ? `<span class="px-2.5 py-1 rounded-full bg-[#38BDF8] text-[#111] border-2 border-[#111] text-xs font-black">💨 UAP ${state.windDirection > 0 ? 'KANAN →' : '← KIRI'}</span>`
            : '';

        const scoreChips = sorted
          .map(
            (p) =>
              `<div class="flex items-center gap-1.5 px-2.5 py-1 rounded-full border-2 border-[#111] text-xs font-black ${p.alive ? 'bg-white text-[#111]' : 'bg-[#1F2937] text-white/60 line-through'}">
                <span class="w-2.5 h-2.5 rounded-full border border-[#111]" style="background:${escapeHtml(p.color)}"></span>
                <span class="max-w-[78px] truncate">${escapeHtml(p.name)}</span>
                <span class="text-[#EA580C]">${Math.round(p.score)}</span>
              </div>`,
          )
          .join('');

        this.hudTopEl.innerHTML = `
          <div class="flex flex-col gap-1.5">
            <div class="px-3 py-1.5 rounded-2xl bg-white/95 text-[#111] border-[3px] border-[#111] shadow-[3px_3px_0_#111] flex items-center gap-2">
              <span class="text-lg">${state.arena.emoji}</span>
              <div>
                <div class="font-display text-sm leading-none">${escapeHtml(state.arena.name)}</div>
                <div class="text-[10px] font-extrabold text-[#64748B]">Babak ${state.round}/${state.totalRounds}</div>
              </div>
            </div>
            ${windBadge}
          </div>
          ${centerCard}
          <div class="flex flex-wrap justify-end gap-1.5 max-w-[300px]">${scoreChips}</div>
        `;
      }
    }

    if (this.hudOverlayEl) {
      let overlayKey = 'none';
      let html = '';
      if (phase === 'countdown') {
        overlayKey = `cd:${countdownSec}`;
        html = `<div class="bg-[#FFE066] text-[#111] border-[4px] border-[#111] rounded-3xl px-8 py-6 shadow-[8px_8px_0_#111] text-center max-w-md">
          <div class="text-xs font-black uppercase tracking-widest">${state.arena.emoji} ${escapeHtml(state.arena.name)}</div>
          <div class="font-display text-6xl text-[#EF4444] my-1">${countdownSec}</div>
          <div class="text-sm font-extrabold">${escapeHtml(state.arena.mechanicSummary)}</div>
        </div>`;
      } else if (state.roundBannerText && (state.roundIntermissionTimer > 0 || state.finished)) {
        overlayKey = `ban:${state.roundBannerText}`;
        html = `<div class="bg-white text-[#111] border-[4px] border-[#111] rounded-3xl px-7 py-5 shadow-[8px_8px_0_#111] text-center">
          <div class="font-display text-3xl text-[#EA580C]">${escapeHtml(state.roundBannerText)}</div>
          <div class="text-xs font-black uppercase tracking-wider text-[#64748B] mt-1">${state.finished ? 'Menghitung Podium...' : 'Menyiapkan Babak Berikutnya...'}</div>
        </div>`;
      }

      if (overlayKey !== this.lastOverlayKey) {
        this.lastOverlayKey = overlayKey;
        this.hudOverlayEl.innerHTML = html;
      }
    }
  }

  render(
    state: UbinLavaState,
    phase: 'idle' | 'countdown' | 'playing' | 'finished',
    countdownSec: number,
    dt: number,
  ): void {
    if (!this.renderer || !this.scene || !this.camera) return;

    const buildKey = `${state.arena.id}:${state.mode}`;
    if (this.builtKey !== buildKey) {
      this.builtKey = buildKey;
      this.buildArenaEnvironment(state);
    }

    // Animate molten magma sea, lava waterfalls, pulsing magma under-glow & brazier flames
    if (this.lavaMat?.uniforms.uTime) {
      this.lavaMat.uniforms.uTime.value = state.elapsed;
    }
    if (this.lavaFallMat?.uniforms.uTime) {
      this.lavaFallMat.uniforms.uTime.value = state.elapsed;
    }
    if (this.lavaLight) {
      this.lavaLight.intensity = 2.85 + Math.sin(state.elapsed * 3.1) * 0.45;
    }
    for (const fl of this.brazierFlames) {
      fl.mesh.rotation.y = state.elapsed * 1.6 + fl.phase;
      const fPulse = 1 + 0.14 * Math.sin(state.elapsed * 7.5 + fl.phase);
      fl.mesh.scale.set(0.88 * fPulse, 1.45 * fPulse, 0.88 * fPulse);
      fl.mesh.position.y = fl.baseY + Math.sin(state.elapsed * 5.2 + fl.phase) * 0.1;
    }

    // Animate rising embers
    for (const e of this.embers) {
      e.mesh.position.y += e.speed * dt;
      e.mesh.position.x = e.baseX + Math.sin(state.elapsed * 2 + e.phase) * 0.45;
      if (e.mesh.position.y > 10.5) {
        e.mesh.position.y = state.config.lavaDeathY;
      }
    }

    // Animate bounce pads pulse
    for (const pad of this.bouncePadMeshes) {
      const s = 1 + 0.06 * Math.sin(state.elapsed * 6);
      pad.mesh.scale.set(s, 1, s);
    }

    // Animate Candi sweeper beams
    for (const sw of this.sweeperMeshes) {
      sw.group.rotation.y = -state.sweeperAngle;
    }

    // Animate Pabrik wind streaks
    for (const st of this.windStreaks) {
      st.visible = state.arena.hasWindGusts && state.windActive;
      if (st.visible) {
        st.position.x += state.windDirection * 18 * dt;
        if (st.position.x > 10) st.position.x = -10;
        if (st.position.x < -10) st.position.x = 10;
      }
    }

    // Sync Hex Tiles
    this.syncTiles(state);

    // Sync Players
    for (const p of state.players) {
      const rig = this.getOrCreatePlayerRig(p.id, p.color);
      rig.group.visible = p.alive;
      rig.shadowDisc.visible = p.alive;
      if (!p.alive) {
        this.playerShadowInfo.set(p.id, { hasShadow: false, groundY: -999 });
        continue;
      }

      rig.group.position.set(p.x, p.y, p.z);
      const yaw = Math.atan2(p.facingX, p.facingZ);
      rig.bodyPivot.rotation.y = yaw;

      // Tilt forward during dive, wobble when running
      const speed = Math.hypot(p.vx, p.vz);
      const stride = p.grounded && speed > 0.6 ? Math.sin(state.elapsed * 15) : 0;
      rig.leftFoot.position.z = stride * 0.22;
      rig.rightFoot.position.z = -stride * 0.22;
      rig.leftArm.position.z = -stride * 0.18;
      rig.rightArm.position.z = stride * 0.18;
      rig.bodyPivot.rotation.x = p.diveTimer > 0 ? 0.85 : p.grounded ? speed * 0.025 : -0.1;

      if (rig.lastExpression !== p.expression) {
        rig.lastExpression = p.expression;
        const mat = rig.facePlane.material as THREE.MeshBasicMaterial;
        mat.map = this.faceTextures.get(p.expression) ?? null;
        mat.needsUpdate = true;
      }

      // Snap drop shadow onto nearest tile underneath
      const groundY = this.findShadowGroundY(state, p.x, p.y, p.z);
      if (groundY !== null) {
        rig.shadowDisc.visible = true;
        rig.shadowDisc.position.set(p.x, groundY + 0.03, p.z);
        const hDiff = Math.max(0, p.y - groundY);
        const s = Math.max(0.35, 1 - hDiff * 0.14);
        rig.shadowDisc.scale.setScalar(s);
        this.playerShadowInfo.set(p.id, { hasShadow: true, groundY });
      } else {
        rig.shadowDisc.visible = false;
        this.playerShadowInfo.set(p.id, { hasShadow: false, groundY: -999 });
      }
    }

    // Sync Gems, Meteors, & Splashes
    this.syncGemsAndMeteors(state);

    // Per-Layer Camera Rendering (splits automatically when players occupy different floors,
    // hiding upper-layer tiles in each lower camera so fallen players are ALWAYS crystal clear!)
    const w = Math.max(320, this.canvasWrap?.clientWidth || 960);
    const h = Math.max(200, this.canvasWrap?.clientHeight || 540);
    const activeLayers = this.computeActiveLayers(state, dt);
    const panelCount = activeLayers.length;

    const shakeAmt = state.cameraShake * 0.45;
    const shakeX = shakeAmt > 0.01 ? (Math.random() - 0.5) * shakeAmt : 0;
    const shakeZ = shakeAmt > 0.01 ? (Math.random() - 0.5) * shakeAmt : 0;

    const projectedLabels = new Map<string, ProjectedLabelPos>();
    const projVec = new THREE.Vector3();
    const halfFovTan = Math.tan(THREE.MathUtils.degToRad(this.camera.fov * 0.5));
    const arenaHalfW = state.mode === 'warna' ? 9.4 : 7.8;
    const baseDist = state.mode === 'warna' ? 21.8 : 19.2;
    const lerpAlpha = Math.min(1, dt * 8.5);

    this.renderer.setScissorTest(true);
    for (let i = 0; i < panelCount; i += 1) {
      const panelLayer = activeLayers[i]!;
      const panelX = Math.floor((i * w) / panelCount);
      const panelW = Math.floor(((i + 1) * w) / panelCount) - panelX;
      const aspect = Math.max(0.35, panelW / h);

      this.applyLayerMask(state, panelLayer);

      const layerY = panelLayer * state.config.layerHeight;
      const minDistForWidth = arenaHalfW / Math.max(0.32, halfFovTan * aspect);
      const targetDist = Math.max(baseDist, minDistForWidth);
      const targetCamY = layerY + targetDist * 0.66;
      const targetCamZ = targetDist * 0.74;
      const targetLookY = layerY - 0.35;

      let camState = this.layerCamStates.get(panelLayer);
      if (!camState) {
        camState = { camY: targetCamY, camZ: targetCamZ, lookY: targetLookY };
        this.layerCamStates.set(panelLayer, camState);
      } else {
        camState.camY += (targetCamY - camState.camY) * lerpAlpha;
        camState.camZ += (targetCamZ - camState.camZ) * lerpAlpha;
        camState.lookY += (targetLookY - camState.lookY) * lerpAlpha;
      }

      this.camera.aspect = aspect;
      this.camera.updateProjectionMatrix();
      this.camera.position.set(shakeX, camState.camY, camState.camZ + shakeZ);
      this.camera.lookAt(0, camState.lookY, 0.35);
      this.camera.updateMatrixWorld();

      this.renderer.setViewport(panelX, 0, panelW, h);
      this.renderer.setScissor(panelX, 0, panelW, h);
      this.renderer.render(this.scene, this.camera);

      // Project name labels for players belonging to this layer panel
      for (const p of state.players) {
        if (!p.alive) continue;
        const belongsHere =
          state.mode !== 'runtuh' ||
          p.currentLayer === panelLayer ||
          (panelCount === 1 && !projectedLabels.has(p.id));
        if (!belongsHere) continue;

        projVec.set(p.x, p.y + 1.55, p.z).project(this.camera);
        if (projVec.z <= 1) {
          const sx = panelX + (projVec.x * 0.5 + 0.5) * panelW;
          const sy = (-projVec.y * 0.5 + 0.5) * h;
          const insidePanel = sx >= panelX + 8 && sx <= panelX + panelW - 8;
          projectedLabels.set(p.id, { visible: insidePanel, sx, sy });
        }
      }
    }
    this.renderer.setScissorTest(false);
    this.renderer.setViewport(0, 0, w, h);

    this.updateLayerChrome(state, activeLayers, w);
    this.updateLabels(state, projectedLabels);
    this.updateHud(state, phase, countdownSec);
  }

  dispose(): void {
    this.resizeObserver?.disconnect();
    this.resizeObserver = null;

    this.lavaNoiseTex?.dispose();
    this.lavaNoiseTex = null;
    this.lavaMat?.dispose();
    this.lavaMat = null;
    this.lavaFallMat?.dispose();
    this.lavaFallMat = null;
    this.lavaLight = null;
    this.brazierFlames = [];
    this.tileGeo?.dispose();
    this.tileGeo = null;

    for (const tex of this.tileTopTextures.values()) tex.dispose();
    this.tileTopTextures.clear();
    for (const tex of this.faceTextures.values()) tex.dispose();
    this.faceTextures.clear();

    for (const vis of this.tileVisuals.values()) {
      vis.topMat.dispose();
      vis.sideMat.dispose();
    }
    this.tileVisuals.clear();

    for (const rig of this.playerRigs.values()) {
      for (const m of rig.materials) m.dispose();
    }
    this.playerRigs.clear();
    this.gemVisuals.clear();
    this.meteorVisuals.clear();
    this.splashVisuals.clear();
    this.labelNodes.clear();
    this.layerGraceTimers.clear();
    this.layerCamStates.clear();
    this.playerShadowInfo.clear();

    this.renderer?.dispose();
    this.renderer = null;
    this.scene = null;
    this.camera = null;
    this.arenaGroup = null;
    this.tileGroup = null;
    this.layerChromeEl = null;
    this.builtKey = null;
    this.lastHudKey = '';
    this.lastOverlayKey = '';
    this.lastLayerChromeKey = '';

    if (this.rootEl) {
      this.rootEl.remove();
      this.rootEl = null;
    }
    this.container = null;
  }
}
