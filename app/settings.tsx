import React, { useEffect, useState } from 'react';
import {
  Alert,
  Image,
  KeyboardAvoidingView,
  Linking,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import * as WebBrowser from 'expo-web-browser';
import { useRouter } from 'expo-router';
import {
  Bell,
  ChevronLeft,
  Crown,
  Database,
  FileText,
  Globe,
  ImagePlus,
  Link2,
  Moon,
  QrCode,
  RefreshCw,
  Save,
  Sun,
  Trash2,
  UserCheck,
  UserCircle2,
  X,
} from 'lucide-react-native';
import { resolveStoreQrValue, StoreQrCode } from '@/components/StoreQrCode';
import { CURRENCY_LIST, type CurrencyCode } from '@/config/currencies';
import { LEGAL_RECEIPT_NOTICE, PLAN_CONFIG } from '@/config/plans';
import { BRAND_COLOR_PRESETS, CARD_ELEVATION, RADIUS, SPACING } from '@/config/theme';
import { useApp } from '@/context/AppContext';
import { clearAllBusinessData, seedDemoData } from '@/db/seedDemoData';
import {
  checkLowStockNotification,
  getNotificationPrefs,
  registerRemotePushToken,
  saveNotificationPrefs,
  syncDuePaymentNotifications,
  type NotificationPrefs,
} from '@/services/notifications';
import { restoreProPurchases } from '@/services/subscriptions';
import { parseAmount } from '@/utils/format';
import { tr } from '@/utils/i18n';

export default function SettingsScreen() {
  const router = useRouter();
  const { settings, subscription, colors, isDark, saveSettings, triggerRefresh, language, setLanguage } = useApp();

  const [storeName, setStoreName] = useState(
    settings?.storeName &&
      settings.storeName !== 'متجر راس مالك' &&
      settings.storeName !== 'متجري' &&
      settings.storeName !== 'متجر ليان للهدايا والعطور'
      ? settings.storeName
      : ''
  );
  const [phone, setPhone] = useState(settings?.phone ?? '');
  const [storeLink, setStoreLink] = useState(settings?.storeLink ?? '');
  const [qrMode, setQrMode] = useState<'auto' | 'upload'>(
    settings?.storeLink?.trim() && !settings?.qrImageUri ? 'auto' : 'upload'
  );
  const [qrImageUri, setQrImageUri] = useState<string | null>(settings?.qrImageUri ?? null);
  const [qrLabel, setQrLabel] = useState(
    settings?.qrLabel && settings.qrLabel !== 'امسح للتواصل مع المتجر' && settings.qrLabel !== 'امسح للتواصل أو للدفع'
      ? settings.qrLabel
      : ''
  );
  const [currency, setCurrency] = useState<CurrencyCode>(settings?.currency ?? 'EGP');
  const [brandColor, setBrandColor] = useState(settings?.brandColor ?? colors.primary);
  const [logoUri, setLogoUri] = useState<string | null>(settings?.logoUri ?? null);
  const [openingCash, setOpeningCash] = useState(
    (settings?.openingCash ?? 0) > 0 ? String(settings?.openingCash) : ''
  );
  const [returnPolicy, setReturnPolicy] = useState(
    settings?.returnPolicy &&
      settings.returnPolicy !== 'الاستبدال خلال 3 أيام من الاستلام بشرط بقاء المنتج بحالته الأصلية.'
      ? settings.returnPolicy
      : ''
  );
  const [returnPolicyEnabled, setReturnPolicyEnabled] = useState(
    settings?.returnPolicyEnabled ?? true
  );
  const [policyEditing, setPolicyEditing] = useState(false);
  const [loyaltyEnabled, setLoyaltyEnabled] = useState(Boolean(settings?.loyaltyEnabled));
  const initialLoyaltyPct = (() => {
    const earn = settings?.loyaltyEarnAmount ?? 20;
    const pts = settings?.loyaltyRedeemPoints ?? 100;
    const val = settings?.loyaltyRedeemValue ?? 100;
    if (earn > 0 && pts > 0 && val > 0) {
      const calc = Math.round((val / (earn * pts)) * 1000) / 10;
      if (calc >= 0.5 && calc <= 50) return String(calc);
    }
    return '5';
  })();
  const [loyaltyRewardPct, setLoyaltyRewardPct] = useState(initialLoyaltyPct);
  const [loyaltyEarnAmount, setLoyaltyEarnAmount] = useState(
    String(settings?.loyaltyEarnAmount ?? 20)
  );
  const [loyaltyRedeemPoints, setLoyaltyRedeemPoints] = useState(
    String(settings?.loyaltyRedeemPoints ?? 100)
  );
  const [loyaltyRedeemValue, setLoyaltyRedeemValue] = useState(
    String(settings?.loyaltyRedeemValue ?? 100)
  );
  const [loyaltyVoucherDays, setLoyaltyVoucherDays] = useState(
    String(settings?.loyaltyVoucherDays ?? 30)
  );
  const [loyaltyEditing, setLoyaltyEditing] = useState(false);
  const [vipMinOrders, setVipMinOrders] = useState(
    String(settings?.vipMinOrders ?? 2)
  );
  const [dormantDays, setDormantDays] = useState(
    String(settings?.dormantDays ?? 45)
  );
  const [segmentsEditing, setSegmentsEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [notifPrefs, setNotifPrefs] = useState<NotificationPrefs>({
    dueRemindersEnabled: true,
    lowStockAlertsEnabled: true,
    announcementsEnabled: true,
  });

  useEffect(() => {
    void getNotificationPrefs().then(setNotifPrefs);
  }, []);

  const toggleNotifPref = async (key: keyof NotificationPrefs, value: boolean) => {
    const next = await saveNotificationPrefs({ [key]: value });
    setNotifPrefs(next);
    if (value) {
      if (key === 'dueRemindersEnabled') void syncDuePaymentNotifications();
      if (key === 'lowStockAlertsEnabled') void checkLowStockNotification();
      if (key === 'announcementsEnabled') void registerRemotePushToken();
    }
  };

  const handlePickLogo = async () => {
    if (!subscription?.limits.customBranding) {
      Alert.alert(
        tr(language, 'ميزة Pro', 'Pro Feature'),
        tr(
          language,
          'رفع لوجو المتجر متاح في باقة Pro أو خلال فترة التجربة المجانية.',
          'Uploading a store logo is available on Pro or during the free trial.'
        )
      );
      return;
    }

    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) {
      Alert.alert(
        tr(language, 'إذن الصور مطلوب', 'Photos Permission Required'),
        tr(
          language,
          'اسمح للتطبيق بالوصول للصور لاختيار لوجو المتجر.',
          'Allow photo library access to pick your store logo.'
        )
      );
      return;
    }

    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsEditing: true,
      aspect: [1, 1],
      quality: 0.5,
      base64: true,
    });

    if (!result.canceled && result.assets[0]) {
      const asset = result.assets[0];
      const nextUri = asset.base64
        ? `data:image/jpeg;base64,${asset.base64}`
        : asset.uri;
      setLogoUri(nextUri);
    }
  };

  const handlePickQrImage = async () => {
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) {
      Alert.alert(
        tr(language, 'إذن الصور مطلوب', 'Photos Permission Required'),
        tr(
          language,
          'اسمح للتطبيق بالوصول للصور لرفع صورة QR.',
          'Allow photo library access to upload a QR image.'
        )
      );
      return;
    }

    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsEditing: true,
      aspect: [1, 1],
      quality: 0.6,
      base64: true,
    });

    if (!result.canceled && result.assets[0]) {
      const asset = result.assets[0];
      const nextUri = asset.base64
        ? `data:image/jpeg;base64,${asset.base64}`
        : asset.uri;
      setQrImageUri(nextUri);
      setQrMode('upload');
    }
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      await saveSettings({
        storeName,
        phone,
        storeLink,
        qrImageUri: qrMode === 'upload' ? qrImageUri : null,
        qrLabel,
        currency,
        brandColor,
        logoUri,
        openingCash: parseAmount(openingCash),
        returnPolicy,
        returnPolicyEnabled,
        loyaltyEnabled,
        loyaltyEarnAmount: Math.max(1, parseAmount(loyaltyEarnAmount) || 10),
        loyaltyRedeemPoints: Math.max(1, Math.floor(parseAmount(loyaltyRedeemPoints) || 100)),
        loyaltyRedeemValue: Math.max(1, parseAmount(loyaltyRedeemValue) || 20),
        loyaltyVoucherDays: Math.max(1, Math.floor(parseAmount(loyaltyVoucherDays) || 30)),
        vipMinOrders: Math.max(2, Math.floor(parseAmount(vipMinOrders) || 2)),
        dormantDays: Math.max(1, Math.floor(parseAmount(dormantDays) || 45)),
      });
      setLoyaltyEditing(false);
      setPolicyEditing(false);
      setSegmentsEditing(false);
      Alert.alert(
        tr(language, 'تم الحفظ', 'Saved'),
        tr(language, 'تم تحديث إعدادات متجرك بنجاح.', 'Store settings updated successfully.')
      );
    } catch {
      Alert.alert(
        tr(language, 'خطأ', 'Error'),
        tr(language, 'تعذر حفظ الإعدادات.', 'Could not save settings.')
      );
    } finally {
      setSaving(false);
    }
  };

  const handleSeedDemo = async () => {
    try {
      await seedDemoData();
      triggerRefresh();
      Alert.alert(
        tr(language, 'تم التحميل', 'Loaded'),
        tr(
          language,
          'تمت إضافة بيانات تجريبية للسوق المصري (جنيه مصري، إنستاباي، فودافون كاش).',
          'Sample demo data has been added successfully.'
        )
      );
    } catch (err) {
      Alert.alert(
        tr(language, 'تنبيه', 'Notice'),
        err instanceof Error
          ? err.message
          : tr(language, 'تعذر تحميل البيانات.', 'Could not load demo data.')
      );
    }
  };

  const handleClearAll = () => {
    Alert.alert(
      tr(language, 'مسح كل البيانات', 'Clear All Data'),
      tr(
        language,
        'هل أنت متأكد من مسح كل المنتجات والطلبات والعملاء والمصاريف؟',
        'Are you sure you want to delete all products, orders, customers, and expenses?'
      ),
      [
        { text: tr(language, 'إلغاء', 'Cancel'), style: 'cancel' },
        {
          text: tr(language, 'مسح نهائي', 'Delete All'),
          style: 'destructive',
          onPress: async () => {
            await clearAllBusinessData();
            triggerRefresh();
            Alert.alert(
              tr(language, 'تم المسح', 'Cleared'),
              tr(language, 'تم تفريغ قاعدة البيانات المحلية.', 'Local database has been cleared.')
            );
          },
        },
      ]
    );
  };

  const handleRestore = async () => {
    const res = await restoreProPurchases();
    if (res.restored) {
      await saveSettings({ isProSubscribed: true });
    }
    Alert.alert(tr(language, 'حالة الاشتراك', 'Subscription Status'), res.message);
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
  const isLinked = Boolean(settings?.accountEmail || settings?.accountUserId);
  const previewQrValue = resolveStoreQrValue({ storeLink, phone, currency });

  return (
    <KeyboardAvoidingView
      style={{ flex: 1, backgroundColor: colors.bg }}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
    >
      <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
        {/* كارت الباقة والتجربة */}
        <View style={[styles.planCard, { backgroundColor: colors.heroCapitalBg }]}>
          <View style={styles.planHeader}>
            <Crown size={20} color="#FBBF24" />
            <Text style={styles.planTitle}>
              {subscription?.tier === 'pro'
                ? tr(language, 'أنت على باقة Pro (مفعّلة)', 'You are on Pro (Active)')
                : subscription?.isTrialActive
                  ? tr(
                      language,
                      `تجربة Pro مجانية — متبقي ${subscription.trialDaysRemaining} يوم`,
                      `Free Pro Trial — ${subscription.trialDaysRemaining} days left`
                    )
                  : tr(language, 'الباقة المجانية', 'Free Plan')}
            </Text>
          </View>
          <Text style={styles.planDesc}>
            {tr(
              language,
              `المجاني: ${PLAN_CONFIG.limits.free.maxMonthlyInvoices} فواتير/شهر (المحذوفة لا تُخصم) • ${PLAN_CONFIG.limits.free.maxCatalogItems} منتجات/خدمات • قالب واحد بعلامة مائية • أرباح الشهر الحالي.`,
              `Free: ${PLAN_CONFIG.limits.free.maxMonthlyInvoices} invoices/month (deleted ones don't count) • ${PLAN_CONFIG.limits.free.maxCatalogItems} items • 1 watermarked template • current month profit.`
            )}
          </Text>
          <Text style={styles.planDesc}>
            {tr(
              language,
              'Pro: كل المميزات بلا حدود • 3 قوالب بدون علامة مائية • لوجو ولون المتجر • كل الشهور والسنين • حملات واتساب سريعة • نسخ سحابي.',
              'Pro: Unlimited features • 3 watermark-free templates • store logo & color • full history • WhatsApp campaigns • cloud backup.'
            )}
          </Text>

          <Pressable
            onPress={handleRestore}
            style={[styles.restoreBtn, { backgroundColor: 'rgba(20, 184, 166, 0.2)' }]}
          >
            <RefreshCw size={15} color="#99F6E4" />
            <Text style={styles.restoreBtnText}>
              {tr(language, 'استعادة الاشتراك', 'Restore Subscription')}
            </Text>
          </Pressable>
        </View>

        {/* كارت حساب التاجر والنسخ الاحتياطي السحابي */}
        <Pressable
          onPress={() => router.push('/account')}
          style={[cardStyle, styles.accountShortcut]}
        >
          <View style={[styles.accountIcon, { backgroundColor: colors.primarySoft }]}>
            {isLinked ? (
              <UserCheck size={22} color={colors.primary} />
            ) : (
              <UserCircle2 size={22} color={colors.primary} />
            )}
          </View>
          <View style={{ flex: 1 }}>
            <Text style={[styles.cardTitle, { color: colors.text }]}>
              {tr(language, 'حساب التاجر والنسخ السحابي', 'Merchant Account & Cloud Backup')}
            </Text>
            <Text style={[styles.accountSub, { color: colors.textMuted }]}>
              {isLinked
                ? tr(
                    language,
                    `مربوط بحساب: ${settings?.accountEmail || 'حساب تاجر'}`,
                    `Linked to: ${settings?.accountEmail || 'Merchant Account'}`
                  )
                : tr(
                    language,
                    'وضع محلي (بدون حساب) — اضغط لربط حسابك وحفظ بياناتك',
                    'Local mode (no account) — tap to link and back up your data'
                  )}
            </Text>
          </View>
          <ChevronLeft size={18} color={colors.textMuted} />
        </Pressable>

        {/* كارت لغة التطبيق (العربية / English) */}
        <View style={cardStyle}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <Globe size={17} color={colors.primary} />
            <Text style={[styles.cardTitle, { color: colors.text }]}>
              {tr(language, 'لغة التطبيق / App Language', 'App Language / لغة التطبيق')}
            </Text>
          </View>
          <View style={styles.themeRow}>
            <Pressable
              onPress={() => void setLanguage('ar')}
              style={[
                styles.themeBtn,
                {
                  backgroundColor: language === 'ar' ? colors.primary : colors.surfaceAlt,
                  borderColor: language === 'ar' ? colors.primary : colors.border,
                },
              ]}
            >
              <Text
                style={[
                  styles.themeBtnText,
                  { color: language === 'ar' ? '#FFFFFF' : colors.textSecondary },
                ]}
              >
                العربية
              </Text>
            </Pressable>
            <Pressable
              onPress={() => void setLanguage('en')}
              style={[
                styles.themeBtn,
                {
                  backgroundColor: language === 'en' ? colors.primary : colors.surfaceAlt,
                  borderColor: language === 'en' ? colors.primary : colors.border,
                },
              ]}
            >
              <Text
                style={[
                  styles.themeBtnText,
                  { color: language === 'en' ? '#FFFFFF' : colors.textSecondary },
                ]}
              >
                English
              </Text>
            </Pressable>
          </View>
        </View>

        {/* كارت مظهر التطبيق (نهاري / ليلي) */}
        <View style={cardStyle}>
          <Text style={[styles.cardTitle, { color: colors.text }]}>
            {tr(language, 'مظهر التطبيق (نهاري / ليلي)', 'Appearance (Light / Dark)')}
          </Text>
          <View style={styles.themeRow}>
            <Pressable
              onPress={() => void saveSettings({ themeMode: 'light' })}
              style={[
                styles.themeBtn,
                {
                  backgroundColor: !isDark ? colors.primary : colors.surfaceAlt,
                  borderColor: !isDark ? colors.primary : colors.border,
                },
              ]}
            >
              <Sun size={17} color={!isDark ? '#FFFFFF' : colors.textSecondary} />
              <Text
                style={[
                  styles.themeBtnText,
                  { color: !isDark ? '#FFFFFF' : colors.textSecondary },
                ]}
              >
                {tr(language, 'الوضع النهاري', 'Light Mode')}
              </Text>
            </Pressable>
            <Pressable
              onPress={() => void saveSettings({ themeMode: 'dark' })}
              style={[
                styles.themeBtn,
                {
                  backgroundColor: isDark ? colors.primary : colors.surfaceAlt,
                  borderColor: isDark ? colors.primary : colors.border,
                },
              ]}
            >
              <Moon size={17} color={isDark ? '#FFFFFF' : colors.textSecondary} />
              <Text
                style={[
                  styles.themeBtnText,
                  { color: isDark ? '#FFFFFF' : colors.textSecondary },
                ]}
              >
                {tr(language, 'الوضع الليلي', 'Dark Mode')}
              </Text>
            </Pressable>
          </View>
        </View>

        {/* بيانات المتجر واللوجو والعملة */}
        <View style={cardStyle}>
          <Text style={[styles.cardTitle, { color: colors.text }]}>
            {tr(language, 'بيانات المتجر والعملة', 'Store Details & Currency')}
          </Text>

          <View style={styles.logoSection}>
            {logoUri ? (
              <View style={styles.logoPreviewWrap}>
                <Image source={{ uri: logoUri }} style={styles.logoPreview} />
                <Pressable
                  onPress={() => setLogoUri(null)}
                  style={[styles.logoRemoveBtn, { backgroundColor: colors.danger }]}
                  accessibilityLabel={tr(language, 'حذف اللوجو', 'Remove Logo')}
                >
                  <X size={13} color="#FFFFFF" />
                </Pressable>
              </View>
            ) : (
              <View
                style={[
                  styles.logoPlaceholder,
                  { backgroundColor: colors.surfaceAlt, borderColor: colors.borderStrong },
                ]}
              >
                <ImagePlus size={22} color={colors.textMuted} />
              </View>
            )}
            <View style={{ flex: 1, gap: 6 }}>
              <Text style={[styles.label, { color: colors.text }]}>
                {tr(language, 'لوجو المتجر (يظهر في الإيصالات)', 'Store Logo (shown on receipts)')}
              </Text>
              <Pressable
                onPress={handlePickLogo}
                style={[
                  styles.pickLogoBtn,
                  { backgroundColor: colors.primarySoft, borderColor: colors.primaryLight },
                ]}
              >
                <Text style={[styles.pickLogoText, { color: colors.primary }]}>
                  {logoUri
                    ? tr(language, 'تغيير اللوجو', 'Change Logo')
                    : tr(language, 'رفع لوجو من الصور', 'Upload Logo')}
                </Text>
              </Pressable>
            </View>
          </View>

          <View style={styles.field}>
            <Text style={[styles.label, { color: colors.textSecondary }]}>
              {tr(language, 'اسم المتجر / المشروع', 'Store / Business Name')}
            </Text>
            <TextInput
              value={storeName}
              onChangeText={setStoreName}
              placeholder={tr(language, 'اكتب اسم متجرك', 'Enter your store name')}
              placeholderTextColor={colors.textMuted}
              style={inputStyle}
            />
          </View>

          <View style={styles.field}>
            <Text style={[styles.label, { color: colors.textSecondary }]}>
              {tr(language, 'رقم تليفون المتجر (واتساب)', 'Store Phone (WhatsApp)')}
            </Text>
            <TextInput
              value={phone}
              onChangeText={setPhone}
              keyboardType="phone-pad"
              placeholder={tr(language, 'مثال: 01012345678', 'e.g. 01012345678')}
              placeholderTextColor={colors.textMuted}
              style={inputStyle}
            />
          </View>

          <View style={styles.field}>
            <Text style={[styles.label, { color: colors.textSecondary }]}>
              {tr(language, 'الكاش الافتتاحي (لحساب توتال رأس المال)', 'Opening Cash (for total capital)')}
            </Text>
            <TextInput
              value={openingCash}
              onChangeText={setOpeningCash}
              keyboardType="decimal-pad"
              placeholder="0"
              placeholderTextColor={colors.textMuted}
              style={inputStyle}
            />
          </View>

          <View style={[styles.field, { gap: 8 }]}>
            <Text style={[styles.label, { color: colors.textSecondary }]}>
              {tr(
                language,
                '📜 سياسة الإلغاء والاستبدال والاسترداد (تظهر في كل الفواتير)',
                '📜 Return & Refund Policy (shown on all receipts)'
              )}
            </Text>
            <View style={styles.themeRow}>
              <Pressable
                onPress={async () => {
                  setReturnPolicyEnabled(true);
                  setPolicyEditing(true);
                  await saveSettings({ returnPolicyEnabled: true });
                }}
                style={[
                  styles.themeBtn,
                  {
                    backgroundColor: returnPolicyEnabled ? colors.primary : colors.surfaceAlt,
                    borderColor: returnPolicyEnabled ? colors.primary : colors.border,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.themeBtnText,
                    { color: returnPolicyEnabled ? '#FFFFFF' : colors.textSecondary },
                  ]}
                >
                  {tr(language, 'تشغيل', 'On')}
                </Text>
              </Pressable>
              <Pressable
                onPress={async () => {
                  setReturnPolicyEnabled(false);
                  setPolicyEditing(false);
                  await saveSettings({ returnPolicyEnabled: false });
                }}
                style={[
                  styles.themeBtn,
                  {
                    backgroundColor: !returnPolicyEnabled ? colors.dangerBg : colors.surfaceAlt,
                    borderColor: !returnPolicyEnabled ? colors.danger : colors.border,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.themeBtnText,
                    { color: !returnPolicyEnabled ? colors.danger : colors.textSecondary },
                  ]}
                >
                  {tr(language, 'إيقاف', 'Off')}
                </Text>
              </Pressable>
            </View>

            {returnPolicyEnabled ? (
              policyEditing ? (
                <View style={{ gap: 10 }}>
                  <TextInput
                    value={returnPolicy}
                    onChangeText={setReturnPolicy}
                    multiline
                    numberOfLines={3}
                    placeholder={tr(
                      language,
                      'اكتب سياسة الإلغاء والاستبدال والاسترداد الخاصة بمتجرك...',
                      'Write your store return & refund policy...'
                    )}
                    placeholderTextColor={colors.textMuted}
                    style={[inputStyle, { minHeight: 74, textAlignVertical: 'top' }]}
                  />
                  <Pressable
                    onPress={async () => {
                      await saveSettings({
                        returnPolicyEnabled: true,
                        returnPolicy: returnPolicy.trim(),
                      });
                      setPolicyEditing(false);
                    }}
                    style={{
                      paddingVertical: 11,
                      borderRadius: RADIUS.md,
                      backgroundColor: '#0E4439',
                      alignItems: 'center',
                    }}
                  >
                    <Text style={{ fontSize: 13, fontWeight: '800', color: '#FFFFFF' }}>
                      {tr(language, 'حفظ التعديلات', 'Save Changes')}
                    </Text>
                  </Pressable>
                </View>
              ) : (
                <View
                  style={{
                    borderRadius: RADIUS.md,
                    borderWidth: 1,
                    borderColor: colors.primaryLight,
                    backgroundColor: colors.primarySoft,
                    padding: 12,
                    gap: 6,
                  }}
                >
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                    <Text style={{ fontSize: 12, fontWeight: '800', color: colors.primary }}>
                      {tr(
                        language,
                        '✓ السياسة مثبتة وتظهر في كل الفواتير',
                        '✓ Policy active on all receipts'
                      )}
                    </Text>
                    <Pressable
                      onPress={() => setPolicyEditing(true)}
                      style={{
                        backgroundColor: colors.surface,
                        borderWidth: 1,
                        borderColor: colors.primaryLight,
                        paddingHorizontal: 10,
                        paddingVertical: 4,
                        borderRadius: RADIUS.full,
                      }}
                    >
                      <Text style={{ fontSize: 11, fontWeight: '800', color: colors.primary }}>
                        {tr(language, '✏️ تعديل', '✏️ Edit')}
                      </Text>
                    </Pressable>
                  </View>
                  <Text style={{ fontSize: 12, color: colors.text, fontWeight: '600', lineHeight: 18 }}>
                    {returnPolicy || tr(language, 'لم يتم كتابة نص السياسة بعد.', 'No policy text entered yet.')}
                  </Text>
                </View>
              )
            ) : null}
          </View>
        </View>

        {/* كارت باركود QR على الإيصالات: توليد تلقائي أو رفع صورة جاهزة */}
        <View style={cardStyle}>
          <View style={styles.qrCardHeader}>
            <QrCode size={18} color={colors.primary} />
            <Text style={[styles.cardTitle, { color: colors.text }]}>
              {tr(language, 'باركود QR على الإيصالات', 'Receipt QR Code')}
            </Text>
          </View>
          <Text style={[styles.helperText, { color: colors.textMuted }]}>
            {tr(
              language,
              'مش لازم ترفع صورة — التطبيق بيولّد الباركود تلقائياً من رابطك أو رقم واتسابك. أو تقدر ترفع صورة QR جاهزة زي باركود إنستاباي أو المحفظة.',
              'The app generates a QR automatically from your link or WhatsApp number, or you can upload your own payment QR image.'
            )}
          </Text>

          <View style={styles.themeRow}>
            <Pressable
              onPress={() => setQrMode('auto')}
              style={[
                styles.themeBtn,
                {
                  backgroundColor: qrMode === 'auto' ? colors.primary : colors.surfaceAlt,
                  borderColor: qrMode === 'auto' ? colors.primary : colors.border,
                },
              ]}
            >
              <Link2 size={15} color={qrMode === 'auto' ? '#FFFFFF' : colors.textSecondary} />
              <Text
                style={[
                  styles.qrModeText,
                  { color: qrMode === 'auto' ? '#FFFFFF' : colors.textSecondary },
                ]}
              >
                {tr(language, 'توليد تلقائي (رابط/واتساب)', 'Auto (Link / WhatsApp)')}
              </Text>
            </Pressable>

            <Pressable
              onPress={() => setQrMode('upload')}
              style={[
                styles.themeBtn,
                {
                  backgroundColor: qrMode === 'upload' ? colors.primary : colors.surfaceAlt,
                  borderColor: qrMode === 'upload' ? colors.primary : colors.border,
                },
              ]}
            >
              <ImagePlus size={15} color={qrMode === 'upload' ? '#FFFFFF' : colors.textSecondary} />
              <Text
                style={[
                  styles.qrModeText,
                  { color: qrMode === 'upload' ? '#FFFFFF' : colors.textSecondary },
                ]}
              >
                {tr(language, 'رفع صورة QR جاهزة', 'Upload QR Image')}
              </Text>
            </Pressable>
          </View>

          {qrMode === 'auto' ? (
            <View style={styles.field}>
              <Text style={[styles.label, { color: colors.textSecondary }]}>
                {tr(
                  language,
                  'رابط إنستجرام / إنستاباي / متجرك (اختياري)',
                  'Store / Instagram / Payment link (optional)'
                )}
              </Text>
              <TextInput
                value={storeLink}
                onChangeText={setStoreLink}
                autoCapitalize="none"
                keyboardType="url"
                placeholder={tr(
                  language,
                  'لو سيبته فاضي هيعمل QR لرقم الواتساب تلقائياً',
                  'Leave empty to generate WhatsApp QR automatically'
                )}
                placeholderTextColor={colors.textMuted}
                style={inputStyle}
              />
            </View>
          ) : (
            <View style={styles.logoSection}>
              {qrImageUri ? (
                <View style={styles.logoPreviewWrap}>
                  <Image
                    source={{ uri: qrImageUri }}
                    style={[styles.logoPreview, { backgroundColor: '#FFFFFF' }]}
                    resizeMode="contain"
                  />
                  <Pressable
                    onPress={() => setQrImageUri(null)}
                    style={[styles.logoRemoveBtn, { backgroundColor: colors.danger }]}
                    accessibilityLabel={tr(language, 'حذف صورة QR', 'Remove QR Image')}
                  >
                    <X size={13} color="#FFFFFF" />
                  </Pressable>
                </View>
              ) : (
                <View
                  style={[
                    styles.logoPlaceholder,
                    { backgroundColor: colors.surfaceAlt, borderColor: colors.borderStrong },
                  ]}
                >
                  <QrCode size={22} color={colors.textMuted} />
                </View>
              )}
              <View style={{ flex: 1, gap: 6 }}>
                <Text style={[styles.label, { color: colors.text }]}>
                  {tr(
                    language,
                    'سكرين شوت QR إنستاباي أو المحفظة أو صفحتك',
                    'Payment or store QR screenshot'
                  )}
                </Text>
                <Pressable
                  onPress={handlePickQrImage}
                  style={[
                    styles.pickLogoBtn,
                    { backgroundColor: colors.primarySoft, borderColor: colors.primaryLight },
                  ]}
                >
                  <Text style={[styles.pickLogoText, { color: colors.primary }]}>
                    {qrImageUri
                      ? tr(language, 'تغيير صورة QR', 'Change QR Image')
                      : tr(language, 'رفع صورة QR من الاستوديو', 'Upload QR Image')}
                  </Text>
                </Pressable>
              </View>
            </View>
          )}

          <View style={styles.field}>
            <Text style={[styles.label, { color: colors.textSecondary }]}>
              {tr(language, 'النص تحت الباركود', 'Label below QR')}
            </Text>
            <TextInput
              value={qrLabel}
              onChangeText={setQrLabel}
              placeholder={tr(
                language,
                'مثال: امسح الكود للدفع أو المتابعة',
                'e.g. Scan code to pay or follow us'
              )}
              placeholderTextColor={colors.textMuted}
              style={inputStyle}
            />
          </View>

          <View
            style={[
              styles.qrPreviewBox,
              { backgroundColor: colors.surfaceAlt, borderColor: colors.border },
            ]}
          >
            <Text style={[styles.label, { color: colors.textSecondary }]}>
              {tr(
                language,
                'معاينة الباركود كما سيظهر على الإيصال:',
                'QR preview on receipt:'
              )}
            </Text>
            {(qrMode === 'upload' && qrImageUri) || (qrMode === 'auto' && previewQrValue) ? (
              <StoreQrCode
                value={qrMode === 'auto' ? previewQrValue : null}
                imageUri={qrMode === 'upload' ? qrImageUri : null}
                size={84}
                label={qrLabel || tr(language, 'امسح للتواصل مع المتجر', 'Scan to contact store')}
              />
            ) : (
              <Text style={[styles.helperText, { color: colors.textMuted, textAlign: 'center' }]}>
                {tr(
                  language,
                  'مكان الـ QR فارغ حالياً في الفواتير — ارفع صورة QR الخاصة بك ليظهر في كل الإيصالات تلقائياً.',
                  'QR spot is empty on receipts — upload your QR image to show it automatically.'
                )}
              </Text>
            )}
          </View>
        </View>

        {/* مكافآت العملاء (كاش باك / خصم تلقائي) */}
        <View style={cardStyle}>
          <View style={{ gap: 6 }}>
            <Text style={[styles.cardTitle, { color: colors.text }]}>
              {tr(language, '⭐ مكافآت العملاء (كاش باك / خصم)', '⭐ Customer Rewards (Cashback)')}
            </Text>
            <Text style={[styles.helperText, { color: colors.textMuted }]}>
              {tr(
                language,
                'اختياري: اختار نسبة واحدة والتطبيق يحسب كل حاجة لوحده.',
                'Optional: pick one percentage and the app calculates everything automatically.'
              )}
            </Text>
          </View>
          <View style={styles.themeRow}>
            <Pressable
              onPress={async () => {
                setLoyaltyEnabled(true);
                setLoyaltyEditing(true);
                await saveSettings({ loyaltyEnabled: true });
              }}
              style={[
                styles.themeBtn,
                {
                  backgroundColor: loyaltyEnabled ? colors.primary : colors.surfaceAlt,
                  borderColor: loyaltyEnabled ? colors.primary : colors.border,
                },
              ]}
            >
              <Text
                style={[
                  styles.themeBtnText,
                  { color: loyaltyEnabled ? '#FFFFFF' : colors.textSecondary },
                ]}
              >
                {tr(language, 'تشغيل', 'On')}
              </Text>
            </Pressable>
            <Pressable
              onPress={async () => {
                setLoyaltyEnabled(false);
                setLoyaltyEditing(false);
                await saveSettings({ loyaltyEnabled: false });
              }}
              style={[
                styles.themeBtn,
                {
                  backgroundColor: !loyaltyEnabled ? colors.dangerBg : colors.surfaceAlt,
                  borderColor: !loyaltyEnabled ? colors.danger : colors.border,
                },
              ]}
            >
              <Text
                style={[
                  styles.themeBtnText,
                  { color: !loyaltyEnabled ? colors.danger : colors.textSecondary },
                ]}
              >
                {tr(language, 'إيقاف', 'Off')}
              </Text>
            </Pressable>
          </View>

          {loyaltyEnabled ? (() => {
            const pctNum = Math.min(50, Math.max(0.5, parseAmount(loyaltyRewardPct) || 5));
            const sampleReward = Math.round((1000 * pctNum) / 100);
            const vDays = Math.max(1, Math.floor(parseAmount(loyaltyVoucherDays) || 30));
            const unitLabel = currency === 'SAR'
              ? tr(language, 'ريال', 'SAR')
              : currency === 'AED'
              ? tr(language, 'درهم', 'AED')
              : tr(language, 'جنيه', 'EGP');
            const applyPct = (val: number) => {
              const clamped = Math.min(50, Math.max(0.5, val));
              setLoyaltyRewardPct(String(clamped));
              setLoyaltyRedeemPoints('100');
              setLoyaltyRedeemValue('100');
              setLoyaltyEarnAmount(String(Number((100 / clamped).toFixed(2))));
            };
            const handleSaveLoyalty = async () => {
              const finalPct = Math.min(50, Math.max(0.5, parseAmount(loyaltyRewardPct) || 5));
              const earn = Number((100 / finalPct).toFixed(2));
              setLoyaltyRewardPct(String(finalPct));
              setLoyaltyEarnAmount(String(earn));
              setLoyaltyRedeemPoints('100');
              setLoyaltyRedeemValue('100');
              setLoyaltyVoucherDays(String(vDays));
              await saveSettings({
                loyaltyEnabled: true,
                loyaltyEarnAmount: earn,
                loyaltyRedeemPoints: 100,
                loyaltyRedeemValue: 100,
                loyaltyVoucherDays: vDays,
              });
              setLoyaltyEditing(false);
            };
            return loyaltyEditing ? (
              <View style={{ gap: 12, paddingTop: 6 }}>
                <View style={styles.field}>
                  <Text style={[styles.label, { color: colors.textSecondary }]}>
                    {tr(language, 'نسبة المكافأة من كل طلب', 'Reward % per order')}
                  </Text>
                  <View style={{ flexDirection: 'row', gap: 8 }}>
                    {[2, 5, 10].map((p) => {
                      const active = pctNum === p;
                      return (
                        <Pressable
                          key={p}
                          onPress={() => applyPct(p)}
                          style={{
                            flex: 1,
                            paddingVertical: 10,
                            borderRadius: RADIUS.md,
                            borderWidth: 1,
                            alignItems: 'center',
                            backgroundColor: active ? '#0E4439' : colors.surfaceAlt,
                            borderColor: active ? '#0E4439' : colors.border,
                          }}
                        >
                          <Text style={{ fontSize: 13, fontWeight: '800', color: active ? '#FFFFFF' : colors.text }}>
                            {p}%
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>
                  <TextInput
                    value={[2, 5, 10].includes(pctNum) ? '' : loyaltyRewardPct}
                    onChangeText={(txt) => {
                      setLoyaltyRewardPct(txt);
                      const raw = parseAmount(txt);
                      if (raw > 0) {
                        const clamped = Math.min(50, Math.max(0.5, raw));
                        setLoyaltyRedeemPoints('100');
                        setLoyaltyRedeemValue('100');
                        setLoyaltyEarnAmount(String(Number((100 / clamped).toFixed(2))));
                      }
                    }}
                    keyboardType="decimal-pad"
                    placeholder={tr(language, 'أو اكتب نسبة تانية (مثلاً 3)', 'Or enter custom % (e.g. 3)')}
                    placeholderTextColor={colors.textMuted}
                    style={[inputStyle, { marginTop: 6 }]}
                  />
                </View>

                <View style={styles.field}>
                  <Text style={[styles.label, { color: colors.textSecondary }]}>
                    {tr(language, 'صلاحية قسيمة الخصم', 'Discount voucher validity')}
                  </Text>
                  <View style={{ flexDirection: 'row', gap: 6 }}>
                    {[15, 30, 60, 90].map((d) => {
                      const active = vDays === d;
                      return (
                        <Pressable
                          key={d}
                          onPress={() => setLoyaltyVoucherDays(String(d))}
                          style={{
                            flex: 1,
                            paddingVertical: 8,
                            borderRadius: RADIUS.md,
                            borderWidth: 1,
                            alignItems: 'center',
                            backgroundColor: active ? '#0E4439' : colors.surfaceAlt,
                            borderColor: active ? '#0E4439' : colors.border,
                          }}
                        >
                          <Text style={{ fontSize: 12, fontWeight: '800', color: active ? '#FFFFFF' : colors.text }}>
                            {d} {tr(language, 'يوم', 'd')}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>
                </View>

                <View
                  style={{
                    borderRadius: RADIUS.md,
                    borderWidth: 1,
                    borderColor: '#A7F3D0',
                    backgroundColor: '#E6F4F1',
                    padding: 12,
                    gap: 4,
                  }}
                >
                  <Text style={{ fontSize: 12, fontWeight: '800', color: '#0E4439' }}>
                    {tr(language, '✓ التطبيق هيحسبها تلقائي:', '✓ Auto-calculated example:')}
                  </Text>
                  <Text style={{ fontSize: 12.5, fontWeight: '700', color: '#0E4439', lineHeight: 20 }}>
                    {tr(
                      language,
                      `العميل لما يشتري بـ 1,000 ${unitLabel} ياخد رصيد خصم ${sampleReward} ${unitLabel} لطلبه الجاي (صالح ${vDays} يوم).`,
                      `When a customer spends 1,000 ${unitLabel}, they earn ${sampleReward} ${unitLabel} off their next order (valid ${vDays} days).`
                    )}
                  </Text>
                </View>

                <Pressable
                  onPress={handleSaveLoyalty}
                  style={{
                    paddingVertical: 11,
                    borderRadius: RADIUS.md,
                    backgroundColor: '#0E4439',
                    alignItems: 'center',
                  }}
                >
                  <Text style={{ fontSize: 13, fontWeight: '800', color: '#FFFFFF' }}>
                    {tr(language, 'حفظ التعديلات', 'Save Changes')}
                  </Text>
                </Pressable>
              </View>
            ) : (
              <View
                style={{
                  borderRadius: RADIUS.md,
                  borderWidth: 1,
                  borderColor: colors.primaryLight,
                  backgroundColor: colors.primarySoft,
                  padding: 12,
                  gap: 6,
                }}
              >
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                  <Text style={{ fontSize: 12, fontWeight: '800', color: colors.primary }}>
                    {tr(language, '✓ المكافآت مفعّلة تلقائياً', '✓ Rewards active')}
                  </Text>
                  <Pressable
                    onPress={() => setLoyaltyEditing(true)}
                    style={{
                      backgroundColor: colors.surface,
                      borderWidth: 1,
                      borderColor: colors.primaryLight,
                      paddingHorizontal: 10,
                      paddingVertical: 4,
                      borderRadius: RADIUS.full,
                    }}
                  >
                    <Text style={{ fontSize: 11, fontWeight: '800', color: colors.primary }}>
                      {tr(language, '✏️ تعديل', '✏️ Edit')}
                    </Text>
                  </Pressable>
                </View>
                <Text style={{ fontSize: 12, color: colors.text, fontWeight: '700' }}>
                  {tr(
                    language,
                    `• نسبة المكافأة: ${pctNum}% (كل 1,000 ${unitLabel} = ${sampleReward} ${unitLabel} خصم)`,
                    `• Reward rate: ${pctNum}% (every 1,000 ${unitLabel} = ${sampleReward} ${unitLabel} off)`
                  )}
                </Text>
                <Text style={{ fontSize: 12, color: colors.text, fontWeight: '700' }}>
                  {tr(
                    language,
                    `• صلاحية قسيمة الخصم: ${vDays} يوم`,
                    `• Voucher validity: ${vDays} days`
                  )}
                </Text>
              </View>
            );
          })() : null}
        </View>

        {/* تصنيف العملاء (VIP والغائبين) */}
        <View style={cardStyle}>
          <View style={{ gap: 4 }}>
            <Text style={[styles.cardTitle, { color: colors.text }]}>
              {tr(language, '👥 تصنيف العملاء (VIP والغائبين)', '👥 Customer Segments (VIP & Inactive)')}
            </Text>
            <Text style={[styles.helperText, { color: colors.textMuted }]}>
              {tr(
                language,
                'حدد إمتى العميل ياخد علامة VIP وإمتى يتحسب غايب في صفحة العملاء.',
                'Choose when a customer becomes VIP or is marked inactive.'
              )}
            </Text>
          </View>

          {(() => {
            const vOrders = Math.max(2, Math.floor(parseAmount(vipMinOrders) || 2));
            const dDays = Math.max(1, Math.floor(parseAmount(dormantDays) || 45));
            const handleSaveSegments = async () => {
              setVipMinOrders(String(vOrders));
              setDormantDays(String(dDays));
              await saveSettings({
                vipMinOrders: vOrders,
                dormantDays: dDays,
              });
              setSegmentsEditing(false);
            };
            return segmentsEditing ? (
              <View style={{ gap: 12, paddingTop: 4 }}>
                <View style={styles.field}>
                  <Text style={[styles.label, { color: colors.textSecondary }]}>
                    {tr(language, 'عدد الطلبات ليصبح العميل VIP', 'Orders required for VIP')}
                  </Text>
                  <View style={{ flexDirection: 'row', gap: 6 }}>
                    {[2, 3, 5, 10].map((n) => {
                      const active = vOrders === n;
                      return (
                        <Pressable
                          key={n}
                          onPress={() => setVipMinOrders(String(n))}
                          style={{
                            flex: 1,
                            paddingVertical: 9,
                            borderRadius: RADIUS.md,
                            borderWidth: 1,
                            alignItems: 'center',
                            backgroundColor: active ? '#0E4439' : colors.surfaceAlt,
                            borderColor: active ? '#0E4439' : colors.border,
                          }}
                        >
                          <Text style={{ fontSize: 12.5, fontWeight: '800', color: active ? '#FFFFFF' : colors.text }}>
                            {n} {tr(language, 'طلبات', 'ord')}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>
                </View>

                <View style={styles.field}>
                  <Text style={[styles.label, { color: colors.textSecondary }]}>
                    {tr(language, 'عدد الأيام لاعتبار العميل غايب', 'Days before marked inactive')}
                  </Text>
                  <View style={{ flexDirection: 'row', gap: 6 }}>
                    {[30, 45, 60, 90].map((d) => {
                      const active = dDays === d;
                      return (
                        <Pressable
                          key={d}
                          onPress={() => setDormantDays(String(d))}
                          style={{
                            flex: 1,
                            paddingVertical: 9,
                            borderRadius: RADIUS.md,
                            borderWidth: 1,
                            alignItems: 'center',
                            backgroundColor: active ? '#0E4439' : colors.surfaceAlt,
                            borderColor: active ? '#0E4439' : colors.border,
                          }}
                        >
                          <Text style={{ fontSize: 12, fontWeight: '800', color: active ? '#FFFFFF' : colors.text }}>
                            {d} {tr(language, 'يوم', 'd')}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>
                </View>

                <Pressable
                  onPress={handleSaveSegments}
                  style={{
                    paddingVertical: 11,
                    borderRadius: RADIUS.md,
                    backgroundColor: '#0E4439',
                    alignItems: 'center',
                  }}
                >
                  <Text style={{ fontSize: 13, fontWeight: '800', color: '#FFFFFF' }}>
                    {tr(language, 'حفظ التعديلات', 'Save Changes')}
                  </Text>
                </Pressable>
              </View>
            ) : (
              <View
                style={{
                  borderRadius: RADIUS.md,
                  borderWidth: 1,
                  borderColor: colors.primaryLight,
                  backgroundColor: colors.primarySoft,
                  padding: 12,
                  gap: 6,
                }}
              >
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                  <Text style={{ fontSize: 12, fontWeight: '800', color: colors.primary }}>
                    {tr(language, '✓ الإعدادات مفعّلة', '✓ Rules active')}
                  </Text>
                  <Pressable
                    onPress={() => setSegmentsEditing(true)}
                    style={{
                      backgroundColor: colors.surface,
                      borderWidth: 1,
                      borderColor: colors.primaryLight,
                      paddingHorizontal: 10,
                      paddingVertical: 4,
                      borderRadius: RADIUS.full,
                    }}
                  >
                    <Text style={{ fontSize: 11, fontWeight: '800', color: colors.primary }}>
                      {tr(language, '✏️ تعديل', '✏️ Edit')}
                    </Text>
                  </Pressable>
                </View>
                <Text style={{ fontSize: 12, color: colors.text, fontWeight: '700' }}>
                  {tr(language, `• العميل VIP: ${vOrders} طلبات أو أكثر`, `• VIP customer: ${vOrders}+ orders`)}
                </Text>
                <Text style={{ fontSize: 12, color: colors.text, fontWeight: '700' }}>
                  {tr(language, `• العميل غايب: بعد ${dDays} يوم بدون طلب`, `• Inactive after: ${dDays} days without order`)}
                </Text>
              </View>
            );
          })()}
        </View>

        {/* التنبيهات والإشعارات */}
        <View style={cardStyle}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <Bell size={18} color={colors.primary} />
            <Text style={[styles.cardTitle, { color: colors.text }]}>
              {tr(language, 'التنبيهات والإشعارات', 'Alerts & Notifications')}
            </Text>
          </View>

          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
            <View style={{ flex: 1 }}>
              <Text style={{ fontSize: 13, fontWeight: '700', color: colors.text }}>
                {tr(language, 'تذكير مواعيد سداد الآجل', 'Credit due reminders')}
              </Text>
              <Text style={{ fontSize: 11, color: colors.textMuted }}>
                {tr(language, 'يعمل تلقائياً بدون إنترنت', 'Works offline automatically')}
              </Text>
            </View>
            <Switch
              value={notifPrefs.dueRemindersEnabled}
              onValueChange={(v) => void toggleNotifPref('dueRemindersEnabled', v)}
              trackColor={{ false: colors.borderStrong, true: colors.primary }}
              thumbColor="#FFFFFF"
            />
          </View>

          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
            <View style={{ flex: 1 }}>
              <Text style={{ fontSize: 13, fontWeight: '700', color: colors.text }}>
                {tr(language, 'تنبيه قرب نفاد المخزون', 'Low-stock alerts')}
              </Text>
              <Text style={{ fontSize: 11, color: colors.textMuted }}>
                {tr(language, 'مرة واحدة يومياً عند وصول الصنف للحد الأدنى', 'Once daily when stock runs low')}
              </Text>
            </View>
            <Switch
              value={notifPrefs.lowStockAlertsEnabled}
              onValueChange={(v) => void toggleNotifPref('lowStockAlertsEnabled', v)}
              trackColor={{ false: colors.borderStrong, true: colors.primary }}
              thumbColor="#FFFFFF"
            />
          </View>

          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
            <View style={{ flex: 1 }}>
              <Text style={{ fontSize: 13, fontWeight: '700', color: colors.text }}>
                {tr(language, 'إشعارات التحديثات والميزات', 'Updates & tips')}
              </Text>
              <Text style={{ fontSize: 11, color: colors.textMuted }}>
                {tr(language, 'رسائل مهمة وعروض من راس مالك', 'Important updates and offers from RasMalak')}
              </Text>
            </View>
            <Switch
              value={notifPrefs.announcementsEnabled}
              onValueChange={(v) => void toggleNotifPref('announcementsEnabled', v)}
              trackColor={{ false: colors.borderStrong, true: colors.primary }}
              thumbColor="#FFFFFF"
            />
          </View>
        </View>

        <Pressable
          onPress={handleSave}
          disabled={saving}
          style={[styles.saveBtn, { backgroundColor: colors.primary }, saving && { opacity: 0.6 }]}
        >
          <Save size={16} color={colors.textInverse} />
          <Text style={[styles.saveBtnText, { color: colors.textInverse }]}>
            {saving
              ? tr(language, 'جاري الحفظ...', 'Saving...')
              : tr(language, 'حفظ الإعدادات', 'Save Settings')}
          </Text>
        </Pressable>

        {/* دليل استخدام رَأْس مَالَك (PDF) */}
        <Pressable
          onPress={async () => {
            const url = 'https://moazelmahdy.github.io/rasmalak-app/rasmalak_brochure.pdf';
            try {
              await WebBrowser.openBrowserAsync(url, {
                toolbarColor: '#0E4439',
                controlsColor: '#E3C78A',
              });
            } catch {
              await Linking.openURL(url).catch(() => {
                Alert.alert(
                  tr(language, 'تعذر فتح الملف', 'Could not open PDF'),
                  tr(language, 'تأكد من الاتصال بالإنترنت وحاول مرة أخرى.', 'Check your internet connection and try again.')
                );
              });
            }
          }}
          style={[cardStyle, styles.accountShortcut]}
        >
          <View style={[styles.accountIcon, { backgroundColor: '#E6F2EE' }]}>
            <FileText size={20} color="#0E4439" />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={[styles.cardTitle, { color: colors.text }]}>
              {tr(language, 'دليل استخدام رَأْس مَالَك (PDF)', 'RasMalak User Guide (PDF)')}
            </Text>
            <Text style={[styles.accountSub, { color: colors.textMuted }]}>
              {tr(language, 'بروشور مصوّر من 7 صفحات — افتحه واحفظه أو شاركه', '7-page illustrated brochure — view, save & share')}
            </Text>
          </View>
          <ChevronLeft size={18} color={colors.textMuted} />
        </Pressable>

        {/* أدوات تجربة سريعة */}
        <View style={cardStyle}>
          <Text style={[styles.cardTitle, { color: colors.text }]}>
            {tr(language, 'أدوات الاختبار والبيانات المحلية', 'Test Tools & Local Data')}
          </Text>
          <Pressable
            onPress={handleSeedDemo}
            style={[styles.demoBtn, { backgroundColor: colors.primarySoft }]}
          >
            <Database size={16} color={colors.primary} />
            <Text style={[styles.demoBtnText, { color: colors.primary }]}>
              {tr(language, 'تحميل بيانات تجريبية للسوق المصري', 'Load Sample Demo Data')}
            </Text>
          </Pressable>
          <Pressable
            onPress={handleClearAll}
            style={[styles.clearBtn, { backgroundColor: colors.dangerBg }]}
          >
            <Trash2 size={16} color={colors.danger} />
            <Text style={[styles.clearBtnText, { color: colors.danger }]}>
              {tr(language, 'مسح كل بيانات المتجر', 'Clear All Store Data')}
            </Text>
          </Pressable>
        </View>

        <Text style={[styles.legal, { color: colors.textMuted }]}>{LEGAL_RECEIPT_NOTICE}</Text>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  scroll: { padding: SPACING.lg, gap: SPACING.md, paddingBottom: 40 },
  card: {
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    padding: SPACING.lg,
    gap: 12,
  },
  cardTitle: { fontSize: 15, fontWeight: '800' },
  helperText: { fontSize: 12, lineHeight: 18 },
  themeRow: { flexDirection: 'row', gap: 10 },
  themeBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 11,
    paddingHorizontal: 6,
    borderRadius: RADIUS.md,
    borderWidth: 1,
  },
  themeBtnText: { fontSize: 13, fontWeight: '800' },
  qrModeText: { fontSize: 11, fontWeight: '800', textAlign: 'center' },
  qrCardHeader: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  qrPreviewBox: {
    borderRadius: RADIUS.md,
    borderWidth: 1,
    padding: SPACING.md,
    alignItems: 'center',
    gap: 8,
  },
  accountShortcut: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  accountIcon: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  accountSub: { fontSize: 12, marginTop: 2 },
  planCard: {
    borderRadius: RADIUS.xl,
    padding: SPACING.lg,
    gap: 8,
  },
  planHeader: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  planTitle: { color: '#FFFFFF', fontSize: 16, fontWeight: '900', flex: 1 },
  planDesc: { color: '#CBD5E1', fontSize: 12, lineHeight: 19 },
  restoreBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 10,
    borderRadius: RADIUS.md,
    marginTop: 6,
  },
  restoreBtnText: { color: '#99F6E4', fontSize: 13, fontWeight: '800' },
  logoSection: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  logoPreviewWrap: { position: 'relative' },
  logoPreview: { width: 64, height: 64, borderRadius: 14 },
  logoRemoveBtn: {
    position: 'absolute',
    top: -6,
    right: -6,
    width: 22,
    height: 22,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },
  logoPlaceholder: {
    width: 64,
    height: 64,
    borderRadius: 14,
    borderWidth: 1,
    borderStyle: 'dashed',
    alignItems: 'center',
    justifyContent: 'center',
  },
  pickLogoBtn: {
    alignSelf: 'flex-start',
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: RADIUS.full,
    borderWidth: 1,
  },
  pickLogoText: { fontSize: 12, fontWeight: '800' },
  field: { gap: 6 },
  label: { fontSize: 12, fontWeight: '700' },
  input: {
    borderWidth: 1,
    borderRadius: RADIUS.md,
    paddingHorizontal: SPACING.md,
    paddingVertical: 10,
    fontSize: 14,
    textAlign: 'right',
  },
  currencyWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  currencyChip: {
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: RADIUS.full,
  },
  currencyText: { fontSize: 12, fontWeight: '700' },
  colorRow: { flexDirection: 'row', gap: 12 },
  colorDot: { width: 32, height: 32, borderRadius: 16 },
  saveBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    borderRadius: RADIUS.md,
    paddingVertical: 14,
  },
  saveBtnText: { fontSize: 14, fontWeight: '800' },
  demoBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    borderRadius: RADIUS.md,
    paddingVertical: 12,
  },
  demoBtnText: { fontSize: 13, fontWeight: '800' },
  clearBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    borderRadius: RADIUS.md,
    paddingVertical: 12,
  },
  clearBtnText: { fontSize: 13, fontWeight: '800' },
  legal: { fontSize: 11, textAlign: 'center', lineHeight: 18 },
});
