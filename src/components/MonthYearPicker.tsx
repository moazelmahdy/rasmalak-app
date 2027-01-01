import React from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Calendar, ChevronLeft, ChevronRight, Lock } from 'lucide-react-native';
import { RADIUS, SPACING } from '@/config/theme';
import { useApp } from '@/context/AppContext';
import { getMonthNames } from '@/utils/format';
import { tr } from '@/utils/i18n';

interface MonthYearPickerProps {
  year: number;
  month: number | null; // null = Full Year
  onChange: (year: number, month: number | null) => void;
  allowFullYear?: boolean;
  restrictToCurrentMonth?: boolean;
  multiSelect?: boolean;
  selectedMonths?: number[];
  onMultiSelectChange?: (multi: boolean, months: number[]) => void;
}

export function MonthYearPicker({
  year,
  month,
  onChange,
  allowFullYear = true,
  restrictToCurrentMonth = false,
  multiSelect = false,
  selectedMonths = [],
  onMultiSelectChange,
}: MonthYearPickerProps) {
  const { colors, language } = useApp();
  const monthsList = getMonthNames(language);
  const now = new Date();
  const currentYear = now.getFullYear();
  const currentMonth = now.getMonth() + 1;

  const handleSelect = (nextYear: number, nextMonth: number | null) => {
    if (
      restrictToCurrentMonth &&
      (nextYear !== currentYear || nextMonth !== currentMonth)
    ) {
      Alert.alert(
        tr(language, 'ميزة Pro', 'Pro Feature'),
        tr(
          language,
          'الباقة المجانية تعرض الشهر الحالي فقط. فعّل باقة Pro لمتابعة كل الشهور ومقارنة السنة بالكامل.',
          'The free plan shows the current month only. Upgrade to Pro to view all months and full-year comparisons.'
        )
      );
      return;
    }
    if (multiSelect && onMultiSelectChange) {
      if (nextMonth === null) {
        onMultiSelectChange(false, []);
        onChange(nextYear, null);
        return;
      }
      if (nextYear !== year) {
        onChange(nextYear, nextMonth);
        return;
      }
      const exists = selectedMonths.includes(nextMonth);
      const next = exists
        ? selectedMonths.length > 1
          ? selectedMonths.filter((m) => m !== nextMonth)
          : selectedMonths
        : [...selectedMonths, nextMonth].sort((a, b) => a - b);
      onMultiSelectChange(true, next);
      return;
    }
    onChange(nextYear, nextMonth);
  };

  return (
    <View
      style={[
        styles.wrapper,
        { backgroundColor: colors.surface, borderBottomColor: colors.border },
      ]}
    >
      <View style={styles.yearRow}>
        <View style={styles.yearControls}>
          <Pressable
            onPress={() => handleSelect(year - 1, month)}
            style={[styles.navBtn, { backgroundColor: colors.surfaceAlt }]}
            accessibilityLabel={tr(language, 'السنة السابقة', 'Previous year')}
          >
            <ChevronRight size={18} color={colors.textSecondary} />
          </Pressable>
          <View style={styles.yearLabel}>
            <Calendar size={15} color={colors.primary} />
            <Text style={[styles.yearText, { color: colors.text }]}>{year}</Text>
          </View>
          <Pressable
            onPress={() => handleSelect(year + 1, month)}
            style={[styles.navBtn, { backgroundColor: colors.surfaceAlt }]}
            accessibilityLabel={tr(language, 'السنة التالية', 'Next year')}
          >
            <ChevronLeft size={18} color={colors.textSecondary} />
          </Pressable>
        </View>

        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          {onMultiSelectChange && !restrictToCurrentMonth ? (
            <Pressable
              onPress={() => {
                if (multiSelect) {
                  onMultiSelectChange(false, []);
                  onChange(year, selectedMonths[0] ?? currentMonth);
                } else {
                  const seed = month !== null ? [month] : [currentMonth];
                  onMultiSelectChange(true, seed);
                }
              }}
              style={[
                styles.fullYearBtn,
                {
                  borderColor: multiSelect ? colors.primary : colors.border,
                  backgroundColor: multiSelect ? colors.primary : colors.surfaceAlt,
                },
              ]}
            >
              <Text
                style={[
                  styles.fullYearText,
                  { color: multiSelect ? colors.textInverse : colors.textSecondary },
                ]}
              >
                {tr(language, 'تحديد متعدد', 'Multi-select')}
              </Text>
            </Pressable>
          ) : null}

          {allowFullYear ? (
            <Pressable
              onPress={() => handleSelect(year, month === null && !multiSelect ? currentMonth : null)}
              style={[
                styles.fullYearBtn,
                {
                  borderColor: month === null && !multiSelect ? colors.primary : colors.border,
                  backgroundColor: month === null && !multiSelect ? colors.primary : colors.surfaceAlt,
                },
              ]}
            >
              {restrictToCurrentMonth ? (
                <Lock size={12} color={colors.textMuted} />
              ) : null}
              <Text
                style={[
                  styles.fullYearText,
                  { color: month === null && !multiSelect ? colors.textInverse : colors.textSecondary },
                ]}
              >
                {tr(language, 'السنة بالكامل', 'Full Year')}
              </Text>
            </Pressable>
          ) : null}
        </View>
      </View>

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.monthsStrip}
      >
        {monthsList.map((name, idx) => {
          const m = idx + 1;
          const active = multiSelect ? selectedMonths.includes(m) : month === m;
          const locked =
            restrictToCurrentMonth && (year !== currentYear || m !== currentMonth);
          return (
            <Pressable
              key={name}
              onPress={() => handleSelect(year, m)}
              style={[
                styles.monthChip,
                {
                  backgroundColor: active ? colors.primary : colors.surfaceAlt,
                  opacity: locked ? 0.55 : 1,
                },
              ]}
            >
              <Text
                style={[
                  styles.monthChipText,
                  {
                    color: active
                      ? colors.textInverse
                      : locked
                        ? colors.textMuted
                        : colors.textSecondary,
                  },
                ]}
              >
                {name}
              </Text>
            </Pressable>
          );
        })}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    borderBottomWidth: 1,
    paddingBottom: SPACING.sm,
  },
  yearRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: SPACING.lg,
    paddingTop: SPACING.sm,
    paddingBottom: SPACING.xs,
  },
  yearControls: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
  },
  navBtn: {
    width: 30,
    height: 30,
    borderRadius: RADIUS.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
  yearLabel: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 6,
  },
  yearText: {
    fontSize: 15,
    fontWeight: '800',
  },
  fullYearBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: RADIUS.full,
    borderWidth: 1,
  },
  fullYearText: {
    fontSize: 12,
    fontWeight: '700',
  },
  monthsStrip: {
    paddingHorizontal: SPACING.lg,
    paddingTop: SPACING.xs,
    gap: 6,
  },
  monthChip: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: RADIUS.full,
  },
  monthChipText: {
    fontSize: 12,
    fontWeight: '700',
  },
});
