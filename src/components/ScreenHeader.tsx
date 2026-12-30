import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Crown, Moon, Settings, Sun } from 'lucide-react-native';
import { useRouter } from 'expo-router';
import { RADIUS, SPACING } from '@/config/theme';
import { useApp } from '@/context/AppContext';

interface ScreenHeaderProps {
  title: string;
  subtitle?: string;
  rightSlot?: React.ReactNode;
}

export function ScreenHeader({ title, subtitle, rightSlot }: ScreenHeaderProps) {
  const router = useRouter();
  const { subscription, colors, isDark, toggleTheme } = useApp();

  return (
    <View
      style={[
        styles.container,
        {
          backgroundColor: colors.headerBg,
          borderBottomColor: colors.headerBorder,
        },
      ]}
    >
      <View style={styles.titleBlock}>
        <Text style={[styles.title, { color: colors.headerText }]}>{title}</Text>
        {subtitle ? (
          <Text style={[styles.subtitle, { color: colors.headerMuted }]} numberOfLines={1}>
            {subtitle}
          </Text>
        ) : null}
      </View>

      <View style={styles.actions}>
        {rightSlot}
        {subscription ? (
          <Pressable
            onPress={() => router.push('/settings')}
            style={[
              styles.planPill,
              {
                backgroundColor: subscription.isPro
                  ? 'rgba(245, 158, 11, 0.2)'
                  : colors.headerControlBg,
                borderColor: subscription.isPro
                  ? 'rgba(251, 191, 36, 0.4)'
                  : 'rgba(255,255,255,0.14)',
              },
            ]}
          >
            <Crown
              size={12}
              color={subscription.isPro ? '#FBBF24' : colors.headerMuted}
            />
            <Text
              style={[
                styles.planText,
                { color: subscription.isPro ? '#FDE68A' : colors.headerText },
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
          onPress={() => void toggleTheme()}
          style={[styles.iconBtn, { backgroundColor: colors.headerControlBg }]}
          accessibilityLabel={isDark ? 'تفعيل الوضع النهاري' : 'تفعيل الوضع الليلي'}
        >
          {isDark ? (
            <Sun size={18} color="#FDE68A" />
          ) : (
            <Moon size={17} color={colors.headerText} />
          )}
        </Pressable>

        <Pressable
          onPress={() => router.push('/settings')}
          style={[styles.iconBtn, { backgroundColor: colors.headerControlBg }]}
          accessibilityLabel="الإعدادات"
        >
          <Settings size={18} color={colors.headerText} />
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
    borderBottomWidth: 1,
    gap: 8,
  },
  titleBlock: {
    flex: 1,
    alignItems: 'flex-start',
  },
  title: {
    fontSize: 20,
    fontWeight: '800',
    textAlign: 'left',
  },
  subtitle: {
    fontSize: 12,
    marginTop: 2,
    textAlign: 'left',
  },
  actions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  planPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: RADIUS.full,
    borderWidth: 1,
  },
  planText: {
    fontSize: 11,
    fontWeight: '700',
  },
  iconBtn: {
    width: 34,
    height: 34,
    borderRadius: RADIUS.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
