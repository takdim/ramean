export type MalingMapId = 'kosan' | 'minimarket' | 'museum' | 'gudang' | 'sultan';

export type MalingModeId = 'rebutan' | 'komplotan';

export interface MalingModeMeta {
  id: MalingModeId;
  name: string;
  badge: string;
  description: string;
}

export const MALING_MODES: Record<MalingModeId, MalingModeMeta> = {
  rebutan: {
    id: 'rebutan',
    name: 'Rebutan Jarahan',
    badge: '😈 Rebutan (FFA)',
    description: 'Semua sendiri-sendiri! Dorong teman ke senter satpam & rebut jarahannya!',
  },
  komplotan: {
    id: 'komplotan',
    name: 'Komplotan Tim',
    badge: '🤝 Komplotan (Co-op)',
    description: 'Kerja bareng kejar target 3 bintang! Pancing satpam biar rekan aman setor!',
  },
};

export interface LootTypeDef {
  kind:
    | 'indomie'
    | 'sendal'
    | 'gitar'
    | 'sepatu'
    | 'ps5'
    | 'kulkas'
    | 'piala'
    | 'brankas'
    | 'mahkota';
  label: string;
  emoji: string;
  points: number;
  weightSlots: 1 | 2;
  color: number;
  accentColor: number;
  isJackpot?: boolean;
}

export const LOOT_CATALOG: Record<LootTypeDef['kind'], LootTypeDef> = {
  indomie: {
    kind: 'indomie',
    label: 'Indomie Dus',
    emoji: '🍜',
    points: 100,
    weightSlots: 1,
    color: 0xffd23f,
    accentColor: 0xe63946,
  },
  sendal: {
    kind: 'sendal',
    label: 'Sendal Emas',
    emoji: '🩴',
    points: 120,
    weightSlots: 1,
    color: 0x4cc9f0,
    accentColor: 0xffd23f,
  },
  gitar: {
    kind: 'gitar',
    label: 'Gitar Kos',
    emoji: '🎸',
    points: 160,
    weightSlots: 1,
    color: 0xe07a5f,
    accentColor: 0xf4f1de,
  },
  sepatu: {
    kind: 'sepatu',
    label: 'Sepatu Ori',
    emoji: '👟',
    points: 190,
    weightSlots: 1,
    color: 0xff6b4a,
    accentColor: 0xffffff,
  },
  ps5: {
    kind: 'ps5',
    label: 'Konsol Game',
    emoji: '🎮',
    points: 260,
    weightSlots: 1,
    color: 0xf8f9fa,
    accentColor: 0x3a86ff,
  },
  kulkas: {
    kind: 'kulkas',
    label: 'Kulkas Mini',
    emoji: '🧊',
    points: 380,
    weightSlots: 2,
    color: 0x90e0ef,
    accentColor: 0x00b4d8,
    isJackpot: true,
  },
  piala: {
    kind: 'piala',
    label: 'Piala RT',
    emoji: '🏆',
    points: 420,
    weightSlots: 2,
    color: 0xffc300,
    accentColor: 0xffea00,
    isJackpot: true,
  },
  mahkota: {
    kind: 'mahkota',
    label: 'Mahkota Antik',
    emoji: '👑',
    points: 520,
    weightSlots: 2,
    color: 0xffb703,
    accentColor: 0xe63946,
    isJackpot: true,
  },
  brankas: {
    kind: 'brankas',
    label: 'Brankas Sultan',
    emoji: '💎',
    points: 600,
    weightSlots: 2,
    color: 0x00f5d4,
    accentColor: 0xffd23f,
    isJackpot: true,
  },
};

export interface MalingKosanConfig {
  fixedDt: number;
  maxAccumulatorDt: number;
  countdownSec: number;
  matchDurationSec: number;
  sultanRushSec: number;
  playerRadius: number;
  baseSpeed: number;
  sneakStickThreshold: number;
  heavySlowFactor: number;
  maxBagSlots: number;
  rollDurationSec: number;
  rollCooldownSec: number;
  rollSpeedMult: number;
  shoveRange: number;
  shoveCooldownSec: number;
  shoveImpulse: number;
  shoveStunSec: number;
  canRechargeSec: number;
  canMinDist: number;
  canMaxDist: number;
  canFlightSec: number;
  canSoundRadius: number;
  creakSoundRadius: number;
  interactRadius: number;
  guardCatchRadius: number;
  bustRespawnSec: number;
  bustInvulnSec: number;
  bustPenaltyPoints: number;
  betrayalWindowSec: number;
  betrayalBonusPoints: number;
  comboFullBagMult: number;
  switchDisableSec: number;
  switchCooldownSec: number;
}

export const MALING_KOSAN_CONFIG: MalingKosanConfig = {
  fixedDt: 1 / 60,
  maxAccumulatorDt: 0.1,
  countdownSec: 3,
  matchDurationSec: 120,
  sultanRushSec: 25,
  playerRadius: 0.44,
  baseSpeed: 5.4,
  sneakStickThreshold: 0.52,
  heavySlowFactor: 0.82,
  maxBagSlots: 3,
  rollDurationSec: 0.28,
  rollCooldownSec: 2.0,
  rollSpeedMult: 1.95,
  shoveRange: 1.85,
  shoveCooldownSec: 2.2,
  shoveImpulse: 12.5,
  shoveStunSec: 0.65,
  canRechargeSec: 6.5,
  canMinDist: 2.4,
  canMaxDist: 7.4,
  canFlightSec: 0.56,
  canSoundRadius: 7.2,
  creakSoundRadius: 5.2,
  interactRadius: 1.55,
  guardCatchRadius: 1.05,
  bustRespawnSec: 3.0,
  bustInvulnSec: 2.4,
  bustPenaltyPoints: 60,
  betrayalWindowSec: 4.5,
  betrayalBonusPoints: 120,
  comboFullBagMult: 1.35,
  switchDisableSec: 6.0,
  switchCooldownSec: 11.0,
};

const STORAGE_MAP_KEY = 'ramean:maling-kosan:map';
const STORAGE_MODE_KEY = 'ramean:maling-kosan:mode';

const VALID_MAPS: ReadonlySet<string> = new Set<MalingMapId>([
  'kosan',
  'minimarket',
  'museum',
  'gudang',
  'sultan',
]);

export function getSelectedMalingMapId(): MalingMapId {
  try {
    const raw = window.localStorage.getItem(STORAGE_MAP_KEY);
    if (raw && VALID_MAPS.has(raw)) return raw as MalingMapId;
  } catch {
    // Ignore storage errors
  }
  return 'kosan';
}

export function setSelectedMalingMapId(id: MalingMapId): void {
  try {
    window.localStorage.setItem(STORAGE_MAP_KEY, id);
  } catch {
    // Ignore storage errors
  }
}

export function getSelectedMalingMode(): MalingModeId {
  try {
    const raw = window.localStorage.getItem(STORAGE_MODE_KEY);
    if (raw === 'rebutan' || raw === 'komplotan') return raw;
  } catch {
    // Ignore storage errors
  }
  return 'rebutan';
}

export function setSelectedMalingMode(mode: MalingModeId): void {
  try {
    window.localStorage.setItem(STORAGE_MODE_KEY, mode);
  } catch {
    // Ignore storage errors
  }
}
