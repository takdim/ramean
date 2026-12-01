import type { AvatarId, GameResult, PlayerPublic } from '@ramean/shared';
import { normalizeStickInput } from '../_shared/input';
import { createSeededRng, generateMatchSeed, type SeededRng } from '../_shared/prng';
import { REBUT_RECEH_CONFIG, type RebutRecehConfig } from './config';

export interface RecehPlayer {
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
  coins: number;
  totalCollected: number;
  bombHits: number;
  stunTimer: number;
  invulnTimer: number;
  hitFlashTimer: number;
}

export interface CoinEntity {
  id: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  value: number;
  golden: boolean;
  dropped: boolean;
  lockedForPlayerId: string | null;
  lockTimer: number;
  age: number;
}

export interface BombEntity {
  id: number;
  x: number;
  y: number;
  radius: number;
  age: number;
  lifetime: number;
}

export interface RecehState {
  seed: number;
  rng: SeededRng;
  config: RebutRecehConfig;
  elapsedSec: number;
  isRush: boolean;
  nextEntityId: number;
  coinSpawnTimer: number;
  bombSpawnTimer: number;
  players: RecehPlayer[];
  coins: CoinEntity[];
  bombs: BombEntity[];
}

export interface CoinPickupEvent {
  playerId: string;
  value: number;
  golden: boolean;
  x: number;
  y: number;
}

export interface BombHitEvent {
  playerId: string;
  droppedCount: number;
  x: number;
  y: number;
}

export interface RecehStepEvents {
  pickups: CoinPickupEvent[];
  bombHits: BombHitEvent[];
  rushStarted: boolean;
}

export function createRecehState(
  players: PlayerPublic[],
  seed: number = generateMatchSeed(),
  config: RebutRecehConfig = REBUT_RECEH_CONFIG,
): RecehState {
  const rng = createSeededRng(seed);
  const count = Math.max(1, players.length);
  const cx = config.arenaWidth * 0.5;
  const cy = config.arenaHeight * 0.5;
  const rx = config.arenaWidth * 0.28;
  const ry = config.arenaHeight * 0.28;

  const bodies: RecehPlayer[] = players.map((player, index) => {
    const angle = (index / count) * Math.PI * 2 - Math.PI / 2;
    const x = cx + Math.cos(angle) * rx;
    const y = cy + Math.sin(angle) * ry;
    return {
      id: player.id,
      name: player.name,
      avatar: player.avatar,
      color: player.color,
      x,
      y,
      vx: 0,
      vy: 0,
      fx: -Math.cos(angle),
      fy: -Math.sin(angle),
      inputX: 0,
      inputY: 0,
      coins: 0,
      totalCollected: 0,
      bombHits: 0,
      stunTimer: 0,
      invulnTimer: 0,
      hitFlashTimer: 0,
    };
  });

  const state: RecehState = {
    seed: rng.seed,
    rng,
    config,
    elapsedSec: 0,
    isRush: false,
    nextEntityId: 1,
    coinSpawnTimer: 0,
    bombSpawnTimer: 0,
    players: bodies,
    coins: [],
    bombs: [],
  };

  for (let i = 0; i < config.initialCoins; i += 1) {
    spawnDeterministicCoin(state);
  }

  return state;
}

export function setRecehPlayerStick(
  state: RecehState,
  playerId: string,
  rawX: number,
  rawY: number,
): void {
  const player = state.players.find((p) => p.id === playerId);
  if (!player) return;

  const stick = normalizeStickInput(rawX, rawY, state.config.stickDeadzone);
  player.inputX = stick.inputX;
  player.inputY = stick.inputY;
  if (stick.active) {
    player.fx = stick.facingX;
    player.fy = stick.facingY;
  }
}

function findDeterministicSpawnPoint(state: RecehState, itemRadius: number): { x: number; y: number } {
  const cfg = state.config;
  const minX = cfg.wallPadding + itemRadius;
  const maxX = cfg.arenaWidth - cfg.wallPadding - itemRadius;
  const minY = cfg.wallPadding + itemRadius;
  const maxY = cfg.arenaHeight - cfg.wallPadding - itemRadius;

  let best = {
    x: state.rng.range(minX, maxX),
    y: state.rng.range(minY, maxY),
  };
  let bestScore = -1;

  for (let attempt = 0; attempt < cfg.spawnMaxAttempts; attempt += 1) {
    const x = attempt === 0 ? best.x : state.rng.range(minX, maxX);
    const y = attempt === 0 ? best.y : state.rng.range(minY, maxY);

    let minPlayerDist = Infinity;
    for (const p of state.players) {
      const d = Math.hypot(x - p.x, y - p.y);
      if (d < minPlayerDist) minPlayerDist = d;
    }

    let minItemDist = Infinity;
    for (const c of state.coins) {
      const d = Math.hypot(x - c.x, y - c.y);
      if (d < minItemDist) minItemDist = d;
    }
    for (const b of state.bombs) {
      const d = Math.hypot(x - b.x, y - b.y);
      if (d < minItemDist) minItemDist = d;
    }

    if (minPlayerDist >= cfg.spawnMinPlayerDist && minItemDist >= cfg.spawnMinItemDist) {
      return { x, y };
    }

    const score = Math.min(minPlayerDist, minItemDist * 1.5);
    if (score > bestScore) {
      bestScore = score;
      best = { x, y };
    }
  }

  return best;
}

export function spawnDeterministicCoin(state: RecehState): CoinEntity | null {
  const cfg = state.config;
  if (state.coins.length >= cfg.maxActiveCoins) return null;

  const golden = state.rng.next() < cfg.goldenCoinChance;
  const radius = golden ? cfg.goldenCoinRadius : cfg.coinRadius;
  const pos = findDeterministicSpawnPoint(state, radius);

  const coin: CoinEntity = {
    id: state.nextEntityId++,
    x: pos.x,
    y: pos.y,
    vx: 0,
    vy: 0,
    radius,
    value: golden ? cfg.goldenCoinValue : cfg.coinValue,
    golden,
    dropped: false,
    lockedForPlayerId: null,
    lockTimer: 0,
    age: 0,
  };

  state.coins.push(coin);
  return coin;
}

export function spawnDeterministicBomb(state: RecehState): BombEntity | null {
  const cfg = state.config;
  if (state.bombs.length >= cfg.maxActiveBombs) return null;

  const pos = findDeterministicSpawnPoint(state, cfg.bombRadius);
  const bomb: BombEntity = {
    id: state.nextEntityId++,
    x: pos.x,
    y: pos.y,
    radius: cfg.bombRadius,
    age: 0,
    lifetime: cfg.bombLifetimeSec,
  };

  state.bombs.push(bomb);
  return bomb;
}

function clampInsideWalls(
  entity: { x: number; y: number; vx: number; vy: number },
  radius: number,
  cfg: RebutRecehConfig,
): void {
  const minX = cfg.wallPadding + radius;
  const maxX = cfg.arenaWidth - cfg.wallPadding - radius;
  const minY = cfg.wallPadding + radius;
  const maxY = cfg.arenaHeight - cfg.wallPadding - radius;

  if (entity.x < minX) {
    entity.x = minX;
    if (entity.vx < 0) entity.vx = -entity.vx * cfg.wallRestitution;
  } else if (entity.x > maxX) {
    entity.x = maxX;
    if (entity.vx > 0) entity.vx = -entity.vx * cfg.wallRestitution;
  }

  if (entity.y < minY) {
    entity.y = minY;
    if (entity.vy < 0) entity.vy = -entity.vy * cfg.wallRestitution;
  } else if (entity.y > maxY) {
    entity.y = maxY;
    if (entity.vy > 0) entity.vy = -entity.vy * cfg.wallRestitution;
  }
}

export function stepRecehSimulation(state: RecehState, dt: number): RecehStepEvents {
  const cfg = state.config;
  state.elapsedSec += dt;

  const wasRush = state.isRush;
  state.isRush = cfg.matchDurationSec - state.elapsedSec <= cfg.rushLastSec;
  const rushStarted = !wasRush && state.isRush;

  const dragFactor = Math.exp(-cfg.linearDrag * dt);
  const coinDragFactor = Math.exp(-cfg.droppedCoinDrag * dt);

  // 1. Update players
  for (const player of state.players) {
    if (player.stunTimer > 0) player.stunTimer = Math.max(0, player.stunTimer - dt);
    if (player.invulnTimer > 0) player.invulnTimer = Math.max(0, player.invulnTimer - dt);
    if (player.hitFlashTimer > 0) player.hitFlashTimer = Math.max(0, player.hitFlashTimer - dt);

    if (player.stunTimer <= 0) {
      const inputMag = Math.hypot(player.inputX, player.inputY);
      if (inputMag > 0) {
        const currentAlong = (player.vx * player.inputX + player.vy * player.inputY) / inputMag;
        if (currentAlong < cfg.maxMoveSpeed * inputMag) {
          player.vx += player.inputX * cfg.moveAccel * dt;
          player.vy += player.inputY * cfg.moveAccel * dt;

          const speed = Math.hypot(player.vx, player.vy);
          if (speed > cfg.maxMoveSpeed && currentAlong >= 0 && speed < cfg.maxMoveSpeed + cfg.moveAccel * dt * 1.5) {
            const cap = cfg.maxMoveSpeed * inputMag;
            player.vx = (player.vx / speed) * cap;
            player.vy = (player.vy / speed) * cap;
          }
        }
      }
    }

    player.vx *= dragFactor;
    player.vy *= dragFactor;
    if (Math.hypot(player.vx, player.vy) < 2) {
      player.vx = 0;
      player.vy = 0;
    }

    player.x += player.vx * dt;
    player.y += player.vy * dt;
    clampInsideWalls(player, cfg.blobRadius, cfg);
  }

  // 2. Pairwise soft blob-blob collisions
  const minBlobDist = cfg.blobRadius * 2;
  for (let i = 0; i < state.players.length; i += 1) {
    const a = state.players[i]!;
    for (let j = i + 1; j < state.players.length; j += 1) {
      const b = state.players[j]!;
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const dist = Math.hypot(dx, dy);
      if (dist < minBlobDist) {
        const nx = dist > 0.001 ? dx / dist : 1;
        const ny = dist > 0.001 ? dy / dist : 0;
        const overlap = (minBlobDist - dist) * 0.5;

        a.x -= nx * overlap;
        a.y -= ny * overlap;
        b.x += nx * overlap;
        b.y += ny * overlap;

        const velAlong = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
        if (velAlong < 0) {
          const impulse = (-(1 + cfg.blobRestitution) * velAlong) * 0.5;
          a.vx -= impulse * nx;
          a.vy -= impulse * ny;
          b.vx += impulse * nx;
          b.vy += impulse * ny;
        }

        clampInsideWalls(a, cfg.blobRadius, cfg);
        clampInsideWalls(b, cfg.blobRadius, cfg);
      }
    }
  }

  // 3. Update coins (scatter motion + pickup lock timer)
  for (const coin of state.coins) {
    coin.age += dt;
    if (coin.lockTimer > 0) {
      coin.lockTimer = Math.max(0, coin.lockTimer - dt);
      if (coin.lockTimer === 0) coin.lockedForPlayerId = null;
    }
    if (coin.vx !== 0 || coin.vy !== 0) {
      coin.x += coin.vx * dt;
      coin.y += coin.vy * dt;
      coin.vx *= coinDragFactor;
      coin.vy *= coinDragFactor;
      if (Math.hypot(coin.vx, coin.vy) < 4) {
        coin.vx = 0;
        coin.vy = 0;
      }
      clampInsideWalls(coin, coin.radius, cfg);
    }
  }

  // 4. Deterministic coin & bomb spawning + bomb expiration
  const coinInterval = state.isRush ? cfg.rushCoinSpawnIntervalSec : cfg.coinSpawnIntervalSec;
  state.coinSpawnTimer += dt;
  while (state.coinSpawnTimer >= coinInterval) {
    state.coinSpawnTimer -= coinInterval;
    spawnDeterministicCoin(state);
  }

  if (state.elapsedSec >= cfg.bombGraceSec) {
    state.bombSpawnTimer += dt;
    while (state.bombSpawnTimer >= cfg.bombSpawnIntervalSec) {
      state.bombSpawnTimer -= cfg.bombSpawnIntervalSec;
      spawnDeterministicBomb(state);
    }
  }

  for (let i = state.bombs.length - 1; i >= 0; i -= 1) {
    const bomb = state.bombs[i]!;
    bomb.age += dt;
    if (bomb.age >= bomb.lifetime) {
      state.bombs.splice(i, 1);
    }
  }

  // 5. Blob-Coin pickups
  const pickups: CoinPickupEvent[] = [];
  for (let i = state.coins.length - 1; i >= 0; i -= 1) {
    const coin = state.coins[i]!;
    for (const player of state.players) {
      if (coin.lockedForPlayerId === player.id && coin.lockTimer > 0) continue;

      const dist = Math.hypot(player.x - coin.x, player.y - coin.y);
      if (dist <= cfg.blobRadius + coin.radius) {
        player.coins += coin.value;
        player.totalCollected += coin.value;
        pickups.push({
          playerId: player.id,
          value: coin.value,
          golden: coin.golden,
          x: coin.x,
          y: coin.y,
        });
        state.coins.splice(i, 1);
        break;
      }
    }
  }

  // 6. Blob-Bomb hits (scatter dropped coins)
  const bombHits: BombHitEvent[] = [];
  for (let i = state.bombs.length - 1; i >= 0; i -= 1) {
    const bomb = state.bombs[i]!;
    let detonated = false;

    for (const player of state.players) {
      if (player.invulnTimer > 0) continue;

      const dx = player.x - bomb.x;
      const dy = player.y - bomb.y;
      const dist = Math.hypot(dx, dy);
      if (dist > cfg.blobRadius + bomb.radius) continue;

      detonated = true;
      const nx = dist > 0.001 ? dx / dist : 1;
      const ny = dist > 0.001 ? dy / dist : 0;

      player.vx = nx * cfg.bombKnockback;
      player.vy = ny * cfg.bombKnockback;
      player.stunTimer = cfg.bombStunSec;
      player.invulnTimer = cfg.bombInvulnSec;
      player.hitFlashTimer = 0.28;
      player.bombHits += 1;

      const droppedCount =
        player.coins > 0
          ? Math.min(
              player.coins,
              Math.max(
                cfg.bombDropMin,
                Math.min(cfg.bombDropMax, Math.round(player.coins * cfg.bombDropRatio)),
              ),
            )
          : 0;

      if (droppedCount > 0) {
        player.coins -= droppedCount;
        const baseAngle = state.rng.range(0, Math.PI * 2);

        for (let k = 0; k < droppedCount; k += 1) {
          const angle = baseAngle + (k / droppedCount) * Math.PI * 2 + state.rng.range(-0.2, 0.2);
          const speed = cfg.droppedCoinScatterSpeed * state.rng.range(0.85, 1.2);
          const scattered: CoinEntity = {
            id: state.nextEntityId++,
            x: player.x + Math.cos(angle) * (cfg.blobRadius + 6),
            y: player.y + Math.sin(angle) * (cfg.blobRadius + 6),
            vx: Math.cos(angle) * speed,
            vy: Math.sin(angle) * speed,
            radius: cfg.coinRadius,
            value: cfg.coinValue,
            golden: false,
            dropped: true,
            lockedForPlayerId: player.id,
            lockTimer: cfg.droppedCoinVictimLockSec,
            age: 0,
          };
          clampInsideWalls(scattered, scattered.radius, cfg);
          state.coins.push(scattered);
        }
      }

      bombHits.push({
        playerId: player.id,
        droppedCount,
        x: bomb.x,
        y: bomb.y,
      });
      break;
    }

    if (detonated) {
      state.bombs.splice(i, 1);
    }
  }

  return { pickups, bombHits, rushStarted };
}

export function computeRecehResults(state: RecehState): GameResult[] {
  const sorted = [...state.players].sort((a, b) => {
    if (b.coins !== a.coins) return b.coins - a.coins;
    if (b.totalCollected !== a.totalCollected) return b.totalCollected - a.totalCollected;
    if (a.bombHits !== b.bombHits) return a.bombHits - b.bombHits;
    return a.name.localeCompare(b.name);
  });

  return sorted.map((p, idx) => ({
    playerId: p.id,
    name: p.name,
    avatar: p.avatar,
    color: p.color,
    score: p.coins,
    rank: idx + 1,
  }));
}
