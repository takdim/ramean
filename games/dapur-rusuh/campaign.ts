import { ALL_LEVELS, type LevelDefinition } from './data';

const CAMPAIGN_STORAGE_KEY = 'ramean:dapurRusuhCampaign';
const SELECTED_LEVEL_STORAGE_KEY = 'ramean:dapurRusuhSelectedLevel';

export interface LevelProgressRecord {
  bestStars: number;
  bestScore: number;
}

export type DapurCampaignProgress = Record<string, LevelProgressRecord>;

let activeLevelId: string | null = null;
let activeChaosMode = false;

export function loadCampaignProgress(): DapurCampaignProgress {
  if (typeof window === 'undefined') return {};
  try {
    const raw = localStorage.getItem(CAMPAIGN_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== 'object') return {};
    const clean: DapurCampaignProgress = {};
    for (const [id, entry] of Object.entries(parsed as Record<string, unknown>)) {
      if (entry && typeof entry === 'object') {
        const rec = entry as Record<string, unknown>;
        const bestStars = typeof rec.bestStars === 'number' ? Math.max(0, Math.min(3, Math.floor(rec.bestStars))) : 0;
        const bestScore = typeof rec.bestScore === 'number' ? Math.max(0, Math.floor(rec.bestScore)) : 0;
        clean[id] = { bestStars, bestScore };
      }
    }
    return clean;
  } catch {
    return {};
  }
}

export function saveCampaignProgress(progress: DapurCampaignProgress): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(CAMPAIGN_STORAGE_KEY, JSON.stringify(progress));
  } catch {
    // Ignore storage quota errors
  }
}

/**
 * Pure campaign unlock check: Level 0 is always unlocked; level N unlocks once level N-1 earns >= 1 star.
 */
export function isLevelUnlocked(
  levelIndex: number,
  levels: readonly LevelDefinition[],
  progress: DapurCampaignProgress,
): boolean {
  if (levelIndex <= 0) return true;
  const prev = levels[levelIndex - 1];
  if (!prev) return true;
  return (progress[prev.id]?.bestStars ?? 0) >= 1;
}

/**
 * Pure progress updater returning updated progress + name of any newly unlocked next level.
 */
export function applyLevelResultPure(
  progress: DapurCampaignProgress,
  levels: readonly LevelDefinition[],
  levelId: string,
  stars: number,
  score: number,
): { nextProgress: DapurCampaignProgress; unlockedNextLevelName: string | null } {
  const prev = progress[levelId];
  const hadStarBefore = (prev?.bestStars ?? 0) >= 1;
  const clampedStars = Math.max(0, Math.min(3, Math.floor(stars)));
  const clampedScore = Math.max(0, Math.floor(score));

  const nextProgress: DapurCampaignProgress = {
    ...progress,
    [levelId]: {
      bestStars: Math.max(prev?.bestStars ?? 0, clampedStars),
      bestScore: Math.max(prev?.bestScore ?? 0, clampedScore),
    },
  };

  let unlockedNextLevelName: string | null = null;
  if (!hadStarBefore && clampedStars >= 1) {
    const idx = levels.findIndex((l) => l.id === levelId);
    const nextLevel = idx >= 0 ? levels[idx + 1] : undefined;
    if (nextLevel) {
      unlockedNextLevelName = nextLevel.name;
    }
  }

  return { nextProgress, unlockedNextLevelName };
}

export function recordCampaignResult(
  levelId: string,
  stars: number,
  score: number,
): { progress: DapurCampaignProgress; unlockedNextLevelName: string | null } {
  const current = loadCampaignProgress();
  const { nextProgress, unlockedNextLevelName } = applyLevelResultPure(
    current,
    ALL_LEVELS,
    levelId,
    stars,
    score,
  );
  saveCampaignProgress(nextProgress);
  return { progress: nextProgress, unlockedNextLevelName };
}

export function getSelectedDapurLevelId(): string {
  const progress = loadCampaignProgress();
  let candidate = activeLevelId;

  if (!candidate && typeof window !== 'undefined') {
    try {
      candidate = localStorage.getItem(SELECTED_LEVEL_STORAGE_KEY);
    } catch {
      candidate = null;
    }
  }

  if (candidate) {
    const idx = ALL_LEVELS.findIndex((l) => l.id === candidate);
    if (idx >= 0 && isLevelUnlocked(idx, ALL_LEVELS, progress)) {
      return candidate;
    }
  }

  return ALL_LEVELS[0]?.id ?? 'warung-kota';
}

export function setSelectedDapurLevelId(levelId: string): void {
  const progress = loadCampaignProgress();
  const idx = ALL_LEVELS.findIndex((l) => l.id === levelId);
  if (idx < 0 || !isLevelUnlocked(idx, ALL_LEVELS, progress)) return;

  activeLevelId = levelId;
  if (typeof window !== 'undefined') {
    try {
      localStorage.setItem(SELECTED_LEVEL_STORAGE_KEY, levelId);
    } catch {
      // Ignore storage errors
    }
  }
}

export function getDapurChaosMode(): boolean {
  return activeChaosMode;
}

export function setDapurChaosMode(enabled: boolean): void {
  activeChaosMode = Boolean(enabled);
}
