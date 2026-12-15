export type KejarStageId = 'kota' | 'layang' | 'pabrik' | 'salju';
export type KejarModeId = 'balap' | 'bertahan';

export interface KejarModeDef {
  id: KejarModeId;
  label: string;
  emoji: string;
  tagline: string;
}

export const KEJAR_MODES: ReadonlyArray<KejarModeDef> = [
  {
    id: 'balap',
    label: 'Balap Turun Bukit',
    emoji: '🏁',
    tagline: 'Lomba lari sampai garis finis! Kena kaleng bikin gepeng & kehilangan waktu, bukan langsung gugur.',
  },
  {
    id: 'bertahan',
    label: 'Lari Tanpa Ampun',
    emoji: '💀',
    tagline: 'Sekali tergilas kaleng raksasa langsung gugur! Bertahan sampai finis atau jadi yang terakhir lari.',
  },
];

export interface KejarKalengConfig {
  countdownSec: number;
  maxRaceDurationSec: number;
  finishGraceSec: number;
  roadHalfWidth: number;
  slopeTan: number;
  playerRadius: number;
  baseRunSpeed: number;
  tuckSpeedMultiplier: number;
  brakeSpeedMultiplier: number;
  strafeSpeed: number;
  groundAccel: number;
  airControlFactor: number;
  gravity: number;
  jumpVelocity: number;
  diveForwardBoost: number;
  diveUpVelocity: number;
  coyoteTimeSec: number;
  jumpBufferSec: number;
  slideDurationSec: number;
  slideSpeedBoost: number;
  slideCooldownSec: number;
  slideTackleRadius: number;
  fizzPerCan: number;
  fizzBoostDurationSec: number;
  fizzBoostSpeedMult: number;
  springBounceVelocity: number;
  springForwardBoost: number;
  canRadius: number;
  canStartOffsetZ: number;
  canBaseSpeed: number;
  canMaxSpeed: number;
  canPanicSpeedBonus: number;
  canCrushMarginZ: number;
  flattenDurationSec: number;
  invulnAfterRespawnSec: number;
  stumbleDurationSec: number;
}

export const KEJAR_KALENG_CONFIG: KejarKalengConfig = {
  countdownSec: 3,
  maxRaceDurationSec: 85,
  finishGraceSec: 10,
  roadHalfWidth: 5.4,
  slopeTan: 0.165,
  playerRadius: 0.45,
  baseRunSpeed: 10.8,
  tuckSpeedMultiplier: 1.12,
  brakeSpeedMultiplier: 0.74,
  strafeSpeed: 8.6,
  groundAccel: 36,
  airControlFactor: 0.72,
  gravity: 29,
  jumpVelocity: 11.4,
  diveForwardBoost: 4.8,
  diveUpVelocity: 4.4,
  coyoteTimeSec: 0.13,
  jumpBufferSec: 0.14,
  slideDurationSec: 0.56,
  slideSpeedBoost: 3.1,
  slideCooldownSec: 0.85,
  slideTackleRadius: 1.55,
  fizzPerCan: 25,
  fizzBoostDurationSec: 2.35,
  fizzBoostSpeedMult: 1.42,
  springBounceVelocity: 16.5,
  springForwardBoost: 3.6,
  canRadius: 3.05,
  canStartOffsetZ: -11.5,
  canBaseSpeed: 9.75,
  canMaxSpeed: 14.6,
  canPanicSpeedBonus: 2.6,
  canCrushMarginZ: 1.95,
  flattenDurationSec: 1.05,
  invulnAfterRespawnSec: 1.75,
  stumbleDurationSec: 0.65,
};

const STORAGE_STAGE_KEY = 'ramean:kejarKaleng:stage';
const STORAGE_MODE_KEY = 'ramean:kejarKaleng:mode';

let selectedStageId: KejarStageId = 'kota';
let selectedMode: KejarModeId = 'balap';

function isValidStageId(val: unknown): val is KejarStageId {
  return val === 'kota' || val === 'layang' || val === 'pabrik' || val === 'salju';
}

function isValidMode(val: unknown): val is KejarModeId {
  return val === 'balap' || val === 'bertahan';
}

export function getSelectedKejarStageId(): KejarStageId {
  try {
    if (typeof window !== 'undefined') {
      const saved = window.localStorage.getItem(STORAGE_STAGE_KEY);
      if (isValidStageId(saved)) {
        selectedStageId = saved;
      }
    }
  } catch {
    // Ignore storage errors
  }
  return selectedStageId;
}

export function setSelectedKejarStageId(id: KejarStageId): void {
  selectedStageId = id;
  try {
    if (typeof window !== 'undefined') {
      window.localStorage.setItem(STORAGE_STAGE_KEY, id);
    }
  } catch {
    // Ignore storage errors
  }
}

export function getSelectedKejarMode(): KejarModeId {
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

export function setSelectedKejarMode(mode: KejarModeId): void {
  selectedMode = mode;
  try {
    if (typeof window !== 'undefined') {
      window.localStorage.setItem(STORAGE_MODE_KEY, mode);
    }
  } catch {
    // Ignore storage errors
  }
}
