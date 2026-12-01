import type {
  GameHostHooks,
  GameMeta,
  GameModule,
  GameResult,
  PlayerInputData,
  PlayerPublic,
} from '@ramean/shared';
import {
  ARENA_MIN_RADIUS,
  ARENA_START_RADIUS,
  BLOB_RADIUS,
  FIXED_DT,
  MATCH_DURATION_SEC,
  PUSH_COOLDOWN_SEC,
  PUSH_HALF_ANGLE_RAD,
  PUSH_RANGE,
  computeArenaResults,
  createArenaState,
  getAliveCount,
  setPlayerStick,
  stepArenaPhysics,
  triggerPlayerPush,
  type ArenaState,
  type ShockwaveFx,
} from './physics';

type Phase = 'idle' | 'countdown' | 'playing' | 'ko-followthrough' | 'replay' | 'finished';

const COUNTDOWN_SECONDS = 3;
const KO_FOLLOWTHROUGH_SEC = 0.55;
const REPLAY_BUFFER_MAX_FRAMES = 165; // ~2.75s at 60Hz
const REPLAY_SPEED = 0.35;
const REPLAY_MAX_DURATION_SEC = 4.2;

interface ReplayBlobFrame {
  id: string;
  name: string;
  color: string;
  x: number;
  y: number;
  fx: number;
  fy: number;
  alive: boolean;
  fallProgress: number;
  pushing: boolean;
  hitFlash: boolean;
}

interface ReplayFrame {
  arenaRadius: number;
  blobs: ReplayBlobFrame[];
  shockwaves: ShockwaveFx[];
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  age: number;
  life: number;
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export class DorongDoronganGame implements GameModule<HTMLElement> {
  readonly meta: GameMeta = {
    id: 'dorong-dorongan',
    name: 'Dorong-dorongan',
    tagline: 'Arena bulat menyusut — yang terakhir bertahan menang!',
    description:
      'Gerak pakai joystick, pencet DORONG pas nempel lawan biar terpental keluar pulau sebelum waktu 90 detik habis!',
    minPlayers: 2,
    maxPlayers: 8,
    estimatedSeconds: MATCH_DURATION_SEC,
    controllerType: 'joystick+button',
    badge: '💥 Ribut di Arena',
    accentColor: '#FF6B4A',
  };

  private container: HTMLElement | null = null;
  private canvas: HTMLCanvasElement | null = null;
  private ctx: CanvasRenderingContext2D | null = null;
  private hudTimerEl: HTMLElement | null = null;
  private hudAliveEl: HTMLElement | null = null;
  private hudBannerEl: HTMLElement | null = null;
  private hudChipsEl: HTMLElement | null = null;
  private overlayEl: HTMLElement | null = null;

  private hooks: GameHostHooks | null = null;
  private state: ArenaState | null = null;
  private phase: Phase = 'idle';
  private phaseElapsed = 0;
  private accumulator = 0;
  private lastBroadcastSecond = -1;
  private hitstopTimer = 0;
  private shakeIntensity = 0;

  private particles: Particle[] = [];
  private replayBuffer: ReplayFrame[] = [];
  private replayCursor = 0;
  private replayElapsed = 0;
  private koFocus = { x: 0, y: 0 };
  private bannerMessage = 'Dorong lawan sampai keluar pulau!';
  private bannerTimer = 0;
  private finalResults: GameResult[] = [];

  mount(container: HTMLElement, hooks: GameHostHooks): void {
    this.container = container;
    this.hooks = hooks;
    this.setupDom();
  }

  start(players: PlayerPublic[]): void {
    this.state = createArenaState(players);
    this.phase = 'countdown';
    this.phaseElapsed = 0;
    this.accumulator = 0;
    this.lastBroadcastSecond = COUNTDOWN_SECONDS;
    this.hitstopTimer = 0;
    this.shakeIntensity = 0;
    this.particles = [];
    this.replayBuffer = [];
    this.replayCursor = 0;
    this.replayElapsed = 0;
    this.koFocus = { x: 0, y: 0 };
    this.bannerMessage = 'Dorong lawan keluar pulau sebelum menyusut!';
    this.bannerTimer = 0;
    this.finalResults = [];

    this.hooks?.playSfx('countdown');
    this.hooks?.sendFeedback({
      type: 'arena:countdown',
      secondsLeft: COUNTDOWN_SECONDS,
      gameName: this.meta.name,
      instructions: 'Gerak pakai stik kiri, pencet DORONG pas nempel lawan!',
    });

    this.updateOverlay();
    this.updateHudDom();
  }

  onInput(playerId: string, data: PlayerInputData): void {
    if (!this.state || this.phase !== 'playing') return;

    if (data.type === 'joystick') {
      setPlayerStick(this.state, playerId, data.x, data.y);
      return;
    }

    if (data.type === 'button' && (data.buttonId === 'push' || data.buttonId === 'action') && data.pressed) {
      const result = triggerPlayerPush(this.state, playerId);
      if (!result.triggered) return;

      this.hooks?.playSfx(result.hits.length > 0 ? 'buzz' : 'pop');

      if (result.hits.length > 0) {
        this.hitstopTimer = 0.04;
        if (!this.hooks?.isReduceMotion()) {
          this.shakeIntensity = Math.min(12, this.shakeIntensity + 7);
        }

        const pusher = this.state.blobs.find((b) => b.id === playerId);
        for (const hit of result.hits) {
          this.spawnParticles(hit.x, hit.y, pusher?.color ?? '#FFD23F', 10);
          this.hooks?.sendFeedback({ type: 'haptic', pattern: [70, 30, 90] }, hit.targetId);
          this.hooks?.sendFeedback(
            { type: 'toast', message: `💥 Kena dorong ${pusher?.name ?? 'lawan'}!` },
            hit.targetId,
          );
        }

        this.hooks?.sendFeedback(
          { type: 'toast', message: '🔥 Dorongan kena telak!' },
          playerId,
        );
      }

      this.broadcastArenaState();
    }
  }

  update(dt: number): void {
    if (!this.state || this.phase === 'idle' || this.phase === 'finished') return;

    if (this.bannerTimer > 0) {
      this.bannerTimer = Math.max(0, this.bannerTimer - dt);
      if (this.bannerTimer === 0 && this.phase === 'playing') {
        this.bannerMessage = 'Awas tepi pulau makin menyusut!';
        this.updateHudDom();
      }
    }

    if (this.shakeIntensity > 0) {
      this.shakeIntensity = Math.max(0, this.shakeIntensity - dt * 32);
    }

    // Countdown phase (3..2..1)
    if (this.phase === 'countdown') {
      this.phaseElapsed += dt;
      const remaining = Math.ceil(COUNTDOWN_SECONDS - this.phaseElapsed);
      if (remaining > 0 && remaining !== this.lastBroadcastSecond) {
        this.lastBroadcastSecond = remaining;
        this.hooks?.playSfx('countdown');
        this.hooks?.sendFeedback({
          type: 'arena:countdown',
          secondsLeft: remaining,
          gameName: this.meta.name,
          instructions: 'Gerak pakai stik kiri, pencet DORONG pas nempel lawan!',
        });
        this.updateOverlay();
      }

      if (this.phaseElapsed >= COUNTDOWN_SECONDS) {
        this.phase = 'playing';
        this.phaseElapsed = 0;
        this.lastBroadcastSecond = MATCH_DURATION_SEC;
        this.hooks?.playSfx('go');
        this.updateOverlay();
        this.broadcastArenaState();
      }
      return;
    }

    // Slow-motion KO replay phase
    if (this.phase === 'replay') {
      this.replayElapsed += dt;
      this.replayCursor += REPLAY_SPEED * (dt / FIXED_DT);

      if (
        this.replayCursor >= this.replayBuffer.length - 1 ||
        this.replayElapsed >= REPLAY_MAX_DURATION_SEC
      ) {
        this.finishMatch();
      }
      return;
    }

    // Brief hitstop freeze-frame on big push impacts
    if (this.hitstopTimer > 0) {
      this.hitstopTimer = Math.max(0, this.hitstopTimer - dt);
      return;
    }

    // Fixed-timestep 60Hz simulation loop
    this.accumulator += dt;
    while (this.accumulator >= FIXED_DT) {
      this.accumulator -= FIXED_DT;
      this.stepSimulationFrame();
      if (this.phase !== 'playing' && this.phase !== 'ko-followthrough') {
        break;
      }
    }

    this.stepParticles(dt);

    // 1Hz timer/HUD sync to phones & host strip
    if (this.phase === 'playing') {
      const timeLeft = Math.max(0, Math.ceil(MATCH_DURATION_SEC - this.state.elapsedSec));
      if (timeLeft !== this.lastBroadcastSecond) {
        this.lastBroadcastSecond = timeLeft;
        if (timeLeft > 0 && timeLeft <= 10) {
          this.hooks?.playSfx('tick');
        }
        this.updateHudDom();
        this.broadcastArenaState();
      }
    }
  }

  render(): void {
    if (!this.canvas || !this.ctx || !this.state) return;

    // Resize backing buffer cleanly for sharp HiDPI rendering
    const rect = this.canvas.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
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

    ctx.save();
    ctx.scale(dpr, dpr);

    const frame = this.getRenderFrame();
    const minDim = Math.min(width, height);
    const baseScale = (minDim * 0.44) / ARENA_START_RADIUS;

    // Camera zoom on KO point during slow-mo replay (skipped when Reduce Motion is enabled)
    const isReplay = this.phase === 'replay';
    const zoom = isReplay && !this.hooks?.isReduceMotion() ? 1.24 : 1;
    const scale = baseScale * zoom;

    const shakeX =
      this.shakeIntensity > 0 && !this.hooks?.isReduceMotion()
        ? (Math.random() - 0.5) * this.shakeIntensity * 2
        : 0;
    const shakeY =
      this.shakeIntensity > 0 && !this.hooks?.isReduceMotion()
        ? (Math.random() - 0.5) * this.shakeIntensity * 2
        : 0;

    const centerX =
      width * 0.5 - (isReplay && zoom > 1 ? this.koFocus.x * scale * 0.35 : 0) + shakeX;
    const centerY =
      height * 0.5 - (isReplay && zoom > 1 ? this.koFocus.y * scale * 0.35 : 0) + shakeY;

    // 1. Out-of-bounds coral lava sea background
    ctx.fillStyle = '#FF6B4A';
    ctx.fillRect(0, 0, width, height);

    // Subtle playful wave rings in the outer hazard zone
    ctx.strokeStyle = 'rgba(17, 17, 17, 0.14)';
    ctx.lineWidth = 3;
    const pulse = (performance.now() * 0.025) % 42;
    for (let ring = 1; ring <= 4; ring += 1) {
      ctx.beginPath();
      ctx.arc(
        centerX,
        centerY,
        (frame.arenaRadius + ring * 42 + (this.hooks?.isReduceMotion() ? 0 : pulse)) * scale,
        0,
        Math.PI * 2,
      );
      ctx.stroke();
    }

    ctx.save();
    ctx.translate(centerX, centerY);
    ctx.scale(scale, scale);

    // 2. Hard neo-brutalist offset shadow beneath island
    ctx.beginPath();
    ctx.arc(10, 14, frame.arenaRadius, 0, Math.PI * 2);
    ctx.fillStyle = '#111111';
    ctx.fill();

    // 3. Shrinking danger rim (yellow outer band)
    ctx.beginPath();
    ctx.arc(0, 0, frame.arenaRadius, 0, Math.PI * 2);
    ctx.fillStyle = '#FFD23F';
    ctx.fill();

    // 4. Safe cream island surface
    const innerSafeRadius = Math.max(24, frame.arenaRadius - 18);
    ctx.beginPath();
    ctx.arc(0, 0, innerSafeRadius, 0, Math.PI * 2);
    ctx.fillStyle = '#FFF8E7';
    ctx.fill();

    // Sumo center ring markings
    ctx.strokeStyle = 'rgba(17, 17, 17, 0.15)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(0, 0, innerSafeRadius * 0.52, 0, Math.PI * 2);
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(0, 0, 12, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(17, 17, 17, 0.12)';
    ctx.fill();

    // Outer island 4px ink border
    ctx.beginPath();
    ctx.arc(0, 0, frame.arenaRadius, 0, Math.PI * 2);
    ctx.strokeStyle = '#111111';
    ctx.lineWidth = 5;
    ctx.stroke();

    // 5. Push shockwave cones
    for (const fx of frame.shockwaves) {
      const t = Math.min(1, fx.age / fx.duration);
      const radius = BLOB_RADIUS + PUSH_RANGE * (0.35 + 0.75 * t);
      const facingAngle = Math.atan2(fx.fy, fx.fx);
      ctx.save();
      ctx.globalAlpha = 1 - t;
      ctx.beginPath();
      ctx.arc(
        fx.x,
        fx.y,
        radius,
        facingAngle - PUSH_HALF_ANGLE_RAD,
        facingAngle + PUSH_HALF_ANGLE_RAD,
      );
      ctx.strokeStyle = '#111111';
      ctx.lineWidth = 10 * (1 - t * 0.5);
      ctx.lineCap = 'round';
      ctx.stroke();

      ctx.strokeStyle = '#FFD23F';
      ctx.lineWidth = 5 * (1 - t * 0.5);
      ctx.stroke();
      ctx.restore();
    }

    // 6. Blobs (draw falling blobs underneath alive blobs)
    const orderedBlobs = [...frame.blobs].sort((a, b) => Number(a.alive) - Number(b.alive));
    for (const blob of orderedBlobs) {
      if (!blob.alive && blob.fallProgress >= 1) continue;
      this.drawBlob(ctx, blob);
    }

    // 7. Impact particles (only in live play)
    if (!isReplay) {
      for (const p of this.particles) {
        const alpha = Math.max(0, 1 - p.age / p.life);
        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.fillStyle = p.color;
        ctx.strokeStyle = '#111111';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }
    }

    ctx.restore();

    // 8. Slow-Motion Replay Overlay Badge
    if (isReplay) {
      ctx.save();
      // Subtle dark frame border
      ctx.strokeStyle = '#FFD23F';
      ctx.lineWidth = 10;
      ctx.strokeRect(5, 5, width - 10, height - 10);

      const pillW = 290;
      const pillH = 46;
      const pillX = 20;
      const pillY = 20;

      // Hard shadow
      ctx.fillStyle = '#111111';
      this.roundRect(ctx, pillX + 4, pillY + 4, pillW, pillH, 23);
      ctx.fill();

      // Yellow pill
      ctx.fillStyle = '#FFD23F';
      ctx.strokeStyle = '#111111';
      ctx.lineWidth = 3.5;
      this.roundRect(ctx, pillX, pillY, pillW, pillH, 23);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#111111';
      ctx.font = '900 20px "Lilita One", Nunito, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('🎬 REPLAY KO · SLOW-MO 0.35x', pillX + pillW / 2, pillY + pillH / 2 + 1);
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
    if (this.finalResults.length > 0) {
      return this.finalResults;
    }
    if (!this.state) return [];
    return computeArenaResults(this.state);
  }

  private stepSimulationFrame(): void {
    if (!this.state) return;

    const events = stepArenaPhysics(this.state, FIXED_DT);
    this.recordReplayFrame();

    if (events.eliminations.length > 0) {
      for (const elim of events.eliminations) {
        const victim = this.state.blobs.find((b) => b.id === elim.playerId);
        const killer = elim.killerId
          ? this.state.blobs.find((b) => b.id === elim.killerId)
          : null;

        this.spawnParticles(elim.x, elim.y, victim?.color ?? '#FF6B4A', 16);
        this.hooks?.playSfx('wrong');
        this.hooks?.sendFeedback({ type: 'haptic', pattern: [120, 40, 180] }, elim.playerId);

        if (killer) {
          this.bannerMessage = `💥 ${killer.name} menjatuhkan ${victim?.name ?? 'lawan'}!`;
          this.hooks?.sendFeedback(
            { type: 'toast', message: `🏆 KO! Kamu menjatuhkan ${victim?.name ?? 'lawan'}!` },
            killer.id,
          );
        } else {
          this.bannerMessage = `🌊 ${victim?.name ?? 'Pemain'} jatuh dari pulau!`;
        }
        this.bannerTimer = 2.6;
        this.koFocus = { x: elim.x, y: elim.y };
      }

      if (!this.hooks?.isReduceMotion()) {
        this.shakeIntensity = 12;
      }
      this.updateHudDom();
      this.broadcastArenaState();
    }

    const aliveCount = getAliveCount(this.state);

    if (this.phase === 'playing') {
      if (aliveCount <= 1) {
        this.phase = 'ko-followthrough';
        this.phaseElapsed = 0;
        return;
      }

      if (this.state.elapsedSec >= MATCH_DURATION_SEC) {
        // Time expired with >1 survivors: skip KO replay and show final rankings
        this.finishMatch();
      }
      return;
    }

    if (this.phase === 'ko-followthrough') {
      this.phaseElapsed += FIXED_DT;
      if (this.phaseElapsed >= KO_FOLLOWTHROUGH_SEC) {
        if (this.replayBuffer.length >= 10) {
          this.phase = 'replay';
          this.replayCursor = Math.max(0, this.replayBuffer.length - 120);
          this.replayElapsed = 0;
          this.bannerMessage = '🎬 Tayangan ulang eliminasi terakhir!';
          this.hooks?.playSfx('go');
          this.updateHudDom();
          this.broadcastArenaState();
        } else {
          this.finishMatch();
        }
      }
    }
  }

  private recordReplayFrame(): void {
    if (!this.state) return;
    this.replayBuffer.push({
      arenaRadius: this.state.arenaRadius,
      blobs: this.state.blobs.map((b) => ({
        id: b.id,
        name: b.name,
        color: b.color,
        x: b.x,
        y: b.y,
        fx: b.fx,
        fy: b.fy,
        alive: b.alive,
        fallProgress: b.fallProgress,
        pushing: b.pushActiveTimer > 0,
        hitFlash: b.hitFlashTimer > 0,
      })),
      shockwaves: this.state.shockwaves.map((s) => ({ ...s })),
    });

    if (this.replayBuffer.length > REPLAY_BUFFER_MAX_FRAMES) {
      this.replayBuffer.shift();
    }
  }

  private getRenderFrame(): ReplayFrame {
    if (this.phase === 'replay' && this.replayBuffer.length > 0) {
      const idx = Math.min(
        this.replayBuffer.length - 1,
        Math.max(0, Math.floor(this.replayCursor)),
      );
      return this.replayBuffer[idx]!;
    }

    const s = this.state!;
    return {
      arenaRadius: s.arenaRadius,
      blobs: s.blobs.map((b) => ({
        id: b.id,
        name: b.name,
        color: b.color,
        x: b.x,
        y: b.y,
        fx: b.fx,
        fy: b.fy,
        alive: b.alive,
        fallProgress: b.fallProgress,
        pushing: b.pushActiveTimer > 0,
        hitFlash: b.hitFlashTimer > 0,
      })),
      shockwaves: s.shockwaves,
    };
  }

  private drawBlob(ctx: CanvasRenderingContext2D, blob: ReplayBlobFrame): void {
    const scale = blob.alive
      ? blob.pushing
        ? 1.14
        : 1
      : Math.max(0.15, 1 - blob.fallProgress * 0.85);
    const radius = BLOB_RADIUS * scale;

    ctx.save();
    ctx.translate(blob.x, blob.y);
    if (!blob.alive) {
      ctx.globalAlpha = Math.max(0, 1 - blob.fallProgress);
    }

    // Offset hard shadow on island surface
    if (blob.alive) {
      ctx.beginPath();
      ctx.arc(4, 6, radius, 0, Math.PI * 2);
      ctx.fillStyle = '#111111';
      ctx.fill();
    }

    // Directional nose indicator (shows push direction clearly)
    if (blob.alive) {
      const tipX = blob.fx * (radius + 9);
      const tipY = blob.fy * (radius + 9);
      const perpX = -blob.fy * 8;
      const perpY = blob.fx * 8;
      ctx.beginPath();
      ctx.moveTo(tipX, tipY);
      ctx.lineTo(blob.fx * (radius - 2) + perpX, blob.fy * (radius - 2) + perpY);
      ctx.lineTo(blob.fx * (radius - 2) - perpX, blob.fy * (radius - 2) - perpY);
      ctx.closePath();
      ctx.fillStyle = blob.pushing ? '#FFD23F' : '#111111';
      ctx.strokeStyle = '#111111';
      ctx.lineWidth = 2.5;
      ctx.fill();
      ctx.stroke();
    }

    // Main colored blob circle
    ctx.beginPath();
    ctx.arc(0, 0, radius, 0, Math.PI * 2);
    ctx.fillStyle = blob.hitFlash ? '#FFFFFF' : blob.color;
    ctx.fill();
    ctx.strokeStyle = '#111111';
    ctx.lineWidth = 3.5;
    ctx.stroke();

    // Expressive eyes shifted toward facing direction
    const eyeShiftX = blob.fx * 5 * scale;
    const eyeShiftY = blob.fy * 5 * scale;
    const eyeSep = 7.5 * scale;

    ctx.fillStyle = '#111111';
    if (blob.hitFlash || !blob.alive) {
      // Surprised O mouth & wide eyes
      ctx.beginPath();
      ctx.arc(eyeShiftX - eyeSep, eyeShiftY - 3 * scale, 3.6 * scale, 0, Math.PI * 2);
      ctx.arc(eyeShiftX + eyeSep, eyeShiftY - 3 * scale, 3.6 * scale, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(eyeShiftX, eyeShiftY + 7 * scale, 4.5 * scale, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.beginPath();
      ctx.arc(eyeShiftX - eyeSep, eyeShiftY - 3 * scale, 3.2 * scale, 0, Math.PI * 2);
      ctx.arc(eyeShiftX + eyeSep, eyeShiftY - 3 * scale, 3.2 * scale, 0, Math.PI * 2);
      ctx.fill();

      // Determined smile / smirk
      ctx.beginPath();
      ctx.arc(eyeShiftX, eyeShiftY + 4 * scale, 5.5 * scale, 0.15 * Math.PI, 0.85 * Math.PI);
      ctx.strokeStyle = '#111111';
      ctx.lineWidth = 2.8 * scale;
      ctx.lineCap = 'round';
      ctx.stroke();
    }

    // Crisp player name badge below blob
    if (blob.alive) {
      ctx.font = '900 14px Nunito, sans-serif';
      const textW = ctx.measureText(blob.name).width;
      const badgeW = textW + 14;
      const badgeH = 22;
      const badgeY = radius + 8;

      ctx.fillStyle = '#FFFFFF';
      ctx.strokeStyle = '#111111';
      ctx.lineWidth = 2.2;
      this.roundRect(ctx, -badgeW / 2, badgeY, badgeW, badgeH, 11);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#111111';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(blob.name, 0, badgeY + badgeH / 2 + 0.5);
    }

    ctx.restore();
  }

  private roundRect(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    w: number,
    h: number,
    r: number,
  ): void {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  private spawnParticles(x: number, y: number, color: string, count: number): void {
    if (this.hooks?.isReduceMotion()) return;
    for (let i = 0; i < count; i += 1) {
      const angle = (i / count) * Math.PI * 2 + Math.random() * 0.5;
      const speed = 90 + Math.random() * 220;
      this.particles.push({
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        size: 4 + Math.random() * 4,
        color: i % 2 === 0 ? color : '#FFD23F',
        age: 0,
        life: 0.35 + Math.random() * 0.25,
      });
    }
  }

  private stepParticles(dt: number): void {
    for (let i = this.particles.length - 1; i >= 0; i -= 1) {
      const p = this.particles[i]!;
      p.age += dt;
      if (p.age >= p.life) {
        this.particles.splice(i, 1);
        continue;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= 0.92;
      p.vy *= 0.92;
    }
  }

  private broadcastArenaState(): void {
    if (!this.state || !this.hooks) return;
    const aliveCount = getAliveCount(this.state);
    const timeLeftSec = Math.max(0, MATCH_DURATION_SEC - this.state.elapsedSec);
    const scalePct = Math.round(
      ((this.state.arenaRadius - ARENA_MIN_RADIUS) /
        (ARENA_START_RADIUS - ARENA_MIN_RADIUS)) *
        100,
    );
    const phase = this.phase === 'replay' ? 'replay' : 'playing';

    for (const blob of this.state.blobs) {
      this.hooks.sendFeedback(
        {
          type: 'arena:state',
          phase,
          alive: blob.alive,
          aliveCount,
          totalPlayers: this.state.blobs.length,
          timeLeftSec,
          arenaScalePct: Math.max(0, Math.min(100, scalePct)),
          pushCooldownMs: Math.round(blob.pushCooldown * 1000),
          pushCooldownTotalMs: Math.round(PUSH_COOLDOWN_SEC * 1000),
          knockouts: blob.knockouts,
        },
        blob.id,
      );
    }
  }

  private finishMatch(): void {
    if (!this.state || this.phase === 'finished') return;
    this.phase = 'finished';
    this.finalResults = computeArenaResults(this.state);
    this.hooks?.onGameComplete(this.finalResults);
  }

  private setupDom(): void {
    if (!this.container) return;
    this.container.innerHTML = `
      <div class="flex-1 flex flex-col gap-3 min-h-[540px]">
        <!-- Top Arena HUD -->
        <div class="bg-white border-[4px] border-ink rounded-[22px] px-4 py-3 shadow-brutal-lg flex flex-wrap items-center justify-between gap-3">
          <div class="flex items-center gap-2.5 flex-wrap">
            <span class="brutal-pill bg-coral text-white px-3.5 py-1 font-display text-lg">
              💥 DORONG-DORONGAN
            </span>
            <span data-hud-alive class="brutal-pill bg-yellow text-ink px-3.5 py-1 text-sm sm:text-base">
              👥 0/0 Bertahan
            </span>
          </div>

          <div data-hud-banner class="font-extrabold text-sm sm:text-lg text-ink text-center flex-1 min-w-[200px] truncate">
            Dorong lawan keluar pulau sebelum menyusut!
          </div>

          <span data-hud-timer class="font-display text-3xl sm:text-4xl px-4 py-1 rounded-2xl border-[3px] border-ink shadow-brutal-xs bg-cream text-ink">
            ⏱ 90d
          </span>
        </div>

        <!-- Canvas Arena Stage -->
        <div class="relative flex-1 min-h-[400px] rounded-[28px] border-[4px] border-ink shadow-brutal-xl overflow-hidden bg-coral">
          <canvas data-arena-canvas class="w-full h-full block"></canvas>
          <div data-arena-overlay class="absolute inset-0 flex items-center justify-center p-6 bg-ink/45"></div>
        </div>

        <!-- Bottom Player Status Chips -->
        <div data-hud-chips class="flex flex-wrap items-center justify-center gap-2.5"></div>
      </div>
    `;

    this.canvas = this.container.querySelector('[data-arena-canvas]');
    this.ctx = this.canvas?.getContext('2d') ?? null;
    this.hudTimerEl = this.container.querySelector('[data-hud-timer]');
    this.hudAliveEl = this.container.querySelector('[data-hud-alive]');
    this.hudBannerEl = this.container.querySelector('[data-hud-banner]');
    this.hudChipsEl = this.container.querySelector('[data-hud-chips]');
    this.overlayEl = this.container.querySelector('[data-arena-overlay]');
  }

  private updateOverlay(): void {
    if (!this.overlayEl) return;

    if (this.phase === 'countdown') {
      const secs = Math.max(1, Math.ceil(COUNTDOWN_SECONDS - this.phaseElapsed));
      this.overlayEl.classList.remove('hidden');
      this.overlayEl.innerHTML = `
        <div class="bg-white border-[4px] border-ink rounded-[30px] shadow-brutal-modal p-8 max-w-xl w-full text-center space-y-5">
          <span class="brutal-pill bg-yellow text-ink px-4 py-1 text-sm">
            💥 DORONG-DORONGAN · 90 DETIK
          </span>
          <h2 class="font-display text-4xl sm:text-5xl text-ink">Pegang HP &amp; Siap Tabrak!</h2>
          <p class="text-lg sm:text-xl font-extrabold text-muted leading-snug">
            Arahkan <strong>joystick kiri</strong> buat gerak, pencet <strong>DORONG!</strong> pas nempel lawan. Yang terakhir bertahan di pulau menang!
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

    const aliveCount = getAliveCount(this.state);
    const total = this.state.blobs.length;
    const timeLeft = Math.max(0, Math.ceil(MATCH_DURATION_SEC - this.state.elapsedSec));

    if (this.hudAliveEl) {
      this.hudAliveEl.textContent = `👥 ${aliveCount}/${total} Bertahan`;
    }
    if (this.hudTimerEl) {
      this.hudTimerEl.textContent =
        this.phase === 'replay' ? '🎬 REPLAY' : `⏱ ${timeLeft}d`;
      this.hudTimerEl.className = `font-display text-3xl sm:text-4xl px-4 py-1 rounded-2xl border-[3px] border-ink shadow-brutal-xs ${
        this.phase === 'replay'
          ? 'bg-yellow text-ink'
          : timeLeft <= 15
            ? 'bg-coral text-white'
            : 'bg-cream text-ink'
      }`;
    }
    if (this.hudBannerEl) {
      this.hudBannerEl.textContent = this.bannerMessage;
    }
    if (this.hudChipsEl) {
      this.hudChipsEl.innerHTML = this.state.blobs
        .map(
          (b) => `
            <div class="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full border-[2.5px] border-ink shadow-brutal-xs font-extrabold text-sm sm:text-base ${
              b.alive ? 'bg-white text-ink' : 'bg-cream-high text-muted line-through opacity-60'
            }">
              <span class="w-3.5 h-3.5 rounded-full border-[1.5px] border-ink" style="background-color: ${b.color};"></span>
              <span>${escapeHtml(b.name)}</span>
              ${b.knockouts > 0 ? `<span class="text-coral">💥${b.knockouts}</span>` : ''}
              <span>${b.alive ? '●' : '✕'}</span>
            </div>
          `,
        )
        .join('');
    }
  }
}

const dorongDorongan = new DorongDoronganGame();
export default dorongDorongan;
