import type {
  AvatarId,
  ControllerType,
  GameResult,
  HostFeedbackPayload,
  PlayerInputData,
  ProtocolErrorCode,
  RoomCloseReason,
  RoomSnapshot,
} from './types';

export type AckError = {
  ok: false;
  errorCode: ProtocolErrorCode;
  message: string;
};

export type HostCreateResponse =
  | {
      ok: true;
      code: string;
      hostToken: string;
      room: RoomSnapshot;
    }
  | AckError;

export type HostReclaimResponse =
  | {
      ok: true;
      room: RoomSnapshot;
    }
  | AckError;

export type PlayerJoinResponse =
  | {
      ok: true;
      playerId: string;
      sessionToken: string;
      room: RoomSnapshot;
    }
  | AckError;

export type PlayerRejoinResponse =
  | {
      ok: true;
      playerId: string;
      room: RoomSnapshot;
    }
  | AckError;

export type SimpleAck = { ok: true } | AckError;

export interface ClientToServerEvents {
  'host:create': (ack: (res: HostCreateResponse) => void) => void;
  'host:reclaim': (
    payload: { code: string; hostToken: string },
    ack: (res: HostReclaimResponse) => void,
  ) => void;
  'host:close': (payload: { code: string }) => void;

  'player:join': (
    payload: { code: string; name: string; avatar: AvatarId },
    ack: (res: PlayerJoinResponse) => void,
  ) => void;
  'player:rejoin': (
    payload: { code: string; sessionToken: string },
    ack: (res: PlayerRejoinResponse) => void,
  ) => void;
  'player:update': (
    payload: { code: string; avatar: AvatarId },
    ack?: (res: SimpleAck) => void,
  ) => void;
  'player:leave': (payload: { code: string; sessionToken: string }) => void;

  'game:select': (payload: {
    code: string;
    gameId: string;
    controllerType: ControllerType;
  }) => void;
  'game:start': (payload: {
    code: string;
    gameId: string;
    controllerType: ControllerType;
  }) => void;
  'game:end': (payload: { code: string; results: GameResult[] }) => void;
  'game:return_lobby': (payload: { code: string }) => void;

  'player:input': (payload: { code: string; data: PlayerInputData }) => void;
  'host:feedback': (payload: {
    code: string;
    targetPlayerId?: string;
    payload: HostFeedbackPayload;
  }) => void;

  'ping:check': (sentAt: number, ack: (sentAt: number) => void) => void;
}

export interface ServerToClientEvents {
  'lobby:update': (payload: { room: RoomSnapshot }) => void;
  'game:select': (payload: {
    gameId: string;
    controllerType: ControllerType;
  }) => void;
  'game:start': (payload: {
    gameId: string;
    controllerType: ControllerType;
  }) => void;
  'game:end': (payload: { results: GameResult[] }) => void;
  'game:return_lobby': () => void;
  'player:input': (payload: { playerId: string; data: PlayerInputData }) => void;
  'host:feedback': (payload: HostFeedbackPayload) => void;
  'room:closed': (payload: { reason: RoomCloseReason; message: string }) => void;
}
