import type { AvatarId, GameResult, PlayerPublic } from '@ramean/shared';
import { createSeededRng, type SeededRng } from '../_shared/prng';
import {
  LAMPU_MERAH_CONFIG,
  type LampuMerahConfig,
  type LampuModeId,
  type LampuStageId,
} from './config';
import { getLampuStage, type LampuStageDef } from './levels';

export const FIXED_DT = 1 / 60;

export type LightPhase = 'green' | 'yellow' | 'fakeout' | 'red';
export type LampuExpression = 'happy' | 'focus' | 'freeze' | 'panic' | 'bonk' | 'victory';
export type LampuPrimaryMode = 'sprint' | 'freeze';

export interface LampuPlayerState {
  id: string;
  name: string;
  avatar: AvatarId;
  color: string;
  x: number;
  y: number;
  z: number;
  vx: number;
  vz: number;
  facingX: number;
  facingZ: number;
  stickX: number;
  stickY: number;
  checkpointIndex: number;
  checkpointX: number;
  checkpointZ: number;
  lives: number;
  alive: boolean;
  finished: boolean;
  finishOrder: number;
  finishTimeSec: number | null;
  sprintTimer: number;
  sprintCooldown: number;
  freezeLockTimer: number;
  shoveCooldown: number;
  shoveAnimTimer: number;
  zapStunTimer: number;
  invulnTimer: number;
  inCover: boolean;
  lastShovedBy: string | null;
  lastShovedAt: number;
  walkCycle: number;
  score: number;
  caughtCount: number;
  shoveKills: number;
  clutchFreezes: number;
  coinsCollected: number;
  expression: LampuExpression;
  speechText: string;
  speechTimer: number;
}

export interface LampuCoverState {
  id: string;
  x: number;
  z: number;
  width: number;
  height: number;
  depth: number;
  colorHex: string;
  blinkPeriodSec?: number;
  blinkOffsetSec?: number;
  solid: boolean;
}

export interface LampuRollerState {
  id: string;
  x: number;
  z: number;
  minX: number;
  maxX: number;
  speed: number;
  radius: number;
  phaseOffset: number;
  colorHex: string;
  rotZ: number;
}

export interface LampuCoinState {
  id: string;
  x: number;
  z: number;
  golden: boolean;
  collected: boolean;
}

export interface ActiveLaserZap {
  targetX: number;
  targetZ: number;
  timer: number;
}

export type LampuSimEvent =
  | { type: 'light_change'; phase: LightPhase }
  | { type: 'sprint'; playerId: string; x: number; z: number }
  | { type: 'freeze_clutch'; playerId: string; saved: boolean; x: number; z: number }
  | { type: 'shove'; attackerId: string; targetId: string | null; x: number; z: number }
  | { type: 'zapped'; playerId: string; shoverId: string | null; eliminated: boolean; x: number; z: number }
  | { type: 'roller_hit'; playerId: string; x: number; z: number }
  | { type: 'checkpoint'; playerId: string; index: number; x: number; z: number }
  | { type: 'coin'; playerId: string; golden: boolean; x: number; z: number }
  | { type: 'finish'; playerId: string; place: number; x: number; z: number };

export interface LampuAwardEntry {
  emoji: string;
  title: string;
  playerName: string;
  detail: string;
}

export interface LampuMatchSummary {
  stageName: string;
  stageEmoji: string;
  watcherName: string;
  mode: LampuModeId;
  modeLabel: string;
  finishersCount: number;
  totalPlayers: number;
  totalZaps: number;
  fakeoutsTriggered: number;
  awards: LampuAwardEntry[];
}

export interface LampuMerahState {
  stage: LampuStageDef;
  mode: LampuModeId;
  config: LampuMerahConfig;
  prng: SeededRng;
  elapsed: number;
  timeLeftSec: number;
  finishGraceLeftSec: number | null;
  finished: boolean;
  lightPhase: LightPhase;
  lightTimer: number;
  lightElapsedInPhase: number;
  /** 0 = facing away (-Z), 0.5 = half-turn fakeout, 1 = facing players (+Z) */
  watcherTurn: number;
  windDir: number;
  windActive: boolean;
  players: LampuPlayerState[];
  covers: LampuCoverState[];
  rollers: LampuRollerState[];
  coins: LampuCoinState[];
  activeZaps: ActiveLaserZap[];
  finishersCount: number;
  totalZaps: number;
  fakeoutsTriggered: number;
  bannerText: string;
  bannerTimer: number;
  shakeIntensity: number;
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function setSpeech(p: LampuPlayerState, text: string, duration = 1.6): void {
  p.speechText = text;
  p.speechTimer = duration;
}

export function getLampuPlayerProgressPct(state: LampuMerahState, player: LampuPlayerState): number {
  const totalDist = state.stage.startZ - state.stage.finishZ;
  if (totalDist <= 0) return 0;
  return clamp(Math.round(((state.stage.startZ - player.z) / totalDist) * 100), 0, 100);
}

export function getLampuPrimaryMode(state: LampuMerahState): LampuPrimaryMode {
  return state.lightPhase === 'red' || state.lightPhase === 'yellow' ? 'freeze' : 'sprint';
}

export function createLampuMerahState(
  playersPublic: PlayerPublic[],
  options: {
    stageId?: LampuStageId;
    mode?: LampuModeId;
    seed?: number;
    config?: Partial<LampuMerahConfig>;
  } = {},
): LampuMerahState {
  const stage = getLampuStage(options.stageId ?? 'taman');
  const mode: LampuModeId = options.mode ?? 'balap';
  const config: LampuMerahConfig = { ...LAMPU_MERAH_CONFIG, ...options.config };
  const prng = createSeededRng(options.seed ?? 20261218);

  const count = Math.max(1, playersPublic.length);
  const spread = Math.min(12.5, (count - 1) * 2.1);

  const players: LampuPlayerState[] = playersPublic.map((p, idx) => {
    const startX = count === 1 ? 0 : -spread * 0.5 + (spread * idx) / (count - 1);
    return {
      id: p.id,
      name: p.name,
      avatar: p.avatar,
      color: p.color,
      x: startX,
      y: 0,
      z: stage.startZ,
      vx: 0,
      vz: 0,
      facingX: 0,
      facingZ: -1,
      stickX: 0,
      stickY: 0,
      checkpointIndex: 0,
      checkpointX: startX,
      checkpointZ: stage.startZ,
      lives: config.livesInElimination,
      alive: true,
      finished: false,
      finishOrder: 0,
      finishTimeSec: null,
      sprintTimer: 0,
      sprintCooldown: 0,
      freezeLockTimer: 0,
      shoveCooldown: 0,
      shoveAnimTimer: 0,
      zapStunTimer: 0,
      invulnTimer: 0,
      inCover: false,
      lastShovedBy: null,
      lastShovedAt: -99,
      walkCycle: 0,
      score: 0,
      caughtCount: 0,
      shoveKills: 0,
      clutchFreezes: 0,
      coinsCollected: 0,
      expression: 'happy',
      speechText: 'SIAP LARI!',
      speechTimer: 1.8,
    };
  });

  const covers: LampuCoverState[] = stage.covers.map((c) => ({ ...c, solid: true }));
  const rollers: LampuRollerState[] = stage.rollers.map((r) => ({
    ...r,
    x: (r.minX + r.maxX) * 0.5,
    rotZ: 0,
  }));
  const coins: LampuCoinState[] = stage.coins.map((c) => ({
    id: c.id,
    x: c.x,
    z: c.z,
    golden: Boolean(c.golden),
    collected: false,
  }));

  return {
    stage,
    mode,
    config,
    prng,
    elapsed: 0,
    timeLeftSec: config.maxMatchSec,
    finishGraceLeftSec: null,
    finished: false,
    lightPhase: 'green',
    lightTimer: 3.1,
    lightElapsedInPhase: 0,
    watcherTurn: 0,
    windDir: 1,
    windActive: false,
    players,
    covers,
    rollers,
    coins,
    activeZaps: [],
    finishersCount: 0,
    totalZaps: 0,
    fakeoutsTriggered: 0,
    bannerText: '🟢 LAMPU HIJAU! LARI KE GARIS FINIS!',
    bannerTimer: 2.2,
    shakeIntensity: 0,
  };
}

export function setLampuPlayerStick(
  state: LampuMerahState,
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
  } else if (mag < 0.08) {
    p.stickX = 0;
    p.stickY = 0;
  } else {
    p.stickX = x;
    p.stickY = y;
  }
}

export function triggerLampuSprintOrFreeze(
  state: LampuMerahState,
  playerId: string,
  events: LampuSimEvent[],
): void {
  if (state.finished) return;
  const p = state.players.find((pl) => pl.id === playerId);
  if (!p || !p.alive || p.finished || p.zapStunTimer > 0) return;

  if (state.lightPhase === 'red' || state.lightPhase === 'yellow') {
    // Clutch statue lock brake! Kills skid inertia instantly!
    const wasSlidingFast = Math.hypot(p.vx, p.vz) > state.config.moveDetectThreshold * 0.9;
    p.vx = 0;
    p.vz = 0;
    p.sprintTimer = 0;
    p.freezeLockTimer = 0.55;
    p.expression = 'freeze';
    if (wasSlidingFast) {
      p.clutchFreezes += 1;
      p.score += 15;
      setSpeech(p, '🧊 REM PATUNG!!', 1.25);
    } else {
      setSpeech(p, '🧊 PATUNG!', 1.0);
    }
    events.push({
      type: 'freeze_clutch',
      playerId: p.id,
      saved: wasSlidingFast,
      x: p.x,
      z: p.z,
    });
    return;
  }

  // Green or Fakeout -> Sprint Dash burst!
  if (p.sprintCooldown <= 0) {
    p.sprintTimer = state.config.sprintDurationSec;
    p.sprintCooldown = state.config.sprintCooldownSec;
    const dirX = Math.hypot(p.stickX, p.stickY) > 0.15 ? p.stickX : 0;
    const dirZ = Math.hypot(p.stickX, p.stickY) > 0.15 ? p.stickY : -1;
    const len = Math.hypot(dirX, dirZ) || 1;
    const burst = state.config.runSpeed * state.config.sprintSpeedMult;
    p.vx = (dirX / len) * burst;
    p.vz = (dirZ / len) * burst;
    p.facingX = dirX / len;
    p.facingZ = dirZ / len;
    setSpeech(p, '⚡ NGEBUT!!', 1.1);
    events.push({ type: 'sprint', playerId: p.id, x: p.x, z: p.z });
  }
}

export function triggerLampuShove(
  state: LampuMerahState,
  playerId: string,
  events: LampuSimEvent[],
): void {
  if (state.finished) return;
  const p = state.players.find((pl) => pl.id === playerId);
  if (!p || !p.alive || p.finished || p.zapStunTimer > 0 || p.shoveCooldown > 0) return;

  p.shoveCooldown = state.config.shoveCooldownSec;
  p.shoveAnimTimer = state.config.shoveDurationSec;

  let bestTarget: LampuPlayerState | null = null;
  let bestDist = state.config.shoveRadius;
  for (const other of state.players) {
    if (other.id === p.id || !other.alive || other.finished || other.invulnTimer > 0) continue;
    const dist = Math.hypot(other.x - p.x, other.z - p.z);
    if (dist < bestDist) {
      bestDist = dist;
      bestTarget = other;
    }
  }

  if (bestTarget) {
    const dx = bestTarget.x - p.x;
    const dz = bestTarget.z - p.z;
    const len = Math.hypot(dx, dz) || 1;
    bestTarget.vx = (dx / len) * state.config.shoveImpulse;
    bestTarget.vz = (dz / len) * state.config.shoveImpulse;
    bestTarget.freezeLockTimer = 0;
    bestTarget.lastShovedBy = p.id;
    bestTarget.lastShovedAt = state.elapsed;
    bestTarget.expression = 'panic';
    setSpeech(p, '💥 SENGGOL!', 1.15);
    setSpeech(bestTarget, 'HEH JANGAN DORONG!', 1.35);
    events.push({
      type: 'shove',
      attackerId: p.id,
      targetId: bestTarget.id,
      x: bestTarget.x,
      z: bestTarget.z,
    });
  } else {
    events.push({ type: 'shove', attackerId: p.id, targetId: null, x: p.x, z: p.z });
  }
}

function isPlayerBehindCover(state: LampuMerahState, player: LampuPlayerState): boolean {
  // Watcher stands at (0, stage.watcherZ). Check if any solid cover stands between player and watcher.
  for (const cov of state.covers) {
    if (!cov.solid) continue;
    // Cover must be closer to watcher than the player (cov.z < player.z) and within shelter distance
    if (cov.z >= player.z || player.z - cov.z > 5.2) continue;
    // Ray from watcher (0, watcherZ) through player (player.x, player.z) evaluated at z = cov.z
    const dzTotal = player.z - state.stage.watcherZ;
    if (dzTotal <= 0.5) continue;
    const t = (cov.z - state.stage.watcherZ) / dzTotal;
    const rayX = player.x * t;
    if (Math.abs(rayX - cov.x) <= cov.width * 0.52) {
      return true;
    }
  }
  return false;
}

function resolveCircleVsBox(
  cx: number,
  cz: number,
  radius: number,
  bx: number,
  bz: number,
  bw: number,
  bd: number,
): { hit: boolean; pushX: number; pushZ: number } {
  const halfW = bw * 0.5;
  const halfD = bd * 0.5;
  const closestX = clamp(cx, bx - halfW, bx + halfW);
  const closestZ = clamp(cz, bz - halfD, bz + halfD);
  const dx = cx - closestX;
  const dz = cz - closestZ;
  const distSq = dx * dx + dz * dz;
  if (distSq >= radius * radius) return { hit: false, pushX: 0, pushZ: 0 };
  const dist = Math.sqrt(distSq);
  if (dist > 0.0001) {
    const overlap = radius - dist;
    return { hit: true, pushX: (dx / dist) * overlap, pushZ: (dz / dist) * overlap };
  }
  const signZ = cz >= bz ? 1 : -1;
  return { hit: true, pushX: 0, pushZ: signZ * (halfD + radius) };
}

function advanceLightPhase(state: LampuMerahState, events: LampuSimEvent[]): void {
  const progressFactor = clamp(state.elapsed / state.config.maxMatchSec, 0, 1);

  if (state.lightPhase === 'green') {
    state.lightPhase = 'yellow';
    state.lightTimer = 0.78 - progressFactor * 0.16;
    state.lightElapsedInPhase = 0;
    state.bannerText = '🟡 AWAS!! PENJAGA MAU NENGOK...';
    state.bannerTimer = 1.0;
    events.push({ type: 'light_change', phase: 'yellow' });
    return;
  }

  if (state.lightPhase === 'yellow') {
    // Chance for hilarious half-turn fake-out!
    if (state.elapsed > 4.5 && state.prng.next() < state.stage.fakeoutChance) {
      state.lightPhase = 'fakeout';
      state.lightTimer = 0.85;
      state.lightElapsedInPhase = 0;
      state.fakeoutsTriggered += 1;
      state.bannerText = '😈 HAHA TIPU-TIPU!! LANJUT LARI!';
      state.bannerTimer = 1.25;
      events.push({ type: 'light_change', phase: 'fakeout' });
      return;
    }
    state.lightPhase = 'red';
    state.lightTimer = 1.7 + state.prng.next() * 1.15;
    state.lightElapsedInPhase = 0;
    state.bannerText = '🔴 LAMPU MERAH!! JANGAN GERAK!!';
    state.bannerTimer = state.lightTimer;
    events.push({ type: 'light_change', phase: 'red' });
    return;
  }

  // From red or fakeout -> back to green!
  state.lightPhase = 'green';
  const baseGreen = 3.5 - progressFactor * 1.1;
  state.lightTimer = Math.max(1.65, baseGreen + (state.prng.next() - 0.35) * 1.4);
  state.lightElapsedInPhase = 0;
  state.bannerText = '🟢 LAMPU HIJAU!! LARI!!';
  state.bannerTimer = 1.4;
  events.push({ type: 'light_change', phase: 'green' });
}

export function stepLampuMerah(
  state: LampuMerahState,
  dt: number,
  events: LampuSimEvent[],
): void {
  if (state.finished) return;

  state.elapsed += dt;
  state.timeLeftSec = Math.max(0, state.config.maxMatchSec - state.elapsed);
  if (state.finishGraceLeftSec !== null) {
    state.finishGraceLeftSec = Math.max(0, state.finishGraceLeftSec - dt);
  }
  if (state.bannerTimer > 0) state.bannerTimer = Math.max(0, state.bannerTimer - dt);
  if (state.shakeIntensity > 0) state.shakeIntensity = Math.max(0, state.shakeIntensity - dt * 3.0);

  // Decay active laser beams
  for (let i = state.activeZaps.length - 1; i >= 0; i--) {
    state.activeZaps[i]!.timer -= dt;
    if (state.activeZaps[i]!.timer <= 0) state.activeZaps.splice(i, 1);
  }

  // 1. Watcher Light State Machine
  state.lightTimer -= dt;
  state.lightElapsedInPhase += dt;
  if (state.lightTimer <= 0) {
    advanceLightPhase(state, events);
  }

  const targetTurn =
    state.lightPhase === 'red'
      ? 1
      : state.lightPhase === 'yellow'
        ? 0.32
        : state.lightPhase === 'fakeout'
          ? 0.52
          : 0;
  state.watcherTurn += (targetTurn - state.watcherTurn) * Math.min(1, 14 * dt);

  // 2. Stage Wind (Ice Rink)
  if (state.stage.windStrength > 0 && state.stage.windPeriodSec > 0) {
    const cycle = (state.elapsed % state.stage.windPeriodSec) / state.stage.windPeriodSec;
    state.windActive = cycle > 0.56 && cycle < 0.9;
    state.windDir = Math.floor(state.elapsed / state.stage.windPeriodSec) % 2 === 0 ? 1 : -1;
  }

  // 3. Holographic Blinking Covers
  for (const cov of state.covers) {
    if (cov.blinkPeriodSec) {
      const cyc = ((state.elapsed + (cov.blinkOffsetSec ?? 0)) % cov.blinkPeriodSec) / cov.blinkPeriodSec;
      cov.solid = cyc < 0.72;
    } else {
      cov.solid = true;
    }
  }

  // 4. Rolling Hazards (Pasar Malam & Ice Snowball)
  for (const r of state.rollers) {
    const span = (r.maxX - r.minX) * 0.5;
    const mid = (r.minX + r.maxX) * 0.5;
    const prevX = r.x;
    r.x = mid + Math.sin(state.elapsed * (r.speed / Math.max(1, span)) + r.phaseOffset) * span;
    r.rotZ -= (r.x - prevX) / Math.max(0.2, r.radius);
  }

  // 5. Update Players
  const effectiveAccel = state.config.groundAccel * (0.45 + state.stage.frictionMult * 0.55);
  const effectiveFriction = state.config.groundFriction * state.stage.frictionMult;

  for (const p of state.players) {
    if (!p.alive || p.finished) {
      if (p.speechTimer > 0) {
        p.speechTimer = Math.max(0, p.speechTimer - dt);
        if (p.speechTimer <= 0) p.speechText = '';
      }
      continue;
    }

    if (p.sprintTimer > 0) p.sprintTimer = Math.max(0, p.sprintTimer - dt);
    if (p.sprintCooldown > 0) p.sprintCooldown = Math.max(0, p.sprintCooldown - dt);
    if (p.freezeLockTimer > 0) p.freezeLockTimer = Math.max(0, p.freezeLockTimer - dt);
    if (p.shoveCooldown > 0) p.shoveCooldown = Math.max(0, p.shoveCooldown - dt);
    if (p.shoveAnimTimer > 0) p.shoveAnimTimer = Math.max(0, p.shoveAnimTimer - dt);
    if (p.zapStunTimer > 0) p.zapStunTimer = Math.max(0, p.zapStunTimer - dt);
    if (p.invulnTimer > 0) p.invulnTimer = Math.max(0, p.invulnTimer - dt);
    if (p.speechTimer > 0) {
      p.speechTimer = Math.max(0, p.speechTimer - dt);
      if (p.speechTimer <= 0) p.speechText = '';
    }

    if (p.zapStunTimer > 0) {
      p.vx *= Math.exp(-8 * dt);
      p.vz *= Math.exp(-8 * dt);
    } else if (p.freezeLockTimer > 0 && Math.hypot(p.stickX, p.stickY) < 0.2) {
      // Holding statue lock cleanly stops sliding!
      p.vx *= Math.exp(-26 * dt);
      p.vz *= Math.exp(-26 * dt);
    } else {
      const stickMag = Math.hypot(p.stickX, p.stickY);
      const maxSpd =
        state.config.runSpeed * (p.sprintTimer > 0 ? state.config.sprintSpeedMult : 1);
      if (stickMag > 0.08) {
        const targetVx = p.stickX * maxSpd;
        const targetVz = p.stickY * maxSpd;
        const blend = Math.min(1, effectiveAccel * dt);
        p.vx += (targetVx - p.vx) * blend;
        p.vz += (targetVz - p.vz) * blend;
        p.facingX = p.stickX / stickMag;
        p.facingZ = p.stickY / stickMag;
      } else {
        const damp = Math.exp(-effectiveFriction * dt);
        p.vx *= damp;
        p.vz *= damp;
      }
    }

    // Conveyor strips
    for (const cv of state.stage.conveyors) {
      if (
        Math.abs(p.x - cv.x) <= cv.width * 0.5 &&
        Math.abs(p.z - cv.z) <= cv.depth * 0.5
      ) {
        p.vx += cv.pushX * dt * 4.2;
        p.vz += cv.pushZ * dt * 4.2;
      }
    }

    // Wind gust (Ice Rink)
    p.inCover = isPlayerBehindCover(state, p);
    if (state.windActive && !p.inCover && p.freezeLockTimer <= 0) {
      p.vx += state.windDir * state.stage.windStrength * dt * 1.4;
    }

    p.x += p.vx * dt;
    p.z += p.vz * dt;

    // Course lateral bounds & back bound
    const maxX = state.stage.courseHalfW - state.config.playerRadius;
    p.x = clamp(p.x, -maxX, maxX);
    p.z = clamp(p.z, state.stage.finishZ - 2.2, state.stage.startZ + 1.5);

    // Cover wall collisions
    for (const cov of state.covers) {
      if (!cov.solid) continue;
      const res = resolveCircleVsBox(p.x, p.z, state.config.playerRadius, cov.x, cov.z, cov.width, cov.depth);
      if (res.hit) {
        p.x += res.pushX;
        p.z += res.pushZ;
      }
    }

    // Rolling hazards collision
    for (const r of state.rollers) {
      const dist = Math.hypot(p.x - r.x, p.z - r.z);
      if (dist < r.radius + state.config.playerRadius) {
        const nx = (p.x - r.x) / (dist || 1);
        const nz = (p.z - r.z) / (dist || 1);
        p.vx = nx * 9.5;
        p.vz = nz * 6.5;
        p.x = r.x + nx * (r.radius + state.config.playerRadius + 0.05);
        p.z = r.z + nz * (r.radius + state.config.playerRadius + 0.05);
        p.freezeLockTimer = 0;
        setSpeech(p, 'ADUH KETABRAK!', 1.2);
        events.push({ type: 'roller_hit', playerId: p.id, x: p.x, z: p.z });
      }
    }

    // Recompute cover status after collision resolution
    p.inCover = isPlayerBehindCover(state, p);

    // Checkpoints
    for (let ci = 0; ci < state.stage.checkpointZs.length; ci++) {
      const cpZ = state.stage.checkpointZs[ci]!;
      if (p.checkpointIndex < ci + 1 && p.z <= cpZ) {
        p.checkpointIndex = ci + 1;
        p.checkpointX = clamp(p.x, -maxX + 1, maxX - 1);
        p.checkpointZ = cpZ;
        p.score += 60;
        setSpeech(p, `🚩 CHECKPOINT ${ci + 1}!`, 1.5);
        events.push({ type: 'checkpoint', playerId: p.id, index: ci + 1, x: p.x, z: p.z });
      }
    }

    // Coins
    for (const coin of state.coins) {
      if (coin.collected) continue;
      if (Math.hypot(p.x - coin.x, p.z - coin.z) <= 1.0) {
        coin.collected = true;
        p.coinsCollected += 1;
        p.score += coin.golden ? 50 : 25;
        events.push({ type: 'coin', playerId: p.id, golden: coin.golden, x: coin.x, z: coin.z });
      }
    }

    // RED LIGHT MOTION DETECTION!
    const speed = Math.hypot(p.vx, p.vz);
    if (
      state.lightPhase === 'red' &&
      state.lightElapsedInPhase >= state.config.redGraceSec &&
      p.invulnTimer <= 0 &&
      p.zapStunTimer <= 0 &&
      !p.inCover &&
      speed > state.config.moveDetectThreshold
    ) {
      // CAUGHT MOVING!! ZAP!!
      p.caughtCount += 1;
      state.totalZaps += 1;
      state.shakeIntensity = Math.max(state.shakeIntensity, 0.78);
      state.activeZaps.push({ targetX: p.x, targetZ: p.z, timer: 0.48 });

      let shoverId: string | null = null;
      if (p.lastShovedBy && state.elapsed - p.lastShovedAt <= 2.4) {
        shoverId = p.lastShovedBy;
        const shover = state.players.find((pl) => pl.id === shoverId);
        if (shover) {
          shover.shoveKills += 1;
          shover.score += 45;
          setSpeech(shover, 'HEHE KENA LASER! +45', 1.7);
        }
      }

      let eliminated = false;
      if (state.mode === 'gugur') {
        p.lives = Math.max(0, p.lives - 1);
        if (p.lives <= 0) {
          p.alive = false;
          eliminated = true;
          setSpeech(p, '💀 GUGUR!!', 2.0);
        } else {
          p.x = p.checkpointX;
          p.z = p.checkpointZ;
          p.vx = 0;
          p.vz = 0;
          p.zapStunTimer = state.config.zapStunSec;
          p.invulnTimer = state.config.invulnAfterZapSec;
          setSpeech(p, `⚡ SISA ${p.lives} NYAWA!`, 1.7);
        }
      } else {
        p.score = Math.max(0, p.score - 30);
        p.x = p.checkpointX;
        p.z = p.checkpointZ;
        p.vx = 0;
        p.vz = 0;
        p.zapStunTimer = state.config.zapStunSec;
        p.invulnTimer = state.config.invulnAfterZapSec;
        setSpeech(p, '⚡ KETAHUAN GERAK!!', 1.7);
      }

      p.expression = 'bonk';
      events.push({
        type: 'zapped',
        playerId: p.id,
        shoverId,
        eliminated,
        x: p.x,
        z: p.z,
      });
      continue;
    }

    // Check Finish Line!
    if (p.z <= state.stage.finishZ) {
      p.finished = true;
      state.finishersCount += 1;
      p.finishOrder = state.finishersCount;
      p.finishTimeSec = state.elapsed;
      p.vx = 0;
      p.vz = 0;
      const placeBonus = Math.max(120, 360 - (p.finishOrder - 1) * 55);
      p.score += placeBonus;
      p.expression = 'victory';
      setSpeech(p, `🏆 FINIS #${p.finishOrder}!!`, 2.5);

      if (state.finishGraceLeftSec === null) {
        state.finishGraceLeftSec = state.config.finishGraceSec;
        state.bannerText = `🏁 ${p.name.toUpperCase()} FINIS #1! SISA ${state.config.finishGraceSec} DETIK!`;
        state.bannerTimer = 2.6;
      }
      events.push({ type: 'finish', playerId: p.id, place: p.finishOrder, x: p.x, z: p.z });
      continue;
    }

    // Walk animation
    if (speed > 0.35) {
      p.walkCycle += dt * speed * 2.3;
    }

    // Expression logic
    if (p.zapStunTimer > 0) {
      p.expression = 'bonk';
    } else if (state.lightPhase === 'red') {
      p.expression = p.inCover ? 'happy' : 'freeze';
    } else if (state.lightPhase === 'yellow') {
      p.expression = 'panic';
    } else if (p.sprintTimer > 0) {
      p.expression = 'focus';
    } else {
      p.expression = 'happy';
    }
  }

  // Check end-of-match conditions
  const activeRunners = state.players.filter((p) => p.alive && !p.finished);
  const aliveTotal = state.players.filter((p) => p.alive);
  if (
    activeRunners.length === 0 ||
    (state.mode === 'gugur' && aliveTotal.length <= 1 && state.players.length >= 2) ||
    state.timeLeftSec <= 0 ||
    (state.finishGraceLeftSec !== null && state.finishGraceLeftSec <= 0)
  ) {
    state.finished = true;
    // Award distance progress points to unfinished alive players
    for (const p of state.players) {
      if (!p.finished) {
        p.score += getLampuPlayerProgressPct(state, p) * 2;
      }
      if (p.alive) p.expression = 'victory';
    }
  }
}

export function computeLampuResults(state: LampuMerahState): GameResult[] {
  const sorted = [...state.players].sort((a, b) => {
    if (a.finished && !b.finished) return -1;
    if (!a.finished && b.finished) return 1;
    if (a.finished && b.finished) return a.finishOrder - b.finishOrder;
    if (a.alive !== b.alive) return a.alive ? -1 : 1;
    if (b.score !== a.score) return b.score - a.score;
    return a.z - b.z;
  });

  return sorted.map((p, idx) => ({
    playerId: p.id,
    name: p.name,
    avatar: p.avatar,
    color: p.color,
    score: p.score,
    rank: idx + 1,
  }));
}

export function buildLampuSummary(state: LampuMerahState): LampuMatchSummary {
  const awards: LampuAwardEntry[] = [];
  const winner = [...state.players].sort((a, b) => {
    if (a.finished && !b.finished) return -1;
    if (!a.finished && b.finished) return 1;
    if (a.finished && b.finished) return a.finishOrder - b.finishOrder;
    return b.score - a.score;
  })[0];

  if (winner) {
    awards.push({
      emoji: '🚦',
      title: 'Raja Patung-patungan',
      playerName: winner.name,
      detail: winner.finished
        ? `Finis #1 (${winner.finishTimeSec?.toFixed(1)}d)`
        : `Jarak ${getLampuPlayerProgressPct(state, winner)}%`,
    });
  }

  const topShover = [...state.players].sort((a, b) => b.shoveKills - a.shoveKills)[0];
  if (topShover && topShover.shoveKills > 0) {
    awards.push({
      emoji: '💥',
      title: 'Tukang Senggol Licik',
      playerName: topShover.name,
      detail: `${topShover.shoveKills} lawan kena laser`,
    });
  }

  const topClutch = [...state.players].sort((a, b) => b.clutchFreezes - a.clutchFreezes)[0];
  if (topClutch && topClutch.clutchFreezes > 0) {
    awards.push({
      emoji: '🧊',
      title: 'Patung Tanpa Kedip',
      playerName: topClutch.name,
      detail: `${topClutch.clutchFreezes}× rem patung kritis`,
    });
  }

  const mostCaught = [...state.players].sort((a, b) => b.caughtCount - a.caughtCount)[0];
  if (mostCaught && mostCaught.caughtCount > 0) {
    awards.push({
      emoji: '⚡',
      title: 'Langganan Laser Merah',
      playerName: mostCaught.name,
      detail: `${mostCaught.caughtCount}× ketahuan gerak`,
    });
  }

  return {
    stageName: state.stage.name,
    stageEmoji: state.stage.emoji,
    watcherName: state.stage.watcherName,
    mode: state.mode,
    modeLabel: state.mode === 'gugur' ? '2 Nyawa Gugur' : 'Balap Tahan Gerak',
    finishersCount: state.finishersCount,
    totalPlayers: state.players.length,
    totalZaps: state.totalZaps,
    fakeoutsTriggered: state.fakeoutsTriggered,
    awards: awards.slice(0, 4),
  };
}
