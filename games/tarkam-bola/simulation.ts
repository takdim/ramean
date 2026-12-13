import type { AvatarId, GameResult, PlayerPublic } from '@ramean/shared';
import { createSeededRng } from '../_shared/prng';
import {
  TARKAM_BOLA_CONFIG,
  TARKAM_MODES,
  type TarkamArenaId,
  type TarkamBolaConfig,
  type TarkamModeId,
} from './config';
import { getTarkamArena, type TarkamArenaDef } from './levels';

export const FIXED_DT = 1 / 60;

export type TarkamTeam = 'red' | 'blue';
export type TarkamExpression = 'happy' | 'focus' | 'panic' | 'kick' | 'bonk' | 'victory';
export type TarkamBallKind = 'normal' | 'fire' | 'bomb';
export type TarkamPickupKind = 'speed' | 'chili' | 'magnet';
export type TarkamPrimaryMode = 'super' | 'kick' | 'tackle' | 'sprint' | 'cooldown';
export type TarkamSecondaryMode = 'header' | 'jump' | 'air';

export interface TarkamPlayer {
  id: string;
  name: string;
  avatar: AvatarId;
  color: string;
  team: TarkamTeam;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  facingX: number;
  facingZ: number;
  stickX: number;
  stickY: number;
  grounded: boolean;
  coyoteTimer: number;
  jumpBufferTimer: number;
  actionCooldown: number;
  actionCooldownTotal: number;
  sprintTimer: number;
  kickAnimTimer: number;
  headerAnimTimer: number;
  stunTimer: number;
  speedBoostTimer: number;
  magnetTimer: number;
  superCharge: number;
  goals: number;
  assists: number;
  saves: number;
  tackles: number;
  superKicks: number;
  headers: number;
  score: number;
  expression: TarkamExpression;
  bubbleText: string;
  bubbleTimer: number;
}

export interface TarkamBall {
  id: string;
  kind: TarkamBallKind;
  isPrimary: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  radius: number;
  lastTouchPlayerId: string | null;
  lastTouchTeam: TarkamTeam | null;
  prevTouchPlayerId: string | null;
  prevTouchTeam: TarkamTeam | null;
  dribbleLockTimer: number;
  fireTrailTimer: number;
  fuseLeft: number;
  fuseTotal: number;
  rotX: number;
  rotZ: number;
  scored: boolean;
}

export interface TarkamPickup {
  id: string;
  kind: TarkamPickupKind;
  x: number;
  z: number;
  age: number;
}

export interface TarkamBurstFx {
  id: number;
  kind: 'kick' | 'super' | 'header' | 'tackle' | 'save' | 'goal' | 'bomb' | 'bounce' | 'pickup';
  x: number;
  y: number;
  z: number;
  color: string;
  age: number;
  duration: number;
}

export interface TarkamAwardEntry {
  title: string;
  emoji: string;
  playerName: string;
  detail: string;
}

export interface TarkamMatchSummary {
  arenaName: string;
  arenaEmoji: string;
  modeLabel: string;
  redScore: number;
  blueScore: number;
  winnerTeam: TarkamTeam | 'draw';
  isGoldenGoal: boolean;
  totalGoals: number;
  totalSuperKicks: number;
  totalTackles: number;
  awards: TarkamAwardEntry[];
}

export type TarkamSimEvent =
  | { type: 'kick'; playerId: string; team: TarkamTeam }
  | { type: 'super_kick'; playerId: string; team: TarkamTeam }
  | { type: 'header'; playerId: string; team: TarkamTeam }
  | { type: 'tackle'; playerId: string; victimId: string }
  | { type: 'sprint'; playerId: string }
  | { type: 'jump'; playerId: string }
  | { type: 'bounce'; x: number; z: number }
  | { type: 'save'; playerId: string; team: TarkamTeam }
  | {
      type: 'goal';
      scoringTeam: TarkamTeam;
      scorerId: string | null;
      scorerName: string | null;
      assistId: string | null;
      points: number;
      ballKind: TarkamBallKind;
      isGoldenGoal: boolean;
    }
  | { type: 'pickup'; playerId: string; kind: TarkamPickupKind }
  | { type: 'bomb_boom'; x: number; z: number }
  | { type: 'whistle'; reason: 'kickoff' | 'overtime' | 'fulltime' };

export interface TarkamBolaState {
  mode: TarkamModeId;
  arena: TarkamArenaDef;
  config: TarkamBolaConfig;
  rng: () => number;
  elapsed: number;
  timeRemaining: number;
  overtime: boolean;
  overtimeRemaining: number;
  isGoldenGoal: boolean;
  pendingGoldenFinish: boolean;
  redScore: number;
  blueScore: number;
  goalCelebrationTimer: number;
  lastScoringTeam: TarkamTeam | null;
  goalFlashTimer: number;
  actionBanner: string;
  actionBannerSub: string;
  actionBannerColor: string;
  actionBannerTimer: number;
  players: TarkamPlayer[];
  balls: TarkamBall[];
  pickups: TarkamPickup[];
  bursts: TarkamBurstFx[];
  pylonAngle: number;
  pickupSpawnTimer: number;
  rusuhSpawnTimer: number;
  rusuhNextKind: 'fire' | 'bomb';
  cameraShake: number;
  nextIdSeq: number;
  totalGoals: number;
  totalSuperKicks: number;
  totalTackles: number;
  finished: boolean;
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function setBubble(player: TarkamPlayer, text: string, duration = 1.45): void {
  player.bubbleText = text;
  player.bubbleTimer = duration;
}

function addSuperCharge(state: TarkamBolaState, player: TarkamPlayer, amount: number): void {
  const prev = player.superCharge;
  player.superCharge = clamp(player.superCharge + amount, 0, state.config.superChargeMax);
  if (prev < state.config.superChargeMax && player.superCharge >= state.config.superChargeMax) {
    setBubble(player, '🔥 SUPER SIAP!', 1.5);
  }
}

function addBurst(
  state: TarkamBolaState,
  kind: TarkamBurstFx['kind'],
  x: number,
  y: number,
  z: number,
  color: string,
  duration = 0.55,
): void {
  state.nextIdSeq += 1;
  state.bursts.push({
    id: state.nextIdSeq,
    kind,
    x,
    y,
    z,
    color,
    age: 0,
    duration,
  });
  if (state.bursts.length > 48) {
    state.bursts.shift();
  }
}

function setBanner(
  state: TarkamBolaState,
  title: string,
  sub: string,
  color: string,
  duration = 1.6,
): void {
  state.actionBanner = title;
  state.actionBannerSub = sub;
  state.actionBannerColor = color;
  state.actionBannerTimer = duration;
}

function getOpponentGoalX(state: TarkamBolaState, team: TarkamTeam): number {
  return team === 'red' ? state.config.fieldHalfWidth : -state.config.fieldHalfWidth;
}

function computeKickoffPoint(
  state: TarkamBolaState,
  team: TarkamTeam,
  teamIndex: number,
  teamCount: number,
): { x: number; z: number } {
  const side = team === 'red' ? -1 : 1;
  const baseX = teamIndex % 2 === 0 ? 3.8 : 6.8;
  const spreadZ =
    teamCount <= 1
      ? 0
      : ((teamIndex / Math.max(1, teamCount - 1)) - 0.5) *
        Math.min(7.2, (teamCount - 1) * 2.4);
  return {
    x: side * Math.min(state.config.fieldHalfWidth - 2.4, baseX),
    z: clamp(spreadZ, -(state.config.fieldHalfDepth - 1.8), state.config.fieldHalfDepth - 1.8),
  };
}

function createBall(
  state: TarkamBolaState,
  kind: TarkamBallKind,
  isPrimary: boolean,
  x: number,
  y: number,
  z: number,
): TarkamBall {
  state.nextIdSeq += 1;
  return {
    id: `ball-${kind}-${state.nextIdSeq}`,
    kind,
    isPrimary,
    x,
    y,
    z,
    vx: 0,
    vy: 0,
    vz: 0,
    radius: kind === 'bomb' ? state.config.ballRadius * 1.12 : state.config.ballRadius,
    lastTouchPlayerId: null,
    lastTouchTeam: null,
    prevTouchPlayerId: null,
    prevTouchTeam: null,
    dribbleLockTimer: 0,
    fireTrailTimer: kind === 'fire' ? 999 : 0,
    fuseLeft: kind === 'bomb' ? state.config.bombFuseSec : 0,
    fuseTotal: kind === 'bomb' ? state.config.bombFuseSec : 0,
    rotX: 0,
    rotZ: 0,
    scored: false,
  };
}

export function resetForKickoff(state: TarkamBolaState): void {
  const redPlayers = state.players.filter((p) => p.team === 'red');
  const bluePlayers = state.players.filter((p) => p.team === 'blue');

  const placeTeam = (list: TarkamPlayer[], team: TarkamTeam) => {
    for (let i = 0; i < list.length; i += 1) {
      const p = list[i]!;
      const pt = computeKickoffPoint(state, team, i, list.length);
      p.x = pt.x;
      p.y = 0;
      p.z = pt.z;
      p.vx = 0;
      p.vy = 0;
      p.vz = 0;
      p.facingX = team === 'red' ? 1 : -1;
      p.facingZ = 0;
      p.grounded = true;
      p.coyoteTimer = 0;
      p.jumpBufferTimer = 0;
      p.sprintTimer = 0;
      p.stunTimer = 0;
      p.actionCooldown = 0;
      p.kickAnimTimer = 0;
      p.headerAnimTimer = 0;
      p.expression = 'happy';
    }
  };

  placeTeam(redPlayers, 'red');
  placeTeam(bluePlayers, 'blue');

  // If center pylon exists (Stadion Es Kutub), place kickoff ball slightly offset in Z so it stays symmetric
  const ballZ = state.arena.rotatingPylon ? 3.0 : 0;
  state.balls = [createBall(state, 'normal', true, 0, state.config.ballRadius + 1.2, ballZ)];
}

export function createTarkamBolaState(
  roster: PlayerPublic[],
  options: {
    arenaId?: TarkamArenaId;
    mode?: TarkamModeId;
    seed?: number;
    config?: TarkamBolaConfig;
  } = {},
): TarkamBolaState {
  const arena = getTarkamArena(options.arenaId ?? 'kampung');
  const mode: TarkamModeId = options.mode ?? 'tim';
  const config = options.config ?? TARKAM_BOLA_CONFIG;
  const rng = createSeededRng(options.seed ?? 20260817).next;

  const players: TarkamPlayer[] = roster.map((p, idx) => {
    const team: TarkamTeam = idx % 2 === 0 ? 'red' : 'blue';
    return {
      id: p.id,
      name: p.name,
      avatar: p.avatar,
      color: p.color,
      team,
      x: 0,
      y: 0,
      z: 0,
      vx: 0,
      vy: 0,
      vz: 0,
      facingX: team === 'red' ? 1 : -1,
      facingZ: 0,
      stickX: 0,
      stickY: 0,
      grounded: true,
      coyoteTimer: 0,
      jumpBufferTimer: 0,
      actionCooldown: 0,
      actionCooldownTotal: config.actionCooldownSec,
      sprintTimer: 0,
      kickAnimTimer: 0,
      headerAnimTimer: 0,
      stunTimer: 0,
      speedBoostTimer: 0,
      magnetTimer: 0,
      superCharge: 25,
      goals: 0,
      assists: 0,
      saves: 0,
      tackles: 0,
      superKicks: 0,
      headers: 0,
      score: 0,
      expression: 'happy',
      bubbleText: '',
      bubbleTimer: 0,
    };
  });

  const state: TarkamBolaState = {
    mode,
    arena,
    config,
    rng,
    elapsed: 0,
    timeRemaining: config.matchDurationSec,
    overtime: false,
    overtimeRemaining: config.overtimeMaxSec,
    isGoldenGoal: false,
    pendingGoldenFinish: false,
    redScore: 0,
    blueScore: 0,
    goalCelebrationTimer: 0,
    lastScoringTeam: null,
    goalFlashTimer: 0,
    actionBanner: '',
    actionBannerSub: '',
    actionBannerColor: '#FFD23F',
    actionBannerTimer: 0,
    players,
    balls: [],
    pickups: [],
    bursts: [],
    pylonAngle: 0,
    pickupSpawnTimer: 5.5,
    rusuhSpawnTimer: config.rusuhFirstBallSec,
    rusuhNextKind: 'fire',
    cameraShake: 0,
    nextIdSeq: 0,
    totalGoals: 0,
    totalSuperKicks: 0,
    totalTackles: 0,
    finished: false,
  };

  resetForKickoff(state);
  return state;
}

export function setTarkamPlayerStick(
  state: TarkamBolaState,
  playerId: string,
  x: number,
  y: number,
): void {
  const p = state.players.find((pl) => pl.id === playerId);
  if (!p) return;
  const len = Math.hypot(x, y);
  if (len > 1) {
    p.stickX = x / len;
    p.stickY = y / len;
  } else if (len < 0.08) {
    p.stickX = 0;
    p.stickY = 0;
  } else {
    p.stickX = x;
    p.stickY = y;
  }
}

function recordBallTouch(ball: TarkamBall, player: TarkamPlayer): void {
  if (ball.lastTouchPlayerId !== player.id) {
    ball.prevTouchPlayerId = ball.lastTouchPlayerId;
    ball.prevTouchTeam = ball.lastTouchTeam;
    ball.lastTouchPlayerId = player.id;
    ball.lastTouchTeam = player.team;
  }
}

function checkAndAwardSave(
  state: TarkamBolaState,
  player: TarkamPlayer,
  ball: TarkamBall,
  events: TarkamSimEvent[],
): boolean {
  if (!ball.lastTouchTeam || ball.lastTouchTeam === player.team) return false;
  const halfW = state.config.fieldHalfWidth;
  const inOwnDefense =
    player.team === 'red'
      ? ball.x < -halfW * 0.25 && ball.vx < -5.0
      : ball.x > halfW * 0.25 && ball.vx > 5.0;
  const nearGoalLane = Math.abs(ball.z) < state.config.goalHalfWidth + 2.4;

  if (!inOwnDefense || !nearGoalLane) return false;

  player.saves += 1;
  player.score += 50;
  addSuperCharge(state, player, state.config.superGainSave);
  setBubble(player, '🧤 PENYELAMATAN! +50', 1.7);
  setBanner(
    state,
    '🧤 PENYELAMATAN GEMILANG!',
    `${player.name} menggagalkan gol!`,
    '#38BDF8',
    1.35,
  );
  addBurst(state, 'save', ball.x, Math.max(0.5, ball.y), ball.z, '#38BDF8', 0.65);
  events.push({ type: 'save', playerId: player.id, team: player.team });
  return true;
}

function findNearestBallForPlayer(
  state: TarkamBolaState,
  player: TarkamPlayer,
  maxDist: number,
  maxHeightDiff: number,
): TarkamBall | null {
  let best: TarkamBall | null = null;
  let bestDist = maxDist;
  for (const b of state.balls) {
    if (b.scored) continue;
    const d = Math.hypot(b.x - player.x, b.z - player.z);
    if (d <= bestDist && Math.abs(b.y - (player.y + 0.55)) <= maxHeightDiff) {
      bestDist = d;
      best = b;
    }
  }
  return best;
}

function findNearestOpponentForPlayer(
  state: TarkamBolaState,
  player: TarkamPlayer,
  maxDist: number,
): TarkamPlayer | null {
  let best: TarkamPlayer | null = null;
  let bestDist = maxDist;
  for (const other of state.players) {
    if (other.id === player.id || other.team === player.team) continue;
    const d = Math.hypot(other.x - player.x, other.z - player.z);
    if (d <= bestDist && Math.abs(other.y - player.y) <= 1.6) {
      bestDist = d;
      best = other;
    }
  }
  return best;
}

function computeAimDirection(
  state: TarkamBolaState,
  player: TarkamPlayer,
  ball: TarkamBall,
  assistWeight: number,
): { dx: number; dz: number } {
  let dx = player.facingX;
  let dz = player.facingZ;
  const fLen = Math.hypot(dx, dz);
  if (fLen < 0.01) {
    dx = player.team === 'red' ? 1 : -1;
    dz = 0;
  } else {
    dx /= fLen;
    dz /= fLen;
  }

  const goalX = getOpponentGoalX(state, player.team);
  const toGoalX = goalX - ball.x;
  const toGoalZ = clamp(player.stickY * state.config.goalHalfWidth * 0.68, -1.8, 1.8) - ball.z;
  const gLen = Math.hypot(toGoalX, toGoalZ) || 1;
  const gx = toGoalX / gLen;
  const gz = toGoalZ / gLen;

  const dot = dx * gx + dz * gz;
  if (dot > 0.25) {
    const bx = dx * (1 - assistWeight) + gx * assistWeight;
    const bz = dz * (1 - assistWeight) + gz * assistWeight;
    const bLen = Math.hypot(bx, bz) || 1;
    return { dx: bx / bLen, dz: bz / bLen };
  }
  return { dx, dz };
}

export function getTarkamPrimaryMode(
  state: TarkamBolaState,
  playerId: string,
): TarkamPrimaryMode {
  const p = state.players.find((pl) => pl.id === playerId);
  if (!p) return 'sprint';
  if (p.actionCooldown > 0.04 || p.stunTimer > 0) return 'cooldown';
  const reach = state.config.kickReach * (p.magnetTimer > 0 ? 1.25 : 1);
  const nearBall = findNearestBallForPlayer(state, p, reach, 1.85);
  if (nearBall) {
    return p.superCharge >= state.config.superChargeMax ? 'super' : 'kick';
  }
  const nearOpp = findNearestOpponentForPlayer(state, p, state.config.tackleReach);
  if (nearOpp) return 'tackle';
  return 'sprint';
}

export function getTarkamSecondaryMode(
  state: TarkamBolaState,
  playerId: string,
): TarkamSecondaryMode {
  const p = state.players.find((pl) => pl.id === playerId);
  if (!p) return 'jump';
  const nearBall = findNearestBallForPlayer(state, p, state.config.headerReach, 2.45);
  if (nearBall && (nearBall.y > 0.9 || !p.grounded)) {
    return 'header';
  }
  if (!p.grounded) return 'air';
  return 'jump';
}

export function triggerTarkamPrimaryAction(
  state: TarkamBolaState,
  playerId: string,
  events: TarkamSimEvent[],
): void {
  if (state.finished || state.goalCelebrationTimer > 0) return;
  const p = state.players.find((pl) => pl.id === playerId);
  if (!p || p.stunTimer > 0 || p.actionCooldown > 0) return;

  const reach = state.config.kickReach * (p.magnetTimer > 0 ? 1.25 : 1);
  const ball = findNearestBallForPlayer(state, p, reach, 1.85);

  if (ball) {
    const isSuper = p.superCharge >= state.config.superChargeMax;
    checkAndAwardSave(state, p, ball, events);
    recordBallTouch(ball, p);

    const aim = computeAimDirection(state, p, ball, isSuper ? 0.58 : 0.34);
    if (isSuper) {
      p.superCharge = 0;
      p.superKicks += 1;
      state.totalSuperKicks += 1;
      p.score += 40;
      ball.vx = aim.dx * state.config.superKickPower;
      ball.vz = aim.dz * state.config.superKickPower;
      ball.vy = state.config.superKickLift;
      ball.fireTrailTimer = Math.max(ball.fireTrailTimer, 1.8);
      ball.dribbleLockTimer = 0.28;
      p.actionCooldown = state.config.actionCooldownSec;
      p.actionCooldownTotal = state.config.actionCooldownSec;
      p.kickAnimTimer = 0.34;
      p.expression = 'kick';
      state.cameraShake = Math.max(state.cameraShake, 0.78);
      setBubble(p, '🔥 TENDANGAN API!', 1.5);
      setBanner(
        state,
        '🔥 TENDANGAN API!',
        `${p.name} melesatkan tembakan membara!`,
        p.team === 'red' ? '#EF4444' : '#3B82F6',
        1.35,
      );
      addBurst(state, 'super', ball.x, Math.max(0.5, ball.y), ball.z, '#FF6B00', 0.75);
      events.push({ type: 'super_kick', playerId: p.id, team: p.team });
    } else {
      p.score += 10;
      addSuperCharge(state, p, state.config.superGainKick);
      ball.vx = aim.dx * state.config.kickPower + p.vx * 0.25;
      ball.vz = aim.dz * state.config.kickPower + p.vz * 0.25;
      ball.vy = Math.max(ball.vy, state.config.kickLift);
      ball.dribbleLockTimer = 0.22;
      p.actionCooldown = state.config.actionCooldownSec;
      p.actionCooldownTotal = state.config.actionCooldownSec;
      p.kickAnimTimer = 0.26;
      p.expression = 'kick';
      addBurst(state, 'kick', ball.x, Math.max(0.4, ball.y), ball.z, '#FFFFFF', 0.4);
      events.push({ type: 'kick', playerId: p.id, team: p.team });
    }
    return;
  }

  // Tackle nearby opponent
  const opp = findNearestOpponentForPlayer(state, p, state.config.tackleReach);
  if (opp) {
    const dx = opp.x - p.x;
    const dz = opp.z - p.z;
    const len = Math.hypot(dx, dz) || 1;
    const nx = dx / len;
    const nz = dz / len;

    p.facingX = nx;
    p.facingZ = nz;
    p.vx = nx * state.config.tackleLungeSpeed;
    p.vz = nz * state.config.tackleLungeSpeed;
    p.sprintTimer = 0.16;
    p.kickAnimTimer = 0.26;
    p.actionCooldown = state.config.tackleCooldownSec;
    p.actionCooldownTotal = state.config.tackleCooldownSec;
    p.tackles += 1;
    state.totalTackles += 1;
    p.score += 25;
    addSuperCharge(state, p, state.config.superGainTackle);

    opp.vx = nx * state.config.tackleKnockback;
    opp.vz = nz * state.config.tackleKnockback;
    opp.vy = Math.max(opp.vy, 3.6);
    opp.grounded = false;
    opp.stunTimer = state.config.tackleStunSec;
    opp.expression = 'bonk';
    setBubble(opp, '😵 ADUH!', 1.15);
    setBubble(p, '💥 TEKEL! +25', 1.25);

    // Steal any ball close to the tackled opponent
    for (const b of state.balls) {
      if (b.scored) continue;
      const bd = Math.hypot(b.x - opp.x, b.z - opp.z);
      if (bd <= 2.2) {
        recordBallTouch(b, p);
        b.vx = p.facingX * 7.5;
        b.vz = p.facingZ * 7.5;
        b.vy = Math.max(b.vy, 2.8);
        b.dribbleLockTimer = 0.15;
      }
    }

    addBurst(state, 'tackle', opp.x, opp.y + 0.65, opp.z, '#FACC15', 0.52);
    events.push({ type: 'tackle', playerId: p.id, victimId: opp.id });
    return;
  }

  // Otherwise quick sprint burst
  const fx = Math.hypot(p.stickX, p.stickY) > 0.1 ? p.stickX : p.facingX;
  const fz = Math.hypot(p.stickX, p.stickY) > 0.1 ? p.stickY : p.facingZ;
  const fLen = Math.hypot(fx, fz) || 1;
  p.facingX = fx / fLen;
  p.facingZ = fz / fLen;
  p.vx = p.facingX * state.config.sprintSpeed;
  p.vz = p.facingZ * state.config.sprintSpeed;
  p.sprintTimer = state.config.sprintDurationSec;
  p.actionCooldown = state.config.sprintCooldownSec;
  p.actionCooldownTotal = state.config.sprintCooldownSec;
  addBurst(state, 'kick', p.x, 0.2, p.z, '#BAE6FD', 0.35);
  events.push({ type: 'sprint', playerId: p.id });
}

export function triggerTarkamJumpOrHeader(
  state: TarkamBolaState,
  playerId: string,
  events: TarkamSimEvent[],
): void {
  if (state.finished || state.goalCelebrationTimer > 0) return;
  const p = state.players.find((pl) => pl.id === playerId);
  if (!p || p.stunTimer > 0) return;

  if (p.grounded || p.coyoteTimer > 0) {
    p.vy = state.config.jumpVelocity;
    p.grounded = false;
    p.coyoteTimer = 0;
    p.jumpBufferTimer = 0;
    events.push({ type: 'jump', playerId: p.id });
  } else {
    p.jumpBufferTimer = state.config.jumpBufferSec;
  }

  // Header / Salto smash if ball is within reach
  if (p.headerAnimTimer <= 0) {
    const ball = findNearestBallForPlayer(state, p, state.config.headerReach, 2.55);
    if (ball) {
      checkAndAwardSave(state, p, ball, events);
      recordBallTouch(ball, p);
      const aim = computeAimDirection(state, p, ball, 0.45);
      ball.vx = aim.dx * state.config.headerPower;
      ball.vz = aim.dz * state.config.headerPower;
      // High aerial ball gets driven sharply toward goal; lower ball pops in a crisp arc
      ball.vy = ball.y > 1.65 ? -1.4 : state.config.headerUpVelocity;
      ball.dribbleLockTimer = 0.25;

      p.headers += 1;
      p.score += 20;
      addSuperCharge(state, p, state.config.superGainHeader);
      p.headerAnimTimer = 0.36;
      p.expression = 'kick';
      setBubble(p, '🗣️ SUNDUL SALTO!', 1.35);
      addBurst(state, 'header', ball.x, Math.max(0.6, ball.y), ball.z, '#FDE047', 0.5);
      events.push({ type: 'header', playerId: p.id, team: p.team });
    }
  }
}

function handleGoalScored(
  state: TarkamBolaState,
  ball: TarkamBall,
  scoringTeam: TarkamTeam,
  events: TarkamSimEvent[],
): void {
  if (ball.scored || state.goalCelebrationTimer > 0) return;
  ball.scored = true;

  const points = ball.kind === 'fire' ? 2 : 1;
  if (scoringTeam === 'red') {
    state.redScore += points;
  } else {
    state.blueScore += points;
  }
  state.totalGoals += points;
  state.lastScoringTeam = scoringTeam;
  state.goalCelebrationTimer = state.config.goalCelebrationSec;
  state.goalFlashTimer = state.config.goalCelebrationSec;
  state.cameraShake = 0.95;

  const scorer =
    ball.lastTouchTeam === scoringTeam && ball.lastTouchPlayerId
      ? state.players.find((p) => p.id === ball.lastTouchPlayerId) ?? null
      : null;

  const assister =
    ball.prevTouchTeam === scoringTeam &&
    ball.prevTouchPlayerId &&
    ball.prevTouchPlayerId !== scorer?.id
      ? state.players.find((p) => p.id === ball.prevTouchPlayerId) ?? null
      : null;

  if (scorer) {
    scorer.goals += points;
    scorer.score += 120 * points;
    addSuperCharge(state, scorer, 25);
    setBubble(scorer, points === 2 ? '🔥 GOOOL 2×!' : '⚽ GOOOL!!', 2.0);
  }
  if (assister) {
    assister.assists += 1;
    assister.score += 60;
    addSuperCharge(state, assister, 15);
    setBubble(assister, '🎯 ASSIST! +60', 1.8);
  }

  for (const p of state.players) {
    if (p.team === scoringTeam) {
      p.expression = 'victory';
      if (p.id !== scorer?.id && p.id !== assister?.id) {
        p.score += 20;
      }
    } else {
      p.expression = 'panic';
    }
  }

  const isGolden = state.overtime;
  if (isGolden) {
    state.isGoldenGoal = true;
    state.pendingGoldenFinish = true;
  }

  const teamLabel = scoringTeam === 'red' ? '🔴 TIM MERAH' : '🔵 TIM BIRU';
  const headline = isGolden
    ? `⚡ GOLDEN GOAL! ${teamLabel}!`
    : points === 2
      ? `🔥 GOOOL BOLA API (+2)! ${teamLabel}`
      : `⚽ GOOOL! ${teamLabel}!`;
  const sub = scorer
    ? assister
      ? `Dicetak ${scorer.name} · Assist ${assister.name}`
      : `Dicetak oleh ${scorer.name}!`
    : 'Gol bunuh diri dramatis!';

  setBanner(
    state,
    headline,
    sub,
    scoringTeam === 'red' ? '#EF4444' : '#3B82F6',
    state.config.goalCelebrationSec,
  );

  // Celebratory fireworks inside the scored goal
  const goalX = scoringTeam === 'red' ? state.config.fieldHalfWidth : -state.config.fieldHalfWidth;
  const burstColor = scoringTeam === 'red' ? '#FF4D4D' : '#38BDF8';
  addBurst(state, 'goal', goalX, 1.5, 0, burstColor, 1.2);
  addBurst(state, 'goal', goalX * 0.86, 2.2, -1.6, '#FFD23F', 1.1);
  addBurst(state, 'goal', goalX * 0.86, 2.2, 1.6, '#FFFFFF', 1.1);

  events.push({
    type: 'goal',
    scoringTeam,
    scorerId: scorer?.id ?? null,
    scorerName: scorer?.name ?? null,
    assistId: assister?.id ?? null,
    points,
    ballKind: ball.kind,
    isGoldenGoal: isGolden,
  });
}

function detonateBombBall(
  state: TarkamBolaState,
  bomb: TarkamBall,
  events: TarkamSimEvent[],
): void {
  const rad = state.config.bombExplosionRadius;
  state.cameraShake = Math.max(state.cameraShake, 1.0);
  addBurst(state, 'bomb', bomb.x, Math.max(0.6, bomb.y), bomb.z, '#FF3B30', 0.95);
  setBanner(state, '💥 BOLA BOM MELEDAK!', 'Semua pemain terpental!', '#FF3B30', 1.3);

  for (const p of state.players) {
    const dx = p.x - bomb.x;
    const dz = p.z - bomb.z;
    const dist = Math.hypot(dx, dz);
    if (dist < rad) {
      const len = dist || 1;
      const falloff = 1 - (dist / rad) * 0.45;
      p.vx += (dx / len) * state.config.bombKnockback * falloff;
      p.vz += (dz / len) * state.config.bombKnockback * falloff;
      p.vy = Math.max(p.vy, 7.5 * falloff);
      p.grounded = false;
      p.stunTimer = Math.max(p.stunTimer, 0.75);
      p.expression = 'bonk';
      setBubble(p, '💥 DUAR!!', 1.3);
    }
  }

  for (const other of state.balls) {
    if (other.id === bomb.id || other.scored) continue;
    const dx = other.x - bomb.x;
    const dz = other.z - bomb.z;
    const dist = Math.hypot(dx, dz);
    if (dist < rad * 1.2) {
      const len = dist || 1;
      other.vx += (dx / len) * state.config.bombKnockback * 1.1;
      other.vz += (dz / len) * state.config.bombKnockback * 1.1;
      other.vy = Math.max(other.vy, 7.2);
      other.dribbleLockTimer = 0.25;
    }
  }

  events.push({ type: 'bomb_boom', x: bomb.x, z: bomb.z });
}

function spawnPickup(state: TarkamBolaState): void {
  if (state.pickups.length >= state.config.maxPickupsOnPitch) return;
  const kinds: TarkamPickupKind[] = ['speed', 'chili', 'magnet'];
  const kind = kinds[Math.floor(state.rng() * kinds.length)] ?? 'speed';
  let x = (state.rng() * 2 - 1) * (state.config.fieldHalfWidth - 3.6);
  let z = (state.rng() * 2 - 1) * (state.config.fieldHalfDepth - 2.0);
  // Keep clear of center pylon if present
  if (state.arena.rotatingPylon && Math.hypot(x, z) < 3.0) {
    x = x >= 0 ? 3.8 : -3.8;
  }
  state.nextIdSeq += 1;
  state.pickups.push({
    id: `pickup-${state.nextIdSeq}`,
    kind,
    x,
    z,
    age: 0,
  });
}

function spawnRusuhExtraBall(state: TarkamBolaState): void {
  if (state.balls.length >= 2) return;
  const kind = state.rusuhNextKind;
  state.rusuhNextKind = kind === 'fire' ? 'bomb' : 'fire';
  const z = (state.rng() * 2 - 1) * 3.4;
  const x = state.arena.rotatingPylon ? (state.rng() > 0.5 ? 2.8 : -2.8) : 0;
  const ball = createBall(state, kind, false, x, 3.6, z);
  ball.vx = (state.rng() * 2 - 1) * 3.0;
  ball.vz = (state.rng() * 2 - 1) * 3.0;
  state.balls.push(ball);

  if (kind === 'fire') {
    setBanner(
      state,
      '🔥 BOLA API MUNCUL!',
      'Masukkan ke gawang untuk 2× GOL sekaligus!',
      '#F97316',
      1.7,
    );
  } else {
    setBanner(
      state,
      '💣 BOLA BOM MUNCUL!',
      'Hati-hati meledak dalam 7 detik!',
      '#EF4444',
      1.7,
    );
  }
}

function resolveSegmentCollision(
  px: number,
  pz: number,
  radius: number,
  ax: number,
  az: number,
  bx: number,
  bz: number,
  segRadius: number,
): { hit: boolean; nx: number; nz: number; overlap: number; contactX: number; contactZ: number } {
  const abx = bx - ax;
  const abz = bz - az;
  const abLenSq = abx * abx + abz * abz || 1;
  const t = clamp(((px - ax) * abx + (pz - az) * abz) / abLenSq, 0, 1);
  const cx = ax + abx * t;
  const cz = az + abz * t;
  const dx = px - cx;
  const dz = pz - cz;
  const dist = Math.hypot(dx, dz);
  const minDist = radius + segRadius;
  if (dist < minDist) {
    const len = dist || 1;
    return {
      hit: true,
      nx: dx / len,
      nz: dz / len,
      overlap: minDist - dist,
      contactX: cx,
      contactZ: cz,
    };
  }
  return { hit: false, nx: 0, nz: 0, overlap: 0, contactX: cx, contactZ: cz };
}

export function stepTarkamBola(
  state: TarkamBolaState,
  dt: number,
  events: TarkamSimEvent[],
): void {
  if (state.finished) return;

  state.elapsed += dt;
  state.cameraShake = Math.max(0, state.cameraShake - dt * 2.2);
  state.goalFlashTimer = Math.max(0, state.goalFlashTimer - dt);
  if (state.actionBannerTimer > 0) {
    state.actionBannerTimer = Math.max(0, state.actionBannerTimer - dt);
    if (state.actionBannerTimer === 0) {
      state.actionBanner = '';
      state.actionBannerSub = '';
    }
  }

  // Update bursts
  for (let i = state.bursts.length - 1; i >= 0; i -= 1) {
    const b = state.bursts[i]!;
    b.age += dt;
    if (b.age >= b.duration) {
      state.bursts.splice(i, 1);
    }
  }

  // Rotate center ice pylon if arena has one
  if (state.arena.rotatingPylon) {
    state.pylonAngle += state.arena.rotatingPylon.angularSpeed * dt;
  }

  // Handle goal celebration pause
  if (state.goalCelebrationTimer > 0) {
    state.goalCelebrationTimer = Math.max(0, state.goalCelebrationTimer - dt);
    // Let scored ball settle nicely inside net during celebration
    for (const ball of state.balls) {
      ball.x += ball.vx * dt * 0.35;
      ball.z += ball.vz * dt * 0.35;
      ball.vx *= Math.max(0, 1 - 5 * dt);
      ball.vz *= Math.max(0, 1 - 5 * dt);
      ball.y = Math.max(ball.radius, ball.y + ball.vy * dt);
      ball.vy -= state.config.ballGravity * dt;
      if (ball.y <= ball.radius) {
        ball.y = ball.radius;
        ball.vy = Math.abs(ball.vy) * 0.4;
      }
      const maxX = state.config.fieldHalfWidth + state.config.goalDepth - ball.radius;
      ball.x = clamp(ball.x, -maxX, maxX);
      ball.z = clamp(
        ball.z,
        -(state.config.goalHalfWidth - ball.radius),
        state.config.goalHalfWidth - ball.radius,
      );
    }

    if (state.goalCelebrationTimer === 0) {
      if (state.pendingGoldenFinish) {
        state.finished = true;
        events.push({ type: 'whistle', reason: 'fulltime' });
        return;
      }
      resetForKickoff(state);
      events.push({ type: 'whistle', reason: 'kickoff' });
    }
    return;
  }

  // Match clock & overtime Golden Goal
  if (!state.overtime) {
    state.timeRemaining = Math.max(0, state.timeRemaining - dt);
    if (state.timeRemaining <= 0) {
      if (state.redScore !== state.blueScore) {
        state.finished = true;
        events.push({ type: 'whistle', reason: 'fulltime' });
        return;
      }
      // Tied -> GOLDEN GOAL OVERTIME!
      state.overtime = true;
      state.overtimeRemaining = state.config.overtimeMaxSec;
      setBanner(
        state,
        '⚡ GOLDEN GOAL!',
        'Skor imbang! Gol pertama langsung menang!',
        '#FACC15',
        2.2,
      );
      events.push({ type: 'whistle', reason: 'overtime' });
    }
  } else {
    state.overtimeRemaining = Math.max(0, state.overtimeRemaining - dt);
    if (state.overtimeRemaining <= 0) {
      state.finished = true;
      events.push({ type: 'whistle', reason: 'fulltime' });
      return;
    }
  }

  // Periodic pickups
  state.pickupSpawnTimer -= dt;
  if (state.pickupSpawnTimer <= 0) {
    state.pickupSpawnTimer = state.config.pickupSpawnIntervalSec;
    spawnPickup(state);
  }
  for (const pk of state.pickups) {
    pk.age += dt;
  }

  // Rusuh mode extra balls
  if (state.mode === 'rusuh') {
    if (state.balls.length < 2) {
      state.rusuhSpawnTimer -= dt;
      if (state.rusuhSpawnTimer <= 0) {
        state.rusuhSpawnTimer = state.config.rusuhExtraBallIntervalSec;
        spawnRusuhExtraBall(state);
      }
    }
  }

  const halfW = state.config.fieldHalfWidth;
  const halfD = state.config.fieldHalfDepth;

  // Step players
  for (const p of state.players) {
    p.actionCooldown = Math.max(0, p.actionCooldown - dt);
    p.sprintTimer = Math.max(0, p.sprintTimer - dt);
    p.kickAnimTimer = Math.max(0, p.kickAnimTimer - dt);
    p.headerAnimTimer = Math.max(0, p.headerAnimTimer - dt);
    p.stunTimer = Math.max(0, p.stunTimer - dt);
    p.speedBoostTimer = Math.max(0, p.speedBoostTimer - dt);
    p.magnetTimer = Math.max(0, p.magnetTimer - dt);
    if (p.bubbleTimer > 0) {
      p.bubbleTimer = Math.max(0, p.bubbleTimer - dt);
      if (p.bubbleTimer === 0) p.bubbleText = '';
    }

    // Passive super meter charge
    addSuperCharge(state, p, state.config.superGainPerSec * dt);

    // Horizontal acceleration & friction
    const friction = state.config.groundFriction * state.arena.frictionMultiplier;
    const speedMult = p.speedBoostTimer > 0 ? state.config.speedBoostMultiplier : 1;
    const maxSpd = state.config.moveSpeed * speedMult;

    if (p.stunTimer <= 0 && p.sprintTimer <= 0) {
      const stickMag = Math.hypot(p.stickX, p.stickY);
      if (stickMag > 0.08) {
        const accel = state.config.groundAccel * (p.grounded ? 1 : state.config.airControlFactor);
        const effAccel = accel * (0.45 + 0.55 * state.arena.frictionMultiplier);
        p.vx += (p.stickX * maxSpd - p.vx) * Math.min(1, (effAccel / maxSpd) * dt);
        p.vz += (p.stickY * maxSpd - p.vz) * Math.min(1, (effAccel / maxSpd) * dt);
        p.facingX = p.stickX / stickMag;
        p.facingZ = p.stickY / stickMag;
      } else if (p.grounded) {
        const drag = Math.max(0, 1 - friction * dt);
        p.vx *= drag;
        p.vz *= drag;
      }
    } else if (p.grounded) {
      const drag = Math.max(0, 1 - friction * 0.55 * dt);
      p.vx *= drag;
      p.vz *= drag;
    }

    // Speed strips (Futsal Atap Kota)
    if (p.grounded && p.stunTimer <= 0) {
      for (const strip of state.arena.speedStrips) {
        if (
          Math.abs(p.x - strip.x) <= strip.width * 0.5 &&
          Math.abs(p.z - strip.z) <= strip.depth * 0.5
        ) {
          const dirX = Math.abs(p.vx) > 0.6 ? Math.sign(p.vx) : Math.sign(p.facingX) || 1;
          const boosted = Math.max(Math.abs(p.vx), strip.boostSpeed);
          p.vx = dirX * boosted;
        }
      }
    }

    // Vertical physics + coyote + jump buffer
    if (p.grounded) {
      p.coyoteTimer = state.config.coyoteTimeSec;
    } else {
      p.coyoteTimer = Math.max(0, p.coyoteTimer - dt);
    }
    if (p.jumpBufferTimer > 0) {
      p.jumpBufferTimer = Math.max(0, p.jumpBufferTimer - dt);
      if (p.grounded && p.stunTimer <= 0) {
        p.vy = state.config.jumpVelocity;
        p.grounded = false;
        p.jumpBufferTimer = 0;
        events.push({ type: 'jump', playerId: p.id });
      }
    }

    p.vy -= state.config.gravity * dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.z += p.vz * dt;

    if (p.y <= 0) {
      p.y = 0;
      p.vy = 0;
      p.grounded = true;
    }

    // Trampolines (Pantai Bali)
    if (p.y <= 0.35 && p.vy <= 0.5) {
      for (const tramp of state.arena.trampolines) {
        const d = Math.hypot(p.x - tramp.x, p.z - tramp.z);
        if (d <= tramp.radius) {
          p.vy = tramp.boostY;
          p.grounded = false;
          addBurst(state, 'bounce', tramp.x, 0.25, tramp.z, '#FFE066', 0.45);
          events.push({ type: 'bounce', x: tramp.x, z: tramp.z });
          break;
        }
      }
    }

    // Bumpers (Pantai Bali giant beach balls)
    for (const bumper of state.arena.bumpers) {
      const dx = p.x - bumper.x;
      const dz = p.z - bumper.z;
      const dist = Math.hypot(dx, dz);
      const minDist = state.config.playerRadius + bumper.radius;
      if (dist < minDist && p.y < bumper.radius * 1.8) {
        const len = dist || 1;
        const nx = dx / len;
        const nz = dz / len;
        p.x = bumper.x + nx * minDist;
        p.z = bumper.z + nz * minDist;
        p.vx = nx * 8.2;
        p.vz = nz * 8.2;
        addBurst(state, 'bounce', bumper.x + nx * bumper.radius, 0.7, bumper.z + nz * bumper.radius, bumper.color, 0.4);
        events.push({ type: 'bounce', x: bumper.x, z: bumper.z });
      }
    }

    // Rotating ice pylon (Stadion Es Kutub)
    if (state.arena.rotatingPylon && p.y < 1.35) {
      const py = state.arena.rotatingPylon;
      const cos = Math.cos(state.pylonAngle);
      const sin = Math.sin(state.pylonAngle);
      const ax = py.x - cos * py.armLength;
      const az = py.z - sin * py.armLength;
      const bx = py.x + cos * py.armLength;
      const bz = py.z + sin * py.armLength;

      const hit = resolveSegmentCollision(
        p.x,
        p.z,
        state.config.playerRadius,
        ax,
        az,
        bx,
        bz,
        py.armRadius,
      );
      if (hit.hit) {
        p.x += hit.nx * hit.overlap;
        p.z += hit.nz * hit.overlap;
        p.vx = hit.nx * 7.2;
        p.vz = hit.nz * 7.2;
        events.push({ type: 'bounce', x: hit.contactX, z: hit.contactZ });
      }
    }

    // Pitch bounds for players
    const maxPX = halfW - state.config.playerRadius;
    const maxPZ = halfD - state.config.playerRadius;
    if (p.x < -maxPX) {
      p.x = -maxPX;
      p.vx = Math.abs(p.vx) * 0.3;
    } else if (p.x > maxPX) {
      p.x = maxPX;
      p.vx = -Math.abs(p.vx) * 0.3;
    }
    if (p.z < -maxPZ) {
      p.z = -maxPZ;
      p.vz = Math.abs(p.vz) * 0.3;
    } else if (p.z > maxPZ) {
      p.z = maxPZ;
      p.vz = -Math.abs(p.vz) * 0.3;
    }

    // Collect pickups
    for (let i = state.pickups.length - 1; i >= 0; i -= 1) {
      const pk = state.pickups[i]!;
      if (Math.hypot(p.x - pk.x, p.z - pk.z) <= state.config.playerRadius + 0.72) {
        state.pickups.splice(i, 1);
        p.score += 15;
        if (pk.kind === 'speed') {
          p.speedBoostTimer = state.config.speedBoostDurationSec;
          setBubble(p, '⚡ ES TEH NGEBUT!', 1.5);
        } else if (pk.kind === 'chili') {
          addSuperCharge(state, p, state.config.superGainChili);
          setBubble(p, '🔥 CABAI SUPER!', 1.5);
        } else {
          p.magnetTimer = state.config.magnetDurationSec;
          setBubble(p, '🧲 MAGNET BOLA!', 1.5);
        }
        addBurst(state, 'pickup', pk.x, 0.7, pk.z, '#FACC15', 0.55);
        events.push({ type: 'pickup', playerId: p.id, kind: pk.kind });
      }
    }

    // Update facial expressions
    if (p.stunTimer > 0) {
      p.expression = 'bonk';
    } else if (p.kickAnimTimer > 0 || p.headerAnimTimer > 0) {
      p.expression = 'kick';
    } else if (p.superCharge >= state.config.superChargeMax) {
      p.expression = 'focus';
    } else {
      p.expression = 'happy';
    }
  }

  // Player-player soft separation
  for (let i = 0; i < state.players.length; i += 1) {
    for (let j = i + 1; j < state.players.length; j += 1) {
      const a = state.players[i]!;
      const b = state.players[j]!;
      if (Math.abs(a.y - b.y) > 1.2) continue;
      const dx = b.x - a.x;
      const dz = b.z - a.z;
      const dist = Math.hypot(dx, dz);
      const minDist = state.config.playerRadius * 2;
      if (dist > 0.001 && dist < minDist) {
        const push = (minDist - dist) * 0.5;
        const nx = dx / dist;
        const nz = dz / dist;
        a.x -= nx * push;
        a.z -= nz * push;
        b.x += nx * push;
        b.z += nz * push;
      }
    }
  }

  // Step balls
  for (let bIdx = state.balls.length - 1; bIdx >= 0; bIdx -= 1) {
    const ball = state.balls[bIdx]!;
    if (ball.scored) continue;

    ball.dribbleLockTimer = Math.max(0, ball.dribbleLockTimer - dt);
    if (ball.kind !== 'fire') {
      ball.fireTrailTimer = Math.max(0, ball.fireTrailTimer - dt);
    }

    // Bomb fuse countdown
    if (ball.kind === 'bomb') {
      ball.fuseLeft -= dt;
      if (ball.fuseLeft <= 0) {
        detonateBombBall(state, ball, events);
        state.balls.splice(bIdx, 1);
        continue;
      }
    }

    // Gravity & damping
    ball.vy -= state.config.ballGravity * dt;
    const onGround = ball.y <= ball.radius + 0.06;
    const damp = onGround
      ? state.config.ballGroundDamping * state.arena.frictionMultiplier
      : state.config.ballAirDamping;
    const dampFactor = Math.max(0, 1 - damp * dt);
    ball.vx *= dampFactor;
    ball.vz *= dampFactor;

    // Speed strips affect rolling balls too
    if (ball.y <= ball.radius + 0.65) {
      for (const strip of state.arena.speedStrips) {
        if (
          Math.abs(ball.x - strip.x) <= strip.width * 0.5 &&
          Math.abs(ball.z - strip.z) <= strip.depth * 0.5
        ) {
          const dirX = Math.abs(ball.vx) > 0.5 ? Math.sign(ball.vx) : 1;
          ball.vx = dirX * Math.max(Math.abs(ball.vx), strip.boostSpeed * 1.12);
        }
      }
    }

    // Clamp max ball speed
    const hSpeed = Math.hypot(ball.vx, ball.vz);
    if (hSpeed > state.config.ballMaxSpeed) {
      const scale = state.config.ballMaxSpeed / hSpeed;
      ball.vx *= scale;
      ball.vz *= scale;
    }

    // Integrate ball
    ball.x += ball.vx * dt;
    ball.y += ball.vy * dt;
    ball.z += ball.vz * dt;

    // Accumulate rolling spin for renderer
    ball.rotZ -= (ball.vx * dt) / ball.radius;
    ball.rotX += (ball.vz * dt) / ball.radius;

    // Ground bounce
    if (ball.y < ball.radius) {
      ball.y = ball.radius;
      if (ball.vy < -1.8) {
        ball.vy = -ball.vy * state.config.ballGroundBounce;
      } else {
        ball.vy = 0;
      }
    }

    // Trampoline launch for balls (Pantai Bali)
    if (ball.y <= ball.radius + 0.55 && ball.vy <= 2.5) {
      for (const tramp of state.arena.trampolines) {
        if (Math.hypot(ball.x - tramp.x, ball.z - tramp.z) <= tramp.radius) {
          ball.vy = tramp.ballBoostY;
          addBurst(state, 'bounce', tramp.x, 0.3, tramp.z, '#FFE066', 0.45);
          events.push({ type: 'bounce', x: tramp.x, z: tramp.z });
          break;
        }
      }
    }

    // Bumpers (Pantai Bali beach balls)
    for (const bumper of state.arena.bumpers) {
      const dx = ball.x - bumper.x;
      const dz = ball.z - bumper.z;
      const dist = Math.hypot(dx, dz);
      const minDist = ball.radius + bumper.radius;
      if (dist < minDist && ball.y < bumper.radius * 2.1) {
        const len = dist || 1;
        const nx = dx / len;
        const nz = dz / len;
        ball.x = bumper.x + nx * minDist;
        ball.z = bumper.z + nz * minDist;
        const dot = ball.vx * nx + ball.vz * nz;
        if (dot < 0) {
          ball.vx -= 2 * dot * nx;
          ball.vz -= 2 * dot * nz;
        }
        const curSpd = Math.hypot(ball.vx, ball.vz);
        const targetSpd = Math.min(
          state.config.ballMaxSpeed,
          Math.max(10.5, curSpd * bumper.restitution),
        );
        const dirLen = Math.hypot(ball.vx, ball.vz) || 1;
        ball.vx = (ball.vx / dirLen) * targetSpd;
        ball.vz = (ball.vz / dirLen) * targetSpd;
        ball.vy = Math.max(ball.vy, 3.2);
        addBurst(state, 'bounce', ball.x, ball.y, ball.z, bumper.color, 0.45);
        events.push({ type: 'bounce', x: ball.x, z: ball.z });
      }
    }

    // Rotating ice pylon deflection (Stadion Es Kutub)
    if (state.arena.rotatingPylon && ball.y < 1.55) {
      const py = state.arena.rotatingPylon;
      const cos = Math.cos(state.pylonAngle);
      const sin = Math.sin(state.pylonAngle);
      const ax = py.x - cos * py.armLength;
      const az = py.z - sin * py.armLength;
      const bx = py.x + cos * py.armLength;
      const bz = py.z + sin * py.armLength;

      const hit = resolveSegmentCollision(
        ball.x,
        ball.z,
        ball.radius,
        ax,
        az,
        bx,
        bz,
        py.armRadius,
      );
      if (hit.hit) {
        ball.x += hit.nx * hit.overlap;
        ball.z += hit.nz * hit.overlap;
        const dot = ball.vx * hit.nx + ball.vz * hit.nz;
        if (dot < 0) {
          ball.vx -= 2 * dot * hit.nx;
          ball.vz -= 2 * dot * hit.nz;
        }
        // Add tangential sweep from rotation
        const rx = hit.contactX - py.x;
        const rz = hit.contactZ - py.z;
        const tangX = -rz * py.angularSpeed;
        const tangZ = rx * py.angularSpeed;
        ball.vx += hit.nx * py.deflectImpulse * 0.5 + tangX * 1.4;
        ball.vz += hit.nz * py.deflectImpulse * 0.5 + tangZ * 1.4;
        ball.vy = Math.max(ball.vy, 2.4);
        addBurst(state, 'bounce', ball.x, ball.y, ball.z, '#7DD3FC', 0.45);
        events.push({ type: 'bounce', x: ball.x, z: ball.z });
      }
    }

    // Soft magnetic dribble + player-ball body contact
    if (ball.dribbleLockTimer <= 0 && ball.y <= ball.radius + 1.1) {
      let bestDribbler: TarkamPlayer | null = null;
      let bestDist = Infinity;
      for (const p of state.players) {
        if (p.stunTimer > 0) continue;
        const magMult = p.magnetTimer > 0 ? state.config.magnetReachMultiplier : 1;
        const maxD = state.config.dribbleMagnetDist * magMult;
        const d = Math.hypot(ball.x - p.x, ball.z - p.z);
        if (d <= maxD && Math.abs(ball.y - (p.y + ball.radius)) <= 1.25 && d < bestDist) {
          bestDist = d;
          bestDribbler = p;
        }
      }

      if (bestDribbler) {
        const p = bestDribbler;
        checkAndAwardSave(state, p, ball, events);
        recordBallTouch(ball, p);
        const sweetX = p.x + p.facingX * (state.config.playerRadius + ball.radius + 0.14);
        const sweetZ = p.z + p.facingZ * (state.config.playerRadius + ball.radius + 0.14);
        const pull = state.config.dribblePullStrength * (p.magnetTimer > 0 ? 1.45 : 1);
        ball.vx += ((sweetX - ball.x) * pull + (p.vx - ball.vx) * 6.5) * dt;
        ball.vz += ((sweetZ - ball.z) * pull + (p.vz - ball.vz) * 6.5) * dt;
      }
    }

    // Hard body collision with players (prevents ball ghosting through keepers/defenders)
    for (const p of state.players) {
      if (ball.dribbleLockTimer > 0 && ball.lastTouchPlayerId === p.id) continue;
      if (ball.y > p.y + 1.65) continue;
      const dx = ball.x - p.x;
      const dz = ball.z - p.z;
      const dist = Math.hypot(dx, dz);
      const minDist = state.config.playerRadius + ball.radius;
      if (dist < minDist) {
        const len = dist || 1;
        const nx = dx / len;
        const nz = dz / len;
        checkAndAwardSave(state, p, ball, events);
        recordBallTouch(ball, p);
        ball.x = p.x + nx * minDist;
        ball.z = p.z + nz * minDist;
        const relDot = (ball.vx - p.vx) * nx + (ball.vz - p.vz) * nz;
        if (relDot < 0) {
          ball.vx -= 1.55 * relDot * nx;
          ball.vz -= 1.55 * relDot * nz;
        }
      }
    }

    // Side walls (z = ±halfD)
    const wallBounce = state.arena.wallRestitution;
    if (ball.z - ball.radius < -halfD) {
      ball.z = -halfD + ball.radius;
      ball.vz = Math.abs(ball.vz) * wallBounce;
      if (state.arena.isElectricWalls) {
        addBurst(state, 'bounce', ball.x, ball.y, -halfD, '#22D3EE', 0.4);
        events.push({ type: 'bounce', x: ball.x, z: -halfD });
      }
    } else if (ball.z + ball.radius > halfD) {
      ball.z = halfD - ball.radius;
      ball.vz = -Math.abs(ball.vz) * wallBounce;
      if (state.arena.isElectricWalls) {
        addBurst(state, 'bounce', ball.x, ball.y, halfD, '#F43F9E', 0.4);
        events.push({ type: 'bounce', x: ball.x, z: halfD });
      }
    }

    // Goal mouths & end walls (x = ±halfW)
    const inGoalWidth = Math.abs(ball.z) < state.config.goalHalfWidth - ball.radius * 0.15;
    const underCrossbar = ball.y < state.config.goalHeight - ball.radius * 0.15;

    if (ball.x - ball.radius < -halfW) {
      if (inGoalWidth && underCrossbar) {
        if (ball.x < -halfW - ball.radius * 0.35) {
          handleGoalScored(state, ball, 'blue', events);
          if (state.goalCelebrationTimer > 0) break;
        }
      } else {
        ball.x = -halfW + ball.radius;
        ball.vx = Math.abs(ball.vx) * wallBounce;
        if (state.arena.isElectricWalls) {
          addBurst(state, 'bounce', -halfW, ball.y, ball.z, '#38BDF8', 0.35);
          events.push({ type: 'bounce', x: -halfW, z: ball.z });
        }
      }
    } else if (ball.x + ball.radius > halfW) {
      if (inGoalWidth && underCrossbar) {
        if (ball.x > halfW + ball.radius * 0.35) {
          handleGoalScored(state, ball, 'red', events);
          if (state.goalCelebrationTimer > 0) break;
        }
      } else {
        ball.x = halfW - ball.radius;
        ball.vx = -Math.abs(ball.vx) * wallBounce;
        if (state.arena.isElectricWalls) {
          addBurst(state, 'bounce', halfW, ball.y, ball.z, '#38BDF8', 0.35);
          events.push({ type: 'bounce', x: halfW, z: ball.z });
        }
      }
    }
  }
}

export function getWinnerTeam(state: TarkamBolaState): TarkamTeam | 'draw' {
  if (state.redScore > state.blueScore) return 'red';
  if (state.blueScore > state.redScore) return 'blue';
  return 'draw';
}

export function computeTarkamResults(state: TarkamBolaState): GameResult[] {
  const winnerTeam = getWinnerTeam(state);

  const sorted = [...state.players].sort((a, b) => {
    if (winnerTeam !== 'draw') {
      const aWin = a.team === winnerTeam ? 1 : 0;
      const bWin = b.team === winnerTeam ? 1 : 0;
      if (aWin !== bWin) return bWin - aWin;
    }
    if (b.score !== a.score) return b.score - a.score;
    if (b.goals !== a.goals) return b.goals - a.goals;
    if (b.saves !== a.saves) return b.saves - a.saves;
    return b.tackles - a.tackles;
  });

  return sorted.map((p, idx) => ({
    playerId: p.id,
    name: p.name,
    avatar: p.avatar,
    color: p.color,
    score: Math.round(p.score),
    rank: idx + 1,
  }));
}

export function buildTarkamSummary(state: TarkamBolaState): TarkamMatchSummary {
  const modeDef = TARKAM_MODES.find((m) => m.id === state.mode) ?? TARKAM_MODES[0]!;
  const winnerTeam = getWinnerTeam(state);
  const awards: TarkamAwardEntry[] = [];

  if (state.players.length > 0) {
    const topScorer = [...state.players].sort((a, b) => b.goals - a.goals || b.score - a.score)[0]!;
    if (topScorer.goals > 0) {
      awards.push({
        title: 'Top Skor Tarkam',
        emoji: '👑',
        playerName: topScorer.name,
        detail: `${topScorer.goals} gol (${topScorer.assists} assist)`,
      });
    }

    const topSaver = [...state.players].sort((a, b) => b.saves - a.saves)[0]!;
    if (topSaver.saves > 0) {
      awards.push({
        title: 'Tembok Besi',
        emoji: '🧤',
        playerName: topSaver.name,
        detail: `${topSaver.saves} penyelamatan krusial`,
      });
    }

    const topSuper = [...state.players].sort((a, b) => b.superKicks - a.superKicks)[0]!;
    if (topSuper.superKicks > 0) {
      awards.push({
        title: 'Raja Tendangan Api',
        emoji: '🔥',
        playerName: topSuper.name,
        detail: `${topSuper.superKicks} Tendangan Api`,
      });
    }

    const topTackle = [...state.players].sort((a, b) => b.tackles - a.tackles)[0]!;
    if (topTackle.tackles > 0) {
      awards.push({
        title: 'Preman Lapangan',
        emoji: '💥',
        playerName: topTackle.name,
        detail: `${topTackle.tackles} tekel bersih`,
      });
    }

    if (awards.length === 0) {
      const mvp = [...state.players].sort((a, b) => b.score - a.score)[0]!;
      awards.push({
        title: 'Bintang Lapangan',
        emoji: '⭐',
        playerName: mvp.name,
        detail: `${Math.round(mvp.score)} poin aksi`,
      });
    }
  }

  return {
    arenaName: state.arena.name,
    arenaEmoji: state.arena.emoji,
    modeLabel: `${modeDef.emoji} ${modeDef.label}`,
    redScore: state.redScore,
    blueScore: state.blueScore,
    winnerTeam,
    isGoldenGoal: state.isGoldenGoal,
    totalGoals: state.totalGoals,
    totalSuperKicks: state.totalSuperKicks,
    totalTackles: state.totalTackles,
    awards: awards.slice(0, 4),
  };
}
