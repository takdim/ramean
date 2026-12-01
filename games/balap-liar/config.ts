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
  baseAccel: 390,
  brakeDecel: 540,
  quadraticDrag: 0.00055,
  offRoadSpeedMult: 0.55,
  offRoadAccelMult: 0.65,
  speedToKmhFactor: 0.42, // 470 u/s ≈ 197 km/h; nitro ≈ 265 km/h

  // Steering & lateral drift friction
  steerSmoothingRate: 14.0, // exponential responsiveness (1/s)
  maxTurnRate: 3.15, // rad/s
  turnRefSpeed: 135, // full turning authority above this speed
  highSpeedTurnDamp: 0.24, // slight turn dampening at max speed for stability
  lateralGripAsphalt: 7.4, // normal grip (higher = less drift)
  lateralGripDrift: 3.1, // brake/drift grip (light controlled slide)
  lateralGripGrass: 4.4,

  // Nitro system
  nitroSpeedBonus: 0.34, // +34% top speed
  nitroAccelBonus: 0.55, // +55% acceleration
  nitroMinActivate: 0.2,
  nitroDrainRate: 0.55, // /sec
  nitroRegenRate: 0.14, // /sec
  nitroRegenDelaySec: 0.6,

  // Off-road respawn
  respawnDelaySec: 1.5,

  // Mild rubber-banding (set enabled: false to turn off completely)
  rubberBandEnabled: true,
  rubberBandSlopePerLap: 0.14, // +14% per full lap behind leader
  rubberBandMaxBonus: 0.12, // capped at mild +12%

  // Shared camera
  cameraMinZoom: 0.44,
  cameraMaxZoom: 1.12,
  cameraPaddingWorld: 260,
  cameraDamping: 5.5,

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
  readonly quadraticDrag: number;
  readonly offRoadSpeedMult: number;
  readonly offRoadAccelMult: number;
  readonly speedToKmhFactor: number;
  readonly steerSmoothingRate: number;
  readonly maxTurnRate: number;
  readonly turnRefSpeed: number;
  readonly highSpeedTurnDamp: number;
  readonly lateralGripAsphalt: number;
  readonly lateralGripDrift: number;
  readonly lateralGripGrass: number;
  readonly nitroSpeedBonus: number;
  readonly nitroAccelBonus: number;
  readonly nitroMinActivate: number;
  readonly nitroDrainRate: number;
  readonly nitroRegenRate: number;
  readonly nitroRegenDelaySec: number;
  readonly respawnDelaySec: number;
  readonly rubberBandEnabled: boolean;
  readonly rubberBandSlopePerLap: number;
  readonly rubberBandMaxBonus: number;
  readonly cameraMinZoom: number;
  readonly cameraMaxZoom: number;
  readonly cameraPaddingWorld: number;
  readonly cameraDamping: number;
  readonly trackSamplesPerSegment: number;
};
