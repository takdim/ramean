import { io, type Socket } from 'socket.io-client';
import {
  INPUT_THROTTLE_MS,
  type ClientToServerEvents,
  type DrawInputData,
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

type QueuedDrawInput = Extract<DrawInputData, { action: 'stroke' | 'undo' | 'clear' }>;

const DRAW_FLUSH_MS = 24;
const MAX_DRAW_POINTS_PER_PACKET = 64;
const MAX_DRAW_QUEUE_ITEMS = 600;

/**
 * Throttles outgoing controller input to at most 30 msgs/sec (INPUT_THROTTLE_MS) for
 * joystick/discrete streams, while keeping drawing commands (stroke/undo/clear) in a
 * lossless ordered FIFO queue so rapid strokes, Wi-Fi jitter, or brief reconnects never
 * drop ink from the TV/PC canvas.
 */
export function createInputSender(
  socket: Pick<RameanSocket, 'emit' | 'connected'>,
  code: string,
  nowFn: () => number = () => performance.now(),
) {
  let lastJoystickAt = 0;
  let joystickTimer: ReturnType<typeof setTimeout> | null = null;
  let pendingJoystick: PlayerInputData | null = null;

  let lastDiscreteAt = 0;
  const lastButtonPressAt = new Map<string, number>();

  let lastDrawAt = 0;
  let drawTimer: ReturnType<typeof setTimeout> | null = null;
  const drawQueue: QueuedDrawInput[] = [];
  let paused = false;

  const isQueuedDrawInput = (data: PlayerInputData): data is QueuedDrawInput =>
    data.type === 'draw' &&
    (data.action === 'stroke' || data.action === 'undo' || data.action === 'clear');

  const flushJoystick = (data: PlayerInputData) => {
    lastJoystickAt = nowFn();
    socket.emit('player:input', { code, data });
  };

  const drainDrawQueue = () => {
    drawTimer = null;
    if (paused || !socket.connected || drawQueue.length === 0) return;

    const next = drawQueue.shift()!;
    lastDrawAt = nowFn();
    socket.emit('player:input', { code, data: next });

    if (drawQueue.length > 0 && !paused && socket.connected) {
      drawTimer = globalThis.setTimeout(drainDrawQueue, DRAW_FLUSH_MS);
    }
  };

  const scheduleOrDrainDraw = () => {
    if (paused || !socket.connected || drawQueue.length === 0) return;
    if (drawTimer !== null) return;

    const elapsed = nowFn() - lastDrawAt;
    if (elapsed >= DRAW_FLUSH_MS) {
      drainDrawQueue();
    } else {
      const delay = Math.max(4, DRAW_FLUSH_MS - elapsed);
      drawTimer = globalThis.setTimeout(drainDrawQueue, delay);
    }
  };

  const enqueueDraw = (data: QueuedDrawInput) => {
    if (data.action === 'stroke') {
      const tail = drawQueue[drawQueue.length - 1];
      if (
        tail &&
        tail.action === 'stroke' &&
        tail.strokeId === data.strokeId &&
        tail.points.length + data.points.length <= MAX_DRAW_POINTS_PER_PACKET
      ) {
        tail.points = [...tail.points, ...data.points];
        if (data.isStart) tail.isStart = true;
        if (data.isEnd) tail.isEnd = true;
      } else {
        if (drawQueue.length >= MAX_DRAW_QUEUE_ITEMS) {
          drawQueue.shift();
        }
        drawQueue.push({
          ...data,
          points: [...data.points],
        });
      }
    } else {
      if (drawQueue.length >= MAX_DRAW_QUEUE_ITEMS) {
        drawQueue.shift();
      }
      drawQueue.push({ ...data });
    }

    scheduleOrDrainDraw();
  };

  const send = (data: PlayerInputData) => {
    const now = nowFn();

    // Lossless ordered queue for drawing strokes, undo, and clear
    if (isQueuedDrawInput(data)) {
      enqueueDraw(data);
      return;
    }

    // Other draw events (pick_word / react) bypass the continuous throttle
    if (data.type === 'draw') {
      if (!paused && socket.connected) {
        socket.emit('player:input', { code, data });
      }
      return;
    }

    // Button inputs are stateful (press/release pairs): NEVER drop a release (`pressed: false`)
    // and never throttle across different buttonIds (e.g. left thumb moving while right thumb rotates).
    if (data.type === 'button') {
      if (!data.pressed) {
        lastButtonPressAt.delete(data.buttonId);
        socket.emit('player:input', { code, data });
        return;
      }
      const prevPress = lastButtonPressAt.get(data.buttonId) ?? 0;
      if (now - prevPress < 12) return;
      lastButtonPressAt.set(data.buttonId, now);
      socket.emit('player:input', { code, data });
      return;
    }

    if (data.type !== 'joystick') {
      if (now - lastDiscreteAt < INPUT_THROTTLE_MS) return;
      lastDiscreteAt = now;
      socket.emit('player:input', { code, data });
      return;
    }

    const elapsed = now - lastJoystickAt;
    if (elapsed >= INPUT_THROTTLE_MS && !pendingJoystick) {
      if (joystickTimer !== null) {
        globalThis.clearTimeout(joystickTimer);
        joystickTimer = null;
      }
      flushJoystick(data);
      return;
    }

    pendingJoystick = data;
    if (joystickTimer === null) {
      const delay = Math.max(4, INPUT_THROTTLE_MS + 2 - elapsed);
      joystickTimer = globalThis.setTimeout(() => {
        joystickTimer = null;
        if (pendingJoystick) {
          const next = pendingJoystick;
          pendingJoystick = null;
          flushJoystick(next);
        }
      }, delay);
    }
  };

  const setPaused = (nextPaused: boolean) => {
    paused = nextPaused;
    if (paused) {
      if (drawTimer !== null) {
        globalThis.clearTimeout(drawTimer);
        drawTimer = null;
      }
      return;
    }
    scheduleOrDrainDraw();
  };

  const dispose = () => {
    if (joystickTimer !== null) {
      globalThis.clearTimeout(joystickTimer);
      joystickTimer = null;
    }
    if (drawTimer !== null) {
      globalThis.clearTimeout(drawTimer);
      drawTimer = null;
    }
    pendingJoystick = null;
    drawQueue.length = 0;
  };

  return { send, setPaused, dispose };
}
