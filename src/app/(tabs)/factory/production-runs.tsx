import FloatingCreateButton from '@/components/floating-create-button';
import SectionHeader from '@/components/section-header';
import SectionHeading from '@/components/section-heading';
import { apiRequest } from '@/constants/api';
import { useThemeContext } from '@/context/theme-context';
import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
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

type ProductionRunRecord = {
  id: string;
  productName: string;
  outputVariantId: string;
  recipeName: string;
  locationName: string;
  dateFormatted: string;
  producedQty: number;
  totalMaterialCost: number;
  currency: string;
  raw: any;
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

type RecipeOption = {
  id: string;
  name: string;
  outputVariantId: string;
  baseYieldQuantity: number;
  ingredients: { variantId: string; variantName: string; quantity: number }[];
};

type DraftRunIngredient = {
  localId: string;
  variantId: string;
  variantName: string;
  amountPerBatchText: string;
};

type WizardStep = 1 | 2 | 3;
type ActivePicker =
  | 'recipe'
  | 'outputVariant'
  | 'location'
  | 'addMaterial'
  | null;

const PAGE_SIZE_OPTIONS = [10, 20, 50];

const uuidRegex =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const isValidUuid = (val: string): boolean => uuidRegex.test(val.trim());

const formatRunDate = (rawDate: any): string => {
  if (!rawDate) return 'N/A';
  const d = new Date(rawDate);
  if (Number.isNaN(d.getTime())) return String(rawDate);

  const datePart = d.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
  const hours = String(d.getHours()).padStart(2, '0');
  const minutes = String(d.getMinutes()).padStart(2, '0');
  return `${datePart} ${hours}:${minutes}`;
};

const formatCost = (val: number): string =>
  (Number.isFinite(val) ? val : 0).toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });

export default function ProductionRunsScreen() {
  const { openCreate } = useLocalSearchParams<{ openCreate?: string }>();
  const handledOpenCreateRef = useRef(false);

  const { theme } = useThemeContext();
  const isDark = theme === 'dark';

  const palette = useMemo(
    () =>
      isDark
        ? {
            bg: '#020617',
            surface: '#0F172A',
            surfaceAlt: '#1E293B',
            border: '#1E293B',
            borderStrong: '#334155',
            text: '#F8FAFC',
            muted: '#94A3B8',
            subtle: '#64748B',
            accent: '#3B82F6',
            accentSoft: 'rgba(59, 130, 246, 0.16)',
            accentText: '#60A5FA',
            success: '#4ADE80',
            danger: '#F87171',
            backdrop: 'rgba(2, 6, 23, 0.72)',
          }
        : {
            bg: '#F8FAFC',
            surface: '#FFFFFF',
            surfaceAlt: '#F1F5F9',
            border: '#E2E8F0',
            borderStrong: '#CBD5E1',
            text: '#0F172A',
            muted: '#64748B',
            subtle: '#94A3B8',
            accent: '#2563EB',
            accentSoft: '#EFF6FF',
            accentText: '#2563EB',
            success: '#16A34A',
            danger: '#DC2626',
            backdrop: 'rgba(15, 23, 42, 0.45)',
          },
    [isDark]
  );

  const [runs, setRuns] = useState<ProductionRunRecord[]>([]);
  const [variantNameMap, setVariantNameMap] = useState<Map<string, string>>(() => new Map());
  const [locations, setLocations] = useState<LocationOption[]>([]);
  const [variants, setVariants] = useState<VariantOption[]>([]);
  const [recipes, setRecipes] = useState<RecipeOption[]>([]);

  const [searchQuery, setSearchQuery] = useState('');
  const [pageSize, setPageSize] = useState<number>(10);
  const [pageSizeMenuOpen, setPageSizeMenuOpen] = useState(false);
  const [currentPage, setCurrentPage] = useState<number>(1);

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');

  // Run Detail Modal
  const [selectedRun, setSelectedRun] = useState<ProductionRunRecord | null>(
    null
  );

  // 3-Step Create Production Run Wizard (POST /factory/runs)
  const [createVisible, setCreateVisible] = useState(false);
  const [wizardStep, setWizardStep] = useState<WizardStep>(1);
  const [recipeId, setRecipeId] = useState<string>('');
  const [outputVariantId, setOutputVariantId] = useState<string>('');
  const [locationId, setLocationId] = useState<string>('');
  const [batchCountText, setBatchCountText] = useState<string>('1');
  const [targetYieldText, setTargetYieldText] = useState<string>('14');
  const [runIngredients, setRunIngredients] = useState<DraftRunIngredient[]>([]);
  const [notesInput, setNotesInput] = useState<string>('');
  const [confirmedAccurate, setConfirmedAccurate] = useState<boolean>(false);

  const [activePicker, setActivePicker] = useState<ActivePicker>(null);
  const [pickerSearch, setPickerSearch] = useState<string>('');
  const [submittingRun, setSubmittingRun] = useState<boolean>(false);

  const fetchRunsAndOptions = useCallback(async (isRefresh = false) => {
    try {
      if (isRefresh) {
        setRefreshing(true);
      } else {
        setLoading(true);
      }
      setError('');

      const [runsRes, variantsRes, locationsRes, recipesRes] =
        await Promise.allSettled([
          apiRequest('/factory/runs', 'GET'),
          apiRequest('/items/variants', 'GET'),
          apiRequest('/storage-points', 'GET'),
          apiRequest('/factory/recipes', 'GET'),
        ]);

      const vMap = new Map<string, string>();
      const nextVariants: VariantOption[] = [];
      if (
        variantsRes.status === 'fulfilled' &&
        Array.isArray(variantsRes.value?.data)
      ) {
        variantsRes.value.data.forEach((v: any) => {
          const id = String(v?.variant_id || v?.id || '');
          if (id) {
            const name = String(v.name || 'Variant').trim();
            const sku = v?.sku ? String(v.sku) : undefined;
            vMap.set(id, name);
            nextVariants.push({ id, name, sku });
          }
        });
      }
      setVariantNameMap(vMap);
      setVariants(nextVariants);

      const nextLocations: LocationOption[] = [];
      if (locationsRes.status === 'fulfilled') {
        const locPayload = locationsRes.value?.data;
        const locList = Array.isArray(locPayload?.data)
          ? locPayload.data
          : Array.isArray(locPayload)
            ? locPayload
            : [];
        locList.forEach((l: any) => {
          if (l?.id) {
            nextLocations.push({
              id: String(l.id),
              name: String(l.name || 'Location').trim(),
            });
          }
        });
      }
      setLocations(nextLocations);

      const nextRecipes: RecipeOption[] = [];
      if (recipesRes.status === 'fulfilled') {
        const recPayload = recipesRes.value;
        const rawRecs: any[] = Array.isArray(recPayload?.data?.items)
          ? recPayload.data.items
          : Array.isArray(recPayload?.data)
            ? recPayload.data
            : Array.isArray(recPayload)
              ? recPayload
              : [];
        rawRecs.forEach((r: any, idx: number) => {
          const id = String(r?.id || r?.recipe_id || '').trim();
          if (!id) return;
          const rawIngs: any[] = Array.isArray(r?.ingredients)
            ? r.ingredients
            : Array.isArray(r?.bill_of_materials)
              ? r.bill_of_materials
              : [];
          nextRecipes.push({
            id,
            name: String(r?.name || `Recipe ${idx + 1}`).trim(),
            outputVariantId: String(r?.output_variant_id || ''),
            baseYieldQuantity:
              Number(r?.base_yield_quantity ?? r?.yield ?? 1) || 1,
            ingredients: rawIngs.map((ing: any, iIdx: number) => {
              const ingVarId = String(ing?.variant_id || ing?.id || '');
              return {
                variantId: ingVarId,
                variantName:
                  String(ing?.variant_name || ing?.name || '').trim() ||
                  vMap.get(ingVarId) ||
                  `Ingredient ${iIdx + 1}`,
                quantity: Number(ing?.quantity ?? ing?.qty ?? 1) || 1,
              };
            }),
          });
        });
      }
      setRecipes(nextRecipes);

      if (runsRes.status !== 'fulfilled') {
        throw runsRes.reason || new Error('Could not load production runs.');
      }

      const payload = runsRes.value;
      const rawList: any[] = Array.isArray(payload?.data?.items)
        ? payload.data.items
        : Array.isArray(payload?.data?.runs)
          ? payload.data.runs
          : Array.isArray(payload?.items)
            ? payload.items
            : Array.isArray(payload?.data)
              ? payload.data
              : Array.isArray(payload)
                ? payload
                : [];

      const mapped: ProductionRunRecord[] = rawList.map(
        (item: any, idx: number) => {
          const id = String(item?.id || item?.run_id || `run-${idx + 1}`);
          const outVarId = String(
            item?.output_variant_id || item?.variant_id || ''
          );
          const productName =
            String(
              item?.output_variant_name ||
                item?.variant_name ||
                item?.product_name ||
                item?.item_name ||
                ''
            ).trim() ||
            vMap.get(outVarId) ||
            'Manufactured Item';

          const rawDate =
            item?.run_date ||
            item?.produced_at ||
            item?.executed_at ||
            item?.created_at ||
            item?.date;
          const producedQty =
            Number(
              item?.produced_quantity ??
                item?.target_yield_quantity ??
                item?.output_quantity ??
                item?.quantity ??
                item?.qty ??
                1
            ) || 1;
          const totalMaterialCost =
            Number(
              item?.total_material_cost ??
                item?.material_cost ??
                item?.total_cost ??
                0
            ) || 0;

          return {
            id,
            productName,
            outputVariantId: outVarId,
            recipeName: String(
              item?.recipe_name || item?.recipe?.name || ''
            ).trim(),
            locationName: String(
              item?.location_name ||
                item?.storage_point_name ||
                item?.location?.name ||
                ''
            ).trim(),
            dateFormatted: formatRunDate(rawDate),
            producedQty,
            totalMaterialCost,
            currency: String(item?.currency || '$'),
            raw: item,
          };
        }
      );

      setRuns(mapped);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Could not load production runs.'
      );
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    fetchRunsAndOptions();
  }, [fetchRunsAndOptions]);

  const filteredRuns = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return runs;
    return runs.filter(
      (r) =>
        r.productName.toLowerCase().includes(q) ||
        r.recipeName.toLowerCase().includes(q) ||
        r.locationName.toLowerCase().includes(q) ||
        r.id.toLowerCase().includes(q)
    );
  }, [runs, searchQuery]);

  const totalPages = Math.max(1, Math.ceil(filteredRuns.length / pageSize));

  useEffect(() => {
    setCurrentPage(1);
  }, [searchQuery, pageSize]);

  useEffect(() => {
    if (currentPage > totalPages) {
      setCurrentPage(totalPages);
    }
  }, [currentPage, totalPages]);

  const paginatedRuns = useMemo(() => {
    const startIdx = (currentPage - 1) * pageSize;
    return filteredRuns.slice(startIdx, startIdx + pageSize);
  }, [filteredRuns, currentPage, pageSize]);

  const startResultIndex =
    filteredRuns.length === 0 ? 0 : (currentPage - 1) * pageSize + 1;
  const endResultIndex = Math.min(
    currentPage * pageSize,
    filteredRuns.length
  );

  // Wizard computed values
  const numericBatches = useMemo(() => {
    const parsed = parseInt(batchCountText, 10);
    return Number.isFinite(parsed) && parsed > 0 ? parsed : 1;
  }, [batchCountText]);

  const computedIngredients = useMemo(() => {
    return runIngredients.map((row) => {
      const perBatch = Math.max(0, Number(row.amountPerBatchText) || 0);
      return {
        ...row,
        perBatch,
        totalToUse: perBatch * numericBatches,
      };
    });
  }, [runIngredients, numericBatches]);

  const filteredVariants = useMemo(() => {
    const q = pickerSearch.trim().toLowerCase();
    if (!q) return variants;
    return variants.filter(
      (v) =>
        v.name.toLowerCase().includes(q) ||
        (v.sku && v.sku.toLowerCase().includes(q))
    );
  }, [variants, pickerSearch]);

  const openNewProductionRunWizard = useCallback(() => {
    setWizardStep(1);
    setRecipeId('');
    setOutputVariantId('');
    setLocationId(locations[0]?.id || '');
    setBatchCountText('1');
    setTargetYieldText('14');
    setRunIngredients([]);
    setNotesInput('');
    setConfirmedAccurate(false);
    setActivePicker(null);
    setPickerSearch('');
    setCreateVisible(true);
  }, [locations]);

  useEffect(() => {
    if (openCreate === '1' && !handledOpenCreateRef.current) {
      handledOpenCreateRef.current = true;
      openNewProductionRunWizard();
    } else if (openCreate !== '1') {
      handledOpenCreateRef.current = false;
    }
  }, [openCreate, openNewProductionRunWizard]);

  const closeWizard = () => {
    if (submittingRun) return;
    Keyboard.dismiss();
    setCreateVisible(false);
    setActivePicker(null);
  };

  const handleSelectRecipe = (rec: RecipeOption | null) => {
    if (!rec) {
      setRecipeId('');
      setActivePicker(null);
      return;
    }
    setRecipeId(rec.id);
    if (rec.outputVariantId) {
      setOutputVariantId(rec.outputVariantId);
    }
    if (rec.baseYieldQuantity > 0) {
      setTargetYieldText(String(rec.baseYieldQuantity));
    }
    setRunIngredients(
      rec.ingredients.map((ing, idx) => ({
        localId: `run-ing-${Date.now()}-${idx}`,
        variantId: ing.variantId,
        variantName: ing.variantName,
        amountPerBatchText: String(ing.quantity),
      }))
    );
    setActivePicker(null);
  };

  const handleGoToStep2 = () => {
    Keyboard.dismiss();
    if (!outputVariantId) {
      Alert.alert(
        'Output Variant Required',
        'Please select an Output Variant.'
      );
      return;
    }
    if (!locationId) {
      Alert.alert(
        'Production Location Required',
        'Please select a Production Location.'
      );
      return;
    }
    const batches = Number(batchCountText.trim());
    if (
      batchCountText.trim() === '' ||
      !Number.isInteger(batches) ||
      batches < 1
    ) {
      Alert.alert(
        'Invalid Batches',
        'Please enter a valid number of batches (at least 1).'
      );
      return;
    }
    const targetYield = Number(targetYieldText.trim());
    if (
      targetYieldText.trim() === '' ||
      Number.isNaN(targetYield) ||
      targetYield <= 0
    ) {
      Alert.alert(
        'Invalid Target Yield',
        'Please enter a valid target yield quantity greater than 0.'
      );
      return;
    }
    setWizardStep(2);
  };

  const handleGoToStep3 = () => {
    Keyboard.dismiss();
    setConfirmedAccurate(false);
    setWizardStep(3);
  };

  const handleAddMaterial = (v: VariantOption) => {
    const label = v.sku ? `${v.name} (${v.sku})` : v.name;
    setRunIngredients((prev) => [
      ...prev,
      {
        localId: `mat-${Date.now()}-${prev.length}`,
        variantId: v.id,
        variantName: label,
        amountPerBatchText: '1',
      },
    ]);
    setActivePicker(null);
  };

  const handleExecuteRun = async () => {
    Keyboard.dismiss();

    if (!confirmedAccurate) {
      Alert.alert(
        'Confirmation Required',
        'Please confirm that these values are accurate before executing the run.'
      );
      return;
    }

    if (!isValidUuid(outputVariantId)) {
      Alert.alert(
        'Invalid Output Variant',
        'Please select a valid output variant with a UUID.'
      );
      return;
    }

    if (!isValidUuid(locationId)) {
      Alert.alert(
        'Invalid Production Location',
        'Please select a valid production location with a UUID.'
      );
      return;
    }

    const batchCount = parseInt(batchCountText.trim(), 10) || 1;
    const targetYield = Number(targetYieldText.trim()) || 0;

    const formattedManualIngredients = computedIngredients
      .filter((row) => isValidUuid(row.variantId) && row.totalToUse > 0)
      .map((row) => ({
        variant_id: row.variantId.trim(),
        quantity: row.totalToUse,
      }));

    const payload: Record<string, any> = {
      batch_count: batchCount,
      location_id: locationId.trim(),
      manual_ingredients:
        formattedManualIngredients.length > 0
          ? formattedManualIngredients
          : null,
      notes: notesInput.trim(),
      output_variant_id: outputVariantId.trim(),
      target_yield_quantity: targetYield,
    };

    if (isValidUuid(recipeId)) {
      payload.recipe_id = recipeId.trim();
    }

    try {
      setSubmittingRun(true);
      await apiRequest('/factory/runs', 'POST', payload);
      setCreateVisible(false);
      setActivePicker(null);
      await fetchRunsAndOptions(false);
      Alert.alert(
        'Production Run Executed',
        'Materials deducted and output product recorded.'
      );
    } catch (err) {
      Alert.alert(
        'Execute Run Failed',
        err instanceof Error
          ? err.message
          : 'Could not execute production run.'
      );
    } finally {
      setSubmittingRun(false);
    }
  };

  const selectedRecipeName =
    recipes.find((r) => r.id === recipeId)?.name || 'Custom/Manual Run';
  const selectedOutputName =
    variants.find((v) => v.id === outputVariantId)?.name ||
    variantNameMap.get(outputVariantId) ||
    '';
  const selectedLocationName =
    locations.find((l) => l.id === locationId)?.name || '';

  return (
    <SafeAreaView
      edges={['top', 'left', 'right']}
      style={[styles.container, { backgroundColor: palette.bg }]}
    >
      <SectionHeader title="Inventory Pro" />

      <SectionHeading
        title="Production Runs"
        subtitle="Execution history and cost tracking for manufactured goods."
      />

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.scrollContent}
        keyboardShouldPersistTaps="handled"
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => fetchRunsAndOptions(true)}
            tintColor={palette.accentText}
          />
        }
      >
        {/* Search Input */}
        <View style={styles.searchSection}>
          <View
            style={[
              styles.searchBox,
              {
                backgroundColor: palette.surface,
                borderColor: palette.borderStrong,
              },
            ]}
          >
            <Ionicons name="search" size={16} color={palette.text} />
            <TextInput
              style={[styles.searchInput, { color: palette.text }]}
              placeholder="Search products..."
              placeholderTextColor={palette.subtle}
              value={searchQuery}
              onChangeText={setSearchQuery}
            />
          </View>
        </View>

        {/* Production Run Cards */}
        <View style={styles.cardsSection}>
          {loading ? (
            <ActivityIndicator
              size="large"
              color={palette.accentText}
              style={{ marginTop: 32 }}
            />
          ) : error ? (
            <View
              style={[
                styles.errorBox,
                {
                  backgroundColor: palette.surface,
                  borderColor: palette.border,
                },
              ]}
            >
              <Text style={[styles.errorText, { color: palette.danger }]}>
                {error}
              </Text>
              <Pressable
                style={[styles.retryBtn, { backgroundColor: palette.accent }]}
                onPress={() => fetchRunsAndOptions()}
              >
                <Text style={styles.retryBtnText}>Retry</Text>
              </Pressable>
            </View>
          ) : paginatedRuns.length === 0 ? (
            <Text style={[styles.emptyText, { color: palette.muted }]}>
              No production runs found.
            </Text>
          ) : (
            paginatedRuns.map((run) => (
              <Pressable
                key={run.id}
                style={({ pressed }) => [
                  styles.runCard,
                  {
                    backgroundColor: palette.surface,
                    borderColor: palette.border,
                  },
                  pressed && { opacity: 0.9 },
                ]}
                onPress={() => setSelectedRun(run)}
              >
                <View style={styles.cardTopRow}>
                  <View style={{ flex: 1 }}>
                    <Text
                      style={[styles.productTitle, { color: palette.text }]}
                      numberOfLines={1}
                    >
                      {run.productName}
                    </Text>
                    <Text
                      style={[styles.runDateText, { color: palette.muted }]}
                    >
                      {run.dateFormatted}
                    </Text>
                  </View>

                  <Text
                    style={[styles.qtyGainText, { color: palette.success }]}
                  >
                    +{run.producedQty}
                  </Text>
                </View>

                <View
                  style={[
                    styles.cardDivider,
                    { backgroundColor: palette.surfaceAlt },
                  ]}
                />

                <View style={styles.cardBottomRow}>
                  <Text
                    style={[
                      styles.materialCostLabel,
                      { color: palette.muted },
                    ]}
                  >
                    Total material cost
                  </Text>

                  <View
                    style={[
                      styles.costBadge,
                      { backgroundColor: palette.surfaceAlt },
                    ]}
                  >
                    <Text
                      style={[styles.costBadgeText, { color: palette.text }]}
                    >
                      {run.currency}
                      {formatCost(run.totalMaterialCost)}
                    </Text>
                  </View>
                </View>
              </Pressable>
            ))
          )}

          {/* Pagination Bar */}
          {!loading && !error && (
            <View style={styles.paginationWrapper}>
              <View
                style={[
                  styles.paginationBar,
                  {
                    backgroundColor: palette.surface,
                    borderColor: palette.border,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.paginationSummaryText,
                    { color: palette.muted },
                  ]}
                >
                  Showing {startResultIndex} to {endResultIndex} of{' '}
                  {filteredRuns.length} results
                </Text>

                <Pressable
                  style={[
                    styles.pageSizeBtn,
                    {
                      backgroundColor: palette.bg,
                      borderColor: palette.border,
                    },
                  ]}
                  onPress={() => setPageSizeMenuOpen((prev) => !prev)}
                >
                  <Text style={[styles.pageSizeText, { color: palette.text }]}>
                    {pageSize}
                  </Text>
                  <Ionicons
                    name={pageSizeMenuOpen ? 'chevron-up' : 'chevron-down'}
                    size={13}
                    color={palette.muted}
                  />
                </Pressable>

                <View style={styles.pageArrowsRow}>
                  <Pressable
                    style={styles.pageArrowBtn}
                    disabled={currentPage <= 1}
                    onPress={() =>
                      setCurrentPage((p) => Math.max(1, p - 1))
                    }
                  >
                    <Ionicons
                      name="chevron-back"
                      size={15}
                      color={
                        currentPage <= 1 ? palette.borderStrong : palette.text
                      }
                    />
                  </Pressable>

                  <Text
                    style={[styles.pageFractionText, { color: palette.text }]}
                  >
                    {currentPage}/{totalPages}
                  </Text>

                  <Pressable
                    style={styles.pageArrowBtn}
                    disabled={currentPage >= totalPages}
                    onPress={() =>
                      setCurrentPage((p) => Math.min(totalPages, p + 1))
                    }
                  >
                    <Ionicons
                      name="chevron-forward"
                      size={15}
                      color={
                        currentPage >= totalPages
                          ? palette.borderStrong
                          : palette.text
                      }
                    />
                  </Pressable>
                </View>
              </View>

              {pageSizeMenuOpen && (
                <View
                  style={[
                    styles.pageSizeMenu,
                    {
                      backgroundColor: palette.surface,
                      borderColor: palette.border,
                    },
                  ]}
                >
                  {PAGE_SIZE_OPTIONS.map((size) => (
                    <Pressable
                      key={size}
                      style={[
                        styles.pageSizeMenuItem,
                        pageSize === size && {
                          backgroundColor: palette.accentSoft,
                        },
                      ]}
                      onPress={() => {
                        setPageSize(size);
                        setPageSizeMenuOpen(false);
                      }}
                    >
                      <Text
                        style={[
                          styles.pageSizeMenuText,
                          {
                            color:
                              pageSize === size
                                ? palette.accentText
                                : palette.text,
                          },
                        ]}
                      >
                        {size} per page
                      </Text>
                    </Pressable>
                  ))}
                </View>
              )}
            </View>
          )}
        </View>
      </ScrollView>

      {/* Floating + New Production Run Button */}
      <FloatingCreateButton
        title="New Production Run"
        onPress={openNewProductionRunWizard}
      />

      {/* Production Run Detail Modal */}
      <Modal
        visible={selectedRun !== null}
        transparent
        animationType="fade"
        onRequestClose={() => setSelectedRun(null)}
      >
        <View
          style={[
            styles.detailBackdrop,
            { backgroundColor: palette.backdrop },
          ]}
        >
          <View
            style={[
              styles.detailCard,
              {
                backgroundColor: palette.surface,
                borderColor: palette.border,
              },
            ]}
          >
            <View style={styles.detailHeader}>
              <Text
                style={[styles.detailTitle, { color: palette.text }]}
                numberOfLines={1}
              >
                {selectedRun?.productName || 'Production Run'}
              </Text>
              <Pressable
                onPress={() => setSelectedRun(null)}
                style={[
                  styles.detailCloseBtn,
                  { borderColor: palette.border },
                ]}
              >
                <Ionicons name="close" size={18} color={palette.muted} />
              </Pressable>
            </View>

            {selectedRun && (
              <View style={{ gap: 10 }}>
                <View style={styles.detailRow}>
                  <Text style={[styles.detailLabel, { color: palette.muted }]}>
                    Executed
                  </Text>
                  <Text style={[styles.detailValue, { color: palette.text }]}>
                    {selectedRun.dateFormatted}
                  </Text>
                </View>

                <View style={styles.detailRow}>
                  <Text style={[styles.detailLabel, { color: palette.muted }]}>
                    Produced Quantity
                  </Text>
                  <Text
                    style={[styles.detailValue, { color: palette.success }]}
                  >
                    +{selectedRun.producedQty}
                  </Text>
                </View>

                {selectedRun.recipeName ? (
                  <View style={styles.detailRow}>
                    <Text
                      style={[styles.detailLabel, { color: palette.muted }]}
                    >
                      Recipe
                    </Text>
                    <Text
                      style={[styles.detailValue, { color: palette.text }]}
                    >
                      {selectedRun.recipeName}
                    </Text>
                  </View>
                ) : null}

                {selectedRun.locationName ? (
                  <View style={styles.detailRow}>
                    <Text
                      style={[styles.detailLabel, { color: palette.muted }]}
                    >
                      Location
                    </Text>
                    <Text
                      style={[styles.detailValue, { color: palette.text }]}
                    >
                      {selectedRun.locationName}
                    </Text>
                  </View>
                ) : null}

                <View
                  style={[
                    styles.cardDivider,
                    { backgroundColor: palette.surfaceAlt },
                  ]}
                />

                <View style={styles.detailRow}>
                  <Text style={[styles.detailLabel, { color: palette.muted }]}>
                    Total Material Cost
                  </Text>
                  <Text style={[styles.detailValue, { color: palette.text }]}>
                    {selectedRun.currency}
                    {formatCost(selectedRun.totalMaterialCost)}
                  </Text>
                </View>
              </View>
            )}
          </View>
        </View>
      </Modal>

      {/* 3-Step New Production Run Modal (POST /factory/runs) */}
      <Modal
        visible={createVisible}
        animationType="slide"
        onRequestClose={closeWizard}
      >
        <SafeAreaView
          edges={['top', 'left', 'right', 'bottom']}
          style={[styles.wizardScreen, { backgroundColor: palette.bg }]}
        >
          <KeyboardAvoidingView
            style={{ flex: 1 }}
            behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          >
            <TouchableWithoutFeedback onPress={Keyboard.dismiss}>
              <View style={{ flex: 1 }}>
                {/* Top Header Bar */}
                <View style={styles.wizardTopBar}>
                  <Pressable
                    onPress={() => {
                      if (wizardStep === 1) {
                        closeWizard();
                      } else {
                        setWizardStep((prev) => (prev === 3 ? 2 : 1));
                      }
                    }}
                    style={styles.backBtn}
                    disabled={submittingRun}
                  >
                    <Ionicons
                      name="arrow-back"
                      size={22}
                      color={palette.text}
                    />
                  </Pressable>
                  <Text
                    style={[styles.wizardBrandTitle, { color: palette.text }]}
                  >
                    Inventory Pro
                  </Text>
                </View>

                {/* Title + Step Indicator Pill */}
                <View style={styles.wizardTitleRow}>
                  <Text
                    style={[styles.wizardMainTitle, { color: palette.text }]}
                  >
                    New Production Run
                  </Text>
                  <View
                    style={[
                      styles.stepPill,
                      {
                        backgroundColor: palette.surface,
                        borderColor: palette.border,
                      },
                    ]}
                  >
                    <Text
                      style={[styles.stepPillText, { color: palette.muted }]}
                    >
                      Step {wizardStep}/3
                    </Text>
                  </View>
                </View>

                {/* 3-Segment Progress Bar */}
                <View style={styles.progressTrackRow}>
                  <View
                    style={[
                      styles.progressSegment,
                      {
                        backgroundColor:
                          wizardStep >= 1
                            ? palette.accent
                            : palette.border,
                      },
                    ]}
                  />
                  <View
                    style={[
                      styles.progressSegment,
                      {
                        backgroundColor:
                          wizardStep >= 2
                            ? palette.accent
                            : palette.border,
                      },
                    ]}
                  />
                  <View
                    style={[
                      styles.progressSegment,
                      {
                        backgroundColor:
                          wizardStep >= 3
                            ? palette.accent
                            : palette.border,
                      },
                    ]}
                  />
                </View>

                <ScrollView
                  contentContainerStyle={styles.wizardScrollBody}
                  keyboardShouldPersistTaps="handled"
                  showsVerticalScrollIndicator={false}
                >
                  {/* STEP 1/3: Setup Matrix */}
                  {wizardStep === 1 && (
                    <View>
                      <Text
                        style={[
                          styles.sectionStepTitle,
                          { color: palette.text },
                        ]}
                      >
                        Setup Matrix
                      </Text>
                      <Text
                        style={[
                          styles.sectionStepSubtitle,
                          { color: palette.muted },
                        ]}
                      >
                        Select what you are making and where.
                      </Text>

                      <Text
                        style={[styles.inputLabel, { color: palette.text }]}
                      >
                        Recipe Template
                      </Text>
                      <Pressable
                        style={[
                          styles.selectBox,
                          {
                            backgroundColor: palette.surface,
                            borderColor: palette.borderStrong,
                          },
                        ]}
                        onPress={() => {
                          setPickerSearch('');
                          setActivePicker('recipe');
                        }}
                        disabled={submittingRun}
                      >
                        <Text
                          style={[styles.selectText, { color: palette.text }]}
                          numberOfLines={1}
                        >
                          {selectedRecipeName}
                        </Text>
                        <Ionicons
                          name="chevron-down"
                          size={16}
                          color={palette.muted}
                        />
                      </Pressable>

                      <Text
                        style={[styles.inputLabel, { color: palette.text }]}
                      >
                        Output Variant
                      </Text>
                      <Pressable
                        style={[
                          styles.selectBox,
                          {
                            backgroundColor: palette.surface,
                            borderColor: palette.borderStrong,
                          },
                        ]}
                        onPress={() => {
                          setPickerSearch('');
                          setActivePicker('outputVariant');
                        }}
                        disabled={submittingRun}
                      >
                        <Text
                          style={[
                            styles.selectText,
                            {
                              color: selectedOutputName
                                ? palette.text
                                : palette.subtle,
                            },
                          ]}
                          numberOfLines={1}
                        >
                          {selectedOutputName || 'Select output variant'}
                        </Text>
                        <Ionicons
                          name="chevron-down"
                          size={16}
                          color={palette.muted}
                        />
                      </Pressable>

                      <Text
                        style={[styles.inputLabel, { color: palette.text }]}
                      >
                        Production Location
                      </Text>
                      <Pressable
                        style={[
                          styles.selectBox,
                          {
                            backgroundColor: palette.surface,
                            borderColor: palette.borderStrong,
                          },
                        ]}
                        onPress={() => {
                          setPickerSearch('');
                          setActivePicker('location');
                        }}
                        disabled={submittingRun}
                      >
                        <Text
                          style={[
                            styles.selectText,
                            {
                              color: selectedLocationName
                                ? palette.text
                                : palette.subtle,
                            },
                          ]}
                          numberOfLines={1}
                        >
                          {selectedLocationName || 'Select production location'}
                        </Text>
                        <Ionicons
                          name="chevron-down"
                          size={16}
                          color={palette.muted}
                        />
                      </Pressable>

                      {/* Number Of Batches Card */}
                      <View
                        style={[
                          styles.batchCard,
                          {
                            backgroundColor: palette.surface,
                            borderColor: palette.border,
                          },
                        ]}
                      >
                        <View style={styles.batchHeaderRow}>
                          <Ionicons
                            name="grid-outline"
                            size={16}
                            color={palette.text}
                          />
                          <Text
                            style={[
                              styles.batchCardLabel,
                              { color: palette.text },
                            ]}
                          >
                            Number Of Batches
                          </Text>
                        </View>
                        <View style={styles.batchInputRow}>
                          <TextInput
                            style={[
                              styles.batchInput,
                              { color: palette.text },
                            ]}
                            keyboardType="numeric"
                            value={batchCountText}
                            onChangeText={setBatchCountText}
                            placeholder="1"
                            placeholderTextColor={palette.subtle}
                            editable={!submittingRun}
                          />
                          <Text
                            style={[
                              styles.batchSuffix,
                              { color: palette.subtle },
                            ]}
                          >
                            Batches
                          </Text>
                        </View>
                      </View>

                      {/* Target Yield Quantity Card */}
                      <View
                        style={[
                          styles.yieldCard,
                          {
                            backgroundColor: palette.surface,
                            borderColor: palette.border,
                          },
                        ]}
                      >
                        <Text
                          style={[
                            styles.yieldCardLabel,
                            { color: palette.text },
                          ]}
                        >
                          Target Yield Quantity
                        </Text>
                        <TextInput
                          style={[
                            styles.yieldValueInput,
                            { color: palette.text },
                          ]}
                          keyboardType="decimal-pad"
                          value={targetYieldText}
                          onChangeText={setTargetYieldText}
                          placeholder="14"
                          placeholderTextColor={palette.subtle}
                          editable={!submittingRun}
                        />
                      </View>
                    </View>
                  )}

                  {/* STEP 2/3: Bill of Materials */}
                  {wizardStep === 2 && (
                    <View>
                      <Text
                        style={[
                          styles.sectionStepTitle,
                          { color: palette.text },
                        ]}
                      >
                        Bill of Materials
                      </Text>
                      <Text
                        style={[
                          styles.sectionStepSubtitle,
                          { color: palette.muted },
                        ]}
                      >
                        Provide the amount required per batch. Total deductions
                        are strictly calculated based on your {numericBatches}{' '}
                        batches.
                      </Text>

                      <View style={{ gap: 12 }}>
                        {computedIngredients.map((row) => (
                          <View
                            key={row.localId}
                            style={[
                              styles.bomCard,
                              {
                                backgroundColor: palette.surface,
                                borderColor: palette.border,
                              },
                            ]}
                          >
                            <View style={styles.bomCardTop}>
                              <View style={{ flex: 1 }}>
                                <Text
                                  style={[
                                    styles.bomCardTitle,
                                    { color: palette.text },
                                  ]}
                                >
                                  {row.variantName}
                                </Text>
                                <Text
                                  style={[
                                    styles.bomCardSub,
                                    { color: palette.muted },
                                  ]}
                                >
                                  Amount Per Batch
                                </Text>
                              </View>
                              <Pressable
                                onPress={() =>
                                  setRunIngredients((prev) =>
                                    prev.filter((i) => i.localId !== row.localId)
                                  )
                                }
                                hitSlop={8}
                              >
                                <Ionicons
                                  name="trash-outline"
                                  size={17}
                                  color={palette.danger}
                                />
                              </Pressable>
                            </View>

                            <TextInput
                              style={[
                                styles.perBatchInput,
                                {
                                  backgroundColor: palette.surface,
                                  borderColor: palette.borderStrong,
                                  color: palette.text,
                                },
                              ]}
                              keyboardType="decimal-pad"
                              value={row.amountPerBatchText}
                              onChangeText={(txt) =>
                                setRunIngredients((prev) =>
                                  prev.map((i) =>
                                    i.localId === row.localId
                                      ? { ...i, amountPerBatchText: txt }
                                      : i
                                  )
                                )
                              }
                              editable={!submittingRun}
                            />

                            <View
                              style={[
                                styles.totalToUseBox,
                                {
                                  backgroundColor: palette.bg,
                                  borderColor: palette.border,
                                },
                              ]}
                            >
                              <Text
                                style={[
                                  styles.totalToUseLabel,
                                  { color: palette.subtle },
                                ]}
                              >
                                Total To Be Used
                              </Text>
                              <Text
                                style={[
                                  styles.totalToUseValue,
                                  { color: palette.text },
                                ]}
                              >
                                {row.totalToUse}
                              </Text>
                            </View>
                          </View>
                        ))}
                      </View>

                      {/* Add Material to Run */}
                      <Text
                        style={[
                          styles.inputLabel,
                          { marginTop: 18, color: palette.text },
                        ]}
                      >
                        Add Material to Run
                      </Text>
                      <View style={styles.addMaterialRow}>
                        <Pressable
                          style={[
                            styles.addMaterialSearchBox,
                            {
                              backgroundColor: palette.surface,
                              borderColor: palette.borderStrong,
                            },
                          ]}
                          onPress={() => {
                            setPickerSearch('');
                            setActivePicker('addMaterial');
                          }}
                          disabled={submittingRun}
                        >
                          <Text
                            style={[
                              styles.placeholderText,
                              { color: palette.subtle },
                            ]}
                            numberOfLines={1}
                          >
                            Search Item......
                          </Text>
                          <Ionicons
                            name="chevron-down"
                            size={16}
                            color={palette.muted}
                          />
                        </Pressable>

                        <Pressable
                          style={[
                            styles.addBlueBtn,
                            { backgroundColor: palette.accent },
                          ]}
                          onPress={() => {
                            setPickerSearch('');
                            setActivePicker('addMaterial');
                          }}
                          disabled={submittingRun}
                        >
                          <Text style={styles.addBlueBtnText}>Add</Text>
                        </Pressable>
                      </View>
                    </View>
                  )}

                  {/* STEP 3/3: Review & Execute */}
                  {wizardStep === 3 && (
                    <View>
                      <Text
                        style={[
                          styles.sectionStepTitle,
                          { color: palette.text },
                        ]}
                      >
                        Review & Execute
                      </Text>
                      <Text
                        style={[
                          styles.sectionStepSubtitle,
                          { color: palette.muted },
                        ]}
                      >
                        Please verify the production parameters before
                        executing.
                      </Text>

                      {/* Target/Output Card */}
                      <View
                        style={[
                          styles.reviewTargetCard,
                          {
                            backgroundColor: palette.surface,
                            borderColor: palette.border,
                          },
                        ]}
                      >
                        <Text
                          style={[
                            styles.reviewTinyMuted,
                            { color: palette.subtle },
                          ]}
                        >
                          Target/Output
                        </Text>
                        <Text
                          style={[
                            styles.reviewOutputName,
                            { color: palette.text },
                          ]}
                        >
                          {selectedOutputName || 'Manufactured Item'}
                        </Text>
                        <View
                          style={[
                            styles.batchBadgePill,
                            { backgroundColor: palette.accentSoft },
                          ]}
                        >
                          <Text
                            style={[
                              styles.batchBadgeText,
                              { color: palette.accentText },
                            ]}
                          >
                            {numericBatches} Batches
                          </Text>
                        </View>
                      </View>

                      {/* Total Material Deduction */}
                      <Text
                        style={[
                          styles.deductionHeading,
                          { color: palette.muted },
                        ]}
                      >
                        TOTAL MATERIAL DEDUCTION
                      </Text>

                      {computedIngredients.length === 0 ? (
                        <View
                          style={[
                            styles.deductionRowCard,
                            {
                              backgroundColor: palette.surface,
                              borderColor: palette.border,
                            },
                          ]}
                        >
                          <Text
                            style={[
                              styles.placeholderText,
                              { color: palette.subtle },
                            ]}
                          >
                            No manual materials added
                          </Text>
                          <Text
                            style={[
                              styles.deductionQty,
                              { color: palette.text },
                            ]}
                          >
                            0
                          </Text>
                        </View>
                      ) : (
                        <View style={{ gap: 8, marginBottom: 14 }}>
                          {computedIngredients.map((row) => (
                            <View
                              key={row.localId}
                              style={[
                                styles.deductionRowCard,
                                {
                                  backgroundColor: palette.surface,
                                  borderColor: palette.border,
                                },
                              ]}
                            >
                              <Text
                                style={[
                                  styles.deductionMatName,
                                  { color: palette.text },
                                ]}
                              >
                                {row.variantName}
                              </Text>
                              <Text
                                style={[
                                  styles.deductionQty,
                                  { color: palette.text },
                                ]}
                              >
                                {row.totalToUse}
                              </Text>
                            </View>
                          ))}
                        </View>
                      )}

                      {/* Optional Notes */}
                      <Text
                        style={[styles.inputLabel, { color: palette.text }]}
                      >
                        Notes (Optional)
                      </Text>
                      <TextInput
                        style={[
                          styles.notesInput,
                          {
                            backgroundColor: palette.surface,
                            borderColor: palette.borderStrong,
                            color: palette.text,
                          },
                        ]}
                        placeholder="Add production run notes..."
                        placeholderTextColor={palette.subtle}
                        value={notesInput}
                        onChangeText={setNotesInput}
                        editable={!submittingRun}
                      />

                      {/* Confirmation Checkbox Card */}
                      <Pressable
                        style={[
                          styles.confirmCard,
                          {
                            backgroundColor: palette.surface,
                            borderColor: palette.border,
                          },
                        ]}
                        onPress={() =>
                          setConfirmedAccurate((prev) => !prev)
                        }
                        disabled={submittingRun}
                      >
                        <View
                          style={[
                            styles.checkboxBox,
                            { borderColor: palette.borderStrong },
                            confirmedAccurate && {
                              backgroundColor: palette.accent,
                              borderColor: palette.accent,
                            },
                          ]}
                        >
                          {confirmedAccurate && (
                            <Ionicons
                              name="checkmark"
                              size={14}
                              color="#FFFFFF"
                            />
                          )}
                        </View>
                        <View style={{ flex: 1 }}>
                          <Text
                            style={[
                              styles.confirmTitle,
                              { color: palette.text },
                            ]}
                          >
                            I confirm this values are accurate
                          </Text>
                          <Text
                            style={[
                              styles.confirmDesc,
                              { color: palette.muted },
                            ]}
                          >
                            Executing this run will instantly deduct the
                            referenced materials from your inventory and inject
                            the output product.
                          </Text>
                        </View>
                      </Pressable>
                    </View>
                  )}
                </ScrollView>

                {/* Wizard Bottom Action Bar */}
                <View
                  style={[
                    styles.wizardFooter,
                    {
                      backgroundColor: palette.bg,
                      borderTopColor: palette.border,
                    },
                  ]}
                >
                  {wizardStep === 1 && (
                    <>
                      <Pressable
                        style={[
                          styles.secondaryFooterBtn,
                          {
                            backgroundColor: palette.surface,
                            borderColor: palette.borderStrong,
                          },
                        ]}
                        onPress={closeWizard}
                        disabled={submittingRun}
                      >
                        <Text
                          style={[
                            styles.secondaryFooterText,
                            { color: palette.text },
                          ]}
                        >
                          Cancel
                        </Text>
                      </Pressable>

                      <Pressable
                        style={[
                          styles.primaryFooterBtn,
                          { backgroundColor: palette.accent },
                        ]}
                        onPress={handleGoToStep2}
                        disabled={submittingRun}
                      >
                        <Text style={styles.primaryFooterText}>
                          Continue To Ingredients  →
                        </Text>
                      </Pressable>
                    </>
                  )}

                  {wizardStep === 2 && (
                    <>
                      <Pressable
                        style={[
                          styles.secondaryFooterBtn,
                          {
                            backgroundColor: palette.surface,
                            borderColor: palette.borderStrong,
                          },
                        ]}
                        onPress={() => setWizardStep(1)}
                        disabled={submittingRun}
                      >
                        <Text
                          style={[
                            styles.secondaryFooterText,
                            { color: palette.text },
                          ]}
                        >
                          Back
                        </Text>
                      </Pressable>

                      <Pressable
                        style={[
                          styles.primaryFooterBtn,
                          { backgroundColor: palette.accent },
                        ]}
                        onPress={handleGoToStep3}
                        disabled={submittingRun}
                      >
                        <Text style={styles.primaryFooterText}>
                          Review Run  →
                        </Text>
                      </Pressable>
                    </>
                  )}

                  {wizardStep === 3 && (
                    <>
                      <Pressable
                        style={[
                          styles.secondaryFooterBtn,
                          {
                            backgroundColor: palette.surface,
                            borderColor: palette.borderStrong,
                          },
                        ]}
                        onPress={() => setWizardStep(2)}
                        disabled={submittingRun}
                      >
                        <Text
                          style={[
                            styles.secondaryFooterText,
                            { color: palette.text },
                          ]}
                        >
                          Back
                        </Text>
                      </Pressable>

                      <Pressable
                        style={[
                          styles.primaryFooterBtn,
                          { backgroundColor: palette.accent },
                          submittingRun && { opacity: 0.65 },
                        ]}
                        onPress={handleExecuteRun}
                        disabled={submittingRun}
                      >
                        {submittingRun ? (
                          <ActivityIndicator color="#FFFFFF" />
                        ) : (
                          <Text style={styles.primaryFooterText}>
                            Execute Run  →
                          </Text>
                        )}
                      </Pressable>
                    </>
                  )}
                </View>

                {/* Picker Modal for Recipe, Output Variant, Location, and Material */}
                <Modal
                  visible={activePicker !== null}
                  transparent
                  animationType="fade"
                  onRequestClose={() => setActivePicker(null)}
                >
                  <View
                    style={[
                      styles.pickerBackdrop,
                      { backgroundColor: palette.backdrop },
                    ]}
                  >
                    <View
                      style={[
                        styles.pickerCard,
                        {
                          backgroundColor: palette.surface,
                          borderColor: palette.border,
                        },
                      ]}
                    >
                      <View style={styles.pickerHeader}>
                        <Text
                          style={[
                            styles.pickerTitle,
                            { color: palette.text },
                          ]}
                        >
                          {activePicker === 'recipe'
                            ? 'Select Recipe Template'
                            : activePicker === 'outputVariant'
                              ? 'Select Output Variant'
                              : activePicker === 'location'
                                ? 'Select Production Location'
                                : 'Add Material to Run'}
                        </Text>
                        <Pressable onPress={() => setActivePicker(null)}>
                          <Ionicons
                            name="close"
                            size={20}
                            color={palette.muted}
                          />
                        </Pressable>
                      </View>

                      {activePicker !== 'location' && (
                        <TextInput
                          style={[
                            styles.pickerSearchInput,
                            {
                              backgroundColor: palette.bg,
                              borderColor: palette.borderStrong,
                              color: palette.text,
                            },
                          ]}
                          placeholder="Search..."
                          placeholderTextColor={palette.subtle}
                          value={pickerSearch}
                          onChangeText={setPickerSearch}
                        />
                      )}

                      <ScrollView style={{ maxHeight: 260 }}>
                        {activePicker === 'recipe' && (
                          <>
                            <Pressable
                              style={styles.pickerOption}
                              onPress={() => handleSelectRecipe(null)}
                            >
                              <Text
                                style={[
                                  styles.pickerOptionText,
                                  { color: palette.text },
                                ]}
                              >
                                Custom/Manual Run
                              </Text>
                            </Pressable>
                            {recipes
                              .filter((r) =>
                                r.name
                                  .toLowerCase()
                                  .includes(pickerSearch.trim().toLowerCase())
                              )
                              .map((rec) => (
                                <Pressable
                                  key={rec.id}
                                  style={styles.pickerOption}
                                  onPress={() => handleSelectRecipe(rec)}
                                >
                                  <Text
                                    style={[
                                      styles.pickerOptionText,
                                      { color: palette.text },
                                    ]}
                                  >
                                    {rec.name}
                                  </Text>
                                </Pressable>
                              ))}
                          </>
                        )}

                        {activePicker === 'outputVariant' &&
                          filteredVariants.map((v) => (
                            <Pressable
                              key={v.id}
                              style={styles.pickerOption}
                              onPress={() => {
                                setOutputVariantId(v.id);
                                setActivePicker(null);
                              }}
                            >
                              <Text
                                style={[
                                  styles.pickerOptionText,
                                  { color: palette.text },
                                ]}
                              >
                                {v.sku ? `${v.name} (${v.sku})` : v.name}
                              </Text>
                            </Pressable>
                          ))}

                        {activePicker === 'location' &&
                          locations.map((loc) => (
                            <Pressable
                              key={loc.id}
                              style={styles.pickerOption}
                              onPress={() => {
                                setLocationId(loc.id);
                                setActivePicker(null);
                              }}
                            >
                              <Text
                                style={[
                                  styles.pickerOptionText,
                                  { color: palette.text },
                                ]}
                              >
                                {loc.name}
                              </Text>
                            </Pressable>
                          ))}

                        {activePicker === 'addMaterial' &&
                          filteredVariants.map((v) => (
                            <Pressable
                              key={v.id}
                              style={styles.pickerOption}
                              onPress={() => handleAddMaterial(v)}
                            >
                              <Text
                                style={[
                                  styles.pickerOptionText,
                                  { color: palette.text },
                                ]}
                              >
                                {v.sku ? `${v.name} (${v.sku})` : v.name}
                              </Text>
                            </Pressable>
                          ))}
                      </ScrollView>
                    </View>
                  </View>
                </Modal>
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
  scrollContent: {
    paddingBottom: 150,
  },
  searchSection: {
    paddingHorizontal: 20,
    marginTop: 8,
  },
  searchBox: {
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
  cardsSection: {
    paddingHorizontal: 20,
    marginTop: 14,
    gap: 12,
  },
  emptyText: {
    textAlign: 'center',
    color: '#64748B',
    marginTop: 24,
    fontSize: 14,
  },
  errorBox: {
    alignItems: 'center',
    marginTop: 28,
    gap: 10,
    padding: 20,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    backgroundColor: '#FFFFFF',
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
  runCard: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 14,
    padding: 14,
  },
  cardTopRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 10,
  },
  productTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: '#0F172A',
  },
  runDateText: {
    fontSize: 12,
    color: '#64748B',
    marginTop: 2,
  },
  qtyGainText: {
    fontSize: 14,
    fontWeight: '700',
    color: '#16A34A',
  },
  cardDivider: {
    height: 1,
    backgroundColor: '#F1F5F9',
    marginVertical: 10,
  },
  cardBottomRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  materialCostLabel: {
    fontSize: 12,
    color: '#64748B',
  },
  costBadge: {
    backgroundColor: '#F1F5F9',
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  costBadgeText: {
    fontSize: 13,
    fontWeight: '800',
    color: '#0F172A',
  },
  paginationWrapper: {
    marginTop: 6,
  },
  paginationBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    gap: 8,
  },
  paginationSummaryText: {
    fontSize: 11,
    color: '#64748B',
    flex: 1,
  },
  pageSizeBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 7,
    paddingHorizontal: 8,
    paddingVertical: 4,
    backgroundColor: '#F8FAFC',
  },
  pageSizeText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#0F172A',
  },
  pageArrowsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  pageArrowBtn: {
    padding: 2,
  },
  pageFractionText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#334155',
  },
  pageSizeMenu: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 10,
    marginTop: 6,
    padding: 4,
    alignSelf: 'flex-end',
    minWidth: 120,
  },
  pageSizeMenuItem: {
    paddingVertical: 7,
    paddingHorizontal: 10,
    borderRadius: 6,
  },
  pageSizeMenuItemActive: {
    backgroundColor: '#EFF6FF',
  },
  pageSizeMenuText: {
    fontSize: 12,
    color: '#0F172A',
  },
  detailBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.45)',
    justifyContent: 'center',
    padding: 20,
  },
  detailCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 18,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  detailHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 14,
  },
  detailTitle: {
    flex: 1,
    fontSize: 17,
    fontWeight: '700',
    color: '#0F172A',
  },
  detailCloseBtn: {
    width: 30,
    height: 30,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    alignItems: 'center',
    justifyContent: 'center',
  },
  detailRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  detailLabel: {
    fontSize: 13,
    color: '#64748B',
  },
  detailValue: {
    fontSize: 13,
    fontWeight: '700',
    color: '#0F172A',
  },
  wizardScreen: {
    flex: 1,
    backgroundColor: '#FFFFFF',
  },
  wizardTopBar: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 12,
    gap: 12,
  },
  backBtn: {
    padding: 4,
  },
  wizardBrandTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: '#0F172A',
  },
  wizardTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    marginTop: 4,
  },
  wizardMainTitle: {
    fontSize: 20,
    fontWeight: '800',
    color: '#0F172A',
  },
  stepPill: {
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    backgroundColor: '#F8FAFC',
  },
  stepPillText: {
    fontSize: 11,
    fontWeight: '600',
    color: '#475569',
  },
  progressTrackRow: {
    flexDirection: 'row',
    paddingHorizontal: 20,
    gap: 8,
    marginTop: 12,
    marginBottom: 6,
  },
  progressSegment: {
    flex: 1,
    height: 5,
    borderRadius: 999,
  },
  wizardScrollBody: {
    padding: 20,
    paddingBottom: 40,
  },
  sectionStepTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: '#0F172A',
  },
  sectionStepSubtitle: {
    fontSize: 12,
    color: '#64748B',
    marginTop: 3,
    marginBottom: 16,
  },
  inputLabel: {
    fontSize: 13,
    fontWeight: '600',
    color: '#0F172A',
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
    height: 42,
    backgroundColor: '#FFFFFF',
    marginBottom: 14,
    gap: 8,
  },
  selectText: {
    fontSize: 13,
    color: '#0F172A',
    flex: 1,
  },
  placeholderText: {
    color: '#94A3B8',
    fontSize: 13,
  },
  batchCard: {
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 14,
    padding: 14,
    backgroundColor: '#FFFFFF',
    marginBottom: 12,
  },
  batchHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 8,
  },
  batchCardLabel: {
    fontSize: 13,
    fontWeight: '700',
    color: '#0F172A',
  },
  batchInputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  batchInput: {
    flex: 1,
    fontSize: 15,
    fontWeight: '600',
    color: '#0F172A',
    paddingVertical: 4,
  },
  batchSuffix: {
    fontSize: 12,
    color: '#94A3B8',
  },
  yieldCard: {
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 14,
    padding: 14,
    backgroundColor: '#FFFFFF',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  yieldCardLabel: {
    fontSize: 13,
    fontWeight: '700',
    color: '#0F172A',
  },
  yieldValueInput: {
    fontSize: 16,
    fontWeight: '800',
    color: '#0F172A',
    textAlign: 'right',
    minWidth: 60,
  },
  bomCard: {
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 14,
    padding: 14,
    backgroundColor: '#FFFFFF',
    gap: 10,
  },
  bomCardTop: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
  },
  bomCardTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: '#0F172A',
  },
  bomCardSub: {
    fontSize: 11,
    color: '#64748B',
    marginTop: 2,
  },
  perBatchInput: {
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 10,
    paddingHorizontal: 12,
    height: 40,
    fontSize: 14,
    fontWeight: '600',
    color: '#0F172A',
    backgroundColor: '#FFFFFF',
  },
  totalToUseBox: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    backgroundColor: '#F8FAFC',
  },
  totalToUseLabel: {
    fontSize: 12,
    color: '#94A3B8',
  },
  totalToUseValue: {
    fontSize: 15,
    fontWeight: '800',
    color: '#0F172A',
  },
  addMaterialRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  addMaterialSearchBox: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 10,
    paddingHorizontal: 12,
    height: 40,
    backgroundColor: '#FFFFFF',
  },
  addBlueBtn: {
    backgroundColor: '#2563EB',
    paddingHorizontal: 16,
    height: 40,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  addBlueBtnText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '700',
  },
  reviewTargetCard: {
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 14,
    padding: 16,
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    marginBottom: 16,
  },
  reviewTinyMuted: {
    fontSize: 11,
    color: '#94A3B8',
  },
  reviewOutputName: {
    fontSize: 16,
    fontWeight: '800',
    color: '#0F172A',
    marginTop: 4,
    textAlign: 'center',
  },
  batchBadgePill: {
    marginTop: 8,
    backgroundColor: '#EFF6FF',
    paddingHorizontal: 12,
    paddingVertical: 4,
    borderRadius: 999,
  },
  batchBadgeText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#2563EB',
  },
  deductionHeading: {
    fontSize: 11,
    fontWeight: '700',
    color: '#64748B',
    letterSpacing: 0.4,
    marginBottom: 8,
  },
  deductionRowCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    backgroundColor: '#FFFFFF',
  },
  deductionMatName: {
    fontSize: 14,
    fontWeight: '700',
    color: '#0F172A',
  },
  deductionQty: {
    fontSize: 14,
    fontWeight: '800',
    color: '#0F172A',
  },
  notesInput: {
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 10,
    paddingHorizontal: 12,
    height: 42,
    fontSize: 13,
    color: '#0F172A',
    backgroundColor: '#FFFFFF',
    marginBottom: 14,
  },
  confirmCard: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 12,
    padding: 12,
    backgroundColor: '#FFFFFF',
  },
  checkboxBox: {
    width: 20,
    height: 20,
    borderRadius: 5,
    borderWidth: 1.5,
    borderColor: '#CBD5E1',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 2,
  },
  confirmTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: '#0F172A',
  },
  confirmDesc: {
    fontSize: 11,
    color: '#64748B',
    marginTop: 2,
    lineHeight: 16,
  },
  wizardFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingVertical: 14,
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
    gap: 12,
  },
  secondaryFooterBtn: {
    paddingHorizontal: 18,
    height: 42,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#FFFFFF',
  },
  secondaryFooterText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#334155',
  },
  primaryFooterBtn: {
    flex: 1,
    height: 42,
    borderRadius: 10,
    backgroundColor: '#2563EB',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 12,
  },
  primaryFooterText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  pickerBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.45)',
    justifyContent: 'center',
    padding: 20,
  },
  pickerCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  pickerHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  pickerTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: '#0F172A',
  },
  pickerSearchInput: {
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 10,
    paddingHorizontal: 12,
    height: 40,
    fontSize: 13,
    color: '#0F172A',
    marginBottom: 10,
  },
  pickerOption: {
    paddingVertical: 11,
    paddingHorizontal: 12,
    borderRadius: 8,
  },
  pickerOptionText: {
    fontSize: 14,
    color: '#0F172A',
  },
});