import { describe, expect, it } from 'vitest';
import { createPureRng } from '../_core/prng';
import { replayMabarMatch } from '../_core/replay';
import type { ActionLogEntry, MabarPlayer } from '../_core/types';
import { siapaCepuBot } from './bot';
import {
  getRoleCountsForPlayers,
  siapaCepuEngine,
  type SiapaCepuAction,
  type SiapaCepuState,
} from './index';
import { SIAPA_CEPU_WORD_PAIRS } from './words';

function makePlayers(count: number, allBots = false): MabarPlayer[] {
  const names = ['Udin', 'Sasa', 'Budi', 'Rina', 'Dito', 'Mila', 'Raka', 'Tia'];
  const colors = ['#FF6B4A', '#4CC9F0', '#FFD23F', '#2EC4B6', '#9B5DE5', '#FF85A1', '#00BBF9', '#F15BB5'];
  return Array.from({ length: count }, (_, i) => ({
    id: `p${i + 1}`,
    name: names[i] ?? `Pemain ${i + 1}`,
    avatar: 'ceria',
    color: colors[i % colors.length]!,
    isBot: allBots,
  }));
}

describe('Siapa Cepu? Mabar HP engine', () => {
  it('has 40 unique Indonesian word pairs with non-empty bot clues', () => {
    expect(SIAPA_CEPU_WORD_PAIRS.length).toBeGreaterThanOrEqual(40);
    const ids = new Set(SIAPA_CEPU_WORD_PAIRS.map((p) => p.id));
    expect(ids.size).toBe(SIAPA_CEPU_WORD_PAIRS.length);
    for (const pair of SIAPA_CEPU_WORD_PAIRS) {
      expect(pair.civilianWord.length).toBeGreaterThan(1);
      expect(pair.cepuWord.length).toBeGreaterThan(1);
      expect(pair.civilianHints.length).toBeGreaterThanOrEqual(3);
      expect(pair.cepuHints.length).toBeGreaterThanOrEqual(3);
    }
  });

  it('assigns correct Cepu and Tukang Nyimak counts for 3 to 8 players', () => {
    expect(getRoleCountsForPlayers(3)).toEqual({ cepuCount: 1, nyimakCount: 0 });
    expect(getRoleCountsForPlayers(4)).toEqual({ cepuCount: 1, nyimakCount: 0 });
    expect(getRoleCountsForPlayers(5)).toEqual({ cepuCount: 1, nyimakCount: 1 });
    expect(getRoleCountsForPlayers(6)).toEqual({ cepuCount: 1, nyimakCount: 1 });
    expect(getRoleCountsForPlayers(7)).toEqual({ cepuCount: 2, nyimakCount: 1 });
    expect(getRoleCountsForPlayers(8)).toEqual({ cepuCount: 2, nyimakCount: 1 });

    const state = siapaCepuEngine.init(makePlayers(6), 12345);
    const roles = Object.values(state.secretRoles);
    expect(roles.filter((r) => r === 'cepu')).toHaveLength(1);
    expect(roles.filter((r) => r === 'nyimak')).toHaveLength(1);
    expect(roles.filter((r) => r === 'warga')).toHaveLength(4);
    // Round 1 first speaker must never be Tukang Nyimak
    expect(state.secretRoles[state.clueOrder[0]!]).not.toBe('nyimak');
  });

  it('strictly isolates secrets in per-player views and blocks verbatim secret word clues', () => {
    const players = makePlayers(5);
    const state = siapaCepuEngine.init(players, 9001);

    for (const p of players) {
      const view = siapaCepuEngine.getViewFor(state, p.id);
      const serialized = JSON.stringify(view);
      expect(serialized).not.toContain('secretRoles');
      expect(serialized).not.toContain('secretCivilianWord');
      expect(serialized).not.toContain('secretCepuWord');
      expect(view.revealedCivilianWord).toBeNull();
      expect(view.revealedCepuWord).toBeNull();

      const role = state.secretRoles[p.id];
      if (role === 'nyimak') {
        expect(view.isNyimak).toBe(true);
        expect(view.myWord).toBeNull();
      } else {
        expect(view.isNyimak).toBe(false);
        expect(view.myWord).toBe(
          role === 'warga' ? state.secretCivilianWord : state.secretCepuWord,
        );
      }
    }

    // First speaker cannot type their own secret word verbatim
    const firstId = state.clueOrder[0]!;
    const firstWord =
      state.secretRoles[firstId] === 'warga' ? state.secretCivilianWord : state.secretCepuWord;
    const spoiled = siapaCepuEngine.applyAction(state, firstId, {
      type: 'submit_clue',
      text: `Ini jelas ${firstWord} dong`,
    });
    expect(spoiled.ok).toBe(false);

    // Spoken clue mode is accepted cleanly
    const spokenOk = siapaCepuEngine.applyAction(state, firstId, {
      type: 'submit_clue',
      text: '',
      spoken: true,
    });
    expect(spokenOk.ok).toBe(true);
  });

  it('lets Warga win when Cepu is voted out in a 3-player match', () => {
    const players = makePlayers(3);
    let state = siapaCepuEngine.init(players, 4242);
    const cepuId = players.find((p) => state.secretRoles[p.id] === 'cepu')!.id;

    // Complete clue phase
    for (const speakerId of state.clueOrder) {
      const res = siapaCepuEngine.applyAction(state, speakerId, {
        type: 'submit_clue',
        text: 'Enak dimakan bareng teman',
      });
      expect(res.ok).toBe(true);
      if (res.ok) state = res.state;
    }
    expect(state.phase).toBe('vote');

    // Both Warga vote out the Cepu; Cepu votes for someone else
    const wargaIds = players.filter((p) => p.id !== cepuId).map((p) => p.id);
    for (const wid of wargaIds) {
      const res = siapaCepuEngine.applyAction(state, wid, {
        type: 'cast_vote',
        targetPlayerId: cepuId,
      });
      expect(res.ok).toBe(true);
      if (res.ok) state = res.state;
    }
    const cepuVote = siapaCepuEngine.applyAction(state, cepuId, {
      type: 'cast_vote',
      targetPlayerId: wargaIds[0]!,
    });
    expect(cepuVote.ok).toBe(true);
    if (cepuVote.ok) state = cepuVote.state;

    expect(state.finished).toBe(true);
    expect(state.winnerTeam).toBe('warga');
    const finalView = siapaCepuEngine.getViewFor(state, cepuId);
    expect(finalView.revealedCivilianWord).toBe(state.secretCivilianWord);
    expect(finalView.revealedCepuWord).toBe(state.secretCepuWord);
    expect(siapaCepuEngine.getResults(state)[0]!.score).toBeGreaterThan(150);
  });

  it('handles vote tie without elimination and lets Tukang Nyimak steal victory with exact guess', () => {
    const players = makePlayers(5);
    let state = siapaCepuEngine.init(players, 7777);
    const nyimakId = players.find((p) => state.secretRoles[p.id] === 'nyimak')!.id;

    // Clues round 1
    for (const speakerId of state.clueOrder) {
      const res = siapaCepuEngine.applyAction(state, speakerId, {
        type: 'submit_clue',
        text: 'Ada di sekitar kita',
      });
      expect(res.ok).toBe(true);
      if (res.ok) state = res.state;
    }

    // Force a tie (2 votes p1, 2 votes p2, 1 vote p3)
    const tieVotes: Array<[string, string]> = [
      ['p1', 'p2'],
      ['p2', 'p1'],
      ['p3', 'p1'],
      ['p4', 'p2'],
      ['p5', 'p3'],
    ];
    for (const [voter, target] of tieVotes) {
      const res = siapaCepuEngine.applyAction(state, voter, {
        type: 'cast_vote',
        targetPlayerId: target,
      });
      expect(res.ok).toBe(true);
      if (res.ok) state = res.state;
    }
    expect(state.phase).toBe('reveal');
    expect(state.latestReveal?.outcome).toBe('tie');
    expect(state.aliveIds).toHaveLength(5);

    // Advance to round 2
    const next = siapaCepuEngine.applyAction(state, 'p1', { type: 'next_round' });
    expect(next.ok).toBe(true);
    if (next.ok) state = next.state;
    expect(state.round).toBe(2);
    expect(state.phase).toBe('clue');

    // Clues round 2
    for (const speakerId of state.clueOrder) {
      const res = siapaCepuEngine.applyAction(state, speakerId, {
        type: 'submit_clue',
        text: 'Lumayan populer banget',
      });
      expect(res.ok).toBe(true);
      if (res.ok) state = res.state;
    }

    // Everyone else votes out Tukang Nyimak
    const otherId = players.find((p) => p.id !== nyimakId)!.id;
    for (const p of players) {
      const target = p.id === nyimakId ? otherId : nyimakId;
      const res = siapaCepuEngine.applyAction(state, p.id, {
        type: 'cast_vote',
        targetPlayerId: target,
      });
      expect(res.ok).toBe(true);
      if (res.ok) state = res.state;
    }

    expect(state.phase).toBe('nyimak_guess');
    expect(state.pendingNyimakId).toBe(nyimakId);

    // Tukang Nyimak guesses civilian word accurately (case-insensitive) -> instant solo win!
    const guessRes = siapaCepuEngine.applyAction(state, nyimakId, {
      type: 'nyimak_guess',
      guess: state.secretCivilianWord.toUpperCase(),
    });
    expect(guessRes.ok).toBe(true);
    if (guessRes.ok) state = guessRes.state;
    expect(state.finished).toBe(true);
    expect(state.winnerTeam).toBe('nyimak');
    expect(siapaCepuEngine.getResults(state)[0]!.playerId).toBe(nyimakId);
  });

  it('completes a full deterministic 6-bot match and replays identically', () => {
    const players = makePlayers(6, true);
    const seed = 20261212;
    let state: SiapaCepuState = siapaCepuEngine.init(players, seed);
    const botRng = createPureRng(seed ^ 0x55aa55aa);
    const log: ActionLogEntry<SiapaCepuAction>[] = [];

    let steps = 0;
    while (!siapaCepuEngine.isOver(state) && steps < 200) {
      const actorId = siapaCepuEngine.getCurrentTurnPlayerId(state);
      expect(actorId).not.toBeNull();
      const view = siapaCepuEngine.getViewFor(state, actorId!);
      const action =
        siapaCepuBot.chooseAction(view, botRng.next) ??
        siapaCepuEngine.getDefaultAction(state, actorId!);
      expect(action).not.toBeNull();

      const res = siapaCepuEngine.applyAction(state, actorId!, action!);
      expect(res.ok).toBe(true);
      if (!res.ok) break;
      state = res.state;
      log.push({
        seq: log.length + 1,
        timestamp: 1000 + log.length,
        playerId: actorId!,
        action: action!,
        source: 'bot',
      });
      steps += 1;
    }

    expect(state.finished).toBe(true);
    expect(state.winnerTeam).not.toBeNull();

    const { state: replayed } = replayMabarMatch(siapaCepuEngine, players, seed, log);
    expect(replayed.finished).toBe(true);
    expect(replayed.winnerTeam).toBe(state.winnerTeam);
    expect(siapaCepuEngine.getResults(replayed)).toEqual(siapaCepuEngine.getResults(state));
  });
});
