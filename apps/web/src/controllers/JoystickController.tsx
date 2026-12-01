import { useEffect, useRef, useState } from 'react';
import nipplejs from 'nipplejs';
import type {
  HostFeedbackPayload,
  PlayerInputData,
  PlayerPublic,
} from '@ramean/shared';
import { BlobAvatar } from '../components/BlobAvatar';
import { SettingsToggles } from '../components/TopBar';
import { playSfx, triggerHaptic, unlockAudio } from '../lib/audio';

export interface ArenaHudState {
  phase: 'waiting' | 'countdown' | 'playing' | 'replay';
  gameName: string;
  instructions: string;
  countdownSeconds: number;
  alive: boolean;
  aliveCount: number;
  totalPlayers: number;
  timeLeftSec: number;
  arenaScalePct: number;
  pushCooldownMs: number;
  pushCooldownTotalMs: number;
  knockouts: number;
  coins: number | null;
  rank: number | null;
  isRush: boolean;
  stunned: boolean;
  lastEvent: string | null;
}

export const INITIAL_ARENA_HUD: ArenaHudState = {
  phase: 'waiting',
  gameName: 'Arena',
  instructions: 'Gerakkan joystick di HP kamu!',
  countdownSeconds: 3,
  alive: true,
  aliveCount: 0,
  totalPlayers: 0,
  timeLeftSec: 90,
  arenaScalePct: 100,
  pushCooldownMs: 0,
  pushCooldownTotalMs: 1500,
  knockouts: 0,
  coins: null,
  rank: null,
  isRush: false,
  stunned: false,
  lastEvent: null,
};

export function reduceArenaHud(
  prev: ArenaHudState,
  payload: HostFeedbackPayload,
): ArenaHudState {
  switch (payload.type) {
    case 'arena:countdown':
      return {
        ...prev,
        phase: 'countdown',
        gameName: payload.gameName,
        instructions: payload.instructions,
        countdownSeconds: payload.secondsLeft,
        alive: true,
        pushCooldownMs: 0,
        coins: null,
        rank: null,
        isRush: false,
        stunned: false,
        lastEvent: null,
      };
    case 'arena:state':
      return {
        ...prev,
        phase: payload.phase,
        alive: payload.alive,
        aliveCount: payload.aliveCount,
        totalPlayers: payload.totalPlayers,
        timeLeftSec: payload.timeLeftSec,
        arenaScalePct: payload.arenaScalePct,
        pushCooldownMs: payload.pushCooldownMs,
        pushCooldownTotalMs: payload.pushCooldownTotalMs,
        knockouts: payload.knockouts,
        coins: typeof payload.coins === 'number' ? payload.coins : prev.coins,
        rank: typeof payload.rank === 'number' ? payload.rank : prev.rank,
        isRush: Boolean(payload.isRush),
        stunned: Boolean(payload.stunned),
        lastEvent: payload.lastEvent ?? prev.lastEvent,
      };
    case 'toast':
      return {
        ...prev,
        lastEvent: payload.message,
      };
    default:
      return prev;
  }
}

interface JoystickControllerProps {
  roomCode: string;
  player: PlayerPublic;
  hud: ArenaHudState;
  pingMs: number | null;
  showActionButton?: boolean;
  onInput: (data: PlayerInputData) => void;
}

export function JoystickController({
  roomCode,
  player,
  hud,
  pingMs,
  showActionButton = true,
  onInput,
}: JoystickControllerProps) {
  const zoneRef = useRef<HTMLDivElement | null>(null);
  const onInputRef = useRef(onInput);
  onInputRef.current = onInput;

  // Local smooth cooldown ticker for instant tactile feedback on the DORONG button
  const [localCooldownMs, setLocalCooldownMs] = useState(0);
  const [localToast, setLocalToast] = useState<string | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  useEffect(() => {
    setLocalCooldownMs(hud.pushCooldownMs);
  }, [hud.pushCooldownMs]);

  useEffect(() => {
    if (localCooldownMs <= 0) return;
    const interval = window.setInterval(() => {
      setLocalCooldownMs((prev) => Math.max(0, prev - 50));
    }, 50);
    return () => window.clearInterval(interval);
  }, [localCooldownMs > 0]);

  useEffect(() => {
    if (!hud.lastEvent) return;
    setLocalToast(hud.lastEvent);
    if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setLocalToast(null), 1800);
  }, [hud.lastEvent]);

  const controlsEnabled = hud.phase === 'playing' && hud.alive;
  const controlsEnabledRef = useRef(controlsEnabled);
  controlsEnabledRef.current = controlsEnabled;

  // nipplejs virtual joystick on left thumb zone
  useEffect(() => {
    const zone = zoneRef.current;
    if (!zone) return;

    const manager = nipplejs.create({
      zone,
      mode: 'static',
      position: { left: '50%', top: '50%' },
      color: '#4CC9F0',
      size: showActionButton ? 132 : 168,
      restOpacity: 0.95,
      dynamicPage: true,
    });

    manager.on('move', (_evt, data) => {
      if (!controlsEnabledRef.current) return;
      const rad = data.angle?.radian ?? 0;
      const force = Math.min(data.force ?? 0, 1);
      onInputRef.current({
        type: 'joystick',
        x: Number((Math.cos(rad) * force).toFixed(3)),
        y: Number((-Math.sin(rad) * force).toFixed(3)),
        angle: Number(rad.toFixed(3)),
        force: Number(force.toFixed(3)),
      });
    });

    manager.on('end', () => {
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
  }, [showActionButton]);

  // Optional keyboard fallback (WASD / Arrow keys + Space) for desktop browser testing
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
      onInputRef.current({
        type: 'joystick',
        x: Number(x.toFixed(3)),
        y: Number(y.toFixed(3)),
        angle: mag > 0 ? Math.atan2(-y, x) : 0,
        force: mag > 0 ? 1 : 0,
      });
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.repeat) return;
      if (e.code === 'Space' && showActionButton && controlsEnabledRef.current) {
        e.preventDefault();
        triggerPush();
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
      if (keys.delete(e.code)) {
        emitKeyboardVector();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const triggerPush = () => {
    if (!controlsEnabled || localCooldownMs > 80) return;
    unlockAudio();
    playSfx('pop');
    triggerHaptic([45, 25, 55]);
    setLocalCooldownMs(hud.pushCooldownTotalMs);
    onInput({ type: 'button', buttonId: 'push', pressed: true });
    setLocalToast('💥 DORONG!');
    if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setLocalToast(null), 900);
  };

  const pushReady = controlsEnabled && localCooldownMs <= 0;
  const cooldownPct =
    hud.pushCooldownTotalMs > 0
      ? Math.max(0, Math.min(100, (localCooldownMs / hud.pushCooldownTotalMs) * 100))
      : 0;

  return (
    <div className="controller-lock bg-cream flex flex-col pt-safe pb-safe pl-safe pr-safe">
      {/* Compact Header */}
      <header className="px-4 pt-3 pb-2 flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2 bg-white border-[2.5px] border-ink rounded-full px-3 py-1 shadow-brutal-xs min-w-0">
          <div
            className="w-8 h-8 rounded-full border-[2px] border-ink flex items-center justify-center shrink-0"
            style={{ backgroundColor: player.color }}
          >
            <BlobAvatar avatar={player.avatar} size={26} />
          </div>
          <div className="min-w-0">
            <div className="font-extrabold text-sm leading-none truncate">{player.name}</div>
            <div className="text-xs font-extrabold text-coral leading-tight">
              {showActionButton
                ? `💥 ${hud.knockouts} KO`
                : `🪙 ${hud.coins ?? 0} Koin${hud.rank ? ` · #${hud.rank}` : ''}`}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <span className="brutal-pill bg-yellow text-ink px-2.5 py-1 text-xs font-display tracking-wider">
            {roomCode}
          </span>
          {pingMs !== null && (
            <span className="hidden sm:inline-flex items-center px-2 py-1 rounded-full bg-cream-high border-[2px] border-ink text-[11px] font-extrabold">
              {pingMs}ms
            </span>
          )}
          <SettingsToggles compact />
        </div>
      </header>

      {/* Arena Status Strip */}
      <div className="px-4 pb-2 shrink-0 space-y-2">
        {hud.phase === 'countdown' || hud.phase === 'waiting' ? (
          <div className="bg-yellow border-[3px] border-ink rounded-2xl p-3.5 shadow-brutal text-center">
            <div className="text-xs font-extrabold uppercase tracking-wider text-ink/80">
              {hud.gameName} dimulai dalam
            </div>
            <div className="font-display text-5xl text-coral leading-none my-0.5">
              {hud.phase === 'countdown' ? hud.countdownSeconds : '…'}
            </div>
            <p className="text-xs font-extrabold text-ink">{hud.instructions}</p>
          </div>
        ) : hud.phase === 'replay' ? (
          <div className="bg-coral text-white border-[3px] border-ink rounded-2xl p-3.5 shadow-brutal text-center">
            <div className="font-display text-2xl">🎬 REPLAY KO!</div>
            <p className="text-xs font-extrabold opacity-95">
              Lihat tayangan ulang pukulan penentu di layar TV!
            </p>
          </div>
        ) : !hud.alive ? (
          <div className="bg-[#FFDAD6] text-[#93000A] border-[3px] border-ink rounded-2xl p-3.5 shadow-brutal text-center">
            <div className="font-display text-2xl">😵 TERELIMINASI!</div>
            <p className="text-xs font-extrabold mt-0.5">
              Sisa {hud.aliveCount} pemain bertahan · Nonton seru-seruannya di TV!
            </p>
          </div>
        ) : hud.stunned ? (
          <div className="bg-[#FFDAD6] text-[#93000A] border-[3px] border-ink rounded-2xl px-3.5 py-2.5 shadow-brutal flex items-center justify-between gap-2">
            <div className="font-display text-xl">💣 KENA BOM! Koin berhamburan!</div>
            <span className="brutal-pill bg-white text-ink px-3 py-1 font-display text-base shrink-0">
              ⏱ {Math.ceil(hud.timeLeftSec)}d
            </span>
          </div>
        ) : (
          <div className="bg-white border-[3px] border-ink rounded-2xl px-3.5 py-2.5 shadow-brutal-sm flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <span className="text-xl shrink-0">
                {showActionButton ? '🌋' : hud.isRush ? '⚡' : '🪙'}
              </span>
              <div className="min-w-0">
                <div className="text-xs font-black uppercase text-coral leading-tight">
                  {showActionButton
                    ? `Arena ${hud.arenaScalePct}% · Sisa ${hud.aliveCount}/${hud.totalPlayers}`
                    : hud.isRush
                      ? `HUJAN RECEH! · ${hud.coins ?? 0} Koin`
                      : `Koin: ${hud.coins ?? 0}${hud.rank ? ` · Peringkat #${hud.rank}` : ''}`}
                </div>
                <div className="text-xs font-bold text-muted truncate">
                  {localToast ??
                    (showActionButton
                      ? 'Arahkan stik & pencet DORONG pas nempel!'
                      : 'Ambil koin sebanyak-banyaknya, hindari bom!')}
                </div>
              </div>
            </div>
            <span
              className={`brutal-pill px-3 py-1 font-display text-base shrink-0 ${
                hud.timeLeftSec <= 12 ? 'bg-coral text-white' : 'bg-cream text-ink'
              }`}
            >
              ⏱ {Math.ceil(hud.timeLeftSec)}d
            </span>
          </div>
        )}
      </div>

      {/* Main Controller Surface */}
      <main
        className={`flex-1 flex items-center ${
          showActionButton ? 'justify-around' : 'justify-center'
        } gap-3 px-4 pb-5 control-surface ${
          !controlsEnabled ? 'opacity-45 pointer-events-none' : ''
        }`}
      >
        {/* Joystick */}
        <div className="flex flex-col items-center gap-2">
          <span className="brutal-pill bg-cream-dim text-ink px-3 py-0.5 text-[11px] uppercase">
            {showActionButton ? 'Gerak' : 'Joystick Gerak'}
          </span>
          <div
            className={`relative rounded-full bg-white border-[3.5px] border-ink shadow-brutal-lg flex items-center justify-center control-surface ${
              showActionButton
                ? 'w-[166px] h-[166px] sm:w-[184px] sm:h-[184px]'
                : 'w-[224px] h-[224px] sm:w-[248px] sm:h-[248px]'
            }`}
          >
            <span
              className="absolute top-2.5 font-black text-xs text-muted/60 pointer-events-none"
              aria-hidden="true"
            >
              ▲
            </span>
            <span
              className="absolute bottom-2.5 font-black text-xs text-muted/60 pointer-events-none"
              aria-hidden="true"
            >
              ▼
            </span>
            <span
              className="absolute left-3 font-black text-xs text-muted/60 pointer-events-none"
              aria-hidden="true"
            >
              ◀
            </span>
            <span
              className="absolute right-3 font-black text-xs text-muted/60 pointer-events-none"
              aria-hidden="true"
            >
              ▶
            </span>
            <div
              ref={zoneRef}
              className="w-full h-full rounded-full relative control-surface"
              aria-label="Joystick gerak karakter"
            />
          </div>
        </div>

        {/* Optional Action Button (DORONG!) */}
        {showActionButton && (
          <div className="flex flex-col items-center gap-2">
            <span className="brutal-pill bg-yellow text-ink px-2.5 py-0.5 text-[11px] uppercase">
              {pushReady ? 'SIAP 100%' : `ISI ${(localCooldownMs / 1000).toFixed(1)}d`}
            </span>
            <button
              type="button"
              disabled={!pushReady}
              onPointerDown={(e) => {
                e.preventDefault();
                triggerPush();
              }}
              aria-label="Dorong lawan"
              className={`control-surface relative overflow-hidden w-[150px] h-[150px] sm:w-[168px] sm:h-[168px] rounded-full border-[4px] border-ink flex flex-col items-center justify-center transition-transform ${
                pushReady
                  ? 'bg-coral text-white shadow-brutal-lg active:translate-x-[5px] active:translate-y-[5px] active:shadow-none cursor-pointer'
                  : 'bg-cream-high text-muted shadow-brutal-xs cursor-not-allowed'
              }`}
            >
              {/* Cooldown fill overlay */}
              {!pushReady && cooldownPct > 0 && (
                <div
                  className="absolute bottom-0 left-0 right-0 bg-yellow/60 pointer-events-none"
                  style={{ height: `${100 - cooldownPct}%` }}
                />
              )}
              <span className="relative z-10 text-4xl leading-none" aria-hidden="true">
                💥
              </span>
              <span className="relative z-10 font-display text-3xl tracking-wide leading-tight mt-1">
                DORONG!
              </span>
              <span className="relative z-10 text-[11px] font-black uppercase tracking-wider opacity-90">
                {pushReady ? 'Tabrak lawan' : `${(localCooldownMs / 1000).toFixed(1)}d`}
              </span>
            </button>
          </div>
        )}
      </main>

      {/* Bottom Eyes-Up Tip */}
      <footer className="px-4 pb-3 shrink-0">
        <div className="bg-cream-dim border-[2.5px] border-ink rounded-2xl px-3.5 py-2 text-center text-xs font-extrabold text-muted">
          {showActionButton
            ? '👀 Pantau arena & tepi pulau di layar TV!'
            : '👀 Pantau koin emas (+3) & hindari bom di layar TV!'}
        </div>
      </footer>
    </div>
  );
}
