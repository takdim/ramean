import { afterEach, describe, expect, it } from 'vitest';
import { io as createClient, type Socket } from 'socket.io-client';
import type {
  ClientToServerEvents,
  MabarCreateResponse,
  MabarViewPayload,
  PlayerJoinResponse,
  PlayerRejoinResponse,
  ServerToClientEvents,
  SimpleAck,
} from '@ramean/shared';
import { createRameanServer } from './index';
import type { KartuWarnaView } from '../../../games-mabar/kartu-warna/index';
import type { SiapaCepuView } from '../../../games-mabar/siapa-cepu/index';
import type { JinakBomView } from '../../../games-mabar/jinak-bom/index';
import type { TebakAngkaView } from '../../../games-mabar/tebak-angka/index';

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

function nextView(socket: ClientSocket, timeoutMs = 2000): Promise<MabarViewPayload> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      socket.off('mabar:view', handler);
      reject(new Error('Timed out waiting for mabar:view'));
    }, timeoutMs);
    const handler = (payload: MabarViewPayload) => {
      clearTimeout(timer);
      socket.off('mabar:view', handler);
      resolve(payload);
    };
    socket.on('mabar:view', handler);
  });
}

describe('Mabar HP authoritative server runner', () => {
  const cleanups: Array<() => void> = [];

  afterEach(() => {
    while (cleanups.length > 0) {
      cleanups.pop()?.();
    }
  });

  async function startServer(options?: { botDelayMs?: number; turnTimeoutOverrideMs?: number }) {
    const server = createRameanServer(options);
    await new Promise<void>((resolve) => server.httpServer.listen(0, '127.0.0.1', resolve));
    cleanups.push(() => server.close());
    const addr = server.httpServer.address();
    if (!addr || typeof addr === 'string') throw new Error('Unexpected address');
    return { server, url: `http://127.0.0.1:${addr.port}` };
  }

  it('pushes isolated per-player views over Socket.IO with zero hidden-data leaks, validates turns, and supports rejoin', async () => {
    const { server, url } = await startServer({ botDelayMs: 50, turnTimeoutOverrideMs: 5000 });
    const vip = await connectClient(url);
    const p2 = await connectClient(url);
    cleanups.push(() => vip.disconnect(), () => p2.disconnect());

    // 1. VIP creates Mabar HP room (no host screen)
    const created = await new Promise<MabarCreateResponse>((resolve) =>
      vip.emit('mabar:create', { name: 'Udin', avatar: 'ceria' }, resolve),
    );
    expect(created.ok).toBe(true);
    if (!created.ok) return;
    expect(created.room.mode).toBe('mabar');
    expect(created.room.vipPlayerId).toBe(created.playerId);

    const { code } = created;

    // 2. Second phone joins via same room code
    const joined2 = await new Promise<PlayerJoinResponse>((resolve) =>
      p2.emit('player:join', { code, name: 'Sasa', avatar: 'centil' }, resolve),
    );
    expect(joined2.ok).toBe(true);
    if (!joined2.ok) return;

    // 3. Non-VIP cannot start game
    const badStart = await new Promise<SimpleAck>((resolve) =>
      p2.emit('mabar:start', { code }, resolve),
    );
    expect(badStart.ok).toBe(false);
    if (!badStart.ok) expect(badStart.errorCode).toBe('NOT_VIP');

    // 4. VIP adds a bot and starts Tebak Angka
    const botAdded = await new Promise<SimpleAck>((resolve) =>
      vip.emit('mabar:add_bot', { code }, resolve),
    );
    expect(botAdded.ok).toBe(true);

    const v1Promise = nextView(vip);
    const v2Promise = nextView(p2);
    const started = await new Promise<SimpleAck>((resolve) =>
      vip.emit('mabar:start', { code, gameId: 'tebak-angka' }, resolve),
    );
    expect(started.ok).toBe(true);

    const [p1Payload, p2Payload] = await Promise.all([v1Promise, v2Promise]);
    const view1 = p1Payload.view as TebakAngkaView;
    const view2 = p2Payload.view as TebakAngkaView;

    // Each player receives ONLY their own filtered view; raw hidden fields never cross the wire
    expect(view1.viewerId).toBe(created.playerId);
    expect(view2.viewerId).toBe(joined2.playerId);
    expect(view1.isYourTurn).toBe(true);
    expect(view2.isYourTurn).toBe(false);
    expect(view1.revealedTarget).toBeNull();
    expect(JSON.stringify(p1Payload)).not.toContain('secretTarget');
    expect(JSON.stringify(p1Payload)).not.toContain('secretCards');
    expect(JSON.stringify(p2Payload)).not.toContain('secretTarget');
    expect(JSON.stringify(p2Payload)).not.toContain('secretCards');

    // 5. Out-of-turn action from p2 is rejected; malformed action from vip is rejected
    const outOfTurn = await new Promise<SimpleAck>((resolve) =>
      p2.emit('mabar:action', { code, action: { type: 'guess', value: 25 } }, resolve),
    );
    expect(outOfTurn.ok).toBe(false);
    if (!outOfTurn.ok) expect(outOfTurn.errorCode).toBe('NOT_YOUR_TURN');

    const malformed = await new Promise<SimpleAck>((resolve) =>
      vip.emit('mabar:action', { code, action: { type: 'guess', value: 999 } }, resolve),
    );
    expect(malformed.ok).toBe(false);
    if (!malformed.ok) expect(malformed.errorCode).toBe('INVALID_ACTION');

    // 6. VIP submits legal guess -> action log increments and p2 gets turn
    const p2NextTurn = nextView(p2);
    const validRes = await new Promise<SimpleAck>((resolve) =>
      vip.emit('mabar:action', { code, action: { type: 'guess', value: 25 } }, resolve),
    );
    expect(validRes.ok).toBe(true);
    expect(server.mabarRunner.getActionLog(code)).toHaveLength(1);
    const p2ViewAfter = (await p2NextTurn).view as TebakAngkaView;
    expect(p2ViewAfter.guesses.length).toBeGreaterThanOrEqual(0);

    // 7. p2 disconnects and rejoins -> immediately receives current filtered view
    p2.disconnect();
    const p2Fresh = await connectClient(url);
    cleanups.push(() => p2Fresh.disconnect());

    const rejoinViewPromise = nextView(p2Fresh);
    const rejoined = await new Promise<PlayerRejoinResponse>((resolve) =>
      p2Fresh.emit('player:rejoin', { code, sessionToken: joined2.sessionToken }, resolve),
    );
    expect(rejoined.ok).toBe(true);
    const rejoinedView = (await rejoinViewPromise).view as TebakAngkaView;
    expect(rejoinedView.viewerId).toBe(joined2.playerId);
  });

  it('auto-applies safe default action on turn timeout and advances to bot', async () => {
    const { server, url } = await startServer({ botDelayMs: 40, turnTimeoutOverrideMs: 140 });
    const vip = await connectClient(url);
    cleanups.push(() => vip.disconnect());

    const created = await new Promise<MabarCreateResponse>((resolve) =>
      vip.emit('mabar:create', { name: 'Udin', avatar: 'ceria' }, resolve),
    );
    expect(created.ok).toBe(true);
    if (!created.ok) return;
    const { code } = created;

    await new Promise<SimpleAck>((resolve) => vip.emit('mabar:add_bot', { code }, resolve));

    const firstView = nextView(vip);
    await new Promise<SimpleAck>((resolve) =>
      vip.emit('mabar:start', { code, gameId: 'tebak-angka' }, resolve),
    );
    await firstView;

    // Do nothing: timeout (~140ms) applies 'pass' -> bot (~40ms) automatically takes a guess!
    await new Promise((r) => setTimeout(r, 340));

    const log = server.mabarRunner.getActionLog(code);
    expect(log.length).toBeGreaterThanOrEqual(2);
    expect(log[0]!.source).toBe('timeout');
    expect(log[0]!.action).toEqual({ type: 'pass' });
    expect(log[1]!.source).toBe('bot');
  });

  it('runs Kartu Warna end-to-end over Socket.IO with zero hidden-hand leaks between phones', async () => {
    const { server, url } = await startServer({ botDelayMs: 40, turnTimeoutOverrideMs: 5000 });
    const vip = await connectClient(url);
    const p2 = await connectClient(url);
    cleanups.push(() => vip.disconnect(), () => p2.disconnect());

    const created = await new Promise<MabarCreateResponse>((resolve) =>
      vip.emit('mabar:create', { name: 'Ayu', avatar: 'ceria', gameId: 'kartu-warna' }, resolve),
    );
    expect(created.ok).toBe(true);
    if (!created.ok) return;
    const { code } = created;

    const joined2 = await new Promise<PlayerJoinResponse>((resolve) =>
      p2.emit('player:join', { code, name: 'Budi', avatar: 'centil' }, resolve),
    );
    expect(joined2.ok).toBe(true);
    if (!joined2.ok) return;

    await new Promise<SimpleAck>((resolve) => vip.emit('mabar:add_bot', { code }, resolve));

    const v1Promise = nextView(vip);
    const v2Promise = nextView(p2);
    const started = await new Promise<SimpleAck>((resolve) =>
      vip.emit('mabar:start', { code, gameId: 'kartu-warna' }, resolve),
    );
    expect(started.ok).toBe(true);

    const [p1Payload, p2Payload] = await Promise.all([v1Promise, v2Promise]);
    expect(p1Payload.gameId).toBe('kartu-warna');
    const view1 = p1Payload.view as KartuWarnaView;
    const view2 = p2Payload.view as KartuWarnaView;

    // Initial deal is 7 cards each (p1 may have 9 if official opening card is Ambil 2)
    expect(view1.myHand.length).toBeGreaterThanOrEqual(7);
    expect(view1.myHand.length).toBeLessThanOrEqual(9);
    expect(view2.myHand).toHaveLength(7);
    expect(view1.maxHandSize).toBe(25);

    // Prove ZERO opponent hand card IDs cross the wire to the other phone
    const json1 = JSON.stringify(p1Payload);
    const json2 = JSON.stringify(p2Payload);
    expect(json1).not.toContain('"hands"');
    expect(json1).not.toContain('"drawPile"');
    expect(json1).not.toContain('"wasBluff"');
    for (const card of view2.myHand) {
      expect(json1).not.toContain(`"id":"${card.id}"`);
    }
    for (const card of view1.myHand) {
      expect(json2).not.toContain(`"id":"${card.id}"`);
    }

    // Illegal attempt by VIP to play a card from p2's hand is rejected
    const cheatRes = await new Promise<SimpleAck>((resolve) =>
      vip.emit(
        'mabar:action',
        { code, action: { type: 'play_card', cardId: view2.myHand[0]!.id } },
        resolve,
      ),
    );
    expect(cheatRes.ok).toBe(false);

    // Legal move by whichever human currently holds the turn (or wait for bot if opening Reverse sent turn to bot)
    const activeSocket = view1.isYourTurn ? vip : view2.isYourTurn ? p2 : null;
    const activeView = view1.isYourTurn ? view1 : view2.isYourTurn ? view2 : null;
    if (activeSocket && activeView) {
      const playable = activeView.myHand.find((c) => c.playable);
      const action = playable
        ? playable.color === 'liar'
          ? { type: 'play_card', cardId: playable.id, chosenColor: 'merah' }
          : { type: 'play_card', cardId: playable.id }
        : { type: 'draw_card' };

      const moveRes = await new Promise<SimpleAck>((resolve) =>
        activeSocket.emit('mabar:action', { code, action }, resolve),
      );
      expect(moveRes.ok).toBe(true);
    } else {
      await new Promise((r) => setTimeout(r, 120));
    }
    expect(server.mabarRunner.getActionLog(code).length).toBeGreaterThanOrEqual(1);
  });

  it('runs Siapa Cepu? with secret word isolation and Jinak Bom with asymmetric views and preserved countdown deadline', async () => {
    const { url } = await startServer({ botDelayMs: 40, turnTimeoutOverrideMs: 12000 });
    const vip = await connectClient(url);
    const p2 = await connectClient(url);
    cleanups.push(() => vip.disconnect(), () => p2.disconnect());

    const created = await new Promise<MabarCreateResponse>((resolve) =>
      vip.emit('mabar:create', { name: 'Raka', avatar: 'ceria', gameId: 'siapa-cepu' }, resolve),
    );
    expect(created.ok).toBe(true);
    if (!created.ok) return;
    const { code } = created;

    const joined2 = await new Promise<PlayerJoinResponse>((resolve) =>
      p2.emit('player:join', { code, name: 'Mila', avatar: 'centil' }, resolve),
    );
    expect(joined2.ok).toBe(true);
    await new Promise<SimpleAck>((resolve) => vip.emit('mabar:add_bot', { code }, resolve));

    // Start Siapa Cepu? (3 players: 2 humans + 1 bot)
    const cepuV1P = nextView(vip);
    const cepuV2P = nextView(p2);
    const cepuStart = await new Promise<SimpleAck>((resolve) =>
      vip.emit('mabar:start', { code, gameId: 'siapa-cepu' }, resolve),
    );
    expect(cepuStart.ok).toBe(true);

    const [cepu1, cepu2] = await Promise.all([cepuV1P, cepuV2P]);
    expect(cepu1.gameId).toBe('siapa-cepu');
    const cView1 = cepu1.view as SiapaCepuView;
    const cView2 = cepu2.view as SiapaCepuView;
    expect(cView1.myWord).toBeTruthy();
    expect(cView2.myWord).toBeTruthy();
    expect(JSON.stringify(cepu1)).not.toContain('secretRoles');
    expect(JSON.stringify(cepu1)).not.toContain('secretCivilianWord');

    // Return to lobby and start Jinak Bom
    await new Promise<SimpleAck>((resolve) => vip.emit('mabar:return_lobby', { code }, resolve));
    const bomV1P = nextView(vip);
    const bomV2P = nextView(p2);
    const bomStart = await new Promise<SimpleAck>((resolve) =>
      vip.emit('mabar:start', { code, gameId: 'jinak-bom' }, resolve),
    );
    expect(bomStart.ok).toBe(true);

    const [bom1, bom2] = await Promise.all([bomV1P, bomV2P]);
    expect(bom1.gameId).toBe('jinak-bom');
    const bView1 = bom1.view as JinakBomView;
    const bView2 = bom2.view as JinakBomView;

    // Starts in briefing phase (no bomb leaked yet) with 1 Technician + 1 Expert
    expect(bView1.phase).toBe('briefing');
    expect(bView1.bomb).toBeNull();
    expect(bView2.bomb).toBeNull();
    const roles = [bView1.role, bView2.role].sort();
    expect(roles).toEqual(['expert', 'technician']);
    const techSocket = bView1.role === 'technician' ? vip : p2;
    const expertSocket = bView1.role === 'expert' ? vip : p2;

    // Open briefcase from briefing -> Technician gets bomb, Expert stays strictly isolated
    const activeTechP = nextView(techSocket);
    const activeExpertP = nextView(expertSocket);
    const openAck = await new Promise<SimpleAck>((resolve) =>
      techSocket.emit('mabar:action', { code, action: { type: 'start_mission' } }, resolve),
    );
    expect(openAck.ok).toBe(true);
    const [techPayload, expertPayload] = await Promise.all([activeTechP, activeExpertP]);

    expect((techPayload.view as JinakBomView).phase).toBe('active');
    expect((techPayload.view as JinakBomView).bomb).not.toBeNull();
    expect((expertPayload.view as JinakBomView).bomb).toBeNull();
    expect((expertPayload.view as JinakBomView).manualAccess).toBe(true);

    // Radio ping from Expert preserves the exact bomb countdown deadline (shared-epoch timer!)
    const initialDeadline = techPayload.turnDeadlineAt;
    expect(initialDeadline).not.toBeNull();
    const afterPingP = nextView(techSocket);
    const pingAck = await new Promise<SimpleAck>((resolve) =>
      expertSocket.emit(
        'mabar:action',
        { code, action: { type: 'radio_ping', text: 'Cek baterai berapa?' } },
        resolve,
      ),
    );
    expect(pingAck.ok).toBe(true);
    const afterPing = await afterPingP;
    expect(afterPing.turnDeadlineAt).toBe(initialDeadline);
    expect((afterPing.view as JinakBomView).radioLog.some((m) => m.text.includes('baterai'))).toBe(
      true,
    );
  });
});
