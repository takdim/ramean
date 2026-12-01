import {
  drawBurstParticles,
  drawRoundRectPath,
  escapeHtml,
  getCanvasRenderScale,
  isLowQualityMode,
  spawnBurstParticles,
  stepBurstParticles,
  type BurstParticle,
} from '../_shared/canvas';
import { formatRaceTimeMs, type BalapState, type CarEntity } from './simulation';
import { buildTrackBackdropCanvas, type CompiledTrack } from './track';

interface CameraState {
  x: number;
  y: number;
  zoom: number;
  initialized: boolean;
}

interface SkidMark {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  alpha: number;
}

export class BalapLiarRenderer {
  private container: HTMLElement | null = null;
  private canvas: HTMLCanvasElement | null = null;
  private ctx: CanvasRenderingContext2D | null = null;

  private hudLapEl: HTMLElement | null = null;
  private hudTimerEl: HTMLElement | null = null;
  private hudGraceEl: HTMLElement | null = null;
  private hudLeaderboardEl: HTMLElement | null = null;
  private hudBannerEl: HTMLElement | null = null;
  private hudDebugEl: HTMLElement | null = null;

  private backdrop: {
    canvas: HTMLCanvasElement;
    offsetX: number;
    offsetY: number;
    scale: number;
    trackId: string;
    lowQuality: boolean;
  } | null = null;

  private camera: CameraState = { x: 0, y: 0, zoom: 0.8, initialized: false };
  private particles: BurstParticle[] = [];
  private skids: SkidMark[] = [];
  private prevCarPos = new Map<string, { x: number; y: number }>();

  private width = 1280;
  private height = 720;
  private dpr = 1;
  private debugEnabled = false;
  private bannerText = '';
  private bannerColor = '#FFD23F';
  private bannerTimer = 0;
  private shakeTimer = 0;
  private hudSyncTimer = 0;
  private fpsSmoothed = 60;

  private onKeyDownBound: ((e: KeyboardEvent) => void) | null = null;
  private onResizeBound: (() => void) | null = null;

  mount(container: HTMLElement): void {
    this.unmount();
    this.container = container;

    container.innerHTML = `
      <div class="relative w-full h-full min-h-[460px] bg-[#14181F] rounded-[24px] border-[4px] border-[#111111] shadow-[6px_6px_0px_#111111] overflow-hidden select-none">
        <canvas class="block w-full h-full"></canvas>

        <!-- Top Center: Lap + Race Timer + Grace Pill -->
        <div class="pointer-events-none absolute top-3 left-1/2 -translate-x-1/2 flex items-center gap-2.5 z-20">
          <div data-role="lap" class="bg-[#FF6B4A] text-[#111111] border-[3px] border-[#111111] shadow-[4px_4px_0px_#111111] rounded-full px-4 py-1 font-display text-lg tracking-wide -rotate-1">
            🏁 LAP 1 / 3
          </div>
          <div data-role="timer" class="bg-[#FFF9EC] text-[#111111] border-[3px] border-[#111111] shadow-[4px_4px_0px_#111111] rounded-full px-4 py-1 font-display text-lg tracking-wider">
            ⏱ 00:00.00
          </div>
          <div data-role="grace" class="hidden bg-[#FFD23F] text-[#111111] border-[3px] border-[#111111] shadow-[4px_4px_0px_#111111] rounded-full px-3.5 py-1 font-display text-base animate-pulse">
            ⏳ SISA 15d
          </div>
        </div>

        <!-- Left Live Leaderboard Panel (Stitch Neo-Brutalism) -->
        <aside class="pointer-events-none absolute top-3 left-3 w-56 max-w-[34vw] bg-[#FFF9EC]/95 border-[3px] border-[#111111] rounded-[18px] shadow-[5px_5px_0px_#111111] p-2.5 z-20">
          <div class="flex items-center justify-between border-b-[2.5px] border-[#111111] pb-1 mb-1.5">
            <span class="font-display text-sm text-[#111111] uppercase tracking-wide">🏁 KLASEMEN</span>
            <span class="bg-[#FFD23F] text-[#111111] border-[1.5px] border-[#111111] rounded-full px-2 py-0.5 text-[10px] font-black">LIVE</span>
          </div>
          <div data-role="leaderboard" class="flex flex-col gap-1"></div>
        </aside>

        <!-- Center Pop Banner (Countdown / GO / Lap / Finish) -->
        <div data-role="banner" class="pointer-events-none hidden absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 z-30"></div>

        <!-- Debug Overlay (Toggle with 'D' key) -->
        <pre data-role="debug" class="hidden pointer-events-none absolute top-3 right-3 z-30 bg-[#111111]/90 text-[#5BD5FC] border-[2px] border-[#5BD5FC] rounded-xl p-2.5 text-[11px] leading-snug font-mono max-w-[360px] whitespace-pre"></pre>

        <!-- Bottom-left tiny key hint -->
        <div class="pointer-events-none absolute bottom-2.5 left-3 z-20 bg-[#111111]/70 text-[#FFF9EC]/80 px-2.5 py-0.5 rounded-full text-[10px] font-bold">
          Tekan [D] untuk Debug Overlay
        </div>
      </div>
    `;

    this.canvas = container.querySelector('canvas');
    this.ctx = this.canvas?.getContext('2d') ?? null;
    this.hudLapEl = container.querySelector('[data-role="lap"]');
    this.hudTimerEl = container.querySelector('[data-role="timer"]');
    this.hudGraceEl = container.querySelector('[data-role="grace"]');
    this.hudLeaderboardEl = container.querySelector('[data-role="leaderboard"]');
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
    if (this.container) {
      this.container.innerHTML = '';
    }
    this.container = null;
    this.canvas = null;
    this.ctx = null;
    this.backdrop = null;
    this.particles = [];
    this.skids = [];
    this.prevCarPos.clear();
    this.camera.initialized = false;
  }

  resetVisuals(): void {
    this.particles = [];
    this.skids = [];
    this.prevCarPos.clear();
    this.camera.initialized = false;
    this.bannerText = '';
    this.bannerTimer = 0;
    this.shakeTimer = 0;
  }

  showBanner(text: string, color = '#FFD23F', durationSec = 1.4): void {
    this.bannerText = text;
    this.bannerColor = color;
    this.bannerTimer = durationSec;
  }

  triggerCollisionFx(x: number, y: number, reduceMotion: boolean): void {
    if (!reduceMotion) {
      this.shakeTimer = 0.16;
      const count = isLowQualityMode() ? 5 : 12;
      spawnBurstParticles(this.particles, x, y, '#FFD23F', count);
      spawnBurstParticles(this.particles, x, y, '#FF6B4A', Math.ceil(count / 2));
    }
  }

  triggerNitroBurst(car: CarEntity, reduceMotion: boolean): void {
    if (reduceMotion) return;
    const count = isLowQualityMode() ? 4 : 10;
    const backX = car.x - Math.cos(car.heading) * 26;
    const backY = car.y - Math.sin(car.heading) * 26;
    spawnBurstParticles(this.particles, backX, backY, '#4CC9F0', count);
  }

  private resize(): void {
    if (!this.canvas || !this.container) return;
    const rect = this.container.getBoundingClientRect();
    this.width = Math.max(320, Math.floor(rect.width));
    this.height = Math.max(240, Math.floor(rect.height));
    this.dpr = getCanvasRenderScale();
    this.canvas.width = Math.floor(this.width * this.dpr);
    this.canvas.height = Math.floor(this.height * this.dpr);
  }

  private ensureBackdrop(track: CompiledTrack): void {
    const lowQ = isLowQualityMode();
    if (
      this.backdrop &&
      this.backdrop.trackId === track.def.id &&
      this.backdrop.lowQuality === lowQ
    ) {
      return;
    }
    const scale = lowQ ? 0.6 : 1.0;
    const built = buildTrackBackdropCanvas(track, scale);
    this.backdrop = {
      ...built,
      trackId: track.def.id,
      lowQuality: lowQ,
    };
  }

  stepVisuals(state: BalapState, dt: number, reduceMotion: boolean): void {
    if (dt > 0.0001) {
      const instFps = 1 / dt;
      this.fpsSmoothed = this.fpsSmoothed * 0.9 + Math.min(120, instFps) * 0.1;
    }

    // Update shared camera framing all active cars
    this.updateCamera(state, dt, reduceMotion);

    // Banner & shake timers
    if (this.bannerTimer > 0) {
      this.bannerTimer = Math.max(0, this.bannerTimer - dt);
    }
    if (this.shakeTimer > 0) {
      this.shakeTimer = Math.max(0, this.shakeTimer - dt);
    }

    // Step particles & drift skid marks
    stepBurstParticles(this.particles, dt);

    const lowQ = isLowQualityMode();
    const maxSkids = lowQ ? 40 : 140;

    for (const car of state.cars) {
      const prev = this.prevCarPos.get(car.playerId);
      if (!reduceMotion && prev && car.drifting && car.respawnTimerSec <= 0) {
        const dist = Math.hypot(car.x - prev.x, car.y - prev.y);
        if (dist > 3 && dist < 80) {
          const rx = -Math.sin(car.heading) * 10;
          const ry = Math.cos(car.heading) * 10;
          this.skids.push({
            x1: prev.x + rx,
            y1: prev.y + ry,
            x2: car.x + rx,
            y2: car.y + ry,
            alpha: 0.45,
          });
          this.skids.push({
            x1: prev.x - rx,
            y1: prev.y - ry,
            x2: car.x - rx,
            y2: car.y - ry,
            alpha: 0.45,
          });
        }
      }
      this.prevCarPos.set(car.playerId, { x: car.x, y: car.y });
    }

    // Fade skid marks
    for (let i = this.skids.length - 1; i >= 0; i -= 1) {
      this.skids[i]!.alpha -= dt * 0.12;
      if (this.skids[i]!.alpha <= 0.02) {
        this.skids.splice(i, 1);
      }
    }
    if (this.skids.length > maxSkids) {
      this.skids.splice(0, this.skids.length - maxSkids);
    }

    this.hudSyncTimer += dt;
    if (this.hudSyncTimer >= 0.08) {
      this.hudSyncTimer = 0;
      this.syncDomHud(state);
    }
  }

  private updateCamera(state: BalapState, dt: number, reduceMotion: boolean): void {
    const cfg = state.config;
    const activeCars = state.cars.filter((c) => !c.dnf);
    const list = activeCars.length > 0 ? activeCars : state.cars;
    if (list.length === 0) return;

    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    for (const c of list) {
      if (c.x < minX) minX = c.x;
      if (c.y < minY) minY = c.y;
      if (c.x > maxX) maxX = c.x;
      if (c.y > maxY) maxY = c.y;
    }

    const pad = cfg.cameraPaddingWorld;
    const boxW = Math.max(360, maxX - minX + pad * 2);
    const boxH = Math.max(240, maxY - minY + pad * 2);

    const targetZoom = Math.max(
      cfg.cameraMinZoom,
      Math.min(cfg.cameraMaxZoom, Math.min(this.width / boxW, this.height / boxH)),
    );
    const targetX = (minX + maxX) * 0.5;
    const targetY = (minY + maxY) * 0.5;

    if (!this.camera.initialized) {
      this.camera.x = targetX;
      this.camera.y = targetY;
      this.camera.zoom = targetZoom;
      this.camera.initialized = true;
      return;
    }

    const damping = reduceMotion ? 10 : cfg.cameraDamping;
    const alpha = 1 - Math.exp(-damping * dt);
    this.camera.x += (targetX - this.camera.x) * alpha;
    this.camera.y += (targetY - this.camera.y) * alpha;
    this.camera.zoom += (targetZoom - this.camera.zoom) * alpha;
  }

  render(state: BalapState, reduceMotion: boolean): void {
    if (!this.ctx || !this.canvas) return;
    // Keep canvas DPR synced if user toggles Low Quality mid-race
    const desiredDpr = getCanvasRenderScale();
    if (Math.abs(desiredDpr - this.dpr) > 0.05) {
      this.resize();
    }

    this.ensureBackdrop(state.track);
    const ctx = this.ctx;

    ctx.save();
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);

    // Night backdrop fill
    ctx.fillStyle = '#12161B';
    ctx.fillRect(0, 0, this.width, this.height);

    // Camera transform
    let shakeX = 0;
    let shakeY = 0;
    if (!reduceMotion && this.shakeTimer > 0) {
      const mag = this.shakeTimer * 28;
      shakeX = Math.sin(state.tick * 1.9) * mag;
      shakeY = Math.cos(state.tick * 2.3) * mag;
    }

    ctx.save();
    ctx.translate(this.width * 0.5 + shakeX, this.height * 0.5 + shakeY);
    ctx.scale(this.camera.zoom, this.camera.zoom);
    ctx.translate(-this.camera.x, -this.camera.y);

    // 1. Static procedural track offscreen layer
    if (this.backdrop) {
      ctx.drawImage(
        this.backdrop.canvas,
        this.backdrop.offsetX,
        this.backdrop.offsetY,
        this.backdrop.canvas.width / this.backdrop.scale,
        this.backdrop.canvas.height / this.backdrop.scale,
      );
    }

    // 2. Drift skid marks
    if (this.skids.length > 0) {
      ctx.lineWidth = 5;
      ctx.lineCap = 'round';
      for (const skid of this.skids) {
        ctx.strokeStyle = `rgba(12, 14, 18, ${skid.alpha.toFixed(2)})`;
        ctx.beginPath();
        ctx.moveTo(skid.x1, skid.y1);
        ctx.lineTo(skid.x2, skid.y2);
        ctx.stroke();
      }
    }

    // 3. Optional debug checkpoint gates on track
    if (this.debugEnabled) {
      for (const cp of state.track.checkpoints) {
        ctx.strokeStyle = cp.isStartFinish ? '#FFD23F' : '#5BD5FC';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.moveTo(cp.ax, cp.ay);
        ctx.lineTo(cp.bx, cp.by);
        ctx.stroke();
        ctx.fillStyle = '#111111';
        ctx.fillRect(cp.x - 18, cp.y - 12, 36, 20);
        ctx.fillStyle = '#5BD5FC';
        ctx.font = 'bold 12px monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(`CP${cp.index}`, cp.x, cp.y - 2);
      }
    }

    // 4. Particles (nitro sparks & collision bursts)
    drawBurstParticles(ctx, this.particles);

    // 5. Original tinted car sprites (draw back-to-front so P1 leader stands crisp on top)
    const drawOrder = [...state.cars].sort((a, b) => b.position - a.position);
    for (const car of drawOrder) {
      this.drawCarSprite(ctx, car, state.tick, reduceMotion);
    }

    ctx.restore();

    // 6. Bottom-Right Radar Mini-Map (screen-space overlay)
    this.drawMiniMap(ctx, state);

    ctx.restore();
  }

  private drawCarSprite(
    ctx: CanvasRenderingContext2D,
    car: CarEntity,
    tick: number,
    reduceMotion: boolean,
  ): void {
    ctx.save();
    ctx.translate(car.x, car.y);

    const isRespawning = car.respawnTimerSec > 0;
    if (isRespawning) {
      ctx.globalAlpha = 0.45 + 0.3 * Math.sin(tick * 0.45);
    }

    ctx.save();
    ctx.rotate(car.heading);

    // Subtle night headlight cones
    if (!isRespawning && !isLowQualityMode()) {
      const grad = ctx.createLinearGradient(22, 0, 95, 0);
      grad.addColorStop(0, 'rgba(255, 249, 220, 0.32)');
      grad.addColorStop(1, 'rgba(255, 249, 220, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(22, -10);
      ctx.lineTo(95, -28);
      ctx.lineTo(95, 28);
      ctx.lineTo(22, 10);
      ctx.closePath();
      ctx.fill();
    }

    // Nitro flame jet behind rear bumper
    if (car.nitroActive && !isRespawning) {
      const flicker = reduceMotion ? 1 : 0.85 + 0.3 * Math.sin(tick * 1.4);
      const flameLen = 36 * flicker;
      ctx.fillStyle = '#FF6B4A';
      ctx.strokeStyle = '#111111';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-26, -8);
      ctx.lineTo(-26 - flameLen, 0);
      ctx.lineTo(-26, 8);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#FFD23F';
      ctx.beginPath();
      ctx.moveTo(-26, -4.5);
      ctx.lineTo(-26 - flameLen * 0.65, 0);
      ctx.lineTo(-26, 4.5);
      ctx.closePath();
      ctx.fill();
    }

    // Hard neo-brutalism ground shadow
    ctx.fillStyle = 'rgba(0, 0, 0, 0.45)';
    drawRoundRectPath(ctx, -23, -12, 50, 28, 8);
    ctx.fill();

    // 4 rubber wheels
    ctx.fillStyle = '#111111';
    drawRoundRectPath(ctx, -20, -18, 12, 5, 2);
    ctx.fill();
    drawRoundRectPath(ctx, 10, -18, 12, 5, 2);
    ctx.fill();
    drawRoundRectPath(ctx, -20, 13, 12, 5, 2);
    ctx.fill();
    drawRoundRectPath(ctx, 10, 13, 12, 5, 2);
    ctx.fill();

    // Main car body (tinted with player color)
    ctx.fillStyle = car.color;
    ctx.strokeStyle = '#111111';
    ctx.lineWidth = 3;
    drawRoundRectPath(ctx, -26, -15, 52, 30, 9);
    ctx.fill();
    ctx.stroke();

    // Racing stripe
    ctx.fillStyle = 'rgba(255, 255, 255, 0.35)';
    ctx.fillRect(-18, -3, 38, 6);

    // Dark cockpit windshield
    ctx.fillStyle = '#111111';
    drawRoundRectPath(ctx, -6, -10.5, 18, 21, 4);
    ctx.fill();

    // Rear spoiler
    ctx.fillStyle = car.position === 1 ? '#FFD23F' : '#111111';
    ctx.strokeStyle = '#111111';
    ctx.lineWidth = 2;
    drawRoundRectPath(ctx, -29, -13, 6, 26, 2);
    ctx.fill();
    ctx.stroke();

    // Headlight dots
    ctx.fillStyle = '#FFF9EC';
    ctx.fillRect(22, -10, 3, 5);
    ctx.fillRect(22, 5, 3, 5);

    ctx.restore();

    // Leader crown above P1
    if (car.position === 1 && !car.dnf) {
      ctx.save();
      ctx.translate(0, -34);
      ctx.fillStyle = '#FFD23F';
      ctx.strokeStyle = '#111111';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-9, 4);
      ctx.lineTo(-9, -5);
      ctx.lineTo(-4, 0);
      ctx.lineTo(0, -7);
      ctx.lineTo(4, 0);
      ctx.lineTo(9, -5);
      ctx.lineTo(9, 4);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    // Crisp upright driver tag pill below car
    const label = isRespawning
      ? `RESPAWN ${car.respawnTimerSec.toFixed(1)}s`
      : `${car.name.slice(0, 8).toUpperCase()} #${car.position}`;
    ctx.font = '800 10px Nunito, sans-serif';
    const textW = ctx.measureText(label).width;
    const pillW = textW + 12;
    const pillH = 16;

    ctx.fillStyle = isRespawning ? '#FF6B4A' : '#111111';
    drawRoundRectPath(ctx, -pillW / 2, 20, pillW, pillH, 8);
    ctx.fill();
    ctx.strokeStyle = '#FFF9EC';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.fillStyle = isRespawning ? '#111111' : '#FFF9EC';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, 0, 28);

    ctx.restore();
  }

  private drawMiniMap(ctx: CanvasRenderingContext2D, state: BalapState): void {
    const mapW = 196;
    const mapH = 128;
    const x0 = this.width - mapW - 16;
    const y0 = this.height - mapH - 16;

    ctx.save();

    // Neo-brutalist card frame
    ctx.fillStyle = '#111111';
    drawRoundRectPath(ctx, x0 + 5, y0 + 5, mapW, mapH, 16);
    ctx.fill();

    ctx.fillStyle = '#FFF9EC';
    ctx.strokeStyle = '#111111';
    ctx.lineWidth = 3;
    drawRoundRectPath(ctx, x0, y0, mapW, mapH, 16);
    ctx.fill();
    ctx.stroke();

    // Header text
    ctx.fillStyle = '#111111';
    ctx.font = '900 10px Nunito, sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText('🗺️ RADAR SIRKUIT', x0 + 10, y0 + 7);

    // Inner dark radar viewport
    const innerX = x0 + 8;
    const innerY = y0 + 23;
    const innerW = mapW - 16;
    const innerH = mapH - 31;

    ctx.fillStyle = '#14181F';
    ctx.strokeStyle = '#111111';
    ctx.lineWidth = 2;
    drawRoundRectPath(ctx, innerX, innerY, innerW, innerH, 10);
    ctx.fill();
    ctx.stroke();

    const { bounds, samples, checkpoints } = state.track;
    const pad = 10;
    const scaleX = (innerW - pad * 2) / Math.max(1, bounds.width);
    const scaleY = (innerH - pad * 2) / Math.max(1, bounds.height);
    const scale = Math.min(scaleX, scaleY);
    const offsetX = innerX + (innerW - bounds.width * scale) * 0.5 - bounds.minX * scale;
    const offsetY = innerY + (innerH - bounds.height * scale) * 0.5 - bounds.minY * scale;

    const toMini = (wx: number, wy: number) => ({
      mx: wx * scale + offsetX,
      my: wy * scale + offsetY,
    });

    // Track loop outline
    ctx.beginPath();
    for (let i = 0; i < samples.length; i += 3) {
      const p = toMini(samples[i]!.x, samples[i]!.y);
      if (i === 0) ctx.moveTo(p.mx, p.my);
      else ctx.lineTo(p.mx, p.my);
    }
    ctx.closePath();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.75)';
    ctx.lineWidth = 7;
    ctx.stroke();
    ctx.strokeStyle = '#242B35';
    ctx.lineWidth = 4;
    ctx.stroke();

    // Start/finish marker dot
    const startCp = checkpoints[0];
    if (startCp) {
      const sp = toMini(startCp.x, startCp.y);
      ctx.fillStyle = '#FFD23F';
      ctx.strokeStyle = '#111111';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(sp.mx, sp.my, 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    // Live car dots
    for (const car of state.cars) {
      const cp = toMini(car.x, car.y);
      ctx.fillStyle = car.color;
      ctx.strokeStyle = '#111111';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.arc(cp.mx, cp.my, car.position === 1 ? 5.2 : 4.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    ctx.restore();
  }

  private syncDomHud(state: BalapState): void {
    const sorted = [...state.cars].sort((a, b) => a.position - b.position);
    const leader = sorted[0];

    if (this.hudLapEl && leader) {
      const displayLap = Math.min(state.config.totalLaps, leader.completedLaps + 1);
      this.hudLapEl.textContent = `🏁 LAP ${displayLap} / ${state.config.totalLaps}`;
    }

    if (this.hudTimerEl) {
      this.hudTimerEl.textContent = `⏱ ${formatRaceTimeMs(state.raceTimeSec * 1000)}`;
    }

    if (this.hudGraceEl) {
      if (state.phase === 'grace') {
        this.hudGraceEl.classList.remove('hidden');
        this.hudGraceEl.textContent = `⏳ SISA ${Math.ceil(state.graceRemainingSec)}d`;
      } else {
        this.hudGraceEl.classList.add('hidden');
      }
    }

    if (this.hudLeaderboardEl) {
      this.hudLeaderboardEl.innerHTML = sorted
        .map((car) => {
          const kmh = Math.round(car.speed * state.config.speedToKmhFactor);
          const statusBadge = car.finished
            ? `<span class="bg-[#2EC4B6] text-[#111111] px-1.5 py-0.5 rounded-full border border-[#111111] text-[10px] font-black">${formatRaceTimeMs(car.finishTimeMs)}</span>`
            : car.dnf
              ? `<span class="bg-[#FFDAD6] text-[#93000A] px-1.5 py-0.5 rounded-full border border-[#111111] text-[10px] font-black">DNF</span>`
              : car.position === 1
                ? `<span class="bg-[#FFD23F] text-[#111111] px-1.5 py-0.5 rounded-full border border-[#111111] text-[10px] font-black">LEADER</span>`
                : `<span class="bg-[#EEE8D7] text-[#111111] px-1.5 py-0.5 rounded-full border border-[#111111] text-[10px] font-black">L${Math.min(state.config.totalLaps, car.completedLaps + 1)}</span>`;

          const sub = car.respawnTimerSec > 0
            ? 'RESPAWN...'
            : `${kmh} KM/H${car.nitroActive ? ' 🔥' : car.offRoad ? ' 🌿' : ''}`;

          return `
            <div class="flex items-center justify-between gap-1.5 bg-white border-[2px] border-[#111111] rounded-xl px-2 py-1">
              <div class="flex items-center gap-1.5 min-w-0">
                <span class="w-5 h-5 rounded-full bg-[#FFF9EC] border border-[#111111] flex items-center justify-center text-[11px] font-black shrink-0">${car.position}</span>
                <span class="w-3 h-3 rounded-full border border-[#111111] shrink-0" style="background:${escapeHtml(car.color)}"></span>
                <div class="min-w-0 leading-tight">
                  <div class="text-xs font-extrabold text-[#111111] truncate">${escapeHtml(car.name)}</div>
                  <div class="text-[10px] font-bold text-[#59413C]">${sub}</div>
                </div>
              </div>
              ${statusBadge}
            </div>
          `;
        })
        .join('');
    }

    // Countdown / Pop Banner overlay
    if (this.hudBannerEl) {
      if (state.phase === 'countdown') {
        const count = Math.max(1, Math.ceil(state.countdownRemainingSec));
        this.hudBannerEl.classList.remove('hidden');
        this.hudBannerEl.innerHTML = `
          <div class="bg-[#FFD23F] text-[#111111] border-[5px] border-[#111111] shadow-[10px_10px_0px_#111111] rounded-[28px] px-12 py-6 text-center -rotate-2">
            <div class="text-xs font-black uppercase tracking-widest">SIAP-SIAP...</div>
            <div class="font-display text-8xl leading-none mt-1">${count}</div>
          </div>
        `;
      } else if (this.bannerTimer > 0 && this.bannerText) {
        this.hudBannerEl.classList.remove('hidden');
        this.hudBannerEl.innerHTML = `
          <div style="background:${escapeHtml(this.bannerColor)}" class="text-[#111111] border-[4px] border-[#111111] shadow-[8px_8px_0px_#111111] rounded-full px-8 py-3 font-display text-4xl tracking-tight rotate-1">
            ${escapeHtml(this.bannerText)}
          </div>
        `;
      } else {
        this.hudBannerEl.classList.add('hidden');
      }
    }

    // Debug overlay
    if (this.debugEnabled && this.hudDebugEl) {
      const lines = [
        `DEBUG [D] | FPS:${Math.round(this.fpsSmoothed)} | Zoom:${this.camera.zoom.toFixed(2)} | Tick:${state.tick} | Phase:${state.phase}`,
        `Track:${state.track.def.id} (${Math.round(state.track.totalLength)}px) | LowQ:${isLowQualityMode()}`,
        '------------------------------------------------',
        ...sorted.map((c) => {
          const kmh = Math.round(c.speed * state.config.speedToKmhFactor);
          return (
            `#${c.position} ${c.name.slice(0, 6).padEnd(6)} ` +
            `${String(kmh).padStart(3)}kmh L${c.completedLaps} CP${c.lastCheckpointIndex}->${c.nextCheckpointIndex} ` +
            `S:${c.rawInput.steer.toFixed(2)}/${c.smoothedSteer.toFixed(2)} ` +
            `${c.rawInput.brake ? 'B' : '-'}${c.nitroActive ? 'N' : '-'} ` +
            `rb:${c.rubberBandMult.toFixed(2)}${c.offRoad ? ' OFF' : ''}`
          );
        }),
      ];
      this.hudDebugEl.textContent = lines.join('\n');
    }
  }
}
