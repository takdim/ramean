export type OperArenaId = 'alun' | 'gudang' | 'portal' | 'pulau';
export type OperModeId = 'eliminasi' | 'panas';

export interface OperModeDef {
  id: OperModeId;
  label: string;
  emoji: string;
  tagline: string;
}

export const OPER_MODES: ReadonlyArray<OperModeDef> = [
  {
    id: 'eliminasi',
    label: 'Eliminasi',
    emoji: '💀',
    tagline: 'Meledak langsung tersingkir! Bertahan jadi pemenang terakhir di setiap babak!',
  },
  {
    id: 'panas',
    label: 'Panas 90 Detik',
    emoji: '🔥',
    tagline: '90 detik nonstop! Kumpulkan poin bertahan & bonus Oper Nekat di detik terakhir!',
  },
];

export interface OperMerconConfig {
  countdownSec: number;
  roundIntermissionSec: number;
  panasDurationSec: number;
  baseFuseSec: number;
  minFuseSec: number;
  fuseStepDownSec: number;
  clutchThresholdSec: number;
  playerRadius: number;
  moveSpeed: number;
  holderSpeedMultiplier: number;
  airControlFactor: number;
  groundAccel: number;
  groundFriction: number;
  gravity: number;
  jumpVelocity: number;
  coyoteTimeSec: number;
  jumpBufferSec: number;
  dashSpeed: number;
  dashDurationSec: number;
  dashCooldownSec: number;
  throwCooldownSec: number;
  throwSpeed: number;
  throwUpVelocity: number;
  throwAssistCos: number;
  throwCatchRadius: number;
  contactPassRadius: number;
  transferImmunitySec: number;
  deflectWindowSec: number;
  stunDurationSec: number;
  portalCooldownSec: number;
  explosionKnockbackRadius: number;
  explosionKnockbackImpulse: number;
}

export const OPER_MERCON_CONFIG: OperMerconConfig = {
  countdownSec: 3,
  roundIntermissionSec: 2.4,
  panasDurationSec: 90,
  baseFuseSec: 13.5,
  minFuseSec: 6.2,
  fuseStepDownSec: 1.4,
  clutchThresholdSec: 2.5,
  playerRadius: 0.5,
  moveSpeed: 7.4,
  holderSpeedMultiplier: 1.16,
  airControlFactor: 0.68,
  groundAccel: 40,
  groundFriction: 11.5,
  gravity: 27,
  jumpVelocity: 10.6,
  coyoteTimeSec: 0.12,
  jumpBufferSec: 0.13,
  dashSpeed: 13.8,
  dashDurationSec: 0.2,
  dashCooldownSec: 1.55,
  throwCooldownSec: 0.65,
  throwSpeed: 14.5,
  throwUpVelocity: 6.2,
  throwAssistCos: 0.45,
  throwCatchRadius: 1.18,
  contactPassRadius: 1.18,
  transferImmunitySec: 0.42,
  deflectWindowSec: 0.22,
  stunDurationSec: 0.55,
  portalCooldownSec: 1.35,
  explosionKnockbackRadius: 4.5,
  explosionKnockbackImpulse: 12.5,
};

const STORAGE_ARENA_KEY = 'ramean:operMercon:arena';
const STORAGE_MODE_KEY = 'ramean:operMercon:mode';

let selectedArenaId: OperArenaId = 'alun';
let selectedMode: OperModeId = 'eliminasi';

function isValidArenaId(val: unknown): val is OperArenaId {
  return val === 'alun' || val === 'gudang' || val === 'portal' || val === 'pulau';
}

function isValidMode(val: unknown): val is OperModeId {
  return val === 'eliminasi' || val === 'panas';
}

export function getSelectedOperArenaId(): OperArenaId {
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

export function setSelectedOperArenaId(id: OperArenaId): void {
  selectedArenaId = id;
  try {
    if (typeof window !== 'undefined') {
      window.localStorage.setItem(STORAGE_ARENA_KEY, id);
    }
  } catch {
    // Ignore storage errors
  }
}

export function getSelectedOperMode(): OperModeId {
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

export function setSelectedOperMode(mode: OperModeId): void {
  selectedMode = mode;
  try {
    if (typeof window !== 'undefined') {
      window.localStorage.setItem(STORAGE_MODE_KEY, mode);
    }
  } catch {
    // Ignore storage errors
  }
}
