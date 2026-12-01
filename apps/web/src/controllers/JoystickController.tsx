import { useEffect, useRef } from 'react';
import nipplejs from 'nipplejs';
import type { PlayerInputData, PlayerPublic } from '@ramean/shared';
import { BlobAvatar } from '../components/BlobAvatar';
import { triggerHaptic } from '../lib/audio';

interface JoystickControllerProps {
  roomCode: string;
  player: PlayerPublic;
  onInput: (data: PlayerInputData) => void;
}

/**
 * Reusable nipplejs virtual joystick + action button controller.
 * Wired to the controller switcher so Phase 3 arena games can plug in directly.
 */
export function JoystickController({
  roomCode,
  player,
  onInput,
}: JoystickControllerProps) {
  const zoneRef = useRef<HTMLDivElement | null>(null);
  const onInputRef = useRef(onInput);
  onInputRef.current = onInput;

  useEffect(() => {
    const zone = zoneRef.current;
    if (!zone) return;

    const manager = nipplejs.create({
      zone,
      mode: 'static',
      position: { left: '50%', top: '50%' },
      color: '#111111',
      size: 140,
      restOpacity: 0.9,
    });

    manager.on('move', (_evt, data) => {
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
  }, []);

  return (
    <div className="controller-lock bg-cream flex flex-col pt-safe pb-safe pl-safe pr-safe">
      <header className="px-4 pt-3 pb-2 flex items-center justify-between">
        <div className="flex items-center gap-2 bg-white border-[2.5px] border-ink rounded-full px-3 py-1 shadow-brutal-xs">
          <BlobAvatar avatar={player.avatar} size={26} />
          <span className="font-extrabold text-sm">{player.name}</span>
        </div>
        <span className="brutal-pill bg-yellow px-3 py-1 text-xs">ROOM: {roomCode}</span>
      </header>

      <main className="flex-1 grid grid-cols-2 items-center gap-4 px-5 pb-6 control-surface">
        <div
          ref={zoneRef}
          className="relative w-full h-56 rounded-[28px] bg-white border-[3px] border-ink shadow-brutal control-surface"
          aria-label="Joystick gerak"
        />

        <div className="flex items-center justify-center">
          <button
            type="button"
            onPointerDown={(e) => {
              e.preventDefault();
              triggerHaptic(40);
              onInput({ type: 'button', buttonId: 'action', pressed: true });
            }}
            onPointerUp={(e) => {
              e.preventDefault();
              onInput({ type: 'button', buttonId: 'action', pressed: false });
            }}
            className="control-surface w-36 h-36 rounded-full bg-coral text-white border-[4px] border-ink shadow-brutal-lg font-display text-3xl active:translate-x-[4px] active:translate-y-[4px] active:shadow-none"
          >
            GAS!
          </button>
        </div>
      </main>
    </div>
  );
}
