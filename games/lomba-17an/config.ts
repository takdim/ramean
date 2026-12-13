export type LombaStageId = 'kampung' | 'jembatan' | 'panggung' | 'mahkota';
export type LombaModeId = 'turnamen' | 'cepat';

export interface LombaModeDef {
  id: LombaModeId;
  label: string;
  emoji: string;
  tagline: string;
  roundCount: number;
}

export const LOMBA_MODES: ReadonlyArray<LombaModeDef> = [
  {
    id: 'turnamen',
    label: 'Turnamen 3 Babak',
    emoji: '🏆',
    tagline: '3 arena berurutan sampai Puncak Mahkota, kumpulkan total poin terbanyak!',
    roundCount: 3,
  },
  {
    id: 'cepat',
    label: 'Lomba Cepat',
    emoji: '⚡',
    tagline: 'Duel 1 babak langsung di arena pilihanmu!',
    roundCount: 1,
  },
];

export interface Lomba17Config {
  countdownSec: number;
  roundIntermissionSec: number;
  maxRoundDurationSec: number;
  graceAfterFirstFinishSec: number;
  playerRadius: number;
  moveSpeed: number;
  airControlFactor: number;
  groundAccel: number;
  groundFriction: number;
  gravity: number;
  jumpVelocity: number;
  diveForwardSpeed: number;
  diveUpVelocity: number;
  diveRecoverySec: number;
  coyoteTimeSec: number;
  jumpBufferSec: number;
  shoveRange: number;
  shoveImpulse: number;
  shoveUpImpulse: number;
  dashImpulse: number;
  shoveCooldownSec: number;
  stunDurationSec: number;
  invulnRespawnSec: number;
  jamuBoostSec: number;
  jamuSpeedMultiplier: number;
  starPoints: number;
  shovePoints: number;
  crownBonusPoints: number;
}

export const LOMBA_17_CONFIG: Lomba17Config = {
  countdownSec: 3,
  roundIntermissionSec: 2.6,
  maxRoundDurationSec: 65,
  graceAfterFirstFinishSec: 16,
  playerRadius: 0.48,
  moveSpeed: 7.4,
  airControlFactor: 0.65,
  groundAccel: 38,
  groundFriction: 11.5,
  gravity: 28,
  jumpVelocity: 11.6,
  diveForwardSpeed: 10.6,
  diveUpVelocity: 4.8,
  diveRecoverySec: 0.34,
  coyoteTimeSec: 0.13,
  jumpBufferSec: 0.14,
  shoveRange: 1.85,
  shoveImpulse: 12.2,
  shoveUpImpulse: 5.4,
  dashImpulse: 10.5,
  shoveCooldownSec: 1.55,
  stunDurationSec: 0.55,
  invulnRespawnSec: 1.25,
  jamuBoostSec: 4.2,
  jamuSpeedMultiplier: 1.36,
  starPoints: 35,
  shovePoints: 25,
  crownBonusPoints: 180,
};

const STORAGE_STAGE_KEY = 'ramean:lomba17:stage';
const STORAGE_MODE_KEY = 'ramean:lomba17:mode';

let selectedStageId: LombaStageId = 'kampung';
let selectedMode: LombaModeId = 'turnamen';

function isValidStageId(val: unknown): val is LombaStageId {
  return val === 'kampung' || val === 'jembatan' || val === 'panggung' || val === 'mahkota';
}

function isValidMode(val: unknown): val is LombaModeId {
  return val === 'turnamen' || val === 'cepat';
}

export function getSelectedLombaStageId(): LombaStageId {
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

export function setSelectedLombaStageId(id: LombaStageId): void {
  selectedStageId = id;
  try {
    if (typeof window !== 'undefined') {
      window.localStorage.setItem(STORAGE_STAGE_KEY, id);
    }
  } catch {
    // Ignore storage errors
  }
}

export function getSelectedLombaMode(): LombaModeId {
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

export function setSelectedLombaMode(mode: LombaModeId): void {
  selectedMode = mode;
  try {
    if (typeof window !== 'undefined') {
      window.localStorage.setItem(STORAGE_MODE_KEY, mode);
    }
  } catch {
    // Ignore storage errors
  }
}
