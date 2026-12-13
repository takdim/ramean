import { useCallback, useEffect, useRef, useState } from 'react';
import type { HostFeedbackPayload, PlayerInputData, PlayerPublic } from '@ramean/shared';
import {
  DRAW_BRUSH_SIZES,
  DRAW_PALETTE,
  DRAW_REACTIONS,
  type WordDifficulty,
} from '@games/coret-cepat/config';
import { drawStrokesOnCanvas } from '@games/coret-cepat/renderer';
import type { StrokeRecord } from '@games/coret-cepat/simulation';
import { BlobAvatar } from '../components/BlobAvatar';
import { SettingsToggles } from '../components/TopBar';
import { playSfx, triggerHaptic, unlockAudio } from '../lib/audio';

export interface DrawHudState {
  phase: 'waiting' | 'countdown' | 'choosing' | 'drawing' | 'turn_reveal' | 'finished';
  role: 'drawer' | 'guesser';
  turnIndex: number;
  totalTurns: number;
  round: number;
  totalRounds: number;
  drawerName: string;
  categoryLabel: string;
  timeLeftSec: number;
  durationSec: number;
  hintText: string;
  wordChoices: Array<{ word: string; category: string; difficulty: WordDifficulty }>;
  secretWord: string;
  revealedWord: string;
  guessedCount: number;
  totalGuessers: number;
  hasGuessed: boolean;
  score: number;
  rank: number | null;
  pointsEarned: number | null;
  instructions: string;
  lastGuessStatus: 'correct' | 'close' | 'wrong' | null;
  lastGuessMessage: string | null;
}

export const INITIAL_DRAW_HUD: DrawHudState = {
  phase: 'waiting',
  role: 'guesser',
  turnIndex: 0,
  totalTurns: 1,
  round: 1,
  totalRounds: 1,
  drawerName: 'Pelukis',
  categoryLabel: '🎨 Coret Cepat',
  timeLeftSec: 3,
  durationSec: 3,
  hintText: '',
  wordChoices: [],
  secretWord: '',
  revealedWord: '',
  guessedCount: 0,
  totalGuessers: 1,
  hasGuessed: false,
  score: 0,
  rank: null,
  pointsEarned: null,
  instructions: '1 orang gambar di HP, lainnya tebak dari layar TV!',
  lastGuessStatus: null,
  lastGuessMessage: null,
};

export function reduceDrawHud(prev: DrawHudState, payload: HostFeedbackPayload): DrawHudState {
  if (payload.type === 'draw:state') {
    const turnChanged = prev.turnIndex !== payload.turnIndex || prev.phase !== payload.phase;
    return {
      ...prev,
      phase: payload.phase,
      role: payload.role,
      turnIndex: payload.turnIndex,
      totalTurns: payload.totalTurns,
      round: payload.round,
      totalRounds: payload.totalRounds,
      drawerName: payload.drawerName,
      categoryLabel: payload.categoryLabel,
      timeLeftSec: payload.timeLeftSec,
      durationSec: payload.durationSec,
      hintText: payload.hintText,
      wordChoices: payload.wordChoices ?? (turnChanged ? [] : prev.wordChoices),
      secretWord: payload.secretWord ?? (turnChanged ? '' : prev.secretWord),
      revealedWord: payload.revealedWord ?? (turnChanged ? '' : prev.revealedWord),
      guessedCount: payload.guessedCount,
      totalGuessers: payload.totalGuessers,
      hasGuessed: payload.hasGuessed,
      score: payload.score,
      rank: payload.rank,
      pointsEarned: payload.pointsEarned ?? (turnChanged ? null : prev.pointsEarned),
      instructions: payload.instructions ?? prev.instructions,
      lastGuessStatus: turnChanged ? null : prev.lastGuessStatus,
      lastGuessMessage: turnChanged ? null : prev.lastGuessMessage,
    };
  }

  if (payload.type === 'draw:guess_result') {
    return {
      ...prev,
      lastGuessStatus: payload.status,
      lastGuessMessage: payload.message,
      hasGuessed: payload.status === 'correct' ? true : prev.hasGuessed,
      pointsEarned:
        payload.status === 'correct' && typeof payload.pointsEarned === 'number'
          ? payload.pointsEarned
          : prev.pointsEarned,
    };
  }

  return prev;
}

interface DrawControllerProps {
  roomCode: string;
  player: PlayerPublic;
  hud: DrawHudState;
  pingMs: number | null;
  onInput: (data: PlayerInputData) => void;
}

const DIFFICULTY_BADGE: Record<WordDifficulty, { label: string; cls: string }> = {
  mudah: { label: 'Mudah', cls: 'bg-mint text-ink' },
  sedang: { label: 'Sedang', cls: 'bg-yellow text-ink' },
  susah: { label: 'Susah', cls: 'bg-coral text-white' },
};

function round3(n: number): number {
  return Math.round(n * 1000) / 1000;
}

export function DrawController({
  roomCode,
  player,
  hud,
  pingMs,
  onInput,
}: DrawControllerProps) {
  const [selectedColor, setSelectedColor] = useState<string>(DRAW_PALETTE[0]!.hex);
  const [toolMode, setToolMode] = useState<'brush' | 'eraser'>('brush');
  const [brushIndex, setBrushIndex] = useState<number>(1);
  const [hideWord, setHideWord] = useState<boolean>(false);
  const [guessText, setGuessText] = useState<string>('');
  const [strokeCount, setStrokeCount] = useState<number>(0);
  const [reactCooldown, setReactCooldown] = useState<boolean>(false);

  const colorPalette = DRAW_PALETTE.filter((c) => !c.isEraser);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const strokesRef = useRef<StrokeRecord[]>([]);
  const activeStrokeRef = useRef<{
    id: string;
    color: string;
    size: number;
    isEraser: boolean;
    lastX: number;
    lastY: number;
    pointerId: number;
  } | null>(null);
  const strokeSeqRef = useRef<number>(0);
  const guessInputRef = useRef<HTMLInputElement | null>(null);

  const isDrawingTurn = hud.phase === 'drawing' && hud.role === 'drawer';

  const redrawLocalCanvas = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    drawStrokesOnCanvas(ctx, canvas.width, canvas.height, strokesRef.current);
  }, []);

  // Reset local canvas whenever a new drawing turn starts
  useEffect(() => {
    strokesRef.current = [];
    activeStrokeRef.current = null;
    setStrokeCount(0);
    setToolMode('brush');
    setHideWord(false);
    setGuessText('');
    redrawLocalCanvas();
  }, [hud.turnIndex, hud.phase, redrawLocalCanvas]);

  // Size canvas sharply for DPR whenever drawer view is visible or window resizes
  useEffect(() => {
    if (!isDrawingTurn) return;
    const syncSize = () => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const rect = canvas.getBoundingClientRect();
      if (rect.width < 10 || rect.height < 10) return;
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const nextW = Math.round(rect.width * dpr);
      const nextH = Math.round(rect.height * dpr);
      if (canvas.width !== nextW || canvas.height !== nextH) {
        canvas.width = nextW;
        canvas.height = nextH;
      }
      redrawLocalCanvas();
    };
    syncSize();
    const raf = window.requestAnimationFrame(syncSize);
    window.addEventListener('resize', syncSize);
    return () => {
      window.cancelAnimationFrame(raf);
      window.removeEventListener('resize', syncSize);
    };
  }, [isDrawingTurn, redrawLocalCanvas]);

  const getNormalizedPoint = (e: React.PointerEvent<HTMLCanvasElement>): [number, number] | null => {
    const canvas = canvasRef.current;
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;
    const nx = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    const ny = Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height));
    return [round3(nx), round3(ny)];
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!isDrawingTurn) return;
    e.preventDefault();
    unlockAudio();
    const pt = getNormalizedPoint(e);
    if (!pt) return;

    // Close any lingering stroke if a previous pointerup was missed on touch screens
    const prevActive = activeStrokeRef.current;
    if (prevActive) {
      activeStrokeRef.current = null;
      onInput({
        type: 'draw',
        action: 'stroke',
        strokeId: prevActive.id,
        color: prevActive.color,
        size: prevActive.size,
        points: [[prevActive.lastX, prevActive.lastY]],
        isEnd: true,
        ...(prevActive.isEraser ? { isEraser: true } : {}),
      });
    }

    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Ignore synthetic/unsupported pointer capture errors on mobile browsers
    }
    strokeSeqRef.current += 1;
    const brush = DRAW_BRUSH_SIZES[brushIndex] ?? DRAW_BRUSH_SIZES[1]!;
    const isEraser = toolMode === 'eraser' || selectedColor.toUpperCase() === '#FFFFFF';
    const strokeColor = isEraser ? '#FFFFFF' : selectedColor;
    const size = isEraser ? Math.min(0.068, brush.value * 1.95) : brush.value;
    const strokeId = `${hud.turnIndex}-${strokeSeqRef.current}`;

    const record: StrokeRecord = {
      id: strokeId,
      color: strokeColor,
      size,
      points: [pt],
      ...(isEraser ? { isEraser: true } : {}),
    };
    strokesRef.current = [...strokesRef.current, record];
    setStrokeCount(strokesRef.current.length);
    activeStrokeRef.current = {
      id: strokeId,
      color: strokeColor,
      size,
      isEraser,
      lastX: pt[0],
      lastY: pt[1],
      pointerId: e.pointerId,
    };

    redrawLocalCanvas();
    onInput({
      type: 'draw',
      action: 'stroke',
      strokeId,
      color: strokeColor,
      size,
      points: [pt],
      isStart: true,
      ...(isEraser ? { isEraser: true } : {}),
    });
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const active = activeStrokeRef.current;
    if (!active || active.pointerId !== e.pointerId || !isDrawingTurn) return;
    e.preventDefault();

    const pt = getNormalizedPoint(e);
    if (!pt) return;

    const dx = pt[0] - active.lastX;
    const dy = pt[1] - active.lastY;
    if (dx * dx + dy * dy < 0.000018) return; // skip sub-pixel jitter

    active.lastX = pt[0];
    active.lastY = pt[1];

    const current = strokesRef.current[strokesRef.current.length - 1];
    if (current && current.id === active.id) {
      current.points.push(pt);
      redrawLocalCanvas();
    }

    onInput({
      type: 'draw',
      action: 'stroke',
      strokeId: active.id,
      color: active.color,
      size: active.size,
      points: [pt],
      ...(active.isEraser ? { isEraser: true } : {}),
    });
  };

  const handlePointerEnd = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const active = activeStrokeRef.current;
    if (!active || active.pointerId !== e.pointerId) return;
    activeStrokeRef.current = null;

    try {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    } catch {
      // Ignore release errors
    }

    const pt = getNormalizedPoint(e);
    const endPt: [number, number] = pt ?? [active.lastX, active.lastY];
    if (endPt[0] !== active.lastX || endPt[1] !== active.lastY) {
      const current = strokesRef.current[strokesRef.current.length - 1];
      if (current && current.id === active.id) {
        current.points.push(endPt);
        redrawLocalCanvas();
      }
    }

    onInput({
      type: 'draw',
      action: 'stroke',
      strokeId: active.id,
      color: active.color,
      size: active.size,
      points: [endPt],
      isEnd: true,
      ...(active.isEraser ? { isEraser: true } : {}),
    });
  };

  const handleUndo = () => {
    if (!isDrawingTurn || strokesRef.current.length === 0) return;
    unlockAudio();
    playSfx('pop');
    triggerHaptic(20);
    strokesRef.current = strokesRef.current.slice(0, -1);
    setStrokeCount(strokesRef.current.length);
    redrawLocalCanvas();
    onInput({ type: 'draw', action: 'undo' });
  };

  const handleClear = () => {
    if (!isDrawingTurn || strokesRef.current.length === 0) return;
    unlockAudio();
    playSfx('pop');
    triggerHaptic([25, 20, 25]);
    strokesRef.current = [];
    setStrokeCount(0);
    redrawLocalCanvas();
    onInput({ type: 'draw', action: 'clear' });
  };

  const handlePickWord = (wordIndex: number) => {
    unlockAudio();
    playSfx('pop');
    triggerHaptic(35);
    onInput({ type: 'draw', action: 'pick_word', wordIndex });
  };

  const handleGuessSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = guessText.trim();
    if (!cleaned || hud.hasGuessed || hud.phase !== 'drawing' || hud.role !== 'guesser') return;
    unlockAudio();
    playSfx('pop');
    triggerHaptic(20);
    onInput({ type: 'text', text: cleaned });
    setGuessText('');
    guessInputRef.current?.focus();
  };

  const handleReact = (emoji: string) => {
    if (reactCooldown) return;
    unlockAudio();
    playSfx('pop');
    triggerHaptic(20);
    onInput({ type: 'draw', action: 'react', emoji });
    setReactCooldown(true);
    window.setTimeout(() => setReactCooldown(false), 650);
  };

  const timerPct =
    hud.durationSec > 0 ? Math.max(0, Math.min(100, (hud.timeLeftSec / hud.durationSec) * 100)) : 0;
  const isUrgent = hud.phase === 'drawing' && hud.timeLeftSec <= 10;

  // Compact header shared by all phases
  const header = (
    <header className="px-3.5 pt-2.5 pb-1.5 land:pt-1.5 land:pb-1 land:px-3 flex items-center justify-between gap-2 shrink-0">
      <div className="flex items-center gap-2 bg-white border-[2.5px] border-ink rounded-full px-2.5 py-1 shadow-brutal-xs min-w-0">
        <div
          className="w-7 h-7 rounded-full border-[2px] border-ink flex items-center justify-center shrink-0"
          style={{ backgroundColor: player.color }}
        >
          <BlobAvatar avatar={player.avatar} size={22} />
        </div>
        <div className="min-w-0">
          <div className="font-extrabold text-xs leading-none truncate">{player.name}</div>
          <div className="text-[11px] font-black text-coral leading-tight">
            ⭐ {hud.score.toLocaleString('id-ID')}
          </div>
        </div>
      </div>

      <div className="flex items-center gap-1.5 shrink-0">
        {hud.phase === 'drawing' && (
          <span
            className={`brutal-pill px-2.5 py-0.5 font-display text-sm ${
              isUrgent ? 'bg-coral text-white animate-pulse' : 'bg-yellow text-ink'
            }`}
          >
            ⏱ {hud.timeLeftSec}d
          </span>
        )}
        <span className="brutal-pill bg-cream-dim text-ink px-2 py-0.5 text-[11px] font-display tracking-wider hidden xs:inline-flex">
          {roomCode}
        </span>
        {pingMs !== null && (
          <span className="text-[10px] font-extrabold text-muted hidden sm:inline">
            {pingMs}ms
          </span>
        )}
        <SettingsToggles compact showLandscape />
      </div>
    </header>
  );

  // DRAWER CANVAS SCREEN (locked viewport, no scroll; switches to Pro Studio side-by-side in landscape!)
  if (isDrawingTurn) {
    return (
      <div className="controller-lock bg-cream flex flex-col pt-safe pb-safe pl-safe pr-safe">
        {header}

        {/* Secret word banner (full width in portrait, slim strip in landscape) */}
        <div className="px-3.5 pb-2 land:pb-1 land:px-3 shrink-0">
          <div className="bg-yellow border-[3px] border-ink rounded-2xl px-3.5 py-2 land:py-1 land:px-3 shadow-brutal-xs flex items-center justify-between gap-2">
            <div className="min-w-0 land:flex land:items-center land:gap-3">
              <div className="text-[10px] font-extrabold uppercase text-ink/75 leading-none shrink-0">
                🖌️ Gambar Kata Ini ({hud.guessedCount}/{hud.totalGuessers} benar)
              </div>
              <div className="font-display text-2xl land:text-lg text-ink leading-tight truncate mt-0.5 land:mt-0">
                {hideWord ? '• • • • • •' : hud.secretWord}
              </div>
            </div>
            <button
              type="button"
              onClick={() => setHideWord((v) => !v)}
              aria-label={hideWord ? 'Tampilkan kata' : 'Sembunyikan kata'}
              className="min-w-[44px] min-h-[44px] land:min-w-[34px] land:min-h-[34px] rounded-xl bg-white border-[2.5px] border-ink font-black text-base land:text-sm flex items-center justify-center shrink-0 cursor-pointer active:translate-y-0.5"
            >
              {hideWord ? '👁️' : '🙈'}
            </button>
          </div>
        </div>

        {/* Body: stacked vertical in portrait, side-by-side Canvas + Right Tool Dock in landscape */}
        <div className="flex-1 min-h-0 flex flex-col land:flex-row land:items-stretch land:gap-2.5 land:px-3 land:pb-2">
          {/* Drawing Canvas */}
          <div className="flex-1 min-h-0 px-3.5 land:px-0 flex items-center justify-center relative">
            <div className="relative max-w-full max-h-full aspect-[4/3] w-full land:w-auto land:h-full flex items-center justify-center">
              <canvas
                ref={canvasRef}
                onPointerDown={handlePointerDown}
                onPointerMove={handlePointerMove}
                onPointerUp={handlePointerEnd}
                onPointerCancel={handlePointerEnd}
                className={`control-surface max-w-full max-h-full aspect-[4/3] w-full h-auto land:w-auto land:h-full bg-white border-[3px] rounded-2xl shadow-brutal block ${
                  toolMode === 'eraser'
                    ? 'border-sky ring-2 ring-sky/60 cursor-cell'
                    : 'border-ink cursor-crosshair'
                }`}
                aria-label="Kanvas gambar Coret Cepat"
              />
              {toolMode === 'eraser' && (
                <div className="pointer-events-none absolute top-2 right-2 brutal-pill bg-sky text-ink px-2.5 py-0.5 text-[11px] font-black shadow-brutal-xs">
                  🧽 Mode Penghapus
                </div>
              )}
            </div>
          </div>

          {/* Compact Thumb-Friendly Toolbar (Bottom bar in portrait, Right Studio Dock in landscape) */}
          <div className="px-3.5 pt-2 pb-2.5 land:px-0 land:pt-0 land:pb-0 land:w-[236px] land:flex land:flex-col land:justify-between shrink-0 space-y-2 land:space-y-1.5">
            {/* Palette row (9 vivid colors: 9-col in portrait, 3x3 swatch grid in landscape!) */}
            <div className="grid grid-cols-9 land:grid-cols-3 gap-1.5">
              {colorPalette.map((c) => {
                const active =
                  toolMode === 'brush' && selectedColor.toUpperCase() === c.hex.toUpperCase();
                return (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => {
                      unlockAudio();
                      playSfx('pop');
                      setToolMode('brush');
                      setSelectedColor(c.hex);
                    }}
                    aria-label={c.label}
                    aria-pressed={active}
                    className={`aspect-square min-h-[34px] land:aspect-auto land:h-[34px] rounded-xl border-[2.5px] border-ink flex items-center justify-center text-sm font-black transition-transform cursor-pointer ${
                      active ? 'ring-2 ring-coral scale-105 shadow-brutal-xs z-10' : 'opacity-90'
                    }`}
                    style={{ backgroundColor: c.hex }}
                  >
                    {active ? <span className="w-2 h-2 rounded-full bg-white border border-ink" /> : null}
                  </button>
                );
              })}
            </div>

            {/* Dedicated Tool Toggle (Kuas / Penghapus) + Brush/Eraser Size + Undo / Hapus Semua */}
            <div className="flex flex-wrap items-center justify-between gap-1.5 land:flex-col land:items-stretch">
              <div className="flex items-center gap-1.5 land:grid land:grid-cols-2">
                <button
                  type="button"
                  onClick={() => {
                    unlockAudio();
                    playSfx('pop');
                    setToolMode('brush');
                  }}
                  aria-label="Alat Kuas"
                  aria-pressed={toolMode === 'brush'}
                  className={`min-h-[44px] land:min-h-[36px] px-2.5 land:px-2 rounded-xl border-[2.5px] border-ink font-extrabold text-xs flex items-center justify-center gap-1 cursor-pointer transition-colors ${
                    toolMode === 'brush'
                      ? 'bg-yellow text-ink shadow-brutal-xs'
                      : 'bg-white text-ink/80 hover:bg-cream'
                  }`}
                >
                  🖌️ Kuas
                </button>
                <button
                  type="button"
                  onClick={() => {
                    unlockAudio();
                    playSfx('pop');
                    triggerHaptic(18);
                    setToolMode('eraser');
                  }}
                  aria-label="Alat Penghapus"
                  aria-pressed={toolMode === 'eraser'}
                  className={`min-h-[44px] land:min-h-[36px] px-2.5 land:px-2 rounded-xl border-[2.5px] border-ink font-extrabold text-xs flex items-center justify-center gap-1 cursor-pointer transition-colors ${
                    toolMode === 'eraser'
                      ? 'bg-sky text-ink ring-2 ring-ink shadow-brutal-xs'
                      : 'bg-white text-ink/80 hover:bg-cream'
                  }`}
                >
                  🧽 Hapus
                </button>
              </div>

              <div className="flex items-center gap-1.5 land:grid land:grid-cols-3">
                {DRAW_BRUSH_SIZES.map((b, idx) => {
                  const active = brushIndex === idx;
                  return (
                    <button
                      key={b.id}
                      type="button"
                      onClick={() => {
                        unlockAudio();
                        setBrushIndex(idx);
                      }}
                      aria-label={`${toolMode === 'eraser' ? 'Penghapus' : 'Kuas'} ${b.label}`}
                      aria-pressed={active}
                      className={`min-w-[38px] min-h-[44px] land:min-h-[34px] rounded-xl border-[2.5px] border-ink flex items-center justify-center cursor-pointer ${
                        active
                          ? toolMode === 'eraser'
                            ? 'bg-sky/70 shadow-brutal-xs'
                            : 'bg-yellow shadow-brutal-xs'
                          : 'bg-white'
                      }`}
                    >
                      <span
                        className={`rounded-full block ${
                          toolMode === 'eraser'
                            ? 'bg-white border-[2px] border-ink'
                            : 'bg-ink'
                        }`}
                        style={{ width: b.previewPx, height: b.previewPx }}
                      />
                    </button>
                  );
                })}
              </div>

              <div className="flex items-center gap-1.5 ml-auto land:ml-0 land:grid land:grid-cols-2">
                <button
                  type="button"
                  onClick={handleUndo}
                  disabled={strokeCount === 0}
                  aria-label="Undo goresan terakhir"
                  className="brutal-btn bg-white text-ink rounded-xl px-2.5 land:px-2 min-h-[44px] land:min-h-[36px] text-xs cursor-pointer"
                >
                  ↩️ Undo
                </button>
                <button
                  type="button"
                  onClick={handleClear}
                  disabled={strokeCount === 0}
                  aria-label="Hapus semua gambar"
                  className="brutal-btn bg-[#FFDAD6] text-[#93000A] rounded-xl px-2.5 land:px-2 min-h-[44px] land:min-h-[36px] text-xs cursor-pointer"
                >
                  🗑️ Bersih
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // ALL OTHER PHASES (scroll-safe for mobile keyboard on guesser view)
  return (
    <div className="min-h-[100dvh] bg-cream flex flex-col pt-safe pb-safe pl-safe pr-safe">
      {header}

      <main className="flex-1 max-w-md land:max-w-3xl mx-auto w-full px-4 py-3 land:py-1.5 flex flex-col justify-center gap-4 land:gap-2">
        {/* COUNTDOWN / WAITING */}
        {(hud.phase === 'waiting' || hud.phase === 'countdown') && (
          <div className="brutal-card bg-yellow p-6 text-center space-y-3 animate-brutal-pop">
            <span className="brutal-pill bg-white text-ink px-3.5 py-1 text-xs">🎨 CORET CEPAT</span>
            <div className="font-display text-7xl text-ink">
              {hud.phase === 'countdown' ? Math.max(1, hud.timeLeftSec) : '🎨'}
            </div>
            <h1 className="font-display text-2xl text-ink">Siap-siap Coret Cepat!</h1>
            <p className="text-sm font-extrabold text-ink/80">{hud.instructions}</p>
          </div>
        )}

        {/* CHOOSING WORD: DRAWER */}
        {hud.phase === 'choosing' && hud.role === 'drawer' && (
          <div className="space-y-4 animate-stage-enter">
            <div className="brutal-card bg-yellow p-4 text-center space-y-1.5">
              <span className="brutal-pill bg-white text-ink px-3 py-0.5 text-xs">
                🖌️ GILIRAN KAMU MELUKIS!
              </span>
              <h1 className="font-display text-3xl text-ink">Pilih 1 Kata Rahasia</h1>
              <p className="text-xs font-extrabold text-ink/80">
                Jangan sampai teman sebelah ngintip ya! ({hud.timeLeftSec}d)
              </p>
              <div className="w-full h-2.5 bg-white border-[2px] border-ink rounded-full overflow-hidden mt-2">
                <div
                  className="h-full bg-coral transition-all duration-300"
                  style={{ width: `${timerPct}%` }}
                />
              </div>
            </div>

            <div className="space-y-2.5 land:space-y-0 land:grid land:grid-cols-3 land:gap-2.5">
              {hud.wordChoices.map((choice, idx) => {
                const diff = DIFFICULTY_BADGE[choice.difficulty] ?? DIFFICULTY_BADGE.sedang;
                return (
                  <button
                    key={choice.word}
                    type="button"
                    onClick={() => handlePickWord(idx)}
                    className="brutal-btn w-full bg-white hover:bg-cream text-ink rounded-2xl p-4 min-h-[68px] flex items-center justify-between text-left cursor-pointer"
                  >
                    <div>
                      <div className="font-display text-2xl text-ink leading-tight">
                        {choice.word}
                      </div>
                      <div className="text-xs font-extrabold text-muted mt-0.5">
                        {choice.category}
                      </div>
                    </div>
                    <span className={`brutal-pill px-3 py-1 text-xs ${diff.cls}`}>
                      {diff.label}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* CHOOSING WORD: GUESSER WAITING */}
        {hud.phase === 'choosing' && hud.role === 'guesser' && (
          <div className="brutal-card p-6 text-center space-y-3 animate-brutal-pop">
            <div className="text-5xl">👀</div>
            <span className="brutal-pill bg-sky text-ink px-3 py-0.5 text-xs">
              GILIRAN {hud.turnIndex + 1}/{hud.totalTurns}
            </span>
            <h1 className="font-display text-3xl text-ink">
              {hud.drawerName} lagi pilih kata...
            </h1>
            <p className="text-sm font-bold text-muted">
              Lihat layar TV dan siap-siap ketik tebakanmu secepat mungkin!
            </p>
          </div>
        )}

        {/* DRAWING PHASE: GUESSER */}
        {hud.phase === 'drawing' && hud.role === 'guesser' && (
          <div className="space-y-4 land:space-y-0 land:grid land:grid-cols-2 land:gap-3 land:items-center animate-stage-enter">
            {/* Hint + Timer Card */}
            <div className="brutal-card p-4 space-y-3 text-center">
              <div className="flex items-center justify-between gap-2 text-xs font-extrabold text-muted">
                <span>🖌️ Pelukis: {hud.drawerName}</span>
                <span>{hud.categoryLabel}</span>
              </div>

              <div className="bg-cream border-[2.5px] border-ink rounded-2xl px-3 py-3">
                <div className="text-[11px] font-extrabold uppercase text-muted mb-1">
                  Petunjuk Kata
                </div>
                <div className="font-display text-2xl sm:text-3xl tracking-[0.2em] text-ink whitespace-pre-wrap break-words">
                  {hud.hintText || '_ _ _ _'}
                </div>
              </div>

              <div className="w-full h-3 bg-cream-dim border-[2px] border-ink rounded-full overflow-hidden">
                <div
                  className={`h-full transition-all duration-300 ${
                    isUrgent ? 'bg-coral' : 'bg-mint'
                  }`}
                  style={{ width: `${timerPct}%` }}
                />
              </div>
            </div>

            {hud.hasGuessed ? (
              <div className="space-y-3">
                <div className="brutal-card bg-mint p-5 text-center space-y-2 animate-brutal-pop">
                  <div className="text-4xl">🎉</div>
                  <h2 className="font-display text-3xl text-ink">TEBAKAN BENAR!</h2>
                  {hud.pointsEarned !== null && (
                    <div className="brutal-pill bg-yellow text-ink px-4 py-1 font-display text-xl">
                      +{hud.pointsEarned} POIN
                    </div>
                  )}
                  <p className="text-sm font-extrabold text-ink/80">
                    {hud.guessedCount}/{hud.totalGuessers} pemain sudah menebak. Lempar reaksi ke TV!
                  </p>
                </div>

                <div className="grid grid-cols-4 gap-2">
                  {DRAW_REACTIONS.map((emoji) => (
                    <button
                      key={emoji}
                      type="button"
                      disabled={reactCooldown}
                      onClick={() => handleReact(emoji)}
                      className="brutal-btn bg-white text-ink rounded-2xl py-3 min-h-[56px] text-2xl cursor-pointer"
                      aria-label={`Kirim reaksi ${emoji}`}
                    >
                      {emoji}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              <form onSubmit={handleGuessSubmit} className="space-y-3">
                {hud.lastGuessMessage && (
                  <div
                    role="status"
                    className={`border-[2.5px] border-ink rounded-2xl px-4 py-2.5 text-sm font-extrabold text-center shadow-brutal-xs ${
                      hud.lastGuessStatus === 'close'
                        ? 'bg-yellow text-ink'
                        : 'bg-[#FFDAD6] text-[#93000A]'
                    }`}
                  >
                    {hud.lastGuessMessage}
                  </div>
                )}

                <div>
                  <label
                    htmlFor="coret-guess-input"
                    className="block text-xs font-extrabold uppercase text-muted mb-1.5 px-1"
                  >
                    Lihat gambar di TV, lalu ketik tebakanmu:
                  </label>
                  <input
                    id="coret-guess-input"
                    ref={guessInputRef}
                    type="text"
                    value={guessText}
                    onChange={(e) => setGuessText(e.target.value)}
                    placeholder="Ketik tebakan di sini..."
                    maxLength={40}
                    autoComplete="off"
                    autoCorrect="off"
                    enterKeyHint="send"
                    className="w-full px-4 py-3.5 min-h-[54px] bg-white text-ink font-extrabold text-lg rounded-2xl border-[3px] border-ink shadow-brutal focus:outline-none focus:bg-[#FFFDF2]"
                  />
                </div>

                <button
                  type="submit"
                  disabled={!guessText.trim()}
                  className="brutal-btn w-full bg-coral hover:bg-coral-dark text-white rounded-full py-3.5 min-h-[54px] text-xl cursor-pointer"
                >
                  TEBAK! 🚀
                </button>
              </form>
            )}
          </div>
        )}

        {/* TURN REVEAL */}
        {hud.phase === 'turn_reveal' && (
          <div className="space-y-4 animate-brutal-pop">
            <div
              className={`brutal-card p-6 text-center space-y-3 ${
                hud.hasGuessed || (hud.role === 'drawer' && hud.guessedCount > 0)
                  ? 'bg-mint'
                  : 'bg-yellow'
              }`}
            >
              <span className="brutal-pill bg-white text-ink px-3 py-0.5 text-xs">
                GILIRAN SELESAI
              </span>
              <div className="text-xs font-extrabold uppercase text-ink/75">Kata Rahasianya</div>
              <h1 className="font-display text-4xl text-ink">{hud.revealedWord}</h1>
              <div className="font-display text-2xl text-ink">
                {hud.role === 'drawer'
                  ? `🖌️ +${hud.pointsEarned ?? 0} poin pelukis (${hud.guessedCount}/${hud.totalGuessers} benar)`
                  : hud.hasGuessed
                    ? `✅ Kamu dapat +${hud.pointsEarned ?? 0} poin!`
                    : '😅 Belum ketebak ronde ini!'}
              </div>
              {hud.rank !== null && (
                <div className="text-sm font-extrabold text-ink/80">
                  Posisi sementara: #{hud.rank} · Total {hud.score.toLocaleString('id-ID')} poin
                </div>
              )}
            </div>

            <div className="space-y-1.5">
              <div className="text-xs font-extrabold text-center text-muted">
                Kasih reaksi buat gambar {hud.drawerName}:
              </div>
              <div className="grid grid-cols-4 gap-2">
                {DRAW_REACTIONS.map((emoji) => (
                  <button
                    key={emoji}
                    type="button"
                    disabled={reactCooldown}
                    onClick={() => handleReact(emoji)}
                    className="brutal-btn bg-white text-ink rounded-2xl py-3 min-h-[52px] text-2xl cursor-pointer"
                    aria-label={`Kirim reaksi ${emoji}`}
                  >
                    {emoji}
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
