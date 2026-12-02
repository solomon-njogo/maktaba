import { useFonts } from 'expo-font';
import { Stack, ThemeProvider, type Theme } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { useEffect } from 'react';
import 'react-native-reanimated';

import Colors from '@/constants/Colors';
import { LibraryProvider } from '@/components/library-provider';

export {
  ErrorBoundary,
} from 'expo-router';

export const unstable_settings = {
  anchor: '(tabs)',
};

const MaktabaTheme: Theme = {
  dark: false,
  colors: {
    primary: Colors.light.tint,
    background: Colors.light.background,
    card: Colors.light.card,
    text: Colors.light.text,
    border: Colors.light.border,
    notification: Colors.light.tint,
  },
  fonts: {
    regular: { fontFamily: 'System', fontWeight: '400' },
    medium: { fontFamily: 'System', fontWeight: '500' },
    bold: { fontFamily: 'System', fontWeight: '600' },
    heavy: { fontFamily: 'System', fontWeight: '700' },
  },
};

SplashScreen.preventAutoHideAsync();

export default function RootLayout() {
  const [loaded, error] = useFonts({
    SpaceMono: require('../assets/fonts/SpaceMono-Regular.ttf'),
  });

  useEffect(() => {
    if (error) throw error;
  }, [error]);

  useEffect(() => {
    if (loaded) {
      SplashScreen.hideAsync();
    }
  }, [loaded]);

  if (!loaded) {
    return null;
  }

  return (
    <ThemeProvider value={MaktabaTheme}>
      <LibraryProvider>
      <Stack
        screenOptions={{
          headerStyle: { backgroundColor: Colors.light.background },
          headerTintColor: Colors.light.text,
          contentStyle: { backgroundColor: Colors.light.background },
        }}>
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen
          name="add"
          options={{
            title: 'Add',
            presentation: 'modal',
            headerShown: true,
          }}
        />
        <Stack.Screen name="reading" options={{ title: 'Reading' }} />
        <Stack.Screen name="tbr" options={{ title: 'TBR' }} />
        <Stack.Screen name="done" options={{ title: 'Done' }} />
        <Stack.Screen name="wishlist" options={{ title: 'Wishlist' }} />
        <Stack.Screen name="to-buy" options={{ title: 'Wishlist' }} />
        <Stack.Screen name="borrowed" options={{ title: 'Borrowed' }} />
        <Stack.Screen name="books/[isbn]" options={{ title: 'Book' }} />
        <Stack.Screen name="pending" options={{ title: 'Pending changes' }} />
        <Stack.Screen name="design-system" options={{ title: 'Design system' }} />
      </Stack>
      </LibraryProvider>
    </ThemeProvider>
  );
}