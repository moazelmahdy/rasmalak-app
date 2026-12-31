import React, { useCallback, useEffect, useState } from 'react';
import {
  Alert,
  Modal,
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
import { FileText, MessageCircle, Plus, Search, Send, Users, X } from 'lucide-react-native';
import { EmptyState } from '@/components/EmptyState';
import { ScreenHeader } from '@/components/ScreenHeader';
import { StatusBadge } from '@/components/StatusBadge';
import { WhatsAppCampaignModal } from '@/components/WhatsAppCampaignModal';
import { CARD_ELEVATION, RADIUS, SPACING } from '@/config/theme';
import { useApp } from '@/context/AppContext';
import {
  getRetentionSummary,
  issueCustomerVoucher,
  listCustomersWithMetrics,
  listCustomerVouchers,
  type CustomerSegmentFilter,
  type RetentionSummary,
} from '@/db/repositories/customersRepo';
import { listOrdersByCustomer } from '@/db/repositories/ordersRepo';
import { openWhatsAppMessage } from '@/services/whatsapp';
import type { CustomerVoucher, CustomerWithMetrics, Order, OrderStatus } from '@/types/models';
import { formatDateTime, formatMoney, formatPercent, ORDER_STATUS_LABELS } from '@/utils/format';

const SEGMENTS: { key: CustomerSegmentFilter; label: string }[] = [
  { key: 'all', label: 'الكل' },
  { key: 'vip', label: 'VIP (متكرر)' },
  { key: 'dormant', label: 'غايبين +45 يوم' },
  { key: 'returns', label: 'مرتجعات' },
  { key: 'credit', label: 'باقي حساب' },
];

const ORDER_STATUS_TONE: Record<OrderStatus, 'info' | 'warning' | 'success' | 'danger' | 'neutral'> = {
  quote: 'info',
  shipping: 'warning',
  delivered: 'success',
  returned: 'danger',
};

export default function CustomersScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ customerId?: string }>();
  const { settings, subscription, colors, refreshTick } = useApp();
  const currency = settings?.currency ?? 'EGP';

  const [filter, setFilter] = useState<CustomerSegmentFilter>('all');
  const [search, setSearch] = useState('');
  const [refreshing, setRefreshing] = useState(false);

  const [retention, setRetention] = useState<RetentionSummary | null>(null);
  const [allCustomers, setAllCustomers] = useState<CustomerWithMetrics[]>([]);
  const [customers, setCustomers] = useState<CustomerWithMetrics[]>([]);
  const [campaignOpen, setCampaignOpen] = useState(false);

  const [selectedCustomer, setSelectedCustomer] = useState<CustomerWithMetrics | null>(null);
  const [customerOrders, setCustomerOrders] = useState<Order[]>([]);
  const [customerVouchers, setCustomerVouchers] = useState<CustomerVoucher[]>([]);
  const [previewVoucher, setPreviewVoucher] = useState<{
    customer: CustomerWithMetrics;
    voucher: CustomerVoucher;
  } | null>(null);
  const [loadingCustomerOrders, setLoadingCustomerOrders] = useState(false);

  const loadData = useCallback(async () => {
    const [ret, allList, filteredList] = await Promise.all([
      getRetentionSummary(),
      listCustomersWithMetrics(),
      listCustomersWithMetrics({ filter, search }),
    ]);
    setRetention(ret);
    setAllCustomers(allList);
    setCustomers(filteredList);
  }, [filter, search]);

  useEffect(() => {
    void loadData();
  }, [loadData, refreshTick]);

  const openCustomerOrders = useCallback(async (c: CustomerWithMetrics) => {
    setSelectedCustomer(c);
    setLoadingCustomerOrders(true);
    try {
      const [ords, vouchers] = await Promise.all([
        listOrdersByCustomer(c.id),
        listCustomerVouchers(c.id),
      ]);
      setCustomerOrders(ords);
      setCustomerVouchers(vouchers);
    } finally {
      setLoadingCustomerOrders(false);
    }
  }, []);

  const handleIssueVoucher = async (c: CustomerWithMetrics) => {
    if (!settings) return;
    const minPts = Math.max(1, settings.loyaltyRedeemPoints);
    if (c.pointsBalance < minPts) {
      Alert.alert(
        'نقاط غير كافية',
        `يحتاج العميل على الأقل ${minPts} نقطة لإصدار فاوتشر بقيمة ${formatMoney(settings.loyaltyRedeemValue, currency)}.`
      );
      return;
    }
    try {
      const v = await issueCustomerVoucher({
        customerId: c.id,
        pointsToRedeem: c.pointsBalance,
        settings,
      });
      await loadData();
      const updated = { ...c, pointsBalance: 0 };
      setSelectedCustomer(updated);
      setCustomerVouchers((prev) => [v, ...prev]);
      Alert.alert(
        'تم إصدار الفاوتشر',
        `الكود: ${v.code}\nالقيمة: ${formatMoney(v.discountAmount, currency)}\nصالح حتى: ${v.expiresAt}`
      );
    } catch (err) {
      Alert.alert('تنبيه', err instanceof Error ? err.message : 'تعذر إصدار الفاوتشر.');
    }
  };

  useEffect(() => {
    const cid = Number(params.customerId);
    if (!cid || allCustomers.length === 0) return;
    const found = allCustomers.find((c) => c.id === cid);
    if (found) {
      void openCustomerOrders(found);
    }
  }, [params.customerId, allCustomers, openCustomerOrders]);

  const onRefresh = async () => {
    setRefreshing(true);
    try {
      await loadData();
    } finally {
      setRefreshing(false);
    }
  };

  const handleOpenCampaign = () => {
    if (!subscription?.limits.whatsappCampaigns) {
      Alert.alert(
        'ميزة Pro',
        'حملات واتساب السريعة بالـ {الاسم} وشريط التقدم متاحة في باقة Pro أو خلال فترة التجربة المجانية.'
      );
      return;
    }
    setCampaignOpen(true);
  };

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: colors.headerBg }]} edges={['top']}>
      <View style={[styles.bodyWrap, { backgroundColor: colors.bg }]}>
        <ScreenHeader
          title="العملاء والاحتفاظ"
          subtitle={`${retention?.totalCustomers ?? 0} عميل مسجّل`}
        />

        <ScrollView
          contentContainerStyle={styles.scroll}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
        >
          {/* مؤشرات الاحتفاظ */}
          <View style={styles.kpiRow}>
            <View
              style={[
                styles.kpiCard,
                CARD_ELEVATION,
                { backgroundColor: colors.surface, borderColor: colors.border, shadowColor: colors.shadowColor },
              ]}
            >
              <Text style={[styles.kpiLabel, { color: colors.textMuted }]}>تكرار الشراء</Text>
              <Text style={[styles.kpiVal, { color: colors.text }]}>
                {formatPercent(retention?.repeatRatePercent ?? 0)}
              </Text>
            </View>
            <View
              style={[
                styles.kpiCard,
                CARD_ELEVATION,
                { backgroundColor: colors.surface, borderColor: colors.border, shadowColor: colors.shadowColor },
              ]}
            >
              <Text style={[styles.kpiLabel, { color: colors.textMuted }]}>متوسط الطلب</Text>
              <Text style={[styles.kpiVal, { color: colors.text }]}>
                {formatMoney(retention?.avgOrderValue ?? 0, currency)}
              </Text>
            </View>
            <View
              style={[
                styles.kpiCard,
                CARD_ELEVATION,
                { backgroundColor: colors.surface, borderColor: colors.border, shadowColor: colors.shadowColor },
              ]}
            >
              <Text style={[styles.kpiLabel, { color: colors.textMuted }]}>غايبين +45 يوم</Text>
              <Text style={[styles.kpiVal, { color: colors.warning }]}>
                {retention?.dormantCount ?? 0}
              </Text>
            </View>
          </View>

          <View
            style={[
              styles.searchBox,
              { backgroundColor: colors.surface, borderColor: colors.border },
            ]}
          >
            <Search size={17} color={colors.textMuted} />
            <TextInput
              value={search}
              onChangeText={setSearch}
              placeholder="بحث باسم العميل أو رقم التليفون..."
              placeholderTextColor={colors.textMuted}
              style={[styles.searchInput, { color: colors.text }]}
            />
          </View>

          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.filterStrip}
          >
            {SEGMENTS.map((seg) => {
              const active = filter === seg.key;
              return (
                <Pressable
                  key={seg.key}
                  onPress={() => setFilter(seg.key)}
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
                    {seg.label}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>

          <Pressable
            onPress={handleOpenCampaign}
            style={[
              styles.campaignBanner,
              CARD_ELEVATION,
              { backgroundColor: colors.heroProfitBg, shadowColor: colors.shadowColor },
            ]}
          >
            <Send size={18} color="#99F6E4" />
            <View style={{ flex: 1 }}>
              <Text style={styles.campaignTitle}>حملة واتساب سريعة</Text>
              <Text style={styles.campaignSub}>
                ابعت رسالة واحدة فيها {'{الاسم}'} لشريحة كاملة واحد ورا التاني
              </Text>
            </View>
          </Pressable>

          {customers.length === 0 ? (
            <EmptyState
              icon={<Users size={28} color={colors.primary} />}
              title="لا يوجد عملاء في هذه الشريحة"
              description="بيتم حفظ العملاء تلقائياً مع كل طلب تسجله في التطبيق."
            />
          ) : (
            customers.map((c) => (
              <Pressable
                key={c.id}
                onPress={() => void openCustomerOrders(c)}
                style={[
                  styles.card,
                  CARD_ELEVATION,
                  { backgroundColor: colors.surface, borderColor: colors.border, shadowColor: colors.shadowColor },
                ]}
              >
                <View style={styles.topRow}>
                  <View style={{ flex: 1, gap: 4 }}>
                    <View style={styles.nameLine}>
                      <Text style={[styles.name, { color: colors.text }]}>{c.name}</Text>
                      {c.orderCount >= 2 ? <StatusBadge label="VIP" tone="success" /> : null}
                      {settings?.loyaltyEnabled ? (
                        <StatusBadge label={`⭐ ${c.pointsBalance} نقطة`} tone="info" />
                      ) : null}
                      {c.returnCount >= 2 ? (
                        <StatusBadge label={`تحذير: ${c.returnCount} مرتجع`} tone="danger" />
                      ) : c.returnCount === 1 ? (
                        <StatusBadge label="1 مرتجع" tone="warning" />
                      ) : null}
                    </View>
                    <Text style={[styles.meta, { color: colors.textMuted }]}>
                      {c.phone || 'بدون رقم'} • {c.orderCount} طلب
                      {c.avgCycleDays !== null ? ` • يشتري كل ${c.avgCycleDays} يوم` : ''}
                    </Text>
                  </View>

                  {c.phone ? (
                    <Pressable
                      onPress={() =>
                        openWhatsAppMessage({
                          phone: c.phone,
                          message: `أهلاً ${c.name}، يسعدنا تواصلك مع ${settings?.storeName ?? 'متجرنا'}.`,
                          currency,
                        })
                      }
                      style={[styles.waBtn, { backgroundColor: colors.successBg }]}
                    >
                      <MessageCircle size={16} color={colors.success} />
                    </Pressable>
                  ) : null}
                </View>

                <View style={[styles.statsRow, { borderTopColor: colors.border }]}>
                  <Text style={[styles.statItem, { color: colors.textSecondary }]}>
                    المشتريات:{' '}
                    <Text style={[styles.statStrong, { color: colors.text }]}>
                      {formatMoney(c.totalSpent, currency)}
                    </Text>
                  </Text>
                  <Text style={[styles.statItem, { color: colors.textSecondary }]}>
                    المتبقي عليه:{' '}
                    <Text
                      style={[
                        styles.statStrong,
                        { color: c.totalDue > 0 ? colors.danger : colors.textMuted },
                      ]}
                    >
                      {formatMoney(c.totalDue, currency)}
                    </Text>
                  </Text>
                </View>

                <View style={[styles.cardActions, { borderTopColor: colors.border }]}>
                  <Pressable
                    onPress={() => void openCustomerOrders(c)}
                    style={[styles.cardActionBtn, { backgroundColor: colors.surfaceAlt }]}
                  >
                    <FileText size={13} color={colors.primary} />
                    <Text style={[styles.cardActionText, { color: colors.primary }]}>
                      سجل الطلبات ({c.orderCount})
                    </Text>
                  </Pressable>
                  <Pressable
                    onPress={() =>
                      router.push({ pathname: '/(tabs)/create', params: { customerId: String(c.id) } })
                    }
                    style={[styles.cardActionBtn, { backgroundColor: colors.primarySoft }]}
                  >
                    <Plus size={13} color={colors.primary} />
                    <Text style={[styles.cardActionText, { color: colors.primary }]}>طلب جديد</Text>
                  </Pressable>
                </View>
              </Pressable>
            ))
          )}
        </ScrollView>
      </View>

      <Modal
        visible={selectedCustomer !== null}
        animationType="slide"
        transparent
        onRequestClose={() => setSelectedCustomer(null)}
      >
        <View style={styles.modalBackdrop}>
          <View style={[styles.modalCard, { backgroundColor: colors.surface }]}>
            <View style={[styles.modalHeader, { borderBottomColor: colors.border }]}>
              <View style={{ flex: 1 }}>
                <Text style={[styles.modalTitle, { color: colors.text }]}>
                  {selectedCustomer?.name}
                </Text>
                <Text style={[styles.meta, { color: colors.textMuted }]}>
                  {selectedCustomer?.phone || 'بدون رقم'}
                </Text>
              </View>
              <Pressable onPress={() => setSelectedCustomer(null)} style={styles.closeBtn}>
                <X size={20} color={colors.textSecondary} />
              </Pressable>
            </View>

            {selectedCustomer ? (
              <View style={styles.modalKpiRow}>
                <View style={[styles.modalKpiBox, { backgroundColor: colors.surfaceAlt }]}>
                  <Text style={[styles.kpiLabel, { color: colors.textMuted }]}>الطلبات</Text>
                  <Text style={[styles.modalKpiVal, { color: colors.text }]}>
                    {selectedCustomer.orderCount}
                  </Text>
                </View>
                <View style={[styles.modalKpiBox, { backgroundColor: colors.surfaceAlt }]}>
                  <Text style={[styles.kpiLabel, { color: colors.textMuted }]}>المشتريات</Text>
                  <Text style={[styles.modalKpiVal, { color: colors.primary }]}>
                    {formatMoney(selectedCustomer.totalSpent, currency)}
                  </Text>
                </View>
                <View style={[styles.modalKpiBox, { backgroundColor: colors.surfaceAlt }]}>
                  <Text style={[styles.kpiLabel, { color: colors.textMuted }]}>المتبقي</Text>
                  <Text
                    style={[
                      styles.modalKpiVal,
                      { color: selectedCustomer.totalDue > 0 ? colors.danger : colors.textMuted },
                    ]}
                  >
                    {formatMoney(selectedCustomer.totalDue, currency)}
                  </Text>
                </View>
              </View>
            ) : null}

            {selectedCustomer && settings?.loyaltyEnabled ? (
              <View
                style={{
                  borderRadius: RADIUS.md,
                  borderWidth: 1,
                  borderColor: colors.primaryLight,
                  backgroundColor: colors.primarySoft,
                  padding: 10,
                  gap: 8,
                }}
              >
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                  <View>
                    <Text style={{ fontSize: 12, fontWeight: '800', color: colors.text }}>
                      ⭐ رصيد النقاط: {selectedCustomer.pointsBalance} نقطة
                    </Text>
                    <Text style={{ fontSize: 11, color: colors.textSecondary }}>
                      يساوي{' '}
                      {formatMoney(
                        (selectedCustomer.pointsBalance / Math.max(1, settings.loyaltyRedeemPoints)) *
                          settings.loyaltyRedeemValue,
                        currency
                      )}
                    </Text>
                  </View>
                  <Pressable
                    onPress={() => void handleIssueVoucher(selectedCustomer)}
                    style={{
                      backgroundColor: colors.primary,
                      paddingHorizontal: 10,
                      paddingVertical: 6,
                      borderRadius: RADIUS.md,
                    }}
                  >
                    <Text style={{ fontSize: 11, fontWeight: '800', color: colors.textInverse }}>
                      تحويل لفاوتشر
                    </Text>
                  </Pressable>
                </View>

                {customerVouchers.slice(0, 3).map((v) => {
                  const expired = !v.usedAt && v.expiresAt.slice(0, 10) < new Date().toISOString().slice(0, 10);
                  return (
                    <View
                      key={v.id}
                      style={{
                        flexDirection: 'row',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        backgroundColor: colors.surface,
                        borderRadius: RADIUS.sm,
                        padding: 8,
                        gap: 8,
                      }}
                    >
                      <View style={{ flex: 1 }}>
                        <Text style={{ fontSize: 12, fontWeight: '800', color: colors.text }}>
                          🎁 {v.code} • {formatMoney(v.discountAmount, currency)}
                        </Text>
                        <Text style={{ fontSize: 10, color: colors.textMuted }}>
                          {v.usedAt
                            ? 'تم استخدامه'
                            : expired
                              ? `منتهي (${v.expiresAt.slice(0, 10)})`
                              : `ساري حتى ${v.expiresAt.slice(0, 10)}`}
                        </Text>
                      </View>
                      {!v.usedAt && !expired ? (
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                          <Pressable
                            onPress={() =>
                              setPreviewVoucher({ customer: selectedCustomer, voucher: v })
                            }
                            style={{
                              backgroundColor: colors.primarySoft,
                              paddingHorizontal: 8,
                              paddingVertical: 4,
                              borderRadius: RADIUS.sm,
                            }}
                          >
                            <Text style={{ fontSize: 10, fontWeight: '800', color: colors.primary }}>
                              معاينة
                            </Text>
                          </Pressable>
                          {selectedCustomer.phone ? (
                            <Pressable
                              onPress={() =>
                                openWhatsAppMessage({
                                  phone: selectedCustomer.phone,
                                  message: `أهلاً ${selectedCustomer.name}، مبروك! تم إصدار فاوتشر خصم لك من ${settings.storeName}\nالكود: ${v.code}\nالقيمة: ${formatMoney(v.discountAmount, currency)}\nساري حتى: ${v.expiresAt.slice(0, 10)}`,
                                  currency,
                                })
                              }
                              style={{
                                backgroundColor: colors.successBg,
                                paddingHorizontal: 8,
                                paddingVertical: 4,
                                borderRadius: RADIUS.sm,
                              }}
                            >
                              <Text style={{ fontSize: 10, fontWeight: '800', color: colors.success }}>
                                واتساب
                              </Text>
                            </Pressable>
                          ) : null}
                        </View>
                      ) : null}
                    </View>
                  );
                })}
              </View>
            ) : null}

            <ScrollView contentContainerStyle={styles.modalList}>
              {loadingCustomerOrders ? (
                <Text style={[styles.emptyModalText, { color: colors.textMuted }]}>
                  جاري تحميل طلبات العميل...
                </Text>
              ) : customerOrders.length === 0 ? (
                <Text style={[styles.emptyModalText, { color: colors.textMuted }]}>
                  لا توجد طلبات مسجلة لهذا العميل حتى الآن.
                </Text>
              ) : (
                customerOrders.map((o) => (
                  <Pressable
                    key={o.id}
                    onPress={() => {
                      setSelectedCustomer(null);
                      router.push(`/order/${o.id}`);
                    }}
                    style={[
                      styles.custOrderItem,
                      { backgroundColor: colors.surfaceAlt, borderColor: colors.border },
                    ]}
                  >
                    <View style={styles.custOrderTop}>
                      <Text style={[styles.custOrderNum, { color: colors.text }]}>
                        #{o.orderNumber}
                      </Text>
                      <StatusBadge
                        label={ORDER_STATUS_LABELS[o.status]}
                        tone={ORDER_STATUS_TONE[o.status]}
                      />
                    </View>
                    <Text style={[styles.meta, { color: colors.textMuted }]}>
                      {formatDateTime(o.createdAt)}
                    </Text>
                    <View style={styles.custOrderMoney}>
                      <Text style={[styles.statItem, { color: colors.textSecondary }]}>
                        الإجمالي:{' '}
                        <Text style={[styles.statStrong, { color: colors.text }]}>
                          {formatMoney(o.totalAmount, currency)}
                        </Text>
                      </Text>
                      {o.remainingAmount > 0 ? (
                        <Text style={[styles.statItem, { color: colors.danger }]}>
                          متبقي: {formatMoney(o.remainingAmount, currency)}
                        </Text>
                      ) : (
                        <Text style={[styles.statItem, { color: colors.success }]}>مدفوع بالكامل</Text>
                      )}
                    </View>
                  </Pressable>
                ))
              )}
            </ScrollView>

            {selectedCustomer ? (
              <Pressable
                onPress={() => {
                  const cid = selectedCustomer.id;
                  setSelectedCustomer(null);
                  router.push({ pathname: '/(tabs)/create', params: { customerId: String(cid) } });
                }}
                style={[styles.newOrderForCustBtn, { backgroundColor: colors.primary }]}
              >
                <Plus size={16} color={colors.textInverse} />
                <Text style={[styles.newOrderForCustText, { color: colors.textInverse }]}>
                  إنشاء طلب جديد للعميل
                </Text>
              </Pressable>
            ) : null}
          </View>
        </View>
      </Modal>

      <Modal
        visible={previewVoucher !== null}
        animationType="fade"
        transparent
        onRequestClose={() => setPreviewVoucher(null)}
      >
        <View style={styles.modalBackdrop}>
          <View style={[styles.modalCard, { backgroundColor: colors.surface }]}>
            <View style={[styles.modalHeader, { borderBottomColor: colors.border }]}>
              <Text style={[styles.modalTitle, { color: colors.text, flex: 1 }]}>
                معاينة الفاوتشر قبل الإرسال
              </Text>
              <Pressable onPress={() => setPreviewVoucher(null)} style={styles.closeBtn}>
                <X size={20} color={colors.textSecondary} />
              </Pressable>
            </View>
            {previewVoucher ? (
              <View style={{ gap: 12 }}>
                <View
                  style={{
                    borderRadius: RADIUS.lg,
                    padding: 16,
                    backgroundColor: colors.heroProfitBg,
                    alignItems: 'center',
                    gap: 6,
                  }}
                >
                  <Text style={{ color: '#99F6E4', fontSize: 12, fontWeight: '700' }}>
                    {settings?.storeName ?? 'متجرك'}
                  </Text>
                  <Text style={{ color: '#FFFFFF', fontSize: 16, fontWeight: '900' }}>
                    🎁 قسيمة خصم خاصة
                  </Text>
                  <Text style={{ color: '#CCFBF1', fontSize: 12 }}>
                    مقدمة لـ: {previewVoucher.customer.name}
                  </Text>
                  <Text style={{ color: '#FFFFFF', fontSize: 26, fontWeight: '900', marginVertical: 4 }}>
                    {formatMoney(previewVoucher.voucher.discountAmount, currency)}
                  </Text>
                  <View
                    style={{
                      backgroundColor: 'rgba(255,255,255,0.16)',
                      paddingHorizontal: 14,
                      paddingVertical: 6,
                      borderRadius: RADIUS.full,
                    }}
                  >
                    <Text style={{ color: '#FFFFFF', fontSize: 13, fontWeight: '900' }}>
                      الكود: {previewVoucher.voucher.code}
                    </Text>
                  </View>
                  <Text style={{ color: '#CCFBF1', fontSize: 11, marginTop: 4 }}>
                    ساري حتى: {previewVoucher.voucher.expiresAt.slice(0, 10)}
                  </Text>
                </View>

                {previewVoucher.customer.phone ? (
                  <Pressable
                    onPress={() => {
                      const pv = previewVoucher;
                      setPreviewVoucher(null);
                      openWhatsAppMessage({
                        phone: pv.customer.phone,
                        message: `أهلاً ${pv.customer.name}، مبروك! تم إصدار فاوتشر خصم لك من ${settings?.storeName ?? 'متجرنا'}\nالكود: ${pv.voucher.code}\nالقيمة: ${formatMoney(pv.voucher.discountAmount, currency)}\nساري حتى: ${pv.voucher.expiresAt.slice(0, 10)}`,
                        currency,
                      });
                    }}
                    style={[styles.newOrderForCustBtn, { backgroundColor: '#15803D' }]}
                  >
                    <MessageCircle size={16} color="#FFFFFF" />
                    <Text style={[styles.newOrderForCustText, { color: '#FFFFFF' }]}>
                      إرسال الآن عبر واتساب
                    </Text>
                  </Pressable>
                ) : null}
              </View>
            ) : null}
          </View>
        </View>
      </Modal>

      <WhatsAppCampaignModal
        visible={campaignOpen}
        onClose={() => setCampaignOpen(false)}
        customers={allCustomers}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  bodyWrap: { flex: 1 },
  scroll: { padding: SPACING.lg, gap: SPACING.md, paddingBottom: 32 },
  kpiRow: { flexDirection: 'row', gap: 8 },
  kpiCard: { flex: 1, borderRadius: RADIUS.lg, borderWidth: 1, padding: SPACING.md, alignItems: 'center', gap: 4 },
  kpiLabel: { fontSize: 11, fontWeight: '600' },
  kpiVal: { fontSize: 15, fontWeight: '900' },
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
  filterStrip: { gap: 8 },
  filterChip: { paddingHorizontal: 14, paddingVertical: 7, borderRadius: RADIUS.full, borderWidth: 1 },
  filterText: { fontSize: 12, fontWeight: '700' },
  campaignBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderRadius: RADIUS.lg,
    padding: SPACING.md,
  },
  campaignTitle: { color: '#FFFFFF', fontSize: 14, fontWeight: '800' },
  campaignSub: { color: '#CCFBF1', fontSize: 11, marginTop: 2 },
  card: { borderRadius: RADIUS.lg, borderWidth: 1, padding: SPACING.md, gap: 10 },
  topRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  nameLine: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6 },
  name: { fontSize: 15, fontWeight: '800' },
  meta: { fontSize: 11 },
  waBtn: { width: 36, height: 36, borderRadius: RADIUS.full, alignItems: 'center', justifyContent: 'center' },
  statsRow: { flexDirection: 'row', justifyContent: 'space-between', paddingTop: 8, borderTopWidth: 1 },
  statItem: { fontSize: 12 },
  statStrong: { fontWeight: '800' },
  cardActions: { flexDirection: 'row', gap: 8, paddingTop: 8, borderTopWidth: 1 },
  cardActionBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 8,
    borderRadius: RADIUS.md,
  },
  cardActionText: { fontSize: 12, fontWeight: '800' },
  modalBackdrop: { flex: 1, backgroundColor: 'rgba(15, 23, 42, 0.5)', justifyContent: 'flex-end' },
  modalCard: { borderTopLeftRadius: RADIUS.xl, borderTopRightRadius: RADIUS.xl, maxHeight: '85%', padding: SPACING.lg, gap: 12 },
  modalHeader: { flexDirection: 'row', alignItems: 'center', paddingBottom: 10, borderBottomWidth: 1 },
  modalTitle: { fontSize: 16, fontWeight: '900' },
  closeBtn: { padding: 6 },
  modalKpiRow: { flexDirection: 'row', gap: 8 },
  modalKpiBox: { flex: 1, borderRadius: RADIUS.md, padding: 10, alignItems: 'center', gap: 2 },
  modalKpiVal: { fontSize: 13, fontWeight: '900' },
  modalList: { gap: 8, paddingBottom: 8 },
  emptyModalText: { textAlign: 'center', paddingVertical: 24, fontSize: 13 },
  custOrderItem: { borderRadius: RADIUS.md, borderWidth: 1, padding: 12, gap: 6 },
  custOrderTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  custOrderNum: { fontSize: 13, fontWeight: '800' },
  custOrderMoney: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 2 },
  newOrderForCustBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 12,
    borderRadius: RADIUS.md,
  },
  newOrderForCustText: { fontSize: 14, fontWeight: '800' },
});
