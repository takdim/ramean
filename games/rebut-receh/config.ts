export type RecehMapId =
  | 'pasar_koin'
  | 'teluk_bajak_laut'
  | 'kuil_emas'
  | 'kota_neon';

export type RecehModeId = 'rebutan' | 'tim-emas';

export interface RecehModeMeta {
  id: RecehModeId;
  name: string;
  badge: string;
  description: string;
}

export const RECEH_MODES: Record<RecehModeId, RecehModeMeta> = {
  rebutan: {
    id: 'rebutan',
    name: 'Rebutan Sultan',
    badge: '👑 Rebutan (FFA)',
    description:
      'Semua sendiri-sendiri! Dash buat rampok koin lawan, hancurkan peti harta, & rebut gelar Sultan Receh!',
  },
  'tim-emas': {
    id: 'tim-emas',
    name: 'Tim Emas vs Rubi',
    badge: '⚔️ Tim Brankas (2 Tim)',
    description:
      'Dua tim berebut koin & isi brankas! Setor koin ke brankas timmu untuk bonus +20% dan amankan dari rampokan!',
  },
};

export interface RebutRecehConfig {
  fixedDt: number;
  maxAccumulatorDt: number;
  countdownSec: number;
  matchDurationSec: number;
  feverLastSec: number;

  stickDeadzone: number;
  playerRadius: number;
  playerHeight: number;
  moveAccel: number;
  maxMoveSpeed: number;
  linearDrag: number;
  airDrag: number;
  gravity: number;

  jumpVelocity: number;
  coyoteTimeSec: number;
  jumpBufferSec: number;
  trampolineBounceVy: number;
  boosterSpeedMult: number;
  puddleSlowMult: number;

  dashSpeed: number;
  dashDurationSec: number;
  dashCooldownSec: number;
  dashStealMin: number;
  dashStealMax: number;
  dashKnockback: number;
  dashStunSec: number;
  dashInvulnVictimSec: number;

  blobRestitution: number;
  wallRestitution: number;

  silverValue: number;
  goldValue: number;
  diamondValue: number;
  crownValue: number;
  initialCoins: number;
  maxActiveCoins: number;
  coinSpawnIntervalSec: number;
  feverCoinSpawnIntervalSec: number;
  coinLifetimeSec: number;

  crateSpawnIntervalSec: number;
  feverCrateSpawnIntervalSec: number;
  maxActiveCrates: number;
  crateFallHeight: number;
  crateFallSpeed: number;
  crateRadius: number;
  crateMaxHp: number;

  bombRadius: number;
  bombGraceSec: number;
  bombSpawnIntervalSec: number;
  feverBombSpawnIntervalSec: number;
  maxActiveBombs: number;
  bombLifetimeSec: number;
  bombBlinkWarningSec: number;
  bombExplosionRadius: number;
  bombJumpClearHeight: number;
  bombDropRatio: number;
  bombDropMin: number;
  bombDropMax: number;
  bombKnockback: number;
  bombKnockbackVy: number;
  bombStunSec: number;
  bombInvulnSec: number;

  powerupSpawnIntervalSec: number;
  maxActivePowerups: number;
  magnetDurationSec: number;
  magnetPullRadius: number;
  magnetPullSpeed: number;
  shieldDurationSec: number;

  droppedCoinScatterSpeed: number;
  droppedCoinScatterVy: number;
  droppedCoinVictimLockSec: number;
  comboWindowSec: number;
  vaultDepositMinCoins: number;
  vaultDepositBonusRatio: number;
}

export const REBUT_RECEH_CONFIG: RebutRecehConfig = {
  fixedDt: 1 / 60,
  maxAccumulatorDt: 0.1,
  countdownSec: 3,
  matchDurationSec: 60,
  feverLastSec: 15,

  stickDeadzone: 0.12,
  playerRadius: 0.56,
  playerHeight: 1.32,
  moveAccel: 38,
  maxMoveSpeed: 7.6,
  linearDrag: 6.2,
  airDrag: 1.7,
  gravity: 30,

  jumpVelocity: 11.4,
  coyoteTimeSec: 0.13,
  jumpBufferSec: 0.13,
  trampolineBounceVy: 16.4,
  boosterSpeedMult: 1.62,
  puddleSlowMult: 0.56,

  dashSpeed: 17.8,
  dashDurationSec: 0.24,
  dashCooldownSec: 1.55,
  dashStealMin: 2,
  dashStealMax: 3,
  dashKnockback: 11.2,
  dashStunSec: 0.45,
  dashInvulnVictimSec: 0.9,

  blobRestitution: 0.48,
  wallRestitution: 0.42,

  silverValue: 1,
  goldValue: 3,
  diamondValue: 5,
  crownValue: 8,
  initialCoins: 14,
  maxActiveCoins: 38,
  coinSpawnIntervalSec: 0.72,
  feverCoinSpawnIntervalSec: 0.34,
  coinLifetimeSec: 22,

  crateSpawnIntervalSec: 6.0,
  feverCrateSpawnIntervalSec: 2.8,
  maxActiveCrates: 4,
  crateFallHeight: 11.5,
  crateFallSpeed: 4.8,
  crateRadius: 0.82,
  crateMaxHp: 2,

  bombRadius: 0.54,
  bombGraceSec: 3.5,
  bombSpawnIntervalSec: 4.2,
  feverBombSpawnIntervalSec: 3.1,
  maxActiveBombs: 5,
  bombLifetimeSec: 7.5,
  bombBlinkWarningSec: 2.0,
  bombExplosionRadius: 3.3,
  bombJumpClearHeight: 0.95,
  bombDropRatio: 0.32,
  bombDropMin: 2,
  bombDropMax: 7,
  bombKnockback: 12.6,
  bombKnockbackVy: 8.6,
  bombStunSec: 0.58,
  bombInvulnSec: 1.45,

  powerupSpawnIntervalSec: 8.5,
  maxActivePowerups: 2,
  magnetDurationSec: 7.0,
  magnetPullRadius: 5.0,
  magnetPullSpeed: 16.0,
  shieldDurationSec: 9.0,

  droppedCoinScatterSpeed: 6.4,
  droppedCoinScatterVy: 7.6,
  droppedCoinVictimLockSec: 0.55,
  comboWindowSec: 2.4,
  vaultDepositMinCoins: 5,
  vaultDepositBonusRatio: 0.2,
};

const STORAGE_MAP_KEY = 'ramean:rebut-receh:map';
const STORAGE_MODE_KEY = 'ramean:rebut-receh:mode';

const VALID_MAPS: ReadonlySet<string> = new Set<RecehMapId>([
  'pasar_koin',
  'teluk_bajak_laut',
  'kuil_emas',
  'kota_neon',
]);

export function getSelectedRecehMapId(): RecehMapId {
  try {
    const raw = window.localStorage.getItem(STORAGE_MAP_KEY);
    if (raw && VALID_MAPS.has(raw)) return raw as RecehMapId;
  } catch {
    // Ignore storage errors in headless / private mode
  }
  return 'pasar_koin';
}

export function setSelectedRecehMapId(id: RecehMapId): void {
  try {
    window.localStorage.setItem(STORAGE_MAP_KEY, id);
  } catch {
    // Ignore storage errors
  }
}

export function getSelectedRecehMode(): RecehModeId {
  try {
    const raw = window.localStorage.getItem(STORAGE_MODE_KEY);
    if (raw === 'rebutan' || raw === 'tim-emas') return raw;
  } catch {
    // Ignore storage errors
  }
  return 'rebutan';
}

export function setSelectedRecehMode(mode: RecehModeId): void {
  try {
    window.localStorage.setItem(STORAGE_MODE_KEY, mode);
  } catch {
    // Ignore storage errors
  }
}
