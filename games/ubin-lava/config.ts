export type UbinArenaId = 'kawah' | 'candi' | 'pabrik' | 'es_api';
export type UbinModeId = 'runtuh' | 'warna';

export type UbinTileColorId = 'merah' | 'biru' | 'kuning' | 'hijau' | 'ungu' | 'oranye';

export interface UbinTileColorDef {
  id: UbinTileColorId;
  label: string;
  emoji: string;
  hex: string;
  darkHex: string;
  symbol: 'star' | 'circle' | 'triangle' | 'diamond' | 'square' | 'bolt';
}

export const UBIN_TILE_COLORS: ReadonlyArray<UbinTileColorDef> = [
  {
    id: 'merah',
    label: 'MERAH',
    emoji: '🟥',
    hex: '#EF4444',
    darkHex: '#991B1B',
    symbol: 'star',
  },
  {
    id: 'biru',
    label: 'BIRU',
    emoji: '🟦',
    hex: '#3B82F6',
    darkHex: '#1D4ED8',
    symbol: 'circle',
  },
  {
    id: 'kuning',
    label: 'KUNING',
    emoji: '🟨',
    hex: '#FACC15',
    darkHex: '#A16207',
    symbol: 'triangle',
  },
  {
    id: 'hijau',
    label: 'HIJAU',
    emoji: '🟩',
    hex: '#22C55E',
    darkHex: '#15803D',
    symbol: 'diamond',
  },
  {
    id: 'ungu',
    label: 'UNGU',
    emoji: '🟪',
    hex: '#A855F7',
    darkHex: '#6B21A8',
    symbol: 'square',
  },
  {
    id: 'oranye',
    label: 'ORANYE',
    emoji: '🟧',
    hex: '#F97316',
    darkHex: '#C2410C',
    symbol: 'bolt',
  },
];

export function getUbinTileColor(id: UbinTileColorId): UbinTileColorDef {
  return UBIN_TILE_COLORS.find((c) => c.id === id) ?? UBIN_TILE_COLORS[0]!;
}

export interface UbinModeDef {
  id: UbinModeId;
  label: string;
  emoji: string;
  tagline: string;
}

export const UBIN_MODES: ReadonlyArray<UbinModeDef> = [
  {
    id: 'runtuh',
    label: 'Lantai Runtuh 3 Tingkat',
    emoji: '🧱',
    tagline: 'Hex-A-Gone 3 tingkat! Setiap ubin yang diinjak langsung retak & ambruk ke lava!',
  },
  {
    id: 'warna',
    label: 'Cari Warna Aman',
    emoji: '🎨',
    tagline: 'Rebutan berdiri di warna yang disebut TV sebelum ubin lain jatuh ke lahar!',
  },
];

export interface UbinLavaConfig {
  countdownSec: number;
  roundIntermissionSec: number;
  totalRounds: number;
  maxRoundDurationSec: number;
  warnaMaxWaves: number;
  warnaBaseAnnounceSec: number;
  warnaMinAnnounceSec: number;
  warnaDropHoldSec: number;
  warnaResetSec: number;
  layerHeight: number;
  lavaDeathY: number;
  tileRadius: number;
  tileSpacing: number;
  tileCrumbleSec: number;
  playerRadius: number;
  moveSpeed: number;
  airControlFactor: number;
  groundAccel: number;
  groundFriction: number;
  gravity: number;
  jumpVelocity: number;
  diveSpeed: number;
  diveUpVelocity: number;
  coyoteTimeSec: number;
  jumpBufferSec: number;
  shoveRadius: number;
  shoveImpulse: number;
  shoveUpImpulse: number;
  dashSpeed: number;
  dashDurationSec: number;
  actionCooldownSec: number;
  sabotageWindowSec: number;
  gemSpawnIntervalSec: number;
  maxGems: number;
}

export const UBIN_LAVA_CONFIG: UbinLavaConfig = {
  countdownSec: 3,
  roundIntermissionSec: 2.3,
  totalRounds: 3,
  maxRoundDurationSec: 65,
  warnaMaxWaves: 8,
  warnaBaseAnnounceSec: 3.8,
  warnaMinAnnounceSec: 1.75,
  warnaDropHoldSec: 2.1,
  warnaResetSec: 0.85,
  layerHeight: 3.3,
  lavaDeathY: -2.9,
  tileRadius: 1.14,
  tileSpacing: 1.2,
  tileCrumbleSec: 0.62,
  playerRadius: 0.46,
  moveSpeed: 6.9,
  airControlFactor: 0.72,
  groundAccel: 38,
  groundFriction: 11.5,
  gravity: 27,
  jumpVelocity: 10.7,
  diveSpeed: 10.8,
  diveUpVelocity: 4.5,
  coyoteTimeSec: 0.13,
  jumpBufferSec: 0.14,
  shoveRadius: 1.95,
  shoveImpulse: 10.6,
  shoveUpImpulse: 4.2,
  dashSpeed: 12.6,
  dashDurationSec: 0.19,
  actionCooldownSec: 1.35,
  sabotageWindowSec: 3.8,
  gemSpawnIntervalSec: 4.8,
  maxGems: 3,
};

const STORAGE_ARENA_KEY = 'ramean:ubinLava:arena';
const STORAGE_MODE_KEY = 'ramean:ubinLava:mode';

let selectedArenaId: UbinArenaId = 'kawah';
let selectedMode: UbinModeId = 'runtuh';

function isValidArenaId(val: unknown): val is UbinArenaId {
  return val === 'kawah' || val === 'candi' || val === 'pabrik' || val === 'es_api';
}

function isValidMode(val: unknown): val is UbinModeId {
  return val === 'runtuh' || val === 'warna';
}

export function getSelectedUbinArenaId(): UbinArenaId {
  try {
    if (typeof window !== 'undefined') {
      const saved = window.localStorage.getItem(STORAGE_ARENA_KEY);
      if (isValidArenaId(saved)) {
        selectedArenaId = saved;
      }
    }
  } catch {
    // Ignore storage errors
  }
  return selectedArenaId;
}

export function setSelectedUbinArenaId(id: UbinArenaId): void {
  selectedArenaId = id;
  try {
    if (typeof window !== 'undefined') {
      window.localStorage.setItem(STORAGE_ARENA_KEY, id);
    }
  } catch {
    // Ignore storage errors
  }
}

export function getSelectedUbinMode(): UbinModeId {
  try {
    if (typeof window !== 'undefined') {
      const saved = window.localStorage.getItem(STORAGE_MODE_KEY);
      if (isValidMode(saved)) {
        selectedMode = saved;
      }
    }
  } catch {
    // Ignore storage errors
  }
  return selectedMode;
}

export function setSelectedUbinMode(mode: UbinModeId): void {
  selectedMode = mode;
  try {
    if (typeof window !== 'undefined') {
      window.localStorage.setItem(STORAGE_MODE_KEY, mode);
    }
  } catch {
    // Ignore storage errors
  }
}
