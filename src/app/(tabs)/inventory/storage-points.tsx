import FloatingCreateButton from '@/components/floating-create-button';
import SectionHeader from '@/components/section-header';
import SectionHeading from '@/components/section-heading';
import { apiRequest } from '@/constants/api';
import { Ionicons } from '@expo/vector-icons';
import * as FileSystem from 'expo-file-system/legacy';
import { useLocalSearchParams } from 'expo-router';
import * as Sharing from 'expo-sharing';
import {
  ComponentRef,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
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

type StorageLocation = {
  id: string;
  name: string;
  type?: string;
  address?: string;
  is_inclusive: boolean;
  items_stored: number;
  total_units: number;
  total_money: number;
};

type LocationVariantEntry = {
  id: string;
  name: string;
  sku?: string;
  baseQty: number;
  baseUnitName: string;
  bulkQty?: number;
  bulkUnitName?: string;
};

type SortField = 'name' | 'items' | 'units' | 'money';

export default function StoragePointsScreen() {
  const { openCreate } = useLocalSearchParams<{ openCreate?: string }>();
  const handledOpenCreateRef = useRef(false);

  const [locations, setLocations] = useState<StorageLocation[]>([]);
  const [serverTotalMoney, setServerTotalMoney] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [exporting, setExporting] = useState(false);

  const [searchQuery, setSearchQuery] = useState('');
  const [sortField, setSortField] = useState<SortField>('name');
  const [sortAsc, setSortAsc] = useState(true);
  const [pageSize, setPageSize] = useState(10);
  const [page, setPage] = useState(1);

  // Add Location Modal (POST /storage-points)
  const [addModalVisible, setAddModalVisible] = useState(false);
  const [newName, setNewName] = useState('');
  const [newAddress, setNewAddress] = useState('');
  const [newIsInclusive, setNewIsInclusive] = useState(true);
  const [saving, setSaving] = useState(false);
  const addressInputRef = useRef<ComponentRef<typeof TextInput>>(null);

  // Action Menu Modal (Edit / Delete / View Variants)
  const [menuLocation, setMenuLocation] = useState<StorageLocation | null>(
    null
  );

  // Edit Location Modal (PATCH /storage-points/{id})
  const [editModalVisible, setEditModalVisible] = useState(false);
  const [editingLocation, setEditingLocation] =
    useState<StorageLocation | null>(null);
  const [editName, setEditName] = useState('');
  const [editIsInclusive, setEditIsInclusive] = useState(true);
  const [updating, setUpdating] = useState(false);

  // Location Variants Preview Modal (GET /locations/{id}/variants)
  const [variantsModalVisible, setVariantsModalVisible] = useState(false);
  const [selectedLocation, setSelectedLocation] =
    useState<StorageLocation | null>(null);
  const [locationVariants, setLocationVariants] = useState<
    LocationVariantEntry[]
  >([]);
  const [loadingVariants, setLoadingVariants] = useState(false);

  const fetchLocations = useCallback(async (isRefresh = false) => {
    try {
      if (isRefresh) {
        setRefreshing(true);
      } else {
        setLoading(true);
      }

      const response = await apiRequest('/storage-points', 'GET');
      const payload = response?.data;

      const list = Array.isArray(payload?.data)
        ? payload.data
        : Array.isArray(payload)
          ? payload
          : [];

      setLocations(
        list.map((loc: any) => ({
          id: loc.id,
          name: loc.name || 'Unnamed Location',
          type: loc.type || 'Storage Point',
          address: loc.address ?? '',
          is_inclusive: loc.is_inclusive ?? true,
          items_stored: Number(loc.items_stored ?? 0),
          total_units: Number(loc.total_units ?? 0),
          total_money: Number(loc.total_money ?? 0),
        }))
      );

      if (typeof payload?.total_storage_point_money === 'number') {
        setServerTotalMoney(payload.total_storage_point_money);
      } else {
        setServerTotalMoney(null);
      }
    } catch (error) {
      Alert.alert(
        'Error',
        error instanceof Error
          ? error.message
          : 'Could not load storage locations.'
      );
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    fetchLocations();
  }, [fetchLocations]);

  const openAddLocationModal = useCallback(() => {
    setNewName('');
    setNewAddress('');
    setNewIsInclusive(true);
    setAddModalVisible(true);
  }, []);

  useEffect(() => {
    if (openCreate === '1' && !handledOpenCreateRef.current) {
      handledOpenCreateRef.current = true;
      openAddLocationModal();
    } else if (openCreate !== '1') {
      handledOpenCreateRef.current = false;
    }
  }, [openCreate, openAddLocationModal]);

  const handleSortPress = (field: SortField) => {
    if (sortField === field) {
      setSortAsc((prev) => !prev);
    } else {
      setSortField(field);
      setSortAsc(true);
    }
    setPage(1);
  };

  const filteredAndSorted = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();

    const filtered = locations.filter((loc) => {
      if (!q) return true;
      return (
        loc.name.toLowerCase().includes(q) ||
        (loc.address ?? '').toLowerCase().includes(q)
      );
    });

    return [...filtered].sort((a, b) => {
      let comparison = 0;
      if (sortField === 'name') {
        comparison = a.name.localeCompare(b.name);
      } else if (sortField === 'items') {
        comparison = a.items_stored - b.items_stored;
      } else if (sortField === 'units') {
        comparison = a.total_units - b.total_units;
      } else if (sortField === 'money') {
        comparison = a.total_money - b.total_money;
      }
      return sortAsc ? comparison : -comparison;
    });
  }, [locations, searchQuery, sortField, sortAsc]);

  const totalPages = Math.max(
    1,
    Math.ceil(filteredAndSorted.length / pageSize)
  );
  const safePage = Math.min(page, totalPages);
  const startIndex = (safePage - 1) * pageSize;
  const paginatedLocations = filteredAndSorted.slice(
    startIndex,
    startIndex + pageSize
  );

  const totalStorageMoney = useMemo(() => {
    if (serverTotalMoney !== null) return serverTotalMoney;
    return locations.reduce((acc, loc) => acc + (loc.total_money || 0), 0);
  }, [locations, serverTotalMoney]);

  const formatMoney = (value: number) =>
    value.toLocaleString('en-US', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    });

  // Client-side Excel (.xlsx) Export
  const handleExportLocations = async () => {
    if (exporting) return;

    if (filteredAndSorted.length === 0) {
      Alert.alert(
        'Nothing to Export',
        'There are no storage locations to export.'
      );
      return;
    }

    try {
      setExporting(true);

      const rows = filteredAndSorted.map((loc) => ({
        'Location Name': loc.name,
        Address: loc.address || '',
        'Inclusive in Totals': loc.is_inclusive ? 'Yes' : 'No',
        'Items Stored': loc.items_stored,
        'Total Units': loc.total_units,
        'Total Money (ETB)': loc.total_money,
      }));

      const worksheet = XLSX.utils.json_to_sheet(rows);
      worksheet['!cols'] = [
        { wch: 24 },
        { wch: 28 },
        { wch: 18 },
        { wch: 14 },
        { wch: 14 },
        { wch: 20 },
      ];

      const workbook = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(workbook, worksheet, 'Storage Locations');

      const base64Data = XLSX.write(workbook, {
        type: 'base64',
        bookType: 'xlsx',
      });

      const cacheDir =
        FileSystem.cacheDirectory || FileSystem.documentDirectory || '';
      const fileUri = `${cacheDir}storage-locations-${Date.now()}.xlsx`;

      await FileSystem.writeAsStringAsync(fileUri, base64Data, {
        encoding: FileSystem.EncodingType.Base64,
      });

      if (await Sharing.isAvailableAsync()) {
        await Sharing.shareAsync(fileUri, {
          mimeType:
            'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
          dialogTitle: 'Export Storage Locations',
          UTI: 'com.microsoft.excel.xlsx',
        });
      } else {
        Alert.alert('Export Ready', `Saved to ${fileUri}`);
      }
    } catch (error) {
      Alert.alert(
        'Export failed',
        error instanceof Error
          ? error.message
          : 'Could not export storage locations.'
      );
    } finally {
      setExporting(false);
    }
  };

  // GET /locations/{id}/variants
  const handleOpenLocationVariants = async (loc: StorageLocation) => {
    setSelectedLocation(loc);
    setLocationVariants([]);
    setVariantsModalVisible(true);

    try {
      setLoadingVariants(true);
      const res = await apiRequest(
        `/locations/${encodeURIComponent(loc.id)}/variants`,
        'GET'
      );

      const rawList = Array.isArray(res?.data)
        ? res.data
        : Array.isArray(res?.data?.data)
          ? res.data.data
          : [];

      const normalized: LocationVariantEntry[] = rawList.map(
        (entry: any, idx: number) => {
          const variantObj = entry.variant ?? entry;
          const baseMeas =
            entry.base_measurement ??
            entry.unit_of_measures?.base_measurement ??
            variantObj?.unit_of_measures?.base_measurement;
          const bulkMeas =
            entry.bulk_measurement ??
            entry.unit_of_measures?.bulk_measurement ??
            variantObj?.unit_of_measures?.bulk_measurement;

          const baseQty = Number(
            baseMeas?.quantity ?? entry.quantity ?? entry.stock_quantity ?? 0
          );
          const bulkQty =
            typeof bulkMeas?.quantity === 'number'
              ? bulkMeas.quantity
              : undefined;

          return {
            id: variantObj?.id || entry.id || `var-${idx}`,
            name: (variantObj?.name || entry.name || 'Unnamed Variant').trim(),
            sku: variantObj?.sku || entry.sku || '',
            baseQty,
            baseUnitName: baseMeas?.name || 'units',
            bulkQty,
            bulkUnitName: bulkMeas?.name,
          };
        }
      );

      setLocationVariants(normalized);
    } catch (error) {
      Alert.alert(
        'Error',
        error instanceof Error
          ? error.message
          : 'Could not load variants for this location.'
      );
    } finally {
      setLoadingVariants(false);
    }
  };

  // POST /storage-points
  const handleCreateLocation = async () => {
    Keyboard.dismiss();

    if (!newName.trim()) {
      Alert.alert('Missing Name', 'Please enter a storage location name.');
      return;
    }
    if (!newAddress.trim()) {
      Alert.alert(
        'Missing Address',
        'Please enter an address for this storage location.'
      );
      return;
    }

    try {
      setSaving(true);
      await apiRequest('/storage-points', 'POST', {
        name: newName.trim(),
        address: newAddress.trim(),
        is_inclusive: newIsInclusive,
      });
      setAddModalVisible(false);
      setNewName('');
      setNewAddress('');
      setNewIsInclusive(true);
      await fetchLocations();
    } catch (error) {
      Alert.alert(
        'Error',
        error instanceof Error ? error.message : 'Could not create location.'
      );
    } finally {
      setSaving(false);
    }
  };

  // Open Edit Modal
  const openEditLocation = (loc: StorageLocation) => {
    setEditingLocation(loc);
    setEditName(loc.name);
    setEditIsInclusive(loc.is_inclusive ?? true);
    setEditModalVisible(true);
  };

  // PATCH /storage-points/{id}
  const handleUpdateLocation = async () => {
    Keyboard.dismiss();

    if (!editingLocation) return;
    if (!editName.trim()) {
      Alert.alert('Missing Name', 'Please enter a storage location name.');
      return;
    }

    try {
      setUpdating(true);
      await apiRequest(
        `/storage-points/${encodeURIComponent(editingLocation.id)}`,
        'PATCH',
        {
          name: editName.trim(),
          is_inclusive: editIsInclusive,
        }
      );
      setEditModalVisible(false);
      setEditingLocation(null);
      await fetchLocations();
    } catch (error) {
      Alert.alert(
        'Update Failed',
        error instanceof Error ? error.message : 'Could not update location.'
      );
    } finally {
      setUpdating(false);
    }
  };

  // DELETE /storage-points/{id}
  const confirmDeleteLocation = (loc: StorageLocation) => {
    Alert.alert(
      'Delete Storage Location',
      `Are you sure you want to delete "${loc.name}"? Locations with existing transactions cannot be deleted.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            try {
              await apiRequest(
                `/storage-points/${encodeURIComponent(loc.id)}`,
                'DELETE'
              );
              await fetchLocations();
            } catch (error) {
              Alert.alert(
                'Delete Failed',
                error instanceof Error
                  ? error.message
                  : 'Could not delete storage location.'
              );
            }
          },
        },
      ]
    );
  };

  const renderSortPill = (label: string, field: SortField) => {
    const active = sortField === field;

    return (
      <Pressable
        key={field}
        style={[styles.sortPill, active && styles.sortPillActive]}
        onPress={() => handleSortPress(field)}
      >
        <Text
          style={[styles.sortPillText, active && styles.sortPillTextActive]}
        >
          {label}
        </Text>
        <Text style={[styles.sortArrow, active && styles.sortPillTextActive]}>
          {active ? (sortAsc ? '↑' : '↓') : '↕'}
        </Text>
      </Pressable>
    );
  };

  return (
    <SafeAreaView style={styles.container}>
      <SectionHeader
        title="Inventory Pro"
        rightIcon="download-outline"
        onRightPress={handleExportLocations}
      />

      <SectionHeading
        title="Storage Locations"
        subtitle="Manage warehouses, shelves, and internal zones."
      />

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.scrollContent}
        keyboardShouldPersistTaps="handled"
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => fetchLocations(true)}
            tintColor="#2563EB"
          />
        }
      >
        {/* KPI Card: Total Storage Point Money */}
        <View style={styles.kpiCard}>
          <Text style={styles.kpiLabel}>Total Storage Point Money</Text>
          <Text style={styles.kpiAmount}>
            ETB {formatMoney(totalStorageMoney)}
          </Text>
          <Text style={styles.kpiSubtext}>Across all storage locations</Text>
        </View>

        {/* Search Input */}
        <View style={styles.searchSection}>
          <View style={styles.searchBox}>
            <Ionicons name="search" size={16} color="#0F172A" />
            <TextInput
              style={styles.searchInput}
              placeholder="Search storage location"
              placeholderTextColor="#94A3B8"
              value={searchQuery}
              onChangeText={(text) => {
                setSearchQuery(text);
                setPage(1);
              }}
            />
          </View>
        </View>

        {/* Outer Container Card (Sort + List + Pagination) */}
        <View style={styles.listCardWrapper}>
          {/* Sort Bar */}
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.sortRow}
          >
            <Text style={styles.sortLabel}>SORT</Text>
            {renderSortPill('Name', 'name')}
            {renderSortPill('Items', 'items')}
            {renderSortPill('Units', 'units')}
            {renderSortPill('Money', 'money')}
          </ScrollView>

          <View style={styles.sectionDivider} />

          {/* Location Items */}
          {loading ? (
            <ActivityIndicator
              size="large"
              color="#2563EB"
              style={{ marginVertical: 30 }}
            />
          ) : paginatedLocations.length === 0 ? (
            <Text style={styles.emptyText}>No storage locations found.</Text>
          ) : (
            paginatedLocations.map((loc, index) => (
              <View
                key={loc.id}
                style={[
                  styles.locationItem,
                  index === paginatedLocations.length - 1 && {
                    borderBottomWidth: 0,
                  },
                ]}
              >
                {/* Header Row */}
                <Pressable
                  style={styles.locationHeader}
                  onPress={() => handleOpenLocationVariants(loc)}
                >
                  <View style={styles.pinBadge}>
                    <Ionicons
                      name="location-outline"
                      size={18}
                      color="#2563EB"
                    />
                  </View>

                  <View style={styles.locationTitleCol}>
                    <View style={styles.nameBadgeRow}>
                      <Text style={styles.locationName}>{loc.name}</Text>
                      {!loc.is_inclusive && (
                        <View style={styles.exclusiveChip}>
                          <Text style={styles.exclusiveChipText}>
                            Excluded
                          </Text>
                        </View>
                      )}
                    </View>
                    <Text style={styles.locationMeta}>
                      {loc.type || 'Storage Point'} ·{' '}
                      {loc.address?.trim()
                        ? loc.address
                        : 'No address provided'}
                    </Text>
                  </View>

                  <Pressable
                    onPress={() => setMenuLocation(loc)}
                    hitSlop={10}
                    style={styles.menuBtn}
                  >
                    <Ionicons
                      name="ellipsis-horizontal"
                      size={18}
                      color="#64748B"
                    />
                  </Pressable>
                </Pressable>

                {/* 3-Column Metrics Strip */}
                <View style={styles.metricsStrip}>
                  <View style={styles.metricCol}>
                    <Text style={styles.metricHeader}>ITEMS STORED</Text>
                    <Text style={styles.metricValue}>{loc.items_stored}</Text>
                  </View>

                  <View style={styles.metricVerticalDivider} />

                  <View style={styles.metricCol}>
                    <Text style={styles.metricHeader}>TOTAL UNITS</Text>
                    <Text style={styles.metricValue}>{loc.total_units}</Text>
                  </View>

                  <View style={styles.metricVerticalDivider} />

                  <View style={styles.metricColWide}>
                    <Text style={styles.metricHeaderRight}>TOTAL MONEY</Text>
                    <Text style={styles.metricValueRight}>
                      ETB {formatMoney(loc.total_money)}
                    </Text>
                  </View>
                </View>
              </View>
            ))
          )}

          {/* Pagination Footer */}
          <View style={styles.paginationFooter}>
            <Text style={styles.paginationText}>
              Showing{' '}
              <Text style={styles.boldNum}>
                {filteredAndSorted.length === 0 ? 0 : startIndex + 1}
              </Text>{' '}
              to{' '}
              <Text style={styles.boldNum}>
                {Math.min(startIndex + pageSize, filteredAndSorted.length)}
              </Text>{' '}
              of <Text style={styles.boldNum}>{filteredAndSorted.length}</Text>
            </Text>

            <View style={styles.paginationControls}>
              <Pressable
                style={styles.pageSizePill}
                onPress={() =>
                  setPageSize((prev) => (prev === 10 ? 20 : 10))
                }
              >
                <Text style={styles.pageSizeText}>{pageSize}</Text>
                <Ionicons name="chevron-down" size={12} color="#475569" />
              </Pressable>

              <Pressable
                style={styles.pageArrowBtn}
                disabled={safePage <= 1}
                onPress={() => setPage((p) => Math.max(1, p - 1))}
              >
                <Ionicons
                  name="chevron-back"
                  size={14}
                  color={safePage <= 1 ? '#CBD5E1' : '#475569'}
                />
              </Pressable>

              <Text style={styles.pageIndicator}>
                {safePage} / {totalPages}
              </Text>

              <Pressable
                style={styles.pageArrowBtn}
                disabled={safePage >= totalPages}
                onPress={() => setPage((p) => Math.min(totalPages, p + 1))}
              >
                <Ionicons
                  name="chevron-forward"
                  size={14}
                  color={safePage >= totalPages ? '#CBD5E1' : '#475569'}
                />
              </Pressable>
            </View>
          </View>
        </View>
      </ScrollView>

      {/* Reusable Floating Create Button */}
      <FloatingCreateButton
        title="Add Location"
        onPress={openAddLocationModal}
      />

      {/* Location Action Menu Modal (•••) */}
      <Modal
        visible={menuLocation !== null}
        transparent
        animationType="fade"
        onRequestClose={() => setMenuLocation(null)}
      >
        <Pressable
          style={styles.modalOverlay}
          onPress={() => setMenuLocation(null)}
        >
          <View style={styles.modalBox}>
            <Text style={styles.modalTitle}>{menuLocation?.name}</Text>

            <Pressable
              style={styles.actionMenuItem}
              onPress={() => {
                const target = menuLocation;
                setMenuLocation(null);
                if (target) handleOpenLocationVariants(target);
              }}
            >
              <Ionicons name="cube-outline" size={18} color="#2563EB" />
              <Text style={styles.actionMenuText}>View Stock Variants</Text>
            </Pressable>

            <Pressable
              style={styles.actionMenuItem}
              onPress={() => {
                const target = menuLocation;
                setMenuLocation(null);
                if (target) openEditLocation(target);
              }}
            >
              <Ionicons name="create-outline" size={18} color="#0F172A" />
              <Text style={styles.actionMenuText}>Edit Location</Text>
            </Pressable>

            <Pressable
              style={styles.actionMenuItem}
              onPress={() => {
                const target = menuLocation;
                setMenuLocation(null);
                if (target) confirmDeleteLocation(target);
              }}
            >
              <Ionicons name="trash-outline" size={18} color="#DC2626" />
              <Text style={[styles.actionMenuText, { color: '#DC2626' }]}>
                Delete Location
              </Text>
            </Pressable>

            <Pressable
              style={styles.cancelBtn}
              onPress={() => setMenuLocation(null)}
            >
              <Text style={styles.cancelBtnText}>Cancel</Text>
            </Pressable>
          </View>
        </Pressable>
      </Modal>

      {/* Add Location Modal (POST /storage-points) */}
      <Modal
        visible={addModalVisible}
        transparent
        animationType="fade"
        onRequestClose={() => {
          if (!saving) setAddModalVisible(false);
        }}
      >
        <KeyboardAvoidingView
          style={styles.modalOverlay}
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        >
          <TouchableWithoutFeedback onPress={Keyboard.dismiss}>
            <View style={styles.keyboardDismissLayer}>
              <ScrollView
                contentContainerStyle={styles.modalScrollCenter}
                keyboardShouldPersistTaps="handled"
                showsVerticalScrollIndicator={false}
              >
                <View style={styles.modalBox}>
                  <Text style={styles.modalTitle}>Add Storage Location</Text>

                  <Text style={styles.inputLabel}>Location Name *</Text>
                  <TextInput
                    style={styles.modalInput}
                    placeholder="e.g. Main Warehouse"
                    placeholderTextColor="#94A3B8"
                    value={newName}
                    onChangeText={setNewName}
                    editable={!saving}
                    returnKeyType="next"
                    onSubmitEditing={() => addressInputRef.current?.focus()}
                  />

                  <Text style={styles.inputLabel}>Address *</Text>
                  <TextInput
                    ref={addressInputRef}
                    style={styles.modalInput}
                    placeholder="e.g. Bole Sub-city"
                    placeholderTextColor="#94A3B8"
                    value={newAddress}
                    onChangeText={setNewAddress}
                    editable={!saving}
                    returnKeyType="done"
                    onSubmitEditing={Keyboard.dismiss}
                  />

                  <View style={styles.switchRow}>
                    <View style={{ flex: 1, paddingRight: 10 }}>
                      <Text style={styles.switchTitle}>
                        Inclusive in Org Totals
                      </Text>
                      <Text style={styles.switchSub}>
                        Count stock in this location toward organizational
                        totals
                      </Text>
                    </View>
                    <Switch
                      value={newIsInclusive}
                      onValueChange={setNewIsInclusive}
                      disabled={saving}
                      trackColor={{ false: '#CBD5E1', true: '#93C5FD' }}
                      thumbColor={newIsInclusive ? '#2563EB' : '#F8FAFC'}
                    />
                  </View>

                  <Pressable
                    style={[styles.primaryBtn, saving && { opacity: 0.6 }]}
                    onPress={handleCreateLocation}
                    disabled={saving}
                  >
                    {saving ? (
                      <ActivityIndicator color="#FFFFFF" />
                    ) : (
                      <Text style={styles.primaryBtnText}>Create Location</Text>
                    )}
                  </Pressable>

                  <Pressable
                    style={styles.cancelBtn}
                    onPress={() => {
                      Keyboard.dismiss();
                      setAddModalVisible(false);
                    }}
                    disabled={saving}
                  >
                    <Text style={styles.cancelBtnText}>Cancel</Text>
                  </Pressable>
                </View>
              </ScrollView>
            </View>
          </TouchableWithoutFeedback>
        </KeyboardAvoidingView>
      </Modal>

      {/* Edit Location Modal (PATCH /storage-points/{id}) */}
      <Modal
        visible={editModalVisible}
        transparent
        animationType="fade"
        onRequestClose={() => {
          if (!updating) setEditModalVisible(false);
        }}
      >
        <KeyboardAvoidingView
          style={styles.modalOverlay}
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        >
          <TouchableWithoutFeedback onPress={Keyboard.dismiss}>
            <View style={styles.keyboardDismissLayer}>
              <ScrollView
                contentContainerStyle={styles.modalScrollCenter}
                keyboardShouldPersistTaps="handled"
                showsVerticalScrollIndicator={false}
              >
                <View style={styles.modalBox}>
                  <Text style={styles.modalTitle}>Edit Storage Location</Text>

                  <Text style={styles.inputLabel}>Location Name *</Text>
                  <TextInput
                    style={styles.modalInput}
                    placeholder="e.g. Main Warehouse"
                    placeholderTextColor="#94A3B8"
                    value={editName}
                    onChangeText={setEditName}
                    editable={!updating}
                    returnKeyType="done"
                    onSubmitEditing={Keyboard.dismiss}
                  />

                  <View style={styles.switchRow}>
                    <View style={{ flex: 1, paddingRight: 10 }}>
                      <Text style={styles.switchTitle}>
                        Inclusive in Org Totals
                      </Text>
                      <Text style={styles.switchSub}>
                        Count stock in this location toward organizational
                        totals
                      </Text>
                    </View>
                    <Switch
                      value={editIsInclusive}
                      onValueChange={setEditIsInclusive}
                      disabled={updating}
                      trackColor={{ false: '#CBD5E1', true: '#93C5FD' }}
                      thumbColor={editIsInclusive ? '#2563EB' : '#F8FAFC'}
                    />
                  </View>

                  <Pressable
                    style={[styles.primaryBtn, updating && { opacity: 0.6 }]}
                    onPress={handleUpdateLocation}
                    disabled={updating}
                  >
                    {updating ? (
                      <ActivityIndicator color="#FFFFFF" />
                    ) : (
                      <Text style={styles.primaryBtnText}>Save Changes</Text>
                    )}
                  </Pressable>

                  <Pressable
                    style={styles.cancelBtn}
                    onPress={() => {
                      Keyboard.dismiss();
                      setEditModalVisible(false);
                    }}
                    disabled={updating}
                  >
                    <Text style={styles.cancelBtnText}>Cancel</Text>
                  </Pressable>
                </View>
              </ScrollView>
            </View>
          </TouchableWithoutFeedback>
        </KeyboardAvoidingView>
      </Modal>

      {/* Location Variants Modal (GET /locations/{id}/variants) */}
      <Modal
        visible={variantsModalVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setVariantsModalVisible(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalBox}>
            <Text style={styles.modalTitle}>
              {selectedLocation?.name} — Stock Variants
            </Text>

            {loadingVariants ? (
              <ActivityIndicator
                color="#2563EB"
                style={{ marginVertical: 20 }}
              />
            ) : locationVariants.length === 0 ? (
              <Text style={styles.emptyVariantsText}>
                No variants stored in this location yet.
              </Text>
            ) : (
              <ScrollView
                style={styles.variantsScroll}
                showsVerticalScrollIndicator={false}
              >
                {locationVariants.map((v, idx) => (
                  <View
                    key={v.id}
                    style={[
                      styles.variantPreviewRow,
                      idx === locationVariants.length - 1 && {
                        borderBottomWidth: 0,
                      },
                    ]}
                  >
                    <View style={{ flex: 1, paddingRight: 8 }}>
                      <Text style={styles.variantPreviewName}>{v.name}</Text>
                      {v.sku ? (
                        <Text style={styles.variantPreviewSku}>
                          SKU: {v.sku}
                        </Text>
                      ) : null}
                    </View>

                    <View style={{ alignItems: 'flex-end' }}>
                      <Text style={styles.variantPreviewQty}>
                        {v.baseQty} {v.baseUnitName}
                      </Text>
                      {typeof v.bulkQty === 'number' && v.bulkUnitName ? (
                        <Text style={styles.variantPreviewBulk}>
                          {v.bulkQty} {v.bulkUnitName}
                        </Text>
                      ) : null}
                    </View>
                  </View>
                ))}
              </ScrollView>
            )}

            <Pressable
              style={styles.primaryBtn}
              onPress={() => setVariantsModalVisible(false)}
            >
              <Text style={styles.primaryBtnText}>Close</Text>
            </Pressable>
          </View>
        </View>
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
    paddingBottom: 150,
  },
  kpiCard: {
    marginHorizontal: 20,
    marginTop: 10,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 14,
    padding: 16,
  },
  kpiLabel: {
    fontSize: 12,
    color: '#475569',
    fontWeight: '500',
  },
  kpiAmount: {
    fontSize: 24,
    fontWeight: '700',
    color: '#0F172A',
    marginTop: 6,
  },
  kpiSubtext: {
    fontSize: 11,
    color: '#94A3B8',
    marginTop: 4,
  },
  searchSection: {
    paddingHorizontal: 20,
    marginTop: 12,
  },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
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
  listCardWrapper: {
    marginHorizontal: 20,
    marginTop: 12,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 16,
    paddingVertical: 12,
  },
  sortRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    gap: 8,
  },
  sortLabel: {
    fontSize: 11,
    fontWeight: '600',
    color: '#64748B',
    marginRight: 4,
  },
  sortPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingVertical: 5,
    paddingHorizontal: 10,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    backgroundColor: '#FFFFFF',
  },
  sortPillActive: {
    backgroundColor: '#EFF6FF',
    borderColor: '#BFDBFE',
  },
  sortPillText: {
    fontSize: 11,
    fontWeight: '500',
    color: '#475569',
  },
  sortPillTextActive: {
    color: '#2563EB',
    fontWeight: '600',
  },
  sortArrow: {
    fontSize: 11,
    color: '#64748B',
  },
  sectionDivider: {
    height: 1,
    backgroundColor: '#F1F5F9',
    marginTop: 12,
  },
  emptyText: {
    textAlign: 'center',
    color: '#64748B',
    paddingVertical: 24,
    fontSize: 13,
  },
  locationItem: {
    paddingHorizontal: 14,
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },
  locationHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  pinBadge: {
    width: 34,
    height: 34,
    borderRadius: 10,
    backgroundColor: '#EFF6FF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  locationTitleCol: {
    flex: 1,
  },
  nameBadgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  locationName: {
    fontSize: 14,
    fontWeight: '700',
    color: '#0F172A',
  },
  exclusiveChip: {
    backgroundColor: '#F1F5F9',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    paddingHorizontal: 6,
    paddingVertical: 1,
    borderRadius: 999,
  },
  exclusiveChipText: {
    fontSize: 9,
    fontWeight: '600',
    color: '#475569',
  },
  locationMeta: {
    fontSize: 11,
    color: '#64748B',
    marginTop: 2,
  },
  menuBtn: {
    padding: 4,
  },
  metricsStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F8FAFC',
    borderRadius: 10,
    paddingVertical: 10,
    paddingHorizontal: 12,
    marginTop: 12,
  },
  metricCol: {
    flex: 1,
  },
  metricColWide: {
    flex: 1.4,
    alignItems: 'flex-end',
  },
  metricVerticalDivider: {
    width: 1,
    height: 28,
    backgroundColor: '#E2E8F0',
    marginHorizontal: 8,
  },
  metricHeader: {
    fontSize: 9,
    fontWeight: '600',
    color: '#64748B',
    letterSpacing: 0.4,
  },
  metricHeaderRight: {
    fontSize: 9,
    fontWeight: '600',
    color: '#64748B',
    letterSpacing: 0.4,
    textAlign: 'right',
  },
  metricValue: {
    fontSize: 13,
    fontWeight: '700',
    color: '#0F172A',
    marginTop: 4,
  },
  metricValueRight: {
    fontSize: 13,
    fontWeight: '700',
    color: '#0F172A',
    marginTop: 4,
  },
  paginationFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
  },
  paginationText: {
    fontSize: 11,
    color: '#64748B',
  },
  boldNum: {
    fontWeight: '700',
    color: '#0F172A',
  },
  paginationControls: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  pageSizePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 8,
    paddingVertical: 4,
    paddingHorizontal: 8,
  },
  pageSizeText: {
    fontSize: 11,
    fontWeight: '600',
    color: '#0F172A',
  },
  pageArrowBtn: {
    width: 26,
    height: 26,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    alignItems: 'center',
    justifyContent: 'center',
  },
  pageIndicator: {
    fontSize: 11,
    fontWeight: '600',
    color: '#0F172A',
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.45)',
    justifyContent: 'center',
    padding: 22,
  },
  keyboardDismissLayer: {
    flex: 1,
  },
  modalScrollCenter: {
    flexGrow: 1,
    justifyContent: 'center',
  },
  modalBox: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 20,
  },
  modalTitle: {
    fontSize: 17,
    fontWeight: '700',
    color: '#0F172A',
    marginBottom: 14,
  },
  inputLabel: {
    fontSize: 13,
    fontWeight: '600',
    color: '#334155',
    marginBottom: 6,
  },
  modalInput: {
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 10,
    padding: 12,
    fontSize: 14,
    color: '#0F172A',
    marginBottom: 14,
  },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 10,
    padding: 12,
    marginBottom: 16,
  },
  switchTitle: {
    fontSize: 13,
    fontWeight: '600',
    color: '#0F172A',
  },
  switchSub: {
    fontSize: 11,
    color: '#64748B',
    marginTop: 2,
  },
  actionMenuItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 12,
    paddingHorizontal: 10,
    borderRadius: 10,
  },
  actionMenuText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#0F172A',
  },
  primaryBtn: {
    backgroundColor: '#2563EB',
    paddingVertical: 12,
    borderRadius: 10,
    alignItems: 'center',
    marginTop: 4,
  },
  primaryBtnText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '600',
  },
  cancelBtn: {
    paddingVertical: 10,
    alignItems: 'center',
    marginTop: 6,
  },
  cancelBtnText: {
    color: '#64748B',
    fontSize: 13,
    fontWeight: '600',
  },
  variantsScroll: {
    maxHeight: 280,
    marginBottom: 6,
  },
  emptyVariantsText: {
    color: '#64748B',
    fontSize: 13,
    textAlign: 'center',
    marginVertical: 18,
  },
  variantPreviewRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },
  variantPreviewName: {
    fontSize: 14,
    fontWeight: '600',
    color: '#0F172A',
  },
  variantPreviewSku: {
    fontSize: 11,
    color: '#64748B',
    marginTop: 2,
  },
  variantPreviewQty: {
    fontSize: 13,
    fontWeight: '600',
    color: '#0F172A',
  },
  variantPreviewBulk: {
    fontSize: 11,
    color: '#64748B',
    marginTop: 2,
  },
});