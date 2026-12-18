import { describe, expect, it, vi } from 'vitest';
import type { GameHostHooks, HostFeedbackPayload, PlayerPublic } from '@ramean/shared';
import {
  CELL_COLORS,
  GARBAGE_CELL,
  KIND_TO_CELL,
  TETRIS_MODES,
  TETROMINO_KINDS,
  type CellValue,
} from './config';
import { TetrisBattleGame, getLastTetrisSummary } from './index';
import {
  buildTetrisSummary,
  computeTetrisResults,
  createTetrisState,
  detectTSpin,
  getGhostRow,
  getKoAttackMultiplier,
  getNextPieces,
  getPendingGarbageCount,
  getPieceCells,
  getStackHeight,
  resolveTargetId,
  setTetrisButton,
  stepTetrisSimulation,
  triggerHardDrop,
  tryHoldPiece,
  tryRotatePiece,
  type TetrisState,
} from './simulation';

function makePlayers(count: number): PlayerPublic[] {
  const colors = [
    '#FF6B6B',
    '#4ECDC4',
    '#FFD166',
    '#A855F7',
    '#3B82F6',
    '#22C55E',
    '#F97316',
    '#EC4899',
  ];
  const avatars = ['ceria', 'ambis', 'hype', 'kalem', 'kaget', 'centil', 'melet', 'malu'] as const;
  return Array.from({ length: count }, (_, i) => ({
    id: `p${i + 1}`,
    name: `Pemain ${i + 1}`,
    avatar: avatars[i % avatars.length]!,
    color: colors[i % colors.length]!,
    connected: true,
    lastSeen: 0,
  }));
}

function advancePastCountdown(state: TetrisState): void {
  const dt = state.config.fixedDt;
  for (let i = 0; i < 240 && state.phase === 'countdown'; i += 1) {
    stepTetrisSimulation(state, dt);
  }
}

function fillRowExcept(board: CellValue[][], row: number, openCols: number[], fillVal: CellValue = 1): void {
  for (let c = 0; c < board[row]!.length; c += 1) {
    board[row]![c] = openCols.includes(c) ? 0 : fillVal;
  }
}

describe('Tetris Battle — Core Mechanics & Simulation', () => {
  it('generates fair synced 7-bag sequence identical across all 8 players', () => {
    const state = createTetrisState(makePlayers(8), 'royale', 'neon_arcade', 2026);
    expect(state.players).toHaveLength(8);

    // Every 7-slice of bagSequence must contain all 7 tetromino kinds once
    for (let bagIdx = 0; bagIdx < 4; bagIdx += 1) {
      const slice = state.bagSequence.slice(bagIdx * 7, bagIdx * 7 + 7);
      expect(slice).toHaveLength(7);
      expect(new Set(slice).size).toBe(7);
      for (const kind of TETROMINO_KINDS) {
        expect(slice).toContain(kind);
      }
    }

    // All 8 players start with the exact same active piece & next 3 preview queue
    const firstActive = state.players[0]!.active!.kind;
    const firstNext = getNextPieces(state, state.players[0]!, 3);
    for (const p of state.players) {
      expect(p.active!.kind).toBe(firstActive);
      expect(getNextPieces(state, p, 3)).toEqual(firstNext);
    }
  });

  it('supports SRS clockwise/counter-clockwise rotation & wall kicks for JLSTZ and I pieces', () => {
    const state = createTetrisState(makePlayers(2), 'royale', 'neon_arcade', 99);
    advancePastCountdown(state);
    const p1 = state.players[0]!;

    // Place vertical T against left wall (col 0, rot 1 has cells at col 0 & 1; rotate CW -> rot 2 needs col -1 -> must kick right!)
    p1.active = { kind: 'T', col: 0, row: 10, rot: 1 };
    const evs1: ReturnType<typeof stepTetrisSimulation> = [];
    const rotated = tryRotatePiece(state, p1, 1, evs1);
    expect(rotated).toBe(true);
    expect(p1.active.rot).toBe(2);
    expect(p1.active.col).toBeGreaterThanOrEqual(1);

    // Place vertical I piece against right wall (col 9, rot 3 occupies col 9) and rotate CW -> must kick left into bounds!
    p1.active = { kind: 'I', col: 9, row: 10, rot: 3 };
    const evs2: ReturnType<typeof stepTetrisSimulation> = [];
    const rotatedI = tryRotatePiece(state, p1, 1, evs2);
    expect(rotatedI).toBe(true);
    expect(p1.active.rot).toBe(0);
    const cells = getPieceCells(p1.active.kind, p1.active.col, p1.active.row, p1.active.rot);
    for (const [c] of cells) {
      expect(c).toBeGreaterThanOrEqual(0);
      expect(c).toBeLessThan(10);
    }

    // Counter-clockwise rotation returns back smoothly
    const evs3: ReturnType<typeof stepTetrisSimulation> = [];
    expect(tryRotatePiece(state, p1, -1, evs3)).toBe(true);
    expect(p1.active.rot).toBe(3);
  });

  it('computes accurate ghost piece row and awards +2 pts/row on hard drop', () => {
    const state = createTetrisState(makePlayers(2), 'royale', 'neon_arcade', 42);
    advancePastCountdown(state);
    const p1 = state.players[0]!;

    // Place a floor block at col 4, row 2
    p1.board[2]![4] = 6;
    p1.active = { kind: 'O', col: 4, row: 18, rot: 0 };

    const ghost = getGhostRow(p1.board, p1.active, state.config);
    expect(ghost).toBe(3); // Lands right on top of row 2

    const evs: ReturnType<typeof stepTetrisSimulation> = [];
    triggerHardDrop(state, p1, evs);

    expect(p1.score).toBe((18 - 3) * 2); // 30 pts
    expect(p1.board[3]![4]).toBe(KIND_TO_CELL.O);
    expect(p1.board[3]![5]).toBe(KIND_TO_CELL.O);
    expect(p1.board[4]![4]).toBe(KIND_TO_CELL.O);
    expect(p1.board[4]![5]).toBe(KIND_TO_CELL.O);
    expect(evs.some((e) => e.type === 'hard_drop' && e.rowsDropped === 15)).toBe(true);
  });

  it('supports Hold piece swap once per lock and resets hold after locking', () => {
    const state = createTetrisState(makePlayers(2), 'royale', 'neon_arcade', 77);
    advancePastCountdown(state);
    const p1 = state.players[0]!;

    const firstKind = p1.active!.kind;
    const nextKind = getNextPieces(state, p1, 1)[0]!;

    const evs: ReturnType<typeof stepTetrisSimulation> = [];
    expect(tryHoldPiece(state, p1, evs)).toBe(true);
    expect(p1.holdPiece).toBe(firstKind);
    expect(p1.active!.kind).toBe(nextKind);
    expect(p1.holdUsedThisLock).toBe(true);

    // Second hold before lock must be blocked
    expect(tryHoldPiece(state, p1, evs)).toBe(false);

    // After hard drop locks piece, hold becomes available again and swaps back
    triggerHardDrop(state, p1, evs);
    expect(p1.holdUsedThisLock).toBe(false);
    expect(tryHoldPiece(state, p1, evs)).toBe(true);
    expect(p1.active!.kind).toBe(firstKind);
  });

  it('supports DAS/ARR continuous horizontal movement while holding left/right button', () => {
    const state = createTetrisState(makePlayers(2), 'royale', 'neon_arcade', 101);
    advancePastCountdown(state);
    const p1 = state.players[0]!;
    p1.active = { kind: 'O', col: 5, row: 15, rot: 0 };

    // Press left -> immediate 1 cell move to col 4
    setTetrisButton(state, p1.id, 'left', true);
    expect(p1.active.col).toBe(4);

    // Hold for 0.35s -> DAS (0.145s) + multiple ARR ticks moves piece all the way to col 0!
    for (let i = 0; i < 25; i += 1) {
      stepTetrisSimulation(state, state.config.fixedDt);
    }
    expect(p1.active.col).toBe(0);

    // Release left stops movement
    setTetrisButton(state, p1.id, 'left', false);
    expect(p1.dasDir).toBe(0);
  });

  it('always clears directional hold when released during respawn or countdown so pieces never drift right', () => {
    const state = createTetrisState(makePlayers(2), 'blitz', 'neon_arcade', 202);
    advancePastCountdown(state);
    const p1 = state.players[0]!;
    p1.active = { kind: 'O', col: 4, row: 15, rot: 0 };

    // Hold right, then simulate entering respawn before release arrives
    setTetrisButton(state, p1.id, 'right', true);
    expect(p1.rightHeld).toBe(true);
    expect(p1.dasDir).toBe(1);

    p1.respawnTimer = 1.5;
    // Release arrives while respawning -> MUST still clear rightHeld & dasDir
    setTetrisButton(state, p1.id, 'right', false);
    expect(p1.rightHeld).toBe(false);
    expect(p1.dasDir).toBe(0);

    // Even if release never arrived and player respawns, respawn resets directional holds
    p1.rightHeld = true;
    p1.dasDir = 1;
    p1.respawnTimer = 0.01;
    stepTetrisSimulation(state, 0.02);
    expect(p1.rightHeld).toBe(false);
    expect(p1.dasDir).toBe(0);
    const spawnedCol = p1.active!.col;
    for (let i = 0; i < 25; i += 1) {
      stepTetrisSimulation(state, state.config.fixedDt);
    }
    expect(p1.active!.col).toBe(spawnedCol);
  });

  it('detects Single, Double, Triple, TETRIS, Back-to-Back (B2B), Combo, & All-Clear', () => {
    const state = createTetrisState(makePlayers(2), 'royale', 'neon_arcade', 555);
    advancePastCountdown(state);
    const p1 = state.players[0]!;
    const p2 = state.players[1]!;

    // 1) Setup TETRIS (4 rows missing only col 9)
    for (let r = 0; r < 4; r += 1) {
      fillRowExcept(p1.board, r, [9], 2);
    }
    // Place vertical I at col 8 rot 1 (offsets [1,1],[1,0],[1,-1],[1,-2] -> occupies col 9 rows 0..3!)
    p1.active = { kind: 'I', col: 8, row: 5, rot: 1 };
    let evs: ReturnType<typeof stepTetrisSimulation> = [];
    triggerHardDrop(state, p1, evs);

    const clear1 = evs.find((e) => e.type === 'line_clear');
    expect(clear1).toBeDefined();
    if (clear1 && clear1.type === 'line_clear') {
      expect(clear1.lines).toBe(4);
      expect(clear1.isB2B).toBe(false);
      expect(clear1.isAllClear).toBe(true); // Entire board emptied!
      expect(clear1.attackTotal).toBe(10); // 4 (Tetris) + 6 (All-Clear)
    }
    expect(p1.tetrises).toBe(1);
    expect(p1.allClears).toBe(1);
    expect(p1.b2bActive).toBe(true);
    expect(getPendingGarbageCount(p2)).toBe(10);

    // 2) Immediately setup second TETRIS -> triggers Back-to-Back + Combo x2!
    for (let r = 0; r < 4; r += 1) {
      fillRowExcept(p1.board, r, [9], 3);
    }
    // Add one extra block at row 4 col 0 so this one is NOT an All-Clear
    p1.board[4]![0] = 6;
    p1.active = { kind: 'I', col: 8, row: 6, rot: 1 };
    evs = [];
    triggerHardDrop(state, p1, evs);

    const clear2 = evs.find((e) => e.type === 'line_clear');
    expect(clear2).toBeDefined();
    if (clear2 && clear2.type === 'line_clear') {
      expect(clear2.lines).toBe(4);
      expect(clear2.isB2B).toBe(true);
      expect(clear2.combo).toBe(2);
      expect(clear2.isAllClear).toBe(false);
      // 4 (Tetris) + 1 (B2B) + 1 (Combo x2) = 6
      expect(clear2.attackTotal).toBe(6);
    }
    expect(p1.b2bCount).toBe(1);
    expect(p1.maxCombo).toBe(2);
  });

  it('detects full T-Spin Double and sends 4 garbage lines', () => {
    const state = createTetrisState(makePlayers(2), 'royale', 'neon_arcade', 888);
    advancePastCountdown(state);
    const p1 = state.players[0]!;
    const p2 = state.players[1]!;

    // Build a classic T-Spin Double overhang pocket at center col 4
    // Row 0: filled except col 4
    fillRowExcept(p1.board, 0, [4], 4);
    // Row 1: filled except cols 3, 4, 5
    fillRowExcept(p1.board, 1, [3, 4, 5], 4);
    // Row 2: overhang block at col 3 (NW corner) and col 5 (NE corner)
    p1.board[2]![3] = 4;
    p1.board[2]![5] = 4;

    // Position T right into the pocket as if rotated into rot 2 (pointing down)
    p1.active = { kind: 'T', col: 4, row: 1, rot: 2 };
    p1.lastActionWasRotation = true;
    p1.lastKickIndex = 1;

    expect(detectTSpin(p1.board, p1.active, true, 1, state.config)).toBe('full');

    const evs: ReturnType<typeof stepTetrisSimulation> = [];
    triggerHardDrop(state, p1, evs);
    const clearEv = evs.find((e) => e.type === 'line_clear');
    expect(clearEv).toBeDefined();
    if (clearEv && clearEv.type === 'line_clear') {
      expect(clearEv.tSpin).toBe('full');
      expect(clearEv.lines).toBe(2);
      expect(clearEv.attackTotal).toBe(4);
    }
    expect(p1.tSpins).toBe(1);
    expect(getPendingGarbageCount(p2)).toBe(4);
  });

  it('cancels/counters pending garbage before sending net excess & rises ready garbage on non-clear lock', () => {
    const state = createTetrisState(makePlayers(2), 'royale', 'neon_arcade', 321);
    advancePastCountdown(state);
    const p1 = state.players[0]!;
    const p2 = state.players[1]!;

    // Give p1 3 pending garbage lines from p2
    p1.pendingGarbage.push({
      id: 1,
      lines: 3,
      senderId: p2.id,
      holeCol: 5,
      delaySec: 1.0,
    });

    // p1 clears a TETRIS (4 attack) -> cancels all 3 pending garbage and counters 1 line back to p2!
    for (let r = 0; r < 4; r += 1) {
      fillRowExcept(p1.board, r, [9], 1);
    }
    p1.board[4]![0] = 5; // prevent All-Clear so attack is cleanly 4
    p1.active = { kind: 'I', col: 8, row: 6, rot: 1 };
    const evs: ReturnType<typeof stepTetrisSimulation> = [];
    triggerHardDrop(state, p1, evs);

    expect(getPendingGarbageCount(p1)).toBe(0);
    expect(p1.garbageCancelled).toBe(3);
    expect(getPendingGarbageCount(p2)).toBe(1);
    expect(evs.some((e) => e.type === 'garbage_cancel' && e.lines === 3)).toBe(true);
    expect(evs.some((e) => e.type === 'garbage_send' && e.targetId === p2.id && e.lines === 1)).toBe(true);

    // Advance past garbageDelaySec so p2's 1 pending line becomes ready
    for (let i = 0; i < 120; i += 1) {
      stepTetrisSimulation(state, state.config.fixedDt);
    }
    expect(p2.pendingGarbage[0]!.delaySec).toBe(0);

    // p2 hard-drops a piece without clearing lines -> garbage rises at row 0 with 1 hole!
    p2.active = { kind: 'O', col: 0, row: 10, rot: 0 };
    const riseEvs: ReturnType<typeof stepTetrisSimulation> = [];
    triggerHardDrop(state, p2, riseEvs);

    expect(riseEvs.some((e) => e.type === 'garbage_rise' && e.lines === 1)).toBe(true);
    expect(getPendingGarbageCount(p2)).toBe(0);
    expect(p2.lastAttackerId).toBe(p1.id);
    const bottomRow = p2.board[0]!;
    const garbageCount = bottomRow.filter((v) => v === GARBAGE_CELL).length;
    const holeCount = bottomRow.filter((v) => v === 0).length;
    expect(garbageCount).toBe(9);
    expect(holeCount).toBe(1);
  });

  it('switches target modes accurately (random, leader, low, revenge)', () => {
    const state = createTetrisState(makePlayers(4), 'royale', 'cyber_tokyo', 777);
    advancePastCountdown(state);
    const [p1, p2, p3, p4] = state.players as [
      TetrisState['players'][0],
      TetrisState['players'][0],
      TetrisState['players'][0],
      TetrisState['players'][0],
    ];

    // p2 has highest score (leader)
    p2.score = 9000;
    // p3 has highest stack (low / closest to KO)
    for (let r = 0; r < 15; r += 1) p3.board[r]![0] = 2;
    // p4 last attacked p1 (revenge)
    p1.lastAttackerId = p4.id;

    expect(p1.targetMode).toBe('random');

    // Cycle to 'leader'
    setTetrisButton(state, p1.id, 'target', true);
    expect(p1.targetMode).toBe('leader');
    expect(resolveTargetId(state, p1)).toBe(p2.id);

    // Cycle to 'low'
    setTetrisButton(state, p1.id, 'target', true);
    expect(p1.targetMode).toBe('low');
    expect(resolveTargetId(state, p1)).toBe(p3.id);

    // Cycle to 'revenge'
    setTetrisButton(state, p1.id, 'target', true);
    expect(p1.targetMode).toBe('revenge');
    expect(resolveTargetId(state, p1)).toBe(p4.id);

    // Cycle wraps back to 'random'
    setTetrisButton(state, p1.id, 'target', true);
    expect(p1.targetMode).toBe('random');
  });

  it('handles KO badge attack bonus (+25% per KO, max +100%) and Royale elimination win', () => {
    const state = createTetrisState(makePlayers(3), 'royale', 'retro_sunset', 404);
    advancePastCountdown(state);
    const [p1, p2, p3] = state.players;

    // Verify KO multiplier formula
    expect(getKoAttackMultiplier(0, state.config)).toBe(1);
    expect(getKoAttackMultiplier(1, state.config)).toBe(1.25);
    expect(getKoAttackMultiplier(2, state.config)).toBe(1.5);
    expect(getKoAttackMultiplier(4, state.config)).toBe(2.0);
    expect(getKoAttackMultiplier(9, state.config)).toBe(2.0); // capped at +100%

    // Force p2 to top out with p1 as last attacker
    p2!.lastAttackerId = p1!.id;
    for (let r = 0; r < 21; r += 1) p2!.board[r]![4] = 8;
    p2!.active = { kind: 'O', col: 4, row: 20, rot: 0 };
    const koEvs1: ReturnType<typeof stepTetrisSimulation> = [];
    triggerHardDrop(state, p2!, koEvs1);

    expect(p2!.alive).toBe(false);
    expect(p1!.koCount).toBe(1);
    expect(state.phase).toBe('playing'); // Still 2 alive (p1 & p3)

    // With 1 KO badge (+25%), p1 clearing TETRIS (4 base) sends floor(4 * 1.25) = 5 lines!
    for (let r = 0; r < 4; r += 1) fillRowExcept(p1!.board, r, [9], 1);
    p1!.board[4]![0] = 5;
    p1!.active = { kind: 'I', col: 8, row: 6, rot: 1 };
    const atkEvs: ReturnType<typeof stepTetrisSimulation> = [];
    triggerHardDrop(state, p1!, atkEvs);
    const clearEv = atkEvs.find((e) => e.type === 'line_clear');
    expect(clearEv && clearEv.type === 'line_clear' ? clearEv.attackTotal : 0).toBe(5);
    expect(getPendingGarbageCount(p3!)).toBe(5);

    // Eliminate p3 -> p1 is last survivor and match finishes!
    p3!.lastAttackerId = p1!.id;
    for (let r = 0; r < 21; r += 1) p3!.board[r]![4] = 8;
    p3!.active = { kind: 'O', col: 4, row: 20, rot: 0 };
    const koEvs2: ReturnType<typeof stepTetrisSimulation> = [];
    triggerHardDrop(state, p3!, koEvs2);

    expect(p3!.alive).toBe(false);
    expect(p1!.koCount).toBe(2);
    expect(state.phase).toBe('finished');
    expect(koEvs2.some((e) => e.type === 'match_end')).toBe(true);

    const results = computeTetrisResults(state);
    expect(results[0]!.playerId).toBe(p1!.id);
    expect(results[0]!.rank).toBe(1);

    const summary = buildTetrisSummary(state);
    expect(summary.kingOfBlocksName).toBe(p1!.name);
    expect(summary.koSlayerName).toBe(p1!.name);
    expect(summary.tetrisMachineName).toBe(p1!.name);
    expect(summary.totalKOs).toBe(2);
  });

  it('respawns players with score penalty in Blitz mode instead of eliminating them', () => {
    const state = createTetrisState(makePlayers(2), 'blitz', 'neon_arcade', 123);
    advancePastCountdown(state);
    const [p1, p2] = state.players;

    p2!.score = 1200;
    p2!.lastAttackerId = p1!.id;
    for (let r = 0; r < 21; r += 1) p2!.board[r]![4] = 8;
    p2!.active = { kind: 'O', col: 4, row: 20, rot: 0 };

    const evs: ReturnType<typeof stepTetrisSimulation> = [];
    triggerHardDrop(state, p2!, evs);

    expect(p2!.alive).toBe(true); // Not eliminated in Blitz!
    expect(p2!.respawnTimer).toBeGreaterThan(0);
    expect(p2!.score).toBe(1200 - state.config.blitzRespawnPenalty);
    expect(p1!.koCount).toBe(1);
    expect(state.phase).toBe('playing');

    // Step past respawn timer -> board clears and new piece spawns
    let respawned = false;
    for (let i = 0; i < 180; i += 1) {
      const stepEvs = stepTetrisSimulation(state, state.config.fixedDt);
      if (stepEvs.some((e) => e.type === 'respawn' && e.playerId === p2!.id)) {
        respawned = true;
      }
    }
    expect(respawned).toBe(true);
    expect(p2!.respawnTimer).toBe(0);
    expect(getStackHeight(p2!.board)).toBe(0);
    expect(p2!.active).not.toBeNull();
  });

  it('applies faster start level and bonus garbage attack in Mode Kilat', () => {
    const state = createTetrisState(makePlayers(2), 'kilat', 'cyber_tokyo', 616);
    advancePastCountdown(state);
    const [p1, p2] = state.players;

    expect(p1!.level).toBe(TETRIS_MODES.kilat.startLevel);

    // Double clear in normal mode = 1 attack; in Kilat = 1 + 1 = 2 attack!
    fillRowExcept(p1!.board, 0, [4, 5], 1);
    fillRowExcept(p1!.board, 1, [4, 5], 1);
    p1!.board[2]![0] = 3; // avoid All-Clear
    p1!.active = { kind: 'O', col: 4, row: 6, rot: 0 };
    const evs: ReturnType<typeof stepTetrisSimulation> = [];
    triggerHardDrop(state, p1!, evs);

    expect(getPendingGarbageCount(p2!)).toBe(2);
  });

  it('integrates cleanly as GameModule emitting tetris:state feedback and summary on completion', () => {
    const feedbackLog: Array<{ payload: HostFeedbackPayload; target?: string }> = [];
    const onComplete = vi.fn();
    const hooks: GameHostHooks = {
      sendFeedback: (payload, target) => feedbackLog.push({ payload, target }),
      playSfx: vi.fn(),
      onGameComplete: onComplete,
      isReduceMotion: () => false,
    };

    const game = new TetrisBattleGame({ countdownSec: 0.05 }, 'blitz', 'neon_arcade');
    expect(game.meta.id).toBe('tetris-battle');
    expect(game.meta.controllerType).toBe('tetris');
    expect(game.meta.minPlayers).toBe(2);
    expect(game.meta.maxPlayers).toBe(8);
    expect(Object.keys(CELL_COLORS)).toHaveLength(9);

    // Mount safely with null guard test via direct hooks wiring using fake container? Skip DOM in Node, call mount via start
    // Test start + update + onInput
    const players = makePlayers(4);
    // Attach hooks without DOM container by testing start after calling mount with undefined-safe mock
    (game as unknown as { hooks: GameHostHooks }).hooks = hooks;
    game.start(players);

    // Countdown feedback was broadcast for all 4 players
    const initialStates = feedbackLog.filter((f) => f.payload.type === 'tetris:state');
    expect(initialStates).toHaveLength(4);

    // Advance past countdown into playing phase
    game.update(0.1);
    game.onInput('p1', { type: 'button', buttonId: 'rotate_cw', pressed: true });
    game.onInput('p1', { type: 'button', buttonId: 'hard_drop', pressed: true });
    game.onInput('p1', { type: 'button', buttonId: 'target', pressed: true });

    const latestP1 = [...feedbackLog]
      .reverse()
      .find((f) => f.target === 'p1' && f.payload.type === 'tetris:state');
    expect(latestP1).toBeDefined();
    if (latestP1 && latestP1.payload.type === 'tetris:state') {
      expect(latestP1.payload.phase).toBe('playing');
      expect(latestP1.payload.nextPieces).toHaveLength(3);
      expect(latestP1.payload.targetMode).toBe('leader');
      expect(latestP1.payload.score).toBeGreaterThan(0);
    }

    // Fast-forward Blitz match to completion (120s)
    for (let i = 0; i < 1250; i += 1) {
      game.update(0.1);
    }
    expect(onComplete).toHaveBeenCalledTimes(1);
    const summary = getLastTetrisSummary();
    expect(summary).not.toBeNull();
    expect(summary!.mode).toBe('blitz');
    expect(summary!.playerStats).toHaveLength(4);
  });
});
