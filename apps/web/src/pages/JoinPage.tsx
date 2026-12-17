import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  AVATARS,
  DEFAULT_AVATAR_ID,
  MAX_NAME_LENGTH,
  MAX_PLAYERS,
  ROOM_CODE_LENGTH,
  type AvatarId,
  type GameResult,
  type HostFeedbackPayload,
  type PlayerInputData,
  type RoomSnapshot,
} from '@ramean/shared';
import { getGameById } from '@games/registry';
import { createInputSender, getSocket } from '../lib/socket';
import {
  configureAudioRole,
  playCue,
  playSfx,
  triggerHaptic,
  unlockAudio,
} from '../lib/audio';
import { useWakeLock } from '../lib/wakeLock';
import { BlobAvatar } from '../components/BlobAvatar';
import { SettingsToggles } from '../components/TopBar';
import {
  ChoiceController,
  INITIAL_QUIZ_HUD,
  reduceQuizHud,
  type QuizHudState,
} from '../controllers/ChoiceController';
import {
  INITIAL_ARENA_HUD,
  JoystickController,
  reduceArenaHud,
  type ArenaHudState,
} from '../controllers/JoystickController';
import { DualButtonController } from '../controllers/DualButtonController';
import { FishingController } from '../controllers/FishingController';
import {
  DrawController,
  INITIAL_DRAW_HUD,
  reduceDrawHud,
  type DrawHudState,
} from '../controllers/DrawController';
import {
  INITIAL_TETRIS_HUD,
  reduceTetrisHud,
  TetrisController,
  type TetrisHudState,
} from '../controllers/TetrisController';
import {
  INITIAL_RACE_HUD,
  RacingController,
  reduceRaceHud,
  type RaceHudState,
} from '../components/RacingController';
import { formatRaceTimeMs } from '@games/balap-liar/simulation';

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
    const targetCode = code?.toUpperCase() || localStorage.getItem(LAST_SESSION_KEY) || '';
    if (!targetCode) return null;
    const raw = localStorage.getItem(`${SESSION_PREFIX}${targetCode}`);
    if (!raw) return null;
    return JSON.parse(raw) as SavedSession;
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

export function JoinPage() {
  const { code: paramCode } = useParams<{ code?: string }>();
  const navigate = useNavigate();
  const initialCode = (paramCode ?? '').toUpperCase().slice(0, ROOM_CODE_LENGTH);

  const [codeDigits, setCodeDigits] = useState<string[]>(() =>
    Array.from({ length: ROOM_CODE_LENGTH }, (_, i) => initialCode[i] ?? ''),
  );
  const [name, setName] = useState('');
  const [avatar, setAvatar] = useState<AvatarId>(DEFAULT_AVATAR_ID);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const [session, setSession] = useState<SavedSession | null>(null);
  const [room, setRoom] = useState<RoomSnapshot | null>(null);
  const [disconnected, setDisconnected] = useState(false);
  const [hostGraceSec, setHostGraceSec] = useState<number>(60);
  const [renameNotice, setRenameNotice] = useState<string | null>(null);
  const [closedMessage, setClosedMessage] = useState<string | null>(null);
  const [pingMs, setPingMs] = useState<number | null>(null);
  const [buzzMessage, setBuzzMessage] = useState<string>(
    '🔔 Pencet bel biar host cepetan mulai!',
  );
  const [showAvatarModal, setShowAvatarModal] = useState(false);

  const [quizHud, setQuizHud] = useState<QuizHudState>(INITIAL_QUIZ_HUD);
  const [arenaHud, setArenaHud] = useState<ArenaHudState>(INITIAL_ARENA_HUD);
  const [raceHud, setRaceHud] = useState<RaceHudState>(INITIAL_RACE_HUD);
  const [drawHud, setDrawHud] = useState<DrawHudState>(INITIAL_DRAW_HUD);
  const [tetrisHud, setTetrisHud] = useState<TetrisHudState>(INITIAL_TETRIS_HUD);
  const [results, setResults] = useState<GameResult[]>([]);

  const digitRefs = useRef<Array<HTMLInputElement | null>>([]);
  const sessionRef = useRef<SavedSession | null>(null);
  sessionRef.current = session;

  // Phone stays muted until the player's first tap (and never plays room BGM)
  useEffect(() => {
    configureAudioRole('phone');
  }, []);

  // Keep phone awake while joined in a room
  useWakeLock(Boolean(session && room));

  // Sync URL param changes into the 4 code boxes
  useEffect(() => {
    if (!paramCode) return;
    const upper = paramCode.toUpperCase().slice(0, ROOM_CODE_LENGTH);
    setCodeDigits(Array.from({ length: ROOM_CODE_LENGTH }, (_, i) => upper[i] ?? ''));
  }, [paramCode]);

  const inputSender = useMemo(() => {
    if (!room) return null;
    return createInputSender(getSocket(), room.code);
  }, [room?.code]);

  const inputSenderRef = useRef(inputSender);
  inputSenderRef.current = inputSender;

  useEffect(() => {
    return () => {
      inputSender?.dispose();
    };
  }, [inputSender]);

  const attemptRejoin = useCallback(
    (saved: SavedSession, silentIfFailed: boolean) => {
      const socket = getSocket();
      setBusy(true);
      socket.emit(
        'player:rejoin',
        { code: saved.code, sessionToken: saved.sessionToken },
        (res) => {
          setBusy(false);
          if (!res.ok) {
            clearSession(saved.code);
            if (!silentIfFailed) {
              setError(res.message);
            }
            return;
          }
          const matched = res.room.players.find((p) => p.id === res.playerId);
          const restored: SavedSession = {
            code: res.room.code,
            playerId: res.playerId,
            sessionToken: saved.sessionToken,
            name: matched?.name ?? saved.name,
            avatar: matched?.avatar ?? saved.avatar,
          };
          saveSession(restored);
          setSession(restored);
          setRoom(res.room);
          setClosedMessage(null);
          setError(null);
          setDisconnected(false);
          inputSenderRef.current?.setPaused(false);
        },
      );
    },
    [],
  );

  // Phone sleep/wake and network recovery -> immediately reconnect and restore player
  useEffect(() => {
    const handleWakeOrOnline = () => {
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

    document.addEventListener('visibilitychange', handleWakeOrOnline);
    window.addEventListener('online', handleWakeOrOnline);
    return () => {
      document.removeEventListener('visibilitychange', handleWakeOrOnline);
      window.removeEventListener('online', handleWakeOrOnline);
    };
  }, [attemptRejoin]);

  // 60-second grace pause countdown when host disconnects mid-game
  const hostPausedMidGame = Boolean(room && room.state === 'playing' && !room.hostConnected);
  useEffect(() => {
    if (!hostPausedMidGame) {
      setHostGraceSec(60);
      return;
    }
    setHostGraceSec(60);
    const id = window.setInterval(() => {
      setHostGraceSec((prev) => Math.max(0, prev - 1));
    }, 1000);
    return () => window.clearInterval(id);
  }, [hostPausedMidGame]);

  // Auto-rejoin on mount if a saved session exists for this code (or last active room)
  useEffect(() => {
    const saved = loadSession(paramCode);
    if (saved && (!paramCode || saved.code === paramCode.toUpperCase())) {
      attemptRejoin(saved, true);
    }
  }, [paramCode, attemptRejoin]);

  // Socket event listeners for joined player
  useEffect(() => {
    const socket = getSocket();

    const onConnect = () => {
      setDisconnected(false);
      if (sessionRef.current) {
        // Keep draw queue paused until player:rejoin re-binds this socket.id on the server
        inputSenderRef.current?.setPaused(true);
        attemptRejoin(sessionRef.current, false);
      } else {
        inputSenderRef.current?.setPaused(false);
      }
    };

    const onDisconnect = () => {
      inputSenderRef.current?.setPaused(true);
      if (sessionRef.current) {
        setDisconnected(true);
      }
    };

    const onLobbyUpdate = ({ room: nextRoom }: { room: RoomSnapshot }) => {
      if (sessionRef.current && nextRoom.code === sessionRef.current.code) {
        setRoom(nextRoom);
      }
    };

    const onGameStart = () => {
      setResults([]);
      setQuizHud(INITIAL_QUIZ_HUD);
      setArenaHud(INITIAL_ARENA_HUD);
      setRaceHud(INITIAL_RACE_HUD);
      setDrawHud(INITIAL_DRAW_HUD);
      setTetrisHud(INITIAL_TETRIS_HUD);
      triggerHaptic([40, 30, 60]);
      playSfx('go');
    };

    const onGameEnd = ({ results: finalResults }: { results: GameResult[] }) => {
      setResults(finalResults);
      triggerHaptic([60, 40, 100]);
      playCue('win');
    };

    const onReturnLobby = () => {
      setResults([]);
      setQuizHud(INITIAL_QUIZ_HUD);
      setArenaHud(INITIAL_ARENA_HUD);
      setRaceHud(INITIAL_RACE_HUD);
      setDrawHud(INITIAL_DRAW_HUD);
      setTetrisHud(INITIAL_TETRIS_HUD);
    };

    const onHostFeedback = (payload: HostFeedbackPayload) => {
      if (payload.type === 'haptic') {
        triggerHaptic(payload.pattern);
        return;
      }
      if (payload.type === 'quiz:reveal') {
        if (payload.isCorrect) {
          playSfx('correct');
          triggerHaptic([40, 30, 80]);
        } else {
          playSfx('wrong');
          triggerHaptic(120);
        }
      }
      if (payload.type === 'draw:guess_result') {
        if (payload.status === 'correct') {
          playSfx('correct');
          triggerHaptic([40, 30, 80]);
        } else if (payload.status === 'close') {
          playSfx('pop');
          triggerHaptic([25, 20, 25]);
        } else {
          playSfx('wrong');
          triggerHaptic(70);
        }
      }
      setQuizHud((prev) => reduceQuizHud(prev, payload));
      setArenaHud((prev) => reduceArenaHud(prev, payload));
      setRaceHud((prev) => reduceRaceHud(prev, payload));
      setDrawHud((prev) => reduceDrawHud(prev, payload));
      setTetrisHud((prev) => reduceTetrisHud(prev, payload));
    };

    const onRoomClosed = ({ message }: { message: string }) => {
      if (sessionRef.current) {
        clearSession(sessionRef.current.code);
      }
      setSession(null);
      setRoom(null);
      setClosedMessage(message);
    };

    socket.on('connect', onConnect);
    socket.on('disconnect', onDisconnect);
    socket.on('lobby:update', onLobbyUpdate);
    socket.on('game:start', onGameStart);
    socket.on('game:end', onGameEnd);
    socket.on('game:return_lobby', onReturnLobby);
    socket.on('host:feedback', onHostFeedback);
    socket.on('room:closed', onRoomClosed);

    return () => {
      socket.off('connect', onConnect);
      socket.off('disconnect', onDisconnect);
      socket.off('lobby:update', onLobbyUpdate);
      socket.off('game:start', onGameStart);
      socket.off('game:end', onGameEnd);
      socket.off('game:return_lobby', onReturnLobby);
      socket.off('host:feedback', onHostFeedback);
      socket.off('room:closed', onRoomClosed);
    };
  }, [attemptRejoin]);

  // Periodic latency check for header badge
  useEffect(() => {
    if (!session) return;
    const socket = getSocket();
    const measure = () => {
      if (!socket.connected) return;
      const start = performance.now();
      socket.emit('ping:check', start, (echoed) => {
        setPingMs(Math.max(1, Math.round(performance.now() - echoed)));
      });
    };
    measure();
    const id = window.setInterval(measure, 8000);
    return () => window.clearInterval(id);
  }, [session]);

  const joinedCode = codeDigits.join('').toUpperCase();

  const handleDigitChange = (idx: number, raw: string) => {
    const clean = raw.replace(/[^a-zA-Z0-9]/g, '').toUpperCase();
    if (clean.length > 1) {
      // Handle full code paste into any box
      const next = Array.from({ length: ROOM_CODE_LENGTH }, (_, i) => clean[i] ?? '');
      setCodeDigits(next);
      const focusIdx = Math.min(clean.length, ROOM_CODE_LENGTH - 1);
      digitRefs.current[focusIdx]?.focus();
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

  const handleJoinSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    unlockAudio();
    playSfx('pop');
    setError(null);

    if (joinedCode.length !== ROOM_CODE_LENGTH) {
      setError('Masukkan 4 karakter kode room dari layar TV ya!');
      return;
    }

    if (!name.trim()) {
      setError('Isi nama panggilanmu dulu ya!');
      return;
    }

    setBusy(true);
    const socket = getSocket();
    const timeoutId = window.setTimeout(() => {
      setBusy(false);
      setError('Gagal nyambung ke server. Cek koneksi Wi-Fi kamu ya!');
    }, 6000);

    socket.emit('player:join', { code: joinedCode, name: name.trim(), avatar }, (res) => {
      window.clearTimeout(timeoutId);
      setBusy(false);
      if (!res.ok) {
        setError(res.message);
        triggerHaptic(80);
        return;
      }

      const me = res.room.players.find((p) => p.id === res.playerId);
      const assignedName = me?.name ?? name.trim();
      if (assignedName.toLowerCase() !== name.trim().toLowerCase()) {
        setRenameNotice(
          `Nama "${name.trim()}" sudah dipakai, jadi namamu otomatis diubah ke "${assignedName}"!`,
        );
      } else {
        setRenameNotice(null);
      }

      const nextSession: SavedSession = {
        code: res.room.code,
        playerId: res.playerId,
        sessionToken: res.sessionToken,
        name: assignedName,
        avatar: me?.avatar ?? avatar,
      };
      saveSession(nextSession);
      setSession(nextSession);
      setRoom(res.room);
      setClosedMessage(null);
      triggerHaptic([35, 25, 35]);
      if (res.room.mode === 'mabar') {
        navigate(`/mabar/${res.room.code}`, { replace: true });
        return;
      }
      navigate(`/join/${res.room.code}`, { replace: true });
    });
  };

  const handleSendInput = useCallback(
    (data: PlayerInputData) => {
      if (!inputSender) return;
      inputSender.send(data);
    },
    [inputSender],
  );

  const handleLeaveRoom = () => {
    if (!session) return;
    unlockAudio();
    playSfx('pop');
    getSocket().emit('player:leave', {
      code: session.code,
      sessionToken: session.sessionToken,
    });
    clearSession(session.code);
    setSession(null);
    setRoom(null);
    setResults([]);
    navigate('/join', { replace: true });
  };

  const handleAvatarChange = (nextAvatar: AvatarId) => {
    if (!session || !room) return;
    unlockAudio();
    playSfx('pop');
    getSocket().emit('player:update', { code: room.code, avatar: nextAvatar }, (res) => {
      if (res.ok) {
        const updated = { ...session, avatar: nextAvatar };
        saveSession(updated);
        setSession(updated);
        setShowAvatarModal(false);
      }
    });
  };

  const currentPlayer =
    room && session ? room.players.find((p) => p.id === session.playerId) ?? null : null;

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
              navigate('/join', { replace: true });
            }}
            className="brutal-btn bg-coral text-white rounded-full px-6 py-3.5 text-lg w-full cursor-pointer"
          >
            Gabung Room Lain
          </button>
        </div>
      </div>
    );
  }

  // JOIN FORM (not yet in room)
  if (!session || !room || !currentPlayer) {
    const selectedAvatarMeta = AVATARS.find((a) => a.id === avatar) ?? AVATARS[0]!;

    return (
      <div className="min-h-[100dvh] bg-cream flex flex-col pt-safe pb-safe">
        <div className="w-full max-w-md mx-auto px-4 pt-4 pb-8 flex-1 flex flex-col justify-center">
          {/* Header */}
          <div className="flex items-center justify-between mb-4">
            <Link to="/" className="font-display text-2xl text-ink">
              Rame<span className="text-coral">an</span>
            </Link>
            <SettingsToggles compact />
          </div>

          <div className="text-center mb-5">
            <span className="brutal-pill bg-yellow text-ink px-3.5 py-1 text-xs rotate-[-1deg]">
              📱 CONTROLLER HP
            </span>
            <h1 className="font-display text-4xl text-ink mt-2">Gabung Room 🎉</h1>
            <p className="text-sm font-bold text-muted mt-1">
              Ketik 4 huruf kode di layar TV atau laptop!
            </p>
          </div>

          {error && (
            <div
              role="alert"
              className="mb-4 bg-[#FFDAD6] border-[3px] border-ink rounded-2xl px-4 py-3 text-sm font-extrabold text-[#93000A] shadow-brutal-xs"
            >
              ⚠️ {error}
            </div>
          )}

          <form onSubmit={handleJoinSubmit} className="space-y-5">
            {/* 4-Box Room Code */}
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
                    inputMode="text"
                    autoCapitalize="characters"
                    autoCorrect="off"
                    spellCheck={false}
                    maxLength={4}
                    aria-label={`Karakter kode ke-${idx + 1}`}
                    value={digit}
                    onChange={(e) => handleDigitChange(idx, e.target.value)}
                    onKeyDown={(e) => handleDigitKeyDown(idx, e.key)}
                    className="w-full aspect-square min-h-[60px] text-center font-display text-3xl uppercase bg-white text-ink border-[3px] border-ink rounded-2xl shadow-brutal focus:outline-none focus:bg-[#B7EAFF] focus:translate-x-[2px] focus:translate-y-[2px] focus:shadow-brutal-xs transition-all"
                  />
                ))}
              </div>
            </div>

            {/* Nickname */}
            <div>
              <div className="flex items-center justify-between mb-1.5 px-1">
                <label
                  htmlFor="player-nickname"
                  className="text-sm font-extrabold uppercase text-ink"
                >
                  Nama Kamu
                </label>
                <span className="text-xs font-extrabold text-muted">
                  {name.trim().length}/{MAX_NAME_LENGTH}
                </span>
              </div>
              <input
                id="player-nickname"
                type="text"
                maxLength={MAX_NAME_LENGTH}
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Contoh: Bimo"
                autoComplete="nickname"
                className="w-full px-4 py-3.5 min-h-[54px] bg-white text-ink font-extrabold text-lg rounded-2xl border-[3px] border-ink shadow-brutal focus:outline-none focus:shadow-[6px_6px_0px_#FF6B4A] transition-all"
              />
            </div>

            {/* 8 Blob Avatars */}
            <div>
              <div className="flex items-center justify-between mb-2 px-1">
                <span className="text-sm font-extrabold uppercase text-ink">Pilih Avatar</span>
                <span className="brutal-pill bg-cream-high px-2.5 py-0.5 text-xs text-coral">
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
                        playSfx('pop');
                        triggerHaptic(20);
                        setAvatar(item.id);
                      }}
                      aria-label={item.label}
                      aria-pressed={selected}
                      className={`relative aspect-square min-h-[64px] rounded-2xl border-[3px] border-ink flex items-center justify-center transition-transform cursor-pointer ${
                        selected
                          ? 'bg-yellow shadow-brutal-sm ring-4 ring-coral scale-[1.03]'
                          : 'bg-white shadow-brutal-xs active:translate-y-0.5'
                      }`}
                    >
                      <BlobAvatar avatar={item.id} size={46} />
                      {selected && (
                        <span className="absolute -top-1.5 -right-1.5 w-6 h-6 rounded-full bg-coral text-white border-[2px] border-ink text-xs font-black flex items-center justify-center">
                          ✓
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>

            <button
              type="submit"
              disabled={busy}
              className="brutal-btn w-full bg-coral hover:bg-coral-dark text-white rounded-full py-4 min-h-[58px] text-2xl cursor-pointer"
            >
              {busy ? 'Menyambung...' : 'MASUK ROOM 🚀'}
            </button>
          </form>
        </div>
      </div>
    );
  }

  // PLAYING STATE: switch controller by game controllerType
  if (room.state === 'playing') {
    const usesRacing = room.controllerType === 'racing';
    const usesDualButton = room.controllerType === 'joystick+2buttons';
    const usesFishing = room.controllerType === 'gesture+button';
    const usesDraw = room.controllerType === 'draw';
    const usesTetris = room.controllerType === 'tetris';
    const usesJoystick =
      room.controllerType === 'joystick' || room.controllerType === 'joystick+button';

    const controller = usesTetris ? (
      <TetrisController
        roomCode={room.code}
        player={currentPlayer}
        hud={tetrisHud}
        pingMs={pingMs}
        onInput={handleSendInput}
      />
    ) : usesDraw ? (
      <DrawController
        roomCode={room.code}
        player={currentPlayer}
        hud={drawHud}
        pingMs={pingMs}
        onInput={handleSendInput}
      />
    ) : usesRacing ? (
      <RacingController
        roomCode={room.code}
        player={currentPlayer}
        hud={raceHud}
        pingMs={pingMs}
        onInput={handleSendInput}
      />
    ) : usesFishing ? (
      <FishingController
        roomCode={room.code}
        player={currentPlayer}
        hud={arenaHud}
        pingMs={pingMs}
        onInput={handleSendInput}
      />
    ) : usesDualButton ? (
      <DualButtonController
        roomCode={room.code}
        gameId={room.currentGameId}
        player={currentPlayer}
        hud={arenaHud}
        pingMs={pingMs}
        onInput={handleSendInput}
      />
    ) : usesJoystick ? (
      <JoystickController
        roomCode={room.code}
        gameId={room.currentGameId}
        player={currentPlayer}
        hud={arenaHud}
        pingMs={pingMs}
        showActionButton={room.controllerType === 'joystick+button'}
        onInput={handleSendInput}
      />
    ) : (
      <ChoiceController
        roomCode={room.code}
        player={currentPlayer}
        hud={quizHud}
        pingMs={pingMs}
        onSelectChoice={(choiceIndex) => {
          setQuizHud((prev) => ({ ...prev, lockedChoice: choiceIndex }));
          handleSendInput({
            type: 'choice',
            choiceIndex,
            clientTimestamp: Date.now(),
          });
        }}
      />
    );

    return (
      <>
        {controller}
        {disconnected && (
          <div
            role="status"
            className="fixed inset-0 z-50 bg-ink/75 flex items-center justify-center p-5"
          >
            <div className="brutal-card p-6 text-center max-w-xs w-full space-y-3 animate-brutal-pop">
              <div className="text-4xl">📡</div>
              <div className="font-display text-2xl text-ink">Terputus, nyambung lagi...</div>
              <p className="text-sm font-bold text-muted">
                Jangan tutup tab dulu ya. Slot kamu dicadangkan 60 detik!
              </p>
            </div>
          </div>
        )}
        {!disconnected && hostPausedMidGame && (
          <div
            role="status"
            className="fixed inset-0 z-50 bg-ink/80 flex items-center justify-center p-5"
          >
            <div className="brutal-card p-6 text-center max-w-sm w-full space-y-4 animate-brutal-pop">
              <div className="text-5xl">⏸️</div>
              <h2 className="font-display text-3xl text-ink">Host Terputus</h2>
              <p className="text-sm font-bold text-muted">
                Permainan dijeda sementara sambil nunggu layar TV / laptop nyambung lagi...
              </p>
              <div className="brutal-pill bg-yellow text-ink px-4 py-1.5 font-display text-xl justify-center">
                {hostGraceSec > 0
                  ? `Menunggu host: ${hostGraceSec}d`
                  : 'Host belum kembali'}
              </div>
              <button
                type="button"
                onClick={handleLeaveRoom}
                className="brutal-btn bg-white text-ink rounded-full px-5 py-3 min-h-[48px] text-base w-full cursor-pointer"
              >
                Keluar dari Room
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  // RESULTS STATE: personal score & rank on phone
  if (room.state === 'results') {
    const myResult = results.find((r) => r.playerId === currentPlayer.id);
    const total = results.length || room.players.length;
    const isCoopKitchen = room.currentGameId === 'dapur-rusuh';
    const isCoopTali = room.currentGameId === 'tali-jodoh';
    const isMalingKosan = room.currentGameId === 'maling-kosan';
    const isArungJeram = room.currentGameId === 'arung-jeram';
    const isTetrisBattle = room.currentGameId === 'tetris-battle';
    const isBomKampung = room.currentGameId === 'bom-kampung';
    const isLomba17 = room.currentGameId === 'lomba-17an';
    const isOperMercon = room.currentGameId === 'oper-mercon';
    const isHujanMortir = room.currentGameId === 'hujan-mortir';
    const isUbinLava = room.currentGameId === 'ubin-lava';
    const isTarkamBola = room.currentGameId === 'tarkam-bola';
    const isKejarKaleng = room.currentGameId === 'kejar-kaleng';
    const isBentengRusuh = room.currentGameId === 'benteng-rusuh';
    const isPindahanRusuh = room.currentGameId === 'pindahan-rusuh';
    const isLampuMerah = room.currentGameId === 'lampu-merah';

    return (
      <div className="min-h-[100dvh] bg-cream flex flex-col pt-safe pb-safe px-4 py-6 animate-stage-enter">
        <div className="max-w-md mx-auto w-full flex-1 flex flex-col justify-center gap-5">
          <div className="brutal-card p-6 text-center space-y-4 animate-podium-rise">
            <span className="brutal-pill bg-yellow text-ink px-4 py-1 text-sm">
              {isCoopKitchen
                ? '🍳 DAPUR SELESAI!'
                : isCoopTali
                  ? '💕 TALI JODOH SELESAI!'
                  : isMalingKosan
                    ? '🕵️ OPERASI MALING SELESAI!'
                    : isArungJeram
                      ? '🚣 EKSPEDISI SUNGAI SELESAI!'
                      : isTetrisBattle
                        ? '🧱 TETRIS BATTLE SELESAI!'
                        : isBomKampung
                          ? '💣 BOM KAMPUNG SELESAI!'
                          : isLomba17
                            ? '🇮🇩 LOMBA 17-AN SELESAI!'
                            : isOperMercon
                              ? '💣 OPER MERCON SELESAI!'
                              : isHujanMortir
                                ? '☄️ HUJAN MORTIR SELESAI!'
                                : isUbinLava
                                  ? '🌋 UBIN LAVA SELESAI!'
                                  : isTarkamBola
                                    ? '⚽ LAGA TARKAM SELESAI!'
                                    : isKejarKaleng
                                      ? '🥤 KEJAR KALENG SELESAI!'
                                      : isBentengRusuh
                                        ? '🏯 BENTENG RUSUH SELESAI!'
                                        : isPindahanRusuh
                                          ? '📦 PINDAHAN RUSUH SELESAI!'
                                          : isLampuMerah
                                            ? '🚦 LAMPU MERAH SELESAI!'
                                            : '🏆 PERMAINAN SELESAI'}
            </span>

            <div
              className="w-24 h-24 mx-auto rounded-[28px] border-[3px] border-ink shadow-brutal flex items-center justify-center"
              style={{ backgroundColor: currentPlayer.color }}
            >
              <BlobAvatar avatar={currentPlayer.avatar} size={74} />
            </div>

            <div>
              <h1 className="font-display text-4xl text-ink">{currentPlayer.name}</h1>
              {myResult ? (
                <>
                  {isCoopKitchen || isCoopTali ? (
                    <>
                      <div className="font-display text-4xl text-coral mt-2">
                        Skor Tim: {myResult.score.toLocaleString('id-ID')}
                      </div>
                      <div className="text-sm font-extrabold text-muted mt-1">
                        {isCoopTali
                          ? 'Lihat skor kekompakan, bintang, & gelar pasangan di layar TV!'
                          : 'Lihat bintang, pesanan, & MVP dapur di layar TV!'}
                      </div>
                    </>
                  ) : (
                    <>
                      <div className="font-display text-5xl text-coral mt-2">
                        Juara #{myResult.rank}{' '}
                        <span className="text-xl text-muted">dari {total}</span>
                      </div>
                      <div className="font-display text-3xl text-ink mt-1">
                        ⭐ {myResult.score.toLocaleString('id-ID')} poin
                      </div>
                    </>
                  )}
                  {typeof myResult.correctCount === 'number' &&
                    typeof myResult.totalQuestions === 'number' && (
                      <div className="text-sm font-extrabold text-muted mt-1">
                        ✓ {myResult.correctCount}/{myResult.totalQuestions} jawaban benar
                      </div>
                    )}
                  {(myResult.finishTimeMs !== undefined ||
                    myResult.bestLapMs !== undefined ||
                    myResult.dnf) && (
                    <div className="text-sm font-extrabold text-ink mt-1.5 space-y-0.5">
                      <div>
                        🏁 Waktu:{' '}
                        {myResult.dnf
                          ? 'DNF'
                          : formatRaceTimeMs(myResult.finishTimeMs)}
                      </div>
                      {myResult.bestLapMs !== undefined && (
                        <div className="text-muted">
                          ⚡ Lap Tercepat: {formatRaceTimeMs(myResult.bestLapMs)}
                        </div>
                      )}
                    </div>
                  )}
                </>
              ) : (
                <p className="font-bold text-muted mt-2">
                  Lihat papan peringkat lengkap di layar TV!
                </p>
              )}
            </div>
          </div>

          <div className="bg-sky border-[3px] border-ink rounded-2xl p-4 shadow-brutal text-center font-extrabold text-ink">
            👀 Nunggu host klik <strong>Main Lagi</strong> atau <strong>Ganti Game</strong> di
            layar TV...
          </div>
        </div>
      </div>
    );
  }

  // WAITING ROOM (LOBBY)
  const selectedGame = getGameById(room.currentGameId);

  return (
    <div className="min-h-[100dvh] bg-cream flex flex-col pt-safe pb-safe">
      {/* Top Bar */}
      <header className="sticky top-0 z-30 bg-cream/95 backdrop-blur-sm border-b-[2px] border-ink/10 px-4 py-3">
        <div className="max-w-md mx-auto flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="brutal-pill bg-coral text-white px-3 py-1 font-display text-sm">
              RAMEAN
            </span>
            <span className="brutal-pill bg-yellow text-ink px-3 py-1 font-display text-sm tracking-widest">
              {room.code}
            </span>
            {pingMs !== null && (
              <span className="text-xs font-extrabold text-muted">{pingMs}ms</span>
            )}
          </div>
          <SettingsToggles compact />
        </div>
      </header>

      <main className="animate-stage-enter max-w-md mx-auto w-full px-4 py-4 flex flex-col gap-4 flex-1">
        {disconnected && (
          <div
            role="status"
            className="bg-[#FFDAD6] border-[3px] border-ink rounded-2xl p-3 text-center text-sm font-extrabold text-[#93000A] shadow-brutal-xs"
          >
            📡 Terputus, nyambung lagi...
          </div>
        )}

        {renameNotice && (
          <div className="bg-yellow border-[3px] border-ink rounded-2xl px-3.5 py-2.5 text-xs font-extrabold text-ink shadow-brutal-xs flex items-center justify-between gap-2">
            <span>ℹ️ {renameNotice}</span>
            <button
              type="button"
              onClick={() => setRenameNotice(null)}
              aria-label="Tutup pemberitahuan"
              className="min-w-[48px] min-h-[48px] rounded-full bg-white border-[2px] border-ink font-black text-sm shrink-0"
            >
              ✕
            </button>
          </div>
        )}

        {/* Welcome Card */}
        <div className="brutal-card p-5 text-center flex flex-col items-center">
          <span className="brutal-pill bg-yellow text-ink px-3 py-0.5 text-xs mb-2">
            ✨ KAMU UDAH MASUK!
          </span>
          <h1 className="font-display text-3xl text-ink">Halo, {currentPlayer.name}! 🎉</h1>
          <p className="text-sm font-bold text-muted mt-1">
            Namamu udah muncul di layar TV. Tunggu host mulai ya!
          </p>

          <div
            className="w-24 h-24 mt-4 rounded-[28px] border-[3.5px] border-ink shadow-brutal flex items-center justify-center"
            style={{ backgroundColor: currentPlayer.color }}
          >
            <BlobAvatar avatar={currentPlayer.avatar} size={74} />
          </div>

          <span className="brutal-pill bg-mint text-ink px-3.5 py-1 text-xs mt-3">
            ● SIAP GAS!
          </span>
        </div>

        {/* Waiting Status */}
        <div className="bg-sky border-[3px] border-ink rounded-2xl p-4 shadow-brutal flex items-center gap-3">
          <div className="w-12 h-12 rounded-xl bg-white border-[2.5px] border-ink flex items-center justify-center text-2xl shrink-0">
            📺
          </div>
          <div className="min-w-0">
            <div className="font-display text-lg text-ink leading-tight">
              {room.hostConnected
                ? 'Nunggu host mulai game...'
                : 'Host lagi reconnect sebentar...'}
            </div>
            <p className="text-xs font-extrabold text-ink/80 truncate mt-0.5">
              {selectedGame
                ? `Game dipilih: ${selectedGame.meta.name}`
                : 'Host lagi milih game di layar TV'}
            </p>
          </div>
        </div>

        {/* Players in Room */}
        <div className="space-y-2">
          <div className="flex items-center justify-between px-1">
            <h2 className="font-display text-xl text-ink">Temen di Room</h2>
            <span className="brutal-pill bg-yellow text-ink px-2.5 py-0.5 text-xs">
              {room.players.length} / {MAX_PLAYERS}
            </span>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            {room.players.map((p) => {
              const isMe = p.id === currentPlayer.id;
              return (
                <div
                  key={p.id}
                  className={`border-[2.5px] border-ink rounded-2xl p-2.5 shadow-brutal-xs flex items-center gap-2 ${
                    isMe ? 'bg-[#B7EAFF]' : 'bg-white'
                  } ${p.connected ? '' : 'opacity-60'}`}
                >
                  <div
                    className="w-10 h-10 rounded-xl border-[2px] border-ink flex items-center justify-center shrink-0"
                    style={{ backgroundColor: p.color }}
                  >
                    <BlobAvatar avatar={p.avatar} size={30} />
                  </div>
                  <div className="min-w-0">
                    <div className="font-extrabold text-sm text-ink truncate">
                      {p.name} {isMe ? '(Kamu)' : ''}
                    </div>
                    <div className="text-[11px] font-bold text-muted">
                      {p.connected ? '✓ Siap' : '⏳ Putus'}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Fun Waiting-Room Buzzer & Haptic Test */}
        <div className="bg-yellow border-[3px] border-ink rounded-2xl p-4 shadow-brutal space-y-3">
          <div className="flex items-center justify-between">
            <span className="font-display text-lg text-ink">Iseng Sambil Nunggu</span>
            <span className="brutal-pill bg-white px-2.5 py-0.5 text-[11px]">Tes HP</span>
          </div>
          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => {
                unlockAudio();
                playSfx('buzz');
                triggerHaptic([40, 30, 40]);
                handleSendInput({ type: 'buzz' });
                setBuzzMessage('🔊 TIIIT! Bel kamu bunyi di layar TV!');
              }}
              className="brutal-btn bg-coral text-white rounded-full py-3 min-h-[48px] text-base cursor-pointer"
            >
              🔔 Pencet Bel!
            </button>
            <button
              type="button"
              onClick={() => {
                unlockAudio();
                playSfx('pop');
                triggerHaptic([80, 40, 80]);
                setBuzzMessage('📳 Bzzzt! HP kamu siap tempur!');
              }}
              className="brutal-btn bg-white text-ink rounded-full py-3 min-h-[48px] text-base cursor-pointer"
            >
              📳 Tes Getar
            </button>
          </div>
          <div className="bg-white/90 border-[2px] border-ink rounded-xl px-3 py-2 text-xs font-extrabold text-center text-ink">
            {buzzMessage}
          </div>
        </div>

        {/* Footer Actions */}
        <div className="flex items-center gap-2.5 pb-4">
          <button
            type="button"
            onClick={() => setShowAvatarModal(true)}
            className="brutal-btn flex-1 bg-white text-ink rounded-full py-3 min-h-[48px] text-base cursor-pointer"
          >
            🎨 Ganti Avatar
          </button>
          <button
            type="button"
            onClick={handleLeaveRoom}
            className="brutal-btn bg-cream-high text-[#93000A] rounded-full px-5 py-3 min-h-[48px] text-base cursor-pointer"
          >
            Keluar
          </button>
        </div>
      </main>

      {/* Change Avatar Modal */}
      {showAvatarModal && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 bg-ink/70 flex items-center justify-center p-4"
        >
          <div className="bg-white border-[4px] border-ink rounded-[28px] p-6 max-w-sm w-full shadow-brutal-modal space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-2xl text-ink">Pilih Avatar Baru</h2>
              <button
                type="button"
                onClick={() => setShowAvatarModal(false)}
                aria-label="Tutup pilihan avatar"
                className="min-w-[48px] min-h-[48px] rounded-full bg-cream-dim border-[2.5px] border-ink font-black cursor-pointer"
              >
                ✕
              </button>
            </div>
            <div className="grid grid-cols-4 gap-2.5">
              {AVATARS.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleAvatarChange(item.id)}
                  className={`aspect-square rounded-2xl border-[3px] border-ink flex items-center justify-center cursor-pointer ${
                    item.id === currentPlayer.avatar
                      ? 'bg-yellow ring-4 ring-coral'
                      : 'bg-cream'
                  }`}
                >
                  <BlobAvatar avatar={item.id} size={46} />
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
