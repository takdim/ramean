import type {
  GameHostHooks,
  GameMeta,
  GameModule,
  GameResult,
  PlayerInputData,
  PlayerPublic,
} from '@ramean/shared';
import { generateMatchSeed } from '../_shared/prng';
import { BentengRusuhAudioEngine } from './audio';
import {
  BENTENG_MODES,
  BENTENG_RUSUH_CONFIG,
  getSelectedBentengMode,
  getSelectedBentengStageId,
  setSelectedBentengMode,
  setSelectedBentengStageId,
  type BentengModeId,
  type BentengRusuhConfig,
  type BentengStageId,
} from './config';
import { BENTENG_STAGES, getBentengStage, type BentengStageDef } from './levels';
import { BentengRusuhRenderer } from './renderer';
import {
  FIXED_DT,
  buildBentengSummary,
  computeBentengResults,
  createBentengRusuhState,
  getBentengPlayerProgressPct,
  getBentengPrimaryMode,
  getBentengSecondaryMode,
  setBentengPlayerStick,
  stepBentengRusuh,
  triggerBentengJumpOrDive,
  triggerBentengShoveOrSmash,
  type BentengAwardEntry,
  type BentengMatchSummary,
  type BentengRusuhState,
  type BentengSimEvent,
} from './simulation';

export {
  BENTENG_MODES,
  BENTENG_RUSUH_CONFIG,
  BENTENG_STAGES,
  getBentengStage,
  getSelectedBentengMode,
  getSelectedBentengStageId,
  setSelectedBentengMode,
  setSelectedBentengStageId,
};
export type {
  BentengAwardEntry,
  BentengMatchSummary,
  BentengModeId,
  BentengRusuhConfig,
  BentengStageDef,
  BentengStageId,
};

type Phase = 'idle' | 'countdown' | 'playing' | 'finished';

const HOW_TO_PLAY = [
  '1. Arahkan Joystick untuk berlari menembus 3 zona rintangan sampai Gerbang Raja!',
  '2. Tombol A (⬆️ LOMPAT -> 🦅 TERJANG): lompati celah batu, bola merah & palang putar; tekan lagi di udara buat Terjang Dive!',
  '3. Tombol B (💥 DORONG / 🚪 DOBRAK): senggol lawan biar nyebur ke kolam lumpur atau dobrak pintu misteri di depanmu!',
].join('\n');

let lastBentengSummary: BentengMatchSummary | null = null;

export function getLastBentengRusuhSummary(): BentengMatchSummary | null {
  return lastBentengSummary;
}

export class BentengRusuhGame implements GameModule<HTMLElement> {
  readonly meta: GameMeta = {
    id: 'benteng-rusuh',
    name: 'Benteng Rusuh 3D',
    tagline: 'Estafet halang rintang ala Benteng Takeshi & Wipeout di atas kolam lumpur!',
    description:
      'Lomba estafet rintangan 3D ala Benteng Takeshi & Wipeout untuk 2–8 pemain! Lompati batu jebakan licin dan Bola Merah memantul, hindari palang putar busa, piston dinding & batu menggelinding, senggol teman biar nyebur, lalu dobrak Pintu Misteri menuju Gerbang Raja di 4 benteng 3D: Istana Lumpur Takeshi, Taman Air Bola Merah, Benteng Naga Kawah, & Kastil Es Licin!',
    howToPlay: HOW_TO_PLAY,
    minPlayers: 2,
    maxPlayers: 8,
    estimatedSeconds: 85,
    controllerType: 'joystick+2buttons',
    badge: '🏯 3D Halang Rintang',
    accentColor: '#DC2626',
    previewImage: '/previews/benteng-rusuh.jpg',
  };

  private readonly config: BentengRusuhConfig;
  private readonly explicitStageId?: BentengStageId;
  private readonly explicitMode?: BentengModeId;
  private readonly renderer = new BentengRusuhRenderer();
  private readonly audio = new BentengRusuhAudioEngine();

  private hooks: GameHostHooks | null = null;
  private state: BentengRusuhState | null = null;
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
    configOverrides: Partial<BentengRusuhConfig> = {},
    stageId?: BentengStageId,
    mode?: BentengModeId,
  ) {
    this.config = { ...BENTENG_RUSUH_CONFIG, ...configOverrides };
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
    const stageId = this.explicitStageId ?? getSelectedBentengStageId();
    const mode = this.explicitMode ?? getSelectedBentengMode();
    const seed = generateMatchSeed();

    this.state = createBentengRusuhState(players, {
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
    lastBentengSummary = null;

    const modeDef = BENTENG_MODES.find((m) => m.id === mode) ?? BENTENG_MODES[0]!;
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
      setBentengPlayerStick(this.state, playerId, input.x, input.y);
      return;
    }

    if (input.type === 'button' && input.pressed) {
      const events: BentengSimEvent[] = [];
      if (input.buttonId === 'a' || input.buttonId === 'jump') {
        triggerBentengJumpOrDive(this.state, playerId, events);
      } else if (input.buttonId === 'b' || input.buttonId === 'action') {
        triggerBentengShoveOrSmash(this.state, playerId, events);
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
        const modeDef = BENTENG_MODES.find((m) => m.id === this.state!.mode) ?? BENTENG_MODES[0]!;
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
      const events: BentengSimEvent[] = [];
      while (this.accumulator >= FIXED_DT) {
        stepBentengRusuh(this.state, FIXED_DT, events);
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
        this.finalResults = computeBentengResults(this.state);
        lastBentengSummary = buildBentengSummary(this.state);
        this.audio.playRaceOver();
        this.pushPlayerHuds();
      }
      return;
    }

    if (this.phase === 'finished' && !this.completedSent) {
      this.finishDelayTimer += clampedDt;
      if (this.finishDelayTimer >= 1.25) {
        this.completedSent = true;
        this.hooks?.onGameComplete(this.finalResults);
      }
    }
  }

  private processEvents(events: BentengSimEvent[]): void {
    if (!this.state) return;
    for (const evt of events) {
      switch (evt.type) {
        case 'jump':
          this.audio.playJump();
          break;
        case 'dive':
          this.audio.playDive();
          this.hooks?.sendFeedback({ type: 'haptic', pattern: [22] }, evt.playerId);
          break;
        case 'shove':
          this.audio.playShove(evt.targetId !== null);
          if (evt.targetId) {
            this.renderer.spawnBurst(evt.x, evt.y, evt.z, '#F97316', 10, 7.5);
            this.hooks?.sendFeedback({ type: 'haptic', pattern: [24] }, evt.attackerId);
            this.hooks?.sendFeedback({ type: 'haptic', pattern: [55] }, evt.targetId);
          }
          break;
        case 'bounce_ball':
          this.audio.playBounceBall();
          this.renderer.spawnBurst(evt.x, evt.y, evt.z, '#FACC15', 10, 7.2);
          this.hooks?.sendFeedback({ type: 'haptic', pattern: [26, 15, 26] }, evt.playerId);
          break;
        case 'stone_sink':
          this.audio.playStoneSink();
          this.renderer.spawnBurst(evt.x, evt.y, evt.z, this.state.stage.splashColorHex, 8, 5.5);
          break;
        case 'door_break':
          this.audio.playDoorBreak();
          this.renderer.spawnBurst(evt.x, evt.y, evt.z, '#FDE68A', 16, 9.5);
          this.hooks?.sendFeedback({ type: 'haptic', pattern: [32, 16, 40] }, evt.playerId);
          break;
        case 'door_bonk':
          this.audio.playDoorBonk();
          this.renderer.spawnBurst(evt.x, evt.y, evt.z, '#EF4444', 8, 6.5);
          this.hooks?.sendFeedback({ type: 'haptic', pattern: [65] }, evt.playerId);
          break;
        case 'hazard_hit':
          this.audio.playHazardHit();
          this.renderer.spawnBurst(evt.x, evt.y, evt.z, '#FB923C', 11, 8.2);
          this.hooks?.sendFeedback({ type: 'haptic', pattern: [60, 20, 45] }, evt.playerId);
          break;
        case 'coin_collect':
          this.audio.playCoin(evt.golden);
          this.renderer.spawnBurst(
            evt.x,
            evt.y,
            evt.z,
            evt.golden ? '#FACC15' : '#FB923C',
            10,
            6.5,
          );
          this.hooks?.sendFeedback({ type: 'haptic', pattern: [18] }, evt.playerId);
          break;
        case 'splash':
          this.audio.playSplash();
          this.renderer.spawnSplash(
            evt.x,
            evt.z,
            this.state.stage.splashColorHex,
            this.state.config.liquidSurfaceY,
          );
          this.hooks?.sendFeedback({ type: 'haptic', pattern: [85, 30, 85] }, evt.playerId);
          if (evt.creditPlayerId) {
            this.hooks?.sendFeedback({ type: 'haptic', pattern: [28, 16, 36] }, evt.creditPlayerId);
          }
          break;
        case 'checkpoint':
          this.audio.playCheckpoint();
          this.hooks?.sendFeedback({ type: 'haptic', pattern: [22, 14, 34] }, evt.playerId);
          break;
        case 'player_finish':
          this.audio.playPlayerFinish();
          this.renderer.spawnBurst(
            0,
            this.state.stage.finishY + 2.0,
            this.state.stage.finishZ,
            '#FACC15',
            22,
            10,
          );
          this.hooks?.sendFeedback({ type: 'haptic', pattern: [40, 20, 40, 20, 75] }, evt.playerId);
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
    const sorted = computeBentengResults(this.state);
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
        : Math.max(0, Math.ceil(this.state.config.maxMatchSec - this.state.elapsed));

    const isGrace = this.state.firstFinishElapsed !== null;

    for (const p of this.state.players) {
      const primary = getBentengPrimaryMode(this.state, p.id);
      const secondary = getBentengSecondaryMode(this.state, p.id);
      const pct = getBentengPlayerProgressPct(this.state, p);
      const zoneNum = p.z < 45 ? 1 : p.z < 90 ? 2 : 3;
      const livesLabel = this.state.mode === 'gugur' ? `${p.lives}` : 'inf';

      const head = !p.alive
        ? `💦 Gugur di ${this.state.stage.liquidLabel}!`
        : p.finished
          ? `👑 Finis Peringkat #${p.finishRank}!`
          : p.respawnTimer > 0
            ? `💦 Nyebur! Muncul di CP ${p.lastCheckpointIdx}...`
            : p.turboTimer > 0
              ? '⚡ TURBO LAMPION AKTIF!'
              : isGrace
                ? '🔥 GERBANG MAU TUTUP! KEJAR!'
                : `🏯 Zona ${zoneNum}/3 · ${pct}%`;

      this.hooks.sendFeedback(
        {
          type: 'arena:state',
          phase: 'playing',
          alive: p.alive,
          aliveCount,
          totalPlayers: this.state.players.length,
          timeLeftSec: timeLeft,
          arenaScalePct: pct,
          pushCooldownMs: Math.round(p.shoveCooldown * 1000),
          pushCooldownTotalMs: Math.round(this.config.shoveCooldownSec * 1000),
          knockouts: p.shoveKnockouts,
          coins: Math.round(p.score),
          rank: rankMap.get(p.id) ?? 1,
          isRush: isGrace || p.turboTimer > 0,
          stunned: p.stunTimer > 0 || p.respawnTimer > 0,
          lastEvent: `${head}|${primary}|${secondary}|${pct}|${livesLabel}|${p.turboTimer > 0 ? '1' : '0'}|${p.finished ? '1' : '0'}`,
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
      return computeBentengResults(this.state);
    }
    return this.finalResults;
  }
}

export default new BentengRusuhGame();
