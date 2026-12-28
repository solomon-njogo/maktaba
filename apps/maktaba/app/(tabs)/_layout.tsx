import { Tabs } from 'expo-router';
import { SymbolView } from 'expo-symbols';

import { TabBar } from '@/components/ui/tab-bar';

export default function TabLayout() {
  return (
    <Tabs
      backBehavior="history"
      tabBar={(props) => <TabBar {...props} />}
      screenOptions={{
        headerShown: false,
      }}>
      <Tabs.Screen
        name="index"
        options={{
          title: 'Reading',
          tabBarIcon: ({ color, focused, size }) => (
            <SymbolView
              name={{
                ios: focused ? 'book.fill' : 'book',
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
        name="library"
        options={{
          title: 'Shelf',
          tabBarIcon: ({ color, focused, size }) => (
            <SymbolView
              name={{
                ios: focused ? 'books.vertical.fill' : 'books.vertical',
                android: 'library_books',
                web: 'library_books',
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
          title: 'Discover',
          tabBarIcon: ({ color, focused, size }) => (
            <SymbolView
              name={{
                ios: focused ? 'sparkles' : 'sparkles',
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
  );
}
