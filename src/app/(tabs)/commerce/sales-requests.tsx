import EthiopianDatePicker, {
  getCurrentEthiopianDate,
} from '@/components/ethiopian-date-picker';
import FloatingCreateButton from '@/components/floating-create-button';
import SectionHeader from '@/components/section-header';
import SectionHeading from '@/components/section-heading';
import { apiRequest } from '@/constants/api';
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

type ReservationStatusFilter =
  | 'All'
  | 'Pending'
  | 'Draft'
  | 'Executed'
  | 'Rejected';
type ReservationStatus = 'Pending' | 'Draft' | 'Executed' | 'Rejected';
type PaymentState = 'PAID' | 'CREDIT' | 'PARTIAL';

type ReservationLineItem = {
  id: string;
  name: string;
  quantity: number;
  unitPrice: number;
  subtotal: number;
};

type ReservationRecord = {
  id: string;
  shortId: string;
  customerName: string;
  dateFormatted: string;
  detailDateFormatted: string;
  ethiopianDateDisplay: string;
  status: ReservationStatus;
  isDraft: boolean;
  paymentState: PaymentState;
  totalAmount: number;
  paidAmount: number;
  balanceDue: number;
  currency: string;
  notes: string;
  lines: ReservationLineItem[];
  raw: any;
};

type LocationOption = {
  id: string;
  name: string;
};

type CustomerOption = {
  id: string;
  name: string;
};

type VariantOption = {
  id: string;
  name: string;
  sku?: string;
  uomId?: string;
  defaultPrice?: number;
};

type CreateDropdownField = 'location' | 'customer' | 'variant' | null;

const ETHIOPIAN_AMHARIC_MONTHS = [
  'መስከረም',
  'ጥቅምት',
  'ኅዳር',
  'ታኅሣሥ',
  'ጥር',
  'የካቲት',
  'መጋቢት',
  'ሚያዝያ',
  'ግንቦት',
  'ሰኔ',
  'ሐምሌ',
  'ነሐሴ',
  'ጳጉሜ',
];

const formatEthiopianForDetail = (rawEth?: string): string => {
  if (!rawEth) return '';
  const str = String(rawEth).trim();
  if (str.includes('|')) {
    return str.split('|')[1]?.trim() || str.split('|')[0].trim();
  }
  const match = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(str);
  if (match) {
    const y = Number(match[1]);
    const m = Number(match[2]);
    const d = Number(match[3]);
    const monthName = ETHIOPIAN_AMHARIC_MONTHS[m - 1];
    if (monthName) {
      return `${monthName} ${d}፣ ${y}`;
    }
  }
  return str;
};

const formatCardDate = (rawDate: any): string => {
  if (!rawDate) return 'N/A';
  const d = new Date(rawDate);
  if (Number.isNaN(d.getTime())) return String(rawDate);
  return d.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
};

const formatDetailDateTime = (rawDate: any): string => {
  if (!rawDate) return 'N/A';
  const d = new Date(rawDate);
  if (Number.isNaN(d.getTime())) return String(rawDate);
  const datePart = d.toLocaleDateString('en-US', {
    month: '2-digit',
    day: '2-digit',
    year: 'numeric',
  });
  const timePart = d.toLocaleTimeString('en-US', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: true,
  });
  return `${datePart}, ${timePart}`;
};

const normalizeReservationStatus = (raw?: unknown): ReservationStatus => {
  const s = String(raw || '')
    .trim()
    .toLowerCase();
  if (s === 'executed' || s === 'completed' || s === 'approved') {
    return 'Executed';
  }
  if (s === 'rejected' || s === 'cancelled') {
    return 'Rejected';
  }
  if (s === 'draft') {
    return 'Draft';
  }
  return 'Pending';
};

const normalizePaymentState = (raw?: unknown): PaymentState => {
  const s = String(raw || '')
    .trim()
    .toUpperCase();
  if (s === 'CREDIT' || s === 'UNPAID') return 'CREDIT';
  if (s === 'PARTIAL' || s === 'PARTIALLY_PAID') return 'PARTIAL';
  return 'PAID';
};

const mapReservationObject = (
  item: any,
  idx: number,
  variantMap: Map<string, string>
): ReservationRecord => {
  const id = String(
    item?.reservation_id || item?.sale_id || item?.id || `res-${idx + 1}`
  );
  const shortId = id.length > 10 ? `${id.slice(0, 8)}...` : id;

  const rawLines: any[] = Array.isArray(item?.Lines)
    ? item.Lines
    : Array.isArray(item?.lines)
      ? item.lines
      : Array.isArray(item?.items)
        ? item.items
        : [];

  const mappedLines: ReservationLineItem[] = rawLines.map(
    (line: any, lIdx: number) => {
      const vId = String(line?.variant_id || '');
      const qty = Number(line?.quantity ?? line?.qty ?? 0);
      const price = Number(line?.unit_price ?? line?.price ?? 0);
      const lineName =
        String(
          line?.item_name ||
            line?.product_name ||
            line?.variant_name ||
            line?.name ||
            ''
        ).trim() ||
        variantMap.get(vId) ||
        `Item ${lIdx + 1}`;

      return {
        id: String(line?.sale_line_id || line?.id || `${id}-line-${lIdx}`),
        name: lineName,
        quantity: qty,
        unitPrice: price,
        subtotal: Number(line?.total ?? line?.subtotal ?? qty * price),
      };
    }
  );

  const computedTotal = mappedLines.reduce((sum, l) => sum + l.subtotal, 0);
  const totalAmount = Number(
    item?.total_amount ?? item?.total ?? item?.amount ?? computedTotal
  );
  const paymentState = normalizePaymentState(
    item?.payment_state ?? item?.payment_status
  );
  const paidAmount =
    item?.amount_paid != null
      ? Number(item.amount_paid)
      : item?.paid_amount != null
        ? Number(item.paid_amount)
        : 0;
  const balanceDue =
    item?.balance_due != null
      ? Number(item.balance_due)
      : Math.max(0, totalAmount - paidAmount);

  const status = normalizeReservationStatus(item?.status);
  const isDraft = Boolean(item?.is_draft) || status === 'Draft';

  const customerName = String(
    item?.client_name ||
      item?.customer?.name ||
      item?.customer_name ||
      'Walk-in Customer'
  ).trim();

  const rawDate = item?.sale_date || item?.created_at || item?.date;
  const ethRaw = String(item?.ethiopian_date || '').trim();
  const ethDisplay = ethRaw ? ethRaw.split('|')[0].trim() : '';

  return {
    id,
    shortId,
    customerName,
    dateFormatted: formatCardDate(rawDate),
    detailDateFormatted: formatDetailDateTime(rawDate),
    ethiopianDateDisplay: ethDisplay,
    status,
    isDraft,
    paymentState,
    totalAmount: Number.isFinite(totalAmount) ? totalAmount : 0,
    paidAmount: Number.isFinite(paidAmount) ? paidAmount : 0,
    balanceDue: Number.isFinite(balanceDue) ? balanceDue : 0,
    currency: String(item?.currency || 'ETB'),
    notes: String(item?.notes || '').trim(),
    lines: mappedLines,
    raw: item,
  };
};

export default function SalesRequestsScreen() {
  const { openCreate } = useLocalSearchParams<{ openCreate?: string }>();
  const handledOpenCreateRef = useRef(false);

  const [reservations, setReservations] = useState<ReservationRecord[]>([]);
  const [locations, setLocations] = useState<LocationOption[]>([]);
  const [customers, setCustomers] = useState<CustomerOption[]>([]);
  const [variants, setVariants] = useState<VariantOption[]>([]);
  const [variantNameMap, setVariantNameMap] =
  useState<Map<string, string>>(() => new Map());
  const [statusFilter, setStatusFilter] =
    useState<ReservationStatusFilter>('All');
  const [filterDropdownOpen, setFilterDropdownOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');

  // Reservation Detail Modal
  const [selectedReservation, setSelectedReservation] =
    useState<ReservationRecord | null>(null);
  const [loadingDetail, setLoadingDetail] = useState(false);

  // Create Reservation Modal (POST /workflow/sales/reserve & POST /workflow/sales/draft)
  const [createVisible, setCreateVisible] = useState(false);
  const [locationId, setLocationId] = useState('');
  const [customerId, setCustomerId] = useState('');
  const [draftIdInput, setDraftIdInput] = useState('');
  const [variantId, setVariantId] = useState('');
  const [quantityInput, setQuantityInput] = useState('10');
  const [unitPriceInput, setUnitPriceInput] = useState('50');
  const [paymentState, setPaymentState] = useState<PaymentState>('PAID');
  const [notesInput, setNotesInput] = useState('');
  const [ethiopianDate, setEthiopianDate] = useState(() =>
    getCurrentEthiopianDate()
  );
  const [activeDropdown, setActiveDropdown] =
    useState<CreateDropdownField>(null);
  const [submitting, setSubmitting] = useState(false);

  const fetchReservationsAndOptions = useCallback(async (isRefresh = false) => {
    try {
      if (isRefresh) {
        setRefreshing(true);
      } else {
        setLoading(true);
      }
      setError('');

      const [salesRes, variantsRes, locationsRes, customersRes] =
        await Promise.allSettled([
          apiRequest('/sales/list/all', 'GET'),
          apiRequest('/items/variants', 'GET'),
          apiRequest('/storage-points', 'GET'),
          apiRequest('/customers', 'GET'),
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
            const sku = v.sku ? String(v.sku) : undefined;
            const uomId = v?.uom_id || v?.uom?.id || undefined;
            const defaultPrice =
              v.price != null ? Number(v.price) : undefined;
            vMap.set(id, name);
            nextVariants.push({
              id,
              name,
              sku,
              uomId: uomId ? String(uomId) : undefined,
              defaultPrice,
            });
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
              name: String(l.name || 'Location'),
            });
          }
        });
      }
      setLocations(nextLocations);

      const nextCustomers: CustomerOption[] = [];
      if (customersRes.status === 'fulfilled') {
        const custPayload = customersRes.value?.data;
        const custList = Array.isArray(custPayload?.customers)
          ? custPayload.customers
          : Array.isArray(custPayload?.data)
            ? custPayload.data
            : Array.isArray(custPayload)
              ? custPayload
              : [];
        custList.forEach((c: any) => {
          if (c?.id) {
            nextCustomers.push({
              id: String(c.id),
              name: String(c.name || c.full_name || 'Customer'),
            });
          }
        });
      }
      setCustomers(nextCustomers);

      if (salesRes.status !== 'fulfilled') {
        throw (
          salesRes.reason || new Error('Could not load sales reservations.')
        );
      }

      const payload = salesRes.value;
      const rawList: any[] = Array.isArray(payload?.data?.sales)
        ? payload.data.sales
        : Array.isArray(payload?.sales)
          ? payload.sales
          : Array.isArray(payload?.data)
            ? payload.data
            : Array.isArray(payload)
              ? payload
              : [];

      setReservations(
        rawList.map((item, idx) => mapReservationObject(item, idx, vMap))
      );
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Could not load sales reservations.'
      );
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    fetchReservationsAndOptions();
  }, [fetchReservationsAndOptions]);

  const filteredReservations = useMemo(() => {
    if (statusFilter === 'All') return reservations;
    return reservations.filter((r) => {
      if (statusFilter === 'Draft') return r.isDraft || r.status === 'Draft';
      return r.status === statusFilter;
    });
  }, [reservations, statusFilter]);

  const handleOpenDetail = async (item: ReservationRecord) => {
    setSelectedReservation(item);
    try {
      setLoadingDetail(true);
      const res = await apiRequest(
        `/sales/${encodeURIComponent(item.id)}`,
        'GET'
      );
      const detailObj = res?.data?.sale || res?.data || res;
      if (detailObj && typeof detailObj === 'object') {
        setSelectedReservation(
          mapReservationObject(detailObj, 0, variantNameMap)
        );
      }
    } catch {
      // Keep list record fallback
    } finally {
      setLoadingDetail(false);
    }
  };

  const openCreateModal = useCallback(
    (prefillDraftId = '') => {
      setLocationId(locations[0]?.id || '');
      setCustomerId('');
      setDraftIdInput(prefillDraftId);
      setVariantId('');
      setQuantityInput('10');
      setUnitPriceInput('50');
      setPaymentState('PAID');
      setNotesInput('');
      setEthiopianDate(getCurrentEthiopianDate());
      setActiveDropdown(null);
      setCreateVisible(true);
    },
    [locations]
  );

  useEffect(() => {
    if (openCreate === '1' && !handledOpenCreateRef.current) {
      handledOpenCreateRef.current = true;
      openCreateModal('');
    } else if (openCreate !== '1') {
      handledOpenCreateRef.current = false;
    }
  }, [openCreate, openCreateModal]);

  const closeCreateModal = () => {
    if (submitting) return;
    Keyboard.dismiss();
    setCreateVisible(false);
    setActiveDropdown(null);
  };

  const submitWorkflowRequest = async (
    endpoint: '/workflow/sales/reserve' | '/workflow/sales/draft'
  ) => {
    Keyboard.dismiss();

    if (!locationId) {
      Alert.alert('Location Required', 'Please select a location.');
      return;
    }
    if (!variantId) {
      Alert.alert('Variant Required', 'Please select a variant to sell.');
      return;
    }

    const qty = Number(quantityInput.trim());
    if (quantityInput.trim() === '' || !Number.isInteger(qty) || qty < 1) {
      Alert.alert(
        'Invalid Quantity',
        'Please enter a positive whole number for quantity.'
      );
      return;
    }

    const price = Number(unitPriceInput.trim());
    if (unitPriceInput.trim() === '' || Number.isNaN(price) || price < 0) {
      Alert.alert('Invalid Unit Price', 'Please enter a valid unit price.');
      return;
    }

    const chosenVariant = variants.find((v) => v.id === variantId);
    const lineItem: Record<string, any> = {
      variant_id: variantId,
      quantity: qty,
      unit_price: price,
    };
    if (chosenVariant?.uomId) {
      lineItem.uom_id = chosenVariant.uomId;
    }

    const body: Record<string, any> = {
      location_id: locationId,
      lines: [lineItem],
      payment_state: paymentState,
    };

    if (customerId) {
      body.customer_id = customerId;
    }
    if (endpoint === '/workflow/sales/reserve' && draftIdInput.trim()) {
      body.draft_id = draftIdInput.trim();
    }
    if (ethiopianDate.trim()) {
      body.ethiopian_date = ethiopianDate.trim();
    }
    if (notesInput.trim()) {
      body.notes = notesInput.trim();
    }

    try {
      setSubmitting(true);
      await apiRequest(endpoint, 'POST', body);
      setCreateVisible(false);
      setActiveDropdown(null);
      await fetchReservationsAndOptions(false);
      Alert.alert(
        endpoint === '/workflow/sales/reserve'
          ? 'Stock Reserved'
          : 'Draft Saved',
        endpoint === '/workflow/sales/reserve'
          ? 'Pending sale created and stock reserved.'
          : 'Draft sale saved without reserving stock.'
      );
    } catch (err) {
      Alert.alert(
        'Request Failed',
        err instanceof Error ? err.message : 'Could not submit request.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const getStatusBadgeColors = (status: ReservationStatus) => {
    if (status === 'Executed') {
      return { bg: '#DCFCE7', border: '#86EFAC', text: '#15803D' };
    }
    if (status === 'Rejected') {
      return { bg: '#FEE2E2', border: '#FCA5A5', text: '#DC2626' };
    }
    return { bg: '#FEF9C3', border: '#FDE047', text: '#A16207' };
  };

  return (
    <SafeAreaView style={styles.container}>
      <SectionHeader title="Inventory Pro" />

      <SectionHeading
        title="Sales reservations"
        subtitle="Review drafts, and approve or reject pending sale reservations."
      />

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.scrollContent}
        keyboardShouldPersistTaps="handled"
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => fetchReservationsAndOptions(true)}
            tintColor="#2563EB"
          />
        }
      >
        {/* Filter Dropdown */}
        <View style={styles.filterSection}>
          <Pressable
            style={styles.filterBox}
            onPress={() => setFilterDropdownOpen((prev) => !prev)}
          >
            <Text style={styles.filterText}>{statusFilter}</Text>
            <Ionicons
              name={filterDropdownOpen ? 'chevron-up' : 'chevron-down'}
              size={16}
              color="#334155"
            />
          </Pressable>

          {filterDropdownOpen && (
            <View style={styles.filterMenu}>
              {(
                [
                  'All',
                  'Pending',
                  'Draft',
                  'Executed',
                  'Rejected',
                ] as ReservationStatusFilter[]
              ).map((option) => (
                <Pressable
                  key={option}
                  style={[
                    styles.filterMenuItem,
                    statusFilter === option && styles.filterMenuItemActive,
                  ]}
                  onPress={() => {
                    setStatusFilter(option);
                    setFilterDropdownOpen(false);
                  }}
                >
                  <Text
                    style={[
                      styles.filterMenuItemText,
                      statusFilter === option && {
                        color: '#2563EB',
                        fontWeight: '700',
                      },
                    ]}
                  >
                    {option}
                  </Text>
                </Pressable>
              ))}
            </View>
          )}
        </View>

        {/* Reservations List */}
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
                onPress={() => fetchReservationsAndOptions()}
              >
                <Text style={styles.retryBtnText}>Retry</Text>
              </Pressable>
            </View>
          ) : filteredReservations.length === 0 ? (
            <Text style={styles.emptyText}>No sales reservations found.</Text>
          ) : (
            filteredReservations.map((item) => {
              const statusColors = getStatusBadgeColors(item.status);
              const showEditAndDelete = item.status === 'Pending' || item.isDraft;

              return (
                <View key={item.id} style={styles.card}>
                  <View style={styles.cardTopRow}>
                    <View>
                      <Text style={styles.shortIdText}>{item.shortId}</Text>
                      <Text style={styles.clientName}>{item.customerName}</Text>
                    </View>
                    <Text style={styles.cardDateText}>{item.dateFormatted}</Text>
                  </View>

                  <View style={styles.badgesRow}>
                    <View
                      style={[
                        styles.badge,
                        {
                          backgroundColor: statusColors.bg,
                          borderColor: statusColors.border,
                        },
                      ]}
                    >
                      <Text
                        style={[
                          styles.badgeText,
                          { color: statusColors.text },
                        ]}
                      >
                        {item.status}
                      </Text>
                    </View>

                    {item.isDraft && item.status !== 'Draft' && (
                      <View style={styles.draftBadge}>
                        <Text style={styles.draftBadgeText}>Draft</Text>
                      </View>
                    )}

                    {item.status === 'Executed' && (
                      <View
                        style={[
                          styles.badge,
                          item.paymentState === 'PAID'
                            ? styles.darkPaidBadge
                            : styles.creditBadge,
                        ]}
                      >
                        <Text
                          style={[
                            styles.badgeText,
                            item.paymentState === 'PAID'
                              ? { color: '#FFFFFF' }
                              : { color: '#DC2626' },
                          ]}
                        >
                          {item.paymentState === 'PAID' ? 'Paid' : 'Credit'}
                        </Text>
                      </View>
                    )}

                    {item.status === 'Rejected' && (
                      <View style={styles.creditBadge}>
                        <Text style={[styles.badgeText, { color: '#DC2626' }]}>
                          {item.paymentState === 'CREDIT' ? 'Credit' : 'Paid'}
                        </Text>
                      </View>
                    )}
                  </View>

                  <View style={styles.cardActionsRow}>
                    {showEditAndDelete && (
                      <>
                        <Pressable
                          style={styles.editBtn}
                          onPress={() => openCreateModal(item.id)}
                        >
                          <Text style={styles.editBtnText}>Edit</Text>
                        </Pressable>

                        <Pressable
                          style={styles.trashBtn}
                          onPress={() =>
                            Alert.alert(
                              'Reservation',
                              `Reservation ${item.shortId} (${item.status})`
                            )
                          }
                        >
                          <Ionicons
                            name="trash-outline"
                            size={15}
                            color="#DC2626"
                          />
                        </Pressable>
                      </>
                    )}

                    <Pressable
                      style={[
                        styles.detailsBtn,
                        !showEditAndDelete && { flex: 1 },
                      ]}
                      onPress={() => handleOpenDetail(item)}
                    >
                      <Text style={styles.detailsBtnText}>Details</Text>
                    </Pressable>
                  </View>
                </View>
              );
            })
          )}
        </View>
      </ScrollView>

      {/* Floating Create Button */}
      <FloatingCreateButton
        title="Create New"
        onPress={() => openCreateModal('')}
      />

      {/* Reservation Detail Modal */}
      <Modal
        visible={selectedReservation !== null}
        transparent
        animationType="fade"
        onRequestClose={() => setSelectedReservation(null)}
      >
        <View style={styles.detailBackdrop}>
          <View style={styles.detailCard}>
            <View style={styles.detailHeaderRow}>
              <Text style={styles.detailTitle}>Reservation detail</Text>
              <Pressable
                onPress={() => setSelectedReservation(null)}
                style={styles.detailCloseBtn}
              >
                <Ionicons name="close" size={18} color="#475569" />
              </Pressable>
            </View>

            {selectedReservation && (
              <ScrollView
                showsVerticalScrollIndicator={false}
                contentContainerStyle={{ gap: 14 }}
              >
                <View style={styles.detailMetaBadges}>
                  <View>
                    <Text style={styles.detailTinyLabel}>Status</Text>
                    <View
                      style={[
                        styles.badge,
                        {
                          marginTop: 4,
                          backgroundColor: getStatusBadgeColors(
                            selectedReservation.status
                          ).bg,
                          borderColor: getStatusBadgeColors(
                            selectedReservation.status
                          ).border,
                        },
                      ]}
                    >
                      <Text
                        style={[
                          styles.badgeText,
                          {
                            color: getStatusBadgeColors(
                              selectedReservation.status
                            ).text,
                          },
                        ]}
                      >
                        {selectedReservation.status}
                      </Text>
                    </View>
                  </View>

                  <View style={{ alignItems: 'flex-end' }}>
                    <Text style={styles.detailTinyLabel}>Payment State</Text>
                    <View style={[styles.darkPaidBadge, { marginTop: 4 }]}>
                      <Text style={[styles.badgeText, { color: '#FFFFFF' }]}>
                        {selectedReservation.paymentState === 'PAID'
                          ? 'Paid'
                          : 'Credit'}
                      </Text>
                    </View>
                  </View>
                </View>

                {loadingDetail && (
                  <ActivityIndicator size="small" color="#2563EB" />
                )}

                <View style={styles.detailInfoRow}>
                  <Text style={styles.detailMutedLabel}>Customer</Text>
                  <Text style={styles.detailStrongValue}>
                    {selectedReservation.customerName}
                  </Text>
                </View>

                <View style={styles.detailInfoRow}>
                  <Text style={styles.detailMutedLabel}>Date</Text>
                  <View style={{ alignItems: 'flex-end' }}>
                    {selectedReservation.ethiopianDateDisplay ? (
                      <Text style={styles.detailStrongValue}>
                        {formatEthiopianForDetail(
                          selectedReservation.ethiopianDateDisplay
                        )}
                      </Text>
                    ) : null}
                    <Text style={styles.detailSubDate}>
                      {selectedReservation.detailDateFormatted}
                    </Text>
                  </View>
                </View>

                <View style={styles.detailDivider} />

                {/* Payment Block */}
                <View style={{ gap: 6 }}>
                  <Text style={styles.detailBlockHeading}>Payment</Text>
                  <View style={styles.detailInfoRow}>
                    <Text style={styles.detailMutedLabel}>Total money</Text>
                    <Text style={styles.detailStrongValue}>
                      {selectedReservation.totalAmount}{' '}
                      {selectedReservation.currency}
                    </Text>
                  </View>
                  <View style={styles.detailInfoRow}>
                    <Text style={styles.detailMutedLabel}>Amount paid</Text>
                    <Text style={styles.detailStrongValue}>
                      {selectedReservation.paidAmount}{' '}
                      {selectedReservation.currency}
                    </Text>
                  </View>
                  <View style={[styles.detailInfoRow, { marginTop: 4 }]}>
                    <Text style={styles.detailStrongValue}>Balance due</Text>
                    <Text style={styles.detailStrongValue}>
                      {selectedReservation.balanceDue}{' '}
                      {selectedReservation.currency}
                    </Text>
                  </View>
                </View>

                <View style={styles.detailDivider} />

                {/* Order Items */}
                <View style={{ gap: 8 }}>
                  <Text style={styles.detailBlockHeading}>Order Items</Text>
                  {selectedReservation.lines.length === 0 ? (
                    <Text style={styles.noItemsText}>
                      No items found in this reservation
                    </Text>
                  ) : (
                    selectedReservation.lines.map((line) => (
                      <View key={line.id} style={styles.detailItemRow}>
                        <View style={{ flex: 1 }}>
                          <Text style={styles.detailStrongValue}>
                            {line.name}
                          </Text>
                          <Text style={styles.detailSubDate}>
                            Qty {line.quantity} × {line.unitPrice}{' '}
                            {selectedReservation.currency}
                          </Text>
                        </View>
                        <Text style={styles.detailStrongValue}>
                          {line.subtotal} {selectedReservation.currency}
                        </Text>
                      </View>
                    ))
                  )}
                </View>

                {selectedReservation.notes ? (
                  <View style={styles.notesBox}>
                    <Text style={styles.detailTinyLabel}>Notes</Text>
                    <Text style={styles.detailSubDate}>
                      {selectedReservation.notes}
                    </Text>
                  </View>
                ) : null}
              </ScrollView>
            )}
          </View>
        </View>
      </Modal>

      {/* Create Reservation Modal (POST /workflow/sales/reserve & POST /workflow/sales/draft) */}
      <Modal
        visible={createVisible}
        transparent
        animationType="fade"
        onRequestClose={closeCreateModal}
      >
        <KeyboardAvoidingView
          style={styles.modalBackdrop}
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        >
          <TouchableWithoutFeedback onPress={Keyboard.dismiss}>
            <View style={{ flex: 1 }}>
              <ScrollView
                contentContainerStyle={styles.modalScrollCenter}
                keyboardShouldPersistTaps="handled"
                showsVerticalScrollIndicator={false}
              >
                <View style={styles.modalCard}>
                  <Text style={styles.modalTitle}>
                    Create Sale Reservation
                  </Text>

                  {/* Location */}
                  <Text style={styles.inputLabel}>
                    Location to reserve from *
                  </Text>
                  <Pressable
                    style={styles.selectBox}
                    onPress={() =>
                      setActiveDropdown(
                        activeDropdown === 'location' ? null : 'location'
                      )
                    }
                    disabled={submitting}
                  >
                    <Text
                      style={[
                        styles.selectText,
                        !locationId && styles.placeholderText,
                      ]}
                      numberOfLines={1}
                    >
                      {locations.find((l) => l.id === locationId)?.name ||
                        'Select location'}
                    </Text>
                    <Ionicons
                      name={
                        activeDropdown === 'location'
                          ? 'chevron-up'
                          : 'chevron-down'
                      }
                      size={16}
                      color="#64748B"
                    />
                  </Pressable>

                  {activeDropdown === 'location' && (
                    <ScrollView
                      style={styles.dropdownList}
                      nestedScrollEnabled
                      showsVerticalScrollIndicator={false}
                    >
                      {locations.map((loc) => (
                        <Pressable
                          key={loc.id}
                          style={styles.dropdownItem}
                          onPress={() => {
                            setLocationId(loc.id);
                            setActiveDropdown(null);
                          }}
                        >
                          <Text style={styles.dropdownItemText}>{loc.name}</Text>
                        </Pressable>
                      ))}
                    </ScrollView>
                  )}

                  {/* Variant */}
                  <Text style={styles.inputLabel}>Variant to sell *</Text>
                  <Pressable
                    style={styles.selectBox}
                    onPress={() =>
                      setActiveDropdown(
                        activeDropdown === 'variant' ? null : 'variant'
                      )
                    }
                    disabled={submitting}
                  >
                    <Text
                      style={[
                        styles.selectText,
                        !variantId && styles.placeholderText,
                      ]}
                      numberOfLines={1}
                    >
                      {variants.find((v) => v.id === variantId)?.name ||
                        'Select product variant'}
                    </Text>
                    <Ionicons
                      name={
                        activeDropdown === 'variant'
                          ? 'chevron-up'
                          : 'chevron-down'
                      }
                      size={16}
                      color="#64748B"
                    />
                  </Pressable>

                  {activeDropdown === 'variant' && (
                    <ScrollView
                      style={styles.dropdownList}
                      nestedScrollEnabled
                      showsVerticalScrollIndicator={false}
                    >
                      {variants.map((v) => (
                        <Pressable
                          key={v.id}
                          style={styles.dropdownItem}
                          onPress={() => {
                            setVariantId(v.id);
                            if (v.defaultPrice != null) {
                              setUnitPriceInput(String(v.defaultPrice));
                            }
                            setActiveDropdown(null);
                          }}
                        >
                          <Text style={styles.dropdownItemText}>
                            {v.sku ? `${v.name} (${v.sku})` : v.name}
                          </Text>
                        </Pressable>
                      ))}
                    </ScrollView>
                  )}

                  {/* Quantity & Unit Price */}
                  <View style={styles.twoColRow}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.inputLabel}>Quantity *</Text>
                      <TextInput
                        style={styles.modalInput}
                        placeholder="10"
                        placeholderTextColor="#94A3B8"
                        keyboardType="numeric"
                        value={quantityInput}
                        onChangeText={setQuantityInput}
                        editable={!submitting}
                      />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.inputLabel}>Unit Price *</Text>
                      <TextInput
                        style={styles.modalInput}
                        placeholder="50"
                        placeholderTextColor="#94A3B8"
                        keyboardType="decimal-pad"
                        value={unitPriceInput}
                        onChangeText={setUnitPriceInput}
                        editable={!submitting}
                      />
                    </View>
                  </View>

                  {/* Customer (Optional) */}
                  <Text style={styles.inputLabel}>Customer (Optional)</Text>
                  <Pressable
                    style={styles.selectBox}
                    onPress={() =>
                      setActiveDropdown(
                        activeDropdown === 'customer' ? null : 'customer'
                      )
                    }
                    disabled={submitting}
                  >
                    <Text
                      style={[
                        styles.selectText,
                        !customerId && styles.placeholderText,
                      ]}
                      numberOfLines={1}
                    >
                      {customers.find((c) => c.id === customerId)?.name ||
                        'Walk-in Customer (Optional)'}
                    </Text>
                    <Ionicons
                      name={
                        activeDropdown === 'customer'
                          ? 'chevron-up'
                          : 'chevron-down'
                      }
                      size={16}
                      color="#64748B"
                    />
                  </Pressable>

                  {activeDropdown === 'customer' && (
                    <ScrollView
                      style={styles.dropdownList}
                      nestedScrollEnabled
                      showsVerticalScrollIndicator={false}
                    >
                      <Pressable
                        style={styles.dropdownItem}
                        onPress={() => {
                          setCustomerId('');
                          setActiveDropdown(null);
                        }}
                      >
                        <Text style={styles.dropdownItemText}>None</Text>
                      </Pressable>
                      {customers.map((c) => (
                        <Pressable
                          key={c.id}
                          style={styles.dropdownItem}
                          onPress={() => {
                            setCustomerId(c.id);
                            setActiveDropdown(null);
                          }}
                        >
                          <Text style={styles.dropdownItemText}>{c.name}</Text>
                        </Pressable>
                      ))}
                    </ScrollView>
                  )}

                  {/* Payment State */}
                  <Text style={styles.inputLabel}>Payment State *</Text>
                  <View style={styles.paymentChipRow}>
                    {(['PAID', 'CREDIT'] as PaymentState[]).map((state) => {
                      const active = paymentState === state;
                      return (
                        <Pressable
                          key={state}
                          style={[
                            styles.paymentChip,
                            active && styles.paymentChipActive,
                          ]}
                          onPress={() => setPaymentState(state)}
                          disabled={submitting}
                        >
                          <Text
                            style={[
                              styles.paymentChipText,
                              active && styles.paymentChipTextActive,
                            ]}
                          >
                            {state}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>

                  {/* Optional Draft ID */}
                  <Text style={styles.inputLabel}>Draft ID (Optional)</Text>
                  <TextInput
                    style={styles.modalInput}
                    placeholder="Optional draft UUID being finalized"
                    placeholderTextColor="#94A3B8"
                    value={draftIdInput}
                    onChangeText={setDraftIdInput}
                    editable={!submitting}
                  />

                  {/* Optional Notes */}
                  <Text style={styles.inputLabel}>Notes (Optional)</Text>
                  <TextInput
                    style={styles.modalInput}
                    placeholder="Customer requested delivery by Friday"
                    placeholderTextColor="#94A3B8"
                    value={notesInput}
                    onChangeText={setNotesInput}
                    editable={!submitting}
                  />

                  {/* Ethiopian Date */}
                  <EthiopianDatePicker
                    label="Ethiopian Date (Optional)"
                    value={ethiopianDate}
                    onChange={setEthiopianDate}
                  />

                  <View style={styles.twoColRow}>
                    <Pressable
                      style={[
                        styles.draftBtn,
                        submitting && { opacity: 0.6 },
                      ]}
                      onPress={() =>
                        submitWorkflowRequest('/workflow/sales/draft')
                      }
                      disabled={submitting}
                    >
                      <Text style={styles.draftBtnText}>Save Draft</Text>
                    </Pressable>

                    <Pressable
                      style={[
                        styles.reserveBtn,
                        submitting && { opacity: 0.6 },
                      ]}
                      onPress={() =>
                        submitWorkflowRequest('/workflow/sales/reserve')
                      }
                      disabled={submitting}
                    >
                      {submitting ? (
                        <ActivityIndicator color="#FFFFFF" />
                      ) : (
                        <Text style={styles.reserveBtnText}>Reserve Stock</Text>
                      )}
                    </Pressable>
                  </View>

                  <Pressable
                    style={styles.cancelBtn}
                    onPress={closeCreateModal}
                    disabled={submitting}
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
  filterSection: {
    paddingHorizontal: 20,
    marginTop: 6,
  },
  filterBox: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 10,
    paddingHorizontal: 14,
    height: 40,
  },
  filterText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#0F172A',
  },
  filterMenu: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 10,
    marginTop: 6,
    padding: 4,
  },
  filterMenuItem: {
    paddingVertical: 9,
    paddingHorizontal: 12,
    borderRadius: 8,
  },
  filterMenuItemActive: {
    backgroundColor: '#EFF6FF',
  },
  filterMenuItemText: {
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
  card: {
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
  },
  shortIdText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#2563EB',
  },
  clientName: {
    fontSize: 15,
    fontWeight: '700',
    color: '#0F172A',
    marginTop: 2,
  },
  cardDateText: {
    fontSize: 12,
    color: '#64748B',
  },
  badgesRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 6,
  },
  badge: {
    paddingHorizontal: 10,
    paddingVertical: 2,
    borderRadius: 999,
    borderWidth: 1,
  },
  badgeText: {
    fontSize: 11,
    fontWeight: '600',
  },
  draftBadge: {
    paddingHorizontal: 10,
    paddingVertical: 2,
    borderRadius: 999,
    backgroundColor: '#F1F5F9',
    borderWidth: 1,
    borderColor: '#CBD5E1',
  },
  draftBadgeText: {
    fontSize: 11,
    fontWeight: '600',
    color: '#334155',
  },
  darkPaidBadge: {
    paddingHorizontal: 10,
    paddingVertical: 2,
    borderRadius: 999,
    backgroundColor: '#0F172A',
  },
  creditBadge: {
    paddingHorizontal: 10,
    paddingVertical: 2,
    borderRadius: 999,
    backgroundColor: '#FEE2E2',
    borderWidth: 1,
    borderColor: '#FCA5A5',
  },
  cardActionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 2,
  },
  editBtn: {
    flex: 1,
    height: 32,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#FFFFFF',
  },
  editBtnText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#0F172A',
  },
  trashBtn: {
    width: 34,
    height: 32,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#FECACA',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#FEF2F2',
  },
  detailsBtn: {
    flex: 1.5,
    height: 32,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#FFFFFF',
  },
  detailsBtnText: {
    fontSize: 12,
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
  detailHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  detailTitle: {
    fontSize: 17,
    fontWeight: '700',
    color: '#0F172A',
  },
  detailCloseBtn: {
    width: 30,
    height: 30,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  detailMetaBadges: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
  },
  detailTinyLabel: {
    fontSize: 11,
    color: '#64748B',
  },
  detailInfoRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  detailMutedLabel: {
    fontSize: 13,
    color: '#64748B',
  },
  detailStrongValue: {
    fontSize: 13,
    fontWeight: '700',
    color: '#0F172A',
  },
  detailSubDate: {
    fontSize: 11,
    color: '#64748B',
    marginTop: 2,
  },
  detailDivider: {
    height: 1,
    backgroundColor: '#F1F5F9',
  },
  detailBlockHeading: {
    fontSize: 13,
    fontWeight: '700',
    color: '#0F172A',
  },
  detailItemRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 6,
  },
  noItemsText: {
    textAlign: 'center',
    fontSize: 12,
    color: '#94A3B8',
    paddingVertical: 10,
  },
  notesBox: {
    backgroundColor: '#F8FAFC',
    borderRadius: 10,
    padding: 10,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.45)',
    justifyContent: 'center',
    padding: 20,
  },
  modalScrollCenter: {
    flexGrow: 1,
    justifyContent: 'center',
  },
  modalCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 20,
    borderWidth: 1,
    borderColor: '#E2E8F0',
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
    marginBottom: 12,
    gap: 8,
  },
  selectText: {
    fontSize: 13,
    color: '#0F172A',
    flex: 1,
  },
  placeholderText: {
    color: '#94A3B8',
  },
  dropdownList: {
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 10,
    marginTop: -6,
    marginBottom: 12,
    maxHeight: 140,
    backgroundColor: '#F8FAFC',
    padding: 4,
  },
  dropdownItem: {
    paddingVertical: 9,
    paddingHorizontal: 10,
    borderRadius: 8,
  },
  dropdownItemText: {
    fontSize: 13,
    color: '#0F172A',
  },
  twoColRow: {
    flexDirection: 'row',
    gap: 10,
  },
  modalInput: {
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 10,
    paddingHorizontal: 12,
    height: 42,
    fontSize: 13,
    color: '#0F172A',
    backgroundColor: '#FFFFFF',
    marginBottom: 12,
  },
  paymentChipRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 12,
  },
  paymentChip: {
    flex: 1,
    paddingVertical: 9,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
  },
  paymentChipActive: {
    backgroundColor: '#2563EB',
    borderColor: '#2563EB',
  },
  paymentChipText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#475569',
  },
  paymentChipTextActive: {
    color: '#FFFFFF',
  },
  draftBtn: {
    flex: 1,
    height: 42,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#FFFFFF',
  },
  draftBtnText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#0F172A',
  },
  reserveBtn: {
    flex: 1.3,
    height: 42,
    borderRadius: 10,
    backgroundColor: '#2563EB',
    alignItems: 'center',
    justifyContent: 'center',
  },
  reserveBtnText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#FFFFFF',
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