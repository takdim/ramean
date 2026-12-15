import type {
  GameHostHooks,
  GameMeta,
  GameModule,
  GameResult,
  PlayerInputData,
  PlayerPublic,
} from '@ramean/shared';
import { generateMatchSeed } from '../_shared/prng';
import { KejarKalengAudioEngine } from './audio';
import {
  KEJAR_KALENG_CONFIG,
  KEJAR_MODES,
  getSelectedKejarMode,
  getSelectedKejarStageId,
  setSelectedKejarMode,
  setSelectedKejarStageId,
  type KejarKalengConfig,
  type KejarModeId,
  type KejarStageId,
} from './config';
import { KEJAR_STAGES, getKejarStage, type KejarStageDef } from './levels';
import { KejarKalengRenderer } from './renderer';
import {
  FIXED_DT,
  buildKejarSummary,
  computeKejarResults,
  createKejarKalengState,
  getKejarPlayerProgressPct,
  getKejarPrimaryMode,
  getKejarSecondaryMode,
  setKejarPlayerStick,
  stepKejarKaleng,
  triggerKejarJumpOrDive,
  triggerKejarSlideOrFizz,
  type KejarAwardEntry,
  type KejarKalengState,
  type KejarMatchSummary,
  type KejarSimEvent,
} from './simulation';

export {
  KEJAR_KALENG_CONFIG,
  KEJAR_MODES,
  KEJAR_STAGES,
  getKejarStage,
  getSelectedKejarMode,
  getSelectedKejarStageId,
  setSelectedKejarMode,
  setSelectedKejarStageId,
};
export type {
  KejarAwardEntry,
  KejarKalengConfig,
  KejarMatchSummary,
  KejarModeId,
  KejarStageDef,
  KejarStageId,
};

type Phase = 'idle' | 'countdown' | 'playing' | 'finished';

const HOW_TO_PLAY = [
  '1. Karakter otomatis lari turun bukit! Geser Joystick kiri/kanan buat belok & hindari rintangan!',
  '2. Tombol A (⬆️ LOMPAT -> 🦅 TERJANG): lompati barikade & jurang, tekan lagi di udara buat Terjang Dive!',
  '3. Tombol B (🛝 SLIDE / ⚡ FIZZ TURBO): seluncur di bawah palang truk, tekel lawan, atau aktifkan Fizz Turbo saat soda 100% buat dobrak kardus!',
].join('\n');

let lastKejarSummary: KejarMatchSummary | null = null;

export function getLastKejarKalengSummary(): KejarMatchSummary | null {
  return lastKejarSummary;
}

export class KejarKalengGame implements GameModule<HTMLElement> {
  readonly meta: GameMeta = {
    id: 'kejar-kaleng',
    name: 'Kejar Kaleng 3D',
    tagline: 'Lari turun bukit dikejar kaleng soda raksasa ala Pepsiman sampai garis finis!',
    description:
      'Lomba lari downhill 3D ala Pepsiman untuk 2–8 pemain! Kaleng soda raksasa menggelinding dari puncak bukit mengejar di belakangmu. Lompati barikade & jurang, seluncur di bawah palang truk, kumpulkan kaleng soda untuk Fizz Turbo pendobrak kardus, dan capai garis finis duluan di 4 lintasan 3D: Jalanan Kota San Sodo, Proyek Jalan Layang, Lereng Pabrik Soda, & Bukit Salju Es Soda!',
    howToPlay: HOW_TO_PLAY,
    minPlayers: 2,
    maxPlayers: 8,
    estimatedSeconds: 75,
    controllerType: 'joystick+2buttons',
    badge: '🥤 3D Downhill Chase',
    accentColor: '#2563EB',
    previewImage: '/previews/kejar-kaleng.jpg',
  };

  private readonly config: KejarKalengConfig;
  private readonly explicitStageId?: KejarStageId;
  private readonly explicitMode?: KejarModeId;
  private readonly renderer = new KejarKalengRenderer();
  private readonly audio = new KejarKalengAudioEngine();

  private hooks: GameHostHooks | null = null;
  private state: KejarKalengState | null = null;
  private phase: Phase = 'idle';
  private phaseElapsed = 0;
  private accumulator = 0;
  private lastBroadcastSecond = -1;
  private hudSyncTimer = 0;
  private lastDt = 1 / 60;
  private finishDelayTimer = 0;
  private finalResults: GameResult[] = [];
  private completedSent = false;

  constructor(
    configOverrides: Partial<KejarKalengConfig> = {},
    stageId?: KejarStageId,
    mode?: KejarModeId,
  ) {
    this.config = { ...KEJAR_KALENG_CONFIG, ...configOverrides };
    this.explicitStageId = stageId;
    this.explicitMode = mode;
  }

  mount(container: HTMLElement, hooks: GameHostHooks): void {
    this.hooks = hooks;
    if (container) {
      this.renderer.mount(container);
    }
  }

  start(players: PlayerPublic[]): void {
    const stageId = this.explicitStageId ?? getSelectedKejarStageId();
    const mode = this.explicitMode ?? getSelectedKejarMode();
    const seed = generateMatchSeed();

    this.state = createKejarKalengState(players, {
      stageId,
      mode,
      seed,
      config: this.config,
    });
    this.phase = 'countdown';
    this.phaseElapsed = 0;
    this.accumulator = 0;
    this.lastBroadcastSecond = Math.ceil(this.config.countdownSec);
    this.hudSyncTimer = 0;
    this.finishDelayTimer = 0;
    this.finalResults = [];
    this.completedSent = false;
    lastKejarSummary = null;

    const modeDef = KEJAR_MODES.find((m) => m.id === mode) ?? KEJAR_MODES[0]!;
    this.hooks?.sendFeedback({
      type: 'arena:countdown',
      secondsLeft: Math.ceil(this.config.countdownSec),
      gameName: this.meta.name,
      instructions: `${modeDef.emoji} ${modeDef.label} · ${this.state.stage.emoji} ${this.state.stage.name}: ${this.state.stage.mechanicSummary}`,
    });

    this.render();
  }

  onInput(playerId: string, input: PlayerInputData): void {
    if (!this.state || this.phase !== 'playing') return;

    if (input.type === 'joystick') {
      setKejarPlayerStick(this.state, playerId, input.x, input.y);
      return;
    }

    if (input.type === 'button' && input.pressed) {
      const events: KejarSimEvent[] = [];
      if (input.buttonId === 'a' || input.buttonId === 'jump') {
        triggerKejarJumpOrDive(this.state, playerId, events);
      } else if (input.buttonId === 'b' || input.buttonId === 'action') {
        triggerKejarSlideOrFizz(this.state, playerId, events);
      }
      this.processEvents(events);
    }
  }

  update(dt: number): void {
    if (!this.state || this.phase === 'idle') return;
    const clampedDt = Math.min(0.1, Math.max(0, dt));
    this.lastDt = clampedDt;

    if (this.phase === 'countdown') {
      this.phaseElapsed += clampedDt;
      const secsLeft = Math.max(0, Math.ceil(this.config.countdownSec - this.phaseElapsed));
      if (secsLeft !== this.lastBroadcastSecond && secsLeft > 0) {
        this.lastBroadcastSecond = secsLeft;
        this.hooks?.playSfx('countdown');
        const modeDef = KEJAR_MODES.find((m) => m.id === this.state!.mode) ?? KEJAR_MODES[0]!;
        this.hooks?.sendFeedback({
          type: 'arena:countdown',
          secondsLeft: secsLeft,
          gameName: this.meta.name,
          instructions: `${modeDef.emoji} ${modeDef.label} · ${this.state.stage.emoji} ${this.state.stage.name}`,
        });
      }
      if (this.phaseElapsed >= this.config.countdownSec) {
        this.phase = 'playing';
        this.hooks?.playSfx('go');
        this.pushPlayerHuds();
      }
      return;
    }

    if (this.phase === 'playing') {
      this.accumulator = Math.min(0.2, this.accumulator + clampedDt);
      const events: KejarSimEvent[] = [];
      while (this.accumulator >= FIXED_DT) {
        stepKejarKaleng(this.state, FIXED_DT, events);
        this.accumulator -= FIXED_DT;
      }
      this.processEvents(events);

      this.hudSyncTimer += clampedDt;
      if (this.hudSyncTimer >= 0.14) {
        this.hudSyncTimer = 0;
        this.pushPlayerHuds();
      }

      if (this.state.finished) {
        this.phase = 'finished';
        this.finishDelayTimer = 0;
        this.finalResults = computeKejarResults(this.state);
        lastKejarSummary = buildKejarSummary(this.state);
        this.audio.playRaceOver();
        this.pushPlayerHuds();
      }
      return;
    }

    if (this.phase === 'finished' && !this.completedSent) {
      this.finishDelayTimer += clampedDt;
      if (this.finishDelayTimer >= 1.2) {
        this.completedSent = true;
        this.hooks?.onGameComplete(this.finalResults);
      }
    }
  }

  private processEvents(events: KejarSimEvent[]): void {
    if (!this.state) return;
    const slope = this.state.config.slopeTan;
    for (const evt of events) {
      switch (evt.type) {
        case 'jump':
          this.audio.playJump();
          break;
        case 'dive':
          this.audio.playDive();
          this.hooks?.sendFeedback({ type: 'haptic', pattern: [22] }, evt.playerId);
          break;
        case 'slide':
          this.audio.playSlide();
          this.hooks?.sendFeedback({ type: 'haptic', pattern: [18] }, evt.playerId);
          break;
        case 'can_collect':
          this.audio.playCanCollect(evt.golden);
          this.renderer.spawnBurst(
            evt.x,
            -evt.z * slope + evt.y,
            evt.z,
            evt.golden ? '#FACC15' : '#38BDF8',
            8,
            6,
          );
          this.hooks?.sendFeedback({ type: 'haptic', pattern: [18] }, evt.playerId);
          break;
        case 'fizz_boost':
          this.audio.playFizzBoost();
          this.renderer.spawnBurst(evt.x, -evt.z * slope + 0.9, evt.z, '#38BDF8', 14, 9);
          this.hooks?.sendFeedback({ type: 'haptic', pattern: [30, 15, 45] }, evt.playerId);
          break;
        case 'crate_smash':
          this.audio.playCrateSmash();
          this.renderer.spawnBurst(evt.x, -evt.z * slope + 0.9, evt.z, '#D97706', 12, 8);
          break;
        case 'bounce':
          this.audio.playBounce();
          this.renderer.spawnBurst(evt.x, -evt.z * slope + 0.4, evt.z, '#FACC15', 8, 6);
          this.hooks?.sendFeedback({ type: 'haptic', pattern: [25, 15, 25] }, evt.playerId);
          break;
        case 'boost_pad':
          this.audio.playBoostPad();
          this.hooks?.sendFeedback({ type: 'haptic', pattern: [22] }, evt.playerId);
          break;
        case 'tackle':
          this.audio.playTackle();
          this.renderer.spawnBurst(evt.x, -evt.z * slope + 0.8, evt.z, '#F97316', 8, 7);
          this.hooks?.sendFeedback({ type: 'haptic', pattern: [25] }, evt.attackerId);
          this.hooks?.sendFeedback({ type: 'haptic', pattern: [50] }, evt.targetId);
          break;
        case 'stumble':
          this.audio.playStumble();
          this.hooks?.sendFeedback({ type: 'haptic', pattern: [40] }, evt.playerId);
          break;
        case 'flatten':
          this.audio.playFlatten();
          this.renderer.spawnBurst(evt.x, -evt.z * slope + 0.5, evt.z, '#EF4444', 14, 9);
          this.hooks?.sendFeedback({ type: 'haptic', pattern: [90, 35, 90] }, evt.playerId);
          break;
        case 'can_crush':
          this.renderer.spawnBurst(evt.x, -evt.z * slope + 1.1, evt.z, '#F8FAFC', 6, 7);
          break;
        case 'checkpoint':
          this.audio.playCheckpoint();
          this.hooks?.sendFeedback({ type: 'haptic', pattern: [20, 15, 30] }, evt.playerId);
          break;
        case 'player_finish':
          this.audio.playPlayerFinish();
          this.hooks?.sendFeedback({ type: 'haptic', pattern: [40, 20, 40, 20, 70] }, evt.playerId);
          break;
        case 'race_over':
          this.audio.playRaceOver();
          break;
      }
    }
  }

  private pushPlayerHuds(): void {
    if (!this.state || !this.hooks) return;
    const aliveCount = this.state.players.filter((p) => p.alive).length;
    const sorted = computeKejarResults(this.state);
    const rankMap = new Map(sorted.map((r) => [r.playerId, r.rank]));
    const timeLeft =
      this.state.firstFinishElapsed !== null
        ? Math.max(
            0,
            Math.ceil(
              this.state.config.finishGraceSec -
                (this.state.elapsed - this.state.firstFinishElapsed),
            ),
          )
        : Math.max(0, Math.ceil(this.state.config.maxRaceDurationSec - this.state.elapsed));

    for (const p of this.state.players) {
      const primary = getKejarPrimaryMode(this.state, p.id);
      const secondary = getKejarSecondaryMode(this.state, p.id);
      const pct = getKejarPlayerProgressPct(this.state, p);
      const distFromCan = p.z - this.state.canZ;
      const isDanger = p.alive && !p.finished && distFromCan < 9.5;
      const fizzPct = p.fizzBoostTimer > 0 ? 100 : Math.round(p.fizz);

      const head = !p.alive
        ? '🥞 Tergilas Kaleng Raksasa!'
        : p.finished
          ? `🏁 Finis Peringkat #${p.finishRank}!`
          : p.fizzBoostTimer > 0
            ? '⚡ FIZZ TURBO AKTIF!!'
            : isDanger
              ? '⚠️ KALENG DEKAT! LARI!!'
              : `🥤 ${pct}% Menuju Finis`;

      this.hooks.sendFeedback(
        {
          type: 'arena:state',
          phase: 'playing',
          alive: p.alive,
          aliveCount,
          totalPlayers: this.state.players.length,
          timeLeftSec: timeLeft,
          arenaScalePct: pct,
          pushCooldownMs: Math.round(p.slideCooldown * 1000),
          pushCooldownTotalMs: Math.round(this.config.slideCooldownSec * 1000),
          knockouts: p.cansCollected,
          coins: Math.round(p.score),
          rank: rankMap.get(p.id) ?? 1,
          isRush: isDanger || p.fizzBoostTimer > 0,
          stunned: p.flattenTimer > 0 || p.stumbleTimer > 0,
          lastEvent: `${head}|${primary}|${secondary}|${fizzPct}|${pct}|${isDanger ? '1' : '0'}|${p.finished ? '1' : '0'}`,
        },
        p.id,
      );
    }
  }

  render(): void {
    if (!this.state) return;
    const secsLeft =
      this.phase === 'countdown'
        ? Math.max(1, Math.ceil(this.config.countdownSec - this.phaseElapsed))
        : 0;
    this.renderer.render(this.state, this.phase, secsLeft, this.lastDt);
  }

  end(): void {
    this.phase = 'idle';
    this.state = null;
    this.renderer.dispose();
    this.audio.dispose();
  }

  getResults(): GameResult[] {
    if (this.state) {
      return computeKejarResults(this.state);
    }
    return this.finalResults;
  }
}

export default new KejarKalengGame();
