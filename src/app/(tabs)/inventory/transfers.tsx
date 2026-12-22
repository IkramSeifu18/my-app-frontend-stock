import EthiopianDatePicker from '@/components/ethiopian-date-picker';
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

type TransferStatus =
  | 'In Transit'
  | 'Requested'
  | 'Approved'
  | 'Partial'
  | 'Dispute'
  | 'Rejected';

type TransferFilter = 'All' | TransferStatus;

type TransferItem = {
  id: string;
  shortId: string;
  productName: string;
  variant: string;
  variantId: string;
  fromLocationId: string;
  toLocationId: string;
  origin: string;
  destination: string;
  quantity: number;
  createdBy: string;
  ethiopianDateRaw: string;
  ethiopianDay: string;
  ethiopianYear: string;
  createdDate: string;
  status: TransferStatus;
  rawStatus: string;
  notes: string;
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

type UomOption = {
  id: string;
  name: string;
  abbreviation?: string;
};

type CreateDropdownField =
  | 'from_location'
  | 'to_location'
  | 'variant'
  | 'uom'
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

const STATUS_TABS: TransferFilter[] = [
  'All',
  'In Transit',
  'Requested',
  'Approved',
  'Partial',
  'Dispute',
  'Rejected',
];

const STATUS_BADGE_STYLES: Record<
  TransferStatus,
  { bg: string; text: string }
> = {
  'In Transit': { bg: '#F5E6D3', text: '#9A5B13' },
  Requested: { bg: '#DBEAFE', text: '#1D4ED8' },
  Approved: { bg: '#D1FAE5', text: '#047857' },
  Partial: { bg: '#FEF3C7', text: '#B45309' },
  Dispute: { bg: '#F3E8FF', text: '#6B21A8' },
  Rejected: { bg: '#FEE2E2', text: '#DC2626' },
};

const FILTER_TO_API_STATUS: Record<Exclude<TransferFilter, 'All'>, string> = {
  'In Transit': 'PENDING',
  Requested: 'REQUESTED',
  Approved: 'APPROVED',
  Partial: 'PARTIAL',
  Dispute: 'DISPUTE',
  Rejected: 'REJECTED',
};

const formatEthiopianPayload = (yyyyMmDd: string): string => {
  const clean = yyyyMmDd.trim();
  if (!clean) return '';
  const match = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(clean);
  if (!match) return clean;

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const monthLabel = ETHIOPIAN_AMHARIC_MONTHS[month - 1];
  if (!monthLabel) return clean;

  return `${clean}|${monthLabel} ${day}፣ ${year}`;
};

const normalizeTransferStatus = (rawStatus?: unknown): TransferStatus => {
  const s = String(rawStatus || '')
    .trim()
    .toLowerCase();
  if (
    s === 'pending' ||
    s === 'in transit' ||
    s === 'in_transit' ||
    s === 'transit'
  ) {
    return 'In Transit';
  }
  if (s === 'requested' || s === 'draft') {
    return 'Requested';
  }
  if (s === 'partial' || s === 'partially_fulfilled') {
    return 'Partial';
  }
  if (s === 'dispute' || s === 'disputed') {
    return 'Dispute';
  }
  if (s === 'rejected' || s === 'cancelled') {
    return 'Rejected';
  }
  return 'Approved';
};

const formatGregorianDate = (rawDate: any): string => {
  if (!rawDate) return 'N/A';

  let candidate: string | number = '';
  if (typeof rawDate === 'string' || typeof rawDate === 'number') {
    candidate = rawDate;
  } else if (typeof rawDate === 'object') {
    candidate =
      rawDate.created_at ||
      rawDate.date ||
      rawDate.timestamp ||
      rawDate.Time ||
      '';
  }

  if (!candidate) return 'N/A';
  const d = new Date(candidate);
  if (Number.isNaN(d.getTime())) return String(candidate);

  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  const yyyy = d.getFullYear();
  return `${mm}/${dd}/${yyyy}`;
};

const parseEthiopianParts = (ethDate?: string) => {
  if (!ethDate) {
    return { day: '--', year: '----' };
  }
  const cleanDate = String(ethDate).trim().split('|')[0].trim();
  const parts = cleanDate.split(/[-/]/);
  if (parts.length === 3) {
    return {
      year: parts[0] || '----',
      day: parts[2] || '--',
    };
  }
  return { day: cleanDate, year: '' };
};

export default function TransfersScreen() {
  const { openCreate } = useLocalSearchParams<{ openCreate?: string }>();
  const handledOpenCreateRef = useRef(false);

  const [transfers, setTransfers] = useState<TransferItem[]>([]);
  const [locations, setLocations] = useState<LocationOption[]>([]);
  const [variants, setVariants] = useState<VariantOption[]>([]);
  const [uoms, setUoms] = useState<UomOption[]>([]);

  const [selectedStatus, setSelectedStatus] = useState<TransferFilter>('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [viewingTransfer, setViewingTransfer] = useState<TransferItem | null>(
    null
  );

  // Create / Initiate Transfer Modal (POST /workflow/transfer/initiate)
  const [createVisible, setCreateVisible] = useState(false);
  const [fromLocationId, setFromLocationId] = useState('');
  const [toLocationId, setToLocationId] = useState('');
  const [variantId, setVariantId] = useState('');
  const [quantityInput, setQuantityInput] = useState('');
  const [uomId, setUomId] = useState('');
  const [ethiopianDateInput, setEthiopianDateInput] = useState('');
  const [createNotesInput, setCreateNotesInput] = useState('');
  const [activeDropdown, setActiveDropdown] =
    useState<CreateDropdownField>(null);
  const [creating, setCreating] = useState(false);

  // Fulfill Modal (POST /workflow/transfer/{id}/fulfill)
  const [fulfillingTransfer, setFulfillingTransfer] =
    useState<TransferItem | null>(null);
  const [fulfillFromLocationId, setFulfillFromLocationId] = useState('');
  const [fulfillLocationDropdownOpen, setFulfillLocationDropdownOpen] =
    useState(false);
  const [fulfillQuantityInput, setFulfillQuantityInput] = useState('');
  const [fulfillNotesInput, setFulfillNotesInput] = useState('');
  const [submittingFulfill, setSubmittingFulfill] = useState(false);

  // Approve Modal (POST /workflow/transfer/{id}/approve)
  const [approvingTransfer, setApprovingTransfer] =
    useState<TransferItem | null>(null);
  const [receivedQtyInput, setReceivedQtyInput] = useState('');
  const [approveNotesInput, setApproveNotesInput] = useState('');
  const [submittingApprove, setSubmittingApprove] = useState(false);

  // Reject Modal (POST /workflow/transfer/{id}/reject)
  const [rejectingTransfer, setRejectingTransfer] =
    useState<TransferItem | null>(null);
  const [rejectNotesInput, setRejectNotesInput] = useState('');
  const [submittingReject, setSubmittingReject] = useState(false);

  const fetchTransfersAndOptions = useCallback(
    async (isRefresh = false) => {
      try {
        if (isRefresh) {
          setRefreshing(true);
        } else {
          setLoading(true);
        }
        setError('');

        const querySuffix =
          selectedStatus !== 'All'
            ? `?status=${encodeURIComponent(FILTER_TO_API_STATUS[selectedStatus])}`
            : '';

        const [transfersRes, variantsRes, locationsRes, uomsRes] =
          await Promise.allSettled([
            apiRequest(`/workflow/transfer${querySuffix}`, 'GET'),
            apiRequest('/items/variants', 'GET'),
            apiRequest('/storage-points', 'GET'),
            apiRequest('/items/uom', 'GET'),
          ]);

        const variantNameMap = new Map<string, string>();
        const nextVariants: VariantOption[] = [];
        if (
          variantsRes.status === 'fulfilled' &&
          Array.isArray(variantsRes.value?.data)
        ) {
          variantsRes.value.data.forEach((v: any) => {
            const id = String(v?.variant_id || v?.id || '');
            if (id) {
              const name = String(v.name || 'Unnamed Variant').trim();
              const sku = v.sku ? String(v.sku) : '';
              variantNameMap.set(id, name);
              nextVariants.push({ id, name, sku });
            }
          });
        }
        setVariants(nextVariants);

        const locNameMap = new Map<string, string>();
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
              const id = String(l.id);
              const name = String(l.name || 'Unnamed Location');
              locNameMap.set(id, name);
              nextLocations.push({ id, name });
            }
          });
        }
        setLocations(nextLocations);

        const nextUoms: UomOption[] = [];
        if (
          uomsRes.status === 'fulfilled' &&
          Array.isArray(uomsRes.value?.data)
        ) {
          uomsRes.value.data.forEach((u: any) => {
            if (u?.id) {
              nextUoms.push({
                id: String(u.id),
                name: String(u.name || 'Unit'),
                abbreviation: u.abbreviation ? String(u.abbreviation) : undefined,
              });
            }
          });
        }
        setUoms(nextUoms);

        if (transfersRes.status !== 'fulfilled') {
          throw (
            transfersRes.reason ||
            new Error('Could not load transfer requests.')
          );
        }

        const payload = transfersRes.value;
        const rawList: any[] = Array.isArray(payload?.data?.transfers)
          ? payload.data.transfers
          : Array.isArray(payload?.transfers)
            ? payload.transfers
            : Array.isArray(payload?.data)
              ? payload.data
              : Array.isArray(payload)
                ? payload
                : [];

        const mapped: TransferItem[] = rawList.map((item: any, idx: number) => {
          const firstLineItem = Array.isArray(item?.items)
            ? item.items[0]
            : null;
          const transferId = String(
            item?.id ||
              item?.request_id ||
              item?.transfer_id ||
              `TR-${idx + 1}`
          );
          const vId = String(
            item?.variant_id || firstLineItem?.variant_id || ''
          );
          const fromId = String(
            item?.from_location_id || item?.from_location?.id || ''
          );
          const toId = String(
            item?.to_location_id || item?.to_location?.id || ''
          );
          const ethRaw = String(item?.ethiopian_date || '');
          const ethParts = parseEthiopianParts(ethRaw);
          const origin = String(
            item?.origin ||
              item?.from_location_name ||
              item?.from_location?.name ||
              locNameMap.get(fromId) ||
              ''
          ).trim();
          const destination = String(
            item?.destination ||
              item?.to_location_name ||
              item?.to_location?.name ||
              locNameMap.get(toId) ||
              ''
          ).trim();

          const resolvedProduct = String(
            item?.item_name ||
              firstLineItem?.item_name ||
              firstLineItem?.product_name ||
              item?.product_name ||
              'Transfer Request'
          ).trim();

          const resolvedVariant =
            String(
              item?.variant_name || firstLineItem?.variant_name || ''
            ).trim() ||
            variantNameMap.get(vId) ||
            (Array.isArray(item?.items) && item.items.length > 1
              ? `${item.items.length} items`
              : 'Variant');

          const qty = Number(
            item?.quantity ??
              firstLineItem?.quantity ??
              item?.items_count ??
              item?.items ??
              0
          );

          const creator =
            item?.creator?.name ||
            item?.created_by_name ||
            item?.created_by ||
            (origin && destination
              ? `${origin} → ${destination}`
              : destination
                ? `Requisition → ${destination}`
                : 'Transfer');

          const rawSt = String(item?.status || '');

          return {
            id: transferId,
            shortId:
              transferId.length > 10
                ? `${transferId.slice(0, 8)}...`
                : transferId,
            productName: resolvedProduct,
            variant: resolvedVariant,
            variantId: vId,
            fromLocationId: fromId,
            toLocationId: toId,
            origin,
            destination,
            quantity: Number.isFinite(qty) ? qty : 0,
            createdBy: String(creator),
            ethiopianDateRaw: ethRaw,
            ethiopianDay: ethParts.day,
            ethiopianYear: ethParts.year,
            createdDate: formatGregorianDate(item?.created_at ?? item?.date),
            status: normalizeTransferStatus(rawSt),
            rawStatus: rawSt,
            notes: String(item?.notes || ''),
            raw: item,
          };
        });

        setTransfers(mapped);
      } catch (err) {
        setError(
          err instanceof Error
            ? err.message
            : 'Could not load transfer requests.'
        );
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [selectedStatus]
  );

  useEffect(() => {
    fetchTransfersAndOptions();
  }, [fetchTransfersAndOptions]);

  const filteredTransfers = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();

    return transfers.filter((item) => {
      const matchesStatus =
        selectedStatus === 'All' || item.status === selectedStatus;
      if (!matchesStatus) return false;
      if (!query) return true;

      return (
        item.id.toLowerCase().includes(query) ||
        item.shortId.toLowerCase().includes(query) ||
        item.createdBy.toLowerCase().includes(query) ||
        item.productName.toLowerCase().includes(query) ||
        item.variant.toLowerCase().includes(query) ||
        item.origin.toLowerCase().includes(query) ||
        item.destination.toLowerCase().includes(query)
      );
    });
  }, [transfers, selectedStatus, searchQuery]);

  // Initiate Transfer (POST /workflow/transfer/initiate)
  const openCreateModal = useCallback(() => {
    setFromLocationId('');
    setToLocationId('');
    setVariantId('');
    setQuantityInput('');
    setUomId('');
    setEthiopianDateInput('');
    setCreateNotesInput('');
    setActiveDropdown(null);
    setCreateVisible(true);
  }, []);

  useEffect(() => {
    if (openCreate === '1' && !handledOpenCreateRef.current) {
      handledOpenCreateRef.current = true;
      openCreateModal();
    } else if (openCreate !== '1') {
      handledOpenCreateRef.current = false;
    }
  }, [openCreate, openCreateModal]);

  const closeCreateModal = () => {
    if (creating) return;
    Keyboard.dismiss();
    setCreateVisible(false);
    setActiveDropdown(null);
  };

  const handleInitiateTransfer = async () => {
    Keyboard.dismiss();

    if (!toLocationId) {
      Alert.alert(
        'Missing Destination',
        'Please select a destination location.'
      );
      return;
    }
    if (fromLocationId && fromLocationId === toLocationId) {
      Alert.alert(
        'Invalid Route',
        'Source and destination locations must be different.'
      );
      return;
    }
    if (!variantId) {
      Alert.alert('Missing Variant', 'Please select a product variant.');
      return;
    }

    const qty = Number(quantityInput.trim());
    if (quantityInput.trim() === '' || !Number.isInteger(qty) || qty < 1) {
      Alert.alert(
        'Invalid Quantity',
        'Please enter a whole number of at least 1.'
      );
      return;
    }

    const payload: Record<string, any> = {
      to_location_id: toLocationId,
      variant_id: variantId,
      quantity: qty,
    };

    if (fromLocationId) {
      payload.from_location_id = fromLocationId;
    }
    if (uomId) {
      payload.uom_id = uomId;
    }
    if (ethiopianDateInput.trim()) {
      payload.ethiopian_date = formatEthiopianPayload(ethiopianDateInput);
    }
    if (createNotesInput.trim()) {
      payload.notes = createNotesInput.trim();
    }

    try {
      setCreating(true);
      await apiRequest('/workflow/transfer/initiate', 'POST', payload);
      setCreateVisible(false);
      setActiveDropdown(null);
      await fetchTransfersAndOptions(false);
      Alert.alert(
        'Transfer Initiated',
        fromLocationId
          ? 'Pending transfer created.'
          : 'Transfer requisition created.'
      );
    } catch (err) {
      Alert.alert(
        'Initiate Failed',
        err instanceof Error ? err.message : 'Could not initiate transfer.'
      );
    } finally {
      setCreating(false);
    }
  };

  // Fulfill Transfer (POST /workflow/transfer/{id}/fulfill)
  const openFulfillModal = (item: TransferItem) => {
    setFulfillingTransfer(item);
    setFulfillFromLocationId(item.fromLocationId || '');
    setFulfillLocationDropdownOpen(false);
    setFulfillQuantityInput(item.quantity > 0 ? String(item.quantity) : '');
    setFulfillNotesInput('');
  };

  const closeFulfillModal = () => {
    if (submittingFulfill) return;
    Keyboard.dismiss();
    setFulfillingTransfer(null);
    setFulfillLocationDropdownOpen(false);
  };

  const handleFulfillSubmit = async () => {
    if (!fulfillingTransfer || submittingFulfill) return;
    Keyboard.dismiss();

    if (!fulfillFromLocationId) {
      Alert.alert(
        'Source Location Required',
        'Please select a source location to ship from.'
      );
      return;
    }

    const qty = Number(fulfillQuantityInput.trim());
    if (
      fulfillQuantityInput.trim() === '' ||
      !Number.isInteger(qty) ||
      qty < 1
    ) {
      Alert.alert(
        'Invalid Quantity',
        'Please enter a ship quantity of at least 1.'
      );
      return;
    }

    const payload: Record<string, any> = {
      from_location_id: fulfillFromLocationId,
      quantity: qty,
    };

    if (fulfillNotesInput.trim()) {
      payload.notes = fulfillNotesInput.trim();
    }

    try {
      setSubmittingFulfill(true);
      await apiRequest(
        `/workflow/transfer/${encodeURIComponent(fulfillingTransfer.id)}/fulfill`,
        'POST',
        payload
      );
      setFulfillingTransfer(null);
      await fetchTransfersAndOptions(false);
      Alert.alert('Transfer Fulfilled', 'Transfer moved to pending shipment.');
    } catch (err) {
      Alert.alert(
        'Fulfill Failed',
        err instanceof Error ? err.message : 'Could not fulfill transfer.'
      );
    } finally {
      setSubmittingFulfill(false);
    }
  };

  // Approve Transfer (POST /workflow/transfer/{id}/approve)
  const openApproveModal = (item: TransferItem) => {
    setApprovingTransfer(item);
    setReceivedQtyInput(item.quantity > 0 ? String(item.quantity) : '');
    setApproveNotesInput('');
  };

  const closeApproveModal = () => {
    if (submittingApprove) return;
    Keyboard.dismiss();
    setApprovingTransfer(null);
  };

  const handleApproveSubmit = async () => {
    if (!approvingTransfer || submittingApprove) return;
    Keyboard.dismiss();

    const recQty = Number(receivedQtyInput.trim());
    if (
      receivedQtyInput.trim() === '' ||
      !Number.isInteger(recQty) ||
      recQty < 0
    ) {
      Alert.alert(
        'Invalid Received Quantity',
        'Please enter a valid non-negative received quantity.'
      );
      return;
    }

    const payload: Record<string, any> = {
      received_qty: recQty,
    };

    if (approveNotesInput.trim()) {
      payload.notes = approveNotesInput.trim();
    }

    try {
      setSubmittingApprove(true);
      await apiRequest(
        `/workflow/transfer/${encodeURIComponent(approvingTransfer.id)}/approve`,
        'POST',
        payload
      );
      setApprovingTransfer(null);
      await fetchTransfersAndOptions(false);
      Alert.alert('Transfer Approved', 'Transfer receipt processed.');
    } catch (err) {
      Alert.alert(
        'Approve Failed',
        err instanceof Error ? err.message : 'Could not approve transfer.'
      );
    } finally {
      setSubmittingApprove(false);
    }
  };

  // Reject Transfer (POST /workflow/transfer/{id}/reject)
  const openRejectModal = (item: TransferItem) => {
    setRejectingTransfer(item);
    setRejectNotesInput('');
  };

  const closeRejectModal = () => {
    if (submittingReject) return;
    Keyboard.dismiss();
    setRejectingTransfer(null);
  };

  const handleRejectSubmit = async () => {
    if (!rejectingTransfer || submittingReject) return;
    Keyboard.dismiss();

    const reason = rejectNotesInput.trim();
    if (!reason) {
      Alert.alert(
        'Reason Required',
        'Please enter a reason for rejecting this transfer.'
      );
      return;
    }

    try {
      setSubmittingReject(true);
      await apiRequest(
        `/workflow/transfer/${encodeURIComponent(rejectingTransfer.id)}/reject`,
        'POST',
        { notes: reason }
      );
      setRejectingTransfer(null);
      await fetchTransfersAndOptions(false);
      Alert.alert('Transfer Rejected', 'Transfer request was rejected.');
    } catch (err) {
      Alert.alert(
        'Reject Failed',
        err instanceof Error ? err.message : 'Could not reject transfer.'
      );
    } finally {
      setSubmittingReject(false);
    }
  };

  const getLocationLabel = (id: string, placeholder: string) => {
    if (!id) return placeholder;
    return locations.find((l) => l.id === id)?.name || placeholder;
  };

  const getVariantLabel = () => {
    if (!variantId) return 'Select variant';
    const v = variants.find((item) => item.id === variantId);
    if (!v) return 'Select variant';
    return v.sku ? `${v.name} (${v.sku})` : v.name;
  };

  const getUomLabel = () => {
    if (!uomId) return 'Optional (Base UoM)';
    const u = uoms.find((item) => item.id === uomId);
    if (!u) return 'Optional (Base UoM)';
    return u.abbreviation ? `${u.name} (${u.abbreviation})` : u.name;
  };

  return (
    <SafeAreaView style={styles.container}>
      <SectionHeader title="Inventory Pro" />

      <SectionHeading
        title="Transfers"
        subtitle="Initiate and manage inter-location transfer requests"
      />

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.scrollContent}
        keyboardShouldPersistTaps="handled"
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => fetchTransfersAndOptions(true)}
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
              placeholder="Search by ID, location, item, variant..."
              placeholderTextColor="#94A3B8"
              value={searchQuery}
              onChangeText={setSearchQuery}
            />
          </View>
        </View>

        {/* Horizontal Status Tabs */}
        <View style={styles.tabsWrapper}>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.tabsContainer}
          >
            {STATUS_TABS.map((status) => {
              const isActive = selectedStatus === status;

              return (
                <Pressable
                  key={status}
                  style={[
                    styles.statusTab,
                    isActive && styles.statusTabActive,
                  ]}
                  onPress={() => setSelectedStatus(status)}
                >
                  <Text
                    style={[
                      styles.statusTabText,
                      isActive && styles.statusTabTextActive,
                    ]}
                  >
                    {status}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>
        </View>

        {/* Transfer Cards */}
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
                onPress={() => fetchTransfersAndOptions()}
              >
                <Text style={styles.retryBtnText}>Retry</Text>
              </Pressable>
            </View>
          ) : filteredTransfers.length === 0 ? (
            <Text style={styles.emptyText}>
              {selectedStatus === 'All'
                ? 'No transfer requests found.'
                : `No transfers found under "${selectedStatus}".`}
            </Text>
          ) : (
            filteredTransfers.map((item) => {
              const badge = STATUS_BADGE_STYLES[item.status];
              const isRequested = item.status === 'Requested';
              const isPending = item.status === 'In Transit';

              return (
                <View key={item.id} style={styles.card}>
                  {/* Top Row: Product + Variant Chip + Status Badge */}
                  <View style={styles.cardTopRow}>
                    <View style={styles.cardTitleGroup}>
                      <View style={styles.productTitleRow}>
                        <Text style={styles.productName} numberOfLines={1}>
                          {item.productName}
                        </Text>
                        <View style={styles.variantChip}>
                          <Text style={styles.variantChipText}>
                            {item.variant}
                          </Text>
                        </View>
                      </View>

                      <Text style={styles.metaLine} numberOfLines={1}>
                        {item.shortId} · {item.createdBy}
                      </Text>
                    </View>

                    <View
                      style={[
                        styles.statusBadge,
                        { backgroundColor: badge.bg },
                      ]}
                    >
                      <Text
                        style={[styles.statusBadgeText, { color: badge.text }]}
                      >
                        {item.status}
                      </Text>
                    </View>
                  </View>

                  <View style={styles.divider} />

                  {/* 2-Column Date Row */}
                  <View style={styles.datesRow}>
                    <View style={styles.dateCol}>
                      <Text style={styles.dateLabel}>Ethiopian date</Text>
                      <View style={styles.ethiopianValues}>
                        <Text style={styles.dateValue}>
                          {item.ethiopianDay}
                        </Text>
                        <Text style={styles.dateValue}>
                          {item.ethiopianYear}
                        </Text>
                      </View>
                    </View>

                    <View style={styles.dateCol}>
                      <Text style={styles.dateLabel}>Created</Text>
                      <Text style={styles.dateValue}>{item.createdDate}</Text>
                    </View>
                  </View>

                  {/* Action Row */}
                  <View style={styles.actionsRow}>
                    <Pressable
                      style={({ pressed }) => [
                        styles.viewButton,
                        !isRequested && !isPending && { flex: 1 },
                        pressed && { opacity: 0.75 },
                      ]}
                      onPress={() => setViewingTransfer(item)}
                    >
                      <Text style={styles.viewButtonText}>View</Text>
                    </Pressable>

                    {isRequested && (
                      <Pressable
                        style={({ pressed }) => [
                          styles.confirmButton,
                          pressed && { opacity: 0.85 },
                        ]}
                        onPress={() => openFulfillModal(item)}
                      >
                        <Ionicons
                          name="cube-outline"
                          size={15}
                          color="#FFFFFF"
                        />
                        <Text style={styles.confirmButtonText}>Fulfill</Text>
                      </Pressable>
                    )}

                    {isPending && (
                      <Pressable
                        style={({ pressed }) => [
                          styles.confirmButton,
                          pressed && { opacity: 0.85 },
                        ]}
                        onPress={() => openApproveModal(item)}
                      >
                        <Ionicons
                          name="checkmark"
                          size={15}
                          color="#FFFFFF"
                        />
                        <Text style={styles.confirmButtonText}>Approve</Text>
                      </Pressable>
                    )}

                    {(isRequested || isPending) && (
                      <Pressable
                        style={({ pressed }) => [
                          styles.rejectButton,
                          pressed && { opacity: 0.75 },
                        ]}
                        onPress={() => openRejectModal(item)}
                      >
                        <Ionicons name="close" size={14} color="#DC2626" />
                        <Text style={styles.rejectButtonText}>Reject</Text>
                      </Pressable>
                    )}
                  </View>
                </View>
              );
            })
          )}
        </View>
      </ScrollView>

      {/* Reusable Floating Create Button */}
      <FloatingCreateButton title="Create Transfer" onPress={openCreateModal} />

      {/* Initiate Transfer Modal (POST /workflow/transfer/initiate) */}
      <Modal
        visible={createVisible}
        transparent
        animationType="fade"
        onRequestClose={closeCreateModal}
      >
        <KeyboardAvoidingView
          style={styles.createBackdrop}
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        >
          <TouchableWithoutFeedback onPress={Keyboard.dismiss}>
            <View style={{ flex: 1 }}>
              <ScrollView
                contentContainerStyle={styles.createScrollCenter}
                keyboardShouldPersistTaps="handled"
                showsVerticalScrollIndicator={false}
              >
                <View style={styles.createCard}>
                  <Text style={styles.createTitle}>Initiate Transfer</Text>

                  {/* Source Location (Optional for Storekeeper Requisition) */}
                  <Text style={styles.inputLabel}>
                    From Location (Optional for Requisition)
                  </Text>
                  <Pressable
                    style={styles.selectBox}
                    onPress={() =>
                      setActiveDropdown(
                        activeDropdown === 'from_location'
                          ? null
                          : 'from_location'
                      )
                    }
                    disabled={creating}
                  >
                    <Text
                      style={[
                        styles.selectText,
                        !fromLocationId && styles.placeholderText,
                      ]}
                      numberOfLines={1}
                    >
                      {getLocationLabel(
                        fromLocationId,
                        'None (Create Requisition)'
                      )}
                    </Text>
                    <Ionicons
                      name={
                        activeDropdown === 'from_location'
                          ? 'chevron-up'
                          : 'chevron-down'
                      }
                      size={16}
                      color="#64748B"
                    />
                  </Pressable>

                  {activeDropdown === 'from_location' && (
                    <ScrollView
                      style={styles.dropdownList}
                      nestedScrollEnabled
                      showsVerticalScrollIndicator={false}
                    >
                      <Pressable
                        style={styles.dropdownItem}
                        onPress={() => {
                          setFromLocationId('');
                          setActiveDropdown(null);
                        }}
                      >
                        <Text style={styles.dropdownItemText}>
                          None (Create Requisition)
                        </Text>
                      </Pressable>
                      {locations.map((loc) => (
                        <Pressable
                          key={loc.id}
                          style={[
                            styles.dropdownItem,
                            fromLocationId === loc.id &&
                              styles.dropdownItemSelected,
                          ]}
                          onPress={() => {
                            setFromLocationId(loc.id);
                            setActiveDropdown(null);
                          }}
                        >
                          <Text style={styles.dropdownItemText}>{loc.name}</Text>
                          {fromLocationId === loc.id && (
                            <Ionicons
                              name="checkmark"
                              size={16}
                              color="#2563EB"
                            />
                          )}
                        </Pressable>
                      ))}
                    </ScrollView>
                  )}

                  {/* Destination Location */}
                  <Text style={styles.inputLabel}>To Location *</Text>
                  <Pressable
                    style={styles.selectBox}
                    onPress={() =>
                      setActiveDropdown(
                        activeDropdown === 'to_location' ? null : 'to_location'
                      )
                    }
                    disabled={creating}
                  >
                    <Text
                      style={[
                        styles.selectText,
                        !toLocationId && styles.placeholderText,
                      ]}
                      numberOfLines={1}
                    >
                      {getLocationLabel(
                        toLocationId,
                        'Select destination location'
                      )}
                    </Text>
                    <Ionicons
                      name={
                        activeDropdown === 'to_location'
                          ? 'chevron-up'
                          : 'chevron-down'
                      }
                      size={16}
                      color="#64748B"
                    />
                  </Pressable>

                  {activeDropdown === 'to_location' && (
                    <ScrollView
                      style={styles.dropdownList}
                      nestedScrollEnabled
                      showsVerticalScrollIndicator={false}
                    >
                      {locations.map((loc) => (
                        <Pressable
                          key={loc.id}
                          style={[
                            styles.dropdownItem,
                            toLocationId === loc.id &&
                              styles.dropdownItemSelected,
                          ]}
                          onPress={() => {
                            setToLocationId(loc.id);
                            setActiveDropdown(null);
                          }}
                        >
                          <Text style={styles.dropdownItemText}>{loc.name}</Text>
                          {toLocationId === loc.id && (
                            <Ionicons
                              name="checkmark"
                              size={16}
                              color="#2563EB"
                            />
                          )}
                        </Pressable>
                      ))}
                    </ScrollView>
                  )}

                  {/* Product Variant */}
                  <Text style={styles.inputLabel}>Product Variant *</Text>
                  <Pressable
                    style={styles.selectBox}
                    onPress={() =>
                      setActiveDropdown(
                        activeDropdown === 'variant' ? null : 'variant'
                      )
                    }
                    disabled={creating}
                  >
                    <Text
                      style={[
                        styles.selectText,
                        !variantId && styles.placeholderText,
                      ]}
                      numberOfLines={1}
                    >
                      {getVariantLabel()}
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
                          style={[
                            styles.dropdownItem,
                            variantId === v.id && styles.dropdownItemSelected,
                          ]}
                          onPress={() => {
                            setVariantId(v.id);
                            setActiveDropdown(null);
                          }}
                        >
                          <Text style={styles.dropdownItemText}>
                            {v.sku ? `${v.name} (${v.sku})` : v.name}
                          </Text>
                          {variantId === v.id && (
                            <Ionicons
                              name="checkmark"
                              size={16}
                              color="#2563EB"
                            />
                          )}
                        </Pressable>
                      ))}
                    </ScrollView>
                  )}

                  {/* Quantity & Optional UoM */}
                  <View style={styles.twoColRow}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.inputLabel}>Quantity *</Text>
                      <TextInput
                        style={styles.modalInput}
                        placeholder="e.g. 50"
                        placeholderTextColor="#94A3B8"
                        keyboardType="numeric"
                        value={quantityInput}
                        onChangeText={setQuantityInput}
                        editable={!creating}
                        returnKeyType="next"
                      />
                    </View>

                    <View style={{ flex: 1.2 }}>
                      <Text style={styles.inputLabel}>Unit of Measure</Text>
                      <Pressable
                        style={styles.selectBox}
                        onPress={() =>
                          setActiveDropdown(
                            activeDropdown === 'uom' ? null : 'uom'
                          )
                        }
                        disabled={creating}
                      >
                        <Text
                          style={[
                            styles.selectText,
                            !uomId && styles.placeholderText,
                          ]}
                          numberOfLines={1}
                        >
                          {getUomLabel()}
                        </Text>
                        <Ionicons
                          name={
                            activeDropdown === 'uom'
                              ? 'chevron-up'
                              : 'chevron-down'
                          }
                          size={16}
                          color="#64748B"
                        />
                      </Pressable>
                    </View>
                  </View>

                  {activeDropdown === 'uom' && (
                    <ScrollView
                      style={styles.dropdownList}
                      nestedScrollEnabled
                      showsVerticalScrollIndicator={false}
                    >
                      <Pressable
                        style={styles.dropdownItem}
                        onPress={() => {
                          setUomId('');
                          setActiveDropdown(null);
                        }}
                      >
                        <Text style={styles.dropdownItemText}>
                          None (Base UoM)
                        </Text>
                      </Pressable>
                      {uoms.map((u) => (
                        <Pressable
                          key={u.id}
                          style={[
                            styles.dropdownItem,
                            uomId === u.id && styles.dropdownItemSelected,
                          ]}
                          onPress={() => {
                            setUomId(u.id);
                            setActiveDropdown(null);
                          }}
                        >
                          <Text style={styles.dropdownItemText}>
                            {u.abbreviation
                              ? `${u.name} (${u.abbreviation})`
                              : u.name}
                          </Text>
                          {uomId === u.id && (
                            <Ionicons
                              name="checkmark"
                              size={16}
                              color="#2563EB"
                            />
                          )}
                        </Pressable>
                      ))}
                    </ScrollView>
                  )}

                  {/* Ethiopian Date Picker */}
                  <EthiopianDatePicker
                    label="Ethiopian Date (Optional)"
                    placeholder="Select Ethiopian date (e.g. 2019-02-10)"
                    value={ethiopianDateInput}
                    onChange={setEthiopianDateInput}
                    defaultYear={2019}
                  />

                  {/* Notes */}
                  <Text style={styles.inputLabel}>Notes (Optional)</Text>
                  <TextInput
                    style={styles.modalInput}
                    placeholder="e.g. Restocking branch location"
                    placeholderTextColor="#94A3B8"
                    value={createNotesInput}
                    onChangeText={setCreateNotesInput}
                    editable={!creating}
                    returnKeyType="done"
                    onSubmitEditing={Keyboard.dismiss}
                  />

                  <Pressable
                    style={[styles.primaryBtn, creating && { opacity: 0.6 }]}
                    onPress={handleInitiateTransfer}
                    disabled={creating}
                  >
                    {creating ? (
                      <ActivityIndicator color="#FFFFFF" />
                    ) : (
                      <Text style={styles.primaryBtnText}>Submit Transfer</Text>
                    )}
                  </Pressable>

                  <Pressable
                    style={styles.cancelBtn}
                    onPress={closeCreateModal}
                    disabled={creating}
                  >
                    <Text style={styles.cancelBtnText}>Cancel</Text>
                  </Pressable>
                </View>
              </ScrollView>
            </View>
          </TouchableWithoutFeedback>
        </KeyboardAvoidingView>
      </Modal>

      {/* Fulfill Transfer Modal (POST /workflow/transfer/{id}/fulfill) */}
      <Modal
        visible={fulfillingTransfer !== null}
        transparent
        animationType="fade"
        onRequestClose={closeFulfillModal}
      >
        <KeyboardAvoidingView
          style={styles.createBackdrop}
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        >
          <View style={styles.createCard}>
            <Text style={styles.createTitle}>Fulfill Transfer Request</Text>

            <Text style={styles.inputLabel}>Source Location *</Text>
            <Pressable
              style={styles.selectBox}
              onPress={() => setFulfillLocationDropdownOpen((prev) => !prev)}
              disabled={submittingFulfill}
            >
              <Text
                style={[
                  styles.selectText,
                  !fulfillFromLocationId && styles.placeholderText,
                ]}
                numberOfLines={1}
              >
                {getLocationLabel(
                  fulfillFromLocationId,
                  'Select source location'
                )}
              </Text>
              <Ionicons
                name={
                  fulfillLocationDropdownOpen ? 'chevron-up' : 'chevron-down'
                }
                size={16}
                color="#64748B"
              />
            </Pressable>

            {fulfillLocationDropdownOpen && (
              <ScrollView
                style={styles.dropdownList}
                nestedScrollEnabled
                showsVerticalScrollIndicator={false}
              >
                {locations.map((loc) => (
                  <Pressable
                    key={loc.id}
                    style={[
                      styles.dropdownItem,
                      fulfillFromLocationId === loc.id &&
                        styles.dropdownItemSelected,
                    ]}
                    onPress={() => {
                      setFulfillFromLocationId(loc.id);
                      setFulfillLocationDropdownOpen(false);
                    }}
                  >
                    <Text style={styles.dropdownItemText}>{loc.name}</Text>
                    {fulfillFromLocationId === loc.id && (
                      <Ionicons name="checkmark" size={16} color="#2563EB" />
                    )}
                  </Pressable>
                ))}
              </ScrollView>
            )}

            <Text style={styles.inputLabel}>Quantity to Ship *</Text>
            <TextInput
              style={styles.modalInput}
              placeholder="e.g. 5"
              placeholderTextColor="#94A3B8"
              keyboardType="numeric"
              value={fulfillQuantityInput}
              onChangeText={setFulfillQuantityInput}
              editable={!submittingFulfill}
            />

            <Text style={styles.inputLabel}>Notes (Optional)</Text>
            <TextInput
              style={styles.modalInput}
              placeholder="Adjusted quantity based on availability"
              placeholderTextColor="#94A3B8"
              value={fulfillNotesInput}
              onChangeText={setFulfillNotesInput}
              editable={!submittingFulfill}
            />

            <Pressable
              style={[
                styles.primaryBtn,
                submittingFulfill && { opacity: 0.6 },
              ]}
              onPress={handleFulfillSubmit}
              disabled={submittingFulfill}
            >
              {submittingFulfill ? (
                <ActivityIndicator color="#FFFFFF" />
              ) : (
                <Text style={styles.primaryBtnText}>Confirm Fulfill</Text>
              )}
            </Pressable>

            <Pressable
              style={styles.cancelBtn}
              onPress={closeFulfillModal}
              disabled={submittingFulfill}
            >
              <Text style={styles.cancelBtnText}>Cancel</Text>
            </Pressable>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      {/* Approve Transfer Modal (POST /workflow/transfer/{id}/approve) */}
      <Modal
        visible={approvingTransfer !== null}
        transparent
        animationType="fade"
        onRequestClose={closeApproveModal}
      >
        <KeyboardAvoidingView
          style={styles.createBackdrop}
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        >
          <View style={styles.createCard}>
            <Text style={styles.createTitle}>Approve Stock Transfer</Text>
            <Text style={styles.helperNote}>
              Discrepancies greater than 5% will automatically trigger a
              Dispute status.
            </Text>

            <Text style={styles.inputLabel}>Received Quantity *</Text>
            <TextInput
              style={styles.modalInput}
              placeholder="e.g. 48"
              placeholderTextColor="#94A3B8"
              keyboardType="numeric"
              value={receivedQtyInput}
              onChangeText={setReceivedQtyInput}
              editable={!submittingApprove}
            />

            <Text style={styles.inputLabel}>Notes (Optional)</Text>
            <TextInput
              style={styles.modalInput}
              placeholder="e.g. 2 units missing, investigating"
              placeholderTextColor="#94A3B8"
              value={approveNotesInput}
              onChangeText={setApproveNotesInput}
              editable={!submittingApprove}
            />

            <Pressable
              style={[
                styles.primaryBtn,
                submittingApprove && { opacity: 0.6 },
              ]}
              onPress={handleApproveSubmit}
              disabled={submittingApprove}
            >
              {submittingApprove ? (
                <ActivityIndicator color="#FFFFFF" />
              ) : (
                <Text style={styles.primaryBtnText}>Approve Transfer</Text>
              )}
            </Pressable>

            <Pressable
              style={styles.cancelBtn}
              onPress={closeApproveModal}
              disabled={submittingApprove}
            >
              <Text style={styles.cancelBtnText}>Cancel</Text>
            </Pressable>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      {/* Reject Transfer Modal (POST /workflow/transfer/{id}/reject) */}
      <Modal
        visible={rejectingTransfer !== null}
        transparent
        animationType="fade"
        onRequestClose={closeRejectModal}
      >
        <KeyboardAvoidingView
          style={styles.createBackdrop}
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        >
          <View style={styles.createCard}>
            <Text style={styles.createTitle}>Reject Transfer Request</Text>

            <Text style={styles.inputLabel}>Rejection Reason *</Text>
            <TextInput
              style={styles.modalInput}
              placeholder="e.g. Insufficient stock at all locations"
              placeholderTextColor="#94A3B8"
              value={rejectNotesInput}
              onChangeText={setRejectNotesInput}
              editable={!submittingReject}
            />

            <Pressable
              style={[
                styles.rejectSubmitBtn,
                submittingReject && { opacity: 0.6 },
              ]}
              onPress={handleRejectSubmit}
              disabled={submittingReject}
            >
              {submittingReject ? (
                <ActivityIndicator color="#FFFFFF" />
              ) : (
                <Text style={styles.primaryBtnText}>Reject Transfer</Text>
              )}
            </Pressable>

            <Pressable
              style={styles.cancelBtn}
              onPress={closeRejectModal}
              disabled={submittingReject}
            >
              <Text style={styles.cancelBtnText}>Cancel</Text>
            </Pressable>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      {/* Transfer Details Modal */}
      <Modal
        visible={viewingTransfer !== null}
        transparent
        animationType="slide"
        onRequestClose={() => setViewingTransfer(null)}
      >
        <View style={styles.detailBackdrop}>
          <View style={styles.detailSheet}>
            <View style={styles.detailHeader}>
              <View style={{ flex: 1 }}>
                <Text style={styles.detailTitle}>Transfer Details</Text>
                <Text style={styles.detailSubId} numberOfLines={1}>
                  ID: {viewingTransfer?.id}
                </Text>
              </View>
              <Pressable
                style={styles.closeIconBtn}
                onPress={() => setViewingTransfer(null)}
              >
                <Ionicons name="close" size={20} color="#0F172A" />
              </Pressable>
            </View>

            {viewingTransfer && (
              <View style={styles.detailMetaCard}>
                <Text style={styles.detailRow}>
                  <Text style={styles.detailLabel}>Item: </Text>
                  {viewingTransfer.productName}
                </Text>
                <Text style={styles.detailRow}>
                  <Text style={styles.detailLabel}>Variant: </Text>
                  {viewingTransfer.variant}
                </Text>
                <Text style={styles.detailRow}>
                  <Text style={styles.detailLabel}>Quantity: </Text>
                  {viewingTransfer.quantity}
                </Text>
                <Text style={styles.detailRow}>
                  <Text style={styles.detailLabel}>Origin: </Text>
                  {viewingTransfer.origin || 'N/A'}
                </Text>
                <Text style={styles.detailRow}>
                  <Text style={styles.detailLabel}>Destination: </Text>
                  {viewingTransfer.destination || 'N/A'}
                </Text>
                <Text style={styles.detailRow}>
                  <Text style={styles.detailLabel}>Ethiopian Date: </Text>
                  {viewingTransfer.ethiopianDateRaw || 'N/A'}
                </Text>
                <Text style={styles.detailRow}>
                  <Text style={styles.detailLabel}>Created: </Text>
                  {viewingTransfer.createdDate}
                </Text>
                <Text style={styles.detailRow}>
                  <Text style={styles.detailLabel}>Status: </Text>
                  {viewingTransfer.rawStatus || viewingTransfer.status}
                </Text>
                {viewingTransfer.notes ? (
                  <Text style={styles.detailRow}>
                    <Text style={styles.detailLabel}>Notes: </Text>
                    {viewingTransfer.notes}
                  </Text>
                ) : null}
              </View>
            )}
          </View>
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
  tabsWrapper: {
    paddingHorizontal: 20,
    marginTop: 12,
  },
  tabsContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 14,
    padding: 6,
    gap: 6,
  },
  statusTab: {
    paddingVertical: 6,
    paddingHorizontal: 12,
    borderRadius: 999,
  },
  statusTabActive: {
    backgroundColor: '#2563EB',
  },
  statusTabText: {
    fontSize: 12,
    fontWeight: '500',
    color: '#64748B',
  },
  statusTabTextActive: {
    color: '#FFFFFF',
    fontWeight: '600',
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
    gap: 8,
  },
  cardTitleGroup: {
    flex: 1,
    gap: 4,
  },
  productTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  productName: {
    fontSize: 15,
    fontWeight: '700',
    color: '#0F172A',
    flexShrink: 1,
  },
  variantChip: {
    backgroundColor: '#E2E8F0',
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 999,
  },
  variantChipText: {
    fontSize: 10,
    fontWeight: '600',
    color: '#475569',
  },
  metaLine: {
    fontSize: 11,
    color: '#64748B',
  },
  statusBadge: {
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: 999,
  },
  statusBadgeText: {
    fontSize: 10,
    fontWeight: '600',
  },
  divider: {
    height: 1,
    backgroundColor: '#E2E8F0',
    marginVertical: 10,
  },
  datesRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  dateCol: {
    flex: 1,
    gap: 4,
  },
  dateLabel: {
    fontSize: 11,
    color: '#64748B',
  },
  ethiopianValues: {
    flexDirection: 'row',
    gap: 28,
  },
  dateValue: {
    fontSize: 14,
    fontWeight: '700',
    color: '#0F172A',
  },
  actionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 14,
    gap: 8,
  },
  viewButton: {
    backgroundColor: '#F1F5F9',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 8,
    paddingVertical: 7,
    paddingHorizontal: 14,
    alignItems: 'center',
  },
  viewButtonText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#334155',
  },
  confirmButton: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    backgroundColor: '#2563EB',
    borderRadius: 8,
    paddingVertical: 8,
    paddingHorizontal: 10,
  },
  confirmButtonText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#FFFFFF',
  },
  rejectButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    backgroundColor: '#FEE2E2',
    borderRadius: 8,
    paddingVertical: 7,
    paddingHorizontal: 12,
  },
  rejectButtonText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#DC2626',
  },
  createBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.45)',
    justifyContent: 'center',
    padding: 20,
  },
  createScrollCenter: {
    flexGrow: 1,
    justifyContent: 'center',
  },
  createCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 20,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  createTitle: {
    fontSize: 17,
    fontWeight: '700',
    color: '#0F172A',
    marginBottom: 10,
  },
  helperNote: {
    fontSize: 12,
    color: '#64748B',
    marginBottom: 12,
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
    maxHeight: 150,
    backgroundColor: '#F8FAFC',
    padding: 4,
  },
  dropdownItem: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 9,
    paddingHorizontal: 10,
    borderRadius: 8,
  },
  dropdownItemSelected: {
    backgroundColor: '#EFF6FF',
  },
  dropdownItemText: {
    fontSize: 13,
    color: '#0F172A',
    flex: 1,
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
  primaryBtn: {
    backgroundColor: '#2563EB',
    height: 42,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 4,
  },
  rejectSubmitBtn: {
    backgroundColor: '#DC2626',
    height: 42,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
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
  detailBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.45)',
    justifyContent: 'flex-end',
  },
  detailSheet: {
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    padding: 20,
  },
  detailHeader: {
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
  detailSubId: {
    fontSize: 11,
    color: '#64748B',
    marginTop: 2,
  },
  closeIconBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  detailMetaCard: {
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 12,
    padding: 12,
    gap: 6,
  },
  detailRow: {
    fontSize: 13,
    color: '#0F172A',
  },
  detailLabel: {
    fontWeight: '600',
    color: '#475569',
  },
});