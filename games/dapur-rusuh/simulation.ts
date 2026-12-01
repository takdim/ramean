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
  getRecipesForLevel,
  matchRecipeExact,
  type ConveyorDir,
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
  conveyorDir?: ConveyorDir;
  item: HeldItem | null;
  workProgress: number; // [0, 1] for chopping / washing
  cleanPlateCount: number; // used by rak_piring
  dirtyPlateCount: number; // used by meja_kotor & wastafel
}

export interface MovingCounterTileState {
  baseCol: number;
  baseRow: number;
  item: HeldItem | null;
}

export interface MovingCounterState {
  axis: 'x' | 'y';
  minOffset: number;
  maxOffset: number;
  periodSec: number;
  phaseSec: number;
  offset: number;
  tiles: MovingCounterTileState[];
}

export interface CatHazardState {
  x: number;
  y: number;
  facingX: number;
  speedTilesPerSec: number;
  phase: 'stalking' | 'fleeing';
  targetKey: string | null;
  exitX: number;
  exitY: number;
  stolenItem: HeldItem | null;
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
  chopAudioTimerSec: number;

  heldItem: HeldItem | null;
  targetCol: number | null;
  targetRow: number | null;
  targetMovingIndex: number | null;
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
  | { type: 'chop_tick'; col: number; row: number }
  | { type: 'chop_complete'; playerId: string; col: number; row: number }
  | { type: 'wash_complete'; playerId: string; col: number; row: number }
  | { type: 'plate_clink'; col: number; row: number }
  | { type: 'cook_ready'; col: number; row: number; dishId: string }
  | { type: 'burn_warning'; col: number; row: number }
  | { type: 'cook_burnt'; col: number; row: number }
  | { type: 'order_arrived'; recipeId: string }
  | { type: 'order_served'; playerId: string; recipeId: string; points: number; tip: number }
  | { type: 'serve_rejected'; playerId: string; reason: string }
  | { type: 'order_expired'; recipeId: string; penalty: number }
  | { type: 'cat_spawned' }
  | { type: 'cat_stole'; itemLabel: string; col: number; row: number }
  | { type: 'blackout_start'; durationSec: number }
  | { type: 'blackout_end' }
  | { type: 'match_finished' };

export interface DapurMatchSummary {
  levelId: string;
  levelName: string;
  chaosMode: boolean;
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
  unlockedNextLevelName?: string | null;
}

export interface DapurState {
  seed: number;
  tick: number;
  config: DapurRusuhConfig;
  level: LevelDefinition;
  recipes: readonly RecipeDefinition[];
  rng: SeededRng;
  chaosMode: boolean;
  phase: DapurPhase;
  countdownRemainingSec: number;
  lastCountdownInteger: number;
  timeRemainingSec: number;
  elapsedSec: number;

  stations: Map<string, StationEntity>;
  movingCounter: MovingCounterState | null;
  conveyorTimerSec: number;
  conveyorAnimPhase: number;
  cat: CatHazardState | null;
  catSpawnTimerSec: number;
  blackoutRemainingSec: number;
  blackoutCooldownSec: number;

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

export function getMovingTileCoords(
  mc: MovingCounterState,
  index: number,
): { x: number; y: number } {
  const tile = mc.tiles[index]!;
  return {
    x: tile.baseCol + (mc.axis === 'x' ? mc.offset : 0),
    y: tile.baseRow + (mc.axis === 'y' ? mc.offset : 0),
  };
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

export function isCookwareHeatedStation(type: StationType, cookware: CookwareKind): boolean {
  if (type === 'kompor') {
    return cookware === 'pot' || cookware === 'pan' || cookware === 'simmer_pot';
  }
  if (type === 'panggangan') {
    return cookware === 'grill';
  }
  return false;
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

  const cookwareLabels: Record<CookwareKind, { icon: string; name: string }> = {
    pot: { icon: '🍲', name: 'Panci' },
    pan: { icon: '🍳', name: 'Wajan' },
    grill: { icon: '🔥', name: 'Panggangan' },
    simmer_pot: { icon: '🥘', name: 'Panci Kuah' },
    bowl: { icon: '🥗', name: 'Mangkuk' },
  };
  const info = cookwareLabels[item.cookware];
  if (item.state === 'burnt') return { icon: '🔥', label: `${info.name} Gosong!` };
  if (item.state === 'cleaning') return { icon: '🧼', label: `${info.name} Dibersihkan` };
  if (item.dishId && (item.state === 'ready' || item.state === 'warning')) {
    const rec = recipes.find((r) => r.id === item.dishId);
    return { icon: rec?.icon ?? info.icon, label: `${info.name} ${rec?.name ?? ''}`.trim() };
  }
  return { icon: info.icon, label: info.name };
}

export function computeStars(score: number, thresholds: [number, number, number]): number {
  if (score >= thresholds[2]) return 3;
  if (score >= thresholds[1]) return 2;
  if (score >= thresholds[0]) return 1;
  return 0;
}

function spawnOrder(state: DapurState, emitEvent = false, events?: DapurSimEvent[]): void {
  if (state.orders.length >= state.config.maxActiveOrders || state.recipes.length === 0) return;
  const recipe = state.recipes[state.rng.int(0, state.recipes.length - 1)]!;
  state.orders.push({
    id: state.nextOrderId++,
    recipeId: recipe.id,
    timeRemainingSec: recipe.orderDurationSec,
    durationSec: recipe.orderDurationSec,
  });
  if (emitEvent && events) {
    events.push({ type: 'order_arrived', recipeId: recipe.id });
  }
}

export function createDapurState(
  players: PlayerPublic[],
  level: LevelDefinition,
  seed: number,
  configOverrides: Partial<DapurRusuhConfig> = {},
  recipesOverride?: readonly RecipeDefinition[],
  options: { chaosMode?: boolean } = {},
): DapurState {
  const config: DapurRusuhConfig = {
    ...DAPUR_RUSUH_CONFIG,
    levelDurationSec: level.durationSec,
    ...configOverrides,
  };
  const rng = createSeededRng(seed);
  const chaosMode = Boolean(options.chaosMode);
  const freqMult = chaosMode ? config.chaosHazardMultiplier : 1;
  const recipes = recipesOverride ?? getRecipesForLevel(level, RECIPES);

  const stations = new Map<string, StationEntity>();
  let firstPlateRack: StationEntity | null = null;

  for (const st of level.stations) {
    let initialItem: HeldItem | null = null;
    if (st.type === 'kompor' && st.cookware) {
      initialItem = createCookwareItem(st.cookware);
    } else if (st.type === 'panggangan') {
      initialItem = createCookwareItem('grill');
    } else if (st.type === 'meja_kosong' && st.cookware) {
      initialItem = createCookwareItem(st.cookware);
    }

    const entity: StationEntity = {
      col: st.col,
      row: st.row,
      type: st.type,
      ingredientId: st.ingredientId,
      conveyorDir: st.conveyorDir,
      item: initialItem,
      workProgress: 0,
      cleanPlateCount: 0,
      dirtyPlateCount: 0,
    };
    if (st.type === 'rak_piring' && !firstPlateRack) {
      firstPlateRack = entity;
    }
    stations.set(tileKey(st.col, st.row), entity);
  }

  // Instantiate conveyor belt tiles from per-level hazards JSON
  const cbDef = level.hazards?.conveyorBelt;
  if (cbDef?.enabled) {
    for (const tile of cbDef.tiles) {
      stations.set(tileKey(tile.col, tile.row), {
        col: tile.col,
        row: tile.row,
        type: 'conveyor',
        conveyorDir: tile.dir,
        item: null,
        workProgress: 0,
        cleanPlateCount: 0,
        dirtyPlateCount: 0,
      });
    }
  }

  if (firstPlateRack) {
    firstPlateRack.cleanPlateCount = level.totalPlates;
  }

  // Instantiate moving counter from per-level hazards JSON
  const mcDef = level.hazards?.movingCounter;
  const movingCounter: MovingCounterState | null = mcDef?.enabled
    ? {
        axis: mcDef.axis,
        minOffset: mcDef.minOffset,
        maxOffset: mcDef.maxOffset,
        periodSec: mcDef.periodSec,
        phaseSec: 0,
        offset: mcDef.minOffset,
        tiles: mcDef.tiles.map((t) => ({ baseCol: t.col, baseRow: t.row, item: null })),
      }
    : null;

  const klDef = level.hazards?.kucingLewat;
  const catSpawnTimerSec = klDef?.enabled ? (klDef.intervalSec * 0.7) / freqMult : Infinity;

  const mlDef = level.hazards?.matiLampu;
  const blackoutCooldownSec = mlDef?.enabled ? (mlDef.intervalSec * 0.75) / freqMult : Infinity;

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
      chopAudioTimerSec: 0,
      heldItem: null,
      targetCol: null,
      targetRow: null,
      targetMovingIndex: null,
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
    chaosMode,
    phase: config.countdownSec > 0 ? 'countdown' : 'playing',
    countdownRemainingSec: config.countdownSec,
    lastCountdownInteger: Math.ceil(config.countdownSec),
    timeRemainingSec: config.levelDurationSec,
    elapsedSec: 0,
    stations,
    movingCounter,
    conveyorTimerSec: 0,
    conveyorAnimPhase: 0,
    cat: null,
    catSpawnTimerSec,
    blackoutRemainingSec: 0,
    blackoutCooldownSec,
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
 * Pure helper selecting the nearest interactable static station tile in front of `chef`.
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

export function findMovingCounterTarget(
  state: DapurState,
  chef: ChefEntity,
): number | null {
  const mc = state.movingCounter;
  if (!mc) return null;

  let bestIdx: number | null = null;
  let bestScore = Infinity;
  for (let i = 0; i < mc.tiles.length; i += 1) {
    const pos = getMovingTileCoords(mc, i);
    const cx = pos.x + 0.5;
    const cy = pos.y + 0.5;
    const dx = cx - chef.x;
    const dy = cy - chef.y;
    const dist = Math.hypot(dx, dy);
    if (dist > 1.38) continue;

    const dot = (dx * chef.facingX + dy * chef.facingY) / (dist || 1);
    if (dot < 0.25) continue;

    const score = dist - dot * 0.4;
    if (score < bestScore) {
      bestScore = score;
      bestIdx = i;
    }
  }
  return bestIdx;
}

function updateAllInteractionTargets(state: DapurState): void {
  for (const chef of state.chefs) {
    const movingIdx = findMovingCounterTarget(state, chef);
    const station = findInteractionTarget(state, chef);

    if (movingIdx !== null && state.movingCounter) {
      const mPos = getMovingTileCoords(state.movingCounter, movingIdx);
      const mDist = Math.hypot(mPos.x + 0.5 - chef.x, mPos.y + 0.5 - chef.y);
      const sDist = station
        ? Math.hypot(station.col + 0.5 - chef.x, station.row + 0.5 - chef.y)
        : Infinity;
      if (mDist <= sDist) {
        chef.targetMovingIndex = movingIdx;
        chef.targetCol = null;
        chef.targetRow = null;
        continue;
      }
    }

    chef.targetMovingIndex = null;
    chef.targetCol = station ? station.col : null;
    chef.targetRow = station ? station.row : null;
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
    cw.dishId = matched.id;
    cw.cookDurationSec = matched.cookTimeSec;
    cw.cookTimerSec = 0;
    cw.burnTimerSec = 0;
    // Cold assembly containers (like Gado-gado bowl with cookTimeSec === 0) are immediately ready!
    cw.state = matched.cookTimeSec <= 0 ? 'ready' : 'cooking';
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
 * Shared pick / place / combine handler for counter-like surfaces
 * (`meja_kosong`, `conveyor`, and `movingCounter` tiles).
 */
function interactWithCounterSlot(
  state: DapurState,
  chef: ChefEntity,
  slot: { item: HeldItem | null },
  col: number,
  row: number,
  events: DapurSimEvent[],
): void {
  const held = chef.heldItem;
  const onCounter = slot.item;
  const playerId = chef.playerId;

  if (!held && onCounter) {
    chef.heldItem = onCounter;
    slot.item = null;
    events.push({
      type: 'item_picked',
      playerId,
      label: formatHeldItemLabel(onCounter, state.recipes).label,
    });
  } else if (held && !onCounter) {
    slot.item = held;
    chef.heldItem = null;
    events.push({ type: 'item_placed', playerId });
  } else if (held && onCounter) {
    if (held.kind === 'ingredient' && onCounter.kind === 'plate') {
      if (tryCombineIngredientOntoPlate(state.recipes, onCounter, held)) {
        chef.heldItem = null;
        events.push({ type: 'item_placed', playerId });
        if (onCounter.dishId) events.push({ type: 'plate_clink', col, row });
      }
    } else if (held.kind === 'plate' && onCounter.kind === 'ingredient') {
      if (tryCombineIngredientOntoPlate(state.recipes, held, onCounter)) {
        slot.item = null;
        events.push({
          type: 'item_picked',
          playerId,
          label: formatHeldItemLabel(held, state.recipes).label,
        });
        if (held.dishId) events.push({ type: 'plate_clink', col, row });
      }
    } else if (held.kind === 'cookware' && onCounter.kind === 'plate') {
      if (tryPlateFromCookware(held, onCounter)) {
        chef.completedSteps += 1;
        events.push({ type: 'item_placed', playerId });
        events.push({ type: 'plate_clink', col, row });
      }
    } else if (held.kind === 'plate' && onCounter.kind === 'cookware') {
      if (tryPlateFromCookware(onCounter, held)) {
        chef.completedSteps += 1;
        events.push({
          type: 'item_picked',
          playerId,
          label: formatHeldItemLabel(held, state.recipes).label,
        });
        events.push({ type: 'plate_clink', col, row });
      }
    } else if (held.kind === 'ingredient' && onCounter.kind === 'cookware') {
      if (tryAddIngredientToCookware(state.recipes, onCounter, held)) {
        chef.heldItem = null;
        events.push({ type: 'item_placed', playerId });
        if (onCounter.state === 'ready' && onCounter.dishId) {
          events.push({ type: 'cook_ready', col, row, dishId: onCounter.dishId });
        }
      }
    }
  }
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

  // Check moving counter target first if chef is directly targeting it
  const movingIdx = findMovingCounterTarget(state, chef);
  const targetStation = findInteractionTarget(state, chef);

  if (movingIdx !== null && state.movingCounter) {
    const mPos = getMovingTileCoords(state.movingCounter, movingIdx);
    const mDist = Math.hypot(mPos.x + 0.5 - chef.x, mPos.y + 0.5 - chef.y);
    const sDist = targetStation
      ? Math.hypot(targetStation.col + 0.5 - chef.x, targetStation.row + 0.5 - chef.y)
      : Infinity;
    if (mDist <= sDist) {
      interactWithCounterSlot(
        state,
        chef,
        state.movingCounter.tiles[movingIdx]!,
        mPos.x,
        mPos.y,
        events,
      );
      return events;
    }
  }

  // 1. Check direct teammate handover if chef is holding an item and facing an empty-handed teammate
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
          if (held.dishId) {
            events.push({ type: 'plate_clink', col: targetStation.col, row: targetStation.row });
          }
        }
      } else if (held.kind === 'cookware') {
        if (tryAddIngredientToCookware(state.recipes, held, fresh)) {
          events.push({
            type: 'item_picked',
            playerId,
            label: formatHeldItemLabel(held, state.recipes).label,
          });
          if (held.state === 'ready' && held.dishId) {
            events.push({
              type: 'cook_ready',
              col: targetStation.col,
              row: targetStation.row,
              dishId: held.dishId,
            });
          }
        }
      }
      return events;
    }

    case 'rak_piring': {
      if (!held && targetStation.cleanPlateCount > 0) {
        targetStation.cleanPlateCount -= 1;
        chef.heldItem = createCleanPlate();
        events.push({ type: 'item_picked', playerId, label: 'Piring Bersih' });
        events.push({ type: 'plate_clink', col: targetStation.col, row: targetStation.row });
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
        events.push({ type: 'plate_clink', col: targetStation.col, row: targetStation.row });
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
      } else if (
        held &&
        held.kind === 'cookware' &&
        targetStation.item?.kind === 'ingredient'
      ) {
        if (tryAddIngredientToCookware(state.recipes, held, targetStation.item)) {
          targetStation.item = null;
          targetStation.workProgress = 0;
          events.push({
            type: 'item_picked',
            playerId,
            label: formatHeldItemLabel(held, state.recipes).label,
          });
          if (held.state === 'ready' && held.dishId) {
            events.push({
              type: 'cook_ready',
              col: targetStation.col,
              row: targetStation.row,
              dishId: held.dishId,
            });
          }
        }
      }
      return events;
    }

    case 'kompor':
    case 'panggangan': {
      const stationItem = targetStation.item;

      // Place compatible cookware onto empty stove / grill
      if (
        !stationItem &&
        held &&
        held.kind === 'cookware' &&
        isCookwareHeatedStation(targetStation.type, held.cookware)
      ) {
        targetStation.item = held;
        chef.heldItem = null;
        events.push({ type: 'item_placed', playerId });
        return events;
      }

      if (stationItem && stationItem.kind === 'cookware') {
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

        if (held.kind === 'ingredient') {
          if (tryAddIngredientToCookware(state.recipes, stationItem, held)) {
            chef.heldItem = null;
            events.push({ type: 'item_placed', playerId });
          }
          return events;
        }

        if (held.kind === 'plate') {
          if (tryPlateFromCookware(stationItem, held)) {
            chef.completedSteps += 1;
            events.push({
              type: 'item_picked',
              playerId,
              label: formatHeldItemLabel(held, state.recipes).label,
            });
            events.push({ type: 'plate_clink', col: targetStation.col, row: targetStation.row });
          }
          return events;
        }
      }
      return events;
    }

    case 'meja_kosong':
    case 'conveyor': {
      interactWithCounterSlot(
        state,
        chef,
        targetStation,
        targetStation.col,
        targetStation.row,
        events,
      );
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

      if (!held.dishId) {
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

      state.pendingPlateReturns.push({ remainingSec: state.config.plateReturnDelaySec });

      if (state.orders.length === 0) {
        spawnOrder(state, true, events);
      }

      events.push({ type: 'plate_clink', col: targetStation.col, row: targetStation.row });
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

function resolveCircleVsRect(
  chef: ChefEntity,
  r: number,
  rx: number,
  ry: number,
  rw: number,
  rh: number,
): void {
  const closestX = clamp(chef.x, rx, rx + rw);
  const closestY = clamp(chef.y, ry, ry + rh);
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
      // Push perpendicular out of center
      const cx = rx + rw * 0.5;
      chef.x += chef.x < cx ? -r : r;
    }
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
      resolveCircleVsRect(chef, r, col, row, 1, 1);
    }
  }

  // Also resolve against sliding moving counter tiles
  if (state.movingCounter) {
    for (let i = 0; i < state.movingCounter.tiles.length; i += 1) {
      const pos = getMovingTileCoords(state.movingCounter, i);
      resolveCircleVsRect(chef, r, pos.x, pos.y, 1, 1);
    }
  }

  chef.x = clamp(chef.x, r, state.level.cols - r);
  chef.y = clamp(chef.y, r, state.level.rows - r);
}

function tickCookware(
  cw: CookwareItem,
  isHeated: boolean,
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

  // Cold assembly containers (bowl) never heat or burn
  if (!isHeated || cw.cookware === 'bowl') return;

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

function stepMovingCounterHazard(state: DapurState, dt: number, freqMult: number): void {
  const mc = state.movingCounter;
  if (!mc) return;
  const effectivePeriod = Math.max(1.5, mc.periodSec / freqMult);
  mc.phaseSec = (mc.phaseSec + dt) % effectivePeriod;
  const u = 0.5 - 0.5 * Math.cos((2 * Math.PI * mc.phaseSec) / effectivePeriod);
  mc.offset = mc.minOffset + (mc.maxOffset - mc.minOffset) * u;
}

function dirDelta(dir: ConveyorDir): { dc: number; dr: number } {
  switch (dir) {
    case 'right':
      return { dc: 1, dr: 0 };
    case 'left':
      return { dc: -1, dr: 0 };
    case 'down':
      return { dc: 0, dr: 1 };
    case 'up':
      return { dc: 0, dr: -1 };
  }
}

function stepConveyorHazard(state: DapurState, dt: number, freqMult: number): void {
  const cbDef = state.level.hazards?.conveyorBelt;
  if (!cbDef?.enabled) return;

  const speed = cbDef.speedTilesPerSec * freqMult;
  state.conveyorAnimPhase = (state.conveyorAnimPhase + dt * speed) % 1;
  state.conveyorTimerSec += dt * speed;
  if (state.conveyorTimerSec < 1) return;
  state.conveyorTimerSec -= 1;

  // Move items from downstream to upstream so chains glide cleanly without overwriting
  const beltStations: StationEntity[] = [];
  for (const st of state.stations.values()) {
    if (st.type === 'conveyor' && st.conveyorDir) {
      beltStations.push(st);
    }
  }

  // Sort downstream first based on primary direction
  beltStations.sort((a, b) => {
    const dir = a.conveyorDir ?? 'right';
    if (dir === 'right') return b.col - a.col;
    if (dir === 'left') return a.col - b.col;
    if (dir === 'down') return b.row - a.row;
    return a.row - b.row;
  });

  for (const st of beltStations) {
    if (!st.item || !st.conveyorDir) continue;
    const { dc, dr } = dirDelta(st.conveyorDir);
    const next = state.stations.get(tileKey(st.col + dc, st.row + dr));
    if (next && next.type === 'conveyor' && next.item === null) {
      next.item = st.item;
      st.item = null;
    }
  }
}

function findUnattendedStealableTarget(state: DapurState): StationEntity | null {
  let best: StationEntity | null = null;
  let bestDistToChef = -1;

  for (const st of state.stations.values()) {
    if (st.type !== 'meja_kosong' && st.type !== 'conveyor') continue;
    if (!st.item) continue;
    // Never permanently steal cookware (pot/pan/grill/simmer_pot/bowl)
    if (st.item.kind === 'cookware') continue;

    // Measure nearest chef distance (prefer truly unattended items!)
    let minChefDist = Infinity;
    for (const chef of state.chefs) {
      const d = Math.hypot(st.col + 0.5 - chef.x, st.row + 0.5 - chef.y);
      if (d < minChefDist) minChefDist = d;
    }
    if (minChefDist > bestDistToChef) {
      bestDistToChef = minChefDist;
      best = st;
    }
  }
  return best;
}

function stepKucingLewatHazard(
  state: DapurState,
  dt: number,
  freqMult: number,
  events: DapurSimEvent[],
): void {
  const klDef = state.level.hazards?.kucingLewat;
  if (!klDef?.enabled) return;

  if (!state.cat) {
    state.catSpawnTimerSec -= dt;
    if (state.catSpawnTimerSec <= 0) {
      state.catSpawnTimerSec = klDef.intervalSec / freqMult;
      const fromLeft = state.rng.next() < 0.5;
      const laneY = state.rng.next() < 0.5 ? 2.5 : Math.max(2.5, state.level.rows - 2.5);
      const startX = fromLeft ? -0.6 : state.level.cols + 0.6;
      const exitX = fromLeft ? state.level.cols + 0.9 : -0.9;
      const target = findUnattendedStealableTarget(state);

      state.cat = {
        x: startX,
        y: laneY,
        facingX: fromLeft ? 1 : -1,
        speedTilesPerSec: klDef.speedTilesPerSec * (state.chaosMode ? 1.18 : 1),
        phase: target ? 'stalking' : 'fleeing',
        targetKey: target ? tileKey(target.col, target.row) : null,
        exitX,
        exitY: laneY,
        stolenItem: null,
      };
      events.push({ type: 'cat_spawned' });
    }
    return;
  }

  const cat = state.cat;
  if (cat.phase === 'stalking') {
    // Re-check if target still has a stealable item; else look for another unattended item
    let targetSt = cat.targetKey ? state.stations.get(cat.targetKey) ?? null : null;
    if (!targetSt || !targetSt.item || targetSt.item.kind === 'cookware') {
      targetSt = findUnattendedStealableTarget(state);
      cat.targetKey = targetSt ? tileKey(targetSt.col, targetSt.row) : null;
    }

    if (!targetSt) {
      cat.phase = 'fleeing';
      return;
    }

    const tx = targetSt.col + 0.5;
    const ty = targetSt.row + 0.5;
    const dx = tx - cat.x;
    const dy = ty - cat.y;
    const dist = Math.hypot(dx, dy);

    if (dist <= 0.72) {
      // Steal the unattended item!
      const stolen = targetSt.item!;
      targetSt.item = null;
      cat.stolenItem = stolen;
      // Preserve total plate count if cat swipes a plate
      if (stolen.kind === 'plate') {
        state.pendingPlateReturns.push({ remainingSec: state.config.plateReturnDelaySec });
      }
      const label = formatHeldItemLabel(stolen, state.recipes).label;
      events.push({ type: 'cat_stole', itemLabel: label, col: targetSt.col, row: targetSt.row });
      cat.phase = 'fleeing';
      cat.exitX = cat.x < state.level.cols * 0.5 ? -0.9 : state.level.cols + 0.9;
      cat.exitY = cat.y;
      return;
    }

    const step = Math.min(dist, cat.speedTilesPerSec * dt);
    cat.x += (dx / dist) * step;
    cat.y += (dy / dist) * step;
    if (Math.abs(dx) > 0.05) cat.facingX = dx > 0 ? 1 : -1;
    return;
  }

  // Fleeing off map!
  const dx = cat.exitX - cat.x;
  const dy = cat.exitY - cat.y;
  const dist = Math.hypot(dx, dy);
  const fleeSpeed = cat.speedTilesPerSec * (cat.stolenItem ? 1.5 : 1.15);
  if (dist <= 0.25) {
    state.cat = null;
    return;
  }
  const step = Math.min(dist, fleeSpeed * dt);
  cat.x += (dx / dist) * step;
  cat.y += (dy / dist) * step;
  if (Math.abs(dx) > 0.05) cat.facingX = dx > 0 ? 1 : -1;
}

function stepMatiLampuHazard(
  state: DapurState,
  dt: number,
  freqMult: number,
  events: DapurSimEvent[],
): void {
  const mlDef = state.level.hazards?.matiLampu;
  if (!mlDef?.enabled) return;

  if (state.blackoutRemainingSec > 0) {
    state.blackoutRemainingSec = Math.max(0, state.blackoutRemainingSec - dt);
    if (state.blackoutRemainingSec <= 0) {
      state.blackoutCooldownSec = mlDef.intervalSec / freqMult;
      events.push({ type: 'blackout_end' });
    }
    return;
  }

  state.blackoutCooldownSec -= dt;
  if (state.blackoutCooldownSec <= 0) {
    state.blackoutRemainingSec = mlDef.durationSec;
    events.push({ type: 'blackout_start', durationSec: mlDef.durationSec });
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
  const freqMult = state.chaosMode ? cfg.chaosHazardMultiplier : 1;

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

  // Tick Mati Lampu hazard first so station-pause takes effect cleanly on this tick
  stepMatiLampuHazard(state, dt, freqMult, events);
  const stationsPaused = state.blackoutRemainingSec > 0;

  // Tick Moving Counter & Conveyor Belt (paused during Mati Lampu)
  if (!stationsPaused) {
    stepMovingCounterHazard(state, dt, freqMult);
    stepConveyorHazard(state, dt, freqMult);
  }

  // Tick Kucing Lewat hazard (alley cat loves sneaking around even in the dark!)
  stepKucingLewatHazard(state, dt, freqMult, events);

  // Move chefs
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

    if (chef.heldItem?.kind === 'cookware' && !stationsPaused) {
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

  // Process Hold-B work actions & cooking timers (paused during Mati Lampu!)
  if (!stationsPaused) {
    for (const chef of state.chefs) {
      chef.chopAudioTimerSec = Math.max(0, chef.chopAudioTimerSec - dt);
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
        if (chef.chopAudioTimerSec <= 0) {
          chef.chopAudioTimerSec = 0.28;
          events.push({ type: 'chop_tick', col: st.col, row: st.row });
        }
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
          events.push({ type: 'plate_clink', col: st.col, row: st.row });
        }
      }
    }

    // Tick cooking & cleaning timers on all static stations
    for (const st of state.stations.values()) {
      if (st.item?.kind === 'cookware') {
        const heated = isCookwareHeatedStation(st.type, st.item.cookware);
        tickCookware(st.item, heated, st.col, st.row, dt, cfg, events);
      }
    }

    // Tick cleaning timers on moving counter items if any cookware sits there
    if (state.movingCounter) {
      for (let i = 0; i < state.movingCounter.tiles.length; i += 1) {
        const tile = state.movingCounter.tiles[i]!;
        if (tile.item?.kind === 'cookware') {
          const pos = getMovingTileCoords(state.movingCounter, i);
          tickCookware(tile.item, false, Math.round(pos.x), Math.round(pos.y), dt, cfg, events);
        }
      }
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
    spawnOrder(state, true, events);
  }
  if (state.orders.length === 0) {
    spawnOrder(state, true, events);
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
    levelId: state.level.id,
    levelName: state.level.name,
    chaosMode: state.chaosMode,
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
  options: { chaosMode?: boolean } = {},
): DapurState {
  const state = createDapurState(players, level, seed, config, undefined, options);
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
