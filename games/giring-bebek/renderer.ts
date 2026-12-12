import * as THREE from 'three';
import { escapeHtml } from '../_shared/canvas';
import {
  GIRING_FARMS,
  type GiringFarmId,
  type GiringFarmTheme,
} from './config';
import {
  computeCoopStars,
  getPenGateInfo,
  type DuckEntity,
  type DuckVariant,
  type GiringState,
  type HerderMood,
  type PenEntity,
  type PickupKind,
} from './simulation';

const WORLD_SCALE = 0.04; // 1200x700 -> 48x28 Three.js units
const HALF_W = 600;
const HALF_H = 350;

function wx(x: number): number {
  return (x - HALF_W) * WORLD_SCALE;
}

function wz(y: number): number {
  return (y - HALF_H) * WORLD_SCALE;
}

function formatClock(sec: number): string {
  const s = Math.max(0, Math.ceil(sec));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${m}:${String(r).padStart(2, '0')}`;
}

interface DuckRig {
  root: THREE.Group;
  bodyGroup: THREE.Group;
  leftWing: THREE.Group;
  rightWing: THREE.Group;
  crown: THREE.Mesh | null;
  variant: DuckVariant;
}

interface PlayerRig {
  root: THREE.Group;
  herderGroup: THREE.Group;
  catGroup: THREE.Group;
  bodyPivot: THREE.Group;
  leftArm: THREE.Mesh;
  rightArm: THREE.Mesh;
  leftFoot: THREE.Mesh;
  rightFoot: THREE.Mesh;
  catTail: THREE.Group;
  faceCanvas: HTMLCanvasElement;
  faceTex: THREE.CanvasTexture;
  lastMood: HerderMood | null;
  floorRing: THREE.Mesh;
  boostRing: THREE.Mesh;
  kwekAura: THREE.Mesh;
  walkPhase: number;
  dustTimer: number;
}

interface PenRig {
  id: string;
  root: THREE.Group;
  gatePivot: THREE.Group;
  signCanvas: HTMLCanvasElement;
  signTex: THREE.CanvasTexture;
  lastCount: number;
  lastLabel: string;
  gateBaseAngle: number;
  openSign: number;
}

interface PickupRig {
  id: number;
  kind: PickupKind;
  root: THREE.Group;
  itemGroup: THREE.Group;
}

interface JagungRig {
  root: THREE.Group;
  ring: THREE.Mesh;
}

interface FenceRig {
  id: number;
  root: THREE.Group;
}

interface PulseRing3D {
  mesh: THREE.Mesh;
  maxRadius: number;
  age: number;
  life: number;
}

interface Particle3D {
  mesh: THREE.Mesh;
  vx: number;
  vy: number;
  vz: number;
  age: number;
  life: number;
  gravity: number;
  startScale: number;
  spin: number;
}

interface FloatingBubble {
  x: number;
  y: number;
  zHeight: number;
  text: string;
  bg: string;
  age: number;
  life: number;
}

interface FireflyItem {
  mesh: THREE.Mesh;
  baseX: number;
  baseY: number;
  baseZ: number;
  phase: number;
  speed: number;
  radius: number;
}

interface RainDropItem {
  mesh: THREE.Mesh;
  speed: number;
}

function createFarmGrassTexture(theme: GiringFarmTheme): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d');
  if (ctx) {
    ctx.fillStyle = theme.grassPrimary;
    ctx.fillRect(0, 0, 512, 512);

    // Mowed pastoral stripes
    ctx.fillStyle = theme.grassSecondary;
    for (let x = 0; x < 512; x += 64) {
      ctx.fillRect(x, 0, 32, 512);
    }

    // Subtle light tufts & texture speckles
    for (let i = 0; i < 420; i += 1) {
      const gx = (i * 97 + 23) % 512;
      const gy = (i * 53 + 11) % 512;
      ctx.fillStyle = i % 3 === 0 ? theme.grassStripe : 'rgba(255,255,255,0.06)';
      ctx.fillRect(gx, gy, 3 + (i % 4), 2 + (i % 3));
    }

    // Soft earthen perimeter path inside the fence
    ctx.strokeStyle = 'rgba(130, 88, 46, 0.34)';
    ctx.lineWidth = 22;
    ctx.strokeRect(12, 12, 488, 488);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createPondTexture(theme: GiringFarmTheme): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  if (ctx) {
    const mainHex = `#${theme.pondWaterColor.toString(16).padStart(6, '0')}`;
    const deepHex = `#${theme.pondDeepColor.toString(16).padStart(6, '0')}`;
    const grad = ctx.createRadialGradient(128, 128, 18, 128, 128, 126);
    grad.addColorStop(0, deepHex);
    grad.addColorStop(0.7, mainHex);
    grad.addColorStop(1, '#E0F7FF');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 256, 256);

    ctx.strokeStyle = 'rgba(255, 255, 255, 0.35)';
    ctx.lineWidth = 4;
    for (let r = 34; r <= 104; r += 26) {
      ctx.beginPath();
      ctx.arc(128, 128, r, 0.2, Math.PI * 1.45);
      ctx.stroke();
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function drawHerderFace(canvas: HTMLCanvasElement, mood: HerderMood): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  ctx.clearRect(0, 0, 128, 128);

  // Rosy cheeks
  ctx.fillStyle = 'rgba(255, 118, 117, 0.48)';
  ctx.beginPath();
  ctx.ellipse(26, 78, 12, 7.5, 0, 0, Math.PI * 2);
  ctx.ellipse(102, 78, 12, 7.5, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = '#1A1A1A';
  ctx.fillStyle = '#1A1A1A';
  ctx.lineWidth = 6;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  if (mood === 'shocked') {
    // Wide startled eyes + O mouth (e.g. Serigala appears!)
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.arc(42, 54, 14, 0, Math.PI * 2);
    ctx.arc(86, 54, 14, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#1A1A1A';
    ctx.beginPath();
    ctx.arc(42, 54, 5, 0, Math.PI * 2);
    ctx.arc(86, 54, 5, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#FF5964';
    ctx.beginPath();
    ctx.ellipse(64, 92, 13, 17, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  } else if (mood === 'annoyed') {
    // Furrowed angry brows + flat grumble mouth (Kucing Oyen bikin buyar!)
    ctx.beginPath();
    ctx.moveTo(26, 40);
    ctx.lineTo(54, 50);
    ctx.moveTo(102, 40);
    ctx.lineTo(74, 50);
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(42, 60, 7, 0, Math.PI * 2);
    ctx.arc(86, 60, 7, 0, Math.PI * 2);
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(46, 92);
    ctx.quadraticCurveTo(64, 82, 82, 92);
    ctx.stroke();
  } else if (mood === 'grin') {
    // Sparkling closed-arc happy eyes + huge golden grin!
    ctx.beginPath();
    ctx.arc(42, 56, 11, Math.PI * 1.1, Math.PI * 1.9);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(86, 56, 11, Math.PI * 1.1, Math.PI * 1.9);
    ctx.stroke();

    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.arc(64, 76, 20, 0.08 * Math.PI, 0.92 * Math.PI);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (mood === 'excited') {
    // Energetic shining eyes + open shouting smile (KWEK! / SINI BEBEK!)
    ctx.beginPath();
    ctx.arc(42, 54, 8.5, 0, Math.PI * 2);
    ctx.arc(86, 54, 8.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.arc(45, 50, 3, 0, Math.PI * 2);
    ctx.arc(89, 50, 3, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#FF6B6B';
    ctx.beginPath();
    ctx.arc(64, 78, 17, 0.05 * Math.PI, 0.95 * Math.PI);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else {
    // Default cheerful farm smile
    ctx.beginPath();
    ctx.arc(42, 56, 7.5, 0, Math.PI * 2);
    ctx.arc(86, 56, 7.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.arc(45, 53, 2.6, 0, Math.PI * 2);
    ctx.arc(89, 53, 2.6, 0, Math.PI * 2);
    ctx.fill();

    ctx.beginPath();
    ctx.arc(64, 76, 15, 0.16 * Math.PI, 0.84 * Math.PI);
    ctx.stroke();
  }
}

function drawPenSignboard(
  canvas: HTMLCanvasElement,
  label: string,
  countText: string,
  color: string,
): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  ctx.clearRect(0, 0, 256, 128);

  // Wooden signboard frame
  ctx.fillStyle = '#FFF9EC';
  ctx.strokeStyle = '#1A1A1A';
  ctx.lineWidth = 10;
  ctx.beginPath();
  ctx.roundRect(8, 8, 240, 112, 22);
  ctx.fill();
  ctx.stroke();

  // Owner color header band
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.roundRect(14, 14, 228, 44, 14);
  ctx.fill();

  ctx.fillStyle = '#1A1A1A';
  ctx.font = '900 24px Nunito, system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label.slice(0, 11), 128, 37);

  // Big score readout
  ctx.fillStyle = '#1A1A1A';
  ctx.font = '900 40px Nunito, system-ui, sans-serif';
  ctx.fillText(countText, 128, 88);
}

function createDuckRig(variant: DuckVariant): DuckRig {
  const root = new THREE.Group();
  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  const isGolden = variant === 'golden';
  const isCheeky = variant === 'cheeky';
  const scale = isCheeky ? 0.84 : isGolden ? 1.12 : 1.0;
  bodyGroup.scale.setScalar(scale);

  const mainColor = isGolden
    ? 0xffd23f
    : variant === 'yellow'
      ? 0xfee440
      : isCheeky
        ? 0xfff3d6
        : 0xffffff;

  const featherMat = new THREE.MeshStandardMaterial({
    color: mainColor,
    roughness: isGolden ? 0.24 : 0.55,
    metalness: isGolden ? 0.52 : 0.04,
    emissive: isGolden ? 0x6b4b00 : 0x000000,
    emissiveIntensity: isGolden ? 0.45 : 0,
  });
  const beakMat = new THREE.MeshStandardMaterial({
    color: 0xff6b2b,
    roughness: 0.4,
  });
  const eyeMat = new THREE.MeshStandardMaterial({
    color: 0x111111,
    roughness: 0.15,
  });
  const shineMat = new THREE.MeshBasicMaterial({ color: 0xffffff });

  // Plump oval body
  const body = new THREE.Mesh(new THREE.SphereGeometry(0.44, 12, 10), featherMat);
  body.scale.set(1.0, 0.86, 1.24);
  body.position.set(0, 0.44, 0);
  body.castShadow = true;
  bodyGroup.add(body);

  // Perky tail feather
  const tail = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.34, 7), featherMat);
  tail.position.set(0, 0.58, -0.48);
  tail.rotation.x = -0.82;
  bodyGroup.add(tail);

  // Cute round head
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.32, 12, 10), featherMat);
  head.position.set(0, 0.84, 0.3);
  head.castShadow = true;
  bodyGroup.add(head);

  // Orange bill / beak
  const beak = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.11, 0.28), beakMat);
  beak.position.set(0, 0.78, 0.62);
  bodyGroup.add(beak);

  // Glossy eyes + tiny white catchlight
  for (const s of [-1, 1]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.058, 8, 8), eyeMat);
    eye.position.set(s * 0.17, 0.9, 0.54);
    bodyGroup.add(eye);

    const shine = new THREE.Mesh(new THREE.SphereGeometry(0.022, 6, 6), shineMat);
    shine.position.set(s * 0.19, 0.92, 0.585);
    bodyGroup.add(shine);
  }

  // Webbed orange feet
  const footGeo = new THREE.BoxGeometry(0.16, 0.06, 0.22);
  for (const s of [-1, 1]) {
    const foot = new THREE.Mesh(footGeo, beakMat);
    foot.position.set(s * 0.18, 0.04, 0.04);
    bodyGroup.add(foot);
  }

  // Pivoting Left & Right Wings (for rapid panic flapping!)
  const wingGeo = new THREE.SphereGeometry(0.24, 8, 8);
  wingGeo.scale(0.38, 0.75, 1.3);

  const leftWing = new THREE.Group();
  leftWing.position.set(-0.38, 0.5, -0.02);
  const lwMesh = new THREE.Mesh(wingGeo, featherMat);
  lwMesh.position.set(-0.08, -0.04, 0);
  leftWing.add(lwMesh);
  bodyGroup.add(leftWing);

  const rightWing = new THREE.Group();
  rightWing.position.set(0.38, 0.5, -0.02);
  const rwMesh = new THREE.Mesh(wingGeo, featherMat);
  rwMesh.position.set(0.08, -0.04, 0);
  rightWing.add(rwMesh);
  bodyGroup.add(rightWing);

  // Cheeky tuft or Golden mini crown!
  let crown: THREE.Mesh | null = null;
  if (isGolden) {
    crown = new THREE.Mesh(
      new THREE.CylinderGeometry(0.18, 0.14, 0.16, 6),
      new THREE.MeshStandardMaterial({
        color: 0xffe066,
        emissive: 0x996600,
        metalness: 0.65,
        roughness: 0.2,
      }),
    );
    crown.position.set(0, 1.24, 0.3);
    bodyGroup.add(crown);
  } else if (isCheeky) {
    const tuft = new THREE.Mesh(
      new THREE.ConeGeometry(0.1, 0.24, 6),
      new THREE.MeshStandardMaterial({ color: 0xff6b4a, roughness: 0.5 }),
    );
    tuft.position.set(0, 1.18, 0.28);
    tuft.rotation.x = -0.25;
    bodyGroup.add(tuft);
  }

  return { root, bodyGroup, leftWing, rightWing, crown, variant };
}

function createCatVisualModel(): { group: THREE.Group; tailPivot: THREE.Group } {
  const group = new THREE.Group();
  const furMat = new THREE.MeshStandardMaterial({ color: 0xff922b, roughness: 0.52 });
  const stripeMat = new THREE.MeshStandardMaterial({ color: 0xc9550c, roughness: 0.6 });
  const creamMat = new THREE.MeshStandardMaterial({ color: 0xfff3d6, roughness: 0.6 });
  const eyeMat = new THREE.MeshStandardMaterial({
    color: 0xffe066,
    emissive: 0xaa6600,
    emissiveIntensity: 0.55,
  });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x1a1a1a, roughness: 0.3 });

  // Sleek orange tabby body
  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.42, 0.72, 8, 12), furMat);
  torso.rotation.x = Math.PI / 2;
  torso.position.set(0, 0.54, 0);
  torso.castShadow = true;
  group.add(torso);

  // Tabby back stripes
  for (const sz of [-0.24, 0.02, 0.26]) {
    const stripe = new THREE.Mesh(new THREE.TorusGeometry(0.41, 0.045, 6, 14, Math.PI), stripeMat);
    stripe.position.set(0, 0.56, sz);
    group.add(stripe);
  }

  // Head
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.4, 12, 10), furMat);
  head.position.set(0, 0.86, 0.58);
  head.castShadow = true;
  group.add(head);

  // Cute cream muzzle + pink nose
  const muzzle = new THREE.Mesh(new THREE.SphereGeometry(0.19, 8, 8), creamMat);
  muzzle.scale.set(1.2, 0.8, 0.9);
  muzzle.position.set(0, 0.78, 0.9);
  group.add(muzzle);

  const nose = new THREE.Mesh(
    new THREE.SphereGeometry(0.06, 6, 6),
    new THREE.MeshStandardMaterial({ color: 0xff758f }),
  );
  nose.position.set(0, 0.82, 1.05);
  group.add(nose);

  // Pointy ears
  const earGeo = new THREE.ConeGeometry(0.16, 0.34, 4);
  for (const s of [-1, 1]) {
    const ear = new THREE.Mesh(earGeo, furMat);
    ear.position.set(s * 0.24, 1.24, 0.54);
    ear.rotation.z = -s * 0.22;
    group.add(ear);

    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.075, 8, 8), eyeMat);
    eye.position.set(s * 0.16, 0.92, 0.92);
    group.add(eye);

    const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.036, 6, 6), darkMat);
    pupil.position.set(s * 0.16, 0.92, 0.985);
    group.add(pupil);
  }

  // 4 paws
  const pawGeo = new THREE.CylinderGeometry(0.11, 0.12, 0.42, 8);
  for (const [px, pz] of [
    [-0.24, 0.36],
    [0.24, 0.36],
    [-0.24, -0.36],
    [0.24, -0.36],
  ]) {
    const paw = new THREE.Mesh(pawGeo, creamMat);
    paw.position.set(px!, 0.21, pz!);
    group.add(paw);
  }

  // Animated swishing tail
  const tailPivot = new THREE.Group();
  tailPivot.position.set(0, 0.64, -0.58);
  const tailBase = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.1, 0.72, 8), furMat);
  tailBase.position.set(0, 0.3, -0.2);
  tailBase.rotation.x = -0.68;
  const tailTip = new THREE.Mesh(new THREE.SphereGeometry(0.095, 8, 8), creamMat);
  tailTip.position.set(0, 0.62, -0.42);
  tailPivot.add(tailBase, tailTip);
  group.add(tailPivot);

  return { group, tailPivot };
}

function createWolfVisualModel(): {
  group: THREE.Group;
  tailPivot: THREE.Group;
  dangerRing: THREE.Mesh;
  rescueRing: THREE.Mesh;
  eyeLight: THREE.PointLight;
} {
  const group = new THREE.Group();
  const furMat = new THREE.MeshStandardMaterial({ color: 0x3b4859, roughness: 0.65 });
  const darkFurMat = new THREE.MeshStandardMaterial({ color: 0x222b38, roughness: 0.72 });
  const bellyMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.7 });
  const redEyeMat = new THREE.MeshStandardMaterial({
    color: 0xff2222,
    emissive: 0xff1111,
    emissiveIntensity: 2.2,
  });

  // Powerful wolf body
  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.5, 0.95, 8, 12), furMat);
  torso.rotation.x = Math.PI / 2;
  torso.position.set(0, 0.68, 0);
  torso.castShadow = true;
  group.add(torso);

  const ruff = new THREE.Mesh(new THREE.DodecahedronGeometry(0.56, 0), darkFurMat);
  ruff.position.set(0, 0.82, 0.44);
  ruff.castShadow = true;
  group.add(ruff);

  // Head & long snout
  const head = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.62, 0.7), furMat);
  head.position.set(0, 1.0, 0.78);
  head.castShadow = true;
  group.add(head);

  const snout = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.28, 0.56), bellyMat);
  snout.position.set(0, 0.88, 1.24);
  group.add(snout);

  const nose = new THREE.Mesh(
    new THREE.BoxGeometry(0.16, 0.12, 0.12),
    new THREE.MeshStandardMaterial({ color: 0x111111 }),
  );
  nose.position.set(0, 0.98, 1.52);
  group.add(nose);

  // Sharp wolf ears + DRAMATICALLY GLOWING RED EYES!
  const earGeo = new THREE.ConeGeometry(0.17, 0.42, 4);
  for (const s of [-1, 1]) {
    const ear = new THREE.Mesh(earGeo, darkFurMat);
    ear.position.set(s * 0.24, 1.46, 0.72);
    ear.rotation.z = -s * 0.14;
    group.add(ear);

    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.088, 8, 8), redEyeMat);
    eye.position.set(s * 0.18, 1.08, 1.14);
    group.add(eye);
  }

  // Red eye glow point light (especially spooky in Ranch Malam!)
  const eyeLight = new THREE.PointLight(0xff2a2a, 1.4, 7.5);
  eyeLight.position.set(0, 1.15, 1.35);
  group.add(eyeLight);

  // 4 legs
  const legGeo = new THREE.CylinderGeometry(0.12, 0.1, 0.58, 8);
  for (const [lx, lz] of [
    [-0.28, 0.44],
    [0.28, 0.44],
    [-0.28, -0.44],
    [0.28, -0.44],
  ]) {
    const leg = new THREE.Mesh(legGeo, darkFurMat);
    leg.position.set(lx!, 0.29, lz!);
    group.add(leg);
  }

  // Bushy tail
  const tailPivot = new THREE.Group();
  tailPivot.position.set(0, 0.74, -0.72);
  const tail = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.85, 7), darkFurMat);
  tail.position.set(0, 0.1, -0.35);
  tail.rotation.x = -1.1;
  tailPivot.add(tail);
  group.add(tailPivot);

  // Ground pulsing red danger ring
  const dangerRing = new THREE.Mesh(
    new THREE.RingGeometry(1.15, 1.5, 28),
    new THREE.MeshBasicMaterial({
      color: 0xff2a2a,
      transparent: true,
      opacity: 0.72,
      side: THREE.DoubleSide,
    }),
  );
  dangerRing.rotation.x = -Math.PI / 2;
  dangerRing.position.y = 0.06;
  group.add(dangerRing);

  // Golden rescue ring when grabbing a duck
  const rescueRing = new THREE.Mesh(
    new THREE.RingGeometry(2.0, 2.32, 32),
    new THREE.MeshBasicMaterial({
      color: 0xfcd03d,
      transparent: true,
      opacity: 0.88,
      side: THREE.DoubleSide,
    }),
  );
  rescueRing.rotation.x = -Math.PI / 2;
  rescueRing.position.y = 0.08;
  rescueRing.visible = false;
  group.add(rescueRing);

  return { group, tailPivot, dangerRing, rescueRing, eyeLight };
}

function createPlayerRig(colorHex: string): PlayerRig {
  const root = new THREE.Group();
  const bodyPivot = new THREE.Group();
  root.add(bodyPivot);

  const playerCol = new THREE.Color(colorHex);

  // 1) Human Herder sub-model (with Caping straw hat + colored bandana + expressive face!)
  const herderGroup = new THREE.Group();
  bodyPivot.add(herderGroup);

  const tunicMat = new THREE.MeshStandardMaterial({ color: playerCol, roughness: 0.45 });
  const skinMat = new THREE.MeshStandardMaterial({ color: 0xffd5b4, roughness: 0.55 });
  const strawMat = new THREE.MeshStandardMaterial({ color: 0xebb93d, roughness: 0.72 });
  const bootMat = new THREE.MeshStandardMaterial({ color: 0x4a2f1d, roughness: 0.75 });

  // Torso
  const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.52, 0.82, 12), tunicMat);
  torso.position.y = 0.68;
  torso.castShadow = true;
  herderGroup.add(torso);

  // Bandana scarf around neck
  const bandana = new THREE.Mesh(
    new THREE.TorusGeometry(0.39, 0.09, 6, 14),
    new THREE.MeshStandardMaterial({
      color: playerCol.clone().lerp(new THREE.Color(0xffffff), 0.35),
      roughness: 0.4,
    }),
  );
  bandana.rotation.x = Math.PI / 2;
  bandana.position.y = 1.07;
  herderGroup.add(bandana);

  // Head
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.46, 14, 12), skinMat);
  head.position.y = 1.48;
  head.castShadow = true;
  herderGroup.add(head);

  // Dynamic Face Plane on front (+Z) of head
  const faceCanvas = document.createElement('canvas');
  faceCanvas.width = 128;
  faceCanvas.height = 128;
  drawHerderFace(faceCanvas, 'happy');
  const faceTex = new THREE.CanvasTexture(faceCanvas);
  faceTex.colorSpace = THREE.SRGBColorSpace;
  const facePlane = new THREE.Mesh(
    new THREE.PlaneGeometry(0.62, 0.62),
    new THREE.MeshBasicMaterial({ map: faceTex, transparent: true, depthWrite: false }),
  );
  facePlane.position.set(0, 1.48, 0.465);
  herderGroup.add(facePlane);

  // Straw Caping Hat (Indonesian wide conical farm hat!) + colored ribbon band
  const hatCone = new THREE.Mesh(new THREE.ConeGeometry(0.86, 0.48, 14), strawMat);
  hatCone.position.y = 1.98;
  hatCone.castShadow = true;
  herderGroup.add(hatCone);

  const hatBand = new THREE.Mesh(new THREE.TorusGeometry(0.46, 0.06, 6, 14), tunicMat);
  hatBand.rotation.x = Math.PI / 2;
  hatBand.position.y = 1.84;
  herderGroup.add(hatBand);

  // Arms & Feet
  const armGeo = new THREE.CapsuleGeometry(0.13, 0.36, 6, 8);
  const leftArm = new THREE.Mesh(armGeo, tunicMat);
  leftArm.position.set(-0.56, 0.78, 0);
  leftArm.castShadow = true;
  const rightArm = new THREE.Mesh(armGeo, tunicMat);
  rightArm.position.set(0.56, 0.78, 0);
  rightArm.castShadow = true;
  herderGroup.add(leftArm, rightArm);

  const footGeo = new THREE.BoxGeometry(0.24, 0.24, 0.34);
  const leftFoot = new THREE.Mesh(footGeo, bootMat);
  leftFoot.position.set(-0.22, 0.14, 0);
  const rightFoot = new THREE.Mesh(footGeo, bootMat);
  rightFoot.position.set(0.22, 0.14, 0);
  herderGroup.add(leftFoot, rightFoot);

  // 2) Cat Player sub-model (visible when player.isCat in Si Kucing mode!)
  const catVisual = createCatVisualModel();
  const catGroup = catVisual.group;
  catGroup.scale.setScalar(1.12);
  catGroup.visible = false;
  bodyPivot.add(catGroup);

  // Ground player ring + direction pointer
  const floorRing = new THREE.Mesh(
    new THREE.RingGeometry(0.68, 0.92, 24),
    new THREE.MeshBasicMaterial({
      color: playerCol,
      transparent: true,
      opacity: 0.85,
      side: THREE.DoubleSide,
    }),
  );
  floorRing.rotation.x = -Math.PI / 2;
  floorRing.position.y = 0.05;
  root.add(floorRing);

  const pointer = new THREE.Mesh(
    new THREE.ConeGeometry(0.22, 0.44, 3),
    new THREE.MeshBasicMaterial({ color: playerCol }),
  );
  pointer.rotation.x = Math.PI / 2;
  pointer.position.set(0, 0.08, 1.08);
  bodyPivot.add(pointer);

  // Speed boost cyan aura ring
  const boostRing = new THREE.Mesh(
    new THREE.RingGeometry(0.96, 1.18, 24),
    new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.85,
      side: THREE.DoubleSide,
    }),
  );
  boostRing.rotation.x = -Math.PI / 2;
  boostRing.position.y = 0.07;
  boostRing.visible = false;
  root.add(boostRing);

  // Active Kwek / Terkam aura disc
  const kwekAura = new THREE.Mesh(
    new THREE.RingGeometry(0.8, 1.0, 32),
    new THREE.MeshBasicMaterial({
      color: 0xfcd03d,
      transparent: true,
      opacity: 0.35,
      side: THREE.DoubleSide,
    }),
  );
  kwekAura.rotation.x = -Math.PI / 2;
  kwekAura.position.y = 0.04;
  kwekAura.visible = false;
  root.add(kwekAura);

  return {
    root,
    herderGroup,
    catGroup,
    bodyPivot,
    leftArm,
    rightArm,
    leftFoot,
    rightFoot,
    catTail: catVisual.tailPivot,
    faceCanvas,
    faceTex,
    lastMood: 'happy',
    floorRing,
    boostRing,
    kwekAura,
    walkPhase: 0,
    dustTimer: 0,
  };
}

function createPickupRig(id: number, kind: PickupKind): PickupRig {
  const root = new THREE.Group();
  const itemGroup = new THREE.Group();
  itemGroup.position.y = 0.95;
  root.add(itemGroup);

  const glowColor =
    kind === 'jagung'
      ? 0xfcd03d
      : kind === 'peluit'
        ? 0x4cc9f0
        : kind === 'sepatu'
          ? 0xff6b4a
          : 0xff9f1c;

  // Glowing ground pedestal ring
  const baseRing = new THREE.Mesh(
    new THREE.RingGeometry(0.55, 0.88, 24),
    new THREE.MeshBasicMaterial({
      color: glowColor,
      transparent: true,
      opacity: 0.72,
      side: THREE.DoubleSide,
    }),
  );
  baseRing.rotation.x = -Math.PI / 2;
  baseRing.position.y = 0.06;
  root.add(baseRing);

  if (kind === 'jagung') {
    // 3D Golden Corn Cob + green husks!
    const cob = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.24, 0.62, 6, 10),
      new THREE.MeshStandardMaterial({
        color: 0xffd23f,
        emissive: 0x664400,
        roughness: 0.3,
      }),
    );
    cob.rotation.z = 0.32;
    cob.castShadow = true;
    itemGroup.add(cob);

    const huskMat = new THREE.MeshStandardMaterial({ color: 0x40c057, roughness: 0.6 });
    for (const s of [-1, 1]) {
      const husk = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.56, 5), huskMat);
      husk.position.set(s * 0.2, -0.18, 0);
      husk.rotation.z = -s * 0.55;
      itemGroup.add(husk);
    }
  } else if (kind === 'peluit') {
    // 3D Shiny Super Whistle!
    const barrel = new THREE.Mesh(
      new THREE.CylinderGeometry(0.28, 0.28, 0.34, 12),
      new THREE.MeshStandardMaterial({
        color: 0x4cc9f0,
        metalness: 0.55,
        roughness: 0.2,
        emissive: 0x104a66,
      }),
    );
    barrel.rotation.z = Math.PI / 2;
    const mouthpiece = new THREE.Mesh(
      new THREE.BoxGeometry(0.24, 0.16, 0.52),
      new THREE.MeshStandardMaterial({ color: 0xe2f5ff, metalness: 0.6, roughness: 0.2 }),
    );
    mouthpiece.position.set(0, 0.12, 0.34);
    const loop = new THREE.Mesh(
      new THREE.TorusGeometry(0.14, 0.04, 6, 12),
      new THREE.MeshStandardMaterial({ color: 0xffd23f, metalness: 0.6, roughness: 0.25 }),
    );
    loop.position.set(0, 0.06, -0.32);
    itemGroup.add(barrel, mouthpiece, loop);
  } else if (kind === 'sepatu') {
    // 3D Winged Speed Boots!
    const bootMat = new THREE.MeshStandardMaterial({
      color: 0xff595e,
      emissive: 0x551111,
      roughness: 0.35,
    });
    const wingMat = new THREE.MeshStandardMaterial({
      color: 0xffd23f,
      emissive: 0x664400,
      roughness: 0.25,
    });
    const shaft = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.52, 0.32), bootMat);
    shaft.position.set(0, 0.15, -0.06);
    const sole = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.24, 0.62), bootMat);
    sole.position.set(0, -0.1, 0.12);
    itemGroup.add(shaft, sole);
    for (const s of [-1, 1]) {
      const wing = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.16, 0.1), wingMat);
      wing.position.set(s * 0.34, 0.16, -0.18);
      wing.rotation.y = -s * 0.35;
      wing.rotation.z = s * 0.25;
      itemGroup.add(wing);
    }
  } else {
    // 3D Wooden Barricade Fence pickup!
    const woodMat = new THREE.MeshStandardMaterial({ color: 0xb67a42, roughness: 0.7 });
    const stripeMat = new THREE.MeshStandardMaterial({
      color: 0xff9f1c,
      emissive: 0x552900,
      roughness: 0.4,
    });
    for (const px of [-0.34, 0.34]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.72, 0.14), woodMat);
      post.position.set(px, 0, 0);
      itemGroup.add(post);
    }
    const bar1 = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.16, 0.1), stripeMat);
    bar1.position.y = 0.16;
    const bar2 = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.16, 0.1), woodMat);
    bar2.position.y = -0.14;
    itemGroup.add(bar1, bar2);
  }

  return { id, kind, root, itemGroup };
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

export class GiringBebekRenderer {
  private container: HTMLElement | null = null;
  private stageEl: HTMLElement | null = null;
  private labelsLayer: HTMLElement | null = null;

  private hudRoundEl: HTMLElement | null = null;
  private hudFarmEl: HTMLElement | null = null;
  private hudScoresEl: HTMLElement | null = null;
  private hudTimerEl: HTMLElement | null = null;
  private hudBannerEl: HTMLElement | null = null;
  private hudCountsEl: HTMLElement | null = null;
  private hudDebugEl: HTMLElement | null = null;

  private renderer: THREE.WebGLRenderer | null = null;
  private scene: THREE.Scene | null = null;
  private camera: THREE.PerspectiveCamera | null = null;
  private resizeObserver: ResizeObserver | null = null;

  private worldGroup: THREE.Group | null = null;
  private pensGroup: THREE.Group | null = null;
  private entitiesGroup: THREE.Group | null = null;
  private fxGroup: THREE.Group | null = null;

  private builtFarmId: GiringFarmId | null = null;
  private builtPenKey = '';

  // Animated environment handles
  private windmillBlades: THREE.Group | null = null;
  private scarecrowPivot: THREE.Group | null = null;
  private pondMesh: THREE.Mesh | null = null;
  private pondTex: THREE.CanvasTexture | null = null;
  private fireflies: FireflyItem[] = [];
  private raindrops: RainDropItem[] = [];

  // Dynamic entity rigs
  private duckRigs = new Map<number, DuckRig>();
  private playerRigs = new Map<string, PlayerRig>();
  private penRigs = new Map<string, PenRig>();
  private pickupRigs = new Map<number, PickupRig>();
  private fenceRigs = new Map<number, FenceRig>();
  private jagungRigs: JagungRig[] = [];

  // Predator 3D rigs
  private aiCatVisual: { group: THREE.Group; tailPivot: THREE.Group } | null = null;
  private aiWolfVisual: {
    group: THREE.Group;
    tailPivot: THREE.Group;
    dangerRing: THREE.Mesh;
    rescueRing: THREE.Mesh;
    eyeLight: THREE.PointLight;
  } | null = null;
  private telegraphBeacon: THREE.Group | null = null;

  // FX pools
  private pulseRings: PulseRing3D[] = [];
  private particles: Particle3D[] = [];
  private bubbles: FloatingBubble[] = [];
  private sharedParticleGeo: THREE.OctahedronGeometry | null = null;

  private width = 1280;
  private height = 620;
  private debugEnabled = false;
  private hudSyncTimer = 0;
  private bannerText = '';
  private bannerColor = '#FCD03D';
  private bannerTimer = 0;
  private animTime = 0;
  private shakeTime = 0;
  private shakeMag = 0;
  private frameMsSmoothed = 16.6;
  private flockMsSmoothed = 0.2;
  private lastDuckQuackBubbleAt = 0;

  private readonly tmpVec3 = new THREE.Vector3();
  private onResizeBound: (() => void) | null = null;
  private onKeyDownBound: ((e: KeyboardEvent) => void) | null = null;

  mount(container: HTMLElement): void {
    if (!container) return;
    this.unmount();
    this.container = container;

    container.innerHTML = `
      <div class="relative w-full h-full min-h-[540px] bg-[#1D2D1E] rounded-[24px] border-[4px] border-[#1A1A1A] shadow-[7px_7px_0px_#1A1A1A] overflow-hidden select-none flex flex-col justify-between p-3 gap-2.5">
        <!-- 1. TOP HUD BAR -->
        <header class="relative z-20 flex flex-wrap items-center justify-between gap-2 shrink-0">
          <div class="flex items-center gap-2 shrink-0 flex-wrap">
            <span class="bg-[#FCD03D] text-[#1A1A1A] border-[3px] border-[#1A1A1A] shadow-[3px_3px_0px_#1A1A1A] rounded-full px-3.5 py-1 font-display text-lg">
              🦆 GIRING BEBEK 3D
            </span>
            <span data-role="farm" class="bg-[#FFF9EC] text-[#1A1A1A] border-[2.5px] border-[#1A1A1A] shadow-[2px_2px_0px_#1A1A1A] rounded-full px-3 py-1 font-extrabold text-xs">
              🌾 Padang Rumput Pagi
            </span>
            <span data-role="round" class="bg-white text-[#1A1A1A] border-[3px] border-[#1A1A1A] shadow-[3px_3px_0px_#1A1A1A] rounded-full px-3 py-1 font-extrabold text-xs">
              RONDE 1/3
            </span>
          </div>

          <div data-role="scores" class="flex items-center gap-1.5 flex-wrap justify-center flex-1 min-w-0"></div>

          <div data-role="timer" class="bg-[#AE3115] text-white border-[3px] border-[#1A1A1A] shadow-[3px_3px_0px_#1A1A1A] rounded-full px-4 py-1.5 font-display text-xl leading-none shrink-0">
            ⏱ 1:15
          </div>
        </header>

        <!-- 2. CENTER 3D THREE.JS FARM DIORAMA STAGE -->
        <div data-role="stage" class="relative flex-1 min-h-[340px] w-full rounded-2xl border-[3.5px] border-[#1A1A1A] bg-[#5CA832] shadow-[5px_5px_0px_#1A1A1A] overflow-hidden">
          <div data-role="labels" class="pointer-events-none absolute inset-0 z-20 overflow-hidden"></div>
          <div data-role="banner" class="pointer-events-none hidden absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 z-30"></div>
          <pre data-role="debug" class="hidden pointer-events-none absolute top-2 right-2 z-30 bg-[#111111]/90 text-[#5BD5FC] border-[2px] border-[#5BD5FC] rounded-xl p-2 text-[11px] leading-snug font-mono max-w-[400px] whitespace-pre"></pre>
        </div>

        <!-- 3. BOTTOM STATUS & LEGEND BAR -->
        <footer class="relative z-20 flex flex-wrap items-center justify-between gap-2 text-xs font-extrabold text-[#1A1A1A] shrink-0">
          <div data-role="counts" class="bg-white border-[2.5px] border-[#1A1A1A] shadow-[3px_3px_0px_#1A1A1A] rounded-full px-3.5 py-1">
            🦆 TOTAL: 20 · LIAR: 20
          </div>
          <div class="flex flex-wrap items-center gap-1.5">
            <span class="bg-[#FFF3BF] border-[2px] border-[#1A1A1A] rounded-full px-2.5 py-0.5">✨ Bebek Emas +2</span>
            <span class="bg-white border-[2px] border-[#1A1A1A] rounded-full px-2.5 py-0.5">🌽 Jagung</span>
            <span class="bg-white border-[2px] border-[#1A1A1A] rounded-full px-2.5 py-0.5">🔔 Peluit</span>
            <span class="bg-white border-[2px] border-[#1A1A1A] rounded-full px-2.5 py-0.5">👟 Sepatu</span>
            <span class="bg-white border-[2px] border-[#1A1A1A] rounded-full px-2.5 py-0.5">🚧 Pagar</span>
            <span class="bg-[#FFDAD6] border-[2px] border-[#1A1A1A] rounded-full px-2.5 py-0.5">🐈 Oyen / 🐺 Serigala</span>
            <span class="bg-white border-[2px] border-[#1A1A1A] rounded-full px-2.5 py-0.5">[D] Debug</span>
          </div>
        </footer>
      </div>
    `;

    this.stageEl = container.querySelector('[data-role="stage"]');
    this.labelsLayer = container.querySelector('[data-role="labels"]');
    this.hudRoundEl = container.querySelector('[data-role="round"]');
    this.hudFarmEl = container.querySelector('[data-role="farm"]');
    this.hudScoresEl = container.querySelector('[data-role="scores"]');
    this.hudTimerEl = container.querySelector('[data-role="timer"]');
    this.hudBannerEl = container.querySelector('[data-role="banner"]');
    this.hudCountsEl = container.querySelector('[data-role="counts"]');
    this.hudDebugEl = container.querySelector('[data-role="debug"]');

    this.initThree();

    if (typeof window !== 'undefined') {
      this.onResizeBound = () => this.resize();
      window.addEventListener('resize', this.onResizeBound);

      this.onKeyDownBound = (e: KeyboardEvent) => {
        if (e.key === 'd' || e.key === 'D') {
          this.debugEnabled = !this.debugEnabled;
          this.hudDebugEl?.classList.toggle('hidden', !this.debugEnabled);
        }
      };
      window.addEventListener('keydown', this.onKeyDownBound);
    }

    if (typeof ResizeObserver !== 'undefined' && this.stageEl) {
      this.resizeObserver = new ResizeObserver(() => this.resize());
      this.resizeObserver.observe(this.stageEl);
    }
  }

  private initThree(): void {
    if (!this.stageEl || typeof document === 'undefined') return;
    try {
      const rect = this.stageEl.getBoundingClientRect();
      this.width = Math.max(320, Math.floor(rect.width) || 1200);
      this.height = Math.max(240, Math.floor(rect.height) || 560);

      const scene = new THREE.Scene();
      this.scene = scene;

      const camera = new THREE.PerspectiveCamera(38, this.width / this.height, 0.5, 240);
      camera.position.set(0, 35, 34);
      camera.lookAt(0, -0.5, 0.8);
      this.camera = camera;

      const renderer = new THREE.WebGLRenderer({
        antialias: true,
        powerPreference: 'high-performance',
      });
      renderer.setPixelRatio(Math.min(typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1, 2));
      renderer.setSize(this.width, this.height);
      renderer.shadowMap.enabled = true;
      renderer.shadowMap.type = THREE.PCFShadowMap; // Never PCFSoftShadowMap (zero console warnings)
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.08;
      renderer.domElement.style.display = 'block';
      renderer.domElement.style.width = '100%';
      renderer.domElement.style.height = '100%';
      this.stageEl.insertBefore(renderer.domElement, this.stageEl.firstChild);
      this.renderer = renderer;

      this.sharedParticleGeo = new THREE.OctahedronGeometry(0.24, 0);
    } catch {
      // Safe fallback if WebGL is unavailable (e.g., jsdom / unit test environment)
      this.renderer = null;
      this.scene = null;
      this.camera = null;
    }
  }

  unmount(): void {
    if (typeof window !== 'undefined') {
      if (this.onResizeBound) {
        window.removeEventListener('resize', this.onResizeBound);
        this.onResizeBound = null;
      }
      if (this.onKeyDownBound) {
        window.removeEventListener('keydown', this.onKeyDownBound);
        this.onKeyDownBound = null;
      }
    }
    this.resizeObserver?.disconnect();
    this.resizeObserver = null;

    if (this.scene) {
      disposeObject3D(this.scene);
      this.scene.clear();
      this.scene = null;
    }
    if (this.sharedParticleGeo) {
      this.sharedParticleGeo.dispose();
      this.sharedParticleGeo = null;
    }
    if (this.renderer) {
      this.renderer.dispose();
      this.renderer = null;
    }

    this.camera = null;
    this.worldGroup = null;
    this.pensGroup = null;
    this.entitiesGroup = null;
    this.fxGroup = null;
    this.windmillBlades = null;
    this.scarecrowPivot = null;
    this.pondMesh = null;
    this.pondTex = null;
    this.aiCatVisual = null;
    this.aiWolfVisual = null;
    this.telegraphBeacon = null;

    this.fireflies = [];
    this.raindrops = [];
    this.duckRigs.clear();
    this.playerRigs.clear();
    this.penRigs.clear();
    this.pickupRigs.clear();
    this.fenceRigs.clear();
    this.jagungRigs = [];
    this.pulseRings = [];
    this.particles = [];
    this.bubbles = [];
    this.builtFarmId = null;
    this.builtPenKey = '';

    if (this.container) {
      this.container.innerHTML = '';
      this.container = null;
    }
    this.stageEl = null;
    this.labelsLayer = null;
  }

  resetVisuals(): void {
    this.clearFx();
    this.bubbles = [];
    this.bannerText = '';
    this.bannerTimer = 0;
    this.shakeTime = 0;
    this.shakeMag = 0;
    this.builtPenKey = '';

    if (this.entitiesGroup) {
      disposeObject3D(this.entitiesGroup);
      this.entitiesGroup.clear();
    }
    this.duckRigs.clear();
    this.playerRigs.clear();
    this.pickupRigs.clear();
    this.fenceRigs.clear();
    this.jagungRigs = [];
    this.aiCatVisual = null;
    this.aiWolfVisual = null;
    this.telegraphBeacon = null;
  }

  showBanner(text: string, color = '#FCD03D', durationSec = 1.4): void {
    this.bannerText = text;
    this.bannerColor = color;
    this.bannerTimer = durationSec;
  }

  triggerShake(magnitude = 0.4, durationSec = 0.22): void {
    this.shakeMag = Math.max(this.shakeMag, magnitude);
    this.shakeTime = Math.max(this.shakeTime, durationSec);
  }

  spawnPulseRing(
    x: number,
    y: number,
    maxRadius: number,
    color: string,
    reduceMotion: boolean,
  ): void {
    if (reduceMotion || !this.fxGroup) return;
    const mat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(color),
      transparent: true,
      opacity: 0.9,
      side: THREE.DoubleSide,
    });
    const mesh = new THREE.Mesh(new THREE.RingGeometry(0.76, 1.0, 32), mat);
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.set(wx(x), 0.14, wz(y));
    mesh.scale.setScalar(0.5);
    this.fxGroup.add(mesh);
    this.pulseRings.push({
      mesh,
      maxRadius: maxRadius * WORLD_SCALE,
      age: 0,
      life: 0.56,
    });
  }

  spawnBubble(x: number, y: number, text: string, bg = '#FFFFFF', zHeight = 2.6): void {
    if (this.bubbles.length > 16) this.bubbles.shift();
    this.bubbles.push({ x, y, zHeight, text, bg, age: 0, life: 1.05 });
  }

  spawnWorldBurst(
    x: number,
    y: number,
    color: string,
    count: number,
    reduceMotion: boolean,
  ): void {
    if (reduceMotion || !this.fxGroup || !this.sharedParticleGeo) return;
    const col = new THREE.Color(color);
    const mat = new THREE.MeshBasicMaterial({ color: col });
    const px = wx(x);
    const pz = wz(y);
    for (let i = 0; i < count; i += 1) {
      const m = new THREE.Mesh(this.sharedParticleGeo, mat);
      m.position.set(px, 0.75, pz);
      const ang = (i / Math.max(1, count)) * Math.PI * 2 + Math.random() * 0.5;
      const spd = 2.6 + Math.random() * 4.8;
      this.fxGroup.add(m);
      this.particles.push({
        mesh: m,
        vx: Math.cos(ang) * spd,
        vy: 3.4 + Math.random() * 4.5,
        vz: Math.sin(ang) * spd,
        age: 0,
        life: 0.55 + Math.random() * 0.35,
        gravity: 13.5,
        startScale: 0.7 + Math.random() * 0.65,
        spin: (Math.random() - 0.5) * 10,
      });
    }
  }

  private spawnDustPuff(x3d: number, z3d: number, tint = 0xe8dcc4): void {
    if (!this.fxGroup || !this.sharedParticleGeo || this.particles.length > 110) return;
    const mat = new THREE.MeshBasicMaterial({
      color: tint,
      transparent: true,
      opacity: 0.68,
    });
    const m = new THREE.Mesh(this.sharedParticleGeo, mat);
    m.position.set(x3d + (Math.random() - 0.5) * 0.3, 0.16, z3d + (Math.random() - 0.5) * 0.3);
    this.fxGroup.add(m);
    this.particles.push({
      mesh: m,
      vx: (Math.random() - 0.5) * 1.1,
      vy: 1.1 + Math.random() * 1.1,
      vz: (Math.random() - 0.5) * 1.1,
      age: 0,
      life: 0.34,
      gravity: 2.0,
      startScale: 0.55,
      spin: 3,
    });
  }

  private clearFx(): void {
    if (this.fxGroup) {
      for (const r of this.pulseRings) {
        this.fxGroup.remove(r.mesh);
        r.mesh.geometry.dispose();
        (r.mesh.material as THREE.Material).dispose();
      }
      for (const p of this.particles) {
        this.fxGroup.remove(p.mesh);
      }
    }
    this.pulseRings = [];
    this.particles = [];
  }

  private resize(): void {
    if (!this.stageEl || !this.renderer || !this.camera) return;
    const rect = this.stageEl.getBoundingClientRect();
    this.width = Math.max(320, Math.floor(rect.width) || 1200);
    this.height = Math.max(240, Math.floor(rect.height) || 560);
    this.camera.aspect = this.width / this.height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(this.width, this.height);
  }

  private buildFarmWorld(farmId: GiringFarmId): void {
    const scene = this.scene;
    if (!scene) return;

    const theme = GIRING_FARMS[farmId] ?? GIRING_FARMS.padang_pagi;
    this.builtFarmId = farmId;

    disposeObject3D(scene);
    scene.clear();

    this.duckRigs.clear();
    this.playerRigs.clear();
    this.penRigs.clear();
    this.pickupRigs.clear();
    this.fenceRigs.clear();
    this.jagungRigs = [];
    this.pulseRings = [];
    this.particles = [];
    this.fireflies = [];
    this.raindrops = [];
    this.windmillBlades = null;
    this.scarecrowPivot = null;
    this.pondMesh = null;
    this.pondTex = null;
    this.aiCatVisual = null;
    this.aiWolfVisual = null;
    this.telegraphBeacon = null;
    this.builtPenKey = '';

    scene.background = new THREE.Color(theme.skyColor);
    scene.fog = new THREE.FogExp2(theme.fogColor, theme.fogDensity);
    if (this.renderer) {
      this.renderer.toneMappingExposure = theme.exposure;
    }

    // Lighting
    const hemi = new THREE.HemisphereLight(
      theme.ambientSky,
      theme.ambientGround,
      theme.ambientIntensity,
    );
    scene.add(hemi);

    const sun = new THREE.DirectionalLight(theme.sunColor, theme.sunIntensity);
    sun.position.set(18, 34, 16);
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    sun.shadow.camera.left = -34;
    sun.shadow.camera.right = 34;
    sun.shadow.camera.top = 24;
    sun.shadow.camera.bottom = -24;
    sun.shadow.camera.near = 5;
    sun.shadow.camera.far = 95;
    sun.shadow.bias = -0.0005;
    scene.add(sun);

    this.worldGroup = new THREE.Group();
    this.pensGroup = new THREE.Group();
    this.entitiesGroup = new THREE.Group();
    this.fxGroup = new THREE.Group();
    scene.add(this.worldGroup, this.pensGroup, this.entitiesGroup, this.fxGroup);

    // 1. Vast Outer Farm Countryside Ground
    const outerGround = new THREE.Mesh(
      new THREE.PlaneGeometry(160, 110),
      new THREE.MeshStandardMaterial({ color: theme.surroundColor, roughness: 0.92 }),
    );
    outerGround.rotation.x = -Math.PI / 2;
    outerGround.position.y = -0.18;
    outerGround.receiveShadow = true;
    this.worldGroup.add(outerGround);

    // 2. Playable 48x28 Textured Meadow Arena Platform
    const grassTex = createFarmGrassTexture(theme);
    const meadow = new THREE.Mesh(
      new THREE.BoxGeometry(48.8, 0.32, 28.8),
      new THREE.MeshStandardMaterial({
        map: grassTex,
        roughness: theme.isRainy ? 0.52 : 0.88,
        metalness: theme.isRainy ? 0.08 : 0.0,
      }),
    );
    meadow.position.y = -0.16;
    meadow.receiveShadow = true;
    this.worldGroup.add(meadow);

    // 3. Central Duck Pond + Wooden Pier + Lily Pads
    this.buildCentralPond(this.worldGroup, theme);

    // 4. Perimeter Wooden Farm Fence
    this.buildArenaPerimeterFence(this.worldGroup, theme);

    // 5. Mud Puddles (extra glossy puddles in Kebun Lumpur!)
    this.buildMudPuddles(this.worldGroup, theme);

    // 6. Theme-Specific 3D Farm Scenery (Windmill/Barn, Rice Terraces/Scarecrow, Rain/Umbrellas, Night Lanterns/Fireflies)
    this.buildThemeScenery(this.worldGroup, theme);
  }

  private buildCentralPond(world: THREE.Group, theme: GiringFarmTheme): void {
    const rx = 165 * WORLD_SCALE;
    const rz = 105 * WORLD_SCALE;

    // Earthen bank rim
    const rim = new THREE.Mesh(
      new THREE.CylinderGeometry(1, 1.04, 0.14, 28),
      new THREE.MeshStandardMaterial({
        color: theme.pondRimColor,
        roughness: theme.isRainy ? 0.35 : 0.86,
      }),
    );
    rim.scale.set(rx + 0.35, 1, rz + 0.35);
    rim.position.y = -0.02;
    rim.receiveShadow = true;
    world.add(rim);

    // Shimmering pond water surface
    this.pondTex = createPondTexture(theme);
    const water = new THREE.Mesh(
      new THREE.CylinderGeometry(1, 1, 0.1, 28),
      new THREE.MeshStandardMaterial({
        map: this.pondTex,
        roughness: 0.18,
        metalness: 0.16,
      }),
    );
    water.scale.set(rx, 1, rz);
    water.position.y = 0.01;
    water.receiveShadow = true;
    world.add(water);
    this.pondMesh = water;

    // Cute wooden dock pier at top of pond
    const dockMat = new THREE.MeshStandardMaterial({ color: 0x8d5524, roughness: 0.82 });
    const dock = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.14, 2.6), dockMat);
    dock.position.set(0, 0.12, -rz + 0.65);
    dock.castShadow = true;
    dock.receiveShadow = true;
    world.add(dock);

    for (const px of [-0.82, 0.82]) {
      for (const pz of [-rz - 0.45, -rz + 1.6]) {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, 0.55, 7), dockMat);
        post.position.set(px, 0.22, pz);
        world.add(post);
      }
    }

    // Floating lily pads
    const lilyMat = new THREE.MeshStandardMaterial({ color: 0x2f9e44, roughness: 0.6 });
    const flowerMat = new THREE.MeshStandardMaterial({ color: 0xffb3c6, roughness: 0.4 });
    const lilies: [number, number, number][] = [
      [-3.2, -1.3, 0.55],
      [3.5, 1.4, 0.48],
      [-2.4, 1.9, 0.42],
      [2.6, -1.8, 0.5],
    ];
    for (const [lx, lz, lr] of lilies) {
      const pad = new THREE.Mesh(new THREE.CylinderGeometry(lr, lr, 0.05, 10), lilyMat);
      pad.position.set(lx, 0.075, lz);
      world.add(pad);
      if (lr > 0.49) {
        const lotus = new THREE.Mesh(new THREE.DodecahedronGeometry(0.14, 0), flowerMat);
        lotus.position.set(lx, 0.18, lz);
        world.add(lotus);
      }
    }
  }

  private buildArenaPerimeterFence(world: THREE.Group, theme: GiringFarmTheme): void {
    const woodMat = new THREE.MeshStandardMaterial({ color: theme.fenceWoodColor, roughness: 0.82 });
    const capMat = new THREE.MeshStandardMaterial({ color: 0x5c3a21, roughness: 0.85 });
    const postGeo = new THREE.BoxGeometry(0.32, 1.35, 0.32);

    // Top & bottom fences
    for (const z of [-14.4, 14.4]) {
      for (let x = -24.4; x <= 24.5; x += 3.05) {
        const post = new THREE.Mesh(postGeo, woodMat);
        post.position.set(x, 0.65, z);
        post.castShadow = true;
        world.add(post);
      }
      for (const ry of [0.46, 0.96]) {
        const rail = new THREE.Mesh(new THREE.BoxGeometry(49.1, 0.14, 0.12), capMat);
        rail.position.set(0, ry, z);
        world.add(rail);
      }
    }
    // Left & right fences
    for (const x of [-24.4, 24.4]) {
      for (let z = -11.4; z <= 11.5; z += 2.85) {
        const post = new THREE.Mesh(postGeo, woodMat);
        post.position.set(x, 0.65, z);
        post.castShadow = true;
        world.add(post);
      }
      for (const ry of [0.46, 0.96]) {
        const rail = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.14, 29.1), capMat);
        rail.position.set(x, ry, 0);
        world.add(rail);
      }
    }
  }

  private buildMudPuddles(world: THREE.Group, theme: GiringFarmTheme): void {
    const mudMat = new THREE.MeshStandardMaterial({
      color: theme.soilColor,
      roughness: theme.isRainy ? 0.12 : 0.62,
      metalness: theme.isRainy ? 0.22 : 0.02,
    });
    const wetRimMat = new THREE.MeshStandardMaterial({
      color: 0x3f2818,
      roughness: 0.5,
    });
    const slots: [number, number, number, number][] = [
      [-11.5, -7.8, 2.2, 1.5],
      [11.8, 7.6, 2.4, 1.6],
      [-12.2, 7.4, 1.9, 1.3],
      [11.4, -7.2, 2.1, 1.4],
      [-6.5, 9.8, 1.7, 1.2],
      [6.2, -9.6, 1.8, 1.25],
      [0.4, 10.2, 2.0, 1.3],
    ];
    for (let i = 0; i < Math.min(theme.mudPuddleCount, slots.length); i += 1) {
      const [px, pz, sx, sz] = slots[i]!;
      const rim = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 0.03, 14), wetRimMat);
      rim.scale.set(sx * 1.12, 1, sz * 1.12);
      rim.position.set(px, 0.012, pz);
      const puddle = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 0.04, 14), mudMat);
      puddle.scale.set(sx, 1, sz);
      puddle.position.set(px, 0.018, pz);
      puddle.receiveShadow = true;
      world.add(rim, puddle);
    }
  }

  private buildThemeScenery(world: THREE.Group, theme: GiringFarmTheme): void {
    const woodMat = new THREE.MeshStandardMaterial({ color: 0x8d5524, roughness: 0.85 });
    const hayMat = new THREE.MeshStandardMaterial({ color: 0xe9c46a, roughness: 0.85 });
    const barnRedMat = new THREE.MeshStandardMaterial({ color: 0xc92a2a, roughness: 0.65 });
    const roofDarkMat = new THREE.MeshStandardMaterial({ color: 0x3b2f2f, roughness: 0.8 });
    const whiteTrimMat = new THREE.MeshStandardMaterial({ color: 0xfff9ec, roughness: 0.6 });

    // Helper: Stylized 3D Farm Tree
    const addTree = (x: number, z: number, scale = 1, leafColor = 0x2f9e44) => {
      const g = new THREE.Group();
      g.position.set(x, 0, z);
      g.scale.setScalar(scale);
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.48, 2.2, 7), woodMat);
      trunk.position.y = 1.1;
      trunk.castShadow = true;
      const crown1 = new THREE.Mesh(
        new THREE.DodecahedronGeometry(1.7, 0),
        new THREE.MeshStandardMaterial({ color: leafColor, roughness: 0.8, flatShading: true }),
      );
      crown1.position.y = 3.0;
      crown1.castShadow = true;
      const crown2 = new THREE.Mesh(
        new THREE.DodecahedronGeometry(1.15, 0),
        new THREE.MeshStandardMaterial({ color: leafColor, roughness: 0.8, flatShading: true }),
      );
      crown2.position.set(0.6, 3.85, 0.2);
      g.add(trunk, crown1, crown2);
      world.add(g);
    };

    // Helper: 3D Hay Bale
    const addHayBale = (x: number, z: number, rotY = 0) => {
      const g = new THREE.Group();
      g.position.set(x, 0.72, z);
      g.rotation.y = rotY;
      const bale = new THREE.Mesh(new THREE.CylinderGeometry(0.72, 0.72, 1.55, 12), hayMat);
      bale.rotation.z = Math.PI / 2;
      bale.castShadow = true;
      g.add(bale);
      for (const bx of [-0.42, 0.42]) {
        const tie = new THREE.Mesh(new THREE.TorusGeometry(0.73, 0.04, 6, 14), woodMat);
        tie.rotation.y = Math.PI / 2;
        tie.position.x = bx;
        g.add(tie);
      }
      world.add(g);
    };

    // Helper: 3D Red Barn (used in Padang Pagi & Ranch Malam)
    const addBarn = (x: number, z: number) => {
      const barn = new THREE.Group();
      barn.position.set(x, 0, z);
      barn.rotation.y = -0.35;
      const body = new THREE.Mesh(new THREE.BoxGeometry(6.4, 4.2, 5.2), barnRedMat);
      body.position.y = 2.1;
      body.castShadow = true;
      body.receiveShadow = true;
      const roof = new THREE.Mesh(new THREE.ConeGeometry(5.1, 2.7, 4), roofDarkMat);
      roof.position.y = 5.45;
      roof.rotation.y = Math.PI / 4;
      roof.castShadow = true;
      const doorFrame = new THREE.Mesh(new THREE.BoxGeometry(2.3, 2.5, 0.22), whiteTrimMat);
      doorFrame.position.set(0, 1.25, 2.58);
      const doorInner = new THREE.Mesh(new THREE.BoxGeometry(1.9, 2.2, 0.25), barnRedMat);
      doorInner.position.set(0, 1.2, 2.6);
      const silo = new THREE.Mesh(
        new THREE.CylinderGeometry(1.35, 1.4, 5.8, 12),
        new THREE.MeshStandardMaterial({ color: 0xd8cfc2, roughness: 0.75 }),
      );
      silo.position.set(4.1, 2.9, -0.5);
      silo.castShadow = true;
      const siloCap = new THREE.Mesh(new THREE.SphereGeometry(1.36, 12, 8), roofDarkMat);
      siloCap.position.set(4.1, 5.8, -0.5);
      barn.add(body, roof, doorFrame, doorInner, silo, siloCap);
      world.add(barn);
    };

    // Helper: 3D Rotating Windmill!
    const addWindmill = (x: number, z: number) => {
      const wm = new THREE.Group();
      wm.position.set(x, 0, z);
      wm.rotation.y = 0.45;
      const tower = new THREE.Mesh(
        new THREE.CylinderGeometry(1.25, 2.1, 6.8, 8),
        new THREE.MeshStandardMaterial({ color: 0xd6b07c, roughness: 0.8 }),
      );
      tower.position.y = 3.4;
      tower.castShadow = true;
      const cap = new THREE.Mesh(new THREE.ConeGeometry(1.55, 1.8, 8), barnRedMat);
      cap.position.y = 7.6;
      cap.castShadow = true;

      const bladesPivot = new THREE.Group();
      bladesPivot.position.set(0, 5.8, 1.55);
      const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.5, 10), woodMat);
      hub.rotation.x = Math.PI / 2;
      bladesPivot.add(hub);

      const sailMat = new THREE.MeshStandardMaterial({ color: 0xfff8e7, roughness: 0.65 });
      for (let i = 0; i < 4; i += 1) {
        const armGroup = new THREE.Group();
        armGroup.rotation.z = (i * Math.PI) / 2;
        const spar = new THREE.Mesh(new THREE.BoxGeometry(0.16, 4.1, 0.12), woodMat);
        spar.position.y = 2.05;
        const sail = new THREE.Mesh(new THREE.BoxGeometry(0.95, 3.1, 0.06), sailMat);
        sail.position.set(0.42, 2.35, 0.06);
        armGroup.add(spar, sail);
        bladesPivot.add(armGroup);
      }
      wm.add(tower, cap, bladesPivot);
      world.add(wm);
      this.windmillBlades = bladesPivot;
    };

    // Helper: Warm Glowing Lantern Post
    const addLanternPost = (x: number, z: number, lightPower = 1.6) => {
      const lp = new THREE.Group();
      lp.position.set(x, 0, z);
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.15, 3.4, 7), woodMat);
      pole.position.y = 1.7;
      const arm = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.12, 0.12), woodMat);
      arm.position.set(0.4, 3.3, 0);
      const bulb = new THREE.Mesh(
        new THREE.SphereGeometry(0.34, 10, 8),
        new THREE.MeshStandardMaterial({
          color: 0xffd166,
          emissive: 0xff9f1c,
          emissiveIntensity: 1.8,
        }),
      );
      bulb.position.set(0.75, 2.95, 0);
      lp.add(pole, arm, bulb);
      if (lightPower > 0) {
        const pt = new THREE.PointLight(0xffae42, lightPower, 17);
        pt.position.set(0.75, 2.9, 0);
        lp.add(pt);
      }
      world.add(lp);
    };

    if (theme.id === 'padang_pagi') {
      addWindmill(-25, -18.5);
      addBarn(24.5, -18.5);
      addHayBale(-16, -16.8, 0.3);
      addHayBale(-14.2, -17.4, -0.4);
      addHayBale(15.5, -16.8, 0.2);
      addHayBale(27.5, 4.5, 0.8);
      addTree(-28.5, -4, 1.25, 0x37b24d);
      addTree(-28, 9.5, 1.1, 0x2f9e44);
      addTree(28.5, -3.5, 1.2, 0x40c057);
      addTree(28, 10, 1.05, 0x2f9e44);
      addTree(0, -19.5, 1.35, 0x37b24d);

      // Wildflowers sprinkled around the fence perimeter
      const flowerColors = [0xffd43b, 0xff6b6b, 0xffffff, 0xff922b, 0xda77f2];
      for (let i = 0; i < 36; i += 1) {
        const side = i % 2 === 0 ? -1 : 1;
        const fx = -23 + ((i * 7.3) % 46);
        const fz = side * (15.4 + (i % 3) * 0.75);
        const fl = new THREE.Mesh(
          new THREE.DodecahedronGeometry(0.22, 0),
          new THREE.MeshBasicMaterial({ color: flowerColors[i % flowerColors.length]! }),
        );
        fl.position.set(fx, 0.22, fz);
        world.add(fl);
      }
    } else if (theme.id === 'sawah_senja') {
      // Stepped 3D Rice Terraces wrapping behind & beside the arena!
      const terraceColors = [0x82b33d, 0x6c9c2e, 0x99c24d, 0x5c8a26];
      for (let t = 0; t < 4; t += 1) {
        const tier = new THREE.Mesh(
          new THREE.BoxGeometry(74 + t * 8, 1.15, 6.2),
          new THREE.MeshStandardMaterial({
            color: terraceColors[t % terraceColors.length]!,
            roughness: 0.78,
          }),
        );
        tier.position.set(0, 0.4 + t * 1.1, -18.5 - t * 5.2);
        tier.receiveShadow = true;
        world.add(tier);

        // Golden water sheen strip along each terrace
        const strip = new THREE.Mesh(
          new THREE.PlaneGeometry(70 + t * 6, 1.4),
          new THREE.MeshStandardMaterial({
            color: 0xf7b267,
            roughness: 0.2,
            metalness: 0.18,
          }),
        );
        strip.rotation.x = -Math.PI / 2;
        strip.position.set(0, 1.0 + t * 1.1, -18.2 - t * 5.2);
        world.add(strip);
      }

      // Gubuk Sawah (bamboo stilt hut with thatched pyramid roof)
      const gubuk = new THREE.Group();
      gubuk.position.set(22.5, 0, -17.5);
      gubuk.rotation.y = -0.4;
      for (const [gx, gz] of [
        [-1.8, -1.5],
        [1.8, -1.5],
        [-1.8, 1.5],
        [1.8, 1.5],
      ]) {
        const stilt = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.16, 3.4, 7), woodMat);
        stilt.position.set(gx!, 1.7, gz!);
        gubuk.add(stilt);
      }
      const deck = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.25, 3.6), woodMat);
      deck.position.y = 1.1;
      const thatchRoof = new THREE.Mesh(
        new THREE.ConeGeometry(3.8, 2.3, 4),
        new THREE.MeshStandardMaterial({ color: 0xc29546, roughness: 0.92 }),
      );
      thatchRoof.position.y = 4.25;
      thatchRoof.rotation.y = Math.PI / 4;
      thatchRoof.castShadow = true;
      gubuk.add(deck, thatchRoof);
      world.add(gubuk);

      // 3D Scarecrow (Orang-orangan Sawah) swaying gently!
      const sc = new THREE.Group();
      sc.position.set(-22, 0, -16.8);
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.14, 4.4, 7), woodMat);
      pole.position.y = 2.2;
      const cross = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 3.6, 7), woodMat);
      cross.rotation.z = Math.PI / 2;
      cross.position.y = 3.1;
      const shirt = new THREE.Mesh(
        new THREE.BoxGeometry(1.3, 1.6, 0.6),
        new THREE.MeshStandardMaterial({ color: 0xe8590c, roughness: 0.7 }),
      );
      shirt.position.y = 2.75;
      const scHead = new THREE.Mesh(new THREE.SphereGeometry(0.52, 10, 10), hayMat);
      scHead.position.y = 4.05;
      const scHat = new THREE.Mesh(new THREE.ConeGeometry(1.15, 0.65, 10), hayMat);
      scHat.position.y = 4.6;
      sc.add(pole, cross, shirt, scHead, scHat);
      world.add(sc);
      this.scarecrowPivot = sc;

      // Golden sunset trees & hay
      addTree(-28.5, 4, 1.2, 0x94b830);
      addTree(28.5, 5, 1.15, 0xa8a62d);
      addHayBale(-27, -6, 0.5);
      addHayBale(27.5, -7, -0.3);
    } else if (theme.id === 'kebun_lumpur') {
      addBarn(25, -18.5);
      addWindmill(-25.5, -18.5);
      addTree(-28.5, 6, 1.15, 0x2b6e3f);
      addTree(28.5, 7, 1.15, 0x2b6e3f);

      // Colorful 3D Garden Umbrellas + Warm Hanging Porch Lamps!
      const umbrellaColors = [0xff595e, 0xffca3a, 0x4cc9f0, 0xff922b];
      const umbrellaPos: [number, number][] = [
        [-14, -16.8],
        [13.5, -16.8],
        [-27.5, -5.5],
        [27.5, -5.5],
      ];
      umbrellaPos.forEach(([ux, uz], idx) => {
        const umb = new THREE.Group();
        umb.position.set(ux, 0, uz);
        const uPole = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.12, 3.6, 7), woodMat);
        uPole.position.y = 1.8;
        const canopy = new THREE.Mesh(
          new THREE.ConeGeometry(2.2, 1.0, 8),
          new THREE.MeshStandardMaterial({
            color: umbrellaColors[idx % umbrellaColors.length]!,
            roughness: 0.45,
          }),
        );
        canopy.position.y = 3.55;
        canopy.castShadow = true;
        umb.add(uPole, canopy);
        world.add(umb);
      });

      addLanternPost(-23.8, -14.2, 1.4);
      addLanternPost(23.8, -14.2, 1.4);
      addLanternPost(-23.8, 14.2, 1.2);
      addLanternPost(23.8, 14.2, 1.2);

      // Animated 3D Raindrop Streaks
      const dropGeo = new THREE.CylinderGeometry(0.028, 0.028, 1.25, 4);
      const dropMat = new THREE.MeshBasicMaterial({
        color: 0xd8f3ff,
        transparent: true,
        opacity: 0.46,
      });
      for (let i = 0; i < 85; i += 1) {
        const drop = new THREE.Mesh(dropGeo, dropMat);
        drop.position.set(
          -27 + ((i * 19.7) % 54),
          1 + ((i * 7.3) % 20),
          -17 + ((i * 11.3) % 34),
        );
        drop.rotation.z = 0.14;
        world.add(drop);
        this.raindrops.push({ mesh: drop, speed: 24 + (i % 6) * 2.5 });
      }
    } else if (theme.id === 'ranch_malam') {
      addBarn(24.5, -18.5);
      addWindmill(-25, -18.5);
      addHayBale(-14, -16.8, 0.25);
      addHayBale(14, -16.8, -0.3);
      addTree(-28.5, 4, 1.2, 0x1a3d34);
      addTree(28.5, 5, 1.2, 0x1a3d34);

      // Warm Glowing Lampion Posts encircling the ranch!
      const lanternCoords: [number, number, number][] = [
        [-24.2, -14.4, 2.0],
        [0, -14.8, 1.9],
        [24.2, -14.4, 2.0],
        [-24.2, 14.4, 1.8],
        [0, 14.8, 1.6],
        [24.2, 14.4, 1.8],
      ];
      for (const [lx, lz, lp] of lanternCoords) {
        addLanternPost(lx, lz, lp);
      }

      // Glowing Moon in back sky
      const moon = new THREE.Mesh(
        new THREE.SphereGeometry(2.6, 16, 14),
        new THREE.MeshBasicMaterial({ color: 0xfff3bf }),
      );
      moon.position.set(-16, 22, -38);
      world.add(moon);

      // 3D Glowing Fireflies (Kunang-kunang)!
      const ffGeo = new THREE.SphereGeometry(0.14, 6, 6);
      const ffMat = new THREE.MeshBasicMaterial({ color: 0xd9f99d });
      for (let i = 0; i < 36; i += 1) {
        const m = new THREE.Mesh(ffGeo, ffMat);
        const bx = -22 + ((i * 13.7) % 44);
        const by = 1.1 + (i % 5) * 0.65;
        const bz = -13 + ((i * 9.1) % 26);
        m.position.set(bx, by, bz);
        world.add(m);
        this.fireflies.push({
          mesh: m,
          baseX: bx,
          baseY: by,
          baseZ: bz,
          phase: i * 0.9,
          speed: 1.1 + (i % 4) * 0.35,
          radius: 0.9 + (i % 3) * 0.55,
        });
      }
    }
  }

  private rebuildPens(state: GiringState): void {
    if (!this.pensGroup) return;
    disposeObject3D(this.pensGroup);
    this.pensGroup.clear();
    this.penRigs.clear();

    const woodMat = new THREE.MeshStandardMaterial({ color: 0x8d5524, roughness: 0.8 });

    for (const pen of state.pens) {
      const root = new THREE.Group();
      const pw = pen.w * WORLD_SCALE;
      const pd = pen.h * WORLD_SCALE;
      const cx = wx(pen.x + pen.w * 0.5);
      const cz = wz(pen.y + pen.h * 0.5);
      root.position.set(cx, 0, cz);

      const ownerCol = new THREE.Color(pen.color);

      // Straw interior floor tinted warmly
      const floor = new THREE.Mesh(
        new THREE.BoxGeometry(pw - 0.16, 0.1, pd - 0.16),
        new THREE.MeshStandardMaterial({
          color: new THREE.Color(0xf6e3b4).lerp(ownerCol, 0.16),
          roughness: 0.86,
        }),
      );
      floor.position.y = 0.04;
      floor.receiveShadow = true;
      root.add(floor);

      // Glowing color-coded border mat around pen interior
      const glowMat = new THREE.MeshStandardMaterial({
        color: ownerCol,
        emissive: ownerCol,
        emissiveIntensity: 0.55,
        roughness: 0.3,
      });

      const railMat = new THREE.MeshStandardMaterial({
        color: ownerCol,
        roughness: 0.42,
      });

      const gateW = pen.gateWidth * WORLD_SCALE;
      const halfW = pw * 0.5;
      const halfD = pd * 0.5;

      // Helper to build a fence wall segment between (ax, az) and (bx, bz)
      const addFenceSegment = (ax: number, az: number, bx: number, bz: number) => {
        const dx = bx - ax;
        const dz = bz - az;
        const len = Math.hypot(dx, dz);
        if (len < 0.18) return;
        const midX = (ax + bx) * 0.5;
        const midZ = (az + bz) * 0.5;
        const ang = Math.atan2(dx, dz);

        const segGroup = new THREE.Group();
        segGroup.position.set(midX, 0, midZ);
        segGroup.rotation.y = ang;

        const lowerRail = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.16, len), woodMat);
        lowerRail.position.y = 0.36;
        lowerRail.castShadow = true;
        const upperRail = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.18, len), railMat);
        upperRail.position.y = 0.84;
        upperRail.castShadow = true;
        const glowStrip = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.06, len), glowMat);
        glowStrip.position.y = 0.1;

        segGroup.add(lowerRail, upperRail, glowStrip);
        root.add(segGroup);
      };

      // Corner posts
      for (const [px, pz] of [
        [-halfW, -halfD],
        [halfW, -halfD],
        [-halfW, halfD],
        [halfW, halfD],
      ]) {
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.28, 1.28, 0.28), woodMat);
        post.position.set(px!, 0.64, pz!);
        post.castShadow = true;
        const cap = new THREE.Mesh(new THREE.SphereGeometry(0.19, 8, 8), glowMat);
        cap.position.set(px!, 1.32, pz!);
        root.add(post, cap);
      }

      // Build 4 walls with gap on gateSide
      const halfGate = Math.min(gateW * 0.5, (pen.gateSide === 'left' || pen.gateSide === 'right' ? halfD : halfW) - 0.35);

      if (pen.gateSide === 'right') {
        addFenceSegment(-halfW, -halfD, -halfW, halfD);
        addFenceSegment(-halfW, -halfD, halfW, -halfD);
        addFenceSegment(-halfW, halfD, halfW, halfD);
        addFenceSegment(halfW, -halfD, halfW, -halfGate);
        addFenceSegment(halfW, halfGate, halfW, halfD);
      } else if (pen.gateSide === 'left') {
        addFenceSegment(halfW, -halfD, halfW, halfD);
        addFenceSegment(-halfW, -halfD, halfW, -halfD);
        addFenceSegment(-halfW, halfD, halfW, halfD);
        addFenceSegment(-halfW, -halfD, -halfW, -halfGate);
        addFenceSegment(-halfW, halfGate, -halfW, halfD);
      } else if (pen.gateSide === 'bottom') {
        addFenceSegment(-halfW, -halfD, halfW, -halfD);
        addFenceSegment(-halfW, -halfD, -halfW, halfD);
        addFenceSegment(halfW, -halfD, halfW, halfD);
        addFenceSegment(-halfW, halfD, -halfGate, halfD);
        addFenceSegment(halfGate, halfD, halfW, halfD);
      } else {
        // top
        addFenceSegment(-halfW, halfD, halfW, halfD);
        addFenceSegment(-halfW, -halfD, -halfW, halfD);
        addFenceSegment(halfW, -halfD, halfW, halfD);
        addFenceSegment(-halfW, -halfD, -halfGate, -halfD);
        addFenceSegment(halfGate, -halfD, halfW, -halfD);
      }

      // Animated swinging 3D gate flap + glowing green threshold bar + entry chevron!
      const gatePivot = new THREE.Group();
      const gateSpan = halfGate * 2;
      const gatePanel = new THREE.Mesh(
        new THREE.BoxGeometry(gateSpan * 0.88, 0.62, 0.12),
        new THREE.MeshStandardMaterial({
          color: 0x48bb78,
          emissive: 0x1b5e38,
          roughness: 0.4,
        }),
      );
      gatePanel.position.set(gateSpan * 0.44, 0.46, 0);
      gatePanel.castShadow = true;
      gatePivot.add(gatePanel);

      let gateBaseAngle = 0;
      let openSign = 1;
      const gateInfo = getPenGateInfo(pen);

      if (pen.gateSide === 'right') {
        gatePivot.position.set(halfW, 0, -halfGate);
        gateBaseAngle = -Math.PI / 2;
        openSign = -1; // swings inward (-X)
      } else if (pen.gateSide === 'left') {
        gatePivot.position.set(-halfW, 0, -halfGate);
        gateBaseAngle = -Math.PI / 2;
        openSign = 1; // swings inward (+X)
      } else if (pen.gateSide === 'bottom') {
        gatePivot.position.set(-halfGate, 0, halfD);
        gateBaseAngle = 0;
        openSign = 1; // swings inward (-Z)
      } else {
        gatePivot.position.set(-halfGate, 0, -halfD);
        gateBaseAngle = 0;
        openSign = -1; // swings inward (+Z)
      }
      gatePivot.rotation.y = gateBaseAngle;
      root.add(gatePivot);

      // Glowing green ground chevron pointing INTO the pen
      const arrow = new THREE.Mesh(
        new THREE.ConeGeometry(0.45, 0.88, 3),
        new THREE.MeshBasicMaterial({ color: 0x51cf66 }),
      );
      arrow.rotation.x = Math.PI / 2;
      arrow.position.set(
        (gateInfo.cx - (pen.x + pen.w * 0.5)) * WORLD_SCALE - gateInfo.nx * 0.9,
        0.12,
        (gateInfo.cy - (pen.y + pen.h * 0.5)) * WORLD_SCALE - gateInfo.ny * 0.9,
      );
      arrow.rotation.z = -Math.atan2(gateInfo.nx, gateInfo.ny);
      root.add(arrow);

      // 3D Scoreboard Signpost mounted at the back edge of the pen!
      const signCanvas = document.createElement('canvas');
      signCanvas.width = 256;
      signCanvas.height = 128;
      const label = state.mode === 'kerja-bareng' ? 'KANDANG TIM' : pen.ownerName;
      const countText =
        state.mode === 'kerja-bareng' ? `🦆 ${pen.duckCount}/${state.coopGoal}` : `🦆 ${pen.duckCount}`;
      drawPenSignboard(signCanvas, label, countText, pen.color);
      const signTex = new THREE.CanvasTexture(signCanvas);
      signTex.colorSpace = THREE.SRGBColorSpace;

      const signGroup = new THREE.Group();
      const signPost = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.12, 2.6, 7), woodMat);
      signPost.position.y = 1.3;
      const signBoard = new THREE.Mesh(
        new THREE.BoxGeometry(3.4, 1.7, 0.18),
        new THREE.MeshStandardMaterial({ color: 0x5c3a21, roughness: 0.7 }),
      );
      signBoard.position.y = 2.65;
      signBoard.castShadow = true;
      const signFace = new THREE.Mesh(
        new THREE.PlaneGeometry(3.26, 1.58),
        new THREE.MeshBasicMaterial({ map: signTex }),
      );
      signFace.position.set(0, 2.65, 0.11);
      signGroup.add(signPost, signBoard, signFace);

      // Place scoreboard clearly on top edge of pen facing camera
      signGroup.position.set(0, 0, -halfD - 0.12);
      signGroup.rotation.x = -0.28;
      root.add(signGroup);

      this.pensGroup.add(root);
      this.penRigs.set(pen.id, {
        id: pen.id,
        root,
        gatePivot,
        signCanvas,
        signTex,
        lastCount: pen.duckCount,
        lastLabel: countText,
        gateBaseAngle,
        openSign,
      });
    }
  }

  private ensurePredatorVisuals(): void {
    if (!this.entitiesGroup) return;
    if (!this.aiCatVisual) {
      this.aiCatVisual = createCatVisualModel();
      this.aiCatVisual.group.scale.setScalar(1.25);
      this.aiCatVisual.group.visible = false;
      this.entitiesGroup.add(this.aiCatVisual.group);
    }
    if (!this.aiWolfVisual) {
      this.aiWolfVisual = createWolfVisualModel();
      this.aiWolfVisual.group.scale.setScalar(1.18);
      this.aiWolfVisual.group.visible = false;
      this.entitiesGroup.add(this.aiWolfVisual.group);
    }
    if (!this.telegraphBeacon) {
      const beacon = new THREE.Group();
      const beam = new THREE.Mesh(
        new THREE.CylinderGeometry(0.45, 1.05, 5.5, 12, 1, true),
        new THREE.MeshBasicMaterial({
          color: 0xff3b30,
          transparent: true,
          opacity: 0.42,
          side: THREE.DoubleSide,
        }),
      );
      beam.position.y = 2.75;
      const ring = new THREE.Mesh(
        new THREE.RingGeometry(1.1, 1.65, 24),
        new THREE.MeshBasicMaterial({
          color: 0xfcd03d,
          transparent: true,
          opacity: 0.85,
          side: THREE.DoubleSide,
        }),
      );
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = 0.09;
      beacon.add(beam, ring);
      beacon.visible = false;
      this.entitiesGroup.add(beacon);
      this.telegraphBeacon = beacon;
    }
  }

  stepVisuals(state: GiringState, dt: number): void {
    this.animTime += dt;
    if (dt > 0.0001) {
      this.frameMsSmoothed = this.frameMsSmoothed * 0.9 + dt * 1000 * 0.1;
    }
    this.flockMsSmoothed = this.flockMsSmoothed * 0.85 + state.lastFlockUpdateMs * 0.15;

    if (this.bannerTimer > 0) this.bannerTimer = Math.max(0, this.bannerTimer - dt);
    if (this.shakeTime > 0) {
      this.shakeTime = Math.max(0, this.shakeTime - dt);
      if (this.shakeTime === 0) this.shakeMag = 0;
    }

    // Step 3D pulse rings
    for (let i = this.pulseRings.length - 1; i >= 0; i -= 1) {
      const r = this.pulseRings[i]!;
      r.age += dt;
      if (r.age >= r.life) {
        this.fxGroup?.remove(r.mesh);
        r.mesh.geometry.dispose();
        (r.mesh.material as THREE.Material).dispose();
        this.pulseRings.splice(i, 1);
        continue;
      }
      const t = r.age / r.life;
      r.mesh.scale.setScalar(0.5 + t * r.maxRadius);
      (r.mesh.material as THREE.MeshBasicMaterial).opacity = Math.max(0, (1 - t) * 0.88);
    }

    // Step 3D particles
    for (let i = this.particles.length - 1; i >= 0; i -= 1) {
      const p = this.particles[i]!;
      p.age += dt;
      if (p.age >= p.life) {
        this.fxGroup?.remove(p.mesh);
        this.particles.splice(i, 1);
        continue;
      }
      p.vy -= p.gravity * dt;
      p.mesh.position.x += p.vx * dt;
      p.mesh.position.y = Math.max(0.08, p.mesh.position.y + p.vy * dt);
      p.mesh.position.z += p.vz * dt;
      p.mesh.rotation.x += p.spin * dt;
      p.mesh.rotation.y += p.spin * dt;
      const t = p.age / p.life;
      p.mesh.scale.setScalar(Math.max(0.05, p.startScale * (1 - t)));
    }

    // Step floating screen bubbles
    for (let i = this.bubbles.length - 1; i >= 0; i -= 1) {
      this.bubbles[i]!.age += dt;
      this.bubbles[i]!.zHeight += dt * 1.45;
      if (this.bubbles[i]!.age >= this.bubbles[i]!.life) {
        this.bubbles.splice(i, 1);
      }
    }

    this.hudSyncTimer += dt;
    if (this.hudSyncTimer >= 0.08) {
      this.hudSyncTimer = 0;
      this.syncDomHud(state);
    }
  }

  render(state: GiringState, reduceMotion: boolean): void {
    if (!this.renderer || !this.scene || !this.camera) return;

    // 1. Build or switch 3D farm diorama when farm theme changes
    if (this.builtFarmId !== state.farm) {
      this.buildFarmWorld(state.farm);
    }

    // 2. Build or rebuild 3D glowing pens when layout changes
    const penKey = state.pens.map((p) => `${p.id}:${p.x}:${p.y}:${p.w}:${p.h}`).join('|');
    if (this.builtPenKey !== penKey) {
      this.builtPenKey = penKey;
      this.rebuildPens(state);
    }

    this.ensurePredatorVisuals();

    // 3. Animate environment props (windmill, scarecrow, pond ripples, rain, fireflies)
    this.animateEnvironment(reduceMotion);

    // 4. Sync Pens (gates swinging open + live scoreboard CanvasTexture)
    this.syncPens(state, reduceMotion);

    // 5. Sync Ducks 3D
    this.syncDucks(state, reduceMotion);

    // 6. Sync Herder / Si Kucing Players 3D
    this.syncPlayers(state, reduceMotion);

    // 7. Sync AI Predators 3D
    this.syncPredators(state, reduceMotion);

    // 8. Sync Pickups, Jagung Zones, & Temporary Fences 3D
    this.syncPickupsAndEffects(state, reduceMotion);

    // 9. Update Dynamic 3/4 Camera
    this.updateCamera(state, reduceMotion);

    // 10. Render WebGL Frame
    this.renderer.render(this.scene, this.camera);

    // 11. Project crisp HTML overlays (player nameplates, speech bubbles, predator warning)
    this.syncProjectedLabels(state);
  }

  private animateEnvironment(reduceMotion: boolean): void {
    const t = this.animTime;
    if (this.windmillBlades && !reduceMotion) {
      this.windmillBlades.rotation.z = -t * 0.85;
    }
    if (this.scarecrowPivot && !reduceMotion) {
      this.scarecrowPivot.rotation.z = Math.sin(t * 1.4) * 0.06;
    }
    if (this.pondMesh && !reduceMotion) {
      this.pondMesh.rotation.y = Math.sin(t * 0.35) * 0.04;
    }

    // Raindrops falling
    for (const rd of this.raindrops) {
      if (reduceMotion) break;
      rd.mesh.position.y -= rd.speed * 0.016;
      rd.mesh.position.x -= rd.speed * 0.0022;
      if (rd.mesh.position.y < 0.2) {
        rd.mesh.position.y = 19 + Math.random() * 4;
        rd.mesh.position.x = -27 + Math.random() * 54;
      }
    }

    // Fireflies glowing & drifting
    for (const ff of this.fireflies) {
      if (reduceMotion) {
        ff.mesh.scale.setScalar(1);
        continue;
      }
      const a = t * ff.speed + ff.phase;
      ff.mesh.position.set(
        ff.baseX + Math.cos(a) * ff.radius,
        ff.baseY + Math.sin(a * 1.7) * 0.45,
        ff.baseZ + Math.sin(a * 0.8) * ff.radius,
      );
      const pulse = 0.55 + Math.sin(a * 2.6) * 0.45;
      ff.mesh.scale.setScalar(0.55 + pulse * 0.75);
    }
  }

  private syncPens(state: GiringState, reduceMotion: boolean): void {
    for (const pen of state.pens) {
      const rig = this.penRigs.get(pen.id);
      if (!rig) continue;

      // Animate swinging gate open when duck enters!
      const openFrac = reduceMotion ? 0 : Math.min(1, pen.gateOpenSec / 0.45);
      const targetAngle = rig.gateBaseAngle + rig.openSign * openFrac * 1.25;
      rig.gatePivot.rotation.y += (targetAngle - rig.gatePivot.rotation.y) * 0.25;

      // Refresh scoreboard texture only when count changes
      const countText =
        state.mode === 'kerja-bareng'
          ? `🦆 ${pen.duckCount}/${state.coopGoal}`
          : `🦆 ${pen.duckCount}`;
      if (rig.lastCount !== pen.duckCount || rig.lastLabel !== countText) {
        rig.lastCount = pen.duckCount;
        rig.lastLabel = countText;
        const label = state.mode === 'kerja-bareng' ? 'KANDANG TIM' : pen.ownerName;
        drawPenSignboard(rig.signCanvas, label, countText, pen.color);
        rig.signTex.needsUpdate = true;
      }
    }
  }

  private syncDucks(state: GiringState, reduceMotion: boolean): void {
    if (!this.entitiesGroup) return;
    const seen = new Set<number>();

    for (const duck of state.ducks) {
      seen.add(duck.id);
      let rig = this.duckRigs.get(duck.id);
      if (!rig) {
        rig = createDuckRig(duck.variant);
        this.entitiesGroup.add(rig.root);
        this.duckRigs.set(duck.id, rig);
      }

      if (duck.carriedOff) {
        rig.root.visible = false;
        continue;
      }
      rig.root.visible = true;

      const speed = Math.hypot(duck.vx, duck.vy);
      const isPanicking = duck.panicSec > 0 || duck.grabbed;

      // Position + joyful hop on pen entry or subtle waddle bounce
      let yPos = duck.grabbed ? 1.15 : 0;
      if (!reduceMotion) {
        if (duck.celebrateSec > 0) {
          const hop = Math.sin(duck.celebrateSec * Math.PI * 3.5);
          yPos += Math.abs(hop) * 1.15;
        } else if (speed > 20) {
          yPos += Math.abs(Math.sin(this.animTime * 14 + duck.id * 1.7)) * 0.14;
        }
      }

      rig.root.position.set(wx(duck.x), yPos, wz(duck.y));

      // Face heading smoothly
      if (speed > 4) {
        const targetYaw = Math.atan2(duck.vx, duck.vy);
        rig.root.rotation.y = targetYaw;
      }

      // Waddle roll & joyful spin
      if (!reduceMotion) {
        const waddleAmp = speed > 22 ? 0.18 : 0.05;
        rig.bodyGroup.rotation.z = Math.sin(this.animTime * 15 + duck.id * 1.9) * waddleAmp;
        if (duck.celebrateSec > 0) {
          rig.bodyGroup.rotation.y = duck.celebrateSec * 8.5;
        } else {
          rig.bodyGroup.rotation.y = 0;
        }
      }

      // Wing flapping when panicked or running fast!
      if (!reduceMotion && (isPanicking || speed > 105 || duck.celebrateSec > 0)) {
        const flapSpeed = isPanicking ? 32 : 18;
        const flapAmp = isPanicking ? 1.05 : 0.52;
        const flap = Math.sin(this.animTime * flapSpeed + duck.id) * flapAmp;
        rig.leftWing.rotation.z = Math.max(-0.2, flap + 0.35);
        rig.rightWing.rotation.z = -Math.max(-0.2, flap + 0.35);
      } else {
        rig.leftWing.rotation.z = 0.08;
        rig.rightWing.rotation.z = -0.08;
      }

      if (rig.crown && !reduceMotion) {
        rig.crown.rotation.y = this.animTime * 2.5;
      }

      // Occasional "KWEK!" speech bubble on startled duck
      if (
        isPanicking &&
        !duck.grabbed &&
        this.animTime - this.lastDuckQuackBubbleAt > 0.72 &&
        this.bubbles.length < 10
      ) {
        this.lastDuckQuackBubbleAt = this.animTime;
        this.spawnBubble(
          duck.x,
          duck.y,
          duck.variant === 'golden' ? 'KWEK! ✨' : 'KWEK!',
          '#FFF9DB',
          1.7,
        );
      }
    }

    for (const [id, rig] of this.duckRigs) {
      if (!seen.has(id)) {
        this.entitiesGroup.remove(rig.root);
        disposeObject3D(rig.root);
        this.duckRigs.delete(id);
      }
    }
  }

  private syncPlayers(state: GiringState, reduceMotion: boolean): void {
    if (!this.entitiesGroup) return;
    const seen = new Set<string>();

    for (const pl of state.players) {
      seen.add(pl.playerId);
      let rig = this.playerRigs.get(pl.playerId);
      if (!rig) {
        rig = createPlayerRig(pl.color);
        this.entitiesGroup.add(rig.root);
        this.playerRigs.set(pl.playerId, rig);
      }

      rig.herderGroup.visible = !pl.isCat;
      rig.catGroup.visible = pl.isCat;

      rig.root.position.set(wx(pl.x), 0, wz(pl.y));
      const yaw = Math.atan2(pl.facingX, pl.facingY);
      rig.bodyPivot.rotation.y = yaw;

      // Update dynamic 6-expression CanvasTexture face when mood changes
      if (rig.lastMood !== pl.mood) {
        rig.lastMood = pl.mood;
        drawHerderFace(rig.faceCanvas, pl.mood);
        rig.faceTex.needsUpdate = true;
      }

      // Run bounce, limb swing, cat tail swish, and dust particles
      const speed = Math.hypot(pl.vx, pl.vy);
      if (speed > 18 && !reduceMotion) {
        rig.walkPhase += 0.24 * (speed / 220);
        rig.bodyPivot.position.y = Math.abs(Math.sin(rig.walkPhase * 2)) * 0.2;
        const swing = Math.sin(rig.walkPhase * 2) * 0.65;
        rig.leftArm.rotation.x = swing;
        rig.rightArm.rotation.x = -swing;
        rig.leftFoot.position.z = -swing * 0.3;
        rig.rightFoot.position.z = swing * 0.3;

        rig.dustTimer += 0.016;
        const dustInterval = pl.speedBoostSec > 0 || pl.dashActiveSec > 0 ? 0.055 : 0.14;
        if (rig.dustTimer >= dustInterval) {
          rig.dustTimer = 0;
          this.spawnDustPuff(
            wx(pl.x),
            wz(pl.y),
            pl.speedBoostSec > 0 ? 0x90e0ef : 0xe9ddc2,
          );
        }
      } else {
        rig.bodyPivot.position.y = 0;
        rig.leftArm.rotation.x *= 0.8;
        rig.rightArm.rotation.x *= 0.8;
      }

      if (pl.isCat && !reduceMotion) {
        rig.catTail.rotation.y = Math.sin(this.animTime * 9 + pl.x * 0.05) * 0.55;
      }

      // Speed boost ring
      rig.boostRing.visible = pl.speedBoostSec > 0;
      if (rig.boostRing.visible && !reduceMotion) {
        rig.boostRing.rotation.z = this.animTime * 4;
      }

      // Active KWEK / TERKAM ground aura
      rig.kwekAura.visible = pl.kwekActiveSec > 0;
      if (rig.kwekAura.visible) {
        const rad = (pl.isCat ? state.config.catScareRadius : state.config.kwekRadius) * WORLD_SCALE;
        rig.kwekAura.scale.setScalar(rad);
        (rig.kwekAura.material as THREE.MeshBasicMaterial).color.setHex(
          pl.isCat ? 0xff6b4a : 0xfcd03d,
        );
      }
    }

    for (const [id, rig] of this.playerRigs) {
      if (!seen.has(id)) {
        this.entitiesGroup.remove(rig.root);
        disposeObject3D(rig.root);
        this.playerRigs.delete(id);
      }
    }
  }

  private syncPredators(state: GiringState, reduceMotion: boolean): void {
    const pred = state.predator;
    if (!this.aiCatVisual || !this.aiWolfVisual || !this.telegraphBeacon) return;

    if (pred.state === 'idle') {
      this.aiCatVisual.group.visible = false;
      this.aiWolfVisual.group.visible = false;
      this.telegraphBeacon.visible = false;
      return;
    }

    if (pred.state === 'telegraph') {
      this.aiCatVisual.group.visible = false;
      this.aiWolfVisual.group.visible = false;
      this.telegraphBeacon.visible = true;
      const cx = Math.max(40, Math.min(state.config.worldWidth - 40, pred.x));
      const cy = Math.max(40, Math.min(state.config.worldHeight - 40, pred.y));
      this.telegraphBeacon.position.set(wx(cx), 0, wz(cy));
      const pulse = reduceMotion ? 1 : 0.85 + Math.sin(this.animTime * 14) * 0.22;
      this.telegraphBeacon.scale.set(pulse, 1, pulse);
      return;
    }

    this.telegraphBeacon.visible = false;
    const yaw = Math.hypot(pred.vx, pred.vy) > 4 ? Math.atan2(pred.vx, pred.vy) : 0;
    const bounce = reduceMotion ? 0 : Math.abs(Math.sin(this.animTime * 14)) * 0.22;

    if (pred.kind === 'kucing') {
      this.aiWolfVisual.group.visible = false;
      this.aiCatVisual.group.visible = true;
      this.aiCatVisual.group.position.set(wx(pred.x), bounce, wz(pred.y));
      this.aiCatVisual.group.rotation.y = yaw;
      if (!reduceMotion) {
        this.aiCatVisual.tailPivot.rotation.y = Math.sin(this.animTime * 11) * 0.65;
      }
    } else {
      this.aiCatVisual.group.visible = false;
      this.aiWolfVisual.group.visible = true;
      this.aiWolfVisual.group.position.set(wx(pred.x), bounce, wz(pred.y));
      this.aiWolfVisual.group.rotation.y = yaw;
      if (!reduceMotion) {
        this.aiWolfVisual.tailPivot.rotation.y = Math.sin(this.animTime * 9) * 0.4;
        const dp = 0.92 + Math.sin(this.animTime * 12) * 0.14;
        this.aiWolfVisual.dangerRing.scale.setScalar(dp);
      }

      // Dramatic glowing red eyes in Ranch Malam!
      const isNight = GIRING_FARMS[state.farm]?.isNight ?? false;
      this.aiWolfVisual.eyeLight.intensity = isNight ? 3.2 : 1.3;

      // Golden rescue ring during grab rescue window!
      const canRescue =
        pred.state === 'grab' && pred.grabElapsedSec <= state.config.wolfRescueWindowSec;
      this.aiWolfVisual.rescueRing.visible = canRescue;
      if (canRescue && !reduceMotion) {
        this.aiWolfVisual.rescueRing.rotation.z = this.animTime * 3.5;
      }
    }
  }

  private syncPickupsAndEffects(state: GiringState, reduceMotion: boolean): void {
    if (!this.entitiesGroup) return;

    // 1. Floating rotating 3D Pickups
    const seenPickups = new Set<number>();
    for (const pk of state.pickups) {
      seenPickups.add(pk.id);
      let rig = this.pickupRigs.get(pk.id);
      if (!rig) {
        rig = createPickupRig(pk.id, pk.kind);
        this.entitiesGroup.add(rig.root);
        this.pickupRigs.set(pk.id, rig);
      }
      rig.root.position.set(wx(pk.x), 0, wz(pk.y));
      if (!reduceMotion) {
        rig.itemGroup.position.y = 0.95 + Math.sin(this.animTime * 4.2 + pk.id) * 0.22;
        rig.itemGroup.rotation.y = this.animTime * 2.2 + pk.id;
      }
    }
    for (const [id, rig] of this.pickupRigs) {
      if (!seenPickups.has(id)) {
        this.entitiesGroup.remove(rig.root);
        disposeObject3D(rig.root);
        this.pickupRigs.delete(id);
      }
    }

    // 2. Active Jagung Attraction Zones
    while (this.jagungRigs.length < state.jagungEffects.length) {
      const root = new THREE.Group();
      const ring = new THREE.Mesh(
        new THREE.RingGeometry(0.92, 1.0, 32),
        new THREE.MeshBasicMaterial({
          color: 0xfcd03d,
          transparent: true,
          opacity: 0.72,
          side: THREE.DoubleSide,
        }),
      );
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = 0.08;
      root.add(ring);

      const kernelMat = new THREE.MeshStandardMaterial({
        color: 0xffd23f,
        emissive: 0x664400,
        roughness: 0.35,
      });
      for (let k = 0; k < 7; k += 1) {
        const ang = (k / 7) * Math.PI * 2;
        const r = k === 0 ? 0 : 0.42;
        const kernel = new THREE.Mesh(new THREE.SphereGeometry(0.16, 7, 7), kernelMat);
        kernel.position.set(Math.cos(ang) * r, 0.16, Math.sin(ang) * r);
        root.add(kernel);
      }
      this.entitiesGroup.add(root);
      this.jagungRigs.push({ root, ring });
    }
    for (let i = 0; i < this.jagungRigs.length; i += 1) {
      const rig = this.jagungRigs[i]!;
      const eff = state.jagungEffects[i];
      if (!eff) {
        rig.root.visible = false;
        continue;
      }
      rig.root.visible = true;
      rig.root.position.set(wx(eff.x), 0, wz(eff.y));
      const rad = eff.radius * WORLD_SCALE;
      const pulse = reduceMotion ? 1 : 0.96 + Math.sin(this.animTime * 8) * 0.05;
      rig.ring.scale.setScalar(rad * pulse);
    }

    // 3. Temporary Pagar 3D Barricade Fences
    const seenFences = new Set<number>();
    for (const f of state.tempFences) {
      seenFences.add(f.id);
      let rig = this.fenceRigs.get(f.id);
      if (!rig) {
        const root = new THREE.Group();
        const x1 = wx(f.x1);
        const z1 = wz(f.y1);
        const x2 = wx(f.x2);
        const z2 = wz(f.y2);
        const len = Math.max(0.5, Math.hypot(x2 - x1, z2 - z1));
        root.position.set((x1 + x2) * 0.5, 0, (z1 + z2) * 0.5);
        root.rotation.y = Math.atan2(x2 - x1, z2 - z1);

        const woodMat = new THREE.MeshStandardMaterial({ color: 0x9c6644, roughness: 0.78 });
        const stripeMat = new THREE.MeshStandardMaterial({
          color: new THREE.Color(f.color),
          roughness: 0.4,
        });
        const railTop = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.24, len), stripeMat);
        railTop.position.y = 0.85;
        railTop.castShadow = true;
        const railBot = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.2, len), woodMat);
        railBot.position.y = 0.4;
        root.add(railTop, railBot);

        for (const pz of [-len * 0.48, 0, len * 0.48]) {
          const post = new THREE.Mesh(new THREE.BoxGeometry(0.28, 1.25, 0.28), woodMat);
          post.position.set(0, 0.62, pz);
          post.castShadow = true;
          root.add(post);
        }
        this.entitiesGroup.add(root);
        rig = { id: f.id, root };
        this.fenceRigs.set(f.id, rig);
      }
      // Subtle shrink warning in last 0.6s
      const scaleY = f.remainingSec < 0.6 ? Math.max(0.1, f.remainingSec / 0.6) : 1;
      rig.root.scale.y = scaleY;
    }
    for (const [id, rig] of this.fenceRigs) {
      if (!seenFences.has(id)) {
        this.entitiesGroup.remove(rig.root);
        disposeObject3D(rig.root);
        this.fenceRigs.delete(id);
      }
    }
  }

  private updateCamera(state: GiringState, reduceMotion: boolean): void {
    if (!this.camera) return;
    const aspect = this.width / Math.max(1, this.height);
    // Keep full 48x28 farm + all pens comfortably framed on any screen aspect
    const aspectScale = Math.max(1.0, 1.66 / Math.max(0.85, aspect));

    // Gentle camera tracking bias toward center of action (subtle so pens never clip)
    let focusX = 0;
    let focusZ = 0;
    if (state.players.length > 0 && !reduceMotion) {
      for (const p of state.players) {
        focusX += wx(p.x);
        focusZ += wz(p.y);
      }
      focusX = (focusX / state.players.length) * 0.08;
      focusZ = (focusZ / state.players.length) * 0.08;
    }

    let shakeX = 0;
    let shakeY = 0;
    if (this.shakeTime > 0 && !reduceMotion) {
      shakeX = (Math.random() - 0.5) * this.shakeMag;
      shakeY = (Math.random() - 0.5) * this.shakeMag;
    }

    const swayX = reduceMotion ? 0 : Math.sin(this.animTime * 0.35) * 0.35;
    this.camera.position.set(
      focusX + swayX + shakeX,
      34.5 * aspectScale + shakeY,
      33.5 * aspectScale + focusZ * 0.5,
    );
    this.camera.lookAt(focusX * 0.65, -0.4, 0.9 + focusZ * 0.55);
  }

  private projectToScreen(x3d: number, y3d: number, z3d: number): { sx: number; sy: number; visible: boolean } {
    if (!this.camera) return { sx: 0, sy: 0, visible: false };
    this.tmpVec3.set(x3d, y3d, z3d).project(this.camera);
    const visible = this.tmpVec3.z >= -1 && this.tmpVec3.z <= 1;
    const sx = (this.tmpVec3.x * 0.5 + 0.5) * this.width;
    const sy = (-this.tmpVec3.y * 0.5 + 0.5) * this.height;
    return { sx, sy, visible };
  }

  private syncProjectedLabels(state: GiringState): void {
    if (!this.labelsLayer || !this.camera) return;

    const parts: string[] = [];

    // 1. Player Nameplates + Dynamic Speech Bubbles!
    for (const pl of state.players) {
      const pPos = this.projectToScreen(wx(pl.x), pl.isCat ? 1.85 : 2.55, wz(pl.y));
      if (!pPos.visible) continue;
      const pillBg = pl.isCat ? '#FF9F1C' : pl.color;
      parts.push(
        `<div style="position:absolute;left:${pPos.sx.toFixed(1)}px;top:${pPos.sy.toFixed(1)}px;transform:translate(-50%,-50%)" class="flex flex-col items-center gap-0.5">`,
      );
      if (pl.speechText && pl.speechTimerSec > 0) {
        parts.push(
          `<div class="bg-white text-[#1A1A1A] border-[2.5px] border-[#1A1A1A] shadow-[2px_2px_0px_#1A1A1A] rounded-full px-2.5 py-0.5 text-[11px] font-black whitespace-nowrap">${escapeHtml(pl.speechText)}</div>`,
        );
      }
      parts.push(
        `<div style="background:${escapeHtml(pillBg)}" class="text-[#1A1A1A] border-[2px] border-[#1A1A1A] shadow-[2px_2px_0px_#1A1A1A] rounded-full px-2 py-0.5 text-[11px] font-extrabold leading-none whitespace-nowrap">${pl.isCat ? '🐈 ' : ''}${escapeHtml(pl.name.slice(0, 10))}</div>`,
      );
      parts.push('</div>');
    }

    // 2. Predator Telegraph / Rescue / Tired Badges
    const pred = state.predator;
    if (pred.state === 'telegraph') {
      const cx = Math.max(90, Math.min(state.config.worldWidth - 90, pred.x));
      const cy = Math.max(60, Math.min(state.config.worldHeight - 60, pred.y));
      const pos = this.projectToScreen(wx(cx), 2.8, wz(cy));
      if (pos.visible) {
        const label =
          pred.kind === 'serigala'
            ? `🐺 AWAS SERIGALA! (${pred.stateTimerSec.toFixed(1)}d)`
            : `🐈 KUCING OYEN! (${pred.stateTimerSec.toFixed(1)}d)`;
        parts.push(
          `<div style="position:absolute;left:${pos.sx.toFixed(1)}px;top:${pos.sy.toFixed(1)}px;transform:translate(-50%,-50%)" class="bg-[#BA1A1A] text-white border-[3px] border-[#1A1A1A] shadow-[4px_4px_0px_#1A1A1A] rounded-full px-3.5 py-1 text-xs font-black whitespace-nowrap animate-pulse">${escapeHtml(label)}</div>`,
        );
      }
    } else if (pred.state === 'grab' && pred.grabElapsedSec <= state.config.wolfRescueWindowSec) {
      const pos = this.projectToScreen(wx(pred.x), 2.9, wz(pred.y));
      if (pos.visible) {
        const left = Math.max(0, state.config.wolfRescueWindowSec - pred.grabElapsedSec);
        parts.push(
          `<div style="position:absolute;left:${pos.sx.toFixed(1)}px;top:${pos.sy.toFixed(1)}px;transform:translate(-50%,-50%)" class="bg-[#FCD03D] text-[#1A1A1A] border-[2.5px] border-[#1A1A1A] shadow-[3px_3px_0px_#1A1A1A] rounded-full px-3 py-0.5 text-xs font-black whitespace-nowrap">🛡️ SELAMATKAN! ${left.toFixed(1)}d</div>`,
        );
      }
    } else if (pred.state === 'tired') {
      const pos = this.projectToScreen(wx(pred.x), 2.4, wz(pred.y));
      if (pos.visible) {
        parts.push(
          `<div style="position:absolute;left:${pos.sx.toFixed(1)}px;top:${pos.sy.toFixed(1)}px;transform:translate(-50%,-50%)" class="bg-white text-[#1A1A1A] border-[2px] border-[#1A1A1A] rounded-full px-2.5 py-0.5 text-[11px] font-black whitespace-nowrap">😮‍💨 CAPEK</div>`,
        );
      }
    }

    // 3. Floating World Bubbles ("KWEK!", "+2 EMAS!", etc.)
    for (const b of this.bubbles) {
      const pos = this.projectToScreen(wx(b.x), b.zHeight, wz(b.y));
      if (!pos.visible) continue;
      const alpha = Math.max(0, Math.min(1, 1 - b.age / b.life));
      parts.push(
        `<div style="position:absolute;left:${pos.sx.toFixed(1)}px;top:${pos.sy.toFixed(1)}px;transform:translate(-50%,-50%);opacity:${alpha.toFixed(2)};background:${escapeHtml(b.bg)}" class="text-[#1A1A1A] border-[2px] border-[#1A1A1A] shadow-[2px_2px_0px_#1A1A1A] rounded-full px-2.5 py-0.5 text-[11px] font-black whitespace-nowrap">${escapeHtml(b.text)}</div>`,
      );
    }

    this.labelsLayer.innerHTML = parts.join('');
  }

  private syncDomHud(state: GiringState): void {
    if (this.hudFarmEl) {
      const theme = GIRING_FARMS[state.farm] ?? GIRING_FARMS.padang_pagi;
      this.hudFarmEl.textContent = theme.badge;
    }

    if (this.hudRoundEl) {
      const modeTag =
        state.mode === 'kerja-bareng'
          ? 'Kerja Bareng'
          : state.mode === 'si-kucing'
            ? 'Si Kucing'
            : 'Rebutan';
      this.hudRoundEl.textContent = `RONDE ${state.round}/${state.totalRounds} · ${modeTag}`;
    }

    if (this.hudScoresEl) {
      if (state.mode === 'kerja-bareng') {
        const penned = state.pens[0]?.duckCount ?? 0;
        const stars = computeCoopStars(penned, state.coopGoal);
        this.hudScoresEl.innerHTML = `
          <div class="bg-[#FCD03D] border-[3px] border-[#1A1A1A] shadow-[3px_3px_0px_#1A1A1A] rounded-full px-4 py-1 flex items-center gap-2 font-extrabold text-sm">
            <span>🤝 KANDANG TIM: ${penned}/${state.coopGoal} 🦆</span>
            <span class="bg-white border-[2px] border-[#1A1A1A] rounded-full px-2 py-0.5 text-xs">${'★'.repeat(stars)}${'☆'.repeat(3 - stars)}</span>
          </div>
        `;
      } else {
        const maxScore = Math.max(...state.players.map((p) => p.roundScore), 0);
        this.hudScoresEl.innerHTML = state.players
          .map((p) => {
            const leading = maxScore > 0 && p.roundScore === maxScore;
            return `
              <div class="flex items-center gap-1.5 border-[2.5px] border-[#1A1A1A] rounded-full px-2.5 py-1 text-xs font-extrabold shadow-[2px_2px_0px_#1A1A1A] ${leading ? 'bg-[#FCD03D]' : 'bg-white'}">
                <span class="w-4 h-4 rounded-full border border-[#1A1A1A] shrink-0" style="background:${p.isCat ? '#FF9F1C' : p.color}"></span>
                <span class="truncate max-w-[78px]">${p.isCat ? '🐈 ' : ''}${escapeHtml(p.name)}</span>
                <span class="font-display text-sm">${leading ? '👑 ' : ''}${p.roundScore}</span>
              </div>
            `;
          })
          .join('');
      }
    }

    if (this.hudTimerEl) {
      this.hudTimerEl.textContent = `⏱ ${formatClock(state.timeRemainingSec)}`;
      this.hudTimerEl.style.backgroundColor =
        state.timeRemainingSec <= 15 ? '#FF4D36' : '#AE3115';
    }

    if (this.hudCountsEl) {
      const total = state.ducks.filter((d) => !d.carriedOff).length;
      const free = state.ducks.filter((d) => d.penId === null && !d.carriedOff).length;
      const goldenFree = state.ducks.filter(
        (d) => d.variant === 'golden' && d.penId === null && !d.carriedOff,
      ).length;
      this.hudCountsEl.textContent = `🦆 TOTAL: ${total} · LIAR: ${free}${goldenFree > 0 ? ` · ✨ EMAS: ${goldenFree}` : ''}`;
    }

    if (this.hudBannerEl) {
      if (state.phase === 'countdown') {
        const c = Math.max(1, Math.ceil(state.countdownRemainingSec));
        const catPlayer = state.players.find((p) => p.isCat);
        const theme = GIRING_FARMS[state.farm] ?? GIRING_FARMS.padang_pagi;
        const sub = catPlayer
          ? `🐈 Si Kucing Ronde ${state.round}: ${catPlayer.name}!`
          : `${theme.badge} · RONDE ${state.round}/${state.totalRounds}`;
        this.hudBannerEl.classList.remove('hidden');
        this.hudBannerEl.innerHTML = `
          <div class="bg-[#FCD03D] text-[#1A1A1A] border-[5px] border-[#1A1A1A] shadow-[9px_9px_0px_#1A1A1A] rounded-[28px] px-12 py-5 text-center -rotate-2">
            <div class="text-xs font-black uppercase tracking-widest">${escapeHtml(sub)}</div>
            <div class="font-display text-8xl leading-none mt-1">${c}</div>
          </div>
        `;
      } else if (state.phase === 'round_end') {
        const last = state.roundsHistory[state.roundsHistory.length - 1];
        const headline =
          state.mode === 'kerja-bareng'
            ? `🤝 Ronde ${last?.round ?? state.round}: ${'★'.repeat(last?.coopStars ?? 0)}${'☆'.repeat(3 - (last?.coopStars ?? 0))}`
            : last?.sharedWin
              ? `🤝 Ronde ${last.round} Seri: ${last.winnerNames.join(' & ')}`
              : `🏆 Ronde ${last?.round ?? state.round}: ${last?.winnerNames[0] ?? 'Selesai'}!`;
        this.hudBannerEl.classList.remove('hidden');
        this.hudBannerEl.innerHTML = `
          <div class="bg-white text-[#1A1A1A] border-[5px] border-[#1A1A1A] shadow-[9px_9px_0px_#1A1A1A] rounded-[28px] px-10 py-5 text-center">
            <div class="font-display text-3xl">${escapeHtml(headline)}</div>
            <div class="text-sm font-extrabold text-[#59413C] mt-1">Ronde berikutnya dalam ${Math.ceil(state.intermissionRemainingSec)}d...</div>
          </div>
        `;
      } else if (this.bannerTimer > 0 && this.bannerText) {
        this.hudBannerEl.classList.remove('hidden');
        this.hudBannerEl.innerHTML = `
          <div style="background:${escapeHtml(this.bannerColor)}" class="text-[#1A1A1A] border-[4px] border-[#1A1A1A] shadow-[7px_7px_0px_#1A1A1A] rounded-full px-7 py-2.5 font-display text-2xl rotate-1">
            ${escapeHtml(this.bannerText)}
          </div>
        `;
      } else {
        this.hudBannerEl.classList.add('hidden');
      }
    }

    if (this.debugEnabled && this.hudDebugEl) {
      const fps = this.frameMsSmoothed > 0 ? Math.round(1000 / this.frameMsSmoothed) : 60;
      const lines = [
        `DEBUG 3D [D] | Frame: ${this.frameMsSmoothed.toFixed(1)}ms (${fps} FPS) | Flock: ${this.flockMsSmoothed.toFixed(2)}ms`,
        `Farm: ${state.farm} | Ducks: ${state.ducks.length} | Players: ${state.players.length}`,
        `Mode: ${state.mode} | Preset: ${state.preset} | Pred: ${state.predator.kind}:${state.predator.state}`,
        `Pickups: ${state.pickups.length} | Jagung:${state.jagungEffects.length} Peluit:${state.peluitEffects.length} Pagar:${state.tempFences.length}`,
      ];
      this.hudDebugEl.textContent = lines.join('\n');
    }
  }
}
