import { useCallback, useEffect, useRef, useState } from 'react';
import nipplejs from 'nipplejs';
import type { PlayerInputData, PlayerPublic } from '@ramean/shared';
import { BlobAvatar } from '../components/BlobAvatar';
import { SettingsToggles } from '../components/TopBar';
import { playSfx, triggerHaptic, unlockAudio } from '../lib/audio';
import type { ArenaHudState } from './JoystickController';

interface DualButtonControllerProps {
  roomCode: string;
  player: PlayerPublic;
  hud: ArenaHudState;
  pingMs: number | null;
  onInput: (data: PlayerInputData) => void;
}

const STICK_MIN_INTERVAL_MS = 34; // <= 30 msgs/sec
const STICK_HEARTBEAT_MS = 100; // 100ms heartbeat
const STICK_EPSILON = 0.02;

function parseHeldEvent(raw: string | null): { icon: string; label: string } {
  if (!raw || !raw.trim()) {
    return { icon: '✋', label: 'Kosong' };
  }
  const trimmed = raw.trim();
  const spaceIdx = trimmed.indexOf(' ');
  if (spaceIdx > 0 && spaceIdx <= 6) {
    return {
      icon: trimmed.slice(0, spaceIdx),
      label: trimmed.slice(spaceIdx + 1).trim() || 'Kosong',
    };
  }
  return { icon: '🍳', label: trimmed };
}

function formatKitchenTimer(seconds: number): string {
  const s = Math.max(0, Math.ceil(seconds));
  const mins = Math.floor(s / 60);
  const rem = s % 60;
  return `${mins}:${String(rem).padStart(2, '0')}`;
}

export function DualButtonController({
  roomCode,
  player,
  hud,
  pingMs,
  onInput,
}: DualButtonControllerProps) {
  const zoneRef = useRef<HTMLDivElement | null>(null);
  const onInputRef = useRef(onInput);
  onInputRef.current = onInput;

  const stickTargetRef = useRef({ x: 0, y: 0, angle: 0, force: 0 });
  const lastStickSentRef = useRef({ at: 0, x: 0, y: 0 });
  const actionHeldRef = useRef(false);

  const [actionHeld, setActionHeld] = useState(false);
  const [aPressedFlash, setAPressedFlash] = useState(false);

  const controlsEnabled = hud.phase === 'playing' && hud.alive;
  const controlsEnabledRef = useRef(controlsEnabled);
  controlsEnabledRef.current = controlsEnabled;

  const held = parseHeldEvent(hud.lastEvent);
  const stars = Math.max(0, Math.min(3, hud.rank ?? 0));
  const teamScore = hud.coins ?? 0;

  const setActionHoldState = useCallback((pressed: boolean) => {
    if (actionHeldRef.current === pressed) return;
    actionHeldRef.current = pressed;
    setActionHeld(pressed);
    onInputRef.current({
      type: 'button',
      buttonId: 'b',
      pressed,
    });
  }, []);

  // Release hold-to-work cleanly if controls disable or component unmounts
  useEffect(() => {
    if (!controlsEnabled && actionHeldRef.current) {
      setActionHoldState(false);
    }
  }, [controlsEnabled, setActionHoldState]);

  useEffect(() => {
    return () => {
      if (actionHeldRef.current) {
        onInputRef.current({ type: 'button', buttonId: 'b', pressed: false });
        actionHeldRef.current = false;
      }
    };
  }, []);

  // 30 Hz throttled joystick emitter (only on change + 100ms heartbeat)
  useEffect(() => {
    const id = window.setInterval(() => {
      if (!controlsEnabledRef.current) return;
      const now = performance.now();
      const target = stickTargetRef.current;
      const last = lastStickSentRef.current;
      const elapsed = now - last.at;
      if (elapsed < STICK_MIN_INTERVAL_MS) return;

      const changed =
        Math.abs(target.x - last.x) >= STICK_EPSILON ||
        Math.abs(target.y - last.y) >= STICK_EPSILON;
      if (!changed && elapsed < STICK_HEARTBEAT_MS) return;

      lastStickSentRef.current = { at: now, x: target.x, y: target.y };
      onInputRef.current({
        type: 'joystick',
        x: target.x,
        y: target.y,
        angle: target.angle,
        force: target.force,
      });
    }, STICK_MIN_INTERVAL_MS);
    return () => window.clearInterval(id);
  }, []);

  // nipplejs virtual joystick on left thumb zone
  useEffect(() => {
    const zone = zoneRef.current;
    if (!zone) return;

    const manager = nipplejs.create({
      zone,
      mode: 'static',
      position: { left: '50%', top: '50%' },
      color: player.color || '#FF6B4A',
      size: 132,
      restOpacity: 0.95,
      dynamicPage: true,
    });

    manager.on('move', (_evt, data) => {
      if (!controlsEnabledRef.current) return;
      const rad = data.angle?.radian ?? 0;
      const force = Math.min(data.force ?? 0, 1);
      stickTargetRef.current = {
        x: Number((Math.cos(rad) * force).toFixed(3)),
        y: Number((-Math.sin(rad) * force).toFixed(3)),
        angle: Number(rad.toFixed(3)),
        force: Number(force.toFixed(3)),
      };
    });

    manager.on('end', () => {
      stickTargetRef.current = { x: 0, y: 0, angle: 0, force: 0 };
      lastStickSentRef.current = { at: performance.now(), x: 0, y: 0 };
      onInputRef.current({
        type: 'joystick',
        x: 0,
        y: 0,
        angle: 0,
        force: 0,
      });
    });

    return () => {
      manager.destroy();
    };
  }, [player.color]);

  const triggerPrimaryA = useCallback(() => {
    unlockAudio();
    playSfx('pop');
    triggerHaptic(22);
    setAPressedFlash(true);
    window.setTimeout(() => setAPressedFlash(false), 120);
    onInputRef.current({
      type: 'button',
      buttonId: 'a',
      pressed: true,
    });
  }, []);

  // Desktop keyboard fallback (WASD / Arrows + Space/E for A + Shift/F hold for B)
  useEffect(() => {
    const keys = new Set<string>();
    const emitKeyboardVector = () => {
      if (!controlsEnabledRef.current) return;
      let x = 0;
      let y = 0;
      if (keys.has('ArrowLeft') || keys.has('KeyA')) x -= 1;
      if (keys.has('ArrowRight') || keys.has('KeyD')) x += 1;
      if (keys.has('ArrowUp') || keys.has('KeyW')) y -= 1;
      if (keys.has('ArrowDown') || keys.has('KeyS')) y += 1;
      const mag = Math.hypot(x, y);
      if (mag > 0) {
        x /= mag;
        y /= mag;
      }
      stickTargetRef.current = {
        x: Number(x.toFixed(3)),
        y: Number(y.toFixed(3)),
        angle: mag > 0 ? Math.atan2(-y, x) : 0,
        force: mag > 0 ? 1 : 0,
      };
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.repeat) return;
      if (e.code === 'Space' || e.code === 'KeyE') {
        e.preventDefault();
        triggerPrimaryA();
        return;
      }
      if ((e.code === 'ShiftLeft' || e.code === 'ShiftRight' || e.code === 'KeyF') && controlsEnabledRef.current) {
        e.preventDefault();
        setActionHoldState(true);
        return;
      }
      if (
        ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'KeyW', 'KeyA', 'KeyS', 'KeyD'].includes(
          e.code,
        )
      ) {
        e.preventDefault();
        keys.add(e.code);
        emitKeyboardVector();
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'ShiftLeft' || e.code === 'ShiftRight' || e.code === 'KeyF') {
        setActionHoldState(false);
        return;
      }
      if (keys.delete(e.code)) {
        emitKeyboardVector();
      }
    };

    const onBlur = () => {
      keys.clear();
      setActionHoldState(false);
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
    };
  }, [triggerPrimaryA, setActionHoldState]);

  const connectionColor =
    pingMs === null ? 'bg-yellow' : pingMs < 180 ? 'bg-mint' : pingMs < 400 ? 'bg-yellow' : 'bg-coral';

  return (
    <div className="controller-lock flex flex-col pt-safe pb-safe pl-safe pr-safe bg-[#FFF8EB] select-none touch-none">
      {/* Compact Top Bar: Player Color/Avatar, Held Item, Team Score + Connection Dot */}
      <header className="px-3.5 pt-3 pb-2 flex items-center justify-between gap-2 shrink-0">
        {/* Player + Held Item */}
        <div className="flex items-center gap-2 bg-white border-[2.5px] border-ink rounded-full px-2.5 py-1 shadow-brutal-xs min-w-0">
          <div
            className="w-8 h-8 rounded-full border-[2px] border-ink flex items-center justify-center shrink-0"
            style={{ backgroundColor: player.color }}
          >
            <BlobAvatar avatar={player.avatar} size={25} />
          </div>
          <div className="min-w-0">
            <div className="font-extrabold text-xs leading-none truncate text-ink">
              {player.name}
            </div>
            <div className="text-[11px] font-black text-coral leading-tight truncate">
              {held.icon} {held.label}
            </div>
          </div>
        </div>

        {/* Center Held-Item Pill on wider phones */}
        <div className="hidden sm:flex items-center gap-1.5 bg-yellow border-[2.5px] border-ink rounded-full px-3 py-1 shadow-brutal-xs">
          <span className="text-sm" aria-hidden="true">
            {stars > 0 ? '★'.repeat(stars) + '☆'.repeat(3 - stars) : '☆☆☆'}
          </span>
          <span className="font-display text-sm text-ink">{teamScore}</span>
        </div>

        {/* Room Code + Connection Dot + Audio Toggle */}
        <div className="flex items-center gap-1.5 shrink-0">
          <span
            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white border-[2px] border-ink text-[11px] font-extrabold text-ink shadow-brutal-xs"
            title={pingMs !== null ? `Ping ${pingMs}ms` : 'Tersambung'}
          >
            <span className={`w-2.5 h-2.5 rounded-full border border-ink ${connectionColor}`} />
            <span>{pingMs !== null ? `${pingMs}ms` : roomCode}</span>
          </span>
          <SettingsToggles compact />
        </div>
      </header>

      {/* Status Banner: Countdown / Burn Warning / Held Item & Timer */}
      <div className="px-3.5 pb-2 shrink-0">
        {hud.phase === 'countdown' || hud.phase === 'waiting' ? (
          <div className="bg-yellow border-[3px] border-ink rounded-2xl p-3 shadow-brutal text-center">
            <div className="text-xs font-extrabold uppercase tracking-wider text-ink/80">
              {hud.gameName} dimulai dalam
            </div>
            <div className="font-display text-4xl text-coral leading-none my-0.5">
              {hud.phase === 'countdown' ? hud.countdownSeconds : '…'}
            </div>
            <p className="text-[11px] font-extrabold text-ink whitespace-pre-line leading-snug">
              {hud.instructions}
            </p>
          </div>
        ) : hud.isRush ? (
          <div
            role="alert"
            className="bg-[#FF3B30] text-white border-[3px] border-ink rounded-2xl px-3.5 py-2 shadow-brutal flex items-center justify-between gap-2 animate-pulse"
          >
            <div className="flex items-center gap-2 min-w-0">
              <span className="text-2xl shrink-0" aria-hidden="true">
                🔥
              </span>
              <div className="min-w-0">
                <div className="font-display text-lg leading-none">AWAS GOSONG!</div>
                <div className="text-[11px] font-extrabold opacity-95 truncate">
                  Cepat angkat panci/wajan di kompor! · Pegang: {held.icon} {held.label}
                </div>
              </div>
            </div>
            <span className="brutal-pill bg-white text-ink px-2.5 py-1 font-display text-sm shrink-0">
              ⏱ {formatKitchenTimer(hud.timeLeftSec)}
            </span>
          </div>
        ) : (
          <div className="bg-white border-[3px] border-ink rounded-2xl px-3.5 py-2 shadow-brutal-sm flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-10 h-10 rounded-xl bg-[#FFF3CD] border-[2.5px] border-ink flex items-center justify-center text-2xl shrink-0">
                {held.icon}
              </div>
              <div className="min-w-0">
                <div className="text-[10px] font-black uppercase tracking-wider text-muted leading-none">
                  Sedang Pegang
                </div>
                <div className="font-display text-lg text-ink leading-tight truncate">
                  {held.label}
                </div>
                <div className="text-[11px] font-extrabold text-muted leading-none">
                  Skor Tim {teamScore} · {'★'.repeat(stars)}
                  {'☆'.repeat(3 - stars)} · {hud.knockouts} aksi
                </div>
              </div>
            </div>
            <span
              className={`brutal-pill px-3 py-1 font-display text-base shrink-0 ${
                hud.timeLeftSec <= 25 ? 'bg-coral text-white' : 'bg-yellow text-ink'
              }`}
            >
              ⏱ {formatKitchenTimer(hud.timeLeftSec)}
            </span>
          </div>
        )}
      </div>

      {/* Main Dual-Thumb Controller Surface */}
      <main className="flex-1 flex items-center justify-around gap-3 px-3.5 pb-4 control-surface">
        {/* Left Thumb: Virtual Joystick */}
        <div
          className={`flex flex-col items-center gap-1.5 ${
            !controlsEnabled ? 'opacity-45 pointer-events-none' : ''
          }`}
        >
          <span className="brutal-pill bg-[#EADBBE] text-ink px-3 py-0.5 text-[11px] uppercase">
            🕹️ Gerak Koki
          </span>
          <div className="relative rounded-full border-[3.5px] border-ink shadow-brutal-lg bg-white flex items-center justify-center control-surface w-[158px] h-[158px] sm:w-[178px] sm:h-[178px]">
            <span
              className="absolute top-2 font-black text-xs text-muted/60 pointer-events-none"
              aria-hidden="true"
            >
              ▲
            </span>
            <span
              className="absolute bottom-2 font-black text-xs text-muted/60 pointer-events-none"
              aria-hidden="true"
            >
              ▼
            </span>
            <span
              className="absolute left-2.5 font-black text-xs text-muted/60 pointer-events-none"
              aria-hidden="true"
            >
              ◀
            </span>
            <span
              className="absolute right-2.5 font-black text-xs text-muted/60 pointer-events-none"
              aria-hidden="true"
            >
              ▶
            </span>
            <div
              ref={zoneRef}
              className="w-full h-full rounded-full relative control-surface"
              aria-label="Joystick gerak koki"
            />
          </div>
        </div>

        {/* Right Thumb: Two Large Tactile Buttons (A = AMBIL tap, B = AKSI hold) */}
        <div className="flex flex-col sm:flex-row items-center gap-3">
          {/* Button B (Coral): Hold-to-work AKSI */}
          <div
            className={`flex flex-col items-center gap-1 ${
              !controlsEnabled ? 'opacity-45 pointer-events-none' : ''
            }`}
          >
            <span
              className={`brutal-pill px-2.5 py-0.5 text-[10px] uppercase ${
                actionHeld ? 'bg-mint text-ink' : 'bg-[#FFDAD6] text-ink'
              }`}
            >
              {actionHeld ? '⚡ TAHAN AKTIF' : 'TAHAN · B'}
            </span>
            <button
              type="button"
              aria-label="Tombol B Aksi: tahan untuk memotong bahan atau mencuci piring"
              aria-pressed={actionHeld}
              onPointerDown={(e) => {
                if (!controlsEnabled) return;
                e.preventDefault();
                try {
                  e.currentTarget.setPointerCapture(e.pointerId);
                } catch {
                  // Ignore if pointer capture unavailable
                }
                unlockAudio();
                triggerHaptic(18);
                setActionHoldState(true);
              }}
              onPointerUp={(e) => {
                e.preventDefault();
                setActionHoldState(false);
              }}
              onPointerCancel={() => setActionHoldState(false)}
              onLostPointerCapture={() => setActionHoldState(false)}
              className={`control-surface w-[114px] h-[114px] sm:w-[132px] sm:h-[132px] rounded-full border-[4px] border-ink flex flex-col items-center justify-center transition-transform cursor-pointer ${
                actionHeld
                  ? 'bg-[#E54D2E] text-white translate-x-[4px] translate-y-[4px] shadow-none ring-4 ring-yellow'
                  : 'bg-coral text-white shadow-brutal-lg'
              }`}
            >
              <span className="text-3xl leading-none" aria-hidden="true">
                🔪
              </span>
              <span className="font-display text-2xl tracking-wide leading-tight mt-0.5">
                AKSI
              </span>
              <span className="text-[10px] font-black uppercase tracking-wider opacity-95">
                {actionHeld ? 'Kerja...' : 'Potong / Cuci'}
              </span>
            </button>
          </div>

          {/* Button A (Yellow): Tap AMBIL / TARUH / SAJI (also dismisses tutorial in countdown) */}
          <div className="flex flex-col items-center gap-1">
            <span className="brutal-pill bg-yellow text-ink px-2.5 py-0.5 text-[10px] uppercase">
              TAP · A
            </span>
            <button
              type="button"
              aria-label="Tombol A Ambil, Taruh, atau Sajikan"
              onPointerDown={(e) => {
                e.preventDefault();
                triggerPrimaryA();
              }}
              className={`control-surface w-[124px] h-[124px] sm:w-[140px] sm:h-[140px] rounded-full border-[4px] border-ink bg-yellow text-ink flex flex-col items-center justify-center transition-transform cursor-pointer ${
                aPressedFlash
                  ? 'translate-x-[4px] translate-y-[4px] shadow-none'
                  : 'shadow-brutal-lg active:translate-x-[4px] active:translate-y-[4px] active:shadow-none'
              }`}
            >
              <span className="text-3xl leading-none" aria-hidden="true">
                🖐️
              </span>
              <span className="font-display text-2xl tracking-wide leading-tight mt-0.5">
                AMBIL
              </span>
              <span className="text-[10px] font-black uppercase tracking-wider text-ink/85">
                Ambil · Taruh
              </span>
            </button>
          </div>
        </div>
      </main>

      {/* Bottom Eyes-Up Tip */}
      <footer className="px-3.5 pb-2.5 shrink-0">
        <div className="bg-[#EFE3CC] border-[2.5px] border-ink rounded-2xl px-3 py-1.5 text-center text-[11px] font-extrabold text-ink/80">
          👀 Lihat TV! Tap <strong>AMBIL (A)</strong> untuk angkat/saji · Tahan{' '}
          <strong>AKSI (B)</strong> untuk potong & cuci piring!
        </div>
      </footer>
    </div>
  );
}
