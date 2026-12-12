import { useEffect, useMemo, useRef, useState } from 'react';
import type {
  SiapaCepuAction,
  SiapaCepuRole,
  SiapaCepuView,
} from '@games-mabar/siapa-cepu/index';
import { playCue, triggerHaptic, unlockAudio } from '../lib/audio';
import { BlobAvatar } from './BlobAvatar';
import { SettingsToggles } from './TopBar';

interface SiapaCepuTableProps {
  roomCode: string;
  view: SiapaCepuView;
  turnSecondsLeft: number;
  disconnected: boolean;
  actionError: string | null;
  onAction: (action: SiapaCepuAction) => void;
  onLeave: () => void;
}

function roleBadge(role: SiapaCepuRole): { label: string; bg: string } {
  switch (role) {
    case 'warga':
      return { label: '🏡 WARGA', bg: 'bg-mint' };
    case 'cepu':
      return { label: '🕵️ CEPU', bg: 'bg-coral text-white' };
    case 'nyimak':
      return { label: '👻 NYIMAK', bg: 'bg-[#D8B4FE]' };
  }
}

export function SiapaCepuTable({
  roomCode,
  view,
  turnSecondsLeft,
  disconnected,
  actionError,
  onAction,
  onLeave,
}: SiapaCepuTableProps) {
  const [wordVisible, setWordVisible] = useState(false);
  const [clueInput, setClueInput] = useState('');
  const [nyimakInput, setNyimakInput] = useState('');
  const [selectedVoteId, setSelectedVoteId] = useState<string | null>(null);
  const prevPhaseRef = useRef(view.phase);
  const prevTurnRef = useRef(view.isYourTurn);

  // Audio/haptic notifications on phase & turn transitions
  useEffect(() => {
    if (prevPhaseRef.current !== view.phase) {
      if (view.phase === 'vote') {
        playCue('countdown');
        triggerHaptic([35, 25, 35]);
      } else if (view.phase === 'reveal' || view.phase === 'nyimak_guess') {
        playCue('bomb');
        triggerHaptic([60, 40, 60]);
      }
      setSelectedVoteId(null);
      prevPhaseRef.current = view.phase;
    }
  }, [view.phase]);

  useEffect(() => {
    if (!prevTurnRef.current && view.isYourTurn && view.phase === 'clue') {
      playCue('ui_click');
      triggerHaptic([30, 20, 30]);
    }
    prevTurnRef.current = view.isYourTurn;
  }, [view.isYourTurn, view.phase]);

  const currentSpeaker = useMemo(
    () => view.players.find((p) => p.id === view.currentTurnPlayerId),
    [view.players, view.currentTurnPlayerId],
  );

  const currentRoundClues = useMemo(
    () => view.clues.filter((c) => c.round === view.round),
    [view.clues, view.round],
  );

  const pastRoundClues = useMemo(
    () => view.clues.filter((c) => c.round < view.round),
    [view.clues, view.round],
  );

  const votableTargets = useMemo(
    () => view.players.filter((p) => p.alive && p.id !== view.viewerId),
    [view.players, view.viewerId],
  );

  const handleSubmitClue = (e: React.FormEvent) => {
    e.preventDefault();
    if (!view.canSubmitClue || clueInput.trim().length < 2) return;
    unlockAudio();
    playCue('ui_click');
    onAction({ type: 'submit_clue', text: clueInput.trim(), spoken: false });
    setClueInput('');
  };

  const handleSpokenClue = () => {
    if (!view.canSubmitClue) return;
    unlockAudio();
    playCue('ui_click');
    onAction({ type: 'submit_clue', text: '🎙️ Sudah ucap langsung', spoken: true });
    setClueInput('');
  };

  const handleConfirmVote = () => {
    if (!view.canVote || !selectedVoteId) return;
    unlockAudio();
    playCue('go');
    onAction({ type: 'cast_vote', targetPlayerId: selectedVoteId });
  };

  const handleNyimakGuess = (e: React.FormEvent) => {
    e.preventDefault();
    if (!view.canNyimakGuess || !nyimakInput.trim()) return;
    unlockAudio();
    playCue('go');
    onAction({ type: 'nyimak_guess', guess: nyimakInput.trim() });
    setNyimakInput('');
  };

  return (
    <div className="min-h-[100dvh] overflow-x-hidden bg-cream flex flex-col pt-safe pb-safe pl-safe pr-safe animate-stage-enter">
      {/* Compact Sticky Header */}
      <header className="sticky top-0 z-30 bg-cream/95 border-b-[2.5px] border-ink px-3.5 py-2 land:py-1.5">
        <div className="max-w-md md:max-w-4xl land:max-w-4xl mx-auto flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 flex-wrap">
            <span className="brutal-pill bg-coral text-white px-2.5 py-0.5 font-display text-xs sm:text-sm">
              🕵️ RONDE {view.round}
            </span>
            <span className="brutal-pill bg-yellow text-ink px-2.5 py-0.5 text-[11px] font-black">
              {view.aliveCount} Hidup · {view.cepuRemainingCount} Cepu
              {view.nyimakRemainingCount > 0 ? ` · ${view.nyimakRemainingCount} Nyimak` : ''}
            </span>
            <span className="hidden sm:inline-flex brutal-pill bg-white text-ink px-2 py-0.5 text-[11px]">
              {roomCode}
            </span>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <span
              className={`brutal-pill px-2.5 py-0.5 font-display text-sm ${
                turnSecondsLeft <= 7 ? 'bg-coral text-white animate-pulse' : 'bg-sky text-ink'
              }`}
            >
              ⏱ {turnSecondsLeft}d
            </span>
            <SettingsToggles compact showLandscape />
          </div>
        </div>
      </header>

      <main className="max-w-md md:max-w-4xl land:max-w-4xl mx-auto w-full px-3.5 py-3 land:py-2 flex-1 flex flex-col gap-3 md:grid md:grid-cols-12 md:gap-4 land:grid land:grid-cols-12 land:gap-3">
        {disconnected && (
          <div
            role="status"
            className="md:col-span-12 land:col-span-12 bg-[#FFDAD6] border-[3px] border-ink rounded-2xl p-2.5 text-center text-xs font-extrabold text-[#93000A]"
          >
            📡 Terputus, menyambung ulang...
          </div>
        )}

        {/* LEFT COLUMN (Portrait top / Tablet & Landscape col-span-5): Secret Card + Phase Action */}
        <div className="md:col-span-5 land:col-span-5 flex flex-col gap-3 land:gap-2">
          {/* Secret Word Card (Tap to peek — protects against shoulder-peeking!) */}
          <button
            type="button"
            onClick={() => {
              unlockAudio();
              playCue('ui_click');
              triggerHaptic(20);
              setWordVisible((v) => !v);
            }}
            className={`w-full text-left border-[3px] border-ink rounded-2xl p-3.5 land:p-2.5 shadow-brutal-sm transition-colors cursor-pointer ${
              wordVisible
                ? view.isNyimak
                  ? 'bg-[#E9D5FF]'
                  : 'bg-yellow'
                : 'bg-[#1D2134] text-white'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <span
                className={`text-[11px] font-black uppercase tracking-wide ${
                  wordVisible ? 'text-ink' : 'text-yellow'
                }`}
              >
                {wordVisible
                  ? view.isNyimak
                    ? '👻 PERAN RAHASIAMU'
                    : `🔓 KATA RAHASIAMU · ${view.categoryLabel}`
                  : '🔒 KATA RAHASIA TERSEMBUNYI'}
              </span>
              <span
                className={`px-2 py-0.5 rounded-full border-[2px] border-ink text-[10px] font-black ${
                  wordVisible ? 'bg-white text-ink' : 'bg-yellow text-ink'
                }`}
              >
                {wordVisible ? '🙈 Tutup' : '👁️ Intip'}
              </span>
            </div>

            {wordVisible ? (
              <div className="mt-2">
                {view.isNyimak ? (
                  <>
                    <div className="font-display text-2xl land:text-xl text-ink">
                      TUKANG NYIMAK (KOSONG!)
                    </div>
                    <p className="text-xs font-extrabold text-ink/85 mt-0.5">
                      Kamu nggak dapat kata! Dengarkan petunjuk lain, ikuti arus, dan tebak kata
                      Warga kalau tersingkir.
                    </p>
                  </>
                ) : (
                  <>
                    <div className="font-display text-3xl land:text-2xl text-ink tracking-wide">
                      {view.myWord}
                    </div>
                    <p className="text-[11px] font-extrabold text-ink/80 mt-0.5">
                      Jangan sebut langsung katanya! Ketuk lagi kartu ini untuk menyembunyikan.
                    </p>
                  </>
                )}
              </div>
            ) : (
              <p className="text-xs font-bold text-white/80 mt-1.5">
                Ketuk kartu ini saat tidak ada teman yang mengintip layarmu ({view.categoryLabel}).
              </p>
            )}
          </button>

          {/* Status Strip */}
          <div className="bg-white border-[2.5px] border-ink rounded-2xl px-3 py-2 text-xs font-extrabold text-ink shadow-brutal-xs">
            {view.lastActionSummary}
          </div>

          {actionError && (
            <div
              role="alert"
              className="bg-[#FFDAD6] border-[2.5px] border-ink rounded-xl px-3 py-2 text-xs font-extrabold text-[#93000A]"
            >
              ⚠️ {actionError}
            </div>
          )}

          {/* PHASE PANEL */}
          {view.phase === 'clue' && (
            <div
              className={`brutal-card p-3.5 land:p-3 space-y-2.5 ${
                view.canSubmitClue ? 'bg-[#FFF5CC]' : 'bg-white'
              }`}
            >
              {view.canSubmitClue ? (
                <>
                  <div className="font-display text-xl land:text-lg text-ink">
                    🎤 Giliran KAMU Kasih Petunjuk!
                  </div>
                  <p className="text-xs font-bold text-ink/80">
                    Beri 1 petunjuk singkat tanpa menyebut langsung katamu.
                  </p>
                  <form onSubmit={handleSubmitClue} className="space-y-2">
                    <input
                      type="text"
                      maxLength={55}
                      value={clueInput}
                      onChange={(e) => setClueInput(e.target.value)}
                      placeholder="Contoh: Enak dimakan pas hujan..."
                      className="w-full min-h-[46px] px-3.5 py-2 rounded-xl bg-white border-[2.5px] border-ink font-bold text-sm text-ink focus:outline-none focus:ring-2 focus:ring-coral"
                    />
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="submit"
                        disabled={clueInput.trim().length < 2}
                        className="brutal-btn bg-coral text-white rounded-xl py-2.5 min-h-[46px] text-sm cursor-pointer disabled:opacity-45"
                      >
                        💬 Kirim Petunjuk
                      </button>
                      <button
                        type="button"
                        onClick={handleSpokenClue}
                        className="brutal-btn bg-mint text-ink rounded-xl py-2.5 min-h-[46px] text-xs sm:text-sm cursor-pointer"
                      >
                        🎙️ Sudah Ucap Langsung
                      </button>
                    </div>
                  </form>
                </>
              ) : (
                <div className="text-center py-2 space-y-1">
                  <div className="font-display text-lg text-ink">
                    ⏳ Menunggu {currentSpeaker?.name ?? 'Pemain'}...
                  </div>
                  <p className="text-xs font-bold text-muted">
                    {view.amIAlive
                      ? 'Simak baik-baik petunjuknya — cari siapa yang jawabannya janggal!'
                      : 'Kamu sudah tersingkir. Pantau terus siapa penyusup aslinya!'}
                  </p>
                </div>
              )}
            </div>
          )}

          {view.phase === 'vote' && (
            <div className="brutal-card p-3.5 land:p-3 space-y-2.5 bg-[#FFF0EC]">
              <div className="flex items-center justify-between gap-2">
                <div className="font-display text-xl land:text-lg text-ink">
                  🗳️ Debat & Voting Cepu!
                </div>
                <span className="brutal-pill bg-white px-2 py-0.5 text-[11px]">
                  {view.votedCount}/{view.aliveCount} suara
                </span>
              </div>

              {view.canVote ? (
                <>
                  <p className="text-xs font-bold text-ink/80">
                    Pilih 1 pemain yang paling mencurigakan (suara rahasia sampai semua selesai):
                  </p>
                  <div className="grid grid-cols-2 gap-2">
                    {votableTargets.map((target) => {
                      const picked = selectedVoteId === target.id;
                      return (
                        <button
                          key={target.id}
                          type="button"
                          onClick={() => {
                            unlockAudio();
                            playCue('ui_click');
                            setSelectedVoteId(target.id);
                          }}
                          className={`flex items-center gap-2 p-2 rounded-xl border-[2.5px] border-ink text-left cursor-pointer transition-transform ${
                            picked
                              ? 'bg-coral text-white shadow-brutal-xs scale-[1.02]'
                              : 'bg-white text-ink hover:bg-cream-dim'
                          }`}
                        >
                          <div
                            className="w-8 h-8 rounded-lg border-[2px] border-ink flex items-center justify-center shrink-0"
                            style={{ backgroundColor: target.color }}
                          >
                            <BlobAvatar avatar={target.avatar} size={24} />
                          </div>
                          <span className="font-extrabold text-xs truncate">
                            {target.isBot ? '🤖 ' : ''}
                            {target.name}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                  <button
                    type="button"
                    disabled={!selectedVoteId}
                    onClick={handleConfirmVote}
                    className="brutal-btn w-full bg-coral text-white rounded-full py-3 min-h-[48px] text-base cursor-pointer disabled:opacity-45"
                  >
                    🔒 Kunci Pilihan Voting!
                  </button>
                </>
              ) : (
                <div className="bg-white border-[2px] border-ink rounded-xl p-3 text-center text-xs font-extrabold text-ink">
                  {view.amIAlive
                    ? `✅ Suaramu sudah terkunci! Menunggu pemain lain (${view.votedCount}/${view.aliveCount})...`
                    : `👀 Kamu penonton. Menunggu pemain hidup selesai voting (${view.votedCount}/${view.aliveCount})...`}
                </div>
              )}
            </div>
          )}

          {view.phase === 'nyimak_guess' && (
            <div className="brutal-card p-3.5 space-y-2.5 bg-[#F3E8FF]">
              <div className="font-display text-xl text-ink">
                👻 Kesempatan Terakhir Tukang Nyimak!
              </div>
              {view.canNyimakGuess ? (
                <form onSubmit={handleNyimakGuess} className="space-y-2">
                  <p className="text-xs font-extrabold text-ink/85">
                    Kamu tertangkap! Tapi kalau kamu berhasil menebak{' '}
                    <strong>Kata Warga</strong> sekarang, kamu langsung MENANG!
                  </p>
                  <input
                    type="text"
                    maxLength={40}
                    value={nyimakInput}
                    onChange={(e) => setNyimakInput(e.target.value)}
                    placeholder="Ketik tebakan Kata Warga..."
                    className="w-full min-h-[46px] px-3.5 py-2 rounded-xl bg-white border-[2.5px] border-ink font-extrabold text-sm text-ink"
                  />
                  <button
                    type="submit"
                    disabled={!nyimakInput.trim()}
                    className="brutal-btn w-full bg-[#9B5DE5] text-white rounded-full py-3 min-h-[48px] text-base cursor-pointer disabled:opacity-45"
                  >
                    🎯 Tebak Kata Warga!
                  </button>
                </form>
              ) : (
                <p className="text-xs font-extrabold text-ink/85">
                  Tegang! <strong>{view.pendingNyimakName}</strong> ternyata Tukang Nyimak dan
                  sedang menebak Kata Warga...
                </p>
              )}
            </div>
          )}

          {view.phase === 'reveal' && view.latestReveal && (
            <div className="brutal-card p-3.5 space-y-2.5 bg-yellow">
              <div className="font-display text-xl text-ink">
                {view.latestReveal.outcome === 'tie'
                  ? '⚖️ Hasil Voting Seri!'
                  : `🚨 ${view.latestReveal.eliminatedPlayerName} Tersingkir!`}
              </div>

              {view.latestReveal.eliminatedRole && (
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-xs font-extrabold text-ink">Peran asli:</span>
                  <span
                    className={`brutal-pill px-3 py-0.5 text-xs ${
                      roleBadge(view.latestReveal.eliminatedRole).bg
                    }`}
                  >
                    {roleBadge(view.latestReveal.eliminatedRole).label}
                  </span>
                </div>
              )}

              {view.latestReveal.nyimakGuessAttempt && (
                <p className="text-xs font-extrabold text-ink bg-white/75 rounded-xl px-2.5 py-1.5 border-[2px] border-ink">
                  Tebakan Nyimak: "{view.latestReveal.nyimakGuessAttempt}" —{' '}
                  {view.latestReveal.nyimakGuessCorrect ? '✅ BENAR!' : '❌ Meleset!'}
                </p>
              )}

              {view.latestReveal.tally.length > 0 && (
                <div className="space-y-1">
                  {view.latestReveal.tally.map((item) => (
                    <div
                      key={item.targetId}
                      className="flex items-center justify-between bg-white border-[2px] border-ink rounded-xl px-2.5 py-1 text-xs font-extrabold"
                    >
                      <span>{item.targetName}</span>
                      <span>
                        {item.votes} suara ({item.voters.join(', ')})
                      </span>
                    </div>
                  ))}
                </div>
              )}

              <button
                type="button"
                onClick={() => {
                  unlockAudio();
                  playCue('ui_click');
                  onAction({ type: 'next_round' });
                }}
                className="brutal-btn w-full bg-coral text-white rounded-full py-2.5 min-h-[46px] text-base cursor-pointer"
              >
                ➡️ Lanjut Ronde {view.round + 1}
              </button>
            </div>
          )}
        </div>

        {/* RIGHT COLUMN (Portrait bottom / Tablet & Landscape col-span-7): Clues Feed + Players */}
        <div className="md:col-span-7 land:col-span-7 flex flex-col gap-3 land:gap-2">
          {/* Clue Board */}
          <div className="brutal-card p-3.5 land:p-3 space-y-2 flex-1">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-lg text-ink">
                💬 Papan Petunjuk Ronde {view.round}
              </h2>
              <span className="text-[11px] font-black text-muted">
                {currentRoundClues.length}/{Math.max(view.aliveCount, currentRoundClues.length)} masuk
              </span>
            </div>

            {currentRoundClues.length === 0 ? (
              <p className="text-xs font-bold text-muted py-2">
                Belum ada petunjuk di ronde ini. Simak giliran pertama!
              </p>
            ) : (
              <div className="space-y-1.5 max-h-48 land:max-h-40 overflow-y-auto pr-1">
                {currentRoundClues.map((c, idx) => {
                  const p = view.players.find((pl) => pl.id === c.playerId);
                  return (
                    <div
                      key={`${c.round}-${c.playerId}-${idx}`}
                      className="flex items-start gap-2 bg-cream border-[2px] border-ink rounded-xl px-2.5 py-1.5"
                    >
                      <div
                        className="w-7 h-7 rounded-lg border-[2px] border-ink flex items-center justify-center shrink-0 mt-0.5"
                        style={{ backgroundColor: p?.color ?? '#FFD23F' }}
                      >
                        <BlobAvatar avatar={p?.avatar ?? 'ceria'} size={20} />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="text-[11px] font-black text-muted">{c.playerName}</div>
                        <div className="text-xs sm:text-sm font-extrabold text-ink break-words">
                          {c.spoken ? '🎙️ Sudah ucap langsung' : `"${c.text}"`}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {pastRoundClues.length > 0 && (
              <details className="pt-1">
                <summary className="text-[11px] font-black text-muted cursor-pointer">
                  📜 Lihat {pastRoundClues.length} petunjuk ronde sebelumnya
                </summary>
                <div className="mt-1.5 space-y-1 max-h-28 overflow-y-auto">
                  {pastRoundClues.map((c, idx) => (
                    <div
                      key={`old-${c.round}-${idx}`}
                      className="text-[11px] font-bold text-ink/80 bg-cream-dim rounded-lg px-2 py-1"
                    >
                      <strong>R{c.round} · {c.playerName}:</strong> {c.text}
                    </div>
                  ))}
                </div>
              </details>
            )}
          </div>

          {/* Players Roster */}
          <div className="brutal-card p-3 space-y-2">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-base text-ink">👥 Daftar Pemain</h2>
              <button
                type="button"
                onClick={onLeave}
                className="text-[11px] font-black text-[#93000A] underline cursor-pointer"
              >
                Keluar
              </button>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {view.players.map((p) => {
                const isActive = view.phase === 'clue' && p.id === view.currentTurnPlayerId;
                const badge = p.revealedRole ? roleBadge(p.revealedRole) : null;
                return (
                  <div
                    key={p.id}
                    className={`border-[2px] border-ink rounded-xl px-2 py-1.5 flex items-center gap-2 ${
                      !p.alive
                        ? 'bg-cream-dim opacity-65'
                        : isActive
                          ? 'bg-yellow shadow-brutal-xs'
                          : 'bg-white'
                    }`}
                  >
                    <div
                      className="w-7 h-7 rounded-lg border-[2px] border-ink flex items-center justify-center shrink-0"
                      style={{ backgroundColor: p.color }}
                    >
                      <BlobAvatar avatar={p.avatar} size={20} />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="text-xs font-extrabold text-ink truncate">
                        {p.isBot ? '🤖 ' : ''}
                        {p.name}
                        {p.id === view.viewerId ? ' (Kamu)' : ''}
                      </div>
                      <div className="text-[10px] font-black text-muted truncate">
                        {!p.alive && badge
                          ? `❌ ${badge.label}`
                          : view.phase === 'vote'
                            ? p.hasVotedThisRound
                              ? '🔒 Sudah vote'
                              : '⏳ Memilih...'
                            : p.hasClueThisRound
                              ? '✓ Petunjuk masuk'
                              : isActive
                                ? '🎤 Bicara...'
                                : 'Menunggu'}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
