import type { GameResult } from '@ramean/shared';
import { createPureRng } from '../_core/prng';
import type {
  MabarActionResult,
  MabarGameEngine,
  MabarGameMeta,
  MabarPlayer,
} from '../_core/types';
import {
  KARTU_COLORS,
  KARTU_WARNA_CONFIG,
  formatCardLabel,
  getCardPointValue,
  type KartuCard,
  type KartuColor,
  type KartuWarnaConfig,
} from './config';
import { buildFullDeck, shuffleCards } from './deck';

export interface TinggalSatuStatus {
  declared: boolean;
  catchable: boolean;
}

export interface KartuRoundStats {
  wild4Played: number;
  skipsPlayed: number;
  gaspolPlayed: number;
  caughtCount: number;
}

export interface KartuRoundSummary {
  round: number;
  winnerId: string;
  winnerName: string;
  pointsEarned: number;
  remainingByPlayer: Array<{
    playerId: string;
    name: string;
    cardCount: number;
    handPoints: number;
  }>;
  stats: KartuRoundStats;
}

export type KartuPhase = 'playing' | 'round_over' | 'finished';

/**
 * Full server-authoritative Kartu Warna state.
 * `hands` and `drawPile` are strictly secret and NEVER sent verbatim to clients.
 */
export interface KartuWarnaState {
  seed: number;
  rngStep: number;
  config: KartuWarnaConfig;
  players: MabarPlayer[];
  phase: KartuPhase;
  round: number;
  startingPlayerIndex: number;
  turnIndex: number;
  turnCountInRound: number;
  direction: 1 | -1;
  activeColor: KartuColor;
  drawPile: KartuCard[];
  discardPile: KartuCard[];
  hands: Record<string, KartuCard[]>;
  pendingDraw: number;
  pendingDrawSource: 'ambil2' | 'ambil4' | null;
  drawnCardId: string | null;
  tinggalSatu: Record<string, TinggalSatuStatus>;
  scores: Record<string, number>;
  roundStats: KartuRoundStats;
  roundHistory: KartuRoundSummary[];
  lastActionSummary: string | null;
  finished: boolean;
}

export type KartuWarnaAction =
  | { type: 'play_card'; cardId: string; chosenColor?: KartuColor }
  | { type: 'draw_card' }
  | { type: 'pass_after_draw' }
  | { type: 'call_tinggal_satu' }
  | { type: 'catch_tinggal_satu'; targetPlayerId: string }
  | { type: 'next_round' };

export type KartuWarnaEvent =
  | { type: 'card_played'; playerId: string; card: KartuCard; chosenColor?: KartuColor; jumpIn?: boolean }
  | { type: 'cards_drawn'; playerId: string; count: number; reason: 'draw' | 'penalty' | 'gaspol' | 'caught' }
  | { type: 'passed_after_draw'; playerId: string }
  | { type: 'tinggal_satu_called'; playerId: string }
  | { type: 'tinggal_satu_caught'; catcherId: string; targetId: string }
  | { type: 'deck_reshuffled'; count: number }
  | { type: 'round_ended'; summary: KartuRoundSummary }
  | { type: 'round_started'; round: number }
  | { type: 'match_finished' };

export interface KartuWarnaView {
  gameId: 'kartu-warna';
  viewerId: string;
  phase: KartuPhase;
  round: number;
  targetScore: number;
  quickSingleRound: boolean;
  activeColor: KartuColor;
  direction: 1 | -1;
  topCard: KartuCard;
  drawPileCount: number;
  discardPileCount: number;
  pendingDraw: number;
  pendingDrawSource: 'ambil2' | 'ambil4' | null;
  currentTurnPlayerId: string | null;
  isYourTurn: boolean;
  myHand: Array<KartuCard & { playable: boolean; isJustDrawn: boolean }>;
  canDraw: boolean;
  canPassAfterDraw: boolean;
  canCallTinggalSatu: boolean;
  declaredTinggalSatu: boolean;
  catchablePlayerIds: string[];
  players: Array<{
    id: string;
    name: string;
    avatar: MabarPlayer['avatar'];
    color: string;
    isBot: boolean;
    score: number;
    cardCount: number;
    declaredTinggalSatu: boolean;
    catchable: boolean;
  }>;
  lastActionSummary: string | null;
  latestRoundSummary: KartuRoundSummary | null;
  roundHistory: KartuRoundSummary[];
  finished: boolean;
}

const VALID_COLORS = new Set<string>(KARTU_COLORS);

function isKartuColor(val: unknown): val is KartuColor {
  return typeof val === 'string' && VALID_COLORS.has(val);
}

function nextIndex(index: number, direction: 1 | -1, total: number, steps = 1): number {
  return (((index + direction * steps) % total) + total) % total;
}

function isExactMatch(a: KartuCard, b: KartuCard): boolean {
  if (a.color === 'liar' || b.color === 'liar') return false;
  if (a.color !== b.color || a.kind !== b.kind) return false;
  if (a.kind === 'angka') return a.value === b.value;
  return true;
}

export function isCardPlayableOnTable(
  state: KartuWarnaState,
  card: KartuCard,
  isCurrentTurn: boolean,
): boolean {
  const top = state.discardPile[state.discardPile.length - 1];
  if (!top) return false;

  // Out-of-turn jump-in (optional house rule)
  if (!isCurrentTurn) {
    if (!state.config.allowJumpIn) return false;
    if (state.pendingDraw > 0 || state.drawnCardId !== null) return false;
    return isExactMatch(card, top);
  }

  // If the player just drew 1 playable card, they can only play THAT drawn card (or pass)
  if (state.drawnCardId !== null) {
    return card.id === state.drawnCardId;
  }

  // If facing an accumulated draw penalty, only stackable cards are legal
  if (state.pendingDraw > 0) {
    if (state.pendingDrawSource === 'ambil2') {
      return state.config.allowStackAmbil2 && card.kind === 'ambil2';
    }
    if (state.pendingDrawSource === 'ambil4') {
      return state.config.allowStackAmbil4 && card.kind === 'pilih_warna_4';
    }
    return false;
  }

  // Wilds are always playable when no unstackable penalty is active
  if (card.color === 'liar') return true;

  // Match active color
  if (card.color === state.activeColor) return true;

  // Match number or action symbol
  if (card.kind === 'angka' && top.kind === 'angka' && card.value === top.value) {
    return true;
  }
  if (card.kind !== 'angka' && card.kind === top.kind) {
    return true;
  }

  return false;
}

function dealRoundState(
  seed: number,
  rngStep: number,
  round: number,
  startingPlayerIndex: number,
  players: MabarPlayer[],
  scores: Record<string, number>,
  roundHistory: KartuRoundSummary[],
  config: KartuWarnaConfig,
): KartuWarnaState {
  const rng = createPureRng((seed ^ Math.imul(rngStep, 0x9e3779b1)) >>> 0);
  const deck = shuffleCards(buildFullDeck(), rng);

  const hands: Record<string, KartuCard[]> = {};
  const tinggalSatu: Record<string, TinggalSatuStatus> = {};

  for (const p of players) {
    hands[p.id] = [];
    tinggalSatu[p.id] = { declared: false, catchable: false };
  }

  for (let c = 0; c < config.initialHandSize; c += 1) {
    for (const p of players) {
      const card = deck.pop();
      if (card) hands[p.id]!.push(card);
    }
  }

  // Start the discard pile on a clean numbered card so turn 1 is always fair
  let starterIndex = deck.findIndex((c) => c.kind === 'angka');
  if (starterIndex === -1) starterIndex = deck.length - 1;
  const [starterCard] = deck.splice(starterIndex, 1);
  const top = starterCard!;
  const activeColor: KartuColor = top.color === 'liar' ? 'merah' : top.color;

  return {
    seed,
    rngStep: rngStep + 1,
    config,
    players: players.map((p) => ({ ...p })),
    phase: 'playing',
    round,
    startingPlayerIndex,
    turnIndex: startingPlayerIndex % players.length,
    turnCountInRound: 0,
    direction: 1,
    activeColor,
    drawPile: deck,
    discardPile: [top],
    hands,
    pendingDraw: 0,
    pendingDrawSource: null,
    drawnCardId: null,
    tinggalSatu,
    scores: { ...scores },
    roundStats: {
      wild4Played: 0,
      skipsPlayed: 0,
      gaspolPlayed: 0,
      caughtCount: 0,
    },
    roundHistory: [...roundHistory],
    lastActionSummary: `Ronde ${round} dimulai! Kartu awal: ${formatCardLabel(top)}`,
    finished: false,
  };
}

function drawCardsFromDeck(
  state: KartuWarnaState,
  targetId: string,
  count: number,
  events: KartuWarnaEvent[],
): KartuCard[] {
  const drawn: KartuCard[] = [];
  const hand = state.hands[targetId]!;

  for (let i = 0; i < count; i += 1) {
    if (state.drawPile.length === 0) {
      if (state.discardPile.length <= 1) {
        // Every card is currently in players' hands; stop gracefully
        break;
      }
      const top = state.discardPile.pop()!;
      const reshuffleRng = createPureRng(
        (state.seed ^ Math.imul(state.rngStep, 0x85ebca6b)) >>> 0,
      );
      state.rngStep += 1;
      state.drawPile = shuffleCards(state.discardPile, reshuffleRng);
      state.discardPile = [top];
      events.push({ type: 'deck_reshuffled', count: state.drawPile.length });
    }

    const card = state.drawPile.pop();
    if (!card) break;
    hand.push(card);
    drawn.push(card);
  }

  // Drawing cards above 1 clears Tinggal Satu status
  if (hand.length !== 1) {
    state.tinggalSatu[targetId] = { declared: false, catchable: false };
  }

  return drawn;
}

function clearAllCatchable(state: KartuWarnaState): void {
  for (const id of Object.keys(state.tinggalSatu)) {
    const entry = state.tinggalSatu[id]!;
    if (entry.catchable) {
      state.tinggalSatu[id] = { declared: entry.declared, catchable: false };
    }
  }
}

function finishRound(
  state: KartuWarnaState,
  winnerId: string,
  events: KartuWarnaEvent[],
): KartuWarnaState {
  const winner = state.players.find((p) => p.id === winnerId)!;
  let pointsEarned = 0;
  const remainingByPlayer: KartuRoundSummary['remainingByPlayer'] = [];

  for (const p of state.players) {
    const hand = state.hands[p.id] ?? [];
    const handPoints = hand.reduce((sum, card) => sum + getCardPointValue(card), 0);
    if (p.id !== winnerId) {
      pointsEarned += handPoints;
    }
    remainingByPlayer.push({
      playerId: p.id,
      name: p.name,
      cardCount: hand.length,
      handPoints,
    });
  }

  state.scores[winnerId] = (state.scores[winnerId] ?? 0) + pointsEarned;

  const summary: KartuRoundSummary = {
    round: state.round,
    winnerId,
    winnerName: winner.name,
    pointsEarned,
    remainingByPlayer,
    stats: { ...state.roundStats },
  };
  state.roundHistory.push(summary);
  events.push({ type: 'round_ended', summary });

  const matchOver =
    state.config.quickSingleRound ||
    (state.scores[winnerId] ?? 0) >= state.config.targetScore;

  if (matchOver) {
    state.phase = 'finished';
    state.finished = true;
    state.lastActionSummary = `🏆 ${winner.name} menang! (+${pointsEarned} poin)`;
    events.push({ type: 'match_finished' });
  } else {
    state.phase = 'round_over';
    state.lastActionSummary = `🎉 ${winner.name} menang Ronde ${state.round}! (+${pointsEarned} poin)`;
  }

  return state;
}

function cloneState(state: KartuWarnaState): KartuWarnaState {
  const hands: Record<string, KartuCard[]> = {};
  for (const [id, cards] of Object.entries(state.hands)) {
    hands[id] = cards.map((c) => ({ ...c }));
  }
  const tinggalSatu: Record<string, TinggalSatuStatus> = {};
  for (const [id, status] of Object.entries(state.tinggalSatu)) {
    tinggalSatu[id] = { ...status };
  }

  return {
    ...state,
    players: state.players.map((p) => ({ ...p })),
    drawPile: state.drawPile.map((c) => ({ ...c })),
    discardPile: state.discardPile.map((c) => ({ ...c })),
    hands,
    tinggalSatu,
    scores: { ...state.scores },
    roundStats: { ...state.roundStats },
    roundHistory: state.roundHistory.map((h) => ({ ...h })),
  };
}

export function createKartuWarnaEngine(
  configOverrides: Partial<KartuWarnaConfig> = {},
): MabarGameEngine<KartuWarnaState, KartuWarnaAction, KartuWarnaView, KartuWarnaEvent> {
  const config: KartuWarnaConfig = { ...KARTU_WARNA_CONFIG, ...configOverrides };

  const meta: MabarGameMeta = {
    id: 'kartu-warna',
    title: 'Kartu Warna',
    tagline: 'Cocokkan warna & angka, lempar Gaspol, jangan lupa teriak Tinggal Satu!',
    description:
      'Game kartu cepat 2–8 pemain langsung di HP masing-masing. Habiskan kartumu duluan untuk rebut poin dari sisa kartu lawan!',
    minPlayers: 2,
    maxPlayers: 8,
    estimatedDurationSec: config.quickSingleRound ? 180 : 360,
    turnTimeoutSec: config.turnTimeoutSec,
    supportsBots: true,
    badge: '🃏 Kartu Party',
    accentColor: '#FFD23F',
  };

  return {
    meta,

    init(players, seed) {
      const normalizedSeed = seed >>> 0;
      const scores: Record<string, number> = {};
      for (const p of players) scores[p.id] = 0;

      return dealRoundState(normalizedSeed, 1, 1, 0, players, scores, [], config);
    },

    validateAction(raw): raw is KartuWarnaAction {
      if (!raw || typeof raw !== 'object') return false;
      const obj = raw as Record<string, unknown>;
      switch (obj.type) {
        case 'play_card':
          if (typeof obj.cardId !== 'string' || obj.cardId.length === 0) return false;
          if (obj.chosenColor !== undefined && !isKartuColor(obj.chosenColor)) return false;
          return true;
        case 'draw_card':
        case 'pass_after_draw':
        case 'call_tinggal_satu':
        case 'next_round':
          return true;
        case 'catch_tinggal_satu':
          return typeof obj.targetPlayerId === 'string' && obj.targetPlayerId.length > 0;
        default:
          return false;
      }
    },

    getCurrentTurnPlayerId(state) {
      if (state.finished || state.players.length === 0) return null;
      if (state.phase === 'round_over') {
        return state.players[state.startingPlayerIndex % state.players.length]?.id ?? null;
      }
      return state.players[state.turnIndex % state.players.length]?.id ?? null;
    },

    getDefaultAction(state, playerId) {
      if (state.finished) return null;
      if (state.phase === 'round_over') {
        return { type: 'next_round' };
      }
      if (this.getCurrentTurnPlayerId(state) !== playerId) return null;
      if (state.drawnCardId !== null) {
        return { type: 'pass_after_draw' };
      }
      return { type: 'draw_card' };
    },

    applyAction(prevState, playerId, action): MabarActionResult<KartuWarnaState, KartuWarnaEvent> {
      if (prevState.finished) {
        return {
          ok: false,
          errorCode: 'GAME_OVER',
          message: 'Permainan sudah selesai!',
        };
      }

      const actorIndex = prevState.players.findIndex((p) => p.id === playerId);
      if (actorIndex === -1) {
        return {
          ok: false,
          errorCode: 'UNKNOWN_PLAYER',
          message: 'Pemain tidak ditemukan di permainan ini.',
        };
      }

      const actor = prevState.players[actorIndex]!;
      const state = cloneState(prevState);
      const events: KartuWarnaEvent[] = [];

      // Transition from round summary into next round
      if (action.type === 'next_round') {
        if (state.phase !== 'round_over') {
          return {
            ok: false,
            errorCode: 'INVALID_ACTION',
            message: 'Ronde saat ini belum selesai.',
          };
        }
        const nextStarter = (state.startingPlayerIndex + 1) % state.players.length;
        const nextState = dealRoundState(
          state.seed,
          state.rngStep,
          state.round + 1,
          nextStarter,
          state.players,
          state.scores,
          state.roundHistory,
          state.config,
        );
        events.push({ type: 'round_started', round: nextState.round });
        return { ok: true, state: nextState, events };
      }

      if (state.phase !== 'playing') {
        return {
          ok: false,
          errorCode: 'INVALID_ACTION',
          message: 'Ronde sudah selesai, lanjut ke ronde berikutnya dulu ya!',
        };
      }

      // Out-of-turn action 1: Call "Tinggal Satu!" (allowed at 1 card, or pre-armed at 2 cards on your turn)
      if (action.type === 'call_tinggal_satu') {
        const handLen = state.hands[playerId]?.length ?? 0;
        const canPreArm = handLen === 2 && actorIndex === state.turnIndex;
        if (handLen !== 1 && !canPreArm) {
          return {
            ok: false,
            errorCode: 'INVALID_ACTION',
            message: 'Tombol Tinggal Satu hanya bisa ditekan saat sisa 1–2 kartu!',
          };
        }
        state.tinggalSatu[playerId] = { declared: true, catchable: false };
        state.lastActionSummary = `🔔 ${actor.name} teriak: TINGGAL SATU!`;
        events.push({ type: 'tinggal_satu_called', playerId });
        return { ok: true, state, events };
      }

      // Out-of-turn action 2: Catch opponent who forgot to call "Tinggal Satu!"
      if (action.type === 'catch_tinggal_satu') {
        const targetId = action.targetPlayerId;
        if (targetId === playerId) {
          return {
            ok: false,
            errorCode: 'INVALID_ACTION',
            message: 'Nggak bisa menangkap dirimu sendiri!',
          };
        }
        const target = state.players.find((p) => p.id === targetId);
        const status = state.tinggalSatu[targetId];
        if (!target || !status || !status.catchable) {
          return {
            ok: false,
            errorCode: 'INVALID_ACTION',
            message: 'Pemain tersebut sudah aman atau tidak sedang sisa 1 kartu.',
          };
        }

        const drawn = drawCardsFromDeck(
          state,
          targetId,
          state.config.tinggalSatuPenaltyDraw,
          events,
        );
        state.roundStats.caughtCount += 1;
        state.lastActionSummary = `🚨 ${actor.name} menangkap ${target.name}! Denda +${drawn.length} kartu!`;
        events.push({ type: 'tinggal_satu_caught', catcherId: playerId, targetId });
        events.push({
          type: 'cards_drawn',
          playerId: targetId,
          count: drawn.length,
          reason: 'caught',
        });
        return { ok: true, state, events };
      }

      const isCurrentTurn = actorIndex === state.turnIndex;

      // Pass after drawing a playable card
      if (action.type === 'pass_after_draw') {
        if (!isCurrentTurn || state.drawnCardId === null) {
          return {
            ok: false,
            errorCode: 'INVALID_ACTION',
            message: 'Tidak ada kartu baru yang perlu dilewati.',
          };
        }
        state.drawnCardId = null;
        state.turnIndex = nextIndex(state.turnIndex, state.direction, state.players.length, 1);
        state.turnCountInRound += 1;
        state.lastActionSummary = `${actor.name} menyimpan kartu yang diambil.`;
        events.push({ type: 'passed_after_draw', playerId });
        return { ok: true, state, events };
      }

      // Draw card (or absorb pendingDraw penalty)
      if (action.type === 'draw_card') {
        if (!isCurrentTurn) {
          return {
            ok: false,
            errorCode: 'NOT_YOUR_TURN',
            message: 'Bukan giliranmu sekarang!',
          };
        }
        if (state.drawnCardId !== null) {
          return {
            ok: false,
            errorCode: 'INVALID_ACTION',
            message: 'Kamu sudah ambil kartu — mainkan atau pilih Lewati.',
          };
        }

        // Next player acting closes any previous Tinggal Satu catch window
        clearAllCatchable(state);

        if (state.pendingDraw > 0) {
          const penalty = state.pendingDraw;
          const drawn = drawCardsFromDeck(state, playerId, penalty, events);
          state.pendingDraw = 0;
          state.pendingDrawSource = null;
          state.turnIndex = nextIndex(state.turnIndex, state.direction, state.players.length, 1);
          state.turnCountInRound += 1;
          state.lastActionSummary = `😬 ${actor.name} mengambil ${drawn.length} kartu denda!`;
          events.push({
            type: 'cards_drawn',
            playerId,
            count: drawn.length,
            reason: 'penalty',
          });
          return checkTurnCap(state, events);
        }

        const drawn = drawCardsFromDeck(state, playerId, 1, events);
        events.push({
          type: 'cards_drawn',
          playerId,
          count: drawn.length,
          reason: 'draw',
        });

        const drawnCard = drawn[0];
        if (
          drawnCard &&
          state.config.allowPlayDrawnCard &&
          isCardPlayableOnTable(state, drawnCard, true)
        ) {
          state.drawnCardId = drawnCard.id;
          state.lastActionSummary = `${actor.name} ambil 1 kartu (bisa langsung dimainkan!).`;
          return { ok: true, state, events };
        }

        state.turnIndex = nextIndex(state.turnIndex, state.direction, state.players.length, 1);
        state.turnCountInRound += 1;
        state.lastActionSummary = `${actor.name} ambil 1 kartu.`;
        return checkTurnCap(state, events);
      }

      // Play card (normal turn OR out-of-turn jump-in)
      const hand = state.hands[playerId]!;
      const cardIdx = hand.findIndex((c) => c.id === action.cardId);
      if (cardIdx === -1) {
        return {
          ok: false,
          errorCode: 'INVALID_ACTION',
          message: 'Kartu tidak ada di tanganmu.',
        };
      }

      const card = hand[cardIdx]!;
      const isJumpIn = !isCurrentTurn;

      if (!isCardPlayableOnTable(state, card, isCurrentTurn)) {
        return {
          ok: false,
          errorCode: isJumpIn ? 'NOT_YOUR_TURN' : 'INVALID_ACTION',
          message: isJumpIn
            ? 'Bukan giliranmu sekarang!'
            : 'Kartu ini tidak cocok dengan kartu di meja!',
        };
      }

      if (card.color === 'liar' && !isKartuColor(action.chosenColor)) {
        return {
          ok: false,
          errorCode: 'INVALID_ACTION',
          message: 'Pilih warna baru dulu untuk Kartu Liar!',
        };
      }

      // Clear any previous catch window now that a play occurred
      clearAllCatchable(state);

      // Remove from hand and place on discard pile
      hand.splice(cardIdx, 1);
      state.discardPile.push(card);
      state.drawnCardId = null;

      if (isJumpIn) {
        state.turnIndex = actorIndex;
      }

      const chosenColor: KartuColor =
        card.color === 'liar' ? action.chosenColor! : card.color;
      state.activeColor = chosenColor;

      // Update Tinggal Satu state if actor dropped to 1 card
      if (hand.length === 1) {
        const preDeclared = Boolean(state.tinggalSatu[playerId]?.declared);
        state.tinggalSatu[playerId] = {
          declared: preDeclared,
          catchable: !preDeclared,
        };
      } else {
        state.tinggalSatu[playerId] = { declared: false, catchable: false };
      }

      events.push({
        type: 'card_played',
        playerId,
        card,
        chosenColor: card.color === 'liar' ? chosenColor : undefined,
        jumpIn: isJumpIn || undefined,
      });

      const playerCount = state.players.length;
      const nextPlayerIdx = nextIndex(state.turnIndex, state.direction, playerCount, 1);
      const nextPlayer = state.players[nextPlayerIdx]!;
      let advanceSteps = 1;

      if (card.kind === 'lewati') {
        state.roundStats.skipsPlayed += 1;
        advanceSteps = 2;
        state.lastActionSummary = `⛔ ${actor.name} lempar ${formatCardLabel(card)} — ${nextPlayer.name} dilewati!`;
      } else if (card.kind === 'balik') {
        state.direction = state.direction === 1 ? -1 : 1;
        if (playerCount === 2) {
          // Standard 2-player rule: Reverse acts as Skip so actor goes again
          advanceSteps = 2;
          state.lastActionSummary = `🔁 ${actor.name} balik arah & main lagi!`;
        } else {
          advanceSteps = 1;
          state.lastActionSummary = `🔁 ${actor.name} membalik arah putaran!`;
        }
      } else if (card.kind === 'ambil2') {
        if (hand.length === 0) {
          // Last card is Ambil 2: deal penalty immediately before tallying hands
          const drawn = drawCardsFromDeck(state, nextPlayer.id, state.pendingDraw + 2, events);
          state.pendingDraw = 0;
          state.pendingDrawSource = null;
          events.push({
            type: 'cards_drawn',
            playerId: nextPlayer.id,
            count: drawn.length,
            reason: 'penalty',
          });
        } else {
          state.pendingDraw += 2;
          state.pendingDrawSource = 'ambil2';
        }
        state.lastActionSummary = `💥 ${actor.name} lempar Ambil 2! (Total +${state.pendingDraw || 2})`;
      } else if (card.kind === 'gaspol') {
        // Indonesian twist card: next player skips AND immediately draws 1 card
        state.roundStats.gaspolPlayed += 1;
        const drawn = drawCardsFromDeck(state, nextPlayer.id, 1, events);
        events.push({
          type: 'cards_drawn',
          playerId: nextPlayer.id,
          count: drawn.length,
          reason: 'gaspol',
        });
        advanceSteps = 2;
        state.lastActionSummary = `🔥 ${actor.name} lempar GASPOL! ${nextPlayer.name} ambil 1 & dilewati!`;
      } else if (card.kind === 'pilih_warna_4') {
        state.roundStats.wild4Played += 1;
        if (hand.length === 0) {
          const drawn = drawCardsFromDeck(state, nextPlayer.id, state.pendingDraw + 4, events);
          state.pendingDraw = 0;
          state.pendingDrawSource = null;
          events.push({
            type: 'cards_drawn',
            playerId: nextPlayer.id,
            count: drawn.length,
            reason: 'penalty',
          });
        } else {
          state.pendingDraw += 4;
          state.pendingDrawSource = 'ambil4';
        }
        state.lastActionSummary = `🌈 ${actor.name} lempar +4 & pilih ${chosenColor.toUpperCase()}!`;
      } else if (card.kind === 'pilih_warna') {
        state.lastActionSummary = `🌈 ${actor.name} ganti warna jadi ${chosenColor.toUpperCase()}!`;
      } else {
        state.lastActionSummary = `${actor.name} melempar ${formatCardLabel(card)}.`;
      }

      // Check round win (emptied hand!)
      if (hand.length === 0) {
        return { ok: true, state: finishRound(state, playerId, events), events };
      }

      state.turnIndex = nextIndex(state.turnIndex, state.direction, playerCount, advanceSteps);
      state.turnCountInRound += 1;

      return checkTurnCap(state, events);
    },

    getViewFor(state, playerId): KartuWarnaView {
      const currentTurnPlayerId = this.getCurrentTurnPlayerId(state);
      const isYourTurn = state.phase === 'playing' && currentTurnPlayerId === playerId;
      const rawHand = state.hands[playerId] ?? [];
      const topCard = state.discardPile[state.discardPile.length - 1]!;

      const myHand = rawHand.map((card) => ({
        ...card,
        playable:
          state.phase === 'playing' && isCardPlayableOnTable(state, card, isYourTurn),
        isJustDrawn: isYourTurn && state.drawnCardId === card.id,
      }));

      const myStatus = state.tinggalSatu[playerId] ?? { declared: false, catchable: false };
      const canCallTinggalSatu =
        state.phase === 'playing' &&
        !myStatus.declared &&
        (rawHand.length === 1 || (rawHand.length === 2 && isYourTurn));

      const catchablePlayerIds =
        state.phase === 'playing'
          ? state.players
              .filter((p) => p.id !== playerId && state.tinggalSatu[p.id]?.catchable)
              .map((p) => p.id)
          : [];

      // Explicitly build a clean view object: ZERO opponent card objects and ZERO drawPile cards
      return {
        gameId: 'kartu-warna',
        viewerId: playerId,
        phase: state.phase,
        round: state.round,
        targetScore: state.config.targetScore,
        quickSingleRound: state.config.quickSingleRound,
        activeColor: state.activeColor,
        direction: state.direction,
        topCard: { ...topCard },
        drawPileCount: state.drawPile.length,
        discardPileCount: state.discardPile.length,
        pendingDraw: state.pendingDraw,
        pendingDrawSource: state.pendingDrawSource,
        currentTurnPlayerId,
        isYourTurn,
        myHand,
        canDraw: isYourTurn && state.drawnCardId === null,
        canPassAfterDraw: isYourTurn && state.drawnCardId !== null,
        canCallTinggalSatu,
        declaredTinggalSatu: myStatus.declared,
        catchablePlayerIds,
        players: state.players.map((p) => ({
          id: p.id,
          name: p.name,
          avatar: p.avatar,
          color: p.color,
          isBot: p.isBot,
          score: state.scores[p.id] ?? 0,
          cardCount: state.hands[p.id]?.length ?? 0,
          declaredTinggalSatu: Boolean(state.tinggalSatu[p.id]?.declared),
          catchable: Boolean(state.tinggalSatu[p.id]?.catchable),
        })),
        lastActionSummary: state.lastActionSummary,
        latestRoundSummary: state.roundHistory[state.roundHistory.length - 1] ?? null,
        roundHistory: state.roundHistory.map((h) => ({ ...h })),
        finished: state.finished,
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
}

function checkTurnCap(
  state: KartuWarnaState,
  events: KartuWarnaEvent[],
): MabarActionResult<KartuWarnaState, KartuWarnaEvent> {
  if (state.turnCountInRound >= state.config.maxTurnsPerRound) {
    // Termination safety guard: player with the lowest hand point value wins the round
    let bestId = state.players[0]!.id;
    let bestPts = Infinity;
    for (const p of state.players) {
      const pts = (state.hands[p.id] ?? []).reduce(
        (sum, c) => sum + getCardPointValue(c),
        0,
      );
      if (pts < bestPts) {
        bestPts = pts;
        bestId = p.id;
      }
    }
    return { ok: true, state: finishRound(state, bestId, events), events };
  }
  return { ok: true, state, events };
}

export const kartuWarnaEngine = createKartuWarnaEngine();
