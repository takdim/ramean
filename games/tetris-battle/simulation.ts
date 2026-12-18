import type { AvatarId, GameResult, PlayerPublic } from '@ramean/shared';
import { createSeededRng, type SeededRng } from '../_shared/prng';
import {
  GARBAGE_CELL,
  KIND_TO_CELL,
  TARGET_MODE_ORDER,
  TETRIS_BATTLE_CONFIG,
  TETRIS_MODES,
  TETRIS_THEMES,
  TETROMINO_KINDS,
  type CellValue,
  type TargetMode,
  type TetrisBattleConfig,
  type TetrisModeId,
  type TetrisThemeId,
  type TetrominoKind,
} from './config';

// ---------------------------------------------------------------------------
// SRS Tetromino Geometry & Official Wall Kick Tables (Y-up: row 0 = bottom)
// ---------------------------------------------------------------------------

export type RotationState = 0 | 1 | 2 | 3;

export type CellOffset = readonly [number, number]; // [dc, dr]

export const TETROMINO_SHAPES: Record<TetrominoKind, readonly [readonly CellOffset[], readonly CellOffset[], readonly CellOffset[], readonly CellOffset[]]> = {
  I: [
    [[-1, 0], [0, 0], [1, 0], [2, 0]],
    [[1, 1], [1, 0], [1, -1], [1, -2]],
    [[-1, -1], [0, -1], [1, -1], [2, -1]],
    [[0, 1], [0, 0], [0, -1], [0, -2]],
  ],
  O: [
    [[0, 0], [1, 0], [0, 1], [1, 1]],
    [[0, 0], [1, 0], [0, 1], [1, 1]],
    [[0, 0], [1, 0], [0, 1], [1, 1]],
    [[0, 0], [1, 0], [0, 1], [1, 1]],
  ],
  T: [
    [[-1, 0], [0, 0], [1, 0], [0, 1]],
    [[0, 1], [0, 0], [0, -1], [1, 0]],
    [[-1, 0], [0, 0], [1, 0], [0, -1]],
    [[0, 1], [0, 0], [0, -1], [-1, 0]],
  ],
  S: [
    [[0, 1], [1, 1], [-1, 0], [0, 0]],
    [[0, 1], [0, 0], [1, 0], [1, -1]],
    [[0, 0], [1, 0], [-1, -1], [0, -1]],
    [[-1, 1], [-1, 0], [0, 0], [0, -1]],
  ],
  Z: [
    [[-1, 1], [0, 1], [0, 0], [1, 0]],
    [[1, 1], [0, 0], [1, 0], [0, -1]],
    [[-1, 0], [0, 0], [0, -1], [1, -1]],
    [[0, 1], [-1, 0], [0, 0], [-1, -1]],
  ],
  J: [
    [[-1, 1], [-1, 0], [0, 0], [1, 0]],
    [[0, 1], [1, 1], [0, 0], [0, -1]],
    [[-1, 0], [0, 0], [1, 0], [1, -1]],
    [[0, 1], [0, 0], [0, -1], [-1, -1]],
  ],
  L: [
    [[1, 1], [-1, 0], [0, 0], [1, 0]],
    [[0, 1], [0, 0], [0, -1], [1, -1]],
    [[-1, 0], [0, 0], [1, 0], [-1, -1]],
    [[-1, 1], [0, 1], [0, 0], [0, -1]],
  ],
};

// Official SRS kick offsets in Y-up coordinates (dx right, dy up)
const JLSTZ_KICKS: Record<string, readonly CellOffset[]> = {
  '0>1': [[0, 0], [-1, 0], [-1, 1], [0, -2], [-1, -2]],
  '1>0': [[0, 0], [1, 0], [1, -1], [0, 2], [1, 2]],
  '1>2': [[0, 0], [1, 0], [1, -1], [0, 2], [1, 2]],
  '2>1': [[0, 0], [-1, 0], [-1, 1], [0, -2], [-1, -2]],
  '2>3': [[0, 0], [1, 0], [1, 1], [0, -2], [1, -2]],
  '3>2': [[0, 0], [-1, 0], [-1, -1], [0, 2], [-1, 2]],
  '3>0': [[0, 0], [-1, 0], [-1, -1], [0, 2], [-1, 2]],
  '0>3': [[0, 0], [1, 0], [1, 1], [0, -2], [1, -2]],
};

const I_KICKS: Record<string, readonly CellOffset[]> = {
  '0>1': [[0, 0], [-2, 0], [1, 0], [-2, -1], [1, 2]],
  '1>0': [[0, 0], [2, 0], [-1, 0], [2, 1], [-1, -2]],
  '1>2': [[0, 0], [-1, 0], [2, 0], [-1, 2], [2, -1]],
  '2>1': [[0, 0], [1, 0], [-2, 0], [1, -2], [-2, 1]],
  '2>3': [[0, 0], [2, 0], [-1, 0], [2, 1], [-1, -2]],
  '3>2': [[0, 0], [-2, 0], [1, 0], [-2, -1], [1, 2]],
  '3>0': [[0, 0], [1, 0], [-2, 0], [1, -2], [-2, 1]],
  '0>3': [[0, 0], [-1, 0], [2, 0], [-1, 2], [2, -1]],
};

export function getWallKicks(
  kind: TetrominoKind,
  fromRot: RotationState,
  toRot: RotationState,
): readonly CellOffset[] {
  if (kind === 'O') return [[0, 0]];
  const key = `${fromRot}>${toRot}`;
  if (kind === 'I') return I_KICKS[key] ?? [[0, 0]];
  return JLSTZ_KICKS[key] ?? [[0, 0]];
}

// ---------------------------------------------------------------------------
// State Types & Events
// ---------------------------------------------------------------------------

export type TetrisPhase = 'countdown' | 'playing' | 'finished';

export type TetrisMood = 'focus' | 'happy' | 'hype' | 'panic' | 'ko';

export type TSpinKind = 'none' | 'mini' | 'full';

export interface ActivePiece {
  kind: TetrominoKind;
  col: number;
  row: number;
  rot: RotationState;
}

export interface PendingGarbagePacket {
  id: number;
  lines: number;
  senderId: string | null;
  holeCol: number;
  delaySec: number;
}

export interface PlayerPopup {
  id: number;
  text: string;
  subtext?: string;
  color: string;
  timer: number;
  maxTimer: number;
}

export interface TetrisPlayerState {
  id: string;
  name: string;
  avatar: AvatarId;
  color: string;
  /** Board indexed as board[row][col], row 0 = bottom, row 19 = top visible, rows 20..21 = buffer */
  board: CellValue[][];
  bagCursor: number;
  active: ActivePiece | null;
  holdPiece: TetrominoKind | null;
  holdUsedThisLock: boolean;

  alive: boolean;
  eliminatedAtSec: number | null;
  respawnTimer: number;

  score: number;
  lines: number;
  level: number;
  koCount: number;
  deaths: number;
  combo: number;
  maxCombo: number;
  b2bActive: boolean;
  b2bCount: number;
  tetrises: number;
  tSpins: number;
  allClears: number;
  garbageSent: number;
  garbageCancelled: number;
  garbageReceived: number;
  piecesLocked: number;

  targetMode: TargetMode;
  pinnedRandomTargetId: string | null;
  lastAttackerId: string | null;
  pendingGarbage: PendingGarbagePacket[];

  // Gravity & lock timers
  gravityTimer: number;
  lockTimer: number;
  lockResets: number;
  lastActionWasRotation: boolean;
  lastKickIndex: number;

  // Input DAS/ARR state
  leftHeld: boolean;
  rightHeld: boolean;
  softDropHeld: boolean;
  dasDir: -1 | 0 | 1;
  dasTimer: number;
  arrTimer: number;
  softDropTimer: number;

  // Expression & visual feedback timers
  hypeTimer: number;
  happyTimer: number;
  hitFlashTimer: number;
  boardBumpOffset: number;
  lastEventText: string;
  popups: PlayerPopup[];
}

export interface TetrisState {
  phase: TetrisPhase;
  mode: TetrisModeId;
  theme: TetrisThemeId;
  config: TetrisBattleConfig;
  rng: SeededRng;
  bagSequence: TetrominoKind[];
  players: TetrisPlayerState[];
  tick: number;
  elapsedSec: number;
  countdownTimer: number;
  lastCountdownInt: number;
  timeLeftSec: number;
  nextPacketSeq: number;
  nextPopupSeq: number;
  bannerText: string | null;
  bannerTone: 'gold' | 'red' | 'cyan' | 'purple';
  bannerTimer: number;
  shakeIntensity: number;
}

export type TetrisSimEvent =
  | { type: 'countdown_tick'; secondsLeft: number }
  | { type: 'match_start' }
  | { type: 'move'; playerId: string; dir: -1 | 1 }
  | { type: 'rotate'; playerId: string; dir: -1 | 1 }
  | { type: 'hold'; playerId: string; piece: TetrominoKind }
  | { type: 'hard_drop'; playerId: string; rowsDropped: number; col: number; row: number }
  | { type: 'piece_lock'; playerId: string }
  | {
      type: 'line_clear';
      playerId: string;
      lines: number;
      clearedRows: number[];
      combo: number;
      tSpin: TSpinKind;
      isB2B: boolean;
      isAllClear: boolean;
      attackTotal: number;
      cancelled: number;
      netAttack: number;
    }
  | {
      type: 'garbage_cancel';
      playerId: string;
      lines: number;
    }
  | {
      type: 'garbage_send';
      attackerId: string;
      targetId: string;
      lines: number;
      isTetris: boolean;
      isTSpin: boolean;
    }
  | {
      type: 'garbage_rise';
      playerId: string;
      lines: number;
      senderId: string | null;
    }
  | {
      type: 'ko';
      victimId: string;
      attackerId: string | null;
      eliminated: boolean;
      attackerKoCount: number;
    }
  | { type: 'respawn'; playerId: string }
  | { type: 'target_switch'; playerId: string; targetMode: TargetMode; targetId: string | null }
  | { type: 'match_end' };

export interface TetrisPlayerStatSummary {
  playerId: string;
  name: string;
  avatar: AvatarId;
  color: string;
  rank: number;
  alive: boolean;
  score: number;
  lines: number;
  koCount: number;
  tetrises: number;
  tSpins: number;
  maxCombo: number;
  garbageSent: number;
  garbageCancelled: number;
  allClears: number;
}

export interface TetrisMatchSummary {
  mode: TetrisModeId;
  modeLabel: string;
  theme: TetrisThemeId;
  themeLabel: string;
  durationSec: number;
  totalLinesCleared: number;
  totalTetrises: number;
  totalKOs: number;
  totalGarbageSent: number;
  /** 👑 Raja Blok — pemenang / skor tertinggi */
  kingOfBlocksName: string | null;
  /** 💥 Mesin Tetris — TETRIS terbanyak */
  tetrisMachineName: string | null;
  /** 💀 Pembantai KO — KO terbanyak */
  koSlayerName: string | null;
  /** 🔥 Raja Kombo — combo chain tertinggi */
  comboKingName: string | null;
  /** 🧱 Ahli T-Spin — T-Spin terbanyak */
  tSpinMasterName: string | null;
  playerStats: TetrisPlayerStatSummary[];
}

// ---------------------------------------------------------------------------
// Helpers: Bag, Board, Collision, Ghost, Target, Mood
// ---------------------------------------------------------------------------

const COMBO_ATTACK_TABLE = [0, 0, 1, 1, 2, 2, 3, 3, 4, 4, 5] as const;

export function createEmptyBoard(cols: number, totalRows: number): CellValue[][] {
  return Array.from({ length: totalRows }, () => Array<CellValue>(cols).fill(0));
}

export function ensureBagLength(state: TetrisState, minLength: number): void {
  while (state.bagSequence.length < minLength) {
    const bag: TetrominoKind[] = [...TETROMINO_KINDS];
    // Deterministic Fisher-Yates shuffle using match RNG
    for (let i = bag.length - 1; i > 0; i -= 1) {
      const j = state.rng.int(0, i);
      const tmp = bag[i]!;
      bag[i] = bag[j]!;
      bag[j] = tmp;
    }
    state.bagSequence.push(...bag);
  }
}

export function getNextPieces(
  state: TetrisState,
  player: TetrisPlayerState,
  count = state.config.nextPreviewCount,
): TetrominoKind[] {
  ensureBagLength(state, player.bagCursor + count);
  return state.bagSequence.slice(player.bagCursor, player.bagCursor + count);
}

export function getPieceCells(
  kind: TetrominoKind,
  col: number,
  row: number,
  rot: RotationState,
): Array<[number, number]> {
  const offsets = TETROMINO_SHAPES[kind][rot];
  return offsets.map(([dc, dr]) => [col + dc, row + dr]);
}

export function canPlacePiece(
  board: CellValue[][],
  kind: TetrominoKind,
  col: number,
  row: number,
  rot: RotationState,
  cols: number,
  totalRows: number,
): boolean {
  const cells = getPieceCells(kind, col, row, rot);
  for (const [c, r] of cells) {
    if (c < 0 || c >= cols || r < 0 || r >= totalRows) return false;
    if (board[r]![c] !== 0) return false;
  }
  return true;
}

export function getGhostRow(
  board: CellValue[][],
  piece: ActivePiece,
  config: TetrisBattleConfig,
): number {
  const totalRows = config.boardRows + config.bufferRows;
  let r = piece.row;
  while (canPlacePiece(board, piece.kind, piece.col, r - 1, piece.rot, config.boardCols, totalRows)) {
    r -= 1;
  }
  return r;
}

export function getStackHeight(board: CellValue[][]): number {
  for (let r = board.length - 1; r >= 0; r -= 1) {
    const row = board[r]!;
    for (let c = 0; c < row.length; c += 1) {
      if (row[c] !== 0) return r + 1;
    }
  }
  return 0;
}

export function getPendingGarbageCount(player: TetrisPlayerState): number {
  let sum = 0;
  for (const pkt of player.pendingGarbage) sum += pkt.lines;
  return sum;
}

export function getGravityIntervalSec(level: number): number {
  return Math.max(0.048, 0.88 * Math.pow(0.84, Math.max(0, level - 1)));
}

export function getKoAttackMultiplier(koCount: number, config: TetrisBattleConfig): number {
  return 1 + Math.min(koCount * config.koBonusPerBadge, config.maxKoBonus);
}

export function getPlayerMood(player: TetrisPlayerState, config: TetrisBattleConfig): TetrisMood {
  if (!player.alive || player.respawnTimer > 0) return 'ko';
  if (player.hypeTimer > 0) return 'hype';
  const height = getStackHeight(player.board);
  if (height >= config.dangerHeightThreshold || getPendingGarbageCount(player) >= 4) {
    return 'panic';
  }
  if (player.happyTimer > 0) return 'happy';
  return 'focus';
}

export function resolveTargetId(state: TetrisState, attacker: TetrisPlayerState): string | null {
  const candidates = state.players.filter(
    (p) => p.id !== attacker.id && p.alive && p.respawnTimer <= 0,
  );
  if (candidates.length === 0) return null;

  switch (attacker.targetMode) {
    case 'leader': {
      const sorted = [...candidates].sort(
        (a, b) => b.score - a.score || b.koCount - a.koCount || b.lines - a.lines,
      );
      return sorted[0]!.id;
    }
    case 'low': {
      // Target the opponent closest to topping out (highest stack + pending garbage)
      const sorted = [...candidates].sort(
        (a, b) =>
          getStackHeight(b.board) +
          getPendingGarbageCount(b) -
          (getStackHeight(a.board) + getPendingGarbageCount(a)),
      );
      return sorted[0]!.id;
    }
    case 'revenge': {
      if (attacker.lastAttackerId) {
        const found = candidates.find((c) => c.id === attacker.lastAttackerId);
        if (found) return found.id;
      }
      // Fallback to highest KO / score threat
      const sorted = [...candidates].sort((a, b) => b.koCount - a.koCount || b.score - a.score);
      return sorted[0]!.id;
    }
    case 'random':
    default: {
      if (
        attacker.pinnedRandomTargetId &&
        candidates.some((c) => c.id === attacker.pinnedRandomTargetId)
      ) {
        return attacker.pinnedRandomTargetId;
      }
      const picked = candidates[state.rng.int(0, candidates.length - 1)]!;
      attacker.pinnedRandomTargetId = picked.id;
      return picked.id;
    }
  }
}

function pushPopup(
  state: TetrisState,
  player: TetrisPlayerState,
  text: string,
  color: string,
  subtext?: string,
  duration = 1.45,
): void {
  player.popups.push({
    id: ++state.nextPopupSeq,
    text,
    subtext,
    color,
    timer: duration,
    maxTimer: duration,
  });
  if (player.popups.length > 4) {
    player.popups.shift();
  }
  player.lastEventText = subtext ? `${text} ${subtext}` : text;
}

function setBanner(
  state: TetrisState,
  text: string,
  tone: TetrisState['bannerTone'] = 'gold',
  duration = 2.2,
): void {
  state.bannerText = text;
  state.bannerTone = tone;
  state.bannerTimer = duration;
}

// ---------------------------------------------------------------------------
// State Creation & Piece Spawning
// ---------------------------------------------------------------------------

function spawnPieceForPlayer(
  state: TetrisState,
  player: TetrisPlayerState,
  kindOverride?: TetrominoKind,
): boolean {
  const { boardCols, boardRows, bufferRows } = state.config;
  const totalRows = boardRows + bufferRows;

  let kind: TetrominoKind;
  if (kindOverride) {
    kind = kindOverride;
  } else {
    ensureBagLength(state, player.bagCursor + state.config.nextPreviewCount + 1);
    kind = state.bagSequence[player.bagCursor]!;
    player.bagCursor += 1;
  }

  const spawnCol = 4;
  // Spawn at top visible row (19) so piece appears immediately; try buffer row 20 if blocked
  const preferredRows = [boardRows - 1, boardRows];
  for (const r of preferredRows) {
    if (canPlacePiece(player.board, kind, spawnCol, r, 0, boardCols, totalRows)) {
      player.active = { kind, col: spawnCol, row: r, rot: 0 };
      player.gravityTimer = 0;
      player.lockTimer = 0;
      player.lockResets = 0;
      player.lastActionWasRotation = false;
      player.lastKickIndex = 0;
      return true;
    }
  }

  player.active = null;
  return false;
}

export function createTetrisState(
  players: PlayerPublic[],
  mode: TetrisModeId = 'royale',
  theme: TetrisThemeId = 'neon_arcade',
  seed = 1337,
  configOverrides: Partial<TetrisBattleConfig> = {},
): TetrisState {
  const config: TetrisBattleConfig = { ...TETRIS_BATTLE_CONFIG, ...configOverrides };
  const modeMeta = TETRIS_MODES[mode];
  const rng = createSeededRng(seed);
  const totalRows = config.boardRows + config.bufferRows;

  const state: TetrisState = {
    phase: 'countdown',
    mode,
    theme,
    config,
    rng,
    bagSequence: [],
    players: [],
    tick: 0,
    elapsedSec: 0,
    countdownTimer: config.countdownSec,
    lastCountdownInt: Math.ceil(config.countdownSec),
    timeLeftSec: modeMeta.durationSec,
    nextPacketSeq: 0,
    nextPopupSeq: 0,
    bannerText: `${modeMeta.badge} · SIAP-SIAP!`,
    bannerTone: 'purple',
    bannerTimer: config.countdownSec,
    shakeIntensity: 0,
  };

  ensureBagLength(state, 28);

  state.players = players.map((p) => ({
    id: p.id,
    name: p.name,
    avatar: p.avatar,
    color: p.color,
    board: createEmptyBoard(config.boardCols, totalRows),
    bagCursor: 0,
    active: null,
    holdPiece: null,
    holdUsedThisLock: false,
    alive: true,
    eliminatedAtSec: null,
    respawnTimer: 0,
    score: 0,
    lines: 0,
    level: modeMeta.startLevel,
    koCount: 0,
    deaths: 0,
    combo: 0,
    maxCombo: 0,
    b2bActive: false,
    b2bCount: 0,
    tetrises: 0,
    tSpins: 0,
    allClears: 0,
    garbageSent: 0,
    garbageCancelled: 0,
    garbageReceived: 0,
    piecesLocked: 0,
    targetMode: 'random',
    pinnedRandomTargetId: null,
    lastAttackerId: null,
    pendingGarbage: [],
    gravityTimer: 0,
    lockTimer: 0,
    lockResets: 0,
    lastActionWasRotation: false,
    lastKickIndex: 0,
    leftHeld: false,
    rightHeld: false,
    softDropHeld: false,
    dasDir: 0,
    dasTimer: 0,
    arrTimer: 0,
    softDropTimer: 0,
    hypeTimer: 0,
    happyTimer: 0,
    hitFlashTimer: 0,
    boardBumpOffset: 0,
    lastEventText: '',
    popups: [],
  }));

  // Spawn initial piece for each player & assign initial random targets
  for (const player of state.players) {
    spawnPieceForPlayer(state, player);
    resolveTargetId(state, player);
  }

  return state;
}

// ---------------------------------------------------------------------------
// Core Piece Actions: Move, Rotate (SRS), Soft Drop, Hard Drop, Hold, Target
// ---------------------------------------------------------------------------

function isPieceGrounded(
  board: CellValue[][],
  piece: ActivePiece,
  config: TetrisBattleConfig,
): boolean {
  const totalRows = config.boardRows + config.bufferRows;
  return !canPlacePiece(
    board,
    piece.kind,
    piece.col,
    piece.row - 1,
    piece.rot,
    config.boardCols,
    totalRows,
  );
}

function resetLockDelayIfAllowed(player: TetrisPlayerState, config: TetrisBattleConfig): void {
  if (!player.active) return;
  if (isPieceGrounded(player.board, player.active, config) && player.lockResets < config.maxLockResets) {
    player.lockTimer = 0;
    player.lockResets += 1;
  }
}

export function tryMovePiece(
  state: TetrisState,
  player: TetrisPlayerState,
  dc: -1 | 1,
  events: TetrisSimEvent[],
): boolean {
  if (!player.active || !player.alive || player.respawnTimer > 0) return false;
  const { boardCols, boardRows, bufferRows } = state.config;
  const totalRows = boardRows + bufferRows;

  if (
    canPlacePiece(
      player.board,
      player.active.kind,
      player.active.col + dc,
      player.active.row,
      player.active.rot,
      boardCols,
      totalRows,
    )
  ) {
    player.active.col += dc;
    player.lastActionWasRotation = false;
    resetLockDelayIfAllowed(player, state.config);
    events.push({ type: 'move', playerId: player.id, dir: dc });
    return true;
  }
  return false;
}

export function tryRotatePiece(
  state: TetrisState,
  player: TetrisPlayerState,
  dir: 1 | -1,
  events: TetrisSimEvent[],
): boolean {
  if (!player.active || !player.alive || player.respawnTimer > 0) return false;
  const { boardCols, boardRows, bufferRows } = state.config;
  const totalRows = boardRows + bufferRows;
  const piece = player.active;
  const fromRot = piece.rot;
  const toRot = (((fromRot + dir) % 4) + 4) % 4 as RotationState;
  const kicks = getWallKicks(piece.kind, fromRot, toRot);

  for (let i = 0; i < kicks.length; i += 1) {
    const [kc, kr] = kicks[i]!;
    if (
      canPlacePiece(
        player.board,
        piece.kind,
        piece.col + kc,
        piece.row + kr,
        toRot,
        boardCols,
        totalRows,
      )
    ) {
      piece.col += kc;
      piece.row += kr;
      piece.rot = toRot;
      player.lastActionWasRotation = true;
      player.lastKickIndex = i;
      resetLockDelayIfAllowed(player, state.config);
      events.push({ type: 'rotate', playerId: player.id, dir });
      return true;
    }
  }
  return false;
}

export function tryHoldPiece(
  state: TetrisState,
  player: TetrisPlayerState,
  events: TetrisSimEvent[],
): boolean {
  if (!player.active || !player.alive || player.respawnTimer > 0) return false;
  if (player.holdUsedThisLock) return false;

  const currentKind = player.active.kind;
  const prevHold = player.holdPiece;
  player.holdPiece = currentKind;
  player.holdUsedThisLock = true;

  const spawned = prevHold
    ? spawnPieceForPlayer(state, player, prevHold)
    : spawnPieceForPlayer(state, player);

  if (!spawned) {
    handlePlayerTopOut(state, player, events);
    return false;
  }

  events.push({ type: 'hold', playerId: player.id, piece: currentKind });
  return true;
}

export function triggerHardDrop(
  state: TetrisState,
  player: TetrisPlayerState,
  events: TetrisSimEvent[],
): void {
  if (!player.active || !player.alive || player.respawnTimer > 0) return;
  const ghostRow = getGhostRow(player.board, player.active, state.config);
  const dropped = Math.max(0, player.active.row - ghostRow);
  player.active.row = ghostRow;
  if (dropped > 0) {
    player.score += dropped * 2;
    player.lastActionWasRotation = false;
  }
  player.boardBumpOffset = Math.min(0.32, player.boardBumpOffset + 0.16);
  events.push({
    type: 'hard_drop',
    playerId: player.id,
    rowsDropped: dropped,
    col: player.active.col,
    row: player.active.row,
  });
  lockActivePiece(state, player, events);
}

export function cycleTargetMode(
  state: TetrisState,
  player: TetrisPlayerState,
  events: TetrisSimEvent[],
): void {
  const idx = TARGET_MODE_ORDER.indexOf(player.targetMode);
  player.targetMode = TARGET_MODE_ORDER[(idx + 1) % TARGET_MODE_ORDER.length]!;
  if (player.targetMode === 'random') {
    player.pinnedRandomTargetId = null;
  }
  const targetId = resolveTargetId(state, player);
  events.push({
    type: 'target_switch',
    playerId: player.id,
    targetMode: player.targetMode,
    targetId,
  });
}

// ---------------------------------------------------------------------------
// T-Spin Detection, Locking, Line Clearing, Garbage Counter/Attack, KO
// ---------------------------------------------------------------------------

function isCornerOccupied(
  board: CellValue[][],
  col: number,
  row: number,
  cols: number,
  totalRows: number,
): boolean {
  if (col < 0 || col >= cols || row < 0) return true;
  if (row >= totalRows) return false;
  return board[row]![col] !== 0;
}

export function detectTSpin(
  board: CellValue[][],
  piece: ActivePiece,
  lastActionWasRotation: boolean,
  lastKickIndex: number,
  config: TetrisBattleConfig,
): TSpinKind {
  if (piece.kind !== 'T' || !lastActionWasRotation) return 'none';
  const cols = config.boardCols;
  const totalRows = config.boardRows + config.bufferRows;

  const nw = isCornerOccupied(board, piece.col - 1, piece.row + 1, cols, totalRows);
  const ne = isCornerOccupied(board, piece.col + 1, piece.row + 1, cols, totalRows);
  const sw = isCornerOccupied(board, piece.col - 1, piece.row - 1, cols, totalRows);
  const se = isCornerOccupied(board, piece.col + 1, piece.row - 1, cols, totalRows);

  const count = (nw ? 1 : 0) + (ne ? 1 : 0) + (sw ? 1 : 0) + (se ? 1 : 0);
  if (count < 3) return 'none';

  const frontFilled =
    piece.rot === 0
      ? nw && ne
      : piece.rot === 1
        ? ne && se
        : piece.rot === 2
          ? se && sw
          : sw && nw;

  if (frontFilled || lastKickIndex === 4) return 'full';
  return 'mini';
}

function lockActivePiece(
  state: TetrisState,
  player: TetrisPlayerState,
  events: TetrisSimEvent[],
): void {
  const piece = player.active;
  if (!piece) return;

  const { boardCols, boardRows, bufferRows } = state.config;
  const totalRows = boardRows + bufferRows;
  const modeMeta = TETRIS_MODES[state.mode];

  // Detect T-Spin BEFORE writing cells into board
  const tSpin = detectTSpin(
    player.board,
    piece,
    player.lastActionWasRotation,
    player.lastKickIndex,
    state.config,
  );

  // Stamp piece into board
  const cells = getPieceCells(piece.kind, piece.col, piece.row, piece.rot);
  const cellVal = KIND_TO_CELL[piece.kind];
  let allAboveVisible = true;
  for (const [c, r] of cells) {
    if (r >= 0 && r < totalRows && c >= 0 && c < boardCols) {
      player.board[r]![c] = cellVal;
    }
    if (r < boardRows) allAboveVisible = false;
  }

  player.active = null;
  player.holdUsedThisLock = false;
  player.piecesLocked += 1;
  events.push({ type: 'piece_lock', playerId: player.id });

  // Lock-out check: piece completely locked above visible board
  if (allAboveVisible) {
    handlePlayerTopOut(state, player, events);
    return;
  }

  // Find full rows
  const clearedRows: number[] = [];
  for (let r = 0; r < totalRows; r += 1) {
    if (player.board[r]!.every((v) => v !== 0)) {
      clearedRows.push(r);
    }
  }

  const linesCleared = clearedRows.length;

  if (linesCleared > 0) {
    // Remove cleared rows from top to bottom and push empty rows at top
    for (let i = clearedRows.length - 1; i >= 0; i -= 1) {
      player.board.splice(clearedRows[i]!, 1);
      player.board.push(Array<CellValue>(boardCols).fill(0));
    }

    const isAllClear = player.board.every((row) => row.every((v) => v === 0));

    // Update lines, level, combo
    player.lines += linesCleared;
    player.combo += 1;
    if (player.combo > player.maxCombo) player.maxCombo = player.combo;

    const lineLevel = modeMeta.startLevel + Math.floor(player.lines / state.config.linesPerLevel);
    const timeLevel = modeMeta.startLevel + Math.floor(state.elapsedSec / state.config.levelUpEverySec);
    player.level = Math.max(player.level, lineLevel, timeLevel);

    // Scoring & Base Attack
    let baseScore = 0;
    let baseAttack = 0;
    let isDifficult = false;
    let label = '';
    let popupColor = '#38BDF8';

    if (tSpin === 'full') {
      isDifficult = true;
      player.tSpins += 1;
      popupColor = '#C084FC';
      if (linesCleared === 1) {
        baseScore = 800;
        baseAttack = 2;
        label = 'T-SPIN SINGLE!';
      } else if (linesCleared === 2) {
        baseScore = 1200;
        baseAttack = 4;
        label = 'T-SPIN DOUBLE!';
      } else {
        baseScore = 1600;
        baseAttack = 6;
        label = 'T-SPIN TRIPLE!';
      }
    } else if (tSpin === 'mini') {
      isDifficult = true;
      player.tSpins += 1;
      popupColor = '#C084FC';
      baseScore = linesCleared === 1 ? 200 : 400;
      baseAttack = linesCleared === 1 ? 0 : 1;
      label = 'T-SPIN MINI!';
    } else if (linesCleared === 1) {
      baseScore = 100;
      baseAttack = 0;
      label = 'SINGLE';
      popupColor = '#94A3B8';
    } else if (linesCleared === 2) {
      baseScore = 300;
      baseAttack = 1;
      label = 'DOUBLE!';
      popupColor = '#38BDF8';
    } else if (linesCleared === 3) {
      baseScore = 500;
      baseAttack = 2;
      label = 'TRIPLE!';
      popupColor = '#34D399';
    } else {
      isDifficult = true;
      player.tetrises += 1;
      baseScore = 800;
      baseAttack = 4;
      label = 'TETRIS!!';
      popupColor = '#FACC15';
    }

    // Back-to-Back (B2B)
    let isB2B = false;
    if (isDifficult) {
      if (player.b2bActive) {
        isB2B = true;
        player.b2bCount += 1;
        baseAttack += 1;
        baseScore = Math.round(baseScore * 1.5);
      }
      player.b2bActive = true;
    } else {
      player.b2bActive = false;
    }

    // Combo Chain bonus
    const comboIdx = Math.min(player.combo, COMBO_ATTACK_TABLE.length - 1);
    const comboAttack = COMBO_ATTACK_TABLE[comboIdx] ?? 5;
    const comboScore = player.combo >= 2 ? 50 * (player.combo - 1) * player.level : 0;

    // All-Clear bonus
    let allClearAttack = 0;
    let allClearScore = 0;
    if (isAllClear) {
      player.allClears += 1;
      allClearAttack = 6;
      allClearScore = 2000 * player.level;
    }

    player.score += baseScore * player.level + comboScore + allClearScore;

    let totalAttack = baseAttack + comboAttack + allClearAttack;
    if (totalAttack > 0 && modeMeta.attackBonus > 0) {
      totalAttack += modeMeta.attackBonus;
    }
    if (totalAttack > 0) {
      const koMult = getKoAttackMultiplier(player.koCount, state.config);
      totalAttack = Math.floor(totalAttack * koMult);
    }

    // Cancel / Counter pending garbage first!
    let cancelled = 0;
    let remainingAttack = totalAttack;
    while (remainingAttack > 0 && player.pendingGarbage.length > 0) {
      const front = player.pendingGarbage[0]!;
      if (front.lines <= remainingAttack) {
        remainingAttack -= front.lines;
        cancelled += front.lines;
        player.pendingGarbage.shift();
      } else {
        front.lines -= remainingAttack;
        cancelled += remainingAttack;
        remainingAttack = 0;
      }
    }

    if (cancelled > 0) {
      player.garbageCancelled += cancelled;
      events.push({ type: 'garbage_cancel', playerId: player.id, lines: cancelled });
    }

    // Send net attack to target opponent
    const netAttack = remainingAttack;
    let targetPlayer: TetrisPlayerState | null = null;
    if (netAttack > 0) {
      const targetId = resolveTargetId(state, player);
      if (targetId) {
        targetPlayer = state.players.find((p) => p.id === targetId) ?? null;
        if (targetPlayer) {
          const holeCol = state.rng.int(0, boardCols - 1);
          targetPlayer.pendingGarbage.push({
            id: ++state.nextPacketSeq,
            lines: netAttack,
            senderId: player.id,
            holeCol,
            delaySec: state.config.garbageDelaySec,
          });
          player.garbageSent += netAttack;
          events.push({
            type: 'garbage_send',
            attackerId: player.id,
            targetId: targetPlayer.id,
            lines: netAttack,
            isTetris: linesCleared >= 4,
            isTSpin: tSpin !== 'none',
          });
        }
      }
    }

    // Popups, mood & screen shake
    const tags: string[] = [];
    if (isB2B) tags.push('B2B!');
    if (player.combo >= 2) tags.push(`COMBO ×${player.combo}`);
    if (isAllClear) tags.push('ALL CLEAR!');
    if (cancelled > 0 && netAttack === 0) tags.push(`🛡️ TANGKIS ${cancelled}`);
    if (netAttack > 0) tags.push(`+${netAttack} 💥`);

    if (linesCleared >= 4 || tSpin === 'full' || isAllClear || player.combo >= 3) {
      player.hypeTimer = 2.0;
      state.shakeIntensity = Math.max(state.shakeIntensity, linesCleared >= 4 || isAllClear ? 0.55 : 0.35);
      pushPopup(state, player, isAllClear ? '✨ ALL CLEAR!' : label, popupColor, tags.join(' · '), 1.85);
      if (linesCleared >= 4) {
        setBanner(
          state,
          `💥 ${player.name} TETRIS!${netAttack > 0 && targetPlayer ? ` Serang ${targetPlayer.name} +${netAttack}!` : ''}`,
          'gold',
          2.0,
        );
      } else if (isAllClear) {
        setBanner(state, `✨ ${player.name} PERFECT CLEAR!! (+${netAttack} SAMPAH!)`, 'cyan', 2.4);
      }
    } else if (linesCleared >= 2 || cancelled > 0 || player.combo >= 2) {
      player.happyTimer = 1.25;
      pushPopup(state, player, label, popupColor, tags.join(' · '), 1.35);
    }

    events.push({
      type: 'line_clear',
      playerId: player.id,
      lines: linesCleared,
      clearedRows,
      combo: player.combo,
      tSpin,
      isB2B,
      isAllClear,
      attackTotal: totalAttack,
      cancelled,
      netAttack,
    });
  } else {
    // No lines cleared: reset combo, award T-Spin zero-line score if applicable, then apply ready garbage!
    player.combo = 0;
    if (tSpin === 'full') {
      player.score += 400 * player.level;
      player.tSpins += 1;
      pushPopup(state, player, 'T-SPIN!', '#C084FC', undefined, 1.1);
    } else if (tSpin === 'mini') {
      player.score += 100 * player.level;
    }

    // Rise ready pending garbage (delaySec <= 0), capped per lock for fair play
    const overflowed = applyReadyGarbage(state, player, events);
    if (overflowed) {
      handlePlayerTopOut(state, player, events);
      return;
    }
  }

  // Spawn next piece
  const spawned = spawnPieceForPlayer(state, player);
  if (!spawned) {
    handlePlayerTopOut(state, player, events);
  }
}

function applyReadyGarbage(
  state: TetrisState,
  player: TetrisPlayerState,
  events: TetrisSimEvent[],
): boolean {
  const { boardCols, maxGarbagePerRise } = state.config;
  let budget = maxGarbagePerRise;
  let totalRisen = 0;
  let lastSender: string | null = null;
  let overflowed = false;

  while (budget > 0 && player.pendingGarbage.length > 0 && player.pendingGarbage[0]!.delaySec <= 0) {
    const pkt = player.pendingGarbage[0]!;
    const take = Math.min(budget, pkt.lines);
    pkt.lines -= take;
    budget -= take;
    totalRisen += take;
    if (pkt.senderId) lastSender = pkt.senderId;

    for (let i = 0; i < take; i += 1) {
      const poppedTop = player.board.pop()!;
      if (poppedTop.some((v) => v !== 0)) {
        overflowed = true;
      }
      const garbageRow = Array<CellValue>(boardCols).fill(GARBAGE_CELL);
      garbageRow[pkt.holeCol] = 0;
      player.board.unshift(garbageRow);
    }

    if (pkt.lines <= 0) {
      player.pendingGarbage.shift();
    }
  }

  if (totalRisen > 0) {
    player.garbageReceived += totalRisen;
    if (lastSender) player.lastAttackerId = lastSender;
    player.hitFlashTimer = 0.45;
    player.boardBumpOffset = -0.25;
    state.shakeIntensity = Math.max(state.shakeIntensity, Math.min(0.45, totalRisen * 0.08));
    events.push({
      type: 'garbage_rise',
      playerId: player.id,
      lines: totalRisen,
      senderId: lastSender,
    });
  }

  return overflowed;
}

function handlePlayerTopOut(
  state: TetrisState,
  victim: TetrisPlayerState,
  events: TetrisSimEvent[],
): void {
  if (!victim.alive || victim.respawnTimer > 0) return;

  const modeMeta = TETRIS_MODES[state.mode];
  victim.deaths += 1;
  victim.active = null;
  victim.leftHeld = false;
  victim.rightHeld = false;
  victim.softDropHeld = false;
  victim.dasDir = 0;
  victim.dasTimer = 0;
  victim.arrTimer = 0;
  victim.combo = 0;
  victim.b2bActive = false;
  victim.hitFlashTimer = 0.7;

  // Attribute KO to last attacker (or fallback to any attacker who has pending garbage on victim)
  let attackerId = victim.lastAttackerId;
  if (!attackerId && victim.pendingGarbage.length > 0) {
    attackerId = victim.pendingGarbage[0]!.senderId;
  }

  let attacker: TetrisPlayerState | null = null;
  if (attackerId && attackerId !== victim.id) {
    attacker = state.players.find((p) => p.id === attackerId) ?? null;
  }

  if (attacker) {
    attacker.koCount += 1;
    attacker.score += modeMeta.allowRespawn
      ? state.config.koPointsBlitz
      : state.config.koPointsRoyale;
    attacker.hypeTimer = 2.6;
    const bonusPct = Math.round(
      Math.min(attacker.koCount * state.config.koBonusPerBadge, state.config.maxKoBonus) * 100,
    );
    pushPopup(
      state,
      attacker,
      `💀 KO ${victim.name}!`,
      '#F43F5E',
      `+${bonusPct}% SERANGAN`,
      2.2,
    );
  }

  state.shakeIntensity = Math.max(state.shakeIntensity, 0.7);

  if (modeMeta.allowRespawn) {
    // Blitz mode: respawn penalty & temporary downtime
    victim.score = Math.max(0, victim.score - state.config.blitzRespawnPenalty);
    victim.respawnTimer = state.config.blitzRespawnSec;
    victim.pendingGarbage = [];
    pushPopup(
      state,
      victim,
      '💀 KO!',
      '#EF4444',
      `-${state.config.blitzRespawnPenalty} · RESPAWN`,
      2.0,
    );
    setBanner(
      state,
      attacker
        ? `💀 ${attacker.name} KO ${victim.name}! (+${state.config.koPointsBlitz} & Lencana KO)`
        : `💥 ${victim.name} TUMPUKAN PENUH! (-${state.config.blitzRespawnPenalty})`,
      'red',
      2.2,
    );
    events.push({
      type: 'ko',
      victimId: victim.id,
      attackerId: attacker?.id ?? null,
      eliminated: false,
      attackerKoCount: attacker?.koCount ?? 0,
    });
  } else {
    // Battle Royale / Kilat: permanent elimination!
    victim.alive = false;
    victim.eliminatedAtSec = state.elapsedSec;
    victim.pendingGarbage = [];
    pushPopup(state, victim, '💀 ELIMINASI!', '#EF4444', undefined, 3.0);

    const aliveLeft = state.players.filter((p) => p.alive);
    setBanner(
      state,
      attacker
        ? `💀 ${attacker.name} MENUMBANGKAN ${victim.name}! (${aliveLeft.length} TERSISA)`
        : `💀 ${victim.name} TERELIMINASI! (${aliveLeft.length} TERSISA)`,
      'red',
      2.6,
    );

    events.push({
      type: 'ko',
      victimId: victim.id,
      attackerId: attacker?.id ?? null,
      eliminated: true,
      attackerKoCount: attacker?.koCount ?? 0,
    });

    // Refresh anyone targeting the eliminated victim
    for (const p of state.players) {
      if (p.alive && p.pinnedRandomTargetId === victim.id) {
        p.pinnedRandomTargetId = null;
        resolveTargetId(state, p);
      }
    }

    if (aliveLeft.length <= 1) {
      if (aliveLeft[0]) {
        aliveLeft[0].hypeTimer = 5.0;
        aliveLeft[0].score += 1000;
        setBanner(state, `👑 ${aliveLeft[0].name} JUARA TETRIS BATTLE!!`, 'gold', 4.0);
      }
      state.phase = 'finished';
      events.push({ type: 'match_end' });
    }
  }
}

// ---------------------------------------------------------------------------
// Input Handlers (Buttons + Joystick Fallback)
// ---------------------------------------------------------------------------

export function setTetrisButton(
  state: TetrisState,
  playerId: string,
  buttonId: string,
  pressed: boolean,
): TetrisSimEvent[] {
  const events: TetrisSimEvent[] = [];
  const player = state.players.find((p) => p.id === playerId);
  if (!player) return events;

  // Always honor directional releases even during countdown/respawn so holds can never get stuck
  if (!pressed) {
    if (buttonId === 'left') {
      player.leftHeld = false;
      if (player.rightHeld) {
        player.dasDir = 1;
        player.dasTimer = 0;
        player.arrTimer = 0;
      } else if (player.dasDir === -1) {
        player.dasDir = 0;
      }
    } else if (buttonId === 'right') {
      player.rightHeld = false;
      if (player.leftHeld) {
        player.dasDir = -1;
        player.dasTimer = 0;
        player.arrTimer = 0;
      } else if (player.dasDir === 1) {
        player.dasDir = 0;
      }
    } else if (buttonId === 'down') {
      player.softDropHeld = false;
    }
    return events;
  }

  if (state.phase !== 'playing') return events;
  if (!player.alive || player.respawnTimer > 0) return events;

  switch (buttonId) {
    case 'left': {
      player.leftHeld = true;
      player.dasDir = -1;
      player.dasTimer = 0;
      player.arrTimer = 0;
      tryMovePiece(state, player, -1, events);
      break;
    }
    case 'right': {
      player.rightHeld = true;
      player.dasDir = 1;
      player.dasTimer = 0;
      player.arrTimer = 0;
      tryMovePiece(state, player, 1, events);
      break;
    }
    case 'down': {
      player.softDropHeld = true;
      player.softDropTimer = state.config.softDropIntervalSec; // immediate step on next tick
      break;
    }
    case 'rotate_cw':
    case 'rotate':
    case 'a': {
      if (pressed) tryRotatePiece(state, player, 1, events);
      break;
    }
    case 'rotate_ccw':
    case 'b': {
      if (pressed) tryRotatePiece(state, player, -1, events);
      break;
    }
    case 'hard_drop':
    case 'drop': {
      if (pressed) triggerHardDrop(state, player, events);
      break;
    }
    case 'hold': {
      if (pressed) tryHoldPiece(state, player, events);
      break;
    }
    case 'target': {
      if (pressed) cycleTargetMode(state, player, events);
      break;
    }
  }

  return events;
}

export function setTetrisJoystick(
  state: TetrisState,
  playerId: string,
  x: number,
  y: number,
): TetrisSimEvent[] {
  const events: TetrisSimEvent[] = [];
  if (state.phase !== 'playing') return events;
  const player = state.players.find((p) => p.id === playerId);
  if (!player || !player.alive || player.respawnTimer > 0) return events;

  const wantLeft = x < -0.45;
  const wantRight = x > 0.45;
  const wantDown = y > 0.55;

  if (wantLeft !== player.leftHeld) {
    events.push(...setTetrisButton(state, playerId, 'left', wantLeft));
  }
  if (wantRight !== player.rightHeld) {
    events.push(...setTetrisButton(state, playerId, 'right', wantRight));
  }
  if (wantDown !== player.softDropHeld) {
    events.push(...setTetrisButton(state, playerId, 'down', wantDown));
  }
  return events;
}

// ---------------------------------------------------------------------------
// Fixed-Timestep Simulation Step
// ---------------------------------------------------------------------------

export function stepTetrisSimulation(state: TetrisState, dt: number): TetrisSimEvent[] {
  if (state.phase === 'finished') return [];
  const events: TetrisSimEvent[] = [];
  state.tick += 1;

  if (state.bannerTimer > 0) {
    state.bannerTimer = Math.max(0, state.bannerTimer - dt);
    if (state.bannerTimer <= 0) state.bannerText = null;
  }
  state.shakeIntensity = Math.max(0, state.shakeIntensity - dt * 1.9);

  // 1. Countdown Phase
  if (state.phase === 'countdown') {
    state.countdownTimer -= dt;
    const ceilSec = Math.max(0, Math.ceil(state.countdownTimer));
    if (ceilSec < state.lastCountdownInt && ceilSec > 0) {
      state.lastCountdownInt = ceilSec;
      events.push({ type: 'countdown_tick', secondsLeft: ceilSec });
    }
    if (state.countdownTimer <= 0) {
      state.phase = 'playing';
      setBanner(state, `⚔️ ${TETRIS_MODES[state.mode].name.toUpperCase()} DIMULAI!`, 'cyan', 2.0);
      events.push({ type: 'match_start' });
    }
    return events;
  }

  // 2. Playing Phase Timers
  state.elapsedSec += dt;
  state.timeLeftSec = Math.max(0, state.timeLeftSec - dt);
  const modeMeta = TETRIS_MODES[state.mode];
  const { boardCols, boardRows, bufferRows } = state.config;
  const totalRows = boardRows + bufferRows;

  // 3. Per-Player Simulation
  for (const player of state.players) {
    // Visual timers
    if (player.hypeTimer > 0) player.hypeTimer = Math.max(0, player.hypeTimer - dt);
    if (player.happyTimer > 0) player.happyTimer = Math.max(0, player.happyTimer - dt);
    if (player.hitFlashTimer > 0) player.hitFlashTimer = Math.max(0, player.hitFlashTimer - dt);
    if (Math.abs(player.boardBumpOffset) > 0.001) {
      player.boardBumpOffset *= Math.max(0, 1 - dt * 12);
    } else {
      player.boardBumpOffset = 0;
    }

    // Update popups
    if (player.popups.length > 0) {
      player.popups = player.popups.filter((pop) => {
        pop.timer -= dt;
        return pop.timer > 0;
      });
    }

    if (!player.alive) continue;

    // Handle Blitz respawn downtime
    if (player.respawnTimer > 0) {
      player.respawnTimer = Math.max(0, player.respawnTimer - dt);
      if (player.respawnTimer <= 0) {
        player.board = createEmptyBoard(boardCols, totalRows);
        player.pendingGarbage = [];
        player.holdUsedThisLock = false;
        player.lastAttackerId = null;
        player.leftHeld = false;
        player.rightHeld = false;
        player.softDropHeld = false;
        player.dasDir = 0;
        player.dasTimer = 0;
        player.arrTimer = 0;
        spawnPieceForPlayer(state, player);
        pushPopup(state, player, '⚡ RESPAWN!', '#22C55E', undefined, 1.2);
        events.push({ type: 'respawn', playerId: player.id });
      }
      continue;
    }

    // Time-based level ramp
    const timeLevel = modeMeta.startLevel + Math.floor(state.elapsedSec / state.config.levelUpEverySec);
    if (timeLevel > player.level) {
      player.level = timeLevel;
    }

    // Tick pending garbage delay timers
    for (const pkt of player.pendingGarbage) {
      if (pkt.delaySec > 0) {
        pkt.delaySec = Math.max(0, pkt.delaySec - dt);
      }
    }

    // DAS / ARR horizontal movement
    if (player.dasDir !== 0 && player.active) {
      player.dasTimer += dt;
      if (player.dasTimer >= state.config.dasSec) {
        player.arrTimer += dt;
        while (player.arrTimer >= state.config.arrSec) {
          player.arrTimer -= state.config.arrSec;
          const moved = tryMovePiece(state, player, player.dasDir, events);
          if (!moved) break;
        }
      }
    }

    if (!player.active) continue;

    // Gravity & Soft Drop
    const gravInterval = getGravityIntervalSec(player.level);
    if (player.softDropHeld) {
      player.softDropTimer += dt;
      const stepInterval = Math.min(state.config.softDropIntervalSec, gravInterval);
      while (player.softDropTimer >= stepInterval && player.active) {
        player.softDropTimer -= stepInterval;
        if (
          canPlacePiece(
            player.board,
            player.active.kind,
            player.active.col,
            player.active.row - 1,
            player.active.rot,
            boardCols,
            totalRows,
          )
        ) {
          player.active.row -= 1;
          player.score += 1;
          player.gravityTimer = 0;
          player.lastActionWasRotation = false;
        } else {
          break;
        }
      }
    } else {
      player.gravityTimer += dt;
      while (player.gravityTimer >= gravInterval && player.active) {
        player.gravityTimer -= gravInterval;
        if (
          canPlacePiece(
            player.board,
            player.active.kind,
            player.active.col,
            player.active.row - 1,
            player.active.rot,
            boardCols,
            totalRows,
          )
        ) {
          player.active.row -= 1;
          player.lastActionWasRotation = false;
        } else {
          break;
        }
      }
    }

    // Lock Delay when grounded
    if (player.active && isPieceGrounded(player.board, player.active, state.config)) {
      player.lockTimer += dt;
      if (player.lockTimer >= state.config.lockDelaySec) {
        lockActivePiece(state, player, events);
        if ((state.phase as TetrisPhase) === 'finished') {
          return events;
        }
      }
    } else if (player.active) {
      player.lockTimer = 0;
    }
  }

  // 4. Match Timer End
  if (state.timeLeftSec <= 0 && (state.phase as TetrisPhase) !== 'finished') {
    state.phase = 'finished';
    const results = computeTetrisResults(state);
    if (results[0]) {
      setBanner(state, `🏆 WAKTU HABIS! ${results[0].name} JUARA!`, 'gold', 4.0);
    }
    events.push({ type: 'match_end' });
  }

  return events;
}

// ---------------------------------------------------------------------------
// Results & Podium Summary
// ---------------------------------------------------------------------------

export function sortPlayersForRanking(state: TetrisState): TetrisPlayerState[] {
  const modeMeta = TETRIS_MODES[state.mode];
  return [...state.players].sort((a, b) => {
    if (!modeMeta.allowRespawn) {
      // Battle Royale & Kilat: alive first, then later elimination time, then score/KO
      if (a.alive !== b.alive) return a.alive ? -1 : 1;
      if (!a.alive && !b.alive) {
        const diff = (b.eliminatedAtSec ?? 0) - (a.eliminatedAtSec ?? 0);
        if (Math.abs(diff) > 0.001) return diff;
      }
    }
    return b.score - a.score || b.koCount - a.koCount || b.lines - a.lines;
  });
}

export function computeTetrisResults(state: TetrisState): GameResult[] {
  const sorted = sortPlayersForRanking(state);
  const modeMeta = TETRIS_MODES[state.mode];
  let currentRank = 1;

  return sorted.map((p, idx) => {
    const prev = idx > 0 ? sorted[idx - 1] : undefined;
    if (prev) {
      const sameSurvival =
        modeMeta.allowRespawn ||
        (prev.alive === p.alive &&
          Math.abs((prev.eliminatedAtSec ?? 0) - (p.eliminatedAtSec ?? 0)) <= 0.001);
      if (!sameSurvival || prev.score > p.score || prev.koCount > p.koCount) {
        currentRank = idx + 1;
      }
    }
    return {
      playerId: p.id,
      name: p.name,
      avatar: p.avatar,
      color: p.color,
      score: p.score,
      rank: currentRank,
    };
  });
}

export function buildTetrisSummary(state: TetrisState): TetrisMatchSummary {
  const results = computeTetrisResults(state);
  const rankMap = new Map(results.map((r) => [r.playerId, r.rank]));

  const byTetris = [...state.players].sort((a, b) => b.tetrises - a.tetrises || b.lines - a.lines);
  const byKo = [...state.players].sort((a, b) => b.koCount - a.koCount || b.garbageSent - a.garbageSent);
  const byCombo = [...state.players].sort((a, b) => b.maxCombo - a.maxCombo || b.lines - a.lines);
  const byTSpin = [...state.players].sort((a, b) => b.tSpins - a.tSpins || b.score - a.score);

  const playerStats: TetrisPlayerStatSummary[] = sortPlayersForRanking(state).map((p) => ({
    playerId: p.id,
    name: p.name,
    avatar: p.avatar,
    color: p.color,
    rank: rankMap.get(p.id) ?? 1,
    alive: p.alive,
    score: p.score,
    lines: p.lines,
    koCount: p.koCount,
    tetrises: p.tetrises,
    tSpins: p.tSpins,
    maxCombo: p.maxCombo,
    garbageSent: p.garbageSent,
    garbageCancelled: p.garbageCancelled,
    allClears: p.allClears,
  }));

  return {
    mode: state.mode,
    modeLabel: TETRIS_MODES[state.mode].name,
    theme: state.theme,
    themeLabel: TETRIS_THEMES[state.theme].name,
    durationSec: Math.round(state.elapsedSec),
    totalLinesCleared: state.players.reduce((s, p) => s + p.lines, 0),
    totalTetrises: state.players.reduce((s, p) => s + p.tetrises, 0),
    totalKOs: state.players.reduce((s, p) => s + p.koCount, 0),
    totalGarbageSent: state.players.reduce((s, p) => s + p.garbageSent, 0),
    kingOfBlocksName: results[0]?.name ?? null,
    tetrisMachineName: byTetris[0] && byTetris[0].tetrises > 0 ? byTetris[0].name : null,
    koSlayerName: byKo[0] && byKo[0].koCount > 0 ? byKo[0].name : null,
    comboKingName: byCombo[0] && byCombo[0].maxCombo >= 2 ? byCombo[0].name : null,
    tSpinMasterName: byTSpin[0] && byTSpin[0].tSpins > 0 ? byTSpin[0].name : null,
    playerStats,
  };
}
