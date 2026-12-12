import type { AvatarId, GameResult, PlayerPublic } from '@ramean/shared';
import { normalizeStickInput } from '../_shared/input';
import { createSeededRng, type SeededRng } from '../_shared/prng';
import {
  DORONG_CONFIG,
  DORONG_MODES,
  type DorongArenaId,
  type DorongConfig,
  type DorongModeId,
} from './config';
import { getDorongArena, type DorongArenaDef } from './levels';

export const FIXED_DT = DORONG_CONFIG.fixedDt;
export const MATCH_DURATION_SEC = DORONG_CONFIG.lastStandingDurationSec;
export const BLOB_RADIUS = DORONG_CONFIG.blobRadius;
export const PUSH_COOLDOWN_SEC = DORONG_CONFIG.pushCooldownSec;
export const SUPER_PUSH_COOLDOWN_SEC = DORONG_CONFIG.superPushCooldownSec;
export const PUSH_RANGE = DORONG_CONFIG.pushRange;
export const SUPER_PUSH_RANGE = DORONG_CONFIG.superPushRange;
export const PUSH_HALF_ANGLE_RAD = DORONG_CONFIG.pushHalfAngleRad;
export const ARENA_START_RADIUS = 10.6;
export const ARENA_MIN_RADIUS = 2.6;

export type BlobMood = 'focused' | 'charging' | 'grin' | 'panic' | 'flying' | 'winner';
export type TileState = 'solid' | 'warning' | 'fallen';

export interface ArenaTile {
  id: string;
  q: number;
  r: number;
  x: number;
  z: number;
  ring: number;
  radius: number;
  state: TileState;
  stateTimer: number;
  fallY: number;
  fallVy: number;
  shakePhase: number;
}

export interface SweeperBarState {
  id: string;
  angle: number;
  length: number;
  height: number;
  thickness: number;
  speedRad: number;
  color: number;
  stripeColor: number;
}

export interface BumperState {
  id: string;
  x: number;
  z: number;
  radius: number;
  height: number;
  bounce: number;
  hitTimer: number;
}

export interface IceSliderState {
  id: string;
  x: number;
  z: number;
  vx: number;
  vz: number;
  radius: number;
  spin: number;
}

export interface TrampolineState {
  id: string;
  x: number;
  z: number;
  radius: number;
  launchVy: number;
  launchHoriz: number;
  bounceTimer: number;
}

export interface FallingBombState {
  id: string;
  x: number;
  y: number;
  z: number;
  warningTimer: number;
  warningTotal: number;
  blastRadius: number;
  blastKnockback: number;
}

export interface WindState {
  active: boolean;
  warning: boolean;
  timer: number;
  nextGustIn: number;
  dirX: number;
  dirZ: number;
  strength: number;
}

export interface Shockwave3D {
  id: string;
  kind: 'push' | 'super_push' | 'slam' | 'bomb' | 'trampoline';
  x: number;
  y: number;
  z: number;
  fx: number;
  fz: number;
  maxRadius: number;
  color: string;
  age: number;
  duration: number;
}

export interface BlobBody {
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
  fx: number;
  fz: number;
  inputX: number;
  inputZ: number;
  grounded: boolean;
  coyoteTimer: number;
  alive: boolean;
  respawnTimer: number;
  shieldTimer: number;
  eliminatedAt: number | null;
  fallProgress: number;
  pushCooldown: number;
  pushActiveTimer: number;
  isChargingPush: boolean;
  pushChargeSec: number;
  lastPushWasSuper: boolean;
  isSlamming: boolean;
  slamCooldown: number;
  hitFlashTimer: number;
  sweeperInvulnTimer: number;
  lastHitBy: string | null;
  lastHitAt: number | null;
  mood: BlobMood;
  moodTimer: number;
  speechText: string | null;
  speechTimer: number;
  runCycle: number;
  // Stats
  knockouts: number;
  falls: number;
  jumps: number;
  slams: number;
  slamHits: number;
  superPushes: number;
  superPushHits: number;
  score: number;
}

export interface PushHitEvent {
  pusherId: string;
  targetId: string;
  x: number;
  y: number;
  z: number;
  isSuper: boolean;
}

export interface EliminationEvent {
  playerId: string;
  killerId: string | null;
  x: number;
  y: number;
  z: number;
  willRespawn: boolean;
}

export type DorongSimEvent =
  | { type: 'push'; playerId: string; x: number; y: number; z: number; isSuper: boolean; hits: PushHitEvent[] }
  | { type: 'jump'; playerId: string; x: number; y: number; z: number }
  | { type: 'slam_start'; playerId: string; x: number; y: number; z: number }
  | { type: 'slam_land'; playerId: string; x: number; y: number; z: number; hitIds: string[] }
  | { type: 'trampoline'; playerId: string; trampolineId: string; x: number; z: number }
  | { type: 'bumper'; playerId: string; bumperId: string; x: number; z: number }
  | { type: 'sweeper_hit'; playerId: string; x: number; y: number; z: number }
  | { type: 'ice_slider_hit'; playerId: string; x: number; z: number }
  | { type: 'tile_warn'; tileId: string; x: number; z: number }
  | { type: 'tile_fall'; tileId: string; x: number; z: number }
  | { type: 'wind_warning'; dirX: number; dirZ: number }
  | { type: 'wind_gust'; dirX: number; dirZ: number }
  | { type: 'bomb_explode'; x: number; z: number; hitIds: string[] }
  | { type: 'floor_shake' }
  | { type: 'respawn'; playerId: string; x: number; z: number }
  | { type: 'ko'; event: EliminationEvent };

export interface PhysicsStepResult {
  eliminations: EliminationEvent[];
  events: DorongSimEvent[];
}

export interface ArenaState {
  seed: number;
  arena: DorongArenaDef;
  mode: DorongModeId;
  config: DorongConfig;
  durationSec: number;
  elapsedSec: number;
  arenaRadius: number;
  tiles: ArenaTile[];
  sweepers: SweeperBarState[];
  bumpers: BumperState[];
  iceSliders: IceSliderState[];
  trampolines: TrampolineState[];
  bombs: FallingBombState[];
  wind: WindState;
  floorShakeTimer: number;
  nextFloorShakeAt: number;
  nextCollapseAt: number;
  nextBombAt: number;
  blobs: BlobBody[];
  shockwaves: Shockwave3D[];
  firstEliminatedId: string | null;
  firstEliminatedName: string | null;
  lastKoPosition: { x: number; y: number; z: number };
  seqCounter: number;
  rng: SeededRng;
}

export interface DorongPlayerStatSummary {
  playerId: string;
  name: string;
  knockouts: number;
  falls: number;
  jumps: number;
  slams: number;
  superPushes: number;
  survivedSec: number;
  score: number;
  title: string;
}

export interface DorongAwardEntry {
  playerId: string;
  name: string;
  statLabel: string;
}

export interface DorongMatchSummary {
  arenaId: DorongArenaId;
  arenaName: string;
  arenaEmoji: string;
  mode: DorongModeId;
  modeLabel: string;
  totalKOs: number;
  totalSlams: number;
  totalSuperPushes: number;
  winnerName: string | null;
  rajaPanggung: DorongAwardEntry | null;
  tukangBanting: DorongAwardEntry | null;
  akrobatLompat: DorongAwardEntry | null;
  korbanPertama: DorongAwardEntry | null;
  playerStats: Record<string, DorongPlayerStatSummary>;
}

function buildHexTiles(arena: DorongArenaDef): ArenaTile[] {
  const tiles: ArenaTile[] = [];
  const R = arena.hexRadius;
  const sqrt3 = Math.sqrt(3);
  const rings = arena.gridRings;

  for (let q = -rings; q <= rings; q += 1) {
    const r1 = Math.max(-rings, -q - rings);
    const r2 = Math.min(rings, -q + rings);
    for (let r = r1; r <= r2; r += 1) {
      const s = -q - r;
      const ring = Math.max(Math.abs(q), Math.abs(r), Math.abs(s));
      // Pointy-top axial to XZ
      const x = R * sqrt3 * (q + r / 2);
      const z = R * 1.5 * r;
      tiles.push({
        id: `t_${q}_${r}`,
        q,
        r,
        x,
        z,
        ring,
        radius: R * 0.96,
        state: 'solid',
        stateTimer: 0,
        fallY: 0,
        fallVy: 0,
        shakePhase: (q * 1.7 + r * 2.3) % (Math.PI * 2),
      });
    }
  }
  return tiles;
}

function setBlobSpeech(blob: BlobBody, text: string, duration = 1.35): void {
  blob.speechText = text;
  blob.speechTimer = duration;
}

function setBlobMood(blob: BlobBody, mood: BlobMood, duration = 0.85): void {
  blob.mood = mood;
  blob.moodTimer = Math.max(blob.moodTimer, duration);
}

export function createArenaState(
  players: PlayerPublic[],
  options: {
    arenaId?: DorongArenaId;
    mode?: DorongModeId;
    seed?: number;
    config?: Partial<DorongConfig>;
  } = {},
): ArenaState {
  const config: DorongConfig = { ...DORONG_CONFIG, ...options.config };
  const arena = getDorongArena(options.arenaId ?? 'pulau_awan');
  const mode: DorongModeId = options.mode ?? 'last-standing';
  const seed = options.seed ?? 1337;
  const rng = createSeededRng(seed);
  const durationSec =
    mode === 'ko-mania' ? config.koManiaDurationSec : config.lastStandingDurationSec;

  const tiles = buildHexTiles(arena);
  const count = Math.max(1, players.length);
  const spawnRing = Math.min(arena.arenaRadius * 0.44, 4.8);

  const blobs: BlobBody[] = players.map((player, index) => {
    const angle = (index / count) * Math.PI * 2 - Math.PI / 2;
    const x = Math.cos(angle) * spawnRing;
    const z = Math.sin(angle) * spawnRing;
    const fx = -Math.cos(angle);
    const fz = -Math.sin(angle);

    return {
      id: player.id,
      name: player.name,
      avatar: player.avatar,
      color: player.color,
      x,
      y: 0,
      z,
      vx: 0,
      vy: 0,
      vz: 0,
      fx,
      fz,
      inputX: 0,
      inputZ: 0,
      grounded: true,
      coyoteTimer: config.coyoteTimeSec,
      alive: true,
      respawnTimer: 0,
      shieldTimer: 0,
      eliminatedAt: null,
      fallProgress: 0,
      pushCooldown: 0,
      pushActiveTimer: 0,
      isChargingPush: false,
      pushChargeSec: 0,
      lastPushWasSuper: false,
      isSlamming: false,
      slamCooldown: 0,
      hitFlashTimer: 0,
      sweeperInvulnTimer: 0,
      lastHitBy: null,
      lastHitAt: null,
      mood: 'focused',
      moodTimer: 0,
      speechText: null,
      speechTimer: 0,
      runCycle: index * 1.1,
      knockouts: 0,
      falls: 0,
      jumps: 0,
      slams: 0,
      slamHits: 0,
      superPushes: 0,
      superPushHits: 0,
      score: 0,
    };
  });

  const sweepers: SweeperBarState[] = arena.sweepers.map((s) => ({
    id: s.id,
    angle: s.startAngle,
    length: s.length,
    height: s.height,
    thickness: s.thickness,
    speedRad: s.speedRad,
    color: s.color,
    stripeColor: s.stripeColor,
  }));

  const bumpers: BumperState[] = arena.bumpers.map((b) => ({
    id: b.id,
    x: b.x,
    z: b.z,
    radius: b.radius,
    height: b.height,
    bounce: b.bounce,
    hitTimer: 0,
  }));

  const iceSliders: IceSliderState[] = [];
  if (arena.iceSliders.enabled) {
    for (let i = 0; i < arena.iceSliders.count; i += 1) {
      const ang = (i / Math.max(1, arena.iceSliders.count)) * Math.PI * 2 + 0.6;
      const moveAng = ang + Math.PI * 0.68;
      iceSliders.push({
        id: `ice_slider_${i}`,
        x: Math.cos(ang) * 5.2,
        z: Math.sin(ang) * 5.2,
        vx: Math.cos(moveAng) * arena.iceSliders.speed,
        vz: Math.sin(moveAng) * arena.iceSliders.speed,
        radius: arena.iceSliders.radius,
        spin: 0,
      });
    }
  }

  const trampolines: TrampolineState[] = arena.trampolines.map((t) => ({
    id: t.id,
    x: t.x,
    z: t.z,
    radius: t.radius,
    launchVy: t.launchVy,
    launchHoriz: t.launchHoriz,
    bounceTimer: 0,
  }));

  const wind: WindState = {
    active: false,
    warning: false,
    timer: 0,
    nextGustIn: arena.wind.enabled ? arena.wind.intervalSec * 0.7 : 9999,
    dirX: 1,
    dirZ: 0,
    strength: arena.wind.strength,
  };

  return {
    seed,
    arena,
    mode,
    config,
    durationSec,
    elapsedSec: 0,
    arenaRadius: arena.arenaRadius,
    tiles,
    sweepers,
    bumpers,
    iceSliders,
    trampolines,
    bombs: [],
    wind,
    floorShakeTimer: 0,
    nextFloorShakeAt: arena.floorShakeIntervalSec > 0 ? arena.floorShakeIntervalSec : 9999,
    nextCollapseAt: arena.collapseStartSec,
    nextBombAt: arena.bombs.enabled ? arena.bombs.intervalSec : 9999,
    blobs,
    shockwaves: [],
    firstEliminatedId: null,
    firstEliminatedName: null,
    lastKoPosition: { x: 0, y: 0, z: 0 },
    seqCounter: 0,
    rng,
  };
}

export function computeArenaRadius(elapsedSec: number, state?: ArenaState): number {
  if (state) {
    let maxDist = ARENA_MIN_RADIUS;
    for (const tile of state.tiles) {
      if (tile.state !== 'fallen') {
        const d = Math.hypot(tile.x, tile.z) + tile.radius;
        if (d > maxDist) maxDist = d;
      }
    }
    return maxDist;
  }
  const grace = 6.5;
  if (elapsedSec <= grace) return ARENA_START_RADIUS;
  const progress = Math.max(0, Math.min(1, (elapsedSec - grace) / (MATCH_DURATION_SEC - grace)));
  return ARENA_START_RADIUS - (ARENA_START_RADIUS - ARENA_MIN_RADIUS) * progress;
}

export function setPlayerStick(
  state: ArenaState,
  playerId: string,
  rawX: number,
  rawZ: number,
): void {
  const blob = state.blobs.find((b) => b.id === playerId);
  if (!blob || !blob.alive) return;

  const stick = normalizeStickInput(rawX, rawZ, state.config.stickDeadzone);
  blob.inputX = stick.inputX;
  blob.inputZ = stick.inputY;
  if (stick.active) {
    blob.fx = stick.facingX;
    blob.fz = stick.facingY;
  }
}

export function setPlayerPushHold(
  state: ArenaState,
  playerId: string,
  pressed: boolean,
): { triggered: boolean; isSuper: boolean; hits: PushHitEvent[]; events: DorongSimEvent[] } {
  const blob = state.blobs.find((b) => b.id === playerId);
  if (!blob || !blob.alive) {
    return { triggered: false, isSuper: false, hits: [], events: [] };
  }

  if (pressed) {
    if (blob.pushCooldown > 0) {
      return { triggered: false, isSuper: false, hits: [], events: [] };
    }
    if (blob.isChargingPush) {
      // Second press while charging immediately releases!
      return releaseChargedPush(state, blob);
    }
    blob.isChargingPush = true;
    blob.pushChargeSec = 0;
    blob.mood = 'charging';
    blob.moodTimer = 0.25;
    return { triggered: false, isSuper: false, hits: [], events: [] };
  }

  // Released!
  if (blob.isChargingPush) {
    return releaseChargedPush(state, blob);
  }
  return { triggered: false, isSuper: false, hits: [], events: [] };
}

function releaseChargedPush(
  state: ArenaState,
  blob: BlobBody,
): { triggered: boolean; isSuper: boolean; hits: PushHitEvent[]; events: DorongSimEvent[] } {
  const held = blob.pushChargeSec;
  blob.isChargingPush = false;
  blob.pushChargeSec = 0;

  const isSuper = held >= state.config.pushChargeMinSuperSec;
  const chargeRatio = isSuper
    ? Math.min(
        1,
        (held - state.config.pushChargeMinSuperSec) /
          Math.max(0.05, state.config.pushChargeMaxSec - state.config.pushChargeMinSuperSec),
      ) *
        0.6 +
      0.4
    : 0;

  return triggerPlayerPush(state, blob.id, chargeRatio);
}

export function triggerPlayerPush(
  state: ArenaState,
  playerId: string,
  chargeRatio = 0,
): { triggered: boolean; isSuper: boolean; hits: PushHitEvent[]; events: DorongSimEvent[] } {
  const pusher = state.blobs.find((b) => b.id === playerId);
  if (!pusher || !pusher.alive || pusher.pushCooldown > 0) {
    return { triggered: false, isSuper: false, hits: [], events: [] };
  }

  const clampedCharge = Math.max(0, Math.min(1, chargeRatio));
  const isSuper = clampedCharge >= 0.35;
  const cfg = state.config;

  pusher.isChargingPush = false;
  pusher.pushChargeSec = 0;
  pusher.lastPushWasSuper = isSuper;
  pusher.pushCooldown = isSuper ? cfg.superPushCooldownSec : cfg.pushCooldownSec;
  pusher.pushActiveTimer = isSuper ? 0.28 : 0.19;
  if (isSuper) {
    pusher.superPushes += 1;
    setBlobSpeech(pusher, 'SUPER!', 1.0);
  }

  const lunge = cfg.pushLungeSpeed * (isSuper ? 1.5 : 1.0);
  pusher.vx += pusher.fx * lunge;
  pusher.vz += pusher.fz * lunge;

  const range = isSuper ? cfg.superPushRange : cfg.pushRange;
  state.seqCounter += 1;
  state.shockwaves.push({
    id: `sw_${state.seqCounter}`,
    kind: isSuper ? 'super_push' : 'push',
    x: pusher.x,
    y: Math.max(0.15, pusher.y + 0.45),
    z: pusher.z,
    fx: pusher.fx,
    fz: pusher.fz,
    maxRadius: range + cfg.blobRadius * 0.4,
    color: isSuper ? '#FFD23F' : pusher.color,
    age: 0,
    duration: isSuper ? 0.36 : 0.24,
  });

  const hits: PushHitEvent[] = [];
  const cosHalf = Math.cos(isSuper ? cfg.pushHalfAngleRad * 1.15 : cfg.pushHalfAngleRad);
  const maxDist = range + cfg.blobRadius;

  for (const target of state.blobs) {
    if (!target.alive || target.id === pusher.id) continue;
    if (target.shieldTimer > 0) continue;

    // Must be roughly within vertical reach (allows jumping over ground pushes!)
    if (Math.abs(target.y - pusher.y) > (isSuper ? 2.1 : 1.45)) continue;

    const dx = target.x - pusher.x;
    const dz = target.z - pusher.z;
    const dist = Math.hypot(dx, dz);
    if (dist > maxDist) continue;

    const nx = dist > 0.001 ? dx / dist : pusher.fx;
    const nz = dist > 0.001 ? dz / dist : pusher.fz;
    const dot = nx * pusher.fx + nz * pusher.fz;

    if (dist <= cfg.blobRadius * 2.3 || dot >= cosHalf) {
      const closeness = 1 - Math.min(1, dist / maxDist);
      const knockBase = isSuper
        ? cfg.pushKnockbackBase +
          (cfg.superPushKnockbackMax - cfg.pushKnockbackBase) * clampedCharge
        : cfg.pushKnockbackBase * (0.9 + closeness * 0.25);

      target.vx += nx * knockBase;
      target.vz += nz * knockBase;
      target.vy = Math.max(target.vy, isSuper ? 7.8 : 4.2);
      target.grounded = false;
      target.hitFlashTimer = isSuper ? 0.34 : 0.22;
      target.lastHitBy = pusher.id;
      target.lastHitAt = state.elapsedSec;
      target.isChargingPush = false;
      target.pushChargeSec = 0;

      setBlobMood(target, 'flying', 0.95);
      setBlobSpeech(target, isSuper ? 'WUUUSH!' : 'AWAS!', 1.15);

      if (isSuper) {
        pusher.superPushHits += 1;
      }

      hits.push({
        pusherId: pusher.id,
        targetId: target.id,
        x: (pusher.x + target.x) * 0.5,
        y: Math.max(0.4, (pusher.y + target.y) * 0.5 + 0.5),
        z: (pusher.z + target.z) * 0.5,
        isSuper,
      });
    }
  }

  if (hits.length > 0) {
    setBlobMood(pusher, 'grin', 0.9);
    setBlobSpeech(pusher, isSuper ? 'BYE BYE!' : 'BYE!', 1.0);
  }

  const events: DorongSimEvent[] = [
    {
      type: 'push',
      playerId: pusher.id,
      x: pusher.x,
      y: pusher.y,
      z: pusher.z,
      isSuper,
      hits,
    },
  ];
  return { triggered: true, isSuper, hits, events };
}

export function triggerPlayerJumpOrSlam(
  state: ArenaState,
  playerId: string,
): { action: 'none' | 'jump' | 'slam'; events: DorongSimEvent[] } {
  const blob = state.blobs.find((b) => b.id === playerId);
  if (!blob || !blob.alive) return { action: 'none', events: [] };

  const cfg = state.config;

  // Ground jump (with coyote grace)
  if (blob.grounded || blob.coyoteTimer > 0) {
    blob.vy = cfg.jumpVy;
    blob.grounded = false;
    blob.coyoteTimer = 0;
    blob.isSlamming = false;
    blob.jumps += 1;
    // Cancel push charge if jumping
    if (blob.isChargingPush) {
      blob.isChargingPush = false;
      blob.pushChargeSec = 0;
    }
    return {
      action: 'jump',
      events: [{ type: 'jump', playerId: blob.id, x: blob.x, y: blob.y, z: blob.z }],
    };
  }

  // Mid-air Ground Slam!
  if (!blob.isSlamming && blob.y > 0.38 && blob.slamCooldown <= 0) {
    blob.isSlamming = true;
    blob.slamCooldown = cfg.slamCooldownSec;
    blob.vy = cfg.slamVy;
    blob.vx *= 0.45;
    blob.vz *= 0.45;
    blob.slams += 1;
    setBlobMood(blob, 'charging', 0.55);
    setBlobSpeech(blob, 'SLAM!', 1.1);
    return {
      action: 'slam',
      events: [{ type: 'slam_start', playerId: blob.id, x: blob.x, y: blob.y, z: blob.z }],
    };
  }

  return { action: 'none', events: [] };
}

export function findTileUnderPoint(state: ArenaState, x: number, z: number): ArenaTile | null {
  let best: ArenaTile | null = null;
  let bestDistSq = Infinity;
  for (const tile of state.tiles) {
    if (tile.state === 'fallen') continue;
    const dx = x - tile.x;
    const dz = z - tile.z;
    const dSq = dx * dx + dz * dz;
    // Hex inscribed + generous edge forgiveness so movement feels crisp
    const supportR = tile.radius * 1.06;
    if (dSq <= supportR * supportR && dSq < bestDistSq) {
      bestDistSq = dSq;
      best = tile;
    }
  }
  return best;
}

export function hasGroundSupport(state: ArenaState, x: number, z: number): boolean {
  return findTileUnderPoint(state, x, z) !== null;
}

function isNearArenaEdge(state: ArenaState, x: number, z: number): boolean {
  const tile = findTileUnderPoint(state, x, z);
  if (!tile) return true;
  if (tile.state === 'warning') return true;
  // Check if any cardinal probe 1.35m away lacks ground support
  const probe = 1.35;
  return (
    !hasGroundSupport(state, x + probe, z) ||
    !hasGroundSupport(state, x - probe, z) ||
    !hasGroundSupport(state, x, z + probe) ||
    !hasGroundSupport(state, x, z - probe)
  );
}

function pickSafeRespawnSpot(state: ArenaState): { x: number; z: number } {
  const solidTiles = state.tiles.filter((t) => t.state === 'solid');
  const pool = solidTiles.length > 0 ? solidTiles : state.tiles.filter((t) => t.state !== 'fallen');
  if (pool.length === 0) return { x: 0, z: 0 };

  // Prefer inner tiles
  const inner = pool.filter((t) => t.ring <= 2);
  const candidates = inner.length > 0 ? inner : pool;
  const pick = candidates[state.rng.int(0, candidates.length - 1)]!;
  return { x: pick.x, z: pick.z };
}

function triggerTileCollapseBatch(state: ArenaState, events: DorongSimEvent[]): void {
  const minSafeRing = state.mode === 'ko-mania' ? Math.max(2, state.arena.minSafeRings) : state.arena.minSafeRings;
  // Find highest ring that still has solid tiles > minSafeRing
  let maxRing = -1;
  for (const tile of state.tiles) {
    if (tile.state === 'solid' && tile.ring > minSafeRing && tile.ring > maxRing) {
      maxRing = tile.ring;
    }
  }
  if (maxRing < 0) return;

  const candidates = state.tiles.filter((t) => t.state === 'solid' && t.ring === maxRing);
  const batch = Math.min(state.arena.collapseBatchSize, candidates.length);
  for (let i = 0; i < batch; i += 1) {
    const idx = state.rng.int(0, candidates.length - 1);
    const chosen = candidates.splice(idx, 1)[0]!;
    chosen.state = 'warning';
    chosen.stateTimer = state.config.tileWarningSec;
    events.push({ type: 'tile_warn', tileId: chosen.id, x: chosen.x, z: chosen.z });
  }
}

function distanceToSegment2D(
  px: number,
  pz: number,
  ax: number,
  az: number,
  bx: number,
  bz: number,
): { dist: number; t: number; closestX: number; closestZ: number } {
  const vx = bx - ax;
  const vz = bz - az;
  const lenSq = vx * vx + vz * vz;
  const t = lenSq > 1e-6 ? Math.max(0, Math.min(1, ((px - ax) * vx + (pz - az) * vz) / lenSq)) : 0;
  const cx = ax + vx * t;
  const cz = az + vz * t;
  return { dist: Math.hypot(px - cx, pz - cz), t, closestX: cx, closestZ: cz };
}

export function stepArenaPhysics(state: ArenaState, dt: number): PhysicsStepResult {
  const events: DorongSimEvent[] = [];
  const eliminations: EliminationEvent[] = [];
  const cfg = state.config;

  state.elapsedSec += dt;

  // 1. Tile collapse schedule & falling tiles
  if (state.arena.collapseIntervalSec > 0 && state.elapsedSec >= state.nextCollapseAt) {
    state.nextCollapseAt = state.elapsedSec + state.arena.collapseIntervalSec;
    triggerTileCollapseBatch(state, events);
  }

  for (const tile of state.tiles) {
    if (tile.state === 'warning') {
      tile.stateTimer -= dt;
      tile.shakePhase += dt * 36;
      if (tile.stateTimer <= 0) {
        tile.state = 'fallen';
        tile.fallVy = -1.5;
        events.push({ type: 'tile_fall', tileId: tile.id, x: tile.x, z: tile.z });
      }
    } else if (tile.state === 'fallen') {
      tile.fallVy -= cfg.gravity * 0.75 * dt;
      tile.fallY += tile.fallVy * dt;
    }
  }

  state.arenaRadius = computeArenaRadius(state.elapsedSec, state);

  // 2. Wind gusts (Pulau Awan)
  if (state.arena.wind.enabled) {
    const w = state.wind;
    if (!w.active && !w.warning) {
      w.nextGustIn -= dt;
      if (w.nextGustIn <= 0) {
        const ang = state.rng.range(0, Math.PI * 2);
        w.dirX = Math.cos(ang);
        w.dirZ = Math.sin(ang);
        w.warning = true;
        w.timer = state.arena.wind.warningSec;
        events.push({ type: 'wind_warning', dirX: w.dirX, dirZ: w.dirZ });
      }
    } else if (w.warning) {
      w.timer -= dt;
      if (w.timer <= 0) {
        w.warning = false;
        w.active = true;
        w.timer = state.arena.wind.durationSec;
        events.push({ type: 'wind_gust', dirX: w.dirX, dirZ: w.dirZ });
      }
    } else if (w.active) {
      w.timer -= dt;
      if (w.timer <= 0) {
        w.active = false;
        w.nextGustIn = state.arena.wind.intervalSec;
      }
    }
  }

  // 3. Floor shake (Palang Putar / Kawah Trampolin)
  if (state.floorShakeTimer > 0) {
    state.floorShakeTimer = Math.max(0, state.floorShakeTimer - dt);
  } else if (
    state.arena.floorShakeIntervalSec > 0 &&
    state.elapsedSec >= state.nextFloorShakeAt
  ) {
    state.floorShakeTimer = 2.0;
    state.nextFloorShakeAt = state.elapsedSec + state.arena.floorShakeIntervalSec;
    events.push({ type: 'floor_shake' });
    // Small chaotic radial jolt to grounded blobs
    for (const blob of state.blobs) {
      if (blob.alive && blob.grounded) {
        const ang = state.rng.range(0, Math.PI * 2);
        blob.vx += Math.cos(ang) * 3.4;
        blob.vz += Math.sin(ang) * 3.4;
        blob.vy = Math.max(blob.vy, 3.2);
        blob.grounded = false;
      }
    }
  }

  // 4. Sweeper bars rotation (speeds up slightly over time!)
  const tempoMult = 1 + Math.min(0.45, state.elapsedSec / Math.max(30, state.durationSec) * 0.45);
  for (const sw of state.sweepers) {
    sw.angle += sw.speedRad * tempoMult * dt;
  }

  // 5. Bumpers & trampolines timers
  for (const b of state.bumpers) {
    if (b.hitTimer > 0) b.hitTimer = Math.max(0, b.hitTimer - dt);
  }
  for (const tr of state.trampolines) {
    if (tr.bounceTimer > 0) tr.bounceTimer = Math.max(0, tr.bounceTimer - dt);
  }

  // 6. Ice sliders (Gletser Licin)
  for (const slider of state.iceSliders) {
    slider.x += slider.vx * dt;
    slider.z += slider.vz * dt;
    slider.spin += dt * 3.2;

    const maxBound = Math.max(4.2, state.arenaRadius - 1.4);
    const dist = Math.hypot(slider.x, slider.z);
    if (dist > maxBound) {
      const nx = slider.x / dist;
      const nz = slider.z / dist;
      slider.x = nx * maxBound;
      slider.z = nz * maxBound;
      const dot = slider.vx * nx + slider.vz * nz;
      if (dot > 0) {
        slider.vx -= 2 * dot * nx;
        slider.vz -= 2 * dot * nz;
      }
    }

    // Bounce off bumpers
    for (const bmp of state.bumpers) {
      const dx = slider.x - bmp.x;
      const dz = slider.z - bmp.z;
      const d = Math.hypot(dx, dz);
      const minD = slider.radius + bmp.radius;
      if (d < minD && d > 0.001) {
        const nx = dx / d;
        const nz = dz / d;
        slider.x = bmp.x + nx * minD;
        slider.z = bmp.z + nz * minD;
        const dot = slider.vx * nx + slider.vz * nz;
        if (dot < 0) {
          slider.vx -= 2 * dot * nx;
          slider.vz -= 2 * dot * nz;
        }
      }
    }
  }

  // 7. Falling bombs (Kawah Trampolin)
  if (state.arena.bombs.enabled && state.elapsedSec >= state.nextBombAt) {
    state.nextBombAt = state.elapsedSec + state.arena.bombs.intervalSec;
    const solid = state.tiles.filter((t) => t.state !== 'fallen');
    if (solid.length > 0) {
      const targetTile = solid[state.rng.int(0, solid.length - 1)]!;
      state.seqCounter += 1;
      state.bombs.push({
        id: `bomb_${state.seqCounter}`,
        x: targetTile.x,
        y: 14,
        z: targetTile.z,
        warningTimer: state.arena.bombs.warningSec,
        warningTotal: state.arena.bombs.warningSec,
        blastRadius: state.arena.bombs.blastRadius,
        blastKnockback: state.arena.bombs.blastKnockback,
      });
    }
  }

  for (let i = state.bombs.length - 1; i >= 0; i -= 1) {
    const bomb = state.bombs[i]!;
    bomb.warningTimer -= dt;
    const frac = Math.max(0, bomb.warningTimer / Math.max(0.1, bomb.warningTotal));
    bomb.y = frac * frac * 14;

    if (bomb.warningTimer <= 0) {
      state.bombs.splice(i, 1);
      const hitIds: string[] = [];
      for (const blob of state.blobs) {
        if (!blob.alive || blob.shieldTimer > 0) continue;
        const dx = blob.x - bomb.x;
        const dz = blob.z - bomb.z;
        const d = Math.hypot(dx, dz);
        if (d <= bomb.blastRadius + cfg.blobRadius) {
          const nx = d > 0.001 ? dx / d : 1;
          const nz = d > 0.001 ? dz / d : 0;
          const falloff = 1 - Math.min(0.65, d / (bomb.blastRadius + cfg.blobRadius));
          blob.vx += nx * bomb.blastKnockback * (0.6 + falloff * 0.65);
          blob.vz += nz * bomb.blastKnockback * (0.6 + falloff * 0.65);
          blob.vy = Math.max(blob.vy, 9.5);
          blob.grounded = false;
          blob.hitFlashTimer = 0.35;
          setBlobMood(blob, 'flying', 1.0);
          setBlobSpeech(blob, 'DUAAR!', 1.2);
          hitIds.push(blob.id);
        }
      }

      // Crack tile directly under explosion (if beyond minSafeRings)
      const under = findTileUnderPoint(state, bomb.x, bomb.z);
      if (under && under.state === 'solid' && under.ring > state.arena.minSafeRings) {
        under.state = 'warning';
        under.stateTimer = Math.min(1.1, cfg.tileWarningSec);
        events.push({ type: 'tile_warn', tileId: under.id, x: under.x, z: under.z });
      }

      state.seqCounter += 1;
      state.shockwaves.push({
        id: `sw_${state.seqCounter}`,
        kind: 'bomb',
        x: bomb.x,
        y: 0.25,
        z: bomb.z,
        fx: 1,
        fz: 0,
        maxRadius: bomb.blastRadius,
        color: '#FF5400',
        age: 0,
        duration: 0.42,
      });

      events.push({ type: 'bomb_explode', x: bomb.x, z: bomb.z, hitIds });
    }
  }

  // 8. Update blobs: timers, charge, steering, 3D gravity, ground & hazards
  const dragGround = Math.exp(-state.arena.drag * dt);
  const dragAir = Math.exp(-state.arena.drag * 0.28 * dt);

  for (const blob of state.blobs) {
    if (blob.pushCooldown > 0) blob.pushCooldown = Math.max(0, blob.pushCooldown - dt);
    if (blob.pushActiveTimer > 0) blob.pushActiveTimer = Math.max(0, blob.pushActiveTimer - dt);
    if (blob.slamCooldown > 0) blob.slamCooldown = Math.max(0, blob.slamCooldown - dt);
    if (blob.hitFlashTimer > 0) blob.hitFlashTimer = Math.max(0, blob.hitFlashTimer - dt);
    if (blob.shieldTimer > 0) blob.shieldTimer = Math.max(0, blob.shieldTimer - dt);
    if (blob.sweeperInvulnTimer > 0) {
      blob.sweeperInvulnTimer = Math.max(0, blob.sweeperInvulnTimer - dt);
    }
    if (blob.speechTimer > 0) {
      blob.speechTimer = Math.max(0, blob.speechTimer - dt);
      if (blob.speechTimer === 0) blob.speechText = null;
    }
    if (blob.moodTimer > 0) {
      blob.moodTimer = Math.max(0, blob.moodTimer - dt);
    }

    if (!blob.alive) {
      blob.fallProgress = Math.min(1, blob.fallProgress + dt * 1.4);
      blob.vy -= cfg.gravity * dt;
      blob.x += blob.vx * dt * 0.35;
      blob.y += blob.vy * dt;
      blob.z += blob.vz * dt * 0.35;

      // KO Mania respawn logic
      if (state.mode === 'ko-mania' && blob.respawnTimer > 0) {
        blob.respawnTimer = Math.max(0, blob.respawnTimer - dt);
        if (blob.respawnTimer === 0) {
          const spot = pickSafeRespawnSpot(state);
          blob.alive = true;
          blob.x = spot.x;
          blob.y = 4.2;
          blob.z = spot.z;
          blob.vx = 0;
          blob.vy = 0;
          blob.vz = 0;
          blob.grounded = false;
          blob.isSlamming = false;
          blob.isChargingPush = false;
          blob.pushChargeSec = 0;
          blob.fallProgress = 0;
          blob.shieldTimer = cfg.respawnShieldSec;
          blob.lastHitBy = null;
          blob.lastHitAt = null;
          setBlobMood(blob, 'focused', 0.5);
          setBlobSpeech(blob, 'BALIK LAGI!', 1.1);
          events.push({ type: 'respawn', playerId: blob.id, x: spot.x, z: spot.z });
        }
      }
      continue;
    }

    // Charge timer & auto-release safeguard
    if (blob.isChargingPush) {
      blob.pushChargeSec += dt;
      blob.mood = 'charging';
      if (blob.pushChargeSec >= cfg.pushAutoReleaseSec) {
        const rel = releaseChargedPush(state, blob);
        events.push(...rel.events);
      }
    }

    // Steering acceleration
    const inputMag = Math.hypot(blob.inputX, blob.inputZ);
    const chargeSpeedMult = blob.isChargingPush ? 0.62 : 1.0;
    const airMult = blob.grounded ? 1.0 : cfg.airControlFactor;
    const maxSpeed = cfg.maxMoveSpeed * chargeSpeedMult;

    if (inputMag > 0 && !blob.isSlamming) {
      const accel = cfg.moveAccel * state.arena.accelMult * airMult;
      const currentAlong = (blob.vx * blob.inputX + blob.vz * blob.inputZ) / inputMag;
      if (currentAlong < maxSpeed * inputMag) {
        blob.vx += blob.inputX * accel * dt;
        blob.vz += blob.inputZ * accel * dt;

        // Soft speed clamp only if not already knocked back fast
        const horizSpeed = Math.hypot(blob.vx, blob.vz);
        if (
          horizSpeed > maxSpeed &&
          currentAlong >= 0 &&
          horizSpeed < maxSpeed + accel * dt * 1.6
        ) {
          const cap = maxSpeed * inputMag;
          blob.vx = (blob.vx / horizSpeed) * cap;
          blob.vz = (blob.vz / horizSpeed) * cap;
        }
      }

      if (state.arena.id === 'gletser_licin' && blob.grounded && blob.speechTimer <= 0) {
        const speed = Math.hypot(blob.vx, blob.vz);
        const dotMove = speed > 2.5 ? (blob.vx * blob.inputX + blob.vz * blob.inputZ) / (speed * inputMag) : 1;
        if (dotMove < -0.35) {
          setBlobSpeech(blob, 'LICIN!', 0.9);
        }
      }
    }

    // Wind force
    if (state.wind.active) {
      const windMult = blob.grounded ? 1.0 : 0.72;
      blob.vx += state.wind.dirX * state.wind.strength * windMult * dt;
      blob.vz += state.wind.dirZ * state.wind.strength * windMult * dt;
    }

    // Drag
    const dFac = blob.grounded ? dragGround : dragAir;
    blob.vx *= dFac;
    blob.vz *= dFac;
    if (Math.hypot(blob.vx, blob.vz) < 0.04 && inputMag === 0) {
      blob.vx = 0;
      blob.vz = 0;
    }

    // 3D Gravity & Integration
    if (!blob.grounded) {
      blob.vy -= cfg.gravity * dt;
    }
    const prevY = blob.y;
    blob.x += blob.vx * dt;
    blob.y += blob.vy * dt;
    blob.z += blob.vz * dt;

    // Ground support check
    const tileUnder = findTileUnderPoint(state, blob.x, blob.z);
    if (tileUnder && blob.y <= 0 && prevY >= -0.45 && blob.vy <= 0) {
      const wasSlamming = blob.isSlamming;
      blob.y = 0;
      blob.vy = 0;
      blob.grounded = true;
      blob.coyoteTimer = cfg.coyoteTimeSec;
      blob.isSlamming = false;

      if (wasSlamming) {
        handleGroundSlamImpact(state, blob, events);
      }
    } else if (blob.grounded) {
      if (!tileUnder) {
        // Walked off the edge!
        blob.grounded = false;
      } else {
        blob.y = 0;
        blob.coyoteTimer = cfg.coyoteTimeSec;
      }
    } else if (blob.coyoteTimer > 0) {
      blob.coyoteTimer = Math.max(0, blob.coyoteTimer - dt);
    }

    // Run cycle animation
    const speedH = Math.hypot(blob.vx, blob.vz);
    if (blob.grounded && speedH > 0.35) {
      blob.runCycle += dt * (4 + speedH * 1.45);
    }

    // Dynamic mood evaluation (when not locked by recent grin/flying/charging)
    if (!blob.isChargingPush && blob.moodTimer <= 0) {
      if (blob.y < -0.5 || speedH > 12.5) {
        blob.mood = 'flying';
      } else if (isNearArenaEdge(state, blob.x, blob.z)) {
        blob.mood = 'panic';
        if (blob.speechTimer <= 0 && tileUnder?.state === 'warning') {
          setBlobSpeech(blob, 'AWAS!', 0.9);
        }
      } else {
        blob.mood = 'focused';
      }
    }
  }

  // 9. Pairwise 3D blob-blob collisions
  const minDist = cfg.blobRadius * 2;
  for (let i = 0; i < state.blobs.length; i += 1) {
    const a = state.blobs[i]!;
    if (!a.alive) continue;

    for (let j = i + 1; j < state.blobs.length; j += 1) {
      const b = state.blobs[j]!;
      if (!b.alive) continue;
      if (Math.abs(a.y - b.y) > 1.35) continue;

      const dx = b.x - a.x;
      const dz = b.z - a.z;
      const dist = Math.hypot(dx, dz);
      if (dist < minDist) {
        const nx = dist > 0.001 ? dx / dist : 1;
        const nz = dist > 0.001 ? dz / dist : 0;
        const overlap = (minDist - dist) * 0.5;

        a.x -= nx * overlap;
        a.z -= nz * overlap;
        b.x += nx * overlap;
        b.z += nz * overlap;

        const rvx = b.vx - a.vx;
        const rvz = b.vz - a.vz;
        const velAlongNormal = rvx * nx + rvz * nz;

        if (velAlongNormal < 0) {
          const impulse = -(1 + cfg.collisionRestitution) * velAlongNormal * 0.5;
          a.vx -= impulse * nx;
          a.vz -= impulse * nz;
          b.vx += impulse * nx;
          b.vz += impulse * nz;

          // Credit bumper-to-bumper contact for KO tracking
          const speedA = Math.hypot(a.vx, a.vz);
          const speedB = Math.hypot(b.vx, b.vz);
          if (speedA > speedB + 1.5) {
            b.lastHitBy = a.id;
            b.lastHitAt = state.elapsedSec;
          } else if (speedB > speedA + 1.5) {
            a.lastHitBy = b.id;
            a.lastHitAt = state.elapsedSec;
          }
        }
      }
    }
  }

  // 10. Arena Hazard Collisions (Bumpers, Trampolines, Sweepers, Ice Sliders)
  for (const blob of state.blobs) {
    if (!blob.alive) continue;

    // 10a. Bumpers (pilar es pemantul)
    for (const bmp of state.bumpers) {
      if (blob.y > bmp.height + 0.3) continue;
      const dx = blob.x - bmp.x;
      const dz = blob.z - bmp.z;
      const d = Math.hypot(dx, dz);
      const minD = cfg.blobRadius + bmp.radius;
      if (d < minD) {
        const nx = d > 0.001 ? dx / d : 1;
        const nz = d > 0.001 ? dz / d : 0;
        blob.x = bmp.x + nx * minD;
        blob.z = bmp.z + nz * minD;
        blob.vx = nx * bmp.bounce;
        blob.vz = nz * bmp.bounce;
        blob.vy = Math.max(blob.vy, 3.8);
        blob.grounded = false;
        bmp.hitTimer = 0.28;
        setBlobMood(blob, 'flying', 0.65);
        setBlobSpeech(blob, 'BOING!', 0.9);
        events.push({ type: 'bumper', playerId: blob.id, bumperId: bmp.id, x: bmp.x, z: bmp.z });
      }
    }

    // 10b. Trampolines (Kawah Trampolin)
    for (const tr of state.trampolines) {
      const dx = blob.x - tr.x;
      const dz = blob.z - tr.z;
      const d = Math.hypot(dx, dz);
      if (d <= tr.radius + cfg.blobRadius * 0.35 && blob.y <= 0.42 && blob.vy <= 2.0) {
        blob.vy = tr.launchVy;
        blob.vx += blob.fx * tr.launchHoriz;
        blob.vz += blob.fz * tr.launchHoriz;
        blob.grounded = false;
        blob.isSlamming = false;
        tr.bounceTimer = 0.35;
        setBlobMood(blob, 'grin', 0.75);
        setBlobSpeech(blob, 'WUUU!', 0.95);
        state.seqCounter += 1;
        state.shockwaves.push({
          id: `sw_${state.seqCounter}`,
          kind: 'trampoline',
          x: tr.x,
          y: 0.2,
          z: tr.z,
          fx: 1,
          fz: 0,
          maxRadius: tr.radius * 1.9,
          color: '#FFD23F',
          age: 0,
          duration: 0.32,
        });
        events.push({
          type: 'trampoline',
          playerId: blob.id,
          trampolineId: tr.id,
          x: tr.x,
          z: tr.z,
        });
      }
    }

    // 10c. Rotating 3D Sweeper Bars (can be jumped over with B!)
    if (blob.sweeperInvulnTimer <= 0 && blob.shieldTimer <= 0) {
      for (const sw of state.sweepers) {
        // Player jumps cleanly over the bar when feet y > sweeper.height + 0.36
        if (blob.y > sw.height + 0.36 || blob.y < -0.9) continue;

        const dirX = Math.cos(sw.angle);
        const dirZ = Math.sin(sw.angle);
        const ax = -dirX * sw.length;
        const az = -dirZ * sw.length;
        const bx = dirX * sw.length;
        const bz = dirZ * sw.length;

        const hit = distanceToSegment2D(blob.x, blob.z, ax, az, bx, bz);
        if (hit.dist < cfg.blobRadius + sw.thickness * 0.55) {
          // Tangential velocity of rotating bar at contact point
          const sign = sw.speedRad >= 0 ? 1 : -1;
          const relX = hit.closestX;
          const relZ = hit.closestZ;
          const rDist = Math.hypot(relX, relZ);
          const tanX = rDist > 0.01 ? (-relZ / rDist) * sign : -dirZ * sign;
          const tanZ = rDist > 0.01 ? (relX / rDist) * sign : dirX * sign;
          const outX = rDist > 0.01 ? relX / rDist : 1;
          const outZ = rDist > 0.01 ? relZ / rDist : 0;

          const force = 15.5 + Math.min(6, rDist * 0.55);
          blob.vx = tanX * force * 0.8 + outX * force * 0.55;
          blob.vz = tanZ * force * 0.8 + outZ * force * 0.55;
          blob.vy = Math.max(blob.vy, 6.2);
          blob.grounded = false;
          blob.hitFlashTimer = 0.3;
          blob.sweeperInvulnTimer = 0.38;
          blob.isChargingPush = false;
          blob.pushChargeSec = 0;

          setBlobMood(blob, 'flying', 0.95);
          setBlobSpeech(blob, 'ADUH!', 1.1);
          events.push({
            type: 'sweeper_hit',
            playerId: blob.id,
            x: blob.x,
            y: blob.y + 0.5,
            z: blob.z,
          });
          break;
        }
      }
    }

    // 10d. Sliding Ice Blocks (Gletser Licin — jumpable!)
    for (const sl of state.iceSliders) {
      if (blob.y > 0.85 || blob.shieldTimer > 0) continue;
      const dx = blob.x - sl.x;
      const dz = blob.z - sl.z;
      const d = Math.hypot(dx, dz);
      const minD = cfg.blobRadius + sl.radius;
      if (d < minD) {
        const nx = d > 0.001 ? dx / d : 1;
        const nz = d > 0.001 ? dz / d : 0;
        blob.x = sl.x + nx * minD;
        blob.z = sl.z + nz * minD;
        blob.vx += nx * 13 + sl.vx * 0.65;
        blob.vz += nz * 13 + sl.vz * 0.65;
        blob.vy = Math.max(blob.vy, 4.5);
        blob.grounded = false;
        blob.hitFlashTimer = 0.25;
        setBlobMood(blob, 'flying', 0.8);
        setBlobSpeech(blob, 'LICIN!', 1.0);
        events.push({ type: 'ice_slider_hit', playerId: blob.id, x: blob.x, z: blob.z });
      }
    }
  }

  // 11. Ring-out / Void Elimination Check (y < fallElimY)
  for (const blob of state.blobs) {
    if (!blob.alive) continue;
    if (blob.y < cfg.fallElimY) {
      blob.alive = false;
      blob.falls += 1;
      blob.inputX = 0;
      blob.inputZ = 0;
      blob.isChargingPush = false;
      blob.pushChargeSec = 0;
      blob.isSlamming = false;
      blob.fallProgress = 0;
      setBlobMood(blob, 'flying', 1.4);
      setBlobSpeech(blob, 'TOLONG!', 1.2);

      if (state.mode === 'last-standing') {
        blob.eliminatedAt = state.elapsedSec;
      } else {
        blob.respawnTimer = cfg.respawnDelaySec;
      }

      if (!state.firstEliminatedId) {
        state.firstEliminatedId = blob.id;
        state.firstEliminatedName = blob.name;
      }

      let killerId: string | null = null;
      if (
        blob.lastHitBy &&
        blob.lastHitAt !== null &&
        state.elapsedSec - blob.lastHitAt <= cfg.koCreditWindowSec
      ) {
        killerId = blob.lastHitBy;
        const killer = state.blobs.find((b) => b.id === killerId);
        if (killer) {
          killer.knockouts += 1;
          setBlobMood(killer, 'grin', 1.2);
          setBlobSpeech(killer, 'HAHA!', 1.2);
        }
      }

      state.lastKoPosition = { x: blob.x, y: 0, z: blob.z };
      const elim: EliminationEvent = {
        playerId: blob.id,
        killerId,
        x: blob.x,
        y: blob.y,
        z: blob.z,
        willRespawn: state.mode === 'ko-mania',
      };
      eliminations.push(elim);
      events.push({ type: 'ko', event: elim });
    }
  }

  // 12. Age 3D shockwaves
  for (let i = state.shockwaves.length - 1; i >= 0; i -= 1) {
    const sw = state.shockwaves[i]!;
    sw.age += dt;
    if (sw.age >= sw.duration) {
      state.shockwaves.splice(i, 1);
    }
  }

  // 13. Live score update (useful for HUD in KO Mania)
  for (const blob of state.blobs) {
    if (state.mode === 'ko-mania') {
      blob.score = Math.max(
        0,
        blob.knockouts * 250 + blob.superPushHits * 40 + blob.slamHits * 50 - blob.falls * 60,
      );
    } else {
      const survived = blob.alive ? state.elapsedSec : (blob.eliminatedAt ?? 0);
      blob.score = Math.round(survived * 10) + blob.knockouts * 180 + blob.slamHits * 35;
    }
  }

  return { eliminations, events };
}

function handleGroundSlamImpact(
  state: ArenaState,
  slammer: BlobBody,
  events: DorongSimEvent[],
): void {
  const cfg = state.config;
  const hitIds: string[] = [];

  state.seqCounter += 1;
  state.shockwaves.push({
    id: `sw_${state.seqCounter}`,
    kind: 'slam',
    x: slammer.x,
    y: 0.16,
    z: slammer.z,
    fx: 1,
    fz: 0,
    maxRadius: cfg.slamRadius,
    color: slammer.color,
    age: 0,
    duration: 0.38,
  });

  for (const target of state.blobs) {
    if (!target.alive || target.id === slammer.id || target.shieldTimer > 0) continue;
    if (target.y > 2.2) continue;

    const dx = target.x - slammer.x;
    const dz = target.z - slammer.z;
    const d = Math.hypot(dx, dz);
    if (d <= cfg.slamRadius + cfg.blobRadius) {
      const nx = d > 0.001 ? dx / d : 1;
      const nz = d > 0.001 ? dz / d : 0;
      const falloff = 1 - Math.min(0.55, d / (cfg.slamRadius + cfg.blobRadius));
      const kb = cfg.slamKnockback * (0.65 + falloff * 0.55);

      target.vx += nx * kb;
      target.vz += nz * kb;
      target.vy = Math.max(target.vy, 7.2);
      target.grounded = false;
      target.hitFlashTimer = 0.32;
      target.lastHitBy = slammer.id;
      target.lastHitAt = state.elapsedSec;
      target.isChargingPush = false;
      target.pushChargeSec = 0;

      setBlobMood(target, 'flying', 0.95);
      setBlobSpeech(target, 'GUNCANG!', 1.0);
      hitIds.push(target.id);
    }
  }

  slammer.slamHits += hitIds.length;
  if (hitIds.length > 0) {
    setBlobMood(slammer, 'grin', 0.9);
  }

  // Crack outer tile under slam if beyond minSafeRings
  const under = findTileUnderPoint(state, slammer.x, slammer.z);
  if (
    under &&
    under.state === 'solid' &&
    state.arena.collapseIntervalSec > 0 &&
    under.ring > Math.max(2, state.arena.minSafeRings)
  ) {
    under.state = 'warning';
    under.stateTimer = Math.min(1.4, cfg.tileWarningSec);
    events.push({ type: 'tile_warn', tileId: under.id, x: under.x, z: under.z });
  }

  events.push({
    type: 'slam_land',
    playerId: slammer.id,
    x: slammer.x,
    y: 0,
    z: slammer.z,
    hitIds,
  });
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
    if (state.mode === 'ko-mania') {
      if (b.knockouts !== a.knockouts) return b.knockouts - a.knockouts;
      if (b.score !== a.score) return b.score - a.score;
      if (a.falls !== b.falls) return a.falls - b.falls;
      return b.slamHits + b.superPushHits - (a.slamHits + a.superPushHits);
    }

    // Last standing ranking
    if (a.alive !== b.alive) return a.alive ? -1 : 1;
    if (!a.alive && !b.alive) {
      const diff = (b.eliminatedAt ?? 0) - (a.eliminatedAt ?? 0);
      if (Math.abs(diff) > 0.001) return diff;
    }
    if (b.knockouts !== a.knockouts) return b.knockouts - a.knockouts;
    return Math.hypot(a.x, a.z) - Math.hypot(b.x, b.z);
  });

  // Mark winner expression
  if (sorted[0]) {
    sorted[0].mood = 'winner';
    sorted[0].moodTimer = 5;
    sorted[0].speechText = 'JUARA!';
    sorted[0].speechTimer = 5;
  }

  return sorted.map((blob, idx) => {
    const rank = idx + 1;
    let score: number;
    if (state.mode === 'ko-mania') {
      const winBonus = rank === 1 ? 250 : 0;
      score =
        Math.max(
          0,
          blob.knockouts * 250 + blob.superPushHits * 40 + blob.slamHits * 50 - blob.falls * 60,
        ) + winBonus;
    } else {
      const survivedSec = blob.alive ? state.elapsedSec : (blob.eliminatedAt ?? 0);
      const winBonus = rank === 1 && blob.alive ? 300 : 0;
      score =
        Math.round(survivedSec * 10) +
        blob.knockouts * 180 +
        blob.superPushHits * 35 +
        blob.slamHits * 40 +
        winBonus;
    }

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

export function buildDorongSummary(state: ArenaState, results: GameResult[]): DorongMatchSummary {
  const rankMap = new Map(results.map((r) => [r.playerId, r]));
  const totalKOs = state.blobs.reduce((acc, b) => acc + b.knockouts, 0);
  const totalSlams = state.blobs.reduce((acc, b) => acc + b.slams, 0);
  const totalSuperPushes = state.blobs.reduce((acc, b) => acc + b.superPushes, 0);

  const winner = results[0] ?? null;
  const rajaPanggung: DorongAwardEntry | null = winner
    ? {
        playerId: winner.playerId,
        name: winner.name,
        statLabel: `${winner.score.toLocaleString('id-ID')} poin`,
      }
    : null;

  const byKo = [...state.blobs].sort((a, b) => b.knockouts - a.knockouts || b.superPushHits - a.superPushHits);
  const topBanting = byKo[0] && byKo[0].knockouts > 0 ? byKo[0] : null;
  const tukangBanting: DorongAwardEntry | null = topBanting
    ? {
        playerId: topBanting.id,
        name: topBanting.name,
        statLabel: `${topBanting.knockouts} KO · ${topBanting.superPushes} Super`,
      }
    : null;

  const byAcrobat = [...state.blobs].sort(
    (a, b) => b.jumps + b.slams * 2 - (a.jumps + a.slams * 2),
  );
  const topAcrobat =
    byAcrobat[0] && byAcrobat[0].jumps + byAcrobat[0].slams > 0 ? byAcrobat[0] : null;
  const akrobatLompat: DorongAwardEntry | null = topAcrobat
    ? {
        playerId: topAcrobat.id,
        name: topAcrobat.name,
        statLabel: `${topAcrobat.jumps} lompat · ${topAcrobat.slams} slam`,
      }
    : null;

  const korbanPertama: DorongAwardEntry | null =
    state.firstEliminatedId && state.firstEliminatedName
      ? {
          playerId: state.firstEliminatedId,
          name: state.firstEliminatedName,
          statLabel: 'Terbang duluan!',
        }
      : null;

  const playerStats: Record<string, DorongPlayerStatSummary> = {};
  for (const blob of state.blobs) {
    const res = rankMap.get(blob.id);
    const survivedSec = blob.alive ? state.elapsedSec : (blob.eliminatedAt ?? 0);
    let title = '⚔️ Petarung Panggung';
    if (rajaPanggung?.playerId === blob.id) title = '👑 Raja Panggung';
    else if (tukangBanting?.playerId === blob.id) title = '💥 Tukang Banting';
    else if (akrobatLompat?.playerId === blob.id) title = '🦘 Akrobat Lompat';
    else if (korbanPertama?.playerId === blob.id) title = '💨 Korban Pertama';

    playerStats[blob.id] = {
      playerId: blob.id,
      name: blob.name,
      knockouts: blob.knockouts,
      falls: blob.falls,
      jumps: blob.jumps,
      slams: blob.slams,
      superPushes: blob.superPushes,
      survivedSec: Number(survivedSec.toFixed(1)),
      score: res?.score ?? blob.score,
      title,
    };
  }

  return {
    arenaId: state.arena.id,
    arenaName: state.arena.name,
    arenaEmoji: state.arena.emoji,
    mode: state.mode,
    modeLabel: DORONG_MODES[state.mode].name,
    totalKOs,
    totalSlams,
    totalSuperPushes,
    winnerName: winner?.name ?? null,
    rajaPanggung,
    tukangBanting,
    akrobatLompat,
    korbanPertama,
    playerStats,
  };
}
