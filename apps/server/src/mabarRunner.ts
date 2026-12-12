import crypto from 'node:crypto';
import type { GameResult, MabarViewPayload, SimpleAck } from '@ramean/shared';
import { createPureRng, type PureRng } from '../../../games-mabar/_core/prng';
import { getMabarGameById } from '../../../games-mabar/_core/registry';
import type {
  ActionLogEntry,
  MabarActionSource,
  MabarPlayer,
  RegisteredMabarGame,
} from '../../../games-mabar/_core/types';
import type { RoomManager } from './roomManager';

interface ActiveMabarMatch {
  code: string;
  gameId: string;
  registered: RegisteredMabarGame;
  seed: number;
  state: unknown;
  actionLog: ActionLogEntry[];
  botRng: PureRng;
  activeTimerKey: string | null;
  turnDeadlineAt: number | null;
  turnTimer: ReturnType<typeof setTimeout> | null;
  botTimer: ReturnType<typeof setTimeout> | null;
  finalResults: GameResult[] | null;
}

export interface MabarRunnerHooks {
  sendViewToSocket: (socketId: string, payload: MabarViewPayload) => void;
  broadcastResults: (code: string, gameId: string, results: GameResult[]) => void;
}

export interface MabarRunnerOptions {
  botDelayMs?: number;
  turnTimeoutOverrideMs?: number;
}

/**
 * Authoritative in-memory match runner for Mabar HP (phone-only) games.
 * Holds authoritative state, validates turns & payload shapes, maintains an
 * append-only action log, drives turn timers & bots, and pushes filtered
 * per-player views (never broadcasts raw state).
 */
export class MabarRunner {
  private readonly matches = new Map<string, ActiveMabarMatch>();
  private readonly botDelayMs: number;
  private readonly turnTimeoutOverrideMs: number | undefined;

  constructor(
    private readonly roomManager: RoomManager,
    private readonly hooks: MabarRunnerHooks,
    options: MabarRunnerOptions = {},
  ) {
    this.botDelayMs = options.botDelayMs ?? 650;
    this.turnTimeoutOverrideMs = options.turnTimeoutOverrideMs;
  }

  startMatch(code: string, requestedGameId?: string, explicitSeed?: number): SimpleAck {
    const room = this.roomManager.getRoom(code);
    if (!room || room.mode !== 'mabar') {
      return { ok: false, errorCode: 'ROOM_NOT_FOUND', message: 'Room Mabar tidak ditemukan.' };
    }

    const gameId = requestedGameId ?? room.currentGameId ?? 'tebak-angka';
    const registered = getMabarGameById(gameId);
    if (!registered) {
      return {
        ok: false,
        errorCode: 'GAME_NOT_FOUND',
        message: 'Game Mabar HP tidak ditemukan.',
      };
    }

    const players: MabarPlayer[] = Array.from(room.players.values()).map((p) => ({
      id: p.id,
      name: p.name,
      avatar: p.avatar,
      color: p.color,
      isBot: p.isBot,
    }));

    if (players.length < registered.engine.meta.minPlayers) {
      return {
        ok: false,
        errorCode: 'MIN_PLAYERS',
        message: `Minimal ${registered.engine.meta.minPlayers} pemain (bisa tambah bot!) untuk mulai.`,
      };
    }

    if (players.length > registered.engine.meta.maxPlayers) {
      return {
        ok: false,
        errorCode: 'ROOM_FULL',
        message: `Maksimal ${registered.engine.meta.maxPlayers} pemain untuk game ini.`,
      };
    }

    this.stopMatch(room.code);

    const seed =
      explicitSeed !== undefined
        ? explicitSeed >>> 0
        : crypto.randomBytes(4).readUInt32BE(0);
    const initialState = registered.engine.init(players, seed);

    const match: ActiveMabarMatch = {
      code: room.code,
      gameId: registered.engine.meta.id,
      registered,
      seed,
      state: initialState,
      actionLog: [],
      botRng: createPureRng((seed ^ 0xa5a5a5a5) >>> 0),
      activeTimerKey: null,
      turnDeadlineAt: null,
      turnTimer: null,
      botTimer: null,
      finalResults: null,
    };

    this.matches.set(room.code, match);
    this.roomManager.setMabarRoomState(room.code, 'playing', match.gameId);

    this.scheduleTurn(match);
    this.pushFilteredViews(match, []);
    return { ok: true };
  }

  handlePlayerAction(code: string, playerId: string, rawAction: unknown): SimpleAck {
    const match = this.matches.get(code.toUpperCase());
    if (!match) {
      return {
        ok: false,
        errorCode: 'INVALID_ACTION',
        message: 'Belum ada permainan yang sedang berjalan.',
      };
    }

    if (!match.registered.engine.validateAction(rawAction)) {
      return {
        ok: false,
        errorCode: 'INVALID_ACTION',
        message: 'Format aksi tidak valid.',
      };
    }

    return this.commitAction(match, playerId, rawAction, 'player');
  }

  pushViewForRejoinedPlayer(code: string, playerId: string, socketId: string): void {
    const match = this.matches.get(code.toUpperCase());
    if (!match) return;

    const view = match.registered.engine.getViewFor(match.state, playerId);
    const turnTimeoutSec =
      match.registered.engine.getPhaseTimeoutSec?.(match.state) ??
      match.registered.engine.meta.turnTimeoutSec;
    this.hooks.sendViewToSocket(socketId, {
      code: match.code,
      gameId: match.gameId,
      view,
      turnDeadlineAt: match.turnDeadlineAt,
      turnTimeoutSec,
      lastEvents: [],
    });

    if (match.finalResults) {
      this.hooks.broadcastResults(match.code, match.gameId, match.finalResults);
    }
  }

  onPlayerReplacedByBot(code: string, playerId: string): void {
    const match = this.matches.get(code.toUpperCase());
    if (!match || match.finalResults) return;
    const currentTurn = match.registered.engine.getCurrentTurnPlayerId(match.state);
    if (currentTurn === playerId) {
      this.scheduleTurn(match);
    }
  }

  returnToLobby(code: string): void {
    this.stopMatch(code);
    this.roomManager.setMabarRoomState(code, 'lobby');
  }

  stopMatch(code: string): void {
    const key = code.toUpperCase();
    const existing = this.matches.get(key);
    if (!existing) return;
    this.clearTimers(existing);
    this.matches.delete(key);
  }

  getActionLog(code: string): ReadonlyArray<ActionLogEntry> {
    return [...(this.matches.get(code.toUpperCase())?.actionLog ?? [])];
  }

  getMatchSeed(code: string): number | null {
    return this.matches.get(code.toUpperCase())?.seed ?? null;
  }

  closeAll(): void {
    for (const match of this.matches.values()) {
      this.clearTimers(match);
    }
    this.matches.clear();
  }

  private commitAction(
    match: ActiveMabarMatch,
    playerId: string,
    action: unknown,
    source: MabarActionSource,
  ): SimpleAck {
    const result = match.registered.engine.applyAction(match.state, playerId, action);
    if (!result.ok) {
      return {
        ok: false,
        errorCode:
          result.errorCode === 'NOT_YOUR_TURN' ? 'NOT_YOUR_TURN' : 'INVALID_ACTION',
        message: result.message,
      };
    }

    match.state = result.state;
    match.actionLog.push({
      seq: match.actionLog.length + 1,
      timestamp: Date.now(),
      playerId,
      action,
      source,
    });

    this.roomManager.touchActivity(match.code);

    if (match.registered.engine.isOver(match.state)) {
      this.clearTimers(match);
      match.activeTimerKey = null;
      match.turnDeadlineAt = null;
      match.finalResults = match.registered.engine.getResults(match.state);
      this.pushFilteredViews(match, result.events);
      this.roomManager.setMabarRoomState(match.code, 'results', match.gameId);
      this.hooks.broadcastResults(match.code, match.gameId, match.finalResults);
      return { ok: true };
    }

    this.scheduleTurn(match);
    this.pushFilteredViews(match, result.events);
    return { ok: true };
  }

  /**
   * Pushes an individually filtered view to each connected human player's socket.
   * Full authoritative state is NEVER broadcast.
   */
  private pushFilteredViews(match: ActiveMabarMatch, lastEvents: unknown[]): void {
    const room = this.roomManager.getRoom(match.code);
    if (!room) return;
    const turnTimeoutSec =
      match.registered.engine.getPhaseTimeoutSec?.(match.state) ??
      match.registered.engine.meta.turnTimeoutSec;

    for (const player of room.players.values()) {
      if (player.isBot || !player.connected || !player.socketId) continue;
      const filteredView = match.registered.engine.getViewFor(match.state, player.id);
      this.hooks.sendViewToSocket(player.socketId, {
        code: match.code,
        gameId: match.gameId,
        view: filteredView,
        turnDeadlineAt: match.turnDeadlineAt,
        turnTimeoutSec,
        lastEvents,
      });
    }
  }

  private scheduleTurn(match: ActiveMabarMatch): void {
    // Always reset pending bot timer because state just changed
    if (match.botTimer) {
      clearTimeout(match.botTimer);
      match.botTimer = null;
    }

    const engine = match.registered.engine;
    const currentTurnId = engine.getCurrentTurnPlayerId(match.state);
    if (!currentTurnId) {
      this.clearTimers(match);
      match.activeTimerKey = null;
      match.turnDeadlineAt = null;
      return;
    }

    const room = this.roomManager.getRoom(match.code);
    const currentPlayer = room?.players.get(currentTurnId);
    const nextTimerKey = engine.getTimerKey ? engine.getTimerKey(match.state) : null;
    const keepSharedTimer =
      Boolean(engine.getTimerKey) &&
      nextTimerKey !== null &&
      nextTimerKey === match.activeTimerKey &&
      match.turnDeadlineAt !== null &&
      match.turnTimer !== null;

    if (!keepSharedTimer) {
      if (match.turnTimer) {
        clearTimeout(match.turnTimer);
        match.turnTimer = null;
      }
      match.activeTimerKey = nextTimerKey;
      const timeoutSec = engine.getPhaseTimeoutSec?.(match.state) ?? engine.meta.turnTimeoutSec;
      const timeoutMs = this.turnTimeoutOverrideMs ?? timeoutSec * 1000;
      match.turnDeadlineAt = Date.now() + timeoutMs;

      // Schedule timeout timer for human turns or shared-epoch countdown phases
      if (!currentPlayer?.isBot || Boolean(engine.getTimerKey)) {
        match.turnTimer = setTimeout(() => {
          match.turnTimer = null;
          if (!this.matches.has(match.code)) return;
          const activeId = engine.getCurrentTurnPlayerId(match.state);
          if (!activeId) return;
          const defaultAction = engine.getDefaultAction(match.state, activeId);
          if (defaultAction) {
            this.commitAction(match, activeId, defaultAction, 'timeout');
          }
        }, timeoutMs);
        match.turnTimer.unref?.();
      }
    }

    // If the active turn belongs to a bot (or human taken over by bot), schedule bot move
    if (currentPlayer?.isBot && match.registered.bot) {
      match.botTimer = setTimeout(() => {
        match.botTimer = null;
        if (!this.matches.has(match.code)) return;
        const botView = engine.getViewFor(match.state, currentTurnId);
        const chosen =
          match.registered.bot?.chooseAction(botView, match.botRng.next) ??
          engine.getDefaultAction(match.state, currentTurnId);
        if (chosen) {
          this.commitAction(match, currentTurnId, chosen, 'bot');
        }
      }, this.botDelayMs);
      match.botTimer.unref?.();
    }
  }

  private clearTimers(match: ActiveMabarMatch): void {
    if (match.turnTimer) {
      clearTimeout(match.turnTimer);
      match.turnTimer = null;
    }
    if (match.botTimer) {
      clearTimeout(match.botTimer);
      match.botTimer = null;
    }
  }
}
