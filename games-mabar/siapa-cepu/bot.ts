import type { MabarBot } from '../_core/types';
import type { SiapaCepuAction, SiapaCepuView } from './index';
import { NYIMAK_BLUFF_HINTS, SIAPA_CEPU_WORD_PAIRS } from './words';

function findHintsForWord(word: string | null): readonly string[] {
  if (!word) return NYIMAK_BLUFF_HINTS;
  const lower = word.toLowerCase();
  for (const pair of SIAPA_CEPU_WORD_PAIRS) {
    if (pair.civilianWord.toLowerCase() === lower) {
      return pair.civilianHints;
    }
    if (pair.cepuWord.toLowerCase() === lower) {
      return pair.cepuHints;
    }
  }
  return NYIMAK_BLUFF_HINTS;
}

export const siapaCepuBot: MabarBot<SiapaCepuView, SiapaCepuAction> = {
  id: 'siapa-cepu-bot',
  name: 'Bot Detektif',

  chooseAction(view, rng) {
    if (view.finished) return null;

    if (view.canSubmitClue) {
      const usedTexts = new Set(view.clues.map((c) => c.text.toLowerCase()));
      const pool = findHintsForWord(view.myWord);
      const fresh = pool.filter((h) => !usedTexts.has(h.toLowerCase()));
      const candidates = fresh.length > 0 ? fresh : NYIMAK_BLUFF_HINTS;
      const idx = Math.floor(rng() * candidates.length) % candidates.length;
      return {
        type: 'submit_clue',
        text: candidates[idx] ?? 'Cukup sering ditemui',
        spoken: false,
      };
    }

    if (view.canVote) {
      const targets = view.players.filter((p) => p.alive && p.id !== view.viewerId);
      if (targets.length === 0) return null;
      // Slightly prefer voting for someone whose clue looks generic (bluff-like)
      const genericSet = new Set(NYIMAK_BLUFF_HINTS.map((h) => h.toLowerCase()));
      const suspicious = targets.filter((t) =>
        view.clues.some(
          (c) =>
            c.round === view.round &&
            c.playerId === t.id &&
            (c.spoken || genericSet.has(c.text.toLowerCase())),
        ),
      );
      const pool = suspicious.length > 0 && rng() < 0.65 ? suspicious : targets;
      const idx = Math.floor(rng() * pool.length) % pool.length;
      return { type: 'cast_vote', targetPlayerId: pool[idx]!.id };
    }

    if (view.canNyimakGuess) {
      // Pick a plausible word from the same category
      const matchingCat = SIAPA_CEPU_WORD_PAIRS.filter(
        (p) => p.categoryLabel === view.categoryLabel,
      );
      const pool = matchingCat.length > 0 ? matchingCat : SIAPA_CEPU_WORD_PAIRS;
      const picked = pool[Math.floor(rng() * pool.length) % pool.length]!;
      return {
        type: 'nyimak_guess',
        guess: rng() < 0.5 ? picked.civilianWord : picked.cepuWord,
      };
    }

    if (view.canAdvanceRound) {
      return { type: 'next_round' };
    }

    return null;
  },
};
