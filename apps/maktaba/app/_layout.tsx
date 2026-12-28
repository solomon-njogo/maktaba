import { useEffect } from 'react';
import {
  BodoniModa_400Regular,
  BodoniModa_600SemiBold,
  BodoniModa_700Bold,
} from '@expo-google-fonts/bodoni-moda';
import {
  Inter_400Regular,
  Inter_500Medium,
  Inter_600SemiBold,
  Inter_700Bold,
} from '@expo-google-fonts/inter';
import {
  JetBrainsMono_400Regular,
  JetBrainsMono_500Medium,
  JetBrainsMono_600SemiBold,
} from '@expo-google-fonts/jetbrains-mono';
import { useFonts } from 'expo-font';
import { Stack, ThemeProvider, type Theme } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import 'react-native-reanimated';

import { LibraryProvider } from '@/components/library-provider';
import Colors from '@/constants/Colors';

export { ErrorBoundary } from 'expo-router';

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
    regular: { fontFamily: 'Inter_400Regular', fontWeight: '400' },
    medium: { fontFamily: 'Inter_500Medium', fontWeight: '500' },
    bold: { fontFamily: 'Inter_600SemiBold', fontWeight: '600' },
    heavy: { fontFamily: 'Inter_700Bold', fontWeight: '700' },
  },
};

export default function RootLayout() {
  const [, error] = useFonts({
    BodoniModa_400Regular,
    BodoniModa_600SemiBold,
    BodoniModa_700Bold,
    Inter_400Regular,
    Inter_500Medium,
    Inter_600SemiBold,
    Inter_700Bold,
    JetBrainsMono_400Regular,
    JetBrainsMono_500Medium,
    JetBrainsMono_600SemiBold,
    SpaceMono: require('../assets/fonts/SpaceMono-Regular.ttf'),
  });

  useEffect(() => {
    if (error) {
      console.warn('Editorial fonts failed to load. Continuing with system fonts.', error);
    }
  }, [error]);

  useEffect(() => {
    SplashScreen.hide();
  }, []);

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <ThemeProvider value={MaktabaTheme}>
        <LibraryProvider>
          <Stack
            screenOptions={{
              headerStyle: { backgroundColor: Colors.light.background },
              headerTintColor: Colors.light.text,
              contentStyle: { backgroundColor: Colors.light.background },
              headerShadowVisible: false,
              gestureEnabled: true,
              fullScreenGestureEnabled: true,
            }}>
            <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
            <Stack.Screen
              name="add"
              options={{
                title: 'Add Book',
                presentation: 'modal',
                headerShown: false,
              }}
            />
            <Stack.Screen
              name="add-note"
              options={{
                title: 'Add Note',
                presentation: 'modal',
                headerShown: false,
              }}
            />
            <Stack.Screen name="reading" options={{ title: 'Reading' }} />
            <Stack.Screen name="tbr" options={{ title: 'Unread' }} />
            <Stack.Screen name="done" options={{ title: 'Finished' }} />
            <Stack.Screen name="wishlist" options={{ title: 'Wishlist' }} />
            <Stack.Screen name="to-buy" options={{ title: 'Wishlist' }} />
            <Stack.Screen
              name="borrowed"
              options={{ title: 'Lent Out', headerShown: false }}
            />
            <Stack.Screen
              name="lent"
              options={{ title: 'Lent Out', headerShown: false }}
            />
            <Stack.Screen
              name="stats"
              options={{ title: 'Reading Stats', headerShown: false }}
            />
            <Stack.Screen
              name="books/[isbn]"
              options={{
                title: '',
                headerShown: false,
                presentation: 'formSheet',
                sheetAllowedDetents: [0.65, 1],
                sheetGrabberVisible: true,
                sheetCornerRadius: 20,
                contentStyle: { backgroundColor: Colors.light.background },
              }}
            />
            <Stack.Screen name="pending" options={{ title: 'Pending changes' }} />
            <Stack.Screen name="design-system" options={{ title: 'Design system' }} />
          </Stack>
        </LibraryProvider>
      </ThemeProvider>
    </GestureHandlerRootView>
  );
}
