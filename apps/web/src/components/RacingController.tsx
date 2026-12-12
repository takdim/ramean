import { useCallback, useEffect, useRef, useState } from 'react';
import type { HostFeedbackPayload, PlayerInputData, PlayerPublic } from '@ramean/shared';
import { playCue, triggerHaptic, unlockAudio } from '../lib/audio';
import { SettingsToggles } from './TopBar';

export interface RaceHudState {
  phase: 'countdown' | 'racing' | 'grace' | 'finished';
  countdownSec: number;
  instructions: string;
  lap: number;
  totalLaps: number;
  position: number;
  totalPlayers: number;
  speedKmh: number;
  nitroPct: number;
  nitroActive: boolean;
  respawning: boolean;
  offRoad: boolean;
  finished: boolean;
  dnf: boolean;
  graceLeftSec: number;
  bestLapMs: number | null;
  gapText: string;
}

export const INITIAL_RACE_HUD: RaceHudState = {
  phase: 'countdown',
  countdownSec: 3,
  instructions:
    '1. Gas jalan otomatis — belok pakai tombol KIRI/KANAN atau mode Tilt HP.\n2. Tekan REM saat tikungan tajam dan tahan NITRO di trek lurus.\n3. Selesaikan 3 lap lewat semua checkpoint!',
  lap: 1,
  totalLaps: 3,
  position: 1,
  totalPlayers: 2,
  speedKmh: 0,
  nitroPct: 100,
  nitroActive: false,
  respawning: false,
  offRoad: false,
  finished: false,
  dnf: false,
  graceLeftSec: 15,
  bestLapMs: null,
  gapText: 'Siap-siap di garis start!',
};

export function reduceRaceHud(
  prev: RaceHudState,
  payload: HostFeedbackPayload,
): RaceHudState {
  if (payload.type === 'arena:countdown') {
    return {
      ...prev,
      phase: 'countdown',
      countdownSec: payload.secondsLeft,
      instructions: payload.instructions,
    };
  }
  if (payload.type === 'race:state') {
    return {
      ...prev,
      phase: payload.phase,
      lap: payload.lap,
      totalLaps: payload.totalLaps,
      position: payload.position,
      totalPlayers: payload.totalPlayers,
      speedKmh: payload.speedKmh,
      nitroPct: payload.nitroPct,
      nitroActive: payload.nitroActive,
      respawning: payload.respawning,
      offRoad: payload.offRoad,
      finished: payload.finished,
      dnf: payload.dnf,
      graceLeftSec: payload.graceLeftSec,
      bestLapMs: payload.bestLapMs,
      gapText: payload.gapText,
    };
  }
  return prev;
}

interface RacingControllerProps {
  roomCode: string;
  player: PlayerPublic;
  hud: RaceHudState;
  pingMs: number | null;
  onInput: (data: PlayerInputData) => void;
}

const MAX_SEND_INTERVAL_MS = 34; // <= 30 msgs/sec
const HEARTBEAT_INTERVAL_MS = 100; // 100ms heartbeat
const STEER_EPSILON = 0.02;
const TILT_MAX_DEG = 30;
const TILT_DEADZONE_DEG = 3.5;

type DeviceOrientationWithPermission = typeof DeviceOrientationEvent & {
  requestPermission?: () => Promise<'granted' | 'denied'>;
};

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function readRawTiltDegrees(event: DeviceOrientationEvent): number | null {
  const isLandscape = window.innerWidth > window.innerHeight;
  if (isLandscape) {
    // In landscape, beta corresponds to steering wheel left/right tilt
    if (typeof event.beta !== 'number' || Number.isNaN(event.beta)) return null;
    const angle = screen.orientation?.angle ?? 90;
    // Flip sign when rotated to landscape-secondary (270deg / -90deg)
    return angle === 270 || angle === -90 ? -event.beta : event.beta;
  }
  if (typeof event.gamma !== 'number' || Number.isNaN(event.gamma)) return null;
  return event.gamma;
}

export function RacingController({
  roomCode,
  player,
  hud,
  pingMs,
  onInput,
}: RacingControllerProps) {
  const [controlMode, setControlMode] = useState<'buttons' | 'tilt'>('buttons');
  const [tiltNotice, setTiltNotice] = useState<string | null>(null);
  const [tiltSteerDisplay, setTiltSteerDisplay] = useState(0);

  const [leftHeld, setLeftHeld] = useState(false);
  const [rightHeld, setRightHeld] = useState(false);
  const [brakeHeld, setBrakeHeld] = useState(false);
  const [nitroHeld, setNitroHeld] = useState(false);

  // Refs for accurate 30Hz change + 100ms heartbeat transmission
  const leftRef = useRef(false);
  const rightRef = useRef(false);
  const brakeRef = useRef(false);
  const nitroRef = useRef(false);
  const tiltSteerRef = useRef(0);
  const tiltZeroDegRef = useRef<number | null>(null);
  const tiltGotReadingRef = useRef(false);
  const modeRef = useRef<'buttons' | 'tilt'>('buttons');
  modeRef.current = controlMode;

  const lastSentRef = useRef({
    at: 0,
    steer: 0,
    brake: false,
    nitro: false,
  });

  const onInputRef = useRef(onInput);
  onInputRef.current = onInput;

  const getCurrentSteer = useCallback((): number => {
    if (modeRef.current === 'tilt') {
      return tiltSteerRef.current;
    }
    return (rightRef.current ? 1 : 0) - (leftRef.current ? 1 : 0);
  }, []);

  const maybeEmitContinuous = useCallback(
    (force = false) => {
      const now = performance.now();
      const steer = getCurrentSteer();
      const brake = brakeRef.current;
      const nitro = nitroRef.current;
      const last = lastSentRef.current;

      const elapsed = now - last.at;
      const changed =
        Math.abs(steer - last.steer) >= STEER_EPSILON ||
        brake !== last.brake ||
        nitro !== last.nitro;

      if (!force) {
        if (elapsed < MAX_SEND_INTERVAL_MS) return;
        if (!changed && elapsed < HEARTBEAT_INTERVAL_MS) return;
      }

      lastSentRef.current = { at: now, steer, brake, nitro };
      onInputRef.current({
        type: 'joystick',
        x: Number(steer.toFixed(3)),
        y: brake ? -1 : 0,
        angle: 0,
        force: Math.abs(steer),
        action: nitro,
      });
    },
    [getCurrentSteer],
  );

  // 30 Hz tick loop enforcing <= 30 msgs/sec on change + 100ms heartbeat
  useEffect(() => {
    const id = window.setInterval(() => {
      maybeEmitContinuous(false);
    }, MAX_SEND_INTERVAL_MS);
    return () => window.clearInterval(id);
  }, [maybeEmitContinuous]);

  // Mode B: DeviceOrientation listener + one-time calibration + fallback to Mode A if unavailable
  useEffect(() => {
    if (controlMode !== 'tilt') return;

    tiltZeroDegRef.current = null;
    tiltGotReadingRef.current = false;

    const handleOrientation = (event: DeviceOrientationEvent) => {
      const rawDeg = readRawTiltDegrees(event);
      if (rawDeg === null) return;
      tiltGotReadingRef.current = true;

      // One-time automatic zero calibration on first sensor reading
      if (tiltZeroDegRef.current === null) {
        tiltZeroDegRef.current = rawDeg;
      }

      const delta = rawDeg - tiltZeroDegRef.current;
      let steer = 0;
      if (Math.abs(delta) > TILT_DEADZONE_DEG) {
        const effective = Math.sign(delta) * (Math.abs(delta) - TILT_DEADZONE_DEG);
        steer = clamp(effective / (TILT_MAX_DEG - TILT_DEADZONE_DEG), -1, 1);
      }

      tiltSteerRef.current = steer;
      setTiltSteerDisplay(steer);
    };

    window.addEventListener('deviceorientation', handleOrientation);

    // Fallback to Mode A if device reports no orientation sensor within 1.5s
    const fallbackTimer = window.setTimeout(() => {
      if (!tiltGotReadingRef.current) {
        tiltSteerRef.current = 0;
        setTiltSteerDisplay(0);
        setControlMode('buttons');
        setTiltNotice('Sensor miring HP tidak tersedia — kembali ke Mode Tombol.');
      }
    }, 1500);

    return () => {
      window.removeEventListener('deviceorientation', handleOrientation);
      window.clearTimeout(fallbackTimer);
    };
  }, [controlMode]);

  const handleToggleTilt = async () => {
    unlockAudio();
    playCue('ui_click');
    triggerHaptic(25);
    setTiltNotice(null);

    if (controlMode === 'tilt') {
      tiltSteerRef.current = 0;
      setTiltSteerDisplay(0);
      setControlMode('buttons');
      return;
    }

    if (typeof window === 'undefined' || typeof window.DeviceOrientationEvent === 'undefined') {
      setTiltNotice('Sensor miring tidak didukung browser ini — tetap di Mode Tombol.');
      setControlMode('buttons');
      return;
    }

    // Request iOS 13+ orientation permission directly on user tap
    const ctor = window.DeviceOrientationEvent as DeviceOrientationWithPermission;
    if (typeof ctor.requestPermission === 'function') {
      try {
        const perm = await ctor.requestPermission();
        if (perm !== 'granted') {
          setTiltNotice('Izin sensor ditolak — kembali ke Mode Tombol.');
          setControlMode('buttons');
          return;
        }
      } catch {
        setTiltNotice('Gagal meminta izin sensor — kembali ke Mode Tombol.');
        setControlMode('buttons');
        return;
      }
    }

    leftRef.current = false;
    rightRef.current = false;
    setLeftHeld(false);
    setRightHeld(false);
    setControlMode('tilt');
  };

  const handleRecalibrateTilt = () => {
    unlockAudio();
    playCue('ui_click');
    triggerHaptic(20);
    tiltZeroDegRef.current = null;
    tiltSteerRef.current = 0;
    setTiltSteerDisplay(0);
    setTiltNotice('Posisi setir dikalibrasi ulang!');
    window.setTimeout(() => setTiltNotice(null), 1600);
  };

  const setBrakeState = useCallback(
    (pressed: boolean) => {
      if (brakeRef.current === pressed) return;
      brakeRef.current = pressed;
      setBrakeHeld(pressed);
      if (pressed) triggerHaptic(20);
      onInputRef.current({ type: 'button', buttonId: 'brake', pressed });
      maybeEmitContinuous(true);
    },
    [maybeEmitContinuous],
  );

  const setNitroState = useCallback(
    (pressed: boolean) => {
      if (nitroRef.current === pressed) return;
      nitroRef.current = pressed;
      setNitroHeld(pressed);
      if (pressed) {
        unlockAudio();
        playCue('ui_click');
        triggerHaptic([35, 20, 45]);
      }
      onInputRef.current({ type: 'button', buttonId: 'nitro', pressed });
      maybeEmitContinuous(true);
    },
    [maybeEmitContinuous],
  );

  // Desktop keyboard helper for easy testing without physical phones
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.repeat) return;
      if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') {
        leftRef.current = true;
        setLeftHeld(true);
        maybeEmitContinuous(true);
      } else if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') {
        rightRef.current = true;
        setRightHeld(true);
        maybeEmitContinuous(true);
      } else if (e.key === 'ArrowDown' || e.key === 's' || e.key === 'S') {
        setBrakeState(true);
      } else if (e.key === ' ' || e.key === 'Shift') {
        setNitroState(true);
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') {
        leftRef.current = false;
        setLeftHeld(false);
        maybeEmitContinuous(true);
      } else if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') {
        rightRef.current = false;
        setRightHeld(false);
        maybeEmitContinuous(true);
      } else if (e.key === 'ArrowDown' || e.key === 's' || e.key === 'S') {
        setBrakeState(false);
      } else if (e.key === ' ' || e.key === 'Shift') {
        setNitroState(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [maybeEmitContinuous, setBrakeState, setNitroState]);

  const nitroCircumference = 2 * Math.PI * 52;
  const nitroOffset = nitroCircumference * (1 - clamp(hud.nitroPct / 100, 0, 1));
  const rpmSegments = Math.min(6, Math.max(1, Math.round((hud.speedKmh / 240) * 6)));

  return (
    <div className="min-h-[100dvh] land:h-[100dvh] land:min-h-0 bg-cream flex flex-col pt-safe pb-safe pl-safe pr-safe select-none touch-none overflow-hidden px-3 py-2.5 land:py-1.5">
      {/* TOP STATUS BAR: Car Color, Position, Lap, Tilt Toggle */}
      <header className="w-full max-w-4xl mx-auto bg-white border-[3px] border-ink rounded-2xl shadow-brutal-sm px-3 py-2 land:py-1 land:px-2.5 flex flex-wrap land:flex-nowrap items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <div
            className="w-10 h-10 rounded-xl border-[2.5px] border-ink shadow-brutal-xs flex items-center justify-center text-xl shrink-0"
            style={{ backgroundColor: player.color }}
            title="Warna mobil kamu"
          >
            🏎️
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <span className="font-display text-base text-ink truncate max-w-[110px]">
                {player.name}
              </span>
              <span className="bg-coral text-ink border border-ink rounded-full px-1.5 py-0.2 text-[10px] font-black">
                #{roomCode}
              </span>
            </div>
            <div className="text-[11px] font-extrabold text-muted">
              {pingMs !== null ? `📶 ${pingMs}ms` : '📶 Stabil'} • Gas Otomatis
            </div>
          </div>
        </div>

        {/* Race Pos & Lap */}
        <div className="flex items-center gap-2">
          <div className="bg-yellow border-[2.5px] border-ink rounded-xl px-3 py-1 shadow-brutal-xs flex items-center gap-1 -rotate-1">
            <span className="text-sm">🏆</span>
            <span className="font-display text-xl text-ink leading-none">
              #{hud.position}
              <span className="text-xs font-extrabold">/{hud.totalPlayers}</span>
            </span>
          </div>
          <div className="bg-cream-dim border-[2.5px] border-ink rounded-xl px-2.5 py-1 shadow-brutal-xs text-center">
            <div className="text-[9px] font-black uppercase text-muted leading-none">PUTARAN</div>
            <div className="font-display text-base text-ink leading-tight">
              LAP {hud.lap}/{hud.totalLaps}
            </div>
          </div>
        </div>

        {/* Tilt Toggle + Settings */}
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={handleToggleTilt}
            className={`min-h-[48px] land:min-h-[34px] px-3 py-1.5 land:px-2.5 land:py-1 rounded-xl border-[2.5px] border-ink shadow-brutal-xs text-left cursor-pointer active:translate-y-0.5 ${
              controlMode === 'tilt' ? 'bg-sky text-ink' : 'bg-cream text-ink'
            }`}
          >
            <div className="text-[9px] font-black uppercase leading-none land:hidden">SETIR HP</div>
            <div className="text-xs font-black leading-tight">
              {controlMode === 'tilt' ? '📱 TILT: AKTIF' : '🎮 TILT: OFF'}
            </div>
          </button>
          <SettingsToggles compact showLandscape />
        </div>
      </header>

      {tiltNotice && (
        <div
          role="status"
          className="max-w-4xl mx-auto w-full mt-2 bg-yellow border-[2.5px] border-ink rounded-xl px-3 py-1.5 text-center text-xs font-extrabold text-ink"
        >
          ℹ️ {tiltNotice}
        </div>
      )}

      {/* COUNTDOWN OVERLAY BANNER */}
      {hud.phase === 'countdown' && (
        <div className="max-w-4xl mx-auto w-full mt-2 land:mt-1 bg-yellow border-[3px] border-ink rounded-2xl p-3 land:py-1.5 shadow-brutal-sm text-center land:flex land:items-center land:justify-center land:gap-3 shrink-0">
          <div className="font-display text-3xl land:text-xl text-ink">
            🚦 MULAI DALAM {Math.max(1, hud.countdownSec)}...
          </div>
          <p className="text-xs font-extrabold text-ink/85 whitespace-pre-line mt-1 land:mt-0 land:truncate">
            {hud.instructions}
          </p>
        </div>
      )}

      {/* MAIN DUAL-THUMB COCKPIT */}
      <main className="w-full max-w-4xl mx-auto flex-1 min-h-0 grid grid-cols-1 sm:grid-cols-12 land:grid-cols-12 gap-3 land:gap-2 items-stretch mt-2.5 land:mt-1.5">
        {/* LEFT CLUSTER: Steering Buttons (Mode A) OR Tilt Gauge (Mode B) */}
        <section className="sm:col-span-5 land:col-span-5 bg-white border-[3px] border-ink rounded-2xl shadow-brutal p-3 land:p-2 flex flex-col justify-between min-h-0">
          <div className="flex items-center justify-between mb-2 land:mb-1 shrink-0">
            <span className="font-display text-base land:text-sm text-ink uppercase">
              {controlMode === 'tilt' ? '📱 SETIR TILT' : '🕹️ KEMUDI STIR'}
            </span>
            <span className="bg-cream-dim border border-ink rounded-full px-2 py-0.5 text-[10px] font-black text-ink">
              Jempol Kiri
            </span>
          </div>

          {controlMode === 'buttons' ? (
            <div className="grid grid-cols-2 gap-3 land:gap-2 flex-1 min-h-[132px] land:min-h-0">
              <button
                type="button"
                aria-label="Belok kiri"
                onPointerDown={(e) => {
                  e.preventDefault();
                  unlockAudio();
                  triggerHaptic(18);
                  leftRef.current = true;
                  setLeftHeld(true);
                  maybeEmitContinuous(true);
                }}
                onPointerUp={() => {
                  leftRef.current = false;
                  setLeftHeld(false);
                  maybeEmitContinuous(true);
                }}
                onPointerCancel={() => {
                  leftRef.current = false;
                  setLeftHeld(false);
                  maybeEmitContinuous(true);
                }}
                onPointerLeave={() => {
                  if (leftRef.current) {
                    leftRef.current = false;
                    setLeftHeld(false);
                    maybeEmitContinuous(true);
                  }
                }}
                className={`min-h-[124px] land:min-h-0 rounded-2xl border-[3px] border-ink flex flex-col items-center justify-center gap-1 cursor-pointer transition-transform ${
                  leftHeld
                    ? 'bg-coral text-ink translate-x-1 translate-y-1 shadow-none'
                    : 'bg-cream text-ink shadow-brutal'
                }`}
              >
                <span className="text-4xl leading-none pointer-events-none">◀</span>
                <span className="font-display text-xl uppercase pointer-events-none">KIRI</span>
              </button>

              <button
                type="button"
                aria-label="Belok kanan"
                onPointerDown={(e) => {
                  e.preventDefault();
                  unlockAudio();
                  triggerHaptic(18);
                  rightRef.current = true;
                  setRightHeld(true);
                  maybeEmitContinuous(true);
                }}
                onPointerUp={() => {
                  rightRef.current = false;
                  setRightHeld(false);
                  maybeEmitContinuous(true);
                }}
                onPointerCancel={() => {
                  rightRef.current = false;
                  setRightHeld(false);
                  maybeEmitContinuous(true);
                }}
                onPointerLeave={() => {
                  if (rightRef.current) {
                    rightRef.current = false;
                    setRightHeld(false);
                    maybeEmitContinuous(true);
                  }
                }}
                className={`min-h-[124px] land:min-h-0 rounded-2xl border-[3px] border-ink flex flex-col items-center justify-center gap-1 cursor-pointer transition-transform ${
                  rightHeld
                    ? 'bg-coral text-ink translate-x-1 translate-y-1 shadow-none'
                    : 'bg-cream text-ink shadow-brutal'
                }`}
              >
                <span className="text-4xl leading-none pointer-events-none">▶</span>
                <span className="font-display text-xl uppercase pointer-events-none">KANAN</span>
              </button>
            </div>
          ) : (
            <div className="flex-1 flex flex-col items-center justify-center gap-3 py-2">
              <div className="w-full bg-cream-dim border-[2.5px] border-ink rounded-full h-8 relative overflow-hidden">
                <div className="absolute left-1/2 top-0 bottom-0 w-0.5 bg-ink/40" />
                <div
                  className="absolute top-1 bottom-1 w-8 rounded-full bg-coral border-[2px] border-ink transition-all duration-75"
                  style={{
                    left: `calc(${50 + tiltSteerDisplay * 42}% - 16px)`,
                  }}
                />
              </div>
              <p className="text-xs font-extrabold text-muted text-center">
                Miringkan HP ke kiri atau kanan seperti setir!
              </p>
              <button
                type="button"
                onClick={handleRecalibrateTilt}
                className="brutal-btn bg-yellow text-ink rounded-full px-4 py-2 min-h-[48px] text-sm cursor-pointer"
              >
                🎯 Kalibrasi Tengah
              </button>
            </div>
          )}
        </section>

        {/* CENTER TELEMETRY POD */}
        <section className="sm:col-span-3 land:col-span-3 bg-white border-[3px] border-ink rounded-2xl shadow-brutal p-3 land:p-2 flex flex-col items-center justify-between text-center gap-2 land:gap-1 min-h-0">
          <div
            className={`w-full rounded-full border-[2px] border-ink px-2.5 py-1 text-[11px] font-black uppercase ${
              hud.finished
                ? 'bg-mint text-ink'
                : hud.respawning
                  ? 'bg-coral text-ink animate-pulse'
                  : hud.offRoad
                    ? 'bg-yellow text-ink'
                    : 'bg-sky text-ink'
            }`}
          >
            {hud.finished
              ? `🏁 FINISH #${hud.position}!`
              : hud.dnf
                ? '⏱️ WAKTU HABIS (DNF)'
                : hud.respawning
                  ? '🔄 RESPAWN 1,5d...'
                  : hud.offRoad
                    ? '🌿 DI RUMPUT (LAMBAT)'
                    : hud.phase === 'grace'
                      ? `⏳ SISA ${hud.graceLeftSec}d!`
                      : '👀 MATA KE TV!'}
          </div>

          <div className="my-auto">
            <div className="font-display text-5xl land:text-4xl text-coral-dark leading-none">
              {hud.speedKmh}
            </div>
            <div className="font-display text-sm land:text-xs text-ink uppercase">KM/H</div>
          </div>

          {/* Chunky RPM Rev Bar */}
          <div className="w-full bg-cream-dim border-[2px] border-ink rounded-full h-4 p-0.5 flex gap-1">
            {Array.from({ length: 6 }, (_, i) => {
              const lit = i < rpmSegments;
              const segColor =
                i < 2 ? 'bg-sky' : i < 4 ? 'bg-yellow' : 'bg-coral';
              return (
                <div
                  key={i}
                  className={`flex-1 rounded-full ${lit ? segColor : 'bg-cream opacity-40'}`}
                />
              );
            })}
          </div>

          <div className="text-[11px] font-extrabold text-muted leading-tight">
            {hud.gapText}
          </div>
        </section>

        {/* RIGHT CLUSTER: Circular NITRO Gauge + REM/DRIFT Bar */}
        <section className="sm:col-span-4 land:col-span-4 bg-white border-[3px] border-ink rounded-2xl shadow-brutal p-3 land:p-2 flex flex-col justify-between gap-2.5 land:gap-1.5 min-h-0">
          <div className="flex items-center justify-between shrink-0">
            <span className="bg-cream-dim border border-ink rounded-full px-2 py-0.5 text-[10px] font-black text-ink">
              Jempol Kanan
            </span>
            <span className="font-display text-base land:text-sm text-ink uppercase">⚡ AKSI</span>
          </div>

          {/* Giant Circular Nitro Button with Radial SVG Gauge */}
          <div className="relative flex items-center justify-center flex-1 min-h-0">
            <svg className="w-32 h-32 land:w-24 land:h-24 land-xs:w-20 land-xs:h-20 -rotate-90 pointer-events-none" viewBox="0 0 120 120">
              <circle cx="60" cy="60" r="52" fill="none" stroke="#EEE8D7" strokeWidth="11" />
              <circle
                cx="60"
                cy="60"
                r="52"
                fill="none"
                stroke={hud.nitroActive ? '#4CC9F0' : hud.nitroPct >= 20 ? '#FF6B4A' : '#8D716A'}
                strokeWidth="11"
                strokeLinecap="round"
                strokeDasharray={nitroCircumference}
                strokeDashoffset={nitroOffset}
              />
            </svg>

            <button
              type="button"
              aria-label="Tahan untuk Nitro"
              onPointerDown={(e) => {
                e.preventDefault();
                setNitroState(true);
              }}
              onPointerUp={() => setNitroState(false)}
              onPointerCancel={() => setNitroState(false)}
              onPointerLeave={() => setNitroState(false)}
              className={`absolute w-24 h-24 land:w-[74px] land:h-[74px] land-xs:w-[64px] land-xs:h-[64px] rounded-full border-[3px] border-ink flex flex-col items-center justify-center cursor-pointer transition-transform ${
                nitroHeld || hud.nitroActive
                  ? 'bg-sky text-ink translate-x-0.5 translate-y-0.5 shadow-none'
                  : hud.nitroPct >= 20
                    ? 'bg-coral text-ink shadow-brutal'
                    : 'bg-cream-high text-muted shadow-brutal-xs opacity-70'
              }`}
            >
              <span className="text-2xl leading-none pointer-events-none">⚡</span>
              <span className="font-display text-base uppercase leading-none mt-0.5 pointer-events-none">
                NITRO!
              </span>
              <span className="text-[10px] font-black mt-0.5 pointer-events-none">
                {hud.nitroPct}%
              </span>
            </button>
          </div>

          {/* Brake / Drift Bar */}
          <button
            type="button"
            aria-label="Tahan untuk Rem dan Drift"
            onPointerDown={(e) => {
              e.preventDefault();
              setBrakeState(true);
            }}
            onPointerUp={() => setBrakeState(false)}
            onPointerCancel={() => setBrakeState(false)}
            onPointerLeave={() => setBrakeState(false)}
            className={`w-full min-h-[54px] land:min-h-[42px] land-xs:min-h-[38px] rounded-2xl border-[3px] border-ink font-display text-lg land:text-sm uppercase flex items-center justify-center gap-2 cursor-pointer transition-transform shrink-0 ${
              brakeHeld
                ? 'bg-coral text-ink translate-x-0.5 translate-y-0.5 shadow-none'
                : 'bg-yellow text-ink shadow-brutal-sm'
            }`}
          >
            🛑 REM / DRIFT
          </button>
        </section>
      </main>
    </div>
  );
}
