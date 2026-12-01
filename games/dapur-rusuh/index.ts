import type {
  GameHostHooks,
  GameMeta,
  GameModule,
  GameResult,
  PlayerInputData,
  PlayerPublic,
} from '@ramean/shared';
import { generateMatchSeed } from '../_shared/prng';
import { DAPUR_RUSUH_CONFIG, type DapurRusuhConfig } from './config';
import { getLevelDefinition } from './data';
import { DapurRusuhRenderer, shouldShowFirstMatchTutorial } from './renderer';
import {
  buildDapurSummary,
  computeDapurResults,
  computeStars,
  createDapurState,
  formatHeldItemLabel,
  interactPrimaryPure,
  setDapurActionHold,
  setDapurStick,
  stepDapurSimulation,
  type DapurMatchSummary,
  type DapurSimEvent,
  type DapurState,
  type LoggedDapurInput,
} from './simulation';

const HOW_TO_PLAY = [
  '1. Pakai Joystick untuk jalan, tombol A (AMBIL) untuk ambil/taruh/saji.',
  '2. Tahan tombol B (AKSI) untuk potong Sawi di Talenan & cuci piring di Wastafel.',
  '3. Angkat panci/wajan sebelum gosong & layani tiket pesanan bersama!',
].join('\n');

let lastDapurSummary: DapurMatchSummary | null = null;

/**
 * Exposes cooperative results summary (stars, orders served/missed, best tip, MVP)
 * for the Results screen without altering GameResult or GameModule.
 */
export function getLastDapurSummary(): DapurMatchSummary | null {
  return lastDapurSummary;
}

export class DapurRusuhGame implements GameModule<HTMLElement> {
  readonly meta: GameMeta = {
    id: 'dapur-rusuh',
    name: 'Dapur Rusuh',
    tagline: 'Masak bareng 2–4 koki di warung sibuk — Es Teh, Mie Rebus, & NasGor!',
    description:
      'Game masak kerja sama 2–4 pemain! Potong sawi, rebus mie, goreng nasi, cuci piring, dan antar pesanan sebelum waktunya habis atau gosong!',
    howToPlay: HOW_TO_PLAY,
    minPlayers: 2,
    maxPlayers: 4,
    estimatedSeconds: DAPUR_RUSUH_CONFIG.levelDurationSec,
    controllerType: 'joystick+2buttons',
    badge: '🍳 Masak Co-op',
    accentColor: '#FCD03D',
  };

  private readonly config: DapurRusuhConfig;
  private readonly levelId: string | undefined;
  private readonly renderer = new DapurRusuhRenderer();

  private hooks: GameHostHooks | null = null;
  private state: DapurState | null = null;
  private inputLog: LoggedDapurInput[] = [];
  private accumulator = 0;
  private feedbackTimer = 0;
  private completedSent = false;
  private lastBurnHapticMs = -9999;
  private lastBurnSfxMs = -9999;

  constructor(configOverrides: Partial<DapurRusuhConfig> = {}, levelId?: string) {
    this.config = { ...DAPUR_RUSUH_CONFIG, ...configOverrides };
    this.levelId = levelId;
  }

  mount(container: HTMLElement, hooks: GameHostHooks): void {
    this.hooks = hooks;
    this.renderer.mount(container, () => {
      this.hooks?.playSfx('pop');
    });
  }

  start(players: PlayerPublic[]): void {
    const seed = generateMatchSeed();
    const level = getLevelDefinition(this.levelId);
    this.state = createDapurState(players, level, seed, this.config);
    this.inputLog = [];
    this.accumulator = 0;
    this.feedbackTimer = 0;
    this.completedSent = false;
    this.lastBurnHapticMs = -9999;
    this.lastBurnSfxMs = -9999;
    lastDapurSummary = null;
    this.renderer.resetVisuals();

    if (shouldShowFirstMatchTutorial()) {
      this.renderer.showTutorial();
    }

    this.hooks?.playSfx('countdown');
    this.hooks?.sendFeedback({
      type: 'arena:countdown',
      secondsLeft: Math.ceil(this.config.countdownSec),
      gameName: `${this.meta.name} · ${level.name}`,
      instructions: HOW_TO_PLAY,
    });
  }

  onInput(playerId: string, data: PlayerInputData): void {
    if (!this.state) return;

    // Allow any player pressing button A on their phone to dismiss the first-match tutorial too!
    if (this.renderer.isTutorialOpen()) {
      if (data.type === 'button' && data.pressed) {
        this.renderer.hideTutorial();
      }
      return;
    }

    if (data.type === 'joystick') {
      setDapurStick(this.state, playerId, data.x, data.y);
      this.inputLog.push({ tick: this.state.tick, playerId, kind: 'stick', x: data.x, y: data.y });
      return;
    }

    if (data.type === 'button') {
      if ((data.buttonId === 'a' || data.buttonId === 'push') && data.pressed) {
        const evs = interactPrimaryPure(this.state, playerId);
        this.inputLog.push({ tick: this.state.tick, playerId, kind: 'a' });
        const reduceMotion = this.hooks?.isReduceMotion() ?? false;
        this.handleSimEvents(evs, reduceMotion);
        this.broadcastHudState();
      } else if (data.buttonId === 'b') {
        setDapurActionHold(this.state, playerId, data.pressed);
        this.inputLog.push({ tick: this.state.tick, playerId, kind: 'b', pressed: data.pressed });
      }
    }
  }

  update(rawDt: number): void {
    if (!this.state || this.state.phase === 'finished') return;

    const clampedDt = Math.min(Math.max(0, rawDt), this.config.maxAccumulatorDt);
    const reduceMotion = this.hooks?.isReduceMotion() ?? false;

    // Pause simulation cleanly while first-ever match tutorial overlay is open
    if (this.renderer.isTutorialOpen()) {
      this.renderer.stepVisuals(this.state, clampedDt, reduceMotion);
      return;
    }

    this.accumulator += clampedDt;
    const fixedDt = this.config.fixedDt;
    const allEvents: DapurSimEvent[] = [];
    let finishedNow = false;

    while (this.accumulator >= fixedDt) {
      this.accumulator -= fixedDt;
      const stepEvents = stepDapurSimulation(this.state, fixedDt);
      if (stepEvents.length > 0) {
        allEvents.push(...stepEvents);
        if (stepEvents.some((e) => e.type === 'match_finished')) {
          finishedNow = true;
        }
      }
      if (finishedNow) {
        this.accumulator = 0;
        break;
      }
    }

    this.handleSimEvents(allEvents, reduceMotion);
    this.checkBurnAlerts();
    this.renderer.stepVisuals(this.state, clampedDt, reduceMotion);

    this.feedbackTimer += clampedDt;
    if (this.feedbackTimer >= 0.12 || allEvents.length > 0) {
      this.feedbackTimer = 0;
      this.broadcastHudState();
    }

    if (finishedNow && !this.completedSent) {
      this.completedSent = true;
      lastDapurSummary = buildDapurSummary(this.state);
      this.hooks?.playSfx('fanfare');
      this.hooks?.onGameComplete(computeDapurResults(this.state));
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
    this.inputLog = [];
    this.hooks = null;
  }

  getResults(): GameResult[] {
    if (!this.state) return [];
    return computeDapurResults(this.state);
  }

  private hasActiveBurnWarning(): boolean {
    if (!this.state) return false;
    for (const st of this.state.stations.values()) {
      if (
        st.type === 'kompor' &&
        st.item?.kind === 'cookware' &&
        (st.item.state === 'warning' || st.item.state === 'burnt')
      ) {
        return true;
      }
    }
    return false;
  }

  private checkBurnAlerts(): void {
    if (!this.state || !this.hooks || this.state.phase !== 'playing') return;
    if (!this.hasActiveBurnWarning()) return;

    const nowMs = this.state.elapsedSec * 1000;
    if (nowMs - this.lastBurnSfxMs >= this.config.burnSfxCooldownMs) {
      this.lastBurnSfxMs = nowMs;
      this.hooks.playSfx('buzz');
    }
    if (nowMs - this.lastBurnHapticMs >= this.config.burnHapticCooldownMs) {
      this.lastBurnHapticMs = nowMs;
      this.hooks.sendFeedback({ type: 'haptic', pattern: [65, 35, 65] });
    }
  }

  private handleSimEvents(events: DapurSimEvent[], reduceMotion: boolean): void {
    if (!this.state || !this.hooks) return;

    for (const ev of events) {
      switch (ev.type) {
        case 'countdown_tick':
          this.hooks.playSfx('countdown');
          this.hooks.sendFeedback({
            type: 'arena:countdown',
            secondsLeft: ev.secondsLeft,
            gameName: `${this.meta.name} · ${this.state.level.name}`,
            instructions: HOW_TO_PLAY,
          });
          break;

        case 'match_go':
          this.hooks.playSfx('go');
          this.renderer.showBanner('🍳 MULAI MASAK!!', '#48BB78', 1.2);
          this.hooks.sendFeedback({ type: 'haptic', pattern: [40, 25, 60] });
          break;

        case 'item_picked':
          this.hooks.playSfx('pop');
          this.hooks.sendFeedback({ type: 'haptic', pattern: [24] }, ev.playerId);
          break;

        case 'item_placed':
          this.hooks.playSfx('tick');
          break;

        case 'handover':
          this.hooks.playSfx('pop');
          this.hooks.sendFeedback({ type: 'haptic', pattern: [25, 15, 25] }, ev.toPlayerId);
          break;

        case 'chop_complete':
          this.hooks.playSfx('correct');
          this.renderer.spawnStationBurst(this.state, ev.col, ev.row, '#22C55E', 10, reduceMotion);
          this.hooks.sendFeedback({ type: 'haptic', pattern: [30, 15, 30] }, ev.playerId);
          break;

        case 'wash_complete':
          this.hooks.playSfx('correct');
          this.renderer.spawnStationBurst(this.state, ev.col, ev.row, '#4CC9F0', 10, reduceMotion);
          this.hooks.sendFeedback({ type: 'haptic', pattern: [30, 15, 30] }, ev.playerId);
          break;

        case 'cook_ready':
          this.hooks.playSfx('correct');
          this.renderer.spawnStationBurst(this.state, ev.col, ev.row, '#48BB78', 10, reduceMotion);
          break;

        case 'burn_warning':
          this.hooks.playSfx('buzz');
          this.renderer.showBanner('🔥 AWAS KOMPOR MAU GOSONG!', '#FF6B4A', 1.4);
          this.hooks.sendFeedback({ type: 'haptic', pattern: [70, 35, 70] });
          break;

        case 'cook_burnt':
          this.hooks.playSfx('wrong');
          this.renderer.spawnStationBurst(this.state, ev.col, ev.row, '#FF4D36', 14, reduceMotion);
          this.renderer.showBanner('💨 GOSONG! Buang ke Sampah!', '#FF4D36', 1.6);
          break;

        case 'order_served': {
          const rec = this.state.recipes.find((r) => r.id === ev.recipeId);
          this.hooks.playSfx('fanfare');
          this.renderer.showBanner(
            `🍽️ ${rec?.name ?? 'Pesanan'} +${ev.points}${ev.tip > 0 ? ` (+${ev.tip} Tip!)` : '!'}`,
            '#48BB78',
            1.5,
          );
          this.hooks.sendFeedback({ type: 'haptic', pattern: [40, 20, 60] }, ev.playerId);
          break;
        }

        case 'serve_rejected':
          this.hooks.playSfx('wrong');
          this.renderer.showBanner(`❌ ${ev.reason}`, '#FF4D36', 1.5);
          this.hooks.sendFeedback({ type: 'haptic', pattern: [90] }, ev.playerId);
          break;

        case 'order_expired':
          this.hooks.playSfx('wrong');
          this.renderer.showBanner(`⏰ Pesanan Lewat! -${ev.penalty} poin`, '#FF4D36', 1.5);
          break;

        default:
          break;
      }
    }
  }

  private broadcastHudState(): void {
    if (!this.state || !this.hooks || this.state.phase !== 'playing') return;
    const stars = computeStars(this.state.teamScore, this.state.level.starThresholds);
    const burnAlert = this.hasActiveBurnWarning();

    for (const chef of this.state.chefs) {
      const held = formatHeldItemLabel(chef.heldItem, this.state.recipes);
      this.hooks.sendFeedback(
        {
          type: 'arena:state',
          phase: 'playing',
          alive: true,
          aliveCount: this.state.chefs.length,
          totalPlayers: this.state.chefs.length,
          timeLeftSec: Math.ceil(this.state.timeRemainingSec),
          arenaScalePct: 100,
          pushCooldownMs: 0,
          pushCooldownTotalMs: 0,
          knockouts: chef.completedSteps,
          coins: this.state.teamScore,
          rank: stars,
          isRush: burnAlert,
          lastEvent: `${held.icon} ${held.label}`,
        },
        chef.playerId,
      );
    }
  }
}

export default new DapurRusuhGame();
