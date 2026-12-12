import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { PlayerInputData, PlayerPublic } from '@ramean/shared';
import { BAIT_CATALOG } from '@games/pancing-rusuh/config';
import type { FishingHudPacket } from '@games/pancing-rusuh/index';
import { BlobAvatar } from '../components/BlobAvatar';
import { SettingsToggles } from '../components/TopBar';
import { playSfx, triggerHaptic, unlockAudio } from '../lib/audio';
import type { ArenaHudState } from './JoystickController';

interface FishingControllerProps {
  roomCode: string;
  player: PlayerPublic;
  hud: ArenaHudState;
  pingMs: number | null;
  onInput: (data: PlayerInputData) => void;
}

const DEFAULT_PACKET: FishingHudPacket = {
  ph: 'idle_cast',
  fd: 0,
  fn: '',
  fv: 0,
  bt: 'cacing',
  bl: 0,
  pl: 0,
  bs: 0,
  dm: 0,
  nt: 'Geser ke atas untuk lempar kail!',
  rd: 1,
};

function parseFishingPacket(raw: string | null): FishingHudPacket {
  if (!raw || !raw.startsWith('{')) return DEFAULT_PACKET;
  try {
    const parsed = JSON.parse(raw) as Partial<FishingHudPacket>;
    return {
      ph: parsed.ph ?? 'idle_cast',
      fd: parsed.fd === -1 || parsed.fd === 1 ? parsed.fd : 0,
      fn: parsed.fn ?? '',
      fv: typeof parsed.fv === 'number' ? parsed.fv : 0,
      bt: parsed.bt ?? 'cacing',
      bl: parsed.bl ? 1 : 0,
      pl: parsed.pl ? 1 : 0,
      bs: parsed.bs ? 1 : 0,
      dm: typeof parsed.dm === 'number' ? parsed.dm : 0,
      nt: parsed.nt ?? '',
      rd: typeof parsed.rd === 'number' ? parsed.rd : 1,
    };
  } catch {
    return DEFAULT_PACKET;
  }
}

function formatTimer(sec: number): string {
  const s = Math.max(0, Math.ceil(sec));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

export function FishingController({
  roomCode,
  player,
  hud,
  pingMs,
  onInput,
}: FishingControllerProps) {
  const onInputRef = useRef(onInput);
  onInputRef.current = onInput;

  const pkt = useMemo(() => parseFishingPacket(hud.lastEvent), [hud.lastEvent]);
  const tensionPct = Math.max(0, Math.min(100, hud.arenaScalePct));
  const staminaPct = Math.max(0, Math.min(100, hud.pushCooldownMs));
  const controlsActive = hud.phase === 'playing';

  // Cast swipe state
  const swipeStartRef = useRef<{ x: number; y: number; at: number } | null>(null);
  const lastAimSentRef = useRef(0);
  const [castPreview, setCastPreview] = useState<{ active: boolean; power: number; aimX: number }>({
    active: false,
    power: 0,
    aimX: 0,
  });

  // Reel hold & rod direction state
  const reelHeldRef = useRef(false);
  const [reelHeld, setReelHeld] = useState(false);
  const [rodDir, setRodDir] = useState<-1 | 0 | 1>(0);
  const reelSwipeStartXRef = useRef<number | null>(null);

  const sendReelHeld = useCallback((pressed: boolean) => {
    if (reelHeldRef.current === pressed) return;
    reelHeldRef.current = pressed;
    setReelHeld(pressed);
    onInputRef.current({ type: 'button', buttonId: 'reel', pressed });
  }, []);

  const sendRodDir = useCallback((dir: -1 | 0 | 1) => {
    setRodDir(dir);
    onInputRef.current({ type: 'joystick', x: dir, y: 0, angle: 0, force: Math.abs(dir) });
  }, []);

  // Release reel hold cleanly whenever leaving reeling phase or unmounting
  useEffect(() => {
    if (pkt.ph !== 'reeling' && reelHeldRef.current) {
      sendReelHeld(false);
    }
    if (pkt.ph !== 'reeling' && rodDir !== 0) {
      setRodDir(0);
    }
  }, [pkt.ph, rodDir, sendReelHeld]);

  useEffect(() => {
    return () => {
      if (reelHeldRef.current) {
        onInputRef.current({ type: 'button', buttonId: 'reel', pressed: false });
      }
    };
  }, []);

  // Keyboard fallback for desktop testing
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.repeat || !controlsActive) return;
      if (e.code === 'Space') {
        e.preventDefault();
        if (pkt.ph === 'idle_cast') {
          onInputRef.current({ type: 'button', buttonId: 'cast', pressed: true });
        } else if (pkt.ph === 'biting') {
          onInputRef.current({ type: 'button', buttonId: 'strike', pressed: true });
        } else if (pkt.ph === 'reeling') {
          sendReelHeld(true);
        }
      } else if (e.code === 'ArrowLeft' || e.code === 'KeyA') {
        sendRodDir(-1);
      } else if (e.code === 'ArrowRight' || e.code === 'KeyD') {
        sendRodDir(1);
      } else if (e.code === 'KeyU' && pkt.pl === 1) {
        onInputRef.current({ type: 'button', buttonId: 'usir', pressed: true });
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'Space') sendReelHeld(false);
      if (e.code === 'ArrowLeft' || e.code === 'KeyA' || e.code === 'ArrowRight' || e.code === 'KeyD') {
        sendRodDir(0);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [controlsActive, pkt.ph, pkt.pl, sendReelHeld, sendRodDir]);

  const pingDot =
    pingMs === null ? 'bg-yellow' : pingMs < 180 ? 'bg-mint' : pingMs < 400 ? 'bg-yellow' : 'bg-coral';

  const handleCastPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!controlsActive || pkt.ph !== 'idle_cast') return;
    e.preventDefault();
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // ignore
    }
    unlockAudio();
    swipeStartRef.current = { x: e.clientX, y: e.clientY, at: performance.now() };
    setCastPreview({ active: true, power: 0.15, aimX: 0 });
  };

  const handleCastPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const start = swipeStartRef.current;
    if (!start) return;
    const dy = Math.max(0, start.y - e.clientY);
    const dx = e.clientX - start.x;
    const power = Math.max(0.12, Math.min(1, dy / 170));
    const aimX = Math.max(-1, Math.min(1, dx / 110));
    setCastPreview({ active: true, power, aimX });

    // Throttle live aim updates to <= 30 msgs/sec
    const now = performance.now();
    if (now - lastAimSentRef.current >= 36) {
      lastAimSentRef.current = now;
      onInputRef.current({ type: 'joystick', x: Number(aimX.toFixed(2)), y: 0, angle: 0, force: 0 });
    }
  };

  const handleCastPointerEnd = (e: React.PointerEvent<HTMLDivElement>) => {
    const start = swipeStartRef.current;
    swipeStartRef.current = null;
    setCastPreview({ active: false, power: 0, aimX: 0 });
    if (!start || !controlsActive || pkt.ph !== 'idle_cast') return;

    const dy = start.y - e.clientY;
    const dx = e.clientX - start.x;
    if (dy < 22) return; // Require deliberate upward swipe
    const elapsedSec = Math.max(0.08, (performance.now() - start.at) / 1000);
    const speedBonus = Math.min(0.25, (dy / elapsedSec) / 2200);
    const power = Math.max(0.15, Math.min(1, dy / 170 + speedBonus));
    const aimX = Math.max(-1, Math.min(1, dx / 110));

    playSfx('pop');
    triggerHaptic(22);
    onInputRef.current({
      type: 'joystick',
      x: Number(aimX.toFixed(2)),
      y: Number(power.toFixed(2)),
      angle: 0,
      force: Number(power.toFixed(2)),
      action: true,
    });
  };

  const fishDirText =
    pkt.fd === 1
      ? 'IKAN BANTING KANAN! LAWAN KE KIRI ←'
      : pkt.fd === -1
        ? 'IKAN BANTING KIRI! LAWAN KE KANAN →'
        : 'IKAN LURUS! TAHAN GULUNG DI ZONA KUNING!';

  return (
    <div className="controller-lock flex flex-col pt-safe pb-safe pl-safe pr-safe bg-[#FFF9EC] select-none touch-none">
      {/* Top Bar matching design/pancing_rusuh_controller_mobile_gamepad */}
      <header className="px-3.5 pt-3 pb-2 land:pt-1.5 land:pb-1 land:px-3 flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2 bg-white border-[2.5px] border-ink rounded-full px-2.5 py-1 shadow-brutal-xs min-w-0">
          <div
            className="w-8 h-8 rounded-full border-[2px] border-ink flex items-center justify-center shrink-0"
            style={{ backgroundColor: player.color }}
          >
            <BlobAvatar avatar={player.avatar} size={24} />
          </div>
          <div className="min-w-0">
            <div className="font-extrabold text-xs leading-none truncate text-ink">
              {player.name}
            </div>
            <div className="flex items-center gap-1 text-[10px] font-extrabold text-muted mt-0.5">
              <span className={`w-2 h-2 rounded-full border border-ink ${pingDot}`} />
              <span>{pingMs !== null ? `${pingMs}ms` : roomCode}</span>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <span className="brutal-pill bg-yellow text-ink px-3 py-1 font-display text-sm">
            ⭐ {hud.coins ?? 0}
          </span>
          <span className="brutal-pill bg-white text-ink px-2.5 py-1 font-display text-sm">
            ⏱ {formatTimer(hud.timeLeftSec)}
          </span>
          <SettingsToggles compact showLandscape />
        </div>
      </header>

      {/* Main Single-Screen Phase Content */}
      <main className="flex-1 min-h-0 flex flex-col gap-2.5 land:gap-1.5 px-3.5 pb-3 land:px-3 land:pb-2 overflow-hidden">
        {/* Countdown Overlay Card + Pre-Round Bait Picker */}
        {(hud.phase === 'countdown' || hud.phase === 'waiting') && (
          <div className="flex-1 min-h-0 flex flex-col land:flex-row justify-center items-stretch gap-3 land:gap-2.5">
            <div className="bg-yellow border-[3px] border-ink rounded-2xl p-4 land:p-3 land:flex-1 land:flex land:flex-col land:justify-center shadow-brutal text-center">
              <div className="text-xs font-extrabold uppercase tracking-wider text-ink/80">
                {hud.gameName} dimulai dalam
              </div>
              <div className="font-display text-5xl land:text-4xl text-coral leading-none my-1">
                {hud.phase === 'countdown' ? hud.countdownSeconds : '…'}
              </div>
              <p className="text-xs font-extrabold text-ink whitespace-pre-line">
                {hud.instructions}
              </p>
            </div>

            {/* Optional Bait Choice (once per round) */}
            <div className="bg-white border-[3px] border-ink rounded-2xl p-3 land:flex-1 land:flex land:flex-col land:justify-center shadow-brutal-sm space-y-2">
              <div className="text-xs font-black uppercase text-ink text-center">
                🪱 Pilih Umpan Ronde Ini (Opsional)
              </div>
              <div className="grid grid-cols-3 gap-2">
                {BAIT_CATALOG.map((b, idx) => {
                  const active = pkt.bt === b.id;
                  return (
                    <button
                      key={b.id}
                      type="button"
                      onClick={() => {
                        unlockAudio();
                        playSfx('pop');
                        triggerHaptic(18);
                        onInput({ type: 'choice', choiceIndex: idx });
                      }}
                      className={`min-h-[56px] rounded-xl border-[2.5px] border-ink p-2 text-center cursor-pointer ${
                        active ? 'bg-yellow shadow-brutal-xs' : 'bg-cream'
                      }`}
                    >
                      <div className="text-xl leading-none">{b.icon}</div>
                      <div className="font-display text-xs text-ink mt-1">{b.label}</div>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {/* Active Gameplay Phases */}
        {controlsActive && (
          <>
            {/* Urgent Pelican Usir! Bar */}
            {pkt.pl === 1 && (
              <button
                type="button"
                onPointerDown={(e) => {
                  e.preventDefault();
                  unlockAudio();
                  playSfx('pop');
                  triggerHaptic([35, 20, 45]);
                  onInput({ type: 'button', buttonId: 'usir', pressed: true });
                }}
                className="w-full bg-[#FF4D36] text-white border-[3.5px] border-ink rounded-2xl py-3 px-4 shadow-brutal font-display text-xl flex items-center justify-center gap-2 animate-pulse cursor-pointer shrink-0"
              >
                <span>🦅 PELIKAN MENUKIK! TAP USIR!</span>
              </button>
            )}

            {/* PHASE 1: CAST (Swipe Up + Power Arc + Optional Bait Picker) */}
            {(pkt.ph === 'idle_cast' || pkt.ph === 'casting') && (
              <div className="flex-1 min-h-0 flex flex-col land:flex-row gap-2.5">
                {pkt.bl === 0 && (
                  <div className="grid grid-cols-3 land:grid-cols-1 land:w-[156px] gap-1.5 shrink-0">
                    {BAIT_CATALOG.map((b, idx) => {
                      const active = pkt.bt === b.id;
                      return (
                        <button
                          key={b.id}
                          type="button"
                          onClick={() => {
                            unlockAudio();
                            playSfx('pop');
                            onInput({ type: 'choice', choiceIndex: idx });
                          }}
                          className={`min-h-[44px] rounded-xl border-[2.5px] border-ink px-2 py-1 text-xs font-extrabold cursor-pointer ${
                            active ? 'bg-yellow text-ink shadow-brutal-xs' : 'bg-white text-muted'
                          }`}
                        >
                          {b.icon} {b.label}
                        </button>
                      );
                    })}
                  </div>
                )}

                <div
                  onPointerDown={handleCastPointerDown}
                  onPointerMove={handleCastPointerMove}
                  onPointerUp={handleCastPointerEnd}
                  onPointerCancel={handleCastPointerEnd}
                  className="flex-1 min-h-0 bg-[#B7EAFF] border-[3.5px] border-ink rounded-3xl shadow-brutal p-4 land:p-3 flex flex-col items-center justify-between relative overflow-hidden"
                >
                  <span className="brutal-pill bg-white text-ink px-3 py-1 text-xs">
                    FASE 1 · LEMPAR KAIL {pkt.bs === 1 ? '· 🐋 BOSS AKTIF!' : ''}
                  </span>

                  <div className="flex flex-col land:flex-row items-center gap-2 land:gap-4 text-center land:text-left">
                    <div
                      className={`w-24 h-24 land:w-16 land:h-16 rounded-full border-[4px] border-ink bg-yellow shadow-brutal flex items-center justify-center text-4xl land:text-3xl shrink-0 transition-transform ${
                        castPreview.active ? '-translate-y-4 scale-110' : ''
                      }`}
                    >
                      🎣
                    </div>
                    <div>
                      <div className="font-display text-2xl land:text-xl text-ink">
                        {pkt.ph === 'casting'
                          ? 'MELEMPAR...'
                          : castPreview.active
                            ? `DAYA ${Math.round(castPreview.power * 100)}%`
                            : 'GESER KE ATAS ▲'}
                      </div>
                      <p className="text-xs font-extrabold text-ink/80">
                        Geser cepat ke atas untuk lempar jauh ke ikan besar!
                      </p>
                    </div>
                  </div>

                  {/* Power Bar + Tap Cast Fallback */}
                  <div className="w-full space-y-2 land:space-y-1.5">
                    <div className="w-full h-4 land:h-3 bg-white border-[2.5px] border-ink rounded-full overflow-hidden">
                      <div
                        className="h-full bg-coral transition-all duration-75"
                        style={{ width: `${Math.round(castPreview.power * 100)}%` }}
                      />
                    </div>
                    <button
                      type="button"
                      onPointerDown={(e) => {
                        e.stopPropagation();
                        e.preventDefault();
                        unlockAudio();
                        playSfx('pop');
                        triggerHaptic(22);
                        onInput({ type: 'button', buttonId: 'cast', pressed: true });
                      }}
                      className="w-full min-h-[48px] land:min-h-[38px] bg-white border-[2.5px] border-ink rounded-full font-display text-sm text-ink shadow-brutal-xs cursor-pointer"
                    >
                      🎯 Atau Tap Lempar Cepat
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* PHASE 2A: WAITING FOR BITE */}
            {pkt.ph === 'waiting' && (
              <div className="flex-1 min-h-0 bg-[#38BDF8] border-[3.5px] border-ink rounded-3xl shadow-brutal p-5 land:p-3 flex flex-col items-center justify-between text-center">
                <span className="brutal-pill bg-white text-ink px-3.5 py-1 text-xs">
                  FASE 2 · MENUNGGU GIGITAN · {pkt.dm.toFixed(1)}m
                </span>

                <div className="flex flex-col land:flex-row items-center gap-3 land:gap-5">
                  <div className="w-28 h-28 land:w-20 land:h-20 rounded-full bg-white/30 border-[3px] border-white flex items-center justify-center animate-pulse shrink-0">
                    <div
                      className="w-14 h-14 land:w-11 land:h-11 rounded-full border-[3.5px] border-ink shadow-brutal-sm flex items-center justify-center text-2xl land:text-xl"
                      style={{ backgroundColor: player.color }}
                    >
                      🎈
                    </div>
                  </div>
                  <div className="land:text-left">
                    <div className="font-display text-3xl land:text-2xl text-white drop-shadow-[2px_2px_0px_#1A1A1A]">
                      Tunggu Pelampung Goyang...
                    </div>
                    <p className="text-xs font-extrabold text-white/95 max-w-xs mt-1">
                      HP bakal bergetar lembut pas ikan mendekat, lalu siap tap{' '}
                      <strong>TARIK!</strong> secepatnya!
                    </p>
                  </div>
                </div>

                <div className="w-full bg-white/90 border-[2.5px] border-ink rounded-2xl px-3.5 py-2 text-xs font-extrabold text-ink">
                  {pkt.bs === 1
                    ? '🐋 IKAN RAKSASA ADA DI KOLAM!'
                    : pkt.nt || 'Pantau pelampung warnamu di layar TV!'}
                </div>
              </div>
            )}

            {/* PHASE 2B: STRIKE! WINDOW (1.2s huge pulsing tap target) */}
            {pkt.ph === 'biting' && (
              <button
                type="button"
                onPointerDown={(e) => {
                  e.preventDefault();
                  unlockAudio();
                  playSfx('go');
                  triggerHaptic([55, 25, 65]);
                  onInput({ type: 'button', buttonId: 'strike', pressed: true });
                }}
                className="flex-1 min-h-0 bg-yellow border-[4px] border-ink rounded-3xl shadow-brutal-xl p-6 land:p-3 flex flex-col land:flex-row items-center justify-center gap-3 land:gap-6 active:translate-x-[4px] active:translate-y-[4px] active:shadow-none cursor-pointer animate-pulse"
              >
                <span className="text-6xl land:text-5xl leading-none">🎣</span>
                <div className="flex flex-col items-center land:items-start gap-1">
                  <span className="brutal-pill bg-coral text-white px-4 py-1 text-sm">
                    ⚡ IKAN MENGGIGIT!
                  </span>
                  <span className="font-display text-5xl land:text-4xl text-ink leading-none">TARIK!</span>
                  <span className="text-sm font-black uppercase text-ink/85">
                    TAP SEKARANG SEBELUM KABUR!
                  </span>
                </div>
              </button>
            )}

            {/* PHASE 3: REEL TENSION MINI-GAME (matching design/pancing_rusuh_controller_mobile_gamepad) */}
            {pkt.ph === 'reeling' && (
              <div className="flex-1 min-h-0 flex flex-col gap-2 land:gap-1.5">
                {/* HP / Stamina Ikan Header + Direction Strip */}
                <div className="grid grid-cols-1 land:grid-cols-2 gap-1.5 shrink-0">
                  <div className="bg-white border-[3px] border-ink rounded-2xl p-2.5 land:py-1.5 land:px-2.5 shadow-brutal-xs space-y-1.5 land:space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="brutal-pill bg-coral text-white px-2.5 py-0.5 text-[11px]">
                        FASE 3 · GULUNG!
                      </span>
                      <span className="brutal-pill bg-mint text-ink px-2.5 py-0.5 text-xs truncate">
                        🐟 {pkt.fn || 'Ikan'} · +{pkt.fv} PTS
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="text-[11px] font-black text-ink shrink-0">HP IKAN:</span>
                      <div className="flex-1 h-4 land:h-3.5 bg-cream border-[2px] border-ink rounded-full overflow-hidden relative">
                        <div
                          className="h-full bg-coral transition-all duration-100"
                          style={{ width: `${staminaPct}%` }}
                        />
                        <span className="absolute inset-0 flex items-center justify-center text-[10px] font-black text-ink">
                          {staminaPct}% TERSISA
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Fish Direction Alert Banner */}
                  <div
                    className={`border-[3px] border-ink rounded-xl px-3 py-1.5 shadow-brutal-xs flex items-center justify-between gap-2 ${
                      tensionPct >= 80 ? 'bg-[#FF4D36] text-white' : 'bg-yellow text-ink'
                    }`}
                  >
                    <span className="text-xs font-black truncate">⚠️ {fishDirText}</span>
                    {tensionPct >= 80 && (
                      <span className="bg-ink text-white text-[10px] font-black px-2 py-0.5 rounded-md shrink-0">
                        AWAS PUTUS!
                      </span>
                    )}
                  </div>
                </div>

                {/* Split Control Grid: Left Tension + Geser | Right Hold-to-Reel */}
                <div className="flex-1 grid grid-cols-2 gap-2.5 min-h-0">
                  {/* LEFT: Vertical Tension Meter + Left/Right Geser Controls */}
                  <div
                    onPointerDown={(e) => {
                      reelSwipeStartXRef.current = e.clientX;
                    }}
                    onPointerMove={(e) => {
                      if (reelSwipeStartXRef.current === null) return;
                      const dx = e.clientX - reelSwipeStartXRef.current;
                      if (dx < -20 && rodDir !== -1) sendRodDir(-1);
                      else if (dx > 20 && rodDir !== 1) sendRodDir(1);
                    }}
                    onPointerUp={() => {
                      reelSwipeStartXRef.current = null;
                      sendRodDir(0);
                    }}
                    onPointerCancel={() => {
                      reelSwipeStartXRef.current = null;
                      sendRodDir(0);
                    }}
                    className="bg-white border-[3px] border-ink rounded-2xl p-2.5 shadow-brutal-sm flex flex-col justify-between gap-2"
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-black uppercase text-ink">TEGANGAN</span>
                      <span
                        className={`text-xs font-black px-1.5 py-0.5 rounded border border-ink ${
                          tensionPct >= 80 ? 'bg-coral text-white' : 'bg-cream text-ink'
                        }`}
                      >
                        {tensionPct}%
                      </span>
                    </div>

                    {/* Vertical 3-Zone Meter (Putus / Optimal / Aman) */}
                    <div className="flex-1 min-h-[96px] land:min-h-[64px] border-[2.5px] border-ink rounded-xl overflow-hidden relative flex flex-col">
                      <div className="h-[20%] bg-[#FFDAD6] border-b border-dashed border-ink/40 flex items-center justify-center text-[9px] font-black text-[#93000A]">
                        PUTUS! 80-100%
                      </div>
                      <div className="h-[40%] bg-[#FFF3CD] border-b border-dashed border-ink/40 flex items-center justify-center text-[9px] font-black text-[#705900]">
                        OPTIMAL 40-80%
                      </div>
                      <div className="h-[40%] bg-[#DCFCE7] flex items-center justify-center text-[9px] font-black text-[#166534]">
                        AMAN 0-40%
                      </div>
                      {/* Live Tension Needle Bar */}
                      <div
                        className="absolute left-0 right-0 h-2.5 bg-coral border-y-[2px] border-ink transition-all duration-75"
                        style={{ bottom: `calc(${Math.min(96, tensionPct)}% - 5px)` }}
                      />
                    </div>

                    {/* Banting Kiri / Kanan Buttons */}
                    <div className="grid grid-cols-2 gap-1.5">
                      <button
                        type="button"
                        aria-label="Banting joran ke kiri"
                        onPointerDown={(e) => {
                          e.stopPropagation();
                          e.preventDefault();
                          sendRodDir(-1);
                        }}
                        onPointerUp={(e) => {
                          e.stopPropagation();
                          sendRodDir(0);
                        }}
                        onPointerCancel={() => sendRodDir(0)}
                        className={`min-h-[48px] land:min-h-[38px] rounded-xl border-[2.5px] border-ink font-black text-xs cursor-pointer ${
                          rodDir === -1 ? 'bg-sky text-ink shadow-none translate-y-[2px]' : 'bg-cream text-ink shadow-brutal-xs'
                        }`}
                      >
                        ← KIRI
                      </button>
                      <button
                        type="button"
                        aria-label="Banting joran ke kanan"
                        onPointerDown={(e) => {
                          e.stopPropagation();
                          e.preventDefault();
                          sendRodDir(1);
                        }}
                        onPointerUp={(e) => {
                          e.stopPropagation();
                          sendRodDir(0);
                        }}
                        onPointerCancel={() => sendRodDir(0)}
                        className={`min-h-[48px] land:min-h-[38px] rounded-xl border-[2.5px] border-ink font-black text-xs cursor-pointer ${
                          rodDir === 1 ? 'bg-sky text-ink shadow-none translate-y-[2px]' : 'bg-cream text-ink shadow-brutal-xs'
                        }`}
                      >
                        KANAN →
                      </button>
                    </div>
                  </div>

                  {/* RIGHT: Big Hold-to-Reel Button */}
                  <div className="bg-white border-[3px] border-ink rounded-2xl p-2.5 shadow-brutal-sm flex flex-col items-center justify-between gap-2">
                    <div className="w-full flex items-center justify-between">
                      <span className="text-[11px] font-black uppercase text-ink">REEL UTAMA</span>
                      <span className="text-[10px] font-black bg-sky/40 border border-ink rounded px-1.5">
                        {reelHeld ? 'GULUNG' : 'ULUR'}
                      </span>
                    </div>

                    <button
                      type="button"
                      aria-label="Tahan untuk menggulung senar"
                      aria-pressed={reelHeld}
                      onPointerDown={(e) => {
                        e.preventDefault();
                        try {
                          e.currentTarget.setPointerCapture(e.pointerId);
                        } catch {
                          // ignore
                        }
                        unlockAudio();
                        triggerHaptic(18);
                        sendReelHeld(true);
                      }}
                      onPointerUp={(e) => {
                        e.preventDefault();
                        sendReelHeld(false);
                      }}
                      onPointerCancel={() => sendReelHeld(false)}
                      onLostPointerCapture={() => sendReelHeld(false)}
                      className={`control-surface w-[124px] h-[124px] sm:w-[138px] sm:h-[138px] land:w-[106px] land:h-[106px] land-xs:w-[92px] land-xs:h-[92px] rounded-full border-[4px] border-ink flex flex-col items-center justify-center transition-transform cursor-pointer ${
                        reelHeld
                          ? 'bg-coral text-white translate-x-[4px] translate-y-[4px] shadow-none ring-4 ring-yellow'
                          : 'bg-yellow text-ink shadow-brutal-lg'
                      }`}
                    >
                      <span className="text-3xl land:text-2xl leading-none">🌀</span>
                      <span className="font-display text-xl land:text-base leading-tight mt-0.5">TAHAN</span>
                      <span className="font-display text-xl land:text-base leading-none">GULUNG!</span>
                    </button>

                    <div className="w-full text-center bg-cream border-[2px] border-ink rounded-xl py-1 px-2 text-[10px] font-extrabold text-ink land:hidden">
                      Lepas untuk ulur senar ({pkt.dm.toFixed(1)}m)
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* CATCH POP-UP PHASE */}
            {pkt.ph === 'catch_popup' && (
              <div className="flex-1 bg-yellow border-[4px] border-ink rounded-3xl shadow-brutal-xl p-6 flex flex-col items-center justify-center text-center gap-2">
                <span className="brutal-pill bg-white text-ink px-4 py-1 text-xs">
                  🎉 TANGKAPAN BERHASIL!
                </span>
                <div className="text-5xl">🐟</div>
                <div className="font-display text-3xl text-ink">{pkt.fn || 'Mantap!'}</div>
                <div className="font-display text-2xl text-coral">
                  {pkt.fv >= 0 ? `+${pkt.fv}` : pkt.fv} POIN
                </div>
                <p className="text-xs font-extrabold text-ink/80">{pkt.nt}</p>
              </div>
            )}
          </>
        )}
      </main>
    </div>
  );
}
