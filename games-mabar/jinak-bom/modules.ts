import type { PureRng } from '../_core/prng';

export type BombColor = 'merah' | 'biru' | 'kuning' | 'hijau' | 'putih';
export type SimonColor = 'merah' | 'biru' | 'hijau' | 'kuning';
export type ButtonLabel = 'TEKAN' | 'TAHAN' | 'LEDAK' | 'BATAL';
export type SaklarCode = 'A1' | 'B2' | 'C3' | 'D4' | 'E5' | 'F6';
export type IndicatorCode = 'PLN' | 'GAS' | 'BAP';
export type PortCode = 'USB' | 'LAN' | 'HDMI';
export type MissionTierId = 'gudang' | 'stasiun' | 'istana';
export type MazeDirection = 'up' | 'down' | 'left' | 'right';

export interface MissionConfig {
  id: MissionTierId;
  emoji: string;
  title: string;
  subtitle: string;
  moduleCount: 4 | 5 | 6;
  durationSec: number;
  hasNeedyValve: boolean;
  badge: string;
}

export const MISSION_CONFIGS: Record<MissionTierId, MissionConfig> = {
  gudang: {
    id: 'gudang',
    emoji: '🟢',
    title: 'Operasi Gudang',
    subtitle: '4 Modul klasik · Cocok buat pemanasan tim',
    moduleCount: 4,
    durationSec: 210,
    hasNeedyValve: false,
    badge: 'PEMULA · 03:30',
  },
  stasiun: {
    id: 'stasiun',
    emoji: '🟡',
    title: 'Operasi Stasiun',
    subtitle: '5 Modul taktis · Sandi, Memori, Morse & Labirin aktif',
    moduleCount: 5,
    durationSec: 240,
    hasNeedyValve: false,
    badge: 'TAKTIS · 04:00',
  },
  istana: {
    id: 'istana',
    emoji: '🔴',
    title: 'Operasi Istana',
    subtitle: '6 Modul penuh + 🚨 Katup Gas Rewel bikin panik!',
    moduleCount: 6,
    durationSec: 300,
    hasNeedyValve: true,
    badge: 'EKSTREM · 05:00',
  },
};

export const MISSION_ORDER: readonly MissionTierId[] = ['gudang', 'stasiun', 'istana'];

export interface BombEdgework {
  serialCode: string;
  serialHasVowel: boolean;
  serialLastDigit: number;
  serialLastDigitOdd: boolean;
  batteries: 1 | 2 | 3 | 4;
  indicators: Array<{
    code: IndicatorCode;
    lit: boolean;
  }>;
  ports: PortCode[];
}

// ============================================================================
// 1. CUSTOM SVG SYMBOLS (21 glyphs across 6 columns of 6 — NO text shown to Technician!)
// ============================================================================

export type SymbolId =
  | 'keris'
  | 'mata'
  | 'sabit'
  | 'gerhana'
  | 'spiral'
  | 'jangkar'
  | 'trisula'
  | 'candi'
  | 'topeng'
  | 'petir'
  | 'bintang6'
  | 'kunci'
  | 'mahkota'
  | 'padi'
  | 'perisai'
  | 'jaring'
  | 'tetes'
  | 'awan'
  | 'sayap'
  | 'pasir'
  | 'timbangan';

export interface SymbolItem {
  id: SymbolId;
  hintName: string;
}

export const SYMBOL_CATALOG: Record<SymbolId, SymbolItem> = {
  keris: { id: 'keris', hintName: 'Keris Berlekuk' },
  mata: { id: 'mata', hintName: 'Mata Segitiga' },
  sabit: { id: 'sabit', hintName: 'Bulan Sabit' },
  gerhana: { id: 'gerhana', hintName: 'Cincin Gerhana' },
  spiral: { id: 'spiral', hintName: 'Pusaran Spiral' },
  jangkar: { id: 'jangkar', hintName: 'Jangkar Kapal' },
  trisula: { id: 'trisula', hintName: 'Garpu Trisula' },
  candi: { id: 'candi', hintName: 'Gapura Candi' },
  topeng: { id: 'topeng', hintName: 'Topeng Dua Mata' },
  petir: { id: 'petir', hintName: 'Kilat Zigzag' },
  bintang6: { id: 'bintang6', hintName: 'Bintang Enam' },
  kunci: { id: 'kunci', hintName: 'Kunci Kuno' },
  mahkota: { id: 'mahkota', hintName: 'Mahkota Tiga Puncak' },
  padi: { id: 'padi', hintName: 'Tangkai Padi' },
  perisai: { id: 'perisai', hintName: 'Perisai Silang' },
  jaring: { id: 'jaring', hintName: 'Jaring Laba-laba' },
  tetes: { id: 'tetes', hintName: 'Tetesan Api' },
  awan: { id: 'awan', hintName: 'Awan Mendung' },
  sayap: { id: 'sayap', hintName: 'Sayap Garuda' },
  pasir: { id: 'pasir', hintName: 'Jam Pasir' },
  timbangan: { id: 'timbangan', hintName: 'Neraca Timbangan' },
};

export const SYMBOL_COLUMNS: ReadonlyArray<{
  label: string;
  ids: readonly SymbolId[];
}> = [
  { label: 'Kolom 1', ids: ['keris', 'mata', 'sabit', 'spiral', 'trisula', 'candi'] },
  { label: 'Kolom 2', ids: ['gerhana', 'keris', 'candi', 'jangkar', 'topeng', 'petir'] },
  { label: 'Kolom 3', ids: ['mahkota', 'mata', 'petir', 'bintang6', 'kunci', 'padi'] },
  { label: 'Kolom 4', ids: ['sayap', 'sabit', 'perisai', 'bintang6', 'topeng', 'jaring'] },
  { label: 'Kolom 5', ids: ['pasir', 'trisula', 'tetes', 'kunci', 'awan', 'timbangan'] },
  { label: 'Kolom 6', ids: ['perisai', 'gerhana', 'spiral', 'tetes', 'sayap', 'timbangan'] },
];

// ============================================================================
// 2. SIMON SINYAL TABLES
// ============================================================================

export const SIMON_MAPS: {
  withVowel: Record<0 | 1 | 2, Record<SimonColor, SimonColor>>;
  withoutVowel: Record<0 | 1 | 2, Record<SimonColor, SimonColor>>;
} = {
  withVowel: {
    0: { merah: 'biru', biru: 'merah', hijau: 'kuning', kuning: 'hijau' },
    1: { merah: 'kuning', biru: 'hijau', hijau: 'biru', kuning: 'merah' },
    2: { merah: 'hijau', biru: 'merah', hijau: 'kuning', kuning: 'biru' },
  },
  withoutVowel: {
    0: { merah: 'biru', biru: 'kuning', hijau: 'hijau', kuning: 'merah' },
    1: { merah: 'merah', biru: 'biru', hijau: 'kuning', kuning: 'hijau' },
    2: { merah: 'kuning', biru: 'hijau', hijau: 'biru', kuning: 'merah' },
  },
};

export const STRIP_RELEASE_DIGITS: Record<Exclude<BombColor, 'hijau'>, number> = {
  biru: 4,
  kuning: 5,
  merah: 7,
  putih: 1,
};

// ============================================================================
// 3. SAKLAR KODE TABLE
// ============================================================================

export const SAKLAR_BASE_TABLE: Record<SaklarCode, readonly [boolean, boolean, boolean, boolean]> = {
  A1: [true, false, true, false],
  B2: [false, true, true, false],
  C3: [true, true, false, true],
  D4: [false, false, true, true],
  E5: [true, false, false, true],
  F6: [false, true, false, true],
};

// ============================================================================
// 4. SANDI PUTAR (24 Indonesian 5-letter codewords)
// ============================================================================

export const PASSWORD_WORDS: readonly string[] = [
  'BADAI',
  'DARAT',
  'HUTAN',
  'JARUM',
  'KABEL',
  'KAPAL',
  'KAWAT',
  'KUNCI',
  'LAMPU',
  'MESIN',
  'PAGAR',
  'PANIK',
  'PECAH',
  'PINTU',
  'ROBOT',
  'ROKET',
  'SIAGA',
  'SINAR',
  'SUARA',
  'TANAH',
  'TANDA',
  'TARIK',
  'TEKAN',
  'WARNA',
];

// ============================================================================
// 5. SANDI MORSE (12 Indonesian short codewords + exact MHz frequencies)
// ============================================================================

export const MORSE_ALPHABET: Record<string, string> = {
  A: '.-',
  B: '-...',
  C: '-.-.',
  D: '-..',
  E: '.',
  F: '..-.',
  G: '--.',
  H: '....',
  I: '..',
  J: '.---',
  K: '-.-',
  L: '.-..',
  M: '--',
  N: '-.',
  O: '---',
  P: '.--.',
  Q: '--.-',
  R: '.-.',
  S: '...',
  T: '-',
  U: '..-',
  V: '...-',
  W: '.--',
  X: '-..-',
  Y: '-.--',
  Z: '--..',
};

export interface MorseEntry {
  word: string;
  freqKhz: number; // e.g., 3505 => 3.505 MHz
}

export const MORSE_ENTRIES: readonly MorseEntry[] = [
  { word: 'BOM', freqKhz: 3505 },
  { word: 'GAS', freqKhz: 3515 },
  { word: 'API', freqKhz: 3522 },
  { word: 'PLN', freqKhz: 3532 },
  { word: 'SOS', freqKhz: 3535 },
  { word: 'AMAN', freqKhz: 3542 },
  { word: 'ARUS', freqKhz: 3545 },
  { word: 'BESI', freqKhz: 3552 },
  { word: 'KODE', freqKhz: 3555 },
  { word: 'LUKA', freqKhz: 3565 },
  { word: 'MATA', freqKhz: 3575 },
  { word: 'PITA', freqKhz: 3592 },
];

export function formatFreqMhz(freqKhz: number): string {
  return `${(freqKhz / 1000).toFixed(3)} MHz`;
}

export function wordToMorseTokens(word: string): string[] {
  return word
    .toUpperCase()
    .split('')
    .map((ch) => MORSE_ALPHABET[ch] ?? '');
}

// ============================================================================
// 6. LABIRIN GELAP 6×6 (6 permanent hand-verified fully-connected mazes!)
// ============================================================================

export interface MazeCoord {
  x: number; // 0..5 (A..F)
  y: number; // 0..5 (1..6)
}

export interface MazeBlueprint {
  id: number;
  name: string;
  markers: [MazeCoord, MazeCoord];
  /**
   * Walls stored as undirected edge keys between adjacent cells:
   * - Horizontal wall between (x, y) and (x+1, y): "v:x,y" (vertical bar to the right of x,y)
   * - Vertical wall between (x, y) and (x, y+1): "h:x,y" (horizontal bar below x,y)
   */
  walls: readonly string[];
}

export const MAZE_BLUEPRINTS: readonly MazeBlueprint[] = [
  {
    id: 0,
    name: 'Peta Alfa',
    markers: [
      { x: 0, y: 1 },
      { x: 5, y: 2 },
    ],
    walls: [
      'v:4,0', 'h:0,0', 'h:1,0', 'h:2,0', 'h:3,0',
      'v:3,1', 'v:4,1', 'h:0,1', 'h:1,1', 'h:2,1',
      'v:3,2', 'h:1,2', 'h:2,2', 'h:4,2',
      'v:0,3', 'v:4,3', 'h:2,3', 'h:3,3', 'h:4,3',
      'v:0,4', 'v:1,4', 'v:3,4', 'h:1,4', 'h:5,4',
      'v:2,5',
    ],
  },
  {
    id: 1,
    name: 'Peta Bravo',
    markers: [
      { x: 1, y: 3 },
      { x: 4, y: 1 },
    ],
    walls: [
      'v:2,0', 'h:0,0', 'h:1,0', 'h:3,0', 'h:4,0',
      'v:2,1', 'v:4,1', 'h:1,1', 'h:2,1',
      'v:0,2', 'v:3,2', 'v:4,2', 'h:1,2', 'h:3,2',
      'v:0,3', 'v:2,3', 'v:3,3', 'h:2,3', 'h:4,3',
      'v:0,4', 'v:1,4', 'v:3,4', 'h:5,4',
      'v:1,5',
    ],
  },
  {
    id: 2,
    name: 'Peta Charlie',
    markers: [
      { x: 3, y: 3 },
      { x: 5, y: 3 },
    ],
    walls: [
      'v:3,0', 'h:0,0', 'h:1,0', 'h:2,0',
      'v:0,1', 'v:3,1', 'v:4,1', 'h:2,1', 'h:3,1', 'h:4,1',
      'v:0,2', 'v:1,2', 'v:2,2', 'h:5,2',
      'v:0,3', 'v:2,3', 'v:3,3', 'h:1,3', 'h:3,3', 'h:4,3',
      'v:1,4', 'v:2,4', 'v:4,4',
      'v:0,5', 'v:3,5',
    ],
  },
  {
    id: 3,
    name: 'Peta Delta',
    markers: [
      { x: 0, y: 0 },
      { x: 0, y: 3 },
    ],
    walls: [
      'v:2,0', 'h:0,0', 'h:1,0', 'h:4,0',
      'v:1,1', 'v:3,1', 'v:4,1', 'h:1,1', 'h:2,1', 'h:3,1',
      'v:0,2', 'v:3,2', 'h:2,2', 'h:5,2',
      'v:0,3', 'v:1,3', 'v:2,3', 'v:4,3', 'h:3,3', 'h:4,3',
      'v:1,4', 'h:1,4', 'h:2,4', 'h:3,4', 'h:4,4',
    ],
  },
  {
    id: 4,
    name: 'Peta Echo',
    markers: [
      { x: 3, y: 5 },
      { x: 4, y: 2 },
    ],
    walls: [
      'v:3,0', 'h:0,0', 'h:1,0', 'h:2,0',
      'v:2,1', 'v:4,1', 'h:0,1', 'h:1,1', 'h:3,1', 'h:4,1',
      'v:2,2', 'v:4,2', 'h:1,2', 'h:3,2',
      'v:1,3', 'v:2,3', 'v:4,3', 'h:0,3', 'h:4,3',
      'v:1,4', 'v:3,4', 'h:1,4', 'h:2,4', 'h:3,4', 'h:5,4',
    ],
  },
  {
    id: 5,
    name: 'Peta Foxtrot',
    markers: [
      { x: 2, y: 4 },
      { x: 4, y: 0 },
    ],
    walls: [
      'h:0,0', 'h:1,0', 'h:2,0', 'h:3,0', 'h:4,0',
      'v:1,1', 'v:4,1', 'h:3,1', 'h:4,1',
      'v:0,2', 'v:2,2', 'h:1,2', 'h:4,2', 'h:5,2',
      'v:0,3', 'v:1,3', 'v:2,3', 'v:3,3', 'h:4,3',
      'v:0,4', 'v:2,4', 'v:3,4', 'h:1,4', 'h:2,4',
      'v:4,5',
    ],
  },
];

export function hasMazeWall(
  maze: MazeBlueprint,
  x: number,
  y: number,
  dir: MazeDirection,
): boolean {
  if (dir === 'left') {
    if (x <= 0) return true;
    return maze.walls.includes(`v:${x - 1},${y}`);
  }
  if (dir === 'right') {
    if (x >= 5) return true;
    return maze.walls.includes(`v:${x},${y}`);
  }
  if (dir === 'up') {
    if (y <= 0) return true;
    return maze.walls.includes(`h:${x},${y - 1}`);
  }
  if (y >= 5) return true;
  return maze.walls.includes(`h:${x},${y}`);
}

export function findShortestMazePath(
  mazeId: number,
  start: MazeCoord,
  goal: MazeCoord,
): MazeDirection[] {
  const maze = MAZE_BLUEPRINTS[mazeId];
  if (!maze) return [];
  if (start.x === goal.x && start.y === goal.y) return [];

  const queue: Array<{ x: number; y: number; path: MazeDirection[] }> = [
    { x: start.x, y: start.y, path: [] },
  ];
  const visited = new Set<string>([`${start.x},${start.y}`]);
  const dirs: Array<{ dir: MazeDirection; dx: number; dy: number }> = [
    { dir: 'up', dx: 0, dy: -1 },
    { dir: 'down', dx: 0, dy: 1 },
    { dir: 'left', dx: -1, dy: 0 },
    { dir: 'right', dx: 1, dy: 0 },
  ];

  while (queue.length > 0) {
    const cur = queue.shift()!;
    for (const { dir, dx, dy } of dirs) {
      if (hasMazeWall(maze, cur.x, cur.y, dir)) continue;
      const nx = cur.x + dx;
      const ny = cur.y + dy;
      const key = `${nx},${ny}`;
      if (visited.has(key)) continue;
      const nextPath = [...cur.path, dir];
      if (nx === goal.x && ny === goal.y) return nextPath;
      visited.add(key);
      queue.push({ x: nx, y: ny, path: nextPath });
    }
  }
  return [];
}

// ============================================================================
// 7. MODULE STATE INTERFACES (8 Solveable Modules + 1 Needy Valve)
// ============================================================================

export interface KabelModuleState {
  id: string;
  kind: 'kabel';
  title: string;
  solved: boolean;
  wires: BombColor[];
  cutIndices: number[];
}

export interface TombolModuleState {
  id: string;
  kind: 'tombol';
  title: string;
  solved: boolean;
  color: Exclude<BombColor, 'hijau'>;
  label: ButtonLabel;
  stripColor: Exclude<BombColor, 'hijau'>;
  isHolding: boolean;
}

export interface SimbolModuleState {
  id: string;
  kind: 'simbol';
  title: string;
  solved: boolean;
  columnIndex: number;
  displayedIds: SymbolId[];
  /** NEVER leaked to client! */
  secretOrder: SymbolId[];
  pressedIds: SymbolId[];
}

export interface SimonModuleState {
  id: string;
  kind: 'simon';
  title: string;
  solved: boolean;
  sequence: SimonColor[];
  stage: 1 | 2 | 3;
  progress: number;
}

export interface SaklarModuleState {
  id: string;
  kind: 'saklar';
  title: string;
  solved: boolean;
  code: SaklarCode;
  switches: [boolean, boolean, boolean, boolean];
}

export interface MemoryStageRecord {
  position: number; // 0..3
  label: number; // 1..4
}

export interface MemoryModuleState {
  id: string;
  kind: 'memori';
  title: string;
  solved: boolean;
  /** 1..5 */
  stage: 1 | 2 | 3 | 4 | 5;
  /** Big display digit 1..4 for current stage */
  display: 1 | 2 | 3 | 4;
  /** Shuffled button labels [1..4] for current stage */
  buttons: [number, number, number, number];
  /** Pre-generated stages 1..5 so replays & resets are 100% deterministic */
  stagePlan: Array<{ display: 1 | 2 | 3 | 4; buttons: [number, number, number, number] }>;
  /** Recorded player presses for stages 1..(stage-1) */
  history: MemoryStageRecord[];
}

export interface SandiModuleState {
  id: string;
  kind: 'sandi';
  title: string;
  solved: boolean;
  /** Secret 5-letter target word — NEVER leaked to client! */
  targetWord: string;
  /** 5 columns of 6 candidate letters each */
  columns: [string[], string[], string[], string[], string[]];
  /** Current dial index (0..5) for each of the 5 reels */
  indices: [number, number, number, number, number];
}

export interface LabirinModuleState {
  id: string;
  kind: 'labirin';
  title: string;
  solved: boolean;
  mazeId: number;
  markers: [MazeCoord, MazeCoord];
  playerPos: MazeCoord;
  goalPos: MazeCoord;
}

export interface MorseModuleState {
  id: string;
  kind: 'morse';
  title: string;
  solved: boolean;
  /** Secret Indonesian codeword — NEVER leaked directly to Technician! */
  secretWord: string;
  /** Morse code token array for blinking lamp, e.g. ['-...','---','--'] */
  morseTokens: string[];
  targetFreqKhz: number;
  selectedFreqIndex: number;
}

export type BombModuleState =
  | KabelModuleState
  | TombolModuleState
  | SimbolModuleState
  | SimonModuleState
  | SaklarModuleState
  | MemoryModuleState
  | SandiModuleState
  | LabirinModuleState
  | MorseModuleState;

export type BombModuleKind = BombModuleState['kind'];

export interface NeedyValveState {
  enabled: boolean;
  active: boolean;
  prompt: 'BUANG GAS?' | 'TAHAN KATUP?';
  expectedAnswer: 'ya' | 'tidak';
  /** Pressure builds 0 -> 100 across bomb actions; at 100 triggers strike! */
  pressure: number;
  cycleCount: number;
}

// ============================================================================
// 8. PURE AUTHORITATIVE SOLVERS (shared with tests & Bot Expert radio hint)
// ============================================================================

export function isIndicatorLit(edgework: BombEdgework, code: IndicatorCode): boolean {
  return edgework.indicators.some((i) => i.code === code && i.lit);
}

export function hasPort(edgework: BombEdgework, port: PortCode): boolean {
  return edgework.ports.includes(port);
}

export function solveKabelTargetIndex(wires: readonly BombColor[], edgework: BombEdgework): number {
  const count = (c: BombColor) => wires.filter((w) => w === c).length;
  const lastIndexOf = (c: BombColor) => {
    for (let i = wires.length - 1; i >= 0; i -= 1) {
      if (wires[i] === c) return i;
    }
    return -1;
  };

  if (wires.length === 3) {
    if (count('merah') === 0) return 1;
    if (wires[2] === 'putih') return 2;
    if (count('biru') > 1) return lastIndexOf('biru');
    return 2;
  }

  if (wires.length === 4) {
    if (count('merah') > 1 && edgework.serialLastDigitOdd) {
      return lastIndexOf('merah');
    }
    if (wires[3] === 'kuning' && count('merah') === 0) {
      return 0;
    }
    if (count('biru') === 1) {
      return 0;
    }
    if (count('kuning') > 1) {
      return 3;
    }
    return 1;
  }

  if (wires.length === 5) {
    if (wires[4] === 'hijau' && edgework.serialLastDigitOdd) {
      return 3;
    }
    if (count('merah') === 1 && count('kuning') > 1) {
      return 0;
    }
    if (count('hijau') === 0) {
      return 1;
    }
    if (count('putih') > 1 && edgework.batteries >= 2) {
      return 4;
    }
    return 2;
  }

  // 6 wires
  if (count('kuning') === 0 && edgework.serialLastDigitOdd) {
    return 2;
  }
  if (count('kuning') === 1 && count('putih') > 1) {
    return 3;
  }
  if (count('merah') === 0 && hasPort(edgework, 'LAN')) {
    return 5;
  }
  if (count('biru') >= 2) {
    return lastIndexOf('biru');
  }
  return 3;
}

export function solveTombolStrategy(
  mod: Pick<TombolModuleState, 'color' | 'label' | 'stripColor'>,
  edgework: BombEdgework,
): { mode: 'tap' } | { mode: 'hold'; releaseDigit: number } {
  const plnLit = isIndicatorLit(edgework, 'PLN');
  const gasLit = isIndicatorLit(edgework, 'GAS');
  const bapLit = isIndicatorLit(edgework, 'BAP');

  let shouldHold = true;
  if (mod.color === 'biru' && mod.label === 'BATAL') {
    shouldHold = true;
  } else if (edgework.batteries >= 2 && mod.label === 'LEDAK') {
    shouldHold = false;
  } else if (mod.color === 'putih' && plnLit) {
    shouldHold = true;
  } else if (edgework.batteries >= 3 && (gasLit || bapLit)) {
    shouldHold = false;
  } else if (mod.color === 'merah' && mod.label === 'TAHAN') {
    shouldHold = false;
  } else {
    shouldHold = true;
  }

  if (!shouldHold) {
    return { mode: 'tap' };
  }
  return { mode: 'hold', releaseDigit: STRIP_RELEASE_DIGITS[mod.stripColor] };
}

export function solveSimonColor(
  flashColor: SimonColor,
  edgework: BombEdgework,
  strikes: number,
): SimonColor {
  const clampedStrikes = Math.min(2, Math.max(0, strikes)) as 0 | 1 | 2;
  const table = edgework.serialHasVowel ? SIMON_MAPS.withVowel : SIMON_MAPS.withoutVowel;
  return table[clampedStrikes][flashColor];
}

export function solveSaklarPattern(
  code: SaklarCode,
  edgework: BombEdgework,
): [boolean, boolean, boolean, boolean] {
  const base = [...SAKLAR_BASE_TABLE[code]] as [boolean, boolean, boolean, boolean];
  if (isIndicatorLit(edgework, 'GAS')) {
    return [!base[0], !base[1], !base[2], !base[3]];
  }
  if (hasPort(edgework, 'USB') && edgework.batteries >= 2) {
    return [base[3], base[2], base[1], base[0]];
  }
  if (edgework.batteries >= 2) {
    return [!base[0], base[1], base[2], !base[3]];
  }
  return base;
}

/**
 * Pure authoritative solver for Memori 5 Tahap.
 * Returns the exact target button position (0..3) for the current stage.
 */
export function solveMemoryTargetPosition(
  stage: 1 | 2 | 3 | 4 | 5,
  display: 1 | 2 | 3 | 4,
  buttons: readonly [number, number, number, number],
  history: readonly MemoryStageRecord[],
): number {
  const posOfLabel = (lbl: number) => Math.max(0, buttons.indexOf(lbl));

  switch (stage) {
    case 1: {
      if (display === 1) return 1; // posisi ke-2
      if (display === 2) return 1; // posisi ke-2
      if (display === 3) return 2; // posisi ke-3
      return 3; // posisi ke-4
    }
    case 2: {
      if (display === 1) return posOfLabel(4);
      if (display === 2) return history[0]?.position ?? 0;
      if (display === 3) return 0; // posisi ke-1
      return history[0]?.position ?? 0;
    }
    case 3: {
      if (display === 1) return posOfLabel(history[1]?.label ?? 1);
      if (display === 2) return posOfLabel(history[0]?.label ?? 1);
      if (display === 3) return 2; // posisi ke-3
      return posOfLabel(4);
    }
    case 4: {
      if (display === 1) return history[0]?.position ?? 0;
      if (display === 2) return 0; // posisi ke-1
      if (display === 3) return history[1]?.position ?? 0;
      return history[1]?.position ?? 0;
    }
    case 5: {
      if (display === 1) return posOfLabel(history[0]?.label ?? 1);
      if (display === 2) return posOfLabel(history[1]?.label ?? 1);
      if (display === 3) return posOfLabel(history[3]?.label ?? 1);
      return posOfLabel(history[2]?.label ?? 1);
    }
  }
}

export function solvePasswordFromColumns(
  columns: readonly [string[], string[], string[], string[], string[]],
): string | null {
  for (const word of PASSWORD_WORDS) {
    let ok = true;
    for (let i = 0; i < 5; i += 1) {
      if (!columns[i]!.includes(word[i]!)) {
        ok = false;
        break;
      }
    }
    if (ok) return word;
  }
  return null;
}

// ============================================================================
// 9. GENERATORS (100% deterministic from PureRng)
// ============================================================================

export function generateEdgework(rng: PureRng): BombEdgework {
  const consonants = ['B', 'C', 'D', 'F', 'G', 'H', 'K', 'M', 'N', 'P', 'R', 'S', 'T', 'V', 'Z'];
  const vowels = ['A', 'E', 'I', 'O', 'U'];
  const wantVowel = rng.next() < 0.55;
  const c1 = wantVowel ? rng.pick(vowels) : rng.pick(consonants);
  const d1 = rng.int(1, 9);
  const c2 = rng.pick(consonants);
  const lastDigit = rng.int(0, 9);
  const serialCode = `RM-${c1}${d1}${c2}${lastDigit}`;

  const batteries = rng.int(1, 4) as 1 | 2 | 3 | 4;
  const indicators: BombEdgework['indicators'] = [
    { code: 'PLN', lit: rng.next() < 0.5 },
    { code: 'GAS', lit: rng.next() < 0.42 },
    { code: 'BAP', lit: rng.next() < 0.35 },
  ];

  const allPorts: PortCode[] = ['USB', 'LAN', 'HDMI'];
  const ports = allPorts.filter(() => rng.next() < 0.55);
  if (ports.length === 0) {
    ports.push(rng.pick(allPorts));
  }

  return {
    serialCode,
    serialHasVowel: wantVowel,
    serialLastDigit: lastDigit,
    serialLastDigitOdd: lastDigit % 2 === 1,
    batteries,
    indicators,
    ports,
  };
}

function generateSandiModule(rng: PureRng): SandiModuleState {
  const alphabet = 'ABDEGHIKLMNOPRSTUW'.split('');
  const targetWord = rng.pick(PASSWORD_WORDS);

  // Build 5 columns of 6 distinct letters each such that ONLY targetWord matches PASSWORD_WORDS
  let columns: [string[], string[], string[], string[], string[]] = [[], [], [], [], []];
  for (let attempt = 0; attempt < 40; attempt += 1) {
    const candidateCols: string[][] = [];
    for (let i = 0; i < 5; i += 1) {
      const targetChar = targetWord[i]!;
      const pool = rng.shuffle(alphabet.filter((ch) => ch !== targetChar)).slice(0, 5);
      candidateCols.push(rng.shuffle([targetChar, ...pool]));
    }
    const matches = PASSWORD_WORDS.filter((w) =>
      w.split('').every((ch, idx) => candidateCols[idx]!.includes(ch)),
    );
    if (matches.length === 1 && matches[0] === targetWord) {
      columns = candidateCols as [string[], string[], string[], string[], string[]];
      break;
    }
  }

  // Fallback guarantee if all 40 random draws collided: tighten distractors using rare letters
  if (columns[0].length === 0) {
    const rare = ['Q', 'V', 'X', 'Y', 'Z'];
    columns = Array.from({ length: 5 }, (_, i) => rng.shuffle([targetWord[i]!, ...rare])) as [
      string[],
      string[],
      string[],
      string[],
      string[],
    ];
  }

  // Start each reel NOT already aligned with the exact solution
  const indices = columns.map((col, i) => {
    const startIdx = rng.int(0, col.length - 1);
    if (i === 0 && col[startIdx] === targetWord[0]) {
      return (startIdx + 1) % col.length;
    }
    return startIdx;
  }) as [number, number, number, number, number];

  return {
    id: 'mod-sandi',
    kind: 'sandi',
    title: 'Sandi Putar',
    solved: false,
    targetWord,
    columns,
    indices,
  };
}

function generateMemoryModule(rng: PureRng): MemoryModuleState {
  const stagePlan = Array.from({ length: 5 }, () => ({
    display: rng.int(1, 4) as 1 | 2 | 3 | 4,
    buttons: rng.shuffle([1, 2, 3, 4]) as [number, number, number, number],
  }));

  return {
    id: 'mod-memori',
    kind: 'memori',
    title: 'Memori 5 Tahap',
    solved: false,
    stage: 1,
    display: stagePlan[0]!.display,
    buttons: [...stagePlan[0]!.buttons] as [number, number, number, number],
    stagePlan,
    history: [],
  };
}

function generateLabirinModule(rng: PureRng): LabirinModuleState {
  const maze = rng.pick(MAZE_BLUEPRINTS);
  let start: MazeCoord = { x: rng.int(0, 5), y: rng.int(0, 5) };
  let goal: MazeCoord = { x: rng.int(0, 5), y: rng.int(0, 5) };

  // Pick a start & goal with Manhattan distance >= 4 and valid BFS path of 4..10 steps
  for (let attempt = 0; attempt < 30; attempt += 1) {
    const sx = rng.int(0, 5);
    const sy = rng.int(0, 5);
    const gx = rng.int(0, 5);
    const gy = rng.int(0, 5);
    const dist = Math.abs(sx - gx) + Math.abs(sy - gy);
    if (dist < 3) continue;
    const path = findShortestMazePath(maze.id, { x: sx, y: sy }, { x: gx, y: gy });
    if (path.length >= 4 && path.length <= 12) {
      start = { x: sx, y: sy };
      goal = { x: gx, y: gy };
      break;
    }
  }
  if (start.x === goal.x && start.y === goal.y) {
    start = { x: 0, y: 0 };
    goal = { x: 5, y: 5 };
  }

  return {
    id: 'mod-labirin',
    kind: 'labirin',
    title: 'Labirin Gelap',
    solved: false,
    mazeId: maze.id,
    markers: [
      { ...maze.markers[0] },
      { ...maze.markers[1] },
    ],
    playerPos: start,
    goalPos: goal,
  };
}

function generateMorseModule(rng: PureRng): MorseModuleState {
  const entry = rng.pick(MORSE_ENTRIES);
  const targetIdx = MORSE_ENTRIES.findIndex((e) => e.freqKhz === entry.freqKhz);
  let startIdx = rng.int(0, MORSE_ENTRIES.length - 1);
  if (startIdx === targetIdx) {
    startIdx = (startIdx + 1) % MORSE_ENTRIES.length;
  }
  return {
    id: 'mod-morse',
    kind: 'morse',
    title: 'Sandi Morse',
    solved: false,
    secretWord: entry.word,
    morseTokens: wordToMorseTokens(entry.word),
    targetFreqKhz: entry.freqKhz,
    selectedFreqIndex: startIdx,
  };
}

export function generateBombModules(
  rng: PureRng,
  mission: MissionTierId = 'stasiun',
): BombModuleState[] {
  const cfg = MISSION_CONFIGS[mission];

  const wireColors: BombColor[] = ['merah', 'biru', 'kuning', 'hijau', 'putih'];
  const wireCountOptions = mission === 'gudang' ? [4, 5] : [3, 4, 5, 6];
  const wireCount = rng.pick(wireCountOptions);
  const wires: BombColor[] = Array.from({ length: wireCount }, () => rng.pick(wireColors));

  const kabel: KabelModuleState = {
    id: 'mod-kabel',
    kind: 'kabel',
    title: 'Kabel Berwarna',
    solved: false,
    wires,
    cutIndices: [],
  };

  const btnColors: Array<Exclude<BombColor, 'hijau'>> = ['merah', 'biru', 'kuning', 'putih'];
  const btnLabels: ButtonLabel[] = ['TEKAN', 'TAHAN', 'LEDAK', 'BATAL'];
  const tombol: TombolModuleState = {
    id: 'mod-tombol',
    kind: 'tombol',
    title: 'Tombol Raksasa',
    solved: false,
    color: rng.pick(btnColors),
    label: rng.pick(btnLabels),
    stripColor: rng.pick(btnColors),
    isHolding: false,
  };

  const columnIndex = rng.int(0, SYMBOL_COLUMNS.length - 1);
  const colIds = SYMBOL_COLUMNS[columnIndex]!.ids;
  const chosenSet = new Set(rng.shuffle(colIds).slice(0, 4));
  const secretOrder = colIds.filter((id) => chosenSet.has(id));
  const displayedIds = rng.shuffle(secretOrder);

  const simbol: SimbolModuleState = {
    id: 'mod-simbol',
    kind: 'simbol',
    title: 'Papan Simbol',
    solved: false,
    columnIndex,
    displayedIds,
    secretOrder,
    pressedIds: [],
  };

  const simonColors: SimonColor[] = ['merah', 'biru', 'hijau', 'kuning'];
  const simon: SimonModuleState = {
    id: 'mod-simon',
    kind: 'simon',
    title: 'Simon Sinyal',
    solved: false,
    sequence: Array.from({ length: 4 }, () => rng.pick(simonColors)),
    stage: 1,
    progress: 0,
  };

  const saklarCodes: SaklarCode[] = ['A1', 'B2', 'C3', 'D4', 'E5', 'F6'];
  const saklar: SaklarModuleState = {
    id: 'mod-saklar',
    kind: 'saklar',
    title: 'Saklar Kode',
    solved: false,
    code: rng.pick(saklarCodes),
    switches: [false, false, false, false],
  };

  const memori = generateMemoryModule(rng);
  const sandi = generateSandiModule(rng);
  const labirin = generateLabirinModule(rng);
  const morse = generateMorseModule(rng);

  if (cfg.moduleCount === 4) {
    // Gudang (4 modules): Kabel + Tombol + Simbol + 1 of (Sandi, Saklar, Simon)
    const extra = rng.pick<BombModuleState>([sandi, saklar, simon]);
    return rng.shuffle<BombModuleState>([kabel, tombol, simbol, extra]);
  }

  if (cfg.moduleCount === 5) {
    // Stasiun (5 modules): Kabel + Tombol + 1 classic (Simbol/Saklar/Simon) + 2 tactical (Sandi/Memori/Labirin/Morse)
    const classic = rng.pick<BombModuleState>([simbol, saklar, simon]);
    const tactical = rng.shuffle<BombModuleState>([sandi, memori, labirin, morse]).slice(0, 2);
    return rng.shuffle<BombModuleState>([kabel, tombol, classic, ...tactical]);
  }

  // Istana (6 modules): Kabel + Tombol + Simbol + 3 from (Memori, Sandi, Labirin, Morse, Simon, Saklar)
  const pool = rng
    .shuffle<BombModuleState>([memori, sandi, labirin, morse, simon, saklar])
    .slice(0, 3);
  return rng.shuffle<BombModuleState>([kabel, tombol, simbol, ...pool]);
}

export function createInitialNeedyValve(
  rng: PureRng,
  enabled: boolean,
): NeedyValveState {
  const wantVent = rng.next() < 0.65;
  return {
    enabled,
    active: enabled,
    prompt: wantVent ? 'BUANG GAS?' : 'TAHAN KATUP?',
    expectedAnswer: wantVent ? 'ya' : 'tidak',
    pressure: enabled ? 20 : 0,
    cycleCount: 0,
  };
}

// ============================================================================
// 10. BOT EXPERT HINT BUILDER (all 8 modules + Needy Valve)
// ============================================================================

export function buildBotExpertHint(
  mod: BombModuleState,
  edgework: BombEdgework,
  strikes: number,
): string {
  switch (mod.kind) {
    case 'kabel': {
      const idx = solveKabelTargetIndex(mod.wires, edgework);
      return `📖 [Manual Kabel] ${mod.wires.length} kabel (Seri ${edgework.serialCode}): POTONG KABEL KE-${idx + 1} (${mod.wires[idx]!.toUpperCase()})!`;
    }
    case 'tombol': {
      const strat = solveTombolStrategy(mod, edgework);
      if (strat.mode === 'tap') {
        return `📖 [Manual Tombol] Tombol ${mod.color.toUpperCase()} "${mod.label}": KETUK CEPAT & LANGSUNG LEPAS!`;
      }
      return mod.isHolding
        ? `📖 [Manual Tombol] Strip ${mod.stripColor.toUpperCase()} → LEPAS SAAT JAM BOM ADA ANGKA [${strat.releaseDigit}]!`
        : `📖 [Manual Tombol] TAHAN tombol dulu jangan dilepas, cek warna strip lampunya!`;
    }
    case 'simbol': {
      const nextId = mod.secretOrder[mod.pressedIds.length];
      const nextSym = nextId ? SYMBOL_CATALOG[nextId] : null;
      const colName = SYMBOL_COLUMNS[mod.columnIndex]?.label ?? 'Manual';
      return nextSym
        ? `📖 [Manual Simbol · ${colName}] Tekan bentuk "${nextSym.hintName}" berikutnya (${mod.pressedIds.length + 1}/4)!`
        : `📖 [Manual Simbol] Semua simbol selesai!`;
    }
    case 'simon': {
      const stepLen = mod.stage + 1;
      const expected = mod.sequence
        .slice(0, stepLen)
        .map((c) => solveSimonColor(c, edgework, strikes).toUpperCase());
      return `📖 [Manual Simon · Tahap ${mod.stage}] Urutan tekan (${edgework.serialHasVowel ? 'Seri Vokal' : 'Non-Vokal'}, ${strikes} strike): ${expected.join(' → ')}`;
    }
    case 'saklar': {
      const pattern = solveSaklarPattern(mod.code, edgework);
      const text = pattern.map((v, i) => `S${i + 1}:${v ? 'ON' : 'OFF'}`).join(' · ');
      return `📖 [Manual Saklar · Kode ${mod.code}] Atur ke ${text}, lalu KUNCI!`;
    }
    case 'memori': {
      const pos = solveMemoryTargetPosition(mod.stage, mod.display, mod.buttons, mod.history);
      const lbl = mod.buttons[pos];
      return `📖 [Manual Memori · Tahap ${mod.stage}/5] Layar "${mod.display}" → tekan POSISI KE-${pos + 1} (angka ${lbl})!`;
    }
    case 'sandi': {
      return `📖 [Manual Sandi Putar] Kata sandi 5 huruf yang cocok di roda kamu: "${mod.targetWord}" — putar lalu tekan VERIFIKASI!`;
    }
    case 'labirin': {
      const path = findShortestMazePath(mod.mazeId, mod.playerPos, mod.goalPos);
      const arrowMap: Record<MazeDirection, string> = {
        up: '▲ Atas',
        down: '▼ Bawah',
        left: '◄ Kiri',
        right: '► Kanan',
      };
      const nextSteps = path.slice(0, 3).map((d) => arrowMap[d]).join(' → ');
      const mapName = MAZE_BLUEPRINTS[mod.mazeId]?.name ?? 'Peta';
      return `📖 [Manual Labirin · ${mapName}] Jalur aman 3 langkah ke depan: ${nextSteps || 'Sudah sampai!'}!`;
    }
    case 'morse': {
      return `📖 [Manual Morse] Sinyal berkedip mengeja "${mod.secretWord}" → putar dial ke ${formatFreqMhz(mod.targetFreqKhz)} lalu tekan TX!`;
    }
  }
}

export interface ManualSection {
  kind: BombModuleKind | 'rewel';
  emoji: string;
  shortTitle: string;
  title: string;
  summary: string;
}

export const MANUAL_SECTIONS: readonly ManualSection[] = [
  {
    kind: 'kabel',
    emoji: '✂️',
    shortTitle: 'Kabel',
    title: 'Kabel Berwarna (3–6 Kabel)',
    summary: 'Aturan potong kabel berdasarkan jumlah kabel, warna, Port LAN, Baterai, dan angka terakhir Nomor Seri.',
  },
  {
    kind: 'tombol',
    emoji: '🔴',
    shortTitle: 'Tombol',
    title: 'Tombol Raksasa & Strip Jam',
    summary: 'Tentukan Ketuk Cepat atau Tahan, lalu baca warna Strip untuk lepas tepat saat jam bom menampilkan angka target.',
  },
  {
    kind: 'simbol',
    emoji: '🔣',
    shortTitle: 'Simbol',
    title: 'Papan Simbol Nusantara (6 Kolom)',
    summary: 'Cocokkan 4 gambar simbol tanpa teks dari deskripsi Teknisi ke 1 kolom, tekan dari atas ke bawah.',
  },
  {
    kind: 'memori',
    emoji: '🧠',
    shortTitle: 'Memori',
    title: 'Memori 5 Tahap',
    summary: 'Catat POSISI dan LABEL tombol setiap tahap! Aturan tahap 2–5 merujuk ke tahap sebelumnya.',
  },
  {
    kind: 'sandi',
    emoji: '🔐',
    shortTitle: 'Sandi',
    title: 'Sandi Putar 5 Huruf',
    summary: 'Cocokkan huruf-huruf roda Teknisi dengan 24 kata sandi Indonesia 5 huruf.',
  },
  {
    kind: 'labirin',
    emoji: '🗺️',
    shortTitle: 'Labirin',
    title: 'Labirin Gelap 6×6',
    summary: 'Identifikasi 1 dari 6 peta lewat 2 lingkaran hijau, lalu pandu titik putih menuju segitiga merah tanpa nabrak tembok.',
  },
  {
    kind: 'morse',
    emoji: '📡',
    shortTitle: 'Morse',
    title: 'Sandi Morse & Frekuensi MHz',
    summary: 'Terjemahkan kedipan titik-garis menjadi kata pendek, lalu sebutkan frekuensi MHz yang tepat.',
  },
  {
    kind: 'simon',
    emoji: '⚡',
    shortTitle: 'Simon',
    title: 'Simon Sinyal',
    summary: 'Terjemahkan urutan lampu & nada berdasarkan vokal Nomor Seri dan jumlah Strike.',
  },
  {
    kind: 'saklar',
    emoji: '🎛️',
    shortTitle: 'Saklar',
    title: 'Saklar Kode',
    summary: 'Cocokkan kode S1–S4 dan terapkan pembalikan/pencerminan dari indikator GAS, Port USB, & Baterai.',
  },
  {
    kind: 'rewel',
    emoji: '🚨',
    shortTitle: 'Rewel',
    title: 'Modul Rewel: Katup Gas',
    summary: 'Khusus Operasi Istana: instruksi darurat menangani alarm Katup Tekanan sebelum 100%.',
  },
];
