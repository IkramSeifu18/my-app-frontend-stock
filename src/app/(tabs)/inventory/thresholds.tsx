import FloatingCreateButton from '@/components/floating-create-button';
import SectionHeader from '@/components/section-header';
import SectionHeading from '@/components/section-heading';
import { apiRequest } from '@/constants/api';
import { Ionicons } from '@expo/vector-icons';
import * as FileSystem from 'expo-file-system/legacy';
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
    Text,
    TextInput,
    TouchableWithoutFeedback,
    View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import * as XLSX from 'xlsx';

type ThresholdRecord = {
  id: string;
  location_id: string;
  location_name: string;
  variant_id: string;
  variant_name: string;
  sku?: string;
  min_threshold: number;
  max_threshold: number;
};

type LocationOption = {
  id: string;
  name: string;
};

type VariantOption = {
  id: string;
  name: string;
  sku?: string;
};

export default function ThresholdsScreen() {
  const [thresholds, setThresholds] = useState<ThresholdRecord[]>([]);
  const [locations, setLocations] = useState<LocationOption[]>([]);
  const [variants, setVariants] = useState<VariantOption[]>([]);

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [error, setError] = useState('');

  const [selectedLocationId, setSelectedLocationId] = useState('');
  const [selectedVariantId, setSelectedVariantId] = useState('');
  const [filterPicker, setFilterPicker] = useState<
    'location' | 'variant' | null
  >(null);

  // Add / Edit Threshold Modal State
  const [formVisible, setFormVisible] = useState(false);
  const [editingThreshold, setEditingThreshold] =
    useState<ThresholdRecord | null>(null);
  const [formLocationId, setFormLocationId] = useState('');
  const [formVariantId, setFormVariantId] = useState('');
  const [minThresholdInput, setMinThresholdInput] = useState('');
  const [maxThresholdInput, setMaxThresholdInput] = useState('');
  const [formDropdown, setFormDropdown] = useState<
    'location' | 'variant' | null
  >(null);
  const [saving, setSaving] = useState(false);

  const maxInputRef = useRef<ComponentRef<typeof TextInput>>(null);

  const normalizeThresholds = useCallback(
    (
      rawList: any[],
      locMap: Map<string, string>,
      varMap: Map<string, { name: string; sku?: string }>
    ): ThresholdRecord[] => {
      return rawList.map((item: any, idx: number) => {
        const locId = String(
          item.location_id ||
            item.storage_point_id ||
            item.location?.id ||
            ''
        );
        const varId = String(item.variant_id || item.variant?.id || '');
        const matchedVar = varMap.get(varId);

        const locName = String(
          item.location_name ||
            item.storage_point_name ||
            item.location?.name ||
            locMap.get(locId) ||
            'Storage Location'
        );

        const varName = String(
          item.variant_name ||
            item.variant?.name ||
            item.name ||
            matchedVar?.name ||
            'Unnamed Variant'
        ).trim();

        const rawId =
          item.id ??
          item.threshold_id ??
          `${locId || 'loc'}-${varId || 'var'}-${idx}`;

        return {
          id: String(rawId),
          location_id: locId,
          location_name: locName,
          variant_id: varId,
          variant_name: varName,
          sku: item.variant?.sku || item.sku || matchedVar?.sku || '',
          min_threshold: Number(
            item.min_threshold ??
              item.min_quantity ??
              item.min_qty ??
              item.min ??
              0
          ),
          max_threshold: Number(
            item.max_threshold ??
              item.max_quantity ??
              item.max_qty ??
              item.max ??
              0
          ),
        };
      });
    },
    []
  );

  const fetchThresholdsAndOptions = useCallback(
    async (isRefresh = false) => {
      try {
        if (isRefresh) {
          setRefreshing(true);
        } else {
          setLoading(true);
        }
        setError('');

        const queryParts: string[] = [];
        if (selectedLocationId) {
          queryParts.push(
            `location_id=${encodeURIComponent(selectedLocationId)}`
          );
        }
        if (selectedVariantId) {
          queryParts.push(
            `variant_id=${encodeURIComponent(selectedVariantId)}`
          );
        }
        const querySuffix =
          queryParts.length > 0 ? `?${queryParts.join('&')}` : '';

        const [thrRes, locRes, varRes] = await Promise.allSettled([
          apiRequest(`/stock/thresholds${querySuffix}`, 'GET'),
          apiRequest('/storage-points', 'GET'),
          apiRequest('/items/variants', 'GET'),
        ]);

        const nextLocMap = new Map<string, string>();
        const nextLocations: LocationOption[] = [];
        if (locRes.status === 'fulfilled') {
          const payload = locRes.value?.data;
          const locList = Array.isArray(payload?.data)
            ? payload.data
            : Array.isArray(payload)
              ? payload
              : [];

          locList.forEach((l: any) => {
            if (l?.id) {
              const id = String(l.id);
              const name = String(l.name || 'Unnamed Location');
              nextLocMap.set(id, name);
              nextLocations.push({ id, name });
            }
          });
        }

        const nextVarMap = new Map<string, { name: string; sku?: string }>();
        const nextVariants: VariantOption[] = [];
        if (
          varRes.status === 'fulfilled' &&
          Array.isArray(varRes.value?.data)
        ) {
          varRes.value.data.forEach((v: any) => {
            const id = String(v?.variant_id || v?.id || '');
            if (id) {
              const name = String(v.name || 'Unnamed Variant').trim();
              const sku = v.sku ? String(v.sku) : '';
              nextVarMap.set(id, { name, sku });
              nextVariants.push({ id, name, sku });
            }
          });
        }

        setLocations(nextLocations);
        setVariants(nextVariants);

        if (thrRes.status === 'fulfilled') {
          const thrPayload = thrRes.value?.data;
          const rawList = Array.isArray(thrPayload?.data)
            ? thrPayload.data
            : Array.isArray(thrPayload)
              ? thrPayload
              : [];

          setThresholds(normalizeThresholds(rawList, nextLocMap, nextVarMap));
        } else {
          throw (
            thrRes.reason || new Error('Could not load stock thresholds.')
          );
        }
      } catch (err) {
        setError(
          err instanceof Error ? err.message : 'Could not load stock thresholds.'
        );
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [normalizeThresholds, selectedLocationId, selectedVariantId]
  );

  useEffect(() => {
    fetchThresholdsAndOptions();
  }, [fetchThresholdsAndOptions]);

  const locationFilterOptions = useMemo<LocationOption[]>(() => {
    const map = new Map<string, string>();
    locations.forEach((l) => map.set(l.id, l.name));
    thresholds.forEach((t) => {
      if (t.location_id && t.location_name) {
        map.set(t.location_id, t.location_name);
      }
    });
    return Array.from(map.entries()).map(([id, name]) => ({ id, name }));
  }, [locations, thresholds]);

  const variantFilterOptions = useMemo<VariantOption[]>(() => {
    const map = new Map<string, VariantOption>();
    variants.forEach((v) => map.set(v.id, v));
    thresholds.forEach((t) => {
      if (t.variant_id && t.variant_name && !map.has(t.variant_id)) {
        map.set(t.variant_id, {
          id: t.variant_id,
          name: t.variant_name,
          sku: t.sku,
        });
      }
    });
    return Array.from(map.values());
  }, [variants, thresholds]);

  const filteredThresholds = useMemo(() => {
    return thresholds.filter((item) => {
      if (selectedLocationId && item.location_id !== selectedLocationId) {
        return false;
      }
      if (selectedVariantId && item.variant_id !== selectedVariantId) {
        return false;
      }
      return true;
    });
  }, [thresholds, selectedLocationId, selectedVariantId]);

  const selectedLocationLabel = useMemo(() => {
    if (!selectedLocationId) return 'All locations';
    return (
      locationFilterOptions.find((l) => l.id === selectedLocationId)?.name ||
      'All locations'
    );
  }, [locationFilterOptions, selectedLocationId]);

  const selectedVariantLabel = useMemo(() => {
    if (!selectedVariantId) return 'All Variants';
    return (
      variantFilterOptions.find((v) => v.id === selectedVariantId)?.name ||
      'All Variants'
    );
  }, [variantFilterOptions, selectedVariantId]);

  const openCreateModal = () => {
    setEditingThreshold(null);
    setFormLocationId(selectedLocationId || '');
    setFormVariantId(selectedVariantId || '');
    setMinThresholdInput('');
    setMaxThresholdInput('');
    setFormDropdown(null);
    setFormVisible(true);
  };

  const openEditModal = (item: ThresholdRecord) => {
    setEditingThreshold(item);
    setFormLocationId(item.location_id);
    setFormVariantId(item.variant_id);
    setMinThresholdInput(String(item.min_threshold));
    setMaxThresholdInput(String(item.max_threshold));
    setFormDropdown(null);
    setFormVisible(true);
  };

  const closeFormModal = () => {
    if (saving) return;
    Keyboard.dismiss();
    setFormVisible(false);
    setEditingThreshold(null);
    setFormDropdown(null);
  };

  const handleSaveThreshold = async () => {
    Keyboard.dismiss();

    const targetLocationId = editingThreshold
      ? editingThreshold.location_id
      : formLocationId;
    const targetVariantId = editingThreshold
      ? editingThreshold.variant_id
      : formVariantId;

    if (!targetLocationId) {
      Alert.alert('Missing Location', 'Please select a storage location.');
      return;
    }
    if (!targetVariantId) {
      Alert.alert('Missing Variant', 'Please select a product variant.');
      return;
    }

    const minQty = Number(minThresholdInput.trim());
    const maxQty = Number(maxThresholdInput.trim());

    if (
      minThresholdInput.trim() === '' ||
      !Number.isInteger(minQty) ||
      minQty < 0
    ) {
      Alert.alert(
        'Invalid Min Threshold',
        'Please enter a valid non-negative whole number for minimum threshold.'
      );
      return;
    }

    if (
      maxThresholdInput.trim() === '' ||
      !Number.isInteger(maxQty) ||
      maxQty < 0
    ) {
      Alert.alert(
        'Invalid Max Threshold',
        'Please enter a valid non-negative whole number for maximum threshold.'
      );
      return;
    }

    if (maxQty < minQty) {
      Alert.alert(
        'Threshold Range Error',
        'Max threshold cannot be less than Min threshold.'
      );
      return;
    }

    try {
      setSaving(true);

      const method = editingThreshold ? 'PATCH' : 'POST';
      await apiRequest('/stock/thresholds', method, {
        location_id: targetLocationId,
        variant_id: targetVariantId,
        min_quantity: minQty,
        max_quantity: maxQty,
      });

      setFormVisible(false);
      setEditingThreshold(null);
      await fetchThresholdsAndOptions(false);
    } catch (err) {
      Alert.alert(
        editingThreshold ? 'Update Failed' : 'Save Failed',
        err instanceof Error ? err.message : 'Could not save stock threshold.'
      );
    } finally {
      setSaving(false);
    }
  };

  const confirmDeleteThreshold = (item: ThresholdRecord) => {
    Alert.alert(
      'Delete Threshold',
      `Remove threshold for "${item.variant_name}" at ${item.location_name}?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            try {
              await apiRequest(
                `/thresholds/${encodeURIComponent(item.id)}`,
                'DELETE'
              );
              await fetchThresholdsAndOptions(false);
            } catch (err) {
              Alert.alert(
                'Delete Failed',
                err instanceof Error
                  ? err.message
                  : 'Could not delete threshold.'
              );
            }
          },
        },
      ]
    );
  };

  // Native Excel (.xlsx) Export via SheetJS
  const handleExportThresholds = async () => {
    if (exporting) return;

    if (filteredThresholds.length === 0) {
      Alert.alert(
        'Nothing to Export',
        'There are no thresholds to export for the current filter.'
      );
      return;
    }

    try {
      setExporting(true);

      const rows = filteredThresholds.map((t) => ({
        Variant: t.variant_name,
        SKU: t.sku || '',
        Location: t.location_name,
        'Min Threshold': t.min_threshold,
        'Max Threshold': t.max_threshold,
      }));

      const worksheet = XLSX.utils.json_to_sheet(rows);
      worksheet['!cols'] = [
        { wch: 28 },
        { wch: 16 },
        { wch: 22 },
        { wch: 16 },
        { wch: 16 },
      ];

      const workbook = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(workbook, worksheet, 'Thresholds');

      const base64Data = XLSX.write(workbook, {
        type: 'base64',
        bookType: 'xlsx',
      });

      const cacheDir =
        FileSystem.cacheDirectory || FileSystem.documentDirectory || '';
      const fileUri = `${cacheDir}stock-thresholds-${Date.now()}.xlsx`;

      await FileSystem.writeAsStringAsync(fileUri, base64Data, {
        encoding: FileSystem.EncodingType.Base64,
      });

      if (await Sharing.isAvailableAsync()) {
        await Sharing.shareAsync(fileUri, {
          mimeType:
            'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
          dialogTitle: 'Export Stock Thresholds',
          UTI: 'com.microsoft.excel.xlsx',
        });
      } else {
        Alert.alert('Export Ready', `Saved to ${fileUri}`);
      }
    } catch (err) {
      Alert.alert(
        'Export failed',
        err instanceof Error
          ? err.message
          : 'Could not export stock thresholds.'
      );
    } finally {
      setExporting(false);
    }
  };

  const getFormLocationLabel = () => {
    if (!formLocationId) return 'Select location';
    return (
      locations.find((l) => l.id === formLocationId)?.name || 'Select location'
    );
  };

  const getFormVariantLabel = () => {
    if (!formVariantId) return 'Select variant';
    const v = variants.find((item) => item.id === formVariantId);
    if (!v) return 'Select variant';
    return v.sku ? `${v.name} (${v.sku})` : v.name;
  };

  return (
    <SafeAreaView style={styles.container}>
      <SectionHeader
        title="Inventory Pro"
        rightIcon="download-outline"
        onRightPress={handleExportThresholds}
      />

      <SectionHeading
        title="Threshold Management"
        subtitle="Set and manage stock thresholds for variants at different locations."
      />

      {/* Filter Row: All locations | All Variants */}
      <View style={styles.filterRow}>
        <Pressable
          style={[
            styles.filterPill,
            selectedLocationId !== '' && styles.filterPillActive,
          ]}
          onPress={() => setFilterPicker('location')}
        >
          <Text
            style={[
              styles.filterPillText,
              selectedLocationId !== '' && styles.filterPillTextActive,
            ]}
            numberOfLines={1}
          >
            {selectedLocationLabel}
          </Text>
          <Ionicons
            name="chevron-down"
            size={15}
            color={selectedLocationId !== '' ? '#2563EB' : '#334155'}
          />
        </Pressable>

        <Pressable
          style={[
            styles.filterPill,
            selectedVariantId !== '' && styles.filterPillActive,
          ]}
          onPress={() => setFilterPicker('variant')}
        >
          <Text
            style={[
              styles.filterPillText,
              selectedVariantId !== '' && styles.filterPillTextActive,
            ]}
            numberOfLines={1}
          >
            {selectedVariantLabel}
          </Text>
          <Ionicons
            name="chevron-down"
            size={15}
            color={selectedVariantId !== '' ? '#2563EB' : '#334155'}
          />
        </Pressable>
      </View>

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.scrollContent}
        keyboardShouldPersistTaps="handled"
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => fetchThresholdsAndOptions(true)}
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
              onPress={() => fetchThresholdsAndOptions()}
            >
              <Text style={styles.retryBtnText}>Retry</Text>
            </Pressable>
          </View>
        ) : filteredThresholds.length === 0 ? (
          <Text style={styles.emptyText}>
            No stock thresholds found for the selected filters.
          </Text>
        ) : (
          <View style={styles.cardsList}>
            {filteredThresholds.map((item) => (
              <View key={item.id} style={styles.thresholdCard}>
                {/* Top Row: Variant + Location | Edit + Delete */}
                <View style={styles.cardHeader}>
                  <View style={styles.cardTitleCol}>
                    <Text style={styles.variantTitle} numberOfLines={1}>
                      {item.variant_name}
                    </Text>
                    <Text style={styles.locationSubtext} numberOfLines={1}>
                      {item.location_name}
                    </Text>
                  </View>

                  <View style={styles.cardActions}>
                    <Pressable
                      onPress={() => openEditModal(item)}
                      hitSlop={8}
                      style={styles.iconActionBtn}
                    >
                      <Ionicons
                        name="create-outline"
                        size={18}
                        color="#2563EB"
                      />
                    </Pressable>

                    <Pressable
                      onPress={() => confirmDeleteThreshold(item)}
                      hitSlop={8}
                      style={styles.iconActionBtn}
                    >
                      <Ionicons
                        name="trash-outline"
                        size={18}
                        color="#DC2626"
                      />
                    </Pressable>
                  </View>
                </View>

                <View style={styles.cardDivider} />

                {/* Bottom Row: Min threshold | Max threshold */}
                <View style={styles.boundsRow}>
                  <View style={styles.boundCol}>
                    <Text style={styles.boundLabel}>Min threshold</Text>
                    <Text style={styles.boundValue}>
                      {item.min_threshold}
                    </Text>
                  </View>

                  <View style={styles.boundVerticalDivider} />

                  <View style={styles.boundCol}>
                    <Text style={styles.boundLabel}>Max threshold</Text>
                    <Text style={styles.boundValue}>
                      {item.max_threshold}
                    </Text>
                  </View>
                </View>
              </View>
            ))}
          </View>
        )}
      </ScrollView>

      {/* Floating Create Button */}
      <FloatingCreateButton title="Add Threshold" onPress={openCreateModal} />

      {/* Filter Selection Modal (All locations / All Variants) */}
      <Modal
        visible={filterPicker !== null}
        transparent
        animationType="fade"
        onRequestClose={() => setFilterPicker(null)}
      >
        <Pressable
          style={styles.modalBackdrop}
          onPress={() => setFilterPicker(null)}
        >
          <View style={styles.modalSheet}>
            <Text style={styles.modalTitle}>
              {filterPicker === 'location'
                ? 'Filter by Location'
                : 'Filter by Variant'}
            </Text>

            <ScrollView
              style={styles.pickerScroll}
              showsVerticalScrollIndicator={false}
            >
              {filterPicker === 'location' ? (
                <>
                  <Pressable
                    style={[
                      styles.modalOption,
                      selectedLocationId === '' && styles.modalOptionSelected,
                    ]}
                    onPress={() => {
                      setSelectedLocationId('');
                      setFilterPicker(null);
                    }}
                  >
                    <Text
                      style={[
                        styles.modalOptionText,
                        selectedLocationId === '' &&
                          styles.modalOptionTextSelected,
                      ]}
                    >
                      All locations
                    </Text>
                    {selectedLocationId === '' && (
                      <Ionicons name="checkmark" size={18} color="#2563EB" />
                    )}
                  </Pressable>

                  {locationFilterOptions.map((loc) => {
                    const active = selectedLocationId === loc.id;
                    return (
                      <Pressable
                        key={loc.id}
                        style={[
                          styles.modalOption,
                          active && styles.modalOptionSelected,
                        ]}
                        onPress={() => {
                          setSelectedLocationId(loc.id);
                          setFilterPicker(null);
                        }}
                      >
                        <Text
                          style={[
                            styles.modalOptionText,
                            active && styles.modalOptionTextSelected,
                          ]}
                        >
                          {loc.name}
                        </Text>
                        {active && (
                          <Ionicons
                            name="checkmark"
                            size={18}
                            color="#2563EB"
                          />
                        )}
                      </Pressable>
                    );
                  })}
                </>
              ) : (
                <>
                  <Pressable
                    style={[
                      styles.modalOption,
                      selectedVariantId === '' && styles.modalOptionSelected,
                    ]}
                    onPress={() => {
                      setSelectedVariantId('');
                      setFilterPicker(null);
                    }}
                  >
                    <Text
                      style={[
                        styles.modalOptionText,
                        selectedVariantId === '' &&
                          styles.modalOptionTextSelected,
                      ]}
                    >
                      All Variants
                    </Text>
                    {selectedVariantId === '' && (
                      <Ionicons name="checkmark" size={18} color="#2563EB" />
                    )}
                  </Pressable>

                  {variantFilterOptions.map((variant) => {
                    const active = selectedVariantId === variant.id;
                    return (
                      <Pressable
                        key={variant.id}
                        style={[
                          styles.modalOption,
                          active && styles.modalOptionSelected,
                        ]}
                        onPress={() => {
                          setSelectedVariantId(variant.id);
                          setFilterPicker(null);
                        }}
                      >
                        <Text
                          style={[
                            styles.modalOptionText,
                            active && styles.modalOptionTextSelected,
                          ]}
                        >
                          {variant.sku
                            ? `${variant.name} (${variant.sku})`
                            : variant.name}
                        </Text>
                        {active && (
                          <Ionicons
                            name="checkmark"
                            size={18}
                            color="#2563EB"
                          />
                        )}
                      </Pressable>
                    );
                  })}
                </>
              )}
            </ScrollView>
          </View>
        </Pressable>
      </Modal>

      {/* Add / Edit Threshold Modal */}
      <Modal
        visible={formVisible}
        transparent
        animationType="fade"
        onRequestClose={closeFormModal}
      >
        <KeyboardAvoidingView
          style={styles.modalBackdrop}
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        >
          <TouchableWithoutFeedback onPress={Keyboard.dismiss}>
            <View style={styles.keyboardDismissLayer}>
              <ScrollView
                contentContainerStyle={styles.modalScrollCenter}
                keyboardShouldPersistTaps="handled"
                showsVerticalScrollIndicator={false}
              >
                <View style={styles.formModalBox}>
                  <Text style={styles.modalTitle}>
                    {editingThreshold ? 'Edit Threshold' : 'Add Threshold'}
                  </Text>

                  {editingThreshold ? (
                    <View style={styles.editingSummaryBox}>
                      <Text style={styles.editingVariantText}>
                        {editingThreshold.variant_name}
                      </Text>
                      <Text style={styles.editingLocationText}>
                        {editingThreshold.location_name}
                      </Text>
                    </View>
                  ) : (
                    <>
                      {/* Location Selector */}
                      <Text style={styles.inputLabel}>Location *</Text>
                      <Pressable
                        style={styles.selectBox}
                        onPress={() =>
                          setFormDropdown(
                            formDropdown === 'location' ? null : 'location'
                          )
                        }
                        disabled={saving}
                      >
                        <Text
                          style={[
                            styles.selectBoxText,
                            !formLocationId && { color: '#94A3B8' },
                          ]}
                          numberOfLines={1}
                        >
                          {getFormLocationLabel()}
                        </Text>
                        <Ionicons
                          name={
                            formDropdown === 'location'
                              ? 'chevron-up'
                              : 'chevron-down'
                          }
                          size={16}
                          color="#64748B"
                        />
                      </Pressable>

                      {formDropdown === 'location' && (
                        <ScrollView
                          style={styles.inlineDropdown}
                          nestedScrollEnabled
                          showsVerticalScrollIndicator={false}
                        >
                          {locations.length === 0 ? (
                            <Text style={styles.emptyDropdownText}>
                              No storage locations found.
                            </Text>
                          ) : (
                            locations.map((loc) => (
                              <Pressable
                                key={loc.id}
                                style={[
                                  styles.inlineOption,
                                  formLocationId === loc.id &&
                                    styles.inlineOptionSelected,
                                ]}
                                onPress={() => {
                                  setFormLocationId(loc.id);
                                  setFormDropdown(null);
                                }}
                              >
                                <Text style={styles.inlineOptionText}>
                                  {loc.name}
                                </Text>
                                {formLocationId === loc.id && (
                                  <Ionicons
                                    name="checkmark"
                                    size={16}
                                    color="#2563EB"
                                  />
                                )}
                              </Pressable>
                            ))
                          )}
                        </ScrollView>
                      )}

                      {/* Variant Selector */}
                      <Text style={styles.inputLabel}>Product Variant *</Text>
                      <Pressable
                        style={styles.selectBox}
                        onPress={() =>
                          setFormDropdown(
                            formDropdown === 'variant' ? null : 'variant'
                          )
                        }
                        disabled={saving}
                      >
                        <Text
                          style={[
                            styles.selectBoxText,
                            !formVariantId && { color: '#94A3B8' },
                          ]}
                          numberOfLines={1}
                        >
                          {getFormVariantLabel()}
                        </Text>
                        <Ionicons
                          name={
                            formDropdown === 'variant'
                              ? 'chevron-up'
                              : 'chevron-down'
                          }
                          size={16}
                          color="#64748B"
                        />
                      </Pressable>

                      {formDropdown === 'variant' && (
                        <ScrollView
                          style={styles.inlineDropdown}
                          nestedScrollEnabled
                          showsVerticalScrollIndicator={false}
                        >
                          {variants.length === 0 ? (
                            <Text style={styles.emptyDropdownText}>
                              No variants available.
                            </Text>
                          ) : (
                            variants.map((v) => (
                              <Pressable
                                key={v.id}
                                style={[
                                  styles.inlineOption,
                                  formVariantId === v.id &&
                                    styles.inlineOptionSelected,
                                ]}
                                onPress={() => {
                                  setFormVariantId(v.id);
                                  setFormDropdown(null);
                                }}
                              >
                                <Text style={styles.inlineOptionText}>
                                  {v.sku ? `${v.name} (${v.sku})` : v.name}
                                </Text>
                                {formVariantId === v.id && (
                                  <Ionicons
                                    name="checkmark"
                                    size={16}
                                    color="#2563EB"
                                  />
                                )}
                              </Pressable>
                            ))
                          )}
                        </ScrollView>
                      )}
                    </>
                  )}

                  {/* Min & Max Threshold Inputs */}
                  <View style={styles.twoColRow}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.inputLabel}>Min threshold *</Text>
                      <TextInput
                        style={styles.modalInput}
                        placeholder="e.g. 10"
                        placeholderTextColor="#94A3B8"
                        keyboardType="numeric"
                        value={minThresholdInput}
                        onChangeText={setMinThresholdInput}
                        editable={!saving}
                        returnKeyType="next"
                        onSubmitEditing={() => maxInputRef.current?.focus()}
                      />
                    </View>

                    <View style={{ flex: 1 }}>
                      <Text style={styles.inputLabel}>Max threshold *</Text>
                      <TextInput
                        ref={maxInputRef}
                        style={styles.modalInput}
                        placeholder="e.g. 100"
                        placeholderTextColor="#94A3B8"
                        keyboardType="numeric"
                        value={maxThresholdInput}
                        onChangeText={setMaxThresholdInput}
                        editable={!saving}
                        returnKeyType="done"
                        onSubmitEditing={Keyboard.dismiss}
                      />
                    </View>
                  </View>

                  <Pressable
                    style={[styles.primaryBtn, saving && { opacity: 0.6 }]}
                    onPress={handleSaveThreshold}
                    disabled={saving}
                  >
                    {saving ? (
                      <ActivityIndicator color="#FFFFFF" />
                    ) : (
                      <Text style={styles.primaryBtnText}>
                        {editingThreshold ? 'Save Changes' : 'Save Threshold'}
                      </Text>
                    )}
                  </Pressable>

                  <Pressable
                    style={styles.cancelBtn}
                    onPress={closeFormModal}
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
  filterRow: {
    flexDirection: 'row',
    paddingHorizontal: 20,
    marginTop: 8,
    marginBottom: 8,
    gap: 12,
  },
  filterPill: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 10,
    paddingVertical: 10,
    paddingHorizontal: 14,
    gap: 6,
  },
  filterPillActive: {
    backgroundColor: '#EFF6FF',
    borderColor: '#93C5FD',
  },
  filterPillText: {
    fontSize: 13,
    fontWeight: '500',
    color: '#334155',
    flexShrink: 1,
  },
  filterPillTextActive: {
    color: '#2563EB',
    fontWeight: '600',
  },
  cardsList: {
    paddingHorizontal: 20,
    paddingTop: 8,
    gap: 12,
  },
  thresholdCard: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 16,
    padding: 16,
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 10,
  },
  cardTitleCol: {
    flex: 1,
  },
  variantTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: '#0F172A',
  },
  locationSubtext: {
    fontSize: 12,
    color: '#64748B',
    marginTop: 2,
  },
  cardActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  iconActionBtn: {
    padding: 4,
  },
  cardDivider: {
    height: 1,
    backgroundColor: '#F1F5F9',
    marginVertical: 12,
  },
  boundsRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  boundCol: {
    flex: 1,
  },
  boundVerticalDivider: {
    width: 1,
    height: 34,
    backgroundColor: '#E2E8F0',
    marginHorizontal: 14,
  },
  boundLabel: {
    fontSize: 12,
    color: '#64748B',
  },
  boundValue: {
    fontSize: 16,
    fontWeight: '700',
    color: '#0F172A',
    marginTop: 2,
  },
  emptyText: {
    textAlign: 'center',
    color: '#64748B',
    marginTop: 32,
    fontSize: 14,
    paddingHorizontal: 20,
  },
  errorBox: {
    alignItems: 'center',
    marginTop: 32,
    paddingHorizontal: 20,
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
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.45)',
    justifyContent: 'center',
    padding: 22,
  },
  modalSheet: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 18,
    maxHeight: '75%',
  },
  pickerScroll: {
    maxHeight: 320,
  },
  modalTitle: {
    fontSize: 17,
    fontWeight: '700',
    color: '#0F172A',
    marginBottom: 12,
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
    flex: 1,
    paddingRight: 8,
  },
  modalOptionTextSelected: {
    color: '#2563EB',
    fontWeight: '600',
  },
  keyboardDismissLayer: {
    flex: 1,
  },
  modalScrollCenter: {
    flexGrow: 1,
    justifyContent: 'center',
  },
  formModalBox: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 20,
  },
  editingSummaryBox: {
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 10,
    padding: 12,
    marginBottom: 14,
  },
  editingVariantText: {
    fontSize: 14,
    fontWeight: '700',
    color: '#0F172A',
  },
  editingLocationText: {
    fontSize: 12,
    color: '#64748B',
    marginTop: 2,
  },
  inputLabel: {
    fontSize: 13,
    fontWeight: '600',
    color: '#334155',
    marginBottom: 6,
  },
  selectBox: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 11,
    backgroundColor: '#FFFFFF',
    marginBottom: 12,
    gap: 8,
  },
  selectBoxText: {
    fontSize: 13,
    color: '#0F172A',
    flex: 1,
  },
  inlineDropdown: {
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 10,
    marginTop: -6,
    marginBottom: 12,
    maxHeight: 160,
    backgroundColor: '#FFFFFF',
    padding: 4,
  },
  inlineOption: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 9,
    paddingHorizontal: 10,
    borderRadius: 8,
  },
  inlineOptionSelected: {
    backgroundColor: '#EFF6FF',
  },
  inlineOptionText: {
    fontSize: 13,
    color: '#0F172A',
    flex: 1,
  },
  emptyDropdownText: {
    padding: 12,
    textAlign: 'center',
    color: '#64748B',
    fontSize: 12,
  },
  twoColRow: {
    flexDirection: 'row',
    gap: 10,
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
});