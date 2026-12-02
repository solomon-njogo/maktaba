import { SymbolView } from 'expo-symbols';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { BORDER, CARD, INK, MUTED } from '@/constants/MaktabaPalette';

type Props = {
  title: string;
  searchOpen: boolean;
  searchQuery: string;
  searchPlaceholder?: string;
  onToggleSearch: () => void;
  onChangeQuery: (value: string) => void;
  onSubmitSearch?: () => void;
};

export function ScreenHeader({
  title,
  searchOpen,
  searchQuery,
  searchPlaceholder = 'Search…',
  onToggleSearch,
  onChangeQuery,
  onSubmitSearch,
}: Props) {
  return (
    <View style={styles.wrap}>
      <View style={styles.row}>
        <Text style={styles.title} numberOfLines={1}>
          {title}
        </Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={searchOpen ? 'Close search' : 'Open search'}
          hitSlop={12}
          onPress={onToggleSearch}
          style={({ pressed }) => [styles.iconBtn, pressed && styles.pressed]}>
          <SymbolView
            name={{
              ios: searchOpen ? 'xmark' : 'magnifyingglass',
              android: searchOpen ? 'close' : 'search',
              web: searchOpen ? 'close' : 'search',
            }}
            tintColor={INK}
            size={22}
          />
        </Pressable>
      </View>

      {searchOpen ? (
        <TextInput
          value={searchQuery}
          onChangeText={onChangeQuery}
          placeholder={searchPlaceholder}
          placeholderTextColor={MUTED}
          autoCapitalize="none"
          autoCorrect={false}
          autoFocus
          clearButtonMode="while-editing"
          returnKeyType="search"
          onSubmitEditing={onSubmitSearch}
          style={styles.search}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    gap: 12,
    marginBottom: 8,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  title: {
    flex: 1,
    fontSize: 34,
    fontWeight: '700',
    color: INK,
    letterSpacing: -0.6,
  },
  iconBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: CARD,
    borderWidth: 1,
    borderColor: BORDER,
  },
  pressed: {
    opacity: 0.85,
  },
  search: {
    backgroundColor: CARD,
    borderWidth: 1,
    borderColor: BORDER,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 16,
    color: INK,
  },
});
