import React, { useEffect, useState } from 'react';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { Bell, Crown, User } from 'lucide-react-native';
import { useRouter } from 'expo-router';
import { RADIUS, SPACING } from '@/config/theme';
import { useApp } from '@/context/AppContext';
import { listPaymentReminders } from '@/db/repositories/ordersRepo';
import { tr } from '@/utils/i18n';

interface ScreenHeaderProps {
  title: string;
  subtitle?: string;
  rightSlot?: React.ReactNode;
}

export function ScreenHeader({ title, subtitle, rightSlot }: ScreenHeaderProps) {
  const router = useRouter();
  const { settings, subscription, colors, refreshTick, language } = useApp();
  const [dueRemindersCount, setDueRemindersCount] = useState(0);

  useEffect(() => {
    let active = true;
    listPaymentReminders()
      .then((rows) => {
        if (!active) return;
        const today = new Date().toISOString().slice(0, 10);
        setDueRemindersCount(
          rows.filter((r) => (r.paymentDueDate ?? '').slice(0, 10) <= today).length
        );
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [refreshTick]);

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
                  ? tr(
                      language,
                      `تجربة ${subscription.trialDaysRemaining}ي`,
                      `Trial ${subscription.trialDaysRemaining}d`
                    )
                  : tr(language, 'مجاني', 'Free')}
            </Text>
          </Pressable>
        ) : null}

        <Pressable
          onPress={() =>
            router.push({ pathname: '/(tabs)/orders', params: { openReminders: '1' } })
          }
          style={[styles.iconBtn, { backgroundColor: colors.headerControlBg }]}
          accessibilityLabel={tr(language, 'تذكيرات السداد', 'Payment reminders')}
        >
          <Bell size={17} color={colors.headerText} />
          {dueRemindersCount > 0 ? (
            <View
              style={{
                position: 'absolute',
                top: -4,
                left: -4,
                minWidth: 16,
                height: 16,
                paddingHorizontal: 3,
                borderRadius: 99,
                backgroundColor: colors.danger,
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Text style={{ color: '#FFFFFF', fontSize: 10, fontWeight: '900' }}>
                {dueRemindersCount}
              </Text>
            </View>
          ) : null}
        </Pressable>

        <Pressable
          onPress={() => router.push('/settings')}
          style={[
            styles.iconBtn,
            {
              borderRadius: 99,
              overflow: 'visible',
              backgroundColor: 'rgba(14, 68, 57, 0.14)',
              borderWidth: 1.5,
              borderColor: 'rgba(209, 250, 229, 0.5)',
            },
          ]}
          accessibilityLabel={tr(language, 'حساب المتجر والإعدادات', 'Store account & settings')}
        >
          {settings?.logoUri ? (
            <Image
              source={{ uri: settings.logoUri }}
              style={{ width: 32, height: 32, borderRadius: 16 }}
            />
          ) : (
            <User size={18} color={colors.headerText} />
          )}
          <View
            style={{
              position: 'absolute',
              top: -2,
              right: -2,
              width: 10,
              height: 10,
              borderRadius: 5,
              backgroundColor: '#10B981',
              borderWidth: 1.5,
              borderColor: colors.headerBg,
            }}
          />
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
