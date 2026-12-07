/**
 * MOMENTUM Brand Colour System
 * Restrained 60/30/10 visual balance using the 6 reference colours:
 * - Deep Burgundy: #800021 (primary buttons, active navigation, key emphasis)
 * - Wine Rose: #881144 (secondary actions, selected card accents)
 * - Midnight Navy: #243A66 (secondary icons, informational elements, data visuals)
 * - Rose Crimson: #C24366 (progress indicators, charts, important highlights)
 * - Soft Pink: #FF69B4 (sparingly for small decorative accents & notification dots)
 * - Warm Cream: #FFE4D8 (warm supporting surface colour)
 */
export const PALETTE = {
  deepBurgundy: '#800021',
  wineRose: '#881144',
  midnightNavy: '#243A66',
  roseCrimson: '#C24366',
  softPink: '#FF69B4',
  warmCream: '#FFE4D8',

  // Light neutrals (60% canvas + crisp white cards)
  lightBackground: '#FAF7F4',
  whiteCard: '#FFFFFF',
  lightBorder: '#EAE1DC',
  charcoal: '#20211F',
  charcoalSecondary: '#4F4D4A',
  mutedGrey: '#7D7A75',

  // Dark neutrals
  darkBackground: '#14090D',
  darkSurface: '#1F1016',
  darkSurfaceSubtle: '#2C161F',
  darkCreamTint: '#351B25',
  darkBorder: '#462330',
  darkTextPrimary: '#FAF5F2',
  darkTextSecondary: '#D2C2C6',
  darkTextMuted: '#9E8B90',

  // Semantic statuses
  dangerLight: '#B4233C',
  dangerLightBg: '#FCEBEF',
  dangerDark: '#FF6B8A',
  dangerDarkBg: '#3D1322',
  warningLight: '#9A5B1A',
  warningLightBg: '#FDF2E6',
  warningDark: '#E6A76C',
  warningDarkBg: '#332215',
  successLight: '#2E6F56',
  successLightBg: '#EAF4EF',
  successDark: '#63AD8E',
  successDarkBg: '#172E25',
} as const;

export interface ThemeTokens {
  mode: 'light' | 'dark';
  colors: {
    background: string;
    surface: string;
    surfaceCream: string;
    surfaceSubtle: string;
    textPrimary: string;
    textSecondary: string;
    textMuted: string;
    accent: string;
    secondaryAccent: string;
    highlight: string;
    info: string;
    infoSurface: string;
    decorativeDot: string;
    accentSurface: string;
    accentContrast: string;
    border: string;
    danger: string;
    dangerSurface: string;
    warning: string;
    warningSurface: string;
    success: string;
    successSurface: string;
  };
}

export const LIGHT_THEME: ThemeTokens = {
  mode: 'light',
  colors: {
    background: PALETTE.lightBackground,
    surface: PALETTE.whiteCard,
    surfaceCream: PALETTE.warmCream,
    surfaceSubtle: '#F4EDE9',
    textPrimary: PALETTE.charcoal,
    textSecondary: PALETTE.charcoalSecondary,
    textMuted: PALETTE.mutedGrey,
    accent: PALETTE.deepBurgundy,
    secondaryAccent: PALETTE.wineRose,
    highlight: PALETTE.roseCrimson,
    info: PALETTE.midnightNavy,
    infoSurface: '#EAEFF7',
    decorativeDot: PALETTE.softPink,
    accentSurface: PALETTE.warmCream,
    accentContrast: '#FFFFFF',
    border: PALETTE.lightBorder,
    danger: PALETTE.dangerLight,
    dangerSurface: PALETTE.dangerLightBg,
    warning: PALETTE.warningLight,
    warningSurface: PALETTE.warningLightBg,
    success: PALETTE.successLight,
    successSurface: PALETTE.successLightBg,
  },
};

export const DARK_THEME: ThemeTokens = {
  mode: 'dark',
  colors: {
    background: PALETTE.darkBackground,
    surface: PALETTE.darkSurface,
    surfaceCream: PALETTE.darkCreamTint,
    surfaceSubtle: PALETTE.darkSurfaceSubtle,
    textPrimary: PALETTE.darkTextPrimary,
    textSecondary: PALETTE.darkTextSecondary,
    textMuted: PALETTE.darkTextMuted,
    accent: PALETTE.roseCrimson,
    secondaryAccent: PALETTE.wineRose,
    highlight: PALETTE.softPink,
    info: '#7FA1DF',
    infoSurface: '#1D2940',
    decorativeDot: PALETTE.softPink,
    accentSurface: '#3E1726',
    accentContrast: '#FFFFFF',
    border: PALETTE.darkBorder,
    danger: PALETTE.dangerDark,
    dangerSurface: PALETTE.dangerDarkBg,
    warning: PALETTE.warningDark,
    warningSurface: PALETTE.warningDarkBg,
    success: PALETTE.successDark,
    successSurface: PALETTE.successDarkBg,
  },
};

/** Consistent 8-point spacing grid with 4px half-step for tight inline gaps. */
export const SPACING = {
  xs: 4,
  sm: 8,
  md: 16,
  lg: 24,
  xl: 32,
  xxl: 48,
} as const;

/** Card and control corner radii (14-20px for primary cards). */
export const RADII = {
  sm: 8,
  md: 12,
  card: 16,
  cardLarge: 20,
  pill: 999,
} as const;

export const TYPOGRAPHY = {
  fontFamily: {
    heading: 'Manrope_600SemiBold',
    headingBold: 'Manrope_700Bold',
    body: 'Inter_400Regular',
    bodyMedium: 'Inter_500Medium',
    bodySemiBold: 'Inter_600SemiBold',
  },
  size: {
    xs: 12,
    sm: 14,
    md: 16,
    lg: 20,
    xl: 24,
    xxl: 30,
  },
  lineHeight: {
    xs: 16,
    sm: 20,
    md: 24,
    lg: 28,
    xl: 32,
    xxl: 38,
  },
} as const;

/** Subtle motion durations in milliseconds (180-250ms). */
export const MOTION = {
  fast: 180,
  normal: 220,
  gentle: 250,
} as const;
