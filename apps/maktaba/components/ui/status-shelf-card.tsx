import { Pressable, StyleSheet, Text, View } from 'react-native';

import { CoverStack } from '@/components/ui/cover-stack';
import { BORDER, CARD, INK, MUTED } from '@/constants/MaktabaPalette';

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
    backgroundColor: CARD,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: BORDER,
    padding: 14,
    marginRight: 12,
    shadowColor: '#2C2416',
    shadowOpacity: 0.06,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
    elevation: 2,
  },
  pressed: {
    opacity: 0.92,
  },
  covers: {
    minHeight: 66,
    marginBottom: 12,
    justifyContent: 'center',
  },
  label: {
    fontSize: 15,
    fontWeight: '600',
    color: INK,
    marginBottom: 2,
  },
  count: {
    fontSize: 13,
    color: MUTED,
  },
});
