import React, { useEffect, useState } from 'react';
import {
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import * as SecureStore from 'expo-secure-store';
import { BarChart3, Cloud, Package, ShieldCheck, Sparkles, Store, TrendingUp } from 'lucide-react-native';
import { RADIUS, SPACING } from '@/config/theme';
import { useApp } from '@/context/AppContext';

const ONBOARDING_KEY = 'rasmalak_onboarding_done_v1';

async function getOnboardingDone(): Promise<boolean> {
  if (Platform.OS === 'web') {
    try {
      return typeof window !== 'undefined' && window.localStorage.getItem(ONBOARDING_KEY) === '1';
    } catch {
      return true;
    }
  }
  try {
    return (await SecureStore.getItemAsync(ONBOARDING_KEY)) === '1';
  } catch {
    return true;
  }
}

async function setOnboardingDone(): Promise<void> {
  if (Platform.OS === 'web') {
    try {
      if (typeof window !== 'undefined') window.localStorage.setItem(ONBOARDING_KEY, '1');
    } catch {
      // ignore
    }
    return;
  }
  try {
    await SecureStore.setItemAsync(ONBOARDING_KEY, '1');
  } catch {
    // ignore
  }
}

export function OnboardingModal() {
  const { ready, settings, colors, saveSettings } = useApp();
  const [visible, setVisible] = useState(false);
  const [step, setStep] = useState(0);
  const [storeName, setStoreName] = useState('');
  const [phone, setPhone] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!ready) return;
    let mounted = true;
    getOnboardingDone().then((done) => {
      if (!mounted || done) return;
      setStoreName(settings?.storeName && settings.storeName !== 'متجري' ? settings.storeName : '');
      setPhone(settings?.phone ?? '');
      setVisible(true);
    });
    return () => {
      mounted = false;
    };
  }, [ready, settings?.storeName, settings?.phone]);

  const finishOnboarding = async (saveStoreInfo: boolean) => {
    setSaving(true);
    try {
      if (saveStoreInfo) {
        const cleanName = storeName.trim();
        const cleanPhone = phone.trim();
        if (cleanName || cleanPhone) {
          await saveSettings({
            ...(cleanName ? { storeName: cleanName } : {}),
            ...(cleanPhone ? { phone: cleanPhone } : {}),
          });
        }
      }
      await setOnboardingDone();
      setVisible(false);
    } finally {
      setSaving(false);
    }
  };

  if (!visible) return null;

  return (
    <Modal visible={visible} animationType="fade" transparent statusBarTranslucent>
      <View style={styles.backdrop}>
        <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <View style={[styles.hero, { backgroundColor: colors.heroProfitBg }]}>
            <View style={styles.heroTop}>
              <Text style={styles.stepBadge}>خطوة {step + 1} من 3</Text>
              <Pressable onPress={() => finishOnboarding(false)} hitSlop={8}>
                <Text style={styles.skipText}>تخطي</Text>
              </Pressable>
            </View>
            <View style={styles.heroIconWrap}>
              {step === 0 ? (
                <Store size={28} color="#FFFFFF" />
              ) : step === 1 ? (
                <TrendingUp size={28} color="#FFFFFF" />
              ) : (
                <Cloud size={28} color="#FFFFFF" />
              )}
            </View>
            <Text style={styles.heroTitle}>
              {step === 0
                ? 'أهلاً بك في راس مالك 👋'
                : step === 1
                  ? 'أدِر تجارتك في 3 خطوات'
                  : 'بياناتك في أمان تام'}
            </Text>
            <Text style={styles.heroSub}>
              {step === 0
                ? 'نورتنا! شريكك الذكي لحماية رأس مالك وحساب صافي ربحك الحقيقي بكل بساطة.'
                : step === 1
                  ? 'كل حاجة مترتبة ببساطة بدون تعقيد برامج المحاسبة.'
                  : 'التطبيق شغال معاك بدون إنترنت في أي وقت.'}
            </Text>
          </View>

          <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
            {step === 0 ? (
              <View style={styles.formBlock}>
                <Text style={[styles.tipDesc, { color: colors.textSecondary, marginBottom: 6 }]}>
                  ابدأ بكتابة اسم متجرك ليظهر بشكل احترافي على فواتيرك وإيصالاتك:
                </Text>
                <Text style={[styles.label, { color: colors.text }]}>اسم متجرك (يظهر في الفواتير)</Text>
                <TextInput
                  value={storeName}
                  onChangeText={setStoreName}
                  placeholder="مثال: متجر النور"
                  placeholderTextColor={colors.textMuted}
                  style={[
                    styles.input,
                    { backgroundColor: colors.surfaceAlt, borderColor: colors.borderStrong, color: colors.text },
                  ]}
                  textAlign="right"
                />

                <Text style={[styles.label, { color: colors.text, marginTop: 8 }]}>
                  رقم الجوال / الواتساب (اختياري)
                </Text>
                <TextInput
                  value={phone}
                  onChangeText={setPhone}
                  placeholder="01xxxxxxxxx"
                  placeholderTextColor={colors.textMuted}
                  keyboardType="phone-pad"
                  style={[
                    styles.input,
                    { backgroundColor: colors.surfaceAlt, borderColor: colors.borderStrong, color: colors.text },
                  ]}
                  textAlign="right"
                />
              </View>
            ) : step === 1 ? (
              <View style={styles.listBlock}>
                <View style={[styles.tipRow, { backgroundColor: colors.surfaceAlt }]}>
                  <Package size={18} color={colors.primary} />
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.tipTitle, { color: colors.text }]}>1. أضف منتجاتك أو خدماتك في المخزون</Text>
                    <Text style={[styles.tipDesc, { color: colors.textSecondary }]}>
                      حدّد التكلفة وسعر البيع، والتطبيق يحسب رأس مالك وينبهك عند قرب نفاد الكمية.
                    </Text>
                  </View>
                </View>
                <View style={[styles.tipRow, { backgroundColor: colors.surfaceAlt }]}>
                  <TrendingUp size={18} color={colors.primary} />
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.tipTitle, { color: colors.text }]}>2. سجّل طلباتك وعروض الأسعار</Text>
                    <Text style={[styles.tipDesc, { color: colors.textSecondary }]}>
                      أصدر فواتير PDF احترافية بـ QR Code، وتابع العربون والمواعيد ونقاط الولاء.
                    </Text>
                  </View>
                </View>
                <View style={[styles.tipRow, { backgroundColor: colors.surfaceAlt }]}>
                  <BarChart3 size={18} color={colors.primary} />
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.tipTitle, { color: colors.text }]}>3. تابع صافي ربحك ومصاريفك لحظة بلحظة</Text>
                    <Text style={[styles.tipDesc, { color: colors.textSecondary }]}>
                      شوف مكسبك الصافي، أكثر المنتجات ربحاً، ومصاريف الشهر بوضوح.
                    </Text>
                  </View>
                </View>
              </View>
            ) : (
              <View style={styles.listBlock}>
                <View style={[styles.tipRow, { backgroundColor: colors.primarySoft }]}>
                  <ShieldCheck size={18} color={colors.primary} />
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.tipTitle, { color: colors.text }]}>نسخ احتياطي سحابي آمن</Text>
                    <Text style={[styles.tipDesc, { color: colors.textSecondary }]}>
                      من «الإعدادات ← حساب التاجر»، تقدر تحفظ آخر نسخة على السحابة وتستعيدها لو غيّرت موبايلك.
                    </Text>
                  </View>
                </View>
                <View style={[styles.tipRow, { backgroundColor: colors.surfaceAlt }]}>
                  <Sparkles size={18} color={colors.primary} />
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.tipTitle, { color: colors.text }]}>جاهز تبدأ تجارتك المنظمة؟</Text>
                    <Text style={[styles.tipDesc, { color: colors.textSecondary }]}>
                      اضغط «ابدأ الآن» وابدأ بأول منتج أو طلب في ثواني.
                    </Text>
                  </View>
                </View>
              </View>
            )}

            <View style={styles.dots}>
              {[0, 1, 2].map((i) => (
                <View
                  key={i}
                  style={[
                    styles.dot,
                    { backgroundColor: i === step ? colors.primary : colors.borderStrong },
                    i === step && { width: 18 },
                  ]}
                />
              ))}
            </View>

            <View style={styles.actions}>
              {step > 0 ? (
                <Pressable
                  onPress={() => setStep((s) => Math.max(0, s - 1))}
                  style={[styles.backBtn, { borderColor: colors.borderStrong }]}
                >
                  <Text style={[styles.backText, { color: colors.textSecondary }]}>السابق</Text>
                </Pressable>
              ) : null}

              <Pressable
                disabled={saving}
                onPress={() => {
                  if (step < 2) {
                    setStep((s) => s + 1);
                  } else {
                    finishOnboarding(true);
                  }
                }}
                style={[styles.nextBtn, { backgroundColor: colors.primary }, saving && { opacity: 0.6 }]}
              >
                <Text style={styles.nextText}>{step < 2 ? 'التالي' : 'ابدأ الآن 🚀'}</Text>
              </Pressable>
            </View>
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.65)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: SPACING.lg,
  },
  card: {
    width: '100%',
    maxWidth: 420,
    borderRadius: RADIUS.xl,
    borderWidth: 1,
    overflow: 'hidden',
  },
  hero: {
    padding: SPACING.lg,
    alignItems: 'center',
    gap: 8,
  },
  heroTop: {
    width: '100%',
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  stepBadge: {
    fontSize: 11,
    fontWeight: '800',
    color: '#CCFBF1',
    backgroundColor: 'rgba(255,255,255,0.14)',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: RADIUS.full,
  },
  skipText: {
    fontSize: 12,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  heroIconWrap: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: 'rgba(255,255,255,0.16)',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 4,
  },
  heroTitle: {
    fontSize: 19,
    fontWeight: '900',
    color: '#FFFFFF',
    textAlign: 'center',
  },
  heroSub: {
    fontSize: 12.5,
    color: '#E2E8F0',
    textAlign: 'center',
    lineHeight: 19,
  },
  body: {
    padding: SPACING.lg,
    gap: 16,
  },
  formBlock: {
    gap: 6,
  },
  label: {
    fontSize: 12.5,
    fontWeight: '800',
  },
  input: {
    borderWidth: 1,
    borderRadius: RADIUS.md,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
  },
  listBlock: {
    gap: 10,
  },
  tipRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    padding: 12,
    borderRadius: RADIUS.md,
  },
  tipTitle: {
    fontSize: 13.5,
    fontWeight: '800',
  },
  tipDesc: {
    fontSize: 12,
    lineHeight: 18,
    marginTop: 2,
  },
  dots: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 6,
  },
  dot: {
    width: 7,
    height: 7,
    borderRadius: 4,
  },
  actions: {
    flexDirection: 'row',
    gap: 10,
  },
  backBtn: {
    paddingVertical: 13,
    paddingHorizontal: 18,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  backText: {
    fontSize: 13.5,
    fontWeight: '800',
  },
  nextBtn: {
    flex: 1,
    paddingVertical: 13,
    borderRadius: RADIUS.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  nextText: {
    fontSize: 14,
    fontWeight: '900',
    color: '#FFFFFF',
  },
});
