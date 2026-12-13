import type { AvatarId, GameResult, PlayerPublic } from '@ramean/shared';
import { createSeededRng } from '../_shared/prng';
import {
  OPER_MERCON_CONFIG,
  type OperArenaId,
  type OperMerconConfig,
  type OperModeId,
} from './config';
import { getOperArena, type OperArenaDef } from './levels';

export const FIXED_DT = 1 / 60;

export type OperExpression = 'happy' | 'panic' | 'focus' | 'throw' | 'stun' | 'victory';

export interface OperPlayer {
  id: string;
  name: string;
  avatar: AvatarId;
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
  coyoteTimer: number;
  jumpBufferTimer: number;
  dashTimer: number;
  dashCooldown: number;
  deflectTimer: number;
  throwCooldown: number;
  stunTimer: number;
  portalCooldown: number;
  alive: boolean;
  score: number;
  survivalSec: number;
  passesMade: number;
  clutchPasses: number;
  throwHits: number;
  deflects: number;
  explosionsSuffered: number;
  roundsWon: number;
  expression: OperExpression;
  bubbleText: string;
  bubbleTimer: number;
}

export interface ActiveMercon {
  id: string;
  state: 'held' | 'thrown';
  holderId: string | null;
  lastHolderId: string | null;
  transferImmunity: number;
  fuseLeft: number;
  fuseTotal: number;
  tickAccum: number;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  flightTime: number;
}

export interface OperBurstFx {
  id: number;
  kind: 'explosion' | 'pass' | 'deflect' | 'portal' | 'bounce' | 'lava';
  x: number;
  y: number;
  z: number;
  color: string;
  age: number;
  duration: number;
}

export interface OperAwardEntry {
  title: string;
  emoji: string;
  playerName: string;
  detail: string;
}

export interface OperMatchSummary {
  mode: OperModeId;
  arenaName: string;
  arenaEmoji: string;
  totalPasses: number;
  totalClutchPasses: number;
  totalThrowHits: number;
  totalExplosions: number;
  awards: OperAwardEntry[];
}

export type OperSimEvent =
  | { type: 'tick'; urgent: boolean; holderId: string | null }
  | { type: 'pass'; fromId: string; toId: string; isClutch: boolean; viaThrow: boolean }
  | { type: 'throw'; playerId: string }
  | { type: 'deflect'; playerId: string }
  | { type: 'dash'; playerId: string }
  | { type: 'jump'; playerId: string }
  | { type: 'bounce'; playerId: string }
  | { type: 'portal'; playerId: string }
  | { type: 'lava'; playerId: string }
  | { type: 'explosion'; victimId: string | null; eliminated: boolean }
  | { type: 'round_win'; winnerId: string | null; round: number; totalRounds: number };

export interface OperMerconState {
  mode: OperModeId;
  arena: OperArenaDef;
  config: OperMerconConfig;
  rng: () => number;
  round: number;
  totalRounds: number;
  roundPhase: 'playing' | 'intermission' | 'finished';
  intermissionTimer: number;
  intermissionBanner: string;
  elapsed: number;
  timeRemaining: number;
  detonationCount: number;
  players: OperPlayer[];
  bombs: ActiveMercon[];
  bursts: OperBurstFx[];
  cameraShake: number;
  nextBurstId: number;
  nextBombSeq: number;
  totalPasses: number;
  totalClutchPasses: number;
  totalThrowHits: number;
  totalExplosions: number;
  finished: boolean;
}

function getSafeSpawnPoint(arena: OperArenaDef, index: number, total: number): { x: number; z: number } {
  const angle = (index / Math.max(1, total)) * Math.PI * 2 - Math.PI * 0.5;
  const rx = Math.min(arena.halfWidth - 2.4, 5.4);
  const rz = Math.min(arena.halfDepth - 2.1, 4.1);
  return {
    x: Math.cos(angle) * rx,
    z: Math.sin(angle) * rz,
  };
}

function setBubble(player: OperPlayer, text: string, duration = 1.45): void {
  player.bubbleText = text;
  player.bubbleTimer = duration;
}

function addBurst(
  state: OperMerconState,
  kind: OperBurstFx['kind'],
  x: number,
  y: number,
  z: number,
  color: string,
  duration = 0.55,
): void {
  state.nextBurstId += 1;
  state.bursts.push({
    id: state.nextBurstId,
    kind,
    x,
    y,
    z,
    color,
    age: 0,
    duration,
  });
  if (state.bursts.length > 36) {
    state.bursts.shift();
  }
}

export function isPointInsideOperArena(arena: OperArenaDef, x: number, z: number): boolean {
  if (Math.abs(x) > arena.halfWidth || Math.abs(z) > arena.halfDepth) return false;
  if (arena.shape === 'octagon') {
    const cornerSum = Math.abs(x) / arena.halfWidth + Math.abs(z) / arena.halfDepth;
    if (cornerSum > 1.56) return false;
  }
  return true;
}

function isInHazardPit(arena: OperArenaDef, x: number, z: number): boolean {
  for (const pit of arena.hazardPits) {
    if (
      Math.abs(x - pit.x) < pit.width * 0.45 &&
      Math.abs(z - pit.z) < pit.depth * 0.45
    ) {
      return true;
    }
  }
  return false;
}

export function isWindActive(
  blower: OperArenaDef['windBlowers'][number],
  elapsed: number,
): boolean {
  const phase = ((elapsed + blower.phaseOffset) % blower.periodSec) / blower.periodSec;
  return phase < 0.55;
}

function pickNewBombHolder(state: OperMerconState, excludeIds: Set<string>): OperPlayer | null {
  const candidates = state.players.filter((p) => p.alive && !excludeIds.has(p.id));
  if (candidates.length === 0) return null;
  const idx = Math.floor(state.rng() * candidates.length);
  return candidates[idx] ?? candidates[0] ?? null;
}

function computeNextFuse(state: OperMerconState): number {
  const reduced = state.config.baseFuseSec - state.detonationCount * state.config.fuseStepDownSec;
  return Math.max(state.config.minFuseSec, Number(reduced.toFixed(2)));
}

function ensureRequiredBombs(state: OperMerconState): void {
  const alivePlayers = state.players.filter((p) => p.alive);
  if (alivePlayers.length <= 1) {
    state.bombs = [];
    return;
  }
  const desiredCount = alivePlayers.length >= 6 ? 2 : 1;
  while (state.bombs.length < desiredCount) {
    const busy = new Set(
      state.bombs.map((b) => b.holderId).filter((id): id is string => Boolean(id)),
    );
    const holder = pickNewBombHolder(state, busy);
    if (!holder) break;
    state.nextBombSeq += 1;
    const fuse = computeNextFuse(state);
    state.bombs.push({
      id: `mercon-${state.nextBombSeq}`,
      state: 'held',
      holderId: holder.id,
      lastHolderId: null,
      transferImmunity: 0.45,
      fuseLeft: fuse,
      fuseTotal: fuse,
      tickAccum: 0,
      x: holder.x,
      y: holder.y + 1.45,
      z: holder.z,
      vx: 0,
      vy: 0,
      vz: 0,
      flightTime: 0,
    });
    setBubble(holder, '🔥 MERCON DI SINI!', 1.5);
  }
}

function resetPlayersForRound(state: OperMerconState): void {
  state.bombs = [];
  state.detonationCount = 0;
  for (let i = 0; i < state.players.length; i += 1) {
    const p = state.players[i]!;
    const spawn = getSafeSpawnPoint(state.arena, i, state.players.length);
    p.x = spawn.x;
    p.y = 0;
    p.z = spawn.z;
    p.vx = 0;
    p.vy = 0;
    p.vz = 0;
    p.facingX = -Math.sign(spawn.x) || 0;
    p.facingZ = -Math.sign(spawn.z) || 1;
    p.grounded = true;
    p.coyoteTimer = 0;
    p.jumpBufferTimer = 0;
    p.dashTimer = 0;
    p.dashCooldown = 0;
    p.deflectTimer = 0;
    p.throwCooldown = 0;
    p.stunTimer = 0;
    p.portalCooldown = 0;
    p.alive = true;
    p.expression = 'happy';
    p.bubbleText = '';
    p.bubbleTimer = 0;
  }
  ensureRequiredBombs(state);
}

export function createOperMerconState(
  roster: PlayerPublic[],
  options: {
    arenaId?: OperArenaId;
    mode?: OperModeId;
    seed?: number;
    config?: OperMerconConfig;
  } = {},
): OperMerconState {
  const arena = getOperArena(options.arenaId ?? 'alun');
  const mode: OperModeId = options.mode ?? 'eliminasi';
  const config = options.config ?? OPER_MERCON_CONFIG;
  const rng = createSeededRng(options.seed ?? 17082026).next;
  const totalRounds = mode === 'panas' ? 1 : roster.length <= 3 ? 3 : 2;

  const players: OperPlayer[] = roster.map((p, idx) => {
    const spawn = getSafeSpawnPoint(arena, idx, roster.length);
    return {
      id: p.id,
      name: p.name,
      avatar: p.avatar,
      color: p.color,
      x: spawn.x,
      y: 0,
      z: spawn.z,
      vx: 0,
      vy: 0,
      vz: 0,
      facingX: 0,
      facingZ: 1,
      stickX: 0,
      stickY: 0,
      grounded: true,
      coyoteTimer: 0,
      jumpBufferTimer: 0,
      dashTimer: 0,
      dashCooldown: 0,
      deflectTimer: 0,
      throwCooldown: 0,
      stunTimer: 0,
      portalCooldown: 0,
      alive: true,
      score: 0,
      survivalSec: 0,
      passesMade: 0,
      clutchPasses: 0,
      throwHits: 0,
      deflects: 0,
      explosionsSuffered: 0,
      roundsWon: 0,
      expression: 'happy',
      bubbleText: '',
      bubbleTimer: 0,
    };
  });

  const state: OperMerconState = {
    mode,
    arena,
    config,
    rng,
    round: 1,
    totalRounds,
    roundPhase: 'playing',
    intermissionTimer: 0,
    intermissionBanner: '',
    elapsed: 0,
    timeRemaining: mode === 'panas' ? config.panasDurationSec : 120,
    detonationCount: 0,
    players,
    bombs: [],
    bursts: [],
    cameraShake: 0,
    nextBurstId: 0,
    nextBombSeq: 0,
    totalPasses: 0,
    totalClutchPasses: 0,
    totalThrowHits: 0,
    totalExplosions: 0,
    finished: false,
  };

  resetPlayersForRound(state);
  return state;
}

export function getBombHeldByPlayer(state: OperMerconState, playerId: string): ActiveMercon | null {
  return state.bombs.find((b) => b.state === 'held' && b.holderId === playerId) ?? null;
}

export function setOperPlayerStick(
  state: OperMerconState,
  playerId: string,
  x: number,
  y: number,
): void {
  const player = state.players.find((p) => p.id === playerId);
  if (!player) return;
  const clampedX = Math.max(-1, Math.min(1, Number.isFinite(x) ? x : 0));
  const clampedY = Math.max(-1, Math.min(1, Number.isFinite(y) ? y : 0));
  const mag = Math.hypot(clampedX, clampedY);
  if (mag > 1) {
    player.stickX = clampedX / mag;
    player.stickY = clampedY / mag;
  } else {
    player.stickX = clampedX;
    player.stickY = clampedY;
  }
}

export function triggerOperPrimaryAction(
  state: OperMerconState,
  playerId: string,
  events: OperSimEvent[],
): void {
  if (state.roundPhase !== 'playing' || state.finished) return;
  const player = state.players.find((p) => p.id === playerId);
  if (!player || !player.alive || player.stunTimer > 0) return;

  const heldBomb = getBombHeldByPlayer(state, playerId);
  if (heldBomb) {
    if (player.throwCooldown > 0) return;
    // Pick best facing direction + soft auto-aim toward closest target in aim cone
    let dirX = player.facingX;
    let dirZ = player.facingZ;
    const dirLen = Math.hypot(dirX, dirZ);
    if (dirLen < 0.05) {
      dirX = 0;
      dirZ = 1;
    } else {
      dirX /= dirLen;
      dirZ /= dirLen;
    }

    let bestTarget: OperPlayer | null = null;
    let bestScore = Infinity;
    for (const other of state.players) {
      if (!other.alive || other.id === player.id) continue;
      if (getBombHeldByPlayer(state, other.id)) continue;
      const dx = other.x - player.x;
      const dz = other.z - player.z;
      const dist = Math.hypot(dx, dz);
      if (dist < 0.1 || dist > 11.5) continue;
      const dot = (dx / dist) * dirX + (dz / dist) * dirZ;
      if (dot >= state.config.throwAssistCos && dist < bestScore) {
        bestScore = dist;
        bestTarget = other;
      }
    }

    if (bestTarget) {
      const dx = bestTarget.x - player.x;
      const dz = bestTarget.z - player.z;
      const dist = Math.hypot(dx, dz);
      if (dist > 0.05) {
        dirX = dx / dist;
        dirZ = dz / dist;
      }
    }

    heldBomb.state = 'thrown';
    heldBomb.holderId = null;
    heldBomb.lastHolderId = player.id;
    heldBomb.transferImmunity = 0.18;
    heldBomb.flightTime = 0;
    heldBomb.x = player.x + dirX * 0.72;
    heldBomb.y = player.y + 1.15;
    heldBomb.z = player.z + dirZ * 0.72;
    heldBomb.vx = dirX * state.config.throwSpeed;
    heldBomb.vy = state.config.throwUpVelocity;
    heldBomb.vz = dirZ * state.config.throwSpeed;

    player.throwCooldown = state.config.throwCooldownSec;
    player.expression = 'throw';
    setBubble(player, '🧨 AMBIL NIH!', 1.1);
    events.push({ type: 'throw', playerId: player.id });
    return;
  }

  // Not holding bomb -> Evasive Dash + brief Deflect window against incoming thrown bombs!
  if (player.dashCooldown > 0) return;
  let dirX = player.stickX;
  let dirZ = -player.stickY;
  const mag = Math.hypot(dirX, dirZ);
  if (mag > 0.12) {
    dirX /= mag;
    dirZ /= mag;
  } else {
    dirX = player.facingX;
    dirZ = player.facingZ;
  }
  player.vx = dirX * state.config.dashSpeed;
  player.vz = dirZ * state.config.dashSpeed;
  player.dashTimer = state.config.dashDurationSec;
  player.dashCooldown = state.config.dashCooldownSec;
  player.deflectTimer = state.config.deflectWindowSec;
  player.expression = 'focus';
  events.push({ type: 'dash', playerId: player.id });
}

export function triggerOperJump(
  state: OperMerconState,
  playerId: string,
  events: OperSimEvent[],
): void {
  if (state.roundPhase !== 'playing' || state.finished) return;
  const player = state.players.find((p) => p.id === playerId);
  if (!player || !player.alive || player.stunTimer > 0) return;

  if (player.grounded || player.coyoteTimer > 0) {
    player.vy = state.config.jumpVelocity;
    player.grounded = false;
    player.coyoteTimer = 0;
    player.jumpBufferTimer = 0;
    events.push({ type: 'jump', playerId: player.id });
  } else {
    player.jumpBufferTimer = state.config.jumpBufferSec;
  }
}

function transferBomb(
  state: OperMerconState,
  bomb: ActiveMercon,
  fromId: string | null,
  target: OperPlayer,
  viaThrow: boolean,
  events: OperSimEvent[],
): void {
  const isClutch = bomb.fuseLeft <= state.config.clutchThresholdSec;
  const fromPlayer = fromId ? state.players.find((p) => p.id === fromId) ?? null : null;

  bomb.state = 'held';
  bomb.holderId = target.id;
  bomb.lastHolderId = fromId;
  bomb.transferImmunity = state.config.transferImmunitySec;
  bomb.flightTime = 0;

  if (fromPlayer && fromPlayer.id !== target.id) {
    fromPlayer.passesMade += 1;
    state.totalPasses += 1;
    let pts = viaThrow ? 45 : 25;
    if (viaThrow) {
      fromPlayer.throwHits += 1;
      state.totalThrowHits += 1;
    }
    if (isClutch) {
      fromPlayer.clutchPasses += 1;
      state.totalClutchPasses += 1;
      pts += 60;
      setBubble(fromPlayer, '🔥 OPER NEKAT! +' + pts, 1.6);
    } else if (viaThrow) {
      setBubble(fromPlayer, '🎯 KENA LEMPAR! +' + pts, 1.35);
    }
    fromPlayer.score += pts;
    events.push({ type: 'pass', fromId: fromPlayer.id, toId: target.id, isClutch, viaThrow });
  }

  // Push target slightly so they feel the slap/catch
  if (fromPlayer) {
    const dx = target.x - fromPlayer.x;
    const dz = target.z - fromPlayer.z;
    const dist = Math.max(0.1, Math.hypot(dx, dz));
    target.vx += (dx / dist) * 4.5;
    target.vz += (dz / dist) * 4.5;
  }

  target.expression = 'panic';
  setBubble(target, '😱 WADUH KENA!', 1.25);
  addBurst(state, 'pass', target.x, target.y + 1.1, target.z, '#FF6B4A', 0.42);
}

function detonateBomb(
  state: OperMerconState,
  bomb: ActiveMercon,
  events: OperSimEvent[],
): void {
  const victim = bomb.holderId
    ? state.players.find((p) => p.id === bomb.holderId) ?? null
    : bomb.lastHolderId
      ? state.players.find((p) => p.id === bomb.lastHolderId) ?? null
      : null;

  const bx = victim ? victim.x : bomb.x;
  const by = victim ? victim.y + 0.9 : Math.max(0.5, bomb.y);
  const bz = victim ? victim.z : bomb.z;

  state.detonationCount += 1;
  state.totalExplosions += 1;
  state.cameraShake = 0.65;
  addBurst(state, 'explosion', bx, by, bz, '#FF3B30', 0.85);

  // Blast impulse on nearby survivors
  for (const p of state.players) {
    if (!p.alive) continue;
    const dx = p.x - bx;
    const dz = p.z - bz;
    const dist = Math.hypot(dx, dz);
    if (dist > 0.05 && dist < state.config.explosionKnockbackRadius) {
      const factor = 1 - dist / state.config.explosionKnockbackRadius;
      p.vx += (dx / dist) * state.config.explosionKnockbackImpulse * factor;
      p.vz += (dz / dist) * state.config.explosionKnockbackImpulse * factor;
      p.vy = Math.max(p.vy, 5.5 * factor);
      p.grounded = false;
    }
  }

  let eliminated = false;
  if (victim && victim.alive) {
    victim.explosionsSuffered += 1;
    if (state.mode === 'eliminasi') {
      victim.alive = false;
      victim.expression = 'stun';
      setBubble(victim, '💥 DUAAAR!!', 2.0);
      eliminated = true;
    } else {
      // Panas 90 Detik: lose points + stunned + launch upward
      victim.score = Math.max(0, victim.score - 40);
      victim.stunTimer = 1.05;
      victim.vy = 9.5;
      victim.grounded = false;
      victim.expression = 'stun';
      setBubble(victim, '💥 DUAR! -40', 1.6);
    }

    // Safe alive players earn survival bonus
    for (const p of state.players) {
      if (p.alive && p.id !== victim.id) {
        p.score += state.mode === 'eliminasi' ? 60 : 35;
        setBubble(p, '😅 AMAN! +' + (state.mode === 'eliminasi' ? 60 : 35), 1.2);
      }
    }
  }

  events.push({
    type: 'explosion',
    victimId: victim?.id ?? null,
    eliminated,
  });
}

function resolvePillars(arena: OperArenaDef, entity: { x: number; z: number; vx: number; vz: number }, radius: number, bounce = 0): void {
  for (const pillar of arena.pillars) {
    const dx = entity.x - pillar.x;
    const dz = entity.z - pillar.z;
    const minDist = pillar.radius + radius;
    const distSq = dx * dx + dz * dz;
    if (distSq < minDist * minDist) {
      const dist = Math.sqrt(distSq) || 0.001;
      const nx = dx / dist;
      const nz = dz / dist;
      entity.x = pillar.x + nx * minDist;
      entity.z = pillar.z + nz * minDist;
      const vn = entity.vx * nx + entity.vz * nz;
      if (vn < 0) {
        entity.vx -= (1 + bounce) * vn * nx;
        entity.vz -= (1 + bounce) * vn * nz;
      }
    }
  }
}

export function stepOperMercon(
  state: OperMerconState,
  dt: number,
  events: OperSimEvent[],
): void {
  if (state.finished) return;

  // Update visual bursts & camera shake
  state.cameraShake = Math.max(0, state.cameraShake - dt * 1.9);
  for (const b of state.bursts) {
    b.age += dt;
  }
  state.bursts = state.bursts.filter((b) => b.age < b.duration);

  if (state.roundPhase === 'intermission') {
    state.intermissionTimer -= dt;
    if (state.intermissionTimer <= 0) {
      if (state.round >= state.totalRounds) {
        state.roundPhase = 'finished';
        state.finished = true;
      } else {
        state.round += 1;
        state.roundPhase = 'playing';
        resetPlayersForRound(state);
      }
    }
    return;
  }

  state.elapsed += dt;
  if (state.mode === 'panas') {
    state.timeRemaining = Math.max(0, state.timeRemaining - dt);
    if (state.timeRemaining <= 0) {
      state.roundPhase = 'finished';
      state.finished = true;
      for (const p of state.players) {
        p.expression = 'victory';
      }
      return;
    }
  }

  const { arena, config } = state;

  // 1. Update players
  for (const p of state.players) {
    if (p.bubbleTimer > 0) {
      p.bubbleTimer = Math.max(0, p.bubbleTimer - dt);
      if (p.bubbleTimer <= 0) p.bubbleText = '';
    }
    if (!p.alive) continue;

    p.survivalSec += dt;
    // Steady survival points in Panas mode (when not holding bomb)
    const holding = getBombHeldByPlayer(state, p.id);
    if (!holding) {
      p.score += dt * (state.mode === 'panas' ? 6 : 4);
    }

    p.dashCooldown = Math.max(0, p.dashCooldown - dt);
    p.throwCooldown = Math.max(0, p.throwCooldown - dt);
    p.deflectTimer = Math.max(0, p.deflectTimer - dt);
    p.portalCooldown = Math.max(0, p.portalCooldown - dt);
    p.stunTimer = Math.max(0, p.stunTimer - dt);
    p.coyoteTimer = p.grounded ? config.coyoteTimeSec : Math.max(0, p.coyoteTimer - dt);
    p.jumpBufferTimer = Math.max(0, p.jumpBufferTimer - dt);

    if (p.dashTimer > 0) {
      p.dashTimer = Math.max(0, p.dashTimer - dt);
    } else if (p.stunTimer <= 0) {
      const speedCap = config.moveSpeed * (holding ? config.holderSpeedMultiplier : 1);
      const targetVx = p.stickX * speedCap;
      const targetVz = -p.stickY * speedCap;
      const accel = (p.grounded ? config.groundAccel : config.groundAccel * config.airControlFactor) * dt;

      if (Math.hypot(p.stickX, p.stickY) > 0.08) {
        const mag = Math.hypot(p.stickX, -p.stickY);
        p.facingX = p.stickX / mag;
        p.facingZ = -p.stickY / mag;
        p.vx += (targetVx - p.vx) * Math.min(1, accel / Math.max(1, speedCap) * 1.4);
        p.vz += (targetVz - p.vz) * Math.min(1, accel / Math.max(1, speedCap) * 1.4);
      } else {
        const damp = Math.exp(-config.groundFriction * (p.grounded ? 1 : 0.25) * dt);
        p.vx *= damp;
        p.vz *= damp;
      }
    } else {
      const damp = Math.exp(-5 * dt);
      p.vx *= damp;
      p.vz *= damp;
    }

    // Conveyor belts (when grounded)
    if (p.grounded) {
      for (const conv of arena.conveyors) {
        if (
          Math.abs(p.x - conv.x) <= conv.width * 0.5 &&
          Math.abs(p.z - conv.z) <= conv.depth * 0.5
        ) {
          p.vx += conv.pushX * dt * 5.2;
          p.vz += conv.pushZ * dt * 5.2;
        }
      }
    }

    // Oscillating wind blowers
    for (const wind of arena.windBlowers) {
      if (
        isWindActive(wind, state.elapsed) &&
        Math.abs(p.x - wind.x) <= wind.width * 0.5 &&
        Math.abs(p.z - wind.z) <= wind.depth * 0.5
      ) {
        p.vx += wind.forceX * dt * 3.1;
        p.vz += wind.forceZ * dt * 3.1;
      }
    }

    // Gravity & vertical integration
    p.vy -= config.gravity * dt;
    p.x += p.vx * dt;
    p.z += p.vz * dt;
    p.y += p.vy * dt;

    // Ground & hazard pits / edge void
    const overSolid = isPointInsideOperArena(arena, p.x, p.z) && !isInHazardPit(arena, p.x, p.z);
    if (overSolid && p.y <= 0) {
      p.y = 0;
      p.vy = 0;
      p.grounded = true;
      if (p.jumpBufferTimer > 0 && p.stunTimer <= 0) {
        p.vy = config.jumpVelocity;
        p.grounded = false;
        p.jumpBufferTimer = 0;
        events.push({ type: 'jump', playerId: p.id });
      }
    } else if (!overSolid && p.y <= -0.35) {
      // Fell into lava pit or off volcanic edge -> respawn near center with burn stun!
      addBurst(state, 'lava', p.x, 0.1, p.z, '#FB923C', 0.5);
      p.x = (state.rng() - 0.5) * 3.2;
      p.z = (state.rng() - 0.5) * 2.6;
      p.y = 2.6;
      p.vx = 0;
      p.vy = 0;
      p.vz = 0;
      p.grounded = false;
      p.stunTimer = 0.65;
      p.expression = 'stun';
      setBubble(p, '🔥 PANAS!!', 1.2);
      events.push({ type: 'lava', playerId: p.id });
    } else if (p.y > 0) {
      p.grounded = false;
    }

    // Arena walls (for closed arenas without edge void)
    if (!arena.hasEdgeVoid) {
      const maxX = arena.halfWidth - config.playerRadius;
      const maxZ = arena.halfDepth - config.playerRadius;
      if (p.x < -maxX) {
        p.x = -maxX;
        p.vx = Math.abs(p.vx) * 0.35;
      } else if (p.x > maxX) {
        p.x = maxX;
        p.vx = -Math.abs(p.vx) * 0.35;
      }
      if (p.z < -maxZ) {
        p.z = -maxZ;
        p.vz = Math.abs(p.vz) * 0.35;
      } else if (p.z > maxZ) {
        p.z = maxZ;
        p.vz = -Math.abs(p.vz) * 0.35;
      }
    }

    // Pillar collisions
    resolvePillars(arena, p, config.playerRadius, 0.25);

    // Bounce pads
    if (p.y <= 0.35) {
      for (const pad of arena.bouncePads) {
        const dx = p.x - pad.x;
        const dz = p.z - pad.z;
        if (dx * dx + dz * dz <= (pad.radius + config.playerRadius * 0.4) ** 2) {
          p.vy = pad.boostY;
          p.grounded = false;
          // Push slightly toward arena center so corner pads launch you back into action
          const toCenterLen = Math.hypot(-pad.x, -pad.z);
          if (toCenterLen > 0.5) {
            p.vx += (-pad.x / toCenterLen) * pad.boostOutward;
            p.vz += (-pad.z / toCenterLen) * pad.boostOutward;
          }
          addBurst(state, 'bounce', pad.x, 0.2, pad.z, '#FFD23F', 0.4);
          setBubble(p, '🚀 BOING!', 0.9);
          events.push({ type: 'bounce', playerId: p.id });
          break;
        }
      }
    }

    // Warp portals
    if (p.portalCooldown <= 0 && p.y <= 0.9) {
      for (const pair of arena.portals) {
        const distA = Math.hypot(p.x - pair.a.x, p.z - pair.a.z);
        const distB = Math.hypot(p.x - pair.b.x, p.z - pair.b.z);
        if (distA <= pair.radius) {
          addBurst(state, 'portal', pair.a.x, 0.7, pair.a.z, pair.color, 0.45);
          p.x = pair.b.x;
          p.z = pair.b.z;
          p.portalCooldown = config.portalCooldownSec;
          addBurst(state, 'portal', pair.b.x, 0.7, pair.b.z, pair.color, 0.45);
          setBubble(p, '🌀 WARP!', 0.9);
          events.push({ type: 'portal', playerId: p.id });
          break;
        }
        if (distB <= pair.radius) {
          addBurst(state, 'portal', pair.b.x, 0.7, pair.b.z, pair.color, 0.45);
          p.x = pair.a.x;
          p.z = pair.a.z;
          p.portalCooldown = config.portalCooldownSec;
          addBurst(state, 'portal', pair.a.x, 0.7, pair.a.z, pair.color, 0.45);
          setBubble(p, '🌀 WARP!', 0.9);
          events.push({ type: 'portal', playerId: p.id });
          break;
        }
      }
    }

    // Expression updates
    if (p.stunTimer > 0) {
      p.expression = 'stun';
    } else if (holding) {
      p.expression = 'panic';
    } else if (p.dashTimer > 0) {
      p.expression = 'focus';
    } else if (p.throwCooldown > config.throwCooldownSec - 0.25) {
      p.expression = 'throw';
    } else {
      p.expression = 'happy';
    }
  }

  // 2. Player-to-player soft separation + contact bomb pass
  for (let i = 0; i < state.players.length; i += 1) {
    const a = state.players[i]!;
    if (!a.alive) continue;
    for (let j = i + 1; j < state.players.length; j += 1) {
      const b = state.players[j]!;
      if (!b.alive) continue;
      const dx = b.x - a.x;
      const dz = b.z - a.z;
      const dy = Math.abs(b.y - a.y);
      const dist = Math.hypot(dx, dz);

      // Soft physical separation
      const minSep = config.playerRadius * 1.95;
      if (dy < 1.15 && dist < minSep && dist > 0.001) {
        const push = (minSep - dist) * 0.5;
        const nx = dx / dist;
        const nz = dz / dist;
        a.x -= nx * push;
        a.z -= nz * push;
        b.x += nx * push;
        b.z += nz * push;
      }

      // Contact pass check
      if (dy < 1.35 && dist <= config.contactPassRadius) {
        const bombA = getBombHeldByPlayer(state, a.id);
        const bombB = getBombHeldByPlayer(state, b.id);
        if (bombA && !bombB && bombA.transferImmunity <= 0) {
          transferBomb(state, bombA, a.id, b, false, events);
        } else if (bombB && !bombA && bombB.transferImmunity <= 0) {
          transferBomb(state, bombB, b.id, a, false, events);
        }
      }
    }
  }

  // 3. Update active bombs (timers, flight arcs, catches, deflects, detonations)
  const detonatedIds = new Set<string>();
  for (const bomb of state.bombs) {
    bomb.transferImmunity = Math.max(0, bomb.transferImmunity - dt);
    bomb.fuseLeft -= dt;

    // Rhythmic fuse ticks (faster as fuse drops)
    const tickInterval = bomb.fuseLeft <= 2.5 ? 0.18 : bomb.fuseLeft <= 5 ? 0.36 : 0.72;
    bomb.tickAccum += dt;
    if (bomb.tickAccum >= tickInterval && bomb.fuseLeft > 0) {
      bomb.tickAccum = 0;
      events.push({
        type: 'tick',
        urgent: bomb.fuseLeft <= 2.8,
        holderId: bomb.holderId,
      });
    }

    if (bomb.state === 'held') {
      const holder = state.players.find((p) => p.id === bomb.holderId);
      if (holder && holder.alive) {
        bomb.x = holder.x;
        bomb.y = holder.y + 1.52;
        bomb.z = holder.z;
      } else {
        // Reassign if holder vanished
        const next = pickNewBombHolder(state, new Set());
        if (next) {
          bomb.holderId = next.id;
        }
      }
    } else {
      // Thrown in 3D parabolic arc
      bomb.flightTime += dt;
      bomb.vy -= config.gravity * 0.85 * dt;
      bomb.x += bomb.vx * dt;
      bomb.y += bomb.vy * dt;
      bomb.z += bomb.vz * dt;

      // Bounce off arena walls & pillars
      const maxX = arena.halfWidth - 0.5;
      const maxZ = arena.halfDepth - 0.5;
      if (bomb.x < -maxX) {
        bomb.x = -maxX;
        bomb.vx = Math.abs(bomb.vx) * 0.78;
      } else if (bomb.x > maxX) {
        bomb.x = maxX;
        bomb.vx = -Math.abs(bomb.vx) * 0.78;
      }
      if (bomb.z < -maxZ) {
        bomb.z = -maxZ;
        bomb.vz = Math.abs(bomb.vz) * 0.78;
      } else if (bomb.z > maxZ) {
        bomb.z = maxZ;
        bomb.vz = -Math.abs(bomb.vz) * 0.78;
      }
      resolvePillars(arena, bomb, 0.42, 0.75);

      // Floor bounce
      if (bomb.y < 0.45) {
        bomb.y = 0.45;
        bomb.vy = Math.abs(bomb.vy) * 0.45;
        bomb.vx *= 0.76;
        bomb.vz *= 0.76;
      }

      // Check collision with players (catch or deflect!)
      let caught = false;
      for (const p of state.players) {
        if (!p.alive) continue;
        if (p.id === bomb.lastHolderId && bomb.transferImmunity > 0) continue;
        if (getBombHeldByPlayer(state, p.id)) continue;

        const distXZ = Math.hypot(p.x - bomb.x, p.z - bomb.z);
        const distY = Math.abs(p.y + 0.7 - bomb.y);
        if (distXZ <= config.throwCatchRadius && distY <= 1.45) {
          // If target just dashed (deflect window), bounce bomb straight back!
          if (p.deflectTimer > 0 && p.id !== bomb.lastHolderId) {
            const thrower = state.players.find((t) => t.id === bomb.lastHolderId && t.alive);
            let rx = -bomb.vx;
            let rz = -bomb.vz;
            if (thrower) {
              rx = thrower.x - p.x;
              rz = thrower.z - p.z;
            }
            const rLen = Math.max(0.1, Math.hypot(rx, rz));
            bomb.vx = (rx / rLen) * (config.throwSpeed * 1.15);
            bomb.vz = (rz / rLen) * (config.throwSpeed * 1.15);
            bomb.vy = 5.4;
            bomb.lastHolderId = p.id;
            bomb.transferImmunity = 0.22;
            bomb.flightTime = 0;
            p.deflects += 1;
            p.score += 60;
            setBubble(p, '🛡️ TANGKIS! +60', 1.4);
            addBurst(state, 'deflect', p.x, p.y + 1.0, p.z, '#4CC9F0', 0.45);
            events.push({ type: 'deflect', playerId: p.id });
            caught = true;
            break;
          }

          transferBomb(state, bomb, bomb.lastHolderId, p, true, events);
          caught = true;
          break;
        }
      }

      // If thrown mercon missed everyone and slowed down after 1.1s, boomerang back to thrower!
      if (!caught && bomb.flightTime >= 1.15) {
        const returnTo =
          state.players.find((p) => p.id === bomb.lastHolderId && p.alive && !getBombHeldByPlayer(state, p.id)) ??
          pickNewBombHolder(state, new Set());
        if (returnTo) {
          bomb.state = 'held';
          bomb.holderId = returnTo.id;
          bomb.transferImmunity = 0.25;
          setBubble(returnTo, '🪃 MELESET BALIK!', 1.1);
        }
      }
    }

    if (bomb.fuseLeft <= 0) {
      detonatedIds.add(bomb.id);
      detonateBomb(state, bomb, events);
    }
  }

  if (detonatedIds.size > 0) {
    state.bombs = state.bombs.filter((b) => !detonatedIds.has(b.id));

    if (state.mode === 'eliminasi') {
      const survivors = state.players.filter((p) => p.alive);
      if (survivors.length <= 1) {
        const winner = survivors[0] ?? null;
        if (winner) {
          winner.score += 200;
          winner.roundsWon += 1;
          winner.expression = 'victory';
          setBubble(winner, '🏆 BERTAHAN! +200', 2.2);
        }
        state.bombs = [];
        state.roundPhase = 'intermission';
        state.intermissionTimer = state.config.roundIntermissionSec;
        state.intermissionBanner = winner
          ? `🏆 ${winner.name} Menang Babak ${state.round}!`
          : `💥 Babak ${state.round} Seri!`;
        events.push({
          type: 'round_win',
          winnerId: winner?.id ?? null,
          round: state.round,
          totalRounds: state.totalRounds,
        });
        return;
      }
    }

    ensureRequiredBombs(state);
  }
}

export function getOperPrimaryMode(
  state: OperMerconState,
  playerId: string,
): 'throw' | 'dash' | 'cooldown' {
  const player = state.players.find((p) => p.id === playerId);
  if (!player || !player.alive) return 'cooldown';
  if (getBombHeldByPlayer(state, playerId)) {
    return player.throwCooldown > 0 ? 'cooldown' : 'throw';
  }
  return player.dashCooldown > 0 ? 'cooldown' : 'dash';
}

export function getOperSecondaryMode(
  state: OperMerconState,
  playerId: string,
): 'jump' | 'air' {
  const player = state.players.find((p) => p.id === playerId);
  if (!player) return 'jump';
  return player.grounded || player.coyoteTimer > 0 ? 'jump' : 'air';
}

export function computeOperResults(state: OperMerconState): GameResult[] {
  const sorted = [...state.players].sort(
    (a, b) =>
      Math.round(b.score) - Math.round(a.score) ||
      b.roundsWon - a.roundsWon ||
      b.clutchPasses - a.clutchPasses ||
      a.name.localeCompare(b.name),
  );
  let lastScore = -1;
  let lastRank = 1;
  return sorted.map((p, idx) => {
    const score = Math.round(p.score);
    const rank = idx > 0 && score === lastScore ? lastRank : idx + 1;
    lastScore = score;
    lastRank = rank;
    return {
      playerId: p.id,
      name: p.name,
      avatar: p.avatar,
      color: p.color,
      score,
      rank,
    };
  });
}

export function buildOperSummary(state: OperMerconState): OperMatchSummary {
  const awards: OperAwardEntry[] = [];

  const clutchKing = [...state.players].sort((a, b) => b.clutchPasses - a.clutchPasses)[0];
  if (clutchKing && clutchKing.clutchPasses > 0) {
    awards.push({
      title: 'Raja Oper Nekat',
      emoji: '🔥',
      playerName: clutchKing.name,
      detail: `${clutchKing.clutchPasses}x oper di detik terakhir (<2,5d)`,
    });
  }

  const sniperThrower = [...state.players].sort((a, b) => b.throwHits - a.throwHits)[0];
  if (sniperThrower && sniperThrower.throwHits > 0) {
    awards.push({
      title: 'Tukang Lempar Jitu',
      emoji: '🎯',
      playerName: sniperThrower.name,
      detail: `${sniperThrower.throwHits}x lemparan mercon tepat sasaran`,
    });
  }

  const deflectMaster = [...state.players].sort((a, b) => b.deflects - a.deflects)[0];
  if (deflectMaster && deflectMaster.deflects > 0) {
    awards.push({
      title: 'Perisai Tangkis',
      emoji: '🛡️',
      playerName: deflectMaster.name,
      detail: `${deflectMaster.deflects}x tangkis mercon balik ke pelempar`,
    });
  }

  const boomMagnet = [...state.players].sort(
    (a, b) => b.explosionsSuffered - a.explosionsSuffered,
  )[0];
  if (boomMagnet && boomMagnet.explosionsSuffered > 0) {
    awards.push({
      title: 'Langganan DUAR!',
      emoji: '💥',
      playerName: boomMagnet.name,
      detail: `${boomMagnet.explosionsSuffered}x meledak pegang mercon`,
    });
  }

  return {
    mode: state.mode,
    arenaName: state.arena.name,
    arenaEmoji: state.arena.emoji,
    totalPasses: state.totalPasses,
    totalClutchPasses: state.totalClutchPasses,
    totalThrowHits: state.totalThrowHits,
    totalExplosions: state.totalExplosions,
    awards: awards.slice(0, 4),
  };
}
