export type ThemeMode = 'light' | 'dark';

export interface ThemeColors {
  bg: string;
  headerBg: string;
  headerText: string;
  headerMuted: string;
  headerBorder: string;
  headerControlBg: string;

  surface: string;
  surfaceAlt: string;
  border: string;
  borderStrong: string;

  text: string;
  textSecondary: string;
  textMuted: string;
  textInverse: string;

  primary: string;
  primaryDark: string;
  primaryLight: string;
  primarySoft: string;

  secondary: string;
  accent: string;

  heroProfitBg: string;
  heroLossBg: string;
  heroCapitalBg: string;

  success: string;
  successBg: string;
  warning: string;
  warningBg: string;
  danger: string;
  dangerBg: string;
  info: string;
  infoBg: string;
  purple: string;
  purpleBg: string;

  tabBarBg: string;
  shadowColor: string;
}

/**
 * Executive Fintech Light Theme:
 * Cool slate canvas + dark midnight-teal header + crisp elevated cards (not flat stark white).
 */
export const LIGHT_COLORS: ThemeColors = {
  bg: '#EAEFF5',
  headerBg: '#0E222E',
  headerText: '#FFFFFF',
  headerMuted: '#94A3B8',
  headerBorder: '#1B3545',
  headerControlBg: 'rgba(255, 255, 255, 0.12)',

  surface: '#FFFFFF',
  surfaceAlt: '#E2E9F2',
  border: '#D7E0EC',
  borderStrong: '#BDCBDD',

  text: '#0F172A',
  textSecondary: '#334155',
  textMuted: '#64748B',
  textInverse: '#FFFFFF',

  primary: '#0F766E',
  primaryDark: '#115E59',
  primaryLight: '#99F6E4',
  primarySoft: '#E6F7F5',

  secondary: '#0F1E2E',
  accent: '#D97706',

  heroProfitBg: '#0D6B63',
  heroLossBg: '#991B1B',
  heroCapitalBg: '#0F1E2E',

  success: '#15803D',
  successBg: '#DCFCE7',
  warning: '#B45309',
  warningBg: '#FEF3C7',
  danger: '#B91C1C',
  dangerBg: '#FEE2E2',
  info: '#1D4ED8',
  infoBg: '#DBEAFE',
  purple: '#6D28D9',
  purpleBg: '#EDE9FE',

  tabBarBg: '#FFFFFF',
  shadowColor: '#0F172A',
};

/**
 * Executive Midnight Dark Theme (الوضع الليلي):
 * Deep navy canvas + elevated slate surfaces + luminous emerald accents.
 */
export const DARK_COLORS: ThemeColors = {
  bg: '#090F1A',
  headerBg: '#0D1726',
  headerText: '#F8FAFC',
  headerMuted: '#94A3B8',
  headerBorder: '#1D2D44',
  headerControlBg: 'rgba(255, 255, 255, 0.08)',

  surface: '#111C2E',
  surfaceAlt: '#18263D',
  border: '#233450',
  borderStrong: '#334B70',

  text: '#F8FAFC',
  textSecondary: '#CBD5E1',
  textMuted: '#94A3B8',
  textInverse: '#FFFFFF',

  primary: '#14B8A6',
  primaryDark: '#0D9488',
  primaryLight: '#2DD4BF',
  primarySoft: '#0D2F33',

  secondary: '#1E293B',
  accent: '#F59E0B',

  heroProfitBg: '#0C524C',
  heroLossBg: '#7F1D1D',
  heroCapitalBg: '#142238',

  success: '#4ADE80',
  successBg: '#0D3324',
  warning: '#FBBF24',
  warningBg: '#3A2608',
  danger: '#F87171',
  dangerBg: '#3B1218',
  info: '#60A5FA',
  infoBg: '#102647',
  purple: '#C084FC',
  purpleBg: '#281548',

  tabBarBg: '#0D1726',
  shadowColor: '#000000',
};

export function getThemeColors(mode: ThemeMode): ThemeColors {
  return mode === 'dark' ? DARK_COLORS : LIGHT_COLORS;
}

export const COLORS = LIGHT_COLORS;

export const BRAND_COLOR_PRESETS = [
  '#0F766E', // زمردي (الافتراضي)
  '#1E293B', // كحلي رسمي
  '#7C2D12', // بني بوتيك
  '#9D174D', // عنابي فاخر
  '#1D4ED8', // أزرق شركات
  '#4338CA', // نيلي عصري
];

export const SPACING = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  xxl: 24,
} as const;

export const RADIUS = {
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  full: 999,
} as const;

export const CARD_ELEVATION = {
  shadowColor: '#0F172A',
  shadowOffset: { width: 0, height: 2 },
  shadowOpacity: 0.06,
  shadowRadius: 8,
  elevation: 2,
} as const;
