import * as THREE from 'three';
import { escapeHtml, isLowQualityMode } from '../_shared/canvas';
import type {
  HujanMortirState,
  IncomingMortar,
  MortirExpression,
  MortirPlayer,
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
  helmetMesh: THREE.Mesh;
  kopiRing: THREE.Mesh;
  shadowDisc: THREE.Mesh;
  lastExpression: MortirExpression;
}

interface MortarVisual {
  group: THREE.Group;
  outerRing: THREE.Mesh;
  fillDisc: THREE.Mesh;
  fillMat: THREE.MeshBasicMaterial;
  shell: THREE.Mesh;
}

interface BurstVisual {
  group: THREE.Group;
  ring: THREE.Mesh;
  ringMat: THREE.MeshBasicMaterial;
  fireball: THREE.Mesh;
  fireballMat: THREE.MeshBasicMaterial;
  sparks: Array<{ mesh: THREE.Mesh; vx: number; vy: number; vz: number }>;
}

function makeFaceTexture(expression: MortirExpression): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, 128, 128);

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
    ctx.arc(42, 48, 5, 0, Math.PI * 2);
    ctx.arc(86, 48, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#D90429';
    ctx.beginPath();
    ctx.ellipse(64, 93, 14, 18, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  } else if (expression === 'hit') {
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
  } else if (expression === 'shove') {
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
  } else if (expression === 'jump') {
    ctx.beginPath();
    ctx.arc(42, 54, 9, 0, Math.PI * 2);
    ctx.arc(86, 54, 9, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#FF595E';
    ctx.beginPath();
    ctx.arc(64, 88, 13, 0, Math.PI * 2);
    ctx.fill();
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

function makeFloorTexture(base: string, accent: string, striped: boolean): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, 256, 256);
  ctx.fillStyle = accent;
  ctx.fillRect(0, 0, 128, 128);
  ctx.fillRect(128, 128, 128, 128);
  if (striped) {
    ctx.strokeStyle = 'rgba(245, 158, 11, 0.25)';
    ctx.lineWidth = 8;
    ctx.strokeRect(4, 4, 248, 248);
  } else {
    ctx.strokeStyle = 'rgba(17,17,17,0.12)';
    ctx.lineWidth = 4;
    ctx.strokeRect(2, 2, 124, 124);
    ctx.strokeRect(130, 130, 124, 124);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(7, 5);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeCrosshairTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, 256, 256);

  ctx.strokeStyle = '#FF2D20';
  ctx.lineWidth = 14;
  ctx.beginPath();
  ctx.arc(128, 128, 112, 0, Math.PI * 2);
  ctx.stroke();

  ctx.strokeStyle = '#FFE066';
  ctx.lineWidth = 7;
  ctx.beginPath();
  ctx.moveTo(128, 24);
  ctx.lineTo(128, 72);
  ctx.moveTo(128, 184);
  ctx.lineTo(128, 232);
  ctx.moveTo(24, 128);
  ctx.lineTo(72, 128);
  ctx.moveTo(184, 128);
  ctx.lineTo(232, 128);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export class HujanMortirRenderer {
  private container: HTMLElement | null = null;
  private rootEl: HTMLDivElement | null = null;
  private canvasWrap: HTMLDivElement | null = null;
  private hudTopEl: HTMLDivElement | null = null;
  private hudWaveEl: HTMLDivElement | null = null;
  private hudOverlayEl: HTMLDivElement | null = null;
  private labelLayerEl: HTMLDivElement | null = null;

  private renderer: THREE.WebGLRenderer | null = null;
  private scene: THREE.Scene | null = null;
  private camera: THREE.PerspectiveCamera | null = null;
  private arenaGroup: THREE.Group | null = null;
  private builtArenaId: string | null = null;

  private crosshairTex: THREE.CanvasTexture | null = null;
  private faceTextures = new Map<MortirExpression, THREE.CanvasTexture>();
  private playerRigs = new Map<string, PlayerRig>();
  private mortarVisuals = new Map<number, MortarVisual>();
  private ballVisuals = new Map<number, THREE.Mesh>();
  private craterVisuals = new Map<number, THREE.Mesh>();
  private crateVisuals = new Map<string, THREE.Mesh>();
  private pickupVisuals = new Map<number, THREE.Group>();
  private burstVisuals = new Map<number, BurstVisual>();
  private laserTurretGroup: THREE.Group | null = null;
  private laserBeam1: THREE.Mesh | null = null;
  private laserBeam2: THREE.Mesh | null = null;

  private labelNodes = new Map<string, HTMLDivElement>();
  private lastHudKey = '';
  private lastWaveKey = '';
  private lastOverlayKey = '';
  private resizeObserver: ResizeObserver | null = null;

  mount(container: HTMLElement): void {
    if (!container) return;
    this.dispose();
    this.container = container;
    container.innerHTML = '';

    const root = document.createElement('div');
    root.className = 'relative w-full h-full min-h-0 overflow-hidden select-none bg-[#2E1F47]';
    root.innerHTML = `
      <div data-role="canvas-wrap" class="absolute inset-0"></div>
      <div data-role="labels" class="pointer-events-none absolute inset-0 overflow-hidden"></div>
      <div data-role="hud-top" class="pointer-events-none absolute top-3 left-3 right-3 flex items-start justify-between gap-2 z-10"></div>
      <div data-role="hud-wave" class="pointer-events-none absolute top-16 left-1/2 -translate-x-1/2 z-10"></div>
      <div data-role="hud-overlay" class="pointer-events-none absolute inset-0 flex items-center justify-center p-4 z-20"></div>
    `;
    container.appendChild(root);

    this.rootEl = root;
    this.canvasWrap = root.querySelector('[data-role="canvas-wrap"]');
    this.labelLayerEl = root.querySelector('[data-role="labels"]');
    this.hudTopEl = root.querySelector('[data-role="hud-top"]');
    this.hudWaveEl = root.querySelector('[data-role="hud-wave"]');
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

    const camera = new THREE.PerspectiveCamera(44, 16 / 9, 0.5, 160);
    camera.position.set(0, 18.5, 16.5);
    camera.lookAt(0, 0.2, 0.4);
    this.camera = camera;

    this.crosshairTex = makeCrosshairTexture();
    const expressions: MortirExpression[] = ['happy', 'panic', 'jump', 'shove', 'hit', 'victory'];
    for (const exp of expressions) {
      this.faceTextures.set(exp, makeFaceTexture(exp));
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

  private buildArena(state: HujanMortirState): void {
    if (!this.scene) return;
    if (this.arenaGroup) {
      this.scene.remove(this.arenaGroup);
      this.arenaGroup = null;
    }
    this.crateVisuals.clear();
    this.laserTurretGroup = null;
    this.laserBeam1 = null;
    this.laserBeam2 = null;

    const { arena } = state;
    this.builtArenaId = arena.id;
    this.scene.background = new THREE.Color(arena.skyTop);
    this.scene.fog = new THREE.Fog(arena.fogColor, 26, 68);

    const group = new THREE.Group();

    const hemi = new THREE.HemisphereLight(arena.ambientLight, arena.skyBottom, 0.95);
    group.add(hemi);

    const dir = new THREE.DirectionalLight(arena.sunLight, 1.38);
    dir.position.set(12, 24, 14);
    if (!isLowQualityMode()) {
      dir.castShadow = true;
      dir.shadow.mapSize.set(1024, 1024);
      dir.shadow.camera.left = -16;
      dir.shadow.camera.right = 16;
      dir.shadow.camera.top = 14;
      dir.shadow.camera.bottom = -14;
      dir.shadow.camera.near = 2;
      dir.shadow.camera.far = 55;
    }
    group.add(dir);

    const floorTex = makeFloorTexture(arena.floorColor, arena.floorAccent, arena.id === 'kapal');
    const floorMat = new THREE.MeshStandardMaterial({
      map: floorTex,
      roughness: 0.72,
      metalness: arena.id === 'kapal' || arena.id === 'stasiun' ? 0.2 : 0.05,
    });

    if (arena.shape === 'octagon') {
      const shape = new THREE.Shape();
      const hw = arena.halfWidth;
      const hd = arena.halfDepth;
      const cx = hw * 0.56;
      const cz = hd * 0.56;
      shape.moveTo(-cx, -hd);
      shape.lineTo(cx, -hd);
      shape.lineTo(hw, -cz);
      shape.lineTo(hw, cz);
      shape.lineTo(cx, hd);
      shape.lineTo(-cx, hd);
      shape.lineTo(-hw, cz);
      shape.lineTo(-hw, -cz);
      shape.closePath();

      const extrude = new THREE.ExtrudeGeometry(shape, { depth: 1.4, bevelEnabled: false });
      extrude.rotateX(Math.PI * 0.5);
      const mesh = new THREE.Mesh(extrude, floorMat);
      mesh.receiveShadow = true;
      group.add(mesh);
    } else {
      const floorMesh = new THREE.Mesh(
        new THREE.BoxGeometry(arena.halfWidth * 2, 1.4, arena.halfDepth * 2),
        floorMat,
      );
      floorMesh.position.y = -0.7;
      floorMesh.receiveShadow = true;
      group.add(floorMesh);

      if (!arena.hasEdgeVoid) {
        const wallMat = new THREE.MeshStandardMaterial({ color: arena.borderColor, roughness: 0.65 });
        const wallT = 0.7;
        const wallH = 1.1;
        const north = new THREE.Mesh(
          new THREE.BoxGeometry(arena.halfWidth * 2 + wallT * 2, wallH, wallT),
          wallMat,
        );
        north.position.set(0, wallH * 0.5, -(arena.halfDepth + wallT * 0.5));
        north.castShadow = true;
        group.add(north);
        const south = north.clone();
        south.position.z = arena.halfDepth + wallT * 0.5;
        group.add(south);
        const west = new THREE.Mesh(
          new THREE.BoxGeometry(wallT, wallH, arena.halfDepth * 2),
          wallMat,
        );
        west.position.set(-(arena.halfWidth + wallT * 0.5), wallH * 0.5, 0);
        west.castShadow = true;
        group.add(west);
        const east = west.clone();
        east.position.x = arena.halfWidth + wallT * 0.5;
        group.add(east);
      }
    }

    // Surrounding environment sea / lava / space void
    if (arena.id === 'kawah') {
      const lava = new THREE.Mesh(
        new THREE.PlaneGeometry(80, 80),
        new THREE.MeshBasicMaterial({ color: '#EA580C' }),
      );
      lava.rotation.x = -Math.PI * 0.5;
      lava.position.y = -1.7;
      group.add(lava);
    } else if (arena.id === 'kapal') {
      const sea = new THREE.Mesh(
        new THREE.PlaneGeometry(80, 80),
        new THREE.MeshBasicMaterial({ color: '#0C4A6E' }),
      );
      sea.rotation.x = -Math.PI * 0.5;
      sea.position.y = -1.8;
      group.add(sea);
    }

    // Perimeter decorative cannons pointing inward!
    const cannonPositions: Array<[number, number, number]> = [
      [-(arena.halfWidth + 1.4), -(arena.halfDepth * 0.5), Math.PI * 0.25],
      [arena.halfWidth + 1.4, -(arena.halfDepth * 0.5), -Math.PI * 0.25],
      [-(arena.halfWidth + 1.4), arena.halfDepth * 0.5, Math.PI * 0.75],
      [arena.halfWidth + 1.4, arena.halfDepth * 0.5, -Math.PI * 0.75],
    ];
    for (const [cx, cz, yaw] of cannonPositions) {
      const cGroup = new THREE.Group();
      const base = new THREE.Mesh(
        new THREE.BoxGeometry(1.1, 0.7, 1.1),
        new THREE.MeshStandardMaterial({ color: '#78350F', roughness: 0.8 }),
      );
      base.position.y = 0.35;
      cGroup.add(base);
      const barrel = new THREE.Mesh(
        new THREE.CylinderGeometry(0.28, 0.38, 1.5, 12),
        new THREE.MeshStandardMaterial({ color: '#1E293B', metalness: 0.45, roughness: 0.4 }),
      );
      barrel.position.set(0, 1.05, 0.2);
      barrel.rotation.x = Math.PI * 0.3;
      cGroup.add(barrel);
      cGroup.position.set(cx, 0, cz);
      cGroup.rotation.y = yaw;
      group.add(cGroup);
    }

    // Wooden crates
    for (const crate of state.crates) {
      const mesh = new THREE.Mesh(
        new THREE.BoxGeometry(crate.size, crate.size, crate.size),
        new THREE.MeshStandardMaterial({ color: '#B45309', roughness: 0.75 }),
      );
      mesh.position.set(crate.x, crate.size * 0.5, crate.z);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      group.add(mesh);
      this.crateVisuals.set(crate.id, mesh);
    }

    // Central laser turret + sweeping beams (if arena supports lasers)
    if (arena.hasLaser) {
      const turret = new THREE.Group();
      const ped = new THREE.Mesh(
        new THREE.CylinderGeometry(0.55, 0.75, 0.9, 14),
        new THREE.MeshStandardMaterial({ color: '#334155', metalness: 0.4, roughness: 0.4 }),
      );
      ped.position.y = 0.45;
      turret.add(ped);

      const core = new THREE.Mesh(
        new THREE.SphereGeometry(0.42, 12, 12),
        new THREE.MeshBasicMaterial({ color: '#FF2D20' }),
      );
      core.position.y = 0.95;
      turret.add(core);

      const beamLen = (Math.max(arena.halfWidth, arena.halfDepth) + 1.0) * 2;
      const beamMat = new THREE.MeshBasicMaterial({
        color: '#FF2D20',
        transparent: true,
        opacity: 0.92,
      });
      const beam1 = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, beamLen, 10), beamMat);
      beam1.rotation.z = Math.PI * 0.5;
      beam1.position.y = 0.55;
      beam1.visible = false;
      turret.add(beam1);

      const beam2 = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, beamLen, 10), beamMat);
      beam2.rotation.x = Math.PI * 0.5;
      beam2.position.y = 0.55;
      beam2.visible = false;
      turret.add(beam2);

      group.add(turret);
      this.laserTurretGroup = turret;
      this.laserBeam1 = beam1;
      this.laserBeam2 = beam2;
    }

    this.scene.add(group);
    this.arenaGroup = group;
  }

  private getOrCreatePlayerRig(player: MortirPlayer): PlayerRig {
    const existing = this.playerRigs.get(player.id);
    if (existing) return existing;

    const group = new THREE.Group();
    const bodyPivot = new THREE.Group();
    group.add(bodyPivot);

    const bodyMat = new THREE.MeshStandardMaterial({ color: player.color, roughness: 0.36 });
    const bodyMesh = new THREE.Mesh(new THREE.CapsuleGeometry(0.42, 0.36, 8, 16), bodyMat);
    bodyMesh.position.y = 0.68;
    bodyMesh.castShadow = true;
    bodyPivot.add(bodyMesh);

    const faceMat = new THREE.MeshBasicMaterial({
      map: this.faceTextures.get('happy'),
      transparent: true,
    });
    const facePlane = new THREE.Mesh(new THREE.PlaneGeometry(0.56, 0.56), faceMat);
    facePlane.position.set(0, 0.72, 0.43);
    bodyPivot.add(facePlane);

    // Steel helmet (visible when holding Helm Baja!)
    const helmetMesh = new THREE.Mesh(
      new THREE.SphereGeometry(0.52, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.55),
      new THREE.MeshStandardMaterial({ color: '#38BDF8', metalness: 0.55, roughness: 0.25 }),
    );
    helmetMesh.position.y = 0.88;
    helmetMesh.visible = false;
    bodyPivot.add(helmetMesh);

    const limbMat = new THREE.MeshStandardMaterial({ color: '#1E293B', roughness: 0.6 });
    const footGeo = new THREE.SphereGeometry(0.16, 10, 10);
    const leftFoot = new THREE.Mesh(footGeo, limbMat);
    leftFoot.position.set(-0.2, 0.16, 0.05);
    bodyPivot.add(leftFoot);
    const rightFoot = new THREE.Mesh(footGeo, limbMat);
    rightFoot.position.set(0.2, 0.16, 0.05);
    bodyPivot.add(rightFoot);

    const armGeo = new THREE.SphereGeometry(0.14, 10, 10);
    const leftArm = new THREE.Mesh(armGeo, bodyMat);
    leftArm.position.set(-0.5, 0.65, 0.05);
    bodyPivot.add(leftArm);
    const rightArm = new THREE.Mesh(armGeo, bodyMat);
    rightArm.position.set(0.5, 0.65, 0.05);
    bodyPivot.add(rightArm);

    const kopiRing = new THREE.Mesh(
      new THREE.RingGeometry(0.62, 0.85, 22),
      new THREE.MeshBasicMaterial({
        color: '#FFD23F',
        transparent: true,
        opacity: 0.85,
        side: THREE.DoubleSide,
      }),
    );
    kopiRing.rotation.x = -Math.PI * 0.5;
    kopiRing.position.y = 0.08;
    kopiRing.visible = false;
    group.add(kopiRing);

    const shadowDisc = new THREE.Mesh(
      new THREE.CircleGeometry(0.52, 16),
      new THREE.MeshBasicMaterial({ color: '#000000', transparent: true, opacity: 0.34 }),
    );
    shadowDisc.rotation.x = -Math.PI * 0.5;
    shadowDisc.position.y = 0.05;
    group.add(shadowDisc);

    this.scene?.add(group);
    const rig: PlayerRig = {
      group,
      bodyPivot,
      bodyMesh,
      facePlane,
      leftFoot,
      rightFoot,
      leftArm,
      rightArm,
      helmetMesh,
      kopiRing,
      shadowDisc,
      lastExpression: 'happy',
    };
    this.playerRigs.set(player.id, rig);
    return rig;
  }

  private syncMortars(state: HujanMortirState): void {
    if (!this.scene) return;
    const activeIds = new Set(state.mortars.map((m) => m.id));
    for (const [id, vis] of this.mortarVisuals.entries()) {
      if (!activeIds.has(id)) {
        this.scene.remove(vis.group);
        this.mortarVisuals.delete(id);
      }
    }

    for (const m of state.mortars) {
      let vis = this.mortarVisuals.get(m.id);
      if (!vis) {
        const group = new THREE.Group();
        const outerRing = new THREE.Mesh(
          new THREE.PlaneGeometry(m.radius * 2, m.radius * 2),
          new THREE.MeshBasicMaterial({
            map: this.crosshairTex,
            transparent: true,
            opacity: 0.95,
          }),
        );
        outerRing.rotation.x = -Math.PI * 0.5;
        outerRing.position.y = 0.09;
        group.add(outerRing);

        const fillMat = new THREE.MeshBasicMaterial({
          color: '#FF2D20',
          transparent: true,
          opacity: 0.32,
          side: THREE.DoubleSide,
        });
        const fillDisc = new THREE.Mesh(new THREE.CircleGeometry(m.radius, 24), fillMat);
        fillDisc.rotation.x = -Math.PI * 0.5;
        fillDisc.position.y = 0.07;
        group.add(fillDisc);

        // Falling 3D mortar shell
        const shell = new THREE.Mesh(
          new THREE.CapsuleGeometry(0.32, 0.48, 6, 12),
          new THREE.MeshStandardMaterial({
            color: '#1E293B',
            emissive: '#EF4444',
            emissiveIntensity: 0.45,
            roughness: 0.3,
          }),
        );
        group.add(shell);

        this.scene.add(group);
        vis = { group, outerRing, fillDisc, fillMat, shell };
        this.mortarVisuals.set(m.id, vis);
      }

      const progress = Math.max(0, Math.min(1, 1 - m.warningLeft / Math.max(0.01, m.warningTotal)));
      vis.outerRing.position.set(m.x, 0.09, m.z);
      vis.outerRing.rotation.z = state.elapsed * 2.5;
      vis.fillDisc.position.set(m.x, 0.07, m.z);
      vis.fillDisc.scale.setScalar(Math.max(0.08, progress));
      vis.fillMat.opacity = 0.22 + progress * 0.45;

      // Parabolic falling shell trajectory from perimeter cannon / high sky down to (m.x, 0, m.z)
      const sx = m.startX + (m.x - m.startX) * progress;
      const sz = m.startZ + (m.z - m.startZ) * progress;
      const sy = Math.max(0.35, (1 - progress) * 14 + Math.sin(progress * Math.PI) * 5.5);
      vis.shell.position.set(sx, sy, sz);
      vis.shell.rotation.x = progress * 1.4;
      vis.shell.rotation.z = progress * 2.1;
    }
  }

  private syncDynamicProps(state: HujanMortirState): void {
    if (!this.scene) return;

    // Crates
    for (const crate of state.crates) {
      const mesh = this.crateVisuals.get(crate.id);
      if (mesh) mesh.visible = crate.intact;
    }

    // Rolling iron cannonballs
    const ballIds = new Set(state.rollingBalls.map((b) => b.id));
    for (const [id, mesh] of this.ballVisuals.entries()) {
      if (!ballIds.has(id)) {
        this.scene.remove(mesh);
        this.ballVisuals.delete(id);
      }
    }
    for (const ball of state.rollingBalls) {
      let mesh = this.ballVisuals.get(ball.id);
      if (!mesh) {
        mesh = new THREE.Mesh(
          new THREE.DodecahedronGeometry(ball.radius, 1),
          new THREE.MeshStandardMaterial({
            color: '#1E293B',
            metalness: 0.6,
            roughness: 0.35,
            emissive: '#F59E0B',
            emissiveIntensity: 0.2,
          }),
        );
        mesh.castShadow = true;
        this.scene.add(mesh);
        this.ballVisuals.set(ball.id, mesh);
      }
      mesh.position.set(ball.x, ball.radius, ball.z);
      mesh.rotation.z = -ball.spinAngle;
    }

    // Lava craters
    const craterIds = new Set(state.craters.map((c) => c.id));
    for (const [id, mesh] of this.craterVisuals.entries()) {
      if (!craterIds.has(id)) {
        this.scene.remove(mesh);
        this.craterVisuals.delete(id);
      }
    }
    for (const cr of state.craters) {
      let mesh = this.craterVisuals.get(cr.id);
      if (!mesh) {
        mesh = new THREE.Mesh(
          new THREE.CircleGeometry(cr.radius, 20),
          new THREE.MeshBasicMaterial({ color: '#FF5722', transparent: true, opacity: 0.9 }),
        );
        mesh.rotation.x = -Math.PI * 0.5;
        this.scene.add(mesh);
        this.craterVisuals.set(cr.id, mesh);
      }
      mesh.position.set(cr.x, 0.08, cr.z);
      const fade = Math.min(1, cr.lifeLeft / 1.4);
      (mesh.material as THREE.MeshBasicMaterial).opacity = 0.85 * fade;
      mesh.scale.setScalar(0.95 + Math.sin(state.elapsed * 7 + cr.id) * 0.06);
    }

    // Pickups
    const pickupIds = new Set(state.pickups.map((p) => p.id));
    for (const [id, grp] of this.pickupVisuals.entries()) {
      if (!pickupIds.has(id)) {
        this.scene.remove(grp);
        this.pickupVisuals.delete(id);
      }
    }
    for (const pk of state.pickups) {
      let grp = this.pickupVisuals.get(pk.id);
      if (!grp) {
        grp = new THREE.Group();
        const mesh = new THREE.Mesh(
          pk.kind === 'helmet'
            ? new THREE.OctahedronGeometry(0.45, 0)
            : new THREE.CylinderGeometry(0.26, 0.22, 0.58, 12),
          new THREE.MeshStandardMaterial({
            color: pk.kind === 'helmet' ? '#38BDF8' : '#FFD23F',
            emissive: pk.kind === 'helmet' ? '#0284C7' : '#D97706',
            emissiveIntensity: 0.45,
            roughness: 0.25,
          }),
        );
        grp.add(mesh);
        const halo = new THREE.Mesh(
          new THREE.RingGeometry(0.5, 0.72, 18),
          new THREE.MeshBasicMaterial({
            color: pk.kind === 'helmet' ? '#38BDF8' : '#FFD23F',
            side: THREE.DoubleSide,
          }),
        );
        halo.rotation.x = -Math.PI * 0.5;
        halo.position.y = -0.5;
        grp.add(halo);
        this.scene.add(grp);
        this.pickupVisuals.set(pk.id, grp);
      }
      grp.position.set(pk.x, 0.75 + Math.sin(state.elapsed * 5 + pk.id) * 0.16, pk.z);
      grp.rotation.y += 0.04;
    }
  }

  private syncBursts(state: HujanMortirState): void {
    if (!this.scene) return;
    const activeIds = new Set(state.bursts.map((b) => b.id));
    for (const [id, vis] of this.burstVisuals.entries()) {
      if (!activeIds.has(id)) {
        this.scene.remove(vis.group);
        this.burstVisuals.delete(id);
      }
    }
    for (const b of state.bursts) {
      let vis = this.burstVisuals.get(b.id);
      if (!vis) {
        const group = new THREE.Group();
        const ringMat = new THREE.MeshBasicMaterial({
          color: b.color,
          transparent: true,
          opacity: 0.9,
          side: THREE.DoubleSide,
        });
        const ring = new THREE.Mesh(new THREE.RingGeometry(0.35, 0.85, 24), ringMat);
        ring.rotation.x = -Math.PI * 0.5;
        group.add(ring);

        const fireballMat = new THREE.MeshBasicMaterial({
          color: b.kind === 'mortar' ? '#FF9F1C' : b.color,
          transparent: true,
          opacity: 0.85,
        });
        const fireball = new THREE.Mesh(new THREE.SphereGeometry(b.radius * 0.5, 12, 10), fireballMat);
        fireball.visible = b.kind === 'mortar';
        group.add(fireball);

        const sparks: BurstVisual['sparks'] = [];
        const count = b.kind === 'mortar' ? 12 : 6;
        for (let i = 0; i < count; i += 1) {
          const ang = (i / count) * Math.PI * 2;
          const sp = new THREE.Mesh(
            new THREE.BoxGeometry(0.22, 0.22, 0.22),
            new THREE.MeshBasicMaterial({ color: i % 2 === 0 ? '#FFD23F' : b.color }),
          );
          group.add(sp);
          sparks.push({
            mesh: sp,
            vx: Math.cos(ang) * (b.radius * 2.2),
            vy: 4.5 + (i % 3) * 1.4,
            vz: Math.sin(ang) * (b.radius * 2.2),
          });
        }
        group.position.set(b.x, b.y, b.z);
        this.scene.add(group);
        vis = { group, ring, ringMat, fireball, fireballMat, sparks };
        this.burstVisuals.set(b.id, vis);
      }

      const t = Math.min(1, b.age / b.duration);
      vis.ring.scale.setScalar(1 + t * (b.radius * 1.6));
      vis.ringMat.opacity = Math.max(0, 1 - t);
      if (vis.fireball.visible) {
        vis.fireball.scale.setScalar(0.5 + t * 1.6);
        vis.fireball.position.y = t * 1.4;
        vis.fireballMat.opacity = Math.max(0, 0.85 * (1 - t));
      }
      for (const sp of vis.sparks) {
        sp.mesh.position.set(
          sp.vx * b.age,
          Math.max(0.08, sp.vy * b.age - 7 * b.age * b.age),
          sp.vz * b.age,
        );
        sp.mesh.scale.setScalar(Math.max(0.05, 1 - t));
      }
    }
  }

  private renderHud(
    state: HujanMortirState,
    phase: 'idle' | 'countdown' | 'playing' | 'finished',
    countdownSec: number,
  ): void {
    if (!this.hudTopEl || !this.hudWaveEl || !this.hudOverlayEl) return;

    const aliveCount = state.players.filter((p) => p.alive).length;
    const topKey = `${phase}:${state.round}:${state.wave}:${Math.ceil(state.timeRemaining)}:${aliveCount}:${state.players.map((p) => `${p.id}:${p.hearts}:${p.hasHelmet ? 1 : 0}:${Math.round(p.score)}`).join(',')}`;

    if (topKey !== this.lastHudKey) {
      this.lastHudKey = topKey;
      const sorted = [...state.players].sort((a, b) => b.score - a.score);
      const chips = sorted
        .slice(0, 8)
        .map((p) => {
          const hearts =
            state.mode === 'bertahan'
              ? p.alive
                ? '❤️'.repeat(Math.max(1, p.hearts))
                : '💀'
              : `${Math.round(p.score)}`;
          return `
            <div class="flex items-center gap-1.5 px-2.5 py-1 rounded-full border-[2px] border-ink text-xs font-extrabold ${
              p.alive ? 'bg-white/95 text-ink' : 'bg-ink/45 text-white/60 line-through'
            }">
              <span class="w-2.5 h-2.5 rounded-full border border-ink shrink-0" style="background:${p.color}"></span>
              <span class="max-w-[72px] truncate">${escapeHtml(p.name)}</span>
              <span>${p.hasHelmet ? '🛡️' : ''}${hearts}</span>
            </div>
          `;
        })
        .join('');

      this.hudTopEl.innerHTML = `
        <div class="flex flex-wrap items-center gap-1.5 max-w-[70%]">
          <div class="brutal-pill bg-yellow text-ink px-3 py-1 text-xs font-black shadow-brutal-xs">
            ${state.arena.emoji} ${escapeHtml(state.arena.name)}
          </div>
          ${chips}
        </div>
        <div class="flex items-center gap-2 shrink-0">
          <div class="brutal-pill ${state.wave >= 4 ? 'bg-[#FF3B30] text-white animate-pulse' : 'bg-coral text-white'} px-3 py-1 text-xs font-black shadow-brutal-xs">
            ☄️ Gelombang ${state.wave}
          </div>
          <div class="brutal-pill bg-white text-ink px-3 py-1 font-display text-base shadow-brutal-xs">
            ⏱ ${Math.ceil(state.timeRemaining)}d
          </div>
        </div>
      `;
    }

    const waveKey = state.waveBannerTimer > 0 && phase === 'playing' ? state.waveBanner : '';
    if (waveKey !== this.lastWaveKey) {
      this.lastWaveKey = waveKey;
      this.hudWaveEl.innerHTML = waveKey
        ? `<div class="brutal-pill bg-[#FF3B30] text-white px-5 py-1.5 font-display text-xl shadow-brutal animate-brutal-pop">${escapeHtml(waveKey)}</div>`
        : '';
    }

    const overlayKey =
      phase === 'countdown'
        ? `cd:${countdownSec}`
        : state.roundPhase === 'intermission'
          ? `int:${state.round}:${state.intermissionBanner}`
          : 'none';
    if (overlayKey !== this.lastOverlayKey) {
      this.lastOverlayKey = overlayKey;
      if (phase === 'countdown') {
        this.hudOverlayEl.innerHTML = `
          <div class="brutal-card bg-yellow px-8 py-6 text-center max-w-lg w-full animate-brutal-pop">
            <span class="brutal-pill bg-white text-ink px-3.5 py-1 text-xs">☄️ HUJAN MORTIR 3D</span>
            <div class="font-display text-8xl text-ink my-1">${Math.max(1, countdownSec)}</div>
            <div class="font-display text-2xl text-ink">${state.arena.emoji} ${escapeHtml(state.arena.name)}</div>
            <p class="text-sm font-extrabold text-ink/80 mt-1">${escapeHtml(state.arena.mechanicSummary)}</p>
          </div>
        `;
      } else if (state.roundPhase === 'intermission') {
        this.hudOverlayEl.innerHTML = `
          <div class="brutal-card bg-mint px-8 py-6 text-center max-w-md w-full animate-brutal-pop">
            <div class="font-display text-3xl text-ink">${escapeHtml(state.intermissionBanner)}</div>
            <p class="text-sm font-extrabold text-ink/80 mt-1">
              ${state.round < state.totalRounds ? 'Siap-siap babak berikutnya!' : 'Menghitung skor akhir...'}
            </p>
          </div>
        `;
      } else {
        this.hudOverlayEl.innerHTML = '';
      }
    }
  }

  private updateLabels(state: HujanMortirState): void {
    if (!this.labelLayerEl || !this.camera || !this.canvasWrap) return;
    const w = this.canvasWrap.clientWidth;
    const h = this.canvasWrap.clientHeight;
    const vec = new THREE.Vector3();

    for (const p of state.players) {
      let node = this.labelNodes.get(p.id);
      if (!node) {
        node = document.createElement('div');
        node.className = 'absolute -translate-x-1/2 -translate-y-full flex flex-col items-center';
        this.labelLayerEl.appendChild(node);
        this.labelNodes.set(p.id, node);
      }
      if (!p.alive) {
        node.style.display = 'none';
        continue;
      }

      vec.set(p.x, p.y + 1.85, p.z);
      vec.project(this.camera);
      if (vec.z > 1) {
        node.style.display = 'none';
        continue;
      }
      node.style.display = 'flex';
      node.style.left = `${((vec.x * 0.5 + 0.5) * w).toFixed(1)}px`;
      node.style.top = `${((-vec.y * 0.5 + 0.5) * h).toFixed(1)}px`;

      const bubbleHtml = p.bubbleText
        ? `<div class="mb-0.5 px-2 py-0.5 rounded-xl bg-yellow text-ink border-[2px] border-ink text-[11px] font-black whitespace-nowrap shadow-brutal-xs">${escapeHtml(p.bubbleText)}</div>`
        : '';
      const nameHtml = `<div class="px-2 py-0.5 rounded-full ${p.inDangerZone ? 'bg-[#FF3B30] text-white' : 'bg-white/95 text-ink'} border-[2px] border-ink text-[11px] font-black whitespace-nowrap shadow-brutal-xs">${escapeHtml(p.name)}</div>`;
      const nextHtml = `${bubbleHtml}${nameHtml}`;
      if (node.dataset.html !== nextHtml) {
        node.dataset.html = nextHtml;
        node.innerHTML = nextHtml;
      }
    }
  }

  render(
    state: HujanMortirState,
    phase: 'idle' | 'countdown' | 'playing' | 'finished',
    countdownSec: number,
    _dt: number,
  ): void {
    if (!this.renderer || !this.scene || !this.camera) return;

    if (this.builtArenaId !== state.arena.id) {
      this.buildArena(state);
    }

    // Update sweeping laser beams
    if (this.laserTurretGroup && this.laserBeam1 && this.laserBeam2) {
      this.laserBeam1.visible = state.laserActive && phase === 'playing';
      this.laserBeam2.visible = state.laserActive && state.laserDual && phase === 'playing';
      this.laserTurretGroup.rotation.y = -state.laserAngle;
    }

    // Update players
    for (const p of state.players) {
      const rig = this.getOrCreatePlayerRig(p);
      rig.group.visible = p.alive;
      if (!p.alive) continue;

      rig.group.position.set(p.x, 0, p.z);
      rig.bodyPivot.position.y = Math.max(0, p.y);
      rig.bodyPivot.rotation.y = Math.atan2(p.facingX, p.facingZ);

      // Blink slightly during post-hit invulnerability
      rig.bodyPivot.visible =
        p.invulnTimer <= 0 || Math.floor(state.elapsed * 18) % 2 === 0;

      const speed = Math.hypot(p.vx, p.vz);
      const runCycle = state.elapsed * (8 + speed * 0.7);
      const amp = Math.min(1, speed / 6);
      rig.leftFoot.position.z = 0.05 + Math.sin(runCycle) * 0.22 * amp;
      rig.rightFoot.position.z = 0.05 - Math.sin(runCycle) * 0.22 * amp;
      rig.leftArm.position.z = -Math.sin(runCycle) * 0.2 * amp;
      rig.rightArm.position.z = Math.sin(runCycle) * 0.2 * amp;

      rig.helmetMesh.visible = p.hasHelmet;
      rig.kopiRing.visible = p.kopiTimer > 0;
      if (p.kopiTimer > 0) {
        rig.kopiRing.scale.setScalar(1 + Math.sin(state.elapsed * 14) * 0.14);
      }
      rig.shadowDisc.scale.setScalar(Math.max(0.45, 1 - Math.max(0, p.y) * 0.09));

      if (rig.lastExpression !== p.expression) {
        rig.lastExpression = p.expression;
        const faceMat = rig.facePlane.material as THREE.MeshBasicMaterial;
        faceMat.map = this.faceTextures.get(p.expression) ?? this.faceTextures.get('happy')!;
        faceMat.needsUpdate = true;
      }
    }

    this.syncMortars(state);
    this.syncDynamicProps(state);
    this.syncBursts(state);

    const shake = state.cameraShake * 0.55;
    const sx = shake > 0 ? Math.sin(state.elapsed * 72) * shake : 0;
    const sy = shake > 0 ? Math.cos(state.elapsed * 58) * shake : 0;
    this.camera.position.set(sx, 18.2 + sy, 16.4);
    this.camera.lookAt(0, 0.2, 0.4);

    this.renderer.render(this.scene, this.camera);
    this.renderHud(state, phase, countdownSec);
    this.updateLabels(state);
  }

  dispose(): void {
    if (this.resizeObserver) {
      this.resizeObserver.disconnect();
      this.resizeObserver = null;
    }
    this.crosshairTex?.dispose();
    this.crosshairTex = null;
    for (const tex of this.faceTextures.values()) tex.dispose();
    this.faceTextures.clear();
    this.playerRigs.clear();
    this.mortarVisuals.clear();
    this.ballVisuals.clear();
    this.craterVisuals.clear();
    this.crateVisuals.clear();
    this.pickupVisuals.clear();
    this.burstVisuals.clear();
    this.labelNodes.clear();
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
