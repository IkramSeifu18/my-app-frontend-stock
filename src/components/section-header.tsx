import { useThemeContext } from '@/context/theme-context';
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';

type SectionHeaderProps = {
  title: string;
  rightIcon?: keyof typeof Ionicons.glyphMap;
  onRightPress?: () => void;
  rightLoading?: boolean;
};

export default function SectionHeader({
  title,
  rightIcon,
  onRightPress,
  rightLoading = false,
}: SectionHeaderProps) {
  const { theme } = useThemeContext();
  const isDark = theme === 'dark';

  const bgColor = isDark ? '#020617' : '#F8FAFC';
  const fgColor = isDark ? '#F8FAFC' : '#0F172A';

  return (
    <View style={[styles.header, { backgroundColor: bgColor }]}>
      <Pressable onPress={() => router.back()} hitSlop={8}>
        <Ionicons name="arrow-back" size={22} color={fgColor} />
      </Pressable>

      <Text style={[styles.title, { color: fgColor }]}>{title}</Text>

      {rightIcon && (
        <Pressable
          style={({ pressed }) => [
            { marginLeft: 'auto' },
            pressed && { opacity: 0.6 },
          ]}
          onPress={onRightPress}
          disabled={rightLoading}
          hitSlop={8}
        >
          {rightLoading ? (
            <ActivityIndicator size="small" color={fgColor} />
          ) : (
            <Ionicons name={rightIcon} size={22} color={fgColor} />
          )}
        </Pressable>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  header: {
    height: 65,
    paddingHorizontal: 20,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: '#F8FAFC',
  },
  title: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#0F172A',
  },
});