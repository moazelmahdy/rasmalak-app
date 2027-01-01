import React, { useMemo, useState } from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';
import { AppModal } from '@/components/AppModal';
import type { CurrencyCode } from '@/config/currencies';
import { RADIUS, SPACING } from '@/config/theme';
import { useApp } from '@/context/AppContext';
import { formatMoney, formatPercent, parseAmount } from '@/utils/format';
import { tr } from '@/utils/i18n';

interface PricingCalculatorModalProps {
  visible: boolean;
  onClose: () => void;
  currency: CurrencyCode;
}

export function PricingCalculatorModal({
  visible,
  onClose,
  currency,
}: PricingCalculatorModalProps) {
  const { colors, language } = useApp();
  const [unitCost, setUnitCost] = useState('');
  const [variableExtras, setVariableExtras] = useState('');
  const [salePrice, setSalePrice] = useState('');
  const [fixedMonthly, setFixedMonthly] = useState('');

  const calc = useMemo(() => {
    const cost = Math.max(0, parseAmount(unitCost));
    const extra = Math.max(0, parseAmount(variableExtras));
    const price = Math.max(0, parseAmount(salePrice));
    const fixed = Math.max(0, parseAmount(fixedMonthly));

    const totalUnitCost = cost + extra;
    const unitProfit = price - totalUnitCost;
    const marginPct = price > 0 ? (unitProfit / price) * 100 : 0;
    const markupPct = totalUnitCost > 0 ? (unitProfit / totalUnitCost) * 100 : 0;
    const breakEvenUnits = unitProfit > 0 ? Math.ceil(fixed / unitProfit) : null;
    const breakEvenRevenue = breakEvenUnits !== null ? breakEvenUnits * price : null;
    const suggested35Margin = totalUnitCost > 0 ? totalUnitCost / (1 - 0.35) : 0;

    return {
      totalUnitCost,
      unitProfit,
      marginPct,
      markupPct,
      breakEvenUnits,
      breakEvenRevenue,
      suggested35Margin,
    };
  }, [unitCost, variableExtras, salePrice, fixedMonthly]);

  const inputStyle = [
    styles.input,
    {
      backgroundColor: colors.surfaceAlt,
      borderColor: colors.borderStrong,
      color: colors.text,
    },
  ];

  return (
    <AppModal
      visible={visible}
      title={tr(language, 'حاسبة التسعير ونقطة التعادل', 'Pricing & Break-even Calculator')}
      onClose={onClose}
    >
      <Text style={[styles.hint, { color: colors.textMuted }]}>
        {tr(
          language,
          'احسب مكسب القطعة الحقيقي وعدد القطع المطلوب بيعها لتغطية مصاريفك الثابتة قبل ما تبدأ بيع.',
          'Calculate real profit per unit and how many units you need to sell to cover fixed expenses.'
        )}
      </Text>

      <View style={styles.grid}>
        <View style={styles.field}>
          <Text style={[styles.label, { color: colors.textSecondary }]}>
            {tr(language, 'تكلفة شراء/تصنيع القطعة', 'Unit Cost')}
          </Text>
          <TextInput
            value={unitCost}
            onChangeText={setUnitCost}
            keyboardType="decimal-pad"
            style={inputStyle}
            placeholder="0"
            placeholderTextColor={colors.textMuted}
          />
        </View>
        <View style={styles.field}>
          <Text style={[styles.label, { color: colors.textSecondary }]}>
            {tr(language, 'تغليف/شحن متغير للقطعة', 'Extra Cost per Unit')}
          </Text>
          <TextInput
            value={variableExtras}
            onChangeText={setVariableExtras}
            keyboardType="decimal-pad"
            style={inputStyle}
            placeholder="0"
            placeholderTextColor={colors.textMuted}
          />
        </View>
      </View>

      <View style={styles.grid}>
        <View style={styles.field}>
          <Text style={[styles.label, { color: colors.textSecondary }]}>
            {tr(language, 'سعر البيع المقترح', 'Proposed Sale Price')}
          </Text>
          <TextInput
            value={salePrice}
            onChangeText={setSalePrice}
            keyboardType="decimal-pad"
            style={inputStyle}
            placeholder="0"
            placeholderTextColor={colors.textMuted}
          />
        </View>
        <View style={styles.field}>
          <Text style={[styles.label, { color: colors.textSecondary }]}>
            {tr(language, 'مصاريف ثابتة (إعلانات/شهر)', 'Fixed Monthly Expenses')}
          </Text>
          <TextInput
            value={fixedMonthly}
            onChangeText={setFixedMonthly}
            keyboardType="decimal-pad"
            style={inputStyle}
            placeholder="0"
            placeholderTextColor={colors.textMuted}
          />
        </View>
      </View>

      <View
        style={[
          styles.resultCard,
          { backgroundColor: colors.primarySoft, borderColor: colors.primaryLight },
        ]}
      >
        <View style={styles.row}>
          <Text style={[styles.rowLabel, { color: colors.textSecondary }]}>
            {tr(language, 'إجمالي تكلفة القطعة', 'Total Unit Cost')}
          </Text>
          <Text style={[styles.rowVal, { color: colors.text }]}>{formatMoney(calc.totalUnitCost, currency)}</Text>
        </View>
        <View style={styles.row}>
          <Text style={[styles.rowLabel, { color: colors.textSecondary }]}>
            {tr(language, 'صافي الربح لكل قطعة', 'Net Profit per Unit')}
          </Text>
          <Text
            style={[
              styles.rowVal,
              styles.bold,
              { color: calc.unitProfit >= 0 ? colors.success : colors.danger },
            ]}
          >
            {formatMoney(calc.unitProfit, currency)}
          </Text>
        </View>
        <View style={styles.row}>
          <Text style={[styles.rowLabel, { color: colors.textSecondary }]}>
            {tr(language, 'هامش الربح من البيع', 'Profit Margin')}
          </Text>
          <Text style={[styles.rowVal, { color: colors.text }]}>{formatPercent(calc.marginPct)}</Text>
        </View>
        <View style={styles.row}>
          <Text style={[styles.rowLabel, { color: colors.textSecondary }]}>
            {tr(language, 'نسبة الزيادة على التكلفة', 'Markup on Cost')}
          </Text>
          <Text style={[styles.rowVal, { color: colors.text }]}>{formatPercent(calc.markupPct)}</Text>
        </View>

        <View style={[styles.divider, { backgroundColor: colors.border }]} />

        <View style={styles.row}>
          <Text style={[styles.rowLabel, { color: colors.textSecondary }]}>
            {tr(language, 'نقطة التعادل (عدد القطع)', 'Break-even Units')}
          </Text>
          <Text style={[styles.rowVal, styles.bold, { color: colors.primary }]}>
            {calc.breakEvenUnits !== null
              ? tr(language, `${calc.breakEvenUnits} قطعة`, `${calc.breakEvenUnits} pcs`)
              : tr(language, 'سعر البيع أقل من التكلفة', 'Price below cost')}
          </Text>
        </View>
        {calc.breakEvenRevenue !== null ? (
          <View style={styles.row}>
            <Text style={[styles.rowLabel, { color: colors.textSecondary }]}>
              {tr(language, 'مبيعات التعادل المطلوبة', 'Break-even Revenue')}
            </Text>
            <Text style={[styles.rowVal, { color: colors.text }]}>{formatMoney(calc.breakEvenRevenue, currency)}</Text>
          </View>
        ) : null}
        <View style={styles.row}>
          <Text style={[styles.rowLabel, { color: colors.textSecondary }]}>
            {tr(language, 'سعر مقترح لهامش 35%', 'Suggested Price (35% Margin)')}
          </Text>
          <Text style={[styles.rowVal, { color: colors.text }]}>{formatMoney(calc.suggested35Margin, currency)}</Text>
        </View>
      </View>
    </AppModal>
  );
}

const styles = StyleSheet.create({
  hint: {
    fontSize: 12,
    lineHeight: 18,
    textAlign: 'left',
  },
  grid: {
    flexDirection: 'row',
    gap: SPACING.sm,
  },
  field: {
    flex: 1,
    gap: 6,
  },
  label: {
    fontSize: 12,
    fontWeight: '700',
    textAlign: 'left',
  },
  input: {
    borderWidth: 1,
    borderRadius: RADIUS.md,
    paddingHorizontal: SPACING.md,
    paddingVertical: 10,
    fontSize: 15,
    textAlign: 'right',
  },
  resultCard: {
    borderWidth: 1,
    borderRadius: RADIUS.lg,
    padding: SPACING.md,
    gap: 8,
  },
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  rowLabel: {
    fontSize: 13,
  },
  rowVal: {
    fontSize: 14,
    fontWeight: '700',
  },
  bold: {
    fontSize: 16,
    fontWeight: '800',
  },
  divider: {
    height: 1,
    marginVertical: 4,
  },
});
