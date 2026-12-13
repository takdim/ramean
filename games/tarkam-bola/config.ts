export type TarkamArenaId = 'kampung' | 'pantai' | 'atap' | 'es';
export type TarkamModeId = 'tim' | 'rusuh';

export interface TarkamModeDef {
  id: TarkamModeId;
  label: string;
  emoji: string;
  tagline: string;
}

export const TARKAM_MODES: ReadonlyArray<TarkamModeDef> = [
  {
    id: 'tim',
    label: 'Laga Tim',
    emoji: '⚽',
    tagline: '90 detik duel Tim Merah vs Tim Biru! Tendangan Api, sundulan salto, & Golden Goal!',
  },
  {
    id: 'rusuh',
    label: 'Bola Rusuh',
    emoji: '🔥',
    tagline: '2 bola sekaligus! Muncul Bola Api 2× Gol & Bola Bom meledak di tengah lapangan!',
  },
];

export interface TarkamBolaConfig {
  countdownSec: number;
  matchDurationSec: number;
  overtimeMaxSec: number;
  goalCelebrationSec: number;
  fieldHalfWidth: number;
  fieldHalfDepth: number;
  goalHalfWidth: number;
  goalHeight: number;
  goalDepth: number;
  playerRadius: number;
  moveSpeed: number;
  sprintSpeed: number;
  sprintDurationSec: number;
  airControlFactor: number;
  groundAccel: number;
  groundFriction: number;
  gravity: number;
  jumpVelocity: number;
  coyoteTimeSec: number;
  jumpBufferSec: number;
  ballRadius: number;
  ballGravity: number;
  ballGroundBounce: number;
  ballWallBounce: number;
  ballGroundDamping: number;
  ballAirDamping: number;
  ballMaxSpeed: number;
  dribbleMagnetDist: number;
  dribblePullStrength: number;
  kickReach: number;
  kickPower: number;
  kickLift: number;
  superKickPower: number;
  superKickLift: number;
  superChargeMax: number;
  headerReach: number;
  headerPower: number;
  headerUpVelocity: number;
  tackleReach: number;
  tackleLungeSpeed: number;
  tackleStunSec: number;
  tackleKnockback: number;
  actionCooldownSec: number;
  tackleCooldownSec: number;
  sprintCooldownSec: number;
  speedBoostDurationSec: number;
  speedBoostMultiplier: number;
  magnetDurationSec: number;
  magnetReachMultiplier: number;
  pickupSpawnIntervalSec: number;
  maxPickupsOnPitch: number;
  rusuhFirstBallSec: number;
  rusuhExtraBallIntervalSec: number;
  bombFuseSec: number;
  bombExplosionRadius: number;
  bombKnockback: number;
  superGainPerSec: number;
  superGainKick: number;
  superGainHeader: number;
  superGainTackle: number;
  superGainSave: number;
  superGainChili: number;
}

export const TARKAM_BOLA_CONFIG: TarkamBolaConfig = {
  countdownSec: 3,
  matchDurationSec: 90,
  overtimeMaxSec: 30,
  goalCelebrationSec: 2.2,
  fieldHalfWidth: 12.2,
  fieldHalfDepth: 7.4,
  goalHalfWidth: 2.45,
  goalHeight: 3.1,
  goalDepth: 1.9,
  playerRadius: 0.52,
  moveSpeed: 7.9,
  sprintSpeed: 13.0,
  sprintDurationSec: 0.24,
  airControlFactor: 0.66,
  groundAccel: 42,
  groundFriction: 11.4,
  gravity: 27,
  jumpVelocity: 10.8,
  coyoteTimeSec: 0.12,
  jumpBufferSec: 0.13,
  ballRadius: 0.44,
  ballGravity: 21.5,
  ballGroundBounce: 0.72,
  ballWallBounce: 0.86,
  ballGroundDamping: 1.35,
  ballAirDamping: 0.18,
  ballMaxSpeed: 28.0,
  dribbleMagnetDist: 1.32,
  dribblePullStrength: 11.5,
  kickReach: 1.9,
  kickPower: 17.8,
  kickLift: 5.2,
  superKickPower: 25.5,
  superKickLift: 4.5,
  superChargeMax: 100,
  headerReach: 2.15,
  headerPower: 19.2,
  headerUpVelocity: 3.6,
  tackleReach: 2.0,
  tackleLungeSpeed: 14.2,
  tackleStunSec: 0.85,
  tackleKnockback: 10.6,
  actionCooldownSec: 0.45,
  tackleCooldownSec: 0.82,
  sprintCooldownSec: 0.92,
  speedBoostDurationSec: 5.5,
  speedBoostMultiplier: 1.36,
  magnetDurationSec: 6.5,
  magnetReachMultiplier: 1.75,
  pickupSpawnIntervalSec: 9.0,
  maxPickupsOnPitch: 2,
  rusuhFirstBallSec: 4.0,
  rusuhExtraBallIntervalSec: 9.5,
  bombFuseSec: 7.0,
  bombExplosionRadius: 4.7,
  bombKnockback: 15.5,
  superGainPerSec: 2.2,
  superGainKick: 14,
  superGainHeader: 18,
  superGainTackle: 24,
  superGainSave: 32,
  superGainChili: 65,
};

const STORAGE_ARENA_KEY = 'ramean:tarkamBola:arena';
const STORAGE_MODE_KEY = 'ramean:tarkamBola:mode';

let selectedArenaId: TarkamArenaId = 'kampung';
let selectedMode: TarkamModeId = 'tim';

function isValidArenaId(val: unknown): val is TarkamArenaId {
  return val === 'kampung' || val === 'pantai' || val === 'atap' || val === 'es';
}

function isValidMode(val: unknown): val is TarkamModeId {
  return val === 'tim' || val === 'rusuh';
}

export function getSelectedTarkamArenaId(): TarkamArenaId {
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

export function setSelectedTarkamArenaId(id: TarkamArenaId): void {
  selectedArenaId = id;
  try {
    if (typeof window !== 'undefined') {
      window.localStorage.setItem(STORAGE_ARENA_KEY, id);
    }
  } catch {
    // Ignore storage errors
  }
}

export function getSelectedTarkamMode(): TarkamModeId {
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

export function setSelectedTarkamMode(mode: TarkamModeId): void {
  selectedMode = mode;
  try {
    if (typeof window !== 'undefined') {
      window.localStorage.setItem(STORAGE_MODE_KEY, mode);
    }
  } catch {
    // Ignore storage errors
  }
}
