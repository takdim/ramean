import type { GameResult, PlayerPublic } from '@ramean/shared';
import { createSeededRng } from '../_shared/prng';
import {
  ARUNG_JERAM_CONFIG,
  ARUNG_MODES,
  type ArungJeramConfig,
  type ArungModeId,
} from './config';
import {
  sampleRiverCenterX,
  sampleRiverElevation,
  sampleRiverHalfWidth,
  sampleRiverSlope,
  type RiverLevelDef,
} from './levels';

export type ArungPhase = 'countdown' | 'playing' | 'finished';
export type ArungSeatSide = 'left' | 'right';
export type ArungMood = 'chill' | 'paddle' | 'hyped' | 'panic' | 'dizzy' | 'hero';
export type ArungPrimaryCtx = 'paddle' | 'brake' | 'pull' | 'swim';
export type ArungSecondaryCtx = 'ring' | 'aiming' | 'bail' | 'whack' | 'hop' | 'swim';

export interface ArungPlayerState {
  id: string;
  name: string;
  avatar: PlayerPublic['avatar'];
  color: string;
  seatIndex: number;
  side: ArungSeatSide;
  localX: number;
  localZ: number; // + front (downstream), - rear
  stickX: number;
  stickY: number;
  // Overboard swimming state
  overboard: boolean;
  worldX: number;
  worldS: number;
  overboardTimer: number;
  // Cooldowns & animations
  paddleCooldown: number;
  paddleAnim: number; // 0..1 swing animation
  paddleStrokeDir: 1 | -1; // 1 forward, -1 brake
  whackAnim: number; // 0..1
  bailAnim: number; // 0..1
  bailCooldown: number;
  whackCooldown: number;
  ringCooldown: number;
  aimingRing: boolean;
  ringCharge: number;
  // Mood & speech bubble
  mood: ArungMood;
  moodTimer: number;
  bubbleText: string | null;
  bubbleTimer: number;
  // Personal stats & score
  score: number;
  paddlesCount: number;
  syncPaddles: number;
  rescues: number;
  bails: number;
  crocsWhacked: number;
  treasuresCollected: number;
  fallsOverboard: number;
  // Solo (1 Orang 1 Perahu) mode fields
  finishRank: number | null;
  finishTimeMs: number | null;
  soloRhythmCount: number;
  soloLastPaddleAt: number;
  soloTriggeredWaterfalls: Set<string>;
  soloTriggeredRamps: Map<string, number>;
  soloPassedGates: Set<string>;
}

export interface RaftState {
  s: number; // downstream distance (0..river.length)
  x: number; // world lateral X
  y: number; // height above river surface (>= 0)
  vs: number;
  vx: number;
  vy: number;
  yaw: number; // radians, + turns right (+X), - turns left (-X)
  yawRate: number;
  pitch: number;
  roll: number;
  waterLevel: number; // 0..100
  invulnTimer: number;
  syncBoostTimer: number;
  hopCooldown: number;
  lastHopAt: number;
  lastHopPlayerId: string | null;
  lastPaddleAt: number;
  lastPaddleSide: ArungSeatSide | null;
  lastPaddlePlayerId: string | null;
  capsizeTimer: number;
  checkpointS: number;
  checkpointIndex: number;
  hitFlashTimer: number;
}

export interface ActiveLogState {
  id: string;
  s: number;
  offsetX: number;
  width: number;
  breakable: boolean;
  broken: boolean;
}

export interface ActiveCrocState {
  id: string;
  s: number;
  baseOffsetX: number;
  patrolSpan: number;
  speed: number;
  phase: number;
  x: number;
  facing: 1 | -1;
  knockedTimer: number;
  knockVx: number;
  knockVy: number;
  knockY: number;
}

export interface ActiveGeyserState {
  id: string;
  s: number;
  offsetX: number;
  radius: number;
  periodSec: number;
  activeSec: number;
  phaseSec: number;
  state: 'calm' | 'warning' | 'erupting';
  intensity: number; // 0..1
}

export interface ActiveGateState {
  id: string;
  s: number;
  gapOffsetX: number;
  currentGapX: number;
  gapHalfWidth: number;
  periodSec: number;
  phaseSec: number;
  kind: 'bamboo' | 'sluice';
  passed: boolean;
}

export interface ActiveTreasureState {
  id: string;
  s: number;
  offsetX: number;
  altitude: number;
  kind: 'coin' | 'chest' | 'crown';
  points: number;
  collected: boolean;
}

export interface LifeRingProjectile {
  id: number;
  throwerId: string;
  startX: number;
  startS: number;
  targetX: number;
  targetS: number;
  elapsed: number;
  duration: number;
  x: number;
  s: number;
  y: number;
}

export interface ArungAnnouncement {
  text: string;
  color: string;
  timer: number;
}

export type ArungSimEvent =
  | { type: 'countdown_tick'; secondsLeft: number }
  | { type: 'match_start' }
  | { type: 'paddle'; playerId: string; brake: boolean; x: number; s: number }
  | { type: 'sync_boost'; x: number; s: number }
  | { type: 'hop'; superHop: boolean; x: number; s: number }
  | { type: 'ramp_launch'; x: number; s: number }
  | { type: 'bail'; playerId: string; x: number; s: number }
  | { type: 'whack'; playerId: string; target: 'croc' | 'log' | 'rival'; x: number; s: number }
  | { type: 'rock_hit'; x: number; s: number; waterAdded: number }
  | { type: 'log_break'; x: number; s: number }
  | { type: 'croc_bite'; x: number; s: number }
  | { type: 'geyser_blast'; x: number; s: number }
  | { type: 'gate_pass'; x: number; s: number }
  | { type: 'waterfall_drop'; label: string; stylish: boolean; x: number; s: number }
  | { type: 'overboard'; playerId: string; x: number; s: number }
  | { type: 'ring_throw'; throwerId: string; x: number; s: number }
  | { type: 'rescue'; rescuerId: string; victimId: string; viaRing: boolean; x: number; s: number }
  | { type: 'treasure'; playerId: string; kind: 'coin' | 'chest' | 'crown'; points: number; x: number; s: number; y: number }
  | { type: 'checkpoint'; label: string; x: number; s: number }
  | { type: 'capsize'; x: number; s: number }
  | { type: 'finish'; finishedRiver: boolean; elapsedSec: number };

export interface ArungMatchSummary {
  riverId: RiverLevelDef['id'];
  riverName: string;
  mode: ArungModeId;
  modeLabel: string;
  finishedRiver: boolean;
  progressPct: number;
  finishTimeMs: number | null;
  teamScore: number;
  stars: number;
  starThresholds: [number, number, number];
  totalSyncBoosts: number;
  totalWaterfallsCleared: number;
  totalTreasures: number;
  totalRescues: number;
  totalCapsizes: number;
  paddleEngineName: string | null;
  paddleEngineCount: number;
  heroRescuerName: string | null;
  heroRescuerCount: number;
  guardianName: string | null;
  guardianCount: number;
  mostSplashName: string | null;
  mostSplashCount: number;
  sharedWin: boolean;
}

export interface ArungState {
  phase: ArungPhase;
  mode: ArungModeId;
  river: RiverLevelDef;
  config: ArungJeramConfig;
  seed: number;
  countdownLeft: number;
  lastCountdownWhole: number;
  elapsedSec: number;
  timeLeftSec: number;
  raft: RaftState;
  soloRafts: Record<string, RaftState>;
  soloFinishOrder: string[];
  soloFinishGraceTimer: number | null;
  players: ArungPlayerState[];
  logs: ActiveLogState[];
  crocs: ActiveCrocState[];
  geysers: ActiveGeyserState[];
  gates: ActiveGateState[];
  treasures: ActiveTreasureState[];
  rings: LifeRingProjectile[];
  nextRingId: number;
  triggeredWaterfalls: Set<string>;
  triggeredRamps: Map<string, number>;
  teamScore: number;
  totalSyncBoosts: number;
  totalWaterfallsCleared: number;
  totalTreasures: number;
  totalRescues: number;
  totalCapsizes: number;
  finishedRiver: boolean;
  finishTimeMs: number | null;
  announcement: ArungAnnouncement | null;
  rngState: () => number;
}

function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

function setMood(p: ArungPlayerState, mood: ArungMood, duration: number, bubble?: string): void {
  p.mood = mood;
  p.moodTimer = Math.max(p.moodTimer, duration);
  if (bubble) {
    p.bubbleText = bubble;
    p.bubbleTimer = Math.max(1.4, duration);
  }
}

function setAnnouncement(state: ArungState, text: string, color: string, duration = 2.0): void {
  state.announcement = { text, color, timer: duration };
}

function buildSeatLayout(count: number): Array<{ side: ArungSeatSide; localX: number; localZ: number }> {
  const n = Math.max(1, count);
  const rows = Math.ceil(n / 2);
  const seats: Array<{ side: ArungSeatSide; localX: number; localZ: number }> = [];
  for (let i = 0; i < n; i += 1) {
    const side: ArungSeatSide = i % 2 === 0 ? 'left' : 'right';
    const row = Math.floor(i / 2);
    const localX = side === 'left' ? -1.02 : 1.02;
    const localZ =
      rows === 1 ? 0 : 0.95 - (row / Math.max(1, rows - 1)) * 1.9;
    seats.push({ side, localX, localZ });
  }
  return seats;
}

export function getPlayerRaft(state: ArungState, playerId: string): RaftState {
  if (state.mode === 'solo') {
    const personal = state.soloRafts[playerId];
    if (personal) return personal;
  }
  return state.raft;
}

export function getSoloRaceRank(state: ArungState, playerId: string): number {
  if (state.mode !== 'solo') return 1;
  const sorted = [...state.players].sort((a, b) => {
    const aFin = a.finishRank ?? 999;
    const bFin = b.finishRank ?? 999;
    if (aFin !== bFin) return aFin - bFin;
    const aS = state.soloRafts[a.id]?.s ?? 0;
    const bS = state.soloRafts[b.id]?.s ?? 0;
    if (Math.abs(bS - aS) > 0.2) return bS - aS;
    return b.score - a.score;
  });
  const idx = sorted.findIndex((pl) => pl.id === playerId);
  return idx >= 0 ? idx + 1 : state.players.length;
}

export function getPlayerWorldSeatPos(
  raft: RaftState,
  p: ArungPlayerState,
): { x: number; s: number } {
  if (p.overboard) {
    return { x: p.worldX, s: p.worldS };
  }
  const cos = Math.cos(raft.yaw);
  const sin = Math.sin(raft.yaw);
  // localX is right (+X), localZ is forward (+s)
  const wx = raft.x + p.localX * cos + p.localZ * sin;
  const ws = raft.s + p.localZ * cos - p.localX * sin;
  return { x: wx, s: ws };
}

export function computeRingLandingPoint(
  state: ArungState,
  p: ArungPlayerState,
): { x: number; s: number; range: number } {
  const origin = getPlayerWorldSeatPos(state.raft, p);
  const chargeFrac = clamp(p.ringCharge / state.config.ringChargeSec, 0, 1);
  const range =
    state.config.ringMinRange +
    (state.config.ringMaxRange - state.config.ringMinRange) * chargeFrac;

  let dirX = p.stickX;
  let dirS = -p.stickY; // stickY < 0 means UP on screen = downstream (+s)
  const mag = Math.hypot(dirX, dirS);

  if (mag < 0.18) {
    // Smart auto-aim toward the nearest overboard teammate!
    let best: ArungPlayerState | null = null;
    let bestD = Infinity;
    for (const other of state.players) {
      if (!other.overboard || other.id === p.id) continue;
      const d = Math.hypot(other.worldX - origin.x, other.worldS - origin.s);
      if (d < bestD) {
        bestD = d;
        best = other;
      }
    }
    if (best && bestD > 0.1) {
      dirX = (best.worldX - origin.x) / bestD;
      dirS = (best.worldS - origin.s) / bestD;
      const clampedRange = clamp(bestD, state.config.ringMinRange, state.config.ringMaxRange);
      return {
        x: origin.x + dirX * clampedRange,
        s: origin.s + dirS * clampedRange,
        range: clampedRange,
      };
    }
    // Default slightly behind/side of seat
    dirX = p.side === 'left' ? -0.7 : 0.7;
    dirS = -0.7;
  } else {
    dirX /= mag;
    dirS /= mag;
  }

  return {
    x: origin.x + dirX * range,
    s: origin.s + dirS * range,
    range,
  };
}

export function createArungState(
  players: PlayerPublic[],
  river: RiverLevelDef,
  mode: ArungModeId,
  seed: number,
  config: ArungJeramConfig = ARUNG_JERAM_CONFIG,
): ArungState {
  const rng = createSeededRng(seed).next;
  const startS = 8;
  const startX = sampleRiverCenterX(river, startS);
  const seats = buildSeatLayout(players.length);

  const isSolo = mode === 'solo';
  const startHalfW = sampleRiverHalfWidth(river, startS) - 1.6;
  const soloRafts: Record<string, RaftState> = {};

  const playerStates: ArungPlayerState[] = players.map((pl, idx) => {
    const seat = seats[idx]!;
    const frac = players.length <= 1 ? 0 : idx / (players.length - 1) - 0.5;
    const soloX = startX + frac * Math.min(startHalfW * 1.65, players.length * 2.15);
    const soloS = startS - (idx % 2) * 1.1;

    if (isSolo) {
      soloRafts[pl.id] = {
        s: soloS,
        x: soloX,
        y: 0,
        vs: 0,
        vx: 0,
        vy: 0,
        yaw: 0,
        yawRate: 0,
        pitch: 0,
        roll: 0,
        waterLevel: 0,
        invulnTimer: 1.5,
        syncBoostTimer: 0,
        hopCooldown: 0,
        lastHopAt: -10,
        lastHopPlayerId: null,
        lastPaddleAt: -10,
        lastPaddleSide: null,
        lastPaddlePlayerId: null,
        capsizeTimer: 0,
        checkpointS: startS,
        checkpointIndex: 0,
        hitFlashTimer: 0,
      };
    }

    return {
      id: pl.id,
      name: pl.name,
      avatar: pl.avatar,
      color: pl.color,
      seatIndex: idx,
      side: seat.side,
      localX: isSolo ? 0 : seat.localX,
      localZ: isSolo ? 0 : seat.localZ,
      stickX: 0,
      stickY: 0,
      overboard: false,
      worldX: isSolo ? soloX : startX + seat.localX,
      worldS: isSolo ? soloS : startS + seat.localZ,
      overboardTimer: 0,
      paddleCooldown: 0,
      paddleAnim: 0,
      paddleStrokeDir: 1,
      whackAnim: 0,
      bailAnim: 0,
      bailCooldown: 0,
      whackCooldown: 0,
      ringCooldown: 0,
      aimingRing: false,
      ringCharge: 0,
      mood: 'chill',
      moodTimer: 0,
      bubbleText: isSolo
        ? 'GAS BALAP! 🏎️'
        : seat.side === 'left'
          ? 'SISI KIRI! ⬅️'
          : 'SISI KANAN! ➡️',
      bubbleTimer: 2.8,
      score: 0,
      paddlesCount: 0,
      syncPaddles: 0,
      rescues: 0,
      bails: 0,
      crocsWhacked: 0,
      treasuresCollected: 0,
      fallsOverboard: 0,
      finishRank: null,
      finishTimeMs: null,
      soloRhythmCount: 0,
      soloLastPaddleAt: -10,
      soloTriggeredWaterfalls: new Set<string>(),
      soloTriggeredRamps: new Map<string, number>(),
      soloPassedGates: new Set<string>(),
    };
  });

  const raft: RaftState = {
    s: startS,
    x: startX,
    y: 0,
    vs: 0,
    vx: 0,
    vy: 0,
    yaw: 0,
    yawRate: 0,
    pitch: 0,
    roll: 0,
    waterLevel: 0,
    invulnTimer: 1.5,
    syncBoostTimer: 0,
    hopCooldown: 0,
    lastHopAt: -10,
    lastHopPlayerId: null,
    lastPaddleAt: -10,
    lastPaddleSide: null,
    lastPaddlePlayerId: null,
    capsizeTimer: 0,
    checkpointS: startS,
    checkpointIndex: 0,
    hitFlashTimer: 0,
  };

  return {
    phase: config.countdownSec > 0 ? 'countdown' : 'playing',
    mode,
    river,
    config,
    seed,
    countdownLeft: config.countdownSec,
    lastCountdownWhole: Math.ceil(config.countdownSec),
    elapsedSec: 0,
    timeLeftSec: config.matchDurationSec,
    raft,
    soloRafts,
    soloFinishOrder: [],
    soloFinishGraceTimer: null,
    players: playerStates,
    logs: river.logs.map((l) => ({ ...l, broken: false })),
    crocs: river.crocs.map((c) => {
      const cx = sampleRiverCenterX(river, c.s) + c.offsetX;
      return {
        id: c.id,
        s: c.s,
        baseOffsetX: c.offsetX,
        patrolSpan: c.patrolSpan,
        speed: c.speed,
        phase: c.phase,
        x: cx,
        facing: 1,
        knockedTimer: 0,
        knockVx: 0,
        knockVy: 0,
        knockY: 0,
      };
    }),
    geysers: river.geysers.map((g) => ({
      ...g,
      state: 'calm',
      intensity: 0,
    })),
    gates: river.gates.map((gt) => ({
      id: gt.id,
      s: gt.s,
      gapOffsetX: gt.gapOffsetX,
      currentGapX: sampleRiverCenterX(river, gt.s) + gt.gapOffsetX,
      gapHalfWidth: 2.35,
      periodSec: gt.periodSec,
      phaseSec: gt.phaseSec,
      kind: gt.kind,
      passed: false,
    })),
    treasures: river.treasures.map((t) => ({ ...t, collected: false })),
    rings: [],
    nextRingId: 1,
    triggeredWaterfalls: new Set<string>(),
    triggeredRamps: new Map<string, number>(),
    teamScore: 0,
    totalSyncBoosts: 0,
    totalWaterfallsCleared: 0,
    totalTreasures: 0,
    totalRescues: 0,
    totalCapsizes: 0,
    finishedRiver: false,
    finishTimeMs: null,
    announcement: null,
    rngState: rng,
  };
}

export function setArungStick(state: ArungState, playerId: string, x: number, y: number): void {
  const p = state.players.find((pl) => pl.id === playerId);
  if (!p) return;
  p.stickX = clamp(x, -1, 1);
  p.stickY = clamp(y, -1, 1);
}

function findNearestOverboard(
  state: ArungState,
  fromX: number,
  fromS: number,
  maxDist: number,
  excludeId?: string,
): ArungPlayerState | null {
  let best: ArungPlayerState | null = null;
  let bestD = maxDist;
  for (const pl of state.players) {
    if (!pl.overboard || pl.id === excludeId) continue;
    const d = Math.hypot(pl.worldX - fromX, pl.worldS - fromS);
    if (d <= bestD) {
      bestD = d;
      best = pl;
    }
  }
  return best;
}

function findWhackTarget(
  state: ArungState,
  fromX: number,
  fromS: number,
): { kind: 'croc'; croc: ActiveCrocState } | { kind: 'log'; log: ActiveLogState } | null {
  const maxR = state.config.whackRange;
  let bestCroc: ActiveCrocState | null = null;
  let bestD = maxR;
  for (const croc of state.crocs) {
    if (croc.knockedTimer > 0) continue;
    const d = Math.hypot(croc.x - fromX, croc.s - fromS);
    if (d <= bestD) {
      bestD = d;
      bestCroc = croc;
    }
  }
  if (bestCroc) return { kind: 'croc', croc: bestCroc };

  for (const log of state.logs) {
    if (log.broken || !log.breakable) continue;
    const lx = sampleRiverCenterX(state.river, log.s) + log.offsetX;
    const d = Math.hypot(lx - fromX, log.s - fromS);
    if (d <= maxR + 0.6) {
      return { kind: 'log', log };
    }
  }
  return null;
}

function findNearbySoloRival(
  state: ArungState,
  selfId: string,
  fromX: number,
  fromS: number,
  maxDist: number,
): ArungPlayerState | null {
  if (state.mode !== 'solo') return null;
  let best: ArungPlayerState | null = null;
  let bestD = maxDist;
  for (const other of state.players) {
    if (other.id === selfId || other.finishRank !== null) continue;
    const otherRaft = state.soloRafts[other.id];
    if (!otherRaft || otherRaft.capsizeTimer > 0) continue;
    const d = Math.hypot(otherRaft.x - fromX, otherRaft.s - fromS);
    if (d <= bestD) {
      bestD = d;
      best = other;
    }
  }
  return best;
}

export function getArungContextActions(
  state: ArungState,
  playerId: string,
): {
  primary: ArungPrimaryCtx;
  secondary: ArungSecondaryCtx;
  anyOverboard: boolean;
  waterDanger: boolean;
} {
  const p = state.players.find((pl) => pl.id === playerId);
  const raft = getPlayerRaft(state, playerId);
  const anyOverboard = state.mode !== 'solo' && state.players.some((pl) => pl.overboard);
  const waterDanger = raft.waterLevel >= 55;
  if (!p) {
    return { primary: 'paddle', secondary: 'hop', anyOverboard, waterDanger };
  }

  if (state.mode === 'solo') {
    const primary: ArungPrimaryCtx = p.stickY > 0.45 ? 'brake' : 'paddle';
    let secondary: ArungSecondaryCtx = 'hop';
    if (raft.waterLevel >= 25) {
      secondary = 'bail';
    } else if (
      findWhackTarget(state, raft.x, raft.s) ||
      findNearbySoloRival(state, p.id, raft.x, raft.s, 3.8)
    ) {
      secondary = 'whack';
    } else {
      secondary = 'hop';
    }
    return { primary, secondary, anyOverboard: false, waterDanger };
  }

  if (p.overboard) {
    return { primary: 'swim', secondary: 'swim', anyOverboard, waterDanger };
  }

  const pos = getPlayerWorldSeatPos(state.raft, p);
  const nearOverboard = findNearestOverboard(
    state,
    pos.x,
    pos.s,
    state.config.overboardHandRescueDist,
    p.id,
  );
  const primary: ArungPrimaryCtx = nearOverboard
    ? 'pull'
    : p.stickY > 0.45
      ? 'brake'
      : 'paddle';

  let secondary: ArungSecondaryCtx = 'hop';
  if (p.aimingRing) {
    secondary = 'aiming';
  } else if (anyOverboard && p.ringCooldown <= 0) {
    secondary = 'ring';
  } else if (state.raft.waterLevel >= 25) {
    secondary = 'bail';
  } else if (findWhackTarget(state, pos.x, pos.s)) {
    secondary = 'whack';
  } else {
    secondary = 'hop';
  }

  return { primary, secondary, anyOverboard, waterDanger };
}

function awardPoints(
  state: ArungState,
  player: ArungPlayerState | null,
  points: number,
  sharedTeamBonus = true,
): void {
  if (points <= 0) return;
  if (sharedTeamBonus) {
    state.teamScore += points;
  }
  if (player) {
    player.score += points;
  }
}

export function triggerArungPrimaryA(state: ArungState, playerId: string): ArungSimEvent[] {
  const events: ArungSimEvent[] = [];
  if (state.phase !== 'playing') return events;

  const p = state.players.find((pl) => pl.id === playerId);
  if (!p) return events;

  if (state.mode === 'solo') {
    const myRaft = state.soloRafts[p.id];
    if (!myRaft || myRaft.capsizeTimer > 0 || p.finishRank !== null) return events;
    if (p.paddleCooldown > 0) return events;
    p.paddleCooldown = state.config.paddleCooldownSec * 0.92;
    p.paddleAnim = 1;
    p.paddlesCount += 1;
    // Alternate visual paddle side on solo kayak!
    p.side = p.paddlesCount % 2 === 0 ? 'left' : 'right';

    const isBrake = p.stickY > 0.45;
    p.paddleStrokeDir = isBrake ? -1 : 1;

    if (isBrake) {
      myRaft.vs = Math.max(1.8, myRaft.vs + state.config.brakeForwardImpulse);
      myRaft.vx += p.stickX * 2.2;
      p.soloRhythmCount = 0;
      setMood(p, 'paddle', 0.6, 'REM! 🛑');
    } else {
      const fwd = state.config.paddleForwardImpulse * 1.12;
      myRaft.vs += fwd;
      myRaft.vx += p.stickX * 2.6;
      setMood(p, 'paddle', 0.55);

      const dtSinceLast = state.elapsedSec - p.soloLastPaddleAt;
      if (dtSinceLast <= 0.65 && dtSinceLast >= 0.18) {
        p.soloRhythmCount += 1;
      } else {
        p.soloRhythmCount = 1;
      }
      p.soloLastPaddleAt = state.elapsedSec;

      if (p.soloRhythmCount >= 3) {
        p.soloRhythmCount = 0;
        myRaft.syncBoostTimer = Math.max(
          myRaft.syncBoostTimer,
          state.config.syncBoostDurationSec,
        );
        myRaft.vs += 3.4;
        p.syncPaddles += 1;
        state.totalSyncBoosts += 1;
        awardPoints(state, p, 45, true);
        setMood(p, 'hyped', 1.25, 'TURBO SOLO! ⚡');
        setAnnouncement(state, `⚡ ${p.name} TURBO SOLO!`, '#FFD23F', 1.15);
        events.push({ type: 'sync_boost', x: myRaft.x, s: myRaft.s });
      }
    }

    events.push({
      type: 'paddle',
      playerId: p.id,
      brake: isBrake,
      x: myRaft.x,
      s: myRaft.s,
    });
    return events;
  }

  if (state.raft.capsizeTimer > 0) return events;

  // 1. Overboard swim burst toward raft!
  if (p.overboard) {
    if (p.paddleCooldown > 0) return events;
    p.paddleCooldown = 0.24;
    p.paddleAnim = 1;
    const dx = state.raft.x - p.worldX;
    const ds = state.raft.s - p.worldS;
    const dist = Math.hypot(dx, ds) || 1;
    p.worldX += (dx / dist) * 1.45;
    p.worldS += (ds / dist) * 1.45;
    setMood(p, 'paddle', 0.5, 'RENANG! 🏊');
    events.push({ type: 'paddle', playerId: p.id, brake: false, x: p.worldX, s: p.worldS });
    // Check immediate climb aboard
    const newDist = Math.hypot(state.raft.x - p.worldX, state.raft.s - p.worldS);
    if (newDist <= state.config.overboardAutoRescueDist) {
      p.overboard = false;
      p.overboardTimer = 0;
      setMood(p, 'hero', 1.2, 'NAIK LAGI! 😅');
    }
    return events;
  }

  const pos = getPlayerWorldSeatPos(state.raft, p);

  // 2. Pull nearby overboard teammate straight back into the raft!
  const victim = findNearestOverboard(
    state,
    pos.x,
    pos.s,
    state.config.overboardHandRescueDist,
    p.id,
  );
  if (victim) {
    victim.overboard = false;
    victim.overboardTimer = 0;
    p.rescues += 1;
    state.totalRescues += 1;
    awardPoints(state, p, 150, true);
    setMood(p, 'hero', 1.8, 'KETARIK! 🛟');
    setMood(victim, 'hyped', 1.6, 'MAKASIH BOS! 🙌');
    setAnnouncement(state, `🛟 ${p.name} TARIK ${victim.name} NAIK! +150`, '#06D6A0', 1.9);
    events.push({
      type: 'rescue',
      rescuerId: p.id,
      victimId: victim.id,
      viaRing: false,
      x: state.raft.x,
      s: state.raft.s,
    });
    return events;
  }

  // 3. Regular Paddle or Back-Paddle Brake
  if (p.paddleCooldown > 0) return events;
  p.paddleCooldown = state.config.paddleCooldownSec;
  p.paddleAnim = 1;
  p.paddlesCount += 1;

  const isBrake = p.stickY > 0.45;
  p.paddleStrokeDir = isBrake ? -1 : 1;
  const sideSign = p.side === 'left' ? -1 : 1;

  if (isBrake) {
    state.raft.vs = Math.max(1.5, state.raft.vs + state.config.brakeForwardImpulse);
    // Braking on left pulls raft nose left (-yawRate); right pulls nose right (+yawRate)
    state.raft.yawRate += sideSign * state.config.brakeTurnImpulse;
    state.raft.vx += sideSign * 1.1;
    setMood(p, 'paddle', 0.65, 'REM! 🛑');
  } else {
    const fwd = state.config.paddleForwardImpulse;
    state.raft.vs += Math.cos(state.raft.yaw) * fwd;
    state.raft.vx += Math.sin(state.raft.yaw) * fwd * 0.85;
    // Left paddle pushes nose right (+yawRate); right paddle pushes nose left (-yawRate)
    state.raft.yawRate += -sideSign * state.config.paddleTurnImpulse;
    setMood(p, 'paddle', 0.55);

    // Sync Boost check: another teammate paddled within syncWindowSec!
    const timeSinceLast = state.elapsedSec - state.raft.lastPaddleAt;
    if (
      state.raft.lastPaddlePlayerId &&
      state.raft.lastPaddlePlayerId !== p.id &&
      timeSinceLast <= state.config.syncWindowSec
    ) {
      const partner = state.players.find((pl) => pl.id === state.raft.lastPaddlePlayerId);
      const oppositeSides = state.raft.lastPaddleSide !== p.side;
      state.raft.syncBoostTimer = Math.max(
        state.raft.syncBoostTimer,
        state.config.syncBoostDurationSec,
      );
      state.raft.vs += oppositeSides ? 3.2 : 2.1;
      // Straighten yaw gently on opposite-side sync so boat rockets straight!
      if (oppositeSides) {
        state.raft.yawRate *= 0.25;
      }
      p.syncPaddles += 1;
      if (partner) {
        partner.syncPaddles += 1;
        setMood(partner, 'hyped', 1.2);
      }
      state.totalSyncBoosts += 1;
      awardPoints(state, p, 40, true);
      if (partner) awardPoints(state, partner, 40, false);
      setMood(p, 'hyped', 1.2, 'KOMPAK! ⚡');
      setAnnouncement(state, '⚡ DAYUNG KOMPAK! TURBO!', '#FFD23F', 1.25);
      // Reset pairing so the next pair needs fresh strokes
      state.raft.lastPaddlePlayerId = null;
      state.raft.lastPaddleAt = -10;
      events.push({ type: 'sync_boost', x: state.raft.x, s: state.raft.s });
    } else {
      state.raft.lastPaddleAt = state.elapsedSec;
      state.raft.lastPaddleSide = p.side;
      state.raft.lastPaddlePlayerId = p.id;
    }
  }

  events.push({
    type: 'paddle',
    playerId: p.id,
    brake: isBrake,
    x: pos.x,
    s: pos.s,
  });
  return events;
}

export function setArungSecondaryB(
  state: ArungState,
  playerId: string,
  pressed: boolean,
): ArungSimEvent[] {
  const events: ArungSimEvent[] = [];
  if (state.phase !== 'playing') return events;

  const p = state.players.find((pl) => pl.id === playerId);
  if (!p) return events;

  if (state.mode === 'solo') {
    if (!pressed) return events;
    const myRaft = state.soloRafts[p.id];
    if (!myRaft || myRaft.capsizeTimer > 0 || p.finishRank !== null) return events;

    // Priority 1: Bail water out of personal kayak
    if (myRaft.waterLevel >= 25 && p.bailCooldown <= 0) {
      p.bailCooldown = state.config.bailCooldownSec;
      p.bailAnim = 1;
      p.bails += 1;
      myRaft.waterLevel = Math.max(0, myRaft.waterLevel - state.config.bailAmount * 1.15);
      awardPoints(state, p, 35, true);
      setMood(p, 'paddle', 0.75, 'TIMBA AIR! 🪣');
      events.push({ type: 'bail', playerId: p.id, x: myRaft.x, s: myRaft.s });
      return events;
    }

    // Priority 2: Whack Crocodile, Breakable Log, OR Slap Nearby Rival Kayak!
    if (p.whackCooldown <= 0) {
      const whackTarget = findWhackTarget(state, myRaft.x, myRaft.s);
      if (whackTarget) {
        p.whackCooldown = state.config.whackCooldownSec;
        p.whackAnim = 1;
        if (whackTarget.kind === 'croc') {
          const croc = whackTarget.croc;
          croc.knockedTimer = 6.0;
          croc.knockVx = (croc.x >= myRaft.x ? 1 : -1) * 14;
          croc.knockVy = 9.5;
          croc.knockY = 0.2;
          p.crocsWhacked += 1;
          awardPoints(state, p, 140, true);
          setMood(p, 'hero', 1.4, 'HUS BUAYA! 💥');
          setAnnouncement(state, `💥 ${p.name} USIR BUAYA! +140`, '#FF9F1C', 1.4);
          events.push({ type: 'whack', playerId: p.id, target: 'croc', x: croc.x, s: croc.s });
        } else {
          whackTarget.log.broken = true;
          p.crocsWhacked += 1;
          awardPoints(state, p, 120, true);
          setMood(p, 'hero', 1.3, 'DOBRAK KAYU! 🪵');
          setAnnouncement(state, `🪵 ${p.name} DOBRAK KAYU! +120`, '#06D6A0', 1.4);
          events.push({
            type: 'whack',
            playerId: p.id,
            target: 'log',
            x: sampleRiverCenterX(state.river, whackTarget.log.s) + whackTarget.log.offsetX,
            s: whackTarget.log.s,
          });
        }
        return events;
      }

      const rival = findNearbySoloRival(state, p.id, myRaft.x, myRaft.s, 3.8);
      if (rival) {
        const rivalRaft = state.soloRafts[rival.id]!;
        p.whackCooldown = state.config.whackCooldownSec * 1.4;
        p.whackAnim = 1;
        const dx = rivalRaft.x - myRaft.x;
        const sign = dx >= 0 ? 1 : -1;
        rivalRaft.vx += sign * 8.2;
        rivalRaft.yawRate += sign * 3.2;
        rivalRaft.hitFlashTimer = 0.4;
        rivalRaft.waterLevel = Math.min(state.config.maxWaterLevel - 2, rivalRaft.waterLevel + 16);
        p.crocsWhacked += 1;
        awardPoints(state, p, 75, true);
        setMood(p, 'hero', 1.2, 'SENGGOL! 💥');
        setMood(rival, 'panic', 1.2, 'WEH CURANG! 😱');
        setAnnouncement(state, `💥 ${p.name} SENGGOL ${rival.name}! +75`, '#FF6B4A', 1.35);
        events.push({
          type: 'whack',
          playerId: p.id,
          target: 'rival',
          x: rivalRaft.x,
          s: rivalRaft.s,
        });
        return events;
      }
    }

    // Priority 3: 3D Personal Kayak Hop!
    if (myRaft.y <= 0.18 && myRaft.hopCooldown <= 0) {
      myRaft.vy = state.config.raftHopVelocityY * 1.08;
      myRaft.hopCooldown = state.config.hopCooldownSec * 0.85;
      myRaft.lastHopAt = state.elapsedSec;
      myRaft.lastHopPlayerId = p.id;
      setMood(p, 'hyped', 0.9, 'LOMPAT! 🌊');
      events.push({ type: 'hop', superHop: false, x: myRaft.x, s: myRaft.s });
    }
    return events;
  }

  if (state.raft.capsizeTimer > 0) return events;

  // Release: if aiming 3D Life-Ring, launch it!
  if (!pressed) {
    if (p.aimingRing && !p.overboard) {
      p.aimingRing = false;
      const origin = getPlayerWorldSeatPos(state.raft, p);
      const land = computeRingLandingPoint(state, p);
      p.ringCharge = 0;
      p.ringCooldown = state.config.ringCooldownSec;
      state.rings.push({
        id: state.nextRingId++,
        throwerId: p.id,
        startX: origin.x,
        startS: origin.s,
        targetX: land.x,
        targetS: land.s,
        elapsed: 0,
        duration: state.config.ringFlightSec,
        x: origin.x,
        s: origin.s,
        y: 1.0,
      });
      setMood(p, 'hero', 1.0, 'TANGKAP PELAMPUNG! 🛟');
      events.push({ type: 'ring_throw', throwerId: p.id, x: origin.x, s: origin.s });
    } else {
      p.aimingRing = false;
      p.ringCharge = 0;
    }
    return events;
  }

  // Pressed = true
  if (p.overboard) {
    return triggerArungPrimaryA(state, playerId);
  }

  const pos = getPlayerWorldSeatPos(state.raft, p);
  const anyOverboard = state.players.some((pl) => pl.overboard && pl.id !== p.id);

  // Priority 1: Throw 3D Life-Ring if a teammate is overboard!
  if (anyOverboard && p.ringCooldown <= 0) {
    p.aimingRing = true;
    p.ringCharge = 0.25;
    setMood(p, 'paddle', 0.8, 'BIDIK PELAMPUNG! 🎯');
    return events;
  }

  // Priority 2: Bail water if waterLevel >= 25%
  if (state.raft.waterLevel >= 25 && p.bailCooldown <= 0) {
    p.bailCooldown = state.config.bailCooldownSec;
    p.bailAnim = 1;
    p.bails += 1;
    state.raft.waterLevel = Math.max(0, state.raft.waterLevel - state.config.bailAmount);
    awardPoints(state, p, 35, true);
    setMood(p, 'paddle', 0.75, 'TIMBA AIR! 🪣');
    events.push({ type: 'bail', playerId: p.id, x: pos.x, s: pos.s });
    return events;
  }

  // Priority 3: Whack nearby crocodile or breakable log!
  const whackTarget = findWhackTarget(state, pos.x, pos.s);
  if (whackTarget && p.whackCooldown <= 0) {
    p.whackCooldown = state.config.whackCooldownSec;
    p.whackAnim = 1;
    if (whackTarget.kind === 'croc') {
      const croc = whackTarget.croc;
      croc.knockedTimer = 6.0;
      croc.knockVx = (croc.x >= state.raft.x ? 1 : -1) * 14;
      croc.knockVy = 9.5;
      croc.knockY = 0.2;
      p.crocsWhacked += 1;
      awardPoints(state, p, 140, true);
      setMood(p, 'hero', 1.4, 'HUS BUAYA! 💥');
      setAnnouncement(state, `💥 ${p.name} USIR BUAYA! +140`, '#FF9F1C', 1.5);
      events.push({ type: 'whack', playerId: p.id, target: 'croc', x: croc.x, s: croc.s });
    } else {
      whackTarget.log.broken = true;
      p.crocsWhacked += 1;
      awardPoints(state, p, 120, true);
      setMood(p, 'hero', 1.3, 'DOBRAK KAYU! 🪵');
      setAnnouncement(state, `🪵 ${p.name} DOBRAK KAYU! +120`, '#06D6A0', 1.4);
      events.push({
        type: 'whack',
        playerId: p.id,
        target: 'log',
        x: sampleRiverCenterX(state.river, whackTarget.log.s) + whackTarget.log.offsetX,
        s: whackTarget.log.s,
      });
    }
    return events;
  }

  // Priority 4: 3D Raft Hop (and Co-op Super Hop!)
  const withinSuperWindow =
    state.raft.lastHopPlayerId !== null &&
    state.raft.lastHopPlayerId !== p.id &&
    state.elapsedSec - state.raft.lastHopAt <= state.config.hopSyncWindowSec &&
    state.raft.y < 2.2;

  if (withinSuperWindow) {
    state.raft.vy = Math.max(state.raft.vy, state.config.superHopVelocityY);
    state.raft.vs += 2.6;
    state.raft.lastHopPlayerId = null;
    state.raft.lastHopAt = -10;
    awardPoints(state, p, 60, true);
    for (const pl of state.players) {
      if (!pl.overboard) setMood(pl, 'hyped', 1.1, 'SUPER LOMPAT! 🚀');
    }
    setAnnouncement(state, '🚀 SUPER LOMPAT 3D!', '#4CC9F0', 1.3);
    events.push({ type: 'hop', superHop: true, x: state.raft.x, s: state.raft.s });
    return events;
  }

  if (state.raft.y <= 0.18 && state.raft.hopCooldown <= 0) {
    state.raft.vy = state.config.raftHopVelocityY;
    state.raft.hopCooldown = state.config.hopCooldownSec;
    state.raft.lastHopAt = state.elapsedSec;
    state.raft.lastHopPlayerId = p.id;
    setMood(p, 'hyped', 0.9, 'LOMPAT! 🌊');
    events.push({ type: 'hop', superHop: false, x: state.raft.x, s: state.raft.s });
  }
  return events;
}

function knockPlayerOverboard(
  state: ArungState,
  preferSide: ArungSeatSide | null,
  events: ArungSimEvent[],
): void {
  const aboard = state.players.filter((pl) => !pl.overboard);
  // Keep at least 1 player aboard if possible so someone can rescue!
  if (aboard.length <= 1) return;

  const sideMatches = preferSide ? aboard.filter((pl) => pl.side === preferSide) : aboard;
  const pool = sideMatches.length > 0 ? sideMatches : aboard;
  const chosen = pool[Math.floor(state.rngState() * pool.length)]!;
  const pos = getPlayerWorldSeatPos(state.raft, chosen);

  chosen.overboard = true;
  chosen.aimingRing = false;
  chosen.ringCharge = 0;
  chosen.overboardTimer = 0;
  chosen.fallsOverboard += 1;
  const ejectSign = chosen.side === 'left' ? -1 : 1;
  chosen.worldX = pos.x + ejectSign * 2.4;
  chosen.worldS = pos.s - 2.2;
  setMood(chosen, 'panic', 2.4, 'NYEBUR!! 😱');
  setAnnouncement(state, `🌊 ${chosen.name} NYEBUR! LEMPAR 🛟 PELAMPUNG!`, '#FF3B30', 2.2);
  events.push({
    type: 'overboard',
    playerId: chosen.id,
    x: chosen.worldX,
    s: chosen.worldS,
  });
}

function addWaterAndCheckCapsize(
  state: ArungState,
  amount: number,
  events: ArungSimEvent[],
): void {
  state.raft.waterLevel = Math.min(state.config.maxWaterLevel, state.raft.waterLevel + amount);
  state.raft.hitFlashTimer = 0.45;
  if (state.raft.waterLevel >= state.config.maxWaterLevel) {
    state.raft.capsizeTimer = state.config.capsizeRespawnSec;
    state.raft.vs = 0;
    state.raft.vx = 0;
    state.raft.vy = 0;
    state.raft.yawRate = 4.2;
    state.totalCapsizes += 1;
    for (const pl of state.players) {
      pl.overboard = false;
      pl.aimingRing = false;
      pl.ringCharge = 0;
      setMood(pl, 'dizzy', 2.1, 'PERAHU TERBALIK! 💦');
    }
    setAnnouncement(state, '💦 PERAHU TERBALIK! Kembali ke Checkpoint...', '#FF3B30', 2.2);
    events.push({ type: 'capsize', x: state.raft.x, s: state.raft.s });
  }
}

export function stepArungSimulation(state: ArungState, dt: number): ArungSimEvent[] {
  const events: ArungSimEvent[] = [];
  if (state.phase === 'finished') return events;

  if (state.phase === 'countdown') {
    state.countdownLeft = Math.max(0, state.countdownLeft - dt);
    const whole = Math.ceil(state.countdownLeft);
    if (whole > 0 && whole < state.lastCountdownWhole) {
      state.lastCountdownWhole = whole;
      events.push({ type: 'countdown_tick', secondsLeft: whole });
    }
    if (state.countdownLeft <= 0) {
      state.phase = 'playing';
      const initVs = state.config.baseCurrentSpeed * state.river.currentMultiplier * 0.7;
      state.raft.vs = initVs;
      if (state.mode === 'solo') {
        for (const r of Object.values(state.soloRafts)) {
          r.vs = initVs;
        }
        setAnnouncement(state, `🏎️ BALAP 1 PERAHU! ${state.river.name.toUpperCase()}!`, '#06D6A0', 2.0);
      } else {
        setAnnouncement(state, `🚣 MULAI! ${state.river.name.toUpperCase()}!`, '#06D6A0', 2.0);
      }
      events.push({ type: 'match_start' });
    }
    return events;
  }

  if (state.mode === 'solo') {
    return stepSoloArungSimulation(state, dt, events);
  }

  state.elapsedSec += dt;
  state.timeLeftSec = Math.max(0, state.timeLeftSec - dt);

  if (state.announcement) {
    state.announcement.timer -= dt;
    if (state.announcement.timer <= 0) {
      state.announcement = null;
    }
  }

  const raft = state.raft;

  // Handle capsize respawn countdown
  if (raft.capsizeTimer > 0) {
    raft.capsizeTimer = Math.max(0, raft.capsizeTimer - dt);
    raft.roll += dt * 5.2;
    if (raft.capsizeTimer <= 0) {
      raft.s = raft.checkpointS;
      raft.x = sampleRiverCenterX(state.river, raft.s);
      raft.y = 0.6;
      raft.vs = state.config.baseCurrentSpeed * state.river.currentMultiplier * 0.65;
      raft.vx = 0;
      raft.vy = 0;
      raft.yaw = 0;
      raft.yawRate = 0;
      raft.roll = 0;
      raft.waterLevel = 20;
      raft.invulnTimer = 2.4;
      for (const pl of state.players) {
        pl.overboard = false;
        pl.overboardTimer = 0;
        setMood(pl, 'chill', 1.2, 'LANJUT GAS! 🚣');
      }
      setAnnouncement(state, '🚣 BANGKIT LAGI! JAGA AIR PERAHU!', '#4CC9F0', 1.6);
    }
    return events;
  }

  // Cooldowns & player animations
  raft.invulnTimer = Math.max(0, raft.invulnTimer - dt);
  raft.syncBoostTimer = Math.max(0, raft.syncBoostTimer - dt);
  raft.hopCooldown = Math.max(0, raft.hopCooldown - dt);
  raft.hitFlashTimer = Math.max(0, raft.hitFlashTimer - dt);

  let leanSumX = 0;
  let aboardCount = 0;

  for (const p of state.players) {
    p.paddleCooldown = Math.max(0, p.paddleCooldown - dt);
    p.bailCooldown = Math.max(0, p.bailCooldown - dt);
    p.whackCooldown = Math.max(0, p.whackCooldown - dt);
    p.ringCooldown = Math.max(0, p.ringCooldown - dt);
    p.paddleAnim = Math.max(0, p.paddleAnim - dt * 3.6);
    p.whackAnim = Math.max(0, p.whackAnim - dt * 3.2);
    p.bailAnim = Math.max(0, p.bailAnim - dt * 3.0);

    if (p.moodTimer > 0) {
      p.moodTimer = Math.max(0, p.moodTimer - dt);
      if (p.moodTimer <= 0) {
        p.mood = p.overboard ? 'panic' : raft.waterLevel >= 60 ? 'panic' : 'chill';
      }
    }
    if (p.bubbleTimer > 0) {
      p.bubbleTimer = Math.max(0, p.bubbleTimer - dt);
      if (p.bubbleTimer <= 0) p.bubbleText = null;
    }

    if (p.aimingRing && !p.overboard) {
      p.ringCharge = Math.min(state.config.ringChargeSec, p.ringCharge + dt);
    }

    if (!p.overboard) {
      leanSumX += p.stickX;
      aboardCount += 1;
    }
  }

  // 1. River current + team body lean + yaw steering
  const avgLeanX = aboardCount > 0 ? leanSumX / aboardCount : 0;
  const riverSlope = sampleRiverSlope(state.river, raft.s);
  const downhillBonus = Math.max(0, -riverSlope * 8.0);
  const targetCurrent =
    state.config.baseCurrentSpeed * state.river.currentMultiplier +
    downhillBonus +
    (raft.syncBoostTimer > 0 ? state.config.syncBoostSpeed : 0);

  // Smooth pull toward river current forward speed
  raft.vs += (targetCurrent - raft.vs) * Math.min(1, state.config.forwardDrag * dt);
  raft.vs = clamp(raft.vs, 2.2, 24.0);

  // Cross-current (river bends & lateral waves)
  const crossCurrent =
    state.river.crossCurrentAmp * Math.sin(raft.s * 0.09 + state.elapsedSec * 1.4);

  // Yaw converts part of forward speed into lateral motion + team lean shifts raft laterally
  const yawLateralAccel = Math.sin(raft.yaw) * raft.vs * 2.1;
  raft.vx += (avgLeanX * state.config.leanAccelX + yawLateralAccel + crossCurrent) * dt;
  raft.vx *= Math.exp(-state.config.lateralDrag * dt);

  // Yaw gently self-aligns slightly downstream so raft remains controllable
  raft.yawRate += (-raft.yaw * 1.55 + avgLeanX * 0.65) * dt;
  raft.yawRate *= Math.exp(-state.config.yawDrag * dt);
  raft.yaw = clamp(raft.yaw + raft.yawRate * dt, -1.15, 1.15);

  // Vertical 3D jump & waterfall airtime
  if (raft.y > 0 || raft.vy !== 0) {
    raft.vy -= state.config.gravityY * dt;
    raft.y += raft.vy * dt;
    if (raft.y <= 0) {
      raft.y = 0;
      raft.vy = 0;
    }
  }

  // Advance raft position
  raft.s += raft.vs * dt;
  raft.x += raft.vx * dt;

  // Riverbank collision & gentle bounce
  const centerX = sampleRiverCenterX(state.river, raft.s);
  const halfW = sampleRiverHalfWidth(state.river, raft.s);
  const minX = centerX - (halfW - state.config.raftRadius);
  const maxX = centerX + (halfW - state.config.raftRadius);
  if (raft.x < minX) {
    raft.x = minX;
    if (raft.vx < -2.5 && raft.invulnTimer <= 0) {
      raft.waterLevel = Math.min(state.config.maxWaterLevel - 5, raft.waterLevel + 6);
    }
    raft.vx = Math.abs(raft.vx) * 0.45 + 1.4;
    raft.yawRate += 0.4;
  } else if (raft.x > maxX) {
    raft.x = maxX;
    if (raft.vx > 2.5 && raft.invulnTimer <= 0) {
      raft.waterLevel = Math.min(state.config.maxWaterLevel - 5, raft.waterLevel + 6);
    }
    raft.vx = -Math.abs(raft.vx) * 0.45 - 1.4;
    raft.yawRate -= 0.4;
  }

  // Smooth pitch & roll for 3D feel
  const targetPitch = clamp(riverSlope * 1.25 + raft.vy * 0.045, -0.52, 0.48);
  const targetRoll = clamp(
    avgLeanX * 0.28 + raft.vx * 0.025 + Math.sin(state.elapsedSec * 5.2) * 0.045,
    -0.45,
    0.45,
  );
  raft.pitch += (targetPitch - raft.pitch) * Math.min(1, dt * 8);
  raft.roll += (targetRoll - raft.roll) * Math.min(1, dt * 8);

  // 2. Update Overboard swimmers
  for (const p of state.players) {
    if (!p.overboard) continue;
    p.overboardTimer += dt;
    // River current drags swimmer downstream slightly slower than raft, plus joystick steering!
    const swimCurrent = state.config.baseCurrentSpeed * state.river.currentMultiplier * 0.72;
    p.worldX += p.stickX * state.config.overboardSwimSpeed * dt;
    p.worldS += (swimCurrent - p.stickY * state.config.overboardSwimSpeed) * dt;

    // Keep within banks and never drift too far behind screen
    const pcx = sampleRiverCenterX(state.river, p.worldS);
    const phw = sampleRiverHalfWidth(state.river, p.worldS) - 0.8;
    p.worldX = clamp(p.worldX, pcx - phw, pcx + phw);
    if (p.worldS < raft.s - 10.5) {
      p.worldS = raft.s - 10.5;
    } else if (p.worldS > raft.s + 6.5) {
      p.worldS = raft.s + 6.5;
    }

    const distToRaft = Math.hypot(raft.x - p.worldX, raft.s - p.worldS);
    if (distToRaft <= state.config.overboardAutoRescueDist && p.overboardTimer > 0.65) {
      p.overboard = false;
      p.overboardTimer = 0;
      setMood(p, 'chill', 1.2, 'SELAMAT! 😅');
    } else if (p.overboardTimer >= state.config.overboardTimeoutSec) {
      // Safety rope auto-pull after timeout (no softlock!)
      p.overboard = false;
      p.overboardTimer = 0;
      setMood(p, 'dizzy', 1.4, 'KETARIK ARUS! 💦');
    }
  }

  // 3. Update 3D Life-Ring Projectiles
  for (let i = state.rings.length - 1; i >= 0; i -= 1) {
    const ring = state.rings[i]!;
    ring.elapsed += dt;
    const t = clamp(ring.elapsed / ring.duration, 0, 1);
    ring.x = ring.startX + (ring.targetX - ring.startX) * t;
    ring.s = ring.startS + (ring.targetS - ring.startS) * t;
    ring.y = 1.0 * (1 - t) + Math.sin(t * Math.PI) * 3.8;

    // Check catch on flight end (or near landing)
    if (t >= 0.82) {
      const caught = findNearestOverboard(
        state,
        ring.x,
        ring.s,
        state.config.ringCatchRadius,
      );
      if (caught) {
        caught.overboard = false;
        caught.overboardTimer = 0;
        const thrower = state.players.find((pl) => pl.id === ring.throwerId) ?? null;
        if (thrower) {
          thrower.rescues += 1;
          setMood(thrower, 'hero', 2.0, 'LEMPARAN JITU! 🛟');
        }
        state.totalRescues += 1;
        awardPoints(state, thrower, 200, true);
        setMood(caught, 'hyped', 1.8, 'TERTOLONG! 🙌');
        setAnnouncement(
          state,
          `🛟 LEMPARAN JITU ${thrower?.name ?? ''}! ${caught.name} SELAMAT! +200`,
          '#06D6A0',
          2.1,
        );
        events.push({
          type: 'rescue',
          rescuerId: ring.throwerId,
          victimId: caught.id,
          viaRing: true,
          x: caught.worldX,
          s: caught.worldS,
        });
        state.rings.splice(i, 1);
        continue;
      }
    }

    if (t >= 1) {
      state.rings.splice(i, 1);
    }
  }

  // 4. Waterfalls (Airtime drop & Stylish Jump bonus!)
  for (const wf of state.river.waterfalls) {
    if (!state.triggeredWaterfalls.has(wf.id) && raft.s >= wf.s) {
      state.triggeredWaterfalls.add(wf.id);
      state.totalWaterfallsCleared += 1;
      const stylish = raft.y > 0.35;
      raft.vy = Math.max(raft.vy, stylish ? 6.2 : 3.2);
      raft.vs += 3.5;
      if (stylish) {
        awardPoints(state, null, 180, true);
        for (const pl of state.players) {
          if (!pl.overboard) {
            pl.score += Math.round(180 / Math.max(1, state.players.length));
            setMood(pl, 'hyped', 1.6, 'TERJUN BERGAYA! 🌊');
          }
        }
        setAnnouncement(state, `🌊 ${wf.label.toUpperCase()} · TERJUN BERGAYA! +180`, '#4CC9F0', 2.1);
      } else {
        for (const pl of state.players) {
          if (!pl.overboard) setMood(pl, 'panic', 1.2, 'AIR TERJUN!! 😱');
        }
        setAnnouncement(state, `🌊 TURUN ${wf.label.toUpperCase()}!`, '#FFD23F', 1.6);
      }
      events.push({
        type: 'waterfall_drop',
        label: wf.label,
        stylish,
        x: raft.x,
        s: raft.s,
      });
    }
  }

  // 5. Wave Ramps (3D Launch!)
  for (const rm of state.river.ramps) {
    const lastHit = state.triggeredRamps.get(rm.id) ?? -10;
    if (state.elapsedSec - lastHit < 1.5) continue;
    const rx = sampleRiverCenterX(state.river, rm.s) + rm.offsetX;
    if (Math.abs(raft.s - rm.s) <= 2.1 && Math.abs(raft.x - rx) <= rm.width * 0.5 + 1.0 && raft.y <= 0.6) {
      state.triggeredRamps.set(rm.id, state.elapsedSec);
      raft.vy = Math.max(raft.vy, rm.boostY);
      raft.vs += rm.boostFwd;
      for (const pl of state.players) {
        if (!pl.overboard) setMood(pl, 'hyped', 1.3, 'TERBANG!! 🚀');
      }
      setAnnouncement(state, '🌊 LONCAT OMBAK 3D!', '#4CC9F0', 1.3);
      events.push({ type: 'ramp_launch', x: raft.x, s: raft.s });
    }
  }

  // 6. Whirlpools (Spin & Pull unless airborne!)
  if (raft.y < 0.45) {
    for (const wp of state.river.whirlpools) {
      const wx = sampleRiverCenterX(state.river, wp.s) + wp.offsetX;
      const dx = wx - raft.x;
      const ds = wp.s - raft.s;
      const dist = Math.hypot(dx, ds);
      if (dist < wp.radius + state.config.raftRadius * 0.7) {
        const factor = 1 - dist / (wp.radius + state.config.raftRadius * 0.7);
        raft.vx += (dx / Math.max(0.4, dist)) * wp.pullStrength * factor * dt;
        raft.vs -= wp.pullStrength * 0.35 * factor * dt;
        raft.yawRate += wp.spinDir * 5.2 * factor * dt;
        if (factor > 0.45 && raft.invulnTimer <= 0) {
          raft.waterLevel = Math.min(state.config.maxWaterLevel - 2, raft.waterLevel + 8 * dt);
        }
      }
    }
  }

  // 7. Rocks Collision (low rocks can be jumped over!)
  for (const rock of state.river.rocks) {
    const rx = sampleRiverCenterX(state.river, rock.s) + rock.offsetX;
    const dx = raft.x - rx;
    const ds = raft.s - rock.s;
    const minDist = rock.radius + state.config.raftRadius;
    const dist = Math.hypot(dx, ds);
    if (dist < minDist) {
      // Check if jumping cleanly over a low rock!
      if (rock.height <= 1.15 && raft.y >= rock.height - 0.12) {
        continue;
      }
      const nx = dist > 0.01 ? dx / dist : 1;
      const ns = dist > 0.01 ? ds / dist : -1;
      const overlap = minDist - dist;
      raft.x += nx * (overlap + 0.12);
      raft.s += ns * (overlap * 0.55);
      raft.vx = nx * Math.max(4.5, Math.abs(raft.vx) + 3.2);
      raft.vs = Math.max(2.0, raft.vs * 0.52);
      raft.yawRate += (nx >= 0 ? 1 : -1) * 2.2;

      if (raft.invulnTimer <= 0) {
        raft.invulnTimer = 0.95;
        const waterAdded = rock.kind === 'island' ? 16 : 22;
        events.push({ type: 'rock_hit', x: raft.x, s: raft.s, waterAdded });
        addWaterAndCheckCapsize(state, waterAdded, events);
        if (raft.capsizeTimer <= 0 && raft.waterLevel >= 40) {
          knockPlayerOverboard(state, nx >= 0 ? 'left' : 'right', events);
        }
      }
    }
  }

  // 8. Breakable Floating Logs
  for (const log of state.logs) {
    if (log.broken) continue;
    const lx = sampleRiverCenterX(state.river, log.s) + log.offsetX;
    if (Math.abs(raft.s - log.s) <= 1.55 && Math.abs(raft.x - lx) <= log.width * 0.5 + 1.0) {
      // Jump over cleanly
      if (raft.y > 0.85) continue;

      if (log.breakable && raft.syncBoostTimer > 0) {
        log.broken = true;
        awardPoints(state, null, 120, true);
        for (const pl of state.players) {
          if (!pl.overboard) {
            pl.score += Math.round(120 / Math.max(1, state.players.length));
            setMood(pl, 'hero', 1.2, 'DOBRAK! 🪵');
          }
        }
        setAnnouncement(state, '🪵 DOBRAK KAYU! +120', '#FFD23F', 1.4);
        events.push({ type: 'log_break', x: lx, s: log.s });
      } else {
        raft.s = Math.min(raft.s, log.s - 1.6);
        raft.vs = Math.max(1.8, raft.vs * 0.35);
        if (raft.invulnTimer <= 0) {
          raft.invulnTimer = 0.85;
          events.push({ type: 'rock_hit', x: raft.x, s: raft.s, waterAdded: 16 });
          addWaterAndCheckCapsize(state, 16, events);
        }
      }
    }
  }

  // 9. Patrolling Crocodiles
  for (const croc of state.crocs) {
    if (croc.knockedTimer > 0) {
      croc.knockedTimer = Math.max(0, croc.knockedTimer - dt);
      croc.x += croc.knockVx * dt;
      croc.knockVy -= 22 * dt;
      croc.knockY = Math.max(0, croc.knockY + croc.knockVy * dt);
      continue;
    }
    const prevX = croc.x;
    const cx = sampleRiverCenterX(state.river, croc.s) + croc.baseOffsetX;
    croc.x = cx + Math.sin(state.elapsedSec * croc.speed * 0.65 + croc.phase) * croc.patrolSpan;
    croc.facing = croc.x >= prevX ? 1 : -1;

    if (raft.y < 0.85 && raft.invulnTimer <= 0) {
      const dist = Math.hypot(raft.x - croc.x, raft.s - croc.s);
      if (dist <= 2.35) {
        raft.invulnTimer = 1.25;
        raft.vs = Math.max(2.2, raft.vs * 0.55);
        raft.vx += (raft.x >= croc.x ? 1 : -1) * 5.2;
        events.push({ type: 'croc_bite', x: croc.x, s: croc.s });
        addWaterAndCheckCapsize(state, 24, events);
        if (raft.capsizeTimer <= 0) {
          knockPlayerOverboard(state, raft.x >= croc.x ? 'left' : 'right', events);
        }
      }
    }
  }

  // 10. Periodic Volcanic Geysers
  for (const g of state.geysers) {
    const cycleT = (state.elapsedSec + g.phaseSec) % g.periodSec;
    const warnStart = Math.max(0, g.periodSec - 0.85);
    if (cycleT < g.activeSec) {
      g.state = 'erupting';
      g.intensity = Math.sin((cycleT / g.activeSec) * Math.PI);
    } else if (cycleT >= warnStart) {
      g.state = 'warning';
      g.intensity = (cycleT - warnStart) / Math.max(0.1, g.periodSec - warnStart);
    } else {
      g.state = 'calm';
      g.intensity = 0;
    }

    if (g.state === 'erupting' && raft.invulnTimer <= 0) {
      const gx = sampleRiverCenterX(state.river, g.s) + g.offsetX;
      const dist = Math.hypot(raft.x - gx, raft.s - g.s);
      if (dist <= g.radius + state.config.raftRadius * 0.65) {
        raft.invulnTimer = 1.15;
        raft.vy = Math.max(raft.vy, 9.2);
        raft.vx += (raft.x >= gx ? 1 : -1) * 6.5;
        raft.yawRate += (raft.x >= gx ? -1 : 1) * 3.8;
        events.push({ type: 'geyser_blast', x: gx, s: g.s });
        addWaterAndCheckCapsize(state, 18, events);
        if (raft.capsizeTimer <= 0) {
          knockPlayerOverboard(state, null, events);
        }
      }
    }
  }

  // 11. Oscillating Bamboo / Sluice Gates
  for (const gate of state.gates) {
    const cx = sampleRiverCenterX(state.river, gate.s);
    const hw = sampleRiverHalfWidth(state.river, gate.s);
    const maxShift = Math.max(1.2, hw - gate.gapHalfWidth - 1.2);
    gate.currentGapX =
      cx +
      Math.sin((state.elapsedSec / gate.periodSec) * Math.PI * 2 + gate.phaseSec) * maxShift;

    if (Math.abs(raft.s - gate.s) <= 1.35 && raft.y < 1.8) {
      const inGap = Math.abs(raft.x - gate.currentGapX) <= gate.gapHalfWidth;
      if (inGap) {
        if (!gate.passed) {
          gate.passed = true;
          awardPoints(state, null, 80, true);
          for (const pl of state.players) {
            if (!pl.overboard) pl.score += Math.round(80 / Math.max(1, state.players.length));
          }
          setAnnouncement(state, '🎯 LOLOS PINTU AIR! +80', '#06D6A0', 1.2);
          events.push({ type: 'gate_pass', x: raft.x, s: gate.s });
        }
      } else {
        raft.s = Math.min(raft.s, gate.s - 1.45);
        raft.vs = Math.max(2.0, raft.vs * 0.4);
        if (raft.invulnTimer <= 0) {
          raft.invulnTimer = 0.9;
          events.push({ type: 'rock_hit', x: raft.x, s: raft.s, waterAdded: 18 });
          addWaterAndCheckCapsize(state, 18, events);
        }
      }
    }
  }

  // 12. Treasures (Coins, Chests, Floating Airborne Crowns!)
  for (const tr of state.treasures) {
    if (tr.collected) continue;
    const tx = sampleRiverCenterX(state.river, tr.s) + tr.offsetX;
    const distHoriz = Math.hypot(raft.x - tx, raft.s - tr.s);
    const altDiff = Math.abs(raft.y - tr.altitude);
    if (distHoriz <= 2.75 && altDiff <= 1.95) {
      tr.collected = true;
      state.totalTreasures += 1;
      // Pick closest aboard player (matters most in Rebutan Harta!)
      let collector: ArungPlayerState | null = null;
      let bestD = Infinity;
      for (const pl of state.players) {
        if (pl.overboard) continue;
        const pos = getPlayerWorldSeatPos(raft, pl);
        const d = Math.hypot(pos.x - tx, pos.s - tr.s);
        if (d < bestD) {
          bestD = d;
          collector = pl;
        }
      }
      if (collector) {
        collector.treasuresCollected += 1;
        setMood(collector, 'hyped', 1.2, `+${tr.points}! 💰`);
      }
      if (state.mode === 'kompak') {
        awardPoints(state, collector, tr.points, true);
      } else {
        // Rebutan Harta: collector gets full points, team still gets 60% toward river star tally
        state.teamScore += Math.round(tr.points * 0.6);
        if (collector) collector.score += tr.points;
      }
      const icon = tr.kind === 'crown' ? '👑' : tr.kind === 'chest' ? '🧰' : '🪙';
      setAnnouncement(
        state,
        `${icon} ${collector ? collector.name : 'TIM'} DAPAT +${tr.points}!`,
        '#FFD23F',
        1.35,
      );
      events.push({
        type: 'treasure',
        playerId: collector?.id ?? '',
        kind: tr.kind,
        points: tr.points,
        x: tx,
        s: tr.s,
        y: tr.altitude,
      });
    }
  }

  // 13. Checkpoints
  for (let i = 0; i < state.river.checkpoints.length; i += 1) {
    const cp = state.river.checkpoints[i]!;
    if (i >= raft.checkpointIndex && raft.s >= cp.s) {
      raft.checkpointIndex = i + 1;
      raft.checkpointS = cp.s;
      raft.waterLevel = Math.max(0, raft.waterLevel - 28);
      awardPoints(state, null, 150, true);
      for (const pl of state.players) {
        pl.score += Math.round(150 / Math.max(1, state.players.length));
        if (!pl.overboard) setMood(pl, 'hyped', 1.4, 'CHECKPOINT! 🚩');
      }
      setAnnouncement(state, `🚩 ${cp.label.toUpperCase()}! +150`, '#06D6A0', 2.0);
      events.push({ type: 'checkpoint', label: cp.label, x: raft.x, s: cp.s });
    }
  }

  // 14. Finish Line or Time Up
  if (raft.s >= state.river.length) {
    state.finishedRiver = true;
    state.finishTimeMs = Math.round(state.elapsedSec * 1000);
    // Speed + dry raft finish bonus!
    const timeBonus = Math.round(state.timeLeftSec * 12);
    const dryBonus = Math.round((100 - raft.waterLevel) * 4);
    const totalFinishBonus = 300 + timeBonus + dryBonus;
    state.teamScore += totalFinishBonus;
    for (const pl of state.players) {
      pl.score += Math.round(totalFinishBonus / Math.max(1, state.players.length));
    }
    state.phase = 'finished';
    events.push({ type: 'finish', finishedRiver: true, elapsedSec: state.elapsedSec });
    return events;
  }

  if (state.timeLeftSec <= 0) {
    // Award distance progress points
    const progPts = Math.round((raft.s / state.river.length) * 400);
    state.teamScore += progPts;
    state.phase = 'finished';
    events.push({ type: 'finish', finishedRiver: false, elapsedSec: state.elapsedSec });
  }

  return events;
}

function addSoloWaterAndCheckCapsize(
  state: ArungState,
  p: ArungPlayerState,
  myRaft: RaftState,
  amount: number,
  events: ArungSimEvent[],
): void {
  myRaft.waterLevel = Math.min(state.config.maxWaterLevel, myRaft.waterLevel + amount);
  myRaft.hitFlashTimer = 0.45;
  if (myRaft.waterLevel >= state.config.maxWaterLevel) {
    myRaft.capsizeTimer = state.config.capsizeRespawnSec * 0.85;
    myRaft.vs = 0;
    myRaft.vx = 0;
    myRaft.vy = 0;
    myRaft.yawRate = 4.6;
    p.fallsOverboard += 1;
    state.totalCapsizes += 1;
    setMood(p, 'dizzy', 1.9, 'PERAHU TERBALIK! 💦');
    setAnnouncement(state, `💦 ${p.name} TERBALIK!`, '#FF3B30', 1.4);
    events.push({ type: 'capsize', x: myRaft.x, s: myRaft.s });
  }
}

function stepSoloArungSimulation(
  state: ArungState,
  dt: number,
  events: ArungSimEvent[],
): ArungSimEvent[] {
  state.elapsedSec += dt;
  state.timeLeftSec = Math.max(0, state.timeLeftSec - dt);

  if (state.announcement) {
    state.announcement.timer -= dt;
    if (state.announcement.timer <= 0) {
      state.announcement = null;
    }
  }

  const soloRadius = 1.08;

  // Update moving world hazards once per tick (Crocs, Geysers, Gates)
  for (const croc of state.crocs) {
    if (croc.knockedTimer > 0) {
      croc.knockedTimer = Math.max(0, croc.knockedTimer - dt);
      croc.x += croc.knockVx * dt;
      croc.knockVy -= 22 * dt;
      croc.knockY = Math.max(0, croc.knockY + croc.knockVy * dt);
      continue;
    }
    const prevX = croc.x;
    const cx = sampleRiverCenterX(state.river, croc.s) + croc.baseOffsetX;
    croc.x = cx + Math.sin(state.elapsedSec * croc.speed * 0.65 + croc.phase) * croc.patrolSpan;
    croc.facing = croc.x >= prevX ? 1 : -1;
  }

  for (const g of state.geysers) {
    const cycleT = (state.elapsedSec + g.phaseSec) % g.periodSec;
    const warnStart = Math.max(0, g.periodSec - 0.85);
    if (cycleT < g.activeSec) {
      g.state = 'erupting';
      g.intensity = Math.sin((cycleT / g.activeSec) * Math.PI);
    } else if (cycleT >= warnStart) {
      g.state = 'warning';
      g.intensity = (cycleT - warnStart) / Math.max(0.1, g.periodSec - warnStart);
    } else {
      g.state = 'calm';
      g.intensity = 0;
    }
  }

  for (const gate of state.gates) {
    const cx = sampleRiverCenterX(state.river, gate.s);
    const hw = sampleRiverHalfWidth(state.river, gate.s);
    const maxShift = Math.max(1.2, hw - gate.gapHalfWidth - 1.2);
    gate.currentGapX =
      cx +
      Math.sin((state.elapsedSec / gate.periodSec) * Math.PI * 2 + gate.phaseSec) * maxShift;
  }

  // Find current leader downstream distance for slipstream/camera-bounds assistance
  let leadS = 8;
  for (const pl of state.players) {
    const r = state.soloRafts[pl.id];
    if (r && r.s > leadS) leadS = r.s;
  }

  // Step each player's personal kayak!
  for (const p of state.players) {
    const myRaft = state.soloRafts[p.id];
    if (!myRaft) continue;

    p.paddleCooldown = Math.max(0, p.paddleCooldown - dt);
    p.bailCooldown = Math.max(0, p.bailCooldown - dt);
    p.whackCooldown = Math.max(0, p.whackCooldown - dt);
    p.paddleAnim = Math.max(0, p.paddleAnim - dt * 3.6);
    p.whackAnim = Math.max(0, p.whackAnim - dt * 3.2);
    p.bailAnim = Math.max(0, p.bailAnim - dt * 3.0);

    if (p.moodTimer > 0) {
      p.moodTimer = Math.max(0, p.moodTimer - dt);
      if (p.moodTimer <= 0) {
        p.mood = myRaft.waterLevel >= 60 ? 'panic' : 'chill';
      }
    }
    if (p.bubbleTimer > 0) {
      p.bubbleTimer = Math.max(0, p.bubbleTimer - dt);
      if (p.bubbleTimer <= 0) p.bubbleText = null;
    }

    // Already finished: cruise calmly past finish arch
    if (p.finishRank !== null) {
      myRaft.vs *= Math.exp(-2.0 * dt);
      myRaft.vx *= Math.exp(-3.0 * dt);
      myRaft.s = Math.min(state.river.length + 14, myRaft.s + myRaft.vs * dt);
      myRaft.x += myRaft.vx * dt;
      if (myRaft.y > 0 || myRaft.vy !== 0) {
        myRaft.vy -= state.config.gravityY * dt;
        myRaft.y = Math.max(0, myRaft.y + myRaft.vy * dt);
        if (myRaft.y === 0) myRaft.vy = 0;
      }
      p.worldX = myRaft.x;
      p.worldS = myRaft.s;
      continue;
    }

    // Capsize respawn countdown for this player's kayak
    if (myRaft.capsizeTimer > 0) {
      myRaft.capsizeTimer = Math.max(0, myRaft.capsizeTimer - dt);
      myRaft.roll += dt * 5.6;
      if (myRaft.capsizeTimer <= 0) {
        const respawnS = Math.max(myRaft.checkpointS, Math.min(state.river.length - 8, leadS - 12));
        myRaft.s = respawnS;
        myRaft.x = sampleRiverCenterX(state.river, respawnS) + (p.seatIndex % 2 === 0 ? -1.4 : 1.4);
        myRaft.y = 0.6;
        myRaft.vs = state.config.baseCurrentSpeed * state.river.currentMultiplier * 0.72;
        myRaft.vx = 0;
        myRaft.vy = 0;
        myRaft.yaw = 0;
        myRaft.yawRate = 0;
        myRaft.roll = 0;
        myRaft.waterLevel = 18;
        myRaft.invulnTimer = 2.0;
        setMood(p, 'chill', 1.2, 'GAS LAGI! 🏎️');
      }
      p.worldX = myRaft.x;
      p.worldS = myRaft.s;
      continue;
    }

    myRaft.invulnTimer = Math.max(0, myRaft.invulnTimer - dt);
    myRaft.syncBoostTimer = Math.max(0, myRaft.syncBoostTimer - dt);
    myRaft.hopCooldown = Math.max(0, myRaft.hopCooldown - dt);
    myRaft.hitFlashTimer = Math.max(0, myRaft.hitFlashTimer - dt);

    const riverSlope = sampleRiverSlope(state.river, myRaft.s);
    const downhillBonus = Math.max(0, -riverSlope * 8.0);
    const lagDist = Math.max(0, leadS - myRaft.s);
    const catchupBoost = lagDist > 12 ? Math.min(4.2, (lagDist - 12) * 0.35) : 0;

    const targetCurrent =
      state.config.baseCurrentSpeed * state.river.currentMultiplier +
      downhillBonus +
      catchupBoost +
      (myRaft.syncBoostTimer > 0 ? state.config.syncBoostSpeed : 0);

    myRaft.vs += (targetCurrent - myRaft.vs) * Math.min(1, state.config.forwardDrag * dt);
    myRaft.vs = clamp(myRaft.vs, 2.4, 25.0);

    const crossCurrent =
      state.river.crossCurrentAmp * 0.75 * Math.sin(myRaft.s * 0.09 + state.elapsedSec * 1.4);

    // Responsive direct kayak steering via joystick X
    myRaft.vx += (p.stickX * state.config.leanAccelX * 1.45 + crossCurrent) * dt;
    myRaft.vx *= Math.exp(-state.config.lateralDrag * 1.05 * dt);

    const desiredYaw = clamp(p.stickX * 0.62, -0.78, 0.78);
    myRaft.yawRate += ((desiredYaw - myRaft.yaw) * 6.5) * dt;
    myRaft.yawRate *= Math.exp(-state.config.yawDrag * 1.15 * dt);
    myRaft.yaw = clamp(myRaft.yaw + myRaft.yawRate * dt, -0.95, 0.95);

    if (myRaft.y > 0 || myRaft.vy !== 0) {
      myRaft.vy -= state.config.gravityY * dt;
      myRaft.y += myRaft.vy * dt;
      if (myRaft.y <= 0) {
        myRaft.y = 0;
        myRaft.vy = 0;
      }
    }

    myRaft.s += myRaft.vs * dt;
    myRaft.x += myRaft.vx * dt;

    // Gentle screen-catchup warp if very far behind the race leader
    if (leadS - myRaft.s > 26 && state.soloFinishOrder.length === 0) {
      myRaft.s = leadS - 18;
      myRaft.x = sampleRiverCenterX(state.river, myRaft.s);
      myRaft.invulnTimer = 1.2;
      setMood(p, 'hyped', 1.0, 'ARUS CEPAT! 🌊');
    }

    // Riverbanks
    const centerX = sampleRiverCenterX(state.river, myRaft.s);
    const halfW = sampleRiverHalfWidth(state.river, myRaft.s);
    const minX = centerX - (halfW - soloRadius);
    const maxX = centerX + (halfW - soloRadius);
    if (myRaft.x < minX) {
      myRaft.x = minX;
      if (myRaft.vx < -2.8 && myRaft.invulnTimer <= 0) {
        myRaft.waterLevel = Math.min(state.config.maxWaterLevel - 5, myRaft.waterLevel + 5);
      }
      myRaft.vx = Math.abs(myRaft.vx) * 0.45 + 1.4;
    } else if (myRaft.x > maxX) {
      myRaft.x = maxX;
      if (myRaft.vx > 2.8 && myRaft.invulnTimer <= 0) {
        myRaft.waterLevel = Math.min(state.config.maxWaterLevel - 5, myRaft.waterLevel + 5);
      }
      myRaft.vx = -Math.abs(myRaft.vx) * 0.45 - 1.4;
    }

    const targetPitch = clamp(riverSlope * 1.25 + myRaft.vy * 0.045, -0.52, 0.48);
    const targetRoll = clamp(
      p.stickX * 0.34 + myRaft.vx * 0.03 + Math.sin(state.elapsedSec * 5.6 + p.seatIndex) * 0.045,
      -0.48,
      0.48,
    );
    myRaft.pitch += (targetPitch - myRaft.pitch) * Math.min(1, dt * 9);
    myRaft.roll += (targetRoll - myRaft.roll) * Math.min(1, dt * 9);

    // Waterfalls
    for (const wf of state.river.waterfalls) {
      if (!p.soloTriggeredWaterfalls.has(wf.id) && myRaft.s >= wf.s) {
        p.soloTriggeredWaterfalls.add(wf.id);
        state.totalWaterfallsCleared += 1;
        const stylish = myRaft.y > 0.35;
        myRaft.vy = Math.max(myRaft.vy, stylish ? 6.4 : 3.2);
        myRaft.vs += 3.5;
        if (stylish) {
          awardPoints(state, p, 180, true);
          setMood(p, 'hyped', 1.5, 'TERJUN BERGAYA! 🌊');
          setAnnouncement(state, `🌊 ${p.name} TERJUN BERGAYA! +180`, '#4CC9F0', 1.5);
        } else {
          setMood(p, 'panic', 1.1, 'AIR TERJUN!! 😱');
        }
        events.push({
          type: 'waterfall_drop',
          label: wf.label,
          stylish,
          x: myRaft.x,
          s: myRaft.s,
        });
      }
    }

    // Ramps
    for (const rm of state.river.ramps) {
      const lastHit = p.soloTriggeredRamps.get(rm.id) ?? -10;
      if (state.elapsedSec - lastHit < 1.5) continue;
      const rx = sampleRiverCenterX(state.river, rm.s) + rm.offsetX;
      if (
        Math.abs(myRaft.s - rm.s) <= 2.0 &&
        Math.abs(myRaft.x - rx) <= rm.width * 0.5 + 0.8 &&
        myRaft.y <= 0.6
      ) {
        p.soloTriggeredRamps.set(rm.id, state.elapsedSec);
        myRaft.vy = Math.max(myRaft.vy, rm.boostY);
        myRaft.vs += rm.boostFwd;
        setMood(p, 'hyped', 1.2, 'TERBANG!! 🚀');
        events.push({ type: 'ramp_launch', x: myRaft.x, s: myRaft.s });
      }
    }

    // Whirlpools
    if (myRaft.y < 0.45) {
      for (const wp of state.river.whirlpools) {
        const wx = sampleRiverCenterX(state.river, wp.s) + wp.offsetX;
        const dx = wx - myRaft.x;
        const ds = wp.s - myRaft.s;
        const dist = Math.hypot(dx, ds);
        if (dist < wp.radius + soloRadius * 0.7) {
          const factor = 1 - dist / (wp.radius + soloRadius * 0.7);
          myRaft.vx += (dx / Math.max(0.4, dist)) * wp.pullStrength * factor * dt;
          myRaft.vs -= wp.pullStrength * 0.35 * factor * dt;
          myRaft.yawRate += wp.spinDir * 5.0 * factor * dt;
          if (factor > 0.45 && myRaft.invulnTimer <= 0) {
            myRaft.waterLevel = Math.min(state.config.maxWaterLevel - 2, myRaft.waterLevel + 9 * dt);
          }
        }
      }
    }

    // Rocks
    for (const rock of state.river.rocks) {
      const rx = sampleRiverCenterX(state.river, rock.s) + rock.offsetX;
      const dx = myRaft.x - rx;
      const ds = myRaft.s - rock.s;
      const minDist = rock.radius + soloRadius;
      const dist = Math.hypot(dx, ds);
      if (dist < minDist) {
        if (rock.height <= 1.15 && myRaft.y >= rock.height - 0.12) continue;
        const nx = dist > 0.01 ? dx / dist : 1;
        const ns = dist > 0.01 ? ds / dist : -1;
        const overlap = minDist - dist;
        myRaft.x += nx * (overlap + 0.1);
        myRaft.s += ns * (overlap * 0.55);
        myRaft.vx = nx * Math.max(4.2, Math.abs(myRaft.vx) + 3.0);
        myRaft.vs = Math.max(2.2, myRaft.vs * 0.55);
        if (myRaft.invulnTimer <= 0) {
          myRaft.invulnTimer = 0.9;
          const waterAdded = rock.kind === 'island' ? 16 : 22;
          events.push({ type: 'rock_hit', x: myRaft.x, s: myRaft.s, waterAdded });
          addSoloWaterAndCheckCapsize(state, p, myRaft, waterAdded, events);
        }
      }
    }

    // Breakable Logs
    for (const log of state.logs) {
      if (log.broken) continue;
      const lx = sampleRiverCenterX(state.river, log.s) + log.offsetX;
      if (Math.abs(myRaft.s - log.s) <= 1.35 && Math.abs(myRaft.x - lx) <= log.width * 0.5 + 0.7) {
        if (myRaft.y > 0.85) continue;
        if (log.breakable && myRaft.syncBoostTimer > 0) {
          log.broken = true;
          awardPoints(state, p, 120, true);
          setMood(p, 'hero', 1.2, 'DOBRAK! 🪵');
          setAnnouncement(state, `🪵 ${p.name} DOBRAK KAYU! +120`, '#FFD23F', 1.3);
          events.push({ type: 'log_break', x: lx, s: log.s });
        } else {
          myRaft.s = Math.min(myRaft.s, log.s - 1.4);
          myRaft.vs = Math.max(2.0, myRaft.vs * 0.4);
          if (myRaft.invulnTimer <= 0) {
            myRaft.invulnTimer = 0.8;
            events.push({ type: 'rock_hit', x: myRaft.x, s: myRaft.s, waterAdded: 16 });
            addSoloWaterAndCheckCapsize(state, p, myRaft, 16, events);
          }
        }
      }
    }

    // Crocodiles
    for (const croc of state.crocs) {
      if (croc.knockedTimer > 0) continue;
      if (myRaft.y < 0.85 && myRaft.invulnTimer <= 0) {
        const dist = Math.hypot(myRaft.x - croc.x, myRaft.s - croc.s);
        if (dist <= 2.05) {
          myRaft.invulnTimer = 1.2;
          myRaft.vs = Math.max(2.2, myRaft.vs * 0.55);
          myRaft.vx += (myRaft.x >= croc.x ? 1 : -1) * 5.2;
          events.push({ type: 'croc_bite', x: croc.x, s: croc.s });
          addSoloWaterAndCheckCapsize(state, p, myRaft, 24, events);
        }
      }
    }

    // Geysers
    for (const g of state.geysers) {
      if (g.state === 'erupting' && myRaft.invulnTimer <= 0) {
        const gx = sampleRiverCenterX(state.river, g.s) + g.offsetX;
        const dist = Math.hypot(myRaft.x - gx, myRaft.s - g.s);
        if (dist <= g.radius + soloRadius * 0.65) {
          myRaft.invulnTimer = 1.1;
          myRaft.vy = Math.max(myRaft.vy, 9.0);
          myRaft.vx += (myRaft.x >= gx ? 1 : -1) * 6.0;
          events.push({ type: 'geyser_blast', x: gx, s: g.s });
          addSoloWaterAndCheckCapsize(state, p, myRaft, 20, events);
        }
      }
    }

    // Gates
    for (const gate of state.gates) {
      if (Math.abs(myRaft.s - gate.s) <= 1.25 && myRaft.y < 1.8) {
        const inGap = Math.abs(myRaft.x - gate.currentGapX) <= gate.gapHalfWidth;
        if (inGap) {
          if (!p.soloPassedGates.has(gate.id)) {
            p.soloPassedGates.add(gate.id);
            awardPoints(state, p, 80, true);
            events.push({ type: 'gate_pass', x: myRaft.x, s: gate.s });
          }
        } else {
          myRaft.s = Math.min(myRaft.s, gate.s - 1.35);
          myRaft.vs = Math.max(2.0, myRaft.vs * 0.42);
          if (myRaft.invulnTimer <= 0) {
            myRaft.invulnTimer = 0.85;
            events.push({ type: 'rock_hit', x: myRaft.x, s: myRaft.s, waterAdded: 18 });
            addSoloWaterAndCheckCapsize(state, p, myRaft, 18, events);
          }
        }
      }
    }

    // Treasures (shared pool — fastest kayak gets it!)
    for (const tr of state.treasures) {
      if (tr.collected) continue;
      const tx = sampleRiverCenterX(state.river, tr.s) + tr.offsetX;
      const distHoriz = Math.hypot(myRaft.x - tx, myRaft.s - tr.s);
      const altDiff = Math.abs(myRaft.y - tr.altitude);
      if (distHoriz <= 2.35 && altDiff <= 1.95) {
        tr.collected = true;
        state.totalTreasures += 1;
        p.treasuresCollected += 1;
        awardPoints(state, p, tr.points, true);
        setMood(p, 'hyped', 1.2, `+${tr.points}! 💰`);
        const icon = tr.kind === 'crown' ? '👑' : tr.kind === 'chest' ? '🧰' : '🪙';
        setAnnouncement(state, `${icon} ${p.name} +${tr.points}!`, '#FFD23F', 1.2);
        events.push({
          type: 'treasure',
          playerId: p.id,
          kind: tr.kind,
          points: tr.points,
          x: tx,
          s: tr.s,
          y: tr.altitude,
        });
      }
    }

    // Checkpoints
    for (let i = 0; i < state.river.checkpoints.length; i += 1) {
      const cp = state.river.checkpoints[i]!;
      if (i >= myRaft.checkpointIndex && myRaft.s >= cp.s) {
        myRaft.checkpointIndex = i + 1;
        myRaft.checkpointS = cp.s;
        myRaft.waterLevel = Math.max(0, myRaft.waterLevel - 28);
        awardPoints(state, p, 100, true);
        setMood(p, 'hyped', 1.2, 'CHECKPOINT! 🚩');
        events.push({ type: 'checkpoint', label: cp.label, x: myRaft.x, s: cp.s });
      }
    }

    // Finish crossing!
    if (myRaft.s >= state.river.length) {
      const rank = state.soloFinishOrder.length + 1;
      state.soloFinishOrder.push(p.id);
      p.finishRank = rank;
      p.finishTimeMs = Math.round(state.elapsedSec * 1000);
      if (!state.finishedRiver) {
        state.finishedRiver = true;
        state.finishTimeMs = p.finishTimeMs;
        state.soloFinishGraceTimer = 12.0;
      }
      const rankBonuses = [600, 420, 280, 180, 120, 80];
      const placeBonus = rankBonuses[rank - 1] ?? 60;
      const dryBonus = Math.round((100 - myRaft.waterLevel) * 2.5);
      awardPoints(state, p, placeBonus + dryBonus, true);
      setMood(p, 'hero', 3.0, rank === 1 ? 'JUARA #1! 🏆' : `FINISH #${rank}! 🏁`);
      setAnnouncement(
        state,
        rank === 1
          ? `🏆 ${p.name} FINISH PERTAMA! (+${placeBonus})`
          : `🏁 ${p.name} FINISH #${rank}!`,
        '#FFD23F',
        2.0,
      );
      events.push({ type: 'checkpoint', label: `Finish #${rank}`, x: myRaft.x, s: myRaft.s });
    }

    p.worldX = myRaft.x;
    p.worldS = myRaft.s;
  }

  // Kayak-vs-Kayak elastic collisions!
  for (let i = 0; i < state.players.length; i += 1) {
    const a = state.players[i]!;
    const ra = state.soloRafts[a.id];
    if (!ra || ra.capsizeTimer > 0 || a.finishRank !== null) continue;
    for (let j = i + 1; j < state.players.length; j += 1) {
      const b = state.players[j]!;
      const rb = state.soloRafts[b.id];
      if (!rb || rb.capsizeTimer > 0 || b.finishRank !== null) continue;
      if (Math.abs(ra.y - rb.y) > 1.0) continue;
      const dx = rb.x - ra.x;
      const ds = rb.s - ra.s;
      const minD = soloRadius * 1.9;
      const dist = Math.hypot(dx, ds);
      if (dist > 0.001 && dist < minD) {
        const nx = dx / dist;
        const ns = ds / dist;
        const overlap = (minD - dist) * 0.55;
        ra.x -= nx * overlap;
        rb.x += nx * overlap;
        ra.s -= ns * overlap * 0.5;
        rb.s += ns * overlap * 0.5;
        ra.vx -= nx * 3.2;
        rb.vx += nx * 3.2;
      }
    }
  }

  // Sync virtual lead raft anchor so legacy readers/progress bars stay consistent
  let maxS = 8;
  let sumX = 0;
  let sumS = 0;
  let activeN = 0;
  for (const pl of state.players) {
    const r = state.soloRafts[pl.id];
    if (!r) continue;
    if (r.s > maxS) maxS = r.s;
    if (pl.finishRank === null) {
      sumX += r.x;
      sumS += r.s;
      activeN += 1;
    }
  }
  state.raft.s = Math.min(state.river.length, maxS);
  state.raft.x = activeN > 0 ? sumX / activeN : sampleRiverCenterX(state.river, state.raft.s);

  // Grace timer or all finished
  const allFinished = state.players.every((pl) => pl.finishRank !== null);
  if (state.soloFinishGraceTimer !== null) {
    state.soloFinishGraceTimer = Math.max(0, state.soloFinishGraceTimer - dt);
  }

  if (allFinished || (state.soloFinishGraceTimer !== null && state.soloFinishGraceTimer <= 0) || state.timeLeftSec <= 0) {
    // Award progress score to players still racing
    for (const pl of state.players) {
      if (pl.finishRank === null) {
        const r = state.soloRafts[pl.id];
        if (r) {
          pl.score += Math.round((r.s / state.river.length) * 320);
        }
      }
    }
    state.phase = 'finished';
    events.push({ type: 'finish', finishedRiver: state.finishedRiver, elapsedSec: state.elapsedSec });
  }

  return events;
}

export function computeArungStars(state: ArungState): number {
  const [s1, s2, s3] = state.river.starThresholds;
  if (state.teamScore >= s3 && state.finishedRiver) return 3;
  if (state.teamScore >= s2) return 2;
  if (state.teamScore >= s1 || state.finishedRiver) return 1;
  return 0;
}

export function computeArungResults(state: ArungState): GameResult[] {
  if (state.mode === 'kompak') {
    // Co-op mode: everyone shares the team score, ranked by contribution for fun tie-display
    const sorted = [...state.players].sort(
      (a, b) =>
        b.rescues * 100 +
        b.syncPaddles * 25 +
        b.bails * 30 +
        b.crocsWhacked * 60 +
        b.paddlesCount -
        (a.rescues * 100 +
          a.syncPaddles * 25 +
          a.bails * 30 +
          a.crocsWhacked * 60 +
          a.paddlesCount),
    );
    return sorted.map((p, idx) => ({
      playerId: p.id,
      name: p.name,
      avatar: p.avatar,
      color: p.color,
      score: state.teamScore,
      rank: idx + 1,
      finishTimeMs: state.finishTimeMs ?? undefined,
      dnf: !state.finishedRiver,
    }));
  }

  if (state.mode === 'solo') {
    // 1 Orang 1 Perahu: finishers ordered by crossing rank, then highest score/distance
    const sorted = [...state.players].sort((a, b) => {
      const aFin = a.finishRank ?? 999;
      const bFin = b.finishRank ?? 999;
      if (aFin !== bFin) return aFin - bFin;
      if (b.score !== a.score) return b.score - a.score;
      const aS = state.soloRafts[a.id]?.s ?? 0;
      const bS = state.soloRafts[b.id]?.s ?? 0;
      return bS - aS;
    });
    return sorted.map((p, idx) => ({
      playerId: p.id,
      name: p.name,
      avatar: p.avatar,
      color: p.color,
      score: p.score,
      rank: idx + 1,
      finishTimeMs: p.finishTimeMs ?? undefined,
      dnf: p.finishRank === null,
    }));
  }

  // Rebutan Harta: individual scores ranked with tie handling
  const sorted = [...state.players].sort(
    (a, b) => b.score - a.score || b.treasuresCollected - a.treasuresCollected || a.seatIndex - b.seatIndex,
  );
  let lastScore: number | null = null;
  let lastRank = 1;
  return sorted.map((p, idx) => {
    const rank = lastScore !== null && p.score === lastScore ? lastRank : idx + 1;
    lastScore = p.score;
    lastRank = rank;
    return {
      playerId: p.id,
      name: p.name,
      avatar: p.avatar,
      color: p.color,
      score: p.score,
      rank,
      finishTimeMs: state.finishTimeMs ?? undefined,
      dnf: !state.finishedRiver,
    };
  });
}

export function buildArungSummary(state: ArungState): ArungMatchSummary {
  const results = computeArungResults(state);
  const topScore = results[0]?.score ?? 0;
  const sharedWin =
    state.mode === 'rebutan' &&
    results.length >= 2 &&
    results.filter((r) => r.score === topScore).length >= 2;

  const byPaddle = [...state.players].sort(
    (a, b) => b.paddlesCount + b.syncPaddles * 2 - (a.paddlesCount + a.syncPaddles * 2),
  )[0];
  const byRescue = [...state.players].sort((a, b) => b.rescues - a.rescues)[0];
  const byGuardian = [...state.players].sort(
    (a, b) => b.bails + b.crocsWhacked * 2 - (a.bails + a.crocsWhacked * 2),
  )[0];
  const bySplash = [...state.players].sort((a, b) => b.fallsOverboard - a.fallsOverboard)[0];

  return {
    riverId: state.river.id,
    riverName: state.river.name,
    mode: state.mode,
    modeLabel: ARUNG_MODES[state.mode].label,
    finishedRiver: state.finishedRiver,
    progressPct: Math.min(100, Math.round((state.raft.s / state.river.length) * 100)),
    finishTimeMs: state.finishTimeMs,
    teamScore: state.teamScore,
    stars: computeArungStars(state),
    starThresholds: state.river.starThresholds,
    totalSyncBoosts: state.totalSyncBoosts,
    totalWaterfallsCleared: state.totalWaterfallsCleared,
    totalTreasures: state.totalTreasures,
    totalRescues: state.totalRescues,
    totalCapsizes: state.totalCapsizes,
    paddleEngineName: byPaddle && byPaddle.paddlesCount > 0 ? byPaddle.name : null,
    paddleEngineCount: byPaddle?.paddlesCount ?? 0,
    heroRescuerName: byRescue && byRescue.rescues > 0 ? byRescue.name : null,
    heroRescuerCount: byRescue?.rescues ?? 0,
    guardianName:
      byGuardian && byGuardian.bails + byGuardian.crocsWhacked > 0 ? byGuardian.name : null,
    guardianCount: byGuardian ? byGuardian.bails + byGuardian.crocsWhacked : 0,
    mostSplashName: bySplash && bySplash.fallsOverboard > 0 ? bySplash.name : null,
    mostSplashCount: bySplash?.fallsOverboard ?? 0,
    sharedWin,
  };
}
