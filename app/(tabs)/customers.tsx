import React, { useCallback, useEffect, useState } from 'react';
import {
  Alert,
  Image,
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
import { FileText, Gift, MessageCircle, Plus, Search, Send, Store, Users, X } from 'lucide-react-native';
import Svg, { Path } from 'react-native-svg';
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
import { formatDateTime, formatMoney, formatPercent, getOrderStatusLabel } from '@/utils/format';

import { tr } from '@/utils/i18n';

const SEGMENTS: { key: CustomerSegmentFilter; label: string; labelEn: string }[] = [
  { key: 'all', label: 'الكل', labelEn: 'All' },
  { key: 'vip', label: 'VIP (متكرر)', labelEn: 'VIP (Repeat)' },
  { key: 'dormant', label: 'غايبين +45 يوم', labelEn: 'Inactive 45d+' },
  { key: 'returns', label: 'مرتجعات', labelEn: 'Returns' },
  { key: 'credit', label: 'باقي حساب', labelEn: 'Balance Due' },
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
  const { settings, subscription, colors, refreshTick, language } = useApp();
  const currency = settings?.currency ?? 'EGP';
  const vipMinOrders = settings?.vipMinOrders ?? 2;
  const dormantDays = settings?.dormantDays ?? 45;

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
      getRetentionSummary({ vipMinOrders, dormantDays }),
      listCustomersWithMetrics({ vipMinOrders, dormantDays }),
      listCustomersWithMetrics({ filter, search, vipMinOrders, dormantDays }),
    ]);
    setRetention(ret);
    setAllCustomers(allList);
    setCustomers(filteredList);
  }, [filter, search, vipMinOrders, dormantDays]);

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

  const handleIssueVoucher = (c: CustomerWithMetrics) => {
    if (!settings) return;
    const minPts = Math.max(1, settings.loyaltyRedeemPoints);
    if (c.pointsBalance < minPts) {
      Alert.alert(
        tr(language, 'نقاط غير كافية', 'Not enough points'),
        tr(
          language,
          `يحتاج العميل على الأقل ${minPts} نقطة لإصدار فاوتشر بقيمة ${formatMoney(settings.loyaltyRedeemValue, currency)}.`,
          `Customer needs at least ${minPts} points to issue a voucher worth ${formatMoney(settings.loyaltyRedeemValue, currency)}.`
        )
      );
      return;
    }

    const estVal =
      Math.round((c.pointsBalance / minPts) * settings.loyaltyRedeemValue * 100) / 100;
    const vDays = Math.max(1, settings.loyaltyVoucherDays || 30);

    Alert.alert(
      tr(language, 'تأكيد إصدار الفاوتشر', 'Confirm Voucher Issue'),
      tr(
        language,
        `هل تريد تحويل ${c.pointsBalance} نقطة للعميل "${c.name}" إلى فاوتشر خصم بقيمة ${formatMoney(estVal, currency)} (صالح ${vDays} يوم)؟\n\nسيتم تصفير رصيد النقاط بعد التأكيد.`,
        `Convert ${c.pointsBalance} points for "${c.name}" into a discount voucher worth ${formatMoney(estVal, currency)} (valid ${vDays} days)?\n\nPoints balance will reset to 0 after confirming.`
      ),
      [
        { text: tr(language, 'إلغاء', 'Cancel'), style: 'cancel' },
        {
          text: tr(language, 'تأكيد الإصدار', 'Confirm Issue'),
          onPress: () => {
            void (async () => {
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
                  tr(language, 'تم إصدار الفاوتشر', 'Voucher Issued'),
                  tr(
                    language,
                    `الكود: ${v.code}\nالقيمة: ${formatMoney(v.discountAmount, currency)}\nصالح حتى: ${v.expiresAt}`,
                    `Code: ${v.code}\nValue: ${formatMoney(v.discountAmount, currency)}\nValid until: ${v.expiresAt}`
                  )
                );
              } catch (err) {
                Alert.alert(
                  tr(language, 'تنبيه', 'Notice'),
                  err instanceof Error
                    ? err.message
                    : tr(language, 'تعذر إصدار الفاوتشر.', 'Could not issue voucher.')
                );
              }
            })();
          },
        },
      ]
    );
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
        tr(language, 'ميزة Pro', 'Pro Feature'),
        tr(
          language,
          'حملات واتساب السريعة بالـ {الاسم} وشريط التقدم متاحة في باقة Pro أو خلال فترة التجربة المجانية.',
          'Quick WhatsApp campaigns with {name} personalization and progress bar are available on Pro or during the free trial.'
        )
      );
      return;
    }
    setCampaignOpen(true);
  };

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: colors.bg }]} edges={['top']}>
      <View style={[styles.bodyWrap, { backgroundColor: colors.bg }]}>
        <ScreenHeader
          title={tr(language, 'العملاء', 'Customers')}
          subtitle={tr(language, `عدد العملاء: ${retention?.totalCustomers ?? 0}`, `Total customers: ${retention?.totalCustomers ?? 0}`)}
        />

        <ScrollView
          contentContainerStyle={styles.scroll}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
        >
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
              placeholder={tr(language, 'بحث بالاسم أو الرقم أو كود القسيمة...', 'Search by name, phone, or voucher code...')}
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
                    {seg.key === 'dormant'
                      ? tr(language, `غايبين +${dormantDays} يوم`, `Inactive ${dormantDays}d+`)
                      : language === 'en'
                      ? seg.labelEn
                      : seg.label}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>

          {customers.length === 0 ? (
            <EmptyState
              icon={<Users size={28} color={colors.primary} />}
              title={tr(language, 'لا يوجد عملاء في هذه الشريحة', 'No customers in this segment')}
              description={tr(language, 'بيتم حفظ العملاء تلقائياً مع كل طلب تسجله في التطبيق.', 'Customers are saved automatically with every order.')}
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
                      {c.orderCount >= vipMinOrders ? <StatusBadge label="VIP" tone="success" /> : null}
                      {settings?.loyaltyEnabled ? (
                        <StatusBadge
                          label={tr(language, `⭐ ${c.pointsBalance} نقطة`, `⭐ ${c.pointsBalance} pts`)}
                          tone="info"
                        />
                      ) : null}
                      {c.returnCount >= 2 ? (
                        <StatusBadge
                          label={tr(language, `تحذير: ${c.returnCount} مرتجع`, `Alert: ${c.returnCount} returns`)}
                          tone="danger"
                        />
                      ) : c.returnCount === 1 ? (
                        <StatusBadge label={tr(language, '1 مرتجع', '1 return')} tone="warning" />
                      ) : null}
                    </View>
                    <Text style={[styles.meta, { color: colors.textMuted }]}>
                      {c.phone || tr(language, 'بدون رقم', 'No phone')} • {c.orderCount} {tr(language, 'طلب', 'orders')}
                      {c.avgCycleDays !== null
                        ? tr(language, ` • يشتري كل ${c.avgCycleDays} يوم`, ` • buys every ${c.avgCycleDays}d`)
                        : ''}
                    </Text>
                  </View>

                  {c.phone ? (
                    <Pressable
                      onPress={() =>
                        openWhatsAppMessage({
                          phone: c.phone,
                          message: tr(
                            language,
                            `أهلاً ${c.name}، يسعدنا تواصلك مع ${settings?.storeName ?? 'متجرنا'}.`,
                            `Hello ${c.name}, thank you for shopping with ${settings?.storeName ?? 'our store'}.`
                          ),
                          currency,
                        })
                      }
                      style={{
                        flexDirection: 'row',
                        alignItems: 'center',
                        gap: 5,
                        paddingHorizontal: 10,
                        paddingVertical: 6,
                        borderRadius: RADIUS.full,
                        backgroundColor: '#E8F8EE',
                        borderWidth: 1,
                        borderColor: '#BBF7D0',
                      }}
                      accessibilityLabel={tr(language, 'فتح واتساب', 'Open WhatsApp')}
                    >
                      <Svg width={15} height={15} viewBox="0 0 24 24" fill="#25D366">
                        <Path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 0 1-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 0 1-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 0 1 2.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0 0 12.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 0 0 5.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 0 0-3.48-8.413Z" />
                      </Svg>
                      <Text style={{ fontSize: 11.5, fontWeight: '800', color: '#15803D' }}>
                        {tr(language, 'واتساب', 'WhatsApp')}
                      </Text>
                    </Pressable>
                  ) : null}
                </View>

                <View style={[styles.statsRow, { borderTopColor: colors.border }]}>
                  <Text style={[styles.statItem, { color: colors.textSecondary }]}>
                    {tr(language, 'المشتريات:', 'Total Spent:')}{' '}
                    <Text style={[styles.statStrong, { color: colors.text }]}>
                      {formatMoney(c.totalSpent, currency)}
                    </Text>
                  </Text>
                  <Text style={[styles.statItem, { color: colors.textSecondary }]}>
                    {tr(language, 'المتبقي عليه:', 'Balance Due:')}{' '}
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
                      {tr(language, `سجل الطلبات (${c.orderCount})`, `Order History (${c.orderCount})`)}
                    </Text>
                  </Pressable>
                  <Pressable
                    onPress={() =>
                      router.push({ pathname: '/(tabs)/create', params: { customerId: String(c.id) } })
                    }
                    style={[styles.cardActionBtn, { backgroundColor: colors.primarySoft }]}
                  >
                    <Plus size={13} color={colors.primary} />
                    <Text style={[styles.cardActionText, { color: colors.primary }]}>
                      {tr(language, 'طلب جديد', 'New Order')}
                    </Text>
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
                  {selectedCustomer?.phone || tr(language, 'بدون رقم', 'No phone')}
                </Text>
              </View>
              <Pressable onPress={() => setSelectedCustomer(null)} style={styles.closeBtn}>
                <X size={20} color={colors.textSecondary} />
              </Pressable>
            </View>

            {selectedCustomer ? (
              <View style={styles.modalKpiRow}>
                <View style={[styles.modalKpiBox, { backgroundColor: colors.surfaceAlt }]}>
                  <Text style={[styles.kpiLabel, { color: colors.textMuted }]}>
                    {tr(language, 'الطلبات', 'Orders')}
                  </Text>
                  <Text style={[styles.modalKpiVal, { color: colors.text }]}>
                    {selectedCustomer.orderCount}
                  </Text>
                </View>
                <View style={[styles.modalKpiBox, { backgroundColor: colors.surfaceAlt }]}>
                  <Text style={[styles.kpiLabel, { color: colors.textMuted }]}>
                    {tr(language, 'المشتريات', 'Spent')}
                  </Text>
                  <Text style={[styles.modalKpiVal, { color: colors.primary }]}>
                    {formatMoney(selectedCustomer.totalSpent, currency)}
                  </Text>
                </View>
                <View style={[styles.modalKpiBox, { backgroundColor: colors.surfaceAlt }]}>
                  <Text style={[styles.kpiLabel, { color: colors.textMuted }]}>
                    {tr(language, 'المتبقي', 'Due')}
                  </Text>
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
                      {tr(
                        language,
                        `⭐ رصيد النقاط: ${selectedCustomer.pointsBalance} نقطة`,
                        `⭐ Points balance: ${selectedCustomer.pointsBalance} pts`
                      )}
                    </Text>
                    <Text style={{ fontSize: 11, color: colors.textSecondary }}>
                      {tr(language, 'يساوي', 'Worth')}{' '}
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
                      {tr(language, 'تحويل لفاوتشر', 'Redeem Voucher')}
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
                            ? tr(language, 'تم استخدامه', 'Used')
                            : expired
                              ? tr(
                                  language,
                                  `منتهي (${v.expiresAt.slice(0, 10)})`,
                                  `Expired (${v.expiresAt.slice(0, 10)})`
                                )
                              : tr(
                                  language,
                                  `ساري حتى ${v.expiresAt.slice(0, 10)}`,
                                  `Valid until ${v.expiresAt.slice(0, 10)}`
                                )}
                        </Text>
                      </View>
                      {!v.usedAt && !expired && selectedCustomer.phone ? (
                        <Pressable
                          onPress={() => {
                            const sName = settings.storeName?.trim() ?? '';
                            const fromAr = sName ? ` من ${sName}` : '';
                            const fromEn = sName ? ` from ${sName}` : '';
                            openWhatsAppMessage({
                              phone: selectedCustomer.phone,
                              message: tr(
                                language,
                                `أهلاً ${selectedCustomer.name}، مبروك! تم إصدار فاوتشر خصم لك${fromAr}\nالكود: ${v.code}\nالقيمة: ${formatMoney(v.discountAmount, currency)}\nساري حتى: ${v.expiresAt.slice(0, 10)}`,
                                `Hi ${selectedCustomer.name}, congratulations! A discount voucher has been issued for you${fromEn}\nCode: ${v.code}\nValue: ${formatMoney(v.discountAmount, currency)}\nValid until: ${v.expiresAt.slice(0, 10)}`
                              ),
                              currency,
                            });
                          }}
                          accessibilityLabel={tr(language, 'إرسال عبر واتساب', 'Send via WhatsApp')}
                          style={{
                            flexDirection: 'row',
                            alignItems: 'center',
                            gap: 4,
                            backgroundColor: '#E8F8EE',
                            borderWidth: 1,
                            borderColor: '#BBF7D0',
                            paddingHorizontal: 9,
                            paddingVertical: 5,
                            borderRadius: RADIUS.full,
                          }}
                        >
                          <Svg width={14} height={14} viewBox="0 0 24 24" fill="#25D366">
                            <Path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 0 1-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 0 1-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 0 1 2.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0 0 12.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 0 0 5.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 0 0-3.48-8.413Z" />
                          </Svg>
                          <Text style={{ fontSize: 11, fontWeight: '800', color: '#15803D' }}>
                            {tr(language, 'واتساب', 'WhatsApp')}
                          </Text>
                        </Pressable>
                      ) : null}
                    </View>
                  );
                })}
              </View>
            ) : null}

            <ScrollView contentContainerStyle={styles.modalList}>
              {loadingCustomerOrders ? (
                <Text style={[styles.emptyModalText, { color: colors.textMuted }]}>
                  {tr(language, 'جاري تحميل طلبات العميل...', 'Loading customer orders...')}
                </Text>
              ) : customerOrders.length === 0 ? (
                <Text style={[styles.emptyModalText, { color: colors.textMuted }]}>
                  {tr(
                    language,
                    'لا توجد طلبات مسجلة لهذا العميل حتى الآن.',
                    'No orders recorded for this customer yet.'
                  )}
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
                        label={getOrderStatusLabel(o.status, language)}
                        tone={ORDER_STATUS_TONE[o.status]}
                      />
                    </View>
                    <Text style={[styles.meta, { color: colors.textMuted }]}>
                      {formatDateTime(o.createdAt, language)}
                    </Text>
                    <View style={styles.custOrderMoney}>
                      <Text style={[styles.statItem, { color: colors.textSecondary }]}>
                        {tr(language, 'الإجمالي:', 'Total:')}{' '}
                        <Text style={[styles.statStrong, { color: colors.text }]}>
                          {formatMoney(o.totalAmount, currency)}
                        </Text>
                      </Text>
                      {o.remainingAmount > 0 ? (
                        <Text style={[styles.statItem, { color: colors.danger }]}>
                          {tr(language, 'متبقي:', 'Due:')} {formatMoney(o.remainingAmount, currency)}
                        </Text>
                      ) : (
                        <Text style={[styles.statItem, { color: colors.success }]}>
                          {tr(language, 'مدفوع بالكامل', 'Paid in full')}
                        </Text>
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
                  {tr(language, 'إنشاء طلب جديد للعميل', 'Create New Order for Customer')}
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
                {tr(language, 'معاينة الفاوتشر قبل الإرسال', 'Preview Voucher Before Sending')}
              </Text>
              <Pressable onPress={() => setPreviewVoucher(null)} style={styles.closeBtn}>
                <X size={20} color={colors.textSecondary} />
              </Pressable>
            </View>
            {previewVoucher ? (() => {
              const sName = settings?.storeName?.trim() ?? '';
              const unitLabel =
                currency === 'SAR'
                  ? tr(language, 'ريال', 'SAR')
                  : currency === 'AED'
                    ? tr(language, 'درهم', 'AED')
                    : tr(language, 'جنيه', 'EGP');
              const fromAr = sName ? ` من ${sName}` : '';
              const fromEn = sName ? ` from ${sName}` : '';
              const expDate = previewVoucher.voucher.expiresAt.slice(0, 10);
              return (
                <View style={{ gap: 12 }}>
                  {/* Luxury Emerald & Gold Perforated Ticket Voucher */}
                  <View
                    style={{
                      flexDirection: 'row',
                      borderRadius: 16,
                      overflow: 'hidden',
                      borderWidth: 1,
                      borderColor: '#E3C78A',
                      backgroundColor: '#FBF9F5',
                    }}
                  >
                    {/* Emerald Stub with Merchant Logo & Name */}
                    <View
                      style={{
                        width: 98,
                        backgroundColor: '#0E4439',
                        paddingVertical: 10,
                        paddingHorizontal: 6,
                        alignItems: 'center',
                        justifyContent: 'center',
                        gap: 4,
                        borderLeftWidth: 1,
                        borderLeftColor: 'rgba(227,199,138,0.45)',
                        borderStyle: 'dashed',
                      }}
                    >
                      <View
                        style={{
                          width: 40,
                          height: 40,
                          borderRadius: 20,
                          borderWidth: 1.5,
                          borderColor: '#E3C78A',
                          backgroundColor: 'rgba(227,199,138,0.12)',
                          alignItems: 'center',
                          justifyContent: 'center',
                          overflow: 'hidden',
                        }}
                      >
                        {settings?.logoUri ? (
                          <Image
                            source={{ uri: settings.logoUri }}
                            style={{ width: 38, height: 38, borderRadius: 19 }}
                          />
                        ) : (
                          <Store size={19} color="#E3C78A" />
                        )}
                      </View>
                      <Text
                        style={{
                          color: sName ? '#E3C78A' : 'rgba(227,199,138,0.72)',
                          fontSize: 10.5,
                          fontFamily: 'Tajawal_700Bold',
                          textAlign: 'center',
                        }}
                        numberOfLines={1}
                      >
                        {sName || tr(language, 'اسم متجرك', 'Your Store')}
                      </Text>
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 3 }}>
                        <Gift size={11} color="rgba(227,199,138,0.85)" />
                        <Text style={{ color: 'rgba(227,199,138,0.85)', fontSize: 9.5, fontFamily: 'Tajawal_500Medium' }}>
                          {tr(language, 'بطاقة هدايا', 'Gift Card')}
                        </Text>
                      </View>
                    </View>

                    {/* Warm Ivory Main Panel */}
                    <View
                      style={{
                        flex: 1,
                        backgroundColor: '#FBF9F5',
                        paddingVertical: 10,
                        paddingHorizontal: 10,
                        alignItems: 'center',
                        justifyContent: 'center',
                        gap: 4,
                      }}
                    >
                      <Text style={{ color: '#0E4439', fontSize: 12.5, fontFamily: 'Tajawal_900Black' }}>
                        ✦ {tr(language, 'قسيمة خصم', 'Discount Voucher')} ✦
                      </Text>
                      <Text style={{ color: '#57534E', fontSize: 10.5, fontFamily: 'Tajawal_500Medium' }}>
                        {tr(
                          language,
                          `مقدمة لـ: ${previewVoucher.customer.name}`,
                          `For: ${previewVoucher.customer.name}`
                        )}
                      </Text>
                      <Text style={{ color: '#0E4439', fontSize: 21, fontFamily: 'Tajawal_900Black' }}>
                        {tr(
                          language,
                          `خصم ${formatMoney(previewVoucher.voucher.discountAmount, currency)} ${unitLabel}`,
                          `${formatMoney(previewVoucher.voucher.discountAmount, currency)} ${unitLabel} OFF`
                        )}
                      </Text>
                      <View
                        style={{
                          backgroundColor: '#F5EFE2',
                          borderWidth: 1,
                          borderColor: '#D4AF6A',
                          borderStyle: 'dashed',
                          paddingHorizontal: 10,
                          paddingVertical: 3,
                          borderRadius: RADIUS.full,
                        }}
                      >
                        <Text style={{ color: '#0E4439', fontSize: 10.5, fontFamily: 'Tajawal_800ExtraBold' }}>
                          {tr(language, 'رمز الكوبون:', 'Code:')} {previewVoucher.voucher.code}
                        </Text>
                      </View>
                      <Text style={{ color: '#64748B', fontSize: 9.5, fontFamily: 'Tajawal_700Bold' }}>
                        {tr(language, 'صالح حتى:', 'Valid until:')} {expDate}
                      </Text>
                    </View>
                  </View>

                  {previewVoucher.customer.phone ? (
                    <Pressable
                      onPress={() => {
                        const pv = previewVoucher;
                        setPreviewVoucher(null);
                        openWhatsAppMessage({
                          phone: pv.customer.phone,
                          message: tr(
                            language,
                            `أهلاً ${pv.customer.name}، مبروك! تم إصدار قسيمة خصم لك${fromAr}\nقيمة الخصم: ${formatMoney(pv.voucher.discountAmount, currency)} ${unitLabel}\nرمز الكوبون: ${pv.voucher.code}\nصالح حتى: ${expDate}`,
                            `Hi ${pv.customer.name}, congratulations! A discount voucher has been issued for you${fromEn}\nDiscount: ${formatMoney(pv.voucher.discountAmount, currency)} ${unitLabel}\nCode: ${pv.voucher.code}\nValid until: ${expDate}`
                          ),
                          currency,
                        });
                      }}
                      style={[styles.newOrderForCustBtn, { backgroundColor: '#15803D' }]}
                    >
                      <MessageCircle size={16} color="#FFFFFF" />
                      <Text style={[styles.newOrderForCustText, { color: '#FFFFFF' }]}>
                        {tr(language, 'إرسال الآن عبر واتساب', 'Send Now via WhatsApp')}
                      </Text>
                    </Pressable>
                  ) : null}
                </View>
              );
            })() : null}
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
