import type { DorongArenaId } from './config';

export interface ArenaPalette {
  theme: 'clouds' | 'glacier' | 'neon' | 'volcano';
  skyBg: number;
  fogColor: number;
  fogNear: number;
  fogFar: number;
  tilePrimary: number;
  tileSecondary: number;
  tileCenter: number;
  tileRim: number;
  tileWarning: number;
  underworldColor: number;
  underworldAccent: number;
  ambientColor: number;
  sunColor: number;
  hudAccent: string;
}

export interface BumperDef {
  id: string;
  x: number;
  z: number;
  radius: number;
  height: number;
  bounce: number;
}

export interface SweeperDef {
  id: string;
  length: number;
  height: number;
  thickness: number;
  speedRad: number;
  startAngle: number;
  color: number;
  stripeColor: number;
}

export interface TrampolineDef {
  id: string;
  x: number;
  z: number;
  radius: number;
  launchVy: number;
  launchHoriz: number;
}

export interface WindDef {
  enabled: boolean;
  intervalSec: number;
  warningSec: number;
  durationSec: number;
  strength: number;
}

export interface IceSliderDef {
  enabled: boolean;
  count: number;
  speed: number;
  radius: number;
}

export interface BombRainDef {
  enabled: boolean;
  intervalSec: number;
  warningSec: number;
  blastRadius: number;
  blastKnockback: number;
}

export interface DorongArenaDef {
  id: DorongArenaId;
  name: string;
  emoji: string;
  difficulty: 'Santai' | 'Menantang' | 'Rusuh' | 'Ekstrem';
  badge: string;
  tagline: string;
  hazards: string[];
  hexRadius: number;
  gridRings: number;
  arenaRadius: number;
  minSafeRings: number;
  drag: number;
  accelMult: number;
  collapseStartSec: number;
  collapseIntervalSec: number;
  collapseBatchSize: number;
  floorShakeIntervalSec: number;
  wind: WindDef;
  bumpers: BumperDef[];
  iceSliders: IceSliderDef;
  sweepers: SweeperDef[];
  trampolines: TrampolineDef[];
  bombs: BombRainDef;
  palette: ArenaPalette;
}

export const DORONG_ARENAS: DorongArenaDef[] = [
  {
    id: 'pulau_awan',
    name: 'Pulau Awan',
    emoji: '🏝️',
    difficulty: 'Santai',
    badge: '🏝️ Santai',
    tagline: 'Pulau heksagonal di atas awan cerah — ubin tepi retak & angin kencang berkala!',
    hazards: ['Ubin Retak-Rontok', 'Angin Dorong Berkala'],
    hexRadius: 1.32,
    gridRings: 4,
    arenaRadius: 10.6,
    minSafeRings: 1,
    drag: 4.8,
    accelMult: 1.0,
    collapseStartSec: 6.5,
    collapseIntervalSec: 1.55,
    collapseBatchSize: 2,
    floorShakeIntervalSec: 0,
    wind: {
      enabled: true,
      intervalSec: 12,
      warningSec: 1.5,
      durationSec: 3.4,
      strength: 12.5,
    },
    bumpers: [],
    iceSliders: { enabled: false, count: 0, speed: 0, radius: 0 },
    sweepers: [],
    trampolines: [],
    bombs: { enabled: false, intervalSec: 0, warningSec: 0, blastRadius: 0, blastKnockback: 0 },
    palette: {
      theme: 'clouds',
      skyBg: 0x6ec6ff,
      fogColor: 0xa8dcff,
      fogNear: 28,
      fogFar: 82,
      tilePrimary: 0xfff5d6,
      tileSecondary: 0xffe49e,
      tileCenter: 0x52e0a8,
      tileRim: 0xffb703,
      tileWarning: 0xff4d4d,
      underworldColor: 0xffffff,
      underworldAccent: 0xd9f2ff,
      ambientColor: 0xdff4ff,
      sunColor: 0xfff7dd,
      hudAccent: '#38BDF8',
    },
  },
  {
    id: 'gletser_licin',
    name: 'Gletser Licin',
    emoji: '❄️',
    difficulty: 'Menantang',
    badge: '❄️ Menantang',
    tagline: 'Lantai es super licin dengan pilar es pemantul & bongkahan es meluncur!',
    hazards: ['Lantai Es Licin', '4 Pilar Pemantul', 'Bongkahan Es Meluncur'],
    hexRadius: 1.32,
    gridRings: 4,
    arenaRadius: 10.6,
    minSafeRings: 2,
    drag: 1.48,
    accelMult: 0.72,
    collapseStartSec: 11,
    collapseIntervalSec: 2.1,
    collapseBatchSize: 2,
    floorShakeIntervalSec: 0,
    wind: { enabled: false, intervalSec: 0, warningSec: 0, durationSec: 0, strength: 0 },
    bumpers: [
      { id: 'ice_b1', x: -3.6, z: -3.6, radius: 0.92, height: 1.9, bounce: 15.5 },
      { id: 'ice_b2', x: 3.6, z: -3.6, radius: 0.92, height: 1.9, bounce: 15.5 },
      { id: 'ice_b3', x: -3.6, z: 3.6, radius: 0.92, height: 1.9, bounce: 15.5 },
      { id: 'ice_b4', x: 3.6, z: 3.6, radius: 0.92, height: 1.9, bounce: 15.5 },
    ],
    iceSliders: {
      enabled: true,
      count: 2,
      speed: 5.8,
      radius: 0.85,
    },
    sweepers: [],
    trampolines: [],
    bombs: { enabled: false, intervalSec: 0, warningSec: 0, blastRadius: 0, blastKnockback: 0 },
    palette: {
      theme: 'glacier',
      skyBg: 0x2c6fb8,
      fogColor: 0x5ca4e6,
      fogNear: 26,
      fogFar: 78,
      tilePrimary: 0xd6f3ff,
      tileSecondary: 0xaee4ff,
      tileCenter: 0x74d4ff,
      tileRim: 0x38bdf8,
      tileWarning: 0xff5964,
      underworldColor: 0x164270,
      underworldAccent: 0x90e0ef,
      ambientColor: 0xcdeeff,
      sunColor: 0xebf8ff,
      hudAccent: '#0EA5E9',
    },
  },
  {
    id: 'palang_putar',
    name: 'Arena Palang Putar',
    emoji: '🎡',
    difficulty: 'Rusuh',
    badge: '🎡 Rusuh',
    tagline: 'Panggung neon dengan 2 palang putar 3D & lantai bergetar — lompat pakai B!',
    hazards: ['2 Palang Putar 3D', 'Lantai Bergetar', 'Ubin Rontok'],
    hexRadius: 1.32,
    gridRings: 4,
    arenaRadius: 10.6,
    minSafeRings: 2,
    drag: 4.5,
    accelMult: 1.04,
    collapseStartSec: 12,
    collapseIntervalSec: 2.2,
    collapseBatchSize: 2,
    floorShakeIntervalSec: 9.5,
    wind: { enabled: false, intervalSec: 0, warningSec: 0, durationSec: 0, strength: 0 },
    bumpers: [],
    iceSliders: { enabled: false, count: 0, speed: 0, radius: 0 },
    sweepers: [
      {
        id: 'sw_low',
        length: 9.8,
        height: 0.56,
        thickness: 0.44,
        speedRad: 1.25,
        startAngle: 0,
        color: 0xffd23f,
        stripeColor: 0x1a1a1a,
      },
      {
        id: 'sw_counter',
        length: 7.4,
        height: 0.62,
        thickness: 0.4,
        speedRad: -0.92,
        startAngle: Math.PI * 0.65,
        color: 0xff4d9e,
        stripeColor: 0xffffff,
      },
    ],
    trampolines: [],
    bombs: { enabled: false, intervalSec: 0, warningSec: 0, blastRadius: 0, blastKnockback: 0 },
    palette: {
      theme: 'neon',
      skyBg: 0x1a1033,
      fogColor: 0x261547,
      fogNear: 26,
      fogFar: 74,
      tilePrimary: 0x3b2667,
      tileSecondary: 0x4c2f85,
      tileCenter: 0x00f5d4,
      tileRim: 0xff4d9e,
      tileWarning: 0xff3b30,
      underworldColor: 0x0e0720,
      underworldAccent: 0x9b5de5,
      ambientColor: 0xd8c4ff,
      sunColor: 0xfff0f6,
      hudAccent: '#A855F7',
    },
  },
  {
    id: 'kawah_trampolin',
    name: 'Kawah Trampolin',
    emoji: '🌋',
    difficulty: 'Ekstrem',
    badge: '🌋 Ekstrem',
    tagline: 'Panggung vulkanik di atas lava dengan 4 trampolin 3D, palang api, & hujan bom!',
    hazards: ['4 Trampolin 3D', 'Palang Putar Api', 'Hujan Bom', 'Ubin Rontok'],
    hexRadius: 1.32,
    gridRings: 4,
    arenaRadius: 10.6,
    minSafeRings: 2,
    drag: 4.6,
    accelMult: 1.05,
    collapseStartSec: 10,
    collapseIntervalSec: 1.95,
    collapseBatchSize: 2,
    floorShakeIntervalSec: 11,
    wind: { enabled: false, intervalSec: 0, warningSec: 0, durationSec: 0, strength: 0 },
    bumpers: [],
    iceSliders: { enabled: false, count: 0, speed: 0, radius: 0 },
    sweepers: [
      {
        id: 'sw_lava',
        length: 9.2,
        height: 0.58,
        thickness: 0.44,
        speedRad: 1.08,
        startAngle: 0.4,
        color: 0xff6b00,
        stripeColor: 0x1a1a1a,
      },
    ],
    trampolines: [
      { id: 'tr_n', x: 0, z: -4.4, radius: 1.25, launchVy: 17.5, launchHoriz: 5.5 },
      { id: 'tr_s', x: 0, z: 4.4, radius: 1.25, launchVy: 17.5, launchHoriz: 5.5 },
      { id: 'tr_w', x: -4.4, z: 0, radius: 1.25, launchVy: 17.5, launchHoriz: 5.5 },
      { id: 'tr_e', x: 4.4, z: 0, radius: 1.25, launchVy: 17.5, launchHoriz: 5.5 },
    ],
    bombs: {
      enabled: true,
      intervalSec: 4.4,
      warningSec: 1.75,
      blastRadius: 3.1,
      blastKnockback: 18.5,
    },
    palette: {
      theme: 'volcano',
      skyBg: 0x2a0f12,
      fogColor: 0x451414,
      fogNear: 25,
      fogFar: 74,
      tilePrimary: 0x4a3b3c,
      tileSecondary: 0x5c4742,
      tileCenter: 0xff9f1c,
      tileRim: 0xff5400,
      tileWarning: 0xff2a2a,
      underworldColor: 0xff3d00,
      underworldAccent: 0xffbe0b,
      ambientColor: 0xffcdb2,
      sunColor: 0xffe5b4,
      hudAccent: '#FF5400',
    },
  },
];

export function getDorongArena(id: DorongArenaId): DorongArenaDef {
  return DORONG_ARENAS.find((a) => a.id === id) ?? DORONG_ARENAS[0]!;
}
