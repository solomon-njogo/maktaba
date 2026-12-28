import { Pressable, StyleSheet, Text, View } from 'react-native';

import { CoverStack } from '@/components/ui/cover-stack';
import { theme } from '@/constants/design-system';

type Props = {
  label: string;
  count: number;
  covers: { uri?: string | null; key?: string }[];
  onPress?: () => void;
};

export function StatusShelfCard({ label, count, covers, onPress }: Props) {
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => [styles.card, pressed && styles.pressed]}>
      <View style={styles.covers}>
        <CoverStack covers={covers} max={3} size="md" />
      </View>
      <Text style={styles.label} numberOfLines={1}>
        {label}
      </Text>
      <Text style={styles.count}>{count}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    width: 132,
    ...theme.presets.surface.card,
    borderRadius: 16,
    borderWidth: 1,
    padding: theme.space.row,
    marginRight: theme.space.md,
    ...theme.presets.shadow.soft,
  },
  pressed: {
    opacity: 0.92,
  },
  covers: {
    minHeight: 66,
    marginBottom: theme.space.md,
    justifyContent: 'center',
  },
  label: {
    fontSize: 15,
    fontWeight: '600',
    color: theme.color.ink,
    marginBottom: 2,
  },
  count: {
    ...theme.type.label,
    fontWeight: '400',
  },
});
