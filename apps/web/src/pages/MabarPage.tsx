import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import {
  AVATARS,
  DEFAULT_AVATAR_ID,
  MAX_NAME_LENGTH,
  MAX_PLAYERS,
  ROOM_CODE_LENGTH,
  type AvatarId,
  type GameResult,
  type MabarViewPayload,
  type RoomSnapshot,
} from '@ramean/shared';
import { getRegisteredMabarMetas } from '@games-mabar/_core/registry';
import type { KartuWarnaView } from '@games-mabar/kartu-warna/index';
import type { SiapaCepuView } from '@games-mabar/siapa-cepu/index';
import type { JinakBomView } from '@games-mabar/jinak-bom/index';
import type { TebakAngkaView } from '@games-mabar/tebak-angka/index';
import { getSocket } from '../lib/socket';
import { configureAudioRole, playCue, triggerHaptic, unlockAudio } from '../lib/audio';
import { useDocumentTitle } from '../lib/createRoom';
import { useWakeLock } from '../lib/wakeLock';
import { BlobAvatar } from '../components/BlobAvatar';
import { KartuWarnaTable } from '../components/KartuWarnaTable';
import { SiapaCepuTable } from '../components/SiapaCepuTable';
import { JinakBomTable } from '../components/JinakBomTable';
import { SettingsToggles } from '../components/TopBar';
import { GamePreviewThumb } from '../components/GamePreviewThumb';

interface SavedSession {
  code: string;
  playerId: string;
  sessionToken: string;
  name: string;
  avatar: AvatarId;
}

const SESSION_PREFIX = 'ramean:session:';
const LAST_SESSION_KEY = 'ramean:lastSessionCode';

function saveSession(session: SavedSession): void {
  try {
    localStorage.setItem(`${SESSION_PREFIX}${session.code}`, JSON.stringify(session));
    localStorage.setItem(LAST_SESSION_KEY, session.code);
  } catch {
    // Ignore storage errors
  }
}

function loadSession(code?: string): SavedSession | null {
  try {
    const target = code?.toUpperCase() || '';
    if (!target) return null;
    const raw = localStorage.getItem(`${SESSION_PREFIX}${target}`);
    return raw ? (JSON.parse(raw) as SavedSession) : null;
  } catch {
    return null;
  }
}

function clearSession(code: string): void {
  try {
    localStorage.removeItem(`${SESSION_PREFIX}${code.toUpperCase()}`);
    if (localStorage.getItem(LAST_SESSION_KEY) === code.toUpperCase()) {
      localStorage.removeItem(LAST_SESSION_KEY);
    }
  } catch {
    // Ignore
  }
}

export function MabarPage() {
  useDocumentTitle('Mabar HP — Main Bareng Tanpa Layar TV | Ramean');
  const { code: paramCode } = useParams<{ code?: string }>();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();

  const mabarGames = useMemo(() => getRegisteredMabarMetas(), []);
  const initialCode = (paramCode ?? '').toUpperCase().slice(0, ROOM_CODE_LENGTH);

  const [tab, setTab] = useState<'create' | 'join'>(
    initialCode || searchParams.get('tab') === 'join' ? 'join' : 'create',
  );
  const [codeDigits, setCodeDigits] = useState<string[]>(() =>
    Array.from({ length: ROOM_CODE_LENGTH }, (_, i) => initialCode[i] ?? ''),
  );
  const [name, setName] = useState('');
  const [avatar, setAvatar] = useState<AvatarId>(DEFAULT_AVATAR_ID);
  const queryGameId = searchParams.get('game');
  const [selectedGameId, setSelectedGameId] = useState<string>(() => {
    if (queryGameId && mabarGames.some((g) => g.id === queryGameId)) {
      return queryGameId;
    }
    return mabarGames[0]?.id ?? 'kartu-warna';
  });

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [copiedLink, setCopiedLink] = useState(false);
  const [disconnected, setDisconnected] = useState(false);
  const [closedMessage, setClosedMessage] = useState<string | null>(null);

  const [session, setSession] = useState<SavedSession | null>(null);
  const [room, setRoom] = useState<RoomSnapshot | null>(null);
  const [viewPayload, setViewPayload] = useState<MabarViewPayload | null>(null);
  const [results, setResults] = useState<GameResult[]>([]);
  const [turnSecondsLeft, setTurnSecondsLeft] = useState<number>(15);
  const [guessValue, setGuessValue] = useState<number>(25);

  const digitRefs = useRef<Array<HTMLInputElement | null>>([]);
  const sessionRef = useRef<SavedSession | null>(null);
  sessionRef.current = session;

  useEffect(() => {
    configureAudioRole('phone');
  }, []);

  useWakeLock(Boolean(session && room));

  const attemptRejoin = useCallback((saved: SavedSession, silent: boolean) => {
    const socket = getSocket();
    setBusy(true);
    socket.emit(
      'player:rejoin',
      { code: saved.code, sessionToken: saved.sessionToken },
      (res) => {
        setBusy(false);
        if (!res.ok) {
          clearSession(saved.code);
          if (!silent) setError(res.message);
          return;
        }
        const me = res.room.players.find((p) => p.id === res.playerId);
        const restored: SavedSession = {
          code: res.room.code,
          playerId: res.playerId,
          sessionToken: saved.sessionToken,
          name: me?.name ?? saved.name,
          avatar: me?.avatar ?? saved.avatar,
        };
        saveSession(restored);
        setSession(restored);
        setRoom(res.room);
        setDisconnected(false);
        setClosedMessage(null);
        setError(null);
      },
    );
  }, []);

  // Auto-rejoin when opening /mabar/:code with a saved session
  useEffect(() => {
    if (!paramCode) return;
    const saved = loadSession(paramCode);
    if (saved) {
      attemptRejoin(saved, true);
    }
  }, [paramCode, attemptRejoin]);

  // Sleep/wake & online recovery
  useEffect(() => {
    const onWake = () => {
      if (document.visibilityState === 'hidden') return;
      const saved = sessionRef.current;
      if (!saved) return;
      const socket = getSocket();
      if (!socket.connected) {
        setDisconnected(true);
        socket.connect();
      } else {
        attemptRejoin(saved, false);
      }
    };
    document.addEventListener('visibilitychange', onWake);
    window.addEventListener('online', onWake);
    return () => {
      document.removeEventListener('visibilitychange', onWake);
      window.removeEventListener('online', onWake);
    };
  }, [attemptRejoin]);

  // Socket event bindings
  useEffect(() => {
    const socket = getSocket();

    const onConnect = () => {
      setDisconnected(false);
      if (sessionRef.current) {
        attemptRejoin(sessionRef.current, false);
      }
    };

    const onDisconnect = () => {
      if (sessionRef.current) setDisconnected(true);
    };

    const onLobbyUpdate = ({ room: nextRoom }: { room: RoomSnapshot }) => {
      if (sessionRef.current && nextRoom.code === sessionRef.current.code) {
        setRoom(nextRoom);
        if (nextRoom.state === 'lobby') {
          setViewPayload(null);
          setResults([]);
        }
      }
    };

    const onMabarView = (payload: MabarViewPayload) => {
      if (sessionRef.current && payload.code === sessionRef.current.code) {
        setViewPayload(payload);
        setActionError(null);
        const v = payload.view as TebakAngkaView;
        if (v && v.gameId === 'tebak-angka') {
          setGuessValue((prev) =>
            prev < v.minBound || prev > v.maxBound
              ? Math.floor((v.minBound + v.maxBound) / 2)
              : prev,
          );
          if (v.isYourTurn) {
            triggerHaptic([30, 20, 30]);
          }
        }
      }
    };

    const onMabarResults = ({
      code,
      results: finalResults,
    }: {
      code: string;
      results: GameResult[];
    }) => {
      if (sessionRef.current && code === sessionRef.current.code) {
        setResults(finalResults);
        playCue('win');
        triggerHaptic([50, 35, 90]);
      }
    };

    const onRoomClosed = ({ message }: { message: string }) => {
      if (sessionRef.current) clearSession(sessionRef.current.code);
      setSession(null);
      setRoom(null);
      setViewPayload(null);
      setClosedMessage(message);
    };

    socket.on('connect', onConnect);
    socket.on('disconnect', onDisconnect);
    socket.on('lobby:update', onLobbyUpdate);
    socket.on('mabar:view', onMabarView);
    socket.on('mabar:results', onMabarResults);
    socket.on('room:closed', onRoomClosed);

    return () => {
      socket.off('connect', onConnect);
      socket.off('disconnect', onDisconnect);
      socket.off('lobby:update', onLobbyUpdate);
      socket.off('mabar:view', onMabarView);
      socket.off('mabar:results', onMabarResults);
      socket.off('room:closed', onRoomClosed);
    };
  }, [attemptRejoin]);

  // Turn deadline ticker
  useEffect(() => {
    const deadline = viewPayload?.turnDeadlineAt;
    if (!deadline) {
      setTurnSecondsLeft(0);
      return;
    }
    const update = () => {
      setTurnSecondsLeft(Math.max(0, Math.ceil((deadline - Date.now()) / 1000)));
    };
    update();
    const id = window.setInterval(update, 250);
    return () => window.clearInterval(id);
  }, [viewPayload?.turnDeadlineAt]);

  const enteredCode = codeDigits.join('').toUpperCase();

  const handleDigitChange = (idx: number, raw: string) => {
    const clean = raw.replace(/[^a-zA-Z0-9]/g, '').toUpperCase();
    if (clean.length > 1) {
      const next = Array.from({ length: ROOM_CODE_LENGTH }, (_, i) => clean[i] ?? '');
      setCodeDigits(next);
      digitRefs.current[Math.min(clean.length, ROOM_CODE_LENGTH - 1)]?.focus();
      return;
    }
    const next = [...codeDigits];
    next[idx] = clean;
    setCodeDigits(next);
    if (clean && idx < ROOM_CODE_LENGTH - 1) {
      digitRefs.current[idx + 1]?.focus();
    }
  };

  const handleDigitKeyDown = (idx: number, key: string) => {
    if (key === 'Backspace' && !codeDigits[idx] && idx > 0) {
      digitRefs.current[idx - 1]?.focus();
    }
  };

  const handleCreateOrJoin = (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    unlockAudio();
    playCue('ui_click');
    setError(null);

    if (!name.trim()) {
      setError('Isi nama panggilanmu dulu ya!');
      return;
    }

    const socket = getSocket();

    if (tab === 'create') {
      setBusy(true);
      socket.emit(
        'mabar:create',
        { name: name.trim(), avatar, gameId: selectedGameId },
        (res) => {
          setBusy(false);
          if (!res.ok) {
            setError(res.message);
            return;
          }
          const nextSession: SavedSession = {
            code: res.code,
            playerId: res.playerId,
            sessionToken: res.sessionToken,
            name: res.room.players[0]?.name ?? name.trim(),
            avatar,
          };
          saveSession(nextSession);
          setSession(nextSession);
          setRoom(res.room);
          triggerHaptic([35, 25, 35]);
          navigate(`/mabar/${res.code}`, { replace: true });
        },
      );
      return;
    }

    if (enteredCode.length !== ROOM_CODE_LENGTH) {
      setError('Masukkan 4 karakter kode room Mabar HP ya!');
      return;
    }

    setBusy(true);
    socket.emit(
      'player:join',
      { code: enteredCode, name: name.trim(), avatar },
      (res) => {
        setBusy(false);
        if (!res.ok) {
          setError(res.message);
          triggerHaptic(80);
          return;
        }
        const me = res.room.players.find((p) => p.id === res.playerId);
        const nextSession: SavedSession = {
          code: res.room.code,
          playerId: res.playerId,
          sessionToken: res.sessionToken,
          name: me?.name ?? name.trim(),
          avatar: me?.avatar ?? avatar,
        };
        saveSession(nextSession);
        setSession(nextSession);
        setRoom(res.room);
        triggerHaptic([35, 25, 35]);

        // If the entered code belongs to a Layar Bersama room, redirect seamlessly
        if (res.room.mode !== 'mabar') {
          navigate(`/join/${res.room.code}`, { replace: true });
          return;
        }
        navigate(`/mabar/${res.room.code}`, { replace: true });
      },
    );
  };

  const handleLeave = () => {
    if (!session) return;
    unlockAudio();
    playCue('ui_click');
    getSocket().emit('player:leave', {
      code: session.code,
      sessionToken: session.sessionToken,
    });
    clearSession(session.code);
    setSession(null);
    setRoom(null);
    setViewPayload(null);
    setResults([]);
    navigate('/mabar', { replace: true });
  };

  const handleCopyShareLink = () => {
    if (!room) return;
    const shareUrl = `${window.location.origin}/mabar/${room.code}`;
    navigator.clipboard
      ?.writeText(shareUrl)
      .then(() => {
        playCue('ui_click');
        setCopiedLink(true);
        window.setTimeout(() => setCopiedLink(false), 1800);
      })
      .catch(() => {});
  };

  const submitAction = (action: unknown) => {
    if (!room) return;
    unlockAudio();
    playCue('ui_click');
    setActionError(null);
    getSocket().emit('mabar:action', { code: room.code, action }, (res) => {
      if (!res.ok) {
        setActionError(res.message);
        triggerHaptic(90);
      } else {
        triggerHaptic(30);
      }
    });
  };

  // Room closed state
  if (closedMessage) {
    return (
      <div className="min-h-[100dvh] bg-cream flex items-center justify-center p-5 pt-safe pb-safe">
        <div className="brutal-card max-w-sm w-full p-7 text-center space-y-4">
          <div className="text-5xl">🛋️</div>
          <h1 className="font-display text-3xl text-ink">Room Sudah Ditutup</h1>
          <p className="font-bold text-muted">{closedMessage}</p>
          <button
            type="button"
            onClick={() => {
              setClosedMessage(null);
              navigate('/mabar', { replace: true });
            }}
            className="brutal-btn bg-coral text-ink rounded-full px-6 py-3.5 min-h-[52px] text-lg w-full cursor-pointer"
          >
            Bikin atau Gabung Room Lagi
          </button>
        </div>
      </div>
    );
  }

  // ENTRY FORM (Create or Join Mabar HP Room)
  if (!session || !room) {
    const selectedAvatarMeta = AVATARS.find((a) => a.id === avatar) ?? AVATARS[0]!;

    return (
      <div className="min-h-[100dvh] bg-cream flex flex-col pt-safe pb-safe">
        <div className="w-full max-w-md mx-auto px-4 pt-4 pb-8 flex-1 flex flex-col justify-center">
          <div className="flex items-center justify-between mb-4">
            <Link to="/" className="font-display text-2xl text-ink">
              Rame<span className="text-coral-dark">an</span>
            </Link>
            <SettingsToggles compact />
          </div>

          <div className="text-center mb-4">
            <span className="brutal-pill bg-sky text-ink px-3.5 py-1 text-xs rotate-[-1deg]">
              📱 MABAR HP · TANPA LAYAR TV
            </span>
            <h1 className="font-display text-4xl text-ink mt-2">
              {tab === 'create' ? 'Bikin Room Mabar' : 'Gabung Room Mabar'}
            </h1>
            <p className="text-sm font-bold text-muted mt-1">
              Main langsung di HP masing-masing — satu ruangan atau jarak jauh!
            </p>
          </div>

          {/* Mode Tabs: Bikin vs Gabung */}
          <div className="grid grid-cols-2 gap-2 bg-cream-dim p-1.5 rounded-2xl border-[3px] border-ink mb-5">
            <button
              type="button"
              onClick={() => {
                setTab('create');
                setError(null);
              }}
              className={`min-h-[48px] rounded-xl font-extrabold text-sm cursor-pointer transition-colors ${
                tab === 'create' ? 'bg-yellow text-ink border-[2px] border-ink shadow-brutal-xs' : 'text-muted'
              }`}
            >
              ✨ Bikin Room
            </button>
            <button
              type="button"
              onClick={() => {
                setTab('join');
                setError(null);
              }}
              className={`min-h-[48px] rounded-xl font-extrabold text-sm cursor-pointer transition-colors ${
                tab === 'join' ? 'bg-yellow text-ink border-[2px] border-ink shadow-brutal-xs' : 'text-muted'
              }`}
            >
              🔑 Gabung Kode
            </button>
          </div>

          {error && (
            <div
              role="alert"
              className="mb-4 bg-[#FFDAD6] border-[3px] border-ink rounded-2xl px-4 py-3 text-sm font-extrabold text-[#93000A] shadow-brutal-xs"
            >
              ⚠️ {error}
            </div>
          )}

          <form onSubmit={handleCreateOrJoin} className="space-y-5">
            {tab === 'create' && mabarGames.length > 0 && (
              <div>
                <div className="flex items-center justify-between mb-2 px-1">
                  <span className="text-sm font-extrabold uppercase text-ink">
                    Pilih Game Mabar HP
                  </span>
                  <span className="text-xs font-extrabold text-muted">
                    {mabarGames.length} Game
                  </span>
                </div>
                <div className="space-y-2.5">
                  {mabarGames.map((meta) => {
                    const selected = meta.id === selectedGameId;
                    return (
                      <button
                        key={meta.id}
                        type="button"
                        aria-pressed={selected}
                        onClick={() => {
                          unlockAudio();
                          playCue('ui_click');
                          setSelectedGameId(meta.id);
                        }}
                        className={`group w-full text-left rounded-2xl p-3 border-[3px] border-ink transition-transform cursor-pointer ${
                          selected
                            ? 'bg-yellow shadow-brutal-sm ring-4 ring-coral/80'
                            : 'bg-white shadow-brutal-xs hover:bg-cream-dim'
                        }`}
                      >
                        <div className="mb-2.5">
                          <GamePreviewThumb
                            gameId={meta.id}
                            title={meta.title}
                            badge={meta.badge}
                            accentColor={meta.accentColor}
                            compact
                          />
                        </div>
                        <div className="flex items-center justify-between gap-2">
                          <span
                            className="brutal-pill px-2.5 py-0.5 text-[11px] text-ink"
                            style={{ backgroundColor: meta.accentColor }}
                          >
                            {meta.badge}
                          </span>
                          <span className="text-[11px] font-extrabold text-muted">
                            👥 {meta.minPlayers}–{meta.maxPlayers} Pemain
                            {meta.supportsBots ? ' · 🤖 Bot' : ''}
                          </span>
                        </div>
                        <div className="font-display text-2xl text-ink mt-1.5 flex items-center justify-between gap-2">
                          <span>{meta.title}</span>
                          {selected && (
                            <span className="w-6 h-6 rounded-full bg-coral text-white border-[2px] border-ink text-xs font-black flex items-center justify-center shrink-0">
                              ✓
                            </span>
                          )}
                        </div>
                        <p className="text-xs font-bold text-ink/80 mt-0.5 leading-snug">
                          {meta.tagline}
                        </p>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {tab === 'join' && (
              <div>
                <div className="flex items-center justify-between mb-1.5 px-1">
                  <label className="text-sm font-extrabold uppercase text-ink">Kode Room</label>
                  <span className="text-xs font-extrabold text-muted">4 Karakter</span>
                </div>
                <div className="grid grid-cols-4 gap-2.5">
                  {codeDigits.map((digit, idx) => (
                    <input
                      key={idx}
                      ref={(el) => {
                        digitRefs.current[idx] = el;
                      }}
                      type="text"
                      autoCapitalize="characters"
                      autoCorrect="off"
                      spellCheck={false}
                      maxLength={4}
                      aria-label={`Karakter kode ke-${idx + 1}`}
                      value={digit}
                      onChange={(e) => handleDigitChange(idx, e.target.value)}
                      onKeyDown={(e) => handleDigitKeyDown(idx, e.key)}
                      className="w-full aspect-square min-h-[60px] text-center font-display text-3xl uppercase bg-white text-ink border-[3px] border-ink rounded-2xl shadow-brutal focus:outline-none focus:bg-[#B7EAFF]"
                    />
                  ))}
                </div>
              </div>
            )}

            <div>
              <div className="flex items-center justify-between mb-1.5 px-1">
                <label htmlFor="mabar-name" className="text-sm font-extrabold uppercase text-ink">
                  Nama Kamu
                </label>
                <span className="text-xs font-extrabold text-muted">
                  {name.trim().length}/{MAX_NAME_LENGTH}
                </span>
              </div>
              <input
                id="mabar-name"
                type="text"
                maxLength={MAX_NAME_LENGTH}
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Contoh: Udin"
                className="w-full px-4 py-3.5 min-h-[54px] bg-white text-ink font-extrabold text-lg rounded-2xl border-[3px] border-ink shadow-brutal focus:outline-none"
              />
            </div>

            <div>
              <div className="flex items-center justify-between mb-2 px-1">
                <span className="text-sm font-extrabold uppercase text-ink">Pilih Avatar</span>
                <span className="brutal-pill bg-cream-high px-2.5 py-0.5 text-xs text-coral-dark">
                  {selectedAvatarMeta.label}
                </span>
              </div>
              <div className="grid grid-cols-4 gap-2.5">
                {AVATARS.map((item) => {
                  const selected = item.id === avatar;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        unlockAudio();
                        playCue('ui_click');
                        setAvatar(item.id);
                      }}
                      aria-label={item.label}
                      aria-pressed={selected}
                      className={`relative aspect-square min-h-[64px] rounded-2xl border-[3px] border-ink flex items-center justify-center cursor-pointer ${
                        selected
                          ? 'bg-yellow shadow-brutal-sm ring-4 ring-coral scale-[1.03]'
                          : 'bg-white shadow-brutal-xs'
                      }`}
                    >
                      <BlobAvatar avatar={item.id} size={46} />
                    </button>
                  );
                })}
              </div>
            </div>

            <button
              type="submit"
              disabled={busy}
              className="brutal-btn w-full bg-coral hover:bg-coral-dark text-ink rounded-full py-4 min-h-[58px] text-2xl cursor-pointer"
            >
              {busy
                ? 'Menyambung...'
                : tab === 'create'
                  ? '🚀 Bikin Room Mabar'
                  : '🚀 Masuk Room Mabar'}
            </button>
          </form>
        </div>
      </div>
    );
  }

  const isVip = room.vipPlayerId === session.playerId;
  const vipPlayer = room.players.find((p) => p.id === room.vipPlayerId);
  const currentMeta =
    mabarGames.find((g) => g.id === (room.currentGameId ?? selectedGameId)) ?? mabarGames[0];
  const hasBots = room.players.some((p) => p.isBot);
  const canStart = Boolean(
    isVip &&
      currentMeta &&
      room.players.length >= currentMeta.minPlayers &&
      room.players.length <= currentMeta.maxPlayers,
  );

  // RESULTS VIEW
  if (room.state === 'results') {
    const rawView = viewPayload?.view as
      | TebakAngkaView
      | KartuWarnaView
      | SiapaCepuView
      | JinakBomView
      | undefined;
    const tebakView = rawView?.gameId === 'tebak-angka' ? rawView : undefined;
    const kartuView = rawView?.gameId === 'kartu-warna' ? rawView : undefined;
    const cepuView = rawView?.gameId === 'siapa-cepu' ? rawView : undefined;
    const bomView = rawView?.gameId === 'jinak-bom' ? rawView : undefined;
    const sorted = [...results].sort((a, b) => a.rank - b.rank);

    const headlineEmoji = bomView
      ? bomView.outcome === 'defused'
        ? '✅'
        : '💥'
      : cepuView
        ? cepuView.winnerTeam === 'warga'
          ? '🏡'
          : cepuView.winnerTeam === 'cepu'
            ? '🕵️'
            : '👻'
        : '🥇';

    const headlineTitle = bomView
      ? bomView.outcome === 'defused'
        ? 'BOM BERHASIL DIJINAKKAN!'
        : bomView.outcome === 'exploded_timeout'
          ? 'WAKTU HABIS — BOOM!'
          : '3 STRIKE — BOOM!'
      : cepuView
        ? cepuView.winnerTeam === 'warga'
          ? 'Tim Warga Menang!'
          : cepuView.winnerTeam === 'cepu'
            ? 'Penyusup Cepu Menang!'
            : 'Tukang Nyimak Menang!'
        : sorted[0]
          ? `${sorted[0].name} Menang!`
          : 'Permainan Selesai!';

    return (
      <div className="min-h-[100dvh] bg-cream flex flex-col pt-safe pb-safe px-4 py-5 animate-stage-enter">
        <div className="max-w-md mx-auto w-full flex flex-col gap-4 flex-1">
          <div className="flex items-center justify-between">
            <span className="brutal-pill bg-yellow text-ink px-3 py-1 font-display text-sm">
              🏆 HASIL MABAR · {room.code}
            </span>
            <SettingsToggles compact />
          </div>

          <div className="brutal-card p-6 text-center space-y-2 animate-podium-rise">
            <div className="text-4xl">{headlineEmoji}</div>
            <h1 className="font-display text-3xl sm:text-4xl text-ink">{headlineTitle}</h1>
            {tebakView?.revealedTarget !== null && tebakView?.revealedTarget !== undefined && (
              <p className="text-sm font-extrabold text-muted">
                Angka rahasia ronde terakhir:{' '}
                <strong className="text-ink">{tebakView.revealedTarget}</strong>
              </p>
            )}
            {kartuView?.latestRoundSummary && (
              <p className="text-sm font-extrabold text-muted">
                Total {kartuView.roundHistory.length} ronde · Target {kartuView.targetScore} poin
                tercapai!
              </p>
            )}
            {cepuView && (
              <div className="pt-2 space-y-2">
                {cepuView.winReason && (
                  <p className="text-xs font-extrabold text-muted">{cepuView.winReason}</p>
                )}
                <div className="grid grid-cols-2 gap-2 text-left">
                  <div className="bg-mint/45 border-[2px] border-ink rounded-xl p-2.5">
                    <div className="text-[10px] font-black uppercase text-ink/75">🏡 Kata Warga</div>
                    <div className="font-display text-xl text-ink">
                      {cepuView.revealedCivilianWord}
                    </div>
                  </div>
                  <div className="bg-coral/25 border-[2px] border-ink rounded-xl p-2.5">
                    <div className="text-[10px] font-black uppercase text-ink/75">🕵️ Kata Cepu</div>
                    <div className="font-display text-xl text-ink">
                      {cepuView.revealedCepuWord}
                    </div>
                  </div>
                </div>
              </div>
            )}
            {bomView && (
              <div className="pt-1 space-y-1">
                <p className="text-xs font-extrabold text-muted">{bomView.lastActionSummary}</p>
                <div className="flex items-center justify-center gap-2 pt-1 flex-wrap">
                  <span className="brutal-pill bg-mint text-ink px-2.5 py-0.5 text-xs">
                    ✅ {bomView.solvedCount}/{bomView.totalModules} Modul
                  </span>
                  <span className="brutal-pill bg-[#FFDAD6] text-[#93000A] px-2.5 py-0.5 text-xs">
                    ✖ {bomView.strikes}/{bomView.maxStrikes} Strike
                  </span>
                  <span className="brutal-pill bg-cream-dim text-ink px-2.5 py-0.5 text-xs">
                    🔧 Teknisi: {bomView.technicianName}
                  </span>
                </div>
              </div>
            )}
          </div>

          <div className="space-y-2.5">
            {sorted.map((r) => {
              const cepuP = cepuView?.players.find((p) => p.id === r.playerId);
              const bomP = bomView?.players.find((p) => p.id === r.playerId);
              const roleTag = cepuP?.revealedRole
                ? cepuP.revealedRole === 'cepu'
                  ? '🕵️ Cepu'
                  : cepuP.revealedRole === 'nyimak'
                    ? '👻 Nyimak'
                    : '🏡 Warga'
                : bomP
                  ? bomP.role === 'technician'
                    ? '🔧 Teknisi'
                    : '📖 Ahli Manual'
                  : null;
              return (
                <div
                  key={r.playerId}
                  className={`border-[3px] border-ink rounded-2xl px-4 py-3 shadow-brutal-sm flex items-center justify-between gap-2 ${
                    r.rank === 1 ? 'bg-yellow' : 'bg-white'
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="font-display text-2xl text-ink w-8">#{r.rank}</span>
                    <div
                      className="w-10 h-10 rounded-xl border-[2px] border-ink flex items-center justify-center shrink-0"
                      style={{ backgroundColor: r.color }}
                    >
                      <BlobAvatar avatar={r.avatar} size={32} />
                    </div>
                    <div className="min-w-0">
                      <div className="font-extrabold text-base text-ink truncate">
                        {r.name} {r.playerId === session.playerId ? '(Kamu)' : ''}
                      </div>
                      {roleTag && (
                        <div className="text-[11px] font-black text-ink/75">{roleTag}</div>
                      )}
                    </div>
                  </div>
                  <span className="font-display text-2xl text-ink shrink-0">
                    {r.score} poin
                  </span>
                </div>
              );
            })}
          </div>

          {isVip ? (
            <div className="grid grid-cols-2 gap-3 pt-2">
              <button
                type="button"
                onClick={() => {
                  unlockAudio();
                  playCue('go');
                  getSocket().emit('mabar:start', { code: room.code, gameId: currentMeta?.id });
                }}
                className="brutal-btn bg-coral text-ink rounded-full py-3.5 min-h-[52px] text-lg cursor-pointer"
              >
                🔁 Main Lagi
              </button>
              <button
                type="button"
                onClick={() => {
                  unlockAudio();
                  playCue('ui_click');
                  getSocket().emit('mabar:return_lobby', { code: room.code });
                }}
                className="brutal-btn bg-yellow text-ink rounded-full py-3.5 min-h-[52px] text-lg cursor-pointer"
              >
                🏠 Lobby
              </button>
            </div>
          ) : (
            <div className="bg-sky border-[3px] border-ink rounded-2xl p-4 text-center font-extrabold text-sm text-ink shadow-brutal-sm">
              👀 Nunggu VIP ({vipPlayer?.name ?? 'ketua'}) mulai ronde baru atau balik ke lobby...
            </div>
          )}
        </div>
      </div>
    );
  }

  // PLAYING VIEW (Phone-only Mabar HP table)
  if (room.state === 'playing' && viewPayload) {
    if (viewPayload.gameId === 'kartu-warna') {
      const kartuView = viewPayload.view as KartuWarnaView;
      return (
        <KartuWarnaTable
          roomCode={room.code}
          view={kartuView}
          turnSecondsLeft={turnSecondsLeft}
          turnTimeoutSec={currentMeta?.turnTimeoutSec ?? 20}
          disconnected={disconnected}
          actionError={actionError}
          onAction={(action) => submitAction(action)}
          onLeave={handleLeave}
        />
      );
    }

    if (viewPayload.gameId === 'siapa-cepu') {
      const cepuView = viewPayload.view as SiapaCepuView;
      return (
        <SiapaCepuTable
          roomCode={room.code}
          view={cepuView}
          turnSecondsLeft={turnSecondsLeft}
          disconnected={disconnected}
          actionError={actionError}
          onAction={(action) => submitAction(action)}
          onLeave={handleLeave}
        />
      );
    }

    if (viewPayload.gameId === 'jinak-bom') {
      const bomView = viewPayload.view as JinakBomView;
      return (
        <JinakBomTable
          roomCode={room.code}
          view={bomView}
          turnSecondsLeft={turnSecondsLeft}
          disconnected={disconnected}
          actionError={actionError}
          onAction={(action) => submitAction(action)}
          onLeave={handleLeave}
        />
      );
    }

    const view = viewPayload.view as TebakAngkaView;
    const activePlayer = view.players.find((p) => p.id === view.currentTurnPlayerId);
    const midpoint = Math.floor((view.minBound + view.maxBound) / 2);

    return (
      <div className="min-h-[100dvh] bg-cream flex flex-col pt-safe pb-safe pl-safe pr-safe animate-stage-enter">
        <header className="sticky top-0 z-30 bg-cream/95 border-b-[2px] border-ink/10 px-4 py-2.5 land:py-1.5">
          <div className="max-w-md land:max-w-3xl mx-auto flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="brutal-pill bg-yellow text-ink px-3 py-1 font-display text-sm">
                RONDE {view.round}/{view.totalRounds}
              </span>
              <span className="brutal-pill bg-white text-ink px-2.5 py-1 text-xs">
                Sisa {view.turnsLeftInRound} giliran
              </span>
            </div>
            <div className="flex items-center gap-2">
              <span
                className={`brutal-pill px-3 py-1 font-display text-base ${
                  turnSecondsLeft <= 5 ? 'bg-coral text-ink' : 'bg-sky text-ink'
                }`}
              >
                ⏱ {turnSecondsLeft}d
              </span>
              <SettingsToggles compact showLandscape />
            </div>
          </div>
        </header>

        <main className="max-w-md land:max-w-3xl mx-auto w-full px-4 py-4 land:py-2 flex flex-col gap-3.5 land:gap-2 flex-1">
          {disconnected && (
            <div
              role="status"
              className="bg-[#FFDAD6] border-[3px] border-ink rounded-2xl p-3 text-center text-sm font-extrabold text-[#93000A]"
            >
              📡 Terputus, nyambung lagi...
            </div>
          )}

          {/* Turn Banner */}
          <div
            className={`border-[3.5px] border-ink rounded-2xl p-4 shadow-brutal text-center ${
              view.isYourTurn ? 'bg-yellow' : 'bg-white'
            }`}
          >
            <div className="font-display text-2xl text-ink">
              {view.isYourTurn
                ? '🎯 Giliran KAMU Menebak!'
                : `⏳ Giliran ${activePlayer?.name ?? 'Pemain'}...`}
            </div>
            <div className="font-display text-4xl text-coral-dark mt-1">
              {view.minBound} — {view.maxBound}
            </div>
            <p className="text-xs font-extrabold text-muted mt-0.5">
              Rentang angka rahasia meja saat ini
            </p>
          </div>

          {/* Private Hidden Bonus Card (ONLY visible to this player) */}
          <div className="bg-sky border-[3px] border-ink rounded-2xl px-4 py-3 shadow-brutal-sm flex items-center justify-between gap-3">
            <div>
              <div className="text-xs font-black uppercase text-ink">
                🔒 Kartu Bonus Rahasia Kamu
              </div>
              <p className="text-xs font-bold text-ink/85">
                Cuma kamu yang lihat! +40 poin ekstra kalau angka rahasia berakhiran{' '}
                <strong>{view.mySecretCard}</strong>.
              </p>
            </div>
            <div className="w-12 h-12 rounded-2xl bg-white border-[3px] border-ink shadow-brutal-xs flex items-center justify-center font-display text-3xl text-ink shrink-0">
              {view.mySecretCard}
            </div>
          </div>

          {actionError && (
            <div
              role="alert"
              className="bg-[#FFDAD6] border-[2.5px] border-ink rounded-xl px-3 py-2 text-xs font-extrabold text-[#93000A]"
            >
              ⚠️ {actionError}
            </div>
          )}

          {/* Guess Controls */}
          <div
            className={`brutal-card p-4 space-y-3 ${
              view.isYourTurn ? '' : 'opacity-55 pointer-events-none'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => setGuessValue((v) => Math.max(view.minBound, v - 5))}
                className="min-h-[48px] min-w-[48px] rounded-xl bg-cream-dim border-[2.5px] border-ink font-black text-sm cursor-pointer"
              >
                -5
              </button>
              <button
                type="button"
                onClick={() => setGuessValue((v) => Math.max(view.minBound, v - 1))}
                className="min-h-[48px] min-w-[48px] rounded-xl bg-white border-[2.5px] border-ink font-black text-lg cursor-pointer"
              >
                -1
              </button>

              <input
                type="number"
                min={view.minBound}
                max={view.maxBound}
                value={guessValue}
                onChange={(e) => setGuessValue(Number.parseInt(e.target.value, 10) || view.minBound)}
                aria-label="Angka tebakan"
                className="w-20 min-h-[52px] text-center font-display text-3xl bg-cream border-[3px] border-ink rounded-2xl"
              />

              <button
                type="button"
                onClick={() => setGuessValue((v) => Math.min(view.maxBound, v + 1))}
                className="min-h-[48px] min-w-[48px] rounded-xl bg-white border-[2.5px] border-ink font-black text-lg cursor-pointer"
              >
                +1
              </button>
              <button
                type="button"
                onClick={() => setGuessValue((v) => Math.min(view.maxBound, v + 5))}
                className="min-h-[48px] min-w-[48px] rounded-xl bg-cream-dim border-[2.5px] border-ink font-black text-sm cursor-pointer"
              >
                +5
              </button>
            </div>

            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setGuessValue(midpoint)}
                className="brutal-btn bg-cream-dim text-ink rounded-full px-4 py-3 min-h-[50px] text-sm cursor-pointer"
              >
                Tengah ({midpoint})
              </button>
              <button
                type="button"
                disabled={!view.isYourTurn}
                onClick={() => submitAction({ type: 'guess', value: guessValue })}
                className="brutal-btn flex-1 bg-coral text-ink rounded-full py-3 min-h-[52px] text-xl cursor-pointer"
              >
                🎯 TEBAK {guessValue}!
              </button>
            </div>

            <button
              type="button"
              disabled={!view.isYourTurn}
              onClick={() => submitAction({ type: 'pass' })}
              className="w-full min-h-[48px] rounded-full border-[2.5px] border-ink bg-white text-muted font-extrabold text-xs cursor-pointer"
            >
              Lewati Giliran (Pass)
            </button>
          </div>

          {/* Recent Guesses */}
          <div className="brutal-card p-4 space-y-2">
            <h2 className="font-display text-lg text-ink">Riwayat Tebakan Ronde {view.round}</h2>
            {view.guesses.length === 0 ? (
              <p className="text-xs font-bold text-muted">
                Belum ada yang menebak di ronde ini.
              </p>
            ) : (
              <div className="space-y-1.5 max-h-36 overflow-y-auto">
                {[...view.guesses].reverse().map((g, idx) => (
                  <div
                    key={`${g.round}-${idx}`}
                    className="flex items-center justify-between bg-cream border-[2px] border-ink rounded-xl px-3 py-1.5 text-xs font-extrabold"
                  >
                    <span>
                      {g.playerName} tebak <strong>{g.value}</strong>
                    </span>
                    <span
                      className={
                        g.clue === 'exact'
                          ? 'text-ink bg-mint px-2 py-0.5 rounded-full border border-ink'
                          : 'text-coral-dark'
                      }
                    >
                      {g.clue === 'higher'
                        ? 'Lebih BESAR ▲'
                        : g.clue === 'lower'
                          ? 'Lebih KECIL ▼'
                          : '🎯 TEPAT!'}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Live Scoreboard */}
          <div className="grid grid-cols-2 gap-2 pb-4">
            {view.players.map((p) => (
              <div
                key={p.id}
                className={`border-[2.5px] border-ink rounded-2xl px-3 py-2 flex items-center justify-between gap-2 ${
                  p.id === view.currentTurnPlayerId ? 'bg-yellow' : 'bg-white'
                }`}
              >
                <span className="font-extrabold text-xs text-ink truncate">
                  {p.isBot ? '🤖 ' : ''}
                  {p.name}
                  {p.id === session.playerId ? ' (Kamu)' : ''}
                </span>
                <span className="font-display text-base text-ink shrink-0">{p.score}</span>
              </div>
            ))}
          </div>
        </main>
      </div>
    );
  }

  // MABAR HP LOBBY (Phone-only, VIP can add bots & start)
  return (
    <div className="min-h-[100dvh] bg-cream flex flex-col pt-safe pb-safe animate-stage-enter">
      <header className="sticky top-0 z-30 bg-cream/95 border-b-[2px] border-ink/10 px-4 py-3">
        <div className="max-w-md mx-auto flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="brutal-pill bg-sky text-ink px-3 py-1 font-display text-sm">
              MABAR HP
            </span>
            <span className="brutal-pill bg-yellow text-ink px-3 py-1 font-display text-sm tracking-widest">
              {room.code}
            </span>
          </div>
          <SettingsToggles compact />
        </div>
      </header>

      <main className="max-w-md mx-auto w-full px-4 py-4 flex flex-col gap-4 flex-1">
        {disconnected && (
          <div
            role="status"
            className="bg-[#FFDAD6] border-[3px] border-ink rounded-2xl p-3 text-center text-sm font-extrabold text-[#93000A]"
          >
            📡 Terputus, nyambung lagi...
          </div>
        )}

        {/* Room Code & Share Link Card */}
        <div className="brutal-card p-5 text-center space-y-3">
          <span className="brutal-pill bg-cream-dim text-ink px-3 py-0.5 text-xs">
            🔗 BAGIKAN KE TEMEN (DEKAT ATAU JAUH)
          </span>
          <div className="font-display text-5xl tracking-[0.22em] text-ink">{room.code}</div>
          <button
            type="button"
            onClick={handleCopyShareLink}
            className={`brutal-btn rounded-full px-5 py-3 min-h-[48px] text-base w-full cursor-pointer ${
              copiedLink ? 'bg-mint text-ink' : 'bg-yellow text-ink'
            }`}
          >
            {copiedLink ? '✓ Link Undangan Disalin!' : '📋 Salin Link Undangan'}
          </button>
        </div>

        {/* Players Roster */}
        <div className="brutal-card p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-2xl text-ink">
              Pemain ({room.players.length}/{MAX_PLAYERS})
            </h2>
            {isVip && currentMeta?.supportsBots && (
              <div className="flex gap-1.5">
                <button
                  type="button"
                  disabled={room.players.length >= MAX_PLAYERS}
                  onClick={() => {
                    unlockAudio();
                    playCue('ui_click');
                    getSocket().emit('mabar:add_bot', { code: room.code });
                  }}
                  className="brutal-pill bg-sky text-ink px-3 py-1.5 min-h-[48px] text-xs cursor-pointer disabled:opacity-45"
                >
                  + Bot
                </button>
                {hasBots && (
                  <button
                    type="button"
                    onClick={() => {
                      unlockAudio();
                      playCue('ui_click');
                      getSocket().emit('mabar:remove_bot', { code: room.code });
                    }}
                    className="brutal-pill bg-cream-high text-ink px-3 py-1.5 min-h-[48px] text-xs cursor-pointer"
                  >
                    - Bot
                  </button>
                )}
              </div>
            )}
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            {room.players.map((p) => {
              const pIsVip = p.id === room.vipPlayerId;
              const pIsMe = p.id === session.playerId;
              return (
                <div
                  key={p.id}
                  className={`border-[2.5px] border-ink rounded-2xl p-2.5 shadow-brutal-xs flex items-center gap-2 ${
                    pIsMe ? 'bg-[#B7EAFF]' : 'bg-cream'
                  }`}
                >
                  <div
                    className="w-10 h-10 rounded-xl border-[2px] border-ink flex items-center justify-center shrink-0"
                    style={{ backgroundColor: p.color }}
                  >
                    <BlobAvatar avatar={p.avatar} size={30} />
                  </div>
                  <div className="min-w-0">
                    <div className="font-extrabold text-sm text-ink truncate">
                      {p.isBot ? '🤖 ' : ''}
                      {p.name}
                    </div>
                    <div className="text-[11px] font-extrabold text-muted">
                      {pIsVip ? '👑 VIP' : p.isBot ? 'Bot Otomatis' : p.connected ? '✓ Siap' : '⏳ Putus'}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Mabar Game Picker */}
        <div className="brutal-card p-4 space-y-2.5">
          <h2 className="font-display text-xl text-ink">Game Mabar HP</h2>
          {mabarGames.map((meta) => {
            const active = currentMeta?.id === meta.id;
            return (
              <button
                key={meta.id}
                type="button"
                disabled={!isVip}
                onClick={() => {
                  unlockAudio();
                  playCue('ui_click');
                  setSelectedGameId(meta.id);
                  getSocket().emit('mabar:select_game', { code: room.code, gameId: meta.id });
                }}
                className={`w-full text-left rounded-2xl p-3.5 border-[3px] border-ink ${
                  active ? 'bg-yellow shadow-brutal-sm' : 'bg-white'
                } ${isVip ? 'cursor-pointer' : 'cursor-default'}`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-display text-xl text-ink">{meta.title}</span>
                  <span className="brutal-pill bg-white px-2.5 py-0.5 text-[11px]">
                    {meta.minPlayers}–{meta.maxPlayers} Pemain
                  </span>
                </div>
                <p className="text-xs font-bold text-ink/80 mt-1">{meta.tagline}</p>
              </button>
            );
          })}
        </div>

        {actionError && (
          <div
            role="alert"
            className="bg-[#FFDAD6] border-[2.5px] border-ink rounded-xl px-3 py-2 text-xs font-extrabold text-[#93000A]"
          >
            ⚠️ {actionError}
          </div>
        )}

        {/* VIP Start or Non-VIP Wait */}
        <div className="space-y-2.5 pb-4">
          {isVip ? (
            <button
              type="button"
              disabled={!canStart}
              onClick={() => {
                unlockAudio();
                playCue('go');
                setActionError(null);
                getSocket().emit(
                  'mabar:start',
                  { code: room.code, gameId: currentMeta?.id },
                  (res) => {
                    if (res && !res.ok) setActionError(res.message);
                  },
                );
              }}
              className="brutal-btn w-full bg-coral hover:bg-coral-dark text-ink rounded-full py-4 min-h-[58px] text-2xl cursor-pointer"
            >
              {canStart
                ? '🚀 Mulai Main!'
                : `Butuh min. ${currentMeta?.minPlayers ?? 2} pemain (atau + Bot)`}
            </button>
          ) : (
            <div className="bg-sky border-[3px] border-ink rounded-2xl p-4 text-center font-extrabold text-sm text-ink shadow-brutal-sm">
              👑 Nunggu VIP ({vipPlayer?.name ?? 'ketua room'}) mulai permainan...
            </div>
          )}

          <button
            type="button"
            onClick={handleLeave}
            className="brutal-btn w-full bg-cream-high text-[#93000A] rounded-full py-3 min-h-[48px] text-base cursor-pointer"
          >
            Keluar dari Room
          </button>
        </div>
      </main>
    </div>
  );
}
