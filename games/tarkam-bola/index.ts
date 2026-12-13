import type {
  GameHostHooks,
  GameMeta,
  GameModule,
  GameResult,
  PlayerInputData,
  PlayerPublic,
} from '@ramean/shared';
import { generateMatchSeed } from '../_shared/prng';
import { TarkamBolaAudioEngine } from './audio';
import {
  TARKAM_BOLA_CONFIG,
  TARKAM_MODES,
  getSelectedTarkamArenaId,
  getSelectedTarkamMode,
  setSelectedTarkamArenaId,
  setSelectedTarkamMode,
  type TarkamArenaId,
  type TarkamBolaConfig,
  type TarkamModeDef,
  type TarkamModeId,
} from './config';
import { TARKAM_ARENAS, getTarkamArena, type TarkamArenaDef } from './levels';
import { TarkamBolaRenderer } from './renderer';
import {
  FIXED_DT,
  buildTarkamSummary,
  computeTarkamResults,
  createTarkamBolaState,
  getTarkamPrimaryMode,
  getTarkamSecondaryMode,
  setTarkamPlayerStick,
  stepTarkamBola,
  triggerTarkamJumpOrHeader,
  triggerTarkamPrimaryAction,
  type TarkamAwardEntry,
  type TarkamBolaState,
  type TarkamMatchSummary,
  type TarkamPrimaryMode,
  type TarkamSecondaryMode,
  type TarkamSimEvent,
  type TarkamTeam,
} from './simulation';

export {
  TARKAM_ARENAS,
  TARKAM_BOLA_CONFIG,
  TARKAM_MODES,
  getSelectedTarkamArenaId,
  getSelectedTarkamMode,
  getTarkamArena,
  setSelectedTarkamArenaId,
  setSelectedTarkamMode,
};
export type {
  TarkamArenaDef,
  TarkamArenaId,
  TarkamAwardEntry,
  TarkamBolaConfig,
  TarkamMatchSummary,
  TarkamModeDef,
  TarkamModeId,
  TarkamPrimaryMode,
  TarkamSecondaryMode,
  TarkamTeam,
};

type Phase = 'idle' | 'countdown' | 'playing' | 'finished';

const HOW_TO_PLAY = [
  '1. Joystick kiri untuk lari, giring bola otomatis, dan arahkan tendangan ke gawang lawan!',
  '2. Tombol A: ⚽ TENDANG saat dekat bola (berubah jadi 🔥 TENDANGAN API saat meter penuh!), 💥 TEKEL saat dekat lawan, atau 💨 SPRINT!',
  '3. Tombol B: ⬆️ LOMPAT & 🗣️ SUNDUL SALTO untuk menyambar bola udara dan cetak gol spektakuler!',
].join('\n');

let lastTarkamSummary: TarkamMatchSummary | null = null;

export function getLastTarkamBolaSummary(): TarkamMatchSummary | null {
  return lastTarkamSummary;
}

export class TarkamBolaGame implements GameModule<HTMLElement> {
  readonly meta: GameMeta = {
    id: 'tarkam-bola',
    name: 'Tarkam Bola 3D',
    tagline: 'Sepak bola tarkam 3D rusuh: Tendangan Api, sundulan salto, & Golden Goal!',
    description:
      'Duel sepak bola 3D Tim Merah vs Tim Biru untuk 2–8 pemain! Giring bola, lepaskan Tendangan Api membara, lakukan sundulan salto dari trampolin, tekel lawan, dan kuasai 4 stadion 3D (Lapangan Kampung RT, Pantai Bali Senja, Futsal Atap Kota, & Stadion Es Kutub) di Mode Laga Tim atau Bola Rusuh!',
    howToPlay: HOW_TO_PLAY,
    minPlayers: 2,
    maxPlayers: 8,
    estimatedSeconds: 100,
    controllerType: 'joystick+2buttons',
    badge: '⚽ 3D Soccer Party',
    accentColor: '#16A34A',
    previewImage: '/previews/tarkam-bola.jpg',
  };

  private readonly config: TarkamBolaConfig;
  private readonly explicitArenaId?: TarkamArenaId;
  private readonly explicitMode?: TarkamModeId;
  private readonly renderer = new TarkamBolaRenderer();
  private readonly audio = new TarkamBolaAudioEngine();

  private hooks: GameHostHooks | null = null;
  private state: TarkamBolaState | null = null;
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
    configOverrides: Partial<TarkamBolaConfig> = {},
    arenaId?: TarkamArenaId,
    mode?: TarkamModeId,
  ) {
    this.config = { ...TARKAM_BOLA_CONFIG, ...configOverrides };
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
    const arenaId = this.explicitArenaId ?? getSelectedTarkamArenaId();
    const mode = this.explicitMode ?? getSelectedTarkamMode();
    const seed = generateMatchSeed();

    this.state = createTarkamBolaState(players, {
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
    this.finishDelayTimer = 0;
    this.finalResults = [];
    this.completedSent = false;
    lastTarkamSummary = null;

    this.hooks?.sendFeedback({
      type: 'arena:countdown',
      secondsLeft: Math.ceil(this.config.countdownSec),
      gameName: this.meta.name,
      instructions: `${this.state.arena.emoji} ${this.state.arena.name}: ${this.state.arena.mechanicSummary}`,
    });

    this.render();
  }

  onInput(playerId: string, input: PlayerInputData): void {
    if (!this.state || this.phase !== 'playing') return;

    if (input.type === 'joystick') {
      setTarkamPlayerStick(this.state, playerId, input.x, input.y);
      return;
    }

    if (input.type === 'button' && input.pressed) {
      const events: TarkamSimEvent[] = [];
      if (input.buttonId === 'a' || input.buttonId === 'action') {
        triggerTarkamPrimaryAction(this.state, playerId, events);
      } else if (input.buttonId === 'b' || input.buttonId === 'jump') {
        triggerTarkamJumpOrHeader(this.state, playerId, events);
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
        this.hooks?.sendFeedback({
          type: 'arena:countdown',
          secondsLeft: secsLeft,
          gameName: this.meta.name,
          instructions: `${this.state.arena.emoji} ${this.state.arena.name}: ${this.state.arena.mechanicSummary}`,
        });
      }
      if (this.phaseElapsed >= this.config.countdownSec) {
        this.phase = 'playing';
        this.hooks?.playSfx('go');
        this.audio.playWhistle();
        this.pushPlayerHuds();
      }
      return;
    }

    if (this.phase === 'playing') {
      this.accumulator = Math.min(0.2, this.accumulator + clampedDt);
      const events: TarkamSimEvent[] = [];
      while (this.accumulator >= FIXED_DT) {
        stepTarkamBola(this.state, FIXED_DT, events);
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
        this.finalResults = computeTarkamResults(this.state);
        lastTarkamSummary = buildTarkamSummary(this.state);
        this.audio.playRoundWin();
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

  private processEvents(events: TarkamSimEvent[]): void {
    if (!this.state) return;
    for (const evt of events) {
      switch (evt.type) {
        case 'kick':
          this.audio.playKick();
          this.hooks?.sendFeedback({ type: 'haptic', pattern: [22] }, evt.playerId);
          break;
        case 'super_kick':
          this.audio.playSuperKick();
          this.hooks?.sendFeedback({ type: 'haptic', pattern: [45, 25, 65] }, evt.playerId);
          break;
        case 'header':
          this.audio.playHeader();
          this.hooks?.sendFeedback({ type: 'haptic', pattern: [28, 15, 28] }, evt.playerId);
          break;
        case 'tackle':
          this.audio.playTackle();
          this.hooks?.sendFeedback({ type: 'haptic', pattern: [30] }, evt.playerId);
          this.hooks?.sendFeedback({ type: 'haptic', pattern: [65, 30, 55] }, evt.victimId);
          break;
        case 'sprint':
          this.audio.playJump();
          break;
        case 'jump':
          this.audio.playJump();
          break;
        case 'bounce':
          this.audio.playBounce();
          break;
        case 'save':
          this.audio.playSave();
          this.hooks?.sendFeedback({ type: 'haptic', pattern: [35, 20, 45] }, evt.playerId);
          break;
        case 'goal':
          this.audio.playGoal();
          for (const p of this.state.players) {
            const pattern = p.team === evt.scoringTeam ? [40, 25, 60, 25, 80] : [90];
            this.hooks?.sendFeedback({ type: 'haptic', pattern }, p.id);
          }
          break;
        case 'pickup':
          this.audio.playPickup();
          this.hooks?.sendFeedback({ type: 'haptic', pattern: [25, 15, 30] }, evt.playerId);
          break;
        case 'bomb_boom':
          this.audio.playBombBoom();
          for (const p of this.state.players) {
            this.hooks?.sendFeedback({ type: 'haptic', pattern: [90, 30, 90] }, p.id);
          }
          break;
        case 'whistle':
          this.audio.playWhistle();
          break;
      }
    }
  }

  private pushPlayerHuds(): void {
    if (!this.state || !this.hooks) return;
    const sorted = computeTarkamResults(this.state);
    const rankMap = new Map(sorted.map((r) => [r.playerId, r.rank]));
    const { redScore, blueScore } = this.state;

    for (const p of this.state.players) {
      const primary = getTarkamPrimaryMode(this.state, p.id);
      const secondary = getTarkamSecondaryMode(this.state, p.id);
      const superPct = Math.max(0, Math.min(100, Math.round(p.superCharge)));
      const teamLabel = p.team === 'red' ? '🔴 TIM MERAH' : '🔵 TIM BIRU';
      const head =
        superPct >= 100
          ? `${teamLabel} · 🔥 SUPER SIAP!`
          : this.state.overtime
            ? `${teamLabel} · ⚡ GOLDEN GOAL!`
            : `${teamLabel} · ⚽ ${redScore} - ${blueScore}`;

      this.hooks.sendFeedback(
        {
          type: 'arena:state',
          phase: 'playing',
          alive: true,
          aliveCount: this.state.players.length,
          totalPlayers: this.state.players.length,
          timeLeftSec: this.state.overtime
            ? Math.ceil(this.state.overtimeRemaining)
            : Math.ceil(this.state.timeRemaining),
          arenaScalePct: 100,
          pushCooldownMs: Math.round(p.actionCooldown * 1000),
          pushCooldownTotalMs: Math.round(p.actionCooldownTotal * 1000),
          knockouts: p.goals,
          coins: Math.round(p.score),
          rank: rankMap.get(p.id) ?? 1,
          isRush: Boolean(
            this.state.overtime || p.superCharge >= 100 || this.state.goalCelebrationTimer > 0,
          ),
          stunned: p.stunTimer > 0,
          lastEvent: `${head}|${primary}|${secondary}|${p.team}|${superPct}|${redScore}-${blueScore}`,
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
      return computeTarkamResults(this.state);
    }
    return this.finalResults;
  }
}

export default new TarkamBolaGame();
