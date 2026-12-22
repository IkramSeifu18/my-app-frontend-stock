import { useThemeContext } from '@/context/theme-context';
import { Ionicons } from '@expo/vector-icons';
import { Pressable, StyleSheet, Text, View } from 'react-native';

export type DashboardListItem = {
  title: string;
  subtitle: string;
  icon: keyof typeof Ionicons.glyphMap;
  value?: string;
  statusColor?: string;
  sku?: string;
  stockText?: string;
  actor?: string;
  actionText?: string;
  detailLine?: string;
  timeText?: string;
};

type DashboardListProps = {
  heading: string;
  items: DashboardListItem[];
  onViewAll?: () => void;
};

export default function DashboardList({
  heading,
  items,
  onViewAll,
}: DashboardListProps) {
  const { theme } = useThemeContext();
  const isDark = theme === 'dark';

  const palette = isDark
    ? {
        card: '#0F172A',
        border: '#1E293B',
        divider: '#1E293B',
        heading: '#F8FAFC',
        viewAll: '#60A5FA',
        colHeader: '#94A3B8',
        emptyText: '#94A3B8',
        cellPrimary: '#F8FAFC',
        cellMuted: '#94A3B8',
        badgeBg: 'rgba(220, 38, 38, 0.2)',
        badgeText: '#F87171',
        avatarBg: '#1E293B',
        avatarText: '#E2E8F0',
        headline: '#F8FAFC',
        action: '#CBD5E1',
        detail: '#94A3B8',
        meta: '#94A3B8',
      }
    : {
        card: '#FFFFFF',
        border: '#E2E8F0',
        divider: '#F1F5F9',
        heading: '#0F172A',
        viewAll: '#2563EB',
        colHeader: '#64748B',
        emptyText: '#475569',
        cellPrimary: '#0F172A',
        cellMuted: '#64748B',
        badgeBg: '#FEE2E2',
        badgeText: '#DC2626',
        avatarBg: '#E2E8F0',
        avatarText: '#334155',
        headline: '#0F172A',
        action: '#1E293B',
        detail: '#64748B',
        meta: '#64748B',
      };

  const isLowStockCard = heading.toLowerCase().includes('low stock');

  return (
    <View style={styles.section}>
      <View
        style={[
          styles.card,
          { backgroundColor: palette.card, borderColor: palette.border },
        ]}
      >
        {/* Card Header */}
        <View style={styles.header}>
          <Text style={[styles.heading, { color: palette.heading }]}>
            {heading}
          </Text>
          {onViewAll ? (
            <Pressable onPress={onViewAll} hitSlop={8}>
              <Text style={[styles.viewAll, { color: palette.viewAll }]}>
                View All
              </Text>
            </Pressable>
          ) : null}
        </View>

        <View style={[styles.divider, { backgroundColor: palette.divider }]} />

        {isLowStockCard ? (
          <>
            {/* Table Header: PRODUCT | SKU | STOCK | STATUS */}
            <View style={styles.tableHeaderRow}>
              <Text
                style={[styles.colHeader, { flex: 1.5, color: palette.colHeader }]}
              >
                PRODUCT
              </Text>
              <Text
                style={[styles.colHeader, { flex: 1, color: palette.colHeader }]}
              >
                SKU
              </Text>
              <Text
                style={[styles.colHeader, { flex: 0.9, color: palette.colHeader }]}
              >
                STOCK
              </Text>
              <Text
                style={[
                  styles.colHeader,
                  { flex: 1, textAlign: 'right', color: palette.colHeader },
                ]}
              >
                STATUS
              </Text>
            </View>

            {items.length === 0 ? (
              <View style={styles.emptyBox}>
                <Text style={[styles.emptyText, { color: palette.emptyText }]}>
                  No low stock alert at this time.
                </Text>
              </View>
            ) : (
              <View style={styles.tableBody}>
                {items.map((item, index) => (
                  <View
                    key={`${item.title}-${index}`}
                    style={[
                      styles.tableRow,
                      { borderBottomColor: palette.divider },
                      index === items.length - 1 && { borderBottomWidth: 0 },
                    ]}
                  >
                    <Text
                      style={[
                        styles.cellPrimary,
                        { flex: 1.5, color: palette.cellPrimary },
                      ]}
                      numberOfLines={1}
                    >
                      {item.title}
                    </Text>
                    <Text
                      style={[
                        styles.cellMuted,
                        { flex: 1, color: palette.cellMuted },
                      ]}
                      numberOfLines={1}
                    >
                      {item.sku || '—'}
                    </Text>
                    <Text
                      style={[
                        styles.cellPrimary,
                        { flex: 0.9, color: palette.cellPrimary },
                      ]}
                      numberOfLines={1}
                    >
                      {item.stockText || item.subtitle}
                    </Text>
                    <View style={{ flex: 1, alignItems: 'flex-end' }}>
                      <View
                        style={[
                          styles.statusBadge,
                          {
                            backgroundColor: isDark
                              ? palette.badgeBg
                              : (item.statusColor ?? palette.badgeBg),
                          },
                        ]}
                      >
                        <Text
                          style={[
                            styles.statusBadgeText,
                            { color: palette.badgeText },
                          ]}
                        >
                          {item.value || 'Low Stock'}
                        </Text>
                      </View>
                    </View>
                  </View>
                ))}
              </View>
            )}
          </>
        ) : items.length === 0 ? (
          <View style={styles.emptyBox}>
            <Text style={[styles.emptyText, { color: palette.emptyText }]}>
              No recent activity at this time.
            </Text>
          </View>
        ) : (
          <View style={styles.activityList}>
            {items.map((item, index) => {
              const actorName = item.actor || 'System';
              const initial = actorName.charAt(0).toUpperCase() || 'S';

              return (
                <View
                  key={`${item.title}-${index}`}
                  style={[
                    styles.activityItem,
                    { borderBottomColor: palette.divider },
                    index === items.length - 1 && { borderBottomWidth: 0 },
                  ]}
                >
                  <View
                    style={[
                      styles.avatarCircle,
                      { backgroundColor: palette.avatarBg },
                    ]}
                  >
                    <Text
                      style={[styles.avatarText, { color: palette.avatarText }]}
                    >
                      {initial}
                    </Text>
                  </View>

                  <View style={styles.activityBody}>
                    <Text
                      style={[
                        styles.activityHeadline,
                        { color: palette.headline },
                      ]}
                    >
                      <Text
                        style={[styles.actorBold, { color: palette.headline }]}
                      >
                        {actorName}
                      </Text>{' '}
                      <Text
                        style={[styles.actionRegular, { color: palette.action }]}
                      >
                        {item.actionText || item.title}
                      </Text>
                    </Text>

                    <Text
                      style={[styles.detailItalic, { color: palette.detail }]}
                    >
                      {item.detailLine || item.subtitle}
                    </Text>

                    <View style={styles.timeRow}>
                      <Ionicons
                        name="time-outline"
                        size={14}
                        color={palette.meta}
                      />
                      {item.timeText ? (
                        <Text style={[styles.timeText, { color: palette.meta }]}>
                          {item.timeText}
                        </Text>
                      ) : null}
                    </View>
                  </View>
                </View>
              );
            })}
          </View>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  section: {
    marginHorizontal: 16,
  },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: 16,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  heading: {
    fontSize: 16,
    fontWeight: '700',
    color: '#0F172A',
  },
  viewAll: {
    fontSize: 12,
    color: '#2563EB',
    fontWeight: '600',
  },
  divider: {
    height: 1,
    backgroundColor: '#F1F5F9',
    marginBottom: 14,
  },
  tableHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 4,
    marginBottom: 8,
  },
  colHeader: {
    fontSize: 10,
    fontWeight: '600',
    color: '#64748B',
    letterSpacing: 0.4,
  },
  emptyBox: {
    paddingVertical: 26,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyText: {
    fontSize: 12,
    color: '#475569',
    textAlign: 'center',
  },
  tableBody: {
    marginTop: 4,
  },
  tableRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
    paddingHorizontal: 4,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },
  cellPrimary: {
    fontSize: 12,
    fontWeight: '600',
    color: '#0F172A',
  },
  cellMuted: {
    fontSize: 11,
    color: '#64748B',
  },
  statusBadge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
  },
  statusBadgeText: {
    fontSize: 10,
    fontWeight: '700',
    color: '#DC2626',
  },
  activityList: {
    gap: 12,
  },
  activityItem: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },
  avatarCircle: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: '#E2E8F0',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 1,
  },
  avatarText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#334155',
  },
  activityBody: {
    flex: 1,
  },
  activityHeadline: {
    fontSize: 13,
    color: '#0F172A',
    lineHeight: 18,
  },
  actorBold: {
    fontWeight: '700',
    color: '#0F172A',
  },
  actionRegular: {
    fontWeight: '400',
    color: '#1E293B',
  },
  detailItalic: {
    fontSize: 12,
    fontStyle: 'italic',
    color: '#64748B',
    marginTop: 4,
    marginLeft: 12,
  },
  timeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 6,
    marginLeft: 12,
  },
  timeText: {
    fontSize: 11,
    color: '#64748B',
  },
});