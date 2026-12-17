import type {
  GameHostHooks,
  GameMeta,
  GameModule,
  GameResult,
  PlayerInputData,
  PlayerPublic,
} from '@ramean/shared';
import { generateMatchSeed } from '../_shared/prng';
import { PindahanRusuhAudioEngine } from './audio';
import {
  PINDAHAN_MODES,
  PINDAHAN_RUSUH_CONFIG,
  getSelectedPindahanMode,
  getSelectedPindahanStageId,
  setSelectedPindahanMode,
  setSelectedPindahanStageId,
  type PindahanModeId,
  type PindahanRusuhConfig,
  type PindahanStageId,
} from './config';
import { PINDAHAN_STAGES, getPindahanStage, type PindahanStageDef } from './levels';
import { PindahanRusuhRenderer } from './renderer';
import {
  FIXED_DT,
  buildPindahanSummary,
  computePindahanResults,
  createPindahanRusuhState,
  getPindahanPrimaryMode,
  getPindahanSecondaryMode,
  setPindahanPlayerStick,
  stepPindahanRusuh,
  triggerPindahanGrabOrThrow,
  triggerPindahanJumpOrSlap,
  type PindahanAwardEntry,
  type PindahanMatchSummary,
  type PindahanRusuhState,
  type PindahanSimEvent,
} from './simulation';

export {
  PINDAHAN_MODES,
  PINDAHAN_RUSUH_CONFIG,
  PINDAHAN_STAGES,
  getPindahanStage,
  getSelectedPindahanMode,
  getSelectedPindahanStageId,
  setSelectedPindahanMode,
  setSelectedPindahanStageId,
};
export type {
  PindahanAwardEntry,
  PindahanMatchSummary,
  PindahanModeId,
  PindahanRusuhConfig,
  PindahanStageDef,
  PindahanStageId,
};

type Phase = 'idle' | 'countdown' | 'playing' | 'finished';

const HOW_TO_PLAY = [
  '1. Arahkan Joystick untuk berlari mengangkut perabot rumah ke bak truk pindahan!',
  '2. Tombol A (🤲 ANGKAT -> 💨 LEMPAR): ambil perabot lalu lempar ke truk atau terobos jendela kaca! Barang berat (sofa, kulkas, piano) jauh lebih ngebut jika diangkat BERDUA!',
  '3. Tombol B (⬆️ LOMPAT / 👋 TAMPAR): lompati halangan atau tampar kucing oyen, hantu, maupun lawan yang menghalangi!',
].join('\n');

let lastPindahanSummary: PindahanMatchSummary | null = null;

export function getLastPindahanRusuhSummary(): PindahanMatchSummary | null {
  return lastPindahanSummary;
}

export class PindahanRusuhGame implements GameModule<HTMLElement> {
  readonly meta: GameMeta = {
    id: 'pindahan-rusuh',
    name: 'Pindahan Rusuh 3D',
    tagline: 'Angkut sofa & kulkas ke truk pindahan, lempar tembus kaca atau duel 2 truk!',
    description:
      'Game pindahan rumah 3D penuh fisika ala Moving Out untuk 2–8 pemain! Angkat perabot berat berdua, lempar TV menembus jendela kaca depan, usir kucing oyen & hantu usil, atau adu cepat dalam mode Duel 2 Truk di 4 arena 3D: Rumah Cluster Komplek, Kosan Lorong Sempit, Rumah Tua Berhantu, & Gudang Ekspedisi Konveyor!',
    howToPlay: HOW_TO_PLAY,
    minPlayers: 2,
    maxPlayers: 8,
    estimatedSeconds: 85,
    controllerType: 'joystick+2buttons',
    badge: '📦 3D Co-op Pindahan',
    accentColor: '#EA580C',
    previewImage: '/previews/pindahan-rusuh.jpg',
  };

  private readonly config: PindahanRusuhConfig;
  private readonly explicitStageId?: PindahanStageId;
  private readonly explicitMode?: PindahanModeId;
  private readonly renderer = new PindahanRusuhRenderer();
  private readonly audio = new PindahanRusuhAudioEngine();

  private hooks: GameHostHooks | null = null;
  private state: PindahanRusuhState | null = null;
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
    configOverrides: Partial<PindahanRusuhConfig> = {},
    stageId?: PindahanStageId,
    mode?: PindahanModeId,
  ) {
    this.config = { ...PINDAHAN_RUSUH_CONFIG, ...configOverrides };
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
    const stageId = this.explicitStageId ?? getSelectedPindahanStageId();
    const mode = this.explicitMode ?? getSelectedPindahanMode();
    const seed = generateMatchSeed();

    this.state = createPindahanRusuhState(players, {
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
    lastPindahanSummary = null;

    const modeDef = PINDAHAN_MODES.find((m) => m.id === mode) ?? PINDAHAN_MODES[0]!;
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
      setPindahanPlayerStick(this.state, playerId, input.x, input.y);
      return;
    }

    if (input.type === 'button' && input.pressed) {
      const events: PindahanSimEvent[] = [];
      if (input.buttonId === 'a' || input.buttonId === 'jump') {
        triggerPindahanGrabOrThrow(this.state, playerId, events);
      } else if (input.buttonId === 'b' || input.buttonId === 'action') {
        triggerPindahanJumpOrSlap(this.state, playerId, events);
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
        const modeDef = PINDAHAN_MODES.find((m) => m.id === this.state!.mode) ?? PINDAHAN_MODES[0]!;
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
      const events: PindahanSimEvent[] = [];
      while (this.accumulator >= FIXED_DT) {
        stepPindahanRusuh(this.state, FIXED_DT, events);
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
        this.finalResults = computePindahanResults(this.state);
        lastPindahanSummary = buildPindahanSummary(this.state);
        this.audio.playMatchOver();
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

  private processEvents(events: PindahanSimEvent[]): void {
    if (!this.state) return;
    for (const evt of events) {
      switch (evt.type) {
        case 'grab':
          this.audio.playGrab(evt.coop, evt.heavy);
          this.renderer.spawnBurst(evt.x, evt.y, evt.z, evt.coop ? '#22C55E' : '#FACC15', 7, 5);
          this.hooks?.sendFeedback({ type: 'haptic', pattern: evt.coop ? [20, 15, 25] : [18] }, evt.playerId);
          break;
        case 'throw':
          this.audio.playThrow(evt.coop);
          this.renderer.spawnBurst(evt.x, evt.y, evt.z, '#F97316', 8, 6.5);
          this.hooks?.sendFeedback({ type: 'haptic', pattern: [24] }, evt.playerId);
          break;
        case 'jump':
          this.audio.playJump();
          break;
        case 'slap':
          this.audio.playSlap(evt.hitKind !== 'miss');
          this.renderer.spawnBurst(evt.x, evt.y, evt.z, evt.hitKind === 'pest' ? '#A855F7' : '#EF4444', 10, 7.5);
          this.hooks?.sendFeedback({ type: 'haptic', pattern: [30] }, evt.attackerId);
          if (evt.hitKind === 'rival' && evt.targetId) {
            this.hooks?.sendFeedback({ type: 'haptic', pattern: [60] }, evt.targetId);
          }
          break;
        case 'window_smash':
          this.audio.playWindowSmash();
          this.renderer.spawnBurst(evt.x, evt.y, evt.z, '#7DD3FC', 18, 9.5);
          if (evt.playerId) {
            this.hooks?.sendFeedback({ type: 'haptic', pattern: [35, 15, 40] }, evt.playerId);
          }
          break;
        case 'deliver':
          this.audio.playDeliver(evt.coop);
          this.renderer.spawnBurst(evt.x, evt.y, evt.z, '#FACC15', 16, 8.5);
          for (const cid of evt.carrierIds) {
            this.hooks?.sendFeedback({ type: 'haptic', pattern: [25, 18, 35] }, cid);
          }
          break;
        case 'pest_hit':
          this.audio.playPestHit();
          this.renderer.spawnBurst(evt.x, evt.y, evt.z, '#EF4444', 10, 7);
          this.hooks?.sendFeedback({ type: 'haptic', pattern: [65] }, evt.playerId);
          break;
        case 'door_toggle':
          this.audio.playDoorToggle(evt.opened);
          break;
        case 'wave_clear':
          this.audio.playDeliver(true);
          break;
      }
    }
  }

  private pushPlayerHuds(): void {
    if (!this.state || !this.hooks) return;
    const ranked = [...this.state.players].sort((a, b) => b.score - a.score);
    const rankById = new Map<string, number>();
    ranked.forEach((p, idx) => rankById.set(p.id, idx + 1));

    const pct = Math.min(
      100,
      Math.round((this.state.totalDelivered / Math.max(1, this.state.stage.targetDeliveriesCoop)) * 100),
    );

    for (const p of this.state.players) {
      const primary = getPindahanPrimaryMode(this.state, p);
      const secondary = getPindahanSecondaryMode(this.state, p);
      const heldItem = p.holdingItemId
        ? this.state.items.find((it) => it.id === p.holdingItemId)
        : null;
      const heldLabel = heldItem
        ? `${heldItem.emoji} ${heldItem.label}${heldItem.heavy && heldItem.carrierIds.length === 1 ? ' (BERAT!)' : ''}`
        : 'Tangan Kosong';
      const teamFlag = this.state.mode === 'rival' ? (p.team === 0 ? 'O' : 'B') : 'C';
      const deliveredInfo =
        this.state.mode === 'rival'
          ? `${this.state.teamDelivered[p.team]}`
          : `${this.state.totalDelivered}/${this.state.stage.targetDeliveriesCoop}`;

      // Format: PR|primary|secondary|teamFlag|deliveredInfo|heldLabel
      const lastEvent = `PR|${primary}|${secondary}|${teamFlag}|${deliveredInfo}|${heldLabel}`;

      this.hooks.sendFeedback(
        {
          type: 'arena:state',
          phase: 'playing',
          alive: true,
          aliveCount: this.state.players.length,
          totalPlayers: this.state.players.length,
          timeLeftSec: Math.ceil(this.state.timeLeftSec),
          arenaScalePct: pct,
          pushCooldownMs: Math.round(p.slapCooldown * 1000),
          pushCooldownTotalMs: Math.round(this.config.slapCooldownSec * 1000),
          knockouts: p.deliveredCount,
          coins: Math.round(p.score),
          rank: rankById.get(p.id) ?? 1,
          isRush: this.state.timeLeftSec <= 15,
          stunned: p.stunTimer > 0,
          lastEvent,
        },
        p.id,
      );
    }
  }

  render(): void {
    if (!this.state) return;
    const countdownSec = Math.max(0, Math.ceil(this.config.countdownSec - this.phaseElapsed));
    this.renderer.render(this.state, this.lastDt, this.phase, countdownSec);
  }

  end(): void {
    this.phase = 'idle';
    this.state = null;
    this.renderer.dispose();
    this.audio.dispose();
  }

  getResults(): GameResult[] {
    if (this.state) {
      return computePindahanResults(this.state);
    }
    return this.finalResults;
  }

  destroy(): void {
    this.end();
    this.hooks = null;
  }
}

export default new PindahanRusuhGame();
