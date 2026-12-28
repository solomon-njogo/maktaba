import { useState } from 'react';
import {
  Image,
  StyleSheet,
  Text,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';

import { colors, fonts } from '@/constants/theme';

type Props = {
  uri?: string;
  title: string;
  author?: string;
  width: number;
  height?: number;
  style?: StyleProp<ViewStyle>;
};

export function BookCover({
  uri,
  title,
  author,
  width,
  height,
  style,
}: Props) {
  const [failed, setFailed] = useState(false);
  const resolvedHeight = height ?? Math.round(width * 1.5);
  const showImage = Boolean(uri && !failed);
  const compact = width < 72;

  return (
    <View
      style={[
        styles.frame,
        { width, height: resolvedHeight },
        style,
      ]}>
      {showImage ? (
        <Image
          source={{ uri }}
          style={styles.image}
          resizeMode="cover"
          onError={() => setFailed(true)}
        />
      ) : (
        <View style={[styles.fallback, compact && styles.fallbackCompact]}>
          <Text
            style={[styles.fallbackTitle, compact && styles.fallbackTitleCompact]}
            numberOfLines={compact ? 3 : 4}>
            {title}
          </Text>
          {!compact && author ? (
            <Text style={styles.fallbackAuthor} numberOfLines={2}>
              {author}
            </Text>
          ) : null}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  frame: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.hairline,
    overflow: 'hidden',
  },
  image: {
    width: '100%',
    height: '100%',
  },
  fallback: {
    flex: 1,
    padding: 10,
    justifyContent: 'space-between',
    backgroundColor: colors.surface,
  },
  fallbackCompact: {
    padding: 5,
  },
  fallbackTitle: {
    fontFamily: fonts.serifSemiBold,
    fontSize: 13,
    lineHeight: 17,
    color: colors.ink,
  },
  fallbackTitleCompact: {
    fontSize: 10,
    lineHeight: 13,
  },
  fallbackAuthor: {
    fontFamily: fonts.monoRegular,
    fontSize: 10,
    lineHeight: 13,
    color: colors.muted,
    textTransform: 'uppercase',
  },
});
