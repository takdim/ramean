export type RoomState = 'lobby' | 'playing' | 'results';

export type RoomMode = 'shared' | 'mabar';

export type ControllerType =
  | 'choice'
  | 'joystick'
  | 'joystick+button'
  | 'joystick+2buttons'
  | 'gesture+button'
  | 'racing'
  | 'button'
  | 'text';

export type AvatarId =
  | 'ceria'
  | 'centil'
  | 'kaget'
  | 'melet'
  | 'kalem'
  | 'malu'
  | 'ambis'
  | 'hype';

export interface AvatarMeta {
  id: AvatarId;
  label: string;
  color: string;
}

export interface PlayerPublic {
  id: string;
  name: string;
  avatar: AvatarId;
  color: string;
  connected: boolean;
  lastSeen: number;
  isBot?: boolean;
}

export interface RoomSnapshot {
  code: string;
  createdAt: number;
  mode?: RoomMode;
  vipPlayerId?: string | null;
  state: RoomState;
  currentGameId: string | null;
  controllerType: ControllerType | null;
  hostConnected: boolean;
  players: PlayerPublic[];
}

export interface GameMeta {
  id: string;
  name: string;
  tagline: string;
  description: string;
  howToPlay?: string;
  minPlayers: number;
  maxPlayers: number;
  estimatedSeconds: number;
  controllerType: ControllerType;
  badge: string;
  accentColor: string;
}

export interface GameResult {
  playerId: string;
  name: string;
  avatar: AvatarId;
  color: string;
  score: number;
  rank: number;
  correctCount?: number;
  totalQuestions?: number;
  bestLapMs?: number;
  finishTimeMs?: number;
  dnf?: boolean;
}

export type PlayerInputData =
  | { type: 'choice'; choiceIndex: number; clientTimestamp?: number }
  | { type: 'joystick'; x: number; y: number; angle: number; force: number; action?: boolean }
  | { type: 'button'; buttonId: string; pressed: boolean }
  | { type: 'text'; text: string }
  | { type: 'buzz' };

export type SfxName =
  | 'tick'
  | 'correct'
  | 'wrong'
  | 'buzz'
  | 'fanfare'
  | 'countdown'
  | 'go'
  | 'pop';

export type HostFeedbackPayload =
  | {
      type: 'quiz:countdown';
      secondsLeft: number;
      gameName: string;
      instructions: string;
    }
  | {
      type: 'quiz:question';
      questionIndex: number;
      totalQuestions: number;
      durationSec: number;
      timeLeftSec: number;
      answeredCount: number;
      totalPlayers: number;
      lockedChoice: number | null;
      score: number;
      streak: number;
    }
  | {
      type: 'quiz:locked';
      questionIndex: number;
      choiceIndex: number;
      elapsedMs: number;
      answeredCount: number;
      totalPlayers: number;
    }
  | {
      type: 'quiz:reveal';
      questionIndex: number;
      totalQuestions: number;
      correctIndex: number;
      yourChoice: number | null;
      isCorrect: boolean;
      pointsEarned: number;
      totalScore: number;
      streak: number;
      rank: number;
    }
  | {
      type: 'quiz:finished';
      rank: number;
      totalPlayers: number;
      score: number;
      correctCount: number;
      totalQuestions: number;
    }
  | {
      type: 'arena:countdown';
      secondsLeft: number;
      gameName: string;
      instructions: string;
    }
  | {
      type: 'arena:state';
      phase: 'playing' | 'replay';
      alive: boolean;
      aliveCount: number;
      totalPlayers: number;
      timeLeftSec: number;
      arenaScalePct: number;
      pushCooldownMs: number;
      pushCooldownTotalMs: number;
      knockouts: number;
      coins?: number;
      rank?: number;
      isRush?: boolean;
      stunned?: boolean;
      lastEvent?: string;
    }
  | {
      type: 'race:state';
      phase: 'countdown' | 'racing' | 'grace' | 'finished';
      lap: number;
      totalLaps: number;
      position: number;
      totalPlayers: number;
      speedKmh: number;
      nitroPct: number;
      nitroActive: boolean;
      respawning: boolean;
      offRoad: boolean;
      finished: boolean;
      dnf: boolean;
      graceLeftSec: number;
      bestLapMs: number | null;
      gapText: string;
    }
  | {
      type: 'haptic';
      pattern: number[];
    }
  | {
      type: 'toast';
      message: string;
    };

export interface GameHostHooks {
  sendFeedback: (payload: HostFeedbackPayload, targetPlayerId?: string) => void;
  playSfx: (name: SfxName) => void;
  onGameComplete: (results: GameResult[]) => void;
  isReduceMotion: () => boolean;
}

export interface GameModule<TContainer = unknown> {
  meta: GameMeta;
  mount?: (container: TContainer, hooks: GameHostHooks) => void;
  start: (players: PlayerPublic[]) => void;
  onInput: (playerId: string, data: PlayerInputData) => void;
  update: (dt: number) => void;
  render: () => void;
  end: () => void;
  getResults: () => GameResult[];
}

export type RoomCloseReason = 'host_closed' | 'host_timeout' | 'idle_timeout';

export type ProtocolErrorCode =
  | 'ROOM_NOT_FOUND'
  | 'ROOM_FULL'
  | 'INVALID_NAME'
  | 'INVALID_CODE'
  | 'RATE_LIMITED'
  | 'SESSION_EXPIRED'
  | 'NOT_HOST'
  | 'NOT_VIP'
  | 'INVALID_ACTION'
  | 'NOT_YOUR_TURN'
  | 'GAME_NOT_FOUND'
  | 'MIN_PLAYERS'
  | 'UNKNOWN';
