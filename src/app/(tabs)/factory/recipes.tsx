import FloatingCreateButton from '@/components/floating-create-button';
import SectionHeader from '@/components/section-header';
import SectionHeading from '@/components/section-heading';
import { apiRequest } from '@/constants/api';
import { useThemeContext } from '@/context/theme-context';
import { Ionicons } from '@expo/vector-icons';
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
  Text,
  TextInput,
  TouchableWithoutFeedback,
  View,
} from 'react-native';
import {
  SafeAreaView,
  useSafeAreaInsets,
} from 'react-native-safe-area-context';

type RecipeIngredient = {
  id: string;
  variantId: string;
  variantName: string;
  quantity: number;
};

type FactoryRecipe = {
  id: string;
  name: string;
  outputVariantId: string;
  outputVariantName: string;
  baseYieldQuantity: number;
  isActive: boolean;
  ingredients: RecipeIngredient[];
};

type VariantOption = {
  id: string;
  name: string;
  sku?: string;
  defaultPrice?: number;
};

type DraftIngredientRow = {
  localId: string;
  variantId: string;
  variantName: string;
  quantityText: string;
};

type ActivePicker =
  | { type: 'outputVariant' }
  | { type: 'ingredientVariant'; localId: string }
  | null;

const createEmptyIngredientRow = (index: number): DraftIngredientRow => ({
  localId: `ing-${Date.now()}-${index}`,
  variantId: '',
  variantName: '',
  quantityText: '1',
});

const formatMoney = (val: number): string =>
  (Number.isFinite(val) ? val : 0).toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });

export default function RecipesScreen() {
  const { theme } = useThemeContext();
  const isDark = theme === 'dark';
  const insets = useSafeAreaInsets();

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
            accentText: '#60A5FA',
            success: '#4ADE80',
            successBg: 'rgba(22, 163, 74, 0.2)',
            successBorder: 'rgba(74, 222, 128, 0.45)',
            danger: '#F87171',
            dangerBorder: 'rgba(248, 113, 113, 0.5)',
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
            accentText: '#2563EB',
            success: '#15803D',
            successBg: '#DCFCE7',
            successBorder: '#86EFAC',
            danger: '#DC2626',
            dangerBorder: '#FCA5A5',
            backdrop: 'rgba(15, 23, 42, 0.45)',
          },
    [isDark]
  );

  const [recipes, setRecipes] = useState<FactoryRecipe[]>([]);
  const [variants, setVariants] = useState<VariantOption[]>([]);
  const [variantNameMap, setVariantNameMap] = useState<Map<string, string>>(() => new Map());

  const [searchQuery, setSearchQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [togglingId, setTogglingId] = useState<string | null>(null);
  const [error, setError] = useState('');

  // Create New Recipe Modal (POST /factory/recipes)
  const [createVisible, setCreateVisible] = useState(false);
  const [recipeNameInput, setRecipeNameInput] = useState('');
  const [outputVariantId, setOutputVariantId] = useState('');
  const [baseYieldInput, setBaseYieldInput] = useState('1');
  const [draftIngredients, setDraftIngredients] = useState<
    DraftIngredientRow[]
  >([createEmptyIngredientRow(0)]);
  const [activePicker, setActivePicker] = useState<ActivePicker>(null);
  const [pickerSearch, setPickerSearch] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const mapRawRecipe = useCallback(
    (
      rawItem: any,
      idx: number,
      vMap: Map<string, string>,
      explicitIngredients?: any[]
    ): FactoryRecipe => {
      const id = String(rawItem?.id || rawItem?.recipe_id || `rec-${idx + 1}`);
      const outId = String(
        rawItem?.output_variant_id || rawItem?.output_variant?.id || ''
      );
      const outName =
        String(
          rawItem?.output_variant_name ||
            rawItem?.output_variant?.name ||
            rawItem?.output_name ||
            ''
        ).trim() ||
        vMap.get(outId) ||
        'Unknown Output';

      const rawIngredients: any[] = Array.isArray(explicitIngredients)
        ? explicitIngredients
        : Array.isArray(rawItem?.ingredients)
          ? rawItem.ingredients
          : Array.isArray(rawItem?.bill_of_materials)
            ? rawItem.bill_of_materials
            : [];

      const mappedIngredients: RecipeIngredient[] = rawIngredients.map(
        (ing: any, iIdx: number) => {
          const ingVarId = String(ing?.variant_id || ing?.id || '');
          const ingName =
            String(
              ing?.variant_name || ing?.item_name || ing?.name || ''
            ).trim() ||
            vMap.get(ingVarId) ||
            `Ingredient ${iIdx + 1}`;

          return {
            id: String(ing?.id || `${id}-ing-${iIdx}`),
            variantId: ingVarId,
            variantName: ingName,
            quantity: Number(ing?.quantity ?? ing?.qty ?? 0) || 0,
          };
        }
      );

      return {
        id,
        name: String(rawItem?.name || 'Untitled Recipe').trim(),
        outputVariantId: outId,
        outputVariantName: outName,
        baseYieldQuantity:
          Number(rawItem?.base_yield_quantity ?? rawItem?.yield ?? 0) || 0,
        isActive:
          rawItem?.is_active !== undefined ? Boolean(rawItem.is_active) : true,
        ingredients: mappedIngredients,
      };
    },
    []
  );

  const fetchRecipesAndVariants = useCallback(
    async (isRefresh = false) => {
      try {
        if (isRefresh) {
          setRefreshing(true);
        } else {
          setLoading(true);
        }
        setError('');

        const [recipesRes, variantsRes] = await Promise.allSettled([
          apiRequest('/factory/recipes', 'GET'),
          apiRequest('/items/variants', 'GET'),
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
              const defaultPrice =
                v?.price != null
                  ? Number(v.price)
                  : v?.unit_price != null
                    ? Number(v.unit_price)
                    : undefined;
              vMap.set(id, name);
              nextVariants.push({ id, name, sku, defaultPrice });
            }
          });
        }
        setVariantNameMap(vMap);
        setVariants(nextVariants);

        if (recipesRes.status !== 'fulfilled') {
          throw (
            recipesRes.reason || new Error('Could not load factory recipes.')
          );
        }

        const payload = recipesRes.value;
        const rawList: any[] = Array.isArray(payload?.data?.items)
          ? payload.data.items
          : Array.isArray(payload?.items)
            ? payload.items
            : Array.isArray(payload?.data)
              ? payload.data
              : Array.isArray(payload)
                ? payload
                : [];

        const initialMapped = rawList.map((item, idx) =>
          mapRawRecipe(item, idx, vMap)
        );
        setRecipes(initialMapped);

        // Hydrate Bill of Materials via GET /factory/recipes/{id} if ingredients were omitted in list
        const needsHydration = initialMapped.filter(
          (r) => r.ingredients.length === 0 && r.id
        );
        if (needsHydration.length > 0) {
          const detailResults = await Promise.allSettled(
            needsHydration.map((r) =>
              apiRequest(`/factory/recipes/${encodeURIComponent(r.id)}`, 'GET')
            )
          );

          const hydratedById = new Map<string, FactoryRecipe>();
          detailResults.forEach((res, idx) => {
            if (res.status === 'fulfilled') {
              const dObj = res.value?.data ?? res.value;
              const recObj = dObj?.recipe ?? dObj;
              const ingList = Array.isArray(dObj?.ingredients)
                ? dObj.ingredients
                : undefined;
              if (recObj && typeof recObj === 'object') {
                const targetId = needsHydration[idx].id;
                hydratedById.set(
                  targetId,
                  mapRawRecipe(recObj, idx, vMap, ingList)
                );
              }
            }
          });

          if (hydratedById.size > 0) {
            setRecipes((prev) =>
              prev.map((r) => hydratedById.get(r.id) ?? r)
            );
          }
        }
      } catch (err) {
        setError(
          err instanceof Error ? err.message : 'Could not load factory recipes.'
        );
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [mapRawRecipe]
  );

  useEffect(() => {
    fetchRecipesAndVariants();
  }, [fetchRecipesAndVariants]);

  const filteredRecipes = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return recipes;
    return recipes.filter(
      (r) =>
        r.name.toLowerCase().includes(q) ||
        r.outputVariantName.toLowerCase().includes(q) ||
        r.ingredients.some((ing) =>
          ing.variantName.toLowerCase().includes(q)
        )
    );
  }, [recipes, searchQuery]);

  const filteredVariants = useMemo(() => {
    const q = pickerSearch.trim().toLowerCase();
    if (!q) return variants;
    return variants.filter(
      (v) =>
        v.name.toLowerCase().includes(q) ||
        (v.sku && v.sku.toLowerCase().includes(q))
    );
  }, [variants, pickerSearch]);

  // Estimated ingredient cost total in Create New Recipe form
  const estimatedIngredientsCost = useMemo(() => {
    return draftIngredients.reduce((sum, row) => {
      if (!row.variantId) return sum;
      const v = variants.find((item) => item.id === row.variantId);
      const unitCost = v?.defaultPrice ?? 0;
      const qty = Math.max(0, Number(row.quantityText) || 0);
      return sum + unitCost * qty;
    }, 0);
  }, [draftIngredients, variants]);

  // PATCH /factory/recipes/{id}/toggle
  const handleToggleActive = async (recipe: FactoryRecipe) => {
    if (togglingId) return;
    const nextState = !recipe.isActive;

    try {
      setTogglingId(recipe.id);
      await apiRequest(
        `/factory/recipes/${encodeURIComponent(recipe.id)}/toggle`,
        'PATCH',
        { is_active: nextState }
      );
      setRecipes((prev) =>
        prev.map((r) =>
          r.id === recipe.id ? { ...r, isActive: nextState } : r
        )
      );
    } catch (err) {
      Alert.alert(
        'Status Update Failed',
        err instanceof Error
          ? err.message
          : 'Could not update recipe active status.'
      );
    } finally {
      setTogglingId(null);
    }
  };

  // Create New Recipe Modal Handlers
  const openCreateModal = () => {
    setRecipeNameInput('');
    setOutputVariantId('');
    setBaseYieldInput('1');
    setDraftIngredients([createEmptyIngredientRow(0)]);
    setActivePicker(null);
    setPickerSearch('');
    setCreateVisible(true);
  };

  const closeCreateModal = () => {
    if (submitting) return;
    Keyboard.dismiss();
    setCreateVisible(false);
    setActivePicker(null);
  };

  const handleAddIngredientRow = () => {
    setDraftIngredients((prev) => [
      ...prev,
      createEmptyIngredientRow(prev.length),
    ]);
  };

  const handleRemoveIngredientRow = (localId: string) => {
    setDraftIngredients((prev) => {
      if (prev.length <= 1) {
        return [createEmptyIngredientRow(0)];
      }
      return prev.filter((row) => row.localId !== localId);
    });
  };

  const updateIngredientRow = (
    localId: string,
    patch: Partial<DraftIngredientRow>
  ) => {
    setDraftIngredients((prev) =>
      prev.map((row) =>
        row.localId === localId ? { ...row, ...patch } : row
      )
    );
  };

  // POST /factory/recipes
  const handleSaveRecipe = async () => {
    Keyboard.dismiss();

    const trimmedName = recipeNameInput.trim();
    if (!trimmedName) {
      Alert.alert('Recipe Name Required', 'Please enter a recipe name.');
      return;
    }

    if (!outputVariantId) {
      Alert.alert(
        'Output Product Required',
        'Please select an output product variant.'
      );
      return;
    }

    const yieldQty = Number(baseYieldInput.trim());
    if (
      baseYieldInput.trim() === '' ||
      Number.isNaN(yieldQty) ||
      yieldQty <= 0
    ) {
      Alert.alert(
        'Invalid Yield Quantity',
        'Please enter a valid output quantity greater than 0.'
      );
      return;
    }

    const formattedIngredients: { variant_id: string; quantity: number }[] =
      [];

    for (let i = 0; i < draftIngredients.length; i += 1) {
      const row = draftIngredients[i];
      if (!row.variantId) {
        Alert.alert(
          'Ingredient Required',
          `Please select an ingredient variant for row ${i + 1}.`
        );
        return;
      }
      const ingQty = Number(row.quantityText.trim());
      if (
        row.quantityText.trim() === '' ||
        Number.isNaN(ingQty) ||
        ingQty <= 0
      ) {
        Alert.alert(
          'Invalid Ingredient Quantity',
          `Please enter a valid quantity greater than 0 for ingredient ${i + 1}.`
        );
        return;
      }
      formattedIngredients.push({
        variant_id: row.variantId,
        quantity: ingQty,
      });
    }

    try {
      setSubmitting(true);
      await apiRequest('/factory/recipes', 'POST', {
        name: trimmedName,
        output_variant_id: outputVariantId,
        base_yield_quantity: yieldQty,
        ingredients: formattedIngredients,
      });

      setCreateVisible(false);
      setActivePicker(null);
      await fetchRecipesAndVariants(false);
      Alert.alert('Recipe Created', 'New factory recipe saved successfully.');
    } catch (err) {
      Alert.alert(
        'Create Recipe Failed',
        err instanceof Error ? err.message : 'Could not save factory recipe.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const selectedOutputVariantName =
    variants.find((v) => v.id === outputVariantId)?.name ||
    variantNameMap.get(outputVariantId) ||
    '';

  const modalTopPadding = Math.max(insets.top, 12);
  const modalBottomPadding = Math.max(insets.bottom, 12);

  return (
    <SafeAreaView
      edges={['top', 'left', 'right']}
      style={[styles.container, { backgroundColor: palette.bg }]}
    >
      <SectionHeader title="Inventory Pro" />

      <SectionHeading
        title="Factory Recipes"
        subtitle="Manage production formulas (Bill of Materials) and yields."
      />

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.scrollContent}
        keyboardShouldPersistTaps="handled"
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => fetchRecipesAndVariants(true)}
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
              placeholder="Search recipes or ingredients..."
              placeholderTextColor={palette.subtle}
              value={searchQuery}
              onChangeText={setSearchQuery}
            />
          </View>
        </View>

        {/* Recipes List */}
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
                onPress={() => fetchRecipesAndVariants()}
              >
                <Text style={styles.retryBtnText}>Retry</Text>
              </Pressable>
            </View>
          ) : filteredRecipes.length === 0 ? (
            <Text style={[styles.emptyText, { color: palette.muted }]}>
              No factory recipes found.
            </Text>
          ) : (
            filteredRecipes.map((recipe) => {
              const isToggling = togglingId === recipe.id;

              return (
                <View
                  key={recipe.id}
                  style={[
                    styles.recipeCard,
                    {
                      backgroundColor: palette.surface,
                      borderColor: palette.border,
                    },
                  ]}
                >
                  {/* Top Status Pill + Deactivate/Activate Action Pill */}
                  <View style={styles.cardStatusRow}>
                    <View
                      style={[
                        styles.statusPill,
                        recipe.isActive
                          ? {
                              backgroundColor: palette.successBg,
                              borderColor: palette.successBorder,
                            }
                          : {
                              backgroundColor: palette.surfaceAlt,
                              borderColor: palette.borderStrong,
                            },
                      ]}
                    >
                      <Text
                        style={[
                          styles.statusPillText,
                          {
                            color: recipe.isActive
                              ? palette.success
                              : palette.muted,
                          },
                        ]}
                      >
                        {recipe.isActive ? 'Active' : 'Inactive'}
                      </Text>
                    </View>

                    <Pressable
                      style={[
                        styles.toggleBtn,
                        {
                          backgroundColor: palette.surface,
                          borderColor: recipe.isActive
                            ? palette.dangerBorder
                            : palette.successBorder,
                        },
                      ]}
                      onPress={() => handleToggleActive(recipe)}
                      disabled={isToggling}
                    >
                      {isToggling ? (
                        <ActivityIndicator
                          size="small"
                          color={
                            recipe.isActive ? palette.danger : palette.success
                          }
                        />
                      ) : (
                        <Text
                          style={[
                            styles.toggleBtnText,
                            {
                              color: recipe.isActive
                                ? palette.danger
                                : palette.success,
                            },
                          ]}
                        >
                          {recipe.isActive ? 'Deactivate' : 'Activate'}
                        </Text>
                      )}
                    </Pressable>
                  </View>

                  {/* Recipe Title & Output Yield */}
                  <Text style={[styles.recipeName, { color: palette.text }]}>
                    {recipe.name}
                  </Text>
                  <Text
                    style={[styles.yieldSubtitle, { color: palette.muted }]}
                  >
                    Produces {recipe.baseYieldQuantity} unit(s) of{' '}
                    {recipe.outputVariantName}
                  </Text>

                  <View
                    style={[
                      styles.cardDivider,
                      { backgroundColor: palette.surfaceAlt },
                    ]}
                  />

                  {/* Bill of Materials */}
                  <Text style={[styles.bomHeading, { color: palette.muted }]}>
                    Bill of Materials
                  </Text>

                  {recipe.ingredients.length === 0 ? (
                    <Text
                      style={[
                        styles.noIngredientsText,
                        { color: palette.subtle },
                      ]}
                    >
                      No ingredients listed.
                    </Text>
                  ) : (
                    <View style={{ gap: 8 }}>
                      {recipe.ingredients.map((ing) => (
                        <View key={ing.id} style={styles.bomRow}>
                          <Text
                            style={[
                              styles.bomItemName,
                              { color: palette.text },
                            ]}
                          >
                            {ing.variantName}
                          </Text>
                          <View
                            style={[
                              styles.qtyBadge,
                              {
                                backgroundColor: palette.surfaceAlt,
                                borderColor: palette.borderStrong,
                              },
                            ]}
                          >
                            <Text
                              style={[
                                styles.qtyBadgeText,
                                { color: palette.text },
                              ]}
                            >
                              {ing.quantity}
                            </Text>
                          </View>
                        </View>
                      ))}
                    </View>
                  )}
                </View>
              );
            })
          )}
        </View>
      </ScrollView>

      {/* Floating + New Recipe Button */}
      <FloatingCreateButton title="New Recipe" onPress={openCreateModal} />

      {/* Create New Recipe Screen Modal */}
      <Modal
        visible={createVisible}
        animationType="slide"
        presentationStyle={Platform.OS === 'ios' ? 'pageSheet' : 'fullScreen'}
        statusBarTranslucent
        onRequestClose={closeCreateModal}
      >
        <View
          style={[
            styles.modalScreen,
            {
              backgroundColor: palette.bg,
              paddingTop: modalTopPadding,
            },
          ]}
        >
          <KeyboardAvoidingView
            style={{ flex: 1 }}
            behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          >
            <TouchableWithoutFeedback onPress={Keyboard.dismiss}>
              <View style={{ flex: 1 }}>
                {/* Top Navigation Bar */}
                <View
                  style={[
                    styles.modalTopBar,
                    { borderBottomColor: palette.border },
                  ]}
                >
                  <Pressable
                    onPress={closeCreateModal}
                    style={styles.backBtn}
                    hitSlop={10}
                    disabled={submitting}
                  >
                    <Ionicons
                      name="arrow-back"
                      size={22}
                      color={palette.text}
                    />
                  </Pressable>
                  <Text
                    style={[styles.modalBrandTitle, { color: palette.text }]}
                  >
                    Inventory Pro
                  </Text>
                </View>

                <ScrollView
                  contentContainerStyle={styles.modalScrollBody}
                  keyboardShouldPersistTaps="handled"
                  showsVerticalScrollIndicator={false}
                >
                  <Text style={[styles.modalHeading, { color: palette.text }]}>
                    Create New Recipe
                  </Text>
                  <Text
                    style={[styles.modalSubheading, { color: palette.muted }]}
                  >
                    Define a new Bill of Materials for manufacturing.
                  </Text>

                  {/* Recipe Name */}
                  <Text style={[styles.inputLabel, { color: palette.text }]}>
                    Recipe Name
                  </Text>
                  <TextInput
                    style={[
                      styles.textInput,
                      {
                        backgroundColor: palette.surface,
                        borderColor: palette.borderStrong,
                        color: palette.text,
                      },
                    ]}
                    placeholder="e.g. Premium Noodle"
                    placeholderTextColor={palette.subtle}
                    value={recipeNameInput}
                    onChangeText={setRecipeNameInput}
                    editable={!submitting}
                  />

                  {/* Output Product & Base Yield Quantity */}
                  <Text style={[styles.inputLabel, { color: palette.text }]}>
                    Output Product
                  </Text>
                  <View style={styles.twoColRow}>
                    <Pressable
                      style={[
                        styles.selectBox,
                        {
                          flex: 1.5,
                          backgroundColor: palette.surface,
                          borderColor: palette.borderStrong,
                        },
                      ]}
                      onPress={() => {
                        setPickerSearch('');
                        setActivePicker({ type: 'outputVariant' });
                      }}
                      disabled={submitting}
                    >
                      <Text
                        style={[
                          styles.selectText,
                          {
                            color: selectedOutputVariantName
                              ? palette.text
                              : palette.subtle,
                          },
                        ]}
                        numberOfLines={1}
                      >
                        {selectedOutputVariantName || 'Select Variant'}
                      </Text>
                      <Ionicons
                        name="chevron-down"
                        size={16}
                        color={palette.muted}
                      />
                    </Pressable>

                    <TextInput
                      style={[
                        styles.yieldInput,
                        {
                          flex: 1,
                          backgroundColor: palette.surface,
                          borderColor: palette.borderStrong,
                          color: palette.text,
                        },
                      ]}
                      placeholder="1"
                      placeholderTextColor={palette.subtle}
                      keyboardType="decimal-pad"
                      value={baseYieldInput}
                      onChangeText={setBaseYieldInput}
                      editable={!submitting}
                    />
                  </View>

                  {/* Bill of Material (Ingredient) Header + Add Ingredient */}
                  <View style={styles.bomHeaderRow}>
                    <Text
                      style={[styles.bomFormTitle, { color: palette.text }]}
                    >
                      Bill of Material (Ingredient)
                    </Text>

                    <Pressable
                      style={[
                        styles.addIngredientBtn,
                        {
                          backgroundColor: palette.surface,
                          borderColor: palette.borderStrong,
                        },
                      ]}
                      onPress={handleAddIngredientRow}
                      disabled={submitting}
                    >
                      <Ionicons name="add" size={15} color={palette.text} />
                      <Text
                        style={[
                          styles.addIngredientText,
                          { color: palette.text },
                        ]}
                      >
                        Add Ingredient
                      </Text>
                    </Pressable>
                  </View>

                  {/* Ingredients Container Box */}
                  <View
                    style={[
                      styles.ingredientsContainer,
                      {
                        backgroundColor: palette.surface,
                        borderColor: palette.border,
                      },
                    ]}
                  >
                    {draftIngredients.map((row) => (
                      <View
                        key={row.localId}
                        style={[
                          styles.ingredientPillRow,
                          { backgroundColor: palette.surfaceAlt },
                        ]}
                      >
                        <Pressable
                          style={[
                            styles.ingredientSelect,
                            {
                              backgroundColor: palette.surface,
                              borderColor: palette.border,
                            },
                          ]}
                          onPress={() => {
                            setPickerSearch('');
                            setActivePicker({
                              type: 'ingredientVariant',
                              localId: row.localId,
                            });
                          }}
                          disabled={submitting}
                        >
                          <Text
                            style={[
                              styles.ingredientSelectText,
                              {
                                color: row.variantName
                                  ? palette.text
                                  : palette.subtle,
                              },
                            ]}
                            numberOfLines={1}
                          >
                            {row.variantName || 'Select ingredient'}
                          </Text>
                          <Ionicons
                            name="chevron-down"
                            size={15}
                            color={palette.muted}
                          />
                        </Pressable>

                        <TextInput
                          style={[
                            styles.ingredientQtyInput,
                            {
                              backgroundColor: palette.surface,
                              borderColor: palette.border,
                              color: palette.text,
                            },
                          ]}
                          value={row.quantityText}
                          onChangeText={(txt) =>
                            updateIngredientRow(row.localId, {
                              quantityText: txt,
                            })
                          }
                          keyboardType="decimal-pad"
                          placeholder="1"
                          placeholderTextColor={palette.subtle}
                          editable={!submitting}
                        />

                        <Pressable
                          onPress={() => handleRemoveIngredientRow(row.localId)}
                          disabled={submitting}
                          hitSlop={8}
                          style={styles.trashIconBtn}
                        >
                          <Ionicons
                            name="trash-outline"
                            size={17}
                            color={palette.danger}
                          />
                        </Pressable>
                      </View>
                    ))}
                  </View>

                  {/* Estimated Cost Summary */}
                  {estimatedIngredientsCost > 0 && (
                    <Text
                      style={[
                        styles.estimatedCostText,
                        { color: palette.muted },
                      ]}
                    >
                      ETB {formatMoney(estimatedIngredientsCost)}
                    </Text>
                  )}
                </ScrollView>

                {/* Bottom Footer: Cancel & Save Recipe */}
                <View
                  style={[
                    styles.modalFooterRow,
                    {
                      backgroundColor: palette.bg,
                      borderTopColor: palette.border,
                      paddingBottom: modalBottomPadding,
                    },
                  ]}
                >
                  <Pressable
                    style={[
                      styles.cancelFooterBtn,
                      {
                        backgroundColor: palette.surface,
                        borderColor: palette.borderStrong,
                      },
                    ]}
                    onPress={closeCreateModal}
                    disabled={submitting}
                  >
                    <Text
                      style={[styles.cancelFooterText, { color: palette.text }]}
                    >
                      Cancel
                    </Text>
                  </Pressable>

                  <Pressable
                    style={[
                      styles.saveFooterBtn,
                      { backgroundColor: palette.accent },
                      submitting && { opacity: 0.65 },
                    ]}
                    onPress={handleSaveRecipe}
                    disabled={submitting}
                  >
                    {submitting ? (
                      <ActivityIndicator color="#FFFFFF" />
                    ) : (
                      <Text style={styles.saveFooterText}>Save Recipe</Text>
                    )}
                  </Pressable>
                </View>

                {/* Variant Picker Modal */}
                <Modal
                  visible={activePicker !== null}
                  transparent
                  animationType="fade"
                  statusBarTranslucent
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
                          style={[styles.pickerTitle, { color: palette.text }]}
                        >
                          {activePicker?.type === 'outputVariant'
                            ? 'Select Output Variant'
                            : 'Select Ingredient'}
                        </Text>
                        <Pressable onPress={() => setActivePicker(null)}>
                          <Ionicons
                            name="close"
                            size={20}
                            color={palette.muted}
                          />
                        </Pressable>
                      </View>

                      <TextInput
                        style={[
                          styles.pickerSearchInput,
                          {
                            backgroundColor: palette.bg,
                            borderColor: palette.borderStrong,
                            color: palette.text,
                          },
                        ]}
                        placeholder="Search variants..."
                        placeholderTextColor={palette.subtle}
                        value={pickerSearch}
                        onChangeText={setPickerSearch}
                      />

                      <ScrollView style={{ maxHeight: 260 }}>
                        {filteredVariants.length === 0 ? (
                          <Text
                            style={[
                              styles.emptyText,
                              { color: palette.muted },
                            ]}
                          >
                            No matching variants found.
                          </Text>
                        ) : (
                          filteredVariants.map((v) => {
                            const label = v.sku
                              ? `${v.name} (${v.sku})`
                              : v.name;
                            return (
                              <Pressable
                                key={v.id}
                                style={styles.pickerOption}
                                onPress={() => {
                                  if (activePicker?.type === 'outputVariant') {
                                    setOutputVariantId(v.id);
                                  } else if (
                                    activePicker?.type === 'ingredientVariant'
                                  ) {
                                    updateIngredientRow(activePicker.localId, {
                                      variantId: v.id,
                                      variantName: label,
                                    });
                                  }
                                  setActivePicker(null);
                                }}
                              >
                                <Text
                                  style={[
                                    styles.pickerOptionText,
                                    { color: palette.text },
                                  ]}
                                >
                                  {label}
                                </Text>
                              </Pressable>
                            );
                          })
                        )}
                      </ScrollView>
                    </View>
                  </View>
                </Modal>
              </View>
            </TouchableWithoutFeedback>
          </KeyboardAvoidingView>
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
  recipeCard: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 14,
    padding: 16,
  },
  cardStatusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
  },
  statusPill: {
    paddingHorizontal: 12,
    paddingVertical: 3,
    borderRadius: 999,
    borderWidth: 1,
  },
  statusPillText: {
    fontSize: 11,
    fontWeight: '600',
  },
  toggleBtn: {
    paddingHorizontal: 12,
    paddingVertical: 3,
    borderRadius: 999,
    borderWidth: 1,
    minWidth: 82,
    alignItems: 'center',
  },
  toggleBtnText: {
    fontSize: 11,
    fontWeight: '600',
  },
  recipeName: {
    fontSize: 16,
    fontWeight: '700',
    color: '#0F172A',
  },
  yieldSubtitle: {
    fontSize: 12,
    color: '#64748B',
    marginTop: 3,
  },
  cardDivider: {
    height: 1,
    backgroundColor: '#F1F5F9',
    marginVertical: 12,
  },
  bomHeading: {
    fontSize: 12,
    fontWeight: '600',
    color: '#64748B',
    marginBottom: 8,
  },
  noIngredientsText: {
    fontSize: 12,
    color: '#94A3B8',
  },
  bomRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  bomItemName: {
    fontSize: 14,
    fontWeight: '600',
    color: '#0F172A',
    flex: 1,
    paddingRight: 10,
  },
  qtyBadge: {
    minWidth: 28,
    height: 28,
    borderRadius: 7,
    backgroundColor: '#F1F5F9',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 8,
  },
  qtyBadgeText: {
    fontSize: 13,
    fontWeight: '700',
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
    paddingBottom: 28,
  },
  modalHeading: {
    fontSize: 20,
    fontWeight: '800',
    color: '#0F172A',
  },
  modalSubheading: {
    fontSize: 13,
    color: '#64748B',
    marginTop: 4,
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
  twoColRow: {
    flexDirection: 'row',
    gap: 10,
    marginBottom: 18,
  },
  selectBox: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 10,
    paddingHorizontal: 12,
    height: 44,
    backgroundColor: '#FFFFFF',
    gap: 6,
  },
  selectText: {
    fontSize: 13,
    color: '#0F172A',
    flex: 1,
  },
  yieldInput: {
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 10,
    paddingHorizontal: 14,
    height: 44,
    fontSize: 14,
    color: '#0F172A',
    backgroundColor: '#FFFFFF',
  },
  bomHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  bomFormTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: '#0F172A',
  },
  addIngredientBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    backgroundColor: '#FFFFFF',
  },
  addIngredientText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#0F172A',
  },
  ingredientsContainer: {
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 14,
    padding: 12,
    backgroundColor: '#FFFFFF',
    minHeight: 160,
    gap: 10,
  },
  ingredientPillRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F1F5F9',
    borderRadius: 10,
    padding: 8,
    gap: 8,
  },
  ingredientSelect: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 8,
    paddingHorizontal: 10,
    height: 36,
    gap: 4,
  },
  ingredientSelectText: {
    fontSize: 12,
    color: '#0F172A',
    flex: 1,
  },
  ingredientQtyInput: {
    width: 58,
    height: 36,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 8,
    textAlign: 'center',
    fontSize: 13,
    fontWeight: '600',
    color: '#0F172A',
  },
  trashIconBtn: {
    padding: 4,
  },
  estimatedCostText: {
    textAlign: 'center',
    fontSize: 13,
    fontWeight: '600',
    color: '#334155',
    marginTop: 20,
  },
  modalFooterRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
    gap: 16,
  },
  cancelFooterBtn: {
    flex: 1,
    height: 44,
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
    height: 44,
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