import { io, type Socket } from 'socket.io-client';
import {
  AVATARS,
  type ClientToServerEvents,
  type HostCreateResponse,
  type PlayerJoinResponse,
  type ServerToClientEvents,
} from '@ramean/shared';

type TypedSocket = Socket<ServerToClientEvents, ClientToServerEvents>;

interface SimOptions {
  players: number;
  url: string;
  code: string | null;
  durationSec: number;
  mode: 'joystick' | 'choice';
}

function parseArgs(argv: string[]): SimOptions {
  const opts: SimOptions = {
    players: 8,
    url: process.env.SIM_SERVER_URL || 'http://localhost:3001',
    code: null,
    durationSec: 8,
    mode: 'joystick',
  };

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    const next = argv[i + 1];
    if (arg === '--players' && next) {
      opts.players = Math.max(1, Math.min(8, Number.parseInt(next, 10) || 8));
      i += 1;
    } else if (arg === '--url' && next) {
      opts.url = next;
      i += 1;
    } else if (arg === '--code' && next) {
      opts.code = next.trim().toUpperCase();
      i += 1;
    } else if (arg === '--duration' && next) {
      opts.durationSec = Math.max(0, Number.parseFloat(next) || 8);
      i += 1;
    } else if (arg === '--mode' && (next === 'joystick' || next === 'choice')) {
      opts.mode = next;
      i += 1;
    }
  }
  return opts;
}

function connectSocket(url: string): Promise<TypedSocket> {
  return new Promise((resolve, reject) => {
    const sock: TypedSocket = io(url, {
      transports: ['websocket'],
      forceNew: true,
      timeout: 5000,
    });
    sock.once('connect', () => resolve(sock));
    sock.once('connect_error', reject);
  });
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  console.log(
    `[simulate] starting ${opts.players} fake player(s) -> ${opts.url} (mode=${opts.mode}, duration=${opts.durationSec}s)`,
  );

  let hostSocket: TypedSocket | null = null;
  let roomCode = opts.code;
  let hostReceivedInputs = 0;

  // If no room code was passed, create a synthetic host room for standalone load testing
  if (!roomCode) {
    hostSocket = await connectSocket(opts.url);
    const created = await new Promise<HostCreateResponse>((resolve) =>
      hostSocket!.emit('host:create', resolve),
    );
    if (!created.ok) {
      throw new Error(`Failed to create room: ${created.message}`);
    }
    roomCode = created.code;
    hostSocket.on('player:input', () => {
      hostReceivedInputs += 1;
    });
    console.log(`[simulate] created synthetic host room: ${roomCode}`);
  } else {
    console.log(`[simulate] joining existing room: ${roomCode}`);
  }

  const bots: Array<{ name: string; socket: TypedSocket; sessionToken: string }> = [];
  const pings: number[] = [];

  for (let i = 0; i < opts.players; i += 1) {
    const socket = await connectSocket(opts.url);
    const avatar = AVATARS[i % AVATARS.length]!.id;
    const name = `Bot${i + 1}`;
    const joined = await new Promise<PlayerJoinResponse>((resolve) =>
      socket.emit('player:join', { code: roomCode!, name, avatar }, resolve),
    );

    if (!joined.ok) {
      console.error(`[simulate] ${name} failed to join: ${joined.errorCode} (${joined.message})`);
      socket.disconnect();
      continue;
    }

    const pingStart = performance.now();
    await new Promise<void>((resolve) => {
      socket.emit('ping:check', pingStart, (echoed) => {
        pings.push(performance.now() - echoed);
        resolve();
      });
    });

    bots.push({ name, socket, sessionToken: joined.sessionToken });
  }

  console.log(`[simulate] ${bots.length}/${opts.players} players joined room ${roomCode}`);

  if (hostSocket) {
    hostSocket.emit('game:start', {
      code: roomCode,
      gameId: opts.mode === 'choice' ? 'kuis-cepat' : 'dorong-dorongan',
      controllerType: opts.mode === 'choice' ? 'choice' : 'joystick+button',
    });
  }

  let totalSent = 0;
  let tickCount = 0;

  // Send inputs at ~20Hz per bot (safely inside the 30Hz throttle limit)
  const interval = setInterval(() => {
    tickCount += 1;
    for (let i = 0; i < bots.length; i += 1) {
      const bot = bots[i]!;
      if (opts.mode === 'choice') {
        if (tickCount % 20 === (i % 20)) {
          bot.socket.emit('player:input', {
            code: roomCode!,
            data: { type: 'choice', choiceIndex: (tickCount + i) % 4, clientTimestamp: Date.now() },
          });
          totalSent += 1;
        }
      } else {
        const angle = (tickCount * 0.14 + i * 0.9) % (Math.PI * 2);
        bot.socket.emit('player:input', {
          code: roomCode!,
          data: {
            type: 'joystick',
            x: Number(Math.cos(angle).toFixed(3)),
            y: Number(Math.sin(angle).toFixed(3)),
            angle: Number(angle.toFixed(3)),
            force: 0.9,
          },
        });
        totalSent += 1;

        if (tickCount % 32 === i * 3) {
          bot.socket.emit('player:input', {
            code: roomCode!,
            data: { type: 'button', buttonId: 'push', pressed: true },
          });
          totalSent += 1;
        }
      }
    }
  }, 50);

  const shutdown = () => {
    clearInterval(interval);
    for (const bot of bots) {
      bot.socket.emit('player:leave', { code: roomCode!, sessionToken: bot.sessionToken });
      bot.socket.disconnect();
    }
    if (hostSocket) {
      hostSocket.emit('host:close', { code: roomCode! });
      hostSocket.disconnect();
    }

    const avgPing =
      pings.length > 0 ? (pings.reduce((a, b) => a + b, 0) / pings.length).toFixed(1) : 'n/a';
    const maxPing = pings.length > 0 ? Math.max(...pings).toFixed(1) : 'n/a';

    console.log(
      `[simulate] done: players=${bots.length}, sent=${totalSent}${
        hostSocket ? `, hostReceived=${hostReceivedInputs}` : ''
      }, avgPing=${avgPing}ms, maxPing=${maxPing}ms`,
    );
    process.exit(0);
  };

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);

  if (opts.durationSec > 0) {
    setTimeout(shutdown, opts.durationSec * 1000);
  } else {
    console.log('[simulate] running until Ctrl+C...');
  }
}

main().catch((err) => {
  console.error('[simulate] error:', err instanceof Error ? err.message : err);
  process.exit(1);
});
