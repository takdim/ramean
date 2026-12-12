import type {
  GameHostHooks,
  GameMeta,
  GameModule,
  GameResult,
  PlayerInputData,
  PlayerPublic,
} from '@ramean/shared';
import { generateMatchSeed } from '../_shared/prng';
import { GiringAudioEngine } from './audio';
import {
  GIRING_FARMS,
  GIRING_FARM_LIST,
  buildGiringConfig,
  getSelectedGiringFarm,
  getSelectedGiringMode,
  getSelectedGiringPreset,
  setSelectedGiringFarm,
  type GiringBebekConfig,
  type GiringFarmId,
  type GiringModeId,
  type GiringPresetId,
} from './config';
import { GiringBebekRenderer } from './renderer';
import {
  buildGiringSummary,
  computeGiringResults,
  createGiringState,
  setGiringStick,
  stepGiringSimulation,
  triggerGiringActionPure,
  type GiringMatchSummary,
  type GiringSimEvent,
  type GiringState,
  type LoggedGiringInput,
} from './simulation';

export {
  GIRING_FARMS,
  GIRING_FARM_LIST,
  getSelectedGiringFarm,
  setSelectedGiringFarm,
  type GiringFarmId,
};

const HOW_TO_PLAY = [
  '1. Dekati bebek dari belakang pakai Joystick — bebek lari menjauh ke arah kandangmu!',
  '2. Tekan KWEK! (atau TERKAM! saat jadi Kucing) untuk gelombang suara halau radius besar.',
  '3. Kejar Bebek Emas (+2!), ambil Jagung, Peluit, Sepatu, & Pagar; waspadai Kucing Oyen & Serigala!',
].join('\n');

let lastGiringSummary: GiringMatchSummary | null = null;

export function getLastGiringSummary(): GiringMatchSummary | null {
  return lastGiringSummary;
}

export class GiringBebekGame implements GameModule<HTMLElement> {
  readonly meta: GameMeta = {
    id: 'giring-bebek',
    name: 'Giring Bebek',
    tagline:
      'Giring kawanan bebek 3D super lincah masuk kandang di 4 peternakan bertema — waspadai Kucing Oyen & Serigala!',
    description:
      'Diorama peternakan 3D penuh dengan boids steering! 4 tema peternakan 3D (Padang Pagi, Sawah Senja, Hujan Lumpur, Ranch Malam), 3 mode (Rebutan, Kerja Bareng, Si Kucing), Bebek Emas +2, pickup Jagung/Peluit/Sepatu/Pagar, dan predator aktif.',
    howToPlay: HOW_TO_PLAY,
    minPlayers: 2,
    maxPlayers: 8,
    estimatedSeconds: 240, // ~4 min for 3 rounds of 75s + countdowns
    controllerType: 'joystick+button',
    badge: '🦆 Giring Bebek 3D',
    accentColor: '#FCD03D',
  };

  private readonly configOverrides: Partial<GiringBebekConfig>;
  private readonly explicitMode?: GiringModeId;
  private readonly explicitPreset?: GiringPresetId;
  private readonly explicitFarm?: GiringFarmId;
  private readonly renderer = new GiringBebekRenderer();
  private readonly audio = new GiringAudioEngine();

  private hooks: GameHostHooks | null = null;
  private state: GiringState | null = null;
  private inputLog: LoggedGiringInput[] = [];
  private accumulator = 0;
  private feedbackTimer = 0;
  private completedSent = false;
  private lastEventNote = '';

  constructor(
    configOverrides: Partial<GiringBebekConfig> = {},
    mode?: GiringModeId,
    preset?: GiringPresetId,
    farm?: GiringFarmId,
  ) {
    this.configOverrides = configOverrides;
    this.explicitMode = mode;
    this.explicitPreset = preset;
    this.explicitFarm = farm;
  }

  mount(container: HTMLElement, hooks: GameHostHooks): void {
    this.hooks = hooks;
    this.renderer.mount(container);
  }

  start(players: PlayerPublic[]): void {
    const seed = generateMatchSeed();
    const mode = this.explicitMode ?? getSelectedGiringMode();
    const preset = this.explicitPreset ?? getSelectedGiringPreset();
    const farm = this.explicitFarm ?? getSelectedGiringFarm();
    const cfg = buildGiringConfig(preset, this.configOverrides);

    this.state = createGiringState(players, seed, {
      mode,
      preset,
      farm,
      configOverrides: this.configOverrides,
    });
    this.inputLog = [];
    this.accumulator = 0;
    this.feedbackTimer = 0;
    this.completedSent = false;
    this.lastEventNote = '';
    lastGiringSummary = null;
    this.renderer.resetVisuals();

    this.audio.playCountdown(false);
    this.hooks?.playSfx('countdown');
    this.hooks?.sendFeedback({
      type: 'arena:countdown',
      secondsLeft: Math.ceil(cfg.countdownSec),
      gameName: `${this.meta.name} · Ronde 1/${cfg.totalRounds}`,
      instructions: HOW_TO_PLAY,
    });
  }

  onInput(playerId: string, data: PlayerInputData): void {
    if (!this.state) return;

    if (data.type === 'joystick') {
      setGiringStick(this.state, playerId, data.x, data.y);
      this.inputLog.push({ tick: this.state.tick, playerId, kind: 'stick', x: data.x, y: data.y });
      return;
    }

    if (data.type === 'button' && data.pressed) {
      if (data.buttonId === 'kwek' || data.buttonId === 'push' || data.buttonId === 'dash' || data.buttonId === 'a') {
        const evs = triggerGiringActionPure(this.state, playerId);
        this.inputLog.push({ tick: this.state.tick, playerId, kind: 'kwek' });
        const reduceMotion = this.hooks?.isReduceMotion() ?? false;
        this.handleSimEvents(evs, reduceMotion);
        this.broadcastHudState();
      }
    }
  }

  update(rawDt: number): void {
    if (!this.state || this.state.phase === 'finished') return;

    const clampedDt = Math.min(Math.max(0, rawDt), this.state.config.maxAccumulatorDt);
    const reduceMotion = this.hooks?.isReduceMotion() ?? false;
    const prevRound = this.state.round;

    this.accumulator += clampedDt;
    const fixedDt = this.state.config.fixedDt;
    const allEvents: GiringSimEvent[] = [];
    let finishedNow = false;

    while (this.accumulator >= fixedDt) {
      this.accumulator -= fixedDt;
      const evs = stepGiringSimulation(this.state, fixedDt);
      if (evs.length > 0) {
        allEvents.push(...evs);
        if (evs.some((e) => e.type === 'match_finished')) {
          finishedNow = true;
        }
      }
      if (finishedNow) {
        this.accumulator = 0;
        break;
      }
    }

    // Emit fresh countdown when advancing to Round 2 / 3
    if (this.state.round !== prevRound && this.state.phase === 'countdown') {
      this.renderer.resetVisuals();
      this.lastEventNote = '';
      this.audio.playCountdown(false);
      this.hooks?.playSfx('countdown');
      this.hooks?.sendFeedback({
        type: 'arena:countdown',
        secondsLeft: Math.ceil(this.state.countdownRemainingSec),
        gameName: `${this.meta.name} · Ronde ${this.state.round}/${this.state.totalRounds}`,
        instructions: HOW_TO_PLAY,
      });
    }

    this.handleSimEvents(allEvents, reduceMotion);
    this.renderer.stepVisuals(this.state, clampedDt);

    this.feedbackTimer += clampedDt;
    if (this.feedbackTimer >= 0.12 || allEvents.length > 0) {
      this.feedbackTimer = 0;
      this.broadcastHudState();
    }

    if (finishedNow && !this.completedSent) {
      this.completedSent = true;
      lastGiringSummary = buildGiringSummary(this.state);
      this.audio.playRoundFanfare();
      this.hooks?.playSfx('fanfare');
      this.hooks?.onGameComplete(computeGiringResults(this.state));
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
    return computeGiringResults(this.state);
  }

  private handleSimEvents(events: GiringSimEvent[], reduceMotion: boolean): void {
    if (!this.state || !this.hooks) return;

    for (const ev of events) {
      switch (ev.type) {
        case 'countdown_tick':
          this.audio.playCountdown(false);
          this.hooks.playSfx('countdown');
          this.hooks.sendFeedback({
            type: 'arena:countdown',
            secondsLeft: ev.secondsLeft,
            gameName: `${this.meta.name} · Ronde ${this.state.round}/${this.state.totalRounds}`,
            instructions: HOW_TO_PLAY,
          });
          break;
        case 'round_go':
          this.audio.playCountdown(true);
          this.hooks.playSfx('go');
          this.renderer.showBanner(`🦆 GAS GIRING RONDE ${ev.round}!`, '#FCD03D', 1.15);
          this.hooks.sendFeedback({ type: 'haptic', pattern: [40, 25, 50] });
          break;
        case 'kwek_pulse':
          if (ev.isCatDash) {
            this.audio.playCatMeow(true);
            this.renderer.triggerShake(0.35, 0.18);
          } else {
            this.audio.playHerderKwek();
          }
          this.hooks.playSfx('pop');
          this.renderer.spawnPulseRing(
            ev.x,
            ev.y,
            ev.isCatDash ? this.state.config.catScareRadius : this.state.config.kwekRadius,
            ev.isCatDash ? '#FF6B4A' : '#FCD03D',
            reduceMotion,
          );
          this.renderer.spawnBubble(
            ev.x,
            ev.y,
            ev.isCatDash ? 'TERKAM! 🐾' : 'KWEK! 📣',
            ev.isCatDash ? '#FF6B4A' : '#FCD03D',
            2.9,
          );
          this.hooks.sendFeedback({ type: 'haptic', pattern: [35, 20, 45] }, ev.playerId);
          break;
        case 'duck_scored': {
          const isGolden = ev.variant === 'golden';
          this.audio.playDuckScored(isGolden);
          this.hooks.playSfx('correct');
          this.renderer.spawnWorldBurst(
            ev.x,
            ev.y,
            isGolden ? '#FFD23F' : '#51CF66',
            isGolden ? 20 : 12,
            reduceMotion,
          );
          this.renderer.spawnBubble(
            ev.x,
            ev.y,
            isGolden ? `+${ev.points} ✨ BEBEK EMAS!` : '+1 🦆',
            isGolden ? '#FFD23F' : '#48BB78',
            2.3,
          );
          if (isGolden) {
            this.lastEventNote = '✨ Bebek Emas (+2) masuk kandang!';
            this.renderer.triggerShake(0.32, 0.18);
          }
          if (ev.ownerPlayerId) {
            this.hooks.sendFeedback(
              { type: 'haptic', pattern: isGolden ? [35, 20, 35, 20, 60] : [25, 20, 40] },
              ev.ownerPlayerId,
            );
          }
          break;
        }
        case 'cat_scared_duck':
          this.audio.playDuckQuack('panic');
          this.hooks.playSfx('pop');
          this.renderer.spawnWorldBurst(ev.x, ev.y, '#FF9F1C', 10, reduceMotion);
          this.renderer.spawnBubble(ev.x, ev.y, '+1 KAGET!', '#FF9F1C', 2.2);
          this.hooks.sendFeedback({ type: 'haptic', pattern: [30] }, ev.catPlayerId);
          break;
        case 'pickup_collected': {
          this.audio.playPickup(ev.kind);
          this.hooks.playSfx('correct');
          const label =
            ev.kind === 'jagung'
              ? '🌽 Jagung pemikat aktif!'
              : ev.kind === 'peluit'
                ? '🔔 Peluit sakti!'
                : ev.kind === 'sepatu'
                  ? '👟 Sepatu ngebut!'
                  : '🚧 Pagar dipasang!';
          const burstCol =
            ev.kind === 'jagung'
              ? '#FCD03D'
              : ev.kind === 'sepatu'
                ? '#FF6B4A'
                : '#4CC9F0';
          this.lastEventNote = label;
          this.renderer.spawnBubble(ev.x, ev.y, label, '#B7EAFF', 2.5);
          this.renderer.spawnWorldBurst(ev.x, ev.y, burstCol, 12, reduceMotion);
          this.hooks.sendFeedback({ type: 'haptic', pattern: [28, 20, 28] }, ev.playerId);
          break;
        }
        case 'predator_telegraph': {
          const msg =
            ev.kind === 'serigala'
              ? '🐺 AWAS SERIGALA DATANG!'
              : '🐈 AWAS KUCING OYEN MUNCUL!';
          if (ev.kind === 'serigala') {
            this.audio.playWolfHowl(false);
          } else {
            this.audio.playCatMeow(false);
          }
          this.lastEventNote = msg;
          this.hooks.playSfx('buzz');
          this.hooks.sendFeedback({ type: 'haptic', pattern: [70, 40, 70] });
          break;
        }
        case 'predator_spawned':
          if (ev.kind === 'serigala') {
            this.audio.playWolfHowl(false);
            this.renderer.triggerShake(0.45, 0.25);
          } else {
            this.audio.playCatMeow(false);
          }
          this.hooks.playSfx('buzz');
          this.lastEventNote =
            ev.kind === 'serigala' ? '🐺 Serigala mengincar bebek!' : '🐈 Kucing Oyen bikin rusuh!';
          this.hooks.sendFeedback({ type: 'haptic', pattern: [60, 35, 60] });
          break;
        case 'predator_grabbed':
          this.audio.playWolfHowl(true);
          this.hooks.playSfx('wrong');
          this.renderer.triggerShake(0.6, 0.3);
          this.lastEventNote = '🐺 Bebek diculik! Dekati atau KWEK!';
          this.renderer.showBanner('🐺 BEBEK DICULIK! SELAMATKAN!', '#FF6B4A', 1.4);
          this.hooks.sendFeedback({ type: 'haptic', pattern: [90, 40, 90] });
          break;
        case 'duck_saved':
          this.audio.playDuckSaved();
          this.hooks.playSfx('correct');
          this.lastEventNote = '🛡️ Bebek berhasil diselamatkan!';
          this.renderer.showBanner('🛡️ BEBEK DISELAMATKAN!', '#48BB78', 1.3);
          this.renderer.spawnWorldBurst(ev.x, ev.y, '#48BB78', 18, reduceMotion);
          this.hooks.sendFeedback({ type: 'haptic', pattern: [30, 20, 60] }, ev.playerId);
          break;
        case 'round_finished':
          this.audio.playRoundFanfare();
          this.hooks.playSfx('fanfare');
          break;
        default:
          break;
      }
    }
  }

  private broadcastHudState(): void {
    if (!this.state || !this.hooks || this.state.phase !== 'playing') return;

    const freeCount = this.state.ducks.filter((d) => d.penId === null && !d.carriedOff).length;
    const predatorActive = this.state.predator.state !== 'idle';
    const sorted = [...this.state.players].sort((a, b) => b.roundScore - a.roundScore);
    const rankById = new Map<string, number>();
    sorted.forEach((p, idx) => rankById.set(p.playerId, idx + 1));

    for (const p of this.state.players) {
      const cooldownTotalMs = Math.round(
        (p.isCat ? this.state.config.catDashCooldownSec : this.state.config.kwekCooldownSec) * 1000,
      );
      const myCount =
        this.state.mode === 'kerja-bareng'
          ? this.state.pens[0]?.duckCount ?? 0
          : p.roundScore;

      this.hooks.sendFeedback(
        {
          type: 'arena:state',
          phase: 'playing',
          alive: true,
          aliveCount: this.state.players.length,
          totalPlayers: this.state.players.length,
          timeLeftSec: Math.ceil(this.state.timeRemainingSec),
          arenaScalePct: freeCount, // wild ducks remaining
          pushCooldownMs: Math.round(p.kwekCooldownSec * 1000),
          pushCooldownTotalMs: cooldownTotalMs,
          knockouts: p.ducksSaved,
          coins: myCount,
          rank: rankById.get(p.playerId) ?? 1,
          isRush: predatorActive,
          stunned: p.isCat, // signals phone controller to switch KWEK! -> TERKAM!
          lastEvent:
            predatorActive
              ? this.state.predator.kind === 'serigala'
                ? '🐺 AWAS SERIGALA!'
                : '🐈 Kucing Oyen mondar-mandir!'
              : this.lastEventNote || `${freeCount} Bebek Liar tersisa`,
        },
        p.playerId,
      );
    }
  }
}

export default new GiringBebekGame();
