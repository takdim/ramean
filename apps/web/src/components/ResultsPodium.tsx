import { useEffect, useRef, useState } from 'react';
import type { GameResult } from '@ramean/shared';
import { formatRaceTimeMs } from '@games/balap-liar/simulation';
import { playDapurResultsFanfare } from '@games/dapur-rusuh/audio';
import { getLastDapurSummary } from '@games/dapur-rusuh/index';
import { getLastGiringSummary } from '@games/giring-bebek/index';
import { getLastPancingSummary } from '@games/pancing-rusuh/index';
import { getLastPetakSummary } from '@games/rebut-petak/index';
import { getLastCoretSummary } from '@games/coret-cepat/index';
import { getLastTaliSummary } from '@games/tali-jodoh/index';
import { getLastMalingSummary } from '@games/maling-kosan/index';
import { getLastArungSummary } from '@games/arung-jeram/index';
import { getLastDorongSummary } from '@games/dorong-dorongan/index';
import { getLastRebutRecehSummary } from '@games/rebut-receh/index';
import { getLastTetrisSummary } from '@games/tetris-battle/index';
import { getLastBomKampungSummary } from '@games/bom-kampung/index';
import { getLastLomba17Summary } from '@games/lomba-17an/index';
import { getLastOperMerconSummary } from '@games/oper-mercon/index';
import { getLastHujanMortirSummary } from '@games/hujan-mortir/index';
import { getLastUbinLavaSummary } from '@games/ubin-lava/index';
import { getLastTarkamBolaSummary } from '@games/tarkam-bola/index';
import { getLastKejarKalengSummary } from '@games/kejar-kaleng/index';
import { getLastBentengRusuhSummary } from '@games/benteng-rusuh/index';
import { getLastPindahanRusuhSummary } from '@games/pindahan-rusuh/index';
import { getLastLampuMerahSummary } from '@games/lampu-merah/index';
import { drawStrokesOnCanvas } from '@games/coret-cepat/renderer';
import type { GalleryPiece } from '@games/coret-cepat/simulation';
import { useSettings } from '../lib/settings';
import { BlobAvatar } from './BlobAvatar';

function CoretThumb({ piece }: { piece: GalleryPiece }) {
  const ref = useRef<HTMLCanvasElement | null>(null);
  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    drawStrokesOnCanvas(ctx, canvas.width, canvas.height, piece.strokes);
  }, [piece]);

  return (
    <div className="bg-white border-[2.5px] border-ink rounded-2xl p-2.5 shadow-brutal-xs flex flex-col gap-2">
      <canvas
        ref={ref}
        width={400}
        height={300}
        className="w-full aspect-[4/3] rounded-xl border-[2px] border-ink/20 bg-white block"
      />
      <div className="flex items-center justify-between gap-2 px-1">
        <div className="min-w-0">
          <div className="font-display text-lg text-ink leading-tight truncate">{piece.word}</div>
          <div className="text-xs font-extrabold text-muted truncate">
            🖌️ {piece.drawerName}
          </div>
        </div>
        <span className="brutal-pill bg-mint text-ink px-2 py-0.5 text-[11px] shrink-0">
          ✓ {piece.guessedCount}/{piece.totalGuessers}
        </span>
      </div>
    </div>
  );
}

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
  const [settings] = useSettings();
  const sorted = [...results].sort((a, b) => a.rank - b.rank || b.score - a.score);
  const topThree = sorted.slice(0, 3);
  const rest = sorted.slice(3);
  const petakSummary = gameName === 'Rebut Petak' ? getLastPetakSummary() : null;
  const dapurSummary = gameName === 'Dapur Rusuh' ? getLastDapurSummary() : null;
  const giringSummary = gameName === 'Giring Bebek' ? getLastGiringSummary() : null;
  const pancingSummary = gameName === 'Pancing Rusuh' ? getLastPancingSummary() : null;
  const coretSummary = gameName === 'Coret Cepat' ? getLastCoretSummary() : null;
  const taliSummary = gameName === 'Tali Jodoh' ? getLastTaliSummary() : null;
  const malingSummary = gameName === 'Maling Kosan' ? getLastMalingSummary() : null;
  const arungSummary = gameName === 'Arung Jeram' ? getLastArungSummary() : null;
  const dorongSummary = gameName === 'Dorong-dorongan' ? getLastDorongSummary() : null;
  const recehSummary = gameName === 'Rebut Receh' ? getLastRebutRecehSummary() : null;
  const tetrisSummary = gameName === 'Tetris Battle' ? getLastTetrisSummary() : null;
  const bomSummary = gameName === 'Bom Kampung 3D' ? getLastBomKampungSummary() : null;
  const lombaSummary = gameName === 'Lomba 17-an 3D' ? getLastLomba17Summary() : null;
  const operSummary = gameName === 'Oper Mercon 3D' ? getLastOperMerconSummary() : null;
  const mortirSummary = gameName === 'Hujan Mortir 3D' ? getLastHujanMortirSummary() : null;
  const ubinSummary = gameName === 'Ubin Lava 3D' ? getLastUbinLavaSummary() : null;
  const tarkamSummary = gameName === 'Tarkam Bola 3D' ? getLastTarkamBolaSummary() : null;
  const kejarSummary = gameName === 'Kejar Kaleng 3D' ? getLastKejarKalengSummary() : null;
  const bentengSummary = gameName === 'Benteng Rusuh 3D' ? getLastBentengRusuhSummary() : null;
  const pindahanSummary = gameName === 'Pindahan Rusuh 3D' ? getLastPindahanRusuhSummary() : null;
  const lampuSummary = gameName === 'Lampu Merah 3D' ? getLastLampuMerahSummary() : null;

  const targetStars = dapurSummary?.stars ?? 0;
  const [revealedStars, setRevealedStars] = useState<number>(() =>
    settings.reduceMotion ? targetStars : 0,
  );

  // Play short Dapur Rusuh fanfare & animate staggered star pop-in (respects reduceMotion)
  useEffect(() => {
    if (!dapurSummary) return;
    playDapurResultsFanfare(dapurSummary.stars);

    if (settings.reduceMotion || dapurSummary.stars <= 0) {
      setRevealedStars(dapurSummary.stars);
      return;
    }

    setRevealedStars(0);
    const timers: number[] = [];
    for (let s = 1; s <= dapurSummary.stars; s += 1) {
      timers.push(window.setTimeout(() => setRevealedStars(s), s * 280));
    }
    return () => {
      for (const id of timers) window.clearTimeout(id);
    };
  }, [dapurSummary, settings.reduceMotion]);

  // Visual podium order: 2nd, 1st, 3rd (when >= 2 players, except co-op Dapur Rusuh shows team grid)
  const podiumOrder =
    !dapurSummary && topThree.length >= 2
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
          {dapurSummary
            ? `🍳 LAPORAN DAPUR · ${dapurSummary.levelName.toUpperCase()}`
            : `🏆 HASIL AKHIR · ${gameName.toUpperCase()}`}
        </span>
        <h1 className="font-display text-4xl sm:text-6xl text-ink">
          {dapurSummary
            ? dapurSummary.stars >= 3
              ? '🌟 Bintang 3! Warung Bintang Lima!'
              : dapurSummary.stars === 2
                ? '⭐⭐ Mantap! Dapur Laris Manis!'
                : dapurSummary.stars === 1
                  ? '⭐ Lumayan! Warung Tetap Jalan!'
                  : '🔥 Dapur Rusuh Banget! Coba Lagi!'
            : giringSummary?.mode === 'kerja-bareng'
              ? `🦆 Kerja Bareng · ${'★'.repeat(giringSummary.coopBestStars)}${'☆'.repeat(3 - giringSummary.coopBestStars)}`
              : pancingSummary?.mode === 'kuota'
                ? `🎣 Kuota Bareng · ${'★'.repeat(pancingSummary.coopBestStars)}${'☆'.repeat(3 - pancingSummary.coopBestStars)}`
                : petakSummary?.sharedWin ||
                    giringSummary?.sharedWin ||
                    pancingSummary?.sharedWin ||
                    malingSummary?.sharedWin ||
                    arungSummary?.sharedWin
                  ? '🤝 Seri! Juara Bersama!'
                  : malingSummary?.mode === 'komplotan'
                    ? `🕵️ Komplotan · ${'★'.repeat(malingSummary.stars)}${'☆'.repeat(3 - malingSummary.stars)}`
                    : arungSummary?.mode === 'kompak'
                      ? `🚣 Ekspedisi ${arungSummary.riverName} · ${'★'.repeat(arungSummary.stars)}${'☆'.repeat(3 - arungSummary.stars)}`
                      : tarkamSummary
                        ? tarkamSummary.winnerTeam === 'red'
                          ? `🔴 Tim Merah Menang ${tarkamSummary.redScore}–${tarkamSummary.blueScore}!`
                          : tarkamSummary.winnerTeam === 'blue'
                            ? `🔵 Tim Biru Menang ${tarkamSummary.blueScore}–${tarkamSummary.redScore}!`
                            : `🤝 Seri ${tarkamSummary.redScore}–${tarkamSummary.blueScore}!`
                        : sorted[0]
                          ? `${sorted[0].name} Juaranya!`
                          : 'Permainan Selesai!'}
        </h1>
        <p className="font-bold text-muted text-lg">
          {dapurSummary
            ? 'Kerja sama tim yang seru! Siap buka warung ronde berikutnya?'
            : 'Mantap semuanya! Mau tanding ulang atau ganti game lain?'}
        </p>
      </div>

      {/* Dapur Rusuh Cooperative Team Score, Stars, Orders, Best Tip & MVP Card */}
      {dapurSummary && (
        <div className="brutal-card p-6 bg-[#FFF8EB] space-y-5">
          <div className="flex flex-col sm:flex-row items-center justify-between gap-4">
            <div className="text-center sm:text-left">
              <div className="text-xs font-black uppercase tracking-wider text-muted">
                Skor Tim Kerja Sama
              </div>
              <div className="font-display text-5xl sm:text-6xl text-ink leading-none mt-1">
                {dapurSummary.teamScore.toLocaleString('id-ID')}{' '}
                <span className="text-xl font-body font-extrabold text-muted">poin</span>
              </div>
              <div className="text-xs font-extrabold text-muted mt-1">
                Target Bintang: ⭐ {dapurSummary.starThresholds[0]} · ⭐⭐{' '}
                {dapurSummary.starThresholds[1]} · ⭐⭐⭐ {dapurSummary.starThresholds[2]}
              </div>
            </div>

            <div className="flex flex-col items-center sm:items-end gap-2">
              <div className="flex items-center gap-2 bg-white border-[3px] border-ink rounded-2xl px-5 py-3 shadow-brutal-sm">
                {[1, 2, 3].map((n) => {
                  const lit = n <= revealedStars;
                  return (
                    <span
                      key={n}
                      aria-label={n <= dapurSummary.stars ? `Bintang ${n} diraih` : `Bintang ${n} belum`}
                      className={`inline-block text-4xl sm:text-5xl leading-none transition-transform duration-300 ${
                        lit
                          ? 'text-[#F5B700] drop-shadow-[2px_2px_0px_#1A1A1A] scale-110'
                          : 'text-[#DDD4C2] scale-90'
                      }`}
                    >
                      ★
                    </span>
                  );
                })}
              </div>
              <div className="flex flex-wrap items-center justify-center sm:justify-end gap-1.5">
                {dapurSummary.chaosMode && (
                  <span className="brutal-pill bg-coral text-ink px-2.5 py-0.5 text-xs">
                    🌪️ MODE KACAU 2×
                  </span>
                )}
                {dapurSummary.unlockedNextLevelName && (
                  <span className="brutal-pill bg-mint text-ink px-3 py-0.5 text-xs">
                    🔓 Level Baru Terbuka: {dapurSummary.unlockedNextLevelName}!
                  </span>
                )}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="bg-white border-[3px] border-ink rounded-2xl p-3.5 text-center shadow-brutal-xs">
              <div className="text-xs font-black uppercase text-muted">🍽️ Pesanan Sukses</div>
              <div className="font-display text-3xl text-ink mt-0.5">
                {dapurSummary.ordersServed}
              </div>
            </div>
            <div className="bg-white border-[3px] border-ink rounded-2xl p-3.5 text-center shadow-brutal-xs">
              <div className="text-xs font-black uppercase text-muted">⏰ Pesanan Lewat</div>
              <div className="font-display text-3xl text-coral mt-0.5">
                {dapurSummary.ordersMissed}
              </div>
            </div>
            <div className="bg-white border-[3px] border-ink rounded-2xl p-3.5 text-center shadow-brutal-xs">
              <div className="text-xs font-black uppercase text-muted">💸 Tip Terbaik</div>
              <div className="font-display text-3xl text-ink mt-0.5">
                +{dapurSummary.bestTip}
              </div>
            </div>
            <div className="bg-yellow border-[3px] border-ink rounded-2xl p-3.5 text-center shadow-brutal-xs">
              <div className="text-xs font-black uppercase text-ink">🌟 MVP Dapur</div>
              <div className="font-display text-2xl text-ink truncate mt-0.5">
                {dapurSummary.mvpPlayerName ?? '-'}
              </div>
              <div className="text-[11px] font-extrabold text-ink/80">
                {dapurSummary.mvpSteps} langkah selesai
              </div>
            </div>
          </div>

          {((dapurSummary.throwsCompleted ?? 0) > 0 ||
            (dapurSummary.dunkThrows ?? 0) > 0 ||
            (dapurSummary.catsChased ?? 0) > 0 ||
            (dapurSummary.dashesUsed ?? 0) > 0) && (
            <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
              <span className="brutal-pill bg-[#E0F7FA] text-ink px-3 py-1 text-xs">
                🎯 Lemparan Mulus: {dapurSummary.throwsCompleted ?? 0}
              </span>
              <span className="brutal-pill bg-[#DCFCE7] text-ink px-3 py-1 text-xs">
                🔥 Slam Dunk Panci: {dapurSummary.dunkThrows ?? 0}
              </span>
              <span className="brutal-pill bg-[#FFEDD5] text-ink px-3 py-1 text-xs">
                🐈 Kucing Diusir: {dapurSummary.catsChased ?? 0}
              </span>
              <span className="brutal-pill bg-white text-ink px-3 py-1 text-xs">
                💨 Dash Koki: {dapurSummary.dashesUsed ?? 0}
              </span>
            </div>
          )}
        </div>
      )}

      {/* Pancing Rusuh Awards & Catch Gallery */}
      {pancingSummary && (
        <div className="brutal-card p-5 bg-[#FFF9EC] space-y-4">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="bg-yellow border-[3px] border-ink rounded-2xl p-3 text-center shadow-brutal-xs">
              <div className="text-[11px] font-black uppercase text-ink">👑 Raja Mancing</div>
              <div className="font-display text-xl text-ink truncate mt-0.5">
                {pancingSummary.rajaMancingName ?? '-'}
              </div>
              <div className="text-xs font-extrabold text-ink/80">
                {pancingSummary.rajaMancingScore} pts
              </div>
            </div>
            <div className="bg-white border-[3px] border-ink rounded-2xl p-3 text-center shadow-brutal-xs">
              <div className="text-[11px] font-black uppercase text-muted">📏 Ikan Terbesar</div>
              <div className="font-display text-lg text-ink truncate mt-0.5">
                {pancingSummary.biggestFish
                  ? `${pancingSummary.biggestFish.icon} ${pancingSummary.biggestFish.sizeCm}cm`
                  : '-'}
              </div>
              <div className="text-[11px] font-extrabold text-muted truncate">
                {pancingSummary.biggestFish
                  ? `${pancingSummary.biggestFish.speciesName} (${pancingSummary.biggestFish.playerName})`
                  : 'Belum ada'}
              </div>
            </div>
            <div className="bg-white border-[3px] border-ink rounded-2xl p-3 text-center shadow-brutal-xs">
              <div className="text-[11px] font-black uppercase text-muted">🐟 Terbanyak</div>
              <div className="font-display text-xl text-ink truncate mt-0.5">
                {pancingSummary.mostFish ? `${pancingSummary.mostFish.count} Ekor` : '0 Ekor'}
              </div>
              <div className="text-[11px] font-extrabold text-muted truncate">
                {pancingSummary.mostFish?.playerName ?? '-'}
              </div>
            </div>
            <div className="bg-[#FFDAD6] border-[3px] border-ink rounded-2xl p-3 text-center shadow-brutal-xs">
              <div className="text-[11px] font-black uppercase text-[#93000A]">😅 Paling Sial</div>
              <div className="font-display text-xl text-[#93000A] truncate mt-0.5">
                {pancingSummary.palingSialName ?? 'Aman!'}
              </div>
              <div className="text-[11px] font-extrabold text-[#93000A]/80">
                {pancingSummary.palingSialCount > 0
                  ? `${pancingSummary.palingSialCount} ikan lepas`
                  : '0 ikan lepas'}
              </div>
            </div>
          </div>

          {/* Catch Gallery per Player */}
          <div className="space-y-1.5">
            <div className="text-xs font-black uppercase text-muted">🐠 Galeri Tangkapan</div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {sorted.map((pl) => {
                const list = pancingSummary.catchesByPlayer[pl.playerId] ?? [];
                return (
                  <div
                    key={pl.playerId}
                    className="bg-white border-[2.5px] border-ink rounded-xl px-3 py-2 shadow-brutal-xs"
                  >
                    <div className="flex items-center justify-between text-xs font-black text-ink">
                      <span>{pl.name}</span>
                      <span>{list.length} tangkapan</span>
                    </div>
                    <div className="flex flex-wrap gap-1 mt-1.5">
                      {list.length === 0 ? (
                        <span className="text-[11px] font-bold text-muted">Belum dapat ikan</span>
                      ) : (
                        list.slice(0, 10).map((c, idx) => (
                          <span
                            key={idx}
                            title={`${c.speciesName} (${c.sizeCm}cm, ${c.value >= 0 ? '+' : ''}${c.value} pts)`}
                            className="inline-flex items-center gap-0.5 bg-cream border border-ink/50 rounded-md px-1.5 py-0.5 text-[10px] font-extrabold"
                          >
                            {c.icon} {c.sizeCm}cm
                          </span>
                        ))
                      )}
                      {list.length > 10 && (
                        <span className="text-[10px] font-extrabold text-muted">
                          +{list.length - 10} lagi
                        </span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Giring Bebek Match Summary: Penggiring Terbaik, Duck Saved, & Round-by-Round */}
      {giringSummary && (
        <div className="brutal-card p-5 bg-[#FFF9EC] space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="bg-yellow border-[3px] border-ink rounded-2xl p-3.5 text-center shadow-brutal-xs">
              <div className="text-xs font-black uppercase text-ink">🦆 Penggiring Terbaik</div>
              <div className="font-display text-2xl text-ink truncate mt-0.5">
                {giringSummary.bestHerderName ?? '-'}
              </div>
              <div className="text-xs font-extrabold text-ink/80">
                {giringSummary.bestHerderCount} bebek masuk kandang
              </div>
            </div>
            <div className="bg-white border-[3px] border-ink rounded-2xl p-3.5 text-center shadow-brutal-xs">
              <div className="text-xs font-black uppercase text-muted">🛡️ Duck Saved</div>
              <div className="font-display text-2xl text-ink mt-0.5">
                {giringSummary.totalDucksSaved} Bebek
              </div>
              <div className="text-xs font-extrabold text-muted">
                {giringSummary.topSaverName
                  ? `Pahlawan: ${giringSummary.topSaverName} (${giringSummary.topSaverCount})`
                  : 'Belum ada yang diculik'}
              </div>
            </div>
            <div className="bg-sky/40 border-[3px] border-ink rounded-2xl p-3.5 text-center shadow-brutal-xs">
              <div className="text-xs font-black uppercase text-ink">⚙️ Mode &amp; Preset</div>
              <div className="font-display text-xl text-ink mt-0.5">
                {giringSummary.mode === 'kerja-bareng'
                  ? 'Kerja Bareng'
                  : giringSummary.mode === 'si-kucing'
                    ? 'Si Kucing'
                    : 'Rebutan Kandang'}
              </div>
              <div className="text-xs font-extrabold text-ink/80 uppercase">
                Preset: {giringSummary.preset}
              </div>
            </div>
          </div>

          {giringSummary.rounds.length > 0 && (
            <div className="space-y-1.5">
              <div className="text-xs font-black uppercase text-muted">📋 Ringkasan Per Ronde</div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                {giringSummary.rounds.map((rd) => (
                  <div
                    key={rd.round}
                    className="bg-white border-[2.5px] border-ink rounded-xl px-3 py-2 text-xs font-extrabold shadow-brutal-xs"
                  >
                    <div className="font-display text-sm text-ink">Ronde {rd.round}</div>
                    {rd.coopStars !== undefined ? (
                      <div className="text-muted mt-0.5">
                        {'★'.repeat(rd.coopStars)}
                        {'☆'.repeat(3 - rd.coopStars)} ({rd.coopPenned}/{rd.coopGoal} bebek)
                      </div>
                    ) : (
                      <div className="text-muted mt-0.5">
                        {rd.sharedWin ? '🤝 Seri: ' : '🏆 '}
                        {rd.winnerNames.join(', ') || '-'}
                      </div>
                    )}
                    {rd.catPlayerName && (
                      <div className="text-[11px] text-coral-dark mt-0.5">
                        🐈 Kucing: {rd.catPlayerName}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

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

      {/* Staggered Animated Top 3 Podium (or Team Chef Cards for Dapur Rusuh) */}
      <div
        className={`grid grid-cols-1 gap-4 items-end pt-4 ${
          dapurSummary
            ? sorted.length === 4
              ? 'sm:grid-cols-4'
              : sorted.length === 2
                ? 'sm:grid-cols-2'
                : 'sm:grid-cols-3'
            : 'sm:grid-cols-3'
        }`}
      >
        {(dapurSummary ? sorted : podiumOrder).map((player, idx) => {
          const medalIndex = Math.min(Math.max(player.rank - 1, 0), 2);
          const style = MEDAL_STYLES[medalIndex]!;
          const isDapurMvp = Boolean(dapurSummary && dapurSummary.mvpPlayerId === player.playerId);
          const dapurSteps = dapurSummary?.stepsByPlayer[player.playerId] ?? 0;
          const isFirst = !dapurSummary && player.rank === 1;
          const cardBg = dapurSummary
            ? isDapurMvp
              ? 'bg-yellow text-ink'
              : 'bg-white text-ink'
            : style.bg;

          return (
            <div
              key={player.playerId}
              style={{ animationDelay: `${dapurSummary ? idx * 90 : style.delayMs}ms` }}
              className={`animate-podium-rise border-[4px] border-ink rounded-[24px] p-5 shadow-brutal-xl flex flex-col items-center justify-between text-center ${cardBg} ${
                dapurSummary ? 'min-h-[210px]' : style.height
              } ${isFirst || isDapurMvp ? 'sm:-translate-y-2 ring-4 ring-ink/15' : ''}`}
            >
              <span className="brutal-pill bg-white text-ink px-3 py-0.5 text-xs">
                {dapurSummary
                  ? isDapurMvp
                    ? '🌟 MVP DAPUR'
                    : '👨‍🍳 KOKI TIM'
                  : style.label}
              </span>

              <div className="my-3 w-20 h-20 rounded-2xl bg-white border-[3px] border-ink shadow-brutal-sm flex items-center justify-center">
                <BlobAvatar avatar={player.avatar} size={64} />
              </div>

              <div>
                <div className="font-display text-2xl sm:text-3xl leading-tight">
                  {player.name}
                </div>
                {dapurSummary ? (
                  <div className="font-display text-2xl sm:text-3xl mt-1">
                    🍳 {dapurSteps}{' '}
                    <span className="text-sm font-body font-extrabold">langkah</span>
                  </div>
                ) : (
                  <div className="font-display text-3xl sm:text-4xl mt-1">
                    {player.score.toLocaleString('id-ID')}{' '}
                    <span className="text-base font-body font-extrabold">poin</span>
                  </div>
                )}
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
                {giringSummary && (
                  <div className="text-xs font-extrabold mt-1">
                    🦆 {giringSummary.penCountsByPlayer[player.playerId] ?? 0} bebek kandang
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Remaining players (4th - 8th) */}
      {!dapurSummary && rest.length > 0 && (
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

      {/* Masterpiece Gallery for Coret Cepat */}
      {coretSummary && coretSummary.gallery.length > 0 && (
        <div
          className="brutal-card p-5 space-y-4 animate-stage-enter"
          style={{ animationDelay: '540ms' }}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-2xl sm:text-3xl text-ink">
                🎨 Galeri Coretan Ronde Ini
              </h2>
              <p className="text-xs sm:text-sm font-extrabold text-muted">
                {coretSummary.totalWordsDrawn} karya · {coretSummary.totalCorrectGuesses} tebakan
                benar
                {coretSummary.fastestGuesserName && coretSummary.fastestGuessMs !== null
                  ? ` · ⚡ Tercepat: ${coretSummary.fastestGuesserName} (${(
                      coretSummary.fastestGuessMs / 1000
                    ).toFixed(1)}d)`
                  : ''}
              </p>
            </div>
            {coretSummary.bestDrawerName && (
              <span className="brutal-pill bg-yellow text-ink px-3 py-1 text-xs">
                🖌️ Pelukis Terbaik: {coretSummary.bestDrawerName}
              </span>
            )}
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {coretSummary.gallery.map((piece, idx) => (
              <CoretThumb key={`${piece.word}-${idx}`} piece={piece} />
            ))}
          </div>
        </div>
      )}

      {/* Couple Compatibility Card for Tali Jodoh */}
      {taliSummary && (
        <div
          className="brutal-card bg-[#FFE4EC] p-6 space-y-4 text-center animate-brutal-pop"
          style={{ animationDelay: '180ms' }}
        >
          <span className="brutal-pill bg-white text-ink px-4 py-1 text-xs">
            💕 LAPORAN KEKOMPAKAN · {taliSummary.modeLabel.toUpperCase()}
          </span>
          <div className="font-display text-4xl sm:text-5xl text-ink">
            {taliSummary.coupleTitle}
          </div>
          <div className="flex flex-wrap items-center justify-center gap-3">
            <span className="brutal-pill bg-yellow text-ink px-4 py-1.5 font-display text-2xl">
              {'★'.repeat(taliSummary.stars)}
              {'☆'.repeat(3 - taliSummary.stars)}
            </span>
            <span className="brutal-pill bg-coral text-ink px-4 py-1.5 font-display text-2xl">
              ❤️ {taliSummary.compatibilityPct}% Sehati
            </span>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5 pt-1">
            <div className="bg-white border-[2.5px] border-ink rounded-2xl p-3 shadow-brutal-xs">
              <div className="text-xs font-extrabold text-muted">Stage Lolos</div>
              <div className="font-display text-2xl text-ink">
                {taliSummary.stagesCleared}/{taliSummary.totalStages}
              </div>
            </div>
            <div className="bg-white border-[2.5px] border-ink rounded-2xl p-3 shadow-brutal-xs">
              <div className="text-xs font-extrabold text-muted">Ketepel 3D</div>
              <div className="font-display text-2xl text-ink">🚀 {taliSummary.totalSlingshots}</div>
            </div>
            <div className="bg-white border-[2.5px] border-ink rounded-2xl p-3 shadow-brutal-xs">
              <div className="text-xs font-extrabold text-muted">Tarik &amp; Gendong</div>
              <div className="font-display text-2xl text-ink">
                🧲 {taliSummary.totalRescues + taliSummary.totalVaults}
              </div>
            </div>
            <div className="bg-white border-[2.5px] border-ink rounded-2xl p-3 shadow-brutal-xs">
              <div className="text-xs font-extrabold text-muted">Tangkis Awan</div>
              <div className="font-display text-2xl text-ink">⚡ {taliSummary.totalDeflects}</div>
            </div>
            <div className="bg-white border-[2.5px] border-ink rounded-2xl p-3 shadow-brutal-xs">
              <div className="text-xs font-extrabold text-muted">Tembok Dobrak</div>
              <div className="font-display text-2xl text-ink">💥 {taliSummary.totalWallsBroken}</div>
            </div>
            <div className="bg-white border-[2.5px] border-ink rounded-2xl p-3 shadow-brutal-xs">
              <div className="text-xs font-extrabold text-muted">Jatuh Bareng</div>
              <div className="font-display text-2xl text-ink">😅 {taliSummary.totalFalls}</div>
            </div>
          </div>
          {taliSummary.heroRescuerName && (
            <div className="text-sm font-extrabold text-ink">
              🦸 Pahlawan Penyelamat: <strong>{taliSummary.heroRescuerName}</strong>
            </div>
          )}
        </div>
      )}

      {/* Heist Report Card for Maling Kosan */}
      {malingSummary && (
        <div
          className="brutal-card bg-[#EFE6FF] p-6 space-y-4 text-center animate-brutal-pop"
          style={{ animationDelay: '180ms' }}
        >
          <span className="brutal-pill bg-white text-ink px-4 py-1 text-xs">
            🕵️ LAPORAN OPERASI · {malingSummary.mapName.toUpperCase()} ({malingSummary.modeLabel.toUpperCase()})
          </span>
          {malingSummary.mode === 'komplotan' && (
            <div className="flex flex-wrap items-center justify-center gap-3">
              <span className="brutal-pill bg-yellow text-ink px-4 py-1.5 font-display text-2xl">
                {'★'.repeat(malingSummary.stars)}
                {'☆'.repeat(3 - malingSummary.stars)}
              </span>
              <span className="brutal-pill bg-mint text-ink px-4 py-1.5 font-display text-2xl">
                💰 Tim: {malingSummary.teamScore.toLocaleString('id-ID')}
              </span>
            </div>
          )}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 pt-1">
            <div className="bg-white border-[2.5px] border-ink rounded-2xl p-3 shadow-brutal-xs">
              <div className="text-xs font-extrabold text-muted">👑 Raja Maling</div>
              <div className="font-display text-xl text-ink truncate">
                {malingSummary.kingThiefName ?? '-'}
              </div>
              <div className="text-[11px] font-bold text-muted">
                {malingSummary.totalItemsBanked} jarahan disetor
              </div>
            </div>
            <div className="bg-white border-[2.5px] border-ink rounded-2xl p-3 shadow-brutal-xs">
              <div className="text-xs font-extrabold text-muted">😈 Penghianat Licik</div>
              <div className="font-display text-xl text-coral truncate">
                {malingSummary.topBetrayerName ?? '-'}
              </div>
              <div className="text-[11px] font-bold text-muted">
                {malingSummary.totalBetrayals} khianat sukses
              </div>
            </div>
            <div className="bg-white border-[2.5px] border-ink rounded-2xl p-3 shadow-brutal-xs">
              <div className="text-xs font-extrabold text-muted">🚨 Langganan Ciduk</div>
              <div className="font-display text-xl text-ink truncate">
                {malingSummary.mostBustedName ?? 'Aman!'}
              </div>
              <div className="text-[11px] font-bold text-muted">
                {malingSummary.totalBusts}× terciduk
              </div>
            </div>
            <div className="bg-white border-[2.5px] border-ink rounded-2xl p-3 shadow-brutal-xs">
              <div className="text-xs font-extrabold text-muted">🥫 Tukang Pancing</div>
              <div className="font-display text-xl text-ink truncate">
                {malingSummary.canMasterName ?? '-'}
              </div>
              <div className="text-[11px] font-bold text-muted">
                {malingSummary.totalCansThrown} kaleng dilempar
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Expedition Report Card for Arung Jeram */}
      {arungSummary && (
        <div
          className="brutal-card bg-[#E0F7FA] p-6 space-y-4 text-center animate-brutal-pop"
          style={{ animationDelay: '180ms' }}
        >
          <span className="brutal-pill bg-white text-ink px-4 py-1 text-xs">
            🌊 LAPORAN EKSPEDISI · {arungSummary.riverName.toUpperCase()} ({arungSummary.modeLabel.toUpperCase()})
          </span>
          <div className="flex flex-wrap items-center justify-center gap-3">
            <span className="brutal-pill bg-yellow text-ink px-4 py-1.5 font-display text-2xl">
              {'★'.repeat(arungSummary.stars)}
              {'☆'.repeat(3 - arungSummary.stars)}
            </span>
            <span className="brutal-pill bg-mint text-ink px-4 py-1.5 font-display text-2xl">
              🚣 {arungSummary.finishedRiver ? 'FINISH!' : `${arungSummary.progressPct}% Sungai`}
            </span>
            <span className="brutal-pill bg-white text-ink px-4 py-1.5 font-display text-2xl">
              🏆 {arungSummary.teamScore.toLocaleString('id-ID')} pts
            </span>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 pt-1">
            <div className="bg-white border-[2.5px] border-ink rounded-2xl p-3 shadow-brutal-xs">
              <div className="text-xs font-extrabold text-muted">⚡ Mesin Dayung</div>
              <div className="font-display text-xl text-ink truncate">
                {arungSummary.paddleEngineName ?? '-'}
              </div>
              <div className="text-[11px] font-bold text-muted">
                {arungSummary.paddleEngineCount} kayuhan
              </div>
            </div>
            <div className="bg-white border-[2.5px] border-ink rounded-2xl p-3 shadow-brutal-xs">
              <div className="text-xs font-extrabold text-muted">🛟 Pahlawan Penyelamat</div>
              <div className="font-display text-xl text-ink truncate">
                {arungSummary.heroRescuerName ?? '-'}
              </div>
              <div className="text-[11px] font-bold text-muted">
                {arungSummary.heroRescuerCount} penyelamatan
              </div>
            </div>
            <div className="bg-white border-[2.5px] border-ink rounded-2xl p-3 shadow-brutal-xs">
              <div className="text-xs font-extrabold text-muted">🪣 Penjaga Perahu</div>
              <div className="font-display text-xl text-ink truncate">
                {arungSummary.guardianName ?? '-'}
              </div>
              <div className="text-[11px] font-bold text-muted">
                {arungSummary.guardianCount} timba &amp; usir buaya
              </div>
            </div>
            <div className="bg-white border-[2.5px] border-ink rounded-2xl p-3 shadow-brutal-xs">
              <div className="text-xs font-extrabold text-muted">🐟 Langganan Nyebur</div>
              <div className="font-display text-xl text-coral truncate">
                {arungSummary.mostSplashName ?? 'Kering!'}
              </div>
              <div className="text-[11px] font-bold text-muted">
                {arungSummary.mostSplashCount}× nyebur
              </div>
            </div>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
            <span className="brutal-pill bg-white text-ink px-3 py-1 text-xs">
              ⚡ Dayung Kompak: {arungSummary.totalSyncBoosts}
            </span>
            <span className="brutal-pill bg-white text-ink px-3 py-1 text-xs">
              🌊 Air Terjun: {arungSummary.totalWaterfallsCleared}
            </span>
            <span className="brutal-pill bg-white text-ink px-3 py-1 text-xs">
              💰 Harta Sungai: {arungSummary.totalTreasures}
            </span>
            <span className="brutal-pill bg-white text-ink px-3 py-1 text-xs">
              💦 Perahu Terbalik: {arungSummary.totalCapsizes}
            </span>
          </div>
        </div>
      )}

      {/* Knockout Arena Report for Dorong-dorongan 3D */}
      {dorongSummary && (
        <div
          className="brutal-card bg-[#FFE5D9] p-6 space-y-4 text-center animate-brutal-pop"
          style={{ animationDelay: '180ms' }}
        >
          <span className="brutal-pill bg-white text-ink px-4 py-1 text-xs">
            {dorongSummary.arenaEmoji} LAPORAN KNOCKOUT 3D · {dorongSummary.arenaName.toUpperCase()} ({dorongSummary.modeLabel.toUpperCase()})
          </span>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 pt-1">
            <div className="bg-white border-[2.5px] border-ink rounded-2xl p-3 shadow-brutal-xs">
              <div className="text-xs font-extrabold text-muted">👑 Raja Panggung</div>
              <div className="font-display text-xl text-ink truncate">
                {dorongSummary.rajaPanggung?.name ?? dorongSummary.winnerName ?? '-'}
              </div>
              <div className="text-[11px] font-bold text-muted">
                {dorongSummary.rajaPanggung?.statLabel ?? 'Juara arena 3D'}
              </div>
            </div>
            <div className="bg-white border-[2.5px] border-ink rounded-2xl p-3 shadow-brutal-xs">
              <div className="text-xs font-extrabold text-muted">💥 Tukang Banting</div>
              <div className="font-display text-xl text-coral truncate">
                {dorongSummary.tukangBanting?.name ?? '-'}
              </div>
              <div className="text-[11px] font-bold text-muted">
                {dorongSummary.tukangBanting?.statLabel ?? `${dorongSummary.totalKOs} total KO`}
              </div>
            </div>
            <div className="bg-white border-[2.5px] border-ink rounded-2xl p-3 shadow-brutal-xs">
              <div className="text-xs font-extrabold text-muted">🦘 Akrobat Lompat</div>
              <div className="font-display text-xl text-ink truncate">
                {dorongSummary.akrobatLompat?.name ?? '-'}
              </div>
              <div className="text-[11px] font-bold text-muted">
                {dorongSummary.akrobatLompat?.statLabel ?? `${dorongSummary.totalSlams} Ground Slam`}
              </div>
            </div>
            <div className="bg-white border-[2.5px] border-ink rounded-2xl p-3 shadow-brutal-xs">
              <div className="text-xs font-extrabold text-muted">💨 Korban Pertama</div>
              <div className="font-display text-xl text-ink truncate">
                {dorongSummary.korbanPertama?.name ?? '-'}
              </div>
              <div className="text-[11px] font-bold text-muted">
                {dorongSummary.korbanPertama?.statLabel ?? `${dorongSummary.totalSuperPushes} Super Push`}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Treasure Island Report for Rebut Receh 3D */}
      {recehSummary && (
        <div
          className="brutal-card bg-[#FFF4CC] p-6 space-y-4 text-center animate-brutal-pop"
          style={{ animationDelay: '180ms' }}
        >
          <span className="brutal-pill bg-white text-ink px-4 py-1 text-xs">
            🪙 LAPORAN PULAU HARTA 3D · {recehSummary.mapName.toUpperCase()} ({recehSummary.modeLabel.toUpperCase()})
          </span>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 pt-1">
            {recehSummary.awards.map((aw) => (
              <div
                key={aw.title}
                className="bg-white border-[2.5px] border-ink rounded-2xl p-3 shadow-brutal-xs"
              >
                <div className="text-xs font-extrabold text-muted">{aw.title}</div>
                <div className="font-display text-xl text-ink truncate">{aw.playerName}</div>
                <div className="text-[11px] font-bold text-muted">{aw.detail}</div>
              </div>
            ))}
          </div>
          <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
            <span className="brutal-pill bg-white text-ink px-3 py-1 text-xs">
              🪙 Koin Terkumpul: {recehSummary.totalCoinsCollected}
            </span>
            <span className="brutal-pill bg-white text-ink px-3 py-1 text-xs">
              🥷 Rampok Senggol: {recehSummary.totalSteals}
            </span>
            <span className="brutal-pill bg-white text-ink px-3 py-1 text-xs">
              📦 Peti Hancur: {recehSummary.totalCratesSmashed}
            </span>
            <span className="brutal-pill bg-white text-ink px-3 py-1 text-xs">
              💣 Ledakan Bom: {recehSummary.totalBombHits}
            </span>
          </div>
        </div>
      )}

      {/* Battle Arena Report for Tetris Battle 3D */}
      {tetrisSummary && (
        <div
          className="brutal-card bg-[#F3E8FF] p-6 space-y-4 text-center animate-brutal-pop"
          style={{ animationDelay: '180ms' }}
        >
          <span className="brutal-pill bg-white text-ink px-4 py-1 text-xs">
            🧱 LAPORAN TETRIS BATTLE 3D · {tetrisSummary.modeLabel.toUpperCase()} ({tetrisSummary.themeLabel.toUpperCase()})
          </span>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 pt-1">
            <div className="bg-white border-[2.5px] border-ink rounded-2xl p-3 shadow-brutal-xs">
              <div className="text-xs font-extrabold text-muted">👑 Raja Blok</div>
              <div className="font-display text-xl text-ink truncate">
                {tetrisSummary.kingOfBlocksName ?? '-'}
              </div>
              <div className="text-[11px] font-bold text-muted">
                {tetrisSummary.totalLinesCleared} baris terhapus
              </div>
            </div>
            <div className="bg-white border-[2.5px] border-ink rounded-2xl p-3 shadow-brutal-xs">
              <div className="text-xs font-extrabold text-muted">💥 Mesin Tetris</div>
              <div className="font-display text-xl text-coral truncate">
                {tetrisSummary.tetrisMachineName ?? '-'}
              </div>
              <div className="text-[11px] font-bold text-muted">
                {tetrisSummary.totalTetrises}× TETRIS 4-baris
              </div>
            </div>
            <div className="bg-white border-[2.5px] border-ink rounded-2xl p-3 shadow-brutal-xs">
              <div className="text-xs font-extrabold text-muted">💀 Pembantai KO</div>
              <div className="font-display text-xl text-ink truncate">
                {tetrisSummary.koSlayerName ?? '-'}
              </div>
              <div className="text-[11px] font-bold text-muted">
                {tetrisSummary.totalKOs} total KO
              </div>
            </div>
            <div className="bg-white border-[2.5px] border-ink rounded-2xl p-3 shadow-brutal-xs">
              <div className="text-xs font-extrabold text-muted">🔥 Raja Kombo</div>
              <div className="font-display text-xl text-ink truncate">
                {tetrisSummary.comboKingName ?? '-'}
              </div>
              <div className="text-[11px] font-bold text-muted">
                {tetrisSummary.totalGarbageSent} sampah dikirim
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Bom Kampung 3D Neighborhood Battle Report */}
      {bomSummary && (
        <div
          className="brutal-card bg-[#FFE8D6] p-6 space-y-4 text-center animate-brutal-pop"
          style={{ animationDelay: '180ms' }}
        >
          <span className="brutal-pill bg-white text-ink px-4 py-1 text-xs">
            💣 LAPORAN KAMPUNG · {bomSummary.arenaEmoji} {bomSummary.arenaName.toUpperCase()} (
            {bomSummary.mode === 'chaos' ? 'CHAOS MANIA' : 'BATTLE ROYALE'})
          </span>
          {bomSummary.awards.length > 0 && (
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2.5 pt-1">
              {bomSummary.awards.map((aw) => (
                <div
                  key={`${aw.title}-${aw.playerName}`}
                  className="bg-white border-[2.5px] border-ink rounded-2xl p-3 shadow-brutal-xs"
                >
                  <div className="text-xs font-extrabold text-muted">
                    {aw.emoji} {aw.title}
                  </div>
                  <div className="font-display text-xl text-ink truncate">{aw.playerName}</div>
                  <div className="text-[11px] font-bold text-muted">{aw.detail}</div>
                </div>
              ))}
            </div>
          )}
          <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
            <span className="brutal-pill bg-white text-ink px-3 py-1 text-xs">
              💥 Total Ledakan: {bomSummary.totalExplosions}
            </span>
            <span className="brutal-pill bg-white text-ink px-3 py-1 text-xs">
              ⚡ Ledakan Berantai: {bomSummary.totalChainReactions}
            </span>
            <span className="brutal-pill bg-white text-ink px-3 py-1 text-xs">
              ⏱ Durasi: {bomSummary.durationSec}d
            </span>
            {bomSummary.suddenDeathTriggered && (
              <span className="brutal-pill bg-coral text-ink px-3 py-1 text-xs">
                ⚠️ Sudden Death Tercapai!
              </span>
            )}
          </div>
        </div>
      )}

      {/* Lomba 17-an 3D Festival Obstacle Report */}
      {lombaSummary && (
        <div
          className="brutal-card bg-[#FFE5EC] p-6 space-y-4 text-center animate-brutal-pop"
          style={{ animationDelay: '180ms' }}
        >
          <span className="brutal-pill bg-white text-ink px-4 py-1 text-xs">
            🇮🇩 LAPORAN PANITIA 17-AN ·{' '}
            {lombaSummary.mode === 'turnamen'
              ? `TURNAMEN ${lombaSummary.stagesPlayed.length} BABAK`
              : `${lombaSummary.stagesPlayed[0]?.emoji ?? '🏃'} ${lombaSummary.stagesPlayed[0]?.name.toUpperCase() ?? 'LOMBA CEPAT'}`}
          </span>
          {lombaSummary.crownWinnerName && (
            <div className="inline-flex items-center gap-2 bg-yellow border-[2.5px] border-ink rounded-full px-4 py-1.5 font-display text-base text-ink shadow-brutal-xs">
              👑 Peraih Mahkota Emas: {lombaSummary.crownWinnerName}
            </div>
          )}
          {lombaSummary.awards.length > 0 && (
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2.5 pt-1">
              {lombaSummary.awards.map((aw) => (
                <div
                  key={`${aw.title}-${aw.playerName}`}
                  className="bg-white border-[2.5px] border-ink rounded-2xl p-3 shadow-brutal-xs"
                >
                  <div className="text-xs font-extrabold text-muted">
                    {aw.emoji} {aw.title}
                  </div>
                  <div className="font-display text-xl text-ink truncate">{aw.playerName}</div>
                  <div className="text-[11px] font-bold text-muted">{aw.detail}</div>
                </div>
              ))}
            </div>
          )}
          <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
            <span className="brutal-pill bg-white text-ink px-3 py-1 text-xs">
              💥 Total Dorongan: {lombaSummary.totalShoves}
            </span>
            <span className="brutal-pill bg-white text-ink px-3 py-1 text-xs">
              ⭐ Bintang 17-an: {lombaSummary.totalStars}
            </span>
            <span className="brutal-pill bg-white text-ink px-3 py-1 text-xs">
              🌊 Total Nyebur: {lombaSummary.totalFalls}
            </span>
            <span className="brutal-pill bg-white text-ink px-3 py-1 text-xs">
              ⏱ Durasi: {lombaSummary.durationSec}d
            </span>
          </div>
        </div>
      )}

      {/* Oper Mercon 3D Hot Potato Report */}
      {operSummary && (
        <div
          className="brutal-card bg-[#FFE5E5] p-6 space-y-4 text-center animate-brutal-pop"
          style={{ animationDelay: '180ms' }}
        >
          <span className="brutal-pill bg-white text-ink px-4 py-1 text-xs">
            💣 LAPORAN OPER MERCON · {operSummary.arenaEmoji} {operSummary.arenaName.toUpperCase()} (
            {operSummary.mode === 'panas' ? 'PANAS 90 DETIK' : 'ELIMINASI'})
          </span>
          {operSummary.awards.length > 0 && (
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2.5 pt-1">
              {operSummary.awards.map((aw) => (
                <div
                  key={`${aw.title}-${aw.playerName}`}
                  className="bg-white border-[2.5px] border-ink rounded-2xl p-3 shadow-brutal-xs"
                >
                  <div className="text-xs font-extrabold text-muted">
                    {aw.emoji} {aw.title}
                  </div>
                  <div className="font-display text-xl text-ink truncate">{aw.playerName}</div>
                  <div className="text-[11px] font-bold text-muted">{aw.detail}</div>
                </div>
              ))}
            </div>
          )}
          <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
            <span className="brutal-pill bg-white text-ink px-3 py-1 text-xs">
              🧨 Total Operan: {operSummary.totalPasses}
            </span>
            <span className="brutal-pill bg-white text-ink px-3 py-1 text-xs">
              🔥 Oper Nekat: {operSummary.totalClutchPasses}
            </span>
            <span className="brutal-pill bg-white text-ink px-3 py-1 text-xs">
              🎯 Lemparan Kena: {operSummary.totalThrowHits}
            </span>
            <span className="brutal-pill bg-white text-ink px-3 py-1 text-xs">
              💥 Ledakan: {operSummary.totalExplosions}
            </span>
          </div>
        </div>
      )}

      {/* Hujan Mortir 3D Survival Report */}
      {mortirSummary && (
        <div
          className="brutal-card bg-[#FFF0DD] p-6 space-y-4 text-center animate-brutal-pop"
          style={{ animationDelay: '180ms' }}
        >
          <span className="brutal-pill bg-white text-ink px-4 py-1 text-xs">
            ☄️ LAPORAN HUJAN MORTIR · {mortirSummary.arenaEmoji}{' '}
            {mortirSummary.arenaName.toUpperCase()} (
            {mortirSummary.mode === 'skor' ? 'SKOR 75 DETIK' : 'BERTAHAN HIDUP'})
          </span>
          {mortirSummary.awards.length > 0 && (
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2.5 pt-1">
              {mortirSummary.awards.map((aw) => (
                <div
                  key={`${aw.title}-${aw.playerName}`}
                  className="bg-white border-[2.5px] border-ink rounded-2xl p-3 shadow-brutal-xs"
                >
                  <div className="text-xs font-extrabold text-muted">
                    {aw.emoji} {aw.title}
                  </div>
                  <div className="font-display text-xl text-ink truncate">{aw.playerName}</div>
                  <div className="text-[11px] font-bold text-muted">{aw.detail}</div>
                </div>
              ))}
            </div>
          )}
          <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
            <span className="brutal-pill bg-white text-ink px-3 py-1 text-xs">
              🌊 Gelombang Maks: {mortirSummary.maxWaveReached}
            </span>
            <span className="brutal-pill bg-white text-ink px-3 py-1 text-xs">
              ☄️ Mortir Jatuh: {mortirSummary.totalMortarsDetonated}
            </span>
            <span className="brutal-pill bg-white text-ink px-3 py-1 text-xs">
              😱 Nyaris Kena: {mortirSummary.totalCloseCalls}
            </span>
            <span className="brutal-pill bg-white text-ink px-3 py-1 text-xs">
              😈 Sabotase: {mortirSummary.totalSabotages}
            </span>
          </div>
        </div>
      )}

      {/* Ubin Lava 3D Volcanic Party Report */}
      {ubinSummary && (
        <div
          className="brutal-card bg-[#FFEAE5] p-6 space-y-4 text-center animate-brutal-pop"
          style={{ animationDelay: '180ms' }}
        >
          <span className="brutal-pill bg-white text-ink px-4 py-1 text-xs">
            🌋 LAPORAN UBIN LAVA · {ubinSummary.arenaEmoji} {ubinSummary.arenaName.toUpperCase()} (
            {ubinSummary.modeLabel})
          </span>
          {ubinSummary.awards.length > 0 && (
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2.5 pt-1">
              {ubinSummary.awards.map((aw) => (
                <div
                  key={`${aw.title}-${aw.playerName}`}
                  className="bg-white border-[2.5px] border-ink rounded-2xl p-3 shadow-brutal-xs"
                >
                  <div className="text-xs font-extrabold text-muted">
                    {aw.emoji} {aw.title}
                  </div>
                  <div className="font-display text-xl text-ink truncate">{aw.playerName}</div>
                  <div className="text-[11px] font-bold text-muted">{aw.detail}</div>
                </div>
              ))}
            </div>
          )}
          <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
            <span className="brutal-pill bg-white text-ink px-3 py-1 text-xs">
              🏁 Babak: {ubinSummary.roundsPlayed}
            </span>
            <span className="brutal-pill bg-white text-ink px-3 py-1 text-xs">
              🧱 Ubin Runtuh: {ubinSummary.totalTilesBroken}
            </span>
            <span className="brutal-pill bg-white text-ink px-3 py-1 text-xs">
              😈 Sikut Lava: {ubinSummary.totalSabotages}
            </span>
            <span className="brutal-pill bg-white text-ink px-3 py-1 text-xs">
              💎 Permata: {ubinSummary.totalGems}
            </span>
          </div>
        </div>
      )}

      {/* Tarkam Bola 3D Match Scoreboard & Awards Report */}
      {tarkamSummary && (
        <div
          className="brutal-card bg-[#E6FAEE] p-6 space-y-4 text-center animate-brutal-pop"
          style={{ animationDelay: '180ms' }}
        >
          <span className="brutal-pill bg-white text-ink px-4 py-1 text-xs">
            ⚽ HASIL LAGA TARKAM · {tarkamSummary.arenaEmoji}{' '}
            {tarkamSummary.arenaName.toUpperCase()} ({tarkamSummary.modeLabel})
          </span>
          <div className="flex items-center justify-center gap-4 py-1">
            <div className="bg-[#FF3B30] text-white border-[3px] border-ink rounded-2xl px-5 py-2 shadow-brutal-xs">
              <div className="text-[11px] font-black uppercase">🔴 Tim Merah</div>
              <div className="font-display text-4xl leading-none">{tarkamSummary.redScore}</div>
            </div>
            <div className="font-display text-3xl text-ink">VS</div>
            <div className="bg-[#2563EB] text-white border-[3px] border-ink rounded-2xl px-5 py-2 shadow-brutal-xs">
              <div className="text-[11px] font-black uppercase">🔵 Tim Biru</div>
              <div className="font-display text-4xl leading-none">{tarkamSummary.blueScore}</div>
            </div>
          </div>
          <div className="font-display text-xl text-ink">
            {tarkamSummary.winnerTeam === 'red'
              ? '🏆 TIM MERAH JUARA TARKAM!'
              : tarkamSummary.winnerTeam === 'blue'
                ? '🏆 TIM BIRU JUARA TARKAM!'
                : '🤝 SKOR IMBANG! LAGA SENGIT!'}
            {tarkamSummary.isGoldenGoal ? ' ⚡ (GOLDEN GOAL!)' : ''}
          </div>
          {tarkamSummary.awards.length > 0 && (
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2.5 pt-1">
              {tarkamSummary.awards.map((aw) => (
                <div
                  key={`${aw.title}-${aw.playerName}`}
                  className="bg-white border-[2.5px] border-ink rounded-2xl p-3 shadow-brutal-xs"
                >
                  <div className="text-xs font-extrabold text-muted">
                    {aw.emoji} {aw.title}
                  </div>
                  <div className="font-display text-xl text-ink truncate">{aw.playerName}</div>
                  <div className="text-[11px] font-bold text-muted">{aw.detail}</div>
                </div>
              ))}
            </div>
          )}
          <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
            <span className="brutal-pill bg-white text-ink px-3 py-1 text-xs">
              ⚽ Total Gol: {tarkamSummary.totalGoals}
            </span>
            <span className="brutal-pill bg-white text-ink px-3 py-1 text-xs">
              🔥 Tendangan Api: {tarkamSummary.totalSuperKicks}
            </span>
            <span className="brutal-pill bg-white text-ink px-3 py-1 text-xs">
              💥 Tekel Sukses: {tarkamSummary.totalTackles}
            </span>
          </div>
        </div>
      )}

      {/* Kejar Kaleng 3D Downhill Chase Report */}
      {kejarSummary && (
        <div
          className="brutal-card bg-[#DBEAFE] p-6 space-y-4 text-center animate-brutal-pop"
          style={{ animationDelay: '180ms' }}
        >
          <span className="brutal-pill bg-white text-ink px-4 py-1 text-xs">
            🥤 LAPORAN KEJAR KALENG · {kejarSummary.stageEmoji}{' '}
            {kejarSummary.stageName.toUpperCase()} ({kejarSummary.modeLabel})
          </span>
          {kejarSummary.awards.length > 0 && (
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2.5 pt-1">
              {kejarSummary.awards.map((aw) => (
                <div
                  key={`${aw.title}-${aw.playerName}`}
                  className="bg-white border-[2.5px] border-ink rounded-2xl p-3 shadow-brutal-xs"
                >
                  <div className="text-xs font-extrabold text-muted">
                    {aw.emoji} {aw.title}
                  </div>
                  <div className="font-display text-xl text-ink truncate">{aw.playerName}</div>
                  <div className="text-[11px] font-bold text-muted">{aw.detail}</div>
                </div>
              ))}
            </div>
          )}
          <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
            <span className="brutal-pill bg-white text-ink px-3 py-1 text-xs">
              🏁 Finis: {kejarSummary.finishersCount}/{kejarSummary.totalPlayers} Pemain
            </span>
          </div>
        </div>
      )}

      {/* Benteng Rusuh 3D Obstacle Course Report */}
      {bentengSummary && (
        <div
          className="brutal-card bg-[#FEF3C7] p-6 space-y-4 text-center animate-brutal-pop"
          style={{ animationDelay: '180ms' }}
        >
          <span className="brutal-pill bg-white text-ink px-4 py-1 text-xs">
            🏯 LAPORAN BENTENG RUSUH · {bentengSummary.stageEmoji}{' '}
            {bentengSummary.stageName.toUpperCase()} ({bentengSummary.modeLabel})
          </span>
          {bentengSummary.awards.length > 0 && (
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2.5 pt-1">
              {bentengSummary.awards.map((aw) => (
                <div
                  key={`${aw.title}-${aw.playerName}`}
                  className="bg-white border-[2.5px] border-ink rounded-2xl p-3 shadow-brutal-xs"
                >
                  <div className="text-xs font-extrabold text-muted">
                    {aw.emoji} {aw.title}
                  </div>
                  <div className="font-display text-xl text-ink truncate">{aw.playerName}</div>
                  <div className="text-[11px] font-bold text-muted">{aw.detail}</div>
                </div>
              ))}
            </div>
          )}
          <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
            <span className="brutal-pill bg-white text-ink px-3 py-1 text-xs">
              👑 Tembus Gerbang Raja: {bentengSummary.finishersCount}/{bentengSummary.totalPlayers}{' '}
              Pemain
            </span>
          </div>
        </div>
      )}

      {/* Pindahan Rusuh 3D Moving Report */}
      {pindahanSummary && (
        <div
          className="brutal-card bg-[#FFEDD5] p-6 space-y-4 text-center animate-brutal-pop"
          style={{ animationDelay: '180ms' }}
        >
          <span className="brutal-pill bg-white text-ink px-4 py-1 text-xs">
            📦 LAPORAN PINDAHAN RUSUH · {pindahanSummary.stageEmoji}{' '}
            {pindahanSummary.stageName.toUpperCase()} ({pindahanSummary.modeLabel})
          </span>
          {pindahanSummary.awards.length > 0 && (
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2.5 pt-1">
              {pindahanSummary.awards.map((aw) => (
                <div
                  key={`${aw.title}-${aw.playerName}`}
                  className="bg-white border-[2.5px] border-ink rounded-2xl p-3 shadow-brutal-xs"
                >
                  <div className="text-xs font-extrabold text-muted">
                    {aw.emoji} {aw.title}
                  </div>
                  <div className="font-display text-xl text-ink truncate">{aw.playerName}</div>
                  <div className="text-[11px] font-bold text-muted">{aw.detail}</div>
                </div>
              ))}
            </div>
          )}
          <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
            {pindahanSummary.mode === 'rival' ? (
              <>
                <span className="brutal-pill bg-[#FED7AA] text-ink px-3 py-1 text-xs">
                  🚛 Truk Oranye: {pindahanSummary.teamDelivered[0]} barang ({pindahanSummary.teamScores[0]})
                </span>
                <span className="brutal-pill bg-[#BAE6FD] text-ink px-3 py-1 text-xs">
                  🚛 Truk Biru: {pindahanSummary.teamDelivered[1]} barang ({pindahanSummary.teamScores[1]})
                </span>
              </>
            ) : (
              <span className="brutal-pill bg-white text-ink px-3 py-1 text-xs">
                🚛 Terangkut: {pindahanSummary.totalDelivered}/{pindahanSummary.targetDelivered} Perabot ·{' '}
                {'⭐'.repeat(pindahanSummary.coopStars)}
              </span>
            )}
            <span className="brutal-pill bg-white text-ink px-3 py-1 text-xs">
              🪟 Kaca Diterobos: {pindahanSummary.windowsSmashed}
            </span>
          </div>
        </div>
      )}

      {/* Lampu Merah 3D Freeze-Tag Report */}
      {lampuSummary && (
        <div
          className="brutal-card bg-[#FFE4E6] p-6 space-y-4 text-center animate-brutal-pop"
          style={{ animationDelay: '180ms' }}
        >
          <span className="brutal-pill bg-white text-ink px-4 py-1 text-xs">
            🚦 LAPORAN LAMPU MERAH · {lampuSummary.stageEmoji}{' '}
            {lampuSummary.stageName.toUpperCase()} ({lampuSummary.modeLabel})
          </span>
          {lampuSummary.awards.length > 0 && (
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2.5 pt-1">
              {lampuSummary.awards.map((aw) => (
                <div
                  key={`${aw.title}-${aw.playerName}`}
                  className="bg-white border-[2.5px] border-ink rounded-2xl p-3 shadow-brutal-xs"
                >
                  <div className="text-xs font-extrabold text-muted">
                    {aw.emoji} {aw.title}
                  </div>
                  <div className="font-display text-xl text-ink truncate">{aw.playerName}</div>
                  <div className="text-[11px] font-bold text-muted">{aw.detail}</div>
                </div>
              ))}
            </div>
          )}
          <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
            <span className="brutal-pill bg-white text-ink px-3 py-1 text-xs">
              🏁 Finis: {lampuSummary.finishersCount}/{lampuSummary.totalPlayers} Pemain
            </span>
            <span className="brutal-pill bg-white text-ink px-3 py-1 text-xs">
              ⚡ Kena Laser: {lampuSummary.totalZaps}×
            </span>
            <span className="brutal-pill bg-white text-ink px-3 py-1 text-xs">
              😈 Tipuan Penjaga: {lampuSummary.fakeoutsTriggered}×
            </span>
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
          className="brutal-btn bg-coral hover:bg-coral-dark text-ink rounded-full px-9 py-4 min-h-[56px] text-2xl"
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
