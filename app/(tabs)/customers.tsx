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
import { MessageCircle, Search, Users } from 'lucide-react-native';
import { EmptyState } from '@/components/EmptyState';
import { ScreenHeader } from '@/components/ScreenHeader';
import { StatusBadge } from '@/components/StatusBadge';
import { COLORS, RADIUS, SPACING } from '@/config/theme';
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
  { key: 'credit', label: 'عليهم آجل' },
];

export default function CustomersScreen() {
  const { settings, refreshTick } = useApp();
  const currency = settings?.currency ?? 'SAR';

  const [filter, setFilter] = useState<CustomerSegmentFilter>('all');
  const [search, setSearch] = useState('');
  const [refreshing, setRefreshing] = useState(false);

  const [retention, setRetention] = useState<RetentionSummary | null>(null);
  const [customers, setCustomers] = useState<CustomerWithMetrics[]>([]);

  const loadData = useCallback(async () => {
    const [ret, list] = await Promise.all([
      getRetentionSummary(),
      listCustomersWithMetrics({ filter, search }),
    ]);
    setRetention(ret);
    setCustomers(list);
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

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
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
          <View style={styles.kpiCard}>
            <Text style={styles.kpiLabel}>تكرار الشراء</Text>
            <Text style={styles.kpiVal}>
              {formatPercent(retention?.repeatRatePercent ?? 0)}
            </Text>
          </View>
          <View style={styles.kpiCard}>
            <Text style={styles.kpiLabel}>متوسط الطلب</Text>
            <Text style={styles.kpiVal}>
              {formatMoney(retention?.avgOrderValue ?? 0, currency)}
            </Text>
          </View>
          <View style={styles.kpiCard}>
            <Text style={styles.kpiLabel}>غايبين +45 يوم</Text>
            <Text style={[styles.kpiVal, { color: COLORS.warning }]}>
              {retention?.dormantCount ?? 0}
            </Text>
          </View>
        </View>

        {/* بحث + فلاتر */}
        <View style={styles.searchBox}>
          <Search size={17} color={COLORS.textMuted} />
          <TextInput
            value={search}
            onChangeText={setSearch}
            placeholder="بحث باسم العميل أو رقم التليفون..."
            placeholderTextColor={COLORS.textMuted}
            style={styles.searchInput}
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
                style={[styles.filterChip, active && styles.filterChipActive]}
              >
                <Text style={[styles.filterText, active && styles.filterTextActive]}>
                  {seg.label}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>

        <Pressable
          onPress={() =>
            Alert.alert(
              'حملات واتساب السريعة (المرحلة الثانية)',
              'هنبني شاشة إرسال رسائل الشرائح بمتغير {الاسم} وشريط التقدم بالكامل في المرحلة الثانية.'
            )
          }
          style={styles.campaignBanner}
        >
          <MessageCircle size={18} color={COLORS.success} />
          <Text style={styles.campaignText}>
            حملة واتساب سريعة للشريحة المختارة — جاهزة للبناء في المرحلة الثانية
          </Text>
        </Pressable>

        {customers.length === 0 ? (
          <EmptyState
            icon={<Users size={28} color={COLORS.primary} />}
            title="لا يوجد عملاء في هذه الشريحة"
            description="بيتم حفظ العملاء تلقائياً مع كل طلب تسجله في التطبيق."
          />
        ) : (
          customers.map((c) => (
            <View key={c.id} style={styles.card}>
              <View style={styles.topRow}>
                <View style={{ flex: 1, gap: 4 }}>
                  <View style={styles.nameLine}>
                    <Text style={styles.name}>{c.name}</Text>
                    {c.orderCount >= 2 ? <StatusBadge label="VIP" tone="success" /> : null}
                    {c.returnCount >= 2 ? (
                      <StatusBadge label={`تحذير: ${c.returnCount} مرتجع`} tone="danger" />
                    ) : c.returnCount === 1 ? (
                      <StatusBadge label="1 مرتجع" tone="warning" />
                    ) : null}
                  </View>
                  <Text style={styles.meta}>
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
                    style={styles.waBtn}
                  >
                    <MessageCircle size={16} color={COLORS.success} />
                  </Pressable>
                ) : null}
              </View>

              <View style={styles.statsRow}>
                <Text style={styles.statItem}>
                  المشتريات:{' '}
                  <Text style={styles.statStrong}>{formatMoney(c.totalSpent, currency)}</Text>
                </Text>
                <Text style={styles.statItem}>
                  المتبقي عليه:{' '}
                  <Text
                    style={[
                      styles.statStrong,
                      { color: c.totalDue > 0 ? COLORS.danger : COLORS.textMuted },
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
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: COLORS.bg },
  scroll: { padding: SPACING.lg, gap: SPACING.md, paddingBottom: 32 },
  kpiRow: { flexDirection: 'row', gap: 8 },
  kpiCard: {
    flex: 1,
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: SPACING.md,
    alignItems: 'center',
    gap: 4,
  },
  kpiLabel: { fontSize: 11, color: COLORS.textMuted, fontWeight: '600' },
  kpiVal: { fontSize: 16, fontWeight: '900', color: COLORS.text },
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
  searchInput: { flex: 1, fontSize: 14, color: COLORS.text, textAlign: 'right' },
  filterStrip: { gap: 8 },
  filterChip: {
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: RADIUS.full,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  filterChipActive: { backgroundColor: COLORS.primary, borderColor: COLORS.primary },
  filterText: { fontSize: 12, fontWeight: '700', color: COLORS.textSecondary },
  filterTextActive: { color: COLORS.textInverse },
  campaignBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: COLORS.successBg,
    borderRadius: RADIUS.md,
    padding: SPACING.md,
  },
  campaignText: { flex: 1, fontSize: 12, fontWeight: '700', color: COLORS.success },
  card: {
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: SPACING.md,
    gap: 10,
  },
  topRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  nameLine: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6 },
  name: { fontSize: 15, fontWeight: '800', color: COLORS.text },
  meta: { fontSize: 11, color: COLORS.textMuted },
  waBtn: {
    width: 36,
    height: 36,
    borderRadius: RADIUS.full,
    backgroundColor: COLORS.successBg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  statsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: COLORS.surfaceAlt,
  },
  statItem: { fontSize: 12, color: COLORS.textSecondary },
  statStrong: { fontWeight: '800', color: COLORS.text },
});
