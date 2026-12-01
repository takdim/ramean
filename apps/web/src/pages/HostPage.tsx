import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import {
  MAX_PLAYERS,
  type GameHostHooks,
  type GameModule,
  type GameResult,
  type RoomSnapshot,
} from '@ramean/shared';
import { getGameById, getRegisteredGames } from '@games/registry';
import { getSocket } from '../lib/socket';
import {
  configureAudioRole,
  playCue,
  playSfx,
  setMusicTrack,
  stopMusic,
  unlockAudio,
  type MusicTrackId,
} from '../lib/audio';
import { getSettings } from '../lib/settings';
import { SettingsToggles } from '../components/TopBar';
import { QrCodeBox } from '../components/QrCodeBox';
import { BlobAvatar } from '../components/BlobAvatar';
import { ResultsPodium } from '../components/ResultsPodium';

const HOST_TOKEN_PREFIX = 'ramean:hostToken:';

interface HostLocationState {
  initialRoom?: RoomSnapshot;
  hostToken?: string;
}

export function HostPage() {
  const { code: rawCode } = useParams<{ code: string }>();
  const code = (rawCode ?? '').toUpperCase();
  const navigate = useNavigate();
  const location = useLocation();
  const locState = (location.state as HostLocationState | null) ?? null;

  const games = useMemo(() => getRegisteredGames(), []);

  const [room, setRoom] = useState<RoomSnapshot | null>(locState?.initialRoom ?? null);
  const [selectedGameId, setSelectedGameId] = useState<string | null>(
    locState?.initialRoom?.currentGameId ?? games[0]?.meta.id ?? null,
  );
  const [statusError, setStatusError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [confirmClose, setConfirmClose] = useState(false);
  const [lanIp, setLanIp] = useState<string | null>(null);
  const [buzzToast, setBuzzToast] = useState<string | null>(null);
  const [results, setResults] = useState<GameResult[]>([]);

  const hostTokenRef = useRef<string | null>(
    locState?.hostToken ??
      (() => {
        try {
          return sessionStorage.getItem(`${HOST_TOKEN_PREFIX}${code}`);
        } catch {
          return null;
        }
      })(),
  );

  const gameContainerRef = useRef<HTMLDivElement | null>(null);
  const activeGameRef = useRef<GameModule<HTMLElement> | null>(null);
  const rafIdRef = useRef<number | null>(null);
  const buzzTimerRef = useRef<number | null>(null);
  const prevPlayerCountRef = useRef<number>(locState?.initialRoom?.players.length ?? 0);

  // Configure host audio role and keep looping BGM synced with room state / active game
  useEffect(() => {
    configureAudioRole('host');
    return () => {
      stopMusic();
    };
  }, []);

  useEffect(() => {
    if (!room) {
      setMusicTrack('none');
      return;
    }
    if (room.state === 'lobby') {
      setMusicTrack('lobby');
      return;
    }
    if (room.state === 'playing') {
      const id = room.currentGameId ?? selectedGameId;
      if (id === 'kuis-cepat' || id === 'dorong-dorongan' || id === 'rebut-receh') {
        setMusicTrack(id as MusicTrackId);
      } else {
        setMusicTrack('lobby');
      }
      return;
    }
    setMusicTrack('none');
  }, [room?.state, room?.currentGameId, selectedGameId]);

  // Fetch LAN IP so QR code works for phones on same Wi-Fi even if host opened localhost
  useEffect(() => {
    fetch('/api/network-info')
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { lanIp?: string | null } | null) => {
        if (data?.lanIp) {
          setLanIp(data.lanIp);
        }
      })
      .catch(() => {});
  }, []);

  const joinBaseUrl = useMemo(() => {
    const configured = import.meta.env.VITE_PUBLIC_URL as string | undefined;
    if (configured) return configured.replace(/\/$/, '');

    const { protocol, hostname, port, origin } = window.location;
    if ((hostname === 'localhost' || hostname === '127.0.0.1') && lanIp) {
      return `${protocol}//${lanIp}${port ? `:${port}` : ''}`;
    }
    return origin;
  }, [lanIp]);

  const joinUrl = `${joinBaseUrl}/join/${code}`;

  const stopActiveGameLoop = useCallback(() => {
    if (rafIdRef.current !== null) {
      cancelAnimationFrame(rafIdRef.current);
      rafIdRef.current = null;
    }
    if (activeGameRef.current) {
      try {
        activeGameRef.current.end();
      } catch {
        // Ignore cleanup errors
      }
      activeGameRef.current = null;
    }
  }, []);

  // Socket lifecycle: reclaim room on load/reconnect, listen for updates & player inputs
  useEffect(() => {
    const socket = getSocket();

    const reclaimIfNeeded = () => {
      const token = hostTokenRef.current;
      if (!code || !token) {
        if (!room) {
          setStatusError(
            'Sesi host tidak ditemukan di browser ini. Bikin room baru dari halaman utama ya!',
          );
        }
        return;
      }

      socket.emit('host:reclaim', { code, hostToken: token }, (res) => {
        if (!res.ok) {
          setStatusError(res.message);
          return;
        }
        setStatusError(null);
        setRoom(res.room);
        if (res.room.currentGameId) {
          setSelectedGameId(res.room.currentGameId);
        }
      });
    };

    if (!locState?.initialRoom) {
      reclaimIfNeeded();
    }

    const onConnect = () => {
      reclaimIfNeeded();
    };

    const onLobbyUpdate = ({ room: nextRoom }: { room: RoomSnapshot }) => {
      if (nextRoom.code !== code) return;
      if (nextRoom.players.length > prevPlayerCountRef.current) {
        playCue('join');
      }
      prevPlayerCountRef.current = nextRoom.players.length;
      setRoom(nextRoom);
    };

    const onPlayerInput = ({
      playerId,
      data,
    }: {
      playerId: string;
      data: Parameters<GameModule['onInput']>[1];
    }) => {
      if (activeGameRef.current) {
        activeGameRef.current.onInput(playerId, data);
        return;
      }

      // Fun waiting-room buzzer cue on the host screen
      if (data.type === 'buzz') {
        playSfx('buzz');
        setRoom((current) => {
          const sender = current?.players.find((p) => p.id === playerId);
          if (sender) {
            setBuzzToast(`🔔 ${sender.name} mencet bel: "Yuk cepetan mulai!"`);
            if (buzzTimerRef.current !== null) {
              window.clearTimeout(buzzTimerRef.current);
            }
            buzzTimerRef.current = window.setTimeout(() => setBuzzToast(null), 2600);
          }
          return current;
        });
      }
    };

    const onRoomClosed = ({ message }: { message: string }) => {
      stopActiveGameLoop();
      setStatusError(message);
      setRoom(null);
    };

    socket.on('connect', onConnect);
    socket.on('lobby:update', onLobbyUpdate);
    socket.on('player:input', onPlayerInput);
    socket.on('room:closed', onRoomClosed);

    return () => {
      socket.off('connect', onConnect);
      socket.off('lobby:update', onLobbyUpdate);
      socket.off('player:input', onPlayerInput);
      socket.off('room:closed', onRoomClosed);
      if (buzzTimerRef.current !== null) {
        window.clearTimeout(buzzTimerRef.current);
      }
    };
  }, [code, locState?.initialRoom, stopActiveGameLoop]);

  // Ensure initial game selection is synced to server & players
  useEffect(() => {
    if (!room || room.state !== 'lobby' || !selectedGameId) return;
    const game = getGameById(selectedGameId);
    if (!game) return;
    if (room.currentGameId !== game.meta.id) {
      getSocket().emit('game:select', {
        code: room.code,
        gameId: game.meta.id,
        controllerType: game.meta.controllerType,
      });
    }
  }, [room, selectedGameId]);

  // Mount and run game loop whenever room enters "playing" state
  useEffect(() => {
    if (!room || room.state !== 'playing') {
      stopActiveGameLoop();
      return;
    }

    const game = getGameById(room.currentGameId ?? selectedGameId);
    const container = gameContainerRef.current;
    if (!game || !container) return;

    const socket = getSocket();
    const hooks: GameHostHooks = {
      sendFeedback: (payload, targetPlayerId) => {
        socket.emit('host:feedback', {
          code: room.code,
          targetPlayerId,
          payload,
        });
      },
      playSfx: (name) => playSfx(name, game.meta.id),
      isReduceMotion: () => getSettings().reduceMotion,
      onGameComplete: (finalResults) => {
        stopActiveGameLoop();
        setMusicTrack('none');
        playCue('win');
        setResults(finalResults);
        socket.emit('game:end', { code: room.code, results: finalResults });
      },
    };

    activeGameRef.current = game;
    game.mount?.(container, hooks);
    game.start(room.players);
    game.render();

    let lastTime = performance.now();
    const tick = (now: number) => {
      if (!activeGameRef.current) return;
      const dt = Math.min((now - lastTime) / 1000, 0.1);
      lastTime = now;
      activeGameRef.current.update(dt);
      activeGameRef.current.render();
      rafIdRef.current = requestAnimationFrame(tick);
    };
    rafIdRef.current = requestAnimationFrame(tick);

    return () => {
      stopActiveGameLoop();
    };
    // Intentionally start/restart only when entering playing state or switching game
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [room?.state, room?.currentGameId, stopActiveGameLoop]);

  const selectedGame = getGameById(selectedGameId) ?? games[0] ?? null;
  const connectedPlayers = room ? room.players.filter((p) => p.connected) : [];
  const totalPlayers = room?.players.length ?? 0;

  const canStart = Boolean(
    room &&
      selectedGame &&
      connectedPlayers.length >= selectedGame.meta.minPlayers &&
      totalPlayers <= selectedGame.meta.maxPlayers,
  );

  const handleSelectGame = (game: GameModule<HTMLElement>) => {
    if (!room) return;
    unlockAudio();
    playSfx('pop');
    setSelectedGameId(game.meta.id);
    getSocket().emit('game:select', {
      code: room.code,
      gameId: game.meta.id,
      controllerType: game.meta.controllerType,
    });
  };

  const handleStartGame = () => {
    if (!room || !selectedGame || !canStart) return;
    unlockAudio();
    playSfx('go');
    setResults([]);
    getSocket().emit('game:start', {
      code: room.code,
      gameId: selectedGame.meta.id,
      controllerType: selectedGame.meta.controllerType,
    });
  };

  const handlePlayAgain = () => {
    if (!room || !selectedGame) return;
    unlockAudio();
    playSfx('go');
    setResults([]);
    getSocket().emit('game:start', {
      code: room.code,
      gameId: selectedGame.meta.id,
      controllerType: selectedGame.meta.controllerType,
    });
  };

  const handleReturnLobby = () => {
    if (!room) return;
    unlockAudio();
    playSfx('pop');
    stopActiveGameLoop();
    setResults([]);
    getSocket().emit('game:return_lobby', { code: room.code });
  };

  const handleCloseRoom = () => {
    if (!room) return;
    unlockAudio();
    stopActiveGameLoop();
    getSocket().emit('host:close', { code: room.code });
    try {
      sessionStorage.removeItem(`${HOST_TOKEN_PREFIX}${room.code}`);
    } catch {
      // Ignore
    }
    navigate('/');
  };

  const handleCopyCode = () => {
    navigator.clipboard
      ?.writeText(code)
      .then(() => {
        playSfx('pop');
        setCopied(true);
        window.setTimeout(() => setCopied(false), 1800);
      })
      .catch(() => {});
  };

  const handleFullscreen = () => {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen?.().catch(() => {});
    } else {
      document.exitFullscreen?.().catch(() => {});
    }
  };

  // Closed or invalid host room state
  if (statusError && !room) {
    return (
      <div className="min-h-screen bg-cream flex items-center justify-center p-6">
        <div className="brutal-card max-w-md w-full p-8 text-center space-y-5">
          <div className="text-5xl">🛋️</div>
          <h1 className="font-display text-3xl text-ink">Room Tidak Aktif</h1>
          <p className="font-bold text-muted">{statusError}</p>
          <Link
            to="/"
            className="brutal-btn bg-coral hover:bg-coral-dark text-white rounded-full px-6 py-3 text-lg w-full"
          >
            ← Kembali ke Beranda
          </Link>
        </div>
      </div>
    );
  }

  if (!room) {
    return (
      <div className="min-h-screen bg-cream flex items-center justify-center p-6">
        <div className="brutal-card px-8 py-6 font-display text-2xl text-ink">
          Menghubungkan ke room {code}...
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-cream flex flex-col">
      {/* Compact Stage Top Bar */}
      <header className="w-full max-w-[1520px] mx-auto px-4 sm:px-6 lg:px-8 pt-4 pb-2">
        <div className="bg-white border-[3px] border-ink shadow-brutal-lg rounded-2xl px-4 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 flex-wrap">
            <Link to="/" className="font-display text-2xl sm:text-3xl text-ink">
              Rame<span className="text-coral">an</span>
            </Link>
            <span className="brutal-pill bg-coral text-white px-3 py-0.5 text-xs uppercase">
              <span className="w-2.5 h-2.5 rounded-full bg-white animate-ping" />
              {room.state === 'lobby'
                ? 'Lobby Aktif'
                : room.state === 'playing'
                  ? selectedGame?.meta.name ?? 'Sedang Main'
                  : 'Hasil Akhir'}
            </span>
            <span className="brutal-pill bg-yellow text-ink px-3 py-0.5 text-sm font-display tracking-widest">
              KODE: {room.code}
            </span>
            <span className="text-sm sm:text-base font-extrabold text-muted">
              👥 {connectedPlayers.length}/{MAX_PLAYERS} pemain online
            </span>
          </div>

          <div className="flex items-center gap-2">
            <SettingsToggles />
            <button
              type="button"
              onClick={handleFullscreen}
              className="hidden sm:inline-flex items-center gap-1.5 min-h-[44px] px-3 py-1.5 rounded-full border-[2.5px] border-ink bg-cream-dim font-extrabold text-sm shadow-brutal-xs active:translate-x-[2px] active:translate-y-[2px] active:shadow-none cursor-pointer"
            >
              ⛶ Layar Penuh
            </button>
            {room.state === 'playing' && (
              <button
                type="button"
                onClick={handleReturnLobby}
                className="inline-flex items-center gap-1 min-h-[44px] px-3.5 py-1.5 rounded-full border-[2.5px] border-ink bg-white hover:bg-cream-dim font-extrabold text-sm shadow-brutal-xs active:translate-x-[2px] active:translate-y-[2px] active:shadow-none cursor-pointer"
              >
                ← Lobby
              </button>
            )}
          </div>
        </div>
      </header>

      {/* STATE 1: LOBBY */}
      {room.state === 'lobby' && (
        <main
          key="host-lobby"
          className="animate-stage-enter flex-1 w-full max-w-[1520px] mx-auto px-4 sm:px-6 lg:px-8 py-4 flex flex-col gap-5"
        >
          {buzzToast && (
            <div className="bg-yellow border-[3px] border-ink rounded-2xl px-5 py-3 shadow-brutal font-extrabold text-ink text-center text-lg">
              {buzzToast}
            </div>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            {/* LEFT: QR & Code */}
            <section className="lg:col-span-4 xl:col-span-3 space-y-4">
              <div className="bg-white border-[4px] border-ink shadow-brutal-xl rounded-[24px] p-5 relative overflow-hidden">
                <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-sky text-ink border-[2px] border-ink shadow-brutal-xs text-xs font-extrabold uppercase mb-3">
                  📱 Cara Gabung Cepat
                </div>

                <QrCodeBox url={joinUrl} />

                <div className="mt-4 pt-3 border-t-[3px] border-ink space-y-2">
                  <div className="flex items-center justify-between text-xs font-extrabold uppercase text-muted">
                    <span>Kode Room</span>
                    <span className="bg-cream-high px-2 py-0.5 rounded border border-ink text-ink">
                      4 Karakter
                    </span>
                  </div>

                  <div className="flex items-center gap-2">
                    <div className="flex-1 bg-yellow border-[3px] border-ink shadow-brutal-sm rounded-xl py-2.5 px-3 text-center">
                      <span className="font-display text-4xl sm:text-5xl tracking-[0.22em] text-ink select-all">
                        {room.code}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={handleCopyCode}
                      className={`border-[3px] border-ink shadow-brutal-sm rounded-xl px-3.5 py-3 font-extrabold text-xs active:translate-x-[2px] active:translate-y-[2px] active:shadow-none cursor-pointer ${
                        copied ? 'bg-mint text-ink' : 'bg-white hover:bg-cream-dim text-ink'
                      }`}
                    >
                      {copied ? '✓ Disalin' : '📋 Salin'}
                    </button>
                  </div>
                </div>
              </div>

              <div className="bg-sky border-[3px] border-ink shadow-brutal rounded-2xl p-3.5 text-ink flex items-center gap-3">
                <div className="w-10 h-10 rounded-full bg-white border-[2px] border-ink flex items-center justify-center text-xl shrink-0">
                  📶
                </div>
                <div className="text-xs sm:text-sm font-extrabold leading-snug">
                  Pastikan HP di Wi-Fi yang sama dengan laptop/TV ini ya!
                </div>
              </div>
            </section>

            {/* CENTER: 8-Slot Live Player Roster */}
            <section className="lg:col-span-8 xl:col-span-5">
              <div className="bg-white border-[4px] border-ink shadow-brutal-xl rounded-[24px] p-5">
                <div className="flex items-center justify-between pb-3.5 border-b-[3px] border-ink">
                  <h2 className="font-display text-2xl sm:text-3xl text-ink">
                    Pemain Masuk ({room.players.length}/{MAX_PLAYERS})
                  </h2>
                  <span className="brutal-pill bg-cream-dim text-ink px-3 py-1 text-xs">
                    Min. {selectedGame?.meta.minPlayers ?? 2} Orang
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 pt-4">
                  {Array.from({ length: MAX_PLAYERS }, (_, idx) => {
                    const player = room.players[idx];
                    if (!player) {
                      return (
                        <div
                          key={`empty-${idx}`}
                          className="border-[3px] border-dashed border-ink/35 rounded-2xl p-3 bg-cream/60 flex items-center gap-3"
                        >
                          <div className="w-14 h-14 rounded-2xl border-[2px] border-dashed border-ink/35 flex items-center justify-center text-xl text-muted/60 shrink-0">
                            +
                          </div>
                          <div>
                            <div className="font-display text-lg text-muted/70">
                              Slot #{idx + 1} Kosong
                            </div>
                            <div className="text-xs font-bold text-muted/60">
                              Nunggu temen gabung...
                            </div>
                          </div>
                        </div>
                      );
                    }

                    return (
                      <div
                        key={player.id}
                        className={`relative border-[3px] border-ink rounded-2xl p-3 shadow-brutal flex items-center gap-3 transition-opacity ${
                          player.connected ? 'bg-cream' : 'bg-cream-high opacity-75'
                        }`}
                      >
                        <div
                          className="w-14 h-14 rounded-2xl border-[3px] border-ink shadow-brutal-xs flex items-center justify-center shrink-0"
                          style={{ backgroundColor: player.color }}
                        >
                          <BlobAvatar avatar={player.avatar} size={44} />
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="font-display text-xl sm:text-2xl text-ink truncate">
                            {player.name}
                          </div>
                          <div className="mt-1">
                            {player.connected ? (
                              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-mint text-ink border-[1.5px] border-ink text-xs font-extrabold">
                                <span className="w-2 h-2 rounded-full bg-ink" />
                                SIAP GAS!
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-yellow text-ink border-[1.5px] border-ink text-xs font-extrabold">
                                ⏳ Putus (60d cadangan)
                              </span>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>

                <div className="mt-4 p-3 bg-[#FFE089] border-[2.5px] border-ink rounded-xl flex items-center gap-2.5 text-sm font-extrabold text-ink">
                  <span className="text-lg">💡</span>
                  <span>
                    Ajak minimal {selectedGame?.meta.minPlayers ?? 2} temen scan QR di kiri,
                    lalu klik <strong>Mulai Main</strong>!
                  </span>
                </div>
              </div>
            </section>

            {/* RIGHT: Auto-discovered Game Picker */}
            <section className="lg:col-span-12 xl:col-span-4">
              <div className="bg-white border-[4px] border-ink shadow-brutal-xl rounded-[24px] p-5">
                <div className="flex items-center justify-between pb-3.5 border-b-[3px] border-ink">
                  <h2 className="font-display text-2xl sm:text-3xl text-ink">
                    Pilih Game
                  </h2>
                  <span className="text-xs font-extrabold bg-cream-dim px-2.5 py-1 rounded-lg border-[2px] border-ink">
                    {games.length} Tersedia
                  </span>
                </div>

                <div className="space-y-3 pt-4">
                  {games.length === 0 ? (
                    <div className="border-[3px] border-dashed border-ink/40 rounded-2xl p-6 text-center text-muted font-bold">
                      Belum ada game terdaftar di folder <code>games/</code>.
                    </div>
                  ) : (
                    games.map((game) => {
                      const isSelected = selectedGame?.meta.id === game.meta.id;
                      const countValid =
                        connectedPlayers.length >= game.meta.minPlayers &&
                        totalPlayers <= game.meta.maxPlayers;

                      return (
                        <button
                          key={game.meta.id}
                          type="button"
                          onClick={() => handleSelectGame(game)}
                          className={`w-full text-left rounded-2xl p-4 border-[3px] transition-all cursor-pointer relative ${
                            isSelected
                              ? 'border-ink bg-cream shadow-brutal-lg ring-4 ring-coral'
                              : 'border-ink bg-white hover:bg-cream shadow-brutal-sm'
                          }`}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <span
                              className="brutal-pill px-2.5 py-0.5 text-xs text-ink"
                              style={{ backgroundColor: game.meta.accentColor }}
                            >
                              {game.meta.badge}
                            </span>
                            {isSelected && (
                              <span className="brutal-pill bg-yellow text-ink px-2.5 py-0.5 text-xs">
                                ✓ DIPILIH
                              </span>
                            )}
                          </div>

                          <h3 className="font-display text-2xl text-ink mt-2">
                            {game.meta.name}
                          </h3>
                          <p className="text-sm font-bold text-muted mt-1 leading-snug">
                            {game.meta.description}
                          </p>

                          <div className="flex flex-wrap items-center gap-2 mt-3">
                            <span className="text-xs font-extrabold px-2.5 py-1 rounded-lg bg-white border-[2px] border-ink">
                              👥 {game.meta.minPlayers}–{game.meta.maxPlayers} Pemain
                            </span>
                            <span className="text-xs font-extrabold px-2.5 py-1 rounded-lg bg-white border-[2px] border-ink">
                              ⏱ ~{Math.round(game.meta.estimatedSeconds / 60)} Menit
                            </span>
                            {!countValid && (
                              <span className="text-xs font-extrabold px-2.5 py-1 rounded-lg bg-[#FFDAD6] text-[#93000A] border-[2px] border-ink">
                                {connectedPlayers.length < game.meta.minPlayers
                                  ? `Butuh ${game.meta.minPlayers - connectedPlayers.length} lagi`
                                  : `Maks. ${game.meta.maxPlayers} pemain`}
                              </span>
                            )}
                          </div>
                        </button>
                      );
                    })
                  )}
                </div>
              </div>
            </section>
          </div>

          {/* Sticky Bottom Command Bar */}
          <div className="sticky bottom-3 z-30 mt-auto">
            <div className="bg-white border-[4px] border-ink shadow-brutal-xl rounded-2xl p-4 flex flex-col sm:flex-row items-center justify-between gap-4">
              <div>
                <div className="font-display text-xl sm:text-2xl text-ink">
                  {selectedGame ? `Game: ${selectedGame.meta.name}` : 'Pilih game dulu'}
                </div>
                <p className="text-sm font-bold text-muted">
                  {canStart
                    ? 'Semua siap! Klik Mulai Main untuk langsung gas!'
                    : selectedGame
                      ? `Butuh minimal ${selectedGame.meta.minPlayers} pemain online untuk mulai.`
                      : 'Tambahkan modul game di folder games/.'}
                </p>
              </div>

              <div className="flex items-center gap-3 w-full sm:w-auto justify-end">
                <button
                  type="button"
                  onClick={() => setConfirmClose(true)}
                  className="brutal-btn bg-white hover:bg-[#FFDAD6] text-[#93000A] rounded-full px-5 py-3 text-base cursor-pointer"
                >
                  ✕ Bubar Room
                </button>
                <button
                  type="button"
                  onClick={handleStartGame}
                  disabled={!canStart}
                  className="brutal-btn flex-1 sm:flex-initial bg-coral hover:bg-coral-dark text-white rounded-full px-8 py-3.5 text-xl sm:text-2xl cursor-pointer"
                >
                  🚀 Mulai Main!
                </button>
              </div>
            </div>
          </div>
        </main>
      )}

      {/* STATE 2: PLAYING (Game Module mounts here) */}
      {room.state === 'playing' && (
        <main
          key="host-playing"
          className="animate-stage-enter flex-1 w-full max-w-[1520px] mx-auto px-4 sm:px-6 lg:px-8 py-4 flex"
        >
          <div
            ref={gameContainerRef}
            className="w-full flex-1 flex flex-col"
            data-game-stage={selectedGame?.meta.id ?? ''}
          />
        </main>
      )}

      {/* STATE 3: RESULTS */}
      {room.state === 'results' && (
        <main
          key="host-results"
          className="animate-stage-enter flex-1 w-full flex items-center justify-center py-4"
        >
          <ResultsPodium
            gameName={selectedGame?.meta.name ?? 'Ramean'}
            results={results}
            onPlayAgain={handlePlayAgain}
            onChangeGame={handleReturnLobby}
          />
        </main>
      )}

      {/* Confirm Close Room Modal */}
      {confirmClose && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 bg-ink/70 flex items-center justify-center p-4"
        >
          <div className="bg-white border-[4px] border-ink rounded-[28px] p-6 sm:p-8 max-w-sm w-full shadow-brutal-modal text-center space-y-5">
            <div className="text-4xl">👋</div>
            <h2 className="font-display text-3xl text-ink">Bubar Room {room.code}?</h2>
            <p className="font-bold text-muted">
              Semua pemain di room ini bakal langsung keluar.
            </p>
            <div className="flex gap-3">
              <button
                type="button"
                onClick={() => setConfirmClose(false)}
                className="brutal-btn flex-1 bg-white text-ink rounded-full py-3 text-lg cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={handleCloseRoom}
                className="brutal-btn flex-1 bg-coral text-white rounded-full py-3 text-lg cursor-pointer"
              >
                Ya, Bubar
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
