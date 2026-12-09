// Nibash design tokens — dark theme.
// v3: dark plum base + lavender accent (user-chosen, replacing the original
// PRD §48 black/gold look). Layered surfaces with hairline borders instead of
// heavy shadows, larger radii, and gradient pairs for hero areas. Semantic
// income/expense colours keep their fixed meaning.

export const colors = {
  bg: '#140f1f',
  surface: '#1c1629',
  surface2: '#231c33',
  surface3: '#2c2440',
  text: '#f3effb',
  divider: '#322a47',
  hairline: 'rgba(255,255,255,0.06)',

  accent: '#a78bfa',
  accent100: '#2e2650',
  accent200: '#3f3270',
  accent300: '#c4b5fd',
  accent400: '#a78bfa',
  accent500: '#8b6cf0',
  accent600: '#7c5ce0',
  accent700: '#5b45a8',
  accent800: '#3a2d6b',
  accent900: '#221a3d',

  neutral500: '#857f94',
  neutral600: '#645e73',
  neutral700: '#4a4459',
  neutral800: '#2a2338',

  primary: '#16443c',
  primaryBright: '#1f6b5c',
  teal300: '#6fc3ad',
  pink300: '#f0abfc',
  income: '#4ade80',
  expense: '#f87171',
  warning: '#fbbf24',
  info: '#60a5fa',

  onAccent: '#1a1033',
  onExpense: '#1a0e0c',
} as const;

/** Gradient stops for LinearGradient hero surfaces. */
export const gradients = {
  hero: ['#6d4ae0', '#4c2fa8', '#2a1b5e'] as const,
  accent: ['#c4b5fd', '#a78bfa', '#8b6cf0'] as const,
  surface: ['#221b33', '#1a1428'] as const,
  income: ['rgba(74,222,128,0.18)', 'rgba(74,222,128,0.02)'] as const,
  expense: ['rgba(248,113,113,0.18)', 'rgba(248,113,113,0.02)'] as const,
};

/**
 * Account card faces (Home wallet stack, Accounts screen). Known Bangladeshi
 * mobile wallets get their own brand hue; everything else is keyed by type.
 * `fg` is the solid accent used for icon tiles on dark surfaces.
 */
export const accountBrands = {
  bkash:  { gradient: ['#e2136e', '#a50d52', '#5e0830'] as const, fg: '#f472b6' },
  nagad:  { gradient: ['#f6921e', '#d0541b', '#7a2a10'] as const, fg: '#fb923c' },
  rocket: { gradient: ['#8c3494', '#5e1f66', '#33103a'] as const, fg: '#d58ae0' },
  bank:   { gradient: ['#3b6cf0', '#2346b8', '#152a70'] as const, fg: '#60a5fa' },
  card:   { gradient: ['#475569', '#2b3445', '#161b26'] as const, fg: '#cbd5e1' },
  cash:   { gradient: ['#14a37f', '#0d7259', '#073f32'] as const, fg: '#34d399' },
  wallet: { gradient: ['#c026d3', '#86198f', '#4a0d50'] as const, fg: '#e879f9' },
  other:  { gradient: ['#7c5ce6', '#5236b0', '#2a1b5e'] as const, fg: '#c4b5fd' },
};
export type AccountBrandKey = keyof typeof accountBrands;

/** color-mix(in srgb, var(--color-text) a%, transparent) equivalent */
export function textAlpha(a: number) {
  return `rgba(243, 239, 251, ${a})`;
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
    shadowColor: '#a78bfa',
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
