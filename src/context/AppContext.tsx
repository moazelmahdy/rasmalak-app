import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { getThemeColors, LIGHT_COLORS, type ThemeColors, type ThemeMode } from '@/config/theme';
import { getDb } from '@/db/client';
import {
  getStoreSettings,
  updateStoreSettings,
  type UpdateStoreSettingsInput,
} from '@/db/repositories/settingsRepo';
import {
  evaluateSubscriptionStatus,
  syncRevenueCatProStatus,
  type SubscriptionStatus,
} from '@/services/subscriptions';
import {
  checkLowStockNotification,
  registerRemotePushToken,
  syncDuePaymentNotifications,
} from '@/services/notifications';
import type { StoreSettings } from '@/types/models';
import { getStoredLanguage, setStoredLanguage, type AppLanguage } from '@/utils/i18n';

interface AppContextValue {
  ready: boolean;
  error: string | null;
  settings: StoreSettings | null;
  subscription: SubscriptionStatus | null;
  themeMode: ThemeMode;
  isDark: boolean;
  colors: ThemeColors;
  language: AppLanguage;
  isEnglish: boolean;
  refreshTick: number;
  triggerRefresh: () => void;
  saveSettings: (patch: UpdateStoreSettingsInput) => Promise<void>;
  toggleTheme: () => Promise<void>;
  setLanguage: (lang: AppLanguage) => Promise<void>;
}

const AppContext = createContext<AppContextValue>({
  ready: false,
  error: null,
  settings: null,
  subscription: null,
  themeMode: 'light',
  isDark: false,
  colors: LIGHT_COLORS,
  language: 'ar',
  isEnglish: false,
  refreshTick: 0,
  triggerRefresh: () => {},
  saveSettings: async () => {},
  toggleTheme: async () => {},
  setLanguage: async () => {},
});

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [ready, setReady] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [settings, setSettings] = useState<StoreSettings | null>(null);
  const [language, setLanguageState] = useState<AppLanguage>('ar');
  const [refreshTick, setRefreshTick] = useState(0);

  const triggerRefresh = useCallback(() => {
    setRefreshTick((t) => t + 1);
  }, []);

  const bootstrap = useCallback(async () => {
    try {
      await getDb();
      let [current, storedLang] = await Promise.all([getStoreSettings(), getStoredLanguage()]);
      const rcActive = await syncRevenueCatProStatus();
      if (rcActive !== null && rcActive !== current.isProSubscribed) {
        current = await updateStoreSettings({ isProSubscribed: rcActive });
      }
      setLanguageState(storedLang);
      setSettings(current);
      setReady(true);
      void Promise.all([
        syncDuePaymentNotifications(),
        checkLowStockNotification(),
        registerRemotePushToken(),
      ]).catch(() => {});
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذر تهيئة قاعدة البيانات المحلية.');
    }
  }, []);

  useEffect(() => {
    void bootstrap();
  }, [bootstrap]);

  const saveSettings = useCallback(async (patch: UpdateStoreSettingsInput) => {
    const updated = await updateStoreSettings(patch);
    setSettings(updated);
    setRefreshTick((t) => t + 1);
  }, []);

  const setLanguage = useCallback(async (lang: AppLanguage) => {
    setLanguageState(lang);
    await setStoredLanguage(lang);
  }, []);

  const themeMode: ThemeMode = settings?.themeMode ?? 'light';
  const isDark = themeMode === 'dark';
  const isEnglish = language === 'en';
  const colors = useMemo(() => getThemeColors(themeMode), [themeMode]);

  const toggleTheme = useCallback(async () => {
    const next: ThemeMode = (settings?.themeMode ?? 'light') === 'dark' ? 'light' : 'dark';
    if (settings) {
      setSettings({ ...settings, themeMode: next });
    }
    const updated = await updateStoreSettings({ themeMode: next });
    setSettings(updated);
  }, [settings]);

  const subscription = useMemo(
    () => (settings ? evaluateSubscriptionStatus(settings) : null),
    [settings]
  );

  const value = useMemo(
    () => ({
      ready,
      error,
      settings,
      subscription,
      themeMode,
      isDark,
      colors,
      language,
      isEnglish,
      refreshTick,
      triggerRefresh,
      saveSettings,
      toggleTheme,
      setLanguage,
    }),
    [
      ready,
      error,
      settings,
      subscription,
      themeMode,
      isDark,
      colors,
      language,
      isEnglish,
      refreshTick,
      triggerRefresh,
      saveSettings,
      toggleTheme,
      setLanguage,
    ]
  );

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp() {
  return useContext(AppContext);
}
