import type { WordDifficulty } from './config';

export interface WordEntry {
  word: string;
  category: 'kuliner' | 'hewan' | 'tongkrongan' | 'aktivitas';
  difficulty: WordDifficulty;
  aliases?: string[];
}

export type GuessEvaluation = 'exact' | 'close' | 'wrong';

/**
 * Normalizes Indonesian guesses so casing, punctuation, extra spaces, and
 * hyphens ("kura-kura" vs "kura kura") never unfairly fail a player.
 */
export function normalizeGuessText(raw: string): string {
  return raw
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[-_]/g, ' ')
    .replace(/[^a-z0-9\s]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export function levenshteinDistance(a: string, b: string): number {
  if (a === b) return 0;
  if (a.length === 0) return b.length;
  if (b.length === 0) return a.length;

  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  let curr = new Array<number>(b.length + 1);

  for (let i = 1; i <= a.length; i += 1) {
    curr[0] = i;
    const chA = a[i - 1];
    for (let j = 1; j <= b.length; j += 1) {
      const cost = chA === b[j - 1] ? 0 : 1;
      curr[j] = Math.min(prev[j]! + 1, curr[j - 1]! + 1, prev[j - 1]! + cost);
    }
    [prev, curr] = [curr, prev];
  }

  return prev[b.length]!;
}

export function evaluateGuess(guessRaw: string, target: WordEntry): GuessEvaluation {
  const guess = normalizeGuessText(guessRaw);
  if (!guess) return 'wrong';

  const candidates = [target.word, ...(target.aliases ?? [])]
    .map(normalizeGuessText)
    .filter(Boolean);

  const guessNoSpace = guess.replace(/\s+/g, '');

  // 1. Exact match against main word or any alias (with or without spaces)
  for (const cand of candidates) {
    if (guess === cand || guessNoSpace === cand.replace(/\s+/g, '')) {
      return 'exact';
    }
  }

  // 2. Close match (small typo or matching a main token of a multi-word target)
  const mainTarget = candidates[0] ?? '';
  const mainTokens = mainTarget.split(' ').filter((t) => t.length >= 3);
  if (mainTokens.length >= 2) {
    const guessTokens = guess.split(' ');
    for (const token of mainTokens) {
      if (guessTokens.includes(token)) {
        return 'close';
      }
    }
  }

  for (const cand of candidates) {
    const candCompact = cand.replace(/\s+/g, '');
    const maxTypo = candCompact.length <= 5 ? 1 : 2;
    const dist = levenshteinDistance(guessNoSpace, candCompact);
    if (dist > 0 && dist <= maxTypo) {
      return 'close';
    }
  }

  return 'wrong';
}

/**
 * Builds the masked hint string shown on TV and guesser phones.
 * Spaces stay visible (rendered with wider spacing); letters in `revealedIndices` show uppercase.
 */
export function buildHintString(word: string, revealedIndices: ReadonlySet<number>): string {
  let out = '';
  for (let i = 0; i < word.length; i += 1) {
    const ch = word[i]!;
    if (ch === ' ') {
      out += '   ';
    } else if (ch === '-') {
      out += ' - ';
    } else if (revealedIndices.has(i)) {
      out += `${ch.toUpperCase()} `;
    } else {
      out += '_ ';
    }
  }
  return out.trimEnd();
}

/**
 * Picks up to `count` letter indices to reveal progressively without ever giving away the whole word.
 */
export function selectHintRevealOrder(word: string, rng: () => number = Math.random): number[] {
  const letterIndices: number[] = [];
  for (let i = 0; i < word.length; i += 1) {
    if (/[a-zA-Z0-9]/.test(word[i]!)) {
      letterIndices.push(i);
    }
  }
  // Never reveal more than ~35% of letters (and max 3 letters)
  const maxReveal = Math.min(3, Math.max(1, Math.floor(letterIndices.length * 0.35)));
  const pool = [...letterIndices];
  for (let i = pool.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    [pool[i], pool[j]] = [pool[j]!, pool[i]!];
  }
  return pool.slice(0, maxReveal);
}

/**
 * Guesser points: faster guess + earlier order earn bigger scores.
 * First guesser gets a +80 speedster bonus!
 */
export function calculateGuesserPoints(
  timeLeftSec: number,
  durationSec: number,
  guessOrderIndex: number,
): number {
  const ratio = durationSec > 0 ? Math.max(0, Math.min(1, timeLeftSec / durationSec)) : 0;
  const base = 180 + Math.round(ratio * 240);
  const orderBonus = guessOrderIndex === 0 ? 80 : guessOrderIndex === 1 ? 40 : 0;
  return base + orderBonus;
}

/**
 * Drawer points: rewarded for every player who successfully guesses, plus a bonus
 * if everyone guesses the drawing.
 */
export function calculateDrawerBonus(guessedCount: number, totalGuessers: number): number {
  if (guessedCount <= 0 || totalGuessers <= 0) return 0;
  const perGuesser = Math.round(280 / Math.max(1, totalGuessers));
  const allBonus = guessedCount >= totalGuessers ? 100 : 0;
  return guessedCount * perGuesser + allBonus;
}
