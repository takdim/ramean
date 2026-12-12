import type { AvatarId, GameResult, PlayerPublic } from '@ramean/shared';
import { createSeededRng, type SeededRng } from '../_shared/prng';
import {
  BOM_KAMPUNG_CONFIG,
  BOM_POWERUPS,
  BOM_SCORES,
  type BomArenaId,
  type BomKampungConfig,
  type BomModeId,
  type BomPowerUpType,
} from './config';
import {
  BOM_SPAWN_SLOTS,
  buildSuddenDeathSpiral,
  getBomArena,
  type BomArenaDef,
} from './levels';

export const FIXED_DT = 1 / 60;

export type BomTileKind = 'empty' | 'wall' | 'crate' | 'barrel' | 'iron';

export type BomExpression = 'happy' | 'panic' | 'angry' | 'shield' | 'hurt' | 'ghost';

export type BomSecondaryMode = 'throw' | 'kick' | 'dash' | 'cooldown' | 'ghost';

export interface BomPlayer {
  id: string;
  name: string;
  avatar: AvatarId;
  color: string;
  slotIndex: number;
  x: number; // tile-space X (0..cols-1, center of tile c is c)
  y: number; // tile-space Y (0..rows-1, center of tile r is r)
  z: number; // elevation for dash/hop animation
  facingX: number;
  facingY: number;
  stickX: number;
  stickY: number;
  alive: boolean;
  isGhost: boolean;
  ghostRailPos: number; // 0..perimeter length when patrolling border as ghost
  ghostThrowCooldown: number;
  respawnTimer: number;
  invulnTimer: number;
  maxBombs: number;
  fireRange: number;
  speedBonus: number;
  hasGlove: boolean;
  hasShield: boolean;
  hasSuperBomb: boolean;
  dashCooldown: number;
  dashTimer: number;
  dashDirX: number;
  dashDirY: number;
  portalCooldown: number;
  score: number;
  kos: number;
  selfKos: number;
  cratesBroken: number;
  powerUpsCollected: number;
  chainReactions: number;
  bombsKickedOrThrown: number;
  eliminatedAt: number | null;
  expression: BomExpression;
  bubbleText: string | null;
  bubbleTimer: number;
  walkPhase: number;
}

export interface BomBomb {
  id: string;
  ownerId: string;
  ownerColor: string;
  x: number;
  y: number;
  z: number;
  fuse: number;
  maxFuse: number;
  range: number;
  isSuper: boolean;
  isGhostBomb: boolean;
  isMercon: boolean;
  /** Sliding velocity when kicked or carried by conveyor */
  slideDx: number;
  slideDy: number;
  /** Parabolic 3D throw flight state */
  flying: boolean;
  flyStartX: number;
  flyStartY: number;
  flyTargetX: number;
  flyTargetY: number;
  flyElapsed: number;
  flyDuration: number;
  /** Players who started overlapping this bomb and may walk off it once */
  passableBy: string[];
  portalCooldown: number;
}

export interface BomBlastTile {
  col: number;
  row: number;
  isCenter: boolean;
  dir: 'center' | 'h' | 'v';
  color: string;
}

export interface BomExplosion {
  id: string;
  ownerId: string;
  timer: number;
  maxTimer: number;
  isChain: boolean;
  isBarrel: boolean;
  tiles: BomBlastTile[];
}

export interface BomPowerUpItem {
  id: string;
  col: number;
  row: number;
  type: BomPowerUpType;
  age: number;
  invulnTimer: number; // brief grace so same blast doesn't immediately burn fresh reveal
}

export interface BomCrownItem {
  col: number;
  row: number;
  age: number;
}

export interface BomFallingIron {
  id: string;
  col: number;
  row: number;
  warnTimer: number; // drops when <= 0
  maxWarn: number;
}

export interface BomDebrisParticle {
  id: string;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  color: number;
  age: number;
  maxAge: number;
}

export interface BomSimEvent {
  type:
    | 'place_bomb'
    | 'explode'
    | 'chain_reaction'
    | 'barrel_boom'
    | 'kick'
    | 'throw'
    | 'dash'
    | 'powerup'
    | 'shield_break'
    | 'portal'
    | 'ko'
    | 'crown'
    | 'sudden_death_start'
    | 'iron_drop'
    | 'mercon_rain';
  playerId?: string;
  victimId?: string;
  x?: number;
  y?: number;
  label?: string;
  intensity?: number;
}

export interface BomAwardEntry {
  emoji: string;
  title: string;
  playerName: string;
  playerColor: string;
  detail: string;
}

export interface BomPlayerStatSummary {
  playerId: string;
  name: string;
  color: string;
  score: number;
  rank: number;
  kos: number;
  cratesBroken: number;
  powerUpsCollected: number;
  chainReactions: number;
  bombsKickedOrThrown: number;
  selfKos: number;
  survived: boolean;
}

export interface BomKampungMatchSummary {
  arenaId: BomArenaId;
  arenaName: string;
  arenaEmoji: string;
  mode: BomModeId;
  durationSec: number;
  totalExplosions: number;
  totalChainReactions: number;
  suddenDeathTriggered: boolean;
  players: BomPlayerStatSummary[];
  awards: BomAwardEntry[];
}

export interface BomKampungState {
  cols: number;
  rows: number;
  arena: BomArenaDef;
  mode: BomModeId;
  config: BomKampungConfig;
  rng: SeededRng;
  grid: BomTileKind[][];
  players: BomPlayer[];
  bombs: BomBomb[];
  explosions: BomExplosion[];
  powerUps: BomPowerUpItem[];
  crown: BomCrownItem | null;
  crownSpawnTimer: number;
  fallingIrons: BomFallingIron[];
  debris: BomDebrisParticle[];
  suddenDeathActive: boolean;
  suddenDeathSpiral: Array<{ col: number; row: number }>;
  suddenDeathCursor: number;
  suddenDeathTickTimer: number;
  merconRainTimer: number;
  timeElapsed: number;
  timeLeft: number;
  matchDuration: number;
  finished: boolean;
  winnerId: string | null;
  totalExplosions: number;
  totalChainReactions: number;
  nextEntityId: number;
  bannerText: string | null;
  bannerTimer: number;
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function isSpawnSafeTile(col: number, row: number, usedSlots: Array<{ col: number; row: number }>): boolean {
  for (const s of usedSlots) {
    const manhattan = Math.abs(col - s.col) + Math.abs(row - s.row);
    if (manhattan <= 1) return true;
  }
  return false;
}

function getConveyorAt(arena: BomArenaDef, col: number, row: number) {
  return arena.conveyors.find((c) => c.col === col && c.row === row) ?? null;
}

function getPortalTarget(
  arena: BomArenaDef,
  col: number,
  row: number,
): { col: number; row: number; color: string } | null {
  for (const pair of arena.portals) {
    if (pair.a.col === col && pair.a.row === row) {
      return { col: pair.b.col, row: pair.b.row, color: pair.color };
    }
    if (pair.b.col === col && pair.b.row === row) {
      return { col: pair.a.col, row: pair.a.row, color: pair.color };
    }
  }
  return null;
}

function pickRandomPowerUp(rng: SeededRng): BomPowerUpType {
  const roll = rng.next();
  if (roll < 0.25) return 'bomb';
  if (roll < 0.50) return 'fire';
  if (roll < 0.68) return 'speed';
  if (roll < 0.80) return 'glove';
  if (roll < 0.91) return 'shield';
  return 'super';
}

function sayBubble(player: BomPlayer, text: string, duration = 1.4): void {
  player.bubbleText = text;
  player.bubbleTimer = duration;
}

export function createBomKampungState(
  players: PlayerPublic[],
  options: {
    arenaId?: BomArenaId;
    mode?: BomModeId;
    seed?: number;
    config?: Partial<BomKampungConfig>;
  } = {},
): BomKampungState {
  const config: BomKampungConfig = { ...BOM_KAMPUNG_CONFIG, ...(options.config ?? {}) };
  const arena = getBomArena(options.arenaId ?? 'gang-senggol');
  const mode: BomModeId = options.mode ?? 'battle';
  const rng = createSeededRng(options.seed ?? 133742);
  const cols = config.gridCols;
  const rows = config.gridRows;

  // Build empty + border + interior checkerboard pillars
  const grid: BomTileKind[][] = Array.from({ length: rows }, (_, r) =>
    Array.from({ length: cols }, (_, c) => {
      if (r === 0 || r === rows - 1 || c === 0 || c === cols - 1) return 'wall';
      if (r % 2 === 0 && c % 2 === 0) return 'wall';
      return 'empty';
    }),
  );

  // Place explosive barrels for Benteng Mercon
  for (const b of arena.barrelTiles) {
    if (b.row > 0 && b.row < rows - 1 && b.col > 0 && b.col < cols - 1) {
      grid[b.row]![b.col] = 'barrel';
    }
  }

  // Gather active spawn slots
  const count = Math.max(1, Math.min(players.length, BOM_SPAWN_SLOTS.length));
  const usedSlots = BOM_SPAWN_SLOTS.slice(0, count);

  const isHazardTile = (col: number, row: number): boolean => {
    if (arena.portals.some((p) => (p.a.col === col && p.a.row === row) || (p.b.col === col && p.b.row === row))) {
      return true;
    }
    if (arena.conveyors.some((cv) => cv.col === col && cv.row === row)) {
      return true;
    }
    return false;
  };

  // Fill destructible crates on open non-safe, non-hazard tiles
  for (let r = 1; r < rows - 1; r++) {
    for (let c = 1; c < cols - 1; c++) {
      if (grid[r]![c] !== 'empty') continue;
      if (isSpawnSafeTile(c, r, usedSlots)) continue;
      if (isHazardTile(c, r)) continue;
      if (rng.next() < arena.crateDensity) {
        grid[r]![c] = 'crate';
      }
    }
  }

  // Guarantee at least a few crates near center alley on Gang Senggol
  if (arena.id === 'gang-senggol') {
    const bonusSpots = [
      { col: 5, row: 5 },
      { col: 6, row: 5 },
      { col: 7, row: 5 },
    ];
    for (const s of bonusSpots) {
      if (grid[s.row]![s.col] === 'empty' && !isSpawnSafeTile(s.col, s.row, usedSlots)) {
        grid[s.row]![s.col] = 'crate';
      }
    }
  }

  const bomPlayers: BomPlayer[] = players.slice(0, BOM_SPAWN_SLOTS.length).map((p, idx) => {
    const slot = BOM_SPAWN_SLOTS[idx]!;
    const cx = Math.floor(cols / 2);
    const cy = Math.floor(rows / 2);
    const dx = cx - slot.col;
    const dy = cy - slot.row;
    const facingX = Math.abs(dx) >= Math.abs(dy) ? Math.sign(dx) || 1 : 0;
    const facingY = Math.abs(dy) > Math.abs(dx) ? Math.sign(dy) || 1 : 0;

    return {
      id: p.id,
      name: p.name,
      avatar: p.avatar,
      color: p.color,
      slotIndex: idx,
      x: slot.col,
      y: slot.row,
      z: 0,
      facingX,
      facingY,
      stickX: 0,
      stickY: 0,
      alive: true,
      isGhost: false,
      ghostRailPos: idx * 6,
      ghostThrowCooldown: 0,
      respawnTimer: 0,
      invulnTimer: 1.0,
      maxBombs: 1,
      fireRange: 2,
      speedBonus: 0,
      hasGlove: false,
      hasShield: false,
      hasSuperBomb: false,
      dashCooldown: 0,
      dashTimer: 0,
      dashDirX: facingX,
      dashDirY: facingY,
      portalCooldown: 0,
      score: 0,
      kos: 0,
      selfKos: 0,
      cratesBroken: 0,
      powerUpsCollected: 0,
      chainReactions: 0,
      bombsKickedOrThrown: 0,
      eliminatedAt: null,
      expression: 'happy',
      bubbleText: null,
      bubbleTimer: 0,
      walkPhase: 0,
    };
  });

  const matchDuration = mode === 'chaos' ? config.chaosDurationSec : config.battleDurationSec;

  return {
    cols,
    rows,
    arena,
    mode,
    config,
    rng,
    grid,
    players: bomPlayers,
    bombs: [],
    explosions: [],
    powerUps: [],
    crown: null,
    crownSpawnTimer: mode === 'chaos' ? 14 : 24,
    fallingIrons: [],
    debris: [],
    suddenDeathActive: false,
    suddenDeathSpiral: buildSuddenDeathSpiral(cols, rows),
    suddenDeathCursor: 0,
    suddenDeathTickTimer: 0,
    merconRainTimer: arena.merconRainIntervalSec > 0 ? arena.merconRainIntervalSec : 9999,
    timeElapsed: 0,
    timeLeft: matchDuration,
    matchDuration,
    finished: false,
    winnerId: null,
    totalExplosions: 0,
    totalChainReactions: 0,
    nextEntityId: 1,
    bannerText: `${arena.emoji} ${arena.name} · Siap Ledakkan Kampung!`,
    bannerTimer: 2.5,
  };
}

export function setBomPlayerStick(
  state: BomKampungState,
  playerId: string,
  x: number,
  y: number,
): void {
  const player = state.players.find((p) => p.id === playerId);
  if (!player) return;
  const mag = Math.hypot(x, y);
  if (mag < 0.14) {
    player.stickX = 0;
    player.stickY = 0;
    return;
  }
  const scale = mag > 1 ? 1 / mag : 1;
  player.stickX = x * scale;
  player.stickY = y * scale;
  if (Math.abs(player.stickX) >= Math.abs(player.stickY)) {
    player.facingX = player.stickX >= 0 ? 1 : -1;
    player.facingY = 0;
  } else {
    player.facingX = 0;
    player.facingY = player.stickY >= 0 ? 1 : -1;
  }
}

function getTile(state: BomKampungState, col: number, row: number): BomTileKind {
  if (col < 0 || col >= state.cols || row < 0 || row >= state.rows) return 'wall';
  return state.grid[row]![col]!;
}

function isTileWalkable(state: BomKampungState, col: number, row: number): boolean {
  return getTile(state, col, row) === 'empty';
}

function getBombAtTile(state: BomKampungState, col: number, row: number): BomBomb | undefined {
  return state.bombs.find(
    (b) => !b.flying && Math.round(b.x) === col && Math.round(b.y) === row,
  );
}

function isBlockedForPlayer(
  state: BomKampungState,
  player: BomPlayer,
  col: number,
  row: number,
): boolean {
  if (!isTileWalkable(state, col, row)) return true;
  const bomb = getBombAtTile(state, col, row);
  if (bomb && !bomb.passableBy.includes(player.id)) return true;
  return false;
}

function getActiveBombCount(state: BomKampungState, playerId: string): number {
  return state.bombs.filter((b) => b.ownerId === playerId && !b.isGhostBomb).length;
}

/**
 * Computes what pressing button B will do right now for HUD/controller labeling.
 */
export function getBomSecondaryMode(state: BomKampungState, player: BomPlayer): BomSecondaryMode {
  if (player.isGhost) return 'ghost';
  if (!player.alive) return 'cooldown';
  const pc = Math.round(player.x);
  const pr = Math.round(player.y);
  const onBomb = getBombAtTile(state, pc, pr);
  if (onBomb) return 'throw';

  const frontCol = pc + (player.facingX || 0);
  const frontRow = pr + (player.facingY || 0);
  const frontBomb = getBombAtTile(state, frontCol, frontRow);
  if (frontBomb) {
    return player.hasGlove ? 'throw' : 'kick';
  }
  return player.dashCooldown <= 0 ? 'dash' : 'cooldown';
}

function computeThrowLanding(
  state: BomKampungState,
  startCol: number,
  startRow: number,
  dx: number,
  dy: number,
  dist: number,
): { col: number; row: number } {
  let targetCol = clamp(startCol + dx * dist, 1, state.cols - 2);
  let targetRow = clamp(startRow + dy * dist, 1, state.rows - 2);

  // If landing tile is blocked, bounce up to 4 steps forward/around to find an empty landing spot
  for (let attempt = 0; attempt < 5; attempt++) {
    const c = clamp(targetCol + dx * attempt, 1, state.cols - 2);
    const r = clamp(targetRow + dy * attempt, 1, state.rows - 2);
    if (isTileWalkable(state, c, r) && !getBombAtTile(state, c, r)) {
      return { col: c, row: r };
    }
  }
  for (let attempt = 1; attempt <= dist; attempt++) {
    const c = clamp(targetCol - dx * attempt, 1, state.cols - 2);
    const r = clamp(targetRow - dy * attempt, 1, state.rows - 2);
    if (isTileWalkable(state, c, r) && !getBombAtTile(state, c, r)) {
      return { col: c, row: r };
    }
  }
  return { col: targetCol, row: targetRow };
}

/**
 * Button A: Place bomb (or throw ghost bomb when eliminated in Battle Royale).
 */
export function triggerBomPlace(
  state: BomKampungState,
  playerId: string,
  events: BomSimEvent[],
): boolean {
  if (state.finished) return false;
  const player = state.players.find((p) => p.id === playerId);
  if (!player) return false;

  // Revenge Ghost bomb throw from the border!
  if (player.isGhost) {
    if (player.ghostThrowCooldown > 0) return false;
    const pc = Math.round(player.x);
    const pr = Math.round(player.y);
    let dx = 0;
    let dy = 0;
    if (pr <= 0) dy = 1;
    else if (pr >= state.rows - 1) dy = -1;
    else if (pc <= 0) dx = 1;
    else dx = -1;

    const landing = computeThrowLanding(state, pc, pr, dx, dy, 3);
    const bomb: BomBomb = {
      id: `bomb-${state.nextEntityId++}`,
      ownerId: player.id,
      ownerColor: player.color,
      x: player.x,
      y: player.y,
      z: 0.4,
      fuse: state.config.bombFuseSec * 0.9,
      maxFuse: state.config.bombFuseSec * 0.9,
      range: 2,
      isSuper: false,
      isGhostBomb: true,
      isMercon: false,
      slideDx: 0,
      slideDy: 0,
      flying: true,
      flyStartX: player.x,
      flyStartY: player.y,
      flyTargetX: landing.col,
      flyTargetY: landing.row,
      flyElapsed: 0,
      flyDuration: 0.48,
      passableBy: [],
      portalCooldown: 0,
    };
    state.bombs.push(bomb);
    player.ghostThrowCooldown = state.config.ghostThrowCooldownSec;
    player.bombsKickedOrThrown += 1;
    sayBubble(player, '👻 TERIMA INI!', 1.2);
    events.push({ type: 'throw', playerId: player.id, x: player.x, y: player.y });
    return true;
  }

  if (!player.alive) return false;
  if (getActiveBombCount(state, player.id) >= player.maxBombs) return false;

  const col = clamp(Math.round(player.x), 1, state.cols - 2);
  const row = clamp(Math.round(player.y), 1, state.rows - 2);
  if (!isTileWalkable(state, col, row)) return false;
  if (getBombAtTile(state, col, row)) return false;

  const overlappingIds = state.players
    .filter((p) => p.alive && Math.hypot(p.x - col, p.y - row) < 0.78)
    .map((p) => p.id);

  const bomb: BomBomb = {
    id: `bomb-${state.nextEntityId++}`,
    ownerId: player.id,
    ownerColor: player.color,
    x: col,
    y: row,
    z: 0,
    fuse: state.config.bombFuseSec,
    maxFuse: state.config.bombFuseSec,
    range: player.fireRange,
    isSuper: player.hasSuperBomb,
    isGhostBomb: false,
    isMercon: false,
    slideDx: 0,
    slideDy: 0,
    flying: false,
    flyStartX: col,
    flyStartY: row,
    flyTargetX: col,
    flyTargetY: row,
    flyElapsed: 0,
    flyDuration: 0,
    passableBy: overlappingIds,
    portalCooldown: 0,
  };

  state.bombs.push(bomb);
  events.push({ type: 'place_bomb', playerId: player.id, x: col, y: row });
  return true;
}

/**
 * Button B: Contextual 3-in-1 active mechanic:
 * 1) Throw Bomb 3D (parabolic arc over walls) when standing on a bomb or wearing Glove near a bomb
 * 2) Kick Bomb (sliding fast across tiles & portals) when facing an adjacent bomb
 * 3) Dodge Dash (quick escape burst) when no bomb is in front
 */
export function triggerBomSecondary(
  state: BomKampungState,
  playerId: string,
  events: BomSimEvent[],
): boolean {
  if (state.finished) return false;
  const player = state.players.find((p) => p.id === playerId);
  if (!player) return false;
  if (player.isGhost) {
    // Allow B to also throw ghost bomb for convenience
    return triggerBomPlace(state, playerId, events);
  }
  if (!player.alive) return false;

  const dx = player.facingX || (player.facingY === 0 ? 1 : 0);
  const dy = player.facingY;
  const pc = Math.round(player.x);
  const pr = Math.round(player.y);

  // 1) Standing on a bomb -> Parabolic 3D Throw!
  const onBomb = getBombAtTile(state, pc, pr);
  if (onBomb) {
    const landing = computeThrowLanding(
      state,
      pc,
      pr,
      dx,
      dy,
      state.config.throwDistanceTiles + (player.hasGlove ? 1 : 0),
    );
    onBomb.flying = true;
    onBomb.slideDx = 0;
    onBomb.slideDy = 0;
    onBomb.flyStartX = onBomb.x;
    onBomb.flyStartY = onBomb.y;
    onBomb.flyTargetX = landing.col;
    onBomb.flyTargetY = landing.row;
    onBomb.flyElapsed = 0;
    onBomb.flyDuration = state.config.throwFlightSec;
    onBomb.passableBy = [];
    player.bombsKickedOrThrown += 1;
    player.score += BOM_SCORES.kickOrThrow;
    player.expression = 'angry';
    sayBubble(player, '🧤 LEMPAR 3D!', 1.1);
    events.push({ type: 'throw', playerId: player.id, x: onBomb.x, y: onBomb.y });
    return true;
  }

  // 2) Facing an adjacent bomb -> Throw (with Glove) or Kick!
  const frontCol = pc + dx;
  const frontRow = pr + dy;
  const frontBomb = getBombAtTile(state, frontCol, frontRow);
  if (frontBomb) {
    if (player.hasGlove) {
      const landing = computeThrowLanding(
        state,
        frontCol,
        frontRow,
        dx,
        dy,
        state.config.throwDistanceTiles + 1,
      );
      frontBomb.flying = true;
      frontBomb.slideDx = 0;
      frontBomb.slideDy = 0;
      frontBomb.flyStartX = frontBomb.x;
      frontBomb.flyStartY = frontBomb.y;
      frontBomb.flyTargetX = landing.col;
      frontBomb.flyTargetY = landing.row;
      frontBomb.flyElapsed = 0;
      frontBomb.flyDuration = state.config.throwFlightSec;
      frontBomb.passableBy = [];
      player.bombsKickedOrThrown += 1;
      player.score += BOM_SCORES.kickOrThrow;
      player.expression = 'angry';
      sayBubble(player, '🥊 LEMPAR JAUH!', 1.1);
      events.push({ type: 'throw', playerId: player.id, x: frontBomb.x, y: frontBomb.y });
      return true;
    }

    // Kick bomb sliding across the floor!
    const nextC = frontCol + dx;
    const nextR = frontRow + dy;
    if (isTileWalkable(state, nextC, nextR) && !getBombAtTile(state, nextC, nextR)) {
      frontBomb.slideDx = dx;
      frontBomb.slideDy = dy;
      frontBomb.passableBy = [];
      player.bombsKickedOrThrown += 1;
      player.score += BOM_SCORES.kickOrThrow;
      player.expression = 'angry';
      sayBubble(player, '🥾 TENDANG!', 1.0);
      events.push({ type: 'kick', playerId: player.id, x: frontBomb.x, y: frontBomb.y });
      return true;
    }
  }

  // 3) Dodge Dash!
  if (player.dashCooldown <= 0) {
    const dirLen = Math.hypot(player.stickX, player.stickY);
    player.dashDirX = dirLen > 0.2 ? player.stickX / dirLen : dx;
    player.dashDirY = dirLen > 0.2 ? player.stickY / dirLen : dy;
    player.dashTimer = state.config.dashDurationSec;
    player.dashCooldown = state.config.dashCooldownSec;
    sayBubble(player, '💨 WUSS!', 0.8);
    events.push({ type: 'dash', playerId: player.id, x: player.x, y: player.y });
    return true;
  }

  return false;
}

function spawnDebris(
  state: BomKampungState,
  col: number,
  row: number,
  color: number,
  count = 6,
): void {
  for (let i = 0; i < count; i++) {
    const angle = state.rng.range(0, Math.PI * 2);
    const spd = state.rng.range(1.6, 4.4);
    state.debris.push({
      id: `deb-${state.nextEntityId++}`,
      x: col + state.rng.range(-0.2, 0.2),
      y: row + state.rng.range(-0.2, 0.2),
      z: 0.45,
      vx: Math.cos(angle) * spd,
      vy: Math.sin(angle) * spd,
      vz: state.rng.range(3.5, 6.8),
      color,
      age: 0,
      maxAge: state.rng.range(0.45, 0.78),
    });
  }
}

function detonateBarrel3x3(
  state: BomKampungState,
  col: number,
  row: number,
  ownerId: string,
  events: BomSimEvent[],
): void {
  state.grid[row]![col] = 'empty';
  spawnDebris(state, col, row, 0xff5400, 10);
  const tiles: BomBlastTile[] = [];
  for (let dr = -1; dr <= 1; dr++) {
    for (let dc = -1; dc <= 1; dc++) {
      const c = col + dc;
      const r = row + dr;
      const t = getTile(state, c, r);
      if (t === 'wall' || t === 'iron') continue;
      tiles.push({
        col: c,
        row: r,
        isCenter: dc === 0 && dr === 0,
        dir: dc === 0 && dr === 0 ? 'center' : Math.abs(dc) >= Math.abs(dr) ? 'h' : 'v',
        color: '#FF3B30',
      });
      if (t === 'crate') {
        breakCrate(state, c, r, ownerId);
      } else if (t === 'barrel') {
        detonateBarrel3x3(state, c, r, ownerId, events);
      }
      // Trigger bombs inside 3x3
      const otherBomb = getBombAtTile(state, c, r);
      if (otherBomb && otherBomb.fuse > 0.05) {
        otherBomb.fuse = 0.04;
      }
    }
  }
  state.explosions.push({
    id: `exp-${state.nextEntityId++}`,
    ownerId,
    timer: state.config.explosionDurationSec * 1.15,
    maxTimer: state.config.explosionDurationSec * 1.15,
    isChain: true,
    isBarrel: true,
    tiles,
  });
  state.totalExplosions += 1;
  state.bannerText = '🧨 TONG MESIU MELEDAK 3×3!';
  state.bannerTimer = 2.0;
  events.push({ type: 'barrel_boom', playerId: ownerId, x: col, y: row, intensity: 1.4 });
}

function breakCrate(
  state: BomKampungState,
  col: number,
  row: number,
  ownerId: string,
): void {
  state.grid[row]![col] = 'empty';
  spawnDebris(state, col, row, state.arena.palette.crateColor, 7);
  const owner = state.players.find((p) => p.id === ownerId);
  if (owner) {
    owner.cratesBroken += 1;
    owner.score += BOM_SCORES.crateBreak;
  }
  if (state.rng.next() < state.arena.powerUpDropChance) {
    state.powerUps.push({
      id: `pu-${state.nextEntityId++}`,
      col,
      row,
      type: pickRandomPowerUp(state.rng),
      age: 0,
      invulnTimer: state.config.explosionDurationSec + 0.15,
    });
  }
}

export function detonateBomb(
  state: BomKampungState,
  bomb: BomBomb,
  isChain: boolean,
  events: BomSimEvent[],
): void {
  const idx = state.bombs.indexOf(bomb);
  if (idx >= 0) state.bombs.splice(idx, 1);

  const cx = clamp(Math.round(bomb.x), 1, state.cols - 2);
  const cy = clamp(Math.round(bomb.y), 1, state.rows - 2);
  const tiles: BomBlastTile[] = [
    { col: cx, row: cy, isCenter: true, dir: 'center', color: bomb.ownerColor },
  ];

  const chainedBombs: BomBomb[] = [];
  const dirs: Array<{ dc: number; dr: number; axis: 'h' | 'v' }> = [
    { dc: 1, dr: 0, axis: 'h' },
    { dc: -1, dr: 0, axis: 'h' },
    { dc: 0, dr: 1, axis: 'v' },
    { dc: 0, dr: -1, axis: 'v' },
  ];

  for (const d of dirs) {
    for (let step = 1; step <= bomb.range; step++) {
      const c = cx + d.dc * step;
      const r = cy + d.dr * step;
      const tile = getTile(state, c, r);
      if (tile === 'wall' || tile === 'iron') break;

      tiles.push({
        col: c,
        row: r,
        isCenter: false,
        dir: d.axis,
        color: bomb.isSuper ? '#FFD23F' : bomb.ownerColor,
      });

      // Destroy exposed power-ups (unless just revealed this blast)
      for (let i = state.powerUps.length - 1; i >= 0; i--) {
        const pu = state.powerUps[i]!;
        if (pu.col === c && pu.row === r && pu.invulnTimer <= 0) {
          state.powerUps.splice(i, 1);
        }
      }

      if (tile === 'barrel') {
        detonateBarrel3x3(state, c, r, bomb.ownerId, events);
        break;
      }

      if (tile === 'crate') {
        breakCrate(state, c, r, bomb.ownerId);
        if (!bomb.isSuper) break;
      }

      // Chain reaction with other active bombs!
      const other = getBombAtTile(state, c, r);
      if (other && !chainedBombs.includes(other)) {
        chainedBombs.push(other);
      }
    }
  }

  state.explosions.push({
    id: `exp-${state.nextEntityId++}`,
    ownerId: bomb.ownerId,
    timer: state.config.explosionDurationSec,
    maxTimer: state.config.explosionDurationSec,
    isChain,
    isBarrel: false,
    tiles,
  });

  state.totalExplosions += 1;
  events.push({
    type: isChain ? 'chain_reaction' : 'explode',
    playerId: bomb.ownerId,
    x: cx,
    y: cy,
    intensity: bomb.isSuper ? 1.25 : 1.0,
  });

  if (chainedBombs.length > 0) {
    const owner = state.players.find((p) => p.id === bomb.ownerId);
    if (owner) {
      owner.chainReactions += chainedBombs.length;
      owner.score += BOM_SCORES.chainReaction * chainedBombs.length;
      sayBubble(owner, '⚡ BERANTAI!', 1.4);
    }
    state.totalChainReactions += chainedBombs.length;
    state.bannerText = '⚡ LEDAKAN BERANTAI!';
    state.bannerTimer = 1.8;
    for (const cb of chainedBombs) {
      if (state.bombs.includes(cb)) {
        detonateBomb(state, cb, true, events);
      }
    }
  }
}

function handlePlayerHit(
  state: BomKampungState,
  victim: BomPlayer,
  attackerId: string | null,
  isCrush: boolean,
  events: BomSimEvent[],
): void {
  if (!victim.alive) return;
  if (!isCrush && victim.invulnTimer > 0) return;

  // Helmet Shield blocks 1 non-crush explosion!
  if (!isCrush && victim.hasShield) {
    victim.hasShield = false;
    victim.invulnTimer = 1.35;
    victim.expression = 'shield';
    sayBubble(victim, '🛡️ HELM AMAN!', 1.3);
    events.push({ type: 'shield_break', playerId: victim.id, x: victim.x, y: victim.y });
    return;
  }

  victim.alive = false;
  victim.expression = 'hurt';
  victim.dashTimer = 0;
  spawnDebris(state, victim.x, victim.y, 0xffd23f, 8);

  if (attackerId && attackerId !== victim.id) {
    const attacker = state.players.find((p) => p.id === attackerId);
    if (attacker) {
      attacker.kos += 1;
      attacker.score += attacker.isGhost ? BOM_SCORES.ghostKoOpponent : BOM_SCORES.koOpponent;
      sayBubble(attacker, attacker.isGhost ? '👻 BALAS DENDAM!' : '💥 DUARRR!', 1.5);
      state.bannerText = `💥 ${attacker.name} MELEDAKKAN ${victim.name}!`;
      state.bannerTimer = 2.2;
    }
  } else if (attackerId === victim.id) {
    victim.selfKos += 1;
    state.bannerText = `😅 ${victim.name} KENA BOM SENDIRI!`;
    state.bannerTimer = 2.0;
  } else if (isCrush) {
    state.bannerText = `🧱 ${victim.name} KETIMPA TEMBOK BESI!`;
    state.bannerTimer = 2.0;
  }

  events.push({
    type: 'ko',
    playerId: attackerId ?? undefined,
    victimId: victim.id,
    x: victim.x,
    y: victim.y,
  });

  if (state.mode === 'chaos') {
    victim.respawnTimer = state.config.chaosRespawnSec;
  } else {
    // Battle Royale: turn into Revenge Ghost patrolling the border!
    victim.eliminatedAt = state.timeElapsed;
    victim.isGhost = true;
    victim.expression = 'ghost';
    victim.ghostThrowCooldown = 1.6;
    victim.ghostRailPos = victim.slotIndex * 5.5;
    const rail = samplePerimeterPos(state.cols, state.rows, victim.ghostRailPos);
    victim.x = rail.x;
    victim.y = rail.y;
    sayBubble(victim, '👻 MODE HANTU!', 1.6);
  }
}

function samplePerimeterPos(
  cols: number,
  rows: number,
  railPos: number,
): { x: number; y: number } {
  const w = cols - 1;
  const h = rows - 1;
  const total = 2 * (w + h);
  let p = ((railPos % total) + total) % total;
  if (p < w) return { x: p, y: 0 };
  p -= w;
  if (p < h) return { x: w, y: p };
  p -= h;
  if (p < w) return { x: w - p, y: h };
  p -= w;
  return { x: 0, y: h - p };
}

function movePlayerWithCornerAssist(
  state: BomKampungState,
  player: BomPlayer,
  vx: number,
  vy: number,
  dt: number,
): void {
  const half = 0.32;
  const tryAxis = (nextX: number, nextY: number): boolean => {
    const minC = Math.round(nextX - half);
    const maxC = Math.round(nextX + half);
    const minR = Math.round(nextY - half);
    const maxR = Math.round(nextY + half);
    for (let r = minR; r <= maxR; r++) {
      for (let c = minC; c <= maxC; c++) {
        if (isBlockedForPlayer(state, player, c, r)) return false;
      }
    }
    return true;
  };

  // X step + vertical corner assist
  if (Math.abs(vx) > 0.001) {
    const nx = player.x + vx * dt;
    if (tryAxis(nx, player.y)) {
      player.x = nx;
    } else {
      const targetRow = Math.round(player.y);
      const aheadCol = Math.round(nx + Math.sign(vx) * half);
      if (!isBlockedForPlayer(state, player, aheadCol, targetRow)) {
        const diff = targetRow - player.y;
        if (Math.abs(diff) > 0.01 && Math.abs(diff) <= 0.48) {
          const slide = Math.sign(diff) * Math.min(Math.abs(diff), Math.abs(vx) * dt * 1.15);
          if (tryAxis(player.x, player.y + slide)) {
            player.y += slide;
          }
        }
      }
    }
  }

  // Y step + horizontal corner assist
  if (Math.abs(vy) > 0.001) {
    const ny = player.y + vy * dt;
    if (tryAxis(player.x, ny)) {
      player.y = ny;
    } else {
      const targetCol = Math.round(player.x);
      const aheadRow = Math.round(ny + Math.sign(vy) * half);
      if (!isBlockedForPlayer(state, player, targetCol, aheadRow)) {
        const diff = targetCol - player.x;
        if (Math.abs(diff) > 0.01 && Math.abs(diff) <= 0.48) {
          const slide = Math.sign(diff) * Math.min(Math.abs(diff), Math.abs(vy) * dt * 1.15);
          if (tryAxis(player.x + slide, player.y)) {
            player.x += slide;
          }
        }
      }
    }
  }

  player.x = clamp(player.x, 1, state.cols - 2);
  player.y = clamp(player.y, 1, state.rows - 2);
}

export function stepBomKampung(state: BomKampungState, dt: number): BomSimEvent[] {
  const events: BomSimEvent[] = [];
  if (state.finished) return events;

  state.timeElapsed += dt;
  state.timeLeft = Math.max(0, state.matchDuration - state.timeElapsed);

  if (state.bannerTimer > 0) {
    state.bannerTimer = Math.max(0, state.bannerTimer - dt);
    if (state.bannerTimer === 0) state.bannerText = null;
  }

  // 1) Sudden Death trigger (Battle Royale final 32s)
  if (
    state.mode === 'battle' &&
    !state.suddenDeathActive &&
    state.timeLeft <= state.config.suddenDeathStartSec
  ) {
    state.suddenDeathActive = true;
    state.suddenDeathTickTimer = 0.2;
    state.bannerText = '⚠️ SUDDEN DEATH! TEMBOK BESI JATUH!';
    state.bannerTimer = 3.0;
    events.push({ type: 'sudden_death_start' });
  }

  if (state.suddenDeathActive) {
    state.suddenDeathTickTimer -= dt;
    if (state.suddenDeathTickTimer <= 0 && state.suddenDeathCursor < state.suddenDeathSpiral.length - 9) {
      const target = state.suddenDeathSpiral[state.suddenDeathCursor++]!;
      if (getTile(state, target.col, target.row) !== 'wall') {
        state.fallingIrons.push({
          id: `iron-${state.nextEntityId++}`,
          col: target.col,
          row: target.row,
          warnTimer: 0.95,
          maxWarn: 0.95,
        });
      }
      state.suddenDeathTickTimer = 0.55;
    }
  }

  // Update falling iron blocks
  for (let i = state.fallingIrons.length - 1; i >= 0; i--) {
    const iron = state.fallingIrons[i]!;
    iron.warnTimer -= dt;
    if (iron.warnTimer <= 0) {
      state.fallingIrons.splice(i, 1);
      state.grid[iron.row]![iron.col] = 'iron';
      // Clear powerups & bombs on that tile
      state.powerUps = state.powerUps.filter((p) => !(p.col === iron.col && p.row === iron.row));
      state.bombs = state.bombs.filter(
        (b) => !(!b.flying && Math.round(b.x) === iron.col && Math.round(b.y) === iron.row),
      );
      for (const p of state.players) {
        if (p.alive && Math.round(p.x) === iron.col && Math.round(p.y) === iron.row) {
          handlePlayerHit(state, p, null, true, events);
        }
      }
      events.push({ type: 'iron_drop', x: iron.col, y: iron.row });
    }
  }

  // 2) Benteng Mercon random sky firecracker rain
  if (state.arena.merconRainIntervalSec > 0) {
    state.merconRainTimer -= dt;
    if (state.merconRainTimer <= 0) {
      state.merconRainTimer = state.arena.merconRainIntervalSec;
      for (let k = 0; k < 2; k++) {
        for (let tries = 0; tries < 14; tries++) {
          const c = state.rng.int(2, state.cols - 3);
          const r = state.rng.int(2, state.rows - 3);
          if (isTileWalkable(state, c, r) && !getBombAtTile(state, c, r)) {
            state.bombs.push({
              id: `bomb-${state.nextEntityId++}`,
              ownerId: '__mercon__',
              ownerColor: '#FF3B30',
              x: c,
              y: r,
              z: 4.5,
              fuse: 2.1,
              maxFuse: 2.1,
              range: 2,
              isSuper: false,
              isGhostBomb: false,
              isMercon: true,
              slideDx: 0,
              slideDy: 0,
              flying: true,
              flyStartX: c,
              flyStartY: r,
              flyTargetX: c,
              flyTargetY: r,
              flyElapsed: 0,
              flyDuration: 0.55,
              passableBy: [],
              portalCooldown: 0,
            });
            break;
          }
        }
      }
      state.bannerText = '🧨 HUJAN MERCON DARI LANGIT!';
      state.bannerTimer = 1.9;
      events.push({ type: 'mercon_rain' });
    }
  }

  // 3) Center Kampung Crown spawning
  if (!state.crown) {
    state.crownSpawnTimer -= dt;
    if (state.crownSpawnTimer <= 0) {
      const centerC = Math.floor(state.cols / 2);
      const centerR = Math.floor(state.rows / 2);
      if (isTileWalkable(state, centerC, centerR)) {
        state.crown = { col: centerC, row: centerR, age: 0 };
        state.bannerText = '👑 MAHKOTA KAMPUNG MUNCUL DI TENGAH!';
        state.bannerTimer = 2.0;
      } else {
        state.crownSpawnTimer = 3.0;
      }
    }
  } else {
    state.crown.age += dt;
  }

  // 4) Update players
  for (const player of state.players) {
    if (player.bubbleTimer > 0) {
      player.bubbleTimer = Math.max(0, player.bubbleTimer - dt);
      if (player.bubbleTimer === 0) player.bubbleText = null;
    }
    if (player.invulnTimer > 0) player.invulnTimer = Math.max(0, player.invulnTimer - dt);
    if (player.dashCooldown > 0) player.dashCooldown = Math.max(0, player.dashCooldown - dt);
    if (player.portalCooldown > 0) player.portalCooldown = Math.max(0, player.portalCooldown - dt);
    if (player.ghostThrowCooldown > 0) {
      player.ghostThrowCooldown = Math.max(0, player.ghostThrowCooldown - dt);
    }

    // Chaos Mania respawn
    if (!player.alive && !player.isGhost) {
      if (player.respawnTimer > 0) {
        player.respawnTimer -= dt;
        if (player.respawnTimer <= 0) {
          const slot = BOM_SPAWN_SLOTS[player.slotIndex % BOM_SPAWN_SLOTS.length]!;
          player.alive = true;
          player.x = slot.col;
          player.y = slot.row;
          player.z = 0;
          player.invulnTimer = 2.0;
          player.expression = 'happy';
          sayBubble(player, '🔥 BALIK LAGI!', 1.2);
        }
      }
      continue;
    }

    // Ghost rail movement (Battle Royale eliminated player)
    if (player.isGhost) {
      const moveInput =
        Math.abs(player.stickX) > Math.abs(player.stickY)
          ? player.stickX
          : player.stickY;
      if (Math.abs(moveInput) > 0.15) {
        player.ghostRailPos += moveInput * 7.5 * dt;
      }
      const pos = samplePerimeterPos(state.cols, state.rows, player.ghostRailPos);
      player.x = pos.x;
      player.y = pos.y;
      player.z = 0.55 + Math.sin(state.timeElapsed * 5 + player.slotIndex) * 0.14;
      continue;
    }

    // Alive player movement
    let vx = 0;
    let vy = 0;
    const moveSpeed = Math.min(
      state.config.maxMoveSpeed,
      state.config.baseMoveSpeed + player.speedBonus * 0.55,
    );

    if (player.dashTimer > 0) {
      player.dashTimer = Math.max(0, player.dashTimer - dt);
      vx = player.dashDirX * moveSpeed * 2.15;
      vy = player.dashDirY * moveSpeed * 2.15;
      player.z = Math.sin((player.dashTimer / state.config.dashDurationSec) * Math.PI) * 0.35;
    } else {
      player.z = 0;
      vx = player.stickX * moveSpeed;
      vy = player.stickY * moveSpeed;
    }

    // Conveyor belt push (Pabrik Es)
    const currCol = Math.round(player.x);
    const currRow = Math.round(player.y);
    const conv = getConveyorAt(state.arena, currCol, currRow);
    if (conv) {
      vx += conv.dx * 2.45;
      vy += conv.dy * 2.45;
    }

    if (Math.hypot(vx, vy) > 0.15) {
      movePlayerWithCornerAssist(state, player, vx, vy, dt);
      player.walkPhase += dt * (player.dashTimer > 0 ? 18 : 11);
    }

    // Portal warp check (Pasar Malam)
    if (player.portalCooldown <= 0) {
      const pc = Math.round(player.x);
      const pr = Math.round(player.y);
      const portalTarget = getPortalTarget(state.arena, pc, pr);
      if (portalTarget && Math.hypot(player.x - pc, player.y - pr) < 0.35) {
        player.x = portalTarget.col;
        player.y = portalTarget.row;
        player.portalCooldown = 1.6;
        sayBubble(player, '🌀 WARP!', 1.0);
        events.push({ type: 'portal', playerId: player.id, x: portalTarget.col, y: portalTarget.row });
      }
    }

    // Collect Power-ups
    for (let i = state.powerUps.length - 1; i >= 0; i--) {
      const pu = state.powerUps[i]!;
      if (Math.hypot(player.x - pu.col, player.y - pu.row) < 0.58) {
        state.powerUps.splice(i, 1);
        player.powerUpsCollected += 1;
        player.score += BOM_SCORES.powerUpCollect;
        switch (pu.type) {
          case 'bomb':
            player.maxBombs = Math.min(6, player.maxBombs + 1);
            break;
          case 'fire':
            player.fireRange = Math.min(6, player.fireRange + 1);
            break;
          case 'speed':
            player.speedBonus = Math.min(4, player.speedBonus + 1);
            break;
          case 'glove':
            player.hasGlove = true;
            break;
          case 'shield':
            player.hasShield = true;
            break;
          case 'super':
            player.hasSuperBomb = true;
            break;
        }
        const meta = BOM_POWERUPS[pu.type];
        sayBubble(player, `${meta.emoji} ${meta.label}!`, 1.3);
        events.push({
          type: 'powerup',
          playerId: player.id,
          x: pu.col,
          y: pu.row,
          label: `${meta.emoji} ${meta.label}`,
        });
      }
    }

    // Collect Center Crown
    if (state.crown && Math.hypot(player.x - state.crown.col, player.y - state.crown.row) < 0.62) {
      player.score += BOM_SCORES.crownPickup;
      state.crown = null;
      state.crownSpawnTimer = 22;
      sayBubble(player, '👑 RAJA KAMPUNG!', 1.6);
      state.bannerText = `👑 ${player.name} REBUT MAHKOTA (+${BOM_SCORES.crownPickup})!`;
      state.bannerTimer = 2.0;
      events.push({ type: 'crown', playerId: player.id, x: player.x, y: player.y });
    }

    // Dynamic expression based on proximity to about-to-explode bomb
    const nearDanger = state.bombs.some(
      (b) => !b.flying && b.fuse < 0.95 && Math.hypot(b.x - player.x, b.y - player.y) < 2.2,
    );
    if (player.hasShield && !nearDanger) {
      player.expression = 'shield';
    } else if (nearDanger) {
      player.expression = 'panic';
    } else if (player.dashTimer > 0) {
      player.expression = 'angry';
    } else {
      player.expression = 'happy';
    }
  }

  // 5) Update power-up ages
  for (const pu of state.powerUps) {
    pu.age += dt;
    if (pu.invulnTimer > 0) pu.invulnTimer = Math.max(0, pu.invulnTimer - dt);
  }

  // 6) Update bombs (flying parabolic arcs, sliding kicks/conveyors, passable cleanup, fuse detonation)
  for (let i = state.bombs.length - 1; i >= 0; i--) {
    const bomb = state.bombs[i]!;
    if (!state.bombs.includes(bomb)) continue;
    if (bomb.portalCooldown > 0) bomb.portalCooldown = Math.max(0, bomb.portalCooldown - dt);

    if (bomb.flying) {
      bomb.flyElapsed += dt;
      const t = Math.min(1, bomb.flyElapsed / Math.max(0.05, bomb.flyDuration));
      bomb.x = bomb.flyStartX + (bomb.flyTargetX - bomb.flyStartX) * t;
      bomb.y = bomb.flyStartY + (bomb.flyTargetY - bomb.flyStartY) * t;
      bomb.z = bomb.isMercon
        ? (1 - t) * 4.8
        : Math.sin(t * Math.PI) * 2.15;
      if (t >= 1) {
        bomb.flying = false;
        bomb.x = Math.round(bomb.flyTargetX);
        bomb.y = Math.round(bomb.flyTargetY);
        bomb.z = 0;
      }
    } else {
      // Update passableBy set: remove players who stepped clear of bomb tile
      if (bomb.passableBy.length > 0) {
        bomb.passableBy = bomb.passableBy.filter((pid) => {
          const p = state.players.find((pl) => pl.id === pid);
          return Boolean(p && p.alive && Math.hypot(p.x - bomb.x, p.y - bomb.y) < 0.72);
        });
      }

      // Conveyor pushes stationary bombs too!
      let moveDx = bomb.slideDx;
      let moveDy = bomb.slideDy;
      let slideSpd = state.config.kickSlideSpeed;
      if (moveDx === 0 && moveDy === 0) {
        const conv = getConveyorAt(state.arena, Math.round(bomb.x), Math.round(bomb.y));
        if (conv) {
          moveDx = conv.dx;
          moveDy = conv.dy;
          slideSpd = 3.1;
        }
      }

      if (moveDx !== 0 || moveDy !== 0) {
        const nx = bomb.x + moveDx * slideSpd * dt;
        const ny = bomb.y + moveDy * slideSpd * dt;
        const aheadCol = Math.round(nx + moveDx * 0.44);
        const aheadRow = Math.round(ny + moveDy * 0.44);
        const hitsWall = !isTileWalkable(state, aheadCol, aheadRow);
        const hitsOtherBomb = state.bombs.some(
          (other) =>
            other !== bomb &&
            !other.flying &&
            Math.round(other.x) === aheadCol &&
            Math.round(other.y) === aheadRow,
        );
        const hitsPlayer = state.players.some(
          (p) =>
            p.alive &&
            !bomb.passableBy.includes(p.id) &&
            Math.hypot(p.x - nx, p.y - ny) < 0.62,
        );

        if (hitsWall || hitsOtherBomb || hitsPlayer) {
          bomb.x = Math.round(bomb.x);
          bomb.y = Math.round(bomb.y);
          bomb.slideDx = 0;
          bomb.slideDy = 0;
        } else {
          bomb.x = nx;
          bomb.y = ny;
          // Bomb enters portal!
          if (bomb.portalCooldown <= 0) {
            const bc = Math.round(bomb.x);
            const br = Math.round(bomb.y);
            const target = getPortalTarget(state.arena, bc, br);
            if (target && Math.hypot(bomb.x - bc, bomb.y - br) < 0.32) {
              bomb.x = target.col;
              bomb.y = target.row;
              bomb.portalCooldown = 1.2;
              events.push({ type: 'portal', x: target.col, y: target.row });
            }
          }
        }
      }
    }

    // Count down fuse (pause fuse slightly only during parabolic toss? Actually ticking during flight feels awesome!)
    bomb.fuse -= dt;
    if (bomb.fuse <= 0 && !bomb.flying) {
      detonateBomb(state, bomb, false, events);
    }
  }

  // 7) Update active explosions & check player hits
  for (let i = state.explosions.length - 1; i >= 0; i--) {
    const exp = state.explosions[i]!;
    exp.timer -= dt;
    if (exp.timer > 0.08) {
      for (const player of state.players) {
        if (!player.alive) continue;
        const hit = exp.tiles.some(
          (t) => Math.hypot(player.x - t.col, player.y - t.row) < 0.56,
        );
        if (hit) {
          handlePlayerHit(
            state,
            player,
            exp.ownerId === '__mercon__' ? null : exp.ownerId,
            false,
            events,
          );
        }
      }
    }
    if (exp.timer <= 0) {
      state.explosions.splice(i, 1);
    }
  }

  // 8) Update flying 3D debris particles
  for (let i = state.debris.length - 1; i >= 0; i--) {
    const d = state.debris[i]!;
    d.age += dt;
    d.x += d.vx * dt;
    d.y += d.vy * dt;
    d.vz -= 16 * dt;
    d.z = Math.max(0.08, d.z + d.vz * dt);
    if (d.age >= d.maxAge) {
      state.debris.splice(i, 1);
    }
  }

  // 9) Check win / match end conditions
  const alivePlayers = state.players.filter((p) => p.alive);
  if (state.mode === 'battle' && state.players.length >= 2 && alivePlayers.length <= 1) {
    state.finished = true;
    const winner = alivePlayers[0] ?? null;
    if (winner) {
      state.winnerId = winner.id;
      winner.score += BOM_SCORES.survivorWinBonus + Math.round(state.timeElapsed * BOM_SCORES.survivalPerSec);
    }
  } else if (state.timeLeft <= 0) {
    state.finished = true;
    for (const p of alivePlayers) {
      p.score += Math.round(state.timeElapsed * BOM_SCORES.survivalPerSec);
    }
    const sorted = [...state.players].sort((a, b) => b.score - a.score || b.kos - a.kos);
    state.winnerId = sorted[0]?.id ?? null;
  }

  return events;
}

export function computeBomResults(state: BomKampungState): GameResult[] {
  const sorted = [...state.players].sort((a, b) => {
    if (state.mode === 'battle') {
      // Alive players beat eliminated players; later elimination beats earlier
      if (a.alive !== b.alive) return a.alive ? -1 : 1;
      if (!a.alive && !b.alive) {
        const ea = a.eliminatedAt ?? 0;
        const eb = b.eliminatedAt ?? 0;
        if (Math.abs(ea - eb) > 0.25) return eb - ea;
      }
    }
    if (b.score !== a.score) return b.score - a.score;
    if (b.kos !== a.kos) return b.kos - a.kos;
    return b.cratesBroken - a.cratesBroken;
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

export function buildBomSummary(state: BomKampungState): BomKampungMatchSummary {
  const results = computeBomResults(state);
  const rankMap = new Map(results.map((r) => [r.playerId, r.rank]));

  const playerStats: BomPlayerStatSummary[] = state.players
    .map((p) => ({
      playerId: p.id,
      name: p.name,
      color: p.color,
      score: Math.round(p.score),
      rank: rankMap.get(p.id) ?? 99,
      kos: p.kos,
      cratesBroken: p.cratesBroken,
      powerUpsCollected: p.powerUpsCollected,
      chainReactions: p.chainReactions,
      bombsKickedOrThrown: p.bombsKickedOrThrown,
      selfKos: p.selfKos,
      survived: p.alive,
    }))
    .sort((a, b) => a.rank - b.rank);

  const awards: BomAwardEntry[] = [];
  const topKo = [...playerStats].sort((a, b) => b.kos - a.kos)[0];
  if (topKo && topKo.kos > 0) {
    awards.push({
      emoji: '💣',
      title: 'Raja Petasan',
      playerName: topKo.name,
      playerColor: topKo.color,
      detail: `${topKo.kos} KO lawan`,
    });
  }
  const topChain = [...playerStats].sort((a, b) => b.chainReactions - a.chainReactions)[0];
  if (topChain && topChain.chainReactions > 0) {
    awards.push({
      emoji: '⚡',
      title: 'Master Berantai',
      playerName: topChain.name,
      playerColor: topChain.color,
      detail: `${topChain.chainReactions} ledakan berantai`,
    });
  }
  const topKick = [...playerStats].sort((a, b) => b.bombsKickedOrThrown - a.bombsKickedOrThrown)[0];
  if (topKick && topKick.bombsKickedOrThrown > 0) {
    awards.push({
      emoji: '🥾',
      title: 'Kaki Mercon',
      playerName: topKick.name,
      playerColor: topKick.color,
      detail: `${topKick.bombsKickedOrThrown} tendang/lempar bom`,
    });
  }
  const topCrate = [...playerStats].sort((a, b) => b.cratesBroken - a.cratesBroken)[0];
  if (topCrate && topCrate.cratesBroken > 0) {
    awards.push({
      emoji: '📦',
      title: 'Pembongkar Peti',
      playerName: topCrate.name,
      playerColor: topCrate.color,
      detail: `${topCrate.cratesBroken} peti · ${topCrate.powerUpsCollected} power-up`,
    });
  }
  const topSelf = [...playerStats].sort((a, b) => b.selfKos - a.selfKos)[0];
  if (topSelf && topSelf.selfKos > 0) {
    awards.push({
      emoji: '😅',
      title: 'Korban Bom Sendiri',
      playerName: topSelf.name,
      playerColor: topSelf.color,
      detail: `${topSelf.selfKos}× salah hitung sumbu`,
    });
  }

  return {
    arenaId: state.arena.id,
    arenaName: state.arena.name,
    arenaEmoji: state.arena.emoji,
    mode: state.mode,
    durationSec: Math.round(state.timeElapsed),
    totalExplosions: state.totalExplosions,
    totalChainReactions: state.totalChainReactions,
    suddenDeathTriggered: state.suddenDeathActive,
    players: playerStats,
    awards,
  };
}
