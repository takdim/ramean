import { describe, expect, it } from 'vitest';
import { createPureRng } from '../_core/prng';
import { replayMabarMatch } from '../_core/replay';
import type { ActionLogEntry, MabarPlayer } from '../_core/types';
import { tebakAngkaEngine, type TebakAngkaAction } from './index';
import { tebakAngkaBot } from './bot';

const PLAYERS: MabarPlayer[] = [
  { id: 'p1', name: 'Udin', avatar: 'ceria', color: '#FF6B4A', isBot: false },
  { id: 'p2', name: 'Sasa', avatar: 'centil', color: '#FFD23F', isBot: false },
  { id: 'bot1', name: 'Bot1', avatar: 'kalem', color: '#B388FF', isBot: true },
];

describe('Tebak Angka reference Mabar HP engine', () => {
  it('filters views strictly so a player NEVER sees other players hidden cards or the active target', () => {
    const state = tebakAngkaEngine.init(PLAYERS, 2026);
    // Assign distinctive sentinel secret values to prove zero leakage across views
    state.secretTarget = 37;
    state.secretCards = {
      p1: 111,
      p2: 222,
      bot1: 333,
    };

    const viewP1 = tebakAngkaEngine.getViewFor(state, 'p1');
    const viewP2 = tebakAngkaEngine.getViewFor(state, 'p2');

    expect(viewP1.mySecretCard).toBe(111);
    expect(viewP2.mySecretCard).toBe(222);
    expect(viewP1.revealedTarget).toBeNull();

    // Serialize entire view payload and prove NO hidden secret from table or opponents appears
    const jsonP1 = JSON.stringify(viewP1);
    expect(jsonP1).not.toContain('secretTarget');
    expect(jsonP1).not.toContain('secretCards');
    expect(jsonP1).not.toContain('222');
    expect(jsonP1).not.toContain('333');
    expect(jsonP1).not.toContain('"37"');
    expect(jsonP1).not.toContain(':37');

    const jsonP2 = JSON.stringify(viewP2);
    expect(jsonP2).not.toContain('111');
    expect(jsonP2).not.toContain('333');
  });

  it('rejects out-of-turn actions, out-of-range guesses, and malformed payloads', () => {
    const state = tebakAngkaEngine.init(PLAYERS, 42);

    // Payload shape validation
    expect(tebakAngkaEngine.validateAction({ type: 'guess', value: 25 })).toBe(true);
    expect(tebakAngkaEngine.validateAction({ type: 'pass' })).toBe(true);
    expect(tebakAngkaEngine.validateAction({ type: 'guess', value: 999 })).toBe(false);
    expect(tebakAngkaEngine.validateAction({ type: 'guess', value: 12.5 })).toBe(false);
    expect(tebakAngkaEngine.validateAction({ type: 'hack' })).toBe(false);
    expect(tebakAngkaEngine.validateAction(null)).toBe(false);

    // Out-of-turn action rejected
    const wrongTurn = tebakAngkaEngine.applyAction(state, 'p2', { type: 'guess', value: 25 });
    expect(wrongTurn.ok).toBe(false);
    if (!wrongTurn.ok) expect(wrongTurn.errorCode).toBe('NOT_YOUR_TURN');

    // Valid guess narrows bounds, then out-of-bounds guess is rejected
    state.secretTarget = 40;
    const step1 = tebakAngkaEngine.applyAction(state, 'p1', { type: 'guess', value: 20 });
    expect(step1.ok).toBe(true);
    if (!step1.ok) return;
    expect(step1.state.minBound).toBe(21);

    const outOfBounds = tebakAngkaEngine.applyAction(step1.state, 'p2', {
      type: 'guess',
      value: 15,
    });
    expect(outOfBounds.ok).toBe(false);
    if (!outOfBounds.ok) expect(outOfBounds.errorCode).toBe('INVALID_ACTION');
  });

  it('plays a complete match with bots and replays bit-identically from seed + action log', () => {
    const seed = 7777;
    const botRng = createPureRng(999);
    let state = tebakAngkaEngine.init(PLAYERS, seed);
    const log: ActionLogEntry<TebakAngkaAction>[] = [];

    let guard = 0;
    while (!tebakAngkaEngine.isOver(state) && guard < 100) {
      guard += 1;
      const turnPlayer = tebakAngkaEngine.getCurrentTurnPlayerId(state)!;
      const view = tebakAngkaEngine.getViewFor(state, turnPlayer);
      const action = tebakAngkaBot.chooseAction(view, botRng.next)!;
      expect(action).not.toBeNull();

      const res = tebakAngkaEngine.applyAction(state, turnPlayer, action);
      expect(res.ok).toBe(true);
      if (!res.ok) break;

      log.push({
        seq: log.length + 1,
        timestamp: guard * 1000,
        playerId: turnPlayer,
        action,
        source: 'bot',
      });
      state = res.state;
    }

    expect(tebakAngkaEngine.isOver(state)).toBe(true);
    const results = tebakAngkaEngine.getResults(state);
    expect(results).toHaveLength(3);

    // Replay from scratch using only (PLAYERS, seed, log)
    const replayed = replayMabarMatch(tebakAngkaEngine, PLAYERS, seed, log);
    expect(replayed.state).toEqual(state);
    expect(tebakAngkaEngine.getResults(replayed.state)).toEqual(results);
  });
});
