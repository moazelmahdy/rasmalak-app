import React, { type ComponentRef, useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { FileDown, Image as ImageIcon, Trash2 } from 'lucide-react-native';
import { LEGAL_RECEIPT_NOTICE, type InvoiceTemplateId } from '@/config/plans';
import { COLORS, RADIUS, SPACING } from '@/config/theme';
import { useApp } from '@/context/AppContext';
import { getOrderById, softDeleteOrder } from '@/db/repositories/ordersRepo';
import { exportReceiptAsPdf, shareReceiptViewAsPng } from '@/services/invoiceExport';
import type { Order } from '@/types/models';
import {
  formatMoney,
  formatShortDate,
  ORDER_STATUS_LABELS,
  PAYMENT_METHOD_LABELS,
  PAYMENT_TYPE_LABELS,
} from '@/utils/format';

const TEMPLATES: { id: InvoiceTemplateId; label: string; proOnly?: boolean }[] = [
  { id: 'whatsapp_card', label: 'بطاقة واتساب' },
  { id: 'boutique', label: 'فاخر بوتيك', proOnly: true },
  { id: 'corporate', label: 'رسمي شركات', proOnly: true },
];

export default function OrderDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const { settings, subscription, triggerRefresh } = useApp();
  const currency = settings?.currency ?? 'SAR';

  const [order, setOrder] = useState<Order | null>(null);
  const [loading, setLoading] = useState(true);
  const [template, setTemplate] = useState<InvoiceTemplateId>('whatsapp_card');
  const [exporting, setExporting] = useState(false);

  const receiptRef = useRef<ComponentRef<typeof View> | null>(null);

  const loadOrder = useCallback(async () => {
    if (!id) return;
    setLoading(true);
    try {
      const data = await getOrderById(Number(id));
      setOrder(data);
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    void loadOrder();
  }, [loadOrder]);

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color={COLORS.primary} />
      </View>
    );
  }

  if (!order || !settings) {
    return (
      <View style={styles.center}>
        <Text style={styles.notFound}>الطلب غير موجود.</Text>
      </View>
    );
  }

  const showWatermark = subscription?.limits.showWatermark ?? true;
  const brandColor = subscription?.limits.customBranding ? settings.brandColor : COLORS.primary;
  const headerBg =
    template === 'boutique'
      ? '#1E293B'
      : template === 'corporate'
        ? brandColor
        : COLORS.primarySoft;
  const headerText = template === 'whatsapp_card' ? COLORS.text : COLORS.textInverse;

  const handleSelectTemplate = (tpl: (typeof TEMPLATES)[number]) => {
    if (tpl.proOnly && !subscription?.limits.allowedTemplates.includes(tpl.id)) {
      Alert.alert(
        'قالب Pro',
        'القوالب الإضافية بدون علامة مائية متاحة في باقة Pro أو خلال فترة التجربة المجانية.'
      );
      return;
    }
    setTemplate(tpl.id);
  };

  const handleExportPdf = async () => {
    setExporting(true);
    try {
      await exportReceiptAsPdf({ order, settings, template, showWatermark });
    } catch {
      Alert.alert('خطأ', 'تعذر تصدير ملف PDF.');
    } finally {
      setExporting(false);
    }
  };

  const handleSharePng = async () => {
    setExporting(true);
    try {
      await shareReceiptViewAsPng(receiptRef, order.orderNumber);
    } catch {
      Alert.alert('خطأ', 'تعذر حفظ ومشاركة الصورة.');
    } finally {
      setExporting(false);
    }
  };

  const handleDelete = () => {
    Alert.alert(
      'حذف السجل',
      'هل تريد حذف هذا السجل؟ (في الباقة المجانية الفواتير المحذوفة لا تُخصم من الحد الشهري).',
      [
        { text: 'إلغاء', style: 'cancel' },
        {
          text: 'حذف',
          style: 'destructive',
          onPress: async () => {
            await softDeleteOrder(order.id);
            triggerRefresh();
            router.back();
          },
        },
      ]
    );
  };

  return (
    <ScrollView contentContainerStyle={styles.scroll}>
      {/* اختيار القالب */}
      <View style={styles.tplRow}>
        {TEMPLATES.map((tpl) => {
          const active = template === tpl.id;
          return (
            <Pressable
              key={tpl.id}
              onPress={() => handleSelectTemplate(tpl)}
              style={[styles.tplBtn, active && styles.tplBtnActive]}
            >
              <Text style={[styles.tplText, active && styles.tplTextActive]}>
                {tpl.label}
              </Text>
            </Pressable>
          );
        })}
      </View>

      {/* بطاقة الإيصال القابلة للتصوير كصورة PNG */}
      <View ref={receiptRef} collapsable={false} style={styles.receiptCard}>
        <View style={[styles.receiptHeader, { backgroundColor: headerBg }]}>
          <View style={{ flex: 1 }}>
            <Text style={[styles.storeName, { color: headerText }]}>{settings.storeName}</Text>
            <Text style={[styles.docMeta, { color: headerText, opacity: 0.85 }]}>
              {order.status === 'quote' ? 'عرض سعر تجاري' : 'إيصال طلب تجاري'} • #{order.orderNumber}
            </Text>
          </View>
          <View style={styles.stamp}>
            <Text style={styles.stampText}>{ORDER_STATUS_LABELS[order.status]}</Text>
          </View>
        </View>

        <View style={styles.receiptBody}>
          <View style={styles.infoBox}>
            <Text style={styles.infoLine}>العميل: {order.customerName}</Text>
            {order.customerPhone ? (
              <Text style={styles.infoLine}>الهاتف: {order.customerPhone}</Text>
            ) : null}
            <Text style={styles.infoLine}>التاريخ: {formatShortDate(order.createdAt)}</Text>
            <Text style={styles.infoLine}>
              الدفع: {PAYMENT_TYPE_LABELS[order.paymentType]} ({PAYMENT_METHOD_LABELS[order.paymentMethod]})
            </Text>
          </View>

          <View style={styles.tableHeader}>
            <Text style={[styles.th, { flex: 2 }]}>الصنف</Text>
            <Text style={[styles.th, { flex: 0.7, textAlign: 'center' }]}>كمية</Text>
            <Text style={[styles.th, { flex: 1.2, textAlign: 'left' }]}>الإجمالي</Text>
          </View>

          {(order.items ?? []).map((item) => (
            <View key={item.id} style={styles.tableRow}>
              <View style={{ flex: 2 }}>
                <Text style={styles.tdName}>{item.itemName}</Text>
                <Text style={styles.tdSub}>{formatMoney(item.unitPrice, currency)} / للوحدة</Text>
              </View>
              <Text style={[styles.td, { flex: 0.7, textAlign: 'center' }]}>{item.quantity}</Text>
              <Text style={[styles.tdBold, { flex: 1.2, textAlign: 'left' }]}>
                {formatMoney(item.unitPrice * item.quantity, currency)}
              </Text>
            </View>
          ))}

          <View style={styles.totalsBox}>
            <View style={styles.totRow}>
              <Text style={styles.totLabel}>المجموع الفرعي</Text>
              <Text style={styles.totVal}>{formatMoney(order.subtotal, currency)}</Text>
            </View>
            {order.discount > 0 ? (
              <View style={styles.totRow}>
                <Text style={styles.totLabel}>الخصم</Text>
                <Text style={styles.totVal}>- {formatMoney(order.discount, currency)}</Text>
              </View>
            ) : null}
            {order.shippingFee > 0 ? (
              <View style={styles.totRow}>
                <Text style={styles.totLabel}>الشحن</Text>
                <Text style={styles.totVal}>{formatMoney(order.shippingFee, currency)}</Text>
              </View>
            ) : null}
            <View style={[styles.totRow, styles.totGrandRow]}>
              <Text style={styles.totGrandLabel}>الإجمالي</Text>
              <Text style={[styles.totGrandVal, { color: brandColor }]}>
                {formatMoney(order.totalAmount, currency)}
              </Text>
            </View>
            <View style={styles.totRow}>
              <Text style={styles.totLabel}>المدفوع / العربون</Text>
              <Text style={[styles.totVal, { color: COLORS.success }]}>
                {formatMoney(order.paidAmount, currency)}
              </Text>
            </View>
            <View style={styles.totRow}>
              <Text style={styles.totLabel}>المتبقي</Text>
              <Text style={[styles.totVal, { color: COLORS.danger }]}>
                {formatMoney(order.remainingAmount, currency)}
              </Text>
            </View>
          </View>

          {settings.returnPolicy ? (
            <View style={styles.policyBox}>
              <Text style={styles.policyText}>{settings.returnPolicy}</Text>
            </View>
          ) : null}

          <Text style={styles.legalText}>{LEGAL_RECEIPT_NOTICE}</Text>
          {showWatermark ? (
            <Text style={styles.watermark}>تم الإنشاء بواسطة تطبيق راس مالك (RasMalak)</Text>
          ) : null}
        </View>
      </View>

      {/* أزرار التصدير والمشاركة */}
      <View style={styles.exportRow}>
        <Pressable
          onPress={handleSharePng}
          disabled={exporting}
          style={[styles.exportBtn, styles.pngBtn]}
        >
          <ImageIcon size={17} color={COLORS.textInverse} />
          <Text style={styles.exportBtnText}>مشاركة صورة PNG (واتساب)</Text>
        </Pressable>

        <Pressable
          onPress={handleExportPdf}
          disabled={exporting}
          style={[styles.exportBtn, styles.pdfBtn]}
        >
          <FileDown size={17} color={COLORS.textInverse} />
          <Text style={styles.exportBtnText}>تصدير PDF للطباعة</Text>
        </Pressable>
      </View>

      <Pressable onPress={handleDelete} style={styles.deleteBtn}>
        <Trash2 size={16} color={COLORS.danger} />
        <Text style={styles.deleteText}>حذف هذا السجل</Text>
      </Pressable>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: COLORS.bg },
  notFound: { fontSize: 15, color: COLORS.textMuted },
  scroll: { padding: SPACING.lg, gap: SPACING.md, backgroundColor: COLORS.bg, paddingBottom: 40 },
  tplRow: { flexDirection: 'row', gap: 8 },
  tplBtn: {
    flex: 1,
    paddingVertical: 9,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    alignItems: 'center',
  },
  tplBtnActive: { backgroundColor: COLORS.primary, borderColor: COLORS.primary },
  tplText: { fontSize: 12, fontWeight: '700', color: COLORS.textSecondary },
  tplTextActive: { color: COLORS.textInverse },
  receiptCard: {
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.xl,
    borderWidth: 1,
    borderColor: COLORS.border,
    overflow: 'hidden',
  },
  receiptHeader: {
    padding: SPACING.lg,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  storeName: { fontSize: 19, fontWeight: '900' },
  docMeta: { fontSize: 12, fontWeight: '600', marginTop: 3 },
  stamp: {
    backgroundColor: 'rgba(255,255,255,0.22)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.35)',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: RADIUS.full,
  },
  stampText: { fontSize: 11, fontWeight: '800', color: COLORS.text },
  receiptBody: { padding: SPACING.lg, gap: 12 },
  infoBox: {
    backgroundColor: COLORS.bg,
    borderRadius: RADIUS.md,
    padding: SPACING.md,
    gap: 4,
  },
  infoLine: { fontSize: 12, fontWeight: '600', color: COLORS.textSecondary },
  tableHeader: {
    flexDirection: 'row',
    backgroundColor: COLORS.surfaceAlt,
    paddingVertical: 8,
    paddingHorizontal: 10,
    borderRadius: RADIUS.sm,
  },
  th: { fontSize: 11, fontWeight: '800', color: COLORS.textSecondary },
  tableRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 8,
    paddingHorizontal: 10,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.surfaceAlt,
  },
  tdName: { fontSize: 13, fontWeight: '700', color: COLORS.text },
  tdSub: { fontSize: 10, color: COLORS.textMuted },
  td: { fontSize: 13, color: COLORS.text },
  tdBold: { fontSize: 13, fontWeight: '800', color: COLORS.text },
  totalsBox: {
    backgroundColor: COLORS.bg,
    borderRadius: RADIUS.md,
    padding: SPACING.md,
    gap: 6,
  },
  totRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  totLabel: { fontSize: 12, color: COLORS.textSecondary },
  totVal: { fontSize: 13, fontWeight: '800', color: COLORS.text },
  totGrandRow: {
    borderTopWidth: 1,
    borderTopColor: COLORS.borderStrong,
    paddingTop: 8,
    marginTop: 4,
  },
  totGrandLabel: { fontSize: 14, fontWeight: '900', color: COLORS.text },
  totGrandVal: { fontSize: 17, fontWeight: '900' },
  policyBox: {
    backgroundColor: COLORS.warningBg,
    borderRadius: RADIUS.md,
    padding: 10,
  },
  policyText: { fontSize: 11, color: COLORS.warning, lineHeight: 17 },
  legalText: { fontSize: 10, color: COLORS.textMuted, textAlign: 'center' },
  watermark: { fontSize: 11, fontWeight: '700', color: '#94A3B8', textAlign: 'center' },
  exportRow: { gap: 10 },
  exportBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 14,
    borderRadius: RADIUS.md,
  },
  pngBtn: { backgroundColor: COLORS.primary },
  pdfBtn: { backgroundColor: COLORS.secondary },
  exportBtnText: { color: COLORS.textInverse, fontSize: 14, fontWeight: '800' },
  deleteBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 12,
  },
  deleteText: { fontSize: 13, fontWeight: '700', color: COLORS.danger },
});
