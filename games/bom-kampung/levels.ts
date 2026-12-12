import type { BomArenaId } from './config';

export interface PortalPair {
  id: string;
  a: { col: number; row: number };
  b: { col: number; row: number };
  color: string;
}

export interface ConveyorTile {
  col: number;
  row: number;
  dx: number;
  dy: number;
}

export interface BomArenaPalette {
  skyTop: number;
  skyBottom: number;
  fogColor: number;
  floorA: number;
  floorB: number;
  borderColor: number;
  pillarColor: number;
  pillarTopColor: number;
  crateColor: number;
  crateBandColor: number;
  ambientLight: number;
  ambientIntensity: number;
  sunColor: number;
  sunIntensity: number;
  accentGlow: number;
}

export interface BomArenaDef {
  id: BomArenaId;
  name: string;
  emoji: string;
  difficulty: 'Santai' | 'Menantang' | 'Cepat' | 'Ekstrem';
  tagline: string;
  mechanicSummary: string;
  crateDensity: number; // 0..1 fraction of open tiles filled with destructible crates
  powerUpDropChance: number;
  portals: PortalPair[];
  conveyors: ConveyorTile[];
  barrelTiles: Array<{ col: number; row: number }>;
  merconRainIntervalSec: number; // 0 = disabled
  palette: BomArenaPalette;
}

export const BOM_ARENAS: BomArenaDef[] = [
  {
    id: 'gang-senggol',
    name: 'Gang Senggol',
    emoji: '🏘️',
    difficulty: 'Santai',
    tagline: 'Halaman kampung 17-an klasik penuh peti kayu & lorong rebutan power-up!',
    mechanicSummary: 'Arena klasik seimbang · Banyak peti power-up di lorong tengah',
    crateDensity: 0.62,
    powerUpDropChance: 0.44,
    portals: [],
    conveyors: [],
    barrelTiles: [],
    merconRainIntervalSec: 0,
    palette: {
      skyTop: 0x7bd5ff,
      skyBottom: 0xffe8b6,
      fogColor: 0xffeac2,
      floorA: 0xf4e3c1,
      floorB: 0xe7d0a5,
      borderColor: 0xb85233,
      pillarColor: 0xc95d3c,
      pillarTopColor: 0xffd166,
      crateColor: 0xd68c45,
      crateBandColor: 0x7f4f24,
      ambientLight: 0xfff6e5,
      ambientIntensity: 0.92,
      sunColor: 0xfff0cc,
      sunIntensity: 1.25,
      accentGlow: 0xff9f1c,
    },
  },
  {
    id: 'pasar-malam',
    name: 'Pasar Malam',
    emoji: '🏮',
    difficulty: 'Menantang',
    tagline: 'Pasar lampion malam dengan Portal Lorong yang bisa menyedot pemain & bom!',
    mechanicSummary: '🌀 2 pasang Portal Lorong: tendang bom masuk portal buat jebak lawan!',
    crateDensity: 0.56,
    powerUpDropChance: 0.48,
    portals: [
      {
        id: 'portal-cyan',
        a: { col: 3, row: 2 },
        b: { col: 9, row: 8 },
        color: '#4CC9F0',
      },
      {
        id: 'portal-magenta',
        a: { col: 9, row: 2 },
        b: { col: 3, row: 8 },
        color: '#F72585',
      },
    ],
    conveyors: [],
    barrelTiles: [],
    merconRainIntervalSec: 0,
    palette: {
      skyTop: 0x16193b,
      skyBottom: 0x3b2259,
      fogColor: 0x251a46,
      floorA: 0x312a54,
      floorB: 0x272145,
      borderColor: 0x9b2226,
      pillarColor: 0x5c2c6d,
      pillarTopColor: 0xffbe0b,
      crateColor: 0xe07a5f,
      crateBandColor: 0x5f0f40,
      ambientLight: 0xd9c2ff,
      ambientIntensity: 0.85,
      sunColor: 0xffd166,
      sunIntensity: 1.1,
      accentGlow: 0xff4d6d,
    },
  },
  {
    id: 'pabrik-es',
    name: 'Pabrik Es Kampung',
    emoji: '❄️',
    difficulty: 'Cepat',
    tagline: 'Lantai dingin berban berjalan 3D yang menggeser pemain dan bom otomatis!',
    mechanicSummary: '➡️ Ban Berjalan aktif melingkari tengah arena — kirim bom pakai ban berjalan!',
    crateDensity: 0.52,
    powerUpDropChance: 0.48,
    portals: [],
    conveyors: [
      // Top horizontal belt moving right
      { col: 3, row: 3, dx: 1, dy: 0 },
      { col: 4, row: 3, dx: 1, dy: 0 },
      { col: 5, row: 3, dx: 1, dy: 0 },
      { col: 6, row: 3, dx: 1, dy: 0 },
      { col: 7, row: 3, dx: 1, dy: 0 },
      { col: 8, row: 3, dx: 1, dy: 0 },
      { col: 9, row: 3, dx: 1, dy: 0 },
      // Bottom horizontal belt moving left
      { col: 9, row: 7, dx: -1, dy: 0 },
      { col: 8, row: 7, dx: -1, dy: 0 },
      { col: 7, row: 7, dx: -1, dy: 0 },
      { col: 6, row: 7, dx: -1, dy: 0 },
      { col: 5, row: 7, dx: -1, dy: 0 },
      { col: 4, row: 7, dx: -1, dy: 0 },
      { col: 3, row: 7, dx: -1, dy: 0 },
      // Vertical side spurs
      { col: 9, row: 5, dx: 0, dy: 1 },
      { col: 3, row: 5, dx: 0, dy: -1 },
    ],
    barrelTiles: [],
    merconRainIntervalSec: 0,
    palette: {
      skyTop: 0x0f3057,
      skyBottom: 0x72efdd,
      fogColor: 0x90e0ef,
      floorA: 0xd8f3ff,
      floorB: 0xbde4f7,
      borderColor: 0x1d6f96,
      pillarColor: 0x2b8db8,
      pillarTopColor: 0xffffff,
      crateColor: 0x48bfe3,
      crateBandColor: 0x184e77,
      ambientLight: 0xe0f7ff,
      ambientIntensity: 0.96,
      sunColor: 0xffffff,
      sunIntensity: 1.2,
      accentGlow: 0x00f5d4,
    },
  },
  {
    id: 'benteng-mercon',
    name: 'Benteng Mercon',
    emoji: '🌋',
    difficulty: 'Ekstrem',
    tagline: 'Benteng petasan ber-Tong Mesiu 3×3 & hujan mercon acak dari langit!',
    mechanicSummary: '🧨 Tong Mesiu meledak area 3×3 saat kena api + hujan mercon berkala!',
    crateDensity: 0.54,
    powerUpDropChance: 0.54,
    portals: [],
    conveyors: [],
    barrelTiles: [
      { col: 6, row: 5 },
      { col: 3, row: 5 },
      { col: 9, row: 5 },
      { col: 6, row: 2 },
      { col: 6, row: 8 },
    ],
    merconRainIntervalSec: 9.5,
    palette: {
      skyTop: 0x1f0b12,
      skyBottom: 0x6b1d1d,
      fogColor: 0x451214,
      floorA: 0x463a3e,
      floorB: 0x382e32,
      borderColor: 0x8f2d14,
      pillarColor: 0x6c2718,
      pillarTopColor: 0xff7b00,
      crateColor: 0xa44a3f,
      crateBandColor: 0x2b0b08,
      ambientLight: 0xffcdb2,
      ambientIntensity: 0.85,
      sunColor: 0xffa652,
      sunIntensity: 1.2,
      accentGlow: 0xff3b30,
    },
  },
];

export function getBomArena(id: BomArenaId): BomArenaDef {
  return BOM_ARENAS.find((a) => a.id === id) ?? BOM_ARENAS[0]!;
}

/**
 * 8 balanced spawn coordinates (col, row) inside the 13x11 inner floor (cols 1..11, rows 1..9).
 */
export const BOM_SPAWN_SLOTS: ReadonlyArray<{ col: number; row: number }> = [
  { col: 1, row: 1 },
  { col: 11, row: 9 },
  { col: 11, row: 1 },
  { col: 1, row: 9 },
  { col: 6, row: 1 },
  { col: 6, row: 9 },
  { col: 1, row: 5 },
  { col: 11, row: 5 },
];

/**
 * Generates clockwise outer-to-inner spiral order of interior tiles (cols 1..11, rows 1..9)
 * used for 3D Sudden Death falling iron blocks.
 */
export function buildSuddenDeathSpiral(cols: number, rows: number): Array<{ col: number; row: number }> {
  const result: Array<{ col: number; row: number }> = [];
  let left = 1;
  let right = cols - 2;
  let top = 1;
  let bottom = rows - 2;

  while (left <= right && top <= bottom) {
    for (let c = left; c <= right; c++) result.push({ col: c, row: top });
    top++;
    for (let r = top; r <= bottom; r++) result.push({ col: right, row: r });
    right--;
    if (top <= bottom) {
      for (let c = right; c >= left; c--) result.push({ col: c, row: bottom });
      bottom--;
    }
    if (left <= right) {
      for (let r = bottom; r >= top; r--) result.push({ col: left, row: r });
      left++;
    }
  }
  return result;
}
