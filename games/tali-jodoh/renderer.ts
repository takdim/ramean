import * as THREE from 'three';
import type { BlockStyle, StageThemeId, TaliStageDef } from './levels';
import { TALI_STAGES } from './levels';
import type { TaliJodohSimulation, TaliMood, TaliPlayerBody } from './simulation';

interface ThemePalette {
  skyTop: string;
  skyBottom: string;
  fogColor: number;
  sunColor: number;
  hemiSky: number;
  hemiGround: number;
  seaColor: number;
  seaY: number;
  accentHex: number;
}

const THEME_PALETTES: Record<StageThemeId, ThemePalette> = {
  sakura: {
    skyTop: '#56B4FF',
    skyBottom: '#FFD6EC',
    fogColor: 0xfadff0,
    sunColor: 0xfff5e4,
    hemiSky: 0x9be2ff,
    hemiGround: 0xffb3d1,
    seaColor: 0x7ad7f0,
    seaY: -7.5,
    accentHex: 0xff6b9d,
  },
  lagoon: {
    skyTop: '#1EA7E1',
    skyBottom: '#A6F4E6',
    fogColor: 0x8de8e4,
    sunColor: 0xfff8dc,
    hemiSky: 0x8cf0ff,
    hemiGround: 0x2ec4b6,
    seaColor: 0x18a4c9,
    seaY: -4.2,
    accentHex: 0x00d2d3,
  },
  canyon: {
    skyTop: '#FF6B4A',
    skyBottom: '#FFE08A',
    fogColor: 0xffc68a,
    sunColor: 0xffdfb0,
    hemiSky: 0xffb76b,
    hemiGround: 0x8d4b32,
    seaColor: 0xd96b38,
    seaY: -7.5,
    accentHex: 0xff9f43,
  },
  neon: {
    skyTop: '#0B102E',
    skyBottom: '#2B1554',
    fogColor: 0x1c1240,
    sunColor: 0xd8c8ff,
    hemiSky: 0x6c5ce7,
    hemiGround: 0x130f40,
    seaColor: 0x12092e,
    seaY: -7.5,
    accentHex: 0x00f5d4,
  },
  cloud: {
    skyTop: '#6C8CFF',
    skyBottom: '#FFE5F1',
    fogColor: 0xffe9f4,
    sunColor: 0xfff7e6,
    hemiSky: 0xb7d0ff,
    hemiGround: 0xffc8e3,
    seaColor: 0xf7e8ff,
    seaY: -7.2,
    accentHex: 0xffd93d,
  },
};

const BLOCK_COLORS: Record<BlockStyle, { top: number; side: number; emissive?: number }> = {
  grass: { top: 0x57d66b, side: 0xa66e46 },
  wood: { top: 0xd99652, side: 0x9c5d28 },
  stone: { top: 0xc2b8d6, side: 0x7b7294 },
  neon: { top: 0x262248, side: 0x151130, emissive: 0x1a1444 },
  cloud: { top: 0xffffff, side: 0xe6d9ff },
  gold: { top: 0xffd93d, side: 0xe69f00 },
};

interface PlayerRig {
  root: THREE.Group;
  bodyGroup: THREE.Group;
  leftFoot: THREE.Mesh;
  rightFoot: THREE.Mesh;
  leftHand: THREE.Mesh;
  rightHand: THREE.Mesh;
  faceMat: THREE.MeshBasicMaterial;
  faceCanvas: HTMLCanvasElement;
  faceTex: THREE.CanvasTexture;
  lastMood: TaliMood | null;
  anchorRing: THREE.Mesh;
  landingRing: THREE.Mesh;
  hugHalo: THREE.Mesh;
}

interface RopeRig {
  segments: THREE.Mesh[];
  heartMesh: THREE.Mesh;
  mat: THREE.MeshStandardMaterial;
}

function createHeartGeometry(): THREE.ExtrudeGeometry {
  const s = new THREE.Shape();
  s.moveTo(0, 0.25);
  s.bezierCurveTo(0, 0.25, -0.32, 0.55, -0.5, 0.25);
  s.bezierCurveTo(-0.68, -0.05, -0.25, -0.45, 0, -0.62);
  s.bezierCurveTo(0.25, -0.45, 0.68, -0.05, 0.5, 0.25);
  s.bezierCurveTo(0.32, 0.55, 0, 0.25, 0, 0.25);
  const geo = new THREE.ExtrudeGeometry(s, {
    depth: 0.16,
    bevelEnabled: true,
    bevelSegments: 2,
    steps: 1,
    bevelSize: 0.05,
    bevelThickness: 0.05,
  });
  geo.center();
  return geo;
}

function createBlockTexture(style: BlockStyle): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  const col = BLOCK_COLORS[style];
  ctx.fillStyle = `#${col.top.toString(16).padStart(6, '0')}`;
  ctx.fillRect(0, 0, 128, 128);

  if (style === 'grass') {
    // Lush checker meadow + soft grass blades & petals
    ctx.fillStyle = 'rgba(255,255,255,0.12)';
    ctx.fillRect(0, 0, 64, 64);
    ctx.fillRect(64, 64, 64, 64);
    ctx.fillStyle = '#3CB853';
    for (let i = 0; i < 18; i += 1) {
      const x = ((i * 37) % 116) + 6;
      const y = ((i * 53) % 116) + 6;
      ctx.fillRect(x, y, 4, 9);
    }
    ctx.fillStyle = '#FFB7D5';
    for (let i = 0; i < 6; i += 1) {
      ctx.beginPath();
      ctx.arc(((i * 47 + 19) % 112) + 8, ((i * 71 + 11) % 112) + 8, 3.2, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (style === 'wood') {
    // Warm wooden deck planks with nail dots
    ctx.strokeStyle = 'rgba(92, 46, 12, 0.45)';
    ctx.lineWidth = 3;
    for (let y = 0; y < 128; y += 32) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(128, y);
      ctx.stroke();
      ctx.fillStyle = 'rgba(255,235,205,0.14)';
      ctx.fillRect(0, y + 3, 128, 10);
    }
    ctx.fillStyle = '#5C3210';
    for (let y = 16; y < 128; y += 32) {
      ctx.beginPath();
      ctx.arc(14, y, 2.5, 0, Math.PI * 2);
      ctx.arc(114, y, 2.5, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (style === 'stone') {
    // Stylized carved stone tiles
    ctx.strokeStyle = 'rgba(65, 56, 92, 0.35)';
    ctx.lineWidth = 3;
    for (let y = 0; y < 128; y += 32) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(128, y);
      ctx.stroke();
      const offset = (y / 32) % 2 === 0 ? 0 : 32;
      for (let x = offset; x < 128; x += 64) {
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x, y + 32);
        ctx.stroke();
      }
    }
  } else if (style === 'neon') {
    // Cyberpunk glowing cyan/pink grid
    ctx.strokeStyle = 'rgba(0, 245, 212, 0.45)';
    ctx.lineWidth = 2;
    for (let i = 0; i <= 128; i += 32) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i, 128);
      ctx.moveTo(0, i);
      ctx.lineTo(128, i);
      ctx.stroke();
    }
    ctx.fillStyle = 'rgba(255, 46, 147, 0.25)';
    ctx.fillRect(34, 34, 28, 28);
    ctx.fillRect(98, 98, 28, 28);
  } else if (style === 'gold') {
    // Shiny golden diamond pattern
    ctx.fillStyle = 'rgba(255,255,255,0.28)';
    ctx.beginPath();
    ctx.moveTo(64, 12);
    ctx.lineTo(116, 64);
    ctx.lineTo(64, 116);
    ctx.lineTo(12, 64);
    ctx.closePath();
    ctx.fill();
  } else if (style === 'cloud') {
    // Soft pastel pillowy swirls
    ctx.fillStyle = 'rgba(255, 198, 232, 0.32)';
    ctx.beginPath();
    ctx.arc(36, 36, 26, 0, Math.PI * 2);
    ctx.arc(94, 88, 28, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createSkyTexture(topHex: string, bottomHex: string): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 16;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  const grad = ctx.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0, topHex);
  grad.addColorStop(0.62, bottomHex);
  grad.addColorStop(1, bottomHex);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 16, 256);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function drawFaceOnCanvas(canvas: HTMLCanvasElement, mood: TaliMood): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const w = canvas.width;
  const h = canvas.height;
  ctx.clearRect(0, 0, w, h);

  // Rosy cheeks
  ctx.fillStyle = 'rgba(255, 110, 155, 0.52)';
  ctx.beginPath();
  ctx.ellipse(w * 0.22, h * 0.62, 13, 8, 0, 0, Math.PI * 2);
  ctx.ellipse(w * 0.78, h * 0.62, 13, 8, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = '#1C162E';
  ctx.fillStyle = '#1C162E';
  ctx.lineWidth = 6;
  ctx.lineCap = 'round';

  if (mood === 'love') {
    // Heart eyes
    ctx.fillStyle = '#FF2E7E';
    for (const ex of [w * 0.33, w * 0.67]) {
      ctx.beginPath();
      ctx.arc(ex - 6, h * 0.43, 8, 0, Math.PI * 2);
      ctx.arc(ex + 6, h * 0.43, 8, 0, Math.PI * 2);
      ctx.lineTo(ex, h * 0.56);
      ctx.closePath();
      ctx.fill();
    }
    ctx.beginPath();
    ctx.arc(w * 0.5, h * 0.63, 14, 0.1 * Math.PI, 0.9 * Math.PI);
    ctx.stroke();
  } else if (mood === 'panic') {
    // Wide scared eyes + O mouth + sweat drop
    for (const ex of [w * 0.34, w * 0.66]) {
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.arc(ex, h * 0.44, 15, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#1C162E';
      ctx.beginPath();
      ctx.arc(ex, h * 0.44, 5, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = '#FF4D6D';
    ctx.beginPath();
    ctx.ellipse(w * 0.5, h * 0.72, 11, 15, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    // Sweat drop
    ctx.fillStyle = '#60D5FF';
    ctx.beginPath();
    ctx.arc(w * 0.85, h * 0.34, 8, 0, Math.PI * 2);
    ctx.fill();
  } else if (mood === 'anchor') {
    // Determined angled brows + confident grit
    for (const ex of [w * 0.34, w * 0.66]) {
      ctx.beginPath();
      ctx.arc(ex, h * 0.48, 8, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.beginPath();
    ctx.moveTo(w * 0.22, h * 0.32);
    ctx.lineTo(w * 0.44, h * 0.4);
    ctx.moveTo(w * 0.78, h * 0.32);
    ctx.lineTo(w * 0.56, h * 0.4);
    ctx.stroke();
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.roundRect(w * 0.37, h * 0.64, w * 0.26, 14, 6);
    ctx.fill();
    ctx.stroke();
  } else if (mood === 'fly') {
    // Sparkly excited eyes + big open grin
    for (const ex of [w * 0.34, w * 0.66]) {
      ctx.beginPath();
      ctx.arc(ex, h * 0.44, 11, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.arc(ex - 3, h * 0.4, 4.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#1C162E';
    }
    ctx.fillStyle = '#FF5C8D';
    ctx.beginPath();
    ctx.arc(w * 0.5, h * 0.64, 16, 0, Math.PI);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (mood === 'dizzy') {
    // X_X eyes + wavy mouth
    for (const ex of [w * 0.34, w * 0.66]) {
      ctx.beginPath();
      ctx.moveTo(ex - 9, h * 0.37);
      ctx.lineTo(ex + 9, h * 0.53);
      ctx.moveTo(ex + 9, h * 0.37);
      ctx.lineTo(ex - 9, h * 0.53);
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.moveTo(w * 0.36, h * 0.7);
    ctx.quadraticCurveTo(w * 0.44, h * 0.62, w * 0.5, h * 0.7);
    ctx.quadraticCurveTo(w * 0.56, h * 0.78, w * 0.64, h * 0.7);
    ctx.stroke();
  } else {
    // Happy cute eyes with white specular dot + sweet smile
    for (const ex of [w * 0.34, w * 0.66]) {
      ctx.beginPath();
      ctx.arc(ex, h * 0.45, 9, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.arc(ex - 2.5, h * 0.42, 3.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#1C162E';
    }
    ctx.beginPath();
    ctx.arc(w * 0.5, h * 0.61, 13, 0.15 * Math.PI, 0.85 * Math.PI);
    ctx.stroke();
  }
}

function disposeObject3D(obj: THREE.Object3D): void {
  obj.traverse((child) => {
    const mesh = child as THREE.Mesh;
    if (mesh.geometry) mesh.geometry.dispose();
    if (mesh.material) {
      if (Array.isArray(mesh.material)) {
        mesh.material.forEach((m) => m.dispose());
      } else {
        mesh.material.dispose();
      }
    }
  });
}

export class TaliJodohRenderer {
  private container: HTMLElement | null = null;
  private wrapper: HTMLDivElement | null = null;
  private hudCanvas: HTMLCanvasElement | null = null;
  private hudCtx: CanvasRenderingContext2D | null = null;
  private webglRenderer: THREE.WebGLRenderer | null = null;

  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(44, 16 / 9, 0.4, 220);
  private sunLight: THREE.DirectionalLight | null = null;
  private hemiLight: THREE.HemisphereLight | null = null;

  private stageGroup = new THREE.Group();
  private dynamicGroup = new THREE.Group();
  private currentStageKey = '';

  // Dynamic mesh lookup tables for the current stage
  private platformMeshes = new Map<string, THREE.Group>();
  private crumbleMeshes = new Map<string, THREE.Group>();
  private seesawPlanks = new Map<string, THREE.Group>();
  private spinnerArms = new Map<string, THREE.Group>();
  private switchTops = new Map<string, THREE.Mesh>();
  private wallMeshes = new Map<string, THREE.Group>();
  private laserBeams = new Map<string, THREE.Mesh>();
  private windRibbons = new Map<string, THREE.Mesh[]>();
  private enemyMeshes = new Map<string, THREE.Group>();
  private coinMeshes = new Map<string, THREE.Mesh>();
  private checkpointArch: THREE.Group | null = null;
  private checkpointMat: THREE.MeshStandardMaterial | null = null;
  private goalHalo: THREE.Mesh | null = null;
  private seaMesh: THREE.Mesh | null = null;
  private bgClouds: THREE.Group[] = [];

  // Players, Ropes, Slingshot Arc, Particles
  private playerRigs = new Map<string, PlayerRig>();
  private ropeRigs: RopeRig[] = [];
  private slingshotDots: THREE.Mesh[] = [];
  private particlePool: THREE.Mesh[] = [];
  private heartGeo: THREE.ExtrudeGeometry | null = null;
  private skyTex: THREE.CanvasTexture | null = null;
  private blockTextures = new Map<BlockStyle, THREE.CanvasTexture>();

  // Smooth camera tracking
  private camTarget = new THREE.Vector3(0, 1.5, 0);
  private camPos = new THREE.Vector3(0, 8, 16);
  private camInitialized = false;
  private resizeObserver: ResizeObserver | null = null;
  private viewW = 1280;
  private viewH = 720;

  mount(container: HTMLElement): void {
    if (!container || typeof window === 'undefined') return;
    if (this.container === container && this.wrapper) return;

    this.destroy();
    this.container = container;
    container.innerHTML = '';

    const wrapper = document.createElement('div');
    wrapper.style.position = 'relative';
    wrapper.style.width = '100%';
    wrapper.style.height = '100%';
    wrapper.style.overflow = 'hidden';
    wrapper.style.background = '#1C162E';
    container.appendChild(wrapper);
    this.wrapper = wrapper;

    // 1. WebGL Three.js Canvas
    try {
      const renderer = new THREE.WebGLRenderer({
        antialias: true,
        powerPreference: 'high-performance',
        alpha: false,
      });
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
      renderer.shadowMap.enabled = true;
      renderer.shadowMap.type = THREE.PCFShadowMap;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.08;
      renderer.domElement.style.display = 'block';
      renderer.domElement.style.width = '100%';
      renderer.domElement.style.height = '100%';
      wrapper.appendChild(renderer.domElement);
      this.webglRenderer = renderer;
    } catch {
      this.webglRenderer = null;
    }

    // 2. 2D Projected HUD Canvas overlay
    const hudCanvas = document.createElement('canvas');
    hudCanvas.style.position = 'absolute';
    hudCanvas.style.inset = '0';
    hudCanvas.style.width = '100%';
    hudCanvas.style.height = '100%';
    hudCanvas.style.pointerEvents = 'none';
    wrapper.appendChild(hudCanvas);
    this.hudCanvas = hudCanvas;
    this.hudCtx = hudCanvas.getContext('2d');

    this.initScene();
    this.handleResize();

    if (typeof ResizeObserver !== 'undefined') {
      this.resizeObserver = new ResizeObserver(() => {
        window.requestAnimationFrame(() => this.handleResize());
      });
      this.resizeObserver.observe(wrapper);
    }
  }

  private initScene(): void {
    this.scene.clear();
    this.stageGroup = new THREE.Group();
    this.dynamicGroup = new THREE.Group();
    this.scene.add(this.stageGroup);
    this.scene.add(this.dynamicGroup);

    this.hemiLight = new THREE.HemisphereLight(0xb5e8ff, 0xffc6df, 1.05);
    this.scene.add(this.hemiLight);

    const sun = new THREE.DirectionalLight(0xfff5e4, 1.55);
    sun.position.set(10, 22, 14);
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    sun.shadow.camera.near = 2;
    sun.shadow.camera.far = 75;
    sun.shadow.camera.left = -22;
    sun.shadow.camera.right = 22;
    sun.shadow.camera.top = 18;
    sun.shadow.camera.bottom = -18;
    sun.shadow.bias = -0.0008;
    this.scene.add(sun);
    this.scene.add(sun.target);
    this.sunLight = sun;

    const rim = new THREE.DirectionalLight(0xffb8e6, 0.5);
    rim.position.set(-14, 10, -16);
    this.scene.add(rim);

    this.heartGeo = createHeartGeometry();

    // Slingshot trajectory preview dots pool (15 spheres)
    this.slingshotDots = [];
    const dotGeo = new THREE.SphereGeometry(0.18, 10, 10);
    const dotMat = new THREE.MeshStandardMaterial({
      color: 0xffd93d,
      emissive: 0xffae00,
      emissiveIntensity: 0.7,
      roughness: 0.25,
    });
    for (let i = 0; i < 15; i += 1) {
      const m = new THREE.Mesh(dotGeo, dotMat);
      m.visible = false;
      this.dynamicGroup.add(m);
      this.slingshotDots.push(m);
    }

    // 3D Particle pool (64 reusable spheres)
    this.particlePool = [];
    const pGeo = new THREE.OctahedronGeometry(0.22, 0);
    for (let i = 0; i < 64; i += 1) {
      const m = new THREE.Mesh(
        pGeo,
        new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.35 }),
      );
      m.visible = false;
      this.dynamicGroup.add(m);
      this.particlePool.push(m);
    }

    this.currentStageKey = '';
    this.camInitialized = false;
  }

  private handleResize(): void {
    if (!this.wrapper) return;
    const rect = this.wrapper.getBoundingClientRect();
    const w = Math.max(320, Math.floor(rect.width || 1280));
    const h = Math.max(240, Math.floor(rect.height || 720));
    this.viewW = w;
    this.viewH = h;

    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();

    if (this.webglRenderer) {
      this.webglRenderer.setSize(w, h, false);
    }
    if (this.hudCanvas) {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      this.hudCanvas.width = Math.floor(w * dpr);
      this.hudCanvas.height = Math.floor(h * dpr);
      if (this.hudCtx) {
        this.hudCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
      }
    }
  }

  private buildStage3D(stage: TaliStageDef): void {
    disposeObject3D(this.stageGroup);
    this.stageGroup.clear();
    this.platformMeshes.clear();
    this.crumbleMeshes.clear();
    this.seesawPlanks.clear();
    this.spinnerArms.clear();
    this.switchTops.clear();
    this.wallMeshes.clear();
    this.laserBeams.clear();
    this.windRibbons.clear();
    this.enemyMeshes.clear();
    this.coinMeshes.clear();
    this.bgClouds = [];
    this.checkpointArch = null;
    this.checkpointMat = null;
    this.goalHalo = null;
    this.seaMesh = null;

    const palette = THEME_PALETTES[stage.theme];
    if (this.skyTex) this.skyTex.dispose();
    this.skyTex = createSkyTexture(palette.skyTop, palette.skyBottom);
    this.scene.background = this.skyTex;
    this.scene.fog = new THREE.Fog(palette.fogColor, 36, 108);

    if (this.hemiLight) {
      this.hemiLight.color.setHex(palette.hemiSky);
      this.hemiLight.groundColor.setHex(palette.hemiGround);
    }
    if (this.sunLight) {
      this.sunLight.color.setHex(palette.sunColor);
    }

    // 1. Sea / Cloud / Abyss plane far below
    const seaGeo = new THREE.PlaneGeometry(240, 120, 1, 1);
    const seaMat = new THREE.MeshStandardMaterial({
      color: palette.seaColor,
      roughness: stage.theme === 'lagoon' ? 0.18 : 0.78,
      metalness: stage.theme === 'lagoon' ? 0.25 : 0.05,
      transparent: stage.theme !== 'lagoon',
      opacity: stage.theme === 'lagoon' ? 0.94 : 0.58,
    });
    const sea = new THREE.Mesh(seaGeo, seaMat);
    sea.rotation.x = -Math.PI / 2;
    sea.position.set(32, palette.seaY, 0);
    sea.receiveShadow = true;
    this.stageGroup.add(sea);
    this.seaMesh = sea;

    // 2. Thematic 3D Background Scenery (depth mountains/towers/trees/clouds!)
    this.buildBackgroundScenery(stage, palette);

    // 3. Static & Moving 3D Platforms
    for (const p of stage.platforms) {
      const grp = this.createStyledBlock(p.w, p.h, p.d, p.style, Boolean(p.moveX || p.moveY || p.moveZ));
      grp.position.set(p.x, p.y, p.z);
      this.stageGroup.add(grp);
      this.platformMeshes.set(p.id, grp);
    }

    // 4. Crumbling 3D Blocks
    for (const c of stage.crumbles) {
      const grp = this.createCrumbleBlock(c.w, c.h, c.d, c.style);
      grp.position.set(c.x, c.y, c.z);
      this.stageGroup.add(grp);
      this.crumbleMeshes.set(c.id, grp);
    }

    // 5. 3D Jungkat-Jungkit Seesaws
    for (const s of stage.seesaws) {
      const fulcrum = new THREE.Mesh(
        new THREE.ConeGeometry(1.15, 2.2, 4),
        new THREE.MeshStandardMaterial({ color: 0x7b7294, roughness: 0.7 }),
      );
      fulcrum.rotation.y = Math.PI / 4;
      fulcrum.position.set(s.x, s.y - 1.35, s.z);
      fulcrum.castShadow = true;
      fulcrum.receiveShadow = true;
      this.stageGroup.add(fulcrum);

      const plankGroup = new THREE.Group();
      plankGroup.position.set(s.x, s.y, s.z);

      const plank = new THREE.Mesh(
        new THREE.BoxGeometry(s.length, 0.36, s.width),
        new THREE.MeshStandardMaterial({ color: 0xffb74d, roughness: 0.45 }),
      );
      plank.position.y = -0.18;
      plank.castShadow = true;
      plank.receiveShadow = true;
      plankGroup.add(plank);

      // End highlight stripes so tilt is unmistakably readable
      const tipMat = new THREE.MeshStandardMaterial({ color: 0xff5c8d, roughness: 0.4 });
      for (const side of [-1, 1]) {
        const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.39, s.width + 0.06), tipMat);
        stripe.position.set(side * (s.length * 0.5 - 0.55), -0.18, 0);
        plankGroup.add(stripe);
      }

      // Center pivot axle
      const axle = new THREE.Mesh(
        new THREE.CylinderGeometry(0.22, 0.22, s.width + 0.45, 12),
        new THREE.MeshStandardMaterial({ color: 0xffd93d, metalness: 0.4, roughness: 0.3 }),
      );
      axle.rotation.x = Math.PI / 2;
      axle.position.y = -0.22;
      plankGroup.add(axle);

      this.stageGroup.add(plankGroup);
      this.seesawPlanks.set(s.id, plankGroup);
    }

    // 6. 3D Spinning Sweeper Beams (Palang Putar!)
    for (const sp of stage.spinners) {
      const base = new THREE.Group();
      base.position.set(sp.x, sp.y, sp.z);

      const hub = new THREE.Mesh(
        new THREE.CylinderGeometry(0.55, 0.68, 1.05, 16),
        new THREE.MeshStandardMaterial({ color: 0x2d2647, roughness: 0.4, metalness: 0.3 }),
      );
      hub.position.y = 0.52;
      hub.castShadow = true;
      base.add(hub);

      const cap = new THREE.Mesh(
        new THREE.SphereGeometry(0.42, 14, 12),
        new THREE.MeshStandardMaterial({
          color: 0xffd93d,
          emissive: 0xff9f1c,
          emissiveIntensity: 0.35,
          roughness: 0.25,
        }),
      );
      cap.position.y = 1.06;
      base.add(cap);

      const armGroup = new THREE.Group();
      armGroup.position.y = sp.beamHeight;

      const dirs = sp.doubleBar ? [1, -1] : [1];
      const segCount = 5;
      const segLen = sp.radius / segCount;
      const redMat = new THREE.MeshStandardMaterial({
        color: 0xff3b5c,
        emissive: 0x660015,
        emissiveIntensity: 0.25,
        roughness: 0.3,
      });
      const whiteMat = new THREE.MeshStandardMaterial({ color: 0xfff8f0, roughness: 0.3 });

      for (const dir of dirs) {
        for (let i = 0; i < segCount; i += 1) {
          const seg = new THREE.Mesh(
            new THREE.CylinderGeometry(0.24, 0.24, segLen + 0.02, 12),
            i % 2 === 0 ? redMat : whiteMat,
          );
          seg.rotation.z = Math.PI / 2;
          seg.position.x = dir * (i + 0.5) * segLen;
          seg.castShadow = true;
          armGroup.add(seg);
        }
        const tip = new THREE.Mesh(
          new THREE.SphereGeometry(0.32, 12, 12),
          new THREE.MeshStandardMaterial({ color: 0xffd93d, roughness: 0.25 }),
        );
        tip.position.x = dir * sp.radius;
        tip.castShadow = true;
        armGroup.add(tip);
      }

      base.add(armGroup);
      this.stageGroup.add(base);
      this.spinnerArms.set(sp.id, armGroup);
    }

    // 7. 3D Dual Heart Pressure Switches
    for (const sw of stage.switches) {
      const grp = new THREE.Group();
      grp.position.set(sw.x, sw.y, sw.z);
      const rim = new THREE.Mesh(
        new THREE.CylinderGeometry(sw.radius, sw.radius * 1.12, 0.16, 18),
        new THREE.MeshStandardMaterial({ color: 0x3b3158, roughness: 0.5 }),
      );
      rim.position.y = 0.08;
      grp.add(rim);

      const top = new THREE.Mesh(
        new THREE.CylinderGeometry(sw.radius * 0.78, sw.radius * 0.78, 0.2, 18),
        new THREE.MeshStandardMaterial({
          color: 0xff5c8d,
          emissive: 0xff2e63,
          emissiveIntensity: 0.45,
          roughness: 0.25,
        }),
      );
      top.position.y = 0.2;
      grp.add(top);
      this.stageGroup.add(grp);
      this.switchTops.set(sw.id, top);
    }

    // 8. 3D Cracked Crystal Walls
    for (const wall of stage.crackedWalls) {
      const grp = new THREE.Group();
      grp.position.set(wall.x, wall.y, wall.z);

      const slab = new THREE.Mesh(
        new THREE.BoxGeometry(wall.w, wall.h, wall.d),
        new THREE.MeshStandardMaterial({
          color: 0xff7aa8,
          emissive: 0x9e1b52,
          emissiveIntensity: 0.35,
          roughness: 0.2,
          metalness: 0.15,
          transparent: true,
          opacity: 0.88,
        }),
      );
      slab.position.y = wall.h * 0.5;
      slab.castShadow = true;
      grp.add(slab);

      // Diagonal glowing crack bars
      const crackMat = new THREE.MeshBasicMaterial({ color: 0xfff59d });
      for (let i = -1; i <= 1; i += 1) {
        const crack = new THREE.Mesh(new THREE.BoxGeometry(wall.w + 0.08, 0.12, 1.5), crackMat);
        crack.position.set(0, wall.h * (0.35 + i * 0.18), i * 1.1);
        crack.rotation.x = i % 2 === 0 ? 0.55 : -0.55;
        grp.add(crack);
      }

      this.stageGroup.add(grp);
      this.wallMeshes.set(wall.id, grp);
    }

    // 9. 3D Pulsing Laser Gates
    for (const laser of stage.lasers) {
      const grp = new THREE.Group();
      grp.position.set(laser.x, laser.y, laser.z);

      const postH = laser.tall ? 2.75 : laser.beamHeight + 0.55;
      const postMat = new THREE.MeshStandardMaterial({
        color: 0x2a2444,
        metalness: 0.5,
        roughness: 0.3,
      });
      for (const side of [-1, 1]) {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.28, postH, 10), postMat);
        post.position.set(0, postH * 0.5, side * (laser.spanZ * 0.5));
        post.castShadow = true;
        grp.add(post);

        const bulb = new THREE.Mesh(
          new THREE.SphereGeometry(0.24, 10, 10),
          new THREE.MeshBasicMaterial({ color: 0xff2e93 }),
        );
        bulb.position.set(0, postH, side * (laser.spanZ * 0.5));
        grp.add(bulb);
      }

      const beamThickness = laser.tall ? 1.85 : 0.24;
      const beamY = laser.tall ? 1.35 : laser.beamHeight;
      const beam = new THREE.Mesh(
        new THREE.BoxGeometry(0.18, beamThickness, laser.spanZ),
        new THREE.MeshBasicMaterial({
          color: 0xff2e93,
          transparent: true,
          opacity: 0.85,
        }),
      );
      beam.position.set(0, beamY, 0);
      grp.add(beam);
      this.laserBeams.set(laser.id, beam);

      this.stageGroup.add(grp);
    }

    // 10. 3D Gusting Wind Ribbons
    for (const w of stage.winds) {
      const ribbons: THREE.Mesh[] = [];
      const ribbonGeo = new THREE.BoxGeometry(0.18, 0.14, 2.2);
      for (let i = 0; i < 8; i += 1) {
        const mat = new THREE.MeshBasicMaterial({
          color: 0xd8f8ff,
          transparent: true,
          opacity: 0.55,
        });
        const m = new THREE.Mesh(ribbonGeo, mat);
        m.position.set(
          w.x - w.w * 0.4 + (w.w * 0.8 * i) / 7,
          w.y + 0.6 + (i % 3) * 0.75,
          w.z,
        );
        m.rotation.y = Math.atan2(w.fx, w.fz);
        this.stageGroup.add(m);
        ribbons.push(m);
      }
      this.windRibbons.set(w.id, ribbons);
    }

    // 11. 3D Awan Galau Enemies
    for (const e of stage.enemies) {
      const grp = this.createEnemyCloud();
      grp.position.set(e.ax, e.ay, e.az);
      this.stageGroup.add(grp);
      this.enemyMeshes.set(e.id, grp);
    }

    // 12. 3D Koin Hati
    const coinMat = new THREE.MeshStandardMaterial({
      color: 0xffd93d,
      emissive: 0xff9f1c,
      emissiveIntensity: 0.45,
      metalness: 0.55,
      roughness: 0.2,
    });
    for (const coin of stage.coins) {
      const mesh = new THREE.Mesh(this.heartGeo!, coinMat);
      mesh.scale.setScalar(0.68);
      mesh.position.set(coin.x, coin.y, coin.z);
      mesh.castShadow = true;
      this.stageGroup.add(mesh);
      this.coinMeshes.set(coin.id, mesh);
    }

    // 13. 3D Checkpoint Heart Arch
    this.buildCheckpointArch(stage.checkpoint.x, stage.checkpoint.y, stage.checkpoint.z);

    // 14. 3D Goal Portal (Gerbang Cinta / Pelaminan!)
    this.buildGoalPortal(stage.goal.x, stage.goal.y, stage.goal.z, Boolean(stage.goal.isWeddingArch));
  }

  private getBlockTexture(style: BlockStyle): THREE.CanvasTexture {
    let tex = this.blockTextures.get(style);
    if (!tex) {
      tex = createBlockTexture(style);
      this.blockTextures.set(style, tex);
    }
    return tex;
  }

  private createStyledBlock(
    w: number,
    h: number,
    d: number,
    style: BlockStyle,
    isMoving: boolean,
  ): THREE.Group {
    const grp = new THREE.Group();
    const colors = BLOCK_COLORS[style];

    // Main body below top cap
    const capH = Math.min(0.36, h * 0.36);
    const bodyH = Math.max(0.2, h - capH);

    const body = new THREE.Mesh(
      new THREE.BoxGeometry(w - 0.12, bodyH, d - 0.12),
      new THREE.MeshStandardMaterial({
        color: colors.side,
        emissive: colors.emissive ?? 0x000000,
        roughness: 0.72,
      }),
    );
    body.position.y = -capH - bodyH * 0.5;
    body.castShadow = true;
    body.receiveShadow = true;
    grp.add(body);

    const topTex = this.getBlockTexture(style).clone();
    topTex.needsUpdate = true;
    topTex.repeat.set(Math.max(1, Math.round(w / 2.2)), Math.max(1, Math.round(d / 2.2)));

    const cap = new THREE.Mesh(
      new THREE.BoxGeometry(w, capH, d),
      new THREE.MeshStandardMaterial({
        map: topTex,
        color: 0xffffff,
        emissive: style === 'neon' ? 0x201955 : style === 'gold' ? 0x553300 : 0x000000,
        emissiveIntensity: style === 'neon' ? 0.55 : 0.2,
        roughness: style === 'gold' ? 0.28 : 0.5,
        metalness: style === 'gold' ? 0.35 : 0.05,
      }),
    );
    cap.position.y = -capH * 0.5;
    cap.castShadow = true;
    cap.receiveShadow = true;
    grp.add(cap);

    // Subtle handcrafted back-edge props (never obstruct gameplay!)
    if (w >= 5.5 && d >= 4.5 && !isMoving) {
      if (style === 'grass') {
        const bushMat = new THREE.MeshStandardMaterial({ color: 0x3ec958, roughness: 0.75 });
        const flowerMat = new THREE.MeshStandardMaterial({ color: 0xff7eb6, roughness: 0.4 });
        for (const side of [-1, 1]) {
          const bx = side * (w * 0.5 - 0.65);
          const bz = -d * 0.5 + 0.55;
          const bush = new THREE.Mesh(new THREE.SphereGeometry(0.42, 10, 8), bushMat);
          bush.scale.set(1.2, 0.75, 1.0);
          bush.position.set(bx, 0.22, bz);
          bush.castShadow = true;
          grp.add(bush);
          const fl = new THREE.Mesh(new THREE.SphereGeometry(0.14, 8, 8), flowerMat);
          fl.position.set(bx + 0.14, 0.52, bz + 0.12);
          grp.add(fl);
        }
      } else if (style === 'wood') {
        const postMat = new THREE.MeshStandardMaterial({ color: 0x8b4d20, roughness: 0.7 });
        for (const side of [-1, 1]) {
          const post = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, 0.72, 8), postMat);
          post.position.set(side * (w * 0.5 - 0.45), 0.36, -d * 0.5 + 0.35);
          post.castShadow = true;
          grp.add(post);
        }
      } else if (style === 'neon') {
        const bollardMat = new THREE.MeshBasicMaterial({ color: 0x00f5d4 });
        for (const side of [-1, 1]) {
          const bollard = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.55, 0.22), bollardMat);
          bollard.position.set(side * (w * 0.5 - 0.35), 0.28, -d * 0.5 + 0.35);
          grp.add(bollard);
        }
      }
    }

    // Neon rim glow or moving platform gold chevron trim
    if (style === 'neon' || isMoving) {
      const trim = new THREE.Mesh(
        new THREE.BoxGeometry(w + 0.08, 0.11, d + 0.08),
        new THREE.MeshBasicMaterial({ color: style === 'neon' ? 0x00f5d4 : 0xffd93d }),
      );
      trim.position.y = -capH;
      grp.add(trim);
    }

    return grp;
  }

  private createCrumbleBlock(w: number, h: number, d: number, style: BlockStyle): THREE.Group {
    const grp = new THREE.Group();
    const baseColor = style === 'neon' ? 0x5c3aff : style === 'cloud' ? 0xffd6ec : 0xb89685;
    const mesh = new THREE.Mesh(
      new THREE.BoxGeometry(w, h, d),
      new THREE.MeshStandardMaterial({
        color: baseColor,
        roughness: 0.65,
      }),
    );
    mesh.position.y = -h * 0.5;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.name = 'crumbleBody';
    grp.add(mesh);

    // X-crack warning pattern on top
    const crackMat = new THREE.MeshBasicMaterial({ color: 0x2d1e3e });
    const c1 = new THREE.Mesh(new THREE.BoxGeometry(w * 0.72, 0.04, 0.14), crackMat);
    c1.position.y = 0.01;
    c1.rotation.y = 0.65;
    grp.add(c1);
    const c2 = new THREE.Mesh(new THREE.BoxGeometry(w * 0.65, 0.04, 0.14), crackMat);
    c2.position.y = 0.01;
    c2.rotation.y = -0.65;
    grp.add(c2);

    return grp;
  }

  private createEnemyCloud(): THREE.Group {
    const grp = new THREE.Group();
    const cloudMat = new THREE.MeshStandardMaterial({
      color: 0x4b3578,
      emissive: 0x26124f,
      emissiveIntensity: 0.45,
      roughness: 0.5,
    });
    const puffCoords = [
      [0, 0, 0, 0.56],
      [-0.4, -0.05, 0.08, 0.4],
      [0.4, -0.05, -0.05, 0.4],
      [0, 0.28, 0, 0.36],
    ] as const;
    for (const [x, y, z, r] of puffCoords) {
      const p = new THREE.Mesh(new THREE.SphereGeometry(r, 12, 10), cloudMat);
      p.position.set(x, y, z);
      p.castShadow = true;
      grp.add(p);
    }
    // Angry glowing yellow eyes facing +Z
    const eyeMat = new THREE.MeshBasicMaterial({ color: 0xffd93d });
    for (const ex of [-0.2, 0.2]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 8), eyeMat);
      eye.position.set(ex, 0.05, 0.48);
      grp.add(eye);
    }
    // Tiny lightning bolt underneath
    const bolt = new THREE.Mesh(
      new THREE.ConeGeometry(0.14, 0.45, 4),
      new THREE.MeshBasicMaterial({ color: 0xffe66d }),
    );
    bolt.rotation.x = Math.PI;
    bolt.position.set(0, -0.58, 0);
    grp.add(bolt);
    return grp;
  }

  private buildCheckpointArch(x: number, y: number, z: number): void {
    const grp = new THREE.Group();
    grp.position.set(x, y, z);

    const poleMat = new THREE.MeshStandardMaterial({ color: 0xfff8f0, roughness: 0.35 });
    const flagMat = new THREE.MeshStandardMaterial({
      color: 0xb8b8d1,
      emissive: 0x333344,
      emissiveIntensity: 0.2,
      roughness: 0.3,
    });
    this.checkpointMat = flagMat;

    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.12, 3.1, 10), poleMat);
    pole.position.set(0, 1.55, -2.3);
    pole.castShadow = true;
    grp.add(pole);

    const heart = new THREE.Mesh(this.heartGeo!, flagMat);
    heart.scale.setScalar(0.9);
    heart.position.set(0, 3.25, -2.3);
    grp.add(heart);

    this.stageGroup.add(grp);
    this.checkpointArch = grp;
  }

  private buildGoalPortal(x: number, y: number, z: number, isWedding: boolean): void {
    const grp = new THREE.Group();
    grp.position.set(x, y, z);

    const pillarMat = new THREE.MeshStandardMaterial({
      color: isWedding ? 0xfff5fb : 0xffd93d,
      roughness: 0.3,
      metalness: 0.25,
    });
    for (const side of [-1, 1]) {
      const col = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.36, 4.1, 14), pillarMat);
      col.position.set(0, 2.05, side * 1.9);
      col.castShadow = true;
      grp.add(col);
    }

    const arch = new THREE.Mesh(
      new THREE.TorusGeometry(1.9, 0.28, 12, 24, Math.PI),
      new THREE.MeshStandardMaterial({
        color: isWedding ? 0xff80ab : 0xff5c8d,
        emissive: 0xff2e63,
        emissiveIntensity: 0.35,
        roughness: 0.3,
      }),
    );
    arch.rotation.y = Math.PI / 2;
    arch.position.set(0, 3.9, 0);
    grp.add(arch);

    const halo = new THREE.Mesh(
      new THREE.TorusGeometry(1.55, 0.1, 10, 28),
      new THREE.MeshBasicMaterial({ color: 0xffe66d, transparent: true, opacity: 0.85 }),
    );
    halo.rotation.x = Math.PI / 2;
    halo.position.set(0, 0.16, 0);
    grp.add(halo);
    this.goalHalo = halo;

    const topHeart = new THREE.Mesh(
      this.heartGeo!,
      new THREE.MeshStandardMaterial({
        color: 0xff4d8d,
        emissive: 0xff2e63,
        emissiveIntensity: 0.55,
        roughness: 0.2,
      }),
    );
    topHeart.scale.setScalar(1.35);
    topHeart.position.set(0, 6.2, 0);
    grp.add(topHeart);

    this.stageGroup.add(grp);
  }

  private buildBackgroundScenery(stage: TaliStageDef, palette: ThemePalette): void {
    // Fluffy drifting 3D clouds in distance
    const cloudMat = new THREE.MeshStandardMaterial({
      color: stage.theme === 'neon' ? 0x3b2868 : 0xffffff,
      roughness: 0.9,
      transparent: true,
      opacity: stage.theme === 'neon' ? 0.5 : 0.92,
    });
    for (let i = 0; i < 11; i += 1) {
      const cGrp = new THREE.Group();
      for (let j = 0; j < 3; j += 1) {
        const s = new THREE.Mesh(new THREE.SphereGeometry(1.4 + (j % 2) * 0.5, 10, 8), cloudMat);
        s.position.set((j - 1) * 1.4, (j % 2) * 0.4, 0);
        cGrp.add(s);
      }
      cGrp.position.set(-8 + i * 9.2, 6.5 + (i % 4) * 2.2, -13 - (i % 3) * 5);
      this.stageGroup.add(cGrp);
      this.bgClouds.push(cGrp);
    }

    // Distant 3D landmarks matching the theme!
    for (let i = 0; i < 10; i += 1) {
      const bx = -6 + i * 9.5;
      const bz = -15 - (i % 3) * 6;
      if (stage.theme === 'neon') {
        const bh = 10 + (i % 4) * 4.5;
        const tower = new THREE.Mesh(
          new THREE.BoxGeometry(3.4, bh, 3.4),
          new THREE.MeshStandardMaterial({ color: 0x161233, roughness: 0.6 }),
        );
        tower.position.set(bx, bh * 0.5 - 8, bz);
        this.stageGroup.add(tower);
        const strip = new THREE.Mesh(
          new THREE.BoxGeometry(3.52, 0.28, 3.52),
          new THREE.MeshBasicMaterial({ color: i % 2 === 0 ? 0x00f5d4 : 0xff2e93 }),
        );
        strip.position.set(bx, bh - 8.5, bz);
        this.stageGroup.add(strip);
      } else if (stage.theme === 'sakura' || stage.theme === 'cloud') {
        // Stylized floating bonsai island: rock cone + lush grass/cloud cap + trunk + fluffy blossom canopy!
        const islGrp = new THREE.Group();
        const baseY = -0.5 + (i % 3) * 2.2;
        islGrp.position.set(bx, baseY, bz);

        const rock = new THREE.Mesh(
          new THREE.ConeGeometry(2.5, 3.8, 7),
          new THREE.MeshStandardMaterial({
            color: stage.theme === 'sakura' ? 0x9e6f52 : 0xe8dcf8,
            roughness: 0.85,
          }),
        );
        rock.rotation.x = Math.PI;
        rock.position.y = -1.9;
        islGrp.add(rock);

        const capDisc = new THREE.Mesh(
          new THREE.CylinderGeometry(2.65, 2.55, 0.48, 9),
          new THREE.MeshStandardMaterial({
            color: stage.theme === 'sakura' ? 0x57d66b : 0xffffff,
            roughness: 0.65,
          }),
        );
        capDisc.position.y = 0.15;
        islGrp.add(capDisc);

        const trunk = new THREE.Mesh(
          new THREE.CylinderGeometry(0.22, 0.36, 1.9, 7),
          new THREE.MeshStandardMaterial({ color: 0x7a4b2a, roughness: 0.85 }),
        );
        trunk.position.set(0, 1.25, 0);
        islGrp.add(trunk);

        const canopyMat = new THREE.MeshStandardMaterial({
          color: stage.theme === 'sakura' ? 0xff9ec7 : palette.accentHex,
          roughness: 0.72,
        });
        const puffs = [
          [0, 2.6, 0, 1.45],
          [-1.05, 2.25, 0.2, 1.05],
          [1.05, 2.3, -0.15, 1.0],
        ] as const;
        for (const [px, py, pz, pr] of puffs) {
          const puff = new THREE.Mesh(new THREE.SphereGeometry(pr, 10, 8), canopyMat);
          puff.position.set(px, py, pz);
          islGrp.add(puff);
        }

        this.stageGroup.add(islGrp);
      } else {
        // Canyon mesas or lagoon rocks
        const h = 7 + (i % 4) * 3.5;
        const peak = new THREE.Mesh(
          new THREE.CylinderGeometry(1.8, 3.4, h, 7),
          new THREE.MeshStandardMaterial({
            color: stage.theme === 'canyon' ? 0xd4764c : 0x3b8f9c,
            roughness: 0.85,
          }),
        );
        peak.position.set(bx, h * 0.5 - 6, bz);
        this.stageGroup.add(peak);
      }
    }
  }

  private ensurePlayerRigs(sim: TaliJodohSimulation): void {
    const activeIds = new Set(sim.bodies.map((b) => b.player.id));
    for (const [id, rig] of this.playerRigs.entries()) {
      if (!activeIds.has(id)) {
        this.dynamicGroup.remove(rig.root);
        this.dynamicGroup.remove(rig.landingRing);
        disposeObject3D(rig.root);
        disposeObject3D(rig.landingRing);
        rig.faceTex.dispose();
        this.playerRigs.delete(id);
      }
    }

    for (const b of sim.bodies) {
      if (this.playerRigs.has(b.player.id)) continue;
      const rig = this.createPlayerRig(b);
      this.dynamicGroup.add(rig.root);
      this.dynamicGroup.add(rig.landingRing);
      this.playerRigs.set(b.player.id, rig);
    }

    // Ensure enough rope rigs for bodies.length - 1
    const neededRopes = Math.max(0, sim.bodies.length - 1);
    while (this.ropeRigs.length < neededRopes) {
      const mat = new THREE.MeshStandardMaterial({
        color: 0xff2e63,
        emissive: 0x99002b,
        emissiveIntensity: 0.45,
        roughness: 0.3,
      });
      const segGeo = new THREE.SphereGeometry(0.11, 8, 8);
      const segments: THREE.Mesh[] = [];
      for (let s = 0; s < 18; s += 1) {
        const m = new THREE.Mesh(segGeo, mat);
        m.castShadow = true;
        this.dynamicGroup.add(m);
        segments.push(m);
      }
      const heartMesh = new THREE.Mesh(
        this.heartGeo!,
        new THREE.MeshStandardMaterial({
          color: 0xff4d8d,
          emissive: 0xff1f66,
          emissiveIntensity: 0.55,
          roughness: 0.2,
        }),
      );
      heartMesh.scale.setScalar(0.55);
      this.dynamicGroup.add(heartMesh);
      this.ropeRigs.push({ segments, heartMesh, mat });
    }
  }

  private createPlayerRig(body: TaliPlayerBody): PlayerRig {
    const root = new THREE.Group();
    const bodyGroup = new THREE.Group();
    root.add(bodyGroup);

    const col = new THREE.Color(body.player.color || '#FF6B9D');
    const bodyMat = new THREE.MeshStandardMaterial({
      color: col,
      roughness: 0.38,
      metalness: 0.05,
    });
    const limbMat = new THREE.MeshStandardMaterial({
      color: col.clone().multiplyScalar(0.82),
      roughness: 0.45,
    });

    // Chunky bean torso
    const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.44, 0.38, 10, 18), bodyMat);
    torso.position.y = 0.74;
    torso.castShadow = true;
    torso.receiveShadow = true;
    bodyGroup.add(torso);

    // Cute cream tummy patch on front
    const belly = new THREE.Mesh(
      new THREE.SphereGeometry(0.32, 12, 10),
      new THREE.MeshStandardMaterial({ color: 0xfff8f0, roughness: 0.55 }),
    );
    belly.scale.set(0.9, 0.75, 0.45);
    belly.position.set(0, 0.55, 0.31);
    bodyGroup.add(belly);

    // Cute glowing heart topper
    const topper = new THREE.Mesh(
      this.heartGeo!,
      new THREE.MeshStandardMaterial({
        color: 0xffd93d,
        emissive: 0xff9f1c,
        emissiveIntensity: 0.35,
        roughness: 0.25,
      }),
    );
    topper.scale.setScalar(0.32);
    topper.position.set(0, 1.44, 0);
    bodyGroup.add(topper);

    // Face decal plane on front (+Z) of character
    const faceCanvas = document.createElement('canvas');
    faceCanvas.width = 160;
    faceCanvas.height = 128;
    drawFaceOnCanvas(faceCanvas, 'happy');
    const faceTex = new THREE.CanvasTexture(faceCanvas);
    faceTex.colorSpace = THREE.SRGBColorSpace;
    const faceMat = new THREE.MeshBasicMaterial({
      map: faceTex,
      transparent: true,
      depthWrite: false,
    });
    const facePlane = new THREE.Mesh(new THREE.PlaneGeometry(0.74, 0.58), faceMat);
    facePlane.position.set(0, 0.92, 0.455);
    bodyGroup.add(facePlane);

    // Animated feet
    const footGeo = new THREE.SphereGeometry(0.18, 10, 10);
    footGeo.scale(0.95, 0.65, 1.35);
    const leftFoot = new THREE.Mesh(footGeo, limbMat);
    leftFoot.position.set(-0.2, 0.14, 0);
    leftFoot.castShadow = true;
    bodyGroup.add(leftFoot);

    const rightFoot = new THREE.Mesh(footGeo, limbMat);
    rightFoot.position.set(0.2, 0.14, 0);
    rightFoot.castShadow = true;
    bodyGroup.add(rightFoot);

    // Animated hands
    const handGeo = new THREE.SphereGeometry(0.14, 10, 10);
    const leftHand = new THREE.Mesh(handGeo, limbMat);
    leftHand.position.set(-0.5, 0.68, 0.08);
    leftHand.castShadow = true;
    bodyGroup.add(leftHand);

    const rightHand = new THREE.Mesh(handGeo, limbMat);
    rightHand.position.set(0.5, 0.68, 0.08);
    rightHand.castShadow = true;
    bodyGroup.add(rightHand);

    // Golden anchor ring at feet
    const anchorRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.86, 0.09, 10, 28),
      new THREE.MeshBasicMaterial({ color: 0xffd93d }),
    );
    anchorRing.rotation.x = Math.PI / 2;
    anchorRing.position.y = 0.08;
    anchorRing.visible = false;
    root.add(anchorRing);

    // Pink hug halo
    const hugHalo = new THREE.Mesh(
      new THREE.TorusGeometry(0.74, 0.06, 8, 24),
      new THREE.MeshBasicMaterial({ color: 0xff80ab, transparent: true, opacity: 0.75 }),
    );
    hugHalo.rotation.x = Math.PI / 2;
    hugHalo.position.y = 0.65;
    hugHalo.visible = false;
    root.add(hugHalo);

    // Ground landing shadow/target ring (separate in world space!)
    const landingRing = new THREE.Mesh(
      new THREE.RingGeometry(0.22, 0.56, 22),
      new THREE.MeshBasicMaterial({
        color: 0x1c162e,
        transparent: true,
        opacity: 0.45,
        side: THREE.DoubleSide,
      }),
    );
    landingRing.rotation.x = -Math.PI / 2;
    landingRing.visible = false;

    return {
      root,
      bodyGroup,
      leftFoot,
      rightFoot,
      leftHand,
      rightHand,
      faceMat,
      faceCanvas,
      faceTex,
      lastMood: 'happy',
      anchorRing,
      landingRing,
      hugHalo,
    };
  }

  render(sim: TaliJodohSimulation): void {
    if (!this.wrapper) return;

    const stageKey = `${sim.stageIndex}:${sim.stage.id}`;
    if (this.currentStageKey !== stageKey) {
      this.currentStageKey = stageKey;
      this.buildStage3D(sim.stage);
      this.camInitialized = false;
    }

    this.ensurePlayerRigs(sim);
    this.syncStageObjects(sim);
    this.syncPlayersAndRopes(sim);
    this.syncCamera(sim);

    if (this.webglRenderer) {
      this.webglRenderer.render(this.scene, this.camera);
    }
    this.renderHudOverlay(sim);
  }

  private syncStageObjects(sim: TaliJodohSimulation): void {
    const t = sim.stageTimeSec;

    // Gentle cloud drift
    this.bgClouds.forEach((c, idx) => {
      c.position.y += Math.sin(t * 0.8 + idx) * 0.0025;
    });

    // Moving platforms & switch-gated bridges
    for (const p of sim.stage.platforms) {
      const grp = this.platformMeshes.get(p.id);
      if (!grp) continue;
      const rt = sim.getPlatformRuntime(p.id);
      grp.position.set(rt.x, rt.y, rt.z);
      if (p.requiresSwitches) {
        grp.visible = sim.bridgesUnlocked;
      }
    }

    // Crumbling blocks
    for (const c of sim.stage.crumbles) {
      const grp = this.crumbleMeshes.get(c.id);
      const st = sim.crumbleStates.get(c.id);
      if (!grp || !st) continue;
      if (st.state === 'gone') {
        grp.position.set(c.x, c.y - st.dropOffset, c.z);
        grp.visible = st.dropOffset < 7;
      } else if (st.state === 'shaking') {
        const jitter = Math.sin(t * 48) * 0.1;
        grp.position.set(c.x + jitter, c.y, c.z + Math.cos(t * 44) * 0.07);
        grp.visible = true;
        const body = grp.getObjectByName('crumbleBody') as THREE.Mesh | undefined;
        if (body && body.material instanceof THREE.MeshStandardMaterial) {
          body.material.emissive.setHex(0xff2e4c);
          body.material.emissiveIntensity = 0.55 + Math.sin(t * 25) * 0.3;
        }
      } else {
        grp.position.set(c.x, c.y, c.z);
        grp.visible = true;
        const body = grp.getObjectByName('crumbleBody') as THREE.Mesh | undefined;
        if (body && body.material instanceof THREE.MeshStandardMaterial) {
          body.material.emissive.setHex(0x000000);
          body.material.emissiveIntensity = 0;
        }
      }
    }

    // Seesaws
    for (const s of sim.stage.seesaws) {
      const plank = this.seesawPlanks.get(s.id);
      if (plank) {
        plank.rotation.z = sim.getSeesawAngle(s.id);
      }
    }

    // Spinners (Palang Putar)
    for (const sp of sim.stage.spinners) {
      const arm = this.spinnerArms.get(sp.id);
      if (arm) {
        // In Three.js Y-up right-handed coords, +X rotated by -angle around Y points to (cos(angle), 0, sin(angle))!
        arm.rotation.y = -sim.getSpinnerAngle(sp.id);
      }
    }

    // Switches
    for (const sw of sim.stage.switches) {
      const top = this.switchTops.get(sw.id);
      if (!top) continue;
      const active = sim.bridgesUnlocked || sim.pressedSwitchIds.has(sw.id);
      top.position.y = active ? 0.1 : 0.22;
      if (top.material instanceof THREE.MeshStandardMaterial) {
        top.material.color.setHex(active ? 0x57d66b : 0xff5c8d);
        top.material.emissive.setHex(active ? 0x22c55e : 0xff2e63);
      }
    }

    // Cracked walls
    for (const wall of sim.stage.crackedWalls) {
      const grp = this.wallMeshes.get(wall.id);
      if (grp) {
        grp.visible = !sim.brokenWallIds.has(wall.id);
      }
    }

    // Pulsing Lasers
    for (const laser of sim.stage.lasers) {
      const beam = this.laserBeams.get(laser.id);
      if (!beam) continue;
      const active = sim.isLaserActive(laser);
      const warn = sim.isLaserWarning(laser);
      beam.visible = active || (warn && Math.floor(t * 16) % 2 === 0);
      if (beam.material instanceof THREE.MeshBasicMaterial) {
        beam.material.color.setHex(active ? 0xff2e93 : 0xffd93d);
        beam.material.opacity = active ? 0.88 : 0.45;
      }
    }

    // Wind ribbons
    for (const w of sim.stage.winds) {
      const ribbons = this.windRibbons.get(w.id);
      if (!ribbons) continue;
      const gust = sim.isWindGusting(w);
      ribbons.forEach((m, i) => {
        m.visible = gust.active || gust.warning;
        if (!m.visible) return;
        const speed = gust.active ? 11.5 : 3.5;
        const offset = ((t * speed + i * 0.9) % 5.4) - 2.7;
        const dirLen = Math.max(0.01, Math.hypot(w.fx, w.fz));
        const ux = w.fx / dirLen;
        const uz = w.fz / dirLen;
        const baseX = w.x - w.w * 0.38 + (w.w * 0.76 * i) / 7;
        m.position.set(baseX + ux * offset, w.y + 0.65 + (i % 3) * 0.7, w.z + uz * offset);
        if (m.material instanceof THREE.MeshBasicMaterial) {
          m.material.color.setHex(gust.active ? 0xe0fbff : 0xffe066);
          m.material.opacity = gust.active ? 0.72 : 0.42;
        }
      });
    }

    // Enemies
    for (const e of sim.stage.enemies) {
      const grp = this.enemyMeshes.get(e.id);
      if (!grp) continue;
      if (sim.defeatedEnemyIds.has(e.id)) {
        grp.visible = false;
        continue;
      }
      grp.visible = true;
      const pos = sim.getEnemyPos(e);
      grp.position.set(pos.x, pos.y, pos.z);
      grp.rotation.y = Math.sin(t * 2.5 + e.phase) * 0.35;
    }

    // Coins
    for (const coin of sim.stage.coins) {
      const mesh = this.coinMeshes.get(coin.id);
      if (!mesh) continue;
      mesh.visible = !sim.collectedCoinIds.has(coin.id);
      if (mesh.visible) {
        mesh.rotation.y = t * 2.4;
        mesh.position.y = coin.y + Math.sin(t * 3.6 + coin.x) * 0.18;
      }
    }

    // Checkpoint color
    if (this.checkpointMat && this.checkpointArch) {
      if (sim.checkpointReached) {
        this.checkpointMat.color.setHex(0xff5c8d);
        this.checkpointMat.emissive.setHex(0xff2e63);
        this.checkpointMat.emissiveIntensity = 0.65;
      } else {
        this.checkpointMat.color.setHex(0xb8b8d1);
        this.checkpointMat.emissive.setHex(0x333344);
        this.checkpointMat.emissiveIntensity = 0.2;
      }
    }

    // Goal halo rotation
    if (this.goalHalo) {
      this.goalHalo.rotation.z = t * 1.4;
      const s = 1 + Math.sin(t * 4) * 0.06;
      this.goalHalo.scale.set(s, s, 1);
    }

    // Sea subtle shimmer
    if (this.seaMesh) {
      const pal = THEME_PALETTES[sim.stage.theme];
      this.seaMesh.position.y = pal.seaY + Math.sin(t * 1.6) * 0.14;
    }
  }

  private syncPlayersAndRopes(sim: TaliJodohSimulation): void {
    const t = sim.elapsedSec;

    for (const b of sim.bodies) {
      const rig = this.playerRigs.get(b.player.id);
      if (!rig) continue;

      rig.root.position.set(b.x, b.y, b.z);
      rig.bodyGroup.rotation.y = b.facingYaw;

      // Squash & stretch
      const sy = b.squash;
      const sxz = 1 / Math.sqrt(Math.max(0.5, sy));
      rig.bodyGroup.scale.set(sxz, sy, sxz);

      // Lean slightly when running or swinging
      const speed = Math.hypot(b.vx, b.vz);
      rig.bodyGroup.rotation.x = b.dangling
        ? Math.sin(t * 12) * 0.18
        : Math.min(0.24, speed * 0.032);

      // Feet & hands animation
      const swing = b.onGround && speed > 0.35 ? Math.sin(b.walkCycle) * 0.22 : 0;
      rig.leftFoot.position.z = swing;
      rig.rightFoot.position.z = -swing;
      rig.leftHand.position.y = b.dangling || !b.onGround ? 1.05 : 0.68 + swing * 0.35;
      rig.rightHand.position.y = b.dangling || !b.onGround ? 1.05 : 0.68 - swing * 0.35;

      // Dynamic 2D expression texture on 3D face!
      if (rig.lastMood !== b.mood) {
        rig.lastMood = b.mood;
        drawFaceOnCanvas(rig.faceCanvas, b.mood);
        rig.faceTex.needsUpdate = true;
      }

      // Anchor ring & hug halo
      rig.anchorRing.visible = b.anchored && b.onGround;
      if (rig.anchorRing.visible) {
        const s = 1 + Math.sin(t * 10) * 0.08;
        rig.anchorRing.scale.set(s, s, 1);
      }
      rig.hugHalo.visible = b.hugBoostSec > 0 && !b.anchored;

      // Ground landing shadow ring directly below character!
      if (b.groundBelowY !== null) {
        rig.landingRing.visible = true;
        const drop = Math.max(0, b.y - b.groundBelowY);
        rig.landingRing.position.set(b.x, b.groundBelowY + 0.04, b.z);
        const s = Math.max(0.55, 1.05 - drop * 0.08);
        rig.landingRing.scale.set(s, s, 1);
        const mat = rig.landingRing.material as THREE.MeshBasicMaterial;
        mat.color.setHex(drop > 0.35 ? 0xffd93d : 0x1c162e);
        mat.opacity = drop > 0.35 ? 0.8 : 0.38;
      } else {
        rig.landingRing.visible = false;
      }
    }

    // Sync 3D Elastic Rope Segments & Midpoint Heart Pendant!
    for (let i = 0; i < this.ropeRigs.length; i += 1) {
      const rig = this.ropeRigs[i]!;
      const a = sim.bodies[i];
      const b = sim.bodies[i + 1];
      const link = sim.ropeLinks[i];
      if (!a || !b || !link) {
        rig.segments.forEach((m) => (m.visible = false));
        rig.heartMesh.visible = false;
        continue;
      }

      const ax = a.x;
      const ay = a.y + 0.68;
      const az = a.z;
      const bx = b.x;
      const by = b.y + 0.68;
      const bz = b.z;
      const sag = Math.max(0, (1 - link.tension01) * 0.85) * (link.slingshotReady ? 0.05 : 1);

      if (link.slingshotReady) {
        rig.mat.color.setHex(0xffd93d);
        rig.mat.emissive.setHex(0xff9f1c);
      } else if (link.snappedWarning) {
        rig.mat.color.setHex(Math.floor(t * 14) % 2 === 0 ? 0xff1e42 : 0xffffff);
        rig.mat.emissive.setHex(0xff0022);
      } else {
        rig.mat.color.setHex(0xff3b78);
        rig.mat.emissive.setHex(0x990033);
      }

      const count = rig.segments.length;
      for (let s = 0; s < count; s += 1) {
        const u = (s + 0.5) / count;
        const m = rig.segments[s]!;
        m.visible = true;
        const curveSag = -4 * u * (1 - u) * sag;
        m.position.set(
          ax + (bx - ax) * u,
          ay + (by - ay) * u + curveSag,
          az + (bz - az) * u,
        );
        const pulse = link.slingshotReady ? 1.25 : 0.95 + link.tension01 * 0.2;
        m.scale.setScalar(pulse);
      }

      rig.heartMesh.visible = true;
      rig.heartMesh.position.set(
        (ax + bx) * 0.5,
        (ay + by) * 0.5 - sag,
        (az + bz) * 0.5,
      );
      rig.heartMesh.rotation.y = t * 2.8;
      const hs = 0.52 + Math.sin(t * (5 + link.tension01 * 10)) * 0.1;
      rig.heartMesh.scale.setScalar(hs);
    }

    // Sync 3D Ketepel Cinta Parabolic Arc!
    const preview = sim.slingshotPreview;
    this.slingshotDots.forEach((dot, idx) => {
      if (!preview || idx >= preview.arcPoints.length) {
        dot.visible = false;
        return;
      }
      const pt = preview.arcPoints[idx]!;
      dot.visible = true;
      dot.position.set(pt.x, pt.y, pt.z);
      const s = 0.8 + Math.sin(t * 12 - idx * 0.5) * 0.25;
      dot.scale.setScalar(s);
    });

    // Sync 3D Particle Pool
    this.particlePool.forEach((mesh, idx) => {
      const p = sim.particles[idx];
      if (!p) {
        mesh.visible = false;
        return;
      }
      mesh.visible = true;
      mesh.position.set(p.x, p.y, p.z);
      mesh.rotation.x += 0.12;
      mesh.rotation.y += 0.14;
      const fade = Math.max(0.01, 1 - p.age / p.life);
      mesh.scale.setScalar(p.size * 4.5 * fade);
      if (mesh.material instanceof THREE.MeshStandardMaterial) {
        mesh.material.color.set(p.color);
      }
    });
  }

  private syncCamera(sim: TaliJodohSimulation): void {
    if (sim.bodies.length === 0) return;

    let minX = Infinity;
    let maxX = -Infinity;
    let sumX = 0;
    let sumY = 0;
    let sumZ = 0;
    for (const b of sim.bodies) {
      minX = Math.min(minX, b.x);
      maxX = Math.max(maxX, b.x);
      sumX += b.x;
      sumY += Math.max(b.y, -2.5);
      sumZ += b.z;
    }
    const n = sim.bodies.length;
    const midX = sumX / n;
    const midY = sumY / n;
    const midZ = sumZ / n;
    const spread = Math.max(0, maxX - minX);

    // Heroic 3/4 3D platformer camera angle (~23° pitch, NOT top-down birdview!)
    const desiredTarget = new THREE.Vector3(midX + 2.4, midY + 1.15, midZ * 0.3);
    const desiredPos = new THREE.Vector3(
      midX + 1.9,
      midY + 6.5 + spread * 0.24,
      15.4 + spread * 0.58,
    );

    if (!this.camInitialized) {
      this.camTarget.copy(desiredTarget);
      this.camPos.copy(desiredPos);
      this.camInitialized = true;
    } else {
      this.camTarget.lerp(desiredTarget, 0.1);
      this.camPos.lerp(desiredPos, 0.085);
    }

    // Subtle screen shake
    const shakeX = sim.screenShake > 0 ? (Math.random() - 0.5) * sim.screenShake * 0.9 : 0;
    const shakeY = sim.screenShake > 0 ? (Math.random() - 0.5) * sim.screenShake * 0.9 : 0;

    this.camera.position.set(this.camPos.x + shakeX, this.camPos.y + shakeY, this.camPos.z);
    this.camera.lookAt(this.camTarget);

    // Keep shadow frustum centered around players
    if (this.sunLight) {
      this.sunLight.position.set(this.camTarget.x + 12, this.camTarget.y + 24, 15);
      this.sunLight.target.position.copy(this.camTarget);
      this.sunLight.target.updateMatrixWorld();
    }
  }

  private projectToScreen(x: number, y: number, z: number): { sx: number; sy: number; visible: boolean } {
    const v = new THREE.Vector3(x, y, z);
    v.project(this.camera);
    const visible = v.z >= -1 && v.z <= 1;
    return {
      sx: (v.x * 0.5 + 0.5) * this.viewW,
      sy: (-v.y * 0.5 + 0.5) * this.viewH,
      visible,
    };
  }

  private renderHudOverlay(sim: TaliJodohSimulation): void {
    const ctx = this.hudCtx;
    if (!ctx) return;
    const w = this.viewW;
    const h = this.viewH;
    ctx.clearRect(0, 0, w, h);

    // 1. Projected 3D Player Name Tags, Speech Bubbles & Dangle Countdown!
    for (const b of sim.bodies) {
      const head = this.projectToScreen(b.x, b.y + 1.85, b.z);
      if (!head.visible) continue;

      // Name pill
      ctx.font = '800 13px "Plus Jakarta Sans", system-ui, sans-serif';
      const nameText = b.anchored ? `⚓ ${b.player.name}` : b.player.name;
      const tw = ctx.measureText(nameText).width + 18;
      const px = head.sx - tw / 2;
      const py = head.sy - 14;

      ctx.fillStyle = b.anchored ? '#FFD93D' : '#FFFFFF';
      ctx.strokeStyle = '#1C162E';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.roundRect(px, py, tw, 24, 12);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#1C162E';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(nameText, head.sx, py + 12);

      // Speech bubble above name
      if (b.speechText) {
        ctx.font = '900 13px "Plus Jakarta Sans", system-ui, sans-serif';
        const sw = ctx.measureText(b.speechText).width + 22;
        const bx = head.sx - sw / 2;
        const by = py - 34;
        ctx.fillStyle = '#FFF3F7';
        ctx.strokeStyle = '#1C162E';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.roundRect(bx, by, sw, 26, 12);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#E11D64';
        ctx.fillText(b.speechText, head.sx, by + 13);
      }

      // Dangling survival ring!
      if (b.dangling) {
        const pct = Math.max(0, 1 - b.hangingSec / sim.mode.hangGraceSeconds);
        ctx.beginPath();
        ctx.arc(head.sx, py - 46, 16, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * pct);
        ctx.strokeStyle = '#FF2E63';
        ctx.lineWidth = 5;
        ctx.stroke();
        ctx.fillStyle = '#FFFFFF';
        ctx.font = '900 11px system-ui, sans-serif';
        ctx.fillText('🆘', head.sx, py - 45);
      }
    }

    // 2. Projected 3D Floating Score/Action Popups
    for (const pop of sim.popups) {
      const pt = this.projectToScreen(pop.x, pop.y, pop.z);
      if (!pt.visible) continue;
      const alpha = Math.max(0, 1 - pop.age / pop.life);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.font = '900 18px "Fredoka", "Plus Jakarta Sans", system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.strokeStyle = '#1C162E';
      ctx.lineWidth = 4.5;
      ctx.strokeText(pop.text, pt.sx, pt.sy);
      ctx.fillStyle = pop.color;
      ctx.fillText(pop.text, pt.sx, pt.sy);
      ctx.restore();
    }

    // 3. Projected Ketepel Cinta Ready Callout!
    if (sim.slingshotPreview) {
      const mid = this.projectToScreen(
        (sim.slingshotPreview.from.x + sim.slingshotPreview.anchor.x) * 0.5,
        sim.slingshotPreview.anchor.y + 3.15,
        sim.slingshotPreview.anchor.z,
      );
      if (mid.visible) {
        const label = '🚀 TAP A LONTAR 3D!';
        ctx.font = '900 15px "Plus Jakarta Sans", system-ui, sans-serif';
        const lw = ctx.measureText(label).width + 24;
        ctx.fillStyle = '#57D66B';
        ctx.strokeStyle = '#1C162E';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.roundRect(mid.sx - lw / 2, mid.sy - 16, lw, 30, 15);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#1C162E';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(label, mid.sx, mid.sy - 1);
      }
    }

    // 4. Top Neo-Brutalist Ramean HUD Bar
    // Left pill: Stage info + progress bar
    const stagePillW = Math.min(340, w * 0.34);
    ctx.fillStyle = '#FFFFFF';
    ctx.strokeStyle = '#1C162E';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.roundRect(16, 14, stagePillW, 58, 18);
    ctx.fill();
    ctx.stroke();

    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillStyle = '#FF4D8D';
    ctx.font = '900 11px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillText(`TALI JODOH 3D · STAGE ${sim.stageIndex + 1}/${TALI_STAGES.length}`, 30, 22);
    ctx.fillStyle = '#1C162E';
    ctx.font = '900 18px "Fredoka", "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillText(sim.stage.name, 30, 36);

    // Course progress bar inside left pill
    const avgX =
      sim.bodies.length > 0
        ? sim.bodies.reduce((s, b) => s + b.x, 0) / sim.bodies.length
        : 0;
    const progress = Math.max(0, Math.min(1, avgX / Math.max(1, sim.stage.goal.x)));
    const barX = 30;
    const barY = 61;
    const barW = stagePillW - 28;
    ctx.fillStyle = '#FFE4EC';
    ctx.beginPath();
    ctx.roundRect(barX, barY, barW, 6, 3);
    ctx.fill();
    ctx.fillStyle = '#FF4D8D';
    ctx.beginPath();
    ctx.roundRect(barX, barY, Math.max(8, barW * progress), 6, 3);
    ctx.fill();

    // Center pill: Score & Timer
    const mins = Math.floor(Math.ceil(sim.timeLeftSec) / 60);
    const secs = Math.ceil(sim.timeLeftSec) % 60;
    const timerStr = `${mins}:${String(secs).padStart(2, '0')}`;

    const centerW = 248;
    const centerX = w / 2 - centerW / 2;
    ctx.fillStyle = sim.timeLeftSec <= 25 ? '#FF4D6D' : '#FFD93D';
    ctx.strokeStyle = '#1C162E';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.roundRect(centerX, 14, centerW, 48, 24);
    ctx.fill();
    ctx.stroke();

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = sim.timeLeftSec <= 25 ? '#FFFFFF' : '#1C162E';
    ctx.font = '900 20px "Fredoka", "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillText(`💕 ${sim.teamScore}   ·   ⏱ ${timerStr}`, w / 2, 38);

    // Right pill: Quick 3D Controls Legend
    const rightW = Math.min(285, w * 0.27);
    ctx.fillStyle = '#FFF3F7';
    ctx.strokeStyle = '#1C162E';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.roundRect(w - rightW - 16, 14, rightW, 48, 18);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#1C162E';
    ctx.font = '800 12px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('🦘 A: Lompat/Tarik · ⚓ B: Jangkar/Ketepel', w - rightW / 2 - 16, 38);

    // Bottom stage hint pill (subtle)
    const hintText = `💡 ${sim.stage.hint}`;
    ctx.font = '800 13px "Plus Jakarta Sans", system-ui, sans-serif';
    const hintW = Math.min(w - 40, ctx.measureText(hintText).width + 34);
    ctx.fillStyle = 'rgba(28, 22, 46, 0.84)';
    ctx.strokeStyle = '#FFD93D';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(w / 2 - hintW / 2, h - 46, hintW, 32, 16);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#FFFFFF';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(hintText, w / 2, h - 30);

    // 5. Countdown or Stage Clear Center Banner
    if (sim.phase === 'countdown') {
      const sec = Math.max(1, Math.ceil(sim.countdownLeft));
      ctx.fillStyle = 'rgba(28, 22, 46, 0.45)';
      ctx.fillRect(0, 0, w, h);

      ctx.fillStyle = '#FFD93D';
      ctx.strokeStyle = '#1C162E';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.roundRect(w / 2 - 220, h / 2 - 96, 440, 192, 28);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#1C162E';
      ctx.font = '900 22px "Fredoka", system-ui, sans-serif';
      ctx.fillText(`STAGE 1 · ${sim.stage.name.toUpperCase()}`, w / 2, h / 2 - 52);
      ctx.fillStyle = '#FF3B6B';
      ctx.font = '900 72px "Fredoka", system-ui, sans-serif';
      ctx.fillText(String(sec), w / 2, h / 2 + 12);
      ctx.fillStyle = '#1C162E';
      ctx.font = '800 14px "Plus Jakarta Sans", system-ui, sans-serif';
      ctx.fillText('Siap lompat & kerja bareng di lintasan 3D!', w / 2, h / 2 + 68);
    } else if (sim.phase === 'stage_clear' && sim.bannerText) {
      ctx.fillStyle = 'rgba(28, 22, 46, 0.35)';
      ctx.fillRect(0, 0, w, h);

      ctx.fillStyle = '#FFE4EC';
      ctx.strokeStyle = '#1C162E';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.roundRect(w / 2 - 260, h / 2 - 74, 520, 148, 28);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#1C162E';
      ctx.font = '900 32px "Fredoka", system-ui, sans-serif';
      ctx.fillText(sim.bannerText, w / 2, h / 2 - 18);
      if (sim.bannerSubtext) {
        ctx.fillStyle = '#FF3B6B';
        ctx.font = '800 18px "Plus Jakarta Sans", system-ui, sans-serif';
        ctx.fillText(sim.bannerSubtext, w / 2, h / 2 + 28);
      }
    }
  }

  destroy(): void {
    if (this.resizeObserver) {
      this.resizeObserver.disconnect();
      this.resizeObserver = null;
    }
    disposeObject3D(this.stageGroup);
    disposeObject3D(this.dynamicGroup);
    this.stageGroup.clear();
    this.dynamicGroup.clear();
    for (const rig of this.playerRigs.values()) {
      rig.faceTex.dispose();
    }
    this.playerRigs.clear();
    this.ropeRigs = [];
    this.slingshotDots = [];
    this.particlePool = [];
    if (this.heartGeo) {
      this.heartGeo.dispose();
      this.heartGeo = null;
    }
    if (this.skyTex) {
      this.skyTex.dispose();
      this.skyTex = null;
    }
    for (const tex of this.blockTextures.values()) {
      tex.dispose();
    }
    this.blockTextures.clear();
    if (this.webglRenderer) {
      this.webglRenderer.dispose();
      this.webglRenderer = null;
    }
    if (this.container) {
      this.container.innerHTML = '';
      this.container = null;
    }
    this.wrapper = null;
    this.hudCanvas = null;
    this.hudCtx = null;
    this.currentStageKey = '';
    this.camInitialized = false;
  }
}
