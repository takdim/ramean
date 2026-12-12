import * as THREE from 'three';
import { escapeHtml } from '../_shared/canvas';
import { DORONG_MODES } from './config';
import type { DorongArenaDef } from './levels';
import type {
  ArenaState,
  BlobMood,
  DorongSimEvent,
  Shockwave3D,
} from './physics';

export interface ReplayBlobSnapshot {
  id: string;
  name: string;
  color: string;
  x: number;
  y: number;
  z: number;
  fx: number;
  fz: number;
  alive: boolean;
  grounded: boolean;
  fallProgress: number;
  pushActiveTimer: number;
  isChargingPush: boolean;
  pushChargeSec: number;
  isSlamming: boolean;
  hitFlashTimer: number;
  shieldTimer: number;
  mood: BlobMood;
  speechText: string | null;
  runCycle: number;
  knockouts: number;
  score: number;
}

export interface ReplayTileSnapshot {
  id: string;
  state: 'solid' | 'warning' | 'fallen';
  fallY: number;
  shakePhase: number;
}

export interface ReplayFrameSnapshot {
  elapsedSec: number;
  floorShakeTimer: number;
  blobs: ReplayBlobSnapshot[];
  tiles: ReplayTileSnapshot[];
  sweeperAngles: number[];
  bumperHits: number[];
  trampolineBounces: number[];
  iceSliders: Array<{ x: number; z: number; spin: number }>;
  bombs: Array<{ id: string; x: number; y: number; z: number; warningTimer: number; warningTotal: number; blastRadius: number }>;
  shockwaves: Shockwave3D[];
}

export interface RenderHudContext {
  phase: 'idle' | 'countdown' | 'playing' | 'ko-followthrough' | 'replay' | 'finished';
  countdownSeconds: number;
  bannerMessage: string;
  koFocus: { x: number; y: number; z: number };
  reduceMotion: boolean;
  replayFrame: ReplayFrameSnapshot | null;
}

interface FighterRig {
  root: THREE.Group;
  bodyGroup: THREE.Group;
  leftArm: THREE.Mesh;
  rightArm: THREE.Mesh;
  leftFoot: THREE.Mesh;
  rightFoot: THREE.Mesh;
  bandanaTail: THREE.Mesh;
  chargeRing: THREE.Mesh;
  shieldDome: THREE.Mesh;
  shadowDisc: THREE.Mesh;
  bodyMat: THREE.MeshStandardMaterial;
  baseColorHex: number;
  faceCanvas: HTMLCanvasElement;
  faceTex: THREE.CanvasTexture;
  lastMood: BlobMood | null;
  labelEl: HTMLDivElement;
  bubbleEl: HTMLDivElement;
}

interface TileRig {
  id: string;
  mesh: THREE.Mesh;
  mat: THREE.MeshStandardMaterial;
  baseColor: number;
  baseX: number;
  baseZ: number;
  ring: number;
}

interface SweeperRig {
  pivot: THREE.Group;
  height: number;
}

interface BumperRig {
  group: THREE.Group;
  crystalMat: THREE.MeshStandardMaterial;
}

interface TrampolineRig {
  group: THREE.Group;
  pad: THREE.Mesh;
  springRing: THREE.Mesh;
}

interface BombRig {
  group: THREE.Group;
  ball: THREE.Mesh;
  ring: THREE.Mesh;
}

interface ShockwaveMeshEntry {
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
}

interface Particle3D {
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
  gravity: number;
}

function createStripedBarTexture(colorA: number, colorB: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 64;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const hexA = `#${colorA.toString(16).padStart(6, '0')}`;
    const hexB = `#${colorB.toString(16).padStart(6, '0')}`;
    ctx.fillStyle = hexA;
    ctx.fillRect(0, 0, 256, 64);
    ctx.fillStyle = hexB;
    for (let x = -64; x < 320; x += 48) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x + 24, 0);
      ctx.lineTo(x + 48, 64);
      ctx.lineTo(x + 24, 64);
      ctx.closePath();
      ctx.fill();
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(6, 1);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function drawFighterFace(canvas: HTMLCanvasElement, mood: BlobMood): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  ctx.clearRect(0, 0, 128, 128);

  // Cute rosy cheeks
  ctx.fillStyle = 'rgba(255, 118, 117, 0.5)';
  ctx.beginPath();
  ctx.ellipse(24, 78, 12, 7.5, 0, 0, Math.PI * 2);
  ctx.ellipse(104, 78, 12, 7.5, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = '#18181B';
  ctx.fillStyle = '#18181B';
  ctx.lineWidth = 6.5;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  if (mood === 'panic') {
    // Wide trembling eyes + wavy worried mouth
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.arc(40, 54, 15, 0, Math.PI * 2);
    ctx.arc(88, 54, 15, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#18181B';
    ctx.beginPath();
    ctx.arc(40, 55, 5, 0, Math.PI * 2);
    ctx.arc(88, 55, 5, 0, Math.PI * 2);
    ctx.fill();

    // Sweat drop
    ctx.fillStyle = '#38BDF8';
    ctx.beginPath();
    ctx.moveTo(106, 22);
    ctx.quadraticCurveTo(116, 36, 106, 44);
    ctx.quadraticCurveTo(96, 36, 106, 22);
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(42, 94);
    ctx.quadraticCurveTo(53, 84, 64, 94);
    ctx.quadraticCurveTo(75, 104, 86, 94);
    ctx.stroke();
  } else if (mood === 'flying') {
    // Swirly / X shocked eyes + big screaming O mouth
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.arc(40, 52, 14, 0, Math.PI * 2);
    ctx.arc(88, 52, 14, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#18181B';
    ctx.beginPath();
    ctx.arc(42, 50, 4.5, 0, Math.PI * 2);
    ctx.arc(86, 50, 4.5, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#FF5964';
    ctx.beginPath();
    ctx.ellipse(64, 92, 16, 20, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  } else if (mood === 'charging') {
    // Fierce angry V brows + gritted teeth
    ctx.beginPath();
    ctx.moveTo(24, 34);
    ctx.lineTo(54, 48);
    ctx.moveTo(104, 34);
    ctx.lineTo(74, 48);
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(42, 60, 8, 0, Math.PI * 2);
    ctx.arc(86, 60, 8, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(42, 82, 44, 18);
    ctx.strokeRect(42, 82, 44, 18);
    ctx.beginPath();
    ctx.moveTo(56, 82);
    ctx.lineTo(56, 100);
    ctx.moveTo(72, 82);
    ctx.lineTo(72, 100);
    ctx.stroke();
  } else if (mood === 'grin') {
    // Cheeky confident wink/grin!
    ctx.beginPath();
    ctx.arc(42, 56, 10, Math.PI * 1.05, Math.PI * 1.95);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(86, 56, 8.5, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#FF6B6B';
    ctx.beginPath();
    ctx.arc(64, 78, 20, 0.08 * Math.PI, 0.92 * Math.PI);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (mood === 'winner') {
    // Starry happy curved eyes + huge cheerful smile
    ctx.beginPath();
    ctx.arc(40, 56, 12, Math.PI * 1.1, Math.PI * 1.9);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(88, 56, 12, Math.PI * 1.1, Math.PI * 1.9);
    ctx.stroke();

    ctx.fillStyle = '#FFD23F';
    ctx.beginPath();
    ctx.arc(64, 76, 22, 0.05 * Math.PI, 0.95 * Math.PI);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else {
    // Focused cute fighter eyes + determined smile
    ctx.beginPath();
    ctx.arc(42, 56, 8.5, 0, Math.PI * 2);
    ctx.arc(86, 56, 8.5, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.arc(45, 52, 3, 0, Math.PI * 2);
    ctx.arc(89, 52, 3, 0, Math.PI * 2);
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(30, 41);
    ctx.lineTo(52, 45);
    ctx.moveTo(98, 41);
    ctx.lineTo(76, 45);
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(64, 77, 14, 0.16 * Math.PI, 0.84 * Math.PI);
    ctx.stroke();
  }
}

export class DorongArenaRenderer {
  private container: HTMLElement | null = null;
  private stageWrap: HTMLDivElement | null = null;
  private labelsLayer: HTMLDivElement | null = null;
  private overlayEl: HTMLDivElement | null = null;
  private hudArenaEl: HTMLElement | null = null;
  private hudAliveEl: HTMLElement | null = null;
  private hudBannerEl: HTMLElement | null = null;
  private hudTimerEl: HTMLElement | null = null;
  private hudChipsEl: HTMLElement | null = null;
  private replayBadgeEl: HTMLElement | null = null;
  private windBannerEl: HTMLElement | null = null;

  private renderer: THREE.WebGLRenderer | null = null;
  private scene: THREE.Scene | null = null;
  private camera: THREE.PerspectiveCamera | null = null;
  private resizeObserver: ResizeObserver | null = null;

  private worldGroup: THREE.Group | null = null;
  private builtArenaId: string | null = null;
  private tileRigs = new Map<string, TileRig>();
  private fighterRigs = new Map<string, FighterRig>();
  private sweeperRigs: SweeperRig[] = [];
  private bumperRigs: BumperRig[] = [];
  private trampolineRigs: TrampolineRig[] = [];
  private iceSliderMeshes: THREE.Group[] = [];
  private bombRigs = new Map<string, BombRig>();
  private shockwaveMeshes = new Map<string, ShockwaveMeshEntry>();
  private particles: Particle3D[] = [];

  // Animated environment accents
  private cloudPuffs: Array<{ mesh: THREE.Object3D; baseX: number; speed: number; bobPhase: number }> = [];
  private lavaSurface: THREE.Mesh | null = null;
  private neonRings: THREE.Mesh[] = [];
  private windStreaks: THREE.Mesh[] = [];

  private camPos = new THREE.Vector3(0, 17, 16);
  private camTarget = new THREE.Vector3(0, 0, 0);
  private shakeTime = 0;
  private shakeMag = 0;
  private dramaZoomTimer = 0;
  private dramaFocus = new THREE.Vector3(0, 0, 0);
  private animTime = 0;
  private lastCountdownKey = '';
  private lastChipsKey = '';
  private lastHudKey = '';
  private webglReady = false;

  mount(container: HTMLElement): void {
    if (!container || typeof document === 'undefined') return;
    this.container = container;
    container.innerHTML = `
      <div class="flex-1 flex flex-col gap-2.5 min-h-[540px] w-full">
        <!-- Top Arena HUD -->
        <div class="bg-white border-[4px] border-ink rounded-[22px] px-4 py-2.5 shadow-brutal-lg flex flex-wrap items-center justify-between gap-2.5">
          <div class="flex items-center gap-2 flex-wrap">
            <span data-hud-arena class="brutal-pill bg-coral text-white px-3.5 py-1 font-display text-base sm:text-lg">
              💥 DORONG-DORONGAN 3D
            </span>
            <span data-hud-alive class="brutal-pill bg-yellow text-ink px-3 py-1 text-sm font-black">
              👥 0/0 Bertahan
            </span>
          </div>

          <div data-hud-banner class="font-extrabold text-sm sm:text-base text-ink text-center flex-1 min-w-[180px] truncate">
            Dorong, Super Push, &amp; Lompat 3D di panggung!
          </div>

          <span data-hud-timer class="font-display text-2xl sm:text-3xl px-4 py-1 rounded-2xl border-[3px] border-ink shadow-brutal-xs bg-cream text-ink">
            ⏱ 90d
          </span>
        </div>

        <!-- 3D Three.js Stage Container -->
        <div class="relative flex-1 min-h-[420px] rounded-[28px] border-[4px] border-ink shadow-brutal-xl overflow-hidden bg-[#1a1033]">
          <div data-stage-wrap class="absolute inset-0"></div>
          <div data-labels-layer class="absolute inset-0 pointer-events-none overflow-hidden"></div>
          <div data-wind-banner class="hidden absolute top-4 left-1/2 -translate-x-1/2 pointer-events-none z-10 brutal-pill bg-sky text-ink px-4 py-1.5 font-display text-lg shadow-brutal">
            💨 ANGIN KENCANG!
          </div>
          <div data-replay-badge class="hidden absolute top-4 left-4 pointer-events-none z-10 brutal-pill bg-yellow text-ink px-4 py-1.5 font-display text-lg shadow-brutal">
            🎬 REPLAY KO · SLOW-MO 0.35x
          </div>
          <div data-arena-overlay class="hidden absolute inset-0 z-20 flex items-center justify-center p-5 bg-ink/55 backdrop-blur-[2px]"></div>
        </div>

        <!-- Bottom Player Status Chips -->
        <div data-hud-chips class="flex flex-wrap items-center justify-center gap-2"></div>
      </div>
    `;

    this.stageWrap = container.querySelector('[data-stage-wrap]');
    this.labelsLayer = container.querySelector('[data-labels-layer]');
    this.overlayEl = container.querySelector('[data-arena-overlay]');
    this.hudArenaEl = container.querySelector('[data-hud-arena]');
    this.hudAliveEl = container.querySelector('[data-hud-alive]');
    this.hudBannerEl = container.querySelector('[data-hud-banner]');
    this.hudTimerEl = container.querySelector('[data-hud-timer]');
    this.hudChipsEl = container.querySelector('[data-hud-chips]');
    this.replayBadgeEl = container.querySelector('[data-replay-badge]');
    this.windBannerEl = container.querySelector('[data-wind-banner]');

    if (!this.stageWrap) return;

    const w = Math.max(320, this.stageWrap.clientWidth || 1280);
    const h = Math.max(240, this.stageWrap.clientHeight || 640);

    try {
      const scene = new THREE.Scene();
      this.scene = scene;

      const camera = new THREE.PerspectiveCamera(44, w / h, 0.5, 220);
      camera.position.copy(this.camPos);
      camera.lookAt(this.camTarget);
      this.camera = camera;

      const renderer = new THREE.WebGLRenderer({
        antialias: true,
        powerPreference: 'high-performance',
      });
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      renderer.setSize(w, h);
      renderer.shadowMap.enabled = true;
      renderer.shadowMap.type = THREE.PCFShadowMap;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.06;
      this.stageWrap.appendChild(renderer.domElement);
      this.renderer = renderer;
      this.webglReady = true;

      if (typeof ResizeObserver !== 'undefined') {
        this.resizeObserver = new ResizeObserver(() => {
          if (!this.stageWrap || !this.renderer || !this.camera) return;
          const nw = Math.max(320, this.stageWrap.clientWidth);
          const nh = Math.max(240, this.stageWrap.clientHeight);
          this.camera.aspect = nw / nh;
          this.camera.updateProjectionMatrix();
          this.renderer.setSize(nw, nh);
        });
        this.resizeObserver.observe(this.stageWrap);
      }
    } catch {
      this.webglReady = false;
    }
  }

  resetVisuals(): void {
    this.builtArenaId = null;
    this.shakeTime = 0;
    this.shakeMag = 0;
    this.dramaZoomTimer = 0;
    this.lastCountdownKey = '';
    this.lastChipsKey = '';
    this.lastHudKey = '';
    this.clearDynamicMeshes();
  }

  unmount(): void {
    this.resizeObserver?.disconnect();
    this.resizeObserver = null;
    this.clearDynamicMeshes();

    if (this.renderer) {
      this.renderer.dispose();
      this.renderer = null;
    }
    this.scene = null;
    this.camera = null;
    this.worldGroup = null;
    this.webglReady = false;

    if (this.container) {
      this.container.innerHTML = '';
      this.container = null;
    }
    this.stageWrap = null;
    this.labelsLayer = null;
    this.overlayEl = null;
  }

  private clearDynamicMeshes(): void {
    if (this.scene) {
      for (const p of this.particles) {
        this.scene.remove(p.mesh);
        p.mat.dispose();
      }
      for (const entry of this.shockwaveMeshes.values()) {
        this.scene.remove(entry.mesh);
        entry.mat.dispose();
      }
      for (const b of this.bombRigs.values()) {
        this.scene.remove(b.group);
      }
      for (const f of this.fighterRigs.values()) {
        this.scene.remove(f.root);
        this.scene.remove(f.shadowDisc);
        f.faceTex.dispose();
      }
    }
    if (this.labelsLayer) {
      this.labelsLayer.innerHTML = '';
    }
    this.particles = [];
    this.shockwaveMeshes.clear();
    this.bombRigs.clear();
    this.fighterRigs.clear();
    this.tileRigs.clear();
    this.sweeperRigs = [];
    this.bumperRigs = [];
    this.trampolineRigs = [];
    this.iceSliderMeshes = [];
    this.cloudPuffs = [];
    this.neonRings = [];
    this.windStreaks = [];
    this.lavaSurface = null;
  }

  triggerShake(magnitude: number, duration = 0.25, reduceMotion = false): void {
    if (reduceMotion) return;
    this.shakeMag = Math.max(this.shakeMag, magnitude);
    this.shakeTime = Math.max(this.shakeTime, duration);
  }

  triggerDramaFocus(x: number, y: number, z: number, duration = 0.65, reduceMotion = false): void {
    if (reduceMotion) return;
    this.dramaFocus.set(x, y, z);
    this.dramaZoomTimer = Math.max(this.dramaZoomTimer, duration);
  }

  spawnEventEffects(events: DorongSimEvent[], reduceMotion: boolean): void {
    if (!this.webglReady || !this.scene) return;

    for (const ev of events) {
      if (ev.type === 'push') {
        const col = ev.isSuper ? 0xffd23f : 0xffffff;
        this.spawnBurst(ev.x, ev.y + 0.5, ev.z, col, ev.isSuper ? 14 : 7, ev.isSuper ? 8.5 : 5, 0.16);
        for (const h of ev.hits) {
          this.spawnBurst(h.x, h.y, h.z, 0xffd23f, h.isSuper ? 16 : 9, 9.5, 0.18);
        }
        if (ev.hits.length > 0) {
          this.triggerShake(ev.isSuper ? 0.52 : 0.26, ev.isSuper ? 0.28 : 0.16, reduceMotion);
        }
      } else if (ev.type === 'jump') {
        this.spawnBurst(ev.x, 0.15, ev.z, 0xf8fafc, 6, 3.8, 0.13);
      } else if (ev.type === 'slam_land') {
        this.spawnBurst(ev.x, 0.25, ev.z, 0xffd23f, 20, 10.5, 0.2);
        this.triggerShake(0.68, 0.34, reduceMotion);
        this.triggerDramaFocus(ev.x, 0.4, ev.z, 0.45, reduceMotion);
      } else if (ev.type === 'trampoline') {
        this.spawnBurst(ev.x, 0.45, ev.z, 0xffd23f, 12, 7.5, 0.16);
      } else if (ev.type === 'bumper') {
        this.spawnBurst(ev.x, 0.85, ev.z, 0x90e0ef, 12, 8.0, 0.17);
        this.triggerShake(0.24, 0.16, reduceMotion);
      } else if (ev.type === 'sweeper_hit') {
        this.spawnBurst(ev.x, ev.y, ev.z, 0xff6b4a, 14, 9.0, 0.18);
        this.triggerShake(0.38, 0.22, reduceMotion);
      } else if (ev.type === 'bomb_explode') {
        this.spawnBurst(ev.x, 0.5, ev.z, 0xff5400, 24, 11.5, 0.24);
        this.spawnBurst(ev.x, 0.7, ev.z, 0xffd23f, 14, 8.5, 0.18);
        this.triggerShake(0.75, 0.38, reduceMotion);
      } else if (ev.type === 'ko') {
        this.spawnBurst(ev.event.x, -1.5, ev.event.z, 0xff6b4a, 20, 10, 0.22);
        this.triggerShake(0.6, 0.32, reduceMotion);
        this.triggerDramaFocus(ev.event.x, 0, ev.event.z, 0.7, reduceMotion);
      } else if (ev.type === 'floor_shake') {
        this.triggerShake(0.45, 0.6, reduceMotion);
      } else if (ev.type === 'respawn') {
        this.spawnBurst(ev.x, 2.2, ev.z, 0x52e0a8, 12, 6, 0.16);
      }
    }
  }

  private spawnBurst(
    x: number,
    y: number,
    z: number,
    color: number,
    count: number,
    speed: number,
    size: number,
  ): void {
    if (!this.scene) return;
    const geo = new THREE.SphereGeometry(size, 6, 6);
    for (let i = 0; i < count; i += 1) {
      const mat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.95 });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(x, y, z);
      const ang = (i / Math.max(1, count)) * Math.PI * 2 + Math.random() * 0.6;
      const spd = speed * (0.45 + Math.random() * 0.65);
      this.scene.add(mesh);
      this.particles.push({
        mesh,
        mat,
        vx: Math.cos(ang) * spd,
        vy: 2.2 + Math.random() * speed * 0.7,
        vz: Math.sin(ang) * spd,
        life: 0.36 + Math.random() * 0.3,
        maxLife: 0.66,
        gravity: 19,
      });
    }
  }

  private ensureWorldBuilt(state: ArenaState): void {
    if (!this.scene || this.builtArenaId === state.arena.id) return;
    this.builtArenaId = state.arena.id;

    if (this.worldGroup) {
      this.scene.remove(this.worldGroup);
    }
    this.tileRigs.clear();
    this.sweeperRigs = [];
    this.bumperRigs = [];
    this.trampolineRigs = [];
    this.iceSliderMeshes = [];
    this.cloudPuffs = [];
    this.neonRings = [];
    this.windStreaks = [];
    this.lavaSurface = null;

    const arena = state.arena;
    const pal = arena.palette;
    this.scene.background = new THREE.Color(pal.skyBg);
    this.scene.fog = new THREE.Fog(pal.fogColor, pal.fogNear, pal.fogFar);

    const world = new THREE.Group();
    this.worldGroup = world;
    this.scene.add(world);

    // Lighting
    const hemi = new THREE.HemisphereLight(pal.ambientColor, pal.underworldColor, 0.92);
    world.add(hemi);

    const sun = new THREE.DirectionalLight(pal.sunColor, 1.35);
    sun.position.set(14, 26, 16);
    sun.castShadow = true;
    sun.shadow.mapSize.width = 1024;
    sun.shadow.mapSize.height = 1024;
    sun.shadow.camera.near = 4;
    sun.shadow.camera.far = 75;
    sun.shadow.camera.left = -18;
    sun.shadow.camera.right = 18;
    sun.shadow.camera.top = 18;
    sun.shadow.camera.bottom = -18;
    sun.shadow.bias = -0.0008;
    world.add(sun);

    if (pal.theme === 'volcano' || pal.theme === 'neon') {
      const underLight = new THREE.PointLight(
        pal.theme === 'volcano' ? 0xff4500 : 0xa855f7,
        2.6,
        38,
      );
      underLight.position.set(0, -4.5, 0);
      world.add(underLight);
    }

    // Build Hexagonal 3D Arena Tiles
    const tileGeo = new THREE.CylinderGeometry(
      arena.hexRadius * 0.94,
      arena.hexRadius * 0.87,
      0.56,
      6,
    );
    const rimGeo = new THREE.CylinderGeometry(
      arena.hexRadius * 0.98,
      arena.hexRadius * 0.94,
      0.1,
      6,
    );

    for (const tile of state.tiles) {
      let baseColor = (tile.q + tile.r) % 2 === 0 ? pal.tilePrimary : pal.tileSecondary;
      if (tile.ring === 0) baseColor = pal.tileCenter;
      else if (tile.ring === arena.gridRings) baseColor = pal.tileRim;

      const mat = new THREE.MeshStandardMaterial({
        color: baseColor,
        roughness: pal.theme === 'glacier' ? 0.14 : pal.theme === 'neon' ? 0.32 : 0.48,
        metalness: pal.theme === 'glacier' ? 0.12 : pal.theme === 'neon' ? 0.28 : 0.04,
      });

      const mesh = new THREE.Mesh(tileGeo, mat);
      mesh.position.set(tile.x, -0.28, tile.z);
      mesh.receiveShadow = true;
      mesh.castShadow = true;

      // Subtle top bevel trim
      const trim = new THREE.Mesh(
        rimGeo,
        new THREE.MeshStandardMaterial({
          color: pal.theme === 'neon' ? 0x00f5d4 : 0x1a1a1a,
          roughness: 0.5,
          transparent: true,
          opacity: pal.theme === 'neon' ? 0.42 : 0.16,
        }),
      );
      trim.position.y = -0.24;
      mesh.add(trim);

      world.add(mesh);
      this.tileRigs.set(tile.id, {
        id: tile.id,
        mesh,
        mat,
        baseColor,
        baseX: tile.x,
        baseZ: tile.z,
        ring: tile.ring,
      });
    }

    // Center decorative emblem & sweeper hub
    if (state.sweepers.length > 0) {
      const hub = new THREE.Mesh(
        new THREE.CylinderGeometry(0.95, 1.15, 1.35, 16),
        new THREE.MeshStandardMaterial({ color: 0x1f2937, roughness: 0.35, metalness: 0.55 }),
      );
      hub.position.y = 0.65;
      hub.castShadow = true;
      world.add(hub);

      const beacon = new THREE.Mesh(
        new THREE.SphereGeometry(0.45, 14, 12),
        new THREE.MeshStandardMaterial({
          color: pal.theme === 'volcano' ? 0xff5400 : 0xffd23f,
          emissive: pal.theme === 'volcano' ? 0xff2a00 : 0xffaa00,
          emissiveIntensity: 0.9,
        }),
      );
      beacon.position.y = 1.45;
      world.add(beacon);

      for (const sw of state.sweepers) {
        const pivot = new THREE.Group();
        pivot.position.y = sw.height;
        const stripeTex = createStripedBarTexture(sw.color, sw.stripeColor);
        const bar = new THREE.Mesh(
          new THREE.CylinderGeometry(sw.thickness * 0.5, sw.thickness * 0.5, sw.length * 2, 12),
          new THREE.MeshStandardMaterial({
            map: stripeTex,
            roughness: 0.35,
            metalness: 0.15,
          }),
        );
        bar.rotation.z = Math.PI / 2;
        bar.castShadow = true;
        pivot.add(bar);

        // Glowing end caps
        const capMat = new THREE.MeshStandardMaterial({
          color: 0xff3b30,
          emissive: 0xaa1100,
          emissiveIntensity: 0.6,
        });
        for (const side of [-1, 1]) {
          const cap = new THREE.Mesh(new THREE.SphereGeometry(sw.thickness * 0.62, 10, 10), capMat);
          cap.position.x = side * sw.length;
          pivot.add(cap);
        }

        world.add(pivot);
        this.sweeperRigs.push({ pivot, height: sw.height });
      }
    }

    // Build Ice Bumpers (Gletser Licin)
    for (const bmp of state.bumpers) {
      const group = new THREE.Group();
      group.position.set(bmp.x, 0, bmp.z);

      const crystalMat = new THREE.MeshStandardMaterial({
        color: 0x72efdd,
        emissive: 0x0077b6,
        emissiveIntensity: 0.25,
        roughness: 0.15,
        metalness: 0.25,
      });

      const pillar = new THREE.Mesh(
        new THREE.CylinderGeometry(bmp.radius * 0.78, bmp.radius, bmp.height, 8),
        crystalMat,
      );
      pillar.position.y = bmp.height * 0.5;
      pillar.castShadow = true;
      group.add(pillar);

      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(bmp.radius * 0.96, 0.12, 8, 20),
        new THREE.MeshStandardMaterial({ color: 0xffd23f, roughness: 0.3 }),
      );
      ring.rotation.x = Math.PI / 2;
      ring.position.y = 0.65;
      group.add(ring);

      world.add(group);
      this.bumperRigs.push({ group, crystalMat });
    }

    // Build Sliding Ice Blocks
    for (const sl of state.iceSliders) {
      const g = new THREE.Group();
      const block = new THREE.Mesh(
        new THREE.OctahedronGeometry(sl.radius * 0.95, 1),
        new THREE.MeshStandardMaterial({
          color: 0xcaf0f8,
          emissive: 0x00b4d8,
          emissiveIntensity: 0.22,
          roughness: 0.12,
          metalness: 0.15,
        }),
      );
      block.scale.set(1.1, 0.68, 1.1);
      block.position.y = 0.58;
      block.castShadow = true;
      g.add(block);
      world.add(g);
      this.iceSliderMeshes.push(g);
    }

    // Build 3D Trampolines (Kawah Trampolin)
    for (const tr of state.trampolines) {
      const group = new THREE.Group();
      group.position.set(tr.x, 0, tr.z);

      const frame = new THREE.Mesh(
        new THREE.CylinderGeometry(tr.radius, tr.radius * 1.08, 0.22, 18),
        new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.5 }),
      );
      frame.position.y = 0.11;
      group.add(frame);

      const springRing = new THREE.Mesh(
        new THREE.TorusGeometry(tr.radius * 0.94, 0.13, 8, 22),
        new THREE.MeshStandardMaterial({ color: 0xffd23f, roughness: 0.3 }),
      );
      springRing.rotation.x = Math.PI / 2;
      springRing.position.y = 0.24;
      group.add(springRing);

      const pad = new THREE.Mesh(
        new THREE.CylinderGeometry(tr.radius * 0.84, tr.radius * 0.84, 0.14, 18),
        new THREE.MeshStandardMaterial({
          color: 0xff3b30,
          emissive: 0x550000,
          emissiveIntensity: 0.3,
          roughness: 0.35,
        }),
      );
      pad.position.y = 0.28;
      pad.receiveShadow = true;
      group.add(pad);

      // Upward chevron accent on pad
      const star = new THREE.Mesh(
        new THREE.CylinderGeometry(tr.radius * 0.35, tr.radius * 0.35, 0.16, 6),
        new THREE.MeshBasicMaterial({ color: 0xffd23f }),
      );
      star.position.y = 0.29;
      group.add(star);

      world.add(group);
      this.trampolineRigs.push({ group, pad, springRing });
    }

    // Build Theme Underworld Environment!
    this.buildThemeBackdrop(world, arena);

    // Wind visual streaks for Pulau Awan
    if (arena.wind.enabled) {
      const streakGeo = new THREE.BoxGeometry(2.6, 0.08, 0.12);
      const streakMat = new THREE.MeshBasicMaterial({
        color: 0xffffff,
        transparent: true,
        opacity: 0.65,
      });
      for (let i = 0; i < 14; i += 1) {
        const m = new THREE.Mesh(streakGeo, streakMat);
        m.visible = false;
        world.add(m);
        this.windStreaks.push(m);
      }
    }
  }

  private buildThemeBackdrop(world: THREE.Group, arena: DorongArenaDef): void {
    const pal = arena.palette;

    if (pal.theme === 'clouds') {
      const cloudMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9 });
      for (let i = 0; i < 24; i += 1) {
        const puffGroup = new THREE.Group();
        const radius = 1.6 + (i % 4) * 0.7;
        const main = new THREE.Mesh(new THREE.SphereGeometry(radius, 10, 8), cloudMat);
        main.scale.set(1.5, 0.65, 1.15);
        puffGroup.add(main);
        const side = new THREE.Mesh(new THREE.SphereGeometry(radius * 0.75, 8, 8), cloudMat);
        side.position.set(radius * 0.9, -0.2, 0.3);
        side.scale.set(1.3, 0.6, 1.0);
        puffGroup.add(side);

        const ang = (i / 24) * Math.PI * 2;
        const dist = 7 + (i % 5) * 6.2;
        const bx = Math.cos(ang) * dist;
        const bz = Math.sin(ang) * dist;
        const by = -6.5 - (i % 3) * 2.4;
        puffGroup.position.set(bx, by, bz);
        world.add(puffGroup);
        this.cloudPuffs.push({
          mesh: puffGroup,
          baseX: bx,
          speed: 0.4 + (i % 3) * 0.25,
          bobPhase: i * 0.7,
        });
      }
    } else if (pal.theme === 'glacier') {
      // Deep arctic ocean plane + floating icebergs
      const sea = new THREE.Mesh(
        new THREE.PlaneGeometry(140, 140),
        new THREE.MeshStandardMaterial({ color: 0x0f3b68, roughness: 0.22, metalness: 0.25 }),
      );
      sea.rotation.x = -Math.PI / 2;
      sea.position.y = -7.5;
      world.add(sea);

      const bergMat = new THREE.MeshStandardMaterial({ color: 0xcaf0f8, roughness: 0.3 });
      for (let i = 0; i < 14; i += 1) {
        const ang = (i / 14) * Math.PI * 2;
        const dist = 16 + (i % 3) * 5.5;
        const berg = new THREE.Mesh(
          new THREE.ConeGeometry(2.6 + (i % 3) * 1.1, 6 + (i % 4) * 2, 5),
          bergMat,
        );
        berg.position.set(Math.cos(ang) * dist, -5.8, Math.sin(ang) * dist);
        berg.rotation.y = i;
        world.add(berg);
      }
    } else if (pal.theme === 'neon') {
      // Glowing arcade concentric rings below stage
      const floor = new THREE.Mesh(
        new THREE.PlaneGeometry(130, 130),
        new THREE.MeshBasicMaterial({ color: 0x0d061c }),
      );
      floor.rotation.x = -Math.PI / 2;
      floor.position.y = -9;
      world.add(floor);

      const ringColors = [0xff4d9e, 0x00f5d4, 0xffd23f, 0x9b5de5];
      for (let i = 0; i < 4; i += 1) {
        const ring = new THREE.Mesh(
          new THREE.TorusGeometry(9.5 + i * 3.8, 0.18, 8, 48),
          new THREE.MeshBasicMaterial({ color: ringColors[i]! }),
        );
        ring.rotation.x = Math.PI / 2;
        ring.position.y = -5.5 - i * 0.9;
        world.add(ring);
        this.neonRings.push(ring);
      }
    } else if (pal.theme === 'volcano') {
      // Glowing molten lava lake + dark volcanic rock spires around edge
      const lava = new THREE.Mesh(
        new THREE.PlaneGeometry(140, 140),
        new THREE.MeshStandardMaterial({
          color: 0xff3d00,
          emissive: 0xff5400,
          emissiveIntensity: 0.85,
          roughness: 0.4,
        }),
      );
      lava.rotation.x = -Math.PI / 2;
      lava.position.y = -6.8;
      world.add(lava);
      this.lavaSurface = lava;

      const rockMat = new THREE.MeshStandardMaterial({ color: 0x2b1d1d, roughness: 0.9 });
      for (let i = 0; i < 16; i += 1) {
        const ang = (i / 16) * Math.PI * 2;
        const dist = 16.5 + (i % 3) * 4.2;
        const spire = new THREE.Mesh(
          new THREE.ConeGeometry(2.8 + (i % 3), 8.5 + (i % 4) * 2.5, 6),
          rockMat,
        );
        spire.position.set(Math.cos(ang) * dist, -3.8, Math.sin(ang) * dist);
        spire.rotation.y = i * 0.9;
        world.add(spire);
      }
    }
  }

  private ensureFighterRigs(state: ArenaState): void {
    if (!this.scene || !this.labelsLayer) return;

    for (const blob of state.blobs) {
      if (this.fighterRigs.has(blob.id)) continue;

      const root = new THREE.Group();
      const bodyGroup = new THREE.Group();
      root.add(bodyGroup);

      const baseColorHex = new THREE.Color(blob.color || '#FF6B4A').getHex();
      const bodyMat = new THREE.MeshStandardMaterial({
        color: baseColorHex,
        roughness: 0.38,
        metalness: 0.05,
      });
      const bellyMat = new THREE.MeshStandardMaterial({
        color: 0xfff8e7,
        roughness: 0.55,
      });
      const bandanaMat = new THREE.MeshStandardMaterial({
        color: 0x18181b,
        roughness: 0.4,
      });
      const accentBandMat = new THREE.MeshStandardMaterial({
        color: 0xffd23f,
        roughness: 0.3,
      });

      // Chubby Fall-Guys bean torso
      const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.46, 0.54, 8, 14), bodyMat);
      torso.position.y = 0.74;
      torso.castShadow = true;
      bodyGroup.add(torso);

      // Cute belly patch
      const belly = new THREE.Mesh(new THREE.SphereGeometry(0.34, 12, 10), bellyMat);
      belly.position.set(0, 0.62, 0.25);
      belly.scale.set(0.95, 1.05, 0.55);
      bodyGroup.add(belly);

      // Headband / sporty fighter helmet rim
      const headband = new THREE.Mesh(
        new THREE.TorusGeometry(0.44, 0.075, 8, 22),
        bandanaMat,
      );
      headband.rotation.x = Math.PI / 2;
      headband.position.y = 1.16;
      bodyGroup.add(headband);

      const emblem = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.14, 0.08), accentBandMat);
      emblem.position.set(0, 1.18, 0.44);
      bodyGroup.add(emblem);

      // Fluttering bandana tail in back
      const bandanaTail = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.08, 0.46), bandanaMat);
      bandanaTail.position.set(0, 1.14, -0.58);
      bodyGroup.add(bandanaTail);

      // 2D Canvas face decal (6 expressions!)
      const faceCanvas = document.createElement('canvas');
      faceCanvas.width = 128;
      faceCanvas.height = 128;
      drawFighterFace(faceCanvas, 'focused');
      const faceTex = new THREE.CanvasTexture(faceCanvas);
      faceTex.colorSpace = THREE.SRGBColorSpace;

      const facePlane = new THREE.Mesh(
        new THREE.PlaneGeometry(0.58, 0.58),
        new THREE.MeshBasicMaterial({ map: faceTex, transparent: true }),
      );
      facePlane.position.set(0, 0.96, 0.47);
      bodyGroup.add(facePlane);

      // Arms
      const armGeo = new THREE.CapsuleGeometry(0.13, 0.34, 6, 8);
      const leftArm = new THREE.Mesh(armGeo, bodyMat);
      leftArm.position.set(-0.54, 0.74, 0.06);
      leftArm.rotation.z = 0.38;
      leftArm.castShadow = true;
      bodyGroup.add(leftArm);

      const rightArm = new THREE.Mesh(armGeo, bodyMat);
      rightArm.position.set(0.54, 0.74, 0.06);
      rightArm.rotation.z = -0.38;
      rightArm.castShadow = true;
      bodyGroup.add(rightArm);

      // Feet
      const footGeo = new THREE.SphereGeometry(0.18, 8, 8);
      const footMat = new THREE.MeshStandardMaterial({ color: 0x18181b, roughness: 0.6 });
      const leftFoot = new THREE.Mesh(footGeo, footMat);
      leftFoot.scale.set(0.95, 0.65, 1.35);
      leftFoot.position.set(-0.22, 0.14, 0.05);
      bodyGroup.add(leftFoot);

      const rightFoot = new THREE.Mesh(footGeo, footMat);
      rightFoot.scale.set(0.95, 0.65, 1.35);
      rightFoot.position.set(0.22, 0.14, 0.05);
      bodyGroup.add(rightFoot);

      // Super Push golden charge ring
      const chargeRing = new THREE.Mesh(
        new THREE.TorusGeometry(0.86, 0.1, 8, 28),
        new THREE.MeshBasicMaterial({ color: 0xffd23f, transparent: true, opacity: 0.9 }),
      );
      chargeRing.rotation.x = Math.PI / 2;
      chargeRing.position.y = 0.22;
      chargeRing.visible = false;
      root.add(chargeRing);

      // Respawn invulnerability bubble shield
      const shieldDome = new THREE.Mesh(
        new THREE.SphereGeometry(0.96, 16, 12),
        new THREE.MeshBasicMaterial({
          color: 0x52e0a8,
          transparent: true,
          opacity: 0.28,
          wireframe: true,
        }),
      );
      shieldDome.position.y = 0.78;
      shieldDome.visible = false;
      root.add(shieldDome);

      // Ground drop shadow disc (helps 3D jump height readability!)
      const shadowDisc = new THREE.Mesh(
        new THREE.CircleGeometry(0.56, 18),
        new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.36 }),
      );
      shadowDisc.rotation.x = -Math.PI / 2;
      shadowDisc.position.y = 0.04;
      this.scene.add(shadowDisc);

      this.scene.add(root);

      // Screen-space name tag & speech bubble
      const labelEl = document.createElement('div');
      labelEl.className =
        'absolute -translate-x-1/2 -translate-y-full px-2 py-0.5 rounded-full border-[2px] border-ink bg-white/95 text-ink font-black text-xs shadow-brutal-xs whitespace-nowrap';
      labelEl.innerHTML = `<span class="inline-block w-2.5 h-2.5 rounded-full border border-ink mr-1 align-middle" style="background:${blob.color}"></span>${escapeHtml(blob.name)}`;
      this.labelsLayer.appendChild(labelEl);

      const bubbleEl = document.createElement('div');
      bubbleEl.className =
        'hidden absolute -translate-x-1/2 -translate-y-full px-2.5 py-0.5 rounded-xl border-[2.5px] border-ink bg-yellow text-ink font-display text-sm shadow-brutal-xs whitespace-nowrap';
      this.labelsLayer.appendChild(bubbleEl);

      this.fighterRigs.set(blob.id, {
        root,
        bodyGroup,
        leftArm,
        rightArm,
        leftFoot,
        rightFoot,
        bandanaTail,
        chargeRing,
        shieldDome,
        shadowDisc,
        bodyMat,
        baseColorHex,
        faceCanvas,
        faceTex,
        lastMood: 'focused',
        labelEl,
        bubbleEl,
      });
    }
  }

  render(state: ArenaState, dt: number, hud: RenderHudContext): void {
    this.animTime += dt;
    this.updateDomHud(state, hud);

    if (!this.webglReady || !this.renderer || !this.scene || !this.camera) return;

    this.ensureWorldBuilt(state);
    this.ensureFighterRigs(state);

    const frame = hud.replayFrame;
    const blobs = frame ? frame.blobs : state.blobs;
    const shockwaves = frame ? frame.shockwaves : state.shockwaves;
    const floorShake = frame ? frame.floorShakeTimer : state.floorShakeTimer;

    // 1. Update 3D Hex Tiles (warning shake + falling)
    const tileWarnHex = state.arena.palette.tileWarning;
    const tileSource = frame ? frame.tiles : state.tiles;
    for (const t of tileSource) {
      const rig = this.tileRigs.get(t.id);
      if (!rig) continue;

      const shakeOffset =
        t.state === 'warning'
          ? Math.sin(t.shakePhase) * 0.08
          : floorShake > 0 && t.state === 'solid'
            ? Math.sin(this.animTime * 42 + rig.baseX * 1.7) * 0.07
            : 0;

      rig.mesh.position.set(
        rig.baseX + shakeOffset,
        -0.28 + t.fallY + (floorShake > 0 && t.state === 'solid' ? Math.cos(this.animTime * 38 + rig.baseZ) * 0.06 : 0),
        rig.baseZ,
      );
      rig.mesh.visible = t.fallY > -26;

      if (t.state === 'warning') {
        const blink = 0.5 + 0.5 * Math.sin(this.animTime * 24);
        rig.mat.color.setHex(blink > 0.45 ? tileWarnHex : 0xffb703);
        rig.mat.emissive.setHex(0x881100);
        rig.mat.emissiveIntensity = 0.45 + blink * 0.45;
      } else {
        rig.mat.color.setHex(rig.baseColor);
        rig.mat.emissive.setHex(0x000000);
        rig.mat.emissiveIntensity = 0;
      }
    }

    // 2. Update Sweepers
    for (let i = 0; i < this.sweeperRigs.length; i += 1) {
      const rig = this.sweeperRigs[i]!;
      const ang = frame ? (frame.sweeperAngles[i] ?? 0) : (state.sweepers[i]?.angle ?? 0);
      rig.pivot.rotation.y = -ang;
    }

    // 3. Update Bumpers
    for (let i = 0; i < this.bumperRigs.length; i += 1) {
      const rig = this.bumperRigs[i]!;
      const hitT = frame ? (frame.bumperHits[i] ?? 0) : (state.bumpers[i]?.hitTimer ?? 0);
      const s = 1 + hitT * 0.85;
      rig.group.scale.set(s, 1 + hitT * 0.25, s);
      rig.crystalMat.emissiveIntensity = 0.25 + hitT * 3.5;
    }

    // 4. Update Trampolines
    for (let i = 0; i < this.trampolineRigs.length; i += 1) {
      const rig = this.trampolineRigs[i]!;
      const bt = frame ? (frame.trampolineBounces[i] ?? 0) : (state.trampolines[i]?.bounceTimer ?? 0);
      const bounce = bt > 0 ? Math.sin((bt / 0.35) * Math.PI * 2) * 0.22 : 0;
      rig.pad.position.y = 0.28 + Math.max(-0.08, bounce);
      const sc = 1 + Math.max(0, bounce) * 0.55;
      rig.springRing.scale.set(sc, sc, 1);
    }

    // 5. Update Ice Sliders
    const sliderList = frame ? frame.iceSliders : state.iceSliders;
    for (let i = 0; i < this.iceSliderMeshes.length; i += 1) {
      const mesh = this.iceSliderMeshes[i]!;
      const sl = sliderList[i];
      if (!sl) continue;
      mesh.position.set(sl.x, 0, sl.z);
      mesh.rotation.y = sl.spin;
    }

    // 6. Update Falling Bombs (Kawah Trampolin)
    const bombList = frame ? frame.bombs : state.bombs;
    const activeBombIds = new Set<string>();
    for (const b of bombList) {
      activeBombIds.add(b.id);
      let rig = this.bombRigs.get(b.id);
      if (!rig) {
        const group = new THREE.Group();
        const ball = new THREE.Mesh(
          new THREE.SphereGeometry(0.56, 14, 12),
          new THREE.MeshStandardMaterial({
            color: 0x18181b,
            emissive: 0xff3b30,
            emissiveIntensity: 0.5,
            roughness: 0.3,
          }),
        );
        ball.castShadow = true;
        group.add(ball);

        const ring = new THREE.Mesh(
          new THREE.RingGeometry(b.blastRadius * 0.78, b.blastRadius, 28),
          new THREE.MeshBasicMaterial({
            color: 0xff3b30,
            side: THREE.DoubleSide,
            transparent: true,
            opacity: 0.65,
          }),
        );
        ring.rotation.x = -Math.PI / 2;
        ring.position.y = 0.08;
        group.add(ring);

        this.scene.add(group);
        rig = { group, ball, ring };
        this.bombRigs.set(b.id, rig);
      }

      rig.group.position.set(b.x, 0, b.z);
      rig.ball.position.y = Math.max(0.55, b.y);
      const urgency = 1 - Math.max(0, b.warningTimer / Math.max(0.1, b.warningTotal));
      const pulse = 0.85 + Math.sin(this.animTime * 22) * 0.15;
      rig.ring.scale.setScalar(0.45 + urgency * 0.55 * pulse);
    }
    for (const [id, rig] of this.bombRigs.entries()) {
      if (!activeBombIds.has(id)) {
        this.scene.remove(rig.group);
        this.bombRigs.delete(id);
      }
    }

    // 7. Update Animated Environment (Clouds / Lava / Neon / Wind)
    for (const c of this.cloudPuffs) {
      c.mesh.position.x = c.baseX + Math.sin(this.animTime * 0.22 * c.speed + c.bobPhase) * 2.2;
      c.mesh.position.y += Math.sin(this.animTime * 0.7 + c.bobPhase) * 0.002;
    }
    if (this.lavaSurface) {
      const mat = this.lavaSurface.material as THREE.MeshStandardMaterial;
      mat.emissiveIntensity = 0.72 + Math.sin(this.animTime * 3.1) * 0.22;
    }
    for (let i = 0; i < this.neonRings.length; i += 1) {
      const r = this.neonRings[i]!;
      const s = 1 + Math.sin(this.animTime * 2.5 + i * 0.8) * 0.035;
      r.scale.set(s, s, 1);
    }
    if (this.windStreaks.length > 0) {
      const showWind = !frame && (state.wind.active || state.wind.warning);
      const windAng = Math.atan2(state.wind.dirZ, state.wind.dirX);
      for (let i = 0; i < this.windStreaks.length; i += 1) {
        const m = this.windStreaks[i]!;
        m.visible = showWind;
        if (!showWind) continue;
        const speed = state.wind.active ? 22 : 8;
        const offset = ((this.animTime * speed + i * 2.7) % 24) - 12;
        const perp = ((i % 7) - 3) * 2.6;
        const px = state.wind.dirX * offset - state.wind.dirZ * perp;
        const pz = state.wind.dirZ * offset + state.wind.dirX * perp;
        m.position.set(px, 0.7 + (i % 3) * 0.65, pz);
        m.rotation.y = -windAng;
      }
    }

    // 8. Update 3D Shockwaves
    const activeSwIds = new Set<string>();
    for (const sw of shockwaves) {
      activeSwIds.add(sw.id);
      let entry = this.shockwaveMeshes.get(sw.id);
      if (!entry) {
        const isFullRing = sw.kind === 'slam' || sw.kind === 'bomb' || sw.kind === 'trampoline';
        const geo = isFullRing
          ? new THREE.TorusGeometry(1, 0.14, 8, 32)
          : new THREE.RingGeometry(0.68, 1.0, 20, 1, -state.config.pushHalfAngleRad, state.config.pushHalfAngleRad * 2);
        const mat = new THREE.MeshBasicMaterial({
          color: new THREE.Color(sw.color),
          transparent: true,
          opacity: 0.9,
          side: THREE.DoubleSide,
        });
        const mesh = new THREE.Mesh(geo, mat);
        mesh.rotation.x = -Math.PI / 2;
        this.scene.add(mesh);
        entry = { mesh, mat };
        this.shockwaveMeshes.set(sw.id, entry);
      }

      const t = Math.min(1, sw.age / Math.max(0.05, sw.duration));
      const scale = Math.max(0.3, sw.maxRadius * (0.28 + 0.78 * t));
      entry.mesh.position.set(sw.x, sw.y, sw.z);
      entry.mesh.scale.setScalar(scale);
      if (sw.kind === 'push' || sw.kind === 'super_push') {
        entry.mesh.rotation.z = -Math.atan2(sw.fz, sw.fx);
      }
      entry.mat.opacity = (1 - t) * 0.88;
    }
    for (const [id, entry] of this.shockwaveMeshes.entries()) {
      if (!activeSwIds.has(id)) {
        this.scene.remove(entry.mesh);
        entry.mat.dispose();
        this.shockwaveMeshes.delete(id);
      }
    }

    // 9. Update 3D Fighters + Animations + Expressions + Labels
    const width = this.stageWrap?.clientWidth ?? 1280;
    const height = this.stageWrap?.clientHeight ?? 640;

    for (const b of blobs) {
      const rig = this.fighterRigs.get(b.id);
      if (!rig) continue;

      const visible = b.alive || b.y > -18;
      rig.root.visible = visible;
      rig.shadowDisc.visible = b.alive && b.y >= -0.2;

      if (!visible) {
        rig.labelEl.style.display = 'none';
        rig.bubbleEl.style.display = 'none';
        continue;
      }

      rig.root.position.set(b.x, b.y, b.z);
      const facingYaw = Math.atan2(b.fx, b.fz);
      rig.bodyGroup.rotation.y = facingYaw;

      // Squash/stretch, push lunge, charge tremble, fall spin
      if (!b.alive) {
        rig.bodyGroup.rotation.x = b.fallProgress * Math.PI * 3;
        rig.bodyGroup.rotation.z = b.fallProgress * Math.PI * 2;
        rig.bodyGroup.scale.setScalar(Math.max(0.35, 1 - b.fallProgress * 0.55));
      } else if (b.isSlamming) {
        rig.bodyGroup.rotation.x = 0.25;
        rig.bodyGroup.rotation.z = 0;
        rig.bodyGroup.scale.set(0.84, 1.24, 0.84);
      } else if (b.isChargingPush) {
        const chargePct = Math.min(1, b.pushChargeSec / state.config.pushChargeMaxSec);
        const jitter = Math.sin(this.animTime * 48) * 0.04 * chargePct;
        rig.bodyGroup.rotation.x = 0.14;
        rig.bodyGroup.rotation.z = jitter;
        rig.bodyGroup.scale.set(1 + chargePct * 0.18, 1 - chargePct * 0.14, 1 + chargePct * 0.18);
      } else if (b.pushActiveTimer > 0) {
        rig.bodyGroup.rotation.x = 0.32;
        rig.bodyGroup.rotation.z = 0;
        rig.bodyGroup.scale.set(1.12, 0.92, 1.18);
      } else {
        const bob = b.grounded ? Math.abs(Math.sin(b.runCycle)) * 0.08 : 0;
        rig.bodyGroup.position.y = bob;
        rig.bodyGroup.rotation.x = b.grounded ? 0 : -0.15;
        rig.bodyGroup.rotation.z = 0;
        rig.bodyGroup.scale.set(1, 1, 1);
      }

      // Limb animation
      const swing = b.grounded ? Math.sin(b.runCycle) * 0.65 : 0.85;
      rig.leftFoot.position.z = 0.05 + swing * 0.18;
      rig.rightFoot.position.z = 0.05 - swing * 0.18;
      if (b.pushActiveTimer > 0) {
        rig.leftArm.rotation.x = -1.35;
        rig.rightArm.rotation.x = -1.35;
      } else if (!b.grounded) {
        rig.leftArm.rotation.x = -2.1;
        rig.rightArm.rotation.x = -2.1;
      } else {
        rig.leftArm.rotation.x = -swing * 0.55;
        rig.rightArm.rotation.x = swing * 0.55;
      }
      rig.bandanaTail.rotation.x = Math.sin(this.animTime * 10 + b.runCycle) * 0.25;

      // Hit flash & Charge glow
      if (b.hitFlashTimer > 0) {
        rig.bodyMat.color.setHex(0xffffff);
        rig.bodyMat.emissive.setHex(0xffd23f);
        rig.bodyMat.emissiveIntensity = 0.65;
      } else if (b.isChargingPush) {
        const cp = Math.min(1, b.pushChargeSec / state.config.pushChargeMaxSec);
        rig.bodyMat.color.setHex(rig.baseColorHex);
        rig.bodyMat.emissive.setHex(0xffb703);
        rig.bodyMat.emissiveIntensity = 0.25 + cp * 0.75;
      } else {
        rig.bodyMat.color.setHex(rig.baseColorHex);
        rig.bodyMat.emissive.setHex(0x000000);
        rig.bodyMat.emissiveIntensity = 0;
      }

      // Charge ring
      if (b.alive && b.isChargingPush) {
        const cp = Math.min(1, b.pushChargeSec / state.config.pushChargeMaxSec);
        rig.chargeRing.visible = true;
        rig.chargeRing.scale.setScalar(0.85 + cp * 0.85);
        rig.chargeRing.rotation.z = this.animTime * 6;
      } else {
        rig.chargeRing.visible = false;
      }

      // Respawn shield dome
      rig.shieldDome.visible = b.alive && b.shieldTimer > 0;
      if (rig.shieldDome.visible) {
        rig.shieldDome.rotation.y = this.animTime * 2.5;
      }

      // Drop shadow disc scales down with jump height
      if (rig.shadowDisc.visible) {
        const hScale = Math.max(0.35, 1 - Math.max(0, b.y) * 0.11);
        rig.shadowDisc.position.set(b.x, 0.04, b.z);
        rig.shadowDisc.scale.setScalar(hScale);
      }

      // Dynamic 6-mood expression face redraw (only when mood changes!)
      if (rig.lastMood !== b.mood) {
        rig.lastMood = b.mood;
        drawFighterFace(rig.faceCanvas, b.mood);
        rig.faceTex.needsUpdate = true;
      }

      // Project screen-space label + speech bubble
      const headWorld = new THREE.Vector3(b.x, b.y + 1.85, b.z);
      headWorld.project(this.camera);
      if (headWorld.z < 1) {
        const sx = (headWorld.x * 0.5 + 0.5) * width;
        const sy = (-headWorld.y * 0.5 + 0.5) * height;
        rig.labelEl.style.display = 'block';
        rig.labelEl.style.left = `${sx}px`;
        rig.labelEl.style.top = `${sy}px`;

        if (b.speechText) {
          rig.bubbleEl.style.display = 'block';
          rig.bubbleEl.textContent = b.speechText;
          rig.bubbleEl.style.left = `${sx}px`;
          rig.bubbleEl.style.top = `${sy - 26}px`;
        } else {
          rig.bubbleEl.style.display = 'none';
        }
      } else {
        rig.labelEl.style.display = 'none';
        rig.bubbleEl.style.display = 'none';
      }
    }

    // 10. Step 3D Particles
    for (let i = this.particles.length - 1; i >= 0; i -= 1) {
      const p = this.particles[i]!;
      p.life -= dt;
      if (p.life <= 0) {
        this.scene.remove(p.mesh);
        p.mat.dispose();
        this.particles.splice(i, 1);
        continue;
      }
      p.vy -= p.gravity * dt;
      p.mesh.position.x += p.vx * dt;
      p.mesh.position.y += p.vy * dt;
      p.mesh.position.z += p.vz * dt;
      const alpha = Math.max(0, p.life / p.maxLife);
      p.mat.opacity = alpha;
      p.mesh.scale.setScalar(0.4 + alpha * 0.7);
    }

    // 11. Dynamic 3/4 Camera tracking + Zoom + Shake
    this.updateCamera(state, blobs, dt, hud);

    this.renderer.render(this.scene, this.camera);
  }

  private updateCamera(
    state: ArenaState,
    blobs: Array<{ x: number; y: number; z: number; alive: boolean }>,
    dt: number,
    hud: RenderHudContext,
  ): void {
    if (!this.camera) return;

    const isReplay = hud.phase === 'replay';
    if (this.dramaZoomTimer > 0) {
      this.dramaZoomTimer = Math.max(0, this.dramaZoomTimer - dt);
    }

    let targetX = 0;
    let targetZ = 0;
    let spread = 6.5;

    if (isReplay && !hud.reduceMotion) {
      targetX = hud.koFocus.x * 0.48;
      targetZ = hud.koFocus.z * 0.48;
      spread = 4.2;
    } else {
      const alive = blobs.filter((b) => b.alive);
      if (alive.length > 0) {
        let minX = Infinity;
        let maxX = -Infinity;
        let minZ = Infinity;
        let maxZ = -Infinity;
        for (const b of alive) {
          if (b.x < minX) minX = b.x;
          if (b.x > maxX) maxX = b.x;
          if (b.z < minZ) minZ = b.z;
          if (b.z > maxZ) maxZ = b.z;
        }
        targetX = ((minX + maxX) * 0.5) * 0.42;
        targetZ = ((minZ + maxZ) * 0.5) * 0.42;
        spread = Math.max(4.8, Math.hypot(maxX - minX, maxZ - minZ) * 0.65);
      }

      if (this.dramaZoomTimer > 0 && !hud.reduceMotion) {
        targetX = targetX * 0.55 + this.dramaFocus.x * 0.45;
        targetZ = targetZ * 0.55 + this.dramaFocus.z * 0.45;
        spread = Math.max(4.4, spread * 0.78);
      }
    }

    // Clamp zoom comfortably inside arena scale
    const arenaFactor = Math.max(5.5, Math.min(11.5, state.arenaRadius * 0.86));
    const zoomDist = Math.max(12.5, Math.min(24.5, Math.max(spread * 1.48, arenaFactor * 1.45)));

    const desiredTarget = new THREE.Vector3(targetX, 0.3, targetZ);
    const desiredPos = new THREE.Vector3(
      targetX,
      zoomDist * 0.92,
      targetZ + zoomDist * 0.88,
    );

    const smooth = 1 - Math.exp(-dt * (isReplay ? 5.5 : 4.2));
    this.camPos.lerp(desiredPos, smooth);
    this.camTarget.lerp(desiredTarget, smooth);

    // Camera shake
    let sx = 0;
    let sy = 0;
    if (this.shakeTime > 0 && !hud.reduceMotion) {
      this.shakeTime = Math.max(0, this.shakeTime - dt);
      const decay = this.shakeMag * Math.min(1, this.shakeTime * 4);
      sx = (Math.random() - 0.5) * decay * 2;
      sy = (Math.random() - 0.5) * decay * 2;
      if (this.shakeTime === 0) this.shakeMag = 0;
    }

    this.camera.position.set(this.camPos.x + sx, this.camPos.y + sy, this.camPos.z);
    this.camera.lookAt(this.camTarget);
  }

  private updateDomHud(state: ArenaState, hud: RenderHudContext): void {
    const aliveCount = state.blobs.filter((b) => b.alive).length;
    const total = state.blobs.length;
    const timeLeft = Math.max(0, Math.ceil(state.durationSec - state.elapsedSec));
    const modeMeta = DORONG_MODES[state.mode];

    const hudKey = `${state.arena.id}|${state.mode}|${aliveCount}|${timeLeft}|${hud.phase}|${hud.bannerMessage}`;
    if (hudKey !== this.lastHudKey) {
      this.lastHudKey = hudKey;
      if (this.hudArenaEl) {
        this.hudArenaEl.textContent = `${state.arena.emoji} ${state.arena.name} · ${modeMeta.name}`;
      }
      if (this.hudAliveEl) {
        this.hudAliveEl.textContent =
          state.mode === 'ko-mania'
            ? `💥 Total KO: ${state.blobs.reduce((a, b) => a + b.knockouts, 0)}`
            : `👥 ${aliveCount}/${total} Bertahan`;
      }
      if (this.hudBannerEl) {
        this.hudBannerEl.textContent = hud.bannerMessage;
      }
      if (this.hudTimerEl) {
        this.hudTimerEl.textContent = hud.phase === 'replay' ? '🎬 REPLAY' : `⏱ ${timeLeft}d`;
        this.hudTimerEl.className = `font-display text-2xl sm:text-3xl px-4 py-1 rounded-2xl border-[3px] border-ink shadow-brutal-xs ${
          hud.phase === 'replay'
            ? 'bg-yellow text-ink'
            : timeLeft <= 12
              ? 'bg-coral text-white'
              : 'bg-cream text-ink'
        }`;
      }
    }

    if (this.replayBadgeEl) {
      this.replayBadgeEl.classList.toggle('hidden', hud.phase !== 'replay');
    }

    if (this.windBannerEl) {
      const showWind = hud.phase === 'playing' && (state.wind.warning || state.wind.active);
      this.windBannerEl.classList.toggle('hidden', !showWind);
      if (showWind) {
        this.windBannerEl.textContent = state.wind.active
          ? '💨 ANGIN KENCANG MENYAPU!'
          : '⚠️ AWAS ANGIN DATANG!';
      }
    }

    // Countdown overlay
    const cdKey = `${hud.phase}:${hud.countdownSeconds}:${state.arena.id}:${state.mode}`;
    if (this.overlayEl && cdKey !== this.lastCountdownKey) {
      this.lastCountdownKey = cdKey;
      if (hud.phase === 'countdown') {
        this.overlayEl.classList.remove('hidden');
        this.overlayEl.innerHTML = `
          <div class="bg-white border-[4px] border-ink rounded-[30px] shadow-brutal-modal p-7 max-w-xl w-full text-center space-y-4">
            <span class="brutal-pill bg-yellow text-ink px-4 py-1 text-sm">
              ${state.arena.emoji} ${escapeHtml(state.arena.name.toUpperCase())} · ${escapeHtml(modeMeta.name.toUpperCase())}
            </span>
            <h2 class="font-display text-3xl sm:text-5xl text-ink">Siap Dorong &amp; Lompat 3D!</h2>
            <p class="text-sm sm:text-base font-extrabold text-muted leading-snug">
              <strong>A</strong>: Tap Dorong / Tahan <strong>Super Push</strong> · <strong>B</strong>: <strong>Lompat 3D</strong> lewati palang, tap lagi di udara buat <strong>Ground Slam!</strong>
            </p>
            <div class="w-28 h-28 mx-auto rounded-full bg-coral text-white border-[4px] border-ink shadow-brutal-lg flex items-center justify-center font-display text-7xl">
              ${Math.max(1, hud.countdownSeconds)}
            </div>
          </div>
        `;
      } else {
        this.overlayEl.classList.add('hidden');
        this.overlayEl.innerHTML = '';
      }
    }

    // Bottom player chips
    const chipsKey = state.blobs
      .map((b) => `${b.id}:${b.alive ? 1 : 0}:${b.knockouts}:${Math.round(b.score)}:${Math.ceil(b.respawnTimer)}`)
      .join('|');
    if (this.hudChipsEl && chipsKey !== this.lastChipsKey) {
      this.lastChipsKey = chipsKey;
      this.hudChipsEl.innerHTML = state.blobs
        .map(
          (b) => `
            <div class="inline-flex items-center gap-2 px-3 py-1 rounded-full border-[2.5px] border-ink shadow-brutal-xs font-extrabold text-xs sm:text-sm ${
              b.alive ? 'bg-white text-ink' : 'bg-cream-high text-muted opacity-65'
            }">
              <span class="w-3 h-3 rounded-full border-[1.5px] border-ink" style="background-color: ${b.color};"></span>
              <span class="${!b.alive && state.mode === 'last-standing' ? 'line-through' : ''}">${escapeHtml(b.name)}</span>
              ${b.knockouts > 0 ? `<span class="text-coral">💥${b.knockouts}</span>` : ''}
              ${state.mode === 'ko-mania' ? `<span class="text-ink/70">${b.score}p</span>` : ''}
              <span>${b.alive ? '●' : state.mode === 'ko-mania' ? `⏳${Math.ceil(b.respawnTimer)}d` : '✕'}</span>
            </div>
          `,
        )
        .join('');
    }
  }
}
