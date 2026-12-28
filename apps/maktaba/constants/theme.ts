import { Platform, type TextStyle } from 'react-native';

export const colors = {
  background: '#FFFFFF',
  surface: '#F6F6F6',
  ink: '#000000',
  muted: '#6E6E6E',
  subtle: '#999999',
  hairline: '#E5E5E5',
  cobalt: '#0166ED',
  cobaltSoft: '#E8F1FE',
  onCobalt: '#FFFFFF',
  onInk: '#FFFFFF',
} as const;

export const spacing = {
  xs: 4,
  sm: 8,
  md: 16,
  lg: 24,
  xl: 32,
  xxl: 48,
} as const;

export const radius = {
  none: 0,
  xs: 2,
  sm: 4,
  md: 8,
  full: 9999,
} as const;

export const fonts = {
  serifRegular: 'BodoniModa_400Regular',
  serifSemiBold: 'BodoniModa_600SemiBold',
  serifBold: 'BodoniModa_700Bold',
  sansRegular: 'Inter_400Regular',
  sansMedium: 'Inter_500Medium',
  sansSemiBold: 'Inter_600SemiBold',
  sansBold: 'Inter_700Bold',
  monoRegular: 'JetBrainsMono_400Regular',
  monoMedium: 'JetBrainsMono_500Medium',
  monoSemiBold: 'JetBrainsMono_600SemiBold',
} as const;

const fallbackSerif = Platform.select({
  ios: 'Georgia',
  android: 'serif',
  default: 'Georgia, serif',
});

const fallbackMono = Platform.select({
  ios: 'Menlo',
  android: 'monospace',
  default: 'monospace',
});

export const typography = {
  editorialHero: {
    fontFamily: fonts.serifBold,
    fontSize: 30,
    lineHeight: 36,
    letterSpacing: -0.5,
    color: colors.ink,
  },
  editorialTitle: {
    fontFamily: fonts.serifSemiBold,
    fontSize: 22,
    lineHeight: 28,
    letterSpacing: -0.3,
    color: colors.ink,
  },
  editorialSubhead: {
    fontFamily: fonts.serifRegular,
    fontSize: 17,
    lineHeight: 23,
    color: colors.ink,
  },
  body: {
    fontFamily: fonts.sansRegular,
    fontSize: 15,
    lineHeight: 22,
    color: colors.ink,
  },
  bodyMedium: {
    fontFamily: fonts.sansMedium,
    fontSize: 15,
    lineHeight: 21,
    color: colors.ink,
  },
  bodyStrong: {
    fontFamily: fonts.sansSemiBold,
    fontSize: 15,
    lineHeight: 21,
    color: colors.ink,
  },
  caption: {
    fontFamily: fonts.sansRegular,
    fontSize: 13,
    lineHeight: 18,
    color: colors.muted,
  },
  mono: {
    fontFamily: fonts.monoRegular,
    fontSize: 12,
    lineHeight: 16,
    color: colors.muted,
  },
  monoStrong: {
    fontFamily: fonts.monoSemiBold,
    fontSize: 12,
    lineHeight: 16,
    color: colors.ink,
  },
  monoMicro: {
    fontFamily: fonts.monoMedium,
    fontSize: 10,
    lineHeight: 14,
    letterSpacing: 0.8,
    textTransform: 'uppercase',
    color: colors.muted,
  },
  fallbackSerif,
  fallbackMono,
} as const satisfies Record<string, TextStyle | string | undefined>;

export const brandAssets = {
  archEmblem: require('../assets/images/maktaba-arch.png'),
  wordmark: require('../assets/images/maktaba-wordmark.png'),
} as const;
