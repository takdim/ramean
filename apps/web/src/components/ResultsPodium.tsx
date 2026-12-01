import type { GameResult } from '@ramean/shared';
import { formatRaceTimeMs } from '@games/balap-liar/simulation';
import { getLastPetakSummary } from '@games/rebut-petak/index';
import { BlobAvatar } from './BlobAvatar';

interface ResultsPodiumProps {
  gameName: string;
  results: GameResult[];
  onPlayAgain: () => void;
  onChangeGame: () => void;
}

const MEDAL_STYLES = [
  {
    bg: 'bg-yellow text-ink',
    label: '🥇 JUARA 1',
    height: 'min-h-[230px]',
    delayMs: 420,
  },
  {
    bg: 'bg-sky text-ink',
    label: '🥈 JUARA 2',
    height: 'min-h-[190px]',
    delayMs: 240,
  },
  {
    bg: 'bg-coral text-ink',
    label: '🥉 JUARA 3',
    height: 'min-h-[165px]',
    delayMs: 90,
  },
];

const CONFETTI_SPECS = [
  { left: '8%', top: '8%', bg: 'bg-coral', size: 'w-5 h-5 rounded-md rotate-12', delay: '0ms' },
  { left: '22%', top: '4%', bg: 'bg-yellow', size: 'w-4 h-4 rounded-full', delay: '220ms' },
  { left: '78%', top: '6%', bg: 'bg-sky', size: 'w-5 h-5 rounded-md -rotate-12', delay: '400ms' },
  { left: '90%', top: '12%', bg: 'bg-mint', size: 'w-4 h-4 rounded-full', delay: '160ms' },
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
  const petakSummary = gameName === 'Rebut Petak' ? getLastPetakSummary() : null;

  // Visual podium order: 2nd, 1st, 3rd (when >= 2 players)
  const podiumOrder =
    topThree.length >= 2
      ? ([topThree[1], topThree[0], topThree[2]].filter(Boolean) as GameResult[])
      : topThree;

  return (
    <div className="relative max-w-5xl mx-auto w-full px-4 py-6 flex flex-col gap-6 animate-stage-enter">
      {/* Decorative Neo-Brutalist Confetti */}
      <div className="pointer-events-none hidden sm:block" aria-hidden="true">
        {CONFETTI_SPECS.map((c, idx) => (
          <span
            key={idx}
            className={`absolute ${c.bg} ${c.size} border-[2.5px] border-ink shadow-brutal-xs animate-confetti-bob`}
            style={{ left: c.left, top: c.top, animationDelay: c.delay }}
          />
        ))}
      </div>

      {/* Banner */}
      <div className="text-center space-y-2 animate-brutal-pop">
        <span className="brutal-pill bg-yellow text-ink px-4 py-1 text-sm rotate-[-1deg]">
          🏆 HASIL AKHIR · {gameName.toUpperCase()}
        </span>
        <h1 className="font-display text-4xl sm:text-6xl text-ink">
          {petakSummary?.sharedWin
            ? '🤝 Seri! Juara Bersama!'
            : sorted[0]
              ? `${sorted[0].name} Juaranya!`
              : 'Permainan Selesai!'}
        </h1>
        <p className="font-bold text-muted text-lg">
          Mantap semuanya! Mau tanding ulang atau ganti game lain?
        </p>
      </div>

      {/* Rebut Petak Final Territory Mini-Map Card (Stitch design/rebut_petak_layar_hasil_tv_16_9) */}
      {petakSummary && (
        <div className="brutal-card p-5 flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="space-y-1 text-center sm:text-left">
            <span className="brutal-pill bg-mint text-ink px-3 py-0.5 text-xs">
              🗺️ ARENA AKHIR · {petakSummary.cols}×{petakSummary.rows} ({petakSummary.totalTiles}{' '}
              Petak)
            </span>
            <h2 className="font-display text-2xl text-ink">Peta Wilayah Terakhir</h2>
            <p className="text-xs font-extrabold text-muted">
              {petakSummary.wasOvertime
                ? '🔥 Ditentukan lewat Overtime 2×!'
                : 'Distribusi petak yang terkunci di detik akhir.'}
            </p>
          </div>
          <div
            className="grid gap-0.5 p-1.5 bg-[#1B1030] border-[3px] border-ink rounded-xl shadow-brutal-sm shrink-0"
            style={{
              gridTemplateColumns: `repeat(${petakSummary.cols}, minmax(0, 1fr))`,
              width: '260px',
            }}
          >
            {petakSummary.tiles.map((tile, i) => (
              <div
                key={i}
                className="aspect-square rounded-[2px]"
                style={{
                  backgroundColor: tile.color ?? '#2A2438',
                  outline: tile.golden ? '1.5px solid #FFD23F' : undefined,
                }}
              />
            ))}
          </div>
        </div>
      )}

      {/* Staggered Animated Top 3 Podium */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 items-end pt-4">
        {podiumOrder.map((player) => {
          const medalIndex = Math.min(Math.max(player.rank - 1, 0), 2);
          const style = MEDAL_STYLES[medalIndex]!;
          const isFirst = player.rank === 1;

          return (
            <div
              key={player.playerId}
              style={{ animationDelay: `${style.delayMs}ms` }}
              className={`animate-podium-rise border-[4px] border-ink rounded-[24px] p-5 shadow-brutal-xl flex flex-col items-center justify-between text-center ${style.bg} ${style.height} ${
                isFirst ? 'sm:-translate-y-4 ring-4 ring-ink/15' : ''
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
                    <div className="text-sm font-extrabold mt-1">
                      ✓ {player.correctCount}/{player.totalQuestions} benar
                    </div>
                  )}
                {(player.finishTimeMs !== undefined ||
                  player.bestLapMs !== undefined ||
                  player.dnf) && (
                  <div className="text-xs font-extrabold mt-1.5 space-y-0.5">
                    <div>
                      🏁 {player.dnf ? 'DNF' : formatRaceTimeMs(player.finishTimeMs)}
                    </div>
                    {player.bestLapMs !== undefined && (
                      <div>⚡ Best: {formatRaceTimeMs(player.bestLapMs)}</div>
                    )}
                  </div>
                )}
                {petakSummary?.playerStats[player.playerId] && (
                  <div className="text-xs font-extrabold mt-1.5 space-y-0.5">
                    <div>
                      🗺️ {petakSummary.playerStats[player.playerId]!.areaPct}% wilayah
                    </div>
                    <div>
                      🎨 {petakSummary.playerStats[player.playerId]!.totalClaimed} klaim · 🔥{' '}
                      {petakSummary.playerStats[player.playerId]!.bestStreak} streak
                    </div>
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Remaining players (4th - 8th) */}
      {rest.length > 0 && (
        <div
          className="brutal-card p-5 space-y-2.5 animate-stage-enter"
          style={{ animationDelay: '520ms' }}
        >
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
                    {(player.finishTimeMs !== undefined ||
                      player.bestLapMs !== undefined ||
                      player.dnf) && (
                      <div className="text-xs font-extrabold text-muted">
                        🏁 {player.dnf ? 'DNF' : formatRaceTimeMs(player.finishTimeMs)}
                        {player.bestLapMs !== undefined
                          ? ` · ⚡ ${formatRaceTimeMs(player.bestLapMs)}`
                          : ''}
                      </div>
                    )}
                    {petakSummary?.playerStats[player.playerId] && (
                      <div className="text-xs font-extrabold text-muted">
                        🗺️ {petakSummary.playerStats[player.playerId]!.areaPct}% · 🎨{' '}
                        {petakSummary.playerStats[player.playerId]!.totalClaimed} klaim · 🔥{' '}
                        {petakSummary.playerStats[player.playerId]!.bestStreak} streak
                      </div>
                    )}
                  </div>
                </div>
                <div className="font-display text-2xl text-ink shrink-0">
                  {player.score.toLocaleString('id-ID')}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Action Buttons */}
      <div
        className="flex flex-wrap items-center justify-center gap-4 pt-2 animate-stage-enter"
        style={{ animationDelay: '580ms' }}
      >
        <button
          type="button"
          onClick={onPlayAgain}
          className="brutal-btn bg-coral hover:bg-coral-dark text-white rounded-full px-9 py-4 min-h-[56px] text-2xl cursor-pointer"
        >
          🔁 Main Lagi
        </button>
        <button
          type="button"
          onClick={onChangeGame}
          className="brutal-btn bg-yellow hover:bg-yellow-dim text-ink rounded-full px-9 py-4 min-h-[56px] text-2xl cursor-pointer"
        >
          🎮 Ganti Game
        </button>
      </div>
    </div>
  );
}
