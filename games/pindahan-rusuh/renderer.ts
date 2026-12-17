import * as THREE from 'three';
import type {
  PindahanExpression,
  PindahanItemState,
  PindahanPestState,
  PindahanPlayerState,
  PindahanRusuhState,
} from './simulation';
import type { PindahanStageDef, TruckZoneDef } from './levels';

interface Particle {
  mesh: THREE.Mesh;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
  rotSpeed: number;
}

interface PlayerVisual {
  group: THREE.Group;
  bodyMesh: THREE.Mesh;
  leftArm: THREE.Mesh;
  rightArm: THREE.Mesh;
  leftFoot: THREE.Mesh;
  rightFoot: THREE.Mesh;
  faceMat: THREE.MeshBasicMaterial;
  faceCanvas: HTMLCanvasElement;
  lastExpression: PindahanExpression | '';
  labelSprite: THREE.Sprite;
  labelCanvas: HTMLCanvasElement;
  lastLabelKey: string;
  shadow: THREE.Mesh;
}

interface ItemVisual {
  group: THREE.Group;
  shadow: THREE.Mesh;
  heavyRing: THREE.Mesh | null;
}

interface PestVisual {
  group: THREE.Group;
  rotorOrTail: THREE.Object3D | null;
}

function makeFloorTexture(c1: string, c2: string): THREE.CanvasTexture {
  const cv = document.createElement('canvas');
  cv.width = 256;
  cv.height = 256;
  const ctx = cv.getContext('2d');
  if (ctx) {
    ctx.fillStyle = c1;
    ctx.fillRect(0, 0, 256, 256);
    ctx.fillStyle = c2;
    ctx.fillRect(0, 0, 128, 128);
    ctx.fillRect(128, 128, 128, 128);
    ctx.strokeStyle = 'rgba(17,17,17,0.08)';
    ctx.lineWidth = 4;
    ctx.strokeRect(0, 0, 128, 128);
    ctx.strokeRect(128, 0, 128, 128);
    ctx.strokeRect(0, 128, 128, 128);
    ctx.strokeRect(128, 128, 128, 128);
  }
  const tex = new THREE.CanvasTexture(cv);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(9, 5);
  return tex;
}

function makeConveyorTexture(): THREE.CanvasTexture {
  const cv = document.createElement('canvas');
  cv.width = 128;
  cv.height = 128;
  const ctx = cv.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#1E293B';
    ctx.fillRect(0, 0, 128, 128);
    ctx.fillStyle = '#FACC15';
    ctx.beginPath();
    ctx.moveTo(64, 18);
    ctx.lineTo(106, 66);
    ctx.lineTo(84, 66);
    ctx.lineTo(84, 108);
    ctx.lineTo(44, 108);
    ctx.lineTo(44, 66);
    ctx.lineTo(22, 66);
    ctx.closePath();
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(cv);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1, 3);
  return tex;
}

function drawFace(cv: HTMLCanvasElement, expr: PindahanExpression): void {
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
    // X eyes + dizzy mouth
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
  } else if (expr === 'effort') {
    // Tight straining >< eyes + gritted teeth + sweat drop
    ctx.beginPath();
    ctx.moveTo(32, 46);
    ctx.lineTo(50, 56);
    ctx.lineTo(32, 64);
    ctx.moveTo(96, 46);
    ctx.lineTo(78, 56);
    ctx.lineTo(96, 64);
    ctx.stroke();
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(44, 78, 40, 16);
    ctx.strokeRect(44, 78, 40, 16);
    ctx.fillStyle = '#38BDF8';
    ctx.beginPath();
    ctx.arc(102, 36, 8, 0, Math.PI * 2);
    ctx.fill();
  } else if (expr === 'panic') {
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.arc(44, 52, 13, 0, Math.PI * 2);
    ctx.arc(84, 52, 13, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#111111';
    ctx.beginPath();
    ctx.arc(44, 52, 5, 0, Math.PI * 2);
    ctx.arc(84, 52, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(64, 86, 13, 15, 0, 0, Math.PI * 2);
    ctx.fill();
  } else if (expr === 'slap') {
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
    ctx.arc(64, 84, 12, Math.PI, 0);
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
    // Happy
    ctx.beginPath();
    ctx.arc(44, 54, 7, 0, Math.PI * 2);
    ctx.arc(84, 54, 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(64, 76, 15, 0.15 * Math.PI, 0.85 * Math.PI);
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
    const textW = Math.min(cv.width - 36, ctx.measureText(speech).width + 32);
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
    ctx.fillText(speech, cv.width * 0.5, 30, textW - 18);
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

function buildFurnitureMesh(item: PindahanItemState): THREE.Group {
  const g = new THREE.Group();
  const mainMat = new THREE.MeshStandardMaterial({
    color: item.colorHex,
    roughness: item.golden ? 0.25 : 0.65,
    metalness: item.golden ? 0.55 : 0.08,
  });
  const accMat = new THREE.MeshStandardMaterial({
    color: item.accentHex,
    roughness: 0.45,
    metalness: 0.12,
  });
  const darkMat = new THREE.MeshStandardMaterial({ color: '#1E293B', roughness: 0.7 });

  switch (item.kind) {
    case 'sofa': {
      const seat = new THREE.Mesh(
        new THREE.BoxGeometry(item.width, item.height * 0.46, item.depth),
        mainMat,
      );
      seat.position.y = item.height * 0.28;
      seat.castShadow = true;
      g.add(seat);
      const back = new THREE.Mesh(
        new THREE.BoxGeometry(item.width, item.height * 0.62, item.depth * 0.28),
        mainMat,
      );
      back.position.set(0, item.height * 0.66, -item.depth * 0.36);
      back.castShadow = true;
      g.add(back);
      for (const side of [-1, 1]) {
        const arm = new THREE.Mesh(
          new THREE.BoxGeometry(item.width * 0.14, item.height * 0.52, item.depth * 0.96),
          accMat,
        );
        arm.position.set(side * (item.width * 0.43), item.height * 0.42, 0);
        arm.castShadow = true;
        g.add(arm);
      }
      break;
    }
    case 'kulkas': {
      const body = new THREE.Mesh(
        new THREE.BoxGeometry(item.width, item.height, item.depth),
        mainMat,
      );
      body.position.y = item.height * 0.5;
      body.castShadow = true;
      g.add(body);
      const seam = new THREE.Mesh(
        new THREE.BoxGeometry(item.width + 0.04, 0.05, item.depth + 0.04),
        darkMat,
      );
      seam.position.y = item.height * 0.62;
      g.add(seam);
      const handle = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.46, 0.08), accMat);
      handle.position.set(item.width * 0.32, item.height * 0.42, item.depth * 0.52);
      g.add(handle);
      break;
    }
    case 'tv': {
      const screen = new THREE.Mesh(
        new THREE.BoxGeometry(item.width, item.height * 0.78, item.depth * 0.42),
        mainMat,
      );
      screen.position.y = item.height * 0.56;
      screen.castShadow = true;
      g.add(screen);
      const face = new THREE.Mesh(
        new THREE.BoxGeometry(item.width * 0.84, item.height * 0.6, 0.06),
        new THREE.MeshBasicMaterial({ color: item.accentHex }),
      );
      face.position.set(0, item.height * 0.56, item.depth * 0.22);
      g.add(face);
      const stand = new THREE.Mesh(
        new THREE.BoxGeometry(item.width * 0.55, 0.14, item.depth * 0.68),
        darkMat,
      );
      stand.position.y = 0.07;
      g.add(stand);
      break;
    }
    case 'mesin_cuci': {
      const body = new THREE.Mesh(
        new THREE.BoxGeometry(item.width, item.height, item.depth),
        mainMat,
      );
      body.position.y = item.height * 0.5;
      body.castShadow = true;
      g.add(body);
      const drum = new THREE.Mesh(
        new THREE.CylinderGeometry(item.width * 0.34, item.width * 0.34, 0.1, 16),
        accMat,
      );
      drum.rotation.x = Math.PI * 0.5;
      drum.position.set(0, item.height * 0.48, item.depth * 0.5);
      g.add(drum);
      break;
    }
    case 'piano': {
      const body = new THREE.Mesh(
        new THREE.BoxGeometry(item.width, item.height, item.depth * 0.68),
        mainMat,
      );
      body.position.set(0, item.height * 0.5, -item.depth * 0.14);
      body.castShadow = true;
      g.add(body);
      const keys = new THREE.Mesh(
        new THREE.BoxGeometry(item.width * 0.94, 0.22, item.depth * 0.52),
        accMat,
      );
      keys.position.set(0, item.height * 0.54, item.depth * 0.28);
      g.add(keys);
      break;
    }
    case 'brankas': {
      const body = new THREE.Mesh(
        new THREE.BoxGeometry(item.width, item.height, item.depth),
        mainMat,
      );
      body.position.y = item.height * 0.5;
      body.castShadow = true;
      g.add(body);
      const dial = new THREE.Mesh(
        new THREE.CylinderGeometry(0.24, 0.24, 0.14, 14),
        darkMat,
      );
      dial.rotation.x = Math.PI * 0.5;
      dial.position.set(0, item.height * 0.52, item.depth * 0.52);
      g.add(dial);
      break;
    }
    case 'kursi': {
      const seat = new THREE.Mesh(
        new THREE.BoxGeometry(item.width, 0.18, item.depth),
        mainMat,
      );
      seat.position.y = 0.46;
      seat.castShadow = true;
      g.add(seat);
      const back = new THREE.Mesh(
        new THREE.BoxGeometry(item.width, 0.56, 0.16),
        accMat,
      );
      back.position.set(0, 0.8, -item.depth * 0.42);
      back.castShadow = true;
      g.add(back);
      for (const sx of [-0.32, 0.32]) {
        for (const sz of [-0.32, 0.32]) {
          const leg = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.46, 0.1), darkMat);
          leg.position.set(sx, 0.23, sz);
          g.add(leg);
        }
      }
      break;
    }
    case 'kipas': {
      const base = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.38, 0.14, 14), darkMat);
      base.position.y = 0.07;
      g.add(base);
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.65, 10), accMat);
      pole.position.y = 0.42;
      g.add(pole);
      const head = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.38, 0.24, 16), mainMat);
      head.rotation.x = Math.PI * 0.5;
      head.position.y = 0.86;
      head.castShadow = true;
      g.add(head);
      break;
    }
    default: {
      // kardus
      const box = new THREE.Mesh(
        new THREE.BoxGeometry(item.width, item.height, item.depth),
        mainMat,
      );
      box.position.y = item.height * 0.5;
      box.castShadow = true;
      g.add(box);
      const tape = new THREE.Mesh(
        new THREE.BoxGeometry(item.width + 0.03, 0.06, 0.22),
        accMat,
      );
      tape.position.y = item.height + 0.01;
      g.add(tape);
      break;
    }
  }
  return g;
}

function buildTruckMesh(truck: TruckZoneDef): { group: THREE.Group; cargoRoot: THREE.Group } {
  const g = new THREE.Group();
  g.position.set(truck.x, 0, truck.z);

  const bodyMat = new THREE.MeshStandardMaterial({ color: truck.bodyColorHex, roughness: 0.45 });
  const darkMat = new THREE.MeshStandardMaterial({ color: '#1E293B', roughness: 0.7 });
  const bedMat = new THREE.MeshStandardMaterial({ color: '#FEF3C7', roughness: 0.7 });
  const glassMat = new THREE.MeshStandardMaterial({ color: '#BAE6FD', roughness: 0.2, metalness: 0.2 });

  // Glowing loading floor zone
  const bed = new THREE.Mesh(
    new THREE.BoxGeometry(truck.width, 0.22, truck.depth),
    bedMat,
  );
  bed.position.y = 0.26;
  bed.receiveShadow = true;
  g.add(bed);

  // Side rails of open truck bed
  const railBack = new THREE.Mesh(new THREE.BoxGeometry(truck.width, 0.95, 0.18), bodyMat);
  railBack.position.set(0, 0.75, truck.depth * 0.47);
  railBack.castShadow = true;
  g.add(railBack);

  const cabDir = truck.cabSide === 'left' ? -1 : 1;
  const railOpp = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.95, truck.depth), bodyMat);
  railOpp.position.set(-cabDir * (truck.width * 0.48), 0.75, 0);
  railOpp.castShadow = true;
  g.add(railOpp);

  // Truck Cab
  const cab = new THREE.Mesh(new THREE.BoxGeometry(1.7, 1.85, truck.depth * 0.92), bodyMat);
  cab.position.set(cabDir * (truck.width * 0.5 + 0.85), 1.05, 0);
  cab.castShadow = true;
  g.add(cab);

  const windshield = new THREE.Mesh(
    new THREE.BoxGeometry(0.14, 0.78, truck.depth * 0.74),
    glassMat,
  );
  windshield.position.set(cabDir * (truck.width * 0.5 + 1.66), 1.38, 0);
  g.add(windshield);

  // Ramp facing the house (-Z)
  const ramp = new THREE.Mesh(
    new THREE.BoxGeometry(truck.width * 0.78, 0.12, 0.85),
    new THREE.MeshStandardMaterial({ color: '#FACC15', roughness: 0.5 }),
  );
  ramp.position.set(0, 0.14, -truck.depth * 0.5 - 0.35);
  ramp.rotation.x = 0.22;
  g.add(ramp);

  // Wheels
  for (const wx of [-truck.width * 0.32, truck.width * 0.32, cabDir * (truck.width * 0.5 + 0.9)]) {
    for (const wz of [-truck.depth * 0.48, truck.depth * 0.48]) {
      const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.38, 0.28, 14), darkMat);
      wheel.rotation.x = Math.PI * 0.5;
      wheel.position.set(wx, 0.38, wz);
      g.add(wheel);
    }
  }

  const cargoRoot = new THREE.Group();
  cargoRoot.position.set(0, 0.38, 0);
  g.add(cargoRoot);

  return { group: g, cargoRoot };
}

export class PindahanRusuhRenderer {
  private container: HTMLElement | null = null;
  private hostDiv: HTMLDivElement | null = null;
  private hudDiv: HTMLDivElement | null = null;
  private webglRenderer: THREE.WebGLRenderer | null = null;
  private scene: THREE.Scene | null = null;
  private camera: THREE.PerspectiveCamera | null = null;

  private builtStageId: string | null = null;
  private builtMode: string | null = null;
  private worldRoot: THREE.Group | null = null;
  private wallMeshes = new Map<string, THREE.Mesh>();
  private buttonMeshes = new Map<string, THREE.Mesh[]>();
  private conveyorTextures: THREE.CanvasTexture[] = [];
  private windMeshes = new Map<string, THREE.Mesh>();
  private truckCargoRoots = new Map<number, { root: THREE.Group; count: number }>();

  private playerVisuals = new Map<string, PlayerVisual>();
  private itemVisuals = new Map<string, ItemVisual>();
  private pestVisuals = new Map<string, PestVisual>();
  private particles: Particle[] = [];
  private particleGeo = new THREE.BoxGeometry(0.22, 0.22, 0.22);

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
    this.camera = new THREE.PerspectiveCamera(42, 16 / 9, 0.5, 110);
    this.camera.position.set(0, 15.8, 14.8);
    this.camera.lookAt(0, 0, 0.5);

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

  private clearDynamicVisuals(): void {
    if (!this.scene) return;
    for (const pv of this.playerVisuals.values()) {
      this.scene.remove(pv.group);
      this.scene.remove(pv.shadow);
    }
    this.playerVisuals.clear();
    for (const iv of this.itemVisuals.values()) {
      this.scene.remove(iv.group);
      this.scene.remove(iv.shadow);
    }
    this.itemVisuals.clear();
    for (const ps of this.pestVisuals.values()) {
      this.scene.remove(ps.group);
    }
    this.pestVisuals.clear();
    for (const pt of this.particles) {
      this.scene.remove(pt.mesh);
    }
    this.particles = [];
  }

  private buildWorld(stage: PindahanStageDef, state: PindahanRusuhState): void {
    if (!this.scene) return;
    if (this.worldRoot) {
      this.scene.remove(this.worldRoot);
    }
    this.clearDynamicVisuals();
    this.wallMeshes.clear();
    this.buttonMeshes.clear();
    this.conveyorTextures = [];
    this.windMeshes.clear();
    this.truckCargoRoots.clear();

    this.scene.background = new THREE.Color(stage.skyTopHex);
    this.scene.fog = new THREE.Fog(stage.fogHex, 28, 65);

    const root = new THREE.Group();
    this.worldRoot = root;
    this.scene.add(root);

    // Lighting
    const hemi = new THREE.HemisphereLight('#FFFFFF', stage.grassHex, 0.95);
    root.add(hemi);
    const dir = new THREE.DirectionalLight('#FFFBEB', 1.1);
    dir.position.set(10, 22, 12);
    dir.castShadow = true;
    dir.shadow.mapSize.set(1024, 1024);
    dir.shadow.camera.left = -15;
    dir.shadow.camera.right = 15;
    dir.shadow.camera.top = 15;
    dir.shadow.camera.bottom = -15;
    root.add(dir);

    // Outer lawn ground
    const lawn = new THREE.Mesh(
      new THREE.PlaneGeometry(58, 42),
      new THREE.MeshStandardMaterial({ color: stage.grassHex, roughness: 0.92 }),
    );
    lawn.rotation.x = -Math.PI * 0.5;
    lawn.position.y = -0.05;
    lawn.receiveShadow = true;
    root.add(lawn);

    // House interior floor
    const floorTex = makeFloorTexture(stage.floorHex, stage.floorTileAltHex);
    const houseFloor = new THREE.Mesh(
      new THREE.BoxGeometry(18.2, 0.12, 10.0),
      new THREE.MeshStandardMaterial({ map: floorTex, roughness: 0.7 }),
    );
    houseFloor.position.set(0, -0.04, -2.2);
    houseFloor.receiveShadow = true;
    root.add(houseFloor);

    // Asphalt street for moving trucks
    const street = new THREE.Mesh(
      new THREE.BoxGeometry(36, 0.1, 5.2),
      new THREE.MeshStandardMaterial({ color: stage.roadHex, roughness: 0.85 }),
    );
    street.position.set(0, -0.03, 6.4);
    street.receiveShadow = true;
    root.add(street);

    // Road dashes
    const dashMat = new THREE.MeshBasicMaterial({ color: '#FDE047' });
    for (let dx = -12; dx <= 12; dx += 3) {
      const dash = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.02, 0.18), dashMat);
      dash.position.set(dx, 0.03, 8.2);
      root.add(dash);
    }

    // Walls, breakable windows, and sliding doors
    for (const w of state.walls) {
      let mat: THREE.Material;
      if (w.kind === 'window') {
        mat = new THREE.MeshStandardMaterial({
          color: '#7DD3FC',
          transparent: true,
          opacity: 0.56,
          roughness: 0.1,
          metalness: 0.25,
        });
      } else if (w.kind === 'sliding_door') {
        mat = new THREE.MeshStandardMaterial({
          color: w.colorHex ?? '#0EA5E9',
          roughness: 0.35,
          metalness: 0.2,
        });
      } else {
        mat = new THREE.MeshStandardMaterial({ color: stage.wallHex, roughness: 0.78 });
      }
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(w.width, w.height, w.depth), mat);
      mesh.position.set(w.x, w.height * 0.5, w.z);
      mesh.castShadow = w.kind !== 'window';
      mesh.receiveShadow = true;
      root.add(mesh);
      this.wallMeshes.set(w.id, mesh);
    }

    // Floor Buttons
    for (const b of stage.buttons) {
      const pad = new THREE.Mesh(
        new THREE.CylinderGeometry(b.radius, b.radius * 1.08, 0.16, 18),
        new THREE.MeshStandardMaterial({ color: b.colorHex, roughness: 0.4 }),
      );
      pad.position.set(b.x, 0.08, b.z);
      root.add(pad);
      const list = this.buttonMeshes.get(b.id) ?? [];
      list.push(pad);
      this.buttonMeshes.set(b.id, list);
    }

    // Conveyors
    for (const cv of stage.conveyors) {
      const tex = makeConveyorTexture();
      this.conveyorTextures.push(tex);
      const belt = new THREE.Mesh(
        new THREE.BoxGeometry(cv.width, 0.12, cv.depth),
        new THREE.MeshStandardMaterial({ map: tex, roughness: 0.6 }),
      );
      belt.position.set(cv.x, 0.04, cv.z);
      if (Math.abs(cv.pushX) > Math.abs(cv.pushZ)) {
        belt.rotation.y = cv.pushX > 0 ? -Math.PI * 0.5 : Math.PI * 0.5;
      } else if (cv.pushZ > 0) {
        belt.rotation.y = Math.PI;
      }
      root.add(belt);
    }

    // Wind Gates
    for (const wg of stage.windGates) {
      const overlay = new THREE.Mesh(
        new THREE.PlaneGeometry(wg.width, wg.depth),
        new THREE.MeshBasicMaterial({
          color: '#38BDF8',
          transparent: true,
          opacity: 0.24,
          side: THREE.DoubleSide,
        }),
      );
      overlay.rotation.x = -Math.PI * 0.5;
      overlay.position.set(wg.x, 0.08, wg.z);
      root.add(overlay);
      this.windMeshes.set(wg.id, overlay);
    }

    // Moving Trucks
    for (const truck of state.trucks) {
      const { group, cargoRoot } = buildTruckMesh(truck);
      root.add(group);
      this.truckCargoRoots.set(truck.team, { root: cargoRoot, count: 0 });
    }

    // Decorative trees outside house
    const trunkMat = new THREE.MeshStandardMaterial({ color: '#78350F', roughness: 0.9 });
    const leafMat = new THREE.MeshStandardMaterial({
      color: stage.id === 'angker' ? '#4C1D95' : '#16A34A',
      roughness: 0.75,
    });
    const treeCoords: ReadonlyArray<[number, number]> = [
      [-11.6, -5.5],
      [11.6, -5.5],
      [-11.8, 1.5],
      [11.8, 1.5],
    ];
    for (const [tx, tz] of treeCoords) {
      const tree = new THREE.Group();
      tree.position.set(tx, 0, tz);
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.34, 1.2, 8), trunkMat);
      trunk.position.y = 0.6;
      tree.add(trunk);
      const crown = new THREE.Mesh(new THREE.ConeGeometry(1.15, 2.2, 8), leafMat);
      crown.position.y = 2.0;
      crown.castShadow = true;
      tree.add(crown);
      root.add(tree);
    }

    this.builtStageId = stage.id;
    this.builtMode = state.mode;
  }

  private ensurePlayerVisual(p: PindahanPlayerState, mode: string): PlayerVisual {
    const existing = this.playerVisuals.get(p.id);
    if (existing) return existing;

    const group = new THREE.Group();
    const overallColor = mode === 'rival' ? (p.team === 0 ? '#F97316' : '#0284C7') : p.color;

    const bodyMat = new THREE.MeshStandardMaterial({ color: overallColor, roughness: 0.45 });
    const bodyMesh = new THREE.Mesh(new THREE.CapsuleGeometry(0.36, 0.48, 8, 14), bodyMat);
    bodyMesh.position.y = 0.62;
    bodyMesh.castShadow = true;
    group.add(bodyMesh);

    // Mover Cap!
    const capMat = new THREE.MeshStandardMaterial({ color: p.color, roughness: 0.4 });
    const capTop = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.38, 0.2, 12), capMat);
    capTop.position.y = 1.08;
    group.add(capTop);
    const capBrim = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.07, 0.34), capMat);
    capBrim.position.set(0, 1.0, 0.28);
    group.add(capBrim);

    // Arms
    const armGeo = new THREE.CapsuleGeometry(0.11, 0.3, 6, 8);
    const leftArm = new THREE.Mesh(armGeo, bodyMat);
    leftArm.position.set(-0.42, 0.68, 0);
    group.add(leftArm);
    const rightArm = new THREE.Mesh(armGeo, bodyMat);
    rightArm.position.set(0.42, 0.68, 0);
    group.add(rightArm);

    // Feet
    const footMat = new THREE.MeshStandardMaterial({ color: '#111111', roughness: 0.8 });
    const footGeo = new THREE.SphereGeometry(0.14, 10, 8);
    const leftFoot = new THREE.Mesh(footGeo, footMat);
    leftFoot.position.set(-0.18, 0.12, 0);
    group.add(leftFoot);
    const rightFoot = new THREE.Mesh(footGeo, footMat);
    rightFoot.position.set(0.18, 0.12, 0);
    group.add(rightFoot);

    // Dynamic Face Decal
    const faceCanvas = document.createElement('canvas');
    faceCanvas.width = 128;
    faceCanvas.height = 128;
    drawFace(faceCanvas, 'happy');
    const faceTex = new THREE.CanvasTexture(faceCanvas);
    const faceMat = new THREE.MeshBasicMaterial({ map: faceTex, transparent: true });
    const facePlane = new THREE.Mesh(new THREE.PlaneGeometry(0.54, 0.54), faceMat);
    facePlane.position.set(0, 0.72, 0.37);
    group.add(facePlane);

    // Label & Speech Sprite
    const labelCanvas = document.createElement('canvas');
    labelCanvas.width = 360;
    labelCanvas.height = 110;
    const labelTex = new THREE.CanvasTexture(labelCanvas);
    const labelSprite = new THREE.Sprite(
      new THREE.SpriteMaterial({ map: labelTex, transparent: true, depthTest: false }),
    );
    labelSprite.scale.set(2.8, 0.86, 1);
    labelSprite.position.set(0, 1.85, 0);
    group.add(labelSprite);

    const shadow = new THREE.Mesh(
      new THREE.CircleGeometry(0.48, 16),
      new THREE.MeshBasicMaterial({ color: '#000000', transparent: true, opacity: 0.25 }),
    );
    shadow.rotation.x = -Math.PI * 0.5;
    shadow.position.y = 0.03;

    this.scene?.add(group);
    this.scene?.add(shadow);

    const pv: PlayerVisual = {
      group,
      bodyMesh,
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
      shadow,
    };
    this.playerVisuals.set(p.id, pv);
    return pv;
  }

  private ensureItemVisual(item: PindahanItemState): ItemVisual {
    const existing = this.itemVisuals.get(item.id);
    if (existing) return existing;

    const group = buildFurnitureMesh(item);
    let heavyRing: THREE.Mesh | null = null;
    if (item.heavy) {
      heavyRing = new THREE.Mesh(
        new THREE.RingGeometry(0.82, 1.05, 22),
        new THREE.MeshBasicMaterial({
          color: item.golden ? '#FACC15' : '#FB923C',
          side: THREE.DoubleSide,
          transparent: true,
          opacity: 0.65,
        }),
      );
      heavyRing.rotation.x = -Math.PI * 0.5;
      heavyRing.position.y = 0.06;
      group.add(heavyRing);
    }

    const shadow = new THREE.Mesh(
      new THREE.CircleGeometry(Math.max(item.width, item.depth) * 0.56, 16),
      new THREE.MeshBasicMaterial({ color: '#000000', transparent: true, opacity: 0.22 }),
    );
    shadow.rotation.x = -Math.PI * 0.5;
    shadow.position.y = 0.025;

    this.scene?.add(group);
    this.scene?.add(shadow);

    const iv: ItemVisual = { group, shadow, heavyRing };
    this.itemVisuals.set(item.id, iv);
    return iv;
  }

  private ensurePestVisual(pest: PindahanPestState): PestVisual {
    const existing = this.pestVisuals.get(pest.id);
    if (existing) return existing;

    const group = new THREE.Group();
    let rotorOrTail: THREE.Object3D | null = null;

    if (pest.kind === 'kucing') {
      const furMat = new THREE.MeshStandardMaterial({ color: '#FB923C', roughness: 0.6 });
      const body = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.42, 0.78), furMat);
      body.position.y = 0.26;
      body.castShadow = true;
      group.add(body);
      const head = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.4, 0.42), furMat);
      head.position.set(0, 0.52, 0.34);
      group.add(head);
      for (const side of [-0.14, 0.14]) {
        const ear = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.22, 4), furMat);
        ear.position.set(side, 0.8, 0.34);
        group.add(ear);
      }
      const tail = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.45, 0.1), furMat);
      tail.position.set(0, 0.48, -0.42);
      tail.rotation.x = -0.45;
      group.add(tail);
      rotorOrTail = tail;
    } else if (pest.kind === 'hantu') {
      const ghostMat = new THREE.MeshStandardMaterial({
        color: '#E9D5FF',
        emissive: '#7E22CE',
        emissiveIntensity: 0.4,
        transparent: true,
        opacity: 0.84,
      });
      const body = new THREE.Mesh(new THREE.ConeGeometry(0.48, 1.05, 14), ghostMat);
      body.position.y = 0.55;
      group.add(body);
      const eyeMat = new THREE.MeshBasicMaterial({ color: '#FACC15' });
      for (const sx of [-0.15, 0.15]) {
        const eye = new THREE.Mesh(new THREE.SphereGeometry(0.08, 8, 8), eyeMat);
        eye.position.set(sx, 0.66, 0.34);
        group.add(eye);
      }
    } else {
      const body = new THREE.Mesh(
        new THREE.CylinderGeometry(0.46, 0.38, 0.28, 12),
        new THREE.MeshStandardMaterial({ color: '#EF4444', metalness: 0.35, roughness: 0.35 }),
      );
      group.add(body);
      const rotor = new THREE.Mesh(
        new THREE.BoxGeometry(1.1, 0.05, 0.12),
        new THREE.MeshBasicMaterial({ color: '#FACC15' }),
      );
      rotor.position.y = 0.22;
      group.add(rotor);
      rotorOrTail = rotor;
    }

    this.scene?.add(group);
    const pv: PestVisual = { group, rotorOrTail };
    this.pestVisuals.set(pest.id, pv);
    return pv;
  }

  spawnBurst(x: number, y: number, z: number, colorHex: string, count = 10, speed = 7): void {
    if (!this.scene) return;
    const mat = new THREE.MeshBasicMaterial({ color: colorHex });
    for (let i = 0; i < count; i++) {
      const mesh = new THREE.Mesh(this.particleGeo, mat);
      mesh.position.set(x, y, z);
      const a = Math.random() * Math.PI * 2;
      const spd = speed * (0.45 + Math.random() * 0.7);
      this.scene.add(mesh);
      this.particles.push({
        mesh,
        vx: Math.cos(a) * spd,
        vy: 3.5 + Math.random() * 5.2,
        vz: Math.sin(a) * spd,
        life: 0.65,
        maxLife: 0.65,
        rotSpeed: (Math.random() - 0.5) * 14,
      });
    }
  }

  render(
    state: PindahanRusuhState,
    dt: number,
    phase: 'idle' | 'countdown' | 'playing' | 'finished',
    countdownSec: number,
  ): void {
    if (!this.scene || !this.camera) return;

    if (this.builtStageId !== state.stage.id || this.builtMode !== state.mode) {
      this.buildWorld(state.stage, state);
    }

    // Update walls, windows & sliding doors
    for (const w of state.walls) {
      const mesh = this.wallMeshes.get(w.id);
      if (!mesh) continue;
      mesh.visible = !w.broken;
      mesh.position.set(w.x, w.height * 0.5, w.z);
    }

    // Update buttons
    for (const [bid, meshes] of this.buttonMeshes.entries()) {
      const pressed = Boolean(state.buttonPressed[bid]);
      for (const m of meshes) {
        m.position.y = pressed ? 0.02 : 0.08;
      }
    }

    // Scroll conveyor textures
    for (const tex of this.conveyorTextures) {
      tex.offset.y = (tex.offset.y + dt * 1.8) % 1;
    }

    // Pulse wind gates
    for (const wg of state.windGates) {
      const mesh = this.windMeshes.get(wg.id);
      if (!mesh) continue;
      const mat = mesh.material as THREE.MeshBasicMaterial;
      mat.opacity = wg.active ? 0.34 + Math.sin(state.elapsed * 18) * 0.12 : 0.07;
      mat.color.set(wg.active ? '#38BDF8' : '#94A3B8');
    }

    // Update stacked cargo boxes inside truck bed
    for (const truck of state.trucks) {
      const slot = this.truckCargoRoots.get(truck.team);
      if (!slot) continue;
      const delivered = state.teamDelivered[truck.team];
      while (slot.count < delivered) {
        const idx = slot.count;
        const box = new THREE.Mesh(
          new THREE.BoxGeometry(0.75, 0.65, 0.72),
          new THREE.MeshStandardMaterial({
            color: idx % 3 === 0 ? '#F97316' : idx % 3 === 1 ? '#FACC15' : '#38BDF8',
            roughness: 0.6,
          }),
        );
        const col = idx % 4;
        const row = Math.floor(idx / 4) % 2;
        const stack = Math.floor(idx / 8);
        box.position.set(-1.35 + col * 0.9, 0.35 + stack * 0.68, -0.42 + row * 0.85);
        box.castShadow = true;
        slot.root.add(box);
        slot.count += 1;
      }
    }

    // Update Players
    let avgX = 0;
    let avgZ = 0;
    for (const p of state.players) {
      avgX += p.x;
      avgZ += p.z;
      const pv = this.ensurePlayerVisual(p, state.mode);
      pv.group.position.set(p.x, p.y, p.z);
      pv.group.rotation.y = Math.atan2(p.facingX, p.facingZ);
      pv.shadow.position.set(p.x, 0.03, p.z);
      const sScale = Math.max(0.45, 1 - p.y * 0.16);
      pv.shadow.scale.setScalar(sScale);

      // Walk & carry arm animation
      const stride = Math.sin(p.walkCycle) * 0.22;
      pv.leftFoot.position.z = stride;
      pv.rightFoot.position.z = -stride;

      if (p.holdingItemId) {
        pv.leftArm.rotation.x = -1.25;
        pv.rightArm.rotation.x = -1.25;
      } else if (p.slapAnimTimer > 0) {
        pv.rightArm.rotation.x = -1.6;
        pv.rightArm.rotation.z = -0.6;
        pv.leftArm.rotation.x = 0.2;
      } else {
        pv.leftArm.rotation.x = -stride * 1.4;
        pv.rightArm.rotation.x = stride * 1.4;
        pv.rightArm.rotation.z = 0;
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

    // Update Furniture Items
    for (const item of state.items) {
      const iv = this.ensureItemVisual(item);
      if (item.delivered) {
        iv.group.visible = false;
        iv.shadow.visible = false;
        continue;
      }
      iv.group.visible = true;
      iv.shadow.visible = true;
      iv.group.position.set(item.x, item.y, item.z);
      iv.group.rotation.y = item.rotY;
      iv.shadow.position.set(item.x, 0.025, item.z);
      if (iv.heavyRing) {
        iv.heavyRing.visible = item.carrierIds.length < 2;
        const pulse = 1 + Math.sin(state.elapsed * 6.5) * 0.09;
        iv.heavyRing.scale.setScalar(pulse);
      }
    }

    // Update Pests
    for (const pest of state.pests) {
      const pv = this.ensurePestVisual(pest);
      pv.group.visible = pest.banishTimer <= 0;
      pv.group.position.set(pest.x, pest.y, pest.z);
      pv.group.rotation.y = Math.atan2(pest.facingX, pest.facingZ);
      if (pv.rotorOrTail) {
        if (pest.kind === 'drone') {
          pv.rotorOrTail.rotation.y += dt * 22;
        } else {
          pv.rotorOrTail.rotation.z = Math.sin(state.elapsed * 9) * 0.35;
        }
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
      pt.vy -= 20 * dt;
      pt.mesh.position.x += pt.vx * dt;
      pt.mesh.position.y = Math.max(0.05, pt.mesh.position.y + pt.vy * dt);
      pt.mesh.position.z += pt.vz * dt;
      pt.mesh.rotation.x += pt.rotSpeed * dt;
      pt.mesh.rotation.y += pt.rotSpeed * dt;
      pt.mesh.scale.setScalar(Math.max(0.1, pt.life / pt.maxLife));
    }

    // Dynamic 3/4 Camera with subtle pack tracking + screen shake
    const count = Math.max(1, state.players.length);
    const focusX = (avgX / count) * 0.22;
    const focusZ = Math.max(-1.2, Math.min(2.6, (avgZ / count) * 0.25 + 0.4));
    const shakeX = state.shakeIntensity > 0 ? (Math.random() - 0.5) * state.shakeIntensity * 0.7 : 0;
    const shakeY = state.shakeIntensity > 0 ? (Math.random() - 0.5) * state.shakeIntensity * 0.5 : 0;
    this.camera.position.lerp(new THREE.Vector3(focusX + shakeX, 15.6 + shakeY, 14.6 + focusZ * 0.28), Math.min(1, dt * 5));
    this.camera.lookAt(focusX * 0.6, 0.2, focusZ);

    if (this.webglRenderer) {
      this.webglRenderer.render(this.scene, this.camera);
    }

    this.renderHud(state, phase, countdownSec);
  }

  private renderHud(
    state: PindahanRusuhState,
    phase: 'idle' | 'countdown' | 'playing' | 'finished',
    countdownSec: number,
  ): void {
    if (!this.hudDiv) return;
    const secs = Math.ceil(state.timeLeftSec);
    const urgent = secs <= 15 && phase === 'playing';

    const centerHud =
      state.mode === 'rival'
        ? `<div style="display:flex;align-items:center;gap:10px;background:#FFF8E7;border:3px solid #111;border-radius:18px;padding:6px 14px;box-shadow:4px 4px 0 #111;">
             <span style="font-weight:900;color:#EA580C;font-size:16px;">🚛 ORANYE: ${state.teamDelivered[0]} (${state.teamScores[0]})</span>
             <span style="font-weight:900;color:#111;font-size:14px;">VS</span>
             <span style="font-weight:900;color:#0284C7;font-size:16px;">🚛 BIRU: ${state.teamDelivered[1]} (${state.teamScores[1]})</span>
           </div>`
        : `<div style="display:flex;align-items:center;gap:10px;background:#FFF8E7;border:3px solid #111;border-radius:18px;padding:6px 16px;box-shadow:4px 4px 0 #111;">
             <span style="font-weight:900;color:#111;font-size:16px;">📦 MASUK TRUK: <span style="color:#EA580C;">${state.totalDelivered}/${state.stage.targetDeliveriesCoop}</span></span>
             <span style="font-weight:900;color:#0F766E;font-size:14px;">SKOR ${state.teamScores[0]}</span>
           </div>`;

    const bannerHtml =
      state.bannerTimer > 0 && state.bannerText
        ? `<div style="position:absolute;top:74px;left:50%;transform:translateX(-50%);background:#FFD23F;border:3px solid #111;border-radius:999px;padding:6px 20px;box-shadow:4px 4px 0 #111;font-weight:900;font-size:15px;color:#111;white-space:nowrap;">${state.bannerText}</div>`
        : '';

    const countdownHtml =
      phase === 'countdown'
        ? `<div style="position:absolute;inset:0;display:flex;align-items:center;justify-content:center;background:rgba(15,23,42,0.38);">
             <div style="background:#FFF8E7;border:4px solid #111;border-radius:28px;padding:24px 40px;box-shadow:8px 8px 0 #111;text-align:center;">
               <div style="font-weight:900;font-size:18px;color:#EA580C;">${state.stage.emoji} ${state.stage.name}</div>
               <div style="font-size:74px;font-weight:900;line-height:1;color:#111;margin:8px 0;">${Math.max(1, countdownSec)}</div>
               <div style="font-weight:800;font-size:14px;color:#334155;">A: Angkat/Lempar · B: Lompat/Tampar!</div>
             </div>
           </div>`
        : '';

    const html = `
      <div style="position:absolute;top:14px;left:16px;right:16px;display:flex;align-items:center;justify-content:space-between;gap:12px;">
        <div style="background:#FFF8E7;border:3px solid #111;border-radius:16px;padding:6px 14px;box-shadow:4px 4px 0 #111;font-weight:900;font-size:15px;color:#111;">
          ${state.stage.emoji} ${state.stage.name}
        </div>
        ${centerHud}
        <div style="background:${urgent ? '#EF4444' : '#FFD23F'};color:${urgent ? '#FFF' : '#111'};border:3px solid #111;border-radius:16px;padding:6px 16px;box-shadow:4px 4px 0 #111;font-weight:900;font-size:18px;">
          ⏱ ${secs}d
        </div>
      </div>
      ${bannerHtml}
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
    this.clearDynamicVisuals();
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
    this.builtMode = null;
    this.lastHudHtml = '';
  }
}
