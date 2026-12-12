export type RoomState = 'lobby' | 'playing' | 'results';

export type RoomMode = 'shared' | 'mabar';

export type ControllerType =
  | 'choice'
  | 'joystick'
  | 'joystick+button'
  | 'joystick+2buttons'
  | 'gesture+button'
  | 'racing'
  | 'draw'
  | 'tetris'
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
  previewImage?: string;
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

export type DrawInputData =
  | {
      type: 'draw';
      action: 'stroke';
      strokeId: string;
      color: string;
      size: number;
      points: Array<[number, number]>;
      isStart?: boolean;
      isEnd?: boolean;
      isEraser?: boolean;
    }
  | {
      type: 'draw';
      action: 'undo' | 'clear';
    }
  | {
      type: 'draw';
      action: 'pick_word';
      wordIndex: number;
    }
  | {
      type: 'draw';
      action: 'react';
      emoji: string;
    };

export type PlayerInputData =
  | { type: 'choice'; choiceIndex: number; clientTimestamp?: number }
  | { type: 'joystick'; x: number; y: number; angle: number; force: number; action?: boolean }
  | { type: 'button'; buttonId: string; pressed: boolean }
  | { type: 'text'; text: string }
  | { type: 'buzz' }
  | DrawInputData;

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
      type: 'draw:state';
      phase: 'countdown' | 'choosing' | 'drawing' | 'turn_reveal' | 'finished';
      role: 'drawer' | 'guesser';
      turnIndex: number;
      totalTurns: number;
      round: number;
      totalRounds: number;
      drawerName: string;
      categoryLabel: string;
      timeLeftSec: number;
      durationSec: number;
      hintText: string;
      wordChoices?: Array<{ word: string; category: string; difficulty: 'mudah' | 'sedang' | 'susah' }>;
      secretWord?: string;
      revealedWord?: string;
      guessedCount: number;
      totalGuessers: number;
      hasGuessed: boolean;
      score: number;
      rank: number;
      pointsEarned?: number;
      instructions?: string;
    }
  | {
      type: 'draw:guess_result';
      status: 'correct' | 'close' | 'wrong';
      guess: string;
      pointsEarned?: number;
      message: string;
    }
  | {
      type: 'tetris:state';
      phase: 'countdown' | 'playing' | 'finished';
      modeLabel: string;
      alive: boolean;
      aliveCount: number;
      totalPlayers: number;
      timeLeftSec: number;
      score: number;
      lines: number;
      koCount: number;
      combo: number;
      level: number;
      rank: number;
      pendingGarbage: number;
      holdPiece: string | null;
      nextPieces: string[];
      targetMode: 'random' | 'leader' | 'low' | 'revenge';
      targetName: string | null;
      danger: boolean;
      respawnSec?: number;
      lastEvent?: string;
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
