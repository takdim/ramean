export const BALAP_LIAR_CONFIG = {
  // Race structure
  totalLaps: 3,
  countdownSec: 3,
  finishGraceSec: 15,
  fixedDt: 1 / 60,
  maxAccumulatorDt: 0.1,

  // Car dimensions & collisions
  carRadius: 20,
  carCollisionRestitution: 0.35,
  carCollisionKnockback: 45,

  // Arcade longitudinal dynamics (world units / sec)
  maxSpeed: 470,
  baseAccel: 400,
  brakeDecel: 540,
  minBrakeCrawlSpeed: 85, // keeps hairpin braking nimble without stalling
  quadraticDrag: 0.00055,
  offRoadSpeedMult: 0.55,
  offRoadAccelMult: 0.65,
  speedToKmhFactor: 0.42, // 470 u/s ≈ 197 km/h; nitro/boost ≈ 265+ km/h

  // Steering & lateral drift friction (tuned for tight Kampung hairpins + smooth city curves)
  steerSmoothingRate: 14.5,
  maxTurnRate: 3.3, // rad/s
  turnRefSpeed: 130,
  minHairpinTurnScale: 0.55, // responsive low-speed turning in tight hairpins
  driftTurnBonus: 1.22, // sharper turn-in when braking/drifting into hairpins
  highSpeedTurnDamp: 0.24,
  lateralGripAsphalt: 7.4,
  lateralGripDrift: 3.1,
  lateralGripGrass: 4.4,
  lateralGripOil: 1.4,

  // Nitro system
  nitroSpeedBonus: 0.34,
  nitroAccelBonus: 0.55,
  nitroMinActivate: 0.2,
  nitroDrainRate: 0.55,
  nitroRegenRate: 0.14,
  nitroRegenDelaySec: 0.6,

  // Optional track pickups (spawned from track JSON)
  pickupsEnabled: true,
  boostPadDurationSec: 1.15,
  boostPadSpeedBonus: 0.38,
  boostPadCooldownSec: 0.6,
  oilSpinDurationSec: 0.9,
  oilSpeedMult: 0.58,
  oilRespawnSec: 5.0,
  shieldDurationSec: 4.5,
  shieldRespawnSec: 8.0,

  // Off-road respawn
  respawnDelaySec: 1.5,

  // Mild rubber-banding (configurable, set false to disable)
  rubberBandEnabled: true,
  rubberBandSlopePerLap: 0.14,
  rubberBandMaxBonus: 0.12,

  // Shared camera
  cameraMinZoom: 0.42,
  cameraMaxZoom: 1.12,
  cameraPaddingWorld: 260,
  cameraDamping: 5.5,

  // Slow-motion instant replay of winner crossing the line
  replayPreTicks: 95, // ~1.6s race time before finish crossing
  replayPostTicks: 25, // ~0.4s race time after crossing
  replayTimeScale: 0.35, // 0.35x slow-motion (~3.4s real playback)

  // Track sampling resolution
  trackSamplesPerSegment: 24,
} as const;

export type BalapLiarConfig = {
  readonly totalLaps: number;
  readonly countdownSec: number;
  readonly finishGraceSec: number;
  readonly fixedDt: number;
  readonly maxAccumulatorDt: number;
  readonly carRadius: number;
  readonly carCollisionRestitution: number;
  readonly carCollisionKnockback: number;
  readonly maxSpeed: number;
  readonly baseAccel: number;
  readonly brakeDecel: number;
  readonly minBrakeCrawlSpeed: number;
  readonly quadraticDrag: number;
  readonly offRoadSpeedMult: number;
  readonly offRoadAccelMult: number;
  readonly speedToKmhFactor: number;
  readonly steerSmoothingRate: number;
  readonly maxTurnRate: number;
  readonly turnRefSpeed: number;
  readonly minHairpinTurnScale: number;
  readonly driftTurnBonus: number;
  readonly highSpeedTurnDamp: number;
  readonly lateralGripAsphalt: number;
  readonly lateralGripDrift: number;
  readonly lateralGripGrass: number;
  readonly lateralGripOil: number;
  readonly nitroSpeedBonus: number;
  readonly nitroAccelBonus: number;
  readonly nitroMinActivate: number;
  readonly nitroDrainRate: number;
  readonly nitroRegenRate: number;
  readonly nitroRegenDelaySec: number;
  readonly pickupsEnabled: boolean;
  readonly boostPadDurationSec: number;
  readonly boostPadSpeedBonus: number;
  readonly boostPadCooldownSec: number;
  readonly oilSpinDurationSec: number;
  readonly oilSpeedMult: number;
  readonly oilRespawnSec: number;
  readonly shieldDurationSec: number;
  readonly shieldRespawnSec: number;
  readonly respawnDelaySec: number;
  readonly rubberBandEnabled: boolean;
  readonly rubberBandSlopePerLap: number;
  readonly rubberBandMaxBonus: number;
  readonly cameraMinZoom: number;
  readonly cameraMaxZoom: number;
  readonly cameraPaddingWorld: number;
  readonly cameraDamping: number;
  readonly replayPreTicks: number;
  readonly replayPostTicks: number;
  readonly replayTimeScale: number;
  readonly trackSamplesPerSegment: number;
};
