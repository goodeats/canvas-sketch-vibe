/**
 * sRGB of the oklch tokens in `src/styles.css` (`--background`, `--brand`).
 * Manifest `theme_color` and `<meta name="theme-color">` do not accept oklch.
 * Light background oklch(0.985 0.003 80), dark oklch(0.155 0.004 80), brand oklch(0.5 0.13 150).
 */
export const pwaThemeColors = {
  light: '#fbfaf8',
  dark: '#0d0c0a',
  brand: '#137738'
} as const;
