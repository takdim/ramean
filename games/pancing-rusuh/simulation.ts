import type { AvatarId, GameResult, PlayerPublic } from '@ramean/shared';
import { createSeededRng, type SeededRng } from '../_shared/prng';
import {
  BOSS_SPECIES,
  SPECIES_LIST,
  buildPancingConfig,
  computeCoopQuota,
  type BaitId,
  type PancingModeId,
  type PancingPresetId,
  type PancingRusuhConfig,
  type PancingVenueId,
  type SpeciesDefinition,
} from './config';

export type MatchPhase = 'countdown' | 'playing' | 'round_end' | 'finished';
export type FisherPhase = 'idle_cast' | 'casting' | 'waiting' | 'biting' | 'reeling' | 'catch_popup';
export type FisherMood = 'chill' | 'focus' | 'shock' | 'strain' | 'happy' | 'panic';
export type FishPullDir = -1 | 0 | 1;
export type HazardPhase = 'idle' | 'telegraph' | 'active';

export interface SweetSpotRipple {
  id: number;
  x: number;
  y: number;
  radius: number;
  lifeSec: number;
  maxLifeSec: number;
  bonusPoints: number;
}

export interface CaughtFishRecord {
  speciesId: string;
  speciesName: string;
  icon: string;
  sizeCm: number;
  value: number;
  round: number;
  isBoss: boolean;
  isJunk: boolean;
  sweetSpotBonus?: boolean;
  quickStrikeBonus?: boolean;
}

export interface FishAgent {
  id: number;
  species: SpeciesDefinition;
  sizeCm: number;
  isBoss: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  wanderAngle: number;
  stamina: number;
  maxStamina: number;
  pullDir: FishPullDir;
  pullDirTimerSec: number;
  hookedByPlayerIds: string[];
  bossContributions: Record<string, number>;
  alive: boolean;
  bossLifeSec: number;
  /** 0 = underwater, 1..0 = leaping above surface during reel fight */
  jumpPhase: number;
  jumpCooldownSec: number;
}

export interface FisherPlayer {
  playerId: string;
  name: string;
  avatar: AvatarId;
  color: string;
  slotIndex: number;
  dockX: number;
  dockY: number;

  bait: BaitId;
  baitLockedForRound: boolean;

  phase: FisherPhase;
  phaseTimerSec: number;
  waitElapsedSec: number;
  biteCheckTimerSec: number;
  approachTickCooldownSec: number;

  // Aim & Bobber
  aimOffsetX: number; // [-1, 1]
  bobberX: number;
  bobberY: number;
  castStartX: number;
  castStartY: number;
  castTargetX: number;
  castTargetY: number;

  // Active Skill Bonus state
  sweetSpotCast: boolean;
  biteElapsedSec: number;
  quickStrikeBonus: boolean;

  // Hook & Reel state
  targetFishId: number | null;
  tension: number; // [0, 1]
  redZoneSec: number;
  reelingHeld: boolean;
  rodDir: FishPullDir; // -1 left, 0 center, +1 right
  lastNotice: string;
  lastCatch: CaughtFishRecord | null;

  // Dynamic 3D Character Expressions & Speech Bubbles
  mood: FisherMood;
  moodOverride: FisherMood | null;
  moodOverrideTimerSec: number;
  bubbleText: string;
  bubbleTimerSec: number;

  // Stats
  roundScore: number;
  totalScore: number;
  catches: CaughtFishRecord[];
  lostFish: number;
  pelicansScared: number;
  quickStrikes: number;
  sweetSpotHits: number;
}

export interface PelikanHazard {
  phase: HazardPhase;
  timerSec: number;
  cooldownSec: number;
  targetPlayerId: string | null;
  x: number;
  y: number;
  startX: number;
  startY: number;
}

export interface UburHazard {
  phase: HazardPhase;
  timerSec: number;
  cooldownSec: number;
  fromLeft: boolean;
  x: number;
  y: number;
  vx: number;
  baseY: number;
}

export interface OmbakHazard {
  phase: HazardPhase;
  timerSec: number;
  cooldownSec: number;
  dir: -1 | 1;
  waveX: number;
}

export interface PancingRoundSummary {
  round: number;
  winnerNames: string[];
  sharedWin: boolean;
  scoresByPlayer: Record<string, number>;
  coopScore?: number;
  coopQuota?: number;
  coopStars?: number;
}

export interface PancingMatchSummary {
  mode: PancingModeId;
  preset: PancingPresetId;
  venue: PancingVenueId;
  rounds: PancingRoundSummary[];
  sharedWin: boolean;
  rajaMancingName: string | null;
  rajaMancingScore: number;
  palingSialName: string | null;
  palingSialCount: number;
  biggestFish: {
    speciesName: string;
    icon: string;
    sizeCm: number;
    playerName: string;
  } | null;
  mostFish: {
    playerName: string;
    count: number;
  } | null;
  catchesByPlayer: Record<string, CaughtFishRecord[]>;
  coopBestStars: number;
  quickStrikesTotal: number;
  sweetSpotTotal: number;
}

export interface LoggedPancingInput {
  tick: number;
  playerId: string;
  kind: 'bait' | 'cast' | 'strike' | 'reel' | 'usir';
  bait?: BaitId;
  aimX?: number;
  power?: number;
  reeling?: boolean;
  rodDir?: FishPullDir;
}

export type PancingSimEvent =
  | { type: 'countdown_tick'; secondsLeft: number }
  | { type: 'round_go'; round: number }
  | { type: 'line_cast'; playerId: string; x: number; y: number; sweetSpot?: boolean }
  | { type: 'sweet_spot_cast'; playerId: string; x: number; y: number; bonusPoints: number }
  | { type: 'bobber_landed'; playerId: string; x: number; y: number; sweetSpot: boolean }
  | { type: 'fish_approach'; playerId: string }
  | { type: 'fish_bite'; playerId: string; fishId: number; x: number; y: number }
  | {
      type: 'strike_hit';
      playerId: string;
      fishId: number;
      speciesName: string;
      isBoss: boolean;
      quickStrike: boolean;
    }
  | { type: 'strike_miss'; playerId: string }
  | { type: 'fish_jump'; fishId: number; playerId: string; x: number; y: number; isBoss: boolean }
  | { type: 'near_snap'; playerId: string }
  | { type: 'line_snap'; playerId: string; reason: string; x: number; y: number }
  | { type: 'fish_caught'; playerId: string; record: CaughtFishRecord; x: number; y: number }
  | { type: 'boss_spawned'; x: number; y: number }
  | { type: 'boss_caught'; totalValue: number; contributors: string[]; x: number; y: number }
  | { type: 'pelikan_telegraph'; targetPlayerId: string }
  | { type: 'pelikan_swoop'; targetPlayerId: string }
  | { type: 'pelikan_scared'; playerId: string }
  | { type: 'pelikan_stole'; playerId: string }
  | { type: 'ubur_telegraph'; fromLeft: boolean; y: number }
  | { type: 'ombak_telegraph'; dir: -1 | 1 }
  | { type: 'round_finished'; summary: PancingRoundSummary }
  | { type: 'match_finished' };

export interface PancingState {
  seed: number;
  tick: number;
  mode: PancingModeId;
  preset: PancingPresetId;
  venue: PancingVenueId;
  config: PancingRusuhConfig;
  rng: SeededRng;

  phase: MatchPhase;
  round: number;
  totalRounds: number;
  countdownRemainingSec: number;
  lastCountdownInteger: number;
  timeRemainingSec: number;
  roundElapsedSec: number;
  intermissionRemainingSec: number;

  players: FisherPlayer[];
  fish: FishAgent[];
  nextFishId: number;
  bossSpawnedThisRound: boolean;

  sweetSpots: SweetSpotRipple[];
  nextSweetSpotId: number;

  pelikan: PelikanHazard;
  ubur: UburHazard;
  ombak: OmbakHazard;

  coopQuota: number;
  roundsHistory: PancingRoundSummary[];
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function setBubble(p: FisherPlayer, text: string, durationSec = 1.6): void {
  p.bubbleText = text;
  p.bubbleTimerSec = durationSec;
}

function setMoodOverride(p: FisherPlayer, mood: FisherMood, durationSec = 1.15): void {
  p.moodOverride = mood;
  p.moodOverrideTimerSec = durationSec;
  p.mood = mood;
}

export function computeFisherMoodPure(p: FisherPlayer, state: PancingState): FisherMood {
  if (p.moodOverride && p.moodOverrideTimerSec > 0) {
    return p.moodOverride;
  }
  const pelicanOnMe =
    (state.pelikan.phase === 'telegraph' || state.pelikan.phase === 'active') &&
    state.pelikan.targetPlayerId === p.playerId;
  if (pelicanOnMe) return 'panic';

  switch (p.phase) {
    case 'casting':
      return 'focus';
    case 'waiting':
      return p.approachTickCooldownSec > 0.25 ? 'focus' : 'chill';
    case 'biting':
      return 'shock';
    case 'reeling':
      return p.tension >= state.config.redZoneThreshold ? 'panic' : 'strain';
    case 'catch_popup':
      return p.lastCatch?.isJunk ? 'panic' : 'happy';
    case 'idle_cast':
    default:
      return Math.abs(p.aimOffsetX) > 0.15 ? 'focus' : 'chill';
  }
}

export function computeCoopQuotaStars(score: number, quota: number): number {
  if (quota <= 0) return 0;
  const r = score / quota;
  if (r >= 1.0) return 3;
  if (r >= 0.75) return 2;
  if (r >= 0.5) return 1;
  return 0;
}

/**
 * Pure tension & stamina update step for Phase 3 (Reel).
 */
export function computeTensionStepPure(params: {
  tension: number;
  redZoneSec: number;
  stamina: number;
  fishStrength: number;
  fishDir: FishPullDir;
  rodDir: FishPullDir;
  reeling: boolean;
  dt: number;
  cfg: PancingRusuhConfig;
}): {
  tension: number;
  redZoneSec: number;
  staminaDelta: number;
  stamina: number;
  snapped: boolean;
  caught: boolean;
  counterMatched: boolean;
} {
  const { fishStrength, fishDir, rodDir, reeling, dt, cfg } = params;
  const D = cfg.difficultyScale;
  const counterMatched = fishDir !== 0 && rodDir === -fishDir;
  const wrongDir = fishDir !== 0 && rodDir === fishDir;
  const c = counterMatched ? 0.55 : wrongDir ? 1.45 : 1.0;

  let dT = 0;
  if (reeling) {
    dT += cfg.reelTensionRiseBase + fishStrength * D * c * 0.28;
  } else {
    dT -= cfg.reelTensionRelax;
  }
  if (fishDir !== 0 && !counterMatched) {
    dT += 0.14 * fishStrength * D;
  }

  const nextTension = clamp(params.tension + dT * dt, 0, 1);
  const nextRedZoneSec =
    nextTension >= cfg.redZoneThreshold
      ? params.redZoneSec + dt
      : Math.max(0, params.redZoneSec - dt * 1.5);

  let drainMult = 0;
  if (reeling) {
    if (nextTension >= cfg.optimalZoneMin && nextTension < cfg.redZoneThreshold) {
      drainMult = counterMatched ? 1.35 : 1.0;
    } else if (nextTension < cfg.optimalZoneMin) {
      drainMult = 0.6;
    } else {
      drainMult = 0.35;
    }
  }

  const staminaDelta = cfg.staminaDrainBase * drainMult * dt;
  const nextStamina = Math.max(0, params.stamina - staminaDelta);
  const snapped = nextRedZoneSec > cfg.redZoneGraceSec;
  const caught = !snapped && nextStamina <= 0;

  return {
    tension: nextTension,
    redZoneSec: nextRedZoneSec,
    staminaDelta,
    stamina: nextStamina,
    snapped,
    caught,
    counterMatched,
  };
}

/**
 * Pure bite roll with bait attraction, Sweet-Spot cast boost, and pacing guard (guarantees no wait > 10s).
 */
export function resolveBiteRollPure(
  species: SpeciesDefinition,
  bait: BaitId,
  waitElapsedSec: number,
  rngRoll: number,
  cfg: PancingRusuhConfig,
  sweetSpotActive = false,
): boolean {
  if (waitElapsedSec >= cfg.pacingMaxWaitSec) {
    return true;
  }
  const baitMult = species.preferredBait === bait ? cfg.preferredBaitBonus : 1.0;
  const sweetMult = sweetSpotActive ? cfg.sweetSpotBiteBoost : 1.0;
  let pacingMult = 1.0;
  if (waitElapsedSec > cfg.pacingBoostStartSec) {
    const t =
      (waitElapsedSec - cfg.pacingBoostStartSec) /
      Math.max(0.5, cfg.pacingMaxWaitSec - cfg.pacingBoostStartSec);
    pacingMult = 1 + t * 2.8;
  }
  const prob = clamp(
    species.bite_rate * baitMult * sweetMult * pacingMult * cfg.biteCheckIntervalSec,
    0,
    0.98,
  );
  return rngRoll < prob;
}

/**
 * Pure proportional boss reward splitter.
 */
export function computeBossRewardSplitPure(
  totalValue: number,
  contributions: Record<string, number>,
): Record<string, number> {
  const entries = Object.entries(contributions).filter(([, v]) => v > 0);
  const out: Record<string, number> = {};
  if (entries.length === 0) return out;
  const sum = entries.reduce((acc, [, v]) => acc + v, 0);
  let assigned = 0;
  entries.sort(([a], [b]) => a.localeCompare(b));
  for (let i = 0; i < entries.length; i += 1) {
    const [pid, val] = entries[i]!;
    if (i === entries.length - 1) {
      out[pid] = Math.max(10, totalValue - assigned);
    } else {
      const share = Math.max(10, Math.round((val / sum) * totalValue));
      out[pid] = share;
      assigned += share;
    }
  }
  return out;
}

function pickWeightedSpecies(rng: SeededRng): SpeciesDefinition {
  let totalWeight = 0;
  for (const sp of SPECIES_LIST) totalWeight += sp.rarity;
  let roll = rng.range(0, totalWeight);
  for (const sp of SPECIES_LIST) {
    roll -= sp.rarity;
    if (roll <= 0) return sp;
  }
  return SPECIES_LIST[0]!;
}

function spawnSweetSpot(state: PancingState): SweetSpotRipple {
  const cfg = state.config;
  const waterSpan = cfg.waterMaxY - cfg.waterMinY;
  const x = state.rng.range(130, cfg.worldWidth - 130);
  const y = cfg.waterMinY + state.rng.range(0.24, 0.82) * waterSpan;
  return {
    id: state.nextSweetSpotId++,
    x,
    y,
    radius: cfg.sweetSpotRadius,
    lifeSec: cfg.sweetSpotLifeSec,
    maxLifeSec: cfg.sweetSpotLifeSec,
    bonusPoints: cfg.sweetSpotBonusPoints,
  };
}

function spawnFishAgent(
  state: PancingState,
  species: SpeciesDefinition,
  isBoss = false,
): FishAgent {
  const cfg = state.config;
  const waterSpan = cfg.waterMaxY - cfg.waterMinY;
  const minY = cfg.waterMinY + species.depth[0] * waterSpan;
  const maxY = cfg.waterMinY + species.depth[1] * waterSpan;
  const x = isBoss ? -40 : state.rng.range(60, cfg.worldWidth - 60);
  const y = state.rng.range(minY, maxY);
  const ang = isBoss ? 0 : state.rng.range(0, Math.PI * 2);
  const sizeCm = state.rng.int(species.sizeCmRange[0], species.sizeCmRange[1]);

  return {
    id: state.nextFishId++,
    species,
    sizeCm,
    isBoss,
    x,
    y,
    vx: Math.cos(ang) * species.speed * 0.65,
    vy: Math.sin(ang) * species.speed * 0.35,
    wanderAngle: ang,
    stamina: species.stamina,
    maxStamina: species.stamina,
    pullDir: 0,
    pullDirTimerSec: 1.0,
    hookedByPlayerIds: [],
    bossContributions: {},
    alive: true,
    bossLifeSec: isBoss ? cfg.bossDurationSec : 0,
    jumpPhase: 0,
    jumpCooldownSec: state.rng.range(1.1, 2.4),
  };
}

function resetPlayerLine(p: FisherPlayer, notice = ''): void {
  p.phase = 'idle_cast';
  p.phaseTimerSec = 0;
  p.waitElapsedSec = 0;
  p.biteCheckTimerSec = 0;
  p.biteElapsedSec = 0;
  p.sweetSpotCast = false;
  p.quickStrikeBonus = false;
  p.targetFishId = null;
  p.tension = 0;
  p.redZoneSec = 0;
  p.reelingHeld = false;
  p.rodDir = 0;
  p.bobberX = p.dockX;
  p.bobberY = p.dockY + 18;
  if (notice) p.lastNotice = notice;
}

function setupRound(state: PancingState): void {
  const cfg = state.config;
  state.fish = [];
  state.sweetSpots = [];
  state.bossSpawnedThisRound = false;
  state.roundElapsedSec = 0;
  state.timeRemainingSec = cfg.roundDurationSec;
  state.countdownRemainingSec = cfg.countdownSec;
  state.lastCountdownInteger = Math.ceil(cfg.countdownSec);
  state.phase = cfg.countdownSec > 0 ? 'countdown' : 'playing';

  const count = state.players.length;
  const marginX = 95;
  const spanX = cfg.worldWidth - marginX * 2;
  state.players.forEach((p, idx) => {
    p.slotIndex = idx;
    p.dockX = count === 1 ? cfg.worldWidth * 0.5 : marginX + (spanX * idx) / (count - 1);
    p.dockY = cfg.dockY - 12;
    p.roundScore = 0;
    p.baitLockedForRound = false;
    p.lastCatch = null;
    p.lastNotice = 'Geser ke atas untuk lempar kail!';
    p.mood = 'chill';
    p.moodOverride = null;
    p.moodOverrideTimerSec = 0;
    p.bubbleText = '';
    p.bubbleTimerSec = 0;
    resetPlayerLine(p);
  });

  for (let i = 0; i < cfg.targetFishCount; i += 1) {
    state.fish.push(spawnFishAgent(state, pickWeightedSpecies(state.rng), false));
  }
  for (let i = 0; i < cfg.sweetSpotCount; i += 1) {
    state.sweetSpots.push(spawnSweetSpot(state));
  }

  state.pelikan = {
    phase: 'idle',
    timerSec: 0,
    cooldownSec: cfg.pelikanEnabled ? cfg.pelikanIntervalSec * 0.75 : Infinity,
    targetPlayerId: null,
    x: -80,
    y: 40,
    startX: -80,
    startY: 40,
  };
  state.ubur = {
    phase: 'idle',
    timerSec: 0,
    cooldownSec: cfg.uburEnabled ? cfg.uburIntervalSec * 0.7 : Infinity,
    fromLeft: true,
    x: -60,
    y: 380,
    vx: cfg.uburSpeed,
    baseY: 380,
  };
  state.ombak = {
    phase: 'idle',
    timerSec: 0,
    cooldownSec: cfg.ombakEnabled ? cfg.ombakIntervalSec * 0.8 : Infinity,
    dir: 1,
    waveX: 0,
  };
}

export function createPancingState(
  players: PlayerPublic[],
  seed: number,
  options: {
    mode?: PancingModeId;
    preset?: PancingPresetId;
    venue?: PancingVenueId;
    configOverrides?: Partial<PancingRusuhConfig>;
  } = {},
): PancingState {
  const preset = options.preset ?? 'normal';
  const mode = options.mode ?? 'lomba';
  const venue = options.venue ?? 'dermaga_senja';
  const config = buildPancingConfig(preset, options.configOverrides);
  const rng = createSeededRng(seed);

  const fishers: FisherPlayer[] = players.slice(0, 8).map((p, idx) => ({
    playerId: p.id,
    name: p.name,
    avatar: p.avatar,
    color: p.color,
    slotIndex: idx,
    dockX: 600,
    dockY: config.dockY - 12,
    bait: 'cacing',
    baitLockedForRound: false,
    phase: 'idle_cast',
    phaseTimerSec: 0,
    waitElapsedSec: 0,
    biteCheckTimerSec: 0,
    approachTickCooldownSec: 0,
    aimOffsetX: 0,
    bobberX: 600,
    bobberY: config.dockY + 18,
    castStartX: 600,
    castStartY: config.dockY,
    castTargetX: 600,
    castTargetY: 360,
    sweetSpotCast: false,
    biteElapsedSec: 0,
    quickStrikeBonus: false,
    targetFishId: null,
    tension: 0,
    redZoneSec: 0,
    reelingHeld: false,
    rodDir: 0,
    lastNotice: '',
    lastCatch: null,
    mood: 'chill',
    moodOverride: null,
    moodOverrideTimerSec: 0,
    bubbleText: '',
    bubbleTimerSec: 0,
    roundScore: 0,
    totalScore: 0,
    catches: [],
    lostFish: 0,
    pelicansScared: 0,
    quickStrikes: 0,
    sweetSpotHits: 0,
  }));

  const state: PancingState = {
    seed: seed >>> 0,
    tick: 0,
    mode,
    preset,
    venue,
    config,
    rng,
    phase: config.countdownSec > 0 ? 'countdown' : 'playing',
    round: 1,
    totalRounds: config.totalRounds,
    countdownRemainingSec: config.countdownSec,
    lastCountdownInteger: Math.ceil(config.countdownSec),
    timeRemainingSec: config.roundDurationSec,
    roundElapsedSec: 0,
    intermissionRemainingSec: 0,
    players: fishers,
    fish: [],
    nextFishId: 1,
    bossSpawnedThisRound: false,
    sweetSpots: [],
    nextSweetSpotId: 1,
    pelikan: { phase: 'idle', timerSec: 0, cooldownSec: Infinity, targetPlayerId: null, x: -80, y: 40, startX: -80, startY: 40 },
    ubur: { phase: 'idle', timerSec: 0, cooldownSec: Infinity, fromLeft: true, x: -60, y: 380, vx: 90, baseY: 380 },
    ombak: { phase: 'idle', timerSec: 0, cooldownSec: Infinity, dir: 1, waveX: 0 },
    coopQuota: computeCoopQuota(fishers.length),
    roundsHistory: [],
  };

  setupRound(state);
  return state;
}

export function selectBaitPure(state: PancingState, playerId: string, bait: BaitId): boolean {
  const p = state.players.find((pl) => pl.playerId === playerId);
  if (!p || p.baitLockedForRound) return false;
  if (state.phase !== 'countdown' && p.phase !== 'idle_cast') return false;
  p.bait = bait;
  setBubble(p, bait === 'udang' ? '🦐 Umpan Udang!' : bait === 'roti' ? '🍞 Umpan Roti!' : '🪱 Umpan Cacing!', 1.2);
  return true;
}

export function castLinePure(
  state: PancingState,
  playerId: string,
  aimX: number,
  power: number,
): PancingSimEvent[] {
  const events: PancingSimEvent[] = [];
  if (state.phase !== 'playing') return events;
  const p = state.players.find((pl) => pl.playerId === playerId);
  if (!p || p.phase !== 'idle_cast') return events;

  const cfg = state.config;
  const clampedAim = clamp(aimX, -1, 1);
  const clampedPower = clamp(power, 0.1, 1);
  const depthFrac = cfg.minCastDepth + (cfg.maxCastDepth - cfg.minCastDepth) * clampedPower;
  const waterSpan = cfg.waterMaxY - cfg.waterMinY;

  p.baitLockedForRound = true;
  p.aimOffsetX = clampedAim;
  p.castStartX = p.dockX;
  p.castStartY = p.dockY + 12;
  p.castTargetX = clamp(p.dockX + clampedAim * 130, 48, cfg.worldWidth - 48);
  p.castTargetY = cfg.waterMinY + depthFrac * waterSpan;
  p.bobberX = p.castStartX;
  p.bobberY = p.castStartY;
  p.phase = 'casting';
  p.phaseTimerSec = cfg.castAnimSec;
  p.sweetSpotCast = false;
  p.quickStrikeBonus = false;
  p.biteElapsedSec = 0;

  // Check Sweet-Spot Golden Ripple hit!
  let hitSpotIndex = -1;
  for (let i = 0; i < state.sweetSpots.length; i += 1) {
    const sp = state.sweetSpots[i]!;
    if (Math.hypot(p.castTargetX - sp.x, p.castTargetY - sp.y) <= sp.radius) {
      hitSpotIndex = i;
      break;
    }
  }

  if (hitSpotIndex >= 0) {
    const spot = state.sweetSpots[hitSpotIndex]!;
    state.sweetSpots.splice(hitSpotIndex, 1);
    p.sweetSpotCast = true;
    p.sweetSpotHits += 1;
    p.lastNotice = `🎯 LEMPARAN EMAS! +${spot.bonusPoints} Bonus & Gigitan Cepat!`;
    setBubble(p, '🎯 PAS EMAS!', 1.8);
    setMoodOverride(p, 'happy', 0.9);
    events.push({
      type: 'sweet_spot_cast',
      playerId,
      x: p.castTargetX,
      y: p.castTargetY,
      bonusPoints: spot.bonusPoints,
    });
  } else {
    p.lastNotice = 'Melempar kail...';
    setBubble(p, 'Wuuush! 🎣', 0.9);
  }

  events.push({
    type: 'line_cast',
    playerId,
    x: p.castTargetX,
    y: p.castTargetY,
    sweetSpot: p.sweetSpotCast,
  });
  return events;
}

export function strikeHookPure(state: PancingState, playerId: string): PancingSimEvent[] {
  const events: PancingSimEvent[] = [];
  if (state.phase !== 'playing') return events;
  const p = state.players.find((pl) => pl.playerId === playerId);
  if (!p || p.phase !== 'biting') return events;

  const fish = state.fish.find((f) => f.id === p.targetFishId && f.alive);
  if (!fish) {
    resetPlayerLine(p, 'Ikan keburu kabur!');
    p.lostFish += 1;
    setMoodOverride(p, 'panic', 1.1);
    setBubble(p, '😭 KABUR!', 1.3);
    events.push({ type: 'strike_miss', playerId });
    return events;
  }

  // First valid strike wins non-boss fish! Boss allows multiple players to co-hook.
  if (!fish.isBoss && fish.hookedByPlayerIds.length > 0) {
    resetPlayerLine(p, 'Keduluan pemain lain!');
    p.phase = 'waiting';
    p.phaseTimerSec = state.config.waitTimeoutSec;
    setBubble(p, 'Eh keduluan!', 1.2);
    return events;
  }

  if (!fish.hookedByPlayerIds.includes(playerId)) {
    fish.hookedByPlayerIds.push(playerId);
  }
  if (!fish.isBoss) {
    // Cancel biting on any other player who was also eyeing this same fish
    for (const other of state.players) {
      if (other.playerId !== playerId && other.phase === 'biting' && other.targetFishId === fish.id) {
        other.phase = 'waiting';
        other.targetFishId = null;
        other.phaseTimerSec = state.config.waitTimeoutSec;
      }
    }
  }

  const cfg = state.config;
  const quickStrike = p.biteElapsedSec <= cfg.quickStrikeWindowSec;
  p.quickStrikeBonus = quickStrike;

  if (quickStrike) {
    p.quickStrikes += 1;
    const pct = fish.isBoss ? cfg.quickStrikeBossStaminaPct : cfg.quickStrikeStaminaPct;
    const burst = fish.maxStamina * pct;
    fish.stamina = Math.max(1, fish.stamina - burst);
    if (fish.isBoss) {
      fish.bossContributions[playerId] = (fish.bossContributions[playerId] ?? 0) + burst;
    }
  }

  p.phase = 'reeling';
  p.phaseTimerSec = cfg.reelTimeoutSec;
  p.tension = quickStrike ? 0.44 : 0.32;
  p.redZoneSec = 0;
  p.reelingHeld = false;
  p.rodDir = 0;
  p.lastNotice = quickStrike
    ? `⚡ REFLEKS KILAT! Kait kena ${fish.species.name}!`
    : `Kait kena ${fish.species.name}!`;
  setBubble(p, quickStrike ? '⚡ KILAT!!' : '💪 KENA!', 1.4);

  events.push({
    type: 'strike_hit',
    playerId,
    fishId: fish.id,
    speciesName: fish.species.name,
    isBoss: fish.isBoss,
    quickStrike,
  });
  return events;
}

export function setReelInputPure(
  state: PancingState,
  playerId: string,
  reeling?: boolean,
  rodDir?: FishPullDir,
  aimOffsetX?: number,
): void {
  const p = state.players.find((pl) => pl.playerId === playerId);
  if (!p) return;
  if (reeling !== undefined) p.reelingHeld = reeling;
  if (rodDir !== undefined) p.rodDir = rodDir;
  if (aimOffsetX !== undefined && p.phase === 'idle_cast') {
    p.aimOffsetX = clamp(aimOffsetX, -1, 1);
  }
}

export function scarePelikanPure(state: PancingState, playerId: string): PancingSimEvent[] {
  const events: PancingSimEvent[] = [];
  if (state.phase !== 'playing') return events;
  const pel = state.pelikan;
  if ((pel.phase === 'telegraph' || pel.phase === 'active') && pel.targetPlayerId === playerId) {
    pel.phase = 'idle';
    pel.targetPlayerId = null;
    pel.cooldownSec = state.config.pelikanIntervalSec;
    const p = state.players.find((pl) => pl.playerId === playerId);
    if (p) {
      p.pelicansScared += 1;
      p.lastNotice = '🦅 Pelikan berhasil diusir!';
      setMoodOverride(p, 'happy', 0.9);
      setBubble(p, '😎 HUS HUS!', 1.4);
    }
    events.push({ type: 'pelikan_scared', playerId });
  }
  return events;
}

function unhookPlayerFromFish(state: PancingState, p: FisherPlayer): void {
  if (p.targetFishId === null) return;
  const fish = state.fish.find((f) => f.id === p.targetFishId);
  if (fish) {
    fish.hookedByPlayerIds = fish.hookedByPlayerIds.filter((id) => id !== p.playerId);
  }
}

function snapPlayerLine(
  state: PancingState,
  p: FisherPlayer,
  reason: string,
  events: PancingSimEvent[],
): void {
  const bx = p.bobberX;
  const by = p.bobberY;
  unhookPlayerFromFish(state, p);
  p.lostFish += 1;
  resetPlayerLine(p, reason);
  setMoodOverride(p, 'panic', 1.35);
  setBubble(p, reason.includes('Pelikan') ? '🦅 DICURI!' : reason.includes('Ubur') ? '🪼 KESETRUM!' : '💥 PUTUS!', 1.5);
  events.push({ type: 'line_snap', playerId: p.playerId, reason, x: bx, y: by });
}

function stepFishPopulation(state: PancingState, dt: number, events: PancingSimEvent[]): void {
  const cfg = state.config;

  // Respawn to keep target population alive
  const activeRegular = state.fish.filter((f) => f.alive && !f.isBoss).length;
  for (let i = activeRegular; i < cfg.targetFishCount; i += 1) {
    state.fish.push(spawnFishAgent(state, pickWeightedSpecies(state.rng), false));
  }

  for (const fish of state.fish) {
    if (!fish.alive) continue;

    if (fish.jumpPhase > 0) {
      fish.jumpPhase = Math.max(0, fish.jumpPhase - dt * 1.55);
    }

    if (fish.isBoss) {
      fish.bossLifeSec -= dt;
      if (fish.bossLifeSec <= 0 && fish.hookedByPlayerIds.length === 0) {
        fish.alive = false;
        continue;
      }
    }

    // Update pull direction & dramatic surface breaching during reel fight
    if (fish.hookedByPlayerIds.length > 0) {
      fish.pullDirTimerSec -= dt;
      if (fish.pullDirTimerSec <= 0) {
        fish.pullDirTimerSec = state.rng.range(cfg.fishDirChangeMinSec, cfg.fishDirChangeMaxSec);
        const dirs: FishPullDir[] = [-1, 0, 1];
        fish.pullDir = dirs[state.rng.int(0, 2)]!;
      }

      if (!fish.species.isJunk) {
        fish.jumpCooldownSec -= dt;
        if (fish.jumpCooldownSec <= 0 && fish.jumpPhase <= 0) {
          fish.jumpPhase = 1.0;
          fish.jumpCooldownSec = state.rng.range(1.6, 3.1);
          events.push({
            type: 'fish_jump',
            fishId: fish.id,
            playerId: fish.hookedByPlayerIds[0]!,
            x: fish.x,
            y: fish.y,
            isBoss: fish.isBoss,
          });
        }
      }

      // Subtle struggling motion around hooked area
      fish.x = clamp(fish.x + fish.pullDir * fish.species.speed * 0.45 * dt, 40, cfg.worldWidth - 40);
      fish.y = clamp(
        fish.y + Math.sin(state.tick * 0.25 + fish.id) * 18 * dt,
        cfg.waterMinY + 12,
        cfg.waterMaxY - 12,
      );
      continue;
    }

    // Free swimming steering: wander + depth preference + light schooling for small fish + avoid shore
    fish.wanderAngle += state.rng.range(-1, 1) * 1.6 * dt;
    let fx = Math.cos(fish.wanderAngle) * 0.85;
    let fy = Math.sin(fish.wanderAngle) * 0.55;

    const waterSpan = cfg.waterMaxY - cfg.waterMinY;
    const prefMinY = cfg.waterMinY + fish.species.depth[0] * waterSpan;
    const prefMaxY = cfg.waterMinY + fish.species.depth[1] * waterSpan;
    if (fish.y < prefMinY) fy += 1.4;
    if (fish.y > prefMaxY) fy -= 1.4;

    // Light schooling for small fish (Teri, Bandeng)
    if (fish.species.schooling) {
      let sx = 0;
      let sy = 0;
      let count = 0;
      for (const other of state.fish) {
        if (!other.alive || other.id === fish.id || other.species.id !== fish.species.id) continue;
        const d = Math.hypot(other.x - fish.x, other.y - fish.y);
        if (d < 130 && d > 1) {
          sx += other.x;
          sy += other.y;
          count += 1;
        }
      }
      if (count > 0) {
        const dx = sx / count - fish.x;
        const dy = sy / count - fish.y;
        const l = Math.hypot(dx, dy) || 1;
        fx += (dx / l) * 0.6;
        fy += (dy / l) * 0.6;
      }
    }

    // Avoid shore & arena side walls
    if (fish.x < 65) fx += 2.2;
    if (fish.x > cfg.worldWidth - 65) fx -= 2.2;
    if (fish.y < cfg.waterMinY + 24) fy += 2.5;
    if (fish.y > cfg.waterMaxY - 24) fy -= 2.5;

    const mag = Math.hypot(fx, fy) || 1;
    const targetVx = (fx / mag) * fish.species.speed;
    const targetVy = (fy / mag) * fish.species.speed * 0.72;
    fish.vx += (targetVx - fish.vx) * clamp(3.5 * dt, 0, 1);
    fish.vy += (targetVy - fish.vy) * clamp(3.5 * dt, 0, 1);

    fish.x = clamp(fish.x + fish.vx * dt, 24, cfg.worldWidth - 24);
    fish.y = clamp(fish.y + fish.vy * dt, cfg.waterMinY + 10, cfg.waterMaxY - 10);
  }

  // Prune dead fish
  if (state.fish.length > cfg.targetFishCount + 8) {
    state.fish = state.fish.filter((f) => f.alive);
  }
}

function stepSweetSpots(state: PancingState, dt: number): void {
  const cfg = state.config;
  for (let i = state.sweetSpots.length - 1; i >= 0; i -= 1) {
    state.sweetSpots[i]!.lifeSec -= dt;
    if (state.sweetSpots[i]!.lifeSec <= 0) {
      state.sweetSpots.splice(i, 1);
    }
  }
  while (state.sweetSpots.length < cfg.sweetSpotCount) {
    state.sweetSpots.push(spawnSweetSpot(state));
  }
}

export function stepHazardsPure(
  state: PancingState,
  dt: number,
  events: PancingSimEvent[],
): void {
  const cfg = state.config;

  // 1. Pelikan (swoops in to steal a reeling player's fish unless Usir! tapped)
  const pel = state.pelikan;
  if (cfg.pelikanEnabled) {
    if (pel.phase === 'idle') {
      pel.cooldownSec -= dt;
      if (pel.cooldownSec <= 0) {
        const reelingPlayers = state.players.filter((p) => p.phase === 'reeling');
        if (reelingPlayers.length > 0) {
          const target = reelingPlayers[state.rng.int(0, reelingPlayers.length - 1)]!;
          pel.phase = 'telegraph';
          pel.timerSec = cfg.hazardTelegraphSec;
          pel.targetPlayerId = target.playerId;
          pel.startX = target.bobberX < cfg.worldWidth * 0.5 ? -40 : cfg.worldWidth + 40;
          pel.startY = 36;
          pel.x = pel.startX;
          pel.y = pel.startY;
          setBubble(target, '🦅 AWAS PELIKAN!', 1.8);
          events.push({ type: 'pelikan_telegraph', targetPlayerId: target.playerId });
        } else {
          pel.cooldownSec = 3.0; // Retry soon when someone reels
        }
      }
    } else if (pel.phase === 'telegraph') {
      pel.timerSec -= dt;
      const target = state.players.find((p) => p.playerId === pel.targetPlayerId);
      if (!target || target.phase !== 'reeling') {
        pel.phase = 'idle';
        pel.targetPlayerId = null;
        pel.cooldownSec = cfg.pelikanIntervalSec * 0.6;
      } else if (pel.timerSec <= 0) {
        pel.phase = 'active';
        pel.timerSec = cfg.pelikanSwoopSec;
        events.push({ type: 'pelikan_swoop', targetPlayerId: target.playerId });
      }
    } else if (pel.phase === 'active') {
      pel.timerSec -= dt;
      const target = state.players.find((p) => p.playerId === pel.targetPlayerId);
      if (!target || target.phase !== 'reeling') {
        pel.phase = 'idle';
        pel.targetPlayerId = null;
        pel.cooldownSec = cfg.pelikanIntervalSec;
      } else {
        const progress = clamp(1 - pel.timerSec / cfg.pelikanSwoopSec, 0, 1);
        pel.x = pel.startX + (target.bobberX - pel.startX) * progress;
        pel.y = pel.startY + (target.bobberY - pel.startY) * progress;
        if (pel.timerSec <= 0) {
          // Pelican steals the hooked fish!
          snapPlayerLine(state, target, '🦅 Ikan dicuri Pelikan!', events);
          events.push({ type: 'pelikan_stole', playerId: target.playerId });
          pel.phase = 'idle';
          pel.targetPlayerId = null;
          pel.cooldownSec = cfg.pelikanIntervalSec;
        }
      }
    }
  }

  // 2. Ubur-ubur (drifts across water; snaps any bobber it touches)
  const ubur = state.ubur;
  if (cfg.uburEnabled) {
    if (ubur.phase === 'idle') {
      ubur.cooldownSec -= dt;
      if (ubur.cooldownSec <= 0) {
        ubur.phase = 'telegraph';
        ubur.timerSec = cfg.hazardTelegraphSec;
        ubur.fromLeft = state.rng.next() < 0.5;
        ubur.baseY = state.rng.range(cfg.waterMinY + 60, cfg.waterMaxY - 60);
        ubur.y = ubur.baseY;
        ubur.x = ubur.fromLeft ? 16 : cfg.worldWidth - 16;
        ubur.vx = ubur.fromLeft ? cfg.uburSpeed : -cfg.uburSpeed;
        events.push({ type: 'ubur_telegraph', fromLeft: ubur.fromLeft, y: ubur.baseY });
      }
    } else if (ubur.phase === 'telegraph') {
      ubur.timerSec -= dt;
      if (ubur.timerSec <= 0) {
        ubur.phase = 'active';
      }
    } else if (ubur.phase === 'active') {
      ubur.x += ubur.vx * dt;
      ubur.y = ubur.baseY + Math.sin(state.tick * 0.08) * 26;
      for (const p of state.players) {
        if (p.phase === 'waiting' || p.phase === 'biting' || p.phase === 'reeling') {
          if (Math.hypot(p.bobberX - ubur.x, p.bobberY - ubur.y) <= cfg.uburRadius + 14) {
            snapPlayerLine(state, p, '🪼 Senar putus kena Ubur-ubur!', events);
          }
        }
      }
      if (ubur.x < -50 || ubur.x > cfg.worldWidth + 50) {
        ubur.phase = 'idle';
        ubur.cooldownSec = cfg.uburIntervalSec;
      }
    }
  }

  // 3. Ombak (pushes bobbers sideways across the water)
  const ombak = state.ombak;
  if (cfg.ombakEnabled) {
    if (ombak.phase === 'idle') {
      ombak.cooldownSec -= dt;
      if (ombak.cooldownSec <= 0) {
        ombak.phase = 'telegraph';
        ombak.timerSec = cfg.hazardTelegraphSec;
        ombak.dir = state.rng.next() < 0.5 ? 1 : -1;
        ombak.waveX = ombak.dir === 1 ? 0 : cfg.worldWidth;
        events.push({ type: 'ombak_telegraph', dir: ombak.dir });
      }
    } else if (ombak.phase === 'telegraph') {
      ombak.timerSec -= dt;
      if (ombak.timerSec <= 0) {
        ombak.phase = 'active';
        ombak.timerSec = cfg.ombakDurationSec;
      }
    } else if (ombak.phase === 'active') {
      ombak.timerSec -= dt;
      const frac = 1 - Math.max(0, ombak.timerSec) / cfg.ombakDurationSec;
      ombak.waveX = ombak.dir === 1 ? frac * cfg.worldWidth : (1 - frac) * cfg.worldWidth;
      for (const p of state.players) {
        if (p.phase === 'waiting' || p.phase === 'biting') {
          p.bobberX = clamp(
            p.bobberX + ombak.dir * cfg.ombakPushSpeed * dt,
            40,
            cfg.worldWidth - 40,
          );
        }
      }
      if (ombak.timerSec <= 0) {
        ombak.phase = 'idle';
        ombak.cooldownSec = cfg.ombakIntervalSec;
      }
    }
  }
}

function finalizeRound(state: PancingState, events: PancingSimEvent[]): void {
  const scoresByPlayer: Record<string, number> = {};
  let summary: PancingRoundSummary;

  if (state.mode === 'kuota') {
    const teamRoundScore = state.players.reduce((acc, p) => acc + p.roundScore, 0);
    const stars = computeCoopQuotaStars(teamRoundScore, state.coopQuota);
    for (const p of state.players) {
      p.totalScore += p.roundScore;
      scoresByPlayer[p.playerId] = p.roundScore;
    }
    summary = {
      round: state.round,
      winnerNames: stars >= 1 ? ['Tim Mancing!'] : [],
      sharedWin: true,
      scoresByPlayer,
      coopScore: teamRoundScore,
      coopQuota: state.coopQuota,
      coopStars: stars,
    };
  } else {
    let best = -Infinity;
    for (const p of state.players) {
      p.totalScore += p.roundScore;
      scoresByPlayer[p.playerId] = p.roundScore;
      if (p.roundScore > best) best = p.roundScore;
    }
    const winners = state.players.filter((p) => p.roundScore === best).map((p) => p.name);
    summary = {
      round: state.round,
      winnerNames: winners,
      sharedWin: winners.length > 1,
      scoresByPlayer,
    };
  }

  state.roundsHistory.push(summary);
  events.push({ type: 'round_finished', summary });

  if (state.round >= state.totalRounds) {
    state.phase = 'finished';
    events.push({ type: 'match_finished' });
  } else {
    state.phase = 'round_end';
    state.intermissionRemainingSec = state.config.roundIntermissionSec;
  }
}

/**
 * Advances Pancing Rusuh by ONE deterministic fixed timestep (1/60s).
 */
export function stepPancingSimulation(state: PancingState, dt: number): PancingSimEvent[] {
  const events: PancingSimEvent[] = [];
  if (state.phase === 'finished') return events;

  state.tick += 1;
  const cfg = state.config;

  // 1. Countdown 3-2-1
  if (state.phase === 'countdown') {
    state.countdownRemainingSec = Math.max(0, state.countdownRemainingSec - dt);
    const currInt = Math.ceil(state.countdownRemainingSec);
    if (currInt > 0 && currInt < state.lastCountdownInteger) {
      state.lastCountdownInteger = currInt;
      events.push({ type: 'countdown_tick', secondsLeft: currInt });
    }
    if (state.countdownRemainingSec <= 0) {
      state.phase = 'playing';
      state.lastCountdownInteger = 0;
      events.push({ type: 'round_go', round: state.round });
    }
    for (const p of state.players) {
      if (p.bubbleTimerSec > 0) {
        p.bubbleTimerSec = Math.max(0, p.bubbleTimerSec - dt);
        if (p.bubbleTimerSec <= 0) p.bubbleText = '';
      }
      p.mood = computeFisherMoodPure(p, state);
    }
    return events;
  }

  // 2. Round intermission
  if (state.phase === 'round_end') {
    state.intermissionRemainingSec = Math.max(0, state.intermissionRemainingSec - dt);
    if (state.intermissionRemainingSec <= 0) {
      state.round += 1;
      setupRound(state);
    }
    return events;
  }

  // 3. Playing phase
  state.roundElapsedSec += dt;
  state.timeRemainingSec = Math.max(0, state.timeRemainingSec - dt);

  // Spawn rare Boss "Ikan Raksasa" once per round after 40s (or 10s in boss mode)
  const bossTriggerSec = state.mode === 'boss' ? 10.0 : cfg.bossSpawnTimeSec;
  if (!state.bossSpawnedThisRound && state.roundElapsedSec >= bossTriggerSec) {
    state.bossSpawnedThisRound = true;
    const boss = spawnFishAgent(state, BOSS_SPECIES, true);
    boss.x = 120;
    boss.vx = BOSS_SPECIES.speed * 0.7;
    state.fish.push(boss);
    events.push({ type: 'boss_spawned', x: boss.x, y: boss.y });
  }

  // Step fish steering, sweet spots & hazards
  stepFishPopulation(state, dt, events);
  stepSweetSpots(state, dt);
  stepHazardsPure(state, dt, events);

  // Step each player's fishing state machine
  for (const p of state.players) {
    p.approachTickCooldownSec = Math.max(0, p.approachTickCooldownSec - dt);
    if (p.moodOverrideTimerSec > 0) {
      p.moodOverrideTimerSec = Math.max(0, p.moodOverrideTimerSec - dt);
      if (p.moodOverrideTimerSec <= 0) p.moodOverride = null;
    }
    if (p.bubbleTimerSec > 0) {
      p.bubbleTimerSec = Math.max(0, p.bubbleTimerSec - dt);
      if (p.bubbleTimerSec <= 0) p.bubbleText = '';
    }

    if (p.phase === 'casting') {
      p.phaseTimerSec -= dt;
      const frac = clamp(1 - p.phaseTimerSec / cfg.castAnimSec, 0, 1);
      p.bobberX = p.castStartX + (p.castTargetX - p.castStartX) * frac;
      p.bobberY = p.castStartY + (p.castTargetY - p.castStartY) * frac;
      if (p.phaseTimerSec <= 0) {
        p.phase = 'waiting';
        p.phaseTimerSec = cfg.waitTimeoutSec;
        p.waitElapsedSec = 0;
        p.biteCheckTimerSec = 0.1;
        p.lastNotice = p.sweetSpotCast
          ? '✨ Di Riak Emas! Menunggu gigitan...'
          : 'Menunggu ikan menggigit...';
        events.push({
          type: 'bobber_landed',
          playerId: p.playerId,
          x: p.bobberX,
          y: p.bobberY,
          sweetSpot: p.sweetSpotCast,
        });
      }
      p.mood = computeFisherMoodPure(p, state);
      continue;
    }

    if (p.phase === 'waiting') {
      p.waitElapsedSec += dt;
      p.phaseTimerSec -= dt;
      if (p.phaseTimerSec <= 0) {
        resetPlayerLine(p, 'Umpan ditarik ulang!');
        p.mood = computeFisherMoodPure(p, state);
        continue;
      }

      p.biteCheckTimerSec -= dt;
      if (p.biteCheckTimerSec <= 0) {
        p.biteCheckTimerSec = cfg.biteCheckIntervalSec;

        // Find nearby unhooked fish (or boss!)
        let closestFish: FishAgent | null = null;
        let closestDist = Infinity;
        let approaching = false;

        for (const f of state.fish) {
          if (!f.alive) continue;
          if (!f.isBoss && f.hookedByPlayerIds.length > 0) continue;
          const d = Math.hypot(f.x - p.bobberX, f.y - p.bobberY);
          const effectiveBiteR = f.isBoss
            ? cfg.biteRadius * 1.45
            : p.sweetSpotCast
              ? cfg.biteRadius * 1.2
              : cfg.biteRadius;
          if (d <= effectiveBiteR && d < closestDist) {
            closestDist = d;
            closestFish = f;
          } else if (d <= cfg.approachTickRadius) {
            approaching = true;
          }
        }

        // Pacing guard: if waited past pacingMaxWaitSec and no fish is right next to bobber,
        // steer the nearest free fish straight to the bobber so no player ever waits > 10s!
        if (!closestFish && p.waitElapsedSec >= cfg.pacingMaxWaitSec) {
          let nearestAny: FishAgent | null = null;
          let minD = Infinity;
          for (const f of state.fish) {
            if (!f.alive || f.hookedByPlayerIds.length > 0) continue;
            const d = Math.hypot(f.x - p.bobberX, f.y - p.bobberY);
            if (d < minD) {
              minD = d;
              nearestAny = f;
            }
          }
          if (nearestAny) {
            nearestAny.x = p.bobberX;
            nearestAny.y = p.bobberY;
            closestFish = nearestAny;
          }
        }

        if (closestFish) {
          const roll = state.rng.next();
          if (
            resolveBiteRollPure(
              closestFish.species,
              p.bait,
              p.waitElapsedSec,
              roll,
              cfg,
              p.sweetSpotCast,
            )
          ) {
            p.phase = 'biting';
            p.phaseTimerSec = cfg.strikeWindowSec;
            p.biteElapsedSec = 0;
            p.targetFishId = closestFish.id;
            p.lastNotice = '⚡ STRIKE! TAP TARIK!';
            setBubble(p, '⚡ STRIKE!!', 1.2);
            events.push({
              type: 'fish_bite',
              playerId: p.playerId,
              fishId: closestFish.id,
              x: p.bobberX,
              y: p.bobberY,
            });
          } else if (p.approachTickCooldownSec <= 0) {
            p.approachTickCooldownSec = 0.85;
            if (!p.bubbleText) setBubble(p, 'Sst... gerak!', 0.85);
            events.push({ type: 'fish_approach', playerId: p.playerId });
          }
        } else if (approaching && p.approachTickCooldownSec <= 0) {
          p.approachTickCooldownSec = 0.9;
          events.push({ type: 'fish_approach', playerId: p.playerId });
        }
      }
      p.mood = computeFisherMoodPure(p, state);
      continue;
    }

    if (p.phase === 'biting') {
      p.biteElapsedSec += dt;
      p.phaseTimerSec -= dt;
      const fish = state.fish.find((f) => f.id === p.targetFishId && f.alive);
      if (!fish || (!fish.isBoss && fish.hookedByPlayerIds.length > 0)) {
        p.phase = 'waiting';
        p.targetFishId = null;
        p.phaseTimerSec = cfg.waitTimeoutSec;
        p.mood = computeFisherMoodPure(p, state);
        continue;
      }
      if (p.phaseTimerSec <= 0) {
        p.lostFish += 1;
        resetPlayerLine(p, 'Telat tarik! Ikan kabur...');
        setMoodOverride(p, 'panic', 1.2);
        setBubble(p, '😭 TELAT!', 1.3);
        events.push({ type: 'strike_miss', playerId: p.playerId });
      }
      p.mood = computeFisherMoodPure(p, state);
      continue;
    }

    if (p.phase === 'reeling') {
      p.phaseTimerSec -= dt;
      const fish = state.fish.find((f) => f.id === p.targetFishId && f.alive);
      if (!fish) {
        resetPlayerLine(p);
        p.mood = computeFisherMoodPure(p, state);
        continue;
      }
      if (p.phaseTimerSec <= 0) {
        snapPlayerLine(state, p, 'Ikan terlalu lama ditarik — lepas!', events);
        p.mood = computeFisherMoodPure(p, state);
        continue;
      }

      const prevTension = p.tension;
      const step = computeTensionStepPure({
        tension: p.tension,
        redZoneSec: p.redZoneSec,
        stamina: fish.stamina,
        fishStrength: fish.species.strength,
        fishDir: fish.pullDir,
        rodDir: p.rodDir,
        reeling: p.reelingHeld,
        dt,
        cfg,
      });

      p.tension = step.tension;
      p.redZoneSec = step.redZoneSec;
      fish.stamina = step.stamina;

      // Move bobber smoothly toward dock as stamina depletes
      const progress = clamp(1 - fish.stamina / fish.maxStamina, 0, 1);
      p.bobberX = fish.x;
      p.bobberY = p.dockY + 28 + (fish.y - (p.dockY + 28)) * (1 - progress * 0.65);

      if (fish.isBoss && step.staminaDelta > 0) {
        fish.bossContributions[p.playerId] =
          (fish.bossContributions[p.playerId] ?? 0) + step.staminaDelta;
      }

      if (prevTension < cfg.redZoneThreshold && p.tension >= cfg.redZoneThreshold) {
        setBubble(p, '😱 AWAS PUTUS!', 1.0);
        events.push({ type: 'near_snap', playerId: p.playerId });
      }

      if (step.snapped) {
        snapPlayerLine(state, p, '💥 Senar putus! Terlalu tegang!', events);
        p.mood = computeFisherMoodPure(p, state);
        continue;
      }

      if (step.caught) {
        fish.alive = false;
        if (fish.isBoss) {
          // Split boss reward across all hooked/contributing players!
          const activeContribs: Record<string, number> = {};
          for (const pid of fish.hookedByPlayerIds) {
            activeContribs[pid] = Math.max(1, fish.bossContributions[pid] ?? 1);
          }
          const shares = computeBossRewardSplitPure(fish.species.value, activeContribs);
          const contributors: string[] = [];
          for (const [pid, reward] of Object.entries(shares)) {
            const pl = state.players.find((x) => x.playerId === pid);
            if (!pl) continue;
            contributors.push(pl.name);
            const bonus =
              (pl.sweetSpotCast ? cfg.sweetSpotBonusPoints : 0) +
              (pl.quickStrikeBonus ? cfg.quickStrikeBonusPoints : 0);
            const totalReward = reward + bonus;
            const rec: CaughtFishRecord = {
              speciesId: fish.species.id,
              speciesName: fish.species.name,
              icon: fish.species.icon,
              sizeCm: fish.sizeCm,
              value: totalReward,
              round: state.round,
              isBoss: true,
              isJunk: false,
              sweetSpotBonus: pl.sweetSpotCast,
              quickStrikeBonus: pl.quickStrikeBonus,
            };
            pl.roundScore += totalReward;
            pl.catches.push(rec);
            pl.lastCatch = rec;
            pl.phase = 'catch_popup';
            pl.phaseTimerSec = cfg.catchPopupSec;
            pl.targetFishId = null;
            pl.reelingHeld = false;
            pl.tension = 0;
            pl.lastNotice = `🐋 Boss! +${totalReward} poin!`;
            setBubble(pl, '🐋 MONSTER!!', 1.8);
            pl.mood = 'happy';
            events.push({
              type: 'fish_caught',
              playerId: pl.playerId,
              record: rec,
              x: fish.x,
              y: fish.y,
            });
          }
          events.push({
            type: 'boss_caught',
            totalValue: fish.species.value,
            contributors,
            x: fish.x,
            y: fish.y,
          });
        } else {
          const isBonusEligible = !fish.species.isJunk;
          const sweetPts = isBonusEligible && p.sweetSpotCast ? cfg.sweetSpotBonusPoints : 0;
          const quickPts = isBonusEligible && p.quickStrikeBonus ? cfg.quickStrikeBonusPoints : 0;
          const finalValue = fish.species.value + sweetPts + quickPts;

          const rec: CaughtFishRecord = {
            speciesId: fish.species.id,
            speciesName: fish.species.name,
            icon: fish.species.icon,
            sizeCm: fish.sizeCm,
            value: finalValue,
            round: state.round,
            isBoss: false,
            isJunk: fish.species.isJunk,
            sweetSpotBonus: sweetPts > 0,
            quickStrikeBonus: quickPts > 0,
          };
          p.roundScore = Math.max(0, p.roundScore + rec.value);
          p.catches.push(rec);
          p.lastCatch = rec;
          p.phase = 'catch_popup';
          p.phaseTimerSec = cfg.catchPopupSec;
          p.targetFishId = null;
          p.reelingHeld = false;
          p.tension = 0;

          const bonusTag =
            sweetPts > 0 && quickPts > 0
              ? ' (🎯+⚡)'
              : sweetPts > 0
                ? ' (🎯 Emas!)'
                : quickPts > 0
                  ? ' (⚡ Kilat!)'
                  : '';
          p.lastNotice = `${rec.icon} ${rec.speciesName} (${rec.sizeCm}cm) ${rec.value >= 0 ? `+${rec.value}` : rec.value}${bonusTag}!`;
          setBubble(
            p,
            rec.isJunk
              ? '🩴 YAH SAMPAH!'
              : rec.value >= 120
                ? '✨ JACKPOT!!'
                : '🎉 MANTAP!',
            1.6,
          );
          p.mood = rec.isJunk ? 'panic' : 'happy';
          events.push({
            type: 'fish_caught',
            playerId: p.playerId,
            record: rec,
            x: p.bobberX,
            y: p.bobberY,
          });
        }
      }
      p.mood = computeFisherMoodPure(p, state);
      continue;
    }

    if (p.phase === 'catch_popup') {
      p.phaseTimerSec -= dt;
      if (p.phaseTimerSec <= 0) {
        resetPlayerLine(p, 'Siap lempar lagi!');
      }
      p.mood = computeFisherMoodPure(p, state);
      continue;
    }

    p.mood = computeFisherMoodPure(p, state);
  }

  if (state.timeRemainingSec <= 0) {
    finalizeRound(state, events);
  }

  return events;
}

export function buildPancingSummary(state: PancingState): PancingMatchSummary {
  const catchesByPlayer: Record<string, CaughtFishRecord[]> = {};
  let raja: FisherPlayer | null = null;
  let palingSial: FisherPlayer | null = null;
  let biggestFish: PancingMatchSummary['biggestFish'] = null;
  let mostFish: PancingMatchSummary['mostFish'] = null;
  let quickStrikesTotal = 0;
  let sweetSpotTotal = 0;

  for (const p of state.players) {
    catchesByPlayer[p.playerId] = [...p.catches];
    const realFishCount = p.catches.filter((c) => !c.isJunk).length;
    quickStrikesTotal += p.quickStrikes;
    sweetSpotTotal += p.sweetSpotHits;

    if (!raja || p.totalScore > raja.totalScore) raja = p;
    if (p.lostFish > 0 && (!palingSial || p.lostFish > palingSial.lostFish)) {
      palingSial = p;
    }
    if (realFishCount > 0 && (!mostFish || realFishCount > mostFish.count)) {
      mostFish = { playerName: p.name, count: realFishCount };
    }
    for (const c of p.catches) {
      if (c.isJunk) continue;
      if (!biggestFish || c.sizeCm > biggestFish.sizeCm) {
        biggestFish = {
          speciesName: c.speciesName,
          icon: c.icon,
          sizeCm: c.sizeCm,
          playerName: p.name,
        };
      }
    }
  }

  const results = computePancingResults(state);
  const sharedWin = results.filter((r) => r.rank === 1).length > 1;
  const coopStars = state.roundsHistory.map((r) => r.coopStars ?? 0);
  const coopBestStars = coopStars.length > 0 ? Math.max(...coopStars) : 0;

  return {
    mode: state.mode,
    preset: state.preset,
    venue: state.venue,
    rounds: state.roundsHistory,
    sharedWin,
    rajaMancingName: raja?.name ?? null,
    rajaMancingScore: raja?.totalScore ?? 0,
    palingSialName: palingSial?.name ?? null,
    palingSialCount: palingSial?.lostFish ?? 0,
    biggestFish,
    mostFish,
    catchesByPlayer,
    coopBestStars,
    quickStrikesTotal,
    sweetSpotTotal,
  };
}

export function computePancingResults(state: PancingState): GameResult[] {
  const sorted = [...state.players].sort((a, b) => {
    if (b.totalScore !== a.totalScore) return b.totalScore - a.totalScore;
    if (b.catches.length !== a.catches.length) return b.catches.length - a.catches.length;
    return a.name.localeCompare(b.name);
  });

  let rank = 1;
  return sorted.map((p, idx) => {
    if (idx > 0 && p.totalScore < sorted[idx - 1]!.totalScore) {
      rank = idx + 1;
    }
    return {
      playerId: p.playerId,
      name: p.name,
      avatar: p.avatar,
      color: p.color,
      score: p.totalScore,
      rank: state.mode === 'kuota' ? 1 : rank,
    };
  });
}

export function replayPancingMatch(
  players: PlayerPublic[],
  seed: number,
  options: {
    mode?: PancingModeId;
    preset?: PancingPresetId;
    venue?: PancingVenueId;
    configOverrides?: Partial<PancingRusuhConfig>;
  },
  inputLog: readonly LoggedPancingInput[],
  totalTicks: number,
): PancingState {
  const state = createPancingState(players, seed, options);
  let idx = 0;

  while (state.tick < totalTicks && state.phase !== 'finished') {
    while (idx < inputLog.length && inputLog[idx]!.tick <= state.tick) {
      const entry = inputLog[idx]!;
      if (entry.kind === 'bait' && entry.bait) {
        selectBaitPure(state, entry.playerId, entry.bait);
      } else if (entry.kind === 'cast') {
        castLinePure(state, entry.playerId, entry.aimX ?? 0, entry.power ?? 0.6);
      } else if (entry.kind === 'strike') {
        strikeHookPure(state, entry.playerId);
      } else if (entry.kind === 'reel') {
        setReelInputPure(state, entry.playerId, entry.reeling, entry.rodDir);
      } else if (entry.kind === 'usir') {
        scarePelikanPure(state, entry.playerId);
      }
      idx += 1;
    }
    stepPancingSimulation(state, state.config.fixedDt);
  }
  return state;
}
