import React, { useMemo, useState } from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';
import { AppModal } from '@/components/AppModal';
import type { CurrencyCode } from '@/config/currencies';
import { COLORS, RADIUS, SPACING } from '@/config/theme';
import { formatMoney, formatPercent, parseAmount } from '@/utils/format';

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
  const [unitCost, setUnitCost] = useState('50');
  const [variableExtras, setVariableExtras] = useState('15'); // تغليف + شحن/عمولة للقطعة
  const [salePrice, setSalePrice] = useState('120');
  const [fixedMonthly, setFixedMonthly] = useState('1000'); // إعلانات / إيجار / مصاريف ثابتة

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

  return (
    <AppModal visible={visible} title="حاسبة التسعير ونقطة التعادل" onClose={onClose}>
      <Text style={styles.hint}>
        احسب مكسب القطعة الحقيقي وعدد القطع المطلوب بيعها لتغطية مصاريفك الثابتة قبل ما تبدأ بيع.
      </Text>

      <View style={styles.grid}>
        <View style={styles.field}>
          <Text style={styles.label}>تكلفة شراء/تصنيع القطعة</Text>
          <TextInput
            value={unitCost}
            onChangeText={setUnitCost}
            keyboardType="decimal-pad"
            style={styles.input}
            placeholder="0"
          />
        </View>
        <View style={styles.field}>
          <Text style={styles.label}>تغليف/شحن متغير للقطعة</Text>
          <TextInput
            value={variableExtras}
            onChangeText={setVariableExtras}
            keyboardType="decimal-pad"
            style={styles.input}
            placeholder="0"
          />
        </View>
      </View>

      <View style={styles.grid}>
        <View style={styles.field}>
          <Text style={styles.label}>سعر البيع المقترح</Text>
          <TextInput
            value={salePrice}
            onChangeText={setSalePrice}
            keyboardType="decimal-pad"
            style={styles.input}
            placeholder="0"
          />
        </View>
        <View style={styles.field}>
          <Text style={styles.label}>مصاريف ثابتة (إعلانات/شهر)</Text>
          <TextInput
            value={fixedMonthly}
            onChangeText={setFixedMonthly}
            keyboardType="decimal-pad"
            style={styles.input}
            placeholder="0"
          />
        </View>
      </View>

      <View style={styles.resultCard}>
        <View style={styles.row}>
          <Text style={styles.rowLabel}>إجمالي تكلفة القطعة</Text>
          <Text style={styles.rowVal}>{formatMoney(calc.totalUnitCost, currency)}</Text>
        </View>
        <View style={styles.row}>
          <Text style={styles.rowLabel}>صافي الربح لكل قطعة</Text>
          <Text
            style={[
              styles.rowVal,
              styles.bold,
              { color: calc.unitProfit >= 0 ? COLORS.success : COLORS.danger },
            ]}
          >
            {formatMoney(calc.unitProfit, currency)}
          </Text>
        </View>
        <View style={styles.row}>
          <Text style={styles.rowLabel}>هامش الربح من البيع</Text>
          <Text style={styles.rowVal}>{formatPercent(calc.marginPct)}</Text>
        </View>
        <View style={styles.row}>
          <Text style={styles.rowLabel}>نسبة الزيادة على التكلفة</Text>
          <Text style={styles.rowVal}>{formatPercent(calc.markupPct)}</Text>
        </View>

        <View style={styles.divider} />

        <View style={styles.row}>
          <Text style={styles.rowLabel}>نقطة التعادل (عدد القطع)</Text>
          <Text style={[styles.rowVal, styles.bold, { color: COLORS.primary }]}>
            {calc.breakEvenUnits !== null ? `${calc.breakEvenUnits} قطعة` : 'سعر البيع أقل من التكلفة'}
          </Text>
        </View>
        {calc.breakEvenRevenue !== null ? (
          <View style={styles.row}>
            <Text style={styles.rowLabel}>مبيعات التعادل المطلوبة</Text>
            <Text style={styles.rowVal}>{formatMoney(calc.breakEvenRevenue, currency)}</Text>
          </View>
        ) : null}
        <View style={styles.row}>
          <Text style={styles.rowLabel}>سعر مقترح لهامش 35%</Text>
          <Text style={styles.rowVal}>{formatMoney(calc.suggested35Margin, currency)}</Text>
        </View>
      </View>
    </AppModal>
  );
}

const styles = StyleSheet.create({
  hint: {
    fontSize: 12,
    color: COLORS.textMuted,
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
    color: COLORS.textSecondary,
    textAlign: 'left',
  },
  input: {
    backgroundColor: COLORS.bg,
    borderWidth: 1,
    borderColor: COLORS.borderStrong,
    borderRadius: RADIUS.md,
    paddingHorizontal: SPACING.md,
    paddingVertical: 10,
    fontSize: 15,
    color: COLORS.text,
    textAlign: 'right',
  },
  resultCard: {
    backgroundColor: COLORS.primarySoft,
    borderWidth: 1,
    borderColor: COLORS.primaryLight,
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
    color: COLORS.textSecondary,
  },
  rowVal: {
    fontSize: 14,
    fontWeight: '700',
    color: COLORS.text,
  },
  bold: {
    fontSize: 16,
    fontWeight: '800',
  },
  divider: {
    height: 1,
    backgroundColor: COLORS.primaryLight,
    marginVertical: 4,
  },
});
