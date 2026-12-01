import type { AvatarId, GameResult, PlayerPublic } from '@ramean/shared';

export const MATCH_DURATION_SEC = 90;
export const SHRINK_GRACE_SEC = 5;
export const ARENA_START_RADIUS = 340;
export const ARENA_MIN_RADIUS = 95;

export const BLOB_RADIUS = 26;
export const STICK_DEADZONE = 0.12;
export const MOVE_ACCEL = 1150;
export const MAX_MOVE_SPEED = 290;
export const LINEAR_DRAG = 4.2;
export const COLLISION_RESTITUTION = 0.65;

export const PUSH_COOLDOWN_SEC = 1.5;
export const PUSH_ACTIVE_SEC = 0.18;
export const PUSH_RANGE = 82;
export const PUSH_CLOSE_RANGE = 50;
export const PUSH_HALF_ANGLE_RAD = (65 * Math.PI) / 180;
export const PUSH_LUNGE_SPEED = 180;
export const PUSH_KNOCKBACK_MIN = 560;
export const PUSH_KNOCKBACK_MAX = 640;
export const KO_CREDIT_WINDOW_SEC = 3.5;

export const FIXED_DT = 1 / 60;

export interface BlobBody {
  id: string;
  name: string;
  avatar: AvatarId;
  color: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  fx: number;
  fy: number;
  inputX: number;
  inputY: number;
  alive: boolean;
  eliminatedAt: number | null;
  fallProgress: number;
  pushCooldown: number;
  pushActiveTimer: number;
  hitFlashTimer: number;
  lastHitBy: string | null;
  lastHitAt: number | null;
  knockouts: number;
}

export interface ShockwaveFx {
  x: number;
  y: number;
  fx: number;
  fy: number;
  color: string;
  age: number;
  duration: number;
}

export interface ArenaState {
  elapsedSec: number;
  arenaRadius: number;
  blobs: BlobBody[];
  shockwaves: ShockwaveFx[];
}

export interface PushHitEvent {
  pusherId: string;
  targetId: string;
  x: number;
  y: number;
}

export interface EliminationEvent {
  playerId: string;
  killerId: string | null;
  x: number;
  y: number;
}

export interface PhysicsStepEvents {
  eliminations: EliminationEvent[];
}

export function createArenaState(players: PlayerPublic[]): ArenaState {
  const count = Math.max(1, players.length);
  const spawnRing = ARENA_START_RADIUS * 0.55;

  const blobs: BlobBody[] = players.map((player, index) => {
    const angle = (index / count) * Math.PI * 2 - Math.PI / 2;
    const x = Math.cos(angle) * spawnRing;
    const y = Math.sin(angle) * spawnRing;
    // Face inward toward arena center
    const fx = -Math.cos(angle);
    const fy = -Math.sin(angle);

    return {
      id: player.id,
      name: player.name,
      avatar: player.avatar,
      color: player.color,
      x,
      y,
      vx: 0,
      vy: 0,
      fx,
      fy,
      inputX: 0,
      inputY: 0,
      alive: true,
      eliminatedAt: null,
      fallProgress: 0,
      pushCooldown: 0,
      pushActiveTimer: 0,
      hitFlashTimer: 0,
      lastHitBy: null,
      lastHitAt: null,
      knockouts: 0,
    };
  });

  return {
    elapsedSec: 0,
    arenaRadius: ARENA_START_RADIUS,
    blobs,
    shockwaves: [],
  };
}

export function computeArenaRadius(elapsedSec: number): number {
  if (elapsedSec <= SHRINK_GRACE_SEC) return ARENA_START_RADIUS;
  const shrinkSpan = MATCH_DURATION_SEC - SHRINK_GRACE_SEC;
  const progress = Math.max(0, Math.min(1, (elapsedSec - SHRINK_GRACE_SEC) / shrinkSpan));
  return ARENA_START_RADIUS - (ARENA_START_RADIUS - ARENA_MIN_RADIUS) * progress;
}

export function setPlayerStick(
  state: ArenaState,
  playerId: string,
  rawX: number,
  rawY: number,
): void {
  const blob = state.blobs.find((b) => b.id === playerId);
  if (!blob || !blob.alive) return;

  const mag = Math.hypot(rawX, rawY);
  if (mag < STICK_DEADZONE) {
    blob.inputX = 0;
    blob.inputY = 0;
    return;
  }

  const clampedMag = Math.min(1, mag);
  const nx = rawX / mag;
  const ny = rawY / mag;
  blob.inputX = nx * clampedMag;
  blob.inputY = ny * clampedMag;
  blob.fx = nx;
  blob.fy = ny;
}

export function triggerPlayerPush(
  state: ArenaState,
  playerId: string,
): { triggered: boolean; hits: PushHitEvent[] } {
  const pusher = state.blobs.find((b) => b.id === playerId);
  if (!pusher || !pusher.alive || pusher.pushCooldown > 0) {
    return { triggered: false, hits: [] };
  }

  pusher.pushCooldown = PUSH_COOLDOWN_SEC;
  pusher.pushActiveTimer = PUSH_ACTIVE_SEC;

  // Brief forward lunge makes pushes feel punchy
  pusher.vx += pusher.fx * PUSH_LUNGE_SPEED;
  pusher.vy += pusher.fy * PUSH_LUNGE_SPEED;

  state.shockwaves.push({
    x: pusher.x,
    y: pusher.y,
    fx: pusher.fx,
    fy: pusher.fy,
    color: pusher.color,
    age: 0,
    duration: 0.26,
  });

  const hits: PushHitEvent[] = [];
  const cosHalfAngle = Math.cos(PUSH_HALF_ANGLE_RAD);

  for (const target of state.blobs) {
    if (!target.alive || target.id === pusher.id) continue;

    const dx = target.x - pusher.x;
    const dy = target.y - pusher.y;
    const dist = Math.hypot(dx, dy);
    if (dist > PUSH_RANGE + BLOB_RADIUS) continue;

    const nx = dist > 0.001 ? dx / dist : pusher.fx;
    const ny = dist > 0.001 ? dy / dist : pusher.fy;
    const dot = nx * pusher.fx + ny * pusher.fy;

    // Allow hits inside the forward cone OR at close point-blank contact
    if (dist <= PUSH_CLOSE_RANGE + BLOB_RADIUS * 0.5 || dot >= cosHalfAngle) {
      const closeness = 1 - Math.min(1, dist / (PUSH_RANGE + BLOB_RADIUS));
      const knockback =
        PUSH_KNOCKBACK_MIN + (PUSH_KNOCKBACK_MAX - PUSH_KNOCKBACK_MIN) * closeness;

      target.vx += nx * knockback;
      target.vy += ny * knockback;
      target.hitFlashTimer = 0.2;
      target.lastHitBy = pusher.id;
      target.lastHitAt = state.elapsedSec;

      hits.push({
        pusherId: pusher.id,
        targetId: target.id,
        x: (pusher.x + target.x) * 0.5,
        y: (pusher.y + target.y) * 0.5,
      });
    }
  }

  return { triggered: true, hits };
}

export function stepArenaPhysics(state: ArenaState, dt: number): PhysicsStepEvents {
  state.elapsedSec += dt;
  state.arenaRadius = computeArenaRadius(state.elapsedSec);

  const dragFactor = Math.exp(-LINEAR_DRAG * dt);

  // 1. Update timers, steering acceleration, drag, and positions
  for (const blob of state.blobs) {
    if (blob.pushCooldown > 0) {
      blob.pushCooldown = Math.max(0, blob.pushCooldown - dt);
    }
    if (blob.pushActiveTimer > 0) {
      blob.pushActiveTimer = Math.max(0, blob.pushActiveTimer - dt);
    }
    if (blob.hitFlashTimer > 0) {
      blob.hitFlashTimer = Math.max(0, blob.hitFlashTimer - dt);
    }

    if (!blob.alive) {
      blob.fallProgress = Math.min(1, blob.fallProgress + dt * 2.2);
      blob.x += blob.vx * dt * 0.4;
      blob.y += blob.vy * dt * 0.4;
      continue;
    }

    // Apply steering force only if not already accelerating past soft cap in input direction
    const inputMag = Math.hypot(blob.inputX, blob.inputY);
    if (inputMag > 0) {
      const targetVx = blob.inputX * MAX_MOVE_SPEED;
      const targetVy = blob.inputY * MAX_MOVE_SPEED;
      const currentAlongInput =
        (blob.vx * blob.inputX + blob.vy * blob.inputY) / inputMag;

      if (currentAlongInput < MAX_MOVE_SPEED * inputMag) {
        blob.vx += blob.inputX * MOVE_ACCEL * dt;
        blob.vy += blob.inputY * MOVE_ACCEL * dt;

        // Clamp only if steering pushed a non-knocked-back player above MAX_MOVE_SPEED
        const newSpeed = Math.hypot(blob.vx, blob.vy);
        if (newSpeed > MAX_MOVE_SPEED && currentAlongInput >= 0 && newSpeed < MAX_MOVE_SPEED + MOVE_ACCEL * dt * 1.5) {
          const cap = Math.hypot(targetVx, targetVy);
          if (cap > 0) {
            blob.vx = (blob.vx / newSpeed) * cap;
            blob.vy = (blob.vy / newSpeed) * cap;
          }
        }
      }
    }

    blob.vx *= dragFactor;
    blob.vy *= dragFactor;

    if (Math.hypot(blob.vx, blob.vy) < 2) {
      blob.vx = 0;
      blob.vy = 0;
    }

    blob.x += blob.vx * dt;
    blob.y += blob.vy * dt;
  }

  // 2. Pairwise circle-circle collisions
  const minDist = BLOB_RADIUS * 2;
  for (let i = 0; i < state.blobs.length; i += 1) {
    const a = state.blobs[i]!;
    if (!a.alive) continue;

    for (let j = i + 1; j < state.blobs.length; j += 1) {
      const b = state.blobs[j]!;
      if (!b.alive) continue;

      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const dist = Math.hypot(dx, dy);

      if (dist < minDist) {
        const nx = dist > 0.001 ? dx / dist : 1;
        const ny = dist > 0.001 ? dy / dist : 0;
        const overlap = (minDist - dist) * 0.5;

        // Separate overlap equally
        a.x -= nx * overlap;
        a.y -= ny * overlap;
        b.x += nx * overlap;
        b.y += ny * overlap;

        // Resolve impulse along normal if approaching
        const rvx = b.vx - a.vx;
        const rvy = b.vy - a.vy;
        const velAlongNormal = rvx * nx + rvy * ny;

        if (velAlongNormal < 0) {
          const impulse = (-(1 + COLLISION_RESTITUTION) * velAlongNormal) * 0.5;
          a.vx -= impulse * nx;
          a.vy -= impulse * ny;
          b.vx += impulse * nx;
          b.vy += impulse * ny;
        }
      }
    }
  }

  // 3. Ring-out elimination check
  const eliminations: EliminationEvent[] = [];
  const fallThreshold = state.arenaRadius + BLOB_RADIUS * 0.35;

  for (const blob of state.blobs) {
    if (!blob.alive) continue;
    if (Math.hypot(blob.x, blob.y) > fallThreshold) {
      blob.alive = false;
      blob.eliminatedAt = state.elapsedSec;
      blob.inputX = 0;
      blob.inputY = 0;

      let killerId: string | null = null;
      if (
        blob.lastHitBy &&
        blob.lastHitAt !== null &&
        state.elapsedSec - blob.lastHitAt <= KO_CREDIT_WINDOW_SEC
      ) {
        killerId = blob.lastHitBy;
        const killer = state.blobs.find((b) => b.id === killerId);
        if (killer) {
          killer.knockouts += 1;
        }
      }

      eliminations.push({
        playerId: blob.id,
        killerId,
        x: blob.x,
        y: blob.y,
      });
    }
  }

  // 4. Age shockwave effects
  for (let i = state.shockwaves.length - 1; i >= 0; i -= 1) {
    const fx = state.shockwaves[i]!;
    fx.age += dt;
    if (fx.age >= fx.duration) {
      state.shockwaves.splice(i, 1);
    }
  }

  return { eliminations };
}

export function getAliveCount(state: ArenaState): number {
  let count = 0;
  for (const blob of state.blobs) {
    if (blob.alive) count += 1;
  }
  return count;
}

export function computeArenaResults(state: ArenaState): GameResult[] {
  const sorted = [...state.blobs].sort((a, b) => {
    if (a.alive !== b.alive) return a.alive ? -1 : 1;
    if (!a.alive && !b.alive) {
      // Survived longer ranks higher
      const diff = (b.eliminatedAt ?? 0) - (a.eliminatedAt ?? 0);
      if (Math.abs(diff) > 0.001) return diff;
    }
    if (b.knockouts !== a.knockouts) return b.knockouts - a.knockouts;
    // Closer to center breaks alive ties
    return Math.hypot(a.x, a.y) - Math.hypot(b.x, b.y);
  });

  return sorted.map((blob, idx) => {
    const rank = idx + 1;
    const survivedSec = blob.alive ? state.elapsedSec : (blob.eliminatedAt ?? 0);
    const winBonus = rank === 1 && blob.alive ? 300 : 0;
    const score = Math.round(survivedSec * 10) + blob.knockouts * 150 + winBonus;

    return {
      playerId: blob.id,
      name: blob.name,
      avatar: blob.avatar,
      color: blob.color,
      score,
      rank,
    };
  });
}
