export const PAPER = '#F7F3EB';
export const INK = '#2C2416';
export const MUTED = '#6B5E4A';
export const CARD = '#FFFDF8';
export const BORDER = '#E5DDD0';
export const ACCENT = '#3D3834';

/** Warm light status chips — aligned with the PWA, no purple accents. */
export type StatusColorTokens = { background: string; foreground: string };

export const STATUS_COLORS = {
  TBR: { background: '#E6E9ED', foreground: '#3D4A58' },
  Reading: { background: '#EDE8DC', foreground: '#5C4F3A' },
  Done: { background: '#E5EDE8', foreground: '#3A5345' },
  'To-Buy': { background: '#EDE6DC', foreground: '#5C4A3A' },
  Borrowed: { background: '#EDE4DC', foreground: '#5C4838' },
} as const satisfies Record<string, StatusColorTokens>;