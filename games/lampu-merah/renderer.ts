import * as THREE from 'three';
import type {
  LampuExpression,
  LampuMerahState,
  LampuPlayerState,
} from './simulation';
import type { LampuStageDef } from './levels';

interface Particle {
  mesh: THREE.Mesh;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
}

interface PlayerVisual {
  group: THREE.Group;
  leftArm: THREE.Mesh;
  rightArm: THREE.Mesh;
  leftFoot: THREE.Mesh;
  rightFoot: THREE.Mesh;
  faceMat: THREE.MeshBasicMaterial;
  faceCanvas: HTMLCanvasElement;
  lastExpression: LampuExpression | '';
  labelSprite: THREE.Sprite;
  labelCanvas: HTMLCanvasElement;
  lastLabelKey: string;
  shieldRing: THREE.Mesh;
}

function makeCourseTexture(c1: string, c2: string): THREE.CanvasTexture {
  const cv = document.createElement('canvas');
  cv.width = 256;
  cv.height = 256;
  const ctx = cv.getContext('2d');
  if (ctx) {
    ctx.fillStyle = c1;
    ctx.fillRect(0, 0, 256, 256);
    ctx.fillStyle = c2;
    ctx.fillRect(0, 0, 256, 128);
    ctx.strokeStyle = 'rgba(255,255,255,0.22)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(64, 0);
    ctx.lineTo(64, 256);
    ctx.moveTo(192, 0);
    ctx.lineTo(192, 256);
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(cv);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 10);
  return tex;
}

function makeConveyorTex(): THREE.CanvasTexture {
  const cv = document.createElement('canvas');
  cv.width = 128;
  cv.height = 128;
  const ctx = cv.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#0F172A';
    ctx.fillRect(0, 0, 128, 128);
    ctx.fillStyle = '#22D3EE';
    ctx.beginPath();
    ctx.moveTo(64, 16);
    ctx.lineTo(106, 66);
    ctx.lineTo(82, 66);
    ctx.lineTo(82, 110);
    ctx.lineTo(46, 110);
    ctx.lineTo(46, 66);
    ctx.lineTo(22, 66);
    ctx.closePath();
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(cv);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1, 4);
  return tex;
}

function drawFace(cv: HTMLCanvasElement, expr: LampuExpression): void {
  const ctx = cv.getContext('2d');
  if (!ctx) return;
  ctx.clearRect(0, 0, cv.width, cv.height);

  ctx.fillStyle = '#FFF4E6';
  ctx.beginPath();
  ctx.roundRect(14, 18, 100, 92, 34);
  ctx.fill();

  ctx.strokeStyle = '#111111';
  ctx.fillStyle = '#111111';
  ctx.lineWidth = 6;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  if (expr === 'bonk') {
    const drawX = (cx: number, cy: number) => {
      ctx.beginPath();
      ctx.moveTo(cx - 10, cy - 10);
      ctx.lineTo(cx + 10, cy + 10);
      ctx.moveTo(cx + 10, cy - 10);
      ctx.lineTo(cx - 10, cy + 10);
      ctx.stroke();
    };
    drawX(44, 54);
    drawX(84, 54);
    ctx.beginPath();
    ctx.arc(64, 86, 10, 0, Math.PI * 2);
    ctx.stroke();
  } else if (expr === 'freeze') {
    // Wide frozen staring eyes + tight zip mouth + sweat drop!
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.arc(44, 52, 13, 0, Math.PI * 2);
    ctx.arc(84, 52, 13, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#111111';
    ctx.beginPath();
    ctx.arc(44, 52, 4, 0, Math.PI * 2);
    ctx.arc(84, 52, 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(46, 84);
    ctx.lineTo(82, 84);
    ctx.stroke();
    ctx.fillStyle = '#38BDF8';
    ctx.beginPath();
    ctx.arc(102, 36, 7, 0, Math.PI * 2);
    ctx.fill();
  } else if (expr === 'panic') {
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.arc(44, 52, 12, 0, Math.PI * 2);
    ctx.arc(84, 52, 12, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#111111';
    ctx.beginPath();
    ctx.arc(44, 52, 5, 0, Math.PI * 2);
    ctx.arc(84, 52, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(64, 86, 12, 14, 0, 0, Math.PI * 2);
    ctx.fill();
  } else if (expr === 'focus') {
    ctx.beginPath();
    ctx.moveTo(32, 44);
    ctx.lineTo(54, 50);
    ctx.moveTo(96, 44);
    ctx.lineTo(74, 50);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(44, 58, 6, 0, Math.PI * 2);
    ctx.arc(84, 58, 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(50, 82);
    ctx.lineTo(78, 82);
    ctx.stroke();
  } else if (expr === 'victory') {
    ctx.beginPath();
    ctx.arc(44, 54, 10, Math.PI, 0);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(84, 54, 10, Math.PI, 0);
    ctx.stroke();
    ctx.fillStyle = '#EF4444';
    ctx.beginPath();
    ctx.arc(64, 76, 18, 0, Math.PI);
    ctx.fill();
    ctx.stroke();
  } else {
    ctx.beginPath();
    ctx.arc(44, 54, 7, 0, Math.PI * 2);
    ctx.arc(84, 54, 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(64, 76, 14, 0.15 * Math.PI, 0.85 * Math.PI);
    ctx.stroke();
  }
}

function drawLabelCanvas(
  cv: HTMLCanvasElement,
  name: string,
  color: string,
  speech: string,
): void {
  const ctx = cv.getContext('2d');
  if (!ctx) return;
  ctx.clearRect(0, 0, cv.width, cv.height);

  if (speech) {
    ctx.font = '900 26px "Nunito", sans-serif';
    const textW = Math.min(cv.width - 30, ctx.measureText(speech).width + 32);
    const bx = (cv.width - textW) * 0.5;
    ctx.fillStyle = '#FFF8E7';
    ctx.strokeStyle = '#111111';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.roundRect(bx, 6, textW, 46, 14);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#111111';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(speech, cv.width * 0.5, 30, textW - 16);
  }

  ctx.font = '900 24px "Nunito", sans-serif';
  const pillW = Math.min(cv.width - 60, ctx.measureText(name).width + 36);
  const px = (cv.width - pillW) * 0.5;
  ctx.fillStyle = color;
  ctx.strokeStyle = '#111111';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.roundRect(px, 60, pillW, 38, 19);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#FFFFFF';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.strokeStyle = '#111111';
  ctx.lineWidth = 5;
  ctx.strokeText(name, cv.width * 0.5, 80, pillW - 14);
  ctx.fillText(name, cv.width * 0.5, 80, pillW - 14);
}

function buildGiantWatcher(stage: LampuStageDef): {
  root: THREE.Group;
  headGroup: THREE.Group;
  eyeMeshes: THREE.Mesh[];
  scanCone: THREE.Mesh;
  bulbs: { red: THREE.Mesh; yellow: THREE.Mesh; green: THREE.Mesh };
} {
  const root = new THREE.Group();
  root.position.set(0, 0, stage.watcherZ);

  const dressColor =
    stage.watcherKind === 'boneka'
      ? '#F97316'
      : stage.watcherKind === 'ondel'
        ? '#DB2777'
        : stage.watcherKind === 'salju'
          ? '#F8FAFC'
          : '#334155';
  const accentColor =
    stage.watcherKind === 'boneka'
      ? '#FACC15'
      : stage.watcherKind === 'ondel'
        ? '#FACC15'
        : stage.watcherKind === 'salju'
          ? '#EF4444'
          : '#06B6D4';

  // Pedestal
  const pedestal = new THREE.Mesh(
    new THREE.CylinderGeometry(3.4, 3.8, 1.0, 18),
    new THREE.MeshStandardMaterial({ color: '#1E293B', roughness: 0.6 }),
  );
  pedestal.position.y = 0.5;
  pedestal.receiveShadow = true;
  root.add(pedestal);

  // Towering Body
  const torso = new THREE.Mesh(
    new THREE.CylinderGeometry(1.45, 2.35, 5.2, 16),
    new THREE.MeshStandardMaterial({ color: dressColor, roughness: 0.45 }),
  );
  torso.position.y = 3.5;
  torso.castShadow = true;
  root.add(torso);

  const collar = new THREE.Mesh(
    new THREE.TorusGeometry(1.45, 0.28, 10, 20),
    new THREE.MeshStandardMaterial({ color: accentColor, roughness: 0.4 }),
  );
  collar.rotation.x = Math.PI * 0.5;
  collar.position.y = 5.9;
  root.add(collar);

  // Rotating Giant Head
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 7.45, 0);
  root.add(headGroup);

  const headColor =
    stage.watcherKind === 'mecha'
      ? '#475569'
      : stage.watcherKind === 'salju'
        ? '#FFFFFF'
        : '#FED7AA';
  const headMesh = new THREE.Mesh(
    stage.watcherKind === 'mecha'
      ? new THREE.BoxGeometry(3.1, 2.7, 2.7)
      : new THREE.SphereGeometry(1.75, 18, 16),
    new THREE.MeshStandardMaterial({ color: headColor, roughness: 0.4 }),
  );
  headMesh.castShadow = true;
  headGroup.add(headMesh);

  // Hair / Crown / Hat per theme
  if (stage.watcherKind === 'boneka') {
    const hair = new THREE.Mesh(
      new THREE.SphereGeometry(1.82, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.52),
      new THREE.MeshStandardMaterial({ color: '#18181B', roughness: 0.6 }),
    );
    hair.position.y = 0.15;
    headGroup.add(hair);
    for (const sx of [-1.85, 1.85]) {
      const bun = new THREE.Mesh(
        new THREE.SphereGeometry(0.62, 12, 10),
        new THREE.MeshStandardMaterial({ color: '#18181B', roughness: 0.6 }),
      );
      bun.position.set(sx, 0.25, -0.2);
      headGroup.add(bun);
    }
  } else if (stage.watcherKind === 'ondel') {
    for (let i = -2; i <= 2; i++) {
      const spike = new THREE.Mesh(
        new THREE.CylinderGeometry(0.08, 0.14, 1.9, 8),
        new THREE.MeshStandardMaterial({ color: i % 2 === 0 ? '#FACC15' : '#F43F5E', roughness: 0.4 }),
      );
      spike.position.set(i * 0.55, 2.1, 0);
      spike.rotation.z = -i * 0.22;
      headGroup.add(spike);
    }
  } else if (stage.watcherKind === 'salju') {
    const hat = new THREE.Mesh(
      new THREE.CylinderGeometry(1.05, 1.15, 1.5, 14),
      new THREE.MeshStandardMaterial({ color: '#111827', roughness: 0.7 }),
    );
    hat.position.y = 2.05;
    headGroup.add(hat);
    const nose = new THREE.Mesh(
      new THREE.ConeGeometry(0.28, 1.1, 10),
      new THREE.MeshStandardMaterial({ color: '#F97316', roughness: 0.5 }),
    );
    nose.rotation.x = Math.PI * 0.5;
    nose.position.set(0, -0.1, 1.95);
    headGroup.add(nose);
  } else {
    const antenna = new THREE.Mesh(
      new THREE.CylinderGeometry(0.1, 0.14, 1.5, 8),
      new THREE.MeshStandardMaterial({ color: '#22D3EE', emissive: '#0891B2' }),
    );
    antenna.position.y = 2.0;
    headGroup.add(antenna);
  }

  // Glowing Eyes (on +Z side of head so when headGroup.rotation.y = 0 it stares at players!)
  const eyeMeshes: THREE.Mesh[] = [];
  for (const ex of [-0.62, 0.62]) {
    const eye = new THREE.Mesh(
      new THREE.SphereGeometry(0.32, 12, 10),
      new THREE.MeshStandardMaterial({
        color: '#111111',
        emissive: '#EF4444',
        emissiveIntensity: 0,
      }),
    );
    eye.position.set(ex, 0.2, 1.52);
    headGroup.add(eye);
    eyeMeshes.push(eye);
  }

  // Red Laser Scan Cone attached to head!
  const scanCone = new THREE.Mesh(
    new THREE.ConeGeometry(12.5, 42, 24, 1, true),
    new THREE.MeshBasicMaterial({
      color: '#EF4444',
      transparent: true,
      opacity: 0.16,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
  );
  scanCone.rotation.x = -Math.PI * 0.5;
  scanCone.position.set(0, -2.5, 22);
  scanCone.visible = false;
  headGroup.add(scanCone);

  // Giant Traffic Light Tower beside Watcher
  const pole = new THREE.Mesh(
    new THREE.BoxGeometry(1.75, 5.2, 1.1),
    new THREE.MeshStandardMaterial({ color: '#111827', roughness: 0.5 }),
  );
  pole.position.set(5.4, 5.2, 1.5);
  root.add(pole);
  const stand = new THREE.Mesh(
    new THREE.CylinderGeometry(0.32, 0.38, 3.0, 10),
    new THREE.MeshStandardMaterial({ color: '#475569' }),
  );
  stand.position.set(5.4, 1.5, 1.5);
  root.add(stand);

  const makeBulb = (y: number, color: string) => {
    const m = new THREE.Mesh(
      new THREE.SphereGeometry(0.54, 14, 12),
      new THREE.MeshStandardMaterial({
        color,
        emissive: color,
        emissiveIntensity: 0.15,
      }),
    );
    m.position.set(5.4, y, 2.05);
    root.add(m);
    return m;
  };

  const bulbs = {
    red: makeBulb(6.6, '#EF4444'),
    yellow: makeBulb(5.2, '#FACC15'),
    green: makeBulb(3.8, '#22C55E'),
  };

  return { root, headGroup, eyeMeshes, scanCone, bulbs };
}

export class LampuMerahRenderer {
  private container: HTMLElement | null = null;
  private hostDiv: HTMLDivElement | null = null;
  private hudDiv: HTMLDivElement | null = null;
  private webglRenderer: THREE.WebGLRenderer | null = null;
  private scene: THREE.Scene | null = null;
  private camera: THREE.PerspectiveCamera | null = null;

  private builtStageId: string | null = null;
  private worldRoot: THREE.Group | null = null;
  private watcherHead: THREE.Group | null = null;
  private watcherEyes: THREE.Mesh[] = [];
  private scanCone: THREE.Mesh | null = null;
  private trafficBulbs: { red: THREE.Mesh; yellow: THREE.Mesh; green: THREE.Mesh } | null = null;

  private coverMeshes = new Map<string, THREE.Mesh>();
  private rollerMeshes = new Map<string, THREE.Mesh>();
  private coinMeshes = new Map<string, THREE.Mesh>();
  private conveyorTextures: THREE.CanvasTexture[] = [];
  private laserGroup: THREE.Group | null = null;

  private playerVisuals = new Map<string, PlayerVisual>();
  private particles: Particle[] = [];
  private particleGeo = new THREE.BoxGeometry(0.24, 0.24, 0.24);
  private resizeObserver: ResizeObserver | null = null;
  private lastHudHtml = '';

  mount(container: HTMLElement): void {
    this.container = container;
    this.container.innerHTML = '';

    const wrap = document.createElement('div');
    wrap.style.cssText =
      'position:relative;width:100%;height:100%;overflow:hidden;background:#0F172A;user-select:none;';
    this.container.appendChild(wrap);
    this.hostDiv = wrap;

    const hud = document.createElement('div');
    hud.style.cssText =
      'position:absolute;inset:0;pointer-events:none;z-index:5;font-family:"Nunito",sans-serif;';
    wrap.appendChild(hud);
    this.hudDiv = hud;

    try {
      const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      renderer.shadowMap.enabled = true;
      renderer.shadowMap.type = THREE.PCFSoftShadowMap;
      renderer.domElement.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;display:block;';
      wrap.insertBefore(renderer.domElement, hud);
      this.webglRenderer = renderer;
    } catch {
      this.webglRenderer = null;
    }

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(50, 16 / 9, 0.5, 175);
    this.camera.position.set(0, 10.6, 46);
    this.camera.lookAt(0, 1.8, 18);

    this.resize();
    if (typeof ResizeObserver !== 'undefined') {
      this.resizeObserver = new ResizeObserver(() => this.resize());
      this.resizeObserver.observe(wrap);
    }
  }

  private resize(): void {
    if (!this.hostDiv || !this.webglRenderer || !this.camera) return;
    const w = Math.max(320, this.hostDiv.clientWidth || 1280);
    const h = Math.max(180, this.hostDiv.clientHeight || 720);
    this.webglRenderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  private clearDynamic(): void {
    if (!this.scene) return;
    for (const pv of this.playerVisuals.values()) {
      this.scene.remove(pv.group);
    }
    this.playerVisuals.clear();
    for (const pt of this.particles) {
      this.scene.remove(pt.mesh);
    }
    this.particles = [];
  }

  private buildWorld(stage: LampuStageDef, state: LampuMerahState): void {
    if (!this.scene) return;
    if (this.worldRoot) this.scene.remove(this.worldRoot);
    this.clearDynamic();
    this.coverMeshes.clear();
    this.rollerMeshes.clear();
    this.coinMeshes.clear();
    this.conveyorTextures = [];

    this.scene.background = new THREE.Color(stage.skyTopHex);
    this.scene.fog = new THREE.Fog(stage.fogHex, 42, 115);

    const root = new THREE.Group();
    this.worldRoot = root;
    this.scene.add(root);

    // Lights
    root.add(new THREE.HemisphereLight('#FFFFFF', stage.borderHex, 0.92));
    const dir = new THREE.DirectionalLight('#FFFBEB', 1.15);
    dir.position.set(14, 28, 22);
    dir.castShadow = true;
    dir.shadow.mapSize.set(1024, 1024);
    dir.shadow.camera.left = -22;
    dir.shadow.camera.right = 22;
    dir.shadow.camera.top = 40;
    dir.shadow.camera.bottom = -40;
    root.add(dir);

    // Outer ground
    const outer = new THREE.Mesh(
      new THREE.PlaneGeometry(110, 120),
      new THREE.MeshStandardMaterial({ color: stage.borderHex, roughness: 0.9 }),
    );
    outer.rotation.x = -Math.PI * 0.5;
    outer.position.y = -0.06;
    root.add(outer);

    // Main Course Track
    const courseLen = stage.startZ - stage.finishZ + 12;
    const courseTex = makeCourseTexture(stage.groundHex, stage.laneAltHex);
    const track = new THREE.Mesh(
      new THREE.BoxGeometry(stage.courseHalfW * 2, 0.14, courseLen),
      new THREE.MeshStandardMaterial({
        map: courseTex,
        roughness: stage.id === 'es' ? 0.18 : 0.78,
        metalness: stage.id === 'es' ? 0.15 : 0.02,
      }),
    );
    track.position.set(0, -0.04, (stage.startZ + stage.finishZ) * 0.5);
    track.receiveShadow = true;
    root.add(track);

    // Side fences
    const fenceMat = new THREE.MeshStandardMaterial({ color: '#FFF8E7', roughness: 0.65 });
    for (const side of [-1, 1]) {
      const fence = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.85, courseLen), fenceMat);
      fence.position.set(side * (stage.courseHalfW + 0.25), 0.42, (stage.startZ + stage.finishZ) * 0.5);
      fence.castShadow = true;
      root.add(fence);
    }

    // Scenic trees / lanterns along both sides of the course
    const propTrunkMat = new THREE.MeshStandardMaterial({ color: '#78350F', roughness: 0.9 });
    const propTopMat = new THREE.MeshStandardMaterial({
      color:
        stage.id === 'pasar'
          ? '#F97316'
          : stage.id === 'es'
            ? '#E0F2FE'
            : stage.id === 'pabrik'
              ? '#06B6D4'
              : '#15803D',
      roughness: 0.6,
    });
    for (let pz = stage.startZ; pz >= stage.finishZ; pz -= 11) {
      for (const side of [-1, 1]) {
        const prop = new THREE.Group();
        prop.position.set(side * (stage.courseHalfW + 3.2), 0, pz);
        const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.36, 2.2, 8), propTrunkMat);
        trunk.position.y = 1.1;
        prop.add(trunk);
        const top = new THREE.Mesh(
          stage.id === 'pasar' || stage.id === 'pabrik'
            ? new THREE.SphereGeometry(0.95, 10, 8)
            : new THREE.ConeGeometry(1.5, 3.1, 8),
          propTopMat,
        );
        top.position.y = 3.2;
        top.castShadow = true;
        prop.add(top);
        root.add(prop);
      }
    }

    // Start, Checkpoint, and Finish Lines
    const addLine = (z: number, color: string, width = 0.65) => {
      const strip = new THREE.Mesh(
        new THREE.BoxGeometry(stage.courseHalfW * 2, 0.04, width),
        new THREE.MeshBasicMaterial({ color }),
      );
      strip.position.set(0, 0.04, z);
      root.add(strip);
    };
    addLine(stage.startZ, '#FFFFFF', 0.5);
    for (const cpZ of stage.checkpointZs) {
      addLine(cpZ, '#FACC15', 0.55);
    }
    addLine(stage.finishZ, '#EF4444', 1.15);

    // Giant Watcher + Traffic Tower
    const watcher = buildGiantWatcher(stage);
    root.add(watcher.root);
    this.watcherHead = watcher.headGroup;
    this.watcherEyes = watcher.eyeMeshes;
    this.scanCone = watcher.scanCone;
    this.trafficBulbs = watcher.bulbs;

    // Cover Walls
    for (const cov of state.covers) {
      const mat = new THREE.MeshStandardMaterial({
        color: cov.colorHex,
        roughness: 0.45,
        transparent: Boolean(cov.blinkPeriodSec),
        opacity: cov.blinkPeriodSec ? 0.78 : 1,
      });
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(cov.width, cov.height, cov.depth), mat);
      mesh.position.set(cov.x, cov.height * 0.5, cov.z);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      root.add(mesh);
      this.coverMeshes.set(cov.id, mesh);
    }

    // Conveyors
    for (const cv of stage.conveyors) {
      const tex = makeConveyorTex();
      this.conveyorTextures.push(tex);
      const belt = new THREE.Mesh(
        new THREE.BoxGeometry(cv.width, 0.1, cv.depth),
        new THREE.MeshStandardMaterial({ map: tex, roughness: 0.55 }),
      );
      belt.position.set(cv.x, 0.05, cv.z);
      if (Math.abs(cv.pushX) > Math.abs(cv.pushZ)) {
        belt.rotation.y = cv.pushX > 0 ? -Math.PI * 0.5 : Math.PI * 0.5;
      } else if (cv.pushZ > 0) {
        belt.rotation.y = Math.PI;
      }
      root.add(belt);
    }

    // Rolling Hazards
    for (const r of state.rollers) {
      const mesh = new THREE.Mesh(
        new THREE.SphereGeometry(r.radius, 18, 14),
        new THREE.MeshStandardMaterial({ color: r.colorHex, roughness: 0.35 }),
      );
      mesh.position.set(r.x, r.radius, r.z);
      mesh.castShadow = true;
      root.add(mesh);
      this.rollerMeshes.set(r.id, mesh);
    }

    // Coins
    for (const c of state.coins) {
      const mesh = new THREE.Mesh(
        new THREE.CylinderGeometry(0.42, 0.42, 0.14, 14),
        new THREE.MeshStandardMaterial({
          color: c.golden ? '#FACC15' : '#FB923C',
          emissive: c.golden ? '#CA8A04' : '#9A3412',
          emissiveIntensity: 0.3,
          metalness: 0.45,
          roughness: 0.25,
        }),
      );
      mesh.rotation.x = Math.PI * 0.5;
      mesh.position.set(c.x, 0.72, c.z);
      root.add(mesh);
      this.coinMeshes.set(c.id, mesh);
    }

    this.laserGroup = new THREE.Group();
    root.add(this.laserGroup);

    this.builtStageId = stage.id;
  }

  private ensurePlayerVisual(p: LampuPlayerState): PlayerVisual {
    const existing = this.playerVisuals.get(p.id);
    if (existing) return existing;

    const group = new THREE.Group();
    const bodyMat = new THREE.MeshStandardMaterial({ color: p.color, roughness: 0.45 });
    const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.36, 0.48, 8, 14), bodyMat);
    body.position.y = 0.62;
    body.castShadow = true;
    group.add(body);

    // Tracksuit stripe!
    const stripe = new THREE.Mesh(
      new THREE.TorusGeometry(0.36, 0.045, 8, 16),
      new THREE.MeshBasicMaterial({ color: '#FFFFFF' }),
    );
    stripe.rotation.x = Math.PI * 0.5;
    stripe.position.y = 0.46;
    group.add(stripe);

    const armGeo = new THREE.CapsuleGeometry(0.11, 0.3, 6, 8);
    const leftArm = new THREE.Mesh(armGeo, bodyMat);
    leftArm.position.set(-0.42, 0.68, 0);
    group.add(leftArm);
    const rightArm = new THREE.Mesh(armGeo, bodyMat);
    rightArm.position.set(0.42, 0.68, 0);
    group.add(rightArm);

    const footMat = new THREE.MeshStandardMaterial({ color: '#111111' });
    const leftFoot = new THREE.Mesh(new THREE.SphereGeometry(0.14, 10, 8), footMat);
    leftFoot.position.set(-0.18, 0.12, 0);
    group.add(leftFoot);
    const rightFoot = new THREE.Mesh(new THREE.SphereGeometry(0.14, 10, 8), footMat);
    rightFoot.position.set(0.18, 0.12, 0);
    group.add(rightFoot);

    const faceCanvas = document.createElement('canvas');
    faceCanvas.width = 128;
    faceCanvas.height = 128;
    drawFace(faceCanvas, 'happy');
    const faceMat = new THREE.MeshBasicMaterial({
      map: new THREE.CanvasTexture(faceCanvas),
      transparent: true,
    });
    const facePlane = new THREE.Mesh(new THREE.PlaneGeometry(0.54, 0.54), faceMat);
    facePlane.position.set(0, 0.74, 0.37);
    group.add(facePlane);

    const labelCanvas = document.createElement('canvas');
    labelCanvas.width = 360;
    labelCanvas.height = 110;
    const labelSprite = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: new THREE.CanvasTexture(labelCanvas),
        transparent: true,
        depthTest: false,
      }),
    );
    labelSprite.scale.set(2.9, 0.88, 1);
    labelSprite.position.set(0, 1.9, 0);
    group.add(labelSprite);

    // Green cover shelter ring around feet when safely hidden behind cover!
    const shieldRing = new THREE.Mesh(
      new THREE.RingGeometry(0.54, 0.72, 20),
      new THREE.MeshBasicMaterial({
        color: '#22C55E',
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.85,
      }),
    );
    shieldRing.rotation.x = -Math.PI * 0.5;
    shieldRing.position.y = 0.06;
    shieldRing.visible = false;
    group.add(shieldRing);

    this.scene?.add(group);
    const pv: PlayerVisual = {
      group,
      leftArm,
      rightArm,
      leftFoot,
      rightFoot,
      faceMat,
      faceCanvas,
      lastExpression: '',
      labelSprite,
      labelCanvas,
      lastLabelKey: '',
      shieldRing,
    };
    this.playerVisuals.set(p.id, pv);
    return pv;
  }

  spawnBurst(x: number, y: number, z: number, colorHex: string, count = 12, speed = 8): void {
    if (!this.scene) return;
    const mat = new THREE.MeshBasicMaterial({ color: colorHex });
    for (let i = 0; i < count; i++) {
      const mesh = new THREE.Mesh(this.particleGeo, mat);
      mesh.position.set(x, y, z);
      const a = Math.random() * Math.PI * 2;
      const spd = speed * (0.4 + Math.random() * 0.75);
      this.scene.add(mesh);
      this.particles.push({
        mesh,
        vx: Math.cos(a) * spd,
        vy: 3.5 + Math.random() * 5,
        vz: Math.sin(a) * spd,
        life: 0.62,
        maxLife: 0.62,
      });
    }
  }

  render(
    state: LampuMerahState,
    dt: number,
    phase: 'idle' | 'countdown' | 'playing' | 'finished',
    countdownSec: number,
  ): void {
    if (!this.scene || !this.camera) return;
    if (this.builtStageId !== state.stage.id) {
      this.buildWorld(state.stage, state);
    }

    // Animate Giant Watcher Head & Traffic Bulbs
    if (this.watcherHead) {
      // watcherTurn: 0 => facing away (Math.PI), 1 => staring at players (0)
      this.watcherHead.rotation.y = (1 - state.watcherTurn) * Math.PI;
    }
    const isRed = state.lightPhase === 'red';
    for (const eye of this.watcherEyes) {
      const m = eye.material as THREE.MeshStandardMaterial;
      m.emissiveIntensity = isRed ? 2.4 : state.lightPhase === 'yellow' ? 0.6 : 0;
    }
    if (this.scanCone) {
      this.scanCone.visible = isRed;
      this.scanCone.rotation.z = Math.sin(state.elapsed * 3.8) * 0.25;
    }
    if (this.trafficBulbs) {
      (this.trafficBulbs.red.material as THREE.MeshStandardMaterial).emissiveIntensity = isRed ? 2.5 : 0.1;
      (this.trafficBulbs.yellow.material as THREE.MeshStandardMaterial).emissiveIntensity =
        state.lightPhase === 'yellow' || state.lightPhase === 'fakeout' ? 2.4 : 0.1;
      (this.trafficBulbs.green.material as THREE.MeshStandardMaterial).emissiveIntensity =
        state.lightPhase === 'green' ? 2.4 : 0.1;
    }

    // Covers (blinking holo-walls)
    for (const cov of state.covers) {
      const m = this.coverMeshes.get(cov.id);
      if (!m) continue;
      m.visible = cov.solid;
    }

    // Conveyors scroll
    for (const tex of this.conveyorTextures) {
      tex.offset.y = (tex.offset.y + dt * 1.9) % 1;
    }

    // Rollers
    for (const r of state.rollers) {
      const m = this.rollerMeshes.get(r.id);
      if (!m) continue;
      m.position.set(r.x, r.radius, r.z);
      m.rotation.z = r.rotZ;
    }

    // Coins
    for (const c of state.coins) {
      const m = this.coinMeshes.get(c.id);
      if (!m) continue;
      m.visible = !c.collected;
      m.rotation.z = state.elapsed * 3.0;
    }

    // Active Red Laser Beams from Watcher eyes to caught players
    if (this.laserGroup) {
      while (this.laserGroup.children.length > 0) {
        this.laserGroup.remove(this.laserGroup.children[0]!);
      }
      const eyeOrigin = new THREE.Vector3(0, 7.6, state.stage.watcherZ + 1.5);
      for (const zap of state.activeZaps) {
        const target = new THREE.Vector3(zap.targetX, 0.85, zap.targetZ);
        const dir = new THREE.Vector3().subVectors(target, eyeOrigin);
        const len = dir.length();
        const beam = new THREE.Mesh(
          new THREE.CylinderGeometry(0.14, 0.24, len, 8),
          new THREE.MeshBasicMaterial({ color: '#FF2A4B', transparent: true, opacity: 0.92 }),
        );
        beam.position.copy(eyeOrigin).addScaledVector(dir, 0.5);
        beam.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.clone().normalize());
        this.laserGroup.add(beam);
      }
    }

    // Update Players + find pack camera Z
    let leadZ = state.stage.startZ;
    let sumZ = 0;
    let activeCount = 0;
    for (const p of state.players) {
      const pv = this.ensurePlayerVisual(p);
      pv.group.visible = p.alive;
      if (!p.alive) continue;

      if (!p.finished) {
        leadZ = Math.min(leadZ, p.z);
        sumZ += p.z;
        activeCount += 1;
      }

      pv.group.position.set(p.x, p.y, p.z);
      pv.group.rotation.y = Math.atan2(p.facingX, p.facingZ);
      pv.shieldRing.visible = p.inCover && (isRed || state.lightPhase === 'yellow');

      if (p.freezeLockTimer > 0 || (isRed && Math.hypot(p.vx, p.vz) < 0.35)) {
        // Dramatic funny frozen statue pose!
        pv.leftArm.rotation.x = -1.9;
        pv.rightArm.rotation.x = -0.9;
        pv.leftFoot.position.z = 0;
        pv.rightFoot.position.z = 0;
      } else if (p.shoveAnimTimer > 0) {
        pv.leftArm.rotation.x = -1.5;
        pv.rightArm.rotation.x = -1.5;
      } else {
        const stride = Math.sin(p.walkCycle) * 0.24;
        pv.leftFoot.position.z = stride;
        pv.rightFoot.position.z = -stride;
        pv.leftArm.rotation.x = -stride * 1.5;
        pv.rightArm.rotation.x = stride * 1.5;
      }

      if (pv.lastExpression !== p.expression) {
        drawFace(pv.faceCanvas, p.expression);
        if (pv.faceMat.map) pv.faceMat.map.needsUpdate = true;
        pv.lastExpression = p.expression;
      }

      const labelKey = `${p.name}|${p.speechText}`;
      if (pv.lastLabelKey !== labelKey) {
        drawLabelCanvas(pv.labelCanvas, p.name, p.color, p.speechText);
        if (pv.labelSprite.material.map) pv.labelSprite.material.map.needsUpdate = true;
        pv.lastLabelKey = labelKey;
      }
    }

    // Update Particles
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const pt = this.particles[i]!;
      pt.life -= dt;
      if (pt.life <= 0) {
        this.scene.remove(pt.mesh);
        this.particles.splice(i, 1);
        continue;
      }
      pt.vy -= 18 * dt;
      pt.mesh.position.x += pt.vx * dt;
      pt.mesh.position.y = Math.max(0.06, pt.mesh.position.y + pt.vy * dt);
      pt.mesh.position.z += pt.vz * dt;
      pt.mesh.scale.setScalar(Math.max(0.1, pt.life / pt.maxLife));
    }

    // Dynamic 3/4 tracking camera framing both runners in lower third & Giant Watcher ahead (-Z)
    const packZ = activeCount > 0 ? sumZ / activeCount * 0.6 + leadZ * 0.4 : state.stage.finishZ + 8;
    const shakeX = state.shakeIntensity > 0 ? (Math.random() - 0.5) * state.shakeIntensity * 0.8 : 0;
    const shakeY = state.shakeIntensity > 0 ? (Math.random() - 0.5) * state.shakeIntensity * 0.5 : 0;
    const targetCamPos = new THREE.Vector3(shakeX, 10.4 + shakeY, Math.max(state.stage.finishZ + 14, packZ + 17.5));
    this.camera.position.lerp(targetCamPos, Math.min(1, dt * 6));
    this.camera.lookAt(0, 1.9, Math.max(state.stage.watcherZ + 2, packZ - 11));

    if (this.webglRenderer) {
      this.webglRenderer.render(this.scene, this.camera);
    }

    this.renderHud(state, phase, countdownSec);
  }

  private renderHud(
    state: LampuMerahState,
    phase: 'idle' | 'countdown' | 'playing' | 'finished',
    countdownSec: number,
  ): void {
    if (!this.hudDiv) return;
    const displaySecs =
      state.finishGraceLeftSec !== null ? Math.ceil(state.finishGraceLeftSec) : Math.ceil(state.timeLeftSec);

    const lightBg =
      state.lightPhase === 'red'
        ? '#EF4444'
        : state.lightPhase === 'yellow'
          ? '#FACC15'
          : state.lightPhase === 'fakeout'
            ? '#A855F7'
            : '#22C55E';
    const lightText =
      state.lightPhase === 'red'
        ? '🔴 LAMPU MERAH! DIAM!!'
        : state.lightPhase === 'yellow'
          ? '🟡 AWAS NENGOK...'
          : state.lightPhase === 'fakeout'
            ? '😈 TIPU-TIPU!! LANJUT LARI!'
            : '🟢 LAMPU HIJAU! LARI!!';
    const lightInk = state.lightPhase === 'yellow' ? '#111111' : '#FFFFFF';

    const windBadge =
      state.windActive
        ? `<div style="position:absolute;top:76px;left:50%;transform:translateX(-50%);background:#38BDF8;border:3px solid #111;border-radius:999px;padding:4px 16px;box-shadow:4px 4px 0 #111;font-weight:900;font-size:14px;color:#111;">💨 ANGIN KENCANG ${state.windDir > 0 ? '➡️' : '⬅️'}! BERLINDUNG / PATUNG!</div>`
        : '';

    const countdownHtml =
      phase === 'countdown'
        ? `<div style="position:absolute;inset:0;display:flex;align-items:center;justify-content:center;background:rgba(15,23,42,0.4);">
             <div style="background:#FFF8E7;border:4px solid #111;border-radius:28px;padding:24px 40px;box-shadow:8px 8px 0 #111;text-align:center;">
               <div style="font-weight:900;font-size:18px;color:#E11D48;">${state.stage.emoji} ${state.stage.name}</div>
               <div style="font-size:74px;font-weight:900;line-height:1;color:#111;margin:8px 0;">${Math.max(1, countdownSec)}</div>
               <div style="font-weight:800;font-size:14px;color:#334155;">A: Sprint / Rem Patung · B: Senggol Lawan!</div>
             </div>
           </div>`
        : '';

    const redVignette =
      state.lightPhase === 'red' && phase === 'playing'
        ? `<div style="position:absolute;inset:0;border:8px solid rgba(239,68,68,0.72);box-shadow:inset 0 0 60px rgba(239,68,68,0.35);"></div>`
        : '';

    const html = `
      ${redVignette}
      <div style="position:absolute;top:14px;left:16px;right:16px;display:flex;align-items:center;justify-content:space-between;gap:12px;">
        <div style="background:#FFF8E7;border:3px solid #111;border-radius:16px;padding:6px 14px;box-shadow:4px 4px 0 #111;font-weight:900;font-size:15px;color:#111;">
          ${state.stage.emoji} ${state.stage.name}
        </div>
        <div style="background:${lightBg};color:${lightInk};border:3.5px solid #111;border-radius:999px;padding:8px 22px;box-shadow:5px 5px 0 #111;font-weight:900;font-size:18px;letter-spacing:0.02em;">
          ${lightText}
        </div>
        <div style="background:${state.finishGraceLeftSec !== null ? '#EF4444' : '#FFD23F'};color:${state.finishGraceLeftSec !== null ? '#FFF' : '#111'};border:3px solid #111;border-radius:16px;padding:6px 16px;box-shadow:4px 4px 0 #111;font-weight:900;font-size:18px;">
          ${state.finishGraceLeftSec !== null ? '🏁' : '⏱'} ${displaySecs}d
        </div>
      </div>
      ${windBadge}
      ${countdownHtml}
    `;

    if (html !== this.lastHudHtml) {
      this.hudDiv.innerHTML = html;
      this.lastHudHtml = html;
    }
  }

  dispose(): void {
    this.resizeObserver?.disconnect();
    this.resizeObserver = null;
    this.clearDynamic();
    this.webglRenderer?.dispose();
    this.webglRenderer = null;
    this.scene = null;
    this.camera = null;
    if (this.container) {
      this.container.innerHTML = '';
    }
    this.container = null;
    this.hostDiv = null;
    this.hudDiv = null;
    this.builtStageId = null;
    this.lastHudHtml = '';
  }
}
