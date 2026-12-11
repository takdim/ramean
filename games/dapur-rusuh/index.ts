import type {
  GameHostHooks,
  GameMeta,
  GameModule,
  GameResult,
  PlayerInputData,
  PlayerPublic,
} from '@ramean/shared';
import { generateMatchSeed } from '../_shared/prng';
import { DapurAudioEngine } from './audio';
import {
  getDapurChaosMode,
  getSelectedDapurLevelId,
  recordCampaignResult,
} from './campaign';
import { DAPUR_RUSUH_CONFIG, type DapurRusuhConfig } from './config';
import { getLevelDefinition } from './data';
import { DapurRusuhRenderer, shouldShowFirstMatchTutorial } from './renderer';
import {
  buildDapurSummary,
  computeDapurResults,
  computeStars,
  createDapurState,
  formatHeldItemLabel,
  getChefSecondaryActionMode,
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
  '1. Joystick gerak koki 3D, tap A (AMBIL) buat ambil/taruh/tuang/saji di Loket Antar.',
  '2. Tahan B (AKSI) di Talenan/Wastafel buat potong & cuci; pegang bahan? Tap B buat LEMPAR 3D ke teman atau langsung ke panci!',
  '3. Tangan kosong? Tap B buat DASH kencang & usir Kucing nakal! Angkat panci sebelum gosong!',
].join('\n');

let lastDapurSummary: DapurMatchSummary | null = null;

/**
 * Exposes cooperative results summary (stars, orders served/missed, best tip, MVP,
 * campaign unlock) for the Results screen without altering GameResult or GameModule.
 */
export function getLastDapurSummary(): DapurMatchSummary | null {
  return lastDapurSummary;
}

export class DapurRusuhGame implements GameModule<HTMLElement> {
  readonly meta: GameMeta = {
    id: 'dapur-rusuh',
    name: 'Dapur Rusuh',
    tagline: 'Masak co-op 3D ala Overcooked! Lempar bahan, dash usir kucing, 5 dapur & Mode Kacau!',
    description:
      'Game masak kerja sama 3D bergaya Overcooked untuk 2–4 pemain di 5 level warung! Lempar bahan jarak jauh langsung masuk panci, dash kencang buat usir kucing pencuri, dan taklukkan gerobak geser, ban berjalan, hingga mati lampu!',
    howToPlay: HOW_TO_PLAY,
    minPlayers: 2,
    maxPlayers: 4,
    estimatedSeconds: DAPUR_RUSUH_CONFIG.levelDurationSec,
    controllerType: 'joystick+2buttons',
    badge: '🍳 3D Co-op',
    accentColor: '#FCD03D',
  };

  private readonly config: DapurRusuhConfig;
  private readonly explicitLevelId: string | undefined;
  private readonly renderer = new DapurRusuhRenderer();
  private readonly audio = new DapurAudioEngine();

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
    this.explicitLevelId = levelId;
  }

  mount(container: HTMLElement, hooks: GameHostHooks): void {
    this.hooks = hooks;
    this.renderer.mount(container, () => {
      this.hooks?.playSfx('pop');
    });
  }

  start(players: PlayerPublic[]): void {
    const seed = generateMatchSeed();
    const chosenLevelId = this.explicitLevelId ?? getSelectedDapurLevelId();
    const level = getLevelDefinition(chosenLevelId);
    const chaosMode = getDapurChaosMode();

    this.state = createDapurState(players, level, seed, this.config, undefined, { chaosMode });
    this.inputLog = [];
    this.accumulator = 0;
    this.feedbackTimer = 0;
    this.completedSent = false;
    this.lastBurnHapticMs = -9999;
    this.lastBurnSfxMs = -9999;
    lastDapurSummary = null;
    this.renderer.resetVisuals();
    this.audio.stopSizzle();

    if (shouldShowFirstMatchTutorial()) {
      this.renderer.showTutorial();
    }

    this.hooks?.playSfx('countdown');
    this.hooks?.sendFeedback({
      type: 'arena:countdown',
      secondsLeft: Math.ceil(this.config.countdownSec),
      gameName: `${this.meta.name} · ${level.name}${chaosMode ? ' (Kacau)' : ''}`,
      instructions: HOW_TO_PLAY,
    });
  }

  onInput(playerId: string, data: PlayerInputData): void {
    if (!this.state) return;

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

    if (this.renderer.isTutorialOpen()) {
      this.audio.updateSizzle(0, true);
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
    this.updateKitchenSizzle();
    this.renderer.stepVisuals(this.state, clampedDt, reduceMotion);

    this.feedbackTimer += clampedDt;
    if (this.feedbackTimer >= 0.12 || allEvents.length > 0) {
      this.feedbackTimer = 0;
      this.broadcastHudState();
    }

    if (finishedNow && !this.completedSent) {
      this.completedSent = true;
      this.audio.stopSizzle();
      const summary = buildDapurSummary(this.state);
      const { unlockedNextLevelName } = recordCampaignResult(
        summary.levelId,
        summary.stars,
        summary.teamScore,
      );
      lastDapurSummary = {
        ...summary,
        unlockedNextLevelName,
      };
      this.hooks?.onGameComplete(computeDapurResults(this.state));
    }
  }

  render(): void {
    if (!this.state) return;
    const reduceMotion = this.hooks?.isReduceMotion() ?? false;
    this.renderer.render(this.state, reduceMotion);
  }

  end(): void {
    this.audio.dispose();
    this.renderer.unmount();
    this.state = null;
    this.inputLog = [];
    this.hooks = null;
  }

  getResults(): GameResult[] {
    if (!this.state) return [];
    return computeDapurResults(this.state);
  }

  private countActiveCookingBurners(): number {
    if (!this.state || this.state.phase !== 'playing') return 0;
    let count = 0;
    for (const st of this.state.stations.values()) {
      if (
        (st.type === 'kompor' || st.type === 'panggangan') &&
        st.item?.kind === 'cookware' &&
        (st.item.state === 'cooking' || st.item.state === 'ready' || st.item.state === 'warning')
      ) {
        count += 1;
      }
    }
    return count;
  }

  private updateKitchenSizzle(): void {
    if (!this.state) return;
    const count = this.countActiveCookingBurners();
    this.audio.updateSizzle(count, this.state.blackoutRemainingSec > 0);
  }

  private hasActiveBurnWarning(): boolean {
    if (!this.state) return false;
    for (const st of this.state.stations.values()) {
      if (
        (st.type === 'kompor' || st.type === 'panggangan') &&
        st.item?.kind === 'cookware' &&
        (st.item.state === 'warning' || st.item.state === 'burnt')
      ) {
        return true;
      }
    }
    return false;
  }

  private checkBurnAlerts(): void {
    if (!this.state || this.state.phase !== 'playing' || !this.hooks) return;
    if (this.state.blackoutRemainingSec > 0) return;
    if (!this.hasActiveBurnWarning()) return;

    const nowMs = this.state.elapsedSec * 1000;
    if (nowMs - this.lastBurnSfxMs >= this.config.burnSfxCooldownMs) {
      this.lastBurnSfxMs = nowMs;
      this.audio.playBurnAlarm();
    }
    if (nowMs - this.lastBurnHapticMs >= this.config.burnHapticCooldownMs) {
      this.lastBurnHapticMs = nowMs;
      this.hooks.sendFeedback({ type: 'haptic', pattern: [60, 40, 60] });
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
          this.renderer.showBanner('🔥 BUKA WARUNG!', '#48BB78', 1.1);
          this.hooks.sendFeedback({ type: 'haptic', pattern: [40, 30, 60] });
          break;
        case 'item_picked':
          this.hooks.playSfx('pop');
          this.hooks.sendFeedback({ type: 'haptic', pattern: [18] }, ev.playerId);
          break;
        case 'item_placed':
          this.hooks.playSfx('pop');
          break;
        case 'handover':
          this.hooks.playSfx('pop');
          this.hooks.sendFeedback({ type: 'haptic', pattern: [18, 20, 18] }, ev.toPlayerId);
          break;
        case 'chop_tick':
          this.audio.playChop(false);
          break;
        case 'chop_complete':
          this.audio.playChop(true);
          this.renderer.spawnStationBurst(this.state, ev.col, ev.row, '#48BB78', 8, reduceMotion);
          this.hooks.sendFeedback({ type: 'haptic', pattern: [22, 20, 32] }, ev.playerId);
          break;
        case 'wash_complete':
          this.audio.playPlateClink();
          this.renderer.spawnStationBurst(this.state, ev.col, ev.row, '#4CC9F0', 10, reduceMotion);
          this.hooks.sendFeedback({ type: 'haptic', pattern: [22, 20, 32] }, ev.playerId);
          break;
        case 'plate_clink':
          this.audio.playPlateClink();
          this.renderer.spawnPlateClink(this.state, ev.col, ev.row, reduceMotion);
          break;
        case 'cook_ready':
          this.audio.playServeBell();
          this.renderer.spawnStationBurst(this.state, ev.col, ev.row, '#FCD03D', 10, reduceMotion);
          break;
        case 'burn_warning':
          this.audio.playBurnAlarm();
          this.renderer.showBanner('⚠️ AWAS GOSONG!', '#FF6B4A', 1.2);
          break;
        case 'cook_burnt':
          this.audio.playBurnAlarm();
          this.renderer.showBanner('🔥 GOSONG! BUANG KE SAMPAH!', '#FF4D36', 1.7);
          this.renderer.spawnStationBurst(this.state, ev.col, ev.row, '#2D2926', 14, reduceMotion);
          this.hooks.sendFeedback({ type: 'haptic', pattern: [80, 40, 80] });
          break;
        case 'order_arrived':
          this.audio.playOrderArrival();
          break;
        case 'order_served':
          this.audio.playServeBell();
          this.renderer.showBanner(
            `🛎️ +${ev.points}${ev.tip > 0 ? ` (Tip +${ev.tip}!)` : ''}`,
            '#48BB78',
            1.35,
          );
          this.hooks.sendFeedback({ type: 'haptic', pattern: [30, 25, 50] }, ev.playerId);
          break;
        case 'serve_rejected':
          this.hooks.playSfx('wrong');
          this.renderer.showBanner(`❌ ${ev.reason}`, '#FF4D36', 1.5);
          this.hooks.sendFeedback({ type: 'haptic', pattern: [110] }, ev.playerId);
          break;
        case 'order_expired':
          this.hooks.playSfx('wrong');
          this.renderer.showBanner(`⏰ PESANAN LEWAT (-${ev.penalty})`, '#FF6B4A', 1.35);
          break;
        case 'cat_spawned':
          this.audio.playCatMeow();
          this.renderer.showBanner('🐈 KUCING LEWAT! JAGA MEJA!', '#FCD03D', 1.4);
          break;
        case 'cat_stole':
          this.audio.playCatMeow();
          this.renderer.showBanner(`🐈 ${ev.itemLabel} DIGONDOL KUCING!`, '#FF6B4A', 1.6);
          this.renderer.spawnStationBurst(this.state, ev.col, ev.row, '#FF9F1C', 10, reduceMotion);
          this.hooks.sendFeedback({ type: 'haptic', pattern: [40, 30, 40] });
          break;
        case 'blackout_start':
          this.audio.playBlackout(true);
          this.hooks.sendFeedback({ type: 'haptic', pattern: [70, 50, 70] });
          break;
        case 'blackout_end':
          this.audio.playBlackout(false);
          this.renderer.showBanner('💡 LAMPU NYALA LAGI!', '#48BB78', 1.1);
          break;
        case 'item_thrown':
          this.audio.playThrowWhoosh();
          this.renderer.spawnWorldBurst(ev.x, ev.y, '#FCD03D', 6, reduceMotion);
          this.hooks.sendFeedback({ type: 'haptic', pattern: [18] }, ev.playerId);
          break;
        case 'throw_caught':
          this.audio.playPlateClink();
          this.renderer.spawnWorldBurst(ev.x, ev.y, '#4CC9F0', 10, reduceMotion);
          this.renderer.showBanner('🎯 OPERAN CAKEP!', '#4CC9F0', 1.0);
          this.hooks.sendFeedback({ type: 'haptic', pattern: [22, 20, 30] }, ev.toPlayerId);
          break;
        case 'throw_dunked':
          this.audio.playSlamDunk();
          this.renderer.spawnStationBurst(this.state, ev.col, ev.row, '#48BB78', 14, reduceMotion);
          this.renderer.triggerShake(0.16, 0.22);
          this.renderer.showBanner(`🔥 SLAM DUNK! +${ev.bonus}`, '#48BB78', 1.25);
          this.hooks.sendFeedback({ type: 'haptic', pattern: [26, 20, 44] }, ev.fromPlayerId);
          break;
        case 'throw_landed':
          this.hooks.playSfx('pop');
          this.renderer.spawnWorldBurst(
            ev.x,
            ev.y,
            ev.onCounter ? '#FFF3CD' : '#D4A373',
            5,
            reduceMotion,
          );
          break;
        case 'chef_dash':
          this.audio.playDashWhoosh();
          this.renderer.spawnWorldBurst(ev.x, ev.y, '#FFF8EB', 7, reduceMotion);
          this.hooks.sendFeedback({ type: 'haptic', pattern: [16] }, ev.playerId);
          break;
        case 'cat_chased':
          this.audio.playSlamDunk();
          this.audio.playCatMeow();
          this.renderer.spawnWorldBurst(ev.x, ev.y, '#FF9F1C', 16, reduceMotion);
          this.renderer.triggerShake(0.18, 0.24);
          this.renderer.showBanner(
            ev.recoveredItem
              ? `🐈 KUCING DIUSIR + BARANG KEMBALI! +${ev.bonus}`
              : `🐈 USIR KUCING! +${ev.bonus}`,
            '#48BB78',
            1.4,
          );
          this.hooks.sendFeedback({ type: 'haptic', pattern: [30, 25, 45] }, ev.playerId);
          break;
        case 'match_finished':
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
      const secMode = getChefSecondaryActionMode(this.state, chef);
      this.hooks.sendFeedback(
        {
          type: 'arena:state',
          phase: 'playing',
          alive: true,
          aliveCount: this.state.chefs.length,
          totalPlayers: this.state.chefs.length,
          timeLeftSec: Math.ceil(this.state.timeRemainingSec),
          arenaScalePct: 100,
          pushCooldownMs: Math.round(chef.dashCooldownSec * 1000),
          pushCooldownTotalMs: Math.round(this.config.dashCooldownSec * 1000),
          knockouts: chef.completedSteps,
          coins: this.state.teamScore,
          rank: stars,
          isRush: burnAlert,
          lastEvent: `${held.icon} ${held.label}|${secMode}`,
        },
        chef.playerId,
      );
    }
  }
}

export default new DapurRusuhGame();
