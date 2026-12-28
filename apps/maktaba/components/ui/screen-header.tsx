import type { ReactNode } from 'react';
import { SymbolView } from 'expo-symbols';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { theme } from '@/constants/design-system';

type Props = {
  title: string;
  searchOpen: boolean;
  searchQuery: string;
  searchPlaceholder?: string;
  onToggleSearch: () => void;
  onChangeQuery: (value: string) => void;
  onSubmitSearch?: () => void;
  /** Optional leading/trailing actions next to search (e.g. checkmark). */
  trailing?: ReactNode;
};

export function ScreenHeader({
  title,
  searchOpen,
  searchQuery,
  searchPlaceholder = 'Search…',
  onToggleSearch,
  onChangeQuery,
  onSubmitSearch,
  trailing,
}: Props) {
  return (
    <View style={styles.wrap}>
      <View style={styles.row}>
        <Text style={styles.title} numberOfLines={1}>
          {title}
        </Text>
        <View style={styles.actions}>
          {trailing}
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={searchOpen ? 'Close search' : 'Open search'}
            hitSlop={12}
            onPress={onToggleSearch}
            style={({ pressed }) => [
              styles.iconBtn,
              pressed && styles.pressed,
            ]}>
            <SymbolView
              name={{
                ios: searchOpen ? 'xmark' : 'magnifyingglass',
                android: searchOpen ? 'close' : 'search',
                web: searchOpen ? 'close' : 'search',
              }}
              tintColor={theme.color.accent}
              size={22}
            />
          </Pressable>
        </View>
      </View>

      {searchOpen ? (
        <TextInput
          value={searchQuery}
          onChangeText={onChangeQuery}
          placeholder={searchPlaceholder}
          placeholderTextColor={theme.color.muted}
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
    gap: theme.space.md,
    marginBottom: theme.space.sm,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: theme.space.md,
  },
  title: {
    flex: 1,
    ...theme.type.largeTitle,
  },
  actions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.space.xs,
  },
  iconBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressed: {
    opacity: 0.7,
  },
  search: {
    ...theme.presets.control.field,
  },
});
