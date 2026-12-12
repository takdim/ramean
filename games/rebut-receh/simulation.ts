import type { AvatarId, GameResult, PlayerPublic } from '@ramean/shared';
import { normalizeStickInput } from '../_shared/input';
import { createSeededRng, generateMatchSeed, type SeededRng } from '../_shared/prng';
import {
  REBUT_RECEH_CONFIG,
  RECEH_MODES,
  type RebutRecehConfig,
  type RecehMapId,
  type RecehModeId,
} from './config';
import { getRecehMap, sampleTerrainHeight, type RecehMapDef } from './levels';

export type RecehPhase = 'countdown' | 'playing' | 'finished';

export type RecehTeam = 'gold' | 'ruby';

export type RecehMood = 'cheerful' | 'greedy' | 'panic' | 'dizzy' | 'smirk' | 'hyped';

export type CoinKind = 'silver' | 'gold' | 'diamond' | 'crown';

export type PowerupKind = 'magnet' | 'shield';

export interface RecehPlayer {
  id: string;
  name: string;
  avatar: AvatarId;
  color: string;
  team: RecehTeam | null;

  // 3D physics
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
  jumpBufferTimer: number;
  inPuddle: boolean;
  onBooster: boolean;

  // Active abilities
  dashTimer: number;
  dashCooldown: number;
  dashDirX: number;
  dashDirZ: number;
  dashHitIds: string[];

  // Status & power-ups
  stunTimer: number;
  invulnTimer: number;
  hitFlashTimer: number;
  magnetTimer: number;
  shieldTimer: number;
  speedBoostTimer: number;
  smirkTimer: number;
  greedyTimer: number;
  crateBumpCooldown: number;

  // Score & stats
  coins: number;
  bankedCoins: number;
  totalCollected: number;
  stealsCount: number;
  coinsStolen: number;
  cratesSmashed: number;
  bombHits: number;
  magnetCollected: number;
  jumpsCount: number;
  comboCount: number;
  comboTimer: number;

  // Visual expression & speech bubble
  mood: RecehMood;
  speechText: string | null;
  speechTimer: number;
}

export interface CoinEntity {
  id: number;
  kind: CoinKind;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  radius: number;
  baseValue: number;
  dropped: boolean;
  lockedForPlayerId: string | null;
  lockTimer: number;
  magnetizedById: string | null;
  age: number;
  lifetime: number;
}

export interface CrateEntity {
  id: number;
  x: number;
  y: number;
  z: number;
  vy: number;
  targetY: number;
  radius: number;
  hp: number;
  maxHp: number;
  falling: boolean;
  giant: boolean;
  hitFlashTimer: number;
  age: number;
}

export interface BombEntity {
  id: number;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  radius: number;
  age: number;
  lifetime: number;
  rolling: boolean;
  source: 'spawn' | 'cannon';
}

export interface PowerupEntity {
  id: number;
  kind: PowerupKind;
  x: number;
  y: number;
  z: number;
  radius: number;
  age: number;
  lifetime: number;
}

export interface ShockwaveVisual {
  id: number;
  x: number;
  y: number;
  z: number;
  radius: number;
  maxRadius: number;
  age: number;
  maxAge: number;
  color: number;
}

export type RecehSimEvent =
  | { type: 'countdown_tick'; secondsLeft: number }
  | { type: 'match_start' }
  | {
      type: 'coin_pickup';
      playerId: string;
      kind: CoinKind;
      value: number;
      combo: number;
      isFever: boolean;
      x: number;
      y: number;
      z: number;
    }
  | { type: 'dash'; playerId: string; x: number; y: number; z: number }
  | {
      type: 'dash_steal';
      attackerId: string;
      victimId: string;
      stolenCount: number;
      scatteredCount: number;
      x: number;
      y: number;
      z: number;
    }
  | { type: 'dash_blocked'; attackerId: string; victimId: string; x: number; y: number; z: number }
  | { type: 'jump'; playerId: string; x: number; y: number; z: number }
  | { type: 'trampoline'; playerId: string; trampolineId: string; x: number; y: number; z: number }
  | { type: 'crate_drop'; crateId: number; giant: boolean; x: number; y: number; z: number }
  | { type: 'crate_land'; crateId: number; x: number; y: number; z: number }
  | { type: 'crate_hit'; crateId: number; playerId: string; x: number; y: number; z: number }
  | {
      type: 'crate_smash';
      crateId: number;
      playerId: string;
      giant: boolean;
      coinsSpawned: number;
      x: number;
      y: number;
      z: number;
    }
  | { type: 'cannon_fire'; cannonId: string; x: number; y: number; z: number }
  | { type: 'bomb_explode'; bombId: number; x: number; y: number; z: number }
  | { type: 'bomb_hit'; playerId: string; droppedCount: number; x: number; y: number; z: number }
  | { type: 'bomb_blocked'; playerId: string; x: number; y: number; z: number }
  | { type: 'powerup_pickup'; playerId: string; kind: PowerupKind; x: number; y: number; z: number }
  | { type: 'totem_bonk'; playerId: string; totemId: string; x: number; y: number; z: number }
  | { type: 'fountain_burst'; fountainId: string; x: number; y: number; z: number }
  | {
      type: 'vault_deposit';
      playerId: string;
      team: RecehTeam;
      deposited: number;
      bonus: number;
      x: number;
      y: number;
      z: number;
    }
  | { type: 'fever_start' }
  | { type: 'match_end' };

export interface RecehState {
  seed: number;
  rng: SeededRng;
  config: RebutRecehConfig;
  map: RecehMapDef;
  mode: RecehModeId;
  phase: RecehPhase;
  countdownTimer: number;
  lastCountdownWhole: number;
  elapsedSec: number;
  timeLeftSec: number;
  isFever: boolean;
  feverTriggered: boolean;
  nextEntityId: number;

  coinSpawnTimer: number;
  crateSpawnTimer: number;
  bombSpawnTimer: number;
  powerupSpawnTimer: number;

  players: RecehPlayer[];
  coins: CoinEntity[];
  crates: CrateEntity[];
  bombs: BombEntity[];
  powerups: PowerupEntity[];
  shockwaves: ShockwaveVisual[];

  totemAngles: number[];
  cannonTimers: number[];
  cannonRecoilTimers: number[];
  fountainTimers: number[];
  trampolineBounceTimers: Record<string, number>;

  teamScores: { gold: number; ruby: number };
  bannerText: string;
  bannerTone: 'gold' | 'coral' | 'cyan' | 'purple';
  bannerTimer: number;
  shakeIntensity: number;
}

export interface RecehAwardItem {
  id: 'sultan' | 'tukang-senggol' | 'langganan-bom' | 'magnet-harta';
  emoji: string;
  title: string;
  playerName: string;
  detail: string;
}

export interface RecehMatchSummary {
  mapId: RecehMapId;
  mapName: string;
  mode: RecehModeId;
  modeLabel: string;
  totalCoinsCollected: number;
  totalSteals: number;
  totalCratesSmashed: number;
  totalBombHits: number;
  feverTriggered: boolean;
  teamScores: { gold: number; ruby: number } | null;
  winningTeam: RecehTeam | 'tie' | null;
  sultanName: string | null;
  tukangSenggolName: string | null;
  langgananBomName: string | null;
  magnetHartaName: string | null;
  awards: RecehAwardItem[];
}

export interface RecehContextActions {
  primary: 'steal' | 'smash' | 'dash' | 'cooldown';
  secondary: 'jump' | 'air';
  statusBadge: string;
}

function setSpeech(player: RecehPlayer, text: string, duration = 1.4): void {
  player.speechText = text;
  player.speechTimer = duration;
}

function setBanner(
  state: RecehState,
  text: string,
  tone: RecehState['bannerTone'],
  duration = 2.2,
): void {
  state.bannerText = text;
  state.bannerTone = tone;
  state.bannerTimer = duration;
}

export function getPlayerTotalScore(p: RecehPlayer): number {
  return p.coins + p.bankedCoins;
}

export function recomputeTeamScores(state: RecehState): void {
  let gold = 0;
  let ruby = 0;
  for (const p of state.players) {
    if (p.team === 'gold') gold += getPlayerTotalScore(p);
    else if (p.team === 'ruby') ruby += getPlayerTotalScore(p);
  }
  state.teamScores.gold = gold;
  state.teamScores.ruby = ruby;
}

export function createRecehState(
  players: PlayerPublic[],
  seed: number = generateMatchSeed(),
  config: RebutRecehConfig = REBUT_RECEH_CONFIG,
  mapOrId: RecehMapDef | RecehMapId = 'pasar_koin',
  mode: RecehModeId = 'rebutan',
): RecehState {
  const rng = createSeededRng(seed);
  const map = typeof mapOrId === 'string' ? getRecehMap(mapOrId) : mapOrId;
  const count = Math.max(1, players.length);
  const rx = map.width * 0.34;
  const rz = map.depth * 0.32;

  const bodies: RecehPlayer[] = players.map((player, index) => {
    const team: RecehTeam | null = mode === 'tim-emas' ? (index % 2 === 0 ? 'gold' : 'ruby') : null;
    let x: number;
    let z: number;
    if (mode === 'tim-emas') {
      const side = team === 'gold' ? -1 : 1;
      const teamIdx = Math.floor(index / 2);
      const offsetZ = ((teamIdx % 4) - 1.5) * 2.1;
      x = side * (map.width * 0.35);
      z = Math.max(-map.depth * 0.38, Math.min(map.depth * 0.38, offsetZ));
    } else {
      const angle = (index / count) * Math.PI * 2 - Math.PI / 2;
      x = Math.cos(angle) * rx;
      z = Math.sin(angle) * rz;
    }

    const groundY = sampleTerrainHeight(map, x, z, 10);
    const len = Math.hypot(x, z) || 1;

    return {
      id: player.id,
      name: player.name,
      avatar: player.avatar,
      color: player.color,
      team,
      x,
      y: groundY,
      z,
      vx: 0,
      vy: 0,
      vz: 0,
      fx: -x / len,
      fz: -z / len,
      inputX: 0,
      inputZ: 0,
      grounded: true,
      coyoteTimer: 0,
      jumpBufferTimer: 0,
      inPuddle: false,
      onBooster: false,
      dashTimer: 0,
      dashCooldown: 0,
      dashDirX: -x / len,
      dashDirZ: -z / len,
      dashHitIds: [],
      stunTimer: 0,
      invulnTimer: 0,
      hitFlashTimer: 0,
      magnetTimer: 0,
      shieldTimer: 0,
      speedBoostTimer: 0,
      smirkTimer: 0,
      greedyTimer: 0,
      crateBumpCooldown: 0,
      coins: 0,
      bankedCoins: 0,
      totalCollected: 0,
      stealsCount: 0,
      coinsStolen: 0,
      cratesSmashed: 0,
      bombHits: 0,
      magnetCollected: 0,
      jumpsCount: 0,
      comboCount: 0,
      comboTimer: 0,
      mood: 'cheerful',
      speechText: null,
      speechTimer: 0,
    };
  });

  const trampolineBounceTimers: Record<string, number> = {};
  for (const t of map.trampolines) {
    trampolineBounceTimers[t.id] = 0;
  }

  const state: RecehState = {
    seed: rng.seed,
    rng,
    config,
    map,
    mode,
    phase: 'countdown',
    countdownTimer: config.countdownSec,
    lastCountdownWhole: Math.ceil(config.countdownSec),
    elapsedSec: 0,
    timeLeftSec: config.matchDurationSec,
    isFever: false,
    feverTriggered: false,
    nextEntityId: 1,

    coinSpawnTimer: 0,
    crateSpawnTimer: 2.2,
    bombSpawnTimer: 0,
    powerupSpawnTimer: 3.5,

    players: bodies,
    coins: [],
    crates: [],
    bombs: [],
    powerups: [],
    shockwaves: [],

    totemAngles: map.totems.map((t) => t.initialAngle),
    cannonTimers: map.cannons.map((c) => c.phaseOffsetSec),
    cannonRecoilTimers: map.cannons.map(() => 0),
    fountainTimers: map.fountains.map((f) => f.intervalSec * 0.55),
    trampolineBounceTimers,

    teamScores: { gold: 0, ruby: 0 },
    bannerText: `${map.name} · Siap Rebutan Harta 3D!`,
    bannerTone: 'gold',
    bannerTimer: 0,
    shakeIntensity: 0,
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
  player.inputZ = stick.inputY;
  if (stick.active) {
    player.fx = stick.facingX;
    player.fz = stick.facingY;
  }
}

export function triggerRecehDash(state: RecehState, playerId: string): RecehSimEvent[] {
  if (state.phase !== 'playing') return [];
  const player = state.players.find((p) => p.id === playerId);
  if (!player) return [];
  if (player.stunTimer > 0 || player.dashCooldown > 0 || player.dashTimer > 0) return [];

  const cfg = state.config;
  const dirLen = Math.hypot(player.inputX, player.inputZ);
  let dx = dirLen > 0.15 ? player.inputX / dirLen : player.fx;
  let dz = dirLen > 0.15 ? player.inputZ / dirLen : player.fz;
  const norm = Math.hypot(dx, dz) || 1;
  dx /= norm;
  dz /= norm;

  player.fx = dx;
  player.fz = dz;
  player.dashDirX = dx;
  player.dashDirZ = dz;
  player.dashTimer = cfg.dashDurationSec;
  player.dashCooldown = cfg.dashCooldownSec;
  player.dashHitIds = [];
  player.vx = dx * cfg.dashSpeed;
  player.vz = dz * cfg.dashSpeed;
  player.smirkTimer = Math.max(player.smirkTimer, 0.45);

  return [{ type: 'dash', playerId: player.id, x: player.x, y: player.y, z: player.z }];
}

export function triggerRecehJump(state: RecehState, playerId: string): RecehSimEvent[] {
  if (state.phase !== 'playing') return [];
  const player = state.players.find((p) => p.id === playerId);
  if (!player) return [];
  if (player.stunTimer > 0) return [];

  const cfg = state.config;
  if (player.grounded || player.coyoteTimer > 0) {
    player.vy = cfg.jumpVelocity;
    player.grounded = false;
    player.coyoteTimer = 0;
    player.jumpBufferTimer = 0;
    player.jumpsCount += 1;
    return [{ type: 'jump', playerId: player.id, x: player.x, y: player.y, z: player.z }];
  }

  player.jumpBufferTimer = cfg.jumpBufferSec;
  return [];
}

function getCoinSpec(
  kind: CoinKind,
  cfg: RebutRecehConfig,
): { radius: number; baseValue: number } {
  switch (kind) {
    case 'crown':
      return { radius: 0.56, baseValue: cfg.crownValue };
    case 'diamond':
      return { radius: 0.48, baseValue: cfg.diamondValue };
    case 'gold':
      return { radius: 0.44, baseValue: cfg.goldValue };
    default:
      return { radius: 0.36, baseValue: cfg.silverValue };
  }
}

function pickCoinKind(state: RecehState): CoinKind {
  const w = state.map.coinWeights;
  const r = state.rng.next();
  if (state.isFever && state.map.id === 'kota_neon' && r < 0.48) {
    return 'diamond';
  }
  if (r < w.crown) return 'crown';
  if (r < w.crown + w.diamond) return 'diamond';
  if (r < w.crown + w.diamond + w.gold) return 'gold';
  return 'silver';
}

function findSpawnXZ(state: RecehState, margin = 1.6): { x: number; z: number } {
  const halfW = state.map.width * 0.5 - margin;
  const halfD = state.map.depth * 0.5 - margin;

  let bestX = state.rng.range(-halfW, halfW);
  let bestZ = state.rng.range(-halfD, halfD);
  let bestScore = -1;

  for (let attempt = 0; attempt < 10; attempt += 1) {
    const x = attempt === 0 ? bestX : state.rng.range(-halfW, halfW);
    const z = attempt === 0 ? bestZ : state.rng.range(-halfD, halfD);

    let minDist = Infinity;
    for (const p of state.players) {
      const d = Math.hypot(x - p.x, z - p.z);
      if (d < minDist) minDist = d;
    }
    for (const c of state.coins) {
      const d = Math.hypot(x - c.x, z - c.z);
      if (d < minDist) minDist = d;
    }
    for (const b of state.bombs) {
      const d = Math.hypot(x - b.x, z - b.z);
      if (d < minDist) minDist = d;
    }
    if (minDist >= 2.2) return { x, z };
    if (minDist > bestScore) {
      bestScore = minDist;
      bestX = x;
      bestZ = z;
    }
  }
  return { x: bestX, z: bestZ };
}

export function spawnDeterministicCoin(
  state: RecehState,
  override?: Partial<CoinEntity>,
): CoinEntity | null {
  const cfg = state.config;
  if (!override && state.coins.length >= cfg.maxActiveCoins) return null;

  const kind = override?.kind ?? pickCoinKind(state);
  const spec = getCoinSpec(kind, cfg);
  const pos =
    override?.x !== undefined && override?.z !== undefined
      ? { x: override.x, z: override.z }
      : findSpawnXZ(state, 1.4);

  const floorY = sampleTerrainHeight(state.map, pos.x, pos.z, 10);
  // Crowns and some diamonds float slightly higher to reward 3D jumping & trampolines!
  const hoverOffset = kind === 'crown' ? 1.85 : kind === 'diamond' && state.rng.next() < 0.35 ? 1.35 : 0.48;

  const coin: CoinEntity = {
    id: state.nextEntityId++,
    kind,
    x: pos.x,
    y: override?.y ?? floorY + hoverOffset,
    z: pos.z,
    vx: override?.vx ?? 0,
    vy: override?.vy ?? 0,
    vz: override?.vz ?? 0,
    radius: override?.radius ?? spec.radius,
    baseValue: override?.baseValue ?? spec.baseValue,
    dropped: override?.dropped ?? false,
    lockedForPlayerId: override?.lockedForPlayerId ?? null,
    lockTimer: override?.lockTimer ?? 0,
    magnetizedById: null,
    age: 0,
    lifetime: override?.lifetime ?? cfg.coinLifetimeSec,
  };

  state.coins.push(coin);
  return coin;
}

export function spawnDeterministicCrate(
  state: RecehState,
  events?: RecehSimEvent[],
): CrateEntity | null {
  const cfg = state.config;
  if (state.crates.length >= cfg.maxActiveCrates) return null;

  const pos = findSpawnXZ(state, 2.2);
  const targetY = sampleTerrainHeight(state.map, pos.x, pos.z, 10);
  const giant = state.rng.next() < state.map.giantCrateChance;

  const crate: CrateEntity = {
    id: state.nextEntityId++,
    x: pos.x,
    y: targetY + cfg.crateFallHeight,
    z: pos.z,
    vy: -cfg.crateFallSpeed,
    targetY,
    radius: giant ? cfg.crateRadius * 1.22 : cfg.crateRadius,
    hp: cfg.crateMaxHp,
    maxHp: cfg.crateMaxHp,
    falling: true,
    giant,
    hitFlashTimer: 0,
    age: 0,
  };

  state.crates.push(crate);
  events?.push({
    type: 'crate_drop',
    crateId: crate.id,
    giant,
    x: crate.x,
    y: crate.targetY,
    z: crate.z,
  });
  return crate;
}

export function spawnDeterministicBomb(
  state: RecehState,
  custom?: {
    x: number;
    y: number;
    z: number;
    vx: number;
    vy: number;
    vz: number;
    source?: 'spawn' | 'cannon';
  },
): BombEntity | null {
  const cfg = state.config;
  if (!custom && state.bombs.length >= cfg.maxActiveBombs) return null;

  let x: number;
  let y: number;
  let z: number;
  let vx: number;
  let vy: number;
  let vz: number;
  let source: 'spawn' | 'cannon' = 'spawn';

  if (custom) {
    x = custom.x;
    y = custom.y;
    z = custom.z;
    vx = custom.vx;
    vy = custom.vy;
    vz = custom.vz;
    source = custom.source ?? 'cannon';
  } else {
    const pos = findSpawnXZ(state, 2.0);
    x = pos.x;
    z = pos.z;
    y = sampleTerrainHeight(state.map, x, z, 10) + 2.8;
    const angle = state.rng.range(0, Math.PI * 2);
    const speed = state.map.bombRollSpeed * state.rng.range(0.75, 1.15);
    vx = Math.cos(angle) * speed;
    vy = 1.2;
    vz = Math.sin(angle) * speed;
  }

  const bomb: BombEntity = {
    id: state.nextEntityId++,
    x,
    y,
    z,
    vx,
    vy,
    vz,
    radius: cfg.bombRadius,
    age: 0,
    lifetime: cfg.bombLifetimeSec,
    rolling: true,
    source,
  };

  state.bombs.push(bomb);
  return bomb;
}

export function spawnDeterministicPowerup(state: RecehState): PowerupEntity | null {
  const cfg = state.config;
  if (state.powerups.length >= cfg.maxActivePowerups) return null;

  const pos = findSpawnXZ(state, 2.0);
  const floorY = sampleTerrainHeight(state.map, pos.x, pos.z, 10);
  const kind: PowerupKind = state.rng.next() < state.map.magnetBias ? 'magnet' : 'shield';

  const powerup: PowerupEntity = {
    id: state.nextEntityId++,
    kind,
    x: pos.x,
    y: floorY + 0.85,
    z: pos.z,
    radius: 0.62,
    age: 0,
    lifetime: 14,
  };

  state.powerups.push(powerup);
  return powerup;
}

function clampArenaBounds(
  entity: { x: number; z: number; vx: number; vz: number },
  radius: number,
  map: RecehMapDef,
  restitution: number,
): void {
  const halfW = map.width * 0.5 - radius - 0.35;
  const halfD = map.depth * 0.5 - radius - 0.35;

  if (entity.x < -halfW) {
    entity.x = -halfW;
    if (entity.vx < 0) entity.vx = -entity.vx * restitution;
  } else if (entity.x > halfW) {
    entity.x = halfW;
    if (entity.vx > 0) entity.vx = -entity.vx * restitution;
  }

  if (entity.z < -halfD) {
    entity.z = -halfD;
    if (entity.vz < 0) entity.vz = -entity.vz * restitution;
  } else if (entity.z > halfD) {
    entity.z = halfD;
    if (entity.vz > 0) entity.vz = -entity.vz * restitution;
  }
}

function pushOutOfTerraceSides(
  entity: { x: number; y: number; z: number; vx: number; vz: number },
  radius: number,
  map: RecehMapDef,
): void {
  for (const t of map.terraces) {
    // Only block horizontally when entity is clearly below terrace top surface
    if (entity.y >= t.h - 0.38) continue;

    // Allow entering smoothly from south ramp zone
    if (t.hasRamp === 'south') {
      const rampHalfW = Math.min(2.8, t.w * 0.48) * 0.5;
      if (
        Math.abs(entity.x - t.x) <= rampHalfW &&
        entity.z >= t.z + t.d * 0.5 - 0.3
      ) {
        continue;
      }
    }

    const halfW = t.w * 0.5;
    const halfD = t.d * 0.5;
    const clampedX = Math.max(t.x - halfW, Math.min(t.x + halfW, entity.x));
    const clampedZ = Math.max(t.z - halfD, Math.min(t.z + halfD, entity.z));
    const dx = entity.x - clampedX;
    const dz = entity.z - clampedZ;
    const dist = Math.hypot(dx, dz);

    if (dist < radius) {
      if (dist > 0.0001) {
        const nx = dx / dist;
        const nz = dz / dist;
        entity.x = clampedX + nx * radius;
        entity.z = clampedZ + nz * radius;
        const vn = entity.vx * nx + entity.vz * nz;
        if (vn < 0) {
          entity.vx -= vn * nx;
          entity.vz -= vn * nz;
        }
      } else {
        // Inside rect: push out along nearest edge
        const penLeft = Math.abs(entity.x - (t.x - halfW));
        const penRight = Math.abs(t.x + halfW - entity.x);
        const penNorth = Math.abs(entity.z - (t.z - halfD));
        const penSouth = Math.abs(t.z + halfD - entity.z);
        const minPen = Math.min(penLeft, penRight, penNorth, penSouth);
        if (minPen === penLeft) entity.x = t.x - halfW - radius;
        else if (minPen === penRight) entity.x = t.x + halfW + radius;
        else if (minPen === penNorth) entity.z = t.z - halfD - radius;
        else entity.z = t.z + halfD + radius;
      }
    }
  }
}

function scatterCoins3D(
  state: RecehState,
  originX: number,
  originY: number,
  originZ: number,
  count: number,
  lockedForPlayerId: string | null,
  allowSpecial = false,
): number {
  const cfg = state.config;
  if (count <= 0) return 0;

  const baseAngle = state.rng.range(0, Math.PI * 2);
  let spawned = 0;

  for (let k = 0; k < count; k += 1) {
    const angle = baseAngle + (k / count) * Math.PI * 2 + state.rng.range(-0.22, 0.22);
    const speed = cfg.droppedCoinScatterSpeed * state.rng.range(0.75, 1.25);
    const vy = cfg.droppedCoinScatterVy * state.rng.range(0.85, 1.22);

    let kind: CoinKind = 'silver';
    if (allowSpecial) {
      const r = state.rng.next();
      if (r < 0.14) kind = 'diamond';
      else if (r < 0.55) kind = 'gold';
    }

    const spec = getCoinSpec(kind, cfg);
    const coin: CoinEntity = {
      id: state.nextEntityId++,
      kind,
      x: originX + Math.cos(angle) * 0.65,
      y: originY + 0.95,
      z: originZ + Math.sin(angle) * 0.65,
      vx: Math.cos(angle) * speed,
      vy,
      vz: Math.sin(angle) * speed,
      radius: spec.radius,
      baseValue: spec.baseValue,
      dropped: true,
      lockedForPlayerId,
      lockTimer: lockedForPlayerId ? cfg.droppedCoinVictimLockSec : 0,
      magnetizedById: null,
      age: 0,
      lifetime: 16,
    };
    clampArenaBounds(coin, coin.radius, state.map, 0.5);
    state.coins.push(coin);
    spawned += 1;
  }

  return spawned;
}

function addShockwave(
  state: RecehState,
  x: number,
  y: number,
  z: number,
  maxRadius: number,
  color: number,
  maxAge = 0.42,
): void {
  state.shockwaves.push({
    id: state.nextEntityId++,
    x,
    y,
    z,
    radius: 0.35,
    maxRadius,
    age: 0,
    maxAge,
    color,
  });
}

function smashCrate(
  state: RecehState,
  crateIndex: number,
  player: RecehPlayer,
  events: RecehSimEvent[],
): void {
  const crate = state.crates[crateIndex];
  if (!crate) return;
  state.crates.splice(crateIndex, 1);

  player.cratesSmashed += 1;
  player.smirkTimer = Math.max(player.smirkTimer, 0.8);
  setSpeech(player, crate.giant ? '💎 PETI RAKSASA!!' : '💥 JACKPOT!', 1.5);
  state.shakeIntensity = Math.max(state.shakeIntensity, crate.giant ? 0.45 : 0.28);

  const count = crate.giant ? state.rng.int(8, 10) : state.rng.int(5, 7);
  const spawned = scatterCoins3D(state, crate.x, crate.y, crate.z, count, null, true);

  // Bonus powerup drop chance from crate
  if (state.powerups.length < state.config.maxActivePowerups && state.rng.next() < (crate.giant ? 0.65 : 0.35)) {
    const kind: PowerupKind = state.rng.next() < state.map.magnetBias ? 'magnet' : 'shield';
    state.powerups.push({
      id: state.nextEntityId++,
      kind,
      x: crate.x,
      y: crate.y + 0.9,
      z: crate.z,
      radius: 0.62,
      age: 0,
      lifetime: 14,
    });
  }

  addShockwave(state, crate.x, crate.y + 0.3, crate.z, crate.giant ? 3.2 : 2.3, 0xffd23f, 0.36);

  events.push({
    type: 'crate_smash',
    crateId: crate.id,
    playerId: player.id,
    giant: crate.giant,
    coinsSpawned: spawned,
    x: crate.x,
    y: crate.y,
    z: crate.z,
  });
}

function detonateBomb(
  state: RecehState,
  bomb: BombEntity,
  events: RecehSimEvent[],
): void {
  const cfg = state.config;
  state.shakeIntensity = Math.max(state.shakeIntensity, 0.55);
  addShockwave(state, bomb.x, bomb.y + 0.25, bomb.z, cfg.bombExplosionRadius, 0xff595e, 0.48);

  events.push({
    type: 'bomb_explode',
    bombId: bomb.id,
    x: bomb.x,
    y: bomb.y,
    z: bomb.z,
  });

  for (const player of state.players) {
    if (player.invulnTimer > 0) continue;

    const dx = player.x - bomb.x;
    const dz = player.z - bomb.z;
    const horizDist = Math.hypot(dx, dz);
    if (horizDist > cfg.bombExplosionRadius + cfg.playerRadius * 0.5) continue;

    // 3D jump evasion: players high enough above the bomb safely clear the blast!
    if (player.y > bomb.y + cfg.bombJumpClearHeight + 0.35) continue;

    if (player.shieldTimer > 0) {
      player.shieldTimer = 0;
      player.invulnTimer = 0.7;
      setSpeech(player, '🛡️ PERISAI AMAN!', 1.4);
      events.push({
        type: 'bomb_blocked',
        playerId: player.id,
        x: player.x,
        y: player.y,
        z: player.z,
      });
      continue;
    }

    const nx = horizDist > 0.001 ? dx / horizDist : 1;
    const nz = horizDist > 0.001 ? dz / horizDist : 0;

    player.vx = nx * cfg.bombKnockback;
    player.vz = nz * cfg.bombKnockback;
    player.vy = cfg.bombKnockbackVy;
    player.grounded = false;
    player.dashTimer = 0;
    player.stunTimer = cfg.bombStunSec;
    player.invulnTimer = cfg.bombInvulnSec;
    player.hitFlashTimer = 0.32;
    player.bombHits += 1;
    player.comboCount = 0;
    player.comboTimer = 0;
    setSpeech(player, '😵 ADUH BOM!!', 1.5);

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
      scatterCoins3D(state, player.x, player.y, player.z, droppedCount, player.id, false);
    }

    setBanner(
      state,
      droppedCount > 0
        ? `💣 ${player.name} kena bom! ${droppedCount} koin terpental!`
        : `💣 ${player.name} terpental ledakan bom!`,
      'coral',
      2.0,
    );

    events.push({
      type: 'bomb_hit',
      playerId: player.id,
      droppedCount,
      x: bomb.x,
      y: bomb.y,
      z: bomb.z,
    });
  }
}

function pointToSegmentDist2D(
  px: number,
  pz: number,
  ax: number,
  az: number,
  bx: number,
  bz: number,
): { dist: number; nx: number; nz: number } {
  const abx = bx - ax;
  const abz = bz - az;
  const abLenSq = abx * abx + abz * abz;
  const t = abLenSq > 0.0001 ? Math.max(0, Math.min(1, ((px - ax) * abx + (pz - az) * abz) / abLenSq)) : 0;
  const cx = ax + abx * t;
  const cz = az + abz * t;
  const dx = px - cx;
  const dz = pz - cz;
  const dist = Math.hypot(dx, dz);
  return {
    dist,
    nx: dist > 0.001 ? dx / dist : 1,
    nz: dist > 0.001 ? dz / dist : 0,
  };
}

function updatePlayerMood(state: RecehState, player: RecehPlayer): void {
  if (player.stunTimer > 0) {
    player.mood = 'dizzy';
    return;
  }

  // Panic if near an active bomb
  let nearBomb = false;
  for (const b of state.bombs) {
    const d = Math.hypot(player.x - b.x, player.z - b.z);
    if (d < 4.0 && player.y <= b.y + 1.5) {
      nearBomb = true;
      break;
    }
  }
  if (nearBomb) {
    player.mood = 'panic';
    if (!player.speechText && state.rng.next() < 0.025) {
      setSpeech(player, '😱 AWAS BOM!', 1.1);
    }
    return;
  }

  if (player.dashTimer > 0 || player.smirkTimer > 0) {
    player.mood = 'smirk';
    return;
  }

  if (!player.grounded || player.speedBoostTimer > 0) {
    player.mood = 'hyped';
    return;
  }

  if (player.magnetTimer > 0 || player.greedyTimer > 0 || getPlayerTotalScore(player) >= 14) {
    player.mood = 'greedy';
    return;
  }

  player.mood = 'cheerful';
}

export function stepRecehSimulation(state: RecehState, dt: number): RecehSimEvent[] {
  const events: RecehSimEvent[] = [];
  const cfg = state.config;

  if (state.phase === 'finished') return events;

  if (state.shakeIntensity > 0) {
    state.shakeIntensity = Math.max(0, state.shakeIntensity - dt * 1.9);
  }
  if (state.bannerTimer > 0) {
    state.bannerTimer = Math.max(0, state.bannerTimer - dt);
    if (state.bannerTimer === 0 && state.phase === 'playing') {
      state.bannerText = state.isFever
        ? '🔥 FEVER 2× KOIN + HUJAN PETI HARTA!!'
        : state.mode === 'tim-emas'
          ? '⚔️ Rebut koin & setor ke Brankas Tim (+20% bonus)!'
          : '💥 A = Senggol Rampok Koin · 🦘 B = Lompat 3D!';
      state.bannerTone = state.isFever ? 'coral' : 'gold';
    }
  }

  // Countdown phase
  if (state.phase === 'countdown') {
    state.countdownTimer = Math.max(0, state.countdownTimer - dt);
    const whole = Math.ceil(state.countdownTimer);
    if (whole > 0 && whole < state.lastCountdownWhole) {
      state.lastCountdownWhole = whole;
      events.push({ type: 'countdown_tick', secondsLeft: whole });
    }
    if (state.countdownTimer <= 0) {
      state.phase = 'playing';
      setBanner(state, '🪙 REBUT RECEH! SERBU KOIN & PETI HARTA!', 'gold', 2.2);
      events.push({ type: 'match_start' });
    }
    return events;
  }

  // Match timer & Fever 2x check
  state.elapsedSec += dt;
  state.timeLeftSec = Math.max(0, cfg.matchDurationSec - state.elapsedSec);

  const wasFever = state.isFever;
  state.isFever = state.timeLeftSec <= cfg.feverLastSec;
  if (!wasFever && state.isFever) {
    state.feverTriggered = true;
    state.shakeIntensity = Math.max(state.shakeIntensity, 0.4);
    setBanner(state, '🔥 FEVER 2× KOIN! HUJAN PETI HARTA DIMULAI!', 'coral', 3.4);
    for (const p of state.players) {
      setSpeech(p, '🔥 FEVER 2×!', 1.8);
    }
    // Immediate fever crate shower
    spawnDeterministicCrate(state, events);
    events.push({ type: 'fever_start' });
  }

  // Decay trampoline & cannon recoil timers
  for (const key of Object.keys(state.trampolineBounceTimers)) {
    const v = state.trampolineBounceTimers[key] ?? 0;
    if (v > 0) state.trampolineBounceTimers[key] = Math.max(0, v - dt);
  }
  for (let i = 0; i < state.cannonRecoilTimers.length; i += 1) {
    if (state.cannonRecoilTimers[i]! > 0) {
      state.cannonRecoilTimers[i] = Math.max(0, state.cannonRecoilTimers[i]! - dt);
    }
  }

  // 1. Update players (3D movement, gravity, dash, jump, terraces, puddles, boosters, trampolines)
  const groundDrag = Math.exp(-cfg.linearDrag * dt);
  const airDrag = Math.exp(-cfg.airDrag * dt);

  for (const player of state.players) {
    if (player.stunTimer > 0) player.stunTimer = Math.max(0, player.stunTimer - dt);
    if (player.invulnTimer > 0) player.invulnTimer = Math.max(0, player.invulnTimer - dt);
    if (player.hitFlashTimer > 0) player.hitFlashTimer = Math.max(0, player.hitFlashTimer - dt);
    if (player.dashCooldown > 0) player.dashCooldown = Math.max(0, player.dashCooldown - dt);
    if (player.dashTimer > 0) player.dashTimer = Math.max(0, player.dashTimer - dt);
    if (player.magnetTimer > 0) player.magnetTimer = Math.max(0, player.magnetTimer - dt);
    if (player.shieldTimer > 0) player.shieldTimer = Math.max(0, player.shieldTimer - dt);
    if (player.speedBoostTimer > 0) player.speedBoostTimer = Math.max(0, player.speedBoostTimer - dt);
    if (player.smirkTimer > 0) player.smirkTimer = Math.max(0, player.smirkTimer - dt);
    if (player.greedyTimer > 0) player.greedyTimer = Math.max(0, player.greedyTimer - dt);
    if (player.crateBumpCooldown > 0) player.crateBumpCooldown = Math.max(0, player.crateBumpCooldown - dt);
    if (player.comboTimer > 0) {
      player.comboTimer = Math.max(0, player.comboTimer - dt);
      if (player.comboTimer === 0) player.comboCount = 0;
    }
    if (player.speechTimer > 0) {
      player.speechTimer = Math.max(0, player.speechTimer - dt);
      if (player.speechTimer === 0) player.speechText = null;
    }
    if (player.coyoteTimer > 0) player.coyoteTimer = Math.max(0, player.coyoteTimer - dt);
    if (player.jumpBufferTimer > 0) player.jumpBufferTimer = Math.max(0, player.jumpBufferTimer - dt);

    // Check puddles (Teluk Bajak Laut)
    player.inPuddle = false;
    if (player.y <= 0.25 && player.dashTimer <= 0) {
      for (const pud of state.map.puddles) {
        if (Math.hypot(player.x - pud.x, player.z - pud.z) <= pud.radius) {
          player.inPuddle = true;
          break;
        }
      }
    }

    // Check speed boosters (Kota Neon)
    player.onBooster = false;
    for (const boost of state.map.boosters) {
      if (
        Math.abs(player.x - boost.x) <= boost.w * 0.5 &&
        Math.abs(player.z - boost.z) <= boost.d * 0.5 &&
        Math.abs(player.y - boost.baseY) <= 0.45
      ) {
        player.onBooster = true;
        player.speedBoostTimer = Math.max(player.speedBoostTimer, 0.55);
        player.vx += boost.dirX * 36 * dt;
        player.vz += boost.dirZ * 36 * dt;
      }
    }

    const speedMult =
      (player.inPuddle ? cfg.puddleSlowMult : 1) *
      (player.speedBoostTimer > 0 ? cfg.boosterSpeedMult : 1);
    const maxSpeed = cfg.maxMoveSpeed * speedMult;

    if (player.dashTimer > 0) {
      // Sustained dash velocity
      player.vx = player.dashDirX * cfg.dashSpeed;
      player.vz = player.dashDirZ * cfg.dashSpeed;
    } else if (player.stunTimer <= 0) {
      const inputMag = Math.hypot(player.inputX, player.inputZ);
      if (inputMag > 0) {
        const accel = player.grounded ? cfg.moveAccel : cfg.moveAccel * 0.65;
        player.vx += player.inputX * accel * dt;
        player.vz += player.inputZ * accel * dt;
        const spd = Math.hypot(player.vx, player.vz);
        if (spd > maxSpeed && player.speedBoostTimer <= 0) {
          const cap = maxSpeed * Math.max(0.5, inputMag);
          const blend = Math.min(1, dt * 10);
          const targetSpd = spd + (cap - spd) * blend;
          player.vx = (player.vx / spd) * targetSpd;
          player.vz = (player.vz / spd) * targetSpd;
        }
      }
    }

    const drag = player.dashTimer > 0 ? 1 : player.grounded ? groundDrag : airDrag;
    player.vx *= drag;
    player.vz *= drag;
    if (player.dashTimer <= 0 && Math.hypot(player.vx, player.vz) < 0.08) {
      player.vx = 0;
      player.vz = 0;
    }

    // Horizontal step + terrace wall collision + arena bounds
    player.x += player.vx * dt;
    player.z += player.vz * dt;
    pushOutOfTerraceSides(player, cfg.playerRadius, state.map);
    clampArenaBounds(player, cfg.playerRadius, state.map, cfg.wallRestitution);

    // Vertical gravity & landing on terraces/ramps
    const wasGrounded = player.grounded;
    player.vy -= cfg.gravity * dt;
    player.y += player.vy * dt;

    const floorY = sampleTerrainHeight(state.map, player.x, player.z, player.y + 0.35);
    if (player.y <= floorY) {
      player.y = floorY;
      if (player.vy < 0) player.vy = 0;
      player.grounded = true;
      player.coyoteTimer = cfg.coyoteTimeSec;
    } else {
      player.grounded = false;
      if (wasGrounded && player.vy <= 0) {
        player.coyoteTimer = cfg.coyoteTimeSec;
      }
    }

    // Buffered jump on landing
    if (player.grounded && player.jumpBufferTimer > 0 && player.stunTimer <= 0) {
      player.vy = cfg.jumpVelocity;
      player.grounded = false;
      player.coyoteTimer = 0;
      player.jumpBufferTimer = 0;
      player.jumpsCount += 1;
      events.push({ type: 'jump', playerId: player.id, x: player.x, y: player.y, z: player.z });
    }

    // Trampoline bounce (automatic even for joystick-only players!)
    for (const tramp of state.map.trampolines) {
      const dist = Math.hypot(player.x - tramp.x, player.z - tramp.z);
      if (dist <= tramp.radius + cfg.playerRadius * 0.45 && player.y <= tramp.baseY + 0.55 && player.vy <= 2.5) {
        player.vy = tramp.bounceVy ?? cfg.trampolineBounceVy;
        player.y = Math.max(player.y, tramp.baseY + 0.2);
        player.grounded = false;
        player.coyoteTimer = 0;
        state.trampolineBounceTimers[tramp.id] = 0.35;
        setSpeech(player, '🚀 TERBANG!', 1.0);
        events.push({
          type: 'trampoline',
          playerId: player.id,
          trampolineId: tramp.id,
          x: tramp.x,
          y: tramp.baseY,
          z: tramp.z,
        });
      }
    }

    // Team Vault deposit in 'tim-emas' mode
    if (state.mode === 'tim-emas' && player.team && player.coins >= cfg.vaultDepositMinCoins) {
      const vault = state.map.vaults[player.team];
      const dVault = Math.hypot(player.x - vault.x, player.z - vault.z);
      if (dVault <= vault.radius + cfg.playerRadius * 0.4 && Math.abs(player.y - vault.y) <= 1.2) {
        const deposited = player.coins;
        const bonus = Math.max(1, Math.round(deposited * cfg.vaultDepositBonusRatio));
        player.coins = 0;
        player.bankedCoins += deposited + bonus;
        player.totalCollected += bonus;
        setSpeech(player, `🏦 SETOR +${deposited + bonus}!`, 1.5);
        setBanner(
          state,
          `🏦 ${player.name} setor ${deposited} koin (+${bonus} bonus) ke Brankas ${player.team === 'gold' ? 'TIM EMAS' : 'TIM RUBI'}!`,
          player.team === 'gold' ? 'gold' : 'coral',
          2.1,
        );
        events.push({
          type: 'vault_deposit',
          playerId: player.id,
          team: player.team,
          deposited,
          bonus,
          x: vault.x,
          y: vault.y,
          z: vault.z,
        });
      }
    }
  }

  // 2. Pairwise Player-Player collisions & Dash-Steal ("Senggol Rampok Koin")
  const minPlayerDist = cfg.playerRadius * 2;
  for (let i = 0; i < state.players.length; i += 1) {
    const a = state.players[i]!;
    for (let j = i + 1; j < state.players.length; j += 1) {
      const b = state.players[j]!;
      const dx = b.x - a.x;
      const dz = b.z - a.z;
      const dy = Math.abs(b.y - a.y);
      const dist = Math.hypot(dx, dz);

      if (dist < minPlayerDist && dy < cfg.playerHeight * 0.85) {
        const nx = dist > 0.001 ? dx / dist : 1;
        const nz = dist > 0.001 ? dz / dist : 0;
        const overlap = (minPlayerDist - dist) * 0.5;
        a.x -= nx * overlap;
        a.z -= nz * overlap;
        b.x += nx * overlap;
        b.z += nz * overlap;

        const sameTeam = state.mode === 'tim-emas' && a.team !== null && a.team === b.team;

        // Check Dash-Steal from A -> B or B -> A
        const handleDashSteal = (attacker: RecehPlayer, victim: RecehPlayer, dirX: number, dirZ: number) => {
          if (sameTeam) return;
          if (attacker.dashHitIds.includes(victim.id)) return;
          if (victim.invulnTimer > 0) return;

          attacker.dashHitIds.push(victim.id);

          if (victim.shieldTimer > 0) {
            victim.shieldTimer = 0;
            victim.invulnTimer = 0.6;
            attacker.vx = -dirX * 6;
            attacker.vz = -dirZ * 6;
            setSpeech(victim, '🛡️ TANGKIS!', 1.3);
            events.push({
              type: 'dash_blocked',
              attackerId: attacker.id,
              victimId: victim.id,
              x: victim.x,
              y: victim.y,
              z: victim.z,
            });
            return;
          }

          victim.vx = dirX * cfg.dashKnockback;
          victim.vz = dirZ * cfg.dashKnockback;
          victim.vy = Math.max(victim.vy, 5.4);
          victim.grounded = false;
          victim.stunTimer = Math.max(victim.stunTimer, cfg.dashStunSec);
          victim.invulnTimer = cfg.dashInvulnVictimSec;
          victim.hitFlashTimer = 0.28;

          const desiredSteal = state.rng.int(cfg.dashStealMin, cfg.dashStealMax);
          const stolenCount = Math.min(victim.coins, desiredSteal);
          let scatteredCount = 0;

          if (stolenCount > 0) {
            victim.coins -= stolenCount;
            attacker.coins += stolenCount;
            attacker.totalCollected += stolenCount;
            attacker.stealsCount += 1;
            attacker.coinsStolen += stolenCount;
            attacker.smirkTimer = 1.4;
            attacker.greedyTimer = 1.6;

            // Bonus physical 3D coin scatter if victim still has extra coins
            if (victim.coins >= 2) {
              const extraDrop = Math.min(2, victim.coins);
              victim.coins -= extraDrop;
              scatteredCount = scatterCoins3D(state, victim.x, victim.y, victim.z, extraDrop, victim.id, false);
            }

            setSpeech(attacker, '😈 SINI KOINNYA!', 1.5);
            setSpeech(victim, '😱 KOIN GUE!', 1.4);
            setBanner(
              state,
              `💥 ${attacker.name} menyenggol ${victim.name} & merampok ${stolenCount} koin!`,
              'gold',
              2.0,
            );
          } else {
            attacker.stealsCount += 1;
            setSpeech(attacker, '💥 SENGGOL!', 1.1);
            setSpeech(victim, '😵 WADUH!', 1.1);
          }

          state.shakeIntensity = Math.max(state.shakeIntensity, 0.3);
          addShockwave(state, victim.x, victim.y + 0.5, victim.z, 2.2, 0xffd23f, 0.3);
          events.push({
            type: 'dash_steal',
            attackerId: attacker.id,
            victimId: victim.id,
            stolenCount,
            scatteredCount,
            x: victim.x,
            y: victim.y,
            z: victim.z,
          });
        };

        if (a.dashTimer > 0 && b.dashTimer <= 0) {
          handleDashSteal(a, b, nx, nz);
        } else if (b.dashTimer > 0 && a.dashTimer <= 0) {
          handleDashSteal(b, a, -nx, -nz);
        } else {
          // Soft bounce
          const velAlong = (b.vx - a.vx) * nx + (b.vz - a.vz) * nz;
          if (velAlong < 0) {
            const impulse = -(1 + cfg.blobRestitution) * velAlong * 0.5;
            a.vx -= impulse * nx;
            a.vz -= impulse * nz;
            b.vx += impulse * nx;
            b.vz += impulse * nz;
          }
        }

        clampArenaBounds(a, cfg.playerRadius, state.map, cfg.wallRestitution);
        clampArenaBounds(b, cfg.playerRadius, state.map, cfg.wallRestitution);
      }
    }
  }

  // 3. Map-specific hazards: Totems (Kuil Emas), Cannons (Teluk Bajak Laut), Fountains (Kuil Emas)
  for (let i = 0; i < state.map.totems.length; i += 1) {
    const totem = state.map.totems[i]!;
    state.totemAngles[i] = (state.totemAngles[i] ?? 0) + totem.angularSpeed * dt;
    const angle = state.totemAngles[i]!;
    const cosA = Math.cos(angle);
    const sinA = Math.sin(angle);
    const ax = totem.x - cosA * totem.armLength;
    const az = totem.z - sinA * totem.armLength;
    const bx = totem.x + cosA * totem.armLength;
    const bz = totem.z + sinA * totem.armLength;

    for (const p of state.players) {
      // Pillar solid body push-out
      const pdx = p.x - totem.x;
      const pdz = p.z - totem.z;
      const pdist = Math.hypot(pdx, pdz);
      const minPillar = totem.pillarRadius + cfg.playerRadius;
      if (pdist < minPillar && p.y < totem.baseY + 2.4) {
        const nx = pdist > 0.001 ? pdx / pdist : 1;
        const nz = pdist > 0.001 ? pdz / pdist : 0;
        p.x = totem.x + nx * minPillar;
        p.z = totem.z + nz * minPillar;
      }

      // Rotating bumper arm (can be jumped over with Button B!)
      if (p.invulnTimer > 0 || p.y > totem.baseY + totem.armHeight + 0.45) continue;
      const seg = pointToSegmentDist2D(p.x, p.z, ax, az, bx, bz);
      if (seg.dist < cfg.playerRadius + 0.28) {
        if (p.shieldTimer > 0) {
          p.shieldTimer = 0;
          p.invulnTimer = 0.6;
          setSpeech(p, '🛡️ TANGKIS TOTEM!', 1.2);
          continue;
        }
        p.vx = seg.nx * 12.2;
        p.vz = seg.nz * 12.2;
        p.vy = 6.2;
        p.grounded = false;
        p.stunTimer = 0.42;
        p.invulnTimer = 0.85;
        p.hitFlashTimer = 0.25;
        setSpeech(p, '🗿 KENA TOTEM!', 1.2);
        state.shakeIntensity = Math.max(state.shakeIntensity, 0.25);
        events.push({
          type: 'totem_bonk',
          playerId: p.id,
          totemId: totem.id,
          x: p.x,
          y: p.y,
          z: p.z,
        });
      }
    }
  }

  // Pirate Cannons (Teluk Bajak Laut)
  for (let i = 0; i < state.map.cannons.length; i += 1) {
    const cannon = state.map.cannons[i]!;
    state.cannonTimers[i] = (state.cannonTimers[i] ?? cannon.intervalSec) - dt;
    if (state.cannonTimers[i]! <= 0) {
      state.cannonTimers[i] = state.isFever ? cannon.intervalSec * 0.72 : cannon.intervalSec;
      state.cannonRecoilTimers[i] = 0.35;
      const spreadZ = state.rng.range(-0.32, 0.32);
      const dirLen = Math.hypot(cannon.dirX, cannon.dirZ + spreadZ) || 1;
      const dx = cannon.dirX / dirLen;
      const dz = (cannon.dirZ + spreadZ) / dirLen;
      spawnDeterministicBomb(state, {
        x: cannon.x + dx * 1.1,
        y: cannon.y + 0.55,
        z: cannon.z + dz * 1.1,
        vx: dx * cannon.speed,
        vy: 3.4,
        vz: dz * cannon.speed,
        source: 'cannon',
      });
      events.push({
        type: 'cannon_fire',
        cannonId: cannon.id,
        x: cannon.x,
        y: cannon.y,
        z: cannon.z,
      });
    }
  }

  // Golden Coin Fountains (Kuil Emas)
  for (let i = 0; i < state.map.fountains.length; i += 1) {
    const f = state.map.fountains[i]!;
    state.fountainTimers[i] = (state.fountainTimers[i] ?? f.intervalSec) - dt;
    if (state.fountainTimers[i]! <= 0) {
      state.fountainTimers[i] = state.isFever ? f.intervalSec * 0.65 : f.intervalSec;
      scatterCoins3D(state, f.x, f.baseY + 0.4, f.z, f.burstCount, null, true);
      addShockwave(state, f.x, f.baseY + 0.2, f.z, 3.4, 0xffd23f, 0.45);
      setBanner(state, '⛲ AIR MANCUR KOIN EMAS MENYEMBUR!', 'gold', 1.8);
      events.push({
        type: 'fountain_burst',
        fountainId: f.id,
        x: f.x,
        y: f.baseY,
        z: f.z,
      });
    }
  }

  // 4. Update Crates (parachute fall, landing, dash/bump/stomp destruction)
  for (let i = state.crates.length - 1; i >= 0; i -= 1) {
    const crate = state.crates[i]!;
    crate.age += dt;
    if (crate.hitFlashTimer > 0) crate.hitFlashTimer = Math.max(0, crate.hitFlashTimer - dt);

    if (crate.falling) {
      crate.y += crate.vy * dt;
      if (crate.y <= crate.targetY) {
        crate.y = crate.targetY;
        crate.vy = 0;
        crate.falling = false;
        events.push({
          type: 'crate_land',
          crateId: crate.id,
          x: crate.x,
          y: crate.y,
          z: crate.z,
        });
      }
      continue;
    }

    // Check player interaction with landed crate
    let smashed = false;
    for (const p of state.players) {
      const dx = p.x - crate.x;
      const dz = p.z - crate.z;
      const dist = Math.hypot(dx, dz);
      const reach = cfg.playerRadius + crate.radius;
      if (dist > reach) continue;

      const verticalClose = p.y >= crate.y - 0.5 && p.y <= crate.y + 1.85;
      if (!verticalClose) continue;

      const isStomp = p.vy < -2.0 && p.y > crate.y + 0.7;
      if (p.dashTimer > 0 || isStomp) {
        if (isStomp) {
          p.vy = cfg.jumpVelocity * 0.72;
          p.grounded = false;
        }
        smashCrate(state, i, p, events);
        smashed = true;
        break;
      }

      // Regular bump (joystick-only players can break crates in 2 bumps)
      if (p.crateBumpCooldown <= 0) {
        p.crateBumpCooldown = 0.42;
        crate.hp -= 1;
        crate.hitFlashTimer = 0.2;
        const nx = dist > 0.001 ? dx / dist : 1;
        const nz = dist > 0.001 ? dz / dist : 0;
        p.vx = nx * 4.2;
        p.vz = nz * 4.2;
        if (crate.hp <= 0) {
          smashCrate(state, i, p, events);
          smashed = true;
          break;
        } else {
          events.push({
            type: 'crate_hit',
            crateId: crate.id,
            playerId: p.id,
            x: crate.x,
            y: crate.y,
            z: crate.z,
          });
        }
      }
    }

    if (!smashed && crate.age >= 24) {
      state.crates.splice(i, 1);
    }
  }

  // 5. Update Coins (3D scatter physics + Magnet pull + Pickups)
  const coinDrag = Math.exp(-3.4 * dt);
  for (let i = state.coins.length - 1; i >= 0; i -= 1) {
    const coin = state.coins[i]!;
    coin.age += dt;
    if (coin.lockTimer > 0) {
      coin.lockTimer = Math.max(0, coin.lockTimer - dt);
      if (coin.lockTimer === 0) coin.lockedForPlayerId = null;
    }

    // Magnet pull towards nearest magnetized player
    coin.magnetizedById = null;
    let magnetTarget: RecehPlayer | null = null;
    let bestMagDist = cfg.magnetPullRadius;
    for (const p of state.players) {
      if (p.magnetTimer <= 0 || p.stunTimer > 0) continue;
      if (coin.lockedForPlayerId === p.id && coin.lockTimer > 0) continue;
      const d = Math.hypot(p.x - coin.x, p.y + 0.5 - coin.y, p.z - coin.z);
      if (d < bestMagDist) {
        bestMagDist = d;
        magnetTarget = p;
      }
    }

    if (magnetTarget) {
      coin.magnetizedById = magnetTarget.id;
      const dx = magnetTarget.x - coin.x;
      const dy = magnetTarget.y + 0.55 - coin.y;
      const dz = magnetTarget.z - coin.z;
      const d = Math.hypot(dx, dy, dz) || 1;
      coin.vx = (dx / d) * cfg.magnetPullSpeed;
      coin.vy = (dy / d) * cfg.magnetPullSpeed;
      coin.vz = (dz / d) * cfg.magnetPullSpeed;
      coin.x += coin.vx * dt;
      coin.y += coin.vy * dt;
      coin.z += coin.vz * dt;
    } else if (coin.dropped || coin.vx !== 0 || coin.vy !== 0 || coin.vz !== 0) {
      coin.vy -= cfg.gravity * 0.85 * dt;
      coin.x += coin.vx * dt;
      coin.y += coin.vy * dt;
      coin.z += coin.vz * dt;

      const floorY = sampleTerrainHeight(state.map, coin.x, coin.z, coin.y + 0.4) + 0.42;
      if (coin.y <= floorY) {
        coin.y = floorY;
        if (Math.abs(coin.vy) > 1.6) {
          coin.vy = -coin.vy * 0.46;
        } else {
          coin.vy = 0;
        }
        coin.vx *= coinDrag;
        coin.vz *= coinDrag;
        if (Math.hypot(coin.vx, coin.vz) < 0.12 && coin.vy === 0) {
          coin.vx = 0;
          coin.vz = 0;
        }
      }
      clampArenaBounds(coin, coin.radius, state.map, 0.55);
    }

    // Check player pickup
    let collected = false;
    for (const p of state.players) {
      if (coin.lockedForPlayerId === p.id && coin.lockTimer > 0) continue;
      const horizDist = Math.hypot(p.x - coin.x, p.z - coin.z);
      const vertDist = Math.abs(p.y + 0.55 - coin.y);
      if (horizDist <= cfg.playerRadius + coin.radius + 0.14 && vertDist <= 1.15) {
        const multiplier = state.isFever ? 2 : 1;
        const awarded = coin.baseValue * multiplier;
        p.coins += awarded;
        p.totalCollected += awarded;
        if (coin.magnetizedById === p.id || p.magnetTimer > 0) {
          p.magnetCollected += awarded;
        }
        p.comboCount = p.comboTimer > 0 ? p.comboCount + 1 : 1;
        p.comboTimer = cfg.comboWindowSec;
        if (coin.kind === 'diamond' || coin.kind === 'crown') {
          p.greedyTimer = 1.6;
          setSpeech(p, coin.kind === 'crown' ? '👑 MAHKOTA!!' : '💎 JACKPOT!', 1.3);
        }

        events.push({
          type: 'coin_pickup',
          playerId: p.id,
          kind: coin.kind,
          value: awarded,
          combo: p.comboCount,
          isFever: state.isFever,
          x: coin.x,
          y: coin.y,
          z: coin.z,
        });
        state.coins.splice(i, 1);
        collected = true;
        break;
      }
    }

    if (!collected && coin.age >= coin.lifetime) {
      state.coins.splice(i, 1);
    }
  }

  // 6. Update Power-ups (Magnet & Golden Shield)
  for (let i = state.powerups.length - 1; i >= 0; i -= 1) {
    const pw = state.powerups[i]!;
    pw.age += dt;
    let taken = false;
    for (const p of state.players) {
      const horizDist = Math.hypot(p.x - pw.x, p.z - pw.z);
      const vertDist = Math.abs(p.y + 0.55 - pw.y);
      if (horizDist <= cfg.playerRadius + pw.radius && vertDist <= 1.2) {
        if (pw.kind === 'magnet') {
          p.magnetTimer = cfg.magnetDurationSec;
          p.greedyTimer = 2.0;
          setSpeech(p, '🧲 MAGNET GAS!', 1.5);
          setBanner(state, `🧲 ${p.name} mengaktifkan MAGNET KOIN!`, 'purple', 2.0);
        } else {
          p.shieldTimer = cfg.shieldDurationSec;
          setSpeech(p, '🛡️ PERISAI EMAS!', 1.5);
          setBanner(state, `🛡️ ${p.name} terlindungi PERISAI EMAS!`, 'cyan', 2.0);
        }
        events.push({
          type: 'powerup_pickup',
          playerId: p.id,
          kind: pw.kind,
          x: pw.x,
          y: pw.y,
          z: pw.z,
        });
        state.powerups.splice(i, 1);
        taken = true;
        break;
      }
    }
    if (!taken && pw.age >= pw.lifetime) {
      state.powerups.splice(i, 1);
    }
  }

  // 7. Update Rolling Bombs & Detonations
  for (let i = state.bombs.length - 1; i >= 0; i -= 1) {
    const bomb = state.bombs[i]!;
    bomb.age += dt;

    bomb.vy -= cfg.gravity * 0.85 * dt;
    bomb.x += bomb.vx * dt;
    bomb.y += bomb.vy * dt;
    bomb.z += bomb.vz * dt;

    const floorY = sampleTerrainHeight(state.map, bomb.x, bomb.z, bomb.y + 0.35);
    if (bomb.y <= floorY) {
      bomb.y = floorY;
      if (Math.abs(bomb.vy) > 1.4) {
        bomb.vy = -bomb.vy * 0.48;
      } else {
        bomb.vy = 0;
      }
    }
    clampArenaBounds(bomb, bomb.radius, state.map, 0.85);

    let triggerExplosion = bomb.age >= bomb.lifetime;

    // Direct contact detonation (can be jumped over!)
    if (!triggerExplosion) {
      for (const p of state.players) {
        if (p.invulnTimer > 0) continue;
        const horizDist = Math.hypot(p.x - bomb.x, p.z - bomb.z);
        if (horizDist <= cfg.playerRadius + bomb.radius && p.y <= bomb.y + cfg.bombJumpClearHeight) {
          triggerExplosion = true;
          break;
        }
      }
    }

    if (triggerExplosion) {
      detonateBomb(state, bomb, events);
      state.bombs.splice(i, 1);
    }
  }

  // 8. Deterministic Spawners (Coins, Crates, Bombs, Power-ups)
  const coinInterval = state.isFever ? cfg.feverCoinSpawnIntervalSec : cfg.coinSpawnIntervalSec;
  state.coinSpawnTimer += dt;
  while (state.coinSpawnTimer >= coinInterval) {
    state.coinSpawnTimer -= coinInterval;
    spawnDeterministicCoin(state);
  }

  const crateInterval = state.isFever ? cfg.feverCrateSpawnIntervalSec : cfg.crateSpawnIntervalSec;
  state.crateSpawnTimer += dt;
  while (state.crateSpawnTimer >= crateInterval) {
    state.crateSpawnTimer -= crateInterval;
    spawnDeterministicCrate(state, events);
  }

  if (state.elapsedSec >= cfg.bombGraceSec) {
    const bombInterval = state.isFever ? cfg.feverBombSpawnIntervalSec : cfg.bombSpawnIntervalSec;
    state.bombSpawnTimer += dt;
    while (state.bombSpawnTimer >= bombInterval) {
      state.bombSpawnTimer -= bombInterval;
      spawnDeterministicBomb(state);
    }
  }

  state.powerupSpawnTimer += dt;
  if (state.powerupSpawnTimer >= cfg.powerupSpawnIntervalSec) {
    state.powerupSpawnTimer = 0;
    spawnDeterministicPowerup(state);
  }

  // 9. Update Shockwave visuals
  for (let i = state.shockwaves.length - 1; i >= 0; i -= 1) {
    const sw = state.shockwaves[i]!;
    sw.age += dt;
    sw.radius = 0.35 + (sw.maxRadius - 0.35) * Math.min(1, sw.age / sw.maxAge);
    if (sw.age >= sw.maxAge) {
      state.shockwaves.splice(i, 1);
    }
  }

  // 10. Update moods & team scores
  for (const p of state.players) {
    updatePlayerMood(state, p);
  }
  if (state.mode === 'tim-emas') {
    recomputeTeamScores(state);
  }

  // 11. Check Match End
  if (state.timeLeftSec <= 0) {
    state.phase = 'finished';
    events.push({ type: 'match_end' });
  }

  return events;
}

export function getRecehContextActions(state: RecehState, playerId: string): RecehContextActions {
  const player = state.players.find((p) => p.id === playerId);
  if (!player) {
    return { primary: 'dash', secondary: 'jump', statusBadge: '🪙 0 Koin' };
  }

  let primary: RecehContextActions['primary'] = player.dashCooldown > 0 ? 'cooldown' : 'dash';
  if (primary === 'dash') {
    // Check if near rival with coins
    const nearRival = state.players.some(
      (other) =>
        other.id !== player.id &&
        (state.mode !== 'tim-emas' || other.team !== player.team) &&
        other.coins > 0 &&
        Math.hypot(other.x - player.x, other.z - player.z) <= 3.6,
    );
    if (nearRival) {
      primary = 'steal';
    } else {
      const nearCrate = state.crates.some(
        (c) => !c.falling && Math.hypot(c.x - player.x, c.z - player.z) <= 3.4,
      );
      if (nearCrate) primary = 'smash';
    }
  }

  const secondary: RecehContextActions['secondary'] = player.grounded ? 'jump' : 'air';

  let statusBadge = `🪙 ${getPlayerTotalScore(player)} Koin`;
  if (player.stunTimer > 0) {
    statusBadge = '😵 Pusing!';
  } else if (player.magnetTimer > 0) {
    statusBadge = `🧲 Magnet ${Math.ceil(player.magnetTimer)}d`;
  } else if (player.shieldTimer > 0) {
    statusBadge = `🛡️ Perisai ${Math.ceil(player.shieldTimer)}d`;
  } else if (state.isFever) {
    statusBadge = `🔥 FEVER 2× · 🪙 ${getPlayerTotalScore(player)}`;
  }

  return { primary, secondary, statusBadge };
}

export function computeRecehResults(state: RecehState): GameResult[] {
  if (state.mode === 'tim-emas') {
    recomputeTeamScores(state);
    const goldScore = state.teamScores.gold;
    const rubyScore = state.teamScores.ruby;

    const sorted = [...state.players].sort((a, b) => {
      const teamScoreA = a.team === 'gold' ? goldScore : rubyScore;
      const teamScoreB = b.team === 'gold' ? goldScore : rubyScore;
      if (teamScoreB !== teamScoreA) return teamScoreB - teamScoreA;
      const scoreDiff = getPlayerTotalScore(b) - getPlayerTotalScore(a);
      if (scoreDiff !== 0) return scoreDiff;
      if (b.totalCollected !== a.totalCollected) return b.totalCollected - a.totalCollected;
      return a.name.localeCompare(b.name);
    });

    const winningScore = Math.max(goldScore, rubyScore);
    return sorted.map((p, idx) => {
      const teamScore = p.team === 'gold' ? goldScore : rubyScore;
      const rank = goldScore === rubyScore ? 1 : teamScore === winningScore ? 1 : 2;
      return {
        playerId: p.id,
        name: p.name,
        avatar: p.avatar,
        color: p.color,
        score: getPlayerTotalScore(p),
        rank: rank === 1 ? 1 : idx + 1,
      };
    });
  }

  const sorted = [...state.players].sort((a, b) => {
    const scoreDiff = getPlayerTotalScore(b) - getPlayerTotalScore(a);
    if (scoreDiff !== 0) return scoreDiff;
    if (b.totalCollected !== a.totalCollected) return b.totalCollected - a.totalCollected;
    if (b.coinsStolen !== a.coinsStolen) return b.coinsStolen - a.coinsStolen;
    if (a.bombHits !== b.bombHits) return a.bombHits - b.bombHits;
    return a.name.localeCompare(b.name);
  });

  return sorted.map((p, idx) => ({
    playerId: p.id,
    name: p.name,
    avatar: p.avatar,
    color: p.color,
    score: getPlayerTotalScore(p),
    rank: idx + 1,
  }));
}

export function buildRecehSummary(state: RecehState): RecehMatchSummary {
  recomputeTeamScores(state);

  const bySultan = [...state.players].sort(
    (a, b) => getPlayerTotalScore(b) - getPlayerTotalScore(a) || b.totalCollected - a.totalCollected,
  );
  const bySteals = [...state.players].sort(
    (a, b) => b.coinsStolen - a.coinsStolen || b.stealsCount - a.stealsCount,
  );
  const byBombs = [...state.players].sort((a, b) => b.bombHits - a.bombHits);
  const byMagnet = [...state.players].sort(
    (a, b) =>
      b.magnetCollected + b.cratesSmashed * 4 - (a.magnetCollected + a.cratesSmashed * 4) ||
      b.totalCollected - a.totalCollected,
  );

  const sultan = bySultan[0] && getPlayerTotalScore(bySultan[0]) > 0 ? bySultan[0] : null;
  const senggol =
    bySteals[0] && (bySteals[0].stealsCount > 0 || bySteals[0].coinsStolen > 0) ? bySteals[0] : null;
  const bom = byBombs[0] && byBombs[0].bombHits > 0 ? byBombs[0] : null;
  const magnet =
    byMagnet[0] &&
    (byMagnet[0].magnetCollected > 0 || byMagnet[0].cratesSmashed > 0 || byMagnet[0].totalCollected > 0)
      ? byMagnet[0]
      : null;

  const awards: RecehAwardItem[] = [];
  if (sultan) {
    awards.push({
      id: 'sultan',
      emoji: '👑',
      title: 'Sultan Receh',
      playerName: sultan.name,
      detail: `${getPlayerTotalScore(sultan)} koin terkumpul`,
    });
  }
  if (senggol) {
    awards.push({
      id: 'tukang-senggol',
      emoji: '🥷',
      title: 'Tukang Senggol',
      playerName: senggol.name,
      detail: `${senggol.stealsCount}× senggol · ${senggol.coinsStolen} koin dirampok`,
    });
  }
  if (bom) {
    awards.push({
      id: 'langganan-bom',
      emoji: '💣',
      title: 'Langganan Bom',
      playerName: bom.name,
      detail: `${bom.bombHits}× terpental bom`,
    });
  }
  if (magnet) {
    awards.push({
      id: 'magnet-harta',
      emoji: '🧲',
      title: 'Magnet Harta',
      playerName: magnet.name,
      detail:
        magnet.magnetCollected > 0
          ? `${magnet.magnetCollected} koin tersedot magnet`
          : `${magnet.cratesSmashed} peti pecah · ${magnet.totalCollected} koin`,
    });
  }

  const totalCoinsCollected = state.players.reduce((s, p) => s + p.totalCollected, 0);
  const totalSteals = state.players.reduce((s, p) => s + p.stealsCount, 0);
  const totalCratesSmashed = state.players.reduce((s, p) => s + p.cratesSmashed, 0);
  const totalBombHits = state.players.reduce((s, p) => s + p.bombHits, 0);

  const winningTeam: RecehMatchSummary['winningTeam'] =
    state.mode === 'tim-emas'
      ? state.teamScores.gold > state.teamScores.ruby
        ? 'gold'
        : state.teamScores.ruby > state.teamScores.gold
          ? 'ruby'
          : 'tie'
      : null;

  return {
    mapId: state.map.id,
    mapName: state.map.name,
    mode: state.mode,
    modeLabel: RECEH_MODES[state.mode].name,
    totalCoinsCollected,
    totalSteals,
    totalCratesSmashed,
    totalBombHits,
    feverTriggered: state.feverTriggered,
    teamScores: state.mode === 'tim-emas' ? { ...state.teamScores } : null,
    winningTeam,
    sultanName: sultan?.name ?? null,
    tukangSenggolName: senggol?.name ?? null,
    langgananBomName: bom?.name ?? null,
    magnetHartaName: magnet?.name ?? null,
    awards,
  };
}
