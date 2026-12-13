import type { TarkamArenaId } from './config';

export interface TarkamBumperDef {
  id: string;
  x: number;
  z: number;
  radius: number;
  restitution: number;
  color: string;
  stripeColor: string;
}

export interface TarkamTrampolineDef {
  id: string;
  x: number;
  z: number;
  radius: number;
  boostY: number;
  ballBoostY: number;
}

export interface TarkamSpeedStripDef {
  id: string;
  x: number;
  z: number;
  width: number;
  depth: number;
  boostSpeed: number;
  color: string;
}

export interface TarkamRotatingPylonDef {
  id: string;
  x: number;
  z: number;
  hubRadius: number;
  armLength: number;
  armRadius: number;
  angularSpeed: number;
  deflectImpulse: number;
}

export interface TarkamArenaDef {
  id: TarkamArenaId;
  name: string;
  emoji: string;
  subtitle: string;
  mechanicSummary: string;
  skyTop: string;
  skyBottom: string;
  fogColor: string;
  pitchColorA: string;
  pitchColorB: string;
  lineColor: string;
  borderColor: string;
  wallAccentColor: string;
  ambientLight: string;
  sunLight: string;
  frictionMultiplier: number;
  wallRestitution: number;
  isElectricWalls: boolean;
  bumpers: TarkamBumperDef[];
  trampolines: TarkamTrampolineDef[];
  speedStrips: TarkamSpeedStripDef[];
  rotatingPylon: TarkamRotatingPylonDef | null;
}

export const TARKAM_ARENAS: ReadonlyArray<TarkamArenaDef> = [
  {
    id: 'kampung',
    name: 'Lapangan Kampung RT',
    emoji: '🇮🇩',
    subtitle: 'Rumput tropis klasik & umbul-umbul merah putih',
    mechanicSummary:
      'Lapangan rumput RT klasik dengan papan pantul bersih — adu teknik giring, umpan, & Tendangan Api murni!',
    skyTop: '#56CCF2',
    skyBottom: '#C8F2FF',
    fogColor: '#9CE3FB',
    pitchColorA: '#38B000',
    pitchColorB: '#2E9900',
    lineColor: '#FFFFFF',
    borderColor: '#D93829',
    wallAccentColor: '#FFFDF7',
    ambientLight: '#FFF8E7',
    sunLight: '#FFF0B8',
    frictionMultiplier: 1.0,
    wallRestitution: 0.86,
    isElectricWalls: false,
    bumpers: [],
    trampolines: [],
    speedStrips: [],
    rotatingPylon: null,
  },
  {
    id: 'pantai',
    name: 'Pantai Bali Senja',
    emoji: '🏖️',
    subtitle: 'Bola pantai pemantul & trampolin sundulan salto',
    mechanicSummary:
      'Manfaatkan 2 trampolin pasir di depan kotak penalti untuk sundulan salto & pantulkan bola di bola pantai raksasa!',
    skyTop: '#FF6B4A',
    skyBottom: '#FFD27D',
    fogColor: '#FF9E68',
    pitchColorA: '#F4C97A',
    pitchColorB: '#E9B965',
    lineColor: '#FFF9EC',
    borderColor: '#00A896',
    wallAccentColor: '#FFE066',
    ambientLight: '#FFE5B4',
    sunLight: '#FFAE52',
    frictionMultiplier: 0.92,
    wallRestitution: 0.88,
    isElectricWalls: false,
    bumpers: [
      {
        id: 'beach-n',
        x: 0,
        z: -4.6,
        radius: 1.12,
        restitution: 1.28,
        color: '#FF4D6D',
        stripeColor: '#FFD166',
      },
      {
        id: 'beach-s',
        x: 0,
        z: 4.6,
        radius: 1.12,
        restitution: 1.28,
        color: '#00BBF9',
        stripeColor: '#FFFDF7',
      },
    ],
    trampolines: [
      {
        id: 'tramp-w',
        x: -7.1,
        z: 0,
        radius: 1.25,
        boostY: 13.8,
        ballBoostY: 13.2,
      },
      {
        id: 'tramp-e',
        x: 7.1,
        z: 0,
        radius: 1.25,
        boostY: 13.8,
        ballBoostY: 13.2,
      },
    ],
    speedStrips: [],
    rotatingPylon: null,
  },
  {
    id: 'atap',
    name: 'Futsal Atap Kota',
    emoji: '🌃',
    subtitle: 'Jalur turbo neon & dinding listrik super pantul',
    mechanicSummary:
      'Ngebut lewat 2 jalur turbo neon di sisi lapangan & pakai dinding listrik super-pantul untuk gol sudut sempit!',
    skyTop: '#0B1026',
    skyBottom: '#2B154A',
    fogColor: '#161336',
    pitchColorA: '#1E2547',
    pitchColorB: '#252E57',
    lineColor: '#22D3EE',
    borderColor: '#F43F9E',
    wallAccentColor: '#38BDF8',
    ambientLight: '#C4B5FD',
    sunLight: '#67E8F9',
    frictionMultiplier: 1.04,
    wallRestitution: 1.08,
    isElectricWalls: true,
    bumpers: [],
    trampolines: [],
    speedStrips: [
      {
        id: 'strip-n',
        x: 0,
        z: -5.6,
        width: 12.6,
        depth: 1.65,
        boostSpeed: 13.6,
        color: '#22D3EE',
      },
      {
        id: 'strip-s',
        x: 0,
        z: 5.6,
        width: 12.6,
        depth: 1.65,
        boostSpeed: 13.6,
        color: '#F43F9E',
      },
    ],
    rotatingPylon: null,
  },
  {
    id: 'es',
    name: 'Stadion Es Kutub',
    emoji: '❄️',
    subtitle: 'Es super licin & pilar kristal berputar di tengah',
    mechanicSummary:
      'Permukaan es licin bikin bola meluncur deras & pilar es berputar di tengah lapangan membelokkan tembakan!',
    skyTop: '#0A1E3D',
    skyBottom: '#1B4965',
    fogColor: '#123254',
    pitchColorA: '#C7EEFF',
    pitchColorB: '#B0E3FA',
    lineColor: '#0284C7',
    borderColor: '#38BDF8',
    wallAccentColor: '#E0F2FE',
    ambientLight: '#D8F3FF',
    sunLight: '#A5F3FC',
    frictionMultiplier: 0.42,
    wallRestitution: 0.94,
    isElectricWalls: false,
    bumpers: [],
    trampolines: [],
    speedStrips: [],
    rotatingPylon: {
      id: 'ice-pylon',
      x: 0,
      z: 0,
      hubRadius: 0.78,
      armLength: 2.35,
      armRadius: 0.42,
      angularSpeed: 1.55,
      deflectImpulse: 12.5,
    },
  },
];

export function getTarkamArena(id: TarkamArenaId): TarkamArenaDef {
  return TARKAM_ARENAS.find((a) => a.id === id) ?? TARKAM_ARENAS[0]!;
}
