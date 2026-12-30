import React, { useState } from 'react';
import {
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Crown, Database, RefreshCw, Save, Trash2 } from 'lucide-react-native';
import { CURRENCY_LIST, type CurrencyCode } from '@/config/currencies';
import { LEGAL_RECEIPT_NOTICE, PLAN_CONFIG } from '@/config/plans';
import { BRAND_COLOR_PRESETS, COLORS, RADIUS, SPACING } from '@/config/theme';
import { useApp } from '@/context/AppContext';
import { clearAllBusinessData, seedDemoData } from '@/db/seedDemoData';
import { restoreProPurchases } from '@/services/subscriptions';
import { parseAmount } from '@/utils/format';

export default function SettingsScreen() {
  const { settings, subscription, saveSettings, triggerRefresh } = useApp();

  const [storeName, setStoreName] = useState(settings?.storeName ?? 'متجر راس مالك');
  const [phone, setPhone] = useState(settings?.phone ?? '');
  const [currency, setCurrency] = useState<CurrencyCode>(settings?.currency ?? 'SAR');
  const [brandColor, setBrandColor] = useState(settings?.brandColor ?? COLORS.primary);
  const [openingCash, setOpeningCash] = useState(String(settings?.openingCash ?? 0));
  const [returnPolicy, setReturnPolicy] = useState(settings?.returnPolicy ?? '');
  const [saving, setSaving] = useState(false);

  const handleSave = async () => {
    setSaving(true);
    try {
      await saveSettings({
        storeName,
        phone,
        currency,
        brandColor,
        openingCash: parseAmount(openingCash),
        returnPolicy,
      });
      Alert.alert('تم الحفظ', 'تم تحديث إعدادات متجرك بنجاح.');
    } catch {
      Alert.alert('خطأ', 'تعذر حفظ الإعدادات.');
    } finally {
      setSaving(false);
    }
  };

  const handleSeedDemo = async () => {
    try {
      await seedDemoData();
      triggerRefresh();
      Alert.alert('تم التحميل', 'تمت إضافة بيانات تجريبية (منتجات، عملاء، طلبات، ومصاريف).');
    } catch (err) {
      Alert.alert('تنبيه', err instanceof Error ? err.message : 'تعذر تحميل البيانات.');
    }
  };

  const handleClearAll = () => {
    Alert.alert(
      'مسح كل البيانات',
      'هل أنت متأكد من مسح كل المنتجات والطلبات والعملاء والمصاريف؟',
      [
        { text: 'إلغاء', style: 'cancel' },
        {
          text: 'مسح نهائي',
          style: 'destructive',
          onPress: async () => {
            await clearAllBusinessData();
            triggerRefresh();
            Alert.alert('تم المسح', 'تم تفريغ قاعدة البيانات المحلية.');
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
    Alert.alert('حالة الاشتراك', res.message);
  };

  return (
    <ScrollView contentContainerStyle={styles.scroll}>
      {/* كارت الباقة والتجربة */}
      <View style={styles.planCard}>
        <View style={styles.planHeader}>
          <Crown size={20} color={COLORS.accent} />
          <Text style={styles.planTitle}>
            {subscription?.tier === 'pro'
              ? 'أنت على باقة Pro (مفعّلة)'
              : subscription?.isTrialActive
                ? `تجربة Pro مجانية — متبقي ${subscription.trialDaysRemaining} يوم`
                : 'الباقة المجانية'}
          </Text>
        </View>
        <Text style={styles.planDesc}>
          المجاني: {PLAN_CONFIG.limits.free.maxMonthlyInvoices} فواتير/شهر (المحذوفة لا تُخصم) •{' '}
          {PLAN_CONFIG.limits.free.maxCatalogItems} منتجات/خدمات • قالب واحد بعلامة مائية • أرباح الشهر الحالي.
        </Text>
        <Text style={styles.planDesc}>
          Pro: كل المميزات بلا حدود • 3 قوالب بدون علامة مائية • كل الشهور والسنين • حملات واتساب سريعة.
        </Text>

        <Pressable onPress={handleRestore} style={styles.restoreBtn}>
          <RefreshCw size={15} color={COLORS.primary} />
          <Text style={styles.restoreBtnText}>استعادة اشتراك المتجر (RevenueCat)</Text>
        </Pressable>
      </View>

      {/* بيانات المتجر */}
      <View style={styles.card}>
        <Text style={styles.cardTitle}>بيانات المتجر والعملة</Text>

        <View style={styles.field}>
          <Text style={styles.label}>اسم المتجر / المشروع</Text>
          <TextInput value={storeName} onChangeText={setStoreName} style={styles.input} />
        </View>

        <View style={styles.field}>
          <Text style={styles.label}>رقم تليفون المتجر (واتساب)</Text>
          <TextInput
            value={phone}
            onChangeText={setPhone}
            keyboardType="phone-pad"
            placeholder="مثال: 0551234567 أو 01012345678"
            style={styles.input}
          />
        </View>

        <View style={styles.field}>
          <Text style={styles.label}>العملة</Text>
          <View style={styles.currencyWrap}>
            {CURRENCY_LIST.map((c) => {
              const active = currency === c.code;
              return (
                <Pressable
                  key={c.code}
                  onPress={() => setCurrency(c.code)}
                  style={[styles.currencyChip, active && styles.currencyChipActive]}
                >
                  <Text
                    style={[styles.currencyText, active && styles.currencyTextActive]}
                  >
                    {c.symbol} — {c.nameAr}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>

        <View style={styles.field}>
          <Text style={styles.label}>الكاش الافتتاحي (لحساب توتال رأس المال)</Text>
          <TextInput
            value={openingCash}
            onChangeText={setOpeningCash}
            keyboardType="decimal-pad"
            placeholder="0"
            style={styles.input}
          />
        </View>

        <View style={styles.field}>
          <Text style={styles.label}>لون البراند (يظهر في الإيصال في Pro)</Text>
          <View style={styles.colorRow}>
            {BRAND_COLOR_PRESETS.map((hex) => (
              <Pressable
                key={hex}
                onPress={() => setBrandColor(hex)}
                style={[
                  styles.colorDot,
                  { backgroundColor: hex },
                  brandColor === hex && styles.colorDotActive,
                ]}
              />
            ))}
          </View>
        </View>

        <View style={styles.field}>
          <Text style={styles.label}>سياسة الاستبدال والاسترجاع</Text>
          <TextInput
            value={returnPolicy}
            onChangeText={setReturnPolicy}
            multiline
            numberOfLines={3}
            style={[styles.input, { minHeight: 74, textAlignVertical: 'top' }]}
          />
        </View>

        <Pressable
          onPress={handleSave}
          disabled={saving}
          style={[styles.saveBtn, saving && { opacity: 0.6 }]}
        >
          <Save size={16} color={COLORS.textInverse} />
          <Text style={styles.saveBtnText}>{saving ? 'جاري الحفظ...' : 'حفظ الإعدادات'}</Text>
        </Pressable>
      </View>

      {/* أدوات تجربة سريعة */}
      <View style={styles.card}>
        <Text style={styles.cardTitle}>أدوات الاختبار والبيانات المحلية</Text>
        <Pressable onPress={handleSeedDemo} style={styles.demoBtn}>
          <Database size={16} color={COLORS.primary} />
          <Text style={styles.demoBtnText}>تحميل بيانات تجريبية جاهزة</Text>
        </Pressable>
        <Pressable onPress={handleClearAll} style={styles.clearBtn}>
          <Trash2 size={16} color={COLORS.danger} />
          <Text style={styles.clearBtnText}>مسح كل بيانات المتجر</Text>
        </Pressable>
      </View>

      <Text style={styles.legal}>{LEGAL_RECEIPT_NOTICE}</Text>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scroll: { padding: SPACING.lg, gap: SPACING.md, backgroundColor: COLORS.bg, paddingBottom: 40 },
  planCard: {
    backgroundColor: COLORS.secondary,
    borderRadius: RADIUS.xl,
    padding: SPACING.lg,
    gap: 8,
  },
  planHeader: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  planTitle: { color: COLORS.textInverse, fontSize: 16, fontWeight: '900', flex: 1 },
  planDesc: { color: '#CBD5E1', fontSize: 12, lineHeight: 19 },
  restoreBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: COLORS.primarySoft,
    paddingVertical: 10,
    borderRadius: RADIUS.md,
    marginTop: 6,
  },
  restoreBtnText: { color: COLORS.primary, fontSize: 13, fontWeight: '800' },
  card: {
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: SPACING.lg,
    gap: 12,
  },
  cardTitle: { fontSize: 15, fontWeight: '800', color: COLORS.text },
  field: { gap: 6 },
  label: { fontSize: 12, fontWeight: '700', color: COLORS.textSecondary },
  input: {
    backgroundColor: COLORS.bg,
    borderWidth: 1,
    borderColor: COLORS.borderStrong,
    borderRadius: RADIUS.md,
    paddingHorizontal: SPACING.md,
    paddingVertical: 10,
    fontSize: 14,
    color: COLORS.text,
    textAlign: 'right',
  },
  currencyWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  currencyChip: {
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: RADIUS.full,
    backgroundColor: COLORS.surfaceAlt,
  },
  currencyChipActive: { backgroundColor: COLORS.primary },
  currencyText: { fontSize: 12, fontWeight: '700', color: COLORS.textSecondary },
  currencyTextActive: { color: COLORS.textInverse },
  colorRow: { flexDirection: 'row', gap: 12 },
  colorDot: { width: 32, height: 32, borderRadius: 16 },
  colorDotActive: { borderWidth: 3, borderColor: COLORS.text },
  saveBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: COLORS.primary,
    borderRadius: RADIUS.md,
    paddingVertical: 14,
    marginTop: 4,
  },
  saveBtnText: { color: COLORS.textInverse, fontSize: 14, fontWeight: '800' },
  demoBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: COLORS.primarySoft,
    borderRadius: RADIUS.md,
    paddingVertical: 12,
  },
  demoBtnText: { color: COLORS.primary, fontSize: 13, fontWeight: '800' },
  clearBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: COLORS.dangerBg,
    borderRadius: RADIUS.md,
    paddingVertical: 12,
  },
  clearBtnText: { color: COLORS.danger, fontSize: 13, fontWeight: '800' },
  legal: { fontSize: 11, color: COLORS.textMuted, textAlign: 'center', lineHeight: 18 },
});
