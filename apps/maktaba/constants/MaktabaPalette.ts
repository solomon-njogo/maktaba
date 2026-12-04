export const PAPER = '#FFFFFF';
export const INK = '#1A1A1A';
export const MUTED = '#8A8A8A';
export const CARD = '#F7F7F7';
export const BORDER = '#EAEAEA';
/** Hot pink accent — interactive icons, active chips, CTAs. */
export const ACCENT = '#FF3B7A';
export const ACCENT_SOFT = '#FFE4EE';
export const ON_ACCENT = '#FFFFFF';

/** Soft status chips — light fills with readable foreground. */
export type StatusColorTokens = { background: string; foreground: string };

export const STATUS_COLORS = {
  TBR: { background: '#F0F1F3', foreground: '#4A5560' },
  Reading: { background: ACCENT_SOFT, foreground: '#B3124A' },
  Done: { background: '#E8F5EE', foreground: '#2F6B4F' },
  'To-Buy': { background: '#FFF1E8', foreground: '#9A4E28' },
  Borrowed: { background: '#F3EEE8', foreground: '#6B5344' },
} as const satisfies Record<string, StatusColorTokens>;
