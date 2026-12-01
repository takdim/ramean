import type {
  GameHostHooks,
  GameMeta,
  GameModule,
  GameResult,
  PlayerInputData,
  PlayerPublic,
} from '@ramean/shared';
import rawQuestions from './questions.json';
import { calculateQuizPoints } from './scoring';

export interface QuizQuestion {
  id: string;
  category: string;
  question: string;
  options: [string, string, string, string];
  correctIndex: number;
}

const QUESTIONS_PER_MATCH = 10;
const COUNTDOWN_SECONDS = 3;
const QUESTION_DURATION_SECONDS = 15;
const REVEAL_DURATION_SECONDS = 4;
const EARLY_REVEAL_DELAY_SECONDS = 0.55;

const CHOICE_STYLES = [
  { label: 'A', symbol: '▲', bg: '#FF6B4A', text: '#FFFFFF' },
  { label: 'B', symbol: '●', bg: '#4CC9F0', text: '#111111' },
  { label: 'C', symbol: '■', bg: '#FFD23F', text: '#111111' },
  { label: 'D', symbol: '★', bg: '#2EC4B6', text: '#111111' },
] as const;

type Phase = 'idle' | 'countdown' | 'question' | 'reveal' | 'finished';

interface PlayerScoreState {
  player: PlayerPublic;
  score: number;
  streak: number;
  correctCount: number;
}

interface AnswerRecord {
  choiceIndex: number;
  elapsedMs: number;
  pointsEarned: number;
  isCorrect: boolean;
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function pickRandomQuestions(bank: QuizQuestion[], count: number): QuizQuestion[] {
  const copy = [...bank];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j]!, copy[i]!];
  }
  return copy.slice(0, Math.min(count, copy.length));
}

export class KuisCepatGame implements GameModule<HTMLElement> {
  readonly meta: GameMeta = {
    id: 'kuis-cepat',
    name: 'Kuis Cepat',
    tagline: 'Cepat tepat 10 soal pengetahuan umum!',
    description:
      'Soal tampil di TV, 4 tombol warna & simbol di HP. Makin cepat jawab benar, makin besar poinnya!',
    minPlayers: 2,
    maxPlayers: 8,
    estimatedSeconds: 180,
    controllerType: 'choice',
    badge: '🧠 Adu Otak',
    accentColor: '#FFD23F',
  };

  private container: HTMLElement | null = null;
  private hooks: GameHostHooks | null = null;

  private phase: Phase = 'idle';
  private phaseElapsed = 0;
  private lastBroadcastSecond = -1;
  private dirty = true;

  private players = new Map<string, PlayerScoreState>();
  private questions: QuizQuestion[] = [];
  private questionIndex = 0;
  private currentAnswers = new Map<string, AnswerRecord>();
  private allAnsweredAt: number | null = null;
  private finalResults: GameResult[] = [];

  mount(container: HTMLElement, hooks: GameHostHooks): void {
    this.container = container;
    this.hooks = hooks;
    this.dirty = true;
  }

  start(players: PlayerPublic[]): void {
    this.players.clear();
    for (const player of players) {
      this.players.set(player.id, {
        player,
        score: 0,
        streak: 0,
        correctCount: 0,
      });
    }

    this.questions = pickRandomQuestions(
      rawQuestions as QuizQuestion[],
      QUESTIONS_PER_MATCH,
    );
    this.questionIndex = 0;
    this.currentAnswers.clear();
    this.allAnsweredAt = null;
    this.finalResults = [];

    this.enterCountdown();
  }

  onInput(playerId: string, data: PlayerInputData): void {
    if (this.phase !== 'question') return;
    if (data.type !== 'choice') return;
    if (!this.players.has(playerId)) return;
    if (this.currentAnswers.has(playerId)) return;

    const choiceIndex = data.choiceIndex;
    if (!Number.isInteger(choiceIndex) || choiceIndex < 0 || choiceIndex > 3) return;

    const question = this.questions[this.questionIndex];
    if (!question) return;

    const elapsedMs = Math.round(this.phaseElapsed * 1000);
    const isCorrect = choiceIndex === question.correctIndex;
    const pointsEarned = calculateQuizPoints(
      isCorrect,
      elapsedMs,
      QUESTION_DURATION_SECONDS * 1000,
    );

    this.currentAnswers.set(playerId, {
      choiceIndex,
      elapsedMs,
      pointsEarned,
      isCorrect,
    });

    this.hooks?.playSfx('pop');
    this.hooks?.sendFeedback(
      {
        type: 'quiz:locked',
        questionIndex: this.questionIndex,
        choiceIndex,
        elapsedMs,
        answeredCount: this.currentAnswers.size,
        totalPlayers: this.players.size,
      },
      playerId,
    );

    // Update answered count on other players' phones
    this.broadcastQuestionState();

    // If everyone has answered, accelerate reveal
    if (this.currentAnswers.size >= this.players.size && this.allAnsweredAt === null) {
      this.allAnsweredAt = this.phaseElapsed;
    }

    this.dirty = true;
  }

  update(dt: number): void {
    if (this.phase === 'idle' || this.phase === 'finished') return;

    this.phaseElapsed += dt;

    if (this.phase === 'countdown') {
      const remaining = Math.ceil(COUNTDOWN_SECONDS - this.phaseElapsed);
      if (remaining > 0 && remaining !== this.lastBroadcastSecond) {
        this.lastBroadcastSecond = remaining;
        this.hooks?.playSfx('countdown');
        this.hooks?.sendFeedback({
          type: 'quiz:countdown',
          secondsLeft: remaining,
          gameName: this.meta.name,
          instructions: 'Baca soal di TV, pencet jawaban paling cepat di HP kamu!',
        });
        this.dirty = true;
      }

      if (this.phaseElapsed >= COUNTDOWN_SECONDS) {
        this.hooks?.playSfx('go');
        this.enterQuestion(0);
      }
      return;
    }

    if (this.phase === 'question') {
      const remainingFloat = Math.max(0, QUESTION_DURATION_SECONDS - this.phaseElapsed);
      const remainingWhole = Math.ceil(remainingFloat);

      if (remainingWhole !== this.lastBroadcastSecond && remainingWhole > 0) {
        this.lastBroadcastSecond = remainingWhole;
        if (remainingWhole <= 5) {
          this.hooks?.playSfx('tick');
        }
        this.broadcastQuestionState();
        this.dirty = true;
      }

      const everyoneDone =
        this.allAnsweredAt !== null &&
        this.phaseElapsed - this.allAnsweredAt >= EARLY_REVEAL_DELAY_SECONDS;

      if (this.phaseElapsed >= QUESTION_DURATION_SECONDS || everyoneDone) {
        this.enterReveal();
      }
      return;
    }

    if (this.phase === 'reveal') {
      if (this.phaseElapsed >= REVEAL_DURATION_SECONDS) {
        if (this.questionIndex + 1 < this.questions.length) {
          this.enterQuestion(this.questionIndex + 1);
        } else {
          this.finishMatch();
        }
      }
    }
  }

  render(): void {
    if (!this.container) return;

    // Smoothly update timer bar width without rebuilding DOM every frame
    if (this.phase === 'question' && !this.dirty) {
      const bar = this.container.querySelector<HTMLElement>('[data-quiz-timer-bar]');
      if (bar) {
        const pct = Math.max(
          0,
          Math.min(100, ((QUESTION_DURATION_SECONDS - this.phaseElapsed) / QUESTION_DURATION_SECONDS) * 100),
        );
        bar.style.width = `${pct.toFixed(1)}%`;
      }
      return;
    }

    if (!this.dirty) return;
    this.dirty = false;

    if (this.phase === 'countdown') {
      this.renderCountdown();
    } else if (this.phase === 'question') {
      this.renderQuestion();
    } else if (this.phase === 'reveal') {
      this.renderReveal();
    }
  }

  end(): void {
    this.phase = 'idle';
    if (this.container) {
      this.container.innerHTML = '';
    }
  }

  getResults(): GameResult[] {
    if (this.finalResults.length > 0) {
      return this.finalResults;
    }
    return this.computeStandings();
  }

  private enterCountdown(): void {
    this.phase = 'countdown';
    this.phaseElapsed = 0;
    this.lastBroadcastSecond = COUNTDOWN_SECONDS;
    this.dirty = true;

    this.hooks?.playSfx('countdown');
    this.hooks?.sendFeedback({
      type: 'quiz:countdown',
      secondsLeft: COUNTDOWN_SECONDS,
      gameName: this.meta.name,
      instructions: 'Baca soal di TV, pencet jawaban paling cepat di HP kamu!',
    });
  }

  private enterQuestion(index: number): void {
    this.questionIndex = index;
    this.phase = 'question';
    this.phaseElapsed = 0;
    this.lastBroadcastSecond = QUESTION_DURATION_SECONDS;
    this.currentAnswers.clear();
    this.allAnsweredAt = null;
    this.dirty = true;

    this.broadcastQuestionState();
  }

  private broadcastQuestionState(): void {
    if (!this.hooks) return;
    const timeLeftSec = Math.max(0, QUESTION_DURATION_SECONDS - this.phaseElapsed);

    for (const [playerId, state] of this.players.entries()) {
      const answer = this.currentAnswers.get(playerId);
      this.hooks.sendFeedback(
        {
          type: 'quiz:question',
          questionIndex: this.questionIndex,
          totalQuestions: this.questions.length,
          durationSec: QUESTION_DURATION_SECONDS,
          timeLeftSec,
          answeredCount: this.currentAnswers.size,
          totalPlayers: this.players.size,
          lockedChoice: answer ? answer.choiceIndex : null,
          score: state.score,
          streak: state.streak,
        },
        playerId,
      );
    }
  }

  private enterReveal(): void {
    this.phase = 'reveal';
    this.phaseElapsed = 0;
    this.dirty = true;

    const question = this.questions[this.questionIndex];
    if (!question) return;

    let anyCorrect = false;
    for (const [playerId, state] of this.players.entries()) {
      const answer = this.currentAnswers.get(playerId);
      if (answer?.isCorrect) {
        state.score += answer.pointsEarned;
        state.streak += 1;
        state.correctCount += 1;
        anyCorrect = true;
      } else {
        state.streak = 0;
      }
    }

    const standings = this.computeStandings();
    const rankByPlayer = new Map(standings.map((r) => [r.playerId, r.rank]));

    for (const [playerId, state] of this.players.entries()) {
      const answer = this.currentAnswers.get(playerId);
      this.hooks?.sendFeedback(
        {
          type: 'quiz:reveal',
          questionIndex: this.questionIndex,
          totalQuestions: this.questions.length,
          correctIndex: question.correctIndex,
          yourChoice: answer ? answer.choiceIndex : null,
          isCorrect: Boolean(answer?.isCorrect),
          pointsEarned: answer?.pointsEarned ?? 0,
          totalScore: state.score,
          streak: state.streak,
          rank: rankByPlayer.get(playerId) ?? standings.length,
        },
        playerId,
      );
    }

    this.hooks?.playSfx(anyCorrect ? 'correct' : 'wrong');
  }

  private finishMatch(): void {
    this.phase = 'finished';
    this.finalResults = this.computeStandings();

    for (const result of this.finalResults) {
      this.hooks?.sendFeedback(
        {
          type: 'quiz:finished',
          rank: result.rank,
          totalPlayers: this.finalResults.length,
          score: result.score,
          correctCount: result.correctCount ?? 0,
          totalQuestions: this.questions.length,
        },
        result.playerId,
      );
    }

    this.hooks?.onGameComplete(this.finalResults);
  }

  private computeStandings(): GameResult[] {
    const entries = Array.from(this.players.values()).sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score;
      if (b.correctCount !== a.correctCount) return b.correctCount - a.correctCount;
      return a.player.name.localeCompare(b.player.name);
    });

    return entries.map((entry, idx) => ({
      playerId: entry.player.id,
      name: entry.player.name,
      avatar: entry.player.avatar,
      color: entry.player.color,
      score: entry.score,
      rank: idx + 1,
      correctCount: entry.correctCount,
      totalQuestions: this.questions.length,
    }));
  }

  private renderCountdown(): void {
    if (!this.container) return;
    const secs = Math.max(1, Math.ceil(COUNTDOWN_SECONDS - this.phaseElapsed));
    this.container.innerHTML = `
      <div class="flex-1 flex items-center justify-center py-6">
        <div class="bg-white border-[4px] border-ink rounded-[32px] shadow-brutal-xl p-8 sm:p-12 max-w-2xl w-full text-center space-y-6">
          <div class="inline-flex items-center gap-2 bg-yellow border-[3px] border-ink rounded-full px-5 py-1.5 shadow-brutal-sm font-extrabold text-base">
            🧠 ${escapeHtml(this.meta.name.toUpperCase())} · ${this.questions.length} SOAL
          </div>
          <h1 class="font-display text-5xl sm:text-6xl text-ink">Siap-siap Pegang HP!</h1>
          <p class="text-xl sm:text-2xl font-extrabold text-muted leading-snug">
            Soal muncul di layar ini. Pencet tombol <strong>A, B, C, atau D</strong> di HP kamu secepat mungkin — makin cepat benar, makin gede poinnya!
          </p>
          <div class="w-36 h-36 mx-auto rounded-full bg-coral text-white border-[4px] border-ink shadow-brutal-lg flex items-center justify-center font-display text-8xl">
            ${secs}
          </div>
        </div>
      </div>
    `;
  }

  private renderQuestion(): void {
    if (!this.container) return;
    const question = this.questions[this.questionIndex];
    if (!question) return;

    const secsLeft = Math.max(0, Math.ceil(QUESTION_DURATION_SECONDS - this.phaseElapsed));
    const pct = Math.max(
      0,
      Math.min(100, ((QUESTION_DURATION_SECONDS - this.phaseElapsed) / QUESTION_DURATION_SECONDS) * 100),
    );
    const urgent = secsLeft <= 5;

    const optionsHtml = question.options
      .map((opt, idx) => {
        const style = CHOICE_STYLES[idx]!;
        return `
          <div class="border-[4px] border-ink rounded-[24px] p-5 sm:p-6 shadow-brutal-lg flex items-center gap-4" style="background-color: ${style.bg}; color: ${style.text};">
            <div class="w-16 h-16 rounded-2xl bg-white text-ink border-[3px] border-ink shadow-brutal-xs flex flex-col items-center justify-center shrink-0">
              <span class="font-display text-2xl leading-none">${style.label}</span>
              <span class="text-lg leading-none">${style.symbol}</span>
            </div>
            <div class="font-display text-2xl sm:text-3xl lg:text-4xl leading-snug break-words">
              ${escapeHtml(opt)}
            </div>
          </div>
        `;
      })
      .join('');

    const playerChipsHtml = Array.from(this.players.values())
      .map(({ player }) => {
        const answered = this.currentAnswers.has(player.id);
        return `
          <div class="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full border-[2.5px] border-ink shadow-brutal-xs font-extrabold text-sm sm:text-base ${
            answered ? 'bg-mint text-ink' : 'bg-white text-muted'
          }">
            <span class="w-3 h-3 rounded-full border border-ink" style="background-color: ${player.color};"></span>
            <span>${escapeHtml(player.name)}</span>
            <span>${answered ? '✓' : '…'}</span>
          </div>
        `;
      })
      .join('');

    this.container.innerHTML = `
      <div class="flex-1 flex flex-col justify-between gap-5 py-2">
        <!-- Top Status & Timer -->
        <div class="bg-white border-[4px] border-ink rounded-[24px] p-4 sm:p-5 shadow-brutal-lg space-y-3">
          <div class="flex flex-wrap items-center justify-between gap-3">
            <div class="flex items-center gap-2.5">
              <span class="brutal-pill bg-coral text-white px-4 py-1 font-display text-xl">
                SOAL ${this.questionIndex + 1} / ${this.questions.length}
              </span>
              <span class="brutal-pill bg-yellow text-ink px-4 py-1 text-sm sm:text-base uppercase">
                ${escapeHtml(question.category)}
              </span>
            </div>
            <div class="flex items-center gap-4">
              <span class="font-extrabold text-base sm:text-lg text-muted">
                ${this.currentAnswers.size}/${this.players.size} sudah jawab
              </span>
              <span class="font-display text-3xl sm:text-4xl px-4 py-1 rounded-2xl border-[3px] border-ink shadow-brutal-xs ${
                urgent ? 'bg-coral text-white' : 'bg-cream text-ink'
              }">
                ⏱ ${secsLeft}d
              </span>
            </div>
          </div>
          <div class="w-full h-5 bg-cream-high border-[3px] border-ink rounded-full overflow-hidden">
            <div
              data-quiz-timer-bar
              class="h-full ${urgent ? 'bg-coral' : 'bg-mint'}"
              style="width: ${pct.toFixed(1)}%;"
            ></div>
          </div>
        </div>

        <!-- Question Card -->
        <div class="bg-white border-[4px] border-ink rounded-[28px] p-6 sm:p-8 shadow-brutal-xl text-center">
          <h1 class="font-display text-3xl sm:text-4xl lg:text-5xl text-ink leading-tight">
            ${escapeHtml(question.question)}
          </h1>
        </div>

        <!-- 2x2 Options Grid -->
        <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
          ${optionsHtml}
        </div>

        <!-- Players Status Row -->
        <div class="flex flex-wrap items-center justify-center gap-2.5 pt-1">
          ${playerChipsHtml}
        </div>
      </div>
    `;
  }

  private renderReveal(): void {
    if (!this.container) return;
    const question = this.questions[this.questionIndex];
    if (!question) return;

    const counts = [0, 0, 0, 0];
    let fastestWinner: { name: string; elapsedMs: number; points: number } | null = null;

    for (const [playerId, record] of this.currentAnswers.entries()) {
      counts[record.choiceIndex] = (counts[record.choiceIndex] ?? 0) + 1;
      if (record.isCorrect) {
        const name = this.players.get(playerId)?.player.name ?? 'Pemain';
        if (!fastestWinner || record.elapsedMs < fastestWinner.elapsedMs) {
          fastestWinner = { name, elapsedMs: record.elapsedMs, points: record.pointsEarned };
        }
      }
    }

    const optionsHtml = question.options
      .map((opt, idx) => {
        const style = CHOICE_STYLES[idx]!;
        const isCorrect = idx === question.correctIndex;
        const pickCount = counts[idx] ?? 0;

        return `
          <div
            class="border-[4px] border-ink rounded-[24px] p-5 flex items-center justify-between gap-4 ${
              isCorrect ? 'shadow-brutal-xl ring-4 ring-ink scale-[1.01]' : 'opacity-45 shadow-brutal-xs'
            }"
            style="background-color: ${style.bg}; color: ${style.text};"
          >
            <div class="flex items-center gap-4 min-w-0">
              <div class="w-14 h-14 rounded-2xl bg-white text-ink border-[3px] border-ink flex flex-col items-center justify-center shrink-0">
                <span class="font-display text-xl leading-none">${style.label}</span>
                <span class="text-base leading-none">${style.symbol}</span>
              </div>
              <div class="font-display text-2xl sm:text-3xl leading-snug break-words">
                ${escapeHtml(opt)}
              </div>
            </div>
            <div class="flex items-center gap-2 shrink-0">
              ${
                isCorrect
                  ? '<span class="bg-white text-ink border-[2.5px] border-ink rounded-full px-3 py-1 font-black text-sm">✓ BENAR</span>'
                  : ''
              }
              <span class="bg-white/95 text-ink border-[2px] border-ink rounded-full px-3 py-1 font-extrabold text-sm">
                ${pickCount} pilih
              </span>
            </div>
          </div>
        `;
      })
      .join('');

    const topStandings = this.computeStandings().slice(0, 4);
    const standingsHtml = topStandings
      .map(
        (item) => `
          <div class="bg-cream border-[2.5px] border-ink rounded-2xl px-4 py-2.5 shadow-brutal-xs flex items-center justify-between gap-3">
            <div class="flex items-center gap-2.5 min-w-0">
              <span class="font-display text-2xl text-coral">#${item.rank}</span>
              <span class="w-4 h-4 rounded-full border-[2px] border-ink shrink-0" style="background-color: ${item.color};"></span>
              <span class="font-extrabold text-lg text-ink truncate">${escapeHtml(item.name)}</span>
            </div>
            <span class="font-display text-2xl text-ink shrink-0">${item.score.toLocaleString('id-ID')}</span>
          </div>
        `,
      )
      .join('');

    const nextText =
      this.questionIndex + 1 < this.questions.length
        ? `Soal berikutnya (${this.questionIndex + 2}/${this.questions.length}) sebentar lagi...`
        : 'Menghitung podium juara...';

    this.container.innerHTML = `
      <div class="flex-1 flex flex-col justify-between gap-5 py-2">
        <div class="bg-white border-[4px] border-ink rounded-[24px] p-5 shadow-brutal-lg flex flex-wrap items-center justify-between gap-3">
          <div>
            <span class="brutal-pill bg-mint text-ink px-3.5 py-0.5 text-sm">
              ✓ JAWABAN SOAL ${this.questionIndex + 1} / ${this.questions.length}
            </span>
            <h1 class="font-display text-2xl sm:text-3xl text-ink mt-1.5">
              ${escapeHtml(question.question)}
            </h1>
          </div>
          <div class="text-right">
            ${
              fastestWinner
                ? `<div class="brutal-pill bg-yellow text-ink px-4 py-1.5 text-sm sm:text-base">
                     ⚡ Tercepat: <strong>${escapeHtml(fastestWinner.name)}</strong> (+${fastestWinner.points} · ${(fastestWinner.elapsedMs / 1000).toFixed(2)}d)
                   </div>`
                : `<div class="brutal-pill bg-[#FFDAD6] text-[#93000A] px-4 py-1.5 text-sm sm:text-base">
                     😅 Belum ada yang benar di soal ini!
                   </div>`
            }
          </div>
        </div>

        <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
          ${optionsHtml}
        </div>

        <div class="bg-white border-[4px] border-ink rounded-[24px] p-5 shadow-brutal-lg space-y-3">
          <div class="flex items-center justify-between">
            <h2 class="font-display text-2xl text-ink">🏆 Klasemen Sementara</h2>
            <span class="text-sm font-extrabold text-muted">${nextText}</span>
          </div>
          <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            ${standingsHtml}
          </div>
        </div>
      </div>
    `;
  }
}

const kuisCepat = new KuisCepatGame();
export default kuisCepat;
