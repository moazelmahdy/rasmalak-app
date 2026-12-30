import React, { useCallback, useEffect, useState } from 'react';
import {
  Alert,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import {
  ArrowRightLeft,
  CheckCircle2,
  ClipboardList,
  FileText,
  MessageCircle,
  RotateCcw,
  Search,
} from 'lucide-react-native';
import { AppModal } from '@/components/AppModal';
import { EmptyState } from '@/components/EmptyState';
import { MonthYearPicker } from '@/components/MonthYearPicker';
import { ScreenHeader } from '@/components/ScreenHeader';
import { StatusBadge, type BadgeTone } from '@/components/StatusBadge';
import { COLORS, RADIUS, SPACING } from '@/config/theme';
import { useApp } from '@/context/AppContext';
import {
  convertQuoteToOrder,
  deliverAndCollectOrder,
  listOrders,
  markOrderReturned,
  type OrderListFilter,
} from '@/db/repositories/ordersRepo';
import { buildBalanceReminderMessage, openWhatsAppMessage } from '@/services/whatsapp';
import type { Order, OrderStatus } from '@/types/models';
import {
  formatDateTime,
  formatMoney,
  ORDER_STATUS_LABELS,
  PAYMENT_METHOD_LABELS,
  PAYMENT_TYPE_LABELS,
  parseAmount,
} from '@/utils/format';

const STATUS_FILTERS: { key: OrderListFilter; label: string }[] = [
  { key: 'all', label: 'الكل' },
  { key: 'shipping', label: 'مع الشحن' },
  { key: 'credit_deposit', label: 'آجل / عربون' },
  { key: 'delivered', label: 'مُسلّم' },
  { key: 'returned', label: 'مرتجع' },
  { key: 'quote', label: 'عروض أسعار' },
];

const STATUS_TONE: Record<OrderStatus, BadgeTone> = {
  quote: 'purple',
  shipping: 'info',
  delivered: 'success',
  returned: 'danger',
};

export default function OrdersScreen() {
  const router = useRouter();
  const { settings, refreshTick, triggerRefresh } = useApp();
  const currency = settings?.currency ?? 'SAR';

  const now = new Date();
  const [year, setYear] = useState(now.getFullYear());
  const [month, setMonth] = useState<number | null>(now.getMonth() + 1);
  const [statusFilter, setStatusFilter] = useState<OrderListFilter>('all');
  const [search, setSearch] = useState('');
  const [refreshing, setRefreshing] = useState(false);

  const [orders, setOrders] = useState<Order[]>([]);

  // Return modal state
  const [returnTarget, setReturnTarget] = useState<Order | null>(null);
  const [shippingLoss, setShippingLoss] = useState('');
  const [returnNote, setReturnNote] = useState('');
  const [processingReturn, setProcessingReturn] = useState(false);

  const loadData = useCallback(async () => {
    const list = await listOrders({
      year,
      month,
      filter: statusFilter,
      search,
    });
    setOrders(list);
  }, [year, month, statusFilter, search]);

  useEffect(() => {
    void loadData();
  }, [loadData, refreshTick]);

  const onRefresh = async () => {
    setRefreshing(true);
    try {
      await loadData();
    } finally {
      setRefreshing(false);
    }
  };

  const handleConvertQuote = (order: Order) => {
    Alert.alert(
      'تحويل عرض السعر لطلب',
      `سيتم تحويل #${order.orderNumber} إلى طلب فعلي وخصم كميات المنتجات من المخزون تلقائياً.`,
      [
        { text: 'إلغاء', style: 'cancel' },
        {
          text: 'تحويل الآن',
          onPress: async () => {
            try {
              await convertQuoteToOrder(order.id);
              triggerRefresh();
            } catch (err) {
              Alert.alert('تنبيه المخزون', err instanceof Error ? err.message : 'تعذر التحويل.');
            }
          },
        },
      ]
    );
  };

  const handleDeliverCollect = (order: Order) => {
    const hasRemaining = order.remainingAmount > 0;
    const msg = hasRemaining
      ? `تأكيد تسليم الطلب #${order.orderNumber} وتحصيل المتبقي (${formatMoney(order.remainingAmount, currency)})؟`
      : `تأكيد تسليم الطلب #${order.orderNumber}؟`;

    Alert.alert(hasRemaining ? 'تسليم وتحصيل المتبقي' : 'تأكيد التسليم', msg, [
      { text: 'إلغاء', style: 'cancel' },
      {
        text: 'تأكيد',
        onPress: async () => {
          await deliverAndCollectOrder(order.id);
          triggerRefresh();
        },
      },
    ]);
  };

  const openReturnModal = (order: Order) => {
    setReturnTarget(order);
    setShippingLoss(order.shippingFee > 0 ? String(order.shippingFee) : '0');
    setReturnNote('');
  };

  const handleConfirmReturn = async () => {
    if (!returnTarget) return;
    setProcessingReturn(true);
    try {
      await markOrderReturned({
        orderId: returnTarget.id,
        shippingLoss: parseAmount(shippingLoss),
        note: returnNote,
      });
      setReturnTarget(null);
      triggerRefresh();
    } catch (err) {
      Alert.alert('خطأ', err instanceof Error ? err.message : 'تعذر تسجيل المرتجع.');
    } finally {
      setProcessingReturn(false);
    }
  };

  const handleWhatsAppReminder = async (order: Order) => {
    const message = buildBalanceReminderMessage({
      customerName: order.customerName,
      storeName: settings?.storeName ?? 'المتجر',
      orderNumber: order.orderNumber,
      remainingAmount: order.remainingAmount,
      currency,
    });
    await openWhatsAppMessage({
      phone: order.customerPhone,
      message,
      currency,
    });
  };

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <ScreenHeader
        title="الطلبات وعروض الأسعار"
        subtitle={`${orders.length} سجل في الفترة المختارة`}
      />

      <MonthYearPicker
        year={year}
        month={month}
        onChange={(y, m) => {
          setYear(y);
          setMonth(m);
        }}
        allowFullYear
      />

      <View style={styles.controlsArea}>
        <View style={styles.searchBox}>
          <Search size={17} color={COLORS.textMuted} />
          <TextInput
            value={search}
            onChangeText={setSearch}
            placeholder="بحث باسم العميل أو التليفون أو رقم الطلب..."
            placeholderTextColor={COLORS.textMuted}
            style={styles.searchInput}
          />
        </View>

        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.filterStrip}
        >
          {STATUS_FILTERS.map((f) => {
            const active = statusFilter === f.key;
            return (
              <Pressable
                key={f.key}
                onPress={() => setStatusFilter(f.key)}
                style={[styles.filterChip, active && styles.filterChipActive]}
              >
                <Text style={[styles.filterText, active && styles.filterTextActive]}>
                  {f.label}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>
      </View>

      <ScrollView
        contentContainerStyle={styles.scroll}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
      >
        {orders.length === 0 ? (
          <EmptyState
            icon={<ClipboardList size={28} color={COLORS.primary} />}
            title="لا توجد طلبات هنا"
            description="اعمل أول طلب أو عرض سعر من تبويب «جديد» وهيتابع المخزون والأرباح تلقائياً."
            actionLabel="+ إنشاء طلب جديد"
            onAction={() => router.push('/(tabs)/create')}
          />
        ) : (
          orders.map((order) => {
            const hasRemaining =
              order.status !== 'returned' && order.status !== 'quote' && order.remainingAmount > 0;

            return (
              <Pressable
                key={order.id}
                onPress={() => router.push(`/order/${order.id}`)}
                style={styles.orderCard}
              >
                <View style={styles.orderTop}>
                  <View style={{ flex: 1, gap: 3 }}>
                    <View style={styles.nameRow}>
                      <Text style={styles.customerName}>{order.customerName}</Text>
                      <StatusBadge
                        label={ORDER_STATUS_LABELS[order.status]}
                        tone={STATUS_TONE[order.status]}
                      />
                    </View>
                    <Text style={styles.metaText}>
                      #{order.orderNumber} • {formatDateTime(order.createdAt)}
                      {order.customerPhone ? ` • ${order.customerPhone}` : ''}
                    </Text>
                  </View>
                  <FileText size={18} color={COLORS.textMuted} />
                </View>

                <View style={styles.moneyRow}>
                  <View style={styles.moneyCell}>
                    <Text style={styles.moneyLabel}>الإجمالي</Text>
                    <Text style={styles.moneyVal}>
                      {formatMoney(order.totalAmount, currency)}
                    </Text>
                  </View>
                  <View style={styles.moneyCell}>
                    <Text style={styles.moneyLabel}>المدفوع</Text>
                    <Text style={[styles.moneyVal, { color: COLORS.success }]}>
                      {formatMoney(order.paidAmount, currency)}
                    </Text>
                  </View>
                  <View style={styles.moneyCell}>
                    <Text style={styles.moneyLabel}>المتبقي</Text>
                    <Text
                      style={[
                        styles.moneyVal,
                        { color: order.remainingAmount > 0 ? COLORS.danger : COLORS.textMuted },
                      ]}
                    >
                      {formatMoney(order.remainingAmount, currency)}
                    </Text>
                  </View>
                </View>

                <Text style={styles.paymentNote}>
                  {PAYMENT_TYPE_LABELS[order.paymentType]} ({PAYMENT_METHOD_LABELS[order.paymentMethod]})
                </Text>

                {/* أزرار الإجراءات السريعة */}
                <View style={styles.actionsWrap}>
                  {order.status === 'quote' ? (
                    <Pressable
                      onPress={() => handleConvertQuote(order)}
                      style={[styles.actionBtn, styles.actionPrimary]}
                    >
                      <ArrowRightLeft size={14} color={COLORS.textInverse} />
                      <Text style={styles.actionPrimaryText}>تحويل لطلب وخصم المخزون</Text>
                    </Pressable>
                  ) : null}

                  {(order.status === 'shipping' || hasRemaining) && order.status !== 'returned' ? (
                    <Pressable
                      onPress={() => handleDeliverCollect(order)}
                      style={[styles.actionBtn, styles.actionSuccess]}
                    >
                      <CheckCircle2 size={14} color={COLORS.success} />
                      <Text style={styles.actionSuccessText}>
                        {order.status === 'delivered' ? 'تحصيل المتبقي' : 'تسليم وتحصيل'}
                      </Text>
                    </Pressable>
                  ) : null}

                  {hasRemaining && order.customerPhone ? (
                    <Pressable
                      onPress={() => handleWhatsAppReminder(order)}
                      style={[styles.actionBtn, styles.actionWa]}
                    >
                      <MessageCircle size={14} color="#15803D" />
                      <Text style={styles.actionWaText}>تذكير واتساب</Text>
                    </Pressable>
                  ) : null}

                  {order.status !== 'returned' && order.status !== 'quote' ? (
                    <Pressable
                      onPress={() => openReturnModal(order)}
                      style={[styles.actionBtn, styles.actionDanger]}
                    >
                      <RotateCcw size={14} color={COLORS.danger} />
                      <Text style={styles.actionDangerText}>مرتجع</Text>
                    </Pressable>
                  ) : null}
                </View>
              </Pressable>
            );
          })
        )}
      </ScrollView>

      {/* مودال تسجيل مرتجع */}
      <AppModal
        visible={Boolean(returnTarget)}
        title={`تسجيل مرتجع #${returnTarget?.orderNumber ?? ''}`}
        onClose={() => setReturnTarget(null)}
      >
        <Text style={styles.returnInfo}>
          عند التأكيد: هترجع كميات المنتجات للمخزون تلقائياً، وهتتسجل خسارة الشحن كمصروف، وهيزيد عدّاد تحذير المرتجعات على العميل ({returnTarget?.customerName}).
        </Text>

        <View style={styles.field}>
          <Text style={styles.label}>خسارة الشحن (تُسجل كمصروف مرتجعات)</Text>
          <TextInput
            value={shippingLoss}
            onChangeText={setShippingLoss}
            keyboardType="decimal-pad"
            placeholder="0"
            style={styles.input}
          />
        </View>

        <View style={styles.field}>
          <Text style={styles.label}>سبب المرتجع (اختياري)</Text>
          <TextInput
            value={returnNote}
            onChangeText={setReturnNote}
            placeholder="مثال: العميل لم يرد على المندوب"
            style={styles.input}
          />
        </View>

        <Pressable
          onPress={handleConfirmReturn}
          disabled={processingReturn}
          style={[styles.dangerSubmitBtn, processingReturn && { opacity: 0.6 }]}
        >
          <Text style={styles.dangerSubmitText}>
            {processingReturn ? 'جاري التنفيذ...' : 'تأكيد المرتجع واسترجاع المخزون'}
          </Text>
        </Pressable>
      </AppModal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: COLORS.bg,
  },
  controlsArea: {
    paddingHorizontal: SPACING.lg,
    paddingTop: SPACING.md,
    gap: SPACING.sm,
  },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS.md,
    paddingHorizontal: SPACING.md,
    paddingVertical: 10,
  },
  searchInput: {
    flex: 1,
    fontSize: 14,
    color: COLORS.text,
    textAlign: 'right',
  },
  filterStrip: {
    gap: 8,
    paddingBottom: 4,
  },
  filterChip: {
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: RADIUS.full,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  filterChipActive: {
    backgroundColor: COLORS.primary,
    borderColor: COLORS.primary,
  },
  filterText: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.textSecondary,
  },
  filterTextActive: {
    color: COLORS.textInverse,
  },
  scroll: {
    padding: SPACING.lg,
    gap: SPACING.md,
    paddingBottom: 32,
  },
  orderCard: {
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: SPACING.md,
    gap: 10,
  },
  orderTop: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 8,
  },
  nameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 8,
  },
  customerName: {
    fontSize: 15,
    fontWeight: '800',
    color: COLORS.text,
  },
  metaText: {
    fontSize: 11,
    color: COLORS.textMuted,
  },
  moneyRow: {
    flexDirection: 'row',
    backgroundColor: COLORS.bg,
    borderRadius: RADIUS.md,
    padding: 10,
    gap: 6,
  },
  moneyCell: {
    flex: 1,
    alignItems: 'center',
    gap: 3,
  },
  moneyLabel: {
    fontSize: 10,
    color: COLORS.textMuted,
    fontWeight: '600',
  },
  moneyVal: {
    fontSize: 13,
    fontWeight: '800',
    color: COLORS.text,
  },
  paymentNote: {
    fontSize: 11,
    color: COLORS.textSecondary,
    fontWeight: '600',
  },
  actionsWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    paddingTop: 6,
    borderTopWidth: 1,
    borderTopColor: COLORS.surfaceAlt,
  },
  actionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: RADIUS.md,
  },
  actionPrimary: {
    backgroundColor: COLORS.primary,
  },
  actionPrimaryText: {
    color: COLORS.textInverse,
    fontSize: 12,
    fontWeight: '700',
  },
  actionSuccess: {
    backgroundColor: COLORS.successBg,
  },
  actionSuccessText: {
    color: COLORS.success,
    fontSize: 12,
    fontWeight: '700',
  },
  actionWa: {
    backgroundColor: '#DCFCE7',
    borderWidth: 1,
    borderColor: '#86EFAC',
  },
  actionWaText: {
    color: '#15803D',
    fontSize: 12,
    fontWeight: '700',
  },
  actionDanger: {
    backgroundColor: COLORS.dangerBg,
  },
  actionDangerText: {
    color: COLORS.danger,
    fontSize: 12,
    fontWeight: '700',
  },
  returnInfo: {
    fontSize: 12,
    color: COLORS.warning,
    backgroundColor: COLORS.warningBg,
    padding: 12,
    borderRadius: RADIUS.md,
    lineHeight: 19,
  },
  field: {
    gap: 6,
  },
  label: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.textSecondary,
  },
  input: {
    backgroundColor: COLORS.bg,
    borderWidth: 1,
    borderColor: COLORS.borderStrong,
    borderRadius: RADIUS.md,
    paddingHorizontal: SPACING.md,
    paddingVertical: 11,
    fontSize: 15,
    color: COLORS.text,
    textAlign: 'right',
  },
  dangerSubmitBtn: {
    backgroundColor: COLORS.danger,
    borderRadius: RADIUS.md,
    paddingVertical: 14,
    alignItems: 'center',
    marginTop: 4,
  },
  dangerSubmitText: {
    color: COLORS.textInverse,
    fontSize: 14,
    fontWeight: '800',
  },
});
