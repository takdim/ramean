import type { AvatarId, GameResult, PlayerPublic } from '@ramean/shared';
import { createSeededRng } from '../_shared/prng';
import {
  LOMBA_17_CONFIG,
  type Lomba17Config,
  type LombaModeId,
  type LombaStageId,
} from './config';
import {
  getLombaStage,
  getTournamentStageOrder,
  type LombaStageDef,
  type PlatformDef,
} from './levels';

export const FIXED_DT = 1 / 60;

export type LombaExpression =
  | 'happy'
  | 'focus'
  | 'panic'
  | 'dive'
  | 'bonk'
  | 'victory';

export type LombaActionMode = 'jump' | 'dive' | 'air';
export type LombaSecondaryMode = 'shove' | 'sprint' | 'cooldown';

export interface RuntimePlatform {
  def: PlatformDef;
  x: number;
  y: number;
  z: number;
  prevX: number;
  prevY: number;
  prevZ: number;
  vx: number;
  vy: number;
  vz: number;
  /** For glass tiles */
  isRealGlass: boolean;
  /** Broken / fallen out */
  broken: boolean;
  /** Countdown before crumble tile drops or respawns */
  crumbleState: 'solid' | 'shaking' | 'gone';
  crumbleTimer: number;
  /** Visual wobble / bounce compression */
  bounceAnim: number;
}

export interface RuntimeGateDoor {
  id: string;
  rowId: string;
  x: number;
  y: number;
  z: number;
  w: number;
  h: number;
  breakable: boolean;
  broken: boolean;
  breakAnim: number;
}

export interface RuntimeBoulder {
  id: number;
  spawnerId: string;
  x: number;
  y: number;
  z: number;
  vx: number;
  vz: number;
  radius: number;
  despawnZ: number;
  spinAngle: number;
}

export interface RuntimePickup {
  id: string;
  kind: 'star' | 'jamu';
  x: number;
  y: number;
  z: number;
  collected: boolean;
  respawnTimer: number;
}

export interface LombaPlayer {
  id: string;
  name: string;
  avatar: AvatarId;
  color: string;
  slotIndex: number;
  isBot: boolean;
  // 3D position & velocity (x=right, y=up, z=forward 0..courseLength)
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  facingX: number;
  facingZ: number;
  // Inputs
  stickX: number;
  stickY: number;
  // Movement & action state
  grounded: boolean;
  coyoteTimer: number;
  jumpBufferTimer: number;
  hasAirDived: boolean;
  diving: boolean;
  diveTimer: number;
  diveRecoveryTimer: number;
  shoveCooldown: number;
  shoveAnimTimer: number;
  stunTimer: number;
  invulnTimer: number;
  jamuTimer: number;
  onMud: boolean;
  inWindX: number;
  // Checkpoint & finish
  checkpointIndex: number;
  respawnX: number;
  respawnY: number;
  respawnZ: number;
  finishedRound: boolean;
  finishOrder: number;
  finishTimeSec: number | null;
  // Scoring & stats across all rounds
  score: number;
  roundScore: number;
  starsCollected: number;
  shovesLanded: number;
  fallsCount: number;
  doorsBroken: number;
  roundWins: number;
  crownsGrabbed: number;
  bestProgressPct: number;
  // Visual expression & bubble
  expression: LombaExpression;
  expressionTimer: number;
  bubbleText: string | null;
  bubbleTimer: number;
  runCycle: number;
  squashY: number;
  // Bot helper
  botLaneTargetX: number;
  botDecisionTimer: number;
}

export type LombaSimEvent =
  | { type: 'jump'; playerId: string }
  | { type: 'dive'; playerId: string }
  | { type: 'shove'; playerId: string; hitCount: number }
  | { type: 'sprint'; playerId: string }
  | { type: 'bonk'; playerId: string; x: number; y: number; z: number }
  | { type: 'trampoline'; playerId: string; x: number; y: number; z: number }
  | { type: 'glass_break'; playerId: string; x: number; y: number; z: number }
  | { type: 'door_break'; playerId: string; x: number; y: number; z: number }
  | { type: 'door_bump'; playerId: string; x: number; y: number; z: number }
  | { type: 'crumble_drop'; x: number; y: number; z: number }
  | { type: 'checkpoint'; playerId: string; index: number }
  | { type: 'fall'; playerId: string; x: number; z: number }
  | { type: 'pickup_star'; playerId: string; x: number; y: number; z: number }
  | { type: 'pickup_jamu'; playerId: string; x: number; y: number; z: number }
  | { type: 'player_finish'; playerId: string; rank: number; crown: boolean }
  | { type: 'round_complete'; roundIndex: number; stageName: string };

export interface LombaAwardEntry {
  emoji: string;
  title: string;
  playerName: string;
  detail: string;
}

export interface LombaMatchSummary {
  mode: LombaModeId;
  stagesPlayed: Array<{ id: LombaStageId; name: string; emoji: string }>;
  totalShoves: number;
  totalFalls: number;
  totalStars: number;
  totalDoorsBroken: number;
  crownWinnerName: string | null;
  durationSec: number;
  awards: LombaAwardEntry[];
}

export interface Lomba17State {
  mode: LombaModeId;
  stageQueue: LombaStageId[];
  roundIndex: number;
  totalRounds: number;
  stage: LombaStageDef;
  config: Lomba17Config;
  seed: number;
  rng: () => number;
  elapsedMatchSec: number;
  roundElapsedSec: number;
  roundTimeLeft: number;
  graceTimer: number | null;
  roundComplete: boolean;
  roundIntermissionLeft: number;
  finished: boolean;
  crownTakenBy: string | null;
  players: LombaPlayer[];
  platforms: RuntimePlatform[];
  doors: RuntimeGateDoor[];
  boulders: RuntimeBoulder[];
  boulderTimers: number[];
  nextBoulderId: number;
  pickups: RuntimePickup[];
  leaderZ: number;
  /** Feed of transient impact bursts for 3D particle renderer */
  recentBursts: Array<{
    id: number;
    kind: 'shove' | 'bonk' | 'glass' | 'door' | 'splash' | 'star' | 'finish' | 'trampoline';
    x: number;
    y: number;
    z: number;
    color: string;
    age: number;
  }>;
  nextBurstId: number;
  bannerText: string | null;
  bannerTimer: number;
}

function setBubble(p: LombaPlayer, text: string, duration = 1.6): void {
  p.bubbleText = text;
  p.bubbleTimer = duration;
}

function setExpression(p: LombaPlayer, expr: LombaExpression, duration = 0.7): void {
  p.expression = expr;
  p.expressionTimer = duration;
}

function addBurst(
  state: Lomba17State,
  kind: Lomba17State['recentBursts'][number]['kind'],
  x: number,
  y: number,
  z: number,
  color: string,
): void {
  state.recentBursts.push({
    id: state.nextBurstId++,
    kind,
    x,
    y,
    z,
    color,
    age: 0,
  });
  if (state.recentBursts.length > 36) {
    state.recentBursts.shift();
  }
}

function buildRoundEntities(
  stage: LombaStageDef,
  rng: () => number,
): {
  platforms: RuntimePlatform[];
  doors: RuntimeGateDoor[];
  pickups: RuntimePickup[];
  boulderTimers: number[];
} {
  // Determine sturdy glass panels per row: guarantee 1 or 2 real panels per row (out of 3)
  const glassRows = new Map<number, PlatformDef[]>();
  for (const plat of stage.platforms) {
    if (plat.kind === 'glass' && typeof plat.glassRow === 'number') {
      const list = glassRows.get(plat.glassRow) ?? [];
      list.push(plat);
      glassRows.set(plat.glassRow, list);
    }
  }
  const realGlassIds = new Set<string>();
  for (const [, rowPlats] of glassRows) {
    // Pick 1 fake tile and 2 real tiles (or 1 real on row 2 for extra suspense)
    const shuffled = [...rowPlats].sort(() => rng() - 0.5);
    const sturdyCount = rowPlats.length >= 3 ? (rng() < 0.65 ? 2 : 1) : 1;
    for (let i = 0; i < sturdyCount; i++) {
      const picked = shuffled[i];
      if (picked) realGlassIds.add(picked.id);
    }
  }

  const platforms: RuntimePlatform[] = stage.platforms.map((def) => ({
    def,
    x: def.x,
    y: def.y,
    z: def.z,
    prevX: def.x,
    prevY: def.y,
    prevZ: def.z,
    vx: 0,
    vy: 0,
    vz: 0,
    isRealGlass: def.kind === 'glass' ? realGlassIds.has(def.id) : true,
    broken: false,
    crumbleState: 'solid',
    crumbleTimer: 0,
    bounceAnim: 0,
  }));

  // For each gate row: 2 breakable doors, 1 locked solid door!
  const doors: RuntimeGateDoor[] = [];
  for (const row of stage.gateRows) {
    const lockedIdx = Math.floor(rng() * row.doors.length);
    row.doors.forEach((d, idx) => {
      doors.push({
        id: d.id,
        rowId: row.id,
        x: d.x,
        y: row.y,
        z: row.z,
        w: d.w,
        h: d.h,
        breakable: idx !== lockedIdx,
        broken: false,
        breakAnim: 0,
      });
    });
  }

  const pickups: RuntimePickup[] = stage.pickups.map((pk) => ({
    ...pk,
    collected: false,
    respawnTimer: 0,
  }));

  const boulderTimers = stage.boulderSpawners.map((s) => s.initialDelaySec);

  return { platforms, doors, pickups, boulderTimers };
}

function resetPlayersForRound(state: Lomba17State): void {
  const count = state.players.length;
  state.players.forEach((p, idx) => {
    const cols = Math.min(4, count);
    const row = Math.floor(idx / cols);
    const col = idx % cols;
    const rowCols = row === 0 ? Math.min(cols, count) : count - cols;
    const spacingX = 2.3;
    const startX = (col - (rowCols - 1) / 2) * spacingX;
    const startZ = 2.6 - row * 2.1;

    p.x = startX;
    p.y = 0.05;
    p.z = startZ;
    p.vx = 0;
    p.vy = 0;
    p.vz = 0;
    p.facingX = 0;
    p.facingZ = 1;
    p.grounded = true;
    p.coyoteTimer = state.config.coyoteTimeSec;
    p.jumpBufferTimer = 0;
    p.hasAirDived = false;
    p.diving = false;
    p.diveTimer = 0;
    p.diveRecoveryTimer = 0;
    p.shoveCooldown = 0;
    p.shoveAnimTimer = 0;
    p.stunTimer = 0;
    p.invulnTimer = 0.6;
    p.jamuTimer = 0;
    p.onMud = false;
    p.inWindX = 0;
    p.checkpointIndex = -1;
    p.respawnX = startX;
    p.respawnY = 1.4;
    p.respawnZ = startZ;
    p.finishedRound = false;
    p.finishOrder = 0;
    p.finishTimeSec = null;
    p.roundScore = 0;
    p.expression = 'happy';
    p.expressionTimer = 0;
    p.bubbleText = state.roundIndex === 0 ? 'MERDEKA!' : 'GAS POL!';
    p.bubbleTimer = 1.4;
    p.squashY = 1;
    p.botLaneTargetX = startX;
    p.botDecisionTimer = 0.2 + idx * 0.1;
  });
}

export function createLomba17State(
  players: PlayerPublic[],
  options: {
    stageId?: LombaStageId;
    mode?: LombaModeId;
    seed?: number;
    config?: Partial<Lomba17Config>;
  } = {},
): Lomba17State {
  const mode: LombaModeId = options.mode ?? 'turnamen';
  const initialStageId: LombaStageId = options.stageId ?? 'kampung';
  const stageQueue: LombaStageId[] =
    mode === 'turnamen' ? getTournamentStageOrder(initialStageId) : [initialStageId];
  const stage = getLombaStage(stageQueue[0] ?? 'kampung');
  const config: Lomba17Config = { ...LOMBA_17_CONFIG, ...(options.config ?? {}) };
  const seed = options.seed ?? 17081945;
  const rng = createSeededRng(seed).next;

  const entities = buildRoundEntities(stage, rng);

  const simPlayers: LombaPlayer[] = players.map((p, idx) => ({
    id: p.id,
    name: p.name,
    avatar: p.avatar,
    color: p.color,
    slotIndex: idx,
    isBot: Boolean(p.isBot),
    x: 0,
    y: 0,
    z: 0,
    vx: 0,
    vy: 0,
    vz: 0,
    facingX: 0,
    facingZ: 1,
    stickX: 0,
    stickY: 0,
    grounded: true,
    coyoteTimer: config.coyoteTimeSec,
    jumpBufferTimer: 0,
    hasAirDived: false,
    diving: false,
    diveTimer: 0,
    diveRecoveryTimer: 0,
    shoveCooldown: 0,
    shoveAnimTimer: 0,
    stunTimer: 0,
    invulnTimer: 0.6,
    jamuTimer: 0,
    onMud: false,
    inWindX: 0,
    checkpointIndex: -1,
    respawnX: 0,
    respawnY: 1.4,
    respawnZ: 2,
    finishedRound: false,
    finishOrder: 0,
    finishTimeSec: null,
    score: 0,
    roundScore: 0,
    starsCollected: 0,
    shovesLanded: 0,
    fallsCount: 0,
    doorsBroken: 0,
    roundWins: 0,
    crownsGrabbed: 0,
    bestProgressPct: 0,
    expression: 'happy',
    expressionTimer: 0,
    bubbleText: null,
    bubbleTimer: 0,
    runCycle: idx * 0.9,
    squashY: 1,
    botLaneTargetX: 0,
    botDecisionTimer: 0,
  }));

  const state: Lomba17State = {
    mode,
    stageQueue,
    roundIndex: 0,
    totalRounds: stageQueue.length,
    stage,
    config,
    seed,
    rng,
    elapsedMatchSec: 0,
    roundElapsedSec: 0,
    roundTimeLeft: config.maxRoundDurationSec,
    graceTimer: null,
    roundComplete: false,
    roundIntermissionLeft: 0,
    finished: false,
    crownTakenBy: null,
    players: simPlayers,
    platforms: entities.platforms,
    doors: entities.doors,
    boulders: [],
    boulderTimers: entities.boulderTimers,
    nextBoulderId: 1,
    pickups: entities.pickups,
    leaderZ: 2,
    recentBursts: [],
    nextBurstId: 1,
    bannerText: `BABAK 1/${stageQueue.length} · ${stage.emoji} ${stage.name.toUpperCase()}`,
    bannerTimer: 2.8,
  };

  resetPlayersForRound(state);
  return state;
}

export function advanceToNextRound(state: Lomba17State): boolean {
  if (state.roundIndex + 1 >= state.totalRounds) {
    state.finished = true;
    return false;
  }
  state.roundIndex += 1;
  state.stage = getLombaStage(state.stageQueue[state.roundIndex] ?? 'mahkota');
  const entities = buildRoundEntities(state.stage, state.rng);
  state.platforms = entities.platforms;
  state.doors = entities.doors;
  state.pickups = entities.pickups;
  state.boulders = [];
  state.boulderTimers = entities.boulderTimers;
  state.roundElapsedSec = 0;
  state.roundTimeLeft = state.config.maxRoundDurationSec;
  state.graceTimer = null;
  state.roundComplete = false;
  state.roundIntermissionLeft = 0;
  state.crownTakenBy = null;
  state.leaderZ = 2;
  state.bannerText = `BABAK ${state.roundIndex + 1}/${state.totalRounds} · ${state.stage.emoji} ${state.stage.name.toUpperCase()}`;
  state.bannerTimer = 2.8;
  resetPlayersForRound(state);
  return true;
}

export function setLombaPlayerStick(
  state: Lomba17State,
  playerId: string,
  x: number,
  y: number,
): void {
  const player = state.players.find((p) => p.id === playerId);
  if (!player) return;
  const mag = Math.hypot(x, y);
  if (mag < 0.12) {
    player.stickX = 0;
    player.stickY = 0;
    return;
  }
  const scale = mag > 1 ? 1 / mag : 1;
  player.stickX = x * scale;
  player.stickY = y * scale;
}

export function getLombaPrimaryMode(p: LombaPlayer): LombaActionMode {
  if (p.grounded || p.coyoteTimer > 0) return 'jump';
  if (!p.hasAirDived) return 'dive';
  return 'air';
}

export function getLombaSecondaryMode(
  state: Lomba17State,
  p: LombaPlayer,
): LombaSecondaryMode {
  if (p.shoveCooldown > 0.02) return 'cooldown';
  for (const other of state.players) {
    if (other.id === p.id || other.finishedRound) continue;
    const dist = Math.hypot(other.x - p.x, other.z - p.z);
    if (dist <= state.config.shoveRange + 0.55 && Math.abs(other.y - p.y) < 1.6) {
      return 'shove';
    }
  }
  return 'sprint';
}

export function triggerLombaJumpOrDive(
  state: Lomba17State,
  playerId: string,
  events: LombaSimEvent[],
): void {
  const p = state.players.find((pl) => pl.id === playerId);
  if (!p || p.finishedRound || state.roundComplete || state.finished) return;
  if (p.stunTimer > 0) return;

  // Ground jump (with coyote time)
  if (p.grounded || p.coyoteTimer > 0) {
    p.vy = state.config.jumpVelocity;
    p.grounded = false;
    p.coyoteTimer = 0;
    p.jumpBufferTimer = 0;
    p.squashY = 1.32;
    setExpression(p, 'focus', 0.45);
    events.push({ type: 'jump', playerId: p.id });
    return;
  }

  // Mid-air Dive!
  if (!p.hasAirDived && !p.diving) {
    p.hasAirDived = true;
    p.diving = true;
    p.diveTimer = 0.42;
    // Direction: stick if pressed, else facing
    let dirX = p.stickX;
    let dirZ = -p.stickY;
    const mag = Math.hypot(dirX, dirZ);
    if (mag > 0.15) {
      dirX /= mag;
      dirZ /= mag;
    } else {
      dirX = p.facingX;
      dirZ = p.facingZ;
    }
    p.facingX = dirX;
    p.facingZ = dirZ;
    p.vx = dirX * state.config.diveForwardSpeed;
    p.vz = dirZ * state.config.diveForwardSpeed;
    p.vy = Math.max(p.vy, state.config.diveUpVelocity);
    setExpression(p, 'dive', 0.65);
    setBubble(p, 'TERJANG!', 0.9);
    events.push({ type: 'dive', playerId: p.id });
    return;
  }

  // Otherwise buffer a jump for clean landing
  p.jumpBufferTimer = state.config.jumpBufferSec;
}

export function triggerLombaShoveOrSprint(
  state: Lomba17State,
  playerId: string,
  events: LombaSimEvent[],
): void {
  const p = state.players.find((pl) => pl.id === playerId);
  if (!p || p.finishedRound || state.roundComplete || state.finished) return;
  if (p.stunTimer > 0 || p.shoveCooldown > 0) return;

  p.shoveCooldown = state.config.shoveCooldownSec;
  p.shoveAnimTimer = 0.28;

  // Check if any opponents are within shove radius
  let hitCount = 0;
  for (const other of state.players) {
    if (other.id === p.id || other.finishedRound || other.invulnTimer > 0) continue;
    const dx = other.x - p.x;
    const dz = other.z - p.z;
    const dist = Math.hypot(dx, dz);
    if (dist <= state.config.shoveRange && Math.abs(other.y - p.y) <= 1.6) {
      const nx = dist > 0.01 ? dx / dist : p.facingX;
      const nz = dist > 0.01 ? dz / dist : p.facingZ;
      other.vx = nx * state.config.shoveImpulse;
      other.vz = nz * state.config.shoveImpulse;
      other.vy = Math.max(other.vy, state.config.shoveUpImpulse);
      other.grounded = false;
      other.stunTimer = Math.max(other.stunTimer, state.config.stunDurationSec * 0.85);
      setExpression(other, 'bonk', 0.85);
      setBubble(other, 'EH DORONG!', 1.25);
      hitCount += 1;
      p.shovesLanded += 1;
      p.score += state.config.shovePoints;
      p.roundScore += state.config.shovePoints;
      addBurst(state, 'shove', (p.x + other.x) * 0.5, p.y + 0.7, (p.z + other.z) * 0.5, p.color);
    }
  }

  if (hitCount > 0) {
    setExpression(p, 'happy', 0.65);
    setBubble(p, 'MINGGIR!', 1.0);
    events.push({ type: 'shove', playerId: p.id, hitCount });
    return;
  }

  // Otherwise forward Dash Sprint! (Also breaks breakable doors cleanly!)
  let dirX = p.stickX;
  let dirZ = -p.stickY;
  const mag = Math.hypot(dirX, dirZ);
  if (mag > 0.15) {
    dirX /= mag;
    dirZ /= mag;
  } else {
    dirX = p.facingX;
    dirZ = p.facingZ;
  }
  p.vx += dirX * state.config.dashImpulse;
  p.vz += dirZ * state.config.dashImpulse;
  p.squashY = 0.82;
  addBurst(state, 'shove', p.x, p.y + 0.5, p.z, '#FFD60A');
  events.push({ type: 'sprint', playerId: p.id });
}

function updateBots(state: Lomba17State, dt: number, events: LombaSimEvent[]): void {
  for (const p of state.players) {
    if (!p.isBot || p.finishedRound) continue;
    p.botDecisionTimer -= dt;
    if (p.botDecisionTimer <= 0) {
      p.botDecisionTimer = 0.25 + state.rng() * 0.28;
      // Pick safe platform slightly ahead
      const ahead = state.platforms.filter(
        (pl) =>
          !pl.broken &&
          pl.crumbleState !== 'gone' &&
          pl.z + pl.def.d * 0.5 > p.z + 0.5 &&
          pl.z - pl.def.d * 0.5 < p.z + 10,
      );
      if (ahead.length > 0) {
        const preferred =
          ahead.find((pl) => pl.def.kind === 'boost' || pl.def.kind === 'trampoline') ??
          ahead.find((pl) => pl.def.kind === 'glass' && pl.isRealGlass) ??
          ahead[0];
        if (preferred) {
          p.botLaneTargetX =
            preferred.x + (state.rng() - 0.5) * Math.min(2.0, preferred.def.w * 0.45);
        }
      } else {
        p.botLaneTargetX = 0;
      }
    }

    const dx = p.botLaneTargetX - p.x;
    p.stickX = Math.max(-1, Math.min(1, dx * 0.55));
    p.stickY = -0.95; // Move forward (+Z)

    // Jump when approaching gap or spinner
    let shouldJump = false;
    for (const sp of state.stage.spinners) {
      if (Math.hypot(p.x - sp.x, p.z - sp.z) < sp.radius + 0.5 && Math.abs(p.y - sp.y) < 1.2) {
        shouldJump = true;
      }
    }
    for (const b of state.boulders) {
      if (Math.abs(b.x - p.x) < b.radius + 0.7 && b.z > p.z && b.z - p.z < 3.6) {
        shouldJump = true;
      }
    }
    if (shouldJump && p.grounded) {
      triggerLombaJumpOrDive(state, p.id, events);
    }
  }
}

function updatePlatformsAndHazards(
  state: Lomba17State,
  dt: number,
  events: LombaSimEvent[],
): void {
  const t = state.roundElapsedSec;

  // 1. Moving platforms, crumbling tiles, and trampoline bounce decay
  for (const plat of state.platforms) {
    plat.prevX = plat.x;
    plat.prevY = plat.y;
    plat.prevZ = plat.z;

    if (plat.def.kind === 'moving' && plat.def.moveAxis && plat.def.moveAmp && plat.def.moveSpeed) {
      const offset = Math.sin(t * plat.def.moveSpeed + (plat.def.movePhase ?? 0)) * plat.def.moveAmp;
      if (plat.def.moveAxis === 'x') plat.x = plat.def.x + offset;
      else if (plat.def.moveAxis === 'y') plat.y = plat.def.y + offset;
      else if (plat.def.moveAxis === 'z') plat.z = plat.def.z + offset;
    }

    plat.vx = (plat.x - plat.prevX) / Math.max(1e-5, dt);
    plat.vy = (plat.y - plat.prevY) / Math.max(1e-5, dt);
    plat.vz = (plat.z - plat.prevZ) / Math.max(1e-5, dt);

    if (plat.bounceAnim > 0) {
      plat.bounceAnim = Math.max(0, plat.bounceAnim - dt * 4.2);
    }

    if (plat.def.kind === 'crumble') {
      if (plat.crumbleState === 'shaking') {
        plat.crumbleTimer -= dt;
        if (plat.crumbleTimer <= 0) {
          plat.crumbleState = 'gone';
          plat.crumbleTimer = 3.6; // Respawn after 3.6s so trailing players can pass
          events.push({ type: 'crumble_drop', x: plat.x, y: plat.y, z: plat.z });
        }
      } else if (plat.crumbleState === 'gone') {
        plat.crumbleTimer -= dt;
        if (plat.crumbleTimer <= 0) {
          plat.crumbleState = 'solid';
          plat.crumbleTimer = 0;
        }
      }
    }
  }

  // 2. Door break animation
  for (const door of state.doors) {
    if (door.broken && door.breakAnim < 1) {
      door.breakAnim = Math.min(1, door.breakAnim + dt * 3.8);
    }
  }

  // 3. Rolling boulders
  state.stage.boulderSpawners.forEach((sp, idx) => {
    const nextTimer = (state.boulderTimers[idx] ?? 0) - dt;
    state.boulderTimers[idx] = nextTimer;
    if (nextTimer <= 0) {
      state.boulderTimers[idx] = sp.intervalSec;
      state.boulders.push({
        id: state.nextBoulderId++,
        spawnerId: sp.id,
        x: sp.x + (state.rng() - 0.5) * 0.8,
        y: sp.y,
        z: sp.z,
        vx: sp.vx,
        vz: sp.vz,
        radius: sp.radius,
        despawnZ: sp.despawnZ,
        spinAngle: 0,
      });
    }
  });

  for (let i = state.boulders.length - 1; i >= 0; i--) {
    const b = state.boulders[i];
    if (!b) continue;
    b.x += b.vx * dt;
    b.z += b.vz * dt;
    b.spinAngle += (Math.hypot(b.vx, b.vz) * dt) / Math.max(0.3, b.radius);
    if (b.z < b.despawnZ) {
      state.boulders.splice(i, 1);
    }
  }

  // 4. Pickups respawn
  for (const pk of state.pickups) {
    if (pk.collected && pk.kind === 'jamu') {
      pk.respawnTimer -= dt;
      if (pk.respawnTimer <= 0) {
        pk.collected = false;
      }
    }
  }

  // 5. Particle burst aging
  for (let i = state.recentBursts.length - 1; i >= 0; i--) {
    const burst = state.recentBursts[i];
    if (!burst) continue;
    burst.age += dt;
    if (burst.age > 0.75) {
      state.recentBursts.splice(i, 1);
    }
  }
}

function respawnPlayer(state: Lomba17State, p: LombaPlayer, events: LombaSimEvent[]): void {
  p.fallsCount += 1;
  events.push({ type: 'fall', playerId: p.id, x: p.x, z: p.z });
  addBurst(state, 'splash', p.x, state.stage.fallLimitY + 1.5, p.z, '#4CC9F0');

  p.x = p.respawnX + (state.rng() - 0.5) * 1.4;
  p.y = p.respawnY + 0.8;
  p.z = p.respawnZ;
  p.vx = 0;
  p.vy = 0;
  p.vz = 0;
  p.grounded = false;
  p.diving = false;
  p.hasAirDived = false;
  p.diveRecoveryTimer = 0;
  p.stunTimer = 0.25;
  p.invulnTimer = state.config.invulnRespawnSec;
  setExpression(p, 'panic', 1.1);
  setBubble(p, 'BYURRR!', 1.2);
}

function awardFinish(
  state: Lomba17State,
  p: LombaPlayer,
  grabbedCrown: boolean,
  events: LombaSimEvent[],
): void {
  if (p.finishedRound) return;
  const alreadyFinished = state.players.filter((pl) => pl.finishedRound).length;
  const rank = alreadyFinished + 1;
  p.finishedRound = true;
  p.finishOrder = rank;
  p.finishTimeSec = state.roundElapsedSec;
  p.vx *= 0.2;
  p.vz *= 0.2;

  const basePts = Math.max(120, 420 - (rank - 1) * 55);
  let bonus = 0;
  if (rank === 1) {
    p.roundWins += 1;
    bonus += 60;
  }
  if (grabbedCrown && !state.crownTakenBy) {
    state.crownTakenBy = p.id;
    p.crownsGrabbed += 1;
    bonus += state.config.crownBonusPoints;
  }

  p.score += basePts + bonus;
  p.roundScore += basePts + bonus;
  p.bestProgressPct = 100;
  setExpression(p, 'victory', 4.0);
  setBubble(p, grabbedCrown ? '👑 MAHKOTA!' : rank === 1 ? '🥇 JUARA!' : 'YES FINIS!', 2.4);
  addBurst(state, 'finish', p.x, p.y + 1.1, p.z, '#FFD60A');
  events.push({ type: 'player_finish', playerId: p.id, rank, crown: grabbedCrown });

  // Start grace timer once first player finishes
  if (state.graceTimer === null) {
    state.graceTimer = state.config.graceAfterFirstFinishSec;
    state.bannerText = grabbedCrown
      ? `👑 ${p.name.toUpperCase()} MEREBUT MAHKOTA EMAS!`
      : `🏁 ${p.name.toUpperCase()} FINIS #1! Sisa ${Math.ceil(state.graceTimer)}d!`;
    state.bannerTimer = 2.6;
  }
}

function stepPlayers(state: Lomba17State, dt: number, events: LombaSimEvent[]): void {
  const cfg = state.config;
  const t = state.roundElapsedSec;

  for (const p of state.players) {
    if (p.bubbleTimer > 0) {
      p.bubbleTimer = Math.max(0, p.bubbleTimer - dt);
      if (p.bubbleTimer <= 0) p.bubbleText = null;
    }
    if (p.expressionTimer > 0) {
      p.expressionTimer = Math.max(0, p.expressionTimer - dt);
      if (p.expressionTimer <= 0 && !p.finishedRound) {
        p.expression = 'happy';
      }
    }
    if (p.shoveCooldown > 0) p.shoveCooldown = Math.max(0, p.shoveCooldown - dt);
    if (p.shoveAnimTimer > 0) p.shoveAnimTimer = Math.max(0, p.shoveAnimTimer - dt);
    if (p.stunTimer > 0) p.stunTimer = Math.max(0, p.stunTimer - dt);
    if (p.invulnTimer > 0) p.invulnTimer = Math.max(0, p.invulnTimer - dt);
    if (p.jamuTimer > 0) p.jamuTimer = Math.max(0, p.jamuTimer - dt);
    if (p.diveRecoveryTimer > 0) p.diveRecoveryTimer = Math.max(0, p.diveRecoveryTimer - dt);
    if (p.jumpBufferTimer > 0) p.jumpBufferTimer = Math.max(0, p.jumpBufferTimer - dt);

    // Squash & stretch springs back to 1
    p.squashY += (1 - p.squashY) * Math.min(1, dt * 12);

    if (p.finishedRound) {
      // Celebratory idle bounce on finish podium
      p.runCycle += dt * 7;
      continue;
    }

    // Wind zone check
    p.inWindX = 0;
    for (const wz of state.stage.windZones) {
      if (
        Math.abs(p.x - wz.x) <= wz.w * 0.5 &&
        Math.abs(p.z - wz.z) <= wz.d * 0.5 &&
        p.y >= wz.y - wz.h * 0.5 &&
        p.y <= wz.y + wz.h * 0.5
      ) {
        p.inWindX += wz.forceX;
        p.vx += wz.forceX * dt;
        p.vz += wz.forceZ * dt;
      }
    }

    // Movement input (stickX = right, -stickY = forward +Z)
    const canSteer = p.stunTimer <= 0 && p.diveRecoveryTimer <= 0;
    const desiredDirX = canSteer ? p.stickX : 0;
    const desiredDirZ = canSteer ? -p.stickY : 0;
    const stickMag = Math.hypot(desiredDirX, desiredDirZ);

    if (stickMag > 0.14) {
      p.facingX = desiredDirX / stickMag;
      p.facingZ = desiredDirZ / stickMag;
    }

    const mudMult = p.onMud ? 0.56 : 1.0;
    const jamuMult = p.jamuTimer > 0 ? cfg.jamuSpeedMultiplier : 1.0;
    const maxSpeed = cfg.moveSpeed * mudMult * jamuMult;

    if (p.diving) {
      p.diveTimer -= dt;
      if (p.diveTimer <= 0) {
        p.diving = false;
      }
    } else if (canSteer) {
      const accel = p.grounded ? cfg.groundAccel : cfg.groundAccel * cfg.airControlFactor;
      const targetVx = desiredDirX * maxSpeed;
      const targetVz = desiredDirZ * maxSpeed;

      if (stickMag > 0.12) {
        // Accelerate smoothly toward desired velocity without clobbering burst impulses immediately
        p.vx += (targetVx - p.vx) * Math.min(1, (accel / maxSpeed) * dt);
        p.vz += (targetVz - p.vz) * Math.min(1, (accel / maxSpeed) * dt);
      } else if (p.grounded) {
        const damp = Math.max(0, 1 - cfg.groundFriction * dt);
        p.vx *= damp;
        p.vz *= damp;
      }
    } else if (p.grounded) {
      const damp = Math.max(0, 1 - cfg.groundFriction * 0.55 * dt);
      p.vx *= damp;
      p.vz *= damp;
    }

    // Gravity
    p.vy -= cfg.gravity * dt;

    // Integrate position
    const prevY = p.y;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.z += p.vz * dt;

    // Soft lateral boundary so players don't wander infinitely off screen
    p.x = Math.max(-12, Math.min(12, p.x));
    p.z = Math.max(-4, Math.min(state.stage.courseLength + 7, p.z));

    // Gate door collisions (before ground resolution)
    for (const door of state.doors) {
      if (door.broken) continue;
      const halfW = door.w * 0.5 + cfg.playerRadius;
      const doorThickness = 0.45 + cfg.playerRadius;
      if (
        Math.abs(p.x - door.x) < halfW &&
        Math.abs(p.z - door.z) < doorThickness &&
        p.y < door.y + door.h &&
        p.y + 1.1 > door.y
      ) {
        if (door.breakable) {
          door.broken = true;
          door.breakAnim = 0.01;
          p.doorsBroken += 1;
          p.score += 20;
          p.roundScore += 20;
          setBubble(p, 'DOBRAK!', 1.0);
          addBurst(state, 'door', door.x, door.y + 1.2, door.z, '#FFB703');
          events.push({ type: 'door_break', playerId: p.id, x: door.x, y: door.y + 1.2, z: door.z });
        } else {
          // Solid locked door — bounce back!
          const pushSign = p.z <= door.z ? -1 : 1;
          p.z = door.z + pushSign * (doorThickness + 0.05);
          p.vz = pushSign * 6.8;
          p.vy = Math.max(p.vy, 3.2);
          p.stunTimer = Math.max(p.stunTimer, 0.35);
          setExpression(p, 'bonk', 0.65);
          setBubble(p, 'DUK! KOKOH!', 1.1);
          addBurst(state, 'bonk', p.x, p.y + 0.8, door.z, '#FF595E');
          events.push({ type: 'door_bump', playerId: p.id, x: p.x, y: p.y + 0.8, z: door.z });
        }
      }
    }

    // Platform ground collision
    let landedPlatform: RuntimePlatform | null = null;
    p.onMud = false;
    const wasGrounded = p.grounded;
    p.grounded = false;

    for (const plat of state.platforms) {
      if (plat.broken || plat.crumbleState === 'gone') continue;
      const halfW = plat.def.w * 0.5 + cfg.playerRadius * 0.68;
      const halfD = plat.def.d * 0.5 + cfg.playerRadius * 0.68;
      if (Math.abs(p.x - plat.x) <= halfW && Math.abs(p.z - plat.z) <= halfD) {
        const topY = plat.y;
        // Landing from above or standing flush on surface
        if (p.vy <= 0.6 && prevY >= topY - 0.45 && p.y <= topY + 0.16) {
          if (!landedPlatform || topY > landedPlatform.y) {
            landedPlatform = plat;
          }
        }
      }
    }

    if (landedPlatform) {
      // Fake glass tile shatters immediately on step!
      if (landedPlatform.def.kind === 'glass' && !landedPlatform.isRealGlass) {
        landedPlatform.broken = true;
        p.vy = -2.2;
        setExpression(p, 'panic', 1.1);
        setBubble(p, 'KACA PALSU!', 1.2);
        addBurst(state, 'glass', landedPlatform.x, landedPlatform.y, landedPlatform.z, '#90E0EF');
        events.push({
          type: 'glass_break',
          playerId: p.id,
          x: landedPlatform.x,
          y: landedPlatform.y,
          z: landedPlatform.z,
        });
      } else {
        p.y = landedPlatform.y;
        p.vy = 0;
        p.grounded = true;
        p.coyoteTimer = cfg.coyoteTimeSec;
        if (!wasGrounded) {
          p.squashY = 0.74;
          if (p.diving) {
            p.diving = false;
            p.diveRecoveryTimer = cfg.diveRecoverySec;
          }
        }
        p.hasAirDived = false;

        // Carry player with moving platform
        if (landedPlatform.def.kind === 'moving') {
          p.x += landedPlatform.vx * dt;
          p.z += landedPlatform.vz * dt;
        }

        // Surface modifiers
        if (landedPlatform.def.kind === 'mud') {
          p.onMud = true;
        } else if (landedPlatform.def.kind === 'boost') {
          p.vz = Math.max(p.vz, cfg.moveSpeed * 1.62);
        } else if (landedPlatform.def.kind === 'conveyor_fwd') {
          p.z += 4.3 * dt;
        } else if (landedPlatform.def.kind === 'conveyor_back') {
          p.z -= 4.2 * dt;
        } else if (landedPlatform.def.kind === 'conveyor_left') {
          p.x -= 4.2 * dt;
        } else if (landedPlatform.def.kind === 'conveyor_right') {
          p.x += 4.2 * dt;
        } else if (landedPlatform.def.kind === 'trampoline') {
          p.vy = landedPlatform.def.bounceVy ?? 15.5;
          p.vz = Math.max(p.vz, landedPlatform.def.bounceVz ?? 9.0);
          p.grounded = false;
          p.coyoteTimer = 0;
          p.hasAirDived = false;
          p.squashY = 1.42;
          landedPlatform.bounceAnim = 1.0;
          setExpression(p, 'happy', 0.9);
          setBubble(p, 'BOINGGG!', 1.0);
          addBurst(state, 'trampoline', p.x, p.y + 0.2, p.z, '#FFBE0B');
          events.push({ type: 'trampoline', playerId: p.id, x: p.x, y: p.y, z: p.z });
        } else if (landedPlatform.def.kind === 'crumble' && landedPlatform.crumbleState === 'solid') {
          landedPlatform.crumbleState = 'shaking';
          landedPlatform.crumbleTimer = 0.95;
        } else if (landedPlatform.def.kind === 'finish') {
          if (!state.stage.hasCrownPodium) {
            awardFinish(state, p, false, events);
          } else if (state.crownTakenBy) {
            // Once crown is taken, crossing finish podium finishes remaining racers
            awardFinish(state, p, false, events);
          }
        }

        // Execute buffered jump cleanly on landing
        if (p.grounded && p.jumpBufferTimer > 0 && p.stunTimer <= 0) {
          triggerLombaJumpOrDive(state, p.id, events);
        }
      }
    } else {
      if (p.coyoteTimer > 0) {
        p.coyoteTimer = Math.max(0, p.coyoteTimer - dt);
      }
      // Show panic face when falling below 0
      if (p.y < -1.5 && p.vy < -4) {
        setExpression(p, 'panic', 0.5);
      }
    }

    // Crown summit pickup check
    if (state.stage.hasCrownPodium && state.stage.crownPos && !p.finishedRound) {
      const cp = state.stage.crownPos;
      const distCrown = Math.hypot(p.x - cp.x, p.y + 0.6 - cp.y, p.z - cp.z);
      if (distCrown < 2.2) {
        awardFinish(state, p, !state.crownTakenBy, events);
      }
    }

    // Spinner collisions
    if (p.invulnTimer <= 0 && !p.finishedRound) {
      for (const sp of state.stage.spinners) {
        const angle = t * sp.speed + (sp.phase ?? 0);
        const barY = sp.y + (sp.barHeight ?? 0.65);
        // If player jumps high above the rotating bar, they clear it!
        if (p.y > barY + 0.42 || p.y + 1.1 < barY - 0.35) continue;

        const dx = p.x - sp.x;
        const dz = p.z - sp.z;
        const distFromCenter = Math.hypot(dx, dz);
        if (distFromCenter > sp.radius + cfg.playerRadius) continue;

        const armCount = sp.arms ?? 2;
        for (let a = 0; a < armCount; a++) {
          const armAng = angle + (a * Math.PI * 2) / armCount;
          const ax = Math.cos(armAng);
          const az = Math.sin(armAng);
          const proj = dx * ax + dz * az;
          if (proj < 0 || proj > sp.radius) continue;
          const perpX = dx - proj * ax;
          const perpZ = dz - proj * az;
          const perpDist = Math.hypot(perpX, perpZ);
          if (perpDist < 0.36 + cfg.playerRadius) {
            // Swept by spinning beam!
            const tangentSign = sp.speed >= 0 ? 1 : -1;
            const tx = -az * tangentSign;
            const tz = ax * tangentSign;
            p.vx = tx * 12.4 + (dx / Math.max(0.2, distFromCenter)) * 3.5;
            p.vz = tz * 12.4 + (dz / Math.max(0.2, distFromCenter)) * 3.5;
            p.vy = 6.2;
            p.grounded = false;
            p.stunTimer = cfg.stunDurationSec;
            p.invulnTimer = 0.5;
            setExpression(p, 'bonk', 0.85);
            setBubble(p, 'ADUH BALOK!', 1.15);
            addBurst(state, 'bonk', p.x, p.y + 0.7, p.z, '#E63946');
            events.push({ type: 'bonk', playerId: p.id, x: p.x, y: p.y + 0.7, z: p.z });
            break;
          }
        }
      }

      // Pendulum pillow collisions
      for (const pd of state.stage.pendulums) {
        const swing = Math.sin(t * pd.speed + pd.phase) * pd.maxAngle;
        const headX = pd.x + Math.sin(swing) * pd.length;
        const headY = pd.y - Math.cos(swing) * pd.length;
        const headZ = pd.z;
        const dist = Math.hypot(p.x - headX, p.y + 0.55 - headY, p.z - headZ);
        if (dist < pd.headRadius + cfg.playerRadius) {
          const swingVelX = Math.cos(t * pd.speed + pd.phase) * pd.maxAngle * pd.speed * pd.length;
          const knockDir = swingVelX >= 0 ? 1 : -1;
          p.vx = knockDir * 13.5;
          p.vz = -3.8;
          p.vy = 6.4;
          p.grounded = false;
          p.stunTimer = cfg.stunDurationSec;
          p.invulnTimer = 0.55;
          setExpression(p, 'bonk', 0.9);
          setBubble(p, 'GEBUK BANTAL!', 1.2);
          addBurst(state, 'bonk', headX, headY, headZ, '#FF595E');
          events.push({ type: 'bonk', playerId: p.id, x: p.x, y: p.y + 0.7, z: p.z });
        }
      }

      // Rolling boulder collisions
      for (const b of state.boulders) {
        const dist = Math.hypot(p.x - b.x, p.y + 0.55 - b.y, p.z - b.z);
        if (dist < b.radius + cfg.playerRadius) {
          const nx = (p.x - b.x) / Math.max(0.1, dist);
          p.vx = nx * 10.5;
          p.vz = -11.5;
          p.vy = 6.8;
          p.grounded = false;
          p.stunTimer = cfg.stunDurationSec;
          p.invulnTimer = 0.6;
          setExpression(p, 'bonk', 0.9);
          setBubble(p, 'AWAS BOLA!', 1.2);
          addBurst(state, 'bonk', p.x, p.y + 0.8, p.z, '#FFBE0B');
          events.push({ type: 'bonk', playerId: p.id, x: p.x, y: p.y + 0.8, z: p.z });
        }
      }
    }

    // Checkpoints
    state.stage.checkpoints.forEach((cp, idx) => {
      if (idx > p.checkpointIndex && p.z >= cp.z - 1.5 && p.y >= cp.y - 1.5) {
        p.checkpointIndex = idx;
        p.respawnX = Math.max(-cp.w * 0.3, Math.min(cp.w * 0.3, p.x));
        p.respawnY = cp.y + 0.8;
        p.respawnZ = cp.z;
        p.score += 30;
        p.roundScore += 30;
        setBubble(p, '🚩 CHECKPOINT!', 1.2);
        events.push({ type: 'checkpoint', playerId: p.id, index: idx });
      }
    });

    // Pickups (Stars & Jamu)
    for (const pk of state.pickups) {
      if (pk.collected) continue;
      const dist = Math.hypot(p.x - pk.x, p.y + 0.6 - pk.y, p.z - pk.z);
      if (dist < 1.15) {
        pk.collected = true;
        if (pk.kind === 'star') {
          p.starsCollected += 1;
          p.score += cfg.starPoints;
          p.roundScore += cfg.starPoints;
          addBurst(state, 'star', pk.x, pk.y, pk.z, '#FFD60A');
          events.push({ type: 'pickup_star', playerId: p.id, x: pk.x, y: pk.y, z: pk.z });
        } else {
          pk.respawnTimer = 8.0;
          p.jamuTimer = cfg.jamuBoostSec;
          setBubble(p, '🥤 JAMU NGEBUT!', 1.2);
          addBurst(state, 'star', pk.x, pk.y, pk.z, '#06D6A0');
          events.push({ type: 'pickup_jamu', playerId: p.id, x: pk.x, y: pk.y, z: pk.z });
        }
      }
    }

    // Fall into river / void -> respawn at checkpoint
    if (p.y < state.stage.fallLimitY) {
      respawnPlayer(state, p, events);
    }

    // Progress percentage & run cycle
    const pct = Math.max(0, Math.min(99, Math.round((p.z / state.stage.courseLength) * 100)));
    p.bestProgressPct = Math.max(p.bestProgressPct, pct);
    const speedH = Math.hypot(p.vx, p.vz);
    if (p.grounded && speedH > 0.3) {
      p.runCycle += speedH * dt * 2.1;
    }
  }

  // Soft player-to-player bump separation
  for (let i = 0; i < state.players.length; i++) {
    const a = state.players[i];
    if (!a || a.finishedRound) continue;
    for (let j = i + 1; j < state.players.length; j++) {
      const b = state.players[j];
      if (!b || b.finishedRound) continue;
      if (Math.abs(a.y - b.y) > 1.1) continue;
      const dx = b.x - a.x;
      const dz = b.z - a.z;
      const dist = Math.hypot(dx, dz);
      const minDist = cfg.playerRadius * 1.95;
      if (dist > 0.001 && dist < minDist) {
        const overlap = (minDist - dist) * 0.5;
        const nx = dx / dist;
        const nz = dz / dist;
        a.x -= nx * overlap;
        a.z -= nz * overlap;
        b.x += nx * overlap;
        b.z += nz * overlap;
      }
    }
  }
}

export function stepLomba17(state: Lomba17State, dt: number): LombaSimEvent[] {
  const events: LombaSimEvent[] = [];
  if (state.finished) return events;

  state.elapsedMatchSec += dt;
  if (state.bannerTimer > 0) {
    state.bannerTimer = Math.max(0, state.bannerTimer - dt);
    if (state.bannerTimer <= 0) state.bannerText = null;
  }

  if (state.roundComplete) {
    state.roundIntermissionLeft -= dt;
    if (state.roundIntermissionLeft <= 0) {
      advanceToNextRound(state);
    }
    return events;
  }

  state.roundElapsedSec += dt;
  state.roundTimeLeft = Math.max(0, state.config.maxRoundDurationSec - state.roundElapsedSec);

  if (state.graceTimer !== null) {
    state.graceTimer = Math.max(0, state.graceTimer - dt);
  }

  updateBots(state, dt, events);
  updatePlatformsAndHazards(state, dt, events);
  stepPlayers(state, dt, events);

  // Track smooth leader Z for camera & HUD
  let maxZ = 2;
  for (const p of state.players) {
    if (p.z > maxZ) maxZ = p.z;
  }
  state.leaderZ = maxZ;

  // Check round completion: everyone finished OR grace timer expired OR round timeout
  const allFinished = state.players.every((p) => p.finishedRound);
  const graceEnded = state.graceTimer !== null && state.graceTimer <= 0;
  const timedOut = state.roundTimeLeft <= 0;

  if (allFinished || graceEnded || timedOut) {
    // Award partial progress points to anyone who hasn't finished yet
    for (const p of state.players) {
      if (!p.finishedRound) {
        const progressPts = Math.round(
          Math.max(0, Math.min(1, p.z / state.stage.courseLength)) * 110,
        );
        p.score += progressPts;
        p.roundScore += progressPts;
      }
    }

    state.roundComplete = true;
    events.push({
      type: 'round_complete',
      roundIndex: state.roundIndex,
      stageName: state.stage.name,
    });

    if (state.roundIndex + 1 >= state.totalRounds) {
      state.finished = true;
      state.bannerText = '🇮🇩 LOMBA 17-AN SELESAI! SIAP KE PODIUM!';
      state.bannerTimer = 3.0;
    } else {
      const nextStage = getLombaStage(state.stageQueue[state.roundIndex + 1] ?? 'mahkota');
      state.roundIntermissionLeft = state.config.roundIntermissionSec;
      state.bannerText = `BABAK SELESAI! LANJUT KE ${nextStage.emoji} ${nextStage.name.toUpperCase()}!`;
      state.bannerTimer = state.config.roundIntermissionSec;
    }
  }

  return events;
}

export function computeLombaResults(state: Lomba17State): GameResult[] {
  const sorted = [...state.players].sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    if (b.roundWins !== a.roundWins) return b.roundWins - a.roundWins;
    if (b.z !== a.z) return b.z - a.z;
    return a.fallsCount - b.fallsCount;
  });

  return sorted.map((p, idx) => ({
    playerId: p.id,
    name: p.name,
    avatar: p.avatar,
    color: p.color,
    score: Math.round(p.score),
    rank: idx + 1,
    finishTimeMs: p.finishTimeSec !== null ? Math.round(p.finishTimeSec * 1000) : undefined,
    dnf: state.totalRounds === 1 && !p.finishedRound,
  }));
}

export function buildLombaSummary(state: Lomba17State): LombaMatchSummary {
  const awards: LombaAwardEntry[] = [];
  const players = state.players;

  const topShover = [...players].sort((a, b) => b.shovesLanded - a.shovesLanded)[0];
  if (topShover && topShover.shovesLanded > 0) {
    awards.push({
      emoji: '💥',
      title: 'Raja Sikut RT',
      playerName: topShover.name,
      detail: `${topShover.shovesLanded}× dorong lawan`,
    });
  }

  const topStar = [...players].sort((a, b) => b.starsCollected - a.starsCollected)[0];
  if (topStar && topStar.starsCollected > 0) {
    awards.push({
      emoji: '⭐',
      title: 'Pemburu Bintang',
      playerName: topStar.name,
      detail: `${topStar.starsCollected} bintang 17-an`,
    });
  }

  const topFaller = [...players].sort((a, b) => b.fallsCount - a.fallsCount)[0];
  if (topFaller && topFaller.fallsCount > 0) {
    awards.push({
      emoji: '🌊',
      title: 'Atlet Nyebur Kali',
      playerName: topFaller.name,
      detail: `${topFaller.fallsCount}× nyemplung`,
    });
  }

  const cleanest = [...players].sort((a, b) => a.fallsCount - b.fallsCount || b.score - a.score)[0];
  if (cleanest && cleanest.fallsCount === 0 && players.length > 1) {
    awards.push({
      emoji: '🦅',
      title: 'Kaki Anti Licin',
      playerName: cleanest.name,
      detail: '0× jatuh sepanjang lomba!',
    });
  }

  const crownWinner = state.crownTakenBy
    ? players.find((p) => p.id === state.crownTakenBy)?.name ?? null
    : null;

  return {
    mode: state.mode,
    stagesPlayed: state.stageQueue.map((id) => {
      const s = getLombaStage(id);
      return { id: s.id, name: s.name, emoji: s.emoji };
    }),
    totalShoves: players.reduce((acc, p) => acc + p.shovesLanded, 0),
    totalFalls: players.reduce((acc, p) => acc + p.fallsCount, 0),
    totalStars: players.reduce((acc, p) => acc + p.starsCollected, 0),
    totalDoorsBroken: players.reduce((acc, p) => acc + p.doorsBroken, 0),
    crownWinnerName: crownWinner,
    durationSec: Math.max(1, Math.round(state.elapsedMatchSec)),
    awards,
  };
}
