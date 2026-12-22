import SectionHeader from '@/components/section-header';
import { apiRequest } from '@/constants/api';
import { Ionicons } from '@expo/vector-icons';
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

type NotificationFilter = 'all' | 'unread' | 'critical';

type AppNotification = {
  id: string;
  title: string;
  message: string;
  type: string;
  variantId: string;
  locationId: string;
  isRead: boolean;
  readAt: string | null;
  createdAt: string;
  formattedTime: string;
};

const formatNotificationTime = (raw: unknown): string => {
  if (!raw) return '';
  const d = new Date(String(raw));
  if (Number.isNaN(d.getTime())) return String(raw);

  const datePart = d.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
  const hours = String(d.getHours()).padStart(2, '0');
  const minutes = String(d.getMinutes()).padStart(2, '0');
  return `${datePart} • ${hours}:${minutes}`;
};

const isCriticalNotification = (item: AppNotification): boolean => {
  const t = item.type.toLowerCase();
  const title = item.title.toLowerCase();
  return (
    t === 'warning' ||
    t === 'critical' ||
    t === 'error' ||
    t === 'alert' ||
    title.includes('low stock') ||
    title.includes('critical')
  );
};

export default function NotificationsScreen() {
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [activeFilter, setActiveFilter] = useState<NotificationFilter>('all');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [markingAll, setMarkingAll] = useState(false);
  const [markingId, setMarkingId] = useState<string | null>(null);
  const [error, setError] = useState('');

  // GET /notifications
  const fetchNotifications = useCallback(async (isRefresh = false) => {
    try {
      if (isRefresh) {
        setRefreshing(true);
      } else {
        setLoading(true);
      }
      setError('');

      const res = await apiRequest('/notifications', 'GET');
      const rawList: any[] = Array.isArray(res?.data)
        ? res.data
        : Array.isArray(res)
          ? res
          : [];

      const mapped: AppNotification[] = rawList.map(
        (item: any, idx: number) => ({
          id: String(item?.id || `notif-${idx + 1}`),
          title: String(item?.title || 'Notification').trim(),
          message: String(item?.message || '').trim(),
          type: String(item?.type || 'info').trim(),
          variantId: item?.variant_id ? String(item.variant_id) : '',
          locationId: item?.location_id ? String(item.location_id) : '',
          isRead: Boolean(item?.is_read),
          readAt: item?.read_at ? String(item.read_at) : null,
          createdAt: item?.created_at ? String(item.created_at) : '',
          formattedTime: formatNotificationTime(item?.created_at),
        })
      );

      setNotifications(mapped);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Could not load notifications.'
      );
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    fetchNotifications();
  }, [fetchNotifications]);

  const unreadCount = useMemo(
    () => notifications.filter((n) => !n.isRead).length,
    [notifications]
  );

  const criticalCount = useMemo(
    () => notifications.filter(isCriticalNotification).length,
    [notifications]
  );

  const filteredNotifications = useMemo(() => {
    if (activeFilter === 'unread') {
      return notifications.filter((n) => !n.isRead);
    }
    if (activeFilter === 'critical') {
      return notifications.filter(isCriticalNotification);
    }
    return notifications;
  }, [notifications, activeFilter]);

  // PUT /notifications/{id}/read
  const handleMarkAsRead = async (item: AppNotification) => {
    if (item.isRead || markingId === item.id) return;

    try {
      setMarkingId(item.id);
      await apiRequest(
        `/notifications/${encodeURIComponent(item.id)}/read`,
        'PUT'
      );

      const nowIso = new Date().toISOString();
      setNotifications((prev) =>
        prev.map((n) =>
          n.id === item.id ? { ...n, isRead: true, readAt: nowIso } : n
        )
      );
    } catch (err) {
      Alert.alert(
        'Action Failed',
        err instanceof Error
          ? err.message
          : 'Could not mark notification as read.'
      );
    } finally {
      setMarkingId(null);
    }
  };

  // PUT /notifications/read-all
  const handleMarkAllRead = async () => {
    if (markingAll || unreadCount === 0) return;

    try {
      setMarkingAll(true);
      await apiRequest('/notifications/read-all', 'PUT');

      const nowIso = new Date().toISOString();
      setNotifications((prev) =>
        prev.map((n) =>
          n.isRead ? n : { ...n, isRead: true, readAt: nowIso }
        )
      );
    } catch (err) {
      Alert.alert(
        'Action Failed',
        err instanceof Error
          ? err.message
          : 'Could not mark all notifications as read.'
      );
    } finally {
      setMarkingAll(false);
    }
  };

  const getTypeBadge = (item: AppNotification) => {
    const t = item.type.toLowerCase();
    if (t === 'warning' || t === 'critical' || t === 'error') {
      return {
        bg: '#FEF3C7',
        border: '#FDE68A',
        text: '#B45309',
        icon: 'warning-outline' as const,
        iconBg: '#FEF3C7',
        iconColor: '#D97706',
        label: item.type.charAt(0).toUpperCase() + item.type.slice(1),
      };
    }
    return {
      bg: '#EFF6FF',
      border: '#BFDBFE',
      text: '#1D4ED8',
      icon: 'notifications-outline' as const,
      iconBg: '#EFF6FF',
      iconColor: '#2563EB',
      label: item.type
        ? item.type.charAt(0).toUpperCase() + item.type.slice(1)
        : 'Info',
    };
  };

  return (
    <SafeAreaView style={styles.container}>
      <SectionHeader title="Inventory Pro" />

      {/* Heading + Mark All Read Action */}
      <View style={styles.headingRow}>
        <View style={{ flex: 1 }}>
          <Text style={styles.screenTitle}>Notifications</Text>
          <Text style={styles.screenSubtitle}>
            {unreadCount > 0
              ? `${unreadCount} unread alert${unreadCount === 1 ? '' : 's'}`
              : 'All caught up'}
          </Text>
        </View>

        <Pressable
          style={[
            styles.markAllBtn,
            (unreadCount === 0 || markingAll) && styles.markAllBtnDisabled,
          ]}
          onPress={handleMarkAllRead}
          disabled={unreadCount === 0 || markingAll}
        >
          {markingAll ? (
            <ActivityIndicator size="small" color="#2563EB" />
          ) : (
            <>
              <Ionicons
                name="checkmark-done-outline"
                size={16}
                color={unreadCount === 0 ? '#94A3B8' : '#2563EB'}
              />
              <Text
                style={[
                  styles.markAllText,
                  unreadCount === 0 && { color: '#94A3B8' },
                ]}
              >
                Mark all read
              </Text>
            </>
          )}
        </Pressable>
      </View>

      {/* Centered Segmented Filter Bar: All | Unread | Critical */}
      <View style={styles.filterSection}>
        <View style={styles.segmentedBar}>
          <Pressable
            style={[
              styles.filterPill,
              activeFilter === 'all' && styles.filterPillActive,
            ]}
            onPress={() => setActiveFilter('all')}
          >
            <Text
              style={[
                styles.filterPillText,
                activeFilter === 'all' && styles.filterPillTextActive,
              ]}
              numberOfLines={1}
            >
              All ({notifications.length})
            </Text>
          </Pressable>

          <Pressable
            style={[
              styles.filterPill,
              activeFilter === 'unread' && styles.filterPillActive,
            ]}
            onPress={() => setActiveFilter('unread')}
          >
            <Text
              style={[
                styles.filterPillText,
                activeFilter === 'unread' && styles.filterPillTextActive,
              ]}
              numberOfLines={1}
            >
              Unread ({unreadCount})
            </Text>
          </Pressable>

          <Pressable
            style={[
              styles.filterPill,
              activeFilter === 'critical' && styles.filterPillActive,
            ]}
            onPress={() => setActiveFilter('critical')}
          >
            <Text
              style={[
                styles.filterPillText,
                activeFilter === 'critical' && styles.filterPillTextActive,
              ]}
              numberOfLines={1}
            >
              Critical ({criticalCount})
            </Text>
          </Pressable>
        </View>
      </View>

      {/* Notification Feed */}
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.scrollContent}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => fetchNotifications(true)}
            tintColor="#2563EB"
          />
        }
      >
        {loading ? (
          <ActivityIndicator
            size="large"
            color="#2563EB"
            style={{ marginTop: 36 }}
          />
        ) : error ? (
          <View style={styles.errorBox}>
            <Text style={styles.errorText}>{error}</Text>
            <Pressable
              style={styles.retryBtn}
              onPress={() => fetchNotifications()}
            >
              <Text style={styles.retryBtnText}>Retry</Text>
            </Pressable>
          </View>
        ) : filteredNotifications.length === 0 ? (
          <View style={styles.emptyBox}>
            <Ionicons
              name="notifications-off-outline"
              size={30}
              color="#94A3B8"
            />
            <Text style={styles.emptyText}>No notifications in this view.</Text>
          </View>
        ) : (
          filteredNotifications.map((item) => {
            const badge = getTypeBadge(item);
            const isMarkingThis = markingId === item.id;

            return (
              <Pressable
                key={item.id}
                style={({ pressed }) => [
                  styles.notifCard,
                  !item.isRead && styles.notifCardUnread,
                  pressed && { opacity: 0.9 },
                ]}
                onPress={() => handleMarkAsRead(item)}
                disabled={item.isRead || isMarkingThis}
              >
                <View style={styles.cardRow}>
                  <View
                    style={[
                      styles.iconCircle,
                      { backgroundColor: badge.iconBg },
                    ]}
                  >
                    <Ionicons
                      name={badge.icon}
                      size={18}
                      color={badge.iconColor}
                    />
                  </View>

                  <View style={{ flex: 1, gap: 4 }}>
                    <View style={styles.titleLine}>
                      <Text style={styles.notifTitle} numberOfLines={1}>
                        {item.title}
                      </Text>

                      {!item.isRead && <View style={styles.unreadDot} />}
                    </View>

                    <Text style={styles.notifMessage}>{item.message}</Text>

                    <View style={styles.metaFooterRow}>
                      <View
                        style={[
                          styles.typePill,
                          {
                            backgroundColor: badge.bg,
                            borderColor: badge.border,
                          },
                        ]}
                      >
                        <Text
                          style={[styles.typePillText, { color: badge.text }]}
                        >
                          {badge.label}
                        </Text>
                      </View>

                      <Text style={styles.timeText}>{item.formattedTime}</Text>
                    </View>
                  </View>
                </View>

                {!item.isRead && (
                  <View style={styles.markReadHintRow}>
                    {isMarkingThis ? (
                      <ActivityIndicator size="small" color="#2563EB" />
                    ) : (
                      <Text style={styles.markReadHintText}>
                        Tap to mark as read
                      </Text>
                    )}
                  </View>
                )}
              </Pressable>
            );
          })
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F8FAFC',
  },
  headingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    marginTop: 4,
    gap: 12,
  },
  screenTitle: {
    fontSize: 22,
    fontWeight: '800',
    color: '#0F172A',
  },
  screenSubtitle: {
    fontSize: 12,
    color: '#64748B',
    marginTop: 2,
  },
  markAllBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 10,
    paddingHorizontal: 12,
    height: 36,
  },
  markAllBtnDisabled: {
    opacity: 0.6,
  },
  markAllText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#2563EB',
  },
  filterSection: {
    paddingHorizontal: 20,
    marginTop: 14,
    marginBottom: 8,
  },
  segmentedBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#EFF6FF',
    borderWidth: 1,
    borderColor: '#DBEAFE',
    borderRadius: 999,
    padding: 4,
    gap: 4,
  },
  filterPill: {
    flex: 1,
    paddingVertical: 7,
    paddingHorizontal: 6,
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
  },
  filterPillActive: {
    backgroundColor: '#2563EB',
  },
  filterPillText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#475569',
    textAlign: 'center',
  },
  filterPillTextActive: {
    color: '#FFFFFF',
    fontWeight: '700',
  },
  scrollContent: {
    paddingHorizontal: 20,
    paddingTop: 6,
    paddingBottom: 120,
    gap: 10,
  },
  notifCard: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 14,
    padding: 14,
  },
  notifCardUnread: {
    borderColor: '#93C5FD',
    borderLeftWidth: 4,
  },
  cardRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
  },
  iconCircle: {
    width: 36,
    height: 36,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 2,
  },
  titleLine: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  notifTitle: {
    flex: 1,
    fontSize: 14,
    fontWeight: '700',
    color: '#0F172A',
  },
  unreadDot: {
    width: 9,
    height: 9,
    borderRadius: 999,
    backgroundColor: '#2563EB',
  },
  notifMessage: {
    fontSize: 13,
    color: '#334155',
    lineHeight: 18,
  },
  metaFooterRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 6,
  },
  typePill: {
    paddingHorizontal: 10,
    paddingVertical: 2,
    borderRadius: 999,
    borderWidth: 1,
  },
  typePillText: {
    fontSize: 11,
    fontWeight: '600',
  },
  timeText: {
    fontSize: 11,
    color: '#64748B',
  },
  markReadHintRow: {
    marginTop: 10,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
    alignItems: 'flex-end',
  },
  markReadHintText: {
    fontSize: 11,
    fontWeight: '600',
    color: '#2563EB',
  },
  emptyBox: {
    alignItems: 'center',
    marginTop: 44,
    gap: 8,
  },
  emptyText: {
    fontSize: 14,
    color: '#64748B',
  },
  errorBox: {
    alignItems: 'center',
    marginTop: 32,
    gap: 10,
  },
  errorText: {
    fontSize: 13,
    color: '#DC2626',
    textAlign: 'center',
  },
  retryBtn: {
    backgroundColor: '#2563EB',
    paddingHorizontal: 18,
    paddingVertical: 8,
    borderRadius: 8,
  },
  retryBtnText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '600',
  },
});