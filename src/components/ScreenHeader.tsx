import React, { useEffect, useState } from 'react';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { Bell, User } from 'lucide-react-native';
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
  const { settings, colors, isDark, refreshTick, language } = useApp();
  const [dueRemindersCount, setDueRemindersCount] = useState(0);
  const headerSurface = isDark ? '#0D2520' : '#E6F2EE';
  const headerBorderCol = isDark ? '#1A3E36' : '#CDE4DC';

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
          backgroundColor: headerSurface,
          borderBottomColor: headerBorderCol,
        },
      ]}
    >
      <View style={styles.titleBlock}>
        <Text style={[styles.title, { color: isDark ? '#F0FDF4' : '#0E4439' }]}>{title}</Text>
        {subtitle ? (
          <Text style={[styles.subtitle, { color: isDark ? '#A7F3D0' : '#3F6B60' }]} numberOfLines={1}>
            {subtitle}
          </Text>
        ) : null}
      </View>

      <View style={styles.actions}>
        {rightSlot}

        <Pressable
          onPress={() =>
            router.push({ pathname: '/(tabs)/orders', params: { openReminders: '1' } })
          }
          style={[
            styles.iconBtn,
            {
              backgroundColor: isDark ? '#14332C' : '#FFFFFF',
              borderWidth: 1,
              borderColor: isDark ? '#1E4D42' : '#B7DAD0',
            },
          ]}
          accessibilityLabel={tr(language, 'تذكيرات السداد', 'Payment reminders')}
        >
          <Bell size={17} color={isDark ? '#F0FDF4' : '#0E4439'} />
          {dueRemindersCount > 0 ? (
            <View
              style={{
                position: 'absolute',
                top: -3,
                left: -3,
                minWidth: 15,
                height: 15,
                paddingHorizontal: 3,
                borderRadius: 99,
                backgroundColor: colors.danger,
                borderWidth: 1.5,
                borderColor: headerSurface,
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Text style={{ color: '#FFFFFF', fontSize: 9, fontWeight: '900' }}>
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
              backgroundColor: '#0E4439',
              borderWidth: 1.5,
              borderColor: isDark ? '#10B981' : '#0E4439',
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
            <User size={18} color="#FFFFFF" />
          )}
          <View
            style={{
              position: 'absolute',
              top: -1,
              right: -1,
              width: 10,
              height: 10,
              borderRadius: 5,
              backgroundColor: '#10B981',
              borderWidth: 1.5,
              borderColor: headerSurface,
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
    gap: 10,
  },
  titleBlock: {
    flex: 1,
    alignItems: 'flex-start',
  },
  title: {
    fontSize: 21,
    fontWeight: '900',
    textAlign: 'left',
  },
  subtitle: {
    fontSize: 12,
    marginTop: 1,
    textAlign: 'left',
  },
  actions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  iconBtn: {
    width: 36,
    height: 36,
    borderRadius: RADIUS.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
