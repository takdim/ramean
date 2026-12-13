export class SlidingWindowRateLimiter {
  private readonly hits = new Map<string, number[]>();

  constructor(
    private readonly maxAttempts: number,
    private readonly windowMs: number,
    private readonly now: () => number = () => Date.now(),
  ) {}

  allow(key: string): boolean {
    const current = this.now();
    const cutoff = current - this.windowMs;
    const timestamps = this.hits.get(key) ?? [];
    const recent = timestamps.filter((ts) => ts > cutoff);

    if (recent.length >= this.maxAttempts) {
      this.hits.set(key, recent);
      return false;
    }

    recent.push(current);
    this.hits.set(key, recent);
    return true;
  }

  cleanup(): void {
    const cutoff = this.now() - this.windowMs;
    for (const [key, timestamps] of this.hits.entries()) {
      const recent = timestamps.filter((ts) => ts > cutoff);
      if (recent.length === 0) {
        this.hits.delete(key);
      } else {
        this.hits.set(key, recent);
      }
    }
  }

  clear(key: string): void {
    this.hits.delete(key);
  }
}

export class InputThrottleGuard {
  private readonly lastSent = new Map<string, number>();

  constructor(
    private readonly minIntervalMs: number,
    private readonly now: () => number = () => Date.now(),
  ) {}

  allow(socketId: string): boolean {
    const current = this.now();
    const prev = this.lastSent.get(socketId) ?? 0;
    if (current - prev < this.minIntervalMs) {
      return false;
    }
    this.lastSent.set(socketId, current);
    return true;
  }

  clear(socketId: string): void {
    this.lastSent.delete(socketId);
  }
}
