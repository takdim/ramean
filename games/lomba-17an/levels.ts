import type { LombaStageId } from './config';

export type PlatformKind =
  | 'normal'
  | 'mud'
  | 'boost'
  | 'conveyor_fwd'
  | 'conveyor_back'
  | 'conveyor_left'
  | 'conveyor_right'
  | 'moving'
  | 'glass'
  | 'crumble'
  | 'trampoline'
  | 'finish';

export interface PlatformDef {
  id: string;
  kind: PlatformKind;
  /** Center X (lateral, -left / +right) */
  x: number;
  /** Top surface Y */
  y: number;
  /** Center Z (forward progress along course, 0 -> finishZ) */
  z: number;
  /** Width along X */
  w: number;
  /** Thickness below top surface */
  h: number;
  /** Depth along Z */
  d: number;
  /** Optional moving platform oscillation */
  moveAxis?: 'x' | 'y' | 'z';
  moveAmp?: number;
  moveSpeed?: number;
  movePhase?: number;
  /** For glass tiles: row index so seed picks at least 1 sturdy tile per row */
  glassRow?: number;
  /** For trampoline: upward boost speed */
  bounceVy?: number;
  bounceVz?: number;
}

export interface SpinnerDef {
  id: string;
  x: number;
  y: number;
  z: number;
  /** Half-length of each rotating arm */
  radius: number;
  /** Radians per second (signed for direction) */
  speed: number;
  phase?: number;
  /** Height of bar above platform top */
  barHeight?: number;
  /** 2 arms (straight bar) or 3/4 arms */
  arms?: number;
}

export interface PendulumDef {
  id: string;
  /** Pivot X, Y, Z */
  x: number;
  y: number;
  z: number;
  /** Arm length downward from pivot */
  length: number;
  /** Swing amplitude in radians */
  maxAngle: number;
  /** Angular frequency */
  speed: number;
  phase: number;
  /** Radius of foam pillow/hammer head */
  headRadius: number;
}

export interface GateRowDef {
  id: string;
  z: number;
  y: number;
  /** 3 door panels across X */
  doors: Array<{
    id: string;
    x: number;
    w: number;
    h: number;
  }>;
}

export interface WindZoneDef {
  id: string;
  x: number;
  y: number;
  z: number;
  w: number;
  h: number;
  d: number;
  /** Lateral force X */
  forceX: number;
  /** Forward/back force Z */
  forceZ: number;
}

export interface BoulderSpawnerDef {
  id: string;
  x: number;
  y: number;
  z: number;
  vx: number;
  vz: number;
  radius: number;
  intervalSec: number;
  initialDelaySec: number;
  despawnZ: number;
}

export interface CheckpointDef {
  id: string;
  z: number;
  y: number;
  w: number;
}

export interface PickupSpawnDef {
  id: string;
  kind: 'star' | 'jamu';
  x: number;
  y: number;
  z: number;
}

export interface StagePalette {
  skyTop: number;
  skyBottom: number;
  fogColor: number;
  groundWater: number;
  waterEmissive: number;
  platformMain: number;
  platformTrim: number;
  accentRed: number;
  accentWhite: number;
  ambientHex: number;
  sunHex: number;
  isNight: boolean;
}

export interface LombaStageDef {
  id: LombaStageId;
  name: string;
  emoji: string;
  difficulty: 'Mudah' | 'Sedang' | 'Menantang' | 'Final';
  tagline: string;
  mechanicSummary: string;
  courseLength: number;
  fallLimitY: number;
  hasCrownPodium: boolean;
  crownPos?: { x: number; y: number; z: number };
  palette: StagePalette;
  platforms: PlatformDef[];
  spinners: SpinnerDef[];
  pendulums: PendulumDef[];
  gateRows: GateRowDef[];
  windZones: WindZoneDef[];
  boulderSpawners: BoulderSpawnerDef[];
  checkpoints: CheckpointDef[];
  pickups: PickupSpawnDef[];
}

function buildKampungStage(): LombaStageDef {
  const platforms: PlatformDef[] = [
    // Start plaza
    { id: 'k-start', kind: 'normal', x: 0, y: 0, z: 2, w: 12, h: 1.4, d: 10 },
    // Section 1: Lumpur Becek & Karpet Merah sprint
    { id: 'k-lane-base', kind: 'normal', x: 0, y: 0, z: 14, w: 11, h: 1.2, d: 14 },
    { id: 'k-mud-l', kind: 'mud', x: -3.2, y: 0.04, z: 12.5, w: 3.6, h: 0.2, d: 5.5 },
    { id: 'k-mud-r', kind: 'mud', x: 3.2, y: 0.04, z: 15.8, w: 3.6, h: 0.2, d: 5.5 },
    { id: 'k-boost-c', kind: 'boost', x: 0, y: 0.05, z: 14.2, w: 2.3, h: 0.2, d: 7.5 },
    // Section 2: Balok Putar Merah-Putih (dual spinners)
    { id: 'k-spin-deck', kind: 'normal', x: 0, y: 0.2, z: 29.5, w: 11.5, h: 1.3, d: 15 },
    // Checkpoint 1 bridge
    { id: 'k-cp1', kind: 'normal', x: 0, y: 0.3, z: 40.5, w: 10.5, h: 1.2, d: 6 },
    // Section 3: Trampolin Ban melompati kali kampung
    { id: 'k-tramp-l', kind: 'trampoline', x: -3.1, y: 0.45, z: 44.8, w: 2.8, h: 0.5, d: 2.6, bounceVy: 15.6, bounceVz: 9.2 },
    { id: 'k-tramp-c', kind: 'trampoline', x: 0, y: 0.45, z: 44.8, w: 2.8, h: 0.5, d: 2.6, bounceVy: 15.6, bounceVz: 9.2 },
    { id: 'k-tramp-r', kind: 'trampoline', x: 3.1, y: 0.45, z: 44.8, w: 2.8, h: 0.5, d: 2.6, bounceVy: 15.6, bounceVz: 9.2 },
    // Mid-air safe stepping stone for players who jump instead of trampoline
    { id: 'k-step-mid', kind: 'normal', x: 0, y: 0.7, z: 50.2, w: 4.2, h: 0.9, d: 3.6 },
    // Section 4: Jembatan Bantal Ayun (pendulum pillows)
    { id: 'k-pend-deck', kind: 'normal', x: 0, y: 1.0, z: 63.5, w: 9.4, h: 1.3, d: 19 },
    // Checkpoint 2
    { id: 'k-cp2', kind: 'normal', x: 0, y: 1.2, z: 76.2, w: 10.5, h: 1.2, d: 5.5 },
    // Section 5: Sprint akhir dengan 2 jalur sempit + karpet merah tengah
    { id: 'k-end-l', kind: 'normal', x: -3.6, y: 1.2, z: 85.5, w: 3.0, h: 1.1, d: 13 },
    { id: 'k-end-c', kind: 'boost', x: 0, y: 1.3, z: 85.5, w: 2.4, h: 1.1, d: 12.5 },
    { id: 'k-end-r', kind: 'normal', x: 3.6, y: 1.2, z: 85.5, w: 3.0, h: 1.1, d: 13 },
    // Finish Podium
    { id: 'k-finish', kind: 'finish', x: 0, y: 1.3, z: 97.5, w: 12.5, h: 1.5, d: 10.5 },
  ];

  const spinners: SpinnerDef[] = [
    { id: 'k-sp1', x: -2.4, y: 0.2, z: 26.5, radius: 3.1, speed: 2.15, phase: 0, barHeight: 0.65, arms: 2 },
    { id: 'k-sp2', x: 2.4, y: 0.2, z: 32.5, radius: 3.1, speed: -2.35, phase: 1.2, barHeight: 0.65, arms: 2 },
    { id: 'k-sp3', x: 0, y: 1.3, z: 85.5, radius: 3.5, speed: 2.4, phase: 0.5, barHeight: 0.68, arms: 2 },
  ];

  const pendulums: PendulumDef[] = [
    { id: 'k-pd1', x: 0, y: 6.4, z: 58.2, length: 4.5, maxAngle: 0.92, speed: 2.2, phase: 0, headRadius: 0.95 },
    { id: 'k-pd2', x: 0, y: 6.4, z: 64.0, length: 4.5, maxAngle: 0.95, speed: 2.35, phase: Math.PI, headRadius: 0.95 },
    { id: 'k-pd3', x: 0, y: 6.4, z: 69.8, length: 4.5, maxAngle: 0.92, speed: 2.2, phase: 1.1, headRadius: 0.95 },
  ];

  const checkpoints: CheckpointDef[] = [
    { id: 'k-cp-1', z: 40.5, y: 0.3, w: 10.5 },
    { id: 'k-cp-2', z: 76.2, y: 1.2, w: 10.5 },
  ];

  const pickups: PickupSpawnDef[] = [
    { id: 'k-pk1', kind: 'star', x: 0, y: 1.1, z: 14.5 },
    { id: 'k-pk2', kind: 'jamu', x: -3.5, y: 1.0, z: 29.5 },
    { id: 'k-pk3', kind: 'star', x: 0, y: 3.8, z: 49.5 },
    { id: 'k-pk4', kind: 'star', x: -3.0, y: 2.1, z: 63.8 },
    { id: 'k-pk5', kind: 'star', x: 3.0, y: 2.1, z: 63.8 },
    { id: 'k-pk6', kind: 'jamu', x: 0, y: 2.2, z: 76.8 },
    { id: 'k-pk7', kind: 'star', x: 0, y: 2.4, z: 89.2 },
  ];

  return {
    id: 'kampung',
    name: 'Lintasan Kampung RT',
    emoji: '🏃',
    difficulty: 'Mudah',
    tagline: 'Balok putar, lumpur becek, trampolin ban, & bantal ayun 17-an!',
    mechanicSummary: 'Lompati balok putar, pantul di trampolin ban, dan hindari bantal raksasa!',
    courseLength: 97.5,
    fallLimitY: -5.5,
    hasCrownPodium: false,
    palette: {
      skyTop: 0x2ec4f1,
      skyBottom: 0xdff6ff,
      fogColor: 0xcbeeff,
      groundWater: 0x1b9aaa,
      waterEmissive: 0x0b4f6c,
      platformMain: 0xfefae0,
      platformTrim: 0xd90429,
      accentRed: 0xe63946,
      accentWhite: 0xffffff,
      ambientHex: 0xfff5e4,
      sunHex: 0xfff0c2,
      isNight: false,
    },
    platforms,
    spinners,
    pendulums,
    gateRows: [],
    windZones: [],
    boulderSpawners: [],
    checkpoints,
    pickups,
  };
}

function buildJembatanStage(): LombaStageDef {
  const platforms: PlatformDef[] = [
    // Start deck
    { id: 'j-start', kind: 'normal', x: 0, y: 0, z: 2, w: 12, h: 1.4, d: 10 },
    // Section 1: 3 baris Pintu Gebuk (Dash/Lompat untuk dobrak pintu palsu!)
    { id: 'j-gate-deck', kind: 'normal', x: 0, y: 0, z: 18, w: 11.4, h: 1.3, d: 22 },
    // Checkpoint 1
    { id: 'j-cp1', kind: 'normal', x: 0, y: 0, z: 32.5, w: 10.6, h: 1.2, d: 6 },
    // Section 2: Jembatan Kaca Rahasia (4 baris x 3 panel — 2 kokoh, 1 palsu / atau 1 kokoh 2 palsu)
    ...[0, 1, 2, 3].flatMap((row): PlatformDef[] => {
      const z = 38.6 + row * 4.4;
      return [-3.3, 0, 3.3].map((x, col) => ({
        id: `j-glass-${row}-${col}`,
        kind: 'glass' as const,
        x,
        y: 0.1,
        z,
        w: 3.0,
        h: 0.35,
        d: 3.8,
        glassRow: row,
      }));
    }),
    // Safe deck after glass bridge
    { id: 'j-mid-safe', kind: 'normal', x: 0, y: 0.2, z: 57.5, w: 10.6, h: 1.2, d: 6.5 },
    // Section 3: Rakit Bambu Bergerak melintasi sungai deras
    {
      id: 'j-raft-1',
      kind: 'moving',
      x: 0,
      y: 0.3,
      z: 64.5,
      w: 4.8,
      h: 0.7,
      d: 4.5,
      moveAxis: 'x',
      moveAmp: 3.2,
      moveSpeed: 1.75,
      movePhase: 0,
    },
    {
      id: 'j-raft-2',
      kind: 'moving',
      x: 0,
      y: 0.5,
      z: 70.6,
      w: 4.8,
      h: 0.7,
      d: 4.5,
      moveAxis: 'x',
      moveAmp: 3.4,
      moveSpeed: 1.95,
      movePhase: Math.PI,
    },
    {
      id: 'j-raft-3',
      kind: 'moving',
      x: 0,
      y: 0.7,
      z: 76.7,
      w: 4.8,
      h: 0.7,
      d: 4.5,
      moveAxis: 'x',
      moveAmp: 3.2,
      moveSpeed: 1.85,
      movePhase: 1.4,
    },
    // Final sprint + spinner
    { id: 'j-end-deck', kind: 'normal', x: 0, y: 0.9, z: 86.5, w: 10.0, h: 1.3, d: 12 },
    { id: 'j-finish', kind: 'finish', x: 0, y: 0.9, z: 97.5, w: 12.5, h: 1.5, d: 10 },
  ];

  const gateRows: GateRowDef[] = [
    {
      id: 'j-gr-1',
      z: 12.2,
      y: 0,
      doors: [
        { id: 'j-gr-1-0', x: -3.6, w: 3.2, h: 2.6 },
        { id: 'j-gr-1-1', x: 0, w: 3.2, h: 2.6 },
        { id: 'j-gr-1-2', x: 3.6, w: 3.2, h: 2.6 },
      ],
    },
    {
      id: 'j-gr-2',
      z: 19.0,
      y: 0,
      doors: [
        { id: 'j-gr-2-0', x: -3.6, w: 3.2, h: 2.6 },
        { id: 'j-gr-2-1', x: 0, w: 3.2, h: 2.6 },
        { id: 'j-gr-2-2', x: 3.6, w: 3.2, h: 2.6 },
      ],
    },
    {
      id: 'j-gr-3',
      z: 25.8,
      y: 0,
      doors: [
        { id: 'j-gr-3-0', x: -3.6, w: 3.2, h: 2.6 },
        { id: 'j-gr-3-1', x: 0, w: 3.2, h: 2.6 },
        { id: 'j-gr-3-2', x: 3.6, w: 3.2, h: 2.6 },
      ],
    },
  ];

  const spinners: SpinnerDef[] = [
    { id: 'j-sp1', x: 0, y: 0.9, z: 86.5, radius: 4.3, speed: 2.55, phase: 0.3, barHeight: 0.68, arms: 2 },
  ];

  const checkpoints: CheckpointDef[] = [
    { id: 'j-cp-1', z: 32.5, y: 0, w: 10.6 },
    { id: 'j-cp-2', z: 57.5, y: 0.2, w: 10.6 },
  ];

  const pickups: PickupSpawnDef[] = [
    { id: 'j-pk1', kind: 'jamu', x: 0, y: 1.0, z: 8.5 },
    { id: 'j-pk2', kind: 'star', x: -3.6, y: 1.1, z: 22.5 },
    { id: 'j-pk3', kind: 'star', x: 3.6, y: 1.1, z: 22.5 },
    { id: 'j-pk4', kind: 'star', x: 0, y: 1.2, z: 45.2 },
    { id: 'j-pk5', kind: 'star', x: 0, y: 1.5, z: 70.6 },
    { id: 'j-pk6', kind: 'jamu', x: 0, y: 1.9, z: 82.2 },
  ];

  return {
    id: 'jembatan',
    name: 'Jembatan Kaca & Bambu',
    emoji: '🪟',
    difficulty: 'Sedang',
    tagline: 'Dobrak pintu gebuk, tebak ubin kaca asli, & lompati rakit bambu!',
    mechanicSummary: 'Dobrak pintu gabus, hati-hati ubin kaca palsu yang pecah, lalu naiki rakit gerak!',
    courseLength: 97.5,
    fallLimitY: -5.5,
    hasCrownPodium: false,
    palette: {
      skyTop: 0xff8c42,
      skyBottom: 0xffe8c2,
      fogColor: 0xffd7a8,
      groundWater: 0x0077b6,
      waterEmissive: 0x023e8a,
      platformMain: 0xfff1d6,
      platformTrim: 0xc1121f,
      accentRed: 0xd62828,
      accentWhite: 0xffffff,
      ambientHex: 0xffe5cc,
      sunHex: 0xffc87c,
      isNight: false,
    },
    platforms,
    spinners,
    pendulums: [],
    gateRows,
    windZones: [],
    boulderSpawners: [],
    checkpoints,
    pickups,
  };
}

function buildPanggungStage(): LombaStageDef {
  const platforms: PlatformDef[] = [
    // Start deck
    { id: 'p-start', kind: 'normal', x: 0, y: 0, z: 2, w: 12, h: 1.4, d: 10 },
    // Section 1: Ban Berjalan Bolak-Balik (Conveyor chaos)
    { id: 'p-conv-1', kind: 'conveyor_back', x: -3.2, y: 0, z: 14.5, w: 3.4, h: 1.1, d: 14 },
    { id: 'p-conv-2', kind: 'conveyor_fwd', x: 0, y: 0, z: 14.5, w: 2.8, h: 1.1, d: 14 },
    { id: 'p-conv-3', kind: 'conveyor_back', x: 3.2, y: 0, z: 14.5, w: 3.4, h: 1.1, d: 14 },
    // Checkpoint 1
    { id: 'p-cp1', kind: 'normal', x: 0, y: 0.1, z: 25.2, w: 10.6, h: 1.2, d: 6.2 },
    // Section 2: Lorong Kipas Angin Raksasa (Side wind!)
    { id: 'p-wind-deck-1', kind: 'normal', x: 0, y: 0.2, z: 36.2, w: 8.6, h: 1.2, d: 15 },
    { id: 'p-wind-deck-2', kind: 'normal', x: 0, y: 0.4, z: 49.5, w: 8.2, h: 1.2, d: 11 },
    // Checkpoint 2
    { id: 'p-cp2', kind: 'normal', x: 0, y: 0.5, z: 58.6, w: 10.6, h: 1.2, d: 6 },
    // Section 3: Lantai Runtuh 4x3 (Crumbling carnival tiles)
    ...[0, 1, 2, 3].flatMap((row): PlatformDef[] => {
      const z = 64.4 + row * 3.8;
      return [-3.5, 0, 3.5].map((x, col) => ({
        id: `p-crumble-${row}-${col}`,
        kind: 'crumble' as const,
        x,
        y: 0.6,
        z,
        w: 3.2,
        h: 0.45,
        d: 3.4,
      }));
    }),
    // Section 4: Tanjakan Bola Gabus Karnaval
    { id: 'p-boulder-ramp', kind: 'normal', x: 0, y: 0.9, z: 85.2, w: 10.2, h: 1.3, d: 14.5 },
    // Finish
    { id: 'p-finish', kind: 'finish', x: 0, y: 1.0, z: 97.5, w: 12.5, h: 1.5, d: 10 },
  ];

  const windZones: WindZoneDef[] = [
    { id: 'p-w1', x: 0, y: 1.5, z: 36.2, w: 11, h: 4.5, d: 13.5, forceX: 11.2, forceZ: 0 },
    { id: 'p-w2', x: 0, y: 1.5, z: 49.5, w: 11, h: 4.5, d: 10.0, forceX: -12.0, forceZ: 0 },
  ];

  const boulderSpawners: BoulderSpawnerDef[] = [
    { id: 'p-b1', x: -3.1, y: 1.9, z: 92.8, vx: 0, vz: -9.5, radius: 1.05, intervalSec: 2.7, initialDelaySec: 0.4, despawnZ: 76.8 },
    { id: 'p-b2', x: 0, y: 1.9, z: 92.8, vx: 0, vz: -10.2, radius: 1.1, intervalSec: 2.9, initialDelaySec: 1.5, despawnZ: 76.8 },
    { id: 'p-b3', x: 3.1, y: 1.9, z: 92.8, vx: 0, vz: -9.5, radius: 1.05, intervalSec: 2.7, initialDelaySec: 2.2, despawnZ: 76.8 },
  ];

  const pendulums: PendulumDef[] = [
    { id: 'p-pd1', x: 0, y: 5.8, z: 14.5, length: 4.6, maxAngle: 0.95, speed: 2.4, phase: 0.4, headRadius: 0.95 },
  ];

  const checkpoints: CheckpointDef[] = [
    { id: 'p-cp-1', z: 25.2, y: 0.1, w: 10.6 },
    { id: 'p-cp-2', z: 58.6, y: 0.5, w: 10.6 },
  ];

  const pickups: PickupSpawnDef[] = [
    { id: 'p-pk1', kind: 'star', x: 0, y: 1.1, z: 14.5 },
    { id: 'p-pk2', kind: 'jamu', x: -2.6, y: 1.2, z: 31.5 },
    { id: 'p-pk3', kind: 'star', x: -2.6, y: 1.3, z: 36.2 },
    { id: 'p-pk4', kind: 'star', x: 2.6, y: 1.4, z: 49.5 },
    { id: 'p-pk5', kind: 'star', x: 0, y: 1.6, z: 70.1 },
    { id: 'p-pk6', kind: 'jamu', x: 0, y: 1.9, z: 81.2 },
  ];

  return {
    id: 'panggung',
    name: 'Karnaval Angin Malam',
    emoji: '🌪️',
    difficulty: 'Menantang',
    tagline: 'Ban berjalan, kipas angin raksasa, lantai runtuh, & bola gabus!',
    mechanicSummary: 'Lawan tiupan kipas angin, jangan diam di lantai runtuh, dan hindari bola raksasa!',
    courseLength: 97.5,
    fallLimitY: -5.5,
    hasCrownPodium: false,
    palette: {
      skyTop: 0x101935,
      skyBottom: 0x2b2d68,
      fogColor: 0x1c244b,
      groundWater: 0x181c38,
      waterEmissive: 0x3b1f5e,
      platformMain: 0xf4f1de,
      platformTrim: 0xffbe0b,
      accentRed: 0xff006e,
      accentWhite: 0xffffff,
      ambientHex: 0xb8c5ff,
      sunHex: 0xffd166,
      isNight: true,
    },
    platforms,
    spinners: [],
    pendulums,
    gateRows: [],
    windZones,
    boulderSpawners,
    checkpoints,
    pickups,
  };
}

function buildMahkotaStage(): LombaStageDef {
  const platforms: PlatformDef[] = [
    // Start stadium terrace
    { id: 'm-start', kind: 'normal', x: 0, y: 0, z: 2, w: 12, h: 1.4, d: 10 },
    // Stage 1: Conveyor + Double Spinners
    { id: 'm-s1-l', kind: 'conveyor_fwd', x: -3.3, y: 0.2, z: 14.5, w: 3.1, h: 1.1, d: 14 },
    { id: 'm-s1-c', kind: 'normal', x: 0, y: 0.2, z: 14.5, w: 3.2, h: 1.1, d: 14 },
    { id: 'm-s1-r', kind: 'conveyor_fwd', x: 3.3, y: 0.2, z: 14.5, w: 3.1, h: 1.1, d: 14 },
    // Checkpoint 1
    { id: 'm-cp1', kind: 'normal', x: 0, y: 0.5, z: 25.0, w: 11, h: 1.2, d: 6.2 },
    // Stage 2: 2 Gate rows + Trampoline leap up to upper stadium
    { id: 'm-gate-deck', kind: 'normal', x: 0, y: 0.5, z: 35.5, w: 11, h: 1.2, d: 14.5 },
    { id: 'm-tramp-l', kind: 'trampoline', x: -3.2, y: 0.65, z: 44.2, w: 2.9, h: 0.5, d: 2.6, bounceVy: 16.4, bounceVz: 9.0 },
    { id: 'm-tramp-c', kind: 'trampoline', x: 0, y: 0.65, z: 44.2, w: 2.9, h: 0.5, d: 2.6, bounceVy: 16.4, bounceVz: 9.0 },
    { id: 'm-tramp-r', kind: 'trampoline', x: 3.2, y: 0.65, z: 44.2, w: 2.9, h: 0.5, d: 2.6, bounceVy: 16.4, bounceVz: 9.0 },
    // Elevated Checkpoint 2
    { id: 'm-cp2', kind: 'normal', x: 0, y: 2.1, z: 52.8, w: 11, h: 1.4, d: 6.6 },
    // Stage 3: Pendulum + Crumble combo
    ...[0, 1, 2].flatMap((row): PlatformDef[] => {
      const z = 59.0 + row * 4.0;
      return [-3.5, 0, 3.5].map((x, col) => ({
        id: `m-crumble-${row}-${col}`,
        kind: 'crumble' as const,
        x,
        y: 2.2,
        z,
        w: 3.2,
        h: 0.45,
        d: 3.5,
      }));
    }),
    // Stage 4: Final Boulder Gauntlet + Crown Summit!
    { id: 'm-gauntlet', kind: 'normal', x: 0, y: 2.5, z: 80.5, w: 10.6, h: 1.5, d: 22.5 },
    { id: 'm-boost-final', kind: 'boost', x: 0, y: 2.56, z: 83.0, w: 2.5, h: 0.2, d: 10.0 },
    // Summit Finish Podium with Golden Crown
    { id: 'm-finish', kind: 'finish', x: 0, y: 3.0, z: 97.5, w: 12.5, h: 1.8, d: 11 },
  ];

  const spinners: SpinnerDef[] = [
    { id: 'm-sp1', x: -2.2, y: 0.2, z: 12.5, radius: 3.2, speed: 2.45, phase: 0, barHeight: 0.68, arms: 2 },
    { id: 'm-sp2', x: 2.2, y: 0.2, z: 17.5, radius: 3.2, speed: -2.6, phase: 1.0, barHeight: 0.68, arms: 2 },
  ];

  const gateRows: GateRowDef[] = [
    {
      id: 'm-gr-1',
      z: 32.5,
      y: 0.5,
      doors: [
        { id: 'm-gr-1-0', x: -3.5, w: 3.1, h: 2.6 },
        { id: 'm-gr-1-1', x: 0, w: 3.1, h: 2.6 },
        { id: 'm-gr-1-2', x: 3.5, w: 3.1, h: 2.6 },
      ],
    },
    {
      id: 'm-gr-2',
      z: 39.0,
      y: 0.5,
      doors: [
        { id: 'm-gr-2-0', x: -3.5, w: 3.1, h: 2.6 },
        { id: 'm-gr-2-1', x: 0, w: 3.1, h: 2.6 },
        { id: 'm-gr-2-2', x: 3.5, w: 3.1, h: 2.6 },
      ],
    },
  ];

  const pendulums: PendulumDef[] = [
    { id: 'm-pd1', x: 0, y: 7.8, z: 63.0, length: 4.5, maxAngle: 0.96, speed: 2.45, phase: 0.2, headRadius: 0.95 },
  ];

  const boulderSpawners: BoulderSpawnerDef[] = [
    { id: 'm-b1', x: -3.3, y: 3.5, z: 91.5, vx: 0, vz: -10.8, radius: 1.08, intervalSec: 2.4, initialDelaySec: 0.3, despawnZ: 68.5 },
    { id: 'm-b2', x: 0, y: 3.5, z: 91.5, vx: 0, vz: -11.4, radius: 1.12, intervalSec: 2.7, initialDelaySec: 1.3, despawnZ: 68.5 },
    { id: 'm-b3', x: 3.3, y: 3.5, z: 91.5, vx: 0, vz: -10.8, radius: 1.08, intervalSec: 2.4, initialDelaySec: 2.0, despawnZ: 68.5 },
  ];

  const checkpoints: CheckpointDef[] = [
    { id: 'm-cp-1', z: 25.0, y: 0.5, w: 11 },
    { id: 'm-cp-2', z: 52.8, y: 2.1, w: 11 },
  ];

  const pickups: PickupSpawnDef[] = [
    { id: 'm-pk1', kind: 'star', x: 0, y: 1.2, z: 15.0 },
    { id: 'm-pk2', kind: 'jamu', x: 0, y: 1.5, z: 25.4 },
    { id: 'm-pk3', kind: 'star', x: 0, y: 4.8, z: 48.2 },
    { id: 'm-pk4', kind: 'star', x: -3.5, y: 3.2, z: 63.0 },
    { id: 'm-pk5', kind: 'star', x: 3.5, y: 3.2, z: 63.0 },
    { id: 'm-pk6', kind: 'jamu', x: 0, y: 3.5, z: 74.0 },
  ];

  return {
    id: 'mahkota',
    name: 'Puncak Rebut Mahkota',
    emoji: '👑',
    difficulty: 'Final',
    tagline: 'Babak puncak mendaki rintangan lengkap menuju Mahkota Garuda Emas!',
    mechanicSummary: 'Lewati semua rintangan dan jadilah yang pertama meraih Mahkota Emas di puncak!',
    courseLength: 97.5,
    fallLimitY: -5.5,
    hasCrownPodium: true,
    crownPos: { x: 0, y: 4.2, z: 97.5 },
    palette: {
      skyTop: 0x3a0ca3,
      skyBottom: 0xff6b6b,
      fogColor: 0xff9f80,
      groundWater: 0x240046,
      waterEmissive: 0x7209b7,
      platformMain: 0xfff8e7,
      platformTrim: 0xffb703,
      accentRed: 0xe63946,
      accentWhite: 0xffffff,
      ambientHex: 0xffdfba,
      sunHex: 0xffd166,
      isNight: false,
    },
    platforms,
    spinners,
    pendulums,
    gateRows,
    windZones: [],
    boulderSpawners,
    checkpoints,
    pickups,
  };
}

export const LOMBA_STAGES: ReadonlyArray<LombaStageDef> = [
  buildKampungStage(),
  buildJembatanStage(),
  buildPanggungStage(),
  buildMahkotaStage(),
];

export function getLombaStage(id: LombaStageId): LombaStageDef {
  return LOMBA_STAGES.find((s) => s.id === id) ?? LOMBA_STAGES[0]!;
}

export function getTournamentStageOrder(startStageId: LombaStageId): LombaStageId[] {
  if (startStageId === 'mahkota') {
    return ['kampung', 'panggung', 'mahkota'];
  }
  if (startStageId === 'jembatan') {
    return ['jembatan', 'panggung', 'mahkota'];
  }
  if (startStageId === 'panggung') {
    return ['panggung', 'jembatan', 'mahkota'];
  }
  return ['kampung', 'jembatan', 'mahkota'];
}
