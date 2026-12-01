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

export function createRameanServer() {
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
  const continuousThrottle = new InputThrottleGuard(INPUT_THROTTLE_MS);
  const discreteThrottle = new InputThrottleGuard(INPUT_THROTTLE_MS);

  const roomManager = new RoomManager(undefined, {
    onRoomChanged: (room) => {
      io.to(room.code).emit('lobby:update', { room });
    },
    onRoomClosed: (code, reason, message) => {
      io.to(code).emit('room:closed', { reason, message });
      io.in(code).socketsLeave(code);
    },
  });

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
    app.use(express.static(webDistDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(webDistDir, 'index.html'));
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

      // Keep joystick and discrete button/choice throttles independent so a push tap
      // is never dropped just because the player moved the stick 10ms earlier.
      const guard = data.type === 'joystick' ? continuousThrottle : discreteThrottle;
      if (!guard.allow(socket.id)) return;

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

    socket.on('ping:check', (sentAt, ack) => {
      if (typeof ack === 'function') {
        ack(sentAt);
      }
    });

    socket.on('disconnect', () => {
      continuousThrottle.clear(socket.id);
      discreteThrottle.clear(socket.id);
      roomManager.handleDisconnect(socket.id);
    });
  });

  const sweepInterval = setInterval(() => {
    roomManager.sweep();
    createLimiter.cleanup();
    joinLimiter.cleanup();
  }, 5_000);
  sweepInterval.unref();

  return {
    app,
    httpServer,
    io,
    roomManager,
    close: () => {
      clearInterval(sweepInterval);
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
