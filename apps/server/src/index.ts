import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import fs from 'node:fs';
import express from 'express';
import cors from 'cors';
import { Server, type Socket } from 'socket.io';
import {
  INPUT_THROTTLE_MS,
  type ClientToServerEvents,
  type ServerToClientEvents,
} from '@ramean/shared';
import { RoomManager } from './roomManager';
import { MabarRunner, type MabarRunnerOptions } from './mabarRunner';
import { InputThrottleGuard, SlidingWindowRateLimiter } from './rateLimit';
import { normalizeRoomCode } from './sanitize';

function getLanIp(): string | null {
  const interfaces = os.networkInterfaces();
  for (const entries of Object.values(interfaces)) {
    if (!entries) continue;
    for (const info of entries) {
      if (info.family === 'IPv4' && !info.internal) {
        return info.address;
      }
    }
  }
  return null;
}

function getClientIp(socket: Socket): string {
  const forwarded = socket.handshake.headers['x-forwarded-for'];
  if (typeof forwarded === 'string' && forwarded.length > 0) {
    return forwarded.split(',')[0]!.trim();
  }
  return socket.handshake.address || 'unknown';
}

export function createRameanServer(mabarOptions?: MabarRunnerOptions) {
  const app = express();
  const corsOrigin = process.env.CORS_ORIGIN || '*';
  app.use(cors({ origin: corsOrigin }));
  app.use(express.json());

  const httpServer = http.createServer(app);
  const io = new Server<ClientToServerEvents, ServerToClientEvents>(httpServer, {
    cors: {
      origin: corsOrigin,
      methods: ['GET', 'POST'],
    },
    pingInterval: 10_000,
    pingTimeout: 15_000,
  });

  const createLimiter = new SlidingWindowRateLimiter(12, 60_000);
  const joinLimiter = new SlidingWindowRateLimiter(30, 60_000);
  const mabarActionLimiter = new SlidingWindowRateLimiter(12, 3_000);
  // Burst-tolerant limiters for stateful streams (drawing strokes & press/release buttons)
  // so Wi-Fi jitter, fast taps, or two-thumb inputs never drop ink or button releases
  const drawRateLimiter = new SlidingWindowRateLimiter(120, 1_000);
  const buttonRateLimiter = new SlidingWindowRateLimiter(120, 1_000);
  const continuousThrottle = new InputThrottleGuard(INPUT_THROTTLE_MS);
  const discreteThrottle = new InputThrottleGuard(INPUT_THROTTLE_MS);

  let mabarRunner!: MabarRunner;

  const roomManager = new RoomManager(undefined, {
    onRoomChanged: (room) => {
      io.to(room.code).emit('lobby:update', { room });
    },
    onRoomClosed: (code, reason, message) => {
      mabarRunner?.stopMatch(code);
      io.to(code).emit('room:closed', { reason, message });
      io.in(code).socketsLeave(code);
    },
    onPlayerReplacedByBot: (code, playerId) => {
      mabarRunner?.onPlayerReplacedByBot(code, playerId);
    },
  });

  mabarRunner = new MabarRunner(
    roomManager,
    {
      sendViewToSocket: (socketId, payload) => {
        io.to(socketId).emit('mabar:view', payload);
      },
      broadcastResults: (code, gameId, results) => {
        io.to(code).emit('mabar:results', { code, gameId, results });
      },
    },
    mabarOptions,
  );

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, rooms: roomManager.getRoomCount() });
  });

  app.get('/api/network-info', (_req, res) => {
    res.json({
      lanIp: getLanIp(),
      serverPort: Number(process.env.PORT || 3001),
    });
  });

  // Serve built frontend in production if present
  const webDistDir = path.resolve(import.meta.dirname, '../../web/dist');
  if (process.env.NODE_ENV === 'production' && fs.existsSync(webDistDir)) {
    const prerenderedRoutes = new Set(['/', '/games', '/cara-main', '/faq', '/privasi', '/mabar']);
    const spaFallbackPath = fs.existsSync(path.join(webDistDir, 'spa-fallback.html'))
      ? path.join(webDistDir, 'spa-fallback.html')
      : path.join(webDistDir, 'index.html');

    app.use(express.static(webDistDir, { redirect: false }));

    app.get('*', (req, res) => {
      const cleanPath = req.path === '/' ? '/' : req.path.replace(/\/+$/, '');
      if (prerenderedRoutes.has(cleanPath)) {
        const htmlPath =
          cleanPath === '/'
            ? path.join(webDistDir, 'index.html')
            : path.join(webDistDir, cleanPath.slice(1), 'index.html');
        if (fs.existsSync(htmlPath)) {
          res.sendFile(htmlPath);
          return;
        }
      }

      const isKnownSpaRoute =
        /^\/host\/[A-Za-z0-9]{2,12}$/.test(cleanPath) ||
        cleanPath === '/join' ||
        /^\/join\/[A-Za-z0-9]{2,12}$/.test(cleanPath) ||
        /^\/mabar\/[A-Za-z0-9]{2,12}$/.test(cleanPath);

      res.status(isKnownSpaRoute ? 200 : 404).sendFile(spaFallbackPath);
    });
  }

  io.on('connection', (socket) => {
    const clientIp = getClientIp(socket);

    socket.on('host:create', (ack) => {
      if (typeof ack !== 'function') return;
      if (!createLimiter.allow(clientIp)) {
        ack({
          ok: false,
          errorCode: 'RATE_LIMITED',
          message: 'Terlalu banyak bikin room. Tunggu sebentar ya!',
        });
        return;
      }

      const { code, hostToken, room } = roomManager.createRoom(socket.id);
      void socket.join(code);
      ack({ ok: true, code, hostToken, room });
    });

    socket.on('host:reclaim', ({ code, hostToken }, ack) => {
      if (typeof ack !== 'function') return;
      const result = roomManager.reclaimHost(code, hostToken, socket.id);
      if (!result.ok) {
        ack(result);
        return;
      }
      void socket.join(result.room.code);
      ack({ ok: true, room: result.room });
    });

    socket.on('host:close', ({ code }) => {
      roomManager.closeRoom(code, socket.id);
    });

    socket.on('player:join', ({ code, name, avatar }, ack) => {
      if (typeof ack !== 'function') return;
      if (!joinLimiter.allow(clientIp)) {
        ack({
          ok: false,
          errorCode: 'RATE_LIMITED',
          message: 'Terlalu sering coba gabung. Tunggu sebentar ya!',
        });
        return;
      }

      const result = roomManager.joinRoom(code, name, avatar, socket.id);
      if (!result.ok) {
        ack(result);
        return;
      }

      void socket.join(result.room.code);
      ack({
        ok: true,
        playerId: result.playerId,
        sessionToken: result.sessionToken,
        room: result.room,
      });
    });

    socket.on('player:rejoin', ({ code, sessionToken }, ack) => {
      if (typeof ack !== 'function') return;
      if (!joinLimiter.allow(clientIp)) {
        ack({
          ok: false,
          errorCode: 'RATE_LIMITED',
          message: 'Terlalu sering coba sambung ulang. Tunggu sebentar ya!',
        });
        return;
      }

      const result = roomManager.rejoinRoom(code, sessionToken, socket.id);
      if (!result.ok) {
        ack(result);
        return;
      }

      void socket.join(result.room.code);
      ack({
        ok: true,
        playerId: result.playerId,
        room: result.room,
      });

      if (result.room.mode === 'mabar') {
        mabarRunner.pushViewForRejoinedPlayer(
          result.room.code,
          result.playerId,
          socket.id,
        );
      }
    });

    socket.on('player:update', ({ code, avatar }, ack) => {
      const result = roomManager.updatePlayerAvatar(code, socket.id, avatar);
      if (typeof ack === 'function') {
        ack(result.ok ? { ok: true } : result);
      }
    });

    socket.on('player:leave', ({ code, sessionToken }) => {
      const normalized = normalizeRoomCode(code);
      roomManager.leavePlayer(normalized, sessionToken);
      void socket.leave(normalized);
    });

    socket.on('game:select', ({ code, gameId, controllerType }) => {
      const snapshot = roomManager.selectGame(code, socket.id, gameId, controllerType);
      if (!snapshot) return;
      socket.to(snapshot.code).emit('game:select', { gameId, controllerType });
    });

    socket.on('game:start', ({ code, gameId, controllerType }) => {
      const snapshot = roomManager.startGame(code, socket.id, gameId, controllerType);
      if (!snapshot) return;
      socket.to(snapshot.code).emit('game:start', { gameId, controllerType });
    });

    socket.on('game:end', ({ code, results }) => {
      const snapshot = roomManager.endGame(code, socket.id);
      if (!snapshot) return;
      socket.to(snapshot.code).emit('game:end', { results });
    });

    socket.on('game:return_lobby', ({ code }) => {
      const snapshot = roomManager.returnToLobby(code, socket.id);
      if (!snapshot) return;
      socket.to(snapshot.code).emit('game:return_lobby');
    });

    socket.on('player:input', ({ code, data }) => {
      const ctx = roomManager.getPlayerContext(socket.id);
      const normalized = normalizeRoomCode(code);
      if (!ctx || ctx.code !== normalized) return;

      // Drawing events are stateful (missing a single stroke packet loses ink on TV), so use a
      // burst-tolerant sliding window instead of a strict inter-packet gap. Keep joystick and
      // discrete button/choice/text streams on separate guards.
      if (data.type === 'draw') {
        if (!drawRateLimiter.allow(socket.id)) return;
      } else if (data.type === 'button') {
        // Always relay button releases so held directional buttons (e.g. Tetris DAS) never get stuck
        if (data.pressed && !buttonRateLimiter.allow(socket.id)) return;
      } else {
        const isContinuous = data.type === 'joystick';
        const guard = isContinuous ? continuousThrottle : discreteThrottle;
        if (!guard.allow(socket.id)) return;
      }

      const room = roomManager.getRoom(normalized);
      if (!room || !room.hostSocketId) return;

      roomManager.touchActivity(normalized);
      io.to(room.hostSocketId).emit('player:input', {
        playerId: ctx.playerId,
        data,
      });
    });

    socket.on('host:feedback', ({ code, targetPlayerId, payload }) => {
      const normalized = normalizeRoomCode(code);
      if (!roomManager.isHostSocket(normalized, socket.id)) return;

      const room = roomManager.getRoom(normalized);
      if (!room) return;

      roomManager.touchActivity(normalized);
      if (targetPlayerId) {
        const target = room.players.get(targetPlayerId);
        if (target?.socketId) {
          io.to(target.socketId).emit('host:feedback', payload);
        }
      } else {
        socket.to(normalized).emit('host:feedback', payload);
      }
    });

    // --- Mabar HP (phone-only, server-authoritative) events ---
    socket.on('mabar:create', ({ name, avatar, gameId }, ack) => {
      if (typeof ack !== 'function') return;
      if (!createLimiter.allow(clientIp)) {
        ack({
          ok: false,
          errorCode: 'RATE_LIMITED',
          message: 'Terlalu banyak bikin room. Tunggu sebentar ya!',
        });
        return;
      }

      const result = roomManager.createMabarRoom(name, avatar, socket.id, gameId);
      if (!result.ok) {
        ack(result);
        return;
      }

      void socket.join(result.code);
      ack(result);
    });

    socket.on('mabar:select_game', ({ code, gameId }, ack) => {
      const result = roomManager.selectMabarGame(code, socket.id, gameId);
      if (typeof ack === 'function') {
        ack(result.ok ? { ok: true } : result);
      }
    });

    socket.on('mabar:add_bot', ({ code }, ack) => {
      const result = roomManager.addBot(code, socket.id);
      if (typeof ack === 'function') {
        ack(result.ok ? { ok: true } : result);
      }
    });

    socket.on('mabar:remove_bot', ({ code, botId }, ack) => {
      const result = roomManager.removeBot(code, socket.id, botId);
      if (typeof ack === 'function') {
        ack(result.ok ? { ok: true } : result);
      }
    });

    socket.on('mabar:start', ({ code, gameId }, ack) => {
      if (!roomManager.isVipSocket(code, socket.id)) {
        ack?.({
          ok: false,
          errorCode: 'NOT_VIP',
          message: 'Hanya VIP yang bisa memulai game!',
        });
        return;
      }
      const res = mabarRunner.startMatch(code, gameId);
      ack?.(res);
    });

    socket.on('mabar:action', ({ code, action }, ack) => {
      if (typeof ack !== 'function') return;
      if (!mabarActionLimiter.allow(socket.id)) {
        ack({
          ok: false,
          errorCode: 'RATE_LIMITED',
          message: 'Pelan-pelan ya, terlalu banyak aksi!',
        });
        return;
      }

      const ctx = roomManager.getPlayerContext(socket.id);
      const normalized = normalizeRoomCode(code);
      if (!ctx || ctx.code !== normalized) {
        ack({
          ok: false,
          errorCode: 'SESSION_EXPIRED',
          message: 'Sesi pemain tidak cocok dengan room ini.',
        });
        return;
      }

      const res = mabarRunner.handlePlayerAction(normalized, ctx.playerId, action);
      ack(res);
    });

    socket.on('mabar:return_lobby', ({ code }, ack) => {
      if (!roomManager.isVipSocket(code, socket.id)) {
        ack?.({
          ok: false,
          errorCode: 'NOT_VIP',
          message: 'Hanya VIP yang bisa kembali ke lobby.',
        });
        return;
      }
      mabarRunner.returnToLobby(code);
      ack?.({ ok: true });
    });

    socket.on('ping:check', (sentAt, ack) => {
      if (typeof ack === 'function') {
        ack(sentAt);
      }
    });

    socket.on('disconnect', () => {
      drawRateLimiter.clear(socket.id);
      buttonRateLimiter.clear(socket.id);
      continuousThrottle.clear(socket.id);
      discreteThrottle.clear(socket.id);
      roomManager.handleDisconnect(socket.id);
    });
  });

  const sweepInterval = setInterval(() => {
    roomManager.sweep();
    createLimiter.cleanup();
    joinLimiter.cleanup();
    mabarActionLimiter.cleanup();
    drawRateLimiter.cleanup();
    buttonRateLimiter.cleanup();
  }, 5_000);
  sweepInterval.unref();

  return {
    app,
    httpServer,
    io,
    roomManager,
    mabarRunner,
    close: () => {
      clearInterval(sweepInterval);
      mabarRunner.closeAll();
      io.close();
      httpServer.close();
    },
  };
}

// Start server when run directly
const isDirectRun =
  process.argv[1] && path.resolve(process.argv[1]) === path.resolve(import.meta.filename);

if (isDirectRun) {
  const port = Number(process.env.PORT || 3001);
  const host = process.env.HOST || '0.0.0.0';
  const { httpServer } = createRameanServer();

  httpServer.listen(port, host, () => {
    const lanIp = getLanIp();
    console.log(`[ramean-server] listening on http://localhost:${port}`);
    if (lanIp) {
      console.log(`[ramean-server] LAN address: http://${lanIp}:${port}`);
    }
  });
}
