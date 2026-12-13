import { describe, expect, it } from 'vitest';
import type { GameResult, HostFeedbackPayload, PlayerPublic, SfxName } from '@ramean/shared';
import {
  buildHintString,
  calculateDrawerBonus,
  calculateGuesserPoints,
  evaluateGuess,
  normalizeGuessText,
  selectHintRevealOrder,
  type WordEntry,
} from './matching';
import { CoretCepatSimulation, type CoretMatchSummary } from './simulation';
import coretCepatGame from './index';

const MOCK_PLAYERS: PlayerPublic[] = [
  {
    id: 'p1',
    name: 'Bimo',
    avatar: 'ceria',
    color: '#FF6B4A',
    connected: true,
    lastSeen: 0,
  },
  {
    id: 'p2',
    name: 'Sasa',
    avatar: 'centil',
    color: '#4CC9F0',
    connected: true,
    lastSeen: 0,
  },
  {
    id: 'p3',
    name: 'Raka',
    avatar: 'ambis',
    color: '#2EC4B6',
    connected: true,
    lastSeen: 0,
  },
];

describe('Coret Cepat matching & scoring helpers', () => {
  const sampleWord: WordEntry = {
    word: 'Nasi Goreng',
    category: 'kuliner',
    difficulty: 'sedang',
    aliases: ['nasgor'],
  };

  it('normalizes casing, accents, hyphens, and punctuation', () => {
    expect(normalizeGuessText('  Kura-Kura!! ')).toBe('kura kura');
    expect(normalizeGuessText('Nasi   Goreng?')).toBe('nasi goreng');
  });

  it('matches exact words, space-collapsed forms, and aliases', () => {
    expect(evaluateGuess('Nasi Goreng', sampleWord)).toBe('exact');
    expect(evaluateGuess('nasigoreng', sampleWord)).toBe('exact');
    expect(evaluateGuess('NASGOR!', sampleWord)).toBe('exact');
  });

  it('detects close typos and partial multi-word matches', () => {
    expect(evaluateGuess('nasi gorng', sampleWord)).toBe('close');
    expect(evaluateGuess('nasi', sampleWord)).toBe('close');
    expect(evaluateGuess('sepeda', sampleWord)).toBe('wrong');
  });

  it('builds progressive hint masks without revealing all letters', () => {
    const order = selectHintRevealOrder('Nasi Goreng', () => 0.1);
    expect(order.length).toBeGreaterThanOrEqual(1);
    expect(order.length).toBeLessThanOrEqual(3);

    const masked0 = buildHintString('Bakso', new Set());
    expect(masked0).toBe('_ _ _ _ _');
    const masked1 = buildHintString('Bakso', new Set([0, 3]));
    expect(masked1).toBe('B _ _ S _');
  });

  it('awards higher points for faster and earlier guesses plus drawer bonus', () => {
    const firstFast = calculateGuesserPoints(55, 60, 0);
    const secondSlow = calculateGuesserPoints(10, 60, 1);
    expect(firstFast).toBeGreaterThan(secondSlow);

    expect(calculateDrawerBonus(0, 2)).toBe(0);
    expect(calculateDrawerBonus(2, 2)).toBeGreaterThan(calculateDrawerBonus(1, 2));
  });
});

describe('Coret Cepat simulation lifecycle', () => {
  it('exposes valid GameModule metadata', () => {
    expect(coretCepatGame.meta.id).toBe('coret-cepat');
    expect(coretCepatGame.meta.controllerType).toBe('draw');
    expect(coretCepatGame.meta.minPlayers).toBe(2);
    expect(coretCepatGame.meta.maxPlayers).toBe(8);
  });

  it('runs countdown -> choosing -> drawing (strokes, undo, guesses, hints, early reveal) -> finish', () => {
    const feedbacks: Array<{ target?: string; payload: HostFeedbackPayload }> = [];
    const sfx: SfxName[] = [];
    let completed: { results: GameResult[]; summary: CoretMatchSummary } | null = null;

    const sim = new CoretCepatSimulation(
      {
        sendFeedback: (payload, targetPlayerId) => {
          feedbacks.push({ target: targetPlayerId, payload });
        },
        playSfx: (name) => sfx.push(name),
        onComplete: (results, summary) => {
          completed = { results, summary };
        },
      },
      () => 0.25,
    );

    sim.start(MOCK_PLAYERS, 'kuliner', 'kilat');
    expect(sim.phase).toBe('countdown');
    expect(sim.turnOrder.length).toBe(6); // 3 players * 2 rounds

    // Advance past 3s countdown
    for (let i = 0; i < 16; i += 1) sim.update(0.2);
    expect(sim.phase).toBe('choosing');
    expect(sim.wordChoices.length).toBe(3);

    const drawerId = sim.currentDrawerId!;
    const guessers = MOCK_PLAYERS.filter((p) => p.id !== drawerId);

    // Non-drawer cannot pick word
    sim.onInput(guessers[0]!.id, { type: 'draw', action: 'pick_word', wordIndex: 0 });
    expect(sim.phase).toBe('choosing');

    // Drawer picks word 0
    sim.onInput(drawerId, { type: 'draw', action: 'pick_word', wordIndex: 0 });
    expect(sim.phase).toBe('drawing');
    const targetWord = sim.activeWord!.word;

    // Drawer draws strokes, appends points, undoes, and clears
    sim.onInput(drawerId, {
      type: 'draw',
      action: 'stroke',
      strokeId: 's1',
      color: '#EF4444',
      size: 0.015,
      points: [
        [0.1, 0.2],
        [0.3, 0.4],
      ],
      isStart: true,
    });
    sim.onInput(drawerId, {
      type: 'draw',
      action: 'stroke',
      strokeId: 's1',
      color: '#EF4444',
      size: 0.015,
      points: [[0.5, 0.6]],
      isEnd: true,
    });
    expect(sim.strokes.length).toBe(1);
    expect(sim.strokes[0]!.points.length).toBe(3);

    sim.onInput(drawerId, {
      type: 'draw',
      action: 'stroke',
      strokeId: 's2',
      color: '#111111',
      size: 0.015,
      points: [[0.2, 0.2]],
    });
    expect(sim.strokes.length).toBe(2);

    sim.onInput(drawerId, { type: 'draw', action: 'undo' });
    expect(sim.strokes.length).toBe(1);

    // Drawer cannot guess their own word
    sim.onInput(drawerId, { type: 'text', text: targetWord });
    expect(sim.guessedThisTurn.size).toBe(0);

    // Guesser 1 submits wrong guess then exact answer
    sim.onInput(guessers[0]!.id, { type: 'text', text: 'bukan ini' });
    expect(sim.guessedThisTurn.size).toBe(0);

    sim.onInput(guessers[0]!.id, { type: 'text', text: targetWord });
    expect(sim.guessedThisTurn.has(guessers[0]!.id)).toBe(true);
    expect(sim.players.get(guessers[0]!.id)!.score).toBeGreaterThan(0);

    // Reaction works after guessing
    sim.onInput(guessers[0]!.id, { type: 'draw', action: 'react', emoji: '😂' });
    expect(sim.reactions.length).toBe(1);

    // Guesser 2 guesses correctly -> triggers early reveal
    sim.onInput(guessers[1]!.id, { type: 'text', text: targetWord });
    expect(sim.guessedThisTurn.size).toBe(2);
    expect(sim.drawerPointsThisTurn).toBeGreaterThan(0);

    // Advance past 0.7s early reveal delay
    for (let i = 0; i < 6; i += 1) sim.update(0.2);
    expect(sim.phase).toBe('turn_reveal');
    expect(sim.gallery.length).toBe(1);
    expect(sim.gallery[0]!.strokes.length).toBe(1);

    // Fast-forward through all remaining turns until match completes
    let safety = 0;
    while (sim.phase !== 'finished' && safety < 4000) {
      sim.update(0.25);
      safety += 1;
    }

    expect(sim.phase).toBe('finished');
    expect(completed).not.toBeNull();
    expect(completed!.results.length).toBe(3);
    expect(completed!.summary.totalWordsDrawn).toBe(6);
    expect(completed!.summary.totalCorrectGuesses).toBe(2);
    expect(sfx).toContain('correct');
    expect(sfx).toContain('fanfare');
    expect(feedbacks.some((f) => f.payload.type === 'draw:state')).toBe(true);
  });

  it('supports manual eraser strokes with larger width alongside normal strokes, undo, and clear', () => {
    const sim = new CoretCepatSimulation(
      {
        sendFeedback: () => {},
        playSfx: () => {},
        onComplete: () => {},
      },
      () => 0.4,
    );
    sim.start(MOCK_PLAYERS, 'campuran', 'normal');
    for (let i = 0; i < 16; i += 1) sim.update(0.2);
    const drawerId = sim.currentDrawerId!;
    sim.onInput(drawerId, { type: 'draw', action: 'pick_word', wordIndex: 0 });
    expect(sim.phase).toBe('drawing');

    sim.onInput(drawerId, {
      type: 'draw',
      action: 'stroke',
      strokeId: 'brush-1',
      color: '#EF4444',
      size: 0.015,
      points: [
        [0.2, 0.2],
        [0.5, 0.5],
      ],
      isStart: true,
    });
    sim.onInput(drawerId, {
      type: 'draw',
      action: 'stroke',
      strokeId: 'eraser-1',
      color: '#FFFFFF',
      size: 0.062,
      isEraser: true,
      points: [
        [0.3, 0.3],
        [0.4, 0.4],
      ],
      isStart: true,
    });

    expect(sim.strokes.length).toBe(2);
    expect(sim.strokes[0]!.isEraser).toBeUndefined();
    expect(sim.strokes[1]!.isEraser).toBe(true);
    expect(sim.strokes[1]!.color).toBe('#FFFFFF');
    expect(sim.strokes[1]!.size).toBeCloseTo(0.062, 3);

    sim.onInput(drawerId, { type: 'draw', action: 'undo' });
    expect(sim.strokes.length).toBe(1);
    sim.onInput(drawerId, { type: 'draw', action: 'clear' });
    expect(sim.strokes.length).toBe(0);
    expect(sim.hudDirty).toBe(true);
  });

  it('marks hudDirty immediately when first stroke arrives so the blank canvas overlay clears right away', () => {
    const sim = new CoretCepatSimulation(
      {
        sendFeedback: () => {},
        playSfx: () => {},
        onComplete: () => {},
      },
      () => 0.4,
    );
    sim.start(MOCK_PLAYERS, 'campuran', 'normal');
    for (let i = 0; i < 16; i += 1) sim.update(0.2);
    const drawerId = sim.currentDrawerId!;
    sim.onInput(drawerId, { type: 'draw', action: 'pick_word', wordIndex: 0 });

    sim.canvasDirty = false;
    sim.hudDirty = false;

    sim.onInput(drawerId, {
      type: 'draw',
      action: 'stroke',
      strokeId: 'first-stroke',
      color: '#111111',
      size: 0.015,
      points: [[0.5, 0.5]],
      isStart: true,
    });

    expect(sim.canvasDirty).toBe(true);
    expect(sim.hudDirty).toBe(true);
  });

  it('deduplicates identical start/end points on single-tap dots so TV renders the dot cleanly', () => {
    const sim = new CoretCepatSimulation(
      {
        sendFeedback: () => {},
        playSfx: () => {},
        onComplete: () => {},
      },
      () => 0.4,
    );
    sim.start(MOCK_PLAYERS, 'campuran', 'normal');
    for (let i = 0; i < 16; i += 1) sim.update(0.2);
    const drawerId = sim.currentDrawerId!;
    sim.onInput(drawerId, { type: 'draw', action: 'pick_word', wordIndex: 0 });

    sim.onInput(drawerId, {
      type: 'draw',
      action: 'stroke',
      strokeId: 'dot-1',
      color: '#111111',
      size: 0.015,
      points: [[0.5, 0.5]],
      isStart: true,
    });
    sim.onInput(drawerId, {
      type: 'draw',
      action: 'stroke',
      strokeId: 'dot-1',
      color: '#111111',
      size: 0.015,
      points: [[0.5, 0.5]],
      isEnd: true,
    });

    expect(sim.strokes.length).toBe(1);
    expect(sim.strokes[0]!.points).toEqual([[0.5, 0.5]]);
  });
});
