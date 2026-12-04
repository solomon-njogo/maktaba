import { SymbolView } from 'expo-symbols';
import { Pressable, StyleSheet } from 'react-native';
import { usePathname, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ACCENT, ON_ACCENT } from '@/constants/MaktabaPalette';

const TAB_BAR_HEIGHT = 52;

type Props = {
  /** Extra offset above the tab bar (default accounts for standard tab height). */
  bottomOffset?: number;
};

export function AddFab({ bottomOffset }: Props) {
  const router = useRouter();
  const pathname = usePathname();
  const insets = useSafeAreaInsets();
  const bottom = bottomOffset ?? insets.bottom + TAB_BAR_HEIGHT + 12;

  if (pathname === '/add' || pathname.startsWith('/add/')) {
    return null;
  }

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Add book"
      onPress={() => router.push('/add')}
      style={({ pressed }) => [
        styles.fab,
        { bottom },
        pressed && styles.pressed,
      ]}>
      <SymbolView
        name={{
          ios: 'plus',
          android: 'add',
          web: 'add',
        }}
        tintColor={ON_ACCENT}
        size={28}
      />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  fab: {
    position: 'absolute',
    right: 20,
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: ACCENT,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#2C2416',
    shadowOpacity: 0.22,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 6 },
    elevation: 6,
    zIndex: 20,
  },
  pressed: {
    opacity: 0.9,
    transform: [{ scale: 0.96 }],
  },
});
