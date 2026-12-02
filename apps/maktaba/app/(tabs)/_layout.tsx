import { SymbolView } from 'expo-symbols';
import { Tabs } from 'expo-router';
import { View, StyleSheet } from 'react-native';

import { AddFab } from '@/components/ui/add-fab';
import { useClientOnlyValue } from '@/components/useClientOnlyValue';
import Colors from '@/constants/Colors';

export default function TabLayout() {
  return (
    <View style={styles.root}>
      <Tabs
        screenOptions={{
          tabBarActiveTintColor: Colors.light.tint,
          tabBarInactiveTintColor: Colors.light.tabIconDefault,
          tabBarStyle: {
            backgroundColor: Colors.light.card,
            borderTopColor: Colors.light.border,
          },
          headerStyle: {
            backgroundColor: Colors.light.background,
          },
          headerTintColor: Colors.light.text,
          headerShown: useClientOnlyValue(false, true),
        }}>
        <Tabs.Screen
          name="index"
          options={{
            title: 'Home',
            tabBarIcon: ({ color }) => (
              <SymbolView
                name={{
                  ios: 'house.fill',
                  android: 'home',
                  web: 'home',
                }}
                tintColor={color}
                size={26}
              />
            ),
          }}
        />
        <Tabs.Screen
          name="library"
          options={{
            title: 'Library',
            tabBarIcon: ({ color }) => (
              <SymbolView
                name={{
                  ios: 'books.vertical.fill',
                  android: 'menu_book',
                  web: 'menu_book',
                }}
                tintColor={color}
                size={26}
              />
            ),
          }}
        />
        <Tabs.Screen
          name="discovery"
          options={{
            title: 'Discovery',
            tabBarIcon: ({ color }) => (
              <SymbolView
                name={{
                  ios: 'sparkles',
                  android: 'explore',
                  web: 'explore',
                }}
                tintColor={color}
                size={26}
              />
            ),
          }}
        />
        <Tabs.Screen
          name="add"
          options={{
            href: null,
            title: 'Add',
          }}
        />
      </Tabs>
      <AddFab />
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
});
