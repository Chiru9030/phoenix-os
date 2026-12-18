import { Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Notifications from 'expo-notifications';

export const MORNING_REMINDER_STORAGE_KEY = 'phoenix_morning_reminder_v1';

export interface MorningReminderPrefs {
  enabled: boolean;
  hour: number;
  minute: number;
  notificationId: string | null;
}

const DEFAULT_PREFS: MorningReminderPrefs = {
  enabled: false,
  hour: 8,
  minute: 0,
  notificationId: null,
};

let handlerInitialized = false;

export async function setupNotifications(): Promise<void> {
  if (!handlerInitialized) {
    Notifications.setNotificationHandler({
      handleNotification: async () => ({
        shouldShowBanner: true,
        shouldShowList: true,
        shouldPlaySound: true,
        shouldSetBadge: false,
      }),
    });
    handlerInitialized = true;
  }

  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync('phoenix-default', {
      name: 'Phoenix OS Alerts',
      importance: Notifications.AndroidImportance.HIGH,
      vibrationPattern: [0, 200, 100, 200],
      lightColor: '#F97316',
    }).catch(() => {});
  }
}

export async function ensureNotificationPermission(): Promise<boolean> {
  try {
    const existing = await Notifications.getPermissionsAsync();
    if (existing.granted) return true;
    const requested = await Notifications.requestPermissionsAsync();
    return Boolean(requested.granted);
  } catch {
    return false;
  }
}

export async function scheduleFocusEndNotification(
  questTitle: string,
  endTimestampMs: number,
): Promise<string | null> {
  if (endTimestampMs <= Date.now() + 2000) return null;
  const granted = await ensureNotificationPermission();
  if (!granted) return null;

  try {
    await setupNotifications();
    const id = await Notifications.scheduleNotificationAsync({
      content: {
        title: 'Focus Complete',
        body: `Claim your verified XP for "${questTitle}"`,
        sound: true,
        data: { kind: 'focus-complete' },
      },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.DATE,
        date: new Date(endTimestampMs),
        ...(Platform.OS === 'android' ? { channelId: 'phoenix-default' } : {}),
      },
    });
    return id;
  } catch {
    return null;
  }
}

export async function cancelScheduledNotification(id: string | null | undefined): Promise<void> {
  if (!id) return;
  try {
    await Notifications.cancelScheduledNotificationAsync(id);
  } catch {
    // Already fired or removed
  }
}

export async function loadMorningReminderPrefs(): Promise<MorningReminderPrefs> {
  try {
    const raw = await AsyncStorage.getItem(MORNING_REMINDER_STORAGE_KEY);
    if (!raw) return DEFAULT_PREFS;
    const parsed = JSON.parse(raw) as Partial<MorningReminderPrefs>;
    return {
      enabled: Boolean(parsed.enabled),
      hour: typeof parsed.hour === 'number' ? parsed.hour : 8,
      minute: typeof parsed.minute === 'number' ? parsed.minute : 0,
      notificationId: typeof parsed.notificationId === 'string' ? parsed.notificationId : null,
    };
  } catch {
    return DEFAULT_PREFS;
  }
}

export async function configureMorningReminder(
  enabled: boolean,
  hour: number,
  minute: number,
): Promise<{ prefs: MorningReminderPrefs; permissionDenied: boolean }> {
  const prev = await loadMorningReminderPrefs();
  await cancelScheduledNotification(prev.notificationId);

  // Clean up any stale scheduled morning notifications
  try {
    const scheduled = await Notifications.getAllScheduledNotificationsAsync();
    for (const req of scheduled) {
      if (req.content.data?.kind === 'morning-checkin') {
        await cancelScheduledNotification(req.identifier);
      }
    }
  } catch {
    // Ignore read error
  }

  if (!enabled) {
    const next: MorningReminderPrefs = {
      enabled: false,
      hour,
      minute,
      notificationId: null,
    };
    await AsyncStorage.setItem(MORNING_REMINDER_STORAGE_KEY, JSON.stringify(next)).catch(() => {});
    return { prefs: next, permissionDenied: false };
  }

  const granted = await ensureNotificationPermission();
  if (!granted) {
    const next: MorningReminderPrefs = {
      enabled: false,
      hour,
      minute,
      notificationId: null,
    };
    await AsyncStorage.setItem(MORNING_REMINDER_STORAGE_KEY, JSON.stringify(next)).catch(() => {});
    return { prefs: next, permissionDenied: true };
  }

  await setupNotifications();
  const notificationId = await Notifications.scheduleNotificationAsync({
    content: {
      title: 'Phoenix OS Check-in',
      body: "Your Phoenix OS board is ready. Lock in today's Main Quest.",
      sound: true,
      data: { kind: 'morning-checkin' },
    },
    trigger: {
      type: Notifications.SchedulableTriggerInputTypes.DAILY,
      hour,
      minute,
      ...(Platform.OS === 'android' ? { channelId: 'phoenix-default' } : {}),
    },
  });

  const next: MorningReminderPrefs = {
    enabled: true,
    hour,
    minute,
    notificationId,
  };
  await AsyncStorage.setItem(MORNING_REMINDER_STORAGE_KEY, JSON.stringify(next)).catch(() => {});
  return { prefs: next, permissionDenied: false };
}

export function formatReminderTime(hour: number, minute: number): string {
  const period = hour >= 12 ? 'PM' : 'AM';
  const h12 = hour % 12 === 0 ? 12 : hour % 12;
  return `${h12}:${String(minute).padStart(2, '0')} ${period}`;
}
