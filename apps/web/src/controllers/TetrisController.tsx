import { useCallback, useEffect, useRef } from 'react';
import type { HostFeedbackPayload, PlayerInputData, PlayerPublic } from '@ramean/shared';
import { BlobAvatar } from '../components/BlobAvatar';
import { SettingsToggles } from '../components/TopBar';
import { playSfx, triggerHaptic, unlockAudio } from '../lib/audio';

export interface TetrisHudState {
  phase: 'waiting' | 'countdown' | 'playing' | 'finished';
  modeLabel: string;
  alive: boolean;
  aliveCount: number;
  totalPlayers: number;
  timeLeftSec: number;
  score: number;
  lines: number;
  koCount: number;
  combo: number;
  level: number;
  rank: number;
  pendingGarbage: number;
  holdPiece: string | null;
  nextPieces: string[];
  targetMode: 'random' | 'leader' | 'low' | 'revenge';
  targetName: string | null;
  danger: boolean;
  respawnSec: number;
  lastEvent: string;
  countdownSeconds: number;
  instructions: string;
}

export const INITIAL_TETRIS_HUD: TetrisHudState = {
  phase: 'waiting',
  modeLabel: '⚔️ Battle Royale',
  alive: true,
  aliveCount: 0,
  totalPlayers: 0,
  timeLeftSec: 120,
  score: 0,
  lines: 0,
  koCount: 0,
  combo: 0,
  level: 1,
  rank: 1,
  pendingGarbage: 0,
  holdPiece: null,
  nextPieces: [],
  targetMode: 'random',
  targetName: null,
  danger: false,
  respawnSec: 0,
  lastEvent: '',
  countdownSeconds: 3,
  instructions: 'Geser, putar, & jatuhkan balok! Hapus 2-4 baris buat kirim sampah ke lawan!',
};

export function reduceTetrisHud(prev: TetrisHudState, payload: HostFeedbackPayload): TetrisHudState {
  if (payload.type === 'arena:countdown') {
    return {
      ...prev,
      phase: 'countdown',
      countdownSeconds: payload.secondsLeft,
      instructions: payload.instructions || prev.instructions,
    };
  }
  if (payload.type === 'tetris:state') {
    return {
      ...prev,
      phase: payload.phase,
      modeLabel: payload.modeLabel,
      alive: payload.alive,
      aliveCount: payload.aliveCount,
      totalPlayers: payload.totalPlayers,
      timeLeftSec: payload.timeLeftSec,
      score: payload.score,
      lines: payload.lines,
      koCount: payload.koCount,
      combo: payload.combo,
      level: payload.level,
      rank: payload.rank,
      pendingGarbage: payload.pendingGarbage,
      holdPiece: payload.holdPiece,
      nextPieces: payload.nextPieces,
      targetMode: payload.targetMode,
      targetName: payload.targetName,
      danger: payload.danger,
      respawnSec: payload.respawnSec ?? 0,
      lastEvent: payload.lastEvent ?? prev.lastEvent,
    };
  }
  return prev;
}

const PIECE_MINI_COLORS: Record<string, string> = {
  I: '#00F5D4',
  O: '#FFD23F',
  T: '#A855F7',
  S: '#22C55E',
  Z: '#EF4444',
  J: '#3B82F6',
  L: '#FB923C',
};

const PIECE_MINI_GRIDS: Record<string, Array<[number, number]>> = {
  I: [
    [0, 1],
    [1, 1],
    [2, 1],
    [3, 1],
  ],
  O: [
    [1, 0],
    [2, 0],
    [1, 1],
    [2, 1],
  ],
  T: [
    [1, 0],
    [0, 1],
    [1, 1],
    [2, 1],
  ],
  S: [
    [1, 0],
    [2, 0],
    [0, 1],
    [1, 1],
  ],
  Z: [
    [0, 0],
    [1, 0],
    [1, 1],
    [2, 1],
  ],
  J: [
    [0, 0],
    [0, 1],
    [1, 1],
    [2, 1],
  ],
  L: [
    [2, 0],
    [0, 1],
    [1, 1],
    [2, 1],
  ],
};

function MiniPieceBadge({ piece, size = 34 }: { piece: string | null; size?: number }) {
  if (!piece || !PIECE_MINI_GRIDS[piece]) {
    return (
      <div
        className="rounded-lg border-[2px] border-white/25 bg-black/30 flex items-center justify-center text-[10px] font-black text-white/40"
        style={{ width: size, height: Math.round(size * 0.65) }}
      >
        -
      </div>
    );
  }
  const color = PIECE_MINI_COLORS[piece] ?? '#FFFFFF';
  const cells = PIECE_MINI_GRIDS[piece]!;
  return (
    <svg
      width={size}
      height={Math.round(size * 0.65)}
      viewBox="0 0 40 24"
      className="rounded-lg border-[2px] border-white/30 bg-black/40 p-0.5"
      aria-label={`Bidak ${piece}`}
    >
      {cells.map(([cx, cy], i) => (
        <rect
          key={i}
          x={cx * 9 + 2}
          y={cy * 9 + 3}
          width={8}
          height={8}
          rx={2}
          fill={color}
          stroke="#111111"
          strokeWidth={1.2}
        />
      ))}
    </svg>
  );
}

const TARGET_LABELS: Record<TetrisHudState['targetMode'], string> = {
  random: '🎲 Acak',
  leader: '👑 Pemimpin',
  low: '💀 Hampir KO',
  revenge: '🔥 Balas',
};

interface TetrisControllerProps {
  roomCode: string;
  player: PlayerPublic;
  hud: TetrisHudState;
  pingMs: number | null;
  onInput: (data: PlayerInputData) => void;
}

export function TetrisController({
  roomCode,
  player,
  hud,
  pingMs,
  onInput,
}: TetrisControllerProps) {
  const onInputRef = useRef(onInput);
  onInputRef.current = onInput;
  const heldButtonsRef = useRef(new Set<string>());
  const activePointerIdsRef = useRef(new Map<string, number>());

  const controlsEnabled = hud.phase === 'playing' && hud.alive;
  const controlsEnabledRef = useRef(controlsEnabled);
  controlsEnabledRef.current = controlsEnabled;

  const sendButton = useCallback((buttonId: string, pressed: boolean, hapticMs = 14) => {
    if (pressed) {
      if (heldButtonsRef.current.has(buttonId)) return;
      unlockAudio();
      if (hapticMs > 0) triggerHaptic(hapticMs);
      heldButtonsRef.current.add(buttonId);
    } else {
      activePointerIdsRef.current.delete(buttonId);
      if (!heldButtonsRef.current.has(buttonId)) return;
      heldButtonsRef.current.delete(buttonId);
    }
    onInputRef.current({ type: 'button', buttonId, pressed });
  }, []);

  const releaseAllHeld = useCallback(() => {
    activePointerIdsRef.current.clear();
    if (heldButtonsRef.current.size === 0) return;
    for (const btn of Array.from(heldButtonsRef.current)) {
      onInputRef.current({ type: 'button', buttonId: btn, pressed: false });
    }
    heldButtonsRef.current.clear();
  }, []);

  const tapButton = useCallback(
    (buttonId: string, hapticMs = 18) => {
      if (!controlsEnabledRef.current) return;
      unlockAudio();
      playSfx('pop');
      if (hapticMs > 0) triggerHaptic(hapticMs);
      onInputRef.current({ type: 'button', buttonId, pressed: true });
      window.setTimeout(() => {
        onInputRef.current({ type: 'button', buttonId, pressed: false });
      }, 60);
    },
    [],
  );

  // Release any held directional buttons if disabled, unfocused, or unmounted
  useEffect(() => {
    if (!controlsEnabled) {
      releaseAllHeld();
    }
  }, [controlsEnabled, releaseAllHeld]);

  useEffect(() => {
    const onBlurOrHide = () => {
      releaseAllHeld();
    };
    const onVisibility = () => {
      if (document.visibilityState === 'hidden') releaseAllHeld();
    };
    window.addEventListener('blur', onBlurOrHide);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.removeEventListener('blur', onBlurOrHide);
      document.removeEventListener('visibilitychange', onVisibility);
      releaseAllHeld();
    };
  }, [releaseAllHeld]);

  // Desktop keyboard support for testing & laptop players
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (!controlsEnabledRef.current || e.repeat) return;
      if (e.code === 'ArrowLeft' || e.code === 'KeyA') {
        e.preventDefault();
        sendButton('left', true, 0);
      } else if (e.code === 'ArrowRight' || e.code === 'KeyD') {
        e.preventDefault();
        sendButton('right', true, 0);
      } else if (e.code === 'ArrowDown' || e.code === 'KeyS') {
        e.preventDefault();
        sendButton('down', true, 0);
      } else if (e.code === 'ArrowUp' || e.code === 'KeyX') {
        e.preventDefault();
        tapButton('rotate_cw', 0);
      } else if (e.code === 'KeyZ') {
        e.preventDefault();
        tapButton('rotate_ccw', 0);
      } else if (e.code === 'Space') {
        e.preventDefault();
        tapButton('hard_drop', 0);
      } else if (e.code === 'KeyC' || e.code === 'ShiftLeft') {
        e.preventDefault();
        tapButton('hold', 0);
      } else if (e.code === 'KeyT') {
        e.preventDefault();
        tapButton('target', 0);
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'ArrowLeft' || e.code === 'KeyA') {
        sendButton('left', false, 0);
      } else if (e.code === 'ArrowRight' || e.code === 'KeyD') {
        sendButton('right', false, 0);
      } else if (e.code === 'ArrowDown' || e.code === 'KeyS') {
        sendButton('down', false, 0);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [sendButton, tapButton]);

  const holdProps = (buttonId: string, hapticMs = 12) => ({
    onContextMenu: (e: React.MouseEvent<HTMLButtonElement>) => e.preventDefault(),
    onPointerDown: (e: React.PointerEvent<HTMLButtonElement>) => {
      if (!controlsEnabled) return;
      e.preventDefault();
      activePointerIdsRef.current.set(buttonId, e.pointerId);
      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {
        // Ignore capture errors on synthetic events
      }
      sendButton(buttonId, true, hapticMs);
    },
    onPointerUp: (e: React.PointerEvent<HTMLButtonElement>) => {
      e.preventDefault();
      const tracked = activePointerIdsRef.current.get(buttonId);
      if (tracked !== undefined && tracked !== e.pointerId) return;
      sendButton(buttonId, false, 0);
    },
    onPointerCancel: (e: React.PointerEvent<HTMLButtonElement>) => {
      const tracked = activePointerIdsRef.current.get(buttonId);
      if (tracked !== undefined && tracked !== e.pointerId) return;
      sendButton(buttonId, false, 0);
    },
    onLostPointerCapture: (e: React.PointerEvent<HTMLButtonElement>) => {
      const tracked = activePointerIdsRef.current.get(buttonId);
      if (tracked !== undefined && tracked !== e.pointerId) return;
      sendButton(buttonId, false, 0);
    },
  });

  const isDanger = hud.danger || hud.pendingGarbage >= 3;

  return (
    <div
      className={`controller-lock flex flex-col pt-safe pb-safe pl-safe pr-safe select-none transition-colors duration-200 ${
        isDanger
          ? 'bg-[#2B0A18] text-white'
          : 'bg-[#121629] text-white'
      }`}
    >
      {/* Top Status Bar */}
      <header className="px-3 pt-2.5 pb-1.5 land:pt-1.5 land:pb-1 flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2 bg-[#1E2442] border-[2.5px] border-white/80 rounded-full px-2.5 py-1 shadow-brutal-xs min-w-0">
          <div
            className="w-7 h-7 rounded-full border-[2px] border-ink flex items-center justify-center shrink-0"
            style={{ backgroundColor: player.color }}
          >
            <BlobAvatar avatar={player.avatar} size={22} />
          </div>
          <div className="min-w-0">
            <div className="font-extrabold text-xs text-white leading-none truncate">
              {player.name}
            </div>
            <div className="text-[11px] font-black text-yellow leading-tight">
              #{hud.rank} · ⭐ {hud.score.toLocaleString('id-ID')}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <span className="brutal-pill bg-purple-500 text-white px-2 py-0.5 text-[11px] font-black border-white/80">
            💀 {hud.koCount} KO
          </span>
          <span className="brutal-pill bg-yellow text-ink px-2 py-0.5 text-xs font-display">
            ⏱ {Math.ceil(hud.timeLeftSec)}d
          </span>
          {pingMs !== null && (
            <span className="text-[10px] font-extrabold text-white/60 hidden sm:inline">
              {pingMs}ms
            </span>
          )}
          <SettingsToggles compact showLandscape />
        </div>
      </header>

      {/* Hold / Next / Incoming Garbage / Target Bar (portrait top bar; moves to center column in landscape!) */}
      <div className="px-3 pb-2 shrink-0 flex items-center justify-between gap-2 land:hidden">
        <div className="flex items-center gap-2 bg-[#1E2442] border-[2px] border-white/30 rounded-2xl px-2.5 py-1.5">
          <div className="flex flex-col items-center">
            <span className="text-[9px] font-black uppercase text-sky tracking-wider">HOLD</span>
            <MiniPieceBadge piece={hud.holdPiece} size={36} />
          </div>
          <div className="w-[1px] h-7 bg-white/15" />
          <div className="flex flex-col items-center">
            <span className="text-[9px] font-black uppercase text-yellow tracking-wider">NEXT</span>
            <div className="flex items-center gap-1">
              <MiniPieceBadge piece={hud.nextPieces[0] ?? null} size={36} />
              <MiniPieceBadge piece={hud.nextPieces[1] ?? null} size={28} />
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={() => tapButton('target', 16)}
          disabled={!controlsEnabled}
          className="brutal-btn bg-[#272F54] hover:bg-[#323C6B] text-white border-white/80 rounded-2xl px-2.5 py-1.5 min-h-[44px] flex flex-col items-end justify-center cursor-pointer"
          aria-label="Ganti target serangan"
        >
          <span className="text-[9px] font-black uppercase text-coral leading-none">
            🎯 TARGET: {TARGET_LABELS[hud.targetMode]}
          </span>
          <span className="text-xs font-extrabold text-white truncate max-w-[110px]">
            {hud.targetName ? `→ ${hud.targetName}` : 'Tap ganti'}
          </span>
        </button>
      </div>

      {/* Warning / Event Banner */}
      {(hud.pendingGarbage > 0 || hud.combo >= 2 || hud.lastEvent) && (
        <div className="px-3 pb-1.5 land:pb-1 shrink-0 flex items-center justify-center gap-2">
          {hud.pendingGarbage > 0 && (
            <span className="brutal-pill bg-coral text-white px-3 py-0.5 text-xs font-black animate-pulse border-white">
              🚨 +{hud.pendingGarbage} BARIS SAMPAH MASUK!
            </span>
          )}
          {hud.combo >= 2 && (
            <span className="brutal-pill bg-yellow text-ink px-2.5 py-0.5 text-xs font-black">
              🔥 KOMBO ×{hud.combo}
            </span>
          )}
        </div>
      )}

      {/* Main Control Surface or Overlay */}
      {hud.phase === 'countdown' || hud.phase === 'waiting' ? (
        <main className="flex-1 flex items-center justify-center px-4">
          <div className="brutal-card bg-yellow text-ink p-6 text-center max-w-sm w-full space-y-2 animate-brutal-pop">
            <span className="brutal-pill bg-white text-ink px-3 py-0.5 text-xs">
              🧱 TETRIS BATTLE 3D
            </span>
            <div className="font-display text-7xl text-coral leading-none">
              {hud.phase === 'countdown' ? Math.max(1, hud.countdownSeconds) : '🧱'}
            </div>
            <h1 className="font-display text-2xl text-ink">{hud.modeLabel}</h1>
            <p className="text-xs font-extrabold text-ink/80">{hud.instructions}</p>
          </div>
        </main>
      ) : !hud.alive ? (
        <main className="flex-1 flex items-center justify-center px-4">
          <div className="brutal-card bg-[#1E2442] text-white border-white p-6 text-center max-w-sm w-full space-y-2">
            <div className="text-5xl">💀</div>
            <h1 className="font-display text-3xl text-coral">
              {hud.respawnSec > 0 ? 'RESPAWN...' : 'KAMU KO!'}
            </h1>
            <p className="text-sm font-bold text-white/80">
              {hud.respawnSec > 0
                ? `Siap masuk lagi dalam ${Math.ceil(hud.respawnSec)} detik!`
                : `Skor akhir: ${hud.score.toLocaleString('id-ID')} · ${hud.koCount} KO · Tonton layar TV!`}
            </p>
          </div>
        </main>
      ) : (
        <main className="flex-1 min-h-0 px-3 pb-3 land:pb-2 flex flex-col justify-end gap-2.5 land:gap-1.5">
          {/* Dual Thumb Arcade Deck (2-col in portrait, 3-col with center Hold/Next/Target pod in landscape!) */}
          <div className="flex-1 min-h-0 grid grid-cols-12 gap-2.5 land:gap-2 items-stretch">
            {/* LEFT THUMB: Movement + Soft Drop */}
            <div className="col-span-6 land:col-span-4 flex flex-col gap-2 land:gap-1.5 justify-end land:justify-stretch">
              <div className="grid grid-cols-2 gap-2 land:gap-1.5 flex-1 max-h-[140px] land:max-h-none">
                <button
                  type="button"
                  {...holdProps('left', 10)}
                  aria-label="Geser Kiri"
                  className="control-surface brutal-btn bg-[#252D54] active:bg-sky active:text-ink text-white border-white/85 rounded-2xl flex flex-col items-center justify-center text-3xl land:text-2xl font-black cursor-pointer"
                >
                  <span>◀</span>
                  <span className="text-[11px] font-extrabold mt-0.5">KIRI</span>
                </button>
                <button
                  type="button"
                  {...holdProps('right', 10)}
                  aria-label="Geser Kanan"
                  className="control-surface brutal-btn bg-[#252D54] active:bg-sky active:text-ink text-white border-white/85 rounded-2xl flex flex-col items-center justify-center text-3xl land:text-2xl font-black cursor-pointer"
                >
                  <span>▶</span>
                  <span className="text-[11px] font-extrabold mt-0.5">KANAN</span>
                </button>
              </div>
              <button
                type="button"
                {...holdProps('down', 8)}
                aria-label="Turun Cepat"
                className="control-surface brutal-btn bg-[#1D2446] active:bg-mint active:text-ink text-white border-white/80 rounded-2xl min-h-[62px] land:min-h-[48px] flex items-center justify-center gap-2 text-base land:text-sm font-black cursor-pointer"
              >
                <span className="text-xl land:text-lg">🔽</span>
                <span>TURUN</span>
              </button>
            </div>

            {/* LANDSCAPE CENTER POD: Hold + Next + Target + Hard Drop */}
            <div className="hidden land:flex land:col-span-4 flex-col justify-between gap-1.5 min-h-0">
              <div className="flex items-center justify-around bg-[#1E2442] border-[2px] border-white/30 rounded-2xl px-2 py-1.5 shrink-0">
                <div className="flex flex-col items-center">
                  <span className="text-[9px] font-black uppercase text-sky tracking-wider">HOLD</span>
                  <MiniPieceBadge piece={hud.holdPiece} size={32} />
                </div>
                <div className="w-[1px] h-7 bg-white/15" />
                <div className="flex flex-col items-center">
                  <span className="text-[9px] font-black uppercase text-yellow tracking-wider">NEXT</span>
                  <div className="flex items-center gap-1">
                    <MiniPieceBadge piece={hud.nextPieces[0] ?? null} size={32} />
                    <MiniPieceBadge piece={hud.nextPieces[1] ?? null} size={24} />
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={() => tapButton('target', 16)}
                disabled={!controlsEnabled}
                className="brutal-btn bg-[#272F54] hover:bg-[#323C6B] text-white border-white/80 rounded-xl px-2.5 py-1 min-h-[38px] flex items-center justify-between gap-1.5 cursor-pointer"
                aria-label="Ganti target serangan"
              >
                <span className="text-[10px] font-black uppercase text-coral leading-none">
                  🎯 {TARGET_LABELS[hud.targetMode]}
                </span>
                <span className="text-xs font-extrabold text-white truncate">
                  {hud.targetName ? `→ ${hud.targetName}` : 'Ganti'}
                </span>
              </button>

              <button
                type="button"
                onPointerDown={(e) => {
                  e.preventDefault();
                  tapButton('hard_drop', 32);
                }}
                aria-label="Jatuhkan Langsung Hard Drop"
                className="control-surface brutal-btn flex-1 min-h-[52px] bg-yellow active:bg-coral active:text-white text-ink border-white rounded-2xl flex items-center justify-center gap-1.5 font-display text-xl tracking-wide cursor-pointer"
              >
                <span>⬇️</span>
                <span>JATUHKAN!</span>
              </button>
            </div>

            {/* RIGHT THUMB: Rotate CW, Rotate CCW, Hold */}
            <div className="col-span-6 land:col-span-4 flex flex-col gap-2 land:gap-1.5 justify-end land:justify-stretch">
              <button
                type="button"
                onPointerDown={(e) => {
                  e.preventDefault();
                  tapButton('rotate_cw', 18);
                }}
                aria-label="Putar Kanan"
                className="control-surface brutal-btn flex-1 max-h-[140px] land:max-h-none bg-purple-500 active:bg-purple-300 text-white active:text-ink border-white rounded-2xl flex flex-col items-center justify-center cursor-pointer"
              >
                <span className="text-4xl land:text-3xl leading-none">🔄</span>
                <span className="font-display text-xl land:text-lg mt-1 land:mt-0.5">PUTAR</span>
              </button>
              <div className="grid grid-cols-2 gap-2 land:gap-1.5">
                <button
                  type="button"
                  onPointerDown={(e) => {
                    e.preventDefault();
                    tapButton('rotate_ccw', 16);
                  }}
                  aria-label="Putar Kiri"
                  className="control-surface brutal-btn bg-[#252D54] active:bg-yellow active:text-ink text-white border-white/80 rounded-2xl min-h-[62px] land:min-h-[48px] flex flex-col items-center justify-center cursor-pointer"
                >
                  <span className="text-xl land:text-lg leading-none">↺</span>
                  <span className="text-[11px] font-extrabold mt-0.5">BALIK</span>
                </button>
                <button
                  type="button"
                  onPointerDown={(e) => {
                    e.preventDefault();
                    tapButton('hold', 18);
                  }}
                  aria-label="Simpan Bidak Hold"
                  className="control-surface brutal-btn bg-sky active:bg-white text-ink border-white rounded-2xl min-h-[62px] land:min-h-[48px] flex flex-col items-center justify-center cursor-pointer"
                >
                  <span className="text-xl land:text-lg leading-none">📦</span>
                  <span className="text-[11px] font-black mt-0.5">HOLD</span>
                </button>
              </div>
            </div>
          </div>

          {/* Full-width Hard Drop Slam Bar (Portrait only; in Landscape it sits in the center pod!) */}
          <button
            type="button"
            onPointerDown={(e) => {
              e.preventDefault();
              tapButton('hard_drop', 32);
            }}
            aria-label="Jatuhkan Langsung Hard Drop"
            className="control-surface brutal-btn w-full min-h-[64px] bg-yellow active:bg-coral active:text-white text-ink border-white rounded-2xl flex land:hidden items-center justify-center gap-2.5 font-display text-2xl tracking-wide cursor-pointer"
          >
            <span>⬇️</span>
            <span>JATUHKAN! (HARD DROP)</span>
          </button>
        </main>
      )}
    </div>
  );
}
