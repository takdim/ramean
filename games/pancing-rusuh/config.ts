import speciesRaw from './species.json';

export type PancingPresetId = 'santai' | 'normal' | 'rusuh';
export type PancingModeId = 'lomba' | 'kuota' | 'boss';
export type PancingVenueId = 'dermaga_senja' | 'teluk_karang' | 'samudra_badai' | 'kolam_lampion';
export type BaitId = 'cacing' | 'udang' | 'roti';
export type FishSizeClass = 'small' | 'medium' | 'large' | 'boss';

export interface PancingVenueMeta {
  readonly id: PancingVenueId;
  readonly label: string;
  readonly badge: string;
  readonly description: string;
  readonly skyColor: number;
  readonly fogColor: number;
  readonly fogDensity: number;
  readonly waterColor: number;
  readonly waterDeepColor: number;
  readonly seabedColor: number;
  readonly foamColor: number;
  readonly dockPlankColor: number;
  readonly dockPostColor: number;
  readonly sunColor: number;
  readonly sunIntensity: number;
  readonly hemiSkyColor: number;
  readonly hemiGroundColor: number;
  readonly hemiIntensity: number;
  readonly waveAmp: number;
  readonly waveSpeed: number;
  readonly hasLightning: boolean;
  readonly isNight: boolean;
}

export const PANCING_VENUES: Record<PancingVenueId, PancingVenueMeta> = {
  dermaga_senja: {
    id: 'dermaga_senja',
    label: 'Dermaga Danau Senja',
    badge: '🌅 Danau Senja',
    description: 'Pohon pinus, lentera kayu hangat, dan air toska jernih di bawah langit senja.',
    skyColor: 0xffa06b,
    fogColor: 0xf4a278,
    fogDensity: 0.0085,
    waterColor: 0x1ca9c9,
    waterDeepColor: 0x0b4f6c,
    seabedColor: 0x134e5e,
    foamColor: 0xfff1d6,
    dockPlankColor: 0xb6723b,
    dockPostColor: 0x6b3e1e,
    sunColor: 0xffcf87,
    sunIntensity: 1.65,
    hemiSkyColor: 0xffc89c,
    hemiGroundColor: 0x2b4c59,
    hemiIntensity: 0.95,
    waveAmp: 0.16,
    waveSpeed: 1.45,
    hasLightning: false,
    isNight: false,
  },
  teluk_karang: {
    id: 'teluk_karang',
    label: 'Teluk Karang Tropis',
    badge: '🏝️ Teluk Karang',
    description: 'Pantai berpasir, terumbu karang warna-warni, perahu nelayan, dan air biru kristal.',
    skyColor: 0x7dd3fc,
    fogColor: 0xa5e8ff,
    fogDensity: 0.0068,
    waterColor: 0x22d3ee,
    waterDeepColor: 0x0284c7,
    seabedColor: 0xe6c993,
    foamColor: 0xffffff,
    dockPlankColor: 0xd9b382,
    dockPostColor: 0x8b6844,
    sunColor: 0xfff8dc,
    sunIntensity: 1.85,
    hemiSkyColor: 0xdbf4ff,
    hemiGroundColor: 0x99d5c9,
    hemiIntensity: 1.15,
    waveAmp: 0.2,
    waveSpeed: 1.65,
    hasLightning: false,
    isNight: false,
  },
  samudra_badai: {
    id: 'samudra_badai',
    label: 'Samudra Badai',
    badge: '⛈️ Samudra Badai',
    description: 'Langit badai dramatis, mercusuar berputar, kilat atmosferik, dan ombak 3D tinggi!',
    skyColor: 0x24344d,
    fogColor: 0x293b56,
    fogDensity: 0.0115,
    waterColor: 0x1e4a6d,
    waterDeepColor: 0x0b1f36,
    seabedColor: 0x0c1b2e,
    foamColor: 0xdbeafe,
    dockPlankColor: 0x5c4738,
    dockPostColor: 0x362a22,
    sunColor: 0x93c5fd,
    sunIntensity: 1.15,
    hemiSkyColor: 0x64748b,
    hemiGroundColor: 0x0f172a,
    hemiIntensity: 0.85,
    waveAmp: 0.36,
    waveSpeed: 2.35,
    hasLightning: true,
    isNight: true,
  },
  kolam_lampion: {
    id: 'kolam_lampion',
    label: 'Kolam Lampion Malam',
    badge: '🏮 Kolam Lampion',
    description: 'Dermaga bambu, lampion merah-emas mengapung, dan ikan koi bercahaya di bawah bulan.',
    skyColor: 0x131b3a,
    fogColor: 0x1a2448,
    fogDensity: 0.0095,
    waterColor: 0x115e6d,
    waterDeepColor: 0x062733,
    seabedColor: 0x08232c,
    foamColor: 0xfde68a,
    dockPlankColor: 0x8f5b34,
    dockPostColor: 0x991b1b,
    sunColor: 0xcbd5ff,
    sunIntensity: 0.95,
    hemiSkyColor: 0x4f46e5,
    hemiGroundColor: 0x3b1d1d,
    hemiIntensity: 0.78,
    waveAmp: 0.1,
    waveSpeed: 1.05,
    hasLightning: false,
    isNight: true,
  },
};

export const PANCING_VENUE_LIST: readonly PancingVenueMeta[] = [
  PANCING_VENUES.dermaga_senja,
  PANCING_VENUES.teluk_karang,
  PANCING_VENUES.samudra_badai,
  PANCING_VENUES.kolam_lampion,
];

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

  // Active Skill Bonuses (Sweet-Spot Ripples & Quick-Strike Reflex)
  sweetSpotCount: 2,
  sweetSpotRadius: 78,
  sweetSpotLifeSec: 11.5,
  sweetSpotBiteBoost: 1.85,
  sweetSpotBonusPoints: 25,
  quickStrikeWindowSec: 0.35,
  quickStrikeStaminaPct: 0.22,
  quickStrikeBossStaminaPct: 0.12,
  quickStrikeBonusPoints: 15,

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

// Host lobby mode, preset & 3D venue selection (zero protocol/interface change)
let selectedPancingMode: PancingModeId = 'lomba';
let selectedPancingPreset: PancingPresetId = 'normal';
let selectedPancingVenue: PancingVenueId = 'dermaga_senja';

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

export function getSelectedPancingVenue(): PancingVenueId {
  return selectedPancingVenue;
}

export function setSelectedPancingVenue(venue: PancingVenueId): void {
  selectedPancingVenue = venue;
}
