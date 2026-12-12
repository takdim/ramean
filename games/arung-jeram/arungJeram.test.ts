import { describe, expect, it } from 'vitest';
import type { PlayerPublic } from '@ramean/shared';
import { ARUNG_JERAM_CONFIG, type ArungModeId } from './config';
import { ARUNG_RIVERS, getArungRiver, sampleRiverCenterX } from './levels';
import {
  buildArungSummary,
  computeArungResults,
  createArungState,
  getArungContextActions,
  setArungSecondaryB,
  setArungStick,
  stepArungSimulation,
  triggerArungPrimaryA,
} from './simulation';

const TEST_PLAYERS: PlayerPublic[] = [
  { id: 'p1', name: 'Budi', avatar: 'ceria', color: '#FF6B4A', connected: true, lastSeen: 0 },
  { id: 'p2', name: 'Siti', avatar: 'hype', color: '#4CC9F0', connected: true, lastSeen: 0 },
  { id: 'p3', name: 'Joko', avatar: 'ambis', color: '#FFD23F', connected: true, lastSeen: 0 },
];

function startPlayingState(riverId: 'citarik' | 'rawa' | 'lahar' | 'lampion' | 'nusantara' = 'citarik', mode: ArungModeId = 'kompak') {
  const river = getArungRiver(riverId);
  const state = createArungState(TEST_PLAYERS, river, mode, 42, {
    ...ARUNG_JERAM_CONFIG,
    countdownSec: 0,
  });
  state.raft.invulnTimer = 0;
  return state;
}

describe('Arung Jeram 3D simulation', () => {
  it('assigns alternating left/right raft seats and triggers Sync Boost on coordinated paddling', () => {
    const state = startPlayingState('citarik', 'kompak');
    expect(state.players[0]!.side).toBe('left');
    expect(state.players[1]!.side).toBe('right');
    expect(state.players[2]!.side).toBe('left');

    const ev1 = triggerArungPrimaryA(state, 'p1');
    expect(ev1.some((e) => e.type === 'paddle')).toBe(true);
    expect(state.raft.yawRate).toBeGreaterThan(0); // left paddle turns nose right

    stepArungSimulation(state, 0.15);
    const ev2 = triggerArungPrimaryA(state, 'p2');
    expect(ev2.some((e) => e.type === 'sync_boost')).toBe(true);
    expect(state.raft.syncBoostTimer).toBeGreaterThan(0);
    expect(state.totalSyncBoosts).toBe(1);
    expect(state.teamScore).toBeGreaterThanOrEqual(40);
  });

  it('supports back-paddle brake when holding joystick down + A', () => {
    const state = startPlayingState('citarik', 'kompak');
    state.raft.vs = 10;
    setArungStick(state, 'p1', 0, 0.85);
    expect(getArungContextActions(state, 'p1').primary).toBe('brake');

    const evs = triggerArungPrimaryA(state, 'p1');
    expect(evs.some((e) => e.type === 'paddle' && e.brake)).toBe(true);
    expect(state.raft.vs).toBeLessThan(10);
    expect(state.raft.yawRate).toBeLessThan(0); // braking on left pulls nose left
  });

  it('performs 3D raft hop & co-op super hop to clear low rocks and grab airborne treasure', () => {
    const state = startPlayingState('citarik', 'kompak');
    const ev1 = setArungSecondaryB(state, 'p1', true);
    expect(ev1.some((e) => e.type === 'hop' && !e.superHop)).toBe(true);
    expect(state.raft.vy).toBeGreaterThan(5);

    stepArungSimulation(state, 0.1);
    const ev2 = setArungSecondaryB(state, 'p2', true);
    expect(ev2.some((e) => e.type === 'hop' && e.superHop)).toBe(true);
    expect(state.raft.vy).toBeGreaterThanOrEqual(state.config.superHopVelocityY - 0.1);

    // Place raft over an airborne treasure while jumping
    const airTreasure = state.treasures.find((t) => t.altitude > 1.5)!;
    state.raft.s = airTreasure.s;
    state.raft.x = sampleRiverCenterX(state.river, airTreasure.s) + airTreasure.offsetX;
    state.raft.y = airTreasure.altitude;
    const stepEvs = stepArungSimulation(state, 0.016);
    expect(airTreasure.collected).toBe(true);
    expect(stepEvs.some((e) => e.type === 'treasure')).toBe(true);
  });

  it('bails water when raft is flooded and capsizes safely back to checkpoint at 100% water', () => {
    const state = startPlayingState('citarik', 'kompak');
    state.raft.checkpointS = 95;
    state.raft.s = 130;
    state.raft.waterLevel = 60;
    expect(getArungContextActions(state, 'p1').secondary).toBe('bail');

    const bailEvs = setArungSecondaryB(state, 'p1', true);
    expect(bailEvs.some((e) => e.type === 'bail')).toBe(true);
    expect(state.raft.waterLevel).toBeLessThan(60);

    // Push water to capsize via rock hit
    const rock = state.river.rocks[0]!;
    state.raft.waterLevel = 92;
    state.raft.s = rock.s;
    state.raft.x = sampleRiverCenterX(state.river, rock.s) + rock.offsetX;
    state.raft.invulnTimer = 0;
    const hitEvs = stepArungSimulation(state, 0.016);
    expect(hitEvs.some((e) => e.type === 'capsize')).toBe(true);
    expect(state.raft.capsizeTimer).toBeGreaterThan(0);

    // Advance past capsize respawn timer -> restores cleanly at checkpoint
    for (let i = 0; i < 150; i += 1) {
      stepArungSimulation(state, 0.02);
    }
    expect(state.raft.capsizeTimer).toBe(0);
    expect(state.raft.s).toBeGreaterThanOrEqual(95);
    expect(state.raft.waterLevel).toBeLessThanOrEqual(25);
  });

  it('smashes breakable logs with sync boost and whacks crocodiles with B', () => {
    const state = startPlayingState('rawa', 'kompak');
    const log = state.logs[0]!;
    state.raft.syncBoostTimer = 1.2;
    state.raft.s = log.s - 0.5;
    state.raft.x = sampleRiverCenterX(state.river, log.s) + log.offsetX;
    const evs = stepArungSimulation(state, 0.016);
    expect(log.broken).toBe(true);
    expect(evs.some((e) => e.type === 'log_break')).toBe(true);

    // Move near patrolling croc and whack with B
    const croc = state.crocs[0]!;
    state.raft.waterLevel = 0;
    state.raft.s = croc.s - 1.5;
    state.raft.x = croc.x;
    expect(getArungContextActions(state, 'p1').secondary).toBe('whack');
    const whackEvs = setArungSecondaryB(state, 'p1', true);
    expect(whackEvs.some((e) => e.type === 'whack' && e.target === 'croc')).toBe(true);
    expect(croc.knockedTimer).toBeGreaterThan(0);
    expect(state.players[0]!.crocsWhacked).toBeGreaterThanOrEqual(1);
  });

  it('rescues overboard teammates via hand pull (A) and 3D parabolic life-ring throw (B)', () => {
    const state = startPlayingState('citarik', 'kompak');
    const victim = state.players[1]!;
    victim.overboard = true;
    victim.worldX = state.raft.x + 2.2;
    victim.worldS = state.raft.s - 1.0;

    // Close range -> primary A pulls aboard
    expect(getArungContextActions(state, 'p1').primary).toBe('pull');
    const pullEvs = triggerArungPrimaryA(state, 'p1');
    expect(victim.overboard).toBe(false);
    expect(pullEvs.some((e) => e.type === 'rescue' && !e.viaRing)).toBe(true);

    // Farther range -> hold & release B launches 3D life-ring projectile and catches victim
    victim.overboard = true;
    victim.worldX = state.raft.x + 7.5;
    victim.worldS = state.raft.s - 2.0;
    expect(getArungContextActions(state, 'p1').secondary).toBe('ring');

    setArungSecondaryB(state, 'p1', true);
    expect(state.players[0]!.aimingRing).toBe(true);
    stepArungSimulation(state, 0.25);
    const throwEvs = setArungSecondaryB(state, 'p1', false);
    expect(throwEvs.some((e) => e.type === 'ring_throw')).toBe(true);
    expect(state.rings.length).toBe(1);

    let rescuedViaRing = false;
    for (let i = 0; i < 60; i += 1) {
      const sEvs = stepArungSimulation(state, 0.016);
      if (sEvs.some((e) => e.type === 'rescue' && e.viaRing)) {
        rescuedViaRing = true;
        break;
      }
    }
    expect(rescuedViaRing).toBe(true);
    expect(victim.overboard).toBe(false);
  });

  it('handles volcanic geysers, sluice gates, waterfalls, checkpoints, and finish summary across all 5 rivers', () => {
    expect(ARUNG_RIVERS).toHaveLength(5);

    const state = startPlayingState('nusantara', 'rebutan');
    // Trigger waterfall stylish drop while airborne
    const wf = state.river.waterfalls[0]!;
    state.raft.s = wf.s + 0.1;
    state.raft.y = 1.2;
    const wfEvs = stepArungSimulation(state, 0.016);
    expect(wfEvs.some((e) => e.type === 'waterfall_drop' && e.stylish)).toBe(true);
    expect(state.totalWaterfallsCleared).toBe(1);

    // Pass cleanly through sluice gate open gap
    const gate = state.gates[0]!;
    state.raft.s = gate.s;
    state.raft.x = gate.currentGapX;
    state.raft.y = 0;
    const gateEvs = stepArungSimulation(state, 0.016);
    expect(gate.passed).toBe(true);
    expect(gateEvs.some((e) => e.type === 'gate_pass')).toBe(true);

    // Cross finish line
    state.players[0]!.score += 500;
    state.raft.s = state.river.length + 1;
    const finEvs = stepArungSimulation(state, 0.016);
    expect(state.phase).toBe('finished');
    expect(state.finishedRiver).toBe(true);
    expect(finEvs.some((e) => e.type === 'finish' && e.finishedRiver)).toBe(true);

    const results = computeArungResults(state);
    expect(results[0]!.playerId).toBe('p1');
    expect(results[0]!.rank).toBe(1);
    const summary = buildArungSummary(state);
    expect(summary.finishedRiver).toBe(true);
    expect(summary.riverName).toBe('Air Terjun Nusantara');
    expect(summary.stars).toBeGreaterThanOrEqual(1);
  });

  it('supports 1 Orang 1 Perahu (solo) mode with individual rafts, solo rhythm turbo, rival slap, hopping, and race finish', () => {
    const state = startPlayingState('citarik', 'solo');
    expect(Object.keys(state.soloRafts)).toHaveLength(3);

    const r1 = state.soloRafts['p1']!;
    const r2 = state.soloRafts['p2']!;
    expect(r1).toBeDefined();
    expect(r2).toBeDefined();
    expect(r1.x).not.toBe(r2.x);

    // 3 rhythmic paddles trigger Solo Turbo on p1's personal kayak only
    let gotSoloTurbo = false;
    for (let i = 0; i < 3; i += 1) {
      const evs = triggerArungPrimaryA(state, 'p1');
      if (evs.some((e) => e.type === 'sync_boost')) gotSoloTurbo = true;
      for (let t = 0; t < 20; t += 1) stepArungSimulation(state, 0.016);
    }
    expect(gotSoloTurbo).toBe(true);
    expect(r1.syncBoostTimer).toBeGreaterThan(0);
    expect(r2.syncBoostTimer).toBe(0);

    // Put p2 next to p1 and trigger B -> rival slap!
    r2.x = r1.x + 1.8;
    r2.s = r1.s;
    const slapEvs = setArungSecondaryB(state, 'p1', true);
    expect(slapEvs.some((e) => e.type === 'whack' && e.target === 'rival')).toBe(true);
    expect(r2.waterLevel).toBeGreaterThan(0);

    // Move p2 far away and hop cleanly
    r2.x = r1.x + 6;
    r2.waterLevel = 0;
    const hopEvs = setArungSecondaryB(state, 'p2', true);
    expect(hopEvs.some((e) => e.type === 'hop')).toBe(true);
    expect(r2.vy).toBeGreaterThan(0);

    // p2 crosses finish line first -> starts grace timer & ranks #1
    r2.s = state.river.length + 0.5;
    stepArungSimulation(state, 0.016);
    expect(state.players.find((pl) => pl.id === 'p2')!.finishRank).toBe(1);
    expect(state.soloFinishGraceTimer).not.toBeNull();

    // Finish remaining grace timer
    for (let i = 0; i < 800; i += 1) {
      stepArungSimulation(state, 0.02);
      if (state.phase === 'finished') break;
    }
    expect(state.phase).toBe('finished');
    const results = computeArungResults(state);
    expect(results[0]!.playerId).toBe('p2');
    expect(results[0]!.rank).toBe(1);
    expect(results[0]!.dnf).toBe(false);
    expect(buildArungSummary(state).mode).toBe('solo');
  });
});
