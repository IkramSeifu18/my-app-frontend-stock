import SectionHeader from '@/components/section-header';
import SectionHeading from '@/components/section-heading';
import { apiRequest } from '@/constants/api';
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
import { SafeAreaView } from 'react-native-safe-area-context';

type DebtTab = 'receivable' | 'payable';
type PaymentMethod = 'Cash' | 'Bank Transfer' | 'Telebirr' | 'Check';

type ClientReceivable = {
  id: string;
  salesId: string;
  clientName: string;
  itemsPurchased: string;
  totalOwed: number;
  lastPurchase: string;
  status: string;
};

type SupplierPayable = {
  id: string;
  batchId: string;
  supplierName: string;
  itemBatch: string;
  category: string;
  qty: number;
  costUnit: number;
  totalOwed: number;
  status: string;
};

type PaymentTarget =
  | {
      kind: 'receivable';
      record: ClientReceivable;
      partyName: string;
      totalOwed: number;
    }
  | {
      kind: 'payable';
      record: SupplierPayable;
      partyName: string;
      totalOwed: number;
    }
  | null;

const formatMoney = (val: number): string =>
  (Number.isFinite(val) ? val : 0).toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });

const formatPurchaseDate = (raw: unknown): string => {
  if (!raw) return 'N/A';
  const str = String(raw).trim();
  const parsed = new Date(str);
  if (Number.isNaN(parsed.getTime())) return str;
  if (/^\d{4}-\d{2}-\d{2}$/.test(str)) return str;
  return parsed.toISOString().slice(0, 10);
};

export default function DebtTrackingScreen() {
  const [activeTab, setActiveTab] = useState<DebtTab>('receivable');

  const [receivables, setReceivables] = useState<ClientReceivable[]>([]);
  const [payables, setPayables] = useState<SupplierPayable[]>([]);
  const [totalClientCredit, setTotalClientCredit] = useState<number>(0);
  const [totalSupplierDebt, setTotalSupplierDebt] = useState<number>(0);

  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('All Statuses');
  const [statusMenuOpen, setStatusMenuOpen] = useState(false);

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');

  // Record Payment Modal State
  const [paymentTarget, setPaymentTarget] = useState<PaymentTarget>(null);
  const [amountPaidInput, setAmountPaidInput] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('Cash');
  const [methodMenuOpen, setMethodMenuOpen] = useState(false);
  const [notesInput, setNotesInput] = useState('');
  const [submittingPayment, setSubmittingPayment] = useState(false);

  const fetchCreditData = useCallback(async (isRefresh = false) => {
    try {
      if (isRefresh) {
        setRefreshing(true);
      } else {
        setLoading(true);
      }
      setError('');

      const res = await apiRequest('/credit', 'GET');
      const payload = res?.data ?? res;

      const rawReceivables: any[] = Array.isArray(payload?.client_receivables)
        ? payload.client_receivables
        : [];
      const rawPayables: any[] = Array.isArray(payload?.supplier_payables)
        ? payload.supplier_payables
        : [];

      const mappedReceivables: ClientReceivable[] = rawReceivables.map(
        (item: any, idx: number) => {
          const salesId = String(
            item?.sales_id || item?.id || `rec-${idx + 1}`
          );
          return {
            id: salesId,
            salesId,
            clientName: String(item?.client_name || 'Unknown Client').trim(),
            itemsPurchased: String(
              item?.items_purchased || '0 items (0 transaction)'
            ).trim(),
            totalOwed: Number(item?.total_owed ?? 0) || 0,
            lastPurchase: formatPurchaseDate(item?.last_purchase),
            status: String(item?.status || 'Credit').trim(),
          };
        }
      );

      const mappedPayables: SupplierPayable[] = rawPayables.map(
        (item: any, idx: number) => {
          const batchId = String(item?.batch_id || item?.id || `pay-${idx + 1}`);
          return {
            id: batchId,
            batchId,
            supplierName: String(item?.supplier_name || 'N/A').trim(),
            itemBatch: String(
              item?.item_batch || `Batch ${batchId.slice(0, 8)}`
            ).trim(),
            category: String(item?.category || 'Uncategorized').trim(),
            qty: Number(item?.qty ?? 0) || 0,
            costUnit: Number(item?.cost_unit ?? 0) || 0,
            totalOwed: Number(item?.total_owed ?? 0) || 0,
            status: String(item?.status || 'Credit').trim(),
          };
        }
      );

      setReceivables(mappedReceivables);
      setPayables(mappedPayables);

      const apiClientCredit = Number(payload?.total_client_credit);
      setTotalClientCredit(
        Number.isFinite(apiClientCredit)
          ? apiClientCredit
          : mappedReceivables.reduce((sum, r) => sum + r.totalOwed, 0)
      );

      const apiSupplierDebt = Number(payload?.total_supplier_debt);
      setTotalSupplierDebt(
        Number.isFinite(apiSupplierDebt)
          ? apiSupplierDebt
          : mappedPayables.reduce((sum, p) => sum + p.totalOwed, 0)
      );
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Could not load debt tracking data.'
      );
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    fetchCreditData();
  }, [fetchCreditData]);

  const statusOptions = useMemo(() => {
    const source = activeTab === 'receivable' ? receivables : payables;
    const unique = Array.from(
      new Set(source.map((item) => item.status).filter(Boolean))
    );
    return ['All Statuses', ...unique];
  }, [activeTab, receivables, payables]);

  const filteredReceivables = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return receivables.filter((item) => {
      const matchesStatus =
        statusFilter === 'All Statuses' ||
        item.status.toLowerCase() === statusFilter.toLowerCase();
      if (!matchesStatus) return false;
      if (!q) return true;
      return (
        item.clientName.toLowerCase().includes(q) ||
        item.itemsPurchased.toLowerCase().includes(q) ||
        item.status.toLowerCase().includes(q)
      );
    });
  }, [receivables, searchQuery, statusFilter]);

  const filteredPayables = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return payables.filter((item) => {
      const matchesStatus =
        statusFilter === 'All Statuses' ||
        item.status.toLowerCase() === statusFilter.toLowerCase();
      if (!matchesStatus) return false;
      if (!q) return true;
      return (
        item.supplierName.toLowerCase().includes(q) ||
        item.itemBatch.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q) ||
        item.status.toLowerCase().includes(q)
      );
    });
  }, [payables, searchQuery, statusFilter]);

  const handleSelectTab = (tab: DebtTab) => {
    setActiveTab(tab);
    setStatusFilter('All Statuses');
    setStatusMenuOpen(false);
  };

  const openPaymentModalForReceivable = (item: ClientReceivable) => {
    setPaymentTarget({
      kind: 'receivable',
      record: item,
      partyName: item.clientName,
      totalOwed: item.totalOwed,
    });
    setAmountPaidInput(item.totalOwed > 0 ? String(item.totalOwed) : '');
    setPaymentMethod('Cash');
    setMethodMenuOpen(false);
    setNotesInput('');
  };

  const openPaymentModalForPayable = (item: SupplierPayable) => {
    setPaymentTarget({
      kind: 'payable',
      record: item,
      partyName: item.supplierName,
      totalOwed: item.totalOwed,
    });
    setAmountPaidInput(item.totalOwed > 0 ? String(item.totalOwed) : '');
    setPaymentMethod('Cash');
    setMethodMenuOpen(false);
    setNotesInput('');
  };

  const closePaymentModal = () => {
    if (submittingPayment) return;
    Keyboard.dismiss();
    setPaymentTarget(null);
    setMethodMenuOpen(false);
  };

  const handleRecordPayment = async () => {
    if (!paymentTarget) return;
    Keyboard.dismiss();

    const paidVal = Number(amountPaidInput.trim());
    if (amountPaidInput.trim() === '' || Number.isNaN(paidVal) || paidVal <= 0) {
      Alert.alert(
        'Invalid Amount',
        'Please enter a valid payment amount greater than 0.'
      );
      return;
    }

    if (paidVal > paymentTarget.totalOwed) {
      Alert.alert(
        'Amount Exceeds Balance',
        `Amount paid cannot exceed total owed (ETB ${formatMoney(paymentTarget.totalOwed)}).`
      );
      return;
    }

    try {
      setSubmittingPayment(true);

      if (paymentTarget.kind === 'payable') {
        const body: Record<string, any> = {
          batch_id: paymentTarget.record.batchId,
          amount_paid: paidVal,
          payment_method: paymentMethod.toLowerCase(),
        };
        if (notesInput.trim()) {
          body.notes = notesInput.trim();
        }

        await apiRequest('/stock/payment', 'POST', body);
        await fetchCreditData(false);
      } else {
        const remaining = Math.max(0, paymentTarget.totalOwed - paidVal);
        const targetId = paymentTarget.record.salesId;
        setReceivables((prev) =>
          prev.map((r) =>
            r.salesId === targetId
              ? {
                  ...r,
                  totalOwed: remaining,
                  status: remaining === 0 ? 'Paid' : r.status,
                }
              : r
          )
        );
        setTotalClientCredit((prev) => Math.max(0, prev - paidVal));
      }

      const party = paymentTarget.partyName;
      setPaymentTarget(null);
      setMethodMenuOpen(false);

      Alert.alert(
        'Payment Recorded',
        `Recorded ETB ${formatMoney(paidVal)} via ${paymentMethod} for ${party}.`
      );
    } catch (err) {
      Alert.alert(
        'Payment Failed',
        err instanceof Error ? err.message : 'Could not record payment.'
      );
    } finally {
      setSubmittingPayment(false);
    }
  };

  const getStatusBadgeStyle = (status: string) => {
    const normalized = status.trim().toLowerCase();
    if (normalized === 'approved' || normalized === 'paid') {
      return { bg: '#DCFCE7', border: '#86EFAC', text: '#15803D' };
    }
    return { bg: '#F1F5F9', border: '#CBD5E1', text: '#334155' };
  };

  return (
    <SafeAreaView style={styles.container}>
      <SectionHeader title="Inventory Pro" />

      <SectionHeading
        title="Debt Tracking"
        subtitle="Manage credits, customer balances, and vendor payables."
      />

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.scrollContent}
        keyboardShouldPersistTaps="handled"
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => fetchCreditData(true)}
            tintColor="#2563EB"
          />
        }
      >
        {/* Receivable & Payable Summary Cards */}
        <View style={styles.summaryRow}>
          <Pressable
            style={[
              styles.summaryCard,
              activeTab === 'receivable'
                ? styles.summaryCardActive
                : styles.summaryCardInactive,
            ]}
            onPress={() => handleSelectTab('receivable')}
          >
            <View style={styles.summaryLabelRow}>
              <Ionicons
                name="cube-outline"
                size={15}
                color={activeTab === 'receivable' ? '#FFFFFF' : '#0F172A'}
              />
              <Text
                style={[
                  styles.summaryLabel,
                  activeTab === 'receivable'
                    ? styles.summaryTextLight
                    : styles.summaryTextDark,
                ]}
              >
                Receivable
              </Text>
            </View>
            <Text
              style={[
                styles.summaryAmount,
                activeTab === 'receivable'
                  ? styles.summaryTextLight
                  : styles.summaryTextDark,
              ]}
            >
              ETB {formatMoney(totalClientCredit)}
            </Text>
          </Pressable>

          <Pressable
            style={[
              styles.summaryCard,
              activeTab === 'payable'
                ? styles.summaryCardActive
                : styles.summaryCardInactive,
            ]}
            onPress={() => handleSelectTab('payable')}
          >
            <View style={styles.summaryLabelRow}>
              <Ionicons
                name="cube-outline"
                size={15}
                color={activeTab === 'payable' ? '#FFFFFF' : '#0F172A'}
              />
              <Text
                style={[
                  styles.summaryLabel,
                  activeTab === 'payable'
                    ? styles.summaryTextLight
                    : styles.summaryTextDark,
                ]}
              >
                Payable
              </Text>
            </View>
            <Text
              style={[
                styles.summaryAmount,
                activeTab === 'payable'
                  ? styles.summaryTextLight
                  : styles.summaryTextDark,
              ]}
            >
              ETB {formatMoney(totalSupplierDebt)}
            </Text>
          </Pressable>
        </View>

        {/* Section Header + Search + Status Filter */}
        <View style={styles.listHeaderSection}>
          <Text style={styles.listSectionTitle}>
            {activeTab === 'receivable'
              ? `Client Receivables (${filteredReceivables.length})`
              : `Supplier Payables (${filteredPayables.length})`}
          </Text>

          <View style={styles.filterRow}>
            <View style={styles.searchBox}>
              <Ionicons name="search" size={16} color="#0F172A" />
              <TextInput
                style={styles.searchInput}
                placeholder="Search..."
                placeholderTextColor="#94A3B8"
                value={searchQuery}
                onChangeText={setSearchQuery}
              />
            </View>

            <Pressable
              style={styles.statusFilterBox}
              onPress={() => setStatusMenuOpen((prev) => !prev)}
            >
              <Text style={styles.statusFilterText} numberOfLines={1}>
                {statusFilter}
              </Text>
              <Ionicons
                name={statusMenuOpen ? 'chevron-up' : 'chevron-down'}
                size={14}
                color="#334155"
              />
            </Pressable>
          </View>

          {statusMenuOpen && (
            <View style={styles.statusMenu}>
              {statusOptions.map((opt) => (
                <Pressable
                  key={opt}
                  style={[
                    styles.statusMenuItem,
                    statusFilter === opt && styles.statusMenuItemActive,
                  ]}
                  onPress={() => {
                    setStatusFilter(opt);
                    setStatusMenuOpen(false);
                  }}
                >
                  <Text
                    style={[
                      styles.statusMenuItemText,
                      statusFilter === opt && {
                        color: '#2563EB',
                        fontWeight: '700',
                      },
                    ]}
                  >
                    {opt}
                  </Text>
                </Pressable>
              ))}
            </View>
          )}
        </View>

        {/* Cards List */}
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
                onPress={() => fetchCreditData()}
              >
                <Text style={styles.retryBtnText}>Retry</Text>
              </Pressable>
            </View>
          ) : activeTab === 'receivable' ? (
            filteredReceivables.length === 0 ? (
              <Text style={styles.emptyText}>No client receivables found.</Text>
            ) : (
              filteredReceivables.map((item) => {
                const badgeStyle = getStatusBadgeStyle(item.status);
                return (
                  <View key={item.id} style={styles.debtCard}>
                    <View style={styles.cardTopRow}>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.partyName}>{item.clientName}</Text>
                        <Text style={styles.subCaption}>
                          {item.itemsPurchased}
                        </Text>
                      </View>
                      <View style={{ alignItems: 'flex-end' }}>
                        <Text style={styles.totalOwedCaption}>Total Owed</Text>
                        <Text style={styles.owedAmount}>
                          ETB {formatMoney(item.totalOwed)}
                        </Text>
                      </View>
                    </View>

                    <View style={styles.cardDivider} />

                    <View style={{ gap: 2 }}>
                      <Text style={styles.lastPurchaseLabel}>
                        Last Purchase
                      </Text>
                      <Text style={styles.lastPurchaseValue}>
                        {item.lastPurchase}
                      </Text>
                    </View>

                    <View style={styles.cardBottomRow}>
                      <View
                        style={[
                          styles.statusPill,
                          {
                            backgroundColor: badgeStyle.bg,
                            borderColor: badgeStyle.border,
                          },
                        ]}
                      >
                        <Text
                          style={[
                            styles.statusPillText,
                            { color: badgeStyle.text },
                          ]}
                        >
                          {item.status}
                        </Text>
                      </View>

                      <Pressable
                        style={styles.payReceivableBtn}
                        onPress={() => openPaymentModalForReceivable(item)}
                      >
                        <Text style={styles.payBtnText}>Pay</Text>
                      </Pressable>
                    </View>
                  </View>
                );
              })
            )
          ) : filteredPayables.length === 0 ? (
            <Text style={styles.emptyText}>No supplier payables found.</Text>
          ) : (
            filteredPayables.map((item) => {
              const badgeStyle = getStatusBadgeStyle(item.status);
              return (
                <View key={item.id} style={styles.debtCard}>
                  <View style={styles.cardTopRow}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.partyName}>{item.supplierName}</Text>
                      <Text style={styles.subCaption}>{item.itemBatch}</Text>
                    </View>
                    <View style={{ alignItems: 'flex-end' }}>
                      <Text style={styles.totalOwedCaption}>Total Owed</Text>
                      <Text style={styles.owedAmount}>
                        ETB {formatMoney(item.totalOwed)}
                      </Text>
                    </View>
                  </View>

                  <View style={styles.metaGridRow}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.metaGridLabel}>Category</Text>
                      <Text style={styles.metaGridValue}>{item.category}</Text>
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.metaGridLabel}>Quantity</Text>
                      <Text style={styles.metaGridValue}>{item.qty}</Text>
                    </View>
                  </View>

                  <View style={styles.cardBottomRow}>
                    <View>
                      <Text style={styles.metaGridLabel}>Cost/Unit</Text>
                      <Text style={styles.metaGridValue}>
                        ETB {formatMoney(item.costUnit)}
                      </Text>
                    </View>

                    <View style={styles.payableRightActions}>
                      <View
                        style={[
                          styles.statusPill,
                          {
                            backgroundColor: badgeStyle.bg,
                            borderColor: badgeStyle.border,
                          },
                        ]}
                      >
                        <Text
                          style={[
                            styles.statusPillText,
                            { color: badgeStyle.text },
                          ]}
                        >
                          {item.status}
                        </Text>
                      </View>

                      <Pressable
                        style={styles.payPayableBtn}
                        onPress={() => openPaymentModalForPayable(item)}
                      >
                        <Text style={styles.payBtnText}>Pay</Text>
                      </Pressable>
                    </View>
                  </View>
                </View>
              );
            })
          )}
        </View>
      </ScrollView>

      {/* Record Payment Screen Modal */}
      <Modal
        visible={paymentTarget !== null}
        animationType="slide"
        onRequestClose={closePaymentModal}
      >
        <SafeAreaView style={styles.payScreenContainer}>
          <KeyboardAvoidingView
            style={{ flex: 1 }}
            behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          >
            <TouchableWithoutFeedback onPress={Keyboard.dismiss}>
              <View style={{ flex: 1 }}>
                <View style={styles.payTopBar}>
                  <Pressable
                    onPress={closePaymentModal}
                    style={styles.backBtn}
                    disabled={submittingPayment}
                  >
                    <Ionicons name="arrow-back" size={22} color="#0F172A" />
                  </Pressable>
                  <Text style={styles.payBrandTitle}>Inventory Pro</Text>
                </View>

                <ScrollView
                  contentContainerStyle={styles.payScrollBody}
                  keyboardShouldPersistTaps="handled"
                  showsVerticalScrollIndicator={false}
                >
                  <Text style={styles.payHeading}>Record Payment</Text>
                  <Text style={styles.paySubheading}>
                    Record payment for {paymentTarget?.partyName || ''} (ETB{' '}
                    {formatMoney(paymentTarget?.totalOwed ?? 0)})
                  </Text>

                  <Text style={styles.inputLabel}>Amount Paid</Text>
                  <TextInput
                    style={styles.amountInput}
                    placeholder="0.00"
                    placeholderTextColor="#94A3B8"
                    keyboardType="decimal-pad"
                    value={amountPaidInput}
                    onChangeText={setAmountPaidInput}
                    editable={!submittingPayment}
                  />
                  <Text style={styles.owedHelperText}>
                    Total owed: ETB {formatMoney(paymentTarget?.totalOwed ?? 0)}
                  </Text>

                  <Text style={[styles.inputLabel, { marginTop: 16 }]}>
                    Payment Method
                  </Text>
                  <Pressable
                    style={styles.methodSelectBox}
                    onPress={() => setMethodMenuOpen((prev) => !prev)}
                    disabled={submittingPayment}
                  >
                    <Text style={styles.methodSelectText}>{paymentMethod}</Text>
                    <Ionicons
                      name={methodMenuOpen ? 'chevron-up' : 'chevron-down'}
                      size={16}
                      color="#475569"
                    />
                  </Pressable>

                  {methodMenuOpen && (
                    <View style={styles.methodDropdownList}>
                      {(
                        [
                          'Cash',
                          'Bank Transfer',
                          'Telebirr',
                          'Check',
                        ] as PaymentMethod[]
                      ).map((m) => (
                        <Pressable
                          key={m}
                          style={[
                            styles.methodOption,
                            paymentMethod === m && styles.methodOptionActive,
                          ]}
                          onPress={() => {
                            setPaymentMethod(m);
                            setMethodMenuOpen(false);
                          }}
                        >
                          <Text style={styles.methodOptionText}>{m}</Text>
                        </Pressable>
                      ))}
                    </View>
                  )}

                  <Text style={[styles.inputLabel, { marginTop: 16 }]}>
                    NOTES (OPTIONAL)
                  </Text>
                  <TextInput
                    style={styles.notesTextArea}
                    placeholder="Add any additional notes about this payment"
                    placeholderTextColor="#94A3B8"
                    multiline
                    numberOfLines={4}
                    textAlignVertical="top"
                    value={notesInput}
                    onChangeText={setNotesInput}
                    editable={!submittingPayment}
                  />
                </ScrollView>

                <View style={styles.payFooterRow}>
                  <Pressable
                    style={styles.payCancelBtn}
                    onPress={closePaymentModal}
                    disabled={submittingPayment}
                  >
                    <Text style={styles.payCancelText}>Cancel</Text>
                  </Pressable>

                  <Pressable
                    style={[
                      styles.paySubmitBtn,
                      submittingPayment && { opacity: 0.65 },
                    ]}
                    onPress={handleRecordPayment}
                    disabled={submittingPayment}
                  >
                    {submittingPayment ? (
                      <ActivityIndicator color="#FFFFFF" />
                    ) : (
                      <Text style={styles.paySubmitText}>Record Payment</Text>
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
  scrollContent: {
    paddingBottom: 120,
  },
  summaryRow: {
    flexDirection: 'row',
    paddingHorizontal: 20,
    marginTop: 6,
    gap: 12,
  },
  summaryCard: {
    flex: 1,
    borderRadius: 12,
    padding: 14,
    borderWidth: 1,
  },
  summaryCardActive: {
    backgroundColor: '#2563EB',
    borderColor: '#2563EB',
  },
  summaryCardInactive: {
    backgroundColor: '#FFFFFF',
    borderColor: '#E2E8F0',
  },
  summaryLabelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  summaryLabel: {
    fontSize: 13,
    fontWeight: '600',
  },
  summaryAmount: {
    fontSize: 16,
    fontWeight: '800',
    marginTop: 6,
  },
  summaryTextLight: {
    color: '#FFFFFF',
  },
  summaryTextDark: {
    color: '#0F172A',
  },
  listHeaderSection: {
    paddingHorizontal: 20,
    marginTop: 16,
  },
  listSectionTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: '#0F172A',
    marginBottom: 10,
  },
  filterRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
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
  statusFilterBox: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 10,
    paddingHorizontal: 10,
    height: 40,
    minWidth: 112,
    gap: 4,
  },
  statusFilterText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#0F172A',
  },
  statusMenu: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 10,
    marginTop: 6,
    padding: 4,
  },
  statusMenuItem: {
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 8,
  },
  statusMenuItemActive: {
    backgroundColor: '#EFF6FF',
  },
  statusMenuItemText: {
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
  debtCard: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 14,
    padding: 14,
    gap: 10,
  },
  cardTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: 10,
  },
  partyName: {
    fontSize: 15,
    fontWeight: '700',
    color: '#0F172A',
  },
  subCaption: {
    fontSize: 12,
    color: '#64748B',
    marginTop: 2,
  },
  totalOwedCaption: {
    fontSize: 11,
    color: '#64748B',
  },
  owedAmount: {
    fontSize: 15,
    fontWeight: '800',
    color: '#0F172A',
    marginTop: 2,
  },
  cardDivider: {
    height: 1,
    backgroundColor: '#F1F5F9',
  },
  lastPurchaseLabel: {
    fontSize: 11,
    color: '#64748B',
  },
  lastPurchaseValue: {
    fontSize: 13,
    fontWeight: '600',
    color: '#0F172A',
    marginTop: 2,
  },
  metaGridRow: {
    flexDirection: 'row',
    gap: 12,
    marginTop: 2,
  },
  metaGridLabel: {
    fontSize: 11,
    color: '#64748B',
  },
  metaGridValue: {
    fontSize: 13,
    fontWeight: '600',
    color: '#0F172A',
    marginTop: 2,
  },
  cardBottomRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 2,
  },
  payableRightActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  statusPill: {
    paddingHorizontal: 12,
    paddingVertical: 4,
    borderRadius: 999,
    borderWidth: 1,
  },
  statusPillText: {
    fontSize: 11,
    fontWeight: '600',
  },
  payReceivableBtn: {
    backgroundColor: '#EF4444',
    paddingHorizontal: 18,
    paddingVertical: 6,
    borderRadius: 8,
  },
  payPayableBtn: {
    backgroundColor: '#2563EB',
    paddingHorizontal: 18,
    paddingVertical: 6,
    borderRadius: 8,
  },
  payBtnText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '700',
  },
  payScreenContainer: {
    flex: 1,
    backgroundColor: '#FFFFFF',
  },
  payTopBar: {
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
  payBrandTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: '#0F172A',
  },
  payScrollBody: {
    padding: 20,
  },
  payHeading: {
    fontSize: 20,
    fontWeight: '800',
    color: '#0F172A',
  },
  paySubheading: {
    fontSize: 13,
    color: '#475569',
    marginTop: 4,
    marginBottom: 20,
  },
  inputLabel: {
    fontSize: 13,
    fontWeight: '700',
    color: '#0F172A',
    marginBottom: 6,
  },
  amountInput: {
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 10,
    paddingHorizontal: 14,
    height: 44,
    fontSize: 14,
    color: '#0F172A',
    backgroundColor: '#FFFFFF',
  },
  owedHelperText: {
    fontSize: 12,
    color: '#64748B',
    marginTop: 6,
  },
  methodSelectBox: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 10,
    paddingHorizontal: 14,
    height: 42,
    width: 150,
    backgroundColor: '#FFFFFF',
  },
  methodSelectText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#0F172A',
  },
  methodDropdownList: {
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 10,
    marginTop: 6,
    width: 180,
    backgroundColor: '#F8FAFC',
    padding: 4,
  },
  methodOption: {
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 8,
  },
  methodOptionActive: {
    backgroundColor: '#EFF6FF',
  },
  methodOptionText: {
    fontSize: 13,
    color: '#0F172A',
  },
  notesTextArea: {
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 10,
    padding: 12,
    minHeight: 96,
    fontSize: 13,
    color: '#0F172A',
    backgroundColor: '#FFFFFF',
  },
  payFooterRow: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    paddingHorizontal: 20,
    paddingVertical: 14,
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
    gap: 12,
  },
  payCancelBtn: {
    paddingHorizontal: 18,
    height: 42,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#FFFFFF',
  },
  payCancelText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#334155',
  },
  paySubmitBtn: {
    paddingHorizontal: 20,
    height: 42,
    borderRadius: 10,
    backgroundColor: '#2563EB',
    alignItems: 'center',
    justifyContent: 'center',
  },
  paySubmitText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#FFFFFF',
  },
});