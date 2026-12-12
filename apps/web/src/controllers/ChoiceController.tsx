import type { HostFeedbackPayload, PlayerPublic } from '@ramean/shared';
import { BlobAvatar } from '../components/BlobAvatar';
import { SettingsToggles } from '../components/TopBar';
import { playSfx, triggerHaptic, unlockAudio } from '../lib/audio';

export interface QuizHudState {
  phase: 'waiting' | 'countdown' | 'question' | 'reveal';
  gameName: string;
  instructions: string;
  countdownSeconds: number;
  questionIndex: number;
  totalQuestions: number;
  durationSec: number;
  timeLeftSec: number;
  answeredCount: number;
  totalPlayers: number;
  lockedChoice: number | null;
  lockedElapsedMs: number | null;
  correctIndex: number | null;
  isCorrect: boolean | null;
  pointsEarned: number;
  score: number;
  streak: number;
  rank: number | null;
}

export const INITIAL_QUIZ_HUD: QuizHudState = {
  phase: 'waiting',
  gameName: 'Kuis Cepat',
  instructions: 'Lihat soal di TV, pencet jawaban paling cepat!',
  countdownSeconds: 3,
  questionIndex: 0,
  totalQuestions: 10,
  durationSec: 15,
  timeLeftSec: 15,
  answeredCount: 0,
  totalPlayers: 0,
  lockedChoice: null,
  lockedElapsedMs: null,
  correctIndex: null,
  isCorrect: null,
  pointsEarned: 0,
  score: 0,
  streak: 0,
  rank: null,
};

export function reduceQuizHud(
  prev: QuizHudState,
  payload: HostFeedbackPayload,
): QuizHudState {
  switch (payload.type) {
    case 'quiz:countdown':
      return {
        ...prev,
        phase: 'countdown',
        gameName: payload.gameName,
        instructions: payload.instructions,
        countdownSeconds: payload.secondsLeft,
        lockedChoice: null,
        lockedElapsedMs: null,
        correctIndex: null,
        isCorrect: null,
      };
    case 'quiz:question': {
      const isNewQuestion =
        prev.phase !== 'question' || prev.questionIndex !== payload.questionIndex;
      return {
        ...prev,
        phase: 'question',
        questionIndex: payload.questionIndex,
        totalQuestions: payload.totalQuestions,
        durationSec: payload.durationSec,
        timeLeftSec: payload.timeLeftSec,
        answeredCount: payload.answeredCount,
        totalPlayers: payload.totalPlayers,
        lockedChoice: isNewQuestion
          ? payload.lockedChoice
          : prev.lockedChoice ?? payload.lockedChoice,
        lockedElapsedMs: isNewQuestion ? null : prev.lockedElapsedMs,
        correctIndex: null,
        isCorrect: null,
        score: payload.score,
        streak: payload.streak,
      };
    }
    case 'quiz:locked':
      return {
        ...prev,
        lockedChoice: payload.choiceIndex,
        lockedElapsedMs: payload.elapsedMs,
        answeredCount: payload.answeredCount,
        totalPlayers: payload.totalPlayers,
      };
    case 'quiz:reveal':
      return {
        ...prev,
        phase: 'reveal',
        questionIndex: payload.questionIndex,
        totalQuestions: payload.totalQuestions,
        correctIndex: payload.correctIndex,
        lockedChoice: payload.yourChoice,
        isCorrect: payload.isCorrect,
        pointsEarned: payload.pointsEarned,
        score: payload.totalScore,
        streak: payload.streak,
        rank: payload.rank,
      };
    default:
      return prev;
  }
}

const CHOICE_META = [
  { label: 'A', symbol: '▲', bg: 'bg-coral', text: 'text-ink', colorName: 'MERAH' },
  { label: 'B', symbol: '●', bg: 'bg-sky', text: 'text-ink', colorName: 'BIRU' },
  { label: 'C', symbol: '■', bg: 'bg-yellow', text: 'text-ink', colorName: 'KUNING' },
  { label: 'D', symbol: '★', bg: 'bg-mint', text: 'text-ink', colorName: 'HIJAU' },
] as const;

interface ChoiceControllerProps {
  roomCode: string;
  player: PlayerPublic;
  hud: QuizHudState;
  pingMs: number | null;
  onSelectChoice: (choiceIndex: number) => void;
}

export function ChoiceController({
  roomCode,
  player,
  hud,
  pingMs,
  onSelectChoice,
}: ChoiceControllerProps) {
  const canTap = hud.phase === 'question' && hud.lockedChoice === null && hud.timeLeftSec > 0;
  const timerPct =
    hud.durationSec > 0 ? Math.max(0, Math.min(100, (hud.timeLeftSec / hud.durationSec) * 100)) : 0;

  const handlePress = (index: number) => {
    if (!canTap) return;
    unlockAudio();
    playSfx('pop');
    triggerHaptic(35);
    onSelectChoice(index);
  };

  return (
    <div className="controller-lock bg-cream flex flex-col pt-safe pb-safe pl-safe pr-safe">
      {/* Compact Header */}
      <header className="px-4 pt-3 pb-2 land:pt-1.5 land:pb-1 land:px-3 flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2 bg-white border-[2.5px] border-ink rounded-full px-3 py-1 shadow-brutal-xs min-w-0">
          <div
            className="w-8 h-8 rounded-full border-[2px] border-ink flex items-center justify-center shrink-0"
            style={{ backgroundColor: player.color }}
          >
            <BlobAvatar avatar={player.avatar} size={26} />
          </div>
          <div className="min-w-0">
            <div className="font-extrabold text-sm leading-none truncate">{player.name}</div>
            <div className="text-xs font-extrabold text-coral leading-tight">
              ⭐ {hud.score.toLocaleString('id-ID')}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {pingMs !== null && (
            <span className="hidden xs:inline-flex items-center px-2 py-1 rounded-full bg-cream-high border-[2px] border-ink text-[11px] font-extrabold">
              {pingMs}ms
            </span>
          )}
          <SettingsToggles compact showLandscape />
        </div>
      </header>

      {/* Main Controller Body */}
      <main className="flex-1 flex flex-col justify-between px-4 pb-4 land:px-3 land:pb-2 gap-3 land:gap-1.5 min-h-0">
        {/* Progress & Status Row (side-by-side in landscape!) */}
        <div className="flex flex-col land:flex-row land:items-stretch gap-2 shrink-0">
          {/* Progress & Timer */}
          <div className="space-y-2 land:space-y-1 shrink-0 land:flex-1">
            <div className="flex items-center justify-between gap-2">
              <span className="brutal-pill bg-coral text-white px-3.5 py-1 land:py-0.5 text-sm land:text-xs font-display tracking-wider">
                {hud.phase === 'countdown' || hud.phase === 'waiting'
                  ? hud.gameName.toUpperCase()
                  : `SOAL ${hud.questionIndex + 1} / ${hud.totalQuestions}`}
              </span>

              <span className="brutal-pill bg-white text-ink px-3 py-1 land:py-0.5 text-xs">
                ROOM: <strong className="font-display text-sm text-coral">{roomCode}</strong>
              </span>
            </div>

            {hud.phase === 'question' && (
              <div className="bg-white border-[3px] border-ink rounded-2xl p-2.5 land:py-1.5 land:px-2.5 shadow-brutal-sm">
                <div className="flex items-center justify-between text-xs font-extrabold mb-1 px-0.5">
                  <span className={hud.timeLeftSec <= 5 ? 'text-coral' : 'text-ink'}>
                    ⏱ {Math.ceil(hud.timeLeftSec)}d tersisa
                  </span>
                  <span className="text-muted">
                    {hud.answeredCount}/{hud.totalPlayers} sudah jawab
                  </span>
                </div>
                <div className="w-full h-3.5 land:h-2.5 bg-cream-high border-[2px] border-ink rounded-full overflow-hidden">
                  <div
                    className={`h-full transition-all duration-200 ${
                      hud.timeLeftSec <= 5 ? 'bg-coral' : 'bg-mint'
                    }`}
                    style={{ width: `${timerPct}%` }}
                  />
                </div>
              </div>
            )}
          </div>

          {/* Dynamic Status Card */}
          <div className="shrink-0 land:flex-1 land:flex land:flex-col land:justify-center">
            {hud.phase === 'waiting' && (
              <div className="bg-yellow border-[3px] border-ink rounded-2xl p-4 land:py-2 land:px-3 shadow-brutal text-center">
                <div className="font-display text-2xl land:text-lg text-ink">Siap-siap ya!</div>
                <p className="text-sm land:text-xs font-extrabold text-ink/80 mt-1 land:mt-0">{hud.instructions}</p>
              </div>
            )}

            {hud.phase === 'countdown' && (
              <div className="bg-yellow border-[3px] border-ink rounded-2xl p-4 land:py-2 land:px-3 shadow-brutal text-center land:flex land:items-center land:justify-center land:gap-3">
                <div className="text-xs font-extrabold uppercase tracking-wider text-ink/80">
                  {hud.gameName} dimulai dalam
                </div>
                <div className="font-display text-6xl land:text-3xl text-coral leading-none my-1 land:my-0">
                  {hud.countdownSeconds}
                </div>
                <p className="text-sm land:text-xs font-extrabold text-ink">{hud.instructions}</p>
              </div>
            )}

            {hud.phase === 'question' && hud.lockedChoice === null && (
              <div className="bg-yellow border-[3px] border-ink rounded-2xl px-4 py-3 land:py-2 land:px-3 shadow-brutal flex items-center gap-3">
                <span className="text-2xl land:text-xl shrink-0">👀</span>
                <div className="min-w-0">
                  <div className="font-display text-lg land:text-base text-ink leading-tight">
                    Lihat soal di layar TV!
                  </div>
                  <p className="text-xs font-extrabold text-ink/80 leading-tight truncate">
                    Pencet warna &amp; simbol jawaban paling cepat!
                  </p>
                </div>
              </div>
            )}

            {hud.phase === 'question' && hud.lockedChoice !== null && (
              <div className="bg-white border-[3px] border-ink rounded-2xl px-4 py-3 land:py-2 land:px-3 shadow-brutal flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-8 h-8 rounded-full bg-mint border-[2px] border-ink flex items-center justify-center font-black shrink-0">
                    ✓
                  </div>
                  <div className="min-w-0">
                    <div className="font-extrabold text-sm text-ink truncate">
                      Jawaban terkunci: {CHOICE_META[hud.lockedChoice]?.label}{' '}
                      {CHOICE_META[hud.lockedChoice]?.symbol}
                    </div>
                    <div className="text-xs font-bold text-muted">
                      Nunggu temen lain... ({hud.answeredCount}/{hud.totalPlayers})
                    </div>
                  </div>
                </div>
                {hud.lockedElapsedMs !== null && (
                  <span className="brutal-pill bg-yellow px-2.5 py-0.5 text-xs shrink-0">
                    ⚡ {(hud.lockedElapsedMs / 1000).toFixed(2)}d
                  </span>
                )}
              </div>
            )}

            {hud.phase === 'reveal' && (
              <div
                className={`border-[3px] border-ink rounded-2xl px-4 py-3 land:py-2 land:px-3 shadow-brutal flex items-center justify-between gap-2 ${
                  hud.isCorrect ? 'bg-mint text-ink' : 'bg-[#FFDAD6] text-[#93000A]'
                }`}
              >
                <div>
                  <div className="font-display text-2xl land:text-lg leading-tight">
                    {hud.isCorrect
                      ? `🎉 BENAR! +${hud.pointsEarned}`
                      : hud.lockedChoice === null
                        ? '⏰ Waktu Habis!'
                        : '😅 Kurang Tepat!'}
                  </div>
                  <div className="text-xs font-extrabold mt-0.5">
                    Jawaban benar:{' '}
                    {hud.correctIndex !== null
                      ? `${CHOICE_META[hud.correctIndex]?.label} ${CHOICE_META[hud.correctIndex]?.symbol}`
                      : '-'}
                    {hud.rank ? ` · Peringkat #${hud.rank}` : ''}
                  </div>
                </div>
                {hud.streak >= 2 && (
                  <span className="brutal-pill bg-coral text-white px-2.5 py-1 text-xs shrink-0">
                    🔥 {hud.streak}x
                  </span>
                )}
              </div>
            )}
          </div>
        </div>

        {/* 2x2 Giant Tactile Answer Buttons (min 48px+, thumb-first) */}
        <div className="grid grid-cols-2 gap-3.5 land:gap-2.5 flex-1 min-h-[250px] land:min-h-0 control-surface">
          {CHOICE_META.map((opt, idx) => {
            const isChosen = hud.lockedChoice === idx;
            const isCorrectBtn = hud.phase === 'reveal' && hud.correctIndex === idx;
            const isWrongChosen =
              hud.phase === 'reveal' && isChosen && hud.correctIndex !== idx;
            const dimmed =
              (hud.phase === 'question' && hud.lockedChoice !== null && !isChosen) ||
              (hud.phase === 'reveal' && !isCorrectBtn && !isChosen) ||
              hud.phase === 'countdown' ||
              hud.phase === 'waiting';

            return (
              <button
                key={opt.label}
                type="button"
                disabled={!canTap}
                onPointerDown={(e) => {
                  e.preventDefault();
                  handlePress(idx);
                }}
                aria-label={`Pilihan ${opt.label} ${opt.colorName}`}
                className={`control-surface relative flex flex-col land:flex-row items-center justify-between p-3.5 land:px-4 land:py-2 min-h-[116px] land:min-h-[72px] rounded-[22px] land:rounded-2xl border-[3.5px] border-ink shadow-brutal transition-transform ${
                  opt.bg
                } ${opt.text} ${
                  canTap
                    ? 'active:translate-x-[4px] active:translate-y-[4px] active:shadow-none cursor-pointer'
                    : 'cursor-default'
                } ${isChosen ? 'ring-4 ring-ink scale-[0.98]' : ''} ${
                  isCorrectBtn ? 'ring-4 ring-white scale-[1.02]' : ''
                } ${dimmed ? 'opacity-45' : ''}`}
              >
                <div className="w-full land:w-auto flex items-center justify-between gap-1.5">
                  <span className="font-display text-xl bg-white text-ink px-3 py-0.5 rounded-lg border-[2px] border-ink shadow-brutal-xs">
                    {opt.label}
                  </span>
                  {isCorrectBtn && (
                    <span className="bg-white text-ink border-[2px] border-ink rounded-full px-2 py-0.5 text-xs font-black">
                      ✓ BENAR
                    </span>
                  )}
                  {isWrongChosen && (
                    <span className="bg-white text-[#93000A] border-[2px] border-ink rounded-full px-2 py-0.5 text-xs font-black">
                      ✕
                    </span>
                  )}
                  {hud.phase === 'question' && isChosen && (
                    <span className="bg-white text-ink border-[2px] border-ink rounded-full px-2 py-0.5 text-xs font-black">
                      TERKUNCI
                    </span>
                  )}
                </div>

                <span
                  className="text-5xl sm:text-6xl land:text-4xl leading-none my-auto drop-shadow-[2px_2px_0px_#111111]"
                  aria-hidden="true"
                >
                  {opt.symbol}
                </span>

                <span className="text-xs font-black tracking-widest uppercase opacity-90">
                  {opt.colorName}
                </span>
              </button>
            );
          })}
        </div>
      </main>
    </div>
  );
}
