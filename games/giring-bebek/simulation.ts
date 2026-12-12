import type { AvatarId, GameResult, PlayerPublic } from '@ramean/shared';
import { normalizeStickInput } from '../_shared/input';
import { createSeededRng, type SeededRng } from '../_shared/prng';
import {
  PEN_LAYOUT_TABLE,
  SHARED_COOP_PEN,
  buildGiringConfig,
  computeCoopGoal,
  computeDuckCount,
  type GateSide,
  type GiringBebekConfig,
  type GiringFarmId,
  type GiringModeId,
  type GiringPresetId,
  type PenLayoutSlot,
} from './config';
import { SpatialHashGrid } from './spatialHash';

export type GiringPhase = 'countdown' | 'playing' | 'round_end' | 'finished';
export type PredatorKind = 'kucing' | 'serigala';
export type PredatorStateKind = 'idle' | 'telegraph' | 'chase' | 'grab' | 'flee' | 'tired';
export type PickupKind = 'jagung' | 'peluit' | 'pagar' | 'sepatu';
export type DuckVariant = 'white' | 'yellow' | 'golden' | 'cheeky';
export type HerderMood = 'happy' | 'excited' | 'shocked' | 'grin' | 'annoyed' | 'cat_mischief';

export interface PenEntity extends PenLayoutSlot {
  id: string;
  ownerPlayerId: string | null; // null in kerja-bareng shared pen
  ownerName: string;
  color: string;
  duckCount: number;
  gateOpenSec: number; // swings 3D gate open briefly when a duck enters
}

export interface DuckEntity {
  id: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  wanderAngle: number;
  penId: string | null;
  grabbed: boolean;
  carriedOff: boolean;
  scareCooldownSec: number; // prevents double-counting cat kagetin spam
  variant: DuckVariant;
  panicSec: number; // flaps wings rapidly + "KWEK!" bubble
  celebrateSec: number; // joyful hop upon entering a pen
}

export interface HerderPlayer {
  playerId: string;
  name: string;
  avatar: AvatarId;
  color: string;
  isCat: boolean;
  penId: string | null;

  x: number;
  y: number;
  vx: number;
  vy: number;
  facingX: number;
  facingY: number;
  rawInputX: number;
  rawInputY: number;
  smoothX: number;
  smoothY: number;

  kwekActiveSec: number;
  kwekCooldownSec: number;
  dashActiveSec: number;
  speedBoostSec: number;

  mood: HerderMood;
  moodTimerSec: number;
  speechText: string | null;
  speechTimerSec: number;

  roundScore: number;
  totalScore: number;
  ducksPennedTotal: number;
  goldenDucksPenned: number;
  ducksSaved: number;
  catScaresTotal: number;
}

export interface PredatorEntity {
  kind: PredatorKind;
  state: PredatorStateKind;
  x: number;
  y: number;
  vx: number;
  vy: number;
  spawnEdge: GateSide;
  targetX: number;
  targetY: number;
  targetDuckId: number | null;
  grabbedDuckId: number | null;
  stateTimerSec: number;
  staminaSec: number;
  grabElapsedSec: number;
}

export interface PickupEntity {
  id: number;
  kind: PickupKind;
  x: number;
  y: number;
}

export interface JagungEffect {
  kind: 'jagung';
  x: number;
  y: number;
  remainingSec: number;
  radius: number;
}

export interface PeluitEffect {
  kind: 'peluit';
  ownerPlayerId: string;
  duckIds: number[];
  remainingSec: number;
}

export interface TempFence {
  id: number;
  ownerPlayerId: string;
  color: string;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  remainingSec: number;
}

export interface RoundSummary {
  round: number;
  winnerNames: string[];
  sharedWin: boolean;
  scoresByPlayer: Record<string, number>;
  coopPenned?: number;
  coopGoal?: number;
  coopStars?: number;
  catPlayerName?: string | null;
}

export interface GiringMatchSummary {
  mode: GiringModeId;
  preset: GiringPresetId;
  farm: GiringFarmId;
  rounds: RoundSummary[];
  sharedWin: boolean;
  penCountsByPlayer: Record<string, number>;
  bestHerderName: string | null;
  bestHerderCount: number;
  totalDucksSaved: number;
  topSaverName: string | null;
  topSaverCount: number;
  totalGoldenPenned: number;
  coopStarsAvg: number;
  coopBestStars: number;
}

export interface LoggedGiringInput {
  tick: number;
  playerId: string;
  kind: 'stick' | 'kwek';
  x?: number;
  y?: number;
}

export type GiringSimEvent =
  | { type: 'countdown_tick'; secondsLeft: number }
  | { type: 'round_go'; round: number }
  | { type: 'kwek_pulse'; playerId: string; x: number; y: number; isCatDash: boolean }
  | {
      type: 'duck_scored';
      penId: string;
      ownerPlayerId: string | null;
      x: number;
      y: number;
      points: number;
      variant: DuckVariant;
    }
  | { type: 'cat_scared_duck'; catPlayerId: string; x: number; y: number }
  | { type: 'pickup_spawned'; kind: PickupKind; x: number; y: number }
  | { type: 'pickup_collected'; playerId: string; kind: PickupKind; x: number; y: number }
  | { type: 'predator_telegraph'; kind: PredatorKind; edge: GateSide; x: number; y: number }
  | { type: 'predator_spawned'; kind: PredatorKind; x: number; y: number }
  | { type: 'predator_grabbed'; kind: PredatorKind; duckId: number; x: number; y: number }
  | { type: 'duck_saved'; playerId: string; duckId: number; x: number; y: number }
  | { type: 'duck_carried_off'; duckId: number }
  | { type: 'round_finished'; summary: RoundSummary }
  | { type: 'match_finished' };

export interface GiringState {
  seed: number;
  tick: number;
  mode: GiringModeId;
  preset: GiringPresetId;
  farm: GiringFarmId;
  config: GiringBebekConfig;
  rng: SeededRng;
  grid: SpatialHashGrid<DuckEntity>;
  neighborScratch: DuckEntity[];

  phase: GiringPhase;
  round: number;
  totalRounds: number;
  countdownRemainingSec: number;
  lastCountdownInteger: number;
  timeRemainingSec: number;
  intermissionRemainingSec: number;
  elapsedSec: number;

  players: HerderPlayer[];
  pens: PenEntity[];
  ducks: DuckEntity[];
  predator: PredatorEntity;
  nextPredatorTimerSec: number;
  nextPredatorToggleWolf: boolean;

  pickups: PickupEntity[];
  nextPickupId: number;
  pickupSpawnTimerSec: number;
  jagungEffects: JagungEffect[];
  peluitEffects: PeluitEffect[];
  tempFences: TempFence[];
  nextFenceId: number;

  coopGoal: number;
  roundsHistory: RoundSummary[];
  lastFlockUpdateMs: number;
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function normalizeAngle(a: number): number {
  let out = a;
  while (out > Math.PI) out -= Math.PI * 2;
  while (out < -Math.PI) out += Math.PI * 2;
  return out;
}

function setHerderMood(
  player: HerderPlayer,
  mood: HerderMood,
  durationSec: number,
  speech?: string,
  speechSec = 1.4,
): void {
  player.mood = mood;
  player.moodTimerSec = Math.max(player.moodTimerSec, durationSec);
  if (speech) {
    player.speechText = speech;
    player.speechTimerSec = speechSec;
  }
}

export interface PenGateInfo {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  cx: number;
  cy: number;
  nx: number; // unit normal pointing INTO the pen
  ny: number;
  halfWidth: number;
}

/**
 * Pure geometry helper returning the one-way gate segment and inward normal of a pen.
 */
export function getPenGateInfo(pen: PenLayoutSlot): PenGateInfo {
  const half = pen.gateWidth * 0.5;
  switch (pen.gateSide) {
    case 'right': {
      const x = pen.x + pen.w;
      const cy = pen.y + pen.h * 0.5;
      return { x1: x, y1: cy - half, x2: x, y2: cy + half, cx: x, cy, nx: -1, ny: 0, halfWidth: half };
    }
    case 'left': {
      const x = pen.x;
      const cy = pen.y + pen.h * 0.5;
      return { x1: x, y1: cy - half, x2: x, y2: cy + half, cx: x, cy, nx: 1, ny: 0, halfWidth: half };
    }
    case 'bottom': {
      const y = pen.y + pen.h;
      const cx = pen.x + pen.w * 0.5;
      return { x1: cx - half, y1: y, x2: cx + half, y2: y, cx, cy: y, nx: 0, ny: -1, halfWidth: half };
    }
    case 'top': {
      const y = pen.y;
      const cx = pen.x + pen.w * 0.5;
      return { x1: cx - half, y1: y, x2: cx + half, y2: y, cx, cy: y, nx: 0, ny: 1, halfWidth: half };
    }
  }
}

export function isPointInsidePen(x: number, y: number, pen: PenLayoutSlot, margin = 0): boolean {
  return (
    x >= pen.x + margin &&
    x <= pen.x + pen.w - margin &&
    y >= pen.y + margin &&
    y <= pen.y + pen.h - margin
  );
}

/**
 * Pure one-way gate entry check: returns true iff a free duck moves through the
 * pen's gate span from outside to inside.
 */
export function checkOneWayGateEntryPure(
  prevX: number,
  prevY: number,
  nextX: number,
  nextY: number,
  pen: PenLayoutSlot,
  duckRadius: number,
): boolean {
  const gate = getPenGateInfo(pen);
  const prevDepth = (prevX - gate.cx) * gate.nx + (prevY - gate.cy) * gate.ny;
  const nextDepth = (nextX - gate.cx) * gate.nx + (nextY - gate.cy) * gate.ny;

  // Must cross from outside (<= radius*0.6) into the pen (> 0) with inward movement
  if (prevDepth > duckRadius * 0.6 || nextDepth <= 0) return false;

  // Tangent coordinate along the gate opening
  const tx = -gate.ny;
  const ty = gate.nx;
  const nextTang = (nextX - gate.cx) * tx + (nextY - gate.cy) * ty;
  return Math.abs(nextTang) <= gate.halfWidth - duckRadius * 0.35;
}

/**
 * Pure helper pushing a circle (free duck or cat player) cleanly outside a pen rectangle.
 * If `allowGateMouth` is true, allows a free duck approaching the gate opening to enter.
 */
export function resolveCircleOutsidePen(
  entity: { x: number; y: number; vx?: number; vy?: number },
  radius: number,
  pen: PenLayoutSlot,
  allowGateMouth: boolean,
): boolean {
  const closestX = clamp(entity.x, pen.x, pen.x + pen.w);
  const closestY = clamp(entity.y, pen.y, pen.y + pen.h);
  const dx = entity.x - closestX;
  const dy = entity.y - closestY;
  const distSq = dx * dx + dy * dy;

  if (distSq >= radius * radius) return false;

  // Allow free duck through the open gate span from the outside
  if (allowGateMouth) {
    const gate = getPenGateInfo(pen);
    const tx = -gate.ny;
    const ty = gate.nx;
    const tang = (entity.x - gate.cx) * tx + (entity.y - gate.cy) * ty;
    const depth = (entity.x - gate.cx) * gate.nx + (entity.y - gate.cy) * gate.ny;
    if (Math.abs(tang) <= gate.halfWidth - radius * 0.35 && depth <= radius * 1.1) {
      return false;
    }
  }

  if (distSq > 1e-6) {
    const dist = Math.sqrt(distSq);
    const nx = dx / dist;
    const ny = dy / dist;
    const push = radius - dist + 0.5;
    entity.x += nx * push;
    entity.y += ny * push;
    if (entity.vx !== undefined && entity.vy !== undefined) {
      const vn = entity.vx * nx + entity.vy * ny;
      if (vn < 0) {
        entity.vx -= 1.35 * vn * nx;
        entity.vy -= 1.35 * vn * ny;
      }
    }
  } else {
    // Center is inside pen rect -> eject along nearest edge
    const leftD = entity.x - pen.x;
    const rightD = pen.x + pen.w - entity.x;
    const topD = entity.y - pen.y;
    const botD = pen.y + pen.h - entity.y;
    const minD = Math.min(leftD, rightD, topD, botD);
    if (minD === leftD) entity.x = pen.x - radius - 1;
    else if (minD === rightD) entity.x = pen.x + pen.w + radius + 1;
    else if (minD === topD) entity.y = pen.y - radius - 1;
    else entity.y = pen.y + pen.h + radius + 1;
  }
  return true;
}

export function resolveCircleVsSegment(
  entity: { x: number; y: number; vx: number; vy: number },
  radius: number,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
): boolean {
  const sx = x2 - x1;
  const sy = y2 - y1;
  const lenSq = sx * sx + sy * sy || 1;
  const t = clamp(((entity.x - x1) * sx + (entity.y - y1) * sy) / lenSq, 0, 1);
  const cx = x1 + t * sx;
  const cy = y1 + t * sy;
  const dx = entity.x - cx;
  const dy = entity.y - cy;
  const distSq = dx * dx + dy * dy;
  const minR = radius + 4;
  if (distSq >= minR * minR) return false;

  const dist = Math.sqrt(distSq) || 0.001;
  const nx = dx / dist;
  const ny = dy / dist;
  entity.x += nx * (minR - dist + 0.5);
  entity.y += ny * (minR - dist + 0.5);
  const vn = entity.vx * nx + entity.vy * ny;
  if (vn < 0) {
    entity.vx -= 1.4 * vn * nx;
    entity.vy -= 1.4 * vn * ny;
  }
  return true;
}

/**
 * Pure flee force computation with linear distance falloff.
 */
export function computeFleeForcePure(
  duckX: number,
  duckY: number,
  threatX: number,
  threatY: number,
  radius: number,
  multiplier = 1,
): { fx: number; fy: number } {
  const dx = duckX - threatX;
  const dy = duckY - threatY;
  const distSq = dx * dx + dy * dy;
  if (distSq >= radius * radius || distSq < 1e-8) {
    return { fx: 0, fy: 0 };
  }
  const dist = Math.sqrt(distSq);
  const strength = (1 - dist / radius) * multiplier;
  return {
    fx: (dx / dist) * strength,
    fy: (dy / dist) * strength,
  };
}

export function computeCoopStars(penned: number, goal: number): number {
  if (goal <= 0) return 0;
  const ratio = penned / goal;
  if (ratio >= 1.0) return 3;
  if (ratio >= 0.8) return 2;
  if (ratio >= 0.55) return 1;
  return 0;
}

function createIdlePredator(): PredatorEntity {
  return {
    kind: 'kucing',
    state: 'idle',
    x: -100,
    y: -100,
    vx: 0,
    vy: 0,
    spawnEdge: 'right',
    targetX: 600,
    targetY: 350,
    targetDuckId: null,
    grabbedDuckId: null,
    stateTimerSec: 0,
    staminaSec: 0,
    grabElapsedSec: 0,
  };
}

function pickDuckVariant(index: number, total: number): DuckVariant {
  // Index 0 stays normal yellow so unit tests manipulating ducks[0] remain predictable
  if (index === total - 1 || (total >= 16 && index === Math.floor(total * 0.5))) {
    return 'golden';
  }
  if (index > 0 && index % 5 === 2) {
    return 'cheeky';
  }
  return index % 3 === 0 ? 'yellow' : 'white';
}

function setupRoundEntities(state: GiringState): void {
  const cfg = state.config;
  const effectiveMode: GiringModeId =
    state.mode === 'si-kucing' && state.players.length < 4 ? 'rebutan' : state.mode;
  state.mode = effectiveMode;

  const catIdx = effectiveMode === 'si-kucing' ? (state.round - 1) % state.players.length : -1;

  // 1. Build pens symmetrically for this round
  const pens: PenEntity[] = [];
  if (effectiveMode === 'kerja-bareng') {
    pens.push({
      ...SHARED_COOP_PEN,
      id: 'pen-shared',
      ownerPlayerId: null,
      ownerName: 'Kandang Tim',
      color: '#2EC4B6',
      duckCount: 0,
      gateOpenSec: 0,
    });
  } else {
    const herders = state.players.filter((_, idx) => idx !== catIdx);
    const slots = PEN_LAYOUT_TABLE[herders.length] ?? PEN_LAYOUT_TABLE[4]!;
    herders.forEach((p, idx) => {
      const slot = slots[idx % slots.length]!;
      pens.push({
        ...slot,
        id: `pen-${p.playerId}`,
        ownerPlayerId: p.playerId,
        ownerName: p.name,
        color: p.color,
        duckCount: 0,
        gateOpenSec: 0,
      });
    });
  }
  state.pens = pens;

  // 2. Place players near their pen (or center for cat / co-op)
  state.players.forEach((p, idx) => {
    p.isCat = idx === catIdx;
    p.roundScore = 0;
    p.kwekActiveSec = 0;
    p.kwekCooldownSec = 0;
    p.dashActiveSec = 0;
    p.speedBoostSec = 0;
    p.rawInputX = 0;
    p.rawInputY = 0;
    p.smoothX = 0;
    p.smoothY = 0;
    p.vx = 0;
    p.vy = 0;
    p.mood = p.isCat ? 'cat_mischief' : 'happy';
    p.moodTimerSec = 0;
    p.speechText = null;
    p.speechTimerSec = 0;

    const myPen = pens.find((pen) => pen.ownerPlayerId === p.playerId) ?? null;
    p.penId = myPen ? myPen.id : effectiveMode === 'kerja-bareng' ? pens[0]?.id ?? null : null;

    if (p.isCat) {
      p.x = cfg.worldWidth * 0.5;
      p.y = cfg.worldHeight * 0.5;
      p.facingX = 1;
      p.facingY = 0;
    } else if (myPen) {
      const gate = getPenGateInfo(myPen);
      p.x = clamp(gate.cx - gate.nx * 58, 80, cfg.worldWidth - 80);
      p.y = clamp(gate.cy - gate.ny * 58, 80, cfg.worldHeight - 80);
      p.facingX = -gate.nx;
      p.facingY = -gate.ny;
    } else {
      // Kerja Bareng: arrange players on left semicircle
      const angle = ((idx + 0.5) / Math.max(1, state.players.length)) * Math.PI - Math.PI * 0.5;
      p.x = 260 + Math.cos(angle) * 90;
      p.y = cfg.worldHeight * 0.5 + Math.sin(angle) * 190;
      p.facingX = 1;
      p.facingY = 0;
    }
  });

  // 3. Spawn seeded flock of ducks in the central meadow/pond
  const duckCount = computeDuckCount(state.players.length);
  const ducks: DuckEntity[] = [];
  for (let i = 0; i < duckCount; i += 1) {
    let dx = cfg.worldWidth * 0.5;
    let dy = cfg.worldHeight * 0.5;
    for (let attempt = 0; attempt < 25; attempt += 1) {
      const ang = state.rng.range(0, Math.PI * 2);
      const rad = state.rng.range(24, 175);
      const cx = cfg.worldWidth * 0.5 + Math.cos(ang) * rad * 1.25;
      const cy = cfg.worldHeight * 0.5 + Math.sin(ang) * rad * 0.9;
      if (!pens.some((pen) => isPointInsidePen(cx, cy, pen, -26))) {
        dx = cx;
        dy = cy;
        break;
      }
    }
    const initAngle = state.rng.range(0, Math.PI * 2);
    ducks.push({
      id: i + 1,
      x: dx,
      y: dy,
      vx: Math.cos(initAngle) * 30,
      vy: Math.sin(initAngle) * 30,
      wanderAngle: initAngle,
      penId: null,
      grabbed: false,
      carriedOff: false,
      scareCooldownSec: 0,
      variant: pickDuckVariant(i, duckCount),
      panicSec: 0,
      celebrateSec: 0,
    });
  }
  state.ducks = ducks;

  // 4. Reset round timers, predators, pickups
  state.predator = createIdlePredator();
  state.nextPredatorTimerSec =
    effectiveMode === 'si-kucing' ? Infinity : cfg.catSpawnIntervalSec * 0.72;
  state.nextPredatorToggleWolf = false;
  state.pickups = [];
  state.pickupSpawnTimerSec = cfg.pickupSpawnIntervalSec * 0.6;
  state.jagungEffects = [];
  state.peluitEffects = [];
  state.tempFences = [];
  state.timeRemainingSec = cfg.roundDurationSec;
  state.countdownRemainingSec = cfg.countdownSec;
  state.lastCountdownInteger = Math.ceil(cfg.countdownSec);
  state.phase = cfg.countdownSec > 0 ? 'countdown' : 'playing';
}

export function createGiringState(
  players: PlayerPublic[],
  seed: number,
  options: {
    mode?: GiringModeId;
    preset?: GiringPresetId;
    farm?: GiringFarmId;
    configOverrides?: Partial<GiringBebekConfig>;
  } = {},
): GiringState {
  const preset = options.preset ?? 'normal';
  const farm: GiringFarmId = options.farm ?? 'padang_pagi';
  const config = buildGiringConfig(preset, options.configOverrides);
  const rng = createSeededRng(seed);
  const requestedMode = options.mode ?? 'rebutan';
  const mode: GiringModeId =
    requestedMode === 'si-kucing' && players.length < 4 ? 'rebutan' : requestedMode;

  const herders: HerderPlayer[] = players.slice(0, 8).map((p) => ({
    playerId: p.id,
    name: p.name,
    avatar: p.avatar,
    color: p.color,
    isCat: false,
    penId: null,
    x: config.worldWidth * 0.5,
    y: config.worldHeight * 0.5,
    vx: 0,
    vy: 0,
    facingX: 1,
    facingY: 0,
    rawInputX: 0,
    rawInputY: 0,
    smoothX: 0,
    smoothY: 0,
    kwekActiveSec: 0,
    kwekCooldownSec: 0,
    dashActiveSec: 0,
    speedBoostSec: 0,
    mood: 'happy',
    moodTimerSec: 0,
    speechText: null,
    speechTimerSec: 0,
    roundScore: 0,
    totalScore: 0,
    ducksPennedTotal: 0,
    goldenDucksPenned: 0,
    ducksSaved: 0,
    catScaresTotal: 0,
  }));

  const state: GiringState = {
    seed: seed >>> 0,
    tick: 0,
    mode,
    preset,
    farm,
    config,
    rng,
    grid: new SpatialHashGrid<DuckEntity>(
      config.worldWidth,
      config.worldHeight,
      config.spatialCellSize,
    ),
    neighborScratch: [],
    phase: config.countdownSec > 0 ? 'countdown' : 'playing',
    round: 1,
    totalRounds: config.totalRounds,
    countdownRemainingSec: config.countdownSec,
    lastCountdownInteger: Math.ceil(config.countdownSec),
    timeRemainingSec: config.roundDurationSec,
    intermissionRemainingSec: 0,
    elapsedSec: 0,
    players: herders,
    pens: [],
    ducks: [],
    predator: createIdlePredator(),
    nextPredatorTimerSec: config.catSpawnIntervalSec,
    nextPredatorToggleWolf: false,
    pickups: [],
    nextPickupId: 1,
    pickupSpawnTimerSec: config.pickupSpawnIntervalSec,
    jagungEffects: [],
    peluitEffects: [],
    tempFences: [],
    nextFenceId: 1,
    coopGoal: computeCoopGoal(herders.length),
    roundsHistory: [],
    lastFlockUpdateMs: 0,
  };

  setupRoundEntities(state);
  return state;
}

export function setGiringStick(
  state: GiringState,
  playerId: string,
  rawX: number,
  rawY: number,
): void {
  const p = state.players.find((pl) => pl.playerId === playerId);
  if (!p) return;
  const norm = normalizeStickInput(rawX, rawY, 0.12);
  p.rawInputX = norm.inputX;
  p.rawInputY = norm.inputY;
  if (norm.active) {
    p.facingX = norm.facingX;
    p.facingY = norm.facingY;
  }
}

/**
 * Pure Button-A handler ("KWEK!" for herders, "TERKAM!" dash for cat player).
 * Also rescues a wolf-grabbed duck if within Kwek! radius during the 1.5s rescue window.
 */
export function triggerGiringActionPure(
  state: GiringState,
  playerId: string,
): GiringSimEvent[] {
  const events: GiringSimEvent[] = [];
  if (state.phase !== 'playing') return events;
  const p = state.players.find((pl) => pl.playerId === playerId);
  if (!p || p.kwekCooldownSec > 0) return events;

  const cfg = state.config;
  if (p.isCat) {
    p.dashActiveSec = cfg.catDashDurationSec;
    p.kwekActiveSec = cfg.catDashDurationSec;
    p.kwekCooldownSec = cfg.catDashCooldownSec;
    setHerderMood(p, 'cat_mischief', 1.1, 'TERKAM! 🐾', 1.0);
    events.push({ type: 'kwek_pulse', playerId, x: p.x, y: p.y, isCatDash: true });

    // Immediate radial "kagetin" scare check
    for (const duck of state.ducks) {
      if (duck.penId !== null || duck.grabbed || duck.carriedOff || duck.scareCooldownSec > 0) {
        continue;
      }
      const dist = Math.hypot(duck.x - p.x, duck.y - p.y);
      if (dist <= cfg.catScareRadius) {
        duck.scareCooldownSec = 2.0;
        duck.panicSec = Math.max(duck.panicSec, 1.25);
        p.roundScore += 1;
        p.catScaresTotal += 1;
        events.push({ type: 'cat_scared_duck', catPlayerId: p.playerId, x: duck.x, y: duck.y });
      }
    }
    return events;
  }

  p.kwekActiveSec = cfg.kwekDurationSec;
  p.kwekCooldownSec = cfg.kwekCooldownSec;
  const shoutLine = state.tick % 2 === 0 ? 'KWEK! 📣' : 'SINI BEBEK!';
  setHerderMood(p, 'excited', 1.0, shoutLine, 1.0);
  events.push({ type: 'kwek_pulse', playerId, x: p.x, y: p.y, isCatDash: false });

  // Startle nearby free ducks so their 3D wings flap and "KWEK!" bubbles pop up
  for (const duck of state.ducks) {
    if (duck.penId !== null || duck.grabbed || duck.carriedOff) continue;
    const dist = Math.hypot(duck.x - p.x, duck.y - p.y);
    if (dist <= cfg.kwekRadius) {
      duck.panicSec = Math.max(duck.panicSec, 1.05);
    }
  }

  // Rescue duck from Serigala if Kwek! pulse hits within rescue window (<= 1.5s)
  tryRescueGrabbedDuck(state, p, cfg.kwekRadius, events);
  return events;
}

function tryRescueGrabbedDuck(
  state: GiringState,
  rescuer: HerderPlayer,
  hitRadius: number,
  events: GiringSimEvent[],
): boolean {
  const pred = state.predator;
  if (
    pred.state !== 'grab' ||
    pred.grabbedDuckId === null ||
    pred.grabElapsedSec > state.config.wolfRescueWindowSec
  ) {
    return false;
  }

  const dist = Math.hypot(pred.x - rescuer.x, pred.y - rescuer.y);
  if (dist > hitRadius) return false;

  const duck = state.ducks.find((d) => d.id === pred.grabbedDuckId);
  if (duck) {
    duck.grabbed = false;
    duck.penId = null;
    duck.panicSec = 1.2;
    duck.x = clamp(pred.x, 40, state.config.worldWidth - 40);
    duck.y = clamp(pred.y, 40, state.config.worldHeight - 40);
    for (const pen of state.pens) {
      resolveCircleOutsidePen(duck, state.config.duckRadius, pen, false);
    }
    rescuer.ducksSaved += 1;
    setHerderMood(rescuer, 'grin', 1.8, 'SELAMAT! 🛡️', 1.6);
    events.push({ type: 'duck_saved', playerId: rescuer.playerId, duckId: duck.id, x: duck.x, y: duck.y });
  }

  pred.grabbedDuckId = null;
  pred.targetDuckId = null;
  pred.state = 'flee';
  setPredatorNearestExit(state, pred);
  return true;
}

function setPredatorNearestExit(state: GiringState, pred: PredatorEntity): void {
  const w = state.config.worldWidth;
  const h = state.config.worldHeight;
  const left = pred.x;
  const right = w - pred.x;
  const top = pred.y;
  const bottom = h - pred.y;
  const minD = Math.min(left, right, top, bottom);
  if (minD === left) {
    pred.targetX = -50;
    pred.targetY = pred.y;
  } else if (minD === right) {
    pred.targetX = w + 50;
    pred.targetY = pred.y;
  } else if (minD === top) {
    pred.targetX = pred.x;
    pred.targetY = -50;
  } else {
    pred.targetX = pred.x;
    pred.targetY = h + 50;
  }
}

/**
 * Pure pickup activation helper.
 */
export function applyPickupEffectPure(
  state: GiringState,
  player: HerderPlayer,
  pickup: PickupEntity,
): void {
  const cfg = state.config;
  if (pickup.kind === 'jagung') {
    state.jagungEffects.push({
      kind: 'jagung',
      x: pickup.x,
      y: pickup.y,
      remainingSec: cfg.jagungDurationSec,
      radius: cfg.jagungRadius,
    });
    setHerderMood(player, 'grin', 1.2, 'JAGUNG! 🌽', 1.2);
  } else if (pickup.kind === 'peluit') {
    const freeDucks = state.ducks
      .filter((d) => d.penId === null && !d.grabbed && !d.carriedOff)
      .map((d) => ({ id: d.id, dist: Math.hypot(d.x - player.x, d.y - player.y) }))
      .sort((a, b) => a.dist - b.dist || a.id - b.id)
      .slice(0, cfg.peluitDuckCount)
      .map((d) => d.id);

    state.peluitEffects.push({
      kind: 'peluit',
      ownerPlayerId: player.playerId,
      duckIds: freeDucks,
      remainingSec: cfg.peluitDurationSec,
    });
    setHerderMood(player, 'excited', 1.4, 'PELUIT! 🔔', 1.3);
  } else if (pickup.kind === 'sepatu') {
    player.speedBoostSec = Math.max(player.speedBoostSec, cfg.sepatuDurationSec);
    setHerderMood(player, 'excited', 1.5, 'NGEBUT! 👟', 1.3);
  } else if (pickup.kind === 'pagar') {
    const aheadX = clamp(player.x + player.facingX * 48, 70, cfg.worldWidth - 70);
    const aheadY = clamp(player.y + player.facingY * 48, 70, cfg.worldHeight - 70);
    // Perpendicular to facing direction
    const tx = -player.facingY;
    const ty = player.facingX;
    const half = cfg.pagarLength * 0.5;
    state.tempFences.push({
      id: state.nextFenceId++,
      ownerPlayerId: player.playerId,
      color: player.color,
      x1: clamp(aheadX - tx * half, 24, cfg.worldWidth - 24),
      y1: clamp(aheadY - ty * half, 24, cfg.worldHeight - 24),
      x2: clamp(aheadX + tx * half, 24, cfg.worldWidth - 24),
      y2: clamp(aheadY + ty * half, 24, cfg.worldHeight - 24),
      remainingSec: cfg.pagarDurationSec,
    });
    setHerderMood(player, 'grin', 1.1, 'PAGAR! 🚧', 1.1);
  }
}

function spawnPickupPure(state: GiringState, events: GiringSimEvent[]): void {
  const cfg = state.config;
  if (state.pickups.length >= cfg.maxActivePickups) return;

  const kinds: PickupKind[] = ['jagung', 'peluit', 'pagar', 'sepatu'];
  const kind = kinds[state.rng.int(0, kinds.length - 1)]!;

  // Optional spawn bias toward trailing player's area
  let biasX = cfg.worldWidth * 0.5;
  let biasY = cfg.worldHeight * 0.5;
  let useBias = false;
  if (cfg.biasPickupsToTrailing && state.mode !== 'kerja-bareng' && state.players.length >= 2) {
    const sorted = [...state.players].sort((a, b) => a.roundScore - b.roundScore);
    const trailing = sorted[0];
    const leader = sorted[sorted.length - 1];
    if (trailing && leader && leader.roundScore > trailing.roundScore) {
      biasX = trailing.x * 0.45 + cfg.worldWidth * 0.55 * 0.55;
      biasY = trailing.y * 0.45 + cfg.worldHeight * 0.55 * 0.55;
      useBias = true;
    }
  }

  let px = cfg.worldWidth * 0.5;
  let py = cfg.worldHeight * 0.5;
  for (let attempt = 0; attempt < 25; attempt += 1) {
    const rx = useBias
      ? clamp(biasX + state.rng.range(-220, 220), 220, cfg.worldWidth - 220)
      : state.rng.range(220, cfg.worldWidth - 220);
    const ry = useBias
      ? clamp(biasY + state.rng.range(-160, 160), 110, cfg.worldHeight - 110)
      : state.rng.range(110, cfg.worldHeight - 110);
    if (state.pens.some((pen) => isPointInsidePen(rx, ry, pen, -36))) continue;
    if (state.pickups.some((other) => Math.hypot(other.x - rx, other.y - ry) < 120)) continue;
    px = rx;
    py = ry;
    break;
  }

  state.pickups.push({ id: state.nextPickupId++, kind, x: px, y: py });
  events.push({ type: 'pickup_spawned', kind, x: px, y: py });
}

/**
 * Pure AI predator state machine step: idle -> telegraph -> chase -> (grab | tired) -> flee -> idle.
 */
export function stepPredatorPure(
  state: GiringState,
  dt: number,
  events: GiringSimEvent[],
): void {
  if (state.mode === 'si-kucing') return;
  const cfg = state.config;
  const pred = state.predator;

  if (pred.state === 'idle') {
    state.nextPredatorTimerSec -= dt;
    if (state.nextPredatorTimerSec <= 0) {
      const spawnWolf = cfg.wolfEnabled && state.nextPredatorToggleWolf;
      state.nextPredatorToggleWolf = cfg.wolfEnabled ? !state.nextPredatorToggleWolf : false;
      const kind: PredatorKind = spawnWolf ? 'serigala' : 'kucing';
      const edges: GateSide[] = ['left', 'right', 'top', 'bottom'];
      const edge = edges[state.rng.int(0, edges.length - 1)]!;

      let sx = 0;
      let sy = cfg.worldHeight * 0.5;
      if (edge === 'left') {
        sx = 12;
        sy = state.rng.range(180, cfg.worldHeight - 180);
      } else if (edge === 'right') {
        sx = cfg.worldWidth - 12;
        sy = state.rng.range(180, cfg.worldHeight - 180);
      } else if (edge === 'top') {
        sx = state.rng.range(260, cfg.worldWidth - 260);
        sy = 12;
      } else {
        sx = state.rng.range(260, cfg.worldWidth - 260);
        sy = cfg.worldHeight - 12;
      }

      pred.kind = kind;
      pred.state = 'telegraph';
      pred.spawnEdge = edge;
      pred.x = sx;
      pred.y = sy;
      pred.vx = 0;
      pred.vy = 0;
      pred.stateTimerSec = cfg.predatorTelegraphSec;
      pred.staminaSec = cfg.catActiveDurationSec;
      pred.grabbedDuckId = null;
      pred.targetDuckId = null;
      pred.grabElapsedSec = 0;

      // Herders react expressively to incoming predator!
      for (const pl of state.players) {
        if (pl.isCat) continue;
        if (kind === 'serigala') {
          setHerderMood(pl, 'shocked', 2.2, 'AWAS SERIGALA!', 1.8);
        } else {
          setHerderMood(pl, 'annoyed', 1.8, 'OYEN!!', 1.5);
        }
      }

      events.push({ type: 'predator_telegraph', kind, edge, x: sx, y: sy });
    }
    return;
  }

  if (pred.state === 'telegraph') {
    pred.stateTimerSec -= dt;
    if (pred.stateTimerSec <= 0) {
      pred.state = 'chase';
      events.push({ type: 'predator_spawned', kind: pred.kind, x: pred.x, y: pred.y });
    }
    return;
  }

  if (pred.state === 'tired') {
    pred.vx *= Math.exp(-8 * dt);
    pred.vy *= Math.exp(-8 * dt);
    pred.stateTimerSec -= dt;
    if (pred.stateTimerSec <= 0) {
      pred.state = 'flee';
      setPredatorNearestExit(state, pred);
    }
    return;
  }

  if (pred.state === 'flee') {
    const speed = (pred.kind === 'serigala' ? cfg.wolfSpeed : cfg.catSpeed) * 1.25;
    const dx = pred.targetX - pred.x;
    const dy = pred.targetY - pred.y;
    const dist = Math.hypot(dx, dy);
    if (dist <= 16) {
      pred.state = 'idle';
      pred.grabbedDuckId = null;
      pred.targetDuckId = null;
      state.nextPredatorTimerSec =
        cfg.wolfEnabled && state.nextPredatorToggleWolf
          ? cfg.wolfSpawnIntervalSec
          : cfg.catSpawnIntervalSec;
      return;
    }
    pred.vx = (dx / dist) * speed;
    pred.vy = (dy / dist) * speed;
    pred.x += pred.vx * dt;
    pred.y += pred.vy * dt;
    return;
  }

  if (pred.state === 'grab') {
    pred.grabElapsedSec += dt;
    // Check player physical rescue contact within rescue window
    for (const pl of state.players) {
      if (tryRescueGrabbedDuck(state, pl, cfg.wolfRescueHitRadius, events)) {
        return;
      }
    }

    const carrySpeed = cfg.wolfSpeed * 0.82;
    const dx = pred.targetX - pred.x;
    const dy = pred.targetY - pred.y;
    const dist = Math.hypot(dx, dy);
    if (dist <= 18) {
      const duck = state.ducks.find((d) => d.id === pred.grabbedDuckId);
      if (duck) {
        duck.carriedOff = true;
        duck.grabbed = false;
        events.push({ type: 'duck_carried_off', duckId: duck.id });
      }
      pred.grabbedDuckId = null;
      pred.state = 'idle';
      state.nextPredatorTimerSec = cfg.catSpawnIntervalSec;
      return;
    }

    pred.vx = (dx / dist) * carrySpeed;
    pred.vy = (dy / dist) * carrySpeed;
    pred.x += pred.vx * dt;
    pred.y += pred.vy * dt;

    const duck = state.ducks.find((d) => d.id === pred.grabbedDuckId);
    if (duck) {
      duck.x = pred.x;
      duck.y = pred.y;
      duck.vx = pred.vx;
      duck.vy = pred.vy;
      duck.panicSec = 0.8;
    }
    return;
  }

  // CHASE state
  const freeDucks = state.ducks.filter((d) => d.penId === null && !d.grabbed && !d.carriedOff);

  if (pred.kind === 'kucing') {
    pred.staminaSec -= dt;
    if (pred.staminaSec <= 0 || freeDucks.length === 0) {
      pred.state = 'tired';
      pred.stateTimerSec = cfg.catTiredDurationSec;
      return;
    }

    // Target center of largest local flock among free ducks
    let bestDuck = freeDucks[0]!;
    let bestCount = -1;
    for (const d of freeDucks) {
      const nearby = state.grid.queryRadius(d.x, d.y, cfg.flockRadius, state.neighborScratch);
      let freeCount = 0;
      for (const n of nearby) {
        if (n.penId === null && !n.grabbed && !n.carriedOff) freeCount += 1;
      }
      if (freeCount > bestCount) {
        bestCount = freeCount;
        bestDuck = d;
      }
    }
    pred.targetX = bestDuck.x;
    pred.targetY = bestDuck.y;
    pred.targetDuckId = bestDuck.id;

    let steerX = pred.targetX - pred.x;
    let steerY = pred.targetY - pred.y;
    const dLen = Math.hypot(steerX, steerY) || 1;
    steerX /= dLen;
    steerY /= dLen;

    // Kucing avoids players within a small radius
    for (const pl of state.players) {
      const flee = computeFleeForcePure(pred.x, pred.y, pl.x, pl.y, cfg.catAvoidPlayerRadius, 2.2);
      steerX += flee.fx;
      steerY += flee.fy;
    }

    const sLen = Math.hypot(steerX, steerY) || 1;
    pred.vx = (steerX / sLen) * cfg.catSpeed;
    pred.vy = (steerY / sLen) * cfg.catSpeed;
    pred.x = clamp(pred.x + pred.vx * dt, cfg.predatorRadius, cfg.worldWidth - cfg.predatorRadius);
    pred.y = clamp(pred.y + pred.vy * dt, cfg.predatorRadius, cfg.worldHeight - cfg.predatorRadius);
    for (const pen of state.pens) {
      resolveCircleOutsidePen(pred, cfg.predatorRadius, pen, false);
    }
    return;
  }

  // SERIGALA chase: targets isolated duck (lowest neighbor count)
  const candidates =
    freeDucks.length > 0
      ? freeDucks
      : state.ducks.filter((d) => !d.grabbed && !d.carriedOff);

  if (candidates.length === 0) {
    pred.state = 'flee';
    setPredatorNearestExit(state, pred);
    return;
  }

  let isolated = candidates[0]!;
  let minNeighbors = Infinity;
  for (const d of candidates) {
    const nearby = state.grid.queryRadius(d.x, d.y, cfg.flockRadius, state.neighborScratch);
    const nCount = nearby.length;
    if (nCount < minNeighbors) {
      minNeighbors = nCount;
      isolated = d;
    }
  }
  pred.targetDuckId = isolated.id;
  pred.targetX = isolated.x;
  pred.targetY = isolated.y;

  const dx = isolated.x - pred.x;
  const dy = isolated.y - pred.y;
  const dist = Math.hypot(dx, dy) || 1;

  if (dist <= cfg.wolfGrabRadius) {
    // Grab the duck! If it was penned, decrement pen score cleanly
    if (isolated.penId !== null) {
      const pen = state.pens.find((p) => p.id === isolated.penId);
      if (pen && pen.duckCount > 0) {
        pen.duckCount -= 1;
        if (pen.ownerPlayerId) {
          const owner = state.players.find((pl) => pl.playerId === pen.ownerPlayerId);
          if (owner && owner.roundScore > 0) owner.roundScore -= 1;
        }
      }
      isolated.penId = null;
    }
    isolated.grabbed = true;
    isolated.panicSec = 1.5;
    pred.grabbedDuckId = isolated.id;
    pred.grabElapsedSec = 0;
    pred.state = 'grab';
    setPredatorNearestExit(state, pred);

    for (const pl of state.players) {
      if (!pl.isCat) {
        setHerderMood(pl, 'shocked', 1.8, 'AWAS SERIGALA!', 1.5);
      }
    }

    events.push({ type: 'predator_grabbed', kind: 'serigala', duckId: isolated.id, x: pred.x, y: pred.y });
    return;
  }

  pred.vx = (dx / dist) * cfg.wolfSpeed;
  pred.vy = (dy / dist) * cfg.wolfSpeed;
  pred.x = clamp(pred.x + pred.vx * dt, 10, cfg.worldWidth - 10);
  pred.y = clamp(pred.y + pred.vy * dt, 10, cfg.worldHeight - 10);
}

function finalizeCurrentRound(state: GiringState, events: GiringSimEvent[]): void {
  const scoresByPlayer: Record<string, number> = {};
  const catPlayer = state.players.find((p) => p.isCat) ?? null;

  let summary: RoundSummary;
  if (state.mode === 'kerja-bareng') {
    const penned = state.pens[0]?.duckCount ?? 0;
    const stars = computeCoopStars(penned, state.coopGoal);
    for (const p of state.players) {
      p.roundScore = penned;
      p.totalScore += penned;
      scoresByPlayer[p.playerId] = penned;
    }
    summary = {
      round: state.round,
      winnerNames: stars >= 1 ? ['Tim Kompak!'] : [],
      sharedWin: true,
      scoresByPlayer,
      coopPenned: penned,
      coopGoal: state.coopGoal,
      coopStars: stars,
    };
  } else {
    let topScore = -Infinity;
    for (const p of state.players) {
      p.totalScore += p.roundScore;
      scoresByPlayer[p.playerId] = p.roundScore;
      if (p.roundScore > topScore) topScore = p.roundScore;
    }
    const winners = state.players.filter((p) => p.roundScore === topScore).map((p) => p.name);
    summary = {
      round: state.round,
      winnerNames: winners,
      sharedWin: winners.length > 1,
      scoresByPlayer,
      catPlayerName: catPlayer?.name ?? null,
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
 * Advances Giring Bebek by ONE deterministic fixed timestep (1/60s).
 */
export function stepGiringSimulation(state: GiringState, dt: number): GiringSimEvent[] {
  const events: GiringSimEvent[] = [];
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
    return events;
  }

  // 2. Round intermission
  if (state.phase === 'round_end') {
    state.intermissionRemainingSec = Math.max(0, state.intermissionRemainingSec - dt);
    if (state.intermissionRemainingSec <= 0) {
      state.round += 1;
      setupRoundEntities(state);
    }
    return events;
  }

  // 3. Playing phase
  state.elapsedSec += dt;
  state.timeRemainingSec = Math.max(0, state.timeRemainingSec - dt);

  // Decay pen gate open timers
  for (const pen of state.pens) {
    if (pen.gateOpenSec > 0) {
      pen.gateOpenSec = Math.max(0, pen.gateOpenSec - dt);
    }
  }

  // Tick temporary pickup effects & fences
  for (let i = state.jagungEffects.length - 1; i >= 0; i -= 1) {
    state.jagungEffects[i]!.remainingSec -= dt;
    if (state.jagungEffects[i]!.remainingSec <= 0) state.jagungEffects.splice(i, 1);
  }
  for (let i = state.peluitEffects.length - 1; i >= 0; i -= 1) {
    state.peluitEffects[i]!.remainingSec -= dt;
    if (state.peluitEffects[i]!.remainingSec <= 0) state.peluitEffects.splice(i, 1);
  }
  for (let i = state.tempFences.length - 1; i >= 0; i -= 1) {
    state.tempFences[i]!.remainingSec -= dt;
    if (state.tempFences[i]!.remainingSec <= 0) state.tempFences.splice(i, 1);
  }

  // Spawn pickups periodically
  state.pickupSpawnTimerSec -= dt;
  if (state.pickupSpawnTimerSec <= 0) {
    state.pickupSpawnTimerSec = cfg.pickupSpawnIntervalSec;
    spawnPickupPure(state, events);
  }

  // Move players
  const smoothAlpha = clamp(cfg.inputSmoothing * dt, 0, 1);
  for (const p of state.players) {
    p.kwekActiveSec = Math.max(0, p.kwekActiveSec - dt);
    p.kwekCooldownSec = Math.max(0, p.kwekCooldownSec - dt);
    p.dashActiveSec = Math.max(0, p.dashActiveSec - dt);
    p.speedBoostSec = Math.max(0, p.speedBoostSec - dt);

    if (p.moodTimerSec > 0) {
      p.moodTimerSec = Math.max(0, p.moodTimerSec - dt);
      if (p.moodTimerSec === 0) {
        p.mood = p.isCat ? 'cat_mischief' : 'happy';
      }
    }
    if (p.speechTimerSec > 0) {
      p.speechTimerSec = Math.max(0, p.speechTimerSec - dt);
      if (p.speechTimerSec === 0) {
        p.speechText = null;
      }
    }

    p.smoothX += (p.rawInputX - p.smoothX) * smoothAlpha;
    p.smoothY += (p.rawInputY - p.smoothY) * smoothAlpha;

    const boostMult = p.speedBoostSec > 0 ? cfg.sepatuSpeedMultiplier : 1;
    if (p.isCat && p.dashActiveSec > 0) {
      p.vx = p.facingX * cfg.catDashSpeed;
      p.vy = p.facingY * cfg.catDashSpeed;
    } else {
      const speed = (p.isCat ? cfg.catPlayerSpeed : cfg.playerSpeed) * boostMult;
      p.vx = p.smoothX * speed;
      p.vy = p.smoothY * speed;
    }

    p.x = clamp(p.x + p.vx * dt, cfg.playerRadius + 4, cfg.worldWidth - cfg.playerRadius - 4);
    p.y = clamp(p.y + p.vy * dt, cfg.playerRadius + 4, cfg.worldHeight - cfg.playerRadius - 4);

    // Cat player CANNOT enter pens
    if (p.isCat) {
      for (const pen of state.pens) {
        resolveCircleOutsidePen(p, cfg.playerRadius, pen, false);
      }
    }

    // Collect pickups by walking over
    for (let i = state.pickups.length - 1; i >= 0; i -= 1) {
      const pk = state.pickups[i]!;
      if (Math.hypot(pk.x - p.x, pk.y - p.y) <= cfg.playerRadius + cfg.pickupRadius) {
        state.pickups.splice(i, 1);
        applyPickupEffectPure(state, p, pk);
        events.push({ type: 'pickup_collected', playerId: p.playerId, kind: pk.kind, x: pk.x, y: pk.y });
      }
    }
  }

  // Rebuild spatial hash with all active ducks
  const flockStartMs = typeof performance !== 'undefined' ? performance.now() : 0;
  state.grid.clear();
  for (const d of state.ducks) {
    if (!d.carriedOff && !d.grabbed) {
      state.grid.insert(d);
    }
  }

  // Step AI predator
  stepPredatorPure(state, dt, events);

  // Step boids steering for every duck
  const activePredatorThreat =
    state.predator.state === 'chase' || state.predator.state === 'grab';

  for (const duck of state.ducks) {
    if (duck.carriedOff || duck.grabbed) continue;
    duck.scareCooldownSec = Math.max(0, duck.scareCooldownSec - dt);
    duck.panicSec = Math.max(0, duck.panicSec - dt);
    duck.celebrateSec = Math.max(0, duck.celebrateSec - dt);

    // Penned ducks gently wander inside their pen and CANNOT leave through the one-way gate
    if (duck.penId !== null) {
      const pen = state.pens.find((p) => p.id === duck.penId);
      if (pen) {
        duck.wanderAngle += state.rng.range(-1, 1) * 2.0 * dt;
        duck.vx += Math.cos(duck.wanderAngle) * 45 * dt;
        duck.vy += Math.sin(duck.wanderAngle) * 45 * dt;
        const sp = Math.hypot(duck.vx, duck.vy);
        if (sp > cfg.pennedMaxSpeed) {
          duck.vx = (duck.vx / sp) * cfg.pennedMaxSpeed;
          duck.vy = (duck.vy / sp) * cfg.pennedMaxSpeed;
        }
        duck.x += duck.vx * dt;
        duck.y += duck.vy * dt;
        const pad = cfg.duckRadius + 4;
        if (duck.x < pen.x + pad) {
          duck.x = pen.x + pad;
          duck.vx = Math.abs(duck.vx);
        } else if (duck.x > pen.x + pen.w - pad) {
          duck.x = pen.x + pen.w - pad;
          duck.vx = -Math.abs(duck.vx);
        }
        if (duck.y < pen.y + pad) {
          duck.y = pen.y + pad;
          duck.vy = Math.abs(duck.vy);
        } else if (duck.y > pen.y + pen.h - pad) {
          duck.y = pen.y + pen.h - pad;
          duck.vy = -Math.abs(duck.vy);
        }
      }
      continue;
    }

    // Free duck boids steering
    const neighbors = state.grid.queryRadius(duck.x, duck.y, cfg.flockRadius, state.neighborScratch);
    let cohX = 0;
    let cohY = 0;
    let cohCount = 0;
    let sepX = 0;
    let sepY = 0;
    let aliX = 0;
    let aliY = 0;

    const sepRSq = cfg.separationRadius * cfg.separationRadius;
    for (let i = 0; i < neighbors.length; i += 1) {
      const other = neighbors[i]!;
      if (other.id === duck.id || other.penId !== null) continue;
      const dx = other.x - duck.x;
      const dy = other.y - duck.y;
      const dSq = dx * dx + dy * dy;
      cohX += other.x;
      cohY += other.y;
      aliX += other.vx;
      aliY += other.vy;
      cohCount += 1;

      if (dSq < sepRSq && dSq > 1e-6) {
        const inv = 1 / Math.max(dSq, 16);
        sepX -= dx * inv * cfg.separationRadius;
        sepY -= dy * inv * cfg.separationRadius;
      }
    }

    let fx = 0;
    let fy = 0;

    if (cohCount > 0) {
      const cx = cohX / cohCount - duck.x;
      const cy = cohY / cohCount - duck.y;
      const cLen = Math.hypot(cx, cy) || 1;
      fx += (cx / cLen) * cfg.cohesionWeight;
      fy += (cy / cLen) * cfg.cohesionWeight;

      const aLen = Math.hypot(aliX, aliY) || 1;
      fx += (aliX / aLen) * cfg.alignmentWeight;
      fy += (aliY / aLen) * cfg.alignmentWeight;
    }

    fx += sepX * cfg.separationWeight;
    fy += sepY * cfg.separationWeight;

    // Player flee + Kwek! pulse + Si Kucing player scatter scoring
    for (const pl of state.players) {
      const radius = pl.kwekActiveSec > 0 ? cfg.kwekRadius : cfg.playerFleeRadius;
      const mult = pl.isCat
        ? pl.dashActiveSec > 0
          ? cfg.kwekFleeMultiplier * 1.35
          : 1.55
        : pl.kwekActiveSec > 0
          ? cfg.kwekFleeMultiplier
          : 1.0;

      const flee = computeFleeForcePure(duck.x, duck.y, pl.x, pl.y, radius, mult);
      if (flee.fx !== 0 || flee.fy !== 0) {
        fx += flee.fx * cfg.playerFleeWeight;
        fy += flee.fy * cfg.playerFleeWeight;
        if (pl.kwekActiveSec > 0 || pl.isCat) {
          duck.panicSec = Math.max(duck.panicSec, 0.55);
        }

        // Si Kucing scoring: +1 when cat scatters a duck near a pen gate zone
        if (pl.isCat && duck.scareCooldownSec <= 0) {
          const nearGate = state.pens.some((pen) => {
            const g = getPenGateInfo(pen);
            return Math.hypot(duck.x - g.cx, duck.y - g.cy) <= cfg.catGateZoneRadius;
          });
          if (nearGate) {
            duck.scareCooldownSec = 2.0;
            duck.panicSec = Math.max(duck.panicSec, 1.1);
            pl.roundScore += 1;
            pl.catScaresTotal += 1;
            events.push({ type: 'cat_scared_duck', catPlayerId: pl.playerId, x: duck.x, y: duck.y });
          }
        }
      }
    }

    // AI predator strong flee
    if (activePredatorThreat) {
      const pf = computeFleeForcePure(
        duck.x,
        duck.y,
        state.predator.x,
        state.predator.y,
        cfg.predatorFleeRadius,
        1.0,
      );
      if (pf.fx !== 0 || pf.fy !== 0) {
        fx += pf.fx * cfg.predatorFleeWeight;
        fy += pf.fy * cfg.predatorFleeWeight;
        duck.panicSec = Math.max(duck.panicSec, 0.75);
      }
    }

    // Active pickup attraction (Jagung & Peluit)
    for (const jag of state.jagungEffects) {
      const dx = jag.x - duck.x;
      const dy = jag.y - duck.y;
      const dist = Math.hypot(dx, dy);
      if (dist > 8 && dist <= jag.radius) {
        fx += (dx / dist) * cfg.jagungPullWeight;
        fy += (dy / dist) * cfg.jagungPullWeight;
      }
    }
    for (const pel of state.peluitEffects) {
      if (!pel.duckIds.includes(duck.id)) continue;
      const owner = state.players.find((pl) => pl.playerId === pel.ownerPlayerId);
      if (!owner) continue;
      const dx = owner.x - duck.x;
      const dy = owner.y - duck.y;
      const dist = Math.hypot(dx, dy);
      if (dist > 36) {
        fx += (dx / dist) * cfg.peluitPullWeight;
        fy += (dy / dist) * cfg.peluitPullWeight;
      }
    }

    // Seeded wander
    duck.wanderAngle += state.rng.range(-1, 1) * 2.4 * dt;
    fx += Math.cos(duck.wanderAngle) * cfg.wanderWeight;
    fy += Math.sin(duck.wanderAngle) * cfg.wanderWeight;

    // Arena edge avoidance
    const m = cfg.edgeMargin;
    if (duck.x < m) fx += ((m - duck.x) / m) * cfg.edgeAvoidWeight;
    if (duck.x > cfg.worldWidth - m) {
      fx -= ((duck.x - (cfg.worldWidth - m)) / m) * cfg.edgeAvoidWeight;
    }
    if (duck.y < m) fy += ((m - duck.y) / m) * cfg.edgeAvoidWeight;
    if (duck.y > cfg.worldHeight - m) {
      fy -= ((duck.y - (cfg.worldHeight - m)) / m) * cfg.edgeAvoidWeight;
    }

    // Integrate velocity with max turn rate & speed clamp
    const forceMag = Math.hypot(fx, fy);
    const curSpeed = Math.hypot(duck.vx, duck.vy);
    const curHeading = curSpeed > 1 ? Math.atan2(duck.vy, duck.vx) : duck.wanderAngle;
    const desiredHeading = forceMag > 0.01 ? Math.atan2(fy, fx) : curHeading;
    const deltaAngle = normalizeAngle(desiredHeading - curHeading);
    const maxStepAngle = cfg.duckMaxTurnRateRad * dt;
    const nextHeading = curHeading + clamp(deltaAngle, -maxStepAngle, maxStepAngle);

    const maxDuckSpd =
      duck.variant === 'cheeky' ? cfg.duckMaxSpeed * cfg.cheekyDuckSpeedBonus : cfg.duckMaxSpeed;
    const targetSpeed = clamp(45 + forceMag * 52, 42, maxDuckSpd);
    const nextSpeed = curSpeed + (targetSpeed - curSpeed) * clamp(6.5 * dt, 0, 1);
    duck.vx = Math.cos(nextHeading) * nextSpeed;
    duck.vy = Math.sin(nextHeading) * nextSpeed;

    const prevX = duck.x;
    const prevY = duck.y;
    duck.x += duck.vx * dt;
    duck.y += duck.vy * dt;

    // 1) Check one-way gate entry into any pen
    let enteredPen: PenEntity | null = null;
    for (const pen of state.pens) {
      if (checkOneWayGateEntryPure(prevX, prevY, duck.x, duck.y, pen, cfg.duckRadius)) {
        enteredPen = pen;
        break;
      }
    }

    if (enteredPen) {
      duck.penId = enteredPen.id;
      duck.panicSec = 0;
      duck.celebrateSec = 1.05;
      const pad = cfg.duckRadius + 6;
      duck.x = clamp(duck.x, enteredPen.x + pad, enteredPen.x + enteredPen.w - pad);
      duck.y = clamp(duck.y, enteredPen.y + pad, enteredPen.y + enteredPen.h - pad);
      enteredPen.duckCount += 1;
      enteredPen.gateOpenSec = 0.85;

      const isGolden = duck.variant === 'golden';
      const points = isGolden ? cfg.goldenDuckPoints : 1;

      if (enteredPen.ownerPlayerId) {
        const owner = state.players.find((pl) => pl.playerId === enteredPen!.ownerPlayerId);
        if (owner) {
          owner.roundScore += points;
          owner.ducksPennedTotal += 1;
          if (isGolden) {
            owner.goldenDucksPenned += 1;
            setHerderMood(owner, 'grin', 2.0, 'BEBEK EMAS! ✨', 1.6);
          } else {
            setHerderMood(owner, 'grin', 1.1);
          }
        }
      } else {
        // Kerja Bareng shared pen: credit nearest herder for Penggiring Terbaik stat
        let closest: HerderPlayer | null = null;
        let minD = Infinity;
        for (const pl of state.players) {
          const d = Math.hypot(pl.x - duck.x, pl.y - duck.y);
          if (d < minD) {
            minD = d;
            closest = pl;
          }
        }
        if (closest) {
          closest.ducksPennedTotal += 1;
          if (isGolden) {
            closest.goldenDucksPenned += 1;
            setHerderMood(closest, 'grin', 2.0, 'BEBEK EMAS! ✨', 1.6);
          } else {
            setHerderMood(closest, 'grin', 1.0);
          }
        }
      }

      events.push({
        type: 'duck_scored',
        penId: enteredPen.id,
        ownerPlayerId: enteredPen.ownerPlayerId,
        x: duck.x,
        y: duck.y,
        points,
        variant: duck.variant,
      });
      continue;
    }

    // 2) Keep free ducks outside pen walls & temporary fences & strictly inside arena bounds
    for (const pen of state.pens) {
      resolveCircleOutsidePen(duck, cfg.duckRadius, pen, true);
    }
    for (const fence of state.tempFences) {
      resolveCircleVsSegment(duck, cfg.duckRadius, fence.x1, fence.y1, fence.x2, fence.y2);
    }
    const r = cfg.duckRadius + 2;
    if (duck.x < r) {
      duck.x = r;
      duck.vx = Math.abs(duck.vx);
    } else if (duck.x > cfg.worldWidth - r) {
      duck.x = cfg.worldWidth - r;
      duck.vx = -Math.abs(duck.vx);
    }
    if (duck.y < r) {
      duck.y = r;
      duck.vy = Math.abs(duck.vy);
    } else if (duck.y > cfg.worldHeight - r) {
      duck.y = cfg.worldHeight - r;
      duck.vy = -Math.abs(duck.vy);
    }
    // Final safety guarantee: never stuck inside any pen if still free
    for (const pen of state.pens) {
      if (isPointInsidePen(duck.x, duck.y, pen, 1)) {
        resolveCircleOutsidePen(duck, cfg.duckRadius, pen, false);
      }
    }
  }

  state.lastFlockUpdateMs =
    typeof performance !== 'undefined' ? performance.now() - flockStartMs : 0;

  // Check round completion (timeout OR all ducks penned/carried off OR coop goal reached)
  const remainingFree = state.ducks.filter((d) => d.penId === null && !d.carriedOff).length;
  const coopGoalMet =
    state.mode === 'kerja-bareng' && (state.pens[0]?.duckCount ?? 0) >= state.coopGoal;

  if (state.timeRemainingSec <= 0 || remainingFree === 0 || coopGoalMet) {
    finalizeCurrentRound(state, events);
  }

  return events;
}

export function buildGiringSummary(state: GiringState): GiringMatchSummary {
  const penCountsByPlayer: Record<string, number> = {};
  let bestHerder: HerderPlayer | null = null;
  let topSaver: HerderPlayer | null = null;
  let totalDucksSaved = 0;
  let totalGoldenPenned = 0;

  for (const p of state.players) {
    penCountsByPlayer[p.playerId] = p.ducksPennedTotal;
    totalDucksSaved += p.ducksSaved;
    totalGoldenPenned += p.goldenDucksPenned;
    if (
      !bestHerder ||
      p.ducksPennedTotal > bestHerder.ducksPennedTotal ||
      (p.ducksPennedTotal === bestHerder.ducksPennedTotal && p.playerId < bestHerder.playerId)
    ) {
      bestHerder = p;
    }
    if (
      p.ducksSaved > 0 &&
      (!topSaver ||
        p.ducksSaved > topSaver.ducksSaved ||
        (p.ducksSaved === topSaver.ducksSaved && p.playerId < topSaver.playerId))
    ) {
      topSaver = p;
    }
  }

  const results = computeGiringResults(state);
  const sharedWin = results.filter((r) => r.rank === 1).length > 1;
  const coopStarList = state.roundsHistory
    .map((r) => r.coopStars ?? 0)
    .filter((_, idx) => idx < state.roundsHistory.length);
  const coopStarsAvg =
    coopStarList.length > 0
      ? Math.round((coopStarList.reduce((a, b) => a + b, 0) / coopStarList.length) * 10) / 10
      : 0;
  const coopBestStars = coopStarList.length > 0 ? Math.max(...coopStarList) : 0;

  return {
    mode: state.mode,
    preset: state.preset,
    farm: state.farm,
    rounds: state.roundsHistory,
    sharedWin,
    penCountsByPlayer,
    bestHerderName: bestHerder?.name ?? null,
    bestHerderCount: bestHerder?.ducksPennedTotal ?? 0,
    totalDucksSaved,
    topSaverName: topSaver?.name ?? null,
    topSaverCount: topSaver?.ducksSaved ?? 0,
    totalGoldenPenned,
    coopStarsAvg,
    coopBestStars,
  };
}

export function computeGiringResults(state: GiringState): GameResult[] {
  const sorted = [...state.players].sort((a, b) => {
    if (b.totalScore !== a.totalScore) return b.totalScore - a.totalScore;
    if (b.ducksPennedTotal !== a.ducksPennedTotal) return b.ducksPennedTotal - a.ducksPennedTotal;
    return a.name.localeCompare(b.name);
  });

  // Shared rank on exact score ties!
  let currentRank = 1;
  return sorted.map((p, idx) => {
    if (idx > 0 && p.totalScore < sorted[idx - 1]!.totalScore) {
      currentRank = idx + 1;
    }
    return {
      playerId: p.playerId,
      name: p.name,
      avatar: p.avatar,
      color: p.color,
      score: p.totalScore,
      rank: state.mode === 'kerja-bareng' ? 1 : currentRank,
    };
  });
}

export function replayGiringMatch(
  players: PlayerPublic[],
  seed: number,
  options: {
    mode?: GiringModeId;
    preset?: GiringPresetId;
    farm?: GiringFarmId;
    configOverrides?: Partial<GiringBebekConfig>;
  },
  inputLog: readonly LoggedGiringInput[],
  totalTicks: number,
): GiringState {
  const state = createGiringState(players, seed, options);
  let idx = 0;

  while (state.tick < totalTicks && state.phase !== 'finished') {
    while (idx < inputLog.length && inputLog[idx]!.tick <= state.tick) {
      const entry = inputLog[idx]!;
      if (entry.kind === 'stick') {
        setGiringStick(state, entry.playerId, entry.x ?? 0, entry.y ?? 0);
      } else if (entry.kind === 'kwek') {
        triggerGiringActionPure(state, entry.playerId);
      }
      idx += 1;
    }
    stepGiringSimulation(state, state.config.fixedDt);
  }
  return state;
}
