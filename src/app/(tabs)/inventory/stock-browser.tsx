import SearchField from '@/components/search-field';
import SectionHeader from '@/components/section-header';
import SectionHeading from '@/components/section-heading';
import { apiRequest, downloadAndShareExport } from '@/constants/api';
import { Ionicons } from '@expo/vector-icons';
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Modal,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

type ViewMode = 'batch' | 'aggregated';

type Measurement = {
  id: string;
  name: string;
  quantity: number;
  remainder?: number;
};

type StockApiRecord = {
  id: string;
  variant_batch_map: string;
  variant: {
    id: string;
    name: string;
  };
  category: string;
  location: {
    id: string;
    name: string;
  };
  total_value: number;
  base_measurement: Measurement;
  bulk_measurement: Measurement;
  with_receipt: boolean;
  supplier_name?: string;
  ethiopian_date?: string;
};

type FilterOption = {
  id: string;
  label: string;
};

export default function StockBrowserScreen() {
  const [viewMode, setViewMode] = useState<ViewMode>('aggregated');
  const [stocks, setStocks] = useState<StockApiRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [error, setError] = useState('');

  const [selectedCategory, setSelectedCategory] = useState<FilterOption>({
    id: '',
    label: 'All categories',
  });
  const [selectedLocation, setSelectedLocation] = useState<FilterOption>({
    id: '',
    label: 'All locations',
  });
  const [selectedVariant, setSelectedVariant] = useState<FilterOption>({
    id: '',
    label: 'All variants',
  });

  const [activeFilter, setActiveFilter] = useState<
    'category' | 'location' | 'variant' | null
  >(null);

  const buildStockQuery = useCallback(() => {
    const queryParts = [`view=${encodeURIComponent(viewMode)}`];

    if (selectedCategory.id) {
      queryParts.push(`category=${encodeURIComponent(selectedCategory.id)}`);
    }
    if (selectedLocation.id) {
      queryParts.push(`location_id=${encodeURIComponent(selectedLocation.id)}`);
    }
    if (selectedVariant.id) {
      queryParts.push(`variant_id=${encodeURIComponent(selectedVariant.id)}`);
    }

    return queryParts.join('&');
  }, [viewMode, selectedCategory.id, selectedLocation.id, selectedVariant.id]);

  const fetchStocks = useCallback(
    async (isRefresh = false) => {
      try {
        if (isRefresh) {
          setRefreshing(true);
        } else {
          setLoading(true);
        }
        setError('');

        const response = await apiRequest(
          `/stock?${buildStockQuery()}`,
          'GET'
        );

        const data = response?.data;
        if (Array.isArray(data)) {
          setStocks(data);
        } else {
          setStocks([]);
        }
      } catch (err) {
        setError(
          err instanceof Error ? err.message : 'Could not load stock list.'
        );
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [buildStockQuery]
  );

  useEffect(() => {
    fetchStocks();
  }, [fetchStocks]);

  const categoryOptions = useMemo<FilterOption[]>(() => {
    const unique = Array.from(
      new Set(stocks.map((item) => item.category).filter(Boolean))
    );
    const list: FilterOption[] = [
      { id: '', label: 'All categories' },
      ...unique.map((cat) => ({ id: cat, label: cat })),
    ];
    if (
      selectedCategory.id &&
      !list.some((opt) => opt.id === selectedCategory.id)
    ) {
      list.push(selectedCategory);
    }
    return list;
  }, [stocks, selectedCategory]);

  const locationOptions = useMemo<FilterOption[]>(() => {
    const map = new Map<string, string>();
    stocks.forEach((item) => {
      if (item.location?.id) {
        map.set(item.location.id, item.location.name);
      }
    });
    const list: FilterOption[] = [
      { id: '', label: 'All locations' },
      ...Array.from(map.entries()).map(([id, label]) => ({ id, label })),
    ];
    if (
      selectedLocation.id &&
      !list.some((opt) => opt.id === selectedLocation.id)
    ) {
      list.push(selectedLocation);
    }
    return list;
  }, [stocks, selectedLocation]);

  const variantOptions = useMemo<FilterOption[]>(() => {
    const map = new Map<string, string>();
    stocks.forEach((item) => {
      if (item.variant?.id) {
        map.set(item.variant.id, item.variant.name.trim());
      }
    });
    const list: FilterOption[] = [
      { id: '', label: 'All variants' },
      ...Array.from(map.entries()).map(([id, label]) => ({ id, label })),
    ];
    if (
      selectedVariant.id &&
      !list.some((opt) => opt.id === selectedVariant.id)
    ) {
      list.push(selectedVariant);
    }
    return list;
  }, [stocks, selectedVariant]);

  const uniqueVariantsCount = useMemo(
    () =>
      new Set(stocks.map((item) => item.variant?.id || item.variant?.name))
        .size,
    [stocks]
  );

  const getFilterOptions = (): FilterOption[] => {
    if (activeFilter === 'category') return categoryOptions;
    if (activeFilter === 'location') return locationOptions;
    if (activeFilter === 'variant') return variantOptions;
    return [];
  };

  const handleSelectOption = (option: FilterOption) => {
    if (activeFilter === 'category') setSelectedCategory(option);
    if (activeFilter === 'location') setSelectedLocation(option);
    if (activeFilter === 'variant') setSelectedVariant(option);
    setActiveFilter(null);
  };

  const formatCurrency = (amount: number) =>
    `ETB ${(amount ?? 0).toLocaleString('en-US', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })}`;

  const formatBaseMeasurement = (base?: Measurement) => {
    if (!base) return '0';
    return `${base.quantity} ${base.name}`;
  };

  const formatBulkMeasurement = (bulk?: Measurement) => {
    if (!bulk) return '0';
    const remainderText =
      typeof bulk.remainder === 'number' && bulk.remainder > 0
        ? ` (+${bulk.remainder})`
        : '';
    return `${bulk.quantity} ${bulk.name}${remainderText}`;
  };

  // GET /stock/export (downloads binary or CSV file and opens native Share sheet)
  const handleExportCsv = async () => {
    if (exporting) return;

    try {
      setExporting(true);
      await downloadAndShareExport(
        `/stock/export?${buildStockQuery()}`,
        `stock-export-${viewMode}.csv`
      );
    } catch (err) {
      Alert.alert(
        'Export failed',
        err instanceof Error ? err.message : 'Could not export stock report.'
      );
    } finally {
      setExporting(false);
    }
  };

  return (
    <SafeAreaView style={styles.container}>
      <SectionHeader
        title="Inventory Pro"
        rightIcon="download-outline"
        onRightPress={handleExportCsv}
      />

      <SectionHeading
        title="Stock Management"
        subtitle="Receive new inventory and manage stock inflow."
      />

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.scrollContent}
        keyboardShouldPersistTaps="handled"
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => fetchStocks(true)}
            tintColor="#2563EB"
          />
        }
      >
        {/* Search Bar */}
        <View style={styles.searchSection}>
          <SearchField />
        </View>

        {/* 3 Filter Dropdown Pills */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.filterRow}
        >
          <Pressable
            style={[
              styles.filterPill,
              selectedCategory.id !== '' && styles.filterPillActive,
            ]}
            onPress={() => setActiveFilter('category')}
          >
            <Text
              style={[
                styles.filterPillText,
                selectedCategory.id !== '' && styles.filterPillTextActive,
              ]}
            >
              {selectedCategory.label}
            </Text>
            <Ionicons
              name="chevron-down"
              size={14}
              color={selectedCategory.id !== '' ? '#2563EB' : '#0F172A'}
            />
          </Pressable>

          <Pressable
            style={[
              styles.filterPill,
              selectedLocation.id !== '' && styles.filterPillActive,
            ]}
            onPress={() => setActiveFilter('location')}
          >
            <Text
              style={[
                styles.filterPillText,
                selectedLocation.id !== '' && styles.filterPillTextActive,
              ]}
            >
              {selectedLocation.label}
            </Text>
            <Ionicons
              name="chevron-down"
              size={14}
              color={selectedLocation.id !== '' ? '#2563EB' : '#0F172A'}
            />
          </Pressable>

          <Pressable
            style={[
              styles.filterPill,
              selectedVariant.id !== '' && styles.filterPillActive,
            ]}
            onPress={() => setActiveFilter('variant')}
          >
            <Text
              style={[
                styles.filterPillText,
                selectedVariant.id !== '' && styles.filterPillTextActive,
              ]}
            >
              {selectedVariant.label}
            </Text>
            <Ionicons
              name="chevron-down"
              size={14}
              color={selectedVariant.id !== '' ? '#2563EB' : '#0F172A'}
            />
          </Pressable>
        </ScrollView>

        {/* Summary Card + Batch / Aggregated Toggle */}
        <View style={styles.summaryToggleRow}>
          <View style={styles.summaryCard}>
            <Text style={styles.summaryLocation} numberOfLines={1}>
              {selectedLocation.label}
            </Text>
            <Text style={styles.summaryCount}>{uniqueVariantsCount}</Text>
            <Text style={styles.summaryLabel}>Unique Variants</Text>
          </View>

          <View style={styles.segmentedControl}>
            <Pressable
              style={[
                styles.segmentButton,
                viewMode === 'batch' && styles.segmentButtonActive,
              ]}
              onPress={() => setViewMode('batch')}
            >
              <Text
                style={[
                  styles.segmentText,
                  viewMode === 'batch' && styles.segmentTextActive,
                ]}
              >
                Batch
              </Text>
            </Pressable>

            <Pressable
              style={[
                styles.segmentButton,
                viewMode === 'aggregated' && styles.segmentButtonActive,
              ]}
              onPress={() => setViewMode('aggregated')}
            >
              <Text
                style={[
                  styles.segmentText,
                  viewMode === 'aggregated' && styles.segmentTextActive,
                ]}
              >
                Aggregated
              </Text>
            </Pressable>
          </View>
        </View>

        {/* Compact Stock Cards List */}
        <View style={styles.cardsList}>
          {loading ? (
            <ActivityIndicator
              size="large"
              color="#2563EB"
              style={{ marginTop: 32 }}
            />
          ) : error ? (
            <View style={styles.errorBox}>
              <Text style={styles.errorText}>{error}</Text>
              <Pressable
                style={styles.retryBtn}
                onPress={() => fetchStocks()}
              >
                <Text style={styles.retryBtnText}>Retry</Text>
              </Pressable>
            </View>
          ) : stocks.length === 0 ? (
            <Text style={styles.emptyText}>
              No stock records match the selected filters.
            </Text>
          ) : (
            stocks.map((item, idx) => (
              <View key={`${item.id}-${idx}`} style={styles.stockCard}>
                {/* Single-Line Header: Variant + Inline Pill | Value */}
                <View style={styles.cardHeader}>
                  <View style={styles.cardHeaderLeft}>
                    <Text style={styles.variantTitle} numberOfLines={1}>
                      {(
                        item.variant?.name ||
                        item.variant_batch_map ||
                        'Unnamed'
                      ).trim()}
                    </Text>
                    <View style={styles.categoryBadge}>
                      <Text style={styles.categoryBadgeText}>
                        {item.category}
                      </Text>
                    </View>
                  </View>

                  <View style={styles.cardHeaderRight}>
                    <Text style={styles.totalValueLabel}>Value</Text>
                    <Text style={styles.totalValueAmount}>
                      {formatCurrency(item.total_value)}
                    </Text>
                  </View>
                </View>

                <View style={styles.cardDivider} />

                {/* Compact 2x2 Metrics Grid */}
                <View style={styles.metricsGrid}>
                  <View style={styles.metricRow}>
                    <View style={styles.metricColLeft}>
                      <Text style={styles.metricLabel}>Base Qty</Text>
                      <Text style={styles.metricValue}>
                        {formatBaseMeasurement(item.base_measurement)}
                      </Text>
                    </View>

                    <View style={styles.metricColRight}>
                      <Text style={styles.metricLabel}>Bulk Qty</Text>
                      <Text style={styles.metricValue}>
                        {formatBulkMeasurement(item.bulk_measurement)}
                      </Text>
                    </View>
                  </View>

                  <View style={styles.metricRow}>
                    <View style={styles.metricColLeft}>
                      <Text style={styles.metricLabel}>Supplier</Text>
                      <Text style={styles.metricValue} numberOfLines={1}>
                        {item.supplier_name || 'N/A'}
                      </Text>
                    </View>

                    <View style={styles.metricColRight}>
                      <Text style={styles.metricLabel}>Location</Text>
                      <Text style={styles.metricValue} numberOfLines={1}>
                        {item.location?.name || 'N/A'}
                      </Text>
                    </View>
                  </View>
                </View>
              </View>
            ))
          )}
        </View>
      </ScrollView>

      {/* Filter Selection Modal */}
      <Modal
        visible={activeFilter !== null}
        transparent
        animationType="fade"
        onRequestClose={() => setActiveFilter(null)}
      >
        <Pressable
          style={styles.modalBackdrop}
          onPress={() => setActiveFilter(null)}
        >
          <View style={styles.modalSheet}>
            <Text style={styles.modalTitle}>
              Filter by{' '}
              {activeFilter === 'category'
                ? 'Category'
                : activeFilter === 'location'
                  ? 'Location'
                  : 'Variant'}
            </Text>

            {getFilterOptions().map((option) => {
              const isSelected =
                (activeFilter === 'category' &&
                  selectedCategory.id === option.id) ||
                (activeFilter === 'location' &&
                  selectedLocation.id === option.id) ||
                (activeFilter === 'variant' &&
                  selectedVariant.id === option.id);

              return (
                <Pressable
                  key={option.id || option.label}
                  style={[
                    styles.modalOption,
                    isSelected && styles.modalOptionSelected,
                  ]}
                  onPress={() => handleSelectOption(option)}
                >
                  <Text
                    style={[
                      styles.modalOptionText,
                      isSelected && styles.modalOptionTextSelected,
                    ]}
                  >
                    {option.label}
                  </Text>
                  {isSelected && (
                    <Ionicons name="checkmark" size={18} color="#2563EB" />
                  )}
                </Pressable>
              );
            })}
          </View>
        </Pressable>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F8FAFC',
  },
  scrollContent: {
    paddingBottom: 110,
  },
  searchSection: {
    paddingHorizontal: 20,
    marginTop: 8,
  },
  filterRow: {
    paddingHorizontal: 20,
    paddingTop: 12,
    gap: 8,
  },
  filterPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 999,
    paddingVertical: 6,
    paddingHorizontal: 12,
  },
  filterPillActive: {
    backgroundColor: '#EFF6FF',
    borderColor: '#93C5FD',
  },
  filterPillText: {
    fontSize: 12,
    fontWeight: '500',
    color: '#0F172A',
  },
  filterPillTextActive: {
    color: '#2563EB',
    fontWeight: '600',
  },
  summaryToggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    marginTop: 14,
    gap: 12,
  },
  summaryCard: {
    flex: 1,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 14,
    paddingVertical: 10,
    paddingHorizontal: 14,
  },
  summaryLocation: {
    fontSize: 12,
    fontWeight: '500',
    color: '#0F172A',
  },
  summaryCount: {
    fontSize: 22,
    fontWeight: '700',
    color: '#0F172A',
    marginVertical: 2,
  },
  summaryLabel: {
    fontSize: 11,
    color: '#64748B',
  },
  segmentedControl: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F1F5F9',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 12,
    padding: 4,
  },
  segmentButton: {
    paddingVertical: 8,
    paddingHorizontal: 14,
    borderRadius: 8,
  },
  segmentButtonActive: {
    backgroundColor: '#2563EB',
  },
  segmentText: {
    fontSize: 13,
    fontWeight: '500',
    color: '#64748B',
  },
  segmentTextActive: {
    color: '#FFFFFF',
    fontWeight: '600',
  },
  cardsList: {
    paddingHorizontal: 20,
    marginTop: 12,
    gap: 8,
  },
  emptyText: {
    textAlign: 'center',
    color: '#64748B',
    marginTop: 24,
    fontSize: 14,
  },
  errorBox: {
    alignItems: 'center',
    marginTop: 24,
    gap: 10,
  },
  errorText: {
    color: '#DC2626',
    fontSize: 13,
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
  stockCard: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  cardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
  },
  cardHeaderLeft: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  variantTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: '#0F172A',
    flexShrink: 1,
  },
  categoryBadge: {
    backgroundColor: '#EFF6FF',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 999,
  },
  categoryBadgeText: {
    fontSize: 10,
    fontWeight: '600',
    color: '#2563EB',
  },
  cardHeaderRight: {
    alignItems: 'flex-end',
  },
  totalValueLabel: {
    fontSize: 10,
    color: '#64748B',
  },
  totalValueAmount: {
    fontSize: 13,
    fontWeight: '700',
    color: '#0F172A',
  },
  cardDivider: {
    height: 1,
    backgroundColor: '#F1F5F9',
    marginVertical: 7,
  },
  metricsGrid: {
    gap: 6,
  },
  metricRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  metricColLeft: {
    flex: 1,
  },
  metricColRight: {
    flex: 1,
    alignItems: 'flex-start',
    paddingLeft: 18,
  },
  metricLabel: {
    fontSize: 10,
    color: '#64748B',
  },
  metricValue: {
    fontSize: 12,
    fontWeight: '600',
    color: '#0F172A',
    marginTop: 1,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.4)',
    justifyContent: 'center',
    padding: 24,
  },
  modalSheet: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 18,
    gap: 6,
  },
  modalTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: '#0F172A',
    marginBottom: 8,
  },
  modalOption: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 12,
    paddingHorizontal: 12,
    borderRadius: 10,
  },
  modalOptionSelected: {
    backgroundColor: '#EFF6FF',
  },
  modalOptionText: {
    fontSize: 14,
    color: '#334155',
  },
  modalOptionTextSelected: {
    color: '#2563EB',
    fontWeight: '600',
  },
});