import { describe, expect, it, vi } from 'vitest';
import type { GameHostHooks, PlayerPublic } from '@ramean/shared';
import rawQuestions from './questions.json';
import { calculateQuizPoints } from './scoring';
import { KuisCepatGame, type QuizQuestion } from './index';

const MOCK_PLAYERS: PlayerPublic[] = [
  {
    id: 'p1',
    name: 'Udin',
    avatar: 'ceria',
    color: '#FF6B4A',
    connected: true,
    lastSeen: 0,
  },
  {
    id: 'p2',
    name: 'Sasa',
    avatar: 'centil',
    color: '#FFD23F',
    connected: true,
    lastSeen: 0,
  },
];

describe('Kuis Cepat', () => {
  it('ships 20 valid Indonesian general-knowledge questions', () => {
    const questions = rawQuestions as QuizQuestion[];
    expect(questions).toHaveLength(20);
    for (const q of questions) {
      expect(q.question.trim().length).toBeGreaterThan(5);
      expect(q.options).toHaveLength(4);
      expect(q.correctIndex).toBeGreaterThanOrEqual(0);
      expect(q.correctIndex).toBeLessThanOrEqual(3);
    }
  });

  it('awards more points for faster correct answers and 0 for wrong answers', () => {
    const fast = calculateQuizPoints(true, 1000, 15_000);
    const slow = calculateQuizPoints(true, 12_000, 15_000);
    const wrong = calculateQuizPoints(false, 500, 15_000);

    expect(fast).toBeGreaterThan(slow);
    expect(slow).toBeGreaterThanOrEqual(500);
    expect(fast).toBeLessThanOrEqual(1000);
    expect(wrong).toBe(0);
  });

  it('plays through a full 10-question match and reports ranked results', () => {
    const game = new KuisCepatGame();
    const onGameComplete = vi.fn();
    const hooks: GameHostHooks = {
      sendFeedback: vi.fn(),
      playSfx: vi.fn(),
      isReduceMotion: () => false,
      onGameComplete,
    };

    // Mount with null-safe container stub (render not called in node env)
    game.mount(null as unknown as HTMLElement, hooks);
    game.start(MOCK_PLAYERS);

    // Advance past 3s countdown
    game.update(3.1);

    // Play 10 rounds: p1 answers quickly on option 0..3, p2 answers slower
    for (let round = 0; round < 10; round += 1) {
      game.update(0.5);
      game.onInput('p1', { type: 'choice', choiceIndex: 0 });
      game.update(1.5);
      game.onInput('p2', { type: 'choice', choiceIndex: 1 });
      // Advance past early-reveal delay (0.55s)
      game.update(0.7);
      // Advance past 4s reveal phase
      game.update(4.1);
    }

    expect(onGameComplete).toHaveBeenCalledTimes(1);
    const results = game.getResults();
    expect(results).toHaveLength(2);
    expect(results[0]!.rank).toBe(1);
    expect(results[1]!.rank).toBe(2);
    expect(results[0]!.score).toBeGreaterThanOrEqual(results[1]!.score);
    expect(results[0]!.totalQuestions).toBe(10);
  });
});
