import type { AvatarId, GameResult } from '@ramean/shared';

export interface MabarGameMeta {
  id: string;
  title: string;
  tagline: string;
  description: string;
  minPlayers: number;
  maxPlayers: number;
  estimatedDurationSec: number;
  turnTimeoutSec: number;
  supportsBots: boolean;
  badge: string;
  accentColor: string;
}

export interface MabarPlayer {
  id: string;
  name: string;
  avatar: AvatarId;
  color: string;
  isBot: boolean;
}

export type MabarActionSource = 'player' | 'bot' | 'timeout';

export interface ActionLogEntry<TAction = unknown> {
  seq: number;
  timestamp: number;
  playerId: string;
  action: TAction;
  source: MabarActionSource;
}

export type MabarActionResult<TState, TEvent> =
  | {
      ok: true;
      state: TState;
      events: TEvent[];
    }
  | {
      ok: false;
      errorCode: 'NOT_YOUR_TURN' | 'INVALID_ACTION' | 'GAME_OVER' | 'UNKNOWN_PLAYER';
      message: string;
    };

/**
 * Pure, server-authoritative game engine interface for Mabar HP (phone-only) games.
 * Completely separate from the host-authoritative GameModule interface.
 * No I/O, no timers, no Math.random() — 100% deterministic from (players, seed, action log).
 */
export interface MabarGameEngine<
  TState = unknown,
  TAction = unknown,
  TView = unknown,
  TEvent = unknown,
> {
  readonly meta: MabarGameMeta;
  init: (players: MabarPlayer[], seed: number) => TState;
  validateAction: (raw: unknown) => raw is TAction;
  applyAction: (
    state: TState,
    playerId: string,
    action: TAction,
  ) => MabarActionResult<TState, TEvent>;
  getViewFor: (state: TState, playerId: string) => TView;
  getCurrentTurnPlayerId: (state: TState) => string | null;
  getDefaultAction: (state: TState, playerId: string) => TAction | null;
  /** Optional dynamic timeout duration (seconds) for the current phase/turn. */
  getPhaseTimeoutSec?: (state: TState) => number;
  /**
   * Optional timer epoch key. When provided and unchanged across actions (for example,
   * a shared bomb countdown or simultaneous voting window), MabarRunner keeps the
   * existing deadline ticking instead of resetting it on every action.
   */
  getTimerKey?: (state: TState) => string | null;
  isOver: (state: TState) => boolean;
  getResults: (state: TState) => GameResult[];
}

export interface MabarBot<TView = unknown, TAction = unknown> {
  readonly id: string;
  readonly name: string;
  chooseAction: (view: TView, rng: () => number) => TAction | null;
}

export interface RegisteredMabarGame<
  TState = any,
  TAction = any,
  TView = any,
  TEvent = any,
> {
  engine: MabarGameEngine<TState, TAction, TView, TEvent>;
  bot?: MabarBot<TView, TAction>;
}
