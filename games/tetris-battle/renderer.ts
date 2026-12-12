import * as THREE from 'three';
import {
  CELL_COLORS,
  KIND_TO_CELL,
  TARGET_MODE_META,
  TETRIS_MODES,
  TETRIS_THEMES,
  type TetrisThemeId,
  type TetrominoKind,
} from './config';
import {
  getGhostRow,
  getNextPieces,
  getPendingGarbageCount,
  getPieceCells,
  getPlayerMood,
  getStackHeight,
  resolveTargetId,
  TETROMINO_SHAPES,
  type TetrisMood,
  type TetrisPlayerState,
  type TetrisSimEvent,
  type TetrisState,
} from './simulation';

const CELL = 0.72;
const BOARD_W = 10 * CELL; // 7.2
const BOARD_H = 20 * CELL; // 14.4
const PREVIEW_SCALE = 0.44;
const MAX_SOLID_INSTANCES = 3800;
const MAX_GHOST_INSTANCES = 80;

interface BoardRig {
  playerId: string;
  root: THREE.Group;
  basePos: THREE.Vector3;
  baseRotY: number;
  frameMat: THREE.MeshStandardMaterial;
  garbageBarMesh: THREE.Mesh;
  garbageBarMat: THREE.MeshStandardMaterial;
  targetRing: THREE.Mesh;
  targetRingMat: THREE.MeshBasicMaterial;
  koOverlayMesh: THREE.Mesh;
  hitOverlayMesh: THREE.Mesh;
  hitOverlayMat: THREE.MeshBasicMaterial;
  // Hold/Next anchors in local board coordinates
  holdCenter: THREE.Vector3;
  nextCenters: THREE.Vector3[];
}

interface AttackOrb {
  group: THREE.Group;
  start: THREE.Vector3;
  control: THREE.Vector3;
  end: THREE.Vector3;
  progress: number;
  duration: number;
  color: number;
  lines: number;
  targetId: string;
}

interface ShardParticle {
  mesh: THREE.Mesh;
  vx: number;
  vy: number;
  vz: number;
  rx: number;
  ry: number;
  life: number;
  maxLife: number;
}

interface FloatingBgPiece {
  group: THREE.Group;
  baseY: number;
  speed: number;
  phase: number;
  rotSpeedX: number;
  rotSpeedY: number;
}

function createBeveledBlockGeometry(size = 0.92, depth = 0.72): THREE.ExtrudeGeometry {
  const half = size * 0.42;
  const r = size * 0.1;
  const shape = new THREE.Shape();
  shape.moveTo(-half + r, -half);
  shape.lineTo(half - r, -half);
  shape.quadraticCurveTo(half, -half, half, -half + r);
  shape.lineTo(half, half - r);
  shape.quadraticCurveTo(half, half, half - r, half);
  shape.lineTo(-half + r, half);
  shape.quadraticCurveTo(-half, half, -half, half - r);
  shape.lineTo(-half, -half + r);
  shape.quadraticCurveTo(-half, -half, -half + r, -half);

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: depth * 0.75,
    bevelEnabled: true,
    bevelThickness: depth * 0.14,
    bevelSize: size * 0.08,
    bevelSegments: 2,
    curveSegments: 4,
  });
  geo.center();
  return geo;
}

function createSkyTexture(topHex: string, bottomHex: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const grad = ctx.createLinearGradient(0, 0, 0, 256);
    grad.addColorStop(0, topHex);
    grad.addColorStop(1, bottomHex);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 64, 256);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createBoardGridTexture(bgHex: string, gridRgba: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 1024;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = bgHex;
    ctx.fillRect(0, 0, 512, 1024);

    // Subtle vertical depth gradient
    const g = ctx.createLinearGradient(0, 0, 0, 1024);
    g.addColorStop(0, 'rgba(255,255,255,0.06)');
    g.addColorStop(0.5, 'rgba(0,0,0,0)');
    g.addColorStop(1, 'rgba(0,0,0,0.22)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 512, 1024);

    // 10 x 20 crisp grid lines
    ctx.strokeStyle = gridRgba;
    ctx.lineWidth = 2;
    const cellW = 512 / 10;
    const cellH = 1024 / 20;
    for (let c = 1; c < 10; c += 1) {
      ctx.beginPath();
      ctx.moveTo(c * cellW, 0);
      ctx.lineTo(c * cellW, 1024);
      ctx.stroke();
    }
    for (let r = 1; r < 20; r += 1) {
      ctx.beginPath();
      ctx.moveTo(0, r * cellH);
      ctx.lineTo(512, r * cellH);
      ctx.stroke();
    }

    // Subtle danger horizon line at row 16 (top 4 rows)
    ctx.strokeStyle = 'rgba(244, 63, 94, 0.35)';
    ctx.setLineDash([10, 8]);
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(0, 4 * cellH);
    ctx.lineTo(512, 4 * cellH);
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createPanelLabelTexture(text: string, accentHex: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 64;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.clearRect(0, 0, 256, 64);
    ctx.fillStyle = accentHex;
    ctx.font = '900 34px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, 128, 34);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createRetroSunTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.clearRect(0, 0, 512, 512);
    const grad = ctx.createLinearGradient(0, 40, 0, 472);
    grad.addColorStop(0, '#FFF176');
    grad.addColorStop(0.45, '#FF9F1C');
    grad.addColorStop(1, '#FF006E');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(256, 256, 230, 0, Math.PI * 2);
    ctx.fill();

    // Synthwave horizontal scan cutouts in lower half
    ctx.globalCompositeOperation = 'destination-out';
    const cuts = [
      [270, 8],
      [302, 12],
      [338, 16],
      [378, 22],
      [424, 28],
    ];
    for (const [y, h] of cuts) {
      ctx.fillRect(0, y!, 512, h!);
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function buildFaceSvg(color: string, mood: TetrisMood): string {
  const bg = color || '#A855F7';
  let eyes = '';
  let mouth = '';
  let extra = '';

  if (mood === 'ko') {
    eyes = `
      <path d="M11 12 L17 18 M17 12 L11 18" stroke="#111827" stroke-width="2.6" stroke-linecap="round"/>
      <path d="M23 12 L29 18 M29 12 L23 18" stroke="#111827" stroke-width="2.6" stroke-linecap="round"/>
    `;
    mouth = `<path d="M14 27 Q20 23 26 27" fill="none" stroke="#111827" stroke-width="2.4" stroke-linecap="round"/>`;
  } else if (mood === 'panic') {
    eyes = `
      <circle cx="14" cy="15" r="4" fill="#FFFFFF" stroke="#111827" stroke-width="1.8"/>
      <circle cx="14" cy="15" r="1.6" fill="#111827"/>
      <circle cx="26" cy="15" r="4" fill="#FFFFFF" stroke="#111827" stroke-width="1.8"/>
      <circle cx="26" cy="15" r="1.6" fill="#111827"/>
    `;
    mouth = `<ellipse cx="20" cy="26.5" rx="4.2" ry="5" fill="#EF4444" stroke="#111827" stroke-width="1.8"/>`;
    extra = `<path d="M33 9 C35 12 35 15 33 16 C31 15 31 12 33 9 Z" fill="#38BDF8" stroke="#0284C7" stroke-width="1"/>`;
  } else if (mood === 'hype') {
    eyes = `
      <path d="M10 16 Q14 10 18 16" fill="none" stroke="#111827" stroke-width="2.6" stroke-linecap="round"/>
      <path d="M22 16 Q26 10 30 16" fill="none" stroke="#111827" stroke-width="2.6" stroke-linecap="round"/>
    `;
    mouth = `<path d="M12 22 Q20 33 28 22 Z" fill="#F43F5E" stroke="#111827" stroke-width="2"/>`;
    extra = `<circle cx="9" cy="21" r="2.2" fill="#FDE047"/><circle cx="31" cy="21" r="2.2" fill="#FDE047"/>`;
  } else if (mood === 'happy') {
    eyes = `
      <circle cx="14" cy="15" r="2.6" fill="#111827"/>
      <circle cx="26" cy="15" r="2.6" fill="#111827"/>
      <circle cx="15" cy="14" r="0.9" fill="#FFFFFF"/>
      <circle cx="27" cy="14" r="0.9" fill="#FFFFFF"/>
    `;
    mouth = `<path d="M13 23 Q20 30 27 23" fill="none" stroke="#111827" stroke-width="2.5" stroke-linecap="round"/>`;
  } else {
    // focus
    eyes = `
      <path d="M10 11 L17 13.5" stroke="#111827" stroke-width="2.2" stroke-linecap="round"/>
      <path d="M30 11 L23 13.5" stroke="#111827" stroke-width="2.2" stroke-linecap="round"/>
      <circle cx="14" cy="16" r="2.4" fill="#111827"/>
      <circle cx="26" cy="16" r="2.4" fill="#111827"/>
    `;
    mouth = `<path d="M15 25 Q20 27 25 25" fill="none" stroke="#111827" stroke-width="2.3" stroke-linecap="round"/>`;
  }

  return `<svg viewBox="0 0 40 40" width="32" height="32" style="display:block;flex-shrink:0">
    <circle cx="20" cy="20" r="18" fill="${mood === 'ko' ? '#64748B' : bg}" stroke="#0F172A" stroke-width="3"/>
    ${eyes}${mouth}${extra}
  </svg>`;
}

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function formatClock(sec: number): string {
  const s = Math.max(0, Math.ceil(sec));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${m}:${rem.toString().padStart(2, '0')}`;
}

export class TetrisBattleRenderer {
  private container: HTMLElement | null = null;
  private canvasWrap: HTMLDivElement | null = null;
  private hudOverlay: HTMLDivElement | null = null;
  private labelsLayer: HTMLDivElement | null = null;

  private renderer: THREE.WebGLRenderer | null = null;
  private scene: THREE.Scene | null = null;
  private camera: THREE.PerspectiveCamera | null = null;
  private resizeObserver: ResizeObserver | null = null;

  private stageGroup: THREE.Group | null = null;
  private boardsGroup: THREE.Group | null = null;
  private solidBlocksMesh: THREE.InstancedMesh | null = null;
  private ghostBlocksMesh: THREE.InstancedMesh | null = null;
  private blockGeo: THREE.BufferGeometry | null = null;
  private shardGeo: THREE.BufferGeometry | null = null;
  private orbGeo: THREE.SphereGeometry | null = null;
  private haloGeo: THREE.TorusGeometry | null = null;

  private boardRigs = new Map<string, BoardRig>();
  private floatingBgPieces: FloatingBgPiece[] = [];
  private attackOrbs: AttackOrb[] = [];
  private shards: ShardParticle[] = [];
  private disposableTextures: THREE.Texture[] = [];

  private builtSignature: string | null = null;
  private baseCamPos = new THREE.Vector3(0, 1.5, 36);
  private baseCamLook = new THREE.Vector3(0, 0.2, 0);
  private animTime = 0;
  private hudThrottle = 0;

  private readonly tmpMatrix = new THREE.Matrix4();
  private readonly tmpPos = new THREE.Vector3();
  private readonly tmpColor = new THREE.Color();
  private readonly tmpProj = new THREE.Vector3();

  mount(container: HTMLElement): void {
    if (!container) return;
    this.container = container;
    container.innerHTML = '';
    container.style.position = 'relative';
    container.style.overflow = 'hidden';
    container.style.background = '#0D0826';

    const wrap = document.createElement('div');
    wrap.style.position = 'absolute';
    wrap.style.inset = '0';
    container.appendChild(wrap);
    this.canvasWrap = wrap;

    const labels = document.createElement('div');
    labels.style.position = 'absolute';
    labels.style.inset = '0';
    labels.style.pointerEvents = 'none';
    labels.style.overflow = 'hidden';
    container.appendChild(labels);
    this.labelsLayer = labels;

    const hud = document.createElement('div');
    hud.style.position = 'absolute';
    hud.style.inset = '0';
    hud.style.pointerEvents = 'none';
    container.appendChild(hud);
    this.hudOverlay = hud;

    const scene = new THREE.Scene();
    this.scene = scene;

    const w = Math.max(320, container.clientWidth || 1280);
    const h = Math.max(240, container.clientHeight || 720);

    const camera = new THREE.PerspectiveCamera(44, w / h, 0.5, 240);
    this.camera = camera;

    try {
      const renderer = new THREE.WebGLRenderer({
        antialias: true,
        powerPreference: 'high-performance',
      });
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      renderer.setSize(w, h);
      renderer.shadowMap.enabled = true;
      renderer.shadowMap.type = THREE.PCFShadowMap;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.12;
      wrap.appendChild(renderer.domElement);
      this.renderer = renderer;
    } catch {
      // Graceful fallback in headless test environments without WebGL
      this.renderer = null;
    }

    this.blockGeo = createBeveledBlockGeometry(CELL * 0.94, CELL * 0.85);
    this.shardGeo = new THREE.BoxGeometry(CELL * 0.42, CELL * 0.42, CELL * 0.42);
    this.orbGeo = new THREE.SphereGeometry(0.46, 12, 12);
    this.haloGeo = new THREE.TorusGeometry(0.7, 0.1, 8, 20);

    const solidMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.22,
      metalness: 0.14,
    });
    const solidMesh = new THREE.InstancedMesh(this.blockGeo, solidMat, MAX_SOLID_INSTANCES);
    solidMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    solidMesh.count = 0;
    solidMesh.frustumCulled = false;
    solidMesh.castShadow = true;
    solidMesh.receiveShadow = true;
    scene.add(solidMesh);
    this.solidBlocksMesh = solidMesh;

    const ghostMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.28,
      depthWrite: false,
    });
    const ghostMesh = new THREE.InstancedMesh(this.blockGeo, ghostMat, MAX_GHOST_INSTANCES);
    ghostMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    ghostMesh.count = 0;
    ghostMesh.frustumCulled = false;
    scene.add(ghostMesh);
    this.ghostBlocksMesh = ghostMesh;

    if (typeof ResizeObserver !== 'undefined') {
      this.resizeObserver = new ResizeObserver(() => {
        if (!this.container || !this.renderer || !this.camera) return;
        const nw = Math.max(320, this.container.clientWidth);
        const nh = Math.max(240, this.container.clientHeight);
        this.camera.aspect = nw / nh;
        this.camera.updateProjectionMatrix();
        this.renderer.setSize(nw, nh);
        this.updateCameraFraming(this.boardRigs.size);
      });
      this.resizeObserver.observe(container);
    }
  }

  resetVisuals(): void {
    this.builtSignature = null;
    this.animTime = 0;
    this.hudThrottle = 0;
    this.clearDynamicEffects();
  }

  unmount(): void {
    this.resizeObserver?.disconnect();
    this.resizeObserver = null;
    this.clearDynamicEffects();
    this.disposeStageAndBoards();

    this.blockGeo?.dispose();
    this.shardGeo?.dispose();
    this.orbGeo?.dispose();
    this.haloGeo?.dispose();
    this.blockGeo = null;
    this.shardGeo = null;
    this.orbGeo = null;
    this.haloGeo = null;

    if (this.solidBlocksMesh) {
      (this.solidBlocksMesh.material as THREE.Material).dispose();
      this.solidBlocksMesh = null;
    }
    if (this.ghostBlocksMesh) {
      (this.ghostBlocksMesh.material as THREE.Material).dispose();
      this.ghostBlocksMesh = null;
    }
    if (this.renderer) {
      this.renderer.dispose();
      this.renderer = null;
    }

    this.scene = null;
    this.camera = null;
    if (this.container) {
      this.container.innerHTML = '';
      this.container = null;
    }
    this.canvasWrap = null;
    this.labelsLayer = null;
    this.hudOverlay = null;
  }

  private clearDynamicEffects(): void {
    if (this.scene) {
      for (const orb of this.attackOrbs) this.scene.remove(orb.group);
      for (const s of this.shards) this.scene.remove(s.mesh);
    }
    this.attackOrbs = [];
    this.shards = [];
  }

  private disposeStageAndBoards(): void {
    if (this.scene) {
      if (this.stageGroup) this.scene.remove(this.stageGroup);
      if (this.boardsGroup) this.scene.remove(this.boardsGroup);
    }
    for (const tex of this.disposableTextures) {
      tex.dispose();
    }
    this.disposableTextures = [];
    this.stageGroup = null;
    this.boardsGroup = null;
    this.boardRigs.clear();
    this.floatingBgPieces = [];
  }

  // -------------------------------------------------------------------------
  // Build 3D Stage Theme & Player Boards
  // -------------------------------------------------------------------------

  private rebuildWorld(state: TetrisState): void {
    if (!this.scene) return;
    this.disposeStageAndBoards();

    const theme = TETRIS_THEMES[state.theme];
    const pal = theme.palette;

    // Sky & Fog
    const skyTex = createSkyTexture(pal.skyTop, pal.skyBottom);
    this.disposableTextures.push(skyTex);
    this.scene.background = skyTex;
    this.scene.fog = new THREE.Fog(pal.fogColor, 55, 165);

    const stage = new THREE.Group();
    this.stageGroup = stage;
    this.scene.add(stage);

    // Lighting
    const ambient = new THREE.AmbientLight(pal.ambientColor, pal.ambientIntensity);
    stage.add(ambient);

    const hemi = new THREE.HemisphereLight(pal.keyLightColor, pal.floorColor, 0.55);
    stage.add(hemi);

    const keyLight = new THREE.DirectionalLight(pal.keyLightColor, 1.35);
    keyLight.position.set(16, 28, 34);
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.camera.near = 4;
    keyLight.shadow.camera.far = 110;
    keyLight.shadow.camera.left = -45;
    keyLight.shadow.camera.right = 45;
    keyLight.shadow.camera.top = 32;
    keyLight.shadow.camera.bottom = -32;
    stage.add(keyLight);

    const rimLeft = new THREE.PointLight(pal.accentPrimary, 2.6, 85);
    rimLeft.position.set(-28, 12, 16);
    stage.add(rimLeft);

    const rimRight = new THREE.PointLight(pal.accentSecondary, 2.6, 85);
    rimRight.position.set(28, 12, 16);
    stage.add(rimRight);

    // Reflective Arcade Floor + Neon Grid
    const floorY = state.players.length > 4 ? -17.5 : -9.6;
    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(180, 120),
      new THREE.MeshStandardMaterial({
        color: pal.floorColor,
        roughness: 0.35,
        metalness: 0.5,
      }),
    );
    floor.rotation.x = -Math.PI / 2;
    floor.position.set(0, floorY, -14);
    floor.receiveShadow = true;
    stage.add(floor);

    const grid = new THREE.GridHelper(140, 44, pal.gridLineColor, pal.accentPrimary);
    grid.position.set(0, floorY + 0.04, -14);
    (grid.material as THREE.Material).transparent = true;
    (grid.material as THREE.Material).opacity = 0.45;
    stage.add(grid);

    // Theme-specific 3D stage architecture
    this.buildThemeBackdrop(stage, state.theme, floorY);

    // Floating decorative 3D tetrominoes in far background
    const bgKinds: TetrominoKind[] = ['T', 'L', 'I', 'S', 'Z', 'J'];
    bgKinds.forEach((kind, i) => {
      const grp = new THREE.Group();
      const mat = new THREE.MeshStandardMaterial({
        color: CELL_COLORS[KIND_TO_CELL[kind]].num,
        emissive: CELL_COLORS[KIND_TO_CELL[kind]].emissive,
        emissiveIntensity: 0.8,
        roughness: 0.25,
        metalness: 0.2,
      });
      const cubeGeo = new THREE.BoxGeometry(1.1, 1.1, 1.1);
      for (const [dc, dr] of TETROMINO_SHAPES[kind][0]) {
        const m = new THREE.Mesh(cubeGeo, mat);
        m.position.set(dc * 1.15, dr * 1.15, 0);
        grp.add(m);
      }
      const side = i % 2 === 0 ? -1 : 1;
      const bx = side * (28 + (i % 3) * 9);
      const by = -4 + (i % 3) * 8;
      const bz = -24 - (i % 3) * 7;
      grp.position.set(bx, by, bz);
      stage.add(grp);
      this.floatingBgPieces.push({
        group: grp,
        baseY: by,
        speed: 0.6 + i * 0.13,
        phase: i * 1.4,
        rotSpeedX: 0.25 + (i % 2) * 0.12,
        rotSpeedY: 0.35 + (i % 3) * 0.1,
      });
    });

    // Build all Player Board Rigs
    const boardsGroup = new THREE.Group();
    this.boardsGroup = boardsGroup;
    this.scene.add(boardsGroup);

    const boardGridTex = createBoardGridTexture(pal.boardBgColor, pal.boardGridColor);
    const holdLabelTex = createPanelLabelTexture('HOLD', '#E2E8F0');
    const nextLabelTex = createPanelLabelTexture('NEXT', '#E2E8F0');
    this.disposableTextures.push(boardGridTex, holdLabelTex, nextLabelTex);

    const n = state.players.length;
    const isTwoRows = n > 4;
    const topRowCount = isTwoRows ? Math.ceil(n / 2) : n;
    const botRowCount = isTwoRows ? n - topRowCount : 0;

    state.players.forEach((p, idx) => {
      let rowIdx = 0;
      let colIdx = idx;
      let rowSize = topRowCount;
      if (isTwoRows && idx >= topRowCount) {
        rowIdx = 1;
        colIdx = idx - topRowCount;
        rowSize = botRowCount;
      }

      const spacingX = n <= 2 ? 14.8 : n <= 4 ? 13.4 : 13.1;
      const xOffset = (colIdx - (rowSize - 1) / 2) * spacingX;
      const yOffset = isTwoRows ? (rowIdx === 0 ? 8.8 : -8.5) : 0.0;
      const norm = rowSize > 1 ? (colIdx / (rowSize - 1)) * 2 - 1 : 0; // -1 .. +1
      const zOffset = isTwoRows
        ? (rowIdx === 0 ? -1.0 : 0.8) + Math.abs(norm) * 0.7
        : Math.abs(norm) * 1.1;
      const rotY = -norm * (n <= 2 ? 0.06 : 0.085);

      const rig = this.createBoardRig(
        p,
        new THREE.Vector3(xOffset, yOffset, zOffset),
        rotY,
        boardGridTex,
        holdLabelTex,
        nextLabelTex,
      );
      boardsGroup.add(rig.root);
      this.boardRigs.set(p.id, rig);
    });

    this.updateCameraFraming(n);
  }

  private buildThemeBackdrop(stage: THREE.Group, themeId: TetrisThemeId, floorY: number): void {
    const pal = TETRIS_THEMES[themeId].palette;

    if (themeId === 'neon_arcade') {
      // Twin glowing arcade portals + neon light columns
      const ringMat = new THREE.MeshBasicMaterial({
        color: pal.accentPrimary,
        transparent: true,
        opacity: 0.35,
      });
      const ring1 = new THREE.Mesh(new THREE.TorusGeometry(24, 0.32, 10, 64), ringMat);
      ring1.position.set(0, 2, -26);
      stage.add(ring1);

      const ring2 = new THREE.Mesh(
        new THREE.TorusGeometry(32, 0.25, 10, 64),
        new THREE.MeshBasicMaterial({ color: pal.accentSecondary, transparent: true, opacity: 0.28 }),
      );
      ring2.position.set(0, 2, -32);
      stage.add(ring2);

      for (const sx of [-38, -24, 24, 38]) {
        const pillar = new THREE.Mesh(
          new THREE.CylinderGeometry(0.45, 0.45, 36, 10),
          new THREE.MeshBasicMaterial({
            color: sx < 0 ? pal.accentPrimary : pal.accentSecondary,
            transparent: true,
            opacity: 0.4,
          }),
        );
        pillar.position.set(sx, floorY + 18, -22);
        stage.add(pillar);
      }
    } else if (themeId === 'cyber_tokyo') {
      // Glowing skyline skyscrapers
      const towerMat = new THREE.MeshStandardMaterial({
        color: 0x0b172a,
        roughness: 0.55,
        metalness: 0.4,
      });
      const heights = [26, 38, 22, 44, 30, 36, 28, 42, 24, 34];
      heights.forEach((h, i) => {
        const x = (i - 4.5) * 11;
        const z = -34 - (i % 3) * 8;
        const tower = new THREE.Mesh(new THREE.BoxGeometry(6.5, h, 6.5), towerMat);
        tower.position.set(x, floorY + h / 2, z);
        stage.add(tower);

        // Neon vertical edge strip on each skyscraper
        const strip = new THREE.Mesh(
          new THREE.BoxGeometry(0.32, h * 0.85, 0.32),
          new THREE.MeshBasicMaterial({
            color: i % 2 === 0 ? pal.accentPrimary : pal.accentSecondary,
          }),
        );
        strip.position.set(x + (i % 2 === 0 ? 3.2 : -3.2), floorY + h * 0.5, z + 3.3);
        stage.add(strip);
      });
    } else {
      // Retro Sunset: giant striped synthwave sun + glowing horizon beam
      const sunTex = createRetroSunTexture();
      this.disposableTextures.push(sunTex);
      const sun = new THREE.Mesh(
        new THREE.PlaneGeometry(42, 42),
        new THREE.MeshBasicMaterial({ map: sunTex, transparent: true, fog: false }),
      );
      sun.position.set(0, 7, -46);
      stage.add(sun);

      const horizonBar = new THREE.Mesh(
        new THREE.BoxGeometry(140, 0.35, 0.35),
        new THREE.MeshBasicMaterial({ color: pal.accentPrimary }),
      );
      horizonBar.position.set(0, floorY + 0.3, -38);
      stage.add(horizonBar);

      // Synthwave pyramids flanking the sun
      const pyrMat = new THREE.MeshStandardMaterial({
        color: 0x260c38,
        roughness: 0.7,
        metalness: 0.25,
      });
      for (const [px, py, pz, s] of [
        [-36, floorY + 8, -36, 16],
        [36, floorY + 8, -36, 16],
        [-22, floorY + 5, -40, 11],
        [22, floorY + 5, -40, 11],
      ]) {
        const cone = new THREE.Mesh(new THREE.ConeGeometry(s!, s! * 1.05, 4), pyrMat);
        cone.position.set(px!, py!, pz!);
        cone.rotation.y = Math.PI / 4;
        stage.add(cone);
      }
    }
  }

  private createBoardRig(
    player: TetrisPlayerState,
    basePos: THREE.Vector3,
    baseRotY: number,
    gridTex: THREE.CanvasTexture,
    holdLabelTex: THREE.CanvasTexture,
    nextLabelTex: THREE.CanvasTexture,
  ): BoardRig {
    const root = new THREE.Group();
    root.position.copy(basePos);
    root.rotation.y = baseRotY;

    const pColor = new THREE.Color(player.color || '#A855F7');

    // Backboard with 10x20 grid texture
    const backPlane = new THREE.Mesh(
      new THREE.PlaneGeometry(BOARD_W, BOARD_H),
      new THREE.MeshStandardMaterial({
        map: gridTex,
        roughness: 0.55,
        metalness: 0.15,
      }),
    );
    backPlane.position.set(0, 0, -CELL * 0.45);
    backPlane.receiveShadow = true;
    root.add(backPlane);

    // 3D Glowing Frame around the board
    const frameMat = new THREE.MeshStandardMaterial({
      color: pColor,
      emissive: pColor,
      emissiveIntensity: 0.45,
      roughness: 0.25,
      metalness: 0.35,
    });
    const thick = 0.26;
    const depth = CELL * 1.1;

    const leftWall = new THREE.Mesh(new THREE.BoxGeometry(thick, BOARD_H + thick * 2, depth), frameMat);
    leftWall.position.set(-BOARD_W / 2 - thick / 2, 0, 0);
    root.add(leftWall);

    const rightWall = new THREE.Mesh(new THREE.BoxGeometry(thick, BOARD_H + thick * 2, depth), frameMat);
    rightWall.position.set(BOARD_W / 2 + thick / 2, 0, 0);
    root.add(rightWall);

    const botWall = new THREE.Mesh(new THREE.BoxGeometry(BOARD_W + thick * 2, thick, depth), frameMat);
    botWall.position.set(0, -BOARD_H / 2 - thick / 2, 0);
    root.add(botWall);

    const topWall = new THREE.Mesh(new THREE.BoxGeometry(BOARD_W + thick * 2, thick * 0.7, depth), frameMat);
    topWall.position.set(0, BOARD_H / 2 + thick * 0.35, 0);
    root.add(topWall);

    // Left Side: Incoming Garbage Meter Tube & Dynamic Red Bar
    const meterX = -BOARD_W / 2 - thick - 0.32;
    const meterBg = new THREE.Mesh(
      new THREE.BoxGeometry(0.32, BOARD_H, 0.32),
      new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.7 }),
    );
    meterBg.position.set(meterX, 0, -0.1);
    root.add(meterBg);

    const garbageBarMat = new THREE.MeshStandardMaterial({
      color: 0xff2a55,
      emissive: 0xff1133,
      emissiveIntensity: 0.9,
      roughness: 0.2,
    });
    const garbageBarMesh = new THREE.Mesh(new THREE.BoxGeometry(0.36, 1.0, 0.38), garbageBarMat);
    garbageBarMesh.position.set(meterX, -BOARD_H / 2, 0);
    garbageBarMesh.visible = false;
    root.add(garbageBarMesh);

    // Left-Top: HOLD Pocket
    const panelBgMat = new THREE.MeshStandardMaterial({
      color: 0x0b1022,
      roughness: 0.55,
      metalness: 0.2,
    });
    const holdX = -BOARD_W / 2 - 1.65;
    const holdY = BOARD_H / 2 - 1.5;
    const holdPanel = new THREE.Mesh(new THREE.BoxGeometry(2.15, 2.3, 0.25), panelBgMat);
    holdPanel.position.set(holdX, holdY, -0.32);
    root.add(holdPanel);

    const holdLabel = new THREE.Mesh(
      new THREE.PlaneGeometry(1.8, 0.45),
      new THREE.MeshBasicMaterial({ map: holdLabelTex, transparent: true }),
    );
    holdLabel.position.set(holdX, holdY + 1.45, -0.15);
    root.add(holdLabel);

    // Right-Top: NEXT Queue Pocket (3 pieces)
    const nextX = BOARD_W / 2 + 1.65;
    const nextTopY = BOARD_H / 2 - 3.35;
    const nextPanel = new THREE.Mesh(new THREE.BoxGeometry(2.15, 6.2, 0.25), panelBgMat);
    nextPanel.position.set(nextX, nextTopY, -0.32);
    root.add(nextPanel);

    const nextLabel = new THREE.Mesh(
      new THREE.PlaneGeometry(1.8, 0.45),
      new THREE.MeshBasicMaterial({ map: nextLabelTex, transparent: true }),
    );
    nextLabel.position.set(nextX, BOARD_H / 2 - 0.05, -0.15);
    root.add(nextLabel);

    const nextCenters = [
      new THREE.Vector3(nextX, BOARD_H / 2 - 1.35, 0.05),
      new THREE.Vector3(nextX, BOARD_H / 2 - 3.35, 0.05),
      new THREE.Vector3(nextX, BOARD_H / 2 - 5.35, 0.05),
    ];

    // Target Glow Border Ring (visible when opponents are aiming at this board)
    const targetRingMat = new THREE.MeshBasicMaterial({
      color: 0xffd60a,
      transparent: true,
      opacity: 0.0,
    });
    const targetRing = new THREE.Mesh(
      new THREE.RingGeometry(4.6, 4.95, 4),
      targetRingMat,
    );
    targetRing.rotation.z = Math.PI / 4;
    targetRing.scale.set(1.18, 2.22, 1);
    targetRing.position.set(0, 0, -0.5);
    root.add(targetRing);

    // Hit Flash Overlay
    const hitOverlayMat = new THREE.MeshBasicMaterial({
      color: 0xff3b5c,
      transparent: true,
      opacity: 0,
      depthWrite: false,
    });
    const hitOverlayMesh = new THREE.Mesh(new THREE.PlaneGeometry(BOARD_W, BOARD_H), hitOverlayMat);
    hitOverlayMesh.position.set(0, 0, 0.52);
    root.add(hitOverlayMesh);

    // KO Shattered Dim Overlay
    const koOverlayMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(BOARD_W + 0.3, BOARD_H + 0.3),
      new THREE.MeshBasicMaterial({
        color: 0x090d16,
        transparent: true,
        opacity: 0.66,
        depthWrite: false,
      }),
    );
    koOverlayMesh.position.set(0, 0, 0.56);
    koOverlayMesh.visible = false;
    root.add(koOverlayMesh);

    return {
      playerId: player.id,
      root,
      basePos: basePos.clone(),
      baseRotY,
      frameMat,
      garbageBarMesh,
      garbageBarMat,
      targetRing,
      targetRingMat,
      koOverlayMesh,
      hitOverlayMesh,
      hitOverlayMat,
      holdCenter: new THREE.Vector3(holdX, holdY - 0.1, 0.05),
      nextCenters,
    };
  }

  private updateCameraFraming(playerCount: number): void {
    if (!this.camera) return;
    const n = Math.max(2, playerCount);
    const isTwoRows = n > 4;
    const cols = isTwoRows ? Math.ceil(n / 2) : n;
    const spacingX = n <= 2 ? 14.8 : n <= 4 ? 13.4 : 13.1;

    // Total content bounds including side Hold/Next pockets and HUD header/footer margins
    const spanW = (cols - 1) * spacingX + 12.8;
    const spanH = isTwoRows ? 35.8 : 20.6;

    const vFovRad = THREE.MathUtils.degToRad(this.camera.fov);
    const aspect = Math.max(0.9, this.camera.aspect || 16 / 9);
    const hFovRad = 2 * Math.atan(Math.tan(vFovRad / 2) * aspect);

    const distForH = (spanH / 2) / Math.tan(vFovRad / 2);
    const distForW = (spanW / 2) / Math.tan(hFovRad / 2);
    const dist = Math.max(distForH, distForW) * 1.07 + 2.2;

    this.baseCamPos.set(0, isTwoRows ? 1.6 : 1.3, dist);
    this.baseCamLook.set(0, isTwoRows ? 0.3 : 0.4, 0);
    this.camera.position.copy(this.baseCamPos);
    this.camera.lookAt(this.baseCamLook);
  }

  // -------------------------------------------------------------------------
  // Event Visual Effects (3D Attack Orbs, Line-Clear Shards, KO Explosion)
  // -------------------------------------------------------------------------

  private boardCellToWorld(rig: BoardRig, col: number, row: number, zLocal = 0): THREE.Vector3 {
    const lx = (col - 4.5) * CELL;
    const ly = (row - 9.5) * CELL;
    return new THREE.Vector3(lx, ly, zLocal).applyMatrix4(rig.root.matrixWorld);
  }

  private spawnShardBurst(
    worldPos: THREE.Vector3,
    colorNum: number,
    count: number,
    speed = 8,
  ): void {
    if (!this.scene || !this.shardGeo) return;
    const mat = new THREE.MeshStandardMaterial({
      color: colorNum,
      emissive: colorNum,
      emissiveIntensity: 0.45,
      roughness: 0.3,
    });
    for (let i = 0; i < count; i += 1) {
      if (this.shards.length > 260) break;
      const mesh = new THREE.Mesh(this.shardGeo, mat);
      mesh.position.copy(worldPos);
      const ang = (i / Math.max(1, count)) * Math.PI * 2 + Math.random() * 0.5;
      const spd = speed * (0.45 + Math.random() * 0.8);
      this.scene.add(mesh);
      this.shards.push({
        mesh,
        vx: Math.cos(ang) * spd,
        vy: 2.0 + Math.random() * speed * 0.75,
        vz: 2.5 + Math.random() * 6.5,
        rx: (Math.random() - 0.5) * 10,
        ry: (Math.random() - 0.5) * 10,
        life: 0.55 + Math.random() * 0.4,
        maxLife: 0.95,
      });
    }
  }

  spawnEventEffects(events: TetrisSimEvent[], state: TetrisState): void {
    if (!this.scene) return;
    // Ensure board world matrices are fresh
    this.boardsGroup?.updateMatrixWorld(true);

    for (const ev of events) {
      if (ev.type === 'line_clear') {
        const rig = this.boardRigs.get(ev.playerId);
        const player = state.players.find((p) => p.id === ev.playerId);
        if (!rig || !player) continue;
        const burstColor = ev.lines >= 4
          ? 0xffd60a
          : ev.tSpin !== 'none'
            ? 0xc026d3
            : new THREE.Color(player.color || '#38BDF8').getHex();
        for (const r of ev.clearedRows) {
          for (let c = 0; c < 10; c += 2) {
            const wp = this.boardCellToWorld(rig, c + 0.5, r, 0.35);
            this.spawnShardBurst(wp, burstColor, ev.lines >= 4 ? 3 : 2, ev.lines >= 4 ? 11 : 7.5);
          }
        }
      } else if (ev.type === 'garbage_send') {
        const fromRig = this.boardRigs.get(ev.attackerId);
        const toRig = this.boardRigs.get(ev.targetId);
        if (!fromRig || !toRig || !this.orbGeo || !this.haloGeo) continue;

        const color = ev.isTetris ? 0xffd60a : ev.isTSpin ? 0xd946ef : 0xff3b5c;
        const start = fromRig.basePos.clone().add(new THREE.Vector3(0, 1.5, 1.2));
        const end = toRig.basePos.clone().add(new THREE.Vector3(-BOARD_W / 2 - 0.5, -2, 1.2));
        const mid = start.clone().lerp(end, 0.5);
        mid.y += 6.5 + Math.min(4, ev.lines * 0.7);
        mid.z += 7.5;

        const grp = new THREE.Group();
        const scale = 0.75 + Math.min(0.85, ev.lines * 0.16);
        const core = new THREE.Mesh(
          this.orbGeo,
          new THREE.MeshBasicMaterial({ color }),
        );
        core.scale.setScalar(scale);
        grp.add(core);

        const halo = new THREE.Mesh(
          this.haloGeo,
          new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.85 }),
        );
        halo.scale.setScalar(scale);
        grp.add(halo);

        grp.position.copy(start);
        this.scene.add(grp);
        this.attackOrbs.push({
          group: grp,
          start,
          control: mid,
          end,
          progress: 0,
          duration: 0.52,
          color,
          lines: ev.lines,
          targetId: ev.targetId,
        });
      } else if (ev.type === 'ko') {
        const rig = this.boardRigs.get(ev.victimId);
        if (!rig) continue;
        const center = rig.basePos.clone().add(new THREE.Vector3(0, 0, 0.8));
        this.spawnShardBurst(center, 0xff3b5c, 18, 12);
        this.spawnShardBurst(center, 0x94a3b8, 12, 9);
      } else if (ev.type === 'hard_drop') {
        const rig = this.boardRigs.get(ev.playerId);
        if (!rig || ev.rowsDropped < 4) continue;
        const wp = this.boardCellToWorld(rig, ev.col, ev.row, 0.3);
        this.spawnShardBurst(wp, 0xe2e8f0, 4, 4.5);
      }
    }
  }

  // -------------------------------------------------------------------------
  // Render Frame
  // -------------------------------------------------------------------------

  render(state: TetrisState, dt: number): void {
    this.animTime += dt;

    const sig = `${state.theme}:${state.players.map((p) => p.id).join(',')}`;
    if (this.builtSignature !== sig) {
      this.builtSignature = sig;
      this.rebuildWorld(state);
    }

    if (this.scene && this.camera && this.solidBlocksMesh && this.ghostBlocksMesh) {
      this.updateCamera(state);
      this.updateFloatingBg();
      this.updateBoardsAndInstances(state);
      this.updateDynamicEffects(dt);
      this.renderer?.render(this.scene, this.camera);
    }

    // Update HTML HUD overlay (throttled lightly for smooth DOM performance)
    this.hudThrottle += dt;
    if (this.hudThrottle >= 0.05) {
      this.hudThrottle = 0;
      this.renderHudOverlay(state);
    }
  }

  private updateCamera(state: TetrisState): void {
    if (!this.camera) return;
    const swayX = Math.sin(this.animTime * 0.45) * 0.28;
    const swayY = Math.cos(this.animTime * 0.35) * 0.14;
    const shake = state.shakeIntensity * 0.85;
    const sx = shake > 0.01 ? (Math.sin(this.animTime * 65) + Math.cos(this.animTime * 43)) * shake : 0;
    const sy = shake > 0.01 ? Math.cos(this.animTime * 57) * shake : 0;

    this.camera.position.set(
      this.baseCamPos.x + swayX + sx,
      this.baseCamPos.y + swayY + sy,
      this.baseCamPos.z,
    );
    this.camera.lookAt(this.baseCamLook.x + sx * 0.3, this.baseCamLook.y + sy * 0.3, this.baseCamLook.z);
  }

  private updateFloatingBg(): void {
    for (const fp of this.floatingBgPieces) {
      fp.group.position.y = fp.baseY + Math.sin(this.animTime * fp.speed + fp.phase) * 1.4;
      fp.group.rotation.x += 0.004 * fp.rotSpeedX;
      fp.group.rotation.y += 0.006 * fp.rotSpeedY;
    }
  }

  private updateBoardsAndInstances(state: TetrisState): void {
    const solidMesh = this.solidBlocksMesh!;
    const ghostMesh = this.ghostBlocksMesh!;

    // Track which players are currently targeted by at least one alive opponent
    const targetedSet = new Set<string>();
    for (const p of state.players) {
      if (p.alive && p.respawnTimer <= 0) {
        const tid = resolveTargetId(state, p);
        if (tid) targetedSet.add(tid);
      }
    }

    let solidIdx = 0;
    let ghostIdx = 0;
    const dummyLocal = new THREE.Vector3();
    const boardQuat = new THREE.Quaternion();
    const normalScale = new THREE.Vector3(1, 1, 1);
    const previewScale = new THREE.Vector3(PREVIEW_SCALE, PREVIEW_SCALE, PREVIEW_SCALE);

    const pushBlock = (
      mesh: THREE.InstancedMesh,
      idx: number,
      max: number,
      worldPos: THREE.Vector3,
      quat: THREE.Quaternion,
      scale: THREE.Vector3,
      colorNum: number,
    ): number => {
      if (idx >= max) return idx;
      this.tmpMatrix.compose(worldPos, quat, scale);
      mesh.setMatrixAt(idx, this.tmpMatrix);
      this.tmpColor.setHex(colorNum);
      mesh.setColorAt(idx, this.tmpColor);
      return idx + 1;
    };

    for (const p of state.players) {
      const rig = this.boardRigs.get(p.id);
      if (!rig) continue;

      // Apply subtle bump on hard drop / garbage rise
      rig.root.position.set(rig.basePos.x, rig.basePos.y - p.boardBumpOffset, rig.basePos.z);
      rig.root.updateMatrixWorld(true);
      rig.root.getWorldQuaternion(boardQuat);

      const height = getStackHeight(p.board);
      const pending = getPendingGarbageCount(p);
      const danger = p.alive && p.respawnTimer <= 0 && (height >= state.config.dangerHeightThreshold || pending >= 4);

      // Frame color: danger pulses bright red, KO dims slate, normal glows player color
      if (!p.alive || p.respawnTimer > 0) {
        rig.frameMat.color.setHex(0x475569);
        rig.frameMat.emissive.setHex(0x1e293b);
        rig.frameMat.emissiveIntensity = 0.25;
      } else if (danger) {
        const pulse = 0.5 + 0.5 * Math.sin(this.animTime * 12);
        rig.frameMat.color.setHex(0xff3b5c);
        rig.frameMat.emissive.setHex(0xff1133);
        rig.frameMat.emissiveIntensity = 0.5 + pulse * 0.9;
      } else {
        rig.frameMat.color.set(p.color || '#A855F7');
        rig.frameMat.emissive.set(p.color || '#A855F7');
        rig.frameMat.emissiveIntensity = p.hypeTimer > 0 ? 1.0 : 0.45;
      }

      // KO & Hit overlays
      rig.koOverlayMesh.visible = !p.alive || p.respawnTimer > 0;
      rig.hitOverlayMat.opacity = Math.min(0.45, p.hitFlashTimer * 0.75);

      // Target glow ring
      if (targetedSet.has(p.id) && p.alive) {
        rig.targetRingMat.opacity = 0.25 + 0.2 * Math.sin(this.animTime * 6);
      } else {
        rig.targetRingMat.opacity = 0;
      }

      // Pending Garbage Bar on left edge
      if (pending > 0 && p.alive) {
        const barH = Math.min(BOARD_H, pending * CELL);
        rig.garbageBarMesh.visible = true;
        rig.garbageBarMesh.scale.set(1, barH, 1);
        rig.garbageBarMesh.position.y = -BOARD_H / 2 + barH / 2;
        const ready = p.pendingGarbage.some((pkt) => pkt.delaySec <= 0);
        const blink = ready ? 0.65 + 0.65 * Math.sin(this.animTime * 18) : 0.6;
        rig.garbageBarMat.color.setHex(ready ? 0xff1e42 : 0xff9f1c);
        rig.garbageBarMat.emissive.setHex(ready ? 0xff0022 : 0xff6b00);
        rig.garbageBarMat.emissiveIntensity = blink;
      } else {
        rig.garbageBarMesh.visible = false;
      }

      // 1. Solid Board Cells (visible rows 0..19)
      for (let r = 0; r < state.config.boardRows; r += 1) {
        const row = p.board[r]!;
        for (let c = 0; c < state.config.boardCols; c += 1) {
          const val = row[c]!;
          if (val === 0) continue;
          const colorNum = !p.alive ? 0x475569 : CELL_COLORS[val].num;
          dummyLocal.set((c - 4.5) * CELL, (r - 9.5) * CELL, 0).applyMatrix4(rig.root.matrixWorld);
          solidIdx = pushBlock(
            solidMesh,
            solidIdx,
            MAX_SOLID_INSTANCES,
            dummyLocal,
            boardQuat,
            normalScale,
            colorNum,
          );
        }
      }

      // 2. Active Piece + Ghost Piece
      if (p.active && p.alive && p.respawnTimer <= 0) {
        const pieceColor = CELL_COLORS[KIND_TO_CELL[p.active.kind]].num;
        const ghostRow = getGhostRow(p.board, p.active, state.config);

        // Ghost piece cubes
        if (ghostRow < p.active.row) {
          const ghostCells = getPieceCells(p.active.kind, p.active.col, ghostRow, p.active.rot);
          for (const [gc, gr] of ghostCells) {
            if (gr < 0 || gr >= state.config.boardRows) continue;
            dummyLocal.set((gc - 4.5) * CELL, (gr - 9.5) * CELL, -0.04).applyMatrix4(rig.root.matrixWorld);
            ghostIdx = pushBlock(
              ghostMesh,
              ghostIdx,
              MAX_GHOST_INSTANCES,
              dummyLocal,
              boardQuat,
              normalScale,
              pieceColor,
            );
          }
        }

        // Active piece cubes
        const activeCells = getPieceCells(p.active.kind, p.active.col, p.active.row, p.active.rot);
        for (const [ac, ar] of activeCells) {
          if (ar < 0 || ar >= state.config.boardRows) continue;
          dummyLocal.set((ac - 4.5) * CELL, (ar - 9.5) * CELL, 0.06).applyMatrix4(rig.root.matrixWorld);
          solidIdx = pushBlock(
            solidMesh,
            solidIdx,
            MAX_SOLID_INSTANCES,
            dummyLocal,
            boardQuat,
            normalScale,
            pieceColor,
          );
        }
      }

      // 3. HOLD Preview mini 3D tetromino
      if (p.holdPiece) {
        const colorNum = p.holdUsedThisLock ? 0x64748b : CELL_COLORS[KIND_TO_CELL[p.holdPiece]].num;
        solidIdx = this.pushMiniPiece(
          solidMesh,
          solidIdx,
          p.holdPiece,
          rig.holdCenter,
          rig.root.matrixWorld,
          boardQuat,
          previewScale,
          colorNum,
        );
      }

      // 4. NEXT Queue (3 mini 3D tetrominoes)
      const nextPieces = getNextPieces(state, p, 3);
      nextPieces.forEach((kind, i) => {
        const anchor = rig.nextCenters[i];
        if (!anchor) return;
        const colorNum = CELL_COLORS[KIND_TO_CELL[kind]].num;
        solidIdx = this.pushMiniPiece(
          solidMesh,
          solidIdx,
          kind,
          anchor,
          rig.root.matrixWorld,
          boardQuat,
          previewScale,
          colorNum,
        );
      });
    }

    solidMesh.count = solidIdx;
    solidMesh.instanceMatrix.needsUpdate = true;
    if (solidMesh.instanceColor) solidMesh.instanceColor.needsUpdate = true;

    ghostMesh.count = ghostIdx;
    ghostMesh.instanceMatrix.needsUpdate = true;
    if (ghostMesh.instanceColor) ghostMesh.instanceColor.needsUpdate = true;
  }

  private pushMiniPiece(
    mesh: THREE.InstancedMesh,
    startIdx: number,
    kind: TetrominoKind,
    localAnchor: THREE.Vector3,
    boardWorldMatrix: THREE.Matrix4,
    boardQuat: THREE.Quaternion,
    scale: THREE.Vector3,
    colorNum: number,
  ): number {
    let idx = startIdx;
    const offsets = TETROMINO_SHAPES[kind][0];
    // Center offsets around piece bounding center
    let sumX = 0;
    let sumY = 0;
    for (const [dc, dr] of offsets) {
      sumX += dc;
      sumY += dr;
    }
    const avgX = sumX / offsets.length;
    const avgY = sumY / offsets.length;
    const step = CELL * PREVIEW_SCALE;

    for (const [dc, dr] of offsets) {
      if (idx >= MAX_SOLID_INSTANCES) break;
      this.tmpPos
        .set(localAnchor.x + (dc - avgX) * step, localAnchor.y + (dr - avgY) * step, localAnchor.z)
        .applyMatrix4(boardWorldMatrix);
      this.tmpMatrix.compose(this.tmpPos, boardQuat, scale);
      mesh.setMatrixAt(idx, this.tmpMatrix);
      this.tmpColor.setHex(colorNum);
      mesh.setColorAt(idx, this.tmpColor);
      idx += 1;
    }
    return idx;
  }

  private updateDynamicEffects(dt: number): void {
    if (!this.scene) return;

    // 1. Curved 3D Attack Orbs
    const activeOrbs: AttackOrb[] = [];
    for (const orb of this.attackOrbs) {
      orb.progress += dt / orb.duration;
      if (orb.progress >= 1) {
        this.scene.remove(orb.group);
        this.spawnShardBurst(orb.end, orb.color, 7 + Math.min(8, orb.lines), 7);
        continue;
      }
      const t = orb.progress;
      const inv = 1 - t;
      // Quadratic Bezier interpolation
      orb.group.position.set(
        inv * inv * orb.start.x + 2 * inv * t * orb.control.x + t * t * orb.end.x,
        inv * inv * orb.start.y + 2 * inv * t * orb.control.y + t * t * orb.end.y,
        inv * inv * orb.start.z + 2 * inv * t * orb.control.z + t * t * orb.end.z,
      );
      orb.group.rotation.z += dt * 9;
      orb.group.rotation.x += dt * 5;
      activeOrbs.push(orb);
    }
    this.attackOrbs = activeOrbs;

    // 2. 3D Block Shatter Shards
    const activeShards: ShardParticle[] = [];
    for (const s of this.shards) {
      s.life -= dt;
      if (s.life <= 0) {
        this.scene.remove(s.mesh);
        continue;
      }
      s.vy -= 26 * dt;
      s.mesh.position.x += s.vx * dt;
      s.mesh.position.y += s.vy * dt;
      s.mesh.position.z += s.vz * dt;
      s.mesh.rotation.x += s.rx * dt;
      s.mesh.rotation.y += s.ry * dt;
      const scale = Math.max(0.05, s.life / s.maxLife);
      s.mesh.scale.setScalar(scale);
      activeShards.push(s);
    }
    this.shards = activeShards;
  }

  // -------------------------------------------------------------------------
  // TV HUD Overlay (Top Bar + Projected Per-Board Headers & Popups)
  // -------------------------------------------------------------------------

  private renderHudOverlay(state: TetrisState): void {
    if (!this.hudOverlay || !this.labelsLayer || !this.container) return;

    const modeMeta = TETRIS_MODES[state.mode];
    const themeMeta = TETRIS_THEMES[state.theme];
    const aliveCount = state.players.filter((p) => p.alive).length;
    const totalCount = state.players.length;
    const urgent = state.timeLeftSec <= 15 && state.phase === 'playing';

    const bannerToneBg: Record<TetrisState['bannerTone'], string> = {
      gold: 'linear-gradient(135deg,#FACC15,#F97316);color:#0F172A',
      red: 'linear-gradient(135deg,#F43F5E,#BE123C);color:#FFFFFF',
      cyan: 'linear-gradient(135deg,#06B6D4,#3B82F6);color:#FFFFFF',
      purple: 'linear-gradient(135deg,#A855F7,#EC4899);color:#FFFFFF',
    };

    const countdownHtml =
      state.phase === 'countdown'
        ? `<div style="position:absolute;inset:0;display:flex;align-items:center;justify-content:center;pointer-events:none;">
            <div style="background:rgba(15,23,42,0.88);border:4px solid #FACC15;border-radius:28px;padding:18px 44px;text-align:center;box-shadow:0 16px 40px rgba(0,0,0,0.65);">
              <div style="font-size:16px;font-weight:900;letter-spacing:0.12em;color:#FACC15;text-transform:uppercase;">${escapeHtml(modeMeta.badge)}</div>
              <div style="font-size:84px;line-height:1;font-weight:950;color:#FFFFFF;text-shadow:0 4px 0 #A855F7;">${Math.max(1, Math.ceil(state.countdownTimer))}</div>
            </div>
          </div>`
        : '';

    const bannerHtml =
      state.bannerText && state.phase === 'playing'
        ? `<div style="position:absolute;top:64px;left:50%;transform:translateX(-50%);padding:8px 22px;border-radius:999px;border:3px solid #0F172A;box-shadow:0 6px 0 rgba(0,0,0,0.45);font-weight:900;font-size:16px;letter-spacing:0.02em;white-space:nowrap;background:${bannerToneBg[state.bannerTone]};">
            ${escapeHtml(state.bannerText)}
          </div>`
        : '';

    this.hudOverlay.innerHTML = `
      <div style="display:flex;align-items:center;justify-content:space-between;padding:12px 18px;gap:12px;">
        <div style="display:flex;align-items:center;gap:8px;">
          <span style="background:rgba(15,23,42,0.82);border:2px solid #A855F7;color:#FFFFFF;padding:6px 14px;border-radius:999px;font-weight:900;font-size:13px;backdrop-filter:blur(6px);">
            ${escapeHtml(modeMeta.badge)}
          </span>
          <span style="background:rgba(15,23,42,0.72);border:2px solid rgba(255,255,255,0.2);color:#CBD5E1;padding:6px 12px;border-radius:999px;font-weight:800;font-size:12px;">
            ${escapeHtml(themeMeta.badge)}
          </span>
        </div>
        <div style="display:flex;align-items:center;gap:10px;">
          <span style="background:rgba(15,23,42,0.85);border:2px solid #22C55E;color:#FFFFFF;padding:6px 14px;border-radius:999px;font-weight:900;font-size:14px;">
            ⚔️ ${aliveCount}/${totalCount} HIDUP
          </span>
          <span style="background:${urgent ? '#EF4444' : 'rgba(15,23,42,0.88)'};border:2.5px solid ${urgent ? '#FEF08A' : '#38BDF8'};color:#FFFFFF;padding:6px 16px;border-radius:999px;font-weight:950;font-size:16px;font-variant-numeric:tabular-nums;">
            ⏱️ ${formatClock(state.timeLeftSec)}
          </span>
        </div>
      </div>
      ${bannerHtml}
      ${countdownHtml}
    `;

    // Projected per-board badges & popups
    if (!this.camera) {
      this.labelsLayer.innerHTML = '';
      return;
    }

    const w = this.container.clientWidth || 1280;
    const h = this.container.clientHeight || 720;
    const compact = state.players.length > 4;
    const htmlParts: string[] = [];

    for (const p of state.players) {
      const rig = this.boardRigs.get(p.id);
      if (!rig) continue;

      // Project top-center of board for player header card
      this.tmpProj.set(0, BOARD_H / 2 + 1.1, 0.3).applyMatrix4(rig.root.matrixWorld).project(this.camera);
      const hx = (this.tmpProj.x * 0.5 + 0.5) * w;
      const hy = (-this.tmpProj.y * 0.5 + 0.5) * h;

      // Project board center for popups & KO badge
      this.tmpProj.set(0, 0.6, 0.6).applyMatrix4(rig.root.matrixWorld).project(this.camera);
      const cx = (this.tmpProj.x * 0.5 + 0.5) * w;
      const cy = (-this.tmpProj.y * 0.5 + 0.5) * h;

      const mood = getPlayerMood(p, state.config);
      const targetId = resolveTargetId(state, p);
      const targetPlayer = targetId ? state.players.find((o) => o.id === targetId) : null;
      const tMeta = TARGET_MODE_META[p.targetMode];
      const pending = getPendingGarbageCount(p);

      const koBadge =
        p.koCount > 0
          ? `<span style="background:#F43F5E;color:#FFF;padding:1px 6px;border-radius:999px;font-size:10px;font-weight:900;">💀×${p.koCount}</span>`
          : '';
      const dangerBadge =
        pending > 0 && p.alive
          ? `<span style="background:#EF4444;color:#FFF;padding:1px 6px;border-radius:999px;font-size:10px;font-weight:900;">⚠️+${pending}</span>`
          : '';

      htmlParts.push(`
        <div style="position:absolute;left:${hx.toFixed(1)}px;top:${hy.toFixed(1)}px;transform:translate(-50%,-100%);display:flex;align-items:center;gap:6px;background:rgba(15,23,42,0.88);border:2px solid ${!p.alive ? '#475569' : p.color};border-radius:14px;padding:${compact ? '3px 7px' : '5px 10px'};box-shadow:0 4px 12px rgba(0,0,0,0.5);min-width:${compact ? '128px' : '168px'};max-width:${compact ? '185px' : '230px'};">
          ${buildFaceSvg(p.color, mood)}
          <div style="min-width:0;flex:1;line-height:1.15;">
            <div style="display:flex;align-items:center;gap:4px;">
              <span style="color:#FFFFFF;font-weight:900;font-size:${compact ? '11px' : '13px'};white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${escapeHtml(p.name)}</span>
              ${koBadge}${dangerBadge}
            </div>
            <div style="display:flex;align-items:center;justify-content:space-between;gap:6px;margin-top:2px;font-size:${compact ? '10px' : '11px'};font-weight:800;color:#CBD5E1;font-variant-numeric:tabular-nums;">
              <span style="color:#FDE047;">${p.score.toLocaleString('id-ID')}</span>
              <span>L${p.lines}</span>
              ${targetPlayer && p.alive ? `<span style="color:#38BDF8;max-width:74px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${tMeta.emoji}${escapeHtml(targetPlayer.name)}</span>` : ''}
            </div>
          </div>
        </div>
      `);

      // KO / Respawn center badge
      if (!p.alive) {
        htmlParts.push(`
          <div style="position:absolute;left:${cx.toFixed(1)}px;top:${cy.toFixed(1)}px;transform:translate(-50%,-50%);background:rgba(15,23,42,0.92);border:3px solid #EF4444;color:#FCA5A5;padding:6px 14px;border-radius:12px;font-weight:950;font-size:${compact ? '13px' : '16px'};letter-spacing:0.06em;box-shadow:0 6px 18px rgba(0,0,0,0.6);">
            💀 K.O.
          </div>
        `);
      } else if (p.respawnTimer > 0) {
        htmlParts.push(`
          <div style="position:absolute;left:${cx.toFixed(1)}px;top:${cy.toFixed(1)}px;transform:translate(-50%,-50%);background:rgba(15,23,42,0.92);border:3px solid #FACC15;color:#FEF08A;padding:6px 12px;border-radius:12px;font-weight:950;font-size:${compact ? '12px' : '15px'};">
            ⚡ RESPAWN ${Math.ceil(p.respawnTimer)}d
          </div>
        `);
      }

      // Active Action Popups (TETRIS!, T-SPIN!, COMBO x3!, KO!!)
      p.popups.forEach((pop, idx) => {
        const progress = 1 - pop.timer / Math.max(0.01, pop.maxTimer);
        const rise = progress * 34 + idx * 28;
        const opacity = Math.min(1, pop.timer * 2.2);
        htmlParts.push(`
          <div style="position:absolute;left:${cx.toFixed(1)}px;top:${(cy - rise).toFixed(1)}px;transform:translate(-50%,-50%);text-align:center;opacity:${opacity.toFixed(2)};pointer-events:none;white-space:nowrap;">
            <div style="font-weight:950;font-size:${compact ? '15px' : '20px'};color:${pop.color};text-shadow:0 2px 0 #0F172A,0 0 12px rgba(0,0,0,0.9);letter-spacing:0.03em;">
              ${escapeHtml(pop.text)}
            </div>
            ${pop.subtext ? `<div style="font-weight:900;font-size:${compact ? '10px' : '12px'};color:#FFFFFF;background:rgba(15,23,42,0.82);border-radius:999px;padding:1px 8px;display:inline-block;margin-top:2px;">${escapeHtml(pop.subtext)}</div>` : ''}
          </div>
        `);
      });
    }

    this.labelsLayer.innerHTML = htmlParts.join('');
  }
}
