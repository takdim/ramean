import type { AvatarId, GameResult, PlayerPublic } from '@ramean/shared';
import { createSeededRng } from '../_shared/prng';
import {
  HUJAN_MORTIR_CONFIG,
  type HujanMortirConfig,
  type MortirArenaId,
  type MortirModeId,
} from './config';
import { getMortirArena, type MortirArenaDef } from './levels';

export const FIXED_DT = 1 / 60;

export type MortirExpression = 'happy' | 'panic' | 'jump' | 'shove' | 'hit' | 'victory';

export interface MortirPlayer {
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
  actionCooldown: number;
  invulnTimer: number;
  kopiTimer: number;
  hasHelmet: boolean;
  hearts: number;
  alive: boolean;
  lastShovedBy: string | null;
  lastShovedTimer: number;
  laserJumpCooldown: number;
  inDangerZone: boolean;
  laserNear: boolean;
  score: number;
  survivalSec: number;
  closeCalls: number;
  laserJumps: number;
  sabotageAssists: number;
  hitsTaken: number;
  roundsWon: number;
  expression: MortirExpression;
  bubbleText: string;
  bubbleTimer: number;
}

export interface IncomingMortar {
  id: number;
  x: number;
  z: number;
  startX: number;
  startZ: number;
  radius: number;
  warningTotal: number;
  warningLeft: number;
  sniperTargetId: string | null;
}

export interface RollingCannonball {
  id: number;
  x: number;
  z: number;
  vx: number;
  vz: number;
  radius: number;
  spinAngle: number;
}

export interface LavaCrater {
  id: number;
  x: number;
  z: number;
  radius: number;
  lifeLeft: number;
  lifeTotal: number;
}

export interface RuntimeCrate {
  id: string;
  x: number;
  z: number;
  size: number;
  intact: boolean;
}

export interface MortirPickup {
  id: number;
  kind: 'helmet' | 'kopi';
  x: number;
  z: number;
  lifeLeft: number;
}

export interface MortirBurstFx {
  id: number;
  kind: 'mortar' | 'shove' | 'helmet' | 'pickup' | 'crate' | 'fall';
  x: number;
  y: number;
  z: number;
  radius: number;
  color: string;
  age: number;
  duration: number;
}

export interface MortirAwardEntry {
  title: string;
  emoji: string;
  playerName: string;
  detail: string;
}

export interface MortirMatchSummary {
  mode: MortirModeId;
  arenaName: string;
  arenaEmoji: string;
  maxWaveReached: number;
  totalMortarsDetonated: number;
  totalCloseCalls: number;
  totalSabotages: number;
  awards: MortirAwardEntry[];
}

export type MortirSimEvent =
  | { type: 'whistle' }
  | { type: 'mortar_boom'; x: number; z: number }
  | { type: 'hit'; playerId: string; source: 'mortar' | 'laser' | 'ball' | 'lava' | 'fall'; blockedByHelmet: boolean }
  | { type: 'sabotage'; shoverId: string; victimId: string }
  | { type: 'close_call'; playerId: string }
  | { type: 'laser_jump'; playerId: string }
  | { type: 'jump'; playerId: string }
  | { type: 'shove'; playerId: string; targetId: string }
  | { type: 'dash'; playerId: string }
  | { type: 'pickup'; playerId: string; kind: 'helmet' | 'kopi' }
  | { type: 'wave_up'; wave: number }
  | { type: 'round_win'; winnerId: string | null; round: number; totalRounds: number };

export interface HujanMortirState {
  mode: MortirModeId;
  arena: MortirArenaDef;
  config: HujanMortirConfig;
  rng: () => number;
  round: number;
  totalRounds: number;
  roundPhase: 'playing' | 'intermission' | 'finished';
  intermissionTimer: number;
  intermissionBanner: string;
  elapsed: number;
  roundElapsed: number;
  timeRemaining: number;
  wave: number;
  maxWaveReached: number;
  waveBanner: string;
  waveBannerTimer: number;
  salvoCooldown: number;
  ballCooldown: number;
  pickupCooldown: number;
  laserActive: boolean;
  laserDual: boolean;
  laserAngle: number;
  laserSpeed: number;
  laserReverseTimer: number;
  players: MortirPlayer[];
  mortars: IncomingMortar[];
  rollingBalls: RollingCannonball[];
  craters: LavaCrater[];
  crates: RuntimeCrate[];
  pickups: MortirPickup[];
  bursts: MortirBurstFx[];
  cameraShake: number;
  nextId: number;
  totalMortarsDetonated: number;
  totalCloseCalls: number;
  totalSabotages: number;
  finished: boolean;
}

function getSafeSpawnPoint(arena: MortirArenaDef, index: number, total: number): { x: number; z: number } {
  const angle = (index / Math.max(1, total)) * Math.PI * 2 - Math.PI * 0.5;
  const rx = Math.min(arena.halfWidth - 2.6, 4.8);
  const rz = Math.min(arena.halfDepth - 2.3, 3.6);
  return {
    x: Math.cos(angle) * rx,
    z: Math.sin(angle) * rz,
  };
}

function setBubble(player: MortirPlayer, text: string, duration = 1.45): void {
  player.bubbleText = text;
  player.bubbleTimer = duration;
}

function addBurst(
  state: HujanMortirState,
  kind: MortirBurstFx['kind'],
  x: number,
  y: number,
  z: number,
  radius: number,
  color: string,
  duration = 0.55,
): void {
  state.nextId += 1;
  state.bursts.push({
    id: state.nextId,
    kind,
    x,
    y,
    z,
    radius,
    color,
    age: 0,
    duration,
  });
  if (state.bursts.length > 40) {
    state.bursts.shift();
  }
}

export function isPointInsideMortirArena(arena: MortirArenaDef, x: number, z: number): boolean {
  if (Math.abs(x) > arena.halfWidth || Math.abs(z) > arena.halfDepth) return false;
  if (arena.shape === 'octagon') {
    const cornerSum = Math.abs(x) / arena.halfWidth + Math.abs(z) / arena.halfDepth;
    if (cornerSum > 1.56) return false;
  }
  return true;
}

function resetRound(state: HujanMortirState): void {
  state.roundElapsed = 0;
  state.timeRemaining =
    state.mode === 'skor' ? state.config.skorDurationSec : state.config.bertahanMaxSec;
  state.wave = 1;
  state.waveBanner = '☄️ GELOMBANG 1 · PEMANASAN!';
  state.waveBannerTimer = 2.0;
  state.salvoCooldown = 1.1;
  state.ballCooldown = 4.2;
  state.pickupCooldown = 7.5;
  state.laserActive = state.arena.hasLaser && state.arena.laserStartWave <= 1;
  state.laserDual = state.arena.hasLaser && state.arena.dualLaserFromWave <= 1;
  state.laserAngle = 0.35;
  state.laserSpeed = 0.88;
  state.laserReverseTimer = 11;
  state.mortars = [];
  state.rollingBalls = [];
  state.craters = [];
  state.pickups = [];
  state.crates = state.arena.crates.map((c) => ({ ...c, intact: true }));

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
    p.actionCooldown = 0;
    p.invulnTimer = 0.7;
    p.kopiTimer = 0;
    p.hasHelmet = false;
    p.hearts = state.config.startingHearts;
    p.alive = true;
    p.lastShovedBy = null;
    p.lastShovedTimer = 0;
    p.laserJumpCooldown = 0;
    p.inDangerZone = false;
    p.laserNear = false;
    p.expression = 'happy';
    p.bubbleText = '';
    p.bubbleTimer = 0;
  }
}

export function createHujanMortirState(
  roster: PlayerPublic[],
  options: {
    arenaId?: MortirArenaId;
    mode?: MortirModeId;
    seed?: number;
    config?: HujanMortirConfig;
  } = {},
): HujanMortirState {
  const arena = getMortirArena(options.arenaId ?? 'benteng');
  const mode: MortirModeId = options.mode ?? 'bertahan';
  const config = options.config ?? HUJAN_MORTIR_CONFIG;
  const rng = createSeededRng(options.seed ?? 20261213).next;
  const totalRounds = mode === 'skor' ? 1 : roster.length <= 3 ? 2 : 1;

  const players: MortirPlayer[] = roster.map((p, idx) => {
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
      actionCooldown: 0,
      invulnTimer: 0.7,
      kopiTimer: 0,
      hasHelmet: false,
      hearts: config.startingHearts,
      alive: true,
      lastShovedBy: null,
      lastShovedTimer: 0,
      laserJumpCooldown: 0,
      inDangerZone: false,
      laserNear: false,
      score: 0,
      survivalSec: 0,
      closeCalls: 0,
      laserJumps: 0,
      sabotageAssists: 0,
      hitsTaken: 0,
      roundsWon: 0,
      expression: 'happy',
      bubbleText: '',
      bubbleTimer: 0,
    };
  });

  const state: HujanMortirState = {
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
    roundElapsed: 0,
    timeRemaining: mode === 'skor' ? config.skorDurationSec : config.bertahanMaxSec,
    wave: 1,
    maxWaveReached: 1,
    waveBanner: '',
    waveBannerTimer: 0,
    salvoCooldown: 1.1,
    ballCooldown: 4.2,
    pickupCooldown: 7.5,
    laserActive: false,
    laserDual: false,
    laserAngle: 0,
    laserSpeed: 0.88,
    laserReverseTimer: 11,
    players,
    mortars: [],
    rollingBalls: [],
    craters: [],
    crates: [],
    pickups: [],
    bursts: [],
    cameraShake: 0,
    nextId: 0,
    totalMortarsDetonated: 0,
    totalCloseCalls: 0,
    totalSabotages: 0,
    finished: false,
  };

  resetRound(state);
  return state;
}

export function setMortirPlayerStick(
  state: HujanMortirState,
  playerId: string,
  x: number,
  y: number,
): void {
  const player = state.players.find((p) => p.id === playerId);
  if (!player) return;
  const cx = Math.max(-1, Math.min(1, Number.isFinite(x) ? x : 0));
  const cy = Math.max(-1, Math.min(1, Number.isFinite(y) ? y : 0));
  const mag = Math.hypot(cx, cy);
  if (mag > 1) {
    player.stickX = cx / mag;
    player.stickY = cy / mag;
  } else {
    player.stickX = cx;
    player.stickY = cy;
  }
}

export function findShoveTarget(state: HujanMortirState, player: MortirPlayer): MortirPlayer | null {
  let best: MortirPlayer | null = null;
  let bestDist = state.config.shoveRange;
  for (const other of state.players) {
    if (!other.alive || other.id === player.id) continue;
    const d = Math.hypot(other.x - player.x, other.z - player.z);
    if (d <= bestDist && Math.abs(other.y - player.y) < 1.3) {
      bestDist = d;
      best = other;
    }
  }
  return best;
}

export function triggerMortirJump(
  state: HujanMortirState,
  playerId: string,
  events: MortirSimEvent[],
): void {
  if (state.roundPhase !== 'playing' || state.finished) return;
  const player = state.players.find((p) => p.id === playerId);
  if (!player || !player.alive) return;

  if (player.grounded || player.coyoteTimer > 0) {
    player.vy = state.config.jumpVelocity;
    player.grounded = false;
    player.coyoteTimer = 0;
    player.jumpBufferTimer = 0;
    player.expression = 'jump';
    events.push({ type: 'jump', playerId: player.id });
  } else {
    player.jumpBufferTimer = state.config.jumpBufferSec;
  }
}

export function triggerMortirShoveOrDash(
  state: HujanMortirState,
  playerId: string,
  events: MortirSimEvent[],
): void {
  if (state.roundPhase !== 'playing' || state.finished) return;
  const player = state.players.find((p) => p.id === playerId);
  if (!player || !player.alive || player.actionCooldown > 0) return;

  const target = findShoveTarget(state, player);
  if (target) {
    const dx = target.x - player.x;
    const dz = target.z - player.z;
    const dist = Math.max(0.1, Math.hypot(dx, dz));
    const nx = dx / dist;
    const nz = dz / dist;
    target.vx = nx * state.config.shoveImpulse;
    target.vz = nz * state.config.shoveImpulse;
    target.vy = Math.max(target.vy, state.config.shoveUpImpulse);
    target.grounded = false;
    target.lastShovedBy = player.id;
    target.lastShovedTimer = state.config.shoveAssistWindowSec;
    target.expression = 'panic';
    setBubble(target, '😱 EH JANGAN DORONG!', 1.2);

    player.actionCooldown = state.config.actionCooldownSec;
    player.expression = 'shove';
    setBubble(player, '💥 MINGGIR!', 1.0);
    addBurst(state, 'shove', target.x, target.y + 0.7, target.z, 1.0, '#FFD23F', 0.35);
    events.push({ type: 'shove', playerId: player.id, targetId: target.id });
    return;
  }

  // Open space -> evasive Dash!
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
  player.actionCooldown = state.config.actionCooldownSec;
  events.push({ type: 'dash', playerId: player.id });
}

function spawnMortarAt(
  state: HujanMortirState,
  x: number,
  z: number,
  radius: number,
  warningSec: number,
  sniperTargetId: string | null = null,
): void {
  const clampedX = Math.max(-state.arena.halfWidth + 1.1, Math.min(state.arena.halfWidth - 1.1, x));
  const clampedZ = Math.max(-state.arena.halfDepth + 1.1, Math.min(state.arena.halfDepth - 1.1, z));
  if (!isPointInsideMortirArena(state.arena, clampedX, clampedZ)) return;

  const side = Math.floor(state.rng() * 4);
  const startX =
    side === 0 ? -state.arena.halfWidth - 2.5 : side === 1 ? state.arena.halfWidth + 2.5 : clampedX;
  const startZ =
    side === 2 ? -state.arena.halfDepth - 2.5 : side === 3 ? state.arena.halfDepth + 2.5 : clampedZ;

  state.nextId += 1;
  state.mortars.push({
    id: state.nextId,
    x: clampedX,
    z: clampedZ,
    startX,
    startZ,
    radius,
    warningTotal: warningSec,
    warningLeft: warningSec,
    sniperTargetId,
  });
}

function spawnMortarSalvo(state: HujanMortirState, events: MortirSimEvent[]): void {
  const { arena, wave } = state;
  const warningSec = Math.max(0.95, 1.48 - (wave - 1) * 0.14);
  const baseRadius = wave >= 4 ? 2.15 : 1.95;

  const patterns: Array<'scatter' | 'sniper' | 'cross' | 'carpet' | 'ring'> =
    arena.id === 'kapal'
      ? ['carpet', 'scatter', 'sniper', 'carpet']
      : arena.id === 'stasiun'
        ? ['sniper', 'ring', 'cross', 'sniper']
        : ['scatter', 'sniper', 'cross', 'ring', 'carpet'];

  const pattern = patterns[Math.floor(state.rng() * patterns.length)] ?? 'scatter';
  const alivePlayers = state.players.filter((p) => p.alive);

  if (pattern === 'scatter') {
    const count = 2 + wave;
    for (let i = 0; i < count; i += 1) {
      const rx = (state.rng() * 2 - 1) * (arena.halfWidth - 1.5);
      const rz = (state.rng() * 2 - 1) * (arena.halfDepth - 1.5);
      spawnMortarAt(state, rx, rz, baseRadius, warningSec + i * 0.08);
    }
  } else if (pattern === 'sniper') {
    const targets = alivePlayers.slice(0, Math.min(alivePlayers.length, 1 + Math.floor(wave / 2)));
    for (const t of targets) {
      spawnMortarAt(state, t.x, t.z, baseRadius * 0.96, warningSec + 0.12, t.id);
    }
    // Add 1 random extra shell
    spawnMortarAt(
      state,
      (state.rng() * 2 - 1) * (arena.halfWidth - 2),
      (state.rng() * 2 - 1) * (arena.halfDepth - 2),
      baseRadius,
      warningSec,
    );
  } else if (pattern === 'cross') {
    const cx = (state.rng() - 0.5) * 3.5;
    const cz = (state.rng() - 0.5) * 2.5;
    const offsets: ReadonlyArray<readonly [number, number]> = [
      [0, 0],
      [-3.1, 0],
      [3.1, 0],
      [0, -2.8],
      [0, 2.8],
    ];
    for (let i = 0; i < offsets.length; i += 1) {
      const [ox, oz] = offsets[i]!;
      spawnMortarAt(state, cx + ox, cz + oz, baseRadius * 0.92, warningSec + i * 0.06);
    }
  } else if (pattern === 'carpet') {
    const horizontal = state.rng() < 0.5;
    const count = 4 + (wave >= 3 ? 1 : 0);
    if (horizontal) {
      const z = (state.rng() * 2 - 1) * (arena.halfDepth - 2.2);
      for (let i = 0; i < count; i += 1) {
        const x = -arena.halfWidth + 2.2 + (i / Math.max(1, count - 1)) * (arena.halfWidth * 2 - 4.4);
        spawnMortarAt(state, x, z, baseRadius * 0.92, warningSec + i * 0.15);
      }
    } else {
      const x = (state.rng() * 2 - 1) * (arena.halfWidth - 2.4);
      for (let i = 0; i < count; i += 1) {
        const z = -arena.halfDepth + 1.8 + (i / Math.max(1, count - 1)) * (arena.halfDepth * 2 - 3.6);
        spawnMortarAt(state, x, z, baseRadius * 0.92, warningSec + i * 0.15);
      }
    }
  } else {
    // Ring closure around center or random focal point
    const count = 4 + (wave >= 3 ? 2 : 0);
    const ringR = 4.2;
    const baseAngle = state.rng() * Math.PI * 2;
    for (let i = 0; i < count; i += 1) {
      const ang = baseAngle + (i / count) * Math.PI * 2;
      spawnMortarAt(
        state,
        Math.cos(ang) * ringR,
        Math.sin(ang) * ringR * 0.8,
        baseRadius * 0.92,
        warningSec + 0.06 * i,
      );
    }
  }

  events.push({ type: 'whistle' });
}

function applyPlayerDamage(
  state: HujanMortirState,
  player: MortirPlayer,
  source: 'mortar' | 'laser' | 'ball' | 'lava' | 'fall',
  knockX: number,
  knockZ: number,
  events: MortirSimEvent[],
): void {
  if (!player.alive) return;
  if (source !== 'fall' && player.invulnTimer > 0) return;

  // Helmet blocks 1 non-fall hit!
  if (source !== 'fall' && player.hasHelmet) {
    player.hasHelmet = false;
    player.invulnTimer = 0.85;
    player.vx += knockX * 0.45;
    player.vz += knockZ * 0.45;
    setBubble(player, '🛡️ HELM TANGKIS!', 1.4);
    addBurst(state, 'helmet', player.x, player.y + 0.9, player.z, 1.1, '#4CC9F0', 0.45);
    events.push({ type: 'hit', playerId: player.id, source, blockedByHelmet: true });
    return;
  }

  player.hitsTaken += 1;
  player.invulnTimer = state.config.invulnAfterHitSec;
  player.expression = 'hit';

  // Credit Sabotage Assist if recently shoved by a rival!
  if (player.lastShovedBy && player.lastShovedTimer > 0 && player.lastShovedBy !== player.id) {
    const shover = state.players.find((p) => p.id === player.lastShovedBy);
    if (shover) {
      shover.sabotageAssists += 1;
      shover.score += 75;
      state.totalSabotages += 1;
      setBubble(shover, '😈 SABOTASE! +75', 1.65);
      events.push({ type: 'sabotage', shoverId: shover.id, victimId: player.id });
    }
    player.lastShovedBy = null;
    player.lastShovedTimer = 0;
  }

  if (state.mode === 'bertahan') {
    if (source === 'fall') {
      player.hearts = 0;
      player.alive = false;
      setBubble(player, '🌊 NYEBUR!', 1.8);
      addBurst(state, 'fall', player.x, 0.2, player.z, 1.4, '#38BDF8', 0.55);
    } else {
      player.hearts = Math.max(0, player.hearts - 1);
      player.vx = knockX;
      player.vz = knockZ;
      player.vy = 7.4;
      player.grounded = false;
      if (player.hearts <= 0) {
        player.alive = false;
        setBubble(player, '💥 K.O.!!', 1.8);
      } else {
        setBubble(player, `💢 ADUH! ❤️${player.hearts}`, 1.35);
      }
    }
  } else {
    // Skor 75 Detik: never eliminated, lose points + knockback/respawn
    player.score = Math.max(0, player.score - 45);
    if (source === 'fall') {
      addBurst(state, 'fall', player.x, 0.2, player.z, 1.4, '#38BDF8', 0.55);
      player.x = (state.rng() - 0.5) * 3.5;
      player.z = (state.rng() - 0.5) * 2.5;
      player.y = 2.8;
      player.vx = 0;
      player.vy = 0;
      player.vz = 0;
      player.grounded = false;
      setBubble(player, '🌊 JATUH! -45', 1.3);
    } else {
      player.vx = knockX;
      player.vz = knockZ;
      player.vy = 6.8;
      player.grounded = false;
      setBubble(player, '💥 KENA! -45', 1.25);
    }
  }

  events.push({ type: 'hit', playerId: player.id, source, blockedByHelmet: false });
}

function pointToSegmentDist(
  px: number,
  pz: number,
  ax: number,
  az: number,
  bx: number,
  bz: number,
): number {
  const dx = bx - ax;
  const dz = bz - az;
  const lenSq = dx * dx + dz * dz;
  if (lenSq < 1e-6) return Math.hypot(px - ax, pz - az);
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / lenSq));
  return Math.hypot(px - (ax + t * dx), pz - (az + t * dz));
}

export function stepHujanMortir(
  state: HujanMortirState,
  dt: number,
  events: MortirSimEvent[],
): void {
  if (state.finished) return;

  state.cameraShake = Math.max(0, state.cameraShake - dt * 2.0);
  if (state.waveBannerTimer > 0) {
    state.waveBannerTimer = Math.max(0, state.waveBannerTimer - dt);
  }
  for (const b of state.bursts) b.age += dt;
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
        resetRound(state);
      }
    }
    return;
  }

  state.elapsed += dt;
  state.roundElapsed += dt;
  state.timeRemaining = Math.max(0, state.timeRemaining - dt);

  // Wave progression (every ~16s)
  const nextWave = Math.min(4, 1 + Math.floor(state.roundElapsed / 16));
  if (nextWave > state.wave) {
    state.wave = nextWave;
    state.maxWaveReached = Math.max(state.maxWaveReached, nextWave);
    state.waveBanner =
      nextWave === 2
        ? '🔥 GELOMBANG 2 · MAKIN DERAS!'
        : nextWave === 3
          ? '⚡ GELOMBANG 3 · ZONA BAHAYA!'
          : '☠️ GELOMBANG 4 · HUJAN BADAI FEVER!';
    state.waveBannerTimer = 2.4;
    if (state.arena.hasLaser && nextWave >= state.arena.laserStartWave) {
      state.laserActive = true;
    }
    if (state.arena.hasLaser && nextWave >= state.arena.dualLaserFromWave) {
      state.laserDual = true;
    }
    events.push({ type: 'wave_up', wave: nextWave });
  }

  // Spawn mortar salvos
  state.salvoCooldown -= dt;
  if (state.salvoCooldown <= 0) {
    spawnMortarSalvo(state, events);
    state.salvoCooldown = Math.max(1.25, 2.55 - (state.wave - 1) * 0.38);
  }

  // Spawn rolling iron cannonballs (Kapal Induk Badai)
  if (state.arena.hasRollingBalls) {
    state.ballCooldown -= dt;
    if (state.ballCooldown <= 0) {
      const fromLeft = state.rng() < 0.5;
      const z = (state.rng() * 2 - 1) * (state.arena.halfDepth - 1.5);
      const speed = 6.2 + state.wave * 1.1;
      state.nextId += 1;
      state.rollingBalls.push({
        id: state.nextId,
        x: fromLeft ? -state.arena.halfWidth - 1.2 : state.arena.halfWidth + 1.2,
        z,
        vx: fromLeft ? speed : -speed,
        vz: 0,
        radius: 0.72,
        spinAngle: 0,
      });
      state.ballCooldown = Math.max(2.1, 4.0 - state.wave * 0.45);
    }
  }

  // Spawn tactical pickups (Helmet / Kopi)
  state.pickupCooldown -= dt;
  if (state.pickupCooldown <= 0 && state.pickups.length < 2) {
    const px = (state.rng() * 2 - 1) * (state.arena.halfWidth - 2.4);
    const pz = (state.rng() * 2 - 1) * (state.arena.halfDepth - 2.2);
    if (isPointInsideMortirArena(state.arena, px, pz)) {
      state.nextId += 1;
      state.pickups.push({
        id: state.nextId,
        kind: state.rng() < 0.55 ? 'helmet' : 'kopi',
        x: px,
        z: pz,
        lifeLeft: 11,
      });
    }
    state.pickupCooldown = 9.5;
  }

  // Update sweeping laser
  if (state.laserActive) {
    const speedMag = 0.82 + (state.wave - 1) * 0.24;
    state.laserReverseTimer -= dt;
    if (state.laserReverseTimer <= 0) {
      state.laserSpeed = -Math.sign(state.laserSpeed || 1) * speedMag;
      state.laserReverseTimer = 9 + state.rng() * 5;
    } else {
      state.laserSpeed = Math.sign(state.laserSpeed || 1) * speedMag;
    }
    state.laserAngle += state.laserSpeed * dt;
  }

  // Update lava craters
  for (const cr of state.craters) {
    cr.lifeLeft -= dt;
  }
  state.craters = state.craters.filter((cr) => cr.lifeLeft > 0);

  // Update pickups
  for (const pk of state.pickups) {
    pk.lifeLeft -= dt;
  }
  state.pickups = state.pickups.filter((pk) => pk.lifeLeft > 0);

  // Update rolling cannonballs
  for (const ball of state.rollingBalls) {
    ball.x += ball.vx * dt;
    ball.z += ball.vz * dt;
    ball.spinAngle += (ball.vx * dt) / ball.radius;
  }
  state.rollingBalls = state.rollingBalls.filter(
    (b) => Math.abs(b.x) <= state.arena.halfWidth + 2.5,
  );

  // Update players
  const { arena, config } = state;
  const effectiveGravity = config.gravity * arena.gravityScale;
  const beamLen = Math.max(arena.halfWidth, arena.halfDepth) + 1.0;

  for (const p of state.players) {
    if (p.bubbleTimer > 0) {
      p.bubbleTimer = Math.max(0, p.bubbleTimer - dt);
      if (p.bubbleTimer <= 0) p.bubbleText = '';
    }
    if (!p.alive) continue;

    p.survivalSec += dt;
    p.score += dt * (state.mode === 'skor' ? 9 : 7);

    p.actionCooldown = Math.max(0, p.actionCooldown - dt);
    p.invulnTimer = Math.max(0, p.invulnTimer - dt);
    p.kopiTimer = Math.max(0, p.kopiTimer - dt);
    p.lastShovedTimer = Math.max(0, p.lastShovedTimer - dt);
    if (p.lastShovedTimer <= 0) p.lastShovedBy = null;
    p.laserJumpCooldown = Math.max(0, p.laserJumpCooldown - dt);
    p.coyoteTimer = p.grounded ? config.coyoteTimeSec : Math.max(0, p.coyoteTimer - dt);
    p.jumpBufferTimer = Math.max(0, p.jumpBufferTimer - dt);

    if (p.dashTimer > 0) {
      p.dashTimer = Math.max(0, p.dashTimer - dt);
    } else {
      const speedCap = config.moveSpeed * (p.kopiTimer > 0 ? config.kopiSpeedMultiplier : 1);
      const targetVx = p.stickX * speedCap;
      const targetVz = -p.stickY * speedCap;
      const accel = (p.grounded ? config.groundAccel : config.groundAccel * config.airControlFactor) * dt;
      if (Math.hypot(p.stickX, p.stickY) > 0.08) {
        const mag = Math.hypot(p.stickX, -p.stickY);
        p.facingX = p.stickX / mag;
        p.facingZ = -p.stickY / mag;
        p.vx += (targetVx - p.vx) * Math.min(1, (accel / Math.max(1, speedCap)) * 1.4);
        p.vz += (targetVz - p.vz) * Math.min(1, (accel / Math.max(1, speedCap)) * 1.4);
      } else {
        const damp = Math.exp(-config.groundFriction * (p.grounded ? 1 : 0.28) * dt);
        p.vx *= damp;
        p.vz *= damp;
      }
    }

    // Subtle stormy deck wind on Kapal Induk Badai
    if (arena.windForceX !== 0) {
      p.vx += arena.windForceX * Math.sin(state.elapsed * 0.85) * dt * 2.2;
    }

    p.vy -= effectiveGravity * dt;
    p.x += p.vx * dt;
    p.z += p.vz * dt;
    p.y += p.vy * dt;

    // Ground & edge void
    const overArena = isPointInsideMortirArena(arena, p.x, p.z);
    if (overArena && p.y <= 0) {
      p.y = 0;
      p.vy = 0;
      p.grounded = true;
      if (p.jumpBufferTimer > 0) {
        p.vy = config.jumpVelocity;
        p.grounded = false;
        p.jumpBufferTimer = 0;
        events.push({ type: 'jump', playerId: p.id });
      }
    } else if (!overArena && arena.hasEdgeVoid && p.y <= -0.45) {
      applyPlayerDamage(state, p, 'fall', 0, 0, events);
      continue;
    } else if (p.y > 0) {
      p.grounded = false;
    }

    // Wall clamp on closed arenas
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

    // Crate collisions
    for (const crate of state.crates) {
      if (!crate.intact) continue;
      const half = crate.size * 0.5 + config.playerRadius;
      const dx = p.x - crate.x;
      const dz = p.z - crate.z;
      if (Math.abs(dx) < half && Math.abs(dz) < half && p.y < crate.size) {
        if (Math.abs(dx) > Math.abs(dz)) {
          p.x = crate.x + Math.sign(dx || 1) * half;
          p.vx *= -0.25;
        } else {
          p.z = crate.z + Math.sign(dz || 1) * half;
          p.vz *= -0.25;
        }
      }
    }

    // Pickup collection
    for (let i = state.pickups.length - 1; i >= 0; i -= 1) {
      const pk = state.pickups[i]!;
      if (Math.hypot(p.x - pk.x, p.z - pk.z) <= 1.05 && p.y < 1.5) {
        state.pickups.splice(i, 1);
        if (pk.kind === 'helmet') {
          p.hasHelmet = true;
          p.score += 30;
          setBubble(p, '🛡️ HELM BAJA!', 1.35);
        } else {
          p.kopiTimer = config.kopiDurationSec;
          p.score += 30;
          setBubble(p, '⚡ KOPI NGEBUT!', 1.35);
        }
        addBurst(state, 'pickup', pk.x, 0.7, pk.z, 0.9, '#2EC4B6', 0.4);
        events.push({ type: 'pickup', playerId: p.id, kind: pk.kind });
      }
    }

    // Lava crater contact
    if (p.grounded && p.invulnTimer <= 0) {
      for (const cr of state.craters) {
        if (Math.hypot(p.x - cr.x, p.z - cr.z) <= cr.radius * 0.85) {
          const dx = p.x - cr.x;
          const dz = p.z - cr.z;
          const d = Math.max(0.1, Math.hypot(dx, dz));
          applyPlayerDamage(state, p, 'lava', (dx / d) * 8.5, (dz / d) * 8.5, events);
          break;
        }
      }
    }

    // Rolling cannonball collision
    for (const ball of state.rollingBalls) {
      const distXZ = Math.hypot(p.x - ball.x, p.z - ball.z);
      if (distXZ <= ball.radius + config.playerRadius * 0.85 && p.y < 1.05) {
        applyPlayerDamage(state, p, 'ball', ball.vx * 1.15, (p.z - ball.z) * 5.5, events);
        break;
      }
    }

    // Sweeping laser check (beam passes from -beamLen to +beamLen along laserAngle)
    p.laserNear = false;
    if (state.laserActive) {
      const angles = state.laserDual
        ? [state.laserAngle, state.laserAngle + Math.PI * 0.5]
        : [state.laserAngle];
      for (const ang of angles) {
        const ax = -Math.cos(ang) * beamLen;
        const az = -Math.sin(ang) * beamLen;
        const bx = Math.cos(ang) * beamLen;
        const bz = Math.sin(ang) * beamLen;
        const distBeam = pointToSegmentDist(p.x, p.z, ax, az, bx, bz);
        if (distBeam < 2.2) p.laserNear = true;
        if (distBeam < 0.52) {
          if (p.y >= config.laserJumpClearY) {
            if (p.laserJumpCooldown <= 0) {
              p.laserJumpCooldown = 0.85;
              p.laserJumps += 1;
              p.score += 25;
              setBubble(p, '🦘 LOMPAT LASER! +25', 1.15);
              events.push({ type: 'laser_jump', playerId: p.id });
            }
          } else {
            const perpX = -Math.sin(ang) * Math.sign(state.laserSpeed || 1);
            const perpZ = Math.cos(ang) * Math.sign(state.laserSpeed || 1);
            applyPlayerDamage(state, p, 'laser', perpX * 10.5, perpZ * 10.5, events);
          }
        }
      }
    }
  }

  // Player soft separation
  for (let i = 0; i < state.players.length; i += 1) {
    const a = state.players[i]!;
    if (!a.alive) continue;
    for (let j = i + 1; j < state.players.length; j += 1) {
      const b = state.players[j]!;
      if (!b.alive) continue;
      const dx = b.x - a.x;
      const dz = b.z - a.z;
      const dist = Math.hypot(dx, dz);
      const minSep = config.playerRadius * 1.9;
      if (Math.abs(a.y - b.y) < 1.1 && dist < minSep && dist > 0.001) {
        const push = (minSep - dist) * 0.5;
        const nx = dx / dist;
        const nz = dz / dist;
        a.x -= nx * push;
        a.z -= nz * push;
        b.x += nx * push;
        b.z += nz * push;
      }
    }
  }

  // Update incoming mortars & detonate when warningLeft <= 0
  for (const p of state.players) p.inDangerZone = false;

  const remainingMortars: IncomingMortar[] = [];
  for (const m of state.mortars) {
    m.warningLeft -= dt;

    // Sniper mortar gently tracks its target during the first 45% of warning, then locks!
    if (m.sniperTargetId && m.warningLeft > m.warningTotal * 0.55) {
      const t = state.players.find((p) => p.id === m.sniperTargetId && p.alive);
      if (t) {
        m.x += (t.x - m.x) * Math.min(1, dt * 3.8);
        m.z += (t.z - m.z) * Math.min(1, dt * 3.8);
      }
    }

    if (m.warningLeft > 0) {
      remainingMortars.push(m);
      for (const p of state.players) {
        if (!p.alive) continue;
        if (Math.hypot(p.x - m.x, p.z - m.z) <= m.radius + config.playerRadius * 0.5) {
          p.inDangerZone = true;
        }
      }
      continue;
    }

    // DETONATE MORTAR!
    state.totalMortarsDetonated += 1;
    state.cameraShake = Math.min(0.8, state.cameraShake + 0.32);
    addBurst(state, 'mortar', m.x, 0.2, m.z, m.radius, '#FF5722', 0.65);
    events.push({ type: 'mortar_boom', x: m.x, z: m.z });

    // Smash nearby wooden crates
    for (const crate of state.crates) {
      if (!crate.intact) continue;
      if (Math.hypot(crate.x - m.x, crate.z - m.z) <= m.radius + crate.size * 0.6) {
        crate.intact = false;
        addBurst(state, 'crate', crate.x, 0.6, crate.z, 1.0, '#D97706', 0.45);
      }
    }

    // Leave temporary lava crater on Kawah Gunung Berapi
    if (arena.hasLavaCraters) {
      state.nextId += 1;
      state.craters.push({
        id: state.nextId,
        x: m.x,
        z: m.z,
        radius: m.radius * 0.68,
        lifeLeft: 6.5,
        lifeTotal: 6.5,
      });
      if (state.craters.length > 6) {
        state.craters.shift();
      }
    }

    // Hit / close-call evaluation
    for (const p of state.players) {
      if (!p.alive) continue;
      const dx = p.x - m.x;
      const dz = p.z - m.z;
      const dist = Math.hypot(dx, dz);
      if (dist <= m.radius + config.playerRadius * 0.45 && p.y < 2.2) {
        const d = Math.max(0.1, dist);
        const knock = 11.8;
        applyPlayerDamage(state, p, 'mortar', (dx / d) * knock, (dz / d) * knock, events);
      } else if (dist <= m.radius + config.closeCallMargin && p.invulnTimer <= 0) {
        p.closeCalls += 1;
        p.score += 35;
        state.totalCloseCalls += 1;
        setBubble(p, '😱 NYARIS! +35', 1.15);
        events.push({ type: 'close_call', playerId: p.id });
      }
    }
  }
  state.mortars = remainingMortars;

  // Update character expressions
  for (const p of state.players) {
    if (!p.alive) continue;
    if (p.invulnTimer > config.invulnAfterHitSec - 0.45) {
      p.expression = 'hit';
    } else if (p.inDangerZone) {
      p.expression = 'panic';
    } else if (!p.grounded) {
      p.expression = 'jump';
    } else if (p.actionCooldown > config.actionCooldownSec - 0.25) {
      p.expression = 'shove';
    } else {
      p.expression = 'happy';
    }
  }

  // End-of-round / End-of-match checks
  if (state.mode === 'skor') {
    if (state.timeRemaining <= 0) {
      state.roundPhase = 'finished';
      state.finished = true;
      for (const p of state.players) p.expression = 'victory';
    }
    return;
  }

  const survivors = state.players.filter((p) => p.alive);
  if (survivors.length <= 1 || state.timeRemaining <= 0) {
    const winner =
      survivors.length === 1
        ? survivors[0]!
        : [...survivors].sort((a, b) => b.hearts - a.hearts || b.score - a.score)[0] ?? null;
    if (winner) {
      winner.score += 200;
      winner.roundsWon += 1;
      winner.expression = 'victory';
      setBubble(winner, '🏆 PENYINTAS! +200', 2.2);
    }
    state.mortars = [];
    state.rollingBalls = [];
    state.roundPhase = 'intermission';
    state.intermissionTimer = state.config.roundIntermissionSec;
    state.intermissionBanner = winner
      ? `🏆 ${winner.name} Bertahan di Babak ${state.round}!`
      : `☄️ Babak ${state.round} Seri!`;
    events.push({
      type: 'round_win',
      winnerId: winner?.id ?? null,
      round: state.round,
      totalRounds: state.totalRounds,
    });
  }
}

export function getMortirPrimaryMode(
  state: HujanMortirState,
  playerId: string,
): 'jump' | 'air' {
  const player = state.players.find((p) => p.id === playerId);
  if (!player) return 'jump';
  return player.grounded || player.coyoteTimer > 0 ? 'jump' : 'air';
}

export function getMortirSecondaryMode(
  state: HujanMortirState,
  playerId: string,
): 'shove' | 'dash' | 'cooldown' {
  const player = state.players.find((p) => p.id === playerId);
  if (!player || !player.alive || player.actionCooldown > 0) return 'cooldown';
  return findShoveTarget(state, player) ? 'shove' : 'dash';
}

export function computeMortirResults(state: HujanMortirState): GameResult[] {
  const sorted = [...state.players].sort(
    (a, b) =>
      Math.round(b.score) - Math.round(a.score) ||
      b.roundsWon - a.roundsWon ||
      b.sabotageAssists - a.sabotageAssists ||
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

export function buildMortirSummary(state: HujanMortirState): MortirMatchSummary {
  const awards: MortirAwardEntry[] = [];

  const saboteur = [...state.players].sort((a, b) => b.sabotageAssists - a.sabotageAssists)[0];
  if (saboteur && saboteur.sabotageAssists > 0) {
    awards.push({
      title: 'Raja Sabotase',
      emoji: '😈',
      playerName: saboteur.name,
      detail: `${saboteur.sabotageAssists}x dorong teman masuk ledakan`,
    });
  }

  const reflexGod = [...state.players].sort(
    (a, b) => b.closeCalls + b.laserJumps - (a.closeCalls + a.laserJumps),
  )[0];
  if (reflexGod && reflexGod.closeCalls + reflexGod.laserJumps > 0) {
    awards.push({
      title: 'Refleks Dewa',
      emoji: '⚡',
      playerName: reflexGod.name,
      detail: `${reflexGod.closeCalls}x nyaris kena · ${reflexGod.laserJumps}x lompat laser`,
    });
  }

  const tankiest = [...state.players].sort((a, b) => a.hitsTaken - b.hitsTaken)[0];
  if (tankiest) {
    awards.push({
      title: 'Kebal Peluru',
      emoji: '🛡️',
      playerName: tankiest.name,
      detail:
        tankiest.hitsTaken === 0
          ? 'Tanpa goresan sepanjang pertandingan!'
          : `Hanya kena ${tankiest.hitsTaken}x hantaman`,
    });
  }

  const magnet = [...state.players].sort((a, b) => b.hitsTaken - a.hitsTaken)[0];
  if (magnet && magnet.hitsTaken > 0) {
    awards.push({
      title: 'Magnet Mortir',
      emoji: '☄️',
      playerName: magnet.name,
      detail: `Kena ${magnet.hitsTaken}x ledakan & rintangan`,
    });
  }

  return {
    mode: state.mode,
    arenaName: state.arena.name,
    arenaEmoji: state.arena.emoji,
    maxWaveReached: state.maxWaveReached,
    totalMortarsDetonated: state.totalMortarsDetonated,
    totalCloseCalls: state.totalCloseCalls,
    totalSabotages: state.totalSabotages,
    awards: awards.slice(0, 4),
  };
}
