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

const SEGMENTS: { key: CustomerSegmentFilter; label: string }[] = [
  { key: 'all', label: 'كل العملاء' },
  { key: 'vip', label: 'VIP' },
  { key: 'dormant', label: 'غايبين +45ي' },
  { key: 'credit', label: 'عليهم آجل' },
  { key: 'returns', label: 'مرتجعات' },
];

const QUICK_TEMPLATES: { label: string; body: string }[] = [
  {
    label: 'عرض خاص',
    body: 'أهلاً {الاسم}، عاملين خصم خاص لعملائنا المميزين في {المتجر} لفترة محدودة! تحب تشوف التفاصيل؟',
  },
  {
    label: 'رجوع غايبين',
    body: 'وحشتنا يا {الاسم}! نزلنا تشكيلة جديدة في {المتجر} وفيه كود خصم بسيط ليك لو حابب تطلب.',
  },
  {
    label: 'منتج جديد',
    body: 'مساء الخير {الاسم}، وصلنا منتج جديد في {المتجر} وحبينا نبلغك أول واحد قبل ما يخلص!',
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
  const { settings, colors } = useApp();
  const storeName = settings?.storeName ?? 'المتجر';
  const currency = settings?.currency ?? 'EGP';

  const [segment, setSegment] = useState<CustomerSegmentFilter>('all');
  const [message, setMessage] = useState(QUICK_TEMPLATES[0].body);
  const [queueMode, setQueueMode] = useState(false);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [sentCount, setSentCount] = useState(0);

  const recipients = useMemo(() => {
    return customers.filter((c) => {
      if (!c.phone?.trim()) return false;
      if (segment === 'vip') return c.orderCount >= 2;
      if (segment === 'dormant') return c.daysSinceLastOrder !== null && c.daysSinceLastOrder >= 45;
      if (segment === 'returns') return c.returnCount >= 1;
      if (segment === 'credit') return c.totalDue > 0;
      return true;
    });
  }, [customers, segment]);

  const personalize = (name: string) =>
    message
      .replace(/\{الاسم\}/g, name)
      .replace(/\{المتجر\}/g, storeName);

  const resetAndClose = () => {
    setQueueMode(false);
    setCurrentIndex(0);
    setSentCount(0);
    onClose();
  };

  const handleStart = () => {
    if (recipients.length === 0) {
      Alert.alert('لا يوجد عملاء بأرقام', 'الشريحة المختارة مفيهاش عملاء عندهم رقم تليفون مسجّل.');
      return;
    }
    if (!message.trim()) {
      Alert.alert('اكتب الرسالة', 'اكتب نص رسالة الحملة الأول.');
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
      title="حملة واتساب سريعة"
      onClose={resetAndClose}
    >
      {!queueMode ? (
        <View style={{ gap: SPACING.md }}>
          <Text style={[styles.hint, { color: colors.textMuted }]}>
            اختار الشريحة واكتب رسالة واحدة فيها {'{الاسم}'}، والتطبيق هيجهزها لك واحد ورا التاني عبر واتساب العادي (بدون أي اشتراك ميتا).
          </Text>

          <Text style={[styles.label, { color: colors.textSecondary }]}>
            الشريحة المستهدفة ({recipients.length} عميل برقم)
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
                    {seg.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          <View style={styles.chipWrap}>
            <Pressable
              onPress={() => setMessage((m) => `${m} {الاسم}`)}
              style={[
                styles.varChip,
                { backgroundColor: colors.primarySoft, borderColor: colors.primaryLight },
              ]}
            >
              <Text style={[styles.varChipText, { color: colors.primary }]}>+ إدراج {'{الاسم}'}</Text>
            </Pressable>
            {QUICK_TEMPLATES.map((tpl) => (
              <Pressable
                key={tpl.label}
                onPress={() => setMessage(tpl.body)}
                style={[styles.tplChip, { backgroundColor: colors.surfaceAlt }]}
              >
                <Text style={[styles.chipText, { color: colors.textSecondary }]}>{tpl.label}</Text>
              </Pressable>
            ))}
          </View>

          <TextInput
            value={message}
            onChangeText={setMessage}
            multiline
            numberOfLines={4}
            placeholder="اكتب نص الرسالة..."
            placeholderTextColor={colors.textMuted}
            style={[
              styles.textarea,
              {
                backgroundColor: colors.surfaceAlt,
                borderColor: colors.borderStrong,
                color: colors.text,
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
              <Text style={[styles.previewTitle, { color: colors.success }]}>
                معاينة لأول عميل ({recipients[0].name}):
              </Text>
              <Text style={[styles.previewBody, { color: colors.text }]}>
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
              ابدأ الإرسال ({recipients.length} عميل)
            </Text>
          </Pressable>
        </View>
      ) : isFinished ? (
        <View style={styles.doneBox}>
          <CheckCircle2 size={46} color={colors.success} />
          <Text style={[styles.doneTitle, { color: colors.text }]}>خلصت الحملة بنجاح!</Text>
          <Text style={[styles.hint, { color: colors.textMuted, textAlign: 'center' }]}>
            فتحت واتساب لـ {sentCount} عميل من أصل {recipients.length}.
          </Text>
          <Pressable
            onPress={resetAndClose}
            style={[styles.primaryBtn, { backgroundColor: colors.primary, width: '100%' }]}
          >
            <Text style={[styles.primaryBtnText, { color: colors.textInverse }]}>إغلاق</Text>
          </Pressable>
        </View>
      ) : (
        <View style={{ gap: SPACING.md }}>
          <View style={styles.progressHeader}>
            <Text style={[styles.label, { color: colors.text }]}>
              العميل {currentIndex + 1} من {recipients.length}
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
            <Text style={[styles.queueName, { color: colors.text }]}>{currentCustomer?.name}</Text>
            <Text style={[styles.hint, { color: colors.textMuted }]}>{currentCustomer?.phone}</Text>
            <Text style={[styles.previewBody, { color: colors.text, marginTop: 8 }]}>
              {currentCustomer ? personalize(currentCustomer.name) : ''}
            </Text>
          </View>

          <Pressable
            onPress={handleSendCurrent}
            style={[styles.primaryBtn, { backgroundColor: '#15803D' }]}
          >
            <MessageCircle size={17} color="#FFFFFF" />
            <Text style={[styles.primaryBtnText, { color: '#FFFFFF' }]}>
              إرسال عبر واتساب والتالي
            </Text>
          </Pressable>

          <Pressable
            onPress={handleSkipCurrent}
            style={[styles.skipBtn, { backgroundColor: colors.surfaceAlt }]}
          >
            <SkipForward size={15} color={colors.textSecondary} />
            <Text style={[styles.chipText, { color: colors.textSecondary }]}>تخطي هذا العميل</Text>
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
