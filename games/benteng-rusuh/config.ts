export type BentengStageId = 'takeshi' | 'wipeout' | 'kawah' | 'salju';
export type BentengModeId = 'estafet' | 'gugur';

export interface BentengModeDef {
  id: BentengModeId;
  label: string;
  emoji: string;
  tagline: string;
}

export const BENTENG_MODES: ReadonlyArray<BentengModeDef> = [
  {
    id: 'estafet',
    label: 'Estafet Benteng',
    emoji: '🏯',
    tagline:
      'Lomba lari tembus 3 zona rintangan sampai Gerbang Raja! Nyebur lumpur muncul lagi di checkpoint terakhir.',
  },
  {
    id: 'gugur',
    label: 'Gugur di Lumpur',
    emoji: '💀',
    tagline:
      'Cuma punya 3 nyawa! Nyebur 3 kali langsung gugur jadi penonton. Tembus Gerbang Raja atau bertahan terakhir!',
  },
];

export interface BentengRusuhConfig {
  countdownSec: number;
  maxMatchSec: number;
  finishGraceSec: number;
  livesInElimination: number;
  playerRadius: number;
  runSpeed: number;
  turboSpeedMult: number;
  turboDurationSec: number;
  groundAccel: number;
  airControlFactor: number;
  gravity: number;
  jumpVelocity: number;
  diveForwardSpeed: number;
  diveUpVelocity: number;
  diveDurationSec: number;
  coyoteTimeSec: number;
  jumpBufferSec: number;
  shoveRadius: number;
  shoveImpulse: number;
  shoveUpImpulse: number;
  shoveCooldownSec: number;
  shoveDurationSec: number;
  bounceBallVelocity: number;
  bounceBallForwardBoost: number;
  sweeperKnockback: number;
  puncherKnockback: number;
  boulderKnockback: number;
  doorBonkKnockback: number;
  stunDurationSec: number;
  respawnDelaySec: number;
  invulnAfterRespawnSec: number;
  liquidSurfaceY: number;
  splashKillY: number;
}

export const BENTENG_RUSUH_CONFIG: BentengRusuhConfig = {
  countdownSec: 3,
  maxMatchSec: 95,
  finishGraceSec: 12,
  livesInElimination: 3,
  playerRadius: 0.46,
  runSpeed: 7.9,
  turboSpeedMult: 1.32,
  turboDurationSec: 2.2,
  groundAccel: 38,
  airControlFactor: 0.72,
  gravity: 28,
  jumpVelocity: 11.4,
  diveForwardSpeed: 10.6,
  diveUpVelocity: 4.5,
  diveDurationSec: 0.34,
  coyoteTimeSec: 0.14,
  jumpBufferSec: 0.15,
  shoveRadius: 1.75,
  shoveImpulse: 12.2,
  shoveUpImpulse: 4.6,
  shoveCooldownSec: 1.05,
  shoveDurationSec: 0.24,
  bounceBallVelocity: 13.8,
  bounceBallForwardBoost: 3.4,
  sweeperKnockback: 12.4,
  puncherKnockback: 13.5,
  boulderKnockback: 11.8,
  doorBonkKnockback: 7.6,
  stunDurationSec: 0.52,
  respawnDelaySec: 0.78,
  invulnAfterRespawnSec: 1.45,
  liquidSurfaceY: -2.2,
  splashKillY: -1.65,
};

const STORAGE_STAGE_KEY = 'ramean:bentengRusuh:stage';
const STORAGE_MODE_KEY = 'ramean:bentengRusuh:mode';

let selectedStageId: BentengStageId = 'takeshi';
let selectedMode: BentengModeId = 'estafet';

function isValidStageId(val: unknown): val is BentengStageId {
  return val === 'takeshi' || val === 'wipeout' || val === 'kawah' || val === 'salju';
}

function isValidMode(val: unknown): val is BentengModeId {
  return val === 'estafet' || val === 'gugur';
}

export function getSelectedBentengStageId(): BentengStageId {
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

export function setSelectedBentengStageId(id: BentengStageId): void {
  selectedStageId = id;
  try {
    if (typeof window !== 'undefined') {
      window.localStorage.setItem(STORAGE_STAGE_KEY, id);
    }
  } catch {
    // Ignore storage errors
  }
}

export function getSelectedBentengMode(): BentengModeId {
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

export function setSelectedBentengMode(mode: BentengModeId): void {
  selectedMode = mode;
  try {
    if (typeof window !== 'undefined') {
      window.localStorage.setItem(STORAGE_MODE_KEY, mode);
    }
  } catch {
    // Ignore storage errors
  }
}
