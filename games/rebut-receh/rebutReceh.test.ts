import { describe, expect, it, vi } from 'vitest';
import type { GameHostHooks, PlayerPublic } from '@ramean/shared';
import { REBUT_RECEH_CONFIG } from './config';
import {
  computeRecehResults,
  createRecehState,
  setRecehPlayerStick,
  stepRecehSimulation,
} from './simulation';
import { RebutRecehGame } from './index';

const PLAYERS: PlayerPublic[] = [
  { id: 'p1', name: 'Udin', avatar: 'ceria', color: '#FF6B4A', connected: true, lastSeen: 0 },
  { id: 'p2', name: 'Sasa', avatar: 'centil', color: '#FFD23F', connected: true, lastSeen: 0 },
  { id: 'p3', name: 'Bimo', avatar: 'kaget', color: '#4CC9F0', connected: true, lastSeen: 0 },
];

describe('Rebut Receh simulation', () => {
  it('spawns coins and bombs deterministically from a seed', () => {
    const runA = createRecehState(PLAYERS, 1337);
    const runB = createRecehState(PLAYERS, 1337);
    const runDifferent = createRecehState(PLAYERS, 9999);

    expect(runA.coins).toEqual(runB.coins);
    expect(runA.coins).not.toEqual(runDifferent.coins);

    setRecehPlayerStick(runA, 'p1', 1, 0);
    setRecehPlayerStick(runB, 'p1', 1, 0);

    // Simulate 10 seconds (past bomb grace period & several coin/bomb spawns)
    for (let i = 0; i < 600; i += 1) {
      stepRecehSimulation(runA, REBUT_RECEH_CONFIG.fixedDt);
      stepRecehSimulation(runB, REBUT_RECEH_CONFIG.fixedDt);
    }

    expect(runA.coins).toEqual(runB.coins);
    expect(runA.bombs).toEqual(runB.bombs);
    expect(runA.bombs.length).toBeGreaterThan(0);
    expect(computeRecehResults(runA)).toEqual(computeRecehResults(runB));
  });

  it('awards regular (+1) and golden (+3) coin values on pickup', () => {
    const state = createRecehState(PLAYERS.slice(0, 2), 42);
    const p1 = state.players[0]!;
    state.coins = [
      {
        id: 100,
        x: p1.x + 10,
        y: p1.y,
        vx: 0,
        vy: 0,
        radius: REBUT_RECEH_CONFIG.coinRadius,
        value: REBUT_RECEH_CONFIG.coinValue,
        golden: false,
        dropped: false,
        lockedForPlayerId: null,
        lockTimer: 0,
        age: 0,
      },
      {
        id: 101,
        x: p1.x - 10,
        y: p1.y,
        vx: 0,
        vy: 0,
        radius: REBUT_RECEH_CONFIG.goldenCoinRadius,
        value: REBUT_RECEH_CONFIG.goldenCoinValue,
        golden: true,
        dropped: false,
        lockedForPlayerId: null,
        lockTimer: 0,
        age: 0,
      },
    ];

    const ev = stepRecehSimulation(state, REBUT_RECEH_CONFIG.fixedDt);
    expect(ev.pickups).toHaveLength(2);
    expect(p1.coins).toBe(4);
    expect(p1.totalCollected).toBe(4);
    expect(state.coins).toHaveLength(0);
  });

  it('drops and scatters coins on bomb hit so rivals can grab them', () => {
    const state = createRecehState(PLAYERS.slice(0, 2), 77);
    const victim = state.players[0]!;
    const rival = state.players[1]!;

    victim.x = 400;
    victim.y = 290;
    victim.coins = 10;

    rival.x = 700;
    rival.y = 290;
    rival.coins = 0;

    state.coins = [];
    state.bombs = [
      {
        id: 500,
        x: victim.x + 10,
        y: victim.y,
        radius: REBUT_RECEH_CONFIG.bombRadius,
        age: 0,
        lifetime: REBUT_RECEH_CONFIG.bombLifetimeSec,
      },
    ];

    const ev = stepRecehSimulation(state, REBUT_RECEH_CONFIG.fixedDt);
    expect(ev.bombHits).toHaveLength(1);
    const dropped = ev.bombHits[0]!.droppedCount;
    expect(dropped).toBeGreaterThanOrEqual(REBUT_RECEH_CONFIG.bombDropMin);
    expect(dropped).toBeLessThanOrEqual(REBUT_RECEH_CONFIG.bombDropMax);
    expect(victim.coins).toBe(10 - dropped);
    expect(victim.stunTimer).toBeGreaterThan(0);
    expect(state.coins).toHaveLength(dropped);

    // Every dropped coin is temporarily locked for victim, but rival can grab it immediately
    const scatteredCoin = state.coins[0]!;
    expect(scatteredCoin.dropped).toBe(true);
    expect(scatteredCoin.lockedForPlayerId).toBe(victim.id);

    rival.x = scatteredCoin.x;
    rival.y = scatteredCoin.y;
    const grabEv = stepRecehSimulation(state, REBUT_RECEH_CONFIG.fixedDt);
    expect(grabEv.pickups.some((p) => p.playerId === rival.id)).toBe(true);
    expect(rival.coins).toBeGreaterThanOrEqual(1);
  });

  it('ranks players by most coins held at match end with deterministic tie-breaking', () => {
    const state = createRecehState(PLAYERS, 123);
    state.players[0]!.coins = 8;
    state.players[0]!.totalCollected = 10;
    state.players[1]!.coins = 12;
    state.players[2]!.coins = 8;
    state.players[2]!.totalCollected = 14;

    const results = computeRecehResults(state);
    expect(results[0]!.playerId).toBe('p2');
    expect(results[0]!.score).toBe(12);
    expect(results[1]!.playerId).toBe('p3'); // tie broken by totalCollected (14 > 10)
    expect(results[2]!.playerId).toBe('p1');
  });

  it('runs RebutRecehGame module through 45s match deterministically and emits results', () => {
    const runMatch = (seed: number) => {
      const game = new RebutRecehGame(seed);
      expect(game.meta.id).toBe('rebut-receh');
      expect(game.meta.controllerType).toBe('joystick');
      expect(game.meta.minPlayers).toBe(2);
      expect(game.meta.maxPlayers).toBe(8);
      expect(game.meta.estimatedSeconds).toBe(45);

      const onGameComplete = vi.fn();
      const hooks: GameHostHooks = {
        sendFeedback: vi.fn(),
        playSfx: vi.fn(),
        isReduceMotion: () => false,
        onGameComplete,
      };

      game.mount(null as unknown as HTMLElement, hooks);
      game.start(PLAYERS);
      expect(game.getCurrentSeed()).toBe(seed);

      // Pass 3s countdown
      game.update(3.1);

      // Steer players across arena for 45 seconds
      game.onInput('p1', { type: 'joystick', x: 0.8, y: 0.6, angle: 0, force: 1 });
      game.onInput('p2', { type: 'joystick', x: -0.7, y: 0.7, angle: 0, force: 1 });
      for (let i = 0; i < 46 * 30 && onGameComplete.mock.calls.length === 0; i += 1) {
        game.update(1 / 30);
      }

      expect(onGameComplete).toHaveBeenCalledTimes(1);
      return game.getResults();
    };

    const resultsA = runMatch(2026);
    const resultsB = runMatch(2026);
    expect(resultsA).toHaveLength(3);
    expect(resultsA).toEqual(resultsB);
  });
});
