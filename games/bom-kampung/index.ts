import type {
  GameHostHooks,
  GameMeta,
  GameModule,
  GameResult,
  PlayerInputData,
  PlayerPublic,
} from '@ramean/shared';
import { generateMatchSeed } from '../_shared/prng';
import { BomAudioEngine } from './audio';
import {
  BOM_KAMPUNG_CONFIG,
  BOM_MODES,
  getSelectedBomArenaId,
  getSelectedBomMode,
  setSelectedBomArenaId,
  setSelectedBomMode,
  type BomArenaId,
  type BomKampungConfig,
  type BomModeId,
} from './config';
import { BOM_ARENAS, getBomArena, type BomArenaDef } from './levels';
import { BomKampungRenderer } from './renderer';
import {
  FIXED_DT,
  buildBomSummary,
  computeBomResults,
  createBomKampungState,
  getBomSecondaryMode,
  setBomPlayerStick,
  stepBomKampung,
  triggerBomPlace,
  triggerBomSecondary,
  type BomAwardEntry,
  type BomKampungMatchSummary,
  type BomKampungState,
  type BomPlayerStatSummary,
  type BomSimEvent,
} from './simulation';

export {
  BOM_ARENAS,
  BOM_KAMPUNG_CONFIG,
  BOM_MODES,
  getBomArena,
  getSelectedBomArenaId,
  getSelectedBomMode,
  setSelectedBomArenaId,
  setSelectedBomMode,
};
export type {
  BomArenaDef,
  BomArenaId,
  BomAwardEntry,
  BomKampungConfig,
  BomKampungMatchSummary,
  BomModeId,
  BomPlayerStatSummary,
};

type Phase = 'idle' | 'countdown' | 'playing' | 'finished';

const HOW_TO_PLAY = [
  '1. Joystick kiri buat lari di lorong kampung 3D (belokan otomatis mulus!).',
  '2. Tombol A (💣 BOM): taruh bom untuk ledakkan peti, cari power-up, & KO lawan!',
  '3. Tombol B (🥾/🧤/💨): tendang bom meluncur, lempar bom 3D melewati tembok, atau Dash mengelak!',
].join('\n');

let lastBomSummary: BomKampungMatchSummary | null = null;

export function getLastBomKampungSummary(): BomKampungMatchSummary | null {
  return lastBomSummary;
}

export class BomKampungGame implements GameModule<HTMLElement> {
  readonly meta: GameMeta = {
    id: 'bom-kampung',
    name: 'Bom Kampung 3D',
    tagline: 'Ledakkan peti, tendang & lempar bom 3D melewati tembok, lalu bertahan di arena kampung!',
    description:
      'Party game ledakan labirin 3D untuk 2–8 pemain! Pilih 4 arena (Gang Senggol, Pasar Malam ber-Portal, Pabrik Es ber-Ban Berjalan, & Benteng Mercon ber-Tong Mesiu) plus 2 mode (Battle Royale dengan Hantu Pelempar Bom & Chaos Mania 90 detik).',
    howToPlay: HOW_TO_PLAY,
    minPlayers: 2,
    maxPlayers: 8,
    estimatedSeconds: BOM_KAMPUNG_CONFIG.battleDurationSec,
    controllerType: 'joystick+2buttons',
    badge: '💣 3D Bom Battle',
    accentColor: '#FF5400',
    previewImage: '/previews/bom-kampung.jpg',
  };

  private readonly config: BomKampungConfig;
  private readonly explicitArenaId?: BomArenaId;
  private readonly explicitMode?: BomModeId;
  private readonly renderer = new BomKampungRenderer();
  private readonly audio = new BomAudioEngine();

  private hooks: GameHostHooks | null = null;
  private state: BomKampungState | null = null;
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
    configOverrides: Partial<BomKampungConfig> = {},
    arenaId?: BomArenaId,
    mode?: BomModeId,
  ) {
    this.config = { ...BOM_KAMPUNG_CONFIG, ...configOverrides };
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
    const arenaId = this.explicitArenaId ?? getSelectedBomArenaId();
    const mode = this.explicitMode ?? getSelectedBomMode();
    const seed = generateMatchSeed();

    this.state = createBomKampungState(players, {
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
    lastBomSummary = null;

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
      setBomPlayerStick(this.state, playerId, input.x, input.y);
      return;
    }

    if (input.type === 'button' && input.pressed) {
      const events: BomSimEvent[] = [];
      if (input.buttonId === 'a' || input.buttonId === 'bomb') {
        triggerBomPlace(this.state, playerId, events);
      } else if (input.buttonId === 'b' || input.buttonId === 'action') {
        triggerBomSecondary(this.state, playerId, events);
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
      const remaining = Math.max(0, this.config.countdownSec - this.phaseElapsed);
      const ceilSec = Math.ceil(remaining);
      if (ceilSec !== this.lastBroadcastSecond && ceilSec > 0) {
        this.lastBroadcastSecond = ceilSec;
        this.hooks?.sendFeedback({
          type: 'arena:countdown',
          secondsLeft: ceilSec,
          gameName: this.meta.name,
          instructions: `${this.state.arena.emoji} ${this.state.arena.name}: ${this.state.arena.mechanicSummary}`,
        });
      }
      if (remaining <= 0) {
        this.phase = 'playing';
        this.phaseElapsed = 0;
        this.syncPlayerHuds();
      }
      return;
    }

    if (this.phase === 'playing') {
      this.accumulator += clampedDt;
      while (this.accumulator >= FIXED_DT) {
        const events = stepBomKampung(this.state, FIXED_DT);
        this.processEvents(events);
        this.accumulator -= FIXED_DT;
        if (this.state.finished) break;
      }

      this.hudSyncTimer += clampedDt;
      if (this.hudSyncTimer >= 0.16) {
        this.hudSyncTimer = 0;
        this.syncPlayerHuds();
      }

      if (this.state.finished) {
        this.phase = 'finished';
        this.finishDelayTimer = 1.45;
        this.finalResults = computeBomResults(this.state);
        lastBomSummary = buildBomSummary(this.state);
        this.syncPlayerHuds();
      }
      return;
    }

    if (this.phase === 'finished') {
      this.finishDelayTimer -= clampedDt;
      if (this.finishDelayTimer <= 0 && !this.completedSent) {
        this.completedSent = true;
        this.hooks?.onGameComplete(this.finalResults);
      }
    }
  }

  render(): void {
    if (!this.state || this.phase === 'idle') return;
    if (this.phase === 'countdown') {
      const remaining = Math.max(0, this.config.countdownSec - this.phaseElapsed);
      this.renderer.render(this.state, {
        phase: 'countdown',
        countdownSec: remaining,
        dt: this.lastDt,
      });
    } else {
      this.renderer.render(this.state, {
        phase: this.phase === 'finished' ? 'finished' : 'playing',
        dt: this.lastDt,
      });
    }
  }

  getResults(): GameResult[] {
    if (this.finalResults.length > 0) return this.finalResults;
    if (!this.state) return [];
    return computeBomResults(this.state);
  }

  private processEvents(events: BomSimEvent[]): void {
    if (!this.hooks) return;
    for (const ev of events) {
      switch (ev.type) {
        case 'place_bomb':
          this.audio.playPlaceBomb();
          break;
        case 'explode':
          this.audio.playExplosion(ev.intensity ?? 1, false);
          this.renderer.triggerShake(0.32 * (ev.intensity ?? 1));
          break;
        case 'chain_reaction':
          this.audio.playExplosion(1.25, true);
          this.renderer.triggerShake(0.46);
          break;
        case 'barrel_boom':
          this.audio.playExplosion(1.45, true);
          this.renderer.triggerShake(0.56);
          break;
        case 'kick':
          this.audio.playKick();
          if (ev.playerId) {
            this.hooks.sendFeedback({ type: 'haptic', pattern: [24] }, ev.playerId);
          }
          break;
        case 'throw':
          this.audio.playThrow();
          if (ev.playerId) {
            this.hooks.sendFeedback({ type: 'haptic', pattern: [22, 16, 28] }, ev.playerId);
          }
          break;
        case 'dash':
          this.audio.playDash();
          break;
        case 'powerup':
        case 'crown':
          this.audio.playPowerUp();
          if (ev.playerId) {
            this.hooks.sendFeedback({ type: 'haptic', pattern: [28, 18, 40] }, ev.playerId);
          }
          break;
        case 'shield_break':
          this.audio.playShieldBreak();
          if (ev.playerId) {
            this.hooks.sendFeedback({ type: 'haptic', pattern: [60, 25, 60] }, ev.playerId);
          }
          break;
        case 'portal':
          this.audio.playPortal();
          break;
        case 'sudden_death_start':
        case 'iron_drop':
          this.audio.playSuddenDeathDrop();
          this.renderer.triggerShake(0.28);
          break;
        case 'ko':
          this.audio.playKo();
          this.renderer.triggerShake(0.42);
          if (ev.victimId) {
            this.hooks.sendFeedback({ type: 'haptic', pattern: [90, 35, 110] }, ev.victimId);
          }
          break;
      }
    }
  }

  private syncPlayerHuds(): void {
    if (!this.state || !this.hooks) return;
    const results = computeBomResults(this.state);
    const rankMap = new Map(results.map((r) => [r.playerId, r.rank]));
    const aliveCount = this.state.players.filter((p) => p.alive).length;

    for (const p of this.state.players) {
      const secondary = getBomSecondaryMode(this.state, p);
      const gearBadges = [
        `💣×${p.maxBombs}`,
        `🔥${p.fireRange}`,
        p.hasShield ? '🛡️' : '',
        p.hasGlove ? '🧤' : '',
        p.hasSuperBomb ? '🧨' : '',
      ]
        .filter(Boolean)
        .join(' ');

      const statusIcon = p.isGhost
        ? '👻'
        : p.hasShield
          ? '🛡️'
          : p.hasSuperBomb
            ? '🧨'
            : '💣';
      const statusText = p.isGhost
        ? p.ghostThrowCooldown > 0
          ? `Hantu Siap ${p.ghostThrowCooldown.toFixed(1)}d`
          : 'Hantu Siap Lempar Bom!'
        : gearBadges;

      // Encoded suffix for DualButtonController: "<icon> <status>|bom:<secondary>:<ghost|alive>"
      const lastEvent = `${statusIcon} ${statusText}|bom:${secondary}:${p.isGhost ? 'ghost' : 'alive'}`;
      const dashCdMs = p.isGhost
        ? Math.round(p.ghostThrowCooldown * 1000)
        : Math.round(p.dashCooldown * 1000);

      this.hooks.sendFeedback(
        {
          type: 'arena:state',
          phase: 'playing',
          alive: p.alive || p.isGhost,
          aliveCount,
          totalPlayers: this.state.players.length,
          timeLeftSec: Math.max(0, Math.ceil(this.state.timeLeft)),
          arenaScalePct: Math.round((this.state.timeLeft / Math.max(1, this.state.matchDuration)) * 100),
          pushCooldownMs: dashCdMs,
          pushCooldownTotalMs: Math.round(
            (p.isGhost ? this.config.ghostThrowCooldownSec : this.config.dashCooldownSec) * 1000,
          ),
          knockouts: p.kos,
          coins: Math.round(p.score),
          rank: rankMap.get(p.id) ?? 1,
          isRush: this.state.suddenDeathActive,
          stunned: p.isGhost,
          lastEvent,
        },
        p.id,
      );
    }
  }

  end(): void {
    this.phase = 'idle';
    this.renderer.dispose();
    this.audio.dispose();
    this.state = null;
    this.hooks = null;
  }
}

const bomKampungGame = new BomKampungGame();
export default bomKampungGame;
