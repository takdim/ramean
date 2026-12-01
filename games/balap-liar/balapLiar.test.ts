import { describe, expect, it } from 'vitest';
import type { PlayerPublic } from '@ramean/shared';
import { BALAP_LIAR_CONFIG } from './config';
import {
  computeBalapResults,
  createBalapState,
  replayBalapToTick,
  setCarInput,
  stepBalapSimulation,
  type LoggedCarInput,
} from './simulation';
import { compileTrack, projectPointOntoTrack, sampleTrackAtArcLength } from './track';
import { ALL_TRACKS, getTrackDefinition, resolveTrackForSeed, setSelectedTrackId } from './tracks';

function makePlayers(count: number): PlayerPublic[] {
  const names = ['Udin', 'Bimo', 'Sasa', 'Kiki', 'Deni', 'Ayu', 'Fajar', 'Gita'];
  const colors = [
    '#FF6B4A',
    '#4CC9F0',
    '#FFD23F',
    '#2EC4B6',
    '#B388FF',
    '#FF9F1C',
    '#E71D36',
    '#8AC926',
  ];
  return Array.from({ length: count }, (_, i) => ({
    id: `p${i + 1}`,
    name: names[i] ?? `Pemain${i + 1}`,
    avatar: 'ceria',
    color: colors[i] ?? '#FF6B4A',
    connected: true,
    lastSeen: 0,
  }));
}

/**
 * Helper to drive a car directly across a specific checkpoint in the forward direction
 * over a single simulation step.
 */
function driveAcrossCheckpoint(
  state: ReturnType<typeof createBalapState>,
  playerId: string,
  checkpointIndex: number,
) {
  const car = state.cars.find((c) => c.playerId === playerId)!;
  const cp = state.track.checkpoints[checkpointIndex]!;
  // Position car slightly behind checkpoint gate with forward velocity so one step crosses it cleanly
  car.x = cp.x - cp.tx * 4;
  car.y = cp.y - cp.ty * 4;
  car.heading = Math.atan2(cp.ty, cp.tx);
  car.vx = cp.tx * 450;
  car.vy = cp.ty * 450;
  car.speed = 450;
  return stepBalapSimulation(state, BALAP_LIAR_CONFIG.fixedDt);
}

describe('Balap Liar deterministic racing simulation', () => {
  const track = compileTrack(getTrackDefinition('jakarta-malam'));

  it('locks controls during 3-2-1 countdown and transitions cleanly to racing', () => {
    const state = createBalapState(makePlayers(2), track, 42);
    expect(state.phase).toBe('countdown');
    const startX = state.cars[0]!.x;

    setCarInput(state, 'p1', { steer: 1, nitro: true });
    for (let i = 0; i < 60; i += 1) {
      stepBalapSimulation(state, BALAP_LIAR_CONFIG.fixedDt);
    }
    // Still in countdown after 1s; car has NOT moved
    expect(state.phase).toBe('countdown');
    expect(state.cars[0]!.x).toBe(startX);

    // Run remaining 2 seconds -> GO!
    let sawGo = false;
    for (let i = 0; i < 125; i += 1) {
      const evs = stepBalapSimulation(state, BALAP_LIAR_CONFIG.fixedDt);
      if (evs.some((e) => e.type === 'race_go')) sawGo = true;
    }
    expect(sawGo).toBe(true);
    expect(state.phase).toBe('racing');
  });

  it('enforces ordered checkpoints so shortcuts across start/finish never count as a lap', () => {
    const state = createBalapState(makePlayers(2), track, 100, { countdownSec: 0 });
    const car = state.cars[0]!;
    expect(car.completedLaps).toBe(0);
    expect(car.nextCheckpointIndex).toBe(1);

    // Shortcut attempt: cross checkpoint 0 (start/finish) without passing 1, 2, 3
    const shortcutEvs = driveAcrossCheckpoint(state, 'p1', 0);
    expect(shortcutEvs.some((e) => e.type === 'lap_complete')).toBe(false);
    expect(car.completedLaps).toBe(0);
    expect(car.nextCheckpointIndex).toBe(1);

    // Skipping checkpoint 1 and crossing checkpoint 2 is also ignored
    driveAcrossCheckpoint(state, 'p1', 2);
    expect(car.nextCheckpointIndex).toBe(1);

    // Now cross checkpoints 1 -> 2 -> 3 -> 0 in exact order!
    driveAcrossCheckpoint(state, 'p1', 1);
    expect(car.nextCheckpointIndex).toBe(2);
    driveAcrossCheckpoint(state, 'p1', 2);
    expect(car.nextCheckpointIndex).toBe(3);
    driveAcrossCheckpoint(state, 'p1', 3);
    expect(car.nextCheckpointIndex).toBe(0);

    const lapEvs = driveAcrossCheckpoint(state, 'p1', 0);
    expect(lapEvs.some((e) => e.type === 'lap_complete' && e.lap === 1)).toBe(true);
    expect(car.completedLaps).toBe(1);
    expect(car.bestLapMs).not.toBeNull();
    expect(car.bestLapMs!).toBeGreaterThan(0);
  });

  it('ranks cars accurately by laps + progress, triggers 15s grace after first finisher, and marks stragglers DNF', () => {
    const state = createBalapState(makePlayers(3), track, 7, {
      countdownSec: 0,
      totalLaps: 2,
      finishGraceSec: 15,
    });

    // Move p2 ahead of p3 on lap 1, keep p3 near start
    const sHalf = sampleTrackAtArcLength(track.samples, track.totalLength, track.totalLength * 0.4);
    const p2 = state.cars[1]!;
    p2.x = sHalf.x;
    p2.y = sHalf.y;
    p2.lastCheckpointIndex = 1;
    p2.checkpointsPassedInLap = 1;
    p2.nextCheckpointIndex = 2;

    // Drive p1 through 2 full laps to win!
    for (let lap = 0; lap < 2; lap += 1) {
      driveAcrossCheckpoint(state, 'p1', 1);
      driveAcrossCheckpoint(state, 'p1', 2);
      driveAcrossCheckpoint(state, 'p1', 3);
      driveAcrossCheckpoint(state, 'p1', 0);
    }

    expect(state.cars[0]!.finished).toBe(true);
    expect(state.phase).toBe('grace');
    expect(state.cars[0]!.position).toBe(1);
    expect(state.cars[1]!.position).toBe(2);
    expect(state.cars[2]!.position).toBe(3);

    // Hold brakes on p2 and p3 and let 15s grace expire -> both marked DNF
    setCarInput(state, 'p2', { brake: true });
    setCarInput(state, 'p3', { brake: true });
    const graceSteps = Math.ceil(15.2 / BALAP_LIAR_CONFIG.fixedDt);
    for (let i = 0; i < graceSteps; i += 1) {
      stepBalapSimulation(state, BALAP_LIAR_CONFIG.fixedDt);
    }

    expect(state.phase).toBe('finished');
    const results = computeBalapResults(state);
    expect(results[0]!.playerId).toBe('p1');
    expect(results[0]!.rank).toBe(1);
    expect(results[0]!.dnf).toBe(false);
    expect(results[0]!.finishTimeMs).toBeGreaterThan(0);
    expect(results[0]!.bestLapMs).toBeGreaterThan(0);

    expect(results[1]!.playerId).toBe('p2');
    expect(results[1]!.dnf).toBe(true);
    expect(results[2]!.playerId).toBe('p3');
    expect(results[2]!.dnf).toBe(true);
  });

  it('respawns a car at its last passed checkpoint after 1.5s when exceeding max off-road distance', () => {
    const state = createBalapState(makePlayers(2), track, 55, { countdownSec: 0 });
    const car = state.cars[0]!;

    // First pass checkpoint 1 so lastCheckpointIndex becomes 1
    driveAcrossCheckpoint(state, 'p1', 1);
    expect(car.lastCheckpointIndex).toBe(1);

    // Teleport far outside the track (> halfRoadWidth + maxOffRoadDist)
    car.x = -5000;
    car.y = -5000;
    const startEvs = stepBalapSimulation(state, BALAP_LIAR_CONFIG.fixedDt);
    expect(startEvs.some((e) => e.type === 'respawn_start' && e.playerId === 'p1')).toBe(true);
    expect(car.respawnTimerSec).toBeCloseTo(BALAP_LIAR_CONFIG.respawnDelaySec, 2);

    // Step 1.0s -> still respawning
    for (let i = 0; i < 60; i += 1) {
      stepBalapSimulation(state, BALAP_LIAR_CONFIG.fixedDt);
    }
    expect(car.respawnTimerSec).toBeGreaterThan(0);

    // Step another 0.6s -> respawn complete at checkpoint 1!
    let respawned = false;
    for (let i = 0; i < 36; i += 1) {
      const evs = stepBalapSimulation(state, BALAP_LIAR_CONFIG.fixedDt);
      if (evs.some((e) => e.type === 'respawn_done' && e.playerId === 'p1')) {
        respawned = true;
        break;
      }
    }
    expect(respawned).toBe(true);
    const cp1 = track.checkpoints[1]!;
    expect(car.x).toBeCloseTo(cp1.x, 3);
    expect(car.y).toBeCloseTo(cp1.y, 3);
  });

  it('is 100% deterministic from identical seed + input log and applies configurable rubber-banding', () => {
    const players = makePlayers(3);
    const runReplay = () => {
      const s = createBalapState(players, track, 2026, { countdownSec: 0 });
      for (let tick = 0; tick < 240; tick += 1) {
        if (tick === 20) setCarInput(s, 'p1', { steer: 0.45, nitro: true });
        if (tick === 80) setCarInput(s, 'p1', { steer: -0.25, nitro: false });
        if (tick === 40) setCarInput(s, 'p2', { steer: -0.6, brake: true });
        if (tick === 100) setCarInput(s, 'p2', { steer: 0.2, brake: false });
        stepBalapSimulation(s, BALAP_LIAR_CONFIG.fixedDt);
      }
      return s;
    };

    const r1 = runReplay();
    const r2 = runReplay();
    expect(r1.cars.map((c) => ({ x: c.x, y: c.y, h: c.heading, v: c.speed, n: c.nitro }))).toEqual(
      r2.cars.map((c) => ({ x: c.x, y: c.y, h: c.heading, v: c.speed, n: c.nitro })),
    );

    // Verify rubber-banding can be disabled via config
    const noRb = createBalapState(players, track, 99, {
      countdownSec: 0,
      rubberBandEnabled: false,
    });
    noRb.cars[0]!.completedLaps = 1;
    stepBalapSimulation(noRb, BALAP_LIAR_CONFIG.fixedDt);
    expect(noRb.cars[1]!.rubberBandMult).toBe(1);
  });

  it('loads all 4 JSON tracks (incl. figure-8, beach, kampung), supports deterministic random selection, and disambiguates figure-8 crossing', () => {
    expect(ALL_TRACKS.length).toBeGreaterThanOrEqual(4);
    const ids = ALL_TRACKS.map((t) => t.id);
    expect(ids).toEqual(
      expect.arrayContaining([
        'jakarta-malam',
        'simpang-delapan',
        'pantai-selatan',
        'gang-kampung',
      ]),
    );

    // Every JSON track compiles cleanly with valid checkpoints, startGrid, and pickups
    for (const def of ALL_TRACKS) {
      const compiled = compileTrack(def);
      expect(compiled.checkpoints.length).toBeGreaterThanOrEqual(4);
      expect(compiled.startGrid.length).toBe(8);
      expect(compiled.pickups.length).toBeGreaterThanOrEqual(3);
    }

    // Random selection resolves deterministically from seed
    setSelectedTrackId('random');
    expect(resolveTrackForSeed(12345).id).toBe(resolveTrackForSeed(12345).id);
    setSelectedTrackId('jakarta-malam');

    // Figure-8 crossing disambiguation: hinting branch A stays on branch A, hinting branch B stays on branch B
    const fig8 = compileTrack(getTrackDefinition('simpang-delapan'));
    const crossing = fig8.def.crossing!;
    const projA = projectPointOntoTrack(fig8, crossing.x, crossing.y, fig8.totalLength * 0.13);
    const projB = projectPointOntoTrack(fig8, crossing.x, crossing.y, fig8.totalLength * 0.63);
    expect(Math.abs(projA.progress - projB.progress)).toBeGreaterThan(0.3);
  });

  it('triggers boost pad, oil slick spin, and shield blocking oil, and replays identically via replayBalapToTick', () => {
    const players = makePlayers(2);
    const state = createBalapState(players, track, 777, { countdownSec: 0 });
    const car = state.cars[0]!;

    // 1. Trigger boost pad
    const boost = state.pickups.find((p) => p.kind === 'boost')!;
    car.x = boost.x;
    car.y = boost.y;
    const boostEvs = stepBalapSimulation(state, BALAP_LIAR_CONFIG.fixedDt);
    expect(
      boostEvs.some((e) => e.type === 'pickup_triggered' && e.kind === 'boost' && e.playerId === 'p1'),
    ).toBe(true);
    expect(car.boostPadTimerSec).toBeGreaterThan(0);

    // 2. Trigger oil slick without shield -> spins!
    const oil = state.pickups.find((p) => p.kind === 'oil')!;
    car.x = oil.x;
    car.y = oil.y;
    const oilEvs = stepBalapSimulation(state, BALAP_LIAR_CONFIG.fixedDt);
    expect(
      oilEvs.some((e) => e.type === 'pickup_triggered' && e.kind === 'oil' && !e.blocked),
    ).toBe(true);
    expect(car.oilSpinTimerSec).toBeGreaterThan(0);

    // 3. Pick up shield then hit oil -> blocked!
    const shield = state.pickups.find((p) => p.kind === 'shield')!;
    car.oilSpinTimerSec = 0;
    car.x = shield.x;
    car.y = shield.y;
    stepBalapSimulation(state, BALAP_LIAR_CONFIG.fixedDt);
    expect(car.shieldTimerSec).toBeGreaterThan(0);

    oil.cooldownSec = 0;
    car.x = oil.x;
    car.y = oil.y;
    const blockedEvs = stepBalapSimulation(state, BALAP_LIAR_CONFIG.fixedDt);
    expect(
      blockedEvs.some((e) => e.type === 'pickup_triggered' && e.kind === 'oil' && e.blocked),
    ).toBe(true);
    expect(car.oilSpinTimerSec).toBe(0);

    // 4. Deterministic input-log replay (used by slow-motion instant replay)
    const log: LoggedCarInput[] = [
      { tick: 5, playerId: 'p1', input: { steer: 0.4, nitro: true } },
      { tick: 40, playerId: 'p1', input: { steer: -0.3, nitro: false } },
      { tick: 60, playerId: 'p2', input: { steer: -0.5, brake: true } },
    ];
    const live = createBalapState(players, track, 888, { countdownSec: 0 });
    let idx = 0;
    while (live.tick < 120) {
      while (idx < log.length && log[idx]!.tick <= live.tick) {
        setCarInput(live, log[idx]!.playerId, log[idx]!.input);
        idx += 1;
      }
      stepBalapSimulation(live, BALAP_LIAR_CONFIG.fixedDt);
    }

    const replayed = replayBalapToTick(players, track, 888, { countdownSec: 0 }, log, 120);
    expect(replayed.state.cars.map((c) => ({ x: c.x, y: c.y, h: c.heading }))).toEqual(
      live.cars.map((c) => ({ x: c.x, y: c.y, h: c.heading })),
    );
  });
});
