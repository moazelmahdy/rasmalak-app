import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Crown, Settings } from 'lucide-react-native';
import { useRouter } from 'expo-router';
import { COLORS, RADIUS, SPACING } from '@/config/theme';
import { useApp } from '@/context/AppContext';

interface ScreenHeaderProps {
  title: string;
  subtitle?: string;
  rightSlot?: React.ReactNode;
}

export function ScreenHeader({ title, subtitle, rightSlot }: ScreenHeaderProps) {
  const router = useRouter();
  const { subscription } = useApp();

  return (
    <View style={styles.container}>
      <View style={styles.titleBlock}>
        <Text style={styles.title}>{title}</Text>
        {subtitle ? <Text style={styles.subtitle}>{subtitle}</Text> : null}
      </View>

      <View style={styles.actions}>
        {rightSlot}
        {subscription ? (
          <Pressable
            onPress={() => router.push('/settings')}
            style={[
              styles.planPill,
              subscription.isPro ? styles.planPillPro : styles.planPillFree,
            ]}
          >
            <Crown
              size={13}
              color={subscription.isPro ? COLORS.accent : COLORS.textMuted}
            />
            <Text
              style={[
                styles.planText,
                subscription.isPro ? styles.planTextPro : styles.planTextFree,
              ]}
            >
              {subscription.tier === 'pro'
                ? 'Pro'
                : subscription.isTrialActive
                  ? `تجربة ${subscription.trialDaysRemaining}ي`
                  : 'مجاني'}
            </Text>
          </Pressable>
        ) : null}

        <Pressable
          onPress={() => router.push('/settings')}
          style={styles.iconBtn}
          accessibilityLabel="الإعدادات"
        >
          <Settings size={20} color={COLORS.secondary} />
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: SPACING.lg,
    paddingVertical: SPACING.md,
    backgroundColor: COLORS.surface,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  titleBlock: {
    flex: 1,
    alignItems: 'flex-start',
  },
  title: {
    fontSize: 22,
    fontWeight: '800',
    color: COLORS.text,
    textAlign: 'left',
  },
  subtitle: {
    fontSize: 12,
    color: COLORS.textMuted,
    marginTop: 2,
    textAlign: 'left',
  },
  actions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
  },
  planPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: RADIUS.full,
  },
  planPillPro: {
    backgroundColor: COLORS.warningBg,
  },
  planPillFree: {
    backgroundColor: COLORS.surfaceAlt,
  },
  planText: {
    fontSize: 11,
    fontWeight: '700',
  },
  planTextPro: {
    color: COLORS.warning,
  },
  planTextFree: {
    color: COLORS.textSecondary,
  },
  iconBtn: {
    width: 36,
    height: 36,
    borderRadius: RADIUS.full,
    backgroundColor: COLORS.surfaceAlt,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
