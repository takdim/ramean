import type {
  GameHostHooks,
  GameMeta,
  GameModule,
  GameResult,
  PlayerInputData,
  PlayerPublic,
} from '@ramean/shared';
import { generateMatchSeed } from '../_shared/prng';
import { Lomba17AudioEngine } from './audio';
import {
  LOMBA_17_CONFIG,
  LOMBA_MODES,
  getSelectedLombaMode,
  getSelectedLombaStageId,
  setSelectedLombaMode,
  setSelectedLombaStageId,
  type Lomba17Config,
  type LombaModeId,
  type LombaStageId,
} from './config';
import { LOMBA_STAGES, getLombaStage, type LombaStageDef } from './levels';
import { Lomba17Renderer } from './renderer';
import {
  FIXED_DT,
  buildLombaSummary,
  computeLombaResults,
  createLomba17State,
  getLombaPrimaryMode,
  getLombaSecondaryMode,
  setLombaPlayerStick,
  stepLomba17,
  triggerLombaJumpOrDive,
  triggerLombaShoveOrSprint,
  type Lomba17State,
  type LombaAwardEntry,
  type LombaMatchSummary,
  type LombaSimEvent,
} from './simulation';

export {
  LOMBA_17_CONFIG,
  LOMBA_MODES,
  LOMBA_STAGES,
  getLombaStage,
  getSelectedLombaMode,
  getSelectedLombaStageId,
  setSelectedLombaMode,
  setSelectedLombaStageId,
};
export type {
  Lomba17Config,
  LombaAwardEntry,
  LombaMatchSummary,
  LombaModeId,
  LombaStageDef,
  LombaStageId,
};

type Phase = 'idle' | 'countdown' | 'playing' | 'finished';

const HOW_TO_PLAY = [
  '1. Joystick kiri buat lari & belok menembus lintasan rintangan 17-an 3D!',
  '2. Tombol A (⬆️ LOMPAT / 🦅 DIVE): lompat tinggi, tekan lagi di udara untuk Terjang Dive melewati jurang!',
  '3. Tombol B (💥 DORONG / 💨 SPRINT): sikut lawan di pinggir jurang atau sprint dobrak Pintu Gebuk!',
].join('\n');

let lastLombaSummary: LombaMatchSummary | null = null;

export function getLastLomba17Summary(): LombaMatchSummary | null {
  return lastLombaSummary;
}

export class Lomba17Game implements GameModule<HTMLElement> {
  readonly meta: GameMeta = {
    id: 'lomba-17an',
    name: 'Lomba 17-an 3D',
    tagline: 'Lari rintangan ala Fall Guys 17 Agustus: balok putar, jembatan kaca, kipas angin, & rebut mahkota!',
    description:
      'Party game balap rintangan 3D untuk 2–8 pemain! Lompat & Dive udara, dorong lawan, dobrak pintu gebuk, dan lewati 4 arena karnaval 17-an (Lintasan Kampung RT, Jembatan Kaca & Bambu, Karnaval Angin Malam, dan Puncak Rebut Mahkota) dalam Mode Turnamen 3 Babak atau Lomba Cepat!',
    howToPlay: HOW_TO_PLAY,
    minPlayers: 2,
    maxPlayers: 8,
    estimatedSeconds: 120,
    controllerType: 'joystick+2buttons',
    badge: '🇮🇩 3D Rintangan',
    accentColor: '#E63946',
    previewImage: '/previews/lomba-17an.jpg',
  };

  private readonly config: Lomba17Config;
  private readonly explicitStageId?: LombaStageId;
  private readonly explicitMode?: LombaModeId;
  private readonly renderer = new Lomba17Renderer();
  private readonly audio = new Lomba17AudioEngine();

  private hooks: GameHostHooks | null = null;
  private state: Lomba17State | null = null;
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
    configOverrides: Partial<Lomba17Config> = {},
    stageId?: LombaStageId,
    mode?: LombaModeId,
  ) {
    this.config = { ...LOMBA_17_CONFIG, ...configOverrides };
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
    const stageId = this.explicitStageId ?? getSelectedLombaStageId();
    const mode = this.explicitMode ?? getSelectedLombaMode();
    const seed = generateMatchSeed();

    this.state = createLomba17State(players, {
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
    lastLombaSummary = null;

    this.hooks?.sendFeedback({
      type: 'arena:countdown',
      secondsLeft: Math.ceil(this.config.countdownSec),
      gameName: this.meta.name,
      instructions: `${this.state.stage.emoji} ${this.state.stage.name}: ${this.state.stage.mechanicSummary}`,
    });

    this.render();
  }

  onInput(playerId: string, input: PlayerInputData): void {
    if (!this.state || this.phase !== 'playing') return;

    if (input.type === 'joystick') {
      setLombaPlayerStick(this.state, playerId, input.x, input.y);
      return;
    }

    if (input.type === 'button' && input.pressed) {
      const events: LombaSimEvent[] = [];
      if (input.buttonId === 'a' || input.buttonId === 'jump') {
        triggerLombaJumpOrDive(this.state, playerId, events);
      } else if (input.buttonId === 'b' || input.buttonId === 'action') {
        triggerLombaShoveOrSprint(this.state, playerId, events);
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
      const remaining = Math.max(0, this.config.countdownSec - this.phaseElapsed);
      const ceilSec = Math.ceil(remaining);
      if (ceilSec !== this.lastBroadcastSecond && ceilSec > 0) {
        this.lastBroadcastSecond = ceilSec;
        this.hooks?.sendFeedback({
          type: 'arena:countdown',
          secondsLeft: ceilSec,
          gameName: this.meta.name,
          instructions: `${this.state.stage.emoji} ${this.state.stage.name}: ${this.state.stage.mechanicSummary}`,
        });
      }
      if (remaining <= 0) {
        this.phase = 'playing';
        this.phaseElapsed = 0;
        this.hooks?.playSfx('go');
        this.syncPlayerHuds();
      }
      return;
    }

    if (this.phase === 'playing') {
      this.accumulator += clampedDt;
      while (this.accumulator >= FIXED_DT) {
        const events = stepLomba17(this.state, FIXED_DT);
        this.processEvents(events);
        this.accumulator -= FIXED_DT;
        if (this.state.finished) break;
      }

      this.hudSyncTimer += clampedDt;
      if (this.hudSyncTimer >= 0.14) {
        this.hudSyncTimer = 0;
        this.syncPlayerHuds();
      }

      if (this.state.finished) {
        this.phase = 'finished';
        this.finishDelayTimer = 1.6;
        this.finalResults = computeLombaResults(this.state);
        lastLombaSummary = buildLombaSummary(this.state);
        this.syncPlayerHuds();
      }
      return;
    }

    if (this.phase === 'finished') {
      this.finishDelayTimer -= clampedDt;
      if (this.finishDelayTimer <= 0 && !this.completedSent) {
        this.completedSent = true;
        this.hooks?.onGameComplete(this.finalResults);
      }
    }
  }

  render(): void {
    if (!this.state || this.phase === 'idle') return;
    if (this.phase === 'countdown') {
      const remaining = Math.max(0, this.config.countdownSec - this.phaseElapsed);
      this.renderer.render(this.state, {
        phase: 'countdown',
        countdownSec: remaining,
        dt: this.lastDt,
      });
    } else {
      this.renderer.render(this.state, {
        phase: this.phase === 'finished' ? 'finished' : 'playing',
        dt: this.lastDt,
      });
    }
  }

  getResults(): GameResult[] {
    if (this.finalResults.length > 0) return this.finalResults;
    if (!this.state) return [];
    return computeLombaResults(this.state);
  }

  private processEvents(events: LombaSimEvent[]): void {
    if (!this.hooks) return;
    for (const ev of events) {
      switch (ev.type) {
        case 'jump':
          this.audio.playJump();
          break;
        case 'dive':
          this.audio.playDive();
          this.hooks.sendFeedback({ type: 'haptic', pattern: [18, 12, 22] }, ev.playerId);
          break;
        case 'shove':
          this.audio.playShove();
          this.renderer.triggerShake(0.26);
          this.hooks.sendFeedback({ type: 'haptic', pattern: [32, 16, 36] }, ev.playerId);
          break;
        case 'sprint':
          this.audio.playSprint();
          break;
        case 'bonk':
          this.audio.playBonk();
          this.renderer.triggerShake(0.32);
          this.hooks.sendFeedback({ type: 'haptic', pattern: [65, 25, 65] }, ev.playerId);
          break;
        case 'trampoline':
          this.audio.playTrampoline();
          this.hooks.sendFeedback({ type: 'haptic', pattern: [24, 14, 34] }, ev.playerId);
          break;
        case 'glass_break':
          this.audio.playGlassBreak();
          this.renderer.triggerShake(0.24);
          this.hooks.sendFeedback({ type: 'haptic', pattern: [50, 20, 50] }, ev.playerId);
          break;
        case 'door_break':
          this.audio.playDoorBreak();
          this.renderer.triggerShake(0.2);
          this.hooks.sendFeedback({ type: 'haptic', pattern: [28] }, ev.playerId);
          break;
        case 'door_bump':
          this.audio.playDoorBump();
          this.renderer.triggerShake(0.22);
          this.hooks.sendFeedback({ type: 'haptic', pattern: [55] }, ev.playerId);
          break;
        case 'fall':
          this.audio.playSplash();
          this.hooks.sendFeedback({ type: 'haptic', pattern: [75, 30, 60] }, ev.playerId);
          break;
        case 'checkpoint':
          this.audio.playCheckpoint();
          this.hooks.sendFeedback({ type: 'haptic', pattern: [25, 18, 35] }, ev.playerId);
          break;
        case 'pickup_star':
          this.audio.playStar();
          this.hooks.sendFeedback({ type: 'haptic', pattern: [20] }, ev.playerId);
          break;
        case 'pickup_jamu':
          this.audio.playJamu();
          this.hooks.sendFeedback({ type: 'haptic', pattern: [22, 14, 32] }, ev.playerId);
          break;
        case 'player_finish':
          this.audio.playFinish(ev.crown);
          this.renderer.triggerShake(ev.crown ? 0.42 : 0.2);
          this.hooks.sendFeedback({ type: 'haptic', pattern: [40, 20, 60, 20, 80] }, ev.playerId);
          break;
        case 'round_complete':
          this.audio.playRoundComplete();
          break;
      }
    }
  }

  private syncPlayerHuds(): void {
    if (!this.state || !this.hooks) return;
    const results = computeLombaResults(this.state);
    const rankMap = new Map(results.map((r) => [r.playerId, r.rank]));
    const activeCount = this.state.players.filter((p) => !p.finishedRound).length;
    const timeDisplay =
      this.state.graceTimer !== null
        ? Math.ceil(this.state.graceTimer)
        : Math.ceil(this.state.roundTimeLeft);

    for (const p of this.state.players) {
      const primary = getLombaPrimaryMode(p);
      const secondary = getLombaSecondaryMode(this.state, p);
      const progressPct = Math.max(
        0,
        Math.min(100, Math.round((p.z / this.state.stage.courseLength) * 100)),
      );
      const statusIcon = p.finishedRound
        ? '🏁'
        : p.jamuTimer > 0
          ? '🥤'
          : this.state.stage.emoji;
      const statusText = p.finishedRound
        ? `Finis #${p.finishOrder} · Babak ${this.state.roundIndex + 1}/${this.state.totalRounds}`
        : `Babak ${this.state.roundIndex + 1}/${this.state.totalRounds} · ${progressPct}%`;

      // Encoded suffix for DualButtonController: "<icon> <text>|lomba:<primary>:<secondary>:<finished|racing>"
      const lastEvent = `${statusIcon} ${statusText}|lomba:${primary}:${secondary}:${p.finishedRound ? 'finished' : 'racing'}`;

      this.hooks.sendFeedback(
        {
          type: 'arena:state',
          phase: 'playing',
          alive: !p.finishedRound && !this.state.roundComplete,
          aliveCount: activeCount,
          totalPlayers: this.state.players.length,
          timeLeftSec: Math.max(0, timeDisplay),
          arenaScalePct: progressPct,
          pushCooldownMs: Math.round(p.shoveCooldown * 1000),
          pushCooldownTotalMs: Math.round(this.config.shoveCooldownSec * 1000),
          knockouts: p.shovesLanded,
          coins: Math.round(p.score),
          rank: rankMap.get(p.id) ?? 1,
          isRush: this.state.graceTimer !== null || p.jamuTimer > 0,
          stunned: p.stunTimer > 0,
          lastEvent,
        },
        p.id,
      );
    }
  }

  end(): void {
    this.phase = 'idle';
    this.renderer.dispose();
    this.audio.dispose();
    this.state = null;
    this.hooks = null;
  }
}

const lomba17Game = new Lomba17Game();
export default lomba17Game;
