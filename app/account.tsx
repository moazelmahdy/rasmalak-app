import React, { useState } from 'react';
import {
  Alert,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import {
  Cloud,
  CloudDownload,
  CloudUpload,
  FileJson,
  LogOut,
  RefreshCw,
  ShieldCheck,
  UserCheck,
} from 'lucide-react-native';
import { CARD_ELEVATION, RADIUS, SPACING } from '@/config/theme';
import { useApp } from '@/context/AppContext';
import {
  signInWithEmail,
  signInWithOAuth,
  signOutMerchant,
  signUpWithEmail,
  syncCloudProStatus,
} from '@/services/authService';
import {
  restoreCloudBackup,
  shareLocalBackupJson,
  uploadCloudBackup,
} from '@/services/backupService';
import { isSupabaseConfigured } from '@/services/supabase';
import { formatDateTime } from '@/utils/format';

export default function AccountScreen() {
  const { settings, subscription, colors, saveSettings, triggerRefresh } = useApp();
  const configured = isSupabaseConfigured();

  const [mode, setMode] = useState<'signin' | 'signup'>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);

  const isSignedIn = Boolean(settings?.accountEmail || settings?.accountUserId);

  const handleEmailAuth = async () => {
    setBusy(true);
    try {
      const res =
        mode === 'signin'
          ? await signInWithEmail(email, password)
          : await signUpWithEmail(email, password);
      if (res.success && res.userId) {
        await saveSettings({ accountUserId: res.userId, accountEmail: res.email ?? email.trim() });
        setPassword('');
      }
      Alert.alert(res.success ? 'تمام' : 'تنبيه', res.message);
    } catch (err) {
      Alert.alert('خطأ', err instanceof Error ? err.message : 'تعذر إتمام العملية.');
    } finally {
      setBusy(false);
    }
  };

  const handleOAuth = async (provider: 'google' | 'apple') => {
    setBusy(true);
    try {
      const res = await signInWithOAuth(provider);
      if (res.success && res.userId) {
        await saveSettings({ accountUserId: res.userId, accountEmail: res.email ?? null });
      }
      Alert.alert(res.success ? 'تم تسجيل الدخول' : 'تنبيه', res.message);
    } catch (err) {
      Alert.alert('خطأ', err instanceof Error ? err.message : 'تعذر تسجيل الدخول.');
    } finally {
      setBusy(false);
    }
  };

  const handleCloudUpload = async () => {
    if (!subscription?.limits.cloudBackup) {
      Alert.alert(
        'ميزة Pro',
        'النسخ الاحتياطي السحابي التلقائي متاح في باقة Pro أو خلال فترة التجربة المجانية. تقدر تصدّر نسخة محلية (JSON) مجاناً من الأسفل.'
      );
      return;
    }
    setBusy(true);
    try {
      const { backupAt } = await uploadCloudBackup();
      await saveSettings({ lastBackupAt: backupAt });
      Alert.alert('تم الحفظ', 'تم رفع نسخة احتياطية كاملة من بيانات متجرك على السحابة بنجاح.');
    } catch (err) {
      Alert.alert('تنبيه', err instanceof Error ? err.message : 'تعذر رفع النسخة الاحتياطية.');
    } finally {
      setBusy(false);
    }
  };

  const handleCloudRestore = () => {
    Alert.alert(
      'استرجاع النسخة السحابية',
      'سيتم استبدال البيانات الحالية على الجهاز بآخر نسخة محفوظة على حسابك السحابي. متأكد؟',
      [
        { text: 'إلغاء', style: 'cancel' },
        {
          text: 'استرجاع الآن',
          onPress: async () => {
            setBusy(true);
            try {
              const { backupAt } = await restoreCloudBackup();
              await saveSettings({ lastBackupAt: backupAt });
              triggerRefresh();
              Alert.alert('تم الاسترجاع', 'رجّعنا كل بيانات متجرك بنجاح.');
            } catch (err) {
              Alert.alert('تنبيه', err instanceof Error ? err.message : 'تعذر الاسترجاع.');
            } finally {
              setBusy(false);
            }
          },
        },
      ]
    );
  };

  const handleSignOut = () => {
    Alert.alert(
      'تسجيل الخروج',
      'بيانات متجرك هتفضل محفوظة بأمان على جهازك أوفلاين، بس هنفصل ربط الحساب مؤقتاً.',
      [
        { text: 'إلغاء', style: 'cancel' },
        {
          text: 'خروج',
          style: 'destructive',
          onPress: async () => {
            await signOutMerchant();
            await saveSettings({ accountEmail: null, accountUserId: null });
          },
        },
      ]
    );
  };

  const handleLocalExport = async () => {
    setBusy(true);
    try {
      await shareLocalBackupJson();
    } catch (err) {
      Alert.alert('خطأ', err instanceof Error ? err.message : 'تعذر تصدير الملف.');
    } finally {
      setBusy(false);
    }
  };

  const cardStyle = [
    styles.card,
    CARD_ELEVATION,
    { backgroundColor: colors.surface, borderColor: colors.border, shadowColor: colors.shadowColor },
  ];
  const inputStyle = [
    styles.input,
    { backgroundColor: colors.surfaceAlt, borderColor: colors.borderStrong, color: colors.text },
  ];

  return (
    <KeyboardAvoidingView
      style={{ flex: 1, backgroundColor: colors.bg }}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
    >
      <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
        <View
          style={[
            styles.infoBanner,
            { backgroundColor: colors.primarySoft, borderColor: colors.primaryLight },
          ]}
        >
          <ShieldCheck size={20} color={colors.primary} />
          <Text style={[styles.infoText, { color: colors.text }]}>
            التطبيق شغال أوفلاين 100% بدون ما يجبرك تسجّل دخول. ربط حسابك اختياري لحفظ نسخة احتياطية سحابية ونقل اشتراك Pro لو غيّرت موبايلك.
          </Text>
        </View>

        {!configured ? (
          <View style={[styles.configNotice, { backgroundColor: colors.warningBg }]}>
            <Cloud size={17} color={colors.warning} />
            <Text style={[styles.configNoticeText, { color: colors.warning }]}>
              مفاتيح Supabase غير مضافة بعد في ملف البيئة. تقدر تحفظ نسخة احتياطية محلية (JSON) دلوقتي، وبعد ربط المفاتيح هيشتغل الدخول بجوجل وآبل والإيميل فوراً.
            </Text>
          </View>
        ) : null}

        {isSignedIn ? (
          <View style={cardStyle}>
            <View style={styles.signedHeader}>
              <View style={[styles.avatarCircle, { backgroundColor: colors.primarySoft }]}>
                <UserCheck size={22} color={colors.primary} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={[styles.signedTitle, { color: colors.text }]}>الحساب مربوط بنجاح</Text>
                <Text style={[styles.signedEmail, { color: colors.textSecondary }]}>
                  {settings?.accountEmail || 'حساب تاجر'}
                </Text>
              </View>
            </View>

            <View style={[styles.backupMeta, { backgroundColor: colors.surfaceAlt }]}>
              <Text style={[styles.backupMetaText, { color: colors.textSecondary }]}>
                آخر نسخة سحابية:{' '}
                {settings?.lastBackupAt ? formatDateTime(settings.lastBackupAt) : 'لم يتم الرفع بعد'}
              </Text>
            </View>

            <Pressable
              onPress={handleCloudUpload}
              disabled={busy}
              style={[styles.primaryBtn, { backgroundColor: colors.primary }, busy && { opacity: 0.6 }]}
            >
              <CloudUpload size={17} color={colors.textInverse} />
              <Text style={[styles.primaryBtnText, { color: colors.textInverse }]}>
                رفع نسخة احتياطية سحابية الآن
              </Text>
            </Pressable>

            <Pressable
              onPress={handleCloudRestore}
              disabled={busy}
              style={[
                styles.secondaryBtn,
                { backgroundColor: colors.primarySoft, borderColor: colors.primaryLight },
                busy && { opacity: 0.6 },
              ]}
            >
              <CloudDownload size={17} color={colors.primary} />
              <Text style={[styles.secondaryBtnText, { color: colors.primary }]}>
                استرجاع آخر نسخة من السحابة
              </Text>
            </Pressable>

            <Pressable
              onPress={async () => {
                setBusy(true);
                try {
                  const res = await syncCloudProStatus();
                  triggerRefresh();
                  if (!res.synced) {
                    Alert.alert('تنبيه', 'تأكد من ربط مفاتيح Supabase والاتصال بالإنترنت أولاً.');
                  } else {
                    Alert.alert(
                      'حالة الباقة',
                      res.isPro
                        ? 'اشتراك Pro مفعّل على حسابك السحابي بنجاح.'
                        : 'الحساب حالياً على الباقة المجانية.'
                    );
                  }
                } finally {
                  setBusy(false);
                }
              }}
              disabled={busy}
              style={[
                styles.secondaryBtn,
                { backgroundColor: colors.surfaceAlt, borderColor: colors.borderStrong },
                busy && { opacity: 0.6 },
              ]}
            >
              <RefreshCw size={16} color={colors.textSecondary} />
              <Text style={[styles.secondaryBtnText, { color: colors.text }]}>
                تحديث حالة اشتراك Pro من السحابة
              </Text>
            </Pressable>

            <Pressable onPress={handleSignOut} style={styles.logoutBtn}>
              <LogOut size={16} color={colors.danger} />
              <Text style={[styles.logoutText, { color: colors.danger }]}>
                تسجيل الخروج (البيانات المحلية هتفضل موجودة)
              </Text>
            </Pressable>
          </View>
        ) : (
          <View style={cardStyle}>
            <Text style={[styles.cardTitle, { color: colors.text }]}>ربط حساب التاجر</Text>

            <View style={styles.oauthRow}>
              <Pressable
                onPress={() => handleOAuth('google')}
                disabled={busy}
                style={[
                  styles.oauthBtn,
                  { backgroundColor: colors.surfaceAlt, borderColor: colors.borderStrong },
                ]}
              >
                <Text style={[styles.oauthText, { color: colors.text }]}>متابعة بحساب Google</Text>
              </Pressable>
              <Pressable
                onPress={() => handleOAuth('apple')}
                disabled={busy}
                style={[
                  styles.oauthBtn,
                  { backgroundColor: colors.heroCapitalBg, borderColor: colors.headerBorder },
                ]}
              >
                <Text style={[styles.oauthText, { color: '#FFFFFF' }]}>متابعة بحساب Apple</Text>
              </Pressable>
            </View>

            <View style={styles.dividerRow}>
              <View style={[styles.dividerLine, { backgroundColor: colors.border }]} />
              <Text style={[styles.dividerText, { color: colors.textMuted }]}>أو بالإيميل</Text>
              <View style={[styles.dividerLine, { backgroundColor: colors.border }]} />
            </View>

            <View style={styles.modeTabs}>
              <Pressable
                onPress={() => setMode('signin')}
                style={[
                  styles.modeTab,
                  { backgroundColor: mode === 'signin' ? colors.primary : colors.surfaceAlt },
                ]}
              >
                <Text
                  style={[
                    styles.modeTabText,
                    { color: mode === 'signin' ? colors.textInverse : colors.textSecondary },
                  ]}
                >
                  تسجيل دخول
                </Text>
              </Pressable>
              <Pressable
                onPress={() => setMode('signup')}
                style={[
                  styles.modeTab,
                  { backgroundColor: mode === 'signup' ? colors.primary : colors.surfaceAlt },
                ]}
              >
                <Text
                  style={[
                    styles.modeTabText,
                    { color: mode === 'signup' ? colors.textInverse : colors.textSecondary },
                  ]}
                >
                  حساب جديد
                </Text>
              </Pressable>
            </View>

            <View style={styles.field}>
              <Text style={[styles.label, { color: colors.textSecondary }]}>البريد الإلكتروني</Text>
              <TextInput
                value={email}
                onChangeText={setEmail}
                keyboardType="email-address"
                autoCapitalize="none"
                placeholder="name@example.com"
                placeholderTextColor={colors.textMuted}
                style={inputStyle}
              />
            </View>

            <View style={styles.field}>
              <Text style={[styles.label, { color: colors.textSecondary }]}>كلمة السر</Text>
              <TextInput
                value={password}
                onChangeText={setPassword}
                secureTextEntry
                placeholder="••••••••"
                placeholderTextColor={colors.textMuted}
                style={inputStyle}
              />
            </View>

            <Pressable
              onPress={handleEmailAuth}
              disabled={busy}
              style={[styles.primaryBtn, { backgroundColor: colors.primary }, busy && { opacity: 0.6 }]}
            >
              <Text style={[styles.primaryBtnText, { color: colors.textInverse }]}>
                {busy
                  ? 'جاري التنفيذ...'
                  : mode === 'signin'
                    ? 'دخول وربط الحساب'
                    : 'إنشاء حساب تاجر جديد'}
              </Text>
            </Pressable>
          </View>
        )}

        <View style={cardStyle}>
          <Text style={[styles.cardTitle, { color: colors.text }]}>نسخة احتياطية محلية (أوفلاين 100%)</Text>
          <Text style={[styles.muted, { color: colors.textMuted }]}>
            تقدر تحفظ ملف JSON بكل فواتيرك ومخزونك وعملاءك ومصاريفك على موبايلك أو تبعته لنفسك على واتساب/درايف.
          </Text>
          <Pressable
            onPress={handleLocalExport}
            disabled={busy}
            style={[
              styles.secondaryBtn,
              { backgroundColor: colors.primarySoft, borderColor: colors.primaryLight },
            ]}
          >
            <FileJson size={17} color={colors.primary} />
            <Text style={[styles.secondaryBtnText, { color: colors.primary }]}>
              تصدير نسخة احتياطية محلية (JSON)
            </Text>
          </Pressable>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  scroll: { padding: SPACING.lg, gap: SPACING.md, paddingBottom: 40 },
  infoBanner: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    borderWidth: 1,
    borderRadius: RADIUS.lg,
    padding: SPACING.md,
  },
  infoText: { flex: 1, fontSize: 12, lineHeight: 19, fontWeight: '600' },
  configNotice: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    borderRadius: RADIUS.md,
    padding: SPACING.md,
  },
  configNoticeText: { flex: 1, fontSize: 12, lineHeight: 18, fontWeight: '600' },
  card: {
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    padding: SPACING.lg,
    gap: 12,
  },
  cardTitle: { fontSize: 15, fontWeight: '800' },
  muted: { fontSize: 12, lineHeight: 18 },
  signedHeader: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  avatarCircle: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  signedTitle: { fontSize: 15, fontWeight: '800' },
  signedEmail: { fontSize: 12, marginTop: 2 },
  backupMeta: {
    borderRadius: RADIUS.md,
    padding: 10,
  },
  backupMetaText: { fontSize: 12, fontWeight: '700' },
  oauthRow: { gap: 8 },
  oauthBtn: {
    paddingVertical: 12,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    alignItems: 'center',
  },
  oauthText: { fontSize: 13, fontWeight: '800' },
  dividerRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginVertical: 2 },
  dividerLine: { flex: 1, height: 1 },
  dividerText: { fontSize: 11, fontWeight: '600' },
  modeTabs: { flexDirection: 'row', gap: 8 },
  modeTab: {
    flex: 1,
    paddingVertical: 9,
    borderRadius: RADIUS.md,
    alignItems: 'center',
  },
  modeTabText: { fontSize: 12, fontWeight: '700' },
  field: { gap: 6 },
  label: { fontSize: 12, fontWeight: '700' },
  input: {
    borderWidth: 1,
    borderRadius: RADIUS.md,
    paddingHorizontal: SPACING.md,
    paddingVertical: 11,
    fontSize: 15,
    textAlign: 'right',
  },
  primaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    borderRadius: RADIUS.md,
    paddingVertical: 13,
  },
  primaryBtnText: { fontSize: 14, fontWeight: '800' },
  secondaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    borderWidth: 1,
    borderRadius: RADIUS.md,
    paddingVertical: 12,
  },
  secondaryBtnText: { fontSize: 13, fontWeight: '800' },
  logoutBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 10,
  },
  logoutText: { fontSize: 12, fontWeight: '700' },
});
