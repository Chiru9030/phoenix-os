/**
 * Mobile Haptic Feedback Engine (disabled by default unless explicitly enabled in Settings).
 */
export type HapticTone = 'light' | 'medium' | 'heavy' | 'success' | 'levelup' | 'error';

export function triggerHaptic(tone: HapticTone = 'light', enabled = false): void {
  if (!enabled || typeof window === 'undefined' || !('vibrate' in navigator)) return;
  try {
    switch (tone) {
      case 'light':
        navigator.vibrate(10);
        break;
      case 'medium':
        navigator.vibrate(24);
        break;
      case 'heavy':
        navigator.vibrate(40);
        break;
      case 'success':
        navigator.vibrate([12, 24, 18]);
        break;
      case 'levelup':
        navigator.vibrate([24, 40, 32]);
        break;
      case 'error':
        navigator.vibrate([40, 32, 40]);
        break;
    }
  } catch {
    // Ignore unsupported browser environments silently
  }
}
