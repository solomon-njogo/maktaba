/** Editorial Maktaba palette — white canvas, #000000 ink, #E5E5E5 hairlines, #0166ED cobalt accent. */
const canvas = '#FFFFFF';
const card = '#F6F6F6';
const foreground = '#000000';
const mutedText = '#6E6E6E';
const border = '#E5E5E5';
const tint = '#0166ED';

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
