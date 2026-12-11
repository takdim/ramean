import { useCallback, useEffect, useRef, useState } from 'react';
import nipplejs from 'nipplejs';
import type { PlayerInputData, PlayerPublic } from '@ramean/shared';
import { BlobAvatar } from '../components/BlobAvatar';
import { SettingsToggles } from '../components/TopBar';
import { playSfx, triggerHaptic, unlockAudio } from '../lib/audio';
import type { ArenaHudState } from './JoystickController';

interface DualButtonControllerProps {
  roomCode: string;
  gameId?: string | null;
  player: PlayerPublic;
  hud: ArenaHudState;
  pingMs: number | null;
  onInput: (data: PlayerInputData) => void;
}

const STICK_MIN_INTERVAL_MS = 34; // <= 30 msgs/sec
const STICK_HEARTBEAT_MS = 100; // 100ms heartbeat
const STICK_EPSILON = 0.02;

function parseHeldEvent(raw: string | null): {
  icon: string;
  label: string;
  mode: 'chop' | 'wash' | 'throw' | 'dash' | null;
} {
  if (!raw || !raw.trim()) {
    return { icon: '✋', label: 'Kosong', mode: null };
  }
  const pipeIdx = raw.lastIndexOf('|');
  let mode: 'chop' | 'wash' | 'throw' | 'dash' | null = null;
  let cleaned = raw.trim();
  if (pipeIdx > 0) {
    const suffix = raw.slice(pipeIdx + 1).trim();
    if (suffix === 'chop' || suffix === 'wash' || suffix === 'throw' || suffix === 'dash') {
      mode = suffix;
      cleaned = raw.slice(0, pipeIdx).trim();
    }
  }
  const spaceIdx = cleaned.indexOf(' ');
  if (spaceIdx > 0 && spaceIdx <= 6) {
    return {
      icon: cleaned.slice(0, spaceIdx),
      label: cleaned.slice(spaceIdx + 1).trim() || 'Kosong',
      mode,
    };
  }
  return { icon: '🍳', label: cleaned, mode };
}

function formatKitchenTimer(seconds: number): string {
  const s = Math.max(0, Math.ceil(seconds));
  const mins = Math.floor(s / 60);
  const rem = s % 60;
  return `${mins}:${String(rem).padStart(2, '0')}`;
}

function parseMalingEvent(raw: string | null): {
  icon: string;
  label: string;
  primary: 'pickup' | 'hide' | 'unhide' | 'switch' | 'roll';
  secondary: 'shove' | 'boost' | 'can' | 'aiming' | 'cooldown';
} {
  if (!raw || !raw.trim()) {
    return { icon: '🕵️', label: 'Tas Kosong', primary: 'roll', secondary: 'can' };
  }
  const parts = raw.split('|');
  const head = (parts[0] ?? '🕵️ Tas Kosong').trim();
  const primaryRaw = (parts[1] ?? 'roll').trim();
  const secondaryRaw = (parts[2] ?? 'can').trim();
  const primary =
    primaryRaw === 'pickup' ||
    primaryRaw === 'hide' ||
    primaryRaw === 'unhide' ||
    primaryRaw === 'switch' ||
    primaryRaw === 'roll'
      ? primaryRaw
      : 'roll';
  const secondary =
    secondaryRaw === 'shove' ||
    secondaryRaw === 'boost' ||
    secondaryRaw === 'can' ||
    secondaryRaw === 'aiming' ||
    secondaryRaw === 'cooldown'
      ? secondaryRaw
      : 'can';
  const spaceIdx = head.indexOf(' ');
  if (spaceIdx > 0 && spaceIdx <= 6) {
    return {
      icon: head.slice(0, spaceIdx),
      label: head.slice(spaceIdx + 1).trim() || 'Tas Kosong',
      primary,
      secondary,
    };
  }
  return { icon: '🕵️', label: head, primary, secondary };
}

function parseArungEvent(raw: string | null): {
  icon: string;
  label: string;
  primary: 'paddle' | 'brake' | 'pull' | 'swim';
  secondary: 'ring' | 'aiming' | 'bail' | 'whack' | 'hop' | 'swim';
  side: 'left' | 'right';
  waterPct: number;
} {
  if (!raw || !raw.trim()) {
    return {
      icon: '🚣',
      label: 'Siap Dayung',
      primary: 'paddle',
      secondary: 'hop',
      side: 'left',
      waterPct: 0,
    };
  }
  const parts = raw.split('|');
  const head = (parts[0] ?? '🚣 Siap Dayung').trim();
  const primaryRaw = (parts[1] ?? 'paddle').trim();
  const secondaryRaw = (parts[2] ?? 'hop').trim();
  const sideRaw = (parts[3] ?? 'left').trim();
  const waterPct = Math.max(0, Math.min(100, Number(parts[4] ?? 0) || 0));

  const primary =
    primaryRaw === 'paddle' ||
    primaryRaw === 'brake' ||
    primaryRaw === 'pull' ||
    primaryRaw === 'swim'
      ? primaryRaw
      : 'paddle';
  const secondary =
    secondaryRaw === 'ring' ||
    secondaryRaw === 'aiming' ||
    secondaryRaw === 'bail' ||
    secondaryRaw === 'whack' ||
    secondaryRaw === 'hop' ||
    secondaryRaw === 'swim'
      ? secondaryRaw
      : 'hop';
  const side = sideRaw === 'right' ? 'right' : 'left';
  const spaceIdx = head.indexOf(' ');
  if (spaceIdx > 0 && spaceIdx <= 6) {
    return {
      icon: head.slice(0, spaceIdx),
      label: head.slice(spaceIdx + 1).trim() || 'Siap Dayung',
      primary,
      secondary,
      side,
      waterPct,
    };
  }
  return { icon: '🚣', label: head, primary, secondary, side, waterPct };
}

export function DualButtonController({
  roomCode,
  gameId = null,
  player,
  hud,
  pingMs,
  onInput,
}: DualButtonControllerProps) {
  const isTaliJodoh = gameId === 'tali-jodoh';
  const isMalingKosan = gameId === 'maling-kosan';
  const isArungJeram = gameId === 'arung-jeram';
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

  const maling = isMalingKosan ? parseMalingEvent(hud.lastEvent) : null;
  const arung = isArungJeram ? parseArungEvent(hud.lastEvent) : null;
  const held = isMalingKosan
    ? { icon: maling!.icon, label: maling!.label, mode: null }
    : isArungJeram
      ? { icon: arung!.icon, label: arung!.label, mode: null }
      : parseHeldEvent(hud.lastEvent);
  const dapurBMode = !isTaliJodoh && !isMalingKosan && !isArungJeram ? held.mode : null;
  const malingPrimary = maling?.primary ?? 'roll';
  const malingSecondary = maling?.secondary ?? 'can';
  const arungPrimary = arung?.primary ?? 'paddle';
  const arungSecondary = arung?.secondary ?? 'hop';
  const arungSide = arung?.side ?? 'left';
  const arungWaterPct = arung?.waterPct ?? 0;
  const malingCanCdSec = Math.ceil((hud.pushCooldownMs ?? 0) / 1000);
  const taliSlingshotReady = isTaliJodoh && Boolean(hud.lastEvent?.includes('KETEPEL SIAP'));
  const taliVaultReady = isTaliJodoh && Boolean(hud.lastEvent?.includes('LOMPAT GENDONG'));
  const taliRescueReady = isTaliJodoh && hud.isRush && !hud.stunned;
  const taliHoistMode = isTaliJodoh && actionHeld;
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
    <div
      className={`controller-lock flex flex-col pt-safe pb-safe pl-safe pr-safe select-none touch-none ${
        isTaliJodoh
          ? 'bg-[#FFF3F7]'
          : isMalingKosan
            ? 'bg-[#F3EEFF]'
            : isArungJeram
              ? 'bg-[#E6F9FF]'
              : 'bg-[#FFF8EB]'
      }`}
    >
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
            {isMalingKosan
              ? `#${hud.rank ?? 1}`
              : stars > 0
                ? '★'.repeat(stars) + '☆'.repeat(3 - stars)
                : '☆☆☆'}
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
        ) : hud.isRush || (isMalingKosan && !hud.alive) ? (
          <div
            role="alert"
            className="bg-[#FF3B30] text-white border-[3px] border-ink rounded-2xl px-3.5 py-2 shadow-brutal flex items-center justify-between gap-2 animate-pulse"
          >
            <div className="flex items-center gap-2 min-w-0">
              <span className="text-2xl shrink-0" aria-hidden="true">
                {isTaliJodoh
                  ? '🆘'
                  : isMalingKosan
                    ? !hud.alive
                      ? '⛓️'
                      : '🚨'
                    : isArungJeram
                      ? hud.stunned
                        ? '🏊'
                        : arungSecondary === 'ring' || arungSecondary === 'aiming'
                          ? '🛟'
                          : '🪣'
                      : '🔥'}
              </span>
              <div className="min-w-0">
                <div className="font-display text-lg leading-none">
                  {isTaliJodoh
                    ? hud.stunned
                      ? 'KAMU BERGANTUNG!'
                      : 'PASANGAN BERGANTUNG!'
                    : isMalingKosan
                      ? !hud.alive
                        ? 'TERCIDUK SATPAM!'
                        : 'KETAHUAN! KEJAR!'
                      : isArungJeram
                        ? hud.stunned
                          ? 'KAMU NYEBUR KE SUNGAI!'
                          : arungSecondary === 'ring' || arungSecondary === 'aiming'
                            ? 'TEMAN NYEBUR!'
                            : `PERAHU PENUH AIR (${arungWaterPct}%)!`
                        : 'AWAS GOSONG!'}
                </div>
                <div className="text-[11px] font-extrabold opacity-95 truncate">
                  {isTaliJodoh
                    ? hud.stunned
                      ? 'Minta pasanganmu segera tap 🧲 TARIK!'
                      : 'Cepat tap tombol 🧲 TARIK! sebelum jatuh!'
                    : isMalingKosan
                      ? !hud.alive
                        ? 'Tunggu sebentar, siap balas dendam di gerbang!'
                        : 'Cepat lari ke Mobil Hijau atau sembunyi di 📦 Kardus!'
                      : isArungJeram
                        ? hud.stunned
                          ? 'Arahkan joystick ke perahu & tap A buat RENANG CEPAT!'
                          : arungSecondary === 'ring' || arungSecondary === 'aiming'
                            ? 'Tahan & lepas B buat lempar 🛟 PELAMPUNG 3D!'
                            : 'Cepat tap B buat 🪣 TIMBA AIR sebelum perahu terbalik!'
                        : `Cepat angkat panci/wajan di kompor! · Pegang: ${held.icon} ${held.label}`}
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
              <div
                className={`w-10 h-10 rounded-xl border-[2.5px] border-ink flex items-center justify-center text-2xl shrink-0 ${
                  isTaliJodoh
                    ? 'bg-[#FFE4EC]'
                    : isMalingKosan
                      ? 'bg-[#E5D4FF]'
                      : isArungJeram
                        ? 'bg-[#CAF0F8]'
                        : 'bg-[#FFF3CD]'
                }`}
              >
                {held.icon}
              </div>
              <div className="min-w-0">
                <div className="text-[10px] font-black uppercase tracking-wider text-muted leading-none">
                  {isTaliJodoh
                    ? 'Status Tali Jodoh'
                    : isMalingKosan
                      ? 'Status Tas Maling'
                      : isArungJeram
                        ? `Posisi Perahu · Progres ${hud.arenaScalePct}%`
                        : 'Sedang Pegang'}
                </div>
                <div className="font-display text-lg text-ink leading-tight truncate">
                  {held.label}
                </div>
                <div className="text-[11px] font-extrabold text-muted leading-none">
                  {isMalingKosan ? (
                    <>
                      Skor {teamScore} · Peringkat #{hud.rank ?? 1} · {hud.knockouts} setor
                    </>
                  ) : isArungJeram ? (
                    <>
                      Skor {teamScore} · {'★'.repeat(stars)}
                      {'☆'.repeat(3 - stars)} · {hud.knockouts} aksi hero
                    </>
                  ) : (
                    <>
                      Skor Tim {teamScore} · {'★'.repeat(stars)}
                      {'☆'.repeat(3 - stars)} · {hud.knockouts}{' '}
                      {isTaliJodoh ? 'selamat' : 'aksi'}
                    </>
                  )}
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
          <span
            className={`brutal-pill text-ink px-3 py-0.5 text-[11px] uppercase ${
              isTaliJodoh
                ? 'bg-[#FFD6E7]'
                : isMalingKosan
                  ? 'bg-[#DCC7FF]'
                  : isArungJeram
                    ? 'bg-[#90E0EF]'
                    : 'bg-[#EADBBE]'
            }`}
          >
            {isTaliJodoh
              ? '🕹️ Gerak 3D'
              : isMalingKosan
                ? '🕵️ Endap / Lari 3D'
                : isArungJeram
                  ? '⚖️ Imbang / Bidik 3D'
                  : '🕹️ Gerak Koki'}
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
                actionHeld ||
                dapurBMode === 'throw' ||
                (isMalingKosan && malingSecondary === 'aiming') ||
                (isArungJeram && (arungSecondary === 'aiming' || arungSecondary === 'ring'))
                  ? 'bg-mint text-ink'
                  : (isMalingKosan && malingSecondary === 'shove') ||
                      (isArungJeram && (arungSecondary === 'bail' || arungSecondary === 'whack'))
                    ? 'bg-coral text-white'
                    : isArungJeram
                      ? 'bg-[#90E0EF] text-ink'
                      : 'bg-[#FFDAD6] text-ink'
              }`}
            >
              {actionHeld
                ? isTaliJodoh
                  ? '⚓ JANGKAR AKTIF'
                  : isMalingKosan
                    ? '🎯 LEPAS · LEMPAR!'
                    : isArungJeram
                      ? arungSecondary === 'aiming' || arungSecondary === 'ring'
                        ? '🛟 LEPAS · LEMPAR!'
                        : '🌊 AKSI AKTIF'
                      : '⚡ TAHAN AKTIF'
                : isMalingKosan
                  ? malingSecondary === 'shove'
                    ? 'TAP · KHIANAT!'
                    : malingSecondary === 'boost'
                      ? 'TAP · BANTU!'
                      : malingSecondary === 'can'
                        ? 'TAHAN · BIDIK 3D'
                        : `SIAP ${malingCanCdSec}D`
                  : isArungJeram
                    ? arungSecondary === 'ring'
                      ? 'TAHAN · PELAMPUNG!'
                      : arungSecondary === 'bail'
                        ? 'TAP · KURAS AIR!'
                        : arungSecondary === 'whack'
                          ? 'TAP · USIR!'
                          : arungSecondary === 'swim'
                            ? 'TAP · RENANG!'
                            : 'TAP · LOMPAT 3D'
                    : dapurBMode === 'throw'
                      ? 'TAP · LEMPAR 3D'
                      : dapurBMode === 'dash'
                        ? 'TAP · DASH'
                        : 'TAHAN · B'}
            </span>
            <button
              type="button"
              aria-label={
                isTaliJodoh
                  ? 'Tombol B Jangkar: tahan untuk menahan posisi dari angin dan tarikan tali'
                  : isMalingKosan
                    ? 'Tombol B Sabotase: tap dekat teman untuk dorong khianat, atau tahan & lepas untuk lempar kaleng umpan'
                    : isArungJeram
                      ? 'Tombol B Aksi Sungai: lompat ombak 3D, timba air, pukul buaya, atau tahan & lepas untuk lempar pelampung 3D'
                      : 'Tombol B Aksi: tahan untuk potong/cuci, tap saat pegang bahan untuk lempar 3D, atau tap untuk dash'
              }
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
                  ? isMalingKosan || isArungJeram
                    ? 'bg-mint text-ink translate-x-[4px] translate-y-[4px] shadow-none ring-4 ring-yellow'
                    : 'bg-[#E54D2E] text-white translate-x-[4px] translate-y-[4px] shadow-none ring-4 ring-yellow'
                  : isTaliJodoh
                    ? 'bg-[#FF80AB] text-ink shadow-brutal-lg'
                    : isMalingKosan
                      ? malingSecondary === 'shove'
                        ? 'bg-coral text-white shadow-brutal-lg ring-4 ring-yellow animate-pulse'
                        : malingSecondary === 'boost'
                          ? 'bg-mint text-ink shadow-brutal-lg ring-4 ring-yellow'
                          : malingSecondary === 'can'
                            ? 'bg-[#C77DFF] text-ink shadow-brutal-lg'
                            : 'bg-[#D8D3E6] text-ink/70 shadow-brutal-sm'
                      : isArungJeram
                        ? arungSecondary === 'ring' || arungSecondary === 'aiming'
                          ? 'bg-mint text-ink shadow-brutal-lg ring-4 ring-yellow animate-pulse'
                          : arungSecondary === 'bail'
                            ? 'bg-coral text-white shadow-brutal-lg ring-4 ring-yellow animate-pulse'
                            : arungSecondary === 'whack'
                              ? 'bg-[#FF9F1C] text-ink shadow-brutal-lg ring-4 ring-yellow'
                              : 'bg-[#48CAE4] text-ink shadow-brutal-lg'
                        : dapurBMode === 'throw'
                          ? 'bg-mint text-ink shadow-brutal-lg ring-4 ring-yellow'
                          : dapurBMode === 'wash'
                            ? 'bg-[#4CC9F0] text-ink shadow-brutal-lg'
                            : 'bg-coral text-white shadow-brutal-lg'
              }`}
            >
              <span className="text-3xl leading-none" aria-hidden="true">
                {isTaliJodoh
                  ? '⚓'
                  : isMalingKosan
                    ? actionHeld
                      ? '🎯'
                      : malingSecondary === 'shove'
                        ? '💥'
                        : malingSecondary === 'boost'
                          ? '🤝'
                          : malingSecondary === 'can'
                            ? '🥫'
                            : '⏳'
                    : isArungJeram
                      ? arungSecondary === 'ring' || arungSecondary === 'aiming'
                        ? '🛟'
                        : arungSecondary === 'bail'
                          ? '🪣'
                          : arungSecondary === 'whack'
                            ? '💥'
                            : arungSecondary === 'swim'
                              ? '🏊'
                              : '🌊'
                      : dapurBMode === 'throw'
                        ? '🎯'
                        : dapurBMode === 'wash'
                          ? '🫧'
                          : dapurBMode === 'dash'
                            ? '💨'
                            : '🔪'}
              </span>
              <span
                className={`font-display tracking-wide leading-tight mt-0.5 ${
                  isTaliJodoh || isMalingKosan || isArungJeram || dapurBMode === 'throw'
                    ? 'text-xl'
                    : 'text-2xl'
                }`}
              >
                {isTaliJodoh
                  ? 'JANGKAR'
                  : isMalingKosan
                    ? actionHeld
                      ? 'LEMPAR!'
                      : malingSecondary === 'shove'
                        ? 'DORONG!'
                        : malingSecondary === 'boost'
                          ? 'BOOST!'
                          : malingSecondary === 'can'
                            ? 'KALENG!'
                            : `${malingCanCdSec}D`
                    : isArungJeram
                      ? actionHeld && (arungSecondary === 'aiming' || arungSecondary === 'ring')
                        ? 'LEMPAR!'
                        : arungSecondary === 'ring'
                          ? 'PELAMPUNG!'
                          : arungSecondary === 'bail'
                            ? 'TIMBA!'
                            : arungSecondary === 'whack'
                              ? 'PUKUL!'
                              : arungSecondary === 'swim'
                                ? 'RENANG!'
                                : 'LOMPAT!'
                      : dapurBMode === 'throw'
                        ? 'LEMPAR!'
                        : dapurBMode === 'wash'
                          ? 'CUCI!'
                          : dapurBMode === 'chop'
                            ? 'POTONG!'
                            : dapurBMode === 'dash'
                              ? 'DASH!'
                              : 'AKSI'}
              </span>
              <span className="text-[10px] font-black uppercase tracking-wider opacity-95">
                {isTaliJodoh
                  ? actionHeld
                    ? 'Kuat Menahan!'
                    : 'Tahan Posisi'
                  : isMalingKosan
                    ? actionHeld
                      ? 'Lepas!'
                      : malingSecondary === 'shove'
                        ? 'Khianat!'
                        : malingSecondary === 'boost'
                          ? 'Bantu!'
                          : malingSecondary === 'can'
                            ? 'Pancing'
                            : 'Isi Ulang'
                    : isArungJeram
                      ? arungSecondary === 'ring' || arungSecondary === 'aiming'
                        ? actionHeld
                          ? 'Lepas 3D!'
                          : 'Tolong Teman'
                        : arungSecondary === 'bail'
                          ? 'Kuras Air'
                          : arungSecondary === 'whack'
                            ? 'Usir Buaya!'
                            : arungSecondary === 'swim'
                              ? 'Kejar Perahu'
                              : 'Ombak 3D'
                      : actionHeld
                        ? 'Kerja...'
                        : dapurBMode === 'throw'
                          ? 'Oper / Dunk 3D'
                          : dapurBMode === 'wash'
                            ? 'Tahan Cuci'
                            : dapurBMode === 'chop'
                              ? 'Tahan Potong'
                              : dapurBMode === 'dash'
                                ? 'Lari / Usir Kucing'
                                : 'Potong · Lempar'}
              </span>
            </button>
          </div>

          {/* Button A (Yellow): Tap AMBIL / TARIK / DAYUNG */}
          <div className="flex flex-col items-center gap-1">
            <span className="brutal-pill bg-yellow text-ink px-2.5 py-0.5 text-[10px] uppercase">
              TAP · A
            </span>
            <button
              type="button"
              aria-label={
                isTaliJodoh
                  ? 'Tombol A Lompat 3D, Lompat Gendong, Ketepel Cinta, atau Tarik pasangan'
                  : isMalingKosan
                    ? 'Tombol A Ambil jarahan, Sembunyi di kardus, tekan Saklar, atau Guling'
                    : isArungJeram
                      ? 'Tombol A Dayung perahu, Rem arus, Renang saat nyebur, atau Tarik teman naik'
                      : 'Tombol A Ambil, Taruh, atau Sajikan'
              }
              onPointerDown={(e) => {
                e.preventDefault();
                triggerPrimaryA();
              }}
              className={`control-surface w-[124px] h-[124px] sm:w-[140px] sm:h-[140px] rounded-full border-[4px] border-ink text-ink flex flex-col items-center justify-center transition-transform cursor-pointer ${
                taliSlingshotReady ||
                taliVaultReady ||
                (isMalingKosan && (malingPrimary === 'pickup' || malingPrimary === 'switch')) ||
                (isArungJeram && arungPrimary === 'pull')
                  ? 'bg-mint ring-4 ring-yellow animate-pulse'
                  : taliRescueReady || (isArungJeram && arungPrimary === 'swim')
                    ? 'bg-coral text-white ring-4 ring-yellow animate-pulse'
                    : (isMalingKosan && (malingPrimary === 'hide' || malingPrimary === 'unhide')) ||
                        (isArungJeram && arungPrimary === 'brake')
                      ? 'bg-[#4CC9F0]'
                      : 'bg-yellow'
              } ${
                aPressedFlash
                  ? 'translate-x-[4px] translate-y-[4px] shadow-none'
                  : 'shadow-brutal-lg active:translate-x-[4px] active:translate-y-[4px] active:shadow-none'
              }`}
            >
              <span className="text-3xl leading-none" aria-hidden="true">
                {isTaliJodoh
                  ? taliSlingshotReady
                    ? '🚀'
                    : taliRescueReady || taliHoistMode
                      ? '🧲'
                      : taliVaultReady
                        ? '⬆️'
                        : '🦘'
                  : isMalingKosan
                    ? malingPrimary === 'pickup'
                      ? '🎒'
                      : malingPrimary === 'switch'
                        ? '⚡'
                        : malingPrimary === 'hide'
                          ? '📦'
                          : malingPrimary === 'unhide'
                            ? '👀'
                            : '💨'
                    : isArungJeram
                      ? arungPrimary === 'pull'
                        ? '🛟'
                        : arungPrimary === 'swim'
                          ? '🏊'
                          : arungPrimary === 'brake'
                            ? '🛑'
                            : '🚣'
                      : '🖐️'}
              </span>
              <span className="font-display text-2xl tracking-wide leading-tight mt-0.5">
                {isTaliJodoh
                  ? taliSlingshotReady
                    ? 'LONTAR!'
                    : taliRescueReady || taliHoistMode
                      ? 'TARIK!'
                      : taliVaultReady
                        ? 'GENDONG!'
                        : 'LOMPAT!'
                  : isMalingKosan
                    ? malingPrimary === 'pickup'
                      ? 'AMBIL!'
                      : malingPrimary === 'switch'
                        ? 'SAKLAR!'
                        : malingPrimary === 'hide'
                          ? 'NGUMPET!'
                          : malingPrimary === 'unhide'
                            ? 'KELUAR!'
                            : 'GULING!'
                    : isArungJeram
                      ? arungPrimary === 'pull'
                        ? 'TARIK!'
                        : arungPrimary === 'swim'
                          ? 'RENANG!'
                          : arungPrimary === 'brake'
                            ? 'REM!'
                            : 'DAYUNG!'
                      : 'AMBIL'}
              </span>
              <span className="text-[10px] font-black uppercase tracking-wider opacity-90">
                {isTaliJodoh
                  ? taliSlingshotReady
                    ? 'Ketepel 3D!'
                    : taliRescueReady
                      ? 'Selamatkan!'
                      : taliHoistMode
                        ? 'Tarik Naik'
                        : taliVaultReady
                          ? 'Lompat Tinggi!'
                          : 'Lompat · Ayun'
                  : isMalingKosan
                    ? malingPrimary === 'pickup'
                      ? 'Sikat Jarahan'
                      : malingPrimary === 'switch'
                        ? 'Matikan CCTV'
                        : malingPrimary === 'hide'
                          ? 'Masuk Kardus'
                          : malingPrimary === 'unhide'
                            ? 'Keluar Kardus'
                            : 'Lewati Laser'
                    : isArungJeram
                      ? arungPrimary === 'pull'
                        ? 'Angkat Teman'
                        : arungPrimary === 'swim'
                          ? 'Ke Perahu!'
                          : arungPrimary === 'brake'
                            ? 'Tahan Arus'
                            : arungSide === 'left'
                              ? '⬅️ Sisi Kiri'
                              : '➡️ Sisi Kanan'
                      : 'Ambil · Taruh'}
              </span>
            </button>
          </div>
        </div>
      </main>

      {/* Bottom Eyes-Up Tip */}
      <footer className="px-3.5 pb-2.5 shrink-0">
        <div
          className={`border-[2.5px] border-ink rounded-2xl px-3 py-1.5 text-center text-[11px] font-extrabold text-ink/80 ${
            isTaliJodoh
              ? 'bg-[#FFE4EC]'
              : isMalingKosan
                ? 'bg-[#E5D4FF]'
                : isArungJeram
                  ? 'bg-[#CAF0F8]'
                  : 'bg-[#EFE3CC]'
          }`}
        >
          {isTaliJodoh ? (
            <>
              👀 Tap <strong>LOMPAT (A)</strong> buat lompat 3D · Tahan <strong>JANGKAR (B)</strong>{' '}
              buat <strong>Lompat Gendong</strong>, <strong>Ketepel 3D</strong>, &amp;{' '}
              <strong>Tarik</strong> pasangan!
            </>
          ) : isMalingKosan ? (
            <>
              🕵️ Geser pelan buat <strong>Mengendap</strong> · Tap <strong>A</strong> ambil/ngumpet/guling
              · <strong>B</strong> buat <strong>Dorong Teman</strong> atau tahan{' '}
              <strong>Lempar Kaleng 3D</strong>!
            </>
          ) : isArungJeram ? (
            <>
              🚣 Tap <strong>DAYUNG (A)</strong> kompak buat <strong>⚡ TURBO</strong> (tarik bawah+A
              buat REM) · <strong>B</strong> buat <strong>Lompat 3D</strong>,{' '}
              <strong>Timba Air</strong>, <strong>Usir Buaya</strong>, &amp;{' '}
              <strong>Lempar Pelampung</strong>!
            </>
          ) : (
            <>
              👀 Lihat TV 3D! Tap <strong>AMBIL (A)</strong> angkat/saji · <strong>B</strong> buat{' '}
              <strong>Potong/Cuci</strong>, <strong>Lempar Bahan 3D</strong>, &amp;{' '}
              <strong>Dash Usir Kucing</strong>!
            </>
          )}
        </div>
      </footer>
    </div>
  );
}
