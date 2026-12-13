import type { UbinArenaId } from './config';

export interface UbinBouncePadDef {
  id: string;
  x: number;
  z: number;
  layer: number; // 0 = bottom, 1 = mid, 2 = top (mapped to 0 in warna mode)
  radius: number;
  boostY: number;
}

export interface UbinArenaDef {
  id: UbinArenaId;
  name: string;
  emoji: string;
  tagline: string;
  mechanicSummary: string;
  skyColor: string;
  fogColor: string;
  ambientColor: string;
  ambientIntensity: number;
  sunColor: string;
  sunIntensity: number;
  lavaBaseColor: string;
  lavaGlowColor: string;
  pillarColor: string;
  frictionMultiplier: number;
  hasSweeperBeam: boolean;
  sweeperSpeed: number;
  sweeperLength: number;
  hasWindGusts: boolean;
  windForce: number;
  hasMeteorCracks: boolean;
  meteorIntervalSec: number;
  bouncePads: ReadonlyArray<UbinBouncePadDef>;
}

export const UBIN_ARENAS: ReadonlyArray<UbinArenaDef> = [
  {
    id: 'kawah',
    name: 'Kawah Gunung Merapi',
    emoji: '🌋',
    tagline: 'Kawah vulkanik klasik di atas lautan magma menyala!',
    mechanicSummary: 'Ubin responsif, trampolin sudut penyelamat, & duel sikut murni di atas lahar.',
    skyColor: '#2B0D14',
    fogColor: '#3B1118',
    ambientColor: '#FFD8B8',
    ambientIntensity: 0.78,
    sunColor: '#FFB36B',
    sunIntensity: 1.25,
    lavaBaseColor: '#D92D0F',
    lavaGlowColor: '#FFBB33',
    pillarColor: '#3D2B2E',
    frictionMultiplier: 1.0,
    hasSweeperBeam: false,
    sweeperSpeed: 0,
    sweeperLength: 0,
    hasWindGusts: false,
    windForce: 0,
    hasMeteorCracks: false,
    meteorIntervalSec: 0,
    bouncePads: [
      { id: 'bp-1', x: -3.6, z: 0, layer: 0, radius: 0.95, boostY: 16.4 },
      { id: 'bp-2', x: 3.6, z: 0, layer: 0, radius: 0.95, boostY: 16.4 },
    ],
  },
  {
    id: 'candi',
    name: 'Candi Obsidian',
    emoji: '🛕',
    tagline: 'Candi kuno emas-obsidian dengan palang batu berputar!',
    mechanicSummary: 'Palang batu emas berputar menyapu lantai — lompati (A) biar gak keseret ke lava!',
    skyColor: '#1B112E',
    fogColor: '#291742',
    ambientColor: '#FDE68A',
    ambientIntensity: 0.76,
    sunColor: '#F59E0B',
    sunIntensity: 1.3,
    lavaBaseColor: '#C2410C',
    lavaGlowColor: '#FDE047',
    pillarColor: '#2D223B',
    frictionMultiplier: 1.0,
    hasSweeperBeam: true,
    sweeperSpeed: 0.92,
    sweeperLength: 6.4,
    hasWindGusts: false,
    windForce: 0,
    hasMeteorCracks: false,
    meteorIntervalSec: 0,
    bouncePads: [
      { id: 'bp-c1', x: 0, z: -3.6, layer: 0, radius: 0.95, boostY: 16.6 },
      { id: 'bp-c2', x: 0, z: 3.6, layer: 0, radius: 0.95, boostY: 16.6 },
    ],
  },
  {
    id: 'pabrik',
    name: 'Pabrik Peleburan',
    emoji: '⚙️',
    tagline: 'Pegas magma pemantul & hembusan uap panas bergantian!',
    mechanicSummary: 'Awas semburan uap samping & manfaatkan 3 pegas magma buat melesat balik ke lantai atas!',
    skyColor: '#181E2B',
    fogColor: '#232C3D',
    ambientColor: '#CBD5E1',
    ambientIntensity: 0.78,
    sunColor: '#FB923C',
    sunIntensity: 1.22,
    lavaBaseColor: '#EA580C',
    lavaGlowColor: '#FCD34D',
    pillarColor: '#334155',
    frictionMultiplier: 0.95,
    hasSweeperBeam: false,
    sweeperSpeed: 0,
    sweeperLength: 0,
    hasWindGusts: true,
    windForce: 9.2,
    hasMeteorCracks: false,
    meteorIntervalSec: 0,
    bouncePads: [
      { id: 'bp-p1', x: 0, z: 0, layer: 0, radius: 1.02, boostY: 17.5 },
      { id: 'bp-p2', x: -3.8, z: 2.1, layer: 1, radius: 0.95, boostY: 16.2 },
      { id: 'bp-p3', x: 3.8, z: -2.1, layer: 1, radius: 0.95, boostY: 16.2 },
    ],
  },
  {
    id: 'es_api',
    name: 'Kawah Es & Api',
    emoji: '❄️',
    tagline: 'Ubin es super licin di atas lahar + hujan meteor peretak ubin!',
    mechanicSummary: 'Lantai es licin bikin dorongan sikut makin fatal, plus meteor jatuh meretakkan ubin acak!',
    skyColor: '#0E1F38',
    fogColor: '#173052',
    ambientColor: '#BAE6FD',
    ambientIntensity: 0.85,
    sunColor: '#E0F2FE',
    sunIntensity: 1.25,
    lavaBaseColor: '#E11D48',
    lavaGlowColor: '#FF9E44',
    pillarColor: '#38BDF8',
    frictionMultiplier: 0.36,
    hasSweeperBeam: false,
    sweeperSpeed: 0,
    sweeperLength: 0,
    hasWindGusts: false,
    windForce: 0,
    hasMeteorCracks: true,
    meteorIntervalSec: 3.2,
    bouncePads: [
      { id: 'bp-e1', x: -3.4, z: -2.0, layer: 0, radius: 0.95, boostY: 16.5 },
      { id: 'bp-e2', x: 3.4, z: 2.0, layer: 0, radius: 0.95, boostY: 16.5 },
    ],
  },
];

export function getUbinArena(id: UbinArenaId): UbinArenaDef {
  return UBIN_ARENAS.find((a) => a.id === id) ?? UBIN_ARENAS[0]!;
}
