import { Platform, StyleSheet, type TextStyle, type ViewStyle } from 'react-native';

/** Status is weight of black, not color. */
export type StatusColorTokens = { background: string; foreground: string };

/**
 * Parent design system for the native app.
 * Screens and components inherit by importing `theme` / `presets` and spreading them.
 * React Native does not cascade styles from a parent view.
 */
export const color = {
  paper: '#FFFFFF',
  ink: '#000000',
  /** systemGray */
  muted: '#8E8E93',
  /** systemGray6 */
  card: '#F2F2F7',
  /** systemGray5 */
  border: '#E5E5EA',
  /** Filled controls are black. */
  accent: '#000000',
  accentSoft: '#F2F2F7',
  onAccent: '#FFFFFF',
  /** systemGray */
  doneForeground: '#636366',
  /** systemGray4 */
  toBuyBackground: '#D1D1D6',
  /** systemGray2 */
  borrowedBackground: '#3A3A3C',
} as const;

const palette = color;

export const STATUS_COLORS = {
  TBR: { background: palette.card, foreground: palette.ink },
  Reading: { background: palette.accent, foreground: palette.onAccent },
  Done: { background: palette.border, foreground: palette.doneForeground },
  'To-Buy': { background: palette.toBuyBackground, foreground: palette.ink },
  Borrowed: { background: palette.borrowedBackground, foreground: palette.onAccent },
} as const satisfies Record<string, StatusColorTokens>;

export const type = {
  largeTitle: {
    fontSize: 34,
    fontWeight: '700',
    letterSpacing: -0.6,
    color: palette.ink,
  } satisfies TextStyle,
  title: {
    fontSize: 22,
    fontWeight: '600',
    letterSpacing: -0.3,
    color: palette.ink,
  } satisfies TextStyle,
  body: {
    fontSize: 17,
    lineHeight: 22,
    color: palette.ink,
  } satisfies TextStyle,
  rowTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: palette.ink,
  } satisfies TextStyle,
  secondary: {
    fontSize: 15,
    lineHeight: 20,
    color: palette.muted,
  } satisfies TextStyle,
  footnote: {
    fontSize: 14,
    color: palette.muted,
  } satisfies TextStyle,
  caption: {
    fontSize: 12,
    fontWeight: '600',
    color: palette.muted,
  } satisfies TextStyle,
  label: {
    fontSize: 13,
    fontWeight: '600',
    color: palette.muted,
  } satisfies TextStyle,
  control: {
    fontSize: 15,
    fontWeight: '600',
  } satisfies TextStyle,
} as const;

export const space = {
  xs: 4,
  sm: 8,
  md: 12,
  row: 14,
  lg: 16,
  gutter: 20,
  section: 28,
} as const;

export const radius = {
  chip: 8,
  control: 12,
  card: 12,
  pill: 999,
} as const;

export const control = {
  minHeight: 44,
} as const;

export const floatShadow: ViewStyle = Platform.select({
  ios: {
    shadowColor: palette.ink,
    shadowOpacity: 0.14,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 6 },
  },
  android: {
    elevation: 8,
  },
  default: {
    shadowColor: palette.ink,
    shadowOpacity: 0.14,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 6 },
  },
})!;

export const softShadow: ViewStyle = Platform.select({
  ios: {
    shadowColor: palette.ink,
    shadowOpacity: 0.06,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
  },
  android: {
    elevation: 2,
  },
  default: {
    shadowColor: palette.ink,
    shadowOpacity: 0.06,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
  },
})!;

export const presets = {
  surface: {
    screen: {
      flex: 1,
      backgroundColor: palette.paper,
    } satisfies ViewStyle,
    card: {
      backgroundColor: palette.card,
      borderRadius: radius.card,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: palette.border,
    } satisfies ViewStyle,
    hairline: {
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: palette.border,
    } satisfies ViewStyle,
  },
  control: {
    base: {
      borderRadius: radius.control,
      paddingVertical: space.md,
      paddingHorizontal: space.lg,
      minHeight: control.minHeight,
      justifyContent: 'center',
      alignItems: 'center',
    } satisfies ViewStyle,
    primary: {
      backgroundColor: palette.accent,
    } satisfies ViewStyle,
    primaryText: {
      ...type.control,
      color: palette.onAccent,
    } satisfies TextStyle,
    secondary: {
      backgroundColor: palette.card,
      borderWidth: 1,
      borderColor: palette.border,
    } satisfies ViewStyle,
    secondaryText: {
      ...type.control,
      color: palette.ink,
    } satisfies TextStyle,
    outline: {
      backgroundColor: 'transparent',
      borderWidth: 1,
      borderColor: palette.border,
    } satisfies ViewStyle,
    outlineText: {
      ...type.control,
      color: palette.ink,
    } satisfies TextStyle,
    field: {
      backgroundColor: palette.card,
      borderWidth: 1,
      borderColor: palette.border,
      borderRadius: radius.control,
      paddingHorizontal: space.row,
      paddingVertical: space.md,
      fontSize: 16,
      color: palette.ink,
    } satisfies TextStyle,
  },
  shadow: {
    float: floatShadow,
    soft: softShadow,
  },
} as const;

export const theme = {
  color: palette,
  type,
  space,
  radius,
  control,
  presets,
  STATUS_COLORS,
} as const;

export default theme;
