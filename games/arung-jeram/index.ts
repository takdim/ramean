import type {
  GameHostHooks,
  GameMeta,
  GameModule,
  GameResult,
  PlayerInputData,
  PlayerPublic,
} from '@ramean/shared';
import { generateMatchSeed } from '../_shared/prng';
import { ArungAudioEngine } from './audio';
import {
  ARUNG_JERAM_CONFIG,
  getSelectedArungMode,
  getSelectedArungRiverId,
  type ArungJeramConfig,
  type ArungModeId,
  type RiverId,
} from './config';
import { getArungRiver } from './levels';
import { ArungJeramRenderer } from './renderer';
import {
  buildArungSummary,
  computeArungResults,
  computeArungStars,
  createArungState,
  getArungContextActions,
  getPlayerRaft,
  getSoloRaceRank,
  setArungSecondaryB,
  setArungStick,
  stepArungSimulation,
  triggerArungPrimaryA,
  type ArungMatchSummary,
  type ArungSimEvent,
  type ArungState,
} from './simulation';

const HOW_TO_PLAY = [
  '1. Joystick geser beban badan untuk belok & imbangi perahu (tarik ke bawah + A untuk REM!).',
  '2. Tap A untuk DAYUNG! Kayuh kompak bareng teman memicu ⚡ TURBO yang bisa mendobrak kayu.',
  '3. Tap B untuk 🌊 LOMPAT OMBAK 3D, 🪣 TIMBA AIR saat tergenang, 💥 USIR BUAYA, atau tahan & lepas B buat lempar 🛟 PELAMPUNG 3D saat teman nyebur!',
].join('\n');

let lastArungSummary: ArungMatchSummary | null = null;

export function getLastArungSummary(): ArungMatchSummary | null {
  return lastArungSummary;
}

export class ArungJeramGame implements GameModule<HTMLElement> {
  readonly meta: GameMeta = {
    id: 'arung-jeram',
    name: 'Arung Jeram',
    tagline: 'Dayung kompak 3D di 5 sungai deras! Lompati air terjun, timba air, & lempar pelampung!',
    description:
      'Petualangan perahu karet 3D untuk 2–6 pemain di 5 sungai bertema! Kayuh kiri-kanan seirama untuk turbo dobrak kayu, lompat 3D melewati batu & air terjun, usir buaya pakai dayung, timba air biar tak terbalik, dan lempar pelampung 3D untuk menyelamatkan teman yang nyebur!',
    howToPlay: HOW_TO_PLAY,
    minPlayers: 2,
    maxPlayers: 6,
    estimatedSeconds: ARUNG_JERAM_CONFIG.matchDurationSec,
    controllerType: 'joystick+2buttons',
    badge: '🚣 3D Co-op',
    accentColor: '#00B4D8',
  };

  private readonly config: ArungJeramConfig;
  private readonly explicitRiverId?: RiverId;
  private readonly explicitMode?: ArungModeId;
  private readonly renderer = new ArungJeramRenderer();
  private readonly audio = new ArungAudioEngine();

  private hooks: GameHostHooks | null = null;
  private state: ArungState | null = null;
  private accumulator = 0;
  private feedbackTimer = 0;
  private completedSent = false;

  constructor(
    configOverrides: Partial<ArungJeramConfig> = {},
    riverId?: RiverId,
    mode?: ArungModeId,
  ) {
    this.config = { ...ARUNG_JERAM_CONFIG, ...configOverrides };
    this.explicitRiverId = riverId;
    this.explicitMode = mode;
  }

  mount(container: HTMLElement, hooks: GameHostHooks): void {
    this.hooks = hooks;
    this.renderer.mount(container);
  }

  start(players: PlayerPublic[]): void {
    const seed = generateMatchSeed();
    const riverId = this.explicitRiverId ?? getSelectedArungRiverId();
    const mode = this.explicitMode ?? getSelectedArungMode();
    const river = getArungRiver(riverId);

    this.state = createArungState(players, river, mode, seed, this.config);
    this.accumulator = 0;
    this.feedbackTimer = 0;
    this.completedSent = false;
    lastArungSummary = null;
    this.renderer.resetVisuals();

    this.hooks?.playSfx('countdown');
    this.hooks?.sendFeedback({
      type: 'arena:countdown',
      secondsLeft: Math.ceil(this.config.countdownSec),
      gameName: `${this.meta.name} · ${river.name}`,
      instructions: HOW_TO_PLAY,
    });
  }

  onInput(playerId: string, data: PlayerInputData): void {
    if (!this.state) return;

    if (data.type === 'joystick') {
      setArungStick(this.state, playerId, data.x, data.y);
      return;
    }

    if (data.type === 'button') {
      if ((data.buttonId === 'a' || data.buttonId === 'push') && data.pressed) {
        const evs = triggerArungPrimaryA(this.state, playerId);
        this.handleEvents(evs);
        this.broadcastHud();
      } else if (data.buttonId === 'b') {
        const evs = setArungSecondaryB(this.state, playerId, data.pressed);
        this.handleEvents(evs);
        this.broadcastHud();
      }
    }
  }

  update(rawDt: number): void {
    if (!this.state || this.state.phase === 'finished') return;
    const clampedDt = Math.min(Math.max(0, rawDt), this.config.maxAccumulatorDt);
    this.accumulator += clampedDt;

    const state = this.state;
    const fixedDt = this.config.fixedDt;
    while (this.accumulator >= fixedDt) {
      this.accumulator -= fixedDt;
      const evs = stepArungSimulation(state, fixedDt);
      if (evs.length > 0) {
        this.handleEvents(evs);
      }
      if ((state.phase as string) === 'finished') {
        this.finishMatch();
        break;
      }
    }

    this.feedbackTimer += clampedDt;
    if (this.feedbackTimer >= 0.14) {
      this.feedbackTimer = 0;
      this.broadcastHud();
    }
  }

  render(): void {
    if (!this.state) return;
    this.renderer.render(this.state, this.config.fixedDt);
  }

  end(): void {
    this.renderer.unmount();
    this.state = null;
  }

  getResults(): GameResult[] {
    if (!this.state) return [];
    return computeArungResults(this.state);
  }

  private handleEvents(events: ArungSimEvent[]): void {
    if (!this.state) return;
    this.renderer.spawnEventEffects(events, this.state);

    for (const ev of events) {
      switch (ev.type) {
        case 'countdown_tick':
          this.hooks?.playSfx('countdown');
          this.hooks?.sendFeedback({
            type: 'arena:countdown',
            secondsLeft: ev.secondsLeft,
            gameName: `${this.meta.name} · ${this.state.river.name}`,
            instructions: HOW_TO_PLAY,
          });
          break;
        case 'match_start':
          this.hooks?.playSfx('go');
          this.broadcastHud();
          break;
        case 'paddle':
          this.audio.playPaddle(ev.brake);
          this.hooks?.sendFeedback({ type: 'haptic', pattern: [18] }, ev.playerId);
          break;
        case 'sync_boost':
          this.audio.playSyncBoost();
          this.hooks?.sendFeedback({ type: 'haptic', pattern: [25, 25, 45] });
          break;
        case 'hop':
          this.audio.playHop(ev.superHop);
          this.hooks?.sendFeedback({ type: 'haptic', pattern: ev.superHop ? [35, 20, 45] : [25] });
          break;
        case 'ramp_launch':
          this.audio.playHop(true);
          this.hooks?.sendFeedback({ type: 'haptic', pattern: [30, 20, 40] });
          break;
        case 'bail':
          this.audio.playBail();
          this.hooks?.sendFeedback({ type: 'haptic', pattern: [22] }, ev.playerId);
          break;
        case 'whack':
          this.audio.playWhack();
          this.hooks?.sendFeedback({ type: 'haptic', pattern: [45] }, ev.playerId);
          break;
        case 'rock_hit':
        case 'croc_bite':
        case 'geyser_blast':
          this.audio.playRockHit();
          this.hooks?.sendFeedback({ type: 'haptic', pattern: [75, 30, 75] });
          break;
        case 'log_break':
          this.audio.playLogBreak();
          this.hooks?.sendFeedback({ type: 'haptic', pattern: [40, 20, 40] });
          break;
        case 'gate_pass':
          this.hooks?.playSfx('correct');
          break;
        case 'waterfall_drop':
          this.audio.playWaterfall();
          this.hooks?.sendFeedback({ type: 'haptic', pattern: [45, 30, 65] });
          break;
        case 'overboard':
          this.audio.playOverboard();
          this.hooks?.sendFeedback({ type: 'haptic', pattern: [100, 40, 100] }, ev.playerId);
          break;
        case 'ring_throw':
          this.audio.playRingThrow();
          break;
        case 'rescue':
          this.audio.playRescue();
          this.hooks?.sendFeedback({ type: 'haptic', pattern: [25, 25, 40] }, ev.rescuerId);
          this.hooks?.sendFeedback({ type: 'haptic', pattern: [30, 30] }, ev.victimId);
          break;
        case 'treasure':
          this.audio.playTreasure(ev.kind);
          if (ev.playerId) {
            this.hooks?.sendFeedback({ type: 'haptic', pattern: [22, 22] }, ev.playerId);
          }
          break;
        case 'checkpoint':
          this.audio.playCheckpoint();
          this.hooks?.sendFeedback({ type: 'haptic', pattern: [35, 35] });
          break;
        case 'capsize':
          this.audio.playCapsize();
          this.hooks?.sendFeedback({ type: 'haptic', pattern: [120, 40, 120] });
          break;
        case 'finish':
          break;
      }
    }
  }

  private broadcastHud(): void {
    if (!this.state || !this.hooks) return;
    if (this.state.phase !== 'playing') return;

    const isSolo = this.state.mode === 'solo';
    const stars = computeArungStars(this.state);

    for (const p of this.state.players) {
      const myRaft = getPlayerRaft(this.state, p.id);
      const progressPct = Math.min(
        100,
        Math.max(0, Math.round((myRaft.s / this.state.river.length) * 100)),
      );
      const waterPct = Math.min(100, Math.round(myRaft.waterLevel));
      const ctx = getArungContextActions(this.state, p.id);
      const soloRank = isSolo ? getSoloRaceRank(this.state, p.id) : stars;

      const seatLabel = isSolo
        ? p.finishRank !== null
          ? `🏁 FINISH #${p.finishRank}!`
          : `🏎️ Posisi #${soloRank} · Air ${waterPct}%`
        : p.overboard
          ? '🏊 NYEBUR! RENANG!'
          : p.side === 'left'
            ? `⬅️ Kiri · Air ${waterPct}%`
            : `➡️ Kanan · Air ${waterPct}%`;

      // Encoded format: "<seatLabel>|<primary>|<secondary>|<side>|<waterPct>"
      const sideCode = isSolo ? 'solo' : p.side;
      const lastEvent = `${seatLabel}|${ctx.primary}|${ctx.secondary}|${sideCode}|${waterPct}`;

      this.hooks.sendFeedback(
        {
          type: 'arena:state',
          phase: 'playing',
          alive: myRaft.capsizeTimer <= 0,
          aliveCount: isSolo
            ? this.state.players.filter((pl) => pl.finishRank === null).length
            : this.state.players.filter((pl) => !pl.overboard).length,
          totalPlayers: this.state.players.length,
          timeLeftSec:
            isSolo && this.state.soloFinishGraceTimer !== null
              ? this.state.soloFinishGraceTimer
              : this.state.timeLeftSec,
          arenaScalePct: progressPct,
          pushCooldownMs: Math.round(p.ringCooldown * 1000),
          pushCooldownTotalMs: Math.round(this.config.ringCooldownSec * 1000),
          knockouts: p.rescues + p.crocsWhacked,
          coins: this.state.mode === 'kompak' ? this.state.teamScore : p.score,
          rank: soloRank,
          isRush: (!isSolo && (p.overboard || ctx.anyOverboard)) || ctx.waterDanger,
          stunned: !isSolo && p.overboard,
          lastEvent,
        },
        p.id,
      );
    }
  }

  private finishMatch(): void {
    if (!this.state || this.completedSent) return;
    this.completedSent = true;
    lastArungSummary = buildArungSummary(this.state);
    this.hooks?.playSfx('fanfare');
    this.hooks?.onGameComplete(computeArungResults(this.state));
  }
}

export default new ArungJeramGame();
