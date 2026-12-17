export const MIN_VERIFIED_FOCUS_SEC = 300;

/**
 * A focus session earns the Verified Focus badge only when the countdown
 * reaches 00:00 or at least 5 minutes (300s) of focus time elapsed.
 */
export function isVerifiedFocusSession(elapsedSec: number, reachedZero: boolean): boolean {
  if (reachedZero) return true;
  if (!Number.isFinite(elapsedSec)) return false;
  return elapsedSec >= MIN_VERIFIED_FOCUS_SEC;
}
