export type MortirArenaId = 'benteng' | 'kapal' | 'kawah' | 'stasiun';
export type MortirModeId = 'bertahan' | 'skor';

export interface MortirModeDef {
  id: MortirModeId;
  label: string;
  emoji: string;
  tagline: string;
}

export const MORTIR_MODES: ReadonlyArray<MortirModeDef> = [
  {
    id: 'bertahan',
    label: 'Bertahan Hidup',
    emoji: '🏆',
    tagline: '3 Nyawa! Hindari hujan mortir & laser sapu, atau sikut teman ke zona merah!',
  },
  {
    id: 'skor',
    label: 'Skor 75 Detik',
    emoji: '⚡',
    tagline: '75 detik nonstop! Panen poin dari Nyaris Kena, Lompat Laser, & Sabotase Sikut!',
  },
];

export interface HujanMortirConfig {
  countdownSec: number;
  roundIntermissionSec: number;
  bertahanMaxSec: number;
  skorDurationSec: number;
  startingHearts: number;
  playerRadius: number;
  moveSpeed: number;
  kopiSpeedMultiplier: number;
  kopiDurationSec: number;
  airControlFactor: number;
  groundAccel: number;
  groundFriction: number;
  gravity: number;
  jumpVelocity: number;
  coyoteTimeSec: number;
  jumpBufferSec: number;
  shoveRange: number;
  shoveImpulse: number;
  shoveUpImpulse: number;
  dashSpeed: number;
  dashDurationSec: number;
  actionCooldownSec: number;
  invulnAfterHitSec: number;
  shoveAssistWindowSec: number;
  closeCallMargin: number;
  laserJumpClearY: number;
}

export const HUJAN_MORTIR_CONFIG: HujanMortirConfig = {
  countdownSec: 3,
  roundIntermissionSec: 2.4,
  bertahanMaxSec: 85,
  skorDurationSec: 75,
  startingHearts: 3,
  playerRadius: 0.48,
  moveSpeed: 7.3,
  kopiSpeedMultiplier: 1.35,
  kopiDurationSec: 4.5,
  airControlFactor: 0.68,
  groundAccel: 40,
  groundFriction: 11.5,
  gravity: 27,
  jumpVelocity: 11.2,
  coyoteTimeSec: 0.13,
  jumpBufferSec: 0.14,
  shoveRange: 1.9,
  shoveImpulse: 12.6,
  shoveUpImpulse: 5.2,
  dashSpeed: 13.6,
  dashDurationSec: 0.2,
  actionCooldownSec: 1.45,
  invulnAfterHitSec: 1.15,
  shoveAssistWindowSec: 2.0,
  closeCallMargin: 1.35,
  laserJumpClearY: 0.82,
};

const STORAGE_ARENA_KEY = 'ramean:hujanMortir:arena';
const STORAGE_MODE_KEY = 'ramean:hujanMortir:mode';

let selectedArenaId: MortirArenaId = 'benteng';
let selectedMode: MortirModeId = 'bertahan';

function isValidArenaId(val: unknown): val is MortirArenaId {
  return val === 'benteng' || val === 'kapal' || val === 'kawah' || val === 'stasiun';
}

function isValidMode(val: unknown): val is MortirModeId {
  return val === 'bertahan' || val === 'skor';
}

export function getSelectedMortirArenaId(): MortirArenaId {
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

export function setSelectedMortirArenaId(id: MortirArenaId): void {
  selectedArenaId = id;
  try {
    if (typeof window !== 'undefined') {
      window.localStorage.setItem(STORAGE_ARENA_KEY, id);
    }
  } catch {
    // Ignore storage errors
  }
}

export function getSelectedMortirMode(): MortirModeId {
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

export function setSelectedMortirMode(mode: MortirModeId): void {
  selectedMode = mode;
  try {
    if (typeof window !== 'undefined') {
      window.localStorage.setItem(STORAGE_MODE_KEY, mode);
    }
  } catch {
    // Ignore storage errors
  }
}
