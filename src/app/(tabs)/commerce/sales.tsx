import EthiopianDatePicker, {
    getCurrentEthiopianDate,
} from '@/components/ethiopian-date-picker';
import FloatingCreateButton from '@/components/floating-create-button';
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

type SaleOrderStatus = 'Pending' | 'Executed' | 'Rejected' | 'Draft';
type SalePaymentState = 'PAID' | 'CREDIT' | 'PARTIAL';

type SaleLineItem = {
  id: string;
  name: string;
  quantity: number;
  unitPrice: number;
  subtotal: number;
};

type SaleRecord = {
  id: string;
  customerName: string;
  dateFormatted: string;
  detailDateFormatted: string;
  ethiopianDateDisplay: string;
  totalAmount: number;
  paidAmount: number;
  balanceDue: number;
  currency: string;
  status: SaleOrderStatus;
  paymentState: SalePaymentState;
  packedCount: number;
  totalItemsCount: number;
  lines: SaleLineItem[];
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

type ItemOption = {
  id: string;
  name: string;
};

type VariantOption = {
  id: string;
  name: string;
  itemId?: string;
  locationId?: string;
  sku?: string;
  uomName?: string;
  uomId?: string;
  defaultPrice?: number;
};

type DraftSaleLine = {
  localId: string;
  itemId: string;
  itemName: string;
  variantId: string;
  variantName: string;
  uomLabel: string;
  uomId?: string;
  quantityText: string;
  unitPriceText: string;
};

type ActivePicker =
  | { type: 'customer' }
  | { type: 'location' }
  | { type: 'paymentState' }
  | { type: 'item'; lineId: string }
  | { type: 'variant'; lineId: string }
  | null;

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

const formatListDateTime = (rawDate: any): string => {
  if (!rawDate) return 'N/A';
  const d = new Date(rawDate);
  if (Number.isNaN(d.getTime())) return String(rawDate);

  return d.toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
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

const formatMoney = (val: number): string =>
  (Number.isFinite(val) ? val : 0).toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });

const normalizeSaleStatus = (raw?: unknown): SaleOrderStatus => {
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

const normalizePaymentState = (raw?: unknown): SalePaymentState => {
  const s = String(raw || '')
    .trim()
    .toUpperCase();
  if (s === 'CREDIT' || s === 'UNPAID') return 'CREDIT';
  if (s === 'PARTIAL' || s === 'PARTIALLY_PAID') return 'PARTIAL';
  return 'PAID';
};

const createEmptyDraftLine = (index: number): DraftSaleLine => ({
  localId: `draft-line-${Date.now()}-${index}`,
  itemId: '',
  itemName: '',
  variantId: '',
  variantName: '',
  uomLabel: '—',
  uomId: undefined,
  quantityText: '1',
  unitPriceText: '0.00',
});

const mapSaleObject = (
  item: any,
  idx: number,
  variantMap: Map<string, string>
): SaleRecord => {
  const id = String(item?.sale_id || item?.id || `sale-${idx + 1}`);
  const rawLines: any[] = Array.isArray(item?.Lines)
    ? item.Lines
    : Array.isArray(item?.lines)
      ? item.lines
      : Array.isArray(item?.items)
        ? item.items
        : [];

  const mappedLines: SaleLineItem[] = rawLines.map((line: any, lIdx: number) => {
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
  });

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

  const customerName = String(
    item?.client_name ||
      item?.customer?.name ||
      item?.customer_name ||
      'Walk-in Customer'
  ).trim();

  const rawDate = item?.sale_date || item?.created_at || item?.date;
  const ethRaw = String(item?.ethiopian_date || '').trim();
  const ethDisplay = ethRaw ? ethRaw.split('|')[0].trim() : '';

  const totalItemsCount =
    mappedLines.length > 0
      ? mappedLines.length
      : Number(
          item?.total_lines ?? item?.total_items ?? item?.items_count ?? 1
        ) || 1;
  const packedCount = Number(item?.packed_lines ?? item?.packed_count ?? 0);

  return {
    id,
    customerName,
    dateFormatted: formatListDateTime(rawDate),
    detailDateFormatted: formatDetailDateTime(rawDate),
    ethiopianDateDisplay: ethDisplay,
    totalAmount: Number.isFinite(totalAmount) ? totalAmount : 0,
    paidAmount: Number.isFinite(paidAmount) ? paidAmount : 0,
    balanceDue: Number.isFinite(balanceDue) ? balanceDue : 0,
    currency: String(item?.currency || 'ETB'),
    status: normalizeSaleStatus(item?.status),
    paymentState,
    packedCount,
    totalItemsCount,
    lines: mappedLines,
    raw: item,
  };
};

export default function SalesScreen() {
  const [sales, setSales] = useState<SaleRecord[]>([]);
  const [locations, setLocations] = useState<LocationOption[]>([]);
  const [customers, setCustomers] = useState<CustomerOption[]>([]);
  const [itemsList, setItemsList] = useState<ItemOption[]>([]);
  const [variants, setVariants] = useState<VariantOption[]>([]);
  const [variantNameMap, setVariantNameMap] =
  useState<Map<string, string>>(() => new Map());

  const [searchQuery, setSearchQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');

  // Sale Detail Modal (GET /sales/{id})
  const [selectedSale, setSelectedSale] = useState<SaleRecord | null>(null);
  const [loadingDetail, setLoadingDetail] = useState(false);

  // Create New Sale Modal (POST /sales)
  const [createVisible, setCreateVisible] = useState(false);
  const [customerId, setCustomerId] = useState('');
  const [customerSearch, setCustomerSearch] = useState('');
  const [locationId, setLocationId] = useState('');
  const [paymentState, setPaymentState] = useState<SalePaymentState>('PAID');
  const [ethiopianDate, setEthiopianDate] = useState(() =>
    getCurrentEthiopianDate()
  );
  const [draftLines, setDraftLines] = useState<DraftSaleLine[]>([
    createEmptyDraftLine(0),
  ]);
  const [activePicker, setActivePicker] = useState<ActivePicker>(null);
  const [previewVisible, setPreviewVisible] = useState(false);
  const [submittingSale, setSubmittingSale] = useState(false);

  const fetchSalesAndOptions = useCallback(async (isRefresh = false) => {
    try {
      if (isRefresh) {
        setRefreshing(true);
      } else {
        setLoading(true);
      }
      setError('');

      const [salesRes, itemsRes, variantsRes, locationsRes, customersRes] =
        await Promise.allSettled([
          apiRequest('/sales/list/all', 'GET'),
          apiRequest('/items', 'GET'),
          apiRequest('/items/variants', 'GET'),
          apiRequest('/storage-points', 'GET'),
          apiRequest('/customers', 'GET'),
        ]);

      const nextItems: ItemOption[] = [];
      if (itemsRes.status === 'fulfilled') {
        const itemsPayload = itemsRes.value?.data;
        const rawItems = Array.isArray(itemsPayload?.items)
          ? itemsPayload.items
          : Array.isArray(itemsPayload?.data)
            ? itemsPayload.data
            : Array.isArray(itemsPayload)
              ? itemsPayload
              : [];
        rawItems.forEach((it: any) => {
          const id = String(it?.id || it?.item_id || '');
          if (id) {
            nextItems.push({
              id,
              name: String(it.name || it.item_name || 'Item').trim(),
            });
          }
        });
      }
      setItemsList(nextItems);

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
            const itemId = v?.item_id ? String(v.item_id) : undefined;
            const locId = v?.location_id ? String(v.location_id) : undefined;
            const sku = v?.sku ? String(v.sku) : undefined;
            const uomName =
              v?.uom_name || v?.uom?.name || v?.uom?.abbreviation || undefined;
            const uomId = v?.uom_id || v?.uom?.id || undefined;
            const defaultPrice =
              v?.price != null
                ? Number(v.price)
                : v?.unit_price != null
                  ? Number(v.unit_price)
                  : undefined;

            vMap.set(id, name);
            nextVariants.push({
              id,
              name,
              itemId,
              locationId: locId,
              sku,
              uomName: uomName ? String(uomName) : undefined,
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
        throw salesRes.reason || new Error('Could not load sales.');
      }

      const payload = salesRes.value;
      const rawSales: any[] = Array.isArray(payload?.data?.sales)
        ? payload.data.sales
        : Array.isArray(payload?.sales)
          ? payload.sales
          : Array.isArray(payload?.data)
            ? payload.data
            : Array.isArray(payload)
              ? payload
              : [];

      setSales(rawSales.map((item, idx) => mapSaleObject(item, idx, vMap)));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load sales.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    fetchSalesAndOptions();
  }, [fetchSalesAndOptions]);

  const filteredSales = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return sales;

    return sales.filter(
      (s) =>
        s.customerName.toLowerCase().includes(q) ||
        s.status.toLowerCase().includes(q) ||
        s.paymentState.toLowerCase().includes(q) ||
        s.id.toLowerCase().includes(q)
    );
  }, [sales, searchQuery]);

  const filteredCustomers = useMemo(() => {
    const q = customerSearch.trim().toLowerCase();
    if (!q) return customers;
    return customers.filter((c) => c.name.toLowerCase().includes(q));
  }, [customers, customerSearch]);

  const computedDraftLines = useMemo(() => {
    return draftLines.map((line, index) => {
      const qty = Math.max(0, Number(line.quantityText) || 0);
      const price = Math.max(0, Number(line.unitPriceText) || 0);
      return {
        ...line,
        lineNumber: index + 1,
        qty,
        price,
        lineTotal: qty * price,
      };
    });
  }, [draftLines]);

  const grandTotal = useMemo(
    () => computedDraftLines.reduce((sum, l) => sum + l.lineTotal, 0),
    [computedDraftLines]
  );

  // Open Sale Detail Modal and hydrate via GET /sales/{id}
  const handleViewSale = async (sale: SaleRecord) => {
    setSelectedSale(sale);
    try {
      setLoadingDetail(true);
      const res = await apiRequest(
        `/sales/${encodeURIComponent(sale.id)}`,
        'GET'
      );
      const detailObj = res?.data?.sale || res?.data || res;
      if (detailObj && typeof detailObj === 'object') {
        setSelectedSale(mapSaleObject(detailObj, 0, variantNameMap));
      }
    } catch {
      // Keep list record fallback if detail endpoint fails
    } finally {
      setLoadingDetail(false);
    }
  };

  // Create New Sale Modal (POST /sales)
  const openCreateModal = () => {
    setCustomerId('');
    setCustomerSearch('');
    setLocationId('');
    setPaymentState('PAID');
    setEthiopianDate(getCurrentEthiopianDate());
    setDraftLines([createEmptyDraftLine(0)]);
    setActivePicker(null);
    setPreviewVisible(false);
    setCreateVisible(true);
  };

  const closeCreateModal = () => {
    if (submittingSale) return;
    Keyboard.dismiss();
    setCreateVisible(false);
    setActivePicker(null);
    setPreviewVisible(false);
  };

  const updateDraftLine = (
    localId: string,
    patch: Partial<DraftSaleLine>
  ) => {
    setDraftLines((prev) =>
      prev.map((line) => (line.localId === localId ? { ...line, ...patch } : line))
    );
  };

  const handleAddDraftLine = () => {
    setDraftLines((prev) => [...prev, createEmptyDraftLine(prev.length)]);
  };

  const handleRemoveDraftLine = (localId: string) => {
    setDraftLines((prev) => {
      if (prev.length <= 1) {
        return [createEmptyDraftLine(0)];
      }
      return prev.filter((line) => line.localId !== localId);
    });
  };

  const handleScanQr = () => {
    Alert.alert(
      'Scan QR',
      'QR barcode scanning for sale items will connect to your camera scanner here.'
    );
  };

  const handleSaveDraft = () => {
    Alert.alert(
      'Draft Noted',
      'Completing drafts via POST /sales is deprecated—use Create Sale to submit directly or Sales Requests for workflow requests.'
    );
  };

  const handleCreateSale = async () => {
    Keyboard.dismiss();

    if (!locationId) {
      Alert.alert('Location Required', 'Please select a location first.');
      return;
    }

    const builtLines: Record<string, any>[] = [];

    for (let i = 0; i < computedDraftLines.length; i += 1) {
      const line = computedDraftLines[i];
      if (!line.variantId) {
        Alert.alert(
          'Variant Required',
          `Please select a variant for Line ${i + 1}.`
        );
        return;
      }
      if (!Number.isInteger(line.qty) || line.qty < 1) {
        Alert.alert(
          'Invalid Quantity',
          `Please enter a valid quantity (at least 1) for Line ${i + 1}.`
        );
        return;
      }
      if (Number.isNaN(line.price) || line.price < 0) {
        Alert.alert(
          'Invalid Unit Price',
          `Please enter a valid unit price for Line ${i + 1}.`
        );
        return;
      }

      const payloadLine: Record<string, any> = {
        variant_id: line.variantId,
        quantity: line.qty,
        unit_price: line.price,
      };
      if (line.uomId) {
        payloadLine.uom_id = line.uomId;
      }
      builtLines.push(payloadLine);
    }

    const payload: Record<string, any> = {
      location_id: locationId,
      payment_state: paymentState,
      lines: builtLines,
    };

    if (customerId) {
      payload.customer_id = customerId;
    }
    if (ethiopianDate.trim()) {
      payload.ethiopian_date = ethiopianDate.trim();
    }

    try {
      setSubmittingSale(true);
      await apiRequest('/sales', 'POST', payload);
      setCreateVisible(false);
      setActivePicker(null);
      setPreviewVisible(false);
      await fetchSalesAndOptions(false);
      Alert.alert('Sale Created', 'New sale recorded successfully.');
    } catch (err) {
      Alert.alert(
        'Create Sale Failed',
        err instanceof Error ? err.message : 'Could not create sale.'
      );
    } finally {
      setSubmittingSale(false);
    }
  };

  const getStatusBadgeStyle = (status: SaleOrderStatus) => {
    if (status === 'Executed') {
      return { bg: '#DCFCE7', border: '#86EFAC', text: '#15803D' };
    }
    if (status === 'Rejected') {
      return { bg: '#E5E7EB', border: '#D1D5DB', text: '#374151' };
    }
    return { bg: '#FEF9C3', border: '#FDE047', text: '#A16207' };
  };

  const selectedCustomerName =
    customers.find((c) => c.id === customerId)?.name ||
    (customerSearch.trim() ? customerSearch.trim() : '');

  const selectedLocationName =
    locations.find((l) => l.id === locationId)?.name || '';

  return (
    <SafeAreaView style={styles.container}>
      <SectionHeader title="Inventory Pro" />

      <SectionHeading
        title="Sales & Distribution"
        subtitle="Track sales across all your locations."
      />

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.scrollContent}
        keyboardShouldPersistTaps="handled"
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => fetchSalesAndOptions(true)}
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
              placeholder="Search sales by client or status..."
              placeholderTextColor="#94A3B8"
              value={searchQuery}
              onChangeText={setSearchQuery}
            />
          </View>
        </View>

        {/* Sales List */}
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
                onPress={() => fetchSalesAndOptions()}
              >
                <Text style={styles.retryBtnText}>Retry</Text>
              </Pressable>
            </View>
          ) : filteredSales.length === 0 ? (
            <Text style={styles.emptyText}>No sales found.</Text>
          ) : (
            filteredSales.map((sale) => {
              const statusStyle = getStatusBadgeStyle(sale.status);
              const isPaid = sale.paymentState === 'PAID';

              return (
                <View key={sale.id} style={styles.card}>
                  <View style={styles.cardTopRow}>
                    <View style={styles.cardLeftMeta}>
                      <Text style={styles.gregorianDate}>
                        {sale.dateFormatted}
                      </Text>
                      {sale.ethiopianDateDisplay ? (
                        <Text style={styles.ethiopianSubDate}>
                          {sale.ethiopianDateDisplay}
                        </Text>
                      ) : null}
                      <Text style={styles.clientName}>{sale.customerName}</Text>
                    </View>

                    <Text style={styles.amountText}>
                      {formatMoney(sale.totalAmount)} {sale.currency}
                    </Text>
                  </View>

                  <View style={styles.cardDivider} />

                  <View style={styles.cardBottomRow}>
                    <View style={styles.pillsRow}>
                      <View
                        style={[
                          styles.pill,
                          {
                            backgroundColor: statusStyle.bg,
                            borderColor: statusStyle.border,
                          },
                        ]}
                      >
                        <Text
                          style={[
                            styles.pillText,
                            { color: statusStyle.text },
                          ]}
                        >
                          {sale.status}
                        </Text>
                      </View>

                      <View
                        style={[
                          styles.pill,
                          isPaid ? styles.paidPill : styles.creditPill,
                        ]}
                      >
                        <Text
                          style={[
                            styles.pillText,
                            isPaid
                              ? styles.paidPillText
                              : styles.creditPillText,
                          ]}
                        >
                          {sale.paymentState === 'PAID'
                            ? 'Paid'
                            : sale.paymentState === 'CREDIT'
                              ? 'Credit'
                              : 'Partial'}
                        </Text>
                      </View>

                      <View style={[styles.pill, styles.packedPill]}>
                        <Text style={styles.packedPillText}>
                          {sale.packedCount}/{sale.totalItemsCount} packed
                        </Text>
                      </View>
                    </View>

                    <Pressable
                      style={({ pressed }) => [
                        styles.viewBtn,
                        pressed && { opacity: 0.75 },
                      ]}
                      onPress={() => handleViewSale(sale)}
                    >
                      <Text style={styles.viewBtnText}>View</Text>
                    </Pressable>
                  </View>
                </View>
              );
            })
          )}
        </View>
      </ScrollView>

      {/* Floating Create Button */}
      <FloatingCreateButton title="Create Sale" onPress={openCreateModal} />

      {/* Sale Detail Modal (GET /sales/{id}) */}
      <Modal
        visible={selectedSale !== null}
        transparent
        animationType="fade"
        onRequestClose={() => setSelectedSale(null)}
      >
        <View style={styles.detailBackdrop}>
          <View style={styles.detailCard}>
            <View style={styles.detailHeader}>
              <View style={styles.detailTitleRow}>
                <Ionicons name="cart-outline" size={22} color="#0F172A" />
                <Text style={styles.detailTitle}>Sale detail</Text>
              </View>
              <Pressable
                style={styles.detailCloseBtn}
                onPress={() => setSelectedSale(null)}
              >
                <Ionicons name="close" size={18} color="#475569" />
              </Pressable>
            </View>

            {selectedSale && (
              <ScrollView
                showsVerticalScrollIndicator={false}
                contentContainerStyle={{ gap: 14 }}
              >
                <View style={styles.detailBadgesRow}>
                  <View
                    style={[
                      styles.detailStatusBadge,
                      {
                        backgroundColor: getStatusBadgeStyle(
                          selectedSale.status
                        ).bg,
                        borderColor: getStatusBadgeStyle(selectedSale.status)
                          .border,
                      },
                    ]}
                  >
                    <Text
                      style={[
                        styles.detailStatusText,
                        {
                          color: getStatusBadgeStyle(selectedSale.status).text,
                        },
                      ]}
                    >
                      {selectedSale.status}
                    </Text>
                  </View>

                  <View style={styles.detailPaymentOutlineBadge}>
                    <Text style={styles.detailPaymentOutlineText}>
                      {selectedSale.paymentState}
                    </Text>
                  </View>
                </View>

                {loadingDetail && (
                  <ActivityIndicator size="small" color="#2563EB" />
                )}

                <View style={styles.detailSectionBox}>
                  <View style={styles.detailInfoRow}>
                    <View style={styles.detailIconLabel}>
                      <Ionicons
                        name="person-outline"
                        size={16}
                        color="#64748B"
                      />
                      <Text style={styles.detailMutedLabel}>Customer</Text>
                    </View>
                    <Text style={styles.detailStrongValue}>
                      {selectedSale.customerName}
                    </Text>
                  </View>

                  <View style={styles.detailInfoRow}>
                    <View style={styles.detailIconLabel}>
                      <Ionicons
                        name="calendar-outline"
                        size={16}
                        color="#64748B"
                      />
                      <Text style={styles.detailMutedLabel}>Date</Text>
                    </View>
                    <View style={{ alignItems: 'flex-end' }}>
                      {selectedSale.ethiopianDateDisplay ? (
                        <Text style={styles.detailStrongValue}>
                          {formatEthiopianForDetail(
                            selectedSale.ethiopianDateDisplay
                          )}
                        </Text>
                      ) : null}
                      <Text style={styles.detailSubDate}>
                        {selectedSale.detailDateFormatted}
                      </Text>
                    </View>
                  </View>
                </View>

                <View style={{ gap: 8 }}>
                  <Text style={styles.detailSectionHeading}>
                    ITEMS ({selectedSale.lines.length})
                  </Text>

                  {selectedSale.lines.length === 0 ? (
                    <View style={styles.detailSectionBox}>
                      <Text style={styles.detailSubDate}>
                        No line item details returned for this sale.
                      </Text>
                    </View>
                  ) : (
                    selectedSale.lines.map((line) => (
                      <View key={line.id} style={styles.detailItemCard}>
                        <View style={{ flex: 1 }}>
                          <Text style={styles.detailItemName}>{line.name}</Text>
                          <Text style={styles.detailItemMeta}>
                            Qty {line.quantity} × {line.unitPrice}{' '}
                            {selectedSale.currency}
                          </Text>
                        </View>
                        <Text style={styles.detailItemTotal}>
                          {line.subtotal} {selectedSale.currency}
                        </Text>
                      </View>
                    ))
                  )}
                </View>

                <View style={styles.detailSectionBox}>
                  <View style={styles.detailIconLabel}>
                    <Ionicons name="card-outline" size={16} color="#64748B" />
                    <Text style={styles.detailSectionHeading}>PAYMENT</Text>
                  </View>

                  <View style={styles.paymentLineRow}>
                    <Text style={styles.detailMutedLabel}>Total</Text>
                    <Text style={styles.detailStrongValue}>
                      {selectedSale.totalAmount} {selectedSale.currency}
                    </Text>
                  </View>

                  <View style={styles.paymentLineRow}>
                    <Text style={styles.detailMutedLabel}>Paid</Text>
                    <Text
                      style={[styles.detailStrongValue, { color: '#059669' }]}
                    >
                      {selectedSale.paidAmount} {selectedSale.currency}
                    </Text>
                  </View>

                  <View style={styles.paymentDivider} />

                  <View style={styles.paymentLineRow}>
                    <Text style={styles.detailMutedLabel}>Balance due</Text>
                    <Text
                      style={[styles.detailStrongValue, { color: '#D97706' }]}
                    >
                      {selectedSale.balanceDue} {selectedSale.currency}
                    </Text>
                  </View>
                </View>
              </ScrollView>
            )}
          </View>
        </View>
      </Modal>

      {/* Create New Sale Screen Modal */}
      <Modal
        visible={createVisible}
        animationType="slide"
        onRequestClose={closeCreateModal}
      >
        <SafeAreaView style={styles.createScreenContainer}>
          <KeyboardAvoidingView
            style={{ flex: 1 }}
            behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          >
            <TouchableWithoutFeedback onPress={Keyboard.dismiss}>
              <View style={{ flex: 1 }}>
                <View style={styles.createTopBar}>
                  <Pressable
                    onPress={closeCreateModal}
                    style={styles.backBtn}
                    disabled={submittingSale}
                  >
                    <Ionicons
                      name="arrow-back"
                      size={22}
                      color="#0F172A"
                    />
                  </Pressable>
                  <Text style={styles.createBrandTitle}>Inventory Pro</Text>
                </View>

                <ScrollView
                  showsVerticalScrollIndicator={false}
                  keyboardShouldPersistTaps="handled"
                  contentContainerStyle={styles.createScrollBody}
                >
                  <Text style={styles.createScreenHeading}>
                    Create New Sale
                  </Text>
                  <Text style={styles.createScreenSubtitle}>
                    Enter sale details and line items below
                  </Text>

                  {/* Customer */}
                  <Text style={styles.fieldLabel}>Customer</Text>
                  <Pressable
                    style={styles.dropdownField}
                    onPress={() => {
                      setCustomerSearch('');
                      setActivePicker({ type: 'customer' });
                    }}
                    disabled={submittingSale}
                  >
                    <Text
                      style={[
                        styles.dropdownValueText,
                        !selectedCustomerName && styles.mutedPlaceholder,
                      ]}
                      numberOfLines={1}
                    >
                      {selectedCustomerName || 'walk-in(search or create)'}
                    </Text>
                    <Ionicons
                      name="chevron-down"
                      size={18}
                      color="#64748B"
                    />
                  </Pressable>

                  {/* Location + Payment State Row */}
                  <View style={styles.twoColRow}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.fieldLabel}>Location</Text>
                      <Pressable
                        style={styles.dropdownField}
                        onPress={() => setActivePicker({ type: 'location' })}
                        disabled={submittingSale}
                      >
                        <Text
                          style={[
                            styles.dropdownValueText,
                            !selectedLocationName && styles.mutedPlaceholder,
                          ]}
                          numberOfLines={1}
                        >
                          {selectedLocationName || 'Select Location'}
                        </Text>
                        <Ionicons
                          name="chevron-down"
                          size={18}
                          color="#64748B"
                        />
                      </Pressable>
                    </View>

                    <View style={{ flex: 1 }}>
                      <Text style={styles.fieldLabel}>Payment State</Text>
                      <Pressable
                        style={styles.dropdownField}
                        onPress={() =>
                          setActivePicker({ type: 'paymentState' })
                        }
                        disabled={submittingSale}
                      >
                        <Text style={styles.dropdownValueText}>
                          {paymentState === 'PAID'
                            ? 'Paid'
                            : paymentState === 'CREDIT'
                              ? 'Credit'
                              : 'Partial'}
                        </Text>
                        <Ionicons
                          name="chevron-down"
                          size={18}
                          color="#64748B"
                        />
                      </Pressable>
                    </View>
                  </View>

                  {/* Ethiopian Date (Optional) */}
                  <EthiopianDatePicker
                    label="Ethiopian Date (Optional)"
                    value={ethiopianDate}
                    onChange={setEthiopianDate}
                  />

                  {/* Sale Lines Header + Scan QR + Add Line */}
                  <View style={styles.saleLinesHeaderRow}>
                    <Text style={styles.saleLinesSectionTitle}>
                      Sale Lines
                    </Text>

                    <View style={styles.saleLinesHeaderActions}>
                      <Pressable
                        style={styles.scanQrBtn}
                        onPress={handleScanQr}
                        disabled={submittingSale}
                      >
                        <Ionicons
                          name="qr-code-outline"
                          size={15}
                          color="#2563EB"
                        />
                        <Text style={styles.scanQrText}>Scan QR</Text>
                      </Pressable>

                      <Pressable
                        style={styles.addLineBtn}
                        onPress={handleAddDraftLine}
                        disabled={submittingSale}
                      >
                        <Ionicons
                          name="add"
                          size={15}
                          color="#0F172A"
                        />
                        <Text style={styles.addLineText}>Add Line</Text>
                      </Pressable>
                    </View>
                  </View>

                  {/* Line Cards */}
                  <View style={{ gap: 14 }}>
                    {computedDraftLines.map((line) => (
                      <View key={line.localId} style={styles.lineCard}>
                        <View style={styles.lineCardHeader}>
                          <Text style={styles.lineCardTitle}>
                            Line {line.lineNumber}
                          </Text>
                          <Pressable
                            onPress={() => handleRemoveDraftLine(line.localId)}
                            disabled={submittingSale}
                            hitSlop={8}
                          >
                            <Ionicons
                              name="trash-outline"
                              size={17}
                              color="#DC2626"
                            />
                          </Pressable>
                        </View>

                        <View style={styles.twoColRow}>
                          <View style={{ flex: 1 }}>
                            <Text style={styles.lineFieldLabel}>Item</Text>
                            <Pressable
                              style={styles.lineSelectBox}
                              onPress={() =>
                                setActivePicker({
                                  type: 'item',
                                  lineId: line.localId,
                                })
                              }
                              disabled={submittingSale}
                            >
                              <Text
                                style={[
                                  styles.lineSelectText,
                                  !line.itemName && styles.mutedPlaceholder,
                                ]}
                                numberOfLines={1}
                              >
                                {line.itemName || 'shoes'}
                              </Text>
                              <Ionicons
                                name="chevron-down"
                                size={16}
                                color="#64748B"
                              />
                            </Pressable>
                          </View>

                          <View style={{ flex: 1 }}>
                            <Text style={styles.lineFieldLabel}>Variant</Text>
                            <Pressable
                              style={styles.lineSelectBox}
                              onPress={() => {
                                if (!locationId) {
                                  Alert.alert(
                                    'Select Location First',
                                    'Please choose a Location before selecting a variant.'
                                  );
                                  return;
                                }
                                setActivePicker({
                                  type: 'variant',
                                  lineId: line.localId,
                                });
                              }}
                              disabled={submittingSale}
                            >
                              <Text
                                style={[
                                  styles.lineSelectText,
                                  (!locationId || !line.variantName) &&
                                    styles.mutedPlaceholder,
                                ]}
                                numberOfLines={1}
                              >
                                {!locationId
                                  ? 'select location first'
                                  : line.variantName || 'Select variant'}
                              </Text>
                              <Ionicons
                                name="chevron-down"
                                size={16}
                                color="#64748B"
                              />
                            </Pressable>
                          </View>
                        </View>

                        <View style={styles.twoColRow}>
                          <View style={{ flex: 1 }}>
                            <Text style={styles.lineFieldLabel}>Quantity</Text>
                            <TextInput
                              style={styles.lineNumberInput}
                              value={line.quantityText}
                              onChangeText={(txt) =>
                                updateDraftLine(line.localId, {
                                  quantityText: txt,
                                })
                              }
                              keyboardType="numeric"
                              placeholder="1"
                              placeholderTextColor="#94A3B8"
                              editable={!submittingSale}
                            />
                          </View>

                          <View style={{ flex: 1 }}>
                            <Text style={styles.lineFieldLabel}>
                              Unit Price (UOM: {line.uomLabel})
                            </Text>
                            <TextInput
                              style={styles.lineNumberInput}
                              value={line.unitPriceText}
                              onChangeText={(txt) =>
                                updateDraftLine(line.localId, {
                                  unitPriceText: txt,
                                })
                              }
                              keyboardType="decimal-pad"
                              placeholder="0.00"
                              placeholderTextColor="#94A3B8"
                              editable={!submittingSale}
                            />
                          </View>
                        </View>

                        <View style={styles.lineCardDivider} />

                        <View style={styles.lineTotalRow}>
                          <Text style={styles.lineTotalLabel}>TOTAL</Text>
                          <Text style={styles.lineTotalValue}>
                            {formatMoney(line.lineTotal)}
                          </Text>
                        </View>
                      </View>
                    ))}
                  </View>

                  {/* Bottom Action Buttons */}
                  <View style={styles.bottomActionsBox}>
                    <View style={styles.twoColRow}>
                      <Pressable
                        style={styles.previewBtn}
                        onPress={() => setPreviewVisible(true)}
                        disabled={submittingSale}
                      >
                        <Ionicons
                          name="eye-outline"
                          size={16}
                          color="#0F172A"
                        />
                        <Text style={styles.previewBtnText}>Preview</Text>
                      </Pressable>

                      <Pressable
                        style={styles.saveDraftBtn}
                        onPress={handleSaveDraft}
                        disabled={submittingSale}
                      >
                        <Text style={styles.saveDraftBtnText}>Save Draft</Text>
                      </Pressable>
                    </View>

                    <Pressable
                      style={[
                        styles.submitSaleBtn,
                        submittingSale && { opacity: 0.65 },
                      ]}
                      onPress={handleCreateSale}
                      disabled={submittingSale}
                    >
                      {submittingSale ? (
                        <ActivityIndicator color="#FFFFFF" />
                      ) : (
                        <Text style={styles.submitSaleBtnText}>
                          Create Sale
                        </Text>
                      )}
                    </Pressable>

                    <Pressable
                      style={styles.createCancelBtn}
                      onPress={closeCreateModal}
                      disabled={submittingSale}
                    >
                      <Text style={styles.createCancelBtnText}>Cancel</Text>
                    </Pressable>
                  </View>
                </ScrollView>

                {/* Dropdown Option Picker Modal */}
                <Modal
                  visible={activePicker !== null}
                  transparent
                  animationType="fade"
                  onRequestClose={() => setActivePicker(null)}
                >
                  <View style={styles.pickerBackdrop}>
                    <View style={styles.pickerCard}>
                      <View style={styles.pickerHeader}>
                        <Text style={styles.pickerTitle}>
                          {activePicker?.type === 'customer'
                            ? 'Select Customer'
                            : activePicker?.type === 'location'
                              ? 'Select Location'
                              : activePicker?.type === 'paymentState'
                                ? 'Select Payment State'
                                : activePicker?.type === 'item'
                                  ? 'Select Item'
                                  : 'Select Variant'}
                        </Text>
                        <Pressable onPress={() => setActivePicker(null)}>
                          <Ionicons
                            name="close"
                            size={20}
                            color="#475569"
                          />
                        </Pressable>
                      </View>

                      {activePicker?.type === 'customer' && (
                        <>
                          <TextInput
                            style={styles.pickerSearchInput}
                            placeholder="Search customer or type walk-in..."
                            placeholderTextColor="#94A3B8"
                            value={customerSearch}
                            onChangeText={setCustomerSearch}
                          />
                          <ScrollView style={{ maxHeight: 240 }}>
                            <Pressable
                              style={styles.pickerOption}
                              onPress={() => {
                                setCustomerId('');
                                setActivePicker(null);
                              }}
                            >
                              <Text style={styles.pickerOptionText}>
                                Walk-in Customer
                              </Text>
                            </Pressable>
                            {filteredCustomers.map((c) => (
                              <Pressable
                                key={c.id}
                                style={[
                                  styles.pickerOption,
                                  customerId === c.id &&
                                    styles.pickerOptionSelected,
                                ]}
                                onPress={() => {
                                  setCustomerId(c.id);
                                  setCustomerSearch(c.name);
                                  setActivePicker(null);
                                }}
                              >
                                <Text style={styles.pickerOptionText}>
                                  {c.name}
                                </Text>
                              </Pressable>
                            ))}
                          </ScrollView>
                        </>
                      )}

                      {activePicker?.type === 'location' && (
                        <ScrollView style={{ maxHeight: 260 }}>
                          {locations.map((loc) => (
                            <Pressable
                              key={loc.id}
                              style={[
                                styles.pickerOption,
                                locationId === loc.id &&
                                  styles.pickerOptionSelected,
                              ]}
                              onPress={() => {
                                setLocationId(loc.id);
                                setActivePicker(null);
                              }}
                            >
                              <Text style={styles.pickerOptionText}>
                                {loc.name}
                              </Text>
                            </Pressable>
                          ))}
                        </ScrollView>
                      )}

                      {activePicker?.type === 'paymentState' && (
                        <View style={{ gap: 6 }}>
                          {(
                            [
                              { key: 'PAID', label: 'Paid' },
                              { key: 'CREDIT', label: 'Credit' },
                              { key: 'PARTIAL', label: 'Partial' },
                            ] as { key: SalePaymentState; label: string }[]
                          ).map((opt) => (
                            <Pressable
                              key={opt.key}
                              style={[
                                styles.pickerOption,
                                paymentState === opt.key &&
                                  styles.pickerOptionSelected,
                              ]}
                              onPress={() => {
                                setPaymentState(opt.key);
                                setActivePicker(null);
                              }}
                            >
                              <Text style={styles.pickerOptionText}>
                                {opt.label}
                              </Text>
                            </Pressable>
                          ))}
                        </View>
                      )}

                      {activePicker?.type === 'item' && (
                        <ScrollView style={{ maxHeight: 260 }}>
                          {itemsList.map((it) => (
                            <Pressable
                              key={it.id}
                              style={styles.pickerOption}
                              onPress={() => {
                                updateDraftLine(activePicker.lineId, {
                                  itemId: it.id,
                                  itemName: it.name,
                                  variantId: '',
                                  variantName: '',
                                  uomLabel: '—',
                                  uomId: undefined,
                                });
                                setActivePicker(null);
                              }}
                            >
                              <Text style={styles.pickerOptionText}>
                                {it.name}
                              </Text>
                            </Pressable>
                          ))}
                        </ScrollView>
                      )}

                      {activePicker?.type === 'variant' && (
                        <ScrollView style={{ maxHeight: 260 }}>
                          {variants.map((v) => (
                            <Pressable
                              key={v.id}
                              style={styles.pickerOption}
                              onPress={() => {
                                updateDraftLine(activePicker.lineId, {
                                  variantId: v.id,
                                  variantName: v.sku
                                    ? `${v.name} (${v.sku})`
                                    : v.name,
                                  uomLabel: v.uomName || '—',
                                  uomId: v.uomId,
                                  unitPriceText:
                                    v.defaultPrice != null
                                      ? String(v.defaultPrice)
                                      : '0.00',
                                });
                                setActivePicker(null);
                              }}
                            >
                              <Text style={styles.pickerOptionText}>
                                {v.sku ? `${v.name} (${v.sku})` : v.name}
                              </Text>
                            </Pressable>
                          ))}
                        </ScrollView>
                      )}
                    </View>
                  </View>
                </Modal>

                {/* Sale Preview Sheet Modal */}
                <Modal
                  visible={previewVisible}
                  transparent
                  animationType="slide"
                  onRequestClose={() => setPreviewVisible(false)}
                >
                  <View style={styles.previewBackdrop}>
                    <View style={styles.previewSheet}>
                      <Text style={styles.previewTitle}>Sale Preview</Text>

                      <View style={{ gap: 10, marginVertical: 12 }}>
                        {computedDraftLines.map((line) => (
                          <View
                            key={line.localId}
                            style={styles.previewRow}
                          >
                            <Text style={styles.previewItemLabel}>
                              {line.variantName ||
                                line.itemName ||
                                `Line ${line.lineNumber}`}{' '}
                              × {line.qty}
                            </Text>
                            <Text style={styles.previewItemAmount}>
                              {formatMoney(line.lineTotal)}
                            </Text>
                          </View>
                        ))}

                        <View style={styles.previewRow}>
                          <Text style={styles.previewMutedLabel}>Discount</Text>
                          <Text style={styles.previewMutedValue}>0.00</Text>
                        </View>

                        <View style={styles.previewDivider} />

                        <View style={styles.previewRow}>
                          <Text style={styles.previewGrandLabel}>
                            Grand Total
                          </Text>
                          <Text style={styles.previewGrandValue}>
                            {formatMoney(grandTotal)}
                          </Text>
                        </View>
                      </View>

                      <Pressable
                        style={styles.previewCloseBtn}
                        onPress={() => setPreviewVisible(false)}
                      >
                        <Text style={styles.previewCloseBtnText}>Close</Text>
                      </Pressable>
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
  },
  cardTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: 10,
  },
  cardLeftMeta: {
    flex: 1,
    gap: 2,
  },
  gregorianDate: {
    fontSize: 13,
    fontWeight: '600',
    color: '#0F172A',
  },
  ethiopianSubDate: {
    fontSize: 11,
    color: '#64748B',
  },
  clientName: {
    fontSize: 15,
    fontWeight: '700',
    color: '#0F172A',
    marginTop: 2,
  },
  amountText: {
    fontSize: 17,
    fontWeight: '800',
    color: '#0F172A',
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
    gap: 8,
  },
  pillsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 6,
    flex: 1,
  },
  pill: {
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: 999,
    borderWidth: 1,
  },
  pillText: {
    fontSize: 11,
    fontWeight: '600',
  },
  paidPill: {
    backgroundColor: '#0F172A',
    borderColor: '#0F172A',
  },
  paidPillText: {
    color: '#FFFFFF',
  },
  creditPill: {
    backgroundColor: '#FEE2E2',
    borderColor: '#FCA5A5',
  },
  creditPillText: {
    color: '#DC2626',
  },
  packedPill: {
    backgroundColor: '#FEE2E2',
    borderColor: '#FCA5A5',
  },
  packedPillText: {
    color: '#DC2626',
  },
  viewBtn: {
    borderWidth: 1,
    borderColor: '#0F172A',
    borderRadius: 999,
    paddingHorizontal: 14,
    paddingVertical: 3,
    backgroundColor: '#FFFFFF',
  },
  viewBtnText: {
    fontSize: 11,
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
  detailTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  detailTitle: {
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
  detailBadgesRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  detailStatusBadge: {
    paddingHorizontal: 12,
    paddingVertical: 4,
    borderRadius: 999,
    borderWidth: 1,
  },
  detailStatusText: {
    fontSize: 12,
    fontWeight: '600',
  },
  detailPaymentOutlineBadge: {
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: '#CBD5E1',
  },
  detailPaymentOutlineText: {
    fontSize: 11,
    fontWeight: '600',
    color: '#334155',
  },
  detailSectionBox: {
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 14,
    padding: 14,
    gap: 10,
  },
  detailInfoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  detailIconLabel: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  detailMutedLabel: {
    fontSize: 13,
    color: '#64748B',
  },
  detailStrongValue: {
    fontSize: 14,
    fontWeight: '700',
    color: '#0F172A',
  },
  detailSubDate: {
    fontSize: 11,
    color: '#64748B',
    marginTop: 2,
  },
  detailSectionHeading: {
    fontSize: 11,
    fontWeight: '700',
    color: '#64748B',
    letterSpacing: 0.5,
  },
  detailItemCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 12,
    padding: 12,
  },
  detailItemName: {
    fontSize: 14,
    fontWeight: '700',
    color: '#0F172A',
  },
  detailItemMeta: {
    fontSize: 12,
    color: '#64748B',
    marginTop: 2,
  },
  detailItemTotal: {
    fontSize: 14,
    fontWeight: '700',
    color: '#0F172A',
  },
  paymentLineRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  paymentDivider: {
    height: 1,
    backgroundColor: '#E2E8F0',
  },
  createScreenContainer: {
    flex: 1,
    backgroundColor: '#F8FAFC',
  },
  createTopBar: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: '#FFFFFF',
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
    gap: 12,
  },
  backBtn: {
    padding: 4,
  },
  createBrandTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: '#0F172A',
  },
  createScrollBody: {
    padding: 20,
    paddingBottom: 48,
  },
  createScreenHeading: {
    fontSize: 22,
    fontWeight: '800',
    color: '#0F172A',
  },
  createScreenSubtitle: {
    fontSize: 13,
    color: '#64748B',
    marginTop: 4,
    marginBottom: 18,
  },
  fieldLabel: {
    fontSize: 13,
    fontWeight: '700',
    color: '#0F172A',
    marginBottom: 6,
  },
  dropdownField: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 10,
    paddingHorizontal: 14,
    height: 44,
    marginBottom: 14,
    gap: 8,
  },
  dropdownValueText: {
    fontSize: 14,
    color: '#0F172A',
    flex: 1,
  },
  mutedPlaceholder: {
    color: '#94A3B8',
  },
  twoColRow: {
    flexDirection: 'row',
    gap: 12,
  },
  saleLinesHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 6,
    marginBottom: 12,
  },
  saleLinesSectionTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: '#0F172A',
  },
  saleLinesHeaderActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  scanQrBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#BFDBFE',
    backgroundColor: '#EFF6FF',
  },
  scanQrText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#2563EB',
  },
  addLineBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    backgroundColor: '#FFFFFF',
  },
  addLineText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#0F172A',
  },
  lineCard: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 14,
    padding: 14,
  },
  lineCardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
  },
  lineCardTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: '#0F172A',
  },
  lineFieldLabel: {
    fontSize: 12,
    fontWeight: '600',
    color: '#475569',
    marginBottom: 5,
  },
  lineSelectBox: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 10,
    paddingHorizontal: 10,
    height: 40,
    backgroundColor: '#F8FAFC',
    marginBottom: 10,
    gap: 6,
  },
  lineSelectText: {
    fontSize: 13,
    color: '#0F172A',
    flex: 1,
  },
  lineNumberInput: {
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 10,
    paddingHorizontal: 12,
    height: 40,
    fontSize: 13,
    color: '#0F172A',
    backgroundColor: '#F8FAFC',
    marginBottom: 10,
  },
  lineCardDivider: {
    height: 1,
    backgroundColor: '#F1F5F9',
    marginVertical: 6,
  },
  lineTotalRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 4,
  },
  lineTotalLabel: {
    fontSize: 11,
    fontWeight: '700',
    color: '#64748B',
    letterSpacing: 0.4,
  },
  lineTotalValue: {
    fontSize: 15,
    fontWeight: '800',
    color: '#0F172A',
  },
  bottomActionsBox: {
    marginTop: 20,
    gap: 10,
  },
  previewBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    height: 42,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    backgroundColor: '#FFFFFF',
  },
  previewBtnText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#0F172A',
  },
  saveDraftBtn: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    height: 42,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    backgroundColor: '#FFFFFF',
  },
  saveDraftBtnText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#0F172A',
  },
  submitSaleBtn: {
    height: 44,
    borderRadius: 10,
    backgroundColor: '#2563EB',
    alignItems: 'center',
    justifyContent: 'center',
  },
  submitSaleBtnText: {
    fontSize: 14,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  createCancelBtn: {
    height: 42,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  createCancelBtnText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#475569',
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
  pickerOptionSelected: {
    backgroundColor: '#EFF6FF',
  },
  pickerOptionText: {
    fontSize: 14,
    color: '#0F172A',
  },
  previewBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.45)',
    justifyContent: 'flex-end',
  },
  previewSheet: {
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    padding: 20,
  },
  previewTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: '#0F172A',
  },
  previewRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  previewItemLabel: {
    fontSize: 14,
    fontWeight: '600',
    color: '#0F172A',
  },
  previewItemAmount: {
    fontSize: 14,
    fontWeight: '700',
    color: '#0F172A',
  },
  previewMutedLabel: {
    fontSize: 13,
    color: '#64748B',
  },
  previewMutedValue: {
    fontSize: 13,
    color: '#64748B',
  },
  previewDivider: {
    height: 1,
    backgroundColor: '#E2E8F0',
    marginVertical: 4,
  },
  previewGrandLabel: {
    fontSize: 15,
    fontWeight: '800',
    color: '#0F172A',
  },
  previewGrandValue: {
    fontSize: 16,
    fontWeight: '800',
    color: '#0F172A',
  },
  previewCloseBtn: {
    marginTop: 14,
    height: 44,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#FFFFFF',
  },
  previewCloseBtnText: {
    fontSize: 14,
    fontWeight: '700',
    color: '#0F172A',
  },
});
