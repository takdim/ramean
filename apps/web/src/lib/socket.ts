import { io, type Socket } from 'socket.io-client';
import {
  INPUT_THROTTLE_MS,
  type ClientToServerEvents,
  type PlayerInputData,
  type ServerToClientEvents,
} from '@ramean/shared';

export type RameanSocket = Socket<ServerToClientEvents, ClientToServerEvents>;

let sharedSocket: RameanSocket | null = null;

export function getSocket(): RameanSocket {
  if (!sharedSocket) {
    const serverUrl = import.meta.env.VITE_SERVER_URL || undefined;
    sharedSocket = io(serverUrl, {
      autoConnect: true,
      reconnection: true,
      reconnectionAttempts: Infinity,
      reconnectionDelay: 500,
      reconnectionDelayMax: 3000,
      transports: ['websocket', 'polling'],
    });
  }
  return sharedSocket;
}

/**
 * Throttles outgoing controller input to at most 30 msgs/sec (INPUT_THROTTLE_MS).
 * Discrete inputs (button/choice/buzz/text) use an independent channel from
 * continuous joystick updates so a DORONG press is never overwritten or dropped
 * while the player is steering.
 */
export function createInputSender(socket: RameanSocket, code: string) {
  let lastContinuousAt = 0;
  let continuousTimer: number | null = null;
  let pendingContinuous: PlayerInputData | null = null;

  let lastDiscreteAt = 0;

  const flushContinuous = (data: PlayerInputData) => {
    lastContinuousAt = performance.now();
    socket.emit('player:input', { code, data });
  };

  const send = (data: PlayerInputData) => {
    const now = performance.now();

    if (data.type !== 'joystick') {
      if (now - lastDiscreteAt < INPUT_THROTTLE_MS) return;
      lastDiscreteAt = now;
      socket.emit('player:input', { code, data });
      return;
    }

    const elapsed = now - lastContinuousAt;
    if (elapsed >= INPUT_THROTTLE_MS) {
      if (continuousTimer !== null) {
        window.clearTimeout(continuousTimer);
        continuousTimer = null;
      }
      pendingContinuous = null;
      flushContinuous(data);
      return;
    }

    // Coalesce rapid joystick updates so the latest vector/release always goes out
    pendingContinuous = data;
    if (continuousTimer === null) {
      continuousTimer = window.setTimeout(() => {
        continuousTimer = null;
        if (pendingContinuous) {
          const next = pendingContinuous;
          pendingContinuous = null;
          flushContinuous(next);
        }
      }, INPUT_THROTTLE_MS - elapsed);
    }
  };

  const dispose = () => {
    if (continuousTimer !== null) {
      window.clearTimeout(continuousTimer);
      continuousTimer = null;
    }
    pendingContinuous = null;
  };

  return { send, dispose };
}
