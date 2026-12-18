import AsyncStorage from '@react-native-async-storage/async-storage';

export const FOCUS_STORAGE_KEY = 'phoenix_mobile_active_focus_v1';
export const MIN_VERIFIED_FOCUS_SEC = 300; // 5 minutes matches web & server threshold

export interface PersistedFocusState {
  questId: string;
  title: string;
  durationSec: number;
  endTimestamp: number | null; // Epoch ms while actively counting down
  pausedRemainingSec: number; // Remaining seconds when idle or paused
  isRunning: boolean;
  notificationId: string | null;
}

export function isVerifiedFocusSession(elapsedSec: number, reachedZero: boolean): boolean {
  if (reachedZero) return true;
  return elapsedSec >= MIN_VERIFIED_FOCUS_SEC;
}

export function computeFocusElapsedSec(state: PersistedFocusState, nowMs = Date.now()): {
  remainingSec: number;
  elapsedSec: number;
  reachedZero: boolean;
} {
  let remainingSec = state.pausedRemainingSec;
  if (state.isRunning && state.endTimestamp !== null) {
    remainingSec = Math.max(0, Math.ceil((state.endTimestamp - nowMs) / 1000));
  }
  const elapsedSec = Math.max(0, state.durationSec - remainingSec);
  const reachedZero = remainingSec <= 0 && (state.isRunning || state.pausedRemainingSec <= 0);
  return { remainingSec, elapsedSec, reachedZero };
}

export function formatCountdown(totalSec: number): string {
  const clamped = Math.max(0, Math.floor(totalSec));
  const mins = Math.floor(clamped / 60);
  const secs = clamped % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export async function loadFocusState(): Promise<PersistedFocusState | null> {
  try {
    const raw = await AsyncStorage.getItem(FOCUS_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<PersistedFocusState>;
    if (
      typeof parsed.questId !== 'string' ||
      typeof parsed.title !== 'string' ||
      typeof parsed.durationSec !== 'number'
    ) {
      return null;
    }
    return {
      questId: parsed.questId,
      title: parsed.title,
      durationSec: parsed.durationSec,
      endTimestamp: typeof parsed.endTimestamp === 'number' ? parsed.endTimestamp : null,
      pausedRemainingSec:
        typeof parsed.pausedRemainingSec === 'number' ? parsed.pausedRemainingSec : parsed.durationSec,
      isRunning: Boolean(parsed.isRunning),
      notificationId: typeof parsed.notificationId === 'string' ? parsed.notificationId : null,
    };
  } catch {
    return null;
  }
}

export async function saveFocusState(state: PersistedFocusState | null): Promise<void> {
  try {
    if (!state) {
      await AsyncStorage.removeItem(FOCUS_STORAGE_KEY);
    } else {
      await AsyncStorage.setItem(FOCUS_STORAGE_KEY, JSON.stringify(state));
    }
  } catch {
    // Ignore storage quota / background race errors
  }
}
