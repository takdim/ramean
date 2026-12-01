import crypto from 'node:crypto';
import {
  AVATARS,
  DEFAULT_AVATAR_ID,
  HOST_DISCONNECT_EXPIRY_MS,
  MAX_PLAYERS,
  PLAYER_RECONNECT_GRACE_MS,
  ROOM_CODE_ALPHABET,
  ROOM_CODE_LENGTH,
  ROOM_IDLE_EXPIRY_MS,
  getAvatarColor,
  type AvatarId,
  type ControllerType,
  type PlayerPublic,
  type ProtocolErrorCode,
  type RoomCloseReason,
  type RoomSnapshot,
  type RoomState,
} from '@ramean/shared';
import {
  isValidRoomCodeFormat,
  makeUniqueName,
  normalizeRoomCode,
  sanitizePlayerName,
} from './sanitize';

export interface InternalPlayer {
  id: string;
  name: string;
  avatar: AvatarId;
  color: string;
  socketId: string | null;
  sessionToken: string;
  connected: boolean;
  lastSeen: number;
  disconnectedAt: number | null;
}

export interface InternalRoom {
  code: string;
  hostSocketId: string | null;
  hostToken: string;
  hostConnected: boolean;
  hostDisconnectedAt: number | null;
  createdAt: number;
  lastActivityAt: number;
  state: RoomState;
  currentGameId: string | null;
  controllerType: ControllerType | null;
  players: Map<string, InternalPlayer>;
}

export interface RoomManagerHooks {
  onRoomClosed?: (code: string, reason: RoomCloseReason, message: string) => void;
  onRoomChanged?: (room: RoomSnapshot) => void;
}

export type ManagerResult<T> =
  | ({ ok: true } & T)
  | { ok: false; errorCode: ProtocolErrorCode; message: string };

const CLOSE_MESSAGES: Record<RoomCloseReason, string> = {
  host_closed: 'Host menutup room. Yuk bikin atau gabung room baru!',
  host_timeout: 'Host terputus lebih dari 10 menit, room otomatis ditutup.',
  idle_timeout: 'Room tidak aktif selama 30 menit dan otomatis ditutup.',
};

const VALID_AVATAR_IDS = new Set<string>(AVATARS.map((a) => a.id));

function normalizeAvatar(raw: unknown): AvatarId {
  if (typeof raw === 'string' && VALID_AVATAR_IDS.has(raw)) {
    return raw as AvatarId;
  }
  return DEFAULT_AVATAR_ID;
}

export class RoomManager {
  private readonly rooms = new Map<string, InternalRoom>();
  private readonly socketToHostRoom = new Map<string, string>();
  private readonly socketToPlayer = new Map<string, { code: string; playerId: string }>();

  constructor(
    private readonly now: () => number = () => Date.now(),
    private readonly hooks: RoomManagerHooks = {},
  ) {}

  getRoomCount(): number {
    return this.rooms.size;
  }

  getRoom(code: string): InternalRoom | undefined {
    return this.rooms.get(normalizeRoomCode(code));
  }

  getSnapshot(code: string): RoomSnapshot | null {
    const room = this.getRoom(code);
    return room ? this.toSnapshot(room) : null;
  }

  getPlayerContext(socketId: string): { code: string; playerId: string } | undefined {
    return this.socketToPlayer.get(socketId);
  }

  isHostSocket(code: string, socketId: string): boolean {
    const room = this.getRoom(code);
    return Boolean(room && room.hostSocketId === socketId);
  }

  createRoom(hostSocketId: string): { code: string; hostToken: string; room: RoomSnapshot } {
    // If this socket previously owned another room, detach it cleanly
    const existingCode = this.socketToHostRoom.get(hostSocketId);
    if (existingCode) {
      this.handleDisconnect(hostSocketId);
    }

    const code = this.generateUniqueCode();
    const hostToken = crypto.randomUUID();
    const timestamp = this.now();

    const room: InternalRoom = {
      code,
      hostSocketId,
      hostToken,
      hostConnected: true,
      hostDisconnectedAt: null,
      createdAt: timestamp,
      lastActivityAt: timestamp,
      state: 'lobby',
      currentGameId: null,
      controllerType: null,
      players: new Map(),
    };

    this.rooms.set(code, room);
    this.socketToHostRoom.set(hostSocketId, code);

    return { code, hostToken, room: this.toSnapshot(room) };
  }

  reclaimHost(
    rawCode: string,
    hostToken: string,
    newSocketId: string,
  ): ManagerResult<{ room: RoomSnapshot }> {
    const code = normalizeRoomCode(rawCode);
    const room = this.rooms.get(code);
    if (!room) {
      return {
        ok: false,
        errorCode: 'ROOM_NOT_FOUND',
        message: 'Room tidak ditemukan atau sudah berakhir.',
      };
    }

    if (!hostToken || room.hostToken !== hostToken) {
      return {
        ok: false,
        errorCode: 'NOT_HOST',
        message: 'Akses host tidak valid untuk room ini.',
      };
    }

    if (room.hostSocketId && room.hostSocketId !== newSocketId) {
      this.socketToHostRoom.delete(room.hostSocketId);
    }

    room.hostSocketId = newSocketId;
    room.hostConnected = true;
    room.hostDisconnectedAt = null;
    room.lastActivityAt = this.now();
    this.socketToHostRoom.set(newSocketId, code);

    const snapshot = this.toSnapshot(room);
    this.hooks.onRoomChanged?.(snapshot);
    return { ok: true, room: snapshot };
  }

  joinRoom(
    rawCode: string,
    rawName: string,
    rawAvatar: unknown,
    socketId: string,
  ): ManagerResult<{ playerId: string; sessionToken: string; room: RoomSnapshot }> {
    const code = normalizeRoomCode(rawCode);
    if (!isValidRoomCodeFormat(code)) {
      return {
        ok: false,
        errorCode: 'INVALID_CODE',
        message: 'Kode room harus 4 karakter (tanpa huruf O/I atau angka 0/1).',
      };
    }

    const room = this.rooms.get(code);
    if (!room) {
      return {
        ok: false,
        errorCode: 'ROOM_NOT_FOUND',
        message: `Room "${code}" tidak ditemukan. Cek lagi kode di layar TV ya!`,
      };
    }

    // Free any expired disconnected slots before checking capacity
    this.pruneExpiredPlayers(room);

    if (room.players.size >= MAX_PLAYERS) {
      return {
        ok: false,
        errorCode: 'ROOM_FULL',
        message: `Room udah penuh (maks. ${MAX_PLAYERS} pemain)!`,
      };
    }

    const sanitized = sanitizePlayerName(rawName);
    if (!sanitized.ok) {
      return {
        ok: false,
        errorCode: 'INVALID_NAME',
        message: sanitized.message,
      };
    }

    const existingNames = Array.from(room.players.values(), (p) => p.name);
    const uniqueName = makeUniqueName(sanitized.name, existingNames);
    const avatar = normalizeAvatar(rawAvatar);
    const timestamp = this.now();

    const player: InternalPlayer = {
      id: crypto.randomUUID(),
      name: uniqueName,
      avatar,
      color: getAvatarColor(avatar),
      socketId,
      sessionToken: crypto.randomUUID(),
      connected: true,
      lastSeen: timestamp,
      disconnectedAt: null,
    };

    room.players.set(player.id, player);
    room.lastActivityAt = timestamp;
    this.socketToPlayer.set(socketId, { code, playerId: player.id });

    const snapshot = this.toSnapshot(room);
    this.hooks.onRoomChanged?.(snapshot);

    return {
      ok: true,
      playerId: player.id,
      sessionToken: player.sessionToken,
      room: snapshot,
    };
  }

  rejoinRoom(
    rawCode: string,
    sessionToken: string,
    newSocketId: string,
  ): ManagerResult<{ playerId: string; room: RoomSnapshot }> {
    const code = normalizeRoomCode(rawCode);
    const room = this.rooms.get(code);
    if (!room) {
      return {
        ok: false,
        errorCode: 'ROOM_NOT_FOUND',
        message: 'Room sudah tutup atau tidak ditemukan.',
      };
    }

    this.pruneExpiredPlayers(room);

    const player = Array.from(room.players.values()).find(
      (p) => p.sessionToken === sessionToken,
    );

    if (!player) {
      return {
        ok: false,
        errorCode: 'SESSION_EXPIRED',
        message: 'Sesi udah habis (lebih dari 60 detik). Yuk gabung lagi!',
      };
    }

    if (player.socketId && player.socketId !== newSocketId) {
      this.socketToPlayer.delete(player.socketId);
    }

    const timestamp = this.now();
    player.socketId = newSocketId;
    player.connected = true;
    player.disconnectedAt = null;
    player.lastSeen = timestamp;
    room.lastActivityAt = timestamp;
    this.socketToPlayer.set(newSocketId, { code, playerId: player.id });

    const snapshot = this.toSnapshot(room);
    this.hooks.onRoomChanged?.(snapshot);

    return { ok: true, playerId: player.id, room: snapshot };
  }

  updatePlayerAvatar(
    rawCode: string,
    socketId: string,
    rawAvatar: unknown,
  ): ManagerResult<{ room: RoomSnapshot }> {
    const ctx = this.socketToPlayer.get(socketId);
    const code = normalizeRoomCode(rawCode);
    if (!ctx || ctx.code !== code) {
      return {
        ok: false,
        errorCode: 'SESSION_EXPIRED',
        message: 'Pemain tidak ditemukan di room ini.',
      };
    }

    const room = this.rooms.get(code);
    const player = room?.players.get(ctx.playerId);
    if (!room || !player) {
      return {
        ok: false,
        errorCode: 'ROOM_NOT_FOUND',
        message: 'Room tidak ditemukan.',
      };
    }

    const avatar = normalizeAvatar(rawAvatar);
    player.avatar = avatar;
    player.color = getAvatarColor(avatar);
    player.lastSeen = this.now();
    room.lastActivityAt = this.now();

    const snapshot = this.toSnapshot(room);
    this.hooks.onRoomChanged?.(snapshot);
    return { ok: true, room: snapshot };
  }

  leavePlayer(rawCode: string, sessionToken: string): RoomSnapshot | null {
    const code = normalizeRoomCode(rawCode);
    const room = this.rooms.get(code);
    if (!room) return null;

    const player = Array.from(room.players.values()).find(
      (p) => p.sessionToken === sessionToken,
    );
    if (!player) return null;

    if (player.socketId) {
      this.socketToPlayer.delete(player.socketId);
    }
    room.players.delete(player.id);
    room.lastActivityAt = this.now();

    const snapshot = this.toSnapshot(room);
    this.hooks.onRoomChanged?.(snapshot);
    return snapshot;
  }

  selectGame(
    rawCode: string,
    hostSocketId: string,
    gameId: string,
    controllerType: ControllerType,
  ): RoomSnapshot | null {
    const room = this.getAuthorizedHostRoom(rawCode, hostSocketId);
    if (!room) return null;

    room.currentGameId = gameId;
    room.controllerType = controllerType;
    room.lastActivityAt = this.now();

    const snapshot = this.toSnapshot(room);
    this.hooks.onRoomChanged?.(snapshot);
    return snapshot;
  }

  startGame(
    rawCode: string,
    hostSocketId: string,
    gameId: string,
    controllerType: ControllerType,
  ): RoomSnapshot | null {
    const room = this.getAuthorizedHostRoom(rawCode, hostSocketId);
    if (!room) return null;

    room.state = 'playing';
    room.currentGameId = gameId;
    room.controllerType = controllerType;
    room.lastActivityAt = this.now();

    const snapshot = this.toSnapshot(room);
    this.hooks.onRoomChanged?.(snapshot);
    return snapshot;
  }

  endGame(rawCode: string, hostSocketId: string): RoomSnapshot | null {
    const room = this.getAuthorizedHostRoom(rawCode, hostSocketId);
    if (!room) return null;

    room.state = 'results';
    room.lastActivityAt = this.now();

    const snapshot = this.toSnapshot(room);
    this.hooks.onRoomChanged?.(snapshot);
    return snapshot;
  }

  returnToLobby(rawCode: string, hostSocketId: string): RoomSnapshot | null {
    const room = this.getAuthorizedHostRoom(rawCode, hostSocketId);
    if (!room) return null;

    room.state = 'lobby';
    room.lastActivityAt = this.now();

    const snapshot = this.toSnapshot(room);
    this.hooks.onRoomChanged?.(snapshot);
    return snapshot;
  }

  touchActivity(rawCode: string): void {
    const room = this.getRoom(rawCode);
    if (room) {
      room.lastActivityAt = this.now();
    }
  }

  closeRoom(rawCode: string, hostSocketId: string): boolean {
    const room = this.getAuthorizedHostRoom(rawCode, hostSocketId);
    if (!room) return false;
    this.destroyRoom(room.code, 'host_closed');
    return true;
  }

  handleDisconnect(socketId: string): void {
    const timestamp = this.now();

    // Host disconnect: keep room alive for 10 min grace period
    const hostRoomCode = this.socketToHostRoom.get(socketId);
    if (hostRoomCode) {
      this.socketToHostRoom.delete(socketId);
      const room = this.rooms.get(hostRoomCode);
      if (room && room.hostSocketId === socketId) {
        room.hostSocketId = null;
        room.hostConnected = false;
        room.hostDisconnectedAt = timestamp;
        this.hooks.onRoomChanged?.(this.toSnapshot(room));
      }
    }

    // Player disconnect: reserve slot for 60s
    const playerCtx = this.socketToPlayer.get(socketId);
    if (playerCtx) {
      this.socketToPlayer.delete(socketId);
      const room = this.rooms.get(playerCtx.code);
      const player = room?.players.get(playerCtx.playerId);
      if (room && player && player.socketId === socketId) {
        player.socketId = null;
        player.connected = false;
        player.lastSeen = timestamp;
        player.disconnectedAt = timestamp;
        this.hooks.onRoomChanged?.(this.toSnapshot(room));
      }
    }
  }

  sweep(): void {
    const current = this.now();
    const toDestroy: Array<{ code: string; reason: RoomCloseReason }> = [];

    for (const room of this.rooms.values()) {
      if (
        !room.hostConnected &&
        room.hostDisconnectedAt !== null &&
        current - room.hostDisconnectedAt > HOST_DISCONNECT_EXPIRY_MS
      ) {
        toDestroy.push({ code: room.code, reason: 'host_timeout' });
        continue;
      }

      if (current - room.lastActivityAt > ROOM_IDLE_EXPIRY_MS) {
        toDestroy.push({ code: room.code, reason: 'idle_timeout' });
        continue;
      }

      const pruned = this.pruneExpiredPlayers(room);
      if (pruned) {
        this.hooks.onRoomChanged?.(this.toSnapshot(room));
      }
    }

    for (const item of toDestroy) {
      this.destroyRoom(item.code, item.reason);
    }
  }

  private getAuthorizedHostRoom(rawCode: string, hostSocketId: string): InternalRoom | null {
    const room = this.getRoom(rawCode);
    if (!room || room.hostSocketId !== hostSocketId) {
      return null;
    }
    return room;
  }

  private pruneExpiredPlayers(room: InternalRoom): boolean {
    const current = this.now();
    let removedAny = false;
    for (const [playerId, player] of room.players.entries()) {
      if (
        !player.connected &&
        player.disconnectedAt !== null &&
        current - player.disconnectedAt > PLAYER_RECONNECT_GRACE_MS
      ) {
        room.players.delete(playerId);
        removedAny = true;
      }
    }
    return removedAny;
  }

  private destroyRoom(code: string, reason: RoomCloseReason): void {
    const room = this.rooms.get(code);
    if (!room) return;

    if (room.hostSocketId) {
      this.socketToHostRoom.delete(room.hostSocketId);
    }
    for (const player of room.players.values()) {
      if (player.socketId) {
        this.socketToPlayer.delete(player.socketId);
      }
    }

    this.rooms.delete(code);
    this.hooks.onRoomClosed?.(code, reason, CLOSE_MESSAGES[reason]);
  }

  private generateUniqueCode(): string {
    for (let attempt = 0; attempt < 200; attempt += 1) {
      const bytes = crypto.randomBytes(ROOM_CODE_LENGTH);
      let code = '';
      for (let i = 0; i < ROOM_CODE_LENGTH; i += 1) {
        const idx = bytes[i]! % ROOM_CODE_ALPHABET.length;
        code += ROOM_CODE_ALPHABET[idx];
      }
      if (!this.rooms.has(code)) {
        return code;
      }
    }
    throw new Error('Failed to generate unique room code');
  }

  private toSnapshot(room: InternalRoom): RoomSnapshot {
    const players: PlayerPublic[] = Array.from(room.players.values()).map((p) => ({
      id: p.id,
      name: p.name,
      avatar: p.avatar,
      color: p.color,
      connected: p.connected,
      lastSeen: p.lastSeen,
    }));

    return {
      code: room.code,
      createdAt: room.createdAt,
      state: room.state,
      currentGameId: room.currentGameId,
      controllerType: room.controllerType,
      hostConnected: room.hostConnected,
      players,
    };
  }
}
