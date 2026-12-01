export interface SeededRng {
  readonly seed: number;
  /** Returns a deterministic float in [0, 1). */
  next: () => number;
  /** Returns a deterministic float in [min, max). */
  range: (min: number, max: number) => number;
  /** Returns a deterministic integer in [min, max] inclusive. */
  int: (min: number, max: number) => number;
}

/**
 * Mulberry32 deterministic 32-bit PRNG.
 * Same seed produces the exact same sequence across browsers and Node.
 */
export function createSeededRng(seed: number): SeededRng {
  const normalizedSeed = seed >>> 0;
  let state = normalizedSeed;

  const next = (): number => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };

  return {
    seed: normalizedSeed,
    next,
    range: (min: number, max: number) => min + (max - min) * next(),
    int: (min: number, max: number) => Math.floor(min + (max - min + 1) * next()),
  };
}

export function generateMatchSeed(now = Date.now()): number {
  return ((now ^ (now >>> 16)) * 2654435761) >>> 0;
}
