import { describe, expect, it } from 'vitest';
import type { PlayerPublic } from '@ramean/shared';
import { KEJAR_STAGES } from './levels';
import {
  FIXED_DT,
  buildKejarSummary,
  computeKejarResults,
  createKejarKalengState,
  setKejarPlayerStick,
  stepKejarKaleng,
  triggerKejarJumpOrDive,
  triggerKejarSlideOrFizz,
  type KejarSimEvent,
} from './simulation';

function makePlayers(count = 2): PlayerPublic[] {
  const colors = ['#FF6B4A', '#4CC9F0', '#FFD23F', '#72EFDD'];
  const avatars: PlayerPublic['avatar'][] = ['ceria', 'ambis', 'kaget', 'hype'];
  return Array.from({ length: count }, (_, i) => ({
    id: `p${i + 1}`,
    name: `Pemain ${i + 1}`,
    avatar: avatars[i % avatars.length]!,
    color: colors[i % colors.length]!,
    connected: true,
    lastSeen: Date.now(),
  }));
}

describe('Kejar Kaleng 3D simulation', () => {
  it('auto-runs downhill, steers left/right, and performs 3D jump + air dive', () => {
    const state = createKejarKalengState(makePlayers(2), {
      stageId: 'kota',
      mode: 'balap',
      seed: 101,
    });
    const p1 = state.players[0]!;
    const startZ = p1.z;
    const startX = p1.x;

    setKejarPlayerStick(state, p1.id, 1, 0.5);
    const events: KejarSimEvent[] = [];

    for (let i = 0; i < 20; i += 1) {
      stepKejarKaleng(state, FIXED_DT, events);
    }

    expect(p1.z).toBeGreaterThan(startZ + 2.5);
    expect(p1.x).toBeGreaterThan(startX + 0.5);

    // Jump then air dive
    expect(triggerKejarJumpOrDive(state, p1.id, events)).toBe(true);
    expect(p1.grounded).toBe(false);
    expect(p1.vy).toBeGreaterThan(8);

    stepKejarKaleng(state, FIXED_DT, events);
    const vzBeforeDive = p1.vz;
    expect(triggerKejarJumpOrDive(state, p1.id, events)).toBe(true);
    expect(p1.diveUsed).toBe(true);
    expect(p1.vz).toBeGreaterThan(vzBeforeDive + 2);
    expect(events.some((e) => e.type === 'jump')).toBe(true);
    expect(events.some((e) => e.type === 'dive')).toBe(true);
  });

  it('slides cleanly underneath high_bar while standing upright hits it', () => {
    const state = createKejarKalengState(makePlayers(2), {
      stageId: 'kota',
      mode: 'balap',
      seed: 202,
    });
    const highBar = state.obstacles.find((o) => o.kind === 'high_bar')!;
    const p1 = state.players[0]!;
    const p2 = state.players[1]!;

    // Place p1 sliding and p2 upright right before high_bar
    p1.x = -2.2;
    p1.z = highBar.z - 2.0;
    p2.x = 2.2;
    p2.z = highBar.z - 2.0;
    state.canZ = highBar.z - 30;

    const events: KejarSimEvent[] = [];
    expect(triggerKejarSlideOrFizz(state, p1.id, events)).toBe(true);

    for (let i = 0; i < 28; i += 1) {
      stepKejarKaleng(state, FIXED_DT, events);
    }

    expect(p1.stumbleTimer).toBe(0);
    expect(p1.slidesDone).toBe(1);
    expect(p2.stumbleTimer).toBeGreaterThan(0);
  });

  it('collects soda cans, charges Fizz Turbo to 100%, and smashes crate_wall', () => {
    const state = createKejarKalengState(makePlayers(2), {
      stageId: 'kota',
      mode: 'balap',
      seed: 303,
    });
    const p1 = state.players[0]!;
    const crate = state.obstacles.find((o) => o.kind === 'crate_wall')!;
    const pickup = state.pickups[0]!;

    // Collect pickup directly
    p1.x = pickup.x;
    p1.z = pickup.z - 0.2;
    p1.y = 0;
    const events: KejarSimEvent[] = [];
    stepKejarKaleng(state, FIXED_DT, events);
    expect(pickup.collected).toBe(true);
    expect(p1.cansCollected).toBe(1);
    expect(p1.fizz).toBeGreaterThanOrEqual(25);

    // Charge full fizz and smash through crate_wall
    p1.fizz = 100;
    p1.x = crate.x;
    p1.z = crate.z - 1.4;
    state.canZ = crate.z - 30;

    expect(triggerKejarSlideOrFizz(state, p1.id, events)).toBe(true);
    expect(p1.fizzBoostTimer).toBeGreaterThan(1.5);

    for (let i = 0; i < 14; i += 1) {
      stepKejarKaleng(state, FIXED_DT, events);
    }

    expect(crate.broken).toBe(true);
    expect(p1.cratesSmashed).toBe(1);
    expect(p1.stumbleTimer).toBe(0);
    expect(events.some((e) => e.type === 'crate_smash')).toBe(true);
  });

  it('giant rolling soda can flattens & respawns in balap mode, and eliminates in bertahan mode', () => {
    // 1. Balap mode: flatten + recover ahead of can
    const raceState = createKejarKalengState(makePlayers(2), {
      stageId: 'kota',
      mode: 'balap',
      seed: 404,
    });
    const r1 = raceState.players[0]!;
    r1.z = 25;
    raceState.canZ = 24.5;
    const raceEvents: KejarSimEvent[] = [];
    stepKejarKaleng(raceState, FIXED_DT, raceEvents);

    expect(r1.flattenCount).toBe(1);
    expect(r1.flattenTimer).toBeGreaterThan(0.5);
    expect(r1.alive).toBe(true);
    expect(raceEvents.some((e) => e.type === 'flatten' && !e.eliminated)).toBe(true);

    // Step past flatten recovery
    for (let i = 0; i < 80; i += 1) {
      stepKejarKaleng(raceState, FIXED_DT, raceEvents);
    }
    expect(r1.flattenTimer).toBe(0);
    expect(r1.z).toBeGreaterThan(raceState.canZ + 4);

    // 2. Bertahan mode: one hit eliminates!
    const survState = createKejarKalengState(makePlayers(3), {
      stageId: 'kota',
      mode: 'bertahan',
      seed: 405,
    });
    const s1 = survState.players[0]!;
    s1.z = 22;
    survState.players[1]!.z = 45;
    survState.players[2]!.z = 48;
    survState.canZ = 21.5;
    const survEvents: KejarSimEvent[] = [];
    stepKejarKaleng(survState, FIXED_DT, survEvents);

    expect(s1.alive).toBe(false);
    expect(survEvents.some((e) => e.type === 'flatten' && e.eliminated)).toBe(true);
  });

  it('supports spring pads, sideways conveyors, gaps, slide tackles, and finish ranking', () => {
    // Test spring pad & gap on Proyek Jalan Layang
    const layang = createKejarKalengState(makePlayers(2), {
      stageId: 'layang',
      mode: 'balap',
      seed: 505,
    });
    const spring = layang.obstacles.find((o) => o.kind === 'spring_pad')!;
    const lp1 = layang.players[0]!;
    lp1.x = spring.x;
    lp1.z = spring.z;
    layang.canZ = spring.z - 30;
    const evts: KejarSimEvent[] = [];
    stepKejarKaleng(layang, FIXED_DT, evts);
    expect(lp1.vy).toBeGreaterThan(12);
    expect(evts.some((e) => e.type === 'bounce')).toBe(true);

    // Test conveyor push on Pabrik Soda
    const pabrik = createKejarKalengState(makePlayers(2), {
      stageId: 'pabrik',
      mode: 'balap',
      seed: 506,
    });
    const conv = pabrik.obstacles.find((o) => o.kind === 'conveyor')!;
    const pp1 = pabrik.players[0]!;
    pp1.x = 0;
    pp1.z = conv.z;
    pabrik.canZ = conv.z - 30;
    for (let i = 0; i < 15; i += 1) {
      stepKejarKaleng(pabrik, FIXED_DT, evts);
    }
    expect(Math.sign(pp1.vx)).toBe(conv.pushDir);

    // Test slide tackle + finish race
    const race = createKejarKalengState(makePlayers(2), {
      stageId: 'salju',
      mode: 'balap',
      seed: 507,
    });
    const a = race.players[0]!;
    const b = race.players[1]!;
    a.x = 0;
    a.z = 246;
    b.x = 0.9;
    b.z = 246.2;
    race.canZ = 215;

    triggerKejarSlideOrFizz(race, a.id, evts);
    for (let i = 0; i < 80; i += 1) {
      stepKejarKaleng(race, FIXED_DT, evts);
      if (race.finished) break;
    }

    expect(a.tackleCount).toBeGreaterThanOrEqual(1);
    expect(race.finished).toBe(true);
    const results = computeKejarResults(race);
    expect(results[0]?.playerId).toBe(a.id);
    expect(results[0]?.dnf).toBe(false);

    const summary = buildKejarSummary(race);
    expect(summary.stageName).toContain('Salju');
    expect(summary.awards.length).toBeGreaterThan(0);
    expect(KEJAR_STAGES.length).toBe(4);
  });
});
