import { useThemeContext } from '@/context/theme-context';
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';

const actions = [
  {
    title: 'Create Item',
    icon: 'add-circle-outline',
    color: '#2563EB',
    darkColor: '#60A5FA',
  },
  {
    title: 'Receive Request',
    icon: 'download-outline',
    color: '#16A34A',
    darkColor: '#4ADE80',
  },
  {
    title: 'Transfer',
    icon: 'swap-horizontal-outline',
    color: '#2563EB',
    darkColor: '#60A5FA',
  },
  {
    title: 'Sales Request',
    icon: 'cart-outline',
    color: '#7C3AED',
    darkColor: '#A78BFA',
  },
  {
    title: 'Production Run',
    icon: 'construct-outline',
    color: '#7C3AED',
    darkColor: '#A78BFA',
  },
  {
    title: 'Add Location',
    icon: 'location-outline',
    color: '#EA580C',
    darkColor: '#FB923C',
  },
];

export default function QuickActions() {
  const { theme } = useThemeContext();
  const isDark = theme === 'dark';

  const handleAction = (title: string) => {
    if (title === 'Create Item') {
      router.push({
        pathname: '/(tabs)/inventory/items',
        params: {
          openCreate: '1',
        },
      });
    } else if (title === 'Receive Request') {
      router.push({
        pathname: '/(tabs)/inventory/receive-requests',
        params: {
          openCreate: '1',
        },
      });
    } else if (title === 'Transfer') {
      router.push({
        pathname: '/(tabs)/inventory/transfers',
        params: {
          openCreate: '1',
        },
      });
    } else if (title === 'Sales Request') {
      router.push({
        pathname: '/(tabs)/commerce/sales-requests',
        params: {
          openCreate: '1',
        },
      });
    } else if (title === 'Production Run') {
      router.push({
        pathname: '/(tabs)/factory/production-runs',
        params: {
          openCreate: '1',
        },
      });
    } else if (title === 'Add Location') {
      router.push({
        pathname: '/(tabs)/inventory/storage-points',
        params: {
          openCreate: '1',
        },
      });
    }
  };

  return (
    <View style={styles.section}>
      <Text
        style={[
          styles.heading,
          { color: isDark ? '#F8FAFC' : '#0F172A' },
        ]}
      >
        Quick Actions
      </Text>

      <View
        style={[
          styles.container,
          {
            backgroundColor: isDark
              ? 'rgba(15, 23, 42, 0.85)'
              : 'rgba(242, 248, 253, 0.8)',
            borderColor: isDark ? '#1E293B' : '#FFFFFF',
            shadowOpacity: isDark ? 0 : 0.06,
            elevation: isDark ? 0 : 2,
          },
        ]}
      >
        {actions.map((action, index) => (
          <Pressable
            key={index}
            style={({ pressed }) => [
              styles.tile,
              {
                backgroundColor: isDark ? '#0F172A' : '#FFFFFF',
                borderColor: isDark ? '#1E293B' : '#E2E8F0',
              },
              pressed && styles.tilePressed,
            ]}
            onPress={() => handleAction(action.title)}
          >
            <Ionicons
              name={action.icon as keyof typeof Ionicons.glyphMap}
              size={24}
              color={isDark ? action.darkColor : action.color}
            />

            <Text
              style={[
                styles.label,
                { color: isDark ? '#E2E8F0' : '#1E293B' },
              ]}
            >
              {action.title}
            </Text>
          </Pressable>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
    gap: 10,
    width: '94%',
    backgroundColor: 'rgba(242, 248, 253, 0.8)',
    borderRadius: 24,
    borderWidth: 1,
    borderColor: '#FFFFFF',
    marginHorizontal: 5,
    paddingVertical: 8,
    shadowColor: '#64748B',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.06,
    shadowRadius: 8,
    elevation: 2,
  },

  tile: {
    width: '31%',
    height: 92,
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },

  tilePressed: {
    opacity: 0.7,
    transform: [{ scale: 0.97 }],
  },

  label: {
    fontSize: 11,
    fontWeight: '500',
    color: '#1E293B',
    textAlign: 'center',
  },

  section: {
    gap: 14,
  },

  heading: {
    fontSize: 18,
    fontWeight: '600',
    color: '#0F172A',
    paddingHorizontal: 16,
  },
});