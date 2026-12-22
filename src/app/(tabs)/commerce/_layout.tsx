import { useThemeContext } from '@/context/theme-context';
import { Stack } from 'expo-router';

export default function CommerceLayout() {
  const { theme } = useThemeContext();
  const isDark = theme === 'dark';

  return (
    <Stack
      screenOptions={{
        headerShown: false,
        contentStyle: {
          backgroundColor: isDark ? '#020617' : '#F8FAFC',
        },
      }}
    />
  );
}