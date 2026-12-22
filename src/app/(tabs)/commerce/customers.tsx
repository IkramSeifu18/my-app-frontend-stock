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

type Customer = {
  id: string;
  name: string;
  phone: string;
  email: string;
  address: string;
  createdAt: string;
};

type CustomerPaymentEntry = {
  id: string;
  date: string;
  amount: number;
  method: string;
  notes: string;
};

const formatCurrency = (val: number): string =>
  (Number.isFinite(val) ? val : 0).toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });

export default function CustomersScreen() {
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [error, setError] = useState('');

  // Card action menu ("..." button)
  const [menuCustomer, setMenuCustomer] = useState<Customer | null>(null);

  // Create / Edit Customer Modal (POST /customers & PATCH /customers/{id})
  const [formVisible, setFormVisible] = useState(false);
  const [editingCustomer, setEditingCustomer] = useState<Customer | null>(null);
  const [nameInput, setNameInput] = useState('');
  const [phoneInput, setPhoneInput] = useState('');
  const [emailInput, setEmailInput] = useState('');
  const [addressInput, setAddressInput] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // Customer Detail & Payment History Modal (GET /customers/{id} & GET /customers/{id}/payment-history)
  const [detailCustomer, setDetailCustomer] = useState<Customer | null>(null);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [outstandingBalance, setOutstandingBalance] = useState<number>(0);
  const [paymentHistory, setPaymentHistory] = useState<CustomerPaymentEntry[]>(
    []
  );

  const fetchCustomers = useCallback(async (isRefresh = false) => {
    try {
      if (isRefresh) {
        setRefreshing(true);
      } else {
        setLoading(true);
      }
      setError('');

      const res = await apiRequest('/customers', 'GET');
      const custPayload = res?.data ?? res;
      const rawList: any[] = Array.isArray(custPayload?.customers)
        ? custPayload.customers
        : Array.isArray(custPayload?.data)
          ? custPayload.data
          : Array.isArray(custPayload)
            ? custPayload
            : [];

      const mapped: Customer[] = rawList.map((item: any, idx: number) => ({
        id: String(item?.id || `cust-${idx + 1}`),
        name: String(item?.name || item?.full_name || 'Unnamed Customer').trim(),
        phone: item?.phone ? String(item.phone).trim() : '',
        email: item?.email ? String(item.email).trim() : '',
        address: item?.address ? String(item.address).trim() : '',
        createdAt: item?.created_at ? String(item.created_at) : '',
      }));

      setCustomers(mapped);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Could not load customers.'
      );
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    fetchCustomers();
  }, [fetchCustomers]);

  const filteredCustomers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return customers;
    return customers.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        c.phone.toLowerCase().includes(q) ||
        c.email.toLowerCase().includes(q) ||
        c.address.toLowerCase().includes(q)
    );
  }, [customers, searchQuery]);

  // Export Customers to .xlsx Excel
  const handleExportExcel = useCallback(async () => {
    if (exporting) return;

    if (filteredCustomers.length === 0) {
      Alert.alert('Nothing to Export', 'No customers available to export.');
      return;
    }

    try {
      setExporting(true);

      const rows = filteredCustomers.map((c) => ({
        ID: c.id,
        'Customer Name': c.name,
        Phone: c.phone || '—',
        Email: c.email || '—',
        Address: c.address || '—',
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
      XLSX.utils.book_append_sheet(workbook, worksheet, 'Customers');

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

      const fileUri = `${directory}customers-${dateStamp}.xlsx`;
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
        dialogTitle: 'Export Customers (.xlsx)',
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
  }, [exporting, filteredCustomers]);

  // Open Create Modal (POST /customers)
  const openCreateModal = () => {
    setEditingCustomer(null);
    setNameInput('');
    setPhoneInput('');
    setEmailInput('');
    setAddressInput('');
    setFormVisible(true);
  };

  // Open Edit Modal (PATCH /customers/{id})
  const openEditModal = (customer: Customer) => {
    setMenuCustomer(null);
    setEditingCustomer(customer);
    setNameInput(customer.name);
    setPhoneInput(customer.phone);
    setEmailInput(customer.email);
    setAddressInput(customer.address);
    setFormVisible(true);
  };

  const closeFormModal = () => {
    if (submitting) return;
    Keyboard.dismiss();
    setFormVisible(false);
    setEditingCustomer(null);
  };

  const handleSaveCustomer = async () => {
    Keyboard.dismiss();

    const trimmedName = nameInput.trim();
    if (!trimmedName) {
      Alert.alert('Customer Name Required', 'Please enter a customer name.');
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

      if (editingCustomer) {
        await apiRequest(
          `/customers/${encodeURIComponent(editingCustomer.id)}`,
          'PATCH',
          body
        );
        Alert.alert('Updated', 'Customer updated successfully.');
      } else {
        await apiRequest('/customers', 'POST', {
          ...body,
          force: false,
        });
        Alert.alert('Created', 'Customer created successfully.');
      }

      setFormVisible(false);
      setEditingCustomer(null);
      await fetchCustomers(false);
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Could not save customer.';
      if (!editingCustomer && msg.toLowerCase().includes('duplicate')) {
        Alert.alert(
          'Duplicate Customer Name',
          'A customer with this name already exists. Create anyway?',
          [
            { text: 'Cancel', style: 'cancel' },
            {
              text: 'Create Anyway',
              onPress: async () => {
                try {
                  setSubmitting(true);
                  await apiRequest('/customers', 'POST', {
                    ...body,
                    force: true,
                  });
                  setFormVisible(false);
                  await fetchCustomers(false);
                  Alert.alert('Created', 'Customer created successfully.');
                } catch (forceErr) {
                  Alert.alert(
                    'Create Failed',
                    forceErr instanceof Error
                      ? forceErr.message
                      : 'Could not create customer.'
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
          editingCustomer ? 'Update Failed' : 'Create Failed',
          msg
        );
      }
    } finally {
      setSubmitting(false);
    }
  };

  // Open Customer Detail & Payment History (GET /customers/{id} & GET /customers/{id}/payment-history)
  const handleViewCustomerDetail = async (customer: Customer) => {
    setMenuCustomer(null);
    setDetailCustomer(customer);
    setOutstandingBalance(0);
    setPaymentHistory([]);

    try {
      setLoadingDetail(true);
      const [detailRes, historyRes] = await Promise.allSettled([
        apiRequest(`/customers/${encodeURIComponent(customer.id)}`, 'GET'),
        apiRequest(
          `/customers/${encodeURIComponent(customer.id)}/payment-history`,
          'GET'
        ),
      ]);

      if (detailRes.status === 'fulfilled') {
        const d = detailRes.value?.data ?? detailRes.value;
        if (d && typeof d === 'object' && d.id) {
          setDetailCustomer({
            id: String(d.id),
            name: String(d.name || customer.name).trim(),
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

        const rawPayments: any[] = Array.isArray(hPayload?.payments)
          ? hPayload.payments
          : Array.isArray(hPayload?.history)
            ? hPayload.history
            : [];

        setPaymentHistory(
          rawPayments.map((p: any, idx: number) => ({
            id: String(p?.id || `pay-${idx + 1}`),
            date: String(p?.date || p?.created_at || 'N/A'),
            amount: Number(p?.amount ?? 0) || 0,
            method: String(p?.payment_method || p?.method || 'Payment'),
            notes: String(p?.notes || '').trim(),
          }))
        );
      }
    } finally {
      setLoadingDetail(false);
    }
  };

  // DELETE /customers/{id}
  const handleDeleteCustomer = (customer: Customer) => {
    setMenuCustomer(null);
    Alert.alert(
      'Delete Customer',
      `Are you sure you want to delete "${customer.name}"?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            try {
              await apiRequest(
                `/customers/${encodeURIComponent(customer.id)}`,
                'DELETE'
              );
              await fetchCustomers(false);
              Alert.alert('Deleted', 'Customer deleted successfully.');
            } catch (err) {
              Alert.alert(
                'Delete Failed',
                err instanceof Error
                  ? err.message
                  : 'Could not delete customer.'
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
          accessibilityLabel="Export customers to Excel"
        >
          {exporting ? (
            <ActivityIndicator size="small" color="#2563EB" />
          ) : (
            <Ionicons name="download-outline" size={20} color="#0F172A" />
          )}
        </Pressable>
      </View>

      <SectionHeading
        title="Customers"
        subtitle="Manage your customer database and contact information."
      />

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.scrollContent}
        keyboardShouldPersistTaps="handled"
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => fetchCustomers(true)}
            tintColor="#2563EB"
          />
        }
      >
        {/* Search Input */}
        <View style={styles.searchSection}>
          <View style={styles.searchBox}>
            <Ionicons name="search" size={16} color="#0F172A" />
            <TextInput
              style={styles.searchInput}
              placeholder="Search customers..."
              placeholderTextColor="#94A3B8"
              value={searchQuery}
              onChangeText={setSearchQuery}
            />
          </View>
        </View>

        {/* Customers List */}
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
                onPress={() => fetchCustomers()}
              >
                <Text style={styles.retryBtnText}>Retry</Text>
              </Pressable>
            </View>
          ) : filteredCustomers.length === 0 ? (
            <Text style={styles.emptyText}>No customers found.</Text>
          ) : (
            filteredCustomers.map((customer) => (
              <View key={customer.id} style={styles.customerCard}>
                {/* Top Row: Storefront Icon + Name + "..." Menu */}
                <View style={styles.cardHeaderRow}>
                  <View style={styles.storeIconBox}>
                    <Ionicons
                      name="storefront-outline"
                      size={18}
                      color="#0F172A"
                    />
                  </View>

                  <Text style={styles.customerName} numberOfLines={1}>
                    {customer.name}
                  </Text>

                  <Pressable
                    onPress={() => setMenuCustomer(customer)}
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
                        {customer.phone || '—'}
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
                        {customer.email || '—'}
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
                        {customer.address || '—'}
                      </Text>
                    </View>
                  </View>
                </View>
              </View>
            ))
          )}
        </View>
      </ScrollView>

      {/* Floating + New Customer Button */}
      <FloatingCreateButton title="New Customer" onPress={openCreateModal} />

      {/* Card "..." Action Sheet Modal */}
      <Modal
        visible={menuCustomer !== null}
        transparent
        animationType="fade"
        onRequestClose={() => setMenuCustomer(null)}
      >
        <Pressable
          style={styles.menuBackdrop}
          onPress={() => setMenuCustomer(null)}
        >
          <View style={styles.menuCard}>
            <Text style={styles.menuTitle} numberOfLines={1}>
              {menuCustomer?.name}
            </Text>

            <Pressable
              style={styles.menuOption}
              onPress={() =>
                menuCustomer && handleViewCustomerDetail(menuCustomer)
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
              onPress={() => menuCustomer && openEditModal(menuCustomer)}
            >
              <Ionicons name="pencil-outline" size={18} color="#2563EB" />
              <Text style={styles.menuOptionText}>Edit Customer</Text>
            </Pressable>

            <Pressable
              style={styles.menuOption}
              onPress={() => menuCustomer && handleDeleteCustomer(menuCustomer)}
            >
              <Ionicons name="trash-outline" size={18} color="#DC2626" />
              <Text style={[styles.menuOptionText, { color: '#DC2626' }]}>
                Delete Customer
              </Text>
            </Pressable>
          </View>
        </Pressable>
      </Modal>

      {/* Customer Detail & Payment History Modal */}
      <Modal
        visible={detailCustomer !== null}
        transparent
        animationType="fade"
        onRequestClose={() => setDetailCustomer(null)}
      >
        <View style={styles.detailBackdrop}>
          <View style={styles.detailCard}>
            <View style={styles.detailHeader}>
              <Text style={styles.detailTitle} numberOfLines={1}>
                {detailCustomer?.name}
              </Text>
              <Pressable
                onPress={() => setDetailCustomer(null)}
                style={styles.detailCloseBtn}
              >
                <Ionicons name="close" size={18} color="#475569" />
              </Pressable>
            </View>

            {detailCustomer && (
              <ScrollView
                showsVerticalScrollIndicator={false}
                contentContainerStyle={{ gap: 14 }}
              >
                <View style={styles.detailBox}>
                  <Text style={styles.detailBoxLabel}>Phone</Text>
                  <Text style={styles.detailBoxValue}>
                    {detailCustomer.phone || '—'}
                  </Text>

                  <Text style={[styles.detailBoxLabel, { marginTop: 8 }]}>
                    Email
                  </Text>
                  <Text style={styles.detailBoxValue}>
                    {detailCustomer.email || '—'}
                  </Text>

                  <Text style={[styles.detailBoxLabel, { marginTop: 8 }]}>
                    Address
                  </Text>
                  <Text style={styles.detailBoxValue}>
                    {detailCustomer.address || '—'}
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
                      No payment history recorded for this customer.
                    </Text>
                  ) : (
                    paymentHistory.map((p) => (
                      <View key={p.id} style={styles.historyRow}>
                        <View style={{ flex: 1 }}>
                          <Text style={styles.detailBoxValue}>{p.method}</Text>
                          <Text style={styles.detailBoxLabel}>{p.date}</Text>
                        </View>
                        <Text style={styles.detailBoxValue}>
                          ETB {formatCurrency(p.amount)}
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

      {/* Create / Edit Customer Screen Modal */}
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
                    {editingCustomer ? 'Edit Customer' : 'Create New Customer'}
                  </Text>
                  <Text style={styles.modalSubheading}>
                    {editingCustomer
                      ? 'Update customer contact details below.'
                      : 'Add a new customer to your database. Fill in the details below.'}
                  </Text>

                  <Text style={styles.inputLabel}>Name</Text>
                  <TextInput
                    style={styles.textInput}
                    placeholder="Enter customer name"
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
                    placeholder="customer@example.com"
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
                    placeholder="123 Main St"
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
                    onPress={handleSaveCustomer}
                    disabled={submitting}
                  >
                    {submitting ? (
                      <ActivityIndicator color="#FFFFFF" />
                    ) : (
                      <Text style={styles.saveFooterText}>
                        {editingCustomer ? 'Save Changes' : 'Create Customer'}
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
  customerCard: {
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
  customerName: {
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
