import type {
  GameHostHooks,
  GameMeta,
  GameModule,
  GameResult,
  PlayerInputData,
  PlayerPublic,
} from '@ramean/shared';
import { generateMatchSeed } from '../_shared/prng';
import { BalapAudioEngine } from './audio';
import { BALAP_LIAR_CONFIG, type BalapLiarConfig } from './config';
import { BalapLiarRenderer, type ReplayOverlayInfo } from './renderer';
import {
  computeBalapResults,
  createBalapState,
  replayBalapToTick,
  setCarInput,
  stepBalapSimulation,
  type BalapSimEvent,
  type BalapState,
  type CarControlInput,
  type LoggedCarInput,
} from './simulation';
import { compileTrack, type CompiledTrack } from './track';
import { resolveTrackForSeed } from './tracks';

const HOW_TO_PLAY = [
  '1. Gas jalan otomatis — belok pakai tombol KIRI/KANAN atau mode Tilt HP.',
  '2. Tekan REM saat tikungan tajam, tahan NITRO di trek lurus, ambil Boost & Perisai!',
  '3. Selesaikan 3 lap lewat semua checkpoint; keluar jalur terlalu jauh = respawn 1,5d!',
].join('\n');

interface ActiveReplaySession {
  state: BalapState;
  nextLogIndex: number;
  startTick: number;
  endTick: number;
  accumulator: number;
  winnerId: string;
  winnerName: string;
  finishTimeMs: number | null;
  finalResults: GameResult[];
}

export class BalapLiarGame implements GameModule<HTMLElement> {
  readonly meta: GameMeta = {
    id: 'balap-liar',
    name: 'Balap Liar',
    tagline: 'Balapan 3 lap di 4 sirkuit seru — drift, Nitro, pickup & slow-mo replay!',
    description:
      'Balapan top-down 2–8 pemain di 4 sirkuit unik (Kota Malam, Simpang 8, Pantai Selatan, Kampung). Kontrol tombol atau Tilt HP, lengkap dengan Boost, Oli, Perisai & Replay!',
    howToPlay: HOW_TO_PLAY,
    minPlayers: 2,
    maxPlayers: 8,
    estimatedSeconds: 180,
    controllerType: 'racing',
    badge: '🏎️ Balapan 3 Lap',
    accentColor: '#FF6B4A',
  };

  private readonly config: BalapLiarConfig;
  private readonly explicitTrackId: string | undefined;
  private readonly renderer = new BalapLiarRenderer();
  private readonly audio = new BalapAudioEngine();

  private hooks: GameHostHooks | null = null;
  private activeTrack: CompiledTrack | null = null;
  private activePlayers: PlayerPublic[] = [];
  private matchSeed = 0;
  private state: BalapState | null = null;
  private inputLog: LoggedCarInput[] = [];
  private replay: ActiveReplaySession | null = null;

  private accumulator = 0;
  private feedbackTimer = 0;
  private completedSent = false;
  private lastCollisionHapticAt = new Map<string, number>();

  constructor(configOverrides: Partial<BalapLiarConfig> = {}, trackId?: string) {
    this.config = { ...BALAP_LIAR_CONFIG, ...configOverrides };
    this.explicitTrackId = trackId;
  }

  mount(container: HTMLElement, hooks: GameHostHooks): void {
    this.hooks = hooks;
    this.renderer.mount(container);
  }

  start(players: PlayerPublic[]): void {
    const seed = generateMatchSeed();
    const trackDef = resolveTrackForSeed(seed, this.explicitTrackId);
    this.activeTrack = compileTrack(trackDef);
    this.activePlayers = players.map((p) => ({ ...p }));
    this.matchSeed = seed;
    this.state = createBalapState(this.activePlayers, this.activeTrack, seed, this.config);
    this.inputLog = [];
    this.replay = null;

    this.accumulator = 0;
    this.feedbackTimer = 0;
    this.completedSent = false;
    this.lastCollisionHapticAt.clear();
    this.renderer.resetVisuals();
    this.audio.startEngine();

    this.hooks?.playSfx('countdown');
    this.hooks?.sendFeedback({
      type: 'arena:countdown',
      secondsLeft: Math.ceil(this.config.countdownSec),
      gameName: `${this.meta.name} · ${trackDef.name}`,
      instructions: HOW_TO_PLAY,
    });
    this.broadcastRaceState();
  }

  onInput(playerId: string, data: PlayerInputData): void {
    if (!this.state || this.replay) return;

    let patch: Partial<CarControlInput> | null = null;
    if (data.type === 'joystick') {
      patch = {
        steer: data.x,
        brake: data.y < -0.5,
        nitro: Boolean(data.action),
      };
    } else if (data.type === 'button') {
      if (data.buttonId === 'brake') {
        patch = { brake: data.pressed };
      } else if (data.buttonId === 'nitro') {
        patch = { nitro: data.pressed };
      }
    }

    if (!patch) return;
    setCarInput(this.state, playerId, patch);
    // Append to deterministic input log for slow-motion instant replay
    this.inputLog.push({
      tick: this.state.tick,
      playerId,
      input: patch,
    });
  }

  update(rawDt: number): void {
    const clampedDt = Math.min(Math.max(0, rawDt), this.config.maxAccumulatorDt);
    const reduceMotion = this.hooks?.isReduceMotion() ?? false;

    // 1. Slow-motion Instant Replay playback using the stored input log!
    if (this.replay) {
      this.stepReplay(clampedDt, reduceMotion);
      return;
    }

    if (!this.state || this.state.phase === 'finished') return;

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

    this.handleSimEvents(allEvents, reduceMotion);
    this.renderer.stepVisuals(this.state, clampedDt, reduceMotion);
    this.updateEngineAudio(this.state, false);

    this.feedbackTimer += clampedDt;
    if (this.feedbackTimer >= 0.1 || allEvents.length > 0) {
      this.feedbackTimer = 0;
      this.broadcastRaceState();
    }

    if (finishedNow && !this.completedSent) {
      const results = computeBalapResults(this.state);
      // Launch slow-motion instant replay of the winner crossing the finish line!
      if (
        this.activeTrack &&
        this.state.winnerId &&
        this.state.winnerFinishTick !== null
      ) {
        const winnerCar = this.state.cars.find((c) => c.playerId === this.state!.winnerId);
        const startTick = Math.max(0, this.state.winnerFinishTick - this.config.replayPreTicks);
        const endTick = Math.min(
          this.state.tick,
          this.state.winnerFinishTick + this.config.replayPostTicks,
        );
        const { state: replayState, nextLogIndex } = replayBalapToTick(
          this.activePlayers,
          this.activeTrack,
          this.matchSeed,
          this.config,
          this.inputLog,
          startTick,
        );
        this.renderer.resetVisuals();
        this.replay = {
          state: replayState,
          nextLogIndex,
          startTick,
          endTick,
          accumulator: 0,
          winnerId: this.state.winnerId,
          winnerName: winnerCar?.name ?? 'Juara 1',
          finishTimeMs: winnerCar?.finishTimeMs ?? null,
          finalResults: results,
        };
        return;
      }

      this.finishAndEmitResults(results);
    }
  }

  private stepReplay(dt: number, reduceMotion: boolean): void {
    const rep = this.replay;
    if (!rep) return;

    const timeScale = reduceMotion ? 0.85 : this.config.replayTimeScale;
    rep.accumulator += dt * timeScale;
    const fixedDt = this.config.fixedDt;

    while (rep.accumulator >= fixedDt && rep.state.tick < rep.endTick) {
      rep.accumulator -= fixedDt;
      while (
        rep.nextLogIndex < this.inputLog.length &&
        this.inputLog[rep.nextLogIndex]!.tick <= rep.state.tick
      ) {
        const entry = this.inputLog[rep.nextLogIndex]!;
        setCarInput(rep.state, entry.playerId, entry.input);
        rep.nextLogIndex += 1;
      }
      stepBalapSimulation(rep.state, fixedDt);
    }

    const totalSpan = Math.max(1, rep.endTick - rep.startTick);
    const info: ReplayOverlayInfo = {
      winnerId: rep.winnerId,
      winnerName: rep.winnerName,
      finishTimeMs: rep.finishTimeMs,
      progress: Math.min(1, (rep.state.tick - rep.startTick) / totalSpan),
    };

    this.renderer.stepVisuals(rep.state, dt, reduceMotion, info);
    this.updateEngineAudio(rep.state, true);

    if (rep.state.tick >= rep.endTick) {
      const results = rep.finalResults;
      this.replay = null;
      this.finishAndEmitResults(results);
    }
  }

  private finishAndEmitResults(results: GameResult[]): void {
    if (this.completedSent) return;
    this.completedSent = true;
    this.audio.stopEngine();
    this.hooks?.playSfx('fanfare');
    this.hooks?.onGameComplete(results);
  }

  private updateEngineAudio(simState: BalapState, slowMo: boolean): void {
    const active = simState.phase === 'racing' || simState.phase === 'grace' || slowMo;
    if (!active) {
      this.audio.updateEngine(0, false, false, false);
      return;
    }
    let maxSpeed = 0;
    let anyBoost = false;
    for (const c of simState.cars) {
      if (c.speed > maxSpeed) maxSpeed = c.speed;
      if (c.nitroActive || c.boostPadTimerSec > 0) anyBoost = true;
    }
    this.audio.updateEngine(maxSpeed / simState.config.maxSpeed, anyBoost, true, slowMo);
  }

  render(): void {
    const reduceMotion = this.hooks?.isReduceMotion() ?? false;
    if (this.replay) {
      const totalSpan = Math.max(1, this.replay.endTick - this.replay.startTick);
      this.renderer.render(this.replay.state, reduceMotion, {
        winnerId: this.replay.winnerId,
        winnerName: this.replay.winnerName,
        finishTimeMs: this.replay.finishTimeMs,
        progress: Math.min(1, (this.replay.state.tick - this.replay.startTick) / totalSpan),
      });
      return;
    }
    if (!this.state) return;
    this.renderer.render(this.state, reduceMotion);
  }

  end(): void {
    this.audio.dispose();
    this.renderer.unmount();
    this.state = null;
    this.replay = null;
    this.inputLog = [];
    this.hooks = null;
  }

  getResults(): GameResult[] {
    if (this.replay) return this.replay.finalResults;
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
            gameName: `${this.meta.name} · ${this.state.track.def.name}`,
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
          if (car) this.renderer.triggerNitroBurst(car, reduceMotion);
          this.hooks.playSfx('pop');
          this.hooks.sendFeedback({ type: 'haptic', pattern: [35, 20, 45] }, ev.playerId);
          break;
        }

        case 'pickup_triggered': {
          this.audio.playPickup(ev.kind, ev.blocked);
          const fxColor =
            ev.kind === 'boost'
              ? '#FFD23F'
              : ev.kind === 'shield'
                ? '#4CC9F0'
                : ev.blocked
                  ? '#4CC9F0'
                  : '#2EC4B6';
          this.renderer.triggerPickupFx(ev.x, ev.y, fxColor, reduceMotion);
          this.hooks.sendFeedback(
            {
              type: 'haptic',
              pattern: ev.kind === 'oil' && !ev.blocked ? [70, 30, 70] : [30, 15, 30],
            },
            ev.playerId,
          );
          break;
        }

        case 'collision': {
          this.renderer.triggerCollisionFx(ev.x, ev.y, reduceMotion);
          this.audio.playCollision(ev.intensity);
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
            : car.shieldTimerSec > 0
              ? '🛡️ Perisai aktif!'
              : car.oilSpinTimerSec > 0
                ? '💫 Kena oli!'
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
          nitroActive: car.nitroActive || car.boostPadTimerSec > 0,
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
