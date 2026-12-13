import type {
  GameHostHooks,
  GameMeta,
  GameModule,
  GameResult,
  PlayerInputData,
  PlayerPublic,
} from '@ramean/shared';
import { generateMatchSeed } from '../_shared/prng';
import { OperMerconAudioEngine } from './audio';
import {
  OPER_MERCON_CONFIG,
  OPER_MODES,
  getSelectedOperArenaId,
  getSelectedOperMode,
  setSelectedOperArenaId,
  setSelectedOperMode,
  type OperArenaId,
  type OperMerconConfig,
  type OperModeId,
} from './config';
import { OPER_ARENAS, getOperArena, type OperArenaDef } from './levels';
import { OperMerconRenderer } from './renderer';
import {
  FIXED_DT,
  buildOperSummary,
  computeOperResults,
  createOperMerconState,
  getBombHeldByPlayer,
  getOperPrimaryMode,
  getOperSecondaryMode,
  setOperPlayerStick,
  stepOperMercon,
  triggerOperJump,
  triggerOperPrimaryAction,
  type OperAwardEntry,
  type OperMatchSummary,
  type OperMerconState,
  type OperSimEvent,
} from './simulation';

export {
  OPER_ARENAS,
  OPER_MERCON_CONFIG,
  OPER_MODES,
  getOperArena,
  getSelectedOperArenaId,
  getSelectedOperMode,
  setSelectedOperArenaId,
  setSelectedOperMode,
};
export type {
  OperArenaDef,
  OperArenaId,
  OperAwardEntry,
  OperMatchSummary,
  OperMerconConfig,
  OperModeId,
};

type Phase = 'idle' | 'countdown' | 'playing' | 'finished';

const HOW_TO_PLAY = [
  '1. Joystick kiri buat lari & ngecoh teman di arena 3D!',
  '2. Saat pegang MERCON, tombol A jadi 🧨 LEMPAR (lempar parabolik ke teman) atau senggol langsung untuk mengoper!',
  '3. Saat aman, tombol A jadi 💨 DASH & TANGKIS (bisa memantulkan lemparan mercon balik!) dan tombol B untuk ⬆️ LOMPAT!',
].join('\n');

let lastOperSummary: OperMatchSummary | null = null;

export function getLastOperMerconSummary(): OperMatchSummary | null {
  return lastOperSummary;
}

export class OperMerconGame implements GameModule<HTMLElement> {
  readonly meta: GameMeta = {
    id: 'oper-mercon',
    name: 'Oper Mercon 3D',
    tagline: 'Kentang panas ala Pummel Party: oper & lempar mercon menyala sebelum DUAR!',
    description:
      'Party game Hot Potato 3D untuk 2–8 pemain! Kejar, senggol, atau lempar mercon menyala lewat udara sebelum sumbunya habis! Tangkis lemparan dengan Dash tepat waktu, manfaatkan 4 arena 3D (Alun-Alun Pasar Malam, Gudang Petasan, Taman Portal Neon, & Pulau Kawah Lava) dalam Mode Eliminasi atau Panas 90 Detik!',
    howToPlay: HOW_TO_PLAY,
    minPlayers: 2,
    maxPlayers: 8,
    estimatedSeconds: 105,
    controllerType: 'joystick+2buttons',
    badge: '💣 3D Hot Potato',
    accentColor: '#FF3B30',
    previewImage: '/previews/oper-mercon.jpg',
  };

  private readonly config: OperMerconConfig;
  private readonly explicitArenaId?: OperArenaId;
  private readonly explicitMode?: OperModeId;
  private readonly renderer = new OperMerconRenderer();
  private readonly audio = new OperMerconAudioEngine();

  private hooks: GameHostHooks | null = null;
  private state: OperMerconState | null = null;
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
    configOverrides: Partial<OperMerconConfig> = {},
    arenaId?: OperArenaId,
    mode?: OperModeId,
  ) {
    this.config = { ...OPER_MERCON_CONFIG, ...configOverrides };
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
    const arenaId = this.explicitArenaId ?? getSelectedOperArenaId();
    const mode = this.explicitMode ?? getSelectedOperMode();
    const seed = generateMatchSeed();

    this.state = createOperMerconState(players, {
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
    lastOperSummary = null;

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
      setOperPlayerStick(this.state, playerId, input.x, input.y);
      return;
    }

    if (input.type === 'button' && input.pressed) {
      const events: OperSimEvent[] = [];
      if (input.buttonId === 'a' || input.buttonId === 'action') {
        triggerOperPrimaryAction(this.state, playerId, events);
      } else if (input.buttonId === 'b' || input.buttonId === 'jump') {
        triggerOperJump(this.state, playerId, events);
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
      const events: OperSimEvent[] = [];
      while (this.accumulator >= FIXED_DT) {
        stepOperMercon(this.state, FIXED_DT, events);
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
        this.finalResults = computeOperResults(this.state);
        lastOperSummary = buildOperSummary(this.state);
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

  private processEvents(events: OperSimEvent[]): void {
    if (!this.state) return;
    for (const evt of events) {
      switch (evt.type) {
        case 'tick':
          this.audio.playTick(evt.urgent);
          if (evt.urgent && evt.holderId) {
            this.hooks?.sendFeedback({ type: 'haptic', pattern: [25] }, evt.holderId);
          }
          break;
        case 'pass':
          this.audio.playPass(evt.isClutch);
          this.hooks?.sendFeedback({ type: 'haptic', pattern: [35, 20, 45] }, evt.toId);
          if (evt.isClutch) {
            this.hooks?.sendFeedback({ type: 'haptic', pattern: [25, 15, 25] }, evt.fromId);
          }
          break;
        case 'throw':
          this.audio.playThrow();
          break;
        case 'deflect':
          this.audio.playDeflect();
          this.hooks?.sendFeedback({ type: 'haptic', pattern: [30, 20, 50] }, evt.playerId);
          break;
        case 'dash':
          this.audio.playDash();
          break;
        case 'jump':
          this.audio.playJump();
          break;
        case 'bounce':
          this.audio.playBounce();
          this.hooks?.sendFeedback({ type: 'haptic', pattern: [28] }, evt.playerId);
          break;
        case 'portal':
          this.audio.playPortal();
          this.hooks?.sendFeedback({ type: 'haptic', pattern: [20, 15, 20] }, evt.playerId);
          break;
        case 'lava':
          this.audio.playLavaBurn();
          this.hooks?.sendFeedback({ type: 'haptic', pattern: [70, 30, 70] }, evt.playerId);
          break;
        case 'explosion':
          this.audio.playExplosion();
          if (evt.victimId) {
            this.hooks?.sendFeedback({ type: 'haptic', pattern: [120, 40, 120] }, evt.victimId);
          }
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
    const sorted = computeOperResults(this.state);
    const rankMap = new Map(sorted.map((r) => [r.playerId, r.rank]));

    for (const p of this.state.players) {
      const held = getBombHeldByPlayer(this.state, p.id);
      const primary = getOperPrimaryMode(this.state, p.id);
      const secondary = getOperSecondaryMode(this.state, p.id);
      const fuseTenths = held ? Math.max(0, Math.round(held.fuseLeft * 10)) : 0;
      const head = !p.alive
        ? '💀 Tersingkir Babak Ini'
        : held
          ? `🧨 MERCON DI KAMU! ${held.fuseLeft.toFixed(1)}d`
          : `✅ AMAN · Babak ${this.state.round}/${this.state.totalRounds}`;

      this.hooks.sendFeedback(
        {
          type: 'arena:state',
          phase: 'playing',
          alive: p.alive,
          aliveCount,
          totalPlayers: this.state.players.length,
          timeLeftSec:
            this.state.mode === 'panas'
              ? Math.ceil(this.state.timeRemaining)
              : held
                ? Math.ceil(held.fuseLeft)
                : Math.ceil(
                    this.state.bombs.reduce((m, b) => Math.min(m, b.fuseLeft), 0) || 0,
                  ),
          arenaScalePct: 100,
          pushCooldownMs: Math.round(
            (held ? p.throwCooldown : p.dashCooldown) * 1000,
          ),
          pushCooldownTotalMs: Math.round(
            (held ? this.config.throwCooldownSec : this.config.dashCooldownSec) * 1000,
          ),
          knockouts: p.clutchPasses,
          coins: Math.round(p.score),
          rank: rankMap.get(p.id) ?? 1,
          isRush: Boolean(held && held.fuseLeft <= 3.0),
          stunned: p.stunTimer > 0,
          lastEvent: `${head}|${primary}|${secondary}|${held ? '1' : '0'}|${fuseTenths}`,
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
      return computeOperResults(this.state);
    }
    return this.finalResults;
  }
}

export default new OperMerconGame();
