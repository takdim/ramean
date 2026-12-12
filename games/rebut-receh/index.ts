import type {
  GameHostHooks,
  GameMeta,
  GameModule,
  GameResult,
  PlayerInputData,
  PlayerPublic,
} from '@ramean/shared';
import { generateMatchSeed } from '../_shared/prng';
import { RecehAudioEngine } from './audio';
import {
  getSelectedRecehMapId,
  getSelectedRecehMode,
  REBUT_RECEH_CONFIG,
  RECEH_MODES,
  setSelectedRecehMapId,
  setSelectedRecehMode,
  type RebutRecehConfig,
  type RecehMapId,
  type RecehModeId,
} from './config';
import { getRecehMap, RECEH_MAPS, type RecehMapDef } from './levels';
import { RebutRecehRenderer } from './renderer';
import {
  buildRecehSummary,
  computeRecehResults,
  createRecehState,
  getPlayerTotalScore,
  getRecehContextActions,
  setRecehPlayerStick,
  stepRecehSimulation,
  triggerRecehDash,
  triggerRecehJump,
  type RecehMatchSummary,
  type RecehSimEvent,
  type RecehState,
} from './simulation';

export {
  REBUT_RECEH_CONFIG,
  RECEH_MAPS,
  RECEH_MODES,
  getRecehMap,
  getSelectedRecehMapId,
  setSelectedRecehMapId,
  getSelectedRecehMode,
  setSelectedRecehMode,
  type RebutRecehConfig,
  type RecehMapDef,
  type RecehMapId,
  type RecehModeId,
  type RecehMatchSummary,
};

const HOW_TO_PLAY = [
  '1. Gerak pakai Joystick di 4 Pulau Harta 3D bertingkat (ada ramp & trampolin otomatis!).',
  '2. Tekan A (💥 SENGGOL / DASH) untuk ngebut, rampok 2–3 koin langsung dari lawan, & hancurkan peti harta kayu!',
  '3. Tekan B (🦘 LOMPAT 3D) untuk naik ke teras atas, melompati bom menggelinding, & sambar mahkota udara! 15 detik terakhir = FEVER 2× KOIN!',
].join('\n');

let lastRebutRecehSummary: RecehMatchSummary | null = null;

export function getLastRebutRecehSummary(): RecehMatchSummary | null {
  return lastRebutRecehSummary;
}

export class RebutRecehGame implements GameModule<HTMLElement> {
  readonly meta: GameMeta = {
    id: 'rebut-receh',
    name: 'Rebut Receh',
    tagline: 'Rebutan harta 3D di 4 pulau bertingkat — Senggol rampok koin, lompati bom, & FEVER 2×!',
    description:
      'Aksi rebutan koin 3D penuh selama 60 detik di 4 pulau bertingkat! Pakai Tombol A (Senggol/Dash) buat rampok 2–3 koin lawan & pecahkan peti kayu, Tombol B (Lompat 3D) buat naik teras & lompati bom menggelinding, kumpulkan Magnet & Perisai Emas, plus 15 detik terakhir FEVER 2× Koin!',
    howToPlay: HOW_TO_PLAY,
    minPlayers: 2,
    maxPlayers: 8,
    estimatedSeconds: REBUT_RECEH_CONFIG.matchDurationSec,
    controllerType: 'joystick+2buttons',
    badge: '🪙 3D Harta',
    accentColor: '#FFD23F',
  };

  private readonly config: RebutRecehConfig;
  private readonly fixedSeed: number | undefined;
  private readonly explicitMapId: RecehMapId | undefined;
  private readonly explicitMode: RecehModeId | undefined;

  private readonly renderer = new RebutRecehRenderer();
  private readonly audio = new RecehAudioEngine();

  private hooks: GameHostHooks | null = null;
  private state: RecehState | null = null;
  private accumulator = 0;
  private feedbackTimer = 0;
  private lastTickSecond = -1;
  private completedSent = false;
  private finalResults: GameResult[] = [];

  constructor(
    fixedSeed?: number,
    configOverrides: Partial<RebutRecehConfig> = {},
    mapId?: RecehMapId,
    mode?: RecehModeId,
  ) {
    this.fixedSeed = fixedSeed;
    this.config = { ...REBUT_RECEH_CONFIG, ...configOverrides };
    this.explicitMapId = mapId;
    this.explicitMode = mode;
  }

  getCurrentSeed(): number | null {
    return this.state?.seed ?? null;
  }

  getState(): RecehState | null {
    return this.state;
  }

  mount(container: HTMLElement, hooks: GameHostHooks): void {
    this.hooks = hooks;
    this.renderer.mount(container);
  }

  start(players: PlayerPublic[]): void {
    const seed = this.fixedSeed ?? generateMatchSeed();
    const mapId = this.explicitMapId ?? getSelectedRecehMapId();
    const mode = this.explicitMode ?? getSelectedRecehMode();
    const map = getRecehMap(mapId);

    this.state = createRecehState(players, seed, this.config, map, mode);
    this.accumulator = 0;
    this.feedbackTimer = 0;
    this.lastTickSecond = this.config.matchDurationSec;
    this.completedSent = false;
    this.finalResults = [];
    lastRebutRecehSummary = null;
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
      setRecehPlayerStick(this.state, playerId, data.x, data.y);
      if (data.action) {
        const evs = triggerRecehDash(this.state, playerId);
        if (evs.length > 0) this.handleEvents(evs);
      }
      return;
    }

    if (data.type === 'button' && data.pressed) {
      if (data.buttonId === 'a' || data.buttonId === 'push' || data.buttonId === 'dash') {
        const evs = triggerRecehDash(this.state, playerId);
        if (evs.length > 0) {
          this.handleEvents(evs);
          this.broadcastArenaState();
        }
      } else if (data.buttonId === 'b' || data.buttonId === 'jump') {
        const evs = triggerRecehJump(this.state, playerId);
        if (evs.length > 0) {
          this.handleEvents(evs);
          this.broadcastArenaState();
        }
      }
    }
  }

  update(rawDt: number): void {
    if (!this.state || this.state.phase === 'finished') return;
    const clampedDt = Math.min(Math.max(0, rawDt), this.config.maxAccumulatorDt);
    this.accumulator += clampedDt;

    const fixedDt = this.config.fixedDt;
    while (this.accumulator >= fixedDt) {
      this.accumulator -= fixedDt;
      const evs = stepRecehSimulation(this.state, fixedDt);
      if (evs.length > 0) {
        this.handleEvents(evs);
      }
      if ((this.state.phase as string) === 'finished') {
        this.finishMatch();
        return;
      }
    }

    if (this.state.phase === 'playing') {
      const wholeSec = Math.max(0, Math.ceil(this.state.timeLeftSec));
      if (wholeSec !== this.lastTickSecond) {
        this.lastTickSecond = wholeSec;
        if (wholeSec > 0 && wholeSec <= 5) {
          this.hooks?.playSfx('tick');
        }
      }

      this.feedbackTimer += clampedDt;
      if (this.feedbackTimer >= 0.14) {
        this.feedbackTimer = 0;
        this.broadcastArenaState();
      }
    }
  }

  render(): void {
    if (!this.state) return;
    const reduceMotion = Boolean(this.hooks?.isReduceMotion());
    this.renderer.render(this.state, this.config.fixedDt, reduceMotion);
  }

  end(): void {
    this.renderer.unmount();
    this.state = null;
  }

  getResults(): GameResult[] {
    if (this.finalResults.length > 0) return this.finalResults;
    if (!this.state) return [];
    return computeRecehResults(this.state);
  }

  private handleEvents(events: RecehSimEvent[]): void {
    if (!this.state) return;
    const reduceMotion = Boolean(this.hooks?.isReduceMotion());
    this.renderer.spawnEventEffects(events, reduceMotion);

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
          this.broadcastArenaState();
          break;
        case 'coin_pickup':
          this.audio.playCoin(ev.kind, ev.combo, ev.isFever);
          this.hooks?.playSfx(ev.kind === 'silver' ? 'pop' : 'correct');
          this.hooks?.sendFeedback(
            { type: 'haptic', pattern: ev.kind === 'silver' ? [18] : [30, 18, 42] },
            ev.playerId,
          );
          break;
        case 'dash':
          this.audio.playDash();
          this.hooks?.sendFeedback({ type: 'haptic', pattern: [24] }, ev.playerId);
          break;
        case 'dash_steal':
          this.audio.playSteal();
          this.hooks?.sendFeedback({ type: 'haptic', pattern: [35, 20, 45] }, ev.attackerId);
          this.hooks?.sendFeedback({ type: 'haptic', pattern: [80, 30, 90] }, ev.victimId);
          if (ev.stolenCount > 0) {
            this.hooks?.sendFeedback(
              { type: 'toast', message: `🥷 Rampok +${ev.stolenCount} koin!` },
              ev.attackerId,
            );
            this.hooks?.sendFeedback(
              { type: 'toast', message: `😱 Disenggol! -${ev.stolenCount} koin dirampok!` },
              ev.victimId,
            );
          }
          break;
        case 'dash_blocked':
          this.audio.playShieldBlock();
          this.hooks?.sendFeedback({ type: 'haptic', pattern: [30, 20, 30] }, ev.victimId);
          break;
        case 'jump':
          this.audio.playJump();
          break;
        case 'trampoline':
          this.audio.playTrampoline();
          this.hooks?.sendFeedback({ type: 'haptic', pattern: [25, 25] }, ev.playerId);
          break;
        case 'crate_hit':
          this.audio.playCrateHit();
          this.hooks?.sendFeedback({ type: 'haptic', pattern: [22] }, ev.playerId);
          break;
        case 'crate_smash':
          this.audio.playCrateSmash(ev.giant);
          this.hooks?.playSfx('correct');
          this.hooks?.sendFeedback({ type: 'haptic', pattern: [40, 25, 60] }, ev.playerId);
          break;
        case 'cannon_fire':
          this.audio.playCannonFire();
          break;
        case 'bomb_explode':
          this.audio.playBombExplode();
          break;
        case 'bomb_hit':
          this.hooks?.playSfx('wrong');
          this.hooks?.sendFeedback({ type: 'haptic', pattern: [100, 35, 130] }, ev.playerId);
          this.hooks?.sendFeedback(
            {
              type: 'toast',
              message:
                ev.droppedCount > 0
                  ? `💣 Kena bom! -${ev.droppedCount} koin berhamburan!`
                  : '💣 Terpental bom! Lompat pakai B!',
            },
            ev.playerId,
          );
          break;
        case 'bomb_blocked':
          this.audio.playShieldBlock();
          this.hooks?.sendFeedback({ type: 'haptic', pattern: [35, 20, 35] }, ev.playerId);
          this.hooks?.sendFeedback(
            { type: 'toast', message: '🛡️ Perisai Emas menahan ledakan bom!' },
            ev.playerId,
          );
          break;
        case 'powerup_pickup':
          this.audio.playPowerup(ev.kind);
          this.hooks?.playSfx('correct');
          this.hooks?.sendFeedback({ type: 'haptic', pattern: [35, 25, 50] }, ev.playerId);
          this.hooks?.sendFeedback(
            {
              type: 'toast',
              message:
                ev.kind === 'magnet'
                  ? '🧲 MAGNET KOIN aktif 7 detik!'
                  : '🛡️ PERISAI EMAS aktif! Aman dari bom & senggol!',
            },
            ev.playerId,
          );
          break;
        case 'totem_bonk':
          this.audio.playTotemBonk();
          this.hooks?.sendFeedback({ type: 'haptic', pattern: [65] }, ev.playerId);
          break;
        case 'fountain_burst':
          this.audio.playFountain();
          break;
        case 'vault_deposit':
          this.audio.playVaultDeposit();
          this.hooks?.playSfx('correct');
          this.hooks?.sendFeedback({ type: 'haptic', pattern: [30, 20, 50] }, ev.playerId);
          this.hooks?.sendFeedback(
            {
              type: 'toast',
              message: `🏦 Setor ${ev.deposited} koin (+${ev.bonus} bonus Brankas)!`,
            },
            ev.playerId,
          );
          break;
        case 'fever_start':
          this.audio.playFeverSiren();
          this.hooks?.playSfx('go');
          this.hooks?.sendFeedback({ type: 'haptic', pattern: [60, 35, 60, 35, 90] });
          this.hooks?.sendFeedback({
            type: 'toast',
            message: '🔥 FEVER 2× KOIN! 15 detik terakhir + Hujan Peti Harta!',
          });
          break;
        case 'match_end':
          break;
      }
    }
  }

  private broadcastArenaState(): void {
    if (!this.state || !this.hooks || this.state.phase !== 'playing') return;
    const standings = computeRecehResults(this.state);
    const rankById = new Map(standings.map((r) => [r.playerId, r.rank]));

    for (const p of this.state.players) {
      const ctx = getRecehContextActions(this.state, p.id);
      const lastEvent = `${ctx.statusBadge}|${ctx.primary}|${ctx.secondary}`;
      this.hooks.sendFeedback(
        {
          type: 'arena:state',
          phase: 'playing',
          alive: true,
          aliveCount: this.state.players.length,
          totalPlayers: this.state.players.length,
          timeLeftSec: this.state.timeLeftSec,
          arenaScalePct: 100,
          pushCooldownMs: Math.round(p.dashCooldown * 1000),
          pushCooldownTotalMs: Math.round(this.config.dashCooldownSec * 1000),
          knockouts: p.stealsCount,
          coins: getPlayerTotalScore(p),
          rank: rankById.get(p.id) ?? standings.length,
          isRush: this.state.isFever,
          stunned: p.stunTimer > 0,
          lastEvent,
        },
        p.id,
      );
    }
  }

  private finishMatch(): void {
    if (!this.state || this.completedSent) return;
    this.completedSent = true;
    this.finalResults = computeRecehResults(this.state);
    lastRebutRecehSummary = buildRecehSummary(this.state);
    this.hooks?.playSfx('fanfare');
    this.hooks?.onGameComplete(this.finalResults);
  }
}

const rebutReceh = new RebutRecehGame();
export default rebutReceh;
