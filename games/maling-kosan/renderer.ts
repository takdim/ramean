import * as THREE from 'three';
import { LOOT_CATALOG, MALING_MODES, type LootTypeDef } from './config';
import type { GuardDef, HideSpotDef, MalingMapDef, WallRect } from './levels';
import {
  castVisionRay,
  computeCanLandingPoint,
  getBagSlotsUsed,
  type MalingMood,
  type MalingPlayerState,
  type MalingSimEvent,
  type MalingState,
} from './simulation';

const VISION_RAY_STEPS = 22;

interface ThiefRig {
  root: THREE.Group;
  bodyGroup: THREE.Group;
  leftFoot: THREE.Mesh;
  rightFoot: THREE.Mesh;
  leftArm: THREE.Mesh;
  rightArm: THREE.Mesh;
  faceCanvas: HTMLCanvasElement;
  faceTex: THREE.CanvasTexture;
  lastMood: MalingMood | null;
  bagGroup: THREE.Group;
  lastBagSig: string;
  shieldRing: THREE.Mesh;
  aimDots: THREE.Mesh[];
  aimRing: THREE.Mesh;
}

interface GuardRig {
  root: THREE.Group;
  bodyGroup: THREE.Group;
  leftFoot: THREE.Mesh;
  rightFoot: THREE.Mesh;
  armGroup: THREE.Group;
  coneMesh: THREE.Mesh;
  coneGeo: THREE.BufferGeometry;
  coneMat: THREE.MeshBasicMaterial;
  spotLight: THREE.PointLight;
}

interface CctvRig {
  headGroup: THREE.Group;
  ledMat: THREE.MeshBasicMaterial;
  coneMesh: THREE.Mesh;
  coneGeo: THREE.BufferGeometry;
  coneMat: THREE.MeshBasicMaterial;
}

interface LaserRig {
  beams: THREE.Mesh[];
  beamMat: THREE.MeshBasicMaterial;
}

interface SwitchRig {
  orbMat: THREE.MeshStandardMaterial;
  lever: THREE.Mesh;
}

interface HideSpotRig {
  def: HideSpotDef;
  group: THREE.Group;
  peekingEyes: THREE.Group;
}

interface BurstParticle {
  mesh: THREE.Mesh;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
}

// ---------------------------------------------------------------------------
// Procedural Canvas Textures & 3D Mini-Meshes
// ---------------------------------------------------------------------------

function createFloorTexture(map: MalingMapDef): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  const hexA = `#${map.palette.floorColor.toString(16).padStart(6, '0')}`;
  const hexB = `#${map.palette.floorTileAlt.toString(16).padStart(6, '0')}`;

  ctx.fillStyle = hexA;
  ctx.fillRect(0, 0, 256, 256);
  ctx.fillStyle = hexB;
  ctx.fillRect(0, 0, 128, 128);
  ctx.fillRect(128, 128, 128, 128);

  // Subtle tile grout & texture grain
  ctx.strokeStyle = 'rgba(0,0,0,0.14)';
  ctx.lineWidth = 4;
  ctx.strokeRect(2, 2, 124, 124);
  ctx.strokeRect(130, 2, 124, 124);
  ctx.strokeRect(2, 130, 124, 124);
  ctx.strokeRect(130, 130, 124, 124);

  if (map.id === 'kosan') {
    // Cozy wood-plank lines
    ctx.strokeStyle = 'rgba(40,22,8,0.18)';
    ctx.lineWidth = 2;
    for (let y = 16; y < 256; y += 32) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(256, y);
      ctx.stroke();
    }
  } else if (map.id === 'museum' || map.id === 'sultan') {
    // Subtle marble diagonal sheen
    ctx.strokeStyle = 'rgba(255,255,255,0.12)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(0, 40);
    ctx.lineTo(210, 256);
    ctx.moveTo(90, 0);
    ctx.lineTo(256, 170);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(Math.round(map.width / 2), Math.round(map.depth / 2));
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createCreakPlankTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#9E6B3B';
  ctx.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 4; i += 1) {
    ctx.fillStyle = i % 2 === 0 ? '#AD7744' : '#8E5B2E';
    ctx.fillRect(0, i * 32, 128, 30);
    ctx.fillStyle = '#5B3718';
    ctx.fillRect(0, i * 32 + 30, 128, 2);
  }
  // Warning crack zigzag
  ctx.strokeStyle = '#FFD23F';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(22, 64);
  ctx.lineTo(44, 52);
  ctx.lineTo(64, 72);
  ctx.lineTo(86, 54);
  ctx.lineTo(106, 64);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function drawThiefFace(ctx: CanvasRenderingContext2D, mood: MalingMood): void {
  ctx.clearRect(0, 0, 128, 128);
  // Warm skin tone
  ctx.fillStyle = '#FFE0BD';
  ctx.fillRect(0, 0, 128, 128);

  // Iconic black bandit domino eye mask!
  ctx.fillStyle = '#191C26';
  ctx.beginPath();
  ctx.roundRect(10, 30, 108, 42, 18);
  ctx.fill();

  // Eyes inside mask cutouts
  ctx.fillStyle = '#FFFFFF';
  if (mood === 'panicked') {
    ctx.beginPath();
    ctx.arc(40, 51, 14, 0, Math.PI * 2);
    ctx.arc(88, 51, 14, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#111';
    ctx.beginPath();
    ctx.arc(40, 51, 5.5, 0, Math.PI * 2);
    ctx.arc(88, 51, 5.5, 0, Math.PI * 2);
    ctx.fill();
    // Sweat drops
    ctx.fillStyle = '#4CC9F0';
    ctx.beginPath();
    ctx.arc(108, 28, 7, 0, Math.PI * 2);
    ctx.fill();
    // Screaming O mouth
    ctx.fillStyle = '#111';
    ctx.beginPath();
    ctx.ellipse(64, 96, 14, 17, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#FF5C77';
    ctx.beginPath();
    ctx.ellipse(64, 102, 8, 7, 0, 0, Math.PI * 2);
    ctx.fill();
  } else if (mood === 'shoved') {
    // Dizzy X eyes
    ctx.strokeStyle = '#FFD23F';
    ctx.lineWidth = 6;
    ctx.lineCap = 'round';
    for (const cx of [40, 88]) {
      ctx.beginPath();
      ctx.moveTo(cx - 9, 42);
      ctx.lineTo(cx + 9, 60);
      ctx.moveTo(cx + 9, 42);
      ctx.lineTo(cx - 9, 60);
      ctx.stroke();
    }
    // Wobbly mouth
    ctx.strokeStyle = '#111';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(42, 98);
    ctx.quadraticCurveTo(53, 88, 64, 98);
    ctx.quadraticCurveTo(75, 108, 86, 98);
    ctx.stroke();
  } else if (mood === 'greedy') {
    // Golden star/sparkle eyes!
    ctx.fillStyle = '#FFD23F';
    for (const cx of [40, 88]) {
      ctx.beginPath();
      ctx.arc(cx, 51, 13, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#FFF';
      ctx.beginPath();
      ctx.arc(cx - 3, 47, 4.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#FFD23F';
    }
    // Big greedy grin
    ctx.fillStyle = '#111';
    ctx.beginPath();
    ctx.arc(64, 88, 22, 0.08 * Math.PI, 0.92 * Math.PI);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#FFF';
    ctx.fillRect(48, 89, 32, 7);
  } else if (mood === 'cheeky') {
    // Smug curved eyes
    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = 6;
    ctx.lineCap = 'round';
    for (const cx of [40, 88]) {
      ctx.beginPath();
      ctx.arc(cx, 54, 10, Math.PI * 1.15, Math.PI * 1.85);
      ctx.stroke();
    }
    // Cheeky smirk + tongue
    ctx.strokeStyle = '#111';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.arc(64, 86, 20, 0.15 * Math.PI, 0.85 * Math.PI);
    ctx.stroke();
    ctx.fillStyle = '#FF5C77';
    ctx.beginPath();
    ctx.arc(76, 102, 7, 0, Math.PI);
    ctx.fill();
  } else {
    // Default sneaky narrow eyes + smirk
    ctx.beginPath();
    ctx.ellipse(40, 52, 11, 8, -0.1, 0, Math.PI * 2);
    ctx.ellipse(88, 52, 11, 8, 0.1, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#111';
    ctx.beginPath();
    ctx.arc(43, 52, 5, 0, Math.PI * 2);
    ctx.arc(91, 52, 5, 0, Math.PI * 2);
    ctx.fill();
    // Rosy cheeks
    ctx.fillStyle = 'rgba(255,107,74,0.35)';
    ctx.beginPath();
    ctx.arc(24, 84, 9, 0, Math.PI * 2);
    ctx.arc(104, 84, 9, 0, Math.PI * 2);
    ctx.fill();
    // Sneaky grin
    ctx.strokeStyle = '#111';
    ctx.lineWidth = 6;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(46, 94);
    ctx.quadraticCurveTo(68, 104, 86, 89);
    ctx.stroke();
  }
}

function createLootMiniMesh(kind: LootTypeDef['kind'], scale = 1): THREE.Group {
  const def = LOOT_CATALOG[kind];
  const g = new THREE.Group();
  const mainMat = new THREE.MeshStandardMaterial({
    color: def.color,
    roughness: def.isJackpot ? 0.25 : 0.48,
    metalness: def.isJackpot ? 0.45 : 0.08,
    emissive: def.isJackpot ? def.accentColor : 0x000000,
    emissiveIntensity: def.isJackpot ? 0.28 : 0,
  });
  const accMat = new THREE.MeshStandardMaterial({
    color: def.accentColor,
    roughness: 0.35,
    metalness: 0.2,
  });

  if (kind === 'indomie') {
    const box = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.44, 0.52), mainMat);
    box.castShadow = true;
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.64, 0.14, 0.54), accMat);
    g.add(box, stripe);
  } else if (kind === 'gitar') {
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.32, 0.16, 12), mainMat);
    body.rotation.x = Math.PI / 2;
    body.castShadow = true;
    const neck = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.52, 0.08), accMat);
    neck.position.set(0, 0.4, 0);
    g.add(body, neck);
  } else if (kind === 'kulkas') {
    const fridge = new THREE.Mesh(new THREE.BoxGeometry(0.64, 0.82, 0.56), mainMat);
    fridge.castShadow = true;
    const handle = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.26, 0.08), accMat);
    handle.position.set(0.22, 0.12, 0.3);
    g.add(fridge, handle);
  } else if (kind === 'mahkota' || kind === 'piala') {
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.24, 0.36, 8), mainMat);
    base.castShadow = true;
    const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.18), accMat);
    gem.position.y = 0.28;
    g.add(base, gem);
  } else if (kind === 'brankas') {
    const safe = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.68, 0.66), mainMat);
    safe.castShadow = true;
    const dial = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.1, 12), accMat);
    dial.rotation.x = Math.PI / 2;
    dial.position.set(0, 0, 0.36);
    g.add(safe, dial);
  } else {
    // sendal / sepatu / ps5
    const base = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.38, 0.46), mainMat);
    base.castShadow = true;
    const top = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.16, 0.38), accMat);
    top.position.y = 0.22;
    g.add(base, top);
  }

  g.scale.setScalar(scale);
  return g;
}

function createVisionFanGeometry(): THREE.BufferGeometry {
  // Triangle fan: 1 center + (VISION_RAY_STEPS + 1) arc vertices
  const vertCount = VISION_RAY_STEPS + 2;
  const positions = new Float32Array(vertCount * 3);
  const indices: number[] = [];
  for (let i = 0; i < VISION_RAY_STEPS; i += 1) {
    indices.push(0, i + 1, i + 2);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setIndex(indices);
  return geo;
}

function updateVisionFanGeometry(
  geo: THREE.BufferGeometry,
  ox: number,
  oz: number,
  facing: number,
  range: number,
  halfAngle: number,
  walls: WallRect[],
  yHeight = 0.08,
): void {
  const pos = geo.getAttribute('position') as THREE.BufferAttribute;
  pos.setXYZ(0, ox, yHeight, oz);
  for (let i = 0; i <= VISION_RAY_STEPS; i += 1) {
    const frac = i / VISION_RAY_STEPS;
    const ang = facing - halfAngle + frac * halfAngle * 2;
    const dist = walls.length > 0 ? castVisionRay(ox, oz, ang, range, walls) : range;
    pos.setXYZ(i + 1, ox + Math.cos(ang) * dist, yHeight, oz + Math.sin(ang) * dist);
  }
  pos.needsUpdate = true;
}

function formatTimer(sec: number): string {
  const s = Math.max(0, Math.ceil(sec));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${m}:${String(r).padStart(2, '0')}`;
}

// ---------------------------------------------------------------------------
// Main 3D Stealth Renderer
// ---------------------------------------------------------------------------

export class MalingKosanRenderer {
  private container: HTMLElement | null = null;
  private canvasHost: HTMLDivElement | null = null;
  private hudRoot: HTMLDivElement | null = null;
  private overlayRoot: HTMLDivElement | null = null;
  private resizeObserver: ResizeObserver | null = null;

  private renderer: THREE.WebGLRenderer | null = null;
  private scene: THREE.Scene | null = null;
  private camera: THREE.PerspectiveCamera | null = null;
  private worldGroup: THREE.Group | null = null;
  private sirenLight: THREE.PointLight | null = null;
  private activeMapId: string | null = null;

  private thiefRigs = new Map<string, ThiefRig>();
  private guardRigs = new Map<string, GuardRig>();
  private cctvRigs = new Map<string, CctvRig>();
  private laserRigs = new Map<string, LaserRig>();
  private switchRigs = new Map<string, SwitchRig>();
  private hideSpotRigs = new Map<string, HideSpotRig>();
  private lootMeshes = new Map<string, THREE.Group>();
  private canMeshes = new Map<string, THREE.Mesh>();
  private soundRingMeshes = new Map<string, THREE.Mesh>();
  private particles: BurstParticle[] = [];

  private hudMapEl: HTMLElement | null = null;
  private hudTimerEl: HTMLElement | null = null;
  private hudSecurityEl: HTMLElement | null = null;
  private hudScoresEl: HTMLElement | null = null;
  private hudBannerEl: HTMLElement | null = null;
  private hudCountdownEl: HTMLElement | null = null;
  private labelPool = new Map<string, HTMLDivElement>();
  private projVec = new THREE.Vector3();

  mount(container: HTMLElement): void {
    if (!container) return;
    this.unmount();
    this.container = container;
    container.innerHTML = '';

    const wrapper = document.createElement('div');
    wrapper.style.cssText =
      'position:relative;width:100%;height:100%;overflow:hidden;border-radius:20px;background:#0E153A;font-family:Nunito,sans-serif;user-select:none;';

    const canvasHost = document.createElement('div');
    canvasHost.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;';

    const overlayRoot = document.createElement('div');
    overlayRoot.style.cssText =
      'position:absolute;inset:0;pointer-events:none;overflow:hidden;z-index:10;';

    const hudRoot = document.createElement('div');
    hudRoot.style.cssText =
      'position:absolute;inset:0;pointer-events:none;z-index:20;display:flex;flex-direction:column;justify-content:space-between;padding:12px 14px;';
    hudRoot.innerHTML = `
      <div style="display:flex;align-items:flex-start;justify-content:space-between;gap:10px;flex-wrap:wrap;">
        <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
          <div data-mk-map style="background:#FFD23F;color:#111;border:3px solid #111;border-radius:14px;padding:6px 12px;font-family:'Lilita One',cursive;font-size:17px;box-shadow:3px 3px 0 #111;">🏠 Kosan Ibu Galak</div>
          <div data-mk-security style="display:none;background:#4DE3A1;color:#111;border:3px solid #111;border-radius:14px;padding:6px 12px;font-weight:900;font-size:13px;box-shadow:3px 3px 0 #111;">⚡ CCTV MATI</div>
        </div>
        <div data-mk-timer style="background:#FFF8E7;color:#111;border:3px solid #111;border-radius:16px;padding:6px 16px;font-family:'Lilita One',cursive;font-size:26px;line-height:1;box-shadow:4px 4px 0 #111;min-width:94px;text-align:center;">2:00</div>
        <div data-mk-scores style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;justify-content:flex-end;"></div>
      </div>
      <div style="display:flex;flex-direction:column;align-items:center;gap:8px;">
        <div data-mk-banner style="display:none;background:#FFD23F;color:#111;border:3px solid #111;border-radius:16px;padding:8px 18px;font-family:'Lilita One',cursive;font-size:21px;box-shadow:4px 4px 0 #111;text-align:center;max-width:88%;"></div>
        <div style="background:rgba(17,20,36,0.78);color:#FFF8E7;border:2px solid rgba(255,255,255,0.22);border-radius:999px;padding:4px 14px;font-size:12px;font-weight:800;backdrop-filter:blur(4px);">
          🎒 <strong>A</strong>: Ambil / Sembunyi / Guling &nbsp;·&nbsp; 💥 <strong>B</strong>: Dorong Teman / Tahan Lempar Kaleng &nbsp;·&nbsp; 🚚 Setor di Mobil Hijau!
        </div>
      </div>
      <div data-mk-countdown style="display:none;position:absolute;inset:0;align-items:center;justify-content:center;background:rgba(10,14,32,0.52);">
        <div style="background:#FFD23F;color:#111;border:4px solid #111;border-radius:28px;padding:20px 38px;box-shadow:8px 8px 0 #111;text-align:center;">
          <div style="font-size:14px;font-weight:900;text-transform:uppercase;letter-spacing:1px;">SIAP MENYELINAP!</div>
          <div data-mk-cd-num style="font-family:'Lilita One',cursive;font-size:78px;line-height:1;color:#FF5A36;">3</div>
        </div>
      </div>
    `;

    wrapper.appendChild(canvasHost);
    wrapper.appendChild(overlayRoot);
    wrapper.appendChild(hudRoot);
    container.appendChild(wrapper);

    this.canvasHost = canvasHost;
    this.overlayRoot = overlayRoot;
    this.hudRoot = hudRoot;
    this.hudMapEl = hudRoot.querySelector('[data-mk-map]');
    this.hudTimerEl = hudRoot.querySelector('[data-mk-timer]');
    this.hudSecurityEl = hudRoot.querySelector('[data-mk-security]');
    this.hudScoresEl = hudRoot.querySelector('[data-mk-scores]');
    this.hudBannerEl = hudRoot.querySelector('[data-mk-banner]');
    this.hudCountdownEl = hudRoot.querySelector('[data-mk-countdown]');

    try {
      const w = Math.max(320, canvasHost.clientWidth || 960);
      const h = Math.max(240, canvasHost.clientHeight || 540);
      const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      renderer.setSize(w, h);
      renderer.shadowMap.enabled = true;
      renderer.shadowMap.type = THREE.PCFShadowMap;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.26;
      canvasHost.appendChild(renderer.domElement);

      const scene = new THREE.Scene();
      const camera = new THREE.PerspectiveCamera(40, w / h, 0.5, 95);
      camera.position.set(0, 19.6, 18.2);
      camera.lookAt(0, 0, 0.55);

      this.renderer = renderer;
      this.scene = scene;
      this.camera = camera;

      this.resizeObserver = new ResizeObserver(() => this.handleResize());
      this.resizeObserver.observe(canvasHost);
    } catch {
      // Headless / WebGL unavailable fallback
      this.renderer = null;
    }
  }

  private handleResize(): void {
    if (!this.canvasHost || !this.renderer || !this.camera) return;
    const w = Math.max(320, this.canvasHost.clientWidth);
    const h = Math.max(240, this.canvasHost.clientHeight);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  }

  resetVisuals(): void {
    this.activeMapId = null;
    this.clearDynamicEntities();
    if (this.overlayRoot) this.overlayRoot.innerHTML = '';
    this.labelPool.clear();
  }

  private clearDynamicEntities(): void {
    if (this.worldGroup) {
      for (const m of this.lootMeshes.values()) this.worldGroup.remove(m);
      for (const m of this.canMeshes.values()) this.worldGroup.remove(m);
      for (const m of this.soundRingMeshes.values()) this.worldGroup.remove(m);
      for (const p of this.particles) this.worldGroup.remove(p.mesh);
    }
    this.thiefRigs.clear();
    this.guardRigs.clear();
    this.cctvRigs.clear();
    this.laserRigs.clear();
    this.switchRigs.clear();
    this.hideSpotRigs.clear();
    this.lootMeshes.clear();
    this.canMeshes.clear();
    this.soundRingMeshes.clear();
    this.particles = [];
  }

  unmount(): void {
    this.resizeObserver?.disconnect();
    this.resizeObserver = null;
    this.clearDynamicEntities();
    if (this.renderer) {
      this.renderer.dispose();
      this.renderer.domElement.remove();
      this.renderer = null;
    }
    this.scene = null;
    this.camera = null;
    this.worldGroup = null;
    this.sirenLight = null;
    this.activeMapId = null;
    this.labelPool.clear();
    if (this.container) {
      this.container.innerHTML = '';
      this.container = null;
    }
  }

  // -------------------------------------------------------------------------
  // Scene Builder per Map
  // -------------------------------------------------------------------------

  private buildMapScene(state: MalingState): void {
    if (!this.scene) return;
    if (this.worldGroup) {
      this.scene.remove(this.worldGroup);
    }
    this.clearDynamicEntities();

    const map = state.map;
    this.activeMapId = map.id;
    this.scene.background = new THREE.Color(map.palette.fogColor);
    this.scene.fog = new THREE.FogExp2(map.palette.fogColor, 0.014);

    if (this.camera) {
      const scale = map.width > 24 ? 1.07 : 1.0;
      this.camera.position.set(0, 19.6 * scale, 18.2 * scale);
      this.camera.lookAt(0, 0, 0.55);
    }

    const world = new THREE.Group();
    this.worldGroup = world;
    this.scene.add(world);

    // 1. Lighting
    const hemi = new THREE.HemisphereLight(
      map.palette.ambientColor,
      0x222640,
      map.palette.ambientIntensity * 1.32,
    );
    world.add(hemi);

    const moon = new THREE.DirectionalLight(map.palette.moonColor, 1.35);
    moon.position.set(-10, 22, 12);
    moon.castShadow = true;
    moon.shadow.mapSize.set(1024, 1024);
    moon.shadow.camera.left = -18;
    moon.shadow.camera.right = 18;
    moon.shadow.camera.top = 15;
    moon.shadow.camera.bottom = -15;
    moon.shadow.bias = -0.0006;
    world.add(moon);

    // Warm streetlamp light by getaway truck
    const gateLight = new THREE.PointLight(0x52ffb8, 2.0, 15);
    gateLight.position.set(map.getawayZone.x, 3.6, map.getawayZone.z + 1.1);
    world.add(gateLight);

    // Cozy interior room fill lights so diorama details pop crisply
    const leftFill = new THREE.PointLight(map.palette.accentLightHex, 1.35, 16);
    leftFill.position.set(-map.width * 0.28, 4.2, -1.2);
    const rightFill = new THREE.PointLight(map.palette.accentLightHex, 1.35, 16);
    rightFill.position.set(map.width * 0.28, 4.2, -1.2);
    world.add(leftFill, rightFill);

    // Vault accent light in deep north area
    const vaultLight = new THREE.PointLight(map.palette.accentLightHex, 2.2, 14);
    vaultLight.position.set(map.sultanVaultPad.x, 3.8, map.sultanVaultPad.z);
    world.add(vaultLight);

    // Siren light (hidden until Sultan Rush)
    const siren = new THREE.PointLight(0xff2a4b, 0, 28);
    siren.position.set(0, 8, -2);
    world.add(siren);
    this.sirenLight = siren;

    // 2. Outer Night Ground + Main Building Floor Slab
    const outerGround = new THREE.Mesh(
      new THREE.PlaneGeometry(80, 60),
      new THREE.MeshStandardMaterial({ color: 0x0d1226, roughness: 0.95 }),
    );
    outerGround.rotation.x = -Math.PI / 2;
    outerGround.position.y = -0.35;
    outerGround.receiveShadow = true;
    world.add(outerGround);

    const floorTex = createFloorTexture(map);
    const floorMesh = new THREE.Mesh(
      new THREE.BoxGeometry(map.width + 1.4, 0.36, map.depth + 1.4),
      new THREE.MeshStandardMaterial({ map: floorTex, roughness: 0.72, metalness: 0.06 }),
    );
    floorMesh.position.y = -0.18;
    floorMesh.receiveShadow = true;
    world.add(floorMesh);

    // 3. Getaway Zone Glow Pad + Cute 3D Pickup Truck
    const gz = map.getawayZone;
    const padMat = new THREE.MeshBasicMaterial({
      color: 0x2ce69b,
      transparent: true,
      opacity: 0.28,
    });
    const padMesh = new THREE.Mesh(new THREE.PlaneGeometry(gz.w, gz.d), padMat);
    padMesh.rotation.x = -Math.PI / 2;
    padMesh.position.set(gz.x, 0.03, gz.z);
    world.add(padMesh);

    // Dashed glowing border around getaway zone
    const borderGeo = new THREE.EdgesGeometry(new THREE.BoxGeometry(gz.w, 0.08, gz.d));
    const borderLines = new THREE.LineSegments(
      borderGeo,
      new THREE.LineBasicMaterial({ color: 0x4de3a1 }),
    );
    borderLines.position.set(gz.x, 0.05, gz.z);
    world.add(borderLines);

    // Parked 3D Getaway Pickup Truck right outside the open south gate!
    const truck = this.buildGetawayTruck();
    truck.position.set(gz.x, 0, gz.z + gz.d / 2 + 1.05);
    world.add(truck);

    // 4. Walls & Furniture
    for (const w of map.walls) {
      const wallObj = this.buildWallMesh(w, map);
      world.add(wallObj);
    }

    // 5. Creaky Floorboard Zones
    const creakTex = createCreakPlankTexture();
    for (const cz of map.creakZones) {
      const tex = creakTex.clone();
      tex.needsUpdate = true;
      tex.repeat.set(Math.max(1, Math.round(cz.w / 1.6)), Math.max(1, Math.round(cz.d / 1.6)));
      const plank = new THREE.Mesh(
        new THREE.BoxGeometry(cz.w, 0.06, cz.d),
        new THREE.MeshStandardMaterial({ map: tex, roughness: 0.85 }),
      );
      plank.position.set(cz.x, 0.03, cz.z);
      plank.receiveShadow = true;
      world.add(plank);
    }

    // 6. Hiding Spots (Cardboard Boxes / Closets / Barrels)
    for (const spot of map.hideSpots) {
      const rig = this.buildHideSpotRig(spot);
      world.add(rig.group);
      this.hideSpotRigs.set(spot.id, rig);
    }

    // 7. Power Switches
    for (const sw of state.switches) {
      const rig = this.buildSwitchRig(sw.def.x, sw.def.z);
      world.add(rig.root);
      this.switchRigs.set(sw.def.id, { orbMat: rig.orbMat, lever: rig.lever });
    }

    // 8. Laser Gates
    for (const las of state.lasers) {
      const rig = this.buildLaserRig(las.def.x1, las.def.z1, las.def.x2, las.def.z2);
      world.add(rig.root);
      this.laserRigs.set(las.def.id, { beams: rig.beams, beamMat: rig.beamMat });
    }

    // 9. CCTV Cameras
    for (const cam of state.cctvs) {
      const rig = this.buildCctvRig(cam.def.x, cam.def.z);
      world.add(rig.root);
      world.add(rig.coneMesh);
      this.cctvRigs.set(cam.def.id, {
        headGroup: rig.headGroup,
        ledMat: rig.ledMat,
        coneMesh: rig.coneMesh,
        coneGeo: rig.coneGeo,
        coneMat: rig.coneMat,
      });
    }

    // 10. Guards
    for (const g of state.guards) {
      const rig = this.buildGuardRig(g.def);
      world.add(rig.root);
      world.add(rig.coneMesh);
      this.guardRigs.set(g.def.id, rig);
    }

    // 11. Thieves (Players)
    for (const p of state.players) {
      const rig = this.buildThiefRig(p);
      world.add(rig.root);
      for (const dot of rig.aimDots) world.add(dot);
      world.add(rig.aimRing);
      this.thiefRigs.set(p.id, rig);
    }
  }

  private buildGetawayTruck(): THREE.Group {
    const g = new THREE.Group();
    const bodyMat = new THREE.MeshStandardMaterial({ color: 0x2ce69b, roughness: 0.35, metalness: 0.15 });
    const darkMat = new THREE.MeshStandardMaterial({ color: 0x1e2230, roughness: 0.7 });
    const glassMat = new THREE.MeshStandardMaterial({ color: 0x72efdd, roughness: 0.15, metalness: 0.5 });

    // Cab
    const cab = new THREE.Mesh(new THREE.BoxGeometry(1.7, 1.15, 1.55), bodyMat);
    cab.position.set(-1.35, 0.78, 0);
    cab.castShadow = true;
    const windshield = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.55, 1.3), glassMat);
    windshield.position.set(-2.16, 0.95, 0);
    // Flatbed cargo tray
    const bed = new THREE.Mesh(new THREE.BoxGeometry(2.7, 0.45, 1.65), bodyMat);
    bed.position.set(0.85, 0.45, 0);
    bed.castShadow = true;
    const bedInner = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.25, 1.38), darkMat);
    bedInner.position.set(0.85, 0.62, 0);
    // Wheels
    const wheelGeo = new THREE.CylinderGeometry(0.36, 0.36, 0.26, 12);
    wheelGeo.rotateX(Math.PI / 2);
    for (const [wx, wz] of [
      [-1.4, -0.82],
      [-1.4, 0.82],
      [1.3, -0.82],
      [1.3, 0.82],
    ]) {
      const wh = new THREE.Mesh(wheelGeo, darkMat);
      wh.position.set(wx ?? 0, 0.36, wz ?? 0);
      g.add(wh);
    }
    // Glowing yellow headlights
    const lampMat = new THREE.MeshBasicMaterial({ color: 0xffe66d });
    for (const lz of [-0.52, 0.52]) {
      const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.22, 0.28), lampMat);
      lamp.position.set(-2.22, 0.52, lz);
      g.add(lamp);
    }

    g.add(cab, windshield, bed, bedInner);
    return g;
  }

  private buildWallMesh(w: WallRect, map: MalingMapDef): THREE.Group {
    const g = new THREE.Group();
    g.position.set(w.x, 0, w.z);

    let mainColor = map.palette.wallColor;
    let topColor = map.palette.wallTopColor;
    if (w.style === 'shelf') {
      mainColor = 0x2b3a55;
      topColor = 0xff6b4a;
    } else if (w.style === 'crate') {
      mainColor = 0x9c6644;
      topColor = 0xb08968;
    } else if (w.style === 'hedge') {
      mainColor = 0x2d6a4f;
      topColor = 0x52b788;
    } else if (w.style === 'bed') {
      mainColor = 0xe63946;
      topColor = 0xf1faee;
    } else if (w.style === 'counter') {
      mainColor = 0xd4a373;
      topColor = 0xfaedcd;
    }

    const body = new THREE.Mesh(
      new THREE.BoxGeometry(w.w, w.h, w.d),
      new THREE.MeshStandardMaterial({ color: mainColor, roughness: 0.72 }),
    );
    body.position.y = w.h / 2;
    body.castShadow = true;
    body.receiveShadow = true;
    g.add(body);

    // Crisp neo-brutalist top cap rim
    const cap = new THREE.Mesh(
      new THREE.BoxGeometry(w.w + 0.08, 0.14, w.d + 0.08),
      new THREE.MeshStandardMaterial({ color: topColor, roughness: 0.5 }),
    );
    cap.position.y = w.h + 0.05;
    cap.castShadow = true;
    g.add(cap);

    // Extra props for shelves (colorful snack rows!) or beds (pillow!)
    if (w.style === 'shelf') {
      const snackColors = [0xffd23f, 0x4cc9f0, 0xff6b4a, 0x4de3a1];
      const count = Math.max(2, Math.floor(w.d / 1.1));
      for (let i = 0; i < count; i += 1) {
        const zOff = -w.d / 2 + 0.55 + i * (w.d / count);
        const item = new THREE.Mesh(
          new THREE.BoxGeometry(w.w + 0.12, 0.34, 0.44),
          new THREE.MeshStandardMaterial({ color: snackColors[i % snackColors.length], roughness: 0.4 }),
        );
        item.position.set(0, w.h * 0.65, zOff);
        g.add(item);
      }
    } else if (w.style === 'bed') {
      const pillow = new THREE.Mesh(
        new THREE.BoxGeometry(0.65, 0.22, w.d * 0.62),
        new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.8 }),
      );
      pillow.position.set(-w.w * 0.28, w.h + 0.14, 0);
      g.add(pillow);
    }

    return g;
  }

  private buildHideSpotRig(spot: HideSpotDef): HideSpotRig {
    const group = new THREE.Group();
    group.position.set(spot.x, 0, spot.z);

    if (spot.kind === 'barrel') {
      const barrel = new THREE.Mesh(
        new THREE.CylinderGeometry(0.56, 0.52, 1.12, 12),
        new THREE.MeshStandardMaterial({ color: 0x8d5b4c, roughness: 0.78 }),
      );
      barrel.position.y = 0.56;
      barrel.castShadow = true;
      const band = new THREE.Mesh(
        new THREE.CylinderGeometry(0.58, 0.58, 0.14, 12),
        new THREE.MeshStandardMaterial({ color: 0x333845, metalness: 0.5 }),
      );
      band.position.y = 0.56;
      group.add(barrel, band);
    } else if (spot.kind === 'closet') {
      const cab = new THREE.Mesh(
        new THREE.BoxGeometry(1.12, 1.65, 0.96),
        new THREE.MeshStandardMaterial({ color: 0x6f4e37, roughness: 0.7 }),
      );
      cab.position.y = 0.825;
      cab.castShadow = true;
      const knob = new THREE.Mesh(
        new THREE.SphereGeometry(0.08, 8, 8),
        new THREE.MeshStandardMaterial({ color: 0xffd23f, metalness: 0.5 }),
      );
      knob.position.set(0.18, 0.85, 0.5);
      group.add(cab, knob);
    } else {
      // Iconic sneaking cardboard box!
      const box = new THREE.Mesh(
        new THREE.BoxGeometry(1.08, 0.96, 1.08),
        new THREE.MeshStandardMaterial({ color: 0xc9965b, roughness: 0.85 }),
      );
      box.position.y = 0.48;
      box.castShadow = true;
      const tape = new THREE.Mesh(
        new THREE.BoxGeometry(1.1, 0.08, 0.22),
        new THREE.MeshStandardMaterial({ color: 0xe6c79c, roughness: 0.6 }),
      );
      tape.position.y = 0.95;
      group.add(box, tape);
    }

    // Glowing stealth ring under hiding spot so players recognize it
    const hintRing = new THREE.Mesh(
      new THREE.RingGeometry(0.68, 0.82, 20),
      new THREE.MeshBasicMaterial({ color: 0x4cc9f0, side: THREE.DoubleSide, transparent: true, opacity: 0.5 }),
    );
    hintRing.rotation.x = -Math.PI / 2;
    hintRing.position.y = 0.04;
    group.add(hintRing);

    // Peeking cartoon eyes when someone is hidden inside!
    const peekingEyes = new THREE.Group();
    peekingEyes.position.set(0, 0.62, 0.56);
    const eyeMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    const pupilMat = new THREE.MeshBasicMaterial({ color: 0x111111 });
    for (const ex of [-0.18, 0.18]) {
      const ew = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 8), eyeMat);
      ew.position.set(ex, 0, 0);
      const ep = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 8), pupilMat);
      ep.position.set(ex, 0, 0.08);
      peekingEyes.add(ew, ep);
    }
    peekingEyes.visible = false;
    group.add(peekingEyes);

    return { def: spot, group, peekingEyes };
  }

  private buildSwitchRig(x: number, z: number): {
    root: THREE.Group;
    orbMat: THREE.MeshStandardMaterial;
    lever: THREE.Mesh;
  } {
    const root = new THREE.Group();
    root.position.set(x, 0, z);
    const ped = new THREE.Mesh(
      new THREE.BoxGeometry(0.7, 1.1, 0.7),
      new THREE.MeshStandardMaterial({ color: 0x2b2d42, roughness: 0.5, metalness: 0.3 }),
    );
    ped.position.y = 0.55;
    ped.castShadow = true;
    const orbMat = new THREE.MeshStandardMaterial({
      color: 0x4de3a1,
      emissive: 0x4de3a1,
      emissiveIntensity: 0.8,
    });
    const orb = new THREE.Mesh(new THREE.SphereGeometry(0.22, 12, 12), orbMat);
    orb.position.y = 1.28;
    const lever = new THREE.Mesh(
      new THREE.BoxGeometry(0.12, 0.45, 0.12),
      new THREE.MeshStandardMaterial({ color: 0xffd23f }),
    );
    lever.position.set(0.32, 0.85, 0);
    lever.rotation.z = -0.5;
    root.add(ped, orb, lever);
    return { root, orbMat, lever };
  }

  private buildLaserRig(
    x1: number,
    z1: number,
    x2: number,
    z2: number,
  ): { root: THREE.Group; beams: THREE.Mesh[]; beamMat: THREE.MeshBasicMaterial } {
    const root = new THREE.Group();
    const postMat = new THREE.MeshStandardMaterial({ color: 0x222536, metalness: 0.4, roughness: 0.4 });
    const postGeo = new THREE.CylinderGeometry(0.14, 0.18, 1.5, 10);
    const p1 = new THREE.Mesh(postGeo, postMat);
    p1.position.set(x1, 0.75, z1);
    const p2 = new THREE.Mesh(postGeo, postMat);
    p2.position.set(x2, 0.75, z2);
    root.add(p1, p2);

    const len = Math.hypot(x2 - x1, z2 - z1);
    const midX = (x1 + x2) / 2;
    const midZ = (z1 + z2) / 2;
    const angle = Math.atan2(z2 - z1, x2 - x1);

    const beamMat = new THREE.MeshBasicMaterial({
      color: 0xff2a55,
      transparent: true,
      opacity: 0.88,
    });
    const beams: THREE.Mesh[] = [];
    for (const h of [0.38, 0.82, 1.24]) {
      const beam = new THREE.Mesh(new THREE.BoxGeometry(len, 0.09, 0.09), beamMat);
      beam.position.set(midX, h, midZ);
      beam.rotation.y = -angle;
      root.add(beam);
      beams.push(beam);
    }

    return { root, beams, beamMat };
  }

  private buildCctvRig(x: number, z: number): {
    root: THREE.Group;
    headGroup: THREE.Group;
    ledMat: THREE.MeshBasicMaterial;
    coneMesh: THREE.Mesh;
    coneGeo: THREE.BufferGeometry;
    coneMat: THREE.MeshBasicMaterial;
  } {
    const root = new THREE.Group();
    root.position.set(x, 2.35, z);
    const mount = new THREE.Mesh(
      new THREE.CylinderGeometry(0.18, 0.18, 0.4, 8),
      new THREE.MeshStandardMaterial({ color: 0x2b2d42 }),
    );
    root.add(mount);

    const headGroup = new THREE.Group();
    const camBody = new THREE.Mesh(
      new THREE.BoxGeometry(0.68, 0.34, 0.38),
      new THREE.MeshStandardMaterial({ color: 0xf8f9fa, roughness: 0.3 }),
    );
    camBody.position.x = 0.22;
    const lens = new THREE.Mesh(
      new THREE.CylinderGeometry(0.13, 0.13, 0.16, 10),
      new THREE.MeshStandardMaterial({ color: 0x111111 }),
    );
    lens.rotation.z = Math.PI / 2;
    lens.position.x = 0.58;
    const ledMat = new THREE.MeshBasicMaterial({ color: 0xff2a55 });
    const led = new THREE.Mesh(new THREE.SphereGeometry(0.07, 8, 8), ledMat);
    led.position.set(0.45, 0.2, 0);
    headGroup.add(camBody, lens, led);
    root.add(headGroup);

    const coneGeo = createVisionFanGeometry();
    const coneMat = new THREE.MeshBasicMaterial({
      color: 0x00f5d4,
      transparent: true,
      opacity: 0.24,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const coneMesh = new THREE.Mesh(coneGeo, coneMat);
    return { root, headGroup, ledMat, coneMesh, coneGeo, coneMat };
  }

  private buildGuardRig(def: GuardDef): GuardRig {
    const root = new THREE.Group();
    const bodyGroup = new THREE.Group();
    root.add(bodyGroup);

    const isGhost = def.role === 'hantu';
    const isIbu = def.role === 'ibu-kos';
    const isMuseum = def.role === 'museum';

    const outfitColor = isGhost ? 0x56f5d5 : isIbu ? 0xe04f8a : isMuseum ? 0x8d2b45 : 0x243b6b;
    const outfitMat = new THREE.MeshStandardMaterial({
      color: outfitColor,
      roughness: 0.55,
      transparent: isGhost,
      opacity: isGhost ? 0.78 : 1,
      emissive: isGhost ? 0x00c9a7 : 0x000000,
      emissiveIntensity: isGhost ? 0.45 : 0,
    });

    // Torso / dress
    const torso = new THREE.Mesh(
      isIbu || isGhost
        ? new THREE.CylinderGeometry(0.32, 0.52, 0.96, 12)
        : new THREE.BoxGeometry(0.76, 0.88, 0.56),
      outfitMat,
    );
    torso.position.y = 0.78;
    torso.castShadow = !isGhost;
    bodyGroup.add(torso);

    // Head
    const head = new THREE.Mesh(
      new THREE.SphereGeometry(0.38, 14, 12),
      new THREE.MeshStandardMaterial({
        color: isGhost ? 0xcafff3 : 0xffd7b5,
        roughness: 0.6,
        emissive: isGhost ? 0x39e5c6 : 0x000000,
        emissiveIntensity: isGhost ? 0.35 : 0,
      }),
    );
    head.position.y = 1.48;
    head.castShadow = !isGhost;
    bodyGroup.add(head);

    // Eyes facing +X (local forward)
    const eyeMat = new THREE.MeshBasicMaterial({ color: isGhost ? 0xff2a55 : 0x111111 });
    for (const ez of [-0.13, 0.13]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 8), eyeMat);
      eye.position.set(0.33, 1.52, ez);
      bodyGroup.add(eye);
    }

    // Role headgear
    if (isIbu) {
      // Hair + iconic hair bun (konde!)
      const hairMat = new THREE.MeshStandardMaterial({ color: 0x2b2220, roughness: 0.8 });
      const hair = new THREE.Mesh(new THREE.SphereGeometry(0.4, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.58), hairMat);
      hair.position.y = 1.54;
      const bun = new THREE.Mesh(new THREE.SphereGeometry(0.18, 10, 10), hairMat);
      bun.position.set(-0.34, 1.72, 0);
      bodyGroup.add(hair, bun);
    } else if (!isGhost) {
      // Security cap!
      const capMat = new THREE.MeshStandardMaterial({ color: isMuseum ? 0x5c182a : 0x162447, roughness: 0.5 });
      const capTop = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.38, 0.18, 12), capMat);
      capTop.position.y = 1.82;
      const brim = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.06, 0.44), capMat);
      brim.position.set(0.28, 1.74, 0);
      bodyGroup.add(capTop, brim);
    }

    // Feet
    const footMat = new THREE.MeshStandardMaterial({ color: 0x1b1d26 });
    const leftFoot = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.22, 0.2), footMat);
    leftFoot.position.set(0, 0.12, -0.18);
    const rightFoot = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.22, 0.2), footMat);
    rightFoot.position.set(0, 0.12, 0.18);
    if (!isGhost) bodyGroup.add(leftFoot, rightFoot);

    // Arm holding flashlight (+ rolling pin / baton!)
    const armGroup = new THREE.Group();
    armGroup.position.set(0.22, 0.96, 0.32);
    const torch = new THREE.Mesh(
      new THREE.CylinderGeometry(0.08, 0.11, 0.46, 8),
      new THREE.MeshStandardMaterial({ color: 0xffd23f, metalness: 0.4, roughness: 0.3 }),
    );
    torch.rotation.z = Math.PI / 2;
    torch.position.x = 0.24;
    const bulb = new THREE.Mesh(
      new THREE.SphereGeometry(0.09, 8, 8),
      new THREE.MeshBasicMaterial({ color: 0xfff8c2 }),
    );
    bulb.position.x = 0.48;
    armGroup.add(torch, bulb);
    bodyGroup.add(armGroup);

    // Dynamic wall-clipped flashlight vision fan on the floor
    const coneGeo = createVisionFanGeometry();
    const coneMat = new THREE.MeshBasicMaterial({
      color: isGhost ? 0x56f5d5 : 0xffe66d,
      transparent: true,
      opacity: 0.34,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const coneMesh = new THREE.Mesh(coneGeo, coneMat);

    // Real PointLight moving ahead of guard flashlight
    const spotLight = new THREE.PointLight(isGhost ? 0x56f5d5 : 0xffe680, 1.6, 8.5);
    spotLight.position.set(2.2, 1.5, 0);
    root.add(spotLight);

    return { root, bodyGroup, leftFoot, rightFoot, armGroup, coneMesh, coneGeo, coneMat, spotLight };
  }

  private buildThiefRig(p: MalingPlayerState): ThiefRig {
    const root = new THREE.Group();
    const bodyGroup = new THREE.Group();
    root.add(bodyGroup);

    const hoodieColor = new THREE.Color(p.color || '#FF6B4A');
    const hoodieMat = new THREE.MeshStandardMaterial({ color: hoodieColor, roughness: 0.55 });
    const darkMat = new THREE.MeshStandardMaterial({ color: 0x1b1f2e, roughness: 0.7 });

    // Chubby thief hoodie body
    const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.38, 0.68, 12), hoodieMat);
    torso.position.y = 0.56;
    torso.castShadow = true;
    bodyGroup.add(torso);

    // Cute rounded head with 2D expressive face decal (bandit mask!)
    const faceCanvas = document.createElement('canvas');
    faceCanvas.width = 128;
    faceCanvas.height = 128;
    const faceCtx = faceCanvas.getContext('2d')!;
    drawThiefFace(faceCtx, 'sneaky');
    const faceTex = new THREE.CanvasTexture(faceCanvas);
    faceTex.colorSpace = THREE.SRGBColorSpace;

    const head = new THREE.Mesh(
      new THREE.SphereGeometry(0.35, 14, 12),
      new THREE.MeshStandardMaterial({ color: 0xffe0bd, roughness: 0.6 }),
    );
    head.position.y = 1.12;
    head.castShadow = true;
    bodyGroup.add(head);

    const facePlane = new THREE.Mesh(
      new THREE.CircleGeometry(0.3, 18),
      new THREE.MeshBasicMaterial({ map: faceTex }),
    );
    facePlane.position.set(0.31, 1.12, 0);
    facePlane.rotation.y = Math.PI / 2;
    bodyGroup.add(facePlane);

    // Knit beanie hat (in player's color + dark rim!)
    const beanie = new THREE.Mesh(
      new THREE.SphereGeometry(0.37, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.52),
      darkMat,
    );
    beanie.position.y = 1.18;
    const pom = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 8), hoodieMat);
    pom.position.set(-0.08, 1.56, 0);
    bodyGroup.add(beanie, pom);

    // Feet & Arms
    const leftFoot = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.18, 0.18), darkMat);
    leftFoot.position.set(0, 0.1, -0.16);
    const rightFoot = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.18, 0.18), darkMat);
    rightFoot.position.set(0, 0.1, 0.16);
    const leftArm = new THREE.Mesh(new THREE.SphereGeometry(0.13, 8, 8), hoodieMat);
    leftArm.position.set(0.1, 0.64, -0.38);
    const rightArm = new THREE.Mesh(new THREE.SphereGeometry(0.13, 8, 8), hoodieMat);
    rightArm.position.set(0.1, 0.64, 0.38);
    bodyGroup.add(leftFoot, rightFoot, leftArm, rightArm);

    // Loot sack group on the thief's back (-X)
    const bagGroup = new THREE.Group();
    bagGroup.position.set(-0.42, 0.62, 0);
    bodyGroup.add(bagGroup);

    // Player color ground ring
    const floorRing = new THREE.Mesh(
      new THREE.RingGeometry(0.42, 0.54, 22),
      new THREE.MeshBasicMaterial({ color: hoodieColor, side: THREE.DoubleSide, transparent: true, opacity: 0.85 }),
    );
    floorRing.rotation.x = -Math.PI / 2;
    floorRing.position.y = 0.04;
    root.add(floorRing);

    // Invulnerability / Boost halo ring
    const shieldRing = new THREE.Mesh(
      new THREE.RingGeometry(0.58, 0.72, 22),
      new THREE.MeshBasicMaterial({ color: 0xffd23f, side: THREE.DoubleSide, transparent: true, opacity: 0.85 }),
    );
    shieldRing.rotation.x = -Math.PI / 2;
    shieldRing.position.y = 0.06;
    shieldRing.visible = false;
    root.add(shieldRing);

    // Decoy Can 3D parabolic aim arc (8 golden dots + landing ring)
    const dotGeo = new THREE.SphereGeometry(0.1, 8, 8);
    const dotMat = new THREE.MeshBasicMaterial({ color: 0xffd23f });
    const aimDots: THREE.Mesh[] = [];
    for (let i = 0; i < 8; i += 1) {
      const dot = new THREE.Mesh(dotGeo, dotMat);
      dot.visible = false;
      aimDots.push(dot);
    }
    const aimRing = new THREE.Mesh(
      new THREE.RingGeometry(0.45, 0.62, 20),
      new THREE.MeshBasicMaterial({ color: 0xffb703, side: THREE.DoubleSide, transparent: true, opacity: 0.9 }),
    );
    aimRing.rotation.x = -Math.PI / 2;
    aimRing.position.y = 0.08;
    aimRing.visible = false;

    return {
      root,
      bodyGroup,
      leftFoot,
      rightFoot,
      leftArm,
      rightArm,
      faceCanvas,
      faceTex,
      lastMood: 'sneaky',
      bagGroup,
      lastBagSig: '',
      shieldRing,
      aimDots,
      aimRing,
    };
  }

  // -------------------------------------------------------------------------
  // Event Particle Bursts
  // -------------------------------------------------------------------------

  spawnEventEffects(events: MalingSimEvent[]): void {
    if (!this.worldGroup) return;
    for (const ev of events) {
      if (ev.type === 'bank') {
        this.spawnBurst(ev.x, 0.9, ev.z, 0xffd23f, ev.combo ? 18 : 11);
      } else if (ev.type === 'pickup') {
        this.spawnBurst(ev.x, 0.7, ev.z, ev.isJackpot ? 0xffd23f : 0x4de3a1, ev.isJackpot ? 14 : 7);
      } else if (ev.type === 'shove') {
        this.spawnBurst(ev.x, 0.8, ev.z, 0xff5a36, 10);
      } else if (ev.type === 'bust') {
        this.spawnBurst(ev.x, 1.0, ev.z, 0xff2a55, 16);
      } else if (ev.type === 'can_land') {
        this.spawnBurst(ev.x, 0.35, ev.z, 0xffb703, 9);
      }
    }
  }

  private spawnBurst(x: number, y: number, z: number, color: number, count: number): void {
    if (!this.worldGroup) return;
    const geo = new THREE.BoxGeometry(0.16, 0.16, 0.16);
    const mat = new THREE.MeshBasicMaterial({ color });
    for (let i = 0; i < count; i += 1) {
      const m = new THREE.Mesh(geo, mat);
      m.position.set(x, y, z);
      const ang = (i / count) * Math.PI * 2 + Math.random() * 0.5;
      const spd = 2.0 + Math.random() * 3.4;
      this.worldGroup.add(m);
      this.particles.push({
        mesh: m,
        vx: Math.cos(ang) * spd,
        vy: 3.2 + Math.random() * 3.2,
        vz: Math.sin(ang) * spd,
        life: 0,
        maxLife: 0.45 + Math.random() * 0.25,
      });
    }
  }

  // -------------------------------------------------------------------------
  // Per-Frame Render & Overlay Projection
  // -------------------------------------------------------------------------

  render(state: MalingState, dt = 1 / 60): void {
    if (this.scene && this.activeMapId !== state.map.id) {
      this.buildMapScene(state);
    }

    this.updateHud(state);

    if (!this.renderer || !this.scene || !this.camera || !this.worldGroup) return;

    const now = state.elapsedSec;

    // Camera subtle screen shake
    const scale = state.map.width > 24 ? 1.07 : 1.0;
    const shake = state.shakeIntensity;
    const sx = shake > 0.01 ? (Math.sin(now * 57) * 0.45 * shake) : 0;
    const sz = shake > 0.01 ? (Math.cos(now * 63) * 0.35 * shake) : 0;
    this.camera.position.set(sx, 19.6 * scale, 18.2 * scale + sz);
    this.camera.lookAt(0, 0, 0.55);

    // Sultan Rush siren light pulse
    if (this.sirenLight) {
      if (state.sultanRushActive) {
        this.sirenLight.intensity = 1.6 + Math.sin(now * 10) * 1.1;
        this.sirenLight.color.setHex(Math.sin(now * 10) > 0 ? 0xff2a55 : 0xffd23f);
      } else {
        this.sirenLight.intensity = 0;
      }
    }

    // 1. Sync Thieves
    const occupiedSpotIds = new Set<string>();
    for (const p of state.players) {
      if (p.hiddenInSpotId) occupiedSpotIds.add(p.hiddenInSpotId);
      const rig = this.thiefRigs.get(p.id);
      if (!rig) continue;

      rig.root.visible = p.bustTimer <= 0 && !p.hiddenInSpotId;
      rig.root.position.set(p.x, 0, p.z);
      rig.bodyGroup.rotation.y = -p.facing;

      // Sneak crouch, dodge roll tumble, or walking bounce
      if (p.rollTimer > 0) {
        const rollProg = 1 - p.rollTimer / state.config.rollDurationSec;
        rig.bodyGroup.rotation.z = -rollProg * Math.PI * 2;
        rig.bodyGroup.position.y = Math.sin(rollProg * Math.PI) * 0.42;
      } else {
        rig.bodyGroup.rotation.z = p.stunTimer > 0 ? Math.sin(now * 28) * 0.35 : 0;
        rig.bodyGroup.position.y = p.isSneaking ? -0.14 : Math.abs(Math.sin(p.walkPhase)) * 0.1;
      }
      rig.bodyGroup.scale.y = p.isSneaking ? 0.82 : 1;

      const stride = Math.sin(p.walkPhase) * 0.18;
      rig.leftFoot.position.x = stride;
      rig.rightFoot.position.x = -stride;
      rig.leftArm.position.x = 0.1 - stride;
      rig.rightArm.position.x = 0.1 + stride;

      // Update dynamic face expression when mood changes
      if (rig.lastMood !== p.mood) {
        rig.lastMood = p.mood;
        const ctx = rig.faceCanvas.getContext('2d');
        if (ctx) {
          drawThiefFace(ctx, p.mood);
          rig.faceTex.needsUpdate = true;
        }
      }

      // Sync visible 3D carried loot stacked on the thief's back!
      const bagSig = p.carriedLoot.join(',');
      if (rig.lastBagSig !== bagSig) {
        rig.lastBagSig = bagSig;
        while (rig.bagGroup.children.length > 0) {
          const child = rig.bagGroup.children[0];
          if (child) rig.bagGroup.remove(child);
        }
        p.carriedLoot.forEach((kind, idx) => {
          const mini = createLootMiniMesh(kind, 0.72);
          mini.position.set(-0.08 * idx, idx * 0.42, 0);
          rig.bagGroup.add(mini);
        });
      }

      // Invuln or Speed boost halo
      rig.shieldRing.visible = p.invulnTimer > 0 || p.speedBoostTimer > 0;
      if (rig.shieldRing.visible) {
        const mat = rig.shieldRing.material as THREE.MeshBasicMaterial;
        mat.color.setHex(p.speedBoostTimer > 0 ? 0x4de3a1 : 0xffd23f);
        rig.shieldRing.rotation.z = now * 4;
      }

      // Parabolic aiming arc when holding B to aim Decoy Can!
      const showAim = p.isAimingCan && p.bustTimer <= 0 && !p.hiddenInSpotId;
      if (showAim) {
        const landing = computeCanLandingPoint(state, p);
        rig.aimDots.forEach((dot, idx) => {
          const t = (idx + 1) / (rig.aimDots.length + 1);
          dot.visible = true;
          dot.position.set(
            p.x + (landing.x - p.x) * t,
            0.35 + 4 * 2.1 * t * (1 - t),
            p.z + (landing.z - p.z) * t,
          );
        });
        rig.aimRing.visible = true;
        rig.aimRing.position.set(landing.x, 0.08, landing.z);
        rig.aimRing.scale.setScalar(1 + Math.sin(now * 10) * 0.12);
      } else {
        for (const dot of rig.aimDots) dot.visible = false;
        rig.aimRing.visible = false;
      }
    }

    // 2. Sync Hiding Spots (wiggling box + peeking eyes when occupied!)
    for (const [id, rig] of this.hideSpotRigs) {
      const occ = occupiedSpotIds.has(id);
      rig.peekingEyes.visible = occ;
      rig.group.rotation.z = occ ? Math.sin(now * 14) * 0.08 : 0;
    }

    // 3. Sync Guards & Real-Time Wall-Clipped Flashlight Cones!
    for (const g of state.guards) {
      const rig = this.guardRigs.get(g.def.id);
      if (!rig) continue;

      rig.root.position.set(g.x, g.def.ghostly ? 0.25 + Math.sin(now * 4) * 0.18 : 0, g.z);
      rig.bodyGroup.rotation.y = -g.facing;
      const stride = Math.sin(g.walkPhase) * 0.2;
      rig.leftFoot.position.x = stride;
      rig.rightFoot.position.x = -stride;
      rig.armGroup.rotation.z = Math.sin(g.walkPhase) * 0.12;

      const lightColor =
        g.aiState === 'chase'
          ? 0xff2a55
          : g.aiState === 'suspicious'
            ? 0xff9f1c
            : g.def.ghostly
              ? 0x56f5d5
              : 0xffe66d;
      rig.coneMat.color.setHex(lightColor);
      rig.coneMat.opacity = g.aiState === 'chase' ? 0.52 : 0.38;
      rig.spotLight.color.setHex(lightColor);
      rig.spotLight.position.set(Math.cos(g.facing) * 2.5, 1.5, Math.sin(g.facing) * 2.5);

      updateVisionFanGeometry(
        rig.coneGeo,
        g.x,
        g.z,
        g.facing,
        g.def.visionRange,
        g.def.visionHalfAngleRad,
        g.def.ghostly ? [] : state.map.walls,
        0.09,
      );
    }

    // 4. Sync CCTV Cameras
    for (const cam of state.cctvs) {
      const rig = this.cctvRigs.get(cam.def.id);
      if (!rig) continue;
      const disabled = state.securityDisabledTimer > 0;
      rig.headGroup.rotation.y = -cam.angle;
      rig.coneMesh.visible = !disabled;
      rig.ledMat.color.setHex(disabled ? 0x444455 : cam.alertTimer > 0 ? 0xff0022 : 0xff4466);
      if (!disabled) {
        rig.coneMat.color.setHex(cam.alertTimer > 0 ? 0xff2a55 : 0x00f5d4);
        rig.coneMat.opacity = cam.alertTimer > 0 ? 0.42 : 0.22;
        updateVisionFanGeometry(
          rig.coneGeo,
          cam.def.x,
          cam.def.z,
          cam.angle,
          cam.def.range,
          cam.def.halfAngleRad,
          state.map.walls,
          0.07,
        );
      }
    }

    // 5. Sync Laser Gates
    for (const las of state.lasers) {
      const rig = this.laserRigs.get(las.def.id);
      if (!rig) continue;
      const visible = las.active || (las.warning && Math.floor(now * 16) % 2 === 0);
      for (const b of rig.beams) b.visible = visible;
      rig.beamMat.color.setHex(las.active ? 0xff2a55 : 0xffd23f);
      rig.beamMat.opacity = las.active ? 0.88 : 0.5;
    }

    // 6. Sync Switches
    for (const sw of state.switches) {
      const rig = this.switchRigs.get(sw.def.id);
      if (!rig) continue;
      const ready = sw.cooldown <= 0;
      rig.orbMat.color.setHex(ready ? 0x4de3a1 : 0xff5a36);
      rig.orbMat.emissive.setHex(ready ? 0x4de3a1 : 0x7a1c1c);
      rig.lever.rotation.z = ready ? -0.5 : 0.5;
    }

    // 7. Sync Loot Items
    const liveLootIds = new Set<string>();
    for (const item of state.lootItems) {
      liveLootIds.add(item.id);
      let mesh = this.lootMeshes.get(item.id);
      if (!mesh) {
        mesh = new THREE.Group();
        const def = LOOT_CATALOG[item.kind];
        const model = createLootMiniMesh(item.kind, item.isSultanSpecial ? 1.35 : 1.05);
        mesh.add(model);

        // Glowing loot halo ring on ground
        const ring = new THREE.Mesh(
          new THREE.RingGeometry(0.42, 0.56, 18),
          new THREE.MeshBasicMaterial({
            color: def.isJackpot || item.isSultanSpecial ? 0xffd23f : 0x4de3a1,
            side: THREE.DoubleSide,
            transparent: true,
            opacity: 0.72,
          }),
        );
        ring.rotation.x = -Math.PI / 2;
        ring.position.y = -0.3;
        mesh.add(ring);

        // Tall golden beacon pillar for Jackpot / Sultan Vault!
        if (def.isJackpot || item.isSultanSpecial) {
          const pillar = new THREE.Mesh(
            new THREE.CylinderGeometry(0.24, 0.45, 3.6, 12, 1, true),
            new THREE.MeshBasicMaterial({
              color: 0xffd23f,
              transparent: true,
              opacity: item.isSultanSpecial ? 0.28 : 0.16,
              side: THREE.DoubleSide,
              depthWrite: false,
            }),
          );
          pillar.position.y = 1.5;
          mesh.add(pillar);
        }

        this.worldGroup.add(mesh);
        this.lootMeshes.set(item.id, mesh);
      }
      const bob = item.flightTimer > 0 ? 0 : Math.sin(item.bobPhase) * 0.12;
      mesh.position.set(item.x, item.y + bob, item.z);
      const firstChild = mesh.children[0];
      if (firstChild) firstChild.rotation.y = item.bobPhase * 0.65;
    }
    for (const [id, mesh] of this.lootMeshes) {
      if (!liveLootIds.has(id)) {
        this.worldGroup.remove(mesh);
        this.lootMeshes.delete(id);
      }
    }

    // 8. Sync Decoy Cans in flight
    const liveCanIds = new Set<string>();
    for (const can of state.decoyCans) {
      liveCanIds.add(can.id);
      let mesh = this.canMeshes.get(can.id);
      if (!mesh) {
        mesh = new THREE.Mesh(
          new THREE.CylinderGeometry(0.14, 0.14, 0.3, 10),
          new THREE.MeshStandardMaterial({ color: 0xffb703, metalness: 0.7, roughness: 0.25 }),
        );
        mesh.castShadow = true;
        this.worldGroup.add(mesh);
        this.canMeshes.set(can.id, mesh);
      }
      mesh.position.set(can.x, can.y, can.z);
      mesh.rotation.x += dt * 16;
      mesh.rotation.z += dt * 11;
    }
    for (const [id, mesh] of this.canMeshes) {
      if (!liveCanIds.has(id)) {
        this.worldGroup.remove(mesh);
        this.canMeshes.delete(id);
      }
    }

    // 9. Sync Expanding Sound Wave Rings
    const liveRingIds = new Set<string>();
    for (const sr of state.soundRings) {
      liveRingIds.add(sr.id);
      let mesh = this.soundRingMeshes.get(sr.id);
      if (!mesh) {
        const col =
          sr.kind === 'alarm'
            ? 0xff2a55
            : sr.kind === 'bank'
              ? 0x4de3a1
              : sr.kind === 'can'
                ? 0xffd23f
                : 0xff9f1c;
        mesh = new THREE.Mesh(
          new THREE.RingGeometry(0.86, 1.0, 28),
          new THREE.MeshBasicMaterial({
            color: col,
            side: THREE.DoubleSide,
            transparent: true,
            opacity: 0.85,
            depthWrite: false,
          }),
        );
        mesh.rotation.x = -Math.PI / 2;
        mesh.position.set(sr.x, 0.11, sr.z);
        this.worldGroup.add(mesh);
        this.soundRingMeshes.set(sr.id, mesh);
      }
      mesh.scale.setScalar(sr.radius);
      const mat = mesh.material as THREE.MeshBasicMaterial;
      mat.opacity = Math.max(0, 0.85 * (1 - sr.age / sr.maxAge));
    }
    for (const [id, mesh] of this.soundRingMeshes) {
      if (!liveRingIds.has(id)) {
        this.worldGroup.remove(mesh);
        this.soundRingMeshes.delete(id);
      }
    }

    // 10. Step Burst Particles
    const aliveParticles: BurstParticle[] = [];
    for (const pt of this.particles) {
      pt.life += dt;
      if (pt.life >= pt.maxLife) {
        this.worldGroup.remove(pt.mesh);
      } else {
        pt.vy -= 12 * dt;
        pt.mesh.position.x += pt.vx * dt;
        pt.mesh.position.y = Math.max(0.08, pt.mesh.position.y + pt.vy * dt);
        pt.mesh.position.z += pt.vz * dt;
        pt.mesh.rotation.x += dt * 9;
        pt.mesh.rotation.y += dt * 7;
        const s = 1 - pt.life / pt.maxLife;
        pt.mesh.scale.setScalar(Math.max(0.05, s));
        aliveParticles.push(pt);
      }
    }
    this.particles = aliveParticles;

    this.renderer.render(this.scene, this.camera);
    this.updateProjectedLabels(state);
  }

  // -------------------------------------------------------------------------
  // HUD & Screen-Projected Labels
  // -------------------------------------------------------------------------

  private updateHud(state: MalingState): void {
    if (this.hudMapEl) {
      this.hudMapEl.textContent = `${state.map.badge} · ${MALING_MODES[state.mode].badge}`;
    }

    if (this.hudTimerEl) {
      this.hudTimerEl.textContent = `⏱ ${formatTimer(state.timeLeftSec)}`;
      if (state.sultanRushActive) {
        this.hudTimerEl.style.background = '#FF3B30';
        this.hudTimerEl.style.color = '#FFFFFF';
      } else {
        this.hudTimerEl.style.background = '#FFF8E7';
        this.hudTimerEl.style.color = '#111111';
      }
    }

    if (this.hudSecurityEl) {
      if (state.securityDisabledTimer > 0) {
        this.hudSecurityEl.style.display = 'block';
        this.hudSecurityEl.textContent = `⚡ CCTV & LASER MATI (${Math.ceil(state.securityDisabledTimer)}d)`;
      } else if (state.sultanRushActive) {
        this.hudSecurityEl.style.display = 'block';
        this.hudSecurityEl.style.background = '#FF3B30';
        this.hudSecurityEl.style.color = '#FFF';
        this.hudSecurityEl.textContent = '🚨 RONDE SULTAN 2× POIN!';
      } else {
        this.hudSecurityEl.style.display = 'none';
        this.hudSecurityEl.style.background = '#4DE3A1';
        this.hudSecurityEl.style.color = '#111';
      }
    }

    if (this.hudScoresEl) {
      if (state.mode === 'komplotan') {
        const [t1, t2, t3] = state.map.coopStarThresholds;
        const stars = state.teamScore >= t3 ? '★★★' : state.teamScore >= t2 ? '★★☆' : state.teamScore >= t1 ? '★☆☆' : '☆☆☆';
        this.hudScoresEl.innerHTML = `
          <div style="background:#FFF8E7;color:#111;border:3px solid #111;border-radius:14px;padding:5px 12px;box-shadow:3px 3px 0 #111;font-weight:900;font-size:14px;">
            🤝 TIM: <span style="font-family:'Lilita One',cursive;font-size:19px;">${state.teamScore}</span>
            <span style="color:#E69F00;margin-left:4px;">${stars}</span>
          </div>
        `;
      } else {
        const sorted = [...state.players].sort((a, b) => b.score - a.score);
        this.hudScoresEl.innerHTML = sorted
          .map((p) => {
            const bagIcons = p.carriedLoot.map((k) => LOOT_CATALOG[k].emoji).join('');
            const bustedTag = p.bustTimer > 0 ? ` ⛓️${Math.ceil(p.bustTimer)}d` : '';
            return `
              <div style="display:flex;align-items:center;gap:6px;background:#FFF8E7;color:#111;border:2.5px solid #111;border-radius:12px;padding:4px 10px;box-shadow:2.5px 2.5px 0 #111;font-size:13px;font-weight:900;">
                <span style="width:11px;height:11px;border-radius:999px;border:2px solid #111;background:${p.color};display:inline-block;"></span>
                <span style="max-width:74px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${p.name}</span>
                <span style="font-family:'Lilita One',cursive;font-size:16px;color:#E54D2E;">${p.score}</span>
                ${bagIcons ? `<span style="font-size:13px;">${bagIcons}</span>` : ''}
                ${bustedTag ? `<span style="color:#E54D2E;font-size:11px;">${bustedTag}</span>` : ''}
              </div>
            `;
          })
          .join('');
      }
    }

    if (this.hudBannerEl) {
      if (state.bannerText && state.bannerTimer > 0) {
        this.hudBannerEl.style.display = 'block';
        this.hudBannerEl.textContent = state.bannerText;
        const bgMap = {
          gold: '#FFD23F',
          red: '#FF3B30',
          mint: '#4DE3A1',
          purple: '#9B5DE5',
        };
        const fgMap = {
          gold: '#111',
          red: '#FFF',
          mint: '#111',
          purple: '#FFF',
        };
        this.hudBannerEl.style.background = bgMap[state.bannerTone];
        this.hudBannerEl.style.color = fgMap[state.bannerTone];
      } else {
        this.hudBannerEl.style.display = 'none';
      }
    }

    if (this.hudCountdownEl) {
      if (state.phase === 'countdown') {
        this.hudCountdownEl.style.display = 'flex';
        const num = this.hudCountdownEl.querySelector('[data-mk-cd-num]');
        if (num) num.textContent = String(Math.max(1, Math.ceil(state.countdownTimer)));
      } else {
        this.hudCountdownEl.style.display = 'none';
      }
    }
  }

  private setLabel(
    key: string,
    worldX: number,
    worldY: number,
    worldZ: number,
    html: string,
    visible: boolean,
  ): void {
    if (!this.overlayRoot || !this.camera || !this.canvasHost) return;
    let el = this.labelPool.get(key);
    if (!el) {
      el = document.createElement('div');
      el.style.cssText =
        'position:absolute;transform:translate(-50%,-100%);pointer-events:none;white-space:nowrap;text-align:center;';
      this.overlayRoot.appendChild(el);
      this.labelPool.set(key, el);
    }
    if (!visible) {
      el.style.display = 'none';
      return;
    }
    this.projVec.set(worldX, worldY, worldZ).project(this.camera);
    if (this.projVec.z > 1) {
      el.style.display = 'none';
      return;
    }
    const w = this.canvasHost.clientWidth || 960;
    const h = this.canvasHost.clientHeight || 540;
    const sx = (this.projVec.x * 0.5 + 0.5) * w;
    const sy = (-this.projVec.y * 0.5 + 0.5) * h;
    el.style.display = 'block';
    el.style.left = `${sx.toFixed(1)}px`;
    el.style.top = `${sy.toFixed(1)}px`;
    if (el.innerHTML !== html) {
      el.innerHTML = html;
    }
  }

  private updateProjectedLabels(state: MalingState): void {
    // Getaway zone label
    const gz = state.map.getawayZone;
    this.setLabel(
      'zone-getaway',
      gz.x,
      0.5,
      gz.z + 0.5,
      `<span style="background:#4DE3A1;color:#111;border:2px solid #111;border-radius:999px;padding:2px 9px;font-weight:900;font-size:11px;box-shadow:2px 2px 0 #111;">🚚 ZONA KABUR · SETOR DI SINI</span>`,
      true,
    );

    // Players
    for (const p of state.players) {
      const slots = getBagSlotsUsed(p);
      const bagStr = slots > 0 ? ` 🎒${slots}/3` : '';
      const speechHtml = p.speechText
        ? `<div style="background:#FFF;color:#111;border:2px solid #111;border-radius:10px;padding:2px 7px;font-size:11px;font-weight:900;margin-bottom:3px;box-shadow:2px 2px 0 #111;">${p.speechText}</div>`
        : '';
      const nameHtml = `
        ${speechHtml}
        <span style="background:${p.color};color:#111;border:2px solid #111;border-radius:999px;padding:1px 7px;font-size:11px;font-weight:900;box-shadow:1.5px 1.5px 0 #111;">
          ${p.hiddenInSpotId ? '📦 ' : ''}${p.name}${bagStr}
        </span>
      `;
      this.setLabel(`pl-${p.id}`, p.x, p.hiddenInSpotId ? 1.5 : 1.95, p.z, nameHtml, p.bustTimer <= 0);
    }

    // Guards
    for (const g of state.guards) {
      const badge =
        g.aiState === 'chase'
          ? '<span style="background:#FF2A55;color:#FFF;border:2px solid #111;border-radius:999px;padding:1px 7px;font-size:13px;font-weight:900;">❗ KEJAR!</span>'
          : g.aiState === 'suspicious'
            ? '<span style="background:#FFD23F;color:#111;border:2px solid #111;border-radius:999px;padding:1px 7px;font-size:13px;font-weight:900;">❓ CURIGA</span>'
            : '';
      const speech = g.speechText
        ? `<div style="background:#111;color:#FFD23F;border:2px solid #FFD23F;border-radius:10px;padding:2px 7px;font-size:11px;font-weight:900;margin-bottom:2px;">${g.speechText}</div>`
        : '';
      const html = `${speech}${badge || `<span style="background:rgba(17,17,28,0.75);color:#FFF;border:1.5px solid rgba(255,255,255,0.35);border-radius:999px;padding:1px 6px;font-size:10px;font-weight:800;">🔦 ${g.def.name}</span>`}`;
      this.setLabel(`gd-${g.def.id}`, g.x, 2.25, g.z, html, true);
    }

    // Switches
    for (const sw of state.switches) {
      const ready = sw.cooldown <= 0;
      const html = `<span style="background:${ready ? '#4DE3A1' : '#333'};color:${ready ? '#111' : '#CCC'};border:2px solid #111;border-radius:8px;padding:1px 6px;font-size:10px;font-weight:900;">⚡ ${ready ? sw.def.label : `${Math.ceil(sw.cooldown)}d`}</span>`;
      this.setLabel(`sw-${sw.def.id}`, sw.def.x, 1.75, sw.def.z, html, true);
    }
  }
}
