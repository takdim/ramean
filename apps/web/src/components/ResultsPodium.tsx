import type { GameResult } from '@ramean/shared';
import { BlobAvatar } from './BlobAvatar';

interface ResultsPodiumProps {
  gameName: string;
  results: GameResult[];
  onPlayAgain: () => void;
  onChangeGame: () => void;
}

const MEDAL_STYLES = [
  { bg: 'bg-yellow', label: '🥇 JUARA 1', height: 'min-h-[210px]' },
  { bg: 'bg-sky', label: '🥈 JUARA 2', height: 'min-h-[175px]' },
  { bg: 'bg-coral text-white', label: '🥉 JUARA 3', height: 'min-h-[155px]' },
];

export function ResultsPodium({
  gameName,
  results,
  onPlayAgain,
  onChangeGame,
}: ResultsPodiumProps) {
  const sorted = [...results].sort((a, b) => a.rank - b.rank || b.score - a.score);
  const topThree = sorted.slice(0, 3);
  const rest = sorted.slice(3);

  // Visual podium order: 2nd, 1st, 3rd (when >= 2 players)
  const podiumOrder =
    topThree.length >= 2
      ? [topThree[1], topThree[0], topThree[2]].filter(Boolean) as GameResult[]
      : topThree;

  return (
    <div className="max-w-5xl mx-auto w-full px-4 py-6 flex flex-col gap-6">
      {/* Banner */}
      <div className="text-center space-y-2">
        <span className="brutal-pill bg-yellow text-ink px-4 py-1 text-sm rotate-[-1deg]">
          🏆 HASIL AKHIR · {gameName.toUpperCase()}
        </span>
        <h1 className="font-display text-4xl sm:text-6xl text-ink">
          {sorted[0] ? `${sorted[0].name} Juaranya!` : 'Permainan Selesai!'}
        </h1>
        <p className="font-bold text-muted text-lg">
          Mantap semuanya! Mau tanding ulang atau ganti game lain?
        </p>
      </div>

      {/* Top 3 Podium */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 items-end pt-4">
        {podiumOrder.map((player) => {
          const medalIndex = Math.min(Math.max(player.rank - 1, 0), 2);
          const style = MEDAL_STYLES[medalIndex]!;
          const isFirst = player.rank === 1;

          return (
            <div
              key={player.playerId}
              className={`border-[4px] border-ink rounded-[24px] p-5 shadow-brutal-xl flex flex-col items-center justify-between text-center ${style.bg} ${style.height} ${
                isFirst ? 'sm:-translate-y-3' : ''
              }`}
            >
              <span className="brutal-pill bg-white text-ink px-3 py-0.5 text-xs">
                {style.label}
              </span>

              <div className="my-3 w-20 h-20 rounded-2xl bg-white border-[3px] border-ink shadow-brutal-sm flex items-center justify-center">
                <BlobAvatar avatar={player.avatar} size={64} />
              </div>

              <div>
                <div className="font-display text-2xl sm:text-3xl leading-tight">
                  {player.name}
                </div>
                <div className="font-display text-3xl sm:text-4xl mt-1">
                  {player.score.toLocaleString('id-ID')}{' '}
                  <span className="text-base font-body font-extrabold">poin</span>
                </div>
                {typeof player.correctCount === 'number' &&
                  typeof player.totalQuestions === 'number' && (
                    <div className="text-sm font-extrabold opacity-90 mt-1">
                      ✓ {player.correctCount}/{player.totalQuestions} benar
                    </div>
                  )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Remaining players (4th - 8th) */}
      {rest.length > 0 && (
        <div className="brutal-card p-5 space-y-2.5">
          <h2 className="font-display text-2xl text-ink mb-2">Peringkat Lainnya</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {rest.map((player) => (
              <div
                key={player.playerId}
                className="flex items-center justify-between bg-cream border-[2.5px] border-ink rounded-2xl px-4 py-3 shadow-brutal-xs"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <span className="font-display text-2xl text-muted w-8">
                    #{player.rank}
                  </span>
                  <div className="w-11 h-11 rounded-xl bg-white border-[2px] border-ink flex items-center justify-center shrink-0">
                    <BlobAvatar avatar={player.avatar} size={36} />
                  </div>
                  <div className="min-w-0">
                    <div className="font-extrabold text-lg text-ink truncate">
                      {player.name}
                    </div>
                    {typeof player.correctCount === 'number' &&
                      typeof player.totalQuestions === 'number' && (
                        <div className="text-xs font-extrabold text-muted">
                          {player.correctCount}/{player.totalQuestions} benar
                        </div>
                      )}
                  </div>
                </div>
                <div className="font-display text-2xl text-coral shrink-0">
                  {player.score.toLocaleString('id-ID')}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Action Buttons */}
      <div className="flex flex-wrap items-center justify-center gap-4 pt-2">
        <button
          type="button"
          onClick={onPlayAgain}
          className="brutal-btn bg-coral hover:bg-coral-dark text-white rounded-full px-9 py-4 text-2xl cursor-pointer"
        >
          🔁 Main Lagi
        </button>
        <button
          type="button"
          onClick={onChangeGame}
          className="brutal-btn bg-yellow hover:bg-yellow-dim text-ink rounded-full px-9 py-4 text-2xl cursor-pointer"
        >
          🎮 Ganti Game
        </button>
      </div>
    </div>
  );
}
