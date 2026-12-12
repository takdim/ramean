import * as THREE from 'three';
import { escapeHtml, isLowQualityMode } from '../_shared/canvas';
import { BOM_POWERUPS, type BomPowerUpType } from './config';
import type {
  BomExpression,
  BomKampungState,
  BomPlayer,
  BomTileKind,
} from './simulation';

const TILE_SIZE = 1.0;

interface PlayerRig {
  group: THREE.Group;
  bodyMesh: THREE.Mesh;
  headMesh: THREE.Mesh;
  facePlane: THREE.Mesh;
  leftFoot: THREE.Mesh;
  rightFoot: THREE.Mesh;
  shieldMesh: THREE.Mesh;
  gloveLeft: THREE.Mesh;
  gloveRight: THREE.Mesh;
  lastExpression: BomExpression;
  materials: THREE.Material[];
}

interface BombVisual {
  group: THREE.Group;
  sphere: THREE.Mesh;
  spark: THREE.Mesh;
  warnRing: THREE.Mesh;
}

interface PowerUpVisual {
  group: THREE.Group;
  type: BomPowerUpType;
}

interface ExplosionVisual {
  group: THREE.Group;
  ring: THREE.Mesh;
}

interface FallingIronVisual {
  group: THREE.Group;
  block: THREE.Mesh;
  shadowRing: THREE.Mesh;
}

function makeFaceTexture(expression: BomExpression): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, 128, 128);

  // Cute glossy cheeks
  if (expression !== 'ghost') {
    ctx.fillStyle = 'rgba(255, 110, 110, 0.35)';
    ctx.beginPath();
    ctx.arc(28, 76, 12, 0, Math.PI * 2);
    ctx.arc(100, 76, 12, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.strokeStyle = '#111111';
  ctx.fillStyle = '#111111';
  ctx.lineWidth = 7;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  if (expression === 'panic') {
    // Wide O eyes + screaming mouth
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.arc(42, 52, 16, 0, Math.PI * 2);
    ctx.arc(86, 52, 16, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#111111';
    ctx.beginPath();
    ctx.arc(42, 52, 6, 0, Math.PI * 2);
    ctx.arc(86, 52, 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#D90429';
    ctx.beginPath();
    ctx.ellipse(64, 92, 15, 19, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  } else if (expression === 'angry') {
    // Determined eyebrows + fierce grin
    ctx.beginPath();
    ctx.moveTo(24, 38);
    ctx.lineTo(54, 48);
    ctx.moveTo(104, 38);
    ctx.lineTo(74, 48);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(42, 60, 8, 0, Math.PI * 2);
    ctx.arc(86, 60, 8, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.roundRect(42, 82, 44, 18, 8);
    ctx.fill();
    ctx.stroke();
  } else if (expression === 'hurt') {
    // X_X eyes
    const drawX = (cx: number, cy: number) => {
      ctx.beginPath();
      ctx.moveTo(cx - 12, cy - 12);
      ctx.lineTo(cx + 12, cy + 12);
      ctx.moveTo(cx + 12, cy - 12);
      ctx.lineTo(cx - 12, cy + 12);
      ctx.stroke();
    };
    drawX(42, 52);
    drawX(86, 52);
    ctx.beginPath();
    ctx.arc(64, 98, 14, Math.PI * 1.15, Math.PI * 1.85);
    ctx.stroke();
  } else if (expression === 'ghost') {
    // Glowing cyan mischievous ghost eyes
    ctx.fillStyle = '#4CC9F0';
    ctx.beginPath();
    ctx.ellipse(42, 54, 11, 15, 0, 0, Math.PI * 2);
    ctx.ellipse(86, 54, 11, 15, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.moveTo(42, 86);
    ctx.quadraticCurveTo(53, 98, 64, 86);
    ctx.quadraticCurveTo(75, 98, 86, 86);
    ctx.stroke();
  } else if (expression === 'shield') {
    // Confident sunglasses/visor vibe
    ctx.fillStyle = '#0F172A';
    ctx.beginPath();
    ctx.roundRect(20, 40, 38, 24, 8);
    ctx.roundRect(70, 40, 38, 24, 8);
    ctx.fill();
    ctx.fillRect(56, 48, 16, 6);
    ctx.beginPath();
    ctx.arc(64, 82, 16, 0.15 * Math.PI, 0.85 * Math.PI);
    ctx.stroke();
  } else {
    // Happy default
    ctx.beginPath();
    ctx.arc(42, 54, 9, 0, Math.PI * 2);
    ctx.arc(86, 54, 9, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.arc(45, 50, 3.5, 0, Math.PI * 2);
    ctx.arc(89, 50, 3.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(64, 78, 16, 0.15 * Math.PI, 0.85 * Math.PI);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function makePowerUpTexture(type: BomPowerUpType): THREE.CanvasTexture {
  const meta = BOM_POWERUPS[type];
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = meta.color;
  ctx.fillRect(0, 0, 128, 128);
  ctx.strokeStyle = '#111111';
  ctx.lineWidth = 10;
  ctx.strokeRect(5, 5, 118, 118);

  ctx.fillStyle = 'rgba(255,255,255,0.28)';
  ctx.beginPath();
  ctx.arc(64, 64, 44, 0, Math.PI * 2);
  ctx.fill();

  ctx.font = '64px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(meta.emoji, 64, 68);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function makeCrateTexture(baseHex: number, bandHex: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  const base = `#${baseHex.toString(16).padStart(6, '0')}`;
  const band = `#${bandHex.toString(16).padStart(6, '0')}`;
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, 128, 128);
  // Subtle wood planks
  ctx.fillStyle = 'rgba(255,255,255,0.14)';
  ctx.fillRect(10, 10, 108, 30);
  ctx.fillStyle = 'rgba(0,0,0,0.08)';
  ctx.fillRect(10, 50, 108, 28);
  // Diagonal X-brace
  ctx.strokeStyle = band;
  ctx.lineWidth = 14;
  ctx.beginPath();
  ctx.moveTo(14, 14);
  ctx.lineTo(114, 114);
  ctx.moveTo(114, 14);
  ctx.lineTo(14, 114);
  ctx.stroke();
  // Outer wooden frame + nails
  ctx.lineWidth = 16;
  ctx.strokeRect(8, 8, 112, 112);
  ctx.fillStyle = '#FFD23F';
  for (const [nx, ny] of [
    [16, 16],
    [112, 16],
    [16, 112],
    [112, 112],
  ]) {
    ctx.beginPath();
    ctx.arc(nx!, ny!, 4.5, 0, Math.PI * 2);
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeConveyorTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#1E293B';
  ctx.fillRect(0, 0, 128, 128);
  ctx.fillStyle = '#38BDF8';
  // Bold chevron arrows pointing +X
  for (let offset = -64; offset <= 128; offset += 64) {
    ctx.beginPath();
    ctx.moveTo(offset + 12, 18);
    ctx.lineTo(offset + 44, 64);
    ctx.lineTo(offset + 12, 110);
    ctx.lineTo(offset + 30, 110);
    ctx.lineTo(offset + 62, 64);
    ctx.lineTo(offset + 30, 18);
    ctx.closePath();
    ctx.fill();
  }
  ctx.strokeStyle = '#FFD23F';
  ctx.lineWidth = 8;
  ctx.strokeRect(0, 4, 128, 120);
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export class BomKampungRenderer {
  private container: HTMLElement | null = null;
  private canvasMount: HTMLElement | null = null;
  private hudOverlay: HTMLElement | null = null;
  private hudPlayersEl: HTMLElement | null = null;
  private hudTimerEl: HTMLElement | null = null;
  private hudModeBadgeEl: HTMLElement | null = null;
  private hudBannerEl: HTMLElement | null = null;
  private hudCountdownEl: HTMLElement | null = null;
  private labelsLayer: HTMLElement | null = null;

  private renderer: THREE.WebGLRenderer | null = null;
  private scene: THREE.Scene | null = null;
  private camera: THREE.PerspectiveCamera | null = null;
  private worldGroup: THREE.Group | null = null;
  private dynamicGroup: THREE.Group | null = null;

  private faceTextures = new Map<BomExpression, THREE.CanvasTexture>();
  private powerUpTextures = new Map<BomPowerUpType, THREE.CanvasTexture>();
  private crateTexture: THREE.CanvasTexture | null = null;
  private conveyorTexture: THREE.CanvasTexture | null = null;

  private tileMeshes = new Map<string, { kind: BomTileKind; mesh: THREE.Object3D }>();
  private playerRigs = new Map<string, PlayerRig>();
  private bombVisuals = new Map<string, BombVisual>();
  private powerUpVisuals = new Map<string, PowerUpVisual>();
  private explosionVisuals = new Map<string, ExplosionVisual>();
  private fallingIronVisuals = new Map<string, FallingIronVisual>();
  private debrisMeshPool: THREE.Mesh[] = [];
  private portalRings: THREE.Mesh[] = [];
  private crownMesh: THREE.Group | null = null;
  private builtArenaId: string | null = null;

  private shakeMagnitude = 0;
  private animTime = 0;
  private resizeObserver: ResizeObserver | null = null;
  private tempVec3 = new THREE.Vector3();

  // Shared geometries & reusable materials
  private crateGeo = new THREE.BoxGeometry(0.88, 0.82, 0.88);
  private barrelGeo = new THREE.CylinderGeometry(0.36, 0.38, 0.86, 14);
  private ironGeo = new THREE.BoxGeometry(0.94, 0.96, 0.94);
  private bombSphereGeo = new THREE.SphereGeometry(0.34, 18, 16);
  private debrisGeo = new THREE.BoxGeometry(0.18, 0.18, 0.18);

  mount(container: HTMLElement): void {
    if (!container) return;
    this.container = container;
    container.innerHTML = `
      <div class="relative w-full h-full overflow-hidden select-none bg-[#1B1325]" style="min-height: 420px;">
        <div data-bom-canvas class="absolute inset-0 w-full h-full"></div>
        <div data-bom-labels class="absolute inset-0 pointer-events-none overflow-hidden z-10"></div>
        <div data-bom-hud class="absolute inset-0 pointer-events-none z-20 flex flex-col justify-between p-4">
          <div class="flex items-start justify-between gap-3">
            <div data-bom-players class="flex flex-wrap items-center gap-2 max-w-[70%]"></div>
            <div class="flex items-center gap-2 shrink-0">
              <div data-bom-mode class="bg-white/95 text-[#111] border-[3px] border-[#111] rounded-full px-3.5 py-1.5 font-extrabold text-sm shadow-[4px_4px_0_#111]"></div>
              <div data-bom-timer class="bg-[#FFD23F] text-[#111] border-[3px] border-[#111] rounded-2xl px-4 py-1.5 font-display text-2xl shadow-[4px_4px_0_#111]">1:35</div>
            </div>
          </div>
          <div class="flex flex-col items-center justify-center my-auto">
            <div data-bom-countdown class="hidden bg-[#FFD23F] text-[#111] border-[4px] border-[#111] rounded-3xl px-8 py-5 shadow-[8px_8px_0_#111] text-center"></div>
          </div>
          <div class="flex justify-center">
            <div data-bom-banner class="hidden bg-[#FF6B4A] text-white border-[3px] border-[#111] rounded-full px-5 py-1.5 font-display text-xl tracking-wide shadow-[4px_4px_0_#111]"></div>
          </div>
        </div>
      </div>
    `;

    this.canvasMount = container.querySelector('[data-bom-canvas]');
    this.labelsLayer = container.querySelector('[data-bom-labels]');
    this.hudOverlay = container.querySelector('[data-bom-hud]');
    this.hudPlayersEl = container.querySelector('[data-bom-players]');
    this.hudTimerEl = container.querySelector('[data-bom-timer]');
    this.hudModeBadgeEl = container.querySelector('[data-bom-mode]');
    this.hudBannerEl = container.querySelector('[data-bom-banner]');
    this.hudCountdownEl = container.querySelector('[data-bom-countdown]');

    this.initThree();
  }

  private initThree(): void {
    if (!this.canvasMount || typeof window === 'undefined') return;
    const width = Math.max(320, this.canvasMount.clientWidth || window.innerWidth || 1280);
    const height = Math.max(240, this.canvasMount.clientHeight || window.innerHeight || 720);

    try {
      const lowQ = isLowQualityMode();
      const renderer = new THREE.WebGLRenderer({
        antialias: !lowQ,
        powerPreference: 'high-performance',
        alpha: false,
      });
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, lowQ ? 1.25 : 2));
      renderer.setSize(width, height);
      renderer.shadowMap.enabled = !lowQ;
      renderer.shadowMap.type = THREE.PCFShadowMap;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.08;
      this.canvasMount.innerHTML = '';
      this.canvasMount.appendChild(renderer.domElement);
      this.renderer = renderer;
    } catch {
      this.renderer = null;
      return;
    }

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 100);
    this.camera.position.set(0, 12.8, 10.6);
    this.camera.lookAt(0, 0, 0.55);

    this.worldGroup = new THREE.Group();
    this.dynamicGroup = new THREE.Group();
    this.scene.add(this.worldGroup);
    this.scene.add(this.dynamicGroup);

    // Pre-build expression & powerup textures
    const exprs: BomExpression[] = ['happy', 'panic', 'angry', 'shield', 'hurt', 'ghost'];
    for (const ex of exprs) {
      this.faceTextures.set(ex, makeFaceTexture(ex));
    }
    const puTypes: BomPowerUpType[] = ['bomb', 'fire', 'speed', 'glove', 'shield', 'super'];
    for (const pt of puTypes) {
      this.powerUpTextures.set(pt, makePowerUpTexture(pt));
    }
    this.conveyorTexture = makeConveyorTexture();

    if (typeof ResizeObserver !== 'undefined') {
      this.resizeObserver = new ResizeObserver(() => this.handleResize());
      this.resizeObserver.observe(this.canvasMount);
    }
  }

  private handleResize(): void {
    if (!this.canvasMount || !this.renderer || !this.camera) return;
    const w = Math.max(320, this.canvasMount.clientWidth);
    const h = Math.max(240, this.canvasMount.clientHeight);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  }

  triggerShake(amount: number): void {
    this.shakeMagnitude = Math.min(0.65, Math.max(this.shakeMagnitude, amount));
  }

  private tileToWorld(col: number, row: number, cols: number, rows: number): { x: number; z: number } {
    return {
      x: (col - (cols - 1) / 2) * TILE_SIZE,
      z: (row - (rows - 1) / 2) * TILE_SIZE,
    };
  }

  private buildStaticArena(state: BomKampungState): void {
    if (!this.scene || !this.worldGroup) return;
    this.worldGroup.clear();
    this.tileMeshes.clear();
    this.portalRings = [];
    this.builtArenaId = state.arena.id;

    const pal = state.arena.palette;
    this.crateTexture?.dispose();
    this.crateTexture = makeCrateTexture(pal.crateColor, pal.crateBandColor);
    this.scene.background = new THREE.Color(pal.skyBottom);
    this.scene.fog = new THREE.FogExp2(pal.fogColor, 0.018);

    // Lights
    const hemi = new THREE.HemisphereLight(pal.skyTop, pal.ambientLight, pal.ambientIntensity);
    this.worldGroup.add(hemi);

    const sun = new THREE.DirectionalLight(pal.sunColor, pal.sunIntensity);
    sun.position.set(8, 16, 9);
    sun.castShadow = !isLowQualityMode();
    sun.shadow.mapSize.set(1024, 1024);
    sun.shadow.camera.near = 2;
    sun.shadow.camera.far = 36;
    const d = 10;
    sun.shadow.camera.left = -d;
    sun.shadow.camera.right = d;
    sun.shadow.camera.top = d;
    sun.shadow.camera.bottom = -d;
    sun.shadow.bias = -0.001;
    this.worldGroup.add(sun);

    const accent = new THREE.PointLight(pal.accentGlow, 0.9, 24);
    accent.position.set(0, 6, 0);
    this.worldGroup.add(accent);

    // Outer ground apron / kampung courtyard base
    const basePlinth = new THREE.Mesh(
      new THREE.BoxGeometry(state.cols + 2.4, 0.9, state.rows + 2.4),
      new THREE.MeshStandardMaterial({ color: pal.borderColor, roughness: 0.78 }),
    );
    basePlinth.position.set(0, -0.55, 0);
    basePlinth.receiveShadow = true;
    this.worldGroup.add(basePlinth);

    // Checkerboard floor tiles
    const floorMatA = new THREE.MeshStandardMaterial({ color: pal.floorA, roughness: 0.65 });
    const floorMatB = new THREE.MeshStandardMaterial({ color: pal.floorB, roughness: 0.65 });
    const tileGeo = new THREE.BoxGeometry(0.98, 0.12, 0.98);

    const pillarMat = new THREE.MeshStandardMaterial({ color: pal.pillarColor, roughness: 0.58 });
    const pillarCapMat = new THREE.MeshStandardMaterial({
      color: pal.pillarTopColor,
      roughness: 0.42,
    });
    const pillarGeo = new THREE.BoxGeometry(0.94, 0.92, 0.94);
    const pillarCapGeo = new THREE.BoxGeometry(0.98, 0.14, 0.98);

    for (let r = 0; r < state.rows; r++) {
      for (let c = 0; c < state.cols; c++) {
        const pos = this.tileToWorld(c, r, state.cols, state.rows);
        const floor = new THREE.Mesh(tileGeo, (r + c) % 2 === 0 ? floorMatA : floorMatB);
        floor.position.set(pos.x, -0.06, pos.z);
        floor.receiveShadow = true;
        this.worldGroup.add(floor);

        // Permanent walls / pillars
        if (state.grid[r]![c] === 'wall') {
          const isOuter = r === 0 || r === state.rows - 1 || c === 0 || c === state.cols - 1;
          const group = new THREE.Group();
          const block = new THREE.Mesh(pillarGeo, pillarMat);
          block.position.y = isOuter ? 0.36 : 0.44;
          block.scale.y = isOuter ? 0.8 : 1.0;
          block.castShadow = true;
          block.receiveShadow = true;
          group.add(block);

          const cap = new THREE.Mesh(pillarCapGeo, pillarCapMat);
          cap.position.y = isOuter ? 0.76 : 0.94;
          cap.castShadow = true;
          group.add(cap);

          group.position.set(pos.x, 0, pos.z);
          this.worldGroup.add(group);
        }
      }
    }

    // Arena-specific floor hazards: Portals (Pasar Malam)
    for (const pair of state.arena.portals) {
      const endpoints = [pair.a, pair.b];
      for (const ep of endpoints) {
        const pos = this.tileToWorld(ep.col, ep.row, state.cols, state.rows);
        const ring = new THREE.Mesh(
          new THREE.TorusGeometry(0.36, 0.08, 10, 24),
          new THREE.MeshStandardMaterial({
            color: pair.color,
            emissive: pair.color,
            emissiveIntensity: 0.7,
            roughness: 0.25,
          }),
        );
        ring.rotation.x = Math.PI / 2;
        ring.position.set(pos.x, 0.08, pos.z);
        this.worldGroup.add(ring);
        this.portalRings.push(ring);

        const core = new THREE.Mesh(
          new THREE.CircleGeometry(0.28, 20),
          new THREE.MeshBasicMaterial({ color: pair.color, transparent: true, opacity: 0.45 }),
        );
        core.rotation.x = -Math.PI / 2;
        core.position.set(pos.x, 0.03, pos.z);
        this.worldGroup.add(core);
      }
    }

    // Arena-specific floor hazards: Conveyor belts (Pabrik Es)
    if (this.conveyorTexture) {
      for (const conv of state.arena.conveyors) {
        const pos = this.tileToWorld(conv.col, conv.row, state.cols, state.rows);
        const belt = new THREE.Mesh(
          new THREE.BoxGeometry(0.94, 0.08, 0.94),
          new THREE.MeshStandardMaterial({ map: this.conveyorTexture, roughness: 0.35 }),
        );
        belt.position.set(pos.x, 0.03, pos.z);
        if (conv.dx === -1) belt.rotation.y = Math.PI;
        else if (conv.dy === 1) belt.rotation.y = -Math.PI / 2;
        else if (conv.dy === -1) belt.rotation.y = Math.PI / 2;
        this.worldGroup.add(belt);
      }
    }

    // Perimeter festive decorations per arena!
    this.buildArenaDecor(state);
  }

  private buildArenaDecor(state: BomKampungState): void {
    if (!this.worldGroup) return;
    const hw = state.cols / 2 + 1.05;
    const hh = state.rows / 2 + 1.05;

    if (state.arena.id === 'gang-senggol') {
      // Corner kampung trees + 17-an red-white pennant flags!
      const trunkMat = new THREE.MeshStandardMaterial({ color: 0x7f4f24 });
      const leafMat = new THREE.MeshStandardMaterial({ color: 0x38b000 });
      const corners = [
        [-hw, -hh],
        [hw, -hh],
        [-hw, hh],
        [hw, hh],
      ];
      for (const [cx, cz] of corners) {
        const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.24, 1.3, 8), trunkMat);
        trunk.position.set(cx!, 0.55, cz!);
        this.worldGroup.add(trunk);
        const crown = new THREE.Mesh(new THREE.DodecahedronGeometry(0.75, 0), leafMat);
        crown.position.set(cx!, 1.55, cz!);
        crown.castShadow = true;
        this.worldGroup.add(crown);
      }
      // Festive 17-an pennants along top edge
      const flagRed = new THREE.MeshStandardMaterial({ color: 0xff3b30 });
      const flagWhite = new THREE.MeshStandardMaterial({ color: 0xffffff });
      for (let i = -5; i <= 5; i++) {
        const pennant = new THREE.Mesh(
          new THREE.ConeGeometry(0.24, 0.42, 3),
          i % 2 === 0 ? flagRed : flagWhite,
        );
        pennant.rotation.x = Math.PI;
        pennant.position.set(i * 1.1, 1.75, -hh + 0.1);
        this.worldGroup.add(pennant);
      }
    } else if (state.arena.id === 'pasar-malam') {
      // Glowing floating paper lanterns!
      const lanternColors = [0xff4d6d, 0xffd23f, 0x4cc9f0, 0x2ec4b6, 0xc77dff];
      for (let i = -5; i <= 5; i += 2) {
        const c = lanternColors[Math.abs(i) % lanternColors.length]!;
        const mat = new THREE.MeshStandardMaterial({
          color: c,
          emissive: c,
          emissiveIntensity: 0.75,
        });
        for (const zSign of [-1, 1]) {
          const lantern = new THREE.Mesh(new THREE.SphereGeometry(0.32, 12, 10), mat);
          lantern.scale.set(1, 1.25, 1);
          lantern.position.set(i * 1.15, 1.65, zSign * (hh - 0.1));
          this.worldGroup.add(lantern);
        }
      }
    } else if (state.arena.id === 'pabrik-es') {
      // Translucent ice crystals around corners
      const iceMat = new THREE.MeshStandardMaterial({
        color: 0x90e0ef,
        emissive: 0x00b4d8,
        emissiveIntensity: 0.25,
        roughness: 0.15,
        metalness: 0.2,
      });
      for (const [cx, cz] of [
        [-hw, -hh],
        [hw, -hh],
        [-hw, hh],
        [hw, hh],
      ]) {
        const crystal = new THREE.Mesh(new THREE.OctahedronGeometry(0.75, 0), iceMat);
        crystal.scale.set(0.8, 1.6, 0.8);
        crystal.position.set(cx!, 1.0, cz!);
        this.worldGroup.add(crystal);
      }
    } else {
      // Benteng Mercon: Glowing corner torches + lava glow floor
      const lava = new THREE.Mesh(
        new THREE.PlaneGeometry(state.cols + 8, state.rows + 8),
        new THREE.MeshBasicMaterial({ color: 0x9b2226 }),
      );
      lava.rotation.x = -Math.PI / 2;
      lava.position.y = -0.95;
      this.worldGroup.add(lava);

      const fireMat = new THREE.MeshBasicMaterial({ color: 0xff9f1c });
      for (const [cx, cz] of [
        [-hw, -hh],
        [hw, -hh],
        [-hw, hh],
        [hw, hh],
      ]) {
        const stand = new THREE.Mesh(
          new THREE.CylinderGeometry(0.22, 0.3, 1.2, 8),
          new THREE.MeshStandardMaterial({ color: 0x3b1a12 }),
        );
        stand.position.set(cx!, 0.55, cz!);
        this.worldGroup.add(stand);
        const flame = new THREE.Mesh(new THREE.ConeGeometry(0.32, 0.72, 8), fireMat);
        flame.position.set(cx!, 1.45, cz!);
        this.worldGroup.add(flame);
      }
    }
  }

  private createDestructibleMesh(kind: BomTileKind, state: BomKampungState): THREE.Object3D {
    const pal = state.arena.palette;
    if (kind === 'crate') {
      const box = new THREE.Mesh(
        this.crateGeo,
        new THREE.MeshStandardMaterial({
          map: this.crateTexture,
          color: this.crateTexture ? 0xffffff : pal.crateColor,
          roughness: 0.68,
        }),
      );
      box.position.y = 0.41;
      box.castShadow = true;
      box.receiveShadow = true;
      return box;
    }

    if (kind === 'barrel') {
      const g = new THREE.Group();
      const body = new THREE.Mesh(
        this.barrelGeo,
        new THREE.MeshStandardMaterial({
          color: 0xd90429,
          emissive: 0x590d22,
          emissiveIntensity: 0.45,
          roughness: 0.4,
        }),
      );
      body.position.y = 0.43;
      body.castShadow = true;
      g.add(body);
      const stripe = new THREE.Mesh(
        new THREE.CylinderGeometry(0.39, 0.39, 0.18, 14),
        new THREE.MeshStandardMaterial({ color: 0xffd23f, roughness: 0.35 }),
      );
      stripe.position.y = 0.43;
      g.add(stripe);
      return g;
    }

    // Sudden Death Iron Block
    const iron = new THREE.Mesh(
      this.ironGeo,
      new THREE.MeshStandardMaterial({
        color: 0x334155,
        metalness: 0.68,
        roughness: 0.28,
      }),
    );
    iron.position.y = 0.48;
    iron.castShadow = true;
    iron.receiveShadow = true;
    return iron;
  }

  private createPlayerRig(player: BomPlayer): PlayerRig {
    const group = new THREE.Group();
    const color = new THREE.Color(player.color || '#FF6B4A');

    const bodyMat = new THREE.MeshStandardMaterial({
      color,
      roughness: 0.42,
      transparent: true,
      opacity: 1,
    });
    const headMat = new THREE.MeshStandardMaterial({
      color: 0xfff1d0,
      roughness: 0.45,
      transparent: true,
      opacity: 1,
    });
    const helmetMat = new THREE.MeshStandardMaterial({
      color,
      roughness: 0.32,
      transparent: true,
      opacity: 1,
    });
    const footMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.5 });

    const bodyMesh = new THREE.Mesh(new THREE.CapsuleGeometry(0.24, 0.26, 8, 12), bodyMat);
    bodyMesh.position.y = 0.42;
    bodyMesh.castShadow = true;
    group.add(bodyMesh);

    const headMesh = new THREE.Mesh(new THREE.SphereGeometry(0.29, 16, 14), headMat);
    headMesh.position.y = 0.84;
    headMesh.castShadow = true;
    group.add(headMesh);

    // Cute Bomberman-style colored helmet cap + pompom antenna
    const helmet = new THREE.Mesh(
      new THREE.SphereGeometry(0.31, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.55),
      helmetMat,
    );
    helmet.position.y = 0.86;
    group.add(helmet);
    const pom = new THREE.Mesh(new THREE.SphereGeometry(0.09, 10, 8), new THREE.MeshStandardMaterial({ color: 0xffd23f }));
    pom.position.set(0, 1.21, -0.05);
    group.add(pom);

    // Dynamic 2D expression decal
    const faceMat = new THREE.MeshBasicMaterial({
      map: this.faceTextures.get('happy') ?? null,
      transparent: true,
    });
    const facePlane = new THREE.Mesh(new THREE.PlaneGeometry(0.42, 0.42), faceMat);
    facePlane.position.set(0, 0.82, 0.29);
    group.add(facePlane);

    const leftFoot = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 8), footMat);
    leftFoot.position.set(-0.13, 0.11, 0);
    group.add(leftFoot);

    const rightFoot = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 8), footMat);
    rightFoot.position.set(0.13, 0.11, 0);
    group.add(rightFoot);

    // Boxing gloves (visible when player has Sarung Lempar!)
    const gloveMat = new THREE.MeshStandardMaterial({ color: 0xc77dff, roughness: 0.35 });
    const gloveLeft = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 8), gloveMat);
    gloveLeft.position.set(-0.32, 0.46, 0.12);
    gloveLeft.visible = false;
    group.add(gloveLeft);
    const gloveRight = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 8), gloveMat);
    gloveRight.position.set(0.32, 0.46, 0.12);
    gloveRight.visible = false;
    group.add(gloveRight);

    // Shield bubble
    const shieldMat = new THREE.MeshStandardMaterial({
      color: 0x2ec4b6,
      emissive: 0x2ec4b6,
      emissiveIntensity: 0.45,
      transparent: true,
      opacity: 0.35,
      roughness: 0.15,
    });
    const shieldMesh = new THREE.Mesh(new THREE.SphereGeometry(0.56, 16, 14), shieldMat);
    shieldMesh.position.y = 0.62;
    shieldMesh.visible = false;
    group.add(shieldMesh);

    return {
      group,
      bodyMesh,
      headMesh,
      facePlane,
      leftFoot,
      rightFoot,
      shieldMesh,
      gloveLeft,
      gloveRight,
      lastExpression: 'happy',
      materials: [bodyMat, headMat, helmetMat],
    };
  }

  private createBombVisual(ownerColor: string, isSuper: boolean, isGhostBomb: boolean): BombVisual {
    const group = new THREE.Group();
    const sphereMat = new THREE.MeshStandardMaterial({
      color: isSuper ? 0xe63946 : isGhostBomb ? 0x4cc9f0 : 0x1e2230,
      metalness: 0.35,
      roughness: 0.25,
      emissive: isSuper ? 0x780000 : isGhostBomb ? 0x0369a1 : 0x000000,
      emissiveIntensity: 0.45,
    });
    const sphere = new THREE.Mesh(this.bombSphereGeo, sphereMat);
    sphere.position.y = 0.34;
    sphere.castShadow = true;
    group.add(sphere);

    // Owner color collar band
    const collar = new THREE.Mesh(
      new THREE.CylinderGeometry(0.14, 0.16, 0.12, 12),
      new THREE.MeshStandardMaterial({ color: ownerColor, roughness: 0.35 }),
    );
    collar.position.y = 0.67;
    group.add(collar);

    // Spark tip
    const spark = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.11, 0),
      new THREE.MeshBasicMaterial({ color: 0xffd23f }),
    );
    spark.position.set(0.06, 0.82, 0);
    group.add(spark);

    // Floor danger pulse ring
    const warnRing = new THREE.Mesh(
      new THREE.RingGeometry(0.32, 0.44, 20),
      new THREE.MeshBasicMaterial({
        color: isSuper ? 0xffd23f : 0xff3b30,
        transparent: true,
        opacity: 0.65,
        side: THREE.DoubleSide,
      }),
    );
    warnRing.rotation.x = -Math.PI / 2;
    warnRing.position.y = 0.04;
    group.add(warnRing);

    return { group, sphere, spark, warnRing };
  }

  render(
    state: BomKampungState,
    options: { phase: 'countdown' | 'playing' | 'finished'; countdownSec?: number; dt?: number },
  ): void {
    const dt = options.dt ?? 1 / 60;
    this.animTime += dt;

    if (this.scene && this.worldGroup && this.dynamicGroup && this.renderer && this.camera) {
      if (this.builtArenaId !== state.arena.id) {
        this.buildStaticArena(state);
      }

      // Animate conveyor texture & portal rings
      if (this.conveyorTexture) {
        this.conveyorTexture.offset.x = -(this.animTime * 1.45) % 1;
      }
      for (const ring of this.portalRings) {
        ring.rotation.z = this.animTime * 2.2;
      }

      this.syncDynamicTiles(state);
      this.syncPowerUps(state);
      this.syncCrown(state);
      this.syncPlayers(state);
      this.syncBombs(state);
      this.syncExplosions(state);
      this.syncFallingIrons(state);
      this.syncDebris(state);

      // Camera shake decay
      let shakeX = 0;
      let shakeY = 0;
      if (this.shakeMagnitude > 0.005) {
        shakeX = (Math.random() - 0.5) * this.shakeMagnitude;
        shakeY = (Math.random() - 0.5) * this.shakeMagnitude;
        this.shakeMagnitude = Math.max(0, this.shakeMagnitude - dt * 1.8);
      }
      this.camera.position.set(shakeX, 12.6 + shakeY, 10.2);
      this.camera.lookAt(0, 0, 0.45);
      this.renderer.render(this.scene, this.camera);
    }

    this.renderHudAndLabels(state, options);
  }

  private syncDynamicTiles(state: BomKampungState): void {
    if (!this.dynamicGroup) return;
    const seen = new Set<string>();
    for (let r = 1; r < state.rows - 1; r++) {
      for (let c = 1; c < state.cols - 1; c++) {
        const kind = state.grid[r]![c]!;
        if (kind !== 'crate' && kind !== 'barrel' && kind !== 'iron') continue;
        const key = `${c},${r}`;
        seen.add(key);
        const existing = this.tileMeshes.get(key);
        if (!existing || existing.kind !== kind) {
          if (existing) this.dynamicGroup.remove(existing.mesh);
          const mesh = this.createDestructibleMesh(kind, state);
          const pos = this.tileToWorld(c, r, state.cols, state.rows);
          mesh.position.set(pos.x, 0, pos.z);
          this.dynamicGroup.add(mesh);
          this.tileMeshes.set(key, { kind, mesh });
        }
      }
    }
    for (const [key, entry] of this.tileMeshes.entries()) {
      if (!seen.has(key)) {
        this.dynamicGroup.remove(entry.mesh);
        this.tileMeshes.delete(key);
      }
    }
  }

  private syncPowerUps(state: BomKampungState): void {
    if (!this.dynamicGroup) return;
    const activeIds = new Set<string>();
    for (const pu of state.powerUps) {
      activeIds.add(pu.id);
      let vis = this.powerUpVisuals.get(pu.id);
      if (!vis) {
        const g = new THREE.Group();
        const tex = this.powerUpTextures.get(pu.type) ?? null;
        const box = new THREE.Mesh(
          new THREE.BoxGeometry(0.56, 0.56, 0.56),
          new THREE.MeshStandardMaterial({ map: tex, roughness: 0.3 }),
        );
        box.castShadow = true;
        g.add(box);
        this.dynamicGroup.add(g);
        vis = { group: g, type: pu.type };
        this.powerUpVisuals.set(pu.id, vis);
      }
      const pos = this.tileToWorld(pu.col, pu.row, state.cols, state.rows);
      vis.group.position.set(pos.x, 0.45 + Math.sin(this.animTime * 4.5 + pu.col) * 0.12, pos.z);
      vis.group.rotation.y = this.animTime * 2.1;
    }
    for (const [id, vis] of this.powerUpVisuals.entries()) {
      if (!activeIds.has(id)) {
        this.dynamicGroup.remove(vis.group);
        this.powerUpVisuals.delete(id);
      }
    }
  }

  private syncCrown(state: BomKampungState): void {
    if (!this.dynamicGroup) return;
    if (!state.crown) {
      if (this.crownMesh) {
        this.dynamicGroup.remove(this.crownMesh);
        this.crownMesh = null;
      }
      return;
    }
    if (!this.crownMesh) {
      const g = new THREE.Group();
      const gold = new THREE.MeshStandardMaterial({
        color: 0xffd23f,
        emissive: 0xff9f1c,
        emissiveIntensity: 0.5,
        metalness: 0.6,
        roughness: 0.22,
      });
      const base = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.28, 0.28, 8), gold);
      g.add(base);
      const gem = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.14, 0),
        new THREE.MeshBasicMaterial({ color: 0xff3b30 }),
      );
      gem.position.y = 0.22;
      g.add(gem);
      this.dynamicGroup.add(g);
      this.crownMesh = g;
    }
    const pos = this.tileToWorld(state.crown.col, state.crown.row, state.cols, state.rows);
    this.crownMesh.position.set(pos.x, 0.62 + Math.sin(this.animTime * 5) * 0.14, pos.z);
    this.crownMesh.rotation.y = this.animTime * 2.6;
  }

  private syncPlayers(state: BomKampungState): void {
    if (!this.dynamicGroup) return;
    for (const player of state.players) {
      let rig = this.playerRigs.get(player.id);
      if (!rig) {
        rig = this.createPlayerRig(player);
        this.dynamicGroup.add(rig.group);
        this.playerRigs.set(player.id, rig);
      }

      const visible = player.alive || player.isGhost;
      rig.group.visible = visible;
      if (!visible) continue;

      const pos = this.tileToWorld(player.x, player.y, state.cols, state.rows);
      rig.group.position.set(pos.x, player.z, pos.z);

      // Face movement direction smoothly
      const targetYaw = Math.atan2(player.facingX, player.facingY);
      rig.group.rotation.y = targetYaw;

      // Cute walking bob
      const moving = Math.hypot(player.stickX, player.stickY) > 0.15 || player.dashTimer > 0;
      rig.leftFoot.position.z = moving ? Math.sin(player.walkPhase) * 0.14 : 0;
      rig.rightFoot.position.z = moving ? -Math.sin(player.walkPhase) * 0.14 : 0;
      rig.bodyMesh.position.y = 0.42 + (moving ? Math.abs(Math.sin(player.walkPhase)) * 0.06 : 0);

      // Ghost translucency & blink invulnerability
      const ghostAlpha = player.isGhost ? 0.56 : player.invulnTimer > 0 && Math.floor(this.animTime * 16) % 2 === 0 ? 0.45 : 1.0;
      for (const m of rig.materials) {
        m.opacity = ghostAlpha;
      }

      rig.shieldMesh.visible = player.alive && player.hasShield;
      rig.gloveLeft.visible = player.alive && player.hasGlove;
      rig.gloveRight.visible = player.alive && player.hasGlove;

      if (rig.lastExpression !== player.expression) {
        rig.lastExpression = player.expression;
        const faceMat = rig.facePlane.material as THREE.MeshBasicMaterial;
        faceMat.map = this.faceTextures.get(player.expression) ?? null;
        faceMat.needsUpdate = true;
      }
    }
  }

  private syncBombs(state: BomKampungState): void {
    if (!this.dynamicGroup) return;
    const activeIds = new Set<string>();
    for (const bomb of state.bombs) {
      activeIds.add(bomb.id);
      let vis = this.bombVisuals.get(bomb.id);
      if (!vis) {
        vis = this.createBombVisual(bomb.ownerColor, bomb.isSuper, bomb.isGhostBomb);
        this.dynamicGroup.add(vis.group);
        this.bombVisuals.set(bomb.id, vis);
      }
      const pos = this.tileToWorld(bomb.x, bomb.y, state.cols, state.rows);
      vis.group.position.set(pos.x, bomb.z, pos.z);

      // Urgent swelling pulse as fuse runs out!
      const urgency = 1 - Math.max(0, Math.min(1, bomb.fuse / Math.max(0.1, bomb.maxFuse)));
      const pulseSpeed = 8 + urgency * 24;
      const s = 1 + Math.sin(this.animTime * pulseSpeed) * (0.06 + urgency * 0.14);
      vis.sphere.scale.set(s, 2 - s, s);
      vis.spark.rotation.y = this.animTime * 14;
      vis.spark.scale.setScalar(0.85 + Math.sin(this.animTime * 30) * 0.3);
      vis.warnRing.visible = !bomb.flying && urgency > 0.45;
      vis.warnRing.scale.setScalar(0.9 + urgency * 0.35);
    }
    for (const [id, vis] of this.bombVisuals.entries()) {
      if (!activeIds.has(id)) {
        this.dynamicGroup.remove(vis.group);
        this.bombVisuals.delete(id);
      }
    }
  }

  private syncExplosions(state: BomKampungState): void {
    if (!this.dynamicGroup) return;
    const activeIds = new Set<string>();
    for (const exp of state.explosions) {
      activeIds.add(exp.id);
      let vis = this.explosionVisuals.get(exp.id);
      if (!vis) {
        const g = new THREE.Group();
        const flameMatCore = new THREE.MeshBasicMaterial({
          color: exp.isBarrel ? 0xff3b30 : 0xffd23f,
          transparent: true,
          opacity: 0.95,
        });
        const flameMatArm = new THREE.MeshBasicMaterial({
          color: exp.isChain ? 0xff9f1c : 0xff5400,
          transparent: true,
          opacity: 0.88,
        });
        let centerPos = { x: 0, z: 0 };
        for (const t of exp.tiles) {
          const pos = this.tileToWorld(t.col, t.row, state.cols, state.rows);
          if (t.isCenter) {
            centerPos = pos;
            const core = new THREE.Mesh(new THREE.SphereGeometry(0.56, 14, 12), flameMatCore);
            core.position.set(pos.x, 0.45, pos.z);
            g.add(core);
          } else {
            const beam = new THREE.Mesh(
              new THREE.BoxGeometry(
                t.dir === 'h' ? 0.98 : 0.62,
                0.68,
                t.dir === 'v' ? 0.98 : 0.62,
              ),
              flameMatArm,
            );
            beam.position.set(pos.x, 0.36, pos.z);
            g.add(beam);
          }
        }
        const ring = new THREE.Mesh(
          new THREE.RingGeometry(0.4, 0.68, 24),
          new THREE.MeshBasicMaterial({
            color: 0xffffff,
            transparent: true,
            opacity: 0.85,
            side: THREE.DoubleSide,
          }),
        );
        ring.rotation.x = -Math.PI / 2;
        ring.position.set(centerPos.x, 0.08, centerPos.z);
        g.add(ring);

        this.dynamicGroup.add(g);
        vis = { group: g, ring };
        this.explosionVisuals.set(exp.id, vis);
      }

      const ratio = Math.max(0, exp.timer / Math.max(0.05, exp.maxTimer));
      vis.group.scale.set(1, 0.35 + ratio * 0.9, 1);
      vis.ring.scale.setScalar(1 + (1 - ratio) * 2.6);
      (vis.ring.material as THREE.MeshBasicMaterial).opacity = ratio * 0.8;
    }
    for (const [id, vis] of this.explosionVisuals.entries()) {
      if (!activeIds.has(id)) {
        this.dynamicGroup.remove(vis.group);
        this.explosionVisuals.delete(id);
      }
    }
  }

  private syncFallingIrons(state: BomKampungState): void {
    if (!this.dynamicGroup) return;
    const activeIds = new Set<string>();
    for (const iron of state.fallingIrons) {
      activeIds.add(iron.id);
      let vis = this.fallingIronVisuals.get(iron.id);
      if (!vis) {
        const g = new THREE.Group();
        const block = new THREE.Mesh(
          this.ironGeo,
          new THREE.MeshStandardMaterial({ color: 0x475569, metalness: 0.7, roughness: 0.25 }),
        );
        g.add(block);
        const shadowRing = new THREE.Mesh(
          new THREE.RingGeometry(0.24, 0.44, 16),
          new THREE.MeshBasicMaterial({
            color: 0xff3b30,
            transparent: true,
            opacity: 0.85,
            side: THREE.DoubleSide,
          }),
        );
        shadowRing.rotation.x = -Math.PI / 2;
        shadowRing.position.y = 0.05;
        g.add(shadowRing);
        this.dynamicGroup.add(g);
        vis = { group: g, block, shadowRing };
        this.fallingIronVisuals.set(iron.id, vis);
      }
      const pos = this.tileToWorld(iron.col, iron.row, state.cols, state.rows);
      const t = Math.max(0, iron.warnTimer / Math.max(0.1, iron.maxWarn));
      vis.group.position.set(pos.x, 0, pos.z);
      vis.block.position.y = 0.48 + t * t * 9.5;
      vis.shadowRing.scale.setScalar(0.5 + (1 - t) * 0.6);
    }
    for (const [id, vis] of this.fallingIronVisuals.entries()) {
      if (!activeIds.has(id)) {
        this.dynamicGroup.remove(vis.group);
        this.fallingIronVisuals.delete(id);
      }
    }
  }

  private syncDebris(state: BomKampungState): void {
    if (!this.dynamicGroup) return;
    while (this.debrisMeshPool.length < state.debris.length) {
      const m = new THREE.Mesh(
        this.debrisGeo,
        new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.6 }),
      );
      this.dynamicGroup.add(m);
      this.debrisMeshPool.push(m);
    }
    for (let i = 0; i < this.debrisMeshPool.length; i++) {
      const m = this.debrisMeshPool[i]!;
      const d = state.debris[i];
      if (!d) {
        m.visible = false;
        continue;
      }
      m.visible = true;
      const pos = this.tileToWorld(d.x, d.y, state.cols, state.rows);
      m.position.set(pos.x, d.z, pos.z);
      m.rotation.set(d.age * 9, d.age * 7, 0);
      const scale = Math.max(0.1, 1 - d.age / d.maxAge);
      m.scale.setScalar(scale);
      (m.material as THREE.MeshStandardMaterial).color.setHex(d.color);
    }
  }

  private renderHudAndLabels(
    state: BomKampungState,
    options: { phase: 'countdown' | 'playing' | 'finished'; countdownSec?: number },
  ): void {
    // Timer
    if (this.hudTimerEl) {
      const secs = Math.max(0, Math.ceil(state.timeLeft));
      const m = Math.floor(secs / 60);
      const s = secs % 60;
      this.hudTimerEl.textContent = `${m}:${String(s).padStart(2, '0')}`;
      this.hudTimerEl.style.backgroundColor = state.suddenDeathActive || secs <= 15 ? '#FF3B30' : '#FFD23F';
      this.hudTimerEl.style.color = state.suddenDeathActive || secs <= 15 ? '#FFFFFF' : '#111111';
    }

    if (this.hudModeBadgeEl) {
      this.hudModeBadgeEl.textContent = state.suddenDeathActive
        ? `⚠️ SUDDEN DEATH · ${state.arena.emoji} ${state.arena.name}`
        : `${state.arena.emoji} ${state.arena.name} · ${
            state.mode === 'chaos' ? '🔥 Chaos Mania' : '💥 Battle Royale'
          }`;
    }

    // Player scoreboard pills
    if (this.hudPlayersEl) {
      const html = state.players
        .map((p) => {
          const status = p.isGhost
            ? '👻'
            : !p.alive
              ? '💀'
              : p.hasShield
                ? '🛡️'
                : p.hasSuperBomb
                  ? '🧨'
                  : '💣';
          return `
            <div class="flex items-center gap-2 bg-white/95 border-[2.5px] border-[#111] rounded-full px-3 py-1 shadow-[3px_3px_0_#111] ${
              !p.alive && !p.isGhost ? 'opacity-50' : ''
            }">
              <span class="w-3.5 h-3.5 rounded-full border-2 border-[#111] inline-block shrink-0" style="background:${escapeHtml(p.color)}"></span>
              <span class="font-extrabold text-xs text-[#111] max-w-[92px] truncate">${escapeHtml(p.name)}</span>
              <span class="text-xs font-black text-[#D94B2B]">${status} ${Math.round(p.score)}</span>
              <span class="text-[10px] font-black bg-[#FFF3CD] border border-[#111] rounded-full px-1.5">💥${p.kos}</span>
            </div>
          `;
        })
        .join('');
      this.hudPlayersEl.innerHTML = html;
    }

    // Countdown overlay
    if (this.hudCountdownEl) {
      if (options.phase === 'countdown') {
        const n = Math.max(1, Math.ceil(options.countdownSec ?? 3));
        this.hudCountdownEl.classList.remove('hidden');
        this.hudCountdownEl.innerHTML = `
          <div class="text-xs font-black uppercase tracking-widest">${escapeHtml(state.arena.emoji)} ${escapeHtml(state.arena.name)}</div>
          <div class="font-display text-7xl text-[#FF6B4A] leading-none my-1">${n}</div>
          <div class="text-sm font-extrabold">${escapeHtml(state.arena.mechanicSummary)}</div>
        `;
      } else {
        this.hudCountdownEl.classList.add('hidden');
      }
    }

    // Event banner
    if (this.hudBannerEl) {
      if (state.bannerText) {
        this.hudBannerEl.classList.remove('hidden');
        this.hudBannerEl.textContent = state.bannerText;
      } else {
        this.hudBannerEl.classList.add('hidden');
      }
    }

    // Screen-projected player name tags + speech bubbles
    if (this.labelsLayer && this.camera && this.canvasMount) {
      const w = this.canvasMount.clientWidth;
      const h = this.canvasMount.clientHeight;
      if (w > 0 && h > 0) {
        const chips: string[] = [];
        for (const p of state.players) {
          if (!p.alive && !p.isGhost) continue;
          const worldPos = this.tileToWorld(p.x, p.y, state.cols, state.rows);
          this.tempVec3.set(worldPos.x, p.z + 1.45, worldPos.z);
          this.tempVec3.project(this.camera);
          const sx = (this.tempVec3.x * 0.5 + 0.5) * w;
          const sy = (-this.tempVec3.y * 0.5 + 0.5) * h;
          if (sx < -40 || sx > w + 40 || sy < -40 || sy > h + 40) continue;

          const bubble = p.bubbleText
            ? `<div class="mb-0.5 bg-white text-[#111] border-2 border-[#111] rounded-full px-2 py-0.5 text-[11px] font-black shadow-[2px_2px_0_#111] whitespace-nowrap">${escapeHtml(p.bubbleText)}</div>`
            : '';

          chips.push(`
            <div style="position:absolute;left:${sx.toFixed(1)}px;top:${sy.toFixed(1)}px;transform:translate(-50%,-100%);" class="flex flex-col items-center">
              ${bubble}
              <div class="px-2 py-0.5 rounded-full border-2 border-[#111] text-[10px] font-black text-[#111] whitespace-nowrap shadow-[2px_2px_0_#111]" style="background:${escapeHtml(p.color)}">
                ${p.isGhost ? '👻 ' : ''}${escapeHtml(p.name)}
              </div>
            </div>
          `);
        }
        this.labelsLayer.innerHTML = chips.join('');
      }
    }
  }

  dispose(): void {
    this.resizeObserver?.disconnect();
    this.resizeObserver = null;
    for (const tex of this.faceTextures.values()) tex.dispose();
    this.faceTextures.clear();
    for (const tex of this.powerUpTextures.values()) tex.dispose();
    this.powerUpTextures.clear();
    this.conveyorTexture?.dispose();
    this.conveyorTexture = null;
    this.crateTexture?.dispose();
    this.crateTexture = null;

    // Reset all scene caches so subsequent matches on the singleton module rebuild cleanly!
    this.tileMeshes.clear();
    this.playerRigs.clear();
    this.bombVisuals.clear();
    this.powerUpVisuals.clear();
    this.explosionVisuals.clear();
    this.fallingIronVisuals.clear();
    this.debrisMeshPool = [];
    this.portalRings = [];
    this.crownMesh = null;
    this.builtArenaId = null;
    this.shakeMagnitude = 0;

    this.renderer?.dispose();
    this.renderer = null;
    this.scene = null;
    this.camera = null;
    this.worldGroup = null;
    this.dynamicGroup = null;
    if (this.container) this.container.innerHTML = '';
    this.container = null;
  }
}
