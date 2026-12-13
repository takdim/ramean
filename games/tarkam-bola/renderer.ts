import * as THREE from 'three';
import { escapeHtml, isLowQualityMode } from '../_shared/canvas';
import type {
  TarkamBall,
  TarkamBallKind,
  TarkamBolaState,
  TarkamExpression,
  TarkamPickup,
  TarkamPlayer,
} from './simulation';

interface PlayerRig {
  group: THREE.Group;
  bodyPivot: THREE.Group;
  headMesh: THREE.Mesh;
  facePlane: THREE.Mesh;
  leftFoot: THREE.Mesh;
  rightFoot: THREE.Mesh;
  leftArm: THREE.Mesh;
  rightArm: THREE.Mesh;
  superRing: THREE.Mesh;
  superRingMat: THREE.MeshBasicMaterial;
  buffRing: THREE.Mesh;
  buffRingMat: THREE.MeshBasicMaterial;
  shadowDisc: THREE.Mesh;
  lastExpression: TarkamExpression;
}

interface BallVisual {
  group: THREE.Group;
  mesh: THREE.Mesh;
  fireAura: THREE.Mesh;
  fireAuraMat: THREE.MeshBasicMaterial;
  bombSpark: THREE.Mesh;
  groundRing: THREE.Mesh;
  groundRingMat: THREE.MeshBasicMaterial;
  shadow: THREE.Mesh;
  kind: TarkamBallKind;
}

interface PickupVisual {
  group: THREE.Group;
  iconGroup: THREE.Group;
  halo: THREE.Mesh;
}

interface BurstVisual {
  group: THREE.Group;
  ring: THREE.Mesh;
  ringMat: THREE.MeshBasicMaterial;
  sparks: Array<{ mesh: THREE.Mesh; vx: number; vy: number; vz: number }>;
}

function makeFaceTexture(expression: TarkamExpression): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, 128, 128);

  // Rosy cheeks
  ctx.fillStyle = 'rgba(255, 110, 120, 0.35)';
  ctx.beginPath();
  ctx.arc(27, 79, 12, 0, Math.PI * 2);
  ctx.arc(101, 79, 12, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = '#111111';
  ctx.fillStyle = '#111111';
  ctx.lineWidth = 7;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  if (expression === 'bonk') {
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
    ctx.arc(64, 96, 13, Math.PI * 1.15, Math.PI * 1.85);
    ctx.stroke();
  } else if (expression === 'panic') {
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.arc(42, 52, 15, 0, Math.PI * 2);
    ctx.arc(86, 52, 15, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#111111';
    ctx.beginPath();
    ctx.arc(42, 52, 5.5, 0, Math.PI * 2);
    ctx.arc(86, 52, 5.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#E11D48';
    ctx.beginPath();
    ctx.ellipse(64, 92, 14, 17, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  } else if (expression === 'kick' || expression === 'focus') {
    ctx.beginPath();
    ctx.moveTo(26, 42);
    ctx.lineTo(54, 52);
    ctx.moveTo(102, 42);
    ctx.lineTo(74, 52);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(42, 59, 8.5, 0, Math.PI * 2);
    ctx.arc(86, 59, 8.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = expression === 'kick' ? '#FF595E' : '#111111';
    ctx.beginPath();
    if (expression === 'kick') {
      ctx.arc(64, 86, 14, 0, Math.PI);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else {
      ctx.moveTo(46, 89);
      ctx.quadraticCurveTo(64, 80, 82, 89);
      ctx.stroke();
    }
  } else if (expression === 'victory') {
    ctx.beginPath();
    ctx.arc(42, 56, 12, Math.PI * 1.1, Math.PI * 1.9);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(86, 56, 12, Math.PI * 1.1, Math.PI * 1.9);
    ctx.stroke();
    ctx.fillStyle = '#FF595E';
    ctx.beginPath();
    ctx.arc(64, 77, 22, 0, Math.PI);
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

function makePitchTexture(
  colorA: string,
  colorB: string,
  lineColor: string,
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 640;
  const ctx = canvas.getContext('2d')!;

  const stripes = 12;
  const sw = canvas.width / stripes;
  for (let i = 0; i < stripes; i += 1) {
    ctx.fillStyle = i % 2 === 0 ? colorA : colorB;
    ctx.fillRect(i * sw, 0, sw + 1, canvas.height);
  }

  // Subtle mowed grass / court sheen
  ctx.strokeStyle = lineColor;
  ctx.fillStyle = lineColor;
  ctx.lineWidth = 8;

  const pad = 26;
  const w = canvas.width - pad * 2;
  const h = canvas.height - pad * 2;

  // Outer pitch lines
  ctx.strokeRect(pad, pad, w, h);

  // Halfway line
  ctx.beginPath();
  ctx.moveTo(canvas.width / 2, pad);
  ctx.lineTo(canvas.width / 2, canvas.height - pad);
  ctx.stroke();

  // Center circle & spot
  ctx.beginPath();
  ctx.arc(canvas.width / 2, canvas.height / 2, 92, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(canvas.width / 2, canvas.height / 2, 11, 0, Math.PI * 2);
  ctx.fill();

  // Left & Right penalty boxes
  const boxW = 165;
  const boxH = 320;
  const boxY = (canvas.height - boxH) / 2;
  ctx.strokeRect(pad, boxY, boxW, boxH);
  ctx.strokeRect(canvas.width - pad - boxW, boxY, boxW, boxH);

  // Goal areas
  const gBoxW = 68;
  const gBoxH = 190;
  const gBoxY = (canvas.height - gBoxH) / 2;
  ctx.strokeRect(pad, gBoxY, gBoxW, gBoxH);
  ctx.strokeRect(canvas.width - pad - gBoxW, gBoxY, gBoxW, gBoxH);

  // Penalty arcs
  ctx.beginPath();
  ctx.arc(pad + 125, canvas.height / 2, 66, -0.35 * Math.PI, 0.35 * Math.PI);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(canvas.width - pad - 125, canvas.height / 2, 66, 0.65 * Math.PI, 1.35 * Math.PI);
  ctx.stroke();

  // Corner arcs
  const cr = 26;
  ctx.beginPath();
  ctx.arc(pad, pad, cr, 0, Math.PI * 0.5);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(canvas.width - pad, pad, cr, Math.PI * 0.5, Math.PI);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(pad, canvas.height - pad, cr, -Math.PI * 0.5, 0);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(canvas.width - pad, canvas.height - pad, cr, Math.PI, Math.PI * 1.5);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function makeSoccerBallTexture(kind: TarkamBallKind): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;

  if (kind === 'fire') {
    const grad = ctx.createLinearGradient(0, 0, 256, 128);
    grad.addColorStop(0, '#FFF066');
    grad.addColorStop(0.5, '#FF6B00');
    grad.addColorStop(1, '#DC2626');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 256, 128);
    ctx.fillStyle = '#450A0A';
    for (let x = 22; x < 256; x += 52) {
      for (let y = 26; y < 128; y += 52) {
        ctx.beginPath();
        ctx.arc(x + (y % 104 === 26 ? 0 : 26), y, 13, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  } else if (kind === 'bomb') {
    ctx.fillStyle = '#1E293B';
    ctx.fillRect(0, 0, 256, 128);
    ctx.fillStyle = '#EF4444';
    ctx.fillRect(0, 48, 256, 32);
    ctx.fillStyle = '#FACC15';
    for (let x = -16; x < 272; x += 36) {
      ctx.beginPath();
      ctx.moveTo(x, 48);
      ctx.lineTo(x + 18, 48);
      ctx.lineTo(x + 8, 80);
      ctx.lineTo(x - 10, 80);
      ctx.closePath();
      ctx.fill();
    }
  } else {
    ctx.fillStyle = '#F8FAFC';
    ctx.fillRect(0, 0, 256, 128);
    ctx.strokeStyle = '#94A3B8';
    ctx.lineWidth = 2;
    for (let x = 0; x <= 256; x += 42) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, 128);
      ctx.stroke();
    }
    ctx.fillStyle = '#111827';
    const drawPentagon = (cx: number, cy: number, r: number) => {
      ctx.beginPath();
      for (let i = 0; i < 5; i += 1) {
        const a = (i / 5) * Math.PI * 2 - Math.PI / 2;
        const px = cx + Math.cos(a) * r;
        const py = cy + Math.sin(a) * r;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fill();
    };
    for (let row = 0; row < 3; row += 1) {
      for (let col = 0; col < 5; col += 1) {
        drawPentagon(col * 52 + (row % 2 === 0 ? 18 : 44), row * 44 + 20, 13);
      }
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeSpeedStripTexture(color: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#0F172A';
  ctx.fillRect(0, 0, 128, 128);
  ctx.fillStyle = color;
  for (let i = 0; i < 2; i += 1) {
    const x = i * 64 + 8;
    ctx.beginPath();
    ctx.moveTo(x, 22);
    ctx.lineTo(x + 30, 64);
    ctx.lineTo(x, 106);
    ctx.lineTo(x + 20, 106);
    ctx.lineTo(x + 50, 64);
    ctx.lineTo(x + 20, 22);
    ctx.closePath();
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(7, 1);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeGoalNetTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, 128, 128);
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.78)';
  ctx.lineWidth = 4;
  for (let i = 0; i <= 128; i += 24) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, 128);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, i);
    ctx.lineTo(128, i);
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 2);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export class TarkamBolaRenderer {
  private container: HTMLElement | null = null;
  private rootEl: HTMLDivElement | null = null;
  private canvasWrap: HTMLDivElement | null = null;
  private hudTopEl: HTMLDivElement | null = null;
  private hudBannerEl: HTMLDivElement | null = null;
  private hudOverlayEl: HTMLDivElement | null = null;
  private labelLayerEl: HTMLDivElement | null = null;

  private renderer: THREE.WebGLRenderer | null = null;
  private scene: THREE.Scene | null = null;
  private camera: THREE.PerspectiveCamera | null = null;
  private arenaGroup: THREE.Group | null = null;
  private builtArenaId: string | null = null;

  private faceTextures = new Map<TarkamExpression, THREE.CanvasTexture>();
  private ballTextures = new Map<TarkamBallKind, THREE.CanvasTexture>();
  private arenaTextures: THREE.CanvasTexture[] = [];
  private speedStripTextures: THREE.CanvasTexture[] = [];
  private leftGoalNetMat: THREE.MeshBasicMaterial | null = null;
  private rightGoalNetMat: THREE.MeshBasicMaterial | null = null;
  private rotatingPylonGroup: THREE.Group | null = null;
  private tikiFlames: THREE.Mesh[] = [];
  private auroraBands: THREE.Mesh[] = [];
  private trampolineRings: THREE.Mesh[] = [];

  private playerRigs = new Map<string, PlayerRig>();
  private ballVisuals = new Map<string, BallVisual>();
  private pickupVisuals = new Map<string, PickupVisual>();
  private burstVisuals = new Map<number, BurstVisual>();
  private labelNodes = new Map<string, HTMLDivElement>();

  private camTargetX = 0;
  private camTargetZ = 0.5;
  private lastHudKey = '';
  private lastBannerKey = '';
  private lastOverlayKey = '';
  private resizeObserver: ResizeObserver | null = null;

  mount(container: HTMLElement): void {
    if (!container) return;
    this.dispose();
    this.container = container;
    container.innerHTML = '';

    const root = document.createElement('div');
    root.className = 'relative w-full h-full min-h-0 overflow-hidden select-none bg-[#0F172A]';
    root.innerHTML = `
      <div data-role="canvas-wrap" class="absolute inset-0"></div>
      <div data-role="labels" class="pointer-events-none absolute inset-0 overflow-hidden"></div>
      <div data-role="hud-top" class="pointer-events-none absolute top-3 left-3 right-3 flex items-start justify-between gap-2 z-10"></div>
      <div data-role="hud-banner" class="pointer-events-none absolute top-20 left-1/2 -translate-x-1/2 z-15"></div>
      <div data-role="hud-overlay" class="pointer-events-none absolute inset-0 flex items-center justify-center p-4 z-20"></div>
    `;
    container.appendChild(root);

    this.rootEl = root;
    this.canvasWrap = root.querySelector('[data-role="canvas-wrap"]');
    this.labelLayerEl = root.querySelector('[data-role="labels"]');
    this.hudTopEl = root.querySelector('[data-role="hud-top"]');
    this.hudBannerEl = root.querySelector('[data-role="hud-banner"]');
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
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.display = 'block';
    this.canvasWrap?.appendChild(renderer.domElement);
    this.renderer = renderer;

    const scene = new THREE.Scene();
    this.scene = scene;

    const camera = new THREE.PerspectiveCamera(42, 16 / 9, 0.5, 190);
    camera.position.set(0, 17.5, 17.8);
    camera.lookAt(0, 0.4, 0.4);
    this.camera = camera;

    const expressions: TarkamExpression[] = ['happy', 'focus', 'panic', 'kick', 'bonk', 'victory'];
    for (const exp of expressions) {
      this.faceTextures.set(exp, makeFaceTexture(exp));
    }
    const ballKinds: TarkamBallKind[] = ['normal', 'fire', 'bomb'];
    for (const bk of ballKinds) {
      this.ballTextures.set(bk, makeSoccerBallTexture(bk));
    }

    const syncSize = () => {
      if (!this.canvasWrap || !this.renderer || !this.camera) return;
      const w = Math.max(320, this.canvasWrap.clientWidth);
      const h = Math.max(240, this.canvasWrap.clientHeight);
      this.renderer.setSize(w, h, false);
      this.camera.aspect = w / h;
      this.camera.updateProjectionMatrix();
    };
    syncSize();
    if (typeof ResizeObserver !== 'undefined' && this.canvasWrap) {
      this.resizeObserver = new ResizeObserver(syncSize);
      this.resizeObserver.observe(this.canvasWrap);
    }
  }

  private buildGoal(
    side: 'left' | 'right',
    halfW: number,
    goalHalfW: number,
    goalH: number,
    goalD: number,
    netTex: THREE.CanvasTexture,
  ): { group: THREE.Group; netMat: THREE.MeshBasicMaterial } {
    const group = new THREE.Group();
    const dir = side === 'left' ? -1 : 1;
    const xBase = dir * halfW;
    const accentColor = side === 'left' ? '#EF4444' : '#3B82F6';

    const postMat = new THREE.MeshStandardMaterial({
      color: '#FFFFFF',
      roughness: 0.25,
      metalness: 0.25,
    });
    const accentMat = new THREE.MeshStandardMaterial({
      color: accentColor,
      roughness: 0.4,
      metalness: 0.15,
    });

    const postGeo = new THREE.CylinderGeometry(0.11, 0.11, goalH, 12);
    for (const zSign of [-1, 1]) {
      const post = new THREE.Mesh(postGeo, postMat);
      post.position.set(xBase, goalH / 2, zSign * goalHalfW);
      post.castShadow = true;
      group.add(post);

      // Colored base sleeve
      const baseRing = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.42, 12), accentMat);
      baseRing.position.set(xBase, 0.21, zSign * goalHalfW);
      group.add(baseRing);

      // Back support post
      const backPost = new THREE.Mesh(postGeo, postMat);
      backPost.position.set(xBase + dir * goalD, goalH / 2, zSign * goalHalfW);
      group.add(backPost);

      // Top side bar
      const topSide = new THREE.Mesh(
        new THREE.CylinderGeometry(0.08, 0.08, goalD, 10),
        postMat,
      );
      topSide.rotation.z = Math.PI / 2;
      topSide.position.set(xBase + dir * (goalD / 2), goalH, zSign * goalHalfW);
      group.add(topSide);
    }

    // Front & back crossbars
    const crossGeo = new THREE.CylinderGeometry(0.11, 0.11, goalHalfW * 2 + 0.22, 12);
    crossGeo.rotateX(Math.PI / 2);
    const frontCross = new THREE.Mesh(crossGeo, postMat);
    frontCross.position.set(xBase, goalH, 0);
    frontCross.castShadow = true;
    group.add(frontCross);

    const backCross = new THREE.Mesh(crossGeo, accentMat);
    backCross.position.set(xBase + dir * goalD, goalH, 0);
    group.add(backCross);

    // Translucent goal net panels
    const netMat = new THREE.MeshBasicMaterial({
      map: netTex,
      color: side === 'left' ? '#FFE4E6' : '#DBEAFE',
      transparent: true,
      opacity: 0.56,
      side: THREE.DoubleSide,
    });

    const backNet = new THREE.Mesh(new THREE.PlaneGeometry(goalHalfW * 2, goalH), netMat);
    backNet.position.set(xBase + dir * goalD, goalH / 2, 0);
    backNet.rotation.y = Math.PI / 2;
    group.add(backNet);

    const topNet = new THREE.Mesh(new THREE.PlaneGeometry(goalD, goalHalfW * 2), netMat);
    topNet.position.set(xBase + dir * (goalD / 2), goalH, 0);
    topNet.rotation.x = Math.PI / 2;
    group.add(topNet);

    for (const zSign of [-1, 1]) {
      const sideNet = new THREE.Mesh(new THREE.PlaneGeometry(goalD, goalH), netMat);
      sideNet.position.set(xBase + dir * (goalD / 2), goalH / 2, zSign * goalHalfW);
      group.add(sideNet);
    }

    return { group, netMat };
  }

  private buildArena(state: TarkamBolaState): void {
    if (!this.scene) return;
    if (this.arenaGroup) {
      this.scene.remove(this.arenaGroup);
      this.arenaGroup = null;
    }
    for (const t of this.arenaTextures) t.dispose();
    this.arenaTextures = [];
    this.speedStripTextures = [];
    this.tikiFlames = [];
    this.auroraBands = [];
    this.trampolineRings = [];
    this.rotatingPylonGroup = null;

    const { arena, config } = state;
    const halfW = config.fieldHalfWidth;
    const halfD = config.fieldHalfDepth;
    this.builtArenaId = arena.id;

    this.scene.background = new THREE.Color(arena.skyTop);
    this.scene.fog = new THREE.Fog(arena.fogColor, 32, 82);

    const group = new THREE.Group();

    // Lighting
    const hemi = new THREE.HemisphereLight(arena.ambientLight, arena.skyBottom, 1.05);
    group.add(hemi);

    const sun = new THREE.DirectionalLight(arena.sunLight, 1.35);
    sun.position.set(14, 26, 15);
    if (!isLowQualityMode()) {
      sun.castShadow = true;
      sun.shadow.mapSize.set(1024, 1024);
      sun.shadow.camera.left = -18;
      sun.shadow.camera.right = 18;
      sun.shadow.camera.top = 14;
      sun.shadow.camera.bottom = -14;
      sun.shadow.camera.near = 2;
      sun.shadow.camera.far = 64;
    }
    group.add(sun);

    // Surroundings apron / base ground
    const apronColor =
      arena.id === 'pantai'
        ? '#0EA5E9'
        : arena.id === 'es'
          ? '#E0F2FE'
          : arena.id === 'atap'
            ? '#0F172A'
            : '#166534';
    const apron = new THREE.Mesh(
      new THREE.PlaneGeometry(110, 90),
      new THREE.MeshStandardMaterial({
        color: apronColor,
        roughness: arena.id === 'pantai' ? 0.35 : 0.85,
        metalness: arena.id === 'pantai' ? 0.12 : 0.04,
      }),
    );
    apron.rotation.x = -Math.PI / 2;
    apron.position.y = -0.35;
    group.add(apron);

    // Pitch surface
    const pitchTex = makePitchTexture(arena.pitchColorA, arena.pitchColorB, arena.lineColor);
    this.arenaTextures.push(pitchTex);
    const pitchMesh = new THREE.Mesh(
      new THREE.BoxGeometry(halfW * 2 + 1.2, 0.5, halfD * 2 + 1.2),
      new THREE.MeshStandardMaterial({
        map: pitchTex,
        roughness: arena.id === 'es' ? 0.14 : arena.id === 'atap' ? 0.42 : 0.78,
        metalness: arena.id === 'es' ? 0.18 : 0.05,
      }),
    );
    pitchMesh.position.y = -0.25;
    pitchMesh.receiveShadow = true;
    group.add(pitchMesh);

    // Side bounce boards & end boards (with opening for goal mouths)
    const wallMat = new THREE.MeshStandardMaterial({
      color: arena.borderColor,
      roughness: 0.45,
      metalness: arena.isElectricWalls ? 0.4 : 0.1,
      emissive: arena.isElectricWalls ? new THREE.Color(arena.borderColor) : new THREE.Color('#000000'),
      emissiveIntensity: arena.isElectricWalls ? 0.35 : 0,
    });
    const railMat = new THREE.MeshBasicMaterial({
      color: arena.wallAccentColor,
    });

    // North & South walls
    for (const zSign of [-1, 1]) {
      const board = new THREE.Mesh(new THREE.BoxGeometry(halfW * 2 + 0.6, 0.85, 0.36), wallMat);
      board.position.set(0, 0.42, zSign * (halfD + 0.22));
      board.castShadow = true;
      group.add(board);

      const rail = new THREE.Mesh(new THREE.BoxGeometry(halfW * 2 + 0.65, 0.12, 0.42), railMat);
      rail.position.set(0, 0.88, zSign * (halfD + 0.22));
      group.add(rail);
    }

    // West & East walls segmented around goal mouths
    const wingDepth = halfD - config.goalHalfWidth;
    for (const xSign of [-1, 1]) {
      for (const zSign of [-1, 1]) {
        const wing = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.85, wingDepth + 0.3), wallMat);
        wing.position.set(
          xSign * (halfW + 0.22),
          0.42,
          zSign * (config.goalHalfWidth + wingDepth / 2),
        );
        wing.castShadow = true;
        group.add(wing);

        const rail = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.12, wingDepth + 0.32), railMat);
        rail.position.set(
          xSign * (halfW + 0.22),
          0.88,
          zSign * (config.goalHalfWidth + wingDepth / 2),
        );
        group.add(rail);
      }
    }

    // 3D Goals
    const netTex = makeGoalNetTexture();
    this.arenaTextures.push(netTex);
    const leftGoal = this.buildGoal(
      'left',
      halfW,
      config.goalHalfWidth,
      config.goalHeight,
      config.goalDepth,
      netTex,
    );
    this.leftGoalNetMat = leftGoal.netMat;
    group.add(leftGoal.group);

    const rightGoal = this.buildGoal(
      'right',
      halfW,
      config.goalHalfWidth,
      config.goalHeight,
      config.goalDepth,
      netTex,
    );
    this.rightGoalNetMat = rightGoal.netMat;
    group.add(rightGoal.group);

    // 4 Corner Stadium Floodlight Towers
    const poleMat = new THREE.MeshStandardMaterial({ color: '#334155', roughness: 0.6 });
    const lampMat = new THREE.MeshBasicMaterial({ color: '#FFFBEB' });
    for (const xSign of [-1, 1]) {
      for (const zSign of [-1, 1]) {
        const tower = new THREE.Group();
        tower.position.set(xSign * (halfW + 2.2), 0, zSign * (halfD + 1.8));
        const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.26, 8.6, 8), poleMat);
        pole.position.y = 4.3;
        tower.add(pole);
        const head = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.7, 0.5), poleMat);
        head.position.set(0, 8.7, 0);
        head.lookAt(0, 0, 0);
        tower.add(head);
        const glow = new THREE.Mesh(new THREE.PlaneGeometry(1.45, 0.45), lampMat);
        glow.position.set(0, 0, 0.27);
        head.add(glow);
        group.add(tower);
      }
    }

    // Stadium-specific props & interactive hazard visuals
    if (arena.id === 'kampung') {
      // Bamboo bleacher stands along north edge
      const bambooMat = new THREE.MeshStandardMaterial({ color: '#D4A373', roughness: 0.8 });
      const roofMat = new THREE.MeshStandardMaterial({ color: '#DC2626', roughness: 0.6 });
      for (const bx of [-6.5, 0, 6.5]) {
        const stand = new THREE.Group();
        stand.position.set(bx, 0, -halfD - 2.6);
        for (let row = 0; row < 3; row += 1) {
          const bench = new THREE.Mesh(new THREE.BoxGeometry(5.2, 0.35, 0.75), bambooMat);
          bench.position.set(0, 0.5 + row * 0.6, -row * 0.75);
          stand.add(bench);
        }
        const canopy = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.16, 2.8), roofMat);
        canopy.position.set(0, 3.4, -0.8);
        canopy.rotation.x = 0.18;
        stand.add(canopy);
        group.add(stand);
      }
      // Red-white Indonesian kampung pennants along top sideline
      const flagGeo = new THREE.ConeGeometry(0.32, 0.7, 3);
      flagGeo.rotateZ(Math.PI);
      for (let i = -10; i <= 10; i += 1) {
        const flag = new THREE.Mesh(
          flagGeo,
          new THREE.MeshStandardMaterial({
            color: i % 2 === 0 ? '#EF4444' : '#FFFFFF',
            roughness: 0.5,
          }),
        );
        flag.position.set(i * 1.15, 2.8 + Math.sin(i * 0.6) * 0.15, -halfD - 1.0);
        group.add(flag);
      }
    } else if (arena.id === 'pantai') {
      // Golden sand island deck
      const sandDeck = new THREE.Mesh(
        new THREE.BoxGeometry(halfW * 2 + 8.5, 0.35, halfD * 2 + 7.5),
        new THREE.MeshStandardMaterial({ color: '#FDE68A', roughness: 0.9 }),
      );
      sandDeck.position.y = -0.4;
      group.add(sandDeck);

      // Palm trees around beach perimeter
      const trunkMat = new THREE.MeshStandardMaterial({ color: '#92400E', roughness: 0.9 });
      const leafMat = new THREE.MeshStandardMaterial({ color: '#16A34A', roughness: 0.6 });
      const palmCoords = [
        [-13.5, -8.5],
        [-5.5, -9.8],
        [5.5, -9.8],
        [13.5, -8.5],
        [-14.5, 6.2],
        [14.5, 6.2],
      ];
      for (const [px, pz] of palmCoords) {
        const palm = new THREE.Group();
        palm.position.set(px!, 0, pz!);
        const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.32, 5.2, 8), trunkMat);
        trunk.position.y = 2.6;
        trunk.rotation.z = px! < 0 ? -0.14 : 0.14;
        palm.add(trunk);
        for (let f = 0; f < 6; f += 1) {
          const frond = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.1, 0.55), leafMat);
          const a = (f / 6) * Math.PI * 2;
          frond.position.set(Math.cos(a) * 1.0, 5.1, Math.sin(a) * 1.0);
          frond.rotation.y = -a;
          frond.rotation.z = -0.32;
          palm.add(frond);
        }
        group.add(palm);
      }

      // Tiki torches
      const flameMat = new THREE.MeshBasicMaterial({ color: '#FF9500' });
      for (const tx of [-9, -3, 3, 9]) {
        const tiki = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.12, 2.2, 6), trunkMat);
        tiki.position.set(tx, 1.1, -halfD - 1.1);
        group.add(tiki);
        const flame = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.6, 6), flameMat);
        flame.position.set(tx, 2.45, -halfD - 1.1);
        group.add(flame);
        this.tikiFlames.push(flame);
      }
    } else if (arena.id === 'atap') {
      // Cyberpunk night city skyline silhouette around rooftop
      const bldgMat = new THREE.MeshStandardMaterial({ color: '#0F172A', roughness: 0.7 });
      const winColors = ['#22D3EE', '#F43F9E', '#FACC15'];
      for (let i = 0; i < 14; i += 1) {
        const bx = -22 + i * 3.4;
        const h = 5 + ((i * 7) % 9);
        const bldg = new THREE.Mesh(new THREE.BoxGeometry(2.6, h, 2.6), bldgMat);
        bldg.position.set(bx, h / 2 - 4, -halfD - 7.5 - (i % 3) * 2.2);
        group.add(bldg);
        const strip = new THREE.Mesh(
          new THREE.BoxGeometry(2.66, 0.16, 2.66),
          new THREE.MeshBasicMaterial({ color: winColors[i % winColors.length] }),
        );
        strip.position.set(bx, h - 4.2, bldg.position.z);
        group.add(strip);
      }
    } else if (arena.id === 'es') {
      // Aurora borealis sky ribbons
      const auroraColors = ['#2DD4BF', '#38BDF8', '#A855F7'];
      for (let i = 0; i < 3; i += 1) {
        const band = new THREE.Mesh(
          new THREE.PlaneGeometry(36, 3.2),
          new THREE.MeshBasicMaterial({
            color: auroraColors[i],
            transparent: true,
            opacity: 0.28,
            side: THREE.DoubleSide,
          }),
        );
        band.position.set((i - 1) * 4, 13 + i * 1.4, -halfD - 14);
        band.rotation.z = (i - 1) * 0.08;
        group.add(band);
        this.auroraBands.push(band);
      }

      // Snowbanks & frosted pines
      const snowMat = new THREE.MeshStandardMaterial({ color: '#F0F9FF', roughness: 0.8 });
      const pineMat = new THREE.MeshStandardMaterial({ color: '#0F766E', roughness: 0.7 });
      for (let i = -4; i <= 4; i += 1) {
        const mound = new THREE.Mesh(new THREE.SphereGeometry(2.1, 10, 8), snowMat);
        mound.scale.set(1.5, 0.55, 1.0);
        mound.position.set(i * 3.5, -0.1, -halfD - 2.6);
        group.add(mound);
        if (Math.abs(i) >= 2) {
          const tree = new THREE.Mesh(new THREE.ConeGeometry(1.1, 3.8, 7), pineMat);
          tree.position.set(i * 3.4, 1.9, -halfD - 3.4);
          group.add(tree);
        }
      }
    }

    // Arena Bumpers (Pantai giant beach balls)
    for (const b of arena.bumpers) {
      const bumperGroup = new THREE.Group();
      bumperGroup.position.set(b.x, b.radius * 0.85, b.z);
      const sphere = new THREE.Mesh(
        new THREE.SphereGeometry(b.radius, 18, 14),
        new THREE.MeshStandardMaterial({ color: b.color, roughness: 0.25 }),
      );
      sphere.castShadow = true;
      bumperGroup.add(sphere);
      const band = new THREE.Mesh(
        new THREE.TorusGeometry(b.radius * 0.98, 0.14, 10, 24),
        new THREE.MeshBasicMaterial({ color: b.stripeColor }),
      );
      band.rotation.x = Math.PI / 2;
      bumperGroup.add(band);
      group.add(bumperGroup);
    }

    // Arena Trampolines (Pantai sand launch pads)
    for (const t of arena.trampolines) {
      const pad = new THREE.Mesh(
        new THREE.CylinderGeometry(t.radius, t.radius * 1.1, 0.24, 24),
        new THREE.MeshStandardMaterial({ color: '#0284C7', roughness: 0.35 }),
      );
      pad.position.set(t.x, 0.12, t.z);
      group.add(pad);

      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(t.radius * 0.82, 0.11, 10, 24),
        new THREE.MeshBasicMaterial({ color: '#FFE066' }),
      );
      ring.rotation.x = Math.PI / 2;
      ring.position.set(t.x, 0.26, t.z);
      group.add(ring);
      this.trampolineRings.push(ring);
    }

    // Arena Speed Strips (Futsal Atap Kota)
    for (const s of arena.speedStrips) {
      const stripTex = makeSpeedStripTexture(s.color);
      this.arenaTextures.push(stripTex);
      this.speedStripTextures.push(stripTex);
      const mesh = new THREE.Mesh(
        new THREE.PlaneGeometry(s.width, s.depth),
        new THREE.MeshBasicMaterial({ map: stripTex, transparent: true, opacity: 0.92 }),
      );
      mesh.rotation.x = -Math.PI / 2;
      mesh.position.set(s.x, 0.04, s.z);
      group.add(mesh);
    }

    // Rotating Ice Pylon (Stadion Es Kutub)
    if (arena.rotatingPylon) {
      const py = arena.rotatingPylon;
      const pylonGroup = new THREE.Group();
      pylonGroup.position.set(py.x, 0, py.z);

      const iceMat = new THREE.MeshStandardMaterial({
        color: '#38BDF8',
        emissive: '#0284C7',
        emissiveIntensity: 0.35,
        roughness: 0.15,
        metalness: 0.25,
      });
      const hub = new THREE.Mesh(
        new THREE.CylinderGeometry(py.hubRadius, py.hubRadius * 1.1, 1.5, 8),
        iceMat,
      );
      hub.position.y = 0.75;
      hub.castShadow = true;
      pylonGroup.add(hub);

      const arm = new THREE.Mesh(
        new THREE.BoxGeometry(py.armLength * 2, 0.75, py.armRadius * 1.9),
        new THREE.MeshStandardMaterial({
          color: '#7DD3FC',
          emissive: '#38BDF8',
          emissiveIntensity: 0.4,
          roughness: 0.2,
        }),
      );
      arm.position.y = 0.62;
      arm.castShadow = true;
      pylonGroup.add(arm);

      const crystal = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.62, 0),
        new THREE.MeshBasicMaterial({ color: '#E0F2FE' }),
      );
      crystal.position.y = 2.05;
      pylonGroup.add(crystal);

      group.add(pylonGroup);
      this.rotatingPylonGroup = pylonGroup;
    }

    this.scene.add(group);
    this.arenaGroup = group;
  }

  private getOrCreatePlayerRig(p: TarkamPlayer): PlayerRig {
    const existing = this.playerRigs.get(p.id);
    if (existing) return existing;

    const group = new THREE.Group();
    const bodyPivot = new THREE.Group();
    group.add(bodyPivot);

    const teamHex = p.team === 'red' ? '#EF4444' : '#2563EB';
    const teamMat = new THREE.MeshStandardMaterial({ color: teamHex, roughness: 0.42 });
    const playerColorMat = new THREE.MeshStandardMaterial({ color: p.color, roughness: 0.4 });
    const whiteMat = new THREE.MeshStandardMaterial({ color: '#FFFFFF', roughness: 0.45 });
    const shoeMat = new THREE.MeshStandardMaterial({ color: '#1E293B', roughness: 0.5 });

    // Torso (Team jersey)
    const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.42, 0.68, 14), teamMat);
    torso.position.y = 0.66;
    torso.castShadow = true;
    bodyPivot.add(torso);

    // Jersey white band
    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.4, 0.16, 14), whiteMat);
    band.position.y = 0.68;
    bodyPivot.add(band);

    // Head (Personal color)
    const headMesh = new THREE.Mesh(new THREE.SphereGeometry(0.42, 16, 14), playerColorMat);
    headMesh.position.y = 1.24;
    headMesh.castShadow = true;
    bodyPivot.add(headMesh);

    // Expressive face decal plane
    const faceMat = new THREE.MeshBasicMaterial({
      map: this.faceTextures.get(p.expression) ?? this.faceTextures.get('happy')!,
      transparent: true,
    });
    const facePlane = new THREE.Mesh(new THREE.PlaneGeometry(0.56, 0.56), faceMat);
    facePlane.position.set(0, 1.24, 0.39);
    bodyPivot.add(facePlane);

    // Feet / soccer cleats
    const footGeo = new THREE.BoxGeometry(0.24, 0.2, 0.36);
    const leftFoot = new THREE.Mesh(footGeo, shoeMat);
    leftFoot.position.set(-0.2, 0.14, 0.05);
    leftFoot.castShadow = true;
    bodyPivot.add(leftFoot);

    const rightFoot = new THREE.Mesh(footGeo, shoeMat);
    rightFoot.position.set(0.2, 0.14, 0.05);
    rightFoot.castShadow = true;
    bodyPivot.add(rightFoot);

    // Arms
    const armGeo = new THREE.SphereGeometry(0.14, 10, 10);
    const leftArm = new THREE.Mesh(armGeo, playerColorMat);
    leftArm.position.set(-0.46, 0.72, 0);
    bodyPivot.add(leftArm);

    const rightArm = new THREE.Mesh(armGeo, playerColorMat);
    rightArm.position.set(0.46, 0.72, 0);
    bodyPivot.add(rightArm);

    // Personal color ring on ground (makes team vs individual identity instant!)
    const idRing = new THREE.Mesh(
      new THREE.RingGeometry(0.52, 0.66, 24),
      new THREE.MeshBasicMaterial({
        color: p.color,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.9,
      }),
    );
    idRing.rotation.x = -Math.PI / 2;
    idRing.position.y = 0.04;
    group.add(idRing);

    // Super-ready golden aura ring
    const superRingMat = new THREE.MeshBasicMaterial({
      color: '#FACC15',
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.88,
    });
    const superRing = new THREE.Mesh(new THREE.RingGeometry(0.72, 0.94, 24), superRingMat);
    superRing.rotation.x = -Math.PI / 2;
    superRing.position.y = 0.06;
    superRing.visible = false;
    group.add(superRing);

    // Buff ring (speed or magnet)
    const buffRingMat = new THREE.MeshBasicMaterial({
      color: '#38BDF8',
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.75,
    });
    const buffRing = new THREE.Mesh(new THREE.TorusGeometry(0.68, 0.05, 8, 20), buffRingMat);
    buffRing.rotation.x = Math.PI / 2;
    buffRing.position.y = 0.45;
    buffRing.visible = false;
    bodyPivot.add(buffRing);

    // Ground shadow disc
    const shadowDisc = new THREE.Mesh(
      new THREE.CircleGeometry(0.52, 18),
      new THREE.MeshBasicMaterial({
        color: '#000000',
        transparent: true,
        opacity: 0.32,
      }),
    );
    shadowDisc.rotation.x = -Math.PI / 2;
    shadowDisc.position.y = 0.025;
    group.add(shadowDisc);

    this.scene?.add(group);
    const rig: PlayerRig = {
      group,
      bodyPivot,
      headMesh,
      facePlane,
      leftFoot,
      rightFoot,
      leftArm,
      rightArm,
      superRing,
      superRingMat,
      buffRing,
      buffRingMat,
      shadowDisc,
      lastExpression: p.expression,
    };
    this.playerRigs.set(p.id, rig);
    return rig;
  }

  private getOrCreateBallVisual(ball: TarkamBall): BallVisual {
    const existing = this.ballVisuals.get(ball.id);
    if (existing) return existing;

    const group = new THREE.Group();
    const tex = this.ballTextures.get(ball.kind) ?? this.ballTextures.get('normal')!;
    const mesh = new THREE.Mesh(
      new THREE.SphereGeometry(ball.radius, 20, 16),
      new THREE.MeshStandardMaterial({
        map: tex,
        roughness: ball.kind === 'fire' ? 0.25 : 0.38,
        metalness: ball.kind === 'bomb' ? 0.35 : 0.08,
        emissive: ball.kind === 'fire' ? new THREE.Color('#FF6B00') : new THREE.Color('#000000'),
        emissiveIntensity: ball.kind === 'fire' ? 0.45 : 0,
      }),
    );
    mesh.castShadow = true;
    group.add(mesh);

    // Fire aura shell (for Super Kick & Bola Api)
    const fireAuraMat = new THREE.MeshBasicMaterial({
      color: '#FF7B00',
      transparent: true,
      opacity: 0.45,
      wireframe: false,
    });
    const fireAura = new THREE.Mesh(new THREE.SphereGeometry(ball.radius * 1.38, 12, 10), fireAuraMat);
    fireAura.visible = false;
    group.add(fireAura);

    // Bomb fuse spark
    const bombSpark = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.22, 0),
      new THREE.MeshBasicMaterial({ color: '#FDE047' }),
    );
    bombSpark.visible = ball.kind === 'bomb';
    group.add(bombSpark);

    // Ground aerial drop ring / bomb danger ring
    const groundRingMat = new THREE.MeshBasicMaterial({
      color: ball.kind === 'bomb' ? '#EF4444' : '#FFFFFF',
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.65,
    });
    const groundRing = new THREE.Mesh(new THREE.RingGeometry(0.45, 0.62, 22), groundRingMat);
    groundRing.rotation.x = -Math.PI / 2;
    groundRing.position.y = 0.05;
    group.add(groundRing);

    const shadow = new THREE.Mesh(
      new THREE.CircleGeometry(ball.radius * 1.05, 16),
      new THREE.MeshBasicMaterial({ color: '#000000', transparent: true, opacity: 0.36 }),
    );
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.y = 0.03;
    group.add(shadow);

    this.scene?.add(group);
    const vis: BallVisual = {
      group,
      mesh,
      fireAura,
      fireAuraMat,
      bombSpark,
      groundRing,
      groundRingMat,
      shadow,
      kind: ball.kind,
    };
    this.ballVisuals.set(ball.id, vis);
    return vis;
  }

  private getOrCreatePickupVisual(pk: TarkamPickup): PickupVisual {
    const existing = this.pickupVisuals.get(pk.id);
    if (existing) return existing;

    const group = new THREE.Group();
    const iconGroup = new THREE.Group();
    group.add(iconGroup);

    const color =
      pk.kind === 'speed' ? '#38BDF8' : pk.kind === 'chili' ? '#EF4444' : '#C084FC';

    if (pk.kind === 'speed') {
      const cup = new THREE.Mesh(
        new THREE.CylinderGeometry(0.26, 0.18, 0.52, 10),
        new THREE.MeshStandardMaterial({ color: '#F59E0B', emissive: '#D97706', emissiveIntensity: 0.3 }),
      );
      iconGroup.add(cup);
      const bolt = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.24, 0),
        new THREE.MeshBasicMaterial({ color: '#38BDF8' }),
      );
      bolt.position.y = 0.36;
      iconGroup.add(bolt);
    } else if (pk.kind === 'chili') {
      const pod = new THREE.Mesh(
        new THREE.ConeGeometry(0.22, 0.68, 8),
        new THREE.MeshStandardMaterial({ color: '#EF4444', emissive: '#DC2626', emissiveIntensity: 0.45 }),
      );
      pod.rotation.z = 0.4;
      iconGroup.add(pod);
      const stem = new THREE.Mesh(
        new THREE.CylinderGeometry(0.05, 0.05, 0.22, 6),
        new THREE.MeshStandardMaterial({ color: '#22C55E' }),
      );
      stem.position.set(0.14, 0.34, 0);
      iconGroup.add(stem);
    } else {
      const torus = new THREE.Mesh(
        new THREE.TorusGeometry(0.28, 0.1, 10, 18, Math.PI * 1.4),
        new THREE.MeshStandardMaterial({ color: '#C084FC', emissive: '#9333EA', emissiveIntensity: 0.4 }),
      );
      iconGroup.add(torus);
    }

    const halo = new THREE.Mesh(
      new THREE.RingGeometry(0.45, 0.66, 20),
      new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide, transparent: true, opacity: 0.72 }),
    );
    halo.rotation.x = -Math.PI / 2;
    halo.position.y = 0.05;
    group.add(halo);

    this.scene?.add(group);
    const vis: PickupVisual = { group, iconGroup, halo };
    this.pickupVisuals.set(pk.id, vis);
    return vis;
  }

  private syncBursts(state: TarkamBolaState): void {
    if (!this.scene) return;
    const activeIds = new Set(state.bursts.map((b) => b.id));
    for (const [id, vis] of this.burstVisuals.entries()) {
      if (!activeIds.has(id)) {
        this.scene.remove(vis.group);
        this.burstVisuals.delete(id);
      }
    }

    const lowQ = isLowQualityMode();
    for (const b of state.bursts) {
      let vis = this.burstVisuals.get(b.id);
      if (!vis) {
        const group = new THREE.Group();
        group.position.set(b.x, b.y, b.z);
        const ringMat = new THREE.MeshBasicMaterial({
          color: b.color,
          side: THREE.DoubleSide,
          transparent: true,
          opacity: 0.9,
        });
        const ring = new THREE.Mesh(new THREE.RingGeometry(0.28, 0.52, 20), ringMat);
        ring.rotation.x = -Math.PI / 2;
        group.add(ring);

        const count =
          b.kind === 'goal' || b.kind === 'bomb'
            ? lowQ
              ? 8
              : 18
            : lowQ
              ? 4
              : 9;
        const sparks: BurstVisual['sparks'] = [];
        const confettiPalette = [b.color, '#FFD23F', '#FFFFFF', '#38BDF8'];
        for (let i = 0; i < count; i += 1) {
          const angle = (i / count) * Math.PI * 2;
          const speed = (b.kind === 'goal' || b.kind === 'bomb' ? 6.5 : 4.0) + (i % 3) * 1.6;
          const mesh = new THREE.Mesh(
            new THREE.BoxGeometry(0.18, 0.18, 0.18),
            new THREE.MeshBasicMaterial({
              color: confettiPalette[i % confettiPalette.length],
            }),
          );
          group.add(mesh);
          sparks.push({
            mesh,
            vx: Math.cos(angle) * speed,
            vy: 3.2 + (i % 4) * 1.4,
            vz: Math.sin(angle) * speed,
          });
        }

        this.scene.add(group);
        vis = { group, ring, ringMat, sparks };
        this.burstVisuals.set(b.id, vis);
      }

      const progress = Math.min(1, b.age / Math.max(0.05, b.duration));
      const scale = 0.6 + progress * (b.kind === 'bomb' || b.kind === 'goal' ? 5.2 : 2.6);
      vis.ring.scale.setScalar(scale);
      vis.ringMat.opacity = Math.max(0, 1 - progress);

      for (const s of vis.sparks) {
        s.mesh.position.set(
          s.vx * b.age,
          Math.max(-b.y + 0.1, s.vy * b.age - 6.5 * b.age * b.age),
          s.vz * b.age,
        );
        s.mesh.rotation.x += 0.18;
        s.mesh.rotation.y += 0.22;
        s.mesh.scale.setScalar(Math.max(0.05, 1 - progress));
      }
    }
  }

  private renderHud(
    state: TarkamBolaState,
    phase: 'idle' | 'countdown' | 'playing' | 'finished',
    countdownSec: number,
  ): void {
    if (this.hudTopEl) {
      const secs = state.overtime
        ? Math.ceil(state.overtimeRemaining)
        : Math.ceil(state.timeRemaining);
      const mm = Math.floor(secs / 60);
      const ss = String(secs % 60).padStart(2, '0');
      const clockText = state.overtime ? `⚡ GOLDEN ${ss}d` : `${mm}:${ss}`;
      const modeBadge = state.mode === 'rusuh' ? '🔥 BOLA RUSUH' : '⚽ LAGA TIM';

      const hudKey = `${state.redScore}-${state.blueScore}-${clockText}-${state.arena.id}-${state.mode}-${state.overtime}`;
      if (hudKey !== this.lastHudKey) {
        this.lastHudKey = hudKey;
        this.hudTopEl.innerHTML = `
          <div class="px-3 py-1.5 rounded-2xl bg-white/95 border-[3px] border-ink shadow-brutal-xs flex items-center gap-2">
            <span class="text-base">${escapeHtml(state.arena.emoji)}</span>
            <span class="font-display text-xs sm:text-sm text-ink">${escapeHtml(state.arena.name)}</span>
          </div>

          <div class="px-4 py-1.5 rounded-2xl bg-ink text-white border-[3px] border-white/90 shadow-brutal flex items-center gap-3">
            <div class="flex items-center gap-1.5">
              <span class="w-3 h-3 rounded-full bg-[#EF4444] border border-white"></span>
              <span class="font-display text-xs sm:text-sm text-[#FCA5A5]">MERAH</span>
              <span class="font-display text-2xl sm:text-3xl leading-none text-white">${state.redScore}</span>
            </div>
            <div class="px-2.5 py-0.5 rounded-xl ${state.overtime ? 'bg-[#FACC15] text-ink animate-pulse' : 'bg-white/15 text-white'} font-display text-xs sm:text-sm tracking-wide">
              ${escapeHtml(clockText)}
            </div>
            <div class="flex items-center gap-1.5">
              <span class="font-display text-2xl sm:text-3xl leading-none text-white">${state.blueScore}</span>
              <span class="font-display text-xs sm:text-sm text-[#93C5FD]">BIRU</span>
              <span class="w-3 h-3 rounded-full bg-[#3B82F6] border border-white"></span>
            </div>
          </div>

          <div class="px-3 py-1.5 rounded-2xl bg-yellow border-[3px] border-ink shadow-brutal-xs font-display text-xs sm:text-sm text-ink">
            ${escapeHtml(modeBadge)}
          </div>
        `;
      }
    }

    if (this.hudBannerEl) {
      const bannerKey = `${state.actionBanner}|${state.actionBannerSub}|${state.actionBannerColor}`;
      if (bannerKey !== this.lastBannerKey) {
        this.lastBannerKey = bannerKey;
        if (state.actionBanner) {
          this.hudBannerEl.innerHTML = `
            <div class="px-5 py-2.5 rounded-2xl border-[3px] border-ink shadow-brutal text-center text-white" style="background:${escapeHtml(state.actionBannerColor)}">
              <div class="font-display text-xl sm:text-2xl tracking-wide drop-shadow">${escapeHtml(state.actionBanner)}</div>
              ${
                state.actionBannerSub
                  ? `<div class="text-xs sm:text-sm font-black text-white/95">${escapeHtml(state.actionBannerSub)}</div>`
                  : ''
              }
            </div>
          `;
        } else {
          this.hudBannerEl.innerHTML = '';
        }
      }
    }

    if (this.hudOverlayEl) {
      const overlayKey = `${phase}-${countdownSec}-${state.redScore}-${state.blueScore}-${state.isGoldenGoal}`;
      if (overlayKey !== this.lastOverlayKey) {
        this.lastOverlayKey = overlayKey;
        if (phase === 'countdown') {
          this.hudOverlayEl.innerHTML = `
            <div class="px-8 py-6 rounded-3xl bg-white/95 border-[4px] border-ink shadow-brutal text-center">
              <div class="font-display text-sm uppercase tracking-widest text-ink/70 mb-1">${escapeHtml(state.arena.emoji)} ${escapeHtml(state.arena.name)}</div>
              <div class="font-display text-7xl text-[#EF4444] leading-none">${countdownSec}</div>
              <div class="mt-2 text-xs sm:text-sm font-black text-ink">🔴 TIM MERAH vs TIM BIRU 🔵 · KICKOFF!</div>
            </div>
          `;
        } else if (phase === 'finished') {
          const winnerText =
            state.redScore > state.blueScore
              ? '🔴 TIM MERAH JUARA!'
              : state.blueScore > state.redScore
                ? '🔵 TIM BIRU JUARA!'
                : '🤝 HASIL IMBANG!';
          this.hudOverlayEl.innerHTML = `
            <div class="px-8 py-6 rounded-3xl bg-yellow border-[4px] border-ink shadow-brutal text-center">
              <div class="font-display text-3xl sm:text-4xl text-ink">${escapeHtml(winnerText)}</div>
              <div class="mt-1 font-display text-xl text-ink/85">${state.redScore} - ${state.blueScore}${state.isGoldenGoal ? ' · ⚡ GOLDEN GOAL!' : ''}</div>
            </div>
          `;
        } else {
          this.hudOverlayEl.innerHTML = '';
        }
      }
    }
  }

  private updateLabels(state: TarkamBolaState): void {
    if (!this.labelLayerEl || !this.camera || !this.canvasWrap) return;
    const width = this.canvasWrap.clientWidth;
    const height = this.canvasWrap.clientHeight;
    if (width <= 0 || height <= 0) return;

    const proj = new THREE.Vector3();
    for (const p of state.players) {
      let node = this.labelNodes.get(p.id);
      if (!node) {
        node = document.createElement('div');
        node.className = 'absolute -translate-x-1/2 -translate-y-full flex flex-col items-center';
        this.labelLayerEl.appendChild(node);
        this.labelNodes.set(p.id, node);
      }

      proj.set(p.x, p.y + 2.05, p.z).project(this.camera);
      if (proj.z > 1) {
        node.style.display = 'none';
        continue;
      }
      node.style.display = 'flex';
      node.style.left = `${(proj.x * 0.5 + 0.5) * width}px`;
      node.style.top = `${(-proj.y * 0.5 + 0.5) * height}px`;

      const bubbleHtml = p.bubbleText
        ? `<div class="mb-0.5 px-2 py-0.5 rounded-xl bg-yellow text-ink border-[2px] border-ink text-[11px] font-black whitespace-nowrap shadow-brutal-xs">${escapeHtml(p.bubbleText)}</div>`
        : '';
      const dotColor = p.team === 'red' ? '#EF4444' : '#3B82F6';
      const superStar = p.superCharge >= state.config.superChargeMax ? ' 🔥' : '';
      const nameHtml = `<div class="px-2 py-0.5 rounded-full bg-white/95 text-ink border-[2px] border-ink text-[11px] font-black whitespace-nowrap shadow-brutal-xs flex items-center gap-1"><span class="inline-block w-2 h-2 rounded-full" style="background:${dotColor}"></span>${escapeHtml(p.name)}${superStar}</div>`;

      const nextHtml = `${bubbleHtml}${nameHtml}`;
      if (node.dataset.html !== nextHtml) {
        node.dataset.html = nextHtml;
        node.innerHTML = nextHtml;
      }
    }
  }

  render(
    state: TarkamBolaState,
    phase: 'idle' | 'countdown' | 'playing' | 'finished',
    countdownSec: number,
    dt: number,
  ): void {
    if (!this.renderer || !this.scene || !this.camera) return;

    if (this.builtArenaId !== state.arena.id) {
      this.buildArena(state);
    }

    // Animate stadium elements
    for (const tex of this.speedStripTextures) {
      tex.offset.x -= dt * 2.6;
    }
    if (this.rotatingPylonGroup) {
      this.rotatingPylonGroup.rotation.y = -state.pylonAngle;
    }
    for (let i = 0; i < this.tikiFlames.length; i += 1) {
      const f = this.tikiFlames[i]!;
      f.scale.set(
        0.9 + Math.sin(state.elapsed * 16 + i) * 0.14,
        0.85 + Math.cos(state.elapsed * 20 + i) * 0.22,
        0.9 + Math.sin(state.elapsed * 16 + i) * 0.14,
      );
    }
    for (let i = 0; i < this.auroraBands.length; i += 1) {
      const band = this.auroraBands[i]!;
      band.position.y = 12.8 + i * 1.3 + Math.sin(state.elapsed * 1.4 + i) * 0.6;
    }
    for (const ring of this.trampolineRings) {
      ring.scale.setScalar(0.95 + Math.sin(state.elapsed * 6) * 0.08);
    }

    // Flash scored goal net dramatically
    if (this.leftGoalNetMat && this.rightGoalNetMat) {
      const flashing = state.goalFlashTimer > 0 && Math.floor(state.elapsed * 12) % 2 === 0;
      this.leftGoalNetMat.color.set(
        flashing && state.lastScoringTeam === 'blue' ? '#FACC15' : '#FFE4E6',
      );
      this.leftGoalNetMat.opacity =
        flashing && state.lastScoringTeam === 'blue' ? 0.92 : 0.56;
      this.rightGoalNetMat.color.set(
        flashing && state.lastScoringTeam === 'red' ? '#FACC15' : '#DBEAFE',
      );
      this.rightGoalNetMat.opacity =
        flashing && state.lastScoringTeam === 'red' ? 0.92 : 0.56;
    }

    // Update 3D players
    for (const p of state.players) {
      const rig = this.getOrCreatePlayerRig(p);
      rig.group.position.set(p.x, 0, p.z);
      rig.bodyPivot.position.y = Math.max(0, p.y);
      rig.bodyPivot.rotation.y = Math.atan2(p.facingX, p.facingZ);

      // Header/salto forward tilt or stun wobble
      if (p.headerAnimTimer > 0) {
        rig.bodyPivot.rotation.x = Math.sin((p.headerAnimTimer / 0.36) * Math.PI) * 0.55;
      } else if (p.stunTimer > 0) {
        rig.bodyPivot.rotation.z = Math.sin(state.elapsed * 26) * 0.22;
        rig.bodyPivot.rotation.x = 0;
      } else {
        rig.bodyPivot.rotation.x = 0;
        rig.bodyPivot.rotation.z = 0;
      }

      const speed = Math.hypot(p.vx, p.vz);
      const cycle = state.elapsed * (8 + speed * 0.75);
      const amp = Math.min(1, speed / 6.5);
      if (p.kickAnimTimer > 0) {
        rig.rightFoot.position.set(0.2, 0.22, 0.44);
        rig.leftFoot.position.set(-0.2, 0.14, -0.15);
      } else {
        rig.leftFoot.position.set(-0.2, 0.14, 0.05 + Math.sin(cycle) * 0.24 * amp);
        rig.rightFoot.position.set(0.2, 0.14, 0.05 - Math.sin(cycle) * 0.24 * amp);
      }
      rig.leftArm.position.set(-0.46, 0.72, -Math.sin(cycle) * 0.2 * amp);
      rig.rightArm.position.set(0.46, 0.72, Math.sin(cycle) * 0.2 * amp);

      // Super-ready aura ring
      const superReady = p.superCharge >= state.config.superChargeMax;
      rig.superRing.visible = superReady;
      if (superReady) {
        rig.superRing.rotation.z += dt * 4.5;
        rig.superRing.scale.setScalar(1 + Math.sin(state.elapsed * 10) * 0.12);
      }

      // Active buff ring
      if (p.magnetTimer > 0 || p.speedBoostTimer > 0) {
        rig.buffRing.visible = true;
        rig.buffRingMat.color.set(p.magnetTimer > 0 ? '#C084FC' : '#38BDF8');
        rig.buffRing.rotation.z += dt * 5;
      } else {
        rig.buffRing.visible = false;
      }

      rig.shadowDisc.scale.setScalar(Math.max(0.45, 1 - Math.max(0, p.y) * 0.1));

      if (rig.lastExpression !== p.expression) {
        rig.lastExpression = p.expression;
        const fMat = rig.facePlane.material as THREE.MeshBasicMaterial;
        fMat.map = this.faceTextures.get(p.expression) ?? this.faceTextures.get('happy')!;
        fMat.needsUpdate = true;
      }
    }

    // Update 3D balls
    const activeBallIds = new Set(state.balls.map((b) => b.id));
    for (const [id, vis] of this.ballVisuals.entries()) {
      if (!activeBallIds.has(id)) {
        this.scene.remove(vis.group);
        this.ballVisuals.delete(id);
      }
    }
    for (const b of state.balls) {
      const vis = this.getOrCreateBallVisual(b);
      vis.group.position.set(b.x, 0, b.z);
      vis.mesh.position.y = b.y;
      vis.mesh.rotation.set(b.rotX, 0, b.rotZ);

      const onFire = b.kind === 'fire' || b.fireTrailTimer > 0;
      vis.fireAura.visible = onFire;
      if (onFire) {
        vis.fireAura.position.y = b.y;
        const pulse = 1 + Math.sin(state.elapsed * 24) * 0.15;
        vis.fireAura.scale.setScalar(pulse);
      }

      if (b.kind === 'bomb') {
        vis.bombSpark.visible = true;
        vis.bombSpark.position.set(0, b.y + b.radius + 0.18, 0);
        const urgent = b.fuseLeft <= 2.4;
        vis.bombSpark.scale.setScalar(0.8 + Math.abs(Math.sin(state.elapsed * (urgent ? 30 : 14))) * 0.7);
        vis.groundRing.visible = true;
        vis.groundRingMat.color.set('#EF4444');
        vis.groundRing.scale.setScalar(1.2 + Math.sin(state.elapsed * (urgent ? 20 : 8)) * 0.25);
      } else {
        vis.bombSpark.visible = false;
        vis.groundRing.visible = b.y > b.radius + 0.55;
        vis.groundRingMat.color.set(onFire ? '#FF7B00' : '#FFFFFF');
        vis.groundRing.scale.setScalar(Math.max(0.7, 1.35 - b.y * 0.08));
      }

      vis.shadow.scale.setScalar(Math.max(0.4, 1 - Math.max(0, b.y - b.radius) * 0.1));
    }

    // Update 3D pickups
    const activePkIds = new Set(state.pickups.map((pk) => pk.id));
    for (const [id, vis] of this.pickupVisuals.entries()) {
      if (!activePkIds.has(id)) {
        this.scene.remove(vis.group);
        this.pickupVisuals.delete(id);
      }
    }
    for (const pk of state.pickups) {
      const vis = this.getOrCreatePickupVisual(pk);
      vis.group.position.set(pk.x, 0, pk.z);
      vis.iconGroup.position.y = 0.75 + Math.sin(state.elapsed * 4.5 + pk.age) * 0.16;
      vis.iconGroup.rotation.y += dt * 2.4;
      vis.halo.scale.setScalar(0.95 + Math.sin(state.elapsed * 5) * 0.1);
    }

    this.syncBursts(state);

    // Smooth dynamic 3/4 broadcast camera framing the primary ball & action
    const focusBall = state.balls.find((b) => b.isPrimary) ?? state.balls[0];
    const desiredX = focusBall ? focusBall.x * 0.34 : 0;
    const desiredZ = focusBall ? 0.4 + focusBall.z * 0.22 : 0.4;
    const lerpFactor = Math.min(1, dt * 4.5);
    this.camTargetX += (desiredX - this.camTargetX) * lerpFactor;
    this.camTargetZ += (desiredZ - this.camTargetZ) * lerpFactor;

    const shakeAmt = state.cameraShake * 0.55;
    const shakeX = shakeAmt > 0 ? Math.sin(state.elapsed * 66) * shakeAmt : 0;
    const shakeY = shakeAmt > 0 ? Math.cos(state.elapsed * 52) * shakeAmt : 0;

    this.camera.position.set(
      this.camTargetX + shakeX,
      16.8 + shakeY,
      17.4 + this.camTargetZ * 0.45,
    );
    this.camera.lookAt(this.camTargetX * 0.85, 0.4, this.camTargetZ * 0.7);

    this.renderer.render(this.scene, this.camera);
    this.renderHud(state, phase, countdownSec);
    this.updateLabels(state);
  }

  dispose(): void {
    if (this.resizeObserver) {
      this.resizeObserver.disconnect();
      this.resizeObserver = null;
    }
    for (const tex of this.faceTextures.values()) tex.dispose();
    this.faceTextures.clear();
    for (const tex of this.ballTextures.values()) tex.dispose();
    this.ballTextures.clear();
    for (const tex of this.arenaTextures) tex.dispose();
    this.arenaTextures = [];
    this.speedStripTextures = [];

    this.playerRigs.clear();
    this.ballVisuals.clear();
    this.pickupVisuals.clear();
    this.burstVisuals.clear();
    this.labelNodes.clear();
    this.tikiFlames = [];
    this.auroraBands = [];
    this.trampolineRings = [];
    this.rotatingPylonGroup = null;
    this.leftGoalNetMat = null;
    this.rightGoalNetMat = null;
    this.builtArenaId = null;

    if (this.renderer) {
      this.renderer.dispose();
      this.renderer = null;
    }
    this.scene = null;
    this.camera = null;
    this.arenaGroup = null;
    if (this.rootEl && this.container && this.rootEl.parentNode === this.container) {
      this.container.removeChild(this.rootEl);
    }
    this.rootEl = null;
    this.container = null;
  }
}
