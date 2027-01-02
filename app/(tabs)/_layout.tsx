import React, { useState } from 'react';
import {
  type LayoutChangeEvent,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Tabs } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';
import {
  BarChart3,
  ClipboardList,
  Package,
  Plus,
  Users,
} from 'lucide-react-native';
import { useApp } from '@/context/AppContext';
import { tr } from '@/utils/i18n';

interface FloatingTabBarProps {
  state: {
    index: number;
    routes: Array<{ key: string; name: string }>;
  };
  descriptors: Record<
    string,
    { options: { title?: string; tabBarAccessibilityLabel?: string } }
  >;
  emitter: {
    emit: (options: {
      type: 'tabPress';
      target: string;
      canPreventDefault: true;
    }) => { defaultPrevented: boolean };
  };
  navigateToTab: (routeKey: string) => void;
  insets: { bottom: number };
}

const BAR_HEIGHT = 64;
const CORNER_R = 26;
const FAB_SIZE = 56;
const NOTCH_HALF = 40;
const NOTCH_DEPTH = 30;

function buildNotchedPillPath(width: number, height: number): string {
  const cx = width / 2;
  const r = Math.min(CORNER_R, height / 2);
  const startNotch = cx - NOTCH_HALF;
  const endNotch = cx + NOTCH_HALF;

  return [
    `M ${r},0`,
    `L ${startNotch - 14},0`,
    `C ${startNotch - 2},0 ${startNotch + 2},4 ${startNotch + 8},14`,
    `C ${cx - 22},${NOTCH_DEPTH + 4} ${cx + 22},${NOTCH_DEPTH + 4} ${endNotch - 8},14`,
    `C ${endNotch - 2},4 ${endNotch + 2},0 ${endNotch + 14},0`,
    `L ${width - r},0`,
    `A ${r},${r} 0 0 1 ${width},${r}`,
    `L ${width},${height - r}`,
    `A ${r},${r} 0 0 1 ${width - r},${height}`,
    `L ${r},${height}`,
    `A ${r},${r} 0 0 1 0,${height - r}`,
    `L 0,${r}`,
    `A ${r},${r} 0 0 1 ${r},0`,
    'Z',
  ].join(' ');
}

function FloatingNotchedTabBar({
  state,
  descriptors,
  emitter,
  navigateToTab,
  insets,
}: FloatingTabBarProps) {
  const { colors, themeMode } = useApp();
  const [barWidth, setBarWidth] = useState(0);

  const bottomOffset = Math.max(insets.bottom, Platform.OS === 'ios' ? 14 : 10);
  const pillBg = themeMode === 'dark' ? '#132033' : '#FFFFFF';
  const strokeCol = themeMode === 'dark' ? 'rgba(255,255,255,0.09)' : '#E8ECEF';

  const onLayout = (e: LayoutChangeEvent) => {
    const w = e.nativeEvent.layout.width;
    if (w > 0 && w !== barWidth) setBarWidth(w);
  };

  const renderIcon = (name: string, color: string) => {
    switch (name) {
      case 'index':
        return <BarChart3 size={22} color={color} strokeWidth={2.2} />;
      case 'orders':
        return <ClipboardList size={22} color={color} strokeWidth={2} />;
      case 'inventory':
        return <Package size={22} color={color} strokeWidth={2} />;
      case 'customers':
        return <Users size={22} color={color} strokeWidth={2} />;
      default:
        return null;
    }
  };

  return (
    <View
      pointerEvents="box-none"
      style={[styles.outerWrap, { bottom: bottomOffset }]}
    >
      <View style={styles.pillWrap} onLayout={onLayout}>
        {barWidth > 0 ? (
          <Svg
            width={barWidth}
            height={BAR_HEIGHT}
            style={styles.svgBg}
            pointerEvents="none"
          >
            <Path
              d={buildNotchedPillPath(barWidth, BAR_HEIGHT)}
              fill={pillBg}
              stroke={strokeCol}
              strokeWidth={1.2}
            />
          </Svg>
        ) : null}

        <View style={styles.itemsRow}>
          {state.routes.map((route, index) => {
            const focused = state.index === index;
            const { options } = descriptors[route.key];
            const isCenter = route.name === 'create';

            const onPress = () => {
              const event = emitter.emit({
                type: 'tabPress',
                target: route.key,
                canPreventDefault: true,
              });
              if (!focused && !event.defaultPrevented) {
                navigateToTab(route.key);
              }
            };

            if (isCenter) {
              return (
                <View key={route.key} style={styles.centerSlot}>
                  <Pressable
                    onPress={onPress}
                    accessibilityRole="button"
                    accessibilityLabel={options.tabBarAccessibilityLabel ?? 'New'}
                    style={({ pressed }) => [
                      styles.fabBtn,
                      {
                        backgroundColor: focused || pressed ? '#0B352D' : '#0E4439',
                        borderColor: pillBg,
                      },
                    ]}
                  >
                    <Plus size={27} color="#FFFFFF" strokeWidth={2.5} />
                  </Pressable>
                </View>
              );
            }

            const tint = focused
              ? themeMode === 'dark'
                ? '#5EEAD4'
                : '#0E4439'
              : colors.textMuted;

            const label =
              typeof options.title === 'string' ? options.title : route.name;

            return (
              <Pressable
                key={route.key}
                onPress={onPress}
                accessibilityRole="button"
                accessibilityState={focused ? { selected: true } : {}}
                style={styles.tabItem}
              >
                {renderIcon(route.name, tint)}
                <Text
                  style={[
                    styles.tabLabel,
                    { color: tint, fontWeight: focused ? '800' : '600' },
                  ]}
                  numberOfLines={1}
                >
                  {label}
                </Text>
                {focused ? (
                  <View
                    style={[
                      styles.activeDot,
                      {
                        backgroundColor: themeMode === 'dark' ? '#5EEAD4' : '#0E4439',
                        borderColor: pillBg,
                      },
                    ]}
                  />
                ) : null}
              </Pressable>
            );
          })}
        </View>
      </View>
    </View>
  );
}

export default function TabsLayout() {
  const { language } = useApp();

  return (
    <Tabs
      tabBar={(props) => <FloatingNotchedTabBar {...props} />}
      screenOptions={{
        headerShown: false,
        tabBarHideOnKeyboard: true,
      }}
    >
      <Tabs.Screen
        name="index"
        options={{ title: tr(language, 'الأرباح', 'Profits') }}
      />
      <Tabs.Screen
        name="orders"
        options={{ title: tr(language, 'الطلبات', 'Orders') }}
      />
      <Tabs.Screen
        name="create"
        options={{ title: tr(language, 'جديد', 'New') }}
      />
      <Tabs.Screen
        name="inventory"
        options={{ title: tr(language, 'المخزون', 'Inventory') }}
      />
      <Tabs.Screen
        name="customers"
        options={{ title: tr(language, 'العملاء', 'Customers') }}
      />
    </Tabs>
  );
}

const styles = StyleSheet.create({
  outerWrap: {
    position: 'absolute',
    left: 14,
    right: 14,
    alignItems: 'center',
  },
  pillWrap: {
    width: '100%',
    height: BAR_HEIGHT,
    shadowColor: '#0F172A',
    shadowOpacity: 0.08,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 6 },
    elevation: 8,
  },
  svgBg: {
    position: 'absolute',
    top: 0,
    left: 0,
  },
  itemsRow: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 6,
  },
  tabItem: {
    flex: 1,
    height: '100%',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
    position: 'relative',
  },
  tabLabel: {
    fontSize: 11,
  },
  activeDot: {
    position: 'absolute',
    bottom: -5,
    width: 10,
    height: 10,
    borderRadius: 5,
    borderWidth: 2,
  },
  centerSlot: {
    width: 78,
    alignItems: 'center',
    justifyContent: 'center',
  },
  fabBtn: {
    width: FAB_SIZE,
    height: FAB_SIZE,
    borderRadius: FAB_SIZE / 2,
    marginTop: -42,
    borderWidth: 4,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#0E4439',
    shadowOpacity: 0.28,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 5 },
    elevation: 10,
  },
});
