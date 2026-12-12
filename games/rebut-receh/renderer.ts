import * as THREE from 'three';
import { escapeHtml } from '../_shared/canvas';
import { RECEH_MODES, type RecehMapId } from './config';
import {
  sampleTerrainHeight,
  type CannonDef,
  type MapPropDef,
  type RecehMapDef,
  type TerraceDef,
  type TotemDef,
  type TrampolineDef,
} from './levels';
import {
  computeRecehResults,
  getPlayerTotalScore,
  type BombEntity,
  type CoinEntity,
  type CrateEntity,
  type PowerupEntity,
  type RecehMood,
  type RecehPlayer,
  type RecehSimEvent,
  type RecehState,
} from './simulation';

interface HunterRig {
  root: THREE.Group;
  bodyGroup: THREE.Group;
  bodyMesh: THREE.Mesh;
  bodyMat: THREE.MeshStandardMaterial;
  leftFoot: THREE.Mesh;
  rightFoot: THREE.Mesh;
  leftArm: THREE.Mesh;
  rightArm: THREE.Mesh;
  backpackGroup: THREE.Group;
  backpackCoinMound: THREE.Mesh;
  crownMesh: THREE.Group;
  magnetRing: THREE.Mesh;
  shieldDome: THREE.Mesh;
  dashTrail: THREE.Mesh;
  groundShadow: THREE.Mesh;
  faceCanvas: HTMLCanvasElement;
  faceTex: THREE.CanvasTexture;
  lastMood: RecehMood | null;
  walkPhase: number;
}

interface CoinRig {
  root: THREE.Group;
  spinGroup: THREE.Group;
  shadow: THREE.Mesh;
}

interface CrateRig {
  root: THREE.Group;
  boxGroup: THREE.Group;
  chuteGroup: THREE.Group;
  targetRing: THREE.Mesh;
  boxMat: THREE.MeshStandardMaterial;
}

interface BombRig {
  root: THREE.Group;
  sphereGroup: THREE.Group;
  bodyMat: THREE.MeshStandardMaterial;
  sparkMesh: THREE.Mesh;
  dangerRing: THREE.Mesh;
}

interface TrampolineRig {
  pad: THREE.Mesh;
  baseY: number;
}

interface CannonRig {
  barrelGroup: THREE.Group;
  baseX: number;
  baseZ: number;
  dirX: number;
  dirZ: number;
}

interface Particle3D {
  mesh: THREE.Mesh;
  vx: number;
  vy: number;
  vz: number;
  rotSpeed: number;
  life: number;
  maxLife: number;
  gravity: number;
}

// ---------------------------------------------------------------------------
// Procedural Canvas Textures & 6 Dynamic Facial Expressions
// ---------------------------------------------------------------------------

function createFloorTexture(map: RecehMapDef): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  if (ctx) {
    const hexA = `#${map.palette.floorColor.toString(16).padStart(6, '0')}`;
    const hexB = `#${map.palette.floorAltColor.toString(16).padStart(6, '0')}`;
    ctx.fillStyle = hexA;
    ctx.fillRect(0, 0, 256, 256);

    if (map.id === 'teluk_bajak_laut') {
      // Ship wood planks
      ctx.fillStyle = hexB;
      for (let y = 0; y < 256; y += 64) {
        ctx.fillRect(0, y, 256, 30);
      }
      ctx.strokeStyle = 'rgba(40, 20, 6, 0.35)';
      ctx.lineWidth = 4;
      for (let y = 0; y <= 256; y += 32) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(256, y);
        ctx.stroke();
      }
      // Plank nail joints
      ctx.fillStyle = 'rgba(30, 18, 10, 0.45)';
      for (let row = 0; row < 8; row += 1) {
        const jx = ((row * 97 + 44) % 210) + 20;
        ctx.fillRect(jx, row * 32 + 2, 3, 28);
      }
    } else if (map.id === 'kota_neon') {
      // Cyber neon grid tiles
      ctx.fillStyle = hexB;
      ctx.fillRect(0, 0, 128, 128);
      ctx.fillRect(128, 128, 128, 128);
      ctx.strokeStyle = 'rgba(0, 245, 212, 0.42)';
      ctx.lineWidth = 4;
      ctx.strokeRect(2, 2, 252, 252);
      ctx.strokeStyle = 'rgba(255, 42, 133, 0.32)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(128, 0);
      ctx.lineTo(128, 256);
      ctx.moveTo(0, 128);
      ctx.lineTo(256, 128);
      ctx.stroke();
    } else if (map.id === 'kuil_emas') {
      // Ancient stone blocks + golden glyph corners
      ctx.fillStyle = hexB;
      ctx.fillRect(0, 0, 128, 128);
      ctx.fillRect(128, 128, 128, 128);
      ctx.strokeStyle = 'rgba(72, 56, 26, 0.32)';
      ctx.lineWidth = 5;
      ctx.strokeRect(4, 4, 120, 120);
      ctx.strokeRect(132, 4, 120, 120);
      ctx.strokeRect(4, 132, 120, 120);
      ctx.strokeRect(132, 132, 120, 120);
      ctx.strokeStyle = 'rgba(255, 210, 63, 0.35)';
      ctx.lineWidth = 3;
      ctx.strokeRect(20, 20, 88, 88);
      ctx.strokeRect(148, 148, 88, 88);
    } else {
      // Pasar Koin cheerful terracotta checkerboard
      ctx.fillStyle = hexB;
      ctx.fillRect(0, 0, 128, 128);
      ctx.fillRect(128, 128, 128, 128);
      ctx.strokeStyle = 'rgba(130, 70, 25, 0.18)';
      ctx.lineWidth = 4;
      ctx.strokeRect(2, 2, 124, 124);
      ctx.strokeRect(130, 130, 124, 124);
    }
  }

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(Math.round(map.width / 3.2), Math.round(map.depth / 3.2));
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function drawHunterFace(canvas: HTMLCanvasElement, mood: RecehMood): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  ctx.clearRect(0, 0, 128, 128);

  // Rosy cheeks
  ctx.fillStyle = mood === 'panic' ? 'rgba(116, 185, 255, 0.45)' : 'rgba(255, 118, 117, 0.45)';
  ctx.beginPath();
  ctx.ellipse(24, 78, 11, 7, 0, 0, Math.PI * 2);
  ctx.ellipse(104, 78, 11, 7, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = '#181818';
  ctx.fillStyle = '#181818';
  ctx.lineWidth = 6;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  if (mood === 'greedy') {
    // Sparkling golden star eyes + wide greedy grin
    const drawStar = (cx: number, cy: number, rOuter: number, rInner: number) => {
      ctx.fillStyle = '#FFD23F';
      ctx.beginPath();
      for (let i = 0; i < 8; i += 1) {
        const a = (i * Math.PI) / 4;
        const r = i % 2 === 0 ? rOuter : rInner;
        const px = cx + Math.cos(a) * r;
        const py = cy + Math.sin(a) * r;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fill();
      ctx.lineWidth = 3.5;
      ctx.stroke();
      ctx.lineWidth = 6;
    };
    drawStar(42, 54, 15, 6.5);
    drawStar(86, 54, 15, 6.5);

    ctx.fillStyle = '#FF5964';
    ctx.beginPath();
    ctx.arc(64, 76, 20, 0.08 * Math.PI, 0.92 * Math.PI);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (mood === 'panic') {
    // Wide scared white eyes + tiny pupils + O mouth
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.arc(42, 52, 14, 0, Math.PI * 2);
    ctx.arc(86, 52, 14, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#181818';
    ctx.beginPath();
    ctx.arc(42, 52, 4.5, 0, Math.PI * 2);
    ctx.arc(86, 52, 4.5, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#FF5964';
    ctx.beginPath();
    ctx.ellipse(64, 92, 14, 18, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  } else if (mood === 'dizzy') {
    // X-X eyes + wavy mouth
    const drawX = (cx: number, cy: number) => {
      ctx.beginPath();
      ctx.moveTo(cx - 10, cy - 10);
      ctx.lineTo(cx + 10, cy + 10);
      ctx.moveTo(cx + 10, cy - 10);
      ctx.lineTo(cx - 10, cy + 10);
      ctx.stroke();
    };
    drawX(42, 54);
    drawX(86, 54);
    ctx.beginPath();
    ctx.moveTo(40, 92);
    ctx.quadraticCurveTo(52, 80, 64, 92);
    ctx.quadraticCurveTo(76, 104, 88, 92);
    ctx.stroke();
  } else if (mood === 'smirk') {
    // Mischievous slanted brows + sly smirk (when stealing / dashing!)
    ctx.beginPath();
    ctx.moveTo(27, 42);
    ctx.lineTo(54, 48);
    ctx.moveTo(101, 42);
    ctx.lineTo(74, 48);
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(42, 58, 7.5, 0, Math.PI * 2);
    ctx.arc(86, 58, 7.5, 0, Math.PI * 2);
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(44, 86);
    ctx.quadraticCurveTo(68, 96, 92, 76);
    ctx.stroke();
  } else if (mood === 'hyped') {
    // Happy arc eyes + thrilled open smile
    ctx.beginPath();
    ctx.arc(42, 58, 12, Math.PI * 1.1, Math.PI * 1.9);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(86, 58, 12, Math.PI * 1.1, Math.PI * 1.9);
    ctx.stroke();

    ctx.fillStyle = '#FF6B6B';
    ctx.beginPath();
    ctx.arc(64, 78, 19, 0.1 * Math.PI, 0.9 * Math.PI);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else {
    // Cheerful default
    ctx.beginPath();
    ctx.arc(42, 54, 8, 0, Math.PI * 2);
    ctx.arc(86, 54, 8, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.arc(45, 51, 2.8, 0, Math.PI * 2);
    ctx.arc(89, 51, 2.8, 0, Math.PI * 2);
    ctx.fill();

    ctx.beginPath();
    ctx.arc(64, 76, 15, 0.18 * Math.PI, 0.82 * Math.PI);
    ctx.stroke();
  }
}

function disposeObject3D(obj: THREE.Object3D): void {
  obj.traverse((child) => {
    const mesh = child as THREE.Mesh;
    if (mesh.geometry) {
      mesh.geometry.dispose();
    }
    if (mesh.material) {
      const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      for (const m of mats) {
        const std = m as THREE.MeshStandardMaterial;
        if (std.map) std.map.dispose();
        m.dispose();
      }
    }
  });
}

// ---------------------------------------------------------------------------
// Main 3D Three.js Renderer
// ---------------------------------------------------------------------------

export class RebutRecehRenderer {
  private container: HTMLElement | null = null;
  private canvasHost: HTMLElement | null = null;
  private overlayRoot: HTMLElement | null = null;

  private hudMapEl: HTMLElement | null = null;
  private hudLeaderEl: HTMLElement | null = null;
  private hudBannerEl: HTMLElement | null = null;
  private hudTimerEl: HTMLElement | null = null;
  private hudChipsEl: HTMLElement | null = null;
  private hudCountdownEl: HTMLElement | null = null;

  private renderer: THREE.WebGLRenderer | null = null;
  private scene: THREE.Scene | null = null;
  private camera: THREE.PerspectiveCamera | null = null;
  private worldGroup: THREE.Group | null = null;
  private resizeObserver: ResizeObserver | null = null;

  private sunLight: THREE.DirectionalLight | null = null;
  private feverLight: THREE.PointLight | null = null;
  private waterMesh: THREE.Mesh | null = null;
  private boosterMats: THREE.MeshStandardMaterial[] = [];

  private activeMapId: RecehMapId | null = null;
  private activeMode: string | null = null;
  private hunterRigs = new Map<string, HunterRig>();
  private coinRigs = new Map<number, CoinRig>();
  private crateRigs = new Map<number, CrateRig>();
  private bombRigs = new Map<number, BombRig>();
  private powerupMeshes = new Map<number, THREE.Group>();
  private shockwaveMeshes = new Map<number, THREE.Mesh>();
  private trampolineRigs = new Map<string, TrampolineRig>();
  private totemArmGroups: THREE.Group[] = [];
  private cannonRigs: CannonRig[] = [];
  private particles: Particle3D[] = [];

  private labelPool = new Map<string, HTMLElement>();
  private projVec = new THREE.Vector3();
  private camLookTarget = new THREE.Vector3(0, 0.5, 0);
  private renderTime = 0;

  mount(container: HTMLElement | null | undefined): void {
    // Safe DOM guard for tests / headless invocations
    if (!container) {
      this.container = null;
      return;
    }
    this.container = container;
    this.container.innerHTML = `
      <div class="flex-1 flex flex-col gap-2.5 min-h-[540px] select-none">
        <!-- Top HUD -->
        <div class="bg-white border-[4px] border-ink rounded-[22px] px-4 py-2.5 shadow-brutal-lg flex flex-wrap items-center justify-between gap-2.5">
          <div class="flex items-center gap-2 flex-wrap">
            <span data-rr-map class="brutal-pill bg-yellow text-ink px-3 py-1 font-display text-base sm:text-lg">
              🪙 REBUT RECEH 3D
            </span>
            <span data-rr-leader class="brutal-pill bg-sky text-ink px-3 py-1 text-xs sm:text-sm font-extrabold">
              👑 Rebut koin pertama!
            </span>
          </div>

          <div data-rr-banner class="font-extrabold text-xs sm:text-base text-ink text-center flex-1 min-w-[180px] truncate px-2 py-1 rounded-xl border-[2px] border-ink bg-cream">
            💥 A = Senggol Rampok · 🦘 B = Lompat 3D
          </div>

          <span data-rr-timer class="font-display text-2xl sm:text-3xl px-3.5 py-0.5 rounded-2xl border-[3px] border-ink shadow-brutal-xs bg-cream text-ink">
            ⏱ 60d
          </span>
        </div>

        <!-- 3D Viewport + Projected Overlay -->
        <div class="relative flex-1 min-h-[410px] rounded-[28px] border-[4px] border-ink shadow-brutal-xl overflow-hidden bg-[#18162c]">
          <div data-rr-canvas-host class="w-full h-full absolute inset-0"></div>
          <div data-rr-overlay class="absolute inset-0 pointer-events-none overflow-hidden"></div>
          <div data-rr-countdown class="absolute inset-0 flex items-center justify-center p-5 bg-ink/50 backdrop-blur-[2px] z-20" style="display:none;">
            <div class="bg-white border-[4px] border-ink rounded-[30px] shadow-brutal-modal p-6 sm:p-8 max-w-xl w-full text-center space-y-4">
              <span data-rr-cd-badge class="brutal-pill bg-yellow text-ink px-4 py-1 text-sm font-extrabold">
                🪙 REBUT RECEH 3D · 60 DETIK
              </span>
              <h2 data-rr-cd-title class="font-display text-3xl sm:text-5xl text-ink">Siap Rebutan Harta!</h2>
              <p class="text-sm sm:text-lg font-extrabold text-muted leading-snug">
                <strong>Joystick</strong> untuk lari · <strong>A (💥 Senggol)</strong> rampok 2–3 koin lawan &amp; hancurkan peti · <strong>B (🦘 Lompat)</strong> naik teras &amp; lompati bom!
              </p>
              <div data-rr-cd-num class="w-28 h-28 mx-auto rounded-full bg-coral text-white border-[4px] border-ink shadow-brutal-lg flex items-center justify-center font-display text-6xl">
                3
              </div>
            </div>
          </div>
        </div>

        <!-- Bottom Live Standings -->
        <div data-rr-chips class="flex flex-wrap items-center justify-center gap-2"></div>
      </div>
    `;

    this.canvasHost = this.container.querySelector('[data-rr-canvas-host]');
    this.overlayRoot = this.container.querySelector('[data-rr-overlay]');
    this.hudMapEl = this.container.querySelector('[data-rr-map]');
    this.hudLeaderEl = this.container.querySelector('[data-rr-leader]');
    this.hudBannerEl = this.container.querySelector('[data-rr-banner]');
    this.hudTimerEl = this.container.querySelector('[data-rr-timer]');
    this.hudChipsEl = this.container.querySelector('[data-rr-chips]');
    this.hudCountdownEl = this.container.querySelector('[data-rr-countdown]');

    if (!this.canvasHost) return;

    try {
      const w = Math.max(320, this.canvasHost.clientWidth || 960);
      const h = Math.max(240, this.canvasHost.clientHeight || 540);
      const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      renderer.setSize(w, h);
      renderer.shadowMap.enabled = true;
      renderer.shadowMap.type = THREE.PCFShadowMap; // Explicitly PCFShadowMap (NOT PCFSoftShadowMap)
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.18;
      this.canvasHost.appendChild(renderer.domElement);

      const scene = new THREE.Scene();
      const camera = new THREE.PerspectiveCamera(42, w / h, 0.5, 130);
      camera.position.set(0, 17.5, 17.8);
      camera.lookAt(0, 0.5, 0);

      this.renderer = renderer;
      this.scene = scene;
      this.camera = camera;

      if (typeof ResizeObserver !== 'undefined') {
        this.resizeObserver = new ResizeObserver(() => this.handleResize());
        this.resizeObserver.observe(this.canvasHost);
      }
    } catch {
      // Safe headless / no-WebGL fallback
      this.renderer = null;
      this.scene = null;
      this.camera = null;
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
    this.activeMode = null;
    this.clearDynamicEntities();
    if (this.overlayRoot) this.overlayRoot.innerHTML = '';
    this.labelPool.clear();
  }

  private clearDynamicEntities(): void {
    if (this.worldGroup) {
      for (const r of this.hunterRigs.values()) {
        this.worldGroup.remove(r.root);
        this.worldGroup.remove(r.groundShadow);
        disposeObject3D(r.root);
        disposeObject3D(r.groundShadow);
      }
      for (const r of this.coinRigs.values()) {
        this.worldGroup.remove(r.root);
        this.worldGroup.remove(r.shadow);
        disposeObject3D(r.root);
        disposeObject3D(r.shadow);
      }
      for (const r of this.crateRigs.values()) {
        this.worldGroup.remove(r.root);
        this.worldGroup.remove(r.targetRing);
        disposeObject3D(r.root);
        disposeObject3D(r.targetRing);
      }
      for (const r of this.bombRigs.values()) {
        this.worldGroup.remove(r.root);
        this.worldGroup.remove(r.dangerRing);
        disposeObject3D(r.root);
        disposeObject3D(r.dangerRing);
      }
      for (const m of this.powerupMeshes.values()) {
        this.worldGroup.remove(m);
        disposeObject3D(m);
      }
      for (const m of this.shockwaveMeshes.values()) {
        this.worldGroup.remove(m);
        disposeObject3D(m);
      }
      for (const p of this.particles) {
        this.worldGroup.remove(p.mesh);
        disposeObject3D(p.mesh);
      }
    }
    this.hunterRigs.clear();
    this.coinRigs.clear();
    this.crateRigs.clear();
    this.bombRigs.clear();
    this.powerupMeshes.clear();
    this.shockwaveMeshes.clear();
    this.trampolineRigs.clear();
    this.totemArmGroups = [];
    this.cannonRigs = [];
    this.boosterMats = [];
    this.particles = [];
  }

  unmount(): void {
    this.resizeObserver?.disconnect();
    this.resizeObserver = null;
    this.clearDynamicEntities();
    if (this.worldGroup && this.scene) {
      this.scene.remove(this.worldGroup);
      disposeObject3D(this.worldGroup);
    }
    if (this.renderer) {
      this.renderer.dispose();
      this.renderer.domElement.remove();
      this.renderer = null;
    }
    this.scene = null;
    this.camera = null;
    this.worldGroup = null;
    this.sunLight = null;
    this.feverLight = null;
    this.waterMesh = null;
    this.activeMapId = null;
    this.activeMode = null;
    this.labelPool.clear();
    if (this.container) {
      this.container.innerHTML = '';
      this.container = null;
    }
    this.canvasHost = null;
    this.overlayRoot = null;
  }

  // -------------------------------------------------------------------------
  // Event-driven 3D Particle Bursts
  // -------------------------------------------------------------------------

  spawnEventEffects(events: RecehSimEvent[], reduceMotion = false): void {
    if (!this.worldGroup || reduceMotion) return;
    for (const ev of events) {
      switch (ev.type) {
        case 'coin_pickup': {
          const color =
            ev.kind === 'crown'
              ? 0xffea00
              : ev.kind === 'diamond'
                ? 0x00f5d4
                : ev.kind === 'gold'
                  ? 0xffb703
                  : 0xf1f5f9;
          this.spawnParticles(ev.x, ev.y, ev.z, color, ev.kind === 'silver' ? 5 : 10, 4.5);
          break;
        }
        case 'dash':
          this.spawnParticles(ev.x, ev.y + 0.3, ev.z, 0xffffff, 6, 3.2);
          break;
        case 'dash_steal':
          this.spawnParticles(ev.x, ev.y + 0.7, ev.z, 0xffd23f, 14, 6.2);
          break;
        case 'trampoline':
          this.spawnParticles(ev.x, ev.y + 0.35, ev.z, 0x4cc9f0, 9, 5.4);
          break;
        case 'crate_hit':
          this.spawnParticles(ev.x, ev.y + 0.7, ev.z, 0xc68b59, 6, 4.2);
          break;
        case 'crate_smash':
          this.spawnParticles(ev.x, ev.y + 0.7, ev.z, 0xb07d4f, 12, 6.8);
          this.spawnParticles(ev.x, ev.y + 0.9, ev.z, 0xffd23f, ev.giant ? 16 : 10, 7.2);
          break;
        case 'cannon_fire':
          this.spawnParticles(ev.x, ev.y + 0.5, ev.z, 0xff8c42, 10, 5.5);
          break;
        case 'bomb_explode':
          this.spawnParticles(ev.x, ev.y + 0.5, ev.z, 0xff595e, 16, 8.2);
          this.spawnParticles(ev.x, ev.y + 0.6, ev.z, 0xffd23f, 12, 7.0);
          this.spawnParticles(ev.x, ev.y + 0.7, ev.z, 0x2b2d42, 8, 5.0);
          break;
        case 'bomb_blocked':
        case 'dash_blocked':
          this.spawnParticles(ev.x, ev.y + 0.7, ev.z, 0xffe066, 12, 5.6);
          break;
        case 'powerup_pickup':
          this.spawnParticles(
            ev.x,
            ev.y + 0.6,
            ev.z,
            ev.kind === 'magnet' ? 0x9b5de5 : 0xffd23f,
            14,
            5.8,
          );
          break;
        case 'fountain_burst':
          this.spawnParticles(ev.x, ev.y + 0.8, ev.z, 0xffd23f, 14, 7.4);
          break;
        case 'vault_deposit':
          this.spawnParticles(
            ev.x,
            ev.y + 0.9,
            ev.z,
            ev.team === 'gold' ? 0xffd23f : 0xff4d6d,
            16,
            6.6,
          );
          break;
        default:
          break;
      }
    }
  }

  private spawnParticles(
    x: number,
    y: number,
    z: number,
    color: number,
    count: number,
    speed: number,
  ): void {
    if (!this.worldGroup) return;
    if (this.particles.length > 130) return;

    for (let i = 0; i < count; i += 1) {
      const size = 0.14 + Math.random() * 0.14;
      const geo = new THREE.BoxGeometry(size, size, size);
      const mat = new THREE.MeshStandardMaterial({
        color,
        emissive: color,
        emissiveIntensity: 0.25,
        roughness: 0.4,
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(x, y, z);
      this.worldGroup.add(mesh);

      const angle = Math.random() * Math.PI * 2;
      const spd = speed * (0.45 + Math.random() * 0.75);
      this.particles.push({
        mesh,
        vx: Math.cos(angle) * spd,
        vy: speed * (0.55 + Math.random() * 0.65),
        vz: Math.sin(angle) * spd,
        rotSpeed: (Math.random() - 0.5) * 12,
        life: 0,
        maxLife: 0.42 + Math.random() * 0.28,
        gravity: 22,
      });
    }
  }

  // -------------------------------------------------------------------------
  // Build 3D Island Scene per Map
  // -------------------------------------------------------------------------

  private buildMapScene(state: RecehState): void {
    if (!this.scene) return;
    if (this.worldGroup) {
      this.scene.remove(this.worldGroup);
      disposeObject3D(this.worldGroup);
    }
    this.clearDynamicEntities();

    const map = state.map;
    this.activeMapId = map.id;
    this.activeMode = state.mode;

    this.scene.background = new THREE.Color(map.palette.skyColor);
    this.scene.fog = new THREE.FogExp2(map.palette.fogColor, map.palette.isNight ? 0.015 : 0.0085);

    const world = new THREE.Group();
    this.worldGroup = world;
    this.scene.add(world);

    // 1. Lighting per theme
    const hemi = new THREE.HemisphereLight(
      map.palette.hemiSky,
      map.palette.hemiGround,
      map.palette.isNight ? 0.95 : 1.18,
    );
    world.add(hemi);

    const sun = new THREE.DirectionalLight(map.palette.sunColor, map.palette.isNight ? 1.15 : 1.55);
    sun.position.set(-12, 24, 14);
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    sun.shadow.camera.left = -20;
    sun.shadow.camera.right = 20;
    sun.shadow.camera.top = 16;
    sun.shadow.camera.bottom = -16;
    sun.shadow.camera.near = 2;
    sun.shadow.camera.far = 65;
    sun.shadow.bias = -0.0005;
    world.add(sun);
    this.sunLight = sun;

    // Fever pulsing golden overhead light
    const feverLight = new THREE.PointLight(0xffd23f, 0, 32);
    feverLight.position.set(0, 10, 0);
    world.add(feverLight);
    this.feverLight = feverLight;

    if (map.palette.isNight) {
      const magLight = new THREE.PointLight(0xff2a85, 2.2, 26);
      magLight.position.set(-10, 6, -4);
      const cyanLight = new THREE.PointLight(0x00f5d4, 2.2, 26);
      cyanLight.position.set(10, 6, 4);
      world.add(magLight, cyanLight);
    }

    // 2. Surrounding sea / neon void floor
    const waterGeo = new THREE.PlaneGeometry(110, 90);
    waterGeo.rotateX(-Math.PI / 2);
    const waterMat = new THREE.MeshStandardMaterial({
      color: map.palette.waterColor,
      roughness: map.palette.isNight ? 0.35 : 0.25,
      metalness: map.palette.isNight ? 0.45 : 0.12,
    });
    const water = new THREE.Mesh(waterGeo, waterMat);
    water.position.y = -1.35;
    world.add(water);
    this.waterMesh = water;

    // 3. Main Island Platform + Decorative Rim
    const islandBase = new THREE.Mesh(
      new THREE.BoxGeometry(map.width + 0.8, 1.5, map.depth + 0.8),
      new THREE.MeshStandardMaterial({ color: map.palette.rimColor, roughness: 0.72 }),
    );
    islandBase.position.y = -0.82;
    islandBase.receiveShadow = true;
    world.add(islandBase);

    const floorTex = createFloorTexture(map);
    const floorMesh = new THREE.Mesh(
      new THREE.BoxGeometry(map.width, 0.18, map.depth),
      new THREE.MeshStandardMaterial({ map: floorTex, roughness: map.palette.isNight ? 0.45 : 0.7 }),
    );
    floorMesh.position.y = -0.09;
    floorMesh.receiveShadow = true;
    world.add(floorMesh);

    // Low border rails along island perimeter
    const railMat = new THREE.MeshStandardMaterial({
      color: map.palette.isNight ? 0x00f5d4 : map.palette.rimColor,
      emissive: map.palette.isNight ? 0x00f5d4 : 0x000000,
      emissiveIntensity: map.palette.isNight ? 0.45 : 0,
      roughness: 0.45,
    });
    const halfW = map.width * 0.5;
    const halfD = map.depth * 0.5;
    const northRail = new THREE.Mesh(new THREE.BoxGeometry(map.width + 0.5, 0.42, 0.32), railMat);
    northRail.position.set(0, 0.16, -halfD - 0.12);
    const southRail = new THREE.Mesh(new THREE.BoxGeometry(map.width + 0.5, 0.28, 0.28), railMat);
    southRail.position.set(0, 0.08, halfD + 0.12);
    const westRail = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.42, map.depth + 0.5), railMat);
    westRail.position.set(-halfW - 0.12, 0.16, 0);
    const eastRail = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.42, map.depth + 0.5), railMat);
    eastRail.position.set(halfW + 0.12, 0.16, 0);
    world.add(northRail, southRail, westRail, eastRail);

    // 4. Multi-level Terraces + Ramps
    for (const t of map.terraces) {
      world.add(this.buildTerraceMesh(t, map));
    }

    // 5. Trampolines
    for (const tr of map.trampolines) {
      const rig = this.buildTrampolineMesh(tr);
      world.add(rig.group);
      this.trampolineRigs.set(tr.id, { pad: rig.pad, baseY: tr.baseY });
    }

    // 6. Puddles (Teluk Bajak Laut)
    for (const pud of map.puddles) {
      const pMesh = new THREE.Mesh(
        new THREE.CylinderGeometry(pud.radius, pud.radius * 1.03, 0.06, 24),
        new THREE.MeshStandardMaterial({
          color: 0x38bdf8,
          transparent: true,
          opacity: 0.72,
          roughness: 0.12,
          metalness: 0.25,
        }),
      );
      pMesh.position.set(pud.x, 0.03, pud.z);
      pMesh.receiveShadow = true;
      world.add(pMesh);
    }

    // 7. Pirate Cannons (Teluk Bajak Laut)
    for (const c of map.cannons) {
      const cRig = this.buildCannonMesh(c);
      world.add(cRig.root);
      this.cannonRigs.push({
        barrelGroup: cRig.barrelGroup,
        baseX: c.x,
        baseZ: c.z,
        dirX: c.dirX,
        dirZ: c.dirZ,
      });
    }

    // 8. Rotating Bumper Totems (Kuil Emas)
    for (const tot of map.totems) {
      const tBuilt = this.buildTotemMesh(tot);
      world.add(tBuilt.root);
      this.totemArmGroups.push(tBuilt.armGroup);
    }

    // 9. Golden Coin Fountains (Kuil Emas)
    for (const f of map.fountains) {
      const basin = new THREE.Mesh(
        new THREE.CylinderGeometry(1.1, 1.35, 0.45, 16),
        new THREE.MeshStandardMaterial({ color: 0xffd23f, metalness: 0.45, roughness: 0.3 }),
      );
      basin.position.set(f.x, f.baseY + 0.22, f.z);
      basin.castShadow = true;
      const glow = new THREE.Mesh(
        new THREE.CylinderGeometry(0.85, 0.85, 0.12, 16),
        new THREE.MeshBasicMaterial({ color: 0xfff3b0 }),
      );
      glow.position.set(f.x, f.baseY + 0.45, f.z);
      world.add(basin, glow);
    }

    // 10. Speed Booster Lanes (Kota Neon)
    for (const b of map.boosters) {
      const bMat = new THREE.MeshStandardMaterial({
        color: 0x00f5d4,
        emissive: 0x00f5d4,
        emissiveIntensity: 0.75,
        roughness: 0.2,
      });
      this.boosterMats.push(bMat);
      const pad = new THREE.Mesh(new THREE.BoxGeometry(b.w, 0.1, b.d), bMat);
      pad.position.set(b.x, b.baseY + 0.05, b.z);
      world.add(pad);

      // Chevron arrows along booster direction
      const arrowCount = 3;
      for (let k = -1; k <= 1; k += 1) {
        const chevron = new THREE.Mesh(
          new THREE.ConeGeometry(0.36, 0.65, 3),
          new THREE.MeshBasicMaterial({ color: 0xffd23f }),
        );
        chevron.rotation.z = b.dirX > 0 ? -Math.PI / 2 : Math.PI / 2;
        chevron.position.set(b.x + k * (b.w * 0.28), b.baseY + 0.15, b.z);
        world.add(chevron);
        void arrowCount;
      }
    }

    // 11. Team Vaults (mode 'tim-emas')
    if (state.mode === 'tim-emas') {
      world.add(this.buildVaultMesh(map.vaults.gold.x, map.vaults.gold.y, map.vaults.gold.z, map.vaults.gold.radius, 0xffd23f));
      world.add(this.buildVaultMesh(map.vaults.ruby.x, map.vaults.ruby.y, map.vaults.ruby.z, map.vaults.ruby.radius, 0xff4d6d));
    }

    // 12. Environmental Theme Props
    for (const prop of map.props) {
      world.add(this.buildPropMesh(prop));
    }

    // 13. Player Character Rigs
    for (const p of state.players) {
      const rig = this.buildHunterRig(p);
      world.add(rig.root);
      world.add(rig.groundShadow);
      this.hunterRigs.set(p.id, rig);
    }
  }

  private buildTerraceMesh(t: TerraceDef, map: RecehMapDef): THREE.Group {
    const g = new THREE.Group();
    const body = new THREE.Mesh(
      new THREE.BoxGeometry(t.w, t.h, t.d),
      new THREE.MeshStandardMaterial({
        color: t.color ?? map.palette.terraceColor,
        roughness: 0.65,
      }),
    );
    body.position.set(t.x, t.h * 0.5, t.z);
    body.castShadow = true;
    body.receiveShadow = true;
    g.add(body);

    const cap = new THREE.Mesh(
      new THREE.BoxGeometry(t.w + 0.14, 0.16, t.d + 0.14),
      new THREE.MeshStandardMaterial({
        color: t.topColor ?? map.palette.terraceTopColor,
        emissive: map.palette.isNight ? (t.topColor ?? 0xff2a85) : 0x000000,
        emissiveIntensity: map.palette.isNight ? 0.35 : 0,
        roughness: 0.42,
      }),
    );
    cap.position.set(t.x, t.h - 0.04, t.z);
    cap.receiveShadow = true;
    g.add(cap);

    if (t.hasRamp === 'south') {
      const rampW = Math.min(2.8, t.w * 0.48);
      const rampLen = 2.4;
      const diag = Math.hypot(rampLen, t.h);
      const angle = Math.atan2(t.h, rampLen);
      const ramp = new THREE.Mesh(
        new THREE.BoxGeometry(rampW, 0.22, diag),
        new THREE.MeshStandardMaterial({
          color: t.topColor ?? map.palette.terraceTopColor,
          roughness: 0.55,
        }),
      );
      ramp.position.set(t.x, t.h * 0.5 - 0.06, t.z + t.d * 0.5 + rampLen * 0.5);
      ramp.rotation.x = angle;
      ramp.receiveShadow = true;
      ramp.castShadow = true;
      g.add(ramp);
    }

    return g;
  }

  private buildTrampolineMesh(tr: TrampolineDef): { group: THREE.Group; pad: THREE.Mesh } {
    const group = new THREE.Group();
    group.position.set(tr.x, tr.baseY, tr.z);

    const rim = new THREE.Mesh(
      new THREE.CylinderGeometry(tr.radius, tr.radius * 1.08, 0.26, 20),
      new THREE.MeshStandardMaterial({ color: 0xffd23f, roughness: 0.4 }),
    );
    rim.position.y = 0.13;
    rim.castShadow = true;

    const pad = new THREE.Mesh(
      new THREE.CylinderGeometry(tr.radius * 0.82, tr.radius * 0.82, 0.18, 20),
      new THREE.MeshStandardMaterial({
        color: 0xff4d6d,
        emissive: 0xff4d6d,
        emissiveIntensity: 0.28,
        roughness: 0.35,
      }),
    );
    pad.position.y = 0.28;
    pad.castShadow = true;

    const star = new THREE.Mesh(
      new THREE.TorusGeometry(tr.radius * 0.45, 0.07, 8, 16),
      new THREE.MeshBasicMaterial({ color: 0xffffff }),
    );
    star.rotation.x = Math.PI / 2;
    star.position.y = 0.38;
    group.add(rim, pad, star);
    return { group, pad };
  }

  private buildCannonMesh(c: CannonDef): { root: THREE.Group; barrelGroup: THREE.Group } {
    const root = new THREE.Group();
    root.position.set(c.x, c.y, c.z);

    const base = new THREE.Mesh(
      new THREE.BoxGeometry(1.1, 0.65, 1.0),
      new THREE.MeshStandardMaterial({ color: 0x6b3e1f, roughness: 0.78 }),
    );
    base.position.y = 0.0;
    base.castShadow = true;
    root.add(base);

    const barrelGroup = new THREE.Group();
    barrelGroup.position.y = 0.42;
    barrelGroup.rotation.y = Math.atan2(c.dirX, c.dirZ);

    const barrel = new THREE.Mesh(
      new THREE.CylinderGeometry(0.28, 0.38, 1.55, 14),
      new THREE.MeshStandardMaterial({ color: 0x222630, metalness: 0.55, roughness: 0.4 }),
    );
    barrel.rotation.x = Math.PI / 2;
    barrel.position.z = 0.32;
    barrel.castShadow = true;

    const muzzle = new THREE.Mesh(
      new THREE.TorusGeometry(0.29, 0.07, 8, 14),
      new THREE.MeshStandardMaterial({ color: 0xffd23f, metalness: 0.6, roughness: 0.3 }),
    );
    muzzle.position.z = 1.08;

    barrelGroup.add(barrel, muzzle);
    root.add(barrelGroup);
    return { root, barrelGroup };
  }

  private buildTotemMesh(tot: TotemDef): { root: THREE.Group; armGroup: THREE.Group } {
    const root = new THREE.Group();
    root.position.set(tot.x, tot.baseY, tot.z);

    const pillar = new THREE.Mesh(
      new THREE.CylinderGeometry(tot.pillarRadius * 0.9, tot.pillarRadius, 2.35, 10),
      new THREE.MeshStandardMaterial({ color: 0x7a6539, roughness: 0.72 }),
    );
    pillar.position.y = 1.18;
    pillar.castShadow = true;

    const eyeMat = new THREE.MeshBasicMaterial({ color: 0x00f5d4 });
    const eyeL = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.14, 0.12), eyeMat);
    eyeL.position.set(-0.2, 1.85, tot.pillarRadius * 0.88);
    const eyeR = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.14, 0.12), eyeMat);
    eyeR.position.set(0.2, 1.85, tot.pillarRadius * 0.88);

    const armGroup = new THREE.Group();
    armGroup.position.y = tot.armHeight;

    const armBeam = new THREE.Mesh(
      new THREE.BoxGeometry(tot.armLength * 2, 0.38, 0.42),
      new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.45, metalness: 0.25 }),
    );
    armBeam.castShadow = true;

    const tipGeo = new THREE.SphereGeometry(0.32, 10, 10);
    const tipMat = new THREE.MeshStandardMaterial({ color: 0xff4d6d, emissive: 0xff4d6d, emissiveIntensity: 0.35 });
    const tipL = new THREE.Mesh(tipGeo, tipMat);
    tipL.position.x = -tot.armLength;
    const tipR = new THREE.Mesh(tipGeo, tipMat);
    tipR.position.x = tot.armLength;

    armGroup.add(armBeam, tipL, tipR);
    root.add(pillar, eyeL, eyeR, armGroup);
    return { root, armGroup };
  }

  private buildVaultMesh(x: number, y: number, z: number, radius: number, color: number): THREE.Group {
    const g = new THREE.Group();
    g.position.set(x, y, z);

    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(radius, 0.11, 8, 28),
      new THREE.MeshStandardMaterial({
        color,
        emissive: color,
        emissiveIntensity: 0.45,
        roughness: 0.3,
      }),
    );
    ring.rotation.x = Math.PI / 2;
    ring.position.y = 0.08;

    const safe = new THREE.Mesh(
      new THREE.BoxGeometry(1.15, 1.15, 0.95),
      new THREE.MeshStandardMaterial({ color, metalness: 0.55, roughness: 0.3 }),
    );
    safe.position.set(0, 0.6, -radius * 0.65);
    safe.castShadow = true;

    const wheel = new THREE.Mesh(
      new THREE.TorusGeometry(0.24, 0.05, 8, 12),
      new THREE.MeshStandardMaterial({ color: 0x1e2230, metalness: 0.7 }),
    );
    wheel.position.set(0, 0.6, -radius * 0.65 + 0.5);

    g.add(ring, safe, wheel);
    return g;
  }

  private buildPropMesh(prop: MapPropDef): THREE.Group {
    const g = new THREE.Group();
    const s = prop.scale ?? 1;
    g.position.set(prop.x, prop.y ?? 0, prop.z);
    g.scale.setScalar(s);
    if (prop.rotY) g.rotation.y = prop.rotY;

    if (prop.kind === 'palm') {
      const trunk = new THREE.Mesh(
        new THREE.CylinderGeometry(0.18, 0.32, 3.6, 8),
        new THREE.MeshStandardMaterial({ color: 0x8d5b3e, roughness: 0.85 }),
      );
      trunk.position.y = 1.8;
      trunk.rotation.z = 0.12;
      trunk.castShadow = true;
      g.add(trunk);

      const leafMat = new THREE.MeshStandardMaterial({ color: 0x2ec4b6, roughness: 0.6 });
      for (let i = 0; i < 5; i += 1) {
        const a = (i / 5) * Math.PI * 2;
        const leaf = new THREE.Mesh(new THREE.ConeGeometry(0.55, 2.0, 5), leafMat);
        leaf.position.set(Math.cos(a) * 0.75 + 0.2, 3.55, Math.sin(a) * 0.75);
        leaf.rotation.z = -Math.cos(a) * 1.1;
        leaf.rotation.x = Math.sin(a) * 1.1;
        g.add(leaf);
      }
    } else if (prop.kind === 'stall') {
      const counter = new THREE.Mesh(
        new THREE.BoxGeometry(2.4, 1.0, 1.2),
        new THREE.MeshStandardMaterial({ color: 0x9c6644, roughness: 0.8 }),
      );
      counter.position.y = 0.5;
      const roof = new THREE.Mesh(
        new THREE.ConeGeometry(1.85, 1.1, 4),
        new THREE.MeshStandardMaterial({ color: prop.color ?? 0xff6b4a, roughness: 0.55 }),
      );
      roof.position.y = 2.15;
      roof.rotation.y = Math.PI / 4;
      g.add(counter, roof);
    } else if (prop.kind === 'arch') {
      const colMat = new THREE.MeshStandardMaterial({ color: prop.color ?? 0xff6b4a, roughness: 0.45 });
      const left = new THREE.Mesh(new THREE.BoxGeometry(0.65, 3.8, 0.65), colMat);
      left.position.set(-2.6, 1.9, 0);
      const right = new THREE.Mesh(new THREE.BoxGeometry(0.65, 3.8, 0.65), colMat);
      right.position.set(2.6, 1.9, 0);
      const top = new THREE.Mesh(
        new THREE.BoxGeometry(6.4, 0.75, 0.85),
        new THREE.MeshStandardMaterial({ color: 0xffd23f, roughness: 0.35 }),
      );
      top.position.set(0, 3.85, 0);
      g.add(left, right, top);
    } else if (prop.kind === 'mast') {
      const pole = new THREE.Mesh(
        new THREE.CylinderGeometry(0.22, 0.28, 6.2, 10),
        new THREE.MeshStandardMaterial({ color: 0x5c361c, roughness: 0.8 }),
      );
      pole.position.y = 3.1;
      const sail = new THREE.Mesh(
        new THREE.BoxGeometry(4.2, 2.8, 0.14),
        new THREE.MeshStandardMaterial({ color: 0xfef3c7, roughness: 0.7 }),
      );
      sail.position.set(0, 4.0, 0.2);
      const flag = new THREE.Mesh(
        new THREE.BoxGeometry(1.5, 0.85, 0.1),
        new THREE.MeshStandardMaterial({ color: 0x18181b, roughness: 0.6 }),
      );
      flag.position.set(0.8, 5.9, 0);
      g.add(pole, sail, flag);
    } else if (prop.kind === 'barrel') {
      const b = new THREE.Mesh(
        new THREE.CylinderGeometry(0.48, 0.46, 0.95, 10),
        new THREE.MeshStandardMaterial({ color: 0x8d5b4c, roughness: 0.78 }),
      );
      b.position.y = 0.48;
      g.add(b);
    } else if (prop.kind === 'pillar') {
      const p = new THREE.Mesh(
        new THREE.BoxGeometry(1.1, 4.0, 1.1),
        new THREE.MeshStandardMaterial({ color: 0x8f7748, roughness: 0.75 }),
      );
      p.position.y = 2.0;
      const cap = new THREE.Mesh(
        new THREE.BoxGeometry(1.4, 0.35, 1.4),
        new THREE.MeshStandardMaterial({ color: 0xffd23f, roughness: 0.4 }),
      );
      cap.position.y = 4.1;
      g.add(p, cap);
    } else if (prop.kind === 'torch' || prop.kind === 'lantern') {
      const post = new THREE.Mesh(
        new THREE.CylinderGeometry(0.1, 0.14, 1.9, 8),
        new THREE.MeshStandardMaterial({ color: 0x3b2f2f, roughness: 0.7 }),
      );
      post.position.y = 0.95;
      const flame = new THREE.Mesh(
        new THREE.SphereGeometry(0.28, 10, 10),
        new THREE.MeshBasicMaterial({ color: prop.color ?? 0xffd23f }),
      );
      flame.position.y = 2.05;
      g.add(post, flame);
    } else if (prop.kind === 'neon_tower') {
      const body = new THREE.Mesh(
        new THREE.BoxGeometry(1.8, 6.2, 1.8),
        new THREE.MeshStandardMaterial({ color: 0x1e1642, roughness: 0.4, metalness: 0.4 }),
      );
      body.position.y = 3.1;
      const strip = new THREE.Mesh(
        new THREE.BoxGeometry(1.92, 0.25, 1.92),
        new THREE.MeshBasicMaterial({ color: prop.color ?? 0x00f5d4 }),
      );
      strip.position.y = 5.4;
      const strip2 = strip.clone();
      strip2.position.y = 3.4;
      g.add(body, strip, strip2);
    }

    return g;
  }

  // -------------------------------------------------------------------------
  // 3D Character Rig (Treasure Hunter + Growing Coin Backpack + 6 Expressions)
  // -------------------------------------------------------------------------

  private buildHunterRig(p: RecehPlayer): HunterRig {
    const root = new THREE.Group();
    const bodyGroup = new THREE.Group();
    root.add(bodyGroup);

    const playerColor = new THREE.Color(p.color || '#FFD23F');
    const bodyMat = new THREE.MeshStandardMaterial({
      color: playerColor,
      roughness: 0.35,
      metalness: 0.08,
    });

    // Chubby stylized capsule torso+head
    const bodyMesh = new THREE.Mesh(new THREE.CapsuleGeometry(0.46, 0.42, 8, 16), bodyMat);
    bodyMesh.position.y = 0.72;
    bodyMesh.castShadow = true;
    bodyGroup.add(bodyMesh);

    // Team bandana / explorer hat rim
    const hatColor =
      p.team === 'gold' ? 0xffd23f : p.team === 'ruby' ? 0xff4d6d : 0x222630;
    const hatRim = new THREE.Mesh(
      new THREE.CylinderGeometry(0.56, 0.56, 0.09, 16),
      new THREE.MeshStandardMaterial({ color: hatColor, roughness: 0.55 }),
    );
    hatRim.position.y = 1.2;
    const hatTop = new THREE.Mesh(
      new THREE.CylinderGeometry(0.32, 0.42, 0.26, 14),
      new THREE.MeshStandardMaterial({ color: hatColor, roughness: 0.55 }),
    );
    hatTop.position.y = 1.35;
    bodyGroup.add(hatRim, hatTop);

    // Dynamic 2D Expression Decal on front of face
    const faceCanvas = document.createElement('canvas');
    faceCanvas.width = 128;
    faceCanvas.height = 128;
    drawHunterFace(faceCanvas, 'cheerful');
    const faceTex = new THREE.CanvasTexture(faceCanvas);
    faceTex.colorSpace = THREE.SRGBColorSpace;
    const facePlate = new THREE.Mesh(
      new THREE.PlaneGeometry(0.68, 0.68),
      new THREE.MeshBasicMaterial({ map: faceTex, transparent: true, depthWrite: false }),
    );
    facePlate.position.set(0, 0.84, 0.465);
    bodyGroup.add(facePlate);

    // Feet & Arms
    const limbMat = new THREE.MeshStandardMaterial({ color: 0x222630, roughness: 0.65 });
    const leftFoot = new THREE.Mesh(new THREE.SphereGeometry(0.18, 10, 10), limbMat);
    leftFoot.position.set(-0.22, 0.18, 0);
    leftFoot.castShadow = true;
    const rightFoot = new THREE.Mesh(new THREE.SphereGeometry(0.18, 10, 10), limbMat);
    rightFoot.position.set(0.22, 0.18, 0);
    rightFoot.castShadow = true;

    const leftArm = new THREE.Mesh(new THREE.CapsuleGeometry(0.11, 0.24, 6, 8), bodyMat);
    leftArm.position.set(-0.54, 0.68, 0.06);
    leftArm.rotation.z = 0.4;
    const rightArm = new THREE.Mesh(new THREE.CapsuleGeometry(0.11, 0.24, 6, 8), bodyMat);
    rightArm.position.set(0.54, 0.68, 0.06);
    rightArm.rotation.z = -0.4;
    bodyGroup.add(leftFoot, rightFoot, leftArm, rightArm);

    // Growing Coin Backpack on player's back!
    const backpackGroup = new THREE.Group();
    backpackGroup.position.set(0, 0.72, -0.48);
    const bagMesh = new THREE.Mesh(
      new THREE.BoxGeometry(0.58, 0.64, 0.36),
      new THREE.MeshStandardMaterial({ color: 0x8d5524, roughness: 0.7 }),
    );
    bagMesh.castShadow = true;
    const strap = new THREE.Mesh(
      new THREE.BoxGeometry(0.62, 0.12, 0.38),
      new THREE.MeshStandardMaterial({ color: 0xffd23f, metalness: 0.4 }),
    );
    strap.position.y = 0.1;
    const backpackCoinMound = new THREE.Mesh(
      new THREE.SphereGeometry(0.28, 10, 10),
      new THREE.MeshStandardMaterial({
        color: 0xffd23f,
        emissive: 0xffb703,
        emissiveIntensity: 0.35,
        metalness: 0.6,
        roughness: 0.25,
      }),
    );
    backpackCoinMound.position.set(0, 0.34, 0);
    backpackCoinMound.scale.set(1.1, 0.65, 0.85);
    backpackCoinMound.visible = false;
    backpackGroup.add(bagMesh, strap, backpackCoinMound);
    bodyGroup.add(backpackGroup);

    // Leader Crown (visible when player is #1!)
    const crownMesh = new THREE.Group();
    crownMesh.position.y = 1.62;
    const crownBand = new THREE.Mesh(
      new THREE.CylinderGeometry(0.26, 0.22, 0.2, 8),
      new THREE.MeshStandardMaterial({
        color: 0xffd23f,
        emissive: 0xffb703,
        emissiveIntensity: 0.35,
        metalness: 0.6,
        roughness: 0.2,
      }),
    );
    crownMesh.add(crownBand);
    crownMesh.visible = false;
    bodyGroup.add(crownMesh);

    // Magnet Aura Ring
    const magnetRing = new THREE.Mesh(
      new THREE.TorusGeometry(1.05, 0.07, 8, 28),
      new THREE.MeshBasicMaterial({ color: 0xb5179e, transparent: true, opacity: 0.82 }),
    );
    magnetRing.rotation.x = Math.PI / 2;
    magnetRing.position.y = 0.65;
    magnetRing.visible = false;
    root.add(magnetRing);

    // Golden Shield Dome
    const shieldDome = new THREE.Mesh(
      new THREE.SphereGeometry(0.92, 18, 16),
      new THREE.MeshStandardMaterial({
        color: 0xffd23f,
        emissive: 0xffd23f,
        emissiveIntensity: 0.4,
        transparent: true,
        opacity: 0.34,
        roughness: 0.1,
      }),
    );
    shieldDome.position.y = 0.78;
    shieldDome.visible = false;
    root.add(shieldDome);

    // Dash Trail Cone
    const dashTrail = new THREE.Mesh(
      new THREE.ConeGeometry(0.45, 1.35, 10),
      new THREE.MeshBasicMaterial({ color: 0xffea00, transparent: true, opacity: 0.72 }),
    );
    dashTrail.rotation.x = -Math.PI / 2;
    dashTrail.position.set(0, 0.65, -0.95);
    dashTrail.visible = false;
    bodyGroup.add(dashTrail);

    // Ground drop shadow disc (crucial for reading 3D jump height!)
    const groundShadow = new THREE.Mesh(
      new THREE.CircleGeometry(0.56, 18),
      new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.36, depthWrite: false }),
    );
    groundShadow.rotation.x = -Math.PI / 2;
    groundShadow.position.y = 0.03;

    return {
      root,
      bodyGroup,
      bodyMesh,
      bodyMat,
      leftFoot,
      rightFoot,
      leftArm,
      rightArm,
      backpackGroup,
      backpackCoinMound,
      crownMesh,
      magnetRing,
      shieldDome,
      dashTrail,
      groundShadow,
      faceCanvas,
      faceTex,
      lastMood: 'cheerful',
      walkPhase: 0,
    };
  }

  // -------------------------------------------------------------------------
  // Dynamic 3D Entity Builders (Coins, Parachute Crates, Rolling Bombs, Powerups)
  // -------------------------------------------------------------------------

  private buildCoinRig(coin: CoinEntity): CoinRig {
    const root = new THREE.Group();
    const spinGroup = new THREE.Group();
    root.add(spinGroup);

    if (coin.kind === 'diamond') {
      const gem = new THREE.Mesh(
        new THREE.OctahedronGeometry(coin.radius * 0.92, 0),
        new THREE.MeshStandardMaterial({
          color: 0x00f5d4,
          emissive: 0x00b4d8,
          emissiveIntensity: 0.45,
          metalness: 0.35,
          roughness: 0.12,
        }),
      );
      gem.castShadow = true;
      spinGroup.add(gem);
    } else if (coin.kind === 'crown') {
      const base = new THREE.Mesh(
        new THREE.CylinderGeometry(0.42, 0.34, 0.38, 8),
        new THREE.MeshStandardMaterial({
          color: 0xffd23f,
          emissive: 0xff9f1c,
          emissiveIntensity: 0.45,
          metalness: 0.72,
          roughness: 0.2,
        }),
      );
      const jewel = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.16, 0),
        new THREE.MeshBasicMaterial({ color: 0xff2a85 }),
      );
      jewel.position.set(0, 0.22, 0);
      base.castShadow = true;
      spinGroup.add(base, jewel);
    } else {
      const isGold = coin.kind === 'gold';
      const disc = new THREE.Mesh(
        new THREE.CylinderGeometry(coin.radius, coin.radius, 0.14, 16),
        new THREE.MeshStandardMaterial({
          color: isGold ? 0xffd23f : 0xe2e8f0,
          emissive: isGold ? 0xff9f1c : 0x64748b,
          emissiveIntensity: isGold ? 0.32 : 0.15,
          metalness: 0.75,
          roughness: 0.22,
        }),
      );
      disc.rotation.x = Math.PI / 2;
      disc.castShadow = true;
      spinGroup.add(disc);
    }

    const shadow = new THREE.Mesh(
      new THREE.CircleGeometry(coin.radius * 0.85, 12),
      new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.26, depthWrite: false }),
    );
    shadow.rotation.x = -Math.PI / 2;

    return { root, spinGroup, shadow };
  }

  private buildCrateRig(crate: CrateEntity): CrateRig {
    const root = new THREE.Group();
    const boxGroup = new THREE.Group();
    root.add(boxGroup);

    const size = crate.giant ? 1.55 : 1.22;
    const boxMat = new THREE.MeshStandardMaterial({
      color: crate.giant ? 0x9a3412 : 0xb07d4f,
      roughness: 0.65,
    });
    const box = new THREE.Mesh(new THREE.BoxGeometry(size, size, size), boxMat);
    box.position.y = size * 0.5;
    box.castShadow = true;
    box.receiveShadow = true;

    const bandMat = new THREE.MeshStandardMaterial({
      color: crate.giant ? 0xffd23f : 0xfbbf24,
      metalness: 0.6,
      roughness: 0.28,
    });
    const bandH = new THREE.Mesh(new THREE.BoxGeometry(size + 0.08, 0.18, size + 0.08), bandMat);
    bandH.position.y = size * 0.52;
    const bandV = new THREE.Mesh(new THREE.BoxGeometry(0.18, size + 0.08, size + 0.08), bandMat);
    bandV.position.y = size * 0.5;
    boxGroup.add(box, bandH, bandV);

    // Parachute canopy while falling
    const chuteGroup = new THREE.Group();
    chuteGroup.position.y = size + 0.1;
    const canopy = new THREE.Mesh(
      new THREE.SphereGeometry(size * 0.88, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.5),
      new THREE.MeshStandardMaterial({
        color: crate.giant ? 0xff2a85 : 0xff6b4a,
        side: THREE.DoubleSide,
        roughness: 0.55,
      }),
    );
    canopy.position.y = 1.2;
    const ropeMat = new THREE.MeshBasicMaterial({ color: 0xfef3c7 });
    for (const [rx, rz] of [
      [-0.45, -0.45],
      [0.45, -0.45],
      [-0.45, 0.45],
      [0.45, 0.45],
    ]) {
      const rope = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 1.3, 4), ropeMat);
      rope.position.set((rx ?? 0) * 0.9, 0.65, (rz ?? 0) * 0.9);
      chuteGroup.add(rope);
    }
    chuteGroup.add(canopy);
    root.add(chuteGroup);

    // Pulsing landing target ring
    const targetRing = new THREE.Mesh(
      new THREE.RingGeometry(size * 0.52, size * 0.82, 24),
      new THREE.MeshBasicMaterial({
        color: crate.giant ? 0xff2a85 : 0xffd23f,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.78,
      }),
    );
    targetRing.rotation.x = -Math.PI / 2;
    targetRing.position.set(crate.x, crate.targetY + 0.05, crate.z);

    return { root, boxGroup, chuteGroup, targetRing, boxMat };
  }

  private buildBombRig(bomb: BombEntity): BombRig {
    const root = new THREE.Group();
    const sphereGroup = new THREE.Group();
    sphereGroup.position.y = bomb.radius;
    root.add(sphereGroup);

    const bodyMat = new THREE.MeshStandardMaterial({
      color: 0x1e1e26,
      metalness: 0.45,
      roughness: 0.35,
    });
    const sphere = new THREE.Mesh(new THREE.SphereGeometry(bomb.radius, 16, 14), bodyMat);
    sphere.castShadow = true;

    const collar = new THREE.Mesh(
      new THREE.CylinderGeometry(0.18, 0.22, 0.2, 10),
      new THREE.MeshStandardMaterial({ color: 0x52525b, metalness: 0.6 }),
    );
    collar.position.y = bomb.radius * 0.95;

    const fuse = new THREE.Mesh(
      new THREE.CylinderGeometry(0.05, 0.05, 0.36, 6),
      new THREE.MeshStandardMaterial({ color: 0xd4a373 }),
    );
    fuse.position.set(0.08, bomb.radius + 0.2, 0);
    fuse.rotation.z = -0.35;

    const sparkMesh = new THREE.Mesh(
      new THREE.SphereGeometry(0.16, 8, 8),
      new THREE.MeshBasicMaterial({ color: 0xffd23f }),
    );
    sparkMesh.position.set(0.16, bomb.radius + 0.38, 0);
    sphereGroup.add(sphere, collar, fuse, sparkMesh);

    const dangerRing = new THREE.Mesh(
      new THREE.RingGeometry(0.45, 0.65, 22),
      new THREE.MeshBasicMaterial({
        color: 0xff4d6d,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.55,
      }),
    );
    dangerRing.rotation.x = -Math.PI / 2;

    return { root, sphereGroup, bodyMat, sparkMesh, dangerRing };
  }

  private buildPowerupMesh(pw: PowerupEntity): THREE.Group {
    const g = new THREE.Group();
    if (pw.kind === 'magnet') {
      const matRed = new THREE.MeshStandardMaterial({
        color: 0xef4444,
        emissive: 0xef4444,
        emissiveIntensity: 0.35,
        metalness: 0.3,
      });
      const matTip = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.8, roughness: 0.2 });
      const arch = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.11, 8, 16, Math.PI), matRed);
      const legL = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.3, 8), matTip);
      legL.position.set(-0.32, -0.15, 0);
      const legR = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.3, 8), matTip);
      legR.position.set(0.32, -0.15, 0);
      g.add(arch, legL, legR);
    } else {
      const shield = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.48, 1),
        new THREE.MeshStandardMaterial({
          color: 0xffd23f,
          emissive: 0xffb703,
          emissiveIntensity: 0.5,
          metalness: 0.65,
          roughness: 0.2,
        }),
      );
      g.add(shield);
    }

    const halo = new THREE.Mesh(
      new THREE.TorusGeometry(0.66, 0.045, 8, 22),
      new THREE.MeshBasicMaterial({ color: pw.kind === 'magnet' ? 0xc084fc : 0xffd23f }),
    );
    halo.rotation.x = Math.PI / 2;
    g.add(halo);
    return g;
  }

  // -------------------------------------------------------------------------
  // Main Frame Render Loop
  // -------------------------------------------------------------------------

  render(state: RecehState, dt: number, reduceMotion = false): void {
    this.renderTime += dt;
    this.updateHudDom(state);

    if (!this.renderer || !this.scene || !this.camera) return;

    if (this.activeMapId !== state.map.id || this.activeMode !== state.mode) {
      this.buildMapScene(state);
    }

    const world = this.worldGroup;
    if (!world) return;

    const t = this.renderTime;

    // Gentle water wave & Fever golden pulse
    if (this.waterMesh && !reduceMotion) {
      this.waterMesh.position.y = -1.35 + Math.sin(t * 2.1) * 0.08;
    }
    if (this.feverLight) {
      this.feverLight.intensity = state.isFever ? 1.8 + Math.sin(t * 10) * 0.85 : 0;
    }
    if (this.sunLight) {
      this.sunLight.color.setHex(state.isFever ? 0xffe066 : state.map.palette.sunColor);
    }
    for (const bm of this.boosterMats) {
      bm.emissiveIntensity = 0.55 + Math.sin(t * 8) * 0.3;
    }

    // Update Totem rotation (Kuil Emas)
    for (let i = 0; i < this.totemArmGroups.length; i += 1) {
      const grp = this.totemArmGroups[i];
      if (grp) grp.rotation.y = -(state.totemAngles[i] ?? 0);
    }

    // Update Cannon recoil (Teluk Bajak Laut)
    for (let i = 0; i < this.cannonRigs.length; i += 1) {
      const rig = this.cannonRigs[i];
      const recoil = state.cannonRecoilTimers[i] ?? 0;
      if (rig) {
        const kick = recoil > 0 ? Math.sin((recoil / 0.35) * Math.PI) * 0.38 : 0;
        rig.barrelGroup.position.z = -kick;
      }
    }

    // Update Trampoline bounce squash/stretch
    for (const [id, trig] of this.trampolineRigs.entries()) {
      const timer = state.trampolineBounceTimers[id] ?? 0;
      const bounce = timer > 0 ? Math.sin((timer / 0.35) * Math.PI) * 0.34 : 0;
      trig.pad.position.y = 0.28 + bounce;
      trig.pad.scale.set(1 + bounce * 0.35, 1 + bounce * 0.6, 1 + bounce * 0.35);
    }

    // Sync Players
    const standings = computeRecehResults(state);
    const leaderId = standings[0] && standings[0].score > 0 ? standings[0].playerId : null;

    let avgX = 0;
    let avgZ = 0;
    for (const p of state.players) {
      avgX += p.x;
      avgZ += p.z;
      let rig = this.hunterRigs.get(p.id);
      if (!rig) {
        rig = this.buildHunterRig(p);
        world.add(rig.root);
        world.add(rig.groundShadow);
        this.hunterRigs.set(p.id, rig);
      }

      rig.root.position.set(p.x, p.y, p.z);
      const yaw = Math.atan2(p.fx, p.fz);
      rig.bodyGroup.rotation.y = yaw;

      // Run / jump / dash animation
      const speed = Math.hypot(p.vx, p.vz);
      if (p.grounded && speed > 0.35) {
        rig.walkPhase += dt * (speed * 2.1);
      }
      const swing = p.grounded && speed > 0.35 ? Math.sin(rig.walkPhase) * 0.22 : 0;
      rig.leftFoot.position.z = swing;
      rig.rightFoot.position.z = -swing;
      rig.leftArm.rotation.x = -swing * 2.2;
      rig.rightArm.rotation.x = swing * 2.2;

      // Dash lean & squash-stretch
      if (p.dashTimer > 0) {
        rig.bodyGroup.rotation.x = 0.35;
        rig.bodyGroup.scale.set(0.92, 0.92, 1.24);
      } else if (!p.grounded) {
        rig.bodyGroup.rotation.x = 0;
        rig.bodyGroup.scale.set(0.92, 1.14, 0.92);
      } else {
        rig.bodyGroup.rotation.x = 0;
        const bob = speed > 0.35 && !reduceMotion ? Math.abs(Math.sin(rig.walkPhase)) * 0.08 : 0;
        rig.bodyGroup.position.y = bob;
        rig.bodyGroup.scale.set(1, 1, 1);
      }

      // Hit flash / stun wobble
      if (p.hitFlashTimer > 0) {
        rig.bodyMat.emissive.setHex(0xffffff);
        rig.bodyMat.emissiveIntensity = 0.7;
      } else if (p.invulnTimer > 0 && Math.floor(t * 16) % 2 === 0) {
        rig.bodyMat.emissive.setHex(0xffd23f);
        rig.bodyMat.emissiveIntensity = 0.3;
      } else {
        rig.bodyMat.emissive.setHex(0x000000);
        rig.bodyMat.emissiveIntensity = 0;
      }
      rig.bodyGroup.rotation.z = p.stunTimer > 0 && !reduceMotion ? Math.sin(t * 28) * 0.25 : 0;

      // Growing Coin Backpack based on carried coins!
      const bagScale = 0.78 + Math.min(0.85, p.coins * 0.032);
      rig.backpackGroup.scale.set(bagScale, bagScale, bagScale);
      rig.backpackCoinMound.visible = p.coins >= 3;

      // Leader Crown & Powerup visuals
      rig.crownMesh.visible = p.id === leaderId;
      if (rig.crownMesh.visible) rig.crownMesh.rotation.y = t * 2.6;
      rig.magnetRing.visible = p.magnetTimer > 0;
      if (rig.magnetRing.visible) {
        rig.magnetRing.rotation.z = t * 5.2;
        const ms = 0.95 + Math.sin(t * 9) * 0.14;
        rig.magnetRing.scale.set(ms, ms, 1);
      }
      rig.shieldDome.visible = p.shieldTimer > 0;
      rig.dashTrail.visible = p.dashTimer > 0;

      // Ground shadow projected directly onto terrain beneath player
      const floorBelow = sampleTerrainHeight(state.map, p.x, p.z, p.y + 0.35);
      const heightAbove = Math.max(0, p.y - floorBelow);
      const shadowScale = Math.max(0.35, 1 - heightAbove * 0.11);
      rig.groundShadow.position.set(p.x, floorBelow + 0.04, p.z);
      rig.groundShadow.scale.setScalar(shadowScale);

      // Dynamic 6-mood facial expression texture update
      if (rig.lastMood !== p.mood) {
        rig.lastMood = p.mood;
        drawHunterFace(rig.faceCanvas, p.mood);
        rig.faceTex.needsUpdate = true;
      }
    }

    // Sync Coins
    const activeCoinIds = new Set<number>();
    for (const coin of state.coins) {
      activeCoinIds.add(coin.id);
      let rig = this.coinRigs.get(coin.id);
      if (!rig) {
        rig = this.buildCoinRig(coin);
        world.add(rig.root);
        world.add(rig.shadow);
        this.coinRigs.set(coin.id, rig);
      }
      const bob = reduceMotion ? 0 : Math.sin(t * 4.8 + coin.id) * 0.12;
      const pop = Math.min(1, 0.3 + coin.age * 5);
      rig.root.position.set(coin.x, coin.y + bob, coin.z);
      rig.spinGroup.rotation.y = t * (state.isFever ? 5.8 : 3.4) + coin.id;
      rig.spinGroup.scale.setScalar(pop * (state.isFever ? 1.14 : 1.0));

      const floorY = sampleTerrainHeight(state.map, coin.x, coin.z, coin.y + 0.35);
      rig.shadow.position.set(coin.x, floorY + 0.03, coin.z);
    }
    for (const [id, rig] of this.coinRigs.entries()) {
      if (!activeCoinIds.has(id)) {
        world.remove(rig.root);
        world.remove(rig.shadow);
        disposeObject3D(rig.root);
        disposeObject3D(rig.shadow);
        this.coinRigs.delete(id);
      }
    }

    // Sync Falling / Landed Crates
    const activeCrateIds = new Set<number>();
    for (const crate of state.crates) {
      activeCrateIds.add(crate.id);
      let rig = this.crateRigs.get(crate.id);
      if (!rig) {
        rig = this.buildCrateRig(crate);
        world.add(rig.root);
        world.add(rig.targetRing);
        this.crateRigs.set(crate.id, rig);
      }
      rig.root.position.set(crate.x, crate.y, crate.z);
      rig.chuteGroup.visible = crate.falling;
      rig.targetRing.visible = crate.falling;
      if (crate.falling) {
        rig.root.rotation.z = Math.sin(t * 4 + crate.id) * 0.14;
        const pulse = 0.88 + Math.sin(t * 10) * 0.18;
        rig.targetRing.scale.setScalar(pulse);
      } else {
        rig.root.rotation.z = crate.hitFlashTimer > 0 ? Math.sin(t * 40) * 0.18 : 0;
      }
      rig.boxMat.emissive.setHex(crate.hitFlashTimer > 0 ? 0xffd23f : 0x000000);
      rig.boxMat.emissiveIntensity = crate.hitFlashTimer > 0 ? 0.6 : 0;
    }
    for (const [id, rig] of this.crateRigs.entries()) {
      if (!activeCrateIds.has(id)) {
        world.remove(rig.root);
        world.remove(rig.targetRing);
        disposeObject3D(rig.root);
        disposeObject3D(rig.targetRing);
        this.crateRigs.delete(id);
      }
    }

    // Sync Rolling Bombs
    const activeBombIds = new Set<number>();
    for (const bomb of state.bombs) {
      activeBombIds.add(bomb.id);
      let rig = this.bombRigs.get(bomb.id);
      if (!rig) {
        rig = this.buildBombRig(bomb);
        world.add(rig.root);
        world.add(rig.dangerRing);
        this.bombRigs.set(bomb.id, rig);
      }
      rig.root.position.set(bomb.x, bomb.y, bomb.z);
      // Roll rotation matching velocity
      rig.sphereGroup.rotation.x += bomb.vz * dt * 1.4;
      rig.sphereGroup.rotation.z -= bomb.vx * dt * 1.4;

      const remaining = bomb.lifetime - bomb.age;
      const blinking = remaining <= state.config.bombBlinkWarningSec;
      const redFlash = blinking && Math.floor(t * 14) % 2 === 0;
      rig.bodyMat.color.setHex(redFlash ? 0xff3b30 : 0x1e1e26);
      rig.bodyMat.emissive.setHex(redFlash ? 0xff3b30 : 0x000000);
      rig.bodyMat.emissiveIntensity = redFlash ? 0.65 : 0;
      const pulse = blinking ? 1.0 + Math.sin(t * 24) * 0.14 : 1.0;
      rig.sphereGroup.scale.setScalar(pulse);
      rig.sparkMesh.scale.setScalar(0.85 + Math.sin(t * 26 + bomb.id) * 0.45);

      const floorY = sampleTerrainHeight(state.map, bomb.x, bomb.z, bomb.y + 0.35);
      rig.dangerRing.position.set(bomb.x, floorY + 0.05, bomb.z);
      const ringScale = blinking ? 2.6 + Math.sin(t * 18) * 0.3 : 1.3;
      rig.dangerRing.scale.setScalar(ringScale);
    }
    for (const [id, rig] of this.bombRigs.entries()) {
      if (!activeBombIds.has(id)) {
        world.remove(rig.root);
        world.remove(rig.dangerRing);
        disposeObject3D(rig.root);
        disposeObject3D(rig.dangerRing);
        this.bombRigs.delete(id);
      }
    }

    // Sync Power-ups
    const activePwIds = new Set<number>();
    for (const pw of state.powerups) {
      activePwIds.add(pw.id);
      let mesh = this.powerupMeshes.get(pw.id);
      if (!mesh) {
        mesh = this.buildPowerupMesh(pw);
        world.add(mesh);
        this.powerupMeshes.set(pw.id, mesh);
      }
      mesh.position.set(pw.x, pw.y + Math.sin(t * 4.5 + pw.id) * 0.18, pw.z);
      mesh.rotation.y = t * 2.5;
    }
    for (const [id, mesh] of this.powerupMeshes.entries()) {
      if (!activePwIds.has(id)) {
        world.remove(mesh);
        disposeObject3D(mesh);
        this.powerupMeshes.delete(id);
      }
    }

    // Sync Shockwaves
    const activeSwIds = new Set<number>();
    for (const sw of state.shockwaves) {
      activeSwIds.add(sw.id);
      let mesh = this.shockwaveMeshes.get(sw.id);
      if (!mesh) {
        mesh = new THREE.Mesh(
          new THREE.RingGeometry(0.75, 1.0, 28),
          new THREE.MeshBasicMaterial({
            color: sw.color,
            side: THREE.DoubleSide,
            transparent: true,
            opacity: 0.85,
          }),
        );
        mesh.rotation.x = -Math.PI / 2;
        world.add(mesh);
        this.shockwaveMeshes.set(sw.id, mesh);
      }
      mesh.position.set(sw.x, sw.y, sw.z);
      mesh.scale.setScalar(sw.radius);
      const mat = mesh.material as THREE.MeshBasicMaterial;
      mat.opacity = Math.max(0, (1 - sw.age / sw.maxAge) * 0.85);
    }
    for (const [id, mesh] of this.shockwaveMeshes.entries()) {
      if (!activeSwIds.has(id)) {
        world.remove(mesh);
        disposeObject3D(mesh);
        this.shockwaveMeshes.delete(id);
      }
    }

    // Step 3D Particles
    for (let i = this.particles.length - 1; i >= 0; i -= 1) {
      const p = this.particles[i]!;
      p.life += dt;
      if (p.life >= p.maxLife) {
        world.remove(p.mesh);
        disposeObject3D(p.mesh);
        this.particles.splice(i, 1);
        continue;
      }
      p.vy -= p.gravity * dt;
      p.mesh.position.x += p.vx * dt;
      p.mesh.position.y += p.vy * dt;
      p.mesh.position.z += p.vz * dt;
      p.mesh.rotation.x += p.rotSpeed * dt;
      p.mesh.rotation.y += p.rotSpeed * dt;
      const scale = Math.max(0.05, 1 - p.life / p.maxLife);
      p.mesh.scale.setScalar(scale);
    }

    // Dynamic 3/4 Camera subtly following action center + camera shake
    const count = Math.max(1, state.players.length);
    const focusX = (avgX / count) * 0.22;
    const focusZ = (avgZ / count) * 0.18;
    const shakeX =
      state.shakeIntensity > 0 && !reduceMotion
        ? (Math.random() - 0.5) * state.shakeIntensity * 1.4
        : 0;
    const shakeY =
      state.shakeIntensity > 0 && !reduceMotion
        ? (Math.random() - 0.5) * state.shakeIntensity * 1.1
        : 0;

    const mapScale = state.map.width > 24.5 ? 1.07 : 1.0;
    this.camLookTarget.lerp(new THREE.Vector3(focusX, 0.5, focusZ + 0.4), Math.min(1, dt * 5));
    this.camera.position.set(
      this.camLookTarget.x * 0.65 + shakeX,
      17.4 * mapScale + shakeY,
      17.6 * mapScale + this.camLookTarget.z * 0.45,
    );
    this.camera.lookAt(this.camLookTarget);

    this.renderer.render(this.scene, this.camera);
    this.updateProjectedLabels(state);
  }

  // -------------------------------------------------------------------------
  // HUD & Projected Speech Bubbles / Nameplates
  // -------------------------------------------------------------------------

  private updateHudDom(state: RecehState): void {
    const standings = computeRecehResults(state);
    const leader = standings[0];
    const timeLeft = Math.max(0, Math.ceil(state.timeLeftSec));

    if (this.hudMapEl) {
      const modeBadge = RECEH_MODES[state.mode].badge;
      this.hudMapEl.textContent = `${state.map.badge} ${state.map.name} · ${modeBadge}`;
    }

    if (this.hudLeaderEl) {
      if (state.mode === 'tim-emas') {
        this.hudLeaderEl.textContent = `🟡 Emas ${state.teamScores.gold} vs 🔴 Rubi ${state.teamScores.ruby}`;
      } else {
        this.hudLeaderEl.textContent =
          leader && leader.score > 0
            ? `👑 ${leader.name} · 🪙 ${leader.score}`
            : '👑 Rebut koin pertama!';
      }
    }

    if (this.hudTimerEl) {
      this.hudTimerEl.textContent = state.isFever ? `🔥 ${timeLeft}d` : `⏱ ${timeLeft}d`;
      this.hudTimerEl.className = `font-display text-2xl sm:text-3xl px-3.5 py-0.5 rounded-2xl border-[3px] border-ink shadow-brutal-xs ${
        state.isFever ? 'bg-coral text-white animate-pulse' : 'bg-cream text-ink'
      }`;
    }

    if (this.hudBannerEl) {
      this.hudBannerEl.textContent = state.bannerText;
      const toneClass =
        state.bannerTone === 'coral'
          ? 'bg-coral text-white'
          : state.bannerTone === 'purple'
            ? 'bg-[#9B5DE5] text-white'
            : state.bannerTone === 'cyan'
              ? 'bg-sky text-ink'
              : 'bg-yellow text-ink';
      this.hudBannerEl.className = `font-extrabold text-xs sm:text-base text-center flex-1 min-w-[180px] truncate px-2.5 py-1 rounded-xl border-[2px] border-ink ${toneClass}`;
    }

    if (this.hudCountdownEl) {
      if (state.phase === 'countdown') {
        this.hudCountdownEl.style.display = 'flex';
        const num = this.hudCountdownEl.querySelector('[data-rr-cd-num]');
        const badge = this.hudCountdownEl.querySelector('[data-rr-cd-badge]');
        const title = this.hudCountdownEl.querySelector('[data-rr-cd-title]');
        if (num) num.textContent = String(Math.max(1, Math.ceil(state.countdownTimer)));
        if (badge) badge.textContent = `${state.map.badge} ${state.map.name.toUpperCase()} · ${state.config.matchDurationSec} DETIK`;
        if (title) title.textContent = state.mode === 'tim-emas' ? 'Tim Emas vs Tim Rubi!' : 'Siap Rebutan Harta 3D!';
      } else {
        this.hudCountdownEl.style.display = 'none';
      }
    }

    if (this.hudChipsEl) {
      this.hudChipsEl.innerHTML = standings
        .map((r) => {
          const pl = state.players.find((p) => p.id === r.playerId);
          const teamDot =
            pl?.team === 'gold' ? '🟡 ' : pl?.team === 'ruby' ? '🔴 ' : '';
          const pwIcon =
            pl && pl.magnetTimer > 0 ? ' 🧲' : pl && pl.shieldTimer > 0 ? ' 🛡️' : '';
          const bankedStr =
            state.mode === 'tim-emas' && pl && pl.bankedCoins > 0
              ? ` <span class="text-xs opacity-75">(🏦${pl.bankedCoins})</span>`
              : '';
          return `
            <div class="inline-flex items-center gap-1.5 px-3 py-1 rounded-full border-[2.5px] border-ink shadow-brutal-xs font-extrabold text-xs sm:text-sm ${
              r.rank === 1 && r.score > 0 ? 'bg-yellow text-ink' : 'bg-white text-ink'
            }">
              <span class="font-display text-coral">#${r.rank}</span>
              <span class="w-3 h-3 rounded-full border-[1.5px] border-ink" style="background-color:${r.color};"></span>
              <span>${teamDot}${escapeHtml(r.name)}${pwIcon}</span>
              <span class="font-display text-sm">🪙 ${r.score}${bankedStr}</span>
            </div>
          `;
        })
        .join('');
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

  private updateProjectedLabels(state: RecehState): void {
    const activeKeys = new Set<string>();

    for (const p of state.players) {
      const key = `pl-${p.id}`;
      activeKeys.add(key);
      const speechHtml = p.speechText
        ? `<div style="background:#FFF;color:#111;border:2px solid #111;border-radius:10px;padding:1px 7px;font-size:11px;font-weight:900;margin-bottom:3px;box-shadow:2px 2px 0 #111;">${escapeHtml(p.speechText)}</div>`
        : '';
      const teamMark = p.team === 'gold' ? '🟡' : p.team === 'ruby' ? '🔴' : '';
      const total = getPlayerTotalScore(p);
      const nameHtml = `
        ${speechHtml}
        <span style="background:${p.color};color:#111;border:2px solid #111;border-radius:999px;padding:1px 7px;font-size:11px;font-weight:900;box-shadow:1.5px 1.5px 0 #111;">
          ${teamMark}${escapeHtml(p.name)} 🪙${total}
        </span>
      `;
      this.setLabel(key, p.x, p.y + 1.95, p.z, nameHtml, true);
    }

    if (state.mode === 'tim-emas') {
      activeKeys.add('vault-gold');
      activeKeys.add('vault-ruby');
      const gv = state.map.vaults.gold;
      const rv = state.map.vaults.ruby;
      this.setLabel(
        'vault-gold',
        gv.x,
        gv.y + 1.6,
        gv.z,
        `<span style="background:#FFD23F;color:#111;border:2px solid #111;border-radius:999px;padding:2px 8px;font-size:11px;font-weight:900;box-shadow:2px 2px 0 #111;">🏦 BRANKAS EMAS (+20%)</span>`,
        true,
      );
      this.setLabel(
        'vault-ruby',
        rv.x,
        rv.y + 1.6,
        rv.z,
        `<span style="background:#FF4D6D;color:#FFF;border:2px solid #111;border-radius:999px;padding:2px 8px;font-size:11px;font-weight:900;box-shadow:2px 2px 0 #111;">🏦 BRANKAS RUBI (+20%)</span>`,
        true,
      );
    }

    for (const [key, el] of this.labelPool.entries()) {
      if (!activeKeys.has(key)) {
        el.style.display = 'none';
      }
    }
  }
}
