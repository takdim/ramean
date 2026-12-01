import {
  INGREDIENT_CATALOG,
  type CookwareKind,
  type IngredientId,
  type PrepState,
} from './config';
import warungKotaRaw from './levels/warung-kota.json';
import recipesRaw from './recipes.json';

export type StationType =
  | 'wall'
  | 'peti_bahan'
  | 'talenan'
  | 'kompor'
  | 'rak_piring'
  | 'meja_kotor'
  | 'wastafel'
  | 'meja_kosong'
  | 'loket_antar'
  | 'tempat_sampah';

export interface RecipeIngredientReq {
  id: IngredientId;
  prep: PrepState;
}

export interface RecipeDefinition {
  id: string;
  name: string;
  icon: string;
  cookware: 'none' | CookwareKind;
  cookTimeSec: number;
  baseScore: number;
  orderDurationSec: number;
  ingredients: RecipeIngredientReq[];
}

export interface LevelStationDef {
  col: number;
  row: number;
  type: StationType;
  ingredientId?: IngredientId;
  cookware?: CookwareKind;
}

export interface LevelDefinition {
  id: string;
  name: string;
  cols: number;
  rows: number;
  durationSec: number;
  totalPlates: number;
  starThresholds: [number, number, number];
  spawns: Array<{ col: number; row: number }>;
  stations: LevelStationDef[];
}

const VALID_STATION_TYPES = new Set<string>([
  'wall',
  'peti_bahan',
  'talenan',
  'kompor',
  'rak_piring',
  'meja_kotor',
  'wastafel',
  'meja_kosong',
  'loket_antar',
  'tempat_sampah',
]);

const VALID_INGREDIENTS = new Set<string>(Object.keys(INGREDIENT_CATALOG));
const VALID_PREPS = new Set<string>(['raw', 'chopped']);
const VALID_COOKWARE = new Set<string>(['none', 'pot', 'pan']);

/**
 * Validates recipes JSON at load time with readable error messages.
 */
export function validateRecipesData(raw: unknown): RecipeDefinition[] {
  if (!raw || typeof raw !== 'object') {
    throw new Error('Dapur Rusuh recipes JSON must be an object with a "recipes" array.');
  }
  const list = (raw as { recipes?: unknown }).recipes;
  if (!Array.isArray(list) || list.length === 0) {
    throw new Error('Dapur Rusuh recipes JSON must contain a non-empty "recipes" array.');
  }

  const seenIds = new Set<string>();
  return list.map((item, idx) => {
    if (!item || typeof item !== 'object') {
      throw new Error(`Recipe at index ${idx} must be an object.`);
    }
    const r = item as Record<string, unknown>;
    if (typeof r.id !== 'string' || !r.id.trim()) {
      throw new Error(`Recipe at index ${idx} is missing a valid string "id".`);
    }
    if (seenIds.has(r.id)) {
      throw new Error(`Duplicate recipe id "${r.id}".`);
    }
    seenIds.add(r.id);

    if (typeof r.name !== 'string' || !r.name.trim()) {
      throw new Error(`Recipe "${r.id}" is missing a valid "name".`);
    }
    if (typeof r.icon !== 'string' || !r.icon.trim()) {
      throw new Error(`Recipe "${r.id}" is missing a valid "icon".`);
    }
    if (typeof r.cookware !== 'string' || !VALID_COOKWARE.has(r.cookware)) {
      throw new Error(`Recipe "${r.id}" has invalid cookware "${String(r.cookware)}".`);
    }
    if (typeof r.cookTimeSec !== 'number' || r.cookTimeSec < 0) {
      throw new Error(`Recipe "${r.id}" must have a non-negative number "cookTimeSec".`);
    }
    if (typeof r.baseScore !== 'number' || r.baseScore <= 0) {
      throw new Error(`Recipe "${r.id}" must have a positive number "baseScore".`);
    }
    if (typeof r.orderDurationSec !== 'number' || r.orderDurationSec <= 5) {
      throw new Error(`Recipe "${r.id}" must have "orderDurationSec" > 5.`);
    }
    if (!Array.isArray(r.ingredients) || r.ingredients.length === 0) {
      throw new Error(`Recipe "${r.id}" must define at least one ingredient.`);
    }

    const ingredients: RecipeIngredientReq[] = r.ingredients.map((ing, iIdx) => {
      if (!ing || typeof ing !== 'object') {
        throw new Error(`Recipe "${r.id}" ingredient #${iIdx} must be an object.`);
      }
      const ingObj = ing as Record<string, unknown>;
      if (typeof ingObj.id !== 'string' || !VALID_INGREDIENTS.has(ingObj.id)) {
        throw new Error(
          `Recipe "${r.id}" ingredient #${iIdx} has unknown ingredient id "${String(ingObj.id)}".`,
        );
      }
      if (typeof ingObj.prep !== 'string' || !VALID_PREPS.has(ingObj.prep)) {
        throw new Error(
          `Recipe "${r.id}" ingredient #${iIdx} has invalid prep "${String(ingObj.prep)}".`,
        );
      }
      return {
        id: ingObj.id as IngredientId,
        prep: ingObj.prep as PrepState,
      };
    });

    return {
      id: r.id,
      name: r.name,
      icon: r.icon,
      cookware: r.cookware as 'none' | CookwareKind,
      cookTimeSec: r.cookTimeSec,
      baseScore: r.baseScore,
      orderDurationSec: r.orderDurationSec,
      ingredients,
    };
  });
}

/**
 * Validates level JSON at load time with readable error messages.
 */
export function validateLevelData(raw: unknown): LevelDefinition {
  if (!raw || typeof raw !== 'object') {
    throw new Error('Dapur Rusuh level JSON must be an object.');
  }
  const obj = raw as Record<string, unknown>;
  if (typeof obj.id !== 'string' || !obj.id.trim()) {
    throw new Error('Level JSON is missing a valid string "id".');
  }
  if (typeof obj.name !== 'string' || !obj.name.trim()) {
    throw new Error(`Level "${obj.id}" is missing a valid string "name".`);
  }
  if (typeof obj.cols !== 'number' || obj.cols < 6 || typeof obj.rows !== 'number' || obj.rows < 5) {
    throw new Error(`Level "${obj.id}" must have cols >= 6 and rows >= 5.`);
  }
  if (typeof obj.durationSec !== 'number' || obj.durationSec < 30) {
    throw new Error(`Level "${obj.id}" must have durationSec >= 30.`);
  }
  if (typeof obj.totalPlates !== 'number' || obj.totalPlates < 1) {
    throw new Error(`Level "${obj.id}" must have totalPlates >= 1.`);
  }
  if (
    !Array.isArray(obj.starThresholds) ||
    obj.starThresholds.length !== 3 ||
    !obj.starThresholds.every((n) => typeof n === 'number' && n > 0) ||
    !(
      (obj.starThresholds[0] as number) < (obj.starThresholds[1] as number) &&
      (obj.starThresholds[1] as number) < (obj.starThresholds[2] as number)
    )
  ) {
    throw new Error(
      `Level "${obj.id}" must define 3 ascending positive "starThresholds" (e.g. [250, 500, 850]).`,
    );
  }
  if (!Array.isArray(obj.spawns) || obj.spawns.length < 4) {
    throw new Error(`Level "${obj.id}" must define at least 4 player spawn positions.`);
  }
  if (!Array.isArray(obj.stations) || obj.stations.length === 0) {
    throw new Error(`Level "${obj.id}" must define stations.`);
  }

  const occupied = new Set<string>();
  const stations: LevelStationDef[] = obj.stations.map((st, idx) => {
    if (!st || typeof st !== 'object') {
      throw new Error(`Level "${obj.id}" station #${idx} must be an object.`);
    }
    const s = st as Record<string, unknown>;
    if (
      typeof s.col !== 'number' ||
      typeof s.row !== 'number' ||
      s.col < 0 ||
      s.col >= (obj.cols as number) ||
      s.row < 0 ||
      s.row >= (obj.rows as number)
    ) {
      throw new Error(`Level "${obj.id}" station #${idx} coordinates are out of bounds.`);
    }
    const key = `${s.col},${s.row}`;
    if (occupied.has(key)) {
      throw new Error(`Level "${obj.id}" has duplicate station at (${s.col}, ${s.row}).`);
    }
    occupied.add(key);

    if (typeof s.type !== 'string' || !VALID_STATION_TYPES.has(s.type)) {
      throw new Error(`Level "${obj.id}" station #${idx} has unknown type "${String(s.type)}".`);
    }
    if (s.type === 'peti_bahan') {
      if (typeof s.ingredientId !== 'string' || !VALID_INGREDIENTS.has(s.ingredientId)) {
        throw new Error(
          `Level "${obj.id}" peti_bahan at (${s.col},${s.row}) needs a valid "ingredientId".`,
        );
      }
    }
    if (s.type === 'kompor') {
      if (s.cookware !== 'pot' && s.cookware !== 'pan') {
        throw new Error(
          `Level "${obj.id}" kompor at (${s.col},${s.row}) needs cookware "pot" or "pan".`,
        );
      }
    }

    return {
      col: s.col,
      row: s.row,
      type: s.type as StationType,
      ingredientId: s.ingredientId as IngredientId | undefined,
      cookware: s.cookware as CookwareKind | undefined,
    };
  });

  // Verify spawns aren't placed inside solid station tiles
  const spawns = obj.spawns.map((sp, idx) => {
    if (!sp || typeof sp !== 'object') {
      throw new Error(`Level "${obj.id}" spawn #${idx} must be an object.`);
    }
    const p = sp as Record<string, unknown>;
    if (typeof p.col !== 'number' || typeof p.row !== 'number') {
      throw new Error(`Level "${obj.id}" spawn #${idx} needs numeric col & row.`);
    }
    const tileKey = `${Math.floor(p.col)},${Math.floor(p.row)}`;
    if (occupied.has(tileKey)) {
      throw new Error(`Level "${obj.id}" spawn #${idx} overlaps solid station at (${tileKey}).`);
    }
    return { col: p.col, row: p.row };
  });

  return {
    id: obj.id,
    name: obj.name,
    cols: obj.cols,
    rows: obj.rows,
    durationSec: obj.durationSec,
    totalPlates: obj.totalPlates,
    starThresholds: obj.starThresholds as [number, number, number],
    spawns,
    stations,
  };
}

/**
 * Pure, order-independent multiset recipe matcher.
 */
export function matchRecipeExact(
  recipes: readonly RecipeDefinition[],
  ingredients: readonly RecipeIngredientReq[],
  cookware: 'none' | CookwareKind,
): RecipeDefinition | null {
  const keyOf = (list: readonly RecipeIngredientReq[]) =>
    list
      .map((i) => `${i.id}:${i.prep}`)
      .sort()
      .join('|');

  const targetKey = keyOf(ingredients);
  for (const recipe of recipes) {
    if (recipe.cookware !== cookware) continue;
    if (recipe.ingredients.length !== ingredients.length) continue;
    if (keyOf(recipe.ingredients) === targetKey) {
      return recipe;
    }
  }
  return null;
}

/**
 * Checks whether adding `candidate` to `existing` stays a valid subset of at least
 * one recipe using `cookware` (prevents dumping unrelated garbage into a pot/plate).
 */
export function canAddIngredientToContainer(
  recipes: readonly RecipeDefinition[],
  existing: readonly RecipeIngredientReq[],
  candidate: RecipeIngredientReq,
  cookware: 'none' | CookwareKind,
): boolean {
  const combined = [...existing, candidate];
  const counts = new Map<string, number>();
  for (const item of combined) {
    const k = `${item.id}:${item.prep}`;
    counts.set(k, (counts.get(k) ?? 0) + 1);
  }

  for (const recipe of recipes) {
    if (recipe.cookware !== cookware) continue;
    const reqCounts = new Map<string, number>();
    for (const req of recipe.ingredients) {
      const k = `${req.id}:${req.prep}`;
      reqCounts.set(k, (reqCounts.get(k) ?? 0) + 1);
    }

    let fits = true;
    for (const [k, qty] of counts.entries()) {
      if ((reqCounts.get(k) ?? 0) < qty) {
        fits = false;
        break;
      }
    }
    if (fits) return true;
  }

  return false;
}

// Validate built-in recipes & discover all level JSONs (adding a level = adding a JSON file!)
export const RECIPES: readonly RecipeDefinition[] = validateRecipesData(recipesRaw);

const discoveredLevels =
  typeof import.meta.glob === 'function'
    ? import.meta.glob<{ default?: unknown }>('./levels/*.json', { eager: true })
    : {};

const levelMap = new Map<string, LevelDefinition>();
const defaultLevel = validateLevelData(warungKotaRaw);
levelMap.set(defaultLevel.id, defaultLevel);

for (const mod of Object.values(discoveredLevels)) {
  const parsed = validateLevelData(mod.default ?? mod);
  levelMap.set(parsed.id, parsed);
}

export const ALL_LEVELS: readonly LevelDefinition[] = Array.from(levelMap.values());

export function getLevelDefinition(levelId?: string): LevelDefinition {
  if (levelId && levelMap.has(levelId)) {
    return levelMap.get(levelId)!;
  }
  return defaultLevel;
}
