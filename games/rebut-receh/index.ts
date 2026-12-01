import type {
  GameHostHooks,
  GameMeta,
  GameModule,
  GameResult,
  PlayerInputData,
  PlayerPublic,
} from '@ramean/shared';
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
import { generateMatchSeed } from '../_shared/prng';
import { REBUT_RECEH_CONFIG, type RebutRecehConfig } from './config';
import {
  computeRecehResults,
  createRecehState,
  setRecehPlayerStick,
  stepRecehSimulation,
  type BombEntity,
  type CoinEntity,
  type RecehState,
} from './simulation';

type Phase = 'idle' | 'countdown' | 'playing' | 'finished';

interface FloatingText {
  x: number;
  y: number;
  text: string;
  color: string;
  age: number;
  life: number;
}

export class RebutRecehGame implements GameModule<HTMLElement> {
  readonly meta: GameMeta = {
    id: 'rebut-receh',
    name: 'Rebut Receh',
    tagline: 'Kumpulkan koin terbanyak dalam 45 detik — awas bom!',
    description:
      'Arena datar penuh koin emas dan bom! Kena bom bikin koinmu berhamburan dan bisa direbut lawan. Koin terbanyak menang!',
    minPlayers: 2,
    maxPlayers: 8,
    estimatedSeconds: REBUT_RECEH_CONFIG.matchDurationSec,
    controllerType: 'joystick',
    badge: '🪙 Kumpul Koin',
    accentColor: '#FFD23F',
  };

  private readonly config: RebutRecehConfig;
  private fixedSeed: number | undefined;

  private container: HTMLElement | null = null;
  private canvas: HTMLCanvasElement | null = null;
  private ctx: CanvasRenderingContext2D | null = null;
  private hudTimerEl: HTMLElement | null = null;
  private hudLeaderEl: HTMLElement | null = null;
  private hudBannerEl: HTMLElement | null = null;
  private hudSeedEl: HTMLElement | null = null;
  private hudChipsEl: HTMLElement | null = null;
  private overlayEl: HTMLElement | null = null;

  private hooks: GameHostHooks | null = null;
  private state: RecehState | null = null;
  private phase: Phase = 'idle';
  private phaseElapsed = 0;
  private accumulator = 0;
  private lastBroadcastSecond = -1;
  private shakeIntensity = 0;
  private bannerMessage = 'Ambil koin sebanyak-banyaknya, hindari bom!';
  private bannerTimer = 0;

  private particles: BurstParticle[] = [];
  private popups: FloatingText[] = [];
  private finalResults: GameResult[] = [];

  constructor(fixedSeed?: number, config: RebutRecehConfig = REBUT_RECEH_CONFIG) {
    this.fixedSeed = fixedSeed;
    this.config = config;
  }

  getCurrentSeed(): number | null {
    return this.state?.seed ?? null;
  }

  mount(container: HTMLElement, hooks: GameHostHooks): void {
    this.container = container;
    this.hooks = hooks;
    this.setupDom();
  }

  start(players: PlayerPublic[]): void {
    const seed = this.fixedSeed ?? generateMatchSeed();
    this.state = createRecehState(players, seed, this.config);
    this.phase = 'countdown';
    this.phaseElapsed = 0;
    this.accumulator = 0;
    this.lastBroadcastSecond = this.config.countdownSec;
    this.shakeIntensity = 0;
    this.bannerMessage = 'Ambil koin sebanyak-banyaknya, hindari bom!';
    this.bannerTimer = 0;
    this.particles = [];
    this.popups = [];
    this.finalResults = [];

    this.hooks?.playSfx('countdown');
    this.hooks?.sendFeedback({
      type: 'arena:countdown',
      secondsLeft: this.config.countdownSec,
      gameName: this.meta.name,
      instructions: 'Gerakkan joystick buat rebutan koin (+1 / +3) dan hindari bom!',
    });

    this.updateOverlay();
    this.updateHudDom();
  }

  onInput(playerId: string, data: PlayerInputData): void {
    if (!this.state || this.phase !== 'playing') return;
    if (data.type === 'joystick') {
      setRecehPlayerStick(this.state, playerId, data.x, data.y);
    }
  }

  update(dt: number): void {
    if (!this.state || this.phase === 'idle' || this.phase === 'finished') return;

    if (this.bannerTimer > 0) {
      this.bannerTimer = Math.max(0, this.bannerTimer - dt);
      if (this.bannerTimer === 0 && this.phase === 'playing') {
        this.bannerMessage = this.state.isRush
          ? '⚡ HUJAN RECEH! Koin muncul makin cepat!'
          : 'Koin emas bernilai +3 — awas jangan kena bom!';
        this.updateHudDom();
      }
    }

    if (this.shakeIntensity > 0) {
      this.shakeIntensity = Math.max(0, this.shakeIntensity - dt * 32);
    }

    // Countdown 3..2..1
    if (this.phase === 'countdown') {
      this.phaseElapsed += dt;
      const remaining = Math.ceil(this.config.countdownSec - this.phaseElapsed);
      if (remaining > 0 && remaining !== this.lastBroadcastSecond) {
        this.lastBroadcastSecond = remaining;
        this.hooks?.playSfx('countdown');
        this.hooks?.sendFeedback({
          type: 'arena:countdown',
          secondsLeft: remaining,
          gameName: this.meta.name,
          instructions: 'Gerakkan joystick buat rebutan koin (+1 / +3) dan hindari bom!',
        });
        this.updateOverlay();
      }

      if (this.phaseElapsed >= this.config.countdownSec) {
        this.phase = 'playing';
        this.phaseElapsed = 0;
        this.lastBroadcastSecond = this.config.matchDurationSec;
        this.hooks?.playSfx('go');
        this.updateOverlay();
        this.broadcastArenaState();
      }
      return;
    }

    // Fixed-timestep simulation
    this.accumulator += dt;
    let hudDirty = false;

    while (this.accumulator >= this.config.fixedDt) {
      this.accumulator -= this.config.fixedDt;
      const events = stepRecehSimulation(this.state, this.config.fixedDt);

      if (events.rushStarted) {
        this.bannerMessage = '⚡ HUJAN RECEH! 12 detik terakhir!';
        this.bannerTimer = 3;
        this.hooks?.playSfx('go');
        hudDirty = true;
      }

      for (const pickup of events.pickups) {
        hudDirty = true;
        this.hooks?.playSfx(pickup.golden ? 'correct' : 'pop');
        this.hooks?.sendFeedback(
          { type: 'haptic', pattern: pickup.golden ? [35, 20, 45] : [20] },
          pickup.playerId,
        );
        if (!this.hooks?.isReduceMotion()) {
          spawnBurstParticles(
            this.particles,
            pickup.x,
            pickup.y,
            pickup.golden ? '#FF6B4A' : '#FFD23F',
            pickup.golden ? 12 : 6,
            '#FFF8E7',
          );
        }
        this.popups.push({
          x: pickup.x,
          y: pickup.y - 10,
          text: `+${pickup.value}`,
          color: pickup.golden ? '#FF6B4A' : '#111111',
          age: 0,
          life: 0.75,
        });
      }

      for (const hit of events.bombHits) {
        hudDirty = true;
        const victim = this.state.players.find((p) => p.id === hit.playerId);
        this.hooks?.playSfx('wrong');
        this.hooks?.sendFeedback({ type: 'haptic', pattern: [100, 35, 130] }, hit.playerId);
        this.hooks?.sendFeedback(
          {
            type: 'toast',
            message:
              hit.droppedCount > 0
                ? `💣 Kena bom! -${hit.droppedCount} koin berhamburan!`
                : '💣 Kena bom! Hati-hati!',
          },
          hit.playerId,
        );

        this.bannerMessage =
          hit.droppedCount > 0
            ? `💣 ${victim?.name ?? 'Pemain'} kena bom! ${hit.droppedCount} koin berhamburan!`
            : `💣 ${victim?.name ?? 'Pemain'} kena bom!`;
        this.bannerTimer = 2.2;

        if (!this.hooks?.isReduceMotion()) {
          this.shakeIntensity = Math.min(12, this.shakeIntensity + 9);
          spawnBurstParticles(this.particles, hit.x, hit.y, '#FF6B4A', 16, '#111111');
        }
        if (hit.droppedCount > 0) {
          this.popups.push({
            x: hit.x,
            y: hit.y - 16,
            text: `-${hit.droppedCount} 💣`,
            color: '#BA1A1A',
            age: 0,
            life: 0.95,
          });
        }
      }

      if (this.state.elapsedSec >= this.config.matchDurationSec) {
        this.finishMatch();
        return;
      }
    }

    stepBurstParticles(this.particles, dt);
    this.stepPopups(dt);

    const timeLeft = Math.max(0, Math.ceil(this.config.matchDurationSec - this.state.elapsedSec));
    if (timeLeft !== this.lastBroadcastSecond) {
      this.lastBroadcastSecond = timeLeft;
      if (timeLeft > 0 && timeLeft <= 5) {
        this.hooks?.playSfx('tick');
      }
      hudDirty = true;
      this.broadcastArenaState();
    } else if (hudDirty) {
      this.broadcastArenaState();
    }

    if (hudDirty) {
      this.updateHudDom();
    }
  }

  render(): void {
    if (!this.canvas || !this.ctx || !this.state) return;

    const rect = this.canvas.getBoundingClientRect();
    const dpr = getCanvasRenderScale();
    const targetW = Math.max(1, Math.round(rect.width * dpr));
    const targetH = Math.max(1, Math.round(rect.height * dpr));
    if (this.canvas.width !== targetW || this.canvas.height !== targetH) {
      this.canvas.width = targetW;
      this.canvas.height = targetH;
    }

    const ctx = this.ctx;
    const width = rect.width;
    const height = rect.height;
    if (width <= 0 || height <= 0) return;

    const cfg = this.config;
    const reduceMotion = Boolean(this.hooks?.isReduceMotion());

    ctx.save();
    ctx.scale(dpr, dpr);

    // Outer frame background
    ctx.fillStyle = this.state.isRush ? '#FFD23F' : '#4CC9F0';
    ctx.fillRect(0, 0, width, height);

    // Fit 960x580 flat arena inside canvas with breathing room
    const pad = 16;
    const scale = Math.min((width - pad * 2) / cfg.arenaWidth, (height - pad * 2) / cfg.arenaHeight);
    const offsetX = (width - cfg.arenaWidth * scale) * 0.5;
    const offsetY = (height - cfg.arenaHeight * scale) * 0.5;

    const shakeX =
      this.shakeIntensity > 0 && !reduceMotion
        ? (Math.random() - 0.5) * this.shakeIntensity * 2
        : 0;
    const shakeY =
      this.shakeIntensity > 0 && !reduceMotion
        ? (Math.random() - 0.5) * this.shakeIntensity * 2
        : 0;

    ctx.translate(offsetX + shakeX, offsetY + shakeY);
    ctx.scale(scale, scale);

    // 1. Flat Arena Board with Neo-Brutalist Hard Shadow
    ctx.fillStyle = '#111111';
    drawRoundRectPath(ctx, 10, 12, cfg.arenaWidth, cfg.arenaHeight, 34);
    ctx.fill();

    ctx.fillStyle = '#FFF8E7';
    ctx.strokeStyle = '#111111';
    ctx.lineWidth = 5;
    drawRoundRectPath(ctx, 0, 0, cfg.arenaWidth, cfg.arenaHeight, 34);
    ctx.fill();
    ctx.stroke();

    // Playful inner tile dots (skipped in Low Quality mode)
    if (!isLowQualityMode()) {
      ctx.fillStyle = 'rgba(17, 17, 17, 0.08)';
      for (let gx = 64; gx < cfg.arenaWidth - 40; gx += 64) {
        for (let gy = 64; gy < cfg.arenaHeight - 40; gy += 64) {
          ctx.beginPath();
          ctx.arc(gx, gy, 3, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }

    // Playable boundary dashed guide
    ctx.save();
    ctx.setLineDash([12, 10]);
    ctx.strokeStyle = this.state.isRush
      ? 'rgba(255, 107, 74, 0.45)'
      : 'rgba(17, 17, 17, 0.16)';
    ctx.lineWidth = 3;
    drawRoundRectPath(
      ctx,
      cfg.wallPadding - 8,
      cfg.wallPadding - 8,
      cfg.arenaWidth - (cfg.wallPadding - 8) * 2,
      cfg.arenaHeight - (cfg.wallPadding - 8) * 2,
      22,
    );
    ctx.stroke();
    ctx.restore();

    const nowSec = performance.now() / 1000;

    // 2. Coins
    for (const coin of this.state.coins) {
      this.drawCoin(ctx, coin, nowSec, reduceMotion);
    }

    // 3. Bombs
    for (const bomb of this.state.bombs) {
      this.drawBomb(ctx, bomb, nowSec, reduceMotion);
    }

    // 4. Shared Blob Characters
    for (const player of this.state.players) {
      drawBlobCharacter(ctx, {
        name: player.name,
        color: player.color,
        x: player.x,
        y: player.y,
        radius: cfg.blobRadius,
        fx: player.fx,
        fy: player.fy,
        alive: true,
        hitFlash: player.hitFlashTimer > 0,
        stunned: player.stunTimer > 0,
        invulnerable: player.invulnTimer > 0,
        showDirectionArrow: false,
        badgeText: `🪙${player.coins}`,
      });
    }

    // 5. Burst particles
    drawBurstParticles(ctx, this.particles);

    // 6. Floating score popups
    for (const pop of this.popups) {
      const t = pop.age / pop.life;
      ctx.save();
      ctx.globalAlpha = Math.max(0, 1 - t);
      ctx.font = '900 22px "Lilita One", Nunito, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.lineWidth = 4;
      ctx.strokeStyle = '#FFFFFF';
      ctx.strokeText(pop.text, pop.x, pop.y - t * 34);
      ctx.fillStyle = pop.color;
      ctx.fillText(pop.text, pop.x, pop.y - t * 34);
      ctx.restore();
    }

    ctx.restore();
  }

  end(): void {
    this.phase = 'idle';
    if (this.container) {
      this.container.innerHTML = '';
    }
    this.canvas = null;
    this.ctx = null;
  }

  getResults(): GameResult[] {
    if (this.finalResults.length > 0) return this.finalResults;
    if (!this.state) return [];
    return computeRecehResults(this.state);
  }

  private drawCoin(
    ctx: CanvasRenderingContext2D,
    coin: CoinEntity,
    nowSec: number,
    reduceMotion: boolean,
  ): void {
    const bob = reduceMotion ? 0 : Math.sin(nowSec * 5 + coin.id) * 2.5;
    const popScale = Math.min(1, 0.4 + coin.age * 4);
    const r = coin.radius * popScale;

    ctx.save();
    ctx.translate(coin.x, coin.y + bob);

    // Hard shadow
    ctx.beginPath();
    ctx.arc(3, 4 - bob * 0.5, r, 0, Math.PI * 2);
    ctx.fillStyle = '#111111';
    ctx.fill();

    // Coin body
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fillStyle = coin.golden ? '#FF6B4A' : '#FFD23F';
    ctx.fill();
    ctx.strokeStyle = '#111111';
    ctx.lineWidth = 3;
    ctx.stroke();

    // Inner coin ring
    ctx.beginPath();
    ctx.arc(0, 0, Math.max(4, r - 4.5), 0, Math.PI * 2);
    ctx.fillStyle = coin.golden ? '#FFD23F' : '#FFE885';
    ctx.fill();

    // Value label
    ctx.fillStyle = '#111111';
    ctx.font = coin.golden
      ? '900 14px "Lilita One", Nunito, sans-serif'
      : '900 12px "Lilita One", Nunito, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(coin.golden ? '+3' : '★', 0, 1);

    ctx.restore();
  }

  private drawBomb(
    ctx: CanvasRenderingContext2D,
    bomb: BombEntity,
    nowSec: number,
    reduceMotion: boolean,
  ): void {
    const remaining = bomb.lifetime - bomb.age;
    const blinking = remaining <= this.config.bombBlinkWarningSec;
    const pulse = reduceMotion
      ? 1
      : 1 + Math.sin(nowSec * (blinking ? 18 : 6) + bomb.id) * (blinking ? 0.09 : 0.04);
    const r = bomb.radius * pulse;

    ctx.save();
    ctx.translate(bomb.x, bomb.y);

    // Subtle danger aura
    ctx.beginPath();
    ctx.arc(0, 0, r + 6, 0, Math.PI * 2);
    ctx.fillStyle = blinking ? 'rgba(255, 107, 74, 0.35)' : 'rgba(255, 107, 74, 0.18)';
    ctx.fill();

    // Hard offset shadow
    ctx.beginPath();
    ctx.arc(3, 5, r, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(17, 17, 17, 0.45)';
    ctx.fill();

    // Bomb sphere
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fillStyle = blinking && Math.floor(nowSec * 12) % 2 === 0 ? '#FF6B4A' : '#1E1C12';
    ctx.fill();
    ctx.strokeStyle = '#111111';
    ctx.lineWidth = 3;
    ctx.stroke();

    // Fuse stem
    ctx.beginPath();
    ctx.moveTo(4, -r + 2);
    ctx.quadraticCurveTo(10, -r - 9, 16, -r - 6);
    ctx.strokeStyle = '#111111';
    ctx.lineWidth = 3.5;
    ctx.lineCap = 'round';
    ctx.stroke();

    // Lit spark
    ctx.beginPath();
    ctx.arc(17, -r - 6, blinking ? 6 : 4.5, 0, Math.PI * 2);
    ctx.fillStyle = Math.floor(nowSec * 14) % 2 === 0 ? '#FFD23F' : '#FF6B4A';
    ctx.fill();
    ctx.strokeStyle = '#111111';
    ctx.lineWidth = 1.8;
    ctx.stroke();

    // Warning X emblem on bomb
    ctx.fillStyle = '#FFFFFF';
    ctx.font = '900 14px "Lilita One", Nunito, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('!', 0, 1);

    ctx.restore();
  }

  private stepPopups(dt: number): void {
    for (let i = this.popups.length - 1; i >= 0; i -= 1) {
      const pop = this.popups[i]!;
      pop.age += dt;
      if (pop.age >= pop.life) {
        this.popups.splice(i, 1);
      }
    }
  }

  private broadcastArenaState(): void {
    if (!this.state || !this.hooks) return;
    const standings = computeRecehResults(this.state);
    const rankById = new Map(standings.map((r) => [r.playerId, r.rank]));
    const timeLeftSec = Math.max(0, this.config.matchDurationSec - this.state.elapsedSec);

    for (const player of this.state.players) {
      this.hooks.sendFeedback(
        {
          type: 'arena:state',
          phase: 'playing',
          alive: true,
          aliveCount: this.state.players.length,
          totalPlayers: this.state.players.length,
          timeLeftSec,
          arenaScalePct: 100,
          pushCooldownMs: 0,
          pushCooldownTotalMs: 0,
          knockouts: 0,
          coins: player.coins,
          rank: rankById.get(player.id) ?? standings.length,
          isRush: this.state.isRush,
          stunned: player.stunTimer > 0,
        },
        player.id,
      );
    }
  }

  private finishMatch(): void {
    if (!this.state || this.phase === 'finished') return;
    this.phase = 'finished';
    this.finalResults = computeRecehResults(this.state);
    this.hooks?.onGameComplete(this.finalResults);
  }

  private setupDom(): void {
    if (!this.container) return;
    this.container.innerHTML = `
      <div class="flex-1 flex flex-col gap-3 min-h-[540px]">
        <!-- Top HUD -->
        <div class="bg-white border-[4px] border-ink rounded-[22px] px-4 py-3 shadow-brutal-lg flex flex-wrap items-center justify-between gap-3">
          <div class="flex items-center gap-2.5 flex-wrap">
            <span class="brutal-pill bg-yellow text-ink px-3.5 py-1 font-display text-lg">
              🪙 REBUT RECEH
            </span>
            <span data-hud-leader class="brutal-pill bg-sky text-ink px-3.5 py-1 text-sm sm:text-base">
              👑 Belum ada pemimpin
            </span>
            <span data-hud-seed class="hidden xl:inline-flex items-center px-2.5 py-0.5 rounded-full bg-cream-dim border-[2px] border-ink text-xs font-extrabold text-muted">
              Seed #—
            </span>
          </div>

          <div data-hud-banner class="font-extrabold text-sm sm:text-lg text-ink text-center flex-1 min-w-[200px] truncate">
            Ambil koin sebanyak-banyaknya, hindari bom!
          </div>

          <span data-hud-timer class="font-display text-3xl sm:text-4xl px-4 py-1 rounded-2xl border-[3px] border-ink shadow-brutal-xs bg-cream text-ink">
            ⏱ ${this.config.matchDurationSec}d
          </span>
        </div>

        <!-- Canvas Arena -->
        <div class="relative flex-1 min-h-[400px] rounded-[28px] border-[4px] border-ink shadow-brutal-xl overflow-hidden bg-sky">
          <canvas data-receh-canvas class="w-full h-full block"></canvas>
          <div data-receh-overlay class="absolute inset-0 flex items-center justify-center p-6 bg-ink/45"></div>
        </div>

        <!-- Bottom Live Coin Standings -->
        <div data-hud-chips class="flex flex-wrap items-center justify-center gap-2.5"></div>
      </div>
    `;

    this.canvas = this.container.querySelector('[data-receh-canvas]');
    this.ctx = this.canvas?.getContext('2d') ?? null;
    this.hudTimerEl = this.container.querySelector('[data-hud-timer]');
    this.hudLeaderEl = this.container.querySelector('[data-hud-leader]');
    this.hudBannerEl = this.container.querySelector('[data-hud-banner]');
    this.hudSeedEl = this.container.querySelector('[data-hud-seed]');
    this.hudChipsEl = this.container.querySelector('[data-hud-chips]');
    this.overlayEl = this.container.querySelector('[data-receh-overlay]');
  }

  private updateOverlay(): void {
    if (!this.overlayEl) return;

    if (this.phase === 'countdown') {
      const secs = Math.max(1, Math.ceil(this.config.countdownSec - this.phaseElapsed));
      this.overlayEl.classList.remove('hidden');
      this.overlayEl.innerHTML = `
        <div class="bg-white border-[4px] border-ink rounded-[30px] shadow-brutal-modal p-8 max-w-xl w-full text-center space-y-5">
          <span class="brutal-pill bg-yellow text-ink px-4 py-1 text-sm">
            🪙 REBUT RECEH · ${this.config.matchDurationSec} DETIK
          </span>
          <h2 class="font-display text-4xl sm:text-5xl text-ink">Siap Rebutan Koin!</h2>
          <p class="text-lg sm:text-xl font-extrabold text-muted leading-snug">
            Gerak pakai <strong>joystick di HP</strong>. Koin biasa <strong>+1</strong>, koin emas <strong>+3</strong>. Awas <strong>bom</strong> bikin koinmu berhamburan!
          </p>
          <div class="w-32 h-32 mx-auto rounded-full bg-coral text-white border-[4px] border-ink shadow-brutal-lg flex items-center justify-center font-display text-7xl">
            ${secs}
          </div>
        </div>
      `;
    } else {
      this.overlayEl.classList.add('hidden');
      this.overlayEl.innerHTML = '';
    }
  }

  private updateHudDom(): void {
    if (!this.state) return;

    const standings = computeRecehResults(this.state);
    const leader = standings[0];
    const timeLeft = Math.max(0, Math.ceil(this.config.matchDurationSec - this.state.elapsedSec));

    if (this.hudLeaderEl) {
      this.hudLeaderEl.textContent =
        leader && leader.score > 0
          ? `👑 ${leader.name} · 🪙 ${leader.score}`
          : '👑 Rebut koin pertama!';
    }
    if (this.hudSeedEl) {
      this.hudSeedEl.textContent = `Seed #${this.state.seed}`;
    }
    if (this.hudTimerEl) {
      this.hudTimerEl.textContent = `⏱ ${timeLeft}d`;
      this.hudTimerEl.className = `font-display text-3xl sm:text-4xl px-4 py-1 rounded-2xl border-[3px] border-ink shadow-brutal-xs ${
        timeLeft <= this.config.rushLastSec ? 'bg-coral text-white' : 'bg-cream text-ink'
      }`;
    }
    if (this.hudBannerEl) {
      this.hudBannerEl.textContent = this.bannerMessage;
    }
    if (this.hudChipsEl) {
      this.hudChipsEl.innerHTML = standings
        .map(
          (r) => `
            <div class="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full border-[2.5px] border-ink shadow-brutal-xs font-extrabold text-sm sm:text-base ${
              r.rank === 1 && r.score > 0 ? 'bg-yellow text-ink' : 'bg-white text-ink'
            }">
              <span class="font-display text-coral">#${r.rank}</span>
              <span class="w-3.5 h-3.5 rounded-full border-[1.5px] border-ink" style="background-color: ${r.color};"></span>
              <span>${escapeHtml(r.name)}</span>
              <span class="font-display text-base">🪙 ${r.score}</span>
            </div>
          `,
        )
        .join('');
    }
  }
}

const rebutReceh = new RebutRecehGame();
export default rebutReceh;
