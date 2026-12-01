import { describe, expect, it } from 'vitest';
import { createPureRng } from '../_core/prng';
import { replayMabarMatch } from '../_core/replay';
import type { ActionLogEntry, MabarPlayer } from '../_core/types';
import {
  KARTU_COLORS,
  getCardPointValue,
  type KartuCard,
  type KartuColor,
} from './config';
import { buildFullDeck } from './deck';
import {
  createKartuWarnaEngine,
  kartuWarnaEngine,
  type KartuWarnaAction,
  type KartuWarnaState,
} from './index';
import { kartuWarnaBot, pickBestWildColor } from './bot';

function makePlayers(count: number): MabarPlayer[] {
  const names = ['Ayu', 'Budi', 'Citra', 'Deni', 'Eka', 'Fajar', 'Gita', 'Hadi'];
  const avatars: MabarPlayer['avatar'][] = [
    'ceria',
    'centil',
    'kalem',
    'ceria',
    'centil',
    'kalem',
    'ceria',
    'centil',
  ];
  const colors = [
    '#FF6B4A',
    '#FFD23F',
    '#4CC9F0',
    '#2EC4B6',
    '#B388FF',
    '#FF9F1C',
    '#E71D36',
    '#8AC926',
  ];
  return Array.from({ length: count }, (_, i) => ({
    id: `p${i + 1}`,
    name: names[i] ?? `Pemain${i + 1}`,
    avatar: avatars[i] ?? 'ceria',
    color: colors[i] ?? '#FF6B4A',
    isBot: i >= 2,
  }));
}

function makeControlledState(
  players: MabarPlayer[],
  overrides: Partial<KartuWarnaState>,
  configOverrides?: Parameters<typeof createKartuWarnaEngine>[0],
): { engine: ReturnType<typeof createKartuWarnaEngine>; state: KartuWarnaState } {
  const engine = createKartuWarnaEngine(configOverrides);
  const base = engine.init(players, 12345);
  return {
    engine,
    state: {
      ...base,
      ...overrides,
    },
  };
}

describe('Kartu Warna pure engine', () => {
  it('builds official 108-card classic deck by default (116 with Gaspol), deals 7 cards per player, and never opens with +4', () => {
    const classicDeck = buildFullDeck();
    expect(classicDeck).toHaveLength(108);
    expect(new Set(classicDeck.map((c) => c.id)).size).toBe(108);
    expect(classicDeck.filter((c) => c.kind === 'pilih_warna')).toHaveLength(4);
    expect(classicDeck.filter((c) => c.kind === 'pilih_warna_4')).toHaveLength(4);
    expect(classicDeck.filter((c) => c.kind === 'gaspol')).toHaveLength(0);

    const twistDeck = buildFullDeck({ includeGaspol: true });
    expect(twistDeck).toHaveLength(116);
    expect(twistDeck.filter((c) => c.kind === 'gaspol')).toHaveLength(8);

    const players = makePlayers(4);
    const s1 = kartuWarnaEngine.init(players, 999);
    const s2 = kartuWarnaEngine.init(players, 999);
    expect(s1).toEqual(s2);
    expect(s1.config.maxHandSize).toBe(25);
    expect(s1.config.targetScore).toBe(500);

    for (const p of players) {
      // Starting discard may be Ambil 2 (gives first player +2), otherwise 7 cards each
      expect(s1.hands[p.id]!.length).toBeGreaterThanOrEqual(7);
      expect(s1.hands[p.id]!.length).toBeLessThanOrEqual(9);
    }
    expect(s1.discardPile).toHaveLength(1);
    expect(s1.discardPile[0]!.kind).not.toBe('pilih_warna_4');
    // Total cards conserved: all hands + discardPile + drawPile === 108
    const totalCards =
      players.reduce((sum, p) => sum + s1.hands[p.id]!.length, 0) +
      s1.discardPile.length +
      s1.drawPile.length;
    expect(totalCards).toBe(108);
  });

  it('enforces max 25 cards in hand on draws and penalties without deadlocking', () => {
    const players = makePlayers(2);
    const twentyThreeCards: KartuCard[] = Array.from({ length: 23 }, (_, i) => ({
      id: `h-${i}`,
      color: 'hijau',
      kind: 'angka',
      value: i % 10,
    }));
    const { engine, state } = makeControlledState(players, {
      turnIndex: 0,
      activeColor: 'merah',
      starterWildAnyColor: false,
      pendingDraw: 4,
      pendingDrawSource: 'ambil4',
      discardPile: [{ id: 'top-w4', color: 'liar', kind: 'pilih_warna_4' }],
      hands: {
        p1: twentyThreeCards,
        p2: [{ id: 'p2-m1', color: 'merah', kind: 'angka', value: 1 }],
      },
    });

    // Facing +4 with 23 cards -> caps strictly at 25 (draws only 2)
    const afterPenalty = engine.applyAction(state, 'p1', { type: 'draw_card' });
    expect(afterPenalty.ok).toBe(true);
    if (!afterPenalty.ok) return;
    expect(afterPenalty.state.hands['p1']).toHaveLength(25);
    expect(afterPenalty.state.turnIndex).toBe(1);

    // Already at 25 cards -> draw_card draws 0 and advances turn cleanly
    const atCapState: KartuWarnaState = {
      ...afterPenalty.state,
      turnIndex: 0,
      pendingDraw: 0,
      pendingDrawSource: null,
    };
    const afterCapDraw = engine.applyAction(atCapState, 'p1', { type: 'draw_card' });
    expect(afterCapDraw.ok).toBe(true);
    if (afterCapDraw.ok) {
      expect(afterCapDraw.state.hands['p1']).toHaveLength(25);
      expect(afterCapDraw.state.turnIndex).toBe(1);
    }
  });

  it('implements official Wild +4 challenge rule (bluff -> +4 player draws 4; honest -> challenger draws 6) and never leaks wasBluff', () => {
    const players = makePlayers(3);

    // Case A: Bluff! p1 plays +4 while holding a merah card matching activeColor
    const bluffSetup = makeControlledState(players, {
      turnIndex: 0,
      activeColor: 'merah',
      starterWildAnyColor: false,
      discardPile: [{ id: 'top-m5', color: 'merah', kind: 'angka', value: 5 }],
      hands: {
        p1: [
          { id: 'w4-bluff', color: 'liar', kind: 'pilih_warna_4' },
          { id: 'm-secret', color: 'merah', kind: 'angka', value: 3 },
        ],
        p2: [{ id: 'b-1', color: 'biru', kind: 'angka', value: 1 }],
        p3: [{ id: 'h-2', color: 'hijau', kind: 'angka', value: 2 }],
      },
    });

    const playedBluff = bluffSetup.engine.applyAction(bluffSetup.state, 'p1', {
      type: 'play_card',
      cardId: 'w4-bluff',
      chosenColor: 'kuning',
    });
    expect(playedBluff.ok).toBe(true);
    if (!playedBluff.ok) return;
    expect(playedBluff.state.pendingWild4Challenge?.wasBluff).toBe(true);

    // View for p2 exposes challenge option, NEVER exposes secret wasBluff
    const p2View = bluffSetup.engine.getViewFor(playedBluff.state, 'p2');
    expect(p2View.canChallengeWild4).toBe(true);
    expect(JSON.stringify(p2View)).not.toContain('wasBluff');

    // p2 challenges -> wins! p1 draws 4, p2 keeps turn!
    const winChallenge = bluffSetup.engine.applyAction(playedBluff.state, 'p2', {
      type: 'challenge_wild4',
    });
    expect(winChallenge.ok).toBe(true);
    if (winChallenge.ok) {
      expect(winChallenge.state.hands['p1']).toHaveLength(5); // 1 + 4 penalty
      expect(winChallenge.state.hands['p2']).toHaveLength(1);
      expect(winChallenge.state.turnIndex).toBe(1); // p2 keeps turn!
      expect(winChallenge.state.pendingWild4Challenge).toBeNull();
    }

    // Case B: Honest! p1 plays +4 with NO merah cards in hand -> p2 challenges and draws 6 & loses turn
    const honestSetup = makeControlledState(players, {
      turnIndex: 0,
      activeColor: 'merah',
      starterWildAnyColor: false,
      discardPile: [{ id: 'top-m5', color: 'merah', kind: 'angka', value: 5 }],
      hands: {
        p1: [
          { id: 'w4-honest', color: 'liar', kind: 'pilih_warna_4' },
          { id: 'b-9', color: 'biru', kind: 'angka', value: 9 },
        ],
        p2: [{ id: 'b-1', color: 'biru', kind: 'angka', value: 1 }],
        p3: [{ id: 'h-2', color: 'hijau', kind: 'angka', value: 2 }],
      },
    });
    const playedHonest = honestSetup.engine.applyAction(honestSetup.state, 'p1', {
      type: 'play_card',
      cardId: 'w4-honest',
      chosenColor: 'biru',
    });
    expect(playedHonest.ok).toBe(true);
    if (!playedHonest.ok) return;

    const loseChallenge = honestSetup.engine.applyAction(playedHonest.state, 'p2', {
      type: 'challenge_wild4',
    });
    expect(loseChallenge.ok).toBe(true);
    if (loseChallenge.ok) {
      expect(loseChallenge.state.hands['p2']).toHaveLength(7); // 1 + 6 penalty
      expect(loseChallenge.state.turnIndex).toBe(2); // p2 loses turn -> p3!
    }
  });

  it('validates action shapes and enforces legal plays (color, number/symbol, wild chosenColor, turn order)', () => {
    expect(kartuWarnaEngine.validateAction({ type: 'draw_card' })).toBe(true);
    expect(kartuWarnaEngine.validateAction({ type: 'play_card', cardId: 'merah-5-a' })).toBe(true);
    expect(
      kartuWarnaEngine.validateAction({
        type: 'play_card',
        cardId: 'liar-pilih-1',
        chosenColor: 'biru',
      }),
    ).toBe(true);
    expect(
      kartuWarnaEngine.validateAction({
        type: 'play_card',
        cardId: 'liar-pilih-1',
        chosenColor: 'ungu',
      }),
    ).toBe(false);
    expect(kartuWarnaEngine.validateAction({ type: 'unknown' })).toBe(false);
    expect(kartuWarnaEngine.validateAction(null)).toBe(false);

    const players = makePlayers(3);
    const topCard: KartuCard = { id: 'top-m5', color: 'merah', kind: 'angka', value: 5 };
    const { engine, state } = makeControlledState(players, {
      turnIndex: 0,
      activeColor: 'merah',
      starterWildAnyColor: false,
      discardPile: [topCard],
      hands: {
        p1: [
          { id: 'c-biru-9', color: 'biru', kind: 'angka', value: 9 },
          { id: 'c-biru-5', color: 'biru', kind: 'angka', value: 5 },
          { id: 'c-merah-2', color: 'merah', kind: 'angka', value: 2 },
          { id: 'c-wild', color: 'liar', kind: 'pilih_warna' },
        ],
        p2: [{ id: 'p2-m1', color: 'merah', kind: 'angka', value: 1 }],
        p3: [{ id: 'p3-m3', color: 'merah', kind: 'angka', value: 3 }],
      },
    });

    // Out-of-turn play rejected
    const outOfTurn = engine.applyAction(state, 'p2', { type: 'play_card', cardId: 'p2-m1' });
    expect(outOfTurn.ok).toBe(false);

    // Illegal color + number mismatch rejected
    const mismatch = engine.applyAction(state, 'p1', { type: 'play_card', cardId: 'c-biru-9' });
    expect(mismatch.ok).toBe(false);

    // Wild without chosenColor rejected
    const wildNoColor = engine.applyAction(state, 'p1', { type: 'play_card', cardId: 'c-wild' });
    expect(wildNoColor.ok).toBe(false);

    // Number match legal (biru 5 on merah 5) -> updates activeColor to biru
    const numMatch = engine.applyAction(state, 'p1', { type: 'play_card', cardId: 'c-biru-5' });
    expect(numMatch.ok).toBe(true);
    if (numMatch.ok) {
      expect(numMatch.state.activeColor).toBe('biru');
      expect(numMatch.state.turnIndex).toBe(1);
    }

    // Wild with chosenColor legal
    const wildOk = engine.applyAction(state, 'p1', {
      type: 'play_card',
      cardId: 'c-wild',
      chosenColor: 'hijau',
    });
    expect(wildOk.ok).toBe(true);
    if (wildOk.ok) {
      expect(wildOk.state.activeColor).toBe('hijau');
      expect(wildOk.state.turnIndex).toBe(1);
    }
  });

  it('executes every action card correctly: Lewati, Balik Arah (2p & 3p), Ambil 2 (+stacking toggle), Pilih Warna +4, and Gaspol', () => {
    // 1. Lewati skips next player
    const p3 = makePlayers(3);
    const lewatiSetup = makeControlledState(p3, {
      turnIndex: 0,
      direction: 1,
      activeColor: 'merah',
      discardPile: [{ id: 'top-m1', color: 'merah', kind: 'angka', value: 1 }],
      hands: {
        p1: [
          { id: 'm-lewati', color: 'merah', kind: 'lewati' },
          { id: 'm-9', color: 'merah', kind: 'angka', value: 9 },
        ],
        p2: [{ id: 'p2-a', color: 'kuning', kind: 'angka', value: 2 }],
        p3: [{ id: 'p3-a', color: 'hijau', kind: 'angka', value: 3 }],
      },
    });
    const resLewati = lewatiSetup.engine.applyAction(lewatiSetup.state, 'p1', {
      type: 'play_card',
      cardId: 'm-lewati',
    });
    expect(resLewati.ok).toBe(true);
    if (resLewati.ok) {
      expect(resLewati.state.turnIndex).toBe(2); // skipped p2
      expect(resLewati.state.roundStats.skipsPlayed).toBe(1);
    }

    // 2. Balik Arah in 3 players reverses direction
    const balik3Setup = makeControlledState(p3, {
      turnIndex: 0,
      direction: 1,
      activeColor: 'biru',
      discardPile: [{ id: 'top-b1', color: 'biru', kind: 'angka', value: 1 }],
      hands: {
        p1: [
          { id: 'b-balik', color: 'biru', kind: 'balik' },
          { id: 'b-2', color: 'biru', kind: 'angka', value: 2 },
        ],
        p2: [{ id: 'p2-b', color: 'biru', kind: 'angka', value: 3 }],
        p3: [{ id: 'p3-b', color: 'biru', kind: 'angka', value: 4 }],
      },
    });
    const resBalik3 = balik3Setup.engine.applyAction(balik3Setup.state, 'p1', {
      type: 'play_card',
      cardId: 'b-balik',
    });
    expect(resBalik3.ok).toBe(true);
    if (resBalik3.ok) {
      expect(resBalik3.state.direction).toBe(-1);
      expect(resBalik3.state.turnIndex).toBe(2); // reversed from p1 -> p3
    }

    // 3. Balik Arah in 2 players acts like Lewati (keeps turn on p1)
    const p2 = makePlayers(2);
    const balik2Setup = makeControlledState(p2, {
      turnIndex: 0,
      direction: 1,
      activeColor: 'hijau',
      discardPile: [{ id: 'top-h1', color: 'hijau', kind: 'angka', value: 1 }],
      hands: {
        p1: [
          { id: 'h-balik', color: 'hijau', kind: 'balik' },
          { id: 'h-2', color: 'hijau', kind: 'angka', value: 2 },
        ],
        p2: [{ id: 'p2-h', color: 'hijau', kind: 'angka', value: 3 }],
      },
    });
    const resBalik2 = balik2Setup.engine.applyAction(balik2Setup.state, 'p1', {
      type: 'play_card',
      cardId: 'h-balik',
    });
    expect(resBalik2.ok).toBe(true);
    if (resBalik2.ok) {
      expect(resBalik2.state.direction).toBe(-1);
      expect(resBalik2.state.turnIndex).toBe(0); // p1 goes again
    }

    // 4. Gaspol: next player immediately draws 1 AND is skipped!
    const gaspolSetup = makeControlledState(p3, {
      turnIndex: 0,
      direction: 1,
      activeColor: 'kuning',
      discardPile: [{ id: 'top-k1', color: 'kuning', kind: 'angka', value: 1 }],
      drawPile: [
        { id: 'd1', color: 'merah', kind: 'angka', value: 7 },
        { id: 'd2', color: 'biru', kind: 'angka', value: 8 },
      ],
      hands: {
        p1: [
          { id: 'k-gaspol', color: 'kuning', kind: 'gaspol' },
          { id: 'k-5', color: 'kuning', kind: 'angka', value: 5 },
        ],
        p2: [{ id: 'p2-k', color: 'kuning', kind: 'angka', value: 3 }],
        p3: [{ id: 'p3-k', color: 'kuning', kind: 'angka', value: 4 }],
      },
    });
    const resGaspol = gaspolSetup.engine.applyAction(gaspolSetup.state, 'p1', {
      type: 'play_card',
      cardId: 'k-gaspol',
    });
    expect(resGaspol.ok).toBe(true);
    if (resGaspol.ok) {
      expect(resGaspol.state.hands['p2']).toHaveLength(2); // drew 1 immediately
      expect(resGaspol.state.turnIndex).toBe(2); // p2 skipped -> p3's turn
      expect(resGaspol.state.roundStats.gaspolPlayed).toBe(1);
    }

    // 5. Ambil 2 stacking enabled vs disabled
    const stackOn = makeControlledState(
      p3,
      {
        turnIndex: 0,
        activeColor: 'merah',
        discardPile: [{ id: 'top-m', color: 'merah', kind: 'angka', value: 4 }],
        hands: {
          p1: [
            { id: 'm-a2', color: 'merah', kind: 'ambil2' },
            { id: 'm-9', color: 'merah', kind: 'angka', value: 9 },
          ],
          p2: [
            { id: 'b-a2', color: 'biru', kind: 'ambil2' },
            { id: 'b-1', color: 'biru', kind: 'angka', value: 1 },
          ],
          p3: [{ id: 'h-3', color: 'hijau', kind: 'angka', value: 3 }],
        },
      },
      { allowStackAmbil2: true },
    );
    const a1 = stackOn.engine.applyAction(stackOn.state, 'p1', {
      type: 'play_card',
      cardId: 'm-a2',
    });
    expect(a1.ok).toBe(true);
    if (a1.ok) {
      expect(a1.state.pendingDraw).toBe(2);
      // p2 can stack their Ambil 2 -> pendingDraw becomes 4
      const a2 = stackOn.engine.applyAction(a1.state, 'p2', {
        type: 'play_card',
        cardId: 'b-a2',
      });
      expect(a2.ok).toBe(true);
      if (a2.ok) {
        expect(a2.state.pendingDraw).toBe(4);
        expect(a2.state.turnIndex).toBe(2);
        // p3 draws all 4 penalty cards and loses turn
        const a3 = stackOn.engine.applyAction(a2.state, 'p3', { type: 'draw_card' });
        expect(a3.ok).toBe(true);
        if (a3.ok) {
          expect(a3.state.hands['p3']).toHaveLength(5);
          expect(a3.state.pendingDraw).toBe(0);
          expect(a3.state.turnIndex).toBe(0);
        }
      }
    }

    // With official default allowStackAmbil2: false, p1 playing Ambil 2 makes p2 draw 2 & skips p2 immediately
    const officialAmbil2 = makeControlledState(
      p3,
      {
        turnIndex: 0,
        activeColor: 'merah',
        starterWildAnyColor: false,
        discardPile: [{ id: 'top-m', color: 'merah', kind: 'angka', value: 4 }],
        hands: {
          p1: [
            { id: 'm-a2', color: 'merah', kind: 'ambil2' },
            { id: 'm-9', color: 'merah', kind: 'angka', value: 9 },
          ],
          p2: [
            { id: 'b-a2', color: 'biru', kind: 'ambil2' },
            { id: 'b-1', color: 'biru', kind: 'angka', value: 1 },
          ],
          p3: [{ id: 'h-3', color: 'hijau', kind: 'angka', value: 3 }],
        },
      },
      { allowStackAmbil2: false },
    );
    const immediateA2 = officialAmbil2.engine.applyAction(officialAmbil2.state, 'p1', {
      type: 'play_card',
      cardId: 'm-a2',
    });
    expect(immediateA2.ok).toBe(true);
    if (immediateA2.ok) {
      expect(immediateA2.state.hands['p2']).toHaveLength(4); // 2 + 2 immediate draw
      expect(immediateA2.state.pendingDraw).toBe(0);
      expect(immediateA2.state.turnIndex).toBe(2); // p2 skipped -> p3
    }

    // 6. Pilih Warna + Ambil 4 sets +4 pendingDraw and activeColor
    const w4Setup = makeControlledState(p3, {
      turnIndex: 0,
      activeColor: 'merah',
      discardPile: [{ id: 'top-m', color: 'merah', kind: 'angka', value: 4 }],
      hands: {
        p1: [
          { id: 'w4-1', color: 'liar', kind: 'pilih_warna_4' },
          { id: 'm-9', color: 'merah', kind: 'angka', value: 9 },
        ],
        p2: [{ id: 'b-1', color: 'biru', kind: 'angka', value: 1 }],
        p3: [{ id: 'h-3', color: 'hijau', kind: 'angka', value: 3 }],
      },
    });
    const resW4 = w4Setup.engine.applyAction(w4Setup.state, 'p1', {
      type: 'play_card',
      cardId: 'w4-1',
      chosenColor: 'biru',
    });
    expect(resW4.ok).toBe(true);
    if (resW4.ok) {
      expect(resW4.state.activeColor).toBe('biru');
      expect(resW4.state.pendingDraw).toBe(4);
      expect(resW4.state.pendingDrawSource).toBe('ambil4');
      expect(resW4.state.roundStats.wild4Played).toBe(1);
    }
  });

  it('supports optional allowJumpIn house rule when toggled on', () => {
    const players = makePlayers(3);
    const topCard: KartuCard = { id: 'm-7-a', color: 'merah', kind: 'angka', value: 7 };
    const { engine, state } = makeControlledState(
      players,
      {
        turnIndex: 0,
        activeColor: 'merah',
        discardPile: [topCard],
        hands: {
          p1: [{ id: 'k-1', color: 'kuning', kind: 'angka', value: 1 }],
          p2: [{ id: 'h-2', color: 'hijau', kind: 'angka', value: 2 }],
          p3: [
            { id: 'm-7-b', color: 'merah', kind: 'angka', value: 7 },
            { id: 'm-3', color: 'merah', kind: 'angka', value: 3 },
          ],
        },
      },
      { allowJumpIn: true },
    );

    const jumped = engine.applyAction(state, 'p3', { type: 'play_card', cardId: 'm-7-b' });
    expect(jumped.ok).toBe(true);
    if (jumped.ok) {
      // Turn continues from jumper p3 -> next is p1 (index 0)
      expect(jumped.state.turnIndex).toBe(0);
      expect(jumped.events.some((e) => e.type === 'card_played' && e.jumpIn)).toBe(true);
    }
  });

  it('handles draw-and-play flow: playable drawn card can be played or passed, unplayable advances turn', () => {
    const players = makePlayers(2);
    const { engine, state } = makeControlledState(players, {
      turnIndex: 0,
      activeColor: 'merah',
      discardPile: [{ id: 'top-m5', color: 'merah', kind: 'angka', value: 5 }],
      // drawPile pops from the end (top of stack)
      drawPile: [
        { id: 'draw-unplayable', color: 'biru', kind: 'angka', value: 2 },
        { id: 'draw-playable', color: 'merah', kind: 'angka', value: 8 },
      ],
      hands: {
        p1: [{ id: 'h-1', color: 'hijau', kind: 'angka', value: 1 }],
        p2: [{ id: 'k-3', color: 'kuning', kind: 'angka', value: 3 }],
      },
    });

    // Draw playable merah-8 -> p1 keeps turn with drawnCardId set
    const drawn = engine.applyAction(state, 'p1', { type: 'draw_card' });
    expect(drawn.ok).toBe(true);
    if (!drawn.ok) return;
    expect(drawn.state.turnIndex).toBe(0);
    expect(drawn.state.drawnCardId).toBe('draw-playable');

    // Option A: play the drawn card immediately
    const played = engine.applyAction(drawn.state, 'p1', {
      type: 'play_card',
      cardId: 'draw-playable',
    });
    expect(played.ok).toBe(true);
    if (played.ok) {
      expect(played.state.turnIndex).toBe(1);
      expect(played.state.drawnCardId).toBeNull();
    }

    // Option B: pass after draw
    const passed = engine.applyAction(drawn.state, 'p1', { type: 'pass_after_draw' });
    expect(passed.ok).toBe(true);
    if (passed.ok) {
      expect(passed.state.turnIndex).toBe(1);
      expect(passed.state.hands['p1']).toHaveLength(2);
    }

    // Unplayable draw immediately advances turn
    const unplayableState = {
      ...state,
      drawPile: [{ id: 'draw-unplayable', color: 'biru' as const, kind: 'angka' as const, value: 2 }],
    };
    const drawnMiss = engine.applyAction(unplayableState, 'p1', { type: 'draw_card' });
    expect(drawnMiss.ok).toBe(true);
    if (drawnMiss.ok) {
      expect(drawnMiss.state.turnIndex).toBe(1);
      expect(drawnMiss.state.drawnCardId).toBeNull();
    }
  });

  it('reshuffles discard pile deterministically when draw pile empties', () => {
    const players = makePlayers(2);
    const { engine, state } = makeControlledState(players, {
      turnIndex: 0,
      activeColor: 'merah',
      pendingDraw: 4,
      pendingDrawSource: 'ambil4',
      drawPile: [{ id: 'last-draw', color: 'biru', kind: 'angka', value: 1 }],
      discardPile: [
        { id: 'old-1', color: 'kuning', kind: 'angka', value: 2 },
        { id: 'old-2', color: 'hijau', kind: 'angka', value: 3 },
        { id: 'old-3', color: 'merah', kind: 'angka', value: 4 },
        { id: 'old-4', color: 'biru', kind: 'angka', value: 5 },
        { id: 'top-w4', color: 'liar', kind: 'pilih_warna_4' },
      ],
      hands: {
        p1: [{ id: 'h-9', color: 'hijau', kind: 'angka', value: 9 }],
        p2: [{ id: 'k-9', color: 'kuning', kind: 'angka', value: 9 }],
      },
    });

    const res = engine.applyAction(state, 'p1', { type: 'draw_card' });
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.state.hands['p1']).toHaveLength(5); // 1 + 4 drawn
    expect(res.state.discardPile).toHaveLength(1);
    expect(res.state.discardPile[0]?.id).toBe('top-w4');
    expect(res.events.some((e) => e.type === 'deck_reshuffled')).toBe(true);
  });

  it('enforces Tinggal Satu! declaration and Tangkap! +2 penalty window', () => {
    const players = makePlayers(3);
    const { engine, state } = makeControlledState(players, {
      turnIndex: 0,
      activeColor: 'merah',
      discardPile: [{ id: 'top-m5', color: 'merah', kind: 'angka', value: 5 }],
      hands: {
        p1: [
          { id: 'm-2', color: 'merah', kind: 'angka', value: 2 },
          { id: 'h-9', color: 'hijau', kind: 'angka', value: 9 },
        ],
        p2: [
          { id: 'm-8', color: 'merah', kind: 'angka', value: 8 },
          { id: 'k-4', color: 'kuning', kind: 'angka', value: 4 },
        ],
        p3: [{ id: 'b-3', color: 'biru', kind: 'angka', value: 3 }],
      },
    });

    // p1 plays down to 1 card WITHOUT calling Tinggal Satu!
    const afterPlay = engine.applyAction(state, 'p1', { type: 'play_card', cardId: 'm-2' });
    expect(afterPlay.ok).toBe(true);
    if (!afterPlay.ok) return;
    expect(afterPlay.state.tinggalSatu['p1']?.catchable).toBe(true);

    // Branch A: p3 taps Tangkap! before p2 acts -> p1 draws 2 penalty cards
    const caught = engine.applyAction(afterPlay.state, 'p3', {
      type: 'catch_tinggal_satu',
      targetPlayerId: 'p1',
    });
    expect(caught.ok).toBe(true);
    if (caught.ok) {
      expect(caught.state.hands['p1']).toHaveLength(3); // 1 + 2 penalty
      expect(caught.state.tinggalSatu['p1']?.catchable).toBe(false);
      expect(caught.state.roundStats.caughtCount).toBe(1);
    }

    // Branch B: p1 calls Tinggal Satu! before anyone catches -> safe!
    const safe = engine.applyAction(afterPlay.state, 'p1', { type: 'call_tinggal_satu' });
    expect(safe.ok).toBe(true);
    if (safe.ok) {
      expect(safe.state.tinggalSatu['p1']?.declared).toBe(true);
      expect(safe.state.tinggalSatu['p1']?.catchable).toBe(false);
      const lateCatch = engine.applyAction(safe.state, 'p3', {
        type: 'catch_tinggal_satu',
        targetPlayerId: 'p1',
      });
      expect(lateCatch.ok).toBe(false);
    }

    // Branch C: p2 acts first -> catch window on p1 closes
    const p2Acts = engine.applyAction(afterPlay.state, 'p2', { type: 'play_card', cardId: 'm-8' });
    expect(p2Acts.ok).toBe(true);
    if (p2Acts.ok) {
      expect(p2Acts.state.tinggalSatu['p1']?.catchable).toBe(false);
    }
  });

  it('scores opponent hands accurately and supports both play-to-100 multi-round and quickSingleRound modes', () => {
    const players = makePlayers(3);
    // Remaining hands: p2 has 50 + 20 = 70 pts, p3 has 9 + 5 = 14 pts -> total 84 pts (< 100)
    const multiSetup = makeControlledState(
      players,
      {
        turnIndex: 0,
        activeColor: 'merah',
        discardPile: [{ id: 'top-m1', color: 'merah', kind: 'angka', value: 1 }],
        hands: {
          p1: [{ id: 'm-last', color: 'merah', kind: 'angka', value: 7 }],
          p2: [
            { id: 'w-1', color: 'liar', kind: 'pilih_warna' }, // 50
            { id: 'k-l', color: 'kuning', kind: 'lewati' }, // 20
          ],
          p3: [
            { id: 'b-9', color: 'biru', kind: 'angka', value: 9 }, // 9
            { id: 'h-5', color: 'hijau', kind: 'angka', value: 5 }, // 5
          ],
        },
      },
      { targetScore: 100, quickSingleRound: false },
    );

    const r1End = multiSetup.engine.applyAction(multiSetup.state, 'p1', {
      type: 'play_card',
      cardId: 'm-last',
    });
    expect(r1End.ok).toBe(true);
    if (!r1End.ok) return;
    expect(r1End.state.scores['p1']).toBe(84);
    expect(r1End.state.phase).toBe('round_over');
    expect(r1End.state.finished).toBe(false);

    // Advance to round 2 via next_round
    const r2 = multiSetup.engine.applyAction(r1End.state, 'p1', { type: 'next_round' });
    expect(r2.ok).toBe(true);
    if (r2.ok) {
      expect(r2.state.phase).toBe('playing');
      expect(r2.state.round).toBe(2);
      expect(r2.state.hands['p1']).toHaveLength(7);
      expect(r2.state.scores['p1']).toBe(84);
    }

    // Quick single-round mode ends the entire match immediately on round 1
    const quickSetup = makeControlledState(
      players,
      {
        turnIndex: 0,
        activeColor: 'merah',
        discardPile: [{ id: 'top-m1', color: 'merah', kind: 'angka', value: 1 }],
        hands: {
          p1: [{ id: 'm-last', color: 'merah', kind: 'angka', value: 7 }],
          p2: [{ id: 'b-4', color: 'biru', kind: 'angka', value: 4 }],
          p3: [{ id: 'h-6', color: 'hijau', kind: 'angka', value: 6 }],
        },
      },
      { quickSingleRound: true },
    );
    const qEnd = quickSetup.engine.applyAction(quickSetup.state, 'p1', {
      type: 'play_card',
      cardId: 'm-last',
    });
    expect(qEnd.ok).toBe(true);
    if (qEnd.ok) {
      expect(qEnd.state.finished).toBe(true);
      expect(qEnd.state.phase).toBe('finished');
      expect(qEnd.state.scores['p1']).toBe(10);
      const results = quickSetup.engine.getResults(qEnd.state);
      expect(results[0]?.playerId).toBe('p1');
      expect(results[0]?.rank).toBe(1);
    }
  });

  it('strictly hides opponent hands and drawPile in getViewFor (zero hidden-info leakage)', () => {
    const players = makePlayers(4);
    const state = kartuWarnaEngine.init(players, 7777);

    const viewP1 = kartuWarnaEngine.getViewFor(state, 'p1');
    const serialized = JSON.stringify(viewP1);

    // None of the secret opponent card IDs may appear anywhere in p1's view
    for (const oppId of ['p2', 'p3', 'p4']) {
      for (const card of state.hands[oppId] ?? []) {
        expect(serialized).not.toContain(`"id":"${card.id}"`);
      }
    }
    // None of the draw pile card IDs may appear in p1's view
    for (const card of state.drawPile) {
      expect(serialized).not.toContain(`"id":"${card.id}"`);
    }
    // Own hand IS visible, and opponent counts are visible
    expect(viewP1.myHand).toHaveLength(7);
    expect(viewP1.players.find((p) => p.id === 'p2')?.cardCount).toBe(7);
  });

  it('smart bot prefers dumping high-value cards and picks its most frequent color for wilds', () => {
    const rng = createPureRng(42).next;
    const hand: KartuCard[] = [
      { id: 'w1', color: 'liar', kind: 'pilih_warna' },
      { id: 'b1', color: 'biru', kind: 'angka', value: 1 },
      { id: 'b2', color: 'biru', kind: 'angka', value: 4 },
      { id: 'b3', color: 'biru', kind: 'lewati' },
      { id: 'm1', color: 'merah', kind: 'angka', value: 2 },
    ];
    expect(pickBestWildColor(hand, 'w1', rng)).toBe('biru');

    const players = makePlayers(3);
    const { engine, state } = makeControlledState(players, {
      turnIndex: 0,
      activeColor: 'merah',
      discardPile: [{ id: 'top-m1', color: 'merah', kind: 'angka', value: 1 }],
      hands: {
        p1: [
          { id: 'm-low', color: 'merah', kind: 'angka', value: 2 }, // 2 pts
          { id: 'm-action', color: 'merah', kind: 'gaspol' }, // 20 pts
          { id: 'w-wild', color: 'liar', kind: 'pilih_warna' }, // 50 pts
          { id: 'h-1', color: 'hijau', kind: 'angka', value: 3 },
          { id: 'h-2', color: 'hijau', kind: 'angka', value: 8 },
        ],
        p2: [{ id: 'p2-c', color: 'biru', kind: 'angka', value: 4 }],
        p3: [{ id: 'p3-c', color: 'kuning', kind: 'angka', value: 5 }],
      },
    });

    const view = engine.getViewFor(state, 'p1');
    const action = kartuWarnaBot.chooseAction(view, rng);
    expect(action).toEqual({
      type: 'play_card',
      cardId: 'w-wild',
      chosenColor: 'hijau',
    });
    expect(getCardPointValue({ id: 'w-wild', color: 'liar', kind: 'pilih_warna' })).toBe(50);
  });

  it('replays deterministically from seed + action log', () => {
    const players = makePlayers(3);
    const engine = createKartuWarnaEngine({ quickSingleRound: true });
    const seed = 314159;
    let state = engine.init(players, seed);
    const rng = createPureRng(seed + 1).next;
    const log: ActionLogEntry<KartuWarnaAction>[] = [];

    let safety = 0;
    while (!engine.isOver(state) && safety < 400) {
      safety += 1;
      const actorId = engine.getCurrentTurnPlayerId(state);
      expect(actorId).toBeTruthy();
      const view = engine.getViewFor(state, actorId!);
      const action = kartuWarnaBot.chooseAction(view, rng);
      expect(action).not.toBeNull();
      const res = engine.applyAction(state, actorId!, action!);
      expect(res.ok).toBe(true);
      if (!res.ok) break;
      log.push({
        seq: log.length + 1,
        timestamp: log.length * 100,
        playerId: actorId!,
        action: action!,
        source: 'bot',
      });
      state = res.state;
    }

    expect(engine.isOver(state)).toBe(true);
    const replayed = replayMabarMatch(engine, players, seed, log);
    expect(replayed.state).toEqual(state);
  });

  it('property test: full random games across 2 to 8 players always terminate cleanly', () => {
    const configs = [
      { quickSingleRound: true },
      { quickSingleRound: false, targetScore: 100 },
      { quickSingleRound: false, targetScore: 100, allowStackAmbil2: false, allowJumpIn: true },
    ];

    for (let trial = 0; trial < 24; trial += 1) {
      const playerCount = 2 + (trial % 7); // covers 2, 3, 4, 5, 6, 7, 8 players
      const players = makePlayers(playerCount);
      const cfg = configs[trial % configs.length]!;
      const engine = createKartuWarnaEngine(cfg);
      const seed = 10000 + trial * 97;
      const rng = createPureRng(seed ^ 0x55aa).next;
      let state = engine.init(players, seed);

      let steps = 0;
      const maxSteps = 2500;
      while (!engine.isOver(state) && steps < maxSteps) {
        steps += 1;
        const turnPlayerId = engine.getCurrentTurnPlayerId(state);
        expect(turnPlayerId).not.toBeNull();
        const actorId = turnPlayerId!;
        const view = engine.getViewFor(state, actorId);

        let action: KartuWarnaAction;
        if (trial % 2 === 0) {
          // Pure random legal move
          if (view.phase === 'round_over') {
            action = { type: 'next_round' };
          } else {
            const playable = view.myHand.filter((c) => c.playable);
            if (playable.length > 0) {
              const card = playable[Math.floor(rng() * playable.length) % playable.length]!;
              if (card.color === 'liar') {
                const chosenColor: KartuColor =
                  KARTU_COLORS[Math.floor(rng() * KARTU_COLORS.length) % KARTU_COLORS.length]!;
                action = { type: 'play_card', cardId: card.id, chosenColor };
              } else {
                action = { type: 'play_card', cardId: card.id };
              }
            } else if (view.canPassAfterDraw) {
              action = { type: 'pass_after_draw' };
            } else {
              action = { type: 'draw_card' };
            }
          }
        } else {
          // Smart bot
          action = kartuWarnaBot.chooseAction(view, rng) ?? { type: 'draw_card' };
        }

        const res = engine.applyAction(state, actorId, action);
        expect(res.ok).toBe(true);
        if (!res.ok) break;
        state = res.state;
      }

      expect(engine.isOver(state)).toBe(true);
      expect(steps).toBeLessThan(maxSteps);
      for (const p of players) {
        expect(state.hands[p.id]!.length).toBeLessThanOrEqual(25);
      }
      const results = engine.getResults(state);
      expect(results).toHaveLength(playerCount);
      expect(results[0]?.rank).toBe(1);
    }
  });
});
