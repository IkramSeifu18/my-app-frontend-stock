import { useThemeContext } from '@/context/theme-context';
import { Ionicons } from '@expo/vector-icons';
import { StyleSheet, Text, View } from 'react-native';

type SummaryCardProps = {
  title: string;
  value: string;
  icon: keyof typeof Ionicons.glyphMap;
  iconBackground: string;
  iconColor?: string;
};

export default function SummaryCard({
  title,
  value,
  icon,
  iconBackground,
  iconColor = '#2563EB',
}: SummaryCardProps) {
  const { theme } = useThemeContext();
  const isDark = theme === 'dark';

  return (
    <View
      style={[
        styles.card,
        {
          backgroundColor: isDark ? '#0F172A' : '#FFFFFF',
          borderColor: isDark ? '#1E293B' : '#E2E8F0',
        },
      ]}
    >
      <View style={styles.topRow}>
        <View
          style={[
            styles.iconContainer,
            { backgroundColor: iconBackground },
          ]}
        >
          <Ionicons name={icon} size={24} color={iconColor} />
        </View>

        <Ionicons
          name="arrow-up-outline"
          size={16}
          color={isDark ? '#60A5FA' : '#2563EB'}
          style={{ transform: [{ rotate: '45deg' }] }}
        />
      </View>

      <Text
        style={[
          styles.value,
          { color: isDark ? '#F8FAFC' : '#0F172A' },
        ]}
      >
        {value}
      </Text>
      <Text
        style={[
          styles.title,
          { color: isDark ? '#94A3B8' : '#64748B' },
        ]}
      >
        {title}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    width: 170,
    height: 114,
    backgroundColor: '#FFFFFF',
    borderRadius: 15,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: 16,
    justifyContent: 'space-between',
  },

  title: {
    fontSize: 12,
    color: '#64748B',
  },

  value: {
    fontSize: 20,
    fontWeight: '600',
    color: '#0F172A',
    marginTop: 8,
  },

  topRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },

  iconContainer: {
    width: 36,
    height: 36,
    borderRadius: 11,
    justifyContent: 'center',
    alignItems: 'center',
  },
});