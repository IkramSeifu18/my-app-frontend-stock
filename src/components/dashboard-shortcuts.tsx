import { useThemeContext } from '@/context/theme-context';
import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';
import DashboardShortcut from './dashboard-shortcut';

export default function DashboardShortcuts() {
  const { theme } = useThemeContext();
  const isDark = theme === 'dark';

  return (
    <View style={styles.container}>
      <DashboardShortcut
        title="Stock Browser"
        icon="cube-outline"
        iconColor={isDark ? '#A78BFA' : '#7C3AED'}
        iconBackground={isDark ? 'rgba(124, 58, 237, 0.2)' : '#EDE9FE'}
        onPress={() => router.push('/(tabs)/inventory/stock-browser')}
      />

      <DashboardShortcut
        title="Debt Tracker"
        icon="wallet-outline"
        onPress={() => router.push('/(tabs)/commerce/debt-tracking')}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
  },
});