import { describe, expect, it } from 'vitest';
import { createPureRng } from '../_core/prng';
import { replayMabarMatch } from '../_core/replay';
import type { ActionLogEntry, MabarPlayer } from '../_core/types';
import { jinakBomBot } from './bot';
import { jinakBomEngine, type JinakBomAction, type JinakBomState } from './index';
import {
  MAZE_BLUEPRINTS,
  MISSION_ORDER,
  findShortestMazePath,
  solveKabelTargetIndex,
  solveMemoryTargetPosition,
  solveSaklarPattern,
  solveSimonColor,
  solveTombolStrategy,
  type BombEdgework,
  type MissionTierId,
} from './modules';

function makePlayers(count: number, botFlags?: boolean[]): MabarPlayer[] {
  const names = ['Udin', 'Sasa', 'Budi', 'Rina', 'Dito', 'Mila'];
  const colors = ['#FF6B4A', '#4CC9F0', '#FFD23F', '#2EC4B6', '#9B5DE5', '#FF85A1'];
  return Array.from({ length: count }, (_, i) => ({
    id: `p${i + 1}`,
    name: names[i] ?? `Pemain ${i + 1}`,
    avatar: 'ceria',
    color: colors[i % colors.length]!,
    isBot: botFlags ? Boolean(botFlags[i]) : false,
  }));
}

function startActiveMatch(
  players: MabarPlayer[],
  seed: number,
  mission: MissionTierId = 'stasiun',
): JinakBomState {
  let state = jinakBomEngine.init(players, seed);
  const sel = jinakBomEngine.applyAction(state, state.technicianId, {
    type: 'select_mission',
    mission,
  });
  if (!sel.ok) throw new Error(sel.message);
  state = sel.state;

  const started = jinakBomEngine.applyAction(state, state.technicianId, {
    type: 'start_mission',
  });
  if (!started.ok) throw new Error(started.message);
  return started.state;
}

describe('Jinak Bom v2 Mabar HP engine', () => {
  it('verifies all 6 maze blueprints are 100% connected across every cell', () => {
    for (const bp of MAZE_BLUEPRINTS) {
      for (let y = 0; y < 6; y += 1) {
        for (let x = 0; x < 6; x += 1) {
          if (x === 0 && y === 0) continue;
          const path = findShortestMazePath(bp.id, { x: 0, y: 0 }, { x, y });
          expect(path.length, `${bp.name} must reach (${x},${y}) from (0,0)`).toBeGreaterThan(0);
        }
      }
    }
  });

  it('supports briefing mission selection, technician swap, and strict secret isolation', () => {
    const players = makePlayers(3);
    const brief = jinakBomEngine.init(players, 1001);
    expect(brief.phase).toBe('briefing');

    // During briefing, NEITHER Technician nor Expert sees bomb modules
    expect(jinakBomEngine.getViewFor(brief, brief.technicianId).bomb).toBeNull();

    // Swap technician to p2 and pick Operaciones Istana (6 modules + Needy Valve)
    const swapped = jinakBomEngine.applyAction(brief, 'p1', {
      type: 'set_technician',
      playerId: 'p2',
    });
    expect(swapped.ok).toBe(true);
    if (!swapped.ok) return;
    expect(swapped.state.technicianId).toBe('p2');

    const picked = jinakBomEngine.applyAction(swapped.state, 'p3', {
      type: 'select_mission',
      mission: 'istana',
    });
    expect(picked.ok).toBe(true);
    if (!picked.ok) return;
    expect(picked.state.modules).toHaveLength(6);
    expect(picked.state.needyValve.enabled).toBe(true);

    const started = jinakBomEngine.applyAction(picked.state, 'p2', { type: 'start_mission' });
    expect(started.ok).toBe(true);
    if (!started.ok) return;

    const active = started.state;
    const techView = jinakBomEngine.getViewFor(active, 'p2');
    const expertView = jinakBomEngine.getViewFor(active, 'p1');

    // Technician sees bomb + needy valve, NEVER sees secretOrder / targetWord / secretWord / mazeId
    expect(techView.phase).toBe('active');
    expect(techView.role).toBe('technician');
    expect(techView.manualAccess).toBe(false);
    expect(techView.bomb?.modules).toHaveLength(6);
    expect(techView.needyValve?.enabled).toBe(true);
    const techJson = JSON.stringify(techView);
    expect(techJson).not.toContain('secretOrder');
    expect(techJson).not.toContain('targetWord');
    expect(techJson).not.toContain('secretWord');
    expect(techJson).not.toContain('mazeId');
    expect(techJson).not.toContain('hintName');

    // Expert sees manualAccess and ZERO bomb data
    expect(expertView.role).toBe('expert');
    expect(expertView.manualAccess).toBe(true);
    expect(expertView.bomb).toBeNull();
    expect(expertView.needyValve).toBeNull();
    expect(JSON.stringify(expertView)).not.toContain(active.edgework.serialCode);

    // Expert cannot cut wires, CAN send radio pings
    const kabel = active.modules.find((m) => m.kind === 'kabel')!;
    const blocked = jinakBomEngine.applyAction(active, 'p1', {
      type: 'cut_wire',
      moduleId: kabel.id,
      wireIndex: 0,
    });
    expect(blocked.ok).toBe(false);
    if (!blocked.ok) expect(blocked.errorCode).toBe('NOT_YOUR_TURN');

    const ping = jinakBomEngine.applyAction(active, 'p1', {
      type: 'radio_ping',
      text: 'Cek port LAN dan jumlah baterai!',
    });
    expect(ping.ok).toBe(true);
  });

  it('verifies all solver rules including 3/4/5/6 wires, live-clock button, Memory 5 stages, Simon, and USB Saklar', () => {
    const edgework: BombEdgework = {
      serialCode: 'RM-A4K7',
      serialHasVowel: true,
      serialLastDigit: 7,
      serialLastDigitOdd: true,
      batteries: 2,
      indicators: [
        { code: 'PLN', lit: true },
        { code: 'GAS', lit: false },
        { code: 'BAP', lit: false },
      ],
      ports: ['USB', 'LAN'],
    };

    // 3 wires: no merah -> idx 1
    expect(solveKabelTargetIndex(['biru', 'kuning', 'putih'], edgework)).toBe(1);
    // 4 wires: >1 merah + odd serial -> last merah (idx 2)
    expect(solveKabelTargetIndex(['merah', 'biru', 'merah', 'putih'], edgework)).toBe(2);
    // 5 wires: last hijau + odd serial -> idx 3
    expect(solveKabelTargetIndex(['merah', 'biru', 'kuning', 'putih', 'hijau'], edgework)).toBe(3);
    // 6 wires: 0 merah + LAN port -> idx 5 (when kuning count != 0 and != 1/putih>1)
    expect(
      solveKabelTargetIndex(['kuning', 'kuning', 'biru', 'hijau', 'putih', 'hijau'], edgework),
    ).toBe(5);

    // Tombol: batteries >= 2 & LEDAK -> tap
    expect(solveTombolStrategy({ color: 'kuning', label: 'LEDAK', stripColor: 'biru' }, edgework)).toEqual({
      mode: 'tap',
    });
    // Tombol: biru BATAL -> hold & release on clock digit 5 (kuning)
    expect(solveTombolStrategy({ color: 'biru', label: 'BATAL', stripColor: 'kuning' }, edgework)).toEqual({
      mode: 'hold',
      releaseDigit: 5,
    });

    // Simon: vowel + 0 strikes -> merah -> biru; 1 strike -> merah -> kuning
    expect(solveSimonColor('merah', edgework, 0)).toBe('biru');
    expect(solveSimonColor('merah', edgework, 1)).toBe('kuning');

    // Saklar: A1 = [T, F, T, F], GAS off, USB + batteries >= 2 -> mirror => [F, T, F, T]
    expect(solveSaklarPattern('A1', edgework)).toEqual([false, true, false, true]);

    // Memory 5 stages rules
    expect(solveMemoryTargetPosition(1, 3, [4, 2, 1, 3], [])).toBe(2); // display 3 -> pos 3 (idx 2, label 1)
    const h1 = [{ position: 2, label: 1 }];
    expect(solveMemoryTargetPosition(2, 2, [3, 4, 2, 1], h1)).toBe(2); // display 2 -> same pos as stage 1 (idx 2, label 2)
    const h2 = [...h1, { position: 2, label: 2 }];
    expect(solveMemoryTargetPosition(3, 1, [2, 3, 4, 1], h2)).toBe(0); // display 1 -> same label as stage 2 (label 2 at idx 0)
  });

  it('validates live-clock digit release for Tombol Raksasa and Needy Valve venting/strikes', () => {
    const players = makePlayers(2);
    let state = startActiveMatch(players, 7777, 'istana');
    const techId = state.technicianId;

    // Vent Needy Valve properly -> pressure drops to 0
    const rightAnswer = state.needyValve.expectedAnswer;
    const vented = jinakBomEngine.applyAction(state, techId, {
      type: 'answer_valve',
      answer: rightAnswer,
    });
    expect(vented.ok).toBe(true);
    if (!vented.ok) return;
    expect(vented.state.needyValve.pressure).toBe(0);

    // Wrong valve answer causes strike
    const wrongAnswer = vented.state.needyValve.expectedAnswer === 'ya' ? 'tidak' : 'ya';
    const badValve = jinakBomEngine.applyAction(vented.state, techId, {
      type: 'answer_valve',
      answer: wrongAnswer,
    });
    expect(badValve.ok).toBe(true);
    if (!badValve.ok) return;
    expect(badValve.state.strikes).toBe(1);

    // Force Tombol Raksasa test with live clock digits array
    state = badValve.state;
    const tombol = state.modules.find((m) => m.kind === 'tombol')!;
    if (tombol.kind !== 'tombol') throw new Error('Expected tombol');
    const strat = solveTombolStrategy(tombol, state.edgework);
    if (strat.mode === 'hold') {
      const held = jinakBomEngine.applyAction(state, techId, {
        type: 'button_hold',
        moduleId: tombol.id,
      });
      expect(held.ok).toBe(true);
      if (!held.ok) return;
      const released = jinakBomEngine.applyAction(held.state, techId, {
        type: 'button_release',
        moduleId: tombol.id,
        digits: [0, 3, strat.releaseDigit, 9],
      });
      expect(released.ok).toBe(true);
      if (released.ok) {
        expect(released.state.modules.find((m) => m.id === tombol.id)?.solved).toBe(true);
      }
    } else {
      const tapped = jinakBomEngine.applyAction(state, techId, {
        type: 'button_tap',
        moduleId: tombol.id,
      });
      expect(tapped.ok).toBe(true);
      if (tapped.ok) {
        expect(tapped.state.modules.find((m) => m.id === tombol.id)?.solved).toBe(true);
      }
    }
  });

  it('detonates after 3 wrong strikes or timeout and supports Bot Expert hints', () => {
    const players = makePlayers(2, [false, true]);
    let state = startActiveMatch(players, 31415, 'gudang');
    expect(state.technicianId).toBe('p1');

    // Request Bot Expert hint
    const firstMod = state.modules[0]!;
    const hintRes = jinakBomEngine.applyAction(state, 'p1', {
      type: 'ask_bot_expert',
      moduleId: firstMod.id,
    });
    expect(hintRes.ok).toBe(true);
    if (hintRes.ok) {
      state = hintRes.state;
      expect(state.hintsRequested).toBe(1);
    }

    // 3 wrong wire cuts -> exploded_strikes
    const kabel = state.modules.find((m) => m.kind === 'kabel')!;
    if (kabel.kind !== 'kabel') throw new Error('Expected kabel');
    const correctIdx = solveKabelTargetIndex(kabel.wires, state.edgework);
    let wrongCuts = 0;
    for (let i = 0; i < kabel.wires.length && wrongCuts < 3; i += 1) {
      if (i === correctIdx) continue;
      const res = jinakBomEngine.applyAction(state, 'p1', {
        type: 'cut_wire',
        moduleId: kabel.id,
        wireIndex: i,
      });
      expect(res.ok).toBe(true);
      if (res.ok) state = res.state;
      wrongCuts += 1;
    }
    expect(state.finished).toBe(true);
    expect(state.outcome).toBe('exploded_strikes');

    // Timeout explosion
    const state2 = startActiveMatch(players, 27182, 'stasiun');
    const timeoutRes = jinakBomEngine.applyAction(state2, state2.technicianId, {
      type: 'detonate_timeout',
    });
    expect(timeoutRes.ok).toBe(true);
    if (timeoutRes.ok) {
      expect(timeoutRes.state.finished).toBe(true);
      expect(timeoutRes.state.outcome).toBe('exploded_timeout');
    }
  });

  it('defuses ALL 3 mission tiers (Gudang, Stasiun, Istana) deterministically with Bot Technician and replays identically', () => {
    const players = makePlayers(3, [true, true, true]);
    for (const mission of MISSION_ORDER) {
      for (const seed of [101, 202, 303, 404, 505, 606]) {
        let state: JinakBomState = jinakBomEngine.init(players, seed);
        const rng = createPureRng(seed ^ 0x13579bdf);
        const log: ActionLogEntry<JinakBomAction>[] = [];

        // Select the mission tier first during briefing
        const selectAction: JinakBomAction = { type: 'select_mission', mission };
        const selRes = jinakBomEngine.applyAction(state, state.technicianId, selectAction);
        expect(selRes.ok).toBe(true);
        if (!selRes.ok) break;
        state = selRes.state;
        log.push({
          seq: log.length + 1,
          timestamp: 1000 + log.length,
          playerId: state.technicianId,
          action: selectAction,
          source: 'bot',
        });

        let steps = 0;
        while (!jinakBomEngine.isOver(state) && steps < 180) {
          const techId = jinakBomEngine.getCurrentTurnPlayerId(state)!;
          const view = jinakBomEngine.getViewFor(state, techId);
          const action = jinakBomBot.chooseAction(view, rng.next);
          expect(action).not.toBeNull();
          const res = jinakBomEngine.applyAction(state, techId, action!);
          expect(res.ok, `mission=${mission} seed=${seed} step=${steps} action=${JSON.stringify(action)}`).toBe(true);
          if (!res.ok) break;
          state = res.state;
          log.push({
            seq: log.length + 1,
            timestamp: 1000 + log.length,
            playerId: techId,
            action: action!,
            source: 'bot',
          });
          steps += 1;
        }

        expect(state.finished, `mission=${mission} seed=${seed} finished in ${steps} steps`).toBe(true);
        expect(state.outcome).toBe('defused');
        expect(state.strikes).toBe(0);

        const { state: replayed } = replayMabarMatch(jinakBomEngine, players, seed, log);
        expect(replayed.outcome).toBe('defused');
        expect(jinakBomEngine.getResults(replayed)).toEqual(jinakBomEngine.getResults(state));
      }
    }
  });
});
