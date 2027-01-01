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
  Award,
  ChevronDown,
  ChevronLeft,
  ChevronUp,
  FileText,
  Package,
  Plus,
  PlusCircle,
  Receipt,
  Sparkles,
  Trash2,
  TrendingDown,
  TrendingUp,
  Wallet,
} from 'lucide-react-native';
import { AppModal } from '@/components/AppModal';
import { MonthYearPicker } from '@/components/MonthYearPicker';
import { ScreenHeader } from '@/components/ScreenHeader';
import { CARD_ELEVATION, RADIUS, SPACING } from '@/config/theme';
import { useApp } from '@/context/AppContext';
import { getDb } from '@/db/client';
import { getActiveCatalogCount } from '@/db/repositories/productsRepo';
import { seedDemoData } from '@/db/seedDemoData';
import {
  exportExpensesReportAsPdf,
  exportProductPerformanceAsPdf,
  exportYearlyComparisonAsPdf,
} from '@/services/invoiceExport';
import {
  createExpense,
  deleteExpense,
  getPeriodProductPerformance,
  getPeriodProfitSummary,
  getTotalCapitalSummary,
  getYearlyMonthlyBreakdown,
  listCustomExpenseCategories,
  listExpenses,
  type ProductPerformanceRow,
} from '@/db/repositories/analyticsRepo';
import type {
  Expense,
  ExpenseCategory,
  MonthlyBreakdownRow,
  PeriodProfitSummary,
  TotalCapitalSummary,
} from '@/types/models';
import {
  ARABIC_MONTHS,
  EXPENSE_CATEGORY_LABELS,
  formatMoney,
  formatPercent,
  formatShortDate,
  parseAmount,
} from '@/utils/format';
import { tr } from '@/utils/i18n';

const BUILTIN_CATEGORIES: ExpenseCategory[] = ['ads', 'packaging', 'shipping', 'returns'];

export default function ProfitsScreen() {
  const { settings, subscription, colors, refreshTick, triggerRefresh, language } = useApp();
  const router = useRouter();
  const currency = settings?.currency ?? 'EGP';

  const now = new Date();
  const [year, setYear] = useState(now.getFullYear());
  const [month, setMonth] = useState<number | null>(now.getMonth() + 1);
  const [multiSelect, setMultiSelect] = useState(false);
  const [selectedMonths, setSelectedMonths] = useState<number[]>([now.getMonth() + 1]);
  const [refreshing, setRefreshing] = useState(false);
  const [isNewStore, setIsNewStore] = useState(false);
  const [seedingDemo, setSeedingDemo] = useState(false);

  const [summary, setSummary] = useState<PeriodProfitSummary | null>(null);
  const [capital, setCapital] = useState<TotalCapitalSummary | null>(null);
  const [yearlyRows, setYearlyRows] = useState<MonthlyBreakdownRow[]>([]);
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [customCategories, setCustomCategories] = useState<string[]>([]);

  // Quick Expense modal
  const [expModalOpen, setExpModalOpen] = useState(false);
  const [expCategory, setExpCategory] = useState<ExpenseCategory>('ads');
  const [customCatName, setCustomCatName] = useState('');
  const [expAmount, setExpAmount] = useState('');
  const [expNote, setExpNote] = useState('');
  const [savingExp, setSavingExp] = useState(false);
  const [showExpensesList, setShowExpensesList] = useState(false);
  const [exportingExpensesPdf, setExportingExpensesPdf] = useState(false);
  const [showYearlyList, setShowYearlyList] = useState(false);
  const [yearlySort, setYearlySort] = useState<'chronological' | 'most_sales' | 'least_sales' | 'highest_profit'>('chronological');
  const [exportingYearlyPdf, setExportingYearlyPdf] = useState(false);
  const [productPerfRows, setProductPerfRows] = useState<ProductPerformanceRow[]>([]);
  const [showProductPerf, setShowProductPerf] = useState(false);
  const [perfSort, setPerfSort] = useState<'highest_margin' | 'lowest_margin' | 'most_sold' | 'least_sold'>('highest_margin');
  const [exportingPerfPdf, setExportingPerfPdf] = useState(false);

  const loadData = useCallback(async () => {
    const activeMonths = multiSelect ? selectedMonths : undefined;
    const db = await getDb();
    const [pSummary, capSummary, expList, savedCustomCats, perfList, catalogCount, orderCountRow] = await Promise.all([
      getPeriodProfitSummary({ year, month, months: activeMonths }),
      getTotalCapitalSummary(),
      listExpenses({ year, month, months: activeMonths, limit: 25 }),
      listCustomExpenseCategories(),
      getPeriodProductPerformance({ year, month, months: activeMonths }),
      getActiveCatalogCount(),
      db.getFirstAsync<{ cnt: number }>('SELECT COUNT(*) AS cnt FROM orders WHERE is_deleted = 0'),
    ]);
    setSummary(pSummary);
    setCapital(capSummary);
    setExpenses(expList);
    setCustomCategories(savedCustomCats);
    setProductPerfRows(perfList);
    setIsNewStore(catalogCount === 0 && (orderCountRow?.cnt ?? 0) === 0);

    if (month === null && !multiSelect) {
      const breakdown = await getYearlyMonthlyBreakdown(year);
      setYearlyRows(breakdown);
    } else {
      setYearlyRows([]);
    }
  }, [year, month, multiSelect, selectedMonths]);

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

  const openExpenseModal = () => {
    setExpCategory('ads');
    setCustomCatName('');
    setExpAmount('');
    setExpNote('');
    setExpModalOpen(true);
  };

  const handleSaveExpense = async () => {
    const amt = parseAmount(expAmount);
    if (amt <= 0) {
      Alert.alert('تنبيه', 'اكتب مبلغ المصروف بشكل صحيح.');
      return;
    }
    if (expCategory === 'other' && !customCatName.trim()) {
      Alert.alert('تنبيه', 'اكتب اسم نوع المصروف المخصص (مثال: إيجار، خامات، تصوير).');
      return;
    }

    setSavingExp(true);
    try {
      const targetDate =
        month !== null
          ? new Date(year, month - 1, Math.min(now.getDate(), 28)).toISOString()
          : new Date().toISOString();

      await createExpense({
        category: expCategory,
        customCategory: expCategory === 'other' ? customCatName.trim() : undefined,
        amount: amt,
        note: expNote,
        expenseDate: targetDate,
      });
      setExpAmount('');
      setExpNote('');
      setCustomCatName('');
      setExpModalOpen(false);
      triggerRefresh();
    } catch (err) {
      Alert.alert('خطأ', err instanceof Error ? err.message : 'تعذر تسجيل المصروف.');
    } finally {
      setSavingExp(false);
    }
  };

  const handleDeleteExpense = (exp: Expense) => {
    const label = exp.customCategory || EXPENSE_CATEGORY_LABELS[exp.category];
    Alert.alert(
      'حذف المصروف',
      `هل تريد حذف مصروف "${label}" بقيمة ${formatMoney(exp.amount, currency)}؟`,
      [
        { text: 'إلغاء', style: 'cancel' },
        {
          text: 'حذف',
          style: 'destructive',
          onPress: async () => {
            await deleteExpense(exp.id);
            triggerRefresh();
          },
        },
      ]
    );
  };

  const restrictHistory = subscription ? !subscription.limits.fullHistoryProfits : false;
  const periodLabel = multiSelect
    ? `${selectedMonths.map((m) => ARABIC_MONTHS[m - 1]).join(' + ')} ${year}`
    : month !== null
      ? `${ARABIC_MONTHS[month - 1]} ${year}`
      : `سنة ${year} بالكامل`;
  const isProfitPositive = (summary?.netProfit ?? 0) >= 0;

  const cardStyle = [
    styles.card,
    CARD_ELEVATION,
    { backgroundColor: colors.surface, borderColor: colors.border, shadowColor: colors.shadowColor },
  ];
  const inputStyle = [
    styles.input,
    { backgroundColor: colors.surfaceAlt, borderColor: colors.borderStrong, color: colors.text },
  ];

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: colors.headerBg }]} edges={['top']}>
      <View style={[styles.bodyWrap, { backgroundColor: colors.bg }]}>
        <ScreenHeader
          title={tr(language, 'الأرباح ورأس المال', 'Profits & Capital')}
          subtitle={settings?.storeName}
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
          restrictToCurrentMonth={restrictHistory}
        />

        <ScrollView
          contentContainerStyle={styles.scroll}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
        >
          {isNewStore ? (
            <View
              style={[
                styles.quickStartCard,
                CARD_ELEVATION,
                {
                  backgroundColor: colors.surface,
                  borderColor: colors.primaryLight,
                  shadowColor: colors.shadowColor,
                },
              ]}
            >
              <View style={styles.quickStartHeader}>
                <Text style={[styles.quickStartTitle, { color: colors.text }]}>
                  {tr(language, 'مرحباً بك في راس مالك 👋 — ابدأ في 3 خطوات', 'Welcome to RasMalak 👋 — Start in 3 steps')}
                </Text>
                <Text style={[styles.quickStartSub, { color: colors.textSecondary }]}>
                  {tr(
                    language,
                    'شغّال لأول مرة؟ ابدأ بأي خطوة من دول والتطبيق هيحسب كل شيء تلقائياً:',
                    'First time here? Pick any step below and everything calculates automatically:'
                  )}
                </Text>
              </View>

              <Pressable
                onPress={() => router.push('/(tabs)/inventory')}
                style={[styles.quickStartRow, { backgroundColor: colors.surfaceAlt, borderColor: colors.border }]}
              >
                <View style={[styles.quickStartNum, { backgroundColor: colors.primary }]}>
                  <Text style={styles.quickStartNumText}>1</Text>
                </View>
                <Package size={18} color={colors.primary} />
                <View style={{ flex: 1 }}>
                  <Text style={[styles.quickStartRowTitle, { color: colors.text }]}>
                    {tr(language, 'أضف أول منتج أو خدمة في المخزون', 'Add your first product or service')}
                  </Text>
                  <Text style={[styles.quickStartRowSub, { color: colors.textMuted }]}>
                    {tr(language, 'حدّد التكلفة وسعر البيع لحساب رأس المال والأرباح', 'Set cost & sale price to track capital and profits')}
                  </Text>
                </View>
                <ChevronLeft size={16} color={colors.textMuted} />
              </Pressable>

              <Pressable
                onPress={() => router.push('/(tabs)/create')}
                style={[styles.quickStartRow, { backgroundColor: colors.surfaceAlt, borderColor: colors.border }]}
              >
                <View style={[styles.quickStartNum, { backgroundColor: colors.primary }]}>
                  <Text style={styles.quickStartNumText}>2</Text>
                </View>
                <PlusCircle size={18} color={colors.primary} />
                <View style={{ flex: 1 }}>
                  <Text style={[styles.quickStartRowTitle, { color: colors.text }]}>
                    {tr(language, 'سجّل أول طلب أو عرض سعر', 'Create your first order or quote')}
                  </Text>
                  <Text style={[styles.quickStartRowSub, { color: colors.textMuted }]}>
                    {tr(language, 'أصدر إيصال PDF بـ QR Code وتابع الدفع والولاء', 'Issue PDF receipts with QR code, payments & loyalty')}
                  </Text>
                </View>
                <ChevronLeft size={16} color={colors.textMuted} />
              </Pressable>

              <Pressable
                disabled={seedingDemo}
                onPress={() => {
                  Alert.alert(
                    tr(language, 'بيانات تجريبية', 'Demo Data'),
                    tr(
                      language,
                      'هنضيف منتجات وطلبات ومصاريف تجريبية تشوف بيها شكل التقارير والأرباح، وتقدر تمسحها في أي وقت من الإعدادات.',
                      'We will load sample products, orders, and expenses to explore reports. You can clear them anytime from Settings.'
                    ),
                    [
                      { text: tr(language, 'إلغاء', 'Cancel'), style: 'cancel' },
                      {
                        text: tr(language, 'تحميل البيانات', 'Load Demo Data'),
                        onPress: async () => {
                          setSeedingDemo(true);
                          try {
                            await seedDemoData();
                            triggerRefresh();
                          } finally {
                            setSeedingDemo(false);
                          }
                        },
                      },
                    ]
                  );
                }}
                style={[
                  styles.quickStartRow,
                  { backgroundColor: colors.primarySoft, borderColor: colors.primaryLight },
                  seedingDemo && { opacity: 0.6 },
                ]}
              >
                <View style={[styles.quickStartNum, { backgroundColor: colors.primaryDark }]}>
                  <Text style={styles.quickStartNumText}>3</Text>
                </View>
                <Sparkles size={18} color={colors.primary} />
                <View style={{ flex: 1 }}>
                  <Text style={[styles.quickStartRowTitle, { color: colors.primaryDark }]}>
                    {seedingDemo
                      ? tr(language, 'جاري تحميل البيانات...', 'Loading demo data...')
                      : tr(language, 'جرّب التطبيق ببيانات تجريبية جاهزة', 'Try with ready sample data')}
                  </Text>
                  <Text style={[styles.quickStartRowSub, { color: colors.primary }]}>
                    {tr(language, 'شوف التطبيق مليان أرقام وتقارير، وامسحها من الإعدادات وقت ما تحب', 'Preview live reports & clear anytime from Settings')}
                  </Text>
                </View>
                <ChevronLeft size={16} color={colors.primary} />
              </Pressable>
            </View>
          ) : null}

          {/* كارت صافي الربح والخسارة */}
          <View
            style={[
              styles.heroCard,
              CARD_ELEVATION,
              {
                backgroundColor: isProfitPositive ? colors.heroProfitBg : colors.heroLossBg,
                shadowColor: colors.shadowColor,
              },
            ]}
          >
            <View style={styles.heroTopRow}>
              <Text style={styles.heroLabel}>صافي الربح — {periodLabel}</Text>
              <View style={styles.marginBadge}>
                {isProfitPositive ? (
                  <TrendingUp size={14} color="#99F6E4" />
                ) : (
                  <TrendingDown size={14} color="#FECACA" />
                )}
                <Text style={styles.marginBadgeText}>
                  هامش {formatPercent(summary?.marginPercent ?? 0)}
                </Text>
              </View>
            </View>

            <Text style={styles.heroAmount}>
              {formatMoney(summary?.netProfit ?? 0, currency)}
            </Text>

            {summary && summary.profitDelta !== null ? (
              <Text style={styles.comparisonText}>
                {summary.profitDelta >= 0 ? '▲' : '▼'}{' '}
                {formatMoney(Math.abs(summary.profitDelta), currency)}{' '}
                {summary.profitDeltaPercent !== null
                  ? `(${summary.profitDeltaPercent >= 0 ? '+' : ''}${summary.profitDeltaPercent.toFixed(0)}%) `
                  : ''}
                مقارنة بـ {month !== null ? 'الشهر السابق' : 'السنة السابقة'}
              </Text>
            ) : null}

            <View style={styles.pnlBreakdown}>
              <View style={styles.pnlCol}>
                <Text style={styles.pnlColLabel}>المبيعات المحصّلة</Text>
                <Text style={styles.pnlColVal}>
                  {formatMoney(summary?.collectedSales ?? 0, currency)}
                </Text>
              </View>
              <View style={styles.pnlDivider} />
              <View style={styles.pnlCol}>
                <Text style={styles.pnlColLabel}>تكلفة البضاعة</Text>
                <Text style={styles.pnlColVal}>
                  - {formatMoney(summary?.cogs ?? 0, currency)}
                </Text>
              </View>
              <View style={styles.pnlDivider} />
              <View style={styles.pnlCol}>
                <Text style={styles.pnlColLabel}>المصاريف</Text>
                <Text style={styles.pnlColVal}>
                  - {formatMoney(summary?.expenses ?? 0, currency)}
                </Text>
              </View>
            </View>
          </View>

          {/* كارت إجمالي رأس المال والفلوس (التوتال) */}
          <View style={cardStyle}>
            <View style={styles.cardTitleRow}>
              <Wallet size={18} color={colors.primary} />
              <Text style={[styles.cardTitle, { color: colors.text }]}>
                إجمالي رأس المال والفلوس (التوتال)
              </Text>
            </View>

            <Text style={[styles.totalCapitalValue, { color: colors.text }]}>
              {formatMoney(capital?.totalCapital ?? 0, currency)}
            </Text>

            <View style={styles.capitalGrid}>
              <View
                style={[
                  styles.capitalBox,
                  { backgroundColor: colors.surfaceAlt, borderColor: colors.border },
                ]}
              >
                <Text style={[styles.capitalBoxLabel, { color: colors.textMuted }]}>
                  صافي الكاش
                </Text>
                <Text style={[styles.capitalBoxVal, { color: colors.text }]}>
                  {formatMoney(capital?.netCash ?? 0, currency)}
                </Text>
              </View>
              <View
                style={[
                  styles.capitalBox,
                  { backgroundColor: colors.surfaceAlt, borderColor: colors.border },
                ]}
              >
                <Text style={[styles.capitalBoxLabel, { color: colors.textMuted }]}>
                  المخزون بالتكلفة
                </Text>
                <Text style={[styles.capitalBoxVal, { color: colors.text }]}>
                  {formatMoney(capital?.inventoryCostValue ?? 0, currency)}
                </Text>
              </View>
              <View
                style={[
                  styles.capitalBox,
                  { backgroundColor: colors.surfaceAlt, borderColor: colors.border },
                ]}
              >
                <Text style={[styles.capitalBoxLabel, { color: colors.textMuted }]}>
                  آجل عند العملاء
                </Text>
                <Text style={[styles.capitalBoxVal, { color: colors.warning }]}>
                  {formatMoney(capital?.customerReceivables ?? 0, currency)}
                </Text>
              </View>
            </View>
          </View>

          {/* الزر الوحيد لتسجيل مصروف سريع */}
          <Pressable
            onPress={openExpenseModal}
            style={[
              styles.quickExpenseBtn,
              CARD_ELEVATION,
              {
                width: '100%',
                flexDirection: 'row',
                justifyContent: 'center',
                gap: 10,
                backgroundColor: colors.heroCapitalBg,
                shadowColor: colors.shadowColor,
              },
            ]}
          >
            <View style={[styles.quickExpIcon, { backgroundColor: colors.primary }]}>
              <Plus size={20} color="#FFFFFF" />
            </View>
            <View>
              <Text style={[styles.quickExpTitle, { textAlign: 'right' }]}>تسجيل مصروف سريع</Text>
              <Text style={[styles.quickExpSub, { textAlign: 'right' }]}>إعلانات • تغليف • مخصص</Text>
            </View>
          </Pressable>

          {/* تحليل أداء المنتجات — مطوي افتراضياً مع 4 فلاتر وتصدير PDF */}
          {(() => {
            const PERF_TABS = [
              { key: 'highest_margin' as const, label: 'أكثر هامش ربح' },
              { key: 'lowest_margin' as const, label: 'أقل هامش ربح' },
              { key: 'most_sold' as const, label: 'الأكثر مبيعاً' },
              { key: 'least_sold' as const, label: 'الأقل مبيعاً' },
            ];
            const sortedPerf = [...productPerfRows].sort((a, b) => {
              if (perfSort === 'highest_margin') return b.marginPercent - a.marginPercent || b.grossProfit - a.grossProfit;
              if (perfSort === 'lowest_margin') return a.marginPercent - b.marginPercent || a.grossProfit - b.grossProfit;
              if (perfSort === 'most_sold') return b.unitsSold - a.unitsSold || b.revenue - a.revenue;
              return a.unitsSold - b.unitsSold || a.revenue - b.revenue;
            });
            const activeSortLabel = PERF_TABS.find((t) => t.key === perfSort)?.label ?? 'أكثر هامش ربح';
            return (
              <View style={cardStyle}>
                <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                  <Pressable
                    onPress={() => setShowProductPerf((prev) => !prev)}
                    style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 4 }}
                  >
                    <Award size={17} color={colors.accent} />
                    <Text style={[styles.cardTitle, { color: colors.text, flexShrink: 1 }]}>
                      تحليل أداء المنتجات ({productPerfRows.length})
                    </Text>
                    {showProductPerf ? (
                      <ChevronUp size={17} color={colors.textSecondary} />
                    ) : (
                      <ChevronDown size={17} color={colors.textSecondary} />
                    )}
                  </Pressable>

                  <Pressable
                    onPress={async () => {
                      if (!settings) return;
                      if (sortedPerf.length === 0) {
                        Alert.alert('تنبيه', `لا توجد مبيعات في ${periodLabel} لتصديرها.`);
                        return;
                      }
                      setExportingPerfPdf(true);
                      try {
                        await exportProductPerformanceAsPdf({
                          rows: sortedPerf,
                          periodLabel,
                          sortLabel: activeSortLabel,
                          settings,
                        });
                      } catch {
                        Alert.alert('خطأ', 'تعذر تصدير تقرير أداء المنتجات PDF.');
                      } finally {
                        setExportingPerfPdf(false);
                      }
                    }}
                    disabled={exportingPerfPdf}
                    accessibilityLabel="تصدير أداء المنتجات PDF"
                    style={{
                      flexDirection: 'row',
                      alignItems: 'center',
                      gap: 4,
                      paddingHorizontal: 10,
                      paddingVertical: 6,
                      borderRadius: RADIUS.full,
                      backgroundColor: colors.primarySoft,
                      borderWidth: 1,
                      borderColor: colors.primaryLight,
                      opacity: exportingPerfPdf ? 0.6 : 1,
                    }}
                  >
                    <FileText size={14} color={colors.primary} />
                    <Text style={{ fontSize: 11, fontWeight: '900', color: colors.primary }}>
                      {exportingPerfPdf ? '...' : 'PDF'}
                    </Text>
                  </Pressable>
                </View>

                {showProductPerf ? (
                  <View style={{ marginTop: 10, gap: 10, borderTopWidth: 1, borderTopColor: colors.border, paddingTop: 10 }}>
                    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
                      {PERF_TABS.map((t) => {
                        const active = perfSort === t.key;
                        return (
                          <Pressable
                            key={t.key}
                            onPress={() => setPerfSort(t.key)}
                            style={{
                              paddingHorizontal: 11,
                              paddingVertical: 6,
                              borderRadius: RADIUS.full,
                              backgroundColor: active ? colors.primary : colors.surfaceAlt,
                              borderWidth: 1,
                              borderColor: active ? colors.primary : colors.border,
                            }}
                          >
                            <Text
                              style={{
                                fontSize: 11,
                                fontWeight: '800',
                                color: active ? colors.textInverse : colors.textSecondary,
                              }}
                            >
                              {t.label}
                            </Text>
                          </Pressable>
                        );
                      })}
                    </ScrollView>

                    {sortedPerf.length === 0 ? (
                      <Text style={[styles.mutedSmall, { color: colors.textMuted }]}>
                        لا توجد مبيعات في {periodLabel} بعد.
                      </Text>
                    ) : (
                      <>
                        {(() => {
                          const byUnitsDesc = [...sortedPerf].sort((a, b) => b.unitsSold - a.unitsSold || b.revenue - a.revenue);
                          const byUnitsAsc = [...sortedPerf].sort((a, b) => a.unitsSold - b.unitsSold || a.revenue - b.revenue);
                          const byMarginDesc = [...sortedPerf].sort((a, b) => b.marginPercent - a.marginPercent || b.grossProfit - a.grossProfit);
                          const byMarginAsc = [...sortedPerf].sort((a, b) => a.marginPercent - b.marginPercent || a.grossProfit - b.grossProfit);
                          const totalUnits = sortedPerf.reduce((s, r) => s + r.unitsSold, 0);
                          const totalRev = sortedPerf.reduce((s, r) => s + r.revenue, 0);
                          const totalProf = sortedPerf.reduce((s, r) => s + r.grossProfit, 0);
                          const avgMargin = totalRev > 0 ? (totalProf / totalRev) * 100 : 0;
                          const cards = [
                            { title: '🏆 الأكثر مبيعاً', name: byUnitsDesc[0].name, sub: `${byUnitsDesc[0].unitsSold} قطعة` },
                            { title: '📉 الأقل مبيعاً', name: byUnitsAsc[0].name, sub: `${byUnitsAsc[0].unitsSold} قطعة` },
                            { title: '📈 أكثر هامش ربح', name: byMarginDesc[0].name, sub: `${byMarginDesc[0].marginPercent.toFixed(1)}%` },
                            { title: '⚠️ أقل هامش ربح', name: byMarginAsc[0].name, sub: `${byMarginAsc[0].marginPercent.toFixed(1)}%` },
                          ];
                          return (
                            <>
                              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                                {cards.map((c) => (
                                  <View
                                    key={c.title}
                                    style={{
                                      width: '48%',
                                      backgroundColor: colors.surfaceAlt,
                                      borderWidth: 1,
                                      borderColor: colors.border,
                                      borderRadius: RADIUS.md,
                                      padding: 8,
                                      gap: 2,
                                    }}
                                  >
                                    <Text style={{ fontSize: 10, fontWeight: '700', color: colors.textMuted }}>{c.title}</Text>
                                    <Text style={{ fontSize: 12, fontWeight: '800', color: colors.text }} numberOfLines={1}>{c.name}</Text>
                                    <Text style={{ fontSize: 11, fontWeight: '700', color: colors.primary }}>{c.sub}</Text>
                                  </View>
                                ))}
                              </View>
                              {sortedPerf.map((row, idx) => (
                                <View
                                  key={row.name}
                                  style={[
                                    styles.expenseRow,
                                    idx < sortedPerf.length - 1 && {
                                      borderBottomWidth: 1,
                                      borderBottomColor: colors.border,
                                    },
                                  ]}
                                >
                                  <View style={{ flex: 1 }}>
                                    <Text style={[styles.expenseCat, { color: colors.text }]}>{row.name}</Text>
                                    <Text style={[styles.mutedSmall, { color: colors.textMuted }]}>
                                      مباع {row.unitsSold} قطعة • مبيعات {formatMoney(row.revenue, currency)}
                                    </Text>
                                  </View>
                                  <View style={{ alignItems: 'flex-start' }}>
                                    <Text
                                      style={{
                                        fontSize: 12,
                                        fontWeight: '800',
                                        color: row.grossProfit >= 0 ? colors.success : colors.danger,
                                      }}
                                    >
                                      {formatMoney(row.grossProfit, currency)}
                                    </Text>
                                    <Text style={[styles.mutedSmall, { color: colors.textSecondary }]}>
                                      هامش {row.marginPercent.toFixed(1)}%
                                    </Text>
                                  </View>
                                </View>
                              ))}
                              <View
                                style={{
                                  flexDirection: 'row',
                                  justifyContent: 'space-between',
                                  alignItems: 'center',
                                  backgroundColor: colors.successBg,
                                  borderRadius: RADIUS.md,
                                  padding: 10,
                                  marginTop: 4,
                                }}
                              >
                                <View>
                                  <Text style={{ fontSize: 12, fontWeight: '900', color: colors.text }}>
                                    المجموع (التوتال)
                                  </Text>
                                  <Text style={{ fontSize: 11, fontWeight: '700', color: colors.textSecondary }}>
                                    {totalUnits} قطعة • مبيعات {formatMoney(totalRev, currency)}
                                  </Text>
                                </View>
                                <View style={{ alignItems: 'flex-start' }}>
                                  <Text style={{ fontSize: 13, fontWeight: '900', color: colors.success }}>
                                    {formatMoney(totalProf, currency)}
                                  </Text>
                                  <Text style={{ fontSize: 11, fontWeight: '800', color: colors.textSecondary }}>
                                    هامش {avgMargin.toFixed(1)}%
                                  </Text>
                                </View>
                              </View>
                            </>
                          );
                        })()}
                      </>
                    )}
                  </View>
                ) : null}
              </View>
            );
          })()}

          {/* مقارنة شهر بشهر عند عرض السنة بالكامل — مطوية افتراضياً مع خيارات ترتيب وPDF */}
          {month === null && !multiSelect && yearlyRows.length > 0 ? (() => {
            const YEAR_TABS = [
              { key: 'chronological' as const, label: 'ترتيب الشهور' },
              { key: 'most_sales' as const, label: 'الأكثر مبيعاً' },
              { key: 'least_sales' as const, label: 'الأقل مبيعاً' },
              { key: 'highest_profit' as const, label: 'أعلى صافي ربح' },
            ];
            const sortedYearly = [...yearlyRows].sort((a, b) => {
              if (yearlySort === 'most_sales') return b.collectedSales - a.collectedSales || b.ordersCount - a.ordersCount;
              if (yearlySort === 'least_sales') return a.collectedSales - b.collectedSales || a.ordersCount - b.ordersCount;
              if (yearlySort === 'highest_profit') return b.netProfit - a.netProfit;
              return a.month - b.month;
            });
            const activeYearSortLabel = YEAR_TABS.find((t) => t.key === yearlySort)?.label ?? 'ترتيب الشهور';
            const topSalesM = [...yearlyRows].sort((a, b) => b.collectedSales - a.collectedSales)[0];
            const lowSalesM = [...yearlyRows].sort((a, b) => a.collectedSales - b.collectedSales)[0];
            const topProfitM = [...yearlyRows].sort((a, b) => b.netProfit - a.netProfit)[0];
            const lowProfitM = [...yearlyRows].sort((a, b) => a.netProfit - b.netProfit)[0];
            const monthCards = [
              { title: '🏆 أكثر شهر مبيعاً', name: ARABIC_MONTHS[topSalesM.month - 1], sub: formatMoney(topSalesM.collectedSales, currency) },
              { title: '📉 أقل شهر مبيعاً', name: ARABIC_MONTHS[lowSalesM.month - 1], sub: formatMoney(lowSalesM.collectedSales, currency) },
              { title: '📈 أعلى شهر ربحاً', name: ARABIC_MONTHS[topProfitM.month - 1], sub: formatMoney(topProfitM.netProfit, currency) },
              { title: '⚠️ أقل شهر ربحاً', name: ARABIC_MONTHS[lowProfitM.month - 1], sub: formatMoney(lowProfitM.netProfit, currency) },
            ];
            return (
              <View style={cardStyle}>
                <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                  <Pressable
                    onPress={() => setShowYearlyList((prev) => !prev)}
                    style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 4 }}
                  >
                    <TrendingUp size={17} color={colors.textSecondary} />
                    <Text style={[styles.cardTitle, { color: colors.text, flexShrink: 1 }]}>
                      تفاصيل أرباح الشهور ({year})
                    </Text>
                    {showYearlyList ? (
                      <ChevronUp size={17} color={colors.textSecondary} />
                    ) : (
                      <ChevronDown size={17} color={colors.textSecondary} />
                    )}
                  </Pressable>

                  <Pressable
                    onPress={async () => {
                      if (!settings) return;
                      setExportingYearlyPdf(true);
                      try {
                        await exportYearlyComparisonAsPdf({
                          year,
                          rows: sortedYearly,
                          settings,
                          monthNames: ARABIC_MONTHS,
                          sortLabel: activeYearSortLabel,
                        });
                      } catch {
                        Alert.alert('خطأ', 'تعذر تصدير تقرير السنة PDF.');
                      } finally {
                        setExportingYearlyPdf(false);
                      }
                    }}
                    disabled={exportingYearlyPdf}
                    accessibilityLabel="تصدير تقرير السنة PDF"
                    style={{
                      flexDirection: 'row',
                      alignItems: 'center',
                      gap: 4,
                      paddingHorizontal: 10,
                      paddingVertical: 6,
                      borderRadius: RADIUS.full,
                      backgroundColor: colors.primarySoft,
                      borderWidth: 1,
                      borderColor: colors.primaryLight,
                      opacity: exportingYearlyPdf ? 0.6 : 1,
                    }}
                  >
                    <FileText size={14} color={colors.primary} />
                    <Text style={{ fontSize: 11, fontWeight: '900', color: colors.primary }}>
                      {exportingYearlyPdf ? '...' : 'PDF'}
                    </Text>
                  </Pressable>
                </View>

                {showYearlyList ? (
                  <View style={{ marginTop: 10, gap: 10, borderTopWidth: 1, borderTopColor: colors.border, paddingTop: 10 }}>
                    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
                      {YEAR_TABS.map((t) => {
                        const active = yearlySort === t.key;
                        return (
                          <Pressable
                            key={t.key}
                            onPress={() => setYearlySort(t.key)}
                            style={{
                              paddingHorizontal: 11,
                              paddingVertical: 6,
                              borderRadius: RADIUS.full,
                              backgroundColor: active ? colors.primary : colors.surfaceAlt,
                              borderWidth: 1,
                              borderColor: active ? colors.primary : colors.border,
                            }}
                          >
                            <Text
                              style={{
                                fontSize: 11,
                                fontWeight: '800',
                                color: active ? colors.textInverse : colors.textSecondary,
                              }}
                            >
                              {t.label}
                            </Text>
                          </Pressable>
                        );
                      })}
                    </ScrollView>

                    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                      {monthCards.map((c) => (
                        <View
                          key={c.title}
                          style={{
                            width: '48%',
                            backgroundColor: colors.surfaceAlt,
                            borderWidth: 1,
                            borderColor: colors.border,
                            borderRadius: RADIUS.md,
                            padding: 8,
                            gap: 2,
                          }}
                        >
                          <Text style={{ fontSize: 10, fontWeight: '700', color: colors.textMuted }}>{c.title}</Text>
                          <Text style={{ fontSize: 12, fontWeight: '800', color: colors.text }}>{c.name}</Text>
                          <Text style={{ fontSize: 11, fontWeight: '700', color: colors.primary }}>{c.sub}</Text>
                        </View>
                      ))}
                    </View>

                    {sortedYearly.map((row) => {
                      const maxVal = Math.max(
                        1,
                        ...yearlyRows.map((r) => Math.max(Math.abs(r.netProfit), r.collectedSales))
                      );
                      const widthPct = Math.min(100, Math.round((Math.abs(row.netProfit) / maxVal) * 100));
                      return (
                        <Pressable
                          key={row.month}
                          onPress={() => setMonth(row.month)}
                          style={styles.monthCompareRow}
                        >
                          <View style={styles.monthCompareTop}>
                            <Text style={[styles.monthCompareName, { color: colors.text }]}>
                              {ARABIC_MONTHS[row.month - 1]}
                            </Text>
                            <Text style={[styles.mutedSmall, { color: colors.textMuted }]}>
                              {row.ordersCount} طلب • {formatMoney(row.collectedSales, currency)}
                            </Text>
                            <Text
                              style={[
                                styles.monthCompareProfit,
                                { color: row.netProfit >= 0 ? colors.success : colors.danger },
                              ]}
                            >
                              {formatMoney(row.netProfit, currency)}
                            </Text>
                          </View>
                          <View style={[styles.barTrack, { backgroundColor: colors.surfaceAlt }]}>
                            <View
                              style={[
                                styles.barFill,
                                {
                                  width: `${widthPct}%`,
                                  backgroundColor: row.netProfit >= 0 ? colors.primary : colors.danger,
                                },
                              ]}
                            />
                          </View>
                        </Pressable>
                      );
                    })}
                  </View>
                ) : null}
              </View>
            );
          })() : null}

          {/* سجل المصاريف للفترة — مطوي افتراضياً مع زر عرض وتصدير PDF */}
          <View style={cardStyle}>
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
              <Pressable
                onPress={() => setShowExpensesList((prev) => !prev)}
                style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 4 }}
              >
                <Receipt size={17} color={colors.textSecondary} />
                <Text style={[styles.cardTitle, { color: colors.text, flexShrink: 1 }]}>
                  عرض مصاريف الفترة المحددة ({expenses.length})
                </Text>
                {showExpensesList ? (
                  <ChevronUp size={17} color={colors.textSecondary} />
                ) : (
                  <ChevronDown size={17} color={colors.textSecondary} />
                )}
              </Pressable>

              <Pressable
                onPress={async () => {
                  if (!settings) return;
                  if (expenses.length === 0) {
                    Alert.alert('تنبيه', `لا توجد مصاريف مسجلة في ${periodLabel} لتصديرها.`);
                    return;
                  }
                  setExportingExpensesPdf(true);
                  try {
                    await exportExpensesReportAsPdf({
                      expenses,
                      periodLabel,
                      settings,
                      categoryLabels: EXPENSE_CATEGORY_LABELS,
                    });
                  } catch {
                    Alert.alert('خطأ', 'تعذر تصدير ملف PDF للمصاريف.');
                  } finally {
                    setExportingExpensesPdf(false);
                  }
                }}
                disabled={exportingExpensesPdf}
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 5,
                  paddingHorizontal: 11,
                  paddingVertical: 6,
                  borderRadius: RADIUS.full,
                  backgroundColor: colors.primarySoft,
                  borderWidth: 1,
                  borderColor: colors.primaryLight,
                  opacity: exportingExpensesPdf ? 0.6 : 1,
                }}
              >
                <FileText size={14} color={colors.primary} />
                <Text style={{ fontSize: 11, fontWeight: '900', color: colors.primary }}>
                  {exportingExpensesPdf ? '...' : 'PDF'}
                </Text>
              </Pressable>
            </View>

            {showExpensesList ? (
              expenses.length === 0 ? (
                <Text style={[styles.mutedSmall, { color: colors.textMuted, marginTop: 10 }]}>
                  لم تسجل مصاريف في {periodLabel}. استخدم زر «تسجيل مصروف سريع» بالأعلى.
                </Text>
              ) : (
                <View style={{ marginTop: 10, borderTopWidth: 1, borderTopColor: colors.border, paddingTop: 4 }}>
                  {expenses.map((exp, idx) => {
                    const displayCategory =
                      exp.customCategory || EXPENSE_CATEGORY_LABELS[exp.category];
                    return (
                      <View
                        key={exp.id}
                        style={[
                          styles.expenseRow,
                          idx < expenses.length - 1 && {
                            borderBottomWidth: 1,
                            borderBottomColor: colors.border,
                          },
                        ]}
                      >
                        <View style={{ flex: 1 }}>
                          <Text style={[styles.expenseCat, { color: colors.text }]}>
                            {displayCategory}
                            {exp.note ? ` — ${exp.note}` : ''}
                          </Text>
                          <Text style={[styles.mutedSmall, { color: colors.textMuted }]}>
                            {formatShortDate(exp.expenseDate)}
                          </Text>
                        </View>
                        <Text style={[styles.expenseAmt, { color: colors.danger }]}>
                          - {formatMoney(exp.amount, currency)}
                        </Text>
                        <Pressable
                          onPress={() => handleDeleteExpense(exp)}
                          style={styles.deleteBtn}
                          accessibilityLabel="حذف المصروف"
                        >
                          <Trash2 size={15} color={colors.textMuted} />
                        </Pressable>
                      </View>
                    );
                  })}
                </View>
              )
            ) : null}
          </View>
        </ScrollView>
      </View>

      {/* مودال تسجيل مصروف سريع مع تصنيفات مخصصة للتاجر */}
      <AppModal
        visible={expModalOpen}
        title="تسجيل مصروف سريع"
        onClose={() => setExpModalOpen(false)}
      >
        <Text style={[styles.inputLabel, { color: colors.textSecondary }]}>نوع المصروف</Text>
        <View style={styles.catGrid}>
          {BUILTIN_CATEGORIES.map((cat) => {
            const active = expCategory === cat;
            return (
              <Pressable
                key={cat}
                onPress={() => {
                  setExpCategory(cat);
                  setCustomCatName('');
                }}
                style={[
                  styles.catChip,
                  { backgroundColor: active ? colors.primary : colors.surfaceAlt },
                ]}
              >
                <Text
                  style={[
                    styles.catChipText,
                    { color: active ? colors.textInverse : colors.textSecondary },
                  ]}
                >
                  {EXPENSE_CATEGORY_LABELS[cat]}
                </Text>
              </Pressable>
            );
          })}

          {customCategories.map((label) => {
            const active = expCategory === 'other' && customCatName === label;
            return (
              <Pressable
                key={label}
                onPress={() => {
                  setExpCategory('other');
                  setCustomCatName(label);
                }}
                style={[
                  styles.catChip,
                  {
                    backgroundColor: active ? colors.primary : colors.primarySoft,
                    borderWidth: 1,
                    borderColor: active ? colors.primary : colors.primaryLight,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.catChipText,
                    { color: active ? colors.textInverse : colors.primary },
                  ]}
                >
                  {label}
                </Text>
              </Pressable>
            );
          })}

          <Pressable
            onPress={() => {
              setExpCategory('other');
              setCustomCatName('');
            }}
            style={[
              styles.catChip,
              {
                backgroundColor:
                  expCategory === 'other' && !customCategories.includes(customCatName)
                    ? colors.primary
                    : colors.surfaceAlt,
              },
            ]}
          >
            <Text
              style={[
                styles.catChipText,
                {
                  color:
                    expCategory === 'other' && !customCategories.includes(customCatName)
                      ? colors.textInverse
                      : colors.textSecondary,
                },
              ]}
            >
              + أخرى (تخصيص)
            </Text>
          </Pressable>
        </View>

        {expCategory === 'other' ? (
          <View style={styles.field}>
            <Text style={[styles.inputLabel, { color: colors.textSecondary }]}>
              اسم نوع المصروف *
            </Text>
            <TextInput
              value={customCatName}
              onChangeText={setCustomCatName}
              placeholder="مثال: إيجار، تصوير منتجات، خامات، إنترنت..."
              placeholderTextColor={colors.textMuted}
              style={inputStyle}
            />
          </View>
        ) : null}

        <View style={styles.field}>
          <Text style={[styles.inputLabel, { color: colors.textSecondary }]}>
            المبلغ ({currency}) *
          </Text>
          <TextInput
            value={expAmount}
            onChangeText={setExpAmount}
            keyboardType="decimal-pad"
            placeholder="مثال: 150"
            placeholderTextColor={colors.textMuted}
            style={inputStyle}
          />
        </View>

        <View style={styles.field}>
          <Text style={[styles.inputLabel, { color: colors.textSecondary }]}>
            ملاحظة (اختياري)
          </Text>
          <TextInput
            value={expNote}
            onChangeText={setExpNote}
            placeholder="تفاصيل إضافية عن المصروف"
            placeholderTextColor={colors.textMuted}
            style={inputStyle}
          />
        </View>

        <Pressable
          onPress={handleSaveExpense}
          disabled={savingExp}
          style={[styles.primaryBtn, { backgroundColor: colors.primary }, savingExp && { opacity: 0.6 }]}
        >
          <Text style={[styles.primaryBtnText, { color: colors.textInverse }]}>
            {savingExp ? 'جاري الحفظ...' : 'حفظ المصروف'}
          </Text>
        </Pressable>
      </AppModal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  bodyWrap: { flex: 1 },
  scroll: { padding: SPACING.lg, gap: SPACING.md, paddingBottom: 32 },
  heroCard: { borderRadius: RADIUS.xl, padding: SPACING.lg, gap: 10 },
  heroTopRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  heroLabel: { color: 'rgba(255,255,255,0.88)', fontSize: 13, fontWeight: '700' },
  marginBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: 'rgba(255,255,255,0.18)',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: RADIUS.full,
  },
  marginBadgeText: { color: '#FFFFFF', fontSize: 11, fontWeight: '700' },
  heroAmount: { color: '#FFFFFF', fontSize: 32, fontWeight: '900' },
  comparisonText: { color: 'rgba(255,255,255,0.9)', fontSize: 12, fontWeight: '600' },
  pnlBreakdown: {
    flexDirection: 'row',
    backgroundColor: 'rgba(9, 15, 26, 0.28)',
    borderRadius: RADIUS.md,
    padding: SPACING.md,
    marginTop: 4,
  },
  pnlCol: { flex: 1, alignItems: 'center', gap: 4 },
  pnlDivider: { width: 1, backgroundColor: 'rgba(255,255,255,0.2)' },
  pnlColLabel: { color: 'rgba(255,255,255,0.82)', fontSize: 11 },
  pnlColVal: { color: '#FFFFFF', fontSize: 13, fontWeight: '800' },
  card: { borderRadius: RADIUS.lg, borderWidth: 1, padding: SPACING.lg },
  cardTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  cardTitle: { fontSize: 15, fontWeight: '800' },
  totalCapitalValue: { fontSize: 26, fontWeight: '900', marginTop: 8, marginBottom: 12 },
  capitalGrid: { flexDirection: 'row', gap: 8 },
  capitalBox: {
    flex: 1,
    borderRadius: RADIUS.md,
    padding: 10,
    borderWidth: 1,
    gap: 4,
  },
  capitalBoxLabel: { fontSize: 11, fontWeight: '600' },
  capitalBoxVal: { fontSize: 13, fontWeight: '800' },
  rowCards: { flexDirection: 'row', gap: SPACING.md },
  topProductName: { fontSize: 14, fontWeight: '800' },
  topProductProfit: { fontSize: 13, fontWeight: '700' },
  quickExpenseBtn: {
    width: 138,
    borderRadius: RADIUS.lg,
    padding: SPACING.md,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  quickExpIcon: {
    width: 38,
    height: 38,
    borderRadius: RADIUS.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
  quickExpTitle: { color: '#FFFFFF', fontSize: 13, fontWeight: '800', textAlign: 'center' },
  quickExpSub: { color: '#94A3B8', fontSize: 10, textAlign: 'center' },
  monthCompareRow: { gap: 4, paddingVertical: 4 },
  monthCompareTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  monthCompareName: { fontSize: 13, fontWeight: '700', width: 72 },
  monthCompareProfit: { fontSize: 13, fontWeight: '800' },
  barTrack: { height: 7, borderRadius: RADIUS.full, overflow: 'hidden' },
  barFill: { height: '100%', borderRadius: RADIUS.full },
  expenseRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 9 },
  expenseCat: { fontSize: 13, fontWeight: '700' },
  expenseAmt: { fontSize: 13, fontWeight: '800' },
  deleteBtn: { padding: 6 },
  mutedSmall: { fontSize: 11 },
  catGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  catChip: { paddingHorizontal: 13, paddingVertical: 8, borderRadius: RADIUS.full },
  catChipText: { fontSize: 12, fontWeight: '700' },
  field: { gap: 6 },
  inputLabel: { fontSize: 13, fontWeight: '700' },
  input: {
    borderWidth: 1,
    borderRadius: RADIUS.md,
    paddingHorizontal: SPACING.md,
    paddingVertical: 11,
    fontSize: 15,
    textAlign: 'right',
  },
  primaryBtn: { borderRadius: RADIUS.md, paddingVertical: 14, alignItems: 'center', marginTop: 4 },
  primaryBtnText: { fontSize: 15, fontWeight: '800' },
  quickStartCard: {
    borderRadius: RADIUS.xl,
    borderWidth: 1.5,
    padding: SPACING.md,
    gap: 10,
  },
  quickStartHeader: { gap: 3, marginBottom: 2 },
  quickStartTitle: { fontSize: 15, fontWeight: '900' },
  quickStartSub: { fontSize: 12, fontWeight: '600', lineHeight: 18 },
  quickStartRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  quickStartNum: {
    width: 24,
    height: 24,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  quickStartNumText: { color: '#FFFFFF', fontSize: 12, fontWeight: '900' },
  quickStartRowTitle: { fontSize: 13, fontWeight: '800' },
  quickStartRowSub: { fontSize: 11, fontWeight: '600', marginTop: 1 },
});
