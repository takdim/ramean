import type { AvatarId, GameResult, PlayerPublic } from '@ramean/shared';
import { normalizeStickInput } from '../_shared/input';
import { createSeededRng, type SeededRng } from '../_shared/prng';
import {
  DAPUR_RUSUH_CONFIG,
  INGREDIENT_CATALOG,
  type CookwareKind,
  type DapurRusuhConfig,
  type IngredientId,
  type PrepState,
} from './config';
import {
  RECIPES,
  canAddIngredientToContainer,
  matchRecipeExact,
  type LevelDefinition,
  type RecipeDefinition,
  type RecipeIngredientReq,
  type StationType,
} from './data';

export type DapurPhase = 'countdown' | 'playing' | 'finished';

export type CookwareState =
  | 'idle'
  | 'cooking'
  | 'ready'
  | 'warning'
  | 'burnt'
  | 'cleaning';

export interface IngredientItem {
  kind: 'ingredient';
  id: IngredientId;
  prep: PrepState;
}

export interface PlateItem {
  kind: 'plate';
  dirty: boolean;
  dishId: string | null;
  ingredients: RecipeIngredientReq[];
}

export interface CookwareItem {
  kind: 'cookware';
  cookware: CookwareKind;
  state: CookwareState;
  ingredients: RecipeIngredientReq[];
  cookTimerSec: number;
  cookDurationSec: number;
  burnTimerSec: number;
  cleanTimerSec: number;
  dishId: string | null;
}

export type HeldItem = IngredientItem | PlateItem | CookwareItem;

export interface StationEntity {
  col: number;
  row: number;
  type: StationType;
  ingredientId?: IngredientId;
  item: HeldItem | null;
  workProgress: number; // [0, 1] for chopping / washing
  cleanPlateCount: number; // used by rak_piring
  dirtyPlateCount: number; // used by meja_kotor & wastafel
}

export interface OrderTicket {
  id: number;
  recipeId: string;
  timeRemainingSec: number;
  durationSec: number;
}

export interface PendingPlateReturn {
  remainingSec: number;
}

export interface ChefEntity {
  playerId: string;
  name: string;
  avatar: AvatarId;
  color: string;

  x: number;
  y: number;
  vx: number;
  vy: number;
  pushVx: number;
  pushVy: number;
  facingX: number;
  facingY: number;

  rawInputX: number;
  rawInputY: number;
  smoothX: number;
  smoothY: number;
  actionHeld: boolean;

  heldItem: HeldItem | null;
  targetCol: number | null;
  targetRow: number | null;
  completedSteps: number; // chops + washes + plates + serves (for MVP badge)
}

export interface LoggedDapurInput {
  tick: number;
  playerId: string;
  kind: 'stick' | 'a' | 'b';
  x?: number;
  y?: number;
  pressed?: boolean;
}

export type DapurSimEvent =
  | { type: 'countdown_tick'; secondsLeft: number }
  | { type: 'match_go' }
  | { type: 'item_picked'; playerId: string; label: string }
  | { type: 'item_placed'; playerId: string }
  | { type: 'handover'; fromPlayerId: string; toPlayerId: string }
  | { type: 'chop_complete'; playerId: string; col: number; row: number }
  | { type: 'wash_complete'; playerId: string; col: number; row: number }
  | { type: 'cook_ready'; col: number; row: number; dishId: string }
  | { type: 'burn_warning'; col: number; row: number }
  | { type: 'cook_burnt'; col: number; row: number }
  | { type: 'order_served'; playerId: string; recipeId: string; points: number; tip: number }
  | { type: 'serve_rejected'; playerId: string; reason: string }
  | { type: 'order_expired'; recipeId: string; penalty: number }
  | { type: 'match_finished' };

export interface DapurMatchSummary {
  levelName: string;
  teamScore: number;
  stars: number;
  starThresholds: [number, number, number];
  ordersServed: number;
  ordersMissed: number;
  bestTip: number;
  mvpPlayerId: string | null;
  mvpPlayerName: string | null;
  mvpSteps: number;
  stepsByPlayer: Record<string, number>;
}

export interface DapurState {
  seed: number;
  tick: number;
  config: DapurRusuhConfig;
  level: LevelDefinition;
  recipes: readonly RecipeDefinition[];
  rng: SeededRng;
  phase: DapurPhase;
  countdownRemainingSec: number;
  lastCountdownInteger: number;
  timeRemainingSec: number;
  elapsedSec: number;

  stations: Map<string, StationEntity>;
  chefs: ChefEntity[];
  orders: OrderTicket[];
  nextOrderId: number;
  orderSpawnTimerSec: number;
  pendingPlateReturns: PendingPlateReturn[];

  teamScore: number;
  combo: number;
  ordersServed: number;
  ordersMissed: number;
  bestTip: number;
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

export function tileKey(col: number, row: number): string {
  return `${col},${row}`;
}

export function createCookwareItem(cookware: CookwareKind): CookwareItem {
  return {
    kind: 'cookware',
    cookware,
    state: 'idle',
    ingredients: [],
    cookTimerSec: 0,
    cookDurationSec: 0,
    burnTimerSec: 0,
    cleanTimerSec: 0,
    dishId: null,
  };
}

export function createCleanPlate(): PlateItem {
  return { kind: 'plate', dirty: false, dishId: null, ingredients: [] };
}

export function createDirtyPlate(): PlateItem {
  return { kind: 'plate', dirty: true, dishId: null, ingredients: [] };
}

export function formatHeldItemLabel(
  item: HeldItem | null,
  recipes: readonly RecipeDefinition[] = RECIPES,
): { icon: string; label: string } {
  if (!item) return { icon: '✋', label: 'Kosong' };

  if (item.kind === 'ingredient') {
    const meta = INGREDIENT_CATALOG[item.id];
    return {
      icon: meta.icon,
      label: item.prep === 'chopped' ? `${meta.label} Potong` : meta.label,
    };
  }

  if (item.kind === 'plate') {
    if (item.dirty) return { icon: '🍽️', label: 'Piring Kotor' };
    if (item.dishId) {
      const rec = recipes.find((r) => r.id === item.dishId);
      return { icon: rec?.icon ?? '🍽️', label: rec?.name ?? item.dishId };
    }
    if (item.ingredients.length > 0) {
      const icons = item.ingredients.map((i) => INGREDIENT_CATALOG[i.id].icon).join('+');
      return { icon: '🍽️', label: `Piring (${icons})` };
    }
    return { icon: '🍽️', label: 'Piring Bersih' };
  }

  const baseIcon = item.cookware === 'pot' ? '🍲' : '🍳';
  const baseName = item.cookware === 'pot' ? 'Panci' : 'Wajan';
  if (item.state === 'burnt') return { icon: '🔥', label: `${baseName} Gosong!` };
  if (item.state === 'cleaning') return { icon: '🧼', label: `${baseName} Dibersihkan` };
  if (item.dishId && (item.state === 'ready' || item.state === 'warning')) {
    const rec = recipes.find((r) => r.id === item.dishId);
    return { icon: rec?.icon ?? baseIcon, label: `${baseName} ${rec?.name ?? ''}`.trim() };
  }
  return { icon: baseIcon, label: baseName };
}

export function computeStars(score: number, thresholds: [number, number, number]): number {
  if (score >= thresholds[2]) return 3;
  if (score >= thresholds[1]) return 2;
  if (score >= thresholds[0]) return 1;
  return 0;
}

function spawnOrder(state: DapurState): void {
  if (state.orders.length >= state.config.maxActiveOrders || state.recipes.length === 0) return;
  const recipe = state.recipes[state.rng.int(0, state.recipes.length - 1)]!;
  state.orders.push({
    id: state.nextOrderId++,
    recipeId: recipe.id,
    timeRemainingSec: recipe.orderDurationSec,
    durationSec: recipe.orderDurationSec,
  });
}

export function createDapurState(
  players: PlayerPublic[],
  level: LevelDefinition,
  seed: number,
  configOverrides: Partial<DapurRusuhConfig> = {},
  recipes: readonly RecipeDefinition[] = RECIPES,
): DapurState {
  const config: DapurRusuhConfig = {
    ...DAPUR_RUSUH_CONFIG,
    levelDurationSec: level.durationSec,
    ...configOverrides,
  };
  const rng = createSeededRng(seed);

  const stations = new Map<string, StationEntity>();
  let firstPlateRack: StationEntity | null = null;

  for (const st of level.stations) {
    const entity: StationEntity = {
      col: st.col,
      row: st.row,
      type: st.type,
      ingredientId: st.ingredientId,
      item: st.type === 'kompor' && st.cookware ? createCookwareItem(st.cookware) : null,
      workProgress: 0,
      cleanPlateCount: 0,
      dirtyPlateCount: 0,
    };
    if (st.type === 'rak_piring' && !firstPlateRack) {
      firstPlateRack = entity;
    }
    stations.set(tileKey(st.col, st.row), entity);
  }

  if (firstPlateRack) {
    firstPlateRack.cleanPlateCount = level.totalPlates;
  }

  const chefs: ChefEntity[] = players.slice(0, 4).map((p, idx) => {
    const spawn = level.spawns[idx % level.spawns.length]!;
    return {
      playerId: p.id,
      name: p.name,
      avatar: p.avatar,
      color: p.color,
      x: spawn.col,
      y: spawn.row,
      vx: 0,
      vy: 0,
      pushVx: 0,
      pushVy: 0,
      facingX: 0,
      facingY: -1,
      rawInputX: 0,
      rawInputY: 0,
      smoothX: 0,
      smoothY: 0,
      actionHeld: false,
      heldItem: null,
      targetCol: null,
      targetRow: null,
      completedSteps: 0,
    };
  });

  const state: DapurState = {
    seed: seed >>> 0,
    tick: 0,
    config,
    level,
    recipes,
    rng,
    phase: config.countdownSec > 0 ? 'countdown' : 'playing',
    countdownRemainingSec: config.countdownSec,
    lastCountdownInteger: Math.ceil(config.countdownSec),
    timeRemainingSec: config.levelDurationSec,
    elapsedSec: 0,
    stations,
    chefs,
    orders: [],
    nextOrderId: 1,
    orderSpawnTimerSec: config.orderSpawnIntervalSec,
    pendingPlateReturns: [],
    teamScore: 0,
    combo: 0,
    ordersServed: 0,
    ordersMissed: 0,
    bestTip: 0,
  };

  for (let i = 0; i < config.initialOrders; i += 1) {
    spawnOrder(state);
  }
  updateAllInteractionTargets(state);
  return state;
}

export function setDapurStick(
  state: DapurState,
  playerId: string,
  rawX: number,
  rawY: number,
): void {
  const chef = state.chefs.find((c) => c.playerId === playerId);
  if (!chef) return;
  const norm = normalizeStickInput(rawX, rawY, 0.12);
  chef.rawInputX = norm.inputX;
  chef.rawInputY = norm.inputY;
  if (norm.active) {
    chef.facingX = norm.facingX;
    chef.facingY = norm.facingY;
  }
}

export function setDapurActionHold(
  state: DapurState,
  playerId: string,
  held: boolean,
): void {
  const chef = state.chefs.find((c) => c.playerId === playerId);
  if (!chef) return;
  chef.actionHeld = held;
}

/**
 * Pure helper selecting the nearest interactable station tile in front of `chef`.
 */
export function findInteractionTarget(
  state: DapurState,
  chef: ChefEntity,
): StationEntity | null {
  const reachX = chef.x + chef.facingX * state.config.interactReach;
  const reachY = chef.y + chef.facingY * state.config.interactReach;
  const directCol = Math.floor(reachX);
  const directRow = Math.floor(reachY);

  const direct = state.stations.get(tileKey(directCol, directRow));
  if (direct && direct.type !== 'wall') {
    return direct;
  }

  // Fallback: nearest interactable neighbor tile within reach in front hemisphere
  const baseCol = Math.floor(chef.x);
  const baseRow = Math.floor(chef.y);
  let best: StationEntity | null = null;
  let bestScore = Infinity;

  for (let dr = -1; dr <= 1; dr += 1) {
    for (let dc = -1; dc <= 1; dc += 1) {
      if (dc === 0 && dr === 0) continue;
      const st = state.stations.get(tileKey(baseCol + dc, baseRow + dr));
      if (!st || st.type === 'wall') continue;

      const cx = st.col + 0.5;
      const cy = st.row + 0.5;
      const dx = cx - chef.x;
      const dy = cy - chef.y;
      const dist = Math.hypot(dx, dy);
      if (dist > 1.38) continue;

      const dot = (dx * chef.facingX + dy * chef.facingY) / (dist || 1);
      if (dot < 0.25) continue;

      const score = dist - dot * 0.4;
      if (score < bestScore) {
        bestScore = score;
        best = st;
      }
    }
  }

  return best;
}

function updateAllInteractionTargets(state: DapurState): void {
  for (const chef of state.chefs) {
    const target = findInteractionTarget(state, chef);
    chef.targetCol = target ? target.col : null;
    chef.targetRow = target ? target.row : null;
  }
}

function findStationByType(state: DapurState, type: StationType): StationEntity | null {
  for (const st of state.stations.values()) {
    if (st.type === type) return st;
  }
  return null;
}

function tryCombineIngredientOntoPlate(
  recipes: readonly RecipeDefinition[],
  plate: PlateItem,
  ing: IngredientItem,
): boolean {
  if (plate.dirty || plate.dishId !== null) return false;
  const req: RecipeIngredientReq = { id: ing.id, prep: ing.prep };
  if (!canAddIngredientToContainer(recipes, plate.ingredients, req, 'none')) {
    return false;
  }
  plate.ingredients.push(req);
  const matched = matchRecipeExact(recipes, plate.ingredients, 'none');
  if (matched) {
    plate.dishId = matched.id;
  }
  return true;
}

function tryAddIngredientToCookware(
  recipes: readonly RecipeDefinition[],
  cw: CookwareItem,
  ing: IngredientItem,
): boolean {
  if (cw.state !== 'idle') return false;
  const req: RecipeIngredientReq = { id: ing.id, prep: ing.prep };
  if (!canAddIngredientToContainer(recipes, cw.ingredients, req, cw.cookware)) {
    return false;
  }
  cw.ingredients.push(req);
  const matched = matchRecipeExact(recipes, cw.ingredients, cw.cookware);
  if (matched) {
    cw.state = 'cooking';
    cw.dishId = matched.id;
    cw.cookDurationSec = matched.cookTimeSec;
    cw.cookTimerSec = 0;
    cw.burnTimerSec = 0;
  }
  return true;
}

function tryPlateFromCookware(cw: CookwareItem, plate: PlateItem): boolean {
  if (plate.dirty || plate.dishId !== null || plate.ingredients.length > 0) return false;
  if ((cw.state !== 'ready' && cw.state !== 'warning') || !cw.dishId) return false;

  plate.dishId = cw.dishId;
  plate.ingredients = cw.ingredients.map((i) => ({ ...i }));

  // Reset cookware to idle
  cw.state = 'idle';
  cw.ingredients = [];
  cw.cookTimerSec = 0;
  cw.cookDurationSec = 0;
  cw.burnTimerSec = 0;
  cw.dishId = null;
  return true;
}

/**
 * Pure Button-A ("Ambil / Taruh / Oper / Saji") interaction handler.
 */
export function interactPrimaryPure(
  state: DapurState,
  playerId: string,
): DapurSimEvent[] {
  const events: DapurSimEvent[] = [];
  if (state.phase !== 'playing') return events;

  const chef = state.chefs.find((c) => c.playerId === playerId);
  if (!chef) return events;

  // 1. Check direct teammate handover if chef is holding an item and facing an empty-handed teammate
  const targetStation = findInteractionTarget(state, chef);
  if (!targetStation && chef.heldItem) {
    for (const mate of state.chefs) {
      if (mate.playerId === chef.playerId || mate.heldItem !== null) continue;
      const dx = mate.x - chef.x;
      const dy = mate.y - chef.y;
      const dist = Math.hypot(dx, dy);
      if (dist <= state.config.handoverReach) {
        const dot = (dx * chef.facingX + dy * chef.facingY) / (dist || 1);
        if (dot >= 0.35) {
          mate.heldItem = chef.heldItem;
          chef.heldItem = null;
          events.push({
            type: 'handover',
            fromPlayerId: chef.playerId,
            toPlayerId: mate.playerId,
          });
          events.push({
            type: 'item_picked',
            playerId: mate.playerId,
            label: formatHeldItemLabel(mate.heldItem, state.recipes).label,
          });
          return events;
        }
      }
    }
    return events;
  }

  if (!targetStation) return events;

  const held = chef.heldItem;

  switch (targetStation.type) {
    case 'peti_bahan': {
      const ingId = targetStation.ingredientId;
      if (!ingId) return events;
      const fresh: IngredientItem = { kind: 'ingredient', id: ingId, prep: 'raw' };

      if (!held) {
        chef.heldItem = fresh;
        events.push({
          type: 'item_picked',
          playerId,
          label: formatHeldItemLabel(fresh, state.recipes).label,
        });
      } else if (held.kind === 'plate') {
        if (tryCombineIngredientOntoPlate(state.recipes, held, fresh)) {
          events.push({
            type: 'item_picked',
            playerId,
            label: formatHeldItemLabel(held, state.recipes).label,
          });
        }
      }
      return events;
    }

    case 'rak_piring': {
      if (!held && targetStation.cleanPlateCount > 0) {
        targetStation.cleanPlateCount -= 1;
        chef.heldItem = createCleanPlate();
        events.push({ type: 'item_picked', playerId, label: 'Piring Bersih' });
      } else if (
        held &&
        held.kind === 'plate' &&
        !held.dirty &&
        held.dishId === null &&
        held.ingredients.length === 0
      ) {
        targetStation.cleanPlateCount += 1;
        chef.heldItem = null;
        events.push({ type: 'item_placed', playerId });
      }
      return events;
    }

    case 'meja_kotor': {
      if (!held && targetStation.dirtyPlateCount > 0) {
        targetStation.dirtyPlateCount -= 1;
        chef.heldItem = createDirtyPlate();
        events.push({ type: 'item_picked', playerId, label: 'Piring Kotor' });
      }
      return events;
    }

    case 'wastafel': {
      if (held && held.kind === 'plate' && held.dirty) {
        targetStation.dirtyPlateCount += 1;
        chef.heldItem = null;
        events.push({ type: 'item_placed', playerId });
      } else if (!held && targetStation.dirtyPlateCount > 0 && targetStation.workProgress === 0) {
        // Allow picking back up if placed accidentally
        targetStation.dirtyPlateCount -= 1;
        chef.heldItem = createDirtyPlate();
        events.push({ type: 'item_picked', playerId, label: 'Piring Kotor' });
      }
      return events;
    }

    case 'talenan': {
      if (!held && targetStation.item) {
        chef.heldItem = targetStation.item;
        targetStation.item = null;
        targetStation.workProgress = 0;
        events.push({
          type: 'item_picked',
          playerId,
          label: formatHeldItemLabel(chef.heldItem, state.recipes).label,
        });
      } else if (
        held &&
        held.kind === 'ingredient' &&
        !targetStation.item &&
        held.prep === 'raw' &&
        INGREDIENT_CATALOG[held.id].choppable
      ) {
        targetStation.item = held;
        targetStation.workProgress = 0;
        chef.heldItem = null;
        events.push({ type: 'item_placed', playerId });
      } else if (
        held &&
        held.kind === 'plate' &&
        targetStation.item?.kind === 'ingredient'
      ) {
        if (tryCombineIngredientOntoPlate(state.recipes, held, targetStation.item)) {
          targetStation.item = null;
          targetStation.workProgress = 0;
          events.push({
            type: 'item_picked',
            playerId,
            label: formatHeldItemLabel(held, state.recipes).label,
          });
        }
      }
      return events;
    }

    case 'kompor': {
      const stationItem = targetStation.item;

      // Place cookware onto empty stove
      if (!stationItem && held && held.kind === 'cookware') {
        targetStation.item = held;
        chef.heldItem = null;
        events.push({ type: 'item_placed', playerId });
        return events;
      }

      if (stationItem && stationItem.kind === 'cookware') {
        // Empty hands -> pick up cookware (e.g. to pour or trash burnt pot/pan)
        if (!held) {
          chef.heldItem = stationItem;
          targetStation.item = null;
          events.push({
            type: 'item_picked',
            playerId,
            label: formatHeldItemLabel(stationItem, state.recipes).label,
          });
          return events;
        }

        // Holding ingredient -> add into pot/pan
        if (held.kind === 'ingredient') {
          if (tryAddIngredientToCookware(state.recipes, stationItem, held)) {
            chef.heldItem = null;
            events.push({ type: 'item_placed', playerId });
          }
          return events;
        }

        // Holding clean empty plate -> plate cooked dish straight from pot/pan!
        if (held.kind === 'plate') {
          if (tryPlateFromCookware(stationItem, held)) {
            chef.completedSteps += 1;
            events.push({
              type: 'item_picked',
              playerId,
              label: formatHeldItemLabel(held, state.recipes).label,
            });
          }
          return events;
        }
      }
      return events;
    }

    case 'meja_kosong': {
      const onCounter = targetStation.item;
      if (!held && onCounter) {
        chef.heldItem = onCounter;
        targetStation.item = null;
        events.push({
          type: 'item_picked',
          playerId,
          label: formatHeldItemLabel(onCounter, state.recipes).label,
        });
      } else if (held && !onCounter) {
        targetStation.item = held;
        chef.heldItem = null;
        events.push({ type: 'item_placed', playerId });
      } else if (held && onCounter) {
        // Combining interactions on empty counter
        if (held.kind === 'ingredient' && onCounter.kind === 'plate') {
          if (tryCombineIngredientOntoPlate(state.recipes, onCounter, held)) {
            chef.heldItem = null;
            events.push({ type: 'item_placed', playerId });
          }
        } else if (held.kind === 'plate' && onCounter.kind === 'ingredient') {
          if (tryCombineIngredientOntoPlate(state.recipes, held, onCounter)) {
            targetStation.item = null;
            events.push({
              type: 'item_picked',
              playerId,
              label: formatHeldItemLabel(held, state.recipes).label,
            });
          }
        } else if (held.kind === 'cookware' && onCounter.kind === 'plate') {
          if (tryPlateFromCookware(held, onCounter)) {
            chef.completedSteps += 1;
            events.push({ type: 'item_placed', playerId });
          }
        } else if (held.kind === 'plate' && onCounter.kind === 'cookware') {
          if (tryPlateFromCookware(onCounter, held)) {
            chef.completedSteps += 1;
            events.push({
              type: 'item_picked',
              playerId,
              label: formatHeldItemLabel(held, state.recipes).label,
            });
          }
        } else if (held.kind === 'ingredient' && onCounter.kind === 'cookware') {
          if (tryAddIngredientToCookware(state.recipes, onCounter, held)) {
            chef.heldItem = null;
            events.push({ type: 'item_placed', playerId });
          }
        }
      }
      return events;
    }

    case 'tempat_sampah': {
      if (!held) return events;
      if (held.kind === 'ingredient') {
        chef.heldItem = null;
        events.push({ type: 'item_placed', playerId });
      } else if (held.kind === 'plate') {
        if (!held.dirty && (held.dishId !== null || held.ingredients.length > 0)) {
          held.dishId = null;
          held.ingredients = [];
          events.push({ type: 'item_placed', playerId });
        }
      } else if (held.kind === 'cookware') {
        const wasBurnt = held.state === 'burnt';
        if (wasBurnt || held.ingredients.length > 0 || held.dishId !== null) {
          held.ingredients = [];
          held.dishId = null;
          held.cookTimerSec = 0;
          held.cookDurationSec = 0;
          held.burnTimerSec = 0;
          if (wasBurnt) {
            held.state = 'cleaning';
            held.cleanTimerSec = state.config.burntCleanSec;
          } else {
            held.state = 'idle';
          }
          events.push({ type: 'item_placed', playerId });
        }
      }
      return events;
    }

    case 'loket_antar': {
      if (!held || held.kind !== 'plate' || held.dirty) return events;

      // Must be a completed dish matching an active order
      if (!held.dishId) {
        // Incomplete/empty plate served -> rejected, returns immediately as dirty plate!
        chef.heldItem = null;
        const returnCounter = findStationByType(state, 'meja_kotor');
        if (returnCounter) returnCounter.dirtyPlateCount += 1;
        state.combo = 0;
        events.push({
          type: 'serve_rejected',
          playerId,
          reason: 'Hidangan belum lengkap!',
        });
        return events;
      }

      // Pick matching active order with the least time left
      let bestIdx = -1;
      let minRemaining = Infinity;
      for (let i = 0; i < state.orders.length; i += 1) {
        const ord = state.orders[i]!;
        if (ord.recipeId === held.dishId && ord.timeRemainingSec < minRemaining) {
          minRemaining = ord.timeRemainingSec;
          bestIdx = i;
        }
      }

      if (bestIdx === -1) {
        // Wrong dish -> rejected & immediately returns as dirty plate
        chef.heldItem = null;
        const returnCounter = findStationByType(state, 'meja_kotor');
        if (returnCounter) returnCounter.dirtyPlateCount += 1;
        state.combo = 0;
        events.push({
          type: 'serve_rejected',
          playerId,
          reason: 'Pesanan tidak cocok — jadi piring kotor!',
        });
        return events;
      }

      const servedOrder = state.orders.splice(bestIdx, 1)[0]!;
      const recipe = state.recipes.find((r) => r.id === servedOrder.recipeId)!;
      const timeRatio = clamp(servedOrder.timeRemainingSec / servedOrder.durationSec, 0, 1);
      const timeBonus = Math.round(timeRatio * state.config.maxTimeBonus);
      const tip = Math.min(state.config.maxComboTip, state.combo * state.config.tipPerComboStep);
      const totalPoints = recipe.baseScore + timeBonus + tip;

      state.teamScore += totalPoints;
      state.combo += 1;
      state.ordersServed += 1;
      if (tip > state.bestTip) state.bestTip = tip;
      chef.completedSteps += 1;
      chef.heldItem = null;

      // Schedule dirty plate to return to meja_kotor after delay
      state.pendingPlateReturns.push({ remainingSec: state.config.plateReturnDelaySec });

      // Ensure kitchen always keeps moving if all tickets cleared
      if (state.orders.length === 0) {
        spawnOrder(state);
      }

      events.push({
        type: 'order_served',
        playerId,
        recipeId: recipe.id,
        points: totalPoints,
        tip,
      });
      return events;
    }

    default:
      return events;
  }
}

function resolveCircleVsSolidTiles(state: DapurState, chef: ChefEntity): void {
  const r = state.config.playerRadius;
  const minCol = Math.max(0, Math.floor(chef.x - r) - 1);
  const maxCol = Math.min(state.level.cols - 1, Math.floor(chef.x + r) + 1);
  const minRow = Math.max(0, Math.floor(chef.y - r) - 1);
  const maxRow = Math.min(state.level.rows - 1, Math.floor(chef.y + r) + 1);

  for (let row = minRow; row <= maxRow; row += 1) {
    for (let col = minCol; col <= maxCol; col += 1) {
      if (!state.stations.has(tileKey(col, row))) continue;

      const closestX = clamp(chef.x, col, col + 1);
      const closestY = clamp(chef.y, row, row + 1);
      const dx = chef.x - closestX;
      const dy = chef.y - closestY;
      const distSq = dx * dx + dy * dy;

      if (distSq < r * r) {
        const dist = Math.sqrt(distSq);
        if (dist > 1e-5) {
          const push = r - dist;
          chef.x += (dx / dist) * push;
          chef.y += (dy / dist) * push;
        } else {
          chef.y += r;
        }
      }
    }
  }

  chef.x = clamp(chef.x, r, state.level.cols - r);
  chef.y = clamp(chef.y, r, state.level.rows - r);
}

function tickCookware(
  cw: CookwareItem,
  onStove: boolean,
  col: number,
  row: number,
  dt: number,
  config: DapurRusuhConfig,
  events: DapurSimEvent[],
): void {
  if (cw.state === 'cleaning') {
    cw.cleanTimerSec = Math.max(0, cw.cleanTimerSec - dt);
    if (cw.cleanTimerSec <= 0) {
      cw.state = 'idle';
    }
    return;
  }

  if (!onStove) return;

  if (cw.state === 'cooking') {
    cw.cookTimerSec += dt;
    if (cw.cookTimerSec >= cw.cookDurationSec) {
      cw.cookTimerSec = cw.cookDurationSec;
      cw.state = 'ready';
      cw.burnTimerSec = 0;
      events.push({ type: 'cook_ready', col, row, dishId: cw.dishId ?? '' });
    }
  } else if (cw.state === 'ready' || cw.state === 'warning') {
    const prevState = cw.state;
    cw.burnTimerSec += dt;
    if (cw.burnTimerSec >= config.burnGraceSec) {
      cw.state = 'burnt';
      cw.dishId = null;
      events.push({ type: 'cook_burnt', col, row });
    } else if (
      prevState === 'ready' &&
      cw.burnTimerSec >= config.burnGraceSec - config.burnWarningSec
    ) {
      cw.state = 'warning';
      events.push({ type: 'burn_warning', col, row });
    }
  }
}

/**
 * Advances Dapur Rusuh by ONE deterministic fixed timestep (1/60s).
 */
export function stepDapurSimulation(state: DapurState, dt: number): DapurSimEvent[] {
  const events: DapurSimEvent[] = [];
  if (state.phase === 'finished') return events;

  state.tick += 1;
  const cfg = state.config;

  // 1. Countdown 3-2-1
  if (state.phase === 'countdown') {
    state.countdownRemainingSec = Math.max(0, state.countdownRemainingSec - dt);
    const currInt = Math.ceil(state.countdownRemainingSec);
    if (currInt > 0 && currInt < state.lastCountdownInteger) {
      state.lastCountdownInteger = currInt;
      events.push({ type: 'countdown_tick', secondsLeft: currInt });
    }
    if (state.countdownRemainingSec <= 0) {
      state.phase = 'playing';
      state.lastCountdownInteger = 0;
      events.push({ type: 'match_go' });
    }
    return events;
  }

  // 2. Playing phase
  state.elapsedSec += dt;
  state.timeRemainingSec = Math.max(0, state.timeRemainingSec - dt);

  // Move chefs & process Hold-B actions
  for (const chef of state.chefs) {
    const alpha = clamp(cfg.inputSmoothing * dt, 0, 1);
    chef.smoothX += (chef.rawInputX - chef.smoothX) * alpha;
    chef.smoothY += (chef.rawInputY - chef.smoothY) * alpha;

    const pushDecay = Math.exp(-cfg.softPushDamping * dt);
    chef.pushVx *= pushDecay;
    chef.pushVy *= pushDecay;

    chef.vx = chef.smoothX * cfg.moveSpeed;
    chef.vy = chef.smoothY * cfg.moveSpeed;

    chef.x += (chef.vx + chef.pushVx) * dt;
    chef.y += (chef.vy + chef.pushVy) * dt;
    resolveCircleVsSolidTiles(state, chef);

    // Tick cleaning timer even if chef is carrying a burnt-and-emptied cookware
    if (chef.heldItem?.kind === 'cookware') {
      tickCookware(chef.heldItem, false, Math.floor(chef.x), Math.floor(chef.y), dt, cfg, events);
    }
  }

  // Soft chef-vs-chef blocking (small push, zero damage)
  const minSep = cfg.playerRadius * 2;
  const minSepSq = minSep * minSep;
  for (let i = 0; i < state.chefs.length; i += 1) {
    const a = state.chefs[i]!;
    for (let j = i + 1; j < state.chefs.length; j += 1) {
      const b = state.chefs[j]!;
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const distSq = dx * dx + dy * dy;
      if (distSq >= minSepSq) continue;

      const dist = Math.sqrt(distSq) || 0.001;
      const nx = dx / dist;
      const ny = dy / dist;
      const overlap = minSep - dist;

      a.x -= nx * overlap * 0.5;
      a.y -= ny * overlap * 0.5;
      b.x += nx * overlap * 0.5;
      b.y += ny * overlap * 0.5;
      a.pushVx -= nx * cfg.softPushForce;
      a.pushVy -= ny * cfg.softPushForce;
      b.pushVx += nx * cfg.softPushForce;
      b.pushVy += ny * cfg.softPushForce;

      resolveCircleVsSolidTiles(state, a);
      resolveCircleVsSolidTiles(state, b);
    }
  }

  // Update targeted interaction tile for every chef
  updateAllInteractionTargets(state);

  // Process Hold-B work actions (chop on talenan, wash on wastafel)
  for (const chef of state.chefs) {
    if (!chef.actionHeld || chef.targetCol === null || chef.targetRow === null) continue;
    const st = state.stations.get(tileKey(chef.targetCol, chef.targetRow));
    if (!st) continue;

    if (
      st.type === 'talenan' &&
      st.item?.kind === 'ingredient' &&
      st.item.prep === 'raw' &&
      INGREDIENT_CATALOG[st.item.id].choppable
    ) {
      st.workProgress = Math.min(1, st.workProgress + dt / cfg.chopDurationSec);
      if (st.workProgress >= 1) {
        st.item.prep = 'chopped';
        st.workProgress = 0;
        chef.completedSteps += 1;
        events.push({ type: 'chop_complete', playerId: chef.playerId, col: st.col, row: st.row });
      }
    } else if (st.type === 'wastafel' && st.dirtyPlateCount > 0) {
      st.workProgress = Math.min(1, st.workProgress + dt / cfg.washDurationSec);
      if (st.workProgress >= 1) {
        st.dirtyPlateCount -= 1;
        st.workProgress = 0;
        const rack = findStationByType(state, 'rak_piring');
        if (rack) rack.cleanPlateCount += 1;
        chef.completedSteps += 1;
        events.push({ type: 'wash_complete', playerId: chef.playerId, col: st.col, row: st.row });
      }
    }
  }

  // Tick cooking & cleaning timers on all stations
  for (const st of state.stations.values()) {
    if (st.item?.kind === 'cookware') {
      tickCookware(st.item, st.type === 'kompor', st.col, st.row, dt, cfg, events);
    }
  }

  // Tick delayed dirty plate returns to meja_kotor
  for (let i = state.pendingPlateReturns.length - 1; i >= 0; i -= 1) {
    const ret = state.pendingPlateReturns[i]!;
    ret.remainingSec -= dt;
    if (ret.remainingSec <= 0) {
      state.pendingPlateReturns.splice(i, 1);
      const dirtyCounter = findStationByType(state, 'meja_kotor');
      if (dirtyCounter) dirtyCounter.dirtyPlateCount += 1;
    }
  }

  // Tick active orders & handle expiry
  for (let i = state.orders.length - 1; i >= 0; i -= 1) {
    const ord = state.orders[i]!;
    ord.timeRemainingSec -= dt;
    if (ord.timeRemainingSec <= 0) {
      state.orders.splice(i, 1);
      state.teamScore = Math.max(0, state.teamScore - cfg.expiredOrderPenalty);
      state.combo = 0;
      state.ordersMissed += 1;
      events.push({
        type: 'order_expired',
        recipeId: ord.recipeId,
        penalty: cfg.expiredOrderPenalty,
      });
    }
  }

  // Spawn new orders periodically
  state.orderSpawnTimerSec -= dt;
  if (state.orderSpawnTimerSec <= 0) {
    state.orderSpawnTimerSec = cfg.orderSpawnIntervalSec;
    spawnOrder(state);
  }
  if (state.orders.length === 0) {
    spawnOrder(state);
  }

  if (state.timeRemainingSec <= 0) {
    state.phase = 'finished';
    events.push({ type: 'match_finished' });
  }

  return events;
}

export function buildDapurSummary(state: DapurState): DapurMatchSummary {
  let mvp: ChefEntity | null = null;
  const stepsByPlayer: Record<string, number> = {};

  for (const chef of state.chefs) {
    stepsByPlayer[chef.playerId] = chef.completedSteps;
    if (
      !mvp ||
      chef.completedSteps > mvp.completedSteps ||
      (chef.completedSteps === mvp.completedSteps && chef.playerId < mvp.playerId)
    ) {
      mvp = chef;
    }
  }

  return {
    levelName: state.level.name,
    teamScore: state.teamScore,
    stars: computeStars(state.teamScore, state.level.starThresholds),
    starThresholds: state.level.starThresholds,
    ordersServed: state.ordersServed,
    ordersMissed: state.ordersMissed,
    bestTip: state.bestTip,
    mvpPlayerId: mvp?.playerId ?? null,
    mvpPlayerName: mvp?.name ?? null,
    mvpSteps: mvp?.completedSteps ?? 0,
    stepsByPlayer,
  };
}

export function computeDapurResults(state: DapurState): GameResult[] {
  // Cooperative mode: everyone shares the team score, ordered by completed steps so MVP sits #1
  const sorted = [...state.chefs].sort((a, b) => {
    if (b.completedSteps !== a.completedSteps) return b.completedSteps - a.completedSteps;
    return a.name.localeCompare(b.name);
  });

  return sorted.map((chef, idx) => ({
    playerId: chef.playerId,
    name: chef.name,
    avatar: chef.avatar,
    color: chef.color,
    score: state.teamScore,
    rank: idx + 1,
  }));
}

export function replayDapurMatch(
  players: PlayerPublic[],
  level: LevelDefinition,
  seed: number,
  config: Partial<DapurRusuhConfig>,
  inputLog: readonly LoggedDapurInput[],
  totalTicks: number,
): DapurState {
  const state = createDapurState(players, level, seed, config);
  let idx = 0;

  while (state.tick < totalTicks && state.phase !== 'finished') {
    while (idx < inputLog.length && inputLog[idx]!.tick <= state.tick) {
      const entry = inputLog[idx]!;
      if (entry.kind === 'stick') {
        setDapurStick(state, entry.playerId, entry.x ?? 0, entry.y ?? 0);
      } else if (entry.kind === 'a') {
        interactPrimaryPure(state, entry.playerId);
      } else if (entry.kind === 'b') {
        setDapurActionHold(state, entry.playerId, Boolean(entry.pressed));
      }
      idx += 1;
    }
    stepDapurSimulation(state, state.config.fixedDt);
  }

  return state;
}
