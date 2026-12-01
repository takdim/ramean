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
 * Discrete choice/button/buzz inputs are prioritized immediately if outside throttle window.
 */
export function createInputSender(socket: RameanSocket, code: string) {
  let lastSentAt = 0;
  let pendingTimer: number | null = null;
  let pendingData: PlayerInputData | null = null;

  const flush = (data: PlayerInputData) => {
    lastSentAt = performance.now();
    socket.emit('player:input', { code, data });
  };

  const send = (data: PlayerInputData) => {
    const now = performance.now();
    const elapsed = now - lastSentAt;

    if (elapsed >= INPUT_THROTTLE_MS) {
      if (pendingTimer !== null) {
        window.clearTimeout(pendingTimer);
        pendingTimer = null;
      }
      pendingData = null;
      flush(data);
      return;
    }

    // Coalesce rapid updates (e.g., joystick move) so latest state goes out on next tick
    pendingData = data;
    if (pendingTimer === null) {
      pendingTimer = window.setTimeout(() => {
        pendingTimer = null;
        if (pendingData) {
          const next = pendingData;
          pendingData = null;
          flush(next);
        }
      }, INPUT_THROTTLE_MS - elapsed);
    }
  };

  const dispose = () => {
    if (pendingTimer !== null) {
      window.clearTimeout(pendingTimer);
      pendingTimer = null;
    }
    pendingData = null;
  };

  return { send, dispose };
}
