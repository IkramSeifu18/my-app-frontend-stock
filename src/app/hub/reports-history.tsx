import { apiRequest } from '@/constants/api';
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import {
    ActivityIndicator,
    Alert,
    Modal,
    Pressable,
    RefreshControl,
    ScrollView,
    Share,
    StyleSheet,
    Text,
    View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

type StorageLocation = {
  id: string;
  name: string;
  items_stored: number;
  total_units: number;
  total_money: number;
};

type ReportSummary = {
  total_sales: number;
  sales_count: number;
  total_purchases: number;
  purchased_units: number;
};

type SaleHistoryRow = {
  sale_id: string;
  product_name: string;
  variant_name: string;
  customer_name: string;
  quantity: number;
  total_amount: number;
  sale_date: string;
  notes?: string;
};

type MovementLogRow = {
  item_name: string;
  variant_name: string;
  op_type: string;
  quantity: number;
  user_name: string;
  timestamp: string;
};

type TopSellingRow = {
  item_name: string;
  variant_name: string;
  sales_count: number;
  total_quantity: number;
  total_revenue: number;
};

type DayOption = {
  label: string;
  days: number;
};

const DAY_OPTIONS: DayOption[] = [
  { label: 'Past 7 Days', days: 7 },
  { label: 'Past 30 Days', days: 30 },
  { label: 'Past 90 Days', days: 90 },
  { label: 'Past 365 Days', days: 365 },
];

const formatCurrency = (amount: number): string =>
  `ETB ${Number(amount || 0).toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;

const formatShortDate = (raw: string): string => {
  if (!raw) return '—';
  const parsed = new Date(raw);
  if (Number.isNaN(parsed.getTime())) return raw;
  return parsed.toLocaleDateString('en-US', {
    month: 'short',
    day: '2-digit',
    year: 'numeric',
  });
};

export default function ReportsHistoryScreen() {
  const [locations, setLocations] = useState<StorageLocation[]>([]);
  const [selectedLocationId, setSelectedLocationId] = useState<string>('all');
  const [selectedDays, setSelectedDays] = useState<number>(30);

  const [locationModalVisible, setLocationModalVisible] = useState(false);
  const [daysModalVisible, setDaysModalVisible] = useState(false);
  const [historyTab, setHistoryTab] = useState<'sales' | 'movements'>('sales');

  const [summary, setSummary] = useState<ReportSummary>({
    total_sales: 0,
    sales_count: 0,
    total_purchases: 0,
    purchased_units: 0,
  });
  const [salesHistory, setSalesHistory] = useState<SaleHistoryRow[]>([]);
  const [movementLogs, setMovementLogs] = useState<MovementLogRow[]>([]);
  const [topSelling, setTopSelling] = useState<TopSellingRow[]>([]);

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const selectedLocationName =
    selectedLocationId === 'all'
      ? 'All Locations'
      : locations.find((l) => l.id === selectedLocationId)?.name ||
        'All Locations';

  const selectedDaysLabel =
    DAY_OPTIONS.find((d) => d.days === selectedDays)?.label ||
    `Past ${selectedDays} Days`;

  const loadLocations = useCallback(async () => {
    try {
      const res = await apiRequest('/storage-points', 'GET');
      const rawList: any[] = Array.isArray(res?.data?.data)
        ? res.data.data
        : Array.isArray(res?.data)
          ? res.data
          : [];

      const mapped: StorageLocation[] = rawList.map((loc: any) => ({
        id: String(loc?.id || ''),
        name: String(loc?.name || 'Unnamed Location'),
        items_stored: Number(loc?.items_stored ?? 0) || 0,
        total_units: Number(loc?.total_units ?? 0) || 0,
        total_money: Number(loc?.total_money ?? 0) || 0,
      }));
      setLocations(mapped);
    } catch {
      // Retain existing locations list if fetch fails
    }
  }, []);

  const loadReports = useCallback(
    async (isRefresh = false) => {
      try {
        if (isRefresh) {
          setRefreshing(true);
        } else {
          setLoading(true);
        }

        const params = new URLSearchParams();
        params.set('days', String(selectedDays));
        if (selectedLocationId !== 'all') {
          params.set('location_id', selectedLocationId);
        }

        const baseQuery = params.toString();

        const salesParams = new URLSearchParams(params);
        salesParams.set('limit', '50');
        salesParams.set('offset', '0');

        const movesParams = new URLSearchParams(params);
        movesParams.set('limit', '100');

        const [summaryRes, salesRes, topRes, movesRes] = await Promise.all([
          apiRequest(`/reports/summary?${baseQuery}`, 'GET').catch(() => null),
          apiRequest(
            `/reports/sales-history?${salesParams.toString()}`,
            'GET'
          ).catch(() => null),
          apiRequest(`/reports/top-selling?${baseQuery}`, 'GET').catch(
            () => null
          ),
          apiRequest(
            `/reports/movement-logs?${movesParams.toString()}`,
            'GET'
          ).catch(() => null),
        ]);

        const sumObj = summaryRes?.data ?? {};
        setSummary({
          total_sales: Number(sumObj?.total_sales ?? 0) || 0,
          sales_count: Number(sumObj?.sales_count ?? 0) || 0,
          total_purchases: Number(sumObj?.total_purchases ?? 0) || 0,
          purchased_units: Number(sumObj?.purchased_units ?? 0) || 0,
        });

        const rawSales: any[] = Array.isArray(salesRes?.data)
          ? salesRes.data
          : [];
        setSalesHistory(
          rawSales.map((s: any, idx: number) => ({
            sale_id: String(s?.sale_id || `sale-${idx + 1}`),
            product_name: String(s?.product_name || 'Product'),
            variant_name: String(s?.variant_name || ''),
            customer_name: String(s?.customer_name || 'Walk-in Customer'),
            quantity: Number(s?.quantity ?? 0) || 0,
            total_amount: Number(s?.total_amount ?? 0) || 0,
            sale_date: String(s?.sale_date || ''),
            notes: s?.notes ? String(s.notes) : undefined,
          }))
        );

        const rawTop: any[] = Array.isArray(topRes?.data) ? topRes.data : [];
        setTopSelling(
          rawTop.map((t: any) => ({
            item_name: String(t?.item_name || 'Item'),
            variant_name: String(t?.variant_name || ''),
            sales_count: Number(t?.sales_count ?? 0) || 0,
            total_quantity: Number(t?.total_quantity ?? 0) || 0,
            total_revenue: Number(t?.total_revenue ?? 0) || 0,
          }))
        );

        const rawMoves: any[] = Array.isArray(movesRes?.data)
          ? movesRes.data
          : [];
        setMovementLogs(
          rawMoves.map((m: any) => ({
            item_name: String(m?.item_name || 'Item'),
            variant_name: String(m?.variant_name || ''),
            op_type: String(m?.op_type || 'MOVE').toUpperCase(),
            quantity: Number(m?.quantity ?? 0) || 0,
            user_name: String(m?.user_name || 'System'),
            timestamp: String(m?.timestamp || ''),
          }))
        );
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [selectedDays, selectedLocationId]
  );

  useEffect(() => {
    void loadLocations();
  }, [loadLocations]);

  useEffect(() => {
    void loadReports(false);
  }, [loadReports]);

  const handleExport = async () => {
    const lines = [
      `Reports & History (${selectedLocationName} · ${selectedDaysLabel})`,
      `Total Sales: ${formatCurrency(summary.total_sales)} (${summary.sales_count} sales)`,
      `Total Purchases: ${formatCurrency(summary.total_purchases)} (${summary.purchased_units} units received)`,
      '',
      `Top Selling Items: ${topSelling.length}`,
      ...topSelling.map(
        (t, i) =>
          `${i + 1}. ${t.item_name}${t.variant_name ? ` (${t.variant_name})` : ''} — ${t.total_quantity} units · ${formatCurrency(t.total_revenue)}`
      ),
    ];

    try {
      await Share.share({
        title: 'Reports & History',
        message: lines.join('\n'),
      });
    } catch {
      Alert.alert('Export', 'Unable to open share sheet.');
    }
  };

  const maxLocationUnits = Math.max(
    1,
    ...locations.map((l) => l.total_units || 0)
  );

  return (
    <SafeAreaView style={styles.safeArea}>
      {/* Top Bar */}
      <View style={styles.topBar}>
        <Pressable
          onPress={() => router.back()}
          style={styles.backBtn}
          hitSlop={10}
          accessibilityLabel="Go back"
        >
          <Ionicons name="arrow-back" size={22} color="#0F172A" />
        </Pressable>

        <Text style={styles.topBarTitle}>Intelligence</Text>

        <Pressable
          style={styles.exportChip}
          onPress={handleExport}
          hitSlop={8}
        >
          <Ionicons name="download-outline" size={14} color="#0F172A" />
          <Text style={styles.exportChipText}>Export</Text>
        </Pressable>
      </View>

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.scrollContent}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => {
              void loadLocations();
              void loadReports(true);
            }}
            tintColor="#2563EB"
          />
        }
      >
        <Text style={styles.pageHeading}>Reports &amp; History</Text>
        <Text style={styles.pageSubtext}>
          Comprehensive business intelligence and movement logs.
        </Text>

        {/* Filter Row: Location Selector & Days Selector */}
        <View style={styles.filtersRow}>
          <Pressable
            style={styles.filterPill}
            onPress={() => setLocationModalVisible(true)}
          >
            <Ionicons name="location-outline" size={15} color="#64748B" />
            <Text style={styles.filterPillText} numberOfLines={1}>
              {selectedLocationName}
            </Text>
            <Ionicons name="chevron-down" size={14} color="#64748B" />
          </Pressable>

          <Pressable
            style={styles.filterPill}
            onPress={() => setDaysModalVisible(true)}
          >
            <Ionicons name="calendar-outline" size={15} color="#64748B" />
            <Text style={styles.filterPillText} numberOfLines={1}>
              {selectedDaysLabel}
            </Text>
            <Ionicons name="chevron-down" size={14} color="#64748B" />
          </Pressable>
        </View>

        {loading ? (
          <ActivityIndicator
            size="large"
            color="#2563EB"
            style={{ marginTop: 32 }}
          />
        ) : (
          <>
            {/* KPI Summary Cards (GET /reports/summary) */}
            <View style={styles.kpiCard}>
              <View style={[styles.kpiIconBox, { backgroundColor: '#DCFCE7' }]}>
                <Ionicons name="trending-up" size={20} color="#16A34A" />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.kpiLabel}>TOTAL SALES</Text>
                <Text style={styles.kpiValue}>
                  {formatCurrency(summary.total_sales)}
                </Text>
                <Text style={styles.kpiSub}>
                  {summary.sales_count} sales in the past {selectedDays} days
                </Text>
              </View>
            </View>

            <View style={styles.kpiCard}>
              <View style={[styles.kpiIconBox, { backgroundColor: '#DBEAFE' }]}>
                <Ionicons name="cube-outline" size={20} color="#2563EB" />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.kpiLabel}>TOTAL PURCHASES</Text>
                <Text style={styles.kpiValue}>
                  {formatCurrency(summary.total_purchases)}
                </Text>
                <Text style={styles.kpiSub}>
                  {summary.purchased_units} units received in the past{' '}
                  {selectedDays} days
                </Text>
              </View>
            </View>

            {/* Transactional History & Movement Logs Card */}
            <View style={styles.sectionCard}>
              <View style={styles.sectionCardHeader}>
                <View style={styles.sectionTitleRow}>
                  <Ionicons name="bag-outline" size={17} color="#2563EB" />
                  <Text style={styles.sectionCardTitle}>
                    Transactional History
                  </Text>
                </View>
                <Text style={styles.sectionHint}>
                  Past {selectedDays} days
                </Text>
              </View>

              {/* Toggle between Sales History and Movement Logs */}
              <View style={styles.segmentRow}>
                <Pressable
                  style={[
                    styles.segmentBtn,
                    historyTab === 'sales' && styles.segmentBtnActive,
                  ]}
                  onPress={() => setHistoryTab('sales')}
                >
                  <Text
                    style={[
                      styles.segmentBtnText,
                      historyTab === 'sales' && styles.segmentBtnTextActive,
                    ]}
                  >
                    Sales ({salesHistory.length})
                  </Text>
                </Pressable>

                <Pressable
                  style={[
                    styles.segmentBtn,
                    historyTab === 'movements' && styles.segmentBtnActive,
                  ]}
                  onPress={() => setHistoryTab('movements')}
                >
                  <Text
                    style={[
                      styles.segmentBtnText,
                      historyTab === 'movements' && styles.segmentBtnTextActive,
                    ]}
                  >
                    Movements ({movementLogs.length})
                  </Text>
                </Pressable>
              </View>

              {historyTab === 'sales' ? (
                salesHistory.length === 0 ? (
                  <Text style={styles.emptyCardText}>
                    No sales transactions found for this period
                  </Text>
                ) : (
                  <View style={styles.listGap}>
                    {salesHistory.map((sale) => (
                      <View key={sale.sale_id} style={styles.listRowItem}>
                        <View style={{ flex: 1 }}>
                          <Text style={styles.rowPrimary} numberOfLines={1}>
                            {sale.product_name}
                            {sale.variant_name ? ` · ${sale.variant_name}` : ''}
                          </Text>
                          <Text style={styles.rowSecondary} numberOfLines={1}>
                            {sale.customer_name} · Qty {sale.quantity} ·{' '}
                            {formatShortDate(sale.sale_date)}
                          </Text>
                        </View>
                        <Text style={styles.rowAmount}>
                          {formatCurrency(sale.total_amount)}
                        </Text>
                      </View>
                    ))}
                  </View>
                )
              ) : movementLogs.length === 0 ? (
                <Text style={styles.emptyCardText}>
                  No inventory movement logs found for this period
                </Text>
              ) : (
                <View style={styles.listGap}>
                  {movementLogs.map((log, idx) => (
                    <View
                      key={`${log.item_name}-${log.timestamp}-${idx}`}
                      style={styles.listRowItem}
                    >
                      <View style={{ flex: 1 }}>
                        <Text style={styles.rowPrimary} numberOfLines={1}>
                          {log.item_name}
                          {log.variant_name ? ` · ${log.variant_name}` : ''}
                        </Text>
                        <Text style={styles.rowSecondary} numberOfLines={1}>
                          {log.op_type} by {log.user_name} ·{' '}
                          {formatShortDate(log.timestamp)}
                        </Text>
                      </View>
                      <View style={styles.qtyBadge}>
                        <Text style={styles.qtyBadgeText}>
                          {log.quantity > 0 ? `+${log.quantity}` : log.quantity}
                        </Text>
                      </View>
                    </View>
                  ))}
                </View>
              )}
            </View>

            {/* Top Selling Items Card (GET /reports/top-selling) */}
            <View style={styles.sectionCard}>
              <View style={styles.sectionTitleRow}>
                <Ionicons name="pie-chart-outline" size={17} color="#2563EB" />
                <Text style={styles.sectionCardTitle}>Top Selling Items</Text>
              </View>
              <Text style={styles.sectionSubCaption}>
                Best performers (the past {selectedDays} days)
              </Text>

              {topSelling.length === 0 ? (
                <View style={styles.emptyIconBlock}>
                  <Ionicons name="cube-outline" size={26} color="#CBD5E1" />
                  <Text style={styles.emptyCardSubText}>
                    No sales in this period
                  </Text>
                </View>
              ) : (
                <View style={styles.listGap}>
                  {topSelling.map((item, idx) => (
                    <View
                      key={`${item.item_name}-${item.variant_name}-${idx}`}
                      style={styles.listRowItem}
                    >
                      <View style={styles.rankBadge}>
                        <Text style={styles.rankBadgeText}>{idx + 1}</Text>
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.rowPrimary} numberOfLines={1}>
                          {item.item_name}
                          {item.variant_name ? ` · ${item.variant_name}` : ''}
                        </Text>
                        <Text style={styles.rowSecondary}>
                          {item.total_quantity} units · {item.sales_count} sales
                        </Text>
                      </View>
                      <Text style={styles.rowAmount}>
                        {formatCurrency(item.total_revenue)}
                      </Text>
                    </View>
                  ))}
                </View>
              )}
            </View>

            {/* Location Utilization Card (GET /storage-points) */}
            <View style={styles.sectionCard}>
              <View style={styles.sectionCardHeader}>
                <View style={[styles.kpiIconBox, { backgroundColor: '#F1F5F9' }]}>
                  <Ionicons
                    name="bar-chart-outline"
                    size={18}
                    color="#475569"
                  />
                </View>
                <Pressable
                  onPress={() => router.push('/(tabs)/inventory/storage-points')}
                  hitSlop={8}
                >
                  <Ionicons name="arrow-up-outline" size={18} color="#94A3B8" style={{ transform: [{ rotate: '45deg' }] }} />
                </Pressable>
              </View>

              <Text style={[styles.sectionCardTitle, { marginTop: 10 }]}>
                Location Utilization
              </Text>
              <Text style={styles.sectionSubCaption}>
                Compare warehouse efficiency levels.
              </Text>

              {locations.length === 0 ? (
                <Text style={styles.emptyCardText}>
                  No storage locations found.
                </Text>
              ) : (
                <View style={[styles.listGap, { marginTop: 10 }]}>
                  {locations.map((loc) => {
                    const pct = Math.min(
                      100,
                      Math.round((loc.total_units / maxLocationUnits) * 100)
                    );
                    return (
                      <View key={loc.id} style={styles.utilItem}>
                        <View style={styles.utilHeaderRow}>
                          <Text style={styles.rowPrimary}>{loc.name}</Text>
                          <Text style={styles.rowSecondary}>
                            {loc.total_units.toLocaleString('en-US')} units ·{' '}
                            {loc.items_stored} items
                          </Text>
                        </View>
                        <View style={styles.progressTrack}>
                          <View
                            style={[
                              styles.progressFill,
                              { width: `${pct}%` },
                            ]}
                          />
                        </View>
                      </View>
                    );
                  })}
                </View>
              )}
            </View>
          </>
        )}
      </ScrollView>

      {/* Location Picker Modal */}
      <Modal
        visible={locationModalVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setLocationModalVisible(false)}
      >
        <Pressable
          style={styles.modalOverlay}
          onPress={() => setLocationModalVisible(false)}
        >
          <View style={styles.pickerSheet}>
            <Text style={styles.pickerTitle}>Select Location</Text>
            <Pressable
              style={[
                styles.pickerOption,
                selectedLocationId === 'all' && styles.pickerOptionActive,
              ]}
              onPress={() => {
                setSelectedLocationId('all');
                setLocationModalVisible(false);
              }}
            >
              <Text style={styles.pickerOptionText}>All Locations</Text>
              {selectedLocationId === 'all' && (
                <Ionicons name="checkmark" size={16} color="#2563EB" />
              )}
            </Pressable>

            {locations.map((loc) => (
              <Pressable
                key={loc.id}
                style={[
                  styles.pickerOption,
                  selectedLocationId === loc.id && styles.pickerOptionActive,
                ]}
                onPress={() => {
                  setSelectedLocationId(loc.id);
                  setLocationModalVisible(false);
                }}
              >
                <Text style={styles.pickerOptionText}>{loc.name}</Text>
                {selectedLocationId === loc.id && (
                  <Ionicons name="checkmark" size={16} color="#2563EB" />
                )}
              </Pressable>
            ))}
          </View>
        </Pressable>
      </Modal>

      {/* Date Range Picker Modal */}
      <Modal
        visible={daysModalVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setDaysModalVisible(false)}
      >
        <Pressable
          style={styles.modalOverlay}
          onPress={() => setDaysModalVisible(false)}
        >
          <View style={styles.pickerSheet}>
            <Text style={styles.pickerTitle}>Select Time Range</Text>
            {DAY_OPTIONS.map((opt) => (
              <Pressable
                key={opt.days}
                style={[
                  styles.pickerOption,
                  selectedDays === opt.days && styles.pickerOptionActive,
                ]}
                onPress={() => {
                  setSelectedDays(opt.days);
                  setDaysModalVisible(false);
                }}
              >
                <Text style={styles.pickerOptionText}>{opt.label}</Text>
                {selectedDays === opt.days && (
                  <Ionicons name="checkmark" size={16} color="#2563EB" />
                )}
              </Pressable>
            ))}
          </View>
        </Pressable>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: '#F8FAFC',
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 18,
    paddingVertical: 12,
    backgroundColor: '#F8FAFC',
  },
  backBtn: {
    width: 34,
    height: 34,
    alignItems: 'center',
    justifyContent: 'center',
  },
  topBarTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: '#0F172A',
    textAlign: 'center',
  },
  exportChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 10,
    paddingHorizontal: 10,
    height: 32,
  },
  exportChipText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#0F172A',
  },
  scrollContent: {
    paddingHorizontal: 16,
    paddingTop: 4,
    paddingBottom: 48,
    gap: 12,
  },
  pageHeading: {
    fontSize: 18,
    fontWeight: '700',
    color: '#0F172A',
  },
  pageSubtext: {
    fontSize: 12,
    color: '#64748B',
    marginTop: -8,
  },
  filtersRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 2,
  },
  filterPill: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 999,
    paddingHorizontal: 12,
    height: 38,
    gap: 6,
  },
  filterPillText: {
    flex: 1,
    fontSize: 12,
    fontWeight: '500',
    color: '#0F172A',
  },
  kpiCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: 16,
    gap: 14,
  },
  kpiIconBox: {
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  kpiLabel: {
    fontSize: 11,
    fontWeight: '600',
    color: '#64748B',
    letterSpacing: 0.4,
  },
  kpiValue: {
    fontSize: 20,
    fontWeight: '700',
    color: '#0F172A',
    marginTop: 2,
  },
  kpiSub: {
    fontSize: 11,
    color: '#64748B',
    marginTop: 2,
  },
  sectionCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: 16,
  },
  sectionCardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  sectionTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  sectionCardTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: '#0F172A',
  },
  sectionHint: {
    fontSize: 11,
    color: '#64748B',
  },
  sectionSubCaption: {
    fontSize: 12,
    color: '#64748B',
    marginTop: 3,
  },
  segmentRow: {
    flexDirection: 'row',
    backgroundColor: '#F1F5F9',
    borderRadius: 10,
    padding: 3,
    marginTop: 12,
    marginBottom: 8,
  },
  segmentBtn: {
    flex: 1,
    height: 30,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  segmentBtnActive: {
    backgroundColor: '#FFFFFF',
  },
  segmentBtnText: {
    fontSize: 12,
    fontWeight: '500',
    color: '#64748B',
  },
  segmentBtnTextActive: {
    fontWeight: '700',
    color: '#0F172A',
  },
  emptyCardText: {
    fontSize: 12,
    color: '#64748B',
    textAlign: 'center',
    paddingVertical: 28,
  },
  emptyIconBlock: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 26,
    gap: 6,
  },
  emptyCardSubText: {
    fontSize: 12,
    color: '#64748B',
  },
  listGap: {
    marginTop: 6,
    gap: 10,
  },
  listRowItem: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
    gap: 10,
  },
  rowPrimary: {
    fontSize: 13,
    fontWeight: '600',
    color: '#0F172A',
  },
  rowSecondary: {
    fontSize: 11,
    color: '#64748B',
    marginTop: 2,
  },
  rowAmount: {
    fontSize: 13,
    fontWeight: '700',
    color: '#0F172A',
  },
  qtyBadge: {
    backgroundColor: '#EFF6FF',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
  },
  qtyBadgeText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#2563EB',
  },
  rankBadge: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: '#EFF6FF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  rankBadgeText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#2563EB',
  },
  utilItem: {
    gap: 6,
  },
  utilHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  progressTrack: {
    height: 6,
    borderRadius: 999,
    backgroundColor: '#E2E8F0',
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    borderRadius: 999,
    backgroundColor: '#2563EB',
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.4)',
    justifyContent: 'center',
    padding: 24,
  },
  pickerSheet: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 16,
    gap: 4,
  },
  pickerTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: '#0F172A',
    marginBottom: 8,
  },
  pickerOption: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 11,
    paddingHorizontal: 10,
    borderRadius: 10,
  },
  pickerOptionActive: {
    backgroundColor: '#EFF6FF',
  },
  pickerOptionText: {
    fontSize: 13,
    fontWeight: '500',
    color: '#0F172A',
  },
});