export type GiringPresetId = 'santai' | 'normal' | 'rusuh';
export type GiringModeId = 'rebutan' | 'kerja-bareng' | 'si-kucing';
export type GiringFarmId = 'padang_pagi' | 'sawah_senja' | 'kebun_lumpur' | 'ranch_malam';
export type GateSide = 'left' | 'right' | 'top' | 'bottom';

export interface GiringFarmTheme {
  readonly id: GiringFarmId;
  readonly name: string;
  readonly badge: string;
  readonly description: string;
  readonly accentColor: string;
  readonly skyColor: number;
  readonly fogColor: number;
  readonly fogDensity: number;
  readonly grassPrimary: string;
  readonly grassSecondary: string;
  readonly grassStripe: string;
  readonly surroundColor: number;
  readonly soilColor: number;
  readonly pondWaterColor: number;
  readonly pondDeepColor: number;
  readonly pondRimColor: number;
  readonly fenceWoodColor: number;
  readonly ambientSky: number;
  readonly ambientGround: number;
  readonly ambientIntensity: number;
  readonly sunColor: number;
  readonly sunIntensity: number;
  readonly exposure: number;
  readonly isNight: boolean;
  readonly isRainy: boolean;
  readonly hasFireflies: boolean;
  readonly mudPuddleCount: number;
}

export const GIRING_FARMS: Record<GiringFarmId, GiringFarmTheme> = {
  padang_pagi: {
    id: 'padang_pagi',
    name: 'Padang Rumput Pagi',
    badge: '🌾 Padang Rumput Pagi',
    description:
      'Pagi cerah di peternakan kayu: kincir angin berputar, lumbung merah, jerami emas, dan bunga liar.',
    accentColor: '#74C648',
    skyColor: 0x87d8ff,
    fogColor: 0xbfeaff,
    fogDensity: 0.0042,
    grassPrimary: '#6EC243',
    grassSecondary: '#62B53A',
    grassStripe: '#79CC4E',
    surroundColor: 0x55a832,
    soilColor: 0x9c6b3b,
    pondWaterColor: 0x38bdf8,
    pondDeepColor: 0x0284c7,
    pondRimColor: 0x9c6b3b,
    fenceWoodColor: 0xb67a42,
    ambientSky: 0xdff6ff,
    ambientGround: 0x6ba844,
    ambientIntensity: 0.92,
    sunColor: 0xfff5d6,
    sunIntensity: 1.55,
    exposure: 1.08,
    isNight: false,
    isRainy: false,
    hasFireflies: false,
    mudPuddleCount: 2,
  },
  sawah_senja: {
    id: 'sawah_senja',
    name: 'Sawah Terasering Senja',
    badge: '🌅 Sawah Terasering Senja',
    description:
      'Cahaya sore keemasan di pematang sawah bertingkat dengan gubuk bambu dan orang-orangan sawah.',
    accentColor: '#F59E0B',
    skyColor: 0xff9a5a,
    fogColor: 0xffb978,
    fogDensity: 0.0052,
    grassPrimary: '#7FB038',
    grassSecondary: '#709F2E',
    grassStripe: '#95BF43',
    surroundColor: 0x628b29,
    soilColor: 0x8d5b34,
    pondWaterColor: 0xf5a962,
    pondDeepColor: 0xc26d3a,
    pondRimColor: 0x85532d,
    fenceWoodColor: 0x9e6333,
    ambientSky: 0xffcfa0,
    ambientGround: 0x7b5e2e,
    ambientIntensity: 0.88,
    sunColor: 0xffb866,
    sunIntensity: 1.65,
    exposure: 1.05,
    isNight: false,
    isRainy: false,
    hasFireflies: false,
    mudPuddleCount: 3,
  },
  kebun_lumpur: {
    id: 'kebun_lumpur',
    name: 'Peternakan Hujan & Lumpur',
    badge: '🌧️ Peternakan Hujan & Lumpur',
    description:
      'Gerimis segar dengan genangan lumpur mengkilap 3D, payung warna-warni, dan lampu gantung hangat.',
    accentColor: '#38BDF8',
    skyColor: 0x647d96,
    fogColor: 0x7993ab,
    fogDensity: 0.0062,
    grassPrimary: '#478C46',
    grassSecondary: '#3E7E3E',
    grassStripe: '#519650',
    surroundColor: 0x356936,
    soilColor: 0x5c3c24,
    pondWaterColor: 0x568299,
    pondDeepColor: 0x36596b,
    pondRimColor: 0x593a22,
    fenceWoodColor: 0x7a5131,
    ambientSky: 0xb5cde0,
    ambientGround: 0x4b5c42,
    ambientIntensity: 0.84,
    sunColor: 0xdceeff,
    sunIntensity: 1.15,
    exposure: 1.04,
    isNight: false,
    isRainy: true,
    hasFireflies: false,
    mudPuddleCount: 7,
  },
  ranch_malam: {
    id: 'ranch_malam',
    name: 'Ranch Lampion Malam',
    badge: '🌙 Ranch Lampion Malam',
    description:
      'Peternakan malam diterangi lampion hangat & kunang-kunang 3D — hati-hati mata merah Serigala!',
    accentColor: '#FBBF24',
    skyColor: 0x101833,
    fogColor: 0x172145,
    fogDensity: 0.0058,
    grassPrimary: '#2D5944',
    grassSecondary: '#254C39',
    grassStripe: '#33644C',
    surroundColor: 0x1b3a2e,
    soilColor: 0x453124,
    pondWaterColor: 0x1f4e79,
    pondDeepColor: 0x112a4a,
    pondRimColor: 0x4d3627,
    fenceWoodColor: 0x6e472c,
    ambientSky: 0x6d7ec4,
    ambientGround: 0x203038,
    ambientIntensity: 0.72,
    sunColor: 0xa9c3ff,
    sunIntensity: 0.95,
    exposure: 1.12,
    isNight: true,
    isRainy: false,
    hasFireflies: true,
    mudPuddleCount: 2,
  },
};

export const GIRING_FARM_LIST: readonly GiringFarmTheme[] = [
  GIRING_FARMS.padang_pagi,
  GIRING_FARMS.sawah_senja,
  GIRING_FARMS.kebun_lumpur,
  GIRING_FARMS.ranch_malam,
];

export interface PenLayoutSlot {
  x: number;
  y: number;
  w: number;
  h: number;
  gateSide: GateSide;
  gateWidth: number;
}

export interface GiringPresetValues {
  readonly label: string;
  readonly badge: string;
  readonly description: string;
  readonly duckMaxSpeed: number;
  readonly duckMaxTurnRateRad: number;
  readonly cohesionWeight: number;
  readonly separationWeight: number;
  readonly alignmentWeight: number;
  readonly playerFleeWeight: number;
  readonly playerFleeRadius: number;
  readonly kwekRadius: number;
  readonly kwekFleeMultiplier: number;
  readonly kwekDurationSec: number;
  readonly kwekCooldownSec: number;
  readonly catDashCooldownSec: number;
  readonly predatorFleeWeight: number;
  readonly predatorFleeRadius: number;
  readonly wanderWeight: number;
  readonly edgeAvoidWeight: number;
  readonly catSpawnIntervalSec: number;
  readonly catActiveDurationSec: number;
  readonly catSpeed: number;
  readonly wolfEnabled: boolean;
  readonly wolfSpawnIntervalSec: number;
  readonly wolfSpeed: number;
  readonly pickupSpawnIntervalSec: number;
}

export const GIRING_BEBEK_PRESETS: Record<GiringPresetId, GiringPresetValues> = {
  santai: {
    label: 'Santai',
    badge: '🌿 Santai',
    description: 'Bebek lebih kalem, Kucing Oyen jarang muncul — cocok buat pemanasan.',
    duckMaxSpeed: 155,
    duckMaxTurnRateRad: 5.0,
    cohesionWeight: 0.9,
    separationWeight: 1.8,
    alignmentWeight: 0.35,
    playerFleeWeight: 2.3,
    playerFleeRadius: 125,
    kwekRadius: 225,
    kwekFleeMultiplier: 2.2,
    kwekDurationSec: 0.6,
    kwekCooldownSec: 2.5,
    catDashCooldownSec: 2.5,
    predatorFleeWeight: 4.0,
    predatorFleeRadius: 190,
    wanderWeight: 0.45,
    edgeAvoidWeight: 2.6,
    catSpawnIntervalSec: 22,
    catActiveDurationSec: 7,
    catSpeed: 195,
    wolfEnabled: false,
    wolfSpawnIntervalSec: 28,
    wolfSpeed: 230,
    pickupSpawnIntervalSec: 11,
  },
  normal: {
    label: 'Normal',
    badge: '🦆 Normal',
    description: 'Kecepatan pas, Kucing Oyen muncul tiap 15 detik, pickup seru.',
    duckMaxSpeed: 185,
    duckMaxTurnRateRad: 6.0,
    cohesionWeight: 1.0,
    separationWeight: 2.0,
    alignmentWeight: 0.4,
    playerFleeWeight: 2.6,
    playerFleeRadius: 135,
    kwekRadius: 240,
    kwekFleeMultiplier: 2.4,
    kwekDurationSec: 0.6,
    kwekCooldownSec: 3.0,
    catDashCooldownSec: 2.8,
    predatorFleeWeight: 4.6,
    predatorFleeRadius: 210,
    wanderWeight: 0.55,
    edgeAvoidWeight: 3.0,
    catSpawnIntervalSec: 15,
    catActiveDurationSec: 8,
    catSpeed: 220,
    wolfEnabled: false,
    wolfSpawnIntervalSec: 24,
    wolfSpeed: 255,
    pickupSpawnIntervalSec: 10,
  },
  rusuh: {
    label: 'Mode Rusuh',
    badge: '🐺 Rusuh',
    description: 'Bebek super lincah + Serigala penculik bebek aktif dengan telegraph 2d!',
    duckMaxSpeed: 220,
    duckMaxTurnRateRad: 7.5,
    cohesionWeight: 0.85,
    separationWeight: 2.2,
    alignmentWeight: 0.35,
    playerFleeWeight: 2.9,
    playerFleeRadius: 145,
    kwekRadius: 260,
    kwekFleeMultiplier: 2.6,
    kwekDurationSec: 0.6,
    kwekCooldownSec: 2.6,
    catDashCooldownSec: 2.2,
    predatorFleeWeight: 5.2,
    predatorFleeRadius: 230,
    wanderWeight: 0.65,
    edgeAvoidWeight: 3.4,
    catSpawnIntervalSec: 12,
    catActiveDurationSec: 9,
    catSpeed: 245,
    wolfEnabled: true,
    wolfSpawnIntervalSec: 20,
    wolfSpeed: 275,
    pickupSpawnIntervalSec: 8.5,
  },
};

export const GIRING_BEBEK_CONFIG = {
  // Arena & fixed simulation
  worldWidth: 1200,
  worldHeight: 700,
  pondCenterX: 600,
  pondCenterY: 350,
  pondRadiusX: 165,
  pondRadiusY: 105,
  fixedDt: 1 / 60,
  maxAccumulatorDt: 0.1,
  spatialCellSize: 80,

  // Match structure
  roundDurationSec: 75,
  totalRounds: 3,
  countdownSec: 3,
  roundIntermissionSec: 3.2,

  // Ducks
  baseDucks: 12,
  ducksPerPlayer: 2,
  maxDucks: 30,
  duckRadius: 13,
  flockRadius: 95,
  separationRadius: 34,
  edgeMargin: 44,
  penBounceMargin: 16,
  pennedMaxSpeed: 42,
  goldenDuckPoints: 2,
  cheekyDuckSpeedBonus: 1.14,

  // Players
  playerRadius: 22,
  playerSpeed: 245,
  catPlayerSpeed: 305,
  catDashSpeed: 540,
  catDashDurationSec: 0.28,
  catScareRadius: 155,
  catGateZoneRadius: 140,
  inputSmoothing: 18,
  playerSoftPush: 160,

  // Predators
  predatorRadius: 24,
  predatorTelegraphSec: 2.0,
  catAvoidPlayerRadius: 92,
  catTiredDurationSec: 1.8,
  wolfGrabRadius: 28,
  wolfRescueWindowSec: 1.5,
  wolfRescueHitRadius: 56,

  // Pickups
  maxActivePickups: 2,
  pickupRadius: 24,
  biasPickupsToTrailing: true,
  jagungRadius: 220,
  jagungDurationSec: 3.0,
  jagungPullWeight: 3.8,
  peluitDuckCount: 8,
  peluitDurationSec: 2.5,
  peluitPullWeight: 3.6,
  pagarLength: 130,
  pagarDurationSec: 6.0,
  sepatuDurationSec: 5.0,
  sepatuSpeedMultiplier: 1.38,

  // Active preset defaults (normal)
  ...GIRING_BEBEK_PRESETS.normal,
} as const;

type WidenPrimitives<T> = {
  readonly [K in keyof T]: T[K] extends number
    ? number
    : T[K] extends boolean
      ? boolean
      : T[K] extends string
        ? string
        : T[K];
};

export type GiringBebekConfig = WidenPrimitives<typeof GIRING_BEBEK_CONFIG>;

export function buildGiringConfig(
  preset: GiringPresetId = 'normal',
  overrides: Partial<GiringBebekConfig> = {},
): GiringBebekConfig {
  return {
    ...GIRING_BEBEK_CONFIG,
    ...GIRING_BEBEK_PRESETS[preset],
    ...overrides,
  };
}

export function computeDuckCount(playerCount: number): number {
  const n = Math.max(2, Math.min(8, playerCount));
  return Math.min(
    GIRING_BEBEK_CONFIG.maxDucks,
    GIRING_BEBEK_CONFIG.baseDucks + GIRING_BEBEK_CONFIG.ducksPerPlayer * n,
  );
}

export function computeCoopGoal(playerCount: number): number {
  const total = computeDuckCount(playerCount);
  return Math.min(total, Math.max(10, 8 + playerCount * 2));
}

export const SHARED_COOP_PEN: PenLayoutSlot = {
  x: 968,
  y: 175,
  w: 214,
  h: 350,
  gateSide: 'left',
  gateWidth: 132,
};

/**
 * Symmetric pen layout config table indexed by pen count (2..8).
 */
export const PEN_LAYOUT_TABLE: Record<number, readonly PenLayoutSlot[]> = {
  1: [SHARED_COOP_PEN],
  2: [
    { x: 18, y: 235, w: 170, h: 230, gateSide: 'right', gateWidth: 96 },
    { x: 1012, y: 235, w: 170, h: 230, gateSide: 'left', gateWidth: 96 },
  ],
  3: [
    { x: 18, y: 235, w: 168, h: 230, gateSide: 'right', gateWidth: 94 },
    { x: 1014, y: 46, w: 168, h: 210, gateSide: 'left', gateWidth: 92 },
    { x: 1014, y: 444, w: 168, h: 210, gateSide: 'left', gateWidth: 92 },
  ],
  4: [
    { x: 18, y: 38, w: 174, h: 196, gateSide: 'right', gateWidth: 88 },
    { x: 1008, y: 38, w: 174, h: 196, gateSide: 'left', gateWidth: 88 },
    { x: 18, y: 466, w: 174, h: 196, gateSide: 'right', gateWidth: 88 },
    { x: 1008, y: 466, w: 174, h: 196, gateSide: 'left', gateWidth: 88 },
  ],
  5: [
    { x: 18, y: 44, w: 164, h: 186, gateSide: 'right', gateWidth: 84 },
    { x: 1018, y: 44, w: 164, h: 186, gateSide: 'left', gateWidth: 84 },
    { x: 18, y: 470, w: 164, h: 186, gateSide: 'right', gateWidth: 84 },
    { x: 1018, y: 470, w: 164, h: 186, gateSide: 'left', gateWidth: 84 },
    { x: 508, y: 16, w: 184, h: 132, gateSide: 'bottom', gateWidth: 86 },
  ],
  6: [
    { x: 18, y: 44, w: 162, h: 184, gateSide: 'right', gateWidth: 82 },
    { x: 1020, y: 44, w: 162, h: 184, gateSide: 'left', gateWidth: 82 },
    { x: 18, y: 472, w: 162, h: 184, gateSide: 'right', gateWidth: 82 },
    { x: 1020, y: 472, w: 162, h: 184, gateSide: 'left', gateWidth: 82 },
    { x: 508, y: 16, w: 184, h: 128, gateSide: 'bottom', gateWidth: 84 },
    { x: 508, y: 556, w: 184, h: 128, gateSide: 'top', gateWidth: 84 },
  ],
  7: [
    { x: 16, y: 28, w: 156, h: 162, gateSide: 'right', gateWidth: 78 },
    { x: 16, y: 269, w: 156, h: 162, gateSide: 'right', gateWidth: 78 },
    { x: 16, y: 510, w: 156, h: 162, gateSide: 'right', gateWidth: 78 },
    { x: 1028, y: 28, w: 156, h: 162, gateSide: 'left', gateWidth: 78 },
    { x: 1028, y: 269, w: 156, h: 162, gateSide: 'left', gateWidth: 78 },
    { x: 1028, y: 510, w: 156, h: 162, gateSide: 'left', gateWidth: 78 },
    { x: 510, y: 16, w: 180, h: 124, gateSide: 'bottom', gateWidth: 82 },
  ],
  8: [
    { x: 16, y: 28, w: 156, h: 162, gateSide: 'right', gateWidth: 78 },
    { x: 16, y: 269, w: 156, h: 162, gateSide: 'right', gateWidth: 78 },
    { x: 16, y: 510, w: 156, h: 162, gateSide: 'right', gateWidth: 78 },
    { x: 1028, y: 28, w: 156, h: 162, gateSide: 'left', gateWidth: 78 },
    { x: 1028, y: 269, w: 156, h: 162, gateSide: 'left', gateWidth: 78 },
    { x: 1028, y: 510, w: 156, h: 162, gateSide: 'left', gateWidth: 78 },
    { x: 510, y: 16, w: 180, h: 124, gateSide: 'bottom', gateWidth: 82 },
    { x: 510, y: 560, w: 180, h: 124, gateSide: 'top', gateWidth: 82 },
  ],
};

// Host lobby mode, preset, & 3D farm selection (no protocol or GameModule changes)
let selectedMode: GiringModeId = 'rebutan';
let selectedPreset: GiringPresetId = 'normal';
let selectedFarm: GiringFarmId = 'padang_pagi';

export function getSelectedGiringMode(): GiringModeId {
  return selectedMode;
}

export function setSelectedGiringMode(mode: GiringModeId): void {
  selectedMode = mode;
}

export function getSelectedGiringPreset(): GiringPresetId {
  return selectedPreset;
}

export function setSelectedGiringPreset(preset: GiringPresetId): void {
  selectedPreset = preset;
}

export function getSelectedGiringFarm(): GiringFarmId {
  return selectedFarm;
}

export function setSelectedGiringFarm(farm: GiringFarmId): void {
  selectedFarm = farm;
}
