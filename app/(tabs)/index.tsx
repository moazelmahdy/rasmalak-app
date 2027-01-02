import React, { useCallback, useEffect, useState } from 'react';
import {
  Alert,
  Platform,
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
import * as SecureStore from 'expo-secure-store';
import {
  Award,
  BarChart2,
  Calendar,
  ChevronDown,
  ChevronLeft,
  ChevronUp,
  Eye,
  EyeOff,
  FileText,
  Package,
  Plus,
  PlusCircle,
  Receipt,
  RotateCcw,
  ShoppingBag,
  Sparkles,
  Target,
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
import { listPaymentReminders } from '@/db/repositories/ordersRepo';
import { getActiveCatalogCount } from '@/db/repositories/productsRepo';
import { seedDemoData } from '@/db/seedDemoData';
import {
  exportExpensesReportAsPdf,
  exportFullProfitSummaryAsPdf,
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
  formatMoney,
  formatPercent,
  formatShortDate,
  getExpenseCategoryLabel,
  getMonthNames,
  parseAmount,
} from '@/utils/format';
import { tr } from '@/utils/i18n';

const BUILTIN_CATEGORIES: ExpenseCategory[] = ['ads', 'packaging', 'shipping', 'returns'];

export default function ProfitsScreen() {
  const { settings, subscription, colors, refreshTick, triggerRefresh, language, saveSettings } = useApp();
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
  const [exportingFullPdf, setExportingFullPdf] = useState(false);
  const [profitMode, setProfitMode] = useState<'cash' | 'accrual'>('cash');
  const [hideAmounts, setHideAmounts] = useState(false);
  const [monthlyGoal, setMonthlyGoal] = useState(0);
  const [goalModalOpen, setGoalModalOpen] = useState(false);
  const [goalInput, setGoalInput] = useState('');
  const [cashModalOpen, setCashModalOpen] = useState(false);
  const [cashInput, setCashInput] = useState('');
  const [savingCash, setSavingCash] = useState(false);
  const [dueCount, setDueCount] = useState(0);
  const [lowStockCount, setLowStockCount] = useState(0);

  useEffect(() => {
    let active = true;
    const key = 'rasmalak_monthly_profit_goal_v1';
    const loadGoal = async () => {
      try {
        const raw =
          Platform.OS === 'web'
            ? (typeof window !== 'undefined' ? window.localStorage.getItem(key) : null)
            : await SecureStore.getItemAsync(key);
        const parsed = Number(raw || '0');
        if (active && Number.isFinite(parsed) && parsed > 0) {
          setMonthlyGoal(parsed);
        }
      } catch {
        // ignore storage errors
      }
    };
    void loadGoal();
    return () => {
      active = false;
    };
  }, []);

  const persistMonthlyGoal = useCallback(async (val: number) => {
    const key = 'rasmalak_monthly_profit_goal_v1';
    try {
      if (Platform.OS === 'web') {
        if (typeof window !== 'undefined') window.localStorage.setItem(key, String(val));
      } else {
        await SecureStore.setItemAsync(key, String(val));
      }
    } catch {
      // ignore storage errors
    }
  }, []);

  const loadData = useCallback(async () => {
    const activeMonths = multiSelect ? selectedMonths : undefined;
    const db = await getDb();
    const todayStr = new Date().toISOString().slice(0, 10);
    const [
      pSummary,
      capSummary,
      expList,
      savedCustomCats,
      perfList,
      catalogCount,
      orderCountRow,
      breakdown,
      reminders,
      lowStockRow,
    ] = await Promise.all([
      getPeriodProfitSummary({ year, month, months: activeMonths }),
      getTotalCapitalSummary(),
      listExpenses({ year, month, months: activeMonths, limit: 25 }),
      listCustomExpenseCategories(),
      getPeriodProductPerformance({ year, month, months: activeMonths }),
      getActiveCatalogCount(),
      db.getFirstAsync<{ cnt: number }>('SELECT COUNT(*) AS cnt FROM orders WHERE is_deleted = 0'),
      getYearlyMonthlyBreakdown(year),
      listPaymentReminders(),
      db.getFirstAsync<{ cnt: number }>(
        "SELECT COUNT(*) AS cnt FROM products WHERE is_active = 1 AND item_type = 'product' AND stock_qty <= low_stock_threshold"
      ),
    ]);
    setSummary(pSummary);
    setCapital(capSummary);
    setExpenses(expList);
    setCustomCategories(savedCustomCats);
    setProductPerfRows(perfList);
    setIsNewStore(catalogCount === 0 && (orderCountRow?.cnt ?? 0) === 0);
    setYearlyRows(breakdown);
    setDueCount(reminders.filter((r) => (r.paymentDueDate ?? '').slice(0, 10) <= todayStr).length);
    setLowStockCount(lowStockRow?.cnt ?? 0);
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
      Alert.alert(
        tr(language, 'تنبيه', 'Notice'),
        tr(language, 'اكتب مبلغ المصروف بشكل صحيح.', 'Enter a valid expense amount.')
      );
      return;
    }
    if (expCategory === 'other' && !customCatName.trim()) {
      Alert.alert(
        tr(language, 'تنبيه', 'Notice'),
        tr(
          language,
          'اكتب اسم نوع المصروف المخصص (مثال: إيجار، خامات، تصوير).',
          'Enter a custom expense category (e.g. Rent, Materials, Photoshoot).'
        )
      );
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
      Alert.alert(
        tr(language, 'خطأ', 'Error'),
        err instanceof Error
          ? err.message
          : tr(language, 'تعذر تسجيل المصروف.', 'Could not save expense.')
      );
    } finally {
      setSavingExp(false);
    }
  };

  const handleDeleteExpense = (exp: Expense) => {
    const label = exp.customCategory || getExpenseCategoryLabel(exp.category, language);
    Alert.alert(
      tr(language, 'حذف المصروف', 'Delete Expense'),
      tr(
        language,
        `هل تريد حذف مصروف "${label}" بقيمة ${formatMoney(exp.amount, currency)}؟`,
        `Delete expense "${label}" of ${formatMoney(exp.amount, currency)}?`
      ),
      [
        { text: tr(language, 'إلغاء', 'Cancel'), style: 'cancel' },
        {
          text: tr(language, 'حذف', 'Delete'),
          style: 'destructive',
          onPress: async () => {
            await deleteExpense(exp.id);
            triggerRefresh();
          },
        },
      ]
    );
  };

  const monthNames = getMonthNames(language);
  const restrictHistory = subscription ? !subscription.limits.fullHistoryProfits : false;
  const periodLabel = multiSelect
    ? `${selectedMonths.map((m) => monthNames[m - 1]).join(' + ')} ${year}`
    : month !== null
      ? `${monthNames[month - 1]} ${year}`
      : tr(language, `سنة ${year} بالكامل`, `Full Year ${year}`);
  const isProfitPositive = (summary?.netProfit ?? 0) >= 0;
  const isAccrual = profitMode === 'accrual';
  const collectedSales = summary?.collectedSales ?? 0;
  const totalOrderValue = summary?.totalOrderValue ?? 0;
  const cogsVal = summary?.cogs ?? 0;
  const expVal = summary?.expenses ?? 0;
  const accrualProfit = totalOrderValue - cogsVal - expVal;
  const activeProfit = isAccrual ? accrualProfit : (summary?.netProfit ?? 0);
  const activeSales = isAccrual ? totalOrderValue : collectedSales;
  const activeMargin = activeSales > 0 ? (activeProfit / activeSales) * 100 : 0;
  const activeIsPos = activeProfit >= 0;
  const avgOrder = (summary?.ordersCount ?? 0) > 0 ? totalOrderValue / (summary?.ordersCount ?? 1) : 0;
  const goalPct = monthlyGoal > 0 ? Math.max(0, Math.min(100, Math.round((activeProfit / monthlyGoal) * 100))) : 0;
  const fmtPriv = (val: number) => (hideAmounts ? '•••••' : formatMoney(val, currency));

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
          title={tr(language, 'الأرباح', 'Profits')}
          subtitle={settings?.storeName}
          rightSlot={
            <Pressable
              disabled={exportingFullPdf || !settings || !summary || !capital}
              onPress={async () => {
                if (!settings || !summary || !capital) return;
                setExportingFullPdf(true);
                try {
                  await exportFullProfitSummaryAsPdf({
                    periodLabel,
                    collectedSales,
                    totalOrderValue,
                    cogs: cogsVal,
                    expenses: expVal,
                    netProfit: summary.netProfit,
                    accrualProfit,
                    marginPercent: summary.marginPercent,
                    ordersCount: summary.ordersCount,
                    returnedCount: summary.returnedCount,
                    totalCapital: capital.totalCapital,
                    netCash: capital.netCash,
                    inventoryCostValue: capital.inventoryCostValue,
                    customerReceivables: capital.customerReceivables,
                    settings,
                  });
                } catch {
                  Alert.alert(
                    tr(language, 'خطأ', 'Error'),
                    tr(language, 'تعذر تصدير التقرير الشامل PDF.', 'Could not export full summary PDF.')
                  );
                } finally {
                  setExportingFullPdf(false);
                }
              }}
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: 3,
                backgroundColor: '#FFFFFF',
                paddingHorizontal: 8,
                paddingVertical: 4,
                borderRadius: RADIUS.full,
                opacity: exportingFullPdf ? 0.6 : 1,
              }}
            >
              <FileText size={11} color="#0E4439" />
              <Text style={{ fontSize: 10.5, fontWeight: '900', color: '#0E4439' }}>
                {exportingFullPdf ? '...' : 'PDF'}
              </Text>
            </Pressable>
          }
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

          {/* كارت صافي الربح والخسارة — تصميم زمردي راقٍ */}
          <View
            style={[
              styles.heroCard,
              CARD_ELEVATION,
              {
                backgroundColor: activeIsPos ? '#0E4439' : colors.heroLossBg,
                borderRadius: 22,
                overflow: 'hidden',
                shadowColor: '#0E4439',
              },
            ]}
          >
            {/* لمسة إضاءة خلفية ناعمة */}
            <View
              pointerEvents="none"
              style={{
                position: 'absolute',
                top: -40,
                left: -40,
                width: 150,
                height: 150,
                borderRadius: 75,
                backgroundColor: 'rgba(16,185,129,0.16)',
              }}
            />
            <View
              pointerEvents="none"
              style={{
                position: 'absolute',
                bottom: -50,
                right: -30,
                width: 130,
                height: 130,
                borderRadius: 65,
                backgroundColor: 'rgba(209,250,229,0.08)',
              }}
            />

            <View style={styles.heroTopRow}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flex: 1 }}>
                <View
                  style={{
                    width: 28,
                    height: 28,
                    borderRadius: RADIUS.full,
                    backgroundColor: 'rgba(255,255,255,0.16)',
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <Calendar size={14} color="#FFFFFF" />
                </View>
                <Text style={[styles.heroLabel, { flexShrink: 1, color: '#FFFFFF', fontWeight: '800' }]} numberOfLines={1}>
                  {tr(language, 'صافي الربح', 'Net Profit')} — {periodLabel}
                </Text>
                <Pressable
                  onPress={() => setHideAmounts((prev) => !prev)}
                  accessibilityLabel={tr(language, 'إخفاء الأرقام', 'Toggle privacy')}
                  style={{
                    width: 26,
                    height: 26,
                    borderRadius: RADIUS.full,
                    backgroundColor: 'rgba(255,255,255,0.14)',
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  {hideAmounts ? (
                    <EyeOff size={13} color="#FFFFFF" />
                  ) : (
                    <Eye size={13} color="#FFFFFF" />
                  )}
                </Pressable>
              </View>

              <View
                style={{
                  flexDirection: 'row',
                  backgroundColor: 'rgba(0,0,0,0.26)',
                  borderRadius: RADIUS.full,
                  padding: 2,
                  borderWidth: 1,
                  borderColor: 'rgba(255,255,255,0.2)',
                }}
              >
                <Pressable
                  onPress={() => setProfitMode('cash')}
                  style={{
                    paddingHorizontal: 8,
                    paddingVertical: 3,
                    borderRadius: RADIUS.full,
                    backgroundColor: !isAccrual ? '#FFFFFF' : 'transparent',
                  }}
                >
                  <Text style={{ fontSize: 10, fontWeight: '900', color: !isAccrual ? '#0E4439' : '#FFFFFF' }}>
                    {tr(language, 'كاش فعلي', 'Cash')}
                  </Text>
                </Pressable>
                <Pressable
                  onPress={() => setProfitMode('accrual')}
                  style={{
                    paddingHorizontal: 8,
                    paddingVertical: 3,
                    borderRadius: RADIUS.full,
                    backgroundColor: isAccrual ? '#FFFFFF' : 'transparent',
                  }}
                >
                  <Text style={{ fontSize: 10, fontWeight: '900', color: isAccrual ? '#0E4439' : '#FFFFFF' }}>
                    {tr(language, 'شامل الآجل', 'Incl. Credit')}
                  </Text>
                </Pressable>
              </View>
            </View>

            <View style={{ flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', gap: 8 }}>
              <View style={{ gap: 5, flexShrink: 1 }}>
                <Text style={[styles.heroAmount, { color: '#FFFFFF' }]}>{fmtPriv(activeProfit)}</Text>
                {summary && summary.profitDelta !== null && !isAccrual ? (
                  <View
                    style={{
                      alignSelf: 'flex-start',
                      backgroundColor: 'rgba(0,0,0,0.34)',
                      borderRadius: RADIUS.full,
                      paddingHorizontal: 9,
                      paddingVertical: 3,
                      borderWidth: 1,
                      borderColor: 'rgba(255,255,255,0.12)',
                    }}
                  >
                    <Text
                      style={{
                        fontSize: 10.5,
                        fontWeight: '800',
                        color: summary.profitDelta >= 0 ? '#6EE7B7' : '#FCA5A5',
                      }}
                    >
                      {summary.profitDelta >= 0 ? '▲' : '▼'}{' '}
                      {fmtPriv(Math.abs(summary.profitDelta))}{' '}
                      {summary.profitDeltaPercent !== null
                        ? `(${summary.profitDeltaPercent >= 0 ? '+' : ''}${summary.profitDeltaPercent.toFixed(0)}%) `
                        : ''}
                      {month !== null ? tr(language, 'مقارنة بالشهر السابق', 'vs prev month') : tr(language, 'مقارنة بالسنة السابقة', 'vs prev year')}
                    </Text>
                  </View>
                ) : null}
              </View>
              <View style={[styles.marginBadge, { backgroundColor: 'rgba(255,255,255,0.18)', borderColor: 'rgba(255,255,255,0.3)', paddingHorizontal: 10, paddingVertical: 5 }]}>
                <BarChart2 size={13} color="#A7F3D0" />
                <Text style={[styles.marginBadgeText, { color: '#FFFFFF', fontWeight: '800' }]}>
                  {tr(language, 'هامش الربح:', 'Margin:')} {formatPercent(activeMargin)}
                </Text>
              </View>
            </View>

            <Pressable
              onPress={() => {
                setGoalInput(monthlyGoal > 0 ? String(monthlyGoal) : '');
                setGoalModalOpen(true);
              }}
              style={{
                borderRadius: 14,
                borderWidth: 1,
                borderStyle: monthlyGoal > 0 ? 'solid' : 'dashed',
                borderColor: monthlyGoal > 0 ? 'rgba(255,255,255,0.2)' : 'rgba(255,255,255,0.42)',
                backgroundColor: 'rgba(0,0,0,0.16)',
                paddingVertical: 8,
                paddingHorizontal: 12,
                gap: 5,
              }}
            >
              {monthlyGoal > 0 ? (
                <>
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
                      <Target size={14} color="#6EE7B7" />
                      <Text style={{ fontSize: 11.5, fontWeight: '800', color: '#FFFFFF' }}>
                        {tr(language, 'هدف الشهر', 'Monthly Goal')} {goalPct}%
                      </Text>
                    </View>
                    <Text style={{ fontSize: 11.5, fontWeight: '800', color: '#FFFFFF' }}>
                      {fmtPriv(activeProfit)} / {fmtPriv(monthlyGoal)} ✎
                    </Text>
                  </View>
                  <View style={{ height: 6, borderRadius: RADIUS.full, backgroundColor: 'rgba(255,255,255,0.24)', overflow: 'hidden' }}>
                    <View style={{ height: '100%', width: `${goalPct}%`, borderRadius: RADIUS.full, backgroundColor: '#6EE7B7' }} />
                  </View>
                </>
              ) : (
                <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flex: 1 }}>
                    <Target size={15} color="#A7F3D0" />
                    <Text style={{ fontSize: 11.5, fontWeight: '800', color: '#FFFFFF', flexShrink: 1 }} numberOfLines={1}>
                      {tr(language, 'حدّد هدف الأرباح الشهري • أضف هدفاً لنمو مبيعاتك', 'Set monthly profit goal • Track your growth')}
                    </Text>
                  </View>
                  <Plus size={15} color="#FFFFFF" strokeWidth={2.5} />
                </View>
              )}
            </Pressable>

            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
              <View style={{ flex: 1, backgroundColor: 'rgba(255,255,255,0.12)', borderRadius: 12, paddingVertical: 8, paddingHorizontal: 7, borderWidth: 1, borderColor: 'rgba(255,255,255,0.18)', flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                <View style={{ width: 24, height: 24, borderRadius: 7, backgroundColor: 'rgba(110,231,183,0.22)', alignItems: 'center', justifyContent: 'center' }}>
                  <TrendingUp size={13} color="#6EE7B7" />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={{ fontSize: 9.5, color: '#E2F4EE', fontWeight: '700' }} numberOfLines={1}>
                    {isAccrual ? tr(language, 'إجمالي البيع', 'Sales') : tr(language, 'المحصّل', 'Collected')}
                  </Text>
                  <Text style={{ fontSize: 12.5, fontWeight: '900', color: '#6EE7B7', marginTop: 1 }} numberOfLines={1}>
                    + {fmtPriv(activeSales)}
                  </Text>
                </View>
              </View>

              <View style={{ width: 16, height: 16, borderRadius: 8, backgroundColor: 'rgba(255,255,255,0.2)', alignItems: 'center', justifyContent: 'center' }}>
                <Text style={{ color: '#FFFFFF', fontSize: 11, fontWeight: '900', lineHeight: 13 }}>−</Text>
              </View>

              <View style={{ flex: 1, backgroundColor: 'rgba(255,255,255,0.12)', borderRadius: 12, paddingVertical: 8, paddingHorizontal: 7, borderWidth: 1, borderColor: 'rgba(255,255,255,0.18)', flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                <View style={{ width: 24, height: 24, borderRadius: 7, backgroundColor: 'rgba(252,211,77,0.22)', alignItems: 'center', justifyContent: 'center' }}>
                  <Package size={13} color="#FCD34D" />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={{ fontSize: 9.5, color: '#E2F4EE', fontWeight: '700' }} numberOfLines={1}>
                    {tr(language, 'تكلفة البضاعة', 'COGS')}
                  </Text>
                  <Text style={{ fontSize: 12.5, fontWeight: '900', color: '#FCD34D', marginTop: 1 }} numberOfLines={1}>
                    - {fmtPriv(cogsVal)}
                  </Text>
                </View>
              </View>

              <View style={{ width: 16, height: 16, borderRadius: 8, backgroundColor: 'rgba(255,255,255,0.2)', alignItems: 'center', justifyContent: 'center' }}>
                <Text style={{ color: '#FFFFFF', fontSize: 11, fontWeight: '900', lineHeight: 13 }}>−</Text>
              </View>

              <View style={{ flex: 1, backgroundColor: 'rgba(255,255,255,0.12)', borderRadius: 12, paddingVertical: 8, paddingHorizontal: 7, borderWidth: 1, borderColor: 'rgba(255,255,255,0.18)', flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                <View style={{ width: 24, height: 24, borderRadius: 7, backgroundColor: 'rgba(252,165,165,0.22)', alignItems: 'center', justifyContent: 'center' }}>
                  <Receipt size={13} color="#FCA5A5" />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={{ fontSize: 9.5, color: '#E2F4EE', fontWeight: '700' }} numberOfLines={1}>
                    {tr(language, 'المصاريف', 'Expenses')}
                  </Text>
                  <Text style={{ fontSize: 12.5, fontWeight: '900', color: '#FCA5A5', marginTop: 1 }} numberOfLines={1}>
                    - {fmtPriv(expVal)}
                  </Text>
                </View>
              </View>
            </View>
          </View>

          {/* 3 مؤشرات سريعة بأيقونات هادية */}
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <View style={[cardStyle, { flex: 1, alignItems: 'center', paddingVertical: 12, paddingHorizontal: 6, gap: 4 }]}>
              <View style={{ width: 28, height: 28, borderRadius: 9, backgroundColor: '#E6F4F1', alignItems: 'center', justifyContent: 'center' }}>
                <ShoppingBag size={14} color="#0E4439" />
              </View>
              <Text style={{ fontSize: 11, fontWeight: '600', color: colors.textMuted }}>{tr(language, 'الطلبات', 'Orders')}</Text>
              <Text style={{ fontSize: 16, fontWeight: '900', color: colors.text }}>{summary?.ordersCount ?? 0}</Text>
            </View>
            <View style={[cardStyle, { flex: 1, alignItems: 'center', paddingVertical: 12, paddingHorizontal: 6, gap: 4 }]}>
              <View style={{ width: 28, height: 28, borderRadius: 9, backgroundColor: '#EEF2FF', alignItems: 'center', justifyContent: 'center' }}>
                <Receipt size={14} color="#4F46E5" />
              </View>
              <Text style={{ fontSize: 11, fontWeight: '600', color: colors.textMuted }}>{tr(language, 'متوسط الطلب', 'Avg Order')}</Text>
              <Text style={{ fontSize: 15, fontWeight: '900', color: colors.text }} numberOfLines={1}>{fmtPriv(avgOrder)}</Text>
            </View>
            <View style={[cardStyle, { flex: 1, alignItems: 'center', paddingVertical: 12, paddingHorizontal: 6, gap: 4 }]}>
              <View style={{ width: 28, height: 28, borderRadius: 9, backgroundColor: '#FEF2F2', alignItems: 'center', justifyContent: 'center' }}>
                <RotateCcw size={14} color="#DC2626" />
              </View>
              <Text style={{ fontSize: 11, fontWeight: '600', color: colors.textMuted }}>{tr(language, 'المرتجعات', 'Returns')}</Text>
              <Text style={{ fontSize: 16, fontWeight: '900', color: (summary?.returnedCount ?? 0) > 0 ? colors.danger : colors.text }}>
                {summary?.returnedCount ?? 0}
              </Text>
            </View>
          </View>

          {/* شريط التنبيه الذكي (يظهر فقط عند الحاجة) */}
          {dueCount > 0 ? (
            <Pressable
              onPress={() => router.push({ pathname: '/(tabs)/orders', params: { openReminders: '1' } })}
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'space-between',
                backgroundColor: '#FFFBEB',
                borderWidth: 1,
                borderColor: '#FDE68A',
                borderRadius: 14,
                paddingHorizontal: 14,
                paddingVertical: 11,
              }}
            >
              <Text style={{ fontSize: 12, fontWeight: '800', color: '#92400E' }}>
                {tr(language, `⚠️ ${dueCount} طلب آجل حان موعده • عرض التفاصيل`, `⚠️ ${dueCount} credit orders due • View details`)}
              </Text>
              <ChevronLeft size={15} color="#92400E" />
            </Pressable>
          ) : lowStockCount > 0 ? (
            <Pressable
              onPress={() => router.push({ pathname: '/(tabs)/inventory', params: { filter: 'low_stock' } })}
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'space-between',
                backgroundColor: colors.dangerBg,
                borderWidth: 1,
                borderColor: 'rgba(220,38,38,0.35)',
                borderRadius: 14,
                paddingHorizontal: 14,
                paddingVertical: 11,
              }}
            >
              <Text style={{ fontSize: 12, fontWeight: '800', color: colors.danger }}>
                {tr(language, `⚠️ ${lowStockCount} منتجات أوشكت على النفاد • عرض`, `⚠️ ${lowStockCount} low-stock items • View`)}
              </Text>
              <ChevronLeft size={15} color={colors.danger} />
            </Pressable>
          ) : null}

          {/* كارت إجمالي راس مالك مع شريط توزيع ملوّن */}
          {(() => {
            const cashV = Math.max(0, capital?.netCash ?? 0);
            const stockV = Math.max(0, capital?.inventoryCostValue ?? 0);
            const creditV = Math.max(0, capital?.customerReceivables ?? 0);
            const sumBar = cashV + stockV + creditV || 1;
            const cashPct = (cashV / sumBar) * 100;
            const stockPct = (stockV / sumBar) * 100;
            const creditPct = (creditV / sumBar) * 100;
            return (
              <View style={[cardStyle, { gap: 12 }]}>
                <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                  <View style={styles.cardTitleRow}>
                    <Wallet size={18} color="#0E4439" />
                    <Text style={[styles.cardTitle, { color: colors.text }]}>
                      {tr(language, 'إجمالي راس مالك', 'Total Capital')}
                    </Text>
                  </View>
                  <Text style={{ fontSize: 19, fontWeight: '900', color: colors.text }}>
                    {fmtPriv(capital?.totalCapital ?? 0)}
                  </Text>
                </View>

                {/* شريط توزيع رأس المال */}
                <View style={{ height: 10, borderRadius: 99, overflow: 'hidden', flexDirection: 'row', backgroundColor: '#F1F5F9' }}>
                  {cashV > 0 ? <View style={{ width: `${cashPct}%`, backgroundColor: '#10B981' }} /> : null}
                  {stockV > 0 ? <View style={{ width: `${stockPct}%`, backgroundColor: '#A855F7' }} /> : null}
                  {creditV > 0 ? <View style={{ width: `${creditPct}%`, backgroundColor: '#F59E0B' }} /> : null}
                </View>

                <View style={styles.capitalGrid}>
                  <Pressable
                    onPress={() => {
                      setCashInput(String(settings?.openingCash ?? 0));
                      setCashModalOpen(true);
                    }}
                    style={[
                      styles.capitalBox,
                      { backgroundColor: '#ECFDF5', borderColor: '#A7F3D0' },
                    ]}
                  >
                    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', width: '100%' }}>
                      <Text style={[styles.capitalBoxLabel, { color: '#047857', fontWeight: '800' }]}>
                        {tr(language, 'صافي الكاش', 'Net Cash')}
                      </Text>
                      <Text style={{ fontSize: 11, color: '#047857' }}>✎</Text>
                    </View>
                    <Text style={[styles.capitalBoxVal, { color: '#065F46' }]}>
                      {fmtPriv(capital?.netCash ?? 0)}
                    </Text>
                  </Pressable>
                  <View
                    style={[
                      styles.capitalBox,
                      { backgroundColor: '#FAF5FF', borderColor: '#E9D5FF' },
                    ]}
                  >
                    <Text style={[styles.capitalBoxLabel, { color: '#7E22CE', fontWeight: '800' }]}>
                      {tr(language, 'مخزون بالتكلفة', 'Stock Value')}
                    </Text>
                    <Text style={[styles.capitalBoxVal, { color: '#6B21A8' }]}>
                      {fmtPriv(capital?.inventoryCostValue ?? 0)}
                    </Text>
                  </View>
                  <Pressable
                    onPress={() => router.push({ pathname: '/(tabs)/orders', params: { filter: 'credit_deposit' } })}
                    style={[
                      styles.capitalBox,
                      { backgroundColor: '#FFFBEB', borderColor: '#FDE68A' },
                    ]}
                  >
                    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', width: '100%' }}>
                      <Text style={[styles.capitalBoxLabel, { color: '#B45309', fontWeight: '800' }]}>
                        {tr(language, 'آجل عملاء', 'Credit Due')}
                      </Text>
                      <ChevronLeft size={12} color="#B45309" />
                    </View>
                    <Text style={[styles.capitalBoxVal, { color: '#92400E' }]}>
                      {fmtPriv(capital?.customerReceivables ?? 0)}
                    </Text>
                  </Pressable>
                </View>
              </View>
            );
          })()}

          {/* زر تسجيل مصروف سريع بعرض الشاشة */}
          <Pressable
            onPress={openExpenseModal}
            style={[
              styles.quickExpenseBtn,
              CARD_ELEVATION,
              {
                width: '100%',
                flexDirection: 'row',
                justifyContent: 'center',
                gap: 8,
                backgroundColor: '#0E4439',
                borderRadius: 14,
                shadowColor: '#0E4439',
              },
            ]}
          >
            <Plus size={18} color="#FFFFFF" strokeWidth={2.6} />
            <Text style={styles.quickExpTitle}>
              {tr(language, 'تسجيل مصروف سريع', 'Quick Expense')}
            </Text>
          </Pressable>

          {/* قسم التقارير السريعة — 3 كروت متجاورة مع زر عرض الكل وتصدير PDF */}
          <View style={{ gap: 10, marginTop: 4 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 2 }}>
              <Text style={{ fontSize: 15, fontWeight: '900', color: colors.text }}>
                {tr(language, 'التقارير السريعة', 'Quick Reports')}
              </Text>
              <Pressable
                onPress={() => {
                  const allOpen = showExpensesList && showYearlyList && showProductPerf;
                  setShowExpensesList(!allOpen);
                  setShowYearlyList(!allOpen);
                  setShowProductPerf(!allOpen);
                }}
              >
                <Text style={{ fontSize: 12.5, fontWeight: '800', color: '#0E4439' }}>
                  {showExpensesList && showYearlyList && showProductPerf
                    ? tr(language, 'إخفاء الكل', 'Hide All')
                    : tr(language, 'عرض الكل', 'View All')}
                </Text>
              </Pressable>
            </View>

            <View style={{ flexDirection: 'row', gap: 8 }}>
              {/* كارت 1: مصاريف الفترة */}
              <Pressable
                onPress={() => setShowExpensesList((prev) => !prev)}
                style={[
                  cardStyle,
                  {
                    flex: 1,
                    padding: 10,
                    gap: 8,
                    borderRadius: 16,
                    borderWidth: showExpensesList ? 1.5 : 1,
                    borderColor: showExpensesList ? '#0E4439' : colors.border,
                    justifyContent: 'space-between',
                  },
                ]}
              >
                <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 6 }}>
                  <View style={{ width: 28, height: 28, borderRadius: 8, backgroundColor: '#F1F5F9', alignItems: 'center', justifyContent: 'center' }}>
                    <Receipt size={15} color="#475569" />
                  </View>
                  <Text style={{ flex: 1, fontSize: 10.5, fontWeight: '800', color: colors.text, lineHeight: 15 }} numberOfLines={2}>
                    {tr(language, `عرض مصاريف الفترة (${expenses.length})`, `Period Expenses (${expenses.length})`)}
                  </Text>
                </View>
                <Pressable
                  disabled={exportingExpensesPdf}
                  onPress={async (e) => {
                    e.stopPropagation();
                    if (!settings) return;
                    if (expenses.length === 0) {
                      Alert.alert(tr(language, 'تنبيه', 'Notice'), tr(language, `لا توجد مصاريف مسجلة في ${periodLabel}.`, `No expenses in ${periodLabel}.`));
                      return;
                    }
                    setExportingExpensesPdf(true);
                    try {
                      await exportExpensesReportAsPdf({
                        expenses,
                        periodLabel,
                        settings,
                        categoryLabels: {
                          ads: getExpenseCategoryLabel('ads', language),
                          packaging: getExpenseCategoryLabel('packaging', language),
                          shipping: getExpenseCategoryLabel('shipping', language),
                          returns: getExpenseCategoryLabel('returns', language),
                          other: getExpenseCategoryLabel('other', language),
                        },
                      });
                    } catch {
                      Alert.alert(tr(language, 'خطأ', 'Error'), tr(language, 'تعذر تصدير تقرير المصاريف PDF.', 'Could not export expenses PDF.'));
                    } finally {
                      setExportingExpensesPdf(false);
                    }
                  }}
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: 4,
                    backgroundColor: '#F1F5F9',
                    paddingVertical: 5,
                    borderRadius: RADIUS.full,
                  }}
                >
                  <FileText size={11} color="#334155" />
                  <Text style={{ fontSize: 10, fontWeight: '800', color: '#334155' }}>
                    {exportingExpensesPdf ? '...' : '↓ PDF'}
                  </Text>
                </Pressable>
              </Pressable>

              {/* كارت 2: تفاصيل أرباح الشهور */}
              <Pressable
                onPress={() => setShowYearlyList((prev) => !prev)}
                style={[
                  cardStyle,
                  {
                    flex: 1,
                    padding: 10,
                    gap: 8,
                    borderRadius: 16,
                    borderWidth: showYearlyList ? 1.5 : 1,
                    borderColor: showYearlyList ? '#0E4439' : colors.border,
                    justifyContent: 'space-between',
                  },
                ]}
              >
                <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 6 }}>
                  <View style={{ width: 28, height: 28, borderRadius: 8, backgroundColor: '#E6F4F1', alignItems: 'center', justifyContent: 'center' }}>
                    <Calendar size={15} color="#0E4439" />
                  </View>
                  <Text style={{ flex: 1, fontSize: 10.5, fontWeight: '800', color: colors.text, lineHeight: 15 }} numberOfLines={2}>
                    {tr(language, `تفاصيل أرباح الشهور (${year})`, `Monthly Profits (${year})`)}
                  </Text>
                </View>
                <Pressable
                  disabled={exportingYearlyPdf}
                  onPress={async (e) => {
                    e.stopPropagation();
                    if (!settings) return;
                    if (yearlyRows.length === 0) {
                      Alert.alert(tr(language, 'تنبيه', 'Notice'), tr(language, `لا توجد بيانات لسنة ${year}.`, `No data for ${year}.`));
                      return;
                    }
                    setExportingYearlyPdf(true);
                    try {
                      await exportYearlyComparisonAsPdf({
                        year,
                        rows: yearlyRows,
                        settings,
                        monthNames,
                      });
                    } catch {
                      Alert.alert(tr(language, 'خطأ', 'Error'), tr(language, 'تعذر تصدير تقرير الشهور PDF.', 'Could not export monthly report PDF.'));
                    } finally {
                      setExportingYearlyPdf(false);
                    }
                  }}
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: 4,
                    backgroundColor: '#F1F5F9',
                    paddingVertical: 5,
                    borderRadius: RADIUS.full,
                  }}
                >
                  <FileText size={11} color="#334155" />
                  <Text style={{ fontSize: 10, fontWeight: '800', color: '#334155' }}>
                    {exportingYearlyPdf ? '...' : '↓ PDF'}
                  </Text>
                </Pressable>
              </Pressable>

              {/* كارت 3: تحليل أداء المنتجات */}
              <Pressable
                onPress={() => setShowProductPerf((prev) => !prev)}
                style={[
                  cardStyle,
                  {
                    flex: 1,
                    padding: 10,
                    gap: 8,
                    borderRadius: 16,
                    borderWidth: showProductPerf ? 1.5 : 1,
                    borderColor: showProductPerf ? '#0E4439' : colors.border,
                    justifyContent: 'space-between',
                  },
                ]}
              >
                <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 6 }}>
                  <View style={{ width: 28, height: 28, borderRadius: 8, backgroundColor: '#FEF3C7', alignItems: 'center', justifyContent: 'center' }}>
                    <Award size={15} color="#D97706" />
                  </View>
                  <Text style={{ flex: 1, fontSize: 10.5, fontWeight: '800', color: colors.text, lineHeight: 15 }} numberOfLines={2}>
                    {tr(language, `تحليل أداء المنتجات (${productPerfRows.length})`, `Product Perf (${productPerfRows.length})`)}
                  </Text>
                </View>
                <Pressable
                  disabled={exportingPerfPdf}
                  onPress={async (e) => {
                    e.stopPropagation();
                    if (!settings) return;
                    if (productPerfRows.length === 0) {
                      Alert.alert(tr(language, 'تنبيه', 'Notice'), tr(language, `لا توجد مبيعات في ${periodLabel}.`, `No sales in ${periodLabel}.`));
                      return;
                    }
                    setExportingPerfPdf(true);
                    try {
                      await exportProductPerformanceAsPdf({
                        rows: productPerfRows,
                        periodLabel,
                        sortLabel: tr(language, 'أكثر هامش ربح', 'Highest Margin'),
                        settings,
                      });
                    } catch {
                      Alert.alert(tr(language, 'خطأ', 'Error'), tr(language, 'تعذر تصدير تقرير أداء المنتجات PDF.', 'Could not export product performance PDF.'));
                    } finally {
                      setExportingPerfPdf(false);
                    }
                  }}
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: 4,
                    backgroundColor: '#F1F5F9',
                    paddingVertical: 5,
                    borderRadius: RADIUS.full,
                  }}
                >
                  <FileText size={11} color="#334155" />
                  <Text style={{ fontSize: 10, fontWeight: '800', color: '#334155' }}>
                    {exportingPerfPdf ? '...' : '↓ PDF'}
                  </Text>
                </Pressable>
              </Pressable>
            </View>
          </View>

          {/* تحليل أداء المنتجات — يظهر عند فتحه من كروت التقارير السريعة */}
          {showProductPerf ? (() => {
            const PERF_TABS = [
              { key: 'highest_margin' as const, label: tr(language, 'أكثر هامش ربح', 'Highest Margin') },
              { key: 'lowest_margin' as const, label: tr(language, 'أقل هامش ربح', 'Lowest Margin') },
              { key: 'most_sold' as const, label: tr(language, 'الأكثر مبيعاً', 'Most Sold') },
              { key: 'least_sold' as const, label: tr(language, 'الأقل مبيعاً', 'Least Sold') },
            ];
            const sortedPerf = [...productPerfRows].sort((a, b) => {
              if (perfSort === 'highest_margin') return b.marginPercent - a.marginPercent || b.grossProfit - a.grossProfit;
              if (perfSort === 'lowest_margin') return a.marginPercent - b.marginPercent || a.grossProfit - b.grossProfit;
              if (perfSort === 'most_sold') return b.unitsSold - a.unitsSold || b.revenue - a.revenue;
              return a.unitsSold - b.unitsSold || a.revenue - b.revenue;
            });
            const activeSortLabel =
              PERF_TABS.find((t) => t.key === perfSort)?.label ??
              tr(language, 'أكثر هامش ربح', 'Highest Margin');
            return (
              <View style={cardStyle}>
                <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                  <Pressable
                    onPress={() => setShowProductPerf((prev) => !prev)}
                    style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 4 }}
                  >
                    <Award size={17} color={colors.accent} />
                    <Text style={[styles.cardTitle, { color: colors.text, flexShrink: 1 }]}>
                      {tr(
                        language,
                        `تحليل أداء المنتجات (${productPerfRows.length})`,
                        `Product Performance (${productPerfRows.length})`
                      )}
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
                        Alert.alert(
                          tr(language, 'تنبيه', 'Notice'),
                          tr(
                            language,
                            `لا توجد مبيعات في ${periodLabel} لتصديرها.`,
                            `No sales in ${periodLabel} to export.`
                          )
                        );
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
                        Alert.alert(
                          tr(language, 'خطأ', 'Error'),
                          tr(
                            language,
                            'تعذر تصدير تقرير أداء المنتجات PDF.',
                            'Could not export product performance PDF.'
                          )
                        );
                      } finally {
                        setExportingPerfPdf(false);
                      }
                    }}
                    disabled={exportingPerfPdf}
                    accessibilityLabel={tr(language, 'تصدير أداء المنتجات PDF', 'Export product performance PDF')}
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
                        {tr(
                          language,
                          `لا توجد مبيعات في ${periodLabel} بعد.`,
                          `No sales in ${periodLabel} yet.`
                        )}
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
                            { title: tr(language, '🏆 الأكثر مبيعاً', '🏆 Most Sold'), name: byUnitsDesc[0].name, sub: tr(language, `${byUnitsDesc[0].unitsSold} قطعة`, `${byUnitsDesc[0].unitsSold} pcs`) },
                            { title: tr(language, '📉 الأقل مبيعاً', '📉 Least Sold'), name: byUnitsAsc[0].name, sub: tr(language, `${byUnitsAsc[0].unitsSold} قطعة`, `${byUnitsAsc[0].unitsSold} pcs`) },
                            { title: tr(language, '📈 أكثر هامش ربح', '📈 Highest Margin'), name: byMarginDesc[0].name, sub: `${byMarginDesc[0].marginPercent.toFixed(1)}%` },
                            { title: tr(language, '⚠️ أقل هامش ربح', '⚠️ Lowest Margin'), name: byMarginAsc[0].name, sub: `${byMarginAsc[0].marginPercent.toFixed(1)}%` },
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
                                      {tr(
                                        language,
                                        `مباع ${row.unitsSold} قطعة • مبيعات ${formatMoney(row.revenue, currency)}`,
                                        `Sold ${row.unitsSold} pcs • Sales ${formatMoney(row.revenue, currency)}`
                                      )}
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
                                      {tr(
                                        language,
                                        `هامش ${row.marginPercent.toFixed(1)}%`,
                                        `Margin ${row.marginPercent.toFixed(1)}%`
                                      )}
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
                                    {tr(language, 'المجموع (التوتال)', 'Total')}
                                  </Text>
                                  <Text style={{ fontSize: 11, fontWeight: '700', color: colors.textSecondary }}>
                                    {tr(
                                      language,
                                      `${totalUnits} قطعة • مبيعات ${formatMoney(totalRev, currency)}`,
                                      `${totalUnits} pcs • Sales ${formatMoney(totalRev, currency)}`
                                    )}
                                  </Text>
                                </View>
                                <View style={{ alignItems: 'flex-start' }}>
                                  <Text style={{ fontSize: 13, fontWeight: '900', color: colors.success }}>
                                    {formatMoney(totalProf, currency)}
                                  </Text>
                                  <Text style={{ fontSize: 11, fontWeight: '800', color: colors.textSecondary }}>
                                    {tr(
                                      language,
                                      `هامش ${avgMargin.toFixed(1)}%`,
                                      `Margin ${avgMargin.toFixed(1)}%`
                                    )}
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
          })() : null}

          {/* مقارنة شهر بشهر — تظهر عند فتحها من كروت التقارير السريعة */}
          {showYearlyList && yearlyRows.length > 0 ? (() => {
            const YEAR_TABS = [
              { key: 'chronological' as const, label: tr(language, 'ترتيب الشهور', 'By Month') },
              { key: 'most_sales' as const, label: tr(language, 'الأكثر مبيعاً', 'Highest Sales') },
              { key: 'least_sales' as const, label: tr(language, 'الأقل مبيعاً', 'Lowest Sales') },
              { key: 'highest_profit' as const, label: tr(language, 'أعلى صافي ربح', 'Highest Profit') },
            ];
            const sortedYearly = [...yearlyRows].sort((a, b) => {
              if (yearlySort === 'most_sales') return b.collectedSales - a.collectedSales || b.ordersCount - a.ordersCount;
              if (yearlySort === 'least_sales') return a.collectedSales - b.collectedSales || a.ordersCount - b.ordersCount;
              if (yearlySort === 'highest_profit') return b.netProfit - a.netProfit;
              return a.month - b.month;
            });
            const activeYearSortLabel =
              YEAR_TABS.find((t) => t.key === yearlySort)?.label ??
              tr(language, 'ترتيب الشهور', 'By Month');
            const topSalesM = [...yearlyRows].sort((a, b) => b.collectedSales - a.collectedSales)[0];
            const lowSalesM = [...yearlyRows].sort((a, b) => a.collectedSales - b.collectedSales)[0];
            const topProfitM = [...yearlyRows].sort((a, b) => b.netProfit - a.netProfit)[0];
            const lowProfitM = [...yearlyRows].sort((a, b) => a.netProfit - b.netProfit)[0];
            const monthCards = [
              { title: tr(language, '🏆 أكثر شهر مبيعاً', '🏆 Best Sales Month'), name: monthNames[topSalesM.month - 1], sub: formatMoney(topSalesM.collectedSales, currency) },
              { title: tr(language, '📉 أقل شهر مبيعاً', '📉 Lowest Sales Month'), name: monthNames[lowSalesM.month - 1], sub: formatMoney(lowSalesM.collectedSales, currency) },
              { title: tr(language, '📈 أعلى شهر ربحاً', '📈 Most Profitable'), name: monthNames[topProfitM.month - 1], sub: formatMoney(topProfitM.netProfit, currency) },
              { title: tr(language, '⚠️ أقل شهر ربحاً', '⚠️ Least Profitable'), name: monthNames[lowProfitM.month - 1], sub: formatMoney(lowProfitM.netProfit, currency) },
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
                      {tr(
                        language,
                        `تفاصيل أرباح الشهور (${year})`,
                        `Monthly Profit Breakdown (${year})`
                      )}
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
                          monthNames,
                          sortLabel: activeYearSortLabel,
                        });
                      } catch {
                        Alert.alert(
                          tr(language, 'خطأ', 'Error'),
                          tr(language, 'تعذر تصدير تقرير السنة PDF.', 'Could not export yearly report PDF.')
                        );
                      } finally {
                        setExportingYearlyPdf(false);
                      }
                    }}
                    disabled={exportingYearlyPdf}
                    accessibilityLabel={tr(language, 'تصدير تقرير السنة PDF', 'Export yearly report PDF')}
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
                              {monthNames[row.month - 1]}
                            </Text>
                            <Text style={[styles.mutedSmall, { color: colors.textMuted }]}>
                              {tr(
                                language,
                                `${row.ordersCount} طلب • ${formatMoney(row.collectedSales, currency)}`,
                                `${row.ordersCount} orders • ${formatMoney(row.collectedSales, currency)}`
                              )}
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

          {/* سجل المصاريف للفترة — يظهر عند فتحه من كروت التقارير السريعة */}
          {showExpensesList ? (
          <View style={cardStyle}>
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
              <Pressable
                onPress={() => setShowExpensesList((prev) => !prev)}
                style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 4 }}
              >
                <Receipt size={17} color={colors.textSecondary} />
                <Text style={[styles.cardTitle, { color: colors.text, flexShrink: 1 }]}>
                  {tr(
                    language,
                    `عرض مصاريف الفترة المحددة (${expenses.length})`,
                    `Period Expenses (${expenses.length})`
                  )}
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
                    Alert.alert(
                      tr(language, 'تنبيه', 'Notice'),
                      tr(
                        language,
                        `لا توجد مصاريف مسجلة في ${periodLabel} لتصديرها.`,
                        `No expenses recorded in ${periodLabel} to export.`
                      )
                    );
                    return;
                  }
                  setExportingExpensesPdf(true);
                  try {
                    const localizedCatLabels = {
                      ads: getExpenseCategoryLabel('ads', language),
                      packaging: getExpenseCategoryLabel('packaging', language),
                      shipping: getExpenseCategoryLabel('shipping', language),
                      returns: getExpenseCategoryLabel('returns', language),
                      other: getExpenseCategoryLabel('other', language),
                    };
                    await exportExpensesReportAsPdf({
                      expenses,
                      periodLabel,
                      settings,
                      categoryLabels: localizedCatLabels,
                    });
                  } catch {
                    Alert.alert(
                      tr(language, 'خطأ', 'Error'),
                      tr(language, 'تعذر تصدير ملف PDF للمصاريف.', 'Could not export expenses PDF.')
                    );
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
                  {tr(
                    language,
                    `لم تسجل مصاريف في ${periodLabel}. استخدم زر «تسجيل مصروف سريع» بالأعلى.`,
                    `No expenses recorded in ${periodLabel}. Use "Quick Expense" above.`
                  )}
                </Text>
              ) : (
                <View style={{ marginTop: 10, borderTopWidth: 1, borderTopColor: colors.border, paddingTop: 4 }}>
                  {expenses.map((exp, idx) => {
                    const displayCategory =
                      exp.customCategory || getExpenseCategoryLabel(exp.category, language);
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
                            {formatShortDate(exp.expenseDate, language)}
                          </Text>
                        </View>
                        <Text style={[styles.expenseAmt, { color: colors.danger }]}>
                          - {formatMoney(exp.amount, currency)}
                        </Text>
                        <Pressable
                          onPress={() => handleDeleteExpense(exp)}
                          style={styles.deleteBtn}
                          accessibilityLabel={tr(language, 'حذف المصروف', 'Delete expense')}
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
          ) : null}
        </ScrollView>
      </View>

      {/* مودال تسجيل مصروف سريع مع تصنيفات مخصصة للتاجر */}
      <AppModal
        visible={expModalOpen}
        title={tr(language, 'تسجيل مصروف سريع', 'Quick Expense')}
        onClose={() => setExpModalOpen(false)}
      >
        <Text style={[styles.inputLabel, { color: colors.textSecondary }]}>
          {tr(language, 'نوع المصروف', 'Expense Category')}
        </Text>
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
                  {getExpenseCategoryLabel(cat, language)}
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
              {tr(language, '+ أخرى (تخصيص)', '+ Other (Custom)')}
            </Text>
          </Pressable>
        </View>

        {expCategory === 'other' ? (
          <View style={styles.field}>
            <Text style={[styles.inputLabel, { color: colors.textSecondary }]}>
              {tr(language, 'اسم نوع المصروف *', 'Category Name *')}
            </Text>
            <TextInput
              value={customCatName}
              onChangeText={setCustomCatName}
              placeholder={tr(
                language,
                'مثال: إيجار، تصوير منتجات، خامات، إنترنت...',
                'e.g. Rent, Photoshoot, Materials, Internet...'
              )}
              placeholderTextColor={colors.textMuted}
              style={inputStyle}
            />
          </View>
        ) : null}

        <View style={styles.field}>
          <Text style={[styles.inputLabel, { color: colors.textSecondary }]}>
            {tr(language, `المبلغ *`, 'Amount *')}
          </Text>
          <TextInput
            value={expAmount}
            onChangeText={setExpAmount}
            keyboardType="decimal-pad"
            placeholder="0"
            placeholderTextColor={colors.textMuted}
            style={inputStyle}
          />
        </View>

        <View style={styles.field}>
          <Text style={[styles.inputLabel, { color: colors.textSecondary }]}>
            {tr(language, 'ملاحظة (اختياري)', 'Note (optional)')}
          </Text>
          <TextInput
            value={expNote}
            onChangeText={setExpNote}
            placeholder={tr(language, 'تفاصيل إضافية عن المصروف', 'Extra details about this expense')}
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
            {savingExp
              ? tr(language, 'جاري الحفظ...', 'Saving...')
              : tr(language, 'حفظ المصروف', 'Save Expense')}
          </Text>
        </Pressable>
      </AppModal>
      <AppModal
        visible={goalModalOpen}
        title={tr(language, 'هدف الربح الشهري', 'Monthly Profit Goal')}
        onClose={() => setGoalModalOpen(false)}
      >
        <View style={styles.field}>
          <Text style={[styles.inputLabel, { color: colors.textSecondary }]}>
            {tr(language, 'المبلغ المستهدف شهرياً (اتركه 0 لإخفاء الشريط)', 'Monthly target amount (0 to hide bar)')}
          </Text>
          <TextInput
            value={goalInput}
            onChangeText={setGoalInput}
            keyboardType="decimal-pad"
            placeholder="0"
            placeholderTextColor={colors.textMuted}
            style={inputStyle}
          />
        </View>
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <Pressable
            onPress={() => {
              const val = Math.max(0, parseAmount(goalInput));
              setMonthlyGoal(val);
              void persistMonthlyGoal(val);
              setGoalModalOpen(false);
            }}
            style={[styles.primaryBtn, { flex: 1, backgroundColor: colors.primary }]}
          >
            <Text style={[styles.primaryBtnText, { color: colors.textInverse }]}>
              {tr(language, 'حفظ الهدف', 'Save Goal')}
            </Text>
          </Pressable>
          {monthlyGoal > 0 ? (
            <Pressable
              onPress={() => {
                setMonthlyGoal(0);
                void persistMonthlyGoal(0);
                setGoalInput('');
                setGoalModalOpen(false);
              }}
              style={[
                styles.primaryBtn,
                {
                  paddingHorizontal: 18,
                  backgroundColor: colors.surfaceAlt,
                  borderWidth: 1,
                  borderColor: colors.border,
                },
              ]}
            >
              <Text style={[styles.primaryBtnText, { color: colors.danger }]}>
                {tr(language, 'إزالة', 'Clear')}
              </Text>
            </Pressable>
          ) : null}
        </View>
      </AppModal>
      <AppModal
        visible={cashModalOpen}
        title={tr(language, 'تعديل الكاش الافتتاحي (راس المال)', 'Edit Opening Cash')}
        onClose={() => setCashModalOpen(false)}
      >
        <Text
          style={{
            fontSize: 12,
            color: colors.textSecondary,
            backgroundColor: colors.surfaceAlt,
            padding: 10,
            borderRadius: RADIUS.md,
          }}
        >
          {tr(
            language,
            'ده المبلغ اللي بدأت بيه المشروع أو الكاش اللي كان معاك قبل ما تسجل الطلبات والمصاريف.',
            'The starting cash you had before recording orders and expenses.'
          )}
        </Text>
        <View style={styles.field}>
          <Text style={[styles.inputLabel, { color: colors.textSecondary }]}>
            {tr(language, 'الكاش الافتتاحي', 'Opening Cash')}
          </Text>
          <TextInput
            value={cashInput}
            onChangeText={setCashInput}
            keyboardType="decimal-pad"
            placeholder="0"
            placeholderTextColor={colors.textMuted}
            style={inputStyle}
          />
        </View>
        <Pressable
          disabled={savingCash}
          onPress={async () => {
            setSavingCash(true);
            try {
              await saveSettings({ openingCash: Math.max(0, parseAmount(cashInput)) });
              setCashModalOpen(false);
            } catch {
              Alert.alert(
                tr(language, 'خطأ', 'Error'),
                tr(language, 'تعذر تحديث الكاش الافتتاحي.', 'Could not update opening cash.')
              );
            } finally {
              setSavingCash(false);
            }
          }}
          style={[styles.primaryBtn, { backgroundColor: colors.primary }, savingCash && { opacity: 0.6 }]}
        >
          <Text style={[styles.primaryBtnText, { color: colors.textInverse }]}>
            {savingCash ? tr(language, 'جاري الحفظ...', 'Saving...') : tr(language, 'حفظ الكاش الافتتاحي', 'Save Opening Cash')}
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
