import React, { type ComponentRef, useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Calendar, CreditCard, FileDown, Image as ImageIcon, Phone, Trash2, User } from 'lucide-react-native';
import { resolveStoreQrValue, StoreQrCode } from '@/components/StoreQrCode';
import { LEGAL_RECEIPT_NOTICE, type InvoiceTemplateId } from '@/config/plans';
import { CARD_ELEVATION, RADIUS, SPACING } from '@/config/theme';
import { useApp } from '@/context/AppContext';
import { getOrderById, softDeleteOrder } from '@/db/repositories/ordersRepo';
import { exportReceiptAsPdf, shareReceiptViewAsPng } from '@/services/invoiceExport';
import type { Order } from '@/types/models';
import {
  formatMoney,
  formatShortDate,
  getOrderStatusLabel,
  getPaymentMethodLabel,
  getPaymentTypeLabel,
  ORDER_STATUS_LABELS,
  PAYMENT_METHOD_LABELS,
  PAYMENT_TYPE_LABELS,
} from '@/utils/format';
import { tr } from '@/utils/i18n';

const TEMPLATES: { id: InvoiceTemplateId; label: string; labelEn: string; proOnly?: boolean }[] = [
  { id: 'whatsapp_card', label: 'مودرن ناعم', labelEn: 'Modern Soft' },
  { id: 'corporate', label: 'رسمي تنفيذي', labelEn: 'Executive Formal' },
];

export default function OrderDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const { settings, subscription, colors, triggerRefresh, language } = useApp();
  const currency = settings?.currency ?? 'EGP';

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
      <View style={[styles.center, { backgroundColor: colors.bg }]}>
        <ActivityIndicator size="large" color={colors.primary} />
      </View>
    );
  }

  if (!order || !settings) {
    return (
      <View style={[styles.center, { backgroundColor: colors.bg }]}>
        <Text style={[styles.notFound, { color: colors.textMuted }]}>
          {tr(language, 'الطلب غير موجود.', 'Order not found.')}
        </Text>
      </View>
    );
  }

  const showWatermark = subscription?.limits.showWatermark ?? true;
  const allowCustomBranding = subscription?.limits.customBranding ?? false;
  const brandColor = allowCustomBranding ? settings.brandColor : '#0F766E';
  const showLogo = allowCustomBranding && Boolean(settings.logoUri);
  const qrValue = resolveStoreQrValue(settings);

  const isExecutive = template === 'corporate';

  const statusMeta =
    order.status === 'returned'
      ? { label: tr(language, 'مرتجع', 'Returned'), color: '#B91C1C', bg: '#FEF2F2' }
      : order.status === 'quote'
        ? { label: tr(language, 'عرض سعر', 'Price Quote'), color: '#7C3AED', bg: '#F5F3FF' }
        : order.remainingAmount <= 0
          ? { label: tr(language, 'مدفوع بالكامل', 'Paid in Full'), color: '#15803D', bg: '#DCFCE7' }
          : order.paidAmount > 0
            ? { label: tr(language, 'مدفوع جزئياً', 'Partially Paid'), color: '#B45309', bg: '#FEF3C7' }
            : { label: tr(language, 'آجل', 'Credit'), color: '#B45309', bg: '#FEF3C7' };

  const handleSelectTemplate = (tpl: (typeof TEMPLATES)[number]) => {
    if (tpl.proOnly && !subscription?.limits.allowedTemplates.includes(tpl.id)) {
      Alert.alert(
        tr(language, 'قالب Pro', 'Pro Template'),
        tr(
          language,
          'القوالب الإضافية بدون علامة مائية متاحة في باقة Pro أو خلال فترة التجربة المجانية.',
          'Extra watermark-free templates are available on the Pro plan or during the free trial.'
        )
      );
      return;
    }
    setTemplate(tpl.id);
  };

  const handleExportPdf = async () => {
    setExporting(true);
    try {
      await exportReceiptAsPdf({
        order,
        settings,
        template,
        showWatermark,
        allowCustomBranding,
      });
    } catch {
      Alert.alert(
        tr(language, 'خطأ', 'Error'),
        tr(language, 'تعذر تصدير ملف PDF.', 'Could not export PDF.')
      );
    } finally {
      setExporting(false);
    }
  };

  const handleSharePng = async () => {
    setExporting(true);
    try {
      await shareReceiptViewAsPng(receiptRef, order.orderNumber);
    } catch {
      Alert.alert(
        tr(language, 'خطأ', 'Error'),
        tr(language, 'تعذر حفظ ومشاركة الصورة.', 'Could not save and share image.')
      );
    } finally {
      setExporting(false);
    }
  };

  const handleDelete = () => {
    Alert.alert(
      tr(language, 'حذف السجل', 'Delete Record'),
      tr(
        language,
        'هل تريد حذف هذا السجل؟ (في الباقة المجانية الفواتير المحذوفة لا تُخصم من الحد الشهري).',
        'Do you want to delete this record? (Deleted invoices do not count toward the free monthly limit).'
      ),
      [
        { text: tr(language, 'إلغاء', 'Cancel'), style: 'cancel' },
        {
          text: tr(language, 'حذف', 'Delete'),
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

  const storeInitial = (settings.storeName || 'R').trim().charAt(0).toUpperCase();

  return (
    <ScrollView
      contentContainerStyle={[styles.scroll, { backgroundColor: colors.bg }]}
      style={{ backgroundColor: colors.bg }}
    >
      {/* اختيار القالب (خياران احترافيان فقط) */}
      <View style={styles.tplRow}>
        {TEMPLATES.map((tpl) => {
          const active = template === tpl.id;
          return (
            <Pressable
              key={tpl.id}
              onPress={() => handleSelectTemplate(tpl)}
              style={[
                styles.tplBtn,
                {
                  backgroundColor: active ? colors.primary : colors.surface,
                  borderColor: active ? colors.primary : colors.border,
                },
              ]}
            >
              <Text
                style={[
                  styles.tplText,
                  { color: active ? colors.textInverse : colors.textSecondary },
                ]}
              >
                {tr(language, tpl.label, tpl.labelEn)}
              </Text>
            </Pressable>
          );
        })}
      </View>

      {/* بطاقة الإيصال القابلة للتصوير كصورة PNG — تظل بيضاء أنيقة للطباعة والواتساب */}
      <View
        ref={receiptRef}
        collapsable={false}
        style={[
          styles.receiptCard,
          CARD_ELEVATION,
          {
            borderColor: isExecutive ? '#CBD5E1' : '#E2E8F0',
            borderWidth: 1,
            borderRadius: isExecutive ? 16 : 22,
          },
        ]}
      >
        {isExecutive ? (
          <View
            style={[
              styles.receiptHeader,
              {
                backgroundColor: '#0F172A',
                borderBottomWidth: 3.5,
                borderBottomColor: '#D4AF37',
                paddingVertical: 20,
              },
            ]}
          >
            <View style={styles.headerBrandRow}>
              {showLogo && settings.logoUri ? (
                <Image
                  source={{ uri: settings.logoUri }}
                  style={[styles.headerLogo, { borderColor: 'rgba(212,175,55,0.65)' }]}
                />
              ) : (
                <View style={[styles.monogramBox, { backgroundColor: 'rgba(255,255,255,0.12)' }]}>
                  <Text style={styles.monogramText}>{storeInitial}</Text>
                </View>
              )}
              <View style={{ flex: 1 }}>
                <Text style={[styles.storeName, { color: '#FFFFFF' }]}>{settings.storeName}</Text>
                <View
                  style={{
                    alignSelf: 'flex-start',
                    marginTop: 5,
                    paddingHorizontal: 10,
                    paddingVertical: 3,
                    borderRadius: RADIUS.full,
                    backgroundColor: 'rgba(20,184,166,0.22)',
                    borderWidth: 1,
                    borderColor: 'rgba(45,212,191,0.45)',
                  }}
                >
                  <Text style={{ fontSize: 10, fontWeight: '800', color: '#99F6E4' }}>
                    {order.status === 'quote'
                      ? tr(language, 'عرض سعر', 'Price Quote')
                      : tr(language, 'إيصال استلام', 'Receipt')}
                  </Text>
                </View>
              </View>
            </View>
            <View style={{ alignItems: 'flex-end' }}>
              <Text style={{ fontSize: 18, fontWeight: '900', color: '#FFFFFF' }}>
                #{order.orderNumber}
              </Text>
              <Text style={{ fontSize: 10, fontWeight: '700', color: '#CBD5E1', marginTop: 3 }}>
                {statusMeta.label}
              </Text>
            </View>
          </View>
        ) : (
          <>
            <View
              style={[
                styles.receiptHeader,
                {
                  backgroundColor: '#FFFFFF',
                  borderTopWidth: 6,
                  borderTopColor: brandColor,
                  paddingTop: 18,
                  paddingBottom: 14,
                },
              ]}
            >
              <View style={styles.headerBrandRow}>
                {showLogo && settings.logoUri ? (
                  <Image
                    source={{ uri: settings.logoUri }}
                    style={[styles.headerLogo, { borderColor: '#CCFBF1' }]}
                  />
                ) : (
                  <View style={[styles.monogramBox, { backgroundColor: brandColor }]}>
                    <Text style={styles.monogramText}>{storeInitial}</Text>
                  </View>
                )}
                <View style={{ flex: 1 }}>
                  <Text style={[styles.storeName, { color: '#0F172A' }]}>{settings.storeName}</Text>
                  <Text style={[styles.docMeta, { color: '#64748B' }]}>
                    {order.status === 'quote'
                      ? tr(language, 'عرض سعر تجاري', 'Price Quote')
                      : tr(language, 'إيصال طلب', 'Order Receipt')}
                  </Text>
                </View>
              </View>
              <View style={{ alignItems: 'flex-end', gap: 5 }}>
                <Text style={{ fontSize: 13, fontWeight: '800', color: '#475569' }}>
                  #{order.orderNumber}
                </Text>
                <View
                  style={{
                    backgroundColor: statusMeta.bg,
                    paddingHorizontal: 10,
                    paddingVertical: 4,
                    borderRadius: RADIUS.full,
                  }}
                >
                  <Text style={{ fontSize: 10, fontWeight: '800', color: statusMeta.color }}>
                    {statusMeta.label}
                  </Text>
                </View>
              </View>
            </View>
            {/* فاصل التذكرة المقطوع من الجانبين */}
            <View style={styles.ticketDivider}>
              <View style={[styles.ticketNotch, { left: -9, backgroundColor: colors.bg, borderColor: '#E2E8F0' }]} />
              <View style={styles.ticketDashLine} />
              <View style={[styles.ticketNotch, { right: -9, backgroundColor: colors.bg, borderColor: '#E2E8F0' }]} />
            </View>
          </>
        )}

        <View style={[styles.receiptBody, !isExecutive && { paddingTop: 10 }]}>
          <View style={styles.infoBox}>
            <View style={{ gap: 8 }}>
              <View style={{ flexDirection: 'row', gap: 10 }}>
                <View style={styles.infoItem}>
                  <User size={13} color={isExecutive ? '#475569' : brandColor} />
                  <Text style={[styles.infoLine, { flex: 1 }]}>
                    <Text style={{ fontWeight: '800', color: '#0F172A' }}>{tr(language, 'العميل: ', 'Customer: ')}</Text>
                    {order.customerName}
                  </Text>
                </View>
                <View style={styles.infoItem}>
                  <Phone size={13} color={isExecutive ? '#475569' : brandColor} />
                  <Text style={[styles.infoLine, { flex: 1 }]}>
                    <Text style={{ fontWeight: '800', color: '#0F172A' }}>{tr(language, 'رقم الجوال: ', 'Phone: ')}</Text>
                    {order.customerPhone || '—'}
                  </Text>
                </View>
              </View>
              <View style={{ flexDirection: 'row', gap: 10 }}>
                <View style={styles.infoItem}>
                  <Calendar size={13} color={isExecutive ? '#475569' : brandColor} />
                  <Text style={[styles.infoLine, { flex: 1 }]}>
                    <Text style={{ fontWeight: '800', color: '#0F172A' }}>{tr(language, 'التاريخ: ', 'Date: ')}</Text>
                    {formatShortDate(order.createdAt, language)}
                  </Text>
                </View>
                <View style={styles.infoItem}>
                  <CreditCard size={13} color={isExecutive ? '#475569' : brandColor} />
                  <Text style={[styles.infoLine, { flex: 1 }]}>
                    <Text style={{ fontWeight: '800', color: '#0F172A' }}>{tr(language, 'الدفع: ', 'Payment: ')}</Text>
                    {getPaymentTypeLabel(order.paymentType, language)} ({getPaymentMethodLabel(order.paymentMethod, language)})
                  </Text>
                </View>
              </View>
            </View>
            {order.status === 'quote' && order.quoteValidDays && order.quoteValidDays > 0 ? (
              <Text style={[styles.infoLine, { color: '#7C3AED', fontWeight: '700', marginTop: 4 }]}>
                {tr(language, 'العرض ساري إلى:', 'Valid until:')}{' '}
                {formatShortDate(
                  new Date(
                    new Date(order.createdAt).getTime() + order.quoteValidDays * 86400000
                  ).toISOString(),
                  language
                )}{' '}
                ({order.quoteValidDays} {tr(language, 'أيام', 'days')})
              </Text>
            ) : null}
          </View>

          <View
            style={[
              styles.tableHeader,
              {
                backgroundColor: isExecutive ? '#F1F5F9' : 'transparent',
                borderBottomWidth: isExecutive ? 1.5 : 1,
                borderBottomColor: isExecutive ? '#CBD5E1' : '#E2E8F0',
                borderRadius: isExecutive ? RADIUS.sm : 0,
              },
            ]}
          >
            <Text style={[styles.th, { flex: 2 }]}>{tr(language, 'الصنف', 'Item')}</Text>
            <Text style={[styles.th, { flex: 0.7, textAlign: 'center' }]}>{tr(language, 'الكمية', 'Qty')}</Text>
            <Text style={[styles.th, { flex: 1.2, textAlign: 'left' }]}>{tr(language, 'الإجمالي', 'Total')}</Text>
          </View>

          {(order.items ?? []).map((item) => (
            <View
              key={item.id}
              style={[
                styles.tableRow,
                { borderStyle: isExecutive ? 'solid' : 'dashed' },
              ]}
            >
              <View style={{ flex: 2 }}>
                <Text style={styles.tdName}>{item.itemName}</Text>
                <Text style={styles.tdSub}>
                  {formatMoney(item.unitPrice, currency)} {tr(language, '/ للوحدة', '/ unit')}
                </Text>
              </View>
              <Text style={[styles.td, { flex: 0.7, textAlign: 'center' }]}>{item.quantity}</Text>
              <Text style={[styles.tdBold, { flex: 1.2, textAlign: 'left' }]}>
                {formatMoney(item.unitPrice * item.quantity, currency)}
              </Text>
            </View>
          ))}

          {/* الإجماليات + باركود QR */}
          <View style={styles.footerGrid}>
            <StoreQrCode
              value={qrValue}
              imageUri={settings.qrImageUri}
              size={72}
              label={settings.qrLabel || tr(language, 'امسح للتواصل', 'Scan to connect')}
            />

            <View style={{ flex: 1, gap: 4 }}>
              <View style={[styles.totRow, { paddingHorizontal: 4 }]}>
                <Text style={styles.totLabel}>{tr(language, 'المجموع الفرعي', 'Subtotal')}</Text>
                <Text style={styles.totVal}>{formatMoney(order.subtotal, currency)}</Text>
              </View>
              {order.discount > 0 ? (
                <View style={[styles.totRow, { paddingHorizontal: 4 }]}>
                  <Text style={styles.totLabel}>{tr(language, 'الخصم', 'Discount')}</Text>
                  <Text style={styles.totVal}>- {formatMoney(order.discount, currency)}</Text>
                </View>
              ) : null}
              {order.shippingFee > 0 ? (
                <View style={[styles.totRow, { paddingHorizontal: 4 }]}>
                  <Text style={styles.totLabel}>{tr(language, 'الشحن', 'Shipping')}</Text>
                  <Text style={styles.totVal}>{formatMoney(order.shippingFee, currency)}</Text>
                </View>
              ) : null}
              <View
                style={[
                  styles.totRow,
                  {
                    backgroundColor: isExecutive ? '#0F172A' : '#E6F7F5',
                    borderRadius: 10,
                    paddingHorizontal: 10,
                    paddingVertical: 8,
                    marginVertical: 4,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.totGrandLabel,
                    { color: isExecutive ? '#FFFFFF' : '#0F172A' },
                  ]}
                >
                  {isExecutive
                    ? tr(language, 'الإجمالي المطلوب', 'Total Due')
                    : tr(language, 'الإجمالي', 'Total')}
                </Text>
                <Text
                  style={[
                    styles.totGrandVal,
                    { color: isExecutive ? '#FFFFFF' : brandColor },
                  ]}
                >
                  {formatMoney(order.totalAmount, currency)}
                </Text>
              </View>
              <View style={[styles.totRow, { paddingHorizontal: 4 }]}>
                <Text style={styles.totLabel}>{tr(language, 'المدفوع', 'Paid')}</Text>
                <Text style={[styles.totVal, { color: '#15803D' }]}>
                  {formatMoney(order.paidAmount, currency)}
                </Text>
              </View>
              <View style={[styles.totRow, { paddingHorizontal: 4 }]}>
                <Text style={styles.totLabel}>{tr(language, 'المتبقي', 'Remaining')}</Text>
                <Text style={[styles.totVal, { color: '#B91C1C' }]}>
                  {formatMoney(order.remainingAmount, currency)}
                </Text>
              </View>
            </View>
          </View>

          {order.refundPolicyText || (settings.returnPolicyEnabled && settings.returnPolicy) ? (
            <View style={styles.policyBox}>
              <Text style={styles.policyText}>{order.refundPolicyText || settings.returnPolicy}</Text>
            </View>
          ) : null}

          {!isExecutive ? (
            <Text style={styles.thanksText}>
              {tr(
                language,
                `شكراً لتسوقكم معنا! • ${settings.storeName}`,
                `Thank you for shopping with us! • ${settings.storeName}`
              )}
            </Text>
          ) : null}

          <Text style={styles.legalText}>{LEGAL_RECEIPT_NOTICE}</Text>
          {showWatermark ? (
            <Text style={styles.watermark}>
              {tr(
                language,
                'تم الإنشاء بواسطة تطبيق راس مالك (RasMalak)',
                'Created with RasMalak App'
              )}
            </Text>
          ) : null}
        </View>
      </View>

      {/* أزرار التصدير والمشاركة */}
      <View style={styles.exportRow}>
        <Pressable
          onPress={handleSharePng}
          disabled={exporting}
          style={[styles.exportBtn, { flex: 1, backgroundColor: colors.primary }]}
        >
          <ImageIcon size={17} color="#FFFFFF" />
          <Text style={styles.exportBtnText}>
            {tr(language, 'مشاركة صورة', 'Share Image')}
          </Text>
        </Pressable>

        <Pressable
          onPress={handleExportPdf}
          disabled={exporting}
          style={[styles.exportBtn, { flex: 1, backgroundColor: colors.heroCapitalBg }]}
        >
          <FileDown size={17} color="#FFFFFF" />
          <Text style={styles.exportBtnText}>
            {tr(language, 'حفظ PDF', 'Save PDF')}
          </Text>
        </Pressable>
      </View>

      <Pressable onPress={handleDelete} style={styles.deleteBtn}>
        <Trash2 size={16} color={colors.danger} />
        <Text style={[styles.deleteText, { color: colors.danger }]}>
          {tr(language, 'حذف هذا السجل', 'Delete This Record')}
        </Text>
      </Pressable>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  notFound: { fontSize: 15 },
  scroll: { padding: SPACING.lg, gap: SPACING.md, paddingBottom: 40 },
  tplRow: { flexDirection: 'row', gap: 8 },
  tplBtn: {
    flex: 1,
    paddingVertical: 9,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    alignItems: 'center',
  },
  tplText: { fontSize: 12, fontWeight: '700' },
  receiptCard: {
    backgroundColor: '#FFFFFF',
    overflow: 'hidden',
  },
  boutiqueHeader: {
    paddingVertical: 22,
    paddingHorizontal: SPACING.lg,
    alignItems: 'center',
    gap: 6,
    borderBottomWidth: 3,
    borderBottomColor: '#D97706',
  },
  boutiqueLogo: {
    width: 56,
    height: 56,
    borderRadius: 28,
    borderWidth: 2,
    borderColor: '#D97706',
  },
  boutiqueStore: { color: '#FFFFFF', fontSize: 20, fontWeight: '900', textAlign: 'center' },
  boutiqueMeta: { color: '#FDE68A', fontSize: 12, fontWeight: '600' },
  boutiqueStamp: {
    marginTop: 4,
    paddingHorizontal: 14,
    paddingVertical: 4,
    borderRadius: RADIUS.full,
    backgroundColor: 'rgba(217,119,6,0.2)',
    borderWidth: 1,
    borderColor: '#D97706',
  },
  boutiqueStampText: { color: '#FDE68A', fontSize: 11, fontWeight: '800' },
  receiptHeader: {
    padding: SPACING.lg,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  headerBrandRow: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10 },
  headerLogo: { width: 46, height: 46, borderRadius: 12, borderWidth: 1.5 },
  monogramBox: {
    width: 44,
    height: 44,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  monogramText: { color: '#FFFFFF', fontSize: 18, fontWeight: '900' },
  storeName: { fontSize: 18, fontWeight: '900' },
  docMeta: { fontSize: 11, fontWeight: '600', marginTop: 2 },
  stamp: {
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  stampText: { fontSize: 11, fontWeight: '800', color: '#FFFFFF' },
  receiptBody: { padding: SPACING.lg, gap: 12 },
  infoBox: {
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: RADIUS.md,
    padding: SPACING.md,
    gap: 4,
  },
  infoLine: { fontSize: 12, fontWeight: '600', color: '#334155' },
  tableHeader: {
    flexDirection: 'row',
    paddingVertical: 8,
    paddingHorizontal: 10,
    borderRadius: RADIUS.sm,
  },
  th: { fontSize: 11, fontWeight: '800', color: '#334155' },
  tableRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 8,
    paddingHorizontal: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },
  tdName: { fontSize: 13, fontWeight: '700', color: '#0F172A' },
  tdSub: { fontSize: 10, color: '#64748B' },
  td: { fontSize: 13, color: '#0F172A' },
  tdBold: { fontSize: 13, fontWeight: '800', color: '#0F172A' },
  footerGrid: { flexDirection: 'row', alignItems: 'flex-end', gap: 10 },
  totalsBox: {
    flex: 1,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: RADIUS.md,
    padding: SPACING.md,
    gap: 5,
  },
  totRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  totLabel: { fontSize: 11, color: '#475569' },
  totVal: { fontSize: 12, fontWeight: '800', color: '#0F172A' },
  totGrandRow: {
    borderTopWidth: 1,
    borderTopColor: '#CBD5E1',
    paddingTop: 6,
    marginTop: 2,
  },
  totGrandLabel: { fontSize: 13, fontWeight: '900', color: '#0F172A' },
  totGrandVal: { fontSize: 15, fontWeight: '900' },
  policyBox: {
    backgroundColor: '#FEF3C7',
    borderWidth: 1,
    borderColor: '#FDE68A',
    borderRadius: RADIUS.md,
    padding: 10,
  },
  policyText: { fontSize: 11, color: '#92400E', lineHeight: 17 },
  ticketDivider: {
    height: 18,
    flexDirection: 'row',
    alignItems: 'center',
    position: 'relative',
  },
  ticketNotch: {
    position: 'absolute',
    width: 18,
    height: 18,
    borderRadius: 9,
    borderWidth: 1,
    zIndex: 2,
  },
  ticketDashLine: {
    flex: 1,
    marginHorizontal: 16,
    borderTopWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: '#CBD5E1',
  },
  infoItem: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  thanksText: {
    fontSize: 12,
    fontWeight: '800',
    color: '#0F172A',
    textAlign: 'center',
    marginTop: 2,
  },
  legalText: { fontSize: 10, color: '#64748B', textAlign: 'center' },
  watermark: { fontSize: 11, fontWeight: '700', color: '#94A3B8', textAlign: 'center' },
  exportRow: { flexDirection: 'row', gap: 10 },
  exportBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 14,
    borderRadius: RADIUS.md,
  },
  exportBtnText: { color: '#FFFFFF', fontSize: 14, fontWeight: '800' },
  deleteBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 12,
  },
  deleteText: { fontSize: 13, fontWeight: '700' },
});
