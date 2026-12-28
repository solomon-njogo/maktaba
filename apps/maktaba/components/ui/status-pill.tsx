import { Pressable, StyleSheet, Text, type StyleProp, type ViewStyle } from 'react-native';

import { colors, fonts, radius } from '@/constants/theme';

export type StatusPillVariant =
  | 'default'
  | 'active'
  | 'cobalt'
  | 'ink'
  | 'outline';

type Props = {
  label: string;
  variant?: StatusPillVariant;
  onPress?: () => void;
  style?: StyleProp<ViewStyle>;
};

export function StatusPill({
  label,
  variant = 'default',
  onPress,
  style,
}: Props) {
  const isInteractive = Boolean(onPress);
  const pillStyle = [
    styles.base,
    variant === 'default' && styles.default,
    variant === 'active' && styles.active,
    variant === 'cobalt' && styles.cobalt,
    variant === 'ink' && styles.ink,
    variant === 'outline' && styles.outline,
    style,
  ];
  const textStyle = [
    styles.text,
    (variant === 'active' || variant === 'ink' || variant === 'cobalt') &&
      styles.textLight,
  ];

  if (isInteractive) {
    return (
      <Pressable
        accessibilityRole="button"
        onPress={onPress}
        style={({ pressed }) => [pillStyle, pressed && styles.pressed]}>
        <Text style={textStyle}>{label}</Text>
      </Pressable>
    );
  }

  return (
    <Pressable disabled style={pillStyle}>
      <Text style={textStyle}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: radius.xs,
    borderWidth: 1,
    alignSelf: 'flex-start',
  },
  default: {
    backgroundColor: colors.surface,
    borderColor: colors.hairline,
  },
  outline: {
    backgroundColor: colors.background,
    borderColor: colors.hairline,
  },
  active: {
    backgroundColor: colors.ink,
    borderColor: colors.ink,
  },
  ink: {
    backgroundColor: colors.ink,
    borderColor: colors.ink,
  },
  cobalt: {
    backgroundColor: colors.cobalt,
    borderColor: colors.cobalt,
  },
  text: {
    fontFamily: fonts.monoMedium,
    fontSize: 11,
    lineHeight: 14,
    letterSpacing: 0.4,
    color: colors.ink,
  },
  textLight: {
    color: colors.onInk,
  },
  pressed: {
    opacity: 0.75,
  },
});
