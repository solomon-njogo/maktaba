import { Pressable, StyleSheet, Text, View } from 'react-native';

import { CoverStack } from '@/components/ui/cover-stack';
import { BORDER, CARD, INK, MUTED, PAPER } from '@/constants/MaktabaPalette';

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
    gap: 14,
    backgroundColor: CARD,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: BORDER,
    padding: 14,
    marginBottom: 10,
  },
  pressed: {
    opacity: 0.92,
  },
  meta: {
    flex: 1,
    minWidth: 0,
    gap: 4,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  name: {
    flex: 1,
    fontSize: 16,
    fontWeight: '600',
    color: INK,
  },
  countPill: {
    minWidth: 28,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 10,
    backgroundColor: PAPER,
    borderWidth: 1,
    borderColor: BORDER,
    alignItems: 'center',
  },
  countText: {
    fontSize: 12,
    fontWeight: '600',
    color: MUTED,
  },
  preview: {
    fontSize: 13,
    color: MUTED,
    lineHeight: 18,
  },
});
