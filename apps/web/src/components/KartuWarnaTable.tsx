import { useEffect, useMemo, useRef, useState } from 'react';
import {
  KARTU_COLORS,
  formatCardLabel,
  type KartuCard,
  type KartuCardColor,
  type KartuColor,
} from '@games-mabar/kartu-warna/config';
import type { KartuWarnaAction, KartuWarnaView } from '@games-mabar/kartu-warna/index';
import { playCue, triggerHaptic, unlockAudio } from '../lib/audio';
import { BlobAvatar } from './BlobAvatar';
import { SettingsToggles } from './TopBar';

interface KartuWarnaTableProps {
  roomCode: string;
  view: KartuWarnaView;
  turnSecondsLeft: number;
  turnTimeoutSec: number;
  disconnected: boolean;
  actionError: string | null;
  onAction: (action: KartuWarnaAction) => void;
  onLeave: () => void;
}

const COLOR_STYLES: Record<
  KartuColor,
  {
    bg: string;
    label: string;
    emoji: string;
    pillBg: string;
  }
> = {
  merah: { bg: '#FF6B4A', label: 'MERAH', emoji: '🔥', pillBg: 'bg-coral' },
  kuning: { bg: '#FFD23F', label: 'KUNING', emoji: '⚡', pillBg: 'bg-yellow' },
  hijau: { bg: '#2EC4B6', label: 'HIJAU', emoji: '🌿', pillBg: 'bg-mint' },
  biru: { bg: '#4CC9F0', label: 'BIRU', emoji: '💧', pillBg: 'bg-sky' },
};

function getCardColorHex(color: KartuCardColor): string {
  if (color === 'liar') return '#111111';
  return COLOR_STYLES[color].bg;
}

function getCardGlyph(card: KartuCard): { corner: string; center: string; sub: string } {
  switch (card.kind) {
    case 'angka':
      return {
        corner: String(card.value ?? 0),
        center: String(card.value ?? 0),
        sub: '',
      };
    case 'lewati':
      return { corner: '⊘', center: '⊘', sub: 'LEWATI' };
    case 'balik':
      return { corner: '⇄', center: '⇄', sub: 'BALIK' };
    case 'ambil2':
      return { corner: '+2', center: '+2', sub: 'AMBIL 2' };
    case 'gaspol':
      return { corner: '⚡', center: '⚡', sub: 'GASPOL' };
    case 'pilih_warna':
      return { corner: '★', center: '✦', sub: 'WARNA' };
    case 'pilih_warna_4':
      return { corner: '+4', center: '+4', sub: 'LIAR +4' };
  }
}

function PlayingCardFace({
  card,
  size = 'hand',
  tag,
}: {
  card: KartuCard;
  size?: 'hand' | 'table';
  tag?: string | null;
}) {
  const isWild = card.color === 'liar';
  const bgHex = getCardColorHex(card.color);
  const glyph = getCardGlyph(card);
  const isTable = size === 'table';

  return (
    <div
      className={`relative select-none rounded-2xl border-[3px] border-ink flex flex-col justify-between overflow-hidden ${
        isTable
          ? 'w-[106px] h-[148px] p-2 shadow-brutal'
          : 'w-[84px] h-[120px] p-1.5 shadow-brutal-sm'
      }`}
      style={{ backgroundColor: bgHex }}
    >
      {/* Top tag pill on playable cards */}
      {tag && (
        <span className="absolute -top-0.5 left-1/2 -translate-x-1/2 z-10 bg-yellow text-ink border-[2px] border-ink rounded-full px-1.5 py-0.2 text-[9px] font-black tracking-wide whitespace-nowrap">
          {tag}
        </span>
      )}

      {/* Inner framed face */}
      <div
        className={`w-full h-full rounded-xl border-[2px] border-ink flex flex-col justify-between p-1.5 ${
          isWild ? 'bg-[#1D1D1D] text-white' : 'bg-white/25 text-ink'
        }`}
      >
        {/* Top-left corner */}
        <div className="flex items-center justify-between leading-none">
          <span
            className={`font-display ${
              isTable ? 'text-lg' : 'text-sm'
            } ${isWild ? 'text-yellow' : 'text-ink'}`}
          >
            {glyph.corner}
          </span>
          {card.kind === 'gaspol' && (
            <span className="text-[10px] font-black bg-yellow text-ink px-1 rounded border border-ink">
              +1
            </span>
          )}
        </div>

        {/* Center artwork (original 4-color quadrants for wilds, bold neo-brutal badge for others) */}
        <div className="flex flex-col items-center justify-center my-auto">
          {isWild ? (
            <div className="relative flex items-center justify-center">
              <div
                className={`grid grid-cols-2 rounded-full overflow-hidden border-[2.5px] border-white ${
                  isTable ? 'w-14 h-14' : 'w-11 h-11'
                }`}
              >
                <span style={{ backgroundColor: '#FF6B4A' }} />
                <span style={{ backgroundColor: '#FFD23F' }} />
                <span style={{ backgroundColor: '#2EC4B6' }} />
                <span style={{ backgroundColor: '#4CC9F0' }} />
              </div>
              <span
                className={`absolute font-display text-ink bg-white border-[2px] border-ink rounded-full px-1.5 leading-tight ${
                  isTable ? 'text-xl' : 'text-base'
                }`}
              >
                {glyph.center}
              </span>
            </div>
          ) : (
            <div
              className={`rounded-full bg-cream border-[2.5px] border-ink flex items-center justify-center shadow-brutal-xs ${
                isTable ? 'w-14 h-14' : 'w-11 h-11'
              }`}
            >
              <span
                className={`font-display text-ink leading-none ${
                  isTable ? 'text-3xl' : 'text-2xl'
                }`}
              >
                {glyph.center}
              </span>
            </div>
          )}

          {glyph.sub && (
            <span
              className={`mt-1 font-black tracking-tight uppercase px-1.5 py-0.5 rounded-md border-[1.5px] border-ink leading-none ${
                isTable ? 'text-[10px]' : 'text-[9px]'
              } ${
                isWild
                  ? 'bg-yellow text-ink'
                  : card.kind === 'gaspol'
                    ? 'bg-ink text-yellow'
                    : 'bg-cream text-ink'
              }`}
            >
              {glyph.sub}
            </span>
          )}
        </div>

        {/* Bottom-right corner */}
        <div className="flex justify-end leading-none">
          <span
            className={`font-display rotate-180 ${
              isTable ? 'text-lg' : 'text-sm'
            } ${isWild ? 'text-yellow' : 'text-ink'}`}
          >
            {glyph.corner}
          </span>
        </div>
      </div>
    </div>
  );
}

export function KartuWarnaTable({
  roomCode,
  view,
  turnSecondsLeft,
  turnTimeoutSec,
  disconnected,
  actionError,
  onAction,
  onLeave,
}: KartuWarnaTableProps) {
  const [selectedCardId, setSelectedCardId] = useState<string | null>(null);
  const [wildModalCard, setWildModalCard] = useState<KartuCard | null>(null);
  const prevIsYourTurnRef = useRef<boolean>(false);

  // Vibrate & cue when turn arrives on this phone
  useEffect(() => {
    if (view.isYourTurn && !prevIsYourTurnRef.current && view.phase === 'playing') {
      triggerHaptic([35, 25, 45]);
      playCue('join');
    }
    prevIsYourTurnRef.current = view.isYourTurn;
  }, [view.isYourTurn, view.phase]);

  // Clear selection whenever hand changes or card is no longer playable
  useEffect(() => {
    if (!selectedCardId) return;
    const stillPlayable = view.myHand.find(
      (c) => c.id === selectedCardId && c.playable,
    );
    if (!stillPlayable) {
      setSelectedCardId(null);
    }
  }, [view.myHand, selectedCardId]);

  useEffect(() => {
    if (!view.isYourTurn || view.phase !== 'playing') {
      setWildModalCard(null);
    }
  }, [view.isYourTurn, view.phase]);

  const opponents = useMemo(
    () => view.players.filter((p) => p.id !== view.viewerId),
    [view.players, view.viewerId],
  );
  const me = useMemo(
    () => view.players.find((p) => p.id === view.viewerId),
    [view.players, view.viewerId],
  );
  const activePlayer = useMemo(
    () => view.players.find((p) => p.id === view.currentTurnPlayerId),
    [view.players, view.currentTurnPlayerId],
  );
  const selectedCard = useMemo(
    () => view.myHand.find((c) => c.id === selectedCardId && c.playable) ?? null,
    [view.myHand, selectedCardId],
  );
  const catchableTargets = useMemo(
    () => view.players.filter((p) => view.catchablePlayerIds.includes(p.id)),
    [view.players, view.catchablePlayerIds],
  );

  // Count how many cards of each color the player holds (for Wild Picker hint!)
  const colorCounts = useMemo(() => {
    const counts: Record<KartuColor, number> = {
      merah: 0,
      kuning: 0,
      hijau: 0,
      biru: 0,
    };
    for (const c of view.myHand) {
      if (wildModalCard && c.id === wildModalCard.id) continue;
      if (c.color !== 'liar') counts[c.color] += 1;
    }
    return counts;
  }, [view.myHand, wildModalCard]);

  const playSelectedCard = (card: KartuCard) => {
    unlockAudio();
    if (card.color === 'liar') {
      playCue('ui_click');
      setWildModalCard(card);
      return;
    }
    playCue(card.kind === 'gaspol' ? 'push' : 'coin');
    triggerHaptic(card.kind === 'gaspol' ? [40, 20, 60] : 30);
    setSelectedCardId(null);
    onAction({ type: 'play_card', cardId: card.id });
  };

  const handleCardTap = (card: KartuWarnaView['myHand'][number]) => {
    if (!card.playable) return;
    unlockAudio();
    if (selectedCardId === card.id) {
      // Second tap on already-selected card plays it immediately
      playSelectedCard(card);
    } else {
      playCue('ui_click');
      triggerHaptic(15);
      setSelectedCardId(card.id);
    }
  };

  const handleChooseWildColor = (color: KartuColor) => {
    if (!wildModalCard) return;
    unlockAudio();
    playCue('coin');
    triggerHaptic([30, 20, 40]);
    const cardId = wildModalCard.id;
    setWildModalCard(null);
    setSelectedCardId(null);
    onAction({ type: 'play_card', cardId, chosenColor: color });
  };

  const activeColorStyle = COLOR_STYLES[view.activeColor];
  const timerRatio = Math.max(0, Math.min(1, turnSecondsLeft / Math.max(1, turnTimeoutSec)));
  const ringCircumference = 2 * Math.PI * 22;
  const ringOffset = ringCircumference * (1 - timerRatio);

  // BETWEEN-ROUND SUMMARY SCREEN (Matches design/kartu_warna_hasil_ronde_poin)
  if (view.phase === 'round_over' && view.latestRoundSummary) {
    const summary = view.latestRoundSummary;
    const sortedStandings = [...view.players].sort((a, b) => b.score - a.score);

    return (
      <div className="min-h-[100dvh] bg-cream flex flex-col pt-safe pb-safe px-4 py-4 animate-stage-enter">
        <div className="max-w-md mx-auto w-full flex flex-col gap-3.5 flex-1">
          <div className="flex items-center justify-between gap-2">
            <span className="brutal-pill bg-yellow text-ink px-3 py-1 font-display text-sm">
              🃏 HASIL RONDE {summary.round} · {roomCode}
            </span>
            <SettingsToggles compact />
          </div>

          {/* Winner Spotlight */}
          <div className="brutal-card bg-yellow p-5 text-center space-y-1.5 animate-podium-rise">
            <div className="text-4xl">🏆</div>
            <h1 className="font-display text-3xl text-ink leading-tight">
              {summary.winnerName} Habisin Kartu!
            </h1>
            <div className="inline-block brutal-pill bg-white text-ink px-3.5 py-1 font-display text-lg">
              +{summary.pointsEarned} POIN RONDE INI
            </div>
            <p className="text-xs font-extrabold text-ink/80">
              Target menang: {view.targetScore} poin
            </p>
          </div>

          {/* Remaining cards & Standings */}
          <div className="brutal-card p-4 space-y-2.5">
            <h2 className="font-display text-lg text-ink">Klasemen & Sisa Kartu</h2>
            <div className="space-y-2">
              {sortedStandings.map((p, idx) => {
                const rem = summary.remainingByPlayer.find((r) => r.playerId === p.id);
                return (
                  <div
                    key={p.id}
                    className={`border-[2.5px] border-ink rounded-2xl px-3 py-2 flex items-center justify-between gap-2 ${
                      p.id === summary.winnerId ? 'bg-[#D8F9F5]' : 'bg-cream'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span className="font-display text-lg text-ink w-6">#{idx + 1}</span>
                      <div
                        className="w-9 h-9 rounded-xl border-[2px] border-ink flex items-center justify-center shrink-0"
                        style={{ backgroundColor: p.color }}
                      >
                        <BlobAvatar avatar={p.avatar} size={28} />
                      </div>
                      <div className="min-w-0">
                        <div className="font-extrabold text-sm text-ink truncate">
                          {p.isBot ? '🤖 ' : ''}
                          {p.name} {p.id === view.viewerId ? '(Kamu)' : ''}
                        </div>
                        <div className="text-[11px] font-bold text-muted">
                          {rem && rem.cardCount === 0
                            ? '🎉 Kartu habis!'
                            : `Sisa ${rem?.cardCount ?? 0} kartu (${rem?.handPoints ?? 0} poin)`}
                        </div>
                      </div>
                    </div>
                    <span className="font-display text-xl text-ink shrink-0">
                      {p.score}/{view.targetScore}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Statistik Rusuh Ronde Ini */}
          <div className="brutal-card bg-cream-dim p-4 space-y-2">
            <h2 className="font-display text-base text-ink">🔥 Statistik Rusuh Ronde Ini</h2>
            <div className="grid grid-cols-2 gap-2 text-xs font-extrabold">
              <div className="bg-white border-[2px] border-ink rounded-xl p-2.5 flex items-center justify-between">
                <span>Kartu +4 Liar</span>
                <span className="font-display text-lg text-coral-dark">
                  {summary.stats.wild4Played}x
                </span>
              </div>
              <div className="bg-white border-[2px] border-ink rounded-xl p-2.5 flex items-center justify-between">
                <span>Kartu Gaspol</span>
                <span className="font-display text-lg text-coral-dark">
                  {summary.stats.gaspolPlayed}x
                </span>
              </div>
              <div className="bg-white border-[2px] border-ink rounded-xl p-2.5 flex items-center justify-between">
                <span>Lewati Dipakai</span>
                <span className="font-display text-lg text-ink">
                  {summary.stats.skipsPlayed}x
                </span>
              </div>
              <div className="bg-white border-[2px] border-ink rounded-xl p-2.5 flex items-center justify-between">
                <span>Kena Tangkap!</span>
                <span className="font-display text-lg text-coral-dark">
                  {summary.stats.caughtCount}x
                </span>
              </div>
            </div>
          </div>

          <div className="space-y-2 pt-1 mt-auto">
            <button
              type="button"
              onClick={() => {
                unlockAudio();
                playCue('go');
                onAction({ type: 'next_round' });
              }}
              className="brutal-btn w-full bg-coral hover:bg-coral-dark text-ink rounded-full py-4 min-h-[56px] text-xl cursor-pointer"
            >
              ➡️ RONDE BERIKUTNYA ({turnSecondsLeft}d)
            </button>
            <button
              type="button"
              onClick={onLeave}
              className="brutal-btn w-full bg-white text-ink rounded-full py-3 min-h-[48px] text-sm cursor-pointer"
            >
              Keluar dari Room
            </button>
          </div>
        </div>
      </div>
    );
  }

  // MAIN PLAYING TABLE (Matches design/kartu_warna_meja_permainan_giliran_kamu)
  return (
    <div className="min-h-[100dvh] bg-cream flex flex-col pt-safe pb-safe pl-safe pr-safe overflow-x-hidden">
      {/* Top Status Bar: Round, Direction, Active Color, Settings */}
      <header className="sticky top-0 z-30 bg-cream/95 border-b-[2.5px] border-ink px-3 py-2 land:py-1">
        <div className="max-w-md land:max-w-3xl mx-auto flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 flex-wrap">
            <span className="brutal-pill bg-white text-ink px-2.5 py-1 font-display text-xs">
              RONDE {view.round}
            </span>
            <span
              className="brutal-pill bg-cream-dim text-ink px-2.5 py-1 text-[11px] font-black"
              title="Arah giliran saat ini"
            >
              {view.direction === 1 ? '↻ Searah Jam' : '↺ Lawan Arah'}
            </span>
            <span
              className={`brutal-pill ${activeColorStyle.pillBg} text-ink px-2.5 py-1 text-[11px] font-black`}
            >
              {activeColorStyle.emoji} {activeColorStyle.label}
            </span>
          </div>
          <SettingsToggles compact showLandscape />
        </div>
      </header>

      <main className="max-w-md land:max-w-3xl mx-auto w-full px-3 pt-2.5 pb-4 land:pt-1.5 land:pb-2 flex flex-col gap-2.5 land:gap-1.5 flex-1">
        {disconnected && (
          <div
            role="status"
            className="bg-[#FFDAD6] border-[3px] border-ink rounded-2xl p-2.5 text-center text-xs font-extrabold text-[#93000A]"
          >
            📡 Terputus, nyambung lagi...
          </div>
        )}

        {/* TOP OPPONENTS STRIP */}
        <section aria-label="Daftar lawan" className="flex gap-2 overflow-x-auto pb-1 -mx-1 px-1">
          {opponents.map((opp) => {
            const isTheirTurn = opp.id === view.currentTurnPlayerId;
            return (
              <div
                key={opp.id}
                className={`shrink-0 min-w-[92px] border-[2.5px] border-ink rounded-2xl px-2.5 py-2 transition-transform ${
                  isTheirTurn
                    ? 'bg-yellow shadow-brutal-sm -translate-y-0.5'
                    : 'bg-white shadow-brutal-xs'
                }`}
              >
                <div className="flex items-center gap-1.5">
                  <div
                    className="w-7 h-7 rounded-lg border-[2px] border-ink flex items-center justify-center shrink-0"
                    style={{ backgroundColor: opp.color }}
                  >
                    <BlobAvatar avatar={opp.avatar} size={22} />
                  </div>
                  <div className="min-w-0">
                    <div className="font-extrabold text-[11px] text-ink truncate max-w-[54px]">
                      {opp.isBot ? '🤖' : ''}
                      {opp.name}
                    </div>
                    <div className="text-[11px] font-black text-ink">
                      {opp.cardCount}🎴 · {opp.score}p
                    </div>
                  </div>
                </div>
                {opp.catchable && (
                  <div className="mt-1 text-center bg-coral text-ink border-[1.5px] border-ink rounded-full px-1.5 py-0.5 text-[9px] font-black animate-pulse">
                    ⚠️ SISA 1!
                  </div>
                )}
                {!opp.catchable && opp.cardCount === 1 && opp.declaredTinggalSatu && (
                  <div className="mt-1 text-center bg-mint text-ink border-[1.5px] border-ink rounded-full px-1.5 py-0.5 text-[9px] font-black">
                    🔔 SISA 1
                  </div>
                )}
              </div>
            );
          })}
        </section>

        {/* TURN BANNER + TIMER RING */}
        <section className="flex items-center justify-between gap-2 px-1">
          <div
            className={`flex-1 border-[3px] border-ink rounded-2xl px-3.5 py-2 shadow-brutal-sm ${
              view.isYourTurn ? 'bg-yellow -rotate-[0.6deg]' : 'bg-white'
            }`}
          >
            <div className="font-display text-lg text-ink leading-tight">
              {view.isYourTurn
                ? '⚡ GILIRAN KAMU!'
                : `⏳ Giliran ${activePlayer?.name ?? 'Pemain'}...`}
            </div>
            <div className="text-[11px] font-extrabold text-ink/80">
              {view.canChallengeWild4 && view.wild4ChallengeInfo
                ? `${view.wild4ChallengeInfo.playedByName} lempar +4! Pilih Terima +4 atau Tantang!`
                : view.pendingDraw > 0 && view.isYourTurn
                  ? `Kena tumpukan +${view.pendingDraw}! Tumpuk balik atau ambil kartu.`
                  : view.canPassAfterDraw
                    ? 'Kartu baru bisa dipakai! Lempar sekarang atau Lewati.'
                    : view.starterWildAnyColor && view.isYourTurn
                      ? 'Kartu pembuka Liar — bebas pilih kartu warna apa saja!'
                      : me
                        ? `Poin kamu: ${me.score}/${view.targetScore} • ${me.cardCount}/${view.maxHandSize} kartu`
                        : ''}
            </div>
          </div>

          {/* Circular Turn Timer Ring */}
          <div
            className="relative w-14 h-14 shrink-0 flex items-center justify-center bg-white border-[3px] border-ink rounded-full shadow-brutal-xs"
            aria-label={`Sisa waktu giliran ${turnSecondsLeft} detik`}
          >
            <svg className="w-12 h-12 -rotate-90" viewBox="0 0 52 52">
              <circle
                cx="26"
                cy="26"
                r="22"
                fill="none"
                stroke="#EAE3CE"
                strokeWidth="5"
              />
              <circle
                cx="26"
                cy="26"
                r="22"
                fill="none"
                stroke={turnSecondsLeft <= 5 ? '#FF6B4A' : '#2EC4B6'}
                strokeWidth="5"
                strokeLinecap="round"
                strokeDasharray={ringCircumference}
                strokeDashoffset={ringOffset}
              />
            </svg>
            <span
              className={`absolute font-display text-lg ${
                turnSecondsLeft <= 5 ? 'text-coral-dark' : 'text-ink'
              }`}
            >
              {turnSecondsLeft}
            </span>
          </div>
        </section>

        {/* CENTER TABLE ARENA: Draw Pile + Discard Pile */}
        <section className="brutal-card bg-[#F7EED3] px-4 py-4 flex flex-col items-center gap-3 relative">
          {view.pendingDraw > 0 && (
            <div className="brutal-pill bg-coral text-ink px-3 py-1 text-xs font-black">
              🔥 HUKUMAN TUMPUK: AMBIL +{view.pendingDraw}
            </div>
          )}

          <div className="flex items-center justify-center gap-6 w-full">
            {/* Draw Pile ("Tumpukan") */}
            <button
              type="button"
              disabled={!view.canDraw}
              onClick={() => {
                unlockAudio();
                playCue('ui_click');
                triggerHaptic(25);
                setSelectedCardId(null);
                onAction({ type: 'draw_card' });
              }}
              aria-label={
                view.pendingDraw > 0
                  ? `Ambil ${view.pendingDraw} kartu hukuman`
                  : 'Ambil 1 kartu dari tumpukan'
              }
              className={`relative w-[100px] h-[144px] rounded-2xl border-[3px] border-ink bg-ink text-cream flex flex-col items-center justify-center gap-1.5 shadow-brutal transition-transform cursor-pointer disabled:opacity-55 disabled:cursor-not-allowed ${
                view.canDraw ? 'hover:-translate-y-1 active:translate-y-0.5 ring-4 ring-yellow' : ''
              }`}
            >
              <span className="font-display text-3xl text-yellow tracking-wider">KW</span>
              <span className="bg-coral text-ink border-[2px] border-cream rounded-full px-2.5 py-0.5 text-[11px] font-black">
                {view.pendingDraw > 0 ? `AMBIL +${view.pendingDraw}` : 'AMBIL +1'}
              </span>
              <span className="text-[10px] font-extrabold text-cream/80">
                Sisa {view.drawPileCount}
              </span>
            </button>

            {/* Discard Pile ("Buangan") */}
            <div className="flex flex-col items-center gap-1.5">
              <div className="rotate-[3deg]">
                <PlayingCardFace card={view.topCard} size="table" />
              </div>
              <span className="text-[10px] font-black uppercase tracking-wider text-ink/75">
                Kartu Aktif
              </span>
            </div>
          </div>

          {/* Official Wild +4 Challenge Prompt */}
          {view.canChallengeWild4 && view.wild4ChallengeInfo && (
            <div className="w-full bg-yellow border-[3px] border-ink rounded-2xl p-3 shadow-brutal-sm space-y-2.5">
              <div className="text-center">
                <div className="font-display text-base text-ink">
                  ⚡ Kena +4 dari {view.wild4ChallengeInfo.playedByName}!
                </div>
                <p className="text-[11px] font-extrabold text-ink/85">
                  Curiga dia sebenarnya punya warna{' '}
                  <strong>{COLOR_STYLES[view.wild4ChallengeInfo.previousColor].label}</strong>?
                  Kalau bohong dia ambil 4, kalau jujur kamu ambil 6!
                </p>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => {
                    unlockAudio();
                    playCue('push');
                    triggerHaptic([50, 25, 50]);
                    setSelectedCardId(null);
                    onAction({ type: 'challenge_wild4' });
                  }}
                  className="brutal-btn bg-coral text-ink rounded-full py-2.5 px-3 min-h-[48px] text-sm cursor-pointer"
                >
                  🕵️ TANTANG +4!
                </button>
                <button
                  type="button"
                  onClick={() => {
                    unlockAudio();
                    playCue('ui_click');
                    triggerHaptic(30);
                    setSelectedCardId(null);
                    onAction({ type: 'draw_card' });
                  }}
                  className="brutal-btn bg-white text-ink rounded-full py-2.5 px-3 min-h-[48px] text-sm cursor-pointer"
                >
                  😬 TERIMA +4
                </button>
              </div>
            </div>
          )}

          {/* Pass After Draw Button */}
          {view.canPassAfterDraw && (
            <button
              type="button"
              onClick={() => {
                unlockAudio();
                playCue('ui_click');
                setSelectedCardId(null);
                onAction({ type: 'pass_after_draw' });
              }}
              className="brutal-btn w-full bg-white text-ink rounded-full py-2.5 min-h-[48px] text-sm cursor-pointer"
            >
              ⏭️ Simpan Kartu & Lewati Giliran
            </button>
          )}
        </section>

        {/* TINGGAL SATU! & TANGKAP! ACTION BUTTONS */}
        <section className="flex flex-wrap gap-2">
          <button
            type="button"
            disabled={!view.canCallTinggalSatu}
            onClick={() => {
              unlockAudio();
              playCue('go');
              triggerHaptic([45, 25, 45]);
              onAction({ type: 'call_tinggal_satu' });
            }}
            className={`brutal-btn flex-1 rounded-full py-2.5 px-4 min-h-[50px] text-base cursor-pointer ${
              view.declaredTinggalSatu
                ? 'bg-mint text-ink'
                : view.canCallTinggalSatu
                  ? 'bg-yellow text-ink ring-4 ring-coral'
                  : 'bg-white text-muted opacity-55'
            }`}
          >
            {view.declaredTinggalSatu ? '✅ TINGGAL SATU AMAN!' : '🔔 TINGGAL SATU!'}
          </button>

          {catchableTargets.map((target) => (
            <button
              key={target.id}
              type="button"
              onClick={() => {
                unlockAudio();
                playCue('push');
                triggerHaptic([60, 30, 60]);
                onAction({ type: 'catch_tinggal_satu', targetPlayerId: target.id });
              }}
              className="brutal-btn flex-1 bg-coral text-ink rounded-full py-2.5 px-4 min-h-[50px] text-base cursor-pointer animate-pulse"
            >
              🚨 TANGKAP {target.name.toUpperCase()}! (+2)
            </button>
          ))}
        </section>

        {actionError && (
          <div
            role="alert"
            className="bg-[#FFDAD6] border-[2.5px] border-ink rounded-xl px-3 py-2 text-xs font-extrabold text-[#93000A]"
          >
            ⚠️ {actionError}
          </div>
        )}

        {/* SELECTED CARD CONFIRMATION BAR (Tap-to-select, tap-to-play!) */}
        {selectedCard && (
          <div className="bg-yellow border-[3px] border-ink rounded-2xl p-2.5 shadow-brutal-sm flex items-center justify-between gap-2">
            <div className="min-w-0">
              <div className="text-[10px] font-black uppercase text-ink/75">Kartu Dipilih</div>
              <div className="font-display text-base text-ink truncate">
                {formatCardLabel(selectedCard)}
              </div>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => setSelectedCardId(null)}
                className="min-h-[48px] px-3 rounded-full bg-white border-[2.5px] border-ink font-extrabold text-xs cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={() => playSelectedCard(selectedCard)}
                className="brutal-btn bg-coral text-ink rounded-full px-4 min-h-[48px] text-sm cursor-pointer"
              >
                🎯 LEMPAR!
              </button>
            </div>
          </div>
        )}

        {/* BOTTOM SCROLLABLE CARD FAN */}
        <section aria-label="Kartu di tangan kamu" className="mt-auto pt-1">
          <div className="flex items-center justify-between px-1 mb-1.5">
            <span
              className={`text-xs font-black uppercase ${
                view.myHand.length >= view.maxHandSize ? 'text-coral-dark' : 'text-ink'
              }`}
            >
              Kartu Kamu ({view.myHand.length}/{view.maxHandSize})
              {view.myHand.length >= view.maxHandSize ? ' · PENUH!' : ''}
            </span>
            <span className="text-[11px] font-bold text-muted">
              Ketuk kartu untuk pilih, ketuk lagi untuk lempar
            </span>
          </div>

          <div className="flex items-end gap-1.5 overflow-x-auto pt-6 pb-3 px-2 -mx-1">
            {view.myHand.map((card, idx) => {
              const isSelected = selectedCardId === card.id;
              const centerOffset = idx - (view.myHand.length - 1) / 2;
              const tiltDeg = Math.max(-5, Math.min(5, centerOffset * 1.4));
              const tag = card.isJustDrawn
                ? 'BARU!'
                : card.playable
                  ? card.kind === 'gaspol'
                    ? 'GASPOL!'
                    : card.color === 'liar'
                      ? 'LIAR'
                      : 'COCOK!'
                  : null;

              return (
                <button
                  key={card.id}
                  type="button"
                  disabled={!card.playable}
                  onClick={() => handleCardTap(card)}
                  aria-label={`${formatCardLabel(card)}${card.playable ? ', bisa dimainkan' : ', belum cocok'}`}
                  aria-pressed={isSelected}
                  style={{
                    transform: isSelected
                      ? 'translateY(-18px) scale(1.06)'
                      : card.playable
                        ? `translateY(-6px) rotate(${tiltDeg}deg)`
                        : `rotate(${tiltDeg}deg)`,
                  }}
                  className={`shrink-0 transition-transform duration-150 rounded-2xl focus:outline-none focus-visible:ring-4 focus-visible:ring-sky ${
                    card.playable
                      ? 'cursor-pointer opacity-100'
                      : 'cursor-not-allowed opacity-45 grayscale-[20%]'
                  } ${isSelected ? 'z-20 ring-4 ring-yellow' : 'z-10'}`}
                >
                  <PlayingCardFace card={card} size="hand" tag={tag} />
                </button>
              );
            })}
          </div>
        </section>

        {/* LIVE ACTION TOAST FOOTER */}
        {view.lastActionSummary && (
          <div className="bg-white border-[2px] border-ink rounded-xl px-3 py-2 text-xs font-extrabold text-ink text-center shadow-brutal-xs">
            💬 {view.lastActionSummary}
          </div>
        )}
      </main>

      {/* WILD COLOR PICKER MODAL (Matches design/kartu_warna_pilih_warna_kartu_liar) */}
      {wildModalCard && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Pilih warna untuk kartu liar"
          className="fixed inset-0 z-50 bg-ink/70 flex items-end sm:items-center justify-center p-4"
        >
          <div className="brutal-card bg-cream w-full max-w-sm p-5 space-y-4 animate-stage-enter">
            <div className="text-center space-y-1">
              <span className="brutal-pill bg-yellow text-ink px-3 py-0.5 text-xs">
                🌈 {formatCardLabel(wildModalCard).toUpperCase()}
              </span>
              <h2 className="font-display text-2xl text-ink">Mau Ganti Warna Apa?</h2>
              <p className="text-xs font-bold text-muted">
                Sisa waktu giliran: <strong>{turnSecondsLeft} detik</strong>
              </p>
            </div>

            <div className="grid grid-cols-2 gap-3">
              {KARTU_COLORS.map((color) => {
                const style = COLOR_STYLES[color];
                const count = colorCounts[color];
                return (
                  <button
                    key={color}
                    type="button"
                    onClick={() => handleChooseWildColor(color)}
                    style={{ backgroundColor: style.bg }}
                    className="border-[3px] border-ink rounded-2xl p-4 min-h-[96px] shadow-brutal flex flex-col items-center justify-center gap-1 cursor-pointer active:translate-y-0.5"
                  >
                    <span className="text-2xl">{style.emoji}</span>
                    <span className="font-display text-xl text-ink">{style.label}</span>
                    <span className="bg-white/90 text-ink border-[1.5px] border-ink rounded-full px-2 py-0.5 text-[10px] font-black">
                      {count > 0 ? `⭐ Punya ${count} kartu` : 'Kosong (0)'}
                    </span>
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              onClick={() => setWildModalCard(null)}
              className="brutal-btn w-full bg-white text-ink rounded-full py-3 min-h-[48px] text-sm cursor-pointer"
            >
              Batal
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
