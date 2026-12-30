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
import type { StoreSettings } from '@/types/models';

interface AppContextValue {
  ready: boolean;
  error: string | null;
  settings: StoreSettings | null;
  subscription: SubscriptionStatus | null;
  themeMode: ThemeMode;
  isDark: boolean;
  colors: ThemeColors;
  refreshTick: number;
  triggerRefresh: () => void;
  saveSettings: (patch: UpdateStoreSettingsInput) => Promise<void>;
  toggleTheme: () => Promise<void>;
}

const AppContext = createContext<AppContextValue>({
  ready: false,
  error: null,
  settings: null,
  subscription: null,
  themeMode: 'light',
  isDark: false,
  colors: LIGHT_COLORS,
  refreshTick: 0,
  triggerRefresh: () => {},
  saveSettings: async () => {},
  toggleTheme: async () => {},
});

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [ready, setReady] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [settings, setSettings] = useState<StoreSettings | null>(null);
  const [refreshTick, setRefreshTick] = useState(0);

  const triggerRefresh = useCallback(() => {
    setRefreshTick((t) => t + 1);
  }, []);

  const bootstrap = useCallback(async () => {
    try {
      await getDb();
      let current = await getStoreSettings();
      const rcActive = await syncRevenueCatProStatus();
      if (rcActive !== null && rcActive !== current.isProSubscribed) {
        current = await updateStoreSettings({ isProSubscribed: rcActive });
      }
      setSettings(current);
      setReady(true);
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

  const themeMode: ThemeMode = settings?.themeMode ?? 'light';
  const isDark = themeMode === 'dark';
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
      refreshTick,
      triggerRefresh,
      saveSettings,
      toggleTheme,
    }),
    [
      ready,
      error,
      settings,
      subscription,
      themeMode,
      isDark,
      colors,
      refreshTick,
      triggerRefresh,
      saveSettings,
      toggleTheme,
    ]
  );

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp() {
  return useContext(AppContext);
}
