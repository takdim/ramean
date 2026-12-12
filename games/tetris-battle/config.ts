export type TetrisModeId = 'royale' | 'blitz' | 'kilat';

export interface TetrisModeMeta {
  id: TetrisModeId;
  name: string;
  badge: string;
  description: string;
  durationSec: number;
  allowRespawn: boolean;
  startLevel: number;
  attackBonus: number;
}

export const TETRIS_MODES: Record<TetrisModeId, TetrisModeMeta> = {
  royale: {
    id: 'royale',
    name: 'Battle Royale',
    badge: '⚔️ Battle Royale',
    description:
      'Bertahan hidup terakhir menang! Setiap KO lawan beri lencana 💀 KO (+25% daya serang sampah)!',
    durationSec: 180,
    allowRespawn: false,
    startLevel: 1,
    attackBonus: 0,
  },
  blitz: {
    id: 'blitz',
    name: 'Blitz 2 Menit',
    badge: '⏱️ Blitz 2 Menit',
    description:
      'Waktu 120 detik! Tumpukan penuh langsung respawn dengan penalti poin & lawan dapat KO. Kejar skor + KO tertinggi!',
    durationSec: 120,
    allowRespawn: true,
    startLevel: 2,
    attackBonus: 0,
  },
  kilat: {
    id: 'kilat',
    name: 'Mode Kilat',
    badge: '⚡ Mode Kilat',
    description:
      'Gravitasi langsung ngebut + serangan baris sampah lebih pedas buat adu refleks!',
    durationSec: 150,
    allowRespawn: false,
    startLevel: 6,
    attackBonus: 1,
  },
};

export type TetrisThemeId = 'neon_arcade' | 'cyber_tokyo' | 'retro_sunset';

export interface TetrisThemeMeta {
  id: TetrisThemeId;
  name: string;
  badge: string;
  description: string;
  palette: {
    skyTop: string;
    skyBottom: string;
    fogColor: number;
    ambientColor: number;
    ambientIntensity: number;
    keyLightColor: number;
    rimLightColor: number;
    floorColor: number;
    gridLineColor: number;
    accentPrimary: number;
    accentSecondary: number;
    boardBgColor: string;
    boardGridColor: string;
  };
}

export const TETRIS_THEMES: Record<TetrisThemeId, TetrisThemeMeta> = {
  neon_arcade: {
    id: 'neon_arcade',
    name: 'Neon Arcade',
    badge: '🕹️ Neon Arcade',
    description: 'Panggung arena neon ungu-cyan berkilau dengan lantai grid laser!',
    palette: {
      skyTop: '#0D0826',
      skyBottom: '#1F1147',
      fogColor: 0x130b30,
      ambientColor: 0x9b8cff,
      ambientIntensity: 0.72,
      keyLightColor: 0xffffff,
      rimLightColor: 0x00f5d4,
      floorColor: 0x100826,
      gridLineColor: 0xa855f7,
      accentPrimary: 0x00f5d4,
      accentSecondary: 0xf72585,
      boardBgColor: '#0B091A',
      boardGridColor: 'rgba(168, 85, 247, 0.22)',
    },
  },
  cyber_tokyo: {
    id: 'cyber_tokyo',
    name: 'Cyber Tokyo',
    badge: '🌃 Cyber Tokyo',
    description: 'Atap gedung Tokyo malam hari penuh menara hologram cyan & merah jambu!',
    palette: {
      skyTop: '#061322',
      skyBottom: '#12263A',
      fogColor: 0x0a1929,
      ambientColor: 0x7dd3fc,
      ambientIntensity: 0.74,
      keyLightColor: 0xe0f2fe,
      rimLightColor: 0xff2a85,
      floorColor: 0x091524,
      gridLineColor: 0x06b6d4,
      accentPrimary: 0x38bdf8,
      accentSecondary: 0xff2a85,
      boardBgColor: '#07111C',
      boardGridColor: 'rgba(56, 189, 248, 0.22)',
    },
  },
  retro_sunset: {
    id: 'retro_sunset',
    name: 'Retro Sunset',
    badge: '🌅 Retro Sunset',
    description: 'Langit senja synthwave dengan matahari neon raksasa & grid jingga emas!',
    palette: {
      skyTop: '#1A0B2E',
      skyBottom: '#591C4A',
      fogColor: 0x2d1038,
      ambientColor: 0xffb4a2,
      ambientIntensity: 0.78,
      keyLightColor: 0xfff1d0,
      rimLightColor: 0xff9f1c,
      floorColor: 0x1a0924,
      gridLineColor: 0xff5e7e,
      accentPrimary: 0xffbe0b,
      accentSecondary: 0xff006e,
      boardBgColor: '#160A21',
      boardGridColor: 'rgba(255, 190, 11, 0.22)',
    },
  },
};

export type TetrominoKind = 'I' | 'O' | 'T' | 'S' | 'Z' | 'J' | 'L';

export const TETROMINO_KINDS: readonly TetrominoKind[] = ['I', 'O', 'T', 'S', 'Z', 'J', 'L'] as const;

export type CellValue = 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8;

export const KIND_TO_CELL: Record<TetrominoKind, CellValue> = {
  I: 1,
  O: 2,
  T: 3,
  S: 4,
  Z: 5,
  J: 6,
  L: 7,
};

export const CELL_TO_KIND: Partial<Record<CellValue, TetrominoKind>> = {
  1: 'I',
  2: 'O',
  3: 'T',
  4: 'S',
  5: 'Z',
  6: 'J',
  7: 'L',
};

export const GARBAGE_CELL: CellValue = 8;

export const CELL_COLORS: Record<CellValue, { hex: string; num: number; emissive: number }> = {
  0: { hex: '#000000', num: 0x000000, emissive: 0x000000 },
  1: { hex: '#00E5FF', num: 0x00e5ff, emissive: 0x005266 }, // I - Electric Cyan
  2: { hex: '#FFD60A', num: 0xffd60a, emissive: 0x665200 }, // O - Bright Gold
  3: { hex: '#B5179E', num: 0xc026d3, emissive: 0x4c0d59 }, // T - Neon Purple
  4: { hex: '#22C55E', num: 0x22c55e, emissive: 0x0b4f24 }, // S - Emerald Green
  5: { hex: '#FF3B5C', num: 0xff3b5c, emissive: 0x660e1f }, // Z - Crimson Red
  6: { hex: '#3B82F6', num: 0x3b82f6, emissive: 0x11326e }, // J - Cobalt Blue
  7: { hex: '#FF8C00', num: 0xff8c00, emissive: 0x663400 }, // L - Vibrant Orange
  8: { hex: '#64748B', num: 0x64748b, emissive: 0x1e293b }, // Garbage - Steel Slate
};

export type TargetMode = 'random' | 'leader' | 'low' | 'revenge';

export const TARGET_MODE_ORDER: readonly TargetMode[] = ['random', 'leader', 'low', 'revenge'] as const;

export const TARGET_MODE_META: Record<TargetMode, { label: string; emoji: string; short: string }> = {
  random: { label: 'Acak', emoji: '🎲', short: 'ACAK' },
  leader: { label: 'Peringkat #1', emoji: '👑', short: 'JUARA' },
  low: { label: 'Hampir KO', emoji: '💀', short: 'KRITIS' },
  revenge: { label: 'Balas Dendam', emoji: '🔥', short: 'BALAS' },
};

export interface TetrisBattleConfig {
  fixedDt: number;
  maxAccumulatorDt: number;
  countdownSec: number;
  boardCols: number;
  boardRows: number;
  bufferRows: number;
  nextPreviewCount: number;
  dasSec: number;
  arrSec: number;
  softDropIntervalSec: number;
  lockDelaySec: number;
  maxLockResets: number;
  garbageDelaySec: number;
  maxGarbagePerRise: number;
  blitzRespawnSec: number;
  blitzRespawnPenalty: number;
  koBonusPerBadge: number;
  maxKoBonus: number;
  koPointsRoyale: number;
  koPointsBlitz: number;
  dangerHeightThreshold: number;
  linesPerLevel: number;
  levelUpEverySec: number;
}

export const TETRIS_BATTLE_CONFIG: TetrisBattleConfig = {
  fixedDt: 1 / 60,
  maxAccumulatorDt: 0.1,
  countdownSec: 3,
  boardCols: 10,
  boardRows: 20,
  bufferRows: 2,
  nextPreviewCount: 3,
  dasSec: 0.145,
  arrSec: 0.042,
  softDropIntervalSec: 0.045,
  lockDelaySec: 0.5,
  maxLockResets: 14,
  garbageDelaySec: 1.65,
  maxGarbagePerRise: 6,
  blitzRespawnSec: 2.2,
  blitzRespawnPenalty: 500,
  koBonusPerBadge: 0.25,
  maxKoBonus: 1.0,
  koPointsRoyale: 500,
  koPointsBlitz: 400,
  dangerHeightThreshold: 14,
  linesPerLevel: 10,
  levelUpEverySec: 22,
};

const STORAGE_MODE_KEY = 'ramean:tetris-battle:mode';
const STORAGE_THEME_KEY = 'ramean:tetris-battle:theme';

const VALID_MODES: ReadonlySet<string> = new Set<TetrisModeId>(['royale', 'blitz', 'kilat']);
const VALID_THEMES: ReadonlySet<string> = new Set<TetrisThemeId>([
  'neon_arcade',
  'cyber_tokyo',
  'retro_sunset',
]);

export function getSelectedTetrisMode(): TetrisModeId {
  try {
    const raw = window.localStorage.getItem(STORAGE_MODE_KEY);
    if (raw && VALID_MODES.has(raw)) return raw as TetrisModeId;
  } catch {
    // Ignore storage errors (SSR / restricted env)
  }
  return 'royale';
}

export function setSelectedTetrisMode(mode: TetrisModeId): void {
  try {
    window.localStorage.setItem(STORAGE_MODE_KEY, mode);
  } catch {
    // Ignore storage errors
  }
}

export function getSelectedTetrisTheme(): TetrisThemeId {
  try {
    const raw = window.localStorage.getItem(STORAGE_THEME_KEY);
    if (raw && VALID_THEMES.has(raw)) return raw as TetrisThemeId;
  } catch {
    // Ignore storage errors
  }
  return 'neon_arcade';
}

export function setSelectedTetrisTheme(theme: TetrisThemeId): void {
  try {
    window.localStorage.setItem(STORAGE_THEME_KEY, theme);
  } catch {
    // Ignore storage errors
  }
}
