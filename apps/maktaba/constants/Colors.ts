/** Clean reading UI — white canvas with hot-pink accents. */
const canvas = '#FFFFFF';
const card = '#F7F7F7';
const foreground = '#1A1A1A';
const mutedText = '#8A8A8A';
const border = '#EAEAEA';
const tint = '#FF3B7A';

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
