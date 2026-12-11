export const DAPUR_RUSUH_CONFIG = {
  // Match timing
  levelDurationSec: 180,
  countdownSec: 3,
  fixedDt: 1 / 60,
  maxAccumulatorDt: 0.1,

  // Chef movement & soft collisions (in tile units)
  playerRadius: 0.34,
  moveSpeed: 4.2, // tiles/sec
  inputSmoothing: 18, // exponential 1/sec
  interactReach: 0.85, // tiles ahead of chef center
  handoverReach: 1.15, // max distance for direct chef-to-chef handover
  softPushForce: 2.0,
  softPushDamping: 9.0,

  // Station work & cooking timers
  chopDurationSec: 2.0,
  washDurationSec: 2.2,
  burnGraceSec: 5.5, // time after cooked/ready before burning into gosong
  burnWarningSec: 3.0, // warning window right before burnt
  burntCleanSec: 3.0, // wait duration after trashing burnt cookware
  plateReturnDelaySec: 5.0,
  burnHapticCooldownMs: 1200,
  burnSfxCooldownMs: 1500,

  // Orders & cooperative scoring
  maxActiveOrders: 4,
  initialOrders: 2,
  orderSpawnIntervalSec: 18.0,
  expiredOrderPenalty: 40,
  maxTimeBonus: 50,
  tipPerComboStep: 15,
  maxComboTip: 60,

  // Hazard defaults & Mode Kacau multiplier
  chaosHazardMultiplier: 2.0,
  defaultBlackoutDurationSec: 5.0,

  // Active 3D Overcooked mechanics: Dash, Throw & Cat Chase
  dashSpeedMult: 2.35,
  dashDurationSec: 0.16,
  dashCooldownSec: 1.05,
  throwDistanceTiles: 3.3,
  throwDurationSec: 0.36,
  throwPeakHeight: 1.35,
  throwDunkBonus: 15,
  catChaseBonus: 25,
  floorPickupReach: 1.05,
} as const;

export type DapurRusuhConfig = {
  readonly levelDurationSec: number;
  readonly countdownSec: number;
  readonly fixedDt: number;
  readonly maxAccumulatorDt: number;
  readonly playerRadius: number;
  readonly moveSpeed: number;
  readonly inputSmoothing: number;
  readonly interactReach: number;
  readonly handoverReach: number;
  readonly softPushForce: number;
  readonly softPushDamping: number;
  readonly chopDurationSec: number;
  readonly washDurationSec: number;
  readonly burnGraceSec: number;
  readonly burnWarningSec: number;
  readonly burntCleanSec: number;
  readonly plateReturnDelaySec: number;
  readonly burnHapticCooldownMs: number;
  readonly burnSfxCooldownMs: number;
  readonly maxActiveOrders: number;
  readonly initialOrders: number;
  readonly orderSpawnIntervalSec: number;
  readonly expiredOrderPenalty: number;
  readonly maxTimeBonus: number;
  readonly tipPerComboStep: number;
  readonly maxComboTip: number;
  readonly chaosHazardMultiplier: number;
  readonly defaultBlackoutDurationSec: number;
  readonly dashSpeedMult: number;
  readonly dashDurationSec: number;
  readonly dashCooldownSec: number;
  readonly throwDistanceTiles: number;
  readonly throwDurationSec: number;
  readonly throwPeakHeight: number;
  readonly throwDunkBonus: number;
  readonly catChaseBonus: number;
  readonly floorPickupReach: number;
};

export type IngredientId =
  | 'teh'
  | 'es'
  | 'mie'
  | 'telur'
  | 'sawi'
  | 'nasi'
  | 'ayam'
  | 'kacang'
  | 'bakso'
  | 'tahu';

export type PrepState = 'raw' | 'chopped';
export type CookwareKind = 'pot' | 'pan' | 'grill' | 'simmer_pot' | 'bowl';

export interface IngredientMeta {
  id: IngredientId;
  label: string;
  icon: string;
  color: string;
  choppable: boolean;
}

export const INGREDIENT_CATALOG: Record<IngredientId, IngredientMeta> = {
  teh: { id: 'teh', label: 'Teh', icon: '🍵', color: '#D97706', choppable: false },
  es: { id: 'es', label: 'Es Batu', icon: '🧊', color: '#4CC9F0', choppable: false },
  mie: { id: 'mie', label: 'Mie', icon: '🍝', color: '#F59E0B', choppable: false },
  telur: { id: 'telur', label: 'Telur', icon: '🥚', color: '#FDE68A', choppable: false },
  sawi: { id: 'sawi', label: 'Sawi', icon: '🥬', color: '#22C55E', choppable: true },
  nasi: { id: 'nasi', label: 'Nasi', icon: '🍚', color: '#F8FAFC', choppable: false },
  ayam: { id: 'ayam', label: 'Ayam', icon: '🍗', color: '#F97316', choppable: true },
  kacang: { id: 'kacang', label: 'Bumbu Kacang', icon: '🥜', color: '#B45309', choppable: false },
  bakso: { id: 'bakso', label: 'Bakso', icon: '🍡', color: '#A8A29E', choppable: false },
  tahu: { id: 'tahu', label: 'Tahu', icon: '🧈', color: '#FEF08A', choppable: true },
};
