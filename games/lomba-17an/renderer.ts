import * as THREE from 'three';
import { escapeHtml, isLowQualityMode } from '../_shared/canvas';
import type {
  Lomba17State,
  LombaExpression,
  LombaPlayer,
  RuntimePlatform,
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
  headbandTail: THREE.Mesh;
  jamuRing: THREE.Mesh;
  shadowDisc: THREE.Mesh;
  lastExpression: LombaExpression;
  materials: THREE.Material[];
}

interface PlatformVisual {
  group: THREE.Group;
  mainMesh: THREE.Mesh;
  mainMat: THREE.MeshStandardMaterial;
  scrollTex?: THREE.CanvasTexture;
}

interface SpinnerVisual {
  group: THREE.Group;
  rotor: THREE.Group;
}

interface PendulumVisual {
  group: THREE.Group;
  pivot: THREE.Group;
}

interface DoorVisual {
  group: THREE.Group;
  panelPivot: THREE.Group;
}

interface WindVisual {
  group: THREE.Group;
  blades: THREE.Group;
  streaks: THREE.Mesh[];
  dirX: number;
}

interface BurstVisual {
  group: THREE.Group;
  ring: THREE.Mesh;
  sparks: Array<{ mesh: THREE.Mesh; vx: number; vy: number; vz: number }>;
}

function simToWorldX(x: number): number {
  return x;
}
function simToWorldZ(z: number): number {
  return -z;
}

function makeFaceTexture(expression: LombaExpression): THREE.CanvasTexture {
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
    ctx.arc(42, 54, 15, 0, Math.PI * 2);
    ctx.arc(86, 54, 15, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#111111';
    ctx.beginPath();
    ctx.arc(42, 54, 5.5, 0, Math.PI * 2);
    ctx.arc(86, 54, 5.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#D90429';
    ctx.beginPath();
    ctx.ellipse(64, 92, 14, 18, 0, 0, Math.PI * 2);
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
  } else if (expression === 'dive' || expression === 'focus') {
    ctx.beginPath();
    ctx.moveTo(26, 40);
    ctx.lineTo(54, 48);
    ctx.moveTo(102, 40);
    ctx.lineTo(74, 48);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(42, 60, 8, 0, Math.PI * 2);
    ctx.arc(86, 60, 8, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.roundRect(44, 82, 40, 16, 7);
    ctx.fill();
    ctx.stroke();
  } else if (expression === 'victory') {
    ctx.beginPath();
    ctx.arc(42, 58, 12, Math.PI * 1.1, Math.PI * 1.9);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(86, 58, 12, Math.PI * 1.1, Math.PI * 1.9);
    ctx.stroke();
    ctx.fillStyle = '#E63946';
    ctx.beginPath();
    ctx.arc(64, 80, 20, 0, Math.PI);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else {
    // happy default
    ctx.beginPath();
    ctx.arc(42, 54, 9, 0, Math.PI * 2);
    ctx.arc(86, 54, 9, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.arc(39, 51, 3.2, 0, Math.PI * 2);
    ctx.arc(83, 51, 3.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(64, 78, 14, 0.15 * Math.PI, 0.85 * Math.PI);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeDeckTexture(baseHex: string, lineHex: string): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, 128, 128);
  ctx.strokeStyle = lineHex;
  ctx.lineWidth = 4;
  ctx.strokeRect(2, 2, 124, 124);
  ctx.strokeStyle = 'rgba(0,0,0,0.06)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(64, 0);
  ctx.lineTo(64, 128);
  ctx.moveTo(0, 64);
  ctx.lineTo(128, 64);
  ctx.stroke();
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeChevronTexture(bg: string, arrow: string, reverse = false): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 128, 128);
  ctx.strokeStyle = arrow;
  ctx.lineWidth = 16;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  for (const offsetY of [32, 96]) {
    ctx.beginPath();
    if (!reverse) {
      ctx.moveTo(22, offsetY + 20);
      ctx.lineTo(64, offsetY - 18);
      ctx.lineTo(106, offsetY + 20);
    } else {
      ctx.moveTo(22, offsetY - 20);
      ctx.lineTo(64, offsetY + 18);
      ctx.lineTo(106, offsetY - 20);
    }
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeCheckerTexture(c1: string, c2: string): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  const sz = 32;
  for (let y = 0; y < 4; y++) {
    for (let x = 0; x < 4; x++) {
      ctx.fillStyle = (x + y) % 2 === 0 ? c1 : c2;
      ctx.fillRect(x * sz, y * sz, sz, sz);
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeBannerTexture(title: string, subtitle: string): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  // Red top half, white bottom half (Merah Putih!)
  ctx.fillStyle = '#D90429';
  ctx.fillRect(0, 0, 512, 68);
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 68, 512, 60);
  ctx.strokeStyle = '#111111';
  ctx.lineWidth = 8;
  ctx.strokeRect(4, 4, 504, 120);

  ctx.fillStyle = '#FFFFFF';
  ctx.font = '900 38px "Fredoka", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(title, 256, 36);

  ctx.fillStyle = '#D90429';
  ctx.font = '900 26px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText(subtitle, 256, 98);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export class Lomba17Renderer {
  private container: HTMLElement | null = null;
  private canvasHost: HTMLDivElement | null = null;
  private hudLayer: HTMLDivElement | null = null;
  private labelLayer: HTMLDivElement | null = null;
  private renderer: THREE.WebGLRenderer | null = null;
  private scene: THREE.Scene | null = null;
  private camera: THREE.PerspectiveCamera | null = null;
  private worldGroup: THREE.Group | null = null;
  private resizeObserver: ResizeObserver | null = null;

  private builtStageKey = '';
  private faceTextures = new Map<LombaExpression, THREE.CanvasTexture>();
  private playerRigs = new Map<string, PlayerRig>();
  private platformVisuals = new Map<string, PlatformVisual>();
  private spinnerVisuals: Array<{ id: string; vis: SpinnerVisual }> = [];
  private pendulumVisuals: Array<{ id: string; vis: PendulumVisual }> = [];
  private doorVisuals = new Map<string, DoorVisual>();
  private windVisuals: WindVisual[] = [];
  private boulderMeshes = new Map<number, THREE.Mesh>();
  private pickupMeshes = new Map<string, THREE.Group>();
  private burstVisuals = new Map<number, BurstVisual>();
  private crownGroup: THREE.Group | null = null;
  private waterMesh: THREE.Mesh | null = null;
  private flagsToWave: THREE.Mesh[] = [];

  private camX = 0;
  private camY = 12;
  private camZ = -6;
  private camLookZ = 8;
  private shakeAmp = 0;
  private hudTick = 0;
  private projectedVec = new THREE.Vector3();

  mount(container: HTMLElement): void {
    if (!container) return;
    this.container = container;
    container.innerHTML = '';
    container.style.position = 'relative';
    container.style.overflow = 'hidden';

    const canvasHost = document.createElement('div');
    canvasHost.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;';
    container.appendChild(canvasHost);
    this.canvasHost = canvasHost;

    const labelLayer = document.createElement('div');
    labelLayer.style.cssText =
      'position:absolute;inset:0;pointer-events:none;overflow:hidden;z-index:5;';
    container.appendChild(labelLayer);
    this.labelLayer = labelLayer;

    const hudLayer = document.createElement('div');
    hudLayer.style.cssText =
      'position:absolute;inset:0;pointer-events:none;z-index:10;display:flex;flex-direction:column;justify-content:space-between;padding:14px 18px;';
    container.appendChild(hudLayer);
    this.hudLayer = hudLayer;

    // Pre-generate expression face textures
    const exprs: LombaExpression[] = ['happy', 'focus', 'panic', 'dive', 'bonk', 'victory'];
    for (const ex of exprs) {
      this.faceTextures.set(ex, makeFaceTexture(ex));
    }

    // Initialize WebGL Three.js renderer safely
    try {
      const lowQ = isLowQualityMode();
      const renderer = new THREE.WebGLRenderer({
        antialias: !lowQ,
        alpha: false,
        powerPreference: 'high-performance',
      });
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, lowQ ? 1.25 : 2));
      renderer.shadowMap.enabled = !lowQ;
      renderer.shadowMap.type = THREE.PCFShadowMap;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.08;
      canvasHost.appendChild(renderer.domElement);
      renderer.domElement.style.cssText = 'width:100%;height:100%;display:block;';
      this.renderer = renderer;

      const scene = new THREE.Scene();
      this.scene = scene;

      const w = Math.max(320, container.clientWidth || 1280);
      const h = Math.max(240, container.clientHeight || 720);
      const camera = new THREE.PerspectiveCamera(48, w / h, 0.2, 260);
      this.camera = camera;
      renderer.setSize(w, h, false);

      this.resizeObserver = new ResizeObserver(() => {
        this.handleResize();
      });
      this.resizeObserver.observe(container);
    } catch {
      this.renderer = null;
    }
  }

  private handleResize(): void {
    if (!this.container || !this.renderer || !this.camera) return;
    const w = Math.max(320, this.container.clientWidth);
    const h = Math.max(240, this.container.clientHeight);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h, false);
  }

  triggerShake(amount: number): void {
    this.shakeAmp = Math.max(this.shakeAmp, amount);
  }

  private clearStageObjects(): void {
    if (this.scene && this.worldGroup) {
      this.scene.remove(this.worldGroup);
      this.worldGroup.traverse((obj) => {
        const mesh = obj as THREE.Mesh;
        if (mesh.geometry) mesh.geometry.dispose();
        if (mesh.material) {
          if (Array.isArray(mesh.material)) {
            mesh.material.forEach((m) => m.dispose());
          } else {
            mesh.material.dispose();
          }
        }
      });
    }
    this.worldGroup = null;
    this.platformVisuals.clear();
    this.spinnerVisuals = [];
    this.pendulumVisuals = [];
    this.doorVisuals.clear();
    this.windVisuals = [];
    this.boulderMeshes.clear();
    this.pickupMeshes.clear();
    this.burstVisuals.clear();
    this.playerRigs.clear();
    this.crownGroup = null;
    this.waterMesh = null;
    this.flagsToWave = [];
  }

  private buildStageScene(state: Lomba17State): void {
    if (!this.scene) return;
    this.clearStageObjects();

    const { stage } = state;
    const pal = stage.palette;

    // Clear existing lights
    for (let i = this.scene.children.length - 1; i >= 0; i--) {
      const child = this.scene.children[i];
      if (child) this.scene.remove(child);
    }

    this.scene.background = new THREE.Color(pal.skyTop);
    this.scene.fog = new THREE.FogExp2(pal.fogColor, 0.0085);

    const hemi = new THREE.HemisphereLight(pal.ambientHex, pal.groundWater, pal.isNight ? 0.85 : 1.05);
    this.scene.add(hemi);

    const sun = new THREE.DirectionalLight(pal.sunHex, pal.isNight ? 1.15 : 1.45);
    sun.position.set(18, 34, 16);
    if (!isLowQualityMode()) {
      sun.castShadow = true;
      sun.shadow.mapSize.set(1024, 1024);
      sun.shadow.camera.near = 2;
      sun.shadow.camera.far = 140;
      sun.shadow.camera.left = -28;
      sun.shadow.camera.right = 28;
      sun.shadow.camera.top = 60;
      sun.shadow.camera.bottom = -60;
    }
    this.scene.add(sun);

    const fill = new THREE.DirectionalLight(0xffb703, pal.isNight ? 0.55 : 0.35);
    fill.position.set(-16, 12, -20);
    this.scene.add(fill);

    const world = new THREE.Group();
    this.worldGroup = world;
    this.scene.add(world);

    // 1. Water / Carnival floor far below
    const waterGeo = new THREE.PlaneGeometry(180, 260, 12, 12);
    const waterMat = new THREE.MeshStandardMaterial({
      color: pal.groundWater,
      emissive: pal.waterEmissive,
      emissiveIntensity: pal.isNight ? 0.45 : 0.22,
      roughness: 0.3,
      metalness: 0.15,
    });
    const water = new THREE.Mesh(waterGeo, waterMat);
    water.rotation.x = -Math.PI / 2;
    water.position.set(0, stage.fallLimitY + 0.4, -stage.courseLength * 0.5);
    world.add(water);
    this.waterMesh = water;

    // 2. Festive 17-an Side Umbul-Umbul Bamboo Poles & Merah-Putih Garlands
    const bambooMat = new THREE.MeshStandardMaterial({ color: 0xc29547, roughness: 0.7 });
    const redFlagMat = new THREE.MeshStandardMaterial({
      color: 0xe63946,
      side: THREE.DoubleSide,
      roughness: 0.45,
    });
    const whiteFlagMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      side: THREE.DoubleSide,
      roughness: 0.45,
    });
    const goldMat = new THREE.MeshStandardMaterial({
      color: 0xffbe0b,
      metalness: 0.45,
      roughness: 0.28,
    });

    for (let z = 0; z <= stage.courseLength + 4; z += 11) {
      for (const side of [-1, 1]) {
        const px = side * 9.8;
        const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.18, 12, 8), bambooMat);
        pole.position.set(px, 1.0, simToWorldZ(z));
        world.add(pole);

        // Umbul-umbul flag banner
        const flagGeo = new THREE.PlaneGeometry(1.1, 3.6);
        const flag = new THREE.Mesh(flagGeo, (Math.round(z) + side) % 2 === 0 ? redFlagMat : whiteFlagMat);
        flag.position.set(px - side * 0.6, 4.9, simToWorldZ(z));
        world.add(flag);
        this.flagsToWave.push(flag);

        // Carnival lantern bulb on top (bright glow at night!)
        const bulb = new THREE.Mesh(
          new THREE.SphereGeometry(0.32, 10, 10),
          new THREE.MeshStandardMaterial({
            color: side > 0 ? 0xffbe0b : 0xff4d6d,
            emissive: side > 0 ? 0xffbe0b : 0xff4d6d,
            emissiveIntensity: pal.isNight ? 1.2 : 0.35,
          }),
        );
        bulb.position.set(px, 7.1, simToWorldZ(z));
        world.add(bulb);
      }
    }

    // 3. Start Gapura Bambu 17-an ("DIRGAHAYU 17-AN") framed behind start line so track ahead is crystal clear
    this.buildGapuraArch(world, 6.2, 0, 'DIRGAHAYU 17-AN', `${stage.emoji} ${stage.name.toUpperCase()}`, 12.6, 8.2);

    // 4. Finish Arch
    const finishPlat = stage.platforms.find((p) => p.kind === 'finish');
    const finishY = finishPlat ? finishPlat.y : 1.0;
    this.buildGapuraArch(
      world,
      stage.courseLength - 3.6,
      finishY,
      stage.hasCrownPodium ? 'PUNCAK MAHKOTA' : 'GARIS FINIS 17-AN',
      stage.hasCrownPodium ? 'REBUT MAHKOTA EMAS!' : 'MERDEKA!',
      12.8,
    );

    // 5. Checkpoints
    stage.checkpoints.forEach((cp, idx) => {
      const cpGroup = new THREE.Group();
      cpGroup.position.set(0, cp.y, simToWorldZ(cp.z));
      for (const side of [-1, 1]) {
        const post = new THREE.Mesh(
          new THREE.CylinderGeometry(0.14, 0.16, 3.8, 8),
          new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.4 }),
        );
        post.position.set(side * (cp.w * 0.46), 1.9, 0);
        cpGroup.add(post);

        const flag = new THREE.Mesh(
          new THREE.BoxGeometry(1.2, 0.72, 0.08),
          idx % 2 === 0 ? redFlagMat : goldMat,
        );
        flag.position.set(side * (cp.w * 0.46) - side * 0.62, 3.3, 0);
        cpGroup.add(flag);
        this.flagsToWave.push(flag);
      }
      // Subtle floor strip
      const strip = new THREE.Mesh(
        new THREE.BoxGeometry(cp.w - 0.3, 0.06, 0.55),
        new THREE.MeshStandardMaterial({ color: 0xffbe0b, emissive: 0xffbe0b, emissiveIntensity: 0.25 }),
      );
      strip.position.set(0, 0.03, 0);
      cpGroup.add(strip);
      world.add(cpGroup);
    });

    // 6. Platforms
    const normalTex = makeDeckTexture('#FFF8E7', '#E8DAC0');
    const finishTex = makeCheckerTexture('#E63946', '#FFFFFF');

    for (const plat of state.platforms) {
      const pGroup = new THREE.Group();
      const { def } = plat;
      let mainMat: THREE.MeshStandardMaterial;
      let scrollTex: THREE.CanvasTexture | undefined;

      if (def.kind === 'mud') {
        mainMat = new THREE.MeshStandardMaterial({
          color: 0x6b4423,
          roughness: 0.25,
          metalness: 0.08,
        });
      } else if (def.kind === 'boost') {
        scrollTex = makeChevronTexture('#D90429', '#FFD60A', false);
        scrollTex.repeat.set(1, Math.max(1, Math.round(def.d / 2.2)));
        mainMat = new THREE.MeshStandardMaterial({
          map: scrollTex,
          roughness: 0.38,
        });
      } else if (def.kind === 'conveyor_fwd' || def.kind === 'conveyor_back') {
        scrollTex = makeChevronTexture('#2B2D42', '#FFD60A', def.kind === 'conveyor_back');
        scrollTex.repeat.set(1, Math.max(1, Math.round(def.d / 2.2)));
        mainMat = new THREE.MeshStandardMaterial({
          map: scrollTex,
          roughness: 0.55,
        });
      } else if (def.kind === 'glass') {
        mainMat = new THREE.MeshStandardMaterial({
          color: 0x90e0ef,
          emissive: 0x00b4d8,
          emissiveIntensity: 0.22,
          transparent: true,
          opacity: 0.72,
          roughness: 0.12,
          metalness: 0.1,
        });
      } else if (def.kind === 'crumble') {
        mainMat = new THREE.MeshStandardMaterial({
          color: 0xffbe0b,
          roughness: 0.42,
        });
      } else if (def.kind === 'trampoline') {
        mainMat = new THREE.MeshStandardMaterial({
          color: 0xffbe0b,
          emissive: 0xff9f1c,
          emissiveIntensity: 0.25,
          roughness: 0.35,
        });
      } else if (def.kind === 'moving') {
        mainMat = new THREE.MeshStandardMaterial({
          color: 0xd4a373,
          roughness: 0.65,
        });
      } else if (def.kind === 'finish') {
        const fTex = finishTex.clone();
        fTex.needsUpdate = true;
        fTex.repeat.set(3, 2);
        mainMat = new THREE.MeshStandardMaterial({
          map: fTex,
          roughness: 0.35,
        });
      } else {
        const dTex = normalTex.clone();
        dTex.needsUpdate = true;
        dTex.repeat.set(Math.max(1, Math.round(def.w / 3)), Math.max(1, Math.round(def.d / 3)));
        mainMat = new THREE.MeshStandardMaterial({
          map: dTex,
          color: pal.platformMain,
          roughness: 0.55,
        });
      }

      const mainGeo =
        def.kind === 'trampoline'
          ? new THREE.CylinderGeometry(def.w * 0.46, def.w * 0.48, def.h, 18)
          : new THREE.BoxGeometry(def.w, def.h, def.d);
      const mainMesh = new THREE.Mesh(mainGeo, mainMat);
      mainMesh.position.y = -def.h * 0.5;
      mainMesh.receiveShadow = true;
      pGroup.add(mainMesh);

      // Decorative trim for readability
      if (def.kind === 'normal' || def.kind === 'finish') {
        const trimMat = new THREE.MeshStandardMaterial({ color: pal.platformTrim, roughness: 0.4 });
        const trimH = Math.min(0.28, def.h * 0.4);
        for (const side of [-1, 1]) {
          const trim = new THREE.Mesh(new THREE.BoxGeometry(0.24, trimH, def.d), trimMat);
          trim.position.set(side * (def.w * 0.5 + 0.08), -trimH * 0.5, 0);
          pGroup.add(trim);
        }
      } else if (def.kind === 'trampoline') {
        // Rubber tire outer ring
        const rim = new THREE.Mesh(
          new THREE.TorusGeometry(def.w * 0.46, 0.22, 10, 22),
          new THREE.MeshStandardMaterial({ color: 0x1d1e22, roughness: 0.8 }),
        );
        rim.rotation.x = Math.PI / 2;
        rim.position.y = -0.15;
        pGroup.add(rim);
      } else if (def.kind === 'glass') {
        const frameMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.35 });
        const edgeX = new THREE.Mesh(new THREE.BoxGeometry(def.w + 0.08, 0.12, 0.14), frameMat);
        edgeX.position.set(0, -0.06, def.d * 0.5);
        pGroup.add(edgeX);
        const edgeX2 = edgeX.clone();
        edgeX2.position.set(0, -0.06, -def.d * 0.5);
        pGroup.add(edgeX2);
      } else if (def.kind === 'moving') {
        // Bamboo raft edge logs
        for (const side of [-1, 1]) {
          const log = new THREE.Mesh(
            new THREE.CylinderGeometry(0.22, 0.22, def.d, 8),
            bambooMat,
          );
          log.rotation.x = Math.PI / 2;
          log.position.set(side * (def.w * 0.5 - 0.1), -0.15, 0);
          pGroup.add(log);
        }
      }

      pGroup.position.set(simToWorldX(plat.x), plat.y, simToWorldZ(plat.z));
      world.add(pGroup);
      this.platformVisuals.set(def.id, { group: pGroup, mainMesh, mainMat, scrollTex });
    }

    // 7. Spinners (Red-White foam sweeper beams)
    for (const sp of stage.spinners) {
      const g = new THREE.Group();
      g.position.set(simToWorldX(sp.x), sp.y, simToWorldZ(sp.z));

      const base = new THREE.Mesh(
        new THREE.CylinderGeometry(0.55, 0.65, 1.35, 14),
        new THREE.MeshStandardMaterial({ color: 0xffbe0b, roughness: 0.35 }),
      );
      base.position.y = 0.68;
      g.add(base);

      const cap = new THREE.Mesh(
        new THREE.SphereGeometry(0.52, 12, 12),
        new THREE.MeshStandardMaterial({ color: 0xe63946, roughness: 0.35 }),
      );
      cap.position.y = 1.4;
      g.add(cap);

      const rotor = new THREE.Group();
      rotor.position.y = sp.barHeight ?? 0.65;
      const armCount = sp.arms ?? 2;
      for (let a = 0; a < armCount; a++) {
        const armAng = (a * Math.PI * 2) / armCount;
        const armGroup = new THREE.Group();
        armGroup.rotation.y = armAng;
        const beam = new THREE.Mesh(
          new THREE.CylinderGeometry(0.32, 0.32, sp.radius, 12),
          new THREE.MeshStandardMaterial({
            color: a % 2 === 0 ? 0xe63946 : 0xffffff,
            roughness: 0.35,
          }),
        );
        beam.rotation.z = Math.PI / 2;
        beam.position.x = sp.radius * 0.5;
        beam.castShadow = true;
        armGroup.add(beam);

        const tip = new THREE.Mesh(
          new THREE.SphereGeometry(0.38, 10, 10),
          new THREE.MeshStandardMaterial({ color: 0xffbe0b, roughness: 0.3 }),
        );
        tip.position.x = sp.radius;
        armGroup.add(tip);
        rotor.add(armGroup);
      }
      g.add(rotor);
      world.add(g);
      this.spinnerVisuals.push({ id: sp.id, vis: { group: g, rotor } });
    }

    // 8. Pendulum Pillows
    for (const pd of stage.pendulums) {
      const g = new THREE.Group();
      g.position.set(simToWorldX(pd.x), pd.y, simToWorldZ(pd.z));

      // Overhead gantry bar
      const crossbar = new THREE.Mesh(new THREE.BoxGeometry(11.4, 0.4, 0.4), bambooMat);
      g.add(crossbar);
      for (const side of [-1, 1]) {
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.22, 6.2, 8), bambooMat);
        leg.position.set(side * 5.4, -3.1, 0);
        g.add(leg);
      }

      const pivot = new THREE.Group();
      const rod = new THREE.Mesh(
        new THREE.CylinderGeometry(0.12, 0.12, pd.length, 8),
        new THREE.MeshStandardMaterial({ color: 0x333533, metalness: 0.4, roughness: 0.4 }),
      );
      rod.position.y = -pd.length * 0.5;
      pivot.add(rod);

      // Giant festive red-white pillow hammer!
      const head = new THREE.Mesh(
        new THREE.CylinderGeometry(pd.headRadius * 0.85, pd.headRadius * 0.85, pd.headRadius * 2.1, 14),
        new THREE.MeshStandardMaterial({ color: 0xe63946, roughness: 0.4 }),
      );
      head.rotation.x = Math.PI / 2;
      head.position.y = -pd.length;
      head.castShadow = true;
      pivot.add(head);

      const stripe = new THREE.Mesh(
        new THREE.CylinderGeometry(pd.headRadius * 0.88, pd.headRadius * 0.88, pd.headRadius * 0.7, 14),
        new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.4 }),
      );
      stripe.rotation.x = Math.PI / 2;
      stripe.position.y = -pd.length;
      pivot.add(stripe);

      g.add(pivot);
      world.add(g);
      this.pendulumVisuals.push({ id: pd.id, vis: { group: g, pivot } });
    }

    // 9. Breakable / Solid Gate Doors
    for (const door of state.doors) {
      const g = new THREE.Group();
      g.position.set(simToWorldX(door.x), door.y, simToWorldZ(door.z));

      // Frame posts
      for (const side of [-1, 1]) {
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.24, door.h + 0.3, 0.35), bambooMat);
        post.position.set(side * (door.w * 0.5), (door.h + 0.3) * 0.5, 0);
        g.add(post);
      }
      const header = new THREE.Mesh(new THREE.BoxGeometry(door.w + 0.3, 0.28, 0.38), bambooMat);
      header.position.set(0, door.h + 0.14, 0);
      g.add(header);

      const panelPivot = new THREE.Group();
      const panelMat = new THREE.MeshStandardMaterial({
        color: 0xff6b4a,
        roughness: 0.45,
      });
      const panel = new THREE.Mesh(new THREE.BoxGeometry(door.w - 0.24, door.h - 0.1, 0.28), panelMat);
      panel.position.y = door.h * 0.5;
      panel.castShadow = true;
      panelPivot.add(panel);

      // Decorative white chevron emblem on door
      const badge = new THREE.Mesh(
        new THREE.BoxGeometry(door.w * 0.55, 0.55, 0.34),
        new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.35 }),
      );
      badge.position.y = door.h * 0.52;
      panelPivot.add(badge);

      g.add(panelPivot);
      world.add(g);
      this.doorVisuals.set(door.id, { group: g, panelPivot });
    }

    // 10. Wind Fans & Wind Streaks
    for (const wz of stage.windZones) {
      const dirX = wz.forceX >= 0 ? 1 : -1;
      const g = new THREE.Group();
      const fanX = -dirX * (wz.w * 0.5 + 1.2);
      g.position.set(simToWorldX(fanX), wz.y + 0.5, simToWorldZ(wz.z));

      const housing = new THREE.Mesh(
        new THREE.TorusGeometry(2.1, 0.32, 10, 24),
        new THREE.MeshStandardMaterial({ color: 0xffbe0b, metalness: 0.3, roughness: 0.35 }),
      );
      housing.rotation.y = Math.PI / 2;
      g.add(housing);

      const blades = new THREE.Group();
      for (let b = 0; b < 4; b++) {
        const blade = new THREE.Mesh(
          new THREE.BoxGeometry(0.14, 1.85, 0.46),
          new THREE.MeshStandardMaterial({ color: 0xe63946, roughness: 0.35 }),
        );
        blade.rotation.x = (b * Math.PI) / 2;
        blade.position.y = 0;
        blades.add(blade);
      }
      g.add(blades);

      const streaks: THREE.Mesh[] = [];
      const streakMat = new THREE.MeshBasicMaterial({
        color: 0xffffff,
        transparent: true,
        opacity: 0.45,
      });
      for (let s = 0; s < 6; s++) {
        const st = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.08, 0.08), streakMat);
        st.position.set(dirX * (2 + s * 1.7), -0.8 + (s % 3) * 0.8, (s - 2.5) * 1.9);
        g.add(st);
        streaks.push(st);
      }

      world.add(g);
      this.windVisuals.push({ group: g, blades, streaks, dirX });
    }

    // 11. Pickups (Stars & Jamu bottles)
    for (const pk of state.pickups) {
      const g = new THREE.Group();
      if (pk.kind === 'star') {
        const star = new THREE.Mesh(
          new THREE.OctahedronGeometry(0.55, 0),
          new THREE.MeshStandardMaterial({
            color: 0xffd60a,
            emissive: 0xff9f1c,
            emissiveIntensity: 0.45,
            metalness: 0.35,
            roughness: 0.25,
          }),
        );
        g.add(star);
      } else {
        const bottle = new THREE.Mesh(
          new THREE.CylinderGeometry(0.26, 0.34, 0.9, 10),
          new THREE.MeshStandardMaterial({
            color: 0x06d6a0,
            emissive: 0x06d6a0,
            emissiveIntensity: 0.35,
            roughness: 0.25,
          }),
        );
        g.add(bottle);
        const cap = new THREE.Mesh(
          new THREE.CylinderGeometry(0.18, 0.18, 0.22, 8),
          new THREE.MeshStandardMaterial({ color: 0xe63946 }),
        );
        cap.position.y = 0.52;
        g.add(cap);
      }
      g.position.set(simToWorldX(pk.x), pk.y, simToWorldZ(pk.z));
      world.add(g);
      this.pickupMeshes.set(pk.id, g);
    }

    // 12. Golden Summit Crown (Mahkota Stage!)
    if (stage.hasCrownPodium && stage.crownPos) {
      const cg = new THREE.Group();
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.75, 0.18, 10, 20), goldMat);
      ring.rotation.x = Math.PI / 2;
      cg.add(ring);
      for (let i = 0; i < 6; i++) {
        const a = (i * Math.PI * 2) / 6;
        const spike = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.65, 6), goldMat);
        spike.position.set(Math.cos(a) * 0.72, 0.35, Math.sin(a) * 0.72);
        cg.add(spike);
      }
      const gem = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.32, 0),
        new THREE.MeshStandardMaterial({
          color: 0xe63946,
          emissive: 0xe63946,
          emissiveIntensity: 0.6,
        }),
      );
      gem.position.y = 0.35;
      cg.add(gem);
      cg.position.set(
        simToWorldX(stage.crownPos.x),
        stage.crownPos.y,
        simToWorldZ(stage.crownPos.z),
      );
      world.add(cg);
      this.crownGroup = cg;
    }

    // 13. Build Player 3D Rigs
    for (const p of state.players) {
      const rig = this.createPlayerRig(p);
      world.add(rig.group);
      world.add(rig.shadowDisc);
      this.playerRigs.set(p.id, rig);
    }

    // Snap camera nicely behind start plaza
    this.camX = 0;
    this.camY = 10.8;
    this.camZ = -10.5;
    this.camLookZ = 8;
  }

  private buildGapuraArch(
    world: THREE.Group,
    simZ: number,
    baseY: number,
    title: string,
    subtitle: string,
    spanW: number,
    pillarH = 6.2,
  ): void {
    const g = new THREE.Group();
    g.position.set(0, baseY, simToWorldZ(simZ));
    const pillarMat = new THREE.MeshStandardMaterial({ color: 0xe63946, roughness: 0.45 });
    const whiteMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.45 });

    for (const side of [-1, 1]) {
      const p1 = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.4, pillarH, 10), pillarMat);
      p1.position.set(side * (spanW * 0.5), pillarH * 0.5, 0);
      g.add(p1);
      const band = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.38, 1.3, 10), whiteMat);
      band.position.set(side * (spanW * 0.5), pillarH * 0.5, 0);
      g.add(band);
    }

    const bannerTex = makeBannerTexture(title, subtitle);
    const banner = new THREE.Mesh(
      new THREE.BoxGeometry(spanW + 0.6, 2.1, 0.42),
      new THREE.MeshStandardMaterial({ map: bannerTex, roughness: 0.35 }),
    );
    banner.position.set(0, pillarH + 0.35, 0);
    g.add(banner);
    world.add(g);
  }

  private createPlayerRig(p: LombaPlayer): PlayerRig {
    const group = new THREE.Group();
    const bodyPivot = new THREE.Group();
    group.add(bodyPivot);

    const bodyMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(p.color),
      roughness: 0.32,
      metalness: 0.05,
    });
    const whiteMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.4 });
    const redMat = new THREE.MeshStandardMaterial({ color: 0xd90429, roughness: 0.38 });
    const shoeMat = new THREE.MeshStandardMaterial({ color: 0x1b1b1e, roughness: 0.6 });

    // Rounded Fall-Guys bean torso + head
    const bodyMesh = new THREE.Mesh(new THREE.CapsuleGeometry(0.42, 0.52, 8, 14), bodyMat);
    bodyMesh.position.y = 0.78;
    bodyMesh.castShadow = true;
    bodyPivot.add(bodyMesh);

    // Cute white belly apron
    const belly = new THREE.Mesh(new THREE.SphereGeometry(0.33, 10, 10), whiteMat);
    belly.scale.set(0.95, 0.85, 0.55);
    belly.position.set(0, 0.64, -0.25);
    bodyPivot.add(belly);

    // Iconic 17 Agustus Merah-Putih Headband!
    const bandRed = new THREE.Mesh(new THREE.TorusGeometry(0.41, 0.065, 8, 20), redMat);
    bandRed.rotation.x = Math.PI / 2;
    bandRed.position.y = 1.13;
    bodyPivot.add(bandRed);

    const bandWhite = new THREE.Mesh(new THREE.TorusGeometry(0.415, 0.045, 8, 20), whiteMat);
    bandWhite.rotation.x = Math.PI / 2;
    bandWhite.position.y = 1.07;
    bodyPivot.add(bandWhite);

    // Headband fluttering tail on the back (+Z in local when facing -Z)
    const headbandTail = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.05, 0.42), redMat);
    headbandTail.position.set(0, 1.1, 0.52);
    bodyPivot.add(headbandTail);

    // Face decal plane (facing forward -Z, plus mirrored visible side)
    const faceMat = new THREE.MeshBasicMaterial({
      map: this.faceTextures.get('happy') ?? null,
      transparent: true,
      depthWrite: false,
    });
    const facePlane = new THREE.Mesh(new THREE.PlaneGeometry(0.56, 0.56), faceMat);
    facePlane.position.set(0, 0.94, -0.43);
    facePlane.rotation.y = Math.PI;
    bodyPivot.add(facePlane);

    // Feet
    const footGeo = new THREE.SphereGeometry(0.18, 8, 8);
    footGeo.scale(1, 0.7, 1.35);
    const leftFoot = new THREE.Mesh(footGeo, shoeMat);
    leftFoot.position.set(-0.2, 0.14, 0);
    bodyPivot.add(leftFoot);

    const rightFoot = new THREE.Mesh(footGeo, shoeMat);
    rightFoot.position.set(0.2, 0.14, 0);
    bodyPivot.add(rightFoot);

    // Arms
    const armGeo = new THREE.CapsuleGeometry(0.11, 0.24, 6, 8);
    const leftArm = new THREE.Mesh(armGeo, bodyMat);
    leftArm.position.set(-0.5, 0.78, 0);
    leftArm.rotation.z = 0.25;
    bodyPivot.add(leftArm);

    const rightArm = new THREE.Mesh(armGeo, bodyMat);
    rightArm.position.set(0.5, 0.78, 0);
    rightArm.rotation.z = -0.25;
    bodyPivot.add(rightArm);

    // Jamu speed aura ring
    const jamuMat = new THREE.MeshBasicMaterial({
      color: 0x06d6a0,
      transparent: true,
      opacity: 0.75,
      side: THREE.DoubleSide,
    });
    const jamuRing = new THREE.Mesh(new THREE.RingGeometry(0.52, 0.72, 20), jamuMat);
    jamuRing.rotation.x = -Math.PI / 2;
    jamuRing.position.y = 0.08;
    jamuRing.visible = false;
    group.add(jamuRing);

    // Ground drop shadow disc (critical for 3D jump depth perception!)
    const shadowMat = new THREE.MeshBasicMaterial({
      color: 0x000000,
      transparent: true,
      opacity: 0.34,
      depthWrite: false,
    });
    const shadowDisc = new THREE.Mesh(new THREE.CircleGeometry(0.48, 16), shadowMat);
    shadowDisc.rotation.x = -Math.PI / 2;

    return {
      group,
      bodyPivot,
      bodyMesh,
      facePlane,
      leftFoot,
      rightFoot,
      leftArm,
      rightArm,
      headbandTail,
      jamuRing,
      shadowDisc,
      lastExpression: 'happy',
      materials: [bodyMat, whiteMat, redMat, shoeMat, faceMat, jamuMat, shadowMat],
    };
  }

  private getShadowGroundY(state: Lomba17State, p: LombaPlayer): number | null {
    let bestY: number | null = null;
    for (const plat of state.platforms) {
      if (plat.broken || plat.crumbleState === 'gone') continue;
      if (
        Math.abs(p.x - plat.x) <= plat.def.w * 0.5 + 0.35 &&
        Math.abs(p.z - plat.z) <= plat.def.d * 0.5 + 0.35 &&
        plat.y <= p.y + 0.2
      ) {
        if (bestY === null || plat.y > bestY) {
          bestY = plat.y;
        }
      }
    }
    return bestY;
  }

  private syncDynamicVisuals(state: Lomba17State, dt: number): void {
    if (!this.worldGroup) return;
    const t = state.roundElapsedSec;

    // 1. Wave flags
    this.flagsToWave.forEach((f, idx) => {
      f.rotation.y = Math.sin(t * 4.5 + idx * 0.8) * 0.28;
    });

    // 2. Platforms
    for (const plat of state.platforms) {
      const vis = this.platformVisuals.get(plat.def.id);
      if (!vis) continue;
      vis.group.visible = !plat.broken && plat.crumbleState !== 'gone';
      if (!vis.group.visible) continue;

      let jitterX = 0;
      let jitterZ = 0;
      if (plat.def.kind === 'crumble') {
        if (plat.crumbleState === 'shaking') {
          jitterX = Math.sin(t * 48) * 0.12;
          jitterZ = Math.cos(t * 44) * 0.12;
          vis.mainMat.color.setHex(plat.crumbleTimer < 0.42 ? 0xe63946 : 0xff7b00);
        } else {
          vis.mainMat.color.setHex(0xffbe0b);
        }
      }

      const bounceScale = plat.bounceAnim > 0 ? 1 + Math.sin(plat.bounceAnim * Math.PI) * 0.22 : 1;
      vis.group.scale.set(bounceScale, 1 / Math.max(0.75, bounceScale), bounceScale);
      vis.group.position.set(simToWorldX(plat.x) + jitterX, plat.y, simToWorldZ(plat.z) + jitterZ);

      if (vis.scrollTex) {
        const dir = plat.def.kind === 'conveyor_back' ? -1.1 : 1.45;
        vis.scrollTex.offset.y = (vis.scrollTex.offset.y - dt * dir) % 1;
      }
    }

    // 3. Spinners
    state.stage.spinners.forEach((sp, i) => {
      const entry = this.spinnerVisuals[i];
      if (!entry) return;
      const angle = t * sp.speed + (sp.phase ?? 0);
      // Note worldZ = -simZ flips rotation sign
      entry.vis.rotor.rotation.y = -angle;
    });

    // 4. Pendulums
    state.stage.pendulums.forEach((pd, i) => {
      const entry = this.pendulumVisuals[i];
      if (!entry) return;
      const swing = Math.sin(t * pd.speed + pd.phase) * pd.maxAngle;
      entry.vis.pivot.rotation.z = swing;
    });

    // 5. Doors
    for (const door of state.doors) {
      const vis = this.doorVisuals.get(door.id);
      if (!vis) continue;
      if (door.broken) {
        vis.panelPivot.rotation.x = -door.breakAnim * (Math.PI * 0.48);
        vis.panelPivot.visible = door.breakAnim < 0.96;
      } else {
        vis.panelPivot.rotation.x = 0;
        vis.panelPivot.visible = true;
      }
    }

    // 6. Wind fans & streaks
    for (const wv of this.windVisuals) {
      wv.blades.rotation.x += dt * 11;
      wv.streaks.forEach((st, idx) => {
        const span = 12;
        const pos = ((t * 14 + idx * 2.1) % span) * wv.dirX;
        st.position.x = pos;
      });
    }

    // 7. Rolling Boulders
    const activeBoulderIds = new Set<number>();
    for (const b of state.boulders) {
      activeBoulderIds.add(b.id);
      let mesh = this.boulderMeshes.get(b.id);
      if (!mesh) {
        const geo = new THREE.SphereGeometry(b.radius, 16, 14);
        const tex = makeCheckerTexture('#E63946', '#FFD60A');
        tex.repeat.set(2, 1);
        const mat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.38 });
        mesh = new THREE.Mesh(geo, mat);
        mesh.castShadow = true;
        this.worldGroup.add(mesh);
        this.boulderMeshes.set(b.id, mesh);
      }
      mesh.position.set(simToWorldX(b.x), b.y, simToWorldZ(b.z));
      mesh.rotation.x = b.spinAngle;
    }
    for (const [id, mesh] of this.boulderMeshes) {
      if (!activeBoulderIds.has(id)) {
        this.worldGroup.remove(mesh);
        mesh.geometry.dispose();
        (mesh.material as THREE.Material).dispose();
        this.boulderMeshes.delete(id);
      }
    }

    // 8. Pickups
    for (const pk of state.pickups) {
      const mesh = this.pickupMeshes.get(pk.id);
      if (!mesh) continue;
      mesh.visible = !pk.collected;
      if (!pk.collected) {
        mesh.position.y = pk.y + Math.sin(t * 3.8 + pk.z) * 0.2;
        mesh.rotation.y = t * 2.4;
      }
    }

    // 9. Golden Crown
    if (this.crownGroup && state.stage.crownPos) {
      this.crownGroup.visible = !state.crownTakenBy;
      this.crownGroup.rotation.y = t * 2.2;
      this.crownGroup.position.y = state.stage.crownPos.y + Math.sin(t * 3.5) * 0.25;
    }

    // 10. Burst Particles
    const activeBurstIds = new Set<number>();
    for (const burst of state.recentBursts) {
      activeBurstIds.add(burst.id);
      let bv = this.burstVisuals.get(burst.id);
      if (!bv) {
        const g = new THREE.Group();
        g.position.set(simToWorldX(burst.x), burst.y, simToWorldZ(burst.z));
        const ringMat = new THREE.MeshBasicMaterial({
          color: new THREE.Color(burst.color),
          transparent: true,
          opacity: 0.9,
          side: THREE.DoubleSide,
        });
        const ring = new THREE.Mesh(new THREE.RingGeometry(0.25, 0.5, 16), ringMat);
        ring.rotation.x = -Math.PI / 2;
        g.add(ring);

        const sparks: BurstVisual['sparks'] = [];
        const count = burst.kind === 'finish' ? 10 : 6;
        for (let s = 0; s < count; s++) {
          const ang = (s / count) * Math.PI * 2;
          const spMesh = new THREE.Mesh(
            new THREE.BoxGeometry(0.22, 0.22, 0.22),
            new THREE.MeshBasicMaterial({ color: new THREE.Color(burst.color) }),
          );
          g.add(spMesh);
          sparks.push({
            mesh: spMesh,
            vx: Math.cos(ang) * 4.2,
            vy: 2.5 + (s % 3) * 1.4,
            vz: Math.sin(ang) * 4.2,
          });
        }
        this.worldGroup.add(g);
        bv = { group: g, ring, sparks };
        this.burstVisuals.set(burst.id, bv);
      }
      const p = Math.min(1, burst.age / 0.65);
      const scale = 0.6 + p * 3.1;
      bv.ring.scale.setScalar(scale);
      (bv.ring.material as THREE.MeshBasicMaterial).opacity = Math.max(0, 1 - p);
      for (const sp of bv.sparks) {
        sp.mesh.position.set(
          sp.vx * burst.age,
          sp.vy * burst.age - 6 * burst.age * burst.age,
          sp.vz * burst.age,
        );
        sp.mesh.scale.setScalar(Math.max(0.01, 1 - p));
      }
    }
    for (const [id, bv] of this.burstVisuals) {
      if (!activeBurstIds.has(id)) {
        this.worldGroup.remove(bv.group);
        bv.group.traverse((o) => {
          const m = o as THREE.Mesh;
          if (m.geometry) m.geometry.dispose();
          if (m.material) (m.material as THREE.Material).dispose();
        });
        this.burstVisuals.delete(id);
      }
    }

    // 11. Players
    for (const p of state.players) {
      const rig = this.playerRigs.get(p.id);
      if (!rig) continue;

      rig.group.position.set(simToWorldX(p.x), p.y, simToWorldZ(p.z));

      // Rotate character toward movement direction (facingZ = +1 means Three -Z -> rotY = 0)
      const targetRotY = Math.atan2(-p.facingX, p.facingZ);
      rig.group.rotation.y = targetRotY;

      // Dive horizontal pitch & squash-and-stretch
      const invSqrt = 1 / Math.sqrt(Math.max(0.55, p.squashY));
      rig.bodyPivot.scale.set(invSqrt, p.squashY, invSqrt);
      if (p.diving) {
        rig.bodyPivot.rotation.x = -1.15;
        rig.bodyPivot.position.y = 0.35;
      } else if (p.stunTimer > 0) {
        rig.bodyPivot.rotation.x = 0.45 * Math.sin(t * 28);
        rig.bodyPivot.rotation.z = 0.38 * Math.cos(t * 24);
        rig.bodyPivot.position.y = 0;
      } else if (p.finishedRound) {
        rig.bodyPivot.rotation.x = 0;
        rig.bodyPivot.rotation.z = 0;
        rig.bodyPivot.position.y = Math.abs(Math.sin(p.runCycle)) * 0.45;
      } else {
        rig.bodyPivot.rotation.x = 0;
        rig.bodyPivot.rotation.z = 0;
        rig.bodyPivot.position.y = 0;
      }

      // Feet & arm animations
      const stride = Math.sin(p.runCycle);
      rig.leftFoot.position.z = stride * 0.22;
      rig.rightFoot.position.z = -stride * 0.22;
      rig.leftArm.rotation.x = -stride * 0.6;
      rig.rightArm.rotation.x = stride * 0.6;
      if (p.shoveAnimTimer > 0) {
        rig.leftArm.rotation.x = -1.35;
        rig.rightArm.rotation.x = -1.35;
      }
      rig.headbandTail.rotation.y = Math.sin(t * 11 + p.slotIndex) * 0.35;

      // Blink slightly while invulnerable after respawn
      rig.group.visible = p.invulnTimer <= 0 || Math.floor(t * 16) % 2 === 0;

      // Jamu speed aura
      rig.jamuRing.visible = p.jamuTimer > 0;
      if (p.jamuTimer > 0) {
        rig.jamuRing.rotation.z = t * 6;
      }

      // Dynamic facial expression
      if (rig.lastExpression !== p.expression) {
        rig.lastExpression = p.expression;
        const fMat = rig.facePlane.material as THREE.MeshBasicMaterial;
        fMat.map = this.faceTextures.get(p.expression) ?? null;
        fMat.needsUpdate = true;
      }

      // Ground drop shadow disc
      const groundY = this.getShadowGroundY(state, p);
      if (groundY !== null) {
        rig.shadowDisc.visible = true;
        const heightAbove = Math.max(0, p.y - groundY);
        const sScale = Math.max(0.32, 1 - heightAbove * 0.09);
        rig.shadowDisc.position.set(simToWorldX(p.x), groundY + 0.03, simToWorldZ(p.z));
        rig.shadowDisc.scale.setScalar(sScale);
      } else {
        rig.shadowDisc.visible = false;
      }
    }

    // 12. Dynamic 3/4 Follow Camera
    const activePlayers = state.players.filter((p) => !p.finishedRound);
    const focusPool = activePlayers.length > 0 ? activePlayers : state.players;
    let avgX = 0;
    let minZ = Infinity;
    let maxZ = -Infinity;
    let maxY = 0;
    for (const p of focusPool) {
      avgX += p.x;
      if (p.z < minZ) minZ = p.z;
      if (p.z > maxZ) maxZ = p.z;
      if (p.y > maxY) maxY = p.y;
    }
    avgX /= Math.max(1, focusPool.length);

    // Bias camera toward the front pack so leader always has clear sightline ahead!
    const packSpread = Math.min(24, Math.max(0, maxZ - minZ));
    const focusSimZ = maxZ * 0.72 + minZ * 0.28;
    const targetCamX = avgX * 0.42;
    const targetCamY = 10.6 + packSpread * 0.24 + Math.max(0, maxY * 0.55);
    const targetCamSimZ = focusSimZ - (12.8 + packSpread * 0.36);
    const targetLookSimZ = focusSimZ + 7.5;

    const lerp = Math.min(1, dt * 4.5);
    this.camX += (targetCamX - this.camX) * lerp;
    this.camY += (targetCamY - this.camY) * lerp;
    this.camZ += (targetCamSimZ - this.camZ) * lerp;
    this.camLookZ += (targetLookSimZ - this.camLookZ) * lerp;

    if (this.shakeAmp > 0) {
      this.shakeAmp = Math.max(0, this.shakeAmp - dt * 1.9);
    }
    const sx = this.shakeAmp > 0 ? (Math.random() - 0.5) * this.shakeAmp : 0;
    const sy = this.shakeAmp > 0 ? (Math.random() - 0.5) * this.shakeAmp : 0;

    if (this.camera) {
      this.camera.position.set(simToWorldX(this.camX) + sx, this.camY + sy, simToWorldZ(this.camZ));
      this.camera.lookAt(simToWorldX(this.camX * 0.55), Math.max(0.8, maxY * 0.35 + 1.0), simToWorldZ(this.camLookZ));
    }
  }

  private renderFloatingLabels(state: Lomba17State): void {
    if (!this.labelLayer || !this.camera || !this.container) return;
    const w = this.container.clientWidth;
    const h = this.container.clientHeight;
    if (w <= 0 || h <= 0) return;

    const pieces: string[] = [];
    for (const p of state.players) {
      this.projectedVec.set(simToWorldX(p.x), p.y + 1.72, simToWorldZ(p.z));
      this.projectedVec.project(this.camera);
      if (this.projectedVec.z > 1) continue;
      const sx = (this.projectedVec.x * 0.5 + 0.5) * w;
      const sy = (-this.projectedVec.y * 0.5 + 0.5) * h;
      if (sx < -60 || sx > w + 60 || sy < -40 || sy > h + 40) continue;

      const bubbleHtml = p.bubbleText
        ? `<div style="background:#FFF8E7;color:#111;border:2px solid #111;border-radius:999px;padding:1px 8px;font-size:11px;font-weight:900;white-space:nowrap;box-shadow:2px 2px 0 #111;margin-bottom:2px;">${escapeHtml(p.bubbleText)}</div>`
        : '';

      pieces.push(
        `<div style="position:absolute;left:${sx.toFixed(1)}px;top:${sy.toFixed(1)}px;transform:translate(-50%,-100%);display:flex;flex-direction:column;align-items:center;">` +
          bubbleHtml +
          `<div style="background:${escapeHtml(p.color)};color:#111;border:2px solid #111;border-radius:999px;padding:1px 7px;font-size:11px;font-weight:900;white-space:nowrap;box-shadow:1.5px 1.5px 0 #111;">${escapeHtml(p.name)}</div>` +
          `</div>`,
      );
    }
    this.labelLayer.innerHTML = pieces.join('');
  }

  private renderHud(
    state: Lomba17State,
    opts: { phase: 'countdown' | 'playing' | 'finished'; countdownSec?: number },
  ): void {
    if (!this.hudLayer) return;

    const timeVal =
      state.graceTimer !== null ? Math.ceil(state.graceTimer) : Math.ceil(state.roundTimeLeft);
    const isUrgent = state.graceTimer !== null || state.roundTimeLeft <= 10;

    // Progress dots on mini track bar
    const dotsHtml = state.players
      .map((p) => {
        const pct = Math.max(0, Math.min(100, (p.z / state.stage.courseLength) * 100));
        return `<span title="${escapeHtml(p.name)}" style="position:absolute;left:${pct.toFixed(1)}%;top:50%;transform:translate(-50%,-50%);width:15px;height:15px;border-radius:999px;background:${escapeHtml(p.color)};border:2.5px solid #111;box-shadow:1px 1px 0 #111;"></span>`;
      })
      .join('');

    // Top 4 mini scoreboard
    const topPlayers = [...state.players]
      .sort((a, b) => b.score - a.score || b.z - a.z)
      .slice(0, 4);
    const boardHtml = topPlayers
      .map(
        (p, idx) =>
          `<div style="display:flex;align-items:center;gap:6px;font-size:12px;font-weight:800;color:#111;">` +
          `<span style="width:12px;height:12px;border-radius:999px;background:${escapeHtml(p.color)};border:2px solid #111;display:inline-block;"></span>` +
          `<span style="max-width:74px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${idx + 1}. ${escapeHtml(p.name)}</span>` +
          `<span style="margin-left:auto;font-weight:900;color:#D90429;">${Math.round(p.score)}</span>` +
          `</div>`,
      )
      .join('');

    const centerOverlay =
      opts.phase === 'countdown'
        ? `<div style="align-self:center;text-align:center;background:#FFF8E7;border:4px solid #111;border-radius:26px;padding:18px 34px;box-shadow:6px 6px 0 #111;">` +
          `<div style="font-size:13px;font-weight:900;letter-spacing:1px;color:#D90429;">🇮🇩 BABAK ${state.roundIndex + 1}/${state.totalRounds} · ${escapeHtml(state.stage.emoji)} ${escapeHtml(state.stage.name.toUpperCase())}</div>` +
          `<div style="font-size:64px;font-weight:900;line-height:1.05;color:#111;margin:4px 0;">${Math.max(1, Math.ceil(opts.countdownSec ?? 3))}</div>` +
          `<div style="font-size:14px;font-weight:800;color:#444;">${escapeHtml(state.stage.mechanicSummary)}</div>` +
          `</div>`
        : state.bannerText
          ? `<div style="align-self:center;background:#FFD60A;color:#111;border:3.5px solid #111;border-radius:999px;padding:8px 22px;font-size:16px;font-weight:900;box-shadow:4px 4px 0 #111;text-align:center;">${escapeHtml(state.bannerText)}</div>`
          : '';

    this.hudLayer.innerHTML =
      `<div style="display:flex;justify-content:space-between;align-items:flex-start;gap:12px;">` +
      `  <div style="display:flex;flex-direction:column;gap:8px;max-width:440px;width:45%;">` +
      `    <div style="display:inline-flex;align-items:center;gap:8px;background:#FFF8E7;border:3px solid #111;border-radius:999px;padding:5px 14px;box-shadow:3px 3px 0 #111;width:fit-content;">` +
      `      <span style="font-size:13px;font-weight:900;color:#D90429;">🇮🇩 BABAK ${state.roundIndex + 1}/${state.totalRounds}</span>` +
      `      <span style="font-size:13px;font-weight:900;color:#111;">${escapeHtml(state.stage.emoji)} ${escapeHtml(state.stage.name)}</span>` +
      `    </div>` +
      `    <div style="background:rgba(255,248,231,0.94);border:2.5px solid #111;border-radius:999px;padding:8px 14px;box-shadow:3px 3px 0 #111;display:flex;align-items:center;gap:10px;">` +
      `      <span style="font-size:11px;font-weight:900;color:#111;">START</span>` +
      `      <div style="position:relative;flex:1;height:7px;background:#E5D5B8;border:2px solid #111;border-radius:999px;">${dotsHtml}</div>` +
      `      <span style="font-size:13px;">${state.stage.hasCrownPodium ? '👑' : '🏁'}</span>` +
      `    </div>` +
      `  </div>` +
      `  <div style="display:flex;flex-direction:column;align-items:flex-end;gap:8px;">` +
      `    <div style="background:${isUrgent ? '#E63946' : '#FFF8E7'};color:${isUrgent ? '#FFFFFF' : '#111111'};border:3px solid #111;border-radius:16px;padding:6px 16px;box-shadow:4px 4px 0 #111;font-size:22px;font-weight:900;min-width:96px;text-align:center;">` +
      `      ${state.graceTimer !== null ? '🏁 ' : '⏱ '}${timeVal}d` +
      `    </div>` +
      `    <div style="background:rgba(255,248,231,0.92);border:2.5px solid #111;border-radius:14px;padding:7px 11px;box-shadow:3px 3px 0 #111;min-width:155px;display:flex;flex-direction:column;gap:3px;">${boardHtml}</div>` +
      `  </div>` +
      `</div>` +
      centerOverlay +
      `<div style="display:flex;justify-content:center;">` +
      `  <div style="background:rgba(17,17,17,0.75);color:#FFF8E7;border-radius:999px;padding:4px 14px;font-size:12px;font-weight:800;">` +
      `    A: ⬆️ Lompat / 🦅 Dive Udara &nbsp;·&nbsp; B: 💥 Dorong Lawan / 💨 Sprint` +
      `  </div>` +
      `</div>`;
  }

  render(
    state: Lomba17State,
    opts: { phase: 'countdown' | 'playing' | 'finished'; countdownSec?: number; dt: number },
  ): void {
    const stageKey = `${state.roundIndex}:${state.stage.id}:${state.players.length}`;
    if (this.scene && this.builtStageKey !== stageKey) {
      this.builtStageKey = stageKey;
      this.buildStageScene(state);
    }

    if (this.renderer && this.scene && this.camera) {
      this.syncDynamicVisuals(state, Math.max(0.001, opts.dt));
      this.renderer.render(this.scene, this.camera);
      this.renderFloatingLabels(state);
    }

    this.hudTick += opts.dt;
    if (opts.phase !== 'playing' || this.hudTick >= 0.1) {
      this.hudTick = 0;
      this.renderHud(state, opts);
    }
  }

  dispose(): void {
    this.resizeObserver?.disconnect();
    this.resizeObserver = null;
    this.clearStageObjects();
    for (const tex of this.faceTextures.values()) {
      tex.dispose();
    }
    this.faceTextures.clear();
    if (this.renderer) {
      this.renderer.dispose();
      this.renderer.domElement.remove();
      this.renderer = null;
    }
    this.scene = null;
    this.camera = null;
    if (this.container) {
      this.container.innerHTML = '';
    }
    this.container = null;
    this.canvasHost = null;
    this.hudLayer = null;
    this.labelLayer = null;
    this.builtStageKey = '';
  }
}
