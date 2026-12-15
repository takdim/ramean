import type { GameResult, PlayerPublic } from '@ramean/shared';
import { createSeededRng } from '../_shared/prng';
import {
  BENTENG_MODES,
  BENTENG_RUSUH_CONFIG,
  type BentengModeId,
  type BentengRusuhConfig,
  type BentengStageId,
} from './config';
import {
  getBentengStage,
  type BentengPlatformSpec,
  type BentengStageDef,
  type BounceBallSpec,
  type BoulderSpec,
  type CoinSpec,
  type PuncherSpec,
  type SteppingStoneSpec,
  type SweeperSpec,
  type WindZoneSpec,
} from './levels';

export const FIXED_DT = 1 / 60;

export type BentengExpression = 'happy' | 'focus' | 'panic' | 'dive' | 'bonk' | 'victory';
export type BentengPrimaryMode = 'jump' | 'dive' | 'air';
export type BentengSecondaryMode = 'shove' | 'smash' | 'cooldown';

export interface PlatformRuntime extends BentengPlatformSpec {
  currentX: number;
  currentZ: number;
  deltaX: number;
  deltaZ: number;
}

export interface StoneRuntime extends SteppingStoneSpec {
  sinkY: number;
  state: 'ready' | 'wobble' | 'sunk';
  timer: number;
}

export interface BounceBallRuntime extends BounceBallSpec {
  squashTimer: number;
}

export interface SweeperRuntime extends SweeperSpec {
  angle: number;
}

export interface PuncherRuntime extends PuncherSpec {
  /** 0 = retracted in wall, 1 = fully extended into track */
  extension: number;
  prevExtension: number;
  headCenterX: number;
  extending: boolean;
}

export interface DoorPanelRuntime {
  id: string;
  rowId: string;
  index: number;
  x: number;
  y: number;
  z: number;
  width: number;
  height: number;
  breakable: boolean;
  broken: boolean;
  brokenBy: string | null;
  bonkShakeTimer: number;
}

export interface BoulderRuntime extends BoulderSpec {
  currentZ: number;
  rollAngle: number;
}

export interface WindZoneRuntime extends WindZoneSpec {
  active: boolean;
  warning: boolean;
}

export interface CoinRuntime extends CoinSpec {
  collected: boolean;
  collectedBy: string | null;
}

export interface BentengPlayerState {
  id: string;
  name: string;
  avatar: PlayerPublic['avatar'];
  color: string;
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
  alive: boolean;
  lives: number;
  finished: boolean;
  finishRank: number;
  finishTimeMs: number | null;
  coyoteTimer: number;
  jumpBufferTimer: number;
  diveUsed: boolean;
  diveTimer: number;
  shoveCooldown: number;
  shoveAnimTimer: number;
  turboTimer: number;
  stunTimer: number;
  respawnTimer: number;
  invulnTimer: number;
  lastShovedBy: string | null;
  lastShovedAgo: number;
  lastCheckpointIdx: number;
  respawnX: number;
  respawnY: number;
  respawnZ: number;
  maxZReached: number;
  score: number;
  coinsCollected: number;
  doorsBroken: number;
  doorBonks: number;
  shovesLanded: number;
  shoveKnockouts: number;
  splashes: number;
  ballBounces: number;
  expression: BentengExpression;
  speech: string;
  speechTimer: number;
  runCycle: number;
  bouncedBallIds: Set<string>;
  hitCooldowns: Map<string, number>;
}

export interface BentengAwardEntry {
  emoji: string;
  title: string;
  playerName: string;
  color: string;
  detail: string;
}

export interface BentengMatchSummary {
  stageName: string;
  stageEmoji: string;
  mode: BentengModeId;
  modeLabel: string;
  finishersCount: number;
  totalPlayers: number;
  awards: BentengAwardEntry[];
}

export type BentengSimEvent =
  | { type: 'jump'; playerId: string }
  | { type: 'dive'; playerId: string }
  | { type: 'shove'; attackerId: string; targetId: string | null; x: number; y: number; z: number }
  | { type: 'bounce_ball'; playerId: string; ballId: string; x: number; y: number; z: number }
  | { type: 'stone_sink'; stoneId: string; x: number; y: number; z: number }
  | { type: 'door_break'; playerId: string; doorId: string; x: number; y: number; z: number }
  | { type: 'door_bonk'; playerId: string; doorId: string; x: number; y: number; z: number }
  | { type: 'hazard_hit'; playerId: string; kind: 'sweeper' | 'puncher' | 'boulder'; x: number; y: number; z: number }
  | { type: 'coin_collect'; playerId: string; x: number; y: number; z: number; golden: boolean }
  | { type: 'splash'; playerId: string; x: number; z: number; eliminated: boolean; creditPlayerId: string | null }
  | { type: 'checkpoint'; playerId: string; index: number; label: string }
  | { type: 'player_finish'; playerId: string; rank: number }
  | { type: 'race_over' };

export interface BentengRusuhState {
  stage: BentengStageDef;
  mode: BentengModeId;
  config: BentengRusuhConfig;
  seed: number;
  elapsed: number;
  firstFinishElapsed: number | null;
  finished: boolean;
  finishCount: number;
  cameraShake: number;
  announcement: string;
  announcementTimer: number;
  players: BentengPlayerState[];
  platforms: PlatformRuntime[];
  stones: StoneRuntime[];
  bounceBalls: BounceBallRuntime[];
  sweepers: SweeperRuntime[];
  punchers: PuncherRuntime[];
  doors: DoorPanelRuntime[];
  boulders: BoulderRuntime[];
  windZones: WindZoneRuntime[];
  coins: CoinRuntime[];
}

export interface CreateBentengOptions {
  stageId: BentengStageId;
  mode: BentengModeId;
  seed: number;
  config?: BentengRusuhConfig;
}

const FINISH_BONUSES = [340, 260, 200, 150, 115, 85, 65, 45];

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function setSpeech(p: BentengPlayerState, text: string, duration = 1.3): void {
  p.speech = text;
  p.speechTimer = duration;
}

function computePuncherExtension(elapsed: number, cycleSec: number, phaseOffset: number): number {
  const t = (((elapsed + phaseOffset) % cycleSec) + cycleSec) % cycleSec;
  const u = t / cycleSec;
  // 0..0.46: retracted waiting, 0.46..0.56: fast punch out!, 0.56..0.72: hold extended, 0.72..0.95: smooth retract
  if (u < 0.46) return 0;
  if (u < 0.56) {
    const p = (u - 0.46) / 0.1;
    return p * p * (3 - 2 * p);
  }
  if (u < 0.72) return 1;
  if (u < 0.95) {
    const p = (u - 0.72) / 0.23;
    return 1 - p * p * (3 - 2 * p);
  }
  return 0;
}

export function createBentengRusuhState(
  players: PlayerPublic[],
  options: CreateBentengOptions,
): BentengRusuhState {
  const config = options.config ?? BENTENG_RUSUH_CONFIG;
  const stage = getBentengStage(options.stageId);
  const rng = createSeededRng(options.seed);
  const count = Math.max(1, players.length);

  const spread = Math.min(4.1, Math.max(1.5, (count - 1) * 0.92));
  const simPlayers: BentengPlayerState[] = players.map((p, idx) => {
    const t = count === 1 ? 0.5 : idx / (count - 1);
    const startX = (t - 0.5) * 2 * spread;
    const startZ = 2.4 + (idx % 2) * 1.3;
    return {
      id: p.id,
      name: p.name,
      avatar: p.avatar,
      color: p.color,
      x: startX,
      y: 0.15,
      z: startZ,
      vx: 0,
      vy: 0,
      vz: 0,
      facingX: 0,
      facingZ: 1,
      stickX: 0,
      stickY: 0,
      grounded: true,
      alive: true,
      lives: options.mode === 'gugur' ? config.livesInElimination : 99,
      finished: false,
      finishRank: 0,
      finishTimeMs: null,
      coyoteTimer: 0,
      jumpBufferTimer: 0,
      diveUsed: false,
      diveTimer: 0,
      shoveCooldown: 0,
      shoveAnimTimer: 0,
      turboTimer: 0,
      stunTimer: 0,
      respawnTimer: 0,
      invulnTimer: 0,
      lastShovedBy: null,
      lastShovedAgo: 99,
      lastCheckpointIdx: 0,
      respawnX: startX,
      respawnY: 0.2,
      respawnZ: 3.0,
      maxZReached: startZ,
      score: 0,
      coinsCollected: 0,
      doorsBroken: 0,
      doorBonks: 0,
      shovesLanded: 0,
      shoveKnockouts: 0,
      splashes: 0,
      ballBounces: 0,
      expression: 'happy',
      speech: '',
      speechTimer: 0,
      runCycle: idx * 0.8,
      bouncedBallIds: new Set<string>(),
      hitCooldowns: new Map<string, number>(),
    };
  });

  const platforms: PlatformRuntime[] = stage.platforms.map((pl) => ({
    ...pl,
    currentX: pl.x,
    currentZ: pl.z,
    deltaX: 0,
    deltaZ: 0,
  }));

  const stones: StoneRuntime[] = stage.stones.map((st) => ({
    ...st,
    sinkY: 0,
    state: 'ready',
    timer: 0,
  }));

  const bounceBalls: BounceBallRuntime[] = stage.bounceBalls.map((b) => ({
    ...b,
    squashTimer: 0,
  }));

  const sweepers: SweeperRuntime[] = stage.sweepers.map((sw) => ({
    ...sw,
    angle: sw.initialAngle,
  }));

  const punchers: PuncherRuntime[] = stage.punchers.map((pu) => {
    const ext = computePuncherExtension(0, pu.cycleSec, pu.phaseOffset);
    const dir = pu.side === 'left' ? 1 : -1;
    return {
      ...pu,
      extension: ext,
      prevExtension: ext,
      headCenterX: pu.wallX + dir * (ext * pu.stroke - pu.width * 0.5 + 0.55),
      extending: false,
    };
  });

  // Build randomized Door Dash panels per row
  const doors: DoorPanelRuntime[] = [];
  for (const row of stage.doorRows) {
    const indices = Array.from({ length: row.doorCount }, (_, i) => i);
    // Seeded Fisher-Yates shuffle
    for (let i = indices.length - 1; i > 0; i -= 1) {
      const j = Math.floor(rng.next() * (i + 1));
      const tmp = indices[i]!;
      indices[i] = indices[j]!;
      indices[j] = tmp;
    }
    const breakableSet = new Set(indices.slice(0, Math.max(1, Math.min(row.doorCount - 1, row.breakableCount))));
    const gap = 0.24;
    const doorWidth = (row.totalWidth - gap * (row.doorCount - 1)) / row.doorCount;
    const startX = -row.totalWidth * 0.5 + doorWidth * 0.5;
    for (let i = 0; i < row.doorCount; i += 1) {
      doors.push({
        id: `${row.id}-panel-${i}`,
        rowId: row.id,
        index: i,
        x: startX + i * (doorWidth + gap),
        y: row.y,
        z: row.z,
        width: doorWidth,
        height: row.doorHeight,
        breakable: breakableSet.has(i),
        broken: false,
        brokenBy: null,
        bonkShakeTimer: 0,
      });
    }
  }

  const boulders: BoulderRuntime[] = stage.boulders.map((b) => ({
    ...b,
    currentZ: b.startZ,
    rollAngle: 0,
  }));

  const windZones: WindZoneRuntime[] = stage.windZones.map((w) => ({
    ...w,
    active: false,
    warning: false,
  }));

  const coins: CoinRuntime[] = stage.coins.map((c) => ({
    ...c,
    collected: false,
    collectedBy: null,
  }));

  return {
    stage,
    mode: options.mode,
    config,
    seed: options.seed,
    elapsed: 0,
    firstFinishElapsed: null,
    finished: false,
    finishCount: 0,
    cameraShake: 0,
    announcement: `${stage.emoji} ZONA 1 · ${stage.zoneTitles[0].toUpperCase()}`,
    announcementTimer: 2.6,
    players: simPlayers,
    platforms,
    stones,
    bounceBalls,
    sweepers,
    punchers,
    doors,
    boulders,
    windZones,
    coins,
  };
}

export function setBentengPlayerStick(
  state: BentengRusuhState,
  playerId: string,
  x: number,
  y: number,
): void {
  const p = state.players.find((pl) => pl.id === playerId);
  if (!p) return;
  const mag = Math.hypot(x, y);
  if (mag > 1) {
    p.stickX = x / mag;
    p.stickY = y / mag;
  } else {
    p.stickX = x;
    p.stickY = y;
  }
}

export function getBentengPrimaryMode(
  state: BentengRusuhState,
  playerId: string,
): BentengPrimaryMode {
  const p = state.players.find((pl) => pl.id === playerId);
  if (!p) return 'jump';
  if (p.grounded || p.coyoteTimer > 0) return 'jump';
  if (!p.diveUsed) return 'dive';
  return 'air';
}

export function getBentengSecondaryMode(
  state: BentengRusuhState,
  playerId: string,
): BentengSecondaryMode {
  const p = state.players.find((pl) => pl.id === playerId);
  if (!p) return 'shove';
  if (p.shoveCooldown > 0) return 'cooldown';
  // Check if near an unbroken door ahead
  for (const d of state.doors) {
    if (d.broken) continue;
    if (Math.abs(d.z - p.z) < 2.4 && Math.abs(d.x - p.x) < d.width * 0.72) {
      return 'smash';
    }
  }
  return 'shove';
}

export function getBentengPlayerProgressPct(
  state: BentengRusuhState,
  player: BentengPlayerState,
): number {
  if (player.finished) return 100;
  const pct = ((player.z - 2.4) / Math.max(1, state.stage.finishZ - 2.4)) * 100;
  return clamp(Math.round(pct), 0, 99);
}

export function triggerBentengJumpOrDive(
  state: BentengRusuhState,
  playerId: string,
  events: BentengSimEvent[],
): void {
  const p = state.players.find((pl) => pl.id === playerId);
  if (!p || !p.alive || p.finished || p.respawnTimer > 0 || p.stunTimer > 0) return;

  if (p.grounded || p.coyoteTimer > 0) {
    p.vy = state.config.jumpVelocity;
    p.grounded = false;
    p.coyoteTimer = 0;
    p.jumpBufferTimer = 0;
    p.expression = 'focus';
    events.push({ type: 'jump', playerId: p.id });
    return;
  }

  // Mid-air Terjang Dive!
  if (!p.diveUsed) {
    p.diveUsed = true;
    p.diveTimer = state.config.diveDurationSec;
    const inX = p.stickX;
    const inZ = -p.stickY; // Up on stick = +Z forward!
    const len = Math.hypot(inX, inZ);
    const dx = len > 0.16 ? inX / len : p.facingX;
    const dz = len > 0.16 ? inZ / len : p.facingZ;
    p.facingX = dx;
    p.facingZ = dz;
    p.vx = dx * state.config.diveForwardSpeed;
    p.vz = dz * state.config.diveForwardSpeed;
    p.vy = Math.max(p.vy * 0.35, state.config.diveUpVelocity);
    p.expression = 'dive';
    setSpeech(p, 'TERJANG!', 0.9);
    events.push({ type: 'dive', playerId: p.id });
    return;
  }

  // Buffer jump slightly before landing
  p.jumpBufferTimer = state.config.jumpBufferSec;
}

export function triggerBentengShoveOrSmash(
  state: BentengRusuhState,
  playerId: string,
  events: BentengSimEvent[],
): void {
  const p = state.players.find((pl) => pl.id === playerId);
  if (!p || !p.alive || p.finished || p.respawnTimer > 0 || p.stunTimer > 0) return;
  if (p.shoveCooldown > 0) return;

  p.shoveCooldown = state.config.shoveCooldownSec;
  p.shoveAnimTimer = state.config.shoveDurationSec;

  // 1) Check if smashing a door right in front
  for (const d of state.doors) {
    if (d.broken) continue;
    const dz = d.z - p.z;
    const dx = Math.abs(d.x - p.x);
    if (dz > -0.6 && dz < 2.25 && dx < d.width * 0.65 && p.y < d.y + d.height) {
      if (d.breakable) {
        d.broken = true;
        d.brokenBy = p.id;
        p.doorsBroken += 1;
        p.score += 35;
        p.vz = Math.max(p.vz, state.config.runSpeed * 1.12);
        state.cameraShake = Math.max(state.cameraShake, 0.35);
        setSpeech(p, 'DOBRAK!!', 1.2);
        events.push({ type: 'door_break', playerId: p.id, doorId: d.id, x: d.x, y: d.y + 1.2, z: d.z });
      } else {
        d.bonkShakeTimer = 0.35;
        p.doorBonks += 1;
        p.vz = -state.config.doorBonkKnockback;
        p.vy = Math.max(p.vy, 3.2);
        p.stunTimer = 0.38;
        p.expression = 'bonk';
        state.cameraShake = Math.max(state.cameraShake, 0.3);
        setSpeech(p, 'PINTU PALSU!', 1.2);
        events.push({ type: 'door_bonk', playerId: p.id, doorId: d.id, x: d.x, y: d.y + 1.2, z: d.z });
      }
      return;
    }
  }

  // 2) Shove nearest opponent within shoveRadius!
  let bestTarget: BentengPlayerState | null = null;
  let bestDist = state.config.shoveRadius;
  for (const other of state.players) {
    if (other.id === p.id || !other.alive || other.finished || other.respawnTimer > 0) continue;
    if (other.invulnTimer > 0) continue;
    const dist = Math.hypot(other.x - p.x, other.z - p.z);
    if (dist < bestDist && Math.abs(other.y - p.y) < 1.8) {
      bestDist = dist;
      bestTarget = other;
    }
  }

  if (bestTarget) {
    const dx = bestTarget.x - p.x;
    const dz = bestTarget.z - p.z;
    const len = Math.max(0.01, Math.hypot(dx, dz));
    const nx = dx / len;
    const nz = dz / len;
    bestTarget.vx = nx * state.config.shoveImpulse;
    bestTarget.vz = nz * state.config.shoveImpulse;
    bestTarget.vy = Math.max(bestTarget.vy, state.config.shoveUpImpulse);
    bestTarget.grounded = false;
    bestTarget.stunTimer = Math.max(bestTarget.stunTimer, 0.36);
    bestTarget.lastShovedBy = p.id;
    bestTarget.lastShovedAgo = 0;
    bestTarget.expression = 'panic';
    setSpeech(bestTarget, 'WOI JANGAN DORONG!', 1.15);

    p.shovesLanded += 1;
    p.score += 18;
    p.expression = 'happy';
    setSpeech(p, 'MINGGIR!', 0.95);
    state.cameraShake = Math.max(state.cameraShake, 0.25);
    events.push({
      type: 'shove',
      attackerId: p.id,
      targetId: bestTarget.id,
      x: (p.x + bestTarget.x) * 0.5,
      y: p.y + 0.8,
      z: (p.z + bestTarget.z) * 0.5,
    });
    return;
  }

  // 3) Small forward lunge burst if nobody is nearby
  p.vx += p.facingX * 2.8;
  p.vz += p.facingZ * 2.8;
  events.push({
    type: 'shove',
    attackerId: p.id,
    targetId: null,
    x: p.x,
    y: p.y + 0.8,
    z: p.z,
  });
}

interface SurfaceHit {
  surfaceY: number;
  carryDx: number;
  carryDz: number;
  conveyorVx: number;
  conveyorVz: number;
  stone?: StoneRuntime;
}

function findSupportingSurface(
  state: BentengRusuhState,
  x: number,
  z: number,
  prevY: number,
  currY: number,
  radius: number,
): SurfaceHit | null {
  let best: SurfaceHit | null = null;

  // Check platforms
  for (const pl of state.platforms) {
    let inside = false;
    if (pl.roundRadius) {
      const dist = Math.hypot(x - pl.currentX, z - pl.currentZ);
      inside = dist <= pl.roundRadius + radius * 0.55;
    } else {
      const halfW = pl.width * 0.5 + radius * 0.45;
      const halfD = pl.depth * 0.5 + radius * 0.45;
      inside =
        Math.abs(x - pl.currentX) <= halfW && Math.abs(z - pl.currentZ) <= halfD;
    }
    if (!inside) continue;

    // Can land on top if previously at or slightly below surface (step-up tolerance 0.35m)
    if (prevY >= pl.y - 0.38 && currY <= pl.y + 0.14) {
      if (!best || pl.y > best.surfaceY) {
        best = {
          surfaceY: pl.y,
          carryDx: pl.deltaX,
          carryDz: pl.deltaZ,
          conveyorVx: pl.conveyorVx ?? 0,
          conveyorVz: pl.conveyorVz ?? 0,
        };
      }
    }
  }

  // Check stepping stones
  for (const st of state.stones) {
    if (st.state === 'sunk') continue;
    const topY = st.y + st.sinkY;
    const dist = Math.hypot(x - st.x, z - st.z);
    if (dist <= st.radius + radius * 0.52) {
      if (prevY >= topY - 0.36 && currY <= topY + 0.16) {
        if (!best || topY > best.surfaceY) {
          best = {
            surfaceY: topY,
            carryDx: 0,
            carryDz: 0,
            conveyorVx: 0,
            conveyorVz: 0,
            stone: st,
          };
        }
      }
    }
  }

  return best;
}

function pointToSegmentDistSq(
  px: number,
  pz: number,
  ax: number,
  az: number,
  bx: number,
  bz: number,
): { distSq: number; t: number; closestX: number; closestZ: number } {
  const abx = bx - ax;
  const abz = bz - az;
  const abLenSq = Math.max(0.0001, abx * abx + abz * abz);
  const t = clamp(((px - ax) * abx + (pz - az) * abz) / abLenSq, 0, 1);
  const cx = ax + abx * t;
  const cz = az + abz * t;
  const dx = px - cx;
  const dz = pz - cz;
  return { distSq: dx * dx + dz * dz, t, closestX: cx, closestZ: cz };
}

export function stepBentengRusuh(
  state: BentengRusuhState,
  dt: number,
  events: BentengSimEvent[],
): void {
  if (state.finished) return;

  state.elapsed += dt;
  state.cameraShake = Math.max(0, state.cameraShake - dt * 1.9);
  if (state.announcementTimer > 0) {
    state.announcementTimer = Math.max(0, state.announcementTimer - dt);
  }

  // 1) Update moving platforms
  for (const pl of state.platforms) {
    const oldX = pl.currentX;
    const oldZ = pl.currentZ;
    if (pl.kind === 'moving' && pl.moveAmp && pl.moveSpeed) {
      const offset = Math.sin(state.elapsed * pl.moveSpeed + (pl.movePhase ?? 0)) * pl.moveAmp;
      if (pl.moveAxis === 'z') {
        pl.currentZ = pl.z + offset;
      } else {
        pl.currentX = pl.x + offset;
      }
    }
    pl.deltaX = pl.currentX - oldX;
    pl.deltaZ = pl.currentZ - oldZ;
  }

  // 2) Update stepping stones (wobble -> sink -> respawn)
  for (const st of state.stones) {
    if (st.state === 'wobble') {
      st.timer -= dt;
      st.sinkY = Math.max(-0.22, st.sinkY - dt * 1.1);
      if (st.timer <= 0) {
        st.state = 'sunk';
        st.timer = 2.85;
        events.push({ type: 'stone_sink', stoneId: st.id, x: st.x, y: st.y, z: st.z });
      }
    } else if (st.state === 'sunk') {
      st.sinkY = Math.max(-2.6, st.sinkY - dt * 8.0);
      st.timer -= dt;
      if (st.timer <= 0) {
        st.state = 'ready';
        st.sinkY = 0;
        st.timer = 0;
      }
    }
  }

  // 3) Update bounce balls squash animation
  for (const b of state.bounceBalls) {
    if (b.squashTimer > 0) {
      b.squashTimer = Math.max(0, b.squashTimer - dt);
    }
  }

  // 4) Update sweepers
  for (const sw of state.sweepers) {
    sw.angle += sw.speed * dt;
  }

  // 5) Update wall punchers
  for (const pu of state.punchers) {
    pu.prevExtension = pu.extension;
    pu.extension = computePuncherExtension(state.elapsed, pu.cycleSec, pu.phaseOffset);
    pu.extending = pu.extension > pu.prevExtension + 0.002;
    const dir = pu.side === 'left' ? 1 : -1;
    pu.headCenterX = pu.wallX + dir * (pu.extension * pu.stroke - pu.width * 0.5 + 0.55);
  }

  // 6) Update door bonk shakes
  for (const d of state.doors) {
    if (d.bonkShakeTimer > 0) {
      d.bonkShakeTimer = Math.max(0, d.bonkShakeTimer - dt);
    }
  }

  // 7) Update rolling boulders
  for (const b of state.boulders) {
    const travel = Math.abs(b.startZ - b.endZ);
    const cycleSec = travel / Math.max(0.5, b.speed);
    const localT = (((state.elapsed + b.phaseOffset) % cycleSec) + cycleSec) % cycleSec;
    const progress = localT / cycleSec;
    const dir = b.endZ < b.startZ ? -1 : 1;
    b.currentZ = b.startZ + dir * progress * travel;
    b.rollAngle += (b.speed / Math.max(0.3, b.radius)) * dt;
  }

  // 8) Update wind zones
  for (const w of state.windZones) {
    const t = (((state.elapsed + w.phaseOffset) % w.cycleSec) + w.cycleSec) % w.cycleSec;
    w.active = t < w.activeSec;
    w.warning = !w.active && t > w.cycleSec - 0.85;
  }

  // 9) Step each player
  const cfg = state.config;
  const friction = state.stage.friction;

  for (const p of state.players) {
    if (p.speechTimer > 0) {
      p.speechTimer = Math.max(0, p.speechTimer - dt);
      if (p.speechTimer <= 0) p.speech = '';
    }
    if (p.shoveCooldown > 0) p.shoveCooldown = Math.max(0, p.shoveCooldown - dt);
    if (p.shoveAnimTimer > 0) p.shoveAnimTimer = Math.max(0, p.shoveAnimTimer - dt);
    if (p.turboTimer > 0) p.turboTimer = Math.max(0, p.turboTimer - dt);
    if (p.stunTimer > 0) p.stunTimer = Math.max(0, p.stunTimer - dt);
    if (p.invulnTimer > 0) p.invulnTimer = Math.max(0, p.invulnTimer - dt);
    if (p.diveTimer > 0) p.diveTimer = Math.max(0, p.diveTimer - dt);
    if (p.coyoteTimer > 0) p.coyoteTimer = Math.max(0, p.coyoteTimer - dt);
    if (p.jumpBufferTimer > 0) p.jumpBufferTimer = Math.max(0, p.jumpBufferTimer - dt);
    p.lastShovedAgo += dt;
    if (p.lastShovedAgo > 3.8) {
      p.lastShovedBy = null;
    }

    for (const [k, v] of p.hitCooldowns.entries()) {
      if (v - dt <= 0) p.hitCooldowns.delete(k);
      else p.hitCooldowns.set(k, v - dt);
    }

    if (!p.alive) continue;

    if (p.finished) {
      // Gentle victory bounce on throne plaza
      p.vx *= Math.max(0, 1 - dt * 8);
      p.vz *= Math.max(0, 1 - dt * 8);
      p.expression = 'victory';
      p.runCycle += dt * 4;
      continue;
    }

    // Respawning after splashing
    if (p.respawnTimer > 0) {
      p.respawnTimer -= dt;
      if (p.respawnTimer <= 0) {
        p.x = p.respawnX;
        p.y = p.respawnY + 0.6;
        p.z = p.respawnZ;
        p.vx = 0;
        p.vy = 0;
        p.vz = 0;
        p.grounded = false;
        p.diveUsed = false;
        p.stunTimer = 0;
        p.invulnTimer = cfg.invulnAfterRespawnSec;
        p.expression = 'focus';
        setSpeech(p, 'GAS LAGI!', 1.0);
      }
      continue;
    }

    // Input movement (stickX = right, -stickY = forward +Z)
    const moveInX = p.stickX;
    const moveInZ = -p.stickY;
    const inputMag = Math.hypot(moveInX, moveInZ);
    const speedLimit = cfg.runSpeed * (p.turboTimer > 0 ? cfg.turboSpeedMult : 1);

    if (inputMag > 0.12) {
      p.facingX = moveInX / inputMag;
      p.facingZ = moveInZ / inputMag;
    }

    if (p.diveTimer <= 0 && p.stunTimer <= 0) {
      const ctrl = p.grounded ? friction : cfg.airControlFactor;
      if (inputMag > 0.08) {
        const targetVx = moveInX * speedLimit;
        const targetVz = moveInZ * speedLimit;
        const blend = clamp((cfg.groundAccel * ctrl * dt) / Math.max(1, speedLimit), 0, 1);
        p.vx += (targetVx - p.vx) * Math.min(1, blend * 2.1);
        p.vz += (targetVz - p.vz) * Math.min(1, blend * 2.1);
      } else if (p.grounded) {
        const drag = Math.max(0, 1 - 11.5 * friction * dt);
        p.vx *= drag;
        p.vz *= drag;
      } else {
        const airDrag = Math.max(0, 1 - 1.4 * dt);
        p.vx *= airDrag;
        p.vz *= airDrag;
      }
    } else if (p.grounded) {
      const stunDrag = Math.max(0, 1 - 6.5 * dt);
      p.vx *= stunDrag;
      p.vz *= stunDrag;
    }

    // Apply crosswind zones
    for (const wz of state.windZones) {
      if (wz.active && p.z >= wz.zStart && p.z <= wz.zEnd) {
        p.vx += wz.forceX * dt * (p.grounded ? 1.0 : 1.35);
      }
    }

    // Gravity & integrate
    const prevY = p.y;
    const wasGrounded = p.grounded;
    p.vy -= cfg.gravity * dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.z += p.vz * dt;

    // Keep within outer arena safety corridor so players can't wander off to infinity
    p.x = clamp(p.x, -7.8, 7.8);
    p.z = Math.max(-1.0, p.z);

    // Check supporting surfaces (platforms & stepping stones)
    const surf = p.vy <= 0.6 ? findSupportingSurface(state, p.x, p.z, prevY, p.y, cfg.playerRadius) : null;
    if (surf) {
      p.y = surf.surfaceY;
      p.vy = 0;
      p.grounded = true;
      p.coyoteTimer = cfg.coyoteTimeSec;
      p.diveUsed = false;

      // Carry with moving platform
      p.x += surf.carryDx;
      p.z += surf.carryDz;

      // Conveyor belt drift
      if (surf.conveyorVx !== 0 || surf.conveyorVz !== 0) {
        p.x += surf.conveyorVx * dt;
        p.z += surf.conveyorVz * dt;
      }

      // Trigger fake stepping stone wobble!
      if (surf.stone && surf.stone.fake && surf.stone.state === 'ready') {
        surf.stone.state = 'wobble';
        surf.stone.timer = 0.22;
        p.expression = 'panic';
        setSpeech(p, 'EH BATUNYA AMBLES!!', 1.1);
      }

      // Consume buffered jump immediately upon landing
      if (p.jumpBufferTimer > 0 && p.stunTimer <= 0) {
        p.vy = cfg.jumpVelocity;
        p.grounded = false;
        p.coyoteTimer = 0;
        p.jumpBufferTimer = 0;
        events.push({ type: 'jump', playerId: p.id });
      }
    } else {
      p.grounded = false;
      if (wasGrounded && p.vy <= 0) {
        p.coyoteTimer = cfg.coyoteTimeSec;
      }
    }

    // Check Bounce Balls (Wipeout Big Red Balls!)
    for (const ball of state.bounceBalls) {
      const dx = p.x - ball.x;
      const dz = p.z - ball.z;
      const distXZ = Math.hypot(dx, dz);
      const ballTopY = ball.y + ball.radius * 0.85;
      if (distXZ <= ball.radius + cfg.playerRadius * 0.72) {
        if (p.y <= ballTopY + 0.35 && p.y >= ball.y - ball.radius * 0.4 && p.vy <= 4.5) {
          p.y = Math.max(p.y, ballTopY + 0.05);
          p.vy = cfg.bounceBallVelocity;
          p.grounded = false;
          p.diveUsed = false;
          // Gentle forward assist + slight outward deflect if off-center
          const pushX = (dx / Math.max(0.25, ball.radius)) * 2.2;
          p.vx = p.vx * 0.72 + pushX;
          p.vz = Math.max(p.vz, cfg.runSpeed * 0.65) + cfg.bounceBallForwardBoost * 0.45;
          ball.squashTimer = 0.28;
          p.ballBounces += 1;
          if (!p.bouncedBallIds.has(ball.id)) {
            p.bouncedBallIds.add(ball.id);
            p.score += 15;
          }
          p.expression = 'happy';
          setSpeech(p, 'BOING!!', 0.85);
          events.push({ type: 'bounce_ball', playerId: p.id, ballId: ball.id, x: ball.x, y: ballTopY, z: ball.z });
        }
      }
    }

    // Check Sweeper bars
    if (p.invulnTimer <= 0) {
      for (const sw of state.sweepers) {
        if (p.hitCooldowns.has(sw.id)) continue;
        // Player can jump cleanly over sweeper bar!
        const barTop = sw.y + sw.barHeight + sw.armRadius;
        const barBot = sw.y + sw.barHeight - sw.armRadius - 0.35;
        if (p.y > barTop + 0.08 || p.y + 1.1 < barBot) continue;

        for (let a = 0; a < sw.arms; a += 1) {
          const theta = sw.angle + (a * Math.PI * 2) / sw.arms;
          const endX = sw.x + Math.cos(theta) * sw.armLength;
          const endZ = sw.z + Math.sin(theta) * sw.armLength;
          const seg = pointToSegmentDistSq(p.x, p.z, sw.x, sw.z, endX, endZ);
          const hitRad = sw.armRadius + cfg.playerRadius;
          if (seg.distSq <= hitRad * hitRad && seg.t > 0.14) {
            // Tangential velocity of rotating bar + outward shove
            const tanDir = sw.speed >= 0 ? 1 : -1;
            const tx = -Math.sin(theta) * tanDir;
            const tz = Math.cos(theta) * tanDir;
            const outX = Math.cos(theta);
            const outZ = Math.sin(theta);
            const dirX = tx * 0.78 + outX * 0.42;
            const dirZ = tz * 0.78 + outZ * 0.42;
            const norm = Math.max(0.01, Math.hypot(dirX, dirZ));
            p.vx = (dirX / norm) * cfg.sweeperKnockback;
            p.vz = (dirZ / norm) * cfg.sweeperKnockback;
            p.vy = Math.max(p.vy, 5.4);
            p.grounded = false;
            p.stunTimer = cfg.stunDurationSec;
            p.hitCooldowns.set(sw.id, 0.55);
            p.expression = 'bonk';
            setSpeech(p, 'ADUH PALANG!!', 1.15);
            state.cameraShake = Math.max(state.cameraShake, 0.32);
            events.push({ type: 'hazard_hit', playerId: p.id, kind: 'sweeper', x: p.x, y: p.y + 0.6, z: p.z });
            break;
          }
        }
      }
    }

    // Check Wall Punchers
    for (const pu of state.punchers) {
      if (pu.extension < 0.12) continue;
      const halfW = pu.width * 0.5 + cfg.playerRadius;
      const halfD = pu.depth * 0.5 + cfg.playerRadius;
      if (
        Math.abs(p.x - pu.headCenterX) < halfW &&
        Math.abs(p.z - pu.z) < halfD &&
        p.y < pu.y + pu.height &&
        p.y + 1.2 > pu.y
      ) {
        const pushDir = pu.side === 'left' ? 1 : -1;
        if (pu.extending && p.invulnTimer <= 0 && !p.hitCooldowns.has(pu.id)) {
          p.vx = pushDir * cfg.puncherKnockback;
          p.vy = Math.max(p.vy, 5.2);
          p.grounded = false;
          p.stunTimer = cfg.stunDurationSec;
          p.hitCooldowns.set(pu.id, 0.55);
          p.expression = 'bonk';
          setSpeech(p, 'DUAARR!!', 1.15);
          state.cameraShake = Math.max(state.cameraShake, 0.36);
          events.push({ type: 'hazard_hit', playerId: p.id, kind: 'puncher', x: p.x, y: p.y + 0.8, z: p.z });
        } else {
          // Solid separation when piston is holding still
          p.x = pu.headCenterX + pushDir * halfW;
        }
      }
    }

    // Check Door Dash Panels (running or diving into doors!)
    for (const d of state.doors) {
      if (d.broken) continue;
      const halfW = d.width * 0.5 + cfg.playerRadius * 0.72;
      const halfThick = 0.28 + cfg.playerRadius;
      if (
        Math.abs(p.x - d.x) < halfW &&
        Math.abs(p.z - d.z) < halfThick &&
        p.y < d.y + d.height
      ) {
        if (d.breakable) {
          d.broken = true;
          d.brokenBy = p.id;
          p.doorsBroken += 1;
          p.score += 35;
          state.cameraShake = Math.max(state.cameraShake, 0.32);
          setSpeech(p, 'TEMBUS!!', 1.1);
          events.push({ type: 'door_break', playerId: p.id, doorId: d.id, x: d.x, y: d.y + 1.2, z: d.z });
        } else {
          // Push back from locked dummy door!
          const side = p.z <= d.z ? -1 : 1;
          p.z = d.z + side * (halfThick + 0.04);
          if (side < 0 && p.vz > 1.8 && !p.hitCooldowns.has(d.id)) {
            d.bonkShakeTimer = 0.34;
            p.doorBonks += 1;
            p.vz = -cfg.doorBonkKnockback;
            p.vy = Math.max(p.vy, 3.0);
            p.stunTimer = 0.36;
            p.hitCooldowns.set(d.id, 0.5);
            p.expression = 'bonk';
            setSpeech(p, 'KERAS BANGET!', 1.1);
            state.cameraShake = Math.max(state.cameraShake, 0.24);
            events.push({ type: 'door_bonk', playerId: p.id, doorId: d.id, x: d.x, y: d.y + 1.2, z: d.z });
          } else {
            p.vz = Math.min(0, p.vz);
          }
        }
      }
    }

    // Check Rolling Boulders
    if (p.invulnTimer <= 0) {
      for (const b of state.boulders) {
        if (p.hitCooldowns.has(b.id)) continue;
        const dx = p.x - b.x;
        const dz = p.z - b.currentZ;
        const dy = p.y + 0.5 - (b.y + b.radius);
        const dist = Math.hypot(dx, dy, dz);
        if (dist < b.radius + cfg.playerRadius * 0.85) {
          const pushX = dx >= 0 ? 1 : -1;
          p.vx = pushX * cfg.boulderKnockback * 0.72;
          p.vz = -cfg.boulderKnockback * 0.75;
          p.vy = Math.max(p.vy, 5.5);
          p.grounded = false;
          p.stunTimer = cfg.stunDurationSec;
          p.hitCooldowns.set(b.id, 0.6);
          p.expression = 'bonk';
          setSpeech(p, 'KEGILAS BATU!!', 1.2);
          state.cameraShake = Math.max(state.cameraShake, 0.36);
          events.push({ type: 'hazard_hit', playerId: p.id, kind: 'boulder', x: p.x, y: p.y + 0.8, z: p.z });
        }
      }
    }

    // Check Coin / Lampion Pickups
    for (const c of state.coins) {
      if (c.collected) continue;
      const dist = Math.hypot(p.x - c.x, p.y + 0.6 - c.y, p.z - c.z);
      if (dist <= 1.22) {
        c.collected = true;
        c.collectedBy = p.id;
        p.coinsCollected += 1;
        p.score += c.golden ? 50 : 25;
        p.turboTimer = Math.max(p.turboTimer, cfg.turboDurationSec);
        p.expression = 'happy';
        setSpeech(p, c.golden ? '⚡ TURBO EMAS!' : '⚡ TURBO!', 0.95);
        events.push({ type: 'coin_collect', playerId: p.id, x: c.x, y: c.y, z: c.z, golden: Boolean(c.golden) });
      }
    }

    // Progress score tracking
    if (p.z > p.maxZReached) {
      p.score += (p.z - p.maxZReached) * 1.4;
      p.maxZReached = p.z;
    }

    // Checkpoints
    for (const cp of state.stage.checkpoints) {
      if (cp.index > p.lastCheckpointIdx && p.z >= cp.z - 1.5 && p.grounded) {
        p.lastCheckpointIdx = cp.index;
        p.respawnX = clamp(p.x, -3.5, 3.5);
        p.respawnY = cp.y + 0.2;
        p.respawnZ = cp.z;
        p.score += 45;
        setSpeech(p, `CHECKPOINT ${cp.index}!`, 1.25);
        state.announcement = `${state.stage.emoji} ${cp.label}`;
        state.announcementTimer = 2.4;
        events.push({ type: 'checkpoint', playerId: p.id, index: cp.index, label: cp.label });
      }
    }

    // Finish line check!
    if (p.z >= state.stage.finishZ && p.y >= state.stage.finishY - 0.8) {
      state.finishCount += 1;
      p.finished = true;
      p.finishRank = state.finishCount;
      p.finishTimeMs = Math.round(state.elapsed * 1000);
      p.score += FINISH_BONUSES[Math.min(FINISH_BONUSES.length - 1, p.finishRank - 1)] ?? 45;
      p.expression = 'victory';
      setSpeech(p, p.finishRank === 1 ? '👑 RAJA BENTENG!!' : `🏁 FINIS #${p.finishRank}!`, 2.5);
      if (state.firstFinishElapsed === null) {
        state.firstFinishElapsed = state.elapsed;
        state.announcement = `👑 ${p.name.toUpperCase()} TEMBUS GERBANG RAJA! ${cfg.finishGraceSec} DETIK LAGI!`;
        state.announcementTimer = 3.2;
      }
      events.push({ type: 'player_finish', playerId: p.id, rank: p.finishRank });
      continue;
    }

    // Splash into mud / water / lava / ice lake!
    if (p.y <= cfg.splashKillY) {
      p.splashes += 1;
      let creditPlayerId: string | null = null;
      if (p.lastShovedBy && p.lastShovedAgo <= 3.5) {
        const shover = state.players.find((pl) => pl.id === p.lastShovedBy);
        if (shover && shover.alive) {
          shover.shoveKnockouts += 1;
          shover.score += 45;
          setSpeech(shover, 'NYEBUR LU!!', 1.3);
          creditPlayerId = shover.id;
        }
      }
      p.lastShovedBy = null;

      let eliminated = false;
      if (state.mode === 'gugur') {
        p.lives = Math.max(0, p.lives - 1);
        if (p.lives <= 0) {
          p.alive = false;
          eliminated = true;
          p.expression = 'bonk';
          setSpeech(p, 'GUGUR DI LUMPUR!', 1.8);
        } else {
          p.respawnTimer = cfg.respawnDelaySec;
          p.expression = 'panic';
          setSpeech(p, `NYEBUR! SISA ${p.lives} ❤️`, 1.3);
        }
      } else {
        p.score = Math.max(0, p.score - 15);
        p.respawnTimer = cfg.respawnDelaySec;
        p.expression = 'panic';
        setSpeech(p, `BYUUR! ${state.stage.liquidLabel.toUpperCase()}!`, 1.25);
      }

      state.cameraShake = Math.max(state.cameraShake, 0.34);
      events.push({ type: 'splash', playerId: p.id, x: p.x, z: p.z, eliminated, creditPlayerId });
      continue;
    }

    // Update running animation & dynamic facial expression
    const horizSpeed = Math.hypot(p.vx, p.vz);
    if (p.grounded && horizSpeed > 0.6) {
      p.runCycle += dt * (4.5 + horizSpeed * 1.15);
    }
    if (p.stunTimer > 0) {
      p.expression = 'bonk';
    } else if (p.diveTimer > 0) {
      p.expression = 'dive';
    } else if (!p.grounded && p.vy < -6.5 && p.y < 0.2) {
      p.expression = 'panic';
    } else if (p.turboTimer > 0) {
      p.expression = 'happy';
    } else if (horizSpeed > 3.5) {
      p.expression = 'focus';
    } else {
      p.expression = 'happy';
    }
  }

  // 10) Soft player-to-player bump separation
  for (let i = 0; i < state.players.length; i += 1) {
    const a = state.players[i]!;
    if (!a.alive || a.finished || a.respawnTimer > 0) continue;
    for (let j = i + 1; j < state.players.length; j += 1) {
      const b = state.players[j]!;
      if (!b.alive || b.finished || b.respawnTimer > 0) continue;
      if (Math.abs(a.y - b.y) > 1.2) continue;
      const dx = b.x - a.x;
      const dz = b.z - a.z;
      const dist = Math.hypot(dx, dz);
      const minDist = cfg.playerRadius * 2.05;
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

  // 11) Check match end conditions
  const alivePlayers = state.players.filter((p) => p.alive);
  const activeRunners = alivePlayers.filter((p) => !p.finished);

  const allDone = activeRunners.length === 0;
  const lastSurvivorInGugur =
    state.mode === 'gugur' && state.players.length > 1 && alivePlayers.length <= 1;
  const graceExpired =
    state.firstFinishElapsed !== null &&
    state.elapsed - state.firstFinishElapsed >= cfg.finishGraceSec;
  const timeExpired = state.elapsed >= cfg.maxMatchSec;

  if (allDone || lastSurvivorInGugur || graceExpired || timeExpired) {
    state.finished = true;
    events.push({ type: 'race_over' });
  }
}

export function computeBentengResults(state: BentengRusuhState): GameResult[] {
  const sorted = [...state.players].sort((a, b) => {
    if (a.finished !== b.finished) return a.finished ? -1 : 1;
    if (a.finished && b.finished) return a.finishRank - b.finishRank;
    if (state.mode === 'gugur' && a.alive !== b.alive) return a.alive ? -1 : 1;
    if (Math.round(b.score) !== Math.round(a.score)) return Math.round(b.score) - Math.round(a.score);
    return b.maxZReached - a.maxZReached;
  });

  return sorted.map((p, idx) => ({
    playerId: p.id,
    name: p.name,
    avatar: p.avatar,
    color: p.color,
    score: Math.round(p.score),
    rank: idx + 1,
    finishTimeMs: p.finishTimeMs ?? undefined,
    dnf: !p.finished,
  }));
}

export function buildBentengSummary(state: BentengRusuhState): BentengMatchSummary {
  const modeDef = BENTENG_MODES.find((m) => m.id === state.mode) ?? BENTENG_MODES[0]!;
  const awards: BentengAwardEntry[] = [];
  const results = computeBentengResults(state);
  const winner = state.players.find((p) => p.id === results[0]?.playerId);

  if (winner) {
    awards.push({
      emoji: '👑',
      title: 'Raja Benteng',
      playerName: winner.name,
      color: winner.color,
      detail: winner.finished
        ? `Finis #1 (${((winner.finishTimeMs ?? 0) / 1000).toFixed(1)} dtk)`
        : `${getBentengPlayerProgressPct(state, winner)}% lintasan · ${Math.round(winner.score)} poin`,
    });
  }

  const topShover = [...state.players].sort(
    (a, b) => b.shoveKnockouts * 3 + b.shovesLanded - (a.shoveKnockouts * 3 + a.shovesLanded),
  )[0];
  if (topShover && (topShover.shoveKnockouts > 0 || topShover.shovesLanded > 0)) {
    awards.push({
      emoji: '💥',
      title: 'Tukang Senggol',
      playerName: topShover.name,
      color: topShover.color,
      detail:
        topShover.shoveKnockouts > 0
          ? `${topShover.shoveKnockouts} lawan nyebur (${topShover.shovesLanded} dorongan)`
          : `${topShover.shovesLanded} kali menyenggol lawan`,
    });
  }

  const topBreaker = [...state.players].sort((a, b) => b.doorsBroken - a.doorsBroken)[0];
  if (topBreaker && topBreaker.doorsBroken > 0) {
    awards.push({
      emoji: '🚪',
      title: 'Pendobrak Pintu',
      playerName: topBreaker.name,
      color: topBreaker.color,
      detail: `${topBreaker.doorsBroken} pintu rahasia didobrak`,
    });
  }

  const topSplasher = [...state.players].sort((a, b) => b.splashes - a.splashes)[0];
  if (topSplasher && topSplasher.splashes > 0) {
    awards.push({
      emoji: '💦',
      title: `Raja Nyebur ${state.stage.liquidLabel}`,
      playerName: topSplasher.name,
      color: topSplasher.color,
      detail: `${topSplasher.splashes}× nyebur ke ${state.stage.liquidLabel.toLowerCase()}`,
    });
  }

  const topCollector = [...state.players].sort((a, b) => b.coinsCollected - a.coinsCollected)[0];
  if (topCollector && topCollector.coinsCollected > 0 && awards.length < 4) {
    awards.push({
      emoji: '🏮',
      title: 'Kolektor Lampion',
      playerName: topCollector.name,
      color: topCollector.color,
      detail: `${topCollector.coinsCollected} lampion turbo`,
    });
  }

  return {
    stageName: state.stage.name,
    stageEmoji: state.stage.emoji,
    mode: state.mode,
    modeLabel: modeDef.label,
    finishersCount: state.players.filter((p) => p.finished).length,
    totalPlayers: state.players.length,
    awards: awards.slice(0, 4),
  };
}
