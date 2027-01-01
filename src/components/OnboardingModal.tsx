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
import { BarChart3, Cloud, Globe, Package, ShieldCheck, Sparkles, Store, TrendingUp } from 'lucide-react-native';
import { RADIUS, SPACING } from '@/config/theme';
import { useApp } from '@/context/AppContext';
import { tr } from '@/utils/i18n';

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
  const { ready, settings, colors, saveSettings, language, setLanguage } = useApp();
  const isEn = language === 'en';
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
              <Text style={styles.stepBadge}>
                {tr(language, `خطوة ${step + 1} من 3`, `Step ${step + 1} of 3`)}
              </Text>
              <Pressable onPress={() => finishOnboarding(false)} hitSlop={8}>
                <Text style={styles.skipText}>{tr(language, 'تخطي', 'Skip')}</Text>
              </Pressable>
            </View>

            <View style={styles.langToggleWrap}>
              <Globe size={13} color="#CCFBF1" />
              <Pressable
                onPress={() => void setLanguage('ar')}
                style={[styles.langBtn, language === 'ar' && styles.langBtnActive]}
              >
                <Text style={[styles.langBtnText, language === 'ar' && styles.langBtnTextActive]}>
                  العربية
                </Text>
              </Pressable>
              <Pressable
                onPress={() => void setLanguage('en')}
                style={[styles.langBtn, language === 'en' && styles.langBtnActive]}
              >
                <Text style={[styles.langBtnText, language === 'en' && styles.langBtnTextActive]}>
                  English
                </Text>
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
                ? tr(language, 'أهلاً بك في راس مالك 👋', 'Welcome to RasMalak 👋')
                : step === 1
                  ? tr(language, 'أدِر تجارتك في 3 خطوات', 'Manage your business in 3 steps')
                  : tr(language, 'بياناتك في أمان تام', 'Your data stays safe')}
            </Text>
            <Text style={styles.heroSub}>
              {step === 0
                ? tr(
                    language,
                    'نورتنا! شريكك الذكي لحماية رأس مالك وحساب صافي ربحك الحقيقي بكل بساطة.',
                    'Your smart partner to protect your capital and track true net profit effortlessly.'
                  )
                : step === 1
                  ? tr(
                      language,
                      'كل حاجة مترتبة ببساطة بدون تعقيد برامج المحاسبة.',
                      'Everything organized simply without accounting complexity.'
                    )
                  : tr(
                      language,
                      'التطبيق شغال معاك بدون إنترنت في أي وقت.',
                      'Works offline anytime, with optional secure cloud backup.'
                    )}
            </Text>
          </View>

          <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
            {step === 0 ? (
              <View style={styles.formBlock}>
                <Text style={[styles.tipDesc, { color: colors.textSecondary, marginBottom: 6, textAlign: isEn ? 'left' : 'right' }]}>
                  {tr(
                    language,
                    'ابدأ بكتابة اسم متجرك ليظهر بشكل احترافي على فواتيرك وإيصالاتك:',
                    'Start by entering your store name to appear on your receipts and invoices:'
                  )}
                </Text>
                <Text style={[styles.label, { color: colors.text, textAlign: isEn ? 'left' : 'right' }]}>
                  {tr(language, 'اسم متجرك (يظهر في الفواتير)', 'Store name (shown on receipts)')}
                </Text>
                <TextInput
                  value={storeName}
                  onChangeText={setStoreName}
                  placeholder={tr(language, 'مثال: متجر النور', 'e.g. Al Noor Store')}
                  placeholderTextColor={colors.textMuted}
                  style={[
                    styles.input,
                    { backgroundColor: colors.surfaceAlt, borderColor: colors.borderStrong, color: colors.text },
                  ]}
                  textAlign={isEn ? 'left' : 'right'}
                />

                <Text style={[styles.label, { color: colors.text, marginTop: 8, textAlign: isEn ? 'left' : 'right' }]}>
                  {tr(language, 'رقم الجوال / الواتساب (اختياري)', 'Phone / WhatsApp (optional)')}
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
                  textAlign={isEn ? 'left' : 'right'}
                />
              </View>
            ) : step === 1 ? (
              <View style={styles.listBlock}>
                <View style={[styles.tipRow, { backgroundColor: colors.surfaceAlt }]}>
                  <Package size={18} color={colors.primary} />
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.tipTitle, { color: colors.text, textAlign: isEn ? 'left' : 'right' }]}>
                      {tr(language, '1. أضف منتجاتك أو خدماتك في المخزون', '1. Add products or services to inventory')}
                    </Text>
                    <Text style={[styles.tipDesc, { color: colors.textSecondary, textAlign: isEn ? 'left' : 'right' }]}>
                      {tr(
                        language,
                        'حدّد التكلفة وسعر البيع، والتطبيق يحسب رأس مالك وينبهك عند قرب نفاد الكمية.',
                        'Set cost and selling price to track capital and get low-stock alerts.'
                      )}
                    </Text>
                  </View>
                </View>
                <View style={[styles.tipRow, { backgroundColor: colors.surfaceAlt }]}>
                  <TrendingUp size={18} color={colors.primary} />
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.tipTitle, { color: colors.text, textAlign: isEn ? 'left' : 'right' }]}>
                      {tr(language, '2. سجّل طلباتك وعروض الأسعار', '2. Create orders and price quotes')}
                    </Text>
                    <Text style={[styles.tipDesc, { color: colors.textSecondary, textAlign: isEn ? 'left' : 'right' }]}>
                      {tr(
                        language,
                        'أصدر فواتير PDF احترافية بـ QR Code، وتابع العربون والمواعيد ونقاط الولاء.',
                        'Issue PDF receipts with QR codes, track deposits, reminders, and loyalty points.'
                      )}
                    </Text>
                  </View>
                </View>
                <View style={[styles.tipRow, { backgroundColor: colors.surfaceAlt }]}>
                  <BarChart3 size={18} color={colors.primary} />
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.tipTitle, { color: colors.text, textAlign: isEn ? 'left' : 'right' }]}>
                      {tr(language, '3. تابع صافي ربحك ومصاريفك لحظة بلحظة', '3. Track net profit & expenses live')}
                    </Text>
                    <Text style={[styles.tipDesc, { color: colors.textSecondary, textAlign: isEn ? 'left' : 'right' }]}>
                      {tr(
                        language,
                        'شوف مكسبك الصافي، أكثر المنتجات ربحاً، ومصاريف الشهر بوضوح.',
                        'See clear net profit, top-performing items, and monthly expenses.'
                      )}
                    </Text>
                  </View>
                </View>
              </View>
            ) : (
              <View style={styles.listBlock}>
                <View style={[styles.tipRow, { backgroundColor: colors.primarySoft }]}>
                  <ShieldCheck size={18} color={colors.primary} />
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.tipTitle, { color: colors.text, textAlign: isEn ? 'left' : 'right' }]}>
                      {tr(language, 'نسخ احتياطي سحابي آمن', 'Secure cloud backup')}
                    </Text>
                    <Text style={[styles.tipDesc, { color: colors.textSecondary, textAlign: isEn ? 'left' : 'right' }]}>
                      {tr(
                        language,
                        'من «الإعدادات ← حساب التاجر»، تقدر تحفظ آخر نسخة على السحابة وتستعيدها لو غيّرت موبايلك.',
                        'From Settings → Merchant Account, save your latest backup and restore it anytime.'
                      )}
                    </Text>
                  </View>
                </View>
                <View style={[styles.tipRow, { backgroundColor: colors.surfaceAlt }]}>
                  <Sparkles size={18} color={colors.primary} />
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.tipTitle, { color: colors.text, textAlign: isEn ? 'left' : 'right' }]}>
                      {tr(language, 'جاهز تبدأ تجارتك المنظمة؟', 'Ready to grow your business?')}
                    </Text>
                    <Text style={[styles.tipDesc, { color: colors.textSecondary, textAlign: isEn ? 'left' : 'right' }]}>
                      {tr(
                        language,
                        'اضغط «ابدأ الآن» وابدأ بأول منتج أو طلب في ثواني.',
                        'Tap Get Started and add your first product or order in seconds.'
                      )}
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
                  <Text style={[styles.backText, { color: colors.textSecondary }]}>
                    {tr(language, 'السابق', 'Back')}
                  </Text>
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
                <Text style={styles.nextText}>
                  {step < 2
                    ? tr(language, 'التالي', 'Next')
                    : tr(language, 'ابدأ الآن 🚀', 'Get Started 🚀')}
                </Text>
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
  langToggleWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: 'rgba(255,255,255,0.14)',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: RADIUS.full,
    marginTop: 2,
  },
  langBtn: {
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: RADIUS.full,
  },
  langBtnActive: {
    backgroundColor: '#FFFFFF',
  },
  langBtnText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#CCFBF1',
  },
  langBtnTextActive: {
    color: '#0D6B63',
    fontWeight: '800',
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
