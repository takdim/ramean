import type { MabarBot } from '../_core/types';
import type { TebakAngkaAction, TebakAngkaView } from './index';

/**
 * Trivial random-legal-move bot for Tebak Angka.
 * Picks a random integer within the currently narrowed legal range [minBound, maxBound].
 */
export const tebakAngkaBot: MabarBot<TebakAngkaView, TebakAngkaAction> = {
  id: 'tebak-angka-random-bot',
  name: 'Bot Santuy',
  chooseAction(view, rng) {
    if (view.finished || !view.isYourTurn) return null;

    const alreadyGuessed = new Set(view.guesses.map((g) => g.value));
    const candidates: number[] = [];
    for (let n = view.minBound; n <= view.maxBound; n += 1) {
      if (!alreadyGuessed.has(n)) {
        candidates.push(n);
      }
    }

    if (candidates.length === 0) {
      return { type: 'pass' };
    }

    const pickIndex = Math.floor(rng() * candidates.length);
    return { type: 'guess', value: candidates[pickIndex]! };
  },
};
