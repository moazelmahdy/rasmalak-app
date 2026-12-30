import { Platform } from 'react-native';
import { PLAN_CONFIG, type PlanLimits, type PlanTier } from '@/config/plans';
import type { StoreSettings } from '@/types/models';

export interface SubscriptionStatus {
  tier: PlanTier;
  isPro: boolean;
  isTrialActive: boolean;
  trialDaysRemaining: number;
  limits: PlanLimits;
}

/**
 * يحسب حالة الباقة الحالية (تجربة Pro لمدة 3 أيام / مجاني / Pro مدفوع).
 */
export function evaluateSubscriptionStatus(settings: StoreSettings): SubscriptionStatus {
  if (settings.isProSubscribed) {
    return {
      tier: 'pro',
      isPro: true,
      isTrialActive: false,
      trialDaysRemaining: 0,
      limits: PLAN_CONFIG.limits.pro,
    };
  }

  const trialStart = new Date(settings.trialStartedAt).getTime();
  const now = Date.now();
  const msPerDay = 24 * 60 * 60 * 1000;
  const elapsedDays = Number.isNaN(trialStart) ? PLAN_CONFIG.trialDays : (now - trialStart) / msPerDay;
  const remaining = Math.max(0, Math.ceil(PLAN_CONFIG.trialDays - elapsedDays));

  if (remaining > 0) {
    return {
      tier: 'trial',
      isPro: true,
      isTrialActive: true,
      trialDaysRemaining: remaining,
      limits: PLAN_CONFIG.limits.trial,
    };
  }

  return {
    tier: 'free',
    isPro: false,
    isTrialActive: false,
    trialDaysRemaining: 0,
    limits: PLAN_CONFIG.limits.free,
  };
}

/**
 * طبقة تكامل جاهزة مع RevenueCat لاشتراكات Google Play و App Store.
 * تعمل بأمان بدون كراش داخل Expo Go لحد ما يتم بناء Development Build وربط مفاتيح RevenueCat.
 */
interface RevenueCatModule {
  configure: (config: { apiKey: string }) => void;
  getCustomerInfo: () => Promise<{ entitlements: { active: Record<string, unknown> } }>;
  restorePurchases: () => Promise<{ entitlements: { active: Record<string, unknown> } }>;
}

let rcModule: RevenueCatModule | null = null;
let rcConfigured = false;

async function loadRevenueCat(): Promise<RevenueCatModule | null> {
  if (rcModule) return rcModule;
  if (Platform.OS === 'web') return null;

  try {
    // Dynamic import so Expo Go works smoothly without native RevenueCat binary.
    const mod = await import('react-native-purchases' as string);
    rcModule = (mod?.default ?? mod) as RevenueCatModule;
    return rcModule;
  } catch {
    return null;
  }
}

export async function initSubscriptions(): Promise<boolean> {
  const apiKey =
    Platform.OS === 'ios'
      ? PLAN_CONFIG.revenueCat.iosApiKey
      : Platform.OS === 'android'
        ? PLAN_CONFIG.revenueCat.androidApiKey
        : '';

  if (!apiKey) return false;

  const Purchases = await loadRevenueCat();
  if (!Purchases) return false;

  if (!rcConfigured) {
    Purchases.configure({ apiKey });
    rcConfigured = true;
  }
  return true;
}

export async function syncRevenueCatProStatus(): Promise<boolean | null> {
  const ready = await initSubscriptions();
  if (!ready || !rcModule) return null;

  try {
    const info = await rcModule.getCustomerInfo();
    return Boolean(info?.entitlements?.active?.[PLAN_CONFIG.revenueCat.entitlementId]);
  } catch {
    return null;
  }
}

export async function restoreProPurchases(): Promise<{ restored: boolean; message: string }> {
  const ready = await initSubscriptions();
  if (!ready || !rcModule) {
    return {
      restored: false,
      message: 'ربط المتجر (RevenueCat) غير مفعّل في نسخة التجربة الحالية.',
    };
  }

  try {
    const info = await rcModule.restorePurchases();
    const active = Boolean(info?.entitlements?.active?.[PLAN_CONFIG.revenueCat.entitlementId]);
    return {
      restored: active,
      message: active ? 'تم استعادة اشتراك Pro بنجاح.' : 'لا يوجد اشتراك Pro نشط على هذا الحساب.',
    };
  } catch {
    return {
      restored: false,
      message: 'تعذر التحقق من المشتريات الآن، حاول مرة أخرى.',
    };
  }
}
