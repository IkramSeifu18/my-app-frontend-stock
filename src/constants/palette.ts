import { useThemeContext } from '@/context/theme-context';

export type AppPalette = {
  bg: string;
  card: string;
  border: string;
  text: string;
  label: string;
  muted: string;
  inputBg: string;
  inputBorder: string;
  readOnlyBg: string;
  readOnlyText: string;
  tileBg: string;
  notifDivider: string;
  notifBody: string;
  backdrop: string;
  accent: string;
};

const LIGHT_PALETTE: AppPalette = {
  bg: '#F8FAFC',
  card: '#FFFFFF',
  border: '#E2E8F0',
  text: '#0F172A',
  label: '#334155',
  muted: '#64748B',
  inputBg: '#FFFFFF',
  inputBorder: '#CBD5E1',
  readOnlyBg: '#F8FAFC',
  readOnlyText: '#475569',
  tileBg: '#F1F5F9',
  notifDivider: '#F1F5F9',
  notifBody: '#475569',
  backdrop: 'rgba(15, 23, 42, 0.45)',
  accent: '#2563EB',
};

const DARK_PALETTE: AppPalette = {
  bg: '#020617',
  card: '#0F172A',
  border: '#1E293B',
  text: '#F8FAFC',
  label: '#CBD5E1',
  muted: '#94A3B8',
  inputBg: '#020617',
  inputBorder: '#334155',
  readOnlyBg: '#0B1220',
  readOnlyText: '#94A3B8',
  tileBg: '#1E293B',
  notifDivider: '#1E293B',
  notifBody: '#CBD5E1',
  backdrop: 'rgba(2, 6, 23, 0.72)',
  accent: '#2563EB',
};

export function useAppPalette() {
  const { theme, setTheme, clearThemeOverride, hasOverride } = useThemeContext();
  const isDark = theme === 'dark';

  return {
    theme,
    isDark,
    palette: isDark ? DARK_PALETTE : LIGHT_PALETTE,
    setTheme,
    clearThemeOverride,
    hasOverride,
  };
}