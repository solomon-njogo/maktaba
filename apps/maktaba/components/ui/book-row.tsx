import type { ReactNode } from 'react';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';

import { theme } from '@/constants/design-system';

type Props = {
  title: string;
  author?: string;
  coverUrl?: string | null;
  onPress?: () => void;
  trailing?: ReactNode;
  subtitle?: string;
};

export function BookRow({
  title,
  author,
  coverUrl,
  onPress,
  trailing,
  subtitle,
}: Props) {
  return (
    <Pressable
      accessibilityRole={onPress ? 'button' : undefined}
      disabled={!onPress}
      onPress={onPress}
      style={({ pressed }) => [
        styles.row,
        pressed && onPress ? styles.pressed : null,
      ]}>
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
        <Text style={styles.title} numberOfLines={1}>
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
      {trailing}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.space.row,
    paddingVertical: theme.space.row,
    ...theme.presets.surface.hairline,
  },
  pressed: {
    opacity: 0.72,
  },
  cover: {
    width: 40,
    height: 40,
    borderRadius: theme.radius.chip,
    backgroundColor: theme.color.paper,
  },
  coverPlaceholder: {
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: theme.color.border,
  },
  coverPlaceholderText: {
    fontSize: 8,
    fontWeight: '600',
    color: theme.color.muted,
    textTransform: 'uppercase',
  },
  meta: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  title: {
    ...theme.type.rowTitle,
  },
  author: {
    ...theme.type.footnote,
  },
  subtitle: {
    ...theme.type.caption,
    marginTop: 2,
  },
});
