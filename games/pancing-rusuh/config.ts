import speciesRaw from './species.json';

export type PancingPresetId = 'santai' | 'normal' | 'rusuh';
export type PancingModeId = 'lomba' | 'kuota' | 'boss';
export type BaitId = 'cacing' | 'udang' | 'roti';
export type FishSizeClass = 'small' | 'medium' | 'large' | 'boss';

export interface SpeciesDefinition {
  readonly id: string;
  readonly name: string;
  readonly icon: string;
  readonly sizeClass: FishSizeClass;
  readonly sizeCmRange: readonly [number, number];
  readonly value: number;
  readonly speed: number;
  readonly strength: number;
  readonly stamina: number;
  readonly bite_rate: number;
  readonly rarity: number;
  readonly depth: readonly [number, number];
  readonly preferredBait: BaitId;
  readonly schooling: boolean;
  readonly isJunk: boolean;
  readonly color: string;
}

export interface BaitMeta {
  readonly id: BaitId;
  readonly label: string;
  readonly icon: string;
  readonly desc: string;
}

export const BAIT_CATALOG: readonly BaitMeta[] = [
  { id: 'cacing', label: 'Cacing', icon: '🪱', desc: 'Disukai Lele & cepat digigit' },
  { id: 'udang', label: 'Udang', icon: '🦐', desc: 'Menarik Kakap, Tuna & Boss' },
  { id: 'roti', label: 'Roti', icon: '🍞', desc: 'Menarik Teri, Bandeng, Gurame & Koi' },
];

export const SPECIES_LIST: readonly SpeciesDefinition[] =
  speciesRaw.species as unknown as SpeciesDefinition[];

export const BOSS_SPECIES: SpeciesDefinition =
  speciesRaw.boss as unknown as SpeciesDefinition;

export interface PancingPresetValues {
  readonly label: string;
  readonly badge: string;
  readonly description: string;
  readonly targetFishCount: number;
  readonly strikeWindowSec: number;
  readonly difficultyScale: number;
  readonly redZoneGraceSec: number;
  readonly pacingBoostStartSec: number;
  readonly pacingMaxWaitSec: number;
  readonly pelikanEnabled: boolean;
  readonly pelikanIntervalSec: number;
  readonly uburEnabled: boolean;
  readonly uburIntervalSec: number;
  readonly ombakEnabled: boolean;
  readonly ombakIntervalSec: number;
}

export const PANCING_RUSUH_PRESETS: Record<PancingPresetId, PancingPresetValues> = {
  santai: {
    label: 'Santai',
    badge: '🌿 Santai',
    description: 'Jendela STRIKE lega, tegangan lebih jinak, cuma Ombak ringan.',
    targetFishCount: 18,
    strikeWindowSec: 1.5,
    difficultyScale: 0.78,
    redZoneGraceSec: 1.0,
    pacingBoostStartSec: 4.0,
    pacingMaxWaitSec: 8.5,
    pelikanEnabled: false,
    pelikanIntervalSec: 32,
    uburEnabled: false,
    uburIntervalSec: 36,
    ombakEnabled: true,
    ombakIntervalSec: 26,
  },
  normal: {
    label: 'Normal',
    badge: '🎣 Normal',
    description: 'Tarikan seimbang, Ombak + Pelikan pencuri aktif, boss di detik 40.',
    targetFishCount: 20,
    strikeWindowSec: 1.2,
    difficultyScale: 1.0,
    redZoneGraceSec: 0.8,
    pacingBoostStartSec: 4.5,
    pacingMaxWaitSec: 9.5,
    pelikanEnabled: true,
    pelikanIntervalSec: 22,
    uburEnabled: false,
    uburIntervalSec: 28,
    ombakEnabled: true,
    ombakIntervalSec: 22,
  },
  rusuh: {
    label: 'Rusuh',
    badge: '🌊 Rusuh',
    description: 'Ikan lebih kuat + Pelikan, Ubur-ubur pemutus senar, & Ombak deras!',
    targetFishCount: 24,
    strikeWindowSec: 1.0,
    difficultyScale: 1.28,
    redZoneGraceSec: 0.65,
    pacingBoostStartSec: 4.0,
    pacingMaxWaitSec: 9.0,
    pelikanEnabled: true,
    pelikanIntervalSec: 16,
    uburEnabled: true,
    uburIntervalSec: 18,
    ombakEnabled: true,
    ombakIntervalSec: 16,
  },
};

export const PANCING_RUSUH_CONFIG = {
  // Arena logical 2D plane (dock along top edge y = 0..dockY, water y = dockY..worldHeight)
  worldWidth: 1200,
  worldHeight: 700,
  dockY: 136,
  waterMinY: 170,
  waterMaxY: 668,

  // Timing
  fixedDt: 1 / 60,
  maxAccumulatorDt: 0.1,
  roundDurationSec: 90,
  totalRounds: 3,
  countdownSec: 3,
  roundIntermissionSec: 3.2,

  // Phase timeouts (guarantee no player is ever stuck in any phase)
  castAnimSec: 0.42,
  waitTimeoutSec: 18.0,
  reelTimeoutSec: 25.0,
  catchPopupSec: 1.2,
  snapNoticeSec: 1.0,

  // Cast & Bite
  minCastDepth: 0.14,
  maxCastDepth: 0.92,
  biteRadius: 68,
  approachTickRadius: 118,
  preferredBaitBonus: 1.65,
  biteCheckIntervalSec: 0.25,

  // Tension & Reel physics
  reelTensionRiseBase: 0.44,
  reelTensionRelax: 0.48,
  redZoneThreshold: 0.80,
  optimalZoneMin: 0.40,
  staminaDrainBase: 26.0,
  fishDirChangeMinSec: 1.1,
  fishDirChangeMaxSec: 2.3,

  // Hazards & Boss
  hazardTelegraphSec: 2.0,
  pelikanSwoopSec: 2.3,
  uburRadius: 28,
  uburSpeed: 92,
  ombakDurationSec: 2.2,
  ombakPushSpeed: 105,
  bossSpawnTimeSec: 40.0,
  bossDurationSec: 32.0,

  // Active preset defaults
  ...PANCING_RUSUH_PRESETS.normal,
} as const;

type WidenPrimitives<T> = {
  readonly [K in keyof T]: T[K] extends number
    ? number
    : T[K] extends boolean
      ? boolean
      : T[K] extends string
        ? string
        : T[K];
};

export type PancingRusuhConfig = WidenPrimitives<typeof PANCING_RUSUH_CONFIG>;

export function buildPancingConfig(
  preset: PancingPresetId = 'normal',
  overrides: Partial<PancingRusuhConfig> = {},
): PancingRusuhConfig {
  return {
    ...PANCING_RUSUH_CONFIG,
    ...PANCING_RUSUH_PRESETS[preset],
    ...overrides,
  };
}

export function computeCoopQuota(playerCount: number): number {
  return Math.max(220, playerCount * 145);
}

// Host lobby mode & preset selection (zero protocol/interface change)
let selectedPancingMode: PancingModeId = 'lomba';
let selectedPancingPreset: PancingPresetId = 'normal';

export function getSelectedPancingMode(): PancingModeId {
  return selectedPancingMode;
}

export function setSelectedPancingMode(mode: PancingModeId): void {
  selectedPancingMode = mode;
}

export function getSelectedPancingPreset(): PancingPresetId {
  return selectedPancingPreset;
}

export function setSelectedPancingPreset(preset: PancingPresetId): void {
  selectedPancingPreset = preset;
}
