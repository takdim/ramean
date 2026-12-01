import { BALAP_LIAR_CONFIG } from './config';

export interface Vec2 {
  x: number;
  y: number;
}

export interface TrackCheckpointDef {
  index: number;
  /** Normalized arc-length ratio along the closed loop in [0, 1). */
  sampleRatio: number;
  isStartFinish?: boolean;
  /** Optional custom half-width multiplier (defaults to 1.25 * roadWidth/2). */
  gateHalfWidth?: number;
}

export interface TrackStartGridDef {
  /** Signed lateral offset from centerline (negative = left, positive = right). */
  lateralOffset: number;
  /** Distance behind the start/finish line along the track loop. */
  backOffset: number;
}

export interface TrackBuildingDef {
  x: number;
  y: number;
  w: number;
  h: number;
  windowColors: string[];
}

export interface TrackDefinition {
  id: string;
  name: string;
  theme: 'night-city' | string;
  roadWidth: number;
  maxOffRoadDist: number;
  centerline: Vec2[];
  checkpoints: TrackCheckpointDef[];
  startGrid: TrackStartGridDef[];
  buildings?: TrackBuildingDef[];
}

export interface TrackSample {
  x: number;
  y: number;
  /** Unit forward tangent along the loop. */
  tx: number;
  ty: number;
  /** Unit right-hand normal perpendicular to tangent. */
  nx: number;
  ny: number;
  /** Cumulative arc length from sample 0. */
  s: number;
}

export interface CompiledCheckpoint {
  index: number;
  isStartFinish: boolean;
  s: number;
  x: number;
  y: number;
  tx: number;
  ty: number;
  nx: number;
  ny: number;
  halfWidth: number;
  /** Gate segment endpoints (p1 -> p2). */
  ax: number;
  ay: number;
  bx: number;
  by: number;
}

export interface StartGridPose {
  x: number;
  y: number;
  heading: number;
}

export interface TrackBounds {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
  width: number;
  height: number;
}

export interface CompiledTrack {
  def: TrackDefinition;
  samples: TrackSample[];
  totalLength: number;
  halfRoadWidth: number;
  respawnThreshold: number;
  checkpoints: CompiledCheckpoint[];
  startGrid: StartGridPose[];
  bounds: TrackBounds;
}

export interface TrackProjection {
  /** Closest arc-length position along loop in [0, totalLength). */
  s: number;
  /** Normalized progress in [0, 1). */
  progress: number;
  /** Unsigned distance from car center to centerline. */
  distance: number;
  /** Signed lateral offset along right normal. */
  signedLateral: number;
  /** Closest point on centerline. */
  x: number;
  y: number;
  tx: number;
  ty: number;
}

function catmullRom(p0: Vec2, p1: Vec2, p2: Vec2, p3: Vec2, t: number): Vec2 {
  const t2 = t * t;
  const t3 = t2 * t;
  return {
    x:
      0.5 *
      (2 * p1.x +
        (-p0.x + p2.x) * t +
        (2 * p0.x - 5 * p1.x + 4 * p2.x - p3.x) * t2 +
        (-p0.x + 3 * p1.x - 3 * p2.x + p3.x) * t3),
    y:
      0.5 *
      (2 * p1.y +
        (-p0.y + p2.y) * t +
        (2 * p0.y - 5 * p1.y + 4 * p2.y - p3.y) * t2 +
        (-p0.y + 3 * p1.y - 3 * p2.y + p3.y) * t3),
  };
}

/**
 * Compiles a JSON TrackDefinition into evenly sampled centerline points,
 * arc-length lookup, checkpoint gates, start grid poses, and world bounds.
 */
export function compileTrack(
  def: TrackDefinition,
  samplesPerSegment = BALAP_LIAR_CONFIG.trackSamplesPerSegment,
): CompiledTrack {
  const pts = def.centerline;
  if (pts.length < 3) {
    throw new Error(`Track "${def.id}" needs at least 3 centerline points.`);
  }

  const rawPoints: Vec2[] = [];
  const n = pts.length;
  for (let i = 0; i < n; i += 1) {
    const p0 = pts[(i - 1 + n) % n]!;
    const p1 = pts[i]!;
    const p2 = pts[(i + 1) % n]!;
    const p3 = pts[(i + 2) % n]!;
    for (let step = 0; step < samplesPerSegment; step += 1) {
      rawPoints.push(catmullRom(p0, p1, p2, p3, step / samplesPerSegment));
    }
  }

  const count = rawPoints.length;
  const samples: TrackSample[] = [];
  let cumulative = 0;

  for (let i = 0; i < count; i += 1) {
    const curr = rawPoints[i]!;
    const prev = rawPoints[(i - 1 + count) % count]!;
    const next = rawPoints[(i + 1) % count]!;

    if (i > 0) {
      cumulative += Math.hypot(curr.x - prev.x, curr.y - prev.y);
    }

    const dx = next.x - prev.x;
    const dy = next.y - prev.y;
    const len = Math.hypot(dx, dy) || 1;
    const tx = dx / len;
    const ty = dy / len;
    const nx = -ty;
    const ny = tx;

    samples.push({
      x: curr.x,
      y: curr.y,
      tx,
      ty,
      nx,
      ny,
      s: cumulative,
    });
  }

  const last = rawPoints[count - 1]!;
  const first = rawPoints[0]!;
  const totalLength = cumulative + Math.hypot(first.x - last.x, first.y - last.y);

  const halfRoadWidth = def.roadWidth / 2;
  const respawnThreshold = halfRoadWidth + def.maxOffRoadDist;

  // Compile checkpoints sorted by index
  const sortedCps = [...def.checkpoints].sort((a, b) => a.index - b.index);
  const checkpoints: CompiledCheckpoint[] = sortedCps.map((cp) => {
    const wrappedRatio = ((cp.sampleRatio % 1) + 1) % 1;
    const targetS = wrappedRatio * totalLength;
    const sample = sampleTrackAtArcLength(samples, totalLength, targetS);
    const halfWidth = cp.gateHalfWidth ?? halfRoadWidth + def.maxOffRoadDist * 0.85;
    return {
      index: cp.index,
      isStartFinish: Boolean(cp.isStartFinish || cp.index === 0),
      s: targetS,
      x: sample.x,
      y: sample.y,
      tx: sample.tx,
      ty: sample.ty,
      nx: sample.nx,
      ny: sample.ny,
      halfWidth,
      ax: sample.x - sample.nx * halfWidth,
      ay: sample.y - sample.ny * halfWidth,
      bx: sample.x + sample.nx * halfWidth,
      by: sample.y + sample.ny * halfWidth,
    };
  });

  // Compile start grid poses positioned behind checkpoint 0 (start/finish)
  const startS = checkpoints[0]?.s ?? 0;
  const startGrid: StartGridPose[] = def.startGrid.map((slot) => {
    const poseS = (((startS - slot.backOffset) % totalLength) + totalLength) % totalLength;
    const sample = sampleTrackAtArcLength(samples, totalLength, poseS);
    return {
      x: sample.x + sample.nx * slot.lateralOffset,
      y: sample.y + sample.ny * slot.lateralOffset,
      heading: Math.atan2(sample.ty, sample.tx),
    };
  });

  // Compute world bounds including grass margin and buildings
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  const pad = respawnThreshold + 180;

  for (const s of samples) {
    if (s.x - pad < minX) minX = s.x - pad;
    if (s.y - pad < minY) minY = s.y - pad;
    if (s.x + pad > maxX) maxX = s.x + pad;
    if (s.y + pad > maxY) maxY = s.y + pad;
  }
  for (const b of def.buildings ?? []) {
    if (b.x - 40 < minX) minX = b.x - 40;
    if (b.y - 40 < minY) minY = b.y - 40;
    if (b.x + b.w + 40 > maxX) maxX = b.x + b.w + 40;
    if (b.y + b.h + 40 > maxY) maxY = b.y + b.h + 40;
  }

  return {
    def,
    samples,
    totalLength,
    halfRoadWidth,
    respawnThreshold,
    checkpoints,
    startGrid,
    bounds: {
      minX,
      minY,
      maxX,
      maxY,
      width: maxX - minX,
      height: maxY - minY,
    },
  };
}

export function sampleTrackAtArcLength(
  samples: readonly TrackSample[],
  totalLength: number,
  rawS: number,
): TrackSample {
  const s = ((rawS % totalLength) + totalLength) % totalLength;
  const count = samples.length;

  // Binary search on monotonically increasing sample.s
  let lo = 0;
  let hi = count - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (samples[mid]!.s <= s) {
      lo = mid;
    } else {
      hi = mid - 1;
    }
  }

  const a = samples[lo]!;
  const b = samples[(lo + 1) % count]!;
  const segLen = lo === count - 1 ? totalLength - a.s : b.s - a.s;
  const t = segLen > 1e-6 ? Math.max(0, Math.min(1, (s - a.s) / segLen)) : 0;

  const txRaw = a.tx + (b.tx - a.tx) * t;
  const tyRaw = a.ty + (b.ty - a.ty) * t;
  const tLen = Math.hypot(txRaw, tyRaw) || 1;
  const tx = txRaw / tLen;
  const ty = tyRaw / tLen;

  return {
    x: a.x + (b.x - a.x) * t,
    y: a.y + (b.y - a.y) * t,
    tx,
    ty,
    nx: -ty,
    ny: tx,
    s,
  };
}

/**
 * Projects an arbitrary world point (px, py) onto the closest centerline segment.
 */
export function projectPointOntoTrack(
  track: CompiledTrack,
  px: number,
  py: number,
): TrackProjection {
  const samples = track.samples;
  const count = samples.length;

  let bestDistSq = Infinity;
  let bestS = 0;
  let bestX = samples[0]!.x;
  let bestY = samples[0]!.y;
  let bestTx = samples[0]!.tx;
  let bestTy = samples[0]!.ty;
  let bestNx = samples[0]!.nx;
  let bestNy = samples[0]!.ny;

  for (let i = 0; i < count; i += 1) {
    const a = samples[i]!;
    const b = samples[(i + 1) % count]!;
    const abx = b.x - a.x;
    const aby = b.y - a.y;
    const abLenSq = abx * abx + aby * aby;
    if (abLenSq < 1e-9) continue;

    const apx = px - a.x;
    const apy = py - a.y;
    const t = Math.max(0, Math.min(1, (apx * abx + apy * aby) / abLenSq));

    const cx = a.x + abx * t;
    const cy = a.y + aby * t;
    const dx = px - cx;
    const dy = py - cy;
    const distSq = dx * dx + dy * dy;

    if (distSq < bestDistSq) {
      bestDistSq = distSq;
      const segLen = Math.sqrt(abLenSq);
      bestS = (a.s + segLen * t) % track.totalLength;
      bestX = cx;
      bestY = cy;
      bestTx = abx / segLen;
      bestTy = aby / segLen;
      bestNx = -bestTy;
      bestNy = bestTx;
    }
  }

  const dx = px - bestX;
  const dy = py - bestY;
  return {
    s: bestS,
    progress: bestS / track.totalLength,
    distance: Math.sqrt(bestDistSq),
    signedLateral: dx * bestNx + dy * bestNy,
    x: bestX,
    y: bestY,
    tx: bestTx,
    ty: bestTy,
  };
}

/**
 * Checks whether movement segment (x0,y0) -> (x1,y1) crosses a checkpoint gate
 * in the forward track direction.
 */
export function crossedCheckpointForward(
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  cp: CompiledCheckpoint,
): boolean {
  const dx = x1 - x0;
  const dy = y1 - y0;
  // Require forward dot product with checkpoint tangent
  if (dx * cp.tx + dy * cp.ty <= 0) return false;

  // Segment intersection between movement (x0,y0)->(x1,y1) and gate (ax,ay)->(bx,by)
  const gx = cp.bx - cp.ax;
  const gy = cp.by - cp.ay;
  const denom = dx * gy - dy * gx;
  if (Math.abs(denom) < 1e-7) return false;

  const qpx = cp.ax - x0;
  const qpy = cp.ay - y0;
  const t = (qpx * gy - qpy * gx) / denom;
  const u = (qpx * dy - qpy * dx) / denom;

  return t >= 0 && t <= 1 && u >= 0 && u <= 1;
}

/**
 * Procedurally renders the entire static track layer onto an offscreen canvas
 * (night city backdrop, lit buildings, dark grass shoulder, red/white & cyan/white curbs,
 * asphalt surface, dashed center line, and checkered start/finish strip).
 */
export function buildTrackBackdropCanvas(
  track: CompiledTrack,
  scale = 1,
): { canvas: HTMLCanvasElement; offsetX: number; offsetY: number; scale: number } {
  const { bounds, samples, def, checkpoints } = track;
  const widthPx = Math.max(1, Math.ceil(bounds.width * scale));
  const heightPx = Math.max(1, Math.ceil(bounds.height * scale));

  const canvas = document.createElement('canvas');
  canvas.width = widthPx;
  canvas.height = heightPx;

  const ctx = canvas.getContext('2d');
  if (!ctx) {
    return { canvas, offsetX: bounds.minX, offsetY: bounds.minY, scale };
  }

  ctx.save();
  ctx.scale(scale, scale);
  ctx.translate(-bounds.minX, -bounds.minY);

  // 1. Night city grass / park base with subtle geometric grid
  ctx.fillStyle = '#151B1F';
  ctx.fillRect(bounds.minX, bounds.minY, bounds.width, bounds.height);

  ctx.strokeStyle = 'rgba(76, 201, 240, 0.06)';
  ctx.lineWidth = 2;
  const gridStep = 80;
  const startGridX = Math.floor(bounds.minX / gridStep) * gridStep;
  const startGridY = Math.floor(bounds.minY / gridStep) * gridStep;
  ctx.beginPath();
  for (let gx = startGridX; gx <= bounds.maxX; gx += gridStep) {
    ctx.moveTo(gx, bounds.minY);
    ctx.lineTo(gx, bounds.maxY);
  }
  for (let gy = startGridY; gy <= bounds.maxY; gy += gridStep) {
    ctx.moveTo(bounds.minX, gy);
    ctx.lineTo(bounds.maxX, gy);
  }
  ctx.stroke();

  const traceLoop = () => {
    ctx.beginPath();
    for (let i = 0; i < samples.length; i += 1) {
      const s = samples[i]!;
      if (i === 0) ctx.moveTo(s.x, s.y);
      else ctx.lineTo(s.x, s.y);
    }
    ctx.closePath();
  };

  // 2. Grass runoff shoulder band (visual guide before respawn limit)
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  traceLoop();
  ctx.strokeStyle = '#1C2E28';
  ctx.lineWidth = def.roadWidth + def.maxOffRoadDist * 2;
  ctx.stroke();

  // Subtle dashed respawn boundary hint
  traceLoop();
  ctx.save();
  ctx.setLineDash([16, 18]);
  ctx.strokeStyle = 'rgba(255, 107, 74, 0.25)';
  ctx.lineWidth = def.roadWidth + def.maxOffRoadDist * 2;
  ctx.stroke();
  ctx.restore();

  // Re-fill inner grass shoulder cleanly
  traceLoop();
  ctx.strokeStyle = '#1B2D27';
  ctx.lineWidth = def.roadWidth + def.maxOffRoadDist * 1.94;
  ctx.stroke();

  // 3. Neo-brutalism outer ink outline + alternating red/white curb segments
  traceLoop();
  ctx.strokeStyle = '#111111';
  ctx.lineWidth = def.roadWidth + 32;
  ctx.stroke();

  traceLoop();
  ctx.strokeStyle = '#FFFFFF';
  ctx.lineWidth = def.roadWidth + 24;
  ctx.stroke();

  ctx.save();
  traceLoop();
  ctx.setLineDash([28, 28]);
  ctx.strokeStyle = '#FF6B4A';
  ctx.lineWidth = def.roadWidth + 24;
  ctx.stroke();
  ctx.restore();

  // 4. Asphalt surface
  traceLoop();
  ctx.strokeStyle = '#212730';
  ctx.lineWidth = def.roadWidth;
  ctx.stroke();

  // Inner edge cyan/white accent line
  ctx.save();
  traceLoop();
  ctx.strokeStyle = 'rgba(76, 201, 240, 0.16)';
  ctx.lineWidth = def.roadWidth - 16;
  ctx.stroke();
  traceLoop();
  ctx.strokeStyle = '#232A34';
  ctx.lineWidth = def.roadWidth - 22;
  ctx.stroke();
  ctx.restore();

  // 5. Yellow dashed center line
  ctx.save();
  traceLoop();
  ctx.setLineDash([28, 28]);
  ctx.strokeStyle = 'rgba(255, 210, 63, 0.65)';
  ctx.lineWidth = 5;
  ctx.stroke();
  ctx.restore();

  // 6. Subtle checkpoint markers + Checkered Start/Finish Line
  for (const cp of checkpoints) {
    ctx.save();
    ctx.translate(cp.x, cp.y);
    ctx.rotate(Math.atan2(cp.ty, cp.tx));

    if (cp.isStartFinish) {
      const stripW = 28;
      const roadH = def.roadWidth;
      const cell = 14;
      const rows = Math.ceil(roadH / cell);

      ctx.fillStyle = '#111111';
      ctx.fillRect(-stripW / 2 - 3, -roadH / 2, stripW + 6, roadH);

      for (let r = 0; r < rows; r += 1) {
        for (let c = 0; c < 2; c += 1) {
          const y = -roadH / 2 + r * cell;
          const h = Math.min(cell, roadH / 2 - y);
          if (h <= 0) continue;
          ctx.fillStyle = (r + c) % 2 === 0 ? '#FFFFFF' : '#111111';
          ctx.fillRect(-stripW / 2 + c * cell, y, cell, h);
        }
      }
    } else {
      // Subtle glowing road sector line
      ctx.strokeStyle = 'rgba(76, 201, 240, 0.25)';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(0, -def.roadWidth / 2 + 4);
      ctx.lineTo(0, def.roadWidth / 2 - 4);
      ctx.stroke();
    }
    ctx.restore();
  }

  // 7. Ambient Neo-Brutalist Night City Buildings
  for (const b of def.buildings ?? []) {
    // Hard drop shadow
    ctx.fillStyle = '#0B0E12';
    ctx.fillRect(b.x + 10, b.y + 10, b.w, b.h);

    ctx.fillStyle = '#252D38';
    ctx.strokeStyle = '#111111';
    ctx.lineWidth = 4;
    ctx.fillRect(b.x, b.y, b.w, b.h);
    ctx.strokeRect(b.x, b.y, b.w, b.h);

    // Lit neon windows
    const padX = 18;
    const padY = 18;
    const winW = 24;
    const winH = 22;
    const gapX = 14;
    const gapY = 14;
    const cols = Math.max(1, Math.floor((b.w - padX * 2 + gapX) / (winW + gapX)));
    const rows = Math.max(1, Math.floor((b.h - padY * 2 + gapY) / (winH + gapY)));

    let idx = 0;
    for (let r = 0; r < rows; r += 1) {
      for (let c = 0; c < cols; c += 1) {
        const color = b.windowColors[idx % b.windowColors.length] ?? '#FFD23F';
        ctx.fillStyle = color;
        ctx.globalAlpha = (r + c) % 3 === 0 ? 0.85 : 0.45;
        ctx.fillRect(
          b.x + padX + c * (winW + gapX),
          b.y + padY + r * (winH + gapY),
          winW,
          winH,
        );
        idx += 1;
      }
    }
    ctx.globalAlpha = 1;
  }

  ctx.restore();

  return { canvas, offsetX: bounds.minX, offsetY: bounds.minY, scale };
}
