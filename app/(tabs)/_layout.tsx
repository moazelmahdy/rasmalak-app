import React from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import { Tabs } from 'expo-router';
import {
  BarChart3,
  ClipboardList,
  Package,
  PlusCircle,
  Users,
} from 'lucide-react-native';
import { useApp } from '@/context/AppContext';
import { tr } from '@/utils/i18n';

export default function TabsLayout() {
  const { colors, language } = useApp();

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarHideOnKeyboard: true,
        tabBarActiveTintColor: colors.primary,
        tabBarInactiveTintColor: colors.textMuted,
        tabBarStyle: {
          backgroundColor: colors.tabBarBg,
          borderTopColor: colors.border,
          borderTopWidth: 1,
          height: Platform.OS === 'ios' ? 86 : 66,
          paddingTop: 6,
          paddingBottom: Platform.OS === 'ios' ? 24 : 8,
        },
        tabBarLabelStyle: {
          fontSize: 11,
          fontWeight: '700',
        },
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: tr(language, 'الأرباح', 'Profits'),
          tabBarIcon: ({ color, size }) => <BarChart3 size={size} color={color} />,
        }}
      />
      <Tabs.Screen
        name="orders"
        options={{
          title: tr(language, 'الطلبات', 'Orders'),
          tabBarIcon: ({ color, size }) => <ClipboardList size={size} color={color} />,
        }}
      />
      <Tabs.Screen
        name="create"
        options={{
          title: tr(language, 'جديد', 'New'),
          tabBarIcon: ({ focused }) => (
            <View
              style={[
                styles.createIcon,
                { backgroundColor: focused ? colors.primaryDark : colors.primary },
              ]}
            >
              <PlusCircle size={24} color={colors.textInverse} />
            </View>
          ),
        }}
      />
      <Tabs.Screen
        name="inventory"
        options={{
          title: tr(language, 'المخزون', 'Inventory'),
          tabBarIcon: ({ color, size }) => <Package size={size} color={color} />,
        }}
      />
      <Tabs.Screen
        name="customers"
        options={{
          title: tr(language, 'العملاء', 'Customers'),
          tabBarIcon: ({ color, size }) => <Users size={size} color={color} />,
        }}
      />
    </Tabs>
  );
}

const styles = StyleSheet.create({
  createIcon: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 2,
  },
});
