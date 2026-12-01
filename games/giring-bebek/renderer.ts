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
import {
  computeCoopStars,
  getPenGateInfo,
  type DuckEntity,
  type GiringState,
  type PenEntity,
} from './simulation';

interface PulseRing {
  x: number;
  y: number;
  maxRadius: number;
  color: string;
  age: number;
  life: number;
}

interface FloatingBubble {
  x: number;
  y: number;
  text: string;
  bg: string;
  age: number;
  life: number;
}

function formatClock(sec: number): string {
  const s = Math.max(0, Math.ceil(sec));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${m}:${String(r).padStart(2, '0')}`;
}

export class GiringBebekRenderer {
  private container: HTMLElement | null = null;
  private canvas: HTMLCanvasElement | null = null;
  private ctx: CanvasRenderingContext2D | null = null;

  private hudRoundEl: HTMLElement | null = null;
  private hudScoresEl: HTMLElement | null = null;
  private hudTimerEl: HTMLElement | null = null;
  private hudBannerEl: HTMLElement | null = null;
  private hudCountsEl: HTMLElement | null = null;
  private hudDebugEl: HTMLElement | null = null;

  private particles: BurstParticle[] = [];
  private rings: PulseRing[] = [];
  private bubbles: FloatingBubble[] = [];

  private width = 1280;
  private height = 620;
  private dpr = 1;
  private debugEnabled = false;
  private hudSyncTimer = 0;
  private bannerText = '';
  private bannerColor = '#FCD03D';
  private bannerTimer = 0;
  private frameMsSmoothed = 16.6;
  private flockMsSmoothed = 0.2;

  private onResizeBound: (() => void) | null = null;
  private onKeyDownBound: ((e: KeyboardEvent) => void) | null = null;

  mount(container: HTMLElement): void {
    this.unmount();
    this.container = container;

    container.innerHTML = `
      <div class="relative w-full h-full min-h-[540px] bg-[#FFF9EC] rounded-[24px] border-[4px] border-[#1A1A1A] shadow-[7px_7px_0px_#1A1A1A] overflow-hidden select-none flex flex-col justify-between p-3 gap-2.5">
        <!-- 1. TOP HUD BAR (matching design/giring_bebek) -->
        <header class="relative z-20 flex flex-wrap items-center justify-between gap-2 shrink-0">
          <div class="flex items-center gap-2 shrink-0">
            <span class="bg-[#FCD03D] text-[#1A1A1A] border-[3px] border-[#1A1A1A] shadow-[3px_3px_0px_#1A1A1A] rounded-full px-3.5 py-1 font-display text-lg">
              🦆 GIRING BEBEK!
            </span>
            <span data-role="round" class="bg-white text-[#1A1A1A] border-[3px] border-[#1A1A1A] shadow-[3px_3px_0px_#1A1A1A] rounded-full px-3 py-1 font-extrabold text-xs">
              RONDE 1/3
            </span>
          </div>

          <div data-role="scores" class="flex items-center gap-1.5 flex-wrap justify-center flex-1 min-w-0"></div>

          <div data-role="timer" class="bg-[#AE3115] text-white border-[3px] border-[#1A1A1A] shadow-[3px_3px_0px_#1A1A1A] rounded-full px-4 py-1.5 font-display text-xl leading-none shrink-0">
            ⏱ 1:15
          </div>
        </header>

        <!-- 2. CENTER CANVAS 2D MEADOW & POND ARENA -->
        <div class="relative flex-1 min-h-[320px] w-full flex items-center justify-center rounded-2xl border-[3.5px] border-[#1A1A1A] bg-[#5CA832] shadow-[5px_5px_0px_#1A1A1A] overflow-hidden">
          <canvas class="block w-full h-full"></canvas>

          <div data-role="banner" class="pointer-events-none hidden absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 z-30"></div>

          <pre data-role="debug" class="hidden pointer-events-none absolute top-2 right-2 z-30 bg-[#111111]/90 text-[#5BD5FC] border-[2px] border-[#5BD5FC] rounded-xl p-2 text-[11px] leading-snug font-mono max-w-[380px] whitespace-pre"></pre>
        </div>

        <!-- 3. BOTTOM STATUS & LEGEND BAR -->
        <footer class="relative z-20 flex flex-wrap items-center justify-between gap-2 text-xs font-extrabold text-[#1A1A1A] shrink-0">
          <div data-role="counts" class="bg-white border-[2.5px] border-[#1A1A1A] shadow-[3px_3px_0px_#1A1A1A] rounded-full px-3.5 py-1">
            🦆 TOTAL: 20 · LIAR: 20
          </div>
          <div class="flex flex-wrap items-center gap-2">
            <span class="bg-white border-[2px] border-[#1A1A1A] rounded-full px-3 py-0.5">🌽 Jagung (Tarik)</span>
            <span class="bg-white border-[2px] border-[#1A1A1A] rounded-full px-3 py-0.5">🔔 Peluit (8 Bebek)</span>
            <span class="bg-white border-[2px] border-[#1A1A1A] rounded-full px-3 py-0.5">🚧 Pagar (6d)</span>
            <span class="bg-[#FFDAD6] border-[2px] border-[#1A1A1A] rounded-full px-3 py-0.5">🐈 Kucing / 🐺 Serigala</span>
            <span class="bg-white border-[2px] border-[#1A1A1A] rounded-full px-3 py-0.5">[D] Debug</span>
          </div>
        </footer>
      </div>
    `;

    this.canvas = container.querySelector('canvas');
    this.ctx = this.canvas?.getContext('2d') ?? null;
    this.hudRoundEl = container.querySelector('[data-role="round"]');
    this.hudScoresEl = container.querySelector('[data-role="scores"]');
    this.hudTimerEl = container.querySelector('[data-role="timer"]');
    this.hudBannerEl = container.querySelector('[data-role="banner"]');
    this.hudCountsEl = container.querySelector('[data-role="counts"]');
    this.hudDebugEl = container.querySelector('[data-role="debug"]');

    this.resize();
    this.onResizeBound = () => this.resize();
    window.addEventListener('resize', this.onResizeBound);

    this.onKeyDownBound = (e: KeyboardEvent) => {
      if (e.key === 'd' || e.key === 'D') {
        this.debugEnabled = !this.debugEnabled;
        this.hudDebugEl?.classList.toggle('hidden', !this.debugEnabled);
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
    this.rings = [];
    this.bubbles = [];
  }

  resetVisuals(): void {
    this.particles = [];
    this.rings = [];
    this.bubbles = [];
    this.bannerText = '';
    this.bannerTimer = 0;
  }

  showBanner(text: string, color = '#FCD03D', durationSec = 1.4): void {
    this.bannerText = text;
    this.bannerColor = color;
    this.bannerTimer = durationSec;
  }

  spawnPulseRing(x: number, y: number, maxRadius: number, color: string, reduceMotion: boolean): void {
    if (reduceMotion) return;
    this.rings.push({ x, y, maxRadius, color, age: 0, life: 0.55 });
  }

  spawnBubble(x: number, y: number, text: string, bg = '#FFFFFF'): void {
    if (this.bubbles.length > 12) this.bubbles.shift();
    this.bubbles.push({ x, y, text, bg, age: 0, life: 1.0 });
  }

  spawnWorldBurst(x: number, y: number, color: string, count: number, reduceMotion: boolean): void {
    if (reduceMotion) return;
    const actual = isLowQualityMode() ? Math.max(3, Math.floor(count * 0.4)) : count;
    spawnBurstParticles(this.particles, x, y, color, actual);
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

  private computeTransform(state: GiringState) {
    const scale = Math.min(
      this.width / state.config.worldWidth,
      this.height / state.config.worldHeight,
    );
    const ox = (this.width - state.config.worldWidth * scale) * 0.5;
    const oy = (this.height - state.config.worldHeight * scale) * 0.5;
    return { scale, ox, oy };
  }

  stepVisuals(state: GiringState, dt: number): void {
    if (dt > 0.0001) {
      this.frameMsSmoothed = this.frameMsSmoothed * 0.9 + dt * 1000 * 0.1;
    }
    this.flockMsSmoothed = this.flockMsSmoothed * 0.85 + state.lastFlockUpdateMs * 0.15;

    if (this.bannerTimer > 0) this.bannerTimer = Math.max(0, this.bannerTimer - dt);
    stepBurstParticles(this.particles, dt);

    for (let i = this.rings.length - 1; i >= 0; i -= 1) {
      this.rings[i]!.age += dt;
      if (this.rings[i]!.age >= this.rings[i]!.life) this.rings.splice(i, 1);
    }
    for (let i = this.bubbles.length - 1; i >= 0; i -= 1) {
      this.bubbles[i]!.age += dt;
      this.bubbles[i]!.y -= dt * 28;
      if (this.bubbles[i]!.age >= this.bubbles[i]!.life) this.bubbles.splice(i, 1);
    }

    this.hudSyncTimer += dt;
    if (this.hudSyncTimer >= 0.08) {
      this.hudSyncTimer = 0;
      this.syncDomHud(state);
    }
  }

  render(state: GiringState, reduceMotion: boolean): void {
    if (!this.ctx || !this.canvas) return;
    const desiredDpr = getCanvasRenderScale();
    if (Math.abs(desiredDpr - this.dpr) > 0.05) this.resize();

    const ctx = this.ctx;
    const lowQ = isLowQualityMode();
    const { scale, ox, oy } = this.computeTransform(state);
    const w = state.config.worldWidth;
    const h = state.config.worldHeight;

    ctx.save();
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.clearRect(0, 0, this.width, this.height);

    // Transform into logical 1200x700 world coordinates
    ctx.translate(ox, oy);
    ctx.scale(scale, scale);

    // 1. Meadow Grass Background + subtle bands
    ctx.fillStyle = '#6BBF3B';
    ctx.fillRect(0, 0, w, h);

    if (!lowQ) {
      ctx.fillStyle = '#63B435';
      for (let x = 0; x < w; x += 100) {
        ctx.fillRect(x, 0, 50, h);
      }
      // Subtle earthen border path around arena
      ctx.strokeStyle = 'rgba(138, 90, 43, 0.35)';
      ctx.lineWidth = 10;
      ctx.strokeRect(5, 5, w - 10, h - 10);
    }

    // 2. Central Turquoise Pond (visual centerpiece matching design/giring_bebek)
    this.drawPond(ctx, state, reduceMotion, lowQ);

    // 3. Active Jagung attraction zones
    for (const jag of state.jagungEffects) {
      ctx.save();
      ctx.fillStyle = 'rgba(252, 208, 61, 0.24)';
      ctx.strokeStyle = '#FCD03D';
      ctx.lineWidth = 3;
      ctx.setLineDash([10, 6]);
      ctx.beginPath();
      ctx.arc(jag.x, jag.y, jag.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.font = '26px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('🌽', jag.x, jag.y);
      ctx.restore();
    }

    // 4. Pens with One-Way Gates
    for (const pen of state.pens) {
      this.drawPen(ctx, pen, state);
    }

    // 5. Temporary Pagar Fence Segments
    for (const fence of state.tempFences) {
      ctx.save();
      ctx.strokeStyle = '#1A1A1A';
      ctx.lineWidth = 12;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(fence.x1, fence.y1);
      ctx.lineTo(fence.x2, fence.y2);
      ctx.stroke();

      ctx.strokeStyle = fence.color;
      ctx.lineWidth = 6;
      ctx.stroke();

      // Posts
      ctx.fillStyle = '#FFF9EC';
      ctx.strokeStyle = '#1A1A1A';
      ctx.lineWidth = 2.5;
      for (const [px, py] of [
        [fence.x1, fence.y1],
        [fence.x2, fence.y2],
      ]) {
        ctx.beginPath();
        ctx.arc(px!, py!, 7, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
      ctx.restore();
    }

    // 6. Pickups on ground
    for (const pk of state.pickups) {
      const bob = reduceMotion ? 0 : Math.sin(state.tick * 0.12 + pk.id) * 4;
      const icon = pk.kind === 'jagung' ? '🌽' : pk.kind === 'peluit' ? '🔔' : '🚧';
      const bg = pk.kind === 'jagung' ? '#FCD03D' : pk.kind === 'peluit' ? '#4CC9F0' : '#FF9F1C';
      ctx.save();
      ctx.translate(pk.x, pk.y + bob);
      ctx.fillStyle = '#1A1A1A';
      drawRoundRectPath(ctx, -20 + 3, -20 + 3, 40, 40, 12);
      ctx.fill();

      ctx.fillStyle = bg;
      ctx.strokeStyle = '#1A1A1A';
      ctx.lineWidth = 3;
      drawRoundRectPath(ctx, -20, -20, 40, 40, 12);
      ctx.fill();
      ctx.stroke();

      ctx.font = '22px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(icon, 0, 1);
      ctx.restore();
    }

    // 7. Pulse rings (Kwek! / Terkam!)
    for (const ring of this.rings) {
      const t = ring.age / ring.life;
      ctx.save();
      ctx.globalAlpha = Math.max(0, 1 - t);
      ctx.strokeStyle = ring.color;
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.arc(ring.x, ring.y, 18 + t * ring.maxRadius, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // 8. Ducks (sorted by Y for slight 3/4 depth)
    const activeDucks = state.ducks
      .filter((d) => !d.carriedOff)
      .sort((a, b) => a.y - b.y);
    for (const duck of activeDucks) {
      this.drawDuck(ctx, duck, state.tick, reduceMotion, lowQ);
    }

    // 9. Players (with Caping farmer hat or Si Kucing cat ears)
    const sortedPlayers = [...state.players].sort((a, b) => a.y - b.y);
    for (const pl of sortedPlayers) {
      if (pl.kwekActiveSec > 0 && !lowQ) {
        ctx.save();
        ctx.fillStyle = pl.isCat ? 'rgba(255, 107, 74, 0.16)' : 'rgba(252, 208, 61, 0.18)';
        ctx.strokeStyle = pl.isCat ? '#FF6B4A' : '#FCD03D';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(
          pl.x,
          pl.y,
          pl.isCat ? state.config.catScareRadius : state.config.kwekRadius,
          0,
          Math.PI * 2,
        );
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }

      drawBlobCharacter(ctx, {
        name: pl.isCat ? `🐈 ${pl.name}` : pl.name,
        color: pl.isCat ? '#FF9F1C' : pl.color,
        x: pl.x,
        y: pl.y,
        radius: state.config.playerRadius,
        fx: pl.facingX,
        fy: pl.facingY,
        pushing: pl.kwekActiveSec > 0,
        showDirectionArrow: true,
      });

      if (pl.isCat) {
        // Pointy cat ears on top of cat player
        ctx.save();
        ctx.translate(pl.x, pl.y - state.config.playerRadius);
        ctx.fillStyle = '#FF9F1C';
        ctx.strokeStyle = '#1A1A1A';
        ctx.lineWidth = 2.5;
        for (const s of [-1, 1]) {
          ctx.beginPath();
          ctx.moveTo(s * 14, 4);
          ctx.lineTo(s * 18, -14);
          ctx.lineTo(s * 3, -2);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
        }
        ctx.restore();
      } else {
        // Traditional Indonesian Caping hat on herder blob!
        ctx.save();
        ctx.translate(pl.x, pl.y - state.config.playerRadius + 2);
        ctx.fillStyle = '#EAB308';
        ctx.strokeStyle = '#1A1A1A';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.moveTo(-22, 4);
        ctx.lineTo(0, -16);
        ctx.lineTo(22, 4);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }
    }

    // 10. AI Predator (Kucing / Serigala) + Telegraph Edge Arrow
    if (state.predator.state !== 'idle') {
      this.drawPredator(ctx, state, reduceMotion);
    }

    // 11. Burst Particles & Speech Bubbles
    drawBurstParticles(ctx, this.particles);
    for (const b of this.bubbles) {
      ctx.save();
      ctx.globalAlpha = Math.max(0, 1 - b.age / b.life);
      ctx.font = '900 13px Nunito, sans-serif';
      const bw = ctx.measureText(b.text).width + 18;
      ctx.fillStyle = b.bg;
      ctx.strokeStyle = '#1A1A1A';
      ctx.lineWidth = 2.5;
      drawRoundRectPath(ctx, b.x - bw * 0.5, b.y - 13, bw, 26, 13);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#1A1A1A';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(b.text, b.x, b.y + 0.5);
      ctx.restore();
    }

    // 12. Debug Overlay: spatial grid, flee radii, neighbor links, predator target
    if (this.debugEnabled) {
      this.drawDebugOverlay(ctx, state);
    }

    ctx.restore();
  }

  private drawPond(
    ctx: CanvasRenderingContext2D,
    state: GiringState,
    reduceMotion: boolean,
    lowQ: boolean,
  ): void {
    const { pondCenterX: cx, pondCenterY: cy, pondRadiusX: rx, pondRadiusY: ry } = state.config;
    ctx.save();
    // Dirt rim
    ctx.fillStyle = '#8B5A2B';
    ctx.strokeStyle = '#1A1A1A';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.ellipse(cx, cy, rx + 8, ry + 8, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Water fill
    ctx.fillStyle = '#38BDF8';
    ctx.beginPath();
    ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    if (!lowQ) {
      const ripple = reduceMotion ? 0 : Math.sin(state.tick * 0.05) * 6;
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.35)';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.ellipse(cx, cy, rx * 0.65 + ripple, ry * 0.6 + ripple * 0.6, 0, 0, Math.PI * 2);
      ctx.stroke();

      // Cute wooden pier planks at top of pond
      ctx.fillStyle = '#A16207';
      ctx.strokeStyle = '#1A1A1A';
      ctx.lineWidth = 2.5;
      drawRoundRectPath(ctx, cx - 22, cy - ry - 4, 44, 66, 4);
      ctx.fill();
      ctx.stroke();
      for (let py = cy - ry + 10; py < cy - ry + 56; py += 14) {
        ctx.beginPath();
        ctx.moveTo(cx - 22, py);
        ctx.lineTo(cx + 22, py);
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  private drawPen(ctx: CanvasRenderingContext2D, pen: PenEntity, state: GiringState): void {
    const gate = getPenGateInfo(pen);

    ctx.save();
    // Pen interior floor
    ctx.fillStyle = '#F6E7C1';
    drawRoundRectPath(ctx, pen.x, pen.y, pen.w, pen.h, 12);
    ctx.fill();

    // Colored header bar inside pen
    ctx.fillStyle = pen.color;
    ctx.strokeStyle = '#1A1A1A';
    ctx.lineWidth = 2.5;
    drawRoundRectPath(ctx, pen.x + 8, pen.y + 8, pen.w - 16, 26, 8);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#1A1A1A';
    ctx.font = '900 13px Nunito, sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    const label =
      state.mode === 'kerja-bareng'
        ? `Tim (${pen.duckCount}/${state.coopGoal})`
        : `${pen.ownerName.slice(0, 9)}`;
    ctx.fillText(label, pen.x + 16, pen.y + 21);

    ctx.textAlign = 'right';
    ctx.fillText(`🦆 ${pen.duckCount}`, pen.x + pen.w - 14, pen.y + 21);

    // Solid wooden fence border
    ctx.strokeStyle = '#1A1A1A';
    ctx.lineWidth = 8;
    drawRoundRectPath(ctx, pen.x, pen.y, pen.w, pen.h, 12);
    ctx.stroke();
    ctx.strokeStyle = pen.color;
    ctx.lineWidth = 3.5;
    ctx.stroke();

    // Open one-way gate visual cutout + green MASUK indicator
    ctx.strokeStyle = '#48BB78';
    ctx.lineWidth = 9;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(gate.x1, gate.y1);
    ctx.lineTo(gate.x2, gate.y2);
    ctx.stroke();

    ctx.strokeStyle = '#1A1A1A';
    ctx.lineWidth = 2;
    ctx.setLineDash([6, 5]);
    ctx.stroke();
    ctx.setLineDash([]);

    // Inward arrow at gate center
    const ax = gate.cx - gate.nx * 14;
    const ay = gate.cy - gate.ny * 14;
    ctx.fillStyle = '#FFFFFF';
    ctx.strokeStyle = '#1A1A1A';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(ax, ay, 10, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#1A1A1A';
    ctx.font = '900 12px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const arrow =
      pen.gateSide === 'right'
        ? '←'
        : pen.gateSide === 'left'
          ? '→'
          : pen.gateSide === 'bottom'
            ? '↑'
            : '↓';
    ctx.fillText(arrow, ax, ay + 0.5);
    ctx.restore();
  }

  private drawDuck(
    ctx: CanvasRenderingContext2D,
    duck: DuckEntity,
    tick: number,
    reduceMotion: boolean,
    lowQ: boolean,
  ): void {
    const speed = Math.hypot(duck.vx, duck.vy);
    const bob = reduceMotion ? 0 : Math.sin(tick * 0.28 + duck.id * 1.7) * (speed > 25 ? 2.8 : 1.0);
    const facingLeft = duck.vx < -4;

    ctx.save();
    ctx.translate(duck.x, duck.y + bob);

    // Shadow
    if (!lowQ) {
      ctx.fillStyle = 'rgba(26, 26, 26, 0.22)';
      ctx.beginPath();
      ctx.ellipse(0, 11 - bob, 11, 5, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    if (facingLeft) ctx.scale(-1, 1);

    // Plump oval duck body
    ctx.fillStyle = duck.variant === 'yellow' ? '#FCD03D' : '#FFFFFF';
    ctx.strokeStyle = '#1A1A1A';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.ellipse(-1, 2, 12, 9.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Cute head
    ctx.beginPath();
    ctx.arc(7, -6, 7.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Orange beak
    ctx.fillStyle = '#FF6B4A';
    ctx.beginPath();
    ctx.moveTo(13, -8);
    ctx.lineTo(20, -5.5);
    ctx.lineTo(13, -3);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Wing line
    ctx.strokeStyle = '#1A1A1A';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.arc(-2, 2, 5.5, 0.2, Math.PI - 0.3);
    ctx.stroke();

    // Eye
    ctx.fillStyle = '#1A1A1A';
    ctx.beginPath();
    ctx.arc(9.5, -7.5, 1.8, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  private drawPredator(
    ctx: CanvasRenderingContext2D,
    state: GiringState,
    reduceMotion: boolean,
  ): void {
    const pred = state.predator;
    const isWolf = pred.kind === 'serigala';

    // Telegraph warning arrow + badge at spawn edge
    if (pred.state === 'telegraph') {
      const pulse = reduceMotion ? 1 : 0.85 + Math.sin(state.tick * 0.35) * 0.15;
      const clampedX = Math.max(120, Math.min(state.config.worldWidth - 120, pred.x));
      const clampedY = Math.max(60, Math.min(state.config.worldHeight - 60, pred.y));
      ctx.save();
      ctx.translate(clampedX, clampedY);
      ctx.scale(pulse, pulse);

      ctx.fillStyle = '#BA1A1A';
      ctx.strokeStyle = '#1A1A1A';
      ctx.lineWidth = 3.5;
      drawRoundRectPath(ctx, -110, -24, 220, 48, 24);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#FFFFFF';
      ctx.font = '900 15px Nunito, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(
        isWolf
          ? `🐺 AWAS SERIGALA! (${pred.stateTimerSec.toFixed(1)}d)`
          : `⚠️ KUCING OYEN! (${pred.stateTimerSec.toFixed(1)}d)`,
        0,
        1,
      );
      ctx.restore();
      return;
    }

    const r = state.config.predatorRadius;
    const bob = reduceMotion ? 0 : Math.sin(state.tick * 0.35) * 3;
    const dir = pred.vx < -5 ? -1 : 1;

    ctx.save();
    ctx.translate(pred.x, pred.y + bob);

    // Rescue ring when Serigala grabs a duck within rescue window!
    if (pred.state === 'grab' && pred.grabElapsedSec <= state.config.wolfRescueWindowSec) {
      const left = Math.max(0, state.config.wolfRescueWindowSec - pred.grabElapsedSec);
      ctx.strokeStyle = '#FCD03D';
      ctx.lineWidth = 4;
      ctx.setLineDash([8, 5]);
      ctx.beginPath();
      ctx.arc(0, 0, state.config.wolfRescueHitRadius, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.fillStyle = '#FCD03D';
      ctx.strokeStyle = '#1A1A1A';
      ctx.lineWidth = 2.5;
      drawRoundRectPath(ctx, -68, -r - 36, 136, 24, 12);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#1A1A1A';
      ctx.font = '900 11px Nunito, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(`SELAMATKAN! ${left.toFixed(1)}d`, 0, -r - 24);
    }

    // Ears
    ctx.fillStyle = isWolf ? '#475569' : '#FF9F1C';
    ctx.strokeStyle = '#1A1A1A';
    ctx.lineWidth = 3;
    for (const s of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(s * r * 0.7, -r * 0.2);
      ctx.lineTo(s * r * 0.92, -r * 1.15);
      ctx.lineTo(s * r * 0.15, -r * 0.7);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }

    // Body circle
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Eyes
    ctx.fillStyle = isWolf ? '#FCD03D' : '#1A1A1A';
    ctx.beginPath();
    ctx.arc(dir * 5 - 5, -3, 3.2, 0, Math.PI * 2);
    ctx.arc(dir * 5 + 6, -3, 3.2, 0, Math.PI * 2);
    ctx.fill();

    // Tired indicator
    if (pred.state === 'tired') {
      ctx.fillStyle = '#FFFFFF';
      ctx.strokeStyle = '#1A1A1A';
      ctx.lineWidth = 2;
      drawRoundRectPath(ctx, -36, -r - 30, 72, 22, 11);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#1A1A1A';
      ctx.font = '900 11px Nunito, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('😮‍💨 CAPEK', 0, -r - 19);
    }

    ctx.restore();
  }

  private drawDebugOverlay(ctx: CanvasRenderingContext2D, state: GiringState): void {
    const cfg = state.config;
    ctx.save();

    // Spatial hash grid lines
    ctx.strokeStyle = 'rgba(91, 213, 252, 0.25)';
    ctx.lineWidth = 1;
    for (let x = 0; x <= cfg.worldWidth; x += cfg.spatialCellSize) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, cfg.worldHeight);
      ctx.stroke();
    }
    for (let y = 0; y <= cfg.worldHeight; y += cfg.spatialCellSize) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(cfg.worldWidth, y);
      ctx.stroke();
    }

    // Flee radii around players
    for (const pl of state.players) {
      ctx.strokeStyle = pl.kwekActiveSec > 0 ? '#FCD03D' : 'rgba(255, 255, 255, 0.65)';
      ctx.lineWidth = 1.5;
      ctx.setLineDash([5, 4]);
      ctx.beginPath();
      ctx.arc(
        pl.x,
        pl.y,
        pl.kwekActiveSec > 0 ? cfg.kwekRadius : cfg.playerFleeRadius,
        0,
        Math.PI * 2,
      );
      ctx.stroke();
    }
    ctx.setLineDash([]);

    // Neighbor links among free ducks
    ctx.strokeStyle = 'rgba(252, 208, 61, 0.4)';
    ctx.lineWidth = 1;
    for (const d of state.ducks) {
      if (d.penId !== null || d.carriedOff || d.grabbed) continue;
      const nearby = state.grid.queryRadius(d.x, d.y, cfg.flockRadius, state.neighborScratch);
      for (const n of nearby) {
        if (n.id <= d.id || n.penId !== null) continue;
        ctx.beginPath();
        ctx.moveTo(d.x, d.y);
        ctx.lineTo(n.x, n.y);
        ctx.stroke();
      }
    }

    // Predator target ray
    if (state.predator.state !== 'idle') {
      ctx.strokeStyle = '#FF4D36';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(state.predator.x, state.predator.y);
      ctx.lineTo(state.predator.targetX, state.predator.targetY);
      ctx.stroke();
    }

    ctx.restore();
  }

  private syncDomHud(state: GiringState): void {
    if (this.hudRoundEl) {
      const modeTag =
        state.mode === 'kerja-bareng'
          ? 'Kerja Bareng'
          : state.mode === 'si-kucing'
            ? 'Si Kucing'
            : 'Rebutan';
      this.hudRoundEl.textContent = `RONDE ${state.round}/${state.totalRounds} · ${modeTag}`;
    }

    if (this.hudScoresEl) {
      if (state.mode === 'kerja-bareng') {
        const penned = state.pens[0]?.duckCount ?? 0;
        const stars = computeCoopStars(penned, state.coopGoal);
        this.hudScoresEl.innerHTML = `
          <div class="bg-[#FCD03D] border-[3px] border-[#1A1A1A] shadow-[3px_3px_0px_#1A1A1A] rounded-full px-4 py-1 flex items-center gap-2 font-extrabold text-sm">
            <span>🤝 KANDANG TIM: ${penned}/${state.coopGoal} 🦆</span>
            <span class="bg-white border-[2px] border-[#1A1A1A] rounded-full px-2 py-0.5 text-xs">${'★'.repeat(stars)}${'☆'.repeat(3 - stars)}</span>
          </div>
        `;
      } else {
        const maxScore = Math.max(...state.players.map((p) => p.roundScore), 0);
        this.hudScoresEl.innerHTML = state.players
          .map((p) => {
            const leading = maxScore > 0 && p.roundScore === maxScore;
            return `
              <div class="flex items-center gap-1.5 border-[2.5px] border-[#1A1A1A] rounded-full px-2.5 py-1 text-xs font-extrabold shadow-[2px_2px_0px_#1A1A1A] ${leading ? 'bg-[#FCD03D]' : 'bg-white'}">
                <span class="w-4 h-4 rounded-full border border-[#1A1A1A] shrink-0" style="background:${p.isCat ? '#FF9F1C' : p.color}"></span>
                <span class="truncate max-w-[78px]">${p.isCat ? '🐈 ' : ''}${escapeHtml(p.name)}</span>
                <span class="font-display text-sm">${leading ? '👑 ' : ''}${p.roundScore}</span>
              </div>
            `;
          })
          .join('');
      }
    }

    if (this.hudTimerEl) {
      this.hudTimerEl.textContent = `⏱ ${formatClock(state.timeRemainingSec)}`;
      this.hudTimerEl.style.backgroundColor =
        state.timeRemainingSec <= 15 ? '#FF4D36' : '#AE3115';
    }

    if (this.hudCountsEl) {
      const total = state.ducks.filter((d) => !d.carriedOff).length;
      const free = state.ducks.filter((d) => d.penId === null && !d.carriedOff).length;
      this.hudCountsEl.textContent = `🦆 TOTAL: ${total} BEBEK · BEBEK LIAR: ${free}`;
    }

    if (this.hudBannerEl) {
      if (state.phase === 'countdown') {
        const c = Math.max(1, Math.ceil(state.countdownRemainingSec));
        const catPlayer = state.players.find((p) => p.isCat);
        const sub = catPlayer ? `🐈 Si Kucing Ronde ${state.round}: ${catPlayer.name}!` : `RONDE ${state.round} / ${state.totalRounds}`;
        this.hudBannerEl.classList.remove('hidden');
        this.hudBannerEl.innerHTML = `
          <div class="bg-[#FCD03D] text-[#1A1A1A] border-[5px] border-[#1A1A1A] shadow-[9px_9px_0px_#1A1A1A] rounded-[28px] px-12 py-5 text-center -rotate-2">
            <div class="text-xs font-black uppercase tracking-widest">${escapeHtml(sub)}</div>
            <div class="font-display text-8xl leading-none mt-1">${c}</div>
          </div>
        `;
      } else if (state.phase === 'round_end') {
        const last = state.roundsHistory[state.roundsHistory.length - 1];
        const headline =
          state.mode === 'kerja-bareng'
            ? `🤝 Ronde ${last?.round ?? state.round}: ${'★'.repeat(last?.coopStars ?? 0)}${'☆'.repeat(3 - (last?.coopStars ?? 0))}`
            : last?.sharedWin
              ? `🤝 Ronde ${last.round} Seri: ${last.winnerNames.join(' & ')}`
              : `🏆 Ronde ${last?.round ?? state.round}: ${last?.winnerNames[0] ?? 'Selesai'}!`;
        this.hudBannerEl.classList.remove('hidden');
        this.hudBannerEl.innerHTML = `
          <div class="bg-white text-[#1A1A1A] border-[5px] border-[#1A1A1A] shadow-[9px_9px_0px_#1A1A1A] rounded-[28px] px-10 py-5 text-center">
            <div class="font-display text-3xl">${escapeHtml(headline)}</div>
            <div class="text-sm font-extrabold text-[#59413C] mt-1">Ronde berikutnya dalam ${Math.ceil(state.intermissionRemainingSec)}d...</div>
          </div>
        `;
      } else if (this.bannerTimer > 0 && this.bannerText) {
        this.hudBannerEl.classList.remove('hidden');
        this.hudBannerEl.innerHTML = `
          <div style="background:${escapeHtml(this.bannerColor)}" class="text-[#1A1A1A] border-[4px] border-[#1A1A1A] shadow-[7px_7px_0px_#1A1A1A] rounded-full px-7 py-2.5 font-display text-2xl rotate-1">
            ${escapeHtml(this.bannerText)}
          </div>
        `;
      } else {
        this.hudBannerEl.classList.add('hidden');
      }
    }

    if (this.debugEnabled && this.hudDebugEl) {
      const fps = this.frameMsSmoothed > 0 ? Math.round(1000 / this.frameMsSmoothed) : 60;
      const lines = [
        `DEBUG [D] | Frame: ${this.frameMsSmoothed.toFixed(1)}ms (${fps} FPS) | Flock: ${this.flockMsSmoothed.toFixed(2)}ms`,
        `Grid: ${state.grid.cols}x${state.grid.rows} (${state.grid.cellSize}px) | Ducks: ${state.ducks.length} | Players: ${state.players.length}`,
        `Mode: ${state.mode} | Preset: ${state.preset} | Pred: ${state.predator.kind}:${state.predator.state}`,
        `Pickups: ${state.pickups.length} | Jagung:${state.jagungEffects.length} Peluit:${state.peluitEffects.length} Pagar:${state.tempFences.length}`,
      ];
      this.hudDebugEl.textContent = lines.join('\n');
    }
  }
}
