import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { COLORS, RADIUS } from '@/config/theme';

export type BadgeTone = 'neutral' | 'success' | 'warning' | 'danger' | 'info' | 'purple';

const TONE_MAP: Record<BadgeTone, { bg: string; fg: string }> = {
  neutral: { bg: COLORS.surfaceAlt, fg: COLORS.textSecondary },
  success: { bg: COLORS.successBg, fg: COLORS.success },
  warning: { bg: COLORS.warningBg, fg: COLORS.warning },
  danger: { bg: COLORS.dangerBg, fg: COLORS.danger },
  info: { bg: COLORS.infoBg, fg: COLORS.info },
  purple: { bg: COLORS.purpleBg, fg: COLORS.purple },
};

export function StatusBadge({ label, tone = 'neutral' }: { label: string; tone?: BadgeTone }) {
  const palette = TONE_MAP[tone];
  return (
    <View style={[styles.badge, { backgroundColor: palette.bg }]}>
      <Text style={[styles.text, { color: palette.fg }]}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: {
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: RADIUS.full,
    alignSelf: 'flex-start',
  },
  text: {
    fontSize: 11,
    fontWeight: '700',
  },
});
