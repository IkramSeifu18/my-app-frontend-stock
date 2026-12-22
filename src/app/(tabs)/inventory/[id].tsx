import { apiRequest } from '@/constants/api';
import { Ionicons } from '@expo/vector-icons';
import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

type AttributePair = {
  attribute_name: string;
  attribute_value: string;
};

type UnitOption = {
  id: string;
  organization_id?: string | null;
  name: string;
  abbreviation: string;
};

type Variant = {
  variant_id: string;
  item_id: string;
  name: string;
  sku: string;
  price?: number;
  image_url: string | null;
  attributes: AttributePair[];
  conversion_factor: number;
  base_unit: string;
  bulk_unit: string;
};

type ItemVariantSummary = {
  id: string;
  price?: number;
  image_url?: string | null;
};

type Item = {
  id: string;
  name: string;
  category: string;
  variants?: ItemVariantSummary[];
};

const DEFAULT_UNITS: UnitOption[] = [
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

export default function ItemDetailsScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();

  const [item, setItem] = useState<Item | null>(null);
  const [variants, setVariants] = useState<Variant[]>([]);
  const [units, setUnits] = useState<UnitOption[]>(DEFAULT_UNITS);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // 3-Dots Action Menu State
  const [menuVariant, setMenuVariant] = useState<Variant | null>(null);

  // Edit Variant Modal State
  const [editModalVisible, setEditModalVisible] = useState(false);
  const [editingVariantId, setEditingVariantId] = useState<string | null>(null);
  const [editName, setEditName] = useState('');
  const [editSku, setEditSku] = useState('');
  const [editAttributes, setEditAttributes] = useState<AttributePair[]>([]);
  const [editBaseUnitId, setEditBaseUnitId] = useState('');
  const [editBulkUnitId, setEditBulkUnitId] = useState('');
  const [editConversionFactor, setEditConversionFactor] = useState('1');
  const [editPrice, setEditPrice] = useState('0');
  const [editImageUrl, setEditImageUrl] = useState<string | null>(null);
  const [savingEdit, setSavingEdit] = useState(false);

  // Inline Unit Dropdown State ('base' | 'bulk' | null)
  const [activeUnitDropdown, setActiveUnitDropdown] = useState<
    'base' | 'bulk' | null
  >(null);

  // Inline Create UOM State (POST /items/uom)
  const [showCreateUom, setShowCreateUom] = useState(false);
  const [newUomName, setNewUomName] = useState('');
  const [newUomAbbr, setNewUomAbbr] = useState('');
  const [creatingUom, setCreatingUom] = useState(false);

  const fetchUnits = useCallback(async () => {
    try {
      const uomResponse = await apiRequest('/items/uom', 'GET');
      const allUnits = uomResponse?.data;
      if (Array.isArray(allUnits) && allUnits.length > 0) {
        setUnits(allUnits);
      } else {
        setUnits(DEFAULT_UNITS);
      }
    } catch {
      setUnits(DEFAULT_UNITS);
    }
  }, []);

  const fetchDetails = useCallback(async () => {
    if (!id) return;

    try {
      setLoading(true);
      setError('');

      const [itemsResponse, variantsResponse] = await Promise.all([
        apiRequest('/items', 'GET'),
        apiRequest('/items/variants', 'GET'),
        fetchUnits(),
      ]);

      const allItems = itemsResponse?.data?.items;
      const allVariants = variantsResponse?.data;

      if (!Array.isArray(allItems) || !Array.isArray(allVariants)) {
        throw new Error('Unexpected response from the server.');
      }

      const selectedItem = allItems.find((current: Item) => current.id === id);

      if (!selectedItem) {
        throw new Error('Item not found.');
      }

      setItem(selectedItem);

      const summaryMap = new Map<string, ItemVariantSummary>(
        (selectedItem.variants ?? []).map((v: ItemVariantSummary) => [v.id, v])
      );

      const itemVariants = allVariants
        .filter((variant: Variant) => variant.item_id === id)
        .map((variant: Variant) => {
          const summary = summaryMap.get(variant.variant_id);
          return {
            ...variant,
            price: variant.price ?? summary?.price ?? 0,
            image_url: variant.image_url ?? summary?.image_url ?? null,
          };
        });

      setVariants(itemVariants);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Could not load item details.'
      );
    } finally {
      setLoading(false);
    }
  }, [id, fetchUnits]);

  useEffect(() => {
    fetchDetails();
  }, [fetchDetails]);

  const getUnitLabel = (unitId: string) => {
    const found = units.find((u) => u.id === unitId);
    if (!found) return 'Select unit';
    return found.abbreviation
      ? `${found.name} (${found.abbreviation})`
      : found.name;
  };

  // POST /items/uom
  const handleCreateUnit = async () => {
    const name = newUomName.trim();
    const abbreviation = newUomAbbr.trim();

    if (!name || !abbreviation) {
      Alert.alert(
        'Missing fields',
        'Please enter both unit name and abbreviation.'
      );
      return;
    }

    try {
      setCreatingUom(true);
      const res = await apiRequest('/items/uom', 'POST', {
        name,
        abbreviation,
      });

      await fetchUnits();

      const createdId = res?.data?.id;
      if (createdId) {
        if (activeUnitDropdown === 'base') {
          setEditBaseUnitId(createdId);
        } else if (activeUnitDropdown === 'bulk') {
          setEditBulkUnitId(createdId);
        }
      }

      setNewUomName('');
      setNewUomAbbr('');
      setShowCreateUom(false);
      setActiveUnitDropdown(null);
    } catch (err) {
      Alert.alert(
        'Unit Error',
        err instanceof Error ? err.message : 'Could not create unit.'
      );
    } finally {
      setCreatingUom(false);
    }
  };

  // Export Variants CSV via Share Sheet
  const handleExportVariants = async () => {
    if (variants.length === 0) {
      Alert.alert('Nothing to export', 'No variants found for this item.');
      return;
    }

    const header = 'Variant Name,SKU,Price (ETB),Conversion Factor';
    const rows = variants.map(
      (v) =>
        `"${v.name.replace(/"/g, '""')}","${v.sku.replace(/"/g, '""')}",${
          v.price ?? 0
        },${v.conversion_factor}`
    );
    const csvContent = `${item?.name ?? 'Item'} Variants\n\n${header}\n${rows.join(
      '\n'
    )}`;

    try {
      await Share.share({
        title: `${item?.name ?? 'Item'} Variants`,
        message: csvContent,
      });
    } catch (err) {
      Alert.alert(
        'Export failed',
        err instanceof Error ? err.message : 'Could not export variants.'
      );
    }
  };

  // Open Edit Modal populated with selected variant
  const openEditModal = (variant: Variant) => {
    setMenuVariant(null);
    setEditingVariantId(variant.variant_id);
    setEditName(variant.name);
    setEditSku(variant.sku);
    setEditAttributes(
      variant.attributes && variant.attributes.length > 0
        ? variant.attributes.map((a) => ({ ...a }))
        : [{ attribute_name: '', attribute_value: '' }]
    );
    setEditBaseUnitId(variant.base_unit || units[0]?.id || '');
    setEditBulkUnitId(variant.bulk_unit || units[0]?.id || '');
    setEditConversionFactor(String(variant.conversion_factor ?? 1));
    setEditPrice(String(variant.price ?? 0));
    setEditImageUrl(variant.image_url ?? null);
    setActiveUnitDropdown(null);
    setShowCreateUom(false);
    setEditModalVisible(true);
    void fetchUnits();
  };

  const handleAddAttributeRow = () => {
    setEditAttributes((prev) => [
      ...prev,
      { attribute_name: '', attribute_value: '' },
    ]);
  };

  const handleRemoveAttributeRow = (index: number) => {
    setEditAttributes((prev) => prev.filter((_, idx) => idx !== index));
  };

  const handleUpdateAttributeField = (
    index: number,
    field: keyof AttributePair,
    value: string
  ) => {
    setEditAttributes((prev) =>
      prev.map((attr, idx) =>
        idx === index ? { ...attr, [field]: value } : attr
      )
    );
  };

  // PATCH /items/variants/{id}
  const handleSaveVariant = async () => {
    if (!editingVariantId) return;

    if (!editName.trim() || !editSku.trim()) {
      Alert.alert('Missing fields', 'Variant Name and SKU are required.');
      return;
    }

    const cleanedAttributes = editAttributes
      .filter((a) => a.attribute_name.trim() && a.attribute_value.trim())
      .map((a) => ({
        attribute_name: a.attribute_name.trim(),
        attribute_value: a.attribute_value.trim(),
      }));

    const payload = {
      attributes: cleanedAttributes,
      base_unit_id: editBaseUnitId,
      bulk_unit_id: editBulkUnitId,
      conversion_factor: Math.max(1, parseInt(editConversionFactor, 10) || 1),
      name: editName.trim(),
      price: parseFloat(editPrice) || 0,
      sku: editSku.trim(),
    };

    try {
      setSavingEdit(true);
      await apiRequest(
        `/items/variants/${encodeURIComponent(editingVariantId)}`,
        'PATCH',
        payload
      );
      setEditModalVisible(false);
      setEditingVariantId(null);
      await fetchDetails();
    } catch (err) {
      Alert.alert(
        'Update failed',
        err instanceof Error ? err.message : 'Could not update variant.'
      );
    } finally {
      setSavingEdit(false);
    }
  };

  // DELETE /items/variants/{id}
  const handleDeleteVariant = (variant: Variant) => {
    setMenuVariant(null);

    Alert.alert(
      'Delete Variant',
      `Are you sure you want to delete "${variant.name}" (${variant.sku})?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            try {
              await apiRequest(
                `/items/variants/${encodeURIComponent(variant.variant_id)}`,
                'DELETE'
              );
              await fetchDetails();
            } catch (err) {
              Alert.alert(
                'Delete failed',
                err instanceof Error
                  ? err.message
                  : 'Could not delete variant.'
              );
            }
          },
        },
      ]
    );
  };

  // Print Barcode / Label Preview
  const handlePrintVariant = (variant: Variant) => {
    setMenuVariant(null);
    Alert.alert(
      'Print Variant Label',
      `Item: ${item?.name}\nVariant: ${variant.name}\nSKU: ${variant.sku}\nPrice: ETB ${variant.price ?? 0}\nConversion: ${variant.conversion_factor}`
    );
  };

  // Inline Unit Dropdown Renderer (works inside Modal without modal stacking)
  const renderInlineUnitDropdown = (target: 'base' | 'bulk') => {
    const selectedId = target === 'base' ? editBaseUnitId : editBulkUnitId;

    return (
      <View style={styles.inlineDropdownBox}>
        <View style={styles.unitPickerHeaderRow}>
          <Text style={styles.dropdownHeaderLabel}>
            {target === 'base' ? 'Base Unit' : 'Bulk Unit'}
          </Text>

          <Pressable
            style={styles.newUnitToggleBtn}
            onPress={() => setShowCreateUom((prev) => !prev)}
          >
            <Ionicons
              name={showCreateUom ? 'close' : 'add'}
              size={14}
              color="#2563EB"
            />
            <Text style={styles.newUnitToggleText}>
              {showCreateUom ? 'Close' : 'New Unit'}
            </Text>
          </Pressable>
        </View>

        {showCreateUom && (
          <View style={styles.createUomBox}>
            <TextInput
              style={styles.fieldInput}
              placeholder="Unit name (e.g. Carton)"
              placeholderTextColor="#94A3B8"
              value={newUomName}
              onChangeText={setNewUomName}
              editable={!creatingUom}
            />
            <TextInput
              style={styles.fieldInput}
              placeholder="Abbreviation (e.g. ctn)"
              placeholderTextColor="#94A3B8"
              autoCapitalize="none"
              value={newUomAbbr}
              onChangeText={setNewUomAbbr}
              editable={!creatingUom}
            />
            <Pressable
              style={[styles.saveEditBtn, creatingUom && { opacity: 0.65 }]}
              onPress={handleCreateUnit}
              disabled={creatingUom}
            >
              {creatingUom ? (
                <ActivityIndicator color="#FFFFFF" size="small" />
              ) : (
                <Text style={styles.saveEditBtnText}>Save Unit</Text>
              )}
            </Pressable>
          </View>
        )}

        <ScrollView
          style={{ maxHeight: 220 }}
          nestedScrollEnabled
          showsVerticalScrollIndicator={false}
        >
          {units.map((u) => {
            const isSelected = u.id === selectedId;

            return (
              <Pressable
                key={u.id}
                style={({ pressed }) => [
                  styles.unitOptionRow,
                  isSelected && styles.unitOptionRowSelected,
                  pressed && styles.unitOptionRowSelected,
                ]}
                onPress={() => {
                  if (target === 'base') {
                    setEditBaseUnitId(u.id);
                  } else {
                    setEditBulkUnitId(u.id);
                  }
                  setActiveUnitDropdown(null);
                  setShowCreateUom(false);
                }}
              >
                <Text
                  style={[
                    styles.unitOptionLabel,
                    isSelected && { fontWeight: '700' },
                  ]}
                >
                  {u.abbreviation ? `${u.name} (${u.abbreviation})` : u.name}
                </Text>
                {isSelected && (
                  <Ionicons name="checkmark" size={16} color="#0F172A" />
                )}
              </Pressable>
            );
          })}
        </ScrollView>
      </View>
    );
  };

  if (loading) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color="#2563EB" />
      </View>
    );
  }

  if (error || !item) {
    return (
      <SafeAreaView style={styles.container}>
        <Pressable onPress={() => router.back()} style={styles.backButton}>
          <Text style={styles.backText}>‹ Back</Text>
        </Pressable>

        <Text style={styles.error}>{error || 'Item not found.'}</Text>
      </SafeAreaView>
    );
  }

  const uniqueSkus = new Set(variants.map((variant) => variant.sku)).size;

  return (
    <SafeAreaView style={styles.container}>
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.content}
      >
        <Pressable style={styles.backButton} onPress={() => router.back()}>
          <Text style={styles.backText}>‹ Back</Text>
        </Pressable>

        <Text style={styles.pageTitle}>Item Details</Text>

        {/* ITEM INFORMATION */}
        <View style={styles.card}>
          <Text style={styles.cardTitle}>▢ Item Information</Text>

          <Text style={styles.label}>Name</Text>
          <Text style={styles.value}>{item.name}</Text>

          <Text style={styles.label}>Category</Text>
          <Text style={styles.value}>{item.category}</Text>

          <Text style={styles.label}>Total Variants</Text>
          <Text style={styles.value}>{variants.length}</Text>
        </View>

        {/* VARIANT SUMMARY */}
        <View style={styles.card}>
          <Text style={styles.cardTitle}>◇ Variants Summary</Text>

          <View style={styles.summaryRow}>
            <Text style={styles.summaryLabel}>Total Variants</Text>
            <Text style={styles.summaryValue}>{variants.length}</Text>
          </View>

          <View style={styles.summaryRow}>
            <Text style={styles.summaryLabel}>Unique SKUs</Text>
            <Text style={styles.summaryValue}>{uniqueSkus}</Text>
          </View>
        </View>

        {/* VARIANTS LIST */}
        <View style={styles.card}>
          <View style={styles.variantsHeaderRow}>
            <Text style={[styles.cardTitle, { marginBottom: 0 }]}>
              Variants
            </Text>

            <Pressable
              style={({ pressed }) => [
                styles.exportBtn,
                pressed && { opacity: 0.75 },
              ]}
              onPress={handleExportVariants}
            >
              <Ionicons name="download-outline" size={16} color="#0F172A" />
              <Text style={styles.exportBtnText}>Export</Text>
            </Pressable>
          </View>

          {variants.length === 0 ? (
            <Text style={styles.emptyText}>
              No variants have been added yet.
            </Text>
          ) : (
            variants.map((variant) => (
              <View key={variant.variant_id} style={styles.variantRow}>
                {variant.image_url ? (
                  <Image
                    source={{ uri: variant.image_url }}
                    style={styles.variantImageThumb}
                  />
                ) : (
                  <View style={styles.variantImage}>
                    <Ionicons
                      name="image-outline"
                      size={20}
                      color="#94A3B8"
                    />
                  </View>
                )}

                <View style={styles.variantInfo}>
                  <Text style={styles.variantName}>{variant.name}</Text>

                  <Text style={styles.variantSku}>
                    SKU: {variant.sku} · ETB {variant.price ?? 0}
                  </Text>

                  <Text style={styles.variantSku}>
                    Conversion: {variant.conversion_factor}
                  </Text>
                </View>

                <Pressable
                  style={styles.moreBtn}
                  onPress={() => setMenuVariant(variant)}
                  hitSlop={10}
                >
                  <Ionicons
                    name="ellipsis-horizontal"
                    size={18}
                    color="#64748B"
                  />
                </Pressable>
              </View>
            ))
          )}
        </View>
      </ScrollView>

      {/* 3-DOTS VARIANT ACTION MENU MODAL */}
      <Modal
        visible={!!menuVariant}
        transparent
        animationType="fade"
        onRequestClose={() => setMenuVariant(null)}
      >
        <Pressable
          style={styles.menuBackdrop}
          onPress={() => setMenuVariant(null)}
        >
          <View style={styles.menuCard}>
            <Text style={styles.menuHeaderTitle}>{menuVariant?.name}</Text>
            <Text style={styles.menuHeaderSub}>SKU: {menuVariant?.sku}</Text>

            <Pressable
              style={styles.menuActionRow}
              onPress={() => menuVariant && openEditModal(menuVariant)}
            >
              <Ionicons name="create-outline" size={20} color="#0F172A" />
              <Text style={styles.menuActionText}>Edit</Text>
            </Pressable>

            <Pressable
              style={styles.menuActionRow}
              onPress={() => menuVariant && handlePrintVariant(menuVariant)}
            >
              <Ionicons name="print-outline" size={20} color="#0F172A" />
              <Text style={styles.menuActionText}>Print</Text>
            </Pressable>

            <Pressable
              style={[styles.menuActionRow, { borderBottomWidth: 0 }]}
              onPress={() => menuVariant && handleDeleteVariant(menuVariant)}
            >
              <Ionicons name="trash-outline" size={20} color="#DC2626" />
              <Text style={[styles.menuActionText, { color: '#DC2626' }]}>
                Delete
              </Text>
            </Pressable>
          </View>
        </Pressable>
      </Modal>

      {/* EDIT VARIANT MODAL */}
      <Modal
        visible={editModalVisible}
        transparent
        animationType="fade"
        onRequestClose={() => {
          if (!savingEdit) setEditModalVisible(false);
        }}
      >
        <KeyboardAvoidingView
          style={styles.editOverlay}
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        >
          <View style={styles.editModalBox}>
            {/* Modal Header */}
            <View style={styles.editModalHeader}>
              <View style={{ flex: 1 }}>
                <Text style={styles.editModalTitle}>Edit Variant</Text>
                <Text style={styles.editModalSubtitle}>
                  Update the details of your variant. Click save when you're
                  done.
                </Text>
              </View>

              <Pressable
                onPress={() => !savingEdit && setEditModalVisible(false)}
                hitSlop={10}
              >
                <Ionicons name="close" size={22} color="#64748B" />
              </Pressable>
            </View>

            <ScrollView
              showsVerticalScrollIndicator={false}
              keyboardShouldPersistTaps="handled"
              nestedScrollEnabled
              contentContainerStyle={styles.editFormContent}
            >
              {/* Row 1: Variant Name + SKU */}
              <View style={styles.twoColRow}>
                <View style={styles.halfCol}>
                  <Text style={styles.fieldLabel}>Variant Name</Text>
                  <TextInput
                    style={styles.fieldInput}
                    value={editName}
                    onChangeText={setEditName}
                    placeholder="e.g. Large"
                    placeholderTextColor="#94A3B8"
                    editable={!savingEdit}
                  />
                </View>

                <View style={styles.halfCol}>
                  <Text style={styles.fieldLabel}>SKU</Text>
                  <TextInput
                    style={styles.fieldInput}
                    value={editSku}
                    onChangeText={setEditSku}
                    placeholder="e.g. WM-BLK-001"
                    placeholderTextColor="#94A3B8"
                    editable={!savingEdit}
                  />
                </View>
              </View>

              {/* Attributes Header + Add Attribute Button */}
              <View style={styles.attributesHeaderRow}>
                <Text style={styles.fieldLabel}>Attributes</Text>

                <Pressable
                  style={styles.addAttrBtn}
                  onPress={handleAddAttributeRow}
                  disabled={savingEdit}
                >
                  <Ionicons name="add" size={15} color="#0F172A" />
                  <Text style={styles.addAttrBtnText}>Add Attribute</Text>
                </Pressable>
              </View>

              {editAttributes.map((attr, idx) => (
                <View key={idx} style={styles.attrRow}>
                  <TextInput
                    style={[styles.fieldInput, { flex: 1 }]}
                    placeholder="Attribute name"
                    placeholderTextColor="#94A3B8"
                    value={attr.attribute_name}
                    onChangeText={(val) =>
                      handleUpdateAttributeField(idx, 'attribute_name', val)
                    }
                    editable={!savingEdit}
                  />

                  <TextInput
                    style={[styles.fieldInput, { flex: 1 }]}
                    placeholder="Attribute value"
                    placeholderTextColor="#94A3B8"
                    value={attr.attribute_value}
                    onChangeText={(val) =>
                      handleUpdateAttributeField(idx, 'attribute_value', val)
                    }
                    editable={!savingEdit}
                  />

                  <Pressable
                    onPress={() => handleRemoveAttributeRow(idx)}
                    style={styles.removeAttrBtn}
                    disabled={savingEdit}
                  >
                    <Ionicons name="close" size={18} color="#334155" />
                  </Pressable>
                </View>
              ))}

              {/* Row 2: Base Unit + Bulk Unit */}
              <View style={styles.twoColRow}>
                <View style={styles.halfCol}>
                  <Text style={styles.fieldLabel}>Base Unit</Text>
                  <Pressable
                    style={[
                      styles.selectTrigger,
                      activeUnitDropdown === 'base' &&
                        styles.selectTriggerActive,
                    ]}
                    onPress={() => {
                      setShowCreateUom(false);
                      setActiveUnitDropdown((prev) =>
                        prev === 'base' ? null : 'base'
                      );
                    }}
                    disabled={savingEdit}
                  >
                    <Text style={styles.selectTriggerText} numberOfLines={1}>
                      {getUnitLabel(editBaseUnitId)}
                    </Text>
                    <Ionicons
                      name={
                        activeUnitDropdown === 'base'
                          ? 'chevron-up'
                          : 'chevron-down'
                      }
                      size={15}
                      color="#64748B"
                    />
                  </Pressable>
                </View>

                <View style={styles.halfCol}>
                  <Text style={styles.fieldLabel}>Bulk Unit</Text>
                  <Pressable
                    style={[
                      styles.selectTrigger,
                      activeUnitDropdown === 'bulk' &&
                        styles.selectTriggerActive,
                    ]}
                    onPress={() => {
                      setShowCreateUom(false);
                      setActiveUnitDropdown((prev) =>
                        prev === 'bulk' ? null : 'bulk'
                      );
                    }}
                    disabled={savingEdit}
                  >
                    <Text style={styles.selectTriggerText} numberOfLines={1}>
                      {getUnitLabel(editBulkUnitId)}
                    </Text>
                    <Ionicons
                      name={
                        activeUnitDropdown === 'bulk'
                          ? 'chevron-up'
                          : 'chevron-down'
                      }
                      size={15}
                      color="#64748B"
                    />
                  </Pressable>
                </View>
              </View>

              {/* Inline Unit Dropdown Menu (renders cleanly inside the modal) */}
              {activeUnitDropdown &&
                renderInlineUnitDropdown(activeUnitDropdown)}

              {/* Row 3: Conversion Factor + Selling Price */}
              <View style={styles.twoColRow}>
                <View style={styles.halfCol}>
                  <Text style={styles.fieldLabel}>Conversion Factor</Text>
                  <TextInput
                    style={styles.fieldInput}
                    value={editConversionFactor}
                    onChangeText={setEditConversionFactor}
                    keyboardType="numeric"
                    placeholder="1"
                    placeholderTextColor="#94A3B8"
                    editable={!savingEdit}
                  />
                </View>

                <View style={styles.halfCol}>
                  <Text style={styles.fieldLabel}>Selling Price</Text>
                  <TextInput
                    style={styles.fieldInput}
                    value={editPrice}
                    onChangeText={setEditPrice}
                    keyboardType="decimal-pad"
                    placeholder="0"
                    placeholderTextColor="#94A3B8"
                    editable={!savingEdit}
                  />
                </View>
              </View>

              {/* Variant Image Section */}
              <Text style={[styles.fieldLabel, { marginTop: 4 }]}>
                Variant Image
              </Text>
              <View style={styles.imageUploadRow}>
                {editImageUrl ? (
                  <Image
                    source={{ uri: editImageUrl }}
                    style={styles.imagePreviewBox}
                  />
                ) : (
                  <View style={styles.imagePreviewBox}>
                    <Ionicons
                      name="image-outline"
                      size={28}
                      color="#94A3B8"
                    />
                  </View>
                )}

                <View style={{ flex: 1, gap: 8 }}>
                  <Text style={styles.imageHintText}>
                    Upload an image for this variant. High-quality PNG, JPG or
                    GIF less than 5MB.
                  </Text>

                  <Pressable
                    style={styles.uploadBtn}
                    onPress={() =>
                      Alert.alert(
                        'Upload Image',
                        'Image picker integration can be connected here.'
                      )
                    }
                  >
                    <Ionicons
                      name="cloud-upload-outline"
                      size={16}
                      color="#0F172A"
                    />
                    <Text style={styles.uploadBtnText}>Upload Image</Text>
                  </Pressable>
                </View>
              </View>

              {/* Footer Buttons: Cancel + Update Variant */}
              <View style={styles.editFooterRow}>
                <Pressable
                  style={styles.cancelEditBtn}
                  onPress={() => setEditModalVisible(false)}
                  disabled={savingEdit}
                >
                  <Text style={styles.cancelEditBtnText}>Cancel</Text>
                </Pressable>

                <Pressable
                  style={[
                    styles.saveEditBtn,
                    savingEdit && { opacity: 0.65 },
                  ]}
                  onPress={handleSaveVariant}
                  disabled={savingEdit}
                >
                  {savingEdit ? (
                    <ActivityIndicator color="#FFFFFF" size="small" />
                  ) : (
                    <Text style={styles.saveEditBtnText}>Update Variant</Text>
                  )}
                </Pressable>
              </View>
            </ScrollView>
          </View>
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
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#F8FAFC',
  },
  content: {
    padding: 20,
    paddingBottom: 80,
  },
  backButton: {
    marginBottom: 12,
  },
  backText: {
    fontSize: 17,
    color: '#2563EB',
    fontWeight: '600',
  },
  pageTitle: {
    fontSize: 25,
    fontWeight: '700',
    color: '#0F172A',
    marginBottom: 20,
  },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    padding: 18,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  cardTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: '#0F172A',
    marginBottom: 16,
  },
  variantsHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 16,
  },
  exportBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 6,
    backgroundColor: '#F8FAFC',
  },
  exportBtnText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#0F172A',
  },
  label: {
    color: '#64748B',
    fontSize: 14,
    marginTop: 12,
  },
  value: {
    color: '#0F172A',
    fontSize: 16,
    fontWeight: '600',
    marginTop: 5,
  },
  summaryRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  summaryLabel: {
    color: '#64748B',
    fontSize: 15,
  },
  summaryValue: {
    color: '#0F172A',
    fontSize: 18,
    fontWeight: '700',
  },
  variantRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 13,
    borderTopWidth: 1,
    borderTopColor: '#E2E8F0',
  },
  variantImage: {
    width: 44,
    height: 44,
    borderRadius: 10,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  variantImageThumb: {
    width: 44,
    height: 44,
    borderRadius: 10,
    marginRight: 12,
    backgroundColor: '#F1F5F9',
  },
  variantInfo: {
    flex: 1,
  },
  variantName: {
    fontSize: 15,
    fontWeight: '600',
    color: '#0F172A',
  },
  variantSku: {
    fontSize: 12,
    color: '#64748B',
    marginTop: 3,
  },
  moreBtn: {
    padding: 8,
  },
  emptyText: {
    color: '#64748B',
    paddingVertical: 12,
  },
  error: {
    color: '#DC2626',
    marginTop: 20,
    paddingHorizontal: 20,
  },

  // 3-Dots Action Menu
  menuBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.45)',
    justifyContent: 'center',
    padding: 24,
  },
  menuCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 18,
  },
  menuHeaderTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: '#0F172A',
  },
  menuHeaderSub: {
    fontSize: 12,
    color: '#64748B',
    marginTop: 2,
    marginBottom: 12,
  },
  menuActionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 13,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },
  menuActionText: {
    fontSize: 15,
    fontWeight: '500',
    color: '#0F172A',
    flex: 1,
  },

  // Inline Unit Dropdown Styles
  inlineDropdownBox: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 14,
    padding: 8,
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.08,
    shadowRadius: 10,
    elevation: 4,
  },
  unitPickerHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 6,
    paddingBottom: 6,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
    marginBottom: 4,
  },
  dropdownHeaderLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: '#64748B',
  },
  newUnitToggleBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#EFF6FF',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
  },
  newUnitToggleText: {
    fontSize: 11,
    fontWeight: '600',
    color: '#2563EB',
  },
  createUomBox: {
    backgroundColor: '#F8FAFC',
    borderRadius: 10,
    padding: 10,
    gap: 8,
    marginBottom: 8,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  unitOptionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 8,
  },
  unitOptionRowSelected: {
    backgroundColor: '#F1F5F9',
  },
  unitOptionLabel: {
    fontSize: 14,
    color: '#0F172A',
  },

  // Edit Variant Modal Styles
  editOverlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.5)',
    justifyContent: 'center',
    padding: 16,
  },
  editModalBox: {
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    padding: 18,
    maxHeight: '88%',
  },
  editModalHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    marginBottom: 14,
  },
  editModalTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: '#0F172A',
  },
  editModalSubtitle: {
    fontSize: 12,
    color: '#64748B',
    marginTop: 3,
  },
  editFormContent: {
    gap: 14,
    paddingBottom: 6,
  },
  twoColRow: {
    flexDirection: 'row',
    gap: 10,
  },
  halfCol: {
    flex: 1,
    gap: 6,
  },
  fieldLabel: {
    fontSize: 12,
    fontWeight: '600',
    color: '#0F172A',
  },
  fieldInput: {
    height: 40,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 9,
    paddingHorizontal: 12,
    fontSize: 13,
    color: '#0F172A',
  },
  attributesHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  addAttrBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 6,
    backgroundColor: '#FFFFFF',
  },
  addAttrBtnText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#0F172A',
  },
  attrRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  removeAttrBtn: {
    padding: 6,
  },
  selectTrigger: {
    height: 40,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 9,
    paddingHorizontal: 10,
    backgroundColor: '#FFFFFF',
  },
  selectTriggerActive: {
    borderColor: '#2563EB',
    backgroundColor: '#EFF6FF',
  },
  selectTriggerText: {
    fontSize: 13,
    color: '#0F172A',
    flex: 1,
  },
  imageUploadRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  imagePreviewBox: {
    width: 72,
    height: 72,
    borderRadius: 12,
    backgroundColor: '#F1F5F9',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    alignItems: 'center',
    justifyContent: 'center',
  },
  imageHintText: {
    fontSize: 11,
    color: '#64748B',
    lineHeight: 16,
  },
  uploadBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 6,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 7,
    backgroundColor: '#FFFFFF',
  },
  uploadBtnText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#0F172A',
  },
  editFooterRow: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 10,
    marginTop: 8,
  },
  cancelEditBtn: {
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 9,
    paddingVertical: 10,
    paddingHorizontal: 16,
    backgroundColor: '#FFFFFF',
  },
  cancelEditBtnText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#0F172A',
  },
  saveEditBtn: {
    borderRadius: 9,
    paddingVertical: 10,
    paddingHorizontal: 18,
    backgroundColor: '#18181B',
    alignItems: 'center',
    justifyContent: 'center',
  },
  saveEditBtnText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#FFFFFF',
  },
});