import type { LampuStageId } from './config';

export interface CoverWallDef {
  id: string;
  x: number;
  z: number;
  width: number;
  height: number;
  depth: number;
  /** Optional blink cycle (e.g. holographic cover in Cyber Lab) */
  blinkPeriodSec?: number;
  blinkOffsetSec?: number;
  colorHex: string;
}

export interface RollingHazardDef {
  id: string;
  z: number;
  minX: number;
  maxX: number;
  speed: number;
  radius: number;
  phaseOffset: number;
  colorHex: string;
}

export interface ConveyorStripDef {
  id: string;
  x: number;
  z: number;
  width: number;
  depth: number;
  pushX: number;
  pushZ: number;
}

export interface CoinPickupDef {
  id: string;
  x: number;
  z: number;
  golden?: boolean;
}

export interface LampuStageDef {
  id: LampuStageId;
  name: string;
  emoji: string;
  badge: string;
  mechanicSummary: string;
  watcherKind: 'boneka' | 'ondel' | 'salju' | 'mecha';
  watcherName: string;
  startZ: number;
  finishZ: number;
  watcherZ: number;
  courseHalfW: number;
  checkpointZs: [number, number];
  frictionMult: number;
  windStrength: number;
  windPeriodSec: number;
  fakeoutChance: number;
  skyTopHex: string;
  fogHex: string;
  groundHex: string;
  laneAltHex: string;
  borderHex: string;
  accentHex: string;
  covers: ReadonlyArray<CoverWallDef>;
  rollers: ReadonlyArray<RollingHazardDef>;
  conveyors: ReadonlyArray<ConveyorStripDef>;
  coins: ReadonlyArray<CoinPickupDef>;
}

function makeCoins(seedOffset: number): CoinPickupDef[] {
  return [
    { id: `c1-${seedOffset}`, x: -4.2, z: 22 },
    { id: `c2-${seedOffset}`, x: 4.2, z: 20 },
    { id: `c3-${seedOffset}`, x: 0, z: 14, golden: true },
    { id: `c4-${seedOffset}`, x: -5.0, z: 4 },
    { id: `c5-${seedOffset}`, x: 5.0, z: 2 },
    { id: `c6-${seedOffset}`, x: 0, z: -4, golden: true },
    { id: `c7-${seedOffset}`, x: -3.8, z: -14 },
    { id: `c8-${seedOffset}`, x: 3.8, z: -18, golden: true },
  ];
}

export const LAMPU_STAGES: ReadonlyArray<LampuStageDef> = [
  {
    id: 'taman',
    name: 'Lapangan Boneka Raksasa',
    emoji: '🏫',
    badge: '🧱 Tembok Sembunyi & Tipuan',
    mechanicSummary:
      'Berlindung tepat di balik tembok kayu buat kebal scan laser merah, dan hati-hati Boneka Raksasa suka menipu nengok setengah!',
    watcherKind: 'boneka',
    watcherName: 'BONEKA PENJAGA',
    startZ: 30,
    finishZ: -26,
    watcherZ: -31.5,
    courseHalfW: 8.6,
    checkpointZs: [11, -8],
    frictionMult: 1.0,
    windStrength: 0,
    windPeriodSec: 0,
    fakeoutChance: 0.25,
    skyTopHex: '#38BDF8',
    fogHex: '#BAE6FD',
    groundHex: '#E7C893',
    laneAltHex: '#DDBB82',
    borderHex: '#16A34A',
    accentHex: '#E11D48',
    covers: [
      { id: 't-cov1', x: -4.4, z: 18, width: 3.0, height: 2.3, depth: 0.75, colorHex: '#B45309' },
      { id: 't-cov2', x: 4.2, z: 14, width: 3.0, height: 2.3, depth: 0.75, colorHex: '#B45309' },
      { id: 't-cov3', x: 0, z: 3, width: 3.4, height: 2.3, depth: 0.75, colorHex: '#92400E' },
      { id: 't-cov4', x: -4.8, z: -6, width: 2.8, height: 2.3, depth: 0.75, colorHex: '#B45309' },
      { id: 't-cov5', x: 4.6, z: -14, width: 3.0, height: 2.3, depth: 0.75, colorHex: '#92400E' },
      { id: 't-cov6', x: -1.6, z: -20, width: 2.6, height: 2.3, depth: 0.75, colorHex: '#B45309' },
    ],
    rollers: [],
    conveyors: [],
    coins: makeCoins(1),
  },
  {
    id: 'pasar',
    name: 'Pasar Malam Neon',
    emoji: '🏮',
    badge: '🎈 Bola Pasar Menggelinding',
    mechanicSummary:
      'Hindari bola raksasa yang melintas di lorong pasar malam! Kalau tersenggol saat lampu merah bisa ketahuan gerak!',
    watcherKind: 'ondel',
    watcherName: 'PENJAGA ONDEL NEON',
    startZ: 30,
    finishZ: -26,
    watcherZ: -31.5,
    courseHalfW: 8.6,
    checkpointZs: [11, -8],
    frictionMult: 0.96,
    windStrength: 0,
    windPeriodSec: 0,
    fakeoutChance: 0.28,
    skyTopHex: '#1E1B4B',
    fogHex: '#312E81',
    groundHex: '#334155',
    laneAltHex: '#3E4C63',
    borderHex: '#F97316',
    accentHex: '#F43F5E',
    covers: [
      { id: 'p-cov1', x: -5.2, z: 16, width: 2.8, height: 2.3, depth: 0.8, colorHex: '#EA580C' },
      { id: 'p-cov2', x: 5.2, z: 4, width: 2.8, height: 2.3, depth: 0.8, colorHex: '#DB2777' },
      { id: 'p-cov3', x: -4.6, z: -12, width: 2.8, height: 2.3, depth: 0.8, colorHex: '#7C3AED' },
      { id: 'p-cov4', x: 3.6, z: -20, width: 2.6, height: 2.3, depth: 0.8, colorHex: '#EA580C' },
    ],
    rollers: [
      { id: 'r1', z: 21, minX: -7.5, maxX: 7.5, speed: 5.4, radius: 0.95, phaseOffset: 0.2, colorHex: '#FACC15' },
      { id: 'r2', z: 8, minX: -7.5, maxX: 7.5, speed: 6.1, radius: 0.95, phaseOffset: 1.9, colorHex: '#EC4899' },
      { id: 'r3', z: -4, minX: -7.5, maxX: 7.5, speed: 6.5, radius: 1.0, phaseOffset: 3.4, colorHex: '#22D3EE' },
      { id: 'r4', z: -16, minX: -7.5, maxX: 7.5, speed: 6.8, radius: 1.0, phaseOffset: 0.9, colorHex: '#FB923C' },
    ],
    conveyors: [],
    coins: makeCoins(2),
  },
  {
    id: 'es',
    name: 'Danau Es Licin',
    emoji: '❄️',
    badge: '🧊 Es Super Licin & Angin Samping',
    mechanicSummary:
      'Lantai es bikin tubuh meluncur jauh saat berhenti! Tekan Tombol A (🧊 PATUNG!) tepat saat lampu merah buat rem mendadak!',
    watcherKind: 'salju',
    watcherName: 'MANUSIA SALJU RAKSASA',
    startZ: 30,
    finishZ: -26,
    watcherZ: -31.5,
    courseHalfW: 8.6,
    checkpointZs: [11, -8],
    frictionMult: 0.34,
    windStrength: 4.8,
    windPeriodSec: 6.2,
    fakeoutChance: 0.26,
    skyTopHex: '#0EA5E9',
    fogHex: '#E0F2FE',
    groundHex: '#BAE6FD',
    laneAltHex: '#A5E1FC',
    borderHex: '#F8FAFC',
    accentHex: '#0284C7',
    covers: [
      { id: 'e-cov1', x: -3.8, z: 17, width: 3.0, height: 2.3, depth: 0.8, colorHex: '#7DD3FC' },
      { id: 'e-cov2', x: 3.8, z: 7, width: 3.0, height: 2.3, depth: 0.8, colorHex: '#38BDF8' },
      { id: 'e-cov3', x: -4.2, z: -5, width: 3.0, height: 2.3, depth: 0.8, colorHex: '#7DD3FC' },
      { id: 'e-cov4', x: 3.5, z: -16, width: 2.8, height: 2.3, depth: 0.8, colorHex: '#38BDF8' },
    ],
    rollers: [
      { id: 'sb1', z: -1, minX: -7.5, maxX: 7.5, speed: 5.5, radius: 0.95, phaseOffset: 0.7, colorHex: '#FFFFFF' },
    ],
    conveyors: [],
    coins: makeCoins(3),
  },
  {
    id: 'pabrik',
    name: 'Lab Laser Cyber',
    emoji: '🤖',
    badge: '⚙️ Sabuk Konveyor & Holo-Cover',
    mechanicSummary:
      'Jangan berhenti di atas sabuk konveyor saat lampu merah nanti ketarik gerak! Tembok hologram bisa berkedip hilang!',
    watcherKind: 'mecha',
    watcherName: 'MECHA SCANNER X-9',
    startZ: 30,
    finishZ: -26,
    watcherZ: -31.5,
    courseHalfW: 8.6,
    checkpointZs: [11, -8],
    frictionMult: 0.95,
    windStrength: 0,
    windPeriodSec: 0,
    fakeoutChance: 0.32,
    skyTopHex: '#090D1F',
    fogHex: '#172554',
    groundHex: '#1E293B',
    laneAltHex: '#263449',
    borderHex: '#06B6D4',
    accentHex: '#22D3EE',
    covers: [
      { id: 'f-cov1', x: -4.5, z: 18, width: 3.0, height: 2.3, depth: 0.65, colorHex: '#06B6D4', blinkPeriodSec: 6.5, blinkOffsetSec: 0 },
      { id: 'f-cov2', x: 4.5, z: 6, width: 3.0, height: 2.3, depth: 0.65, colorHex: '#A855F7', blinkPeriodSec: 6.5, blinkOffsetSec: 2.4 },
      { id: 'f-cov3', x: -3.2, z: -10, width: 3.0, height: 2.3, depth: 0.65, colorHex: '#06B6D4', blinkPeriodSec: 6.0, blinkOffsetSec: 1.2 },
      { id: 'f-cov4', x: 3.4, z: -19, width: 2.8, height: 2.3, depth: 0.65, colorHex: '#A855F7', blinkPeriodSec: 6.0, blinkOffsetSec: 3.5 },
    ],
    rollers: [],
    conveyors: [
      { id: 'lc1', x: 0, z: 15, width: 14.8, depth: 3.4, pushX: 3.8, pushZ: 0 },
      { id: 'lc2', x: 0, z: 1, width: 14.8, depth: 3.4, pushX: -4.2, pushZ: 0 },
      { id: 'lc3', x: 0, z: -14, width: 14.8, depth: 3.4, pushX: 0, pushZ: 3.4 },
    ],
    coins: makeCoins(4),
  },
];

export function getLampuStage(stageId: LampuStageId): LampuStageDef {
  return LAMPU_STAGES.find((s) => s.id === stageId) ?? LAMPU_STAGES[0]!;
}
