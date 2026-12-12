import type { MabarBot } from '../_core/types';
import type { JinakBomAction, JinakBomView } from './index';
import {
  MAZE_BLUEPRINTS,
  MORSE_ENTRIES,
  SYMBOL_COLUMNS,
  findShortestMazePath,
  solveKabelTargetIndex,
  solveMemoryTargetPosition,
  solvePasswordFromColumns,
  solveSaklarPattern,
  solveSimonColor,
  solveTombolStrategy,
  wordToMorseTokens,
  type MemoryStageRecord,
} from './modules';

const botMemoryScratchpad = new Map<string, MemoryStageRecord[]>();

function decodeMorseFreqIndex(tokens: readonly string[]): number {
  const joined = tokens.join(' ');
  const idx = MORSE_ENTRIES.findIndex(
    (entry) => wordToMorseTokens(entry.word).join(' ') === joined,
  );
  return idx >= 0 ? idx : 0;
}

export const jinakBomBot: MabarBot<JinakBomView, JinakBomAction> = {
  id: 'jinak-bom-bot',
  name: 'Bot Teknisi',

  chooseAction(view) {
    if (view.finished || view.role !== 'technician') return null;

    if (view.phase === 'briefing') {
      return { type: 'start_mission' };
    }

    if (!view.bomb) return null;

    // Prioritize Needy Valve when pressure gets dangerously high
    if (view.needyValve?.enabled && view.needyValve.active && view.needyValve.pressure >= 65) {
      return {
        type: 'answer_valve',
        answer: view.needyValve.prompt === 'BUANG GAS?' ? 'ya' : 'tidak',
      };
    }

    const { edgework, modules } = view.bomb;
    const nextMod = modules.find((m) => !m.solved);
    if (!nextMod) return null;

    switch (nextMod.kind) {
      case 'kabel': {
        const targetIndex = solveKabelTargetIndex(nextMod.wires, edgework);
        return { type: 'cut_wire', moduleId: nextMod.id, wireIndex: targetIndex };
      }
      case 'tombol': {
        if (nextMod.isHolding && nextMod.visibleStripColor) {
          const strat = solveTombolStrategy(
            {
              color: nextMod.color,
              label: nextMod.label,
              stripColor: nextMod.visibleStripColor,
            },
            edgework,
          );
          const digit = strat.mode === 'hold' ? strat.releaseDigit : 1;
          return { type: 'button_release', moduleId: nextMod.id, digits: [digit] };
        }
        const check = solveTombolStrategy(
          { color: nextMod.color, label: nextMod.label, stripColor: 'biru' },
          edgework,
        );
        return check.mode === 'tap'
          ? { type: 'button_tap', moduleId: nextMod.id }
          : { type: 'button_hold', moduleId: nextMod.id };
      }
      case 'simbol': {
        const displayedSet = new Set(nextMod.symbols.map((s) => s.id));
        const col = SYMBOL_COLUMNS.find((c) => {
          let matches = 0;
          for (const id of c.ids) {
            if (displayedSet.has(id)) matches += 1;
          }
          return matches === 4;
        });
        if (!col) return null;
        const ordered = col.ids.filter((id) => displayedSet.has(id));
        const nextSymId = ordered[nextMod.pressedCount];
        if (!nextSymId) return null;
        return { type: 'press_symbol', moduleId: nextMod.id, symbolId: nextSymId };
      }
      case 'simon': {
        const flashColor = nextMod.flashingSequence[nextMod.progress];
        if (!flashColor) return null;
        const translated = solveSimonColor(flashColor, edgework, view.strikes);
        return { type: 'press_simon', moduleId: nextMod.id, color: translated };
      }
      case 'saklar': {
        const target = solveSaklarPattern(nextMod.code, edgework);
        for (let i = 0; i < 4; i += 1) {
          if (nextMod.switches[i] !== target[i]) {
            return { type: 'toggle_switch', moduleId: nextMod.id, switchIndex: i };
          }
        }
        return { type: 'submit_switches', moduleId: nextMod.id };
      }
      case 'memori': {
        const key = `${view.technicianId}:${edgework.serialCode}:${nextMod.id}`;
        let history = botMemoryScratchpad.get(key) ?? [];
        if (nextMod.stage === 1 || history.length >= nextMod.stage) {
          history = [];
        }
        const targetPos = solveMemoryTargetPosition(
          nextMod.stage,
          nextMod.display,
          nextMod.buttons,
          history,
        );
        const nextHistory = [
          ...history.slice(0, nextMod.stage - 1),
          { position: targetPos, label: nextMod.buttons[targetPos]! },
        ];
        botMemoryScratchpad.set(key, nextHistory);
        return { type: 'press_memory', moduleId: nextMod.id, position: targetPos };
      }
      case 'sandi': {
        const targetWord = solvePasswordFromColumns(nextMod.columns);
        if (!targetWord) return null;
        for (let colIdx = 0; colIdx < 5; colIdx += 1) {
          const wheel = nextMod.columns[colIdx]!;
          const curIdx = nextMod.indices[colIdx]!;
          if (wheel[curIdx] !== targetWord[colIdx]) {
            const targetIdx = wheel.indexOf(targetWord[colIdx]!);
            const forwardDist = (targetIdx - curIdx + wheel.length) % wheel.length;
            const backwardDist = (curIdx - targetIdx + wheel.length) % wheel.length;
            return {
              type: 'turn_password',
              moduleId: nextMod.id,
              column: colIdx,
              delta: forwardDist <= backwardDist ? 1 : -1,
            };
          }
        }
        return { type: 'submit_password', moduleId: nextMod.id };
      }
      case 'labirin': {
        const blueprint = MAZE_BLUEPRINTS.find(
          (b) =>
            b.markers[0].x === nextMod.markers[0].x &&
            b.markers[0].y === nextMod.markers[0].y &&
            b.markers[1].x === nextMod.markers[1].x &&
            b.markers[1].y === nextMod.markers[1].y,
        );
        if (!blueprint) return null;
        const path = findShortestMazePath(blueprint.id, nextMod.playerPos, nextMod.goalPos);
        const firstStep = path[0];
        if (!firstStep) return null;
        return { type: 'move_maze', moduleId: nextMod.id, direction: firstStep };
      }
      case 'morse': {
        const targetIdx = decodeMorseFreqIndex(nextMod.morseTokens);
        if (nextMod.selectedFreqIndex !== targetIdx) {
          const len = nextMod.freqCount;
          const forward = (targetIdx - nextMod.selectedFreqIndex + len) % len;
          const backward = (nextMod.selectedFreqIndex - targetIdx + len) % len;
          return {
            type: 'tune_morse',
            moduleId: nextMod.id,
            delta: forward <= backward ? 1 : -1,
          };
        }
        return { type: 'submit_morse', moduleId: nextMod.id };
      }
    }
  },
};
