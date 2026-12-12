import type { GameResult } from '@ramean/shared';
import { createPureRng } from '../_core/prng';
import type {
  MabarActionResult,
  MabarGameEngine,
  MabarGameMeta,
  MabarPlayer,
} from '../_core/types';
import {
  MAZE_BLUEPRINTS,
  MISSION_CONFIGS,
  MISSION_ORDER,
  MORSE_ENTRIES,
  SYMBOL_CATALOG,
  buildBotExpertHint,
  createInitialNeedyValve,
  formatFreqMhz,
  generateBombModules,
  generateEdgework,
  hasMazeWall,
  solveKabelTargetIndex,
  solveMemoryTargetPosition,
  solveSaklarPattern,
  solveSimonColor,
  solveTombolStrategy,
  type BombColor,
  type BombEdgework,
  type BombModuleKind,
  type BombModuleState,
  type ButtonLabel,
  type MazeCoord,
  type MazeDirection,
  type MissionTierId,
  type NeedyValveState,
  type SaklarCode,
  type SimonColor,
  type SymbolId,
} from './modules';

export const JINAK_BOM_BRIEFING_TIMEOUT_SEC = 60;
export const JINAK_BOM_MAX_STRIKES = 3;

export type JinakBomRole = 'technician' | 'expert';
export type JinakBomPhase = 'briefing' | 'active';
export type JinakBomOutcome = 'defused' | 'exploded_strikes' | 'exploded_timeout';

export interface RadioMessage {
  id: number;
  senderId: string;
  senderName: string;
  senderRole: JinakBomRole;
  text: string;
  isBotHint?: boolean;
}

/**
 * Full server-authoritative state for Jinak Bom v2.
 * Strictly isolates `edgework`, `modules`, `secretOrder`, `targetWord`, `secretWord`,
 * and `mazeId` from clients according to role.
 */
export interface JinakBomState {
  seed: number;
  phase: JinakBomPhase;
  mission: MissionTierId;
  players: MabarPlayer[];
  technicianId: string;
  edgework: BombEdgework;
  modules: BombModuleState[];
  needyValve: NeedyValveState;
  strikes: number;
  maxStrikes: number;
  actionsTaken: number;
  hintsRequested: number;
  radioLog: RadioMessage[];
  lastActionSummary: string;
  finished: boolean;
  outcome: JinakBomOutcome | null;
}

export type JinakBomAction =
  | { type: 'select_mission'; mission: MissionTierId }
  | { type: 'set_technician'; playerId: string }
  | { type: 'start_mission' }
  | { type: 'cut_wire'; moduleId: string; wireIndex: number }
  | { type: 'button_tap'; moduleId: string }
  | { type: 'button_hold'; moduleId: string }
  | { type: 'button_release'; moduleId: string; digits: number[] }
  | { type: 'press_symbol'; moduleId: string; symbolId: SymbolId }
  | { type: 'press_simon'; moduleId: string; color: SimonColor }
  | { type: 'toggle_switch'; moduleId: string; switchIndex: number }
  | { type: 'submit_switches'; moduleId: string }
  | { type: 'press_memory'; moduleId: string; position: number }
  | { type: 'turn_password'; moduleId: string; column: number; delta: -1 | 1 }
  | { type: 'submit_password'; moduleId: string }
  | { type: 'move_maze'; moduleId: string; direction: MazeDirection }
  | { type: 'tune_morse'; moduleId: string; delta: -1 | 1 }
  | { type: 'submit_morse'; moduleId: string }
  | { type: 'answer_valve'; answer: 'ya' | 'tidak' }
  | { type: 'radio_ping'; text: string }
  | { type: 'ask_bot_expert'; moduleId: string }
  | { type: 'detonate_timeout' };

export type JinakBomEvent =
  | { type: 'mission_started'; mission: MissionTierId }
  | { type: 'module_solved'; moduleId: string; kind: BombModuleKind }
  | { type: 'strike'; moduleId: string; strikes: number; reason: string }
  | { type: 'valve_vented' }
  | { type: 'valve_alarm'; pressure: number }
  | { type: 'radio_message'; message: RadioMessage }
  | { type: 'bomb_defused' }
  | { type: 'bomb_exploded'; reason: 'strikes' | 'timeout' };

export type TechnicianModuleView =
  | {
      id: string;
      kind: 'kabel';
      title: string;
      solved: boolean;
      wires: BombColor[];
      cutIndices: number[];
    }
  | {
      id: string;
      kind: 'tombol';
      title: string;
      solved: boolean;
      color: Exclude<BombColor, 'hijau'>;
      label: ButtonLabel;
      isHolding: boolean;
      /** Strip color is ONLY revealed while Technician holds the button! */
      visibleStripColor: Exclude<BombColor, 'hijau'> | null;
    }
  | {
      id: string;
      kind: 'simbol';
      title: string;
      solved: boolean;
      /** Deliberately sends ONLY glyph IDs (no names!) so Technician must describe shapes aloud */
      symbols: Array<{ id: SymbolId; pressed: boolean }>;
      pressedCount: number;
    }
  | {
      id: string;
      kind: 'simon';
      title: string;
      solved: boolean;
      stage: 1 | 2 | 3;
      totalStages: 3;
      flashingSequence: SimonColor[];
      progress: number;
    }
  | {
      id: string;
      kind: 'saklar';
      title: string;
      solved: boolean;
      code: SaklarCode;
      switches: [boolean, boolean, boolean, boolean];
    }
  | {
      id: string;
      kind: 'memori';
      title: string;
      solved: boolean;
      stage: 1 | 2 | 3 | 4 | 5;
      totalStages: 5;
      display: 1 | 2 | 3 | 4;
      buttons: [number, number, number, number];
    }
  | {
      id: string;
      kind: 'sandi';
      title: string;
      solved: boolean;
      /** Current displayed letters + full letter wheel per reel (NEVER targetWord) */
      columns: [string[], string[], string[], string[], string[]];
      indices: [number, number, number, number, number];
    }
  | {
      id: string;
      kind: 'labirin';
      title: string;
      solved: boolean;
      /** Only 2 beacon markers, playerPos, goalPos — NEVER mazeId or walls! */
      markers: [MazeCoord, MazeCoord];
      playerPos: MazeCoord;
      goalPos: MazeCoord;
    }
  | {
      id: string;
      kind: 'morse';
      title: string;
      solved: boolean;
      /** Only Morse dot-dash tokens & current dial frequency — NEVER secretWord or targetFreqKhz! */
      morseTokens: string[];
      selectedFreqIndex: number;
      selectedFreqKhz: number;
      freqCount: number;
    };

export interface JinakBomView {
  gameId: 'jinak-bom';
  viewerId: string;
  phase: JinakBomPhase;
  mission: MissionTierId;
  role: JinakBomRole;
  technicianId: string;
  technicianName: string;
  hasBotExpert: boolean;
  strikes: number;
  maxStrikes: number;
  solvedCount: number;
  totalModules: number;
  needyValve: {
    enabled: boolean;
    active: boolean;
    prompt: 'BUANG GAS?' | 'TAHAN KATUP?';
    pressure: number;
  } | null;
  /** Strictly null for Experts while active (and null for everyone during briefing)! */
  bomb: {
    edgework: BombEdgework;
    modules: TechnicianModuleView[];
  } | null;
  manualAccess: boolean;
  players: Array<{
    id: string;
    name: string;
    avatar: MabarPlayer['avatar'];
    color: string;
    isBot: boolean;
    role: JinakBomRole;
  }>;
  radioLog: RadioMessage[];
  lastActionSummary: string;
  finished: boolean;
  outcome: JinakBomOutcome | null;
  hintsRequested: number;
}

const VALID_SIMON_COLORS = new Set<string>(['merah', 'biru', 'hijau', 'kuning']);
const VALID_MAZE_DIRS = new Set<string>(['up', 'down', 'left', 'right']);
const VALID_MISSIONS = new Set<string>(MISSION_ORDER);

function missionSeedSalt(mission: MissionTierId): number {
  if (mission === 'gudang') return 0x11111111;
  if (mission === 'stasiun') return 0x22222222;
  return 0x33333333;
}

function generateMissionPayload(seed: number, mission: MissionTierId) {
  const rng = createPureRng((seed ^ missionSeedSalt(mission)) >>> 0);
  const cfg = MISSION_CONFIGS[mission];
  const edgework = generateEdgework(rng);
  const modules = generateBombModules(rng, mission);
  const needyValve = createInitialNeedyValve(rng, cfg.hasNeedyValve);
  return { edgework, modules, needyValve };
}

function cloneState(state: JinakBomState): JinakBomState {
  return {
    ...state,
    players: state.players.map((p) => ({ ...p })),
    edgework: {
      ...state.edgework,
      indicators: state.edgework.indicators.map((i) => ({ ...i })),
      ports: [...state.edgework.ports],
    },
    needyValve: { ...state.needyValve },
    modules: state.modules.map((m) => {
      switch (m.kind) {
        case 'kabel':
          return { ...m, wires: [...m.wires], cutIndices: [...m.cutIndices] };
        case 'tombol':
          return { ...m };
        case 'simbol':
          return {
            ...m,
            displayedIds: [...m.displayedIds],
            secretOrder: [...m.secretOrder],
            pressedIds: [...m.pressedIds],
          };
        case 'simon':
          return { ...m, sequence: [...m.sequence] };
        case 'saklar':
          return { ...m, switches: [...m.switches] as [boolean, boolean, boolean, boolean] };
        case 'memori':
          return {
            ...m,
            buttons: [...m.buttons] as [number, number, number, number],
            stagePlan: m.stagePlan.map((sp) => ({
              display: sp.display,
              buttons: [...sp.buttons] as [number, number, number, number],
            })),
            history: m.history.map((h) => ({ ...h })),
          };
        case 'sandi':
          return {
            ...m,
            columns: m.columns.map((c) => [...c]) as [
              string[],
              string[],
              string[],
              string[],
              string[],
            ],
            indices: [...m.indices] as [number, number, number, number, number],
          };
        case 'labirin':
          return {
            ...m,
            markers: [{ ...m.markers[0] }, { ...m.markers[1] }],
            playerPos: { ...m.playerPos },
            goalPos: { ...m.goalPos },
          };
        case 'morse':
          return {
            ...m,
            morseTokens: [...m.morseTokens],
          };
      }
    }),
    radioLog: state.radioLog.map((r) => ({ ...r })),
  };
}

function recordStrike(
  state: JinakBomState,
  moduleId: string,
  reason: string,
  events: JinakBomEvent[],
): void {
  state.strikes += 1;
  events.push({ type: 'strike', moduleId, strikes: state.strikes, reason });
  if (state.strikes >= state.maxStrikes) {
    state.finished = true;
    state.outcome = 'exploded_strikes';
    state.lastActionSummary = `💥 BOOM! 3 Strike tercapai (${reason}) — koper bom meledak!`;
    events.push({ type: 'bomb_exploded', reason: 'strikes' });
  } else {
    state.lastActionSummary = `⚡ STRIKE ${state.strikes}/${state.maxStrikes}! ${reason}`;
  }
}

function checkAllDefused(state: JinakBomState, events: JinakBomEvent[]): void {
  if (state.modules.every((m) => m.solved)) {
    state.finished = true;
    state.outcome = 'defused';
    state.needyValve.active = false;
    state.lastActionSummary = `🎉 BOM BERHASIL DIJINAKKAN! Semua ${state.modules.length} modul aman terkendali!`;
    events.push({ type: 'bomb_defused' });
  }
}

function advanceValvePressure(
  state: JinakBomState,
  delta: number,
  events: JinakBomEvent[],
): void {
  if (state.finished || !state.needyValve.enabled || !state.needyValve.active) return;
  const prev = state.needyValve.pressure;
  state.needyValve.pressure = Math.min(100, prev + delta);
  if (state.needyValve.pressure >= 100) {
    state.needyValve.cycleCount += 1;
    const nextVent = (state.seed + state.needyValve.cycleCount) % 3 !== 0;
    state.needyValve.prompt = nextVent ? 'BUANG GAS?' : 'TAHAN KATUP?';
    state.needyValve.expectedAnswer = nextVent ? 'ya' : 'tidak';
    state.needyValve.pressure = 20;
    recordStrike(
      state,
      'needy-valve',
      'Katup Gas terlalu penuh karena tidak segera dibuang!',
      events,
    );
  } else if (prev < 65 && state.needyValve.pressure >= 65) {
    events.push({ type: 'valve_alarm', pressure: state.needyValve.pressure });
  }
}

function toTechnicianModuleView(m: BombModuleState): TechnicianModuleView {
  switch (m.kind) {
    case 'kabel':
      return {
        id: m.id,
        kind: 'kabel',
        title: m.title,
        solved: m.solved,
        wires: [...m.wires],
        cutIndices: [...m.cutIndices],
      };
    case 'tombol':
      return {
        id: m.id,
        kind: 'tombol',
        title: m.title,
        solved: m.solved,
        color: m.color,
        label: m.label,
        isHolding: m.isHolding,
        visibleStripColor: m.isHolding || m.solved ? m.stripColor : null,
      };
    case 'simbol':
      return {
        id: m.id,
        kind: 'simbol',
        title: m.title,
        solved: m.solved,
        symbols: m.displayedIds.map((id) => ({
          id,
          pressed: m.pressedIds.includes(id),
        })),
        pressedCount: m.pressedIds.length,
      };
    case 'simon':
      return {
        id: m.id,
        kind: 'simon',
        title: m.title,
        solved: m.solved,
        stage: m.stage,
        totalStages: 3,
        flashingSequence: m.sequence.slice(0, m.stage + 1),
        progress: m.progress,
      };
    case 'saklar':
      return {
        id: m.id,
        kind: 'saklar',
        title: m.title,
        solved: m.solved,
        code: m.code,
        switches: [...m.switches] as [boolean, boolean, boolean, boolean],
      };
    case 'memori':
      return {
        id: m.id,
        kind: 'memori',
        title: m.title,
        solved: m.solved,
        stage: m.stage,
        totalStages: 5,
        display: m.display,
        buttons: [...m.buttons] as [number, number, number, number],
      };
    case 'sandi':
      return {
        id: m.id,
        kind: 'sandi',
        title: m.title,
        solved: m.solved,
        columns: m.columns.map((c) => [...c]) as [string[], string[], string[], string[], string[]],
        indices: [...m.indices] as [number, number, number, number, number],
      };
    case 'labirin':
      return {
        id: m.id,
        kind: 'labirin',
        title: m.title,
        solved: m.solved,
        markers: [{ ...m.markers[0] }, { ...m.markers[1] }],
        playerPos: { ...m.playerPos },
        goalPos: { ...m.goalPos },
      };
    case 'morse':
      return {
        id: m.id,
        kind: 'morse',
        title: m.title,
        solved: m.solved,
        morseTokens: [...m.morseTokens],
        selectedFreqIndex: m.selectedFreqIndex,
        selectedFreqKhz: MORSE_ENTRIES[m.selectedFreqIndex]?.freqKhz ?? MORSE_ENTRIES[0]!.freqKhz,
        freqCount: MORSE_ENTRIES.length,
      };
  }
}

export const jinakBomMeta: MabarGameMeta = {
  id: 'jinak-bom',
  title: 'Jinak Bom',
  tagline: '1 HP pegang koper bom taktis (8 modul + katup rewel), HP lain pegang dossier manual rahasia!',
  description:
    'Game co-op asimetris intens ala Keep Talking untuk 2–6 pemain. Pilih 3 tingkat misi (4–6 modul + Katup Gas Rewel), inspeksi sisi koper bom, pecahkan Kabel, Tombol Jam Live, Simbol Nusantara, Memori 5 Tahap, Sandi Putar, Labirin Gelap, Sandi Morse, Simon Sinyal, & Saklar Kode!',
  minPlayers: 2,
  maxPlayers: 6,
  estimatedDurationSec: MISSION_CONFIGS.stasiun.durationSec,
  turnTimeoutSec: MISSION_CONFIGS.stasiun.durationSec,
  supportsBots: true,
  badge: '💣 Co-op Taktis',
  accentColor: '#2EC4B6',
};

export const jinakBomEngine: MabarGameEngine<
  JinakBomState,
  JinakBomAction,
  JinakBomView,
  JinakBomEvent
> = {
  meta: jinakBomMeta,

  init(players, seed) {
    const normalizedSeed = seed >>> 0;
    const humans = players.filter((p) => !p.isBot);
    const pool = humans.length > 0 ? humans : players;
    const tech = pool[normalizedSeed % pool.length] ?? players[0]!;
    const mission: MissionTierId = 'stasiun';
    const { edgework, modules, needyValve } = generateMissionPayload(normalizedSeed, mission);

    return {
      seed: normalizedSeed,
      phase: 'briefing',
      mission,
      players: players.map((p) => ({ ...p })),
      technicianId: tech.id,
      edgework,
      modules,
      needyValve,
      strikes: 0,
      maxStrikes: JINAK_BOM_MAX_STRIKES,
      actionsTaken: 0,
      hintsRequested: 0,
      radioLog: [
        {
          id: 1,
          senderId: tech.id,
          senderName: tech.name,
          senderRole: 'technician',
          text: `📋 Briefing Tim! Pilih tingkat misi & siapa yang pegang koper bom, lalu buka koper!`,
        },
      ],
      lastActionSummary: `📋 Briefing Operasi: ${MISSION_CONFIGS[mission].title} (${modules.length} modul) · Teknisi: ${tech.name}`,
      finished: false,
      outcome: null,
    };
  },

  validateAction(raw): raw is JinakBomAction {
    if (!raw || typeof raw !== 'object') return false;
    const obj = raw as Record<string, unknown>;
    switch (obj.type) {
      case 'select_mission':
        return typeof obj.mission === 'string' && VALID_MISSIONS.has(obj.mission);
      case 'set_technician':
        return typeof obj.playerId === 'string' && obj.playerId.length > 0;
      case 'start_mission':
      case 'detonate_timeout':
        return true;
      case 'cut_wire':
        return (
          typeof obj.moduleId === 'string' &&
          typeof obj.wireIndex === 'number' &&
          Number.isInteger(obj.wireIndex) &&
          obj.wireIndex >= 0 &&
          obj.wireIndex < 6
        );
      case 'button_tap':
      case 'button_hold':
      case 'submit_switches':
      case 'submit_password':
      case 'submit_morse':
      case 'ask_bot_expert':
        return typeof obj.moduleId === 'string' && obj.moduleId.length > 0;
      case 'button_release':
        return (
          typeof obj.moduleId === 'string' &&
          Array.isArray(obj.digits) &&
          obj.digits.length >= 1 &&
          obj.digits.length <= 6 &&
          obj.digits.every((d) => typeof d === 'number' && Number.isInteger(d) && d >= 0 && d <= 9)
        );
      case 'press_symbol':
        return (
          typeof obj.moduleId === 'string' &&
          typeof obj.symbolId === 'string' &&
          obj.symbolId in SYMBOL_CATALOG
        );
      case 'press_simon':
        return (
          typeof obj.moduleId === 'string' &&
          typeof obj.color === 'string' &&
          VALID_SIMON_COLORS.has(obj.color)
        );
      case 'toggle_switch':
        return (
          typeof obj.moduleId === 'string' &&
          typeof obj.switchIndex === 'number' &&
          Number.isInteger(obj.switchIndex) &&
          obj.switchIndex >= 0 &&
          obj.switchIndex < 4
        );
      case 'press_memory':
        return (
          typeof obj.moduleId === 'string' &&
          typeof obj.position === 'number' &&
          Number.isInteger(obj.position) &&
          obj.position >= 0 &&
          obj.position < 4
        );
      case 'turn_password':
        return (
          typeof obj.moduleId === 'string' &&
          typeof obj.column === 'number' &&
          Number.isInteger(obj.column) &&
          obj.column >= 0 &&
          obj.column < 5 &&
          (obj.delta === -1 || obj.delta === 1)
        );
      case 'move_maze':
        return (
          typeof obj.moduleId === 'string' &&
          typeof obj.direction === 'string' &&
          VALID_MAZE_DIRS.has(obj.direction)
        );
      case 'tune_morse':
        return (
          typeof obj.moduleId === 'string' &&
          (obj.delta === -1 || obj.delta === 1)
        );
      case 'answer_valve':
        return obj.answer === 'ya' || obj.answer === 'tidak';
      case 'radio_ping':
        return typeof obj.text === 'string' && obj.text.trim().length > 0 && obj.text.trim().length <= 90;
      default:
        return false;
    }
  },

  getPhaseTimeoutSec(state) {
    if (state.phase === 'briefing') return JINAK_BOM_BRIEFING_TIMEOUT_SEC;
    return MISSION_CONFIGS[state.mission].durationSec;
  },

  getTimerKey(state) {
    if (state.finished) return null;
    return state.phase === 'briefing' ? 'briefing-prep' : `bomb-countdown-${state.mission}`;
  },

  getCurrentTurnPlayerId(state) {
    if (state.finished || state.players.length === 0) return null;
    return state.technicianId;
  },

  getDefaultAction(state) {
    if (state.finished) return null;
    if (state.phase === 'briefing') return { type: 'start_mission' };
    return { type: 'detonate_timeout' };
  },

  applyAction(prevState, playerId, action): MabarActionResult<JinakBomState, JinakBomEvent> {
    if (prevState.finished) {
      return { ok: false, errorCode: 'GAME_OVER', message: 'Misi penjinakan bom sudah berakhir!' };
    }

    const actor = prevState.players.find((p) => p.id === playerId);
    if (!actor) {
      return {
        ok: false,
        errorCode: 'UNKNOWN_PLAYER',
        message: 'Pemain tidak terdaftar di tim ini.',
      };
    }

    const state = cloneState(prevState);
    const events: JinakBomEvent[] = [];

    // Radio ping is always allowed for any teammate in any phase
    if (action.type === 'radio_ping') {
      const clean = action.text.trim().slice(0, 90);
      const msg: RadioMessage = {
        id: state.radioLog.length + 1,
        senderId: actor.id,
        senderName: actor.name,
        senderRole: actor.id === state.technicianId ? 'technician' : 'expert',
        text: clean,
      };
      state.radioLog.push(msg);
      if (state.radioLog.length > 28) {
        state.radioLog = state.radioLog.slice(-28);
      }
      events.push({ type: 'radio_message', message: msg });
      return { ok: true, state, events };
    }

    // BRIEFING PHASE ACTIONS
    if (state.phase === 'briefing') {
      if (action.type === 'select_mission') {
        state.mission = action.mission;
        const payload = generateMissionPayload(state.seed, action.mission);
        state.edgework = payload.edgework;
        state.modules = payload.modules;
        state.needyValve = payload.needyValve;
        const cfg = MISSION_CONFIGS[action.mission];
        state.lastActionSummary = `🎯 Misi diganti ke ${cfg.title} (${cfg.moduleCount} modul · ${Math.floor(cfg.durationSec / 60)}:${String(cfg.durationSec % 60).padStart(2, '0')})`;
        return { ok: true, state, events };
      }

      if (action.type === 'set_technician') {
        const target = state.players.find((p) => p.id === action.playerId);
        if (!target) {
          return { ok: false, errorCode: 'INVALID_ACTION', message: 'Pemain tidak ditemukan.' };
        }
        state.technicianId = target.id;
        state.lastActionSummary = `🔧 ${target.name} ditunjuk memegang Koper Bom!`;
        return { ok: true, state, events };
      }

      if (action.type === 'start_mission') {
        state.phase = 'active';
        const cfg = MISSION_CONFIGS[state.mission];
        const tech = state.players.find((p) => p.id === state.technicianId);
        state.lastActionSummary = `🚨 KOPER TERBUKA! ${tech?.name ?? 'Teknisi'} menghadapi ${state.modules.length} modul${cfg.hasNeedyValve ? ' + Katup Gas Rewel' : ''}!`;
        state.radioLog.push({
          id: state.radioLog.length + 1,
          senderId: state.technicianId,
          senderName: tech?.name ?? 'Teknisi',
          senderRole: 'technician',
          text: `🚨 ${cfg.title} dimulai! Timer aktif — Ahli Manual siaga!`,
        });
        events.push({ type: 'mission_started', mission: state.mission });
        return { ok: true, state, events };
      }

      return {
        ok: false,
        errorCode: 'INVALID_ACTION',
        message: 'Buka koper bom dulu dari layar Briefing!',
      };
    }

    // ACTIVE PHASE: Timeout explosion
    if (action.type === 'detonate_timeout') {
      state.finished = true;
      state.outcome = 'exploded_timeout';
      state.lastActionSummary = '💥 WAKTU HABIS! Koper bom meledak sebelum sempat dijinakkan!';
      events.push({ type: 'bomb_exploded', reason: 'timeout' });
      return { ok: true, state, events };
    }

    // All hardware bomb interactions require Technician role
    if (playerId !== state.technicianId) {
      return {
        ok: false,
        errorCode: 'NOT_YOUR_TURN',
        message: 'Cuma Teknisi yang bisa menyentuh koper bom! Kamu pegang Buku Panduan.',
      };
    }

    // Bot Expert helper
    if (action.type === 'ask_bot_expert') {
      const botExpert = state.players.find((p) => p.id !== state.technicianId && p.isBot);
      if (!botExpert) {
        return {
          ok: false,
          errorCode: 'INVALID_ACTION',
          message: 'Tidak ada Ahli Bot di room — teriak langsung ke temanmu!',
        };
      }
      const mod = state.modules.find((m) => m.id === action.moduleId);
      if (!mod || mod.solved) {
        return {
          ok: false,
          errorCode: 'INVALID_ACTION',
          message: 'Modul sudah jinak atau tidak ditemukan.',
        };
      }
      state.hintsRequested += 1;
      const hintText = buildBotExpertHint(mod, state.edgework, state.strikes);
      const msg: RadioMessage = {
        id: state.radioLog.length + 1,
        senderId: botExpert.id,
        senderName: `${botExpert.name} (Bot)`,
        senderRole: 'expert',
        text: hintText,
        isBotHint: true,
      };
      state.radioLog.push(msg);
      if (state.radioLog.length > 28) {
        state.radioLog = state.radioLog.slice(-28);
      }
      state.lastActionSummary = `📻 ${botExpert.name} membacakan manual untuk ${mod.title}!`;
      events.push({ type: 'radio_message', message: msg });
      return { ok: true, state, events };
    }

    // NEEDY VALVE (Operasi Istana)
    if (action.type === 'answer_valve') {
      if (!state.needyValve.enabled || !state.needyValve.active) {
        return { ok: false, errorCode: 'INVALID_ACTION', message: 'Katup Gas tidak aktif di misi ini.' };
      }
      state.actionsTaken += 1;
      if (action.answer === state.needyValve.expectedAnswer) {
        state.needyValve.cycleCount += 1;
        const nextVent = (state.seed + state.needyValve.cycleCount * 7) % 3 !== 0;
        state.needyValve.prompt = nextVent ? 'BUANG GAS?' : 'TAHAN KATUP?';
        state.needyValve.expectedAnswer = nextVent ? 'ya' : 'tidak';
        state.needyValve.pressure = 0;
        state.lastActionSummary = '💨 Katup Gas berhasil dinetralkan! Tekanan turun ke 0%.';
        events.push({ type: 'valve_vented' });
      } else {
        state.needyValve.pressure = Math.min(85, state.needyValve.pressure + 20);
        recordStrike(
          state,
          'needy-valve',
          `Salah respon Katup Gas ("${state.needyValve.prompt}")!`,
          events,
        );
      }
      return { ok: true, state, events };
    }

    if (!('moduleId' in action)) {
      return { ok: false, errorCode: 'INVALID_ACTION', message: 'Aksi tidak valid di fase aktif.' };
    }

    const mod = state.modules.find((m) => m.id === action.moduleId);
    if (!mod) {
      return { ok: false, errorCode: 'INVALID_ACTION', message: 'Modul bom tidak ditemukan.' };
    }
    if (mod.solved) {
      return { ok: false, errorCode: 'INVALID_ACTION', message: 'Modul ini sudah jinak!' };
    }

    state.actionsTaken += 1;

    // 1. KABEL BERWARNA (3-6 wires)
    if (action.type === 'cut_wire') {
      if (mod.kind !== 'kabel') {
        return { ok: false, errorCode: 'INVALID_ACTION', message: 'Bukan modul kabel.' };
      }
      if (action.wireIndex >= mod.wires.length || mod.cutIndices.includes(action.wireIndex)) {
        return {
          ok: false,
          errorCode: 'INVALID_ACTION',
          message: 'Kabel tersebut sudah dipotong atau tidak valid.',
        };
      }
      mod.cutIndices.push(action.wireIndex);
      const targetIndex = solveKabelTargetIndex(mod.wires, state.edgework);
      if (action.wireIndex === targetIndex) {
        mod.solved = true;
        state.lastActionSummary = `✅ Kabel #${action.wireIndex + 1} (${mod.wires[action.wireIndex]!.toUpperCase()}) putus tepat! Modul Kabel JINAK!`;
        events.push({ type: 'module_solved', moduleId: mod.id, kind: 'kabel' });
        checkAllDefused(state, events);
      } else {
        recordStrike(
          state,
          mod.id,
          `Salah potong kabel #${action.wireIndex + 1} (${mod.wires[action.wireIndex]!.toUpperCase()})!`,
          events,
        );
      }
      advanceValvePressure(state, 16, events);
      return { ok: true, state, events };
    }

    // 2. TOMBOL RAKSASA (REAL HOLD + LIVE CLOCK DIGITS)
    if (action.type === 'button_tap') {
      if (mod.kind !== 'tombol') {
        return { ok: false, errorCode: 'INVALID_ACTION', message: 'Bukan modul tombol.' };
      }
      const strat = solveTombolStrategy(mod, state.edgework);
      if (strat.mode === 'tap') {
        mod.solved = true;
        mod.isHolding = false;
        state.lastActionSummary = `✅ Ketuk cepat "${mod.label}" tepat! Modul Tombol JINAK!`;
        events.push({ type: 'module_solved', moduleId: mod.id, kind: 'tombol' });
        checkAllDefused(state, events);
      } else {
        recordStrike(
          state,
          mod.id,
          `Tombol "${mod.label}" seharusnya DITAHAN untuk cek Strip Lampu!`,
          events,
        );
      }
      advanceValvePressure(state, 16, events);
      return { ok: true, state, events };
    }

    if (action.type === 'button_hold') {
      if (mod.kind !== 'tombol') {
        return { ok: false, errorCode: 'INVALID_ACTION', message: 'Bukan modul tombol.' };
      }
      mod.isHolding = true;
      state.lastActionSummary = `✊ Tombol "${mod.label}" sedang ditahan! Strip menyala — sebutkan warnanya dan lepas di angka jam yang tepat!`;
      return { ok: true, state, events };
    }

    if (action.type === 'button_release') {
      if (mod.kind !== 'tombol' || !mod.isHolding) {
        return {
          ok: false,
          errorCode: 'INVALID_ACTION',
          message: 'Tahan tombol dulu sampai Strip Lampu menyala!',
        };
      }
      const strat = solveTombolStrategy(mod, state.edgework);
      mod.isHolding = false;
      if (strat.mode === 'hold' && action.digits.includes(strat.releaseDigit)) {
        mod.solved = true;
        state.lastActionSummary = `✅ Tombol dilepas tepat saat jam menampilkan angka [${strat.releaseDigit}]! Modul Tombol JINAK!`;
        events.push({ type: 'module_solved', moduleId: mod.id, kind: 'tombol' });
        checkAllDefused(state, events);
      } else if (strat.mode === 'tap') {
        recordStrike(
          state,
          mod.id,
          `Tombol "${mod.label}" seharusnya diketuk cepat, bukan ditahan!`,
          events,
        );
      } else {
        recordStrike(
          state,
          mod.id,
          `Meleset! Strip ${mod.stripColor.toUpperCase()} harus dilepas saat jam ada angka [${strat.releaseDigit}]!`,
          events,
        );
      }
      advanceValvePressure(state, 16, events);
      return { ok: true, state, events };
    }

    // 3. PAPAN SIMBOL NUSANTARA
    if (action.type === 'press_symbol') {
      if (mod.kind !== 'simbol') {
        return { ok: false, errorCode: 'INVALID_ACTION', message: 'Bukan modul simbol.' };
      }
      if (!mod.displayedIds.includes(action.symbolId) || mod.pressedIds.includes(action.symbolId)) {
        return {
          ok: false,
          errorCode: 'INVALID_ACTION',
          message: 'Simbol sudah ditekan atau tidak ada di papan ini.',
        };
      }
      const expectedId = mod.secretOrder[mod.pressedIds.length];
      if (action.symbolId === expectedId) {
        mod.pressedIds.push(action.symbolId);
        if (mod.pressedIds.length >= mod.secretOrder.length) {
          mod.solved = true;
          state.lastActionSummary = '✅ 4 Simbol Nusantara ditekan berurutan! Modul JINAK!';
          events.push({ type: 'module_solved', moduleId: mod.id, kind: 'simbol' });
          checkAllDefused(state, events);
        } else {
          state.lastActionSummary = `✨ Simbol ke-${mod.pressedIds.length}/4 cocok! Lanjut simbol berikutnya.`;
        }
      } else {
        recordStrike(state, mod.id, 'Urutan simbol salah! Cek ulang kolom manual.', events);
      }
      advanceValvePressure(state, 12, events);
      return { ok: true, state, events };
    }

    // 4. SIMON SINYAL
    if (action.type === 'press_simon') {
      if (mod.kind !== 'simon') {
        return { ok: false, errorCode: 'INVALID_ACTION', message: 'Bukan modul Simon Sinyal.' };
      }
      const flashColor = mod.sequence[mod.progress]!;
      const expected = solveSimonColor(flashColor, state.edgework, state.strikes);
      const stageLen = mod.stage + 1;

      if (action.color === expected) {
        mod.progress += 1;
        if (mod.progress >= stageLen) {
          if (mod.stage >= 3) {
            mod.solved = true;
            state.lastActionSummary = '✅ Semua 3 tahap Simon Sinyal selesai! Modul JINAK!';
            events.push({ type: 'module_solved', moduleId: mod.id, kind: 'simon' });
            checkAllDefused(state, events);
          } else {
            mod.stage = (mod.stage + 1) as 2 | 3;
            mod.progress = 0;
            state.lastActionSummary = `⚡ Simon Tahap ${mod.stage - 1} lolos! Perhatikan ${mod.stage + 1} kedipan berikutnya.`;
          }
        } else {
          state.lastActionSummary = `⚡ Sinyal Simon cocok (${mod.progress}/${stageLen})!`;
        }
      } else {
        mod.progress = 0;
        recordStrike(
          state,
          mod.id,
          `Salah tombol Simon (${action.color.toUpperCase()})! Perhatikan baris Strike terbaru!`,
          events,
        );
      }
      advanceValvePressure(state, 8, events);
      return { ok: true, state, events };
    }

    // 5. SAKLAR KODE
    if (action.type === 'toggle_switch') {
      if (mod.kind !== 'saklar') {
        return { ok: false, errorCode: 'INVALID_ACTION', message: 'Bukan modul saklar.' };
      }
      mod.switches[action.switchIndex] = !mod.switches[action.switchIndex];
      return { ok: true, state, events };
    }

    if (action.type === 'submit_switches') {
      if (mod.kind !== 'saklar') {
        return { ok: false, errorCode: 'INVALID_ACTION', message: 'Bukan modul saklar.' };
      }
      const target = solveSaklarPattern(mod.code, state.edgework);
      const matches = target.every((val, i) => mod.switches[i] === val);
      if (matches) {
        mod.solved = true;
        state.lastActionSummary = `✅ Kombinasi Saklar Kode ${mod.code} cocok! Modul JINAK!`;
        events.push({ type: 'module_solved', moduleId: mod.id, kind: 'saklar' });
        checkAllDefused(state, events);
      } else {
        recordStrike(
          state,
          mod.id,
          `Kombinasi saklar ${mod.code} salah! Cek indikator GAS, Port USB, & Baterai.`,
          events,
        );
      }
      advanceValvePressure(state, 16, events);
      return { ok: true, state, events };
    }

    // 6. MEMORI 5 TAHAP
    if (action.type === 'press_memory') {
      if (mod.kind !== 'memori') {
        return { ok: false, errorCode: 'INVALID_ACTION', message: 'Bukan modul Memori.' };
      }
      const expectedPos = solveMemoryTargetPosition(
        mod.stage,
        mod.display,
        mod.buttons,
        mod.history,
      );
      if (action.position === expectedPos) {
        const pressedLabel = mod.buttons[action.position]!;
        mod.history.push({ position: action.position, label: pressedLabel });
        if (mod.stage >= 5) {
          mod.solved = true;
          state.lastActionSummary = '✅ Memori 5 Tahap tuntas tanpa lupa! Modul JINAK!';
          events.push({ type: 'module_solved', moduleId: mod.id, kind: 'memori' });
          checkAllDefused(state, events);
        } else {
          mod.stage = (mod.stage + 1) as 2 | 3 | 4 | 5;
          const nextPlan = mod.stagePlan[mod.stage - 1]!;
          mod.display = nextPlan.display;
          mod.buttons = [...nextPlan.buttons] as [number, number, number, number];
          state.lastActionSummary = `🧠 Memori Tahap ${mod.stage - 1} benar! Catat posisi #${action.position + 1} (angka ${pressedLabel}) → lanjut Tahap ${mod.stage}/5.`;
        }
      } else {
        // Reset back to Stage 1 on Memory strike (classic KTANE panic!)
        mod.stage = 1;
        mod.history = [];
        const firstPlan = mod.stagePlan[0]!;
        mod.display = firstPlan.display;
        mod.buttons = [...firstPlan.buttons] as [number, number, number, number];
        recordStrike(
          state,
          mod.id,
          'Salah tombol Memori — progres reset ke Tahap 1!',
          events,
        );
      }
      advanceValvePressure(state, 12, events);
      return { ok: true, state, events };
    }

    // 7. SANDI PUTAR 5 HURUF
    if (action.type === 'turn_password') {
      if (mod.kind !== 'sandi') {
        return { ok: false, errorCode: 'INVALID_ACTION', message: 'Bukan modul Sandi Putar.' };
      }
      const col = mod.columns[action.column]!;
      mod.indices[action.column] = (mod.indices[action.column]! + action.delta + col.length) % col.length;
      advanceValvePressure(state, 3, events);
      return { ok: true, state, events };
    }

    if (action.type === 'submit_password') {
      if (mod.kind !== 'sandi') {
        return { ok: false, errorCode: 'INVALID_ACTION', message: 'Bukan modul Sandi Putar.' };
      }
      const currentWord = mod.columns.map((col, i) => col[mod.indices[i]!]!).join('');
      if (currentWord === mod.targetWord) {
        mod.solved = true;
        state.lastActionSummary = `✅ Kata sandi "${currentWord}" terbuka! Modul Sandi Putar JINAK!`;
        events.push({ type: 'module_solved', moduleId: mod.id, kind: 'sandi' });
        checkAllDefused(state, events);
      } else {
        recordStrike(
          state,
          mod.id,
          `Kata "${currentWord}" ditolak mesin sandi!`,
          events,
        );
      }
      advanceValvePressure(state, 14, events);
      return { ok: true, state, events };
    }

    // 8. LABIRIN GELAP 6×6
    if (action.type === 'move_maze') {
      if (mod.kind !== 'labirin') {
        return { ok: false, errorCode: 'INVALID_ACTION', message: 'Bukan modul Labirin Gelap.' };
      }
      const blueprint = MAZE_BLUEPRINTS[mod.mazeId]!;
      if (hasMazeWall(blueprint, mod.playerPos.x, mod.playerPos.y, action.direction)) {
        recordStrike(
          state,
          mod.id,
          'DUAR! Titik radar menabrak tembok tak terlihat di Labirin!',
          events,
        );
      } else {
        if (action.direction === 'up') mod.playerPos.y -= 1;
        if (action.direction === 'down') mod.playerPos.y += 1;
        if (action.direction === 'left') mod.playerPos.x -= 1;
        if (action.direction === 'right') mod.playerPos.x += 1;

        if (mod.playerPos.x === mod.goalPos.x && mod.playerPos.y === mod.goalPos.y) {
          mod.solved = true;
          state.lastActionSummary = '✅ Radar mencapai target segitiga merah! Modul Labirin JINAK!';
          events.push({ type: 'module_solved', moduleId: mod.id, kind: 'labirin' });
          checkAllDefused(state, events);
        } else {
          state.lastActionSummary = `🗺️ Radar bergerak ke ${String.fromCharCode(65 + mod.playerPos.x)}${mod.playerPos.y + 1}.`;
        }
      }
      advanceValvePressure(state, 5, events);
      return { ok: true, state, events };
    }

    // 9. SANDI MORSE
    if (action.type === 'tune_morse') {
      if (mod.kind !== 'morse') {
        return { ok: false, errorCode: 'INVALID_ACTION', message: 'Bukan modul Sandi Morse.' };
      }
      const len = MORSE_ENTRIES.length;
      mod.selectedFreqIndex = (mod.selectedFreqIndex + action.delta + len) % len;
      advanceValvePressure(state, 3, events);
      return { ok: true, state, events };
    }

    if (action.type === 'submit_morse') {
      if (mod.kind !== 'morse') {
        return { ok: false, errorCode: 'INVALID_ACTION', message: 'Bukan modul Sandi Morse.' };
      }
      const chosen = MORSE_ENTRIES[mod.selectedFreqIndex]!;
      if (chosen.freqKhz === mod.targetFreqKhz) {
        mod.solved = true;
        state.lastActionSummary = `✅ Frekuensi ${formatFreqMhz(chosen.freqKhz)} terkunci! Modul Morse JINAK!`;
        events.push({ type: 'module_solved', moduleId: mod.id, kind: 'morse' });
        checkAllDefused(state, events);
      } else {
        recordStrike(
          state,
          mod.id,
          `Frekuensi ${formatFreqMhz(chosen.freqKhz)} tidak cocok dengan sinyal Morse!`,
          events,
        );
      }
      advanceValvePressure(state, 14, events);
      return { ok: true, state, events };
    }

    return { ok: false, errorCode: 'INVALID_ACTION', message: 'Aksi bom tidak dikenal.' };
  },

  getViewFor(state, playerId): JinakBomView {
    const role: JinakBomRole = playerId === state.technicianId ? 'technician' : 'expert';
    const tech = state.players.find((p) => p.id === state.technicianId);
    const hasBotExpert = state.players.some((p) => p.id !== state.technicianId && p.isBot);
    const solvedCount = state.modules.filter((m) => m.solved).length;

    // Strictly isolate Technician's bomb panel from Experts while active, and hide until briefing opens!
    const canSeeBomb =
      (state.phase === 'active' && role === 'technician') || state.finished;

    return {
      gameId: 'jinak-bom',
      viewerId: playerId,
      phase: state.phase,
      mission: state.mission,
      role,
      technicianId: state.technicianId,
      technicianName: tech?.name ?? 'Teknisi',
      hasBotExpert,
      strikes: state.strikes,
      maxStrikes: state.maxStrikes,
      solvedCount,
      totalModules: state.modules.length,
      needyValve:
        canSeeBomb && state.needyValve.enabled
          ? {
              enabled: state.needyValve.enabled,
              active: state.needyValve.active,
              prompt: state.needyValve.prompt,
              pressure: state.needyValve.pressure,
            }
          : null,
      bomb: canSeeBomb
        ? {
            edgework: {
              ...state.edgework,
              indicators: state.edgework.indicators.map((i) => ({ ...i })),
              ports: [...state.edgework.ports],
            },
            modules: state.modules.map(toTechnicianModuleView),
          }
        : null,
      manualAccess: role === 'expert',
      players: state.players.map((p) => ({
        id: p.id,
        name: p.name,
        avatar: p.avatar,
        color: p.color,
        isBot: p.isBot,
        role: p.id === state.technicianId ? 'technician' : 'expert',
      })),
      radioLog: state.radioLog.map((r) => ({ ...r })),
      lastActionSummary: state.lastActionSummary,
      finished: state.finished,
      outcome: state.outcome,
      hintsRequested: state.hintsRequested,
    };
  },

  isOver(state) {
    return state.finished;
  },

  getResults(state): GameResult[] {
    const solvedCount = state.modules.filter((m) => m.solved).length;
    const defused = state.outcome === 'defused';
    const tierBonus = state.mission === 'istana' ? 180 : state.mission === 'stasiun' ? 90 : 0;
    const baseTeamScore = defused
      ? Math.max(120, 300 + tierBonus - state.strikes * 45 - state.hintsRequested * 15)
      : solvedCount * 45;

    const sorted = [...state.players].sort((a, b) => {
      if (a.id === state.technicianId) return -1;
      if (b.id === state.technicianId) return 1;
      return a.name.localeCompare(b.name);
    });

    return sorted.map((p) => ({
      playerId: p.id,
      name: p.name,
      avatar: p.avatar,
      color: p.color,
      score: baseTeamScore,
      rank: 1,
    }));
  },
};
