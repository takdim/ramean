import { useEffect, useMemo, useRef, useState } from 'react';
import type {
  JinakBomAction,
  JinakBomView,
  TechnicianModuleView,
} from '@games-mabar/jinak-bom/index';
import {
  MISSION_CONFIGS,
  MISSION_ORDER,
  formatFreqMhz,
  type BombColor,
  type BombModuleKind,
  type MazeDirection,
  type SimonColor,
} from '@games-mabar/jinak-bom/modules';
import { playCue, triggerHaptic, unlockAudio } from '../lib/audio';
import {
  playBombDefused,
  playBombExplode,
  playBombTick,
  playBriefcaseOpen,
  playButtonPress,
  playDialClick,
  playModuleClear,
  playMorseBeep,
  playSimonNote,
  playStrikeBuzzer,
  playSwitchClack,
  playValveAlarm,
  playValveHiss,
  playWireSnip,
} from '../lib/jinakBomAudio';
import { MazeSvg, SymbolGlyph, WireRowSvg } from './JinakBomArt';
import { JinakBomManual, type ManualTabId } from './JinakBomManual';
import { SettingsToggles } from './TopBar';

interface JinakBomTableProps {
  roomCode: string;
  view: JinakBomView;
  turnSecondsLeft: number;
  disconnected: boolean;
  actionError: string | null;
  onAction: (action: JinakBomAction) => void;
  onLeave: () => void;
}

const COLOR_UI: Record<
  BombColor,
  { bg: string; text: string; border: string; label: string; hex: string; shape: string }
> = {
  merah: { bg: 'bg-[#EF4444]', text: 'text-white', border: 'border-[#991B1B]', label: 'MERAH', hex: '#EF4444', shape: '▲' },
  biru: { bg: 'bg-[#3B82F6]', text: 'text-white', border: 'border-[#1E3A8A]', label: 'BIRU', hex: '#3B82F6', shape: '●' },
  kuning: { bg: 'bg-[#FACC15]', text: 'text-ink', border: 'border-[#92400E]', label: 'KUNING', hex: '#FACC15', shape: '★' },
  hijau: { bg: 'bg-[#22C55E]', text: 'text-ink', border: 'border-[#166534]', label: 'HIJAU', hex: '#22C55E', shape: '◆' },
  putih: { bg: 'bg-[#F8FAFC]', text: 'text-ink', border: 'border-[#475569]', label: 'PUTIH', hex: '#F8FAFC', shape: '■' },
};

function formatClock(sec: number): string {
  const safe = Math.max(0, sec);
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function clockDigitsFromSec(sec: number): number[] {
  return formatClock(sec)
    .replace(':', '')
    .split('')
    .map((ch) => Number.parseInt(ch, 10))
    .filter((n) => !Number.isNaN(n));
}

function moduleEmoji(kind: BombModuleKind): string {
  switch (kind) {
    case 'kabel':
      return '✂️';
    case 'tombol':
      return '🔴';
    case 'simbol':
      return '🔣';
    case 'simon':
      return '⚡';
    case 'saklar':
      return '🎛️';
    case 'memori':
      return '🧠';
    case 'sandi':
      return '🔐';
    case 'labirin':
      return '🗺️';
    case 'morse':
      return '📡';
  }
}

// ============================================================================
// SIMON SINYAL PANEL (Real Arcade Lights + Musical Tones, NO text spoiler!)
// ============================================================================
function SimonModulePanel({
  mod,
  onPress,
}: {
  mod: Extract<TechnicianModuleView, { kind: 'simon' }>;
  onPress: (color: SimonColor) => void;
}) {
  const [litColor, setLitColor] = useState<SimonColor | null>(null);
  const [replayNonce, setReplayNonce] = useState(0);
  const [soundOn, setSoundOn] = useState(true);

  useEffect(() => {
    if (mod.solved) {
      setLitColor(null);
      return;
    }
    let cancelled = false;
    const timers: number[] = [];

    const runCycle = () => {
      if (cancelled) return;
      mod.flashingSequence.forEach((col, i) => {
        const onT = window.setTimeout(() => {
          if (cancelled) return;
          setLitColor(col);
          if (soundOn) playSimonNote(col);
        }, i * 680 + 220);
        const offT = window.setTimeout(() => {
          if (!cancelled) setLitColor(null);
        }, i * 680 + 560);
        timers.push(onT, offT);
      });
      const loopT = window.setTimeout(runCycle, mod.flashingSequence.length * 680 + 1350);
      timers.push(loopT);
    };

    runCycle();
    return () => {
      cancelled = true;
      timers.forEach((t) => window.clearTimeout(t));
    };
  }, [mod.solved, mod.flashingSequence, mod.stage, replayNonce, soundOn]);

  const pads: SimonColor[] = ['merah', 'biru', 'hijau', 'kuning'];

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <span className="brutal-pill bg-[#1F2437] text-yellow px-2.5 py-0.5 text-xs">
          Tahap {mod.stage}/{mod.totalStages} · Masuk {mod.progress}/{mod.flashingSequence.length}
        </span>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setSoundOn((v) => !v)}
            className="brutal-pill bg-white text-ink px-2 py-0.5 text-[11px] cursor-pointer"
          >
            {soundOn ? '🔊 Nada' : '🔇 Bisukan'}
          </button>
          <button
            type="button"
            onClick={() => setReplayNonce((n) => n + 1)}
            className="brutal-pill bg-yellow text-ink px-2.5 py-0.5 text-[11px] cursor-pointer"
          >
            🔁 Ulangi
          </button>
        </div>
      </div>

      <p className="text-[11px] font-extrabold text-muted text-center">
        Amati warna lampu yang berkedip ({mod.flashingSequence.length}x), sebut ke Ahli Manual, lalu
        tekan warna terjemahannya!
      </p>

      {/* 2x2 Arcade Diamond Console */}
      <div className="bg-[#111522] border-[3px] border-ink rounded-2xl p-3 grid grid-cols-2 gap-3">
        {pads.map((color) => {
          const isFlashing = litColor === color;
          const style = COLOR_UI[color];
          return (
            <button
              key={color}
              type="button"
              disabled={mod.solved}
              onClick={() => {
                unlockAudio();
                playSimonNote(color);
                onPress(color);
              }}
              className={`min-h-[76px] rounded-2xl border-[3px] border-ink font-display text-lg tracking-wide flex flex-col items-center justify-center gap-0.5 transition-all cursor-pointer ${
                style.bg
              } ${style.text} ${
                isFlashing
                  ? 'ring-4 ring-white scale-[1.05] brightness-125 shadow-[0_0_28px_rgba(255,255,255,0.95)]'
                  : 'opacity-80 hover:opacity-95 shadow-brutal-sm active:scale-95'
              }`}
            >
              <span className="text-xl leading-none">{style.shape}</span>
              <span className="text-sm">{style.label}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

// ============================================================================
// SANDI MORSE PANEL (Real CW Blinking Amber Beacon + Audio Beeps + MHz Dial!)
// ============================================================================
function MorseModulePanel({
  mod,
  onTune,
  onSubmit,
}: {
  mod: Extract<TechnicianModuleView, { kind: 'morse' }>;
  onTune: (delta: -1 | 1) => void;
  onSubmit: () => void;
}) {
  const [lampOn, setLampOn] = useState(false);
  const [activeLetterIdx, setActiveLetterIdx] = useState(0);
  const [soundOn, setSoundOn] = useState(true);
  const [replayNonce, setReplayNonce] = useState(0);

  useEffect(() => {
    if (mod.solved) {
      setLampOn(false);
      return;
    }
    let cancelled = false;
    const timers: number[] = [];

    const unit = 190; // ms per dot
    const runMorseCycle = () => {
      if (cancelled) return;
      let t = 250;
      mod.morseTokens.forEach((token, letterIdx) => {
        timers.push(
          window.setTimeout(() => {
            if (!cancelled) setActiveLetterIdx(letterIdx);
          }, t),
        );
        for (const ch of token) {
          const isDash = ch === '-';
          const dur = isDash ? unit * 3 : unit;
          timers.push(
            window.setTimeout(() => {
              if (cancelled) return;
              setLampOn(true);
              if (soundOn) playMorseBeep(isDash);
            }, t),
          );
          timers.push(
            window.setTimeout(() => {
              if (!cancelled) setLampOn(false);
            }, t + dur),
          );
          t += dur + unit; // intra-character gap
        }
        t += unit * 3; // inter-character gap
      });
      t += unit * 6; // word pause before repeating
      timers.push(window.setTimeout(runMorseCycle, t));
    };

    runMorseCycle();
    return () => {
      cancelled = true;
      timers.forEach((id) => window.clearTimeout(id));
    };
  }, [mod.solved, mod.morseTokens, soundOn, replayNonce]);

  return (
    <div className="space-y-3">
      {/* Blinking Amber Beacon */}
      <div className="bg-[#111522] border-[3px] border-ink rounded-2xl p-3.5 flex flex-col items-center gap-2.5">
        <div className="w-full flex items-center justify-between">
          <span className="text-[10px] font-black uppercase text-white/65 tracking-wider">
            📡 SINYAL BEACON ({mod.morseTokens.length} HURUF)
          </span>
          <div className="flex gap-1.5">
            <button
              type="button"
              onClick={() => setSoundOn((s) => !s)}
              className="px-2 py-0.5 rounded-lg bg-[#242942] border border-white/25 text-white text-[10px] font-black cursor-pointer"
            >
              {soundOn ? '🔊 Beep ON' : '🔇 Beep OFF'}
            </button>
            <button
              type="button"
              onClick={() => setReplayNonce((n) => n + 1)}
              className="px-2 py-0.5 rounded-lg bg-yellow border border-ink text-ink text-[10px] font-black cursor-pointer"
            >
              🔁 Ulang
            </button>
          </div>
        </div>

        {/* Glowing Lamp Bulb */}
        <div
          className={`w-28 h-14 rounded-full border-[3.5px] border-ink transition-all duration-75 flex items-center justify-center ${
            lampOn
              ? 'bg-[#F59E0B] shadow-[0_0_32px_#F59E0B,inset_0_0_14px_#FEF08A] scale-[1.03]'
              : 'bg-[#292114]'
          }`}
        >
          <span className="font-mono font-black text-xs text-white/90">
            {lampOn ? '⚡ TX' : '···'}
          </span>
        </div>

        {/* Letter Progress Indicator (shows which letter slot is blinking without revealing the letter!) */}
        <div className="flex items-center gap-1.5">
          {mod.morseTokens.map((_, idx) => (
            <span
              key={idx}
              className={`px-2 py-0.5 rounded-md border text-[10px] font-mono font-black ${
                idx === activeLetterIdx && !mod.solved
                  ? 'bg-[#F59E0B] text-ink border-white'
                  : 'bg-[#1D2134] text-white/50 border-white/15'
              }`}
            >
              H{idx + 1}
            </span>
          ))}
        </div>
      </div>

      {/* Rotary Frequency Tuner */}
      <div className="bg-[#1B2234] border-[3px] border-ink rounded-2xl p-3 space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            disabled={mod.solved}
            onClick={() => {
              unlockAudio();
              playDialClick();
              onTune(-1);
            }}
            className="brutal-btn bg-white text-ink rounded-xl px-4 py-2.5 min-h-[48px] text-lg cursor-pointer"
          >
            ◄
          </button>

          <div className="flex-1 bg-[#090F0B] border-[2.5px] border-ink rounded-xl py-2 text-center">
            <div className="text-[9px] font-black uppercase text-[#4ADE80]/70 tracking-widest">
              FREKUENSI RADIO
            </div>
            <div className="font-mono font-black text-2xl text-[#4ADE80] tracking-wider">
              {formatFreqMhz(mod.selectedFreqKhz)}
            </div>
          </div>

          <button
            type="button"
            disabled={mod.solved}
            onClick={() => {
              unlockAudio();
              playDialClick();
              onTune(1);
            }}
            className="brutal-btn bg-white text-ink rounded-xl px-4 py-2.5 min-h-[48px] text-lg cursor-pointer"
          >
            ►
          </button>
        </div>

        {!mod.solved && (
          <button
            type="button"
            onClick={onSubmit}
            className="brutal-btn w-full bg-coral text-white rounded-full py-2.5 min-h-[46px] text-base cursor-pointer"
          >
            📡 TX — Kirim Frekuensi!
          </button>
        )}
      </div>
    </div>
  );
}

// ============================================================================
// MINI MODULE BAY PREVIEW (For the Physical Briefcase Overview Grid!)
// ============================================================================
function MiniModuleThumbnail({ mod }: { mod: TechnicianModuleView }) {
  if (mod.kind === 'kabel') {
    return (
      <div className="w-full space-y-1 px-1">
        {mod.wires.map((w, i) => (
          <div
            key={i}
            className={`h-1.5 rounded-full border border-ink ${COLOR_UI[w].bg} ${
              mod.cutIndices.includes(i) ? 'opacity-25 border-dashed' : ''
            }`}
          />
        ))}
      </div>
    );
  }
  if (mod.kind === 'tombol') {
    return (
      <div className="flex items-center justify-center gap-2">
        <div
          className={`w-11 h-11 rounded-full border-[2.5px] border-ink flex items-center justify-center font-display text-[9px] ${COLOR_UI[mod.color].bg} ${COLOR_UI[mod.color].text}`}
        >
          {mod.label}
        </div>
        <div
          className={`w-2.5 h-10 rounded border border-ink ${
            mod.visibleStripColor ? COLOR_UI[mod.visibleStripColor].bg : 'bg-[#0F172A]'
          }`}
        />
      </div>
    );
  }
  if (mod.kind === 'simbol') {
    return (
      <div className="grid grid-cols-2 gap-1">
        {mod.symbols.map((s) => (
          <div
            key={s.id}
            className={`w-7 h-7 rounded-md border border-ink flex items-center justify-center ${
              s.pressed ? 'bg-mint' : 'bg-[#F1F5F9]'
            }`}
          >
            <SymbolGlyph id={s.id} size={18} className="text-ink" />
          </div>
        ))}
      </div>
    );
  }
  if (mod.kind === 'memori') {
    return (
      <div className="flex flex-col items-center gap-1">
        <div className="px-3 py-0.5 rounded bg-[#09180D] border border-ink font-mono font-black text-base text-[#4ADE80]">
          {mod.display}
        </div>
        <div className="flex gap-1">
          {mod.buttons.map((b, i) => (
            <span
              key={i}
              className="w-4 h-4 rounded bg-cream border border-ink text-[9px] font-black text-ink flex items-center justify-center"
            >
              {b}
            </span>
          ))}
        </div>
      </div>
    );
  }
  if (mod.kind === 'sandi') {
    const word = mod.columns.map((c, i) => c[mod.indices[i]!]!).join('');
    return (
      <div className="bg-[#0B170F] border border-ink rounded-lg px-2 py-1.5 font-mono font-black text-sm tracking-[0.22em] text-[#4ADE80]">
        {word}
      </div>
    );
  }
  if (mod.kind === 'labirin') {
    return (
      <div className="w-12 h-12 rounded-lg bg-[#0B1A14] border-[2px] border-[#22C55E] flex items-center justify-center relative">
        <span className="w-2.5 h-2.5 rounded-full border-2 border-[#22C55E] absolute top-1.5 left-1.5" />
        <span className="w-2 h-2 rounded-full bg-white" />
        <span className="text-[10px] text-[#FF4D4D] absolute bottom-1 right-1.5">▲</span>
      </div>
    );
  }
  if (mod.kind === 'morse') {
    return (
      <div className="flex flex-col items-center gap-1">
        <div className="w-10 h-4 rounded-full bg-[#F59E0B] border border-ink shadow-[0_0_10px_#F59E0B]" />
        <span className="font-mono text-[10px] font-black text-[#4ADE80]">
          {formatFreqMhz(mod.selectedFreqKhz)}
        </span>
      </div>
    );
  }
  if (mod.kind === 'simon') {
    return (
      <div className="grid grid-cols-2 gap-1">
        <span className="w-4 h-4 rounded bg-[#EF4444] border border-ink" />
        <span className="w-4 h-4 rounded bg-[#3B82F6] border border-ink" />
        <span className="w-4 h-4 rounded bg-[#22C55E] border border-ink" />
        <span className="w-4 h-4 rounded bg-[#FACC15] border border-ink" />
      </div>
    );
  }
  return (
    <div className="flex flex-col items-center gap-1">
      <span className="font-mono text-xs font-black text-[#4ADE80] bg-[#0B170F] px-1.5 rounded">
        {mod.code}
      </span>
      <div className="flex gap-1">
        {mod.switches.map((on, i) => (
          <span
            key={i}
            className={`w-2.5 h-5 rounded border border-ink ${on ? 'bg-mint' : 'bg-[#475569]'}`}
          />
        ))}
      </div>
    </div>
  );
}

// ============================================================================
// MAIN JINAK BOM TABLE
// ============================================================================
export function JinakBomTable({
  roomCode,
  view,
  turnSecondsLeft,
  disconnected,
  actionError,
  onAction,
  onLeave,
}: JinakBomTableProps) {
  const [bombTab, setBombTab] = useState<'chassis' | 'module' | 'casing'>('chassis');
  const [selectedModId, setSelectedModId] = useState<string | null>(
    () => view.bomb?.modules[0]?.id ?? null,
  );
  const [manualTab, setManualTab] = useState<ManualTabId>('kabel');
  const [radioInput, setRadioInput] = useState('');
  const [strikeFlash, setStrikeFlash] = useState(false);

  const prevStrikesRef = useRef(view.strikes);
  const prevSolvedRef = useRef(view.solvedCount);
  const prevSecRef = useRef(turnSecondsLeft);
  const prevValvePressureRef = useRef(view.needyValve?.pressure ?? 0);
  const prevOutcomeRef = useRef(view.outcome);

  // Strike audio + red screen flash + shake
  useEffect(() => {
    if (view.strikes > prevStrikesRef.current) {
      playStrikeBuzzer();
      triggerHaptic([90, 40, 140]);
      setStrikeFlash(true);
      const t = window.setTimeout(() => setStrikeFlash(false), 680);
      prevStrikesRef.current = view.strikes;
      return () => window.clearTimeout(t);
    }
    prevStrikesRef.current = view.strikes;
  }, [view.strikes]);

  // Module solved chime & return smoothly to briefcase overview
  useEffect(() => {
    if (view.solvedCount > prevSolvedRef.current) {
      playModuleClear();
      triggerHaptic([35, 20, 50]);
      if (view.bomb) {
        const nextUnsolved = view.bomb.modules.find((m) => !m.solved);
        if (nextUnsolved) setSelectedModId(nextUnsolved.id);
      }
    }
    prevSolvedRef.current = view.solvedCount;
  }, [view.solvedCount, view.bomb]);

  // Needy Valve alarm chirp when crossing 65%
  useEffect(() => {
    const p = view.needyValve?.pressure ?? 0;
    if (p >= 65 && prevValvePressureRef.current < 65 && view.role === 'technician') {
      playValveAlarm();
      triggerHaptic([60, 40, 60]);
    }
    prevValvePressureRef.current = p;
  }, [view.needyValve?.pressure, view.role]);

  // Live bomb countdown ticking sound
  useEffect(() => {
    if (
      view.phase === 'active' &&
      !view.finished &&
      view.role === 'technician' &&
      turnSecondsLeft < prevSecRef.current &&
      turnSecondsLeft > 0
    ) {
      playBombTick(turnSecondsLeft <= 30, view.strikes);
    }
    prevSecRef.current = turnSecondsLeft;
  }, [turnSecondsLeft, view.phase, view.finished, view.role, view.strikes]);

  // Finale explosion / defusal sound
  useEffect(() => {
    if (view.outcome && view.outcome !== prevOutcomeRef.current) {
      if (view.outcome === 'defused') {
        playBombDefused();
      } else {
        playBombExplode();
      }
    }
    prevOutcomeRef.current = view.outcome;
  }, [view.outcome]);

  const activeModule = useMemo(() => {
    if (!view.bomb) return null;
    return (
      view.bomb.modules.find((m) => m.id === selectedModId) ??
      view.bomb.modules.find((m) => !m.solved) ??
      view.bomb.modules[0] ??
      null
    );
  }, [view.bomb, selectedModId]);

  const urgentClock = view.phase === 'active' && turnSecondsLeft <= 30;
  const missionCfg = MISSION_CONFIGS[view.mission];

  const handleSendRadio = (text: string) => {
    const clean = text.trim();
    if (!clean) return;
    unlockAudio();
    playCue('ui_click');
    onAction({ type: 'radio_ping', text: clean });
    setRadioInput('');
  };

  // ============================================================================
  // PHASE 1: TACTICAL MISSION BRIEFING SCREEN
  // ============================================================================
  if (view.phase === 'briefing') {
    return (
      <div className="min-h-[100dvh] bg-[#141726] text-white overflow-x-hidden flex flex-col pt-safe pb-safe pl-safe pr-safe animate-stage-enter">
        <header className="sticky top-0 z-30 bg-[#0D101B] border-b-[3px] border-ink px-4 py-2.5">
          <div className="max-w-3xl mx-auto flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="brutal-pill bg-yellow text-ink px-3 py-0.5 font-display text-sm">
                💣 BRIEFING JINAK BOM · {roomCode}
              </span>
            </div>
            <div className="flex items-center gap-2">
              <span className="font-mono text-xs font-black text-yellow bg-[#1E2338] px-2.5 py-1 rounded-lg border border-white/15">
                Auto-mulai {turnSecondsLeft}d
              </span>
              <SettingsToggles compact showLandscape />
            </div>
          </div>
        </header>

        <main className="max-w-3xl mx-auto w-full px-4 py-4 flex-1 flex flex-col gap-4">
          {/* Role Banner */}
          <div
            className={`rounded-2xl border-[3px] border-ink p-4 shadow-brutal flex items-center justify-between gap-3 flex-wrap ${
              view.role === 'technician' ? 'bg-coral text-white' : 'bg-mint text-ink'
            }`}
          >
            <div>
              <div className="text-[11px] font-black uppercase tracking-widest opacity-85">
                PERAN KAMU DI OPERASI INI
              </div>
              <h1 className="font-display text-2xl sm:text-3xl">
                {view.role === 'technician'
                  ? '🔧 KAMU TEKNISI BOM!'
                  : '📖 KAMU AHLI MANUAL!'}
              </h1>
              <p className="text-xs font-extrabold opacity-90 mt-0.5">
                {view.role === 'technician'
                  ? 'Cuma kamu yang melihat Koper Bom — sebutkan detail casing & modul ke temanmu!'
                  : 'Cuma kamu yang memegang Dossier Rahasia — pandu Teknisi tanpa mengintip layarnya!'}
              </p>
            </div>
          </div>

          {/* 1. Mission Difficulty Picker */}
          <div className="bg-[#1E2338] border-[3px] border-ink rounded-2xl p-4 space-y-2.5">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-lg text-yellow">1. Pilih Tingkat Operasi</h2>
              <span className="text-[11px] font-black text-white/65">Semua pemain bisa pilih</span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              {MISSION_ORDER.map((tierId) => {
                const cfg = MISSION_CONFIGS[tierId];
                const selected = view.mission === tierId;
                return (
                  <button
                    key={tierId}
                    type="button"
                    onClick={() => {
                      unlockAudio();
                      playCue('ui_click');
                      onAction({ type: 'select_mission', mission: tierId });
                    }}
                    className={`text-left rounded-2xl border-[3px] border-ink p-3 cursor-pointer transition-transform ${
                      selected
                        ? 'bg-yellow text-ink shadow-brutal-sm scale-[1.02]'
                        : 'bg-[#282F4B] text-white hover:bg-[#31395C]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-lg">{cfg.emoji}</span>
                      <span
                        className={`px-2 py-0.5 rounded-full border border-ink text-[10px] font-black ${
                          selected ? 'bg-white text-ink' : 'bg-[#141726] text-yellow'
                        }`}
                      >
                        {cfg.badge}
                      </span>
                    </div>
                    <div className="font-display text-lg mt-1">{cfg.title}</div>
                    <p
                      className={`text-[11px] font-bold mt-0.5 leading-snug ${
                        selected ? 'text-ink/85' : 'text-white/75'
                      }`}
                    >
                      {cfg.subtitle}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>

          {/* 2. Choose Who Holds the Bomb */}
          <div className="bg-[#1E2338] border-[3px] border-ink rounded-2xl p-4 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-display text-lg text-yellow">2. Siapa Pemegang Koper Bom?</h2>
              <span className="text-[11px] font-black text-white/65">Ketuk untuk tukar peran</span>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {view.players.map((p) => {
                const isTech = p.id === view.technicianId;
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => {
                      unlockAudio();
                      playCue('ui_click');
                      onAction({ type: 'set_technician', playerId: p.id });
                    }}
                    className={`rounded-xl border-[2.5px] border-ink px-3 py-2 text-left cursor-pointer ${
                      isTech ? 'bg-coral text-white shadow-brutal-xs' : 'bg-[#282F4B] text-white'
                    }`}
                  >
                    <div className="font-extrabold text-xs truncate">
                      {p.isBot ? '🤖 ' : ''}
                      {p.name}
                      {p.id === view.viewerId ? ' (Kamu)' : ''}
                    </div>
                    <div className="text-[10px] font-black opacity-90 mt-0.5">
                      {isTech ? '🔧 Teknisi Koper Bom' : '📖 Ahli Manual'}
                    </div>
                  </button>
                );
              })}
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

          {/* Start Mission CTA */}
          <div className="flex flex-col sm:flex-row gap-2.5 pb-4">
            <button
              type="button"
              onClick={() => {
                unlockAudio();
                playBriefcaseOpen();
                onAction({ type: 'start_mission' });
              }}
              className="brutal-btn flex-1 bg-yellow hover:bg-[#FDE047] text-ink rounded-full py-4 min-h-[58px] text-xl cursor-pointer"
            >
              🔓 BUKA KOPER — {missionCfg.title.toUpperCase()}!
            </button>
            <button
              type="button"
              onClick={onLeave}
              className="brutal-btn bg-[#282F4B] text-white rounded-full px-5 py-3 min-h-[50px] text-sm cursor-pointer"
            >
              Keluar
            </button>
          </div>
        </main>
      </div>
    );
  }

  // ============================================================================
  // PHASE 2: ACTIVE BOMB DEFUSAL SCREEN
  // ============================================================================
  const quickChips =
    view.role === 'technician' && view.bomb
      ? [
          `Seri ${view.bomb.edgework.serialCode} · ${view.bomb.edgework.batteries} Baterai`,
          `LED: ${view.bomb.edgework.indicators.map((i) => `${i.code}:${i.lit ? 'ON' : 'off'}`).join(' ')} · Port: ${view.bomb.edgework.ports.join('/')}`,
          activeModule ? `Lagi pegang modul ${activeModule.title}!` : 'Siap!',
        ]
      : [
          'Cek Sisi Casing: Seri, Baterai, LED, & Port!',
          'Sebutin modul yang lagi kamu pegang!',
          'Jangan panik, baca pelan-pelan!',
        ];

  return (
    <div
      className={`min-h-[100dvh] overflow-x-hidden flex flex-col pt-safe pb-safe pl-safe pr-safe relative ${
        view.role === 'technician' ? 'bg-[#121622]' : 'bg-cream'
      } ${strikeFlash ? 'animate-shake' : ''}`}
    >
      {/* Full-screen red alarm strobe on Strike */}
      {strikeFlash && (
        <div
          aria-hidden="true"
          className="fixed inset-0 z-50 pointer-events-none bg-[#EF4444]/40 ring-8 ring-inset ring-[#EF4444]"
        />
      )}

      {/* Tactical Mission Header */}
      <header className="sticky top-0 z-30 bg-[#0D101B] text-white border-b-[3px] border-ink px-3 py-2 land:py-1.5">
        <div className="max-w-md md:max-w-5xl land:max-w-5xl mx-auto flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 flex-wrap">
            <span
              className={`brutal-pill px-2.5 py-0.5 font-display text-xs sm:text-sm ${
                view.role === 'technician' ? 'bg-coral text-white' : 'bg-mint text-ink'
              }`}
            >
              {view.role === 'technician' ? '🔧 TEKNISI' : '📖 AHLI MANUAL'}
            </span>
            <span className="brutal-pill bg-yellow text-ink px-2 py-0.5 text-[11px] font-black">
              ✅ {view.solvedCount}/{view.totalModules}
            </span>
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#242942] border border-white/20 text-xs font-black">
              {Array.from({ length: view.maxStrikes }, (_, i) => (
                <span
                  key={i}
                  className={
                    i < view.strikes
                      ? 'text-[#FF4D4D] drop-shadow-[0_0_6px_#EF4444]'
                      : 'text-white/25'
                  }
                >
                  ✖
                </span>
              ))}
            </span>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <span
              className={`font-mono font-black px-2.5 py-0.5 rounded-xl border-[2px] border-ink text-base tracking-widest ${
                urgentClock
                  ? 'bg-[#EF4444] text-white animate-pulse shadow-[0_0_16px_#EF4444]'
                  : 'bg-[#07090F] text-[#FF5733]'
              }`}
            >
              ⏱ {formatClock(turnSecondsLeft)}
            </span>
            <SettingsToggles compact showLandscape />
          </div>
        </div>
      </header>

      <main className="max-w-md md:max-w-5xl land:max-w-5xl mx-auto w-full px-3.5 py-3 land:py-2 flex-1 flex flex-col gap-3 md:grid md:grid-cols-12 md:gap-4 land:grid land:grid-cols-12 land:gap-3">
        {disconnected && (
          <div
            role="status"
            className="md:col-span-12 land:col-span-12 bg-[#FFDAD6] border-[3px] border-ink rounded-2xl p-2.5 text-center text-xs font-extrabold text-[#93000A]"
          >
            📡 Terputus, menyambung ulang...
          </div>
        )}

        {/* PRIMARY WORKSPACE (col-span-7) */}
        <div className="md:col-span-7 land:col-span-7 flex flex-col gap-2.5 land:gap-2">
          {/* Live Status Ticker */}
          <div className="bg-yellow border-[2.5px] border-ink rounded-2xl px-3 py-1.5 text-xs font-extrabold text-ink shadow-brutal-xs">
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

          {view.role === 'technician' && view.bomb ? (
            <>
              {/* NEEDY VALVE ALARM STRIP (Operasi Istana) */}
              {view.needyValve?.enabled && view.needyValve.active && (
                <div
                  className={`rounded-2xl border-[3px] border-ink p-2.5 space-y-2 shadow-brutal-sm ${
                    view.needyValve.pressure >= 65
                      ? 'bg-[#7F1D1D] text-white ring-2 ring-[#EF4444] animate-pulse'
                      : 'bg-[#282230] text-white'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-display text-sm text-yellow">
                      🚨 KATUP REWEL: {view.needyValve.prompt}
                    </span>
                    <span className="font-mono font-black text-xs px-2 py-0.5 rounded bg-black/50">
                      Tekanan {view.needyValve.pressure}%
                    </span>
                  </div>
                  <div className="w-full h-2.5 rounded-full bg-black/50 border border-white/20 overflow-hidden">
                    <div
                      className={`h-full transition-all ${
                        view.needyValve.pressure >= 65
                          ? 'bg-[#EF4444]'
                          : view.needyValve.pressure >= 40
                            ? 'bg-[#F59E0B]'
                            : 'bg-[#22C55E]'
                      }`}
                      style={{ width: `${view.needyValve.pressure}%` }}
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        unlockAudio();
                        playValveHiss();
                        onAction({ type: 'answer_valve', answer: 'ya' });
                      }}
                      className="brutal-btn bg-mint text-ink rounded-xl py-1.5 min-h-[40px] text-xs cursor-pointer"
                    >
                      ✅ YA (Buang)
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        unlockAudio();
                        playValveHiss();
                        onAction({ type: 'answer_valve', answer: 'tidak' });
                      }}
                      className="brutal-btn bg-white text-ink rounded-xl py-1.5 min-h-[40px] text-xs cursor-pointer"
                    >
                      ❌ TIDAK (Tutup)
                    </button>
                  </div>
                </div>
              )}

              {/* Briefcase View Switcher */}
              <div className="grid grid-cols-3 gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    unlockAudio();
                    playCue('ui_click');
                    setBombTab('chassis');
                  }}
                  className={`py-2 rounded-xl border-[2.5px] border-ink font-black text-xs cursor-pointer ${
                    bombTab === 'chassis'
                      ? 'bg-yellow text-ink shadow-brutal-xs'
                      : 'bg-[#22283D] text-white'
                  }`}
                >
                  💼 Koper ({view.solvedCount}/{view.totalModules})
                </button>
                <button
                  type="button"
                  onClick={() => {
                    unlockAudio();
                    playCue('ui_click');
                    setBombTab('module');
                  }}
                  className={`py-2 rounded-xl border-[2.5px] border-ink font-black text-xs cursor-pointer truncate px-1 ${
                    bombTab === 'module'
                      ? 'bg-coral text-white shadow-brutal-xs'
                      : 'bg-[#22283D] text-white'
                  }`}
                >
                  {activeModule ? `${moduleEmoji(activeModule.kind)} Fokus Modul` : '🔧 Modul'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    unlockAudio();
                    playCue('ui_click');
                    setBombTab('casing');
                  }}
                  className={`py-2 rounded-xl border-[2.5px] border-ink font-black text-xs cursor-pointer ${
                    bombTab === 'casing'
                      ? 'bg-sky text-ink shadow-brutal-xs'
                      : 'bg-[#22283D] text-white'
                  }`}
                >
                  🔍 Sisi Casing
                </button>
              </div>

              {/* VIEW A: PHYSICAL BRIEFCASE CHASSIS OVERVIEW */}
              {bombTab === 'chassis' && (
                <div className="bg-[#23293E] border-[4px] border-ink rounded-2xl p-3 shadow-brutal space-y-3 relative overflow-hidden">
                  {/* Top Hazard Stripe */}
                  <div
                    aria-hidden="true"
                    className="h-2.5 -mx-3 -mt-3 mb-1"
                    style={{
                      backgroundImage:
                        'repeating-linear-gradient(135deg, #FACC15 0 10px, #111522 10px 20px)',
                    }}
                  />

                  {/* Digital Bomb Clock & Strike Bulbs Module */}
                  <div className="bg-[#0B0E17] border-[3px] border-ink rounded-xl p-2.5 flex items-center justify-between gap-2">
                    <div>
                      <div className="text-[9px] font-black uppercase text-white/50 tracking-widest">
                        {missionCfg.title} · DETONATOR
                      </div>
                      <div
                        className={`font-mono font-black text-3xl tracking-widest leading-none mt-0.5 ${
                          urgentClock ? 'text-[#FF3B30] animate-pulse' : 'text-[#FF5733]'
                        }`}
                      >
                        {formatClock(turnSecondsLeft)}
                      </div>
                    </div>
                    <div className="flex flex-col items-end gap-1">
                      <span className="text-[9px] font-black uppercase text-white/50">STRIKE</span>
                      <div className="flex gap-1.5">
                        {Array.from({ length: view.maxStrikes }, (_, i) => (
                          <span
                            key={i}
                            className={`w-6 h-6 rounded-md border-[2px] border-ink flex items-center justify-center text-xs font-black ${
                              i < view.strikes
                                ? 'bg-[#EF4444] text-white shadow-[0_0_12px_#EF4444]'
                                : 'bg-[#1D2233] text-white/25'
                            }`}
                          >
                            ✖
                          </span>
                        ))}
                      </div>
                    </div>
                  </div>

                  {/* Physical 2×2 or 2×3 Module Bays */}
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                    {view.bomb.modules.map((m, idx) => (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => {
                          unlockAudio();
                          playCue('ui_click');
                          setSelectedModId(m.id);
                          setBombTab('module');
                        }}
                        className={`rounded-xl border-[3px] border-ink p-2.5 flex flex-col justify-between gap-2 min-h-[118px] cursor-pointer transition-transform hover:scale-[1.02] active:scale-[0.98] ${
                          m.solved
                            ? 'bg-[#163529] text-white'
                            : 'bg-[#333B57] text-white shadow-brutal-xs'
                        }`}
                      >
                        <div className="w-full flex items-center justify-between gap-1">
                          <span className="text-[10px] font-black text-white/75 truncate">
                            #{idx + 1} {m.title.split(' ')[0]}
                          </span>
                          {/* Physical Status LED */}
                          <span
                            className={`w-3.5 h-3.5 rounded-full border-[2px] border-ink shrink-0 ${
                              m.solved
                                ? 'bg-[#22C55E] shadow-[0_0_10px_#22C55E]'
                                : 'bg-[#EF4444] shadow-[0_0_6px_#EF4444]'
                            }`}
                          />
                        </div>

                        <div className="flex-1 flex items-center justify-center w-full">
                          <MiniModuleThumbnail mod={m} />
                        </div>

                        <div className="w-full text-center text-[10px] font-black uppercase tracking-wider text-yellow">
                          {m.solved ? '✅ TERJINAKKAN' : 'Ketuk untuk Zoom →'}
                        </div>
                      </button>
                    ))}
                  </div>

                  {/* Quick Hint Strip */}
                  <div className="text-center text-[11px] font-bold text-white/65">
                    💡 Ketuk slot modul untuk memperbesar, atau buka <strong>🔍 Sisi Casing</strong> untuk cek Nomor Seri, Baterai, LED & Port!
                  </div>
                </div>
              )}

              {/* VIEW B: CASING EDGEWORK INSPECTION (Physical Metal Plates!) */}
              {bombTab === 'casing' && (
                <div className="bg-[#23293E] text-white border-[4px] border-ink rounded-2xl p-4 shadow-brutal space-y-3.5">
                  <div className="flex items-center justify-between">
                    <h2 className="font-display text-xl text-yellow">🔍 Inspeksi Sisi Koper Bom</h2>
                    <button
                      type="button"
                      onClick={() => setBombTab('chassis')}
                      className="brutal-pill bg-white text-ink px-2.5 py-0.5 text-xs cursor-pointer"
                    >
                      ⬅️ Koper
                    </button>
                  </div>

                  {/* 1. Embossed Metal Serial Plate */}
                  <div className="bg-[#D1D5DB] text-ink border-[3px] border-ink rounded-xl p-3 flex items-center justify-between shadow-brutal-xs">
                    <div>
                      <div className="text-[10px] font-black uppercase text-ink/65 tracking-widest">
                        PLAT NOMOR SERI (SISI BAWAH)
                      </div>
                      <div className="font-mono font-black text-2xl tracking-[0.2em]">
                        {view.bomb.edgework.serialCode}
                      </div>
                    </div>
                    <div className="text-right text-[10px] font-black space-y-0.5">
                      <div className="px-2 py-0.5 rounded bg-white border border-ink">
                        Digit Akhir: {view.bomb.edgework.serialLastDigit} (
                        {view.bomb.edgework.serialLastDigitOdd ? 'GANJIL' : 'GENAP'})
                      </div>
                      <div className="px-2 py-0.5 rounded bg-white border border-ink">
                        {view.bomb.edgework.serialHasVowel ? 'Ada Vokal' : 'Tanpa Vokal'}
                      </div>
                    </div>
                  </div>

                  {/* 2. Physical Battery Cells */}
                  <div className="bg-[#161B2B] border-[2.5px] border-ink rounded-xl p-3 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-[10px] font-black uppercase text-white/70">
                        SLOT BATERAI (SISI KIRI)
                      </span>
                      <span className="font-display text-sm text-yellow">
                        Total {view.bomb.edgework.batteries} Baterai AA
                      </span>
                    </div>
                    <div className="flex items-center gap-2.5 flex-wrap">
                      {Array.from({ length: view.bomb.edgework.batteries }, (_, i) => (
                        <div key={i} className="flex items-center">
                          <div className="w-16 h-8 rounded-l-md bg-[#111827] border-[2px] border-ink flex items-center overflow-hidden">
                            <div className="w-5 h-full bg-[#F59E0B] border-r border-ink flex items-center justify-center font-black text-[10px] text-ink">
                              +
                            </div>
                            <div className="flex-1 text-center font-mono text-[10px] font-black text-white">
                              AA
                            </div>
                          </div>
                          <div className="w-1.5 h-4 bg-[#94A3B8] border-y border-r border-ink rounded-r-sm" />
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* 3. Indicator LEDs & Hardware Port Sockets */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <div className="bg-[#161B2B] border-[2.5px] border-ink rounded-xl p-3 space-y-2">
                      <div className="text-[10px] font-black uppercase text-white/70">
                        LAMPU INDIKATOR (SISI ATAS)
                      </div>
                      <div className="flex flex-wrap gap-2">
                        {view.bomb.edgework.indicators.map((ind) => (
                          <div
                            key={ind.code}
                            className={`px-2.5 py-1.5 rounded-lg border-[2px] border-ink flex items-center gap-1.5 font-mono font-black text-xs ${
                              ind.lit
                                ? 'bg-[#14532D] text-[#86EFAC]'
                                : 'bg-[#0F172A] text-white/40'
                            }`}
                          >
                            <span
                              className={`w-3 h-3 rounded-full border border-ink ${
                                ind.lit
                                  ? 'bg-[#22C55E] shadow-[0_0_10px_#22C55E]'
                                  : 'bg-[#334155]'
                              }`}
                            />
                            {ind.code}
                          </div>
                        ))}
                      </div>
                    </div>

                    <div className="bg-[#161B2B] border-[2.5px] border-ink rounded-xl p-3 space-y-2">
                      <div className="text-[10px] font-black uppercase text-white/70">
                        PELAT PORT KABEL (SISI KANAN)
                      </div>
                      <div className="flex flex-wrap gap-2">
                        {(['USB', 'LAN', 'HDMI'] as const).map((port) => {
                          const installed = view.bomb!.edgework.ports.includes(port);
                          return (
                            <span
                              key={port}
                              className={`px-2.5 py-1.5 rounded-lg border-[2px] border-ink font-mono font-black text-xs ${
                                installed
                                  ? 'bg-sky text-ink'
                                  : 'bg-[#0F172A] text-white/30 line-through'
                              }`}
                            >
                              🔌 {port}
                            </span>
                          );
                        })}
                      </div>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      const e = view.bomb!.edgework;
                      const leds = e.indicators
                        .filter((i) => i.lit)
                        .map((i) => i.code)
                        .join(', ');
                      handleSendRadio(
                        `Casing: Seri ${e.serialCode}, ${e.batteries} Baterai, LED Nyala: ${leds || 'TIDAK ADA'}, Port: ${e.ports.join('/')}`,
                      );
                    }}
                    className="brutal-btn w-full bg-yellow text-ink rounded-full py-2.5 min-h-[44px] text-sm cursor-pointer"
                  >
                    📻 Kirim Semua Info Casing ke Radio Tim
                  </button>
                </div>
              )}

              {/* VIEW C: ZOOMED HARDWARE MODULE PANEL */}
              {bombTab === 'module' && activeModule && (
                <div className="bg-[#ECEEF6] border-[4px] border-ink rounded-2xl p-3.5 land:p-3 shadow-brutal space-y-3">
                  {/* Module Quick Switcher Strip */}
                  <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
                    <button
                      type="button"
                      onClick={() => setBombTab('chassis')}
                      className="shrink-0 px-2.5 py-1 rounded-lg border-[2px] border-ink bg-[#1D2134] text-white text-[11px] font-black cursor-pointer"
                    >
                      ⬅️ Koper
                    </button>
                    {view.bomb.modules.map((m, idx) => (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => {
                          unlockAudio();
                          playCue('ui_click');
                          setSelectedModId(m.id);
                        }}
                        className={`shrink-0 px-2 py-1 rounded-lg border-[2px] border-ink text-[11px] font-black cursor-pointer ${
                          m.solved
                            ? 'bg-mint text-ink'
                            : activeModule.id === m.id
                              ? 'bg-yellow text-ink'
                              : 'bg-white text-ink'
                        }`}
                      >
                        {m.solved ? '✅' : moduleEmoji(m.kind)} #{idx + 1}
                      </button>
                    ))}
                  </div>

                  {/* Active Module Header */}
                  <div className="flex items-center justify-between gap-2 border-b-[2px] border-ink/15 pb-2">
                    <div className="flex items-center gap-2">
                      <span className="text-xl">{moduleEmoji(activeModule.kind)}</span>
                      <h2 className="font-display text-xl land:text-lg text-ink">
                        {activeModule.title}
                      </h2>
                    </div>
                    <span
                      className={`brutal-pill px-2.5 py-0.5 text-[11px] ${
                        activeModule.solved ? 'bg-mint text-ink' : 'bg-coral text-white'
                      }`}
                    >
                      {activeModule.solved ? '✅ JINAK' : '🔴 AKTIF'}
                    </span>
                  </div>

                  {/* 1. KABEL BERWARNA (3–6 Realistic SVG Wires) */}
                  {activeModule.kind === 'kabel' && (
                    <div className="space-y-2">
                      <p className="text-xs font-extrabold text-muted">
                        Ada <strong>{activeModule.wires.length} kabel</strong> dari atas (#1) ke bawah
                        (#{activeModule.wires.length}). Ketuk kabel untuk memotong dengan tang!
                      </p>
                      <div className="space-y-1.5 bg-[#1B2133] p-3 rounded-xl border-[3px] border-ink">
                        {activeModule.wires.map((wireColor, idx) => {
                          const isCut = activeModule.cutIndices.includes(idx);
                          return (
                            <button
                              key={idx}
                              type="button"
                              disabled={activeModule.solved || isCut}
                              onClick={() => {
                                unlockAudio();
                                playWireSnip();
                                onAction({
                                  type: 'cut_wire',
                                  moduleId: activeModule.id,
                                  wireIndex: idx,
                                });
                              }}
                              className="w-full flex items-center gap-2 group cursor-pointer disabled:cursor-default hover:scale-[1.01] transition-transform"
                            >
                              <span className="w-6 h-6 rounded-md bg-[#0F1422] border border-white/25 text-yellow text-xs font-mono font-black flex items-center justify-center shrink-0">
                                {idx + 1}
                              </span>
                              <div className="flex-1">
                                <WireRowSvg color={wireColor} index={idx} isCut={isCut} />
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {/* 2. TOMBOL RAKSASA (REAL HOLD + LIVE CLOCK RELEASE!) */}
                  {activeModule.kind === 'tombol' && (
                    <div className="space-y-3">
                      <div className="bg-[#1B2133] border-[3px] border-ink rounded-2xl p-3 flex items-center justify-around gap-3">
                        {/* Giant Dome Button */}
                        <div className="flex flex-col items-center gap-1.5">
                          <div
                            className={`w-32 h-32 land:w-28 land:h-28 rounded-full border-[4px] border-ink shadow-brutal flex items-center justify-center font-display text-2xl tracking-wide select-none transition-transform ${
                              COLOR_UI[activeModule.color].bg
                            } ${COLOR_UI[activeModule.color].text} ${
                              activeModule.isHolding
                                ? 'scale-95 ring-4 ring-yellow translate-y-1'
                                : ''
                            }`}
                          >
                            {activeModule.label}
                          </div>
                          <span className="text-[10px] font-black text-white/75 uppercase">
                            Warna: {COLOR_UI[activeModule.color].label}
                          </span>
                        </div>

                        {/* Vertical LED Strip + Live Clock Display */}
                        <div className="flex flex-col items-center gap-2">
                          <div className="bg-[#090D16] border-[2px] border-white/20 rounded-xl px-3 py-1 text-center">
                            <div className="text-[9px] font-black text-white/50">JAM LIVE</div>
                            <div className="font-mono font-black text-xl text-[#FF5733] tracking-widest">
                              {formatClock(turnSecondsLeft)}
                            </div>
                          </div>

                          <div className="flex items-center gap-2">
                            <div
                              className={`w-7 h-24 rounded-xl border-[3px] border-ink transition-all ${
                                activeModule.visibleStripColor
                                  ? `${COLOR_UI[activeModule.visibleStripColor].bg} shadow-[0_0_20px_rgba(255,210,63,0.95)]`
                                  : 'bg-[#0F172A]'
                              }`}
                            />
                            <div className="text-left">
                              <div className="text-[9px] font-black text-white/60">STRIP LED</div>
                              <div className="font-display text-sm text-yellow">
                                {activeModule.visibleStripColor
                                  ? COLOR_UI[activeModule.visibleStripColor].label
                                  : 'MATI'}
                              </div>
                            </div>
                          </div>
                        </div>
                      </div>

                      {!activeModule.solved &&
                        (activeModule.isHolding ? (
                          <div className="space-y-2 bg-[#FEF9C3] border-[2.5px] border-ink rounded-xl p-3 text-center">
                            <div className="text-xs font-extrabold text-ink">
                              Strip menyala{' '}
                              <strong>{activeModule.visibleStripColor?.toUpperCase()}</strong>!
                              Tunggu jam bom menampilkan angka target dari Ahli, lalu tekan LEPAS:
                            </div>
                            <button
                              type="button"
                              onClick={() => {
                                unlockAudio();
                                playButtonPress(false);
                                onAction({
                                  type: 'button_release',
                                  moduleId: activeModule.id,
                                  digits: clockDigitsFromSec(turnSecondsLeft),
                                });
                              }}
                              className="brutal-btn w-full bg-coral text-white rounded-full py-3.5 min-h-[54px] text-lg cursor-pointer"
                            >
                              🔓 LEPAS SEKARANG! (Jam {formatClock(turnSecondsLeft)})
                            </button>
                          </div>
                        ) : (
                          <div className="grid grid-cols-2 gap-2.5">
                            <button
                              type="button"
                              onClick={() => {
                                unlockAudio();
                                playButtonPress(false);
                                onAction({ type: 'button_tap', moduleId: activeModule.id });
                              }}
                              className="brutal-btn bg-mint text-ink rounded-xl py-3 min-h-[50px] text-sm cursor-pointer"
                            >
                              👆 Ketuk Cepat
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                unlockAudio();
                                playButtonPress(true);
                                onAction({ type: 'button_hold', moduleId: activeModule.id });
                              }}
                              className="brutal-btn bg-yellow text-ink rounded-xl py-3 min-h-[50px] text-sm cursor-pointer"
                            >
                              ✊ Tahan & Cek Strip
                            </button>
                          </div>
                        ))}
                    </div>
                  )}

                  {/* 3. PAPAN SIMBOL NUSANTARA (PURE SVG GLYPHS — ZERO TEXT LABELS!) */}
                  {activeModule.kind === 'simbol' && (
                    <div className="space-y-2.5">
                      <p className="text-xs font-extrabold text-muted">
                        Deskripsikan 4 bentuk simbol ini ke Ahli Manual — tekan sesuai urutan kolom
                        ({activeModule.pressedCount}/4):
                      </p>
                      <div className="grid grid-cols-2 gap-3 bg-[#1B2133] p-3 rounded-2xl border-[3px] border-ink">
                        {activeModule.symbols.map((sym, idx) => (
                          <button
                            key={sym.id}
                            type="button"
                            disabled={activeModule.solved || sym.pressed}
                            aria-label={`Simbol papan ke-${idx + 1}`}
                            onClick={() => {
                              unlockAudio();
                              playSwitchClack(true);
                              onAction({
                                type: 'press_symbol',
                                moduleId: activeModule.id,
                                symbolId: sym.id,
                              });
                            }}
                            className={`p-3 rounded-2xl border-[3px] border-ink flex flex-col items-center justify-center min-h-[92px] relative cursor-pointer transition-transform ${
                              sym.pressed
                                ? 'bg-[#166534] text-white'
                                : 'bg-[#F8FAFC] text-ink shadow-brutal-sm hover:bg-yellow/40 active:scale-95'
                            }`}
                          >
                            <span
                              className={`w-3 h-3 rounded-full border border-ink absolute top-2 right-2 ${
                                sym.pressed
                                  ? 'bg-[#4ADE80] shadow-[0_0_8px_#4ADE80]'
                                  : 'bg-[#334155]'
                              }`}
                            />
                            <SymbolGlyph id={sym.id} size={54} />
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* 4. MEMORI 5 TAHAP */}
                  {activeModule.kind === 'memori' && (
                    <div className="space-y-3">
                      <div className="bg-[#111522] border-[3px] border-ink rounded-2xl p-3 flex items-center justify-between gap-3">
                        {/* Big Green Display */}
                        <div className="flex-1 bg-[#081A0E] border-[3px] border-ink rounded-xl py-4 text-center">
                          <div className="text-[10px] font-black uppercase text-[#4ADE80]/70 tracking-widest">
                            LAYAR UTAMA · TAHAP {activeModule.stage}/5
                          </div>
                          <div className="font-mono font-black text-5xl text-[#4ADE80] leading-none mt-1">
                            {activeModule.display}
                          </div>
                        </div>

                        {/* 5 Vertical Stage Progress LEDs */}
                        <div className="flex flex-col-reverse gap-1.5 px-1">
                          {[1, 2, 3, 4, 5].map((s) => (
                            <span
                              key={s}
                              className={`w-4 h-4 rounded-sm border border-ink ${
                                activeModule.solved || s < activeModule.stage
                                  ? 'bg-[#22C55E] shadow-[0_0_8px_#22C55E]'
                                  : s === activeModule.stage
                                    ? 'bg-yellow animate-pulse'
                                    : 'bg-[#2B324A]'
                              }`}
                            />
                          ))}
                        </div>
                      </div>

                      <div className="grid grid-cols-4 gap-2">
                        {activeModule.buttons.map((labelNum, posIdx) => (
                          <button
                            key={posIdx}
                            type="button"
                            disabled={activeModule.solved}
                            onClick={() => {
                              unlockAudio();
                              playSwitchClack(true);
                              onAction({
                                type: 'press_memory',
                                moduleId: activeModule.id,
                                position: posIdx,
                              });
                            }}
                            className="brutal-btn bg-[#FFFDF2] text-ink rounded-xl py-3.5 min-h-[64px] flex flex-col items-center justify-center cursor-pointer"
                          >
                            <span className="text-[9px] font-black text-muted">
                              POS #{posIdx + 1}
                            </span>
                            <span className="font-display text-3xl leading-none mt-0.5">
                              {labelNum}
                            </span>
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* 5. SANDI PUTAR 5 HURUF */}
                  {activeModule.kind === 'sandi' && (
                    <div className="space-y-3">
                      <p className="text-xs font-extrabold text-muted">
                        Putar 5 roda huruf (▲ / ▼) & eja huruf yang tersedia ke Ahli Manual untuk
                        menemukan kata sandi 5 huruf!
                      </p>
                      <div className="bg-[#1B2133] border-[3px] border-ink rounded-2xl p-2.5 grid grid-cols-5 gap-1.5">
                        {activeModule.columns.map((wheel, colIdx) => {
                          const curLetter = wheel[activeModule.indices[colIdx]!]!;
                          return (
                            <div key={colIdx} className="flex flex-col items-center gap-1.5">
                              <button
                                type="button"
                                disabled={activeModule.solved}
                                aria-label={`Putar atas roda ${colIdx + 1}`}
                                onClick={() => {
                                  unlockAudio();
                                  playDialClick();
                                  onAction({
                                    type: 'turn_password',
                                    moduleId: activeModule.id,
                                    column: colIdx,
                                    delta: -1,
                                  });
                                }}
                                className="w-full py-1.5 rounded-lg bg-[#333B57] border-[2px] border-ink text-white text-xs font-black cursor-pointer active:scale-95"
                              >
                                ▲
                              </button>
                              <div className="w-full py-2.5 rounded-xl bg-[#081A0E] border-[2.5px] border-ink text-center font-mono font-black text-2xl text-[#4ADE80]">
                                {curLetter}
                              </div>
                              <button
                                type="button"
                                disabled={activeModule.solved}
                                aria-label={`Putar bawah roda ${colIdx + 1}`}
                                onClick={() => {
                                  unlockAudio();
                                  playDialClick();
                                  onAction({
                                    type: 'turn_password',
                                    moduleId: activeModule.id,
                                    column: colIdx,
                                    delta: 1,
                                  });
                                }}
                                className="w-full py-1.5 rounded-lg bg-[#333B57] border-[2px] border-ink text-white text-xs font-black cursor-pointer active:scale-95"
                              >
                                ▼
                              </button>
                            </div>
                          );
                        })}
                      </div>

                      {!activeModule.solved && (
                        <button
                          type="button"
                          onClick={() =>
                            onAction({ type: 'submit_password', moduleId: activeModule.id })
                          }
                          className="brutal-btn w-full bg-coral text-white rounded-full py-3 min-h-[48px] text-base cursor-pointer"
                        >
                          🔓 Verifikasi Sandi!
                        </button>
                      )}
                    </div>
                  )}

                  {/* 6. LABIRIN GELAP 6×6 */}
                  {activeModule.kind === 'labirin' && (
                    <div className="space-y-3">
                      <div className="flex items-center justify-between text-[11px] font-extrabold bg-[#111522] text-white rounded-xl px-3 py-1.5 border-[2px] border-ink">
                        <span className="text-[#4ADE80]">
                          ⭕ Suar:{' '}
                          {String.fromCharCode(65 + activeModule.markers[0].x)}
                          {activeModule.markers[0].y + 1} &{' '}
                          {String.fromCharCode(65 + activeModule.markers[1].x)}
                          {activeModule.markers[1].y + 1}
                        </span>
                        <span>
                          ⚪ {String.fromCharCode(65 + activeModule.playerPos.x)}
                          {activeModule.playerPos.y + 1} → 🔺{' '}
                          {String.fromCharCode(65 + activeModule.goalPos.x)}
                          {activeModule.goalPos.y + 1}
                        </span>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-center">
                        <MazeSvg
                          markers={activeModule.markers}
                          playerPos={activeModule.playerPos}
                          goalPos={activeModule.goalPos}
                          showWalls={false}
                        />

                        {/* Tactical D-Pad */}
                        <div className="grid grid-cols-3 gap-2 max-w-[200px] mx-auto w-full">
                          <div />
                          {(
                            [
                              { dir: 'up', label: '▲', col: '' },
                              { dir: 'left', label: '◄', col: 'col-start-1' },
                              { dir: 'down', label: '▼', col: '' },
                              { dir: 'right', label: '►', col: '' },
                            ] as Array<{ dir: MazeDirection; label: string; col: string }>
                          ).map((btn) => (
                            <button
                              key={btn.dir}
                              type="button"
                              disabled={activeModule.solved}
                              onClick={() => {
                                unlockAudio();
                                playDialClick();
                                onAction({
                                  type: 'move_maze',
                                  moduleId: activeModule.id,
                                  direction: btn.dir,
                                });
                              }}
                              className={`${btn.col} brutal-btn bg-[#282F4B] text-white rounded-xl min-h-[52px] text-xl cursor-pointer`}
                            >
                              {btn.label}
                            </button>
                          ))}
                        </div>
                      </div>
                    </div>
                  )}

                  {/* 7. SANDI MORSE */}
                  {activeModule.kind === 'morse' && (
                    <MorseModulePanel
                      mod={activeModule}
                      onTune={(delta) =>
                        onAction({ type: 'tune_morse', moduleId: activeModule.id, delta })
                      }
                      onSubmit={() =>
                        onAction({ type: 'submit_morse', moduleId: activeModule.id })
                      }
                    />
                  )}

                  {/* 8. SIMON SINYAL */}
                  {activeModule.kind === 'simon' && (
                    <SimonModulePanel
                      mod={activeModule}
                      onPress={(color) =>
                        onAction({ type: 'press_simon', moduleId: activeModule.id, color })
                      }
                    />
                  )}

                  {/* 9. SAKLAR KODE */}
                  {activeModule.kind === 'saklar' && (
                    <div className="space-y-3">
                      <div className="flex items-center justify-between bg-[#0B170F] border-[2.5px] border-ink rounded-xl px-3.5 py-2 text-white">
                        <span className="text-xs font-black text-white/70">LAYAR KODE PANEL:</span>
                        <span className="font-mono font-black text-2xl text-[#4ADE80] tracking-widest">
                          {activeModule.code}
                        </span>
                      </div>

                      <div className="grid grid-cols-4 gap-2 bg-[#1B2133] p-3 rounded-2xl border-[3px] border-ink">
                        {activeModule.switches.map((isOn, idx) => (
                          <button
                            key={idx}
                            type="button"
                            disabled={activeModule.solved}
                            onClick={() => {
                              unlockAudio();
                              playSwitchClack(!isOn);
                              onAction({
                                type: 'toggle_switch',
                                moduleId: activeModule.id,
                                switchIndex: idx,
                              });
                            }}
                            className="flex flex-col items-center gap-1.5 cursor-pointer"
                          >
                            <span
                              className={`w-3 h-3 rounded-full border border-ink ${
                                isOn ? 'bg-[#22C55E] shadow-[0_0_8px_#22C55E]' : 'bg-[#334155]'
                              }`}
                            />
                            <div
                              className={`w-full h-20 rounded-xl border-[2.5px] border-ink p-1.5 flex flex-col transition-all ${
                                isOn ? 'bg-[#166534] justify-start' : 'bg-[#0F172A] justify-end'
                              }`}
                            >
                              <div className="w-full h-8 rounded-lg bg-[#CBD5E1] border-[2px] border-ink flex items-center justify-center font-display text-xs text-ink">
                                {isOn ? 'ON' : 'OFF'}
                              </div>
                            </div>
                            <span className="text-[11px] font-mono font-black text-white">
                              S{idx + 1}
                            </span>
                          </button>
                        ))}
                      </div>

                      {!activeModule.solved && (
                        <button
                          type="button"
                          onClick={() =>
                            onAction({ type: 'submit_switches', moduleId: activeModule.id })
                          }
                          className="brutal-btn w-full bg-coral text-white rounded-full py-2.5 min-h-[46px] text-base cursor-pointer"
                        >
                          🔐 Kunci Kombinasi Saklar!
                        </button>
                      )}
                    </div>
                  )}

                  {/* Optional Bot Expert Helper */}
                  {view.hasBotExpert && !activeModule.solved && (
                    <button
                      type="button"
                      onClick={() =>
                        onAction({ type: 'ask_bot_expert', moduleId: activeModule.id })
                      }
                      className="w-full min-h-[42px] rounded-xl border-[2.5px] border-ink bg-sky text-ink font-extrabold text-xs px-3 py-2 cursor-pointer shadow-brutal-xs"
                    >
                      🤖 📻 Tanya Ahli Bot untuk Modul {activeModule.title}
                    </button>
                  )}
                </div>
              )}
            </>
          ) : (
            <JinakBomManual activeTab={manualTab} onSelectTab={setManualTab} />
          )}
        </div>

        {/* RADIO & TEAM PANEL (col-span-5) */}
        <div className="md:col-span-5 land:col-span-5 flex flex-col gap-2.5 land:gap-2">
          <div className="brutal-card bg-white p-3.5 land:p-3 space-y-2.5 flex-1 flex flex-col">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-display text-lg text-ink">📻 Radio Tim ({roomCode})</h2>
              <button
                type="button"
                onClick={onLeave}
                className="text-[11px] font-black text-[#93000A] underline cursor-pointer"
              >
                Keluar
              </button>
            </div>

            <div className="space-y-1.5 max-h-44 land:max-h-48 overflow-y-auto flex-1 pr-1">
              {[...view.radioLog].reverse().map((msg) => (
                <div
                  key={msg.id}
                  className={`rounded-xl border-[2px] border-ink px-2.5 py-1.5 text-xs ${
                    msg.isBotHint
                      ? 'bg-[#D8F3DC]'
                      : msg.senderRole === 'technician'
                        ? 'bg-[#FFE5DD]'
                        : 'bg-[#E0F4FF]'
                  }`}
                >
                  <div className="text-[10px] font-black text-muted">
                    {msg.senderRole === 'technician' ? '🔧' : '📖'} {msg.senderName}
                  </div>
                  <div className="font-extrabold text-ink break-words">{msg.text}</div>
                </div>
              ))}
            </div>

            <div className="flex flex-wrap gap-1.5">
              {quickChips.map((chip) => (
                <button
                  key={chip}
                  type="button"
                  onClick={() => handleSendRadio(chip)}
                  className="px-2.5 py-1 rounded-full bg-cream border-[2px] border-ink text-[11px] font-extrabold text-ink hover:bg-yellow cursor-pointer"
                >
                  {chip}
                </button>
              ))}
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                handleSendRadio(radioInput);
              }}
              className="flex gap-1.5"
            >
              <input
                type="text"
                maxLength={85}
                value={radioInput}
                onChange={(e) => setRadioInput(e.target.value)}
                placeholder="Kirim pesan radio..."
                className="flex-1 min-h-[42px] px-3 py-1.5 rounded-xl bg-cream border-[2px] border-ink text-xs font-bold text-ink"
              />
              <button
                type="submit"
                disabled={!radioInput.trim()}
                className="brutal-btn bg-yellow text-ink rounded-xl px-3.5 min-h-[42px] text-xs cursor-pointer disabled:opacity-45"
              >
                Kirim
              </button>
            </form>
          </div>

          <div className="brutal-card bg-white p-2.5 flex flex-wrap gap-1.5">
            {view.players.map((p) => (
              <span
                key={p.id}
                className={`px-2.5 py-1 rounded-full border-[2px] border-ink text-[11px] font-black ${
                  p.role === 'technician' ? 'bg-coral text-white' : 'bg-sky text-ink'
                }`}
              >
                {p.role === 'technician' ? '🔧' : '📖'} {p.isBot ? '🤖 ' : ''}
                {p.name}
                {p.id === view.viewerId ? ' (Kamu)' : ''}
              </span>
            ))}
          </div>
        </div>
      </main>
    </div>
  );
}
