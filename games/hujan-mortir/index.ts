import type {
  GameHostHooks,
  GameMeta,
  GameModule,
  GameResult,
  PlayerInputData,
  PlayerPublic,
} from '@ramean/shared';
import { generateMatchSeed } from '../_shared/prng';
import { HujanMortirAudioEngine } from './audio';
import {
  HUJAN_MORTIR_CONFIG,
  MORTIR_MODES,
  getSelectedMortirArenaId,
  getSelectedMortirMode,
  setSelectedMortirArenaId,
  setSelectedMortirMode,
  type HujanMortirConfig,
  type MortirArenaId,
  type MortirModeId,
} from './config';
import { MORTIR_ARENAS, getMortirArena, type MortirArenaDef } from './levels';
import { HujanMortirRenderer } from './renderer';
import {
  FIXED_DT,
  buildMortirSummary,
  computeMortirResults,
  createHujanMortirState,
  getMortirPrimaryMode,
  getMortirSecondaryMode,
  setMortirPlayerStick,
  stepHujanMortir,
  triggerMortirJump,
  triggerMortirShoveOrDash,
  type HujanMortirState,
  type MortirAwardEntry,
  type MortirMatchSummary,
  type MortirSimEvent,
} from './simulation';

export {
  HUJAN_MORTIR_CONFIG,
  MORTIR_ARENAS,
  MORTIR_MODES,
  getMortirArena,
  getSelectedMortirArenaId,
  getSelectedMortirMode,
  setSelectedMortirArenaId,
  setSelectedMortirMode,
};
export type {
  HujanMortirConfig,
  MortirArenaDef,
  MortirArenaId,
  MortirAwardEntry,
  MortirMatchSummary,
  MortirModeId,
};

type Phase = 'idle' | 'countdown' | 'playing' | 'finished';

const HOW_TO_PLAY = [
  '1. Joystick kiri buat kabur dari lingkaran merah target mortir & kawah lava!',
  '2. Tombol A (⬆️ LOMPAT): lompati sinar laser sapu pusat, bola meriam besi, dan lubang lava!',
  '3. Tombol B (💥 SIKUT / 💨 DASH): dorong teman ke zona ledakan buat bonus Sabotase +75, atau Dash kabur di detik terakhir!',
].join('\n');

let lastMortirSummary: MortirMatchSummary | null = null;

export function getLastHujanMortirSummary(): MortirMatchSummary | null {
  return lastMortirSummary;
}

export class HujanMortirGame implements GameModule<HTMLElement> {
  readonly meta: GameMeta = {
    id: 'hujan-mortir',
    name: 'Hujan Mortir 3D',
    tagline: 'Hindari hujan mortir & laser sapu ala Pummel Party, atau sikut teman ke zona merah!',
    description:
      'Party game survival 3D untuk 2–8 pemain! Hindari gelombang hujan mortir, lompati sinar laser sapu & bola meriam menggelinding, rebut Helm Baja, dan sikut teman masuk zona ledakan di 4 arena 3D (Benteng Meriam, Kapal Induk Badai, Kawah Gunung Berapi, & Stasiun Orbital)!',
    howToPlay: HOW_TO_PLAY,
    minPlayers: 2,
    maxPlayers: 8,
    estimatedSeconds: 95,
    controllerType: 'joystick+2buttons',
    badge: '☄️ 3D Survival',
    accentColor: '#F97316',
    previewImage: '/previews/hujan-mortir.jpg',
  };

  private readonly config: HujanMortirConfig;
  private readonly explicitArenaId?: MortirArenaId;
  private readonly explicitMode?: MortirModeId;
  private readonly renderer = new HujanMortirRenderer();
  private readonly audio = new HujanMortirAudioEngine();

  private hooks: GameHostHooks | null = null;
  private state: HujanMortirState | null = null;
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
    configOverrides: Partial<HujanMortirConfig> = {},
    arenaId?: MortirArenaId,
    mode?: MortirModeId,
  ) {
    this.config = { ...HUJAN_MORTIR_CONFIG, ...configOverrides };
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
    const arenaId = this.explicitArenaId ?? getSelectedMortirArenaId();
    const mode = this.explicitMode ?? getSelectedMortirMode();
    const seed = generateMatchSeed();

    this.state = createHujanMortirState(players, {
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
    lastMortirSummary = null;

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
      setMortirPlayerStick(this.state, playerId, input.x, input.y);
      return;
    }

    if (input.type === 'button' && input.pressed) {
      const events: MortirSimEvent[] = [];
      if (input.buttonId === 'a' || input.buttonId === 'jump') {
        triggerMortirJump(this.state, playerId, events);
      } else if (input.buttonId === 'b' || input.buttonId === 'action') {
        triggerMortirShoveOrDash(this.state, playerId, events);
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
        this.pushPlayerHuds();
      }
      return;
    }

    if (this.phase === 'playing') {
      this.accumulator = Math.min(0.2, this.accumulator + clampedDt);
      const events: MortirSimEvent[] = [];
      while (this.accumulator >= FIXED_DT) {
        stepHujanMortir(this.state, FIXED_DT, events);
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
        this.finalResults = computeMortirResults(this.state);
        lastMortirSummary = buildMortirSummary(this.state);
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

  private processEvents(events: MortirSimEvent[]): void {
    if (!this.state) return;
    for (const evt of events) {
      switch (evt.type) {
        case 'whistle':
          this.audio.playWhistle();
          break;
        case 'mortar_boom':
          this.audio.playMortarBoom();
          break;
        case 'hit':
          if (evt.blockedByHelmet) {
            this.audio.playHelmetBlock();
            this.hooks?.sendFeedback({ type: 'haptic', pattern: [30, 20, 30] }, evt.playerId);
          } else {
            if (evt.source === 'laser') this.audio.playLaserZap();
            else if (evt.source === 'fall') this.audio.playFall();
            this.hooks?.sendFeedback({ type: 'haptic', pattern: [90, 35, 90] }, evt.playerId);
          }
          break;
        case 'sabotage':
          this.audio.playSabotage();
          this.hooks?.sendFeedback({ type: 'haptic', pattern: [40, 20, 60] }, evt.shoverId);
          break;
        case 'close_call':
        case 'laser_jump':
          this.audio.playCloseCall();
          this.hooks?.sendFeedback({ type: 'haptic', pattern: [22] }, evt.playerId);
          break;
        case 'jump':
          this.audio.playJump();
          break;
        case 'shove':
          this.audio.playShove();
          this.hooks?.sendFeedback({ type: 'haptic', pattern: [30] }, evt.playerId);
          this.hooks?.sendFeedback({ type: 'haptic', pattern: [50] }, evt.targetId);
          break;
        case 'dash':
          this.audio.playDash();
          break;
        case 'pickup':
          this.audio.playPickup();
          this.hooks?.sendFeedback({ type: 'haptic', pattern: [25, 15, 25] }, evt.playerId);
          break;
        case 'wave_up':
          this.audio.playWaveUp();
          break;
        case 'round_win':
          this.audio.playRoundWin();
          break;
      }
    }
  }

  private pushPlayerHuds(): void {
    if (!this.state || !this.hooks) return;
    const aliveCount = this.state.players.filter((p) => p.alive).length;
    const sorted = computeMortirResults(this.state);
    const rankMap = new Map(sorted.map((r) => [r.playerId, r.rank]));

    for (const p of this.state.players) {
      const primary = getMortirPrimaryMode(this.state, p.id);
      const secondary = getMortirSecondaryMode(this.state, p.id);
      const heartsText =
        this.state.mode === 'bertahan'
          ? '❤️'.repeat(Math.max(0, p.hearts)) || '💀'
          : `Gel.${this.state.wave}`;
      const head = !p.alive
        ? '💀 K.O. Babak Ini'
        : p.inDangerZone
          ? '⚠️ KELUAR ZONA MERAH!'
          : p.laserNear
            ? '🔴 AWAS LASER! LOMPAT!'
            : `${p.hasHelmet ? '🛡️ ' : ''}${heartsText} · Gelombang ${this.state.wave}`;

      this.hooks.sendFeedback(
        {
          type: 'arena:state',
          phase: 'playing',
          alive: p.alive,
          aliveCount,
          totalPlayers: this.state.players.length,
          timeLeftSec: Math.ceil(this.state.timeRemaining),
          arenaScalePct: 100,
          pushCooldownMs: Math.round(p.actionCooldown * 1000),
          pushCooldownTotalMs: Math.round(this.config.actionCooldownSec * 1000),
          knockouts: p.sabotageAssists,
          coins: Math.round(p.score),
          rank: rankMap.get(p.id) ?? 1,
          isRush: p.inDangerZone || p.laserNear,
          stunned: false,
          lastEvent: `${head}|${primary}|${secondary}|${p.inDangerZone ? '1' : '0'}|${p.laserNear ? '1' : '0'}`,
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
      return computeMortirResults(this.state);
    }
    return this.finalResults;
  }
}

export default new HujanMortirGame();
