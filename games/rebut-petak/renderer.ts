import {
  drawBlobCharacter,
  drawBurstParticles,
  drawRoundRectPath,
  escapeHtml,
  getCanvasRenderScale,
  isLowQualityMode,
  spawnBurstParticles,
  stepBurstParticles,
  type BurstParticle,
} from '../_shared/canvas';
import type { PetakPickup, PetakState, PetakTile } from './simulation';

function isColorblindMode(): boolean {
  if (typeof document === 'undefined') return false;
  return document.documentElement.dataset.colorblind === 'true';
}

function formatClock(seconds: number): string {
  const clamped = Math.max(0, Math.ceil(seconds));
  const mins = Math.floor(clamped / 60);
  const secs = clamped % 60;
  return `${mins}:${String(secs).padStart(2, '0')}`;
}

/**
 * Draws a distinct flat geometric overlay per player slot (0..7) so players with
 * color vision deficiency can distinguish every territory unambiguously.
 */
function drawColorblindPattern(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  patternIndex: number,
): void {
  const cx = x + w * 0.5;
  const cy = y + h * 0.5;
  const r = Math.min(w, h) * 0.22;

  ctx.save();
  ctx.strokeStyle = 'rgba(17, 17, 17, 0.55)';
  ctx.fillStyle = 'rgba(17, 17, 17, 0.55)';
  ctx.lineWidth = Math.max(1.8, Math.min(w, h) * 0.06);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  switch (patternIndex % 8) {
    case 0: // Diagonal stripes
      ctx.beginPath();
      ctx.moveTo(x + w * 0.2, y + h * 0.8);
      ctx.lineTo(x + w * 0.8, y + h * 0.2);
      ctx.stroke();
      break;
    case 1: // Solid center dot
      ctx.beginPath();
      ctx.arc(cx, cy, r * 0.72, 0, Math.PI * 2);
      ctx.fill();
      break;
    case 2: // X cross
      ctx.beginPath();
      ctx.moveTo(cx - r, cy - r);
      ctx.lineTo(cx + r, cy + r);
      ctx.moveTo(cx + r, cy - r);
      ctx.lineTo(cx - r, cy + r);
      ctx.stroke();
      break;
    case 3: // Hollow ring
      ctx.beginPath();
      ctx.arc(cx, cy, r * 0.9, 0, Math.PI * 2);
      ctx.stroke();
      break;
    case 4: // Upward triangle
      ctx.beginPath();
      ctx.moveTo(cx, cy - r);
      ctx.lineTo(cx + r, cy + r * 0.85);
      ctx.lineTo(cx - r, cy + r * 0.85);
      ctx.closePath();
      ctx.stroke();
      break;
    case 5: // Diamond
      ctx.beginPath();
      ctx.moveTo(cx, cy - r);
      ctx.lineTo(cx + r, cy);
      ctx.lineTo(cx, cy + r);
      ctx.lineTo(cx - r, cy);
      ctx.closePath();
      ctx.stroke();
      break;
    case 6: // Double horizontal bars
      ctx.beginPath();
      ctx.moveTo(cx - r, cy - r * 0.45);
      ctx.lineTo(cx + r, cy - r * 0.45);
      ctx.moveTo(cx - r, cy + r * 0.45);
      ctx.lineTo(cx + r, cy + r * 0.45);
      ctx.stroke();
      break;
    default: // Chevron
      ctx.beginPath();
      ctx.moveTo(cx - r, cy + r * 0.35);
      ctx.lineTo(cx, cy - r * 0.55);
      ctx.lineTo(cx + r, cy + r * 0.35);
      ctx.stroke();
      break;
  }

  ctx.restore();
}

export class RebutPetakRenderer {
  private container: HTMLElement | null = null;
  private canvas: HTMLCanvasElement | null = null;
  private ctx: CanvasRenderingContext2D | null = null;

  private hudTimerEl: HTMLElement | null = null;
  private hudStatusEl: HTMLElement | null = null;
  private hudLabelsEl: HTMLElement | null = null;
  private hudBarEl: HTMLElement | null = null;
  private hudBannerEl: HTMLElement | null = null;
  private hudDebugEl: HTMLElement | null = null;

  private particles: BurstParticle[] = [];
  private width = 1280;
  private height = 640;
  private dpr = 1;
  private debugEnabled = false;
  private bannerText = '';
  private bannerColor = '#FFD23F';
  private bannerTimer = 0;
  private hudSyncTimer = 0;
  private fpsSmoothed = 60;

  private onResizeBound: (() => void) | null = null;
  private onKeyDownBound: ((e: KeyboardEvent) => void) | null = null;

  mount(container: HTMLElement): void {
    this.unmount();
    this.container = container;

    container.innerHTML = `
      <div class="relative w-full h-full min-h-[520px] bg-[#1B1030] rounded-[24px] border-[4px] border-[#111111] shadow-[7px_7px_0px_#111111] overflow-hidden select-none flex flex-col justify-between p-3 sm:p-4 gap-2.5">
        <!-- 1. Top Bar (Timer, REBUT PETAK Banner, Status Chip) -->
        <header class="relative z-20 flex flex-wrap items-center justify-between gap-2">
          <div data-role="timer" class="flex items-center gap-2 bg-white text-[#111111] px-4 py-1.5 rounded-full border-[3px] border-[#111111] shadow-[4px_4px_0px_#111111] font-display text-2xl leading-none">
            ⏱ 1:15
          </div>

          <div class="-rotate-1 bg-white px-5 py-1 rounded-2xl border-[3.5px] border-[#111111] shadow-[5px_5px_0px_#111111]">
            <span class="font-display text-2xl sm:text-3xl tracking-wide text-[#FF6B4A]">REBUT PETAK</span>
          </div>

          <div data-role="status" class="flex items-center gap-2 bg-white text-[#111111] px-4 py-1.5 rounded-full border-[3px] border-[#111111] shadow-[4px_4px_0px_#111111] font-extrabold text-sm">
            <span class="w-3 h-3 rounded-full bg-[#9B6BFF] border border-[#111111]"></span>
            <span>Ribut di Arena</span>
          </div>
        </header>

        <!-- 2. Stacked Territory Percentage Bar -->
        <section class="relative z-20 w-full max-w-5xl mx-auto flex flex-col gap-1.5">
          <div data-role="labels" class="flex flex-wrap items-center justify-center gap-1.5"></div>
          <div data-role="bar" class="w-full h-6 rounded-full border-[3px] border-[#111111] bg-[#2A2A33] shadow-[4px_4px_0px_#111111] overflow-hidden flex"></div>
        </section>

        <!-- 3. Center Canvas 2D Grid Stage -->
        <div class="relative flex-1 min-h-[280px] w-full flex items-center justify-center">
          <canvas class="block w-full h-full"></canvas>
          <div data-role="banner" class="pointer-events-none hidden absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 z-30"></div>
          <pre data-role="debug" class="hidden pointer-events-none absolute top-2 right-2 z-30 bg-[#111111]/90 text-[#5BD5FC] border-[2px] border-[#5BD5FC] rounded-xl p-2 text-[11px] leading-snug font-mono max-w-[340px] whitespace-pre"></pre>
        </div>

        <!-- 4. Bottom Legend & Key Hint -->
        <footer class="relative z-20 flex flex-wrap items-center justify-between gap-2 text-xs font-extrabold">
          <div class="bg-white text-[#111111] px-3.5 py-1.5 rounded-full border-[2.5px] border-[#111111] shadow-[3px_3px_0px_#111111]">
            🎨 REBUT WILAYAH · Tekan [D] Debug
          </div>
          <div class="flex flex-wrap items-center gap-3 bg-white text-[#111111] px-4 py-1.5 rounded-full border-[2.5px] border-[#111111] shadow-[3px_3px_0px_#111111]">
            <span>⭐ Petak Emas (3×)</span>
            <span>💣 Bom Cat (3×3)</span>
            <span>🛡️ Perisai (Kunci 5d)</span>
          </div>
        </footer>
      </div>
    `;

    this.canvas = container.querySelector('canvas');
    this.ctx = this.canvas?.getContext('2d') ?? null;
    this.hudTimerEl = container.querySelector('[data-role="timer"]');
    this.hudStatusEl = container.querySelector('[data-role="status"]');
    this.hudLabelsEl = container.querySelector('[data-role="labels"]');
    this.hudBarEl = container.querySelector('[data-role="bar"]');
    this.hudBannerEl = container.querySelector('[data-role="banner"]');
    this.hudDebugEl = container.querySelector('[data-role="debug"]');

    this.resize();

    this.onResizeBound = () => this.resize();
    window.addEventListener('resize', this.onResizeBound);

    this.onKeyDownBound = (e: KeyboardEvent) => {
      if (e.key === 'd' || e.key === 'D') {
        this.debugEnabled = !this.debugEnabled;
        if (this.hudDebugEl) {
          this.hudDebugEl.classList.toggle('hidden', !this.debugEnabled);
        }
      }
    };
    window.addEventListener('keydown', this.onKeyDownBound);
  }

  unmount(): void {
    if (this.onResizeBound) {
      window.removeEventListener('resize', this.onResizeBound);
      this.onResizeBound = null;
    }
    if (this.onKeyDownBound) {
      window.removeEventListener('keydown', this.onKeyDownBound);
      this.onKeyDownBound = null;
    }
    if (this.container) this.container.innerHTML = '';
    this.container = null;
    this.canvas = null;
    this.ctx = null;
    this.particles = [];
  }

  resetVisuals(): void {
    this.particles = [];
    this.bannerText = '';
    this.bannerTimer = 0;
  }

  showBanner(text: string, color = '#FFD23F', durationSec = 1.6): void {
    this.bannerText = text;
    this.bannerColor = color;
    this.bannerTimer = durationSec;
  }

  spawnTileBurst(
    state: PetakState,
    col: number,
    row: number,
    color: string,
    count: number,
    reduceMotion: boolean,
  ): void {
    if (reduceMotion) return;
    const layout = this.computeGridLayout(state);
    const px = layout.originX + (col + 0.5) * layout.tileSize;
    const py = layout.originY + (row + 0.5) * layout.tileSize;
    const actualCount = isLowQualityMode() ? Math.max(2, Math.floor(count * 0.4)) : count;
    spawnBurstParticles(this.particles, px, py, color, actualCount);
  }

  private resize(): void {
    if (!this.canvas) return;
    const parent = this.canvas.parentElement;
    if (!parent) return;
    const rect = parent.getBoundingClientRect();
    this.width = Math.max(320, Math.floor(rect.width));
    this.height = Math.max(220, Math.floor(rect.height));
    this.dpr = getCanvasRenderScale();
    this.canvas.width = Math.floor(this.width * this.dpr);
    this.canvas.height = Math.floor(this.height * this.dpr);
  }

  private computeGridLayout(state: PetakState): {
    tileSize: number;
    gridW: number;
    gridH: number;
    originX: number;
    originY: number;
  } {
    const padX = 24;
    const padY = 18;
    const availW = Math.max(120, this.width - padX * 2);
    const availH = Math.max(100, this.height - padY * 2);
    const tileSize = Math.floor(Math.min(availW / state.cols, availH / state.rows));
    const gridW = tileSize * state.cols;
    const gridH = tileSize * state.rows;
    const originX = Math.floor((this.width - gridW) * 0.5);
    const originY = Math.floor((this.height - gridH) * 0.5);
    return { tileSize, gridW, gridH, originX, originY };
  }

  stepVisuals(state: PetakState, dt: number): void {
    if (dt > 0.0001) {
      this.fpsSmoothed = this.fpsSmoothed * 0.9 + Math.min(120, 1 / dt) * 0.1;
    }
    if (this.bannerTimer > 0) {
      this.bannerTimer = Math.max(0, this.bannerTimer - dt);
    }
    stepBurstParticles(this.particles, dt);

    this.hudSyncTimer += dt;
    if (this.hudSyncTimer >= 0.08) {
      this.hudSyncTimer = 0;
      this.syncDomHud(state);
    }
  }

  render(state: PetakState, reduceMotion: boolean): void {
    if (!this.ctx || !this.canvas) return;
    const desiredDpr = getCanvasRenderScale();
    if (Math.abs(desiredDpr - this.dpr) > 0.05) {
      this.resize();
    }

    const ctx = this.ctx;
    const layout = this.computeGridLayout(state);
    const lowQ = isLowQualityMode();
    const colorblind = isColorblindMode();

    ctx.save();
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.clearRect(0, 0, this.width, this.height);

    // Final slow zoom-out transform when match finishes
    let zoomScale = 1;
    if (state.phase === 'zoomout' && state.config.endZoomOutSec > 0) {
      const progress =
        1 - Math.max(0, state.zoomOutRemainingSec) / state.config.endZoomOutSec;
      zoomScale = reduceMotion ? 0.92 : 1 - 0.12 * progress;
    }

    ctx.save();
    ctx.translate(this.width * 0.5, this.height * 0.5);
    ctx.scale(zoomScale, zoomScale);
    ctx.translate(-this.width * 0.5, -this.height * 0.5);

    // Arena board hard shadow & chunky neo-brutalism border
    const framePad = 8;
    ctx.fillStyle = '#111111';
    drawRoundRectPath(
      ctx,
      layout.originX - framePad + 6,
      layout.originY - framePad + 8,
      layout.gridW + framePad * 2,
      layout.gridH + framePad * 2,
      16,
    );
    ctx.fill();

    ctx.fillStyle = '#140C24';
    ctx.strokeStyle = '#111111';
    ctx.lineWidth = 4;
    drawRoundRectPath(
      ctx,
      layout.originX - framePad,
      layout.originY - framePad,
      layout.gridW + framePad * 2,
      layout.gridH + framePad * 2,
      16,
    );
    ctx.fill();
    ctx.stroke();

    // 1. Draw every tile on the grid
    const gap = 3;
    const winnerSet = new Set(state.winnerOwnerKeys);

    for (const tile of state.tiles) {
      this.drawTile(
        ctx,
        tile,
        layout.originX + tile.col * layout.tileSize,
        layout.originY + tile.row * layout.tileSize,
        layout.tileSize,
        gap,
        state.tick,
        colorblind,
        lowQ,
        reduceMotion,
        state.phase === 'zoomout' && tile.ownerId !== null && winnerSet.has(tile.ownerId),
      );
    }

    // 2. Draw active pickups
    for (const pickup of state.pickups) {
      this.drawPickup(
        ctx,
        pickup,
        layout.originX + (pickup.col + 0.5) * layout.tileSize,
        layout.originY + (pickup.row + 0.5) * layout.tileSize,
        layout.tileSize,
        state.tick,
        reduceMotion,
      );
    }

    // 3. Draw burst particles
    drawBurstParticles(ctx, this.particles);

    // 4. Draw player blobs reusing games/_shared/canvas.ts drawBlobCharacter!
    const playerRadiusPx = state.config.playerRadius * layout.tileSize;
    for (const p of state.players) {
      const px = layout.originX + p.x * layout.tileSize;
      const py = layout.originY + p.y * layout.tileSize;

      // Dash trail ring
      if (p.dashTimerSec > 0 && !reduceMotion) {
        ctx.save();
        ctx.strokeStyle = '#FFD23F';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.arc(px, py, playerRadiusPx + 7, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      drawBlobCharacter(ctx, {
        name: p.name,
        color: p.color,
        x: px,
        y: py,
        radius: playerRadiusPx,
        fx: p.facingX,
        fy: p.facingY,
        pushing: p.dashTimerSec > 0,
        showDirectionArrow: true,
        badgeText: p.rank === 1 && p.score > 1 ? '👑' : undefined,
      });
    }

    ctx.restore();
    ctx.restore();
  }

  private drawTile(
    ctx: CanvasRenderingContext2D,
    tile: PetakTile,
    x: number,
    y: number,
    size: number,
    gap: number,
    tick: number,
    colorblind: boolean,
    lowQ: boolean,
    reduceMotion: boolean,
    highlightWinner: boolean,
  ): void {
    const inner = size - gap;
    let drawScale = 1;
    if (!reduceMotion && tile.popTimerSec > 0) {
      const t = tile.popTimerSec / 0.24;
      drawScale = 1 + Math.sin(t * Math.PI) * 0.11;
    }

    const cx = x + size * 0.5;
    const cy = y + size * 0.5;
    const w = inner * drawScale;
    const h = inner * drawScale;
    const dx = cx - w * 0.5;
    const dy = cy - h * 0.5;

    ctx.save();

    // Base fill
    ctx.fillStyle = tile.ownerColor ?? '#2A2438';
    drawRoundRectPath(ctx, dx, dy, w, h, 5);
    ctx.fill();

    // Golden tile glowing rim & star sparkle
    if (tile.golden) {
      ctx.strokeStyle = '#FFD23F';
      ctx.lineWidth = 3.5;
      ctx.stroke();

      if (!lowQ && !reduceMotion) {
        const pulse = 0.22 + 0.18 * Math.sin(tick * 0.16);
        ctx.fillStyle = `rgba(255, 210, 63, ${pulse.toFixed(2)})`;
        ctx.fill();
      }

      ctx.fillStyle = tile.ownerColor ? '#111111' : '#FFD23F';
      ctx.font = `900 ${Math.max(12, Math.floor(size * 0.42))}px Nunito, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('★', cx, cy + 1);
    } else if (highlightWinner) {
      ctx.strokeStyle = '#FFD23F';
      ctx.lineWidth = 3;
      ctx.stroke();
    } else {
      ctx.strokeStyle = '#160D28';
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }

    // Subtle flat paint highlight dot on claimed tiles
    if (tile.ownerColor && !lowQ) {
      ctx.fillStyle = 'rgba(255, 255, 255, 0.2)';
      ctx.beginPath();
      ctx.arc(dx + 7, dy + 7, 3, 0, Math.PI * 2);
      ctx.fill();
    }

    // Colorblind geometric pattern overlay
    if (colorblind && tile.ownerId) {
      drawColorblindPattern(ctx, dx, dy, w, h, tile.patternIndex);
    }

    // Lock shimmer overlay while tile.lockTimerSec > 0
    if (tile.lockTimerSec > 0 && tile.ownerId) {
      ctx.save();
      drawRoundRectPath(ctx, dx, dy, w, h, 5);
      ctx.clip();

      const shimmerPos = reduceMotion
        ? 0.5
        : ((tick * 0.045 + tile.col * 0.17 + tile.row * 0.11) % 1.6) - 0.3;
      const sx = dx + shimmerPos * w;
      ctx.fillStyle = 'rgba(255, 255, 255, 0.26)';
      ctx.beginPath();
      ctx.moveTo(sx - 6, dy);
      ctx.lineTo(sx + 6, dy);
      ctx.lineTo(sx - 2, dy + h);
      ctx.lineTo(sx - 14, dy + h);
      ctx.closePath();
      ctx.fill();
      ctx.restore();

      // Tiny lock pip in bottom-right corner
      ctx.fillStyle = '#111111';
      ctx.beginPath();
      ctx.arc(dx + w - 7, dy + h - 7, 4.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#FFD23F';
      ctx.beginPath();
      ctx.arc(dx + w - 7, dy + h - 7, 2.3, 0, Math.PI * 2);
      ctx.fill();
    }

    // Debug overlay inside tile: owner ID & lock timer
    if (this.debugEnabled) {
      ctx.fillStyle = 'rgba(17, 17, 17, 0.78)';
      ctx.fillRect(dx + 2, dy + 2, w - 4, h - 4);
      ctx.fillStyle = '#5BD5FC';
      ctx.font = 'bold 9px monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const ownerTag = tile.ownerId ? tile.ownerId.slice(-4) : '--';
      ctx.fillText(ownerTag, cx, cy - 5);
      if (tile.lockTimerSec > 0) {
        ctx.fillStyle = '#FFD23F';
        ctx.fillText(`${tile.lockTimerSec.toFixed(1)}s`, cx, cy + 6);
      }
    }

    ctx.restore();
  }

  private drawPickup(
    ctx: CanvasRenderingContext2D,
    pickup: PetakPickup,
    cx: number,
    cy: number,
    tileSize: number,
    tick: number,
    reduceMotion: boolean,
  ): void {
    const r = Math.max(14, tileSize * 0.38);
    const pulse = reduceMotion ? 1 : 0.92 + 0.1 * Math.sin(tick * 0.16 + pickup.id);

    const spec =
      pickup.kind === 'golden_tile'
        ? { bg: '#FFD23F', ring: '#FFD23F', icon: '⭐' }
        : pickup.kind === 'paint_bomb'
          ? { bg: '#FF6B4A', ring: '#FFD23F', icon: '💣' }
          : { bg: '#4CC9F0', ring: '#4CC9F0', icon: '🛡️' };

    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(pulse, pulse);

    // Pulsing dashed halo
    ctx.strokeStyle = spec.ring;
    ctx.lineWidth = 2.5;
    ctx.setLineDash([6, 5]);
    ctx.beginPath();
    ctx.arc(0, 0, r + 6, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);

    // Hard shadow + badge disc
    ctx.fillStyle = '#111111';
    ctx.beginPath();
    ctx.arc(3, 4, r, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = spec.bg;
    ctx.strokeStyle = '#111111';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.font = `${Math.max(14, Math.floor(r * 1.15))}px sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(spec.icon, 0, 1);

    ctx.restore();
  }

  private syncDomHud(state: PetakState): void {
    if (this.hudTimerEl) {
      const clock = formatClock(state.timeRemainingSec);
      if (state.phase === 'overtime') {
        this.hudTimerEl.textContent = `🔥 OT ${clock}`;
        this.hudTimerEl.style.backgroundColor = '#FF6B4A';
      } else {
        this.hudTimerEl.textContent = `⏱ ${clock}`;
        this.hudTimerEl.style.backgroundColor =
          state.timeRemainingSec <= 10 ? '#FFD23F' : '#FFFFFF';
      }
    }

    if (this.hudStatusEl) {
      const label =
        state.phase === 'overtime'
          ? 'OVERTIME 2×!'
          : state.phase === 'zoomout'
            ? 'PETA FINAL!'
            : state.config.teamMode
              ? 'Mode 2 Tim'
              : 'Ribut di Arena';
      this.hudStatusEl.innerHTML = `<span class="w-3 h-3 rounded-full bg-[#9B6BFF] border border-[#111111]"></span><span>${label}</span>`;
    }

    // Build owner breakdown for percentage bar
    const totalTiles = Math.max(1, state.cols * state.rows);
    const uniqueOwners = new Map<
      string,
      { label: string; color: string; ownedTiles: number; score: number; pct: number }
    >();
    for (const p of state.players) {
      if (!uniqueOwners.has(p.ownerKey)) {
        uniqueOwners.set(p.ownerKey, {
          label: p.teamId === 'team-A' ? 'Tim Api' : p.teamId === 'team-B' ? 'Tim Es' : p.name,
          color: p.color,
          ownedTiles: p.ownedTiles,
          score: p.score,
          pct: Math.round((p.ownedTiles / totalTiles) * 100),
        });
      }
    }
    const orderedOwners = Array.from(uniqueOwners.values()).sort((a, b) => b.score - a.score);

    if (this.hudLabelsEl) {
      this.hudLabelsEl.innerHTML = orderedOwners
        .map(
          (o) => `
            <div class="flex items-center gap-1.5 bg-[#23163D] text-white px-3 py-0.5 rounded-full border-[2px] border-[#111111] shadow-[2px_2px_0px_#111111] text-xs font-extrabold">
              <span class="w-3.5 h-3.5 rounded-full border border-[#111111]" style="background:${escapeHtml(o.color)}"></span>
              <span>${escapeHtml(o.label)}</span>
              <span style="color:${escapeHtml(o.color)}">${o.pct}%</span>
              <span class="text-[10px] text-white/75">(${o.score})</span>
            </div>
          `,
        )
        .join('');
    }

    if (this.hudBarEl) {
      const segments = orderedOwners
        .filter((o) => o.ownedTiles > 0)
        .map((o) => {
          const exactPct = (o.ownedTiles / totalTiles) * 100;
          return `<div class="h-full border-r-[2px] border-[#111111] transition-all duration-150" style="width:${exactPct.toFixed(2)}%;background:${escapeHtml(o.color)}"></div>`;
        })
        .join('');
      this.hudBarEl.innerHTML = segments;
    }

    // Center overlay banner
    if (this.hudBannerEl) {
      if (state.phase === 'countdown') {
        const count = Math.max(1, Math.ceil(state.countdownRemainingSec));
        this.hudBannerEl.classList.remove('hidden');
        this.hudBannerEl.innerHTML = `
          <div class="bg-[#FFD23F] text-[#111111] border-[5px] border-[#111111] shadow-[10px_10px_0px_#111111] rounded-[28px] px-12 py-6 text-center -rotate-2">
            <div class="text-xs font-black uppercase tracking-widest">SIAP REBUT PETAK!</div>
            <div class="font-display text-8xl leading-none mt-1">${count}</div>
          </div>
        `;
      } else if (state.phase === 'zoomout') {
        const winners = state.players.filter((p) => state.winnerOwnerKeys.includes(p.ownerKey));
        const title = state.sharedWin
          ? '🤝 SERI! JUARA BERSAMA!'
          : `👑 ${winners[0]?.name.toUpperCase() ?? 'JUARA'} MENANG!`;
        this.hudBannerEl.classList.remove('hidden');
        this.hudBannerEl.innerHTML = `
          <div class="bg-[#FFD23F] text-[#111111] border-[5px] border-[#111111] shadow-[9px_9px_0px_#111111] rounded-3xl px-8 py-4 text-center">
            <div class="font-display text-4xl">${escapeHtml(title)}</div>
            <div class="text-sm font-black mt-1">Peta Wilayah Akhir Terkunci!</div>
          </div>
        `;
      } else if (this.bannerTimer > 0 && this.bannerText) {
        this.hudBannerEl.classList.remove('hidden');
        this.hudBannerEl.innerHTML = `
          <div style="background:${escapeHtml(this.bannerColor)}" class="text-[#111111] border-[4px] border-[#111111] shadow-[8px_8px_0px_#111111] rounded-full px-8 py-3 font-display text-3xl rotate-1">
            ${escapeHtml(this.bannerText)}
          </div>
        `;
      } else {
        this.hudBannerEl.classList.add('hidden');
      }
    }

    // Debug overlay box
    if (this.debugEnabled && this.hudDebugEl) {
      const lines = [
        `DEBUG [D] | FPS:${Math.round(this.fpsSmoothed)} | Grid:${state.cols}x${state.rows} | Phase:${state.phase}`,
        `Pickups:${state.pickups.length} | CB:${isColorblindMode()} | LowQ:${isLowQualityMode()} | Tick:${state.tick}`,
        '---------------------------------------------',
        ...state.players.map(
          (p) =>
            `#${p.rank} ${p.name.slice(0, 6).padEnd(6)} sc:${String(p.score).padStart(3)} ` +
            `in:(${p.rawInputX.toFixed(1)},${p.rawInputY.toFixed(1)}) ` +
            `sm:(${p.smoothX.toFixed(1)},${p.smoothY.toFixed(1)}) ` +
            `cd:${p.dashCooldownSec.toFixed(1)}s${p.rubberBandActive ? ' RB' : ''}`,
        ),
      ];
      this.hudDebugEl.textContent = lines.join('\n');
    }
  }
}
