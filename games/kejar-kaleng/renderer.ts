import * as THREE from 'three';
import { escapeHtml, isLowQualityMode } from '../_shared/canvas';
import type { KejarStageDef } from './levels';
import {
  getKejarPlayerProgressPct,
  type KejarExpression,
  type KejarKalengState,
  type KejarObstacleRuntime,
  type KejarPickupRuntime,
  type KejarPlayerState,
} from './simulation';

interface PlayerRig {
  group: THREE.Group;
  bodyPivot: THREE.Group;
  bodyMesh: THREE.Mesh;
  facePlane: THREE.Mesh;
  leftFoot: THREE.Mesh;
  rightFoot: THREE.Mesh;
  leftArm: THREE.Mesh;
  rightArm: THREE.Mesh;
  shadowDisc: THREE.Mesh;
  fizzAura: THREE.Mesh;
  lastExpression: KejarExpression;
  materials: THREE.Material[];
}

interface ObstacleVisual {
  id: string;
  kind: KejarObstacleRuntime['kind'];
  group: THREE.Group;
  steamColumn?: THREE.Mesh;
  steamMat?: THREE.MeshBasicMaterial;
  ballMesh?: THREE.Mesh;
  beltMat?: THREE.MeshStandardMaterial;
}

interface PickupVisual {
  id: string;
  group: THREE.Group;
  canMesh: THREE.Mesh;
  ringMesh: THREE.Mesh;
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

function makeFaceTexture(expression: KejarExpression): THREE.CanvasTexture {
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
    ctx.arc(42, 50, 17, 0, Math.PI * 2);
    ctx.arc(86, 50, 17, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#111111';
    ctx.beginPath();
    ctx.arc(42, 50, 5, 0, Math.PI * 2);
    ctx.arc(86, 50, 5, 0, Math.PI * 2);
    ctx.fill();
    // Sweat drop
    ctx.fillStyle = '#38BDF8';
    ctx.beginPath();
    ctx.arc(108, 34, 7, 0, Math.PI * 2);
    ctx.fill();
    // Screaming O mouth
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
  } else if (expression === 'slide') {
    // Cool determined sunglasses-like squint + smirk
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
    ctx.quadraticCurveTo(66, 102, 90, 82);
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

function makeGiantCanLabelTexture(stage: KejarStageDef): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  // Remember: cylinder is rotated Z = 90deg so U (canvas X, 0..1024) wraps around rolling circumference,
  // and V (canvas Y, 0..512) runs across the road width (-X..+X).
  const grad = ctx.createLinearGradient(0, 0, 1024, 0);
  grad.addColorStop(0, stage.canPrimaryHex);
  grad.addColorStop(0.5, stage.canPrimaryHex);
  grad.addColorStop(1, stage.canPrimaryHex);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 1024, 512);

  // Two sweeping Pepsi-style horizontal bands repeated twice around circumference (at u=256 and u=768)
  for (let rep = 0; rep < 2; rep += 1) {
    const cx = rep * 512 + 256;

    // White diagonal wave band across width
    ctx.fillStyle = stage.canStripeHex;
    ctx.beginPath();
    ctx.moveTo(cx - 110, 0);
    ctx.bezierCurveTo(cx - 40, 170, cx - 150, 340, cx - 90, 512);
    ctx.lineTo(cx + 25, 512);
    ctx.bezierCurveTo(cx - 35, 340, cx + 75, 170, cx + 5, 0);
    ctx.closePath();
    ctx.fill();

    // Secondary bold red/accent wave
    ctx.fillStyle = stage.canSecondaryHex;
    ctx.beginPath();
    ctx.moveTo(cx + 5, 0);
    ctx.bezierCurveTo(cx + 75, 170, cx - 35, 340, cx + 25, 512);
    ctx.lineTo(cx + 150, 512);
    ctx.bezierCurveTo(cx + 95, 340, cx + 195, 170, cx + 135, 0);
    ctx.closePath();
    ctx.fill();

    // Classic circular soda globe + upright readable brand title (rotated +90deg so it reads upright left-to-right!)
    ctx.save();
    ctx.translate(cx, 256);
    ctx.rotate(Math.PI / 2);

    // Soda globe emblem
    ctx.save();
    ctx.beginPath();
    ctx.arc(-150, 0, 62, 0, Math.PI * 2);
    ctx.fillStyle = '#FFFFFF';
    ctx.fill();
    ctx.lineWidth = 8;
    ctx.strokeStyle = '#111111';
    ctx.stroke();
    ctx.clip();
    ctx.fillStyle = stage.canSecondaryHex;
    ctx.fillRect(-220, -68, 140, 58);
    ctx.fillStyle = stage.canPrimaryHex;
    ctx.fillRect(-220, 12, 140, 58);
    ctx.restore();

    // Brand Title upright across the can width
    ctx.font = '900 56px "Lilita One", "Arial Black", sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.lineWidth = 10;
    ctx.strokeStyle = '#111111';
    ctx.fillStyle = '#FFFFFF';
    ctx.strokeText(stage.canBrandTitle, -72, -16);
    ctx.fillText(stage.canBrandTitle, -72, -16);

    ctx.font = '900 30px "Nunito", sans-serif';
    ctx.lineWidth = 6;
    ctx.strokeText(stage.canBrandSub, -70, 34);
    ctx.fillStyle = '#FEF08A';
    ctx.fillText(stage.canBrandSub, -70, 34);
    ctx.restore();
  }

  // Metallic aluminum top & bottom rim bands
  ctx.fillStyle = '#E2E8F0';
  ctx.fillRect(0, 0, 1024, 30);
  ctx.fillRect(0, 482, 1024, 30);
  ctx.fillStyle = '#94A3B8';
  ctx.fillRect(0, 30, 1024, 8);
  ctx.fillRect(0, 474, 1024, 8);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  return tex;
}

function makeBuildingFacadeTexture(baseHex: string, awningHex: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, 256, 512);

  // Rooftop cornice trim
  ctx.fillStyle = '#FFF8E7';
  ctx.fillRect(0, 0, 256, 24);
  ctx.fillStyle = '#111111';
  ctx.fillRect(0, 24, 256, 6);

  // 3 rows × 3 columns of stylized glowing apartment windows with sills
  for (let row = 0; row < 3; row += 1) {
    const wy = 52 + row * 102;
    for (let col = 0; col < 3; col += 1) {
      const wx = 20 + col * 76;
      ctx.fillStyle = '#1E293B';
      ctx.fillRect(wx - 4, wy - 4, 64, 72);
      ctx.fillStyle = (row + col) % 2 === 0 ? '#FEF08A' : '#BAE6FD';
      ctx.fillRect(wx, wy, 56, 64);
      // Window mullions
      ctx.fillStyle = '#1E293B';
      ctx.fillRect(wx + 26, wy, 4, 64);
      ctx.fillRect(wx, wy + 30, 56, 4);
      // Window sill
      ctx.fillStyle = '#FFF8E7';
      ctx.fillRect(wx - 6, wy + 64, 68, 8);
    }
  }

  // Ground-floor striped café awning + shopfront glass
  const awningY = 368;
  for (let i = 0; i < 8; i += 1) {
    ctx.fillStyle = i % 2 === 0 ? awningHex : '#FFFFFF';
    ctx.fillRect(i * 32, awningY, 32, 34);
  }
  ctx.fillStyle = '#111111';
  ctx.fillRect(0, awningY + 34, 256, 5);
  ctx.fillStyle = '#E0F2FE';
  ctx.fillRect(18, awningY + 46, 220, 82);
  ctx.strokeStyle = '#111111';
  ctx.lineWidth = 6;
  ctx.strokeRect(18, awningY + 46, 220, 82);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeCanCapTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createRadialGradient(128, 128, 14, 128, 128, 124);
  grad.addColorStop(0, '#F8FAFC');
  grad.addColorStop(0.55, '#CBD5E1');
  grad.addColorStop(0.85, '#94A3B8');
  grad.addColorStop(1, '#475569');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);

  // Concentric aluminum lid rings
  ctx.strokeStyle = '#64748B';
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.arc(128, 128, 110, 0, Math.PI * 2);
  ctx.stroke();

  ctx.strokeStyle = '#334155';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(128, 128, 92, 0, Math.PI * 2);
  ctx.stroke();

  // Pull-tab detail
  ctx.fillStyle = '#1E293B';
  ctx.beginPath();
  ctx.ellipse(128, 86, 26, 18, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#E2E8F0';
  ctx.strokeStyle = '#334155';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.roundRect(104, 114, 48, 72, 16);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#94A3B8';
  ctx.beginPath();
  ctx.arc(128, 130, 9, 0, Math.PI * 2);
  ctx.fill();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeRoadTexture(stage: KejarStageDef): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = stage.roadHex;
  ctx.fillRect(0, 0, 512, 512);

  // Subtle surface grain lines
  ctx.fillStyle = 'rgba(255,255,255,0.05)';
  for (let i = 0; i < 24; i += 1) {
    ctx.fillRect((i * 73) % 512, (i * 97) % 512, 18, 64);
  }

  // Side curb stripes
  for (let y = 0; y < 512; y += 64) {
    ctx.fillStyle = (y / 64) % 2 === 0 ? stage.roadEdgeHex : '#FFFFFF';
    ctx.fillRect(0, y, 22, 64);
    ctx.fillRect(490, y, 22, 64);
  }

  // Dashed center lane lines (3-lane feel)
  ctx.fillStyle = stage.id === 'pabrik' ? '#22D3EE' : stage.id === 'salju' ? '#0284C7' : '#FDE047';
  for (let y = 16; y < 512; y += 128) {
    ctx.fillRect(168, y, 10, 64);
    ctx.fillRect(334, y, 10, 64);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

function makeStripeTexture(c1: string, c2: string, text?: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = c1;
  ctx.fillRect(0, 0, 512, 128);
  ctx.fillStyle = c2;
  for (let x = -128; x < 640; x += 64) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x + 32, 0);
    ctx.lineTo(x - 16, 128);
    ctx.lineTo(x - 48, 128);
    ctx.closePath();
    ctx.fill();
  }
  if (text) {
    ctx.fillStyle = 'rgba(17,17,17,0.85)';
    ctx.fillRect(108, 22, 296, 84);
    ctx.font = '900 46px "Lilita One", "Arial Black", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#FFFFFF';
    ctx.fillText(text, 256, 66);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

function makeChevronTexture(bg: string, arrow: string, sideways = false): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 256, 256);

  ctx.strokeStyle = arrow;
  ctx.lineWidth = 24;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  if (sideways) {
    for (let x = 44; x <= 220; x += 88) {
      ctx.beginPath();
      ctx.moveTo(x - 26, 48);
      ctx.lineTo(x + 24, 128);
      ctx.lineTo(x - 26, 208);
      ctx.stroke();
    }
  } else {
    for (let y = 52; y <= 212; y += 84) {
      ctx.beginPath();
      ctx.moveTo(48, y - 24);
      ctx.lineTo(128, y + 26);
      ctx.lineTo(208, y - 24);
      ctx.stroke();
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

function makeBannerTexture(title: string, bg: string, fg: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 512, 128);
  ctx.strokeStyle = '#111111';
  ctx.lineWidth = 14;
  ctx.strokeRect(7, 7, 498, 114);
  ctx.font = '900 58px "Lilita One", "Arial Black", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = fg;
  ctx.fillText(title, 256, 68);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeCheckeredTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  const sq = 32;
  for (let y = 0; y < 128; y += sq) {
    for (let x = 0; x < 512; x += sq) {
      ctx.fillStyle = ((x / sq + y / sq) % 2 === 0) ? '#111111' : '#FFFFFF';
      ctx.fillRect(x, y, sq, sq);
    }
  }
  ctx.fillStyle = 'rgba(250, 204, 21, 0.94)';
  ctx.fillRect(146, 22, 220, 84);
  ctx.strokeStyle = '#111111';
  ctx.lineWidth = 8;
  ctx.strokeRect(146, 22, 220, 84);
  ctx.font = '900 52px "Lilita One", "Arial Black", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#111111';
  ctx.fillText('🏁 FINIS!', 256, 66);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export class KejarKalengRenderer {
  private container: HTMLElement | null = null;
  private rootEl: HTMLDivElement | null = null;
  private canvasWrap: HTMLDivElement | null = null;
  private hudOverlay: HTMLDivElement | null = null;
  private labelLayer: HTMLDivElement | null = null;
  private vignetteEl: HTMLDivElement | null = null;
  private resizeObserver: ResizeObserver | null = null;

  private renderer: THREE.WebGLRenderer | null = null;
  private scene: THREE.Scene | null = null;
  private camera: THREE.PerspectiveCamera | null = null;

  private stageGroup: THREE.Group | null = null;
  private canGroup: THREE.Group | null = null;
  private canSpinGroup: THREE.Group | null = null;
  private canDangerStrip: THREE.Mesh | null = null;

  private playerRigs = new Map<string, PlayerRig>();
  private obstacleVisuals = new Map<string, ObstacleVisual>();
  private pickupVisuals = new Map<string, PickupVisual>();
  private particles: BurstParticle[] = [];
  private faceTextures = new Map<KejarExpression, THREE.CanvasTexture>();
  private disposableTextures: THREE.Texture[] = [];

  private builtStageId: string | null = null;
  private builtSeed = -1;
  private camPos = new THREE.Vector3(0, 7, 18);
  private camLook = new THREE.Vector3(0, 2, -6);
  private foamTimer = 0;
  private hudUpdateTimer = 0;
  private lastCountdownShown = -1;

  mount(container: HTMLElement): void {
    if (!container) return;
    this.dispose();
    this.container = container;
    container.innerHTML = '';

    const root = document.createElement('div');
    root.className =
      'relative flex-1 w-full h-full min-h-[480px] rounded-[24px] border-[4px] border-ink shadow-brutal-xl overflow-hidden select-none bg-[#1E293B]';
    container.appendChild(root);
    this.rootEl = root;

    const canvasWrap = document.createElement('div');
    canvasWrap.className = 'absolute inset-0 w-full h-full';
    root.appendChild(canvasWrap);
    this.canvasWrap = canvasWrap;

    const vignette = document.createElement('div');
    vignette.style.cssText =
      'position:absolute;inset:0;pointer-events:none;transition:opacity 0.12s;opacity:0;box-shadow:inset 0 0 110px rgba(239,68,68,0.85);z-index:10;';
    root.appendChild(vignette);
    this.vignetteEl = vignette;

    const labelLayer = document.createElement('div');
    labelLayer.style.cssText = 'position:absolute;inset:0;pointer-events:none;overflow:hidden;z-index:15;';
    root.appendChild(labelLayer);
    this.labelLayer = labelLayer;

    const hud = document.createElement('div');
    hud.style.cssText = 'position:absolute;inset:0;pointer-events:none;z-index:20;padding:16px;';
    root.appendChild(hud);
    this.hudOverlay = hud;

    const lowQ = isLowQualityMode();
    const gl = new THREE.WebGLRenderer({ antialias: !lowQ, powerPreference: 'high-performance' });
    gl.setPixelRatio(Math.min(window.devicePixelRatio || 1, lowQ ? 1 : 2));
    const initW = root.clientWidth || container.clientWidth || 1280;
    const initH = root.clientHeight || container.clientHeight || 620;
    gl.setSize(initW, initH);
    gl.domElement.style.display = 'block';
    gl.domElement.style.width = '100%';
    gl.domElement.style.height = '100%';
    gl.shadowMap.enabled = !lowQ;
    gl.shadowMap.type = THREE.PCFShadowMap;
    gl.toneMapping = THREE.ACESFilmicToneMapping;
    gl.toneMappingExposure = 1.08;
    canvasWrap.appendChild(gl.domElement);
    this.renderer = gl;

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(54, initW / Math.max(1, initH), 0.5, 240);

    if (typeof ResizeObserver !== 'undefined') {
      const ro = new ResizeObserver(() => {
        if (!this.renderer || !this.camera || !this.rootEl) return;
        const rw = this.rootEl.clientWidth;
        const rh = this.rootEl.clientHeight;
        if (rw > 0 && rh > 0) {
          this.renderer.setSize(rw, rh, false);
          this.camera.aspect = rw / rh;
          this.camera.updateProjectionMatrix();
        }
      });
      ro.observe(root);
      this.resizeObserver = ro;
    }

    // Pre-generate all 6 dynamic expressions once
    const exprs: KejarExpression[] = ['happy', 'focus', 'panic', 'slide', 'bonk', 'victory'];
    for (const e of exprs) {
      this.faceTextures.set(e, makeFaceTexture(e));
    }
  }

  private roadY(state: KejarKalengState, z: number): number {
    return -z * state.config.slopeTan;
  }

  private slopeRad(state: KejarKalengState): number {
    return Math.atan(state.config.slopeTan);
  }

  private rebuildWorld(state: KejarKalengState): void {
    if (!this.scene) return;

    // Clear old scene objects
    while (this.scene.children.length > 0) {
      this.scene.remove(this.scene.children[0]!);
    }
    this.playerRigs.clear();
    this.obstacleVisuals.clear();
    this.pickupVisuals.clear();
    this.particles = [];
    for (const tex of this.disposableTextures) tex.dispose();
    this.disposableTextures = [];

    const stage = state.stage;
    const slope = this.slopeRad(state);
    const roadW = state.config.roadHalfWidth * 2;
    const totalLen = stage.courseLength;

    this.scene.background = new THREE.Color(stage.skyTopHex);
    this.scene.fog = new THREE.Fog(stage.fogHex, 42, 138);

    // Lighting
    const hemi = new THREE.HemisphereLight(stage.sunColorHex, stage.ambientHex, 1.05);
    this.scene.add(hemi);

    const sun = new THREE.DirectionalLight(stage.sunColorHex, 1.35);
    sun.position.set(18, 42, 28);
    sun.castShadow = !isLowQualityMode();
    if (sun.castShadow) {
      sun.shadow.mapSize.set(1024, 1024);
      sun.shadow.camera.near = 5;
      sun.shadow.camera.far = 140;
      sun.shadow.camera.left = -24;
      sun.shadow.camera.right = 24;
      sun.shadow.camera.top = 34;
      sun.shadow.camera.bottom = -34;
    }
    this.scene.add(sun);

    const stageGroup = new THREE.Group();
    this.scene.add(stageGroup);
    this.stageGroup = stageGroup;

    // 1. Build Downhill Road Segments (skipping full-width gaps cleanly!)
    const roadTex = makeRoadTexture(stage);
    this.disposableTextures.push(roadTex);
    const fullGaps = state.obstacles
      .filter((o) => o.kind === 'gap' && o.width >= roadW - 0.6)
      .sort((a, b) => a.z - b.z);

    const segments: Array<{ z0: number; z1: number }> = [];
    let curZ = -24;
    for (const g of fullGaps) {
      const gStart = g.z - g.depth * 0.5;
      const gEnd = g.z + g.depth * 0.5;
      if (gStart > curZ) segments.push({ z0: curZ, z1: gStart });
      curZ = Math.max(curZ, gEnd);
    }
    segments.push({ z0: curZ, z1: totalLen + 28 });

    const sideMat = new THREE.MeshStandardMaterial({ color: stage.sidewalkHex, roughness: 0.85 });
    const underMat = new THREE.MeshStandardMaterial({ color: '#1E293B', roughness: 0.9 });

    for (const seg of segments) {
      const segLen = seg.z1 - seg.z0;
      const midZ = (seg.z0 + seg.z1) * 0.5;
      const clonedTex = roadTex.clone();
      clonedTex.needsUpdate = true;
      clonedTex.repeat.set(1, Math.max(1, segLen / 8));
      this.disposableTextures.push(clonedTex);

      const segMat = new THREE.MeshStandardMaterial({
        map: clonedTex,
        roughness: stage.id === 'salju' ? 0.22 : 0.78,
        metalness: stage.id === 'salju' ? 0.12 : 0.05,
      });

      const roadGeo = new THREE.BoxGeometry(roadW, 0.8, segLen / Math.cos(slope));
      const roadMesh = new THREE.Mesh(roadGeo, segMat);
      roadMesh.position.set(0, this.roadY(state, midZ) - 0.4, midZ);
      roadMesh.rotation.x = slope;
      roadMesh.receiveShadow = true;
      stageGroup.add(roadMesh);

      // Left & Right raised sidewalks / guardrails
      for (const side of [-1, 1]) {
        const swGeo = new THREE.BoxGeometry(2.8, 1.15, segLen / Math.cos(slope));
        const swMesh = new THREE.Mesh(swGeo, sideMat);
        swMesh.position.set(side * (roadW * 0.5 + 1.4), this.roadY(state, midZ) - 0.22, midZ);
        swMesh.rotation.x = slope;
        swMesh.receiveShadow = true;
        stageGroup.add(swMesh);

        // Side guard wall curb
        const curbMesh = new THREE.Mesh(
          new THREE.BoxGeometry(0.35, 0.75, segLen / Math.cos(slope)),
          underMat,
        );
        curbMesh.position.set(side * (roadW * 0.5 + 0.18), this.roadY(state, midZ) + 0.32, midZ);
        curbMesh.rotation.x = slope;
        stageGroup.add(curbMesh);
      }
    }

    // 2. Build Themed Roadside Props (buildings / cranes / neon pipes / snow pines)
    const propSpacing = 12;
    const propMatA = new THREE.MeshStandardMaterial({ color: stage.propAccentHex, roughness: 0.65 });
    const propMatB = new THREE.MeshStandardMaterial({ color: stage.propSecondaryHex, roughness: 0.65 });
    const facadeTexA = stage.id === 'kota' ? makeBuildingFacadeTexture('#F97316', '#EF4444') : null;
    const facadeTexB = stage.id === 'kota' ? makeBuildingFacadeTexture('#3B82F6', '#FACC15') : null;
    const facadeTexC = stage.id === 'kota' ? makeBuildingFacadeTexture('#10B981', '#EC4899') : null;
    if (facadeTexA && facadeTexB && facadeTexC) {
      this.disposableTextures.push(facadeTexA, facadeTexB, facadeTexC);
    }
    const facadeMats =
      facadeTexA && facadeTexB && facadeTexC
        ? [
            new THREE.MeshStandardMaterial({ map: facadeTexA, roughness: 0.65 }),
            new THREE.MeshStandardMaterial({ map: facadeTexB, roughness: 0.65 }),
            new THREE.MeshStandardMaterial({ map: facadeTexC, roughness: 0.65 }),
          ]
        : [];
    const darkSteel = new THREE.MeshStandardMaterial({ color: '#1E293B', roughness: 0.5, metalness: 0.45 });
    const whiteMat = new THREE.MeshStandardMaterial({ color: '#F8FAFC', roughness: 0.8 });
    const trunkMat = new THREE.MeshStandardMaterial({ color: '#78350F', roughness: 0.9 });

    for (let z = -12; z <= totalLen + 16; z += propSpacing) {
      for (const side of [-1, 1]) {
        const xBase = side * (roadW * 0.5 + 4.8);
        const yBase = this.roadY(state, z);
        const alt = ((Math.abs(Math.round(z)) / propSpacing + (side > 0 ? 1 : 0)) % 2) === 0;

        if (stage.id === 'kota') {
          const bh = 6.8 + ((Math.abs(Math.round(z * 7)) % 5) * 1.4);
          const fMat = facadeMats[(Math.abs(Math.round(z / propSpacing)) + (side > 0 ? 1 : 0)) % facadeMats.length]!;
          const bldg = new THREE.Mesh(new THREE.BoxGeometry(5.2, bh, 8.6), fMat);
          bldg.position.set(xBase + side * 1.2, yBase + bh * 0.5 - 1.0, z);
          bldg.receiveShadow = true;
          stageGroup.add(bldg);

          // Roadside lamppost
          const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.14, 4.6, 8), darkSteel);
          pole.position.set(side * (roadW * 0.5 + 1.4), yBase + 2.2, z + 4.2);
          stageGroup.add(pole);
          const lamp = new THREE.Mesh(
            new THREE.SphereGeometry(0.28, 8, 8),
            new THREE.MeshBasicMaterial({ color: '#FEF08A' }),
          );
          lamp.position.set(side * (roadW * 0.5 + 1.15), yBase + 4.5, z + 4.2);
          stageGroup.add(lamp);
        } else if (stage.id === 'layang') {
          // Steel highway truss pillars & overhead crane ribs
          const pillar = new THREE.Mesh(new THREE.BoxGeometry(1.1, 12, 1.1), alt ? propMatA : darkSteel);
          pillar.position.set(side * (roadW * 0.5 + 2.2), yBase + 4.2, z);
          stageGroup.add(pillar);
          if (alt && side === 1) {
            const beam = new THREE.Mesh(new THREE.BoxGeometry(roadW + 5.2, 0.7, 0.7), propMatA);
            beam.position.set(0, yBase + 9.8, z);
            stageGroup.add(beam);
          }
        } else if (stage.id === 'pabrik') {
          // Giant glowing neon soda arches & vats
          const vat = new THREE.Mesh(new THREE.CylinderGeometry(1.8, 1.8, 7.5, 12), darkSteel);
          vat.position.set(xBase, yBase + 2.6, z);
          stageGroup.add(vat);
          const neonRing = new THREE.Mesh(
            new THREE.TorusGeometry(1.9, 0.18, 8, 20),
            new THREE.MeshBasicMaterial({ color: alt ? stage.propAccentHex : stage.propSecondaryHex }),
          );
          neonRing.rotation.x = Math.PI / 2;
          neonRing.position.set(xBase, yBase + 4.4, z);
          stageGroup.add(neonRing);
        } else {
          // Snow-capped evergreen pine trees & chalets
          const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.45, 2.2, 8), trunkMat);
          trunk.position.set(xBase, yBase + 0.6, z);
          stageGroup.add(trunk);
          const foliage = new THREE.Mesh(new THREE.ConeGeometry(2.3, 5.4, 8), propMatA);
          foliage.position.set(xBase, yBase + 4.1, z);
          stageGroup.add(foliage);
          const cap = new THREE.Mesh(new THREE.ConeGeometry(1.3, 2.2, 8), whiteMat);
          cap.position.set(xBase, yBase + 5.9, z);
          stageGroup.add(cap);
        }
      }
    }

    // 3. Build Checkpoint Arches & Grand Checkered Finish Arch
    for (let i = 0; i < stage.checkpoints.length; i += 1) {
      const cpZ = stage.checkpoints[i]!;
      const cpY = this.roadY(state, cpZ);
      const cpGroup = new THREE.Group();
      cpGroup.position.set(0, cpY, cpZ);

      const postMat = new THREE.MeshStandardMaterial({ color: '#FACC15', roughness: 0.4 });
      for (const s of [-1, 1]) {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.34, 5.6, 10), postMat);
        post.position.set(s * (roadW * 0.5 + 0.4), 2.8, 0);
        cpGroup.add(post);
      }
      const bTex = makeBannerTexture(`CHECKPOINT ${i + 1}`, '#FACC15', '#111111');
      this.disposableTextures.push(bTex);
      const banner = new THREE.Mesh(
        new THREE.BoxGeometry(roadW + 1.2, 1.45, 0.35),
        new THREE.MeshBasicMaterial({ map: bTex }),
      );
      banner.position.set(0, 5.2, 0);
      cpGroup.add(banner);
      stageGroup.add(cpGroup);
    }

    // Grand Finish Arch
    const finY = this.roadY(state, totalLen);
    const finGroup = new THREE.Group();
    finGroup.position.set(0, finY, totalLen);
    const goldMat = new THREE.MeshStandardMaterial({ color: '#FACC15', metalness: 0.5, roughness: 0.3 });
    for (const s of [-1, 1]) {
      const col = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.52, 7.2, 12), goldMat);
      col.position.set(s * (roadW * 0.5 + 0.5), 3.6, 0);
      finGroup.add(col);
    }
    const finTex = makeCheckeredTexture();
    this.disposableTextures.push(finTex);
    const finBanner = new THREE.Mesh(
      new THREE.BoxGeometry(roadW + 1.8, 2.0, 0.45),
      new THREE.MeshBasicMaterial({ map: finTex }),
    );
    finBanner.position.set(0, 6.4, 0);
    finGroup.add(finBanner);

    // Checkered paint strip on the finish road
    const stripMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(roadW, 2.2),
      new THREE.MeshBasicMaterial({ map: finTex }),
    );
    stripMesh.rotation.x = -Math.PI / 2 + slope;
    stripMesh.position.set(0, 0.06, 0);
    finGroup.add(stripMesh);
    stageGroup.add(finGroup);

    // 4. Build All Obstacles
    const hurdleTex = makeStripeTexture('#EF4444', '#FFFFFF');
    const slideTex = makeStripeTexture('#FACC15', '#111111', '⬇️ SLIDE!');
    const boostTex = makeChevronTexture('#0EA5E9', '#FEF08A', false);
    const convTex = makeChevronTexture('#334155', '#22D3EE', true);
    this.disposableTextures.push(hurdleTex, slideTex, boostTex, convTex);

    for (const obs of state.obstacles) {
      const grp = new THREE.Group();
      const oy = this.roadY(state, obs.z);
      grp.position.set(obs.currentX, oy, obs.z);
      const vis: ObstacleVisual = { id: obs.id, kind: obs.kind, group: grp };

      if (obs.kind === 'low_hurdle') {
        const bar = new THREE.Mesh(
          new THREE.BoxGeometry(obs.width, obs.height * 0.52, obs.depth),
          new THREE.MeshStandardMaterial({ map: hurdleTex, roughness: 0.45 }),
        );
        bar.position.y = obs.height * 0.68;
        bar.castShadow = true;
        grp.add(bar);
        for (const sx of [-obs.width * 0.4, obs.width * 0.4]) {
          const leg = new THREE.Mesh(new THREE.BoxGeometry(0.24, obs.height * 0.6, 0.35), darkSteel);
          leg.position.set(sx, obs.height * 0.3, 0);
          grp.add(leg);
        }
      } else if (obs.kind === 'high_bar') {
        const clearY = obs.clearanceY ?? 1.08;
        const barH = Math.max(0.9, obs.height - clearY);
        const beam = new THREE.Mesh(
          new THREE.BoxGeometry(obs.width, barH, obs.depth),
          new THREE.MeshStandardMaterial({ map: slideTex, roughness: 0.4 }),
        );
        beam.position.y = clearY + barH * 0.5;
        beam.castShadow = true;
        grp.add(beam);
        for (const sx of [-obs.width * 0.48, obs.width * 0.48]) {
          const leg = new THREE.Mesh(new THREE.BoxGeometry(0.4, obs.height, 0.5), darkSteel);
          leg.position.set(sx, obs.height * 0.5, 0);
          grp.add(leg);
        }
      } else if (obs.kind === 'crate_wall') {
        const crateMat = new THREE.MeshStandardMaterial({ color: '#D97706', roughness: 0.75 });
        const trimMat = new THREE.MeshStandardMaterial({ color: '#92400E', roughness: 0.85 });
        const box = new THREE.Mesh(new THREE.BoxGeometry(obs.width, obs.height, obs.depth), crateMat);
        box.position.y = obs.height * 0.5;
        box.castShadow = true;
        grp.add(box);
        const band = new THREE.Mesh(
          new THREE.BoxGeometry(obs.width + 0.08, 0.22, obs.depth + 0.08),
          trimMat,
        );
        band.position.y = obs.height * 0.5;
        grp.add(band);
      } else if (obs.kind === 'tall_block') {
        const blockColor =
          stage.id === 'kota' ? '#2563EB' : stage.id === 'layang' ? '#64748B' : stage.id === 'pabrik' ? '#4C1D95' : '#0369A1';
        const body = new THREE.Mesh(
          new THREE.BoxGeometry(obs.width, obs.height, obs.depth),
          new THREE.MeshStandardMaterial({ color: blockColor, roughness: 0.5 }),
        );
        body.position.y = obs.height * 0.5;
        body.castShadow = true;
        grp.add(body);
        // Roof highlight / windshield
        const roof = new THREE.Mesh(
          new THREE.BoxGeometry(obs.width * 0.88, 0.35, obs.depth * 0.84),
          new THREE.MeshStandardMaterial({ color: '#F8FAFC', roughness: 0.35 }),
        );
        roof.position.y = obs.height + 0.14;
        grp.add(roof);
      } else if (obs.kind === 'moving_bar') {
        const bar = new THREE.Mesh(
          new THREE.BoxGeometry(obs.width, obs.height * 0.72, obs.depth),
          new THREE.MeshStandardMaterial({ map: hurdleTex, roughness: 0.35, emissive: '#7F1D1D', emissiveIntensity: 0.25 }),
        );
        bar.position.y = obs.height * 0.52;
        bar.castShadow = true;
        grp.add(bar);
      } else if (obs.kind === 'snowball') {
        const ball = new THREE.Mesh(
          new THREE.SphereGeometry(obs.width * 0.5, 16, 14),
          new THREE.MeshStandardMaterial({ color: '#F8FAFC', roughness: 0.65 }),
        );
        ball.position.y = obs.width * 0.5;
        ball.castShadow = true;
        grp.add(ball);
        vis.ballMesh = ball;
      } else if (obs.kind === 'gap') {
        // Dark pit cutout + yellow-black hazard rim
        const pit = new THREE.Mesh(
          new THREE.BoxGeometry(obs.width, 0.25, obs.depth),
          new THREE.MeshBasicMaterial({ color: '#020617' }),
        );
        pit.position.y = -0.18;
        pit.rotation.x = slope;
        grp.add(pit);
        const rim = new THREE.Mesh(
          new THREE.BoxGeometry(obs.width + 0.2, 0.14, 0.36),
          new THREE.MeshStandardMaterial({ map: slideTex }),
        );
        rim.position.set(0, 0.05, -obs.depth * 0.5);
        grp.add(rim);
      } else if (obs.kind === 'spring_pad') {
        const base = new THREE.Mesh(
          new THREE.CylinderGeometry(obs.width * 0.45, obs.width * 0.5, 0.28, 16),
          new THREE.MeshStandardMaterial({ color: '#EF4444', roughness: 0.35 }),
        );
        base.position.y = 0.14;
        grp.add(base);
        const top = new THREE.Mesh(
          new THREE.CylinderGeometry(obs.width * 0.38, obs.width * 0.38, 0.14, 16),
          new THREE.MeshStandardMaterial({ color: '#FACC15', emissive: '#CA8A04', emissiveIntensity: 0.35 }),
        );
        top.position.y = 0.32;
        grp.add(top);
      } else if (obs.kind === 'boost_pad') {
        const pad = new THREE.Mesh(
          new THREE.PlaneGeometry(obs.width, obs.depth),
          new THREE.MeshBasicMaterial({ map: boostTex }),
        );
        pad.rotation.x = -Math.PI / 2 + slope;
        pad.position.y = 0.07;
        grp.add(pad);
      } else if (obs.kind === 'conveyor') {
        const cTex = convTex.clone();
        cTex.needsUpdate = true;
        cTex.repeat.set(3, 1);
        this.disposableTextures.push(cTex);
        const cMat = new THREE.MeshStandardMaterial({ map: cTex, roughness: 0.5 });
        const belt = new THREE.Mesh(new THREE.BoxGeometry(obs.width, 0.14, obs.depth), cMat);
        belt.rotation.x = slope;
        belt.position.y = 0.06;
        if ((obs.pushDir ?? 1) < 0) belt.rotation.y = Math.PI;
        grp.add(belt);
        vis.beltMat = cMat;
      } else if (obs.kind === 'steam_vent') {
        const grate = new THREE.Mesh(
          new THREE.CylinderGeometry(obs.width * 0.42, obs.width * 0.46, 0.24, 12),
          darkSteel,
        );
        grate.position.y = 0.12;
        grp.add(grate);
        const sMat = new THREE.MeshBasicMaterial({
          color: '#67E8F9',
          transparent: true,
          opacity: 0.72,
        });
        const col = new THREE.Mesh(new THREE.CylinderGeometry(obs.width * 0.28, obs.width * 0.4, 3.2, 12), sMat);
        col.position.y = 1.7;
        col.visible = false;
        grp.add(col);
        vis.steamColumn = col;
        vis.steamMat = sMat;
      }

      stageGroup.add(grp);
      this.obstacleVisuals.set(obs.id, vis);
    }

    // 5. Build Mini Soda Can Pickups
    const canPickGeo = new THREE.CylinderGeometry(0.28, 0.28, 0.62, 12);
    const ringGeo = new THREE.RingGeometry(0.38, 0.52, 16);
    for (const pk of state.pickups) {
      const grp = new THREE.Group();
      grp.position.set(pk.x, this.roadY(state, pk.z) + pk.yOffset, pk.z);
      const canMat = new THREE.MeshStandardMaterial({
        color: pk.golden ? '#FACC15' : '#2563EB',
        emissive: pk.golden ? '#CA8A04' : '#1D4ED8',
        emissiveIntensity: 0.4,
        metalness: 0.6,
        roughness: 0.25,
      });
      const canMesh = new THREE.Mesh(canPickGeo, canMat);
      canMesh.rotation.z = 0.22;
      grp.add(canMesh);

      const stripe = new THREE.Mesh(
        new THREE.CylinderGeometry(0.295, 0.295, 0.16, 12),
        new THREE.MeshBasicMaterial({ color: pk.golden ? '#FFFFFF' : '#EF4444' }),
      );
      canMesh.add(stripe);

      const ringMesh = new THREE.Mesh(
        ringGeo,
        new THREE.MeshBasicMaterial({
          color: pk.golden ? '#FEF08A' : '#38BDF8',
          side: THREE.DoubleSide,
          transparent: true,
          opacity: 0.55,
        }),
      );
      ringMesh.rotation.x = -Math.PI / 2;
      ringMesh.position.y = -pk.yOffset + 0.08;
      grp.add(ringMesh);

      stageGroup.add(grp);
      this.pickupVisuals.set(pk.id, { id: pk.id, group: grp, canMesh, ringMesh });
    }

    // 6. Build THE GIANT ROLLING SODA CAN!
    const canGroup = new THREE.Group();
    const canSpinGroup = new THREE.Group();
    canGroup.add(canSpinGroup);

    const canR = state.config.canRadius;
    const canLen = roadW - 0.55;
    const labelTex = makeGiantCanLabelTexture(stage);
    const capTex = makeCanCapTexture();
    this.disposableTextures.push(labelTex, capTex);

    const sideCanMat = new THREE.MeshStandardMaterial({
      map: labelTex,
      metalness: 0.45,
      roughness: 0.28,
    });
    const capCanMat = new THREE.MeshStandardMaterial({
      map: capTex,
      metalness: 0.72,
      roughness: 0.24,
    });

    const canBody = new THREE.Mesh(
      new THREE.CylinderGeometry(canR, canR, canLen, 36, 1, false),
      [sideCanMat, capCanMat, capCanMat],
    );
    canBody.rotation.z = Math.PI / 2;
    canBody.castShadow = true;
    canSpinGroup.add(canBody);

    // Beveled metallic rims on both ends
    const rimMat = new THREE.MeshStandardMaterial({ color: '#E2E8F0', metalness: 0.85, roughness: 0.2 });
    for (const s of [-1, 1]) {
      const rim = new THREE.Mesh(new THREE.TorusGeometry(canR * 0.94, 0.16, 10, 32), rimMat);
      rim.rotation.y = Math.PI / 2;
      rim.position.x = s * (canLen * 0.5 + 0.04);
      canSpinGroup.add(rim);
    }

    // Glowing red crush-zone warning strip right ahead of the giant rolling can
    const dangerStrip = new THREE.Mesh(
      new THREE.PlaneGeometry(roadW, 2.2),
      new THREE.MeshBasicMaterial({
        color: '#EF4444',
        transparent: true,
        opacity: 0.38,
        side: THREE.DoubleSide,
      }),
    );
    dangerStrip.rotation.x = -Math.PI / 2 + slope;
    dangerStrip.position.set(0, -canR + 0.12, canR * 0.85);
    canGroup.add(dangerStrip);

    this.scene.add(canGroup);
    this.canGroup = canGroup;
    this.canSpinGroup = canSpinGroup;
    this.canDangerStrip = dangerStrip;

    // 7. Build Player Rigs
    for (const p of state.players) {
      this.createPlayerRig(p);
    }

    this.builtStageId = stage.id;
    this.builtSeed = state.seed;
  }

  private createPlayerRig(p: KejarPlayerState): void {
    if (!this.scene) return;
    const group = new THREE.Group();
    const bodyPivot = new THREE.Group();
    group.add(bodyPivot);

    const bodyMat = new THREE.MeshStandardMaterial({ color: p.color, roughness: 0.42, metalness: 0.06 });
    const shoeMat = new THREE.MeshStandardMaterial({ color: '#111111', roughness: 0.6 });
    const faceMat = new THREE.MeshBasicMaterial({
      map: this.faceTextures.get('happy'),
      transparent: true,
    });
    const auraMat = new THREE.MeshBasicMaterial({
      color: '#38BDF8',
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
    });

    const bodyMesh = new THREE.Mesh(new THREE.CapsuleGeometry(0.42, 0.52, 8, 16), bodyMat);
    bodyMesh.position.y = 0.78;
    bodyMesh.castShadow = true;
    bodyPivot.add(bodyMesh);

    // Face decal pointing toward +Z (toward camera so players' expressions are always visible!)
    const facePlane = new THREE.Mesh(new THREE.PlaneGeometry(0.68, 0.68), faceMat);
    facePlane.position.set(0, 0.92, 0.43);
    bodyPivot.add(facePlane);

    const footGeo = new THREE.SphereGeometry(0.18, 10, 8);
    const leftFoot = new THREE.Mesh(footGeo, shoeMat);
    leftFoot.position.set(-0.2, 0.18, 0.06);
    bodyPivot.add(leftFoot);

    const rightFoot = new THREE.Mesh(footGeo, shoeMat);
    rightFoot.position.set(0.2, 0.18, 0.06);
    bodyPivot.add(rightFoot);

    const armGeo = new THREE.SphereGeometry(0.15, 10, 8);
    const leftArm = new THREE.Mesh(armGeo, bodyMat);
    leftArm.position.set(-0.5, 0.78, 0.08);
    bodyPivot.add(leftArm);

    const rightArm = new THREE.Mesh(armGeo, bodyMat);
    rightArm.position.set(0.5, 0.78, 0.08);
    bodyPivot.add(rightArm);

    const shadowDisc = new THREE.Mesh(
      new THREE.CircleGeometry(0.52, 16),
      new THREE.MeshBasicMaterial({ color: '#000000', transparent: true, opacity: 0.32 }),
    );
    shadowDisc.rotation.x = -Math.PI / 2;
    shadowDisc.position.y = 0.06;
    group.add(shadowDisc);

    const fizzAura = new THREE.Mesh(new THREE.RingGeometry(0.54, 0.76, 20), auraMat);
    fizzAura.rotation.x = -Math.PI / 2;
    fizzAura.position.y = 0.14;
    group.add(fizzAura);

    this.scene.add(group);
    this.playerRigs.set(p.id, {
      group,
      bodyPivot,
      bodyMesh,
      facePlane,
      leftFoot,
      rightFoot,
      leftArm,
      rightArm,
      shadowDisc,
      fizzAura,
      lastExpression: 'happy',
      materials: [bodyMat, shoeMat, faceMat, auraMat],
    });
  }

  spawnBurst(x: number, y: number, z: number, color: string, count = 10, speed = 7): void {
    if (!this.scene || isLowQualityMode()) return;
    const geo = new THREE.BoxGeometry(0.24, 0.24, 0.24);
    const mat = new THREE.MeshBasicMaterial({ color });
    for (let i = 0; i < count; i += 1) {
      const m = new THREE.Mesh(geo, mat);
      m.position.set(x, y, z);
      this.scene.add(m);
      const a = Math.random() * Math.PI * 2;
      const spd = speed * (0.4 + Math.random() * 0.8);
      this.particles.push({
        mesh: m,
        vx: Math.cos(a) * spd,
        vy: 3.5 + Math.random() * speed * 0.7,
        vz: Math.sin(a) * spd,
        life: 0,
        maxLife: 0.45 + Math.random() * 0.35,
        rotSpeed: (Math.random() - 0.5) * 12,
      });
    }
  }

  render(
    state: KejarKalengState,
    phase: 'idle' | 'countdown' | 'playing' | 'finished',
    countdownSec: number,
    dt: number,
  ): void {
    if (!this.renderer || !this.scene || !this.camera || !this.container) return;

    if (this.builtStageId !== state.stage.id || this.builtSeed !== state.seed) {
      this.rebuildWorld(state);
    }

    // Handle resize cleanly
    const measureEl = this.rootEl ?? this.container;
    const w = measureEl.clientWidth || 1280;
    const h = Math.max(1, measureEl.clientHeight || 620);
    const pr = this.renderer.getPixelRatio();
    if (
      Math.abs(this.renderer.domElement.width - Math.round(w * pr)) > 2 ||
      Math.abs(this.renderer.domElement.height - Math.round(h * pr)) > 2
    ) {
      this.renderer.setSize(w, h, false);
      this.camera.aspect = w / h;
      this.camera.updateProjectionMatrix();
    }

    // 1. Update Giant Rolling Soda Can transform & fizzy foam trail
    if (this.canGroup && this.canSpinGroup) {
      const canWorldY = this.roadY(state, state.canZ) + state.config.canRadius;
      const wobble = Math.sin(state.elapsed * 16) * 0.08;
      this.canGroup.position.set(0, canWorldY + wobble, state.canZ);
      this.canSpinGroup.rotation.x = state.canAngle;

      if (this.canDangerStrip) {
        const mat = this.canDangerStrip.material as THREE.MeshBasicMaterial;
        mat.opacity = 0.25 + 0.22 * Math.sin(state.elapsed * 14);
      }

      if (phase === 'playing') {
        this.foamTimer += dt;
        if (this.foamTimer >= 0.09) {
          this.foamTimer = 0;
          const fx = (Math.random() - 0.5) * (state.config.roadHalfWidth * 1.7);
          this.spawnBurst(fx, this.roadY(state, state.canZ) + 0.5, state.canZ - 1.2, '#E0F2FE', 2, 4.5);
        }
      }
    }

    // 2. Update Dynamic Obstacles
    for (const obs of state.obstacles) {
      const vis = this.obstacleVisuals.get(obs.id);
      if (!vis) continue;
      vis.group.visible = !obs.broken && !obs.crushed;
      if (!vis.group.visible) continue;

      if (obs.kind === 'moving_bar' || obs.kind === 'snowball') {
        vis.group.position.x = obs.currentX;
        if (vis.ballMesh) {
          vis.ballMesh.rotation.z = -obs.currentX * 0.9;
        }
      } else if (obs.kind === 'steam_vent' && vis.steamColumn && vis.steamMat) {
        vis.steamColumn.visible = obs.steamActive || obs.steamWarning;
        if (obs.steamActive) {
          vis.steamColumn.scale.set(1, 1 + Math.sin(state.elapsed * 28) * 0.12, 1);
          vis.steamMat.color.set('#E0F2FE');
          vis.steamMat.opacity = 0.78;
        } else if (obs.steamWarning) {
          vis.steamColumn.scale.set(0.55, 0.22, 0.55);
          vis.steamMat.color.set('#FB923C');
          vis.steamMat.opacity = 0.55;
        }
      } else if (obs.kind === 'conveyor' && vis.beltMat?.map) {
        vis.beltMat.map.offset.x -= dt * 2.4;
      }
    }

    // 3. Update Mini Soda Can Pickups
    for (const pk of state.pickups) {
      const vis = this.pickupVisuals.get(pk.id);
      if (!vis) continue;
      vis.group.visible = !pk.collected;
      if (pk.collected) continue;
      vis.canMesh.rotation.y = state.elapsed * 2.8 + pk.z * 0.2;
      vis.canMesh.position.y = Math.sin(state.elapsed * 4.5 + pk.z) * 0.16;
    }

    // 4. Update Players & Camera Focus
    let activeCount = 0;
    let sumX = 0;
    let sumZ = 0;
    let leadZ = -999;
    let minDistToCan = 999;

    for (const p of state.players) {
      const rig = this.playerRigs.get(p.id);
      if (!rig) continue;

      const worldGroundY = this.roadY(state, p.z);
      rig.group.position.set(p.x, worldGroundY + p.y, p.z);
      rig.shadowDisc.position.y = Math.max(-p.y + 0.05, -2.5);
      rig.shadowDisc.visible = p.y >= -0.2;

      // Invulnerability blink
      const blinkHide = p.invulnTimer > 0 && Math.floor(state.elapsed * 16) % 2 === 0;
      rig.bodyPivot.visible = !blinkHide;

      // Dynamic deformation: Flattened pancake vs Slide vs Dive vs Running!
      if (p.flattenTimer > 0 || !p.alive) {
        rig.bodyPivot.scale.set(1.65, 0.14, 1.55);
        rig.bodyPivot.rotation.set(0, 0, 0);
      } else if (p.slideTimer > 0) {
        rig.bodyPivot.scale.set(1.08, 0.48, 1.25);
        rig.bodyPivot.rotation.set(-0.85, 0, -p.vx * 0.04);
      } else if (p.diveTimer > 0) {
        rig.bodyPivot.scale.set(0.95, 0.85, 1.3);
        rig.bodyPivot.rotation.set(0.75, 0, -p.vx * 0.05);
      } else {
        const bounce = p.grounded ? Math.abs(Math.sin(p.runCycle)) * 0.08 : 0;
        rig.bodyPivot.scale.set(1, 1 + bounce, 1);
        rig.bodyPivot.rotation.set(0.18, 0, -p.vx * 0.055);
      }

      // Pumping arms & feet
      const swing = p.grounded && p.slideTimer <= 0 && p.flattenTimer <= 0 ? Math.sin(p.runCycle) : 0;
      rig.leftFoot.position.z = 0.06 + swing * 0.28;
      rig.rightFoot.position.z = 0.06 - swing * 0.28;
      rig.leftArm.position.z = 0.08 - swing * 0.26;
      rig.rightArm.position.z = 0.08 + swing * 0.26;

      // Fizz Turbo glowing aura ring
      const auraMat = rig.fizzAura.material as THREE.MeshBasicMaterial;
      if (p.fizzBoostTimer > 0) {
        auraMat.opacity = 0.82;
        auraMat.color.set('#38BDF8');
        rig.fizzAura.scale.setScalar(1.15 + Math.sin(state.elapsed * 22) * 0.16);
      } else if (p.fizz >= 100) {
        auraMat.opacity = 0.52;
        auraMat.color.set('#FACC15');
        rig.fizzAura.scale.setScalar(1.0 + Math.sin(state.elapsed * 10) * 0.08);
      } else {
        auraMat.opacity = 0;
      }

      // Update dynamic expression texture only when changed
      if (rig.lastExpression !== p.expression) {
        rig.lastExpression = p.expression;
        const fMat = rig.facePlane.material as THREE.MeshBasicMaterial;
        fMat.map = this.faceTextures.get(p.expression) ?? this.faceTextures.get('happy')!;
        fMat.needsUpdate = true;
      }

      if (p.alive && !p.finished) {
        activeCount += 1;
        sumX += p.x;
        sumZ += p.z;
        if (p.z > leadZ) leadZ = p.z;
        const dist = p.z - state.canZ;
        if (dist < minDistToCan) minDistToCan = dist;
      }
    }

    // 5. Update Burst Particles
    for (let i = this.particles.length - 1; i >= 0; i -= 1) {
      const pt = this.particles[i]!;
      pt.life += dt;
      if (pt.life >= pt.maxLife) {
        this.scene.remove(pt.mesh);
        this.particles.splice(i, 1);
        continue;
      }
      pt.vy -= 18 * dt;
      pt.mesh.position.x += pt.vx * dt;
      pt.mesh.position.y += pt.vy * dt;
      pt.mesh.position.z += pt.vz * dt;
      pt.mesh.rotation.x += pt.rotSpeed * dt;
      pt.mesh.rotation.y += pt.rotSpeed * dt;
      const s = 1 - pt.life / pt.maxLife;
      pt.mesh.scale.setScalar(Math.max(0.05, s));
    }

    // 6. Reverse-Chase Pepsiman Camera!
    const fallbackZ = state.players[0]?.z ?? 4;
    const focusZ =
      activeCount > 0
        ? leadZ * 0.62 + (sumZ / activeCount) * 0.38
        : Math.min(state.stage.courseLength, fallbackZ);
    const avgX = activeCount > 0 ? sumX / activeCount : 0;

    const targetCamZ = focusZ + 17.6;
    const targetCamY = this.roadY(state, targetCamZ) + 7.4;
    const targetCamX = avgX * 0.28;

    const targetLookZ = focusZ - 9.0;
    const targetLookY = this.roadY(state, targetLookZ) + 2.5;
    const targetLookX = avgX * 0.14;

    const lerpAmt = Math.min(1, dt * 6.5);
    this.camPos.x += (targetCamX - this.camPos.x) * lerpAmt;
    this.camPos.y += (targetCamY - this.camPos.y) * lerpAmt;
    this.camPos.z += (targetCamZ - this.camPos.z) * lerpAmt;

    this.camLook.x += (targetLookX - this.camLook.x) * lerpAmt;
    this.camLook.y += (targetLookY - this.camLook.y) * lerpAmt;
    this.camLook.z += (targetLookZ - this.camLook.z) * lerpAmt;

    // Proximity rumble from Giant Rolling Can + impact shake
    const proxShake = minDistToCan < 10 ? (1 - minDistToCan / 10) * 0.14 : 0;
    const totalShake = state.cameraShake * 0.45 + proxShake;
    const sx = totalShake > 0.005 ? (Math.random() - 0.5) * totalShake : 0;
    const sy = totalShake > 0.005 ? (Math.random() - 0.5) * totalShake : 0;

    this.camera.position.set(this.camPos.x + sx, this.camPos.y + sy, this.camPos.z);
    this.camera.lookAt(this.camLook.x, this.camLook.y, this.camLook.z);

    // Red proximity danger vignette
    if (this.vignetteEl) {
      const dangerOpacity =
        phase === 'playing' && minDistToCan < 8.5
          ? Math.min(0.85, ((8.5 - minDistToCan) / 5.5) * (0.65 + 0.35 * Math.sin(state.elapsed * 14)))
          : 0;
      this.vignetteEl.style.opacity = dangerOpacity.toFixed(2);
    }

    this.renderer.render(this.scene, this.camera);

    // 7. Update Floating 2D Labels & Broadcast HUD
    this.updateLabels(state, w, h);
    this.hudUpdateTimer += dt;
    if (this.hudUpdateTimer >= 0.1 || countdownSec !== this.lastCountdownShown) {
      this.hudUpdateTimer = 0;
      this.lastCountdownShown = countdownSec;
      this.updateHud(state, phase, countdownSec, minDistToCan);
    }
  }

  private updateLabels(state: KejarKalengState, width: number, height: number): void {
    if (!this.labelLayer || !this.camera) return;
    const parts: string[] = [];
    const v = new THREE.Vector3();

    for (const p of state.players) {
      if (!p.alive && p.flattenTimer > 50 && p.speechTimer <= 0) continue;
      v.set(p.x, this.roadY(state, p.z) + p.y + 1.95, p.z);
      v.project(this.camera);
      if (v.z > 1) continue;
      const sx = (v.x * 0.5 + 0.5) * width;
      const sy = (-v.y * 0.5 + 0.5) * height;
      if (sx < -80 || sx > width + 80 || sy < -60 || sy > height + 60) continue;

      const speechHtml = p.speech
        ? `<div style="margin-bottom:3px;background:#FFF8E7;color:#111;border:2.5px solid #111;border-radius:999px;padding:2px 9px;font-weight:900;font-size:12px;white-space:nowrap;box-shadow:2px 2px 0 #111;">${escapeHtml(p.speech)}</div>`
        : '';

      const fizzColor = p.fizz >= 100 || p.fizzBoostTimer > 0 ? '#38BDF8' : '#FACC15';
      const fizzWidth = p.fizzBoostTimer > 0 ? 100 : Math.round(p.fizz);

      parts.push(
        `<div style="position:absolute;left:${sx.toFixed(1)}px;top:${sy.toFixed(1)}px;transform:translate(-50%,-100%);display:flex;flex-direction:column;align-items:center;">
          ${speechHtml}
          <div style="background:${p.color};color:#111;border:2.5px solid #111;border-radius:999px;padding:1px 8px;font-weight:900;font-size:12px;line-height:1.25;white-space:nowrap;box-shadow:2px 2px 0 #111;">
            ${escapeHtml(p.name)}
          </div>
          <div style="width:44px;height:5px;margin-top:2px;background:#111;border-radius:99px;overflow:hidden;border:1px solid #111;">
            <div style="width:${fizzWidth}%;height:100%;background:${fizzColor};"></div>
          </div>
        </div>`,
      );
    }

    this.labelLayer.innerHTML = parts.join('');
  }

  private updateHud(
    state: KejarKalengState,
    phase: 'idle' | 'countdown' | 'playing' | 'finished',
    countdownSec: number,
    minDistToCan: number,
  ): void {
    if (!this.hudOverlay) return;

    const canPct = Math.max(0, Math.min(100, (state.canZ / state.stage.courseLength) * 100));
    const playerDots = state.players
      .map((p) => {
        const pct = getKejarPlayerProgressPct(state, p);
        const op = p.alive ? 1 : 0.35;
        return `<div style="position:absolute;left:${pct}%;top:50%;transform:translate(-50%,-50%);width:14px;height:14px;border-radius:999px;background:${p.color};border:2.5px solid #111;opacity:${op};z-index:3;"></div>`;
      })
      .join('');

    const remainingGrace =
      state.firstFinishElapsed !== null
        ? Math.max(0, Math.ceil(state.config.finishGraceSec - (state.elapsed - state.firstFinishElapsed)))
        : null;
    const clockText =
      remainingGrace !== null
        ? `⚡ ${remainingGrace}d`
        : `${Math.max(0, Math.ceil(state.config.maxRaceDurationSec - state.elapsed))}d`;

    const modeBadge = state.mode === 'bertahan' ? '💀 LARI TANPA AMPUN' : '🏁 BALAP TURUN BUKIT';
    const dangerBanner =
      phase === 'playing' && minDistToCan < 8.5
        ? `<div style="position:absolute;top:76px;left:50%;transform:translateX(-50%);background:#EF4444;color:#FFF;border:3px solid #111;border-radius:999px;padding:4px 16px;font-weight:900;font-size:15px;box-shadow:3px 3px 0 #111;">⚠️ KALENG RAKSASA MENDEKAT!!</div>`
        : '';

    const announceBanner =
      phase === 'playing' && state.announcementTimer > 0 && state.announcement
        ? `<div style="position:absolute;top:118px;left:50%;transform:translateX(-50%);background:#FACC15;color:#111;border:3px solid #111;border-radius:14px;padding:6px 18px;font-family:'Lilita One',sans-serif;font-size:22px;letter-spacing:0.03em;box-shadow:4px 4px 0 #111;white-space:nowrap;">${escapeHtml(state.announcement)}</div>`
        : '';

    const countdownOverlay =
      phase === 'countdown'
        ? `<div style="position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;background:rgba(15,23,42,0.34);">
            <div style="background:#FFF8E7;border:4px solid #111;border-radius:24px;padding:18px 34px;box-shadow:8px 8px 0 #111;text-align:center;">
              <div style="font-size:16px;font-weight:900;color:#DC2626;letter-spacing:0.06em;">${escapeHtml(state.stage.emoji)} ${escapeHtml(state.stage.name.toUpperCase())}</div>
              <div style="font-family:'Lilita One',sans-serif;font-size:84px;line-height:1;color:#111;margin:4px 0;">${countdownSec}</div>
              <div style="font-size:14px;font-weight:800;color:#334155;">◀️ BELOK ▶️ · ⬆️ LOMPAT/TERJANG · 🛝 SLIDE / ⚡ FIZZ!</div>
            </div>
          </div>`
        : '';

    this.hudOverlay.innerHTML = `
      <div style="display:flex;align-items:flex-start;justify-content:space-between;gap:12px;">
        <div style="background:#FFF8E7;border:3px solid #111;border-radius:16px;padding:8px 14px;box-shadow:4px 4px 0 #111;min-width:290px;">
          <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;margin-bottom:6px;">
            <span style="font-weight:900;font-size:13px;color:#111;">${escapeHtml(state.stage.emoji)} ${escapeHtml(state.stage.name)}</span>
            <span style="font-weight:900;font-size:11px;background:#DBEAFE;color:#1D4ED8;border:2px solid #111;border-radius:999px;padding:1px 8px;">${modeBadge}</span>
          </div>
          <div style="position:relative;height:14px;background:#E2E8F0;border:2.5px solid #111;border-radius:999px;">
            <div style="position:absolute;left:0;top:0;bottom:0;width:${canPct.toFixed(1)}%;background:linear-gradient(90deg,#EF4444,#F97316);border-radius:999px 0 0 999px;"></div>
            <div style="position:absolute;left:${canPct.toFixed(1)}%;top:50%;transform:translate(-50%,-50%);font-size:16px;z-index:4;filter:drop-shadow(1px 1px 0 #111);">🥤</div>
            ${playerDots}
            <div style="position:absolute;right:-4px;top:50%;transform:translateY(-50%);font-size:15px;z-index:4;">🏁</div>
          </div>
        </div>

        <div style="display:flex;align-items:center;gap:8px;">
          <div style="background:${remainingGrace !== null ? '#EF4444' : '#FACC15'};color:${remainingGrace !== null ? '#FFF' : '#111'};border:3px solid #111;border-radius:16px;padding:8px 16px;box-shadow:4px 4px 0 #111;font-family:'Lilita One',sans-serif;font-size:24px;line-height:1;">
            ⏱ ${clockText}
          </div>
        </div>
      </div>
      ${dangerBanner}
      ${announceBanner}
      ${countdownOverlay}
    `;
  }

  dispose(): void {
    if (this.resizeObserver) {
      this.resizeObserver.disconnect();
      this.resizeObserver = null;
    }
    for (const tex of this.faceTextures.values()) tex.dispose();
    this.faceTextures.clear();
    for (const tex of this.disposableTextures) tex.dispose();
    this.disposableTextures = [];
    for (const rig of this.playerRigs.values()) {
      for (const m of rig.materials) m.dispose();
    }
    this.playerRigs.clear();
    this.obstacleVisuals.clear();
    this.pickupVisuals.clear();
    this.particles = [];
    if (this.renderer) {
      this.renderer.dispose();
      this.renderer = null;
    }
    if (this.container) {
      this.container.innerHTML = '';
      this.container = null;
    }
    this.rootEl = null;
    this.scene = null;
    this.camera = null;
    this.builtStageId = null;
  }
}
