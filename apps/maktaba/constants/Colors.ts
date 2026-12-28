/**
 * Expo template color map — sourced from the parent design system
 * so navigation chrome cannot drift from product tokens.
 */
import { color } from '@/constants/design-system';

const canvas = color.paper;
const card = color.card;
const foreground = color.ink;
const mutedText = color.muted;
const border = color.border;
const tint = color.accent;

export default {
  light: {
    text: foreground,
    mutedText,
    background: canvas,
    card,
    border,
    tint,
    tabIconDefault: mutedText,
    tabIconSelected: tint,
  },
  dark: {
    text: foreground,
    mutedText,
    background: canvas,
    card,
    border,
    tint,
    tabIconDefault: mutedText,
    tabIconSelected: tint,
  },
};
