import { Platform } from 'react-native';
import * as SecureStore from 'expo-secure-store';

export type AppLanguage = 'ar' | 'en';

const LANGUAGE_KEY = 'rasmalak_language_v1';

export async function getStoredLanguage(): Promise<AppLanguage> {
  if (Platform.OS === 'web') {
    try {
      const val = typeof window !== 'undefined' ? window.localStorage.getItem(LANGUAGE_KEY) : null;
      return val === 'en' ? 'en' : 'ar';
    } catch {
      return 'ar';
    }
  }
  try {
    const val = await SecureStore.getItemAsync(LANGUAGE_KEY);
    return val === 'en' ? 'en' : 'ar';
  } catch {
    return 'ar';
  }
}

export async function setStoredLanguage(lang: AppLanguage): Promise<void> {
  if (Platform.OS === 'web') {
    try {
      if (typeof window !== 'undefined') window.localStorage.setItem(LANGUAGE_KEY, lang);
    } catch {
      // ignore storage errors on web
    }
    return;
  }
  try {
    await SecureStore.setItemAsync(LANGUAGE_KEY, lang);
  } catch {
    // ignore storage errors
  }
}

export function tr(lang: AppLanguage, ar: string, en: string): string {
  return lang === 'en' ? en : ar;
}
