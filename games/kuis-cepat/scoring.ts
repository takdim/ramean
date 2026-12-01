export const BASE_CORRECT_POINTS = 500;
export const MAX_SPEED_BONUS = 500;

/**
 * Computes score for an answer: 0 if wrong, or 500..1000 scaling linearly
 * with how quickly the player answered within the question duration.
 */
export function calculateQuizPoints(
  isCorrect: boolean,
  elapsedMs: number,
  durationMs: number,
): number {
  if (!isCorrect || durationMs <= 0) return 0;
  const clampedElapsed = Math.max(0, Math.min(elapsedMs, durationMs));
  const speedRatio = 1 - clampedElapsed / durationMs;
  const speedBonus = Math.round(MAX_SPEED_BONUS * speedRatio);
  return BASE_CORRECT_POINTS + speedBonus;
}
