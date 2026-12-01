import type {
  GameHostHooks,
  GameMeta,
  GameModule,
  GameResult,
  PlayerInputData,
  PlayerPublic,
} from '@ramean/shared';
import { generateMatchSeed } from '../_shared/prng';
import { REBUT_PETAK_CONFIG, type RebutPetakConfig } from './config';
import { RebutPetakRenderer } from './renderer';
import {
  buildPetakSummary,
  computePetakResults,
  createPetakState,
  setPetakStick,
  stepPetakSimulation,
  triggerPetakDash,
  type LoggedPetakInput,
  type PetakMatchSummary,
  type PetakSimEvent,
  type PetakState,
} from './simulation';

const HOW_TO_PLAY = [
  '1. Gerakkan blob dengan joystick untuk mewarnai petak arena sebanyak mungkin.',
  '2. Tekan tombol DASH untuk melesat cepat & mengklaim jalur sekaligus (cooldown 4d).',
  '3. Rebut Petak Emas (3× poin), Bom Cat (3×3), & Perisai (kunci wilayah 5d)!',
].join('\n');

let lastPetakSummary: PetakMatchSummary | null = null;

/**
 * Exposes the latest finished Rebut Petak match summary (territory %, tiles claimed,
 * best streak, and final map grid) for the Results screen without altering GameResult.
 */
export function getLastPetakSummary(): PetakMatchSummary | null {
  return lastPetakSummary;
}

export class RebutPetakGame implements GameModule<HTMLElement> {
  readonly meta: GameMeta = {
    id: 'rebut-petak',
    name: 'Rebut Petak',
    tagline: 'Warnai arena sebanyak mungkin dalam 75 detik — Dash, Bom Cat, & Petak Emas!',
    description:
      'Adu cepat merebut wilayah petak di arena 2–8 pemain! Tiap petak terkunci 1,5 detik setelah diklaim; rebut Petak Emas (3×), Bom Cat (3×3), dan Perisai!',
    howToPlay: HOW_TO_PLAY,
    minPlayers: 2,
    maxPlayers: 8,
    estimatedSeconds: REBUT_PETAK_CONFIG.matchDurationSec,
    controllerType: 'joystick+button',
    badge: '🎨 Rebut Wilayah',
    accentColor: '#9B6BFF',
  };

  private readonly config: RebutPetakConfig;
  private readonly renderer = new RebutPetakRenderer();

  private hooks: GameHostHooks | null = null;
  private state: PetakState | null = null;
  private inputLog: LoggedPetakInput[] = [];
  private accumulator = 0;
  private feedbackTimer = 0;
  private completedSent = false;
  private lastStolenHapticMs = new Map<string, number>();

  constructor(configOverrides: Partial<RebutPetakConfig> = {}) {
    this.config = { ...REBUT_PETAK_CONFIG, ...configOverrides };
  }

  mount(container: HTMLElement, hooks: GameHostHooks): void {
    this.hooks = hooks;
    this.renderer.mount(container);
  }

  start(players: PlayerPublic[]): void {
    const seed = generateMatchSeed();
    this.state = createPetakState(players, seed, this.config);
    this.inputLog = [];
    this.accumulator = 0;
    this.feedbackTimer = 0;
    this.completedSent = false;
    this.lastStolenHapticMs.clear();
    lastPetakSummary = null;
    this.renderer.resetVisuals();

    this.hooks?.playSfx('countdown');
    this.hooks?.sendFeedback({
      type: 'arena:countdown',
      secondsLeft: Math.ceil(this.config.countdownSec),
      gameName: this.meta.name,
      instructions: HOW_TO_PLAY,
    });
    this.broadcastHudState();
  }

  onInput(playerId: string, data: PlayerInputData): void {
    if (!this.state) return;

    if (data.type === 'joystick') {
      setPetakStick(this.state, playerId, data.x, data.y);
      this.inputLog.push({
        tick: this.state.tick,
        playerId,
        kind: 'stick',
        x: data.x,
        y: data.y,
      });
      return;
    }

    if (
      data.type === 'button' &&
      data.pressed &&
      (data.buttonId === 'dash' || data.buttonId === 'push')
    ) {
      const dashed = triggerPetakDash(this.state, playerId);
      if (dashed) {
        this.inputLog.push({ tick: this.state.tick, playerId, kind: 'dash' });
        this.hooks?.playSfx('pop');
        this.hooks?.sendFeedback({ type: 'haptic', pattern: [35, 20, 45] }, playerId);
      }
    }
  }

  update(rawDt: number): void {
    if (!this.state || this.state.phase === 'finished') return;

    const clampedDt = Math.min(Math.max(0, rawDt), this.config.maxAccumulatorDt);
    this.accumulator += clampedDt;

    const fixedDt = this.config.fixedDt;
    const allEvents: PetakSimEvent[] = [];
    let finishedNow = false;

    while (this.accumulator >= fixedDt) {
      this.accumulator -= fixedDt;
      const stepEvents = stepPetakSimulation(this.state, fixedDt);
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

    const reduceMotion = this.hooks?.isReduceMotion() ?? false;
    this.handleSimEvents(allEvents, reduceMotion);
    this.renderer.stepVisuals(this.state, clampedDt);

    this.feedbackTimer += clampedDt;
    if (this.feedbackTimer >= 0.1 || allEvents.length > 0) {
      this.feedbackTimer = 0;
      this.broadcastHudState();
    }

    if (finishedNow && !this.completedSent) {
      this.completedSent = true;
      lastPetakSummary = buildPetakSummary(this.state);
      this.hooks?.playSfx('fanfare');
      this.hooks?.onGameComplete(computePetakResults(this.state));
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
    return computePetakResults(this.state);
  }

  private handleSimEvents(events: PetakSimEvent[], reduceMotion: boolean): void {
    if (!this.state || !this.hooks) return;

    const nowMs = this.state.elapsedSec * 1000;

    for (const ev of events) {
      switch (ev.type) {
        case 'countdown_tick':
          this.hooks.playSfx('countdown');
          this.hooks.sendFeedback({
            type: 'arena:countdown',
            secondsLeft: ev.secondsLeft,
            gameName: this.meta.name,
            instructions: HOW_TO_PLAY,
          });
          break;

        case 'match_go':
          this.hooks.playSfx('go');
          this.renderer.showBanner('🎨 REBUT PETAK!!', '#2EC4B6', 1.1);
          this.hooks.sendFeedback({ type: 'haptic', pattern: [40, 25, 65] });
          break;

        case 'tile_claimed': {
          const claimer = this.state.players.find((p) => p.playerId === ev.playerId);
          if (claimer) {
            if (ev.golden) {
              this.renderer.spawnTileBurst(this.state, ev.col, ev.row, '#FFD23F', 10, reduceMotion);
              this.hooks.playSfx('correct');
              this.hooks.sendFeedback({ type: 'haptic', pattern: [45, 20, 60] }, ev.playerId);
            } else if (ev.streak > 0 && ev.streak % this.config.streakHapticStep === 0) {
              this.hooks.sendFeedback({ type: 'haptic', pattern: [28, 18, 28] }, ev.playerId);
            }
          }

          // Rate-limited haptic pulse when a player's tile is stolen
          if (ev.previousOwnerKey) {
            for (const victim of this.state.players) {
              if (victim.ownerKey !== ev.previousOwnerKey) continue;
              const lastAt = this.lastStolenHapticMs.get(victim.playerId) ?? -9999;
              if (nowMs - lastAt >= this.config.stolenHapticCooldownMs) {
                this.lastStolenHapticMs.set(victim.playerId, nowMs);
                this.hooks.sendFeedback({ type: 'haptic', pattern: [32] }, victim.playerId);
              }
            }
          }
          break;
        }

        case 'pickup_collected': {
          const actor = this.state.players.find((p) => p.playerId === ev.playerId);
          const color =
            ev.kind === 'golden_tile'
              ? '#FFD23F'
              : ev.kind === 'paint_bomb'
                ? '#FF6B4A'
                : '#4CC9F0';
          this.renderer.spawnTileBurst(this.state, ev.col, ev.row, color, 14, reduceMotion);
          this.hooks.playSfx('correct');
          this.hooks.sendFeedback({ type: 'haptic', pattern: [40, 20, 50] }, ev.playerId);

          if (actor) {
            const label =
              ev.kind === 'golden_tile'
                ? `⭐ ${actor.name} dapat PETAK EMAS!`
                : ev.kind === 'paint_bomb'
                  ? `💣 ${actor.name} ledakkan BOM CAT!`
                  : `🛡️ ${actor.name} kunci wilayah PERISAI!`;
            this.renderer.showBanner(label, color, 1.3);
            this.hooks.sendFeedback({ type: 'toast', message: label }, ev.playerId);
          }
          break;
        }

        case 'overtime_start':
          this.hooks.playSfx('go');
          this.renderer.showBanner('🔥 SERI! OVERTIME 10 DETIK (2×)!', '#FF6B4A', 2.0);
          this.hooks.sendFeedback({
            type: 'toast',
            message: '🔥 SERI! Overtime 10 detik — tiap klaim bernilai 2×!',
          });
          this.hooks.sendFeedback({ type: 'haptic', pattern: [60, 30, 60, 30, 80] });
          break;

        case 'zoomout_start':
          lastPetakSummary = buildPetakSummary(this.state);
          this.hooks.playSfx('fanfare');
          break;

        default:
          break;
      }
    }
  }

  private broadcastHudState(): void {
    if (!this.state || !this.hooks) return;
    const totalPlayers = this.state.players.length;
    const sorted = [...this.state.players].sort((a, b) => a.rank - b.rank || b.score - a.score);
    const rankRibbon = sorted
      .slice(0, 4)
      .map((p) => `#${p.rank} ${p.name.slice(0, 6)} ${p.areaPct}%`)
      .join(' · ');

    for (const p of this.state.players) {
      this.hooks.sendFeedback(
        {
          type: 'arena:state',
          phase: this.state.phase === 'zoomout' ? 'replay' : 'playing',
          alive: true,
          aliveCount: totalPlayers,
          totalPlayers,
          timeLeftSec: Math.ceil(this.state.timeRemainingSec),
          arenaScalePct: p.areaPct,
          pushCooldownMs: Math.round(p.dashCooldownSec * 1000),
          pushCooldownTotalMs: Math.round(this.config.dashCooldownSec * 1000),
          knockouts: p.totalClaimed,
          coins: p.score,
          rank: p.rank,
          isRush: this.state.phase === 'overtime',
          lastEvent: rankRibbon,
        },
        p.playerId,
      );
    }
  }
}

export default new RebutPetakGame();
