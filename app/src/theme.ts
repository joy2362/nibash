// Nibash design tokens — dark theme (PRD Section 48b/48c).
// v2 refresh: a deeper, slightly teal-tinted base so the brand teal reads as
// part of the surface, layered "elevated" surfaces with hairline borders
// instead of heavy shadows, larger radii, and gradient pairs for hero areas.

export const colors = {
  bg: '#0c0f0e',
  surface: '#161a19',
  surface2: '#1d2221',
  surface3: '#252b29',
  text: '#f2efe9',
  divider: '#2a302e',
  hairline: 'rgba(255,255,255,0.06)',

  accent: '#e0ad4c',
  accent100: '#4a3c22',
  accent200: '#6b551f',
  accent300: '#ecc477',
  accent400: '#e0ad4c',
  accent500: '#c9963d',
  accent600: '#a97a30',
  accent700: '#8a6327',
  accent800: '#4a3c1e',
  accent900: '#2c2513',

  neutral500: '#7d817e',
  neutral600: '#5d625f',
  neutral700: '#434846',
  neutral800: '#262b29',

  primary: '#16443c',
  primaryBright: '#1f6b5c',
  teal300: '#6fc3ad',
  income: '#5fc27a',
  expense: '#ef6f62',
  warning: '#e0ad4c',
  info: '#74a0d8',

  onAccent: '#1a1608',
  onExpense: '#1a0e0c',
} as const;

/** Gradient stops for LinearGradient hero surfaces. */
export const gradients = {
  hero: ['#1f5c50', '#16443c', '#0f2f2a'] as const,
  gold: ['#f0c26a', '#d9a441', '#b8862f'] as const,
  surface: ['#1b201f', '#141817'] as const,
  income: ['rgba(95,194,122,0.18)', 'rgba(95,194,122,0.02)'] as const,
  expense: ['rgba(239,111,98,0.18)', 'rgba(239,111,98,0.02)'] as const,
};

/** color-mix(in srgb, var(--color-text) a%, transparent) equivalent */
export function textAlpha(a: number) {
  return `rgba(242, 239, 233, ${a})`;
}

export function blackAlpha(a: number) {
  return `rgba(0, 0, 0, ${a})`;
}

/** Translucent tint of any #rrggbb colour — used for soft icon tiles/chips. */
export function tint(hex: string, a: number) {
  const h = hex.replace('#', '');
  if (h.length !== 6) return hex;
  const r = parseInt(h.slice(0, 2), 16);
  const g = parseInt(h.slice(2, 4), 16);
  const b = parseInt(h.slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${a})`;
}

export const radius = {
  sm: 10,
  md: 16,
  lg: 24,
  xl: 28,
  pill: 999,
};

export const spacing = {
  1: 4,
  2: 8,
  3: 12,
  4: 16,
  6: 24,
  8: 32,
};

export const shadow = {
  sm: {
    shadowColor: '#000',
    shadowOpacity: 0.25,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 2 },
    elevation: 2,
  },
  md: {
    shadowColor: '#000',
    shadowOpacity: 0.45,
    shadowRadius: 24,
    shadowOffset: { width: 0, height: 10 },
    elevation: 8,
  },
  lg: {
    shadowColor: '#000',
    shadowOpacity: 0.55,
    shadowRadius: 40,
    shadowOffset: { width: 0, height: 16 },
    elevation: 16,
  },
  glow: {
    shadowColor: '#e0ad4c',
    shadowOpacity: 0.45,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 6 },
    elevation: 10,
  },
} as const;

export const fonts = {
  heading: 'Inter_500Medium',
  headingSemibold: 'Inter_600SemiBold',
  headingBold: 'Inter_700Bold',
  body: 'Inter_400Regular',
  bodyMedium: 'Inter_500Medium',
};
