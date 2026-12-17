import { describe, expect, it } from 'vitest';
import type { PlayerPublic } from '@ramean/shared';
import {
  FIXED_DT,
  buildLampuSummary,
  computeLampuResults,
  createLampuMerahState,
  getLampuPlayerProgressPct,
  setLampuPlayerStick,
  stepLampuMerah,
  triggerLampuShove,
  triggerLampuSprintOrFreeze,
  type LampuSimEvent,
} from './simulation';
import { LAMPU_STAGES } from './levels';

const MOCK_PLAYERS: PlayerPublic[] = [
  { id: 'p1', name: 'Budi', avatar: 'ceria', color: '#FF6B4A', connected: true, lastSeen: 0 },
  { id: 'p2', name: 'Siti', avatar: 'kaget', color: '#4CC9F0', connected: true, lastSeen: 0 },
];

describe('Lampu Merah 3D simulation', () => {
  it('moves forward toward finish (-Z) on stick up (y=-1) and left (-X) on stick left (x=-1)', () => {
    const state = createLampuMerahState(MOCK_PLAYERS, { stageId: 'taman', mode: 'balap' });
    const p1 = state.players[0]!;
    const startZ = p1.z;
    const startX = p1.x;
    const events: LampuSimEvent[] = [];

    setLampuPlayerStick(state, 'p1', -0.5, -1);
    for (let i = 0; i < 20; i++) stepLampuMerah(state, FIXED_DT, events);

    expect(p1.z).toBeLessThan(startZ - 1);
    expect(p1.x).toBeLessThan(startX - 0.3);
    expect(getLampuPlayerProgressPct(state, p1)).toBeGreaterThan(0);
  });

  it('zaps uncovered moving players on Red Light and protects players hidden behind cover walls', () => {
    const state = createLampuMerahState(MOCK_PLAYERS, { stageId: 'taman', mode: 'balap' });
    const p1 = state.players[0]!;
    const p2 = state.players[1]!;
    const cov = state.covers[0]!;
    const events: LampuSimEvent[] = [];

    // Force Red Light past grace period
    state.lightPhase = 'red';
    state.lightTimer = 3.0;
    state.lightElapsedInPhase = 0.5;

    // p1 out in the open and moving -> gets ZAPPED!
    p1.x = 0;
    p1.z = 22;
    p1.vz = -5;
    setLampuPlayerStick(state, 'p1', 0, -1);

    // p2 directly behind cover wall (cov.z < p2.z along ray from watcher (0, watcherZ)) -> SAFE!
    p2.x = cov.x * ((cov.z + 2.0 - state.stage.watcherZ) / (cov.z - state.stage.watcherZ));
    p2.z = cov.z + 2.0;
    p2.vx = 1.8;
    setLampuPlayerStick(state, 'p2', 0.3, 0);

    stepLampuMerah(state, FIXED_DT, events);

    expect(p1.caughtCount).toBe(1);
    expect(events.some((e) => e.type === 'zapped' && e.playerId === 'p1')).toBe(true);
    expect(p2.inCover).toBe(true);
    expect(p2.caughtCount).toBe(0);
  });

  it('supports clutch Rem Patung brake on slippery ice and awards shove-kill bonus', () => {
    const state = createLampuMerahState(MOCK_PLAYERS, { stageId: 'es', mode: 'gugur' });
    const p1 = state.players[0]!;
    const p2 = state.players[1]!;
    const events: LampuSimEvent[] = [];

    // Slide fast on ice then hit Rem Patung during Red Light
    state.lightPhase = 'red';
    state.lightTimer = 3.0;
    state.lightElapsedInPhase = 0.05; // inside grace window
    p1.vx = 0;
    p1.vz = -6.5;

    triggerLampuSprintOrFreeze(state, 'p1', events);
    expect(Math.hypot(p1.vx, p1.vz)).toBe(0);
    expect(p1.clutchFreezes).toBe(1);

    // Shove p2 into moving during Red Light after grace window
    p1.x = 0;
    p1.z = 20;
    p2.x = 0.6;
    p2.z = 20;
    triggerLampuShove(state, 'p1', events);
    expect(p2.lastShovedBy).toBe('p1');

    state.lightElapsedInPhase = 0.5;
    stepLampuMerah(state, FIXED_DT, events);
    expect(p2.caughtCount).toBe(1);
    expect(p2.lives).toBe(1);
    expect(p1.shoveKills).toBe(1);
  });

  it('completes cleanly when crossing finish line and runs all 4 themed stages', () => {
    for (const st of LAMPU_STAGES) {
      const state = createLampuMerahState(MOCK_PLAYERS, { stageId: st.id, mode: 'balap' });
      const events: LampuSimEvent[] = [];
      for (let i = 0; i < 60; i++) stepLampuMerah(state, FIXED_DT, events);
      const p1 = state.players[0]!;
      p1.z = st.finishZ - 0.1;
      stepLampuMerah(state, FIXED_DT, events);
      expect(p1.finished).toBe(true);
      const results = computeLampuResults(state);
      const summary = buildLampuSummary(state);
      expect(results[0]?.playerId).toBe('p1');
      expect(summary.stageName).toBe(st.name);
    }
  });
});
