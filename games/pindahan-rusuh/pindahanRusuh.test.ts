import { describe, expect, it } from 'vitest';
import type { PlayerPublic } from '@ramean/shared';
import {
  FIXED_DT,
  buildPindahanSummary,
  computePindahanResults,
  createPindahanRusuhState,
  setPindahanPlayerStick,
  stepPindahanRusuh,
  triggerPindahanGrabOrThrow,
  triggerPindahanJumpOrSlap,
  type PindahanSimEvent,
} from './simulation';
import { PINDAHAN_STAGES } from './levels';

const MOCK_PLAYERS: PlayerPublic[] = [
  { id: 'p1', name: 'Budi', avatar: 'ceria', color: '#FF6B4A', connected: true, lastSeen: 0 },
  { id: 'p2', name: 'Siti', avatar: 'kaget', color: '#4CC9F0', connected: true, lastSeen: 0 },
];

describe('Pindahan Rusuh 3D simulation', () => {
  it('maps joystick directions directly to screen/camera axes', () => {
    const state = createPindahanRusuhState(MOCK_PLAYERS, { stageId: 'rumah', mode: 'coop' });
    const p1 = state.players[0]!;
    p1.x = 0;
    p1.z = 4.2;
    const events: PindahanSimEvent[] = [];

    // Push left (x=-1) -> moves -X
    setPindahanPlayerStick(state, 'p1', -1, 0);
    for (let i = 0; i < 15; i++) stepPindahanRusuh(state, FIXED_DT, events);
    expect(p1.x).toBeLessThan(-0.5);

    // Push up (y=-1) -> moves -Z (deeper into house)
    const zBefore = p1.z;
    setPindahanPlayerStick(state, 'p1', 0, -1);
    for (let i = 0; i < 15; i++) stepPindahanRusuh(state, FIXED_DT, events);
    expect(p1.z).toBeLessThan(zBefore - 0.5);
  });

  it('allows grabbing a light item, throwing it through a glass window, and delivering into the truck', () => {
    const state = createPindahanRusuhState(MOCK_PLAYERS, { stageId: 'rumah', mode: 'coop' });
    const p1 = state.players[0]!;
    const item = state.items.find((it) => !it.heavy)!;
    const win = state.walls.find((w) => w.kind === 'window')!;
    const events: PindahanSimEvent[] = [];

    // Place player and light item just north of the breakable front glass window, facing south (+Z)
    item.x = win.x;
    item.z = win.z - 1.1;
    p1.x = win.x;
    p1.z = win.z - 1.6;
    p1.facingX = 0;
    p1.facingZ = 1;

    triggerPindahanGrabOrThrow(state, 'p1', events);
    expect(p1.holdingItemId).toBe(item.id);

    // Aim south through the window and throw!
    setPindahanPlayerStick(state, 'p1', 0, 1);
    triggerPindahanGrabOrThrow(state, 'p1', events);
    expect(p1.holdingItemId).toBeNull();

    for (let i = 0; i < 90; i++) stepPindahanRusuh(state, FIXED_DT, events);
    expect(win.broken).toBe(true);
    expect(events.some((e) => e.type === 'window_smash')).toBe(true);
    expect(p1.windowThrows).toBe(1);

    // Deliver item into the truck zone
    const truck = state.trucks[0]!;
    item.x = truck.x;
    item.z = truck.z;
    stepPindahanRusuh(state, FIXED_DT, events);
    expect(item.delivered).toBe(true);
    expect(state.totalDelivered).toBe(1);
    expect(events.some((e) => e.type === 'deliver')).toBe(true);
  });

  it('supports 2-player co-op heavy lifting and bonus points on delivery', () => {
    const state = createPindahanRusuhState(MOCK_PLAYERS, { stageId: 'rumah', mode: 'coop' });
    const heavy = state.items.find((it) => it.heavy)!;
    const p1 = state.players[0]!;
    const p2 = state.players[1]!;
    const events: PindahanSimEvent[] = [];

    p1.x = heavy.x - 0.7;
    p1.z = heavy.z;
    p2.x = heavy.x + 0.7;
    p2.z = heavy.z;

    triggerPindahanGrabOrThrow(state, 'p1', events);
    expect(heavy.carrierIds).toEqual(['p1']);

    triggerPindahanGrabOrThrow(state, 'p2', events);
    expect(heavy.carrierIds).toEqual(['p1', 'p2']);
    expect(p1.coopLifts).toBeGreaterThanOrEqual(1);
    expect(p2.coopLifts).toBeGreaterThanOrEqual(1);

    // Move right into the truck bed together
    const truck = state.trucks[0]!;
    p1.x = truck.x - 0.5;
    p1.z = truck.z;
    p2.x = truck.x + 0.5;
    p2.z = truck.z;
    heavy.x = truck.x;
    heavy.z = truck.z;
    stepPindahanRusuh(state, FIXED_DT, events);
    expect(heavy.delivered).toBe(true);
    expect(state.coopLiftDeliveries).toBe(1);
  });

  it('banishes patrolling cats/ghosts when slapped and lets rivals steal items in rival mode', () => {
    const kosan = createPindahanRusuhState(MOCK_PLAYERS, { stageId: 'kosan', mode: 'rival' });
    const p1 = kosan.players[0]!;
    const p2 = kosan.players[1]!;
    const cat = kosan.pests[0]!;
    const events: PindahanSimEvent[] = [];

    p1.x = cat.x - 0.9;
    p1.z = cat.z;
    triggerPindahanJumpOrSlap(kosan, 'p1', events);
    expect(cat.banishTimer).toBeGreaterThan(0);
    expect(p1.slapsLanded).toBe(1);

    // Rival slap knocks held item away from opponent
    const light = kosan.items.find((it) => !it.heavy)!;
    p2.x = light.x;
    p2.z = light.z + 0.5;
    triggerPindahanGrabOrThrow(kosan, 'p2', events);
    expect(p2.holdingItemId).toBe(light.id);

    p1.slapCooldown = 0;
    p1.x = p2.x - 0.8;
    p1.z = p2.z;
    triggerPindahanJumpOrSlap(kosan, 'p1', events);
    expect(p2.holdingItemId).toBeNull();
    expect(p2.stunTimer).toBeGreaterThan(0);
  });

  it('initializes and runs all 4 themed stages cleanly and produces summary/results', () => {
    for (const st of PINDAHAN_STAGES) {
      const state = createPindahanRusuhState(MOCK_PLAYERS, { stageId: st.id, mode: 'coop' });
      const events: PindahanSimEvent[] = [];
      for (let i = 0; i < 60; i++) stepPindahanRusuh(state, FIXED_DT, events);
      const results = computePindahanResults(state);
      const summary = buildPindahanSummary(state);
      expect(results).toHaveLength(2);
      expect(summary.stageName).toBe(st.name);
    }
  });
});
