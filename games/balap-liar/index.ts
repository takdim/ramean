import type {
  GameHostHooks,
  GameMeta,
  GameModule,
  GameResult,
  PlayerInputData,
  PlayerPublic,
} from '@ramean/shared';
import { generateMatchSeed } from '../_shared/prng';
import { BALAP_LIAR_CONFIG, type BalapLiarConfig } from './config';
import { BalapLiarRenderer } from './renderer';
import {
  computeBalapResults,
  createBalapState,
  setCarInput,
  stepBalapSimulation,
  type BalapSimEvent,
  type BalapState,
} from './simulation';
import { compileTrack, type CompiledTrack } from './track';
import { getTrackDefinition } from './tracks';

const HOW_TO_PLAY = [
  '1. Gas jalan otomatis — belok pakai tombol KIRI/KANAN atau mode Tilt HP.',
  '2. Tekan REM saat tikungan tajam dan tahan NITRO di trek lurus.',
  '3. Selesaikan 3 lap lewat semua checkpoint; keluar rumput terlalu jauh = respawn 1,5d!',
].join('\n');

export class BalapLiarGame implements GameModule<HTMLElement> {
  readonly meta: GameMeta = {
    id: 'balap-liar',
    name: 'Balap Liar',
    tagline: 'Balapan kota malam 3 lap, drift tikungan, dan adu Nitro 2–8 pemain!',
    description:
      'Balapan top-down seru di sirkuit kota malam! Semua mobil dalam satu kamera, kontrol tombol atau miringkan HP, lengkap dengan Nitro dan mini-map.',
    howToPlay: HOW_TO_PLAY,
    minPlayers: 2,
    maxPlayers: 8,
    estimatedSeconds: 180,
    controllerType: 'racing',
    badge: '🏎️ Balapan 3 Lap',
    accentColor: '#FF6B4A',
  };

  private readonly config: BalapLiarConfig;
  private readonly track: CompiledTrack;
  private readonly renderer = new BalapLiarRenderer();

  private hooks: GameHostHooks | null = null;
  private state: BalapState | null = null;
  private accumulator = 0;
  private feedbackTimer = 0;
  private completedSent = false;
  private lastCollisionHapticAt = new Map<string, number>();

  constructor(configOverrides: Partial<BalapLiarConfig> = {}, trackId?: string) {
    this.config = { ...BALAP_LIAR_CONFIG, ...configOverrides };
    this.track = compileTrack(getTrackDefinition(trackId));
  }

  mount(container: HTMLElement, hooks: GameHostHooks): void {
    this.hooks = hooks;
    this.renderer.mount(container);
  }

  start(players: PlayerPublic[]): void {
    const seed = generateMatchSeed();
    this.state = createBalapState(players, this.track, seed, this.config);
    this.accumulator = 0;
    this.feedbackTimer = 0;
    this.completedSent = false;
    this.lastCollisionHapticAt.clear();
    this.renderer.resetVisuals();

    this.hooks?.playSfx('countdown');
    this.hooks?.sendFeedback({
      type: 'arena:countdown',
      secondsLeft: Math.ceil(this.config.countdownSec),
      gameName: this.meta.name,
      instructions: HOW_TO_PLAY,
    });
    this.broadcastRaceState();
  }

  onInput(playerId: string, data: PlayerInputData): void {
    if (!this.state) return;

    if (data.type === 'joystick') {
      // Continuous racing packet: x = steering [-1..1], y < -0.5 = brake, action = nitro
      setCarInput(this.state, playerId, {
        steer: data.x,
        brake: data.y < -0.5,
        nitro: Boolean(data.action),
      });
      return;
    }

    if (data.type === 'button') {
      if (data.buttonId === 'brake') {
        setCarInput(this.state, playerId, { brake: data.pressed });
      } else if (data.buttonId === 'nitro') {
        setCarInput(this.state, playerId, { nitro: data.pressed });
      }
    }
  }

  update(rawDt: number): void {
    if (!this.state || this.state.phase === 'finished') return;

    const clampedDt = Math.min(Math.max(0, rawDt), this.config.maxAccumulatorDt);
    this.accumulator += clampedDt;

    const fixedDt = this.config.fixedDt;
    const allEvents: BalapSimEvent[] = [];
    let finishedNow = false;

    while (this.accumulator >= fixedDt) {
      this.accumulator -= fixedDt;
      const stepEvents = stepBalapSimulation(this.state, fixedDt);
      if (stepEvents.length > 0) {
        allEvents.push(...stepEvents);
        if (stepEvents.some((e) => e.type === 'race_finished')) {
          finishedNow = true;
        }
      }
      if (finishedNow) {
        this.accumulator = 0;
        break;
      }
    }

    const reduceMotion = this.hooks?.isReduceMotion() ?? false;
    this.handleSimEvents(allEvents, reduceMotion);
    this.renderer.stepVisuals(this.state, clampedDt, reduceMotion);

    // Push per-player racing HUD feedback at ~10 Hz
    this.feedbackTimer += clampedDt;
    if (this.feedbackTimer >= 0.1 || allEvents.length > 0) {
      this.feedbackTimer = 0;
      this.broadcastRaceState();
    }

    if (finishedNow && !this.completedSent) {
      this.completedSent = true;
      this.hooks?.playSfx('fanfare');
      const results = computeBalapResults(this.state);
      this.hooks?.onGameComplete(results);
    }
  }

  render(): void {
    if (!this.state) return;
    const reduceMotion = this.hooks?.isReduceMotion() ?? false;
    this.renderer.render(this.state, reduceMotion);
  }

  end(): void {
    this.renderer.unmount();
    this.state = null;
    this.hooks = null;
  }

  getResults(): GameResult[] {
    if (!this.state) return [];
    return computeBalapResults(this.state);
  }

  private handleSimEvents(events: BalapSimEvent[], reduceMotion: boolean): void {
    if (!this.state || !this.hooks) return;

    for (const ev of events) {
      switch (ev.type) {
        case 'countdown_tick':
          this.hooks.playSfx('countdown');
          this.hooks.sendFeedback({
            type: 'arena:countdown',
            secondsLeft: ev.secondsLeft,
            gameName: this.meta.name,
            instructions: HOW_TO_PLAY,
          });
          break;

        case 'race_go':
          this.hooks.playSfx('go');
          this.renderer.showBanner('🚀 GASPOL!!', '#2EC4B6', 1.1);
          this.hooks.sendFeedback({ type: 'haptic', pattern: [40, 30, 80] });
          break;

        case 'nitro_start': {
          const car = this.state.cars.find((c) => c.playerId === ev.playerId);
          if (car) {
            this.renderer.triggerNitroBurst(car, reduceMotion);
          }
          this.hooks.playSfx('pop');
          this.hooks.sendFeedback({ type: 'haptic', pattern: [35, 20, 45] }, ev.playerId);
          break;
        }

        case 'collision': {
          const a = this.state.cars.find((c) => c.playerId === ev.playerA);
          const b = this.state.cars.find((c) => c.playerId === ev.playerB);
          if (a && b) {
            this.renderer.triggerCollisionFx(
              (a.x + b.x) * 0.5,
              (a.y + b.y) * 0.5,
              reduceMotion,
            );
          }
          this.hooks.playSfx('buzz');
          const nowMs = this.state.raceTimeSec * 1000;
          for (const pid of [ev.playerA, ev.playerB]) {
            const prev = this.lastCollisionHapticAt.get(pid) ?? -999;
            if (nowMs - prev >= 260) {
              this.lastCollisionHapticAt.set(pid, nowMs);
              this.hooks.sendFeedback({ type: 'haptic', pattern: [55, 25, 35] }, pid);
            }
          }
          break;
        }

        case 'lap_complete': {
          const car = this.state.cars.find((c) => c.playerId === ev.playerId);
          this.hooks.playSfx('correct');
          if (car && ev.lap === this.config.totalLaps - 1 && car.position === 1) {
            this.renderer.showBanner('🔥 LAP TERAKHIR!', '#FFD23F', 1.6);
          }
          break;
        }

        case 'car_finished': {
          const car = this.state.cars.find((c) => c.playerId === ev.playerId);
          this.hooks.playSfx('fanfare');
          if (ev.rank === 1 && car) {
            this.renderer.showBanner(
              `🏁 ${car.name.toUpperCase()} FINISH #1!`,
              '#FFD23F',
              2.6,
            );
          }
          this.hooks.sendFeedback({ type: 'haptic', pattern: [60, 40, 100] }, ev.playerId);
          break;
        }

        case 'respawn_start':
          this.hooks.playSfx('wrong');
          this.hooks.sendFeedback({ type: 'haptic', pattern: [90] }, ev.playerId);
          break;

        default:
          break;
      }
    }
  }

  private broadcastRaceState(): void {
    if (!this.state || !this.hooks) return;
    const totalPlayers = this.state.cars.length;
    const sorted = [...this.state.cars].sort((a, b) => a.position - b.position);

    for (let i = 0; i < sorted.length; i += 1) {
      const car = sorted[i]!;
      const ahead = i > 0 ? sorted[i - 1]! : null;
      const gapText =
        car.finished
          ? `FINISH #${car.position}`
          : car.dnf
            ? 'DNF'
            : !ahead
              ? 'Kamu memimpin! 🔥'
              : `Kejar ${ahead.name} di posisi #${ahead.position}!`;

      this.hooks.sendFeedback(
        {
          type: 'race:state',
          phase: this.state.phase,
          lap: Math.min(this.config.totalLaps, car.completedLaps + 1),
          totalLaps: this.config.totalLaps,
          position: car.position,
          totalPlayers,
          speedKmh: Math.round(car.speed * this.config.speedToKmhFactor),
          nitroPct: Math.round(car.nitro * 100),
          nitroActive: car.nitroActive,
          respawning: car.respawnTimerSec > 0,
          offRoad: car.offRoad,
          finished: car.finished,
          dnf: car.dnf,
          graceLeftSec: Math.ceil(this.state.graceRemainingSec),
          bestLapMs: car.bestLapMs,
          gapText,
        },
        car.playerId,
      );
    }
  }
}

export default new BalapLiarGame();
