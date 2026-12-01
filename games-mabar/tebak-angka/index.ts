import type { GameResult } from '@ramean/shared';
import { createPureRng } from '../_core/prng';
import type {
  MabarActionResult,
  MabarGameEngine,
  MabarGameMeta,
  MabarPlayer,
} from '../_core/types';

export const TEBAK_MIN = 1;
export const TEBAK_MAX = 50;
export const TEBAK_TOTAL_ROUNDS = 3;
export const TEBAK_MAX_TURNS_PER_ROUND = 12;

export type TebakClue = 'higher' | 'lower' | 'exact';

export interface TebakGuessRecord {
  round: number;
  playerId: string;
  playerName: string;
  value: number;
  clue: TebakClue;
}

export interface TebakRoundSummary {
  round: number;
  targetNumber: number;
  winnerId: string | null;
  winnerName: string | null;
  pointsAwarded: number;
  bonusTriggered: boolean;
}

/**
 * Full authoritative server state.
 * Contains hidden fields (`secretTarget`, `secretCards`) that MUST NEVER be sent verbatim to clients.
 */
export interface TebakAngkaState {
  seed: number;
  rngStep: number;
  players: MabarPlayer[];
  round: number;
  totalRounds: number;
  turnIndex: number;
  turnsInRound: number;
  minBound: number;
  maxBound: number;
  /** Hidden table number for the current round (1..50). Never exposed while round is active. */
  secretTarget: number;
  /** Hidden personal bonus card per player (0..9 last-digit match). Visible ONLY to its owner. */
  secretCards: Record<string, number>;
  scores: Record<string, number>;
  guesses: TebakGuessRecord[];
  roundHistory: TebakRoundSummary[];
  finished: boolean;
}

export type TebakAngkaAction =
  | { type: 'guess'; value: number }
  | { type: 'pass' };

export type TebakAngkaEvent =
  | { type: 'guess_result'; playerId: string; value: number; clue: TebakClue }
  | { type: 'turn_passed'; playerId: string }
  | {
      type: 'round_finished';
      round: number;
      targetNumber: number;
      winnerId: string | null;
      pointsAwarded: number;
      bonusTriggered: boolean;
    }
  | { type: 'match_finished' };

/**
 * Filtered per-player view.
 * Strictly strips `secretTarget` (while playing) and all other players' `secretCards`.
 */
export interface TebakAngkaView {
  gameId: 'tebak-angka';
  viewerId: string;
  round: number;
  totalRounds: number;
  turnsLeftInRound: number;
  minBound: number;
  maxBound: number;
  currentTurnPlayerId: string | null;
  isYourTurn: boolean;
  /** Only the viewing player's own hidden bonus digit (0..9). */
  mySecretCard: number;
  players: Array<{
    id: string;
    name: string;
    avatar: MabarPlayer['avatar'];
    color: string;
    isBot: boolean;
    score: number;
    hasSecretCard: boolean;
  }>;
  guesses: TebakGuessRecord[];
  roundHistory: TebakRoundSummary[];
  finished: boolean;
  /** Only populated once the entire match is over. */
  revealedTarget: number | null;
}

function drawRoundSecrets(
  seed: number,
  round: number,
  players: MabarPlayer[],
): { secretTarget: number; secretCards: Record<string, number> } {
  // Derive deterministic per-round PRNG stream without storing mutable closures in state
  const rng = createPureRng((seed ^ Math.imul(round, 0x9e3779b1)) >>> 0);
  const secretTarget = rng.int(TEBAK_MIN, TEBAK_MAX);
  const secretCards: Record<string, number> = {};
  for (const p of players) {
    secretCards[p.id] = rng.int(0, 9);
  }
  return { secretTarget, secretCards };
}

export const tebakAngkaMeta: MabarGameMeta = {
  id: 'tebak-angka',
  title: 'Tebak Angka',
  tagline: 'Tebak angka rahasia 1–50 lebih tinggi/rendah + kartu bonus rahasia!',
  description:
    'Reference game Mabar HP: server menyimpan angka rahasia dan kartu bonus pribadi tiap pemain. Tebak angka tepat untuk dapat poin!',
  minPlayers: 2,
  maxPlayers: 8,
  estimatedDurationSec: 120,
  turnTimeoutSec: 15,
  supportsBots: true,
  badge: '🔢 Reference Mabar',
  accentColor: '#4CC9F0',
};

export const tebakAngkaEngine: MabarGameEngine<
  TebakAngkaState,
  TebakAngkaAction,
  TebakAngkaView,
  TebakAngkaEvent
> = {
  meta: tebakAngkaMeta,

  init(players, seed) {
    const normalizedSeed = seed >>> 0;
    const { secretTarget, secretCards } = drawRoundSecrets(normalizedSeed, 1, players);
    const scores: Record<string, number> = {};
    for (const p of players) {
      scores[p.id] = 0;
    }

    return {
      seed: normalizedSeed,
      rngStep: 1,
      players: players.map((p) => ({ ...p })),
      round: 1,
      totalRounds: TEBAK_TOTAL_ROUNDS,
      turnIndex: 0,
      turnsInRound: 0,
      minBound: TEBAK_MIN,
      maxBound: TEBAK_MAX,
      secretTarget,
      secretCards,
      scores,
      guesses: [],
      roundHistory: [],
      finished: false,
    };
  },

  validateAction(raw): raw is TebakAngkaAction {
    if (!raw || typeof raw !== 'object') return false;
    const obj = raw as Record<string, unknown>;
    if (obj.type === 'pass') return true;
    if (obj.type === 'guess') {
      return (
        typeof obj.value === 'number' &&
        Number.isInteger(obj.value) &&
        obj.value >= TEBAK_MIN &&
        obj.value <= TEBAK_MAX
      );
    }
    return false;
  },

  getCurrentTurnPlayerId(state) {
    if (state.finished || state.players.length === 0) return null;
    return state.players[state.turnIndex % state.players.length]?.id ?? null;
  },

  getDefaultAction(state, playerId) {
    if (state.finished || this.getCurrentTurnPlayerId(state) !== playerId) {
      return null;
    }
    return { type: 'pass' };
  },

  applyAction(state, playerId, action): MabarActionResult<TebakAngkaState, TebakAngkaEvent> {
    if (state.finished) {
      return {
        ok: false,
        errorCode: 'GAME_OVER',
        message: 'Permainan sudah selesai!',
      };
    }

    const player = state.players.find((p) => p.id === playerId);
    if (!player) {
      return {
        ok: false,
        errorCode: 'UNKNOWN_PLAYER',
        message: 'Pemain tidak terdaftar di permainan ini.',
      };
    }

    const currentTurnId = this.getCurrentTurnPlayerId(state);
    if (currentTurnId !== playerId) {
      return {
        ok: false,
        errorCode: 'NOT_YOUR_TURN',
        message: 'Bukan giliranmu sekarang, tunggu sebentar ya!',
      };
    }

    const events: TebakAngkaEvent[] = [];
    let nextMin = state.minBound;
    let nextMax = state.maxBound;
    const nextGuesses = [...state.guesses];
    const nextScores = { ...state.scores };
    const nextHistory = [...state.roundHistory];
    let roundEnded = false;
    let roundWinnerId: string | null = null;
    let pointsAwarded = 0;
    let bonusTriggered = false;

    if (action.type === 'pass') {
      events.push({ type: 'turn_passed', playerId });
    } else {
      if (action.value < state.minBound || action.value > state.maxBound) {
        return {
          ok: false,
          errorCode: 'INVALID_ACTION',
          message: `Tebak angka antara ${state.minBound} sampai ${state.maxBound} ya!`,
        };
      }

      let clue: TebakClue;
      if (action.value < state.secretTarget) {
        clue = 'higher';
        nextMin = Math.min(state.maxBound, action.value + 1);
      } else if (action.value > state.secretTarget) {
        clue = 'lower';
        nextMax = Math.max(state.minBound, action.value - 1);
      } else {
        clue = 'exact';
        roundEnded = true;
        roundWinnerId = playerId;
        const speedBonus = Math.max(0, (TEBAK_MAX_TURNS_PER_ROUND - state.turnsInRound) * 5);
        const myCard = state.secretCards[playerId];
        bonusTriggered = myCard !== undefined && state.secretTarget % 10 === myCard;
        pointsAwarded = 100 + speedBonus + (bonusTriggered ? 40 : 0);
        nextScores[playerId] = (nextScores[playerId] ?? 0) + pointsAwarded;
      }

      nextGuesses.push({
        round: state.round,
        playerId,
        playerName: player.name,
        value: action.value,
        clue,
      });
      events.push({ type: 'guess_result', playerId, value: action.value, clue });
    }

    const nextTurnsInRound = state.turnsInRound + 1;
    if (!roundEnded && nextTurnsInRound >= TEBAK_MAX_TURNS_PER_ROUND) {
      roundEnded = true;
    }

    if (roundEnded) {
      nextHistory.push({
        round: state.round,
        targetNumber: state.secretTarget,
        winnerId: roundWinnerId,
        winnerName: roundWinnerId ? player.name : null,
        pointsAwarded,
        bonusTriggered,
      });
      events.push({
        type: 'round_finished',
        round: state.round,
        targetNumber: state.secretTarget,
        winnerId: roundWinnerId,
        pointsAwarded,
        bonusTriggered,
      });

      if (state.round >= state.totalRounds) {
        events.push({ type: 'match_finished' });
        return {
          ok: true,
          events,
          state: {
            ...state,
            minBound: nextMin,
            maxBound: nextMax,
            turnsInRound: nextTurnsInRound,
            scores: nextScores,
            guesses: nextGuesses,
            roundHistory: nextHistory,
            finished: true,
          },
        };
      }

      const nextRound = state.round + 1;
      const secrets = drawRoundSecrets(state.seed, nextRound, state.players);
      return {
        ok: true,
        events,
        state: {
          ...state,
          round: nextRound,
          rngStep: state.rngStep + 1,
          turnIndex: (state.turnIndex + 1) % state.players.length,
          turnsInRound: 0,
          minBound: TEBAK_MIN,
          maxBound: TEBAK_MAX,
          secretTarget: secrets.secretTarget,
          secretCards: secrets.secretCards,
          scores: nextScores,
          guesses: nextGuesses,
          roundHistory: nextHistory,
        },
      };
    }

    return {
      ok: true,
      events,
      state: {
        ...state,
        turnIndex: (state.turnIndex + 1) % state.players.length,
        turnsInRound: nextTurnsInRound,
        minBound: nextMin,
        maxBound: nextMax,
        scores: nextScores,
        guesses: nextGuesses,
        roundHistory: nextHistory,
      },
    };
  },

  getViewFor(state, playerId): TebakAngkaView {
    const currentTurnPlayerId = this.getCurrentTurnPlayerId(state);

    // Explicitly construct a new object containing ONLY public state + viewer's own secretCard.
    // Never include `secretTarget` while active, and never include other players' `secretCards`.
    return {
      gameId: 'tebak-angka',
      viewerId: playerId,
      round: state.round,
      totalRounds: state.totalRounds,
      turnsLeftInRound: Math.max(0, TEBAK_MAX_TURNS_PER_ROUND - state.turnsInRound),
      minBound: state.minBound,
      maxBound: state.maxBound,
      currentTurnPlayerId,
      isYourTurn: !state.finished && currentTurnPlayerId === playerId,
      mySecretCard: state.secretCards[playerId] ?? -1,
      players: state.players.map((p) => ({
        id: p.id,
        name: p.name,
        avatar: p.avatar,
        color: p.color,
        isBot: p.isBot,
        score: state.scores[p.id] ?? 0,
        hasSecretCard: p.id in state.secretCards,
      })),
      guesses: state.guesses.filter((g) => g.round === state.round),
      roundHistory: state.roundHistory.map((h) => ({ ...h })),
      finished: state.finished,
      revealedTarget: state.finished ? state.secretTarget : null,
    };
  },

  isOver(state) {
    return state.finished;
  },

  getResults(state): GameResult[] {
    const sorted = [...state.players].sort((a, b) => {
      const diff = (state.scores[b.id] ?? 0) - (state.scores[a.id] ?? 0);
      if (diff !== 0) return diff;
      return a.name.localeCompare(b.name);
    });

    return sorted.map((p, idx) => ({
      playerId: p.id,
      name: p.name,
      avatar: p.avatar,
      color: p.color,
      score: state.scores[p.id] ?? 0,
      rank: idx + 1,
    }));
  },
};
