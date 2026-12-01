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
  computeCoopQuotaStars,
  type FishAgent,
  type FisherPlayer,
  type PancingState,
} from './simulation';

interface SplashRing {
  x: number;
  y: number;
  maxRadius: number;
  color: string;
  age: number;
  life: number;
}

function formatClock(sec: number): string {
  const s = Math.max(0, Math.ceil(sec));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${m}:${String(r).padStart(2, '0')}`;
}

export class PancingRusuhRenderer {
  private container: HTMLElement | null = null;
  private canvas: HTMLCanvasElement | null = null;
  private ctx: CanvasRenderingContext2D | null = null;

  private hudScoresEl: HTMLElement | null = null;
  private hudRoundEl: HTMLElement | null = null;
  private hudTimerEl: HTMLElement | null = null;
  private hudBannerEl: HTMLElement | null = null;
  private hudFooterEl: HTMLElement | null = null;
  private hudDebugEl: HTMLElement | null = null;

  private particles: BurstParticle[] = [];
  private splashes: SplashRing[] = [];
  private width = 1280;
  private height = 620;
  private dpr = 1;
  private debugEnabled = false;
  private hudSyncTimer = 0;
  private bannerText = '';
  private bannerColor = '#FCD03D';
  private bannerTimer = 0;
  private fpsSmoothed = 60;

  private onResizeBound: (() => void) | null = null;
  private onKeyDownBound: ((e: KeyboardEvent) => void) | null = null;

  mount(container: HTMLElement): void {
    this.unmount();
    this.container = container;

    container.innerHTML = `
      <div class="relative w-full h-full min-h-[540px] bg-[#FFF9EC] rounded-[24px] border-[4px] border-[#1A1A1A] shadow-[7px_7px_0px_#1A1A1A] overflow-hidden select-none flex flex-col justify-between p-3 gap-2.5">
        <!-- 1. TOP HUD BAR -->
        <header class="relative z-20 flex flex-wrap items-center justify-between gap-2 shrink-0">
          <div class="flex items-center gap-2 shrink-0">
            <span class="bg-[#0BA7CD] text-white border-[3px] border-[#1A1A1A] shadow-[3px_3px_0px_#1A1A1A] rounded-full px-3.5 py-1 font-display text-lg">
              🎣 PANCING RUSUH!
            </span>
            <span data-role="round" class="bg-white text-[#1A1A1A] border-[3px] border-[#1A1A1A] shadow-[3px_3px_0px_#1A1A1A] rounded-full px-3 py-1 font-extrabold text-xs">
              RONDE 1/3
            </span>
          </div>

          <div data-role="scores" class="flex items-center gap-1.5 flex-wrap justify-center flex-1 min-w-0"></div>

          <div data-role="timer" class="bg-[#FF6B4A] text-white border-[3px] border-[#1A1A1A] shadow-[3px_3px_0px_#1A1A1A] rounded-full px-4 py-1.5 font-display text-xl leading-none shrink-0">
            ⏱ 1:30
          </div>
        </header>

        <!-- 2. CENTER SCENIC DOCK & WATER CANVAS -->
        <div class="relative flex-1 min-h-[320px] w-full flex items-center justify-center rounded-2xl border-[3.5px] border-[#1A1A1A] bg-[#0BA7CD] shadow-[5px_5px_0px_#1A1A1A] overflow-hidden">
          <canvas class="block w-full h-full"></canvas>

          <div data-role="banner" class="pointer-events-none hidden absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 z-30"></div>

          <pre data-role="debug" class="hidden pointer-events-none absolute top-2 right-2 z-30 bg-[#111111]/90 text-[#5BD5FC] border-[2px] border-[#5BD5FC] rounded-xl p-2 text-[11px] leading-snug font-mono max-w-[380px] whitespace-pre"></pre>
        </div>

        <!-- 3. BOTTOM LEGEND -->
        <footer class="relative z-20 flex flex-wrap items-center justify-between gap-2 text-xs font-extrabold text-[#1A1A1A] shrink-0">
          <div data-role="footer-info" class="bg-white border-[2.5px] border-[#1A1A1A] shadow-[3px_3px_0px_#1A1A1A] rounded-full px-3.5 py-1">
            🎣 Geser Atas: Lempar · Tap: STRIKE! · Tahan &amp; Banting: Gulung!
          </div>
          <div class="flex flex-wrap items-center gap-2">
            <span class="bg-white border-[2px] border-[#1A1A1A] rounded-full px-2.5 py-0.5">🐟 Teri +15</span>
            <span class="bg-white border-[2px] border-[#1A1A1A] rounded-full px-2.5 py-0.5">🐠 Kakap +85</span>
            <span class="bg-[#FCD03D] border-[2px] border-[#1A1A1A] rounded-full px-2.5 py-0.5">✨ Koi Emas +160</span>
            <span class="bg-[#FFDAD6] border-[2px] border-[#1A1A1A] rounded-full px-2.5 py-0.5">🐋 Boss +260</span>
            <span class="bg-white border-[2px] border-[#1A1A1A] rounded-full px-2.5 py-0.5">[D] Debug</span>
          </div>
        </footer>
      </div>
    `;

    this.canvas = container.querySelector('canvas');
    this.ctx = this.canvas?.getContext('2d') ?? null;
    this.hudScoresEl = container.querySelector('[data-role="scores"]');
    this.hudRoundEl = container.querySelector('[data-role="round"]');
    this.hudTimerEl = container.querySelector('[data-role="timer"]');
    this.hudBannerEl = container.querySelector('[data-role="banner"]');
    this.hudFooterEl = container.querySelector('[data-role="footer-info"]');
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
    this.splashes = [];
  }

  resetVisuals(): void {
    this.particles = [];
    this.splashes = [];
    this.bannerText = '';
    this.bannerTimer = 0;
  }

  showBanner(text: string, color = '#FCD03D', durationSec = 1.4): void {
    this.bannerText = text;
    this.bannerColor = color;
    this.bannerTimer = durationSec;
  }

  spawnSplash(x: number, y: number, maxRadius: number, color: string, reduceMotion: boolean): void {
    if (reduceMotion) return;
    this.splashes.push({ x, y, maxRadius, color, age: 0, life: 0.55 });
  }

  spawnBurst(x: number, y: number, color: string, count: number, reduceMotion: boolean): void {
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

  private computeTransform(state: PancingState) {
    const scale = Math.min(
      this.width / state.config.worldWidth,
      this.height / state.config.worldHeight,
    );
    const ox = (this.width - state.config.worldWidth * scale) * 0.5;
    const oy = (this.height - state.config.worldHeight * scale) * 0.5;
    return { scale, ox, oy };
  }

  stepVisuals(state: PancingState, dt: number): void {
    if (dt > 0.0001) {
      this.fpsSmoothed = this.fpsSmoothed * 0.9 + Math.min(120, 1 / dt) * 0.1;
    }
    if (this.bannerTimer > 0) this.bannerTimer = Math.max(0, this.bannerTimer - dt);
    stepBurstParticles(this.particles, dt);

    for (let i = this.splashes.length - 1; i >= 0; i -= 1) {
      this.splashes[i]!.age += dt;
      if (this.splashes[i]!.age >= this.splashes[i]!.life) this.splashes.splice(i, 1);
    }

    this.hudSyncTimer += dt;
    if (this.hudSyncTimer >= 0.08) {
      this.hudSyncTimer = 0;
      this.syncDomHud(state);
    }
  }

  render(state: PancingState, reduceMotion: boolean): void {
    if (!this.ctx || !this.canvas) return;
    const desiredDpr = getCanvasRenderScale();
    if (Math.abs(desiredDpr - this.dpr) > 0.05) this.resize();

    const ctx = this.ctx;
    const lowQ = isLowQualityMode();
    const { scale, ox, oy } = this.computeTransform(state);
    const w = state.config.worldWidth;
    const h = state.config.worldHeight;
    const dockY = state.config.dockY;

    ctx.save();
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.clearRect(0, 0, this.width, this.height);

    ctx.translate(ox, oy);
    ctx.scale(scale, scale);

    // 1. Water depth bands (shallow -> mid -> deep)
    const waterH = h - dockY;
    ctx.fillStyle = '#38BDF8';
    ctx.fillRect(0, dockY, w, waterH * 0.34);
    ctx.fillStyle = '#0EA5E9';
    ctx.fillRect(0, dockY + waterH * 0.34, w, waterH * 0.34);
    ctx.fillStyle = '#0369A1';
    ctx.fillRect(0, dockY + waterH * 0.68, w, waterH * 0.34);

    // Subtle animated surface wave shimmer lines
    if (!lowQ) {
      ctx.save();
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.22)';
      ctx.lineWidth = 3;
      ctx.lineCap = 'round';
      const drift = reduceMotion ? 0 : (state.tick * 0.65) % 140;
      for (let row = 0; row < 5; row += 1) {
        const wy = dockY + 55 + row * 105;
        for (let x = -140; x < w + 140; x += 140) {
          const wx = x + (row % 2 === 0 ? drift : -drift);
          ctx.beginPath();
          ctx.moveTo(wx, wy);
          ctx.quadraticCurveTo(wx + 24, wy - 5, wx + 48, wy);
          ctx.stroke();
        }
      }
      ctx.restore();
    }

    // 2. Underwater Fish Silhouettes (visible so players can aim!)
    for (const fish of state.fish) {
      if (!fish.alive) continue;
      this.drawFishSilhouette(ctx, fish, state.tick, reduceMotion, lowQ);
    }

    // 3. Ombak Wave Sweep Visual
    if (state.ombak.phase === 'telegraph') {
      this.drawEdgeWarning(
        ctx,
        state.ombak.dir === 1 ? 150 : w - 150,
        dockY + 120,
        `🌊 AWAS OMBAK! (${state.ombak.timerSec.toFixed(1)}d)`,
        '#0BA7CD',
      );
    } else if (state.ombak.phase === 'active') {
      ctx.save();
      const wx = state.ombak.waveX;
      ctx.fillStyle = 'rgba(255, 255, 255, 0.35)';
      ctx.fillRect(wx - 28, dockY, 56, waterH);
      ctx.strokeStyle = '#FFFFFF';
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.moveTo(wx, dockY);
      ctx.lineTo(wx, h);
      ctx.stroke();
      ctx.restore();
    }

    // 4. Ubur-ubur Jellyfish Hazard
    if (state.ubur.phase === 'telegraph') {
      this.drawEdgeWarning(
        ctx,
        state.ubur.fromLeft ? 150 : w - 150,
        state.ubur.baseY,
        `🪼 UBUR-UBUR! (${state.ubur.timerSec.toFixed(1)}d)`,
        '#A855F7',
      );
    } else if (state.ubur.phase === 'active') {
      this.drawUburUbur(ctx, state.ubur.x, state.ubur.y, state.tick, reduceMotion);
    }

    // 5. Wooden Shoreline Dock along top edge
    ctx.fillStyle = '#A16207';
    ctx.fillRect(0, 0, w, dockY);
    ctx.fillStyle = '#C98B4E';
    ctx.fillRect(0, 0, w, dockY - 12);
    ctx.strokeStyle = '#1A1A1A';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(0, dockY);
    ctx.lineTo(w, dockY);
    ctx.stroke();

    if (!lowQ) {
      ctx.strokeStyle = 'rgba(26, 26, 26, 0.28)';
      ctx.lineWidth = 2;
      for (let px = 40; px < w; px += 48) {
        ctx.beginPath();
        ctx.moveTo(px, 0);
        ctx.lineTo(px, dockY - 12);
        ctx.stroke();
      }
    }

    // 6. Fishing Lines, Bobbers, Aim Guides, and Upright Blob Fishers
    for (const pl of state.players) {
      this.drawFisherAndLine(ctx, state, pl, reduceMotion);
    }

    // 7. Pelikan Sky Hazard
    if (state.pelikan.phase === 'telegraph' || state.pelikan.phase === 'active') {
      this.drawPelikan(ctx, state, reduceMotion);
    }

    // 8. Splashes & Burst Particles
    for (const sp of this.splashes) {
      const t = sp.age / sp.life;
      ctx.save();
      ctx.globalAlpha = Math.max(0, 1 - t);
      ctx.strokeStyle = sp.color;
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.arc(sp.x, sp.y, 8 + t * sp.maxRadius, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
    drawBurstParticles(ctx, this.particles);

    // 9. Debug Overlay (bite radii, fish IDs & stamina, tension, RNG seed)
    if (this.debugEnabled) {
      this.drawDebugOverlay(ctx, state);
    }

    ctx.restore();
  }

  private drawFishSilhouette(
    ctx: CanvasRenderingContext2D,
    fish: FishAgent,
    tick: number,
    reduceMotion: boolean,
    lowQ: boolean,
  ): void {
    const facingLeft = fish.vx < -2;
    const rx =
      fish.isBoss ? 54 : fish.species.sizeClass === 'large' ? 30 : fish.species.sizeClass === 'medium' ? 22 : 14;
    const ry = rx * 0.48;
    const tailWag = reduceMotion ? 0 : Math.sin(tick * 0.25 + fish.id) * 5;

    ctx.save();
    ctx.translate(fish.x, fish.y);

    // Subtle underwater silhouette glow
    if (fish.isBoss) {
      ctx.fillStyle = 'rgba(255, 107, 74, 0.28)';
      ctx.beginPath();
      ctx.ellipse(0, 0, rx + 12, ry + 10, 0, 0, Math.PI * 2);
      ctx.fill();
    } else if (fish.species.id === 'koi_emas' && !lowQ) {
      ctx.fillStyle = 'rgba(252, 208, 61, 0.26)';
      ctx.beginPath();
      ctx.ellipse(0, 0, rx + 7, ry + 6, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.save();
    if (facingLeft) ctx.scale(-1, 1);
    ctx.globalAlpha = fish.isBoss ? 0.92 : 0.72;

    if (fish.species.isJunk) {
      ctx.fillStyle = fish.species.color;
      ctx.strokeStyle = '#1A1A1A';
      ctx.lineWidth = 2;
      drawRoundRectPath(ctx, -12, -8, 24, 16, 5);
      ctx.fill();
      ctx.stroke();
    } else {
      // Tail fin
      ctx.fillStyle = fish.species.color;
      ctx.strokeStyle = '#0F172A';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-rx * 0.75, 0);
      ctx.lineTo(-rx * 1.35, -ry * 0.8 + tailWag);
      ctx.lineTo(-rx * 1.35, ry * 0.8 + tailWag);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Body
      ctx.beginPath();
      ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Eye
      ctx.fillStyle = '#0F172A';
      ctx.beginPath();
      ctx.arc(rx * 0.55, -ry * 0.18, fish.isBoss ? 4.5 : 2.3, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    // Boss HP bar floating above Ikan Raksasa!
    if (fish.isBoss) {
      const pct = Math.max(0, Math.min(1, fish.stamina / fish.maxStamina));
      ctx.fillStyle = '#1A1A1A';
      drawRoundRectPath(ctx, -56, -ry - 26, 112, 16, 8);
      ctx.fill();
      ctx.fillStyle = '#FF6B4A';
      drawRoundRectPath(ctx, -53, -ry - 23, 106 * pct, 10, 5);
      ctx.fill();
      ctx.fillStyle = '#FFFFFF';
      ctx.font = '900 10px Nunito, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('🐋 IKAN RAKSASA', 0, -ry - 34);
    }

    ctx.restore();
  }

  private drawFisherAndLine(
    ctx: CanvasRenderingContext2D,
    state: PancingState,
    pl: FisherPlayer,
    reduceMotion: boolean,
  ): void {
    const rodTipX = pl.dockX + pl.rodDir * 18;
    const rodTipY = pl.dockY + 28;

    // 1. Aim guide while ready to cast
    if (pl.phase === 'idle_cast') {
      const aimX = Math.max(48, Math.min(state.config.worldWidth - 48, pl.dockX + pl.aimOffsetX * 130));
      ctx.save();
      ctx.strokeStyle = `${pl.color}AA`;
      ctx.lineWidth = 2.5;
      ctx.setLineDash([6, 6]);
      ctx.beginPath();
      ctx.moveTo(rodTipX, rodTipY);
      ctx.lineTo(aimX, state.config.waterMinY + 210);
      ctx.stroke();
      ctx.restore();
    }

    // 2. Fishing Line & Bobber when in water
    if (
      pl.phase === 'casting' ||
      pl.phase === 'waiting' ||
      pl.phase === 'biting' ||
      pl.phase === 'reeling'
    ) {
      ctx.save();
      ctx.strokeStyle = pl.tension >= state.config.redZoneThreshold ? '#FF4D36' : '#FFFFFF';
      ctx.lineWidth = pl.phase === 'reeling' ? 2.8 : 2;
      ctx.beginPath();
      ctx.moveTo(rodTipX, rodTipY);
      ctx.quadraticCurveTo(
        (rodTipX + pl.bobberX) * 0.5,
        (rodTipY + pl.bobberY) * 0.5 + (pl.phase === 'reeling' ? -8 : 16),
        pl.bobberX,
        pl.bobberY,
      );
      ctx.stroke();

      // Bobber circle
      const bobY =
        pl.bobberY +
        (reduceMotion
          ? 0
          : Math.sin(state.tick * (pl.phase === 'biting' ? 0.65 : 0.14) + pl.slotIndex) *
            (pl.phase === 'biting' ? 5 : 2));
      ctx.fillStyle = pl.color;
      ctx.strokeStyle = '#1A1A1A';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(pl.bobberX, bobY, pl.phase === 'biting' ? 11 : 8.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.arc(pl.bobberX, bobY - 3, 3.5, 0, Math.PI * 2);
      ctx.fill();

      // STRIKE! flash badge right above biting bobber
      if (pl.phase === 'biting') {
        ctx.fillStyle = '#FCD03D';
        ctx.strokeStyle = '#1A1A1A';
        ctx.lineWidth = 2.5;
        drawRoundRectPath(ctx, pl.bobberX - 44, bobY - 38, 88, 24, 12);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#1A1A1A';
        ctx.font = '900 12px Nunito, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('⚡ STRIKE!', pl.bobberX, bobY - 26);
      }
      ctx.restore();
    }

    // 3. Fishing Rod stick
    ctx.save();
    ctx.strokeStyle = '#1A1A1A';
    ctx.lineWidth = 6;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(pl.dockX + 12, pl.dockY - 10);
    ctx.lineTo(rodTipX, rodTipY);
    ctx.stroke();
    ctx.strokeStyle = pl.color;
    ctx.lineWidth = 2.5;
    ctx.stroke();
    ctx.restore();

    // 4. Upright Blob Fisher on dock
    drawBlobCharacter(ctx, {
      name: pl.name,
      color: pl.color,
      x: pl.dockX,
      y: pl.dockY - 26,
      radius: 21,
      fx: pl.rodDir * 0.4,
      fy: 1,
      pushing: pl.reelingHeld,
      showDirectionArrow: false,
    });

    // Cute Straw Caping Hat
    ctx.save();
    ctx.translate(pl.dockX, pl.dockY - 46);
    ctx.fillStyle = '#EAB308';
    ctx.strokeStyle = '#1A1A1A';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(-20, 4);
    ctx.lineTo(0, -13);
    ctx.lineTo(20, 4);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    // 5. Floating Tension Indicator above Reeling player
    if (pl.phase === 'reeling') {
      const fish = state.fish.find((f) => f.id === pl.targetFishId);
      const tColor =
        pl.tension >= state.config.redZoneThreshold
          ? '#FF4D36'
          : pl.tension >= state.config.optimalZoneMin
            ? '#FCD03D'
            : '#48BB78';
      const arrow = fish?.pullDir === -1 ? '←' : fish?.pullDir === 1 ? '→' : '•';

      ctx.save();
      ctx.fillStyle = '#FFFFFF';
      ctx.strokeStyle = '#1A1A1A';
      ctx.lineWidth = 2.5;
      drawRoundRectPath(ctx, pl.dockX - 42, 6, 84, 24, 8);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = tColor;
      drawRoundRectPath(ctx, pl.dockX - 39, 9, 54 * pl.tension, 18, 5);
      ctx.fill();

      ctx.fillStyle = '#1A1A1A';
      ctx.font = '900 12px Nunito, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(arrow, pl.dockX + 28, 18);
      ctx.restore();
    }

    // 6. Catch Pop-up badge
    if (pl.phase === 'catch_popup' && pl.lastCatch) {
      const c = pl.lastCatch;
      const text = `${c.icon} ${c.speciesName} ${c.value >= 0 ? `+${c.value}` : c.value}`;
      ctx.save();
      ctx.font = '900 12px Nunito, sans-serif';
      const bw = Math.max(96, ctx.measureText(text).width + 18);
      ctx.fillStyle = c.isJunk ? '#CBD5E1' : '#FCD03D';
      ctx.strokeStyle = '#1A1A1A';
      ctx.lineWidth = 2.5;
      drawRoundRectPath(ctx, pl.dockX - bw * 0.5, 6, bw, 26, 13);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#1A1A1A';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(text, pl.dockX, 19);
      ctx.restore();
    }
  }

  private drawPelikan(
    ctx: CanvasRenderingContext2D,
    state: PancingState,
    reduceMotion: boolean,
  ): void {
    const pel = state.pelikan;
    const target = state.players.find((p) => p.playerId === pel.targetPlayerId);
    if (!target) return;

    if (pel.phase === 'telegraph') {
      this.drawEdgeWarning(
        ctx,
        Math.max(150, Math.min(state.config.worldWidth - 150, target.bobberX)),
        state.config.dockY + 46,
        `🦅 PELIKAN INCAR ${target.name.toUpperCase()}! (${pel.timerSec.toFixed(1)}d)`,
        '#FF6B4A',
      );
      return;
    }

    const flap = reduceMotion ? 0 : Math.sin(state.tick * 0.45) * 10;
    ctx.save();
    ctx.translate(pel.x, pel.y);
    // Wings
    ctx.fillStyle = '#FFFFFF';
    ctx.strokeStyle = '#1A1A1A';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(-30, -flap);
    ctx.quadraticCurveTo(0, -18, 30, -flap);
    ctx.quadraticCurveTo(0, 12, -30, -flap);
    ctx.fill();
    ctx.stroke();

    // Yellow beak pouch
    ctx.fillStyle = '#FCD03D';
    ctx.beginPath();
    ctx.arc(14, 4, 10, 0, Math.PI);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#FF4D36';
    drawRoundRectPath(ctx, -40, -34, 80, 20, 10);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#FFFFFF';
    ctx.font = '900 11px Nunito, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('TAP USIR!', 0, -24);
    ctx.restore();
  }

  private drawUburUbur(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    tick: number,
    reduceMotion: boolean,
  ): void {
    const pulse = reduceMotion ? 1 : 0.92 + Math.sin(tick * 0.18) * 0.08;
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(pulse, pulse);

    // Tentacles
    ctx.strokeStyle = '#E879F9';
    ctx.lineWidth = 3;
    for (const ox of [-12, -4, 4, 12]) {
      ctx.beginPath();
      ctx.moveTo(ox, 4);
      ctx.quadraticCurveTo(ox + (reduceMotion ? 0 : Math.sin(tick * 0.2 + ox) * 5), 18, ox, 30);
      ctx.stroke();
    }

    // Bell dome
    ctx.fillStyle = '#C084FC';
    ctx.strokeStyle = '#1A1A1A';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(0, 4, 22, Math.PI, 0);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  private drawEdgeWarning(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    text: string,
    bg: string,
  ): void {
    ctx.save();
    ctx.font = '900 14px Nunito, sans-serif';
    const bw = Math.max(210, ctx.measureText(text).width + 28);
    ctx.fillStyle = bg;
    ctx.strokeStyle = '#1A1A1A';
    ctx.lineWidth = 3;
    drawRoundRectPath(ctx, x - bw * 0.5, y - 20, bw, 40, 20);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#FFFFFF';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, x, y + 1);
    ctx.restore();
  }

  private drawDebugOverlay(ctx: CanvasRenderingContext2D, state: PancingState): void {
    ctx.save();
    // Bite radii around waiting bobbers
    for (const pl of state.players) {
      if (pl.phase === 'waiting' || pl.phase === 'biting') {
        ctx.strokeStyle = 'rgba(252, 208, 61, 0.75)';
        ctx.lineWidth = 1.5;
        ctx.setLineDash([5, 4]);
        ctx.beginPath();
        ctx.arc(pl.bobberX, pl.bobberY, state.config.biteRadius, 0, Math.PI * 2);
        ctx.stroke();
      }
    }
    ctx.setLineDash([]);

    // Fish IDs & stamina labels
    ctx.fillStyle = '#FFFFFF';
    ctx.font = '10px monospace';
    ctx.textAlign = 'center';
    for (const f of state.fish) {
      if (!f.alive) continue;
      ctx.fillText(`#${f.id} ${f.species.id} S:${Math.round(f.stamina)}`, f.x, f.y - 14);
    }
    ctx.restore();
  }

  private syncDomHud(state: PancingState): void {
    if (this.hudRoundEl) {
      const m =
        state.mode === 'kuota' ? 'Kuota Bareng' : state.mode === 'boss' ? 'Ikan Raksasa' : 'Lomba';
      this.hudRoundEl.textContent = `RONDE ${state.round}/${state.totalRounds} · ${m}`;
    }

    if (this.hudScoresEl) {
      if (state.mode === 'kuota') {
        const teamScore = state.players.reduce((acc, p) => acc + p.roundScore, 0);
        const stars = computeCoopQuotaStars(teamScore, state.coopQuota);
        this.hudScoresEl.innerHTML = `
          <div class="bg-[#FCD03D] border-[3px] border-[#1A1A1A] shadow-[3px_3px_0px_#1A1A1A] rounded-full px-4 py-1 flex items-center gap-2 font-extrabold text-sm">
            <span>🤝 KUOTA TIM: ${teamScore}/${state.coopQuota} PTS</span>
            <span class="bg-white border-[2px] border-[#1A1A1A] rounded-full px-2 py-0.5 text-xs">${'★'.repeat(stars)}${'☆'.repeat(3 - stars)}</span>
          </div>
        `;
      } else {
        const top = Math.max(...state.players.map((p) => p.roundScore), 0);
        this.hudScoresEl.innerHTML = state.players
          .map((p) => {
            const lead = top > 0 && p.roundScore === top;
            return `
              <div class="flex items-center gap-1.5 border-[2.5px] border-[#1A1A1A] rounded-full px-2.5 py-1 text-xs font-extrabold shadow-[2px_2px_0px_#1A1A1A] ${lead ? 'bg-[#FCD03D]' : 'bg-white'}">
                <span class="w-4 h-4 rounded-full border border-[#1A1A1A] shrink-0" style="background:${p.color}"></span>
                <span class="truncate max-w-[78px]">${escapeHtml(p.name)}</span>
                <span class="font-display text-sm">${lead ? '👑 ' : ''}${p.roundScore}</span>
              </div>
            `;
          })
          .join('');
      }
    }

    if (this.hudTimerEl) {
      this.hudTimerEl.textContent = `⏱ ${formatClock(state.timeRemainingSec)}`;
      this.hudTimerEl.style.backgroundColor =
        state.timeRemainingSec <= 15 ? '#BA1A1A' : '#FF6B4A';
    }

    if (this.hudBannerEl) {
      if (state.phase === 'countdown') {
        const c = Math.max(1, Math.ceil(state.countdownRemainingSec));
        this.hudBannerEl.classList.remove('hidden');
        this.hudBannerEl.innerHTML = `
          <div class="bg-[#FCD03D] text-[#1A1A1A] border-[5px] border-[#1A1A1A] shadow-[9px_9px_0px_#1A1A1A] rounded-[28px] px-12 py-5 text-center -rotate-2">
            <div class="text-xs font-black uppercase tracking-widest">RONDE ${state.round} / ${state.totalRounds} · PILIH UMPAN DI HP!</div>
            <div class="font-display text-8xl leading-none mt-1">${c}</div>
          </div>
        `;
      } else if (state.phase === 'round_end') {
        const last = state.roundsHistory[state.roundsHistory.length - 1];
        const headline =
          state.mode === 'kuota'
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
      const lines = [
        `DEBUG [D] | FPS:${Math.round(this.fpsSmoothed)} | Seed:${state.seed} | Fish:${state.fish.filter((f) => f.alive).length}`,
        `Hazards | Pelikan:${state.pelikan.phase} | Ubur:${state.ubur.phase} | Ombak:${state.ombak.phase}`,
        ...state.players.map(
          (p) =>
            `${p.name.slice(0, 6).padEnd(6)} ph:${p.phase.padEnd(7)} T:${Math.round(p.tension * 100)}% w:${p.waitElapsedSec.toFixed(1)}s bait:${p.bait}`,
        ),
      ];
      this.hudDebugEl.textContent = lines.join('\n');
    }

    if (this.hudFooterEl) {
      const bossAlive = state.fish.some((f) => f.alive && f.isBoss);
      this.hudFooterEl.textContent = bossAlive
        ? '🐋 IKAN RAKSASA MUNCUL! Keroyok bareng untuk bagi 260 poin!'
        : '🎣 Geser Atas: Lempar · Tap: STRIKE! · Tahan & Banting: Gulung!';
    }
  }
}
