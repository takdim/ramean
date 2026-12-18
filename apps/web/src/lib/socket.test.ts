import { afterEach, describe, expect, it, vi } from 'vitest';
import type { PlayerInputData } from '@ramean/shared';
import { createInputSender } from './socket';

describe('createInputSender lossless drawing queue', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('merges points within the same strokeId and preserves rapid distinct strokes and undo in FIFO order', () => {
    vi.useFakeTimers();
    let now = 1000;
    const emitted: PlayerInputData[] = [];
    const fakeSocket = {
      connected: true,
      emit: (_event: string, payload: { code: string; data: PlayerInputData }) => {
        emitted.push(payload.data);
      },
    };

    const sender = createInputSender(fakeSocket as never, 'ABCD', () => now);

    // Stroke 1 start (emitted immediately)
    sender.send({
      type: 'draw',
      action: 'stroke',
      strokeId: '0-1',
      color: '#111111',
      size: 0.015,
      points: [[0.1, 0.1]],
      isStart: true,
    });
    expect(emitted.length).toBe(1);

    // Rapid moves + end on stroke 1 (coalesced together in queue)
    now += 5;
    sender.send({
      type: 'draw',
      action: 'stroke',
      strokeId: '0-1',
      color: '#111111',
      size: 0.015,
      points: [[0.2, 0.2]],
    });
    now += 5;
    sender.send({
      type: 'draw',
      action: 'stroke',
      strokeId: '0-1',
      color: '#111111',
      size: 0.015,
      points: [[0.3, 0.3]],
      isEnd: true,
    });

    // Immediate quick stroke 2 + stroke 3 + undo within 15ms
    now += 4;
    sender.send({
      type: 'draw',
      action: 'stroke',
      strokeId: '0-2',
      color: '#EF4444',
      size: 0.015,
      points: [[0.4, 0.4]],
      isStart: true,
      isEnd: true,
    });
    now += 4;
    sender.send({
      type: 'draw',
      action: 'stroke',
      strokeId: '0-3',
      color: '#2563EB',
      size: 0.015,
      points: [[0.5, 0.5]],
      isStart: true,
      isEnd: true,
    });
    now += 2;
    sender.send({ type: 'draw', action: 'undo' });

    // Advance timers so FIFO queue drains completely
    for (let i = 0; i < 6; i += 1) {
      now += 30;
      vi.advanceTimersByTime(30);
    }

    expect(emitted.length).toBe(5);
    expect(emitted[0]).toMatchObject({ action: 'stroke', strokeId: '0-1', points: [[0.1, 0.1]] });
    expect(emitted[1]).toMatchObject({
      action: 'stroke',
      strokeId: '0-1',
      points: [
        [0.2, 0.2],
        [0.3, 0.3],
      ],
      isEnd: true,
    });
    expect(emitted[2]).toMatchObject({ action: 'stroke', strokeId: '0-2', points: [[0.4, 0.4]] });
    expect(emitted[3]).toMatchObject({ action: 'stroke', strokeId: '0-3', points: [[0.5, 0.5]] });
    expect(emitted[4]).toEqual({ type: 'draw', action: 'undo' });

    sender.dispose();
  });

  it('buffers strokes while paused during disconnect/rejoin and flushes in order once unpaused', () => {
    vi.useFakeTimers();
    let now = 2000;
    const emitted: PlayerInputData[] = [];
    const fakeSocket = {
      connected: false,
      emit: (_event: string, payload: { code: string; data: PlayerInputData }) => {
        emitted.push(payload.data);
      },
    };

    const sender = createInputSender(fakeSocket as never, 'WXYZ', () => now);
    sender.setPaused(true);

    sender.send({
      type: 'draw',
      action: 'stroke',
      strokeId: '1-1',
      color: '#111111',
      size: 0.015,
      points: [[0.2, 0.2]],
      isStart: true,
    });
    sender.send({
      type: 'draw',
      action: 'stroke',
      strokeId: '1-1',
      color: '#111111',
      size: 0.015,
      points: [[0.6, 0.6]],
      isEnd: true,
    });

    // Nothing emitted while disconnected/paused
    expect(emitted.length).toBe(0);

    // Socket reconnects and player:rejoin finishes
    fakeSocket.connected = true;
    now += 100;
    sender.setPaused(false);

    expect(emitted.length).toBe(1);
    expect(emitted[0]).toMatchObject({
      action: 'stroke',
      strokeId: '1-1',
      points: [
        [0.2, 0.2],
        [0.6, 0.6],
      ],
      isStart: true,
      isEnd: true,
    });

    sender.dispose();
  });

  it('never drops button release events on fast taps or simultaneous two-thumb presses (Tetris DAS regression)', () => {
    let now = 5000;
    const emitted: PlayerInputData[] = [];
    const fakeSocket = {
      connected: true,
      emit: (_event: string, payload: { code: string; data: PlayerInputData }) => {
        emitted.push(payload.data);
      },
    };

    const sender = createInputSender(fakeSocket as never, 'TETR', () => now);

    // Quick tap on right (< 33ms)
    sender.send({ type: 'button', buttonId: 'right', pressed: true });
    now += 8;
    sender.send({ type: 'button', buttonId: 'right', pressed: false });

    // Two-thumb overlap: press right, tap rotate_cw 5ms later, release right 5ms later
    now += 10;
    sender.send({ type: 'button', buttonId: 'right', pressed: true });
    now += 5;
    sender.send({ type: 'button', buttonId: 'rotate_cw', pressed: true });
    now += 5;
    sender.send({ type: 'button', buttonId: 'right', pressed: false });

    expect(emitted).toEqual([
      { type: 'button', buttonId: 'right', pressed: true },
      { type: 'button', buttonId: 'right', pressed: false },
      { type: 'button', buttonId: 'right', pressed: true },
      { type: 'button', buttonId: 'rotate_cw', pressed: true },
      { type: 'button', buttonId: 'right', pressed: false },
    ]);

    sender.dispose();
  });
});
