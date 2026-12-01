import type { AvatarId, GameResult, PlayerPublic } from '@ramean/shared';
import { BALAP_LIAR_CONFIG, type BalapLiarConfig } from './config';
import {
  crossedCheckpointForward,
  projectPointOntoTrack,
  type CompiledTrack,
  type PickupKind,
} from './track';

export type RacePhase = 'countdown' | 'racing' | 'grace' | 'finished';

export interface CarControlInput {
  /** Target steering in [-1, 1] (-1 = left, +1 = right). */
  steer: number;
  brake: boolean;
  nitro: boolean;
}

export interface LoggedCarInput {
  tick: number;
  playerId: string;
  input: Partial<CarControlInput>;
}

export interface PickupEntity {
  id: string;
  kind: PickupKind;
  x: number;
  y: number;
  heading: number;
  radius: number;
  cooldownSec: number;
}

export interface CarEntity {
  playerId: string;
  name: string;
  avatar: AvatarId;
  color: string;

  // Spatial state
  x: number;
  y: number;
  vx: number;
  vy: number;
  heading: number;
  speed: number;
  trackS: number; // last projected arc-length (disambiguates figure-8 crossings)

  // Input state (raw + host-smoothed steering)
  rawInput: CarControlInput;
  smoothedSteer: number;

  // Surface, nitro, pickups, respawn
  offRoad: boolean;
  lateralDist: number;
  nitro: number; // [0, 1]
  nitroActive: boolean;
  nitroCooldownSec: number;
  boostPadTimerSec: number;
  oilSpinTimerSec: number;
  shieldTimerSec: number;
  respawnTimerSec: number;

  // Race progress & lap timing
  completedLaps: number;
  checkpointsPassedInLap: number;
  lastCheckpointIndex: number;
  nextCheckpointIndex: number;
  raceProgress: number;
  position: number;
  lapStartTimeSec: number;
  bestLapMs: number | null;
  finished: boolean;
  dnf: boolean;
  finishTimeMs: number | null;
  finishOrder: number | null;

  // Telemetry
  rubberBandMult: number;
  drifting: boolean;
}

export type BalapSimEvent =
  | { type: 'countdown_tick'; secondsLeft: number }
  | { type: 'race_go' }
  | { type: 'collision'; playerA: string; playerB: string; intensity: number; x: number; y: number }
  | { type: 'nitro_start'; playerId: string }
  | { type: 'pickup_triggered'; playerId: string; kind: PickupKind; x: number; y: number; blocked?: boolean }
  | { type: 'checkpoint'; playerId: string; checkpointIndex: number }
  | { type: 'lap_complete'; playerId: string; lap: number; lapTimeMs: number; isBest: boolean }
  | { type: 'respawn_start'; playerId: string }
  | { type: 'respawn_done'; playerId: string }
  | { type: 'car_finished'; playerId: string; rank: number; finishTimeMs: number; tick: number }
  | { type: 'race_finished' };

export interface BalapState {
  seed: number;
  tick: number;
  config: BalapLiarConfig;
  track: CompiledTrack;
  phase: RacePhase;
  countdownRemainingSec: number;
  lastCountdownInteger: number;
  raceTimeSec: number;
  graceRemainingSec: number;
  finishCounter: number;
  winnerId: string | null;
  winnerFinishTick: number | null;
  pickups: PickupEntity[];
  cars: CarEntity[];
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

export function createBalapState(
  players: PlayerPublic[],
  track: CompiledTrack,
  seed: number,
  configOverrides: Partial<BalapLiarConfig> = {},
): BalapState {
  const config: BalapLiarConfig = { ...BALAP_LIAR_CONFIG, ...configOverrides };
  const numCps = Math.max(1, track.checkpoints.length);

  const cars: CarEntity[] = players.map((p, idx) => {
    const slot = track.startGrid[idx % track.startGrid.length] ?? {
      x: track.samples[0]!.x,
      y: track.samples[0]!.y,
      heading: Math.atan2(track.samples[0]!.ty, track.samples[0]!.tx),
    };
    const proj = projectPointOntoTrack(track, slot.x, slot.y);

    return {
      playerId: p.id,
      name: p.name,
      avatar: p.avatar,
      color: p.color,
      x: slot.x,
      y: slot.y,
      vx: 0,
      vy: 0,
      heading: slot.heading,
      speed: 0,
      trackS: proj.s,
      rawInput: { steer: 0, brake: false, nitro: false },
      smoothedSteer: 0,
      offRoad: false,
      lateralDist: proj.distance,
      nitro: 1,
      nitroActive: false,
      nitroCooldownSec: 0,
      boostPadTimerSec: 0,
      oilSpinTimerSec: 0,
      shieldTimerSec: 0,
      respawnTimerSec: 0,
      completedLaps: 0,
      checkpointsPassedInLap: 0,
      lastCheckpointIndex: 0,
      nextCheckpointIndex: numCps > 1 ? 1 : 0,
      raceProgress: -0.001 * (idx + 1),
      position: idx + 1,
      lapStartTimeSec: 0,
      bestLapMs: null,
      finished: false,
      dnf: false,
      finishTimeMs: null,
      finishOrder: null,
      rubberBandMult: 1,
      drifting: false,
    };
  });

  const pickups: PickupEntity[] = config.pickupsEnabled
    ? track.pickups.map((p) => ({
        ...p,
        cooldownSec: 0,
      }))
    : [];

  const state: BalapState = {
    seed: seed >>> 0,
    tick: 0,
    config,
    track,
    phase: config.countdownSec > 0 ? 'countdown' : 'racing',
    countdownRemainingSec: config.countdownSec,
    lastCountdownInteger: Math.ceil(config.countdownSec),
    raceTimeSec: 0,
    graceRemainingSec: config.finishGraceSec,
    finishCounter: 0,
    winnerId: null,
    winnerFinishTick: null,
    pickups,
    cars,
  };

  updateAllCarProgressAndRankings(state);
  return state;
}

export function setCarInput(
  state: BalapState,
  playerId: string,
  patch: Partial<CarControlInput>,
): void {
  const car = state.cars.find((c) => c.playerId === playerId);
  if (!car) return;
  if (patch.steer !== undefined && Number.isFinite(patch.steer)) {
    car.rawInput.steer = clamp(patch.steer, -1, 1);
  }
  if (patch.brake !== undefined) {
    car.rawInput.brake = Boolean(patch.brake);
  }
  if (patch.nitro !== undefined) {
    car.rawInput.nitro = Boolean(patch.nitro);
  }
}

function computeCarContinuousProgress(track: CompiledTrack, car: CarEntity): number {
  const numCps = track.checkpoints.length;
  if (numCps === 0) return car.completedLaps;

  const proj = projectPointOntoTrack(track, car.x, car.y, car.trackS);
  car.trackS = proj.s;
  car.lateralDist = proj.distance;
  car.offRoad = proj.distance > track.halfRoadWidth;

  const prevCp = track.checkpoints[car.lastCheckpointIndex] ?? track.checkpoints[0]!;
  const nextCp = track.checkpoints[car.nextCheckpointIndex] ?? track.checkpoints[0]!;

  const sectorLen =
    (((nextCp.s - prevCp.s) % track.totalLength) + track.totalLength) % track.totalLength ||
    track.totalLength;
  const rawOffset =
    (((proj.s - prevCp.s) % track.totalLength) + track.totalLength) % track.totalLength;

  let sectorFrac: number;
  if (rawOffset > track.totalLength * 0.7) {
    sectorFrac = clamp((rawOffset - track.totalLength) / sectorLen, -0.35, 0);
  } else {
    sectorFrac = clamp(rawOffset / sectorLen, 0, 0.999);
  }

  return car.completedLaps + (car.checkpointsPassedInLap + sectorFrac) / numCps;
}

export function updateAllCarProgressAndRankings(state: BalapState): void {
  for (const car of state.cars) {
    if (car.finished) {
      car.raceProgress = state.config.totalLaps + 1;
    } else {
      car.raceProgress = computeCarContinuousProgress(state.track, car);
    }
  }

  const ordered = [...state.cars].sort((a, b) => {
    if (a.finished && b.finished) {
      const timeDiff = (a.finishTimeMs ?? Infinity) - (b.finishTimeMs ?? Infinity);
      if (timeDiff !== 0) return timeDiff;
      return (a.finishOrder ?? 0) - (b.finishOrder ?? 0);
    }
    if (a.finished) return -1;
    if (b.finished) return 1;
    const progDiff = b.raceProgress - a.raceProgress;
    if (Math.abs(progDiff) > 1e-6) return progDiff;
    return a.playerId.localeCompare(b.playerId);
  });

  for (let i = 0; i < ordered.length; i += 1) {
    ordered[i]!.position = i + 1;
  }
}

function respawnCarAtLastCheckpoint(track: CompiledTrack, car: CarEntity): void {
  const cp = track.checkpoints[car.lastCheckpointIndex] ?? track.checkpoints[0]!;
  car.x = cp.x;
  car.y = cp.y;
  car.vx = 0;
  car.vy = 0;
  car.speed = 0;
  car.heading = Math.atan2(cp.ty, cp.tx);
  car.trackS = cp.s;
  car.smoothedSteer = 0;
  car.offRoad = false;
  car.lateralDist = 0;
  car.nitroActive = false;
  car.boostPadTimerSec = 0;
  car.oilSpinTimerSec = 0;
  car.drifting = false;
}

/**
 * Advances the simulation by ONE fixed physics tick (`dt`, normally 1/60s).
 * Completely deterministic: zero wall-clock or Math.random() calls.
 */
export function stepBalapSimulation(state: BalapState, dt: number): BalapSimEvent[] {
  const events: BalapSimEvent[] = [];
  if (state.phase === 'finished') return events;

  state.tick += 1;
  const cfg = state.config;

  // 1. 3-2-1 Countdown phase (controls locked)
  if (state.phase === 'countdown') {
    state.countdownRemainingSec = Math.max(0, state.countdownRemainingSec - dt);
    const currentInt = Math.ceil(state.countdownRemainingSec);
    if (currentInt > 0 && currentInt < state.lastCountdownInteger) {
      state.lastCountdownInteger = currentInt;
      events.push({ type: 'countdown_tick', secondsLeft: currentInt });
    }
    if (state.countdownRemainingSec <= 0) {
      state.phase = 'racing';
      state.lastCountdownInteger = 0;
      events.push({ type: 'race_go' });
    }
    return events;
  }

  state.raceTimeSec += dt;

  // Tick pickup respawn timers
  for (const pickup of state.pickups) {
    if (pickup.cooldownSec > 0) {
      pickup.cooldownSec = Math.max(0, pickup.cooldownSec - dt);
    }
  }

  // Compute leader progress for mild rubber-banding
  let leaderProgress = -Infinity;
  for (const car of state.cars) {
    if (car.raceProgress > leaderProgress) {
      leaderProgress = car.raceProgress;
    }
  }

  // 2. Step each car's physics, pickups, & checkpoint progression
  for (const car of state.cars) {
    if (car.finished) {
      const coast = Math.exp(-3.2 * dt);
      car.vx *= coast;
      car.vy *= coast;
      car.x += car.vx * dt;
      car.y += car.vy * dt;
      car.speed = Math.hypot(car.vx, car.vy);
      car.nitroActive = false;
      car.boostPadTimerSec = 0;
      car.oilSpinTimerSec = 0;
      car.drifting = false;
      continue;
    }

    if (car.respawnTimerSec > 0) {
      car.respawnTimerSec = Math.max(0, car.respawnTimerSec - dt);
      car.vx = 0;
      car.vy = 0;
      car.speed = 0;
      car.nitroActive = false;
      car.boostPadTimerSec = 0;
      car.oilSpinTimerSec = 0;
      car.drifting = false;
      if (car.respawnTimerSec <= 0) {
        respawnCarAtLastCheckpoint(state.track, car);
        events.push({ type: 'respawn_done', playerId: car.playerId });
      }
      continue;
    }

    const prevX = car.x;
    const prevY = car.y;

    // Tick active pickup status timers
    if (car.boostPadTimerSec > 0) {
      car.boostPadTimerSec = Math.max(0, car.boostPadTimerSec - dt);
    }
    if (car.oilSpinTimerSec > 0) {
      car.oilSpinTimerSec = Math.max(0, car.oilSpinTimerSec - dt);
    }
    if (car.shieldTimerSec > 0) {
      car.shieldTimerSec = Math.max(0, car.shieldTimerSec - dt);
    }

    // Input smoothing
    const smoothAlpha = clamp(cfg.steerSmoothingRate * dt, 0, 1);
    car.smoothedSteer += (car.rawInput.steer - car.smoothedSteer) * smoothAlpha;

    // Rubber-banding mild speed bonus
    const gapBehind = Math.max(0, leaderProgress - car.raceProgress);
    const rbBonus = cfg.rubberBandEnabled
      ? Math.min(cfg.rubberBandMaxBonus, cfg.rubberBandSlopePerLap * gapBehind)
      : 0;
    car.rubberBandMult = 1 + rbBonus;

    // Nitro state machine
    const wasNitro = car.nitroActive;
    if (car.rawInput.nitro && !car.rawInput.brake && car.oilSpinTimerSec <= 0) {
      if (car.nitroActive && car.nitro > 0) {
        car.nitro = Math.max(0, car.nitro - cfg.nitroDrainRate * dt);
        if (car.nitro <= 0) {
          car.nitroActive = false;
          car.nitroCooldownSec = cfg.nitroRegenDelaySec;
        }
      } else if (!car.nitroActive && car.nitro >= cfg.nitroMinActivate) {
        car.nitroActive = true;
        car.nitro = Math.max(0, car.nitro - cfg.nitroDrainRate * dt);
      }
    } else {
      if (car.nitroActive) {
        car.nitroActive = false;
        car.nitroCooldownSec = cfg.nitroRegenDelaySec;
      }
      if (car.nitroCooldownSec > 0) {
        car.nitroCooldownSec = Math.max(0, car.nitroCooldownSec - dt);
      } else if (car.nitro < 1) {
        car.nitro = Math.min(1, car.nitro + cfg.nitroRegenRate * dt);
      }
    }

    if (car.nitroActive && !wasNitro) {
      events.push({ type: 'nitro_start', playerId: car.playerId });
    }

    // Velocity decomposition into forward & lateral axes
    const fx = Math.cos(car.heading);
    const fy = Math.sin(car.heading);
    const rx = -fy;
    const ry = fx;

    const vf = car.vx * fx + car.vy * fy;
    const vr = car.vx * rx + car.vy * ry;

    const surfaceSpeedMult = car.offRoad ? cfg.offRoadSpeedMult : 1;
    const surfaceAccelMult = car.offRoad ? cfg.offRoadAccelMult : 1;
    const oilMult = car.oilSpinTimerSec > 0 ? cfg.oilSpeedMult : 1;
    const boostMult =
      1 +
      (car.nitroActive ? cfg.nitroSpeedBonus : 0) +
      (car.boostPadTimerSec > 0 ? cfg.boostPadSpeedBonus : 0);
    const accelBoostMult =
      1 +
      (car.nitroActive ? cfg.nitroAccelBonus : 0) +
      (car.boostPadTimerSec > 0 ? cfg.nitroAccelBonus : 0);

    const maxSpeedEff =
      cfg.maxSpeed * surfaceSpeedMult * oilMult * car.rubberBandMult * boostMult;

    // Longitudinal acceleration (auto-throttle ON; brake keeps nimble crawl speed in tight hairpins)
    const isBraking = car.rawInput.brake && vf > cfg.minBrakeCrawlSpeed;
    const accel = isBraking
      ? -cfg.brakeDecel
      : cfg.baseAccel * surfaceAccelMult * oilMult * car.rubberBandMult * accelBoostMult;
    const drag = cfg.quadraticDrag * vf * Math.abs(vf);

    let nextVf = vf + (accel - drag) * dt;
    if (isBraking && nextVf < cfg.minBrakeCrawlSpeed) {
      nextVf = cfg.minBrakeCrawlSpeed;
    }
    if (nextVf < 0) nextVf = 0;
    if (nextVf > maxSpeedEff) {
      nextVf = Math.max(maxSpeedEff, nextVf - cfg.brakeDecel * 0.75 * dt);
    }

    // Speed-dependent turning (tuned for nimble Kampung hairpins + oil spin wobble)
    const rawTurnScale = clamp(Math.abs(nextVf) / cfg.turnRefSpeed, 0, 1);
    const turnSpeedScale =
      Math.abs(nextVf) > 25 ? Math.max(cfg.minHairpinTurnScale, rawTurnScale) : rawTurnScale;
    const hiSpeedDamp =
      1 - cfg.highSpeedTurnDamp * clamp(Math.abs(nextVf) / cfg.maxSpeed, 0, 1);
    const driftTurnMult = car.rawInput.brake ? cfg.driftTurnBonus : 1;

    let omega = car.smoothedSteer * cfg.maxTurnRate * turnSpeedScale * hiSpeedDamp * driftTurnMult;
    if (car.oilSpinTimerSec > 0) {
      // Deterministic slippery spin wobble on oil slick
      omega = omega * 0.35 + Math.sin(state.tick * 0.55 + car.position) * 5.2;
    }
    car.heading += omega * dt;

    // Lateral friction with controlled arcade drift
    const isDrifting =
      !car.offRoad &&
      (car.oilSpinTimerSec > 0 ||
        (Math.abs(car.smoothedSteer) > 0.4 &&
          nextVf > cfg.maxSpeed * 0.36 &&
          (car.rawInput.brake || Math.abs(vr) > 48)));
    car.drifting = isDrifting;

    const latGrip =
      car.oilSpinTimerSec > 0
        ? cfg.lateralGripOil
        : car.offRoad
          ? cfg.lateralGripGrass
          : car.rawInput.brake
            ? cfg.lateralGripDrift
            : cfg.lateralGripAsphalt;
    const nextVr = vr * Math.exp(-latGrip * dt);

    // Reconstruct velocity & integrate
    const nfx = Math.cos(car.heading);
    const nfy = Math.sin(car.heading);
    const nrx = -nfy;
    const nry = nfx;

    car.vx = nextVf * nfx + nextVr * nrx;
    car.vy = nextVf * nfy + nextVr * nry;
    car.x += car.vx * dt;
    car.y += car.vy * dt;
    car.speed = Math.hypot(car.vx, car.vy);

    // Track pickup collisions (boost pad, oil slick, short shield)
    for (const pickup of state.pickups) {
      if (pickup.cooldownSec > 0) continue;
      const hitDist = cfg.carRadius + pickup.radius;
      const dx = car.x - pickup.x;
      const dy = car.y - pickup.y;
      if (dx * dx + dy * dy > hitDist * hitDist) continue;

      if (pickup.kind === 'boost') {
        car.boostPadTimerSec = cfg.boostPadDurationSec;
        // Immediate forward surge
        const surgeSpeed = Math.max(car.speed, cfg.maxSpeed * (1 + cfg.boostPadSpeedBonus * 0.85));
        car.vx = nfx * surgeSpeed;
        car.vy = nfy * surgeSpeed;
        car.speed = surgeSpeed;
        pickup.cooldownSec = cfg.boostPadCooldownSec;
        events.push({
          type: 'pickup_triggered',
          playerId: car.playerId,
          kind: 'boost',
          x: pickup.x,
          y: pickup.y,
        });
      } else if (pickup.kind === 'oil') {
        pickup.cooldownSec = cfg.oilRespawnSec;
        if (car.shieldTimerSec > 0) {
          events.push({
            type: 'pickup_triggered',
            playerId: car.playerId,
            kind: 'oil',
            x: pickup.x,
            y: pickup.y,
            blocked: true,
          });
        } else {
          car.oilSpinTimerSec = cfg.oilSpinDurationSec;
          car.nitroActive = false;
          events.push({
            type: 'pickup_triggered',
            playerId: car.playerId,
            kind: 'oil',
            x: pickup.x,
            y: pickup.y,
          });
        }
      } else if (pickup.kind === 'shield') {
        car.shieldTimerSec = cfg.shieldDurationSec;
        pickup.cooldownSec = cfg.shieldRespawnSec;
        events.push({
          type: 'pickup_triggered',
          playerId: car.playerId,
          kind: 'shield',
          x: pickup.x,
          y: pickup.y,
        });
      }
    }

    // Ordered checkpoint crossing check (prevents shortcuts on all tracks incl. figure-8)
    const numCps = state.track.checkpoints.length;
    if (numCps > 0) {
      const targetCp = state.track.checkpoints[car.nextCheckpointIndex]!;
      if (crossedCheckpointForward(prevX, prevY, car.x, car.y, targetCp)) {
        if (car.nextCheckpointIndex === 0) {
          const lapTimeMs = Math.max(
            1,
            Math.round((state.raceTimeSec - car.lapStartTimeSec) * 1000),
          );
          const isBest = car.bestLapMs === null || lapTimeMs < car.bestLapMs;
          if (isBest) car.bestLapMs = lapTimeMs;

          car.completedLaps += 1;
          car.checkpointsPassedInLap = 0;
          car.lastCheckpointIndex = 0;
          car.lapStartTimeSec = state.raceTimeSec;

          events.push({
            type: 'lap_complete',
            playerId: car.playerId,
            lap: car.completedLaps,
            lapTimeMs,
            isBest,
          });

          if (car.completedLaps >= cfg.totalLaps) {
            car.finished = true;
            car.finishTimeMs = Math.round(state.raceTimeSec * 1000);
            state.finishCounter += 1;
            car.finishOrder = state.finishCounter;

            if (state.winnerId === null) {
              state.winnerId = car.playerId;
              state.winnerFinishTick = state.tick;
            }

            events.push({
              type: 'car_finished',
              playerId: car.playerId,
              rank: state.finishCounter,
              finishTimeMs: car.finishTimeMs,
              tick: state.tick,
            });

            if (state.phase === 'racing') {
              state.phase = 'grace';
              state.graceRemainingSec = cfg.finishGraceSec;
            }
          } else {
            car.nextCheckpointIndex = numCps > 1 ? 1 : 0;
          }
        } else {
          car.checkpointsPassedInLap += 1;
          car.lastCheckpointIndex = car.nextCheckpointIndex;
          car.nextCheckpointIndex = (car.nextCheckpointIndex + 1) % numCps;
          events.push({
            type: 'checkpoint',
            playerId: car.playerId,
            checkpointIndex: car.lastCheckpointIndex,
          });
        }
      }
    }

    // Off-road surface & max off-road respawn check (uses hintS for figure-8 crossing safety!)
    if (!car.finished) {
      const proj = projectPointOntoTrack(state.track, car.x, car.y, car.trackS);
      car.trackS = proj.s;
      car.lateralDist = proj.distance;
      car.offRoad = proj.distance > state.track.halfRoadWidth;

      if (proj.distance > state.track.respawnThreshold) {
        car.respawnTimerSec = cfg.respawnDelaySec;
        car.vx = 0;
        car.vy = 0;
        car.speed = 0;
        car.nitroActive = false;
        car.boostPadTimerSec = 0;
        car.oilSpinTimerSec = 0;
        car.drifting = false;
        events.push({ type: 'respawn_start', playerId: car.playerId });
      }
    }
  }

  // 3. Circle-vs-circle soft car collisions (shields absorb 75% knockback!)
  const minSep = cfg.carRadius * 2;
  const minSepSq = minSep * minSep;

  for (let i = 0; i < state.cars.length; i += 1) {
    const a = state.cars[i]!;
    if (a.respawnTimerSec > 0 || a.finished) continue;

    for (let j = i + 1; j < state.cars.length; j += 1) {
      const b = state.cars[j]!;
      if (b.respawnTimerSec > 0 || b.finished) continue;

      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const distSq = dx * dx + dy * dy;
      if (distSq >= minSepSq) continue;

      const dist = Math.sqrt(distSq) || 0.001;
      const nx = dx / dist;
      const ny = dy / dist;
      const overlap = minSep - dist;

      a.x -= nx * (overlap * 0.5);
      a.y -= ny * (overlap * 0.5);
      b.x += nx * (overlap * 0.5);
      b.y += ny * (overlap * 0.5);

      const rvx = b.vx - a.vx;
      const rvy = b.vy - a.vy;
      const velAlongNormal = rvx * nx + rvy * ny;

      if (velAlongNormal < 0) {
        const impulse = (-(1 + cfg.carCollisionRestitution) * velAlongNormal) * 0.5;
        const baseKnock = impulse + cfg.carCollisionKnockback;
        const aMult = a.shieldTimerSec > 0 ? 0.25 : 1;
        const bMult = b.shieldTimerSec > 0 ? 0.25 : 1;

        a.vx -= nx * baseKnock * aMult;
        a.vy -= ny * baseKnock * aMult;
        b.vx += nx * baseKnock * bMult;
        b.vy += ny * baseKnock * bMult;

        const intensity = clamp(Math.abs(velAlongNormal) / cfg.maxSpeed, 0.2, 1);
        events.push({
          type: 'collision',
          playerA: a.playerId,
          playerB: b.playerId,
          intensity,
          x: (a.x + b.x) * 0.5,
          y: (a.y + b.y) * 0.5,
        });
      }
    }
  }

  // 4. Update live progress & positions
  updateAllCarProgressAndRankings(state);

  // 5. Check race completion (all finished OR 15s grace timer expired -> DNF)
  const allFinished = state.cars.length > 0 && state.cars.every((c) => c.finished);
  if (allFinished) {
    state.phase = 'finished';
    events.push({ type: 'race_finished' });
    return events;
  }

  if (state.phase === 'grace') {
    state.graceRemainingSec = Math.max(0, state.graceRemainingSec - dt);
    if (state.graceRemainingSec <= 0) {
      for (const car of state.cars) {
        if (!car.finished) {
          car.dnf = true;
        }
      }
      state.phase = 'finished';
      updateAllCarProgressAndRankings(state);
      events.push({ type: 'race_finished' });
    }
  }

  return events;
}

/**
 * Reconstructs the exact BalapState at `targetTick` by deterministically replaying
 * `inputLog` from `(players, track, seed, config)`. Powers slow-motion instant replay!
 */
export function replayBalapToTick(
  players: PlayerPublic[],
  track: CompiledTrack,
  seed: number,
  config: Partial<BalapLiarConfig>,
  inputLog: readonly LoggedCarInput[],
  targetTick: number,
): { state: BalapState; nextLogIndex: number } {
  const state = createBalapState(players, track, seed, config);
  let logIdx = 0;

  while (state.tick < targetTick && state.phase !== 'finished') {
    while (logIdx < inputLog.length && inputLog[logIdx]!.tick <= state.tick) {
      const entry = inputLog[logIdx]!;
      setCarInput(state, entry.playerId, entry.input);
      logIdx += 1;
    }
    stepBalapSimulation(state, state.config.fixedDt);
  }

  return { state, nextLogIndex: logIdx };
}

const RANK_POINTS = [1000, 750, 550, 420, 320, 240, 180, 120] as const;

export function computeBalapResults(state: BalapState): GameResult[] {
  updateAllCarProgressAndRankings(state);

  const sorted = [...state.cars].sort((a, b) => a.position - b.position);
  return sorted.map((car) => {
    const basePts = RANK_POINTS[car.position - 1] ?? 100;
    const score = car.dnf
      ? Math.max(0, Math.round(car.raceProgress * 60))
      : basePts;

    return {
      playerId: car.playerId,
      name: car.name,
      avatar: car.avatar,
      color: car.color,
      score,
      rank: car.position,
      bestLapMs: car.bestLapMs ?? undefined,
      finishTimeMs: car.finishTimeMs ?? undefined,
      dnf: car.dnf,
    };
  });
}

export function formatRaceTimeMs(ms: number | null | undefined): string {
  if (ms === null || ms === undefined || !Number.isFinite(ms)) return '--:--.--';
  const clamped = Math.max(0, Math.round(ms));
  const minutes = Math.floor(clamped / 60000);
  const seconds = Math.floor((clamped % 60000) / 1000);
  const centis = Math.floor((clamped % 1000) / 10);
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}.${String(centis).padStart(2, '0')}`;
}
