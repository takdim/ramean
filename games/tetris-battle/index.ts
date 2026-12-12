import type {
  GameHostHooks,
  GameMeta,
  GameModule,
  GameResult,
  PlayerInputData,
  PlayerPublic,
} from '@ramean/shared';
import { generateMatchSeed } from '../_shared/prng';
import { TetrisAudioEngine } from './audio';
import {
  getSelectedTetrisMode,
  getSelectedTetrisTheme,
  TETRIS_BATTLE_CONFIG,
  TETRIS_MODES,
  type TetrisBattleConfig,
  type TetrisModeId,
  type TetrisThemeId,
} from './config';
import { TetrisBattleRenderer } from './renderer';
import {
  buildTetrisSummary,
  computeTetrisResults,
  createTetrisState,
  getNextPieces,
  getPendingGarbageCount,
  getStackHeight,
  resolveTargetId,
  setTetrisButton,
  setTetrisJoystick,
  sortPlayersForRanking,
  stepTetrisSimulation,
  type TetrisMatchSummary,
  type TetrisSimEvent,
  type TetrisState,
} from './simulation';

const HOW_TO_PLAY = [
  '1. Geser KIRI/KANAN (tahan untuk geser cepat!), PUTAR (CW/CCW), & HARD DROP buat jatuh instan!',
  '2. Hapus 2–4 baris (TETRIS!) atau T-SPIN & COMBO untuk kirim baris sampah ke papan lawan!',
  '3. Tekan HOLD untuk simpan bidak, TARGET untuk pilih sasaran, & hapus baris cepat untuk TANGKIS sampah!',
].join('\n');

let lastTetrisSummary: TetrisMatchSummary | null = null;

export function getLastTetrisSummary(): TetrisMatchSummary | null {
  return lastTetrisSummary;
}

export class TetrisBattleGame implements GameModule<HTMLElement> {
  readonly meta: GameMeta = {
    id: 'tetris-battle',
    name: 'Tetris Battle',
    tagline: 'Adu susun blok 3D 2–8 pemain! Kirim baris sampah, tangkis kombo, & borong lencana KO!',
    description:
      'Pertarungan Tetris 3D multiplayer untuk 2–8 pemain sekaligus di layar TV! Lengkap dengan 7-bag adil, SRS wall kick, Hold, Ghost Piece, T-Spin, Back-to-Back, sistem tangkis sampah, serta 3 mode seru (Battle Royale, Blitz 2 Menit, Mode Kilat) & 3 panggung arcade 3D!',
    howToPlay: HOW_TO_PLAY,
    minPlayers: 2,
    maxPlayers: 8,
    estimatedSeconds: 120,
    controllerType: 'tetris',
    badge: '🧱 3D Battle',
    accentColor: '#A855F7',
  };

  private readonly config: TetrisBattleConfig;
  private readonly explicitMode?: TetrisModeId;
  private readonly explicitTheme?: TetrisThemeId;
  private readonly renderer = new TetrisBattleRenderer();
  private readonly audio = new TetrisAudioEngine();

  private hooks: GameHostHooks | null = null;
  private state: TetrisState | null = null;
  private accumulator = 0;
  private feedbackTimer = 0;
  private completedSent = false;

  constructor(
    configOverrides: Partial<TetrisBattleConfig> = {},
    mode?: TetrisModeId,
    theme?: TetrisThemeId,
  ) {
    this.config = { ...TETRIS_BATTLE_CONFIG, ...configOverrides };
    this.explicitMode = mode;
    this.explicitTheme = theme;
  }

  mount(container: HTMLElement, hooks: GameHostHooks): void {
    this.hooks = hooks;
    this.renderer.mount(container);
  }

  start(players: PlayerPublic[]): void {
    const seed = generateMatchSeed();
    const mode = this.explicitMode ?? getSelectedTetrisMode();
    const theme = this.explicitTheme ?? getSelectedTetrisTheme();

    this.state = createTetrisState(players, mode, theme, seed, this.config);
    this.accumulator = 0;
    this.feedbackTimer = 0;
    this.completedSent = false;
    lastTetrisSummary = null;
    this.renderer.resetVisuals();

    this.hooks?.playSfx('countdown');
    this.broadcastHud();
  }

  onInput(playerId: string, data: PlayerInputData): void {
    if (!this.state) return;

    let events: TetrisSimEvent[] = [];
    if (data.type === 'button') {
      events = setTetrisButton(this.state, playerId, data.buttonId, data.pressed);
    } else if (data.type === 'joystick') {
      events = setTetrisJoystick(this.state, playerId, data.x, data.y);
    } else {
      return;
    }

    if (events.length > 0) {
      this.handleEvents(events);
      if ((this.state.phase as string) === 'finished') {
        this.finishMatch();
      } else {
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
      const evs = stepTetrisSimulation(state, fixedDt);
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
    return computeTetrisResults(this.state);
  }

  private handleEvents(events: TetrisSimEvent[]): void {
    if (!this.state) return;
    this.renderer.spawnEventEffects(events, this.state);

    for (const ev of events) {
      switch (ev.type) {
        case 'countdown_tick':
          this.hooks?.playSfx('countdown');
          this.broadcastHud();
          break;
        case 'match_start':
          this.hooks?.playSfx('go');
          this.broadcastHud();
          break;
        case 'move':
          this.audio.playMove();
          break;
        case 'rotate':
          this.audio.playRotate();
          break;
        case 'hold':
          this.audio.playHold();
          this.hooks?.sendFeedback({ type: 'haptic', pattern: [15] }, ev.playerId);
          break;
        case 'hard_drop':
          this.audio.playHardDrop();
          this.hooks?.sendFeedback({ type: 'haptic', pattern: [24] }, ev.playerId);
          break;
        case 'piece_lock':
          this.audio.playLock();
          break;
        case 'line_clear':
          if (ev.isAllClear) {
            this.audio.playAllClear();
            this.hooks?.sendFeedback({ type: 'haptic', pattern: [40, 25, 40, 25, 80] }, ev.playerId);
          } else {
            this.audio.playLineClear(ev.lines, ev.combo, ev.tSpin !== 'none', ev.isB2B);
            this.hooks?.sendFeedback(
              {
                type: 'haptic',
                pattern: ev.lines >= 4 || ev.tSpin === 'full' ? [35, 25, 65] : [20, 20],
              },
              ev.playerId,
            );
          }
          break;
        case 'garbage_cancel':
          this.audio.playCancel();
          this.hooks?.sendFeedback({ type: 'haptic', pattern: [18, 18, 28] }, ev.playerId);
          break;
        case 'garbage_send':
          this.audio.playGarbageWarning();
          this.hooks?.sendFeedback({ type: 'haptic', pattern: [35, 30, 35] }, ev.targetId);
          break;
        case 'garbage_rise':
          this.audio.playGarbageRise();
          this.hooks?.sendFeedback({ type: 'haptic', pattern: [60, 25, 40] }, ev.playerId);
          break;
        case 'ko':
          this.audio.playKo();
          this.hooks?.sendFeedback({ type: 'haptic', pattern: [120, 40, 120] }, ev.victimId);
          if (ev.attackerId) {
            this.hooks?.sendFeedback({ type: 'haptic', pattern: [30, 25, 30, 25, 60] }, ev.attackerId);
          }
          break;
        case 'target_switch':
          this.audio.playTargetSwitch();
          this.hooks?.sendFeedback({ type: 'haptic', pattern: [14] }, ev.playerId);
          break;
        case 'respawn':
          this.hooks?.sendFeedback({ type: 'haptic', pattern: [25, 25] }, ev.playerId);
          break;
        case 'match_end':
          break;
      }
    }
  }

  private broadcastHud(): void {
    if (!this.state || !this.hooks) return;

    const state = this.state;
    const modeLabel = TETRIS_MODES[state.mode].badge;
    const sorted = sortPlayersForRanking(state);
    const aliveCount = state.players.filter((p) => p.alive).length;
    const totalPlayers = state.players.length;

    for (const p of state.players) {
      const rank = Math.max(1, sorted.findIndex((s) => s.id === p.id) + 1);
      const pendingGarbage = getPendingGarbageCount(p);
      const stackHeight = getStackHeight(p.board);
      const danger =
        p.alive &&
        p.respawnTimer <= 0 &&
        (stackHeight >= state.config.dangerHeightThreshold || pendingGarbage >= 4);
      const targetId = resolveTargetId(state, p);
      const targetPlayer = targetId ? state.players.find((o) => o.id === targetId) : null;
      const nextPieces = getNextPieces(state, p, state.config.nextPreviewCount);

      this.hooks.sendFeedback(
        {
          type: 'tetris:state',
          phase: state.phase,
          modeLabel,
          alive: p.alive,
          aliveCount,
          totalPlayers,
          timeLeftSec:
            state.phase === 'countdown'
              ? Math.max(1, Math.ceil(state.countdownTimer))
              : Math.ceil(state.timeLeftSec),
          score: p.score,
          lines: p.lines,
          koCount: p.koCount,
          combo: p.combo,
          level: p.level,
          rank,
          pendingGarbage,
          holdPiece: p.holdPiece,
          nextPieces,
          targetMode: p.targetMode,
          targetName: targetPlayer?.name ?? null,
          danger,
          respawnSec: p.respawnTimer > 0 ? Math.ceil(p.respawnTimer) : undefined,
          lastEvent: p.lastEventText || undefined,
        },
        p.id,
      );
    }
  }

  private finishMatch(): void {
    if (!this.state || this.completedSent) return;
    this.completedSent = true;
    lastTetrisSummary = buildTetrisSummary(this.state);
    this.broadcastHud();
    this.hooks?.playSfx('fanfare');
    this.hooks?.onGameComplete(computeTetrisResults(this.state));
  }
}

export * from './config';
export type { TetrisMatchSummary, TetrisPlayerStatSummary, TetrisState } from './simulation';
export default new TetrisBattleGame();
