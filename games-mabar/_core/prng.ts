export interface PureRng {
  readonly seed: number;
  next: () => number;
  int: (min: number, max: number) => number;
  pick: <T>(items: readonly T[]) => T;
  shuffle: <T>(items: readonly T[]) => T[];
}

/**
 * Deterministic mulberry32 PRNG for pure server-authoritative Mabar HP engines.
 */
export function createPureRng(seed: number): PureRng {
  const normalized = seed >>> 0;
  let state = normalized;

  const next = (): number => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };

  const int = (min: number, max: number) => Math.floor(min + (max - min + 1) * next());

  const pick = <T>(items: readonly T[]): T => items[Math.floor(next() * items.length) % items.length]!;

  const shuffle = <T>(items: readonly T[]): T[] => {
    const out = [...items];
    for (let i = out.length - 1; i > 0; i -= 1) {
      const j = Math.floor(next() * (i + 1));
      const tmp = out[i]!;
      out[i] = out[j]!;
      out[j] = tmp;
    }
    return out;
  };

  return {
    seed: normalized,
    next,
    int,
    pick,
    shuffle,
  };
}
