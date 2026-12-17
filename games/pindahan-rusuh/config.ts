export type PindahanStageId = 'rumah' | 'kosan' | 'angker' | 'pabrik';
export type PindahanModeId = 'coop' | 'rival';

export interface PindahanModeDef {
  id: PindahanModeId;
  label: string;
  emoji: string;
  tagline: string;
}

export const PINDAHAN_MODES: ReadonlyArray<PindahanModeDef> = [
  {
    id: 'coop',
    label: 'Tim Pindahan Kompak',
    emoji: '🚛',
    tagline:
      'Semua pemain kerja sama angkut perabot ke bak truk sebelum waktu habis! Barang berat lebih cepat diangkat berdua.',
  },
  {
    id: 'rival',
    label: 'Duel 2 Truk Pindahan',
    emoji: '⚔️',
    tagline:
      'Tim Oranye vs Tim Biru rebutan perabot di satu rumah! Boleh tampar lawan biar barangnya jatuh lalu rebut!',
  },
];

export interface PindahanRusuhConfig {
  countdownSec: number;
  matchDurationSec: number;
  playerRadius: number;
  runSpeed: number;
  carryLightSpeedMult: number;
  carryHeavySoloSpeedMult: number;
  carryHeavyCoopSpeedMult: number;
  groundAccel: number;
  gravity: number;
  jumpVelocity: number;
  grabRadius: number;
  throwLightSpeed: number;
  throwLightUp: number;
  throwHeavyCoopSpeed: number;
  throwHeavyCoopUp: number;
  throwHeavySoloSpeed: number;
  throwHeavySoloUp: number;
  slapRadius: number;
  slapImpulse: number;
  slapCooldownSec: number;
  slapDurationSec: number;
  stunDurationSec: number;
  pestBanishSec: number;
  itemFriction: number;
  itemBounce: number;
}

export const PINDAHAN_RUSUH_CONFIG: PindahanRusuhConfig = {
  countdownSec: 3,
  matchDurationSec: 85,
  playerRadius: 0.45,
  runSpeed: 7.8,
  carryLightSpeedMult: 0.86,
  carryHeavySoloSpeedMult: 0.4,
  carryHeavyCoopSpeedMult: 1.12,
  groundAccel: 40,
  gravity: 28,
  jumpVelocity: 10.6,
  grabRadius: 1.65,
  throwLightSpeed: 12.6,
  throwLightUp: 7.4,
  throwHeavyCoopSpeed: 10.4,
  throwHeavyCoopUp: 6.4,
  throwHeavySoloSpeed: 5.8,
  throwHeavySoloUp: 4.0,
  slapRadius: 1.85,
  slapImpulse: 11.5,
  slapCooldownSec: 0.85,
  slapDurationSec: 0.24,
  stunDurationSec: 0.72,
  pestBanishSec: 4.5,
  itemFriction: 6.5,
  itemBounce: 0.34,
};

const STORAGE_STAGE_KEY = 'ramean:pindahanRusuh:stage';
const STORAGE_MODE_KEY = 'ramean:pindahanRusuh:mode';

let selectedStageId: PindahanStageId = 'rumah';
let selectedMode: PindahanModeId = 'coop';

function isValidStageId(val: unknown): val is PindahanStageId {
  return val === 'rumah' || val === 'kosan' || val === 'angker' || val === 'pabrik';
}

function isValidMode(val: unknown): val is PindahanModeId {
  return val === 'coop' || val === 'rival';
}

export function getSelectedPindahanStageId(): PindahanStageId {
  try {
    if (typeof window !== 'undefined') {
      const saved = window.localStorage.getItem(STORAGE_STAGE_KEY);
      if (isValidStageId(saved)) selectedStageId = saved;
    }
  } catch {
    // Ignore storage read errors
  }
  return selectedStageId;
}

export function setSelectedPindahanStageId(stageId: PindahanStageId): void {
  if (!isValidStageId(stageId)) return;
  selectedStageId = stageId;
  try {
    if (typeof window !== 'undefined') {
      window.localStorage.setItem(STORAGE_STAGE_KEY, stageId);
    }
  } catch {
    // Ignore storage write errors
  }
}

export function getSelectedPindahanMode(): PindahanModeId {
  try {
    if (typeof window !== 'undefined') {
      const saved = window.localStorage.getItem(STORAGE_MODE_KEY);
      if (isValidMode(saved)) selectedMode = saved;
    }
  } catch {
    // Ignore storage read errors
  }
  return selectedMode;
}

export function setSelectedPindahanMode(mode: PindahanModeId): void {
  if (!isValidMode(mode)) return;
  selectedMode = mode;
  try {
    if (typeof window !== 'undefined') {
      window.localStorage.setItem(STORAGE_MODE_KEY, mode);
    }
  } catch {
    // Ignore storage write errors
  }
}
