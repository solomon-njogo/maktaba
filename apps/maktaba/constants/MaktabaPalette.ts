export const PAPER = '#FFFFFF';
export const SURFACE = '#F6F6F6';
export const INK = '#000000';
export const MUTED = '#6E6E6E';
export const SUBTLE = '#999999';
export const CARD = SURFACE;
export const BORDER = '#E5E5E5';
export const HAIRLINE = BORDER;

/** Electric Cobalt — strictly for progress bars, active tab indicators, and primary links/actions. */
export const COBALT = '#0166ED';
export const ACCENT = COBALT;
export const ACCENT_SOFT = '#E8F1FE';
export const ON_ACCENT = '#FFFFFF';

/** Editorial status tokens — crisp, high-contrast, hairline-compatible. */
export type StatusColorTokens = { background: string; foreground: string; border?: string };

export const STATUS_COLORS = {
  TBR: { background: '#F6F6F6', foreground: '#000000', border: '#E5E5E5' },
  Reading: { background: '#E8F1FE', foreground: '#0166ED', border: '#C7DDFC' },
  Done: { background: '#000000', foreground: '#FFFFFF', border: '#000000' },
  DNF: { background: '#F6F6F6', foreground: '#6E6E6E', border: '#E5E5E5' },
  'To-Buy': { background: '#FFFFFF', foreground: '#000000', border: '#E5E5E5' },
  Borrowed: { background: '#0166ED', foreground: '#FFFFFF', border: '#0166ED' },
} as const satisfies Record<string, StatusColorTokens>;
