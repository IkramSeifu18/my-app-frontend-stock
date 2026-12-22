import { AnimatedSplashOverlay } from '@/components/animated-icon';
import { AuthProvider } from '@/context/auth-context';
import {
  ThemeProvider as AppThemeProvider,
  useThemeContext,
} from '@/context/theme-context';
import { useAuth } from '@/hooks/use-auth';

import {
  DarkTheme,
  DefaultTheme,
  ThemeProvider as NavThemeProvider,
  Stack,
  router,
  useRootNavigationState,
} from 'expo-router';

import * as SplashScreen from 'expo-splash-screen';
import { StatusBar as ExpoStatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { StatusBar as RNStatusBar } from 'react-native';

export const unstable_settings = {
  initialRouteName: '(tabs)',
};

SplashScreen.preventAutoHideAsync();

function RootNavigator({ isDark }: { isDark: boolean }) {
  const { user, isLoading } = useAuth();
  const rootNavigationState = useRootNavigationState();
  const segments = rootNavigationState?.routes;

  useEffect(() => {
    if (!rootNavigationState?.key || isLoading) return;

    if (user) {
      // Allow authenticated users to navigate normally.
      if (!segments?.length) {
        router.replace('/(tabs)');
      }
    } else {
      router.replace('/login');
    }
  }, [rootNavigationState?.key, isLoading, user]);

  return (
    <>
      <AnimatedSplashOverlay />

      <Stack
        screenOptions={{
          headerShown: false,
          contentStyle: {
            backgroundColor: isDark ? '#020617' : '#F8FAFC',
          },
        }}
      >
        <Stack.Screen name="login" />
        <Stack.Screen name="register" />
        <Stack.Screen name="(tabs)" />
      </Stack>
    </>
  );
}

function ThemedRoot() {
  const { theme } = useThemeContext();
  const isDark = theme === 'dark';

  const navTheme = isDark
    ? {
        ...DarkTheme,
        colors: {
          ...DarkTheme.colors,
          background: '#020617',
          card: '#0F172A',
        },
      }
    : {
        ...DefaultTheme,
        colors: {
          ...DefaultTheme.colors,
          background: '#F8FAFC',
          card: '#FFFFFF',
        },
      };

  return (
    <NavThemeProvider value={navTheme}>
      <ExpoStatusBar style={isDark ? 'light' : 'dark'} />
      <RNStatusBar
        animated
        barStyle={isDark ? 'light-content' : 'dark-content'}
      />
      <AuthProvider>
        <RootNavigator isDark={isDark} />
      </AuthProvider>
    </NavThemeProvider>
  );
}

export default function RootLayout() {
  return (
    <AppThemeProvider>
      <ThemedRoot />
    </AppThemeProvider>
  );
}