import type {
  GameHostHooks,
  GameMeta,
  GameModule,
  GameResult,
  PlayerInputData,
  PlayerPublic,
} from '@ramean/shared';
import { generateMatchSeed } from '../_shared/prng';
import { LampuMerahAudioEngine } from './audio';
import {
  LAMPU_MERAH_CONFIG,
  LAMPU_MODES,
  getSelectedLampuMode,
  getSelectedLampuStageId,
  setSelectedLampuMode,
  setSelectedLampuStageId,
  type LampuMerahConfig,
  type LampuModeId,
  type LampuStageId,
} from './config';
import { LAMPU_STAGES, getLampuStage, type LampuStageDef } from './levels';
import { LampuMerahRenderer } from './renderer';
import {
  FIXED_DT,
  buildLampuSummary,
  computeLampuResults,
  createLampuMerahState,
  getLampuPlayerProgressPct,
  getLampuPrimaryMode,
  setLampuPlayerStick,
  stepLampuMerah,
  triggerLampuShove,
  triggerLampuSprintOrFreeze,
  type LampuAwardEntry,
  type LampuMatchSummary,
  type LampuMerahState,
  type LampuSimEvent,
} from './simulation';

export {
  LAMPU_MERAH_CONFIG,
  LAMPU_MODES,
  LAMPU_STAGES,
  getLampuStage,
  getSelectedLampuMode,
  getSelectedLampuStageId,
  setSelectedLampuMode,
  setSelectedLampuStageId,
};
export type {
  LampuAwardEntry,
  LampuMatchSummary,
  LampuMerahConfig,
  LampuModeId,
  LampuStageDef,
  LampuStageId,
};

type Phase = 'idle' | 'countdown' | 'playing' | 'finished';

const HOW_TO_PLAY = [
  '1. Dorong Joystick ke atas untuk lari menuju Garis Finis saat 🟢 LAMPU HIJAU, lalu DIAM TOTAL saat 🔴 LAMPU MERAH!',
  '2. Tombol A (⚡ SPRINT -> 🧊 PATUNG!): pakai Sprint untuk melesat saat hijau; saat lampu kuning/merah tekan untuk REM PATUNG mendadak!',
  '3. Tombol B (💥 SENGGOL!): dorong lawan biar ketahuan gerak kena laser merah! Berlindung di balik tembok juga bikin kamu aman dari scan laser!',
].join('\n');

let lastLampuSummary: LampuMatchSummary | null = null;

export function getLastLampuMerahSummary(): LampuMatchSummary | null {
  return lastLampuSummary;
}

export class LampuMerahGame implements GameModule<HTMLElement> {
  readonly meta: GameMeta = {
    id: 'lampu-merah',
    name: 'Lampu Merah 3D',
    tagline: 'Lomba tahan gerak ala patung-patungan dengan Penjaga Raksasa 3D yang suka menipu!',
    description:
      'Lomba lari tahan gerak 3D super tegang untuk 2–8 pemain! Melesat saat Lampu Hijau, tahan napas atau tekan Rem Patung saat Penjaga Raksasa 3D menoleh dengan laser merah, sembunyi di balik tembok pelindung, dan senggol teman biar gerak duluan di 4 arena: Lapangan Boneka Raksasa, Pasar Malam Neon, Danau Es Licin, & Lab Laser Cyber!',
    howToPlay: HOW_TO_PLAY,
    minPlayers: 2,
    maxPlayers: 8,
    estimatedSeconds: 80,
    controllerType: 'joystick+2buttons',
    badge: '🚦 3D Tahan Gerak',
    accentColor: '#E11D48',
    previewImage: '/previews/lampu-merah.jpg',
  };

  private readonly config: LampuMerahConfig;
  private readonly explicitStageId?: LampuStageId;
  private readonly explicitMode?: LampuModeId;
  private readonly renderer = new LampuMerahRenderer();
  private readonly audio = new LampuMerahAudioEngine();

  private hooks: GameHostHooks | null = null;
  private state: LampuMerahState | null = null;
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
    configOverrides: Partial<LampuMerahConfig> = {},
    stageId?: LampuStageId,
    mode?: LampuModeId,
  ) {
    this.config = { ...LAMPU_MERAH_CONFIG, ...configOverrides };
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
    const stageId = this.explicitStageId ?? getSelectedLampuStageId();
    const mode = this.explicitMode ?? getSelectedLampuMode();
    const seed = generateMatchSeed();

    this.state = createLampuMerahState(players, {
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
    lastLampuSummary = null;

    const modeDef = LAMPU_MODES.find((m) => m.id === mode) ?? LAMPU_MODES[0]!;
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
      setLampuPlayerStick(this.state, playerId, input.x, input.y);
      return;
    }

    if (input.type === 'button' && input.pressed) {
      const events: LampuSimEvent[] = [];
      if (input.buttonId === 'a' || input.buttonId === 'jump') {
        triggerLampuSprintOrFreeze(this.state, playerId, events);
      } else if (input.buttonId === 'b' || input.buttonId === 'action') {
        triggerLampuShove(this.state, playerId, events);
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
        const modeDef = LAMPU_MODES.find((m) => m.id === this.state!.mode) ?? LAMPU_MODES[0]!;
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
      const events: LampuSimEvent[] = [];
      while (this.accumulator >= FIXED_DT) {
        stepLampuMerah(this.state, FIXED_DT, events);
        this.accumulator -= FIXED_DT;
      }
      this.processEvents(events);

      this.hudSyncTimer += clampedDt;
      if (this.hudSyncTimer >= 0.12) {
        this.hudSyncTimer = 0;
        this.pushPlayerHuds();
      }

      if (this.state.finished) {
        this.phase = 'finished';
        this.finishDelayTimer = 0;
        this.finalResults = computeLampuResults(this.state);
        lastLampuSummary = buildLampuSummary(this.state);
        this.audio.playFinish();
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

  private processEvents(events: LampuSimEvent[]): void {
    if (!this.state) return;
    for (const evt of events) {
      switch (evt.type) {
        case 'light_change':
          this.audio.playLightChange(evt.phase);
          if (evt.phase === 'red') {
            this.hooks?.sendFeedback({ type: 'haptic', pattern: [40, 20, 40] });
          }
          break;
        case 'sprint':
          this.audio.playSprint();
          this.renderer.spawnBurst(evt.x, 0.5, evt.z, '#22C55E', 7, 6);
          this.hooks?.sendFeedback({ type: 'haptic', pattern: [20] }, evt.playerId);
          break;
        case 'freeze_clutch':
          this.audio.playFreeze(evt.saved);
          this.renderer.spawnBurst(evt.x, 0.7, evt.z, '#38BDF8', 8, 5);
          this.hooks?.sendFeedback({ type: 'haptic', pattern: [18] }, evt.playerId);
          break;
        case 'shove':
          this.audio.playShove(evt.targetId !== null);
          if (evt.targetId) {
            this.renderer.spawnBurst(evt.x, 0.7, evt.z, '#F97316', 10, 7);
            this.hooks?.sendFeedback({ type: 'haptic', pattern: [24] }, evt.attackerId);
            this.hooks?.sendFeedback({ type: 'haptic', pattern: [55] }, evt.targetId);
          }
          break;
        case 'zapped':
          this.audio.playZap();
          this.renderer.spawnBurst(evt.x, 0.9, evt.z, '#EF4444', 18, 9.5);
          this.hooks?.sendFeedback({ type: 'haptic', pattern: [80, 25, 65] }, evt.playerId);
          break;
        case 'roller_hit':
          this.audio.playShove(true);
          this.renderer.spawnBurst(evt.x, 0.7, evt.z, '#FACC15', 8, 6.5);
          this.hooks?.sendFeedback({ type: 'haptic', pattern: [45] }, evt.playerId);
          break;
        case 'checkpoint':
          this.audio.playCheckpoint();
          this.renderer.spawnBurst(evt.x, 1.0, evt.z, '#FACC15', 12, 7.5);
          this.hooks?.sendFeedback({ type: 'haptic', pattern: [22, 16, 28] }, evt.playerId);
          break;
        case 'coin':
          this.audio.playCoin(evt.golden);
          this.renderer.spawnBurst(evt.x, 0.8, evt.z, evt.golden ? '#FACC15' : '#FB923C', 8, 5.5);
          this.hooks?.sendFeedback({ type: 'haptic', pattern: [15] }, evt.playerId);
          break;
        case 'finish':
          this.audio.playFinish();
          this.renderer.spawnBurst(evt.x, 1.2, evt.z, '#22C55E', 22, 10);
          this.hooks?.sendFeedback({ type: 'haptic', pattern: [30, 20, 40, 20, 60] }, evt.playerId);
          break;
      }
    }
  }

  private pushPlayerHuds(): void {
    if (!this.state || !this.hooks) return;
    const aliveCount = this.state.players.filter((p) => p.alive).length;
    const ranked = [...this.state.players].sort((a, b) => {
      if (a.finished && !b.finished) return -1;
      if (!a.finished && b.finished) return 1;
      if (a.finished && b.finished) return a.finishOrder - b.finishOrder;
      return a.z - b.z;
    });
    const rankById = new Map<string, number>();
    ranked.forEach((p, idx) => rankById.set(p.id, idx + 1));

    const primary = getLampuPrimaryMode(this.state);
    const displaySecs =
      this.state.finishGraceLeftSec !== null
        ? Math.ceil(this.state.finishGraceLeftSec)
        : Math.ceil(this.state.timeLeftSec);

    for (const p of this.state.players) {
      const pct = getLampuPlayerProgressPct(this.state, p);
      const livesStr = this.state.mode === 'gugur' ? String(p.lives) : '-';
      const coverFlag = p.inCover ? '1' : '0';
      const finFlag = p.finished ? '1' : '0';
      // Format: LM|lightPhase|primary|pct|lives|inCover|finished
      const lastEvent = `LM|${this.state.lightPhase}|${primary}|${pct}|${livesStr}|${coverFlag}|${finFlag}`;

      this.hooks.sendFeedback(
        {
          type: 'arena:state',
          phase: 'playing',
          alive: p.alive,
          aliveCount,
          totalPlayers: this.state.players.length,
          timeLeftSec: displaySecs,
          arenaScalePct: pct,
          pushCooldownMs: Math.round(p.shoveCooldown * 1000),
          pushCooldownTotalMs: Math.round(this.config.shoveCooldownSec * 1000),
          knockouts: p.shoveKills,
          coins: Math.round(p.score),
          rank: rankById.get(p.id) ?? 1,
          isRush: this.state.lightPhase === 'red' || this.state.finishGraceLeftSec !== null,
          stunned: p.zapStunTimer > 0,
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
      return computeLampuResults(this.state);
    }
    return this.finalResults;
  }

  destroy(): void {
    this.end();
    this.hooks = null;
  }
}

export default new LampuMerahGame();
