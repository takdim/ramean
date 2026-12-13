import type {
  AvatarId,
  GameResult,
  HostFeedbackPayload,
  PlayerInputData,
  PlayerPublic,
  SfxName,
} from '@ramean/shared';
import rawWords from './words.json';
import {
  CORET_CATEGORIES,
  CORET_SPEEDS,
  CORET_TIMINGS,
  DRAW_PALETTE,
  DRAW_REACTIONS,
  type CoretCategoryId,
  type CoretSpeedId,
} from './config';
import {
  buildHintString,
  calculateDrawerBonus,
  calculateGuesserPoints,
  evaluateGuess,
  selectHintRevealOrder,
  type WordEntry,
} from './matching';

export type CoretPhase = 'idle' | 'countdown' | 'choosing' | 'drawing' | 'turn_reveal' | 'finished';

export interface StrokeRecord {
  id: string;
  color: string;
  size: number;
  points: Array<[number, number]>;
  isEraser?: boolean;
}

export interface GuessFeedItem {
  id: string;
  playerName: string;
  playerColor: string;
  status: 'correct' | 'close' | 'wrong' | 'system';
  text: string;
  points?: number;
}

export interface FloatingReaction {
  id: number;
  emoji: string;
  playerName: string;
  xPct: number;
  ageSec: number;
  durationSec: number;
}

export interface GalleryPiece {
  word: string;
  categoryLabel: string;
  drawerName: string;
  drawerAvatar: AvatarId;
  drawerColor: string;
  strokes: StrokeRecord[];
  guessedCount: number;
  totalGuessers: number;
  fastestMs: number | null;
}

export interface CoretMatchSummary {
  totalWordsDrawn: number;
  totalCorrectGuesses: number;
  fastestGuessMs: number | null;
  fastestGuesserName: string | null;
  bestDrawerName: string | null;
  bestDrawerGuessedTotal: number;
  gallery: GalleryPiece[];
}

export interface CoretPlayerState {
  player: PlayerPublic;
  score: number;
  correctCount: number;
  drawSuccessTotal: number;
  turnsDrawn: number;
}

export interface SimulationCallbacks {
  sendFeedback: (payload: HostFeedbackPayload, targetPlayerId?: string) => void;
  playSfx: (name: SfxName) => void;
  onComplete: (results: GameResult[], summary: CoretMatchSummary) => void;
}

const VALID_COLORS = new Set<string>(DRAW_PALETTE.map((c) => c.hex.toUpperCase()));
const VALID_REACTIONS = new Set<string>(DRAW_REACTIONS);
const MAX_STROKES_PER_TURN = 400;
const MAX_POINTS_PER_STROKE = 1200;
const MAX_FEED_ITEMS = 12;

function clamp01(n: number): number {
  if (!Number.isFinite(n)) return 0;
  return Math.max(0, Math.min(1, n));
}

function shuffle<T>(items: readonly T[], rng: () => number): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    [out[i], out[j]] = [out[j]!, out[i]!];
  }
  return out;
}

function cleanGuessInput(raw: string): string {
  return raw
    .replace(/[\u0000-\u001F\u007F]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 40);
}

export class CoretCepatSimulation {
  phase: CoretPhase = 'idle';
  phaseElapsed = 0;
  phaseDuration = 0;

  categoryId: CoretCategoryId = 'campuran';
  speedId: CoretSpeedId = 'normal';

  readonly players = new Map<string, CoretPlayerState>();
  turnOrder: string[] = [];
  totalRounds = 1;
  turnIndex = 0;

  wordChoices: WordEntry[] = [];
  activeWord: WordEntry | null = null;
  revealedIndices = new Set<number>();
  hintRevealOrder: number[] = [];

  strokes: StrokeRecord[] = [];
  feed: GuessFeedItem[] = [];
  reactions: FloatingReaction[] = [];

  guessedThisTurn = new Map<string, { points: number; elapsedMs: number }>();
  drawerPointsThisTurn = 0;
  allGuessedAt: number | null = null;

  gallery: GalleryPiece[] = [];
  fastestGuessMs: number | null = null;
  fastestGuesserName: string | null = null;
  totalCorrectGuesses = 0;

  canvasDirty = true;
  hudDirty = true;
  reactionsDirty = true;

  private usedWords = new Set<string>();
  private lastBroadcastSecond = -1;
  private feedCounter = 0;
  private reactionCounter = 0;
  private callbacks: SimulationCallbacks;
  private rng: () => number;

  constructor(callbacks: SimulationCallbacks, rng: () => number = Math.random) {
    this.callbacks = callbacks;
    this.rng = rng;
  }

  start(
    roster: PlayerPublic[],
    categoryId: CoretCategoryId = 'campuran',
    speedId: CoretSpeedId = 'normal',
  ): void {
    this.categoryId = categoryId;
    this.speedId = speedId;
    this.players.clear();
    for (const p of roster) {
      this.players.set(p.id, {
        player: p,
        score: 0,
        correctCount: 0,
        drawSuccessTotal: 0,
        turnsDrawn: 0,
      });
    }

    const baseIds = shuffle(
      roster.map((p) => p.id),
      this.rng,
    );
    this.totalRounds = roster.length <= 4 ? 2 : 1;
    this.turnOrder = [];
    for (let r = 0; r < this.totalRounds; r += 1) {
      this.turnOrder.push(...baseIds);
    }

    this.turnIndex = 0;
    this.usedWords.clear();
    this.wordChoices = [];
    this.activeWord = null;
    this.revealedIndices.clear();
    this.hintRevealOrder = [];
    this.strokes = [];
    this.feed = [];
    this.reactions = [];
    this.guessedThisTurn.clear();
    this.drawerPointsThisTurn = 0;
    this.allGuessedAt = null;
    this.gallery = [];
    this.fastestGuessMs = null;
    this.fastestGuesserName = null;
    this.totalCorrectGuesses = 0;
    this.canvasDirty = true;
    this.hudDirty = true;

    this.enterCountdown();
  }

  get currentDrawerId(): string | null {
    return this.turnOrder[this.turnIndex] ?? null;
  }

  get currentDrawer(): CoretPlayerState | null {
    const id = this.currentDrawerId;
    return id ? this.players.get(id) ?? null : null;
  }

  get currentRound(): number {
    const perRound = Math.max(1, this.players.size);
    return Math.min(this.totalRounds, Math.floor(this.turnIndex / perRound) + 1);
  }

  get totalGuessers(): number {
    return Math.max(1, this.players.size - 1);
  }

  get timeLeftSec(): number {
    return Math.max(0, Math.ceil(this.phaseDuration - this.phaseElapsed));
  }

  getHintText(): string {
    if (!this.activeWord) return '';
    if (this.phase === 'turn_reveal' || this.phase === 'finished') {
      return this.activeWord.word.toUpperCase();
    }
    return buildHintString(this.activeWord.word, this.revealedIndices);
  }

  getSortedPlayers(): CoretPlayerState[] {
    return Array.from(this.players.values()).sort(
      (a, b) =>
        b.score - a.score ||
        b.correctCount - a.correctCount ||
        a.player.name.localeCompare(b.player.name),
    );
  }

  getRank(playerId: string): number {
    const idx = this.getSortedPlayers().findIndex((p) => p.player.id === playerId);
    return idx >= 0 ? idx + 1 : this.players.size;
  }

  getResults(): GameResult[] {
    const sorted = this.getSortedPlayers();
    let lastScore = -1;
    let lastRank = 1;
    return sorted.map((entry, idx) => {
      const rank = idx > 0 && entry.score === lastScore ? lastRank : idx + 1;
      lastScore = entry.score;
      lastRank = rank;
      return {
        playerId: entry.player.id,
        name: entry.player.name,
        avatar: entry.player.avatar,
        color: entry.player.color,
        score: entry.score,
        rank,
        correctCount: entry.correctCount,
        totalQuestions: Math.max(0, this.gallery.length - entry.turnsDrawn),
      };
    });
  }

  getSummary(): CoretMatchSummary {
    let bestDrawerName: string | null = null;
    let bestDrawerGuessedTotal = 0;
    for (const st of this.players.values()) {
      if (st.drawSuccessTotal > bestDrawerGuessedTotal) {
        bestDrawerGuessedTotal = st.drawSuccessTotal;
        bestDrawerName = st.player.name;
      }
    }

    return {
      totalWordsDrawn: this.gallery.length,
      totalCorrectGuesses: this.totalCorrectGuesses,
      fastestGuessMs: this.fastestGuessMs,
      fastestGuesserName: this.fastestGuesserName,
      bestDrawerName,
      bestDrawerGuessedTotal,
      gallery: this.gallery,
    };
  }

  onInput(playerId: string, data: PlayerInputData): void {
    if (!this.players.has(playerId)) return;

    if (data.type === 'draw') {
      if (data.action === 'pick_word') {
        if (this.phase !== 'choosing' || playerId !== this.currentDrawerId) return;
        const chosen = this.wordChoices[data.wordIndex];
        if (!chosen) return;
        this.callbacks.playSfx('pop');
        this.enterDrawing(chosen);
        return;
      }

      if (data.action === 'stroke') {
        if (this.phase !== 'drawing' || playerId !== this.currentDrawerId) return;
        if (!Array.isArray(data.points) || data.points.length === 0) return;

        const colorUpper = typeof data.color === 'string' ? data.color.toUpperCase() : '#111111';
        const isEraser = Boolean(data.isEraser) || colorUpper === '#FFFFFF';
        const safeColor = isEraser
          ? '#FFFFFF'
          : VALID_COLORS.has(colorUpper)
            ? colorUpper
            : '#111111';
        const maxSize = isEraser ? 0.075 : 0.05;
        const safeSize = Math.max(0.004, Math.min(maxSize, Number(data.size) || 0.015));

        const cleanPoints: Array<[number, number]> = [];
        for (const pt of data.points.slice(0, 256)) {
          if (Array.isArray(pt) && pt.length >= 2) {
            cleanPoints.push([clamp01(Number(pt[0])), clamp01(Number(pt[1]))]);
          }
        }
        if (cleanPoints.length === 0) return;

        const existing = this.strokes.find((s) => s.id === data.strokeId);
        if (existing) {
          const remaining = MAX_POINTS_PER_STROKE - existing.points.length;
          if (remaining > 0) {
            let added = 0;
            for (const pt of cleanPoints) {
              if (added >= remaining) break;
              const prev = existing.points[existing.points.length - 1];
              if (prev && prev[0] === pt[0] && prev[1] === pt[1]) continue;
              existing.points.push(pt);
              added += 1;
            }
            if (added > 0) {
              this.canvasDirty = true;
            }
          }
        } else if (this.strokes.length < MAX_STROKES_PER_TURN) {
          const wasEmpty = this.strokes.length === 0;
          this.strokes.push({
            id: String(data.strokeId || `s-${this.strokes.length}`),
            color: safeColor,
            size: safeSize,
            points: cleanPoints.slice(0, MAX_POINTS_PER_STROKE),
            ...(isEraser ? { isEraser: true } : {}),
          });
          this.canvasDirty = true;
          if (wasEmpty) {
            this.hudDirty = true;
          }
        }
        return;
      }

      if (data.action === 'undo') {
        if (this.phase !== 'drawing' || playerId !== this.currentDrawerId) return;
        if (this.strokes.length > 0) {
          this.strokes.pop();
          this.canvasDirty = true;
          if (this.strokes.length === 0) {
            this.hudDirty = true;
          }
          this.callbacks.playSfx('pop');
        }
        return;
      }

      if (data.action === 'clear') {
        if (this.phase !== 'drawing' || playerId !== this.currentDrawerId) return;
        if (this.strokes.length > 0) {
          this.strokes = [];
          this.canvasDirty = true;
          this.hudDirty = true;
          this.callbacks.playSfx('pop');
        }
        return;
      }

      if (data.action === 'react') {
        if (this.phase !== 'drawing' && this.phase !== 'turn_reveal') return;
        if (!VALID_REACTIONS.has(data.emoji)) return;
        const p = this.players.get(playerId);
        if (!p) return;
        this.spawnReaction(data.emoji, p.player.name);
        this.callbacks.playSfx('pop');
        return;
      }
    }

    if (data.type === 'text') {
      if (this.phase !== 'drawing') return;
      if (playerId === this.currentDrawerId) return;
      if (this.guessedThisTurn.has(playerId)) return;
      if (!this.activeWord) return;

      const guess = cleanGuessInput(data.text);
      if (!guess) return;

      const playerState = this.players.get(playerId)!;
      const result = evaluateGuess(guess, this.activeWord);

      if (result === 'exact') {
        const orderIdx = this.guessedThisTurn.size;
        const timeLeft = Math.max(0, this.phaseDuration - this.phaseElapsed);
        const elapsedMs = Math.round(this.phaseElapsed * 1000);
        const points = calculateGuesserPoints(timeLeft, this.phaseDuration, orderIdx);

        this.guessedThisTurn.set(playerId, { points, elapsedMs });
        playerState.score += points;
        playerState.correctCount += 1;
        this.totalCorrectGuesses += 1;

        if (this.fastestGuessMs === null || elapsedMs < this.fastestGuessMs) {
          this.fastestGuessMs = elapsedMs;
          this.fastestGuesserName = playerState.player.name;
        }

        // Update drawer live score delta
        const drawer = this.currentDrawer;
        if (drawer) {
          const nextDrawerBonus = calculateDrawerBonus(
            this.guessedThisTurn.size,
            this.totalGuessers,
          );
          const delta = Math.max(0, nextDrawerBonus - this.drawerPointsThisTurn);
          drawer.score += delta;
          drawer.drawSuccessTotal += 1;
          this.drawerPointsThisTurn = nextDrawerBonus;
        }

        this.pushFeed({
          playerName: playerState.player.name,
          playerColor: playerState.player.color,
          status: 'correct',
          text: orderIdx === 0 ? 'tebak paling cepat!' : 'berhasil menebak!',
          points,
        });

        this.callbacks.playSfx('correct');
        this.callbacks.sendFeedback(
          {
            type: 'draw:guess_result',
            status: 'correct',
            guess,
            pointsEarned: points,
            message:
              orderIdx === 0
                ? `⚡ MANTAP! Paling cepat! +${points} poin`
                : `🎉 BENAR! +${points} poin`,
          },
          playerId,
        );
        this.callbacks.sendFeedback({ type: 'haptic', pattern: [40, 25, 80] }, playerId);

        if (this.guessedThisTurn.size >= this.totalGuessers && this.allGuessedAt === null) {
          this.allGuessedAt = this.phaseElapsed;
        }

        this.hudDirty = true;
        this.broadcastState();
        return;
      }

      if (result === 'close') {
        // Anti-spoiler: do NOT show the near-exact typo on the shared TV feed
        this.pushFeed({
          playerName: playerState.player.name,
          playerColor: playerState.player.color,
          status: 'close',
          text: '🔥 Hampir benar!',
        });
        this.callbacks.playSfx('pop');
        this.callbacks.sendFeedback(
          {
            type: 'draw:guess_result',
            status: 'close',
            guess,
            message: '🔥 Dikit lagi! Cek ejaan atau coba variasi katanya!',
          },
          playerId,
        );
        this.callbacks.sendFeedback({ type: 'haptic', pattern: [30, 20, 30] }, playerId);
        this.hudDirty = true;
        return;
      }

      this.pushFeed({
        playerName: playerState.player.name,
        playerColor: playerState.player.color,
        status: 'wrong',
        text: guess,
      });
      this.callbacks.sendFeedback(
        {
          type: 'draw:guess_result',
          status: 'wrong',
          guess,
          message: `❌ "${guess}" belum tepat, coba lagi!`,
        },
        playerId,
      );
      this.hudDirty = true;
    }
  }

  update(dt: number): void {
    if (this.phase === 'idle' || this.phase === 'finished') return;

    const clampedDt = Math.min(0.25, Math.max(0, dt));
    this.phaseElapsed += clampedDt;

    // Animate floating reactions independently so HUD/overlay animations never reset
    if (this.reactions.length > 0) {
      for (const r of this.reactions) {
        r.ageSec += clampedDt;
      }
      this.reactions = this.reactions.filter((r) => r.ageSec < r.durationSec);
      this.reactionsDirty = true;
    }

    if (this.phase === 'countdown') {
      const secLeft = this.timeLeftSec;
      if (secLeft !== this.lastBroadcastSecond) {
        this.lastBroadcastSecond = secLeft;
        this.hudDirty = true;
        this.broadcastState();
        if (secLeft > 0) {
          this.callbacks.playSfx('countdown');
        }
      }
      if (this.phaseElapsed >= this.phaseDuration) {
        this.callbacks.playSfx('go');
        this.enterChoosing();
      }
      return;
    }

    if (this.phase === 'choosing') {
      const secLeft = this.timeLeftSec;
      if (secLeft !== this.lastBroadcastSecond) {
        this.lastBroadcastSecond = secLeft;
        this.hudDirty = true;
        this.broadcastState();
        if (secLeft <= 3 && secLeft > 0) {
          this.callbacks.playSfx('tick');
        }
      }
      if (this.phaseElapsed >= this.phaseDuration) {
        const autoChoice = this.wordChoices[0];
        if (autoChoice) {
          this.enterDrawing(autoChoice);
        } else {
          this.enterTurnReveal();
        }
      }
      return;
    }

    if (this.phase === 'drawing') {
      // Check progressive letter hints
      const timeLeftRatio =
        this.phaseDuration > 0 ? (this.phaseDuration - this.phaseElapsed) / this.phaseDuration : 0;
      const thresholds = [0.55, 0.3, 0.15];
      let revealedNew = false;
      for (let i = 0; i < Math.min(thresholds.length, this.hintRevealOrder.length); i += 1) {
        if (timeLeftRatio <= thresholds[i]!) {
          const idx = this.hintRevealOrder[i]!;
          if (!this.revealedIndices.has(idx)) {
            this.revealedIndices.add(idx);
            revealedNew = true;
          }
        }
      }
      if (revealedNew) {
        this.callbacks.playSfx('pop');
        this.hudDirty = true;
        this.broadcastState();
      }

      const secLeft = this.timeLeftSec;
      if (secLeft !== this.lastBroadcastSecond) {
        this.lastBroadcastSecond = secLeft;
        this.hudDirty = true;
        this.broadcastState();
        if (secLeft <= 10 && secLeft > 0) {
          this.callbacks.playSfx('tick');
        }
      }

      const earlyDone =
        this.allGuessedAt !== null &&
        this.phaseElapsed - this.allGuessedAt >= CORET_TIMINGS.earlyRevealDelaySeconds;

      if (earlyDone || this.phaseElapsed >= this.phaseDuration) {
        this.enterTurnReveal();
      }
      return;
    }

    if (this.phase === 'turn_reveal') {
      const secLeft = this.timeLeftSec;
      if (secLeft !== this.lastBroadcastSecond) {
        this.lastBroadcastSecond = secLeft;
        this.hudDirty = true;
        this.broadcastState();
      }
      if (this.phaseElapsed >= this.phaseDuration) {
        this.turnIndex += 1;
        if (this.turnIndex >= this.turnOrder.length) {
          this.finishMatch();
        } else {
          this.enterChoosing();
        }
      }
    }
  }

  private enterCountdown(): void {
    this.phase = 'countdown';
    this.phaseElapsed = 0;
    this.phaseDuration = CORET_TIMINGS.countdownSeconds;
    this.lastBroadcastSecond = -1;
    this.hudDirty = true;
    this.broadcastState();
  }

  private enterChoosing(): void {
    this.phase = 'choosing';
    this.phaseElapsed = 0;
    this.phaseDuration = CORET_TIMINGS.chooseWordSeconds;
    this.lastBroadcastSecond = -1;
    this.activeWord = null;
    this.strokes = [];
    this.feed = [];
    this.guessedThisTurn.clear();
    this.drawerPointsThisTurn = 0;
    this.allGuessedAt = null;
    this.revealedIndices.clear();
    this.hintRevealOrder = [];

    this.wordChoices = this.pickWordChoices(3);
    this.canvasDirty = true;
    this.hudDirty = true;

    const drawerId = this.currentDrawerId;
    if (drawerId) {
      this.callbacks.sendFeedback({ type: 'haptic', pattern: [50, 30, 50] }, drawerId);
    }
    this.broadcastState();
  }

  private enterDrawing(word: WordEntry): void {
    this.phase = 'drawing';
    this.phaseElapsed = 0;
    this.phaseDuration = CORET_SPEEDS[this.speedId].drawSeconds;
    this.lastBroadcastSecond = -1;
    this.activeWord = word;
    this.usedWords.add(word.word.toLowerCase());
    this.revealedIndices.clear();
    this.hintRevealOrder = selectHintRevealOrder(word.word, this.rng);
    this.strokes = [];
    this.feed = [];
    this.guessedThisTurn.clear();
    this.drawerPointsThisTurn = 0;
    this.allGuessedAt = null;

    const drawer = this.currentDrawer;
    if (drawer) {
      drawer.turnsDrawn += 1;
    }

    this.pushFeed({
      playerName: 'Sistem',
      playerColor: '#FFD23F',
      status: 'system',
      text: `${drawer?.player.name ?? 'Pelukis'} mulai menggambar!`,
    });

    this.canvasDirty = true;
    this.hudDirty = true;
    this.callbacks.playSfx('go');
    this.broadcastState();
  }

  private enterTurnReveal(): void {
    this.phase = 'turn_reveal';
    this.phaseElapsed = 0;
    this.phaseDuration = CORET_TIMINGS.revealSeconds;
    this.lastBroadcastSecond = -1;

    const drawer = this.currentDrawer;
    if (this.activeWord && drawer) {
      let fastestMs: number | null = null;
      for (const rec of this.guessedThisTurn.values()) {
        if (fastestMs === null || rec.elapsedMs < fastestMs) {
          fastestMs = rec.elapsedMs;
        }
      }
      this.gallery.push({
        word: this.activeWord.word,
        categoryLabel: CORET_CATEGORIES[this.activeWord.category]?.badge ?? this.activeWord.category,
        drawerName: drawer.player.name,
        drawerAvatar: drawer.player.avatar,
        drawerColor: drawer.player.color,
        strokes: this.strokes.map((s) => ({
          id: s.id,
          color: s.color,
          size: s.size,
          points: s.points.map(([x, y]) => [x, y] as [number, number]),
          ...(s.isEraser ? { isEraser: true } : {}),
        })),
        guessedCount: this.guessedThisTurn.size,
        totalGuessers: this.totalGuessers,
        fastestMs,
      });
    }

    if (this.guessedThisTurn.size > 0) {
      this.callbacks.playSfx('fanfare');
    } else {
      this.callbacks.playSfx('buzz');
    }

    this.hudDirty = true;
    this.broadcastState();
  }

  private finishMatch(): void {
    this.phase = 'finished';
    this.phaseElapsed = 0;
    this.phaseDuration = 0;
    this.hudDirty = true;
    this.callbacks.playSfx('fanfare');
    this.broadcastState();
    this.callbacks.onComplete(this.getResults(), this.getSummary());
  }

  private pickWordChoices(count: number): WordEntry[] {
    const all = rawWords as WordEntry[];
    const poolByCategory =
      this.categoryId === 'campuran'
        ? all
        : all.filter((w) => w.category === this.categoryId);

    let fresh = poolByCategory.filter((w) => !this.usedWords.has(w.word.toLowerCase()));
    if (fresh.length < count) {
      fresh = [...poolByCategory];
    }

    // Try to present a nice mix of difficulties when possible
    const easy = shuffle(
      fresh.filter((w) => w.difficulty === 'mudah'),
      this.rng,
    );
    const medium = shuffle(
      fresh.filter((w) => w.difficulty === 'sedang'),
      this.rng,
    );
    const hard = shuffle(
      fresh.filter((w) => w.difficulty === 'susah'),
      this.rng,
    );

    const picks: WordEntry[] = [];
    if (easy[0]) picks.push(easy[0]);
    if (medium[0]) picks.push(medium[0]);
    if (hard[0]) picks.push(hard[0]);

    const pickedWords = new Set(picks.map((w) => w.word));
    const fallback = shuffle(
      fresh.filter((w) => !pickedWords.has(w.word)),
      this.rng,
    );
    while (picks.length < count && fallback.length > 0) {
      picks.push(fallback.shift()!);
    }

    return picks.slice(0, count);
  }

  private pushFeed(item: Omit<GuessFeedItem, 'id'>): void {
    this.feedCounter += 1;
    this.feed.push({
      id: `f-${this.feedCounter}`,
      ...item,
    });
    if (this.feed.length > MAX_FEED_ITEMS) {
      this.feed = this.feed.slice(this.feed.length - MAX_FEED_ITEMS);
    }
  }

  private spawnReaction(emoji: string, playerName: string): void {
    this.reactionCounter += 1;
    this.reactions.push({
      id: this.reactionCounter,
      emoji,
      playerName,
      xPct: 16 + Math.round(this.rng() * 68),
      ageSec: 0,
      durationSec: 1.8,
    });
    if (this.reactions.length > 10) {
      this.reactions = this.reactions.slice(this.reactions.length - 10);
    }
    this.reactionsDirty = true;
  }

  private broadcastState(): void {
    const drawer = this.currentDrawer;
    const drawerId = this.currentDrawerId;
    const categoryLabel = this.activeWord
      ? CORET_CATEGORIES[this.activeWord.category]?.badge ?? this.activeWord.category
      : CORET_CATEGORIES[this.categoryId].badge;
    const hintText = this.getHintText();

    for (const [pid, pState] of this.players.entries()) {
      const isDrawer = pid === drawerId;
      const guessRec = this.guessedThisTurn.get(pid);
      const pointsEarned =
        this.phase === 'turn_reveal'
          ? isDrawer
            ? this.drawerPointsThisTurn
            : guessRec?.points ?? 0
          : guessRec?.points;

      this.callbacks.sendFeedback(
        {
          type: 'draw:state',
          phase: this.phase === 'idle' ? 'countdown' : this.phase,
          role: isDrawer ? 'drawer' : 'guesser',
          turnIndex: this.turnIndex,
          totalTurns: this.turnOrder.length,
          round: this.currentRound,
          totalRounds: this.totalRounds,
          drawerName: drawer?.player.name ?? 'Pelukis',
          categoryLabel,
          timeLeftSec: this.timeLeftSec,
          durationSec: Math.max(1, Math.round(this.phaseDuration)),
          hintText,
          wordChoices:
            this.phase === 'choosing' && isDrawer
              ? this.wordChoices.map((w) => ({
                  word: w.word,
                  category: CORET_CATEGORIES[w.category]?.badge ?? w.category,
                  difficulty: w.difficulty,
                }))
              : undefined,
          secretWord:
            this.phase === 'drawing' && isDrawer && this.activeWord
              ? this.activeWord.word
              : undefined,
          revealedWord:
            this.phase === 'turn_reveal' && this.activeWord ? this.activeWord.word : undefined,
          guessedCount: this.guessedThisTurn.size,
          totalGuessers: this.totalGuessers,
          hasGuessed: Boolean(guessRec),
          score: pState.score,
          rank: this.getRank(pid),
          pointsEarned,
          instructions:
            this.phase === 'countdown'
              ? '1 orang gambar di HP, pemain lain tebak dari layar TV!'
              : undefined,
        },
        pid,
      );
    }
  }
}
