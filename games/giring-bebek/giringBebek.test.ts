import { describe, expect, it } from 'vitest';
import type { PlayerPublic } from '@ramean/shared';
import { createSeededRng } from '../_shared/prng';
import {
  GIRING_BEBEK_CONFIG,
  GIRING_FARMS,
  GIRING_FARM_LIST,
  computeDuckCount,
  getSelectedGiringFarm,
  setSelectedGiringFarm,
  type GiringFarmId,
} from './config';
import { GiringBebekRenderer } from './renderer';
import {
  applyPickupEffectPure,
  buildGiringSummary,
  checkOneWayGateEntryPure,
  computeCoopStars,
  computeFleeForcePure,
  createGiringState,
  getPenGateInfo,
  isPointInsidePen,
  replayGiringMatch,
  setGiringStick,
  stepGiringSimulation,
  triggerGiringActionPure,
  type LoggedGiringInput,
} from './simulation';

function makePlayers(count: number): PlayerPublic[] {
  const names = ['Udin', 'Sasa', 'Bimo', 'Kiki', 'Rara', 'Dito', 'Tia', 'Gani'];
  const colors = [
    '#FF6B4A',
    '#4CC9F0',
    '#FCD03D',
    '#2EC4B6',
    '#A855F7',
    '#FB7185',
    '#84CC16',
    '#F97316',
  ];
  return Array.from({ length: count }, (_, i) => ({
    id: `p${i + 1}`,
    name: names[i] ?? `P${i + 1}`,
    avatar: 'ceria',
    color: colors[i] ?? '#FF6B4A',
    connected: true,
    lastSeen: 0,
  }));
}

describe('Giring Bebek deterministic boids, gates, predators, pickups, and modes', () => {
  it('produces identical duck positions after 60s from the same seed and input log', () => {
    const players = makePlayers(4);
    expect(computeDuckCount(4)).toBe(20);
    expect(computeDuckCount(8)).toBe(28);

    const log: LoggedGiringInput[] = [
      { tick: 10, playerId: 'p1', kind: 'stick', x: 1, y: 0.2 },
      { tick: 45, playerId: 'p2', kind: 'stick', x: -0.8, y: 0.5 },
      { tick: 90, playerId: 'p1', kind: 'kwek' },
      { tick: 180, playerId: 'p3', kind: 'stick', x: 0.4, y: -1 },
      { tick: 400, playerId: 'p4', kind: 'kwek' },
      { tick: 1200, playerId: 'p1', kind: 'stick', x: -0.6, y: -0.6 },
      { tick: 2100, playerId: 'p2', kind: 'kwek' },
    ];

    // 60 seconds at 60 Hz = 3600 ticks
    const run1 = replayGiringMatch(
      players,
      424242,
      { mode: 'rebutan', preset: 'rusuh', configOverrides: { countdownSec: 0 } },
      log,
      3600,
    );
    const run2 = replayGiringMatch(
      players,
      424242,
      { mode: 'rebutan', preset: 'rusuh', configOverrides: { countdownSec: 0 } },
      log,
      3600,
    );

    expect(run1.ducks.map((d) => ({ id: d.id, x: d.x, y: d.y, penId: d.penId }))).toEqual(
      run2.ducks.map((d) => ({ id: d.id, x: d.x, y: d.y, penId: d.penId })),
    );
    expect(run1.pens.map((p) => p.duckCount)).toEqual(run2.pens.map((p) => p.duckCount));
    expect(run1.predator).toEqual(run2.predator);
  });

  it('enforces one-way gate entry, scores +1 for pen owner, and prevents penned ducks from leaving', () => {
    const state = createGiringState(makePlayers(2), 101, {
      mode: 'rebutan',
      preset: 'normal',
      configOverrides: { countdownSec: 0 },
    });
    const leftPen = state.pens[0]!;
    const gate = getPenGateInfo(leftPen);

    // Pure gate check: crossing outside -> inside through gate succeeds
    expect(
      checkOneWayGateEntryPure(
        gate.cx + 12,
        gate.cy,
        gate.cx - 8,
        gate.cy,
        leftPen,
        GIRING_BEBEK_CONFIG.duckRadius,
      ),
    ).toBe(true);

    // Pure gate check: crossing inside -> outside is rejected
    expect(
      checkOneWayGateEntryPure(
        gate.cx - 16,
        gate.cy,
        gate.cx + 8,
        gate.cy,
        leftPen,
        GIRING_BEBEK_CONFIG.duckRadius,
      ),
    ).toBe(false);

    // Simulate a free duck moving directly through the open gate
    const duck = state.ducks[0]!;
    duck.penId = null;
    duck.x = gate.cx + 4;
    duck.y = gate.cy;
    duck.vx = -160;
    duck.vy = 0;

    // Put player p1 right outside to push duck into pen
    state.players[0]!.x = gate.cx + 45;
    state.players[0]!.y = gate.cy;

    let scored = false;
    for (let i = 0; i < 30; i += 1) {
      const evs = stepGiringSimulation(state, GIRING_BEBEK_CONFIG.fixedDt);
      if (evs.some((e) => e.type === 'duck_scored' && e.penId === leftPen.id)) {
        scored = true;
        break;
      }
    }
    expect(scored).toBe(true);
    expect(duck.penId).toBe(leftPen.id);
    expect(leftPen.duckCount).toBeGreaterThanOrEqual(1);
    expect(state.players[0]!.roundScore).toBeGreaterThanOrEqual(1);

    // Now aggressively force outward velocity on the penned duck for 120 ticks -> must NEVER leave!
    for (let i = 0; i < 120; i += 1) {
      duck.vx = 400;
      duck.vy = 0;
      stepGiringSimulation(state, GIRING_BEBEK_CONFIG.fixedDt);
      expect(duck.penId).toBe(leftPen.id);
      expect(isPointInsidePen(duck.x, duck.y, leftPen, 0)).toBe(true);
    }
  });

  it('runs predator state machine: Kucing tired state and Serigala duck drop on player/Kwek hit within 1.5s', () => {
    // 1) Kucing: idle -> telegraph -> chase -> tired -> flee -> idle
    const catState = createGiringState(makePlayers(2), 202, {
      mode: 'rebutan',
      preset: 'normal',
      configOverrides: {
        countdownSec: 0,
        catSpawnIntervalSec: 0.5,
        catActiveDurationSec: 1.0,
        predatorTelegraphSec: 0.5,
        catTiredDurationSec: 0.5,
      },
    });
    catState.nextPredatorTimerSec = 0.05;

    const seenStates = new Set<string>();
    for (let i = 0; i < 360; i += 1) {
      stepGiringSimulation(catState, GIRING_BEBEK_CONFIG.fixedDt);
      seenStates.add(catState.predator.state);
    }
    expect(seenStates.has('telegraph')).toBe(true);
    expect(seenStates.has('chase')).toBe(true);
    expect(seenStates.has('tired')).toBe(true);
    expect(seenStates.has('flee')).toBe(true);

    // 2) Serigala grab & rescue drop on Kwek! hit within 1.5s
    const wolfState = createGiringState(makePlayers(2), 303, {
      mode: 'rebutan',
      preset: 'rusuh',
      configOverrides: { countdownSec: 0, predatorTelegraphSec: 0.1 },
    });
    const targetDuck = wolfState.ducks[0]!;
    // Place targetDuck isolated away from central flock so Serigala specifically targets it
    targetDuck.x = 260;
    targetDuck.y = 140;
    targetDuck.penId = null;

    wolfState.predator.kind = 'serigala';
    wolfState.predator.state = 'chase';
    wolfState.predator.x = 272;
    wolfState.predator.y = 140;

    // Move players far first so wolf grabs duck cleanly
    wolfState.players[0]!.x = 600;
    wolfState.players[0]!.y = 500;
    wolfState.players[1]!.x = 900;
    wolfState.players[1]!.y = 500;

    let grabbed = false;
    for (let i = 0; i < 30; i += 1) {
      const evs = stepGiringSimulation(wolfState, GIRING_BEBEK_CONFIG.fixedDt);
      if (evs.some((e) => e.type === 'predator_grabbed')) {
        grabbed = true;
        break;
      }
    }
    expect(grabbed).toBe(true);
    expect(wolfState.predator.state).toBe('grab');
    const grabbedDuckId = wolfState.predator.grabbedDuckId!;
    const grabbedDuck = wolfState.ducks.find((d) => d.id === grabbedDuckId)!;
    expect(grabbedDuck.grabbed).toBe(true);

    // Position player p1 within Kwek! radius (well under 1.5s grab window) and trigger Kwek!
    wolfState.players[0]!.x = wolfState.predator.x - 100;
    wolfState.players[0]!.y = wolfState.predator.y;
    const rescueEvs = triggerGiringActionPure(wolfState, 'p1');
    expect(rescueEvs.some((e) => e.type === 'duck_saved')).toBe(true);
    expect(grabbedDuck.grabbed).toBe(false);
    expect(wolfState.predator.state).toBe('flee');
    expect(wolfState.players[0]!.ducksSaved).toBe(1);
  });

  it('applies Jagung, Peluit, and Pagar pickup effects accurately', () => {
    const state = createGiringState(makePlayers(2), 404, {
      mode: 'rebutan',
      preset: 'normal',
      configOverrides: { countdownSec: 0 },
    });
    const p1 = state.players[0]!;
    p1.x = 500;
    p1.y = 350;
    p1.facingX = 1;
    p1.facingY = 0;

    // Jagung attracts nearby ducks
    applyPickupEffectPure(state, p1, { id: 1, kind: 'jagung', x: 600, y: 350 });
    expect(state.jagungEffects.length).toBe(1);
    expect(state.jagungEffects[0]!.remainingSec).toBe(GIRING_BEBEK_CONFIG.jagungDurationSec);

    // Peluit targets up to 8 nearest ducks
    applyPickupEffectPure(state, p1, { id: 2, kind: 'peluit', x: 500, y: 350 });
    expect(state.peluitEffects.length).toBe(1);
    expect(state.peluitEffects[0]!.duckIds.length).toBe(8);

    // Pagar places a temporary 6s fence segment
    applyPickupEffectPure(state, p1, { id: 3, kind: 'pagar', x: 500, y: 350 });
    expect(state.tempFences.length).toBe(1);
    expect(state.tempFences[0]!.remainingSec).toBe(GIRING_BEBEK_CONFIG.pagarDurationSec);

    // Flee force falls off linearly with distance
    const near = computeFleeForcePure(120, 100, 100, 100, 100, 1);
    const far = computeFleeForcePure(180, 100, 100, 100, 100, 1);
    expect(near.fx).toBeGreaterThan(far.fx);
    expect(far.fx).toBeGreaterThan(0);
  });

  it('supports Kerja Bareng stars and Si Kucing rotating cat player with Terkam scoring', () => {
    expect(computeCoopStars(5, 12)).toBe(0);
    expect(computeCoopStars(7, 12)).toBe(1);
    expect(computeCoopStars(10, 12)).toBe(2);
    expect(computeCoopStars(12, 12)).toBe(3);

    const catMode = createGiringState(makePlayers(4), 505, {
      mode: 'si-kucing',
      preset: 'normal',
      configOverrides: { countdownSec: 0, roundDurationSec: 5, roundIntermissionSec: 0.1 },
    });
    const catP = catMode.players.find((p) => p.isCat)!;
    expect(catP.playerId).toBe('p1');
    expect(catMode.pens.length).toBe(3); // 3 herder pens, cat has no pen

    // Place a free duck next to cat and trigger Terkam! -> +1 score for cat!
    const d0 = catMode.ducks[0]!;
    d0.x = catP.x + 50;
    d0.y = catP.y;
    d0.penId = null;
    const evs = triggerGiringActionPure(catMode, catP.playerId);
    expect(evs.some((e) => e.type === 'kwek_pulse' && e.isCatDash)).toBe(true);
    expect(evs.some((e) => e.type === 'cat_scared_duck')).toBe(true);
    expect(catP.roundScore).toBeGreaterThanOrEqual(1);

    // Cat player cannot enter pens
    const targetPen = catMode.pens[0]!;
    catP.x = targetPen.x + targetPen.w * 0.5;
    catP.y = targetPen.y + targetPen.h * 0.5;
    stepGiringSimulation(catMode, GIRING_BEBEK_CONFIG.fixedDt);
    expect(isPointInsidePen(catP.x, catP.y, targetPen, 5)).toBe(false);

    // Finish round 1 and verify round 2 rotates cat to p2
    catMode.timeRemainingSec = 0.01;
    stepGiringSimulation(catMode, GIRING_BEBEK_CONFIG.fixedDt);
    expect(catMode.phase).toBe('round_end');
    for (let i = 0; i < 10; i += 1) {
      stepGiringSimulation(catMode, GIRING_BEBEK_CONFIG.fixedDt);
    }
    expect(catMode.round).toBe(2);
    expect(catMode.players.find((p) => p.isCat)?.playerId).toBe('p2');

    const summary = buildGiringSummary(catMode);
    expect(summary.rounds.length).toBe(1);
  });

  it('keeps zero ducks stuck inside walls or pens after 10,000 random simulation steps', () => {
    const players = makePlayers(8);
    const state = createGiringState(players, 99999, {
      mode: 'rebutan',
      preset: 'rusuh',
      configOverrides: { countdownSec: 0, roundDurationSec: 300, totalRounds: 1 },
    });
    const inputRng = createSeededRng(123456);

    for (let step = 0; step < 10000; step += 1) {
      if (step % 20 === 0) {
        for (const pl of players) {
          setGiringStick(state, pl.id, inputRng.range(-1, 1), inputRng.range(-1, 1));
          if (inputRng.next() < 0.15) {
            triggerGiringActionPure(state, pl.id);
          }
        }
      }
      stepGiringSimulation(state, GIRING_BEBEK_CONFIG.fixedDt);
      if (state.phase === 'finished') break;
    }

    const cfg = state.config;
    for (const d of state.ducks) {
      expect(Number.isFinite(d.x)).toBe(true);
      expect(Number.isFinite(d.y)).toBe(true);
      if (d.carriedOff || d.grabbed) continue;

      // Strictly inside arena walls
      expect(d.x).toBeGreaterThanOrEqual(cfg.duckRadius);
      expect(d.x).toBeLessThanOrEqual(cfg.worldWidth - cfg.duckRadius);
      expect(d.y).toBeGreaterThanOrEqual(cfg.duckRadius);
      expect(d.y).toBeLessThanOrEqual(cfg.worldHeight - cfg.duckRadius);

      if (d.penId !== null) {
        const pen = state.pens.find((p) => p.id === d.penId)!;
        expect(isPointInsidePen(d.x, d.y, pen, 0)).toBe(true);
      } else {
        for (const pen of state.pens) {
          expect(isPointInsidePen(d.x, d.y, pen, 2)).toBe(false);
        }
      }
    }
  });

  it('provides 4 distinct 3D farm themes with selector helpers and persists farm in state & summary', () => {
    const farmIds: GiringFarmId[] = ['padang_pagi', 'sawah_senja', 'kebun_lumpur', 'ranch_malam'];
    expect(GIRING_FARM_LIST.map((f) => f.id)).toEqual(farmIds);
    expect(GIRING_FARMS.kebun_lumpur.isRainy).toBe(true);
    expect(GIRING_FARMS.ranch_malam.isNight).toBe(true);
    expect(GIRING_FARMS.ranch_malam.hasFireflies).toBe(true);

    const prevFarm = getSelectedGiringFarm();
    setSelectedGiringFarm('ranch_malam');
    expect(getSelectedGiringFarm()).toBe('ranch_malam');

    const state = createGiringState(makePlayers(2), 707, {
      mode: 'rebutan',
      preset: 'normal',
      farm: getSelectedGiringFarm(),
      configOverrides: { countdownSec: 0 },
    });
    expect(state.farm).toBe('ranch_malam');
    const summary = buildGiringSummary(state);
    expect(summary.farm).toBe('ranch_malam');

    setSelectedGiringFarm(prevFarm);
  });

  it('spawns Golden (+2 pts) & Cheeky ducks, animates pen gate & celebration, and applies Sepatu speed boost', () => {
    const state = createGiringState(makePlayers(4), 808, {
      mode: 'rebutan',
      preset: 'normal',
      configOverrides: { countdownSec: 0 },
    });
    const goldenDuck = state.ducks.find((d) => d.variant === 'golden');
    const cheekyDuck = state.ducks.find((d) => d.variant === 'cheeky');
    expect(goldenDuck).toBeDefined();
    expect(cheekyDuck).toBeDefined();

    // Guide golden duck directly into p1's pen
    const pen = state.pens[0]!;
    const gate = getPenGateInfo(pen);
    const owner = state.players[0]!;
    goldenDuck!.penId = null;
    goldenDuck!.x = gate.cx + 4;
    goldenDuck!.y = gate.cy;
    goldenDuck!.vx = -170;
    goldenDuck!.vy = 0;
    owner.x = gate.cx + 42;
    owner.y = gate.cy;

    let scoredEvent: { points: number; variant: string } | null = null;
    for (let i = 0; i < 30; i += 1) {
      const evs = stepGiringSimulation(state, GIRING_BEBEK_CONFIG.fixedDt);
      const hit = evs.find((e) => e.type === 'duck_scored' && e.variant === 'golden');
      if (hit && hit.type === 'duck_scored') {
        scoredEvent = { points: hit.points, variant: hit.variant };
        break;
      }
    }

    expect(scoredEvent).toEqual({ points: 2, variant: 'golden' });
    expect(owner.roundScore).toBeGreaterThanOrEqual(2);
    expect(owner.goldenDucksPenned).toBe(1);
    expect(owner.mood).toBe('grin');
    expect(pen.gateOpenSec).toBeGreaterThan(0);
    expect(goldenDuck!.celebrateSec).toBeGreaterThan(0);

    // Sepatu pickup boosts player speed cleanly
    applyPickupEffectPure(state, owner, { id: 99, kind: 'sepatu', x: owner.x, y: owner.y });
    expect(owner.speedBoostSec).toBe(GIRING_BEBEK_CONFIG.sepatuDurationSec);
    setGiringStick(state, owner.playerId, 1, 0);
    for (let i = 0; i < 20; i += 1) {
      stepGiringSimulation(state, GIRING_BEBEK_CONFIG.fixedDt);
    }
    expect(owner.vx).toBeGreaterThan(GIRING_BEBEK_CONFIG.playerSpeed * 1.15);
  });

  it('updates herder mood & speech on KWEK and predator telegraph, and guards renderer safely without WebGL', () => {
    const state = createGiringState(makePlayers(2), 909, {
      mode: 'rebutan',
      preset: 'rusuh',
      farm: 'sawah_senja',
      configOverrides: { countdownSec: 0 },
    });

    const p1 = state.players[0]!;
    triggerGiringActionPure(state, p1.playerId);
    expect(p1.mood).toBe('excited');
    expect(p1.speechText).toBeTruthy();

    // Force Serigala telegraph -> herders look shocked!
    state.nextPredatorToggleWolf = true;
    state.nextPredatorTimerSec = 0.01;
    stepGiringSimulation(state, GIRING_BEBEK_CONFIG.fixedDt);
    expect(state.predator.kind).toBe('serigala');
    expect(state.predator.state).toBe('telegraph');
    expect(p1.mood).toBe('shocked');
    expect(p1.speechText).toBe('AWAS SERIGALA!');

    // Renderer guards null/missing WebGL cleanly
    const renderer = new GiringBebekRenderer();
    expect(() => renderer.mount(null as unknown as HTMLElement)).not.toThrow();
    expect(() => renderer.stepVisuals(state, 1 / 60)).not.toThrow();
    expect(() => renderer.render(state, false)).not.toThrow();
    expect(() => renderer.unmount()).not.toThrow();
  });
});
