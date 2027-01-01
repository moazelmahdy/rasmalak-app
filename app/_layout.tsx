import React, { useEffect } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { AppProvider, useApp } from '@/context/AppContext';
import { OnboardingModal } from '@/components/OnboardingModal';
import { ensureRTL } from '@/utils/rtl';

ensureRTL();

function RootNavigator() {
  const { ready, error, colors, isDark } = useApp();

  useEffect(() => {
    ensureRTL();
  }, []);

  if (error) {
    return (
      <View style={[styles.center, { backgroundColor: colors.bg }]}>
        <Text style={[styles.errorTitle, { color: colors.danger }]}>تعذر تشغيل التطبيق</Text>
        <Text style={[styles.errorDesc, { color: colors.textSecondary }]}>{error}</Text>
      </View>
    );
  }

  if (!ready) {
    return (
      <View style={[styles.center, { backgroundColor: colors.headerBg }]}>
        <ActivityIndicator size="large" color={colors.primaryLight} />
        <Text style={[styles.loadingText, { color: colors.headerText }]}>جاري تجهيز راس مالك...</Text>
      </View>
    );
  }

  return (
    <>
      <StatusBar style="light" />
      <Stack
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: colors.bg },
        }}
      >
        <Stack.Screen name="(tabs)" />
        <Stack.Screen
          name="order/[id]"
          options={{
            headerShown: true,
            title: 'تفاصيل ومعاينة الإيصال',
            headerTitleAlign: 'center',
            headerTintColor: colors.headerText,
            headerStyle: { backgroundColor: colors.headerBg },
            headerShadowVisible: false,
          }}
        />
        <Stack.Screen
          name="settings"
          options={{
            headerShown: true,
            title: 'إعدادات المتجر والباقة',
            headerTitleAlign: 'center',
            headerTintColor: colors.headerText,
            headerStyle: { backgroundColor: colors.headerBg },
            headerShadowVisible: false,
          }}
        />
        <Stack.Screen
          name="account"
          options={{
            headerShown: true,
            title: 'حساب التاجر والنسخ الاحتياطي',
            headerTitleAlign: 'center',
            headerTintColor: colors.headerText,
            headerStyle: { backgroundColor: colors.headerBg },
            headerShadowVisible: false,
          }}
        />
      </Stack>
      <OnboardingModal />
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
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
    gap: 12,
  },
  loadingText: {
    fontSize: 15,
    fontWeight: '700',
  },
  errorTitle: {
    fontSize: 18,
    fontWeight: '800',
  },
  errorDesc: {
    fontSize: 13,
    textAlign: 'center',
  },
});
