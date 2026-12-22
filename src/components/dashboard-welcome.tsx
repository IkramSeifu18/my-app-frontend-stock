import { useThemeContext } from '@/context/theme-context';
import { StyleSheet, Text, View } from 'react-native';

export default function DashboardWelcome() {
  const { theme } = useThemeContext();
  const isDark = theme === 'dark';

  return (
    <View style={styles.container}>
      <Text
        style={[
          styles.heading,
          { color: isDark ? '#F8FAFC' : '#0F172A' },
        ]}
      >
        Welcome back!
      </Text>

      <Text
        style={[
          styles.description,
          { color: isDark ? '#94A3B8' : '#64748B' },
        ]}
      >
        Here's what's happening with your inventory today.
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    paddingHorizontal: 20,
    marginTop: 8,
  },

  heading: {
    fontSize: 22,
    fontWeight: 'bold',
    color: '#0F172A',
  },

  description: {
    fontSize: 13,
    color: '#64748B',
    marginTop: 8,
  },
});