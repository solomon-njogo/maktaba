import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { colors } from '@/constants/theme';

type Props = {
  /** Progress value between 0 and 1. */
  progress: number;
  height?: number;
  style?: StyleProp<ViewStyle>;
};

export function ProgressBar({ progress, height = 3, style }: Props) {
  const clamped = Math.max(0, Math.min(1, Number.isFinite(progress) ? progress : 0));
  const pct = `${Math.round(clamped * 100)}%` as `${number}%`;

  return (
    <View
      accessibilityRole="progressbar"
      accessibilityValue={{ min: 0, max: 100, now: Math.round(clamped * 100) }}
      style={[styles.track, { height }, style]}>
      <View style={[styles.fill, { width: pct, height }]} />
    </View>
  );
}

const styles = StyleSheet.create({
  track: {
    width: '100%',
    backgroundColor: colors.hairline,
    overflow: 'hidden',
  },
  fill: {
    backgroundColor: colors.cobalt,
  },
});
