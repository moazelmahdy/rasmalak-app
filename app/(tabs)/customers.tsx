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
import { MessageCircle, Search, Send, Users } from 'lucide-react-native';
import { EmptyState } from '@/components/EmptyState';
import { ScreenHeader } from '@/components/ScreenHeader';
import { StatusBadge } from '@/components/StatusBadge';
import { WhatsAppCampaignModal } from '@/components/WhatsAppCampaignModal';
import { CARD_ELEVATION, RADIUS, SPACING } from '@/config/theme';
import { useApp } from '@/context/AppContext';
import {
  getRetentionSummary,
  listCustomersWithMetrics,
  type CustomerSegmentFilter,
  type RetentionSummary,
} from '@/db/repositories/customersRepo';
import { openWhatsAppMessage } from '@/services/whatsapp';
import type { CustomerWithMetrics } from '@/types/models';
import { formatMoney, formatPercent } from '@/utils/format';

const SEGMENTS: { key: CustomerSegmentFilter; label: string }[] = [
  { key: 'all', label: 'الكل' },
  { key: 'vip', label: 'VIP (متكرر)' },
  { key: 'dormant', label: 'غايبين +45 يوم' },
  { key: 'returns', label: 'مرتجعات' },
  { key: 'credit', label: 'باقي حساب' },
];

export default function CustomersScreen() {
  const { settings, subscription, colors, refreshTick } = useApp();
  const currency = settings?.currency ?? 'EGP';

  const [filter, setFilter] = useState<CustomerSegmentFilter>('all');
  const [search, setSearch] = useState('');
  const [refreshing, setRefreshing] = useState(false);

  const [retention, setRetention] = useState<RetentionSummary | null>(null);
  const [allCustomers, setAllCustomers] = useState<CustomerWithMetrics[]>([]);
  const [customers, setCustomers] = useState<CustomerWithMetrics[]>([]);
  const [campaignOpen, setCampaignOpen] = useState(false);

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
              <View
                key={c.id}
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
              </View>
            ))
          )}
        </ScrollView>
      </View>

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
});
