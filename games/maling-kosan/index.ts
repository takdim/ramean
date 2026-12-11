import type {
  GameHostHooks,
  GameMeta,
  GameModule,
  GameResult,
  PlayerInputData,
  PlayerPublic,
} from '@ramean/shared';
import { generateMatchSeed } from '../_shared/prng';
import { MalingAudioEngine } from './audio';
import {
  getSelectedMalingMapId,
  getSelectedMalingMode,
  LOOT_CATALOG,
  MALING_KOSAN_CONFIG,
  type MalingKosanConfig,
  type MalingMapId,
  type MalingModeId,
} from './config';
import { getMalingMap } from './levels';
import { MalingKosanRenderer } from './renderer';
import {
  buildMalingSummary,
  computeMalingResults,
  createMalingState,
  getBagSlotsUsed,
  getPlayerContextActions,
  setMalingSecondaryB,
  setMalingStick,
  stepMalingSimulation,
  triggerMalingPrimaryA,
  type MalingMatchSummary,
  type MalingSimEvent,
  type MalingState,
} from './simulation';

const HOW_TO_PLAY = [
  '1. Joystick gerak 3D (geser pelan biar mengendap senyap di lantai kayu berdecit!).',
  '2. Tap A buat AMBIL jarahan, SEMBUNYI di kardus, tekan SAKLAR, atau GULING lewati laser.',
  '3. B dekat teman buat DORONG KHIANAT! Kosong? Tahan B buat bidik & LEMPAR KALENG pancing Ibu Kos, lalu setor jarahan di Mobil Hijau!',
].join('\n');

let lastMalingSummary: MalingMatchSummary | null = null;

export function getLastMalingSummary(): MalingMatchSummary | null {
  return lastMalingSummary;
}

export class MalingKosanGame implements GameModule<HTMLElement> {
  readonly meta: GameMeta = {
    id: 'maling-kosan',
    name: 'Maling Kosan',
    tagline: 'Stealth & khianat 3D! Curi jarahan di bawah senter Ibu Kos, lempar kaleng, & dorong teman!',
    description:
      'Game menyelinap & sabotase 3D untuk 2–6 pemain di 5 lokasi malam! Ambil barang berharga, sembunyi di kardus, pancing Ibu Kos & Satpam pakai kaleng umpan, atau dorong temanmu ke sorotan senter biar kena ciduk!',
    howToPlay: HOW_TO_PLAY,
    minPlayers: 2,
    maxPlayers: 6,
    estimatedSeconds: MALING_KOSAN_CONFIG.matchDurationSec,
    controllerType: 'joystick+2buttons',
    badge: '🕵️ 3D Stealth',
    accentColor: '#9B5DE5',
  };

  private readonly config: MalingKosanConfig;
  private readonly explicitMapId?: MalingMapId;
  private readonly explicitMode?: MalingModeId;
  private readonly renderer = new MalingKosanRenderer();
  private readonly audio = new MalingAudioEngine();

  private hooks: GameHostHooks | null = null;
  private state: MalingState | null = null;
  private accumulator = 0;
  private feedbackTimer = 0;
  private completedSent = false;

  constructor(
    configOverrides: Partial<MalingKosanConfig> = {},
    mapId?: MalingMapId,
    mode?: MalingModeId,
  ) {
    this.config = { ...MALING_KOSAN_CONFIG, ...configOverrides };
    this.explicitMapId = mapId;
    this.explicitMode = mode;
  }

  mount(container: HTMLElement, hooks: GameHostHooks): void {
    this.hooks = hooks;
    this.renderer.mount(container);
  }

  start(players: PlayerPublic[]): void {
    const seed = generateMatchSeed();
    const mapId = this.explicitMapId ?? getSelectedMalingMapId();
    const mode = this.explicitMode ?? getSelectedMalingMode();
    const map = getMalingMap(mapId);

    this.state = createMalingState(players, map, mode, seed, this.config);
    this.accumulator = 0;
    this.feedbackTimer = 0;
    this.completedSent = false;
    lastMalingSummary = null;
    this.renderer.resetVisuals();

    this.hooks?.playSfx('countdown');
    this.hooks?.sendFeedback({
      type: 'arena:countdown',
      secondsLeft: Math.ceil(this.config.countdownSec),
      gameName: `${this.meta.name} · ${map.name}`,
      instructions: HOW_TO_PLAY,
    });
  }

  onInput(playerId: string, data: PlayerInputData): void {
    if (!this.state) return;

    if (data.type === 'joystick') {
      setMalingStick(this.state, playerId, data.x, data.y);
      return;
    }

    if (data.type === 'button') {
      if ((data.buttonId === 'a' || data.buttonId === 'push') && data.pressed) {
        const evs = triggerMalingPrimaryA(this.state, playerId);
        this.handleEvents(evs);
        this.broadcastHud();
      } else if (data.buttonId === 'b') {
        const evs = setMalingSecondaryB(this.state, playerId, data.pressed);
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
      const evs = stepMalingSimulation(state, fixedDt);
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
    return computeMalingResults(this.state);
  }

  private handleEvents(events: MalingSimEvent[]): void {
    if (!this.state) return;
    this.renderer.spawnEventEffects(events);

    for (const ev of events) {
      switch (ev.type) {
        case 'countdown_tick':
          this.hooks?.playSfx('countdown');
          this.hooks?.sendFeedback({
            type: 'arena:countdown',
            secondsLeft: ev.secondsLeft,
            gameName: `${this.meta.name} · ${this.state.map.name}`,
            instructions: HOW_TO_PLAY,
          });
          break;
        case 'match_start':
          this.hooks?.playSfx('go');
          this.broadcastHud();
          break;
        case 'pickup':
          this.audio.playPickup(ev.isJackpot);
          this.hooks?.sendFeedback({ type: 'haptic', pattern: ev.isJackpot ? [30, 30, 50] : [20] }, ev.playerId);
          break;
        case 'bank':
          this.audio.playBank(ev.combo);
          this.hooks?.sendFeedback({ type: 'haptic', pattern: [25, 25, 45] }, ev.playerId);
          break;
        case 'roll':
          this.audio.playRoll();
          break;
        case 'hide':
          this.audio.playHide(ev.entering);
          break;
        case 'shove':
          this.audio.playShove();
          this.hooks?.sendFeedback({ type: 'haptic', pattern: [40] }, ev.attackerId);
          this.hooks?.sendFeedback({ type: 'haptic', pattern: [70, 30, 70] }, ev.victimId);
          break;
        case 'boost':
          this.audio.playRoll();
          this.hooks?.sendFeedback({ type: 'haptic', pattern: [20, 20] }, ev.targetId);
          break;
        case 'can_throw':
          this.audio.playCanThrow();
          break;
        case 'can_land':
          this.audio.playCanClank();
          break;
        case 'creak':
          this.audio.playCreak();
          break;
        case 'guard_alert':
        case 'cctv_alarm':
          this.audio.playAlert();
          this.hooks?.sendFeedback({ type: 'haptic', pattern: [50, 30, 50] }, ev.playerId);
          break;
        case 'laser_zap':
          this.audio.playBust();
          this.hooks?.sendFeedback({ type: 'haptic', pattern: [90] }, ev.playerId);
          break;
        case 'bust':
          this.audio.playBust();
          this.hooks?.sendFeedback({ type: 'haptic', pattern: [120, 40, 120] }, ev.playerId);
          if (ev.betrayerId) {
            this.audio.playBetrayal();
            this.hooks?.sendFeedback({ type: 'haptic', pattern: [30, 30, 30, 30] }, ev.betrayerId);
          }
          break;
        case 'switch_flip':
          this.audio.playSwitch();
          break;
        case 'sultan_rush':
          this.audio.playSultanRush();
          this.hooks?.sendFeedback({ type: 'haptic', pattern: [60, 40, 60] });
          break;
        case 'match_end':
          break;
      }
    }
  }

  private broadcastHud(): void {
    if (!this.state || !this.hooks) return;
    if (this.state.phase !== 'playing') return;

    const sorted = [...this.state.players].sort((a, b) => b.score - a.score);
    for (const p of this.state.players) {
      const ctx = getPlayerContextActions(this.state, p.id);
      const slots = getBagSlotsUsed(p);
      const icons = p.carriedLoot.map((k) => LOOT_CATALOG[k].emoji).join('');
      const bagLabel =
        p.bustTimer > 0
          ? `⛓️ Terciduk (${Math.ceil(p.bustTimer)}d)`
          : p.hiddenInSpotId
            ? '📦 Sembunyi Aman'
            : slots > 0
              ? `🎒 Tas ${slots}/3 ${icons}`
              : '🕵️ Tas Kosong';

      const rank = Math.max(1, sorted.findIndex((s) => s.id === p.id) + 1);
      // Format: "<bagLabel>|<primary>|<secondary>" for DualButtonController
      const lastEvent = `${bagLabel}|${ctx.primary}|${ctx.secondary}`;

      this.hooks.sendFeedback(
        {
          type: 'arena:state',
          phase: 'playing',
          alive: p.bustTimer <= 0,
          aliveCount: this.state.players.filter((pl) => pl.bustTimer <= 0).length,
          totalPlayers: this.state.players.length,
          timeLeftSec: this.state.timeLeftSec,
          arenaScalePct: 100,
          pushCooldownMs: Math.round(p.canCooldown * 1000),
          pushCooldownTotalMs: Math.round(this.config.canRechargeSec * 1000),
          knockouts: p.itemsBanked,
          coins: this.state.mode === 'komplotan' ? this.state.teamScore : p.score,
          rank,
          isRush: Boolean(p.spottedByGuardId),
          stunned: p.bustTimer > 0 || p.stunTimer > 0,
          lastEvent,
        },
        p.id,
      );
    }
  }

  private finishMatch(): void {
    if (!this.state || this.completedSent) return;
    this.completedSent = true;
    lastMalingSummary = buildMalingSummary(this.state);
    this.hooks?.playSfx('fanfare');
    this.hooks?.onGameComplete(computeMalingResults(this.state));
  }
}

export default new MalingKosanGame();
