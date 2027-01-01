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
import { tr } from '@/utils/i18n';

export default function AccountScreen() {
  const { settings, subscription, colors, saveSettings, triggerRefresh, language } = useApp();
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
      Alert.alert(
        res.success ? tr(language, 'تمام', 'Success') : tr(language, 'تنبيه', 'Notice'),
        res.message
      );
    } catch (err) {
      Alert.alert(
        tr(language, 'خطأ', 'Error'),
        err instanceof Error ? err.message : tr(language, 'تعذر إتمام العملية.', 'Operation failed.')
      );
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
      Alert.alert(
        res.success ? tr(language, 'تم تسجيل الدخول', 'Signed In') : tr(language, 'تنبيه', 'Notice'),
        res.message
      );
    } catch (err) {
      Alert.alert(
        tr(language, 'خطأ', 'Error'),
        err instanceof Error ? err.message : tr(language, 'تعذر تسجيل الدخول.', 'Sign-in failed.')
      );
    } finally {
      setBusy(false);
    }
  };

  const handleCloudUpload = async () => {
    if (!subscription?.limits.cloudBackup) {
      Alert.alert(
        tr(language, 'ميزة Pro', 'Pro Feature'),
        tr(
          language,
          'النسخ الاحتياطي السحابي التلقائي متاح في باقة Pro أو خلال فترة التجربة المجانية. تقدر تصدّر نسخة محلية مجاناً من الأسفل.',
          'Cloud backup is available on Pro or during the free trial. You can export a local backup file below for free.'
        )
      );
      return;
    }
    setBusy(true);
    try {
      const { backupAt } = await uploadCloudBackup();
      await saveSettings({ lastBackupAt: backupAt });
      Alert.alert(
        tr(language, 'تم الحفظ', 'Saved'),
        tr(language, 'تم رفع نسخة احتياطية كاملة من بيانات متجرك على السحابة بنجاح.', 'Your store backup was uploaded to the cloud.')
      );
    } catch (err) {
      Alert.alert(
        tr(language, 'تنبيه', 'Notice'),
        err instanceof Error ? err.message : tr(language, 'تعذر رفع النسخة الاحتياطية.', 'Could not upload backup.')
      );
    } finally {
      setBusy(false);
    }
  };

  const handleCloudRestore = () => {
    Alert.alert(
      tr(language, 'استرجاع النسخة السحابية', 'Restore Cloud Backup'),
      tr(
        language,
        'سيتم استبدال البيانات الحالية على الجهاز بآخر نسخة محفوظة على حسابك السحابي. متأكد؟',
        'Current device data will be replaced with your latest cloud backup. Continue?'
      ),
      [
        { text: tr(language, 'إلغاء', 'Cancel'), style: 'cancel' },
        {
          text: tr(language, 'استرجاع الآن', 'Restore Now'),
          onPress: async () => {
            setBusy(true);
            try {
              const { backupAt } = await restoreCloudBackup();
              await saveSettings({ lastBackupAt: backupAt });
              triggerRefresh();
              Alert.alert(
                tr(language, 'تم الاسترجاع', 'Restored'),
                tr(language, 'رجّعنا كل بيانات متجرك بنجاح.', 'Your store data has been restored.')
              );
            } catch (err) {
              Alert.alert(
                tr(language, 'تنبيه', 'Notice'),
                err instanceof Error ? err.message : tr(language, 'تعذر الاسترجاع.', 'Could not restore backup.')
              );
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
      tr(language, 'تسجيل الخروج', 'Sign Out'),
      tr(
        language,
        'بيانات متجرك هتفضل محفوظة بأمان على جهازك أوفلاين، بس هنفصل ربط الحساب مؤقتاً.',
        'Your store data stays safely on this device offline; we will only unlink your account.'
      ),
      [
        { text: tr(language, 'إلغاء', 'Cancel'), style: 'cancel' },
        {
          text: tr(language, 'خروج', 'Sign Out'),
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
      Alert.alert(
        tr(language, 'خطأ', 'Error'),
        err instanceof Error ? err.message : tr(language, 'تعذر تصدير الملف.', 'Could not export file.')
      );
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
            {tr(
              language,
              'التطبيق شغال أوفلاين بدون ما يجبرك تسجّل دخول. ربط حسابك اختياري لحفظ نسخة احتياطية سحابية ونقل اشتراك Pro لو غيّرت موبايلك.',
              'The app works offline without forcing sign-in. Linking an account is optional for cloud backup and keeping your Pro plan across devices.'
            )}
          </Text>
        </View>

        {!configured ? (
          <View style={[styles.configNotice, { backgroundColor: colors.warningBg }]}>
            <Cloud size={17} color={colors.warning} />
            <Text style={[styles.configNoticeText, { color: colors.warning }]}>
              {tr(
                language,
                'خدمة الحساب السحابي غير مفعّلة حالياً في هذه النسخة. تقدر تحفظ نسخة احتياطية محلية مجاناً من الأسفل.',
                'Cloud account sync is not configured in this build. You can still export a local backup below.'
              )}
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
                <Text style={[styles.signedTitle, { color: colors.text }]}>
                  {tr(language, 'الحساب مربوط بنجاح', 'Account Connected')}
                </Text>
                <Text style={[styles.signedEmail, { color: colors.textSecondary }]}>
                  {settings?.accountEmail || tr(language, 'حساب تاجر', 'Merchant Account')}
                </Text>
              </View>
            </View>

            <View style={[styles.backupMeta, { backgroundColor: colors.surfaceAlt }]}>
              <Text style={[styles.backupMetaText, { color: colors.textSecondary }]}>
                {tr(language, 'آخر نسخة سحابية:', 'Last cloud backup:')}{' '}
                {settings?.lastBackupAt
                  ? formatDateTime(settings.lastBackupAt, language)
                  : tr(language, 'لم يتم الرفع بعد', 'Not uploaded yet')}
              </Text>
            </View>

            <Pressable
              onPress={handleCloudUpload}
              disabled={busy}
              style={[styles.primaryBtn, { backgroundColor: colors.primary }, busy && { opacity: 0.6 }]}
            >
              <CloudUpload size={17} color={colors.textInverse} />
              <Text style={[styles.primaryBtnText, { color: colors.textInverse }]}>
                {tr(language, 'رفع نسخة احتياطية سحابية الآن', 'Back Up to Cloud Now')}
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
                {tr(language, 'استرجاع آخر نسخة من السحابة', 'Restore Latest Cloud Backup')}
              </Text>
            </Pressable>

            <Pressable
              onPress={async () => {
                setBusy(true);
                try {
                  const res = await syncCloudProStatus();
                  triggerRefresh();
                  if (!res.synced) {
                    Alert.alert(
                      tr(language, 'تنبيه', 'Notice'),
                      tr(language, 'تأكد من الاتصال بالإنترنت أولاً.', 'Please check your internet connection first.')
                    );
                  } else {
                    Alert.alert(
                      tr(language, 'حالة الباقة', 'Plan Status'),
                      res.isPro
                        ? tr(language, 'اشتراك Pro مفعّل على حسابك بنجاح.', 'Pro subscription is active on your account.')
                        : tr(language, 'الحساب حالياً على الباقة المجانية.', 'Your account is currently on the Free plan.')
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
                {tr(language, 'تحديث حالة اشتراك Pro', 'Refresh Pro Status')}
              </Text>
            </Pressable>

            <Pressable onPress={handleSignOut} style={styles.logoutBtn}>
              <LogOut size={16} color={colors.danger} />
              <Text style={[styles.logoutText, { color: colors.danger }]}>
                {tr(language, 'تسجيل الخروج (البيانات المحلية هتفضل موجودة)', 'Sign Out (local data stays safe)')}
              </Text>
            </Pressable>
          </View>
        ) : (
          <View style={cardStyle}>
            <Text style={[styles.cardTitle, { color: colors.text }]}>
              {tr(language, 'ربط حساب التاجر', 'Link Merchant Account')}
            </Text>

            <View style={styles.oauthRow}>
              <Pressable
                onPress={() => handleOAuth('google')}
                disabled={busy}
                style={[
                  styles.oauthBtn,
                  { backgroundColor: colors.surfaceAlt, borderColor: colors.borderStrong },
                ]}
              >
                <Text style={[styles.oauthText, { color: colors.text }]}>
                  {tr(language, 'متابعة بحساب Google', 'Continue with Google')}
                </Text>
              </Pressable>
              <Pressable
                onPress={() => handleOAuth('apple')}
                disabled={busy}
                style={[
                  styles.oauthBtn,
                  { backgroundColor: colors.heroCapitalBg, borderColor: colors.headerBorder },
                ]}
              >
                <Text style={[styles.oauthText, { color: '#FFFFFF' }]}>
                  {tr(language, 'متابعة بحساب Apple', 'Continue with Apple')}
                </Text>
              </Pressable>
            </View>

            <View style={styles.dividerRow}>
              <View style={[styles.dividerLine, { backgroundColor: colors.border }]} />
              <Text style={[styles.dividerText, { color: colors.textMuted }]}>
                {tr(language, 'أو بالإيميل', 'Or with email')}
              </Text>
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
                  {tr(language, 'تسجيل دخول', 'Sign In')}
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
                  {tr(language, 'حساب جديد', 'Create Account')}
                </Text>
              </Pressable>
            </View>

            <View style={styles.field}>
              <Text style={[styles.label, { color: colors.textSecondary }]}>
                {tr(language, 'البريد الإلكتروني', 'Email')}
              </Text>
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
              <Text style={[styles.label, { color: colors.textSecondary }]}>
                {tr(language, 'كلمة السر', 'Password')}
              </Text>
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
                  ? tr(language, 'جاري التنفيذ...', 'Working...')
                  : mode === 'signin'
                    ? tr(language, 'دخول وربط الحساب', 'Sign In & Link Account')
                    : tr(language, 'إنشاء حساب تاجر جديد', 'Create Merchant Account')}
              </Text>
            </Pressable>
          </View>
        )}

        <View style={cardStyle}>
          <Text style={[styles.cardTitle, { color: colors.text }]}>
            {tr(language, 'نسخة احتياطية محلية (أوفلاين)', 'Local Offline Backup')}
          </Text>
          <Text style={[styles.muted, { color: colors.textMuted }]}>
            {tr(
              language,
              'تقدر تحفظ ملف نسخة احتياطية بكل فواتيرك ومخزونك وعملاءك ومصاريفك على موبايلك أو تبعته لنفسك.',
              'Export a complete local backup of your invoices, stock, customers, and expenses to your device.'
            )}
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
              {tr(language, 'تصدير نسخة احتياطية محلية', 'Export Local Backup')}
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
