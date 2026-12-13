import type {
  GameHostHooks,
  GameMeta,
  GameModule,
  GameResult,
  PlayerInputData,
  PlayerPublic,
} from '@ramean/shared';
import { generateMatchSeed } from '../_shared/prng';
import { UbinLavaAudioEngine } from './audio';
import {
  UBIN_LAVA_CONFIG,
  UBIN_MODES,
  UBIN_TILE_COLORS,
  getSelectedUbinArenaId,
  getSelectedUbinMode,
  getUbinTileColor,
  setSelectedUbinArenaId,
  setSelectedUbinMode,
  type UbinArenaId,
  type UbinLavaConfig,
  type UbinModeId,
  type UbinTileColorDef,
  type UbinTileColorId,
} from './config';
import { UBIN_ARENAS, getUbinArena, type UbinArenaDef } from './levels';
import { UbinLavaRenderer } from './renderer';
import {
  FIXED_DT,
  buildUbinSummary,
  computeUbinResults,
  createUbinLavaState,
  getSafeColorMeta,
  getUbinPrimaryMode,
  getUbinSecondaryMode,
  setUbinPlayerStick,
  stepUbinLava,
  triggerUbinJumpOrDive,
  triggerUbinShoveOrDash,
  type UbinAwardEntry,
  type UbinLavaState,
  type UbinMatchSummary,
  type UbinSimEvent,
} from './simulation';

export {
  UBIN_ARENAS,
  UBIN_LAVA_CONFIG,
  UBIN_MODES,
  UBIN_TILE_COLORS,
  getSelectedUbinArenaId,
  getSelectedUbinMode,
  getUbinArena,
  getUbinTileColor,
  setSelectedUbinArenaId,
  setSelectedUbinMode,
};
export type {
  UbinArenaDef,
  UbinArenaId,
  UbinAwardEntry,
  UbinLavaConfig,
  UbinMatchSummary,
  UbinModeId,
  UbinTileColorDef,
  UbinTileColorId,
};

type Phase = 'idle' | 'countdown' | 'playing' | 'finished';

const HOW_TO_PLAY = [
  '1. Joystick kiri buat lari di atas ubin heksagonal 3D & cari pijakan aman!',
  '2. Tombol A (⬆️ LOMPAT -> 🦅 DIVE): lompat antar ubin, tekan lagi di udara untuk Terjang Dive melewati jurang!',
  '3. Tombol B (💥 SIKUT / 💨 DASH): sikut lawan ke lahar buat bonus Sabotase +80, atau Dash ke warna aman!',
].join('\n');

let lastUbinSummary: UbinMatchSummary | null = null;

export function getLastUbinLavaSummary(): UbinMatchSummary | null {
  return lastUbinSummary;
}

export class UbinLavaGame implements GameModule<HTMLElement> {
  readonly meta: GameMeta = {
    id: 'ubin-lava',
    name: 'Ubin Lava 3D',
    tagline: '2 mode pesta di atas magma: Lantai Runtuh 3 Tingkat & Cari Warna Aman!',
    description:
      'Party game 3D ala Pummel Party & Hex-A-Gone untuk 2–8 pemain! Mainkan 2 mode seru dalam 1 game: Lantai Runtuh 3 Tingkat (setiap ubin yang diinjak langsung ambruk!) atau Cari Warna Aman (rebutan warna sebelum ubin lain jatuh ke lahar!) di 4 kawah 3D: Kawah Merapi, Candi Obsidian, Pabrik Peleburan, & Kawah Es-Api!',
    howToPlay: HOW_TO_PLAY,
    minPlayers: 2,
    maxPlayers: 8,
    estimatedSeconds: 100,
    controllerType: 'joystick+2buttons',
    badge: '🌋 3D Magma Party',
    accentColor: '#EF4444',
    previewImage: '/previews/ubin-lava.jpg',
  };

  private readonly config: UbinLavaConfig;
  private readonly explicitArenaId?: UbinArenaId;
  private readonly explicitMode?: UbinModeId;
  private readonly renderer = new UbinLavaRenderer();
  private readonly audio = new UbinLavaAudioEngine();

  private hooks: GameHostHooks | null = null;
  private state: UbinLavaState | null = null;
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
    configOverrides: Partial<UbinLavaConfig> = {},
    arenaId?: UbinArenaId,
    mode?: UbinModeId,
  ) {
    this.config = { ...UBIN_LAVA_CONFIG, ...configOverrides };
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
    const arenaId = this.explicitArenaId ?? getSelectedUbinArenaId();
    const mode = this.explicitMode ?? getSelectedUbinMode();
    const seed = generateMatchSeed();

    this.state = createUbinLavaState(players, {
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
    lastUbinSummary = null;

    const modeDef = UBIN_MODES.find((m) => m.id === mode) ?? UBIN_MODES[0]!;
    this.hooks?.sendFeedback({
      type: 'arena:countdown',
      secondsLeft: Math.ceil(this.config.countdownSec),
      gameName: this.meta.name,
      instructions: `${modeDef.emoji} ${modeDef.label} · ${this.state.arena.emoji} ${this.state.arena.name}: ${this.state.arena.mechanicSummary}`,
    });

    this.render();
  }

  onInput(playerId: string, input: PlayerInputData): void {
    if (!this.state || this.phase !== 'playing') return;

    if (input.type === 'joystick') {
      setUbinPlayerStick(this.state, playerId, input.x, input.y);
      return;
    }

    if (input.type === 'button' && input.pressed) {
      const events: UbinSimEvent[] = [];
      if (input.buttonId === 'a' || input.buttonId === 'jump') {
        triggerUbinJumpOrDive(this.state, playerId, events);
      } else if (input.buttonId === 'b' || input.buttonId === 'action') {
        triggerUbinShoveOrDash(this.state, playerId, events);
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
        const modeDef = UBIN_MODES.find((m) => m.id === this.state!.mode) ?? UBIN_MODES[0]!;
        this.hooks?.sendFeedback({
          type: 'arena:countdown',
          secondsLeft: secsLeft,
          gameName: this.meta.name,
          instructions: `${modeDef.emoji} ${modeDef.label} · ${this.state.arena.emoji} ${this.state.arena.name}`,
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
      const events: UbinSimEvent[] = [];
      while (this.accumulator >= FIXED_DT) {
        stepUbinLava(this.state, FIXED_DT, events);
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
        this.finalResults = computeUbinResults(this.state);
        lastUbinSummary = buildUbinSummary(this.state);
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

  private processEvents(events: UbinSimEvent[]): void {
    for (const evt of events) {
      switch (evt.type) {
        case 'jump':
          this.audio.playJump();
          break;
        case 'dive':
          this.audio.playDive();
          this.hooks?.sendFeedback({ type: 'haptic', pattern: [22] }, evt.playerId);
          break;
        case 'shove':
          this.audio.playShove();
          this.hooks?.sendFeedback({ type: 'haptic', pattern: [28] }, evt.playerId);
          this.hooks?.sendFeedback({ type: 'haptic', pattern: [50] }, evt.targetId);
          break;
        case 'dash':
          this.audio.playDash();
          break;
        case 'bounce':
          this.audio.playBounce();
          this.hooks?.sendFeedback({ type: 'haptic', pattern: [25, 15, 25] }, evt.playerId);
          break;
        case 'tile_crack':
          this.audio.playTileCrack();
          break;
        case 'tiles_drop':
          this.audio.playTilesDrop();
          break;
        case 'color_call':
          this.audio.playColorCall();
          break;
        case 'tick':
          this.audio.playTick(evt.urgent);
          break;
        case 'gem':
          this.audio.playGem();
          this.hooks?.sendFeedback({ type: 'haptic', pattern: [25, 15, 30] }, evt.playerId);
          break;
        case 'lava_splash':
          this.audio.playLavaSplash();
          this.hooks?.sendFeedback({ type: 'haptic', pattern: [100, 40, 100] }, evt.playerId);
          break;
        case 'sabotage':
          this.audio.playSabotage();
          this.hooks?.sendFeedback({ type: 'haptic', pattern: [40, 20, 60] }, evt.shoverId);
          break;
        case 'meteor_hit':
          this.audio.playMeteor();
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
    const sorted = computeUbinResults(this.state);
    const rankMap = new Map(sorted.map((r) => [r.playerId, r.rank]));
    const safeColor = getSafeColorMeta(this.state);

    for (const p of this.state.players) {
      const primary = getUbinPrimaryMode(this.state, p.id);
      const secondary = getUbinSecondaryMode(this.state, p.id);
      const isDanger =
        p.alive &&
        (this.state.mode === 'warna'
          ? p.onUnsafeTile
          : p.currentLayer === 0 && (p.onCrumblingTile || !p.grounded));

      const head = !p.alive
        ? '🌋 Nyebur ke Lahar!'
        : this.state.mode === 'warna'
          ? `${safeColor.emoji} WARNA AMAN: ${safeColor.label}!`
          : `🧱 Lantai ${p.currentLayer + 1}/3 · Babak ${this.state.round}/${this.state.totalRounds}`;

      const timeLeft =
        this.state.mode === 'warna'
          ? Math.max(0, Math.ceil(this.state.warnaTimer))
          : Math.max(0, Math.ceil(this.state.config.maxRoundDurationSec - this.state.roundElapsed));

      const extraTag =
        this.state.mode === 'warna' ? safeColor.id : `L${p.currentLayer + 1}`;

      this.hooks.sendFeedback(
        {
          type: 'arena:state',
          phase: 'playing',
          alive: p.alive,
          aliveCount,
          totalPlayers: this.state.players.length,
          timeLeftSec: timeLeft,
          arenaScalePct: 100,
          pushCooldownMs: Math.round(p.actionCooldown * 1000),
          pushCooldownTotalMs: Math.round(this.config.actionCooldownSec * 1000),
          knockouts: p.sabotageKOs,
          coins: Math.round(p.score),
          rank: rankMap.get(p.id) ?? 1,
          isRush: isDanger,
          stunned: p.stunTimer > 0,
          lastEvent: `${head}|${primary}|${secondary}|${this.state.mode}|${extraTag}|${isDanger ? '1' : '0'}`,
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
      return computeUbinResults(this.state);
    }
    return this.finalResults;
  }
}

export default new UbinLavaGame();
