export type DorongArenaId =
  | 'pulau_awan'
  | 'gletser_licin'
  | 'palang_putar'
  | 'kawah_trampolin';

export type DorongModeId = 'last-standing' | 'ko-mania';

export interface DorongModeMeta {
  id: DorongModeId;
  name: string;
  badge: string;
  durationSec: number;
  description: string;
}

export const DORONG_MODES: Record<DorongModeId, DorongModeMeta> = {
  'last-standing': {
    id: 'last-standing',
    name: 'Bertahan Terakhir',
    badge: '👑 Bertahan Terakhir',
    durationSec: 90,
    description:
      'Ubin panggung rontok bertahap! Dorong, lompat, & banting lawan sampai cuma kamu yang tersisa!',
  },
  'ko-mania': {
    id: 'ko-mania',
    name: 'KO Mania',
    badge: '💥 KO Mania (75d)',
    durationSec: 75,
    description:
      'Jatuh langsung respawn cepat! Kejar skor KO terbanyak dalam 75 detik penuh kekacauan 3D!',
  },
};

export interface DorongConfig {
  fixedDt: number;
  maxAccumulatorDt: number;
  countdownSec: number;
  lastStandingDurationSec: number;
  koManiaDurationSec: number;
  blobRadius: number;
  stickDeadzone: number;
  gravity: number;
  jumpVy: number;
  slamVy: number;
  coyoteTimeSec: number;
  moveAccel: number;
  maxMoveSpeed: number;
  airControlFactor: number;
  baseDrag: number;
  collisionRestitution: number;
  pushCooldownSec: number;
  superPushCooldownSec: number;
  pushChargeMinSuperSec: number;
  pushChargeMaxSec: number;
  pushAutoReleaseSec: number;
  pushRange: number;
  superPushRange: number;
  pushHalfAngleRad: number;
  pushKnockbackBase: number;
  superPushKnockbackMax: number;
  pushLungeSpeed: number;
  slamRadius: number;
  slamKnockback: number;
  slamCooldownSec: number;
  koCreditWindowSec: number;
  fallElimY: number;
  respawnDelaySec: number;
  respawnShieldSec: number;
  tileWarningSec: number;
  koFollowthroughSec: number;
  replaySpeed: number;
  replayMaxDurationSec: number;
  replayBufferMaxFrames: number;
}

export const DORONG_CONFIG: DorongConfig = {
  fixedDt: 1 / 60,
  maxAccumulatorDt: 0.1,
  countdownSec: 3,
  lastStandingDurationSec: 90,
  koManiaDurationSec: 75,
  blobRadius: 0.68,
  stickDeadzone: 0.12,
  gravity: 34,
  jumpVy: 12.6,
  slamVy: -24.5,
  coyoteTimeSec: 0.12,
  moveAccel: 34,
  maxMoveSpeed: 7.4,
  airControlFactor: 0.48,
  baseDrag: 4.8,
  collisionRestitution: 0.72,
  pushCooldownSec: 1.05,
  superPushCooldownSec: 1.55,
  pushChargeMinSuperSec: 0.34,
  pushChargeMaxSec: 0.9,
  pushAutoReleaseSec: 1.15,
  pushRange: 2.35,
  superPushRange: 3.15,
  pushHalfAngleRad: (68 * Math.PI) / 180,
  pushKnockbackBase: 14.5,
  superPushKnockbackMax: 24.5,
  pushLungeSpeed: 5.2,
  slamRadius: 3.45,
  slamKnockback: 16.5,
  slamCooldownSec: 1.8,
  koCreditWindowSec: 4.2,
  fallElimY: -4.2,
  respawnDelaySec: 2.2,
  respawnShieldSec: 1.6,
  tileWarningSec: 1.85,
  koFollowthroughSec: 0.6,
  replaySpeed: 0.35,
  replayMaxDurationSec: 3.8,
  replayBufferMaxFrames: 160,
};

const STORAGE_ARENA_KEY = 'ramean:dorong-dorongan:arena';
const STORAGE_MODE_KEY = 'ramean:dorong-dorongan:mode';

const VALID_ARENAS: ReadonlySet<string> = new Set<DorongArenaId>([
  'pulau_awan',
  'gletser_licin',
  'palang_putar',
  'kawah_trampolin',
]);

export function getSelectedDorongArenaId(): DorongArenaId {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      const raw = window.localStorage.getItem(STORAGE_ARENA_KEY);
      if (raw && VALID_ARENAS.has(raw)) {
        return raw as DorongArenaId;
      }
    }
  } catch {
    // Ignore storage errors
  }
  return 'pulau_awan';
}

export function setSelectedDorongArenaId(id: DorongArenaId): void {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(STORAGE_ARENA_KEY, id);
    }
  } catch {
    // Ignore storage errors
  }
}

export function getSelectedDorongMode(): DorongModeId {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      const raw = window.localStorage.getItem(STORAGE_MODE_KEY);
      if (raw === 'last-standing' || raw === 'ko-mania') {
        return raw;
      }
    }
  } catch {
    // Ignore storage errors
  }
  return 'last-standing';
}

export function setSelectedDorongMode(mode: DorongModeId): void {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(STORAGE_MODE_KEY, mode);
    }
  } catch {
    // Ignore storage errors
  }
}
