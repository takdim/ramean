import type { AvatarId, GameResult, PlayerPublic } from '@ramean/shared';
import { createSeededRng, type SeededRng } from '../_shared/prng';
import {
  UBIN_LAVA_CONFIG,
  UBIN_MODES,
  UBIN_TILE_COLORS,
  getUbinTileColor,
  type UbinArenaId,
  type UbinLavaConfig,
  type UbinModeId,
  type UbinTileColorId,
} from './config';
import { getUbinArena, type UbinArenaDef } from './levels';

export const FIXED_DT = 1 / 60;

export type UbinExpression = 'happy' | 'focus' | 'panic' | 'dive' | 'bonk' | 'victory';
export type UbinTileState = 'solid' | 'crumbling' | 'falling' | 'gone';
export type UbinWarnaPhase = 'announce' | 'drop' | 'reset';

export interface UbinHexTile {
  id: string;
  layer: number; // 0 = bottom (y=0), 1 = mid (y=3.3), 2 = top (y=6.6)
  q: number;
  r: number;
  x: number;
  baseY: number;
  y: number;
  z: number;
  colorId: UbinTileColorId;
  state: UbinTileState;
  crumbleTimer: number;
  fallVel: number;
  shakeSeed: number;
}

export interface UbinGem {
  id: number;
  tileId: string;
  x: number;
  y: number;
  z: number;
  layer: number;
  bobPhase: number;
}

export interface UbinMeteor {
  id: number;
  tileId: string;
  x: number;
  targetY: number;
  y: number;
  z: number;
  layer: number;
  timeLeft: number;
  totalTime: number;
}

export interface UbinSplashFx {
  id: number;
  x: number;
  y: number;
  z: number;
  color: string;
  age: number;
  duration: number;
  kind: 'lava' | 'shove' | 'gem' | 'meteor' | 'bounce';
}

export interface UbinPlayer {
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
  currentLayer: number;
  currentTileId: string | null;
  onUnsafeTile: boolean;
  onCrumblingTile: boolean;
  coyoteTimer: number;
  jumpBufferTimer: number;
  diveUsed: boolean;
  diveTimer: number;
  dashTimer: number;
  actionCooldown: number;
  stunTimer: number;
  alive: boolean;
  eliminatedOrder: number;
  lastShovedBy: string | null;
  lastShovedTimer: number;
  score: number;
  roundWins: number;
  sabotageKOs: number;
  gemsCollected: number;
  tilesTriggered: number;
  wavesSurvived: number;
  divesUsedCount: number;
  expression: UbinExpression;
  bubbleText: string | null;
  bubbleTimer: number;
}

export interface UbinAwardEntry {
  emoji: string;
  title: string;
  playerName: string;
  playerColor: string;
  detail: string;
}

export interface UbinMatchSummary {
  arenaName: string;
  arenaEmoji: string;
  modeLabel: string;
  roundsPlayed: number;
  totalSabotages: number;
  totalTilesBroken: number;
  totalGems: number;
  awards: UbinAwardEntry[];
}

export type UbinSimEvent =
  | { type: 'jump'; playerId: string }
  | { type: 'dive'; playerId: string }
  | { type: 'shove'; playerId: string; targetId: string }
  | { type: 'dash'; playerId: string }
  | { type: 'bounce'; playerId: string }
  | { type: 'tile_crack'; tileId: string }
  | { type: 'tiles_drop' }
  | { type: 'color_call'; colorId: UbinTileColorId; wave: number }
  | { type: 'tick'; urgent: boolean }
  | { type: 'gem'; playerId: string }
  | { type: 'lava_splash'; playerId: string }
  | { type: 'sabotage'; shoverId: string; victimId: string }
  | { type: 'meteor_hit'; x: number; y: number; z: number }
  | { type: 'round_win'; winnerId: string | null; round: number };

export interface UbinLavaState {
  arena: UbinArenaDef;
  mode: UbinModeId;
  config: UbinLavaConfig;
  prng: SeededRng;
  elapsed: number;
  round: number;
  totalRounds: number;
  roundElapsed: number;
  roundIntermissionTimer: number;
  roundBannerText: string | null;
  finished: boolean;
  players: UbinPlayer[];
  tiles: UbinHexTile[];
  tileMap: Map<string, UbinHexTile>;
  gems: UbinGem[];
  meteors: UbinMeteor[];
  splashes: UbinSplashFx[];
  nextEntityId: number;
  eliminatedCount: number;
  // Warna mode state
  warnaPhase: UbinWarnaPhase;
  warnaTimer: number;
  warnaWave: number;
  safeColorId: UbinTileColorId;
  lastTickSec: number;
  // Arena hazards
  sweeperAngle: number;
  windCycleTimer: number;
  windDirection: number; // -1 or 1
  windActive: boolean;
  meteorSpawnTimer: number;
  gemSpawnTimer: number;
  // Screen shake
  cameraShake: number;
  totalTilesBroken: number;
}

const SQRT3 = Math.sqrt(3);

function hexToWorld(q: number, r: number, spacing: number): { x: number; z: number } {
  return {
    x: spacing * SQRT3 * (q + r * 0.5),
    z: spacing * 1.5 * r,
  };
}

function buildHexTiles(
  mode: UbinModeId,
  config: UbinLavaConfig,
  prng: SeededRng,
): { tiles: UbinHexTile[]; tileMap: Map<string, UbinHexTile> } {
  const tiles: UbinHexTile[] = [];
  const tileMap = new Map<string, UbinHexTile>();
  const layerCount = mode === 'runtuh' ? 3 : 1;
  const maxRing = mode === 'runtuh' ? 3 : 4;

  // Layer palette for runtuh mode so each floor is visually distinct
  const layerColors: UbinTileColorId[][] = [
    ['merah', 'oranye'], // Layer 0 (bottom): fiery magma-red/orange
    ['kuning', 'hijau'], // Layer 1 (mid): bright gold/emerald
    ['biru', 'ungu'], // Layer 2 (top): cool cobalt/violet
  ];

  for (let layer = 0; layer < layerCount; layer += 1) {
    const baseY = layer * config.layerHeight;
    const coords: Array<{ q: number; r: number }> = [];
    for (let q = -maxRing; q <= maxRing; q += 1) {
      const r1 = Math.max(-maxRing, -q - maxRing);
      const r2 = Math.min(maxRing, -q + maxRing);
      for (let r = r1; r <= r2; r += 1) {
        coords.push({ q, r });
      }
    }

    // Balanced color assignment for warna mode
    const colorPool: UbinTileColorId[] = [];
    if (mode === 'warna') {
      for (let i = 0; i < coords.length; i += 1) {
        colorPool.push(UBIN_TILE_COLORS[i % UBIN_TILE_COLORS.length]!.id);
      }
      // Fisher-Yates shuffle
      for (let i = colorPool.length - 1; i > 0; i -= 1) {
        const j = Math.floor(prng.next() * (i + 1));
        const tmp = colorPool[i]!;
        colorPool[i] = colorPool[j]!;
        colorPool[j] = tmp;
      }
    }

    const curLayerColors = layerColors[layer] ?? layerColors[0]!;
    coords.forEach(({ q, r }, idx) => {
      const { x, z } = hexToWorld(q, r, config.tileSpacing);
      const id = `t-${layer}-${q}-${r}`;
      const colorId: UbinTileColorId =
        mode === 'warna'
          ? (colorPool[idx] ?? 'merah')
          : (curLayerColors[Math.abs(q + r * 2) % curLayerColors.length] ?? 'merah');
      const tile: UbinHexTile = {
        id,
        layer,
        q,
        r,
        x,
        baseY,
        y: baseY,
        z,
        colorId,
        state: 'solid',
        crumbleTimer: 0,
        fallVel: 0,
        shakeSeed: prng.next() * Math.PI * 2,
      };
      tiles.push(tile);
      tileMap.set(id, tile);
    });
  }

  return { tiles, tileMap };
}

function reshuffleWarnaColors(state: UbinLavaState): void {
  const pool: UbinTileColorId[] = [];
  for (let i = 0; i < state.tiles.length; i += 1) {
    pool.push(UBIN_TILE_COLORS[i % UBIN_TILE_COLORS.length]!.id);
  }
  for (let i = pool.length - 1; i > 0; i -= 1) {
    const j = Math.floor(state.prng.next() * (i + 1));
    const tmp = pool[i]!;
    pool[i] = pool[j]!;
    pool[j] = tmp;
  }
  state.tiles.forEach((tile, idx) => {
    tile.colorId = pool[idx] ?? 'merah';
    tile.state = 'solid';
    tile.y = tile.baseY;
    tile.fallVel = 0;
    tile.crumbleTimer = 0;
  });
}

function pickNextSafeColor(state: UbinLavaState): UbinTileColorId {
  const candidates = UBIN_TILE_COLORS.map((c) => c.id).filter((c) => c !== state.safeColorId);
  const idx = Math.floor(state.prng.next() * candidates.length);
  return candidates[idx] ?? 'kuning';
}

function getWarnaAnnounceDuration(config: UbinLavaConfig, wave: number): number {
  const step = Math.max(0, wave - 1) * 0.28;
  return Math.max(config.warnaMinAnnounceSec, config.warnaBaseAnnounceSec - step);
}

function spawnPlayersForRound(state: UbinLavaState): void {
  const count = Math.max(1, state.players.length);
  const topLayer = state.mode === 'runtuh' ? 2 : 0;
  const startY = topLayer * state.config.layerHeight;
  const ringRadius = state.mode === 'runtuh' ? 3.2 : 3.9;

  state.players.forEach((p, idx) => {
    const angle = (idx / count) * Math.PI * 2 - Math.PI / 2;
    p.x = Math.cos(angle) * ringRadius;
    p.z = Math.sin(angle) * ringRadius;
    p.y = startY + 0.05;
    p.vx = 0;
    p.vy = 0;
    p.vz = 0;
    p.facingX = -Math.cos(angle);
    p.facingZ = -Math.sin(angle);
    p.grounded = true;
    p.currentLayer = topLayer;
    p.currentTileId = null;
    p.onUnsafeTile = false;
    p.onCrumblingTile = false;
    p.coyoteTimer = state.config.coyoteTimeSec;
    p.jumpBufferTimer = 0;
    p.diveUsed = false;
    p.diveTimer = 0;
    p.dashTimer = 0;
    p.actionCooldown = 0;
    p.stunTimer = 0;
    p.alive = true;
    p.eliminatedOrder = 0;
    p.lastShovedBy = null;
    p.lastShovedTimer = 0;
    p.expression = 'happy';
    p.bubbleText = state.round === 1 ? 'GAS!' : `BABAK ${state.round}!`;
    p.bubbleTimer = 1.2;
  });
}

function resetRoundArena(state: UbinLavaState): void {
  const { tiles, tileMap } = buildHexTiles(state.mode, state.config, state.prng);
  state.tiles = tiles;
  state.tileMap = tileMap;
  state.gems = [];
  state.meteors = [];
  state.eliminatedCount = 0;
  state.roundElapsed = 0;
  state.roundBannerText = null;
  state.gemSpawnTimer = 2.6;
  state.meteorSpawnTimer = state.arena.hasMeteorCracks ? 2.8 : 999;
  state.windCycleTimer = 2.0;
  state.windActive = false;

  if (state.mode === 'warna') {
    state.warnaWave = 1;
    state.warnaPhase = 'announce';
    state.safeColorId = pickNextSafeColor(state);
    state.warnaTimer = getWarnaAnnounceDuration(state.config, 1);
    state.lastTickSec = Math.ceil(state.warnaTimer);
  }

  spawnPlayersForRound(state);
}

export function createUbinLavaState(
  players: PlayerPublic[],
  options: {
    arenaId?: UbinArenaId;
    mode?: UbinModeId;
    seed?: number;
    config?: Partial<UbinLavaConfig>;
  } = {},
): UbinLavaState {
  const config: UbinLavaConfig = { ...UBIN_LAVA_CONFIG, ...(options.config ?? {}) };
  const arena = getUbinArena(options.arenaId ?? 'kawah');
  const mode: UbinModeId = options.mode ?? 'runtuh';
  const prng = createSeededRng(options.seed ?? 1337);

  const simPlayers: UbinPlayer[] = players.map((p) => ({
    id: p.id,
    name: p.name,
    avatar: p.avatar,
    color: p.color,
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
    currentLayer: mode === 'runtuh' ? 2 : 0,
    currentTileId: null,
    onUnsafeTile: false,
    onCrumblingTile: false,
    coyoteTimer: config.coyoteTimeSec,
    jumpBufferTimer: 0,
    diveUsed: false,
    diveTimer: 0,
    dashTimer: 0,
    actionCooldown: 0,
    stunTimer: 0,
    alive: true,
    eliminatedOrder: 0,
    lastShovedBy: null,
    lastShovedTimer: 0,
    score: 0,
    roundWins: 0,
    sabotageKOs: 0,
    gemsCollected: 0,
    tilesTriggered: 0,
    wavesSurvived: 0,
    divesUsedCount: 0,
    expression: 'happy',
    bubbleText: null,
    bubbleTimer: 0,
  }));

  const state: UbinLavaState = {
    arena,
    mode,
    config,
    prng,
    elapsed: 0,
    round: 1,
    totalRounds: config.totalRounds,
    roundElapsed: 0,
    roundIntermissionTimer: 0,
    roundBannerText: null,
    finished: false,
    players: simPlayers,
    tiles: [],
    tileMap: new Map(),
    gems: [],
    meteors: [],
    splashes: [],
    nextEntityId: 1,
    eliminatedCount: 0,
    warnaPhase: 'announce',
    warnaTimer: config.warnaBaseAnnounceSec,
    warnaWave: 1,
    safeColorId: 'kuning',
    lastTickSec: 4,
    sweeperAngle: 0,
    windCycleTimer: 2.0,
    windDirection: 1,
    windActive: false,
    meteorSpawnTimer: 3.0,
    gemSpawnTimer: 2.6,
    cameraShake: 0,
    totalTilesBroken: 0,
  };

  resetRoundArena(state);
  return state;
}

export function setUbinPlayerStick(
  state: UbinLavaState,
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
  if (mag > 0.15) {
    p.facingX = p.stickX / Math.max(0.001, Math.hypot(p.stickX, p.stickY));
    p.facingZ = p.stickY / Math.max(0.001, Math.hypot(p.stickX, p.stickY));
  }
}

function setBubble(p: UbinPlayer, text: string, duration = 1.25): void {
  p.bubbleText = text;
  p.bubbleTimer = duration;
}

function addSplash(
  state: UbinLavaState,
  x: number,
  y: number,
  z: number,
  color: string,
  kind: UbinSplashFx['kind'],
  duration = 0.65,
): void {
  state.splashes.push({
    id: state.nextEntityId++,
    x,
    y,
    z,
    color,
    age: 0,
    duration,
    kind,
  });
}

function findNearestShoveTarget(state: UbinLavaState, actor: UbinPlayer): UbinPlayer | null {
  let best: UbinPlayer | null = null;
  let bestDist = state.config.shoveRadius;
  for (const other of state.players) {
    if (other.id === actor.id || !other.alive) continue;
    if (Math.abs(other.y - actor.y) > 1.6) continue;
    const dist = Math.hypot(other.x - actor.x, other.z - actor.z);
    if (dist <= bestDist) {
      bestDist = dist;
      best = other;
    }
  }
  return best;
}

export function getUbinPrimaryMode(
  state: UbinLavaState,
  playerId: string,
): 'jump' | 'dive' | 'air' {
  const p = state.players.find((pl) => pl.id === playerId);
  if (!p || !p.alive) return 'air';
  if (p.grounded || p.coyoteTimer > 0) return 'jump';
  if (!p.diveUsed) return 'dive';
  return 'air';
}

export function getUbinSecondaryMode(
  state: UbinLavaState,
  playerId: string,
): 'shove' | 'dash' | 'cooldown' {
  const p = state.players.find((pl) => pl.id === playerId);
  if (!p || !p.alive) return 'cooldown';
  if (p.actionCooldown > 0.05) return 'cooldown';
  return findNearestShoveTarget(state, p) ? 'shove' : 'dash';
}

export function triggerUbinJumpOrDive(
  state: UbinLavaState,
  playerId: string,
  events: UbinSimEvent[],
): void {
  if (state.finished || state.roundIntermissionTimer > 0) return;
  const p = state.players.find((pl) => pl.id === playerId);
  if (!p || !p.alive) return;

  if (p.grounded || p.coyoteTimer > 0) {
    p.vy = state.config.jumpVelocity;
    p.grounded = false;
    p.coyoteTimer = 0;
    p.jumpBufferTimer = 0;
    p.expression = 'focus';
    events.push({ type: 'jump', playerId: p.id });
    return;
  }

  // Mid-air Dive!
  if (!p.diveUsed) {
    p.diveUsed = true;
    p.diveTimer = 0.28;
    p.divesUsedCount += 1;
    const dirLen = Math.hypot(p.stickX, p.stickY);
    const dx = dirLen > 0.15 ? p.stickX / dirLen : p.facingX;
    const dz = dirLen > 0.15 ? p.stickY / dirLen : p.facingZ;
    p.facingX = dx;
    p.facingZ = dz;
    p.vx = dx * state.config.diveSpeed;
    p.vz = dz * state.config.diveSpeed;
    p.vy = Math.max(p.vy, state.config.diveUpVelocity);
    p.expression = 'dive';
    setBubble(p, 'TERJANG!', 0.85);
    events.push({ type: 'dive', playerId: p.id });
    return;
  }

  // Queue jump buffer for responsive landing
  p.jumpBufferTimer = state.config.jumpBufferSec;
}

export function triggerUbinShoveOrDash(
  state: UbinLavaState,
  playerId: string,
  events: UbinSimEvent[],
): void {
  if (state.finished || state.roundIntermissionTimer > 0) return;
  const p = state.players.find((pl) => pl.id === playerId);
  if (!p || !p.alive || p.actionCooldown > 0) return;

  const target = findNearestShoveTarget(state, p);
  p.actionCooldown = state.config.actionCooldownSec;

  if (target) {
    let dx = target.x - p.x;
    let dz = target.z - p.z;
    const dist = Math.hypot(dx, dz);
    if (dist < 0.001) {
      dx = p.facingX;
      dz = p.facingZ;
    } else {
      dx /= dist;
      dz /= dist;
    }
    target.vx += dx * state.config.shoveImpulse;
    target.vz += dz * state.config.shoveImpulse;
    target.vy = Math.max(target.vy, state.config.shoveUpImpulse);
    target.grounded = false;
    target.stunTimer = 0.36;
    target.lastShovedBy = p.id;
    target.lastShovedTimer = state.config.sabotageWindowSec;
    target.expression = 'bonk';
    setBubble(target, 'WOI AWAS!', 1.0);

    p.vx += dx * 2.4;
    p.vz += dz * 2.4;
    p.score += 15;
    p.expression = 'focus';
    setBubble(p, 'MINGGIR!', 0.9);
    addSplash(state, (p.x + target.x) * 0.5, target.y + 0.6, (p.z + target.z) * 0.5, '#FACC15', 'shove', 0.45);
    state.cameraShake = Math.max(state.cameraShake, 0.25);
    events.push({ type: 'shove', playerId: p.id, targetId: target.id });
    return;
  }

  // Dash burst
  const dirLen = Math.hypot(p.stickX, p.stickY);
  const dx = dirLen > 0.15 ? p.stickX / dirLen : p.facingX;
  const dz = dirLen > 0.15 ? p.stickY / dirLen : p.facingZ;
  p.facingX = dx;
  p.facingZ = dz;
  p.vx = dx * state.config.dashSpeed;
  p.vz = dz * state.config.dashSpeed;
  p.dashTimer = state.config.dashDurationSec;
  p.expression = 'focus';
  events.push({ type: 'dash', playerId: p.id });
}

function findSupportingTile(
  state: UbinLavaState,
  x: number,
  prevY: number,
  nextY: number,
  z: number,
): UbinHexTile | null {
  const hitRadius = state.config.tileRadius * 1.02 + state.config.playerRadius * 0.35;
  let bestTile: UbinHexTile | null = null;
  let bestY = -Infinity;

  for (const tile of state.tiles) {
    if (tile.state !== 'solid' && tile.state !== 'crumbling') continue;
    const dx = x - tile.x;
    const dz = z - tile.z;
    if (dx * dx + dz * dz > hitRadius * hitRadius) continue;
    // Landing check: feet crossed tile top or already resting on it
    if (prevY >= tile.y - 0.28 && nextY <= tile.y + 0.12) {
      if (tile.y > bestY) {
        bestY = tile.y;
        bestTile = tile;
      }
    }
  }
  return bestTile;
}

function spawnGem(state: UbinLavaState): void {
  if (state.gems.length >= state.config.maxGems) return;
  const solidTiles = state.tiles.filter((t) => {
    if (t.state !== 'solid') return false;
    if (state.gems.some((g) => g.tileId === t.id)) return false;
    return true;
  });
  if (solidTiles.length === 0) return;

  // Prefer active players' layers
  const activeLayers = new Set(state.players.filter((p) => p.alive).map((p) => p.currentLayer));
  const preferred = solidTiles.filter((t) => activeLayers.has(t.layer));
  const pool = preferred.length > 0 ? preferred : solidTiles;
  const tile = pool[Math.floor(state.prng.next() * pool.length)];
  if (!tile) return;

  state.gems.push({
    id: state.nextEntityId++,
    tileId: tile.id,
    x: tile.x,
    y: tile.baseY + 0.72,
    z: tile.z,
    layer: tile.layer,
    bobPhase: state.prng.next() * Math.PI * 2,
  });
}

function spawnMeteor(state: UbinLavaState): void {
  const solidTiles = state.tiles.filter((t) => {
    if (t.state !== 'solid') return false;
    if (state.mode === 'warna' && t.colorId === state.safeColorId) return false;
    return true;
  });
  if (solidTiles.length === 0) return;
  const tile = solidTiles[Math.floor(state.prng.next() * solidTiles.length)];
  if (!tile) return;
  const totalTime = 1.35;
  state.meteors.push({
    id: state.nextEntityId++,
    tileId: tile.id,
    x: tile.x,
    targetY: tile.baseY,
    y: tile.baseY + 12,
    z: tile.z,
    layer: tile.layer,
    timeLeft: totalTime,
    totalTime,
  });
}

function finishCurrentRound(state: UbinLavaState, events: UbinSimEvent[]): void {
  const alivePlayers = state.players.filter((p) => p.alive);
  let winner: UbinPlayer | null = null;
  if (alivePlayers.length === 1) {
    const soloWinner = alivePlayers[0];
    if (soloWinner) {
      winner = soloWinner;
      soloWinner.roundWins += 1;
      soloWinner.score += 140;
      soloWinner.expression = 'victory';
      setBubble(soloWinner, 'JUARA BABAK! 👑', 2.1);
    }
  } else if (alivePlayers.length > 1) {
    // Time-out / max-waves survived: all survivors get bonus, highest score wins round
    alivePlayers.forEach((p) => {
      p.score += 90;
      p.expression = 'victory';
      setBubble(p, 'SELAMAT! 🎉', 2.0);
    });
    alivePlayers.sort((a, b) => b.score - a.score);
    const topWinner = alivePlayers[0];
    if (topWinner) {
      winner = topWinner;
      topWinner.roundWins += 1;
    }
  }

  state.roundBannerText = winner
    ? `🏆 ${winner.name} Menang Babak ${state.round}!`
    : `🌋 Semua Nyebur di Babak ${state.round}!`;
  events.push({ type: 'round_win', winnerId: winner?.id ?? null, round: state.round });

  if (state.round >= state.totalRounds) {
    state.finished = true;
  } else {
    state.roundIntermissionTimer = state.config.roundIntermissionSec;
  }
}

export function stepUbinLava(
  state: UbinLavaState,
  dt: number,
  events: UbinSimEvent[],
): void {
  if (state.finished) return;

  state.elapsed += dt;
  state.cameraShake = Math.max(0, state.cameraShake - dt * 1.6);

  // Update visual splash FX even during intermission
  for (let i = state.splashes.length - 1; i >= 0; i -= 1) {
    const sp = state.splashes[i];
    if (!sp) continue;
    sp.age += dt;
    if (sp.age >= sp.duration) {
      state.splashes.splice(i, 1);
    }
  }

  if (state.roundIntermissionTimer > 0) {
    state.roundIntermissionTimer -= dt;
    if (state.roundIntermissionTimer <= 0) {
      state.round += 1;
      resetRoundArena(state);
    }
    return;
  }

  state.roundElapsed += dt;

  // 1. Update Mode-specific Tile Lifecycle
  if (state.mode === 'warna') {
    state.warnaTimer -= dt;
    if (state.warnaPhase === 'announce') {
      const secs = Math.ceil(state.warnaTimer);
      if (secs !== state.lastTickSec && secs > 0 && secs <= 3) {
        state.lastTickSec = secs;
        events.push({ type: 'tick', urgent: secs === 1 });
      }
      if (state.warnaTimer <= 0) {
        state.warnaPhase = 'drop';
        state.warnaTimer = state.config.warnaDropHoldSec;
        for (const tile of state.tiles) {
          if (tile.colorId !== state.safeColorId && tile.state === 'solid') {
            tile.state = 'falling';
            tile.fallVel = -1.5;
            state.totalTilesBroken += 1;
          }
        }
        state.cameraShake = Math.max(state.cameraShake, 0.35);
        events.push({ type: 'tiles_drop' });
      }
    } else if (state.warnaPhase === 'drop') {
      if (state.warnaTimer <= 0) {
        // Award wave survival bonus to alive players
        for (const p of state.players) {
          if (p.alive) {
            p.wavesSurvived += 1;
            p.score += 35;
            p.expression = 'happy';
            setBubble(p, 'AMAN BOS!', 0.9);
          }
        }
        if (state.warnaWave >= state.config.warnaMaxWaves) {
          finishCurrentRound(state, events);
          return;
        }
        state.warnaPhase = 'reset';
        state.warnaTimer = state.config.warnaResetSec;
        reshuffleWarnaColors(state);
      }
    } else if (state.warnaPhase === 'reset') {
      if (state.warnaTimer <= 0) {
        state.warnaWave += 1;
        state.warnaPhase = 'announce';
        state.safeColorId = pickNextSafeColor(state);
        state.warnaTimer = getWarnaAnnounceDuration(state.config, state.warnaWave);
        state.lastTickSec = Math.ceil(state.warnaTimer);
        events.push({ type: 'color_call', colorId: state.safeColorId, wave: state.warnaWave });
      }
    }
  }

  // Update crumbling and falling tiles
  for (const tile of state.tiles) {
    if (tile.state === 'crumbling') {
      tile.crumbleTimer -= dt;
      if (tile.crumbleTimer <= 0) {
        tile.state = 'falling';
        tile.fallVel = -1.2;
        state.totalTilesBroken += 1;
      }
    } else if (tile.state === 'falling') {
      tile.fallVel -= 19 * dt;
      tile.y += tile.fallVel * dt;
      if (tile.y < state.config.lavaDeathY - 2.0) {
        tile.state = 'gone';
      }
    }
  }

  // 2. Arena Hazards (Sweeper, Wind Gusts, Meteors)
  if (state.arena.hasSweeperBeam) {
    const speedRamp = 1 + Math.min(0.65, state.roundElapsed / 50);
    state.sweeperAngle += state.arena.sweeperSpeed * speedRamp * dt;
  }

  if (state.arena.hasWindGusts) {
    state.windCycleTimer -= dt;
    if (state.windCycleTimer <= 0) {
      state.windActive = !state.windActive;
      if (state.windActive) {
        state.windDirection = state.prng.next() < 0.5 ? -1 : 1;
        state.windCycleTimer = 2.8;
      } else {
        state.windCycleTimer = 3.2;
      }
    }
  }

  if (state.arena.hasMeteorCracks) {
    state.meteorSpawnTimer -= dt;
    if (state.meteorSpawnTimer <= 0) {
      spawnMeteor(state);
      state.meteorSpawnTimer = state.arena.meteorIntervalSec;
    }
  }

  for (let i = state.meteors.length - 1; i >= 0; i -= 1) {
    const m = state.meteors[i];
    if (!m) continue;
    m.timeLeft -= dt;
    const progress = 1 - Math.max(0, m.timeLeft / m.totalTime);
    m.y = m.targetY + (1 - progress * progress) * 12;
    if (m.timeLeft <= 0) {
      const tile = state.tileMap.get(m.tileId);
      if (tile && tile.state === 'solid') {
        tile.state = 'crumbling';
        tile.crumbleTimer = 0.25;
      }
      // Knock nearby players
      for (const p of state.players) {
        if (!p.alive || Math.abs(p.y - m.targetY) > 1.8) continue;
        const d = Math.hypot(p.x - m.x, p.z - m.z);
        if (d < 2.2) {
          const nx = d > 0.01 ? (p.x - m.x) / d : 1;
          const nz = d > 0.01 ? (p.z - m.z) / d : 0;
          p.vx += nx * 8.5;
          p.vz += nz * 8.5;
          p.vy = Math.max(p.vy, 5.5);
          p.grounded = false;
          p.expression = 'bonk';
          setBubble(p, 'METEOR!', 0.9);
        }
      }
      addSplash(state, m.x, m.targetY + 0.2, m.z, '#FF6B35', 'meteor', 0.65);
      state.cameraShake = Math.max(state.cameraShake, 0.3);
      events.push({ type: 'meteor_hit', x: m.x, y: m.targetY, z: m.z });
      state.meteors.splice(i, 1);
    }
  }

  // 3. Gems Spawn & Pickup
  state.gemSpawnTimer -= dt;
  if (state.gemSpawnTimer <= 0) {
    spawnGem(state);
    state.gemSpawnTimer = state.config.gemSpawnIntervalSec;
  }
  for (let i = state.gems.length - 1; i >= 0; i -= 1) {
    const g = state.gems[i];
    if (!g) continue;
    g.bobPhase += dt * 3.4;
    const hostTile = state.tileMap.get(g.tileId);
    if (!hostTile || (hostTile.state !== 'solid' && hostTile.state !== 'crumbling')) {
      state.gems.splice(i, 1);
    }
  }

  // 4. Player Movement, Physics, Collisions, & Hazards
  const friction = state.config.groundFriction * state.arena.frictionMultiplier;
  const accel = state.config.groundAccel * Math.max(0.45, state.arena.frictionMultiplier);

  for (const p of state.players) {
    if (p.bubbleTimer > 0) {
      p.bubbleTimer -= dt;
      if (p.bubbleTimer <= 0) p.bubbleText = null;
    }
    if (!p.alive) continue;

    p.score += dt * 6; // Survival points
    p.actionCooldown = Math.max(0, p.actionCooldown - dt);
    p.stunTimer = Math.max(0, p.stunTimer - dt);
    p.diveTimer = Math.max(0, p.diveTimer - dt);
    p.dashTimer = Math.max(0, p.dashTimer - dt);
    p.jumpBufferTimer = Math.max(0, p.jumpBufferTimer - dt);

    if (p.lastShovedTimer > 0) {
      p.lastShovedTimer -= dt;
      if (p.lastShovedTimer <= 0) p.lastShovedBy = null;
    }

    if (p.grounded) {
      p.coyoteTimer = state.config.coyoteTimeSec;
    } else {
      p.coyoteTimer = Math.max(0, p.coyoteTimer - dt);
    }

    // Input acceleration (skipped while dashing/diving/stunned)
    if (p.dashTimer <= 0 && p.diveTimer <= 0 && p.stunTimer <= 0) {
      const targetVx = p.stickX * state.config.moveSpeed;
      const targetVz = p.stickY * state.config.moveSpeed;
      const ctrl = p.grounded ? 1 : state.config.airControlFactor;
      const hasInput = Math.hypot(p.stickX, p.stickY) > 0.08;
      if (hasInput) {
        const rate = Math.min(1, accel * ctrl * dt / Math.max(1, state.config.moveSpeed));
        p.vx += (targetVx - p.vx) * Math.min(1, rate * 2.1);
        p.vz += (targetVz - p.vz) * Math.min(1, rate * 2.1);
      } else if (p.grounded) {
        const decay = Math.exp(-friction * dt);
        p.vx *= decay;
        p.vz *= decay;
      }
    } else if (p.stunTimer > 0 && p.grounded) {
      const decay = Math.exp(-friction * 0.5 * dt);
      p.vx *= decay;
      p.vz *= decay;
    }

    // Steam wind force on Pabrik
    if (state.arena.hasWindGusts && state.windActive) {
      p.vx += state.windDirection * state.arena.windForce * dt;
    }

    // Gravity
    p.vy -= state.config.gravity * dt;

    const prevY = p.y;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.z += p.vz * dt;

    // Soft outer containment so players don't fly infinitely off camera
    const maxBound = 10.5;
    if (Math.hypot(p.x, p.z) > maxBound) {
      const scale = maxBound / Math.hypot(p.x, p.z);
      p.x *= scale;
      p.z *= scale;
    }

    // Floor & Tile landing check
    const tile = p.vy <= 0.1 ? findSupportingTile(state, p.x, prevY, p.y, p.z) : null;
    if (tile) {
      p.y = tile.y;
      p.vy = 0;
      p.grounded = true;
      p.diveUsed = false;
      p.currentLayer = tile.layer;
      p.currentTileId = tile.id;
      p.onCrumblingTile = tile.state === 'crumbling';
      p.onUnsafeTile = state.mode === 'warna' && tile.colorId !== state.safeColorId;

      // In Runtuh mode, stepping on a solid tile makes it crumble!
      if (state.mode === 'runtuh' && tile.state === 'solid') {
        tile.state = 'crumbling';
        tile.crumbleTimer = state.config.tileCrumbleSec;
        p.tilesTriggered += 1;
        p.score += 4;
        p.onCrumblingTile = true;
        events.push({ type: 'tile_crack', tileId: tile.id });
      }

      // Execute buffered jump immediately on touch-down
      if (p.jumpBufferTimer > 0) {
        p.vy = state.config.jumpVelocity;
        p.grounded = false;
        p.coyoteTimer = 0;
        p.jumpBufferTimer = 0;
        events.push({ type: 'jump', playerId: p.id });
      }
    } else {
      p.grounded = false;
      p.currentTileId = null;
      p.onCrumblingTile = false;
      p.onUnsafeTile = state.mode === 'warna' && state.warnaPhase === 'drop';
      // Estimate current layer while falling
      if (state.mode === 'runtuh') {
        if (p.y >= state.config.layerHeight * 1.5) p.currentLayer = 2;
        else if (p.y >= state.config.layerHeight * 0.5) p.currentLayer = 1;
        else p.currentLayer = 0;
      } else {
        p.currentLayer = 0;
      }
    }

    // Bounce Pads check
    for (const pad of state.arena.bouncePads) {
      const padLayer = state.mode === 'warna' ? 0 : pad.layer;
      const padY = padLayer * state.config.layerHeight;
      if (Math.abs(p.y - padY) <= 0.75 && p.vy <= 2.0) {
        const d = Math.hypot(p.x - pad.x, p.z - pad.z);
        if (d <= pad.radius + state.config.playerRadius * 0.4) {
          p.vy = pad.boostY;
          p.grounded = false;
          p.diveUsed = false;
          p.expression = 'happy';
          setBubble(p, 'BOINGGG!', 0.9);
          addSplash(state, pad.x, padY + 0.3, pad.z, '#38BDF8', 'bounce', 0.45);
          events.push({ type: 'bounce', playerId: p.id });
        }
      }
    }

    // Rotating Obsidian Sweeper Beam check (Candi)
    if (state.arena.hasSweeperBeam) {
      const beamLayers = state.mode === 'runtuh' ? [0, 1] : [0];
      for (const bLayer of beamLayers) {
        const beamY = bLayer * state.config.layerHeight + 0.52;
        if (Math.abs(p.y + 0.45 - beamY) < 0.72) {
          const dirX = Math.cos(state.sweeperAngle);
          const dirZ = Math.sin(state.sweeperAngle);
          const proj = p.x * dirX + p.z * dirZ;
          if (Math.abs(proj) <= state.arena.sweeperLength) {
            const perp = Math.abs(-p.x * dirZ + p.z * dirX);
            if (perp < 0.58 + state.config.playerRadius) {
              // Sweeper tangent knockback
              const sign = proj >= 0 ? 1 : -1;
              const tangX = -dirZ * sign;
              const tangZ = dirX * sign;
              p.vx = tangX * 11.2;
              p.vz = tangZ * 11.2;
              p.vy = Math.max(p.vy, 5.4);
              p.grounded = false;
              p.stunTimer = 0.3;
              p.expression = 'bonk';
              setBubble(p, 'KESAPU!', 0.95);
            }
          }
        }
      }
    }

    // Gem pickup check
    for (let i = state.gems.length - 1; i >= 0; i -= 1) {
      const g = state.gems[i];
      if (!g) continue;
      if (Math.abs(p.y + 0.5 - g.y) < 1.25 && Math.hypot(p.x - g.x, p.z - g.z) < 1.1) {
        p.score += 45;
        p.gemsCollected += 1;
        p.expression = 'victory';
        setBubble(p, 'PERMATA +45! 💎', 1.0);
        addSplash(state, g.x, g.y, g.z, '#FDE047', 'gem', 0.5);
        state.gems.splice(i, 1);
        events.push({ type: 'gem', playerId: p.id });
      }
    }

    // Dynamic Expression update
    if (p.stunTimer > 0) {
      p.expression = 'bonk';
    } else if (p.diveTimer > 0) {
      p.expression = 'dive';
    } else if (p.y < -0.6 || (state.mode === 'warna' && p.onUnsafeTile && state.warnaTimer < 1.3)) {
      p.expression = 'panic';
    } else if (p.onCrumblingTile && p.currentLayer === 0) {
      p.expression = 'panic';
    } else if (Math.hypot(p.vx, p.vz) > 4.2) {
      p.expression = 'focus';
    } else {
      p.expression = 'happy';
    }

    // Lava Death check
    if (p.y <= state.config.lavaDeathY) {
      p.alive = false;
      state.eliminatedCount += 1;
      p.eliminatedOrder = state.eliminatedCount;
      p.expression = 'panic';
      setBubble(p, 'PANASSS!! 🔥', 1.3);
      addSplash(state, p.x, state.config.lavaDeathY + 0.2, p.z, '#FF5722', 'lava', 0.85);
      state.cameraShake = Math.max(state.cameraShake, 0.42);
      events.push({ type: 'lava_splash', playerId: p.id });

      if (p.lastShovedBy) {
        const shover = state.players.find((pl) => pl.id === p.lastShovedBy);
        if (shover) {
          shover.sabotageKOs += 1;
          shover.score += 80;
          if (shover.alive) {
            shover.expression = 'victory';
            setBubble(shover, 'BYE BYE! +80 😈', 1.4);
          }
          events.push({ type: 'sabotage', shoverId: shover.id, victimId: p.id });
        }
      }
    }
  }

  // 5. Player-to-Player soft body push separation
  const minSep = state.config.playerRadius * 2.05;
  for (let i = 0; i < state.players.length; i += 1) {
    const a = state.players[i];
    if (!a || !a.alive) continue;
    for (let j = i + 1; j < state.players.length; j += 1) {
      const b = state.players[j];
      if (!b || !b.alive) continue;
      if (Math.abs(a.y - b.y) > 1.1) continue;
      const dx = b.x - a.x;
      const dz = b.z - a.z;
      const dist = Math.hypot(dx, dz);
      if (dist > 0.0001 && dist < minSep) {
        const overlap = (minSep - dist) * 0.5;
        const nx = dx / dist;
        const nz = dz / dist;
        a.x -= nx * overlap;
        a.z -= nz * overlap;
        b.x += nx * overlap;
        b.z += nz * overlap;
      }
    }
  }

  // 6. Round End Condition
  const aliveCount = state.players.filter((p) => p.alive).length;
  const shouldEndRound =
    (state.players.length > 1 && aliveCount <= 1) ||
    aliveCount === 0 ||
    state.roundElapsed >= state.config.maxRoundDurationSec;

  if (shouldEndRound) {
    finishCurrentRound(state, events);
  }
}

export function computeUbinResults(state: UbinLavaState): GameResult[] {
  const sorted = [...state.players].sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    if (b.roundWins !== a.roundWins) return b.roundWins - a.roundWins;
    return b.sabotageKOs - a.sabotageKOs;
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

export function buildUbinSummary(state: UbinLavaState): UbinMatchSummary {
  const modeDef = UBIN_MODES.find((m) => m.id === state.mode) ?? UBIN_MODES[0]!;
  const awards: UbinAwardEntry[] = [];

  const topSaboteur = [...state.players].sort((a, b) => b.sabotageKOs - a.sabotageKOs)[0];
  if (topSaboteur && topSaboteur.sabotageKOs > 0) {
    awards.push({
      emoji: '😈',
      title: 'Raja Sikut Lava',
      playerName: topSaboteur.name,
      playerColor: topSaboteur.color,
      detail: `${topSaboteur.sabotageKOs} lawan nyebur ke lahar`,
    });
  }

  const topWinner = [...state.players].sort((a, b) => b.roundWins - a.roundWins)[0];
  if (topWinner && topWinner.roundWins > 0) {
    awards.push({
      emoji: '👑',
      title: 'Kaki Anti Panas',
      playerName: topWinner.name,
      playerColor: topWinner.color,
      detail: `Menang ${topWinner.roundWins}/${state.totalRounds} babak`,
    });
  }

  const topDiver = [...state.players].sort((a, b) => b.divesUsedCount - a.divesUsedCount)[0];
  if (topDiver && topDiver.divesUsedCount > 0) {
    awards.push({
      emoji: '🦅',
      title: 'Akrobat Udara',
      playerName: topDiver.name,
      playerColor: topDiver.color,
      detail: `${topDiver.divesUsedCount}× lompat dive di atas magma`,
    });
  }

  const topGem = [...state.players].sort((a, b) => b.gemsCollected - a.gemsCollected)[0];
  if (topGem && topGem.gemsCollected > 0) {
    awards.push({
      emoji: '💎',
      title: 'Pemburu Permata',
      playerName: topGem.name,
      playerColor: topGem.color,
      detail: `${topGem.gemsCollected} permata magma dikoleksi`,
    });
  }

  return {
    arenaName: state.arena.name,
    arenaEmoji: state.arena.emoji,
    modeLabel: `${modeDef.emoji} ${modeDef.label}`,
    roundsPlayed: state.round,
    totalSabotages: state.players.reduce((sum, p) => sum + p.sabotageKOs, 0),
    totalTilesBroken: state.totalTilesBroken,
    totalGems: state.players.reduce((sum, p) => sum + p.gemsCollected, 0),
    awards: awards.slice(0, 4),
  };
}

export function getSafeColorMeta(state: UbinLavaState) {
  return getUbinTileColor(state.safeColorId);
}
