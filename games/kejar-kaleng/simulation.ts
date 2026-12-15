import type { GameResult, PlayerPublic } from '@ramean/shared';
import { createSeededRng } from '../_shared/prng';
import {
  KEJAR_KALENG_CONFIG,
  type KejarKalengConfig,
  type KejarModeId,
  type KejarStageId,
} from './config';
import {
  getKejarStage,
  type KejarCanPickupSpec,
  type KejarObstacleSpec,
  type KejarStageDef,
} from './levels';

export const FIXED_DT = 1 / 60;

export type KejarExpression = 'happy' | 'focus' | 'panic' | 'slide' | 'bonk' | 'victory';
export type KejarPrimaryMode = 'jump' | 'dive' | 'air';
export type KejarSecondaryMode = 'fizz' | 'slide' | 'tackle' | 'cooldown';

export interface KejarObstacleRuntime extends KejarObstacleSpec {
  currentX: number;
  broken: boolean;
  crushed: boolean;
  steamActive: boolean;
  steamWarning: boolean;
}

export interface KejarPickupRuntime extends KejarCanPickupSpec {
  collected: boolean;
  collectedBy: string | null;
}

export interface KejarPlayerState {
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
  stickX: number;
  stickY: number;
  grounded: boolean;
  alive: boolean;
  finished: boolean;
  finishRank: number;
  finishTimeMs: number | null;
  coyoteTimer: number;
  jumpBufferTimer: number;
  diveUsed: boolean;
  diveTimer: number;
  slideTimer: number;
  slideCooldown: number;
  fizz: number;
  fizzBoostTimer: number;
  speedPadTimer: number;
  stumbleTimer: number;
  flattenTimer: number;
  invulnTimer: number;
  lastCheckpointIdx: number;
  lastCheckpointZ: number;
  score: number;
  cansCollected: number;
  goldenCans: number;
  slidesDone: number;
  cleanSlides: number;
  cratesSmashed: number;
  tackleCount: number;
  flattenCount: number;
  diveCount: number;
  fizzBoostCount: number;
  expression: KejarExpression;
  speech: string;
  speechTimer: number;
  clearedObsIds: Set<string>;
  tackleHitCooldowns: Map<string, number>;
  runCycle: number;
}

export interface KejarAwardEntry {
  emoji: string;
  title: string;
  playerName: string;
  color: string;
  detail: string;
}

export interface KejarMatchSummary {
  stageName: string;
  stageEmoji: string;
  mode: KejarModeId;
  modeLabel: string;
  finishersCount: number;
  totalPlayers: number;
  awards: KejarAwardEntry[];
}

export type KejarSimEvent =
  | { type: 'jump'; playerId: string }
  | { type: 'dive'; playerId: string }
  | { type: 'slide'; playerId: string }
  | { type: 'can_collect'; playerId: string; x: number; y: number; z: number; golden: boolean }
  | { type: 'fizz_boost'; playerId: string; x: number; z: number }
  | { type: 'crate_smash'; playerId: string; x: number; z: number }
  | { type: 'bounce'; playerId: string; x: number; z: number }
  | { type: 'boost_pad'; playerId: string }
  | { type: 'tackle'; attackerId: string; targetId: string; x: number; z: number }
  | { type: 'stumble'; playerId: string; x: number; z: number }
  | { type: 'flatten'; playerId: string; x: number; z: number; eliminated: boolean }
  | { type: 'can_crush'; x: number; z: number }
  | { type: 'checkpoint'; playerId: string; index: number }
  | { type: 'player_finish'; playerId: string; rank: number }
  | { type: 'race_over' };

export interface KejarKalengState {
  stage: KejarStageDef;
  mode: KejarModeId;
  config: KejarKalengConfig;
  seed: number;
  elapsed: number;
  firstFinishElapsed: number | null;
  finished: boolean;
  finishCount: number;
  canZ: number;
  canSpeed: number;
  canAngle: number;
  canPanic: boolean;
  cameraShake: number;
  announcement: string;
  announcementTimer: number;
  players: KejarPlayerState[];
  obstacles: KejarObstacleRuntime[];
  pickups: KejarPickupRuntime[];
}

export interface CreateKejarOptions {
  stageId: KejarStageId;
  mode: KejarModeId;
  seed: number;
  config?: KejarKalengConfig;
}

const FINISH_BONUSES = [320, 240, 180, 135, 100, 75, 55, 40];

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

export function createKejarKalengState(
  players: PlayerPublic[],
  options: CreateKejarOptions,
): KejarKalengState {
  const config = options.config ?? KEJAR_KALENG_CONFIG;
  const stage = getKejarStage(options.stageId);
  const rng = createSeededRng(options.seed);
  const count = Math.max(1, players.length);

  const spread = Math.min(config.roadHalfWidth - 1.1, Math.max(1.8, (count - 1) * 0.95));
  const simPlayers: KejarPlayerState[] = players.map((p, idx) => {
    const t = count === 1 ? 0.5 : idx / (count - 1);
    const startX = (t - 0.5) * 2 * spread;
    // Slight stagger in Z so players don't stack identically
    const startZ = 2.0 + (idx % 2) * 1.1 + (rng.next() - 0.5) * 0.2;
    return {
      id: p.id,
      name: p.name,
      avatar: p.avatar,
      color: p.color,
      x: startX,
      y: 0,
      z: startZ,
      vx: 0,
      vy: 0,
      vz: config.baseRunSpeed * 0.6,
      stickX: 0,
      stickY: 0,
      grounded: true,
      alive: true,
      finished: false,
      finishRank: 0,
      finishTimeMs: null,
      coyoteTimer: config.coyoteTimeSec,
      jumpBufferTimer: 0,
      diveUsed: false,
      diveTimer: 0,
      slideTimer: 0,
      slideCooldown: 0,
      fizz: 0,
      fizzBoostTimer: 0,
      speedPadTimer: 0,
      stumbleTimer: 0,
      flattenTimer: 0,
      invulnTimer: 0,
      lastCheckpointIdx: -1,
      lastCheckpointZ: 2.0,
      score: 0,
      cansCollected: 0,
      goldenCans: 0,
      slidesDone: 0,
      cleanSlides: 0,
      cratesSmashed: 0,
      tackleCount: 0,
      flattenCount: 0,
      diveCount: 0,
      fizzBoostCount: 0,
      expression: 'happy',
      speech: '',
      speechTimer: 0,
      clearedObsIds: new Set<string>(),
      tackleHitCooldowns: new Map<string, number>(),
      runCycle: idx * 0.8,
    };
  });

  const obstacles: KejarObstacleRuntime[] = stage.obstacles.map((o) => ({
    ...o,
    currentX: o.x,
    broken: false,
    crushed: false,
    steamActive: false,
    steamWarning: false,
  }));

  const pickups: KejarPickupRuntime[] = stage.pickups.map((c) => ({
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
    canZ: config.canStartOffsetZ,
    canSpeed: config.canBaseSpeed,
    canAngle: 0,
    canPanic: false,
    cameraShake: 0,
    announcement: `${stage.emoji} ${stage.name.toUpperCase()}! LARI!!`,
    announcementTimer: 2.2,
    players: simPlayers,
    obstacles,
    pickups,
  };
}

export function setKejarPlayerStick(
  state: KejarKalengState,
  playerId: string,
  x: number,
  y: number,
): void {
  const p = state.players.find((pl) => pl.id === playerId);
  if (!p) return;
  p.stickX = clamp(Number.isFinite(x) ? x : 0, -1, 1);
  p.stickY = clamp(Number.isFinite(y) ? y : 0, -1, 1);
}

function setSpeech(p: KejarPlayerState, text: string, duration = 1.25): void {
  p.speech = text;
  p.speechTimer = duration;
}

export function triggerKejarJumpOrDive(
  state: KejarKalengState,
  playerId: string,
  events: KejarSimEvent[] = [],
): boolean {
  const p = state.players.find((pl) => pl.id === playerId);
  if (!p || !p.alive || p.finished || p.flattenTimer > 0) return false;

  const cfg = state.config;
  if (p.grounded || p.coyoteTimer > 0) {
    p.vy = cfg.jumpVelocity;
    p.grounded = false;
    p.coyoteTimer = 0;
    p.jumpBufferTimer = 0;
    p.slideTimer = 0;
    p.diveUsed = false;
    events.push({ type: 'jump', playerId: p.id });
    return true;
  }

  if (!p.diveUsed) {
    p.diveUsed = true;
    p.diveTimer = 0.36;
    p.vy = Math.max(p.vy, cfg.diveUpVelocity);
    p.vz += cfg.diveForwardBoost;
    p.diveCount += 1;
    setSpeech(p, 'TERJANG!', 0.85);
    events.push({ type: 'dive', playerId: p.id });
    return true;
  }

  p.jumpBufferTimer = cfg.jumpBufferSec;
  return false;
}

export function triggerKejarSlideOrFizz(
  state: KejarKalengState,
  playerId: string,
  events: KejarSimEvent[] = [],
): boolean {
  const p = state.players.find((pl) => pl.id === playerId);
  if (!p || !p.alive || p.finished || p.flattenTimer > 0) return false;

  const cfg = state.config;

  // Priority 1: Full Soda Fizz Turbo!
  if (p.fizz >= 100 && p.fizzBoostTimer <= 0) {
    p.fizz = 0;
    p.fizzBoostTimer = cfg.fizzBoostDurationSec;
    p.stumbleTimer = 0;
    p.fizzBoostCount += 1;
    p.score += 35;
    state.cameraShake = Math.max(state.cameraShake, 0.25);
    setSpeech(p, '⚡ FIZZ TURBO!!', 1.4);
    events.push({ type: 'fizz_boost', playerId: p.id, x: p.x, z: p.z });
    return true;
  }

  // Priority 2: Pepsiman Low Slide (can also cancel jump slightly near ground)
  if (p.slideCooldown <= 0 && p.slideTimer <= 0 && p.y <= 0.45) {
    p.slideTimer = cfg.slideDurationSec;
    p.slideCooldown = cfg.slideCooldownSec;
    p.vz += cfg.slideSpeedBoost;
    p.slidesDone += 1;
    setSpeech(p, 'SLIDE!', 0.75);
    events.push({ type: 'slide', playerId: p.id });
    return true;
  }

  return false;
}

export function getKejarPrimaryMode(state: KejarKalengState, playerId: string): KejarPrimaryMode {
  const p = state.players.find((pl) => pl.id === playerId);
  if (!p || !p.alive || p.finished) return 'jump';
  if (p.grounded || p.coyoteTimer > 0) return 'jump';
  if (!p.diveUsed) return 'dive';
  return 'air';
}

export function getKejarSecondaryMode(
  state: KejarKalengState,
  playerId: string,
): KejarSecondaryMode {
  const p = state.players.find((pl) => pl.id === playerId);
  if (!p || !p.alive || p.finished) return 'slide';
  if (p.fizz >= 100 && p.fizzBoostTimer <= 0) return 'fizz';
  if (p.slideCooldown > 0 && p.slideTimer <= 0) return 'cooldown';
  const nearRival = state.players.some(
    (other) =>
      other.id !== p.id &&
      other.alive &&
      !other.finished &&
      Math.hypot(other.x - p.x, other.z - p.z) <= state.config.slideTackleRadius + 0.9,
  );
  if (nearRival) return 'tackle';
  return 'slide';
}

export function getKejarPlayerProgressPct(state: KejarKalengState, p: KejarPlayerState): number {
  return Math.round(clamp((p.z / state.stage.courseLength) * 100, 0, 100));
}

function isOverGap(state: KejarKalengState, x: number, z: number): boolean {
  for (const obs of state.obstacles) {
    if (obs.kind !== 'gap') continue;
    if (Math.abs(x - obs.currentX) <= obs.width * 0.5 - 0.12 && Math.abs(z - obs.z) <= obs.depth * 0.5 - 0.12) {
      return true;
    }
  }
  return false;
}

function respawnPlayerAheadOfCan(
  state: KejarKalengState,
  p: KejarPlayerState,
  penalty: number,
): void {
  const safeZ = clamp(
    Math.max(p.lastCheckpointZ, state.canZ + 8.6),
    2,
    state.stage.courseLength - 8,
  );
  // Nudge away from any gap at safeZ
  let spawnX = clamp(p.x, -3.2, 3.2);
  if (isOverGap(state, spawnX, safeZ)) {
    spawnX = 0;
  }
  p.x = spawnX;
  p.y = 0.6;
  p.z = safeZ;
  p.vx = 0;
  p.vy = 4.2;
  p.vz = state.config.baseRunSpeed * 0.85;
  p.grounded = false;
  p.diveUsed = false;
  p.slideTimer = 0;
  p.stumbleTimer = 0;
  p.invulnTimer = state.config.invulnAfterRespawnSec;
  p.score = Math.max(0, p.score - penalty);
}

export function stepKejarKaleng(
  state: KejarKalengState,
  dt: number,
  events: KejarSimEvent[] = [],
): void {
  if (state.finished) return;
  const cfg = state.config;

  state.elapsed += dt;
  if (state.announcementTimer > 0) {
    state.announcementTimer = Math.max(0, state.announcementTimer - dt);
  }
  if (state.cameraShake > 0) {
    state.cameraShake = Math.max(0, state.cameraShake - dt * 1.9);
  }

  // 1. Update dynamic obstacles (moving bars, snowballs, steam vents)
  for (const obs of state.obstacles) {
    if (obs.broken || obs.crushed) continue;
    if (obs.kind === 'moving_bar' || obs.kind === 'snowball') {
      const amp = obs.moveAmp ?? 3.0;
      const spd = obs.moveSpeed ?? 2.2;
      const phase = obs.movePhase ?? 0;
      obs.currentX = obs.x + Math.sin(state.elapsed * spd + phase) * amp;
    } else if (obs.kind === 'steam_vent') {
      const cycle = obs.cycleSec ?? 3.0;
      const t = ((state.elapsed + (obs.cycleOffset ?? 0)) % cycle) / cycle;
      obs.steamActive = t < 0.42;
      obs.steamWarning = t >= 0.82 || (t >= 0.42 && t < 0.5);
    }
  }

  // 2. Update Giant Rolling Soda Can!
  const activeRunners = state.players.filter((p) => p.alive && !p.finished);
  let trailZ = state.stage.courseLength;
  let leadZ = 0;
  for (const p of activeRunners) {
    if (p.z < trailZ) trailZ = p.z;
    if (p.z > leadZ) leadZ = p.z;
  }

  const rampFactor = clamp(state.elapsed / 38, 0, 1);
  let targetCanSpeed =
    cfg.canBaseSpeed + (cfg.canMaxSpeed - cfg.canBaseSpeed) * rampFactor * 0.62;

  if (state.firstFinishElapsed !== null) {
    state.canPanic = true;
    targetCanSpeed += cfg.canPanicSpeedBonus;
  }

  if (activeRunners.length > 0) {
    const gapToTrail = trailZ - state.canZ;
    const gapToLead = leadZ - state.canZ;
    if (gapToTrail > 22) {
      targetCanSpeed += 3.4;
    } else if (gapToTrail > 15) {
      targetCanSpeed += 1.4;
    } else if (gapToLead < 6.5 && !state.canPanic) {
      targetCanSpeed = Math.min(targetCanSpeed, cfg.baseRunSpeed * 0.94);
    }
  }

  state.canSpeed += (targetCanSpeed - state.canSpeed) * Math.min(1, dt * 3.0);
  state.canZ = Math.min(state.stage.courseLength + 6, state.canZ + state.canSpeed * dt);
  state.canAngle += (state.canSpeed * dt) / cfg.canRadius;

  // Can crushes obstacles it rolls over
  for (const obs of state.obstacles) {
    if (obs.crushed || obs.broken) continue;
    if (obs.kind === 'gap' || obs.kind === 'boost_pad' || obs.kind === 'conveyor' || obs.kind === 'spring_pad') {
      continue;
    }
    if (obs.z <= state.canZ + 2.1) {
      obs.crushed = true;
      events.push({ type: 'can_crush', x: obs.currentX, z: obs.z });
    }
  }

  // 3. Update every player
  const maxX = cfg.roadHalfWidth - cfg.playerRadius;

  for (const p of state.players) {
    if (p.speechTimer > 0) {
      p.speechTimer = Math.max(0, p.speechTimer - dt);
      if (p.speechTimer === 0) p.speech = '';
    }

    if (!p.alive) continue;

    if (p.finished) {
      // Victory coasting past finish line
      p.vz = Math.max(0, p.vz - 14 * dt);
      p.z = Math.min(state.stage.courseLength + 9, p.z + p.vz * dt);
      p.y = Math.max(0, p.y - 12 * dt);
      p.expression = 'victory';
      continue;
    }

    // Decrement timers
    p.coyoteTimer = Math.max(0, p.coyoteTimer - dt);
    p.jumpBufferTimer = Math.max(0, p.jumpBufferTimer - dt);
    p.diveTimer = Math.max(0, p.diveTimer - dt);
    p.slideTimer = Math.max(0, p.slideTimer - dt);
    p.slideCooldown = Math.max(0, p.slideCooldown - dt);
    p.fizzBoostTimer = Math.max(0, p.fizzBoostTimer - dt);
    p.speedPadTimer = Math.max(0, p.speedPadTimer - dt);
    p.stumbleTimer = Math.max(0, p.stumbleTimer - dt);
    p.invulnTimer = Math.max(0, p.invulnTimer - dt);

    for (const [otherId, cd] of p.tackleHitCooldowns.entries()) {
      const next = cd - dt;
      if (next <= 0) p.tackleHitCooldowns.delete(otherId);
      else p.tackleHitCooldowns.set(otherId, next);
    }

    // Flattened state (pancake recovery in balap mode)
    if (p.flattenTimer > 0) {
      p.flattenTimer = Math.max(0, p.flattenTimer - dt);
      p.expression = 'bonk';
      if (p.flattenTimer === 0 && state.mode === 'balap') {
        respawnPlayerAheadOfCan(state, p, 0);
        setSpeech(p, 'BANGKIT!!', 1.0);
      }
      continue;
    }

    // Horizontal strafe steering (screen left/right)
    const controlMult = p.grounded ? 1 : cfg.airControlFactor;
    const frictionMult = state.stage.friction;
    const desiredVx = p.stickX * cfg.strafeSpeed * (p.fizzBoostTimer > 0 ? 1.15 : 1);
    const accelRate = cfg.groundAccel * frictionMult * controlMult;
    p.vx += (desiredVx - p.vx) * Math.min(1, accelRate * dt * 0.28);

    // Auto-run downhill speed + stick Y tuck/brake + boosts
    let targetVz = cfg.baseRunSpeed;
    if (p.stickY > 0.25) {
      targetVz *= cfg.tuckSpeedMultiplier;
    } else if (p.stickY < -0.58) {
      targetVz *= cfg.brakeSpeedMultiplier;
    }
    if (p.slideTimer > 0) targetVz += cfg.slideSpeedBoost * 0.65;
    if (p.speedPadTimer > 0) targetVz *= 1.32;
    if (p.fizzBoostTimer > 0) targetVz *= cfg.fizzBoostSpeedMult;
    if (p.stumbleTimer > 0) targetVz *= 0.42;

    p.vz += (targetVz - p.vz) * Math.min(1, dt * 6.5);

    // Apply motion
    p.x = clamp(p.x + p.vx * dt, -maxX, maxX);
    p.z += p.vz * dt;
    p.runCycle += p.vz * dt * 1.15;

    // Vertical gravity & gap floor check
    const overGap = isOverGap(state, p.x, p.z);
    if (!p.grounded || overGap) {
      p.grounded = false;
      p.vy -= cfg.gravity * dt;
      p.y += p.vy * dt;
    }

    if (!overGap && p.y <= 0 && p.vy <= 0) {
      p.y = 0;
      p.vy = 0;
      p.grounded = true;
      p.diveUsed = false;
      p.coyoteTimer = cfg.coyoteTimeSec;
      if (p.jumpBufferTimer > 0) {
        triggerKejarJumpOrDive(state, p.id, events);
      }
    }

    // Fell into a gap!
    if (p.y < -2.7) {
      p.flattenCount += 1;
      if (state.mode === 'bertahan') {
        p.alive = false;
        p.expression = 'bonk';
        setSpeech(p, 'JATUH!!', 2.0);
        events.push({ type: 'flatten', playerId: p.id, x: p.x, z: p.z, eliminated: true });
        continue;
      } else {
        setSpeech(p, 'KECEBUR!', 1.2);
        events.push({ type: 'stumble', playerId: p.id, x: p.x, z: p.z });
        respawnPlayerAheadOfCan(state, p, 30);
      }
    }

    // 4. Obstacle collisions & triggers
    const playerHeight = p.slideTimer > 0 ? 0.62 : 1.48;
    const pRadius = cfg.playerRadius;

    for (const obs of state.obstacles) {
      if (obs.broken || obs.crushed || obs.kind === 'gap') continue;
      const dx = Math.abs(p.x - obs.currentX);
      const dz = Math.abs(p.z - obs.z);
      const hitX = dx < obs.width * 0.5 + pRadius * 0.82;
      const hitZ = dz < obs.depth * 0.5 + pRadius * 0.82;

      if (!hitX || !hitZ) {
        // Award stylish dodge/slide bonus when cleanly clearing a hazard!
        if (
          !p.clearedObsIds.has(obs.id) &&
          p.z > obs.z + obs.depth * 0.5 + 0.6 &&
          p.z < obs.z + obs.depth * 0.5 + 3.2
        ) {
          if (obs.kind === 'high_bar' && (p.slideTimer > 0 || p.slideCooldown > cfg.slideCooldownSec - 0.5)) {
            p.clearedObsIds.add(obs.id);
            p.cleanSlides += 1;
            p.score += 20;
          } else if (obs.kind === 'low_hurdle' && p.y > 0.35) {
            p.clearedObsIds.add(obs.id);
            p.score += 12;
          }
        }
        continue;
      }

      if (obs.kind === 'spring_pad') {
        if (p.y <= 0.7) {
          p.vy = cfg.springBounceVelocity;
          p.vz += cfg.springForwardBoost;
          p.grounded = false;
          p.diveUsed = false;
          p.slideTimer = 0;
          if (!p.clearedObsIds.has(obs.id)) {
            p.clearedObsIds.add(obs.id);
            p.score += 20;
          }
          setSpeech(p, 'BOING!!', 0.9);
          events.push({ type: 'bounce', playerId: p.id, x: p.x, z: p.z });
        }
        continue;
      }

      if (obs.kind === 'boost_pad') {
        if (p.y <= 0.4 && p.speedPadTimer < 0.7) {
          p.speedPadTimer = 1.15;
          if (!p.clearedObsIds.has(obs.id)) {
            p.clearedObsIds.add(obs.id);
            p.score += 15;
          }
          events.push({ type: 'boost_pad', playerId: p.id });
        }
        continue;
      }

      if (obs.kind === 'conveyor') {
        if (p.grounded) {
          const dir = obs.pushDir ?? 1;
          p.vx += dir * 18.5 * dt;
        }
        continue;
      }

      if (obs.kind === 'steam_vent') {
        if (obs.steamActive && p.y < 2.2 && p.invulnTimer <= 0 && p.fizzBoostTimer <= 0) {
          p.vy = Math.max(p.vy, 9.8);
          p.vz *= 0.45;
          p.grounded = false;
          p.stumbleTimer = 0.55;
          p.invulnTimer = 0.65;
          setSpeech(p, 'PANAS!!', 0.9);
          events.push({ type: 'stumble', playerId: p.id, x: p.x, z: p.z });
        }
        continue;
      }

      if (obs.kind === 'crate_wall') {
        if (p.y >= obs.height - 0.18) continue;
        if (p.fizzBoostTimer > 0) {
          obs.broken = true;
          p.cratesSmashed += 1;
          p.score += 45;
          state.cameraShake = Math.max(state.cameraShake, 0.22);
          setSpeech(p, 'DOBRAK! +45', 0.9);
          events.push({ type: 'crate_smash', playerId: p.id, x: obs.currentX, z: obs.z });
          continue;
        }
        if (p.invulnTimer <= 0) {
          obs.broken = true;
          p.vz = Math.min(p.vz, 3.2);
          p.stumbleTimer = cfg.stumbleDurationSec;
          p.invulnTimer = 0.55;
          setSpeech(p, 'ADUH!', 0.8);
          events.push({ type: 'crate_smash', playerId: p.id, x: obs.currentX, z: obs.z });
          events.push({ type: 'stumble', playerId: p.id, x: p.x, z: p.z });
        }
        continue;
      }

      if (obs.kind === 'high_bar') {
        const clearance = obs.clearanceY ?? 1.08;
        const headY = p.y + playerHeight;
        const clearsBelow = headY <= clearance + 0.05;
        const clearsAbove = p.y >= obs.height - 0.1;
        if (!clearsBelow && !clearsAbove && p.invulnTimer <= 0 && p.fizzBoostTimer <= 0) {
          p.vz = Math.min(p.vz, 3.0);
          p.stumbleTimer = cfg.stumbleDurationSec;
          p.invulnTimer = 0.65;
          setSpeech(p, 'JEDUG!!', 0.85);
          events.push({ type: 'stumble', playerId: p.id, x: p.x, z: p.z });
        }
        continue;
      }

      if (obs.kind === 'low_hurdle' || obs.kind === 'moving_bar' || obs.kind === 'snowball') {
        if (p.y >= obs.height - 0.16) continue;
        if (p.invulnTimer <= 0 && p.fizzBoostTimer <= 0) {
          p.vz = Math.min(p.vz, 3.2);
          p.vx += (p.x >= obs.currentX ? 1 : -1) * 4.5;
          p.stumbleTimer = cfg.stumbleDurationSec;
          p.invulnTimer = 0.65;
          setSpeech(p, obs.kind === 'snowball' ? 'DINGIN!!' : 'KESANDUNG!', 0.85);
          events.push({ type: 'stumble', playerId: p.id, x: p.x, z: p.z });
        }
        continue;
      }

      if (obs.kind === 'tall_block') {
        if (p.y >= obs.height - 0.2) continue;
        // Push out horizontally if hitting from the side, else stumble from front
        const overlapX = obs.width * 0.5 + pRadius - dx;
        const overlapZ = obs.depth * 0.5 + pRadius - dz;
        if (overlapX < overlapZ) {
          p.x += (p.x >= obs.currentX ? 1 : -1) * overlapX;
          p.vx = 0;
        } else {
          p.z = Math.min(p.z, obs.z - obs.depth * 0.5 - pRadius);
          p.vz = 1.5;
          if (p.invulnTimer <= 0) {
            p.stumbleTimer = 0.45;
            p.invulnTimer = 0.55;
            setSpeech(p, 'MENTOK!', 0.8);
            events.push({ type: 'stumble', playerId: p.id, x: p.x, z: p.z });
          }
        }
      }
    }

    // 5. Collect Soda Can Pickups
    for (const c of state.pickups) {
      if (c.collected) continue;
      const distXZ = Math.hypot(p.x - c.x, p.z - c.z);
      const distY = Math.abs(p.y + playerHeight * 0.45 - c.yOffset);
      if (distXZ <= 1.25 && distY <= 1.35) {
        c.collected = true;
        c.collectedBy = p.id;
        p.cansCollected += 1;
        if (c.golden) p.goldenCans += 1;
        p.score += c.golden ? 50 : 20;
        const fizzGain = c.golden ? cfg.fizzPerCan * 2 : cfg.fizzPerCan;
        const prevFizz = p.fizz;
        p.fizz = Math.min(100, p.fizz + fizzGain);
        if (prevFizz < 100 && p.fizz >= 100) {
          setSpeech(p, '⚡ FIZZ PENUH!', 1.0);
        }
        events.push({
          type: 'can_collect',
          playerId: p.id,
          x: c.x,
          y: c.yOffset,
          z: c.z,
          golden: c.golden,
        });
      }
    }

    // 6. Checkpoints
    for (let ci = 0; ci < state.stage.checkpoints.length; ci += 1) {
      const cpZ = state.stage.checkpoints[ci]!;
      if (ci > p.lastCheckpointIdx && p.z >= cpZ) {
        p.lastCheckpointIdx = ci;
        p.lastCheckpointZ = cpZ;
        p.score += 30;
        setSpeech(p, `CHECKPOINT ${ci + 1}!`, 1.1);
        events.push({ type: 'checkpoint', playerId: p.id, index: ci + 1 });
      }
    }

    // 7. Giant Rolling Can Collision Check!
    if (p.invulnTimer <= 0 && p.z <= state.canZ + cfg.canCrushMarginZ) {
      p.flattenCount += 1;
      p.score = Math.max(0, p.score - 35);
      state.cameraShake = Math.max(state.cameraShake, 0.55);
      if (state.mode === 'bertahan') {
        p.alive = false;
        p.flattenTimer = 99;
        p.expression = 'bonk';
        setSpeech(p, 'GEPENG TOTAL!!', 2.4);
        events.push({ type: 'flatten', playerId: p.id, x: p.x, z: p.z, eliminated: true });
      } else {
        p.flattenTimer = cfg.flattenDurationSec;
        p.expression = 'bonk';
        setSpeech(p, 'GEPENG!!', 1.1);
        events.push({ type: 'flatten', playerId: p.id, x: p.x, z: p.z, eliminated: false });
      }
      continue;
    }

    // 8. Finish Line Check!
    if (p.z >= state.stage.courseLength) {
      p.finished = true;
      state.finishCount += 1;
      p.finishRank = state.finishCount;
      p.finishTimeMs = Math.round(state.elapsed * 1000);
      const bonus = FINISH_BONUSES[p.finishRank - 1] ?? 30;
      p.score += bonus;
      p.expression = 'victory';
      setSpeech(p, p.finishRank === 1 ? '🏆 JUARA 1!!' : `🏁 FINIS #${p.finishRank}!`, 2.5);
      if (state.firstFinishElapsed === null) {
        state.firstFinishElapsed = state.elapsed;
        state.announcement = `🏁 ${p.name.toUpperCase()} FINIS! ${cfg.finishGraceSec} DETIK LAGI!!`;
        state.announcementTimer = 2.6;
      }
      events.push({ type: 'player_finish', playerId: p.id, rank: p.finishRank });
      continue;
    }

    // 9. Update dynamic face expression!
    const distFromCan = p.z - state.canZ;
    if (p.stumbleTimer > 0) {
      p.expression = 'bonk';
    } else if (distFromCan < 10.5) {
      p.expression = 'panic';
      if (p.speechTimer <= 0 && distFromCan < 6.5) {
        setSpeech(p, 'AWAS KALENG!!', 0.9);
      }
    } else if (p.slideTimer > 0) {
      p.expression = 'slide';
    } else if (p.fizzBoostTimer > 0 || p.diveTimer > 0 || p.speedPadTimer > 0) {
      p.expression = 'focus';
    } else {
      p.expression = 'happy';
    }
  }

  // 10. Player-vs-Player Slide Tackle & Fizz Bump
  for (let i = 0; i < state.players.length; i += 1) {
    const a = state.players[i]!;
    if (!a.alive || a.finished || a.flattenTimer > 0) continue;
    for (let j = i + 1; j < state.players.length; j += 1) {
      const b = state.players[j]!;
      if (!b.alive || b.finished || b.flattenTimer > 0) continue;
      const dx = b.x - a.x;
      const dz = b.z - a.z;
      const dist = Math.hypot(dx, dz);
      const minDist = cfg.playerRadius * 2.05;

      // Check aggressive slide/fizz tackle
      const aAggressive = a.slideTimer > 0 || a.fizzBoostTimer > 0;
      const bAggressive = b.slideTimer > 0 || b.fizzBoostTimer > 0;

      if (dist <= cfg.slideTackleRadius && aAggressive && !bAggressive && !a.tackleHitCooldowns.has(b.id)) {
        const dir = dx >= 0 ? 1 : -1;
        b.vx += dir * 9.2;
        b.vz *= 0.72;
        b.stumbleTimer = 0.42;
        a.tackleHitCooldowns.set(b.id, 1.1);
        a.tackleCount += 1;
        a.score += 25;
        setSpeech(b, 'DISIKUT!!', 0.85);
        events.push({ type: 'tackle', attackerId: a.id, targetId: b.id, x: b.x, z: b.z });
      } else if (dist <= cfg.slideTackleRadius && bAggressive && !aAggressive && !b.tackleHitCooldowns.has(a.id)) {
        const dir = dx <= 0 ? 1 : -1;
        a.vx += dir * 9.2;
        a.vz *= 0.72;
        a.stumbleTimer = 0.42;
        b.tackleHitCooldowns.set(a.id, 1.1);
        b.tackleCount += 1;
        b.score += 25;
        setSpeech(a, 'DISIKUT!!', 0.85);
        events.push({ type: 'tackle', attackerId: b.id, targetId: a.id, x: a.x, z: a.z });
      } else if (dist > 0.001 && dist < minDist) {
        // Soft body separation so runners don't overlap completely
        const push = (minDist - dist) * 0.5;
        const nx = dx / dist;
        a.x = clamp(a.x - nx * push, -maxX, maxX);
        b.x = clamp(b.x + nx * push, -maxX, maxX);
      }
    }
  }

  // 11. Check Race End Conditions
  const remainingActive = state.players.filter((p) => p.alive && !p.finished);
  const graceExpired =
    state.firstFinishElapsed !== null &&
    state.elapsed - state.firstFinishElapsed >= cfg.finishGraceSec;
  const maxTimeExpired = state.elapsed >= cfg.maxRaceDurationSec;
  const survivalSingleLeft =
    state.mode === 'bertahan' &&
    state.players.length > 1 &&
    state.players.filter((p) => p.alive).length <= 1;

  if (remainingActive.length === 0 || graceExpired || maxTimeExpired || survivalSingleLeft) {
    // Award progress score for non-finishers based on distance covered
    for (const p of state.players) {
      if (!p.finished) {
        p.score += Math.round(clamp((p.z / state.stage.courseLength) * 140, 0, 140));
      }
    }
    state.finished = true;
    events.push({ type: 'race_over' });
  }
}

export function computeKejarResults(state: KejarKalengState): GameResult[] {
  const sorted = [...state.players].sort((a, b) => {
    // Finishers always outrank non-finishers in order of finishRank
    if (a.finished && b.finished) {
      if (a.finishRank !== b.finishRank) return a.finishRank - b.finishRank;
      return b.score - a.score;
    }
    if (a.finished !== b.finished) return a.finished ? -1 : 1;
    // In survival mode, alive outranks eliminated
    if (a.alive !== b.alive) return a.alive ? -1 : 1;
    // Otherwise higher score, then further distance
    if (b.score !== a.score) return b.score - a.score;
    return b.z - a.z;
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

export function buildKejarSummary(state: KejarKalengState): KejarMatchSummary {
  const awards: KejarAwardEntry[] = [];
  const results = computeKejarResults(state);
  const winner = state.players.find((p) => p.id === results[0]?.playerId);

  if (winner) {
    const timeText = winner.finishTimeMs
      ? `Finis dalam ${(winner.finishTimeMs / 1000).toFixed(1)} dtk`
      : `Lari sejauh ${Math.round(winner.z)}m`;
    awards.push({
      emoji: '🏆',
      title: 'Raja Turunan',
      playerName: winner.name,
      color: winner.color,
      detail: timeText,
    });
  }

  const topCans = [...state.players].sort((a, b) => b.cansCollected - a.cansCollected)[0];
  if (topCans && topCans.cansCollected > 0) {
    awards.push({
      emoji: '🥤',
      title: 'Kolektor Soda',
      playerName: topCans.name,
      color: topCans.color,
      detail: `${topCans.cansCollected} kaleng (${topCans.fizzBoostCount}× Fizz Turbo)`,
    });
  }

  const topSlide = [...state.players].sort(
    (a, b) => b.cleanSlides * 2 + b.slidesDone - (a.cleanSlides * 2 + a.slidesDone),
  )[0];
  if (topSlide && topSlide.slidesDone > 0) {
    awards.push({
      emoji: '🛝',
      title: 'Master Slide',
      playerName: topSlide.name,
      color: topSlide.color,
      detail: `${topSlide.slidesDone}× slide (${topSlide.tackleCount}× tekel lawan)`,
    });
  }

  const topSmash = [...state.players].sort((a, b) => b.cratesSmashed - a.cratesSmashed)[0];
  if (topSmash && topSmash.cratesSmashed > 0) {
    awards.push({
      emoji: '💥',
      title: 'Pendobrak Kardus',
      playerName: topSmash.name,
      color: topSmash.color,
      detail: `${topSmash.cratesSmashed} tumpukan hancur`,
    });
  }

  const topFlat = [...state.players].sort((a, b) => b.flattenCount - a.flattenCount)[0];
  if (topFlat && topFlat.flattenCount > 0) {
    awards.push({
      emoji: '🥞',
      title: 'Korban Gepeng',
      playerName: topFlat.name,
      color: topFlat.color,
      detail: `${topFlat.flattenCount}× tergilas kaleng raksasa`,
    });
  }

  return {
    stageName: state.stage.name,
    stageEmoji: state.stage.emoji,
    mode: state.mode,
    modeLabel: state.mode === 'balap' ? 'Balap Turun Bukit' : 'Lari Tanpa Ampun',
    finishersCount: state.players.filter((p) => p.finished).length,
    totalPlayers: state.players.length,
    awards: awards.slice(0, 4),
  };
}
