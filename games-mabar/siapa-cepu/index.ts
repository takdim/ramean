import type { GameResult } from '@ramean/shared';
import { createPureRng } from '../_core/prng';
import type {
  MabarActionResult,
  MabarGameEngine,
  MabarGameMeta,
  MabarPlayer,
} from '../_core/types';
import { SIAPA_CEPU_WORD_PAIRS, type WordPairEntry } from './words';

export type SiapaCepuRole = 'warga' | 'cepu' | 'nyimak';
export type SiapaCepuPhase = 'clue' | 'vote' | 'nyimak_guess' | 'reveal' | 'finished';
export type SiapaCepuWinnerTeam = 'warga' | 'cepu' | 'nyimak';

export interface SiapaCepuClueEntry {
  round: number;
  playerId: string;
  playerName: string;
  text: string;
  spoken: boolean;
}

export interface SiapaCepuVoteTallyItem {
  targetId: string;
  targetName: string;
  votes: number;
  voters: string[];
}

export interface SiapaCepuRoundReveal {
  round: number;
  outcome: 'eliminated' | 'tie';
  eliminatedPlayerId: string | null;
  eliminatedPlayerName: string | null;
  eliminatedRole: SiapaCepuRole | null;
  nyimakGuessAttempt: string | null;
  nyimakGuessCorrect: boolean | null;
  tally: SiapaCepuVoteTallyItem[];
}

/**
 * Full server-authoritative state for Siapa Cepu?.
 * `secretRoles`, `secretCivilianWord`, `secretCepuWord`, `secretPairId`, and active `votes`
 * are strictly private and NEVER sent verbatim to clients.
 */
export interface SiapaCepuState {
  seed: number;
  players: MabarPlayer[];
  categoryLabel: string;
  secretPairId: string;
  secretCivilianWord: string;
  secretCepuWord: string;
  secretRoles: Record<string, SiapaCepuRole>;
  aliveIds: string[];
  eliminatedRoles: Record<string, SiapaCepuRole>;
  round: number;
  phase: SiapaCepuPhase;
  clueOrder: string[];
  clueCursor: number;
  clues: SiapaCepuClueEntry[];
  /** Active secret votes for the current round (voterId -> targetId). */
  votes: Record<string, string>;
  accurateVotesByPlayer: Record<string, number>;
  roundsSurvivedByPlayer: Record<string, number>;
  pendingNyimakId: string | null;
  latestReveal: SiapaCepuRoundReveal | null;
  revealHistory: SiapaCepuRoundReveal[];
  lastActionSummary: string;
  winnerTeam: SiapaCepuWinnerTeam | null;
  winReason: string | null;
  finished: boolean;
}

export type SiapaCepuAction =
  | { type: 'submit_clue'; text: string; spoken?: boolean }
  | { type: 'cast_vote'; targetPlayerId: string }
  | { type: 'force_resolve_vote' }
  | { type: 'nyimak_guess'; guess: string }
  | { type: 'next_round' };

export type SiapaCepuEvent =
  | { type: 'clue_submitted'; playerId: string; text: string; spoken: boolean }
  | { type: 'vote_cast'; voterId: string }
  | { type: 'vote_tie'; round: number }
  | { type: 'player_eliminated'; playerId: string; role: SiapaCepuRole }
  | { type: 'nyimak_guess_started'; playerId: string }
  | { type: 'nyimak_guess_resolved'; playerId: string; guess: string; correct: boolean }
  | { type: 'round_started'; round: number }
  | { type: 'match_finished'; winnerTeam: SiapaCepuWinnerTeam };

export interface SiapaCepuPlayerPublic {
  id: string;
  name: string;
  avatar: MabarPlayer['avatar'];
  color: string;
  isBot: boolean;
  alive: boolean;
  hasClueThisRound: boolean;
  hasVotedThisRound: boolean;
  /** Revealed only if player is eliminated or match has finished. */
  revealedRole: SiapaCepuRole | null;
  /** Revealed only once match has finished. */
  revealedWord: string | null;
}

/**
 * Filtered per-player view for Siapa Cepu?.
 * Strictly hides other players' roles/words, live vote targets, and secret pair words until finished.
 */
export interface SiapaCepuView {
  gameId: 'siapa-cepu';
  viewerId: string;
  phase: SiapaCepuPhase;
  round: number;
  categoryLabel: string;
  /**
   * The viewer's own secret word.
   * Warga and Cepu both see their word without knowing which team they belong to;
   * Tukang Nyimak receives `null` and `isNyimak: true`.
   */
  myWord: string | null;
  isNyimak: boolean;
  amIAlive: boolean;
  currentTurnPlayerId: string | null;
  isYourTurn: boolean;
  canSubmitClue: boolean;
  canVote: boolean;
  hasVoted: boolean;
  canNyimakGuess: boolean;
  canAdvanceRound: boolean;
  pendingNyimakName: string | null;
  aliveCount: number;
  cepuCountTotal: number;
  nyimakCountTotal: number;
  cepuRemainingCount: number;
  nyimakRemainingCount: number;
  votedCount: number;
  clues: SiapaCepuClueEntry[];
  players: SiapaCepuPlayerPublic[];
  latestReveal: SiapaCepuRoundReveal | null;
  lastActionSummary: string;
  finished: boolean;
  winnerTeam: SiapaCepuWinnerTeam | null;
  winReason: string | null;
  /** Populated ONLY when `finished === true`. */
  revealedCivilianWord: string | null;
  revealedCepuWord: string | null;
}

export function normalizeWordForMatch(raw: string): string {
  return raw
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]/g, '');
}

export function getRoleCountsForPlayers(playerCount: number): {
  cepuCount: number;
  nyimakCount: number;
} {
  if (playerCount <= 4) {
    return { cepuCount: 1, nyimakCount: 0 };
  }
  if (playerCount <= 6) {
    return { cepuCount: 1, nyimakCount: 1 };
  }
  return { cepuCount: 2, nyimakCount: 1 };
}

function buildClueOrder(
  aliveIds: string[],
  roles: Record<string, SiapaCepuRole>,
  round: number,
  seed: number,
): string[] {
  const rng = createPureRng((seed ^ Math.imul(round + 17, 0x9e3779b1)) >>> 0);
  const shuffled = rng.shuffle(aliveIds);
  // Classic Undercover rule: on Round 1, Tukang Nyimak never speaks first
  if (round === 1 && shuffled.length > 1 && roles[shuffled[0]!] === 'nyimak') {
    const nonNyimakIdx = shuffled.findIndex((id) => roles[id] !== 'nyimak');
    if (nonNyimakIdx > 0) {
      const tmp = shuffled[0]!;
      shuffled[0] = shuffled[nonNyimakIdx]!;
      shuffled[nonNyimakIdx] = tmp;
    }
  }
  return shuffled;
}

function cloneState(state: SiapaCepuState): SiapaCepuState {
  return {
    ...state,
    players: state.players.map((p) => ({ ...p })),
    secretRoles: { ...state.secretRoles },
    aliveIds: [...state.aliveIds],
    eliminatedRoles: { ...state.eliminatedRoles },
    clueOrder: [...state.clueOrder],
    clues: state.clues.map((c) => ({ ...c })),
    votes: { ...state.votes },
    accurateVotesByPlayer: { ...state.accurateVotesByPlayer },
    roundsSurvivedByPlayer: { ...state.roundsSurvivedByPlayer },
    latestReveal: state.latestReveal
      ? {
          ...state.latestReveal,
          tally: state.latestReveal.tally.map((t) => ({ ...t, voters: [...t.voters] })),
        }
      : null,
    revealHistory: state.revealHistory.map((r) => ({
      ...r,
      tally: r.tally.map((t) => ({ ...t, voters: [...t.voters] })),
    })),
  };
}

function checkWinnerAfterElimination(
  state: SiapaCepuState,
): { team: SiapaCepuWinnerTeam; reason: string } | null {
  const aliveWarga = state.aliveIds.filter((id) => state.secretRoles[id] === 'warga').length;
  const aliveCepu = state.aliveIds.filter((id) => state.secretRoles[id] === 'cepu').length;
  const aliveNyimak = state.aliveIds.filter((id) => state.secretRoles[id] === 'nyimak').length;

  if (aliveCepu === 0 && aliveNyimak === 0) {
    return {
      team: 'warga',
      reason: 'Semua penyusup berhasil ditangkap warga!',
    };
  }

  if (state.aliveIds.length <= 2) {
    if (aliveCepu > 0) {
      return {
        team: 'cepu',
        reason: 'Cepu berhasil menyamar sampai 2 pemain terakhir!',
      };
    }
    if (aliveNyimak > 0) {
      return {
        team: 'nyimak',
        reason: 'Tukang Nyimak sukses mengelabui semua orang sampai akhir!',
      };
    }
  }

  if (aliveCepu >= aliveWarga && aliveCepu > 0) {
    return {
      team: 'cepu',
      reason: 'Jumlah Cepu menyamai Warga — penyusup menguasai tongkrongan!',
    };
  }

  return null;
}

function finalizeMatch(
  state: SiapaCepuState,
  team: SiapaCepuWinnerTeam,
  reason: string,
  events: SiapaCepuEvent[],
): void {
  state.finished = true;
  state.phase = 'finished';
  state.winnerTeam = team;
  state.winReason = reason;
  state.pendingNyimakId = null;
  const banner =
    team === 'warga'
      ? '🏡 WARGA MENANG!'
      : team === 'cepu'
        ? '🕵️ CEPU MENANG!'
        : '👻 TUKANG NYIMAK MENANG!';
  state.lastActionSummary = `${banner} ${reason}`;
  events.push({ type: 'match_finished', winnerTeam: team });
}

function tallyAndResolveVotes(state: SiapaCepuState, events: SiapaCepuEvent[]): void {
  const counts = new Map<string, string[]>();
  for (const [voterId, targetId] of Object.entries(state.votes)) {
    if (!state.aliveIds.includes(voterId) || !state.aliveIds.includes(targetId)) continue;
    const voter = state.players.find((p) => p.id === voterId);
    const list = counts.get(targetId) ?? [];
    list.push(voter?.name ?? 'Pemain');
    counts.set(targetId, list);
  }

  const tally: SiapaCepuVoteTallyItem[] = Array.from(counts.entries())
    .map(([targetId, voters]) => ({
      targetId,
      targetName: state.players.find((p) => p.id === targetId)?.name ?? 'Pemain',
      votes: voters.length,
      voters,
    }))
    .sort((a, b) => b.votes - a.votes || a.targetName.localeCompare(b.targetName));

  const topVotes = tally[0]?.votes ?? 0;
  const topCandidates = tally.filter((t) => t.votes === topVotes && topVotes > 0);

  // Tie or zero votes -> nobody eliminated
  if (topCandidates.length !== 1) {
    const reveal: SiapaCepuRoundReveal = {
      round: state.round,
      outcome: 'tie',
      eliminatedPlayerId: null,
      eliminatedPlayerName: null,
      eliminatedRole: null,
      nyimakGuessAttempt: null,
      nyimakGuessCorrect: null,
      tally,
    };
    state.latestReveal = reveal;
    state.revealHistory.push(reveal);
    state.phase = 'reveal';
    state.lastActionSummary =
      topVotes === 0
        ? `⏳ Waktu voting habis tanpa suara — lanjut ke ronde berikutnya!`
        : `⚖️ Voting seri (${topCandidates.map((c) => c.targetName).join(' vs ')})! Tidak ada yang tersingkir.`;
    events.push({ type: 'vote_tie', round: state.round });
    return;
  }

  const eliminatedId = topCandidates[0]!.targetId;
  const eliminatedPlayer = state.players.find((p) => p.id === eliminatedId)!;
  const eliminatedRole = state.secretRoles[eliminatedId]!;

  // Credit accurate voters (Warga who voted for Cepu or Nyimak)
  if (eliminatedRole === 'cepu' || eliminatedRole === 'nyimak') {
    for (const [voterId, targetId] of Object.entries(state.votes)) {
      if (targetId === eliminatedId && state.secretRoles[voterId] === 'warga') {
        state.accurateVotesByPlayer[voterId] = (state.accurateVotesByPlayer[voterId] ?? 0) + 1;
      }
    }
  }

  state.aliveIds = state.aliveIds.filter((id) => id !== eliminatedId);
  state.eliminatedRoles[eliminatedId] = eliminatedRole;
  for (const survivorId of state.aliveIds) {
    state.roundsSurvivedByPlayer[survivorId] = (state.roundsSurvivedByPlayer[survivorId] ?? 0) + 1;
  }

  events.push({ type: 'player_eliminated', playerId: eliminatedId, role: eliminatedRole });

  const reveal: SiapaCepuRoundReveal = {
    round: state.round,
    outcome: 'eliminated',
    eliminatedPlayerId: eliminatedId,
    eliminatedPlayerName: eliminatedPlayer.name,
    eliminatedRole,
    nyimakGuessAttempt: null,
    nyimakGuessCorrect: null,
    tally,
  };
  state.latestReveal = reveal;
  state.revealHistory.push(reveal);

  // If Tukang Nyimak was eliminated, grant 1 last-chance guess of Civilian word!
  if (eliminatedRole === 'nyimak') {
    state.pendingNyimakId = eliminatedId;
    state.phase = 'nyimak_guess';
    state.lastActionSummary = `👻 ${eliminatedPlayer.name} ternyata TUKANG NYIMAK! Dia punya 1 kesempatan tebak Kata Warga!`;
    events.push({ type: 'nyimak_guess_started', playerId: eliminatedId });
    return;
  }

  const winner = checkWinnerAfterElimination(state);
  if (winner) {
    finalizeMatch(state, winner.team, winner.reason, events);
    return;
  }

  const roleLabel = eliminatedRole === 'cepu' ? '🕵️ CEPU' : '🏡 WARGA';
  state.phase = 'reveal';
  state.lastActionSummary = `🗳️ ${eliminatedPlayer.name} tersingkir! Ternyata dia adalah ${roleLabel}!`;
}

export const siapaCepuMeta: MabarGameMeta = {
  id: 'siapa-cepu',
  title: 'Siapa Cepu?',
  tagline: 'Satu kata rahasia lokal, 1-2 penyusup Cepu & Tukang Nyimak. Lempar petunjuk & voting!',
  description:
    'Game tebak penyusup ala Undercover dengan 40 pasang kata khas Indonesia. Intip kata rahasia di HP, beri petunjuk singkat, debat, dan tangkap Cepu sebelum mereka menang!',
  minPlayers: 3,
  maxPlayers: 8,
  estimatedDurationSec: 300,
  turnTimeoutSec: 30,
  supportsBots: true,
  badge: '🕵️ Tebak Penyusup',
  accentColor: '#FF6B4A',
};

export const siapaCepuEngine: MabarGameEngine<
  SiapaCepuState,
  SiapaCepuAction,
  SiapaCepuView,
  SiapaCepuEvent
> = {
  meta: siapaCepuMeta,

  init(players, seed) {
    const normalizedSeed = seed >>> 0;
    const rng = createPureRng(normalizedSeed);

    const pair: WordPairEntry = rng.pick(SIAPA_CEPU_WORD_PAIRS);
    const swapWords = rng.next() < 0.5;
    const civilianWord = swapWords ? pair.cepuWord : pair.civilianWord;
    const cepuWord = swapWords ? pair.civilianWord : pair.cepuWord;

    const { cepuCount, nyimakCount } = getRoleCountsForPlayers(players.length);
    const shuffledIds = rng.shuffle(players.map((p) => p.id));
    const secretRoles: Record<string, SiapaCepuRole> = {};

    for (let i = 0; i < shuffledIds.length; i += 1) {
      const id = shuffledIds[i]!;
      if (i < cepuCount) {
        secretRoles[id] = 'cepu';
      } else if (i < cepuCount + nyimakCount) {
        secretRoles[id] = 'nyimak';
      } else {
        secretRoles[id] = 'warga';
      }
    }

    const aliveIds = players.map((p) => p.id);
    const clueOrder = buildClueOrder(aliveIds, secretRoles, 1, normalizedSeed);
    const accurateVotesByPlayer: Record<string, number> = {};
    const roundsSurvivedByPlayer: Record<string, number> = {};
    for (const p of players) {
      accurateVotesByPlayer[p.id] = 0;
      roundsSurvivedByPlayer[p.id] = 0;
    }

    const firstSpeaker = players.find((p) => p.id === clueOrder[0])?.name ?? 'Pemain';

    return {
      seed: normalizedSeed,
      players: players.map((p) => ({ ...p })),
      categoryLabel: pair.categoryLabel,
      secretPairId: pair.id,
      secretCivilianWord: civilianWord,
      secretCepuWord: cepuWord,
      secretRoles,
      aliveIds,
      eliminatedRoles: {},
      round: 1,
      phase: 'clue',
      clueOrder,
      clueCursor: 0,
      clues: [],
      votes: {},
      accurateVotesByPlayer,
      roundsSurvivedByPlayer,
      pendingNyimakId: null,
      latestReveal: null,
      revealHistory: [],
      lastActionSummary: `🕵️ Ronde 1 dimulai (${pair.categoryLabel})! Giliran ${firstSpeaker} beri petunjuk pertama.`,
      winnerTeam: null,
      winReason: null,
      finished: false,
    };
  },

  validateAction(raw): raw is SiapaCepuAction {
    if (!raw || typeof raw !== 'object') return false;
    const obj = raw as Record<string, unknown>;
    switch (obj.type) {
      case 'submit_clue':
        return (
          typeof obj.text === 'string' &&
          obj.text.trim().length <= 60 &&
          (obj.spoken === undefined || typeof obj.spoken === 'boolean')
        );
      case 'cast_vote':
        return typeof obj.targetPlayerId === 'string' && obj.targetPlayerId.length > 0;
      case 'force_resolve_vote':
      case 'next_round':
        return true;
      case 'nyimak_guess':
        return typeof obj.guess === 'string' && obj.guess.trim().length <= 48;
      default:
        return false;
    }
  },

  getPhaseTimeoutSec(state) {
    switch (state.phase) {
      case 'clue':
        return 30;
      case 'vote':
        return 35;
      case 'nyimak_guess':
        return 25;
      case 'reveal':
        return 9;
      default:
        return 30;
    }
  },

  getTimerKey(state) {
    if (state.finished) return null;
    if (state.phase === 'clue') return `clue-${state.round}-${state.clueCursor}`;
    if (state.phase === 'vote') return `vote-${state.round}`;
    if (state.phase === 'nyimak_guess') return `nyimak-${state.round}`;
    if (state.phase === 'reveal') return `reveal-${state.round}`;
    return null;
  },

  getCurrentTurnPlayerId(state) {
    if (state.finished || state.players.length === 0) return null;
    if (state.phase === 'clue') {
      return state.clueOrder[state.clueCursor] ?? null;
    }
    if (state.phase === 'vote') {
      // Prioritize unvoted bots so bots cast votes immediately while humans vote simultaneously
      const unvotedBot = state.aliveIds.find((id) => {
        if (id in state.votes) return false;
        return Boolean(state.players.find((p) => p.id === id)?.isBot);
      });
      if (unvotedBot) return unvotedBot;
      return state.aliveIds.find((id) => !(id in state.votes)) ?? null;
    }
    if (state.phase === 'nyimak_guess') {
      return state.pendingNyimakId;
    }
    if (state.phase === 'reveal') {
      return state.aliveIds[0] ?? state.players[0]?.id ?? null;
    }
    return null;
  },

  getDefaultAction(state, playerId) {
    if (state.finished) return null;
    if (state.phase === 'clue' && this.getCurrentTurnPlayerId(state) === playerId) {
      return { type: 'submit_clue', text: '🎙️ Sudah ucap langsung', spoken: true };
    }
    if (state.phase === 'vote') {
      return { type: 'force_resolve_vote' };
    }
    if (state.phase === 'nyimak_guess' && state.pendingNyimakId === playerId) {
      return { type: 'nyimak_guess', guess: '' };
    }
    if (state.phase === 'reveal') {
      return { type: 'next_round' };
    }
    return null;
  },

  applyAction(prevState, playerId, action): MabarActionResult<SiapaCepuState, SiapaCepuEvent> {
    if (prevState.finished) {
      return { ok: false, errorCode: 'GAME_OVER', message: 'Permainan sudah selesai!' };
    }

    const actor = prevState.players.find((p) => p.id === playerId);
    if (!actor) {
      return {
        ok: false,
        errorCode: 'UNKNOWN_PLAYER',
        message: 'Pemain tidak terdaftar di permainan ini.',
      };
    }

    const state = cloneState(prevState);
    const events: SiapaCepuEvent[] = [];

    // 1. SUBMIT CLUE
    if (action.type === 'submit_clue') {
      if (state.phase !== 'clue') {
        return {
          ok: false,
          errorCode: 'INVALID_ACTION',
          message: 'Sekarang bukan fase memberi petunjuk.',
        };
      }
      const currentSpeakerId = state.clueOrder[state.clueCursor];
      if (currentSpeakerId !== playerId) {
        return {
          ok: false,
          errorCode: 'NOT_YOUR_TURN',
          message: 'Tunggu giliranmu untuk kasih petunjuk ya!',
        };
      }

      const spoken = Boolean(action.spoken);
      const trimmed = action.text.trim();
      const finalText = spoken
        ? trimmed.length > 0
          ? trimmed
          : '🎙️ Sudah ucap langsung'
        : trimmed;

      if (!spoken && finalText.length < 2) {
        return {
          ok: false,
          errorCode: 'INVALID_ACTION',
          message: 'Ketik petunjuk singkat dulu (atau pencet "Sudah Ucap Langsung").',
        };
      }

      // Anti-spoiler check: prevent accidentally typing your own secret word verbatim
      const myRole = state.secretRoles[playerId];
      const mySecretWord =
        myRole === 'warga'
          ? state.secretCivilianWord
          : myRole === 'cepu'
            ? state.secretCepuWord
            : null;
      if (!spoken && mySecretWord) {
        const normClue = normalizeWordForMatch(finalText);
        const normSecret = normalizeWordForMatch(mySecretWord);
        if (normSecret.length >= 2 && normClue.includes(normSecret)) {
          return {
            ok: false,
            errorCode: 'INVALID_ACTION',
            message: 'Jangan sebut langsung kata rahasiamu! Kasih petunjuk aja ya.',
          };
        }
      }

      state.clues.push({
        round: state.round,
        playerId,
        playerName: actor.name,
        text: finalText,
        spoken,
      });
      events.push({ type: 'clue_submitted', playerId, text: finalText, spoken });

      state.clueCursor += 1;
      if (state.clueCursor >= state.clueOrder.length) {
        state.phase = 'vote';
        state.votes = {};
        state.lastActionSummary = `🗳️ Semua petunjuk ronde ${state.round} sudah masuk! Saatnya debat & voting siapa Cepu!`;
      } else {
        const nextSpeaker = state.players.find((p) => p.id === state.clueOrder[state.clueCursor]);
        state.lastActionSummary = `💬 ${actor.name}: "${finalText}" · Lanjut giliran ${nextSpeaker?.name ?? 'pemain'}!`;
      }

      return { ok: true, state, events };
    }

    // 2. SIMULTANEOUS SECRET VOTE
    if (action.type === 'cast_vote') {
      if (state.phase !== 'vote') {
        return {
          ok: false,
          errorCode: 'INVALID_ACTION',
          message: 'Voting belum dibuka sekarang.',
        };
      }
      if (!state.aliveIds.includes(playerId)) {
        return {
          ok: false,
          errorCode: 'INVALID_ACTION',
          message: 'Pemain yang sudah tersingkir hanya bisa menonton.',
        };
      }
      if (playerId in state.votes) {
        return {
          ok: false,
          errorCode: 'INVALID_ACTION',
          message: 'Suaramu sudah terkunci untuk ronde ini!',
        };
      }
      if (action.targetPlayerId === playerId) {
        return {
          ok: false,
          errorCode: 'INVALID_ACTION',
          message: 'Nggak bisa memilih dirimu sendiri!',
        };
      }
      if (!state.aliveIds.includes(action.targetPlayerId)) {
        return {
          ok: false,
          errorCode: 'INVALID_ACTION',
          message: 'Target sudah tersingkir atau tidak ditemukan.',
        };
      }

      state.votes[playerId] = action.targetPlayerId;
      events.push({ type: 'vote_cast', voterId: playerId });

      const votedCount = Object.keys(state.votes).length;
      if (votedCount >= state.aliveIds.length) {
        tallyAndResolveVotes(state, events);
      } else {
        state.lastActionSummary = `🔒 ${actor.name} sudah mengunci suara (${votedCount}/${state.aliveIds.length}).`;
      }

      return { ok: true, state, events };
    }

    // 3. TIMEOUT FORCE RESOLVE VOTE
    if (action.type === 'force_resolve_vote') {
      if (state.phase !== 'vote') {
        return {
          ok: false,
          errorCode: 'INVALID_ACTION',
          message: 'Bukan fase voting.',
        };
      }
      tallyAndResolveVotes(state, events);
      return { ok: true, state, events };
    }

    // 4. TUKANG NYIMAK LAST-CHANCE GUESS
    if (action.type === 'nyimak_guess') {
      if (state.phase !== 'nyimak_guess' || state.pendingNyimakId !== playerId) {
        return {
          ok: false,
          errorCode: 'NOT_YOUR_TURN',
          message: 'Hanya Tukang Nyimak yang tersingkir yang bisa menebak Kata Warga!',
        };
      }

      const guess = action.guess.trim();
      const normGuess = normalizeWordForMatch(guess);
      const normTarget = normalizeWordForMatch(state.secretCivilianWord);
      const correct = normGuess.length > 0 && normGuess === normTarget;

      if (state.latestReveal) {
        state.latestReveal.nyimakGuessAttempt = guess || '(Tidak sempat menebak)';
        state.latestReveal.nyimakGuessCorrect = correct;
        const lastHist = state.revealHistory[state.revealHistory.length - 1];
        if (lastHist) {
          lastHist.nyimakGuessAttempt = state.latestReveal.nyimakGuessAttempt;
          lastHist.nyimakGuessCorrect = correct;
        }
      }

      events.push({
        type: 'nyimak_guess_resolved',
        playerId,
        guess: guess || '(Kosong)',
        correct,
      });

      if (correct) {
        finalizeMatch(
          state,
          'nyimak',
          `👻 ${actor.name} menebak tepat "${state.secretCivilianWord}" di detik terakhir!`,
          events,
        );
        return { ok: true, state, events };
      }

      state.pendingNyimakId = null;
      const winner = checkWinnerAfterElimination(state);
      if (winner) {
        finalizeMatch(state, winner.team, winner.reason, events);
        return { ok: true, state, events };
      }

      state.phase = 'reveal';
      state.lastActionSummary = `😅 Tebakan ${actor.name} ("${guess || '-'}") meleset! Permainan lanjut.`;
      return { ok: true, state, events };
    }

    // 5. ADVANCE TO NEXT ROUND FROM REVEAL
    if (action.type === 'next_round') {
      if (state.phase !== 'reveal') {
        return {
          ok: false,
          errorCode: 'INVALID_ACTION',
          message: 'Belum waktunya lanjut ke ronde berikutnya.',
        };
      }

      const nextRound = state.round + 1;
      const nextOrder = buildClueOrder(state.aliveIds, state.secretRoles, nextRound, state.seed);
      state.round = nextRound;
      state.phase = 'clue';
      state.clueOrder = nextOrder;
      state.clueCursor = 0;
      state.votes = {};
      const firstSpeaker = state.players.find((p) => p.id === nextOrder[0])?.name ?? 'Pemain';
      state.lastActionSummary = `🕵️ Ronde ${nextRound} dimulai! Giliran ${firstSpeaker} beri petunjuk baru.`;
      events.push({ type: 'round_started', round: nextRound });
      return { ok: true, state, events };
    }

    return { ok: false, errorCode: 'INVALID_ACTION', message: 'Aksi tidak dikenal.' };
  },

  getViewFor(state, playerId): SiapaCepuView {
    const myRole = state.secretRoles[playerId];
    const isNyimak = myRole === 'nyimak';
    const myWord =
      myRole === 'warga'
        ? state.secretCivilianWord
        : myRole === 'cepu'
          ? state.secretCepuWord
          : null;
    const amIAlive = state.aliveIds.includes(playerId);
    const currentTurnPlayerId = this.getCurrentTurnPlayerId(state);
    const hasVoted = playerId in state.votes;

    const cepuCountTotal = Object.values(state.secretRoles).filter((r) => r === 'cepu').length;
    const nyimakCountTotal = Object.values(state.secretRoles).filter((r) => r === 'nyimak').length;
    const cepuRemainingCount = state.aliveIds.filter((id) => state.secretRoles[id] === 'cepu').length;
    const nyimakRemainingCount = state.aliveIds.filter(
      (id) => state.secretRoles[id] === 'nyimak',
    ).length;

    const currentRoundClueIds = new Set(
      state.clues.filter((c) => c.round === state.round).map((c) => c.playerId),
    );

    const pendingNyimakName = state.pendingNyimakId
      ? (state.players.find((p) => p.id === state.pendingNyimakId)?.name ?? null)
      : null;

    // Strictly construct filtered per-player view — zero raw secret fields leak over socket
    return {
      gameId: 'siapa-cepu',
      viewerId: playerId,
      phase: state.phase,
      round: state.round,
      categoryLabel: state.categoryLabel,
      myWord,
      isNyimak,
      amIAlive,
      currentTurnPlayerId,
      isYourTurn:
        !state.finished &&
        ((state.phase === 'clue' && currentTurnPlayerId === playerId) ||
          (state.phase === 'vote' && amIAlive && !hasVoted) ||
          (state.phase === 'nyimak_guess' && state.pendingNyimakId === playerId) ||
          state.phase === 'reveal'),
      canSubmitClue: !state.finished && state.phase === 'clue' && currentTurnPlayerId === playerId,
      canVote: !state.finished && state.phase === 'vote' && amIAlive && !hasVoted,
      hasVoted,
      canNyimakGuess:
        !state.finished && state.phase === 'nyimak_guess' && state.pendingNyimakId === playerId,
      canAdvanceRound: !state.finished && state.phase === 'reveal',
      pendingNyimakName,
      aliveCount: state.aliveIds.length,
      cepuCountTotal,
      nyimakCountTotal,
      cepuRemainingCount,
      nyimakRemainingCount,
      votedCount: Object.keys(state.votes).length,
      clues: state.clues.map((c) => ({ ...c })),
      players: state.players.map((p) => {
        const alive = state.aliveIds.includes(p.id);
        const role = state.secretRoles[p.id]!;
        const revealedRole = state.finished
          ? role
          : !alive
            ? (state.eliminatedRoles[p.id] ?? null)
            : null;
        const revealedWord = state.finished
          ? role === 'warga'
            ? state.secretCivilianWord
            : role === 'cepu'
              ? state.secretCepuWord
              : '(Kosong)'
          : null;
        return {
          id: p.id,
          name: p.name,
          avatar: p.avatar,
          color: p.color,
          isBot: p.isBot,
          alive,
          hasClueThisRound: currentRoundClueIds.has(p.id),
          hasVotedThisRound: p.id in state.votes,
          revealedRole,
          revealedWord,
        };
      }),
      latestReveal: state.latestReveal
        ? {
            ...state.latestReveal,
            tally: state.latestReveal.tally.map((t) => ({ ...t, voters: [...t.voters] })),
          }
        : null,
      lastActionSummary: state.lastActionSummary,
      finished: state.finished,
      winnerTeam: state.winnerTeam,
      winReason: state.winReason,
      revealedCivilianWord: state.finished ? state.secretCivilianWord : null,
      revealedCepuWord: state.finished ? state.secretCepuWord : null,
    };
  },

  isOver(state) {
    return state.finished;
  },

  getResults(state): GameResult[] {
    const scoreByPlayer: Record<string, number> = {};
    for (const p of state.players) {
      const role = state.secretRoles[p.id]!;
      const alive = state.aliveIds.includes(p.id);
      const onWinningTeam = state.winnerTeam === role;
      let score = 0;

      if (onWinningTeam) {
        if (role === 'nyimak') {
          score += state.latestReveal?.nyimakGuessCorrect ? 250 : 220;
        } else if (role === 'cepu') {
          score += alive ? 210 : 110;
        } else {
          score += alive ? 160 : 100;
        }
      } else {
        score += alive ? 40 : 20;
      }

      score += (state.accurateVotesByPlayer[p.id] ?? 0) * 30;
      score += (state.roundsSurvivedByPlayer[p.id] ?? 0) * 15;
      scoreByPlayer[p.id] = score;
    }

    const sorted = [...state.players].sort((a, b) => {
      const diff = (scoreByPlayer[b.id] ?? 0) - (scoreByPlayer[a.id] ?? 0);
      if (diff !== 0) return diff;
      return a.name.localeCompare(b.name);
    });

    return sorted.map((p, idx) => ({
      playerId: p.id,
      name: p.name,
      avatar: p.avatar,
      color: p.color,
      score: scoreByPlayer[p.id] ?? 0,
      rank: idx + 1,
    }));
  },
};
