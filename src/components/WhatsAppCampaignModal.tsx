import React, { useMemo, useState } from 'react';
import {
  Alert,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { CheckCircle2, MessageCircle, Play, SkipForward } from 'lucide-react-native';
import { AppModal } from '@/components/AppModal';
import { RADIUS, SPACING } from '@/config/theme';
import { useApp } from '@/context/AppContext';
import type { CustomerSegmentFilter } from '@/db/repositories/customersRepo';
import { openWhatsAppMessage } from '@/services/whatsapp';
import type { CustomerWithMetrics } from '@/types/models';
import { tr } from '@/utils/i18n';

const SEGMENTS: { key: CustomerSegmentFilter; ar: string; en: string }[] = [
  { key: 'all', ar: 'كل العملاء', en: 'All Customers' },
  { key: 'vip', ar: 'VIP', en: 'VIP' },
  { key: 'dormant', ar: 'غايبين +45ي', en: 'Inactive 45d+' },
  { key: 'credit', ar: 'عليهم آجل', en: 'With Credit Due' },
  { key: 'returns', ar: 'مرتجعات', en: 'Returns' },
];

const QUICK_TEMPLATES: { arLabel: string; enLabel: string; arBody: string; enBody: string }[] = [
  {
    arLabel: 'عرض خاص',
    enLabel: 'Special Offer',
    arBody: 'أهلاً {الاسم}، عاملين خصم خاص لعملائنا المميزين في {المتجر} لفترة محدودة! تحب تشوف التفاصيل؟',
    enBody: 'Hi {name}, we have a special limited-time discount for our valued customers at {store}! Would you like the details?',
  },
  {
    arLabel: 'رجوع غايبين',
    enLabel: 'Win Back',
    arBody: 'وحشتنا يا {الاسم}! نزلنا تشكيلة جديدة في {المتجر} وفيه كود خصم بسيط ليك لو حابب تطلب.',
    enBody: 'We missed you {name}! We just launched new arrivals at {store} and have a small discount code if you would like to order.',
  },
  {
    arLabel: 'منتج جديد',
    enLabel: 'New Arrival',
    arBody: 'مساء الخير {الاسم}، وصلنا منتج جديد في {المتجر} وحبينا نبلغك أول واحد قبل ما يخلص!',
    enBody: 'Hello {name}, a new product just arrived at {store} and we wanted to let you know first before it sells out!',
  },
];

interface WhatsAppCampaignModalProps {
  visible: boolean;
  onClose: () => void;
  customers: CustomerWithMetrics[];
}

export function WhatsAppCampaignModal({
  visible,
  onClose,
  customers,
}: WhatsAppCampaignModalProps) {
  const { settings, colors, language } = useApp();
  const isEn = language === 'en';
  const storeName = settings?.storeName ?? tr(language, 'المتجر', 'Store');
  const currency = settings?.currency ?? 'EGP';
  const vipMinOrders = settings?.vipMinOrders ?? 2;
  const dormantDays = settings?.dormantDays ?? 45;

  const [segment, setSegment] = useState<CustomerSegmentFilter>('all');
  const [message, setMessage] = useState(
    isEn ? QUICK_TEMPLATES[0].enBody : QUICK_TEMPLATES[0].arBody
  );
  const [queueMode, setQueueMode] = useState(false);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [sentCount, setSentCount] = useState(0);

  const recipients = useMemo(() => {
    return customers.filter((c) => {
      if (!c.phone?.trim()) return false;
      if (segment === 'vip') return c.orderCount >= vipMinOrders;
      if (segment === 'dormant') return c.daysSinceLastOrder !== null && c.daysSinceLastOrder >= dormantDays;
      if (segment === 'returns') return c.returnCount >= 1;
      if (segment === 'credit') return c.totalDue > 0;
      return true;
    });
  }, [customers, segment, vipMinOrders, dormantDays]);

  const nameToken = isEn ? '{name}' : '{الاسم}';

  const personalize = (name: string) =>
    message
      .replace(/\{الاسم\}/g, name)
      .replace(/\{name\}/gi, name)
      .replace(/\{المتجر\}/g, storeName)
      .replace(/\{store\}/gi, storeName);

  const resetAndClose = () => {
    setQueueMode(false);
    setCurrentIndex(0);
    setSentCount(0);
    onClose();
  };

  const handleStart = () => {
    if (recipients.length === 0) {
      Alert.alert(
        tr(language, 'لا يوجد عملاء بأرقام', 'No customers with phone numbers'),
        tr(
          language,
          'الشريحة المختارة مفيهاش عملاء عندهم رقم تليفون مسجّل.',
          'The selected segment has no customers with a saved phone number.'
        )
      );
      return;
    }
    if (!message.trim()) {
      Alert.alert(
        tr(language, 'اكتب الرسالة', 'Enter message'),
        tr(language, 'اكتب نص رسالة الحملة الأول.', 'Please enter the campaign message first.')
      );
      return;
    }
    setCurrentIndex(0);
    setSentCount(0);
    setQueueMode(true);
  };

  const currentCustomer = recipients[currentIndex];
  const isFinished = queueMode && currentIndex >= recipients.length;
  const progressPct =
    recipients.length > 0 ? Math.min(100, Math.round((currentIndex / recipients.length) * 100)) : 0;

  const handleSendCurrent = async () => {
    if (!currentCustomer) return;
    await openWhatsAppMessage({
      phone: currentCustomer.phone,
      message: personalize(currentCustomer.name),
      currency,
    });
    setSentCount((s) => s + 1);
    setCurrentIndex((i) => i + 1);
  };

  const handleSkipCurrent = () => {
    setCurrentIndex((i) => i + 1);
  };

  return (
    <AppModal
      visible={visible}
      title={tr(language, 'حملة واتساب سريعة', 'Quick WhatsApp Campaign')}
      onClose={resetAndClose}
    >
      {!queueMode ? (
        <View style={{ gap: SPACING.md }}>
          <Text style={[styles.hint, { color: colors.textMuted, textAlign: isEn ? 'left' : 'right' }]}>
            {tr(
              language,
              'اختار الشريحة واكتب رسالة واحدة فيها {الاسم}، والتطبيق هيجهزها لك واحد ورا التاني عبر واتساب العادي (بدون أي اشتراك ميتا).',
              'Choose a segment and write one message with {name}. The app will prepare it one by one via regular WhatsApp (no Meta subscription needed).'
            )}
          </Text>

          <Text style={[styles.label, { color: colors.textSecondary, textAlign: isEn ? 'left' : 'right' }]}>
            {tr(
              language,
              `الشريحة المستهدفة (${recipients.length} عميل برقم)`,
              `Target segment (${recipients.length} with phone)`
            )}
          </Text>
          <View style={styles.chipWrap}>
            {SEGMENTS.map((seg) => {
              const active = segment === seg.key;
              return (
                <Pressable
                  key={seg.key}
                  onPress={() => setSegment(seg.key)}
                  style={[
                    styles.chip,
                    { backgroundColor: active ? colors.primary : colors.surfaceAlt },
                  ]}
                >
                  <Text
                    style={[
                      styles.chipText,
                      { color: active ? colors.textInverse : colors.textSecondary },
                    ]}
                  >
                    {seg.key === 'dormant'
                      ? tr(language, `غايبين +${dormantDays}ي`, `Inactive ${dormantDays}d+`)
                      : tr(language, seg.ar, seg.en)}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          <View style={styles.chipWrap}>
            <Pressable
              onPress={() => setMessage((m) => `${m} ${nameToken}`)}
              style={[
                styles.varChip,
                { backgroundColor: colors.primarySoft, borderColor: colors.primaryLight },
              ]}
            >
              <Text style={[styles.varChipText, { color: colors.primary }]}>
                {tr(language, '+ إدراج {الاسم}', '+ Insert {name}')}
              </Text>
            </Pressable>
            {QUICK_TEMPLATES.map((tpl) => (
              <Pressable
                key={tpl.enLabel}
                onPress={() => setMessage(isEn ? tpl.enBody : tpl.arBody)}
                style={[styles.tplChip, { backgroundColor: colors.surfaceAlt }]}
              >
                <Text style={[styles.chipText, { color: colors.textSecondary }]}>
                  {tr(language, tpl.arLabel, tpl.enLabel)}
                </Text>
              </Pressable>
            ))}
          </View>

          <TextInput
            value={message}
            onChangeText={setMessage}
            multiline
            numberOfLines={4}
            placeholder={tr(language, 'اكتب نص الرسالة...', 'Write your message...')}
            placeholderTextColor={colors.textMuted}
            style={[
              styles.textarea,
              {
                backgroundColor: colors.surfaceAlt,
                borderColor: colors.borderStrong,
                color: colors.text,
                textAlign: isEn ? 'left' : 'right',
              },
            ]}
          />

          {recipients.length > 0 ? (
            <View
              style={[
                styles.previewBox,
                { backgroundColor: colors.successBg, borderColor: colors.success },
              ]}
            >
              <Text style={[styles.previewTitle, { color: colors.success, textAlign: isEn ? 'left' : 'right' }]}>
                {tr(
                  language,
                  `معاينة لأول عميل (${recipients[0].name}):`,
                  `Preview for first customer (${recipients[0].name}):`
                )}
              </Text>
              <Text style={[styles.previewBody, { color: colors.text, textAlign: isEn ? 'left' : 'right' }]}>
                {personalize(recipients[0].name)}
              </Text>
            </View>
          ) : null}

          <Pressable
            onPress={handleStart}
            style={[styles.primaryBtn, { backgroundColor: colors.primary }]}
          >
            <Play size={16} color={colors.textInverse} />
            <Text style={[styles.primaryBtnText, { color: colors.textInverse }]}>
              {tr(
                language,
                `ابدأ الإرسال (${recipients.length} عميل)`,
                `Start Sending (${recipients.length})`
              )}
            </Text>
          </Pressable>
        </View>
      ) : isFinished ? (
        <View style={styles.doneBox}>
          <CheckCircle2 size={46} color={colors.success} />
          <Text style={[styles.doneTitle, { color: colors.text }]}>
            {tr(language, 'خلصت الحملة بنجاح!', 'Campaign completed!')}
          </Text>
          <Text style={[styles.hint, { color: colors.textMuted, textAlign: 'center' }]}>
            {tr(
              language,
              `فتحت واتساب لـ ${sentCount} عميل من أصل ${recipients.length}.`,
              `Opened WhatsApp for ${sentCount} of ${recipients.length} customers.`
            )}
          </Text>
          <Pressable
            onPress={resetAndClose}
            style={[styles.primaryBtn, { backgroundColor: colors.primary, width: '100%' }]}
          >
            <Text style={[styles.primaryBtnText, { color: colors.textInverse }]}>
              {tr(language, 'إغلاق', 'Close')}
            </Text>
          </Pressable>
        </View>
      ) : (
        <View style={{ gap: SPACING.md }}>
          <View style={styles.progressHeader}>
            <Text style={[styles.label, { color: colors.text }]}>
              {tr(
                language,
                `العميل ${currentIndex + 1} من ${recipients.length}`,
                `Customer ${currentIndex + 1} of ${recipients.length}`
              )}
            </Text>
            <Text style={[styles.label, { color: colors.primary }]}>{progressPct}%</Text>
          </View>
          <View style={[styles.progressTrack, { backgroundColor: colors.surfaceAlt }]}>
            <View
              style={[
                styles.progressFill,
                { width: `${progressPct}%`, backgroundColor: colors.primary },
              ]}
            />
          </View>

          <View
            style={[
              styles.queueCard,
              { backgroundColor: colors.surfaceAlt, borderColor: colors.border },
            ]}
          >
            <Text style={[styles.queueName, { color: colors.text, textAlign: isEn ? 'left' : 'right' }]}>
              {currentCustomer?.name}
            </Text>
            <Text style={[styles.hint, { color: colors.textMuted, textAlign: isEn ? 'left' : 'right' }]}>
              {currentCustomer?.phone}
            </Text>
            <Text style={[styles.previewBody, { color: colors.text, marginTop: 8, textAlign: isEn ? 'left' : 'right' }]}>
              {currentCustomer ? personalize(currentCustomer.name) : ''}
            </Text>
          </View>

          <Pressable
            onPress={handleSendCurrent}
            style={[styles.primaryBtn, { backgroundColor: '#15803D' }]}
          >
            <MessageCircle size={17} color="#FFFFFF" />
            <Text style={[styles.primaryBtnText, { color: '#FFFFFF' }]}>
              {tr(language, 'إرسال عبر واتساب والتالي', 'Send via WhatsApp & Next')}
            </Text>
          </Pressable>

          <Pressable
            onPress={handleSkipCurrent}
            style={[styles.skipBtn, { backgroundColor: colors.surfaceAlt }]}
          >
            <SkipForward size={15} color={colors.textSecondary} />
            <Text style={[styles.chipText, { color: colors.textSecondary }]}>
              {tr(language, 'تخطي هذا العميل', 'Skip this customer')}
            </Text>
          </Pressable>
        </View>
      )}
    </AppModal>
  );
}

const styles = StyleSheet.create({
  hint: { fontSize: 12, lineHeight: 18 },
  label: { fontSize: 13, fontWeight: '700' },
  chipWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 7 },
  chip: { paddingHorizontal: 12, paddingVertical: 7, borderRadius: RADIUS.full },
  varChip: { paddingHorizontal: 11, paddingVertical: 6, borderRadius: RADIUS.full, borderWidth: 1 },
  varChipText: { fontSize: 12, fontWeight: '800' },
  tplChip: { paddingHorizontal: 11, paddingVertical: 6, borderRadius: RADIUS.full },
  chipText: { fontSize: 12, fontWeight: '700' },
  textarea: {
    borderWidth: 1,
    borderRadius: RADIUS.md,
    padding: SPACING.md,
    minHeight: 96,
    fontSize: 14,
    textAlign: 'right',
    textAlignVertical: 'top',
  },
  previewBox: { borderWidth: 1, borderRadius: RADIUS.md, padding: SPACING.md, gap: 4 },
  previewTitle: { fontSize: 11, fontWeight: '800' },
  previewBody: { fontSize: 13, lineHeight: 20 },
  primaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 13,
    borderRadius: RADIUS.md,
  },
  primaryBtnText: { fontSize: 14, fontWeight: '800' },
  progressHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  progressTrack: { height: 8, borderRadius: RADIUS.full, overflow: 'hidden' },
  progressFill: { height: '100%', borderRadius: RADIUS.full },
  queueCard: { borderWidth: 1, borderRadius: RADIUS.lg, padding: SPACING.md },
  queueName: { fontSize: 16, fontWeight: '900' },
  skipBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 11,
    borderRadius: RADIUS.md,
  },
  doneBox: { alignItems: 'center', paddingVertical: SPACING.lg, gap: 12 },
  doneTitle: { fontSize: 18, fontWeight: '900' },
});
