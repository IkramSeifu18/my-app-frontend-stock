import { Colors } from '@/constants/theme';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {
    createContext,
    useCallback,
    useContext,
    useEffect,
    useMemo,
    useState,
    type ReactNode,
} from 'react';
import { useColorScheme as useRNColorScheme } from 'react-native';

export type ThemeChoice = 'light' | 'dark';
export const THEME_STORAGE_KEY = 'app_theme_preference';

export type ThemeColors = {
  [K in keyof (typeof Colors)['light']]: string;
};

type ThemeContextValue = {
  theme: ThemeChoice;
  colors: ThemeColors;
  hasOverride: boolean;
  setTheme: (next: ThemeChoice) => Promise<void>;
  clearThemeOverride: () => Promise<void>;
};

const ThemeContext = createContext<ThemeContextValue | null>(null);

export function ThemeProvider({ children }: { children: ReactNode }) {
  const systemScheme = useRNColorScheme();
  const [savedTheme, setSavedTheme] = useState<ThemeChoice | null>(null);
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    let active = true;
    AsyncStorage.getItem(THEME_STORAGE_KEY)
      .then((value) => {
        if (!active) return;
        if (value === 'light' || value === 'dark') {
          setSavedTheme(value);
        }
      })
      .catch(() => {})
      .finally(() => {
        if (active) setHydrated(true);
      });
    return () => {
      active = false;
    };
  }, []);

  const setTheme = useCallback(async (next: ThemeChoice) => {
    setSavedTheme(next);
    await AsyncStorage.setItem(THEME_STORAGE_KEY, next);
  }, []);

  const clearThemeOverride = useCallback(async () => {
    setSavedTheme(null);
    await AsyncStorage.removeItem(THEME_STORAGE_KEY);
  }, []);

  const resolvedTheme: ThemeChoice = useMemo(() => {
    if (savedTheme) return savedTheme;
    if (!hydrated) return 'light';
    return systemScheme === 'dark' ? 'dark' : 'light';
  }, [savedTheme, hydrated, systemScheme]);

  const value = useMemo<ThemeContextValue>(
    () => ({
      theme: resolvedTheme,
      colors: Colors[resolvedTheme],
      hasOverride: savedTheme !== null,
      setTheme,
      clearThemeOverride,
    }),
    [resolvedTheme, savedTheme, setTheme, clearThemeOverride]
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useThemeContext() {
  const ctx = useContext(ThemeContext);
  if (!ctx) {
    throw new Error('useThemeContext must be used inside ThemeProvider');
  }
  return ctx;
}