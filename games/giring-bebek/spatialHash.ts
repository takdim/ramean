export interface SpatialPoint {
  id: number;
  x: number;
  y: number;
}

/**
 * Lightweight 2D spatial hash grid for fast O(1) neighbor queries in boids steering.
 * Deterministically iterates inserted items in insertion order.
 */
export class SpatialHashGrid<T extends SpatialPoint> {
  readonly cellSize: number;
  readonly cols: number;
  readonly rows: number;
  private readonly buckets: T[][];

  constructor(worldWidth: number, worldHeight: number, cellSize: number) {
    this.cellSize = Math.max(16, cellSize);
    this.cols = Math.max(1, Math.ceil(worldWidth / this.cellSize));
    this.rows = Math.max(1, Math.ceil(worldHeight / this.cellSize));
    this.buckets = Array.from({ length: this.cols * this.rows }, () => []);
  }

  clear(): void {
    for (let i = 0; i < this.buckets.length; i += 1) {
      this.buckets[i]!.length = 0;
    }
  }

  private clampCell(cx: number, cy: number): number {
    const col = Math.max(0, Math.min(this.cols - 1, cx));
    const row = Math.max(0, Math.min(this.rows - 1, cy));
    return row * this.cols + col;
  }

  insert(item: T): void {
    const cx = Math.floor(item.x / this.cellSize);
    const cy = Math.floor(item.y / this.cellSize);
    this.buckets[this.clampCell(cx, cy)]!.push(item);
  }

  queryRadius(x: number, y: number, radius: number, out: T[] = []): T[] {
    out.length = 0;
    const minCx = Math.max(0, Math.floor((x - radius) / this.cellSize));
    const maxCx = Math.min(this.cols - 1, Math.floor((x + radius) / this.cellSize));
    const minCy = Math.max(0, Math.floor((y - radius) / this.cellSize));
    const maxCy = Math.min(this.rows - 1, Math.floor((y + radius) / this.cellSize));
    const rSq = radius * radius;

    for (let cy = minCy; cy <= maxCy; cy += 1) {
      const rowOffset = cy * this.cols;
      for (let cx = minCx; cx <= maxCx; cx += 1) {
        const bucket = this.buckets[rowOffset + cx]!;
        for (let i = 0; i < bucket.length; i += 1) {
          const candidate = bucket[i]!;
          const dx = candidate.x - x;
          const dy = candidate.y - y;
          if (dx * dx + dy * dy <= rSq) {
            out.push(candidate);
          }
        }
      }
    }
    return out;
  }
}
