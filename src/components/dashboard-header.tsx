import { apiRequest } from '@/constants/api';
import { useThemeContext } from '@/context/theme-context';
import { Ionicons } from '@expo/vector-icons';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

export default function DashboardHeader() {
  const { theme } = useThemeContext();
  const isDark = theme === 'dark';

  const iconColor = isDark ? '#F8FAFC' : '#0F172A';

  const [unreadCount, setUnreadCount] = useState<number>(0);

  const loadUnreadCount = useCallback(async () => {
    try {
      const res = await apiRequest('/notifications', 'GET');
      const rawList: any[] = Array.isArray(res?.data)
        ? res.data
        : Array.isArray(res)
          ? res
          : [];
      const count = rawList.filter((item: any) => !item?.is_read).length;
      setUnreadCount(count);
    } catch {
      // Keep existing badge count if background check fails
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      loadUnreadCount();
    }, [loadUnreadCount])
  );

  return (
    <View
      style={[
        styles.header,
        { backgroundColor: isDark ? '#020617' : '#FFFFFF' },
      ]}
    >
      {/* Brand */}
      <View style={styles.brand}>
        <View
          style={[
            styles.logoIcon,
            { backgroundColor: isDark ? '#1E293B' : '#0F172A' },
          ]}
        >
          <Ionicons name="layers-outline" size={28} color="#FFFFFF" />
        </View>

        <View>
          <Text
            style={[
              styles.logo,
              { color: isDark ? '#F8FAFC' : '#0F172A' },
            ]}
          >
            ROBOTECH
          </Text>
          <Text
            style={[
              styles.subtitle,
              { color: isDark ? '#94A3B8' : '#64748B' },
            ]}
          >
            Operations Hub
          </Text>
        </View>
      </View>

      {/* Header Actions */}
      <View style={styles.actions}>
        {/* Notifications */}
        <Pressable
          onPress={() => router.push('/notifications')}
          style={styles.iconBtn}
          hitSlop={8}
          accessibilityLabel="Open notifications"
        >
          <Ionicons name="notifications-outline" size={23} color={iconColor} />
          {unreadCount > 0 && (
            <View style={styles.badge}>
              <Text style={styles.badgeText}>
                {unreadCount > 99 ? '99+' : unreadCount}
              </Text>
            </View>
          )}
        </Pressable>

        {/* Profile */}
        <Pressable
          onPress={() => router.push('/profile')}
          style={styles.iconBtn}
          hitSlop={8}
          accessibilityLabel="Open profile"
        >
          <Ionicons name="person-circle-outline" size={27} color={iconColor} />
        </Pressable>

        {/* Menu -> Hub */}
        <Pressable
          onPress={() => router.push('/hub')}
          style={styles.iconBtn}
          hitSlop={8}
          accessibilityLabel="Open hub menu"
        >
          <Ionicons name="menu-outline" size={25} color={iconColor} />
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  header: {
    height: 65,
    paddingHorizontal: 20,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#FFFFFF',
    zIndex: 20,
  },

  logo: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#0F172A',
  },

  subtitle: {
    fontSize: 12,
    color: '#64748B',
  },

  actions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },

  iconBtn: {
    position: 'relative',
    padding: 2,
  },

  badge: {
    position: 'absolute',
    top: -4,
    right: -6,
    minWidth: 17,
    height: 17,
    paddingHorizontal: 4,
    borderRadius: 999,
    backgroundColor: '#2563EB',
    alignItems: 'center',
    justifyContent: 'center',
  },

  badgeText: {
    fontSize: 10,
    fontWeight: '800',
    color: '#FFFFFF',
  },

  brand: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },

  logoIcon: {
    width: 42,
    height: 42,
    borderRadius: 9,
    backgroundColor: '#0F172A',
    alignItems: 'center',
    justifyContent: 'center',
  },
});