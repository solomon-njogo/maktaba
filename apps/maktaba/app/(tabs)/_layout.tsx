import type { ComponentProps } from 'react';
import { SymbolView } from 'expo-symbols';
import { Tabs, useRouter } from 'expo-router';
import {
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import { ACCENT, BORDER, CARD } from '@/constants/MaktabaPalette';

type TabBarProps = Parameters<
  NonNullable<ComponentProps<typeof Tabs>['tabBar']>
>[0];

const INACTIVE_ICON = '#8C857E';

function FloatingTabBar({
  state,
  descriptors,
  emitter,
  navigateToTab,
  insets,
}: TabBarProps) {
  const router = useRouter();
  const bottom = Math.max(insets.bottom, 12) + 4;

  return (
    <View style={[styles.dock, { bottom }]} pointerEvents="box-none">
      <View style={styles.pillBar}>
        {state.routes.map((route, index) => {
          const { options } = descriptors[route.key];
          const isFocused = state.index === index;
          const label =
            typeof options.tabBarLabel === 'string'
              ? options.tabBarLabel
              : (options.title ?? route.name);

          const onPress = () => {
            const event = emitter.emit({
              type: 'tabPress',
              target: route.key,
              canPreventDefault: true,
            });

            if (!isFocused && !event.defaultPrevented) {
              navigateToTab(route.key);
            }
          };

          const onLongPress = () => {
            emitter.emit({
              type: 'tabLongPress',
              target: route.key,
            });
          };

          return (
            <Pressable
              key={route.key}
              accessibilityRole="tab"
              accessibilityState={isFocused ? { selected: true } : {}}
              accessibilityLabel={options.tabBarAccessibilityLabel ?? label}
              testID={options.tabBarButtonTestID}
              onPress={onPress}
              onLongPress={onLongPress}
              style={({ pressed }) => [
                styles.tabItem,
                isFocused ? styles.tabItemActive : styles.tabItemInactive,
                pressed && styles.pressed,
              ]}>
              {options.tabBarIcon?.({
                focused: isFocused,
                color: isFocused ? CARD : INACTIVE_ICON,
                size: 20,
              })}
              {isFocused ? (
                <Text style={styles.activeLabel} maxFontSizeMultiplier={1.15}>
                  {label}
                </Text>
              ) : null}
            </Pressable>
          );
        })}
      </View>

      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Add book"
        onPress={() => router.push('/add')}
        style={({ pressed }) => [styles.addButton, pressed && styles.pressed]}>
        <SymbolView
          name={{
            ios: 'plus',
            android: 'add',
            web: 'add',
          }}
          tintColor={CARD}
          size={24}
        />
      </Pressable>
    </View>
  );
}

export default function TabLayout() {
  return (
    <View style={styles.root}>
      <Tabs
        backBehavior="history"
        tabBar={(props) => <FloatingTabBar {...props} />}
        screenOptions={{
          headerShown: false,
        }}>
        <Tabs.Screen
          name="index"
          options={{
            title: 'Home',
            tabBarIcon: ({ color, focused, size }) => (
              <SymbolView
                name={{
                  ios: focused ? 'house.fill' : 'house',
                  android: 'home',
                  web: 'home',
                }}
                tintColor={color}
                size={size}
              />
            ),
          }}
        />
        <Tabs.Screen
          name="library"
          options={{
            title: 'Library',
            tabBarIcon: ({ color, focused, size }) => (
              <SymbolView
                name={{
                  ios: focused ? 'books.vertical.fill' : 'books.vertical',
                  android: 'menu_book',
                  web: 'menu_book',
                }}
                tintColor={color}
                size={size}
              />
            ),
          }}
        />
        <Tabs.Screen
          name="discovery"
          options={{
            title: 'Discovery',
            tabBarIcon: ({ color, size }) => (
              <SymbolView
                name={{
                  ios: 'sparkles',
                  android: 'explore',
                  web: 'explore',
                }}
                tintColor={color}
                size={size}
              />
            ),
          }}
        />
      </Tabs>
    </View>
  );
}

const shadowStyle = Platform.select({
  ios: {
    shadowColor: '#2C2416',
    shadowOpacity: 0.14,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 6 },
  },
  android: {
    elevation: 8,
  },
  default: {
    shadowColor: '#2C2416',
    shadowOpacity: 0.14,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 6 },
  },
});

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  dock: {
    position: 'absolute',
    left: 12,
    right: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  pillBar: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: CARD,
    borderRadius: 999,
    padding: 5,
    gap: 4,
    borderWidth: 1,
    borderColor: BORDER,
    overflow: 'hidden',
    ...shadowStyle,
  },
  tabItem: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 999,
    height: 42,
  },
  tabItemActive: {
    flexGrow: 0,
    flexShrink: 0,
    flexBasis: 'auto',
    backgroundColor: ACCENT,
    paddingHorizontal: 14,
    gap: 6,
  },
  tabItemInactive: {
    flexGrow: 1,
    flexShrink: 1,
    flexBasis: 0,
    minWidth: 0,
    paddingHorizontal: 4,
  },
  activeLabel: {
    color: CARD,
    fontSize: 13,
    fontWeight: '600',
    includeFontPadding: false,
    paddingRight: 2,
  },
  addButton: {
    width: 52,
    height: 52,
    flexShrink: 0,
    borderRadius: 26,
    backgroundColor: ACCENT,
    alignItems: 'center',
    justifyContent: 'center',
    ...shadowStyle,
  },
  pressed: {
    opacity: 0.88,
    transform: [{ scale: 0.97 }],
  },
});
