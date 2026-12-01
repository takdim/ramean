import type { AvatarId, GameResult, PlayerPublic } from '@ramean/shared';
import { normalizeStickInput } from '../_shared/input';
import { createSeededRng, type SeededRng } from '../_shared/prng';
import {
  REBUT_PETAK_CONFIG,
  TEAM_PALETTE,
  getGridDimensions,
  type RebutPetakConfig,
} from './config';

export type PetakPhase = 'countdown' | 'playing' | 'overtime' | 'zoomout' | 'finished';

export type PetakPickupKind = 'golden_tile' | 'paint_bomb' | 'shield';

export interface PetakTile {
  col: number;
  row: number;
  /** Owner key: playerId in FFA mode, or teamId ('team-A' | 'team-B') in team mode. */
  ownerId: string | null;
  /** Visual player color of the claimer (shows team color family in team mode). */
  ownerColor: string | null;
  /** Pattern index (0..7) for colorblind overlay. */
  patternIndex: number;
  lockTimerSec: number;
  golden: boolean;
  /** True when claimed during 10s Sudden-Death Overtime (counts 2x). */
  overtimeDouble: boolean;
  popTimerSec: number;
}

export interface PetakPickup {
  id: number;
  kind: PetakPickupKind;
  col: number;
  row: number;
  spawnedAtSec: number;
}

export interface PetakPlayerEntity {
  playerId: string;
  ownerKey: string; // playerId (FFA) or teamId (teamMode)
  teamId: 'team-A' | 'team-B' | null;
  name: string;
  avatar: AvatarId;
  color: string;
  patternIndex: number;

  // Spatial (in tile coordinates: [0..cols] x [0..rows])
  x: number;
  y: number;
  vx: number;
  vy: number;
  kbVx: number;
  kbVy: number;
  facingX: number;
  facingY: number;

  // Input (raw & host-smoothed)
  rawInputX: number;
  rawInputY: number;
  smoothX: number;
  smoothY: number;

  // Dash
  dashTimerSec: number;
  dashCooldownSec: number;
  dashDirX: number;
  dashDirY: number;

  // Scoring & stats
  score: number; // live owned score (golden=3, overtime=2x; shared in teamMode)
  ownedTiles: number; // raw tile count owned by this ownerKey
  areaPct: number; // 0..100 integer percentage of total arena tiles
  totalClaimed: number; // cumulative tiles claimed across match
  currentStreak: number;
  streakTimerSec: number;
  bestStreak: number;
  rank: number;
  rubberBandActive: boolean;
}

export interface LoggedPetakInput {
  tick: number;
  playerId: string;
  kind: 'stick' | 'dash';
  x?: number;
  y?: number;
}

export type PetakSimEvent =
  | { type: 'countdown_tick'; secondsLeft: number }
  | { type: 'match_go' }
  | {
      type: 'tile_claimed';
      playerId: string;
      col: number;
      row: number;
      previousOwnerKey: string | null;
      golden: boolean;
      streak: number;
    }
  | { type: 'dash_start'; playerId: string }
  | {
      type: 'pickup_spawned';
      pickup: PetakPickup;
    }
  | {
      type: 'pickup_collected';
      playerId: string;
      kind: PetakPickupKind;
      col: number;
      row: number;
      affectedCount: number;
    }
  | { type: 'overtime_start' }
  | { type: 'zoomout_start'; winnerOwnerKeys: string[] }
  | { type: 'match_finished' };

export interface PetakMatchSummary {
  cols: number;
  rows: number;
  totalTiles: number;
  teamMode: boolean;
  wasOvertime: boolean;
  sharedWin: boolean;
  tiles: Array<{ color: string | null; golden: boolean; patternIndex: number }>;
  playerStats: Record<
    string,
    {
      areaPct: number;
      ownedTiles: number;
      totalClaimed: number;
      bestStreak: number;
      teamName?: string;
    }
  >;
}

export interface PetakState {
  seed: number;
  tick: number;
  config: RebutPetakConfig;
  rng: SeededRng;
  cols: number;
  rows: number;
  tiles: PetakTile[];
  pickups: PetakPickup[];
  nextPickupId: number;
  pickupSpawnTimerSec: number;
  phase: PetakPhase;
  countdownRemainingSec: number;
  lastCountdownInteger: number;
  timeRemainingSec: number;
  elapsedSec: number;
  zoomOutRemainingSec: number;
  wasOvertime: boolean;
  sharedWin: boolean;
  winnerOwnerKeys: string[];
  players: PetakPlayerEntity[];
}

export interface ClaimTileResult {
  claimed: boolean;
  blockedByLock: boolean;
  alreadyOwned: boolean;
  previousOwnerKey: string | null;
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

export function tileIndex(cols: number, col: number, row: number): number {
  return row * cols + col;
}

export function getTile(
  tiles: readonly PetakTile[],
  cols: number,
  rows: number,
  col: number,
  row: number,
): PetakTile | null {
  if (col < 0 || col >= cols || row < 0 || row >= rows) return null;
  return tiles[tileIndex(cols, col, row)] ?? null;
}

/**
 * Pure tile-claiming function.
 * - Re-stepping an already owned tile is a no-op.
 * - Locked opponent tiles cannot be claimed until lockTimerSec <= 0.
 * - Golden tiles lock for goldenLockSec (3s); normal tiles lock for tileLockSec (1.5s).
 */
export function claimTilePure(
  tile: PetakTile,
  ownerKey: string,
  ownerColor: string,
  patternIndex: number,
  options: {
    inOvertime: boolean;
    tileLockSec: number;
    goldenLockSec: number;
    tilePopDurationSec: number;
  },
): ClaimTileResult {
  if (tile.ownerId === ownerKey) {
    return {
      claimed: false,
      blockedByLock: false,
      alreadyOwned: true,
      previousOwnerKey: tile.ownerId,
    };
  }

  if (tile.ownerId !== null && tile.lockTimerSec > 0) {
    return {
      claimed: false,
      blockedByLock: true,
      alreadyOwned: false,
      previousOwnerKey: tile.ownerId,
    };
  }

  const previousOwnerKey = tile.ownerId;
  tile.ownerId = ownerKey;
  tile.ownerColor = ownerColor;
  tile.patternIndex = patternIndex;
  tile.lockTimerSec = tile.golden ? options.goldenLockSec : options.tileLockSec;
  tile.overtimeDouble = options.inOvertime;
  tile.popTimerSec = options.tilePopDurationSec;

  return {
    claimed: true,
    blockedByLock: false,
    alreadyOwned: false,
    previousOwnerKey,
  };
}

/**
 * Pure grid-line sweep returning every unique tile coordinate along segment (x0,y0) -> (x1,y1),
 * safely clamped inside [0..cols-1] x [0..rows-1] (including along arena wall edges).
 */
export function collectTilesAlongPath(
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  cols: number,
  rows: number,
): Array<{ col: number; row: number }> {
  const dist = Math.hypot(x1 - x0, y1 - y0);
  const steps = Math.max(1, Math.ceil(dist * 6));
  const seen = new Set<number>();
  const coords: Array<{ col: number; row: number }> = [];

  for (let i = 0; i <= steps; i += 1) {
    const t = i / steps;
    const x = x0 + (x1 - x0) * t;
    const y = y0 + (y1 - y0) * t;
    const col = clamp(Math.floor(x), 0, cols - 1);
    const row = clamp(Math.floor(y), 0, rows - 1);
    const idx = tileIndex(cols, col, row);
    if (!seen.has(idx)) {
      seen.add(idx);
      coords.push({ col, row });
    }
  }
  return coords;
}

/**
 * Pure 3x3 Bom Cat area claim centered at (centerCol, centerRow).
 * Respects locks on opponent tiles.
 */
export function claimArea3x3Pure(
  tiles: PetakTile[],
  cols: number,
  rows: number,
  centerCol: number,
  centerRow: number,
  ownerKey: string,
  ownerColor: string,
  patternIndex: number,
  radius: number,
  options: {
    inOvertime: boolean;
    tileLockSec: number;
    goldenLockSec: number;
    tilePopDurationSec: number;
  },
): Array<{ col: number; row: number; previousOwnerKey: string | null; golden: boolean }> {
  const claimed: Array<{
    col: number;
    row: number;
    previousOwnerKey: string | null;
    golden: boolean;
  }> = [];

  for (let dr = -radius; dr <= radius; dr += 1) {
    for (let dc = -radius; dc <= radius; dc += 1) {
      const tile = getTile(tiles, cols, rows, centerCol + dc, centerRow + dr);
      if (!tile) continue;
      const res = claimTilePure(tile, ownerKey, ownerColor, patternIndex, options);
      if (res.claimed) {
        claimed.push({
          col: tile.col,
          row: tile.row,
          previousOwnerKey: res.previousOwnerKey,
          golden: tile.golden,
        });
      }
    }
  }
  return claimed;
}

/**
 * Pure Perisai shield action: locks all tiles currently owned by `ownerKey`
 * within Euclidean/tile radius `radius` around (centerCol, centerRow) for `lockSec`.
 */
export function lockOwnedRadiusPure(
  tiles: PetakTile[],
  cols: number,
  rows: number,
  centerCol: number,
  centerRow: number,
  ownerKey: string,
  radius: number,
  lockSec: number,
): number {
  let lockedCount = 0;
  const rSq = radius * radius + 0.01;
  for (let dr = -radius; dr <= radius; dr += 1) {
    for (let dc = -radius; dc <= radius; dc += 1) {
      if (dc * dc + dr * dr > rSq) continue;
      const tile = getTile(tiles, cols, rows, centerCol + dc, centerRow + dr);
      if (!tile || tile.ownerId !== ownerKey) continue;
      tile.lockTimerSec = Math.max(tile.lockTimerSec, lockSec);
      tile.popTimerSec = Math.max(tile.popTimerSec, 0.2);
      lockedCount += 1;
    }
  }
  return lockedCount;
}

/**
 * Pure tile score calculation per ownerKey (normal=1, golden=3, overtime claim=2x).
 */
export function computeOwnerScoresPure(
  tiles: readonly PetakTile[],
  config: Pick<RebutPetakConfig, 'goldenScoreWeight' | 'overtimeScoreMult'>,
): {
  scoresByOwner: Map<string, number>;
  tileCountByOwner: Map<string, number>;
} {
  const scoresByOwner = new Map<string, number>();
  const tileCountByOwner = new Map<string, number>();

  for (const tile of tiles) {
    if (!tile.ownerId) continue;
    const base = tile.golden ? config.goldenScoreWeight : 1;
    const weight = tile.overtimeDouble ? base * config.overtimeScoreMult : base;
    scoresByOwner.set(tile.ownerId, (scoresByOwner.get(tile.ownerId) ?? 0) + weight);
    tileCountByOwner.set(tile.ownerId, (tileCountByOwner.get(tile.ownerId) ?? 0) + 1);
  }

  return { scoresByOwner, tileCountByOwner };
}

function createSpawnPoints(cols: number, rows: number, count: number): Array<{ x: number; y: number }> {
  const pts: Array<{ x: number; y: number }> = [];
  const cx = cols * 0.5;
  const cy = rows * 0.5;
  const rx = Math.max(1.5, cols * 0.34);
  const ry = Math.max(1.5, rows * 0.32);

  for (let i = 0; i < count; i += 1) {
    const angle = (i / Math.max(1, count)) * Math.PI * 2 - Math.PI * 0.75;
    pts.push({
      x: clamp(cx + Math.cos(angle) * rx, 1.2, cols - 1.2),
      y: clamp(cy + Math.sin(angle) * ry, 1.2, rows - 1.2),
    });
  }
  return pts;
}

export function createPetakState(
  players: PlayerPublic[],
  seed: number,
  configOverrides: Partial<RebutPetakConfig> = {},
): PetakState {
  const config: RebutPetakConfig = { ...REBUT_PETAK_CONFIG, ...configOverrides };
  const rng = createSeededRng(seed);
  const { cols, rows } = getGridDimensions(players.length, config);

  const tiles: PetakTile[] = [];
  for (let r = 0; r < rows; r += 1) {
    for (let c = 0; c < cols; c += 1) {
      tiles.push({
        col: c,
        row: r,
        ownerId: null,
        ownerColor: null,
        patternIndex: 0,
        lockTimerSec: 0,
        golden: false,
        overtimeDouble: false,
        popTimerSec: 0,
      });
    }
  }

  const spawns = createSpawnPoints(cols, rows, players.length);
  const entities: PetakPlayerEntity[] = players.map((p, idx) => {
    const spawn = spawns[idx]!;
    const teamId: 'team-A' | 'team-B' | null = config.teamMode
      ? idx % 2 === 0
        ? 'team-A'
        : 'team-B'
      : null;
    const ownerKey = teamId ?? p.id;
    const teamColors =
      teamId === 'team-A'
        ? TEAM_PALETTE.A.colors
        : teamId === 'team-B'
          ? TEAM_PALETTE.B.colors
          : null;
    const color = teamColors
      ? teamColors[Math.floor(idx / 2) % teamColors.length]!
      : p.color;
    const patternIndex = teamId === 'team-A' ? 0 : teamId === 'team-B' ? 1 : idx % 8;

    return {
      playerId: p.id,
      ownerKey,
      teamId,
      name: p.name,
      avatar: p.avatar,
      color,
      patternIndex,
      x: spawn.x,
      y: spawn.y,
      vx: 0,
      vy: 0,
      kbVx: 0,
      kbVy: 0,
      facingX: spawn.x < cols * 0.5 ? 1 : -1,
      facingY: 0,
      rawInputX: 0,
      rawInputY: 0,
      smoothX: 0,
      smoothY: 0,
      dashTimerSec: 0,
      dashCooldownSec: 0,
      dashDirX: 1,
      dashDirY: 0,
      score: 0,
      ownedTiles: 0,
      areaPct: 0,
      totalClaimed: 0,
      currentStreak: 0,
      streakTimerSec: 0,
      bestStreak: 0,
      rank: idx + 1,
      rubberBandActive: false,
    };
  });

  // Claim each player's starting tile immediately so everyone starts visible on the board
  for (const player of entities) {
    const col = clamp(Math.floor(player.x), 0, cols - 1);
    const row = clamp(Math.floor(player.y), 0, rows - 1);
    const startTile = getTile(tiles, cols, rows, col, row);
    if (startTile) {
      startTile.ownerId = player.ownerKey;
      startTile.ownerColor = player.color;
      startTile.patternIndex = player.patternIndex;
      startTile.lockTimerSec = 0;
    }
  }

  const state: PetakState = {
    seed: seed >>> 0,
    tick: 0,
    config,
    rng,
    cols,
    rows,
    tiles,
    pickups: [],
    nextPickupId: 1,
    pickupSpawnTimerSec: config.pickupSpawnIntervalSec * 0.6,
    phase: config.countdownSec > 0 ? 'countdown' : 'playing',
    countdownRemainingSec: config.countdownSec,
    lastCountdownInteger: Math.ceil(config.countdownSec),
    timeRemainingSec: config.matchDurationSec,
    elapsedSec: 0,
    zoomOutRemainingSec: config.endZoomOutSec,
    wasOvertime: false,
    sharedWin: false,
    winnerOwnerKeys: [],
    players: entities,
  };

  recalculateScoresAndRanks(state);
  return state;
}

export function setPetakStick(
  state: PetakState,
  playerId: string,
  rawX: number,
  rawY: number,
): void {
  const player = state.players.find((p) => p.playerId === playerId);
  if (!player) return;
  const norm = normalizeStickInput(rawX, rawY, 0.12);
  player.rawInputX = norm.inputX;
  player.rawInputY = norm.inputY;
  if (norm.active) {
    player.facingX = norm.facingX;
    player.facingY = norm.facingY;
  }
}

export function triggerPetakDash(state: PetakState, playerId: string): boolean {
  if (state.phase !== 'playing' && state.phase !== 'overtime') return false;
  const player = state.players.find((p) => p.playerId === playerId);
  if (!player || player.dashCooldownSec > 0 || player.dashTimerSec > 0) return false;

  const stickMag = Math.hypot(player.smoothX, player.smoothY);
  if (stickMag > 0.15) {
    player.dashDirX = player.smoothX / stickMag;
    player.dashDirY = player.smoothY / stickMag;
  } else {
    const faceMag = Math.hypot(player.facingX, player.facingY) || 1;
    player.dashDirX = player.facingX / faceMag;
    player.dashDirY = player.facingY / faceMag;
  }

  player.dashTimerSec = state.config.dashDurationSec;
  player.dashCooldownSec = state.config.dashCooldownSec;
  return true;
}

export function recalculateScoresAndRanks(state: PetakState): void {
  const { scoresByOwner, tileCountByOwner } = computeOwnerScoresPure(
    state.tiles,
    state.config,
  );
  const totalTiles = Math.max(1, state.cols * state.rows);

  let maxScore = 0;
  for (const p of state.players) {
    p.score = scoresByOwner.get(p.ownerKey) ?? 0;
    p.ownedTiles = tileCountByOwner.get(p.ownerKey) ?? 0;
    p.areaPct = Math.round((p.ownedTiles / totalTiles) * 100);
    if (p.score > maxScore) maxScore = p.score;
  }

  // Update rubber-banding eligibility (< 50% of leader score)
  for (const p of state.players) {
    p.rubberBandActive =
      state.config.rubberBandEnabled &&
      maxScore >= 4 &&
      p.score < maxScore * state.config.rubberBandThresholdRatio;
  }

  // Rank players with shared ranks on exact score ties
  const sorted = [...state.players].sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    if (b.totalClaimed !== a.totalClaimed) return b.totalClaimed - a.totalClaimed;
    return a.playerId.localeCompare(b.playerId);
  });

  let currentRank = 1;
  for (let i = 0; i < sorted.length; i += 1) {
    const p = sorted[i]!;
    if (i > 0 && p.score < sorted[i - 1]!.score) {
      currentRank = i + 1;
    }
    p.rank = currentRank;
  }
}

function recordPlayerClaim(
  state: PetakState,
  player: PetakPlayerEntity,
  col: number,
  row: number,
  previousOwnerKey: string | null,
  golden: boolean,
  events: PetakSimEvent[],
): void {
  player.totalClaimed += 1;
  player.currentStreak += 1;
  player.streakTimerSec = state.config.streakWindowSec;
  if (player.currentStreak > player.bestStreak) {
    player.bestStreak = player.currentStreak;
  }

  events.push({
    type: 'tile_claimed',
    playerId: player.playerId,
    col,
    row,
    previousOwnerKey,
    golden,
    streak: player.currentStreak,
  });
}

function spawnSeededPickup(state: PetakState, events: PetakSimEvent[]): void {
  if (state.pickups.length >= state.config.maxActivePickups) return;

  const occupied = new Set<number>();
  for (const pk of state.pickups) {
    occupied.add(tileIndex(state.cols, pk.col, pk.row));
  }
  for (const pl of state.players) {
    const pc = clamp(Math.floor(pl.x), 0, state.cols - 1);
    const pr = clamp(Math.floor(pl.y), 0, state.rows - 1);
    occupied.add(tileIndex(state.cols, pc, pr));
  }

  const freeTiles: Array<{ col: number; row: number }> = [];
  for (const tile of state.tiles) {
    if (tile.golden) continue;
    const idx = tileIndex(state.cols, tile.col, tile.row);
    if (!occupied.has(idx)) {
      freeTiles.push({ col: tile.col, row: tile.row });
    }
  }
  if (freeTiles.length === 0) return;

  let chosen = freeTiles[state.rng.int(0, freeTiles.length - 1)]!;

  // Rubber-banding spawn bias: favor a free tile 2..4 tiles away from a trailing player
  const trailing = state.players.filter((p) => p.rubberBandActive);
  if (
    state.config.rubberBandEnabled &&
    trailing.length > 0 &&
    state.rng.next() < state.config.rubberBandSpawnBias
  ) {
    const targetPlayer = trailing[state.rng.int(0, trailing.length - 1)]!;
    const nearTiles = freeTiles.filter((ft) => {
      const d = Math.hypot(ft.col + 0.5 - targetPlayer.x, ft.row + 0.5 - targetPlayer.y);
      return d >= 1.5 && d <= 4.2;
    });
    if (nearTiles.length > 0) {
      chosen = nearTiles[state.rng.int(0, nearTiles.length - 1)]!;
    }
  }

  const kinds: PetakPickupKind[] = ['golden_tile', 'paint_bomb', 'shield'];
  const kind = kinds[state.rng.int(0, kinds.length - 1)]!;

  const pickup: PetakPickup = {
    id: state.nextPickupId++,
    kind,
    col: chosen.col,
    row: chosen.row,
    spawnedAtSec: state.elapsedSec,
  };
  state.pickups.push(pickup);
  events.push({ type: 'pickup_spawned', pickup });
}

function getTopTiedOwnerKeys(state: PetakState): string[] {
  let topScore = -1;
  const ownerScores = new Map<string, number>();
  for (const p of state.players) {
    ownerScores.set(p.ownerKey, p.score);
    if (p.score > topScore) topScore = p.score;
  }
  const winners: string[] = [];
  for (const [key, sc] of ownerScores.entries()) {
    if (sc === topScore) winners.push(key);
  }
  return winners;
}

/**
 * Advances the Rebut Petak simulation by ONE deterministic fixed timestep (1/60s).
 */
export function stepPetakSimulation(state: PetakState, dt: number): PetakSimEvent[] {
  const events: PetakSimEvent[] = [];
  if (state.phase === 'finished') return events;

  state.tick += 1;
  const cfg = state.config;

  // 1. Countdown phase (3-2-1)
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
      events.push({ type: 'match_go' });
    }
    return events;
  }

  // 2. Final slow zoom-out highlight phase
  if (state.phase === 'zoomout') {
    state.zoomOutRemainingSec = Math.max(0, state.zoomOutRemainingSec - dt);
    if (state.zoomOutRemainingSec <= 0) {
      state.phase = 'finished';
      events.push({ type: 'match_finished' });
    }
    return events;
  }

  // 3. Active gameplay (playing or 10s sudden-death overtime)
  const inOvertime = state.phase === 'overtime';
  state.elapsedSec += dt;
  state.timeRemainingSec = Math.max(0, state.timeRemainingSec - dt);

  // Decay tile locks & pop animations
  for (const tile of state.tiles) {
    if (tile.lockTimerSec > 0) tile.lockTimerSec = Math.max(0, tile.lockTimerSec - dt);
    if (tile.popTimerSec > 0) tile.popTimerSec = Math.max(0, tile.popTimerSec - dt);
  }

  // Spawn pickups periodically (~8s, max 2 active)
  state.pickupSpawnTimerSec -= dt;
  if (state.pickupSpawnTimerSec <= 0) {
    state.pickupSpawnTimerSec = cfg.pickupSpawnIntervalSec;
    spawnSeededPickup(state, events);
  }

  const claimOpts = {
    inOvertime,
    tileLockSec: cfg.tileLockSec,
    goldenLockSec: cfg.goldenLockSec,
    tilePopDurationSec: cfg.tilePopDurationSec,
  };

  // Move each player & claim tiles
  for (const p of state.players) {
    if (p.dashCooldownSec > 0) p.dashCooldownSec = Math.max(0, p.dashCooldownSec - dt);
    if (p.streakTimerSec > 0) {
      p.streakTimerSec = Math.max(0, p.streakTimerSec - dt);
      if (p.streakTimerSec <= 0) p.currentStreak = 0;
    }

    // Input smoothing
    const alpha = clamp(cfg.inputSmoothing * dt, 0, 1);
    p.smoothX += (p.rawInputX - p.smoothX) * alpha;
    p.smoothY += (p.rawInputY - p.smoothY) * alpha;

    const prevX = p.x;
    const prevY = p.y;

    const rbMult = p.rubberBandActive ? 1 + cfg.rubberBandSpeedBonus : 1;
    const speed = cfg.baseSpeed * rbMult;
    const isDashing = p.dashTimerSec > 0;

    if (isDashing) {
      p.dashTimerSec = Math.max(0, p.dashTimerSec - dt);
      p.vx = p.dashDirX * speed * cfg.dashSpeedMult;
      p.vy = p.dashDirY * speed * cfg.dashSpeedMult;
    } else {
      p.vx = p.smoothX * speed;
      p.vy = p.smoothY * speed;
    }

    // Decay soft knockback
    const kbDecay = Math.exp(-cfg.knockbackDamping * dt);
    p.kbVx *= kbDecay;
    p.kbVy *= kbDecay;

    // Integrate & clamp strictly inside arena boundaries
    const r = cfg.playerRadius;
    p.x = clamp(p.x + (p.vx + p.kbVx) * dt, r, state.cols - r);
    p.y = clamp(p.y + (p.vy + p.kbVy) * dt, r, state.rows - r);

    // Tile claiming: full swept path while dashing, or center tile while walking
    if (isDashing) {
      const swept = collectTilesAlongPath(prevX, prevY, p.x, p.y, state.cols, state.rows);
      for (const coord of swept) {
        const tile = getTile(state.tiles, state.cols, state.rows, coord.col, coord.row);
        if (!tile) continue;
        const res = claimTilePure(tile, p.ownerKey, p.color, p.patternIndex, claimOpts);
        if (res.claimed) {
          recordPlayerClaim(state, p, tile.col, tile.row, res.previousOwnerKey, tile.golden, events);
        }
      }
    } else {
      const col = clamp(Math.floor(p.x), 0, state.cols - 1);
      const row = clamp(Math.floor(p.y), 0, state.rows - 1);
      const tile = getTile(state.tiles, state.cols, state.rows, col, row);
      if (tile) {
        const res = claimTilePure(tile, p.ownerKey, p.color, p.patternIndex, claimOpts);
        if (res.claimed) {
          recordPlayerClaim(state, p, tile.col, tile.row, res.previousOwnerKey, tile.golden, events);
        }
      }
    }

    // Check pickup collection
    for (let i = state.pickups.length - 1; i >= 0; i -= 1) {
      const pk = state.pickups[i]!;
      const dist = Math.hypot(p.x - (pk.col + 0.5), p.y - (pk.row + 0.5));
      if (dist > cfg.playerRadius + cfg.pickupRadius) continue;

      state.pickups.splice(i, 1);
      let affectedCount = 0;

      if (pk.kind === 'golden_tile') {
        const tile = getTile(state.tiles, state.cols, state.rows, pk.col, pk.row);
        if (tile) {
          tile.golden = true;
          // Claim golden tile immediately for the collector (locks for 3s)
          const res = claimTilePure(tile, p.ownerKey, p.color, p.patternIndex, claimOpts);
          if (res.claimed) {
            recordPlayerClaim(state, p, tile.col, tile.row, res.previousOwnerKey, true, events);
          } else if (tile.ownerId === p.ownerKey) {
            tile.lockTimerSec = Math.max(tile.lockTimerSec, cfg.goldenLockSec);
          }
          affectedCount = 1;
        }
      } else if (pk.kind === 'paint_bomb') {
        const claimed = claimArea3x3Pure(
          state.tiles,
          state.cols,
          state.rows,
          pk.col,
          pk.row,
          p.ownerKey,
          p.color,
          p.patternIndex,
          cfg.paintBombRadius,
          claimOpts,
        );
        for (const item of claimed) {
          recordPlayerClaim(state, p, item.col, item.row, item.previousOwnerKey, item.golden, events);
        }
        affectedCount = claimed.length;
      } else if (pk.kind === 'shield') {
        affectedCount = lockOwnedRadiusPure(
          state.tiles,
          state.cols,
          state.rows,
          pk.col,
          pk.row,
          p.ownerKey,
          cfg.shieldRadius,
          cfg.shieldLockSec,
        );
      }

      events.push({
        type: 'pickup_collected',
        playerId: p.playerId,
        kind: pk.kind,
        col: pk.col,
        row: pk.row,
        affectedCount,
      });
    }
  }

  // Soft circle-vs-circle player collisions
  const minSep = cfg.playerRadius * 2;
  const minSepSq = minSep * minSep;
  for (let i = 0; i < state.players.length; i += 1) {
    const a = state.players[i]!;
    for (let j = i + 1; j < state.players.length; j += 1) {
      const b = state.players[j]!;
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const distSq = dx * dx + dy * dy;
      if (distSq >= minSepSq) continue;

      const dist = Math.sqrt(distSq) || 0.001;
      const nx = dx / dist;
      const ny = dy / dist;
      const overlap = minSep - dist;

      a.x = clamp(a.x - nx * overlap * 0.5, cfg.playerRadius, state.cols - cfg.playerRadius);
      a.y = clamp(a.y - ny * overlap * 0.5, cfg.playerRadius, state.rows - cfg.playerRadius);
      b.x = clamp(b.x + nx * overlap * 0.5, cfg.playerRadius, state.cols - cfg.playerRadius);
      b.y = clamp(b.y + ny * overlap * 0.5, cfg.playerRadius, state.rows - cfg.playerRadius);

      a.kbVx -= nx * cfg.knockbackImpulse;
      a.kbVy -= ny * cfg.knockbackImpulse;
      b.kbVx += nx * cfg.knockbackImpulse;
      b.kbVy += ny * cfg.knockbackImpulse;
    }
  }

  // Recompute live scores & ranks
  recalculateScoresAndRanks(state);

  // Check end-of-time / tie overtime transition
  if (state.timeRemainingSec <= 0) {
    const leaders = getTopTiedOwnerKeys(state);
    if (state.phase === 'playing' && leaders.length > 1) {
      // Tie at end of 75s -> 10s Sudden-Death Overtime (2x claims!)
      state.phase = 'overtime';
      state.wasOvertime = true;
      state.timeRemainingSec = cfg.overtimeDurationSec;
      events.push({ type: 'overtime_start' });
    } else {
      state.winnerOwnerKeys = leaders;
      state.sharedWin = leaders.length > 1;
      state.phase = cfg.endZoomOutSec > 0 ? 'zoomout' : 'finished';
      state.zoomOutRemainingSec = cfg.endZoomOutSec;
      events.push({ type: 'zoomout_start', winnerOwnerKeys: leaders });
      if (state.phase === 'finished') {
        events.push({ type: 'match_finished' });
      }
    }
  }

  return events;
}

export function buildPetakSummary(state: PetakState): PetakMatchSummary {
  recalculateScoresAndRanks(state);
  const playerStats: PetakMatchSummary['playerStats'] = {};
  for (const p of state.players) {
    playerStats[p.playerId] = {
      areaPct: p.areaPct,
      ownedTiles: p.ownedTiles,
      totalClaimed: p.totalClaimed,
      bestStreak: p.bestStreak,
      teamName:
        p.teamId === 'team-A'
          ? TEAM_PALETTE.A.name
          : p.teamId === 'team-B'
            ? TEAM_PALETTE.B.name
            : undefined,
    };
  }
  return {
    cols: state.cols,
    rows: state.rows,
    totalTiles: state.cols * state.rows,
    teamMode: state.config.teamMode,
    wasOvertime: state.wasOvertime,
    sharedWin: state.sharedWin,
    tiles: state.tiles.map((t) => ({
      color: t.ownerColor,
      golden: t.golden,
      patternIndex: t.patternIndex,
    })),
    playerStats,
  };
}

export function computePetakResults(state: PetakState): GameResult[] {
  recalculateScoresAndRanks(state);
  const sorted = [...state.players].sort((a, b) => {
    if (a.rank !== b.rank) return a.rank - b.rank;
    if (b.totalClaimed !== a.totalClaimed) return b.totalClaimed - a.totalClaimed;
    return a.name.localeCompare(b.name);
  });

  return sorted.map((p) => ({
    playerId: p.playerId,
    name: p.name,
    avatar: p.avatar,
    color: p.color,
    score: p.score,
    rank: p.rank,
  }));
}

export function replayPetakMatch(
  players: PlayerPublic[],
  seed: number,
  config: Partial<RebutPetakConfig>,
  inputLog: readonly LoggedPetakInput[],
  totalTicks: number,
): PetakState {
  const state = createPetakState(players, seed, config);
  let logIdx = 0;

  while (state.tick < totalTicks && state.phase !== 'finished') {
    while (logIdx < inputLog.length && inputLog[logIdx]!.tick <= state.tick) {
      const entry = inputLog[logIdx]!;
      if (entry.kind === 'stick') {
        setPetakStick(state, entry.playerId, entry.x ?? 0, entry.y ?? 0);
      } else {
        triggerPetakDash(state, entry.playerId);
      }
      logIdx += 1;
    }
    stepPetakSimulation(state, state.config.fixedDt);
  }

  return state;
}
