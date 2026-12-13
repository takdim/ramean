import * as THREE from 'three';
import { escapeHtml, isLowQualityMode } from '../_shared/canvas';
import {
  getBombHeldByPlayer,
  isWindActive,
  type ActiveMercon,
  type OperExpression,
  type OperMerconState,
  type OperPlayer,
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
  dangerRing: THREE.Mesh;
  dangerRingMat: THREE.MeshBasicMaterial;
  deflectShield: THREE.Mesh;
  shadowDisc: THREE.Mesh;
  lastExpression: OperExpression;
  materials: THREE.Material[];
}

interface BombVisual {
  group: THREE.Group;
  body: THREE.Mesh;
  spark: THREE.Mesh;
  halo: THREE.Mesh;
  haloMat: THREE.MeshBasicMaterial;
  shadow: THREE.Mesh;
}

interface BurstVisual {
  group: THREE.Group;
  ring: THREE.Mesh;
  ringMat: THREE.MeshBasicMaterial;
  sparks: Array<{ mesh: THREE.Mesh; vx: number; vy: number; vz: number }>;
}

function makeFaceTexture(expression: OperExpression): THREE.CanvasTexture {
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
  } else if (expression === 'stun') {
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
  } else if (expression === 'throw' || expression === 'focus') {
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

function makeConveyorTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#1E293B';
  ctx.fillRect(0, 0, 128, 128);
  ctx.fillStyle = '#F59E0B';
  for (let i = 0; i < 2; i += 1) {
    const x = i * 64 + 10;
    ctx.beginPath();
    ctx.moveTo(x, 24);
    ctx.lineTo(x + 28, 64);
    ctx.lineTo(x, 104);
    ctx.lineTo(x + 18, 104);
    ctx.lineTo(x + 46, 64);
    ctx.lineTo(x + 18, 24);
    ctx.closePath();
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(6, 1);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeFloorGridTexture(base: string, accent: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, 256, 256);
  ctx.fillStyle = accent;
  ctx.fillRect(0, 0, 128, 128);
  ctx.fillRect(128, 128, 128, 128);
  ctx.strokeStyle = 'rgba(17,17,17,0.12)';
  ctx.lineWidth = 4;
  ctx.strokeRect(2, 2, 124, 124);
  ctx.strokeRect(130, 130, 124, 124);
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(7, 5);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export class OperMerconRenderer {
  private container: HTMLElement | null = null;
  private rootEl: HTMLDivElement | null = null;
  private canvasWrap: HTMLDivElement | null = null;
  private hudTopEl: HTMLDivElement | null = null;
  private hudOverlayEl: HTMLDivElement | null = null;
  private labelLayerEl: HTMLDivElement | null = null;

  private renderer: THREE.WebGLRenderer | null = null;
  private scene: THREE.Scene | null = null;
  private camera: THREE.PerspectiveCamera | null = null;
  private arenaGroup: THREE.Group | null = null;
  private builtArenaId: string | null = null;

  private faceTextures = new Map<OperExpression, THREE.CanvasTexture>();
  private playerRigs = new Map<string, PlayerRig>();
  private bombVisuals = new Map<string, BombVisual>();
  private burstVisuals = new Map<number, BurstVisual>();
  private conveyorTextures: Array<{ tex: THREE.CanvasTexture; speed: number }> = [];
  private portalRings: THREE.Mesh[] = [];
  private windVisuals: Array<{ id: string; group: THREE.Group; streaks: THREE.Mesh[] }> = [];
  private lampions: THREE.Mesh[] = [];
  private labelNodes = new Map<string, HTMLDivElement>();
  private lastHudKey = '';
  private lastOverlayKey = '';
  private resizeObserver: ResizeObserver | null = null;

  mount(container: HTMLElement): void {
    if (!container) return;
    this.dispose();
    this.container = container;
    container.innerHTML = '';

    const root = document.createElement('div');
    root.className = 'relative w-full h-full min-h-0 overflow-hidden select-none bg-[#16113A]';
    root.innerHTML = `
      <div data-role="canvas-wrap" class="absolute inset-0"></div>
      <div data-role="labels" class="pointer-events-none absolute inset-0 overflow-hidden"></div>
      <div data-role="hud-top" class="pointer-events-none absolute top-3 left-3 right-3 flex items-start justify-between gap-2 z-10"></div>
      <div data-role="hud-overlay" class="pointer-events-none absolute inset-0 flex items-center justify-center p-4 z-20"></div>
    `;
    container.appendChild(root);

    this.rootEl = root;
    this.canvasWrap = root.querySelector('[data-role="canvas-wrap"]');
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
    camera.lookAt(0, 0.2, 0.5);
    this.camera = camera;

    const expressions: OperExpression[] = ['happy', 'panic', 'focus', 'throw', 'stun', 'victory'];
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

  private buildArena(state: OperMerconState): void {
    if (!this.scene) return;
    if (this.arenaGroup) {
      this.scene.remove(this.arenaGroup);
      this.arenaGroup = null;
    }
    this.conveyorTextures = [];
    this.portalRings = [];
    this.windVisuals = [];
    this.lampions = [];

    const { arena } = state;
    this.builtArenaId = arena.id;
    this.scene.background = new THREE.Color(arena.skyTop);
    this.scene.fog = new THREE.Fog(arena.fogColor, 26, 68);

    const group = new THREE.Group();

    // Lighting
    const hemi = new THREE.HemisphereLight(arena.ambientLight, arena.skyBottom, 0.95);
    group.add(hemi);

    const dir = new THREE.DirectionalLight(arena.sunLight, 1.35);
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

    // Arena floor slab
    const floorTex = makeFloorGridTexture(arena.floorColor, arena.floorAccent);
    const floorMat = new THREE.MeshStandardMaterial({
      map: floorTex,
      roughness: 0.72,
      metalness: 0.06,
    });

    if (arena.shape === 'octagon') {
      const shape = new THREE.Shape();
      const hw = arena.halfWidth;
      const hd = arena.halfDepth;
      const cutX = hw * 0.56;
      const cutZ = hd * 0.56;
      shape.moveTo(-cutX, -hd);
      shape.lineTo(cutX, -hd);
      shape.lineTo(hw, -cutZ);
      shape.lineTo(hw, cutZ);
      shape.lineTo(cutX, hd);
      shape.lineTo(-cutX, hd);
      shape.lineTo(-hw, cutZ);
      shape.lineTo(-hw, -cutZ);
      shape.closePath();

      const extrude = new THREE.ExtrudeGeometry(shape, { depth: 1.4, bevelEnabled: false });
      extrude.rotateX(Math.PI * 0.5);
      const mesh = new THREE.Mesh(extrude, floorMat);
      mesh.position.y = 0;
      mesh.receiveShadow = true;
      group.add(mesh);

      // Glowing lava sea underneath
      const lavaSea = new THREE.Mesh(
        new THREE.PlaneGeometry(80, 80),
        new THREE.MeshBasicMaterial({ color: '#EA580C' }),
      );
      lavaSea.rotation.x = -Math.PI * 0.5;
      lavaSea.position.y = -1.6;
      group.add(lavaSea);
    } else {
      const floorGeo = new THREE.BoxGeometry(arena.halfWidth * 2, 1.4, arena.halfDepth * 2);
      const floorMesh = new THREE.Mesh(floorGeo, floorMat);
      floorMesh.position.y = -0.7;
      floorMesh.receiveShadow = true;
      group.add(floorMesh);

      // Chunky festive border walls
      const wallMat = new THREE.MeshStandardMaterial({
        color: arena.borderColor,
        roughness: 0.45,
      });
      const wallThick = 0.65;
      const wallH = 1.05;
      const north = new THREE.Mesh(
        new THREE.BoxGeometry(arena.halfWidth * 2 + wallThick * 2, wallH, wallThick),
        wallMat,
      );
      north.position.set(0, wallH * 0.5, -(arena.halfDepth + wallThick * 0.5));
      north.castShadow = true;
      north.receiveShadow = true;
      group.add(north);

      const south = north.clone();
      south.position.z = arena.halfDepth + wallThick * 0.5;
      group.add(south);

      const west = new THREE.Mesh(
        new THREE.BoxGeometry(wallThick, wallH, arena.halfDepth * 2),
        wallMat,
      );
      west.position.set(-(arena.halfWidth + wallThick * 0.5), wallH * 0.5, 0);
      west.castShadow = true;
      group.add(west);

      const east = west.clone();
      east.position.x = arena.halfWidth + wallThick * 0.5;
      group.add(east);
    }

    // Pillars & arena theming props
    for (const pillar of arena.pillars) {
      const pGroup = new THREE.Group();
      const body = new THREE.Mesh(
        new THREE.CylinderGeometry(pillar.radius * 0.92, pillar.radius, pillar.height, 14),
        new THREE.MeshStandardMaterial({ color: pillar.color, roughness: 0.55 }),
      );
      body.position.y = pillar.height * 0.5;
      body.castShadow = true;
      body.receiveShadow = true;
      pGroup.add(body);

      const cap = new THREE.Mesh(
        new THREE.CylinderGeometry(pillar.radius * 1.08, pillar.radius * 1.05, 0.28, 14),
        new THREE.MeshStandardMaterial({ color: '#FFD23F', roughness: 0.35 }),
      );
      cap.position.y = pillar.height + 0.14;
      pGroup.add(cap);

      // Glowing lampion orb on Alun-Alun pillars
      if (arena.id === 'alun') {
        const lamp = new THREE.Mesh(
          new THREE.SphereGeometry(0.42, 12, 12),
          new THREE.MeshBasicMaterial({ color: '#FF4D4D' }),
        );
        lamp.position.y = pillar.height + 0.78;
        pGroup.add(lamp);
        this.lampions.push(lamp);
      }

      pGroup.position.set(pillar.x, 0, pillar.z);
      group.add(pGroup);
    }

    // Festive overhead lampion string for Alun-Alun
    if (arena.id === 'alun') {
      const colors = ['#FF4D4D', '#FFD23F', '#2EC4B6', '#FF80AB'];
      for (let i = -4; i <= 4; i += 1) {
        const bulb = new THREE.Mesh(
          new THREE.SphereGeometry(0.32, 10, 10),
          new THREE.MeshBasicMaterial({ color: colors[Math.abs(i) % colors.length] }),
        );
        bulb.position.set(i * 2.2, 4.8 + Math.abs(i) * 0.15, -(arena.halfDepth + 0.3));
        group.add(bulb);
        this.lampions.push(bulb);
      }
    }

    // Bounce trampolines
    for (const pad of arena.bouncePads) {
      const pGroup = new THREE.Group();
      const rim = new THREE.Mesh(
        new THREE.CylinderGeometry(pad.radius, pad.radius * 1.08, 0.28, 18),
        new THREE.MeshStandardMaterial({ color: '#111111', roughness: 0.5 }),
      );
      rim.position.y = 0.14;
      pGroup.add(rim);

      const spring = new THREE.Mesh(
        new THREE.CylinderGeometry(pad.radius * 0.82, pad.radius * 0.82, 0.32, 18),
        new THREE.MeshStandardMaterial({
          color: '#FFD23F',
          emissive: '#FF9F1C',
          emissiveIntensity: 0.35,
          roughness: 0.3,
        }),
      );
      spring.position.y = 0.2;
      pGroup.add(spring);

      pGroup.position.set(pad.x, 0, pad.z);
      group.add(pGroup);
    }

    // Conveyor belts
    for (const conv of arena.conveyors) {
      const tex = makeConveyorTexture();
      const isHorizontal = Math.abs(conv.pushX) >= Math.abs(conv.pushZ);
      const belt = new THREE.Mesh(
        new THREE.BoxGeometry(conv.width, 0.14, conv.depth),
        new THREE.MeshStandardMaterial({ map: tex, roughness: 0.55 }),
      );
      if (!isHorizontal) {
        tex.center.set(0.5, 0.5);
        tex.rotation = conv.pushZ > 0 ? -Math.PI * 0.5 : Math.PI * 0.5;
      } else if (conv.pushX < 0) {
        tex.center.set(0.5, 0.5);
        tex.rotation = Math.PI;
      }
      belt.position.set(conv.x, 0.08, conv.z);
      belt.receiveShadow = true;
      group.add(belt);
      this.conveyorTextures.push({ tex, speed: 1.8 });
    }

    // Warp portals
    for (const pair of arena.portals) {
      for (const endpoint of [pair.a, pair.b]) {
        const disc = new THREE.Mesh(
          new THREE.TorusGeometry(pair.radius * 0.82, 0.16, 10, 24),
          new THREE.MeshBasicMaterial({ color: pair.color }),
        );
        disc.rotation.x = Math.PI * 0.5;
        disc.position.set(endpoint.x, 0.22, endpoint.z);
        group.add(disc);
        this.portalRings.push(disc);

        const core = new THREE.Mesh(
          new THREE.CircleGeometry(pair.radius * 0.72, 20),
          new THREE.MeshBasicMaterial({
            color: pair.color,
            transparent: true,
            opacity: 0.38,
          }),
        );
        core.rotation.x = -Math.PI * 0.5;
        core.position.set(endpoint.x, 0.14, endpoint.z);
        group.add(core);
      }
    }

    // Wind zones
    for (const wind of arena.windBlowers) {
      const wGroup = new THREE.Group();
      const zone = new THREE.Mesh(
        new THREE.PlaneGeometry(wind.width, wind.depth),
        new THREE.MeshBasicMaterial({
          color: '#38BDF8',
          transparent: true,
          opacity: 0.16,
        }),
      );
      zone.rotation.x = -Math.PI * 0.5;
      zone.position.set(wind.x, 0.06, wind.z);
      wGroup.add(zone);

      const streaks: THREE.Mesh[] = [];
      for (let i = 0; i < 4; i += 1) {
        const s = new THREE.Mesh(
          new THREE.BoxGeometry(0.14, 0.14, 1.35),
          new THREE.MeshBasicMaterial({ color: '#BAE6FD', transparent: true, opacity: 0.75 }),
        );
        s.position.set(
          wind.x + (i - 1.5) * (wind.width * 0.22),
          0.65 + (i % 2) * 0.3,
          wind.z,
        );
        wGroup.add(s);
        streaks.push(s);
      }
      group.add(wGroup);
      this.windVisuals.push({ id: wind.id, group: wGroup, streaks });
    }

    // Lava hazard pits
    for (const pit of arena.hazardPits) {
      const pitMesh = new THREE.Mesh(
        new THREE.BoxGeometry(pit.width, 0.16, pit.depth),
        new THREE.MeshBasicMaterial({ color: '#FF5722' }),
      );
      pitMesh.position.set(pit.x, 0.04, pit.z);
      group.add(pitMesh);

      const rim = new THREE.Mesh(
        new THREE.BoxGeometry(pit.width + 0.26, 0.12, pit.depth + 0.26),
        new THREE.MeshStandardMaterial({ color: '#292524', roughness: 0.9 }),
      );
      rim.position.set(pit.x, 0.01, pit.z);
      group.add(rim);
    }

    this.scene.add(group);
    this.arenaGroup = group;
  }

  private getOrCreatePlayerRig(player: OperPlayer): PlayerRig {
    const existing = this.playerRigs.get(player.id);
    if (existing) return existing;

    const group = new THREE.Group();
    const bodyPivot = new THREE.Group();
    group.add(bodyPivot);

    const bodyMat = new THREE.MeshStandardMaterial({
      color: player.color,
      roughness: 0.36,
      metalness: 0.04,
    });
    const bodyMesh = new THREE.Mesh(new THREE.CapsuleGeometry(0.42, 0.36, 8, 16), bodyMat);
    bodyMesh.position.y = 0.68;
    bodyMesh.castShadow = true;
    bodyPivot.add(bodyMesh);

    // Festive headband
    const bandMat = new THREE.MeshStandardMaterial({ color: '#FFFFFF', roughness: 0.4 });
    const band = new THREE.Mesh(new THREE.TorusGeometry(0.4, 0.065, 8, 18), bandMat);
    band.rotation.x = Math.PI * 0.5;
    band.position.y = 0.95;
    bodyPivot.add(band);

    const faceMat = new THREE.MeshBasicMaterial({
      map: this.faceTextures.get('happy'),
      transparent: true,
    });
    const facePlane = new THREE.Mesh(new THREE.PlaneGeometry(0.56, 0.56), faceMat);
    facePlane.position.set(0, 0.72, 0.43);
    bodyPivot.add(facePlane);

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

    // Ground danger ring (visible when holding mercon!)
    const dangerRingMat = new THREE.MeshBasicMaterial({
      color: '#FF2D20',
      transparent: true,
      opacity: 0.85,
      side: THREE.DoubleSide,
    });
    const dangerRing = new THREE.Mesh(new THREE.RingGeometry(0.82, 1.18, 28), dangerRingMat);
    dangerRing.rotation.x = -Math.PI * 0.5;
    dangerRing.position.y = 0.09;
    dangerRing.visible = false;
    group.add(dangerRing);

    // Deflect shield bubble (visible briefly during dash deflect)
    const deflectMat = new THREE.MeshBasicMaterial({
      color: '#4CC9F0',
      transparent: true,
      opacity: 0.4,
      wireframe: true,
    });
    const deflectShield = new THREE.Mesh(new THREE.SphereGeometry(0.88, 14, 12), deflectMat);
    deflectShield.position.y = 0.75;
    deflectShield.visible = false;
    group.add(deflectShield);

    // Ground shadow disc (helps read jump height)
    const shadowMat = new THREE.MeshBasicMaterial({
      color: '#000000',
      transparent: true,
      opacity: 0.34,
    });
    const shadowDisc = new THREE.Mesh(new THREE.CircleGeometry(0.52, 16), shadowMat);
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
      dangerRing,
      dangerRingMat,
      deflectShield,
      shadowDisc,
      lastExpression: 'happy',
      materials: [bodyMat, bandMat, faceMat, limbMat, dangerRingMat, deflectMat, shadowMat],
    };
    this.playerRigs.set(player.id, rig);
    return rig;
  }

  private getOrCreateBombVisual(bomb: ActiveMercon): BombVisual {
    const existing = this.bombVisuals.get(bomb.id);
    if (existing) return existing;

    const group = new THREE.Group();

    // Giant festive Indonesian red-and-gold Mercon / Petasan cylinder!
    const body = new THREE.Mesh(
      new THREE.CylinderGeometry(0.32, 0.34, 0.86, 14),
      new THREE.MeshStandardMaterial({
        color: '#E63946',
        emissive: '#B91C1C',
        emissiveIntensity: 0.35,
        roughness: 0.32,
      }),
    );
    body.rotation.z = 0.22;
    body.castShadow = true;
    group.add(body);

    const goldBand1 = new THREE.Mesh(
      new THREE.CylinderGeometry(0.35, 0.35, 0.14, 14),
      new THREE.MeshStandardMaterial({ color: '#FFD23F', metalness: 0.3, roughness: 0.3 }),
    );
    goldBand1.position.y = 0.18;
    body.add(goldBand1);

    const goldBand2 = goldBand1.clone();
    goldBand2.position.y = -0.18;
    body.add(goldBand2);

    // Fuse stem + bright sizzling spark
    const fuse = new THREE.Mesh(
      new THREE.CylinderGeometry(0.04, 0.04, 0.35, 8),
      new THREE.MeshBasicMaterial({ color: '#FFF3C4' }),
    );
    fuse.position.y = 0.56;
    body.add(fuse);

    const spark = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.22, 0),
      new THREE.MeshBasicMaterial({ color: '#FFE066' }),
    );
    spark.position.y = 0.78;
    body.add(spark);

    const haloMat = new THREE.MeshBasicMaterial({
      color: '#FF4D4D',
      transparent: true,
      opacity: 0.4,
      side: THREE.DoubleSide,
    });
    const halo = new THREE.Mesh(new THREE.RingGeometry(0.45, 0.72, 20), haloMat);
    halo.rotation.x = -Math.PI * 0.5;
    group.add(halo);

    const shadow = new THREE.Mesh(
      new THREE.CircleGeometry(0.4, 14),
      new THREE.MeshBasicMaterial({ color: '#000000', transparent: true, opacity: 0.3 }),
    );
    shadow.rotation.x = -Math.PI * 0.5;
    group.add(shadow);

    this.scene?.add(group);
    const vis: BombVisual = { group, body, spark, halo, haloMat, shadow };
    this.bombVisuals.set(bomb.id, vis);
    return vis;
  }

  private syncBursts(state: OperMerconState): void {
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
        const ring = new THREE.Mesh(new THREE.RingGeometry(0.4, 0.9, 24), ringMat);
        ring.rotation.x = -Math.PI * 0.5;
        group.add(ring);

        const sparks: BurstVisual['sparks'] = [];
        const sparkCount = b.kind === 'explosion' ? 16 : 7;
        const sparkColors =
          b.kind === 'explosion'
            ? ['#FF3B30', '#FFD23F', '#FF9F1C', '#FFFFFF', '#FF80AB']
            : [b.color, '#FFFFFF'];
        for (let i = 0; i < sparkCount; i += 1) {
          const angle = (i / sparkCount) * Math.PI * 2;
          const speed = (b.kind === 'explosion' ? 5.5 : 3.2) * (0.75 + (i % 3) * 0.25);
          const mesh = new THREE.Mesh(
            new THREE.OctahedronGeometry(b.kind === 'explosion' ? 0.28 : 0.16, 0),
            new THREE.MeshBasicMaterial({ color: sparkColors[i % sparkColors.length] }),
          );
          group.add(mesh);
          sparks.push({
            mesh,
            vx: Math.cos(angle) * speed,
            vy: (b.kind === 'explosion' ? 5.8 : 3.4) + (i % 3) * 1.1,
            vz: Math.sin(angle) * speed,
          });
        }
        group.position.set(b.x, b.y, b.z);
        this.scene.add(group);
        vis = { group, ring, ringMat, sparks };
        this.burstVisuals.set(b.id, vis);
      }

      const t = Math.min(1, b.age / b.duration);
      const maxScale = b.kind === 'explosion' ? 5.5 : 2.1;
      vis.ring.scale.setScalar(1 + t * maxScale);
      vis.ringMat.opacity = Math.max(0, 1 - t);
      for (const sp of vis.sparks) {
        sp.mesh.position.set(
          sp.vx * b.age,
          Math.max(-b.y + 0.1, sp.vy * b.age - 6.5 * b.age * b.age),
          sp.vz * b.age,
        );
        sp.mesh.scale.setScalar(Math.max(0.05, 1 - t));
      }
    }
  }

  private renderHud(
    state: OperMerconState,
    phase: 'idle' | 'countdown' | 'playing' | 'finished',
    countdownSec: number,
  ): void {
    if (!this.hudTopEl || !this.hudOverlayEl) return;

    const minFuse = state.bombs.reduce((m, b) => Math.min(m, b.fuseLeft), Infinity);
    const fuseLabel =
      Number.isFinite(minFuse) && phase === 'playing' ? `${minFuse.toFixed(1)}d` : '--';
    const urgentFuse = Number.isFinite(minFuse) && minFuse <= 3.0;
    const aliveCount = state.players.filter((p) => p.alive).length;

    const topKey = `${phase}:${state.round}:${Math.ceil(state.timeRemaining)}:${fuseLabel}:${aliveCount}:${state.players.map((p) => `${p.id}:${p.alive ? 1 : 0}:${Math.round(p.score)}`).join(',')}`;
    if (topKey !== this.lastHudKey) {
      this.lastHudKey = topKey;
      const sorted = [...state.players].sort((a, b) => b.score - a.score);
      const chips = sorted
        .slice(0, 8)
        .map((p) => {
          const holds = Boolean(getBombHeldByPlayer(state, p.id));
          return `
            <div class="flex items-center gap-1.5 px-2.5 py-1 rounded-full border-[2px] border-ink text-xs font-extrabold ${
              holds
                ? 'bg-[#FF3B30] text-white animate-pulse'
                : p.alive
                  ? 'bg-white/95 text-ink'
                  : 'bg-ink/40 text-white/60 line-through'
            }">
              <span class="w-2.5 h-2.5 rounded-full border border-ink shrink-0" style="background:${p.color}"></span>
              <span class="max-w-[74px] truncate">${escapeHtml(p.name)}</span>
              <span>${holds ? '🧨' : Math.round(p.score)}</span>
            </div>
          `;
        })
        .join('');

      const rightBadge =
        state.mode === 'panas'
          ? `⏱ ${Math.ceil(state.timeRemaining)}d`
          : `Babak ${state.round}/${state.totalRounds} · 👥 ${aliveCount}/${state.players.length}`;

      this.hudTopEl.innerHTML = `
        <div class="flex flex-wrap items-center gap-1.5 max-w-[68%]">
          <div class="brutal-pill bg-yellow text-ink px-3 py-1 text-xs font-black shadow-brutal-xs">
            ${state.arena.emoji} ${escapeHtml(state.arena.name)}
          </div>
          ${chips}
        </div>
        <div class="flex items-center gap-2 shrink-0">
          ${
            phase === 'playing' && Number.isFinite(minFuse)
              ? `<div class="brutal-pill ${urgentFuse ? 'bg-[#FF3B30] text-white animate-pulse' : 'bg-[#FFE066] text-ink'} px-3.5 py-1 font-display text-lg shadow-brutal-xs">🧨 ${fuseLabel}</div>`
              : ''
          }
          <div class="brutal-pill bg-white text-ink px-3 py-1 text-xs font-black shadow-brutal-xs">
            ${rightBadge}
          </div>
        </div>
      `;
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
            <span class="brutal-pill bg-white text-ink px-3.5 py-1 text-xs">💣 OPER MERCON 3D</span>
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

  private updateLabels(state: OperMerconState): void {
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

      const held = getBombHeldByPlayer(state, p.id);
      vec.set(p.x, p.y + (held ? 2.65 : 1.75), p.z);
      vec.project(this.camera);
      if (vec.z > 1) {
        node.style.display = 'none';
        continue;
      }
      const sx = (vec.x * 0.5 + 0.5) * w;
      const sy = (-vec.y * 0.5 + 0.5) * h;
      node.style.display = 'flex';
      node.style.left = `${sx.toFixed(1)}px`;
      node.style.top = `${sy.toFixed(1)}px`;

      const fuseHtml = held
        ? `<div class="mb-0.5 px-2 py-0.5 rounded-full bg-[#FF2D20] text-white border-[2px] border-ink font-display text-xs shadow-brutal-xs">🧨 ${held.fuseLeft.toFixed(1)}d</div>`
        : '';
      const bubbleHtml = p.bubbleText
        ? `<div class="mb-0.5 px-2 py-0.5 rounded-xl bg-yellow text-ink border-[2px] border-ink text-[11px] font-black whitespace-nowrap shadow-brutal-xs">${escapeHtml(p.bubbleText)}</div>`
        : '';
      const nameHtml = `<div class="px-2 py-0.5 rounded-full bg-white/95 text-ink border-[2px] border-ink text-[11px] font-black whitespace-nowrap shadow-brutal-xs">${escapeHtml(p.name)}</div>`;

      const nextHtml = `${bubbleHtml}${fuseHtml}${nameHtml}`;
      if (node.dataset.html !== nextHtml) {
        node.dataset.html = nextHtml;
        node.innerHTML = nextHtml;
      }
    }
  }

  render(
    state: OperMerconState,
    phase: 'idle' | 'countdown' | 'playing' | 'finished',
    countdownSec: number,
    dt: number,
  ): void {
    if (!this.renderer || !this.scene || !this.camera) return;

    if (this.builtArenaId !== state.arena.id) {
      this.buildArena(state);
    }

    // Animate arena props
    for (const c of this.conveyorTextures) {
      c.tex.offset.x -= dt * c.speed;
    }
    for (const ring of this.portalRings) {
      ring.rotation.z += dt * 2.4;
      const pulse = 1 + Math.sin(state.elapsed * 5) * 0.08;
      ring.scale.setScalar(pulse);
    }
    for (const wv of this.windVisuals) {
      const def = state.arena.windBlowers.find((b) => b.id === wv.id);
      const active = def ? isWindActive(def, state.elapsed) : false;
      wv.group.visible = active;
      if (active && def) {
        for (let i = 0; i < wv.streaks.length; i += 1) {
          const streak = wv.streaks[i]!;
          const offset = ((state.elapsed * 6.5 + i * 1.1) % def.depth) - def.depth * 0.5;
          streak.position.z = def.z + (def.forceZ >= 0 ? offset : -offset);
        }
      }
    }
    for (let i = 0; i < this.lampions.length; i += 1) {
      const lamp = this.lampions[i]!;
      lamp.scale.setScalar(0.92 + Math.sin(state.elapsed * 4 + i) * 0.1);
    }

    // Update players
    for (const p of state.players) {
      const rig = this.getOrCreatePlayerRig(p);
      rig.group.visible = p.alive;
      if (!p.alive) continue;

      rig.group.position.set(p.x, 0, p.z);
      rig.bodyPivot.position.y = Math.max(0, p.y);
      const yaw = Math.atan2(p.facingX, p.facingZ);
      rig.bodyPivot.rotation.y = yaw;

      // Running leg/arm wobble
      const speed = Math.hypot(p.vx, p.vz);
      const runCycle = state.elapsed * (8 + speed * 0.7);
      const amp = Math.min(1, speed / 6);
      rig.leftFoot.position.z = 0.05 + Math.sin(runCycle) * 0.22 * amp;
      rig.rightFoot.position.z = 0.05 - Math.sin(runCycle) * 0.22 * amp;

      const held = getBombHeldByPlayer(state, p.id);
      if (held) {
        // Arms raised holding the ticking mercon!
        rig.leftArm.position.set(-0.42, 1.08, 0.18);
        rig.rightArm.position.set(0.42, 1.08, 0.18);
        rig.dangerRing.visible = true;
        const rate = held.fuseLeft <= 2.5 ? 18 : 8;
        const pulse = 1 + Math.sin(state.elapsed * rate) * 0.18;
        rig.dangerRing.scale.setScalar(pulse);
        rig.dangerRingMat.opacity = 0.65 + Math.sin(state.elapsed * rate) * 0.25;
      } else {
        rig.leftArm.position.set(-0.5, 0.65, -Math.sin(runCycle) * 0.2 * amp);
        rig.rightArm.position.set(0.5, 0.65, Math.sin(runCycle) * 0.2 * amp);
        rig.dangerRing.visible = false;
      }

      rig.deflectShield.visible = p.deflectTimer > 0;
      if (p.deflectTimer > 0) {
        rig.deflectShield.rotation.y += dt * 10;
      }

      const shadowScale = Math.max(0.45, 1 - Math.max(0, p.y) * 0.1);
      rig.shadowDisc.scale.setScalar(shadowScale);

      if (rig.lastExpression !== p.expression) {
        rig.lastExpression = p.expression;
        const faceMat = rig.facePlane.material as THREE.MeshBasicMaterial;
        faceMat.map = this.faceTextures.get(p.expression) ?? this.faceTextures.get('happy')!;
        faceMat.needsUpdate = true;
      }
    }

    // Update bombs
    const activeBombIds = new Set(state.bombs.map((b) => b.id));
    for (const [id, vis] of this.bombVisuals.entries()) {
      if (!activeBombIds.has(id)) {
        this.scene.remove(vis.group);
        this.bombVisuals.delete(id);
      }
    }
    for (const b of state.bombs) {
      const vis = this.getOrCreateBombVisual(b);
      vis.group.position.set(b.x, 0, b.z);
      vis.body.position.y = b.y;
      const urgent = b.fuseLeft <= 2.8;
      const wobble = Math.sin(state.elapsed * (urgent ? 28 : 12));
      vis.body.scale.setScalar(1 + (urgent ? 0.18 : 0.06) * Math.abs(wobble));
      vis.body.rotation.y += dt * (b.state === 'thrown' ? 14 : 4);
      vis.spark.scale.setScalar(0.8 + Math.abs(Math.sin(state.elapsed * 32)) * 0.75);
      vis.spark.rotation.y += dt * 18;
      vis.halo.position.y = 0.11;
      vis.halo.visible = b.state === 'thrown';
      vis.shadow.position.y = 0.06;
      vis.shadow.visible = b.state === 'thrown';
    }

    this.syncBursts(state);

    // Smooth camera with explosion shake
    const shakeAmt = state.cameraShake * 0.55;
    const shakeX = shakeAmt > 0 ? Math.sin(state.elapsed * 68) * shakeAmt : 0;
    const shakeY = shakeAmt > 0 ? Math.cos(state.elapsed * 54) * shakeAmt : 0;
    this.camera.position.set(shakeX, 18.2 + shakeY, 16.4);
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
    for (const tex of this.faceTextures.values()) {
      tex.dispose();
    }
    this.faceTextures.clear();
    for (const c of this.conveyorTextures) {
      c.tex.dispose();
    }
    this.conveyorTextures = [];
    this.playerRigs.clear();
    this.bombVisuals.clear();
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
