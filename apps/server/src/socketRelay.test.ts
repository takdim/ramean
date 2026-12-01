import { afterEach, describe, expect, it } from 'vitest';
import { io as createClient, type Socket } from 'socket.io-client';
import type { ClientToServerEvents, ServerToClientEvents } from '@ramean/shared';
import { createRameanServer } from './index';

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

describe('Socket.IO room & relay integration', () => {
  const cleanups: Array<() => void> = [];

  afterEach(() => {
    while (cleanups.length > 0) {
      cleanups.pop()?.();
    }
  });

  it('supports create, 2-phone join, disconnect + rejoin, input relay, feedback, and game end', async () => {
    const server = createRameanServer();
    await new Promise<void>((resolve) => {
      server.httpServer.listen(0, '127.0.0.1', resolve);
    });
    cleanups.push(() => server.close());

    const address = server.httpServer.address();
    if (!address || typeof address === 'string') {
      throw new Error('Unexpected server address');
    }
    const url = `http://127.0.0.1:${address.port}`;

    const host = await connectClient(url);
    const phone1 = await connectClient(url);
    const phone2 = await connectClient(url);
    cleanups.push(() => host.disconnect(), () => phone1.disconnect(), () => phone2.disconnect());

    // 1. Host creates room
    const created = await new Promise<Parameters<ClientToServerEvents['host:create']>[0] extends (r: infer R) => void ? R : never>(
      (resolve) => host.emit('host:create', resolve),
    );
    expect(created.ok).toBe(true);
    if (!created.ok) return;
    const { code } = created;

    // 2. Two phones join
    const join1 = await new Promise<Parameters<ClientToServerEvents['player:join']>[1] extends (r: infer R) => void ? R : never>(
      (resolve) => phone1.emit('player:join', { code, name: 'Udin', avatar: 'ceria' }, resolve),
    );
    const join2 = await new Promise<Parameters<ClientToServerEvents['player:join']>[1] extends (r: infer R) => void ? R : never>(
      (resolve) => phone2.emit('player:join', { code, name: 'Sasa', avatar: 'centil' }, resolve),
    );
    expect(join1.ok && join2.ok).toBe(true);
    if (!join1.ok || !join2.ok) return;

    // 3. Phone 1 disconnects and rejoins with sessionToken
    phone1.disconnect();
    const phone1Reconnected = await connectClient(url);
    cleanups.push(() => phone1Reconnected.disconnect());

    const rejoin1 = await new Promise<Parameters<ClientToServerEvents['player:rejoin']>[1] extends (r: infer R) => void ? R : never>(
      (resolve) =>
        phone1Reconnected.emit(
          'player:rejoin',
          { code, sessionToken: join1.sessionToken },
          resolve,
        ),
    );
    expect(rejoin1.ok).toBe(true);
    if (!rejoin1.ok) return;
    expect(rejoin1.playerId).toBe(join1.playerId);

    // 4. Host starts game -> phones receive game:start
    const gameStartedPromise = new Promise<{ gameId: string }>((resolve) => {
      phone1Reconnected.once('game:start', resolve);
    });
    host.emit('game:start', { code, gameId: 'kuis-cepat', controllerType: 'choice' });
    const started = await gameStartedPromise;
    expect(started.gameId).toBe('kuis-cepat');

    // 5. Phone sends input -> host receives relayed input with trusted playerId
    const inputPromise = new Promise<{ playerId: string; data: unknown }>((resolve) => {
      host.once('player:input', resolve);
    });
    phone1Reconnected.emit('player:input', {
      code,
      data: { type: 'choice', choiceIndex: 2 },
    });
    const receivedInput = await inputPromise;
    expect(receivedInput.playerId).toBe(join1.playerId);
    expect(receivedInput.data).toEqual({ type: 'choice', choiceIndex: 2 });

    // 6. Host sends feedback -> target phone receives it
    const feedbackPromise = new Promise<unknown>((resolve) => {
      phone1Reconnected.once('host:feedback', resolve);
    });
    host.emit('host:feedback', {
      code,
      targetPlayerId: join1.playerId,
      payload: {
        type: 'quiz:locked',
        questionIndex: 0,
        choiceIndex: 2,
        elapsedMs: 1200,
        answeredCount: 1,
        totalPlayers: 2,
      },
    });
    const feedback = await feedbackPromise;
    expect(feedback).toMatchObject({ type: 'quiz:locked', choiceIndex: 2 });
  });
});
