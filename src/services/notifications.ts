import { Platform } from 'react-native';
import * as SecureStore from 'expo-secure-store';
import { getDb } from '@/db/client';
import { listPaymentReminders } from '@/db/repositories/ordersRepo';
import { getSupabaseClient, isSupabaseConfigured } from '@/services/supabase';

const PREFS_KEY = 'rasmalak_notification_prefs_v1';
const LAST_LOW_STOCK_KEY = 'rasmalak_last_low_stock_alert_v1';

export interface NotificationPrefs {
  dueRemindersEnabled: boolean;
  lowStockAlertsEnabled: boolean;
  announcementsEnabled: boolean;
}

const DEFAULT_PREFS: NotificationPrefs = {
  dueRemindersEnabled: true,
  lowStockAlertsEnabled: true,
  announcementsEnabled: true,
};

interface ExpoNotificationsLike {
  setNotificationHandler: (handler: {
    handleNotification: () => Promise<{
      shouldShowAlert: boolean;
      shouldPlaySound: boolean;
      shouldSetBadge: boolean;
      shouldShowBanner?: boolean;
      shouldShowList?: boolean;
    }>;
  }) => void;
  getPermissionsAsync: () => Promise<{ status: string }>;
  requestPermissionsAsync: () => Promise<{ status: string }>;
  getExpoPushTokenAsync: () => Promise<{ data: string }>;
  scheduleNotificationAsync: (input: {
    identifier?: string;
    content: { title: string; body: string; data?: Record<string, unknown> };
    trigger: null | { type?: string; date?: Date; seconds?: number; repeats?: boolean };
  }) => Promise<string>;
  cancelScheduledNotificationAsync: (identifier: string) => Promise<void>;
  cancelAllScheduledNotificationsAsync: () => Promise<void>;
}

let cachedNotifications: ExpoNotificationsLike | null = null;
let handlerConfigured = false;

async function loadExpoNotifications(): Promise<ExpoNotificationsLike | null> {
  if (Platform.OS === 'web') return null;
  if (cachedNotifications) return cachedNotifications;
  try {
    // Dynamic import so the app compiles and runs safely before expo-notifications native binary is installed.
    const mod = await import('expo-notifications' as string);
    const lib = (mod?.default ?? mod) as ExpoNotificationsLike;
    if (!lib || typeof lib.scheduleNotificationAsync !== 'function') return null;
    if (!handlerConfigured && typeof lib.setNotificationHandler === 'function') {
      lib.setNotificationHandler({
        handleNotification: async () => ({
          shouldShowAlert: true,
          shouldPlaySound: true,
          shouldSetBadge: false,
          shouldShowBanner: true,
          shouldShowList: true,
        }),
      });
      handlerConfigured = true;
    }
    cachedNotifications = lib;
    return lib;
  } catch {
    return null;
  }
}

async function readStorage(key: string): Promise<string | null> {
  if (Platform.OS === 'web') {
    try {
      return typeof window !== 'undefined' ? window.localStorage.getItem(key) : null;
    } catch {
      return null;
    }
  }
  try {
    return await SecureStore.getItemAsync(key);
  } catch {
    return null;
  }
}

async function writeStorage(key: string, value: string): Promise<void> {
  if (Platform.OS === 'web') {
    try {
      if (typeof window !== 'undefined') window.localStorage.setItem(key, value);
    } catch {
      // ignore
    }
    return;
  }
  try {
    await SecureStore.setItemAsync(key, value);
  } catch {
    // ignore
  }
}

export async function getNotificationPrefs(): Promise<NotificationPrefs> {
  const raw = await readStorage(PREFS_KEY);
  if (!raw) return DEFAULT_PREFS;
  try {
    const parsed = JSON.parse(raw) as Partial<NotificationPrefs>;
    return {
      dueRemindersEnabled: parsed.dueRemindersEnabled ?? true,
      lowStockAlertsEnabled: parsed.lowStockAlertsEnabled ?? true,
      announcementsEnabled: parsed.announcementsEnabled ?? true,
    };
  } catch {
    return DEFAULT_PREFS;
  }
}

export async function saveNotificationPrefs(patch: Partial<NotificationPrefs>): Promise<NotificationPrefs> {
  const current = await getNotificationPrefs();
  const next: NotificationPrefs = { ...current, ...patch };
  await writeStorage(PREFS_KEY, JSON.stringify(next));
  return next;
}

export async function ensureNotificationPermission(): Promise<boolean> {
  const Notifications = await loadExpoNotifications();
  if (!Notifications) return false;
  try {
    const existing = await Notifications.getPermissionsAsync();
    if (existing.status === 'granted') return true;
    const requested = await Notifications.requestPermissionsAsync();
    return requested.status === 'granted';
  } catch {
    return false;
  }
}

/**
 * جدولة تنبيهات محلية أوفلاين لمواعيد سداد الطلبات الآجلة / العربون.
 */
export async function syncDuePaymentNotifications(): Promise<void> {
  const prefs = await getNotificationPrefs();
  const Notifications = await loadExpoNotifications();
  if (!Notifications) return;

  if (!prefs.dueRemindersEnabled) {
    return;
  }

  const granted = await ensureNotificationPermission();
  if (!granted) return;

  const reminders = await listPaymentReminders();
  const now = new Date();
  const todayStr = now.toISOString().slice(0, 10);

  for (const order of reminders.slice(0, 15)) {
    const dueStr = (order.paymentDueDate ?? '').slice(0, 10);
    if (!dueStr) continue;

    const identifier = `due_order_${order.id}`;
    try {
      await Notifications.cancelScheduledNotificationAsync(identifier);
    } catch {
      // ignore if not previously scheduled
    }

    const [y, m, d] = dueStr.split('-').map(Number);
    if (!y || !m || !d) continue;
    const target = new Date(y, m - 1, d, 10, 0, 0);
    if (dueStr < todayStr) continue;
    if (target.getTime() <= now.getTime()) continue;

    try {
      await Notifications.scheduleNotificationAsync({
        identifier,
        content: {
          title: 'تذكير سداد طلب آجل',
          body: `الطلب #${order.orderNumber} (${order.customerName}) متبقي عليه ${order.remainingAmount}`,
          data: { orderId: order.id, type: 'payment_due' },
        },
        trigger: { date: target },
      });
    } catch {
      // ignore scheduling error on unsupported platforms
    }
  }
}

/**
 * تنبيه محلي أوفلاين عند وصول أصناف لحد النفاد (مرة واحدة يومياً لمنع الإزعاج).
 */
export async function checkLowStockNotification(): Promise<void> {
  const prefs = await getNotificationPrefs();
  if (!prefs.lowStockAlertsEnabled) return;

  const Notifications = await loadExpoNotifications();
  if (!Notifications) return;

  const granted = await ensureNotificationPermission();
  if (!granted) return;

  const todayStr = new Date().toISOString().slice(0, 10);
  const lastAlert = await readStorage(LAST_LOW_STOCK_KEY);
  if (lastAlert === todayStr) return;

  const db = await getDb();
  const row = await db.getFirstAsync<{ cnt: number }>(
    "SELECT COUNT(*) AS cnt FROM products WHERE is_active = 1 AND item_type = 'product' AND stock_qty <= low_stock_threshold"
  );
  const count = row?.cnt ?? 0;
  if (count <= 0) return;

  try {
    await Notifications.scheduleNotificationAsync({
      content: {
        title: 'تنبيه مخزون منخفض',
        body: `يوجد ${count} صنف أوشك على النفاد في مخزونك. راجع قسم المخزون.`,
        data: { type: 'low_stock' },
      },
      trigger: null,
    });
    await writeStorage(LAST_LOW_STOCK_KEY, todayStr);
  } catch {
    // ignore
  }
}

/**
 * تسجيل معرّف الإشعارات عن بُعد (Push Token) في Supabase لإرسال إشعارات التحديثات والعروض للتجار.
 */
export async function registerRemotePushToken(): Promise<string | null> {
  const prefs = await getNotificationPrefs();
  if (!prefs.announcementsEnabled) return null;
  if (!isSupabaseConfigured()) return null;

  const Notifications = await loadExpoNotifications();
  if (!Notifications) return null;

  const granted = await ensureNotificationPermission();
  if (!granted) return null;

  const supabase = getSupabaseClient();
  if (!supabase) return null;

  try {
    const { data: userData } = await supabase.auth.getUser();
    const userId = userData.user?.id;
    if (!userId) return null;

    const tokenRes = await Notifications.getExpoPushTokenAsync();
    const token = tokenRes?.data;
    if (!token) return null;

    await supabase.from('merchant_push_tokens').upsert(
      {
        user_id: userId,
        expo_push_token: token,
        platform: Platform.OS,
        announcements_enabled: true,
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'expo_push_token' }
    );

    return token;
  } catch {
    return null;
  }
}
