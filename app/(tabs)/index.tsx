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
import {
  Award,
  Plus,
  Receipt,
  Trash2,
  TrendingDown,
  TrendingUp,
  Wallet,
} from 'lucide-react-native';
import { AppModal } from '@/components/AppModal';
import { MonthYearPicker } from '@/components/MonthYearPicker';
import { ScreenHeader } from '@/components/ScreenHeader';
import { COLORS, RADIUS, SPACING } from '@/config/theme';
import { useApp } from '@/context/AppContext';
import {
  createExpense,
  deleteExpense,
  getPeriodProfitSummary,
  getTotalCapitalSummary,
  getYearlyMonthlyBreakdown,
  listExpenses,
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

const EXPENSE_CATEGORIES: ExpenseCategory[] = ['ads', 'packaging', 'shipping', 'returns', 'other'];

export default function ProfitsScreen() {
  const { settings, subscription, refreshTick, triggerRefresh } = useApp();
  const currency = settings?.currency ?? 'SAR';

  const now = new Date();
  const [year, setYear] = useState(now.getFullYear());
  const [month, setMonth] = useState<number | null>(now.getMonth() + 1);
  const [refreshing, setRefreshing] = useState(false);

  const [summary, setSummary] = useState<PeriodProfitSummary | null>(null);
  const [capital, setCapital] = useState<TotalCapitalSummary | null>(null);
  const [yearlyRows, setYearlyRows] = useState<MonthlyBreakdownRow[]>([]);
  const [expenses, setExpenses] = useState<Expense[]>([]);

  // Quick Expense modal
  const [expModalOpen, setExpModalOpen] = useState(false);
  const [expCategory, setExpCategory] = useState<ExpenseCategory>('ads');
  const [expAmount, setExpAmount] = useState('');
  const [expNote, setExpNote] = useState('');
  const [savingExp, setSavingExp] = useState(false);

  const loadData = useCallback(async () => {
    const [pSummary, capSummary, expList] = await Promise.all([
      getPeriodProfitSummary({ year, month }),
      getTotalCapitalSummary(),
      listExpenses({ year, month, limit: 25 }),
    ]);
    setSummary(pSummary);
    setCapital(capSummary);
    setExpenses(expList);

    if (month === null) {
      const breakdown = await getYearlyMonthlyBreakdown(year);
      setYearlyRows(breakdown);
    } else {
      setYearlyRows([]);
    }
  }, [year, month]);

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

  const handleSaveExpense = async () => {
    const amt = parseAmount(expAmount);
    if (amt <= 0) {
      Alert.alert('تنبيه', 'اكتب مبلغ المصروف بشكل صحيح.');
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
        amount: amt,
        note: expNote,
        expenseDate: targetDate,
      });
      setExpAmount('');
      setExpNote('');
      setExpModalOpen(false);
      triggerRefresh();
    } catch (err) {
      Alert.alert('خطأ', err instanceof Error ? err.message : 'تعذر تسجيل المصروف.');
    } finally {
      setSavingExp(false);
    }
  };

  const handleDeleteExpense = (exp: Expense) => {
    Alert.alert(
      'حذف المصروف',
      `هل تريد حذف مصروف "${EXPENSE_CATEGORY_LABELS[exp.category]}" بقيمة ${formatMoney(exp.amount, currency)}؟`,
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
  const periodLabel = month !== null ? `${ARABIC_MONTHS[month - 1]} ${year}` : `سنة ${year} بالكامل`;
  const isProfitPositive = (summary?.netProfit ?? 0) >= 0;

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <ScreenHeader
        title="الأرباح ورأس المال"
        subtitle={settings?.storeName}
      />

      <MonthYearPicker
        year={year}
        month={month}
        onChange={(y, m) => {
          setYear(y);
          setMonth(m);
        }}
        allowFullYear
        restrictToCurrentMonth={restrictHistory}
      />

      <ScrollView
        contentContainerStyle={styles.scroll}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
      >
        {/* كارت صافي الربح والخسارة */}
        <View style={[styles.heroCard, !isProfitPositive && styles.heroCardLoss]}>
          <View style={styles.heroTopRow}>
            <Text style={styles.heroLabel}>صافي الربح — {periodLabel}</Text>
            <View style={styles.marginBadge}>
              {isProfitPositive ? (
                <TrendingUp size={14} color={COLORS.primaryLight} />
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
        <View style={styles.card}>
          <View style={styles.cardHeader}>
            <View style={styles.cardTitleRow}>
              <Wallet size={18} color={COLORS.primary} />
              <Text style={styles.cardTitle}>إجمالي رأس المال والفلوس (التوتال)</Text>
            </View>
          </View>

          <Text style={styles.totalCapitalValue}>
            {formatMoney(capital?.totalCapital ?? 0, currency)}
          </Text>

          <View style={styles.capitalGrid}>
            <View style={styles.capitalBox}>
              <Text style={styles.capitalBoxLabel}>صافي الكاش</Text>
              <Text style={styles.capitalBoxVal}>
                {formatMoney(capital?.netCash ?? 0, currency)}
              </Text>
            </View>
            <View style={styles.capitalBox}>
              <Text style={styles.capitalBoxLabel}>المخزون بالتكلفة</Text>
              <Text style={styles.capitalBoxVal}>
                {formatMoney(capital?.inventoryCostValue ?? 0, currency)}
              </Text>
            </View>
            <View style={styles.capitalBox}>
              <Text style={styles.capitalBoxLabel}>آجل عند العملاء</Text>
              <Text style={[styles.capitalBoxVal, { color: COLORS.warning }]}>
                {formatMoney(capital?.customerReceivables ?? 0, currency)}
              </Text>
            </View>
          </View>
        </View>

        {/* أكثر منتج مربح + زر مصروف سريع */}
        <View style={styles.rowCards}>
          <View style={[styles.card, { flex: 1 }]}>
            <View style={styles.cardTitleRow}>
              <Award size={17} color={COLORS.accent} />
              <Text style={styles.cardTitle}>أكثر منتج مربح</Text>
            </View>
            {summary?.topProduct ? (
              <View style={{ marginTop: 8, gap: 4 }}>
                <Text style={styles.topProductName} numberOfLines={2}>
                  {summary.topProduct.name}
                </Text>
                <Text style={styles.topProductProfit}>
                  مكسب: {formatMoney(summary.topProduct.grossProfit, currency)}
                </Text>
                <Text style={styles.mutedSmall}>
                  مبيعات {summary.topProduct.unitsSold} قطعة •{' '}
                  {formatMoney(summary.topProduct.revenue, currency)}
                </Text>
              </View>
            ) : (
              <Text style={[styles.mutedSmall, { marginTop: 8 }]}>
                لا توجد مبيعات في هذه الفترة بعد.
              </Text>
            )}
          </View>

          <Pressable
            onPress={() => setExpModalOpen(true)}
            style={styles.quickExpenseBtn}
          >
            <View style={styles.quickExpIcon}>
              <Plus size={22} color={COLORS.textInverse} />
            </View>
            <Text style={styles.quickExpTitle}>تسجيل مصروف سريع</Text>
            <Text style={styles.quickExpSub}>إعلانات • تغليف • شحن</Text>
          </Pressable>
        </View>

        {/* مقارنة شهر بشهر عند عرض السنة بالكامل */}
        {month === null && yearlyRows.length > 0 ? (
          <View style={styles.card}>
            <Text style={styles.cardTitle}>مقارنة شهور {year}</Text>
            <View style={{ marginTop: 10, gap: 8 }}>
              {yearlyRows.map((row) => {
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
                      <Text style={styles.monthCompareName}>{ARABIC_MONTHS[row.month - 1]}</Text>
                      <Text style={styles.mutedSmall}>{row.ordersCount} طلب</Text>
                      <Text
                        style={[
                          styles.monthCompareProfit,
                          { color: row.netProfit >= 0 ? COLORS.success : COLORS.danger },
                        ]}
                      >
                        {formatMoney(row.netProfit, currency)}
                      </Text>
                    </View>
                    <View style={styles.barTrack}>
                      <View
                        style={[
                          styles.barFill,
                          {
                            width: `${widthPct}%`,
                            backgroundColor: row.netProfit >= 0 ? COLORS.primary : COLORS.danger,
                          },
                        ]}
                      />
                    </View>
                  </Pressable>
                );
              })}
            </View>
          </View>
        ) : null}

        {/* سجل المصاريف للفترة */}
        <View style={styles.card}>
          <View style={styles.cardHeader}>
            <View style={styles.cardTitleRow}>
              <Receipt size={17} color={COLORS.secondary} />
              <Text style={styles.cardTitle}>مصاريف الفترة ({expenses.length})</Text>
            </View>
            <Pressable onPress={() => setExpModalOpen(true)}>
              <Text style={styles.linkText}>+ إضافة مصروف</Text>
            </Pressable>
          </View>

          {expenses.length === 0 ? (
            <Text style={[styles.mutedSmall, { marginTop: 8 }]}>
              لم تسجل مصاريف في {periodLabel}.
            </Text>
          ) : (
            <View style={{ marginTop: 8, gap: 8 }}>
              {expenses.map((exp) => (
                <View key={exp.id} style={styles.expenseRow}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.expenseCat}>
                      {EXPENSE_CATEGORY_LABELS[exp.category]}
                      {exp.note ? ` — ${exp.note}` : ''}
                    </Text>
                    <Text style={styles.mutedSmall}>{formatShortDate(exp.expenseDate)}</Text>
                  </View>
                  <Text style={styles.expenseAmt}>
                    - {formatMoney(exp.amount, currency)}
                  </Text>
                  <Pressable
                    onPress={() => handleDeleteExpense(exp)}
                    style={styles.deleteBtn}
                    accessibilityLabel="حذف المصروف"
                  >
                    <Trash2 size={15} color={COLORS.textMuted} />
                  </Pressable>
                </View>
              ))}
            </View>
          )}
        </View>
      </ScrollView>

      {/* مودال تسجيل مصروف سريع */}
      <AppModal
        visible={expModalOpen}
        title="تسجيل مصروف سريع"
        onClose={() => setExpModalOpen(false)}
      >
        <Text style={styles.inputLabel}>نوع المصروف</Text>
        <View style={styles.catGrid}>
          {EXPENSE_CATEGORIES.map((cat) => {
            const active = expCategory === cat;
            return (
              <Pressable
                key={cat}
                onPress={() => setExpCategory(cat)}
                style={[styles.catChip, active && styles.catChipActive]}
              >
                <Text style={[styles.catChipText, active && styles.catChipTextActive]}>
                  {EXPENSE_CATEGORY_LABELS[cat]}
                </Text>
              </Pressable>
            );
          })}
        </View>

        <View style={styles.field}>
          <Text style={styles.inputLabel}>المبلغ ({currency})</Text>
          <TextInput
            value={expAmount}
            onChangeText={setExpAmount}
            keyboardType="decimal-pad"
            placeholder="مثال: 150"
            style={styles.input}
          />
        </View>

        <View style={styles.field}>
          <Text style={styles.inputLabel}>ملاحظة (اختياري)</Text>
          <TextInput
            value={expNote}
            onChangeText={setExpNote}
            placeholder="مثال: إعلان انستجرام أو علب تغليف"
            style={styles.input}
          />
        </View>

        <Pressable
          onPress={handleSaveExpense}
          disabled={savingExp}
          style={[styles.primaryBtn, savingExp && { opacity: 0.6 }]}
        >
          <Text style={styles.primaryBtnText}>
            {savingExp ? 'جاري الحفظ...' : 'حفظ المصروف'}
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
  scroll: {
    padding: SPACING.lg,
    gap: SPACING.md,
    paddingBottom: 32,
  },
  heroCard: {
    backgroundColor: COLORS.primary,
    borderRadius: RADIUS.xl,
    padding: SPACING.lg,
    gap: 10,
  },
  heroCardLoss: {
    backgroundColor: COLORS.danger,
  },
  heroTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  heroLabel: {
    color: COLORS.primaryLight,
    fontSize: 13,
    fontWeight: '700',
  },
  marginBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: 'rgba(255,255,255,0.16)',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: RADIUS.full,
  },
  marginBadgeText: {
    color: COLORS.textInverse,
    fontSize: 11,
    fontWeight: '700',
  },
  heroAmount: {
    color: COLORS.textInverse,
    fontSize: 32,
    fontWeight: '900',
  },
  comparisonText: {
    color: 'rgba(255,255,255,0.9)',
    fontSize: 12,
    fontWeight: '600',
  },
  pnlBreakdown: {
    flexDirection: 'row',
    backgroundColor: 'rgba(15, 23, 42, 0.2)',
    borderRadius: RADIUS.md,
    padding: SPACING.md,
    marginTop: 4,
  },
  pnlCol: {
    flex: 1,
    alignItems: 'center',
    gap: 4,
  },
  pnlDivider: {
    width: 1,
    backgroundColor: 'rgba(255,255,255,0.2)',
  },
  pnlColLabel: {
    color: 'rgba(255,255,255,0.8)',
    fontSize: 11,
  },
  pnlColVal: {
    color: COLORS.textInverse,
    fontSize: 13,
    fontWeight: '800',
  },
  card: {
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: SPACING.lg,
  },
  cardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  cardTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  cardTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: COLORS.text,
  },
  totalCapitalValue: {
    fontSize: 26,
    fontWeight: '900',
    color: COLORS.secondary,
    marginTop: 8,
    marginBottom: 12,
  },
  capitalGrid: {
    flexDirection: 'row',
    gap: 8,
  },
  capitalBox: {
    flex: 1,
    backgroundColor: COLORS.bg,
    borderRadius: RADIUS.md,
    padding: 10,
    borderWidth: 1,
    borderColor: COLORS.border,
    gap: 4,
  },
  capitalBoxLabel: {
    fontSize: 11,
    color: COLORS.textMuted,
    fontWeight: '600',
  },
  capitalBoxVal: {
    fontSize: 13,
    fontWeight: '800',
    color: COLORS.text,
  },
  rowCards: {
    flexDirection: 'row',
    gap: SPACING.md,
  },
  topProductName: {
    fontSize: 14,
    fontWeight: '800',
    color: COLORS.text,
  },
  topProductProfit: {
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.success,
  },
  quickExpenseBtn: {
    width: 138,
    backgroundColor: COLORS.secondary,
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
    backgroundColor: COLORS.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  quickExpTitle: {
    color: COLORS.textInverse,
    fontSize: 13,
    fontWeight: '800',
    textAlign: 'center',
  },
  quickExpSub: {
    color: '#94A3B8',
    fontSize: 10,
    textAlign: 'center',
  },
  monthCompareRow: {
    gap: 4,
    paddingVertical: 4,
  },
  monthCompareTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  monthCompareName: {
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.text,
    width: 72,
  },
  monthCompareProfit: {
    fontSize: 13,
    fontWeight: '800',
  },
  barTrack: {
    height: 7,
    backgroundColor: COLORS.surfaceAlt,
    borderRadius: RADIUS.full,
    overflow: 'hidden',
  },
  barFill: {
    height: '100%',
    borderRadius: RADIUS.full,
  },
  expenseRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.surfaceAlt,
  },
  expenseCat: {
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.text,
  },
  expenseAmt: {
    fontSize: 13,
    fontWeight: '800',
    color: COLORS.danger,
  },
  deleteBtn: {
    padding: 6,
  },
  mutedSmall: {
    fontSize: 11,
    color: COLORS.textMuted,
  },
  linkText: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.primary,
  },
  catGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  catChip: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: RADIUS.full,
    backgroundColor: COLORS.surfaceAlt,
  },
  catChipActive: {
    backgroundColor: COLORS.primary,
  },
  catChipText: {
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.textSecondary,
  },
  catChipTextActive: {
    color: COLORS.textInverse,
  },
  field: {
    gap: 6,
  },
  inputLabel: {
    fontSize: 13,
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
  primaryBtn: {
    backgroundColor: COLORS.primary,
    borderRadius: RADIUS.md,
    paddingVertical: 14,
    alignItems: 'center',
    marginTop: 4,
  },
  primaryBtnText: {
    color: COLORS.textInverse,
    fontSize: 15,
    fontWeight: '800',
  },
});
