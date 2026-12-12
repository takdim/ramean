import * as THREE from 'three';
import { ARUNG_MODES } from './config';
import {
  sampleRiverCenterX,
  sampleRiverElevation,
  sampleRiverHalfWidth,
  type RiverLevelDef,
} from './levels';
import {
  computeArungStars,
  computeRingLandingPoint,
  getPlayerRaft,
  getPlayerWorldSeatPos,
  getSoloRaceRank,
  type ArungMood,
  type ArungPlayerState,
  type ArungSimEvent,
  type ArungState,
} from './simulation';

interface SoloRaftRig {
  root: THREE.Group;
  innerWater: THREE.Mesh;
  boostRing: THREE.Mesh;
  hullMat: THREE.MeshStandardMaterial;
  shadowRing: THREE.Mesh;
}

interface PaddlerRig {
  root: THREE.Group;
  bodyGroup: THREE.Group;
  paddlePivot: THREE.Group;
  leftArm: THREE.Mesh;
  rightArm: THREE.Mesh;
  faceCanvas: HTMLCanvasElement;
  faceTex: THREE.CanvasTexture;
  lastMood: ArungMood | null;
  aimDots: THREE.Mesh[];
  aimRing: THREE.Mesh;
}

interface CrocRig {
  id: string;
  root: THREE.Group;
  tail: THREE.Mesh;
  jaw: THREE.Mesh;
}

interface GeyserRig {
  id: string;
  root: THREE.Group;
  column: THREE.Mesh;
  warnRing: THREE.Mesh;
}

interface GateRig {
  id: string;
  root: THREE.Group;
  leftBar: THREE.Mesh;
  rightBar: THREE.Mesh;
  gapMarker: THREE.Mesh;
  s: number;
}

interface TreasureRig {
  id: string;
  root: THREE.Group;
  beam: THREE.Mesh | null;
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

function createWaterTexture(river: RiverLevelDef): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  const hexMain = `#${river.palette.waterColor.toString(16).padStart(6, '0')}`;
  const hexDeep = `#${river.palette.waterDeepColor.toString(16).padStart(6, '0')}`;
  const hexFoam = `#${river.palette.foamColor.toString(16).padStart(6, '0')}`;

  const grad = ctx.createLinearGradient(0, 0, 256, 0);
  grad.addColorStop(0, hexFoam);
  grad.addColorStop(0.08, hexMain);
  grad.addColorStop(0.5, hexDeep);
  grad.addColorStop(0.92, hexMain);
  grad.addColorStop(1, hexFoam);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);

  // Flowing rapids foam streaks
  ctx.strokeStyle = 'rgba(255,255,255,0.45)';
  ctx.lineWidth = 4;
  ctx.lineCap = 'round';
  const streaks = [
    [38, 12, 34, 70],
    [94, 48, 98, 124],
    [156, 18, 150, 94],
    [214, 62, 220, 146],
    [66, 145, 72, 226],
    [130, 132, 126, 212],
    [188, 174, 194, 244],
    [24, 182, 28, 240],
  ];
  for (const [x1, y1, x2, y2] of streaks) {
    ctx.beginPath();
    ctx.moveTo(x1!, y1!);
    ctx.lineTo(x2!, y2!);
    ctx.stroke();
  }

  // Sparkle ripples
  ctx.fillStyle = 'rgba(255,255,255,0.34)';
  for (let i = 0; i < 16; i += 1) {
    const rx = ((i * 53 + 27) % 220) + 18;
    const ry = (i * 37 + 19) % 244;
    ctx.beginPath();
    ctx.ellipse(rx, ry, 5, 11, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1, Math.round(river.length / 8));
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function drawPaddlerFace(canvas: HTMLCanvasElement, mood: ArungMood): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  ctx.clearRect(0, 0, 128, 128);

  // Soft rosy cheeks
  ctx.fillStyle = 'rgba(255, 118, 117, 0.45)';
  ctx.beginPath();
  ctx.ellipse(26, 76, 11, 7, 0, 0, Math.PI * 2);
  ctx.ellipse(102, 76, 11, 7, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = '#1A1A1A';
  ctx.fillStyle = '#1A1A1A';
  ctx.lineWidth = 6;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  if (mood === 'panic') {
    // Wide scared eyes + O mouth
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.arc(42, 54, 13, 0, Math.PI * 2);
    ctx.arc(86, 54, 13, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#1A1A1A';
    ctx.beginPath();
    ctx.arc(42, 54, 5, 0, Math.PI * 2);
    ctx.arc(86, 54, 5, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#FF5964';
    ctx.beginPath();
    ctx.ellipse(64, 92, 14, 17, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  } else if (mood === 'dizzy') {
    // X eyes + squiggle mouth
    const drawX = (cx: number, cy: number) => {
      ctx.beginPath();
      ctx.moveTo(cx - 10, cy - 10);
      ctx.lineTo(cx + 10, cy + 10);
      ctx.moveTo(cx + 10, cy - 10);
      ctx.lineTo(cx - 10, cy + 10);
      ctx.stroke();
    };
    drawX(42, 54);
    drawX(86, 54);
    ctx.beginPath();
    ctx.moveTo(42, 92);
    ctx.quadraticCurveTo(53, 82, 64, 92);
    ctx.quadraticCurveTo(75, 102, 86, 92);
    ctx.stroke();
  } else if (mood === 'hyped' || mood === 'hero') {
    // Happy curved eyes + big open grin
    ctx.beginPath();
    ctx.arc(42, 58, 11, Math.PI * 1.1, Math.PI * 1.9);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(86, 58, 11, Math.PI * 1.1, Math.PI * 1.9);
    ctx.stroke();

    ctx.fillStyle = '#FF6B6B';
    ctx.beginPath();
    ctx.arc(64, 78, 19, 0.1 * Math.PI, 0.9 * Math.PI);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (mood === 'paddle') {
    // Determined brows + focused grin
    ctx.beginPath();
    ctx.moveTo(28, 40);
    ctx.lineTo(52, 47);
    ctx.moveTo(100, 40);
    ctx.lineTo(76, 47);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(42, 58, 7, 0, Math.PI * 2);
    ctx.arc(86, 58, 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(48, 86);
    ctx.quadraticCurveTo(64, 94, 80, 86);
    ctx.stroke();
  } else {
    // Chill cheerful eyes & smile
    ctx.beginPath();
    ctx.arc(42, 55, 7.5, 0, Math.PI * 2);
    ctx.arc(86, 55, 7.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.arc(45, 52, 2.5, 0, Math.PI * 2);
    ctx.arc(89, 52, 2.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(64, 76, 15, 0.18 * Math.PI, 0.82 * Math.PI);
    ctx.stroke();
  }
}

function buildRiverRibbonGeometry(river: RiverLevelDef): THREE.BufferGeometry {
  const step = 2.0;
  const startS = -10;
  const endS = river.length + 28;
  const count = Math.floor((endS - startS) / step) + 1;

  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let i = 0; i < count; i += 1) {
    const s = startS + i * step;
    const cx = sampleRiverCenterX(river, Math.max(0, Math.min(river.length, s)));
    const hw = sampleRiverHalfWidth(river, Math.max(0, Math.min(river.length, s))) + 0.9;
    const y = sampleRiverElevation(river, Math.max(0, Math.min(river.length, s)));
    const z = -s;
    const v = s / 8;

    positions.push(cx - hw, y, z);
    uvs.push(0, v);
    positions.push(cx + hw, y, z);
    uvs.push(1, v);

    if (i < count - 1) {
      const a = i * 2;
      const b = a + 1;
      const c = a + 2;
      const d = a + 3;
      indices.push(a, b, c, b, d, c);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function buildBankGeometry(river: RiverLevelDef, side: -1 | 1): {
  wallGeo: THREE.BufferGeometry;
  topGeo: THREE.BufferGeometry;
} {
  const step = 2.5;
  const startS = -12;
  const endS = river.length + 30;
  const count = Math.floor((endS - startS) / step) + 1;

  const wallPos: number[] = [];
  const wallIdx: number[] = [];
  const topPos: number[] = [];
  const topIdx: number[] = [];

  for (let i = 0; i < count; i += 1) {
    const s = startS + i * step;
    const cs = Math.max(0, Math.min(river.length, s));
    const cx = sampleRiverCenterX(river, cs);
    const hw = sampleRiverHalfWidth(river, cs);
    const y = sampleRiverElevation(river, cs);
    const z = -s;
    const cliffH = 2.5 + Math.sin(s * 0.14 + side) * 0.7;

    const innerX = cx + side * hw;
    const midX = cx + side * (hw + 1.8);
    const outerX = cx + side * (hw + 22);

    wallPos.push(innerX, y - 1.2, z);
    wallPos.push(midX, y + cliffH, z);

    topPos.push(midX, y + cliffH, z);
    topPos.push(outerX, y + cliffH + 1.4, z);

    if (i < count - 1) {
      const a = i * 2;
      const b = a + 1;
      const c = a + 2;
      const d = a + 3;
      if (side === -1) {
        wallIdx.push(a, c, b, b, c, d);
        topIdx.push(a, c, b, b, c, d);
      } else {
        wallIdx.push(a, b, c, b, d, c);
        topIdx.push(a, b, c, b, d, c);
      }
    }
  }

  const wallGeo = new THREE.BufferGeometry();
  wallGeo.setAttribute('position', new THREE.Float32BufferAttribute(wallPos, 3));
  wallGeo.setIndex(wallIdx);
  wallGeo.computeVertexNormals();

  const topGeo = new THREE.BufferGeometry();
  topGeo.setAttribute('position', new THREE.Float32BufferAttribute(topPos, 3));
  topGeo.setIndex(topIdx);
  topGeo.computeVertexNormals();

  return { wallGeo, topGeo };
}

function createRaftMesh(): {
  root: THREE.Group;
  innerWater: THREE.Mesh;
  boostRing: THREE.Mesh;
  hullMat: THREE.MeshStandardMaterial;
} {
  const root = new THREE.Group();

  const hullMat = new THREE.MeshStandardMaterial({
    color: 0xffb703,
    roughness: 0.35,
    metalness: 0.05,
  });
  const stripeMat = new THREE.MeshStandardMaterial({
    color: 0xfb5607,
    roughness: 0.4,
  });
  const floorMat = new THREE.MeshStandardMaterial({
    color: 0x334155,
    roughness: 0.75,
  });

  // Left & Right inflatable side pontoons
  const sideGeo = new THREE.CapsuleGeometry(0.46, 2.35, 8, 14);
  sideGeo.rotateX(Math.PI / 2);

  const leftTube = new THREE.Mesh(sideGeo, hullMat);
  leftTube.position.set(-1.12, 0.38, 0);
  leftTube.castShadow = true;
  leftTube.receiveShadow = true;
  root.add(leftTube);

  const rightTube = new THREE.Mesh(sideGeo, hullMat);
  rightTube.position.set(1.12, 0.38, 0);
  rightTube.castShadow = true;
  rightTube.receiveShadow = true;
  root.add(rightTube);

  // Bow (front -Z) & Stern (rear +Z) curved cross tubes
  const endGeo = new THREE.CapsuleGeometry(0.45, 1.85, 8, 14);
  endGeo.rotateZ(Math.PI / 2);

  const bowTube = new THREE.Mesh(endGeo, stripeMat);
  bowTube.position.set(0, 0.5, -1.35);
  bowTube.castShadow = true;
  root.add(bowTube);

  const sternTube = new THREE.Mesh(endGeo, stripeMat);
  sternTube.position.set(0, 0.42, 1.35);
  sternTube.castShadow = true;
  root.add(sternTube);

  // Interior floor + cross thwarts
  const floor = new THREE.Mesh(new THREE.BoxGeometry(2.15, 0.16, 2.7), floorMat);
  floor.position.set(0, 0.14, 0);
  floor.receiveShadow = true;
  root.add(floor);

  const thwartMat = new THREE.MeshStandardMaterial({ color: 0xfb8500, roughness: 0.45 });
  for (const tz of [-0.45, 0.45]) {
    const thwart = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 1.9, 10), thwartMat);
    thwart.rotation.z = Math.PI / 2;
    thwart.position.set(0, 0.32, tz);
    root.add(thwart);
  }

  // Rising bilge water plane inside the raft
  const innerWater = new THREE.Mesh(
    new THREE.BoxGeometry(1.92, 0.08, 2.45),
    new THREE.MeshStandardMaterial({
      color: 0x00b4d8,
      transparent: true,
      opacity: 0.78,
      roughness: 0.15,
    }),
  );
  innerWater.position.set(0, 0.2, 0);
  innerWater.visible = false;
  root.add(innerWater);

  // Golden Sync-Boost aura ring around raft
  const boostRing = new THREE.Mesh(
    new THREE.TorusGeometry(1.95, 0.09, 8, 28),
    new THREE.MeshBasicMaterial({ color: 0xffd23f, transparent: true, opacity: 0.85 }),
  );
  boostRing.rotation.x = Math.PI / 2;
  boostRing.position.y = 0.25;
  boostRing.visible = false;
  root.add(boostRing);

  return { root, innerWater, boostRing, hullMat };
}

function createSoloKayakMesh(playerColor: string): {
  root: THREE.Group;
  innerWater: THREE.Mesh;
  boostRing: THREE.Mesh;
  hullMat: THREE.MeshStandardMaterial;
} {
  const root = new THREE.Group();
  const accentHex = new THREE.Color(playerColor || '#FF6B4A').getHex();
  const hullMat = new THREE.MeshStandardMaterial({
    color: accentHex,
    roughness: 0.34,
    metalness: 0.08,
  });
  const trimMat = new THREE.MeshStandardMaterial({ color: 0xfffdf5, roughness: 0.38 });
  const floorMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.72 });

  const sideGeo = new THREE.CapsuleGeometry(0.32, 1.55, 8, 12);
  sideGeo.rotateX(Math.PI / 2);

  const leftTube = new THREE.Mesh(sideGeo, hullMat);
  leftTube.position.set(-0.62, 0.28, 0);
  leftTube.castShadow = true;
  root.add(leftTube);

  const rightTube = new THREE.Mesh(sideGeo, hullMat);
  rightTube.position.set(0.62, 0.28, 0);
  rightTube.castShadow = true;
  root.add(rightTube);

  const endGeo = new THREE.CapsuleGeometry(0.31, 0.92, 8, 12);
  endGeo.rotateZ(Math.PI / 2);

  const bowTube = new THREE.Mesh(endGeo, trimMat);
  bowTube.position.set(0, 0.36, -0.95);
  bowTube.castShadow = true;
  root.add(bowTube);

  const sternTube = new THREE.Mesh(endGeo, trimMat);
  sternTube.position.set(0, 0.3, 0.95);
  sternTube.castShadow = true;
  root.add(sternTube);

  const floor = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.14, 1.8), floorMat);
  floor.position.set(0, 0.12, 0);
  root.add(floor);

  const innerWater = new THREE.Mesh(
    new THREE.BoxGeometry(1.02, 0.07, 1.56),
    new THREE.MeshStandardMaterial({
      color: 0x00b4d8,
      transparent: true,
      opacity: 0.8,
      roughness: 0.15,
    }),
  );
  innerWater.position.set(0, 0.18, 0);
  innerWater.visible = false;
  root.add(innerWater);

  const boostRing = new THREE.Mesh(
    new THREE.TorusGeometry(1.25, 0.08, 8, 24),
    new THREE.MeshBasicMaterial({ color: 0xffd23f, transparent: true, opacity: 0.9 }),
  );
  boostRing.rotation.x = Math.PI / 2;
  boostRing.position.y = 0.22;
  boostRing.visible = false;
  root.add(boostRing);

  return { root, innerWater, boostRing, hullMat };
}

function createPaddlerRig(player: ArungPlayerState, scene: THREE.Scene): PaddlerRig {
  const root = new THREE.Group();
  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  const colorNum = new THREE.Color(player.color || '#FF6B4A').getHex();
  const bodyMat = new THREE.MeshStandardMaterial({ color: colorNum, roughness: 0.42 });
  const vestMat = new THREE.MeshStandardMaterial({ color: 0xff9f1c, roughness: 0.55 });
  const helmetMat = new THREE.MeshStandardMaterial({ color: colorNum, roughness: 0.25 });

  // Chubby torso
  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.32, 0.34, 8, 12), bodyMat);
  torso.position.y = 0.48;
  torso.castShadow = true;
  bodyGroup.add(torso);

  // Life-jacket vest wrap
  const vest = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.35, 0.34, 12), vestMat);
  vest.position.y = 0.45;
  vest.castShadow = true;
  bodyGroup.add(vest);

  // Head
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.3, 14, 12), bodyMat);
  head.position.y = 0.96;
  head.castShadow = true;
  bodyGroup.add(head);

  // Rafting helmet
  const helmet = new THREE.Mesh(
    new THREE.SphereGeometry(0.33, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.58),
    helmetMat,
  );
  helmet.position.y = 0.99;
  helmet.castShadow = true;
  bodyGroup.add(helmet);

  // 2D Canvas face decal facing slightly upward/back toward camera or forward
  const faceCanvas = document.createElement('canvas');
  faceCanvas.width = 128;
  faceCanvas.height = 128;
  drawPaddlerFace(faceCanvas, 'chill');
  const faceTex = new THREE.CanvasTexture(faceCanvas);
  faceTex.colorSpace = THREE.SRGBColorSpace;

  const facePlane = new THREE.Mesh(
    new THREE.PlaneGeometry(0.46, 0.46),
    new THREE.MeshBasicMaterial({ map: faceTex, transparent: true }),
  );
  // Placed slightly above/rear-angled so camera sees expressions clearly!
  facePlane.position.set(0, 0.96, 0.31);
  bodyGroup.add(facePlane);

  // Arms
  const armGeo = new THREE.CapsuleGeometry(0.09, 0.28, 6, 8);
  const leftArm = new THREE.Mesh(armGeo, bodyMat);
  leftArm.position.set(-0.36, 0.56, 0);
  leftArm.rotation.z = 0.35;
  bodyGroup.add(leftArm);

  const rightArm = new THREE.Mesh(armGeo, bodyMat);
  rightArm.position.set(0.36, 0.56, 0);
  rightArm.rotation.z = -0.35;
  bodyGroup.add(rightArm);

  // 3D Paddle (shaft + colorful blade) mounted on player's side!
  const paddlePivot = new THREE.Group();
  const sideSign = player.side === 'left' ? -1 : 1;
  paddlePivot.position.set(sideSign * 0.38, 0.58, -0.05);

  const shaft = new THREE.Mesh(
    new THREE.CylinderGeometry(0.038, 0.038, 1.55, 8),
    new THREE.MeshStandardMaterial({ color: 0xdeb887, roughness: 0.6 }),
  );
  shaft.position.set(sideSign * 0.35, -0.25, 0);
  shaft.rotation.z = sideSign * 0.58;
  paddlePivot.add(shaft);

  const blade = new THREE.Mesh(
    new THREE.BoxGeometry(0.26, 0.52, 0.06),
    new THREE.MeshStandardMaterial({ color: colorNum, roughness: 0.3 }),
  );
  blade.position.set(sideSign * 0.78, -0.82, 0);
  blade.rotation.z = sideSign * 0.58;
  blade.castShadow = true;
  paddlePivot.add(blade);
  bodyGroup.add(paddlePivot);

  // Aim arc dots + ring for 3D Life-Ring throw
  const aimDots: THREE.Mesh[] = [];
  const dotGeo = new THREE.SphereGeometry(0.14, 8, 8);
  const dotMat = new THREE.MeshBasicMaterial({ color: 0xffd23f });
  for (let i = 0; i < 9; i += 1) {
    const dot = new THREE.Mesh(dotGeo, dotMat);
    dot.visible = false;
    scene.add(dot);
    aimDots.push(dot);
  }
  const aimRing = new THREE.Mesh(
    new THREE.TorusGeometry(0.95, 0.1, 8, 22),
    new THREE.MeshBasicMaterial({ color: 0x06d6a0 }),
  );
  aimRing.rotation.x = Math.PI / 2;
  aimRing.visible = false;
  scene.add(aimRing);

  return {
    root,
    bodyGroup,
    paddlePivot,
    leftArm,
    rightArm,
    faceCanvas,
    faceTex,
    lastMood: 'chill',
    aimDots,
    aimRing,
  };
}

function createCrocMesh(): { root: THREE.Group; tail: THREE.Mesh; jaw: THREE.Mesh } {
  const root = new THREE.Group();
  const bodyMat = new THREE.MeshStandardMaterial({ color: 0x2d6a4f, roughness: 0.55 });
  const ridgeMat = new THREE.MeshStandardMaterial({ color: 0x52b788, roughness: 0.5 });
  const eyeMat = new THREE.MeshBasicMaterial({ color: 0xffe066 });

  const body = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.55, 0.95), bodyMat);
  body.position.y = 0.25;
  body.castShadow = true;
  root.add(body);

  // Bumpy back scales
  for (let i = -2; i <= 2; i += 1) {
    const spike = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.28, 5), ridgeMat);
    spike.position.set(i * 0.36, 0.62, 0);
    root.add(spike);
  }

  // Snout + animated snapping jaw
  const snout = new THREE.Mesh(new THREE.BoxGeometry(1.05, 0.26, 0.72), bodyMat);
  snout.position.set(1.42, 0.32, 0);
  root.add(snout);

  const jaw = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.18, 0.66), ridgeMat);
  jaw.position.set(1.38, 0.12, 0);
  root.add(jaw);

  // Eyes
  for (const ez of [-0.26, 0.26]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.12, 8, 8), eyeMat);
    eye.position.set(0.92, 0.58, ez);
    root.add(eye);
  }

  // Swishing tail
  const tail = new THREE.Mesh(new THREE.ConeGeometry(0.42, 1.5, 6), bodyMat);
  tail.rotation.z = Math.PI / 2;
  tail.position.set(-1.65, 0.24, 0);
  root.add(tail);

  return { root, tail, jaw };
}

function createTreasureMesh(kind: 'coin' | 'chest' | 'crown'): THREE.Group {
  const g = new THREE.Group();
  if (kind === 'coin') {
    const coin = new THREE.Mesh(
      new THREE.CylinderGeometry(0.55, 0.55, 0.16, 16),
      new THREE.MeshStandardMaterial({ color: 0xffd23f, metalness: 0.55, roughness: 0.22 }),
    );
    coin.rotation.x = Math.PI / 2;
    coin.castShadow = true;
    g.add(coin);
  } else if (kind === 'chest') {
    const base = new THREE.Mesh(
      new THREE.BoxGeometry(1.1, 0.65, 0.8),
      new THREE.MeshStandardMaterial({ color: 0x9c5a21, roughness: 0.6 }),
    );
    const lid = new THREE.Mesh(
      new THREE.BoxGeometry(1.16, 0.26, 0.84),
      new THREE.MeshStandardMaterial({ color: 0xffd23f, metalness: 0.45, roughness: 0.3 }),
    );
    lid.position.y = 0.4;
    base.castShadow = true;
    g.add(base, lid);
  } else {
    const band = new THREE.Mesh(
      new THREE.CylinderGeometry(0.62, 0.5, 0.45, 8),
      new THREE.MeshStandardMaterial({
        color: 0xffd23f,
        emissive: 0x664400,
        metalness: 0.6,
        roughness: 0.2,
      }),
    );
    const gem = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.26, 0),
      new THREE.MeshStandardMaterial({ color: 0xff4d6d, emissive: 0x550011 }),
    );
    gem.position.y = 0.42;
    band.castShadow = true;
    g.add(band, gem);
  }
  return g;
}

export class ArungJeramRenderer {
  private container: HTMLElement | null = null;
  private canvasWrap: HTMLDivElement | null = null;
  private hudOverlay: HTMLDivElement | null = null;
  private labelsLayer: HTMLDivElement | null = null;

  private renderer: THREE.WebGLRenderer | null = null;
  private scene: THREE.Scene | null = null;
  private camera: THREE.PerspectiveCamera | null = null;
  private resizeObserver: ResizeObserver | null = null;

  private worldGroup: THREE.Group | null = null;
  private waterTex: THREE.CanvasTexture | null = null;
  private raftGroup: THREE.Group | null = null;
  private raftInnerWater: THREE.Mesh | null = null;
  private raftBoostRing: THREE.Mesh | null = null;
  private raftHullMat: THREE.MeshStandardMaterial | null = null;
  private raftShadowRing: THREE.Mesh | null = null;
  private soloRaftRigs = new Map<string, SoloRaftRig>();

  private builtRiverId: string | null = null;
  private paddlerRigs = new Map<string, PaddlerRig>();
  private logMeshes = new Map<string, THREE.Group>();
  private whirlpoolMeshes: Array<{ mesh: THREE.Mesh; spinDir: number }> = [];
  private crocRigs: CrocRig[] = [];
  private geyserRigs: GeyserRig[] = [];
  private gateRigs: GateRig[] = [];
  private treasureRigs: TreasureRig[] = [];
  private ringMeshes = new Map<number, THREE.Mesh>();
  private particles: Particle3D[] = [];

  private camPos = new THREE.Vector3(0, 14, 10);
  private camTarget = new THREE.Vector3(0, 0, -16);
  private shakeTime = 0;
  private shakeMag = 0;
  private animTime = 0;

  mount(container: HTMLElement): void {
    if (!container) return;
    this.container = container;
    container.innerHTML = '';
    container.style.position = 'relative';
    container.style.overflow = 'hidden';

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

    const camera = new THREE.PerspectiveCamera(48, w / h, 0.5, 220);
    this.camera = camera;

    const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(w, h);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    wrap.appendChild(renderer.domElement);
    this.renderer = renderer;

    if (typeof ResizeObserver !== 'undefined') {
      this.resizeObserver = new ResizeObserver(() => {
        if (!this.container || !this.renderer || !this.camera) return;
        const nw = Math.max(320, this.container.clientWidth);
        const nh = Math.max(240, this.container.clientHeight);
        this.camera.aspect = nw / nh;
        this.camera.updateProjectionMatrix();
        this.renderer.setSize(nw, nh);
      });
      this.resizeObserver.observe(container);
    }
  }

  resetVisuals(): void {
    this.builtRiverId = null;
    this.shakeTime = 0;
    this.shakeMag = 0;
    this.clearParticles();
    this.ringMeshes.clear();
  }

  unmount(): void {
    this.resizeObserver?.disconnect();
    this.resizeObserver = null;
    this.clearParticles();
    if (this.renderer) {
      this.renderer.dispose();
      this.renderer = null;
    }
    this.scene = null;
    this.camera = null;
    this.worldGroup = null;
    this.paddlerRigs.clear();
    this.soloRaftRigs.clear();
    this.logMeshes.clear();
    this.ringMeshes.clear();
    this.builtRiverId = null;
    if (this.container) {
      this.container.innerHTML = '';
      this.container = null;
    }
  }

  private clearParticles(): void {
    if (this.scene) {
      for (const p of this.particles) {
        this.scene.remove(p.mesh);
      }
    }
    this.particles = [];
  }

  private spawnBurst(
    x: number,
    y: number,
    z: number,
    color: number,
    count: number,
    speed = 6,
    size = 0.22,
  ): void {
    if (!this.scene) return;
    const geo = new THREE.SphereGeometry(size, 6, 6);
    const mat = new THREE.MeshBasicMaterial({ color });
    for (let i = 0; i < count; i += 1) {
      const m = new THREE.Mesh(geo, mat);
      m.position.set(x, y, z);
      const ang = (i / Math.max(1, count)) * Math.PI * 2 + Math.random() * 0.6;
      const spd = speed * (0.45 + Math.random() * 0.7);
      this.scene.add(m);
      this.particles.push({
        mesh: m,
        vx: Math.cos(ang) * spd,
        vy: 2.5 + Math.random() * speed * 0.85,
        vz: Math.sin(ang) * spd,
        life: 0.45 + Math.random() * 0.35,
        maxLife: 0.75,
        gravity: 16,
      });
    }
  }

  spawnEventEffects(events: ArungSimEvent[], state: ArungState): void {
    for (const ev of events) {
      if (ev.type === 'paddle') {
        const y = sampleRiverElevation(state.river, ev.s) + 0.3;
        this.spawnBurst(ev.x, y, -ev.s, 0xe8fbff, 6, 4.2, 0.16);
      } else if (ev.type === 'sync_boost') {
        const y = sampleRiverElevation(state.river, ev.s) + 0.5;
        this.spawnBurst(ev.x, y, -ev.s, 0xffd23f, 14, 7.2, 0.22);
      } else if (ev.type === 'hop' || ev.type === 'ramp_launch') {
        const y = sampleRiverElevation(state.river, ev.s) + 0.4;
        this.spawnBurst(ev.x, y, -ev.s, 0xffffff, 14, 6.8, 0.22);
      } else if (ev.type === 'bail') {
        const y = sampleRiverElevation(state.river, ev.s) + 0.6;
        this.spawnBurst(ev.x, y, -ev.s, 0x4cc9f0, 12, 6.2, 0.2);
      } else if (ev.type === 'rock_hit' || ev.type === 'croc_bite' || ev.type === 'geyser_blast') {
        const y = sampleRiverElevation(state.river, ev.s) + 0.7;
        this.spawnBurst(ev.x, y, -ev.s, 0xffffff, 18, 8.0, 0.25);
        this.shakeTime = 0.28;
        this.shakeMag = 0.42;
      } else if (ev.type === 'log_break' || ev.type === 'whack') {
        const y = sampleRiverElevation(state.river, ev.s) + 0.6;
        this.spawnBurst(ev.x, y, -ev.s, 0xc97a3a, 16, 8.2, 0.24);
        this.shakeTime = 0.18;
        this.shakeMag = 0.26;
      } else if (ev.type === 'overboard' || ev.type === 'capsize') {
        const y = sampleRiverElevation(state.river, ev.s) + 0.5;
        this.spawnBurst(ev.x, y, -ev.s, 0x90e0ef, 22, 8.6, 0.26);
        this.shakeTime = 0.34;
        this.shakeMag = 0.52;
      } else if (ev.type === 'treasure') {
        const y = sampleRiverElevation(state.river, ev.s) + ev.y + 0.5;
        this.spawnBurst(ev.x, y, -ev.s, 0xffd23f, 16, 7.0, 0.22);
      } else if (ev.type === 'rescue' || ev.type === 'checkpoint') {
        const y = sampleRiverElevation(state.river, ev.s) + 1.0;
        this.spawnBurst(ev.x, y, -ev.s, 0x06d6a0, 18, 7.5, 0.22);
      } else if (ev.type === 'waterfall_drop') {
        const y = sampleRiverElevation(state.river, ev.s) + 0.8;
        this.spawnBurst(ev.x, y, -ev.s, 0xffffff, 26, 9.5, 0.28);
        this.shakeTime = 0.3;
        this.shakeMag = 0.38;
      }
    }
  }

  private buildWorld(state: ArungState): void {
    const scene = this.scene;
    if (!scene) return;

    // Clear old scene contents
    while (scene.children.length > 0) {
      scene.remove(scene.children[0]!);
    }
    this.paddlerRigs.clear();
    this.soloRaftRigs.clear();
    this.logMeshes.clear();
    this.whirlpoolMeshes = [];
    this.crocRigs = [];
    this.geyserRigs = [];
    this.gateRigs = [];
    this.treasureRigs = [];
    this.ringMeshes.clear();
    this.particles = [];

    const river = state.river;
    this.builtRiverId = `${river.id}:${state.mode}:${state.seed}`;

    scene.background = new THREE.Color(river.palette.fogColor);
    scene.fog = new THREE.FogExp2(river.palette.fogColor, 0.0082);

    // Lighting
    const hemi = new THREE.HemisphereLight(
      river.palette.ambientColor,
      river.palette.bankWallColor,
      river.palette.ambientIntensity,
    );
    scene.add(hemi);

    const sun = new THREE.DirectionalLight(river.palette.sunColor, river.palette.sunIntensity);
    sun.position.set(18, 36, 16);
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    scene.add(sun);

    const world = new THREE.Group();
    scene.add(world);
    this.worldGroup = world;

    // 1. River Ribbon Surface
    this.waterTex = createWaterTexture(river);
    const riverGeo = buildRiverRibbonGeometry(river);
    const riverMat = new THREE.MeshStandardMaterial({
      map: this.waterTex,
      roughness: 0.24,
      metalness: 0.12,
    });
    const riverMesh = new THREE.Mesh(riverGeo, riverMat);
    riverMesh.receiveShadow = true;
    world.add(riverMesh);

    // 2. Stepped Riverbanks (Left & Right)
    const wallMat = new THREE.MeshStandardMaterial({
      color: river.palette.bankWallColor,
      roughness: 0.88,
      flatShading: true,
    });
    const topMat = new THREE.MeshStandardMaterial({
      color: river.palette.bankTopColor,
      roughness: 0.82,
      flatShading: true,
    });

    for (const side of [-1, 1] as const) {
      const { wallGeo, topGeo } = buildBankGeometry(river, side);
      const wallMesh = new THREE.Mesh(wallGeo, wallMat);
      wallMesh.receiveShadow = true;
      const topMesh = new THREE.Mesh(topGeo, topMat);
      topMesh.receiveShadow = true;
      world.add(wallMesh, topMesh);
    }

    // 3. Themed Riverside Scenery (Trees, Lava Veins, Lantern Cables, Storm Rainbows!)
    this.buildBankDecor(world, river);

    // 4. Waterfall Foam Curtains & Rainbow Arches
    for (const wf of river.waterfalls) {
      const cx = sampleRiverCenterX(river, wf.s);
      const hw = sampleRiverHalfWidth(river, wf.s);
      const topY = sampleRiverElevation(river, wf.s);
      const mist = new THREE.Mesh(
        new THREE.BoxGeometry(hw * 2.0, 0.9, 2.2),
        new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.72 }),
      );
      mist.position.set(cx, topY - wf.dropHeight + 0.5, -(wf.s + wf.length * 0.85));
      world.add(mist);

      if (river.palette.decorTheme === 'storm' || river.palette.decorTheme === 'pine') {
        // 3D Rainbow arch above waterfall!
        const colors = [0xff595e, 0xffca3a, 0x8ac926, 0x1982c4];
        colors.forEach((col, ci) => {
          const arc = new THREE.Mesh(
            new THREE.TorusGeometry(hw + 1.8 - ci * 0.35, 0.16, 6, 26, Math.PI),
            new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.65 }),
          );
          arc.position.set(cx, topY + 0.5, -(wf.s + 2));
          world.add(arc);
        });
      }
    }

    // 5. Rocks & Mini-Islands
    const rockMat = new THREE.MeshStandardMaterial({
      color: river.palette.rockColor,
      roughness: 0.82,
      flatShading: true,
    });
    const lowRockCapMat = new THREE.MeshStandardMaterial({
      color: 0xa7f3d0,
      roughness: 0.7,
      flatShading: true,
    });
    for (const rock of river.rocks) {
      const rx = sampleRiverCenterX(river, rock.s) + rock.offsetX;
      const ry = sampleRiverElevation(river, rock.s);
      const rg = new THREE.Group();
      rg.position.set(rx, ry, -rock.s);

      if (rock.kind === 'island') {
        const base = new THREE.Mesh(
          new THREE.CylinderGeometry(rock.radius * 0.85, rock.radius * 1.15, 1.5, 8),
          rockMat,
        );
        base.position.y = 0.55;
        base.castShadow = true;
        const grass = new THREE.Mesh(
          new THREE.CylinderGeometry(rock.radius * 0.82, rock.radius * 0.9, 0.35, 8),
          topMat,
        );
        grass.position.y = 1.4;
        const trunk = new THREE.Mesh(
          new THREE.CylinderGeometry(0.18, 0.26, 2.2, 6),
          new THREE.MeshStandardMaterial({ color: 0x6b4423, roughness: 0.9 }),
        );
        trunk.position.y = 2.5;
        const crown = new THREE.Mesh(
          new THREE.ConeGeometry(1.35, 2.3, 7),
          new THREE.MeshStandardMaterial({
            color: river.palette.decorTheme === 'volcano' ? 0xd9480f : 0x2f9e44,
            flatShading: true,
          }),
        );
        crown.position.y = 4.1;
        crown.castShadow = true;
        rg.add(base, grass, trunk, crown);
      } else if (rock.kind === 'pillar') {
        const pillar = new THREE.Mesh(
          new THREE.ConeGeometry(rock.radius, rock.height * 2.1, 7),
          rockMat,
        );
        pillar.position.y = rock.height * 0.85;
        pillar.castShadow = true;
        rg.add(pillar);
      } else {
        const boulder = new THREE.Mesh(
          new THREE.DodecahedronGeometry(rock.radius, 0),
          rockMat,
        );
        boulder.scale.set(1, rock.height / rock.radius, 0.92);
        boulder.position.y = rock.height * 0.35;
        boulder.castShadow = true;
        rg.add(boulder);

        // Low jumpable rock gets a subtle bright moss cap so players know they can hop it!
        if (rock.height <= 1.15) {
          const cap = new THREE.Mesh(
            new THREE.CylinderGeometry(rock.radius * 0.58, rock.radius * 0.72, 0.14, 7),
            lowRockCapMat,
          );
          cap.position.y = rock.height * 0.82;
          rg.add(cap);
        }
      }
      world.add(rg);
    }

    // 6. Breakable Floating Logs
    const logMat = new THREE.MeshStandardMaterial({ color: 0x8d5524, roughness: 0.78 });
    const bandMat = new THREE.MeshStandardMaterial({ color: 0xffd23f, roughness: 0.4 });
    for (const log of state.logs) {
      const lx = sampleRiverCenterX(river, log.s) + log.offsetX;
      const ly = sampleRiverElevation(river, log.s);
      const lg = new THREE.Group();
      lg.position.set(lx, ly + 0.36, -log.s);
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.44, log.width, 10), logMat);
      trunk.rotation.z = Math.PI / 2;
      trunk.castShadow = true;
      lg.add(trunk);
      if (log.breakable) {
        for (const bx of [-0.65, 0.65]) {
          const band = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.45, 0.24, 10), bandMat);
          band.rotation.z = Math.PI / 2;
          band.position.x = bx;
          lg.add(band);
        }
      }
      world.add(lg);
      this.logMeshes.set(log.id, lg);
    }

    // 7. Whirlpools
    for (const wp of river.whirlpools) {
      const wx = sampleRiverCenterX(river, wp.s) + wp.offsetX;
      const wy = sampleRiverElevation(river, wp.s);
      const ring = new THREE.Mesh(
        new THREE.RingGeometry(0.45, wp.radius, 24),
        new THREE.MeshBasicMaterial({
          color: 0xe0fbff,
          transparent: true,
          opacity: 0.68,
          side: THREE.DoubleSide,
        }),
      );
      ring.rotation.x = -Math.PI / 2;
      ring.position.set(wx, wy + 0.08, -wp.s);

      // Spiral inner indicator
      const core = new THREE.Mesh(
        new THREE.CircleGeometry(wp.radius * 0.42, 16),
        new THREE.MeshBasicMaterial({ color: 0x023e8a, transparent: true, opacity: 0.85 }),
      );
      core.position.z = 0.02;
      ring.add(core);
      for (let a = 0; a < 3; a += 1) {
        const arm = new THREE.Mesh(
          new THREE.BoxGeometry(wp.radius * 0.85, 0.22, 0.04),
          new THREE.MeshBasicMaterial({ color: 0xffffff }),
        );
        arm.rotation.z = (a * Math.PI * 2) / 3;
        arm.position.set(
          Math.cos(arm.rotation.z) * wp.radius * 0.42,
          Math.sin(arm.rotation.z) * wp.radius * 0.42,
          0.03,
        );
        ring.add(arm);
      }

      world.add(ring);
      this.whirlpoolMeshes.push({ mesh: ring, spinDir: wp.spinDir });
    }

    // 8. Wave Ramps (3D Jump Wedges!)
    const rampMat = new THREE.MeshStandardMaterial({
      color: 0x48cae4,
      emissive: 0x0077b6,
      emissiveIntensity: 0.3,
      roughness: 0.2,
    });
    const arrowMat = new THREE.MeshBasicMaterial({ color: 0xffd23f });
    for (const rm of river.ramps) {
      const rx = sampleRiverCenterX(river, rm.s) + rm.offsetX;
      const ry = sampleRiverElevation(river, rm.s);
      const rg = new THREE.Group();
      rg.position.set(rx, ry + 0.1, -rm.s);

      const wedge = new THREE.Mesh(new THREE.BoxGeometry(rm.width, 0.45, 3.2), rampMat);
      wedge.rotation.x = 0.36;
      wedge.position.y = 0.45;
      wedge.castShadow = true;
      rg.add(wedge);

      const chevron = new THREE.Mesh(new THREE.ConeGeometry(0.65, 1.1, 3), arrowMat);
      chevron.rotation.x = -Math.PI / 2 + 0.36;
      chevron.position.set(0, 0.82, -0.2);
      rg.add(chevron);

      world.add(rg);
    }

    // 9. Patrolling Crocodiles
    for (const croc of state.crocs) {
      const { root, tail, jaw } = createCrocMesh();
      const cy = sampleRiverElevation(river, croc.s);
      root.position.set(croc.x, cy + 0.06, -croc.s);
      world.add(root);
      this.crocRigs.push({ id: croc.id, root, tail, jaw });
    }

    // 10. Volcanic Geysers
    for (const g of state.geysers) {
      const gx = sampleRiverCenterX(river, g.s) + g.offsetX;
      const gy = sampleRiverElevation(river, g.s);
      const root = new THREE.Group();
      root.position.set(gx, gy + 0.05, -g.s);

      const vent = new THREE.Mesh(
        new THREE.CylinderGeometry(g.radius * 0.55, g.radius * 0.85, 0.4, 12),
        new THREE.MeshStandardMaterial({ color: 0x3b2c32, roughness: 0.9 }),
      );
      root.add(vent);

      const warnRing = new THREE.Mesh(
        new THREE.TorusGeometry(g.radius * 0.92, 0.12, 8, 22),
        new THREE.MeshBasicMaterial({ color: 0xff9f1c, transparent: true, opacity: 0.85 }),
      );
      warnRing.rotation.x = Math.PI / 2;
      warnRing.position.y = 0.15;
      root.add(warnRing);

      const column = new THREE.Mesh(
        new THREE.CylinderGeometry(g.radius * 0.65, g.radius * 0.42, 6.5, 12),
        new THREE.MeshBasicMaterial({ color: 0xffd166, transparent: true, opacity: 0.78 }),
      );
      column.position.y = 3.25;
      column.visible = false;
      root.add(column);

      world.add(root);
      this.geyserRigs.push({ id: g.id, root, column, warnRing });
    }

    // 11. Oscillating Bamboo / Sluice Gates
    for (const gate of state.gates) {
      const cx = sampleRiverCenterX(river, gate.s);
      const hw = sampleRiverHalfWidth(river, gate.s);
      const gy = sampleRiverElevation(river, gate.s);
      const root = new THREE.Group();
      root.position.set(0, gy, -gate.s);

      // Overhead portal beam
      const postMat = new THREE.MeshStandardMaterial({
        color: gate.kind === 'bamboo' ? 0xd9a05b : 0x475569,
        roughness: 0.65,
      });
      const leftPost = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.36, 4.8, 8), postMat);
      leftPost.position.set(cx - hw, 2.2, 0);
      const rightPost = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.36, 4.8, 8), postMat);
      rightPost.position.set(cx + hw, 2.2, 0);
      const topBeam = new THREE.Mesh(new THREE.BoxGeometry(hw * 2 + 1.2, 0.48, 0.55), postMat);
      topBeam.position.set(cx, 4.5, 0);
      root.add(leftPost, rightPost, topBeam);

      const barMat = new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.45 });
      const leftBar = new THREE.Mesh(new THREE.BoxGeometry(1, 1.4, 0.55), barMat);
      const rightBar = new THREE.Mesh(new THREE.BoxGeometry(1, 1.4, 0.55), barMat);
      leftBar.position.y = 0.85;
      rightBar.position.y = 0.85;
      root.add(leftBar, rightBar);

      const gapMarker = new THREE.Mesh(
        new THREE.BoxGeometry(gate.gapHalfWidth * 1.8, 0.14, 0.5),
        new THREE.MeshBasicMaterial({ color: 0x06d6a0 }),
      );
      gapMarker.position.y = 4.1;
      root.add(gapMarker);

      world.add(root);
      this.gateRigs.push({ id: gate.id, root, leftBar, rightBar, gapMarker, s: gate.s });
    }

    // 12. Treasures
    for (const tr of state.treasures) {
      const tx = sampleRiverCenterX(river, tr.s) + tr.offsetX;
      const ty = sampleRiverElevation(river, tr.s);
      const root = createTreasureMesh(tr.kind);
      root.position.set(tx, ty + tr.altitude + 0.75, -tr.s);
      world.add(root);

      let beam: THREE.Mesh | null = null;
      if (tr.altitude > 0.8) {
        beam = new THREE.Mesh(
          new THREE.CylinderGeometry(0.18, 0.55, tr.altitude + 0.7, 10, 1, true),
          new THREE.MeshBasicMaterial({
            color: 0xffd23f,
            transparent: true,
            opacity: 0.28,
            side: THREE.DoubleSide,
          }),
        );
        beam.position.set(tx, ty + (tr.altitude + 0.7) * 0.5, -tr.s);
        world.add(beam);
      }
      this.treasureRigs.push({ id: tr.id, root, beam });
    }

    // 13. Checkpoints & Finish Party Dock
    for (const cp of river.checkpoints) {
      const cx = sampleRiverCenterX(river, cp.s);
      const hw = sampleRiverHalfWidth(river, cp.s);
      const cy = sampleRiverElevation(river, cp.s);
      const arch = new THREE.Group();
      arch.position.set(cx, cy, -cp.s);
      const poleMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.4 });
      const bannerMat = new THREE.MeshStandardMaterial({ color: 0x06d6a0, roughness: 0.35 });
      const pL = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.28, 5.4, 8), poleMat);
      pL.position.set(-hw, 2.7, 0);
      const pR = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.28, 5.4, 8), poleMat);
      pR.position.set(hw, 2.7, 0);
      const banner = new THREE.Mesh(new THREE.BoxGeometry(hw * 2, 0.85, 0.18), bannerMat);
      banner.position.set(0, 5.0, 0);
      arch.add(pL, pR, banner);
      world.add(arch);
    }

    // Grand Finish Arch (Dermaga Pesta!)
    {
      const fx = sampleRiverCenterX(river, river.length);
      const fhw = sampleRiverHalfWidth(river, river.length);
      const fy = sampleRiverElevation(river, river.length);
      const fin = new THREE.Group();
      fin.position.set(fx, fy, -river.length);
      const goldMat = new THREE.MeshStandardMaterial({
        color: 0xffd23f,
        metalness: 0.45,
        roughness: 0.3,
      });
      const pL = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.45, 7.0, 10), goldMat);
      pL.position.set(-fhw, 3.5, 0);
      const pR = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.45, 7.0, 10), goldMat);
      pR.position.set(fhw, 3.5, 0);
      const top = new THREE.Mesh(
        new THREE.BoxGeometry(fhw * 2 + 1.4, 1.35, 0.45),
        new THREE.MeshStandardMaterial({ color: 0xff595e, roughness: 0.3 }),
      );
      top.position.set(0, 6.4, 0);
      fin.add(pL, pR, top);
      world.add(fin);
    }

    // 14. Inflatable Raft(s) + Landing Shadow Ring(s) + Paddlers
    if (state.mode === 'solo') {
      this.raftGroup = null;
      this.raftInnerWater = null;
      this.raftBoostRing = null;
      this.raftHullMat = null;
      this.raftShadowRing = null;

      for (const p of state.players) {
        const built = createSoloKayakMesh(p.color);
        scene.add(built.root);
        const shadowRing = new THREE.Mesh(
          new THREE.RingGeometry(0.72, 1.12, 20),
          new THREE.MeshBasicMaterial({
            color: 0x0b132b,
            transparent: true,
            opacity: 0.36,
            side: THREE.DoubleSide,
          }),
        );
        shadowRing.rotation.x = -Math.PI / 2;
        shadowRing.visible = false;
        scene.add(shadowRing);
        this.soloRaftRigs.set(p.id, { ...built, shadowRing });
      }
    } else {
      const raftBuilt = createRaftMesh();
      this.raftGroup = raftBuilt.root;
      this.raftInnerWater = raftBuilt.innerWater;
      this.raftBoostRing = raftBuilt.boostRing;
      this.raftHullMat = raftBuilt.hullMat;
      scene.add(raftBuilt.root);

      const shadowRing = new THREE.Mesh(
        new THREE.RingGeometry(1.15, 1.68, 24),
        new THREE.MeshBasicMaterial({
          color: 0x0b132b,
          transparent: true,
          opacity: 0.38,
          side: THREE.DoubleSide,
        }),
      );
      shadowRing.rotation.x = -Math.PI / 2;
      shadowRing.visible = false;
      scene.add(shadowRing);
      this.raftShadowRing = shadowRing;
    }

    for (const p of state.players) {
      const rig = createPaddlerRig(p, scene);
      scene.add(rig.root);
      this.paddlerRigs.set(p.id, rig);
    }
  }

  private buildBankDecor(world: THREE.Group, river: RiverLevelDef): void {
    const theme = river.palette.decorTheme;
    const trunkMat = new THREE.MeshStandardMaterial({ color: 0x6b4423, roughness: 0.9 });
    const leafMat = new THREE.MeshStandardMaterial({
      color: theme === 'mangrove' ? 0x2d6a4f : theme === 'storm' ? 0x1b4332 : 0x2f9e44,
      flatShading: true,
    });
    const spireMat = new THREE.MeshStandardMaterial({ color: 0x2b1d24, flatShading: true });
    const lavaMat = new THREE.MeshBasicMaterial({ color: 0xff5400 });
    const lanternRedMat = new THREE.MeshBasicMaterial({ color: 0xff3b30 });
    const lanternGoldMat = new THREE.MeshBasicMaterial({ color: 0xffd23f });

    for (let s = 10; s < river.length + 14; s += 11) {
      const cx = sampleRiverCenterX(river, Math.min(river.length, s));
      const hw = sampleRiverHalfWidth(river, Math.min(river.length, s));
      const y = sampleRiverElevation(river, Math.min(river.length, s));

      for (const side of [-1, 1] as const) {
        const dx = cx + side * (hw + 3.2 + ((s * 7) % 5));
        if (theme === 'volcano') {
          const spire = new THREE.Mesh(new THREE.ConeGeometry(1.6, 5.4, 5), spireMat);
          spire.position.set(dx, y + 4.4, -s);
          world.add(spire);
          if (s % 22 === 10) {
            const lava = new THREE.Mesh(new THREE.BoxGeometry(0.9, 3.6, 0.5), lavaMat);
            lava.position.set(cx + side * (hw + 1.0), y + 1.5, -s);
            world.add(lava);
          }
        } else if (theme === 'lantern') {
          // Stilt post + glowing lantern overhead across river!
          const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.2, 6.2, 6), trunkMat);
          pole.position.set(cx + side * (hw + 1.4), y + 3.8, -s);
          world.add(pole);
          if (side === 1 && s % 22 === 10) {
            const wire = new THREE.Mesh(
              new THREE.BoxGeometry(hw * 2 + 2.8, 0.08, 0.08),
              trunkMat,
            );
            wire.position.set(cx, y + 6.4, -s);
            world.add(wire);
            for (let li = -2; li <= 2; li += 1) {
              const bulb = new THREE.Mesh(
                new THREE.SphereGeometry(0.44, 10, 8),
                li % 2 === 0 ? lanternRedMat : lanternGoldMat,
              );
              bulb.scale.set(1, 1.25, 1);
              bulb.position.set(cx + li * (hw * 0.38), y + 5.75, -s);
              world.add(bulb);
            }
          }
        } else {
          // Lush pine / mangrove / storm canyon trees
          const tree = new THREE.Group();
          tree.position.set(dx, y + 2.4, -s);
          const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.34, 2.2, 6), trunkMat);
          trunk.position.y = 1.1;
          const foliage1 = new THREE.Mesh(new THREE.ConeGeometry(1.55, 2.6, 6), leafMat);
          foliage1.position.y = 2.8;
          foliage1.castShadow = true;
          const foliage2 = new THREE.Mesh(new THREE.ConeGeometry(1.15, 2.1, 6), leafMat);
          foliage2.position.y = 4.2;
          tree.add(trunk, foliage1, foliage2);
          world.add(tree);
        }
      }
    }
  }

  render(state: ArungState, dt: number): void {
    if (!this.renderer || !this.scene || !this.camera) return;
    const key = `${state.river.id}:${state.mode}:${state.seed}`;
    if (this.builtRiverId !== key) {
      this.buildWorld(state);
    }

    this.animTime += dt;

    // Scroll flowing river texture downstream
    if (this.waterTex) {
      this.waterTex.offset.y -= dt * 1.45 * state.river.currentMultiplier;
    }

    const isSolo = state.mode === 'solo';
    const raft = state.raft;
    const riverY = sampleRiverElevation(state.river, clampS(state.river, raft.s));
    const waveBob = raft.y <= 0.05 ? Math.sin(this.animTime * 6.4) * 0.08 : 0;

    if (isSolo) {
      // 1a. Update each player's personal 3D kayak
      for (const p of state.players) {
        const myRaft = getPlayerRaft(state, p.id);
        const sRig = this.soloRaftRigs.get(p.id);
        if (!sRig) continue;
        const py = sampleRiverElevation(state.river, clampS(state.river, myRaft.s));
        const bob = myRaft.y <= 0.05 ? Math.sin(this.animTime * 6.8 + p.seatIndex) * 0.07 : 0;

        if (
          state.phase === 'playing' &&
          myRaft.y <= 0.12 &&
          myRaft.capsizeTimer <= 0 &&
          Math.random() < 0.25
        ) {
          const wakeColor = myRaft.syncBoostTimer > 0 ? 0xffd23f : 0xe8fbff;
          this.spawnBurst(
            myRaft.x + (Math.random() - 0.5) * 0.9,
            py + 0.16,
            -myRaft.s + 1.05,
            wakeColor,
            1,
            1.9,
            0.14,
          );
        }

        sRig.root.position.set(myRaft.x, py + myRaft.y + bob, -myRaft.s);
        sRig.root.rotation.set(myRaft.pitch, -myRaft.yaw, -myRaft.roll);

        if (myRaft.waterLevel > 2) {
          sRig.innerWater.visible = true;
          const frac = Math.min(1, myRaft.waterLevel / 100);
          sRig.innerWater.position.y = 0.18 + frac * 0.26;
          sRig.innerWater.scale.y = 0.5 + frac * 2.2;
        } else {
          sRig.innerWater.visible = false;
        }

        sRig.boostRing.visible = myRaft.syncBoostTimer > 0;
        if (myRaft.syncBoostTimer > 0) {
          const pulse = 1 + Math.sin(this.animTime * 18) * 0.08;
          sRig.boostRing.scale.set(pulse, pulse, 1);
        }

        if (myRaft.hitFlashTimer > 0) {
          sRig.hullMat.emissive.setHex(0xff3b30);
          sRig.hullMat.emissiveIntensity = 0.65;
        } else if (myRaft.syncBoostTimer > 0) {
          sRig.hullMat.emissive.setHex(0xffd23f);
          sRig.hullMat.emissiveIntensity = 0.4;
        } else {
          sRig.hullMat.emissive.setHex(0x000000);
          sRig.hullMat.emissiveIntensity = 0;
        }

        sRig.shadowRing.visible = myRaft.y > 0.12;
        if (myRaft.y > 0.12) {
          sRig.shadowRing.position.set(myRaft.x, py + 0.1, -myRaft.s);
          const sScale = Math.max(0.55, 1.0 - myRaft.y * 0.06);
          sRig.shadowRing.scale.set(sScale, sScale, 1);
        }
      }
    } else {
      // Continuous subtle white-water foam wake behind moving shared raft
      if (state.phase === 'playing' && raft.y <= 0.12 && raft.capsizeTimer <= 0 && Math.random() < 0.45) {
        const wakeColor = raft.syncBoostTimer > 0 ? 0xffd23f : 0xe8fbff;
        this.spawnBurst(
          raft.x + (Math.random() - 0.5) * 1.5,
          riverY + 0.18,
          -raft.s + 1.45,
          wakeColor,
          1,
          2.1,
          0.16,
        );
      }

      // 1b. Update Shared Raft 3D Transform
      if (this.raftGroup) {
        this.raftGroup.position.set(raft.x, riverY + raft.y + waveBob, -raft.s);
        this.raftGroup.rotation.set(raft.pitch, -raft.yaw, -raft.roll);

        if (this.raftInnerWater) {
          if (raft.waterLevel > 2) {
            this.raftInnerWater.visible = true;
            const frac = Math.min(1, raft.waterLevel / 100);
            this.raftInnerWater.position.y = 0.2 + frac * 0.32;
            this.raftInnerWater.scale.y = 0.5 + frac * 2.4;
          } else {
            this.raftInnerWater.visible = false;
          }
        }

        if (this.raftBoostRing) {
          this.raftBoostRing.visible = raft.syncBoostTimer > 0;
          if (raft.syncBoostTimer > 0) {
            const pulse = 1 + Math.sin(this.animTime * 18) * 0.08;
            this.raftBoostRing.scale.set(pulse, pulse, 1);
          }
        }

        if (this.raftHullMat) {
          if (raft.hitFlashTimer > 0) {
            this.raftHullMat.emissive.setHex(0xff3b30);
            this.raftHullMat.emissiveIntensity = 0.65;
          } else if (raft.syncBoostTimer > 0) {
            this.raftHullMat.emissive.setHex(0xffd23f);
            this.raftHullMat.emissiveIntensity = 0.35;
          } else {
            this.raftHullMat.emissive.setHex(0x000000);
            this.raftHullMat.emissiveIntensity = 0;
          }
        }
      }

      if (this.raftShadowRing) {
        this.raftShadowRing.visible = raft.y > 0.12;
        if (raft.y > 0.12) {
          this.raftShadowRing.position.set(raft.x, riverY + 0.1, -raft.s);
          const sScale = Math.max(0.55, 1.0 - raft.y * 0.06);
          this.raftShadowRing.scale.set(sScale, sScale, 1);
        }
      }
    }

    // 2. Update Paddler 3D Rigs (seated on shared raft, personal kayak, OR swimming overboard!)
    for (const p of state.players) {
      const rig = this.paddlerRigs.get(p.id);
      if (!rig) continue;

      if (rig.lastMood !== p.mood) {
        drawPaddlerFace(rig.faceCanvas, p.mood);
        rig.faceTex.needsUpdate = true;
        rig.lastMood = p.mood;
      }

      const myRaft = getPlayerRaft(state, p.id);
      const myRiverY = isSolo
        ? sampleRiverElevation(state.river, clampS(state.river, myRaft.s))
        : riverY;
      const myWaveBob =
        myRaft.y <= 0.05 ? Math.sin(this.animTime * (isSolo ? 6.8 : 6.4) + (isSolo ? p.seatIndex : 0)) * 0.075 : 0;

      if (!isSolo && p.overboard) {
        const py = sampleRiverElevation(state.river, clampS(state.river, p.worldS));
        const bob = Math.sin(this.animTime * 9 + p.seatIndex) * 0.14;
        rig.root.position.set(p.worldX, py - 0.12 + bob, -p.worldS);
        rig.root.rotation.set(0, Math.sin(this.animTime * 6) * 0.4, 0);
        rig.leftArm.rotation.z = 2.1 + Math.sin(this.animTime * 14) * 0.6;
        rig.rightArm.rotation.z = -2.1 - Math.sin(this.animTime * 14) * 0.6;
        rig.paddlePivot.visible = false;
      } else {
        const seatWorld = isSolo
          ? { x: myRaft.x, s: myRaft.s }
          : getPlayerWorldSeatPos(myRaft, p);
        rig.root.position.set(
          seatWorld.x,
          myRiverY + myRaft.y + myWaveBob + (isSolo ? 0.26 : 0.36),
          -seatWorld.s,
        );
        rig.root.rotation.set(myRaft.pitch, -myRaft.yaw, -myRaft.roll);
        rig.paddlePivot.visible = true;

        const stroke = Math.sin(p.paddleAnim * Math.PI);
        const whack = Math.sin(p.whackAnim * Math.PI);
        const bail = Math.sin(p.bailAnim * Math.PI);
        rig.paddlePivot.rotation.x = stroke * 1.15 * p.paddleStrokeDir + whack * 0.9;
        rig.paddlePivot.rotation.y = whack * (p.side === 'left' ? -1.4 : 1.4);
        rig.bodyGroup.position.y = bail * 0.25 + stroke * 0.08;
        rig.leftArm.rotation.z = 0.35 + bail * 0.9;
        rig.rightArm.rotation.z = -0.35 - bail * 0.9;
      }

      // 3D Parabolic Life-Ring Aim Arc
      if (p.aimingRing && !p.overboard) {
        const origin = getPlayerWorldSeatPos(raft, p);
        const land = computeRingLandingPoint(state, p);
        const y0 = riverY + raft.y + 0.9;
        const y1 = sampleRiverElevation(state.river, clampS(state.river, land.s)) + 0.15;
        rig.aimDots.forEach((dot, idx) => {
          const t = (idx + 1) / (rig.aimDots.length + 1);
          const dx = origin.x + (land.x - origin.x) * t;
          const ds = origin.s + (land.s - origin.s) * t;
          const dy = y0 * (1 - t) + y1 * t + Math.sin(t * Math.PI) * 3.8;
          dot.position.set(dx, dy, -ds);
          dot.visible = true;
        });
        rig.aimRing.position.set(land.x, y1 + 0.08, -land.s);
        rig.aimRing.visible = true;
      } else {
        for (const dot of rig.aimDots) dot.visible = false;
        rig.aimRing.visible = false;
      }
    }

    // 3. Update Logs, Whirlpools, Crocs, Geysers, Gates, Treasures
    for (const log of state.logs) {
      const m = this.logMeshes.get(log.id);
      if (m) {
        m.visible = !log.broken;
        if (!log.broken) {
          m.rotation.x = Math.sin(this.animTime * 3.5 + log.s) * 0.12;
        }
      }
    }

    for (const wp of this.whirlpoolMeshes) {
      wp.mesh.rotation.z -= wp.spinDir * dt * 2.8;
    }

    for (const croc of state.crocs) {
      const rig = this.crocRigs.find((r) => r.id === croc.id);
      if (!rig) continue;
      const cy = sampleRiverElevation(state.river, croc.s);
      if (croc.knockedTimer > 0) {
        rig.root.position.set(croc.x, cy + croc.knockY, -croc.s);
        rig.root.rotation.z += dt * 10;
        rig.root.rotation.y += dt * 8;
        rig.root.visible = croc.knockedTimer > 0.2;
      } else {
        rig.root.visible = true;
        rig.root.position.set(croc.x, cy + 0.08 + Math.sin(this.animTime * 4 + croc.phase) * 0.05, -croc.s);
        rig.root.rotation.set(0, croc.facing === 1 ? 0 : Math.PI, 0);
        rig.tail.rotation.y = Math.sin(this.animTime * 7 + croc.phase) * 0.35;
        rig.jaw.rotation.z = -0.15 - Math.abs(Math.sin(this.animTime * 4.5 + croc.phase)) * 0.28;
      }
    }

    for (const g of state.geysers) {
      const rig = this.geyserRigs.find((r) => r.id === g.id);
      if (!rig) continue;
      if (g.state === 'erupting') {
        rig.column.visible = true;
        const hScale = Math.max(0.25, g.intensity);
        rig.column.scale.set(1, hScale, 1);
        rig.column.position.y = 3.25 * hScale;
        rig.warnRing.visible = true;
        rig.warnRing.scale.setScalar(1.1);
      } else if (g.state === 'warning') {
        rig.column.visible = false;
        rig.warnRing.visible = true;
        const pulse = 0.8 + Math.sin(this.animTime * 22) * 0.22;
        rig.warnRing.scale.setScalar(pulse);
      } else {
        rig.column.visible = false;
        rig.warnRing.visible = false;
      }
    }

    for (const gate of state.gates) {
      const rig = this.gateRigs.find((r) => r.id === gate.id);
      if (!rig) continue;
      const cx = sampleRiverCenterX(state.river, gate.s);
      const hw = sampleRiverHalfWidth(state.river, gate.s);
      const leftEdge = cx - hw;
      const rightEdge = cx + hw;
      const gapL = Math.max(leftEdge, gate.currentGapX - gate.gapHalfWidth);
      const gapR = Math.min(rightEdge, gate.currentGapX + gate.gapHalfWidth);

      const leftLen = Math.max(0.1, gapL - leftEdge);
      const rightLen = Math.max(0.1, rightEdge - gapR);
      rig.leftBar.scale.x = leftLen;
      rig.leftBar.position.x = leftEdge + leftLen * 0.5;
      rig.rightBar.scale.x = rightLen;
      rig.rightBar.position.x = gapR + rightLen * 0.5;
      rig.gapMarker.position.x = gate.currentGapX;
    }

    for (const tr of state.treasures) {
      const rig = this.treasureRigs.find((r) => r.id === tr.id);
      if (!rig) continue;
      rig.root.visible = !tr.collected;
      if (rig.beam) rig.beam.visible = !tr.collected;
      if (!tr.collected) {
        rig.root.rotation.y += dt * 2.2;
        const ty = sampleRiverElevation(state.river, tr.s);
        rig.root.position.y = ty + tr.altitude + 0.78 + Math.sin(this.animTime * 3.8 + tr.s) * 0.18;
      }
    }

    // 4. Sync 3D Life-Ring Projectiles
    const activeIds = new Set<number>();
    for (const ring of state.rings) {
      activeIds.add(ring.id);
      let mesh = this.ringMeshes.get(ring.id);
      if (!mesh) {
        mesh = new THREE.Mesh(
          new THREE.TorusGeometry(0.62, 0.2, 10, 20),
          new THREE.MeshStandardMaterial({ color: 0xff595e, roughness: 0.35 }),
        );
        mesh.rotation.x = Math.PI / 2;
        mesh.castShadow = true;
        this.scene.add(mesh);
        this.ringMeshes.set(ring.id, mesh);
      }
      const ry = sampleRiverElevation(state.river, clampS(state.river, ring.s));
      mesh.position.set(ring.x, ry + ring.y, -ring.s);
      mesh.rotation.z += dt * 10;
    }
    for (const [id, mesh] of this.ringMeshes.entries()) {
      if (!activeIds.has(id)) {
        this.scene.remove(mesh);
        this.ringMeshes.delete(id);
      }
    }

    // 5. Update 3D Splash & Burst Particles
    for (let i = this.particles.length - 1; i >= 0; i -= 1) {
      const pt = this.particles[i]!;
      pt.life -= dt;
      if (pt.life <= 0) {
        this.scene.remove(pt.mesh);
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

    // 6. Dynamic 3/4 Chase Camera looking ahead downstream!
    let focusS = raft.s;
    let focusX = raft.x;
    let extraHeight = 0;
    let extraBack = 0;

    if (isSolo) {
      let minS = Infinity;
      let maxS = -Infinity;
      let sumX = 0;
      let count = 0;
      for (const pl of state.players) {
        const r = state.soloRafts[pl.id];
        if (!r) continue;
        if (r.s < minS) minS = r.s;
        if (r.s > maxS) maxS = r.s;
        sumX += r.x;
        count += 1;
      }
      if (count > 0) {
        const spreadS = Math.max(0, maxS - minS);
        // Weight slightly toward race leader so upcoming obstacles stay readable
        focusS = minS * 0.35 + maxS * 0.65;
        focusX = sumX / count;
        extraHeight = Math.min(7.5, spreadS * 0.32 + 1.8);
        extraBack = Math.min(8.5, spreadS * 0.38 + 2.0);
      }
    }

    const focusRiverY = sampleRiverElevation(state.river, clampS(state.river, focusS));
    const lookS = Math.min(state.river.length, focusS + 13.5);
    const lookCenterX = sampleRiverCenterX(state.river, lookS);
    const lookY = sampleRiverElevation(state.river, lookS);

    const desiredCamX = focusX * 0.55 + lookCenterX * 0.45;
    const desiredCamY = focusRiverY + 13.2 + extraHeight + (isSolo ? 0 : raft.y * 0.35);
    const desiredCamZ = -focusS + 14.5 + extraBack;

    const lerp = Math.min(1, dt * 5.2);
    this.camPos.x += (desiredCamX - this.camPos.x) * lerp;
    this.camPos.y += (desiredCamY - this.camPos.y) * lerp;
    this.camPos.z += (desiredCamZ - this.camPos.z) * lerp;

    const desiredTargetX = focusX * 0.48 + lookCenterX * 0.52;
    const desiredTargetY = (focusRiverY + lookY) * 0.5 + 0.4;
    const desiredTargetZ = -focusS - 10.5;

    this.camTarget.x += (desiredTargetX - this.camTarget.x) * lerp;
    this.camTarget.y += (desiredTargetY - this.camTarget.y) * lerp;
    this.camTarget.z += (desiredTargetZ - this.camTarget.z) * lerp;

    let sx = 0;
    let sy = 0;
    if (this.shakeTime > 0) {
      this.shakeTime = Math.max(0, this.shakeTime - dt);
      sx = (Math.random() * 2 - 1) * this.shakeMag;
      sy = (Math.random() * 2 - 1) * this.shakeMag;
    }

    this.camera.position.set(this.camPos.x + sx, this.camPos.y + sy, this.camPos.z);
    this.camera.lookAt(this.camTarget);

    this.renderer.render(this.scene, this.camera);

    // 7. Update Projected Player Tags / Speech Bubbles & HUD Overlay
    this.renderProjectedLabels(state, riverY);
    this.renderHud(state);
  }

  private renderProjectedLabels(state: ArungState, riverY: number): void {
    if (!this.labelsLayer || !this.camera || !this.container) return;
    const w = this.container.clientWidth || 1280;
    const h = this.container.clientHeight || 720;
    const v = new THREE.Vector3();

    let html = '';
    const isSolo = state.mode === 'solo';
    for (const p of state.players) {
      const myRaft = getPlayerRaft(state, p.id);
      const pos = isSolo
        ? { x: myRaft.x, s: myRaft.s }
        : getPlayerWorldSeatPos(state.raft, p);
      const py =
        !isSolo && p.overboard
          ? sampleRiverElevation(state.river, clampS(state.river, p.worldS)) + 1.55
          : sampleRiverElevation(state.river, clampS(state.river, pos.s)) + myRaft.y + 1.85;
      v.set(pos.x, py, -pos.s);
      v.project(this.camera);
      if (v.z > 1) continue;
      const sx = (v.x * 0.5 + 0.5) * w;
      const sy = (-v.y * 0.5 + 0.5) * h;

      const sideTag = isSolo
        ? `#${getSoloRaceRank(state, p.id)}`
        : p.overboard
          ? '🏊 NYEBUR!'
          : p.side === 'left'
            ? '⬅️'
            : '➡️';
      html += `
        <div style="position:absolute;left:${sx.toFixed(0)}px;top:${sy.toFixed(0)}px;transform:translate(-50%,-100%);display:flex;flex-direction:column;align-items:center;gap:2px;">
          ${
            p.bubbleText
              ? `<div style="background:#FFFDF5;color:#1A1A1A;border:2.5px solid #1A1A1A;border-radius:12px;padding:2px 8px;font-weight:900;font-size:12px;white-space:nowrap;box-shadow:2px 2px 0 #1A1A1A;">${escapeHtml(p.bubbleText)}</div>`
              : ''
          }
          <div style="background:${!isSolo && p.overboard ? '#FF3B30' : p.color};color:${!isSolo && p.overboard ? '#FFF' : '#1A1A1A'};border:2px solid #1A1A1A;border-radius:999px;padding:1px 8px;font-weight:900;font-size:11px;white-space:nowrap;box-shadow:2px 2px 0 #1A1A1A;">
            ${sideTag} ${escapeHtml(p.name)}
          </div>
        </div>
      `;
    }
    this.labelsLayer.innerHTML = html;
  }

  private renderHud(state: ArungState): void {
    if (!this.hudOverlay) return;
    const isSolo = state.mode === 'solo';
    const progressPct = Math.min(100, Math.max(0, Math.round((state.raft.s / state.river.length) * 100)));
    const waterPct = Math.min(100, Math.round(state.raft.waterLevel));
    const waterColor = waterPct >= 65 ? '#FF3B30' : waterPct >= 30 ? '#FF9F1C' : '#00B4D8';
    const stars = computeArungStars(state);
    const displaySecs =
      isSolo && state.soloFinishGraceTimer !== null
        ? Math.ceil(state.soloFinishGraceTimer)
        : Math.ceil(state.timeLeftSec);
    const mins = Math.floor(displaySecs / 60);
    const secs = displaySecs % 60;
    const timerStr = `${mins}:${String(secs).padStart(2, '0')}`;

    const cpMarkers = state.river.checkpoints
      .map((cp) => {
        const pct = Math.round((cp.s / state.river.length) * 100);
        return `<div style="position:absolute;left:${pct}%;top:-3px;width:4px;height:18px;background:#FFD23F;border:1.5px solid #1A1A1A;border-radius:2px;"></div>`;
      })
      .join('');

    const soloDots = isSolo
      ? state.players
          .map((p) => {
            const r = state.soloRafts[p.id];
            const pct = Math.min(100, Math.max(0, Math.round(((r?.s ?? 0) / state.river.length) * 100)));
            return `<div style="position:absolute;left:${pct}%;top:50%;transform:translate(-50%,-50%);width:14px;height:14px;border-radius:999px;background:${p.color};border:2px solid #1A1A1A;box-shadow:1px 1px 0 #1A1A1A;"></div>`;
          })
          .join('')
      : '';

    const orderedPlayers = isSolo
      ? [...state.players].sort((a, b) => getSoloRaceRank(state, a.id) - getSoloRaceRank(state, b.id))
      : state.players;

    const playerCards = orderedPlayers
      .map((p) => {
        const myRaft = getPlayerRaft(state, p.id);
        const myWater = Math.min(100, Math.round(myRaft.waterLevel));
        const rankNum = isSolo ? getSoloRaceRank(state, p.id) : 0;
        const sideLabel = isSolo
          ? p.finishRank !== null
            ? `🏁 #${p.finishRank}`
            : `#${rankNum} · 💧${myWater}%`
          : p.overboard
            ? '🏊 NYEBUR!'
            : p.side === 'left'
              ? '⬅️ KIRI'
              : '➡️ KANAN';
        return `
          <div style="display:flex;align-items:center;gap:6px;background:#FFFDF5;border:2.5px solid #1A1A1A;border-radius:14px;padding:4px 10px;box-shadow:3px 3px 0 #1A1A1A;">
            <span style="width:12px;height:12px;border-radius:999px;background:${p.color};border:2px solid #1A1A1A;display:inline-block;"></span>
            <span style="font-weight:900;font-size:13px;color:#1A1A1A;">${escapeHtml(p.name)}</span>
            <span style="font-weight:800;font-size:11px;padding:1px 6px;border-radius:999px;background:${!isSolo && p.overboard ? '#FF3B30' : isSolo && rankNum === 1 ? '#FFD23F' : '#E0F7FA'};color:${!isSolo && p.overboard ? '#FFF' : '#1A1A1A'};border:1.5px solid #1A1A1A;">${sideLabel}</span>
            ${state.mode !== 'kompak' ? `<span style="font-weight:900;font-size:13px;color:#E54D2E;">${p.score}</span>` : ''}
          </div>
        `;
      })
      .join('');

    const countdownTip = isSolo
      ? '1 Orang 1 Perahu! Tap A ritmis 3x buat ⚡ TURBO SOLO · B buat 🌊 LOMPAT / 🪣 TIMBA / 💥 SENGGOL LAWAN!'
      : 'Tap A bareng buat ⚡ DAYUNG KOMPAK · B buat 🌊 LOMPAT / 🪣 TIMBA / 🛟 PELAMPUNG!';

    const countdownHtml =
      state.phase === 'countdown'
        ? `
          <div style="position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;background:rgba(11,19,43,0.42);">
            <div style="background:#FFD23F;border:4px solid #1A1A1A;border-radius:28px;padding:20px 44px;text-align:center;box-shadow:8px 8px 0 #1A1A1A;">
              <div style="font-weight:900;font-size:16px;text-transform:uppercase;color:#1A1A1A;">${escapeHtml(state.river.badge)} · ${escapeHtml(ARUNG_MODES[state.mode].label)}</div>
              <div style="font-size:84px;font-weight:900;line-height:1;color:#E54D2E;margin:6px 0;">${Math.max(1, Math.ceil(state.countdownLeft))}</div>
              <div style="font-weight:800;font-size:14px;color:#1A1A1A;">${countdownTip}</div>
            </div>
          </div>
        `
        : '';

    const announceHtml = state.announcement
      ? `
        <div style="position:absolute;top:92px;left:50%;transform:translateX(-50%);background:${state.announcement.color};color:#1A1A1A;border:3px solid #1A1A1A;border-radius:999px;padding:7px 20px;font-weight:900;font-size:17px;box-shadow:4px 4px 0 #1A1A1A;white-space:nowrap;">
          ${escapeHtml(state.announcement.text)}
        </div>
      `
      : '';

    const waterCardHtml = isSolo
      ? `
        <div style="background:#FFFDF5;border:3px solid #1A1A1A;border-radius:16px;padding:6px 14px;box-shadow:4px 4px 0 #1A1A1A;">
          <div style="font-weight:900;font-size:12px;color:#1A1A1A;">🏎️ ${state.players.length} Perahu Balap</div>
          <div style="font-weight:800;font-size:11px;color:#0077B6;">${state.soloFinishOrder.length}/${state.players.length} Finish</div>
        </div>
      `
      : `
        <div style="background:#FFFDF5;border:3px solid #1A1A1A;border-radius:16px;padding:6px 14px;box-shadow:4px 4px 0 #1A1A1A;min-width:165px;">
          <div style="display:flex;justify-content:space-between;font-weight:900;font-size:12px;color:#1A1A1A;margin-bottom:4px;">
            <span>🪣 Air Perahu</span>
            <span style="color:${waterPct >= 55 ? '#FF3B30' : '#1A1A1A'};">${waterPct}%</span>
          </div>
          <div style="width:100%;height:10px;background:#E2E8F0;border:2px solid #1A1A1A;border-radius:999px;overflow:hidden;">
            <div style="width:${waterPct}%;height:100%;background:${waterColor};transition:width 0.1s;"></div>
          </div>
        </div>
      `;

    this.hudOverlay.innerHTML = `
      <div style="position:absolute;top:14px;left:16px;right:16px;display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;">
        <div style="display:flex;align-items:center;gap:8px;">
          <div style="background:#FFFDF5;border:3px solid #1A1A1A;border-radius:16px;padding:6px 14px;box-shadow:4px 4px 0 #1A1A1A;">
            <div style="font-weight:900;font-size:15px;color:#1A1A1A;">${escapeHtml(state.river.badge)}</div>
            <div style="font-weight:800;font-size:11px;color:#555;">${escapeHtml(ARUNG_MODES[state.mode].badge)}${isSolo ? '' : ` · ${'★'.repeat(stars)}${'☆'.repeat(3 - stars)}`}</div>
          </div>
          ${waterCardHtml}
        </div>

        <div style="flex:1;max-width:340px;background:#FFFDF5;border:3px solid #1A1A1A;border-radius:16px;padding:6px 14px;box-shadow:4px 4px 0 #1A1A1A;">
          <div style="display:flex;justify-content:space-between;font-weight:900;font-size:12px;color:#1A1A1A;margin-bottom:5px;">
            <span>${isSolo ? '🏎️ Posisi Balap' : '🚣 Progres Sungai'}</span>
            <span>${progressPct}% 🏁</span>
          </div>
          <div style="position:relative;width:100%;height:12px;background:#CAF0F8;border:2px solid #1A1A1A;border-radius:999px;">
            <div style="width:${progressPct}%;height:100%;background:#00B4D8;border-radius:999px;"></div>
            ${cpMarkers}
            ${soloDots}
          </div>
        </div>

        <div style="display:flex;align-items:center;gap:8px;">
          ${
            isSolo
              ? `<div style="background:#FFD23F;border:3px solid #1A1A1A;border-radius:16px;padding:6px 14px;box-shadow:4px 4px 0 #1A1A1A;text-align:center;">
                  <div style="font-size:10px;font-weight:900;text-transform:uppercase;color:#1A1A1A;">Pemimpin</div>
                  <div style="font-size:16px;font-weight:900;line-height:1.15;color:#1A1A1A;">🏆 ${escapeHtml(orderedPlayers[0]?.name ?? '-')}</div>
                </div>`
              : `<div style="background:#FFD23F;border:3px solid #1A1A1A;border-radius:16px;padding:6px 14px;box-shadow:4px 4px 0 #1A1A1A;text-align:center;">
                  <div style="font-size:10px;font-weight:900;text-transform:uppercase;color:#1A1A1A;">Skor Tim</div>
                  <div style="font-size:20px;font-weight:900;line-height:1.05;color:#1A1A1A;">${state.teamScore.toLocaleString('id-ID')}</div>
                </div>`
          }
          <div style="background:${displaySecs <= 15 ? '#FF3B30' : '#FFFDF5'};color:${displaySecs <= 15 ? '#FFF' : '#1A1A1A'};border:3px solid #1A1A1A;border-radius:16px;padding:6px 14px;box-shadow:4px 4px 0 #1A1A1A;font-weight:900;font-size:20px;">
            ⏱ ${timerStr}
          </div>
        </div>
      </div>

      ${announceHtml}
      ${countdownHtml}

      <div style="position:absolute;bottom:14px;left:16px;right:16px;display:flex;align-items:center;justify-content:center;gap:8px;flex-wrap:wrap;">
        ${playerCards}
      </div>
    `;
  }
}

function clampS(river: RiverLevelDef, s: number): number {
  return Math.max(0, Math.min(river.length, s));
}

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}
