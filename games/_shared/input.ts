export interface NormalizedStick {
  active: boolean;
  inputX: number;
  inputY: number;
  facingX: number;
  facingY: number;
}

/**
 * Applies circular deadzone and clamps joystick input to unit magnitude.
 */
export function normalizeStickInput(
  rawX: number,
  rawY: number,
  deadzone = 0.12,
): NormalizedStick {
  const mag = Math.hypot(rawX, rawY);
  if (!Number.isFinite(mag) || mag < deadzone) {
    return {
      active: false,
      inputX: 0,
      inputY: 0,
      facingX: 0,
      facingY: 0,
    };
  }

  const clampedMag = Math.min(1, mag);
  const nx = rawX / mag;
  const ny = rawY / mag;
  return {
    active: true,
    inputX: nx * clampedMag,
    inputY: ny * clampedMag,
    facingX: nx,
    facingY: ny,
  };
}
