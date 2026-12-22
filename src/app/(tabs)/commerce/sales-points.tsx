import FloatingCreateButton from '@/components/floating-create-button';
import SectionHeader from '@/components/section-header';
import SectionHeading from '@/components/section-heading';
import { apiRequest } from '@/constants/api';
import { Ionicons } from '@expo/vector-icons';
import * as FileSystem from 'expo-file-system/legacy';
import * as Sharing from 'expo-sharing';
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
    ActivityIndicator,
    Alert,
    Keyboard,
    KeyboardAvoidingView,
    Modal,
    Platform,
    Pressable,
    RefreshControl,
    ScrollView,
    StyleSheet,
    Switch,
    Text,
    TextInput,
    TouchableWithoutFeedback,
    View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import * as XLSX from 'xlsx';

type SalesPoint = {
  id: string;
  name: string;
  address: string;
  isInclusive: boolean;
  itemsStored: number;
  totalUnits: number;
  totalMoney: number;
};

type SortMode = 'name_asc' | 'name_desc' | 'money_desc';

const formatCurrency = (val: number): string =>
  (Number.isFinite(val) ? val : 0).toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });

export default function SalesPointsScreen() {
  const [salesPoints, setSalesPoints] = useState<SalesPoint[]>([]);
  const [totalSalesPointMoney, setTotalSalesPointMoney] = useState<number>(0);

  const [searchQuery, setSearchQuery] = useState('');
  const [sortMode, setSortMode] = useState<SortMode>('name_asc');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [error, setError] = useState('');

  // Add / Edit Modal State (POST /sales-points & PATCH /sales-points/{id})
  const [formVisible, setFormVisible] = useState(false);
  const [editingPoint, setEditingPoint] = useState<SalesPoint | null>(null);
  const [nameInput, setNameInput] = useState('');
  const [addressInput, setAddressInput] = useState('');
  const [isInclusiveInput, setIsInclusiveInput] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  const fetchSalesPoints = useCallback(async (isRefresh = false) => {
    try {
      if (isRefresh) {
        setRefreshing(true);
      } else {
        setLoading(true);
      }
      setError('');

      const res = await apiRequest('/sales-points', 'GET');
      const dataObj = res?.data ?? res;

      const rawList: any[] = Array.isArray(dataObj?.data)
        ? dataObj.data
        : Array.isArray(dataObj)
          ? dataObj
          : [];

      const mapped: SalesPoint[] = rawList.map((item: any, idx: number) => ({
        id: String(item?.id || `sp-${idx + 1}`),
        name: String(item?.name || 'Unnamed Location').trim(),
        address: String(item?.address || '').trim(),
        isInclusive:
          item?.is_inclusive !== undefined ? Boolean(item.is_inclusive) : true,
        itemsStored: Number(item?.items_stored ?? 0) || 0,
        totalUnits: Number(item?.total_units ?? 0) || 0,
        totalMoney: Number(item?.total_money ?? 0) || 0,
      }));

      setSalesPoints(mapped);

      const apiTotal = Number(dataObj?.total_sales_point_money);
      if (Number.isFinite(apiTotal)) {
        setTotalSalesPointMoney(apiTotal);
      } else {
        setTotalSalesPointMoney(
          mapped.reduce((sum, sp) => sum + sp.totalMoney, 0)
        );
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Could not load sales locations.'
      );
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    fetchSalesPoints();
  }, [fetchSalesPoints]);

  const filteredAndSortedPoints = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const filtered = q
      ? salesPoints.filter(
          (sp) =>
            sp.name.toLowerCase().includes(q) ||
            sp.address.toLowerCase().includes(q)
        )
      : [...salesPoints];

    filtered.sort((a, b) => {
      if (sortMode === 'name_asc') return a.name.localeCompare(b.name);
      if (sortMode === 'name_desc') return b.name.localeCompare(a.name);
      return b.totalMoney - a.totalMoney;
    });

    return filtered;
  }, [salesPoints, searchQuery, sortMode]);

  const cycleSortMode = () => {
    setSortMode((prev) =>
      prev === 'name_asc'
        ? 'name_desc'
        : prev === 'name_desc'
          ? 'money_desc'
          : 'name_asc'
    );
  };

  const sortLabel =
    sortMode === 'name_asc'
      ? 'Name A-Z'
      : sortMode === 'name_desc'
        ? 'Name Z-A'
        : 'Highest Value';

  // Export to real .xlsx Excel workbook
  const handleExportExcel = useCallback(async () => {
    if (exporting) return;

    if (filteredAndSortedPoints.length === 0) {
      Alert.alert('Nothing to Export', 'No sales locations available.');
      return;
    }

    try {
      setExporting(true);

      const sheetRows = filteredAndSortedPoints.map((sp) => ({
        ID: sp.id,
        'Location Name': sp.name,
        Address: sp.address || '—',
        'Inclusive Storage': sp.isInclusive ? 'Yes' : 'No',
        'Items Stored': sp.itemsStored,
        'Total Units': sp.totalUnits,
        'Total Money (ETB)': sp.totalMoney,
      }));

      sheetRows.push({
        ID: '',
        'Location Name': 'TOTAL SALES POINT MONEY',
        Address: '',
        'Inclusive Storage': '',
        'Items Stored': filteredAndSortedPoints.reduce(
          (sum, sp) => sum + sp.itemsStored,
          0
        ),
        'Total Units': filteredAndSortedPoints.reduce(
          (sum, sp) => sum + sp.totalUnits,
          0
        ),
        'Total Money (ETB)': totalSalesPointMoney,
      });

      const worksheet = XLSX.utils.json_to_sheet(sheetRows);
      worksheet['!cols'] = [
        { wch: 38 }, // ID
        { wch: 24 }, // Location Name
        { wch: 26 }, // Address
        { wch: 18 }, // Inclusive Storage
        { wch: 14 }, // Items Stored
        { wch: 14 }, // Total Units
        { wch: 20 }, // Total Money (ETB)
      ];

      const workbook = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(workbook, worksheet, 'Sales Locations');

      const base64Workbook = XLSX.write(workbook, {
        type: 'base64',
        bookType: 'xlsx',
      });

      const dateStamp = new Date().toISOString().slice(0, 10);
      const directory =
        FileSystem.cacheDirectory || FileSystem.documentDirectory;
      if (!directory) {
        throw new Error('Device storage directory is unavailable.');
      }

      const fileUri = `${directory}sales-locations-${dateStamp}.xlsx`;
      await FileSystem.writeAsStringAsync(fileUri, base64Workbook, {
        encoding: FileSystem.EncodingType.Base64,
      });

      const canShare = await Sharing.isAvailableAsync();
      if (!canShare) {
        Alert.alert(
          'Export Saved',
          `Excel file saved to: ${fileUri}`
        );
        return;
      }

      await Sharing.shareAsync(fileUri, {
        mimeType:
          'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        dialogTitle: 'Export Sales Locations (.xlsx)',
        UTI: 'com.microsoft.excel.xlsx',
      });
    } catch (err) {
      Alert.alert(
        'Excel Export Failed',
        err instanceof Error ? err.message : 'Could not export Excel file.'
      );
    } finally {
      setExporting(false);
    }
  }, [exporting, filteredAndSortedPoints, totalSalesPointMoney]);

  // Open Add Modal (POST /sales-points)
  const openCreateModal = () => {
    setEditingPoint(null);
    setNameInput('');
    setAddressInput('');
    setIsInclusiveInput(true);
    setFormVisible(true);
  };

  // Open Edit Modal (PATCH /sales-points/{id})
  const openEditModal = (point: SalesPoint) => {
    setEditingPoint(point);
    setNameInput(point.name);
    setAddressInput(point.address);
    setIsInclusiveInput(point.isInclusive);
    setFormVisible(true);
  };

  const closeFormModal = () => {
    if (submitting) return;
    Keyboard.dismiss();
    setFormVisible(false);
    setEditingPoint(null);
  };

  const handleSaveLocation = async () => {
    Keyboard.dismiss();

    const trimmedName = nameInput.trim();
    const trimmedAddress = addressInput.trim();

    if (!trimmedName) {
      Alert.alert('Location Name Required', 'Please enter a location name.');
      return;
    }

    if (!editingPoint && !trimmedAddress) {
      Alert.alert('Address Required', 'Please enter the full address.');
      return;
    }

    try {
      setSubmitting(true);

      if (editingPoint) {
        await apiRequest(
          `/sales-points/${encodeURIComponent(editingPoint.id)}`,
          'PATCH',
          {
            name: trimmedName,
            is_inclusive: isInclusiveInput,
          }
        );
        Alert.alert('Updated', 'Sales location updated successfully.');
      } else {
        await apiRequest('/sales-points', 'POST', {
          name: trimmedName,
          address: trimmedAddress,
          is_inclusive: isInclusiveInput,
        });
        Alert.alert('Created', 'Sales location created successfully.');
      }

      setFormVisible(false);
      setEditingPoint(null);
      await fetchSalesPoints(false);
    } catch (err) {
      Alert.alert(
        editingPoint ? 'Update Failed' : 'Create Failed',
        err instanceof Error ? err.message : 'Could not save sales location.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  // DELETE /sales-points/{id}
  const handleDeleteLocation = (point: SalesPoint) => {
    Alert.alert(
      'Delete Sales Location',
      `Are you sure you want to delete "${point.name}"? Locations with associated transactions cannot be deleted.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            try {
              await apiRequest(
                `/sales-points/${encodeURIComponent(point.id)}`,
                'DELETE'
              );
              await fetchSalesPoints(false);
              Alert.alert('Deleted', 'Sales location deleted successfully.');
            } catch (err) {
              Alert.alert(
                'Delete Failed',
                err instanceof Error
                  ? err.message
                  : 'Could not delete sales location.'
              );
            }
          },
        },
      ]
    );
  };

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.headerWrapper}>
        <SectionHeader title="Inventory Pro" />
        <Pressable
          style={styles.headerExportBtn}
          onPress={handleExportExcel}
          disabled={exporting}
          hitSlop={8}
          accessibilityLabel="Export sales locations to Excel"
        >
          {exporting ? (
            <ActivityIndicator size="small" color="#2563EB" />
          ) : (
            <Ionicons name="download-outline" size={20} color="#0F172A" />
          )}
        </Pressable>
      </View>

      <SectionHeading
        title="Sales Locations"
        subtitle="Manage sales points and distribution centers."
      />

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.scrollContent}
        keyboardShouldPersistTaps="handled"
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => fetchSalesPoints(true)}
            tintColor="#2563EB"
          />
        }
      >
        {/* Total Sales Point Money Summary Card */}
        <View style={styles.summarySection}>
          <View style={styles.summaryCard}>
            <Text style={styles.summaryTitle}>Total Sales Point Money</Text>
            <Text style={styles.summaryAmount}>
              ETB {formatCurrency(totalSalesPointMoney)}
            </Text>
            <Text style={styles.summarySubtitle}>
              Across all sales locations
            </Text>
          </View>
        </View>

        {/* Search + Sort Row */}
        <View style={styles.filterRow}>
          <View style={styles.searchBox}>
            <Ionicons name="search" size={16} color="#0F172A" />
            <TextInput
              style={styles.searchInput}
              placeholder="Search locations..."
              placeholderTextColor="#94A3B8"
              value={searchQuery}
              onChangeText={setSearchQuery}
            />
          </View>

          <Pressable style={styles.sortBtn} onPress={cycleSortMode}>
            <Text style={styles.sortBtnText}>{sortLabel}</Text>
            <Ionicons name="swap-vertical" size={14} color="#334155" />
          </Pressable>
        </View>

        {/* Sales Locations List */}
        <View style={styles.cardsSection}>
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
                onPress={() => fetchSalesPoints()}
              >
                <Text style={styles.retryBtnText}>Retry</Text>
              </Pressable>
            </View>
          ) : filteredAndSortedPoints.length === 0 ? (
            <Text style={styles.emptyText}>No sales locations found.</Text>
          ) : (
            filteredAndSortedPoints.map((point) => (
              <View key={point.id} style={styles.locationCard}>
                {/* Card Header: Pin Icon + Name/Subtitle + Edit/Delete */}
                <View style={styles.cardTopRow}>
                  <View style={styles.pinBadge}>
                    <Ionicons
                      name="location-outline"
                      size={18}
                      color="#2563EB"
                    />
                  </View>

                  <View style={styles.cardTitleBlock}>
                    <Text style={styles.locationName}>{point.name}</Text>
                    <Text style={styles.locationSub} numberOfLines={1}>
                      {point.address
                        ? `${point.address} • ${point.isInclusive ? 'Inclusive' : 'Exclusive'}`
                        : `Sales Point • ${point.isInclusive ? 'Inclusive' : 'Exclusive'}`}
                    </Text>
                  </View>

                  <View style={styles.cardActionIcons}>
                    <Pressable
                      style={styles.iconActionBtn}
                      onPress={() => openEditModal(point)}
                      hitSlop={8}
                    >
                      <Ionicons
                        name="pencil-outline"
                        size={17}
                        color="#2563EB"
                      />
                    </Pressable>

                    <Pressable
                      style={styles.iconActionBtn}
                      onPress={() => handleDeleteLocation(point)}
                      hitSlop={8}
                    >
                      <Ionicons
                        name="trash-outline"
                        size={17}
                        color="#DC2626"
                      />
                    </Pressable>
                  </View>
                </View>

                {/* Metrics Box: ITEMS STORED | TOTAL UNITS | TOTAL MONEY */}
                <View style={styles.metricsBox}>
                  <View style={styles.metricCol}>
                    <Text style={styles.metricLabel}>ITEMS STORED</Text>
                    <Text style={styles.metricValue}>{point.itemsStored}</Text>
                  </View>

                  <View style={styles.metricCol}>
                    <Text style={styles.metricLabel}>TOTAL UNITS</Text>
                    <Text style={styles.metricValue}>{point.totalUnits}</Text>
                  </View>

                  <View style={[styles.metricCol, { alignItems: 'flex-end' }]}>
                    <Text style={styles.metricLabel}>TOTAL MONEY</Text>
                    <Text style={styles.metricMoneyValue}>
                      ETB {formatCurrency(point.totalMoney)}
                    </Text>
                  </View>
                </View>
              </View>
            ))
          )}
        </View>
      </ScrollView>

      {/* Floating + Add Location Button */}
      <FloatingCreateButton title="Add Location" onPress={openCreateModal} />

      {/* Add / Edit Sales Location Screen Modal */}
      <Modal
        visible={formVisible}
        animationType="slide"
        onRequestClose={closeFormModal}
      >
        <SafeAreaView style={styles.modalScreen}>
          <KeyboardAvoidingView
            style={{ flex: 1 }}
            behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          >
            <TouchableWithoutFeedback onPress={Keyboard.dismiss}>
              <View style={{ flex: 1 }}>
                <View style={styles.modalTopBar}>
                  <Pressable
                    onPress={closeFormModal}
                    style={styles.backBtn}
                    disabled={submitting}
                  >
                    <Ionicons name="arrow-back" size={22} color="#0F172A" />
                  </Pressable>
                  <Text style={styles.modalBrandTitle}>Inventory Pro</Text>
                </View>

                <ScrollView
                  contentContainerStyle={styles.modalScrollBody}
                  keyboardShouldPersistTaps="handled"
                  showsVerticalScrollIndicator={false}
                >
                  <Text style={styles.modalHeading}>
                    {editingPoint
                      ? 'Edit Sales Location'
                      : 'Add New Sales Location'}
                  </Text>

                  <Text style={styles.inputLabel}>Location Name</Text>
                  <TextInput
                    style={styles.textInput}
                    placeholder="Enter Location Name"
                    placeholderTextColor="#94A3B8"
                    value={nameInput}
                    onChangeText={setNameInput}
                    editable={!submitting}
                  />

                  {!editingPoint && (
                    <>
                      <Text style={styles.inputLabel}>Address</Text>
                      <TextInput
                        style={styles.textInput}
                        placeholder="Enter Full Address"
                        placeholderTextColor="#94A3B8"
                        value={addressInput}
                        onChangeText={setAddressInput}
                        editable={!submitting}
                      />
                    </>
                  )}

                  <View style={styles.switchCard}>
                    <View style={{ flex: 1, paddingRight: 12 }}>
                      <Text style={styles.switchTitle}>Inclusive Storage</Text>
                      <Text style={styles.switchSubtitle}>
                        Enable this if the sales point is inclusive.
                      </Text>
                    </View>
                    <Switch
                      value={isInclusiveInput}
                      onValueChange={setIsInclusiveInput}
                      disabled={submitting}
                      trackColor={{ false: '#CBD5E1', true: '#2563EB' }}
                      thumbColor="#FFFFFF"
                    />
                  </View>
                </ScrollView>

                <View style={styles.modalFooterRow}>
                  <Pressable
                    style={styles.cancelFooterBtn}
                    onPress={closeFormModal}
                    disabled={submitting}
                  >
                    <Text style={styles.cancelFooterText}>Cancel</Text>
                  </Pressable>

                  <Pressable
                    style={[
                      styles.saveFooterBtn,
                      submitting && { opacity: 0.65 },
                    ]}
                    onPress={handleSaveLocation}
                    disabled={submitting}
                  >
                    {submitting ? (
                      <ActivityIndicator color="#FFFFFF" />
                    ) : (
                      <Text style={styles.saveFooterText}>Save Location</Text>
                    )}
                  </Pressable>
                </View>
              </View>
            </TouchableWithoutFeedback>
          </KeyboardAvoidingView>
        </SafeAreaView>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F8FAFC',
  },
  headerWrapper: {
    position: 'relative',
    justifyContent: 'center',
  },
  headerExportBtn: {
    position: 'absolute',
    right: 20,
    padding: 6,
    borderRadius: 8,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  scrollContent: {
    paddingBottom: 150,
  },
  summarySection: {
    paddingHorizontal: 20,
    marginTop: 6,
  },
  summaryCard: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 14,
    padding: 14,
    alignSelf: 'flex-start',
    minWidth: 210,
  },
  summaryTitle: {
    fontSize: 12,
    fontWeight: '600',
    color: '#334155',
  },
  summaryAmount: {
    fontSize: 20,
    fontWeight: '800',
    color: '#0F172A',
    marginTop: 4,
  },
  summarySubtitle: {
    fontSize: 11,
    color: '#64748B',
    marginTop: 2,
  },
  filterRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 20,
    marginTop: 14,
    gap: 10,
  },
  searchBox: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 10,
    paddingHorizontal: 12,
    height: 40,
    gap: 8,
  },
  searchInput: {
    flex: 1,
    fontSize: 13,
    color: '#0F172A',
  },
  sortBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 10,
    paddingHorizontal: 12,
    height: 40,
    gap: 6,
  },
  sortBtnText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#0F172A',
  },
  cardsSection: {
    paddingHorizontal: 20,
    marginTop: 14,
    gap: 12,
  },
  emptyText: {
    textAlign: 'center',
    color: '#64748B',
    marginTop: 28,
    fontSize: 14,
  },
  errorBox: {
    alignItems: 'center',
    marginTop: 28,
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
  locationCard: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 14,
    padding: 14,
    gap: 12,
  },
  cardTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  pinBadge: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: '#EFF6FF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardTitleBlock: {
    flex: 1,
  },
  locationName: {
    fontSize: 15,
    fontWeight: '700',
    color: '#0F172A',
  },
  locationSub: {
    fontSize: 12,
    color: '#64748B',
    marginTop: 2,
  },
  cardActionIcons: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  iconActionBtn: {
    padding: 4,
  },
  metricsBox: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    backgroundColor: '#F8FAFC',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderWidth: 1,
    borderColor: '#F1F5F9',
  },
  metricCol: {
    gap: 4,
  },
  metricLabel: {
    fontSize: 10,
    fontWeight: '700',
    color: '#64748B',
    letterSpacing: 0.4,
  },
  metricValue: {
    fontSize: 14,
    fontWeight: '700',
    color: '#0F172A',
  },
  metricMoneyValue: {
    fontSize: 14,
    fontWeight: '800',
    color: '#0F172A',
  },
  modalScreen: {
    flex: 1,
    backgroundColor: '#FFFFFF',
  },
  modalTopBar: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
    gap: 12,
  },
  backBtn: {
    padding: 4,
  },
  modalBrandTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: '#0F172A',
  },
  modalScrollBody: {
    padding: 20,
  },
  modalHeading: {
    fontSize: 20,
    fontWeight: '800',
    color: '#0F172A',
    marginBottom: 18,
  },
  inputLabel: {
    fontSize: 13,
    fontWeight: '600',
    color: '#0F172A',
    marginBottom: 6,
  },
  textInput: {
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 10,
    paddingHorizontal: 14,
    height: 44,
    fontSize: 14,
    color: '#0F172A',
    backgroundColor: '#FFFFFF',
    marginBottom: 16,
  },
  switchCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 12,
    padding: 14,
    marginTop: 4,
    backgroundColor: '#FFFFFF',
  },
  switchTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: '#0F172A',
  },
  switchSubtitle: {
    fontSize: 12,
    color: '#64748B',
    marginTop: 2,
  },
  modalFooterRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingVertical: 14,
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
    gap: 16,
  },
  cancelFooterBtn: {
    flex: 1,
    height: 42,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#FFFFFF',
  },
  cancelFooterText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#334155',
  },
  saveFooterBtn: {
    flex: 1.3,
    height: 42,
    borderRadius: 10,
    backgroundColor: '#2563EB',
    alignItems: 'center',
    justifyContent: 'center',
  },
  saveFooterText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#FFFFFF',
  },
});