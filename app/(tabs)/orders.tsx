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
import { useLocalSearchParams, useRouter } from 'expo-router';
import {
  ArrowRightLeft,
  Bell,
  CheckCircle2,
  ClipboardList,
  FileText,
  MessageCircle,
  RotateCcw,
  Search,
  Trash2,
  User,
} from 'lucide-react-native';
import Svg, { Path } from 'react-native-svg';
import { AppModal } from '@/components/AppModal';
import { EmptyState } from '@/components/EmptyState';
import { MonthYearPicker } from '@/components/MonthYearPicker';
import { ScreenHeader } from '@/components/ScreenHeader';
import { StatusBadge, type BadgeTone } from '@/components/StatusBadge';
import { CARD_ELEVATION, RADIUS, SPACING } from '@/config/theme';
import { useApp } from '@/context/AppContext';
import {
  convertQuoteToOrder,
  deliverAndCollectOrder,
  listOrders,
  listPaymentReminders,
  markOrderReturned,
  softDeleteOrder,
  type OrderListFilter,
} from '@/db/repositories/ordersRepo';
import { buildBalanceReminderMessage, openWhatsAppMessage } from '@/services/whatsapp';
import type { Order, OrderStatus } from '@/types/models';
import {
  formatDateTime,
  formatMoney,
  getOrderStatusLabel,
  getPaymentMethodLabel,
  getPaymentTypeLabel,
  ORDER_STATUS_LABELS,
  PAYMENT_METHOD_LABELS,
  PAYMENT_TYPE_LABELS,
  parseAmount,
} from '@/utils/format';
import { tr } from '@/utils/i18n';

const STATUS_FILTERS: { key: OrderListFilter; label: string; labelEn: string }[] = [
  { key: 'all', label: 'الكل', labelEn: 'All' },
  { key: 'shipping', label: 'قيد الشحن', labelEn: 'Shipping' },
  { key: 'credit_deposit', label: 'آجل / عربون', labelEn: 'Credit / Deposit' },
  { key: 'delivered', label: 'مُسلّم', labelEn: 'Delivered' },
  { key: 'returned', label: 'مرتجع', labelEn: 'Returned' },
  { key: 'quote', label: 'عروض أسعار', labelEn: 'Quotes' },
];

const STATUS_TONE: Record<OrderStatus, BadgeTone> = {
  quote: 'purple',
  shipping: 'info',
  delivered: 'success',
  returned: 'danger',
};

export default function OrdersScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ openReminders?: string; filter?: string }>();
  const { settings, colors, refreshTick, triggerRefresh, language } = useApp();
  const currency = settings?.currency ?? 'EGP';

  const now = new Date();
  const [year, setYear] = useState(now.getFullYear());
  const [month, setMonth] = useState<number | null>(now.getMonth() + 1);
  const [multiSelect, setMultiSelect] = useState(false);
  const [selectedMonths, setSelectedMonths] = useState<number[]>([now.getMonth() + 1]);
  const [statusFilter, setStatusFilter] = useState<OrderListFilter>('all');
  const [search, setSearch] = useState('');
  const [refreshing, setRefreshing] = useState(false);

  const [orders, setOrders] = useState<Order[]>([]);
  const [reminders, setReminders] = useState<Order[]>([]);
  const [remindersModalOpen, setRemindersModalOpen] = useState(false);

  useEffect(() => {
    if (params.openReminders === '1') {
      setRemindersModalOpen(true);
    }
  }, [params.openReminders]);

  useEffect(() => {
    if (
      params.filter &&
      ['all', 'shipping', 'credit_deposit', 'delivered', 'returned', 'quote'].includes(params.filter)
    ) {
      setStatusFilter(params.filter as OrderListFilter);
    }
  }, [params.filter]);

  // Return modal state
  const [returnTarget, setReturnTarget] = useState<Order | null>(null);
  const [shippingLoss, setShippingLoss] = useState('');
  const [returnNote, setReturnNote] = useState('');
  const [processingReturn, setProcessingReturn] = useState(false);

  const loadData = useCallback(async () => {
    const [list, remList] = await Promise.all([
      listOrders({
        year,
        month,
        months: multiSelect ? selectedMonths : undefined,
        filter: statusFilter,
        search,
      }),
      listPaymentReminders(),
    ]);
    setOrders(list);
    setReminders(remList);
  }, [year, month, multiSelect, selectedMonths, statusFilter, search]);

  const todayPrefix = new Date().toISOString().slice(0, 10);
  const dueRemindersCount = reminders.filter(
    (r) => (r.paymentDueDate ?? '').slice(0, 10) <= todayPrefix
  ).length;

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
      tr(language, 'تحويل عرض السعر لطلب', 'Convert Quote to Order'),
      tr(
        language,
        `سيتم تحويل #${order.orderNumber} إلى طلب فعلي وخصم كميات المنتجات من المخزون تلقائياً.`,
        `#${order.orderNumber} will be converted to an active order and stock will be deducted automatically.`
      ),
      [
        { text: tr(language, 'إلغاء', 'Cancel'), style: 'cancel' },
        {
          text: tr(language, 'تحويل الآن', 'Convert Now'),
          onPress: async () => {
            try {
              await convertQuoteToOrder(order.id);
              triggerRefresh();
            } catch (err) {
              Alert.alert(
                tr(language, 'تنبيه المخزون', 'Stock Alert'),
                err instanceof Error
                  ? err.message
                  : tr(language, 'تعذر التحويل.', 'Could not convert quote.')
              );
            }
          },
        },
      ]
    );
  };

  const handleDeliverCollect = (order: Order) => {
    const hasRemaining = order.remainingAmount > 0;
    const msg = hasRemaining
      ? tr(
          language,
          `تأكيد تسليم الطلب #${order.orderNumber} وتحصيل المتبقي (${formatMoney(order.remainingAmount, currency)})؟`,
          `Confirm delivering order #${order.orderNumber} and collecting remaining balance (${formatMoney(order.remainingAmount, currency)})?`
        )
      : tr(
          language,
          `تأكيد تسليم الطلب #${order.orderNumber}؟`,
          `Confirm delivering order #${order.orderNumber}?`
        );

    Alert.alert(
      hasRemaining
        ? tr(language, 'تسليم وتحصيل المتبقي', 'Deliver & Collect Balance')
        : tr(language, 'تأكيد التسليم', 'Confirm Delivery'),
      msg,
      [
        { text: tr(language, 'إلغاء', 'Cancel'), style: 'cancel' },
        {
          text: tr(language, 'تأكيد', 'Confirm'),
          onPress: async () => {
            await deliverAndCollectOrder(order.id);
            triggerRefresh();
          },
        },
      ]
    );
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
      Alert.alert(
        tr(language, 'خطأ', 'Error'),
        err instanceof Error
          ? err.message
          : tr(language, 'تعذر تسجيل المرتجع.', 'Could not record return.')
      );
    } finally {
      setProcessingReturn(false);
    }
  };

  const handleWhatsAppReminder = async (order: Order) => {
    const message = buildBalanceReminderMessage({
      customerName: order.customerName,
      storeName: settings?.storeName ?? tr(language, 'المتجر', 'Store'),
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

  const inputStyle = [
    styles.input,
    { backgroundColor: colors.surfaceAlt, borderColor: colors.borderStrong, color: colors.text },
  ];

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: colors.headerBg }]} edges={['top']}>
      <View style={[styles.bodyWrap, { backgroundColor: colors.bg }]}>
        <ScreenHeader
          title={tr(language, 'الطلبات وعروض الأسعار', 'Orders & Quotes')}
          subtitle={tr(language, `${orders.length} سجل في الفترة المختارة`, `${orders.length} records in selected period`)}
        />

        <MonthYearPicker
          year={year}
          month={month}
          onChange={(y, m) => {
            setYear(y);
            setMonth(m);
          }}
          multiSelect={multiSelect}
          selectedMonths={selectedMonths}
          onMultiSelectChange={(multi, months) => {
            setMultiSelect(multi);
            setSelectedMonths(months);
          }}
          allowFullYear
        />

        <View style={styles.controlsArea}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <View
              style={[
                styles.searchBox,
                { flex: 1, backgroundColor: colors.surface, borderColor: colors.border },
              ]}
            >
              <Search size={17} color={colors.textMuted} />
              <TextInput
                value={search}
                onChangeText={setSearch}
                placeholder={tr(language, 'بحث باسم العميل أو التليفون أو رقم الطلب...', 'Search by customer, phone, or order #...')}
                placeholderTextColor={colors.textMuted}
                style={[styles.searchInput, { color: colors.text }]}
              />
            </View>
            <Pressable
              onPress={() => setRemindersModalOpen(true)}
              accessibilityLabel={tr(language, 'تذكيرات السداد', 'Payment reminders')}
              style={{
                width: 44,
                height: 44,
                borderRadius: RADIUS.md,
                borderWidth: 1,
                backgroundColor: dueRemindersCount > 0 ? colors.dangerBg : colors.surface,
                borderColor: dueRemindersCount > 0 ? colors.danger : colors.border,
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Bell size={19} color={dueRemindersCount > 0 ? colors.danger : colors.textSecondary} />
              {dueRemindersCount > 0 ? (
                <View
                  style={{
                    position: 'absolute',
                    top: -5,
                    left: -5,
                    minWidth: 18,
                    height: 18,
                    borderRadius: 9,
                    backgroundColor: colors.danger,
                    alignItems: 'center',
                    justifyContent: 'center',
                    paddingHorizontal: 4,
                  }}
                >
                  <Text style={{ color: '#FFFFFF', fontSize: 10, fontWeight: '900' }}>
                    {dueRemindersCount}
                  </Text>
                </View>
              ) : null}
            </Pressable>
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
                  style={[
                    styles.filterChip,
                    {
                      backgroundColor: active ? colors.primary : colors.surface,
                      borderColor: active ? colors.primary : colors.border,
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.filterText,
                      { color: active ? colors.textInverse : colors.textSecondary },
                    ]}
                  >
                    {language === 'en' ? f.labelEn : f.label}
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
              icon={<ClipboardList size={28} color={colors.primary} />}
              title={tr(language, 'لا توجد طلبات هنا', 'No orders found')}
              description={tr(language, 'اعمل أول طلب أو عرض سعر من تبويب «جديد» وهيتابع المخزون والأرباح تلقائياً.', 'Create your first order or quote from the New tab.')}
              actionLabel={tr(language, '+ إنشاء طلب جديد', '+ New Order')}
              onAction={() => router.push('/(tabs)/create')}
            />
          ) : (
            orders.map((order) => {
              const hasRemaining =
                order.status !== 'returned' && order.status !== 'quote' && order.remainingAmount > 0;

              return (
                <View
                  key={order.id}
                  style={[
                    styles.orderCard,
                    CARD_ELEVATION,
                    {
                      backgroundColor: colors.surface,
                      borderColor: colors.border,
                      shadowColor: colors.shadowColor,
                    },
                  ]}
                >
                  <View style={styles.orderTop}>
                    <View style={{ flex: 1, gap: 3 }}>
                      <View style={styles.nameRow}>
                        <Pressable
                          disabled={!order.customerId}
                          onPress={() => {
                            if (order.customerId) {
                              router.push({
                                pathname: '/(tabs)/customers',
                                params: { customerId: String(order.customerId) },
                              });
                            }
                          }}
                          style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}
                        >
                          {order.customerId ? <User size={13} color={colors.primary} /> : null}
                          <Text
                            style={[
                              styles.customerName,
                              { color: order.customerId ? colors.primary : colors.text },
                            ]}
                          >
                            {order.customerName}
                          </Text>
                        </Pressable>
                        <StatusBadge
                          label={getOrderStatusLabel(order.status, language)}
                          tone={STATUS_TONE[order.status]}
                        />
                      </View>
                      <Text style={[styles.metaText, { color: colors.textMuted }]}>
                        #{order.orderNumber} • {formatDateTime(order.createdAt, language)}
                        {order.customerPhone ? ` • ${order.customerPhone}` : ''}
                      </Text>
                    </View>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                      {order.customerPhone ? (
                        <Pressable
                          onPress={() =>
                            openWhatsAppMessage({
                              phone: order.customerPhone,
                              message: tr(
                                language,
                                `أهلاً ${order.customerName}، بخصوص طلبك رقم #${order.orderNumber} من ${settings?.storeName ?? 'متجرنا'}.`,
                                `Hello ${order.customerName}, regarding your order #${order.orderNumber} from ${settings?.storeName ?? 'our store'}.`
                              ),
                              currency,
                            })
                          }
                          accessibilityLabel={tr(language, 'فتح واتساب', 'Open WhatsApp')}
                          style={{
                            width: 34,
                            height: 34,
                            borderRadius: 10,
                            backgroundColor: '#E8F8EE',
                            borderWidth: 1,
                            borderColor: '#BBF7D0',
                            alignItems: 'center',
                            justifyContent: 'center',
                          }}
                        >
                          <Svg width={17} height={17} viewBox="0 0 24 24" fill="#25D366">
                            <Path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 0 1-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 0 1-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 0 1 2.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0 0 12.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 0 0 5.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 0 0-3.48-8.413Z" />
                          </Svg>
                        </Pressable>
                      ) : null}
                      <Pressable
                        onPress={() => router.push(`/order/${order.id}`)}
                        accessibilityLabel={tr(language, 'عرض الإيصال', 'View Receipt')}
                        style={{
                          width: 34,
                          height: 34,
                          borderRadius: 10,
                          backgroundColor: '#E6F4F1',
                          borderWidth: 1,
                          borderColor: '#A7F3D0',
                          alignItems: 'center',
                          justifyContent: 'center',
                        }}
                      >
                        <FileText size={17} color="#0E4439" />
                      </Pressable>
                    </View>
                  </View>

                  <View style={[styles.moneyRow, { backgroundColor: colors.surfaceAlt }]}>
                    <View style={styles.moneyCell}>
                      <Text style={[styles.moneyLabel, { color: colors.textMuted }]}>
                        {tr(language, 'الإجمالي', 'Total')}
                      </Text>
                      <Text style={[styles.moneyVal, { color: colors.text }]}>
                        {formatMoney(order.totalAmount, currency)}
                      </Text>
                    </View>
                    <View style={styles.moneyCell}>
                      <Text style={[styles.moneyLabel, { color: colors.textMuted }]}>
                        {tr(language, 'المدفوع', 'Paid')}
                      </Text>
                      <Text style={[styles.moneyVal, { color: colors.success }]}>
                        {formatMoney(order.paidAmount, currency)}
                      </Text>
                    </View>
                    <View style={styles.moneyCell}>
                      <Text style={[styles.moneyLabel, { color: colors.textMuted }]}>
                        {tr(language, 'المتبقي', 'Remaining')}
                      </Text>
                      <Text
                        style={[
                          styles.moneyVal,
                          { color: order.remainingAmount > 0 ? colors.danger : colors.textMuted },
                        ]}
                      >
                        {formatMoney(order.remainingAmount, currency)}
                      </Text>
                    </View>
                  </View>

                  <Text style={[styles.paymentNote, { color: colors.textSecondary }]}>
                    {getPaymentTypeLabel(order.paymentType, language)} ({getPaymentMethodLabel(order.paymentMethod, language)})
                  </Text>

                  <View style={[styles.actionsWrap, { borderTopColor: colors.border }]}>
                    {order.status === 'quote' ? (
                      <>
                        <Pressable
                          onPress={() => handleConvertQuote(order)}
                          style={[styles.actionBtn, { backgroundColor: colors.primary }]}
                        >
                          <ArrowRightLeft size={14} color={colors.textInverse} />
                          <Text style={[styles.actionText, { color: colors.textInverse }]}>
                            {tr(language, 'تحويل لطلب وخصم المخزون', 'Convert to Order')}
                          </Text>
                        </Pressable>
                        <Pressable
                          onPress={() => {
                            Alert.alert(
                              tr(language, 'حذف عرض السعر', 'Delete Quote'),
                              tr(language, `هل تريد إلغاء وحذف عرض السعر #${order.orderNumber}؟`, `Delete quote #${order.orderNumber}?`),
                              [
                                { text: tr(language, 'إلغاء', 'Cancel'), style: 'cancel' },
                                {
                                  text: tr(language, 'حذف', 'Delete'),
                                  style: 'destructive',
                                  onPress: async () => {
                                    await softDeleteOrder(order.id);
                                    triggerRefresh();
                                  },
                                },
                              ]
                            );
                          }}
                          accessibilityLabel={tr(language, 'حذف عرض السعر', 'Delete Quote')}
                          style={[styles.actionBtn, { backgroundColor: colors.dangerBg }]}
                        >
                          <Trash2 size={14} color={colors.danger} />
                        </Pressable>
                      </>
                    ) : null}

                    {(order.status === 'shipping' || hasRemaining) && order.status !== 'returned' ? (
                      <Pressable
                        onPress={() => handleDeliverCollect(order)}
                        style={[styles.actionBtn, { backgroundColor: colors.successBg }]}
                      >
                        <CheckCircle2 size={14} color={colors.success} />
                        <Text style={[styles.actionText, { color: colors.success }]}>
                          {order.status === 'delivered'
                            ? tr(language, 'تحصيل المتبقي', 'Collect Balance')
                            : tr(language, 'تسليم وتحصيل', 'Deliver & Collect')}
                        </Text>
                      </Pressable>
                    ) : null}

                    {hasRemaining && order.customerPhone ? (
                      <Pressable
                        onPress={() => handleWhatsAppReminder(order)}
                        style={[
                          styles.actionBtn,
                          {
                            backgroundColor: colors.successBg,
                            borderWidth: 1,
                            borderColor: colors.success,
                          },
                        ]}
                      >
                        <MessageCircle size={14} color={colors.success} />
                        <Text style={[styles.actionText, { color: colors.success }]}>
                          {tr(language, 'تذكير واتساب', 'WhatsApp Reminder')}
                        </Text>
                      </Pressable>
                    ) : null}

                    {order.status !== 'returned' && order.status !== 'quote' ? (
                      <Pressable
                        onPress={() => openReturnModal(order)}
                        style={[styles.actionBtn, { backgroundColor: colors.dangerBg }]}
                      >
                        <RotateCcw size={14} color={colors.danger} />
                        <Text style={[styles.actionText, { color: colors.danger }]}>
                          {tr(language, 'مرتجع', 'Return')}
                        </Text>
                      </Pressable>
                    ) : null}
                  </View>
                </View>
              );
            })
          )}
        </ScrollView>
      </View>

      <AppModal
        visible={Boolean(returnTarget)}
        title={tr(
          language,
          `تسجيل مرتجع #${returnTarget?.orderNumber ?? ''}`,
          `Record Return #${returnTarget?.orderNumber ?? ''}`
        )}
        onClose={() => setReturnTarget(null)}
      >
        <Text
          style={[
            styles.returnInfo,
            { backgroundColor: colors.warningBg, color: colors.warning },
          ]}
        >
          {tr(
            language,
            `عند التأكيد: هترجع كميات المنتجات للمخزون تلقائياً، وهتتسجل خسارة الشحن كمصروف، وهيزيد عدّاد تحذير المرتجعات على العميل (${returnTarget?.customerName}).`,
            `On confirm: product quantities return to stock automatically, shipping loss is logged as an expense, and the return counter increases for (${returnTarget?.customerName}).`
          )}
        </Text>

        <View style={styles.field}>
          <Text style={[styles.label, { color: colors.textSecondary }]}>
            {tr(
              language,
              'خسارة الشحن (تُسجل كمصروف مرتجعات)',
              'Shipping Loss (logged as return expense)'
            )}
          </Text>
          <TextInput
            value={shippingLoss}
            onChangeText={setShippingLoss}
            keyboardType="decimal-pad"
            placeholder="0"
            placeholderTextColor={colors.textMuted}
            style={inputStyle}
          />
        </View>

        <View style={styles.field}>
          <Text style={[styles.label, { color: colors.textSecondary }]}>
            {tr(language, 'سبب المرتجع (اختياري)', 'Return Reason (optional)')}
          </Text>
          <TextInput
            value={returnNote}
            onChangeText={setReturnNote}
            placeholder={tr(
              language,
              'مثال: العميل لم يرد على المندوب',
              'e.g. Customer did not answer courier'
            )}
            placeholderTextColor={colors.textMuted}
            style={inputStyle}
          />
        </View>

        <Pressable
          onPress={handleConfirmReturn}
          disabled={processingReturn}
          style={[styles.dangerSubmitBtn, { backgroundColor: colors.danger }, processingReturn && { opacity: 0.6 }]}
        >
          <Text style={styles.dangerSubmitText}>
            {processingReturn
              ? tr(language, 'جاري التنفيذ...', 'Processing...')
              : tr(language, 'تأكيد المرتجع واسترجاع المخزون', 'Confirm Return & Restock')}
          </Text>
        </Pressable>
      </AppModal>

      <AppModal
        visible={remindersModalOpen}
        title={tr(
          language,
          `تذكيرات سداد المتبقي (${reminders.length})`,
          `Payment Reminders (${reminders.length})`
        )}
        onClose={() => setRemindersModalOpen(false)}
      >
        {reminders.length === 0 ? (
          <Text style={{ textAlign: 'center', color: colors.textMuted, paddingVertical: 16, fontSize: 13 }}>
            {tr(
              language,
              'لا توجد تذكيرات سداد مجدولة حالياً. يمكنك تحديد موعد سداد عند إنشاء طلب بعربون أو آجل.',
              'No payment reminders scheduled yet. Set a due date when creating a credit or deposit order.'
            )}
          </Text>
        ) : (
          reminders.map((rem) => {
            const dueStr = (rem.paymentDueDate ?? '').slice(0, 10);
            const isDue = dueStr <= todayPrefix;
            return (
              <View
                key={rem.id}
                style={{
                  borderWidth: 1,
                  borderColor: isDue ? colors.danger : colors.border,
                  backgroundColor: isDue ? colors.dangerBg : colors.surfaceAlt,
                  borderRadius: RADIUS.md,
                  padding: 12,
                  marginBottom: 10,
                  gap: 6,
                }}
              >
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                  <Text style={{ fontSize: 14, fontWeight: '800', color: colors.text }}>
                    {rem.customerName}
                  </Text>
                  <Text style={{ fontSize: 11, fontWeight: '800', color: isDue ? colors.danger : colors.primary }}>
                    {isDue
                      ? tr(language, `🔔 مستحق (${dueStr})`, `🔔 Due (${dueStr})`)
                      : `📅 ${dueStr}`}
                  </Text>
                </View>
                <Text style={{ fontSize: 12, color: colors.textSecondary }}>
                  {tr(
                    language,
                    `طلب #${rem.orderNumber} • المتبقي: ${formatMoney(rem.remainingAmount, currency)}`,
                    `Order #${rem.orderNumber} • Remaining: ${formatMoney(rem.remainingAmount, currency)}`
                  )}
                </Text>
                <View style={{ flexDirection: 'row', gap: 8, marginTop: 4 }}>
                  {rem.customerPhone ? (
                    <Pressable
                      onPress={() => {
                        setRemindersModalOpen(false);
                        void handleWhatsAppReminder(rem);
                      }}
                      style={[styles.actionBtn, { backgroundColor: colors.successBg }]}
                    >
                      <MessageCircle size={13} color={colors.success} />
                      <Text style={[styles.actionText, { color: colors.success }]}>
                        {tr(language, 'تذكير واتساب', 'WhatsApp Reminder')}
                      </Text>
                    </Pressable>
                  ) : null}
                  <Pressable
                    onPress={() => {
                      setRemindersModalOpen(false);
                      handleDeliverCollect(rem);
                    }}
                    style={[styles.actionBtn, { backgroundColor: colors.primary }]}
                  >
                    <CheckCircle2 size={13} color={colors.textInverse} />
                    <Text style={[styles.actionText, { color: colors.textInverse }]}>
                      {tr(language, 'تحصيل المتبقي', 'Collect Balance')}
                    </Text>
                  </Pressable>
                </View>
              </View>
            );
          })
        )}
      </AppModal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  bodyWrap: { flex: 1 },
  controlsArea: { paddingHorizontal: SPACING.lg, paddingTop: SPACING.md, gap: SPACING.sm },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderWidth: 1,
    borderRadius: RADIUS.md,
    paddingHorizontal: SPACING.md,
    paddingVertical: 10,
  },
  searchInput: { flex: 1, fontSize: 14, textAlign: 'right' },
  filterStrip: { gap: 8, paddingBottom: 4 },
  filterChip: {
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: RADIUS.full,
    borderWidth: 1,
  },
  filterText: { fontSize: 12, fontWeight: '700' },
  scroll: { padding: SPACING.lg, gap: SPACING.md, paddingBottom: 32 },
  orderCard: { borderRadius: RADIUS.lg, borderWidth: 1, padding: SPACING.md, gap: 10 },
  orderTop: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 8 },
  nameRow: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 8 },
  customerName: { fontSize: 15, fontWeight: '800' },
  metaText: { fontSize: 11 },
  moneyRow: { flexDirection: 'row', borderRadius: RADIUS.md, padding: 10, gap: 6 },
  moneyCell: { flex: 1, alignItems: 'center', gap: 3 },
  moneyLabel: { fontSize: 10, fontWeight: '600' },
  moneyVal: { fontSize: 13, fontWeight: '800' },
  paymentNote: { fontSize: 11, fontWeight: '600' },
  actionsWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, paddingTop: 8, borderTopWidth: 1 },
  actionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: RADIUS.md,
  },
  actionText: { fontSize: 12, fontWeight: '700' },
  returnInfo: { fontSize: 12, padding: 12, borderRadius: RADIUS.md, lineHeight: 19 },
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
  dangerSubmitBtn: { borderRadius: RADIUS.md, paddingVertical: 14, alignItems: 'center', marginTop: 4 },
  dangerSubmitText: { color: '#FFFFFF', fontSize: 14, fontWeight: '800' },
});
