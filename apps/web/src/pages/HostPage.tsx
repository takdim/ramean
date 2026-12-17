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
import {
  ALL_TRACKS as BALAP_TRACKS,
  getSelectedTrackId as getBalapTrackId,
  setSelectedTrackId as setBalapTrackId,
  type TrackSelection as BalapTrackSelection,
} from '@games/balap-liar/tracks';
import {
  ALL_LEVELS as DAPUR_LEVELS,
  getLevelHazardBadges,
} from '@games/dapur-rusuh/data';
import {
  getDapurChaosMode,
  getSelectedDapurLevelId,
  isLevelUnlocked,
  loadCampaignProgress,
  setDapurChaosMode,
  setSelectedDapurLevelId,
  type DapurCampaignProgress,
} from '@games/dapur-rusuh/campaign';
import {
  GIRING_BEBEK_PRESETS,
  GIRING_FARM_LIST,
  getSelectedGiringFarm,
  getSelectedGiringMode,
  getSelectedGiringPreset,
  setSelectedGiringFarm,
  setSelectedGiringMode,
  setSelectedGiringPreset,
  type GiringFarmId,
  type GiringModeId,
  type GiringPresetId,
} from '@games/giring-bebek/config';
import {
  PANCING_RUSUH_PRESETS,
  PANCING_VENUE_LIST,
  getSelectedPancingMode,
  getSelectedPancingPreset,
  getSelectedPancingVenue,
  setSelectedPancingMode,
  setSelectedPancingPreset,
  setSelectedPancingVenue,
  type PancingModeId,
  type PancingPresetId,
  type PancingVenueId,
} from '@games/pancing-rusuh/config';
import {
  CORET_CATEGORIES,
  CORET_SPEEDS,
  getSelectedCoretCategory,
  getSelectedCoretSpeed,
  setSelectedCoretCategory,
  setSelectedCoretSpeed,
  type CoretCategoryId,
  type CoretSpeedId,
} from '@games/coret-cepat/config';
import {
  TALI_MODES,
  getSelectedTaliMode,
  setSelectedTaliMode,
  type TaliModeId,
} from '@games/tali-jodoh/config';
import {
  MALING_MODES,
  getSelectedMalingMapId,
  getSelectedMalingMode,
  setSelectedMalingMapId,
  setSelectedMalingMode,
  type MalingMapId,
  type MalingModeId,
} from '@games/maling-kosan/config';
import { MALING_MAPS } from '@games/maling-kosan/levels';
import {
  ARUNG_MODES,
  getSelectedArungMode,
  getSelectedArungRiverId,
  setSelectedArungMode,
  setSelectedArungRiverId,
  type ArungModeId,
  type RiverId,
} from '@games/arung-jeram/config';
import { ARUNG_RIVERS } from '@games/arung-jeram/levels';
import {
  DORONG_MODES,
  getSelectedDorongArenaId,
  getSelectedDorongMode,
  setSelectedDorongArenaId,
  setSelectedDorongMode,
  type DorongArenaId,
  type DorongModeId,
} from '@games/dorong-dorongan/config';
import { DORONG_ARENAS } from '@games/dorong-dorongan/levels';
import {
  RECEH_MODES,
  getSelectedRecehMapId,
  getSelectedRecehMode,
  setSelectedRecehMapId,
  setSelectedRecehMode,
  type RecehMapId,
  type RecehModeId,
} from '@games/rebut-receh/config';
import { RECEH_MAPS } from '@games/rebut-receh/levels';
import {
  TETRIS_MODES,
  TETRIS_THEMES,
  getSelectedTetrisMode,
  getSelectedTetrisTheme,
  setSelectedTetrisMode,
  setSelectedTetrisTheme,
  type TetrisModeId,
  type TetrisThemeId,
} from '@games/tetris-battle/config';
import {
  BOM_MODES,
  getSelectedBomArenaId,
  getSelectedBomMode,
  setSelectedBomArenaId,
  setSelectedBomMode,
  type BomArenaId,
  type BomModeId,
} from '@games/bom-kampung/config';
import { BOM_ARENAS } from '@games/bom-kampung/levels';
import {
  LOMBA_MODES,
  getSelectedLombaMode,
  getSelectedLombaStageId,
  setSelectedLombaMode,
  setSelectedLombaStageId,
  type LombaModeId,
  type LombaStageId,
} from '@games/lomba-17an/config';
import { LOMBA_STAGES } from '@games/lomba-17an/levels';
import {
  OPER_MODES,
  getSelectedOperArenaId,
  getSelectedOperMode,
  setSelectedOperArenaId,
  setSelectedOperMode,
  type OperArenaId,
  type OperModeId,
} from '@games/oper-mercon/config';
import { OPER_ARENAS } from '@games/oper-mercon/levels';
import {
  MORTIR_MODES,
  getSelectedMortirArenaId,
  getSelectedMortirMode,
  setSelectedMortirArenaId,
  setSelectedMortirMode,
  type MortirArenaId,
  type MortirModeId,
} from '@games/hujan-mortir/config';
import { MORTIR_ARENAS } from '@games/hujan-mortir/levels';
import {
  UBIN_MODES,
  getSelectedUbinArenaId,
  getSelectedUbinMode,
  setSelectedUbinArenaId,
  setSelectedUbinMode,
  type UbinArenaId,
  type UbinModeId,
} from '@games/ubin-lava/config';
import { UBIN_ARENAS } from '@games/ubin-lava/levels';
import {
  TARKAM_MODES,
  getSelectedTarkamArenaId,
  getSelectedTarkamMode,
  setSelectedTarkamArenaId,
  setSelectedTarkamMode,
  type TarkamArenaId,
  type TarkamModeId,
} from '@games/tarkam-bola/config';
import { TARKAM_ARENAS } from '@games/tarkam-bola/levels';
import {
  KEJAR_MODES,
  getSelectedKejarMode,
  getSelectedKejarStageId,
  setSelectedKejarMode,
  setSelectedKejarStageId,
  type KejarModeId,
  type KejarStageId,
} from '@games/kejar-kaleng/config';
import { KEJAR_STAGES } from '@games/kejar-kaleng/levels';
import {
  BENTENG_MODES,
  getSelectedBentengMode,
  getSelectedBentengStageId,
  setSelectedBentengMode,
  setSelectedBentengStageId,
  type BentengModeId,
  type BentengStageId,
} from '@games/benteng-rusuh/config';
import { BENTENG_STAGES } from '@games/benteng-rusuh/levels';
import {
  PINDAHAN_MODES,
  getSelectedPindahanMode,
  getSelectedPindahanStageId,
  setSelectedPindahanMode,
  setSelectedPindahanStageId,
  type PindahanModeId,
  type PindahanStageId,
} from '@games/pindahan-rusuh/config';
import { PINDAHAN_STAGES } from '@games/pindahan-rusuh/levels';
import {
  LAMPU_MODES,
  getSelectedLampuMode,
  getSelectedLampuStageId,
  setSelectedLampuMode,
  setSelectedLampuStageId,
  type LampuModeId,
  type LampuStageId,
} from '@games/lampu-merah/config';
import { LAMPU_STAGES } from '@games/lampu-merah/levels';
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
import { getSettings, useSettings } from '../lib/settings';
import { SettingsToggles } from '../components/TopBar';
import { QrCodeBox } from '../components/QrCodeBox';
import { BlobAvatar } from '../components/BlobAvatar';
import { ResultsPodium } from '../components/ResultsPodium';
import { GamePreviewThumb } from '../components/GamePreviewThumb';

const HOST_TOKEN_PREFIX = 'ramean:hostToken:';
const HOST_STATE_PREFIX = 'ramean:hostState:';

interface HostLocationState {
  initialRoom?: RoomSnapshot;
  hostToken?: string;
  preselectGameId?: string;
}

interface PersistedHostState {
  selectedGameId: string | null;
  results: GameResult[];
}

function loadHostToken(code: string): string | null {
  try {
    return (
      sessionStorage.getItem(`${HOST_TOKEN_PREFIX}${code}`) ??
      localStorage.getItem(`${HOST_TOKEN_PREFIX}${code}`)
    );
  } catch {
    return null;
  }
}

function loadPersistedHostState(code: string): PersistedHostState | null {
  try {
    const raw = sessionStorage.getItem(`${HOST_STATE_PREFIX}${code}`);
    return raw ? (JSON.parse(raw) as PersistedHostState) : null;
  } catch {
    return null;
  }
}

function savePersistedHostState(code: string, data: PersistedHostState): void {
  try {
    sessionStorage.setItem(`${HOST_STATE_PREFIX}${code}`, JSON.stringify(data));
  } catch {
    // Ignore storage errors
  }
}

function clearHostStorage(code: string): void {
  try {
    sessionStorage.removeItem(`${HOST_TOKEN_PREFIX}${code}`);
    localStorage.removeItem(`${HOST_TOKEN_PREFIX}${code}`);
    sessionStorage.removeItem(`${HOST_STATE_PREFIX}${code}`);
  } catch {
    // Ignore storage errors
  }
}

export function HostPage() {
  const { code: rawCode } = useParams<{ code: string }>();
  const code = (rawCode ?? '').toUpperCase();
  const navigate = useNavigate();
  const location = useLocation();
  const locState = (location.state as HostLocationState | null) ?? null;

  const games = useMemo(() => getRegisteredGames(), []);
  const persisted = useMemo(() => loadPersistedHostState(code), [code]);

  const [room, setRoom] = useState<RoomSnapshot | null>(locState?.initialRoom ?? null);
  const [selectedGameId, setSelectedGameId] = useState<string | null>(
    locState?.preselectGameId ??
      locState?.initialRoom?.currentGameId ??
      persisted?.selectedGameId ??
      games[0]?.meta.id ??
      null,
  );
  const [statusError, setStatusError] = useState<string | null>(null);
  const [hostDisconnected, setHostDisconnected] = useState(false);
  const [copied, setCopied] = useState(false);
  const [confirmClose, setConfirmClose] = useState(false);
  const [lanIp, setLanIp] = useState<string | null>(null);
  const [settings, { setLowQuality }] = useSettings();
  const [suggestLowQuality, setSuggestLowQuality] = useState(false);
  const lowQualityDismissedRef = useRef(false);
  const [buzzToast, setBuzzToast] = useState<string | null>(null);
  const [results, setResults] = useState<GameResult[]>(persisted?.results ?? []);
  const [balapTrack, setBalapTrack] = useState<BalapTrackSelection>(() => getBalapTrackId());
  const [dapurLevelId, setDapurLevelId] = useState<string>(() => getSelectedDapurLevelId());
  const [dapurChaos, setDapurChaos] = useState<boolean>(() => getDapurChaosMode());
  const [dapurProgress, setDapurProgress] = useState<DapurCampaignProgress>(() =>
    loadCampaignProgress(),
  );
  const [giringMode, setGiringMode] = useState<GiringModeId>(() => getSelectedGiringMode());
  const [giringPreset, setGiringPreset] = useState<GiringPresetId>(() => getSelectedGiringPreset());
  const [giringFarm, setGiringFarm] = useState<GiringFarmId>(() => getSelectedGiringFarm());
  const [pancingMode, setPancingMode] = useState<PancingModeId>(() => getSelectedPancingMode());
  const [pancingPreset, setPancingPreset] = useState<PancingPresetId>(() =>
    getSelectedPancingPreset(),
  );
  const [pancingVenue, setPancingVenue] = useState<PancingVenueId>(() => getSelectedPancingVenue());
  const [coretCategory, setCoretCategory] = useState<CoretCategoryId>(() =>
    getSelectedCoretCategory(),
  );
  const [coretSpeed, setCoretSpeed] = useState<CoretSpeedId>(() => getSelectedCoretSpeed());
  const [taliMode, setTaliMode] = useState<TaliModeId>(() => getSelectedTaliMode());
  const [malingMapId, setMalingMapId] = useState<MalingMapId>(() => getSelectedMalingMapId());
  const [malingMode, setMalingMode] = useState<MalingModeId>(() => getSelectedMalingMode());
  const [arungRiverId, setArungRiverId] = useState<RiverId>(() => getSelectedArungRiverId());
  const [arungMode, setArungMode] = useState<ArungModeId>(() => getSelectedArungMode());
  const [dorongArenaId, setDorongArenaId] = useState<DorongArenaId>(() =>
    getSelectedDorongArenaId(),
  );
  const [dorongMode, setDorongMode] = useState<DorongModeId>(() => getSelectedDorongMode());
  const [recehMapId, setRecehMapId] = useState<RecehMapId>(() => getSelectedRecehMapId());
  const [recehMode, setRecehMode] = useState<RecehModeId>(() => getSelectedRecehMode());
  const [tetrisMode, setTetrisMode] = useState<TetrisModeId>(() => getSelectedTetrisMode());
  const [tetrisTheme, setTetrisTheme] = useState<TetrisThemeId>(() => getSelectedTetrisTheme());
  const [bomArenaId, setBomArenaId] = useState<BomArenaId>(() => getSelectedBomArenaId());
  const [bomMode, setBomMode] = useState<BomModeId>(() => getSelectedBomMode());
  const [lombaStageId, setLombaStageId] = useState<LombaStageId>(() => getSelectedLombaStageId());
  const [lombaMode, setLombaMode] = useState<LombaModeId>(() => getSelectedLombaMode());
  const [operArenaId, setOperArenaId] = useState<OperArenaId>(() => getSelectedOperArenaId());
  const [operMode, setOperMode] = useState<OperModeId>(() => getSelectedOperMode());
  const [mortirArenaId, setMortirArenaId] = useState<MortirArenaId>(() =>
    getSelectedMortirArenaId(),
  );
  const [mortirMode, setMortirMode] = useState<MortirModeId>(() => getSelectedMortirMode());
  const [ubinArenaId, setUbinArenaId] = useState<UbinArenaId>(() => getSelectedUbinArenaId());
  const [ubinMode, setUbinMode] = useState<UbinModeId>(() => getSelectedUbinMode());
  const [tarkamArenaId, setTarkamArenaId] = useState<TarkamArenaId>(() =>
    getSelectedTarkamArenaId(),
  );
  const [tarkamMode, setTarkamMode] = useState<TarkamModeId>(() => getSelectedTarkamMode());
  const [kejarStageId, setKejarStageId] = useState<KejarStageId>(() => getSelectedKejarStageId());
  const [kejarMode, setKejarMode] = useState<KejarModeId>(() => getSelectedKejarMode());
  const [bentengStageId, setBentengStageId] = useState<BentengStageId>(() =>
    getSelectedBentengStageId(),
  );
  const [bentengMode, setBentengMode] = useState<BentengModeId>(() => getSelectedBentengMode());
  const [pindahanStageId, setPindahanStageId] = useState<PindahanStageId>(() =>
    getSelectedPindahanStageId(),
  );
  const [pindahanMode, setPindahanMode] = useState<PindahanModeId>(() => getSelectedPindahanMode());
  const [lampuStageId, setLampuStageId] = useState<LampuStageId>(() => getSelectedLampuStageId());
  const [lampuMode, setLampuMode] = useState<LampuModeId>(() => getSelectedLampuMode());

  // Refresh host-only campaign progress whenever returning to lobby
  useEffect(() => {
    if (room?.state === 'lobby') {
      setDapurProgress(loadCampaignProgress());
      setDapurLevelId(getSelectedDapurLevelId());
    }
  }, [room?.state]);

  const hostTokenRef = useRef<string | null>(locState?.hostToken ?? loadHostToken(code));

  const gameContainerRef = useRef<HTMLDivElement | null>(null);
  const activeGameRef = useRef<GameModule<HTMLElement> | null>(null);
  const rafIdRef = useRef<number | null>(null);
  const buzzTimerRef = useRef<number | null>(null);
  const prevPlayersRef = useRef<Map<string, { name: string; connected: boolean }>>(
    new Map(
      (locState?.initialRoom?.players ?? []).map((p) => [
        p.id,
        { name: p.name, connected: p.connected },
      ]),
    ),
  );

  const showHostToast = useCallback((message: string, durationMs = 2800) => {
    setBuzzToast(message);
    if (buzzTimerRef.current !== null) {
      window.clearTimeout(buzzTimerRef.current);
    }
    buzzTimerRef.current = window.setTimeout(() => setBuzzToast(null), durationMs);
  }, []);

  // Persist lightweight host snapshot so page refresh restores selected game and podium results
  useEffect(() => {
    if (!code) return;
    savePersistedHostState(code, { selectedGameId, results });
  }, [code, selectedGameId, results]);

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
      if (
        id === 'kuis-cepat' ||
        id === 'dorong-dorongan' ||
        id === 'rebut-receh' ||
        id === 'coret-cepat' ||
        id === 'tali-jodoh' ||
        id === 'maling-kosan' ||
        id === 'arung-jeram' ||
        id === 'tetris-battle' ||
        id === 'bom-kampung' ||
        id === 'lomba-17an' ||
        id === 'oper-mercon' ||
        id === 'hujan-mortir' ||
        id === 'ubin-lava' ||
        id === 'tarkam-bola' ||
        id === 'kejar-kaleng' ||
        id === 'benteng-rusuh' ||
        id === 'pindahan-rusuh' ||
        id === 'lampu-merah'
      ) {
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
        setHostDisconnected(false);
        setRoom(res.room);
        if (res.room.currentGameId) {
          setSelectedGameId(res.room.currentGameId);
        }
        if (res.room.state === 'playing' && !activeGameRef.current) {
          showHostToast('Host tersambung kembali. Ronde dilanjutkan otomatis!', 3500);
        }
      });
    };

    if (!locState?.initialRoom) {
      reclaimIfNeeded();
    }

    const onConnect = () => {
      setHostDisconnected(false);
      reclaimIfNeeded();
    };

    const onDisconnect = () => {
      setHostDisconnected(true);
    };

    const onLobbyUpdate = ({ room: nextRoom }: { room: RoomSnapshot }) => {
      if (nextRoom.code !== code) return;

      const prevMap = prevPlayersRef.current;
      const nextMap = new Map(
        nextRoom.players.map((p) => [p.id, { name: p.name, connected: p.connected }]),
      );

      // Detect joins, mid-game disconnects, reconnects, and leaves
      for (const p of nextRoom.players) {
        const old = prevMap.get(p.id);
        if (!old) {
          playCue('join');
        } else if (old.connected && !p.connected && nextRoom.state === 'playing') {
          showHostToast(`📡 ${p.name} terputus (slot dicadangkan 60d)`, 3000);
        } else if (!old.connected && p.connected && nextRoom.state === 'playing') {
          playCue('join');
          showHostToast(`✅ ${p.name} nyambung lagi!`, 2500);
        }
      }

      if (nextRoom.state === 'playing') {
        for (const [id, old] of prevMap.entries()) {
          if (!nextMap.has(id)) {
            showHostToast(`👋 ${old.name} keluar dari room`, 3000);
          }
        }
      }

      prevPlayersRef.current = nextMap;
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
            showHostToast(`🔔 ${sender.name} mencet bel: "Yuk cepetan mulai!"`, 2600);
          }
          return current;
        });
      }
    };

    const onRoomClosed = ({ message }: { message: string }) => {
      stopActiveGameLoop();
      clearHostStorage(code);
      setStatusError(message);
      setRoom(null);
    };

    const onOnline = () => {
      if (!socket.connected) socket.connect();
      else reclaimIfNeeded();
    };

    socket.on('connect', onConnect);
    socket.on('disconnect', onDisconnect);
    socket.on('lobby:update', onLobbyUpdate);
    socket.on('player:input', onPlayerInput);
    socket.on('room:closed', onRoomClosed);
    window.addEventListener('online', onOnline);

    return () => {
      socket.off('connect', onConnect);
      socket.off('disconnect', onDisconnect);
      socket.off('lobby:update', onLobbyUpdate);
      socket.off('player:input', onPlayerInput);
      socket.off('room:closed', onRoomClosed);
      window.removeEventListener('online', onOnline);
      if (buzzTimerRef.current !== null) {
        window.clearTimeout(buzzTimerRef.current);
      }
    };
  }, [code, locState?.initialRoom, stopActiveGameLoop, showHostToast]);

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
    let fpsWindowStart = lastTime;
    let fpsFrames = 0;
    let lowFpsSeconds = 0;

    const tick = (now: number) => {
      if (!activeGameRef.current) return;
      const dt = Math.min((now - lastTime) / 1000, 0.1);
      lastTime = now;
      activeGameRef.current.update(dt);
      activeGameRef.current.render();

      // Auto-suggest Low Quality mode if FPS stays below 40 for 5 consecutive seconds
      fpsFrames += 1;
      const elapsedWindow = now - fpsWindowStart;
      if (elapsedWindow >= 1000) {
        const fps = (fpsFrames * 1000) / elapsedWindow;
        fpsFrames = 0;
        fpsWindowStart = now;

        if (fps < 40 && !getSettings().lowQuality && !lowQualityDismissedRef.current) {
          lowFpsSeconds += 1;
          if (lowFpsSeconds >= 5) {
            setSuggestLowQuality(true);
          }
        } else {
          lowFpsSeconds = 0;
        }
      }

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
    clearHostStorage(room.code);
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
          <h1 className="font-display text-3xl text-ink">Room Sudah Ditutup</h1>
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
            <SettingsToggles showLowQuality />
            <button
              type="button"
              onClick={handleFullscreen}
              className="hidden sm:inline-flex items-center gap-1.5 min-h-[48px] px-3.5 py-1.5 rounded-full border-[2.5px] border-ink bg-cream-dim font-extrabold text-sm shadow-brutal-xs active:translate-x-[2px] active:translate-y-[2px] active:shadow-none cursor-pointer"
            >
              ⛶ Layar Penuh
            </button>
            {room.state === 'playing' && (
              <button
                type="button"
                onClick={handleReturnLobby}
                className="inline-flex items-center gap-1 min-h-[48px] px-3.5 py-1.5 rounded-full border-[2.5px] border-ink bg-white hover:bg-cream-dim font-extrabold text-sm shadow-brutal-xs active:translate-x-[2px] active:translate-y-[2px] active:shadow-none cursor-pointer"
              >
                ← Lobby
              </button>
            )}
          </div>
        </div>
      </header>

      {suggestLowQuality && !settings.lowQuality && (
        <div
          role="status"
          className="max-w-[1520px] mx-auto w-full px-4 sm:px-6 lg:px-8 pt-2"
        >
          <div className="bg-yellow border-[3px] border-ink rounded-2xl px-4 py-2.5 shadow-brutal-sm flex flex-wrap items-center justify-between gap-3 text-sm font-extrabold text-ink">
            <span>
              🐢 Layar terdeteksi di bawah 40 FPS. Aktifkan <strong>Mode Ringan</strong> biar
              animasi lebih mulus?
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setLowQuality(true);
                  setSuggestLowQuality(false);
                }}
                className="brutal-pill bg-mint text-ink px-3.5 py-1.5 min-h-[44px] text-xs cursor-pointer"
              >
                ⚡ Aktifkan Mode Ringan
              </button>
              <button
                type="button"
                onClick={() => {
                  lowQualityDismissedRef.current = true;
                  setSuggestLowQuality(false);
                }}
                className="brutal-pill bg-white text-ink px-3 py-1.5 min-h-[44px] text-xs cursor-pointer"
              >
                Nanti Saja
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Closed or invalid host room state */}
      {hostDisconnected && (
        <div
          role="status"
          className="max-w-[1520px] mx-auto w-full px-4 sm:px-6 lg:px-8 pt-2"
        >
          <div className="bg-[#FFDAD6] border-[3px] border-ink rounded-2xl px-4 py-2.5 shadow-brutal-sm text-center font-extrabold text-[#93000A]">
            📡 Terputus, nyambung lagi... (Room aman hingga 10 menit)
          </div>
        </div>
      )}

      {room.state === 'playing' && buzzToast && (
        <div className="max-w-[1520px] mx-auto w-full px-4 sm:px-6 lg:px-8 pt-2">
          <div className="bg-yellow border-[3px] border-ink rounded-2xl px-4 py-2 shadow-brutal-sm text-center font-extrabold text-ink">
            {buzzToast}
          </div>
        </div>
      )}

      {room.state === 'playing' && connectedPlayers.length < 2 && (
        <div className="max-w-[1520px] mx-auto w-full px-4 sm:px-6 lg:px-8 pt-2">
          <div className="bg-cream-high border-[3px] border-ink rounded-2xl px-4 py-2 shadow-brutal-xs flex flex-wrap items-center justify-between gap-2 text-sm font-extrabold text-ink">
            <span>
              ⚠️ Pemain aktif tersisa {connectedPlayers.length} orang. Pemain yang terputus
              masih bisa masuk lagi dalam 60 detik.
            </span>
            <button
              type="button"
              onClick={handleReturnLobby}
              className="brutal-pill bg-white px-3 py-1 text-xs cursor-pointer"
            >
              Kembali ke Lobby
            </button>
          </div>
        </div>
      )}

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
                        <div key={game.meta.id} className="space-y-2.5">
                          <button
                            type="button"
                            onClick={() => handleSelectGame(game)}
                            className={`group w-full text-left rounded-2xl p-3.5 border-[3px] transition-all cursor-pointer relative ${
                              isSelected
                                ? 'border-ink bg-cream shadow-brutal-lg ring-4 ring-coral'
                                : 'border-ink bg-white hover:bg-cream shadow-brutal-sm'
                            }`}
                          >
                            <div className="mb-3">
                              <GamePreviewThumb
                                gameId={game.meta.id}
                                title={game.meta.name}
                                badge={game.meta.badge}
                                accentColor={game.meta.accentColor}
                                compact
                              />
                            </div>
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
                            {isSelected && game.meta.howToPlay && (
                              <div className="mt-2.5 bg-white border-[2px] border-ink rounded-xl px-3 py-2 text-xs font-extrabold text-ink whitespace-pre-line leading-relaxed">
                                <span className="uppercase text-[10px] text-coral-dark block mb-0.5">
                                  📖 Cara Main
                                </span>
                                {game.meta.howToPlay}
                              </div>
                            )}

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

                          {isSelected && game.meta.id === 'balap-liar' && (
                            <div
                              role="group"
                              aria-label="Pilih sirkuit Balap Liar"
                              className="bg-cream-dim border-[3px] border-ink rounded-2xl p-3 shadow-brutal-sm space-y-2"
                            >
                              <div className="flex items-center justify-between">
                                <span className="font-display text-base text-ink">
                                  🗺️ Pilih Sirkuit
                                </span>
                                <span className="text-[11px] font-extrabold text-muted">
                                  {BALAP_TRACKS.length} Sirkuit + Acak
                                </span>
                              </div>
                              <div className="grid grid-cols-2 gap-2">
                                {BALAP_TRACKS.map((track) => {
                                  const activeTrack = balapTrack === track.id;
                                  const themeIcon =
                                    track.theme === 'figure-eight'
                                      ? '♾️'
                                      : track.theme === 'beach'
                                        ? '🏖️'
                                        : track.theme === 'kampung'
                                          ? '🏘️'
                                          : '🌃';
                                  return (
                                    <button
                                      key={track.id}
                                      type="button"
                                      aria-pressed={activeTrack}
                                      onClick={() => {
                                        unlockAudio();
                                        playCue('ui_click');
                                        setBalapTrackId(track.id);
                                        setBalapTrack(track.id);
                                      }}
                                      className={`min-h-[48px] px-2.5 py-2 rounded-xl border-[2.5px] border-ink text-left text-xs font-extrabold cursor-pointer transition-colors ${
                                        activeTrack
                                          ? 'bg-yellow text-ink shadow-brutal-xs'
                                          : 'bg-white text-ink hover:bg-cream'
                                      }`}
                                    >
                                      <span className="block truncate">
                                        {themeIcon} {track.name}
                                      </span>
                                    </button>
                                  );
                                })}
                                <button
                                  type="button"
                                  aria-pressed={balapTrack === 'random'}
                                  onClick={() => {
                                    unlockAudio();
                                    playCue('ui_click');
                                    setBalapTrackId('random');
                                    setBalapTrack('random');
                                  }}
                                  className={`col-span-2 min-h-[48px] px-3 py-2 rounded-xl border-[2.5px] border-ink text-xs font-extrabold cursor-pointer transition-colors ${
                                    balapTrack === 'random'
                                      ? 'bg-sky text-ink shadow-brutal-xs'
                                      : 'bg-white text-ink hover:bg-cream'
                                  }`}
                                >
                                  🎲 Acak Sirkuit (Random)
                                </button>
                              </div>
                            </div>
                          )}

                          {isSelected && game.meta.id === 'dapur-rusuh' && (
                            <div
                              role="group"
                              aria-label="Pilih level campaign Dapur Rusuh"
                              className="bg-cream-dim border-[3px] border-ink rounded-2xl p-3 shadow-brutal-sm space-y-2.5"
                            >
                              <div className="flex items-center justify-between gap-2">
                                <div>
                                  <span className="font-display text-base text-ink block leading-tight">
                                    🍳 Campaign Dapur
                                  </span>
                                  <span className="text-[11px] font-extrabold text-muted">
                                    Raih min. ★ untuk buka level berikutnya
                                  </span>
                                </div>
                                <button
                                  type="button"
                                  aria-pressed={dapurChaos}
                                  onClick={() => {
                                    unlockAudio();
                                    playCue('ui_click');
                                    const next = !dapurChaos;
                                    setDapurChaosMode(next);
                                    setDapurChaos(next);
                                  }}
                                  className={`min-h-[40px] px-3 py-1 rounded-full border-[2.5px] border-ink text-xs font-black cursor-pointer transition-colors shrink-0 ${
                                    dapurChaos
                                      ? 'bg-coral text-white shadow-brutal-xs'
                                      : 'bg-white text-ink hover:bg-cream'
                                  }`}
                                  title="Gandakan frekuensi semua hazard (Meja Geser, Ban Berjalan, Kucing, Mati Lampu)"
                                >
                                  🌪️ Mode Kacau {dapurChaos ? 'ON' : 'OFF'}
                                </button>
                              </div>

                              <div className="space-y-2">
                                {DAPUR_LEVELS.map((lvl, lvlIdx) => {
                                  const unlocked = isLevelUnlocked(
                                    lvlIdx,
                                    DAPUR_LEVELS,
                                    dapurProgress,
                                  );
                                  const rec = dapurProgress[lvl.id];
                                  const earnedStars = rec?.bestStars ?? 0;
                                  const activeLvl = unlocked && dapurLevelId === lvl.id;
                                  const hazardBadges = getLevelHazardBadges(lvl);

                                  return (
                                    <button
                                      key={lvl.id}
                                      type="button"
                                      disabled={!unlocked}
                                      aria-pressed={activeLvl}
                                      onClick={() => {
                                        if (!unlocked) return;
                                        unlockAudio();
                                        playCue('ui_click');
                                        setSelectedDapurLevelId(lvl.id);
                                        setDapurLevelId(lvl.id);
                                      }}
                                      className={`w-full min-h-[54px] px-3 py-2 rounded-xl border-[2.5px] border-ink text-left transition-colors ${
                                        !unlocked
                                          ? 'bg-cream-high/80 text-muted opacity-70 cursor-not-allowed'
                                          : activeLvl
                                            ? 'bg-yellow text-ink shadow-brutal-xs cursor-pointer'
                                            : 'bg-white text-ink hover:bg-cream cursor-pointer'
                                      }`}
                                    >
                                      <div className="flex items-center justify-between gap-2">
                                        <span className="font-display text-sm leading-tight truncate">
                                          {unlocked ? `${lvl.order}. ${lvl.name}` : `🔒 ${lvl.order}. ${lvl.name}`}
                                        </span>
                                        <span className="text-xs font-black shrink-0">
                                          {unlocked ? (
                                            <span
                                              aria-label={`${earnedStars} dari 3 bintang`}
                                              className="tracking-tight"
                                            >
                                              {'★'.repeat(earnedStars)}
                                              <span className="opacity-30">
                                                {'☆'.repeat(3 - earnedStars)}
                                              </span>
                                            </span>
                                          ) : (
                                            'Terkunci'
                                          )}
                                        </span>
                                      </div>
                                      <div className="flex flex-wrap items-center gap-1 mt-1">
                                        {hazardBadges.length > 0 ? (
                                          hazardBadges.map((hb) => (
                                            <span
                                              key={hb}
                                              className="text-[10px] font-extrabold bg-white/85 text-ink border border-ink/40 rounded-md px-1.5 py-0.2"
                                            >
                                              {hb}
                                            </span>
                                          ))
                                        ) : (
                                          <span className="text-[10px] font-extrabold text-muted">
                                            ✨ Dapur Pemula
                                          </span>
                                        )}
                                        {rec && rec.bestScore > 0 && (
                                          <span className="ml-auto text-[10px] font-extrabold text-muted">
                                            Rekor: {rec.bestScore}
                                          </span>
                                        )}
                                      </div>
                                    </button>
                                  );
                                })}
                              </div>
                            </div>
                          )}

                          {isSelected && game.meta.id === 'giring-bebek' && (
                            <div
                              role="group"
                              aria-label="Pilih mode dan preset Giring Bebek"
                              className="bg-cream-dim border-[3px] border-ink rounded-2xl p-3 shadow-brutal-sm space-y-2.5"
                            >
                              <div>
                                <span className="font-display text-base text-ink block leading-tight">
                                  🦆 Mode Permainan
                                </span>
                                <div className="grid grid-cols-1 gap-1.5 mt-1.5">
                                  {(
                                    [
                                      {
                                        id: 'rebutan' as GiringModeId,
                                        label: '🦆 Rebutan Kandang',
                                        desc: 'Tiap pemain punya kandang sendiri (2–8P)',
                                        minP: 2,
                                      },
                                      {
                                        id: 'kerja-bareng' as GiringModeId,
                                        label: '🤝 Kerja Bareng',
                                        desc: '1 kandang bersama, kejar target 1–3 bintang',
                                        minP: 2,
                                      },
                                      {
                                        id: 'si-kucing' as GiringModeId,
                                        label: '🐈 Si Kucing (4–8P)',
                                        desc: '1 pemain bergilir jadi Kucing TERKAM!',
                                        minP: 4,
                                      },
                                    ] as const
                                  ).map((m) => {
                                    const locked = connectedPlayers.length < m.minP;
                                    const active = giringMode === m.id;
                                    return (
                                      <button
                                        key={m.id}
                                        type="button"
                                        disabled={locked}
                                        aria-pressed={active}
                                        onClick={() => {
                                          unlockAudio();
                                          playCue('ui_click');
                                          setSelectedGiringMode(m.id);
                                          setGiringMode(m.id);
                                        }}
                                        className={`min-h-[46px] px-3 py-1.5 rounded-xl border-[2.5px] border-ink text-left transition-colors ${
                                          locked
                                            ? 'bg-cream-high/80 text-muted opacity-65 cursor-not-allowed'
                                            : active
                                              ? 'bg-yellow text-ink shadow-brutal-xs cursor-pointer'
                                              : 'bg-white text-ink hover:bg-cream cursor-pointer'
                                        }`}
                                      >
                                        <div className="font-display text-sm leading-tight">
                                          {m.label}
                                        </div>
                                        <div className="text-[11px] font-bold text-muted leading-tight">
                                          {locked ? `Butuh min. ${m.minP} pemain` : m.desc}
                                        </div>
                                      </button>
                                    );
                                  })}
                                </div>
                              </div>

                              <div>
                                <span className="font-display text-sm text-ink block mb-1.5">
                                  ⚙️ Preset Kecepatan &amp; Predator
                                </span>
                                <div className="grid grid-cols-3 gap-1.5">
                                  {(['santai', 'normal', 'rusuh'] as GiringPresetId[]).map((pid) => {
                                    const pMeta = GIRING_BEBEK_PRESETS[pid];
                                    const active = giringPreset === pid;
                                    return (
                                      <button
                                        key={pid}
                                        type="button"
                                        aria-pressed={active}
                                        onClick={() => {
                                          unlockAudio();
                                          playCue('ui_click');
                                          setSelectedGiringPreset(pid);
                                          setGiringPreset(pid);
                                        }}
                                        className={`min-h-[42px] px-2 py-1.5 rounded-xl border-[2.5px] border-ink text-xs font-black cursor-pointer transition-colors ${
                                          active
                                            ? pid === 'rusuh'
                                              ? 'bg-coral text-white shadow-brutal-xs'
                                              : 'bg-sky text-ink shadow-brutal-xs'
                                            : 'bg-white text-ink hover:bg-cream'
                                        }`}
                                        title={pMeta.description}
                                      >
                                        {pMeta.badge}
                                      </button>
                                    );
                                  })}
                                </div>
                              </div>

                              <div>
                                <span className="font-display text-sm text-ink block mb-1.5">
                                  🌾 Tema Peternakan 3D (4 Lokasi)
                                </span>
                                <div className="grid grid-cols-2 gap-1.5">
                                  {GIRING_FARM_LIST.map((farm) => {
                                    const active = giringFarm === farm.id;
                                    return (
                                      <button
                                        key={farm.id}
                                        type="button"
                                        aria-pressed={active}
                                        onClick={() => {
                                          unlockAudio();
                                          playCue('ui_click');
                                          setSelectedGiringFarm(farm.id);
                                          setGiringFarm(farm.id);
                                        }}
                                        className={`min-h-[42px] px-2.5 py-1.5 rounded-xl border-[2.5px] border-ink text-left text-xs font-black cursor-pointer transition-colors ${
                                          active
                                            ? 'bg-mint text-ink shadow-brutal-xs'
                                            : 'bg-white text-ink hover:bg-cream'
                                        }`}
                                        title={farm.description}
                                      >
                                        <span className="block truncate">{farm.badge}</span>
                                      </button>
                                    );
                                  })}
                                </div>
                              </div>
                            </div>
                          )}

                          {isSelected && game.meta.id === 'pancing-rusuh' && (
                            <div
                              role="group"
                              aria-label="Pilih mode dan preset Pancing Rusuh"
                              className="bg-cream-dim border-[3px] border-ink rounded-2xl p-3 shadow-brutal-sm space-y-2.5"
                            >
                              <div>
                                <span className="font-display text-base text-ink block leading-tight">
                                  🎣 Mode Mancing
                                </span>
                                <div className="grid grid-cols-1 gap-1.5 mt-1.5">
                                  {(
                                    [
                                      {
                                        id: 'lomba' as PancingModeId,
                                        label: '🏆 Lomba Mancing',
                                        desc: 'Skor tertinggi menang, bonus Boss Ikan Raksasa',
                                      },
                                      {
                                        id: 'kuota' as PancingModeId,
                                        label: '🤝 Kuota Bareng',
                                        desc: 'Kerja sama tim kejar target poin 1–3 bintang',
                                      },
                                      {
                                        id: 'boss' as PancingModeId,
                                        label: '🐋 Ikan Raksasa',
                                        desc: 'Boss muncul cepat! Keroyok & bagi poin tarikan',
                                      },
                                    ] as const
                                  ).map((m) => {
                                    const active = pancingMode === m.id;
                                    return (
                                      <button
                                        key={m.id}
                                        type="button"
                                        aria-pressed={active}
                                        onClick={() => {
                                          unlockAudio();
                                          playCue('ui_click');
                                          setSelectedPancingMode(m.id);
                                          setPancingMode(m.id);
                                        }}
                                        className={`min-h-[46px] px-3 py-1.5 rounded-xl border-[2.5px] border-ink text-left cursor-pointer transition-colors ${
                                          active
                                            ? 'bg-yellow text-ink shadow-brutal-xs'
                                            : 'bg-white text-ink hover:bg-cream'
                                        }`}
                                      >
                                        <div className="font-display text-sm leading-tight">
                                          {m.label}
                                        </div>
                                        <div className="text-[11px] font-bold text-muted leading-tight">
                                          {m.desc}
                                        </div>
                                      </button>
                                    );
                                  })}
                                </div>
                              </div>

                              <div>
                                <span className="font-display text-sm text-ink block mb-1.5">
                                  ⚙️ Preset Kesulitan &amp; Hazard
                                </span>
                                <div className="grid grid-cols-3 gap-1.5">
                                  {(['santai', 'normal', 'rusuh'] as PancingPresetId[]).map((pid) => {
                                    const pMeta = PANCING_RUSUH_PRESETS[pid];
                                    const active = pancingPreset === pid;
                                    return (
                                      <button
                                        key={pid}
                                        type="button"
                                        aria-pressed={active}
                                        onClick={() => {
                                          unlockAudio();
                                          playCue('ui_click');
                                          setSelectedPancingPreset(pid);
                                          setPancingPreset(pid);
                                        }}
                                        className={`min-h-[42px] px-2 py-1.5 rounded-xl border-[2.5px] border-ink text-xs font-black cursor-pointer transition-colors ${
                                          active
                                            ? pid === 'rusuh'
                                              ? 'bg-coral text-white shadow-brutal-xs'
                                              : 'bg-sky text-ink shadow-brutal-xs'
                                            : 'bg-white text-ink hover:bg-cream'
                                        }`}
                                        title={pMeta.description}
                                      >
                                        {pMeta.badge}
                                      </button>
                                    );
                                  })}
                                </div>
                              </div>

                              <div>
                                <span className="font-display text-sm text-ink block mb-1.5">
                                  🌊 Lokasi Mancing 3D (4 Danau &amp; Laut)
                                </span>
                                <div className="grid grid-cols-2 gap-1.5">
                                  {PANCING_VENUE_LIST.map((venue) => {
                                    const active = pancingVenue === venue.id;
                                    return (
                                      <button
                                        key={venue.id}
                                        type="button"
                                        aria-pressed={active}
                                        onClick={() => {
                                          unlockAudio();
                                          playCue('ui_click');
                                          setSelectedPancingVenue(venue.id);
                                          setPancingVenue(venue.id);
                                        }}
                                        className={`min-h-[42px] px-2.5 py-1.5 rounded-xl border-[2.5px] border-ink text-left text-xs font-black cursor-pointer transition-colors ${
                                          active
                                            ? 'bg-sky text-ink shadow-brutal-xs'
                                            : 'bg-white text-ink hover:bg-cream'
                                        }`}
                                        title={venue.description}
                                      >
                                        <span className="block truncate">{venue.badge}</span>
                                      </button>
                                    );
                                  })}
                                </div>
                              </div>
                            </div>
                          )}

                          {isSelected && game.meta.id === 'coret-cepat' && (
                            <div
                              role="group"
                              aria-label="Pilih kategori kata dan kecepatan Coret Cepat"
                              className="bg-cream-dim border-[3px] border-ink rounded-2xl p-3 shadow-brutal-sm space-y-2.5"
                            >
                              <div>
                                <span className="font-display text-base text-ink block leading-tight">
                                  🎨 Kategori Kata
                                </span>
                                <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5 mt-1.5">
                                  {(
                                    [
                                      'campuran',
                                      'kuliner',
                                      'hewan',
                                      'tongkrongan',
                                      'aktivitas',
                                    ] as CoretCategoryId[]
                                  ).map((cid) => {
                                    const cMeta = CORET_CATEGORIES[cid];
                                    const active = coretCategory === cid;
                                    return (
                                      <button
                                        key={cid}
                                        type="button"
                                        aria-pressed={active}
                                        onClick={() => {
                                          unlockAudio();
                                          playCue('ui_click');
                                          setSelectedCoretCategory(cid);
                                          setCoretCategory(cid);
                                        }}
                                        className={`min-h-[42px] px-2.5 py-1.5 rounded-xl border-[2.5px] border-ink text-xs font-black cursor-pointer transition-colors ${
                                          active
                                            ? 'bg-yellow text-ink shadow-brutal-xs'
                                            : 'bg-white text-ink hover:bg-cream'
                                        }`}
                                        title={cMeta.description}
                                      >
                                        {cMeta.badge}
                                      </button>
                                    );
                                  })}
                                </div>
                              </div>

                              <div>
                                <span className="font-display text-sm text-ink block mb-1.5">
                                  ⏱️ Waktu Menggambar per Giliran
                                </span>
                                <div className="grid grid-cols-3 gap-1.5">
                                  {(['kilat', 'normal', 'santai'] as CoretSpeedId[]).map((sid) => {
                                    const sMeta = CORET_SPEEDS[sid];
                                    const active = coretSpeed === sid;
                                    return (
                                      <button
                                        key={sid}
                                        type="button"
                                        aria-pressed={active}
                                        onClick={() => {
                                          unlockAudio();
                                          playCue('ui_click');
                                          setSelectedCoretSpeed(sid);
                                          setCoretSpeed(sid);
                                        }}
                                        className={`min-h-[42px] px-2 py-1.5 rounded-xl border-[2.5px] border-ink text-xs font-black cursor-pointer transition-colors ${
                                          active
                                            ? sid === 'kilat'
                                              ? 'bg-coral text-white shadow-brutal-xs'
                                              : 'bg-sky text-ink shadow-brutal-xs'
                                            : 'bg-white text-ink hover:bg-cream'
                                        }`}
                                        title={sMeta.description}
                                      >
                                        {sMeta.badge}
                                      </button>
                                    );
                                  })}
                                </div>
                              </div>
                            </div>
                          )}

                          {isSelected && game.meta.id === 'tali-jodoh' && (
                            <div
                              role="group"
                              aria-label="Pilih mode Tali Jodoh"
                              className="bg-[#FFE4EC] border-[3px] border-ink rounded-2xl p-3 shadow-brutal-sm space-y-2"
                            >
                              <span className="font-display text-base text-ink block leading-tight">
                                💕 Pilih Mode Tali Jodoh
                              </span>
                              <div className="grid grid-cols-1 gap-1.5">
                                {(
                                  ['petualangan', 'romantis', 'chaos'] as TaliModeId[]
                                ).map((mid) => {
                                  const mMeta = TALI_MODES[mid];
                                  const active = taliMode === mid;
                                  return (
                                    <button
                                      key={mid}
                                      type="button"
                                      aria-pressed={active}
                                      onClick={() => {
                                        unlockAudio();
                                        playCue('ui_click');
                                        setSelectedTaliMode(mid);
                                        setTaliMode(mid);
                                      }}
                                      className={`min-h-[46px] px-3 py-1.5 rounded-xl border-[2.5px] border-ink text-left cursor-pointer transition-colors ${
                                        active
                                          ? mid === 'chaos'
                                            ? 'bg-coral text-white shadow-brutal-xs'
                                            : 'bg-yellow text-ink shadow-brutal-xs'
                                          : 'bg-white text-ink hover:bg-cream'
                                      }`}
                                    >
                                      <div className="font-display text-sm leading-tight">
                                        {mMeta.badge}
                                      </div>
                                      <div
                                        className={`text-[11px] font-bold leading-tight ${
                                          active && mid === 'chaos'
                                            ? 'text-white/90'
                                            : 'text-muted'
                                        }`}
                                      >
                                        {mMeta.description}
                                      </div>
                                    </button>
                                  );
                                })}
                              </div>
                            </div>
                          )}

                          {isSelected && game.meta.id === 'maling-kosan' && (
                            <div
                              role="group"
                              aria-label="Pilih lokasi dan mode Maling Kosan"
                              className="bg-[#EFE6FF] border-[3px] border-ink rounded-2xl p-3 shadow-brutal-sm space-y-2.5"
                            >
                              <div>
                                <span className="font-display text-base text-ink block leading-tight mb-1.5">
                                  🗺️ Pilih Lokasi Operasi (5 Map 3D)
                                </span>
                                <div className="grid grid-cols-1 gap-1.5">
                                  {MALING_MAPS.map((mp) => {
                                    const active = malingMapId === mp.id;
                                    return (
                                      <button
                                        key={mp.id}
                                        type="button"
                                        aria-pressed={active}
                                        onClick={() => {
                                          unlockAudio();
                                          playCue('ui_click');
                                          setSelectedMalingMapId(mp.id);
                                          setMalingMapId(mp.id);
                                        }}
                                        className={`min-h-[44px] px-3 py-1.5 rounded-xl border-[2.5px] border-ink text-left cursor-pointer transition-colors ${
                                          active
                                            ? 'bg-yellow text-ink shadow-brutal-xs'
                                            : 'bg-white text-ink hover:bg-cream'
                                        }`}
                                      >
                                        <div className="flex items-center justify-between gap-2">
                                          <span className="font-display text-sm leading-tight">
                                            {mp.badge}
                                          </span>
                                          <span className="text-[10px] font-black uppercase px-2 py-0.5 rounded-full bg-cream border border-ink">
                                            {mp.difficulty}
                                          </span>
                                        </div>
                                        <div className="text-[11px] font-bold text-muted leading-tight">
                                          {mp.tagline}
                                        </div>
                                      </button>
                                    );
                                  })}
                                </div>
                              </div>

                              <div>
                                <span className="font-display text-base text-ink block leading-tight mb-1.5">
                                  🎭 Pilih Mode Main
                                </span>
                                <div className="grid grid-cols-2 gap-1.5">
                                  {(['rebutan', 'komplotan'] as MalingModeId[]).map((mid) => {
                                    const mMeta = MALING_MODES[mid];
                                    const active = malingMode === mid;
                                    return (
                                      <button
                                        key={mid}
                                        type="button"
                                        aria-pressed={active}
                                        onClick={() => {
                                          unlockAudio();
                                          playCue('ui_click');
                                          setSelectedMalingMode(mid);
                                          setMalingMode(mid);
                                        }}
                                        className={`px-2.5 py-2 rounded-xl border-[2.5px] border-ink text-left cursor-pointer transition-colors ${
                                          active
                                            ? mid === 'rebutan'
                                              ? 'bg-coral text-white shadow-brutal-xs'
                                              : 'bg-mint text-ink shadow-brutal-xs'
                                            : 'bg-white text-ink hover:bg-cream'
                                        }`}
                                      >
                                        <div className="font-display text-sm leading-tight">
                                          {mMeta.badge}
                                        </div>
                                        <div
                                          className={`text-[10px] font-bold leading-tight mt-0.5 ${
                                            active && mid === 'rebutan'
                                              ? 'text-white/90'
                                              : 'text-muted'
                                          }`}
                                        >
                                          {mid === 'rebutan'
                                            ? 'Dorong teman & rebut skor!'
                                            : 'Kerja bareng target 3★!'}
                                        </div>
                                      </button>
                                    );
                                  })}
                                </div>
                              </div>
                            </div>
                          )}

                          {isSelected && game.meta.id === 'arung-jeram' && (
                            <div
                              role="group"
                              aria-label="Pilih sungai dan mode Arung Jeram"
                              className="bg-[#E0F7FA] border-[3px] border-ink rounded-2xl p-3 shadow-brutal-sm space-y-2.5"
                            >
                              <div>
                                <span className="font-display text-base text-ink block leading-tight mb-1.5">
                                  🌊 Pilih Sungai Ekspedisi (5 Sungai 3D)
                                </span>
                                <div className="grid grid-cols-1 gap-1.5">
                                  {ARUNG_RIVERS.map((rv) => {
                                    const active = arungRiverId === rv.id;
                                    return (
                                      <button
                                        key={rv.id}
                                        type="button"
                                        aria-pressed={active}
                                        onClick={() => {
                                          unlockAudio();
                                          playCue('ui_click');
                                          setSelectedArungRiverId(rv.id);
                                          setArungRiverId(rv.id);
                                        }}
                                        className={`min-h-[44px] px-3 py-1.5 rounded-xl border-[2.5px] border-ink text-left cursor-pointer transition-colors ${
                                          active
                                            ? 'bg-yellow text-ink shadow-brutal-xs'
                                            : 'bg-white text-ink hover:bg-cream'
                                        }`}
                                      >
                                        <div className="flex items-center justify-between gap-2">
                                          <span className="font-display text-sm leading-tight">
                                            {rv.badge}
                                          </span>
                                          <span className="text-[10px] font-black uppercase px-2 py-0.5 rounded-full bg-cream border border-ink">
                                            {rv.difficulty}
                                          </span>
                                        </div>
                                        <div className="text-[11px] font-bold text-muted leading-tight">
                                          {rv.tagline}
                                        </div>
                                      </button>
                                    );
                                  })}
                                </div>
                              </div>

                              <div>
                                <span className="font-display text-base text-ink block leading-tight mb-1.5">
                                  🚣 Pilih Mode Main
                                </span>
                                <div className="grid grid-cols-1 gap-1.5">
                                  {(['kompak', 'rebutan', 'solo'] as ArungModeId[]).map((mid) => {
                                    const mMeta = ARUNG_MODES[mid];
                                    const active = arungMode === mid;
                                    return (
                                      <button
                                        key={mid}
                                        type="button"
                                        aria-pressed={active}
                                        onClick={() => {
                                          unlockAudio();
                                          playCue('ui_click');
                                          setSelectedArungMode(mid);
                                          setArungMode(mid);
                                        }}
                                        className={`px-2.5 py-2 rounded-xl border-[2.5px] border-ink text-left cursor-pointer transition-colors ${
                                          active
                                            ? mid === 'kompak'
                                              ? 'bg-mint text-ink shadow-brutal-xs'
                                              : mid === 'solo'
                                                ? 'bg-yellow text-ink shadow-brutal-xs'
                                                : 'bg-coral text-white shadow-brutal-xs'
                                            : 'bg-white text-ink hover:bg-cream'
                                        }`}
                                      >
                                        <div className="font-display text-sm leading-tight">
                                          {mMeta.badge}
                                        </div>
                                        <div
                                          className={`text-[10px] font-bold leading-tight mt-0.5 ${
                                            active && mid === 'rebutan'
                                              ? 'text-white/90'
                                              : 'text-muted'
                                          }`}
                                        >
                                          {mMeta.description}
                                        </div>
                                      </button>
                                    );
                                  })}
                                </div>
                              </div>
                            </div>
                          )}

                          {isSelected && game.meta.id === 'dorong-dorongan' && (
                            <div
                              role="group"
                              aria-label="Pilih arena dan mode Dorong-dorongan 3D"
                              className="bg-[#FFE5D9] border-[3px] border-ink rounded-2xl p-3 shadow-brutal-sm space-y-2.5"
                            >
                              <div>
                                <span className="font-display text-base text-ink block leading-tight mb-1.5">
                                  🏟️ Pilih Arena Knockout (4 Panggung 3D)
                                </span>
                                <div className="grid grid-cols-1 gap-1.5">
                                  {DORONG_ARENAS.map((ar) => {
                                    const active = dorongArenaId === ar.id;
                                    return (
                                      <button
                                        key={ar.id}
                                        type="button"
                                        aria-pressed={active}
                                        onClick={() => {
                                          unlockAudio();
                                          playCue('ui_click');
                                          setSelectedDorongArenaId(ar.id);
                                          setDorongArenaId(ar.id);
                                        }}
                                        className={`min-h-[44px] px-3 py-1.5 rounded-xl border-[2.5px] border-ink text-left cursor-pointer transition-colors ${
                                          active
                                            ? 'bg-yellow text-ink shadow-brutal-xs'
                                            : 'bg-white text-ink hover:bg-cream'
                                        }`}
                                      >
                                        <div className="flex items-center justify-between gap-2">
                                          <span className="font-display text-sm leading-tight">
                                            {ar.emoji} {ar.name}
                                          </span>
                                          <span className="text-[10px] font-black uppercase px-2 py-0.5 rounded-full bg-cream border border-ink">
                                            {ar.difficulty}
                                          </span>
                                        </div>
                                        <div className="text-[11px] font-bold text-muted leading-tight">
                                          {ar.tagline}
                                        </div>
                                      </button>
                                    );
                                  })}
                                </div>
                              </div>
                              <div>
                                <span className="font-display text-sm text-ink block mb-1.5">
                                  💥 Mode Main
                                </span>
                                <div className="grid grid-cols-2 gap-1.5">
                                  {(['last-standing', 'ko-mania'] as DorongModeId[]).map((mid) => {
                                    const mMeta = DORONG_MODES[mid];
                                    const active = dorongMode === mid;
                                    return (
                                      <button
                                        key={mid}
                                        type="button"
                                        aria-pressed={active}
                                        onClick={() => {
                                          unlockAudio();
                                          playCue('ui_click');
                                          setSelectedDorongMode(mid);
                                          setDorongMode(mid);
                                        }}
                                        className={`px-2.5 py-2 rounded-xl border-[2.5px] border-ink text-left cursor-pointer transition-colors ${
                                          active
                                            ? 'bg-coral text-white shadow-brutal-xs'
                                            : 'bg-white text-ink hover:bg-cream'
                                        }`}
                                      >
                                        <div className="font-display text-sm leading-tight">
                                          {mMeta.badge}
                                        </div>
                                        <div
                                          className={`text-[10px] font-bold leading-tight mt-0.5 ${
                                            active ? 'text-white/90' : 'text-muted'
                                          }`}
                                        >
                                          {mMeta.description}
                                        </div>
                                      </button>
                                    );
                                  })}
                                </div>
                              </div>
                            </div>
                          )}

                          {isSelected && game.meta.id === 'rebut-receh' && (
                            <div
                              role="group"
                              aria-label="Pilih pulau dan mode Rebut Receh 3D"
                              className="bg-[#FFF4CC] border-[3px] border-ink rounded-2xl p-3 shadow-brutal-sm space-y-2.5"
                            >
                              <div>
                                <span className="font-display text-base text-ink block leading-tight mb-1.5">
                                  🏝️ Pilih Pulau Harta (4 Pulau 3D)
                                </span>
                                <div className="grid grid-cols-1 gap-1.5">
                                  {RECEH_MAPS.map((mp) => {
                                    const active = recehMapId === mp.id;
                                    return (
                                      <button
                                        key={mp.id}
                                        type="button"
                                        aria-pressed={active}
                                        onClick={() => {
                                          unlockAudio();
                                          playCue('ui_click');
                                          setSelectedRecehMapId(mp.id);
                                          setRecehMapId(mp.id);
                                        }}
                                        className={`min-h-[44px] px-3 py-1.5 rounded-xl border-[2.5px] border-ink text-left cursor-pointer transition-colors ${
                                          active
                                            ? 'bg-yellow text-ink shadow-brutal-xs'
                                            : 'bg-white text-ink hover:bg-cream'
                                        }`}
                                      >
                                        <div className="flex items-center justify-between gap-2">
                                          <span className="font-display text-sm leading-tight">
                                            {mp.badge}
                                          </span>
                                          <span className="text-[10px] font-black uppercase px-2 py-0.5 rounded-full bg-cream border border-ink">
                                            {mp.difficulty}
                                          </span>
                                        </div>
                                        <div className="text-[11px] font-bold text-muted leading-tight">
                                          {mp.tagline}
                                        </div>
                                      </button>
                                    );
                                  })}
                                </div>
                              </div>
                              <div>
                                <span className="font-display text-sm text-ink block mb-1.5">
                                  🪙 Mode Main
                                </span>
                                <div className="grid grid-cols-2 gap-1.5">
                                  {(['rebutan', 'tim-emas'] as RecehModeId[]).map((mid) => {
                                    const mMeta = RECEH_MODES[mid];
                                    const active = recehMode === mid;
                                    return (
                                      <button
                                        key={mid}
                                        type="button"
                                        aria-pressed={active}
                                        onClick={() => {
                                          unlockAudio();
                                          playCue('ui_click');
                                          setSelectedRecehMode(mid);
                                          setRecehMode(mid);
                                        }}
                                        className={`px-2.5 py-2 rounded-xl border-[2.5px] border-ink text-left cursor-pointer transition-colors ${
                                          active
                                            ? 'bg-mint text-ink shadow-brutal-xs'
                                            : 'bg-white text-ink hover:bg-cream'
                                        }`}
                                      >
                                        <div className="font-display text-sm leading-tight">
                                          {mMeta.badge}
                                        </div>
                                        <div className="text-[10px] font-bold leading-tight mt-0.5 text-muted">
                                          {mMeta.description}
                                        </div>
                                      </button>
                                    );
                                  })}
                                </div>
                              </div>
                            </div>
                          )}

                          {isSelected && game.meta.id === 'tetris-battle' && (
                            <div
                              role="group"
                              aria-label="Pilih mode dan panggung Tetris Battle 3D"
                              className="bg-[#F3E8FF] border-[3px] border-ink rounded-2xl p-3 shadow-brutal-sm space-y-2.5"
                            >
                              <div>
                                <span className="font-display text-base text-ink block leading-tight mb-1.5">
                                  🧱 Mode Battle (2–8 Pemain)
                                </span>
                                <div className="grid grid-cols-1 gap-1.5">
                                  {(['royale', 'blitz', 'kilat'] as TetrisModeId[]).map((mid) => {
                                    const mMeta = TETRIS_MODES[mid];
                                    const active = tetrisMode === mid;
                                    return (
                                      <button
                                        key={mid}
                                        type="button"
                                        aria-pressed={active}
                                        onClick={() => {
                                          unlockAudio();
                                          playCue('ui_click');
                                          setSelectedTetrisMode(mid);
                                          setTetrisMode(mid);
                                        }}
                                        className={`min-h-[44px] px-3 py-1.5 rounded-xl border-[2.5px] border-ink text-left cursor-pointer transition-colors ${
                                          active
                                            ? 'bg-yellow text-ink shadow-brutal-xs'
                                            : 'bg-white text-ink hover:bg-cream'
                                        }`}
                                      >
                                        <div className="font-display text-sm leading-tight">
                                          {mMeta.badge}
                                        </div>
                                        <div className="text-[11px] font-bold text-muted leading-tight">
                                          {mMeta.description}
                                        </div>
                                      </button>
                                    );
                                  })}
                                </div>
                              </div>
                              <div>
                                <span className="font-display text-sm text-ink block mb-1.5">
                                  🌈 Tema Panggung 3D
                                </span>
                                <div className="grid grid-cols-3 gap-1.5">
                                  {(['neon_arcade', 'cyber_tokyo', 'retro_sunset'] as TetrisThemeId[]).map(
                                    (tid) => {
                                      const tMeta = TETRIS_THEMES[tid];
                                      const active = tetrisTheme === tid;
                                      return (
                                        <button
                                          key={tid}
                                          type="button"
                                          aria-pressed={active}
                                          onClick={() => {
                                            unlockAudio();
                                            playCue('ui_click');
                                            setSelectedTetrisTheme(tid);
                                            setTetrisTheme(tid);
                                          }}
                                          className={`min-h-[42px] px-2 py-1.5 rounded-xl border-[2.5px] border-ink text-xs font-black cursor-pointer transition-colors ${
                                            active
                                              ? 'bg-purple-500 text-white shadow-brutal-xs'
                                              : 'bg-white text-ink hover:bg-cream'
                                          }`}
                                        >
                                          {tMeta.badge}
                                        </button>
                                      );
                                    },
                                  )}
                                </div>
                              </div>
                            </div>
                          )}

                          {isSelected && game.meta.id === 'bom-kampung' && (
                            <div
                              role="group"
                              aria-label="Pilih arena dan mode Bom Kampung 3D"
                              className="bg-[#FFE8D6] border-[3px] border-ink rounded-2xl p-3 shadow-brutal-sm space-y-2.5"
                            >
                              <div>
                                <span className="font-display text-base text-ink block leading-tight mb-1.5">
                                  💣 Pilih Arena Kampung (4 Panggung 3D)
                                </span>
                                <div className="grid grid-cols-1 gap-1.5">
                                  {BOM_ARENAS.map((ar) => {
                                    const active = bomArenaId === ar.id;
                                    return (
                                      <button
                                        key={ar.id}
                                        type="button"
                                        aria-pressed={active}
                                        onClick={() => {
                                          unlockAudio();
                                          playCue('ui_click');
                                          setSelectedBomArenaId(ar.id);
                                          setBomArenaId(ar.id);
                                        }}
                                        className={`min-h-[44px] px-3 py-1.5 rounded-xl border-[2.5px] border-ink text-left cursor-pointer transition-colors ${
                                          active
                                            ? 'bg-yellow text-ink shadow-brutal-xs'
                                            : 'bg-white text-ink hover:bg-cream'
                                        }`}
                                      >
                                        <div className="flex items-center justify-between gap-2">
                                          <span className="font-display text-sm leading-tight">
                                            {ar.emoji} {ar.name}
                                          </span>
                                          <span className="text-[10px] font-black uppercase px-2 py-0.5 rounded-full bg-cream border border-ink">
                                            {ar.difficulty}
                                          </span>
                                        </div>
                                        <div className="text-[11px] font-bold text-muted leading-tight">
                                          {ar.tagline}
                                        </div>
                                      </button>
                                    );
                                  })}
                                </div>
                              </div>
                              <div>
                                <span className="font-display text-sm text-ink block mb-1.5">
                                  🔥 Mode Main
                                </span>
                                <div className="grid grid-cols-2 gap-1.5">
                                  {BOM_MODES.map((m) => {
                                    const active = bomMode === m.id;
                                    return (
                                      <button
                                        key={m.id}
                                        type="button"
                                        aria-pressed={active}
                                        onClick={() => {
                                          unlockAudio();
                                          playCue('ui_click');
                                          setSelectedBomMode(m.id);
                                          setBomMode(m.id);
                                        }}
                                        className={`px-2.5 py-2 rounded-xl border-[2.5px] border-ink text-left cursor-pointer transition-colors ${
                                          active
                                            ? 'bg-coral text-white shadow-brutal-xs'
                                            : 'bg-white text-ink hover:bg-cream'
                                        }`}
                                      >
                                        <div className="font-display text-sm leading-tight">
                                          {m.emoji} {m.label}
                                        </div>
                                        <div
                                          className={`text-[10px] font-bold leading-tight mt-0.5 ${
                                            active ? 'text-white/90' : 'text-muted'
                                          }`}
                                        >
                                          {m.tagline}
                                        </div>
                                      </button>
                                    );
                                  })}
                                </div>
                              </div>
                            </div>
                          )}

                          {isSelected && game.meta.id === 'lomba-17an' && (
                            <div
                              role="group"
                              aria-label="Pilih arena dan mode Lomba 17-an 3D"
                              className="bg-[#FFE5EC] border-[3px] border-ink rounded-2xl p-3 shadow-brutal-sm space-y-2.5"
                            >
                              <div>
                                <span className="font-display text-sm text-ink block mb-1.5">
                                  🏆 Mode Lomba
                                </span>
                                <div className="grid grid-cols-2 gap-1.5">
                                  {LOMBA_MODES.map((m) => {
                                    const active = lombaMode === m.id;
                                    return (
                                      <button
                                        key={m.id}
                                        type="button"
                                        aria-pressed={active}
                                        onClick={() => {
                                          unlockAudio();
                                          playCue('ui_click');
                                          setSelectedLombaMode(m.id);
                                          setLombaMode(m.id);
                                        }}
                                        className={`px-2.5 py-2 rounded-xl border-[2.5px] border-ink text-left cursor-pointer transition-colors ${
                                          active
                                            ? 'bg-coral text-white shadow-brutal-xs'
                                            : 'bg-white text-ink hover:bg-cream'
                                        }`}
                                      >
                                        <div className="font-display text-sm leading-tight">
                                          {m.emoji} {m.label}
                                        </div>
                                        <div
                                          className={`text-[10px] font-bold leading-tight mt-0.5 ${
                                            active ? 'text-white/90' : 'text-muted'
                                          }`}
                                        >
                                          {m.tagline}
                                        </div>
                                      </button>
                                    );
                                  })}
                                </div>
                              </div>
                              <div>
                                <span className="font-display text-base text-ink block leading-tight mb-1.5">
                                  🇮🇩 {lombaMode === 'turnamen' ? 'Arena Pembuka Turnamen (4 Panggung 3D)' : 'Pilih Arena Lomba (4 Panggung 3D)'}
                                </span>
                                <div className="grid grid-cols-1 gap-1.5">
                                  {LOMBA_STAGES.map((st) => {
                                    const active = lombaStageId === st.id;
                                    return (
                                      <button
                                        key={st.id}
                                        type="button"
                                        aria-pressed={active}
                                        onClick={() => {
                                          unlockAudio();
                                          playCue('ui_click');
                                          setSelectedLombaStageId(st.id);
                                          setLombaStageId(st.id);
                                        }}
                                        className={`min-h-[44px] px-3 py-1.5 rounded-xl border-[2.5px] border-ink text-left cursor-pointer transition-colors ${
                                          active
                                            ? 'bg-yellow text-ink shadow-brutal-xs'
                                            : 'bg-white text-ink hover:bg-cream'
                                        }`}
                                      >
                                        <div className="flex items-center justify-between gap-2">
                                          <span className="font-display text-sm leading-tight">
                                            {st.emoji} {st.name}
                                          </span>
                                          <span className="text-[10px] font-black uppercase px-2 py-0.5 rounded-full bg-cream border border-ink">
                                            {st.difficulty}
                                          </span>
                                        </div>
                                        <div className="text-[11px] font-bold text-muted leading-tight">
                                          {st.tagline}
                                        </div>
                                      </button>
                                    );
                                  })}
                                </div>
                              </div>
                            </div>
                          )}

                          {isSelected && game.meta.id === 'benteng-rusuh' && (
                            <div
                              role="group"
                              aria-label="Pilih arena dan mode Benteng Rusuh 3D"
                              className="bg-[#FEF3C7] border-[3px] border-ink rounded-2xl p-3 shadow-brutal-sm space-y-2.5"
                            >
                              <div>
                                <span className="font-display text-sm text-ink block mb-1.5">
                                  🏯 Mode Benteng Rusuh 3D
                                </span>
                                <div className="grid grid-cols-2 gap-1.5">
                                  {BENTENG_MODES.map((m) => {
                                    const active = bentengMode === m.id;
                                    return (
                                      <button
                                        key={m.id}
                                        type="button"
                                        aria-pressed={active}
                                        onClick={() => {
                                          unlockAudio();
                                          playCue('ui_click');
                                          setSelectedBentengMode(m.id);
                                          setBentengMode(m.id);
                                        }}
                                        className={`px-2.5 py-2 rounded-xl border-[2.5px] border-ink text-left cursor-pointer transition-colors ${
                                          active
                                            ? 'bg-[#DC2626] text-white shadow-brutal-xs'
                                            : 'bg-white text-ink hover:bg-cream'
                                        }`}
                                      >
                                        <div className="font-display text-sm leading-tight">
                                          {m.emoji} {m.label}
                                        </div>
                                        <div
                                          className={`text-[10px] font-bold leading-tight mt-0.5 ${
                                            active ? 'text-white/90' : 'text-muted'
                                          }`}
                                        >
                                          {m.tagline}
                                        </div>
                                      </button>
                                    );
                                  })}
                                </div>
                              </div>
                              <div>
                                <span className="font-display text-base text-ink block leading-tight mb-1.5">
                                  🗺️ Pilih Arena Benteng (4 Lokasi 3D)
                                </span>
                                <div className="grid grid-cols-1 gap-1.5">
                                  {BENTENG_STAGES.map((st) => {
                                    const active = bentengStageId === st.id;
                                    return (
                                      <button
                                        key={st.id}
                                        type="button"
                                        aria-pressed={active}
                                        onClick={() => {
                                          unlockAudio();
                                          playCue('ui_click');
                                          setSelectedBentengStageId(st.id);
                                          setBentengStageId(st.id);
                                        }}
                                        className={`min-h-[44px] px-3 py-1.5 rounded-xl border-[2.5px] border-ink text-left cursor-pointer transition-colors ${
                                          active
                                            ? 'bg-yellow text-ink shadow-brutal-xs'
                                            : 'bg-white text-ink hover:bg-cream'
                                        }`}
                                      >
                                        <div className="font-display text-sm leading-tight">
                                          {st.emoji} {st.name}
                                        </div>
                                        <div className="text-[11px] font-bold text-muted leading-tight">
                                          {st.tagline}
                                        </div>
                                      </button>
                                    );
                                  })}
                                </div>
                              </div>
                            </div>
                          )}

                          {isSelected && game.meta.id === 'pindahan-rusuh' && (
                            <div
                              role="group"
                              aria-label="Pilih arena dan mode Pindahan Rusuh 3D"
                              className="bg-[#FFEDD5] border-[3px] border-ink rounded-2xl p-3 shadow-brutal-sm space-y-2.5"
                            >
                              <div>
                                <span className="font-display text-sm text-ink block mb-1.5">
                                  📦 Mode Pindahan Rusuh 3D
                                </span>
                                <div className="grid grid-cols-2 gap-1.5">
                                  {PINDAHAN_MODES.map((m) => {
                                    const active = pindahanMode === m.id;
                                    return (
                                      <button
                                        key={m.id}
                                        type="button"
                                        aria-pressed={active}
                                        onClick={() => {
                                          unlockAudio();
                                          playCue('ui_click');
                                          setSelectedPindahanMode(m.id);
                                          setPindahanMode(m.id);
                                        }}
                                        className={`px-2.5 py-2 rounded-xl border-[2.5px] border-ink text-left cursor-pointer transition-colors ${
                                          active
                                            ? 'bg-[#EA580C] text-white shadow-brutal-xs'
                                            : 'bg-white text-ink hover:bg-cream'
                                        }`}
                                      >
                                        <div className="font-display text-sm leading-tight">
                                          {m.emoji} {m.label}
                                        </div>
                                        <div
                                          className={`text-[10px] font-bold leading-tight mt-0.5 ${
                                            active ? 'text-white/90' : 'text-muted'
                                          }`}
                                        >
                                          {m.tagline}
                                        </div>
                                      </button>
                                    );
                                  })}
                                </div>
                              </div>
                              <div>
                                <span className="font-display text-base text-ink block leading-tight mb-1.5">
                                  🗺️ Pilih Lokasi Pindahan (4 Arena 3D)
                                </span>
                                <div className="grid grid-cols-1 gap-1.5">
                                  {PINDAHAN_STAGES.map((st) => {
                                    const active = pindahanStageId === st.id;
                                    return (
                                      <button
                                        key={st.id}
                                        type="button"
                                        aria-pressed={active}
                                        onClick={() => {
                                          unlockAudio();
                                          playCue('ui_click');
                                          setSelectedPindahanStageId(st.id);
                                          setPindahanStageId(st.id);
                                        }}
                                        className={`min-h-[44px] px-3 py-1.5 rounded-xl border-[2.5px] border-ink text-left cursor-pointer transition-colors ${
                                          active
                                            ? 'bg-yellow text-ink shadow-brutal-xs'
                                            : 'bg-white text-ink hover:bg-cream'
                                        }`}
                                      >
                                        <div className="font-display text-sm leading-tight">
                                          {st.emoji} {st.name} · {st.badge}
                                        </div>
                                        <div className="text-[11px] font-bold text-muted leading-tight">
                                          {st.mechanicSummary}
                                        </div>
                                      </button>
                                    );
                                  })}
                                </div>
                              </div>
                            </div>
                          )}

                          {isSelected && game.meta.id === 'lampu-merah' && (
                            <div
                              role="group"
                              aria-label="Pilih arena dan mode Lampu Merah 3D"
                              className="bg-[#FFE4E6] border-[3px] border-ink rounded-2xl p-3 shadow-brutal-sm space-y-2.5"
                            >
                              <div>
                                <span className="font-display text-sm text-ink block mb-1.5">
                                  🚦 Mode Lampu Merah 3D
                                </span>
                                <div className="grid grid-cols-2 gap-1.5">
                                  {LAMPU_MODES.map((m) => {
                                    const active = lampuMode === m.id;
                                    return (
                                      <button
                                        key={m.id}
                                        type="button"
                                        aria-pressed={active}
                                        onClick={() => {
                                          unlockAudio();
                                          playCue('ui_click');
                                          setSelectedLampuMode(m.id);
                                          setLampuMode(m.id);
                                        }}
                                        className={`px-2.5 py-2 rounded-xl border-[2.5px] border-ink text-left cursor-pointer transition-colors ${
                                          active
                                            ? 'bg-[#E11D48] text-white shadow-brutal-xs'
                                            : 'bg-white text-ink hover:bg-cream'
                                        }`}
                                      >
                                        <div className="font-display text-sm leading-tight">
                                          {m.emoji} {m.label}
                                        </div>
                                        <div
                                          className={`text-[10px] font-bold leading-tight mt-0.5 ${
                                            active ? 'text-white/90' : 'text-muted'
                                          }`}
                                        >
                                          {m.tagline}
                                        </div>
                                      </button>
                                    );
                                  })}
                                </div>
                              </div>
                              <div>
                                <span className="font-display text-base text-ink block leading-tight mb-1.5">
                                  🗺️ Pilih Arena Lampu Merah (4 Lokasi 3D)
                                </span>
                                <div className="grid grid-cols-1 gap-1.5">
                                  {LAMPU_STAGES.map((st) => {
                                    const active = lampuStageId === st.id;
                                    return (
                                      <button
                                        key={st.id}
                                        type="button"
                                        aria-pressed={active}
                                        onClick={() => {
                                          unlockAudio();
                                          playCue('ui_click');
                                          setSelectedLampuStageId(st.id);
                                          setLampuStageId(st.id);
                                        }}
                                        className={`min-h-[44px] px-3 py-1.5 rounded-xl border-[2.5px] border-ink text-left cursor-pointer transition-colors ${
                                          active
                                            ? 'bg-yellow text-ink shadow-brutal-xs'
                                            : 'bg-white text-ink hover:bg-cream'
                                        }`}
                                      >
                                        <div className="font-display text-sm leading-tight">
                                          {st.emoji} {st.name} · {st.badge}
                                        </div>
                                        <div className="text-[11px] font-bold text-muted leading-tight">
                                          {st.mechanicSummary}
                                        </div>
                                      </button>
                                    );
                                  })}
                                </div>
                              </div>
                            </div>
                          )}

                          {isSelected && game.meta.id === 'oper-mercon' && (
                            <div
                              role="group"
                              aria-label="Pilih arena dan mode Oper Mercon 3D"
                              className="bg-[#FFE5E5] border-[3px] border-ink rounded-2xl p-3 shadow-brutal-sm space-y-2.5"
                            >
                              <div>
                                <span className="font-display text-sm text-ink block mb-1.5">
                                  💣 Mode Oper Mercon
                                </span>
                                <div className="grid grid-cols-2 gap-1.5">
                                  {OPER_MODES.map((m) => {
                                    const active = operMode === m.id;
                                    return (
                                      <button
                                        key={m.id}
                                        type="button"
                                        aria-pressed={active}
                                        onClick={() => {
                                          unlockAudio();
                                          playCue('ui_click');
                                          setSelectedOperMode(m.id);
                                          setOperMode(m.id);
                                        }}
                                        className={`px-2.5 py-2 rounded-xl border-[2.5px] border-ink text-left cursor-pointer transition-colors ${
                                          active
                                            ? 'bg-coral text-white shadow-brutal-xs'
                                            : 'bg-white text-ink hover:bg-cream'
                                        }`}
                                      >
                                        <div className="font-display text-sm leading-tight">
                                          {m.emoji} {m.label}
                                        </div>
                                        <div
                                          className={`text-[10px] font-bold leading-tight mt-0.5 ${
                                            active ? 'text-white/90' : 'text-muted'
                                          }`}
                                        >
                                          {m.tagline}
                                        </div>
                                      </button>
                                    );
                                  })}
                                </div>
                              </div>
                              <div>
                                <span className="font-display text-base text-ink block leading-tight mb-1.5">
                                  🏮 Pilih Arena 3D (4 Lokasi)
                                </span>
                                <div className="grid grid-cols-1 gap-1.5">
                                  {OPER_ARENAS.map((ar) => {
                                    const active = operArenaId === ar.id;
                                    return (
                                      <button
                                        key={ar.id}
                                        type="button"
                                        aria-pressed={active}
                                        onClick={() => {
                                          unlockAudio();
                                          playCue('ui_click');
                                          setSelectedOperArenaId(ar.id);
                                          setOperArenaId(ar.id);
                                        }}
                                        className={`min-h-[44px] px-3 py-1.5 rounded-xl border-[2.5px] border-ink text-left cursor-pointer transition-colors ${
                                          active
                                            ? 'bg-yellow text-ink shadow-brutal-xs'
                                            : 'bg-white text-ink hover:bg-cream'
                                        }`}
                                      >
                                        <div className="font-display text-sm leading-tight">
                                          {ar.emoji} {ar.name}
                                        </div>
                                        <div className="text-[11px] font-bold text-muted leading-tight">
                                          {ar.subtitle}
                                        </div>
                                      </button>
                                    );
                                  })}
                                </div>
                              </div>
                            </div>
                          )}

                          {isSelected && game.meta.id === 'hujan-mortir' && (
                            <div
                              role="group"
                              aria-label="Pilih arena dan mode Hujan Mortir 3D"
                              className="bg-[#FFF0DD] border-[3px] border-ink rounded-2xl p-3 shadow-brutal-sm space-y-2.5"
                            >
                              <div>
                                <span className="font-display text-sm text-ink block mb-1.5">
                                  ☄️ Mode Hujan Mortir
                                </span>
                                <div className="grid grid-cols-2 gap-1.5">
                                  {MORTIR_MODES.map((m) => {
                                    const active = mortirMode === m.id;
                                    return (
                                      <button
                                        key={m.id}
                                        type="button"
                                        aria-pressed={active}
                                        onClick={() => {
                                          unlockAudio();
                                          playCue('ui_click');
                                          setSelectedMortirMode(m.id);
                                          setMortirMode(m.id);
                                        }}
                                        className={`px-2.5 py-2 rounded-xl border-[2.5px] border-ink text-left cursor-pointer transition-colors ${
                                          active
                                            ? 'bg-coral text-white shadow-brutal-xs'
                                            : 'bg-white text-ink hover:bg-cream'
                                        }`}
                                      >
                                        <div className="font-display text-sm leading-tight">
                                          {m.emoji} {m.label}
                                        </div>
                                        <div
                                          className={`text-[10px] font-bold leading-tight mt-0.5 ${
                                            active ? 'text-white/90' : 'text-muted'
                                          }`}
                                        >
                                          {m.tagline}
                                        </div>
                                      </button>
                                    );
                                  })}
                                </div>
                              </div>
                              <div>
                                <span className="font-display text-base text-ink block leading-tight mb-1.5">
                                  🏰 Pilih Arena 3D (4 Lokasi)
                                </span>
                                <div className="grid grid-cols-1 gap-1.5">
                                  {MORTIR_ARENAS.map((ar) => {
                                    const active = mortirArenaId === ar.id;
                                    return (
                                      <button
                                        key={ar.id}
                                        type="button"
                                        aria-pressed={active}
                                        onClick={() => {
                                          unlockAudio();
                                          playCue('ui_click');
                                          setSelectedMortirArenaId(ar.id);
                                          setMortirArenaId(ar.id);
                                        }}
                                        className={`min-h-[44px] px-3 py-1.5 rounded-xl border-[2.5px] border-ink text-left cursor-pointer transition-colors ${
                                          active
                                            ? 'bg-yellow text-ink shadow-brutal-xs'
                                            : 'bg-white text-ink hover:bg-cream'
                                        }`}
                                      >
                                        <div className="font-display text-sm leading-tight">
                                          {ar.emoji} {ar.name}
                                        </div>
                                        <div className="text-[11px] font-bold text-muted leading-tight">
                                          {ar.subtitle}
                                        </div>
                                      </button>
                                    );
                                  })}
                                </div>
                              </div>
                            </div>
                          )}

                          {isSelected && game.meta.id === 'ubin-lava' && (
                            <div
                              role="group"
                              aria-label="Pilih arena dan mode Ubin Lava 3D"
                              className="bg-[#FFEAE5] border-[3px] border-ink rounded-2xl p-3 shadow-brutal-sm space-y-2.5"
                            >
                              <div>
                                <span className="font-display text-sm text-ink block mb-1.5">
                                  🌋 Mode Ubin Lava (2 Mode dalam 1 Game)
                                </span>
                                <div className="grid grid-cols-2 gap-1.5">
                                  {UBIN_MODES.map((m) => {
                                    const active = ubinMode === m.id;
                                    return (
                                      <button
                                        key={m.id}
                                        type="button"
                                        aria-pressed={active}
                                        onClick={() => {
                                          unlockAudio();
                                          playCue('ui_click');
                                          setSelectedUbinMode(m.id);
                                          setUbinMode(m.id);
                                        }}
                                        className={`px-2.5 py-2 rounded-xl border-[2.5px] border-ink text-left cursor-pointer transition-colors ${
                                          active
                                            ? 'bg-coral text-white shadow-brutal-xs'
                                            : 'bg-white text-ink hover:bg-cream'
                                        }`}
                                      >
                                        <div className="font-display text-sm leading-tight">
                                          {m.emoji} {m.label}
                                        </div>
                                        <div
                                          className={`text-[10px] font-bold leading-tight mt-0.5 ${
                                            active ? 'text-white/90' : 'text-muted'
                                          }`}
                                        >
                                          {m.tagline}
                                        </div>
                                      </button>
                                    );
                                  })}
                                </div>
                              </div>
                              <div>
                                <span className="font-display text-base text-ink block leading-tight mb-1.5">
                                  🌋 Pilih Kawah 3D (4 Lokasi)
                                </span>
                                <div className="grid grid-cols-1 gap-1.5">
                                  {UBIN_ARENAS.map((ar) => {
                                    const active = ubinArenaId === ar.id;
                                    return (
                                      <button
                                        key={ar.id}
                                        type="button"
                                        aria-pressed={active}
                                        onClick={() => {
                                          unlockAudio();
                                          playCue('ui_click');
                                          setSelectedUbinArenaId(ar.id);
                                          setUbinArenaId(ar.id);
                                        }}
                                        className={`min-h-[44px] px-3 py-1.5 rounded-xl border-[2.5px] border-ink text-left cursor-pointer transition-colors ${
                                          active
                                            ? 'bg-yellow text-ink shadow-brutal-xs'
                                            : 'bg-white text-ink hover:bg-cream'
                                        }`}
                                      >
                                        <div className="font-display text-sm leading-tight">
                                          {ar.emoji} {ar.name}
                                        </div>
                                        <div className="text-[11px] font-bold text-muted leading-tight">
                                          {ar.tagline}
                                        </div>
                                      </button>
                                    );
                                  })}
                                </div>
                              </div>
                            </div>
                          )}

                          {isSelected && game.meta.id === 'tarkam-bola' && (
                            <div
                              role="group"
                              aria-label="Pilih stadion dan mode Tarkam Bola 3D"
                              className="bg-[#E6FAEE] border-[3px] border-ink rounded-2xl p-3 shadow-brutal-sm space-y-2.5"
                            >
                              <div>
                                <span className="font-display text-sm text-ink block mb-1.5">
                                  ⚽ Mode Pertandingan
                                </span>
                                <div className="grid grid-cols-2 gap-1.5">
                                  {TARKAM_MODES.map((m) => {
                                    const active = tarkamMode === m.id;
                                    return (
                                      <button
                                        key={m.id}
                                        type="button"
                                        aria-pressed={active}
                                        onClick={() => {
                                          unlockAudio();
                                          playCue('ui_click');
                                          setSelectedTarkamMode(m.id);
                                          setTarkamMode(m.id);
                                        }}
                                        className={`px-2.5 py-2 rounded-xl border-[2.5px] border-ink text-left cursor-pointer transition-colors ${
                                          active
                                            ? 'bg-mint text-ink shadow-brutal-xs'
                                            : 'bg-white text-ink hover:bg-cream'
                                        }`}
                                      >
                                        <div className="font-display text-sm leading-tight">
                                          {m.emoji} {m.label}
                                        </div>
                                        <div className="text-[10px] font-bold leading-tight mt-0.5 text-ink/80">
                                          {m.tagline}
                                        </div>
                                      </button>
                                    );
                                  })}
                                </div>
                              </div>
                              <div>
                                <span className="font-display text-base text-ink block leading-tight mb-1.5">
                                  🏟️ Pilih Stadion 3D (4 Lokasi)
                                </span>
                                <div className="grid grid-cols-1 gap-1.5">
                                  {TARKAM_ARENAS.map((ar) => {
                                    const active = tarkamArenaId === ar.id;
                                    return (
                                      <button
                                        key={ar.id}
                                        type="button"
                                        aria-pressed={active}
                                        onClick={() => {
                                          unlockAudio();
                                          playCue('ui_click');
                                          setSelectedTarkamArenaId(ar.id);
                                          setTarkamArenaId(ar.id);
                                        }}
                                        className={`min-h-[44px] px-3 py-1.5 rounded-xl border-[2.5px] border-ink text-left cursor-pointer transition-colors ${
                                          active
                                            ? 'bg-yellow text-ink shadow-brutal-xs'
                                            : 'bg-white text-ink hover:bg-cream'
                                        }`}
                                      >
                                        <div className="font-display text-sm leading-tight">
                                          {ar.emoji} {ar.name}
                                        </div>
                                        <div className="text-[11px] font-bold text-muted leading-tight">
                                          {ar.subtitle}
                                        </div>
                                      </button>
                                    );
                                  })}
                                </div>
                              </div>
                            </div>
                          )}

                          {isSelected && game.meta.id === 'kejar-kaleng' && (
                            <div
                              role="group"
                              aria-label="Pilih lintasan dan mode Kejar Kaleng 3D"
                              className="bg-[#DBEAFE] border-[3px] border-ink rounded-2xl p-3 shadow-brutal-sm space-y-2.5"
                            >
                              <div>
                                <span className="font-display text-sm text-ink block mb-1.5">
                                  🥤 Mode Kejar Kaleng 3D
                                </span>
                                <div className="grid grid-cols-2 gap-1.5">
                                  {KEJAR_MODES.map((m) => {
                                    const active = kejarMode === m.id;
                                    return (
                                      <button
                                        key={m.id}
                                        type="button"
                                        aria-pressed={active}
                                        onClick={() => {
                                          unlockAudio();
                                          playCue('ui_click');
                                          setSelectedKejarMode(m.id);
                                          setKejarMode(m.id);
                                        }}
                                        className={`px-2.5 py-2 rounded-xl border-[2.5px] border-ink text-left cursor-pointer transition-colors ${
                                          active
                                            ? 'bg-[#2563EB] text-white shadow-brutal-xs'
                                            : 'bg-white text-ink hover:bg-cream'
                                        }`}
                                      >
                                        <div className="font-display text-sm leading-tight">
                                          {m.emoji} {m.label}
                                        </div>
                                        <div
                                          className={`text-[10px] font-bold leading-tight mt-0.5 ${
                                            active ? 'text-white/90' : 'text-muted'
                                          }`}
                                        >
                                          {m.tagline}
                                        </div>
                                      </button>
                                    );
                                  })}
                                </div>
                              </div>
                              <div>
                                <span className="font-display text-base text-ink block leading-tight mb-1.5">
                                  🏔️ Pilih Lintasan Turun Bukit (4 Lokasi)
                                </span>
                                <div className="grid grid-cols-1 gap-1.5">
                                  {KEJAR_STAGES.map((st) => {
                                    const active = kejarStageId === st.id;
                                    return (
                                      <button
                                        key={st.id}
                                        type="button"
                                        aria-pressed={active}
                                        onClick={() => {
                                          unlockAudio();
                                          playCue('ui_click');
                                          setSelectedKejarStageId(st.id);
                                          setKejarStageId(st.id);
                                        }}
                                        className={`min-h-[44px] px-3 py-1.5 rounded-xl border-[2.5px] border-ink text-left cursor-pointer transition-colors ${
                                          active
                                            ? 'bg-yellow text-ink shadow-brutal-xs'
                                            : 'bg-white text-ink hover:bg-cream'
                                        }`}
                                      >
                                        <div className="font-display text-sm leading-tight">
                                          {st.emoji} {st.name}
                                        </div>
                                        <div className="text-[11px] font-bold text-muted leading-tight">
                                          {st.tagline}
                                        </div>
                                      </button>
                                    );
                                  })}
                                </div>
                              </div>
                            </div>
                          )}

                          {isSelected && game.meta.id === 'benteng-rusuh' && (
                            <div
                              role="group"
                              aria-label="Pilih arena dan mode Benteng Rusuh 3D"
                              className="bg-[#FEF3C7] border-[3px] border-ink rounded-2xl p-3 shadow-brutal-sm space-y-2.5"
                            >
                              <div>
                                <span className="font-display text-sm text-ink block mb-1.5">
                                  🏯 Mode Benteng Rusuh 3D
                                </span>
                                <div className="grid grid-cols-2 gap-1.5">
                                  {BENTENG_MODES.map((m) => {
                                    const active = bentengMode === m.id;
                                    return (
                                      <button
                                        key={m.id}
                                        type="button"
                                        aria-pressed={active}
                                        onClick={() => {
                                          unlockAudio();
                                          playCue('ui_click');
                                          setSelectedBentengMode(m.id);
                                          setBentengMode(m.id);
                                        }}
                                        className={`px-2.5 py-2 rounded-xl border-[2.5px] border-ink text-left cursor-pointer transition-colors ${
                                          active
                                            ? 'bg-[#DC2626] text-white shadow-brutal-xs'
                                            : 'bg-white text-ink hover:bg-cream'
                                        }`}
                                      >
                                        <div className="font-display text-sm leading-tight">
                                          {m.emoji} {m.label}
                                        </div>
                                        <div
                                          className={`text-[10px] font-bold leading-tight mt-0.5 ${
                                            active ? 'text-white/90' : 'text-muted'
                                          }`}
                                        >
                                          {m.tagline}
                                        </div>
                                      </button>
                                    );
                                  })}
                                </div>
                              </div>
                              <div>
                                <span className="font-display text-base text-ink block leading-tight mb-1.5">
                                  🗺️ Pilih Arena Benteng (4 Lokasi 3D)
                                </span>
                                <div className="grid grid-cols-1 gap-1.5">
                                  {BENTENG_STAGES.map((st) => {
                                    const active = bentengStageId === st.id;
                                    return (
                                      <button
                                        key={st.id}
                                        type="button"
                                        aria-pressed={active}
                                        onClick={() => {
                                          unlockAudio();
                                          playCue('ui_click');
                                          setSelectedBentengStageId(st.id);
                                          setBentengStageId(st.id);
                                        }}
                                        className={`min-h-[44px] px-3 py-1.5 rounded-xl border-[2.5px] border-ink text-left cursor-pointer transition-colors ${
                                          active
                                            ? 'bg-yellow text-ink shadow-brutal-xs'
                                            : 'bg-white text-ink hover:bg-cream'
                                        }`}
                                      >
                                        <div className="font-display text-sm leading-tight">
                                          {st.emoji} {st.name}
                                        </div>
                                        <div className="text-[11px] font-bold text-muted leading-tight">
                                          {st.tagline}
                                        </div>
                                      </button>
                                    );
                                  })}
                                </div>
                              </div>
                            </div>
                          )}

                          {isSelected && game.meta.id === 'pindahan-rusuh' && (
                            <div
                              role="group"
                              aria-label="Pilih arena dan mode Pindahan Rusuh 3D"
                              className="bg-[#FFEDD5] border-[3px] border-ink rounded-2xl p-3 shadow-brutal-sm space-y-2.5"
                            >
                              <div>
                                <span className="font-display text-sm text-ink block mb-1.5">
                                  📦 Mode Pindahan Rusuh 3D
                                </span>
                                <div className="grid grid-cols-2 gap-1.5">
                                  {PINDAHAN_MODES.map((m) => {
                                    const active = pindahanMode === m.id;
                                    return (
                                      <button
                                        key={m.id}
                                        type="button"
                                        aria-pressed={active}
                                        onClick={() => {
                                          unlockAudio();
                                          playCue('ui_click');
                                          setSelectedPindahanMode(m.id);
                                          setPindahanMode(m.id);
                                        }}
                                        className={`px-2.5 py-2 rounded-xl border-[2.5px] border-ink text-left cursor-pointer transition-colors ${
                                          active
                                            ? 'bg-[#EA580C] text-white shadow-brutal-xs'
                                            : 'bg-white text-ink hover:bg-cream'
                                        }`}
                                      >
                                        <div className="font-display text-sm leading-tight">
                                          {m.emoji} {m.label}
                                        </div>
                                        <div
                                          className={`text-[10px] font-bold leading-tight mt-0.5 ${
                                            active ? 'text-white/90' : 'text-muted'
                                          }`}
                                        >
                                          {m.tagline}
                                        </div>
                                      </button>
                                    );
                                  })}
                                </div>
                              </div>
                              <div>
                                <span className="font-display text-base text-ink block leading-tight mb-1.5">
                                  🗺️ Pilih Lokasi Pindahan (4 Arena 3D)
                                </span>
                                <div className="grid grid-cols-1 gap-1.5">
                                  {PINDAHAN_STAGES.map((st) => {
                                    const active = pindahanStageId === st.id;
                                    return (
                                      <button
                                        key={st.id}
                                        type="button"
                                        aria-pressed={active}
                                        onClick={() => {
                                          unlockAudio();
                                          playCue('ui_click');
                                          setSelectedPindahanStageId(st.id);
                                          setPindahanStageId(st.id);
                                        }}
                                        className={`min-h-[44px] px-3 py-1.5 rounded-xl border-[2.5px] border-ink text-left cursor-pointer transition-colors ${
                                          active
                                            ? 'bg-yellow text-ink shadow-brutal-xs'
                                            : 'bg-white text-ink hover:bg-cream'
                                        }`}
                                      >
                                        <div className="font-display text-sm leading-tight">
                                          {st.emoji} {st.name} · {st.badge}
                                        </div>
                                        <div className="text-[11px] font-bold text-muted leading-tight">
                                          {st.mechanicSummary}
                                        </div>
                                      </button>
                                    );
                                  })}
                                </div>
                              </div>
                            </div>
                          )}

                          {isSelected && game.meta.id === 'lampu-merah' && (
                            <div
                              role="group"
                              aria-label="Pilih arena dan mode Lampu Merah 3D"
                              className="bg-[#FFE4E6] border-[3px] border-ink rounded-2xl p-3 shadow-brutal-sm space-y-2.5"
                            >
                              <div>
                                <span className="font-display text-sm text-ink block mb-1.5">
                                  🚦 Mode Lampu Merah 3D
                                </span>
                                <div className="grid grid-cols-2 gap-1.5">
                                  {LAMPU_MODES.map((m) => {
                                    const active = lampuMode === m.id;
                                    return (
                                      <button
                                        key={m.id}
                                        type="button"
                                        aria-pressed={active}
                                        onClick={() => {
                                          unlockAudio();
                                          playCue('ui_click');
                                          setSelectedLampuMode(m.id);
                                          setLampuMode(m.id);
                                        }}
                                        className={`px-2.5 py-2 rounded-xl border-[2.5px] border-ink text-left cursor-pointer transition-colors ${
                                          active
                                            ? 'bg-[#E11D48] text-white shadow-brutal-xs'
                                            : 'bg-white text-ink hover:bg-cream'
                                        }`}
                                      >
                                        <div className="font-display text-sm leading-tight">
                                          {m.emoji} {m.label}
                                        </div>
                                        <div
                                          className={`text-[10px] font-bold leading-tight mt-0.5 ${
                                            active ? 'text-white/90' : 'text-muted'
                                          }`}
                                        >
                                          {m.tagline}
                                        </div>
                                      </button>
                                    );
                                  })}
                                </div>
                              </div>
                              <div>
                                <span className="font-display text-base text-ink block leading-tight mb-1.5">
                                  🗺️ Pilih Arena Lampu Merah (4 Lokasi 3D)
                                </span>
                                <div className="grid grid-cols-1 gap-1.5">
                                  {LAMPU_STAGES.map((st) => {
                                    const active = lampuStageId === st.id;
                                    return (
                                      <button
                                        key={st.id}
                                        type="button"
                                        aria-pressed={active}
                                        onClick={() => {
                                          unlockAudio();
                                          playCue('ui_click');
                                          setSelectedLampuStageId(st.id);
                                          setLampuStageId(st.id);
                                        }}
                                        className={`min-h-[44px] px-3 py-1.5 rounded-xl border-[2.5px] border-ink text-left cursor-pointer transition-colors ${
                                          active
                                            ? 'bg-yellow text-ink shadow-brutal-xs'
                                            : 'bg-white text-ink hover:bg-cream'
                                        }`}
                                      >
                                        <div className="font-display text-sm leading-tight">
                                          {st.emoji} {st.name} · {st.badge}
                                        </div>
                                        <div className="text-[11px] font-bold text-muted leading-tight">
                                          {st.mechanicSummary}
                                        </div>
                                      </button>
                                    );
                                  })}
                                </div>
                              </div>
                            </div>
                          )}
                        </div>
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
