import { SymbolView } from 'expo-symbols';
import { Pressable, StyleSheet } from 'react-native';
import { usePathname, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { theme } from '@/constants/design-system';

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
        tintColor={theme.color.onAccent}
        size={28}
      />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  fab: {
    position: 'absolute',
    right: theme.space.gutter,
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: theme.color.accent,
    alignItems: 'center',
    justifyContent: 'center',
    ...theme.presets.shadow.float,
    shadowOpacity: 0.22,
    shadowRadius: 12,
    elevation: 6,
    zIndex: 20,
  },
  pressed: {
    opacity: 0.9,
    transform: [{ scale: 0.96 }],
  },
});
