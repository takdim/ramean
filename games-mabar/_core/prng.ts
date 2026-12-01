export interface PureRng {
  readonly seed: number;
  next: () => number;
  int: (min: number, max: number) => number;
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

  return {
    seed: normalized,
    next,
    int: (min: number, max: number) => Math.floor(min + (max - min + 1) * next()),
  };
}
