import { useThemeContext } from '@/context/theme-context';
import { Ionicons } from '@expo/vector-icons';
import { Pressable, StyleSheet, Text, View } from 'react-native';

type DashboardShortcutProps = {
  title: string;
  icon: keyof typeof Ionicons.glyphMap;
  onPress: () => void;
  description?: string;
  iconBackground?: string;
  iconColor?: string;
  fullWidth?: boolean;
};

export default function DashboardShortcut({
  title,
  icon,
  onPress,
  description,
  iconBackground,
  iconColor,
  fullWidth,
}: DashboardShortcutProps) {
  const { theme } = useThemeContext();
  const isDark = theme === 'dark';

  const resolvedIconBg =
    iconBackground || (isDark ? 'rgba(37, 99, 235, 0.2)' : '#E0ECFF');
  const resolvedIconColor =
    iconColor || (isDark ? '#60A5FA' : '#2563EB');

  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [
        styles.tile,
        {
          backgroundColor: isDark ? '#0F172A' : '#FFFFFF',
          borderColor: isDark ? '#1E293B' : '#E2E8F0',
        },
        fullWidth && styles.fullWidth,
        pressed && { opacity: 0.6 },
      ]}
    >
      <View style={styles.topRow}>
        <View
          style={[
            styles.iconContainer,
            { backgroundColor: resolvedIconBg },
          ]}
        >
          <Ionicons name={icon} size={22} color={resolvedIconColor} />
        </View>

        <Text
          style={[
            styles.label,
            { color: isDark ? '#F8FAFC' : '#1E293B' },
          ]}
        >
          {title}
        </Text>
      </View>

      {description && (
        <Text
          style={[
            styles.description,
            { color: isDark ? '#94A3B8' : '#64748B' },
          ]}
        >
          {description}
        </Text>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  tile: {
    width: '48%',
    height: 100,
    backgroundColor: '#FFFFFF',
    borderRadius: 15,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: 16,
    flexDirection: 'column',
    alignItems: 'flex-start',
    gap: 10,
  },
  label: {
    fontSize: 13,
    fontWeight: '600',
    color: '#1E293B',
    flexShrink: 1,
  },
  iconContainer: {
    width: 36,
    height: 36,
    borderRadius: 12,
    backgroundColor: '#E0ECFF',
    justifyContent: 'center',
    alignItems: 'center',
  },
  description: {
    fontSize: 11,
    color: '#64748B',
    lineHeight: 16,
  },
  textContainer: {
    flex: 1,
    gap: 4,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flex: 1,
  },
  fullWidth: {
    width: '98%',
  },
});