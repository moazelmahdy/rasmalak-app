import * as Linking from 'expo-linking';
import * as WebBrowser from 'expo-web-browser';
import { getStoreSettings, updateStoreSettings } from '@/db/repositories/settingsRepo';
import { getSupabaseClient } from '@/services/supabase';

WebBrowser.maybeCompleteAuthSession();

export interface AuthResult {
  success: boolean;
  email?: string;
  userId?: string;
  message: string;
}

const NOT_CONFIGURED_MSG =
  'خدمة الحسابات السحابية (Supabase) غير مربوطة بعد في هذه النسخة. تقدر تستخدم التطبيق أوفلاين بالكامل، وبعد إضافة مفاتيح Supabase في ملف البيئة هيشتغل التسجيل فوراً.';

async function persistMerchantAccount(userId: string, email: string | null): Promise<void> {
  const settings = await getStoreSettings();
  await updateStoreSettings({
    accountUserId: userId,
    accountEmail: email,
  });

  const supabase = getSupabaseClient();
  if (supabase) {
    try {
      await supabase.from('merchant_profiles').upsert(
        {
          user_id: userId,
          store_name: settings.storeName,
          trial_started_at: settings.trialStartedAt,
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'user_id' }
      );
      await syncCloudProStatus();
    } catch {
      // Non-fatal: local account linkage already saved.
    }
  }
}

export async function signInWithEmail(email: string, password: string): Promise<AuthResult> {
  const supabase = getSupabaseClient();
  if (!supabase) return { success: false, message: NOT_CONFIGURED_MSG };

  const cleanEmail = email.trim().toLowerCase();
  if (!cleanEmail || !password) {
    return { success: false, message: 'اكتب الإيميل وكلمة السر.' };
  }

  const { data, error } = await supabase.auth.signInWithPassword({
    email: cleanEmail,
    password,
  });
  if (error || !data.user) {
    return { success: false, message: error?.message || 'بيانات الدخول غير صحيحة.' };
  }

  await persistMerchantAccount(data.user.id, data.user.email ?? cleanEmail);
  return {
    success: true,
    userId: data.user.id,
    email: data.user.email ?? cleanEmail,
    message: 'تم تسجيل الدخول وربط حسابك بنجاح.',
  };
}

export async function signUpWithEmail(email: string, password: string): Promise<AuthResult> {
  const supabase = getSupabaseClient();
  if (!supabase) return { success: false, message: NOT_CONFIGURED_MSG };

  const cleanEmail = email.trim().toLowerCase();
  if (!cleanEmail || password.length < 6) {
    return { success: false, message: 'اكتب إيميل صحيح وكلمة سر لا تقل عن 6 حروف.' };
  }

  const { data, error } = await supabase.auth.signUp({
    email: cleanEmail,
    password,
  });
  if (error) {
    return { success: false, message: error.message || 'تعذر إنشاء الحساب.' };
  }

  if (data.user && data.session) {
    await persistMerchantAccount(data.user.id, data.user.email ?? cleanEmail);
    return {
      success: true,
      userId: data.user.id,
      email: data.user.email ?? cleanEmail,
      message: 'تم إنشاء الحساب وربطه بمتجرك بنجاح.',
    };
  }

  return {
    success: true,
    message: 'تم إنشاء الحساب! افحص إيميلك لتفعيل الحساب وبعدها سجّل دخول.',
  };
}

function extractTokensFromUrl(url: string): { accessToken?: string; refreshToken?: string; code?: string } {
  const parsed = Linking.parse(url);
  const queryCode = typeof parsed.queryParams?.code === 'string' ? parsed.queryParams.code : undefined;
  const hashIndex = url.indexOf('#');
  const fragment = hashIndex >= 0 ? url.slice(hashIndex + 1) : '';
  const hashParams = new URLSearchParams(fragment);

  return {
    code: queryCode,
    accessToken: hashParams.get('access_token') ?? undefined,
    refreshToken: hashParams.get('refresh_token') ?? undefined,
  };
}

export async function signInWithOAuth(provider: 'google' | 'apple'): Promise<AuthResult> {
  const supabase = getSupabaseClient();
  if (!supabase) return { success: false, message: NOT_CONFIGURED_MSG };

  const redirectTo = Linking.createURL('auth/callback', { scheme: 'rasmalak' });
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider,
    options: {
      redirectTo,
      skipBrowserRedirect: true,
    },
  });

  if (error || !data?.url) {
    return { success: false, message: error?.message || 'تعذر فتح صفحة تسجيل الدخول.' };
  }

  const result = await WebBrowser.openAuthSessionAsync(data.url, redirectTo);
  if (result.type !== 'success' || !result.url) {
    return { success: false, message: 'تم إلغاء تسجيل الدخول.' };
  }

  const tokens = extractTokensFromUrl(result.url);

  if (tokens.code) {
    const exchanged = await supabase.auth.exchangeCodeForSession(tokens.code);
    if (exchanged.error || !exchanged.data.user) {
      return { success: false, message: exchanged.error?.message || 'تعذر إكمال الجلسة.' };
    }
    await persistMerchantAccount(exchanged.data.user.id, exchanged.data.user.email ?? null);
    return {
      success: true,
      userId: exchanged.data.user.id,
      email: exchanged.data.user.email ?? undefined,
      message: 'تم تسجيل الدخول بنجاح.',
    };
  }

  if (tokens.accessToken && tokens.refreshToken) {
    const setRes = await supabase.auth.setSession({
      access_token: tokens.accessToken,
      refresh_token: tokens.refreshToken,
    });
    if (setRes.error || !setRes.data.user) {
      return { success: false, message: setRes.error?.message || 'تعذر حفظ الجلسة.' };
    }
    await persistMerchantAccount(setRes.data.user.id, setRes.data.user.email ?? null);
    return {
      success: true,
      userId: setRes.data.user.id,
      email: setRes.data.user.email ?? undefined,
      message: 'تم تسجيل الدخول بنجاح.',
    };
  }

  return { success: false, message: 'لم تصل بيانات الجلسة من مزود الدخول.' };
}

export async function signOutMerchant(): Promise<void> {
  const supabase = getSupabaseClient();
  if (supabase) {
    try {
      await supabase.auth.signOut();
    } catch {
      // ignore signOut network errors offline
    }
  }
  // Keep all local SQLite store data untouched; only clear account linkage.
  await updateStoreSettings({
    accountEmail: null,
    accountUserId: null,
  });
}

export async function syncCurrentSession(): Promise<{ userId: string | null; email: string | null }> {
  const supabase = getSupabaseClient();
  if (!supabase) {
    const settings = await getStoreSettings();
    return { userId: settings.accountUserId, email: settings.accountEmail };
  }

  try {
    const { data } = await supabase.auth.getSession();
    const user = data.session?.user ?? null;
    if (user) {
      await updateStoreSettings({
        accountUserId: user.id,
        accountEmail: user.email ?? null,
      });
      return { userId: user.id, email: user.email ?? null };
    }
    return { userId: null, email: null };
  } catch {
    const settings = await getStoreSettings();
    return { userId: settings.accountUserId, email: settings.accountEmail };
  }
}

export async function syncCloudProStatus(): Promise<{
  synced: boolean;
  isPro: boolean;
  proExpiresAt: string | null;
}> {
  const supabase = getSupabaseClient();
  if (!supabase) {
    const settings = await getStoreSettings();
    return { synced: false, isPro: settings.isProSubscribed, proExpiresAt: null };
  }

  try {
    const { data: sessionData } = await supabase.auth.getSession();
    const userId = sessionData.session?.user?.id;
    if (!userId) {
      const settings = await getStoreSettings();
      return { synced: false, isPro: settings.isProSubscribed, proExpiresAt: null };
    }

    const { data, error } = await supabase
      .from('merchant_profiles')
      .select('plan_tier, pro_expires_at')
      .eq('user_id', userId)
      .single();

    if (error || !data) {
      const settings = await getStoreSettings();
      return { synced: false, isPro: settings.isProSubscribed, proExpiresAt: null };
    }

    const expiresAt = typeof data.pro_expires_at === 'string' ? data.pro_expires_at : null;
    const isNotExpired = !expiresAt || new Date(expiresAt).getTime() > Date.now();
    const isPro = data.plan_tier === 'pro' && isNotExpired;

    await updateStoreSettings({ isProSubscribed: isPro });
    return { synced: true, isPro, proExpiresAt: expiresAt };
  } catch {
    const settings = await getStoreSettings();
    return { synced: false, isPro: settings.isProSubscribed, proExpiresAt: null };
  }
}

export async function updateMerchantPassword(newPassword: string): Promise<AuthResult> {
  const supabase = getSupabaseClient();
  if (!supabase) return { success: false, message: NOT_CONFIGURED_MSG };

  if (!newPassword || newPassword.length < 6) {
    return {
      success: false,
      message: 'كلمة السر الجديدة يجب أن لا تقل عن 6 حروف أو أرقام.',
    };
  }

  const { error } = await supabase.auth.updateUser({ password: newPassword });
  if (error) {
    return { success: false, message: error.message || 'تعذر تحديث كلمة السر.' };
  }

  return {
    success: true,
    message: 'تم تعديل كلمة السر بنجاح.',
  };
}

export async function sendPasswordResetEmail(email: string): Promise<AuthResult> {
  const supabase = getSupabaseClient();
  if (!supabase) return { success: false, message: NOT_CONFIGURED_MSG };

  const cleanEmail = email.trim().toLowerCase();
  if (!cleanEmail) {
    return { success: false, message: 'اكتب بريدك الإلكتروني أولاً.' };
  }

  const redirectTo = Linking.createURL('auth/callback', { scheme: 'rasmalak' });
  const { error } = await supabase.auth.resetPasswordForEmail(cleanEmail, { redirectTo });
  if (error) {
    return { success: false, message: error.message || 'تعذر إرسال رابط إعادة التعيين.' };
  }

  return {
    success: true,
    message: 'تم إرسال رابط إعادة تعيين كلمة السر إلى بريدك الإلكتروني.',
  };
}

export async function deleteMerchantAccount(): Promise<AuthResult> {
  const supabase = getSupabaseClient();
  if (!supabase) return { success: false, message: NOT_CONFIGURED_MSG };

  try {
    const { data: sessionData } = await supabase.auth.getSession();
    const userId = sessionData.session?.user?.id;
    if (!userId) {
      return { success: false, message: 'سجّل الدخول بحسابك أولاً لإتمام الحذف.' };
    }

    // Best-effort cleanup of cloud rows visible to the user
    try {
      await supabase.from('merchant_backups').delete().eq('user_id', userId);
      await supabase.from('merchant_push_tokens').delete().eq('user_id', userId);
    } catch {
      // ignore if tables are empty or not created yet
    }

    // Permanently delete the auth user via secure RPC (cascades to merchant_profiles)
    const { error } = await supabase.rpc('delete_my_account');
    if (error) {
      return {
        success: false,
        message:
          'تم مسح نسختك السحابية، لكن لإتمام حذف الحساب نهائياً تأكد من تشغيل دالة delete_my_account أو راسلنا على rasmalak.app@gmail.com.',
      };
    }

    await supabase.auth.signOut().catch(() => undefined);
    await updateStoreSettings({
      accountEmail: null,
      accountUserId: null,
      lastBackupAt: null,
    });

    return {
      success: true,
      message: 'تم حذف حسابك ونسختك السحابية نهائياً.',
    };
  } catch (err) {
    return {
      success: false,
      message: err instanceof Error ? err.message : 'تعذر حذف الحساب.',
    };
  }
}
