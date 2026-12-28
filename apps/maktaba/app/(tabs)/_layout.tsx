import type { ComponentProps } from 'react';
import { SymbolView } from 'expo-symbols';
import { Tabs, useRouter } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { theme } from '@/constants/design-system';

type TabBarProps = Parameters<
  NonNullable<ComponentProps<typeof Tabs>['tabBar']>
>[0];

const INACTIVE_ICON = theme.color.muted;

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
          tintColor={theme.color.onAccent}
          size={28}
        />
      </Pressable>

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
                color: isFocused ? theme.color.onAccent : INACTIVE_ICON,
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

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  dock: {
    position: 'absolute',
    left: theme.space.md,
    right: theme.space.md,
    alignItems: 'flex-end',
    gap: theme.space.md,
  },
  pillBar: {
    alignSelf: 'stretch',
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: theme.color.card,
    borderRadius: theme.radius.pill,
    padding: 5,
    gap: theme.space.xs,
    borderWidth: 1,
    borderColor: theme.color.border,
    overflow: 'hidden',
    ...theme.presets.shadow.float,
  },
  tabItem: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: theme.radius.pill,
    height: 42,
  },
  tabItemActive: {
    flexGrow: 0,
    flexShrink: 0,
    flexBasis: 'auto',
    backgroundColor: theme.color.accent,
    paddingHorizontal: theme.space.row,
    gap: 6,
  },
  tabItemInactive: {
    flexGrow: 1,
    flexShrink: 1,
    flexBasis: 0,
    minWidth: 0,
    paddingHorizontal: theme.space.xs,
  },
  activeLabel: {
    color: theme.color.onAccent,
    fontSize: 13,
    fontWeight: '600',
    includeFontPadding: false,
    paddingRight: 2,
  },
  addButton: {
    width: 56,
    height: 56,
    marginRight: theme.space.xs,
    borderRadius: 28,
    backgroundColor: theme.color.accent,
    alignItems: 'center',
    justifyContent: 'center',
    ...theme.presets.shadow.float,
  },
  pressed: {
    opacity: 0.88,
    transform: [{ scale: 0.97 }],
  },
});
