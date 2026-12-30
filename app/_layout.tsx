import React, { useEffect } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { COLORS } from '@/config/theme';
import { AppProvider, useApp } from '@/context/AppContext';
import { ensureRTL } from '@/utils/rtl';

ensureRTL();

function RootNavigator() {
  const { ready, error } = useApp();

  useEffect(() => {
    ensureRTL();
  }, []);

  if (error) {
    return (
      <View style={styles.center}>
        <Text style={styles.errorTitle}>تعذر تشغيل التطبيق</Text>
        <Text style={styles.errorDesc}>{error}</Text>
      </View>
    );
  }

  if (!ready) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color={COLORS.primary} />
        <Text style={styles.loadingText}>جاري تجهيز راس مالك...</Text>
      </View>
    );
  }

  return (
    <>
      <StatusBar style="dark" />
      <Stack screenOptions={{ headerShown: false }}>
        <Stack.Screen name="(tabs)" />
        <Stack.Screen
          name="order/[id]"
          options={{
            headerShown: true,
            title: 'تفاصيل ومعاينة الإيصال',
            headerTitleAlign: 'center',
            headerTintColor: COLORS.text,
            headerStyle: { backgroundColor: COLORS.surface },
          }}
        />
        <Stack.Screen
          name="settings"
          options={{
            headerShown: true,
            title: 'إعدادات المتجر والباقة',
            headerTitleAlign: 'center',
            headerTintColor: COLORS.text,
            headerStyle: { backgroundColor: COLORS.surface },
          }}
        />
      </Stack>
    </>
  );
}

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <AppProvider>
        <RootNavigator />
      </AppProvider>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  center: {
    flex: 1,
    backgroundColor: COLORS.bg,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
    gap: 12,
  },
  loadingText: {
    fontSize: 15,
    fontWeight: '700',
    color: COLORS.textSecondary,
  },
  errorTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: COLORS.danger,
  },
  errorDesc: {
    fontSize: 13,
    color: COLORS.textSecondary,
    textAlign: 'center',
  },
});
