import FloatingCreateButton from '@/components/floating-create-button';
import ProductCard from '@/components/product-card';
import SearchField from '@/components/search-field';
import SectionHeader from '@/components/section-header';
import SectionHeading from '@/components/section-heading';
import SortControls from '@/components/sort-controls';
import { apiRequest } from '@/constants/api';

import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';

import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';

import {
  SafeAreaView,
  useSafeAreaInsets,
} from 'react-native-safe-area-context';

// =================================
// TYPES & DEFAULT UOM LIST
// =================================

type Unit = {
  id: string;
  organization_id: string | null;
  name: string;
  abbreviation: string;
};

type Attribute = {
  attribute_name: string;
  attribute_value: string;
};

type Item = {
  id: string;
  name: string;
  category: string;
  variants: {
    id: string;
    name: string;
    sku: string;
    image_url: string | null;
    price: number;
    unit_of_measurement: {
      base: { name: string; id: string };
      bulk: { name: string; id: string };
    };
  }[];
};

const DEFAULT_UNITS: Unit[] = [
  {
    id: 'e769be1a-b2fb-440c-85f3-67c64f0d29c4',
    organization_id: null,
    name: 'Batch',
    abbreviation: 'btch',
  },
  {
    id: '1a03456a-e64a-4f2f-8469-025432b28ba2',
    organization_id: null,
    name: 'Box',
    abbreviation: 'bx',
  },
  {
    id: '52ad4bed-e5dc-45fe-9c48-53784fa6b1a7',
    organization_id: null,
    name: 'Kilogram',
    abbreviation: 'kg',
  },
  {
    id: '4567895f-4528-4fb0-8620-30c514007dd9',
    organization_id: null,
    name: 'Litre',
    abbreviation: 'l',
  },
  {
    id: 'fa0bad34-d08a-4c41-a06a-a35ce7c4c689',
    organization_id: null,
    name: 'Meter',
    abbreviation: 'm',
  },
  {
    id: 'bd0b678e-60d1-42eb-935f-c412f20cd99b',
    organization_id: null,
    name: 'Piece',
    abbreviation: 'pc',
  },
  {
    id: '51ecdccb-151b-4d9f-b3cd-e3196c9d1fbc',
    organization_id: null,
    name: 'Roll',
    abbreviation: 'rl',
  },
];

export default function ItemsScreen() {
  const insets = useSafeAreaInsets();

  const { openCreate } = useLocalSearchParams<{
    openCreate?: string;
  }>();

  const [items, setItems] = useState<Item[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // CREATE / EDIT ITEM
  const [modalVisible, setModalVisible] = useState(false);
  const [modalMode, setModalMode] = useState<'create' | 'edit'>('create');
  const [itemName, setItemName] = useState('');
  const [itemCategory, setItemCategory] = useState('');
  const [selectedItem, setSelectedItem] = useState<Item | null>(null);
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  // THREE-DOT MENU
  const [menuItemId, setMenuItemId] = useState<string | null>(null);

  // ADD VARIANT
  const [variantModalVisible, setVariantModalVisible] = useState(false);
  const [variantItem, setVariantItem] = useState<Item | null>(null);

  const [variantName, setVariantName] = useState('');
  const [variantSku, setVariantSku] = useState('');
  const [variantPrice, setVariantPrice] = useState('');
  const [conversionFactor, setConversionFactor] = useState('');

  const [units, setUnits] = useState<Unit[]>(DEFAULT_UNITS);
  const [baseUnitId, setBaseUnitId] = useState('');
  const [bulkUnitId, setBulkUnitId] = useState('');

  const [activeUnitPicker, setActiveUnitPicker] =
    useState<'base' | 'bulk' | null>(null);

  const [attributes, setAttributes] = useState<Attribute[]>([]);
  const [loadingUnits, setLoadingUnits] = useState(false);
  const [savingVariant, setSavingVariant] = useState(false);

  // =================================
  // READ ITEMS
  // =================================

  const fetchItems = useCallback(async (showLoading = true) => {
    try {
      if (showLoading) setLoading(true);
      setError('');

      const response = await apiRequest('/items', 'GET');
      const data = response?.data?.items;

      if (Array.isArray(data)) {
        setItems(data);
      } else {
        setItems([]);
        setError('Could not read inventory items.');
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Could not load items.'
      );
    } finally {
      if (showLoading) setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchItems();
  }, [fetchItems]);

  // =================================
  // CREATE ITEM
  // =================================

  const openCreateModal = useCallback(() => {
    setMenuItemId(null);
    setModalMode('create');
    setSelectedItem(null);
    setItemName('');
    setItemCategory('');
    setModalVisible(true);
  }, []);

  useEffect(() => {
    if (openCreate === '1') {
      openCreateModal();
      router.setParams({ openCreate: undefined });
    }
  }, [openCreate, openCreateModal]);

  // =================================
  // EDIT ITEM
  // =================================

  const openEditModal = (item: Item) => {
    setMenuItemId(null);
    setModalMode('edit');
    setSelectedItem(item);
    setItemName(item.name);
    setItemCategory(item.category);
    setModalVisible(true);
  };

  // =================================
  // SAVE ITEM
  // =================================

  const handleSaveItem = async () => {
    const name = itemName.trim();
    const category = itemCategory.trim();

    if (!name || !category) {
      Alert.alert(
        'Missing information',
        'Please enter both item name and category.'
      );
      return;
    }

    try {
      setSaving(true);

      if (modalMode === 'create') {
        await apiRequest('/items', 'POST', { name, category });
      } else {
        if (!selectedItem) {
          throw new Error('No item selected for editing.');
        }

        await apiRequest(
          `/items/${encodeURIComponent(selectedItem.id)}`,
          'PATCH',
          { name, category }
        );
      }

      setModalVisible(false);
      setItemName('');
      setItemCategory('');
      setSelectedItem(null);

      await fetchItems(false);

      Alert.alert(
        'Success',
        modalMode === 'create'
          ? 'Item created successfully!'
          : 'Item updated successfully!'
      );
    } catch (err) {
      Alert.alert(
        'Error',
        err instanceof Error ? err.message : 'Something went wrong.'
      );
    } finally {
      setSaving(false);
    }
  };

  // =================================
  // DELETE ITEM
  // =================================

  const handleDeleteItem = (item: Item) => {
    setMenuItemId(null);

    Alert.alert(
      'Delete Item',
      `Are you sure you want to delete "${item.name}"?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            try {
              setDeletingId(item.id);

              await apiRequest(
                `/items/${encodeURIComponent(item.id)}`,
                'DELETE'
              );

              setItems((previous) =>
                previous.filter((current) => current.id !== item.id)
              );

              Alert.alert('Success', 'Item deleted successfully!');
            } catch (err) {
              Alert.alert(
                'Delete failed',
                err instanceof Error ? err.message : 'Could not delete item.'
              );
            } finally {
              setDeletingId(null);
            }
          },
        },
      ]
    );
  };

  // =================================
  // THREE-DOT MENU
  // =================================

  const toggleMenu = (id: string) => {
    setMenuItemId((current) => (current === id ? null : id));
  };

  // =================================
  // FETCH UNITS (/items/uom)
  // =================================

  const fetchUnits = async () => {
    try {
      setLoadingUnits(true);

      const response = await apiRequest('/items/uom', 'GET');
      const data = response?.data;

      if (Array.isArray(data) && data.length > 0) {
        setUnits(data);
      } else {
        setUnits(DEFAULT_UNITS);
      }
    } catch {
      setUnits(DEFAULT_UNITS);
    } finally {
      setLoadingUnits(false);
    }
  };

  // =================================
  // OPEN ADD VARIANT
  // =================================

  const openVariantModal = (item: Item) => {
    setMenuItemId(null);
    setVariantItem(item);

    setVariantName('');
    setVariantSku('');
    setVariantPrice('');
    setConversionFactor('');

    setBaseUnitId('');
    setBulkUnitId('');
    setAttributes([]);
    setActiveUnitPicker(null);

    setVariantModalVisible(true);
    void fetchUnits();
  };

  const closeVariantModal = () => {
    if (savingVariant) return;

    setVariantModalVisible(false);
    setActiveUnitPicker(null);
  };

  // =================================
  // ATTRIBUTES
  // =================================

  const addAttribute = () => {
    setAttributes((previous) => [
      ...previous,
      { attribute_name: '', attribute_value: '' },
    ]);
  };

  const updateAttribute = (
    index: number,
    field: keyof Attribute,
    value: string
  ) => {
    setAttributes((previous) =>
      previous.map((attribute, i) =>
        i === index ? { ...attribute, [field]: value } : attribute
      )
    );
  };

  const removeAttribute = (index: number) => {
    setAttributes((previous) => previous.filter((_, i) => i !== index));
  };

  // =================================
  // CREATE VARIANT
  // =================================

  const handleCreateVariant = async () => {
    if (!variantItem) {
      Alert.alert('Error', 'No product selected.');
      return;
    }

    if (
      !variantName.trim() ||
      !variantSku.trim() ||
      !baseUnitId ||
      !bulkUnitId ||
      !conversionFactor.trim()
    ) {
      Alert.alert(
        'Missing information',
        'Please complete the variant name, SKU, units and conversion factor.'
      );
      return;
    }

    const price = variantPrice.trim() === '' ? 0 : Number(variantPrice);
    const factor = Number(conversionFactor);

    if (!Number.isFinite(price) || price < 0) {
      Alert.alert('Invalid price', 'Enter a valid price.');
      return;
    }

    if (!Number.isInteger(factor) || factor <= 0) {
      Alert.alert(
        'Invalid conversion factor',
        'Enter a positive whole number.'
      );
      return;
    }

    if (
      attributes.some(
        (attribute) =>
          !attribute.attribute_name.trim() ||
          !attribute.attribute_value.trim()
      )
    ) {
      Alert.alert(
        'Incomplete attributes',
        'Complete each attribute or remove the empty rows.'
      );
      return;
    }

    try {
      setSavingVariant(true);

      const payload = {
        item_id: variantItem.id,
        name: variantName.trim(),
        sku: variantSku.trim(),
        price,
        base_unit_id: baseUnitId,
        bulk_unit_id: bulkUnitId,
        conversion_factor: factor,
        attributes: attributes.map((attribute) => ({
          attribute_name: attribute.attribute_name.trim(),
          attribute_value: attribute.attribute_value.trim(),
        })),
      };

      await apiRequest('/items/variant', 'POST', payload);

      setVariantModalVisible(false);
      setVariantItem(null);

      await fetchItems(false);

      Alert.alert('Success', 'Variant created successfully!');
    } catch (err) {
      Alert.alert(
        'Variant Error',
        err instanceof Error ? err.message : 'Could not create variant.'
      );
    } finally {
      setSavingVariant(false);
    }
  };

  // =================================
  // UNIT SELECTOR
  // =================================

  const getUnitLabel = (id: string) => {
    const unit = units.find((current) => current.id === id);

    if (!unit) return 'Select unit';
    return unit.abbreviation
      ? `${unit.name} (${unit.abbreviation})`
      : unit.name;
  };

  const renderUnitOptions = (type: 'base' | 'bulk') => (
    <ScrollView
      style={styles.unitDropdown}
      contentContainerStyle={styles.unitDropdownContent}
      nestedScrollEnabled
      showsVerticalScrollIndicator={false}
    >
      {loadingUnits ? (
        <ActivityIndicator color="#2563EB" style={{ padding: 15 }} />
      ) : units.length === 0 ? (
        <Text style={styles.emptyUnits}>No units available.</Text>
      ) : (
        units.map((unit) => {
          const selected =
            type === 'base' ? baseUnitId === unit.id : bulkUnitId === unit.id;

          return (
            <Pressable
              key={unit.id}
              style={({ pressed }) => [
                styles.unitOption,
                selected && styles.selectedUnitOption,
                pressed && styles.pressedUnitOption,
              ]}
              onPress={() => {
                if (type === 'base') {
                  setBaseUnitId(unit.id);
                } else {
                  setBulkUnitId(unit.id);
                }

                setActiveUnitPicker(null);
              }}
            >
              <Text
                style={[
                  styles.unitOptionText,
                  selected && styles.selectedUnitOptionText,
                ]}
              >
                {unit.abbreviation
                  ? `${unit.name} (${unit.abbreviation})`
                  : unit.name}
              </Text>

              {selected && <Text style={styles.selectedUnitCheck}>✓</Text>}
            </Pressable>
          );
        })
      )}
    </ScrollView>
  );

  // =================================
  // SCREEN
  // =================================

  return (
    <SafeAreaView style={styles.container}>
      <SectionHeader title="Inventory Pro" rightIcon="download-outline" />

      <SectionHeading
        title="Inventory Catalog"
        subtitle="Central product repository and stock distribution."
      />

      <View style={styles.search}>
        <SearchField />
      </View>

      <View style={styles.sort}>
        <SortControls />
      </View>

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.listContent}
        keyboardShouldPersistTaps="handled"
      >
        {loading ? (
          <ActivityIndicator
            size="large"
            color="#2563EB"
            style={styles.loader}
          />
        ) : error ? (
          <View style={styles.emptyContainer}>
            <Text style={styles.message}>{error}</Text>

            <Pressable style={styles.retryButton} onPress={() => fetchItems()}>
              <Text style={styles.retryText}>Try Again</Text>
            </Pressable>
          </View>
        ) : items.length === 0 ? (
          <Text style={styles.message}>No items found.</Text>
        ) : (
          items.map((item) => (
            <View
              key={item.id}
              style={[
                styles.product,
                menuItemId === item.id && styles.activeProduct,
              ]}
            >
              <ProductCard
                name={item.name || 'Unnamed item'}
                category={item.category || 'Uncategorized'}
                variantCount={
                  Array.isArray(item.variants) ? item.variants.length : 0
                }
                menuVisible={menuItemId === item.id}
                onMenuPress={() => {
                  if (deletingId !== item.id) toggleMenu(item.id);
                }}
                onEdit={() => openEditModal(item)}
                onDelete={() => handleDeleteItem(item)}
                onAddVariant={() => openVariantModal(item)}
                onDetailsPress={() => {
                  router.push({
                    pathname: '/(tabs)/inventory/[id]',
                    params: { id: item.id },
                  });
                }}
              />
            </View>
          ))
        )}
      </ScrollView>

      <FloatingCreateButton title="Create Item" onPress={openCreateModal} />

      {/* CREATE / EDIT ITEM MODAL */}

      <Modal
        visible={modalVisible}
        transparent
        animationType="fade"
        onRequestClose={() => {
          if (!saving) setModalVisible(false);
        }}
      >
        <View style={styles.itemModalOverlay}>
          <View style={styles.modalContent}>
            <Text style={styles.modalTitle}>
              {modalMode === 'create' ? 'Create New Item' : 'Edit Item'}
            </Text>

            <Text style={styles.label}>Item Name</Text>

            <TextInput
              style={styles.input}
              placeholder="Enter item name"
              placeholderTextColor="#94A3B8"
              value={itemName}
              onChangeText={setItemName}
              editable={!saving}
            />

            <Text style={styles.label}>Category</Text>

            <TextInput
              style={styles.input}
              placeholder="Enter item category"
              placeholderTextColor="#94A3B8"
              value={itemCategory}
              onChangeText={setItemCategory}
              editable={!saving}
            />

            <Pressable
              style={[styles.submitButton, saving && styles.disabledButton]}
              onPress={handleSaveItem}
              disabled={saving}
            >
              {saving ? (
                <ActivityIndicator color="#FFFFFF" />
              ) : (
                <Text style={styles.submitButtonText}>
                  {modalMode === 'create' ? 'Create Item' : 'Save Changes'}
                </Text>
              )}
            </Pressable>

            <Pressable
              style={styles.cancelButton}
              onPress={() => setModalVisible(false)}
              disabled={saving}
            >
              <Text style={styles.cancelButtonText}>Cancel</Text>
            </Pressable>
          </View>
        </View>
      </Modal>

      {/* FULL-SCREEN ADD VARIANT FORM */}

      <Modal
        visible={variantModalVisible}
        animationType="slide"
        presentationStyle="fullScreen"
        onRequestClose={closeVariantModal}
      >
        <View style={styles.variantScreen}>
          <KeyboardAvoidingView
            style={styles.variantKeyboard}
            behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          >
            {/* FIXED HEADER WITH SAFE-AREA TOP INSET */}

            <View
              style={[
                styles.variantTopBar,
                { paddingTop: Math.max(insets.top, 20) + 12 },
              ]}
            >
              <Pressable
                style={styles.backButton}
                onPress={closeVariantModal}
                disabled={savingVariant}
              >
                <Text style={styles.backButtonText}>‹</Text>
              </Pressable>

              <View style={styles.variantTopBarText}>
                <Text style={styles.variantScreenTitle}>Add Variant</Text>
                <Text style={styles.parentItemText}>{variantItem?.name}</Text>
              </View>

              <View style={styles.headerSpacer} />
            </View>

            {/* SCROLLABLE FORM */}

            <ScrollView
              style={styles.variantForm}
              contentContainerStyle={styles.variantFormContent}
              keyboardShouldPersistTaps="handled"
              showsVerticalScrollIndicator={false}
            >
              <View style={styles.formIntro}>
                <Text style={styles.formIntroTitle}>Variant information</Text>
                <Text style={styles.formIntroText}>
                  Add the details and measurement units for this product.
                </Text>
              </View>

              <Text style={styles.label}>Variant Name *</Text>

              <TextInput
                style={styles.input}
                placeholder="e.g. Large, Red, 500ml"
                placeholderTextColor="#94A3B8"
                value={variantName}
                onChangeText={setVariantName}
              />

              <Text style={styles.label}>SKU *</Text>

              <TextInput
                style={styles.input}
                placeholder="Enter SKU"
                placeholderTextColor="#94A3B8"
                value={variantSku}
                onChangeText={setVariantSku}
                autoCapitalize="characters"
              />

              <Text style={styles.label}>Selling Price</Text>

              <TextInput
                style={styles.input}
                placeholder="0.00"
                placeholderTextColor="#94A3B8"
                value={variantPrice}
                onChangeText={setVariantPrice}
                keyboardType="decimal-pad"
              />

              <View style={styles.formDivider} />

              <Text style={styles.formSectionTitle}>Measurement units</Text>

              <Text style={styles.label}>Base Unit *</Text>

              <Pressable
                style={styles.unitSelect}
                onPress={() =>
                  setActiveUnitPicker(
                    activeUnitPicker === 'base' ? null : 'base'
                  )
                }
              >
                <Text style={styles.unitSelectText}>
                  {getUnitLabel(baseUnitId)}
                </Text>
                <Text style={styles.chevron}>
                  {activeUnitPicker === 'base' ? '⌃' : '⌄'}
                </Text>
              </Pressable>

              {activeUnitPicker === 'base' && renderUnitOptions('base')}

              <Text style={styles.label}>Bulk Unit *</Text>

              <Pressable
                style={styles.unitSelect}
                onPress={() =>
                  setActiveUnitPicker(
                    activeUnitPicker === 'bulk' ? null : 'bulk'
                  )
                }
              >
                <Text style={styles.unitSelectText}>
                  {getUnitLabel(bulkUnitId)}
                </Text>
                <Text style={styles.chevron}>
                  {activeUnitPicker === 'bulk' ? '⌃' : '⌄'}
                </Text>
              </Pressable>

              {activeUnitPicker === 'bulk' && renderUnitOptions('bulk')}

              <Text style={styles.label}>Conversion Factor *</Text>

              <TextInput
                style={styles.input}
                placeholder="e.g. 12"
                placeholderTextColor="#94A3B8"
                value={conversionFactor}
                onChangeText={setConversionFactor}
                keyboardType="number-pad"
              />

              <Text style={styles.helperText}>
                Example: 1 box contains 12 pieces. The conversion factor is 12.
              </Text>

              <View style={styles.formDivider} />

              {/* ATTRIBUTES */}

              <View style={styles.attributesHeader}>
                <View>
                  <Text style={styles.formSectionTitle}>Attributes</Text>
                  <Text style={styles.helperText}>
                    Add details such as color, size or material.
                  </Text>
                </View>

                <Pressable
                  onPress={addAttribute}
                  style={styles.addAttributeButton}
                >
                  <Text style={styles.addAttributeText}>+ Add</Text>
                </Pressable>
              </View>

              {attributes.map((attribute, index) => (
                <View key={index} style={styles.attributeCard}>
                  <View style={styles.attributeCardHeader}>
                    <Text style={styles.attributeNumber}>
                      Attribute {index + 1}
                    </Text>

                    <Pressable onPress={() => removeAttribute(index)}>
                      <Text style={styles.removeAttributeText}>Remove</Text>
                    </Pressable>
                  </View>

                  <TextInput
                    style={styles.input}
                    placeholder="Attribute name (e.g. Color)"
                    placeholderTextColor="#94A3B8"
                    value={attribute.attribute_name}
                    onChangeText={(value) =>
                      updateAttribute(index, 'attribute_name', value)
                    }
                  />

                  <TextInput
                    style={styles.input}
                    placeholder="Attribute value (e.g. Red)"
                    placeholderTextColor="#94A3B8"
                    value={attribute.attribute_value}
                    onChangeText={(value) =>
                      updateAttribute(index, 'attribute_value', value)
                    }
                  />
                </View>
              ))}
            </ScrollView>

            {/* FIXED BOTTOM ACTION WITH SAFE-AREA BOTTOM INSET */}

            <View
              style={[
                styles.variantFooter,
                { paddingBottom: Math.max(insets.bottom, 12) },
              ]}
            >
              <Pressable
                style={styles.footerCancelButton}
                onPress={closeVariantModal}
                disabled={savingVariant}
              >
                <Text style={styles.footerCancelText}>Cancel</Text>
              </Pressable>

              <Pressable
                style={[
                  styles.footerSubmitButton,
                  (savingVariant || loadingUnits) && styles.disabledButton,
                ]}
                onPress={handleCreateVariant}
                disabled={savingVariant || loadingUnits}
              >
                {savingVariant ? (
                  <ActivityIndicator color="#FFFFFF" />
                ) : (
                  <Text style={styles.submitButtonText}>Create Variant</Text>
                )}
              </Pressable>
            </View>
          </KeyboardAvoidingView>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

// =================================
// STYLES
// =================================

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#FFFFFF',
  },

  search: {
    paddingHorizontal: 20,
  },

  sort: {
    marginTop: 12,
    paddingHorizontal: 20,
  },

  listContent: {
    paddingBottom: 130,
  },

  loader: {
    marginTop: 40,
  },

  message: {
    textAlign: 'center',
    marginTop: 30,
    color: '#64748B',
  },

  emptyContainer: {
    alignItems: 'center',
  },

  retryButton: {
    marginTop: 15,
    backgroundColor: '#2563EB',
    paddingHorizontal: 20,
    paddingVertical: 10,
    borderRadius: 8,
  },

  retryText: {
    color: '#FFFFFF',
    fontWeight: '600',
  },

  product: {
    paddingHorizontal: 20,
    marginTop: 16,
    position: 'relative',
    zIndex: 1,
    elevation: 1,
  },

  activeProduct: {
    zIndex: 100,
    elevation: 10,
  },

  // ITEM MODAL

  itemModalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.45)',
    justifyContent: 'center',
    padding: 20,
  },

  modalContent: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 22,
  },

  modalTitle: {
    fontSize: 20,
    fontWeight: '700',
    color: '#0F172A',
    marginBottom: 8,
  },

  label: {
    fontSize: 14,
    fontWeight: '600',
    color: '#334155',
    marginBottom: 8,
  },

  input: {
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 10,
    padding: 14,
    fontSize: 15,
    color: '#0F172A',
    marginBottom: 18,
    backgroundColor: '#FFFFFF',
  },

  submitButton: {
    backgroundColor: '#2563EB',
    padding: 15,
    borderRadius: 10,
    alignItems: 'center',
    marginTop: 4,
  },

  disabledButton: {
    opacity: 0.6,
  },

  submitButtonText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '600',
  },

  cancelButton: {
    padding: 13,
    alignItems: 'center',
    marginTop: 6,
    marginBottom: 10,
  },

  cancelButtonText: {
    color: '#64748B',
    fontWeight: '600',
  },

  // FULL-SCREEN VARIANT

  variantScreen: {
    flex: 1,
    backgroundColor: '#FFFFFF',
  },

  variantKeyboard: {
    flex: 1,
  },

  variantTopBar: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 18,
    paddingBottom: 14,
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
    backgroundColor: '#FFFFFF',
  },

  backButton: {
    width: 42,
    height: 42,
    borderRadius: 12,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
  },

  backButtonText: {
    fontSize: 32,
    lineHeight: 36,
    color: '#0F172A',
    marginTop: -4,
  },

  variantTopBarText: {
    flex: 1,
    marginLeft: 14,
  },

  variantScreenTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: '#0F172A',
  },

  parentItemText: {
    color: '#64748B',
    fontSize: 12,
    marginTop: 3,
  },

  headerSpacer: {
    width: 42,
  },

  variantForm: {
    flex: 1,
  },

  variantFormContent: {
    paddingHorizontal: 20,
    paddingTop: 22,
    paddingBottom: 30,
  },

  formIntro: {
    marginBottom: 22,
  },

  formIntroTitle: {
    fontSize: 17,
    fontWeight: '700',
    color: '#0F172A',
    marginBottom: 5,
  },

  formIntroText: {
    fontSize: 13,
    lineHeight: 19,
    color: '#64748B',
  },

  formSectionTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: '#0F172A',
    marginBottom: 5,
  },

  formDivider: {
    height: 1,
    backgroundColor: '#E2E8F0',
    marginVertical: 12,
  },

  helperText: {
    fontSize: 12,
    lineHeight: 18,
    color: '#64748B',
    marginTop: -10,
    marginBottom: 18,
  },

  // UNIT SELECTOR

  unitSelect: {
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 10,
    padding: 15,
    marginBottom: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: 52,
  },

  unitSelectText: {
    color: '#0F172A',
    fontSize: 14,
    flex: 1,
  },

  chevron: {
    color: '#64748B',
    fontSize: 20,
    marginLeft: 10,
  },

  unitDropdown: {
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 14,
    marginTop: -8,
    marginBottom: 16,
    maxHeight: 260,
    backgroundColor: '#FFFFFF',
    padding: 6,
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.08,
    shadowRadius: 12,
    elevation: 4,
  },

  unitDropdownContent: {
    gap: 2,
  },

  unitOption: {
    paddingVertical: 11,
    paddingHorizontal: 14,
    borderRadius: 9,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },

  selectedUnitOption: {
    backgroundColor: '#F1F5F9',
  },

  pressedUnitOption: {
    backgroundColor: '#F1F5F9',
  },

  unitOptionText: {
    color: '#0F172A',
    fontSize: 15,
  },

  selectedUnitOptionText: {
    fontWeight: '600',
  },

  selectedUnitCheck: {
    color: '#0F172A',
    fontWeight: '700',
  },

  emptyUnits: {
    padding: 15,
    color: '#64748B',
    textAlign: 'center',
  },

  // ATTRIBUTES

  attributesHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 14,
  },

  addAttributeButton: {
    backgroundColor: '#EFF6FF',
    paddingVertical: 9,
    paddingHorizontal: 13,
    borderRadius: 8,
  },

  addAttributeText: {
    color: '#2563EB',
    fontSize: 13,
    fontWeight: '700',
  },

  attributeCard: {
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 12,
    padding: 13,
    marginBottom: 14,
    backgroundColor: '#F8FAFC',
  },

  attributeCardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 14,
  },

  attributeNumber: {
    color: '#334155',
    fontSize: 13,
    fontWeight: '700',
  },

  removeAttributeText: {
    color: '#DC2626',
    fontSize: 12,
    fontWeight: '600',
  },

  // FIXED FOOTER

  variantFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 20,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: '#E2E8F0',
    backgroundColor: '#FFFFFF',
  },

  footerCancelButton: {
    flex: 1,
    paddingVertical: 15,
    borderRadius: 10,
    alignItems: 'center',
    backgroundColor: '#F1F5F9',
  },

  footerCancelText: {
    color: '#475569',
    fontSize: 14,
    fontWeight: '600',
  },

  footerSubmitButton: {
    flex: 2,
    paddingVertical: 15,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#2563EB',
  },
});