import * as THREE from 'three';
import { escapeHtml, isLowQualityMode } from '../_shared/canvas';
import { PANCING_VENUES, type PancingVenueId, type PancingVenueMeta } from './config';
import {
  computeCoopQuotaStars,
  type CaughtFishRecord,
  type FishAgent,
  type FisherMood,
  type FisherPlayer,
  type PancingState,
} from './simulation';

interface FisherRig {
  root: THREE.Group;
  bodyGroup: THREE.Group;
  leftArm: THREE.Mesh;
  rightArm: THREE.Mesh;
  rodBasePivot: THREE.Group;
  rodSegments: THREE.Group[];
  rodTipMarker: THREE.Object3D;
  faceCanvas: HTMLCanvasElement;
  faceTex: THREE.CanvasTexture;
  lastMood: FisherMood | null;
  line: THREE.Line;
  linePositions: Float32Array;
  lineMat: THREE.LineBasicMaterial;
  bobber: THREE.Group;
  bobberHalo: THREE.Mesh;
  aimDots: THREE.Mesh[];
  aimRing: THREE.Mesh;
  aimRingMat: THREE.MeshBasicMaterial;
}

interface FishRig {
  root: THREE.Group;
  bodyGroup: THREE.Group;
  tailPivot: THREE.Group;
  auraRing: THREE.Mesh | null;
  speciesId: string;
  isBoss: boolean;
}

interface SweetSpotRig {
  root: THREE.Group;
  outerRing: THREE.Mesh;
  innerRing: THREE.Mesh;
}

interface Ripple3D {
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
  age: number;
  life: number;
  maxScale: number;
}

interface Particle3D {
  mesh: THREE.Mesh;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
  gravity: number;
}

interface CaughtFishArc {
  root: THREE.Group;
  startX: number;
  startZ: number;
  endX: number;
  endZ: number;
  age: number;
  duration: number;
  peakHeight: number;
}

interface PelicanRig {
  root: THREE.Group;
  leftWing: THREE.Group;
  rightWing: THREE.Group;
  shadowRing: THREE.Mesh;
}

interface UburRig {
  root: THREE.Group;
  bell: THREE.Mesh;
  tentacles: THREE.Mesh[];
  glowRing: THREE.Mesh;
}

interface OmbakRig {
  root: THREE.Group;
  crest: THREE.Mesh;
  foam: THREE.Mesh;
}

const WORLD_SPAN_X = 34;
const WORLD_SPAN_Z = 22;
const DOCK_SURFACE_Y = 1.2;
const LINE_POINTS = 18;

function formatClock(sec: number): string {
  const s = Math.max(0, Math.ceil(sec));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${m}:${String(r).padStart(2, '0')}`;
}

function toWorldX(lx: number, worldWidth: number): number {
  return (lx / worldWidth - 0.5) * WORLD_SPAN_X;
}

function toWorldZ(ly: number, dockY: number, worldHeight: number): number {
  return ((ly - dockY) / (worldHeight - dockY)) * WORLD_SPAN_Z;
}

function sampleWaveHeight(
  x: number,
  z: number,
  t: number,
  venue: PancingVenueMeta,
  ombakActive: boolean,
  ombakWorldX: number,
): number {
  const spd = venue.waveSpeed;
  const amp = venue.waveAmp;
  let y =
    Math.sin(x * 0.28 + t * spd) * amp * 0.55 +
    Math.cos(z * 0.34 - t * spd * 0.85) * amp * 0.45 +
    Math.sin((x + z) * 0.19 + t * spd * 1.25) * amp * 0.25;

  if (ombakActive) {
    const dist = Math.abs(x - ombakWorldX);
    if (dist < 4.5) {
      y += Math.cos((dist / 4.5) * Math.PI * 0.5) * 0.72;
    }
  }
  return y;
}

function createWaterSurfaceTexture(venue: PancingVenueMeta): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;

  const hexMain = `#${venue.waterColor.toString(16).padStart(6, '0')}`;
  const hexDeep = `#${venue.waterDeepColor.toString(16).padStart(6, '0')}`;
  const hexFoam = `#${venue.foamColor.toString(16).padStart(6, '0')}`;

  const grad = ctx.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0, hexMain);
  grad.addColorStop(0.55, hexDeep);
  grad.addColorStop(1, hexMain);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);

  // Subtle caustic net & specular shimmer arcs
  ctx.strokeStyle = hexFoam;
  ctx.globalAlpha = venue.isNight ? 0.24 : 0.34;
  ctx.lineWidth = 3;
  ctx.lineCap = 'round';
  for (let i = 0; i < 18; i += 1) {
    const x = (i * 67 + 19) % 236;
    const y = (i * 43 + 11) % 240;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.quadraticCurveTo(x + 16, y - 5, x + 32, y);
    ctx.stroke();
  }

  ctx.globalAlpha = venue.isNight ? 0.18 : 0.25;
  ctx.fillStyle = hexFoam;
  for (let i = 0; i < 16; i += 1) {
    const x = (i * 53 + 29) % 240;
    const y = (i * 89 + 17) % 240;
    ctx.beginPath();
    ctx.ellipse(x, y, 10, 3.5, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(5, 3);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function drawFisherFace(canvas: HTMLCanvasElement, mood: FisherMood): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  ctx.clearRect(0, 0, 128, 128);

  // Rosy cheeks
  ctx.fillStyle = 'rgba(255, 118, 117, 0.45)';
  ctx.beginPath();
  ctx.ellipse(26, 77, 11, 7, 0, 0, Math.PI * 2);
  ctx.ellipse(102, 77, 11, 7, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = '#1A1A1A';
  ctx.fillStyle = '#1A1A1A';
  ctx.lineWidth = 6;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  if (mood === 'shock') {
    // Huge startled eyes + O mouth (STRIKE!)
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.arc(41, 52, 15, 0, Math.PI * 2);
    ctx.arc(87, 52, 15, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#1A1A1A';
    ctx.beginPath();
    ctx.arc(41, 52, 6, 0, Math.PI * 2);
    ctx.arc(87, 52, 6, 0, Math.PI * 2);
    ctx.fill();

    // Raised brows
    ctx.beginPath();
    ctx.arc(41, 32, 12, Math.PI * 1.15, Math.PI * 1.85);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(87, 32, 12, Math.PI * 1.15, Math.PI * 1.85);
    ctx.stroke();

    ctx.fillStyle = '#FF5964';
    ctx.beginPath();
    ctx.ellipse(64, 92, 13, 17, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  } else if (mood === 'strain') {
    // Straining > < eyes + gritted teeth + sweat drop!
    ctx.beginPath();
    ctx.moveTo(28, 44);
    ctx.lineTo(50, 54);
    ctx.lineTo(28, 64);
    ctx.moveTo(100, 44);
    ctx.lineTo(78, 54);
    ctx.lineTo(100, 64);
    ctx.stroke();

    // Gritted teeth rectangle
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.roundRect(42, 80, 44, 18, 7);
    ctx.fill();
    ctx.stroke();
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.moveTo(42, 89);
    ctx.lineTo(86, 89);
    ctx.moveTo(57, 80);
    ctx.lineTo(57, 98);
    ctx.moveTo(71, 80);
    ctx.lineTo(71, 98);
    ctx.stroke();

    // Sweat drop
    ctx.fillStyle = '#38BDF8';
    ctx.beginPath();
    ctx.moveTo(110, 26);
    ctx.quadraticCurveTo(120, 44, 110, 48);
    ctx.quadraticCurveTo(100, 44, 110, 26);
    ctx.fill();
  } else if (mood === 'panic') {
    // Wide scared eyes + wavy screaming mouth + sweat
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.arc(42, 54, 14, 0, Math.PI * 2);
    ctx.arc(86, 54, 14, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#1A1A1A';
    ctx.beginPath();
    ctx.arc(42, 54, 4.5, 0, Math.PI * 2);
    ctx.arc(86, 54, 4.5, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#FF4D36';
    ctx.beginPath();
    ctx.ellipse(64, 93, 18, 14, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#38BDF8';
    ctx.beginPath();
    ctx.arc(108, 36, 7, 0, Math.PI * 2);
    ctx.fill();
  } else if (mood === 'happy') {
    // Joyful ^ ^ eyes + huge happy smile!
    ctx.beginPath();
    ctx.arc(42, 58, 12, Math.PI * 1.1, Math.PI * 1.9);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(86, 58, 12, Math.PI * 1.1, Math.PI * 1.9);
    ctx.stroke();

    ctx.fillStyle = '#FF6B6B';
    ctx.beginPath();
    ctx.arc(64, 76, 21, 0.08 * Math.PI, 0.92 * Math.PI);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (mood === 'focus') {
    // Determined brows + focused grin
    ctx.beginPath();
    ctx.moveTo(26, 38);
    ctx.lineTo(52, 46);
    ctx.moveTo(102, 38);
    ctx.lineTo(76, 46);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(42, 57, 7.5, 0, Math.PI * 2);
    ctx.arc(86, 57, 7.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(48, 86);
    ctx.quadraticCurveTo(64, 93, 80, 86);
    ctx.stroke();
  } else {
    // Chill cheerful eyes & gentle smile
    ctx.beginPath();
    ctx.arc(42, 55, 8, 0, Math.PI * 2);
    ctx.arc(86, 55, 8, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.arc(45, 52, 2.8, 0, Math.PI * 2);
    ctx.arc(89, 52, 2.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(64, 75, 16, 0.16 * Math.PI, 0.84 * Math.PI);
    ctx.stroke();
  }
}

function buildFisherHat(slotIndex: number, playerColor: THREE.Color): THREE.Group {
  const hat = new THREE.Group();
  const style = slotIndex % 4;
  const accentMat = new THREE.MeshStandardMaterial({ color: playerColor, roughness: 0.45 });

  if (style === 0) {
    // Traditional woven straw Caping hat
    const strawMat = new THREE.MeshStandardMaterial({ color: 0xeab308, roughness: 0.72 });
    const cone = new THREE.Mesh(new THREE.ConeGeometry(0.92, 0.52, 14), strawMat);
    cone.position.y = 0.22;
    cone.castShadow = true;
    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.56, 0.1, 14), accentMat);
    band.position.y = 0.15;
    hat.add(cone, band);
  } else if (style === 1) {
    // Cozy Angler Bucket Hat
    const clothMat = new THREE.MeshStandardMaterial({ color: 0xfef3c7, roughness: 0.65 });
    const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.76, 0.86, 0.08, 14), clothMat);
    brim.position.y = 0.05;
    const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.48, 0.55, 0.36, 14), clothMat);
    crown.position.y = 0.24;
    crown.castShadow = true;
    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.56, 0.1, 14), accentMat);
    band.position.y = 0.12;
    hat.add(brim, crown, band);
  } else if (style === 2) {
    // Nautical Sailor Cap
    const whiteMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.5 });
    const navyMat = new THREE.MeshStandardMaterial({ color: 0x1e3a8a, roughness: 0.5 });
    const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.56, 0.48, 0.26, 14), whiteMat);
    crown.position.y = 0.18;
    crown.castShadow = true;
    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.5, 0.1, 14), navyMat);
    band.position.y = 0.07;
    const visor = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.06, 0.42), accentMat);
    visor.position.set(0, 0.04, 0.4);
    hat.add(crown, band, visor);
  } else {
    // Sporty Fishing Cap + Goggles
    const crown = new THREE.Mesh(
      new THREE.SphereGeometry(0.52, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.55),
      accentMat,
    );
    crown.position.y = 0.04;
    crown.castShadow = true;
    const bill = new THREE.Mesh(
      new THREE.BoxGeometry(0.68, 0.06, 0.48),
      new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.55 }),
    );
    bill.position.set(0, 0.07, 0.42);
    hat.add(crown, bill);
  }
  return hat;
}

function createFisherRig(p: FisherPlayer, scene: THREE.Scene): FisherRig {
  const root = new THREE.Group();
  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  const pColor = new THREE.Color(p.color);
  const shirtMat = new THREE.MeshStandardMaterial({ color: pColor, roughness: 0.42 });
  const skinMat = new THREE.MeshStandardMaterial({ color: 0xffe0bd, roughness: 0.55 });
  const pantsMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.72 });
  const vestMat = new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.6 });

  // Feet / legs
  const legGeo = new THREE.CapsuleGeometry(0.16, 0.26, 4, 8);
  const leftLeg = new THREE.Mesh(legGeo, pantsMat);
  leftLeg.position.set(-0.22, 0.26, 0);
  leftLeg.castShadow = true;
  const rightLeg = new THREE.Mesh(legGeo, pantsMat);
  rightLeg.position.set(0.22, 0.26, 0);
  rightLeg.castShadow = true;
  bodyGroup.add(leftLeg, rightLeg);

  // Rounded Torso + Angler Vest Pocket
  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.42, 0.45, 6, 12), shirtMat);
  torso.position.set(0, 0.86, 0);
  torso.castShadow = true;
  torso.receiveShadow = true;
  bodyGroup.add(torso);

  const belt = new THREE.Mesh(new THREE.CylinderGeometry(0.43, 0.43, 0.14, 12), vestMat);
  belt.position.set(0, 0.62, 0);
  bodyGroup.add(belt);

  // Arms
  const armGeo = new THREE.CapsuleGeometry(0.13, 0.42, 4, 8);
  const leftArm = new THREE.Mesh(armGeo, shirtMat);
  leftArm.position.set(-0.46, 0.94, 0.24);
  leftArm.rotation.x = Math.PI * 0.4;
  leftArm.rotation.z = -0.35;
  leftArm.castShadow = true;
  const rightArm = new THREE.Mesh(armGeo, shirtMat);
  rightArm.position.set(0.44, 0.94, 0.26);
  rightArm.rotation.x = Math.PI * 0.42;
  rightArm.rotation.z = 0.25;
  rightArm.castShadow = true;
  bodyGroup.add(leftArm, rightArm);

  // Head
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.5, 16, 12), skinMat);
  head.position.set(0, 1.56, 0);
  head.castShadow = true;
  bodyGroup.add(head);

  // Dynamic 2D Canvas Facial Expression Decal facing +Z (camera)
  const faceCanvas = document.createElement('canvas');
  faceCanvas.width = 128;
  faceCanvas.height = 128;
  drawFisherFace(faceCanvas, 'chill');
  const faceTex = new THREE.CanvasTexture(faceCanvas);
  faceTex.colorSpace = THREE.SRGBColorSpace;
  const facePlane = new THREE.Mesh(
    new THREE.PlaneGeometry(0.68, 0.68),
    new THREE.MeshBasicMaterial({ map: faceTex, transparent: true, depthWrite: false }),
  );
  facePlane.position.set(0, 1.54, 0.51);
  bodyGroup.add(facePlane);

  // Signature 3D Hat
  const hat = buildFisherHat(p.slotIndex, pColor);
  hat.position.set(0, 1.92, 0);
  bodyGroup.add(hat);

  // Articulated 6-Segment Bending 3D Fishing Rod!
  const rodBasePivot = new THREE.Group();
  rodBasePivot.position.set(0.28, 0.88, 0.42);
  bodyGroup.add(rodBasePivot);

  const corkMat = new THREE.MeshStandardMaterial({ color: 0x92400e, roughness: 0.78 });
  const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.075, 0.72, 8), corkMat);
  handle.rotation.x = Math.PI * 0.5;
  handle.position.set(0, 0, 0.16);
  rodBasePivot.add(handle);

  // Spinning Reel Drum
  const reelDrum = new THREE.Mesh(
    new THREE.CylinderGeometry(0.11, 0.11, 0.14, 10),
    new THREE.MeshStandardMaterial({ color: 0xfcd03d, metalness: 0.65, roughness: 0.25 }),
  );
  reelDrum.rotation.z = Math.PI * 0.5;
  reelDrum.position.set(0.08, -0.1, 0.34);
  rodBasePivot.add(reelDrum);

  const rodMat = new THREE.MeshStandardMaterial({
    color: pColor.clone().lerp(new THREE.Color(0x1f2937), 0.35),
    roughness: 0.3,
    metalness: 0.25,
  });
  const rodSegments: THREE.Group[] = [];
  let parentNode: THREE.Object3D = rodBasePivot;
  const segCount = 6;
  const segLen = 0.66;

  for (let i = 0; i < segCount; i += 1) {
    const segPivot = new THREE.Group();
    segPivot.position.set(0, 0, i === 0 ? 0.5 : segLen);
    const r0 = 0.052 * (1 - (i / segCount) * 0.68);
    const r1 = 0.052 * (1 - ((i + 1) / segCount) * 0.68);
    const segGeo = new THREE.CylinderGeometry(r1, r0, segLen, 6);
    segGeo.rotateX(Math.PI * 0.5);
    segGeo.translate(0, 0, segLen * 0.5);
    const segMesh = new THREE.Mesh(segGeo, rodMat);
    segMesh.castShadow = true;
    segPivot.add(segMesh);
    parentNode.add(segPivot);
    rodSegments.push(segPivot);
    parentNode = segPivot;
  }

  const rodTipMarker = new THREE.Object3D();
  rodTipMarker.position.set(0, 0, segLen);
  parentNode.add(rodTipMarker);

  // 3D Fishing Line (18-point smooth curve updated in-place)
  const linePositions = new Float32Array(LINE_POINTS * 3);
  const lineGeo = new THREE.BufferGeometry();
  lineGeo.setAttribute('position', new THREE.BufferAttribute(linePositions, 3));
  const lineMat = new THREE.LineBasicMaterial({ color: 0xffffff });
  const line = new THREE.Line(lineGeo, lineMat);
  line.visible = false;
  line.frustumCulled = false;
  scene.add(line);

  // 3D Two-Tone Bobber (Pelampung)
  const bobber = new THREE.Group();
  const topHemi = new THREE.Mesh(
    new THREE.SphereGeometry(0.32, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.5),
    new THREE.MeshStandardMaterial({ color: pColor, roughness: 0.28 }),
  );
  const botHemi = new THREE.Mesh(
    new THREE.SphereGeometry(0.32, 12, 8, 0, Math.PI * 2, Math.PI * 0.5, Math.PI * 0.5),
    new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.35 }),
  );
  const antenna = new THREE.Mesh(
    new THREE.CylinderGeometry(0.04, 0.04, 0.42, 6),
    new THREE.MeshBasicMaterial({ color: 0xfcd03d }),
  );
  antenna.position.y = 0.36;
  const bobberHalo = new THREE.Mesh(
    new THREE.RingGeometry(0.38, 0.56, 18),
    new THREE.MeshBasicMaterial({
      color: pColor,
      transparent: true,
      opacity: 0.65,
      side: THREE.DoubleSide,
    }),
  );
  bobberHalo.rotation.x = -Math.PI * 0.5;
  bobberHalo.position.y = 0.04;
  bobber.add(topHemi, botHemi, antenna, bobberHalo);
  bobber.visible = false;
  scene.add(bobber);

  // 3D Aim Arc Dots + Target Ring on Water
  const aimDots: THREE.Mesh[] = [];
  const dotGeo = new THREE.SphereGeometry(0.12, 6, 6);
  const dotMat = new THREE.MeshBasicMaterial({ color: pColor, transparent: true, opacity: 0.85 });
  for (let i = 0; i < 8; i += 1) {
    const dot = new THREE.Mesh(dotGeo, dotMat);
    dot.visible = false;
    scene.add(dot);
    aimDots.push(dot);
  }
  const aimRingMat = new THREE.MeshBasicMaterial({
    color: pColor,
    transparent: true,
    opacity: 0.72,
    side: THREE.DoubleSide,
  });
  const aimRing = new THREE.Mesh(new THREE.RingGeometry(0.45, 0.7, 20), aimRingMat);
  aimRing.rotation.x = -Math.PI * 0.5;
  aimRing.visible = false;
  scene.add(aimRing);

  return {
    root,
    bodyGroup,
    leftArm,
    rightArm,
    rodBasePivot,
    rodSegments,
    rodTipMarker,
    faceCanvas,
    faceTex,
    lastMood: 'chill',
    line,
    linePositions,
    lineMat,
    bobber,
    bobberHalo,
    aimDots,
    aimRing,
    aimRingMat,
  };
}

function createFishMesh(
  speciesId: string,
  colorHex: string,
  sizeClass: 'small' | 'medium' | 'large' | 'boss',
  isJunk: boolean,
  isBoss: boolean,
): FishRig {
  const root = new THREE.Group();
  const bodyGroup = new THREE.Group();
  const tailPivot = new THREE.Group();
  root.add(bodyGroup);

  let auraRing: THREE.Mesh | null = null;
  const mainColor = new THREE.Color(colorHex);

  if (isJunk) {
    if (speciesId === 'sandal_jepit') {
      // Iconic 3D Sandal Jepit (Flip-Flop!)
      const sole = new THREE.Mesh(
        new THREE.BoxGeometry(0.95, 0.14, 0.44),
        new THREE.MeshStandardMaterial({ color: mainColor, roughness: 0.65 }),
      );
      const strapMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.5 });
      const strap1 = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.08, 0.08), strapMat);
      strap1.position.set(0.08, 0.12, -0.1);
      strap1.rotation.y = 0.45;
      const strap2 = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.08, 0.08), strapMat);
      strap2.position.set(0.08, 0.12, 0.1);
      strap2.rotation.y = -0.45;
      bodyGroup.add(sole, strap1, strap2);
    } else {
      // Crushed 3D Kaleng Bekas (Tin Can!)
      const can = new THREE.Mesh(
        new THREE.CylinderGeometry(0.24, 0.26, 0.62, 10),
        new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.7, roughness: 0.35 }),
      );
      can.rotation.z = Math.PI * 0.5;
      const label = new THREE.Mesh(
        new THREE.CylinderGeometry(0.255, 0.255, 0.3, 10),
        new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.5 }),
      );
      label.rotation.z = Math.PI * 0.5;
      bodyGroup.add(can, label);
    }
    bodyGroup.add(tailPivot);
    return { root, bodyGroup, tailPivot, auraRing, speciesId, isBoss };
  }

  const scale = isBoss ? 2.65 : sizeClass === 'large' ? 1.42 : sizeClass === 'medium' ? 1.05 : 0.72;
  const isKoi = speciesId === 'koi_emas';
  const bodyMat = new THREE.MeshStandardMaterial({
    color: mainColor,
    roughness: isKoi ? 0.2 : 0.35,
    metalness: isKoi ? 0.35 : 0.12,
    emissive: isBoss ? new THREE.Color(0xff4d36) : isKoi ? new THREE.Color(0xf59e0b) : new THREE.Color(0x000000),
    emissiveIntensity: isBoss ? 0.35 : isKoi ? 0.42 : 0,
  });

  // Sculpted Fish Body (oriented facing +X)
  const bodyGeo = new THREE.SphereGeometry(0.55, 14, 10);
  bodyGeo.scale(1.65, 0.78, 0.64);
  const body = new THREE.Mesh(bodyGeo, bodyMat);
  body.castShadow = true;
  bodyGroup.add(body);

  // Belly highlight
  const bellyGeo = new THREE.SphereGeometry(0.42, 10, 8);
  bellyGeo.scale(1.35, 0.48, 0.52);
  const belly = new THREE.Mesh(
    bellyGeo,
    new THREE.MeshStandardMaterial({ color: 0xfff8eb, roughness: 0.45 }),
  );
  belly.position.set(0.05, -0.18, 0);
  bodyGroup.add(belly);

  // Dorsal Fin
  const finMat = new THREE.MeshStandardMaterial({
    color: mainColor.clone().offsetHSL(0, 0.08, -0.1),
    roughness: 0.4,
    side: THREE.DoubleSide,
  });
  const dorsal = new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.58, 4), finMat);
  dorsal.position.set(-0.08, 0.48, 0);
  dorsal.rotation.z = 0.45;
  dorsal.scale.set(1.2, 1, 0.25);
  bodyGroup.add(dorsal);

  // Pectoral Side Fins
  for (const side of [-1, 1]) {
    const pFin = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.42, 4), finMat);
    pFin.position.set(0.14, -0.08, side * 0.35);
    pFin.rotation.x = side * 1.15;
    pFin.rotation.z = 0.65;
    pFin.scale.set(0.9, 1, 0.22);
    bodyGroup.add(pFin);
  }

  // Animated Wagging Tail Fin
  tailPivot.position.set(-0.82, 0, 0);
  const tailUpper = new THREE.Mesh(new THREE.ConeGeometry(0.26, 0.62, 4), finMat);
  tailUpper.position.set(-0.26, 0.16, 0);
  tailUpper.rotation.z = 1.1;
  tailUpper.scale.set(1, 1, 0.22);
  const tailLower = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.56, 4), finMat);
  tailLower.position.set(-0.26, -0.16, 0);
  tailLower.rotation.z = 2.05;
  tailLower.scale.set(1, 1, 0.22);
  tailPivot.add(tailUpper, tailLower);
  bodyGroup.add(tailPivot);

  // Eyes (both sides)
  const eyeWhiteMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
  const pupilMat = new THREE.MeshBasicMaterial({ color: 0x0f172a });
  for (const side of [-1, 1]) {
    const eyeW = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 8), eyeWhiteMat);
    eyeW.position.set(0.56, 0.1, side * 0.24);
    const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.06, 6, 6), pupilMat);
    pupil.position.set(0.61, 0.1, side * 0.3);
    bodyGroup.add(eyeW, pupil);
  }

  // Lele Whiskers!
  if (speciesId === 'lele') {
    const wMat = new THREE.MeshBasicMaterial({ color: 0x1e293b });
    for (const side of [-1, 1]) {
      const w = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.01, 0.5, 4), wMat);
      w.position.set(0.84, -0.05, side * 0.22);
      w.rotation.x = side * 0.9;
      w.rotation.z = -0.35;
      bodyGroup.add(w);
    }
  }

  // Boss Crown Spikes + Dramatic Glowing Aura Ring!
  if (isBoss) {
    const goldMat = new THREE.MeshStandardMaterial({
      color: 0xfcd03d,
      emissive: 0xff6b4a,
      emissiveIntensity: 0.5,
      roughness: 0.25,
    });
    for (let i = 0; i < 3; i += 1) {
      const spike = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.38, 5), goldMat);
      spike.position.set(0.4 - i * 0.34, 0.5, 0);
      spike.rotation.z = 0.25;
      bodyGroup.add(spike);
    }
    auraRing = new THREE.Mesh(
      new THREE.RingGeometry(2.3, 2.95, 28),
      new THREE.MeshBasicMaterial({
        color: 0xff6b4a,
        transparent: true,
        opacity: 0.65,
        side: THREE.DoubleSide,
      }),
    );
    auraRing.rotation.x = -Math.PI * 0.5;
    auraRing.position.y = 0.72;
    root.add(auraRing);
  } else if (isKoi) {
    auraRing = new THREE.Mesh(
      new THREE.RingGeometry(0.9, 1.25, 22),
      new THREE.MeshBasicMaterial({
        color: 0xfcd03d,
        transparent: true,
        opacity: 0.58,
        side: THREE.DoubleSide,
      }),
    );
    auraRing.rotation.x = -Math.PI * 0.5;
    auraRing.position.y = 0.6;
    root.add(auraRing);
  }

  bodyGroup.scale.setScalar(scale);
  return { root, bodyGroup, tailPivot, auraRing, speciesId, isBoss };
}

function createPelicanRig(): PelicanRig {
  const root = new THREE.Group();
  const whiteMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.45 });
  const darkTipMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.55 });
  const beakMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.38 });

  const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.45, 0.85, 6, 10), whiteMat);
  body.rotation.x = Math.PI * 0.5;
  body.castShadow = true;
  root.add(body);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.36, 10, 8), whiteMat);
  head.position.set(0, 0.28, 0.65);
  root.add(head);

  // Iconic Yellow Pelican Beak Pouch
  const beakUpper = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.92, 6), beakMat);
  beakUpper.rotation.x = Math.PI * 0.5;
  beakUpper.position.set(0, 0.24, 1.22);
  const pouch = new THREE.Mesh(new THREE.SphereGeometry(0.28, 10, 8), beakMat);
  pouch.scale.set(0.85, 0.75, 1.55);
  pouch.position.set(0, 0.08, 1.12);
  root.add(beakUpper, pouch);

  // Articulated Left & Right Wings
  const leftWing = new THREE.Group();
  leftWing.position.set(-0.38, 0.14, 0.05);
  const lwInner = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.1, 0.68), whiteMat);
  lwInner.position.x = -0.65;
  lwInner.castShadow = true;
  const lwTip = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.08, 0.56), darkTipMat);
  lwTip.position.x = -1.55;
  leftWing.add(lwInner, lwTip);

  const rightWing = new THREE.Group();
  rightWing.position.set(0.38, 0.14, 0.05);
  const rwInner = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.1, 0.68), whiteMat);
  rwInner.position.x = 0.65;
  rwInner.castShadow = true;
  const rwTip = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.08, 0.56), darkTipMat);
  rwTip.position.x = 1.55;
  rightWing.add(rwInner, rwTip);

  root.add(leftWing, rightWing);
  root.visible = false;

  const shadowRing = new THREE.Mesh(
    new THREE.RingGeometry(0.85, 1.35, 22),
    new THREE.MeshBasicMaterial({
      color: 0xff4d36,
      transparent: true,
      opacity: 0.75,
      side: THREE.DoubleSide,
    }),
  );
  shadowRing.rotation.x = -Math.PI * 0.5;
  shadowRing.visible = false;

  return { root, leftWing, rightWing, shadowRing };
}

function createUburRig(): UburRig {
  const root = new THREE.Group();
  const bellMat = new THREE.MeshStandardMaterial({
    color: 0xd946ef,
    emissive: 0xa855f7,
    emissiveIntensity: 0.65,
    transparent: true,
    opacity: 0.82,
    roughness: 0.2,
  });
  const bell = new THREE.Mesh(
    new THREE.SphereGeometry(0.88, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.58),
    bellMat,
  );
  bell.position.y = 0.15;
  root.add(bell);

  const tentMat = new THREE.MeshBasicMaterial({
    color: 0xf0abfc,
    transparent: true,
    opacity: 0.85,
  });
  const tentacles: THREE.Mesh[] = [];
  for (let i = 0; i < 6; i += 1) {
    const ang = (i / 6) * Math.PI * 2;
    const t = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.02, 1.35, 5), tentMat);
    t.position.set(Math.cos(ang) * 0.42, -0.52, Math.sin(ang) * 0.42);
    root.add(t);
    tentacles.push(t);
  }

  const glowRing = new THREE.Mesh(
    new THREE.RingGeometry(0.95, 1.38, 22),
    new THREE.MeshBasicMaterial({
      color: 0xe879f9,
      transparent: true,
      opacity: 0.6,
      side: THREE.DoubleSide,
    }),
  );
  glowRing.rotation.x = -Math.PI * 0.5;
  glowRing.position.y = 0.08;
  root.add(glowRing);
  root.visible = false;

  return { root, bell, tentacles, glowRing };
}

function createOmbakRig(): OmbakRig {
  const root = new THREE.Group();
  const crestMat = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    emissive: 0x0284c7,
    emissiveIntensity: 0.22,
    transparent: true,
    opacity: 0.78,
    roughness: 0.18,
  });
  const crest = new THREE.Mesh(
    new THREE.CylinderGeometry(1.15, 1.6, WORLD_SPAN_Z + 4, 14, 1, false, 0, Math.PI),
    crestMat,
  );
  crest.rotation.x = Math.PI * 0.5;
  crest.position.set(0, 0.35, WORLD_SPAN_Z * 0.5);
  root.add(crest);

  const foam = new THREE.Mesh(
    new THREE.CylinderGeometry(0.42, 0.5, WORLD_SPAN_Z + 4, 10),
    new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.88 }),
  );
  foam.rotation.x = Math.PI * 0.5;
  foam.position.set(0, 1.35, WORLD_SPAN_Z * 0.5);
  root.add(foam);
  root.visible = false;

  return { root, crest, foam };
}

function disposeObjectTree(obj: THREE.Object3D): void {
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

export class PancingRusuhRenderer {
  private container: HTMLElement | null = null;
  private stageEl: HTMLElement | null = null;
  private labelsLayer: HTMLElement | null = null;

  private hudVenueEl: HTMLElement | null = null;
  private hudScoresEl: HTMLElement | null = null;
  private hudRoundEl: HTMLElement | null = null;
  private hudTimerEl: HTMLElement | null = null;
  private hudBannerEl: HTMLElement | null = null;
  private hudFooterEl: HTMLElement | null = null;
  private hudDebugEl: HTMLElement | null = null;

  private scene: THREE.Scene | null = null;
  private camera: THREE.PerspectiveCamera | null = null;
  private renderer: THREE.WebGLRenderer | null = null;
  private resizeObserver: ResizeObserver | null = null;

  private worldGroup: THREE.Group | null = null;
  private builtWorldKey: string | null = null;
  private waterMesh: THREE.Mesh | null = null;
  private waterBasePositions: Float32Array | null = null;
  private waterTex: THREE.CanvasTexture | null = null;
  private sunLight: THREE.DirectionalLight | null = null;

  // Venue-specific animated landmarks
  private lighthouseBeam: THREE.Group | null = null;
  private fishingBoat: THREE.Group | null = null;
  private swayingLanterns: THREE.Object3D[] = [];
  private floatingLotuses: THREE.Object3D[] = [];
  private ambientSprites: THREE.Object3D[] = [];
  private lightningTimer = 4.5;
  private lightningFlash = 0;

  // Dynamic entity rigs
  private fisherRigs = new Map<string, FisherRig>();
  private fishRigs = new Map<number, FishRig>();
  private sweetSpotRigs = new Map<number, SweetSpotRig>();
  private pelicanRig: PelicanRig | null = null;
  private uburRig: UburRig | null = null;
  private ombakRig: OmbakRig | null = null;

  // VFX
  private ripples: Ripple3D[] = [];
  private particles: Particle3D[] = [];
  private caughtArcs: CaughtFishArc[] = [];
  private sharedParticleGeo = new THREE.SphereGeometry(0.18, 6, 6);
  private sharedRippleGeo = new THREE.RingGeometry(0.55, 0.78, 22);

  // Camera & HUD timing
  private animTime = 0;
  private shakeTime = 0;
  private shakeMag = 0;
  private debugEnabled = false;
  private hudSyncTimer = 0;
  private bannerText = '';
  private bannerColor = '#FCD03D';
  private bannerTimer = 0;
  private fpsSmoothed = 60;
  private tmpVec = new THREE.Vector3();
  private tmpTip = new THREE.Vector3();

  private onKeyDownBound: ((e: KeyboardEvent) => void) | null = null;

  mount(container: HTMLElement): void {
    if (!container) return;
    this.unmount();
    this.container = container;

    container.innerHTML = `
      <div class="relative w-full h-full min-h-[540px] bg-[#0B1E2D] rounded-[24px] border-[4px] border-[#1A1A1A] shadow-[7px_7px_0px_#1A1A1A] overflow-hidden select-none flex flex-col justify-between p-2.5 gap-2">
        <!-- 1. TOP HUD BAR -->
        <header class="relative z-20 flex flex-wrap items-center justify-between gap-2 shrink-0">
          <div class="flex items-center gap-1.5 shrink-0 flex-wrap">
            <span class="bg-[#0BA7CD] text-white border-[3px] border-[#1A1A1A] shadow-[3px_3px_0px_#1A1A1A] rounded-full px-3.5 py-1 font-display text-lg">
              🎣 PANCING RUSUH 3D
            </span>
            <span data-role="venue" class="bg-[#FCD03D] text-[#1A1A1A] border-[3px] border-[#1A1A1A] shadow-[3px_3px_0px_#1A1A1A] rounded-full px-3 py-1 font-extrabold text-xs">
              🌅 Danau Senja
            </span>
            <span data-role="round" class="bg-white text-[#1A1A1A] border-[3px] border-[#1A1A1A] shadow-[3px_3px_0px_#1A1A1A] rounded-full px-3 py-1 font-extrabold text-xs">
              RONDE 1/3
            </span>
          </div>

          <div data-role="scores" class="flex items-center gap-1.5 flex-wrap justify-center flex-1 min-w-0"></div>

          <div data-role="timer" class="bg-[#FF6B4A] text-white border-[3px] border-[#1A1A1A] shadow-[3px_3px_0px_#1A1A1A] rounded-full px-4 py-1.5 font-display text-xl leading-none shrink-0">
            ⏱ 1:30
          </div>
        </header>

        <!-- 2. CENTER 3D DIORAMA STAGE -->
        <div data-role="stage" class="relative flex-1 min-h-[340px] w-full rounded-2xl border-[3.5px] border-[#1A1A1A] bg-[#0B2A3E] shadow-[5px_5px_0px_#1A1A1A] overflow-hidden">
          <div data-role="labels" class="pointer-events-none absolute inset-0 z-20 overflow-hidden"></div>
          <div data-role="banner" class="pointer-events-none hidden absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 z-30"></div>
          <pre data-role="debug" class="hidden pointer-events-none absolute top-2 right-2 z-30 bg-[#111111]/90 text-[#5BD5FC] border-[2px] border-[#5BD5FC] rounded-xl p-2 text-[11px] leading-snug font-mono max-w-[400px] whitespace-pre"></pre>
        </div>

        <!-- 3. BOTTOM LEGEND -->
        <footer class="relative z-20 flex flex-wrap items-center justify-between gap-2 text-xs font-extrabold text-[#1A1A1A] shrink-0">
          <div data-role="footer-info" class="bg-white border-[2.5px] border-[#1A1A1A] shadow-[3px_3px_0px_#1A1A1A] rounded-full px-3.5 py-1">
            🎣 Geser Atas: Lempar · 🎯 Incar Riak Emas (+25) · ⚡ Tarik Kilat &lt;0.35d (+15)
          </div>
          <div class="flex flex-wrap items-center gap-1.5">
            <span class="bg-white border-[2px] border-[#1A1A1A] rounded-full px-2.5 py-0.5">🐟 Teri +15</span>
            <span class="bg-white border-[2px] border-[#1A1A1A] rounded-full px-2.5 py-0.5">🐠 Kakap +85</span>
            <span class="bg-[#FCD03D] border-[2px] border-[#1A1A1A] rounded-full px-2.5 py-0.5">✨ Koi Emas +160</span>
            <span class="bg-[#FFDAD6] border-[2px] border-[#1A1A1A] rounded-full px-2.5 py-0.5">🐋 Boss +260</span>
            <span class="bg-white border-[2px] border-[#1A1A1A] rounded-full px-2.5 py-0.5">[D] Debug</span>
          </div>
        </footer>
      </div>
    `;

    this.stageEl = container.querySelector('[data-role="stage"]');
    this.labelsLayer = container.querySelector('[data-role="labels"]');
    this.hudVenueEl = container.querySelector('[data-role="venue"]');
    this.hudScoresEl = container.querySelector('[data-role="scores"]');
    this.hudRoundEl = container.querySelector('[data-role="round"]');
    this.hudTimerEl = container.querySelector('[data-role="timer"]');
    this.hudBannerEl = container.querySelector('[data-role="banner"]');
    this.hudFooterEl = container.querySelector('[data-role="footer-info"]');
    this.hudDebugEl = container.querySelector('[data-role="debug"]');

    if (this.stageEl) {
      const w = Math.max(320, this.stageEl.clientWidth || 1200);
      const h = Math.max(240, this.stageEl.clientHeight || 560);

      this.scene = new THREE.Scene();
      this.camera = new THREE.PerspectiveCamera(41, w / h, 0.5, 160);
      this.camera.position.set(0, 16.0, 29.8);
      this.camera.lookAt(0, 0.6, 6.2);

      try {
        const renderer = new THREE.WebGLRenderer({
          antialias: !isLowQualityMode(),
          powerPreference: 'high-performance',
        });
        renderer.setPixelRatio(
          isLowQualityMode() ? 1 : Math.min(window.devicePixelRatio || 1, 2),
        );
        renderer.setSize(w, h);
        renderer.shadowMap.enabled = true;
        renderer.shadowMap.type = THREE.PCFShadowMap;
        renderer.toneMapping = THREE.ACESFilmicToneMapping;
        renderer.toneMappingExposure = 1.08;
        renderer.domElement.style.display = 'block';
        renderer.domElement.style.width = '100%';
        renderer.domElement.style.height = '100%';
        this.stageEl.insertBefore(renderer.domElement, this.stageEl.firstChild);
        this.renderer = renderer;
      } catch {
        this.renderer = null;
      }

      if (typeof ResizeObserver !== 'undefined') {
        this.resizeObserver = new ResizeObserver(() => this.handleResize());
        this.resizeObserver.observe(this.stageEl);
      }
    }

    this.onKeyDownBound = (e: KeyboardEvent) => {
      if (e.key === 'd' || e.key === 'D') {
        this.debugEnabled = !this.debugEnabled;
        this.hudDebugEl?.classList.toggle('hidden', !this.debugEnabled);
      }
    };
    window.addEventListener('keydown', this.onKeyDownBound);
  }

  private handleResize(): void {
    if (!this.stageEl || !this.renderer || !this.camera) return;
    const nw = Math.max(320, this.stageEl.clientWidth);
    const nh = Math.max(240, this.stageEl.clientHeight);
    this.camera.aspect = nw / nh;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(nw, nh);
  }

  unmount(): void {
    this.resizeObserver?.disconnect();
    this.resizeObserver = null;
    if (this.onKeyDownBound) {
      window.removeEventListener('keydown', this.onKeyDownBound);
      this.onKeyDownBound = null;
    }

    this.clearDynamicVfx();

    if (this.scene) {
      disposeObjectTree(this.scene);
      this.scene = null;
    }
    if (this.waterTex) {
      this.waterTex.dispose();
      this.waterTex = null;
    }
    if (this.renderer) {
      this.renderer.dispose();
      this.renderer = null;
    }

    this.camera = null;
    this.worldGroup = null;
    this.waterMesh = null;
    this.waterBasePositions = null;
    this.sunLight = null;
    this.lighthouseBeam = null;
    this.fishingBoat = null;
    this.swayingLanterns = [];
    this.floatingLotuses = [];
    this.ambientSprites = [];
    this.fisherRigs.clear();
    this.fishRigs.clear();
    this.sweetSpotRigs.clear();
    this.pelicanRig = null;
    this.uburRig = null;
    this.ombakRig = null;
    this.builtWorldKey = null;

    if (this.container) {
      this.container.innerHTML = '';
      this.container = null;
    }
    this.stageEl = null;
    this.labelsLayer = null;
  }

  resetVisuals(): void {
    this.clearDynamicVfx();
    this.builtWorldKey = null;
    this.bannerText = '';
    this.bannerTimer = 0;
    this.shakeTime = 0;
    this.shakeMag = 0;
  }

  private clearDynamicVfx(): void {
    if (this.scene) {
      for (const r of this.ripples) {
        this.scene.remove(r.mesh);
        r.mat.dispose();
      }
      for (const p of this.particles) {
        this.scene.remove(p.mesh);
        (p.mesh.material as THREE.Material).dispose();
      }
      for (const arc of this.caughtArcs) {
        this.scene.remove(arc.root);
        disposeObjectTree(arc.root);
      }
    }
    this.ripples = [];
    this.particles = [];
    this.caughtArcs = [];
  }

  showBanner(text: string, color = '#FCD03D', durationSec = 1.4): void {
    this.bannerText = text;
    this.bannerColor = color;
    this.bannerTimer = durationSec;
  }

  triggerCameraShake(durationSec = 0.25, magnitude = 0.35): void {
    this.shakeTime = Math.max(this.shakeTime, durationSec);
    this.shakeMag = Math.max(this.shakeMag, magnitude);
  }

  spawnSplash(
    lx: number,
    ly: number,
    maxRadius: number,
    color: string,
    reduceMotion: boolean,
    worldWidth = 1200,
    dockY = 136,
    worldHeight = 700,
  ): void {
    if (reduceMotion || !this.scene) return;
    const wx = toWorldX(lx, worldWidth);
    const wz = toWorldZ(ly, dockY, worldHeight);
    const mat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(color),
      transparent: true,
      opacity: 0.88,
      side: THREE.DoubleSide,
    });
    const mesh = new THREE.Mesh(this.sharedRippleGeo, mat);
    mesh.rotation.x = -Math.PI * 0.5;
    mesh.position.set(wx, 0.14, wz);
    this.scene.add(mesh);
    this.ripples.push({
      mesh,
      mat,
      age: 0,
      life: 0.65,
      maxScale: Math.max(1.2, maxRadius / 18),
    });

    // Water splash droplets!
    const dropCount = isLowQualityMode() ? 4 : 8;
    const dropMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(color) });
    for (let i = 0; i < dropCount; i += 1) {
      const m = new THREE.Mesh(this.sharedParticleGeo, dropMat.clone());
      m.position.set(wx, 0.22, wz);
      const ang = (i / dropCount) * Math.PI * 2 + Math.random() * 0.5;
      const spd = 1.6 + Math.random() * 2.2;
      this.scene.add(m);
      this.particles.push({
        mesh: m,
        vx: Math.cos(ang) * spd,
        vy: 3.4 + Math.random() * 2.6,
        vz: Math.sin(ang) * spd,
        life: 0.42 + Math.random() * 0.2,
        maxLife: 0.62,
        gravity: 14,
      });
    }
    dropMat.dispose();
  }

  spawnBurst(
    lx: number,
    ly: number,
    color: string,
    count: number,
    reduceMotion: boolean,
    worldWidth = 1200,
    dockY = 136,
    worldHeight = 700,
  ): void {
    if (reduceMotion || !this.scene) return;
    const wx = toWorldX(lx, worldWidth);
    const wz = toWorldZ(ly, dockY, worldHeight);
    const actual = isLowQualityMode() ? Math.max(4, Math.floor(count * 0.45)) : count;
    const col = new THREE.Color(color);
    for (let i = 0; i < actual; i += 1) {
      const mat = new THREE.MeshBasicMaterial({ color: col });
      const m = new THREE.Mesh(this.sharedParticleGeo, mat);
      m.position.set(wx, 0.45, wz);
      const ang = (i / actual) * Math.PI * 2 + Math.random() * 0.5;
      const spd = 2.4 + Math.random() * 4.0;
      this.scene.add(m);
      this.particles.push({
        mesh: m,
        vx: Math.cos(ang) * spd,
        vy: 4.5 + Math.random() * 4.2,
        vz: Math.sin(ang) * spd,
        life: 0.55 + Math.random() * 0.3,
        maxLife: 0.85,
        gravity: 15,
      });
    }
  }

  /** Launches a 3D fish leaping out of the water straight toward the fisher on the dock! */
  spawnCaughtFishArc(
    state: PancingState,
    playerId: string,
    record: CaughtFishRecord,
    startLx: number,
    startLy: number,
    reduceMotion: boolean,
  ): void {
    if (reduceMotion || !this.scene) return;
    const fisher = state.players.find((p) => p.playerId === playerId);
    if (!fisher) return;

    const cfg = state.config;
    const startX = toWorldX(startLx, cfg.worldWidth);
    const startZ = toWorldZ(startLy, cfg.dockY, cfg.worldHeight);
    const endX = toWorldX(fisher.dockX, cfg.worldWidth);
    const endZ = -0.4;

    const spColor = record.isBoss
      ? '#FF6B4A'
      : record.speciesId === 'koi_emas'
        ? '#FCD03D'
        : record.speciesId === 'kakap'
          ? '#EF4444'
          : record.speciesId === 'tuna'
            ? '#2563EB'
            : record.speciesId === 'gurame'
              ? '#FB923C'
              : record.speciesId === 'sandal_jepit'
                ? '#38BDF8'
                : record.speciesId === 'kaleng'
                  ? '#94A3B8'
                  : '#60A5FA';

    const sizeClass = record.isBoss
      ? 'boss'
      : record.value >= 85
        ? 'large'
        : record.value >= 35
          ? 'medium'
          : 'small';

    const fishRig = createFishMesh(record.speciesId, spColor, sizeClass, record.isJunk, record.isBoss);
    if (fishRig.auraRing) fishRig.auraRing.visible = false;
    fishRig.root.position.set(startX, 0.2, startZ);
    this.scene.add(fishRig.root);

    this.caughtArcs.push({
      root: fishRig.root,
      startX,
      startZ,
      endX,
      endZ,
      age: 0,
      duration: 0.85,
      peakHeight: record.isBoss ? 6.2 : 4.5,
    });
  }

  private buildWorld(state: PancingState): void {
    const scene = this.scene;
    if (!scene) return;

    // Clean old scene
    this.clearDynamicVfx();
    while (scene.children.length > 0) {
      const child = scene.children[0]!;
      scene.remove(child);
      disposeObjectTree(child);
    }
    if (this.waterTex) {
      this.waterTex.dispose();
      this.waterTex = null;
    }

    this.fisherRigs.clear();
    this.fishRigs.clear();
    this.sweetSpotRigs.clear();
    this.lighthouseBeam = null;
    this.fishingBoat = null;
    this.swayingLanterns = [];
    this.floatingLotuses = [];
    this.ambientSprites = [];

    const venue = PANCING_VENUES[state.venue] ?? PANCING_VENUES.dermaga_senja;
    const playerKey = state.players.map((p) => `${p.playerId}:${p.color}`).join(',');
    this.builtWorldKey = `${venue.id}|${state.seed}|${playerKey}`;

    scene.background = new THREE.Color(venue.skyColor);
    scene.fog = new THREE.FogExp2(venue.fogColor, venue.fogDensity);

    // 1. Lights
    const hemi = new THREE.HemisphereLight(
      venue.hemiSkyColor,
      venue.hemiGroundColor,
      venue.hemiIntensity,
    );
    scene.add(hemi);

    const sun = new THREE.DirectionalLight(venue.sunColor, venue.sunIntensity);
    sun.position.set(14, 26, 12);
    sun.castShadow = true;
    sun.shadow.mapSize.set(isLowQualityMode() ? 512 : 1024, isLowQualityMode() ? 512 : 1024);
    sun.shadow.camera.left = -24;
    sun.shadow.camera.right = 24;
    sun.shadow.camera.top = 24;
    sun.shadow.camera.bottom = -24;
    sun.shadow.camera.near = 2;
    sun.shadow.camera.far = 70;
    sun.shadow.bias = -0.0005;
    scene.add(sun);
    this.sunLight = sun;

    const world = new THREE.Group();
    scene.add(world);
    this.worldGroup = world;

    // 2. Underwater Lakebed / Seabed (visible through semi-transparent water!)
    const bedGeo = new THREE.PlaneGeometry(80, 56);
    bedGeo.rotateX(-Math.PI * 0.5);
    const bedMat = new THREE.MeshStandardMaterial({
      color: venue.seabedColor,
      roughness: 0.92,
    });
    const bedMesh = new THREE.Mesh(bedGeo, bedMat);
    bedMesh.position.set(0, -2.15, 10);
    bedMesh.receiveShadow = true;
    world.add(bedMesh);

    // 3. Animated 3D Water Surface
    const segX = isLowQualityMode() ? 26 : 48;
    const segZ = isLowQualityMode() ? 18 : 32;
    const waterGeo = new THREE.PlaneGeometry(78, 52, segX, segZ);
    waterGeo.rotateX(-Math.PI * 0.5);
    const posAttr = waterGeo.attributes.position as THREE.BufferAttribute;
    this.waterBasePositions = new Float32Array(posAttr.array.length);
    this.waterBasePositions.set(posAttr.array as Float32Array);

    this.waterTex = createWaterSurfaceTexture(venue);
    const waterMat = new THREE.MeshStandardMaterial({
      map: this.waterTex,
      color: 0xffffff,
      transparent: true,
      opacity: venue.id === 'teluk_karang' ? 0.66 : venue.isNight ? 0.76 : 0.72,
      roughness: 0.15,
      metalness: 0.16,
    });
    const waterMesh = new THREE.Mesh(waterGeo, waterMat);
    waterMesh.position.set(0, 0, 10);
    waterMesh.receiveShadow = true;
    world.add(waterMesh);
    this.waterMesh = waterMesh;

    // 4. 3D Wooden / Bamboo Pier along back edge (z = -5.8 .. 0.3, y = 1.2)
    this.buildDockStructure(world, venue);

    // 5. Venue-Specific Scenic Backdrop, Landmarks & Props
    this.buildVenueBackdrop(world, venue);

    // 6. 3D Fisher Rigs on the Dock
    for (const pl of state.players) {
      const rig = createFisherRig(pl, scene);
      const wx = toWorldX(pl.dockX, state.config.worldWidth);
      rig.root.position.set(wx, DOCK_SURFACE_Y, -0.75);
      scene.add(rig.root);
      this.fisherRigs.set(pl.playerId, rig);
    }

    // 7. 3D Hazard Rigs (Pelican, Ubur-ubur, Ombak)
    this.pelicanRig = createPelicanRig();
    scene.add(this.pelicanRig.root);
    scene.add(this.pelicanRig.shadowRing);

    this.uburRig = createUburRig();
    scene.add(this.uburRig.root);

    this.ombakRig = createOmbakRig();
    scene.add(this.ombakRig.root);
  }

  private buildDockStructure(world: THREE.Group, venue: PancingVenueMeta): void {
    const dockGroup = new THREE.Group();
    const plankMat = new THREE.MeshStandardMaterial({
      color: venue.dockPlankColor,
      roughness: 0.76,
    });
    const plankAltMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(venue.dockPlankColor).multiplyScalar(0.88),
      roughness: 0.8,
    });
    const postMat = new THREE.MeshStandardMaterial({
      color: venue.dockPostColor,
      roughness: 0.82,
    });
    const ropeMat = new THREE.MeshStandardMaterial({ color: 0xe6ccb2, roughness: 0.85 });

    // Main horizontal support beams
    for (const bz of [-4.8, -2.5, -0.3]) {
      const beam = new THREE.Mesh(new THREE.BoxGeometry(39, 0.35, 0.45), postMat);
      beam.position.set(0, DOCK_SURFACE_Y - 0.28, bz);
      dockGroup.add(beam);
    }

    // Individual 3D wooden planks (rich tactile detail!)
    const plankCount = 34;
    const totalW = 38;
    const pw = totalW / plankCount;
    for (let i = 0; i < plankCount; i += 1) {
      const px = -totalW * 0.5 + (i + 0.5) * pw;
      const plank = new THREE.Mesh(
        new THREE.BoxGeometry(pw - 0.08, 0.22, 6.2),
        i % 2 === 0 ? plankMat : plankAltMat,
      );
      plank.position.set(px, DOCK_SURFACE_Y - 0.08 + ((i * 7) % 3) * 0.008, -2.7);
      plank.castShadow = true;
      plank.receiveShadow = true;
      dockGroup.add(plank);
    }

    // Sturdy vertical pilings standing in the water
    for (let x = -18; x <= 18; x += 4.5) {
      for (const pz of [0.25, -5.45]) {
        const isFront = pz > -1;
        const h = isFront ? 3.5 : 4.2;
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.32, h, 8), postMat);
        post.position.set(x, isFront ? 0.15 : 0.7, pz);
        post.castShadow = true;
        dockGroup.add(post);

        // Coiled rope collar on front mooring posts
        if (isFront) {
          const coil = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.07, 6, 12), ropeMat);
          coil.rotation.x = Math.PI * 0.5;
          coil.position.set(x, DOCK_SURFACE_Y + 0.36, pz);
          dockGroup.add(coil);
        }
      }
    }

    // Back dock rail / rope fence
    const rail = new THREE.Mesh(new THREE.BoxGeometry(37.5, 0.16, 0.16), postMat);
    rail.position.set(0, DOCK_SURFACE_Y + 1.35, -5.45);
    dockGroup.add(rail);

    // Decorative fishing props on dock (tackle box, bait buckets, crates)
    const bucketMat = new THREE.MeshStandardMaterial({ color: 0x3b82f6, roughness: 0.4 });
    const crateMat = new THREE.MeshStandardMaterial({ color: 0xa16207, roughness: 0.78 });
    for (const bx of [-16.2, 16.2]) {
      const crate = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.95, 1.1), crateMat);
      crate.position.set(bx, DOCK_SURFACE_Y + 0.48, -3.9);
      crate.rotation.y = bx < 0 ? 0.18 : -0.22;
      crate.castShadow = true;
      dockGroup.add(crate);

      const bucket = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.28, 0.58, 10), bucketMat);
      bucket.position.set(bx + (bx < 0 ? 1.15 : -1.15), DOCK_SURFACE_Y + 0.3, -3.5);
      bucket.castShadow = true;
      dockGroup.add(bucket);
    }

    world.add(dockGroup);
  }

  private buildVenueBackdrop(world: THREE.Group, venue: PancingVenueMeta): void {
    const id: PancingVenueId = venue.id;

    // Distant horizon water rim + shoreline bank behind dock
    const bankColor =
      id === 'teluk_karang'
        ? 0xf5d79b
        : id === 'samudra_badai'
          ? 0x334155
          : id === 'kolam_lampion'
            ? 0x1e3a3a
            : 0x3b6e4c;
    const bankMat = new THREE.MeshStandardMaterial({
      color: bankColor,
      roughness: 0.88,
      flatShading: true,
    });

    // Left & Right scenic headlands framing the bay
    for (const side of [-1, 1]) {
      const hill = new THREE.Mesh(new THREE.DodecahedronGeometry(9.5, 1), bankMat);
      hill.scale.set(1.6, 0.52, 1.35);
      hill.position.set(side * 24, 0.6, -9.5);
      hill.receiveShadow = true;
      world.add(hill);

      const backHill = new THREE.Mesh(new THREE.ConeGeometry(12, 8.5, 7), bankMat);
      backHill.position.set(side * 19, 3.2, -21);
      world.add(backHill);
    }

    // Center shoreline behind dock
    const shore = new THREE.Mesh(new THREE.BoxGeometry(68, 2.6, 12), bankMat);
    shore.position.set(0, -0.1, -11.5);
    shore.receiveShadow = true;
    world.add(shore);

    if (id === 'dermaga_senja') {
      // Glowing Sunset Sun Disc + Distant Mountains + Pine Trees + Warm Dock Lanterns!
      const sunOrb = new THREE.Mesh(
        new THREE.SphereGeometry(5.5, 18, 14),
        new THREE.MeshBasicMaterial({ color: 0xffd166 }),
      );
      sunOrb.position.set(0, 7.5, -42);
      world.add(sunOrb);

      const mtnMat = new THREE.MeshStandardMaterial({
        color: 0x4a5568,
        roughness: 0.9,
        flatShading: true,
      });
      for (const [mx, mh, mz] of [
        [-22, 13, -34],
        [-7, 15, -38],
        [10, 14, -36],
        [24, 12, -33],
      ]) {
        const mtn = new THREE.Mesh(new THREE.ConeGeometry(11, mh!, 6), mtnMat);
        mtn.position.set(mx!, mh! * 0.42, mz!);
        world.add(mtn);
      }

      // Pine Trees along shoreline
      const trunkMat = new THREE.MeshStandardMaterial({ color: 0x5c3a21, roughness: 0.9 });
      const pineMat = new THREE.MeshStandardMaterial({ color: 0x1b5e3a, flatShading: true });
      const pineSpots = [-21, -16, -11, -5, 4, 10, 16, 22];
      for (let i = 0; i < pineSpots.length; i += 1) {
        const px = pineSpots[i]!;
        const pz = -9.5 - (i % 3) * 2.4;
        const tree = new THREE.Group();
        tree.position.set(px, 1.1, pz);
        const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.34, 2.2, 6), trunkMat);
        trunk.position.y = 1.1;
        const c1 = new THREE.Mesh(new THREE.ConeGeometry(1.75, 2.8, 7), pineMat);
        c1.position.y = 2.8;
        c1.castShadow = true;
        const c2 = new THREE.Mesh(new THREE.ConeGeometry(1.3, 2.4, 7), pineMat);
        c2.position.y = 4.4;
        c2.castShadow = true;
        tree.add(trunk, c1, c2);
        world.add(tree);
      }

      // Warm Hanging Wooden Lanterns along dock
      const glowMat = new THREE.MeshBasicMaterial({ color: 0xffd166 });
      const frameMat = new THREE.MeshStandardMaterial({ color: 0x451a03, roughness: 0.8 });
      for (const lx of [-13.5, 0, 13.5]) {
        const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.12, 3.6, 6), frameMat);
        pole.position.set(lx, DOCK_SURFACE_Y + 1.8, -5.2);
        const arm = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.12, 0.8), frameMat);
        arm.position.set(lx, DOCK_SURFACE_Y + 3.5, -4.85);
        const lantern = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.56, 0.42), glowMat);
        lantern.position.set(lx, DOCK_SURFACE_Y + 3.1, -4.5);
        world.add(pole, arm, lantern);
        this.swayingLanterns.push(lantern);

        const pt = new THREE.PointLight(0xffb703, 2.4, 14);
        pt.position.set(lx, DOCK_SURFACE_Y + 3.0, -4.2);
        world.add(pt);
      }

      // Warm Firefly Glows
      const fireflyMat = new THREE.MeshBasicMaterial({ color: 0xfef08a });
      for (let i = 0; i < 12; i += 1) {
        const ff = new THREE.Mesh(new THREE.SphereGeometry(0.11, 5, 5), fireflyMat);
        ff.position.set(-16 + i * 2.9, 2.4 + (i % 3) * 0.9, -4.5 - (i % 4) * 1.5);
        world.add(ff);
        this.ambientSprites.push(ff);
      }
    } else if (id === 'teluk_karang') {
      // Tropical Palm Trees, Colorful Beach Umbrellas, Underwater 3D Coral Reefs & Fishing Boat!
      const trunkMat = new THREE.MeshStandardMaterial({ color: 0x8d5524, roughness: 0.85 });
      const leafMat = new THREE.MeshStandardMaterial({ color: 0x22c55e, flatShading: true });
      for (const [px, pz, lean] of [
        [-20, -8.5, 0.22],
        [-13.5, -10.5, -0.15],
        [14, -10, 0.16],
        [20.5, -8, -0.24],
      ]) {
        const palm = new THREE.Group();
        palm.position.set(px!, 1.0, pz!);
        const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.36, 5.4, 7), trunkMat);
        trunk.position.y = 2.6;
        trunk.rotation.z = lean!;
        trunk.castShadow = true;
        palm.add(trunk);

        const crown = new THREE.Group();
        crown.position.set(-lean! * 2.6, 5.2, 0);
        for (let f = 0; f < 6; f += 1) {
          const frond = new THREE.Mesh(new THREE.ConeGeometry(0.45, 2.8, 4), leafMat);
          const ang = (f / 6) * Math.PI * 2;
          frond.rotation.y = ang;
          frond.rotation.z = 1.15;
          frond.position.set(Math.cos(ang) * 1.1, 0.1, Math.sin(ang) * 1.1);
          crown.add(frond);
        }
        palm.add(crown);
        world.add(palm);
      }

      // Beach Umbrellas on the pier corners
      for (const [ux, col] of [
        [-15.5, 0xff6b4a],
        [15.5, 0x38bdf8],
      ]) {
        const uPole = new THREE.Mesh(
          new THREE.CylinderGeometry(0.08, 0.08, 3.2, 6),
          new THREE.MeshStandardMaterial({ color: 0xffffff }),
        );
        uPole.position.set(ux!, DOCK_SURFACE_Y + 1.6, -4.4);
        const canopy = new THREE.Mesh(
          new THREE.ConeGeometry(2.1, 0.9, 8),
          new THREE.MeshStandardMaterial({ color: col!, roughness: 0.45 }),
        );
        canopy.position.set(ux!, DOCK_SURFACE_Y + 3.2, -4.4);
        canopy.castShadow = true;
        world.add(uPole, canopy);
      }

      // Underwater Colorful Coral Reefs on Seabed (visible through crystal water!)
      const coralColors = [0xff6b6b, 0xf472b6, 0xfb923c, 0xa855f7, 0x4ade80];
      for (let i = 0; i < 18; i += 1) {
        const cx = -18 + ((i * 5.7) % 36);
        const cz = 3.2 + ((i * 4.3) % 16);
        const col = coralColors[i % coralColors.length]!;
        const cMat = new THREE.MeshStandardMaterial({ color: col, flatShading: true });
        const coral = new THREE.Mesh(
          i % 2 === 0 ? new THREE.DodecahedronGeometry(0.75, 0) : new THREE.ConeGeometry(0.55, 1.3, 6),
          cMat,
        );
        coral.position.set(cx, -1.75, cz);
        world.add(coral);
      }

      // Cute Bobbing Wooden Fishing Boat (Perahu Nelayan)
      const boat = new THREE.Group();
      const hull = new THREE.Mesh(
        new THREE.BoxGeometry(3.8, 0.85, 1.5),
        new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.5 }),
      );
      const trim = new THREE.Mesh(
        new THREE.BoxGeometry(3.95, 0.2, 1.6),
        new THREE.MeshStandardMaterial({ color: 0xfcd03d, roughness: 0.4 }),
      );
      trim.position.y = 0.42;
      const mast = new THREE.Mesh(
        new THREE.CylinderGeometry(0.07, 0.09, 3.6, 6),
        new THREE.MeshStandardMaterial({ color: 0x78350f }),
      );
      mast.position.set(0, 2.0, 0);
      const sail = new THREE.Mesh(
        new THREE.ConeGeometry(1.15, 2.6, 3),
        new THREE.MeshStandardMaterial({ color: 0xfff8eb, roughness: 0.6 }),
      );
      sail.position.set(0.4, 2.3, 0);
      sail.rotation.y = Math.PI * 0.5;
      boat.add(hull, trim, mast, sail);
      boat.position.set(-19, 0.25, 13.5);
      boat.rotation.y = 0.45;
      world.add(boat);
      this.fishingBoat = boat;
    } else if (id === 'samudra_badai') {
      // Iconic Striped 3D Lighthouse with Rotating Light Beam + Storm Clouds!
      const rockCliff = new THREE.Mesh(
        new THREE.DodecahedronGeometry(5.5, 1),
        new THREE.MeshStandardMaterial({ color: 0x1e293b, flatShading: true }),
      );
      rockCliff.scale.set(1.2, 0.9, 1.1);
      rockCliff.position.set(17, 1.4, -14);
      world.add(rockCliff);

      const lh = new THREE.Group();
      lh.position.set(17, 4.2, -14);
      const redMat = new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.5 });
      const whiteMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.5 });
      for (let s = 0; s < 5; s += 1) {
        const rBot = 1.45 - s * 0.12;
        const rTop = 1.33 - s * 0.12;
        const band = new THREE.Mesh(
          new THREE.CylinderGeometry(rTop, rBot, 1.45, 12),
          s % 2 === 0 ? whiteMat : redMat,
        );
        band.position.y = s * 1.45 + 0.72;
        band.castShadow = true;
        lh.add(band);
      }
      const lanternRoom = new THREE.Mesh(
        new THREE.CylinderGeometry(0.9, 0.9, 1.1, 10),
        new THREE.MeshBasicMaterial({ color: 0xfef08a }),
      );
      lanternRoom.position.y = 7.75;
      const cap = new THREE.Mesh(new THREE.ConeGeometry(1.15, 1.1, 10), redMat);
      cap.position.y = 8.8;
      lh.add(lanternRoom, cap);

      // Rotating Volumetric Light Beam Cone!
      const beamPivot = new THREE.Group();
      beamPivot.position.y = 7.75;
      const beamMat = new THREE.MeshBasicMaterial({
        color: 0xfef08a,
        transparent: true,
        opacity: 0.24,
        depthWrite: false,
        side: THREE.DoubleSide,
      });
      const beamCone = new THREE.Mesh(new THREE.ConeGeometry(3.8, 22, 12, 1, true), beamMat);
      beamCone.rotation.z = -Math.PI * 0.5;
      beamCone.position.x = 11;
      const beamCone2 = beamCone.clone();
      beamCone2.rotation.z = Math.PI * 0.5;
      beamCone2.position.x = -11;
      beamPivot.add(beamCone, beamCone2);
      lh.add(beamPivot);
      world.add(lh);
      this.lighthouseBeam = beamPivot;

      // Storm Warning Beacons on Pier
      const warnMat = new THREE.MeshBasicMaterial({ color: 0xff6b4a });
      for (const wx of [-14, 14]) {
        const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.28, 8, 8), warnMat);
        beacon.position.set(wx, DOCK_SURFACE_Y + 1.8, -5.4);
        world.add(beacon);
        const pt = new THREE.PointLight(0xff6b4a, 2.0, 12);
        pt.position.set(wx, DOCK_SURFACE_Y + 2.0, -5.0);
        world.add(pt);
      }

      // Dramatic 3D Storm Clouds overhead
      const cloudMat = new THREE.MeshStandardMaterial({ color: 0x334155, flatShading: true });
      for (let i = 0; i < 6; i += 1) {
        const cloud = new THREE.Group();
        for (let b = 0; b < 3; b += 1) {
          const puff = new THREE.Mesh(new THREE.DodecahedronGeometry(2.4 + b * 0.4, 0), cloudMat);
          puff.position.set((b - 1) * 2.4, (b % 2) * 0.6, 0);
          cloud.add(puff);
        }
        cloud.position.set(-22 + i * 9, 13.5 + (i % 2) * 1.5, -20 - (i % 3) * 4);
        world.add(cloud);
        this.ambientSprites.push(cloud);
      }
    } else if (id === 'kolam_lampion') {
      // Glowing Full Moon + Bamboo Groves + Overhead Red-Gold Lantern Strings + Floating Lotus Lanterns!
      const moon = new THREE.Mesh(
        new THREE.SphereGeometry(4.2, 18, 14),
        new THREE.MeshBasicMaterial({ color: 0xfef3c7 }),
      );
      moon.position.set(-10, 13.5, -40);
      world.add(moon);

      // Tall Bamboo Groves on left & right banks
      const bamMat = new THREE.MeshStandardMaterial({ color: 0x15803d, roughness: 0.55 });
      const leafMat = new THREE.MeshStandardMaterial({ color: 0x4ade80, flatShading: true });
      for (const side of [-1, 1]) {
        for (let i = 0; i < 6; i += 1) {
          const stalk = new THREE.Mesh(
            new THREE.CylinderGeometry(0.14, 0.18, 6.5 + (i % 3) * 1.6, 6),
            bamMat,
          );
          stalk.position.set(side * (14.5 + i * 1.6), 3.6, -8.5 - (i % 2) * 2.2);
          stalk.rotation.z = side * (0.04 + (i % 3) * 0.03);
          world.add(stalk);

          const tuft = new THREE.Mesh(new THREE.ConeGeometry(0.85, 1.3, 5), leafMat);
          tuft.position.set(stalk.position.x, stalk.position.y + 3.4, stalk.position.z);
          world.add(tuft);
        }
      }

      // Crimson Torii / Lantern Arch Posts + Glowing Red & Gold Lanterns!
      const redPillarMat = new THREE.MeshStandardMaterial({ color: 0x991b1b, roughness: 0.45 });
      const lanternRedMat = new THREE.MeshBasicMaterial({ color: 0xff3b30 });
      const lanternGoldMat = new THREE.MeshBasicMaterial({ color: 0xfcd03d });
      for (const px of [-16, 0, 16]) {
        const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.26, 4.8, 8), redPillarMat);
        pillar.position.set(px, DOCK_SURFACE_Y + 2.4, -5.3);
        world.add(pillar);
      }
      const crossBeam = new THREE.Mesh(new THREE.BoxGeometry(34, 0.24, 0.24), redPillarMat);
      crossBeam.position.set(0, DOCK_SURFACE_Y + 4.5, -5.3);
      world.add(crossBeam);

      for (let i = 0; i < 9; i += 1) {
        const lx = -14 + i * 3.5;
        const lantern = new THREE.Mesh(
          new THREE.SphereGeometry(0.42, 10, 8),
          i % 2 === 0 ? lanternRedMat : lanternGoldMat,
        );
        lantern.scale.set(0.95, 1.25, 0.95);
        lantern.position.set(lx, DOCK_SURFACE_Y + 3.85 - Math.sin((i / 8) * Math.PI) * 0.35, -5.1);
        world.add(lantern);
        this.swayingLanterns.push(lantern);
      }
      for (const lx of [-11, 0, 11]) {
        const pt = new THREE.PointLight(0xff7b54, 2.6, 16);
        pt.position.set(lx, DOCK_SURFACE_Y + 3.5, -3.5);
        world.add(pt);
      }

      // Floating Glowing Lotus Lanterns on the Pond!
      const padMat = new THREE.MeshStandardMaterial({ color: 0x166534, roughness: 0.6 });
      const lotusPositions = [
        [-15.5, 4.5],
        [15.8, 5.2],
        [-17.2, 14.2],
        [16.5, 15.6],
        [-12.5, 19.5],
        [12.8, 19.2],
      ];
      for (const [fx, fz] of lotusPositions) {
        const lotus = new THREE.Group();
        const pad = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 0.75, 0.08, 12), padMat);
        const lamp = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.36, 0.42, 8), lanternGoldMat);
        lamp.position.y = 0.24;
        lotus.add(pad, lamp);
        lotus.position.set(fx!, 0.08, fz!);
        world.add(lotus);
        this.floatingLotuses.push(lotus);
      }
    }
  }

  stepVisuals(state: PancingState, dt: number): void {
    if (dt > 0.0001) {
      this.fpsSmoothed = this.fpsSmoothed * 0.9 + Math.min(120, 1 / dt) * 0.1;
    }
    this.animTime += dt;
    if (this.bannerTimer > 0) this.bannerTimer = Math.max(0, this.bannerTimer - dt);
    if (this.shakeTime > 0) this.shakeTime = Math.max(0, this.shakeTime - dt);

    // Update 3D ripples
    for (let i = this.ripples.length - 1; i >= 0; i -= 1) {
      const r = this.ripples[i]!;
      r.age += dt;
      if (r.age >= r.life) {
        this.scene?.remove(r.mesh);
        r.mat.dispose();
        this.ripples.splice(i, 1);
        continue;
      }
      const t = r.age / r.life;
      const sc = 0.35 + t * r.maxScale;
      r.mesh.scale.setScalar(sc);
      r.mat.opacity = Math.max(0, (1 - t) * 0.85);
    }

    // Update 3D splash & burst particles
    for (let i = this.particles.length - 1; i >= 0; i -= 1) {
      const pt = this.particles[i]!;
      pt.life -= dt;
      if (pt.life <= 0) {
        this.scene?.remove(pt.mesh);
        (pt.mesh.material as THREE.Material).dispose();
        this.particles.splice(i, 1);
        continue;
      }
      pt.vy -= pt.gravity * dt;
      pt.mesh.position.x += pt.vx * dt;
      pt.mesh.position.y += pt.vy * dt;
      pt.mesh.position.z += pt.vz * dt;
      const sc = Math.max(0.05, pt.life / pt.maxLife);
      pt.mesh.scale.setScalar(sc);
    }

    // Update leaping caught-fish victory arcs
    for (let i = this.caughtArcs.length - 1; i >= 0; i -= 1) {
      const arc = this.caughtArcs[i]!;
      arc.age += dt;
      if (arc.age >= arc.duration) {
        this.scene?.remove(arc.root);
        disposeObjectTree(arc.root);
        this.caughtArcs.splice(i, 1);
        continue;
      }
      const t = arc.age / arc.duration;
      const x = arc.startX + (arc.endX - arc.startX) * t;
      const z = arc.startZ + (arc.endZ - arc.startZ) * t;
      const y = DOCK_SURFACE_Y * t + Math.sin(t * Math.PI) * arc.peakHeight;
      arc.root.position.set(x, y, z);
      arc.root.rotation.y = Math.atan2(-(arc.endZ - arc.startZ), arc.endX - arc.startX);
      arc.root.rotation.z = (0.5 - t) * 1.4;
      arc.root.rotation.x = t * Math.PI * 2.5;
    }

    // Storm lightning atmosphere
    const venue = PANCING_VENUES[state.venue] ?? PANCING_VENUES.dermaga_senja;
    if (venue.hasLightning) {
      this.lightningTimer -= dt;
      if (this.lightningTimer <= 0) {
        this.lightningFlash = 1.0;
        this.lightningTimer = 5.5 + Math.random() * 6.5;
      }
      if (this.lightningFlash > 0) {
        this.lightningFlash = Math.max(0, this.lightningFlash - dt * 4.5);
      }
    } else {
      this.lightningFlash = 0;
    }

    this.hudSyncTimer += dt;
    if (this.hudSyncTimer >= 0.08) {
      this.hudSyncTimer = 0;
      this.syncDomHud(state);
    }
  }

  render(state: PancingState, reduceMotion: boolean): void {
    if (!this.scene || !this.camera || !this.renderer) return;

    const venue = PANCING_VENUES[state.venue] ?? PANCING_VENUES.dermaga_senja;
    const playerKey = state.players.map((p) => `${p.playerId}:${p.color}`).join(',');
    const desiredKey = `${venue.id}|${state.seed}|${playerKey}`;
    if (this.builtWorldKey !== desiredKey) {
      this.buildWorld(state);
    }

    const cfg = state.config;
    const t = reduceMotion ? 0 : this.animTime;
    const ombakActive = state.ombak.phase === 'active';
    const ombakWorldX = toWorldX(state.ombak.waveX, cfg.worldWidth);

    // 1. Animate 3D Water Surface Vertices & Shimmer Texture
    if (this.waterMesh && this.waterBasePositions) {
      if (this.waterTex && !reduceMotion) {
        this.waterTex.offset.x = (t * 0.045) % 1;
        this.waterTex.offset.y = (t * 0.03) % 1;
      }
      if (!reduceMotion) {
        const pos = this.waterMesh.geometry.attributes.position as THREE.BufferAttribute;
        const arr = pos.array as Float32Array;
        const base = this.waterBasePositions;
        for (let i = 0; i < arr.length; i += 3) {
          const vx = base[i]!;
          const vz = base[i + 2]! + 10;
          arr[i + 1] = sampleWaveHeight(vx, vz, t, venue, ombakActive, ombakWorldX);
        }
        pos.needsUpdate = true;
        this.waterMesh.geometry.computeVertexNormals();
      }
    }

    // 2. Animate Venue Landmarks (Lighthouse, Boat, Lanterns, Lotuses, Storm Lightning)
    if (this.lighthouseBeam && !reduceMotion) {
      this.lighthouseBeam.rotation.y = t * 0.85;
    }
    if (this.fishingBoat && !reduceMotion) {
      this.fishingBoat.position.y = 0.25 + Math.sin(t * 1.8) * 0.16;
      this.fishingBoat.rotation.z = Math.sin(t * 1.4) * 0.08;
      this.fishingBoat.rotation.x = Math.cos(t * 1.2) * 0.05;
    }
    if (!reduceMotion) {
      this.swayingLanterns.forEach((l, idx) => {
        l.rotation.z = Math.sin(t * 2.1 + idx) * 0.1;
      });
      this.floatingLotuses.forEach((l, idx) => {
        l.position.y = 0.08 + Math.sin(t * 1.6 + idx * 1.3) * 0.07;
        l.rotation.y = t * 0.25 + idx;
      });
      this.ambientSprites.forEach((sp, idx) => {
        sp.position.y += Math.sin(t * 1.8 + idx) * 0.004;
      });
    }
    if (this.sunLight && venue.hasLightning && !reduceMotion) {
      this.sunLight.intensity = venue.sunIntensity + this.lightningFlash * 3.2;
      if (this.scene.background instanceof THREE.Color) {
        this.scene.background
          .setHex(venue.skyColor)
          .lerp(new THREE.Color(0xdbeafe), this.lightningFlash * 0.72);
      }
    }

    // 3. Sync Golden Sweet-Spot Ripples
    const activeSpotIds = new Set<number>();
    for (const sp of state.sweetSpots) {
      activeSpotIds.add(sp.id);
      let rig = this.sweetSpotRigs.get(sp.id);
      if (!rig) {
        const root = new THREE.Group();
        const outerRing = new THREE.Mesh(
          new THREE.RingGeometry(1.45, 1.85, 28),
          new THREE.MeshBasicMaterial({
            color: 0xfcd03d,
            transparent: true,
            opacity: 0.78,
            side: THREE.DoubleSide,
          }),
        );
        outerRing.rotation.x = -Math.PI * 0.5;
        const innerRing = new THREE.Mesh(
          new THREE.RingGeometry(0.55, 0.9, 24),
          new THREE.MeshBasicMaterial({
            color: 0xfff8dc,
            transparent: true,
            opacity: 0.9,
            side: THREE.DoubleSide,
          }),
        );
        innerRing.rotation.x = -Math.PI * 0.5;
        root.add(outerRing, innerRing);
        this.scene.add(root);
        rig = { root, outerRing, innerRing };
        this.sweetSpotRigs.set(sp.id, rig);
      }
      const sx = toWorldX(sp.x, cfg.worldWidth);
      const sz = toWorldZ(sp.y, cfg.dockY, cfg.worldHeight);
      const sy = sampleWaveHeight(sx, sz, t, venue, ombakActive, ombakWorldX) + 0.16;
      rig.root.position.set(sx, sy, sz);
      const pulse = reduceMotion ? 1 : 0.9 + Math.sin(t * 4.5 + sp.id) * 0.14;
      rig.outerRing.scale.setScalar(pulse);
      rig.innerRing.scale.setScalar(0.75 + ((t * 0.9 + sp.id * 0.3) % 1) * 0.75);
    }
    for (const [id, rig] of this.sweetSpotRigs.entries()) {
      if (!activeSpotIds.has(id)) {
        this.scene.remove(rig.root);
        disposeObjectTree(rig.root);
        this.sweetSpotRigs.delete(id);
      }
    }

    // 4. Sync 3D Underwater & Breaching Fish Models
    const activeFishIds = new Set<number>();
    for (const fish of state.fish) {
      if (!fish.alive) continue;
      activeFishIds.add(fish.id);
      let rig = this.fishRigs.get(fish.id);
      if (!rig) {
        rig = createFishMesh(
          fish.species.id,
          fish.species.color,
          fish.species.sizeClass,
          fish.species.isJunk,
          fish.isBoss,
        );
        this.scene.add(rig.root);
        this.fishRigs.set(fish.id, rig);
      }

      const fx = toWorldX(fish.x, cfg.worldWidth);
      const fz = toWorldZ(fish.y, cfg.dockY, cfg.worldHeight);
      const baseDepth = fish.isBoss ? -0.58 : fish.species.sizeClass === 'large' ? -0.68 : -0.82;
      const jumpArc =
        fish.jumpPhase > 0
          ? Math.sin(fish.jumpPhase * Math.PI) * (fish.isBoss ? 3.8 : 2.65)
          : 0;
      const swimBob = reduceMotion ? 0 : Math.sin(t * 3.2 + fish.id) * 0.08;
      rig.root.position.set(fx, baseDepth + jumpArc + swimBob, fz);

      const angle =
        fish.hookedByPlayerIds.length > 0
          ? fish.pullDir === -1
            ? Math.PI
            : fish.pullDir === 1
              ? 0
              : Math.PI * 0.5
          : Math.atan2(-fish.vy, fish.vx);
      rig.bodyGroup.rotation.y = angle;
      rig.bodyGroup.rotation.z =
        fish.jumpPhase > 0 ? (fish.jumpPhase - 0.5) * 1.15 : 0;

      if (!reduceMotion) {
        const wagFreq = fish.hookedByPlayerIds.length > 0 ? 18 : 8.5;
        rig.tailPivot.rotation.y = Math.sin(t * wagFreq + fish.id) * 0.48;
      }
      if (rig.auraRing) {
        const pulse = reduceMotion ? 1 : 0.92 + Math.sin(t * 5 + fish.id) * 0.14;
        rig.auraRing.scale.setScalar(pulse);
        rig.auraRing.position.y = -rig.root.position.y + 0.14;
      }
    }
    for (const [id, rig] of this.fishRigs.entries()) {
      if (!activeFishIds.has(id)) {
        this.scene.remove(rig.root);
        disposeObjectTree(rig.root);
        this.fishRigs.delete(id);
      }
    }

    // 5. Update 3D Fisher Characters, Bending Rods, Bezier Fishing Lines & Bobbers
    for (const pl of state.players) {
      const rig = this.fisherRigs.get(pl.playerId);
      if (!rig) continue;

      if (rig.lastMood !== pl.mood) {
        drawFisherFace(rig.faceCanvas, pl.mood);
        rig.faceTex.needsUpdate = true;
        rig.lastMood = pl.mood;
      }

      const dockWx = toWorldX(pl.dockX, cfg.worldWidth);
      rig.root.position.set(dockWx, DOCK_SURFACE_Y, -0.75);

      // Expressive body posture & rod bend physics
      let leanBack = 0;
      let rodPitch = -0.32; // slight upward angle at rest
      let rodYaw = pl.aimOffsetX * 0.35;
      let bendTotal = 0.15;

      if (pl.phase === 'casting') {
        const frac = 1 - Math.max(0, pl.phaseTimerSec) / cfg.castAnimSec;
        const whip = Math.sin(frac * Math.PI);
        leanBack = -0.25 + frac * 0.45;
        rodPitch = -0.85 + frac * 1.15;
        bendTotal = 0.2 + whip * 0.75;
      } else if (pl.phase === 'biting') {
        const jolt = reduceMotion ? 0 : Math.sin(t * 32) * 0.12;
        leanBack = 0.12;
        rodPitch = -0.1 + jolt;
        bendTotal = 0.55 + Math.abs(jolt) * 1.8;
      } else if (pl.phase === 'reeling') {
        const struggle =
          reduceMotion
            ? 0
            : Math.sin(t * (16 + pl.tension * 22) + pl.slotIndex) * (0.04 + pl.tension * 0.08);
        leanBack = -(0.12 + pl.tension * 0.36);
        rodPitch = -0.45 - pl.tension * 0.25 + struggle;
        rodYaw = pl.rodDir * 0.55;
        // Dramatic realistic fishing rod arc proportional to tension!
        bendTotal = 0.35 + pl.tension * 1.65 + struggle;
      } else if (pl.phase === 'catch_popup') {
        const cheer = reduceMotion ? 0 : Math.abs(Math.sin(t * 9)) * 0.25;
        rig.bodyGroup.position.y = cheer;
        rodPitch = -0.75;
        bendTotal = 0.18;
      } else {
        rig.bodyGroup.position.y = reduceMotion ? 0 : Math.sin(t * 2.2 + pl.slotIndex) * 0.03;
      }

      rig.bodyGroup.rotation.x = leanBack;
      rig.bodyGroup.rotation.y = rodYaw * 0.4;
      rig.rodBasePivot.rotation.set(rodPitch, rodYaw, 0);

      // Arms pull with the rod
      rig.leftArm.rotation.x = Math.PI * 0.4 + rodPitch * 0.45;
      rig.rightArm.rotation.x = Math.PI * 0.42 + rodPitch * 0.45;

      // Apply progressive curvature along the 6 rod segments (tip bends most!)
      for (let s = 0; s < rig.rodSegments.length; s += 1) {
        const weight = (s + 1) / rig.rodSegments.length;
        rig.rodSegments[s]!.rotation.x = (bendTotal * weight * 0.48);
      }

      rig.root.updateMatrixWorld(true);
      rig.rodTipMarker.getWorldPosition(this.tmpTip);

      // 3D Aim Guide Arc during idle_cast
      if (pl.phase === 'idle_cast' && state.phase === 'playing') {
        const aimLx = Math.max(48, Math.min(cfg.worldWidth - 48, pl.dockX + pl.aimOffsetX * 130));
        const aimLy = cfg.waterMinY + (cfg.waterMaxY - cfg.waterMinY) * 0.5;
        const aimWx = toWorldX(aimLx, cfg.worldWidth);
        const aimWz = toWorldZ(aimLy, cfg.dockY, cfg.worldHeight);
        const aimWy = sampleWaveHeight(aimWx, aimWz, t, venue, ombakActive, ombakWorldX) + 0.14;

        const overSweet = state.sweetSpots.some(
          (sp) => Math.hypot(aimLx - sp.x, aimLy - sp.y) <= sp.radius,
        );
        rig.aimRingMat.color.set(overSweet ? 0xfcd03d : new THREE.Color(pl.color));

        rig.aimDots.forEach((dot, idx) => {
          const f = (idx + 1) / (rig.aimDots.length + 1);
          const dx = this.tmpTip.x + (aimWx - this.tmpTip.x) * f;
          const dz = this.tmpTip.z + (aimWz - this.tmpTip.z) * f;
          const dy =
            this.tmpTip.y * (1 - f) + aimWy * f + Math.sin(f * Math.PI) * 2.2;
          dot.position.set(dx, dy, dz);
          dot.visible = true;
        });
        rig.aimRing.position.set(aimWx, aimWy, aimWz);
        rig.aimRing.visible = true;
      } else {
        for (const d of rig.aimDots) d.visible = false;
        rig.aimRing.visible = false;
      }

      // 3D Bobber + 3D Catenary / Bezier Fishing Line
      const lineActive =
        pl.phase === 'casting' ||
        pl.phase === 'waiting' ||
        pl.phase === 'biting' ||
        pl.phase === 'reeling';

      if (lineActive) {
        const bx = toWorldX(pl.bobberX, cfg.worldWidth);
        const bz = toWorldZ(pl.bobberY, cfg.dockY, cfg.worldHeight);
        let by = sampleWaveHeight(bx, bz, t, venue, ombakActive, ombakWorldX) + 0.08;

        if (pl.phase === 'casting') {
          const frac = 1 - Math.max(0, pl.phaseTimerSec) / cfg.castAnimSec;
          by += Math.sin(frac * Math.PI) * 4.4;
        } else if (pl.phase === 'biting' && !reduceMotion) {
          by -= Math.abs(Math.sin(t * 28 + pl.slotIndex)) * 0.42;
        } else if (!reduceMotion) {
          by += Math.sin(t * 3.8 + pl.slotIndex) * 0.08;
        }

        rig.bobber.position.set(bx, by, bz);
        rig.bobber.visible = true;
        rig.bobberHalo.visible = pl.phase !== 'casting';
        if (pl.phase === 'biting') {
          const s = reduceMotion ? 1.25 : 1.15 + Math.sin(t * 24) * 0.28;
          rig.bobberHalo.scale.setScalar(s);
        } else {
          rig.bobberHalo.scale.setScalar(1.0);
        }

        // Update 18-point Quadratic Bezier Fishing Line
        const sag = pl.phase === 'reeling' ? Math.max(0.05, 0.55 - pl.tension * 0.52) : 1.15;
        const midX = (this.tmpTip.x + bx) * 0.5;
        const midZ = (this.tmpTip.z + bz) * 0.5;
        const midY = (this.tmpTip.y + by) * 0.5 - sag;

        const posArr = rig.linePositions;
        for (let i = 0; i < LINE_POINTS; i += 1) {
          const u = i / (LINE_POINTS - 1);
          const inv = 1 - u;
          const vib =
            pl.phase === 'reeling' && pl.tension >= cfg.redZoneThreshold && !reduceMotion
              ? Math.sin(t * 50 + i * 1.4) * 0.07 * Math.sin(u * Math.PI)
              : 0;
          posArr[i * 3] = inv * inv * this.tmpTip.x + 2 * inv * u * midX + u * u * bx + vib;
          posArr[i * 3 + 1] = inv * inv * this.tmpTip.y + 2 * inv * u * midY + u * u * by;
          posArr[i * 3 + 2] = inv * inv * this.tmpTip.z + 2 * inv * u * midZ + u * u * bz;
        }
        (rig.line.geometry.attributes.position as THREE.BufferAttribute).needsUpdate = true;
        rig.lineMat.color.setHex(
          pl.phase === 'reeling' && pl.tension >= cfg.redZoneThreshold
            ? 0xff4d36
            : pl.sweetSpotCast
              ? 0xfcd03d
              : 0xffffff,
        );
        rig.line.visible = true;
      } else {
        rig.bobber.visible = false;
        rig.line.visible = false;
      }
    }

    // 6. Update 3D Hazards (Pelikan, Ubur-ubur, Ombak)
    if (this.pelicanRig) {
      const pel = state.pelikan;
      if (pel.phase === 'active') {
        const px = toWorldX(pel.x, cfg.worldWidth);
        const pz = toWorldZ(pel.y, cfg.dockY, cfg.worldHeight);
        const frac = 1 - Math.max(0, pel.timerSec) / cfg.pelikanSwoopSec;
        const py = 8.5 * (1 - frac) + 1.15 * frac;
        this.pelicanRig.root.position.set(px, py, pz);
        this.pelicanRig.root.visible = true;
        const target = state.players.find((p) => p.playerId === pel.targetPlayerId);
        if (target) {
          const tx = toWorldX(target.bobberX, cfg.worldWidth);
          const tz = toWorldZ(target.bobberY, cfg.dockY, cfg.worldHeight);
          this.pelicanRig.root.lookAt(tx, 0.8, tz);
          this.pelicanRig.shadowRing.position.set(tx, 0.16, tz);
          this.pelicanRig.shadowRing.visible = true;
        }
        const flap = reduceMotion ? 0.2 : Math.sin(t * 16) * 0.65;
        this.pelicanRig.leftWing.rotation.z = flap;
        this.pelicanRig.rightWing.rotation.z = -flap;
      } else {
        this.pelicanRig.root.visible = false;
        this.pelicanRig.shadowRing.visible = false;
      }
    }

    if (this.uburRig) {
      const ub = state.ubur;
      if (ub.phase === 'active') {
        const ux = toWorldX(ub.x, cfg.worldWidth);
        const uz = toWorldZ(ub.y, cfg.dockY, cfg.worldHeight);
        const uy = sampleWaveHeight(ux, uz, t, venue, ombakActive, ombakWorldX) - 0.12;
        this.uburRig.root.position.set(ux, uy, uz);
        this.uburRig.root.visible = true;
        const pulse = reduceMotion ? 1 : 0.9 + Math.sin(t * 7) * 0.14;
        this.uburRig.bell.scale.set(pulse, 1 / pulse, pulse);
        if (!reduceMotion) {
          this.uburRig.tentacles.forEach((ten, idx) => {
            ten.rotation.z = Math.sin(t * 6 + idx) * 0.26;
          });
        }
      } else {
        this.uburRig.root.visible = false;
      }
    }

    if (this.ombakRig) {
      if (ombakActive) {
        this.ombakRig.root.visible = true;
        this.ombakRig.root.position.set(ombakWorldX, 0, 0);
        this.ombakRig.root.rotation.y = state.ombak.dir === 1 ? 0 : Math.PI;
      } else {
        this.ombakRig.root.visible = false;
      }
    }

    // 7. Dynamic 3/4 Camera with gentle breathing + shake + Boss drama zoom
    const boss = state.fish.find((f) => f.alive && f.isBoss);
    const swayX = reduceMotion ? 0 : Math.sin(t * 0.42) * 0.55;
    const swayY = reduceMotion ? 0 : Math.cos(t * 0.35) * 0.22;
    const bossPullZ = boss ? -1.4 : 0;
    let sx = 0;
    let sy = 0;
    if (this.shakeTime > 0 && !reduceMotion) {
      sx = (Math.random() * 2 - 1) * this.shakeMag;
      sy = (Math.random() * 2 - 1) * this.shakeMag;
    }

    this.camera.position.set(swayX + sx, 16.0 + swayY + sy, 29.8 + bossPullZ);
    this.camera.lookAt(swayX * 0.25, 0.65, 6.2);

    this.renderer.render(this.scene, this.camera);

    // 8. Projected 3D Labels (Nameplates, Speech Bubbles, Tension Bars, STRIKE!, Boss HP, Hazard Alerts)
    this.renderProjectedLabels(state);
  }

  private projectToScreen(wx: number, wy: number, wz: number): { x: number; y: number } | null {
    if (!this.camera || !this.stageEl) return null;
    this.tmpVec.set(wx, wy, wz);
    this.tmpVec.project(this.camera);
    if (this.tmpVec.z > 1) return null;
    const w = this.stageEl.clientWidth || 1200;
    const h = this.stageEl.clientHeight || 560;
    return {
      x: (this.tmpVec.x * 0.5 + 0.5) * w,
      y: (-this.tmpVec.y * 0.5 + 0.5) * h,
    };
  }

  private renderProjectedLabels(state: PancingState): void {
    if (!this.labelsLayer || !this.camera || !this.stageEl) return;
    const cfg = state.config;
    let html = '';

    // 1. Player Nameplates, Speech Bubbles, Tension Meter & Catch Pop-ups
    for (const pl of state.players) {
      const wx = toWorldX(pl.dockX, cfg.worldWidth);
      const pos = this.projectToScreen(wx, DOCK_SURFACE_Y + 2.8, -0.75);
      if (pos) {
        let topWidget = '';
        if (pl.phase === 'reeling') {
          const fish = state.fish.find((f) => f.id === pl.targetFishId);
          const pct = Math.round(pl.tension * 100);
          const barColor =
            pl.tension >= cfg.redZoneThreshold
              ? '#FF4D36'
              : pl.tension >= cfg.optimalZoneMin
                ? '#FCD03D'
                : '#48BB78';
          const dirArrow = fish?.pullDir === -1 ? '←' : fish?.pullDir === 1 ? '→' : '•';
          topWidget = `
            <div style="display:flex;align-items:center;gap:4px;background:#FFF;border:2.5px solid #1A1A1A;border-radius:10px;padding:2px 6px;box-shadow:2px 2px 0 #1A1A1A;">
              <div style="width:58px;height:10px;background:#E2E8F0;border:1.5px solid #1A1A1A;border-radius:999px;overflow:hidden;">
                <div style="width:${pct}%;height:100%;background:${barColor};"></div>
              </div>
              <span style="font-weight:900;font-size:12px;color:#1A1A1A;">${dirArrow}</span>
            </div>
          `;
        } else if (pl.phase === 'catch_popup' && pl.lastCatch) {
          const c = pl.lastCatch;
          const val = c.value >= 0 ? `+${c.value}` : `${c.value}`;
          topWidget = `
            <div style="background:${c.isJunk ? '#CBD5E1' : '#FCD03D'};color:#1A1A1A;border:2.5px solid #1A1A1A;border-radius:999px;padding:2px 9px;font-weight:900;font-size:12px;white-space:nowrap;box-shadow:2px 2px 0 #1A1A1A;">
              ${escapeHtml(c.icon)} ${escapeHtml(c.speciesName)} ${val}
            </div>
          `;
        } else if (pl.bubbleText) {
          topWidget = `
            <div style="background:#FFFDF5;color:#1A1A1A;border:2.5px solid #1A1A1A;border-radius:12px;padding:2px 8px;font-weight:900;font-size:11px;white-space:nowrap;box-shadow:2px 2px 0 #1A1A1A;">
              ${escapeHtml(pl.bubbleText)}
            </div>
          `;
        }

        html += `
          <div style="position:absolute;left:${pos.x.toFixed(0)}px;top:${pos.y.toFixed(0)}px;transform:translate(-50%,-100%);display:flex;flex-direction:column;align-items:center;gap:3px;">
            ${topWidget}
            <div style="background:${pl.color};color:#1A1A1A;border:2px solid #1A1A1A;border-radius:999px;padding:1px 8px;font-weight:900;font-size:11px;white-space:nowrap;box-shadow:2px 2px 0 #1A1A1A;">
              ${escapeHtml(pl.name)}
            </div>
          </div>
        `;
      }

      // 2. Floating STRIKE! alert right above biting bobber
      if (pl.phase === 'biting') {
        const bx = toWorldX(pl.bobberX, cfg.worldWidth);
        const bz = toWorldZ(pl.bobberY, cfg.dockY, cfg.worldHeight);
        const bPos = this.projectToScreen(bx, 1.35, bz);
        if (bPos) {
          html += `
            <div style="position:absolute;left:${bPos.x.toFixed(0)}px;top:${bPos.y.toFixed(0)}px;transform:translate(-50%,-100%);background:#FCD03D;color:#1A1A1A;border:3px solid #1A1A1A;border-radius:999px;padding:3px 12px;font-weight:900;font-size:13px;white-space:nowrap;box-shadow:3px 3px 0 #1A1A1A;">
              ⚡ STRIKE!
            </div>
          `;
        }
      }
    }

    // 3. Boss Ikan Raksasa Floating HP Bar
    const boss = state.fish.find((f) => f.alive && f.isBoss);
    if (boss) {
      const bx = toWorldX(boss.x, cfg.worldWidth);
      const bz = toWorldZ(boss.y, cfg.dockY, cfg.worldHeight);
      const bPos = this.projectToScreen(bx, 2.2, bz);
      if (bPos) {
        const pct = Math.max(0, Math.min(100, Math.round((boss.stamina / boss.maxStamina) * 100)));
        html += `
          <div style="position:absolute;left:${bPos.x.toFixed(0)}px;top:${bPos.y.toFixed(0)}px;transform:translate(-50%,-100%);display:flex;flex-direction:column;align-items:center;gap:3px;">
            <div style="background:#FF6B4A;color:#FFF;border:2.5px solid #1A1A1A;border-radius:999px;padding:1px 10px;font-weight:900;font-size:11px;white-space:nowrap;box-shadow:2px 2px 0 #1A1A1A;">
              🐋 IKAN RAKSASA · ${pct}%
            </div>
            <div style="width:128px;height:12px;background:#1A1A1A;border:2px solid #1A1A1A;border-radius:999px;overflow:hidden;padding:1px;">
              <div style="width:${pct}%;height:100%;background:#FCD03D;border-radius:999px;"></div>
            </div>
          </div>
        `;
      }
    }

    // 4. Golden Sweet-Spot subtle tag
    for (const sp of state.sweetSpots) {
      const sx = toWorldX(sp.x, cfg.worldWidth);
      const sz = toWorldZ(sp.y, cfg.dockY, cfg.worldHeight);
      const sPos = this.projectToScreen(sx, 0.9, sz);
      if (sPos) {
        html += `
          <div style="position:absolute;left:${sPos.x.toFixed(0)}px;top:${sPos.y.toFixed(0)}px;transform:translate(-50%,-100%);background:rgba(252,208,61,0.92);color:#1A1A1A;border:2px solid #1A1A1A;border-radius:999px;padding:1px 7px;font-weight:900;font-size:10px;white-space:nowrap;">
            ✨ +${sp.bonusPoints}
          </div>
        `;
      }
    }

    // 5. Hazard Telegraphs & Pelican USIR! prompt
    if (state.pelikan.phase === 'telegraph' || state.pelikan.phase === 'active') {
      const target = state.players.find((p) => p.playerId === state.pelikan.targetPlayerId);
      if (target) {
        const px =
          state.pelikan.phase === 'active'
            ? toWorldX(state.pelikan.x, cfg.worldWidth)
            : toWorldX(target.bobberX, cfg.worldWidth);
        const pz =
          state.pelikan.phase === 'active'
            ? toWorldZ(state.pelikan.y, cfg.dockY, cfg.worldHeight)
            : toWorldZ(target.bobberY, cfg.dockY, cfg.worldHeight);
        const pPos = this.projectToScreen(px, state.pelikan.phase === 'active' ? 4.2 : 2.2, pz);
        if (pPos) {
          const msg =
            state.pelikan.phase === 'telegraph'
              ? `🦅 PELIKAN INCAR ${target.name.toUpperCase()}! (${state.pelikan.timerSec.toFixed(1)}d)`
              : '🦅 TAP USIR DI HP!';
          html += `
            <div style="position:absolute;left:${pPos.x.toFixed(0)}px;top:${pPos.y.toFixed(0)}px;transform:translate(-50%,-100%);background:#FF4D36;color:#FFF;border:3px solid #1A1A1A;border-radius:999px;padding:4px 12px;font-weight:900;font-size:12px;white-space:nowrap;box-shadow:3px 3px 0 #1A1A1A;">
              ${escapeHtml(msg)}
            </div>
          `;
        }
      }
    }

    if (state.ombak.phase === 'telegraph') {
      html += `
        <div style="position:absolute;top:14px;left:${state.ombak.dir === 1 ? '18px' : 'auto'};right:${state.ombak.dir === -1 ? '18px' : 'auto'};background:#0BA7CD;color:#FFF;border:3px solid #1A1A1A;border-radius:999px;padding:5px 14px;font-weight:900;font-size:13px;box-shadow:3px 3px 0 #1A1A1A;">
          🌊 AWAS OMBAK BESAR! (${state.ombak.timerSec.toFixed(1)}d)
        </div>
      `;
    }

    if (state.ubur.phase === 'telegraph') {
      html += `
        <div style="position:absolute;bottom:18px;left:${state.ubur.fromLeft ? '18px' : 'auto'};right:${!state.ubur.fromLeft ? '18px' : 'auto'};background:#A855F7;color:#FFF;border:3px solid #1A1A1A;border-radius:999px;padding:5px 14px;font-weight:900;font-size:13px;box-shadow:3px 3px 0 #1A1A1A;">
          🪼 UBUR-UBUR MELINTAS! (${state.ubur.timerSec.toFixed(1)}d)
        </div>
      `;
    }

    this.labelsLayer.innerHTML = html;
  }

  private syncDomHud(state: PancingState): void {
    const venue = PANCING_VENUES[state.venue] ?? PANCING_VENUES.dermaga_senja;
    if (this.hudVenueEl) {
      this.hudVenueEl.textContent = venue.badge;
    }

    if (this.hudRoundEl) {
      const m =
        state.mode === 'kuota' ? 'Kuota Bareng' : state.mode === 'boss' ? 'Ikan Raksasa' : 'Lomba';
      this.hudRoundEl.textContent = `RONDE ${state.round}/${state.totalRounds} · ${m}`;
    }

    if (this.hudScoresEl) {
      if (state.mode === 'kuota') {
        const teamScore = state.players.reduce((acc, p) => acc + p.roundScore, 0);
        const stars = computeCoopQuotaStars(teamScore, state.coopQuota);
        this.hudScoresEl.innerHTML = `
          <div class="bg-[#FCD03D] border-[3px] border-[#1A1A1A] shadow-[3px_3px_0px_#1A1A1A] rounded-full px-4 py-1 flex items-center gap-2 font-extrabold text-sm">
            <span>🤝 KUOTA TIM: ${teamScore}/${state.coopQuota} PTS</span>
            <span class="bg-white border-[2px] border-[#1A1A1A] rounded-full px-2 py-0.5 text-xs">${'★'.repeat(stars)}${'☆'.repeat(3 - stars)}</span>
          </div>
        `;
      } else {
        const top = Math.max(...state.players.map((p) => p.roundScore), 0);
        this.hudScoresEl.innerHTML = state.players
          .map((p) => {
            const lead = top > 0 && p.roundScore === top;
            return `
              <div class="flex items-center gap-1.5 border-[2.5px] border-[#1A1A1A] rounded-full px-2.5 py-1 text-xs font-extrabold shadow-[2px_2px_0px_#1A1A1A] ${lead ? 'bg-[#FCD03D]' : 'bg-white'}">
                <span class="w-4 h-4 rounded-full border border-[#1A1A1A] shrink-0" style="background:${p.color}"></span>
                <span class="truncate max-w-[78px]">${escapeHtml(p.name)}</span>
                <span class="font-display text-sm">${lead ? '👑 ' : ''}${p.roundScore}</span>
              </div>
            `;
          })
          .join('');
      }
    }

    if (this.hudTimerEl) {
      this.hudTimerEl.textContent = `⏱ ${formatClock(state.timeRemainingSec)}`;
      this.hudTimerEl.style.backgroundColor =
        state.timeRemainingSec <= 15 ? '#BA1A1A' : '#FF6B4A';
    }

    if (this.hudBannerEl) {
      if (state.phase === 'countdown') {
        const c = Math.max(1, Math.ceil(state.countdownRemainingSec));
        this.hudBannerEl.classList.remove('hidden');
        this.hudBannerEl.innerHTML = `
          <div class="bg-[#FCD03D] text-[#1A1A1A] border-[5px] border-[#1A1A1A] shadow-[9px_9px_0px_#1A1A1A] rounded-[28px] px-12 py-5 text-center -rotate-2">
            <div class="text-xs font-black uppercase tracking-widest">${escapeHtml(venue.badge)} · RONDE ${state.round}/${state.totalRounds} · PILIH UMPAN DI HP!</div>
            <div class="font-display text-8xl leading-none mt-1">${c}</div>
          </div>
        `;
      } else if (state.phase === 'round_end') {
        const last = state.roundsHistory[state.roundsHistory.length - 1];
        const headline =
          state.mode === 'kuota'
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
      const lines = [
        `DEBUG 3D [D] | FPS:${Math.round(this.fpsSmoothed)} | Venue:${state.venue} | Fish:${state.fish.filter((f) => f.alive).length} | Spots:${state.sweetSpots.length}`,
        `Hazards | Pelikan:${state.pelikan.phase} | Ubur:${state.ubur.phase} | Ombak:${state.ombak.phase}`,
        ...state.players.map(
          (p) =>
            `${p.name.slice(0, 6).padEnd(6)} ph:${p.phase.padEnd(7)} T:${Math.round(p.tension * 100)}% mood:${p.mood.padEnd(6)} ss:${p.sweetSpotHits} qs:${p.quickStrikes}`,
        ),
      ];
      this.hudDebugEl.textContent = lines.join('\n');
    }

    if (this.hudFooterEl) {
      const bossAlive = state.fish.some((f) => f.alive && f.isBoss);
      this.hudFooterEl.textContent = bossAlive
        ? '🐋 IKAN RAKSASA MUNCUL! Keroyok bareng untuk bagi 260 poin!'
        : '🎣 Geser Atas: Lempar · 🎯 Incar Riak Emas (+25) · ⚡ Tarik Kilat <0.35d (+15)';
    }
  }
}
