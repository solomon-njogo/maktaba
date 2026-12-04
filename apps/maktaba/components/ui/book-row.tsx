import type { ReactNode } from 'react';
import {
  Image,
  Pressable,
  StyleSheet,
  Text,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';

import { BORDER, CARD, INK, MUTED, PAPER } from '@/constants/MaktabaPalette';

type Props = {
  title: string;
  author?: string;
  coverUrl?: string | null;
  onPress?: () => void;
  trailing?: ReactNode;
  subtitle?: string;
  style?: StyleProp<ViewStyle>;
};

export function BookRow({
  title,
  author,
  coverUrl,
  onPress,
  trailing,
  subtitle,
  style,
}: Props) {
  const body = (
    <>
      {coverUrl ? (
        <Image
          source={{ uri: coverUrl }}
          style={styles.cover}
          resizeMode="cover"
        />
      ) : (
        <View style={[styles.cover, styles.coverPlaceholder]}>
          <Text style={styles.coverPlaceholderText}>Book</Text>
        </View>
      )}
      <View style={styles.meta}>
        <Text style={styles.title} numberOfLines={2}>
          {title}
        </Text>
        {author ? (
          <Text style={styles.author} numberOfLines={1}>
            {author}
          </Text>
        ) : null}
        {subtitle ? (
          <Text style={styles.subtitle} numberOfLines={1}>
            {subtitle}
          </Text>
        ) : null}
      </View>
    </>
  );

  if (!onPress) {
    return (
      <View style={[styles.row, style]} accessible={false}>
        <View style={styles.main}>{body}</View>
        {trailing}
      </View>
    );
  }

  return (
    <View style={[styles.row, style]}>
      <Pressable
        accessibilityRole="button"
        onPress={onPress}
        style={({ pressed }) => [styles.main, pressed && styles.pressed]}>
        {body}
      </Pressable>
      {trailing}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: CARD,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: BORDER,
    padding: 12,
    marginBottom: 10,
  },
  main: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    minWidth: 0,
  },
  pressed: {
    opacity: 0.92,
  },
  cover: {
    width: 48,
    height: 72,
    borderRadius: 6,
    backgroundColor: PAPER,
  },
  coverPlaceholder: {
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: BORDER,
  },
  coverPlaceholderText: {
    fontSize: 9,
    fontWeight: '600',
    color: MUTED,
    textTransform: 'uppercase',
  },
  meta: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  title: {
    fontSize: 16,
    fontWeight: '600',
    color: INK,
  },
  author: {
    fontSize: 14,
    color: MUTED,
  },
  subtitle: {
    fontSize: 12,
    color: MUTED,
    marginTop: 2,
  },
});
