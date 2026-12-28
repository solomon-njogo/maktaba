import { Pressable, StyleSheet, Text, View } from 'react-native';

import { CoverStack } from '@/components/ui/cover-stack';
import { theme } from '@/constants/design-system';

type Props = {
  name: string;
  count: number;
  covers: { uri?: string | null; key?: string }[];
  titles: string[];
  onPress?: () => void;
};

export function ReadlistRow({ name, count, covers, titles, onPress }: Props) {
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => [styles.row, pressed && styles.pressed]}>
      <CoverStack covers={covers} max={3} size="sm" />
      <View style={styles.meta}>
        <View style={styles.titleRow}>
          <Text style={styles.name} numberOfLines={1}>
            {name}
          </Text>
          <View style={styles.countPill}>
            <Text style={styles.countText}>{count}</Text>
          </View>
        </View>
        {titles.length > 0 ? (
          <Text style={styles.preview} numberOfLines={2}>
            {titles.join(' · ')}
          </Text>
        ) : null}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.space.row,
    ...theme.presets.surface.card,
    borderRadius: 14,
    borderWidth: 1,
    padding: theme.space.row,
    marginBottom: 10,
  },
  pressed: {
    opacity: 0.92,
  },
  meta: {
    flex: 1,
    minWidth: 0,
    gap: theme.space.xs,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.space.sm,
  },
  name: {
    flex: 1,
    ...theme.type.rowTitle,
  },
  countPill: {
    minWidth: 28,
    paddingHorizontal: theme.space.sm,
    paddingVertical: 3,
    borderRadius: 10,
    backgroundColor: theme.color.paper,
    borderWidth: 1,
    borderColor: theme.color.border,
    alignItems: 'center',
  },
  countText: {
    ...theme.type.caption,
  },
  preview: {
    fontSize: 13,
    color: theme.color.muted,
    lineHeight: 18,
  },
});
