import { afterEach, describe, expect, it } from 'vitest';
import { io as createClient, type Socket } from 'socket.io-client';
import {
  HOST_DISCONNECT_EXPIRY_MS,
  MAX_PLAYERS,
  ROOM_IDLE_EXPIRY_MS,
  type ClientToServerEvents,
  type HostCreateResponse,
  type HostReclaimResponse,
  type PlayerJoinResponse,
  type PlayerRejoinResponse,
  type RoomCloseReason,
  type RoomSnapshot,
  type ServerToClientEvents,
} from '@ramean/shared';
import { createRameanServer } from './index';
import { RoomManager } from './roomManager';

type ClientSocket = Socket<ServerToClientEvents, ClientToServerEvents>;

function connectClient(url: string): Promise<ClientSocket> {
  return new Promise((resolve, reject) => {
    const client: ClientSocket = createClient(url, {
      transports: ['websocket'],
      forceNew: true,
    });
    client.once('connect', () => resolve(client));
    client.once('connect_error', reject);
  });
}

function waitForLobbyUpdate(
  socket: ClientSocket,
  predicate: (room: RoomSnapshot) => boolean,
  timeoutMs = 2000,
): Promise<RoomSnapshot> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      socket.off('lobby:update', handler);
      reject(new Error('Timed out waiting for matching lobby:update'));
    }, timeoutMs);

    const handler = ({ room }: { room: RoomSnapshot }) => {
      if (predicate(room)) {
        clearTimeout(timer);
        socket.off('lobby:update', handler);
        resolve(room);
      }
    };

    socket.on('lobby:update', handler);
  });
}

describe('Reliability & edge-case scenarios', () => {
  const cleanups: Array<() => void> = [];

  afterEach(() => {
    while (cleanups.length > 0) {
      cleanups.pop()?.();
    }
  });

  async function startTestServer() {
    const server = createRameanServer();
    await new Promise<void>((resolve) => {
      server.httpServer.listen(0, '127.0.0.1', resolve);
    });
    cleanups.push(() => server.close());
    const addr = server.httpServer.address();
    if (!addr || typeof addr === 'string') throw new Error('Unexpected address');
    return { server, url: `http://127.0.0.1:${addr.port}` };
  }

  it('notifies phones when host disconnects mid-game and restores on host reclaim', async () => {
    const { url } = await startTestServer();
    const host = await connectClient(url);
    const phone1 = await connectClient(url);
    const phone2 = await connectClient(url);
    cleanups.push(() => host.disconnect(), () => phone1.disconnect(), () => phone2.disconnect());

    const created = await new Promise<HostCreateResponse>((resolve) =>
      host.emit('host:create', resolve),
    );
    expect(created.ok).toBe(true);
    if (!created.ok) return;

    const { code, hostToken } = created;
    const j1 = await new Promise<PlayerJoinResponse>((resolve) =>
      phone1.emit('player:join', { code, name: 'Udin', avatar: 'ceria' }, resolve),
    );
    const j2 = await new Promise<PlayerJoinResponse>((resolve) =>
      phone2.emit('player:join', { code, name: 'Sasa', avatar: 'centil' }, resolve),
    );
    expect(j1.ok && j2.ok).toBe(true);
    if (!j1.ok || !j2.ok) return;

    // Start game
    const startedPromise = waitForLobbyUpdate(phone1, (r) => r.state === 'playing');
    host.emit('game:start', { code, gameId: 'dorong-dorongan', controllerType: 'joystick+button' });
    await startedPromise;

    // Host disconnects mid-game -> phones see hostConnected: false (triggers 60s pause UI)
    const hostLostPromise = waitForLobbyUpdate(
      phone1,
      (r) => r.state === 'playing' && !r.hostConnected,
    );
    host.disconnect();
    const pausedRoom = await hostLostPromise;
    expect(pausedRoom.hostConnected).toBe(false);

    // New host socket reclaims with hostToken -> phones see hostConnected: true again
    const host2 = await connectClient(url);
    cleanups.push(() => host2.disconnect());
    const hostBackPromise = waitForLobbyUpdate(phone1, (r) => r.hostConnected === true);

    const reclaimed = await new Promise<HostReclaimResponse>((resolve) =>
      host2.emit('host:reclaim', { code, hostToken }, resolve),
    );
    expect(reclaimed.ok).toBe(true);
    await hostBackPromise;

    // Input relay works seamlessly with the reclaimed host
    const inputPromise = new Promise<{ playerId: string }>((resolve) =>
      host2.once('player:input', resolve),
    );
    phone1.emit('player:input', { code, data: { type: 'button', buttonId: 'push', pressed: true } });
    const received = await inputPromise;
    expect(received.playerId).toBe(j1.playerId);
  });

  it('handles wrong code, duplicate name, full room (9th rejected), and mid-game player leave', async () => {
    const { url } = await startTestServer();
    const host = await connectClient(url);
    cleanups.push(() => host.disconnect());

    const created = await new Promise<HostCreateResponse>((resolve) =>
      host.emit('host:create', resolve),
    );
    expect(created.ok).toBe(true);
    if (!created.ok) return;
    const { code } = created;

    // Wrong room code -> ROOM_NOT_FOUND
    const probe = await connectClient(url);
    cleanups.push(() => probe.disconnect());
    const wrongRes = await new Promise<PlayerJoinResponse>((resolve) =>
      probe.emit('player:join', { code: 'ZZZZ', name: 'Tamu', avatar: 'ceria' }, resolve),
    );
    expect(wrongRes.ok).toBe(false);
    if (!wrongRes.ok) expect(wrongRes.errorCode).toBe('ROOM_NOT_FOUND');

    // Fill room to MAX_PLAYERS (8) including duplicate nickname
    const clients: Array<{ socket: ClientSocket; sessionToken: string; playerId: string }> = [];
    for (let i = 0; i < MAX_PLAYERS; i += 1) {
      const sock = await connectClient(url);
      cleanups.push(() => sock.disconnect());
      const reqName = i < 2 ? 'Bimo' : `Pemain${i + 1}`;
      const res = await new Promise<PlayerJoinResponse>((resolve) =>
        sock.emit('player:join', { code, name: reqName, avatar: 'kaget' }, resolve),
      );
      expect(res.ok).toBe(true);
      if (res.ok) {
        if (i === 1) {
          const second = res.room.players.find((p) => p.id === res.playerId);
          expect(second?.name).toBe('Bimo2');
        }
        clients.push({ socket: sock, sessionToken: res.sessionToken, playerId: res.playerId });
      }
    }

    // 9th player is rejected with ROOM_FULL
    const overflow = await new Promise<PlayerJoinResponse>((resolve) =>
      probe.emit('player:join', { code, name: 'KeSembilan', avatar: 'hype' }, resolve),
    );
    expect(overflow.ok).toBe(false);
    if (!overflow.ok) expect(overflow.errorCode).toBe('ROOM_FULL');

    // Start game, then 1 player leaves mid-game -> host sees 7 players left
    host.emit('game:start', { code, gameId: 'rebut-receh', controllerType: 'joystick' });
    const leaveUpdate = waitForLobbyUpdate(host, (r) => r.players.length === MAX_PLAYERS - 1);
    const leaver = clients[0]!;
    leaver.socket.emit('player:leave', { code, sessionToken: leaver.sessionToken });
    const afterLeave = await leaveUpdate;
    expect(afterLeave.players.some((p) => p.id === leaver.playerId)).toBe(false);

    // Another player disconnects and rejoins mid-game with sessionToken
    const reconnector = clients[1]!;
    reconnector.socket.disconnect();
    const freshSock = await connectClient(url);
    cleanups.push(() => freshSock.disconnect());
    const rejoinRes = await new Promise<PlayerRejoinResponse>((resolve) =>
      freshSock.emit(
        'player:rejoin',
        { code, sessionToken: reconnector.sessionToken },
        resolve,
      ),
    );
    expect(rejoinRes.ok).toBe(true);
    if (rejoinRes.ok) {
      expect(rejoinRes.playerId).toBe(reconnector.playerId);
      expect(rejoinRes.room.state).toBe('playing');
    }

    // Host closes room -> phones receive room:closed
    const closedPromise = new Promise<{ reason: RoomCloseReason }>((resolve) =>
      freshSock.once('room:closed', resolve),
    );
    host.emit('host:close', { code });
    const closed = await closedPromise;
    expect(closed.reason).toBe('host_closed');
  });

  it('expires rooms deterministically on host timeout (>10m) and idle timeout (>30m)', () => {
    let now = 5_000_000;
    const closedEvents: Array<{ code: string; reason: RoomCloseReason }> = [];
    const manager = new RoomManager(() => now, {
      onRoomClosed: (code, reason) => closedEvents.push({ code, reason }),
    });

    const roomA = manager.createRoom('host-a');
    const roomB = manager.createRoom('host-b');

    // Host A disconnects; Room B stays active host but idle
    manager.handleDisconnect('host-a');

    now += HOST_DISCONNECT_EXPIRY_MS + 1_000;
    manager.sweep();
    expect(closedEvents).toEqual([{ code: roomA.code, reason: 'host_timeout' }]);
    expect(manager.getSnapshot(roomB.code)).not.toBeNull();

    now += ROOM_IDLE_EXPIRY_MS;
    manager.sweep();
    expect(closedEvents).toContainEqual({ code: roomB.code, reason: 'idle_timeout' });
  });
});
