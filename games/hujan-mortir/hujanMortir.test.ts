import { describe, expect, it } from 'vitest';
import type { GameResult, HostFeedbackPayload, PlayerPublic } from '@ramean/shared';
import hujanMortirGame, {
  HujanMortirGame,
  MORTIR_ARENAS,
  getLastHujanMortirSummary,
} from './index';
import {
  FIXED_DT,
  buildMortirSummary,
  computeMortirResults,
  createHujanMortirState,
  setMortirPlayerStick,
  stepHujanMortir,
  triggerMortirJump,
  triggerMortirShoveOrDash,
  type MortirSimEvent,
} from './simulation';

const MOCK_PLAYERS: PlayerPublic[] = [
  { id: 'p1', name: 'Bimo', avatar: 'ceria', color: '#FF6B4A', connected: true, lastSeen: 0 },
  { id: 'p2', name: 'Sasa', avatar: 'centil', color: '#4CC9F0', connected: true, lastSeen: 0 },
  { id: 'p3', name: 'Raka', avatar: 'ambis', color: '#2EC4B6', connected: true, lastSeen: 0 },
  { id: 'p4', name: 'Dina', avatar: 'hype', color: '#FFD23F', connected: true, lastSeen: 0 },
];

describe('Hujan Mortir 3D', () => {
  it('exposes valid GameModule metadata and 4 distinct themed arenas', () => {
    expect(hujanMortirGame.meta.id).toBe('hujan-mortir');
    expect(hujanMortirGame.meta.controllerType).toBe('joystick+2buttons');
    expect(hujanMortirGame.meta.previewImage).toBe('/previews/hujan-mortir.jpg');
    expect(MORTIR_ARENAS.length).toBe(4);
    expect(MORTIR_ARENAS.find((a) => a.id === 'benteng')!.crates.length).toBe(4);
    expect(MORTIR_ARENAS.find((a) => a.id === 'kapal')!.hasRollingBalls).toBe(true);
    expect(MORTIR_ARENAS.find((a) => a.id === 'kawah')!.hasLavaCraters).toBe(true);
    expect(MORTIR_ARENAS.find((a) => a.id === 'stasiun')!.gravityScale).toBeLessThan(0.8);
  });

  it('detonates mortars, awards close-call dodge, shatters crates, and creates Kawah lava craters', () => {
    const state = createHujanMortirState(MOCK_PLAYERS, { arenaId: 'kawah', seed: 101 });
    const victim = state.players[0]!;
    const dodger = state.players[1]!;

    victim.x = 0;
    victim.z = 0;
    victim.invulnTimer = 0;
    dodger.x = 2.6; // Just outside radius 2.0 -> close call!
    dodger.z = 0;
    dodger.invulnTimer = 0;

    state.mortars = [
      {
        id: 999,
        x: 0,
        z: 0,
        startX: -12,
        startZ: 0,
        radius: 2.0,
        warningTotal: 1.2,
        warningLeft: 0.01,
        sniperTargetId: null,
      },
    ];

    const events: MortirSimEvent[] = [];
    stepHujanMortir(state, FIXED_DT, events);

    expect(victim.hearts).toBe(2);
    expect(dodger.closeCalls).toBe(1);
    expect(state.craters.length).toBe(1);
    expect(events.some((e) => e.type === 'mortar_boom')).toBe(true);
    expect(events.some((e) => e.type === 'close_call' && e.playerId === dodger.id)).toBe(true);
  });

  it('credits Sabotase Sikut when a shoved rival gets hit, and Helmet blocks 1 mortar hit', () => {
    const state = createHujanMortirState(MOCK_PLAYERS, { arenaId: 'benteng', seed: 202 });
    const shover = state.players[0]!;
    const rival = state.players[1]!;
    const tank = state.players[2]!;

    shover.x = -1.0;
    shover.z = 0;
    rival.x = 0.2;
    rival.z = 0;
    rival.invulnTimer = 0;

    tank.x = 4.0;
    tank.z = 4.0;
    tank.hasHelmet = true;
    tank.invulnTimer = 0;

    const events: MortirSimEvent[] = [];
    triggerMortirShoveOrDash(state, shover.id, events);
    expect(rival.lastShovedBy).toBe(shover.id);

    // Mortar blasts right on rival AND another blasts on helmeted tank
    state.mortars = [
      {
        id: 501,
        x: rival.x,
        z: rival.z,
        startX: 10,
        startZ: 0,
        radius: 2.2,
        warningTotal: 1.0,
        warningLeft: 0.01,
        sniperTargetId: null,
      },
      {
        id: 502,
        x: tank.x,
        z: tank.z,
        startX: 10,
        startZ: 4,
        radius: 2.2,
        warningTotal: 1.0,
        warningLeft: 0.01,
        sniperTargetId: null,
      },
    ];

    stepHujanMortir(state, FIXED_DT, events);
    expect(shover.sabotageAssists).toBe(1);
    expect(events.some((e) => e.type === 'sabotage' && e.shoverId === shover.id)).toBe(true);
    expect(tank.hasHelmet).toBe(false);
    expect(tank.hearts).toBe(3); // Helmet absorbed the hit!
  });

  it('awards Lompat Laser when jumping over sweeping laser and zaps grounded players', () => {
    const state = createHujanMortirState(MOCK_PLAYERS, { arenaId: 'stasiun', seed: 303 });
    expect(state.laserActive).toBe(true);
    state.laserAngle = 0; // Beam lies along X axis (z = 0)
    state.laserSpeed = 0.01;

    const jumper = state.players[0]!;
    const grounded = state.players[1]!;

    jumper.x = 3.0;
    jumper.z = 0;
    jumper.y = 1.2;
    jumper.grounded = false;
    jumper.invulnTimer = 0;

    grounded.x = -3.0;
    grounded.z = 0;
    grounded.y = 0;
    grounded.invulnTimer = 0;

    const events: MortirSimEvent[] = [];
    stepHujanMortir(state, FIXED_DT, events);

    expect(jumper.laserJumps).toBe(1);
    expect(grounded.hearts).toBe(2);
    expect(events.some((e) => e.type === 'laser_jump' && e.playerId === jumper.id)).toBe(true);
  });

  it('runs a full HujanMortirGame Skor match lifecycle and generates podium summary', () => {
    const game = new HujanMortirGame({ countdownSec: 0.2, skorDurationSec: 4 }, 'kapal', 'skor');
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
      game.onInput('p1', { type: 'joystick', x: 0.5, y: 0.3, angle: 0, force: 0.6 });
      if (i === 12) {
        game.onInput('p1', { type: 'button', buttonId: 'a', pressed: true });
      }
      if (i === 24) {
        game.onInput('p1', { type: 'button', buttonId: 'b', pressed: true });
      }
      game.update(0.06);
    }

    expect(finalResults).not.toBeNull();
    expect(finalResults!.length).toBe(4);
    expect(getLastHujanMortirSummary()).not.toBeNull();
    expect(feedbacks.some((f) => f.type === 'arena:state')).toBe(true);

    // Also verify helper functions directly
    const st = createHujanMortirState(MOCK_PLAYERS, { arenaId: 'benteng', seed: 404 });
    setMortirPlayerStick(st, 'p1', 0.8, 0.2);
    const ev: MortirSimEvent[] = [];
    triggerMortirJump(st, 'p1', ev);
    expect(st.players[0]!.vy).toBeGreaterThan(8);
    expect(computeMortirResults(st).length).toBe(4);
    expect(buildMortirSummary(st).arenaName).toBe('Benteng Meriam');
    game.end();
  });

  it('maps joystick directions cleanly to screen-space X/Z without axis inversion', () => {
    const state = createHujanMortirState(MOCK_PLAYERS, { arenaId: 'benteng', seed: 505 });
    const p = state.players[0]!;
    // Keep other players away so shove doesn't trigger instead of dash
    for (let i = 1; i < state.players.length; i += 1) {
      state.players[i]!.x = 8;
      state.players[i]!.z = 6;
    }
    p.x = 0;
    p.z = 0;

    // Push UP (y = -1) -> moves toward -Z (screen top, away from +Z camera)
    setMortirPlayerStick(state, p.id, 0, -1);
    const events: MortirSimEvent[] = [];
    for (let i = 0; i < 6; i += 1) stepHujanMortir(state, FIXED_DT, events);
    expect(p.z).toBeLessThan(0);
    expect(p.facingZ).toBeLessThan(0);

    // Push RIGHT (x = +1) -> moves toward +X (screen right)
    p.x = 0;
    p.z = 0;
    p.vx = 0;
    p.vz = 0;
    setMortirPlayerStick(state, p.id, 1, 0);
    for (let i = 0; i < 6; i += 1) stepHujanMortir(state, FIXED_DT, events);
    expect(p.x).toBeGreaterThan(0);
    expect(p.facingX).toBeGreaterThan(0);

    // Dash UP (y = -1) -> dashes toward -Z (screen top)
    p.actionCooldown = 0;
    setMortirPlayerStick(state, p.id, 0, -1);
    triggerMortirShoveOrDash(state, p.id, events);
    expect(p.vz).toBeLessThan(0);
  });
});
