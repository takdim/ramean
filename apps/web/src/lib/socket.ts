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
 * Discrete inputs (button/choice/buzz/text/undo/clear) use an independent channel from
 * continuous joystick and drawing stroke updates so taps and guesses are never dropped.
 * Drawing strokes with the same strokeId merge their points when coalesced so no ink is lost.
 */
export function createInputSender(socket: RameanSocket, code: string) {
  let lastContinuousAt = 0;
  let continuousTimer: number | null = null;
  let pendingContinuous: PlayerInputData | null = null;

  let lastDiscreteAt = 0;

  const isContinuousInput = (data: PlayerInputData): boolean =>
    data.type === 'joystick' || (data.type === 'draw' && data.action === 'stroke');

  const flushContinuous = (data: PlayerInputData) => {
    lastContinuousAt = performance.now();
    socket.emit('player:input', { code, data });
  };

  const mergeContinuous = (
    prev: PlayerInputData | null,
    next: PlayerInputData,
  ): PlayerInputData => {
    if (
      prev &&
      prev.type === 'draw' &&
      prev.action === 'stroke' &&
      next.type === 'draw' &&
      next.action === 'stroke' &&
      prev.strokeId === next.strokeId
    ) {
      return {
        ...prev,
        points: [...prev.points, ...next.points],
        isStart: prev.isStart || next.isStart,
        isEnd: prev.isEnd || next.isEnd,
      };
    }
    return next;
  };

  const send = (data: PlayerInputData) => {
    const now = performance.now();

    if (!isContinuousInput(data)) {
      // Flush any buffered drawing stroke before sending undo/clear/etc.
      if (pendingContinuous && pendingContinuous.type === 'draw' && continuousTimer !== null) {
        window.clearTimeout(continuousTimer);
        continuousTimer = null;
        const buffered = pendingContinuous;
        pendingContinuous = null;
        flushContinuous(buffered);
      }
      if (now - lastDiscreteAt < INPUT_THROTTLE_MS) return;
      lastDiscreteAt = now;
      socket.emit('player:input', { code, data });
      return;
    }

    const elapsed = now - lastContinuousAt;
    const isDifferentStroke =
      pendingContinuous &&
      pendingContinuous.type === 'draw' &&
      pendingContinuous.action === 'stroke' &&
      data.type === 'draw' &&
      data.action === 'stroke' &&
      pendingContinuous.strokeId !== data.strokeId;

    if (isDifferentStroke && pendingContinuous) {
      if (continuousTimer !== null) {
        window.clearTimeout(continuousTimer);
        continuousTimer = null;
      }
      const prevStroke = pendingContinuous;
      pendingContinuous = null;
      flushContinuous(prevStroke);
      pendingContinuous = data;
      continuousTimer = window.setTimeout(() => {
        continuousTimer = null;
        if (pendingContinuous) {
          const next = pendingContinuous;
          pendingContinuous = null;
          flushContinuous(next);
        }
      }, INPUT_THROTTLE_MS + 4);
      return;
    }

    if (elapsed >= INPUT_THROTTLE_MS && !pendingContinuous) {
      if (continuousTimer !== null) {
        window.clearTimeout(continuousTimer);
        continuousTimer = null;
      }
      flushContinuous(data);
      return;
    }

    // Coalesce rapid updates (merging points for the same drawing strokeId)
    pendingContinuous = mergeContinuous(pendingContinuous, data);
    if (continuousTimer === null) {
      const delay = Math.max(4, INPUT_THROTTLE_MS + 2 - elapsed);
      continuousTimer = window.setTimeout(() => {
        continuousTimer = null;
        if (pendingContinuous) {
          const next = pendingContinuous;
          pendingContinuous = null;
          flushContinuous(next);
        }
      }, delay);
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
