import { describe, expect, it, vi } from 'vitest';
import {
  HOST_DISCONNECT_EXPIRY_MS,
  MAX_PLAYERS,
  PLAYER_RECONNECT_GRACE_MS,
  ROOM_CODE_ALPHABET,
  ROOM_CODE_LENGTH,
  ROOM_IDLE_EXPIRY_MS,
} from '@ramean/shared';
import { RoomManager } from './roomManager';
import { SlidingWindowRateLimiter } from './rateLimit';

describe('RoomManager', () => {
  it('creates rooms with valid 4-char unambiguous codes', () => {
    const manager = new RoomManager();
    const seen = new Set<string>();

    for (let i = 0; i < 40; i += 1) {
      const { code, room } = manager.createRoom(`host-${i}`);
      expect(code).toHaveLength(ROOM_CODE_LENGTH);
      expect(room.code).toBe(code);
      expect(room.state).toBe('lobby');
      expect(room.hostConnected).toBe(true);
      expect(seen.has(code)).toBe(false);
      seen.add(code);

      for (const ch of code) {
        expect(ROOM_CODE_ALPHABET.includes(ch)).toBe(true);
      }
      expect(code).not.toMatch(/[O0I1]/);
    }
  });

  it('joins players, sanitizes nicknames, deduplicates names, and blocks profanity', () => {
    const manager = new RoomManager();
    const { code } = manager.createRoom('host-1');

    const p1 = manager.joinRoom(code.toLowerCase(), '  Bimo <script> ', 'kaget', 'sock-1');
    expect(p1.ok).toBe(true);
    if (!p1.ok) return;
    expect(p1.room.players[0]!.name).toBe('Bimo script');

    // Duplicate name (case-insensitive) gets auto-numbered
    const p2 = manager.joinRoom(code, 'bimo script', 'ceria', 'sock-2');
    expect(p2.ok).toBe(true);
    if (!p2.ok) return;
    expect(p2.room.players[1]!.name).toBe('bimo script2');
    expect(p2.room.players[1]!.name.length).toBeLessThanOrEqual(12);

    // 12-char duplicate name truncates to stay <= 12 chars
    const p3 = manager.joinRoom(code, 'SuperLongNamExtra', 'hype', 'sock-3');
    const p4 = manager.joinRoom(code, 'SuperLongNam', 'malu', 'sock-4');
    expect(p3.ok && p4.ok).toBe(true);
    if (!p3.ok || !p4.ok) return;
    expect(p3.room.players[2]!.name).toBe('SuperLongNam');
    expect(p4.room.players[3]!.name).toBe('SuperLongNa2');
    expect(p4.room.players[3]!.name.length).toBe(12);

    // Profanity is rejected
    const bad = manager.joinRoom(code, 'bangsat', 'ceria', 'sock-3');
    expect(bad.ok).toBe(false);
    if (!bad.ok) {
      expect(bad.errorCode).toBe('INVALID_NAME');
    }

    // Empty name is rejected
    const empty = manager.joinRoom(code, '   ', 'ceria', 'sock-4');
    expect(empty.ok).toBe(false);
  });

  it('rejects joining a full room (> 8 players)', () => {
    const manager = new RoomManager();
    const { code } = manager.createRoom('host-1');

    for (let i = 1; i <= MAX_PLAYERS; i += 1) {
      const res = manager.joinRoom(code, `Pemain${i}`, 'ceria', `sock-${i}`);
      expect(res.ok).toBe(true);
    }

    const overflow = manager.joinRoom(code, 'Pemain9', 'hype', 'sock-9');
    expect(overflow.ok).toBe(false);
    if (!overflow.ok) {
      expect(overflow.errorCode).toBe('ROOM_FULL');
    }
  });

  it('reserves disconnected player slot for 60s and restores on rejoin, then expires after 60s', () => {
    let now = 1_000_000;
    const manager = new RoomManager(() => now);
    const { code } = manager.createRoom('host-1');

    const joined = manager.joinRoom(code, 'Sasa', 'centil', 'sock-1');
    expect(joined.ok).toBe(true);
    if (!joined.ok) return;

    // Disconnect player
    manager.handleDisconnect('sock-1');
    const afterDisc = manager.getSnapshot(code);
    expect(afterDisc?.players).toHaveLength(1);
    expect(afterDisc?.players[0]!.connected).toBe(false);

    // Rejoin at +59s succeeds and keeps exact playerId & name
    now += PLAYER_RECONNECT_GRACE_MS - 1_000;
    const rejoined = manager.rejoinRoom(code, joined.sessionToken, 'sock-1-new');
    expect(rejoined.ok).toBe(true);
    if (!rejoined.ok) return;
    expect(rejoined.playerId).toBe(joined.playerId);
    expect(rejoined.room.players[0]!.connected).toBe(true);
    expect(rejoined.room.players[0]!.name).toBe('Sasa');

    // Disconnect again and wait > 60s
    manager.handleDisconnect('sock-1-new');
    now += PLAYER_RECONNECT_GRACE_MS + 1_000;
    manager.sweep();

    expect(manager.getSnapshot(code)?.players).toHaveLength(0);

    const lateRejoin = manager.rejoinRoom(code, joined.sessionToken, 'sock-1-late');
    expect(lateRejoin.ok).toBe(false);
    if (!lateRejoin.ok) {
      expect(lateRejoin.errorCode).toBe('SESSION_EXPIRED');
    }
  });

  it('expires room when host is gone > 10 min, and allows host reclaim before 10 min', () => {
    let now = 2_000_000;
    const onRoomClosed = vi.fn();
    const manager = new RoomManager(() => now, { onRoomClosed });
    const { code, hostToken } = manager.createRoom('host-1');

    // Host disconnects
    manager.handleDisconnect('host-1');
    expect(manager.getSnapshot(code)?.hostConnected).toBe(false);

    // Host reclaims at +5 min
    now += 5 * 60_000;
    const reclaimed = manager.reclaimHost(code, hostToken, 'host-2');
    expect(reclaimed.ok).toBe(true);
    expect(manager.getSnapshot(code)?.hostConnected).toBe(true);

    // Host disconnects again and stays away > 10 min
    manager.handleDisconnect('host-2');
    now += HOST_DISCONNECT_EXPIRY_MS + 1_000;
    manager.sweep();

    expect(manager.getSnapshot(code)).toBeNull();
    expect(onRoomClosed).toHaveBeenCalledWith(code, 'host_timeout', expect.any(String));
  });

  it('expires room after 30 min of inactivity', () => {
    let now = 3_000_000;
    const onRoomClosed = vi.fn();
    const manager = new RoomManager(() => now, { onRoomClosed });
    const { code } = manager.createRoom('host-1');

    now += ROOM_IDLE_EXPIRY_MS - 1_000;
    manager.sweep();
    expect(manager.getSnapshot(code)).not.toBeNull();

    now += 2_000;
    manager.sweep();
    expect(manager.getSnapshot(code)).toBeNull();
    expect(onRoomClosed).toHaveBeenCalledWith(code, 'idle_timeout', expect.any(String));
  });
});

describe('SlidingWindowRateLimiter', () => {
  it('blocks requests exceeding the window limit and resets after window', () => {
    let now = 10_000;
    const limiter = new SlidingWindowRateLimiter(3, 1_000, () => now);

    expect(limiter.allow('ip-1')).toBe(true);
    expect(limiter.allow('ip-1')).toBe(true);
    expect(limiter.allow('ip-1')).toBe(true);
    expect(limiter.allow('ip-1')).toBe(false);

    // Different IP is unaffected
    expect(limiter.allow('ip-2')).toBe(true);

    // After window passes, ip-1 is allowed again
    now += 1_001;
    expect(limiter.allow('ip-1')).toBe(true);
  });
});
