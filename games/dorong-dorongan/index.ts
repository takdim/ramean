import type {
  GameHostHooks,
  GameMeta,
  GameModule,
  GameResult,
  PlayerInputData,
  PlayerPublic,
} from '@ramean/shared';
import { generateMatchSeed } from '../_shared/prng';
import { DorongAudioEngine } from './audio';
import {
  DORONG_CONFIG,
  DORONG_MODES,
  getSelectedDorongArenaId,
  getSelectedDorongMode,
  setSelectedDorongArenaId,
  setSelectedDorongMode,
  type DorongArenaId,
  type DorongConfig,
  type DorongModeId,
} from './config';
import { DORONG_ARENAS, getDorongArena, type DorongArenaDef } from './levels';
import {
  ARENA_MIN_RADIUS,
  ARENA_START_RADIUS,
  FIXED_DT,
  buildDorongSummary,
  computeArenaResults,
  createArenaState,
  getAliveCount,
  setPlayerPushHold,
  setPlayerStick,
  stepArenaPhysics,
  triggerPlayerJumpOrSlam,
  triggerPlayerPush,
  type ArenaState,
  type DorongAwardEntry,
  type DorongMatchSummary,
  type DorongPlayerStatSummary,
  type DorongSimEvent,
} from './physics';
import {
  DorongArenaRenderer,
  type ReplayFrameSnapshot,
} from './renderer';

export {
  DORONG_ARENAS,
  DORONG_CONFIG,
  DORONG_MODES,
  getDorongArena,
  getSelectedDorongArenaId,
  getSelectedDorongMode,
  setSelectedDorongArenaId,
  setSelectedDorongMode,
};
export type {
  DorongArenaDef,
  DorongArenaId,
  DorongAwardEntry,
  DorongConfig,
  DorongMatchSummary,
  DorongModeId,
  DorongPlayerStatSummary,
};

type Phase = 'idle' | 'countdown' | 'playing' | 'ko-followthrough' | 'replay' | 'finished';

const HOW_TO_PLAY = [
  '1. Joystick kiri buat lari 3D di atas ubin heksagonal (awas lantai es licin & ubin merah retak!).',
  '2. Tombol A (💥 DORONG): tap cepat untuk dorong biasa, atau TAHAN & LEPAS untuk SUPER PUSH bertenaga!',
  '3. Tombol B (🦘 LOMPAT / SLAM): lompat 3D lewati palang putar & celah ubin — tekan B lagi di udara buat GROUND SLAM!',
].join('\n');

let lastDorongSummary: DorongMatchSummary | null = null;

export function getLastDorongSummary(): DorongMatchSummary | null {
  return lastDorongSummary;
}

export class DorongDoronganGame implements GameModule<HTMLElement> {
  readonly meta: GameMeta = {
    id: 'dorong-dorongan',
    name: 'Dorong-dorongan',
    tagline: 'Arena 3D bergaya Fall Guys! Super Push, Lompat 3D, Ground Slam, & 4 panggung rusuh!',
    description:
      'Adu dorong 3D di 4 arena bertema (Pulau Awan, Gletser Licin, Arena Palang Putar, & Kawah Trampolin)! Tahan A untuk Super Push, lompati palang putar & ubin rontok pakai B, lalu tekan B lagi di udara untuk Ground Slam gelombang kejut!',
    howToPlay: HOW_TO_PLAY,
    minPlayers: 2,
    maxPlayers: 8,
    estimatedSeconds: DORONG_CONFIG.lastStandingDurationSec,
    controllerType: 'joystick+2buttons',
    badge: '💥 3D Knockout',
    accentColor: '#FF6B4A',
  };

  private readonly config: DorongConfig;
  private readonly explicitArenaId?: DorongArenaId;
  private readonly explicitMode?: DorongModeId;
  private readonly renderer = new DorongArenaRenderer();
  private readonly audio = new DorongAudioEngine();

  private hooks: GameHostHooks | null = null;
  private state: ArenaState | null = null;
  private phase: Phase = 'idle';
  private phaseElapsed = 0;
  private accumulator = 0;
  private lastBroadcastSecond = -1;
  private hudSyncTimer = 0;
  private hitstopTimer = 0;

  private replayBuffer: ReplayFrameSnapshot[] = [];
  private replayCursor = 0;
  private replayElapsed = 0;
  private koFocus = { x: 0, y: 0, z: 0 };
  private bannerMessage = 'Dorong, Super Push, & Lompat 3D di panggung!';
  private bannerTimer = 0;
  private finalResults: GameResult[] = [];
  private completedSent = false;

  constructor(
    configOverrides: Partial<DorongConfig> = {},
    arenaId?: DorongArenaId,
    mode?: DorongModeId,
  ) {
    this.config = { ...DORONG_CONFIG, ...configOverrides };
    this.explicitArenaId = arenaId;
    this.explicitMode = mode;
  }

  mount(container: HTMLElement, hooks: GameHostHooks): void {
    this.hooks = hooks;
    if (container) {
      this.renderer.mount(container);
    }
  }

  start(players: PlayerPublic[]): void {
    const arenaId = this.explicitArenaId ?? getSelectedDorongArenaId();
    const mode = this.explicitMode ?? getSelectedDorongMode();
    const seed = generateMatchSeed();

    this.state = createArenaState(players, {
      arenaId,
      mode,
      seed,
      config: this.config,
    });
    this.phase = 'countdown';
    this.phaseElapsed = 0;
    this.accumulator = 0;
    this.lastBroadcastSecond = Math.ceil(this.config.countdownSec);
    this.hudSyncTimer = 0;
    this.hitstopTimer = 0;
    this.replayBuffer = [];
    this.replayCursor = 0;
    this.replayElapsed = 0;
    this.koFocus = { x: 0, y: 0, z: 0 };
    this.bannerMessage = `${this.state.arena.emoji} ${this.state.arena.name}: ${this.state.arena.tagline}`;
    this.bannerTimer = 0;
    this.finalResults = [];
    this.completedSent = false;
    lastDorongSummary = null;

    this.renderer.resetVisuals();
    this.hooks?.playSfx('countdown');
    this.hooks?.sendFeedback({
      type: 'arena:countdown',
      secondsLeft: Math.ceil(this.config.countdownSec),
      gameName: `${this.meta.name} · ${this.state.arena.name}`,
      instructions: HOW_TO_PLAY,
    });
  }

  onInput(playerId: string, data: PlayerInputData): void {
    if (!this.state || this.phase !== 'playing') return;

    if (data.type === 'joystick') {
      setPlayerStick(this.state, playerId, data.x, data.y);
      return;
    }

    if (data.type === 'button') {
      // Button A (with 'push' and 'action' as backward-compatible aliases)
      if (data.buttonId === 'a') {
        const res = setPlayerPushHold(this.state, playerId, data.pressed);
        if (res.events.length > 0) {
          this.handleEvents(res.events);
        }
        this.broadcastArenaState();
        return;
      }

      if (data.buttonId === 'push' || data.buttonId === 'action') {
        if (data.pressed) {
          const res = triggerPlayerPush(this.state, playerId, 0);
          if (res.events.length > 0) {
            this.handleEvents(res.events);
          }
          this.broadcastArenaState();
        } else {
          // If somehow charging, release gracefully
          const res = setPlayerPushHold(this.state, playerId, false);
          if (res.events.length > 0) {
            this.handleEvents(res.events);
          }
        }
        return;
      }

      // Button B: 3D Jump & Mid-air Ground Slam
      if (data.buttonId === 'b' && data.pressed) {
        const res = triggerPlayerJumpOrSlam(this.state, playerId);
        if (res.events.length > 0) {
          this.handleEvents(res.events);
          this.broadcastArenaState();
        }
      }
    }
  }

  update(rawDt: number): void {
    if (!this.state || this.phase === 'idle' || this.phase === 'finished') return;
    const dt = Math.min(Math.max(0, rawDt), this.config.maxAccumulatorDt);

    if (this.bannerTimer > 0) {
      this.bannerTimer = Math.max(0, this.bannerTimer - dt);
      if (this.bannerTimer === 0 && this.phase === 'playing') {
        this.bannerMessage =
          this.state.mode === 'ko-mania'
            ? '💥 KO Mania! Dorong & Ground Slam buat borong skor KO!'
            : `${this.state.arena.emoji} Awas ubin merah retak — tahan A buat Super Push!`;
      }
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
          gameName: `${this.meta.name} · ${this.state.arena.name}`,
          instructions: HOW_TO_PLAY,
        });
      }

      if (this.phaseElapsed >= this.config.countdownSec) {
        this.phase = 'playing';
        this.phaseElapsed = 0;
        this.lastBroadcastSecond = Math.ceil(this.state.durationSec);
        this.hooks?.playSfx('go');
        this.broadcastArenaState();
      }
      return;
    }

    // Slow-motion 3D KO replay
    if (this.phase === 'replay') {
      this.replayElapsed += dt;
      this.replayCursor += this.config.replaySpeed * (dt / FIXED_DT);
      if (
        this.replayCursor >= this.replayBuffer.length - 1 ||
        this.replayElapsed >= this.config.replayMaxDurationSec
      ) {
        this.finishMatch();
      }
      return;
    }

    // Brief hitstop on big Super Push / Ground Slam impacts
    if (this.hitstopTimer > 0) {
      this.hitstopTimer = Math.max(0, this.hitstopTimer - dt);
      return;
    }

    // Fixed-timestep 60Hz 3D physics loop
    this.accumulator += dt;
    while (this.accumulator >= FIXED_DT) {
      this.accumulator -= FIXED_DT;
      this.stepSimulationFrame();
      if (this.phase !== 'playing' && this.phase !== 'ko-followthrough') {
        break;
      }
    }

    // Frequent HUD sync to phone controllers (for charge bar, air-slam button label, timer)
    if (this.phase === 'playing') {
      this.hudSyncTimer += dt;
      const timeLeft = Math.max(0, Math.ceil(this.state.durationSec - this.state.elapsedSec));
      const secTick = timeLeft !== this.lastBroadcastSecond;
      if (secTick) {
        this.lastBroadcastSecond = timeLeft;
        if (timeLeft > 0 && timeLeft <= 10) {
          this.hooks?.playSfx('tick');
        }
      }
      if (secTick || this.hudSyncTimer >= 0.14) {
        this.hudSyncTimer = 0;
        this.broadcastArenaState();
      }
    }
  }

  render(): void {
    if (!this.state) return;
    const replayFrame =
      this.phase === 'replay' && this.replayBuffer.length > 0
        ? this.replayBuffer[
            Math.min(this.replayBuffer.length - 1, Math.max(0, Math.floor(this.replayCursor)))
          ]!
        : null;

    this.renderer.render(this.state, FIXED_DT, {
      phase: this.phase,
      countdownSeconds: Math.max(1, Math.ceil(this.config.countdownSec - this.phaseElapsed)),
      bannerMessage: this.bannerMessage,
      koFocus: this.koFocus,
      reduceMotion: this.hooks?.isReduceMotion() ?? false,
      replayFrame,
    });
  }

  end(): void {
    this.phase = 'idle';
    this.audio.dispose();
    this.renderer.unmount();
    this.state = null;
    this.hooks = null;
  }

  getResults(): GameResult[] {
    if (this.finalResults.length > 0) return this.finalResults;
    if (!this.state) return [];
    return computeArenaResults(this.state);
  }

  private stepSimulationFrame(): void {
    if (!this.state) return;
    const { events } = stepArenaPhysics(this.state, FIXED_DT);
    this.recordReplayFrame();

    if (events.length > 0) {
      this.handleEvents(events);
    }

    const aliveCount = getAliveCount(this.state);

    if (this.phase === 'playing') {
      if (this.state.mode === 'last-standing' && aliveCount <= 1) {
        this.phase = 'ko-followthrough';
        this.phaseElapsed = 0;
        return;
      }

      if (this.state.elapsedSec >= this.state.durationSec) {
        this.finishMatch();
      }
      return;
    }

    if (this.phase === 'ko-followthrough') {
      this.phaseElapsed += FIXED_DT;
      if (this.phaseElapsed >= this.config.koFollowthroughSec) {
        if (this.replayBuffer.length >= 12) {
          this.phase = 'replay';
          this.replayCursor = Math.max(0, this.replayBuffer.length - 115);
          this.replayElapsed = 0;
          this.bannerMessage = '🎬 Tayangan ulang eliminasi terakhir (Slow-Mo 3D)!';
          this.hooks?.playSfx('go');
          this.broadcastArenaState();
        } else {
          this.finishMatch();
        }
      }
    }
  }

  private handleEvents(events: DorongSimEvent[]): void {
    if (!this.state) return;
    const reduceMotion = this.hooks?.isReduceMotion() ?? false;
    this.renderer.spawnEventEffects(events, reduceMotion);

    for (const ev of events) {
      switch (ev.type) {
        case 'push': {
          this.audio.playPush(ev.isSuper);
          if (ev.hits.length > 0) {
            this.audio.playHit(ev.isSuper);
            this.hooks?.playSfx('buzz');
            this.hitstopTimer = Math.max(this.hitstopTimer, ev.isSuper ? 0.055 : 0.032);
            const pusher = this.state.blobs.find((b) => b.id === ev.playerId);
            for (const hit of ev.hits) {
              this.hooks?.sendFeedback(
                { type: 'haptic', pattern: ev.isSuper ? [90, 35, 110] : [55, 25, 70] },
                hit.targetId,
              );
              this.hooks?.sendFeedback(
                {
                  type: 'toast',
                  message: ev.isSuper
                    ? `💥 Kena SUPER PUSH ${pusher?.name ?? 'lawan'}!`
                    : `💥 Kena dorong ${pusher?.name ?? 'lawan'}!`,
                },
                hit.targetId,
              );
            }
            this.hooks?.sendFeedback(
              {
                type: 'toast',
                message: ev.isSuper ? '⚡ SUPER PUSH TELAK!' : '🔥 Dorongan kena!',
              },
              ev.playerId,
            );
          } else {
            this.hooks?.playSfx('pop');
          }
          break;
        }
        case 'jump':
          this.audio.playJump();
          break;
        case 'slam_start':
          this.audio.playSlamLaunch();
          break;
        case 'slam_land': {
          this.audio.playSlamImpact();
          if (ev.hitIds.length > 0) {
            this.hitstopTimer = Math.max(this.hitstopTimer, 0.05);
            const slammer = this.state.blobs.find((b) => b.id === ev.playerId);
            this.bannerMessage = `☄️ ${slammer?.name ?? 'Pemain'} melepas GROUND SLAM ke ${ev.hitIds.length} lawan!`;
            this.bannerTimer = 2.2;
            for (const tid of ev.hitIds) {
              this.hooks?.sendFeedback({ type: 'haptic', pattern: [80, 30, 100] }, tid);
            }
          }
          break;
        }
        case 'trampoline':
          this.audio.playTrampoline();
          this.hooks?.sendFeedback({ type: 'haptic', pattern: [25, 25] }, ev.playerId);
          break;
        case 'bumper':
          this.audio.playBumper();
          this.hooks?.sendFeedback({ type: 'haptic', pattern: [35] }, ev.playerId);
          break;
        case 'sweeper_hit':
          this.audio.playSweeperHit();
          this.hooks?.sendFeedback({ type: 'haptic', pattern: [65, 25, 65] }, ev.playerId);
          break;
        case 'ice_slider_hit':
          this.audio.playBumper();
          this.hooks?.sendFeedback({ type: 'haptic', pattern: [45] }, ev.playerId);
          break;
        case 'tile_warn':
          this.audio.playTileCrack();
          break;
        case 'bomb_explode':
          this.audio.playBombExplode();
          if (ev.hitIds.length > 0) {
            this.bannerMessage = `💣 Bom kawah meledak! ${ev.hitIds.length} pemain terpental!`;
            this.bannerTimer = 2.0;
          }
          break;
        case 'wind_gust':
          this.audio.playWindGust();
          this.bannerMessage = '💨 Angin kencang bertiup di Pulau Awan — tahan posisi!';
          this.bannerTimer = 2.6;
          break;
        case 'floor_shake':
          this.bannerMessage = '🌋 Panggung bergetar! Jaga keseimbangan!';
          this.bannerTimer = 2.0;
          break;
        case 'respawn':
          this.audio.playRespawn();
          break;
        case 'ko': {
          const elim = ev.event;
          const victim = this.state.blobs.find((b) => b.id === elim.playerId);
          const killer = elim.killerId
            ? this.state.blobs.find((b) => b.id === elim.killerId)
            : null;

          this.audio.playKoFall();
          this.hooks?.playSfx('wrong');
          this.hooks?.sendFeedback({ type: 'haptic', pattern: [120, 40, 180] }, elim.playerId);

          if (killer) {
            this.bannerMessage = `💥 ${killer.name} membanting ${victim?.name ?? 'lawan'} keluar panggung!`;
            this.hooks?.sendFeedback(
              { type: 'toast', message: `🏆 KO! Kamu menjatuhkan ${victim?.name ?? 'lawan'}!` },
              killer.id,
            );
          } else {
            this.bannerMessage = `🌊 ${victim?.name ?? 'Pemain'} terjun bebas dari panggung!`;
          }
          this.bannerTimer = 2.5;
          this.koFocus = { x: elim.x, y: 0, z: elim.z };
          this.broadcastArenaState();
          break;
        }
        case 'tile_fall':
        case 'wind_warning':
          break;
      }
    }
  }

  private recordReplayFrame(): void {
    if (!this.state) return;
    this.replayBuffer.push({
      elapsedSec: this.state.elapsedSec,
      floorShakeTimer: this.state.floorShakeTimer,
      blobs: this.state.blobs.map((b) => ({
        id: b.id,
        name: b.name,
        color: b.color,
        x: b.x,
        y: b.y,
        z: b.z,
        fx: b.fx,
        fz: b.fz,
        alive: b.alive,
        grounded: b.grounded,
        fallProgress: b.fallProgress,
        pushActiveTimer: b.pushActiveTimer,
        isChargingPush: b.isChargingPush,
        pushChargeSec: b.pushChargeSec,
        isSlamming: b.isSlamming,
        hitFlashTimer: b.hitFlashTimer,
        shieldTimer: b.shieldTimer,
        mood: b.mood,
        speechText: b.speechText,
        runCycle: b.runCycle,
        knockouts: b.knockouts,
        score: b.score,
      })),
      tiles: this.state.tiles.map((t) => ({
        id: t.id,
        state: t.state,
        fallY: t.fallY,
        shakePhase: t.shakePhase,
      })),
      sweeperAngles: this.state.sweepers.map((s) => s.angle),
      bumperHits: this.state.bumpers.map((b) => b.hitTimer),
      trampolineBounces: this.state.trampolines.map((t) => t.bounceTimer),
      iceSliders: this.state.iceSliders.map((s) => ({ x: s.x, z: s.z, spin: s.spin })),
      bombs: this.state.bombs.map((b) => ({
        id: b.id,
        x: b.x,
        y: b.y,
        z: b.z,
        warningTimer: b.warningTimer,
        warningTotal: b.warningTotal,
        blastRadius: b.blastRadius,
      })),
      shockwaves: this.state.shockwaves.map((sw) => ({ ...sw })),
    });

    if (this.replayBuffer.length > this.config.replayBufferMaxFrames) {
      this.replayBuffer.shift();
    }
  }

  private broadcastArenaState(): void {
    if (!this.state || !this.hooks) return;
    const aliveCount = getAliveCount(this.state);
    const timeLeftSec = Math.max(0, this.state.durationSec - this.state.elapsedSec);
    const scalePct = Math.round(
      ((this.state.arenaRadius - ARENA_MIN_RADIUS) /
        Math.max(1, ARENA_START_RADIUS - ARENA_MIN_RADIUS)) *
        100,
    );
    const phase = this.phase === 'replay' ? 'replay' : 'playing';
    const sortedByScore = [...this.state.blobs].sort((a, b) => b.score - a.score);

    for (const blob of this.state.blobs) {
      const chargePct = blob.isChargingPush
        ? Math.min(100, Math.round((blob.pushChargeSec / this.config.pushChargeMaxSec) * 100))
        : 0;
      const aMode = blob.isChargingPush
        ? blob.pushChargeSec >= this.config.pushChargeMinSuperSec
          ? 'super_ready'
          : 'charging'
        : blob.pushCooldown > 0
          ? 'cooldown'
          : 'push';
      const bMode = !blob.grounded
        ? blob.slamCooldown <= 0 && !blob.isSlamming
          ? 'slam'
          : 'air'
        : 'jump';

      const statusHead = !blob.alive
        ? this.state.mode === 'ko-mania'
          ? `⏳ Respawn ${Math.ceil(blob.respawnTimer)}d`
          : '💨 Tereliminasi'
        : blob.isChargingPush
          ? `⚡ Charge ${chargePct}%`
          : !blob.grounded
            ? '☄️ Tap B buat SLAM!'
            : `${this.state.arena.emoji} ${this.state.arena.name}`;

      const rank = Math.max(1, sortedByScore.findIndex((b) => b.id === blob.id) + 1);
      const lastEvent = `${statusHead}|${aMode}|${bMode}|${chargePct}`;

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
          pushCooldownTotalMs: Math.round(
            (blob.lastPushWasSuper
              ? this.config.superPushCooldownSec
              : this.config.pushCooldownSec) * 1000,
          ),
          knockouts: blob.knockouts,
          coins: blob.score,
          rank,
          isRush: blob.alive && blob.mood === 'panic',
          stunned: blob.hitFlashTimer > 0,
          lastEvent,
        },
        blob.id,
      );
    }
  }

  private finishMatch(): void {
    if (!this.state || this.completedSent) return;
    this.completedSent = true;
    this.phase = 'finished';
    this.finalResults = computeArenaResults(this.state);
    lastDorongSummary = buildDorongSummary(this.state, this.finalResults);
    this.audio.playFanfare();
    this.hooks?.playSfx('fanfare');
    this.hooks?.onGameComplete(this.finalResults);
  }
}

const dorongDorongan = new DorongDoronganGame();
export default dorongDorongan;
