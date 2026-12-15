import { describe, expect, it } from 'vitest';
import type { GameResult, HostFeedbackPayload, PlayerPublic } from '@ramean/shared';
import operMerconGame, {
  OPER_ARENAS,
  OperMerconGame,
  getLastOperMerconSummary,
} from './index';
import {
  FIXED_DT,
  buildOperSummary,
  computeOperResults,
  createOperMerconState,
  getBombHeldByPlayer,
  setOperPlayerStick,
  stepOperMercon,
  triggerOperJump,
  triggerOperPrimaryAction,
  type OperSimEvent,
} from './simulation';

const MOCK_PLAYERS: PlayerPublic[] = [
  { id: 'p1', name: 'Bimo', avatar: 'ceria', color: '#FF6B4A', connected: true, lastSeen: 0 },
  { id: 'p2', name: 'Sasa', avatar: 'centil', color: '#4CC9F0', connected: true, lastSeen: 0 },
  { id: 'p3', name: 'Raka', avatar: 'ambis', color: '#2EC4B6', connected: true, lastSeen: 0 },
  { id: 'p4', name: 'Dina', avatar: 'hype', color: '#FFD23F', connected: true, lastSeen: 0 },
];

describe('Oper Mercon 3D', () => {
  it('exposes valid GameModule metadata and 4 distinct themed arenas', () => {
    expect(operMerconGame.meta.id).toBe('oper-mercon');
    expect(operMerconGame.meta.controllerType).toBe('joystick+2buttons');
    expect(operMerconGame.meta.previewImage).toBe('/previews/oper-mercon.jpg');
    expect(OPER_ARENAS.length).toBe(4);
    expect(OPER_ARENAS.find((a) => a.id === 'alun')!.bouncePads.length).toBe(4);
    expect(OPER_ARENAS.find((a) => a.id === 'gudang')!.conveyors.length).toBe(4);
    expect(OPER_ARENAS.find((a) => a.id === 'portal')!.portals.length).toBe(2);
    expect(OPER_ARENAS.find((a) => a.id === 'pulau')!.hazardPits.length).toBe(4);
  });

  it('spawns 2 simultaneous bombs for 6+ players and handles contact clutch pass', () => {
    const sixPlayers: PlayerPublic[] = [
      ...MOCK_PLAYERS,
      { id: 'p5', name: 'Eko', avatar: 'kalem', color: '#B388FF', connected: true, lastSeen: 0 },
      { id: 'p6', name: 'Lina', avatar: 'malu', color: '#FF80AB', connected: true, lastSeen: 0 },
    ];
    const bigState = createOperMerconState(sixPlayers, { arenaId: 'alun', seed: 42 });
    expect(bigState.bombs.length).toBe(2);

    const state = createOperMerconState(MOCK_PLAYERS, { arenaId: 'alun', seed: 7 });
    expect(state.bombs.length).toBe(1);
    const bomb = state.bombs[0]!;
    const holder = state.players.find((p) => p.id === bomb.holderId)!;
    const target = state.players.find((p) => p.id !== holder.id)!;

    // Position right next to target with clutch fuse (< 2.5s) and immunity expired
    bomb.fuseLeft = 1.8;
    bomb.transferImmunity = 0;
    holder.x = 2;
    holder.z = 2;
    target.x = 2.6;
    target.z = 2;

    const events: OperSimEvent[] = [];
    stepOperMercon(state, FIXED_DT, events);

    expect(bomb.holderId).toBe(target.id);
    expect(holder.clutchPasses).toBe(1);
    expect(holder.score).toBeGreaterThanOrEqual(85);
    expect(events.some((e) => e.type === 'pass' && e.isClutch)).toBe(true);
  });

  it('supports parabolic 3D throw hit and dash deflect back to thrower', () => {
    const state = createOperMerconState(MOCK_PLAYERS, { arenaId: 'alun', seed: 99 });
    const bomb = state.bombs[0]!;
    const holder = state.players.find((p) => p.id === bomb.holderId)!;
    const target = state.players.find((p) => p.id !== holder.id)!;

    // Move others out of the way
    for (const p of state.players) {
      if (p.id !== holder.id && p.id !== target.id) {
        p.x = -8;
        p.z = -5;
      }
    }

    holder.x = -2;
    holder.z = 3;
    holder.facingX = 1;
    holder.facingZ = 0;
    target.x = 2.2;
    target.z = 3;
    target.facingX = -1;
    target.facingZ = 0;

    const events: OperSimEvent[] = [];
    triggerOperPrimaryAction(state, holder.id, events);
    expect(bomb.state).toBe('thrown');
    expect(events.some((e) => e.type === 'throw')).toBe(true);

    // Target dashes right as bomb arrives -> Deflect!
    triggerOperPrimaryAction(state, target.id, events);
    for (let i = 0; i < 20; i += 1) {
      stepOperMercon(state, FIXED_DT, events);
      if (target.deflects > 0) break;
    }
    expect(target.deflects).toBe(1);
    expect(events.some((e) => e.type === 'deflect' && e.playerId === target.id)).toBe(true);
  });

  it('activates bounce pads, warp portals, conveyors, and 3D jumps', () => {
    // Bounce pad on Alun-Alun
    const alun = createOperMerconState(MOCK_PLAYERS, { arenaId: 'alun', seed: 11 });
    const p1 = alun.players[0]!;
    const pad = alun.arena.bouncePads[0]!;
    p1.x = pad.x;
    p1.z = pad.z;
    const events: OperSimEvent[] = [];
    stepOperMercon(alun, FIXED_DT, events);
    expect(p1.vy).toBeGreaterThan(8);
    expect(events.some((e) => e.type === 'bounce')).toBe(true);

    // Warp portal on Taman Portal Neon
    const portalState = createOperMerconState(MOCK_PLAYERS, { arenaId: 'portal', seed: 12 });
    const p2 = portalState.players[0]!;
    const pair = portalState.arena.portals[0]!;
    p2.x = pair.a.x;
    p2.z = pair.a.z;
    const pEvents: OperSimEvent[] = [];
    stepOperMercon(portalState, FIXED_DT, pEvents);
    expect(Math.hypot(p2.x - pair.b.x, p2.z - pair.b.z)).toBeLessThan(1.0);
    expect(pEvents.some((e) => e.type === 'portal')).toBe(true);

    // Jump & conveyor on Gudang Petasan
    const gudang = createOperMerconState(MOCK_PLAYERS, { arenaId: 'gudang', seed: 13 });
    const p3 = gudang.players[1]!;
    const conv = gudang.arena.conveyors[0]!;
    p3.x = conv.x;
    p3.z = conv.z;
    const gEvents: OperSimEvent[] = [];
    stepOperMercon(gudang, FIXED_DT, gEvents);
    expect(p3.vx).toBeGreaterThan(0);
    triggerOperJump(gudang, p3.id, gEvents);
    expect(p3.vy).toBeGreaterThan(8);
  });

  it('completes a full OperMerconGame lifecycle in Panas mode and builds podium summary', () => {
    const game = new OperMerconGame({ countdownSec: 0.2, panasDurationSec: 4 }, 'alun', 'panas');
    let finalResults: GameResult[] | null = null;
    const feedbacks: HostFeedbackPayload[] = [];

    game.mount(null as unknown as HTMLElement, {
      sendFeedback: (payload) => feedbacks.push(payload),
      playSfx: () => {},
      isReduceMotion: () => false,
      onGameComplete: (res) => {
        finalResults = res;
      },
    });

    game.start(MOCK_PLAYERS);
    for (let i = 0; i < 120; i += 1) {
      game.onInput('p1', { type: 'joystick', x: 0.7, y: 0.2, angle: 0, force: 0.7 });
      if (i === 15) {
        game.onInput('p1', { type: 'button', buttonId: 'a', pressed: true });
      }
      game.update(0.06);
    }

    expect(finalResults).not.toBeNull();
    expect(finalResults!.length).toBe(4);
    expect(getLastOperMerconSummary()).not.toBeNull();
    expect(feedbacks.some((f) => f.type === 'arena:state')).toBe(true);

    // Also verify eliminasi detonation & results calculation
    const elimState = createOperMerconState(MOCK_PLAYERS.slice(0, 2), {
      arenaId: 'pulau',
      mode: 'eliminasi',
      seed: 55,
    });
    const ev: OperSimEvent[] = [];
    setOperPlayerStick(elimState, 'p1', 0.5, 0);
    elimState.bombs[0]!.fuseLeft = 0.01;
    const holderId = elimState.bombs[0]!.holderId!;
    stepOperMercon(elimState, FIXED_DT, ev);
    expect(elimState.players.find((p) => p.id === holderId)!.alive).toBe(false);
    expect(getBombHeldByPlayer(elimState, holderId)).toBeNull();
    expect(computeOperResults(elimState).length).toBe(2);
    expect(buildOperSummary(elimState).totalExplosions).toBe(1);
    game.end();
  });

  it('maps joystick directions cleanly to screen-space X/Z without axis inversion', () => {
    const state = createOperMerconState(MOCK_PLAYERS, { arenaId: 'alun', seed: 606 });
    const bomb = state.bombs[0]!;
    const runner = state.players.find((p) => p.id !== bomb.holderId)!;
    runner.x = 0;
    runner.z = 0;
    runner.vx = 0;
    runner.vz = 0;

    // Push UP (y = -1) -> moves toward -Z (screen top, away from +Z camera)
    setOperPlayerStick(state, runner.id, 0, -1);
    const events: OperSimEvent[] = [];
    for (let i = 0; i < 6; i += 1) stepOperMercon(state, FIXED_DT, events);
    expect(runner.z).toBeLessThan(0);
    expect(runner.facingZ).toBeLessThan(0);

    // Dash UP (y = -1) -> dashes toward -Z
    runner.dashCooldown = 0;
    triggerOperPrimaryAction(state, runner.id, events);
    expect(runner.vz).toBeLessThan(0);

    // Push RIGHT (x = +1) -> moves toward +X (screen right)
    runner.dashTimer = 0;
    runner.x = 0;
    runner.z = 0;
    runner.vx = 0;
    runner.vz = 0;
    setOperPlayerStick(state, runner.id, 1, 0);
    for (let i = 0; i < 6; i += 1) stepOperMercon(state, FIXED_DT, events);
    expect(runner.x).toBeGreaterThan(0);
    expect(runner.facingX).toBeGreaterThan(0);
  });
});
