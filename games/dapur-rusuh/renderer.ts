import * as THREE from 'three';
import { escapeHtml } from '../_shared/canvas';
import { INGREDIENT_CATALOG, type CookwareKind, type IngredientId } from './config';
import {
  computeStars,
  computeThrowTarget,
  getChefSecondaryActionMode,
  getMovingTileCoords,
  type ChefEntity,
  type ChefMood,
  type CookwareItem,
  type DapurState,
  type HeldItem,
  type StationEntity,
} from './simulation';

const TUTORIAL_SEEN_KEY = 'ramean:dapurRusuhTutorialSeen';

interface LevelTheme3D {
  bgTop: string;
  bgBottom: string;
  floorLight: string;
  floorDark: string;
  floorGrout: string;
  counterBody: number;
  counterTop: number;
  wallColor: number;
  wallTrim: number;
  ambientSky: number;
  ambientGround: number;
  sunColor: number;
  sunIntensity: number;
  surroundColor: number;
  lanternColors: number[];
  isNight: boolean;
}

const LEVEL_THEMES: Record<string, LevelTheme3D> = {
  'warung-kota': {
    bgTop: '#FFE5B4',
    bgBottom: '#F7C88B',
    floorLight: '#FFF9EC',
    floorDark: '#F5DFC0',
    floorGrout: '#D9BC92',
    counterBody: 0xb06d3d,
    counterTop: 0xfae6c3,
    wallColor: 0xe08e52,
    wallTrim: 0x7a421f,
    ambientSky: 0xfff8eb,
    ambientGround: 0xe8b279,
    sunColor: 0xfff7e6,
    sunIntensity: 1.85,
    surroundColor: 0x80d16b,
    lanternColors: [0xffd23f, 0xff7b54],
    isNight: false,
  },
  'gerobak-tengah': {
    bgTop: '#9AD8FF',
    bgBottom: '#FFE4A8',
    floorLight: '#F5EFE4',
    floorDark: '#E3D5C1',
    floorGrout: '#C4B39A',
    counterBody: 0x8f5934,
    counterTop: 0xf4ddb1,
    wallColor: 0xd1734d,
    wallTrim: 0x63311f,
    ambientSky: 0xe6f5ff,
    ambientGround: 0xd6a978,
    sunColor: 0xfff5db,
    sunIntensity: 1.8,
    surroundColor: 0x9bb5c9,
    lanternColors: [0xff595e, 0xffca3a],
    isNight: false,
  },
  'dapur-pabrik': {
    bgTop: '#C9E7F2',
    bgBottom: '#9EC5D6',
    floorLight: '#EFF5F9',
    floorDark: '#D7E5EE',
    floorGrout: '#A7BAC7',
    counterBody: 0x5c7385,
    counterTop: 0xe7f0f7,
    wallColor: 0x455b6e,
    wallTrim: 0xfcd03d,
    ambientSky: 0xf0faff,
    ambientGround: 0x8fa7b8,
    sunColor: 0xffffff,
    sunIntensity: 1.75,
    surroundColor: 0x708899,
    lanternColors: [0x4cc9f0, 0xfcd03d],
    isNight: false,
  },
  'gang-kucing': {
    bgTop: '#FF8D6B',
    bgBottom: '#FFD29D',
    floorLight: '#FAE8D4',
    floorDark: '#E9CBA9',
    floorGrout: '#C49F77',
    counterBody: 0xa1593b,
    counterTop: 0xf8e0c4,
    wallColor: 0xc95e44,
    wallTrim: 0x632b1e,
    ambientSky: 0xffd5b3,
    ambientGround: 0x9e5842,
    sunColor: 0xffddb8,
    sunIntensity: 1.75,
    surroundColor: 0x82594f,
    lanternColors: [0xff9f1c, 0xff6b6b],
    isNight: false,
  },
  'pasar-malam': {
    bgTop: '#161A3D',
    bgBottom: '#2B235A',
    floorLight: '#494270',
    floorDark: '#38325C',
    floorGrout: '#241F40',
    counterBody: 0x624178,
    counterTop: 0xe6d3b8,
    wallColor: 0x392857,
    wallTrim: 0xffbe0b,
    ambientSky: 0x9890e3,
    ambientGround: 0x352454,
    sunColor: 0xffebd1,
    sunIntensity: 1.48,
    surroundColor: 0x221d42,
    lanternColors: [0xff4d6d, 0xffd166, 0x06d6a0, 0x4cc9f0],
    isNight: true,
  },
};

interface Particle3D {
  mesh: THREE.Mesh;
  vx: number;
  vy: number;
  vz: number;
  age: number;
  life: number;
  startScale: number;
  endScale: number;
  gravity: number;
}

interface ChefRig {
  root: THREE.Group;
  bodyGroup: THREE.Group;
  hatGroup: THREE.Group;
  leftFoot: THREE.Mesh;
  rightFoot: THREE.Mesh;
  leftHand: THREE.Mesh;
  rightHand: THREE.Mesh;
  heldSlot: THREE.Group;
  heldKey: string;
  faceCanvas: HTMLCanvasElement;
  faceTex: THREE.CanvasTexture;
  lastMood: ChefMood | null;
  floorRing: THREE.Mesh;
  flashlight: THREE.PointLight;
  aimDots: THREE.Mesh[];
  aimRing: THREE.Mesh;
  walkPhase: number;
}

interface StationRig {
  key: string;
  root: THREE.Group;
  itemSlot: THREE.Group;
  itemKey: string;
  knifeMesh?: THREE.Group;
  flameMesh?: THREE.Mesh;
  stackGroup?: THREE.Group;
  lastStackCount?: number;
  beltMat?: THREE.MeshStandardMaterial;
  conveyorDir?: string;
}

interface CatRig {
  root: THREE.Group;
  tail: THREE.Mesh;
  heldSlot: THREE.Group;
  heldKey: string;
}

function formatClock(sec: number): string {
  const clamped = Math.max(0, Math.ceil(sec));
  const mins = Math.floor(clamped / 60);
  const rem = clamped % 60;
  return `${mins}:${String(rem).padStart(2, '0')}`;
}

function cookwareTagIcon(cookware: 'none' | CookwareKind): string {
  switch (cookware) {
    case 'pot':
      return '🍲';
    case 'pan':
      return '🍳';
    case 'grill':
      return '🔥';
    case 'simmer_pot':
      return '🥘';
    case 'bowl':
      return '🥗';
    default:
      return '🍽️';
  }
}

export function shouldShowFirstMatchTutorial(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return localStorage.getItem(TUTORIAL_SEEN_KEY) !== 'true';
  } catch {
    return false;
  }
}

export function markFirstMatchTutorialSeen(): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(TUTORIAL_SEEN_KEY, 'true');
  } catch {
    // Ignore storage errors
  }
}

function serializeHeldItemKey(item: HeldItem | null): string {
  if (!item) return 'none';
  if (item.kind === 'ingredient') return `ing:${item.id}:${item.prep}`;
  if (item.kind === 'plate') {
    const ings = item.ingredients.map((i) => `${i.id}_${i.prep}`).join(',');
    return `plate:${item.dirty ? 'd' : 'c'}:${item.dishId ?? ''}:${ings}`;
  }
  const ings = item.ingredients.map((i) => `${i.id}_${i.prep}`).join(',');
  return `cw:${item.cookware}:${item.state}:${item.dishId ?? ''}:${ings}`;
}

function createCheckerFloorTexture(theme: LevelTheme3D, cols: number, rows: number): THREE.CanvasTexture {
  const tilePx = 64;
  const c = document.createElement('canvas');
  c.width = cols * tilePx;
  c.height = rows * tilePx;
  const ctx = c.getContext('2d')!;
  for (let r = 0; r < rows; r += 1) {
    for (let col = 0; col < cols; col += 1) {
      ctx.fillStyle = (col + r) % 2 === 0 ? theme.floorLight : theme.floorDark;
      ctx.fillRect(col * tilePx, r * tilePx, tilePx, tilePx);
      ctx.strokeStyle = theme.floorGrout;
      ctx.lineWidth = 2;
      ctx.strokeRect(col * tilePx + 1, r * tilePx + 1, tilePx - 2, tilePx - 2);
      // Subtle glossy highlight corner
      ctx.fillStyle = 'rgba(255,255,255,0.14)';
      ctx.fillRect(col * tilePx + 5, r * tilePx + 5, 16, 6);
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function createConveyorTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#2B313B';
  ctx.fillRect(0, 0, 128, 128);
  ctx.fillStyle = '#3B4352';
  for (let i = 0; i < 4; i += 1) {
    ctx.fillRect(i * 32, 8, 18, 112);
  }
  // Yellow chevrons pointing right (+X)
  ctx.strokeStyle = '#FCD03D';
  ctx.lineWidth = 8;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  for (let x = 22; x < 128; x += 64) {
    ctx.beginPath();
    ctx.moveTo(x - 10, 34);
    ctx.lineTo(x + 14, 64);
    ctx.lineTo(x - 10, 94);
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createAwningStripeTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 64;
  const ctx = c.getContext('2d')!;
  for (let i = 0; i < 4; i += 1) {
    ctx.fillStyle = i % 2 === 0 ? '#FF595E' : '#FFF7E6';
    ctx.fillRect(i * 32, 0, 32, 64);
  }
  ctx.fillStyle = '#FCD03D';
  ctx.fillRect(0, 54, 128, 10);
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function drawChefFace(canvas: HTMLCanvasElement, mood: ChefMood): void {
  const ctx = canvas.getContext('2d')!;
  const w = canvas.width;
  const h = canvas.height;
  ctx.clearRect(0, 0, w, h);

  // Rosy cheeks
  ctx.fillStyle = 'rgba(255, 110, 125, 0.45)';
  ctx.beginPath();
  ctx.ellipse(w * 0.23, h * 0.63, 12, 7, 0, 0, Math.PI * 2);
  ctx.ellipse(w * 0.77, h * 0.63, 12, 7, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = '#1A1A1A';
  ctx.fillStyle = '#1A1A1A';
  ctx.lineWidth = 6;
  ctx.lineCap = 'round';

  if (mood === 'celebrate') {
    // Happy ^ ^ eyes
    ctx.beginPath();
    ctx.arc(w * 0.32, h * 0.47, 12, Math.PI * 1.1, Math.PI * 1.9);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(w * 0.68, h * 0.47, 12, Math.PI * 1.1, Math.PI * 1.9);
    ctx.stroke();
    // Big grin
    ctx.fillStyle = '#FF5C77';
    ctx.beginPath();
    ctx.arc(w * 0.5, h * 0.62, 16, 0, Math.PI);
    ctx.fill();
    ctx.stroke();
    return;
  }

  if (mood === 'panic') {
    // Wide scared eyes
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.arc(w * 0.32, h * 0.44, 15, 0, Math.PI * 2);
    ctx.arc(w * 0.68, h * 0.44, 15, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#1A1A1A';
    ctx.beginPath();
    ctx.arc(w * 0.32, h * 0.44, 5.5, 0, Math.PI * 2);
    ctx.arc(w * 0.68, h * 0.44, 5.5, 0, Math.PI * 2);
    ctx.fill();
    // Open O mouth
    ctx.fillStyle = '#FF595E';
    ctx.beginPath();
    ctx.ellipse(w * 0.5, h * 0.72, 11, 14, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    // Sweat drop
    ctx.fillStyle = '#4CC9F0';
    ctx.beginPath();
    ctx.moveTo(w * 0.87, h * 0.16);
    ctx.quadraticCurveTo(w * 0.96, h * 0.32, w * 0.87, h * 0.36);
    ctx.quadraticCurveTo(w * 0.78, h * 0.32, w * 0.87, h * 0.16);
    ctx.fill();
    return;
  }

  if (mood === 'working' || mood === 'dash') {
    // Determined eyebrows + focused eyes
    ctx.beginPath();
    ctx.arc(w * 0.32, h * 0.46, 9, 0, Math.PI * 2);
    ctx.arc(w * 0.68, h * 0.46, 9, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.arc(w * 0.35, h * 0.42, 3, 0, Math.PI * 2);
    ctx.arc(w * 0.71, h * 0.42, 3, 0, Math.PI * 2);
    ctx.fill();
    // Slanted brows
    ctx.beginPath();
    ctx.moveTo(w * 0.2, h * 0.28);
    ctx.lineTo(w * 0.42, h * 0.34);
    ctx.moveTo(w * 0.8, h * 0.28);
    ctx.lineTo(w * 0.58, h * 0.34);
    ctx.stroke();
    // Gritted smile
    ctx.beginPath();
    ctx.moveTo(w * 0.39, h * 0.71);
    ctx.quadraticCurveTo(w * 0.5, h * 0.77, w * 0.61, h * 0.71);
    ctx.stroke();
    return;
  }

  // Normal / carrying cheerful face
  ctx.beginPath();
  ctx.arc(w * 0.32, h * 0.45, 9.5, 0, Math.PI * 2);
  ctx.arc(w * 0.68, h * 0.45, 9.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#FFFFFF';
  ctx.beginPath();
  ctx.arc(w * 0.35, h * 0.41, 3.4, 0, Math.PI * 2);
  ctx.arc(w * 0.71, h * 0.41, 3.4, 0, Math.PI * 2);
  ctx.fill();

  ctx.beginPath();
  ctx.arc(w * 0.5, h * 0.6, 13, 0.15 * Math.PI, 0.85 * Math.PI);
  ctx.stroke();
}

function buildIngredientMesh3D(id: IngredientId, prep: 'raw' | 'chopped'): THREE.Group {
  const g = new THREE.Group();
  const meta = INGREDIENT_CATALOG[id];
  const color = new THREE.Color(meta.color);
  const mat = new THREE.MeshStandardMaterial({ color, roughness: 0.45, metalness: 0.05 });

  if (prep === 'chopped') {
    // Neat chopped cubes/slices cluster
    const offsets = [
      [-0.09, 0.05, -0.06],
      [0.08, 0.05, -0.05],
      [0, 0.05, 0.09],
      [-0.02, 0.12, 0.01],
    ];
    for (const [ox, oy, oz] of offsets) {
      const piece = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.075, 0.11), mat);
      piece.position.set(ox!, oy!, oz!);
      piece.rotation.y = ox! * 8;
      piece.castShadow = true;
      g.add(piece);
    }
    return g;
  }

  switch (id) {
    case 'sawi': {
      for (let i = 0; i < 4; i += 1) {
        const leaf = new THREE.Mesh(
          new THREE.ConeGeometry(0.11, 0.22, 6),
          new THREE.MeshStandardMaterial({
            color: i % 2 === 0 ? 0x22c55e : 0x4ade80,
            roughness: 0.5,
          }),
        );
        const ang = (i / 4) * Math.PI * 2;
        leaf.position.set(Math.cos(ang) * 0.06, 0.11, Math.sin(ang) * 0.06);
        leaf.rotation.z = Math.cos(ang) * 0.35;
        leaf.rotation.x = Math.sin(ang) * 0.35;
        leaf.castShadow = true;
        g.add(leaf);
      }
      break;
    }
    case 'ayam': {
      const meat = new THREE.Mesh(new THREE.SphereGeometry(0.14, 12, 10), mat);
      meat.scale.set(1.2, 0.85, 0.9);
      meat.position.set(-0.04, 0.11, 0);
      meat.castShadow = true;
      g.add(meat);
      const bone = new THREE.Mesh(
        new THREE.CylinderGeometry(0.032, 0.032, 0.18, 8),
        new THREE.MeshStandardMaterial({ color: 0xfff8e7, roughness: 0.4 }),
      );
      bone.rotation.z = Math.PI * 0.5;
      bone.position.set(0.11, 0.11, 0);
      g.add(bone);
      break;
    }
    case 'telur': {
      const egg = new THREE.Mesh(
        new THREE.SphereGeometry(0.12, 12, 10),
        new THREE.MeshStandardMaterial({ color: 0xfde68a, roughness: 0.35 }),
      );
      egg.scale.set(0.85, 1.15, 0.85);
      egg.position.y = 0.12;
      egg.castShadow = true;
      g.add(egg);
      break;
    }
    case 'es': {
      const ice = new THREE.Mesh(
        new THREE.BoxGeometry(0.2, 0.19, 0.2),
        new THREE.MeshStandardMaterial({
          color: 0x7be6ff,
          roughness: 0.12,
          metalness: 0.1,
          transparent: true,
          opacity: 0.88,
        }),
      );
      ice.position.y = 0.11;
      ice.rotation.y = 0.4;
      ice.castShadow = true;
      g.add(ice);
      break;
    }
    case 'teh': {
      const cup = new THREE.Mesh(
        new THREE.CylinderGeometry(0.12, 0.09, 0.22, 10),
        new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.3 }),
      );
      cup.position.y = 0.12;
      cup.castShadow = true;
      g.add(cup);
      const rim = new THREE.Mesh(
        new THREE.CylinderGeometry(0.126, 0.126, 0.03, 10),
        new THREE.MeshStandardMaterial({ color: 0xfff4d6 }),
      );
      rim.position.y = 0.23;
      g.add(rim);
      break;
    }
    case 'bakso': {
      const pts = [
        [-0.08, 0.09, -0.05],
        [0.08, 0.09, -0.05],
        [0, 0.09, 0.08],
        [0, 0.17, 0],
      ];
      for (const [bx, by, bz] of pts) {
        const ball = new THREE.Mesh(new THREE.SphereGeometry(0.085, 10, 8), mat);
        ball.position.set(bx!, by!, bz!);
        ball.castShadow = true;
        g.add(ball);
      }
      break;
    }
    case 'tahu': {
      const block = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.16, 0.22), mat);
      block.position.y = 0.09;
      block.castShadow = true;
      g.add(block);
      break;
    }
    case 'nasi': {
      const dome = new THREE.Mesh(
        new THREE.SphereGeometry(0.15, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.6),
        new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.65 }),
      );
      dome.position.y = 0.04;
      dome.castShadow = true;
      g.add(dome);
      break;
    }
    default: {
      // mie / kacang
      const mound = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.15, 0.13, 12), mat);
      mound.position.y = 0.08;
      mound.castShadow = true;
      g.add(mound);
      break;
    }
  }
  return g;
}

function buildHeldItemMesh3D(item: HeldItem): THREE.Group {
  const g = new THREE.Group();

  if (item.kind === 'ingredient') {
    g.add(buildIngredientMesh3D(item.id, item.prep));
    return g;
  }

  if (item.kind === 'plate') {
    const plateColor = item.dirty ? 0xc2aa88 : 0xffffff;
    const plate = new THREE.Mesh(
      new THREE.CylinderGeometry(0.28, 0.22, 0.055, 18),
      new THREE.MeshStandardMaterial({ color: plateColor, roughness: 0.28, metalness: 0.06 }),
    );
    plate.position.y = 0.035;
    plate.castShadow = true;
    plate.receiveShadow = true;
    g.add(plate);

    const rim = new THREE.Mesh(
      new THREE.TorusGeometry(0.24, 0.022, 8, 18),
      new THREE.MeshStandardMaterial({
        color: item.dirty ? 0x8c7050 : 0xe2e8f0,
        roughness: 0.35,
      }),
    );
    rim.rotation.x = Math.PI * 0.5;
    rim.position.y = 0.062;
    g.add(rim);

    if (item.dirty) {
      // Dirty brown stains
      const stain = new THREE.Mesh(
        new THREE.CylinderGeometry(0.13, 0.13, 0.015, 10),
        new THREE.MeshStandardMaterial({ color: 0x7c5334, roughness: 0.8 }),
      );
      stain.position.set(0.04, 0.068, -0.02);
      g.add(stain);
    } else if (item.dishId) {
      // Plated finished dish mound with garnish!
      const dishColorMap: Record<string, number> = {
        es_teh: 0xd97706,
        mie_rebus: 0xf59e0b,
        nasi_goreng: 0xe67e22,
        sate: 0x9c4a1a,
        bakso: 0x8d6e63,
        gado_gado: 0x4ade80,
      };
      const dishCol = dishColorMap[item.dishId] ?? 0xffb703;
      if (item.dishId === 'es_teh') {
        const glass = new THREE.Mesh(
          new THREE.CylinderGeometry(0.14, 0.11, 0.28, 12),
          new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.2 }),
        );
        glass.position.y = 0.18;
        glass.castShadow = true;
        g.add(glass);
        const straw = new THREE.Mesh(
          new THREE.CylinderGeometry(0.018, 0.018, 0.22, 6),
          new THREE.MeshStandardMaterial({ color: 0xff595e }),
        );
        straw.position.set(0.04, 0.31, 0);
        straw.rotation.z = -0.25;
        g.add(straw);
      } else {
        const mound = new THREE.Mesh(
          new THREE.SphereGeometry(0.19, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.58),
          new THREE.MeshStandardMaterial({ color: dishCol, roughness: 0.45 }),
        );
        mound.position.y = 0.06;
        mound.castShadow = true;
        g.add(mound);
        const garnish = new THREE.Mesh(
          new THREE.SphereGeometry(0.06, 8, 8),
          new THREE.MeshStandardMaterial({ color: 0x22c55e, roughness: 0.4 }),
        );
        garnish.position.set(0, 0.23, 0);
        g.add(garnish);
      }
    } else if (item.ingredients.length > 0) {
      item.ingredients.forEach((req, idx) => {
        const sub = buildIngredientMesh3D(req.id, req.prep);
        sub.scale.setScalar(0.65);
        sub.position.set((idx - (item.ingredients.length - 1) * 0.5) * 0.14, 0.055, 0);
        g.add(sub);
      });
    }
    return g;
  }

  // Cookware (pot, pan, grill, simmer_pot, bowl)
  const cw = item as CookwareItem;
  const isBurnt = cw.state === 'burnt';
  const isCleaning = cw.state === 'cleaning';
  const bodyColor = isBurnt
    ? 0x1e1b18
    : isCleaning
      ? 0x67e8f9
      : cw.cookware === 'pan'
        ? 0x475569
        : cw.cookware === 'grill'
          ? 0x4b3838
          : cw.cookware === 'bowl'
            ? 0x4cc9f0
            : cw.cookware === 'simmer_pot'
              ? 0xe88b25
              : 0x94a3b8;

  const mat = new THREE.MeshStandardMaterial({
    color: bodyColor,
    roughness: cw.cookware === 'bowl' ? 0.3 : 0.32,
    metalness: cw.cookware === 'bowl' ? 0.05 : 0.45,
  });

  if (cw.cookware === 'pan') {
    const pan = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.24, 0.11, 18), mat);
    pan.position.y = 0.06;
    pan.castShadow = true;
    g.add(pan);
    const handle = new THREE.Mesh(
      new THREE.BoxGeometry(0.28, 0.045, 0.07),
      new THREE.MeshStandardMaterial({ color: 0x1a1a1a, roughness: 0.6 }),
    );
    handle.position.set(0.36, 0.09, 0);
    g.add(handle);
  } else if (cw.cookware === 'grill') {
    const tray = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.08, 0.44), mat);
    tray.position.y = 0.05;
    tray.castShadow = true;
    g.add(tray);
    for (let i = -2; i <= 2; i += 1) {
      const bar = new THREE.Mesh(
        new THREE.CylinderGeometry(0.015, 0.015, 0.42, 6),
        new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.7, roughness: 0.3 }),
      );
      bar.rotation.x = Math.PI * 0.5;
      bar.position.set(i * 0.1, 0.1, 0);
      g.add(bar);
    }
  } else if (cw.cookware === 'bowl') {
    const bowl = new THREE.Mesh(
      new THREE.SphereGeometry(0.26, 16, 10, 0, Math.PI * 2, Math.PI * 0.45, Math.PI * 0.55),
      mat,
    );
    bowl.position.y = 0.22;
    bowl.castShadow = true;
    g.add(bowl);
  } else {
    // pot or simmer_pot
    const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.23, 0.28, 18), mat);
    pot.position.y = 0.15;
    pot.castShadow = true;
    g.add(pot);
    const handleMat = new THREE.MeshStandardMaterial({ color: 0x1f2937, roughness: 0.5 });
    for (const side of [-1, 1]) {
      const h = new THREE.Mesh(new THREE.TorusGeometry(0.06, 0.02, 6, 10), handleMat);
      h.position.set(side * 0.27, 0.21, 0);
      g.add(h);
    }
  }

  // Soup / filling inside cookware
  if (cw.ingredients.length > 0 || cw.dishId || isBurnt) {
    const fillColor = isBurnt
      ? 0x181512
      : cw.state === 'ready'
        ? 0xfbbf24
        : cw.state === 'warning'
          ? 0xff595e
          : cw.cookware === 'bowl'
            ? 0x4ade80
            : 0xf59e0b;
    const fillY = cw.cookware === 'pan' || cw.cookware === 'grill' ? 0.115 : 0.25;
    const fill = new THREE.Mesh(
      new THREE.CylinderGeometry(0.21, 0.2, 0.04, 14),
      new THREE.MeshStandardMaterial({
        color: fillColor,
        roughness: 0.35,
        emissive: cw.state === 'warning' ? 0x551100 : 0x000000,
      }),
    );
    fill.position.y = fillY;
    g.add(fill);
  }

  return g;
}

export class DapurRusuhRenderer {
  private container: HTMLElement | null = null;
  private viewportEl: HTMLElement | null = null;
  private webglCanvas: HTMLCanvasElement | null = null;
  private overlayCanvas: HTMLCanvasElement | null = null;
  private overlayCtx: CanvasRenderingContext2D | null = null;

  private hudOrdersEl: HTMLElement | null = null;
  private hudScoreEl: HTMLElement | null = null;
  private hudTimerEl: HTMLElement | null = null;
  private hudBannerEl: HTMLElement | null = null;
  private hudTutorialEl: HTMLElement | null = null;
  private hudDebugEl: HTMLElement | null = null;
  private hudLevelPillEl: HTMLElement | null = null;
  private hudLegendEl: HTMLElement | null = null;

  // Three.js scene graph
  private renderer3d: THREE.WebGLRenderer | null = null;
  private scene: THREE.Scene | null = null;
  private camera: THREE.PerspectiveCamera | null = null;
  private hemiLight: THREE.HemisphereLight | null = null;
  private sunLight: THREE.DirectionalLight | null = null;
  private levelGroup: THREE.Group | null = null;
  private dynamicGroup: THREE.Group | null = null;
  private fxGroup: THREE.Group | null = null;
  private targetHighlightMesh: THREE.Group | null = null;

  private builtLevelId = '';
  private currentTheme: LevelTheme3D = LEVEL_THEMES['warung-kota']!;
  private stationRigs = new Map<string, StationRig>();
  private movingRigs: StationRig[] = [];
  private chefRigs = new Map<string, ChefRig>();
  private thrownMeshes = new Map<number, THREE.Group>();
  private floorMeshes = new Map<number, THREE.Group>();
  private catRig: CatRig | null = null;
  private lanternLights: THREE.PointLight[] = [];
  private particles: Particle3D[] = [];

  private width = 1280;
  private height = 600;
  private dpr = 1;
  private debugEnabled = false;
  private tutorialOpen = false;
  private bannerTimer = 0;
  private hudSyncTimer = 0;
  private fpsSmoothed = 60;
  private lastLegendKey = '';
  private shakeTimer = 0;
  private shakeStrength = 0;
  private steamSpawnTimer = 0;
  private projVec = new THREE.Vector3();

  private onResizeBound: (() => void) | null = null;
  private onKeyDownBound: ((e: KeyboardEvent) => void) | null = null;
  private onTutorialDismissed: (() => void) | null = null;

  mount(container: HTMLElement, onTutorialDismissed?: () => void): void {
    this.unmount();
    this.container = container;
    this.onTutorialDismissed = onTutorialDismissed ?? null;

    container.innerHTML = `
      <div class="relative w-full h-full min-h-[540px] bg-[#F5EFE0] rounded-[24px] border-[4px] border-[#1A1A1A] shadow-[7px_7px_0px_#1A1A1A] overflow-hidden select-none flex flex-col justify-between p-3 gap-2.5">
        <!-- 1. TOP HUD: Order Tickets Row + Team Score & Stars + Timer -->
        <header class="relative z-20 flex flex-wrap items-start justify-between gap-2.5 shrink-0">
          <div data-role="orders" class="flex items-stretch gap-2 flex-wrap"></div>

          <div class="flex items-center gap-2 ml-auto shrink-0">
            <div data-role="score" class="bg-[#FCD03D] border-[3px] border-[#1A1A1A] rounded-2xl shadow-[4px_4px_0px_#1A1A1A] px-3.5 py-1.5 flex items-center gap-3"></div>
            <div data-role="timer" class="bg-white border-[3px] border-[#1A1A1A] rounded-2xl shadow-[4px_4px_0px_#1A1A1A] px-3.5 py-2 font-display text-2xl text-[#1A1A1A] leading-none">
              ⏱ 3:00
            </div>
          </div>
        </header>

        <!-- 2. CENTER 3D OVERCOOKED KITCHEN VIEWPORT -->
        <div data-role="viewport" class="relative flex-1 min-h-[340px] w-full flex items-center justify-center rounded-2xl border-[3.5px] border-[#1A1A1A] bg-[#2B2340] shadow-[5px_5px_0px_#1A1A1A] overflow-hidden">
          <canvas data-role="webgl" class="block w-full h-full"></canvas>
          <canvas data-role="overlay" class="pointer-events-none absolute inset-0 w-full h-full z-10"></canvas>

          <div data-role="banner" class="pointer-events-none hidden absolute top-[18%] left-1/2 -translate-x-1/2 z-30"></div>

          <!-- First-Ever Match Tutorial Overlay (Dismissible, persisted in localStorage) -->
          <div data-role="tutorial" class="hidden absolute inset-0 z-40 bg-[#1A1A1A]/75 flex items-center justify-center p-4">
            <div class="bg-[#FFF9EC] border-[4px] border-[#1A1A1A] shadow-[8px_8px_0px_#1A1A1A] rounded-3xl max-w-xl w-full p-6 text-center space-y-4">
              <span class="inline-block bg-[#FCD03D] text-[#1A1A1A] border-[2.5px] border-[#1A1A1A] rounded-full px-3.5 py-1 text-xs font-black uppercase">
                🍳 PANDUAN CEPAT DAPUR RUSUH 3D
              </span>
              <h2 class="font-display text-3xl text-[#1A1A1A]">Masak, Lempar, &amp; Dash Bareng!</h2>
              <div class="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-left text-xs font-extrabold text-[#1A1A1A]">
                <div class="bg-white border-[2.5px] border-[#1A1A1A] rounded-2xl p-3 space-y-1">
                  <div class="text-lg">🖐️ AMBIL (A)</div>
                  <p>Ambil bahan, taruh di talenan/kompor, tuang ke piring, oper dekat, &amp; sajikan di Loket Antar!</p>
                </div>
                <div class="bg-white border-[2.5px] border-[#1A1A1A] rounded-2xl p-3 space-y-1">
                  <div class="text-lg">🔪 LEMPAR / DASH (B)</div>
                  <p><strong>Tahan B</strong> di Talenan/Wastafel buat potong &amp; cuci. Pegang bahan? <strong>Tap B buat LEMPAR 3D</strong> ke teman atau langsung ke panci! Tangan kosong? <strong>Tap B buat DASH</strong> &amp; usir kucing!</p>
                </div>
                <div class="bg-white border-[2.5px] border-[#1A1A1A] rounded-2xl p-3 space-y-1">
                  <div class="text-lg">🔥 AWAS GOSONG</div>
                  <p>Angkat panci/wajan saat matang! Kalau gosong, buang ke Sampah lalu tunggu 3d sampai bersih.</p>
                </div>
              </div>
              <button type="button" data-action="dismiss-tutorial" class="bg-[#FF6B4A] hover:bg-[#e85535] text-white border-[3px] border-[#1A1A1A] shadow-[4px_4px_0px_#1A1A1A] rounded-full px-8 py-3 font-display text-xl cursor-pointer">
                🚀 SIAP MASAK 3D!
              </button>
            </div>
          </div>

          <pre data-role="debug" class="hidden pointer-events-none absolute top-2 right-2 z-30 bg-[#111111]/90 text-[#5BD5FC] border-[2px] border-[#5BD5FC] rounded-xl p-2 text-[11px] leading-snug font-mono max-w-[380px] whitespace-pre"></pre>
        </div>

        <!-- 3. BOTTOM QUICK LEGEND -->
        <footer class="relative z-20 flex flex-wrap items-center justify-between gap-2 text-xs font-extrabold text-[#1A1A1A] shrink-0">
          <div data-role="level-pill" class="bg-white border-[2.5px] border-[#1A1A1A] shadow-[3px_3px_0px_#1A1A1A] rounded-full px-3.5 py-1">
            🍳 DAPUR RUSUH 3D · Tekan [D] Debug
          </div>
          <div data-role="legend" class="flex flex-wrap items-center gap-3 bg-white border-[2.5px] border-[#1A1A1A] shadow-[3px_3px_0px_#1A1A1A] rounded-full px-4 py-1"></div>
        </footer>
      </div>
    `;

    this.viewportEl = container.querySelector('[data-role="viewport"]');
    this.webglCanvas = container.querySelector('[data-role="webgl"]');
    this.overlayCanvas = container.querySelector('[data-role="overlay"]');
    this.overlayCtx = this.overlayCanvas?.getContext('2d') ?? null;

    this.hudOrdersEl = container.querySelector('[data-role="orders"]');
    this.hudScoreEl = container.querySelector('[data-role="score"]');
    this.hudTimerEl = container.querySelector('[data-role="timer"]');
    this.hudBannerEl = container.querySelector('[data-role="banner"]');
    this.hudTutorialEl = container.querySelector('[data-role="tutorial"]');
    this.hudDebugEl = container.querySelector('[data-role="debug"]');
    this.hudLevelPillEl = container.querySelector('[data-role="level-pill"]');
    this.hudLegendEl = container.querySelector('[data-role="legend"]');
    this.lastLegendKey = '';

    const dismissBtn = container.querySelector('[data-action="dismiss-tutorial"]');
    dismissBtn?.addEventListener('click', () => {
      this.hideTutorial();
    });

    this.initThree();
    this.resize();

    this.onResizeBound = () => this.resize();
    window.addEventListener('resize', this.onResizeBound);

    this.onKeyDownBound = (e: KeyboardEvent) => {
      if (e.key === 'd' || e.key === 'D') {
        this.debugEnabled = !this.debugEnabled;
        if (this.hudDebugEl) {
          this.hudDebugEl.classList.toggle('hidden', !this.debugEnabled);
        }
      } else if (this.tutorialOpen && (e.key === 'Enter' || e.key === 'Escape' || e.key === ' ')) {
        this.hideTutorial();
      }
    };
    window.addEventListener('keydown', this.onKeyDownBound);
  }

  private initThree(): void {
    if (!this.webglCanvas) return;
    try {
      const renderer = new THREE.WebGLRenderer({
        canvas: this.webglCanvas,
        antialias: true,
        alpha: true,
        powerPreference: 'high-performance',
      });
      renderer.shadowMap.enabled = true;
      renderer.shadowMap.type = THREE.PCFShadowMap;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.22;
      this.renderer3d = renderer;

      const scene = new THREE.Scene();
      this.scene = scene;

      const camera = new THREE.PerspectiveCamera(34, 16 / 9, 0.5, 90);
      this.camera = camera;

      const hemi = new THREE.HemisphereLight(0xfff8eb, 0xe8b279, 1.15);
      scene.add(hemi);
      this.hemiLight = hemi;

      const sun = new THREE.DirectionalLight(0xfff7e6, 1.8);
      sun.position.set(11, 18, 12);
      sun.castShadow = true;
      sun.shadow.mapSize.width = 1024;
      sun.shadow.mapSize.height = 1024;
      sun.shadow.camera.near = 2;
      sun.shadow.camera.far = 45;
      sun.shadow.camera.left = -11;
      sun.shadow.camera.right = 11;
      sun.shadow.camera.top = 10;
      sun.shadow.camera.bottom = -10;
      sun.shadow.bias = -0.0006;
      scene.add(sun);
      this.sunLight = sun;

      this.levelGroup = new THREE.Group();
      this.dynamicGroup = new THREE.Group();
      this.fxGroup = new THREE.Group();
      scene.add(this.levelGroup);
      scene.add(this.dynamicGroup);
      scene.add(this.fxGroup);
    } catch {
      // Headless / WebGL unavailable fallback
      this.renderer3d = null;
    }
  }

  showTutorial(): void {
    this.tutorialOpen = true;
    this.hudTutorialEl?.classList.remove('hidden');
  }

  hideTutorial(): void {
    if (!this.tutorialOpen) return;
    this.tutorialOpen = false;
    markFirstMatchTutorialSeen();
    this.hudTutorialEl?.classList.add('hidden');
    this.onTutorialDismissed?.();
  }

  isTutorialOpen(): boolean {
    return this.tutorialOpen;
  }

  unmount(): void {
    if (this.onResizeBound) {
      window.removeEventListener('resize', this.onResizeBound);
      this.onResizeBound = null;
    }
    if (this.onKeyDownBound) {
      window.removeEventListener('keydown', this.onKeyDownBound);
      this.onKeyDownBound = null;
    }
    this.clearDynamicEntities();
    if (this.renderer3d) {
      this.renderer3d.dispose();
      this.renderer3d = null;
    }
    this.scene = null;
    this.camera = null;
    this.levelGroup = null;
    this.dynamicGroup = null;
    this.fxGroup = null;
    this.builtLevelId = '';
    if (this.container) this.container.innerHTML = '';
    this.container = null;
    this.viewportEl = null;
    this.webglCanvas = null;
    this.overlayCanvas = null;
    this.overlayCtx = null;
    this.particles = [];
    this.bannerTimer = 0;
    this.tutorialOpen = false;
  }

  private clearDynamicEntities(): void {
    for (const rig of this.chefRigs.values()) {
      rig.faceTex.dispose();
      this.dynamicGroup?.remove(rig.root);
      this.dynamicGroup?.remove(rig.floorRing);
      rig.aimDots.forEach((d) => this.fxGroup?.remove(d));
      this.fxGroup?.remove(rig.aimRing);
    }
    this.chefRigs.clear();
    for (const m of this.thrownMeshes.values()) this.dynamicGroup?.remove(m);
    this.thrownMeshes.clear();
    for (const m of this.floorMeshes.values()) this.dynamicGroup?.remove(m);
    this.floorMeshes.clear();
    if (this.catRig) {
      this.dynamicGroup?.remove(this.catRig.root);
      this.catRig = null;
    }
    for (const p of this.particles) {
      this.fxGroup?.remove(p.mesh);
    }
    this.particles = [];
  }

  resetVisuals(): void {
    this.clearDynamicEntities();
    this.builtLevelId = '';
    this.bannerTimer = 0;
    this.shakeTimer = 0;
    this.lastLegendKey = '';
    if (this.hudBannerEl) this.hudBannerEl.classList.add('hidden');
  }

  triggerShake(strength = 0.14, duration = 0.22): void {
    this.shakeStrength = Math.max(this.shakeStrength, strength);
    this.shakeTimer = Math.max(this.shakeTimer, duration);
  }

  showBanner(text: string, color = '#FCD03D', duration = 1.25): void {
    this.bannerTimer = duration;
    if (this.hudBannerEl) {
      this.hudBannerEl.innerHTML = `
        <div style="background:${color}" class="px-5 py-2.5 rounded-2xl border-[4px] border-[#1A1A1A] shadow-[6px_6px_0px_#1A1A1A] font-display text-2xl sm:text-3xl text-[#1A1A1A] whitespace-nowrap animate-bounce">
          ${escapeHtml(text)}
        </div>
      `;
      this.hudBannerEl.classList.remove('hidden');
    }
  }

  spawnStationBurst(
    state: DapurState,
    col: number,
    row: number,
    color: string,
    count = 10,
    reduceMotion = false,
  ): void {
    if (reduceMotion || !this.fxGroup) return;
    const wx = col + 0.5;
    const wz = row + 0.5;
    const colHex = new THREE.Color(color);
    for (let i = 0; i < count; i += 1) {
      const ang = (i / count) * Math.PI * 2 + Math.random() * 0.4;
      const spd = 1.1 + Math.random() * 1.9;
      this.addParticle3D(
        wx,
        1.05,
        wz,
        Math.cos(ang) * spd,
        2.1 + Math.random() * 1.5,
        Math.sin(ang) * spd,
        colHex,
        0.11,
        0.01,
        0.48 + Math.random() * 0.25,
        7.2,
      );
    }
    void state;
  }

  spawnWorldBurst(
    x: number,
    y: number,
    color: string,
    count = 10,
    reduceMotion = false,
  ): void {
    if (reduceMotion || !this.fxGroup) return;
    const colHex = new THREE.Color(color);
    for (let i = 0; i < count; i += 1) {
      const ang = (i / count) * Math.PI * 2 + Math.random() * 0.4;
      const spd = 0.9 + Math.random() * 1.8;
      this.addParticle3D(
        x,
        0.75,
        y,
        Math.cos(ang) * spd,
        1.8 + Math.random() * 1.4,
        Math.sin(ang) * spd,
        colHex,
        0.1,
        0.01,
        0.42 + Math.random() * 0.2,
        6.5,
      );
    }
  }

  spawnPlateClink(state: DapurState, col: number, row: number, reduceMotion = false): void {
    this.spawnStationBurst(state, col, row, '#FFFFFF', 7, reduceMotion);
  }

  private addParticle3D(
    x: number,
    y: number,
    z: number,
    vx: number,
    vy: number,
    vz: number,
    color: THREE.Color,
    startScale: number,
    endScale: number,
    life: number,
    gravity: number,
  ): void {
    if (!this.fxGroup || this.particles.length > 140) return;
    const mesh = new THREE.Mesh(
      new THREE.SphereGeometry(1, 7, 6),
      new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.92 }),
    );
    mesh.position.set(x, y, z);
    mesh.scale.setScalar(startScale);
    this.fxGroup.add(mesh);
    this.particles.push({ mesh, vx, vy, vz, age: 0, life, startScale, endScale, gravity });
  }

  private resize(): void {
    if (!this.viewportEl || !this.overlayCanvas) return;
    const rect = this.viewportEl.getBoundingClientRect();
    this.width = Math.max(320, Math.round(rect.width));
    this.height = Math.max(240, Math.round(rect.height));
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);

    this.overlayCanvas.width = Math.round(this.width * this.dpr);
    this.overlayCanvas.height = Math.round(this.height * this.dpr);

    if (this.renderer3d && this.camera) {
      this.renderer3d.setPixelRatio(this.dpr);
      this.renderer3d.setSize(this.width, this.height, false);
      this.camera.aspect = this.width / this.height;
      this.camera.updateProjectionMatrix();
    }
  }

  private buildLevelScene(state: DapurState): void {
    if (!this.levelGroup || !this.scene) return;
    this.builtLevelId = state.level.id;

    // Clear previous level geometry
    while (this.levelGroup.children.length > 0) {
      this.levelGroup.remove(this.levelGroup.children[0]!);
    }
    this.stationRigs.clear();
    this.movingRigs = [];
    this.lanternLights = [];

    const theme = LEVEL_THEMES[state.level.id] ?? LEVEL_THEMES['warung-kota']!;
    this.currentTheme = theme;

    if (this.viewportEl) {
      this.viewportEl.style.background = `linear-gradient(180deg, ${theme.bgTop} 0%, ${theme.bgBottom} 100%)`;
    }
    if (this.hemiLight) {
      this.hemiLight.color.setHex(theme.ambientSky);
      this.hemiLight.groundColor.setHex(theme.ambientGround);
    }
    if (this.sunLight) {
      this.sunLight.color.setHex(theme.sunColor);
      this.sunLight.intensity = theme.sunIntensity;
    }

    const cols = state.level.cols;
    const rows = state.level.rows;
    const cx = cols * 0.5;
    const cz = rows * 0.5;

    // 1. Exterior surround courtyard / deck (Overcooked floating diorama feel!)
    const surroundGeo = new THREE.PlaneGeometry(46, 36);
    const surroundMat = new THREE.MeshStandardMaterial({
      color: theme.surroundColor,
      roughness: 0.92,
    });
    const surround = new THREE.Mesh(surroundGeo, surroundMat);
    surround.rotation.x = -Math.PI * 0.5;
    surround.position.set(cx, -0.58, cz);
    surround.receiveShadow = true;
    this.levelGroup.add(surround);

    // Kitchen foundation slab (elevated island plinth)
    const slab = new THREE.Mesh(
      new THREE.BoxGeometry(cols + 0.5, 0.56, rows + 0.5),
      new THREE.MeshStandardMaterial({ color: theme.wallTrim, roughness: 0.78 }),
    );
    slab.position.set(cx, -0.29, cz);
    slab.receiveShadow = true;
    this.levelGroup.add(slab);

    // 2. Checkered tiled kitchen floor
    const floorTex = createCheckerFloorTexture(theme, cols, rows);
    const floorMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(cols, rows),
      new THREE.MeshStandardMaterial({ map: floorTex, roughness: 0.65, metalness: 0.04 }),
    );
    floorMesh.rotation.x = -Math.PI * 0.5;
    floorMesh.position.set(cx, 0.005, cz);
    floorMesh.receiveShadow = true;
    this.levelGroup.add(floorMesh);

    // 3. Back decorative wall, menu boards & hanging warung string-light lanterns along north edge
    const backWall = new THREE.Mesh(
      new THREE.BoxGeometry(cols + 0.4, 1.55, 0.28),
      new THREE.MeshStandardMaterial({ color: theme.wallColor, roughness: 0.72 }),
    );
    backWall.position.set(cx, 0.78, -0.16);
    backWall.receiveShadow = true;
    this.levelGroup.add(backWall);

    // Decorative wooden menu board on center back wall
    const boardFrame = new THREE.Mesh(
      new THREE.BoxGeometry(2.6, 0.85, 0.12),
      new THREE.MeshStandardMaterial({ color: theme.wallTrim, roughness: 0.6 }),
    );
    boardFrame.position.set(cx, 1.48, -0.02);
    this.levelGroup.add(boardFrame);
    const boardFace = new THREE.Mesh(
      new THREE.BoxGeometry(2.35, 0.65, 0.04),
      new THREE.MeshStandardMaterial({ color: theme.isNight ? 0x1b2238 : 0x243b2e, roughness: 0.85 }),
    );
    boardFace.position.set(cx, 1.48, 0.04);
    this.levelGroup.add(boardFace);

    // Overhead string-light wire & colorful glowing lanterns!
    const wire = new THREE.Mesh(
      new THREE.CylinderGeometry(0.022, 0.022, cols + 0.2, 6),
      new THREE.MeshStandardMaterial({ color: 0x1f2937 }),
    );
    wire.rotation.z = Math.PI * 0.5;
    wire.position.set(cx, 2.04, -0.05);
    this.levelGroup.add(wire);

    const stringCount = 7;
    for (let i = 0; i < stringCount; i += 1) {
      const lx = 1.1 + (i / (stringCount - 1)) * (cols - 2.2);
      const lCol = theme.lanternColors[i % theme.lanternColors.length]!;
      const bulb = new THREE.Mesh(
        new THREE.SphereGeometry(theme.isNight ? 0.24 : 0.17, 10, 10),
        new THREE.MeshStandardMaterial({
          color: lCol,
          emissive: lCol,
          emissiveIntensity: theme.isNight ? 1.85 : 0.75,
        }),
      );
      bulb.position.set(lx, 1.88, -0.05);
      this.levelGroup.add(bulb);

      if (theme.isNight && i % 2 === 0) {
        const pt = new THREE.PointLight(lCol, 1.8, 9.5);
        pt.position.set(lx, 2.2, 0.9);
        this.levelGroup.add(pt);
        this.lanternLights.push(pt);
      }
    }

    // Exterior patio walkway & cozy outdoor warung stools/tables framing the diorama!
    const patioMat = new THREE.MeshStandardMaterial({
      color: theme.isNight ? 0x2d254f : 0xe8d5b7,
      roughness: 0.88,
    });
    const patio = new THREE.Mesh(new THREE.BoxGeometry(cols + 3.8, 0.08, rows + 3.2), patioMat);
    patio.position.set(cx, -0.54, cz);
    patio.receiveShadow = true;
    this.levelGroup.add(patio);

    // Cute potted plants & outdoor wooden dining tables on left/right sides
    const propSpots = [
      [-1.15, 1.1],
      [-1.15, rows - 1.2],
      [cols + 1.15, 1.1],
      [cols + 1.15, rows - 1.2],
    ];
    for (const [px, pz] of propSpots) {
      const pot = new THREE.Mesh(
        new THREE.CylinderGeometry(0.32, 0.22, 0.42, 10),
        new THREE.MeshStandardMaterial({ color: 0xc9643b, roughness: 0.65 }),
      );
      pot.position.set(px!, -0.32, pz!);
      pot.castShadow = true;
      this.levelGroup.add(pot);

      const bush = new THREE.Mesh(
        new THREE.DodecahedronGeometry(0.44, 0),
        new THREE.MeshStandardMaterial({
          color: theme.isNight ? 0x2ec4b6 : 0x3ec70b,
          roughness: 0.6,
        }),
      );
      bush.position.set(px!, 0.12, pz!);
      bush.castShadow = true;
      this.levelGroup.add(bush);
    }

    // Mini outdoor warung dining tables on far sides
    const tableSpots = [
      [-1.35, cz],
      [cols + 1.35, cz],
    ];
    const tableWood = new THREE.MeshStandardMaterial({ color: 0xc47f45, roughness: 0.6 });
    const umbrellaMat = new THREE.MeshStandardMaterial({
      color: theme.lanternColors[0] ?? 0xff595e,
      roughness: 0.45,
    });
    for (const [tx, tz] of tableSpots) {
      const top = new THREE.Mesh(new THREE.CylinderGeometry(0.56, 0.56, 0.1, 14), tableWood);
      top.position.set(tx!, 0.18, tz!);
      top.castShadow = true;
      this.levelGroup.add(top);
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.12, 0.68, 8), tableWood);
      leg.position.set(tx!, -0.18, tz!);
      this.levelGroup.add(leg);
      const umbrella = new THREE.Mesh(new THREE.ConeGeometry(0.85, 0.36, 8), umbrellaMat);
      umbrella.position.set(tx!, 1.18, tz!);
      umbrella.castShadow = true;
      this.levelGroup.add(umbrella);
      const pole = new THREE.Mesh(
        new THREE.CylinderGeometry(0.035, 0.035, 1.0, 6),
        new THREE.MeshStandardMaterial({ color: 0xf8fafc }),
      );
      pole.position.set(tx!, 0.68, tz!);
      this.levelGroup.add(pole);
    }

    // 4. Moving counter floor rail tracks (Level 2 Gerobak Tengah)
    if (state.movingCounter) {
      const mc = state.movingCounter;
      const railMat = new THREE.MeshStandardMaterial({
        color: 0x52525b,
        metalness: 0.75,
        roughness: 0.35,
      });
      for (const tile of mc.tiles) {
        const span = mc.maxOffset - mc.minOffset + 1;
        const railGeo =
          mc.axis === 'x'
            ? new THREE.BoxGeometry(span, 0.04, 0.12)
            : new THREE.BoxGeometry(0.12, 0.04, span);
        const rail = new THREE.Mesh(railGeo, railMat);
        const midOffset = (mc.minOffset + mc.maxOffset) * 0.5;
        rail.position.set(
          tile.baseCol + 0.5 + (mc.axis === 'x' ? midOffset : 0),
          0.025,
          tile.baseRow + 0.5 + (mc.axis === 'y' ? midOffset : 0),
        );
        this.levelGroup.add(rail);
      }
    }

    // 5. Build all static stations as detailed 3D counters
    for (const [key, st] of state.stations.entries()) {
      const rig = this.createStationRig(key, st, theme);
      this.levelGroup.add(rig.root);
      this.stationRigs.set(key, rig);
    }

    // 6. Build moving counter wheeled gerobak rigs
    if (state.movingCounter) {
      for (let i = 0; i < state.movingCounter.tiles.length; i += 1) {
        const fakeSt: StationEntity = {
          col: 0,
          row: 0,
          type: 'meja_kosong',
          item: null,
          workProgress: 0,
          cleanPlateCount: 0,
          dirtyPlateCount: 0,
        };
        const rig = this.createStationRig(`moving:${i}`, fakeSt, theme, true);
        this.levelGroup.add(rig.root);
        this.movingRigs.push(rig);
      }
    }

    // 7. Build glowing golden target frame indicator
    const hlGroup = new THREE.Group();
    const hlMat = new THREE.MeshBasicMaterial({
      color: 0xfcd03d,
      transparent: true,
      opacity: 0.9,
    });
    const edgeThick = 0.065;
    const s = 1.04;
    const barX = new THREE.BoxGeometry(s, 0.05, edgeThick);
    const barZ = new THREE.BoxGeometry(edgeThick, 0.05, s);
    const b1 = new THREE.Mesh(barX, hlMat);
    b1.position.set(0, 0.88, -s * 0.5);
    const b2 = new THREE.Mesh(barX, hlMat);
    b2.position.set(0, 0.88, s * 0.5);
    const b3 = new THREE.Mesh(barZ, hlMat);
    b3.position.set(-s * 0.5, 0.88, 0);
    const b4 = new THREE.Mesh(barZ, hlMat);
    b4.position.set(s * 0.5, 0.88, 0);
    hlGroup.add(b1, b2, b3, b4);
    hlGroup.visible = false;
    this.levelGroup.add(hlGroup);
    this.targetHighlightMesh = hlGroup;
  }

  private createStationRig(
    key: string,
    st: StationEntity,
    theme: LevelTheme3D,
    isGerobak = false,
  ): StationRig {
    const root = new THREE.Group();
    root.position.set(st.col + 0.5, 0, st.row + 0.5);

    const itemSlot = new THREE.Group();
    itemSlot.position.set(0, 0.86, 0);
    root.add(itemSlot);

    const rig: StationRig = { key, root, itemSlot, itemKey: 'none' };

    if (st.type === 'wall') {
      const wall = new THREE.Mesh(
        new THREE.BoxGeometry(0.98, 1.32, 0.98),
        new THREE.MeshStandardMaterial({ color: theme.wallColor, roughness: 0.72 }),
      );
      wall.position.y = 0.66;
      wall.castShadow = true;
      wall.receiveShadow = true;
      root.add(wall);
      const cap = new THREE.Mesh(
        new THREE.BoxGeometry(1.02, 0.14, 1.02),
        new THREE.MeshStandardMaterial({ color: theme.wallTrim, roughness: 0.6 }),
      );
      cap.position.y = 1.32;
      root.add(cap);
      return rig;
    }

    // Standard kitchen counter cabinet base
    const baseColor = isGerobak
      ? 0xb45309
      : st.type === 'kompor'
        ? 0x2d3436
        : st.type === 'panggangan'
          ? 0x3b2828
          : st.type === 'wastafel'
            ? 0x607d8b
            : st.type === 'loket_antar'
              ? 0xe63946
              : st.type === 'tempat_sampah'
                ? 0x374151
                : st.type === 'conveyor'
                  ? 0x334155
                  : theme.counterBody;

    const topColor = isGerobak
      ? 0xfcd34d
      : st.type === 'kompor'
        ? 0x1e272e
        : st.type === 'panggangan'
          ? 0x2b1d1d
          : st.type === 'wastafel'
            ? 0xb0bec5
            : st.type === 'loket_antar'
              ? 0xfcd03d
              : st.type === 'peti_bahan'
                ? 0xd49b54
                : theme.counterTop;

    const cabinet = new THREE.Mesh(
      new THREE.BoxGeometry(0.94, 0.74, 0.94),
      new THREE.MeshStandardMaterial({ color: baseColor, roughness: 0.68 }),
    );
    cabinet.position.y = 0.37;
    cabinet.castShadow = true;
    cabinet.receiveShadow = true;
    root.add(cabinet);

    const countertop = new THREE.Mesh(
      new THREE.BoxGeometry(0.98, 0.12, 0.98),
      new THREE.MeshStandardMaterial({ color: topColor, roughness: 0.42 }),
    );
    countertop.position.y = 0.78;
    countertop.castShadow = true;
    countertop.receiveShadow = true;
    root.add(countertop);

    // Gerobak wooden wheels!
    if (isGerobak) {
      const wheelMat = new THREE.MeshStandardMaterial({ color: 0x1f2937, roughness: 0.6 });
      for (const wx of [-0.36, 0.36]) {
        for (const wz of [-0.46, 0.46]) {
          const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.08, 12), wheelMat);
          wheel.rotation.x = Math.PI * 0.5;
          wheel.position.set(wx, 0.14, wz);
          root.add(wheel);
        }
      }
      return rig;
    }

    switch (st.type) {
      case 'peti_bahan': {
        // Slatted wooden crate rim + 3D ingredients peeking out
        const rimMat = new THREE.MeshStandardMaterial({ color: 0x8b5a2b, roughness: 0.7 });
        const rim = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.16, 0.86), rimMat);
        rim.position.y = 0.86;
        root.add(rim);
        if (st.ingredientId) {
          const preview = buildIngredientMesh3D(st.ingredientId, 'raw');
          preview.scale.setScalar(1.15);
          preview.position.set(0, 0.92, 0);
          root.add(preview);
        }
        break;
      }

      case 'talenan': {
        const board = new THREE.Mesh(
          new THREE.BoxGeometry(0.68, 0.06, 0.52),
          new THREE.MeshStandardMaterial({ color: 0xe6b87d, roughness: 0.55 }),
        );
        board.position.set(-0.04, 0.87, 0);
        board.receiveShadow = true;
        root.add(board);

        // Chef's knife!
        const knife = new THREE.Group();
        const blade = new THREE.Mesh(
          new THREE.BoxGeometry(0.03, 0.08, 0.28),
          new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.85, roughness: 0.18 }),
        );
        blade.position.set(0, 0, -0.06);
        const handle = new THREE.Mesh(
          new THREE.BoxGeometry(0.045, 0.055, 0.14),
          new THREE.MeshStandardMaterial({ color: 0x262626, roughness: 0.7 }),
        );
        handle.position.set(0, 0, 0.14);
        knife.add(blade, handle);
        knife.position.set(0.28, 0.93, 0);
        root.add(knife);
        rig.knifeMesh = knife;
        break;
      }

      case 'kompor': {
        // Metallic burner ring & orange-blue flame cone
        const burner = new THREE.Mesh(
          new THREE.TorusGeometry(0.24, 0.045, 8, 18),
          new THREE.MeshStandardMaterial({
            color: 0x4b5563,
            emissive: 0xff5500,
            emissiveIntensity: 0.35,
            metalness: 0.6,
          }),
        );
        burner.rotation.x = Math.PI * 0.5;
        burner.position.y = 0.855;
        root.add(burner);

        const flame = new THREE.Mesh(
          new THREE.ConeGeometry(0.22, 0.24, 10),
          new THREE.MeshBasicMaterial({ color: 0xff7b00, transparent: true, opacity: 0.88 }),
        );
        flame.position.y = 0.96;
        flame.visible = false;
        root.add(flame);
        rig.flameMesh = flame;

        // Front control knobs
        for (const kx of [-0.22, 0.22]) {
          const knob = new THREE.Mesh(
            new THREE.CylinderGeometry(0.06, 0.06, 0.06, 10),
            new THREE.MeshStandardMaterial({ color: 0xff6b4a }),
          );
          knob.rotation.x = Math.PI * 0.5;
          knob.position.set(kx, 0.56, 0.49);
          root.add(knob);
        }
        break;
      }

      case 'panggangan': {
        // Glowing charcoal bed + iron grate
        const coals = new THREE.Mesh(
          new THREE.BoxGeometry(0.76, 0.06, 0.68),
          new THREE.MeshStandardMaterial({
            color: 0x291515,
            emissive: 0xff3b00,
            emissiveIntensity: 0.95,
          }),
        );
        coals.position.y = 0.85;
        root.add(coals);

        const flame = new THREE.Mesh(
          new THREE.ConeGeometry(0.26, 0.26, 10),
          new THREE.MeshBasicMaterial({ color: 0xff5900, transparent: true, opacity: 0.8 }),
        );
        flame.position.y = 0.97;
        flame.visible = false;
        root.add(flame);
        rig.flameMesh = flame;
        break;
      }

      case 'wastafel': {
        const water = new THREE.Mesh(
          new THREE.BoxGeometry(0.72, 0.05, 0.62),
          new THREE.MeshStandardMaterial({
            color: 0x38bdf8,
            roughness: 0.15,
            metalness: 0.2,
          }),
        );
        water.position.y = 0.83;
        root.add(water);
        // Silver faucet
        const stem = new THREE.Mesh(
          new THREE.CylinderGeometry(0.04, 0.04, 0.34, 8),
          new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.85, roughness: 0.2 }),
        );
        stem.position.set(0, 1.0, -0.32);
        root.add(stem);
        const spout = new THREE.Mesh(
          new THREE.BoxGeometry(0.07, 0.06, 0.22),
          new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.85, roughness: 0.2 }),
        );
        spout.position.set(0, 1.15, -0.22);
        root.add(spout);

        const stack = new THREE.Group();
        stack.position.set(0, 0.86, 0.05);
        root.add(stack);
        rig.stackGroup = stack;
        rig.lastStackCount = -1;
        break;
      }

      case 'rak_piring':
      case 'meja_kotor': {
        const stack = new THREE.Group();
        stack.position.set(0, 0.85, 0);
        root.add(stack);
        rig.stackGroup = stack;
        rig.lastStackCount = -1;
        break;
      }

      case 'conveyor': {
        const beltTex = createConveyorTexture();
        const beltMat = new THREE.MeshStandardMaterial({ map: beltTex, roughness: 0.5 });
        const belt = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.08, 0.88), beltMat);
        belt.position.y = 0.85;
        if (st.conveyorDir === 'left') belt.rotation.y = Math.PI;
        else if (st.conveyorDir === 'down') belt.rotation.y = -Math.PI * 0.5;
        else if (st.conveyorDir === 'up') belt.rotation.y = Math.PI * 0.5;
        root.add(belt);
        rig.beltMat = beltMat;
        rig.conveyorDir = st.conveyorDir ?? 'right';
        break;
      }

      case 'loket_antar': {
        // Striped serving awning + golden service bell!
        const awning = new THREE.Mesh(
          new THREE.BoxGeometry(0.98, 0.14, 0.96),
          new THREE.MeshStandardMaterial({ map: createAwningStripeTexture(), roughness: 0.45 }),
        );
        awning.position.set(0, 1.52, 0);
        awning.castShadow = true;
        root.add(awning);

        const postMat = new THREE.MeshStandardMaterial({ color: 0xfcd03d, metalness: 0.5, roughness: 0.3 });
        for (const pz of [-0.42, 0.42]) {
          const post = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.68, 8), postMat);
          post.position.set(0.4, 1.16, pz);
          root.add(post);
        }

        const bell = new THREE.Mesh(
          new THREE.SphereGeometry(0.14, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.55),
          new THREE.MeshStandardMaterial({ color: 0xffd700, metalness: 0.8, roughness: 0.2 }),
        );
        bell.position.set(-0.22, 0.85, 0);
        root.add(bell);
        break;
      }

      case 'tempat_sampah': {
        const hole = new THREE.Mesh(
          new THREE.BoxGeometry(0.66, 0.05, 0.66),
          new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.9 }),
        );
        hole.position.y = 0.835;
        root.add(hole);
        const rim = new THREE.Mesh(
          new THREE.TorusGeometry(0.32, 0.04, 6, 4),
          new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.4 }),
        );
        rim.rotation.x = Math.PI * 0.5;
        rim.rotation.z = Math.PI * 0.25;
        rim.position.y = 0.87;
        root.add(rim);
        break;
      }

      default:
        break;
    }

    return rig;
  }

  private ensureChefRig(chef: ChefEntity): ChefRig {
    const existing = this.chefRigs.get(chef.playerId);
    if (existing) return existing;

    const root = new THREE.Group();
    const bodyGroup = new THREE.Group();
    root.add(bodyGroup);

    const playerColor = new THREE.Color(chef.color);
    const bodyMat = new THREE.MeshStandardMaterial({
      color: playerColor,
      roughness: 0.4,
      metalness: 0.06,
    });

    // Chubby rounded chef body (Overcooked capsule silhouette)
    const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.28, 0.34, 8, 16), bodyMat);
    torso.position.y = 0.54;
    torso.castShadow = true;
    bodyGroup.add(torso);

    // Crisp white chef apron in front (+Z is local forward!)
    const apron = new THREE.Mesh(
      new THREE.CylinderGeometry(0.285, 0.295, 0.34, 14, 1, false, -0.75, 1.5),
      new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.5 }),
    );
    apron.position.y = 0.42;
    bodyGroup.add(apron);

    // Cute puffy white Chef Toque Hat!
    const hatGroup = new THREE.Group();
    hatGroup.position.set(0, 0.94, 0);
    const hatMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.45 });
    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.23, 0.14, 14), hatMat);
    band.castShadow = true;
    hatGroup.add(band);
    const puffs = [
      [0, 0.15, 0, 0.19],
      [-0.12, 0.11, 0.05, 0.13],
      [0.12, 0.11, 0.05, 0.13],
      [0, 0.12, -0.11, 0.14],
    ];
    for (const [px, py, pz, pr] of puffs) {
      const p = new THREE.Mesh(new THREE.SphereGeometry(pr!, 10, 8), hatMat);
      p.position.set(px!, py!, pz!);
      p.castShadow = true;
      hatGroup.add(p);
    }
    bodyGroup.add(hatGroup);

    // Dynamic 2D facial expression decal on front of chef head
    const faceCanvas = document.createElement('canvas');
    faceCanvas.width = 128;
    faceCanvas.height = 128;
    drawChefFace(faceCanvas, 'normal');
    const faceTex = new THREE.CanvasTexture(faceCanvas);
    faceTex.colorSpace = THREE.SRGBColorSpace;
    const facePlane = new THREE.Mesh(
      new THREE.PlaneGeometry(0.34, 0.34),
      new THREE.MeshBasicMaterial({ map: faceTex, transparent: true }),
    );
    facePlane.position.set(0, 0.72, 0.285);
    bodyGroup.add(facePlane);

    // Feet & Hands
    const footMat = new THREE.MeshStandardMaterial({ color: 0x1f2937, roughness: 0.6 });
    const leftFoot = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 8), footMat);
    leftFoot.position.set(-0.14, 0.11, 0.02);
    const rightFoot = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 8), footMat);
    rightFoot.position.set(0.14, 0.11, 0.02);
    root.add(leftFoot, rightFoot);

    const handMat = new THREE.MeshStandardMaterial({ color: 0xffe4c4, roughness: 0.5 });
    const leftHand = new THREE.Mesh(new THREE.SphereGeometry(0.095, 10, 8), handMat);
    leftHand.position.set(-0.31, 0.54, 0.14);
    const rightHand = new THREE.Mesh(new THREE.SphereGeometry(0.095, 10, 8), handMat);
    rightHand.position.set(0.31, 0.54, 0.14);
    bodyGroup.add(leftHand, rightHand);

    // Held item slot in front of hands
    const heldSlot = new THREE.Group();
    heldSlot.position.set(0, 0.55, 0.44);
    bodyGroup.add(heldSlot);

    // Warm personal flashlight (shines automatically during Mati Lampu!)
    const flashlight = new THREE.PointLight(0xffe6a3, 0, 5.2);
    flashlight.position.set(0, 1.35, 0.2);
    root.add(flashlight);

    // Colored floor ring under chef
    const floorRing = new THREE.Mesh(
      new THREE.RingGeometry(0.3, 0.42, 24),
      new THREE.MeshBasicMaterial({
        color: playerColor,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.85,
      }),
    );
    floorRing.rotation.x = -Math.PI * 0.5;
    floorRing.position.y = 0.03;

    // 3D Throw Aim Preview Arc (6 dots + landing ring)
    const aimDots: THREE.Mesh[] = [];
    for (let i = 0; i < 6; i += 1) {
      const dot = new THREE.Mesh(
        new THREE.SphereGeometry(0.075, 8, 8),
        new THREE.MeshBasicMaterial({ color: 0xfcd03d, transparent: true, opacity: 0.88 }),
      );
      dot.visible = false;
      this.fxGroup?.add(dot);
      aimDots.push(dot);
    }
    const aimRing = new THREE.Mesh(
      new THREE.RingGeometry(0.24, 0.34, 20),
      new THREE.MeshBasicMaterial({
        color: 0xfcd03d,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.85,
      }),
    );
    aimRing.rotation.x = -Math.PI * 0.5;
    aimRing.visible = false;
    this.fxGroup?.add(aimRing);

    this.dynamicGroup?.add(root);
    this.dynamicGroup?.add(floorRing);

    const rig: ChefRig = {
      root,
      bodyGroup,
      hatGroup,
      leftFoot,
      rightFoot,
      leftHand,
      rightHand,
      heldSlot,
      heldKey: 'none',
      faceCanvas,
      faceTex,
      lastMood: 'normal',
      floorRing,
      flashlight,
      aimDots,
      aimRing,
      walkPhase: 0,
    };
    this.chefRigs.set(chef.playerId, rig);
    return rig;
  }

  private ensureCatRig(): CatRig {
    if (this.catRig) return this.catRig;
    const root = new THREE.Group();
    const fur = new THREE.MeshStandardMaterial({ color: 0xff9f1c, roughness: 0.55 });
    const white = new THREE.MeshStandardMaterial({ color: 0xfff8eb, roughness: 0.6 });

    const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.18, 0.32, 6, 10), fur);
    body.rotation.z = Math.PI * 0.5;
    body.position.set(0, 0.24, 0);
    body.castShadow = true;
    root.add(body);

    const head = new THREE.Mesh(new THREE.SphereGeometry(0.19, 10, 10), fur);
    head.position.set(0.26, 0.36, 0);
    head.castShadow = true;
    root.add(head);

    // Pointy ears
    for (const ez of [-0.1, 0.1]) {
      const ear = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.14, 5), fur);
      ear.position.set(0.26, 0.54, ez);
      root.add(ear);
    }

    // Muzzle & glowing mischievous eyes
    const muzzle = new THREE.Mesh(new THREE.SphereGeometry(0.08, 8, 8), white);
    muzzle.position.set(0.41, 0.32, 0);
    root.add(muzzle);
    const eyeMat = new THREE.MeshBasicMaterial({ color: 0x1a1a1a });
    for (const ez of [-0.075, 0.075]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.032, 6, 6), eyeMat);
      eye.position.set(0.42, 0.4, ez);
      root.add(eye);
    }

    // Wagging tail
    const tail = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.05, 0.38, 6), fur);
    tail.position.set(-0.34, 0.42, 0);
    tail.rotation.z = 0.55;
    root.add(tail);

    const heldSlot = new THREE.Group();
    heldSlot.position.set(0.5, 0.32, 0);
    root.add(heldSlot);

    this.dynamicGroup?.add(root);
    this.catRig = { root, tail, heldSlot, heldKey: 'none' };
    return this.catRig;
  }

  private syncItemSlot(slot: THREE.Group, prevKey: string, item: HeldItem | null): string {
    const nextKey = serializeHeldItemKey(item);
    if (nextKey === prevKey) return prevKey;
    while (slot.children.length > 0) {
      slot.remove(slot.children[0]!);
    }
    if (item) {
      slot.add(buildHeldItemMesh3D(item));
    }
    return nextKey;
  }

  private syncPlateStack(rig: StationRig, count: number, dirty: boolean): void {
    if (!rig.stackGroup || rig.lastStackCount === count) return;
    rig.lastStackCount = count;
    while (rig.stackGroup.children.length > 0) {
      rig.stackGroup.remove(rig.stackGroup.children[0]!);
    }
    const visibleCount = Math.min(count, 6);
    const mat = new THREE.MeshStandardMaterial({
      color: dirty ? 0xb89b74 : 0xffffff,
      roughness: 0.3,
    });
    for (let i = 0; i < visibleCount; i += 1) {
      const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.22, 0.05, 16), mat);
      disc.position.y = 0.03 + i * 0.062;
      disc.castShadow = true;
      rig.stackGroup.add(disc);
    }
  }

  stepVisuals(state: DapurState, dt: number, reduceMotion: boolean): void {
    if (dt > 0.001) {
      const instantFps = Math.min(120, 1 / dt);
      this.fpsSmoothed = this.fpsSmoothed * 0.92 + instantFps * 0.08;
    }

    if (this.bannerTimer > 0) {
      this.bannerTimer = Math.max(0, this.bannerTimer - dt);
      if (this.bannerTimer <= 0 && this.hudBannerEl) {
        this.hudBannerEl.classList.add('hidden');
      }
    }

    if (this.shakeTimer > 0) {
      this.shakeTimer = Math.max(0, this.shakeTimer - dt);
      if (this.shakeTimer <= 0) this.shakeStrength = 0;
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
      p.mesh.position.y += p.vy * dt;
      p.mesh.position.z += p.vz * dt;
      const t = p.age / p.life;
      const scale = p.startScale + (p.endScale - p.startScale) * t;
      p.mesh.scale.setScalar(Math.max(0.005, scale));
      (p.mesh.material as THREE.MeshBasicMaterial).opacity = Math.max(0, 1 - t);
    }

    // Ambient cooking steam, burn smoke, and dishwash bubbles!
    this.steamSpawnTimer -= dt;
    if (!reduceMotion && this.steamSpawnTimer <= 0 && state.phase === 'playing') {
      this.steamSpawnTimer = 0.14;
      for (const st of state.stations.values()) {
        if (st.item?.kind === 'cookware') {
          const cw = st.item;
          if (cw.state === 'cooking' || cw.state === 'ready') {
            this.addParticle3D(
              st.col + 0.5 + (Math.random() - 0.5) * 0.25,
              1.18,
              st.row + 0.5 + (Math.random() - 0.5) * 0.25,
              (Math.random() - 0.5) * 0.2,
              1.15,
              (Math.random() - 0.5) * 0.2,
              new THREE.Color(cw.state === 'ready' ? '#FFF5CC' : '#FFFFFF'),
              0.08,
              0.22,
              0.75,
              -0.3,
            );
          } else if (cw.state === 'warning' || cw.state === 'burnt') {
            this.addParticle3D(
              st.col + 0.5 + (Math.random() - 0.5) * 0.28,
              1.15,
              st.row + 0.5 + (Math.random() - 0.5) * 0.28,
              (Math.random() - 0.5) * 0.35,
              1.65,
              (Math.random() - 0.5) * 0.35,
              new THREE.Color(cw.state === 'burnt' ? '#262220' : '#FF595E'),
              0.11,
              0.28,
              0.85,
              -0.5,
            );
          }
        }
        if (st.type === 'wastafel' && st.workProgress > 0) {
          this.addParticle3D(
            st.col + 0.5 + (Math.random() - 0.5) * 0.3,
            0.95,
            st.row + 0.5 + (Math.random() - 0.5) * 0.3,
            (Math.random() - 0.5) * 0.3,
            1.1,
            (Math.random() - 0.5) * 0.3,
            new THREE.Color('#7DD3FC'),
            0.06,
            0.13,
            0.55,
            -0.2,
          );
        }
      }
      // Dash dust trail
      for (const chef of state.chefs) {
        if (chef.dashTimerSec > 0) {
          this.addParticle3D(
            chef.x + (Math.random() - 0.5) * 0.2,
            0.2,
            chef.y + (Math.random() - 0.5) * 0.2,
            -chef.dashDirX * 0.8,
            0.7,
            -chef.dashDirY * 0.8,
            new THREE.Color('#FFF3D6'),
            0.14,
            0.03,
            0.32,
            1.5,
          );
        }
      }
    }

    this.hudSyncTimer -= dt;
    if (this.hudSyncTimer <= 0) {
      this.hudSyncTimer = 0.1;
      this.syncHudDom(state);
    }
  }

  private syncHudDom(state: DapurState): void {
    const stars = computeStars(state.teamScore, state.level.starThresholds);

    if (this.hudLevelPillEl) {
      const chaosTag = state.chaosMode ? ' · 🌪️ KACAU' : '';
      this.hudLevelPillEl.textContent = `${state.level.badge} ${state.level.name}${chaosTag} · 3D · [D] Debug`;
    }

    const legendKey = `${state.level.id}:${state.chaosMode ? 1 : 0}`;
    if (this.hudLegendEl && this.lastLegendKey !== legendKey) {
      this.lastLegendKey = legendKey;
      const parts = [
        '<span>🖐️ <strong>A</strong> Ambil/Saji</span>',
        '<span>🔪 <strong>Tahan B</strong> Potong/Cuci</span>',
        '<span>🎯 <strong>Tap B</strong> Lempar 3D / 💨 Dash</span>',
      ];
      if (state.level.hazards?.movingCounter?.enabled) parts.push('<span>🛒 Gerobak Geser</span>');
      if (state.level.hazards?.conveyorBelt?.enabled) parts.push('<span>⏩ Ban Berjalan</span>');
      if (state.level.hazards?.kucingLewat?.enabled) parts.push('<span>🐈 Dash buat Usir Kucing!</span>');
      if (state.level.hazards?.matiLampu?.enabled) parts.push('<span>🌑 Mati Lampu</span>');
      this.hudLegendEl.innerHTML = parts.join('');
    }

    if (this.hudTimerEl) {
      const low = state.timeRemainingSec <= 25;
      this.hudTimerEl.textContent = `⏱ ${formatClock(state.timeRemainingSec)}`;
      this.hudTimerEl.style.backgroundColor = low ? '#FF4D36' : '#FFFFFF';
      this.hudTimerEl.style.color = low ? '#FFFFFF' : '#1A1A1A';
    }

    if (this.hudScoreEl) {
      const starHtml = [1, 2, 3]
        .map(
          (n) =>
            `<span class="text-xl leading-none ${n <= stars ? 'text-[#FF6B4A]' : 'text-[#1A1A1A]/25'}">★</span>`,
        )
        .join('');
      const comboBadge =
        state.combo >= 2
          ? `<span class="bg-[#48BB78] text-white border-[2px] border-[#1A1A1A] rounded-full px-2 py-0.5 text-[11px] font-black">🔥 ×${state.combo}</span>`
          : '';
      this.hudScoreEl.innerHTML = `
        <div class="flex items-center gap-0.5">${starHtml}</div>
        <div class="font-display text-2xl text-[#1A1A1A] leading-none">${state.teamScore}</div>
        ${comboBadge}
      `;
    }

    if (this.hudOrdersEl) {
      this.hudOrdersEl.innerHTML = state.orders
        .map((ord) => {
          const rec = state.recipes.find((r) => r.id === ord.recipeId);
          if (!rec) return '';
          const pct = Math.max(0, Math.min(100, (ord.timeRemainingSec / ord.durationSec) * 100));
          const barColor = pct > 50 ? '#48BB78' : pct > 25 ? '#FCD03D' : '#FF4D36';
          const ingPills = rec.ingredients
            .map((req) => {
              const meta = INGREDIENT_CATALOG[req.id];
              return `<span class="inline-flex items-center gap-0.5 bg-[#FFF9EC] border-[1.5px] border-[#1A1A1A] rounded-md px-1.5 py-0.5 text-[11px] font-black">${meta.icon}${req.prep === 'chopped' ? '🔪' : ''}</span>`;
            })
            .join('');
          return `
            <div class="bg-white border-[3px] border-[#1A1A1A] rounded-2xl shadow-[4px_4px_0px_#1A1A1A] px-2.5 py-1.5 min-w-[144px] flex flex-col gap-1">
              <div class="flex items-center justify-between gap-1.5">
                <span class="font-display text-sm text-[#1A1A1A] leading-none">${rec.icon} ${escapeHtml(rec.name)}</span>
                <span class="text-xs" title="Alat masak">${cookwareTagIcon(rec.cookware)}</span>
              </div>
              <div class="flex items-center gap-1 flex-wrap">${ingPills}</div>
              <div class="w-full h-2 bg-[#E5DEC9] rounded-full overflow-hidden border border-[#1A1A1A]">
                <div style="width:${pct.toFixed(1)}%;background:${barColor}" class="h-full transition-all duration-100"></div>
              </div>
            </div>
          `;
        })
        .join('');
    }

    if (this.debugEnabled && this.hudDebugEl) {
      this.hudDebugEl.textContent = [
        `3D FPS: ${this.fpsSmoothed.toFixed(0)} | Tick: ${state.tick}`,
        `Level: ${state.level.id} | Chaos: ${state.chaosMode}`,
        `Thrown: ${state.thrownItems.length} | Floor: ${state.floorItems.length}`,
        `Throws: ${state.throwsCompleted} (Dunk: ${state.dunkThrows}) | Cats: ${state.catsChased}`,
        `Blackout: ${state.blackoutRemainingSec.toFixed(1)}s | Cat: ${state.cat ? state.cat.phase : 'none'}`,
      ].join('\n');
    }
  }

  private syncThreeWorld(state: DapurState, reduceMotion: boolean): void {
    if (!this.scene || !this.camera || !this.renderer3d) return;

    if (this.builtLevelId !== state.level.id) {
      this.buildLevelScene(state);
    }

    const cols = state.level.cols;
    const rows = state.level.rows;
    const cx = cols * 0.5;
    const cz = rows * 0.5;
    const now = state.elapsedSec;

    // 1. Dynamic 3/4 isometric-style camera framing all 13x9 tiles cleanly on any aspect ratio
    const aspect = Math.max(0.9, this.width / Math.max(1, this.height));
    const zoomScale = aspect < 1.55 ? 1.55 / aspect : 1.0;
    let shakeX = 0;
    let shakeY = 0;
    if (!reduceMotion && this.shakeTimer > 0) {
      shakeX = (Math.random() - 0.5) * this.shakeStrength;
      shakeY = (Math.random() - 0.5) * this.shakeStrength;
    }
    this.camera.position.set(
      cx + shakeX,
      14.2 * zoomScale + shakeY,
      cz + 10.6 * zoomScale,
    );
    this.camera.lookAt(cx, 0.25, cz + 0.35);

    // 2. Mati Lampu dynamic 3D lighting!
    const isBlackout = state.blackoutRemainingSec > 0;
    if (this.hemiLight && this.sunLight) {
      const targetHemi = isBlackout ? 0.16 : 1.15;
      const targetSun = isBlackout ? 0.08 : this.currentTheme.sunIntensity;
      this.hemiLight.intensity += (targetHemi - this.hemiLight.intensity) * 0.18;
      this.sunLight.intensity += (targetSun - this.sunLight.intensity) * 0.18;
    }
    for (const pt of this.lanternLights) {
      pt.intensity = isBlackout ? 0.1 : 1.4;
    }

    // 3. Sync static stations (items, flames, knife chop, plate stacks, conveyor scroll)
    for (const [key, st] of state.stations.entries()) {
      const rig = this.stationRigs.get(key);
      if (!rig) continue;

      rig.itemKey = this.syncItemSlot(rig.itemSlot, rig.itemKey, st.item);

      if (st.type === 'rak_piring') {
        this.syncPlateStack(rig, st.cleanPlateCount, false);
      } else if (st.type === 'meja_kotor' || st.type === 'wastafel') {
        this.syncPlateStack(rig, st.dirtyPlateCount, true);
      }

      if (rig.knifeMesh) {
        if (st.workProgress > 0 && !reduceMotion) {
          rig.knifeMesh.position.y = 0.96 + Math.abs(Math.sin(now * 22)) * 0.22;
          rig.knifeMesh.rotation.x = Math.sin(now * 22) * 0.38;
        } else {
          rig.knifeMesh.position.y = 0.91;
          rig.knifeMesh.rotation.x = 0;
        }
      }

      if (rig.flameMesh) {
        const activeFire =
          !isBlackout &&
          st.item?.kind === 'cookware' &&
          (st.item.state === 'cooking' || st.item.state === 'ready' || st.item.state === 'warning');
        rig.flameMesh.visible = activeFire;
        if (activeFire) {
          const pulse = 0.85 + Math.sin(now * 19 + st.col) * 0.2;
          rig.flameMesh.scale.set(pulse, 0.8 + Math.cos(now * 23) * 0.25, pulse);
        }
      }

      if (rig.beltMat?.map) {
        rig.beltMat.map.offset.x = -state.conveyorAnimPhase;
      }
    }

    // 4. Sync moving gerobak counter tiles
    if (state.movingCounter) {
      for (let i = 0; i < state.movingCounter.tiles.length; i += 1) {
        const rig = this.movingRigs[i];
        const tile = state.movingCounter.tiles[i];
        if (!rig || !tile) continue;
        const pos = getMovingTileCoords(state.movingCounter, i);
        rig.root.position.set(pos.x + 0.5, 0, pos.y + 0.5);
        rig.itemKey = this.syncItemSlot(rig.itemSlot, rig.itemKey, tile.item);
      }
    }

    // 5. Sync Chefs (positions, walk/chop/dash animation, facial expressions, held items, aim arc)
    let highlightPos: { x: number; z: number } | null = null;
    for (const chef of state.chefs) {
      const rig = this.ensureChefRig(chef);
      rig.root.position.set(chef.x, 0, chef.y);
      rig.floorRing.position.set(chef.x, 0.03, chef.y);

      // Facing rotation (+Z is local front of chef!)
      const yaw = Math.atan2(chef.facingX, chef.facingY);
      rig.root.rotation.y = yaw;

      const speed = Math.hypot(chef.vx, chef.vy);
      if (speed > 0.2 && !reduceMotion) {
        rig.walkPhase += speed * 0.065;
        rig.bodyGroup.position.y = Math.abs(Math.sin(rig.walkPhase)) * 0.09;
        rig.bodyGroup.rotation.z = Math.sin(rig.walkPhase) * 0.08;
        rig.leftFoot.position.z = Math.sin(rig.walkPhase) * 0.14;
        rig.rightFoot.position.z = -Math.sin(rig.walkPhase) * 0.14;
      } else {
        rig.bodyGroup.position.y = 0;
        rig.bodyGroup.rotation.z = 0;
        rig.leftFoot.position.z = 0.02;
        rig.rightFoot.position.z = 0.02;
      }

      // Lean forward on dash or working!
      rig.bodyGroup.rotation.x =
        chef.dashTimerSec > 0 ? 0.28 : chef.mood === 'working' ? 0.14 + Math.sin(now * 24) * 0.08 : 0;

      // Raise hands when carrying
      const carrying = chef.heldItem !== null;
      rig.leftHand.position.set(carrying ? -0.22 : -0.31, carrying ? 0.62 : 0.52, carrying ? 0.34 : 0.12);
      rig.rightHand.position.set(carrying ? 0.22 : 0.31, carrying ? 0.62 : 0.52, carrying ? 0.34 : 0.12);

      // Sync facial decal when mood changes
      if (rig.lastMood !== chef.mood) {
        rig.lastMood = chef.mood;
        drawChefFace(rig.faceCanvas, chef.mood);
        rig.faceTex.needsUpdate = true;
      }

      // Sync held 3D item
      rig.heldKey = this.syncItemSlot(rig.heldSlot, rig.heldKey, chef.heldItem);

      // Personal chef flashlight during Mati Lampu
      rig.flashlight.intensity = isBlackout ? 3.8 : 0;

      // Aim Preview Arc when holding a throwable ingredient!
      const secMode = getChefSecondaryActionMode(state, chef);
      const showAim = state.phase === 'playing' && secMode === 'throw' && chef.heldItem?.kind === 'ingredient';
      if (showAim) {
        const tgt = computeThrowTarget(state, chef);
        const arcColor =
          tgt.assistType === 'cookware'
            ? 0x48bb78
            : tgt.assistType === 'teammate'
              ? 0x4cc9f0
              : 0xfcd03d;
        for (let d = 0; d < rig.aimDots.length; d += 1) {
          const dot = rig.aimDots[d]!;
          const t = (d + 1) / (rig.aimDots.length + 1);
          dot.visible = true;
          dot.position.set(
            chef.x + (tgt.x - chef.x) * t,
            0.55 + 4 * state.config.throwPeakHeight * t * (1 - t),
            chef.y + (tgt.y - chef.y) * t,
          );
          (dot.material as THREE.MeshBasicMaterial).color.setHex(arcColor);
        }
        rig.aimRing.visible = true;
        rig.aimRing.position.set(tgt.x, 0.92, tgt.y);
        (rig.aimRing.material as THREE.MeshBasicMaterial).color.setHex(arcColor);
      } else {
        for (const dot of rig.aimDots) dot.visible = false;
        rig.aimRing.visible = false;
      }

      // Capture first active station highlight
      if (!highlightPos && chef.targetCol !== null && chef.targetRow !== null) {
        highlightPos = { x: chef.targetCol + 0.5, z: chef.targetRow + 0.5 };
      } else if (!highlightPos && chef.targetMovingIndex !== null && state.movingCounter) {
        const mPos = getMovingTileCoords(state.movingCounter, chef.targetMovingIndex);
        highlightPos = { x: mPos.x + 0.5, z: mPos.y + 0.5 };
      }
    }

    if (this.targetHighlightMesh) {
      this.targetHighlightMesh.visible = Boolean(highlightPos);
      if (highlightPos) {
        this.targetHighlightMesh.position.set(highlightPos.x, 0, highlightPos.z);
      }
    }

    // 6. Sync Flying Thrown Ingredients 3D!
    const activeThrownIds = new Set<number>();
    for (const proj of state.thrownItems) {
      activeThrownIds.add(proj.id);
      let mesh = this.thrownMeshes.get(proj.id);
      if (!mesh) {
        mesh = buildIngredientMesh3D(proj.item.id, proj.item.prep);
        mesh.scale.setScalar(1.25);
        this.dynamicGroup?.add(mesh);
        this.thrownMeshes.set(proj.id, mesh);
      }
      mesh.position.set(proj.x, 0.55 + proj.z, proj.y);
      mesh.rotation.y = proj.spinAngle;
      mesh.rotation.x = proj.spinAngle * 0.6;
    }
    for (const [id, mesh] of this.thrownMeshes.entries()) {
      if (!activeThrownIds.has(id)) {
        this.dynamicGroup?.remove(mesh);
        this.thrownMeshes.delete(id);
      }
    }

    // 7. Sync Floor Dropped Items 3D
    const activeFloorIds = new Set<number>();
    for (const fi of state.floorItems) {
      activeFloorIds.add(fi.id);
      let mesh = this.floorMeshes.get(fi.id);
      if (!mesh) {
        mesh = buildHeldItemMesh3D(fi.item);
        mesh.scale.setScalar(1.1);
        this.dynamicGroup?.add(mesh);
        this.floorMeshes.set(fi.id, mesh);
      }
      mesh.position.set(fi.x, 0.08 + Math.abs(Math.sin(now * 4 + fi.id)) * 0.06, fi.y);
      mesh.rotation.y = now * 1.4;
    }
    for (const [id, mesh] of this.floorMeshes.entries()) {
      if (!activeFloorIds.has(id)) {
        this.dynamicGroup?.remove(mesh);
        this.floorMeshes.delete(id);
      }
    }

    // 8. Sync 3D Alley Cat Hazard (Kucing Lewat!)
    if (state.cat) {
      const cRig = this.ensureCatRig();
      cRig.root.visible = true;
      cRig.root.position.set(state.cat.x, Math.abs(Math.sin(now * 16)) * 0.08, state.cat.y);
      cRig.root.rotation.y = state.cat.facingX >= 0 ? 0 : Math.PI;
      cRig.tail.rotation.x = Math.sin(now * 14) * 0.45;
      cRig.heldKey = this.syncItemSlot(cRig.heldSlot, cRig.heldKey, state.cat.stolenItem);
    } else if (this.catRig) {
      this.catRig.root.visible = false;
    }

    this.renderer3d.render(this.scene, this.camera);
  }

  private projectToScreen(wx: number, wy: number, wz: number): { x: number; y: number } | null {
    if (!this.camera) return null;
    this.projVec.set(wx, wy, wz);
    this.projVec.project(this.camera);
    if (this.projVec.z > 1) return null;
    return {
      x: (this.projVec.x * 0.5 + 0.5) * this.width,
      y: (-this.projVec.y * 0.5 + 0.5) * this.height,
    };
  }

  private renderOverlay2D(state: DapurState): void {
    const ctx = this.overlayCtx;
    if (!ctx) return;

    ctx.save();
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.clearRect(0, 0, this.width, this.height);

    // 1. Station Floating Badges: Ingredient Crate Icons, Cookware Progress / Burn Alerts, Work Progress
    for (const st of state.stations.values()) {
      const wx = st.col + 0.5;
      const wz = st.row + 0.5;

      // Ingredient crate floating icon pill
      if (st.type === 'peti_bahan' && st.ingredientId) {
        const pt = this.projectToScreen(wx, 1.45, wz);
        if (pt) {
          const meta = INGREDIENT_CATALOG[st.ingredientId];
          this.drawIconBadge(ctx, pt.x, pt.y, meta.icon, '#FFFDF7', '#1A1A1A', 15);
        }
      }

      // Plate rack / dirty stack counts
      if (st.type === 'rak_piring' && st.cleanPlateCount > 0) {
        const pt = this.projectToScreen(wx, 1.4, wz);
        if (pt) this.drawPillLabel(ctx, pt.x, pt.y, `🍽️ ×${st.cleanPlateCount}`, '#FFFFFF', '#1A1A1A');
      } else if ((st.type === 'meja_kotor' || st.type === 'wastafel') && st.dirtyPlateCount > 0) {
        const pt = this.projectToScreen(wx, 1.4, wz);
        if (pt) this.drawPillLabel(ctx, pt.x, pt.y, `🧽 ×${st.dirtyPlateCount}`, '#FED7AA', '#1A1A1A');
      }

      // Chop / Wash progress bar
      if (st.workProgress > 0) {
        const pt = this.projectToScreen(wx, 1.6, wz);
        if (pt) {
          this.drawProgressBar(
            ctx,
            pt.x,
            pt.y,
            56,
            10,
            st.workProgress,
            st.type === 'wastafel' ? '#38BDF8' : '#48BB78',
          );
        }
      }

      // Cookware status (ingredients, cooking progress, ready checkmark, warning/burnt alert)
      if (st.item?.kind === 'cookware') {
        const cw = st.item;
        const pt = this.projectToScreen(wx, 1.55, wz);
        if (pt) {
          if (cw.state === 'cooking') {
            const pct = cw.cookDurationSec > 0 ? cw.cookTimerSec / cw.cookDurationSec : 0;
            this.drawProgressBar(ctx, pt.x, pt.y, 58, 10, pct, '#F59E0B');
          } else if (cw.state === 'ready') {
            const rec = state.recipes.find((r) => r.id === cw.dishId);
            this.drawPillLabel(ctx, pt.x, pt.y, `✅ ${rec?.icon ?? '🍲'} SIAP!`, '#48BB78', '#FFFFFF');
          } else if (cw.state === 'warning') {
            const blink = Math.floor(state.elapsedSec * 8) % 2 === 0;
            this.drawPillLabel(
              ctx,
              pt.x,
              pt.y - 4,
              '⚠️ GOSONG!',
              blink ? '#FF3B30' : '#FCD03D',
              blink ? '#FFFFFF' : '#1A1A1A',
            );
          } else if (cw.state === 'burnt') {
            this.drawPillLabel(ctx, pt.x, pt.y - 4, '🔥 BUANG!', '#1A1A1A', '#FF6B4A');
          } else if (cw.state === 'cleaning') {
            const pct = 1 - cw.cleanTimerSec / Math.max(0.1, state.config.burntCleanSec);
            this.drawProgressBar(ctx, pt.x, pt.y, 54, 10, pct, '#38BDF8');
          } else if (cw.ingredients.length > 0) {
            const icons = cw.ingredients.map((i) => INGREDIENT_CATALOG[i.id].icon).join('');
            this.drawPillLabel(ctx, pt.x, pt.y, icons, '#FFF9EC', '#1A1A1A');
          }
        }
      } else if (st.item?.kind === 'ingredient') {
        const pt = this.projectToScreen(wx, 1.38, wz);
        if (pt) {
          const meta = INGREDIENT_CATALOG[st.item.id];
          this.drawIconBadge(
            ctx,
            pt.x,
            pt.y,
            `${meta.icon}${st.item.prep === 'chopped' ? '🔪' : ''}`,
            '#FFFFFF',
            '#1A1A1A',
            13,
          );
        }
      } else if (st.item?.kind === 'plate' && st.item.dishId) {
        const pt = this.projectToScreen(wx, 1.45, wz);
        const dishRec = state.recipes.find((r) => r.id === st.item?.kind && false) ?? state.recipes.find((r) => r.id === (st.item as { dishId?: string | null }).dishId);
        if (pt) {
          this.drawPillLabel(
            ctx,
            pt.x,
            pt.y,
            `${dishRec?.icon ?? '🍽️'} SAJI!`,
            '#FCD03D',
            '#1A1A1A',
          );
        }
      }
    }

    // 2. Loket Antar label
    const passStation = Array.from(state.stations.values()).find((s) => s.type === 'loket_antar');
    if (passStation) {
      const pt = this.projectToScreen(passStation.col + 0.5, 1.95, passStation.row + 0.9);
      if (pt) {
        this.drawPillLabel(ctx, pt.x, pt.y, '🛎️ ANTAR', '#FF595E', '#FFFFFF');
      }
    }

    // 3. Floor Dropped Item badges
    for (const fi of state.floorItems) {
      const pt = this.projectToScreen(fi.x, 0.72, fi.y);
      if (pt && fi.item.kind === 'ingredient') {
        const meta = INGREDIENT_CATALOG[fi.item.id];
        this.drawIconBadge(ctx, pt.x, pt.y, meta.icon, '#FFF3CD', '#1A1A1A', 13);
      }
    }

    // 4. Alley Cat warning pill
    if (state.cat) {
      const pt = this.projectToScreen(state.cat.x, 0.95, state.cat.y);
      if (pt) {
        this.drawPillLabel(
          ctx,
          pt.x,
          pt.y,
          state.cat.stolenItem ? '🐈 KABUR! DASH!' : '🐈 MEONG!',
          '#FF9F1C',
          '#1A1A1A',
        );
      }
    }

    // 5. Chef Name Pills + Speech Bubbles (placed clearly above the chef toque hat!)
    for (const chef of state.chefs) {
      const namePt = this.projectToScreen(chef.x, 1.66, chef.y);
      if (namePt) {
        this.drawPillLabel(ctx, namePt.x, namePt.y, chef.name, chef.color, '#1A1A1A');
      }
      if (chef.bubbleText) {
        const bPt = this.projectToScreen(chef.x, 2.15, chef.y);
        if (bPt) {
          this.drawPillLabel(ctx, bPt.x, bPt.y, chef.bubbleText, '#FFFFFF', '#1A1A1A');
        }
      }
    }

    // 6. Mati Lampu ambient warning banner
    if (state.blackoutRemainingSec > 0) {
      this.drawPillLabel(
        ctx,
        this.width * 0.5,
        28,
        `🌑 MATI LAMPU! Kompor dijeda ${state.blackoutRemainingSec.toFixed(1)}d`,
        '#1A1A1A',
        '#FCD03D',
      );
    }

    // 7. Big 3-2-1 Countdown Overlay
    if (state.phase === 'countdown') {
      const num = Math.max(1, Math.ceil(state.countdownRemainingSec));
      ctx.save();
      ctx.fillStyle = 'rgba(26, 26, 26, 0.42)';
      ctx.fillRect(0, 0, this.width, this.height);
      ctx.font = '900 112px "Fredoka", system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.lineWidth = 10;
      ctx.strokeStyle = '#1A1A1A';
      ctx.fillStyle = '#FCD03D';
      ctx.strokeText(String(num), this.width * 0.5, this.height * 0.5);
      ctx.fillText(String(num), this.width * 0.5, this.height * 0.5);
      ctx.restore();
    }

    ctx.restore();
  }

  private drawIconBadge(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    text: string,
    bg: string,
    border: string,
    fontSize: number,
  ): void {
    ctx.save();
    ctx.font = `800 ${fontSize}px system-ui, sans-serif`;
    const w = Math.max(26, ctx.measureText(text).width + 12);
    const h = 24;
    ctx.fillStyle = bg;
    ctx.strokeStyle = border;
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.roundRect(x - w * 0.5, y - h * 0.5, w, h, 9);
    ctx.fill();
    ctx.stroke();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#1A1A1A';
    ctx.fillText(text, x, y + 0.5);
    ctx.restore();
  }

  private drawPillLabel(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    text: string,
    bg: string,
    fg: string,
  ): void {
    ctx.save();
    ctx.font = '800 12px "Plus Jakarta Sans", system-ui, sans-serif';
    const w = ctx.measureText(text).width + 16;
    const h = 22;
    ctx.fillStyle = bg;
    ctx.strokeStyle = '#1A1A1A';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.roundRect(x - w * 0.5, y - h * 0.5, w, h, 11);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = fg;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, x, y + 0.5);
    ctx.restore();
  }

  private drawProgressBar(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    w: number,
    h: number,
    pct: number,
    color: string,
  ): void {
    const clamped = Math.max(0, Math.min(1, pct));
    ctx.save();
    ctx.fillStyle = '#1A1A1A';
    ctx.beginPath();
    ctx.roundRect(x - w * 0.5 - 2, y - h * 0.5 - 2, w + 4, h + 4, 6);
    ctx.fill();
    ctx.fillStyle = '#FFF9EC';
    ctx.beginPath();
    ctx.roundRect(x - w * 0.5, y - h * 0.5, w, h, 4);
    ctx.fill();
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.roundRect(x - w * 0.5, y - h * 0.5, w * clamped, h, 4);
    ctx.fill();
    ctx.restore();
  }

  render(state: DapurState, reduceMotion: boolean): void {
    this.syncThreeWorld(state, reduceMotion);
    this.renderOverlay2D(state);
  }
}
