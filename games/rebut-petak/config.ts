export const REBUT_PETAK_CONFIG = {
  // Match timing
  matchDurationSec: 75,
  overtimeDurationSec: 10,
  countdownSec: 3,
  endZoomOutSec: 2.8,
  fixedDt: 1 / 60,
  maxAccumulatorDt: 0.1,

  // Grid scaling table by player count
  gridSmall: { maxPlayers: 3, cols: 12, rows: 8 },
  gridMedium: { maxPlayers: 5, cols: 14, rows: 9 },
  gridLarge: { maxPlayers: 8, cols: 16, rows: 10 },

  // Movement, smoothing & soft player collisions (in tile units)
  playerRadius: 0.36,
  baseSpeed: 4.3, // tiles/sec
  inputSmoothing: 16, // exponential 1/sec
  knockbackImpulse: 2.2,
  knockbackDamping: 8.5,

  // Dash action button
  dashDurationSec: 0.35,
  dashSpeedMult: 2.35,
  dashCooldownSec: 4.0,

  // Claim & lock rules
  tileLockSec: 1.5,
  goldenLockSec: 3.0,
  goldenScoreWeight: 3,
  overtimeScoreMult: 2,
  tilePopDurationSec: 0.24,
  streakWindowSec: 2.0,
  streakHapticStep: 5, // pulse every 5 consecutive claims
  stolenHapticCooldownMs: 900,

  // Pickups (seeded RNG)
  pickupSpawnIntervalSec: 8.0,
  maxActivePickups: 2,
  pickupRadius: 0.42,
  paintBombRadius: 1, // 3x3 square
  shieldRadius: 2, // 2-tile radius
  shieldLockSec: 5.0,

  // Rubber-banding (configurable; set enabled: false to disable)
  rubberBandEnabled: true,
  rubberBandThresholdRatio: 0.5, // players below 50% of leader score
  rubberBandSpeedBonus: 0.1, // +10% move speed
  rubberBandSpawnBias: 0.65, // bias pickup spawns near trailing players

  // Optional 2-team mode (default off; auto-balances players into 2 teams)
  teamMode: false,
} as const;

export type RebutPetakConfig = {
  readonly matchDurationSec: number;
  readonly overtimeDurationSec: number;
  readonly countdownSec: number;
  readonly endZoomOutSec: number;
  readonly fixedDt: number;
  readonly maxAccumulatorDt: number;
  readonly gridSmall: { readonly maxPlayers: number; readonly cols: number; readonly rows: number };
  readonly gridMedium: { readonly maxPlayers: number; readonly cols: number; readonly rows: number };
  readonly gridLarge: { readonly maxPlayers: number; readonly cols: number; readonly rows: number };
  readonly playerRadius: number;
  readonly baseSpeed: number;
  readonly inputSmoothing: number;
  readonly knockbackImpulse: number;
  readonly knockbackDamping: number;
  readonly dashDurationSec: number;
  readonly dashSpeedMult: number;
  readonly dashCooldownSec: number;
  readonly tileLockSec: number;
  readonly goldenLockSec: number;
  readonly goldenScoreWeight: number;
  readonly overtimeScoreMult: number;
  readonly tilePopDurationSec: number;
  readonly streakWindowSec: number;
  readonly streakHapticStep: number;
  readonly stolenHapticCooldownMs: number;
  readonly pickupSpawnIntervalSec: number;
  readonly maxActivePickups: number;
  readonly pickupRadius: number;
  readonly paintBombRadius: number;
  readonly shieldRadius: number;
  readonly shieldLockSec: number;
  readonly rubberBandEnabled: boolean;
  readonly rubberBandThresholdRatio: number;
  readonly rubberBandSpeedBonus: number;
  readonly rubberBandSpawnBias: number;
  readonly teamMode: boolean;
};

export interface GridDimensions {
  cols: number;
  rows: number;
}

export function getGridDimensions(
  playerCount: number,
  config: RebutPetakConfig = REBUT_PETAK_CONFIG,
): GridDimensions {
  if (playerCount <= config.gridSmall.maxPlayers) {
    return { cols: config.gridSmall.cols, rows: config.gridSmall.rows };
  }
  if (playerCount <= config.gridMedium.maxPlayers) {
    return { cols: config.gridMedium.cols, rows: config.gridMedium.rows };
  }
  return { cols: config.gridLarge.cols, rows: config.gridLarge.rows };
}

export const TEAM_PALETTE = {
  A: { id: 'team-A', name: 'Tim Api', colors: ['#FF6B4A', '#FF8E3C', '#FF4D8D', '#FFD23F'] },
  B: { id: 'team-B', name: 'Tim Es', colors: ['#4CC9F0', '#2EC4B6', '#9B6BFF', '#A6E22E'] },
} as const;
