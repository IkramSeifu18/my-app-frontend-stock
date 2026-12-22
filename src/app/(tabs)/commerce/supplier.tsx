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
    Text,
    TextInput,
    TouchableWithoutFeedback,
    View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import * as XLSX from 'xlsx';

type Supplier = {
  id: string;
  name: string;
  phone: string;
  email: string;
  address: string;
  createdAt: string;
};

type PaymentHistoryEntry = {
  id: string;
  date: string;
  amount: number;
  method: string;
  notes: string;
};

type SortMode = 'name_asc' | 'name_desc';

const formatCurrency = (val: number): string =>
  (Number.isFinite(val) ? val : 0).toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });

export default function SuppliersScreen() {
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [sortMode, setSortMode] = useState<SortMode>('name_asc');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [error, setError] = useState('');

  // Card action menu ("..." button)
  const [menuSupplier, setMenuSupplier] = useState<Supplier | null>(null);

  // Create / Edit Supplier Modal (POST /suppliers & PATCH /suppliers/{id})
  const [formVisible, setFormVisible] = useState(false);
  const [editingSupplier, setEditingSupplier] = useState<Supplier | null>(null);
  const [nameInput, setNameInput] = useState('');
  const [phoneInput, setPhoneInput] = useState('');
  const [emailInput, setEmailInput] = useState('');
  const [addressInput, setAddressInput] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // Supplier Detail & Payment History Modal (GET /suppliers/{id} & GET /suppliers/{id}/payment-history)
  const [detailSupplier, setDetailSupplier] = useState<Supplier | null>(null);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [outstandingBalance, setOutstandingBalance] = useState<number>(0);
  const [paymentHistory, setPaymentHistory] = useState<PaymentHistoryEntry[]>(
    []
  );

  const fetchSuppliers = useCallback(async (isRefresh = false) => {
    try {
      if (isRefresh) {
        setRefreshing(true);
      } else {
        setLoading(true);
      }
      setError('');

      const res = await apiRequest('/suppliers', 'GET');
      const rawList: any[] = Array.isArray(res?.data)
        ? res.data
        : Array.isArray(res)
          ? res
          : [];

      const mapped: Supplier[] = rawList.map((item: any, idx: number) => ({
        id: String(item?.id || `sup-${idx + 1}`),
        name: String(item?.name || 'Unnamed Supplier').trim(),
        phone: item?.phone ? String(item.phone).trim() : '',
        email: item?.email ? String(item.email).trim() : '',
        address: item?.address ? String(item.address).trim() : '',
        createdAt: item?.created_at ? String(item.created_at) : '',
      }));

      setSuppliers(mapped);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Could not load suppliers.'
      );
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    fetchSuppliers();
  }, [fetchSuppliers]);

  const filteredAndSortedSuppliers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const filtered = q
      ? suppliers.filter(
          (s) =>
            s.name.toLowerCase().includes(q) ||
            s.phone.toLowerCase().includes(q) ||
            s.email.toLowerCase().includes(q) ||
            s.address.toLowerCase().includes(q)
        )
      : [...suppliers];

    filtered.sort((a, b) =>
      sortMode === 'name_asc'
        ? a.name.localeCompare(b.name)
        : b.name.localeCompare(a.name)
    );

    return filtered;
  }, [suppliers, searchQuery, sortMode]);

  const toggleSortMode = () => {
    setSortMode((prev) => (prev === 'name_asc' ? 'name_desc' : 'name_asc'));
  };

  // Export Suppliers to .xlsx Excel
  const handleExportExcel = useCallback(async () => {
    if (exporting) return;

    if (filteredAndSortedSuppliers.length === 0) {
      Alert.alert('Nothing to Export', 'No suppliers available to export.');
      return;
    }

    try {
      setExporting(true);

      const rows = filteredAndSortedSuppliers.map((s) => ({
        ID: s.id,
        'Supplier Name': s.name,
        Phone: s.phone || '—',
        Email: s.email || '—',
        Address: s.address || '—',
      }));

      const worksheet = XLSX.utils.json_to_sheet(rows);
      worksheet['!cols'] = [
        { wch: 38 },
        { wch: 24 },
        { wch: 18 },
        { wch: 26 },
        { wch: 30 },
      ];

      const workbook = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(workbook, worksheet, 'Suppliers');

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

      const fileUri = `${directory}suppliers-${dateStamp}.xlsx`;
      await FileSystem.writeAsStringAsync(fileUri, base64Workbook, {
        encoding: FileSystem.EncodingType.Base64,
      });

      const canShare = await Sharing.isAvailableAsync();
      if (!canShare) {
        Alert.alert('Export Saved', `Excel file saved to: ${fileUri}`);
        return;
      }

      await Sharing.shareAsync(fileUri, {
        mimeType:
          'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        dialogTitle: 'Export Suppliers (.xlsx)',
        UTI: 'com.microsoft.excel.xlsx',
      });
    } catch (err) {
      Alert.alert(
        'Export Failed',
        err instanceof Error ? err.message : 'Could not export Excel file.'
      );
    } finally {
      setExporting(false);
    }
  }, [exporting, filteredAndSortedSuppliers]);

  // Open Create Modal (POST /suppliers)
  const openCreateModal = () => {
    setEditingSupplier(null);
    setNameInput('');
    setPhoneInput('');
    setEmailInput('');
    setAddressInput('');
    setFormVisible(true);
  };

  // Open Edit Modal (PATCH /suppliers/{id})
  const openEditModal = (supplier: Supplier) => {
    setMenuSupplier(null);
    setEditingSupplier(supplier);
    setNameInput(supplier.name);
    setPhoneInput(supplier.phone);
    setEmailInput(supplier.email);
    setAddressInput(supplier.address);
    setFormVisible(true);
  };

  const closeFormModal = () => {
    if (submitting) return;
    Keyboard.dismiss();
    setFormVisible(false);
    setEditingSupplier(null);
  };

  const handleSaveSupplier = async () => {
    Keyboard.dismiss();

    const trimmedName = nameInput.trim();
    if (!trimmedName) {
      Alert.alert('Supplier Name Required', 'Please enter a supplier name.');
      return;
    }

    const body: Record<string, any> = {
      name: trimmedName,
    };
    if (phoneInput.trim()) body.phone = phoneInput.trim();
    if (emailInput.trim()) body.email = emailInput.trim();
    if (addressInput.trim()) body.address = addressInput.trim();

    try {
      setSubmitting(true);

      if (editingSupplier) {
        await apiRequest(
          `/suppliers/${encodeURIComponent(editingSupplier.id)}`,
          'PATCH',
          body
        );
        Alert.alert('Updated', 'Supplier updated successfully.');
      } else {
        await apiRequest('/suppliers', 'POST', {
          ...body,
          force: false,
        });
        Alert.alert('Created', 'Supplier created successfully.');
      }

      setFormVisible(false);
      setEditingSupplier(null);
      await fetchSuppliers(false);
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Could not save supplier.';
      if (!editingSupplier && msg.toLowerCase().includes('duplicate')) {
        Alert.alert(
          'Duplicate Supplier Name',
          'A supplier with this name already exists. Create anyway?',
          [
            { text: 'Cancel', style: 'cancel' },
            {
              text: 'Create Anyway',
              onPress: async () => {
                try {
                  setSubmitting(true);
                  await apiRequest('/suppliers', 'POST', {
                    ...body,
                    force: true,
                  });
                  setFormVisible(false);
                  await fetchSuppliers(false);
                  Alert.alert('Created', 'Supplier created successfully.');
                } catch (forceErr) {
                  Alert.alert(
                    'Create Failed',
                    forceErr instanceof Error
                      ? forceErr.message
                      : 'Could not create supplier.'
                  );
                } finally {
                  setSubmitting(false);
                }
              },
            },
          ]
        );
      } else {
        Alert.alert(
          editingSupplier ? 'Update Failed' : 'Create Failed',
          msg
        );
      }
    } finally {
      setSubmitting(false);
    }
  };

  // Open Supplier Detail & Payment History (GET /suppliers/{id} & GET /suppliers/{id}/payment-history)
  const handleViewSupplierDetail = async (supplier: Supplier) => {
    setMenuSupplier(null);
    setDetailSupplier(supplier);
    setOutstandingBalance(0);
    setPaymentHistory([]);

    try {
      setLoadingDetail(true);
      const [detailRes, historyRes] = await Promise.allSettled([
        apiRequest(`/suppliers/${encodeURIComponent(supplier.id)}`, 'GET'),
        apiRequest(
          `/suppliers/${encodeURIComponent(supplier.id)}/payment-history`,
          'GET'
        ),
      ]);

      if (detailRes.status === 'fulfilled') {
        const d = detailRes.value?.data ?? detailRes.value;
        if (d && typeof d === 'object' && d.id) {
          setDetailSupplier({
            id: String(d.id),
            name: String(d.name || supplier.name).trim(),
            phone: d.phone ? String(d.phone).trim() : '',
            email: d.email ? String(d.email).trim() : '',
            address: d.address ? String(d.address).trim() : '',
            createdAt: d.created_at ? String(d.created_at) : '',
          });
        }
      }

      if (historyRes.status === 'fulfilled') {
        const hPayload = historyRes.value?.data ?? historyRes.value;
        const balance = Number(hPayload?.outstanding_balance ?? 0);
        setOutstandingBalance(Number.isFinite(balance) ? balance : 0);

        const rawHistory: any[] = Array.isArray(hPayload?.history)
          ? hPayload.history
          : [];
        setPaymentHistory(
          rawHistory.map((h: any, idx: number) => ({
            id: String(h?.id || `hist-${idx + 1}`),
            date: String(h?.date || h?.created_at || 'N/A'),
            amount: Number(h?.amount ?? 0) || 0,
            method: String(h?.payment_method || h?.method || 'Payment'),
            notes: String(h?.notes || '').trim(),
          }))
        );
      }
    } finally {
      setLoadingDetail(false);
    }
  };

  // DELETE /suppliers/{id}
  const handleDeleteSupplier = (supplier: Supplier) => {
    setMenuSupplier(null);
    Alert.alert(
      'Delete Supplier',
      `Are you sure you want to delete "${supplier.name}"?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            try {
              await apiRequest(
                `/suppliers/${encodeURIComponent(supplier.id)}`,
                'DELETE'
              );
              await fetchSuppliers(false);
              Alert.alert('Deleted', 'Supplier deleted successfully.');
            } catch (err) {
              Alert.alert(
                'Delete Failed',
                err instanceof Error
                  ? err.message
                  : 'Could not delete supplier.'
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
          accessibilityLabel="Export suppliers to Excel"
        >
          {exporting ? (
            <ActivityIndicator size="small" color="#2563EB" />
          ) : (
            <Ionicons name="download-outline" size={20} color="#0F172A" />
          )}
        </Pressable>
      </View>

      <SectionHeading
        title="Suppliers"
        subtitle="Manage your supplier database and contact information."
      />

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.scrollContent}
        keyboardShouldPersistTaps="handled"
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => fetchSuppliers(true)}
            tintColor="#2563EB"
          />
        }
      >
        {/* Search + Sort Row */}
        <View style={styles.filterRow}>
          <View style={styles.searchBox}>
            <Ionicons name="search" size={16} color="#0F172A" />
            <TextInput
              style={styles.searchInput}
              placeholder="Search suppliers..."
              placeholderTextColor="#94A3B8"
              value={searchQuery}
              onChangeText={setSearchQuery}
            />
          </View>

          <Pressable style={styles.sortBtn} onPress={toggleSortMode}>
            <Text style={styles.sortBtnText}>
              {sortMode === 'name_asc' ? 'Name A-Z' : 'Name Z-A'}
            </Text>
            <Ionicons name="swap-vertical" size={14} color="#334155" />
          </Pressable>
        </View>

        {/* Suppliers List */}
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
                onPress={() => fetchSuppliers()}
              >
                <Text style={styles.retryBtnText}>Retry</Text>
              </Pressable>
            </View>
          ) : filteredAndSortedSuppliers.length === 0 ? (
            <Text style={styles.emptyText}>No suppliers found.</Text>
          ) : (
            filteredAndSortedSuppliers.map((supplier) => (
              <View key={supplier.id} style={styles.supplierCard}>
                {/* Top Row: Storefront Icon + Name + "..." Menu */}
                <View style={styles.cardHeaderRow}>
                  <View style={styles.storeIconBox}>
                    <Ionicons
                      name="storefront-outline"
                      size={18}
                      color="#0F172A"
                    />
                  </View>

                  <Text style={styles.supplierName} numberOfLines={1}>
                    {supplier.name}
                  </Text>

                  <Pressable
                    onPress={() => setMenuSupplier(supplier)}
                    style={styles.moreBtn}
                    hitSlop={8}
                  >
                    <Ionicons
                      name="ellipsis-horizontal"
                      size={18}
                      color="#0F172A"
                    />
                  </Pressable>
                </View>

                <View style={styles.cardDivider} />

                {/* Contact Info Rows */}
                <View style={styles.contactList}>
                  <View style={styles.contactRow}>
                    <Ionicons
                      name="call-outline"
                      size={15}
                      color="#475569"
                      style={styles.contactIcon}
                    />
                    <View style={{ flex: 1 }}>
                      <Text style={styles.contactLabel}>Phone</Text>
                      <Text style={styles.contactValue}>
                        {supplier.phone || '—'}
                      </Text>
                    </View>
                  </View>

                  <View style={styles.contactRow}>
                    <Ionicons
                      name="mail-outline"
                      size={15}
                      color="#475569"
                      style={styles.contactIcon}
                    />
                    <View style={{ flex: 1 }}>
                      <Text style={styles.contactLabel}>Email</Text>
                      <Text style={styles.contactValue}>
                        {supplier.email || '—'}
                      </Text>
                    </View>
                  </View>

                  <View style={styles.contactRow}>
                    <Ionicons
                      name="location-outline"
                      size={15}
                      color="#475569"
                      style={styles.contactIcon}
                    />
                    <View style={{ flex: 1 }}>
                      <Text style={styles.contactLabel}>Address</Text>
                      <Text style={styles.contactValue}>
                        {supplier.address || '—'}
                      </Text>
                    </View>
                  </View>
                </View>
              </View>
            ))
          )}
        </View>
      </ScrollView>

      {/* Floating + New Supplier Button */}
      <FloatingCreateButton title="New Supplier" onPress={openCreateModal} />

      {/* Card "..." Action Sheet Modal */}
      <Modal
        visible={menuSupplier !== null}
        transparent
        animationType="fade"
        onRequestClose={() => setMenuSupplier(null)}
      >
        <Pressable
          style={styles.menuBackdrop}
          onPress={() => setMenuSupplier(null)}
        >
          <View style={styles.menuCard}>
            <Text style={styles.menuTitle} numberOfLines={1}>
              {menuSupplier?.name}
            </Text>

            <Pressable
              style={styles.menuOption}
              onPress={() =>
                menuSupplier && handleViewSupplierDetail(menuSupplier)
              }
            >
              <Ionicons
                name="receipt-outline"
                size={18}
                color="#0F172A"
              />
              <Text style={styles.menuOptionText}>
                Details & Payment History
              </Text>
            </Pressable>

            <Pressable
              style={styles.menuOption}
              onPress={() => menuSupplier && openEditModal(menuSupplier)}
            >
              <Ionicons name="pencil-outline" size={18} color="#2563EB" />
              <Text style={styles.menuOptionText}>Edit Supplier</Text>
            </Pressable>

            <Pressable
              style={styles.menuOption}
              onPress={() => menuSupplier && handleDeleteSupplier(menuSupplier)}
            >
              <Ionicons name="trash-outline" size={18} color="#DC2626" />
              <Text style={[styles.menuOptionText, { color: '#DC2626' }]}>
                Delete Supplier
              </Text>
            </Pressable>
          </View>
        </Pressable>
      </Modal>

      {/* Supplier Detail & Payment History Modal */}
      <Modal
        visible={detailSupplier !== null}
        transparent
        animationType="fade"
        onRequestClose={() => setDetailSupplier(null)}
      >
        <View style={styles.detailBackdrop}>
          <View style={styles.detailCard}>
            <View style={styles.detailHeader}>
              <Text style={styles.detailTitle} numberOfLines={1}>
                {detailSupplier?.name}
              </Text>
              <Pressable
                onPress={() => setDetailSupplier(null)}
                style={styles.detailCloseBtn}
              >
                <Ionicons name="close" size={18} color="#475569" />
              </Pressable>
            </View>

            {detailSupplier && (
              <ScrollView
                showsVerticalScrollIndicator={false}
                contentContainerStyle={{ gap: 14 }}
              >
                <View style={styles.detailBox}>
                  <Text style={styles.detailBoxLabel}>Phone</Text>
                  <Text style={styles.detailBoxValue}>
                    {detailSupplier.phone || '—'}
                  </Text>

                  <Text style={[styles.detailBoxLabel, { marginTop: 8 }]}>
                    Email
                  </Text>
                  <Text style={styles.detailBoxValue}>
                    {detailSupplier.email || '—'}
                  </Text>

                  <Text style={[styles.detailBoxLabel, { marginTop: 8 }]}>
                    Address
                  </Text>
                  <Text style={styles.detailBoxValue}>
                    {detailSupplier.address || '—'}
                  </Text>
                </View>

                <View style={styles.balanceCard}>
                  <Text style={styles.detailBoxLabel}>
                    Outstanding Balance
                  </Text>
                  <Text style={styles.balanceAmount}>
                    ETB {formatCurrency(outstandingBalance)}
                  </Text>
                </View>

                <View style={{ gap: 8 }}>
                  <Text style={styles.historyHeading}>PAYMENT HISTORY</Text>
                  {loadingDetail ? (
                    <ActivityIndicator size="small" color="#2563EB" />
                  ) : paymentHistory.length === 0 ? (
                    <Text style={styles.noHistoryText}>
                      No payment history recorded for this supplier.
                    </Text>
                  ) : (
                    paymentHistory.map((h) => (
                      <View key={h.id} style={styles.historyRow}>
                        <View style={{ flex: 1 }}>
                          <Text style={styles.detailBoxValue}>{h.method}</Text>
                          <Text style={styles.detailBoxLabel}>{h.date}</Text>
                        </View>
                        <Text style={styles.detailBoxValue}>
                          ETB {formatCurrency(h.amount)}
                        </Text>
                      </View>
                    ))
                  )}
                </View>
              </ScrollView>
            )}
          </View>
        </View>
      </Modal>

      {/* Create / Edit Supplier Screen Modal */}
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
                    {editingSupplier ? 'Edit Supplier' : 'Create New Supplier'}
                  </Text>
                  <Text style={styles.modalSubheading}>
                    {editingSupplier
                      ? 'Update supplier contact details below.'
                      : 'Add a new supplier to your database. Fill in the details below.'}
                  </Text>

                  <Text style={styles.inputLabel}>Name</Text>
                  <TextInput
                    style={styles.textInput}
                    placeholder="Enter supplier name"
                    placeholderTextColor="#94A3B8"
                    value={nameInput}
                    onChangeText={setNameInput}
                    editable={!submitting}
                  />

                  <Text style={styles.inputLabel}>Phone</Text>
                  <TextInput
                    style={styles.textInput}
                    placeholder="+251-900-000-000"
                    placeholderTextColor="#94A3B8"
                    keyboardType="phone-pad"
                    value={phoneInput}
                    onChangeText={setPhoneInput}
                    editable={!submitting}
                  />

                  <Text style={styles.inputLabel}>Email (Optional)</Text>
                  <TextInput
                    style={styles.textInput}
                    placeholder="sales@supplier.com"
                    placeholderTextColor="#94A3B8"
                    keyboardType="email-address"
                    autoCapitalize="none"
                    value={emailInput}
                    onChangeText={setEmailInput}
                    editable={!submitting}
                  />

                  <Text style={styles.inputLabel}>Address (Optional)</Text>
                  <TextInput
                    style={styles.textInput}
                    placeholder="456 Industrial Blvd"
                    placeholderTextColor="#94A3B8"
                    value={addressInput}
                    onChangeText={setAddressInput}
                    editable={!submitting}
                  />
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
                    onPress={handleSaveSupplier}
                    disabled={submitting}
                  >
                    {submitting ? (
                      <ActivityIndicator color="#FFFFFF" />
                    ) : (
                      <Text style={styles.saveFooterText}>
                        {editingSupplier ? 'Save Changes' : 'Create Supplier'}
                      </Text>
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
  filterRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 20,
    marginTop: 8,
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
  supplierCard: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 14,
    padding: 14,
  },
  cardHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  storeIconBox: {
    width: 34,
    height: 34,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#F8FAFC',
  },
  supplierName: {
    flex: 1,
    fontSize: 15,
    fontWeight: '700',
    color: '#0F172A',
  },
  moreBtn: {
    padding: 4,
  },
  cardDivider: {
    height: 1,
    backgroundColor: '#F1F5F9',
    marginVertical: 10,
  },
  contactList: {
    gap: 8,
  },
  contactRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
  },
  contactIcon: {
    marginTop: 2,
  },
  contactLabel: {
    fontSize: 11,
    color: '#94A3B8',
  },
  contactValue: {
    fontSize: 13,
    fontWeight: '600',
    color: '#0F172A',
  },
  menuBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.45)',
    justifyContent: 'center',
    padding: 24,
  },
  menuCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 16,
    gap: 4,
  },
  menuTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: '#0F172A',
    marginBottom: 8,
    paddingHorizontal: 8,
  },
  menuOption: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 11,
    paddingHorizontal: 8,
    borderRadius: 8,
  },
  menuOptionText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#0F172A',
  },
  detailBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.45)',
    justifyContent: 'center',
    padding: 18,
  },
  detailCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    padding: 18,
    maxHeight: '85%',
  },
  detailHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  detailTitle: {
    flex: 1,
    fontSize: 18,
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
  detailBox: {
    backgroundColor: '#F8FAFC',
    borderRadius: 12,
    padding: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  detailBoxLabel: {
    fontSize: 11,
    color: '#64748B',
  },
  detailBoxValue: {
    fontSize: 13,
    fontWeight: '700',
    color: '#0F172A',
    marginTop: 2,
  },
  balanceCard: {
    backgroundColor: '#EFF6FF',
    borderRadius: 12,
    padding: 14,
    borderWidth: 1,
    borderColor: '#BFDBFE',
  },
  balanceAmount: {
    fontSize: 18,
    fontWeight: '800',
    color: '#1D4ED8',
    marginTop: 2,
  },
  historyHeading: {
    fontSize: 11,
    fontWeight: '700',
    color: '#64748B',
    letterSpacing: 0.5,
  },
  noHistoryText: {
    fontSize: 13,
    color: '#64748B',
    textAlign: 'center',
    paddingVertical: 14,
  },
  historyRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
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
    marginBottom: 14,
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