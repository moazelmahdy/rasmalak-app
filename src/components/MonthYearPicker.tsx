import React from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Calendar, ChevronLeft, ChevronRight, Lock } from 'lucide-react-native';
import { COLORS, RADIUS, SPACING } from '@/config/theme';
import { ARABIC_MONTHS } from '@/utils/format';

interface MonthYearPickerProps {
  year: number;
  month: number | null; // null = Full Year
  onChange: (year: number, month: number | null) => void;
  allowFullYear?: boolean;
  restrictToCurrentMonth?: boolean;
}

export function MonthYearPicker({
  year,
  month,
  onChange,
  allowFullYear = true,
  restrictToCurrentMonth = false,
}: MonthYearPickerProps) {
  const now = new Date();
  const currentYear = now.getFullYear();
  const currentMonth = now.getMonth() + 1;

  const handleSelect = (nextYear: number, nextMonth: number | null) => {
    if (
      restrictToCurrentMonth &&
      (nextYear !== currentYear || nextMonth !== currentMonth)
    ) {
      Alert.alert(
        'ميزة Pro',
        'الباقة المجانية تعرض الشهر الحالي فقط. فعّل باقة Pro لمتابعة كل الشهور ومقارنة السنة بالكامل.'
      );
      return;
    }
    onChange(nextYear, nextMonth);
  };

  return (
    <View style={styles.wrapper}>
      <View style={styles.yearRow}>
        <View style={styles.yearControls}>
          <Pressable
            onPress={() => handleSelect(year - 1, month)}
            style={styles.navBtn}
            accessibilityLabel="السنة السابقة"
          >
            <ChevronRight size={18} color={COLORS.secondary} />
          </Pressable>
          <View style={styles.yearLabel}>
            <Calendar size={15} color={COLORS.primary} />
            <Text style={styles.yearText}>{year}</Text>
          </View>
          <Pressable
            onPress={() => handleSelect(year + 1, month)}
            style={styles.navBtn}
            accessibilityLabel="السنة التالية"
          >
            <ChevronLeft size={18} color={COLORS.secondary} />
          </Pressable>
        </View>

        {allowFullYear ? (
          <Pressable
            onPress={() => handleSelect(year, month === null ? currentMonth : null)}
            style={[styles.fullYearBtn, month === null && styles.fullYearBtnActive]}
          >
            {restrictToCurrentMonth ? (
              <Lock size={12} color={COLORS.textMuted} />
            ) : null}
            <Text
              style={[styles.fullYearText, month === null && styles.fullYearTextActive]}
            >
              السنة بالكامل
            </Text>
          </Pressable>
        ) : null}
      </View>

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.monthsStrip}
      >
        {ARABIC_MONTHS.map((name, idx) => {
          const m = idx + 1;
          const active = month === m;
          const locked =
            restrictToCurrentMonth && (year !== currentYear || m !== currentMonth);
          return (
            <Pressable
              key={name}
              onPress={() => handleSelect(year, m)}
              style={[
                styles.monthChip,
                active && styles.monthChipActive,
                locked && styles.monthChipLocked,
              ]}
            >
              <Text
                style={[
                  styles.monthChipText,
                  active && styles.monthChipTextActive,
                  locked && styles.monthChipTextLocked,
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
    backgroundColor: COLORS.surface,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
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
    backgroundColor: COLORS.surfaceAlt,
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
    color: COLORS.text,
  },
  fullYearBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: RADIUS.full,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.surface,
  },
  fullYearBtnActive: {
    backgroundColor: COLORS.primary,
    borderColor: COLORS.primary,
  },
  fullYearText: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.textSecondary,
  },
  fullYearTextActive: {
    color: COLORS.textInverse,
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
    backgroundColor: COLORS.surfaceAlt,
  },
  monthChipActive: {
    backgroundColor: COLORS.primary,
  },
  monthChipLocked: {
    opacity: 0.55,
  },
  monthChipText: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.textSecondary,
  },
  monthChipTextActive: {
    color: COLORS.textInverse,
  },
  monthChipTextLocked: {
    color: COLORS.textMuted,
  },
});
