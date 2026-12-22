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
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  RefreshControl,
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

type ApiRequestStatus =
  | 'APPROVED'
  | 'PENDING'
  | 'DRAFT'
  | 'PARTIAL'
  | 'FULFILLED'
  | 'DISPUTE'
  | 'REJECTED'
  | string;

type StatusFilter =
  | 'All'
  | 'Approved'
  | 'Pending'
  | 'Draft'
  | 'Partial'
  | 'Fulfilled'
  | 'Dispute';

type ReceiveLineItem = {
  id: string;
  request_id: string;
  variant: {
    id: string;
    name: string;
    sku: string;
    item_id: string;
    unit_of_measures?: {
      base_measurement?: { id: string; name: string };
      bulk_measurement?: { id: string; name: string };
    };
  };
  to_location_id: string;
  declared_qty: number;
  accepted_qty: number;
  damaged_qty: number;
  unit_cost: number;
  uom_id?: string;
  notes?: string;
};

type ReceiveRequestRecord = {
  id: string;
  organization_id: string;
  type: string;
  status: ApiRequestStatus;
  creator?: {
    id: string;
    name: string;
  };
  approver?: {
    id: string;
    name: string;
  };
  notes?: string;
  created_at: string;
  updated_at: string;
  approved_at?: string;
  to_location_id: string;
  to_location_name: string;
  supplier_id?: string;
  supplier_name?: string;
  ethiopian_date?: string;
  payment_status?: string;
  items: ReceiveLineItem[];
};

type LocationOption = {
  id: string;
  name: string;
};

type VariantOption = {
  id: string;
  name: string;
  sku: string;
  base_unit_id?: string;
  bulk_unit_id?: string;
};

type UomOption = {
  id: string;
  name: string;
  abbreviation?: string;
};

type SupplierOption = {
  id: string;
  name: string;
};

type DraftLineForm = {
  variant_id: string;
  uom_id: string;
  quantity: string;
  unit_cost: string;
  notes: string;
};

type FulfillLineForm = {
  request_item_id: string;
  label: string;
  sku: string;
  declared_qty: number;
  accepted_qty: string;
  damaged_qty: string;
  uom_id: string;
  notes: string;
};

const STATUS_OPTIONS: StatusFilter[] = [
  'All',
  'Approved',
  'Pending',
  'Draft',
  'Partial',
  'Fulfilled',
  'Dispute',
];

const STATUS_STYLES: Record<
  string,
  { bg: string; border: string; text: string; label: string }
> = {
  APPROVED: {
    bg: '#DCFCE7',
    border: '#86EFAC',
    text: '#166534',
    label: 'Approved',
  },
  FULFILLED: {
    bg: '#DBEAFE',
    border: '#93C5FD',
    text: '#1D4ED8',
    label: 'Fulfilled',
  },
  PARTIAL: {
    bg: '#FFEDD5',
    border: '#FDBA74',
    text: '#9A3412',
    label: 'Partial',
  },
  DRAFT: {
    bg: '#E2E8F0',
    border: '#CBD5E1',
    text: '#334155',
    label: 'Draft',
  },
  PENDING: {
    bg: '#FEF9C3',
    border: '#FDE047',
    text: '#854D0E',
    label: 'Pending',
  },
  DISPUTE: {
    bg: '#F3E8FF',
    border: '#D8B4FE',
    text: '#6B21A8',
    label: 'Dispute',
  },
  REJECTED: {
    bg: '#FEE2E2',
    border: '#FCA5A5',
    text: '#991B1B',
    label: 'Rejected',
  },
};

export default function ReceiveRequestsScreen() {
  const insets = useSafeAreaInsets();
  const { openCreate } = useLocalSearchParams<{ openCreate?: string }>();
  const handledOpenCreateRef = useRef(false);

  const [requests, setRequests] = useState<ReceiveRequestRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');

  const [selectedStatus, setSelectedStatus] = useState<StatusFilter>('All');
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [viewingRequest, setViewingRequest] =
    useState<ReceiveRequestRecord | null>(null);

  // CREATE / EDIT DRAFT MODAL STATE
  const [createVisible, setCreateVisible] = useState(false);
  const [editingDraftId, setEditingDraftId] = useState<string | null>(null);
  const [loadingOptions, setLoadingOptions] = useState(false);
  const [submittingMode, setSubmittingMode] = useState<
    'draft' | 'initiate' | null
  >(null);

  const [locations, setLocations] = useState<LocationOption[]>([]);
  const [variants, setVariants] = useState<VariantOption[]>([]);
  const [uoms, setUoms] = useState<UomOption[]>([]);
  const [suppliers, setSuppliers] = useState<SupplierOption[]>([]);

  const [locationId, setLocationId] = useState('');
  const [supplierId, setSupplierId] = useState('');
  const [paymentStatus, setPaymentStatus] = useState<'PAID' | 'CREDIT'>('PAID');
  const [ethiopianDate, setEthiopianDate] = useState('');
  const [requestNotes, setRequestNotes] = useState('');
  const [lines, setLines] = useState<DraftLineForm[]>([
    { variant_id: '', uom_id: '', quantity: '', unit_cost: '', notes: '' },
  ]);

  // Active picker inside Create/Edit Draft Modal
  const [activePicker, setActivePicker] = useState<
    | { type: 'location' }
    | { type: 'supplier' }
    | { type: 'variant'; lineIndex: number }
    | { type: 'uom'; lineIndex: number }
    | null
  >(null);

  // FULFILL MODAL STATE (POST /workflow/receive/{id}/fulfill)
  const [fulfillTarget, setFulfillTarget] =
    useState<ReceiveRequestRecord | null>(null);
  const [fulfillLines, setFulfillLines] = useState<FulfillLineForm[]>([]);
  const [openFulfillUomIndex, setOpenFulfillUomIndex] = useState<number | null>(
    null
  );
  const [submittingFulfill, setSubmittingFulfill] = useState(false);

  // APPROVE MODAL STATE (POST /workflow/receive/{id}/approve)
  const [approveTarget, setApproveTarget] =
    useState<ReceiveRequestRecord | null>(null);
  const [approveNotes, setApproveNotes] = useState('');
  const [submittingApprove, setSubmittingApprove] = useState(false);

  const fetchUomsList = useCallback(async () => {
    try {
      const uomRes = await apiRequest('/items/uom', 'GET');
      if (Array.isArray(uomRes?.data)) {
        setUoms(uomRes.data);
      }
    } catch {
      // Keep existing UOM options if unavailable
    }
  }, []);

  const fetchReceiveRequests = useCallback(
    async (isRefresh = false) => {
      try {
        if (isRefresh) {
          setRefreshing(true);
        } else {
          setLoading(true);
        }
        setError('');

        const endpoint =
          selectedStatus === 'All'
            ? '/workflow/receive'
            : `/workflow/receive?status=${encodeURIComponent(
                selectedStatus.toUpperCase()
              )}`;

        const response = await apiRequest(endpoint, 'GET');
        const data = response?.data;

        if (Array.isArray(data)) {
          setRequests(data);
        } else {
          setRequests([]);
        }
      } catch (err) {
        setError(
          err instanceof Error
            ? err.message
            : 'Could not load receive requests.'
        );
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [selectedStatus]
  );

  useEffect(() => {
    fetchReceiveRequests();
  }, [fetchReceiveRequests]);

  // Fetch dropdown dependencies when opening Create/Edit form
  const loadCreateDependencies = useCallback(async () => {
    try {
      setLoadingOptions(true);

      const [locRes, varRes, uomRes, supRes] = await Promise.allSettled([
        apiRequest('/storage-points', 'GET'),
        apiRequest('/items/variants', 'GET'),
        apiRequest('/items/uom', 'GET'),
        apiRequest('/suppliers', 'GET'),
      ]);

      if (locRes.status === 'fulfilled') {
        const payload = locRes.value?.data;
        const list = Array.isArray(payload?.data)
          ? payload.data
          : Array.isArray(payload)
            ? payload
            : [];

        setLocations(
          list.map((l: any) => ({
            id: l.id,
            name: l.name || 'Unnamed Location',
          }))
        );
      }

      if (varRes.status === 'fulfilled' && Array.isArray(varRes.value?.data)) {
        setVariants(
          varRes.value.data.map((v: any) => ({
            id: v.variant_id || v.id,
            name: (v.name || 'Unnamed Variant').trim(),
            sku: v.sku || '',
            base_unit_id: v.base_unit,
            bulk_unit_id: v.bulk_unit,
          }))
        );
      }

      if (uomRes.status === 'fulfilled' && Array.isArray(uomRes.value?.data)) {
        setUoms(uomRes.value.data);
      }

      const supplierMap = new Map<string, SupplierOption>();
      if (supRes.status === 'fulfilled' && Array.isArray(supRes.value?.data)) {
        supRes.value.data.forEach((s: any) => {
          if (s?.id && s?.name) {
            supplierMap.set(s.id, { id: s.id, name: s.name });
          }
        });
      }
      requests.forEach((r) => {
        if (r.supplier_id && r.supplier_name) {
          supplierMap.set(r.supplier_id, {
            id: r.supplier_id,
            name: r.supplier_name,
          });
        }
      });
      setSuppliers(Array.from(supplierMap.values()));
    } finally {
      setLoadingOptions(false);
    }
  }, [requests]);

  const openCreateModal = useCallback(() => {
    setEditingDraftId(null);
    setLocationId('');
    setSupplierId('');
    setPaymentStatus('PAID');
    setEthiopianDate('');
    setRequestNotes('');
    setLines([
      { variant_id: '', uom_id: '', quantity: '', unit_cost: '', notes: '' },
    ]);
    setActivePicker(null);
    setCreateVisible(true);
    void loadCreateDependencies();
  }, [loadCreateDependencies]);

  const openEditDraftModal = useCallback(
    (req: ReceiveRequestRecord) => {
      setViewingRequest(null);
      setEditingDraftId(req.id);
      setLocationId(req.to_location_id || '');
      setSupplierId(req.supplier_id || '');
      setPaymentStatus(
        req.payment_status?.toUpperCase() === 'CREDIT' ? 'CREDIT' : 'PAID'
      );
      setEthiopianDate(req.ethiopian_date || '');
      setRequestNotes(req.notes || '');

      const mappedLines: DraftLineForm[] =
        Array.isArray(req.items) && req.items.length > 0
          ? req.items.map((line) => ({
              variant_id: line.variant?.id || '',
              uom_id: line.uom_id || '',
              quantity: String(line.declared_qty ?? ''),
              unit_cost: String(line.unit_cost ?? ''),
              notes: line.notes || '',
            }))
          : [
              {
                variant_id: '',
                uom_id: '',
                quantity: '',
                unit_cost: '',
                notes: '',
              },
            ];

      setLines(mappedLines);
      setActivePicker(null);
      setCreateVisible(true);
      void loadCreateDependencies();
    },
    [loadCreateDependencies]
  );

  useEffect(() => {
    if (openCreate === '1' && !handledOpenCreateRef.current) {
      handledOpenCreateRef.current = true;
      openCreateModal();
    } else if (openCreate !== '1') {
      handledOpenCreateRef.current = false;
    }
  }, [openCreate, openCreateModal]);

  const closeCreateModal = () => {
    if (submittingMode !== null) return;
    setCreateVisible(false);
    setEditingDraftId(null);
    setActivePicker(null);
  };

  const addLine = () => {
    setLines((prev) => [
      ...prev,
      { variant_id: '', uom_id: '', quantity: '', unit_cost: '', notes: '' },
    ]);
  };

  const removeLine = (index: number) => {
    if (lines.length <= 1) return;
    setLines((prev) => prev.filter((_, i) => i !== index));
    setActivePicker(null);
  };

  const updateLine = (
    index: number,
    field: keyof DraftLineForm,
    value: string
  ) => {
    setLines((prev) =>
      prev.map((line, i) => (i === index ? { ...line, [field]: value } : line))
    );
  };

  // POST /workflow/receive/draft, PUT /workflow/receive/{id}/draft, or POST /workflow/receive/initiate
  const handleSubmitReceipt = async (mode: 'draft' | 'initiate') => {
    if (mode === 'initiate') {
      if (!locationId) {
        Alert.alert(
          'Missing Location',
          'Please select a destination location.'
        );
        return;
      }

      if (paymentStatus === 'CREDIT' && !supplierId) {
        Alert.alert(
          'Supplier Required',
          'A supplier is required when payment status is CREDIT.'
        );
        return;
      }
    }

    const formattedLines: {
      variant_id: string;
      quantity: number;
      unit_cost: number;
      uom_id?: string;
      notes?: string;
    }[] = [];

    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      if (!line.variant_id) {
        Alert.alert(
          'Missing Variant',
          `Please select a product variant for Line ${i + 1}.`
        );
        return;
      }

      const qty = Number(line.quantity);
      if (!Number.isInteger(qty) || qty <= 0) {
        Alert.alert(
          'Invalid Quantity',
          `Enter a positive whole number for Line ${i + 1} quantity.`
        );
        return;
      }

      const cost = line.unit_cost.trim() === '' ? 0 : Number(line.unit_cost);
      if (!Number.isFinite(cost) || cost < 0) {
        Alert.alert(
          'Invalid Unit Cost',
          `Enter a valid unit cost for Line ${i + 1}.`
        );
        return;
      }

      const payloadLine: {
        variant_id: string;
        quantity: number;
        unit_cost: number;
        uom_id?: string;
        notes?: string;
      } = {
        variant_id: line.variant_id,
        quantity: qty,
        unit_cost: cost,
      };

      if (line.uom_id) {
        payloadLine.uom_id = line.uom_id;
      }
      if (line.notes.trim()) {
        payloadLine.notes = line.notes.trim();
      }

      formattedLines.push(payloadLine);
    }

    const payload: Record<string, any> = {
      lines: formattedLines,
    };

    if (locationId) {
      payload.location_id = locationId;
    }
    if (paymentStatus) {
      payload.payment_status = paymentStatus;
    }
    if (supplierId) {
      payload.supplier_id = supplierId;
    }
    if (ethiopianDate.trim()) {
      payload.ethiopian_date = ethiopianDate.trim();
    }
    if (requestNotes.trim()) {
      payload.notes = requestNotes.trim();
    }
    if (mode === 'initiate' && editingDraftId) {
      payload.draft_id = editingDraftId;
    }

    const isUpdatingDraft = mode === 'draft' && !!editingDraftId;
    const endpoint = isUpdatingDraft
      ? `/workflow/receive/${encodeURIComponent(editingDraftId)}/draft`
      : mode === 'draft'
        ? '/workflow/receive/draft'
        : '/workflow/receive/initiate';
    const method = isUpdatingDraft ? 'PUT' : 'POST';

    try {
      setSubmittingMode(mode);
      await apiRequest(endpoint, method, payload);

      setCreateVisible(false);
      setEditingDraftId(null);
      await fetchReceiveRequests(false);

      Alert.alert(
        'Success',
        mode === 'draft'
          ? isUpdatingDraft
            ? 'Draft updated successfully!'
            : 'Receive request saved as draft!'
          : 'Receive request initiated successfully!'
      );
    } catch (err) {
      Alert.alert(
        mode === 'draft' ? 'Save Draft Failed' : 'Submission Failed',
        err instanceof Error
          ? err.message
          : 'Could not process receive request.'
      );
    } finally {
      setSubmittingMode(null);
    }
  };

  // FULFILL STOCK RECEIPT (POST /workflow/receive/{id}/fulfill)
  const openFulfillModal = (req: ReceiveRequestRecord) => {
    setViewingRequest(null);
    setOpenFulfillUomIndex(null);
    setFulfillTarget(req);
    setFulfillLines(
      (req.items || []).map((line) => ({
        request_item_id: line.id,
        label: line.variant?.name?.trim() || 'Variant',
        sku: line.variant?.sku || '',
        declared_qty: line.declared_qty ?? 0,
        accepted_qty: String(line.declared_qty ?? 0),
        damaged_qty: '0',
        uom_id:
          line.uom_id ||
          line.variant?.unit_of_measures?.base_measurement?.id ||
          '',
        notes: line.notes || '',
      }))
    );
    void fetchUomsList();
  };

  const updateFulfillLine = (
    index: number,
    field: 'accepted_qty' | 'damaged_qty' | 'uom_id' | 'notes',
    value: string
  ) => {
    setFulfillLines((prev) =>
      prev.map((item, i) => (i === index ? { ...item, [field]: value } : item))
    );
  };

  const handleSubmitFulfill = async () => {
    if (!fulfillTarget) return;

    const formattedLines: {
      request_item_id: string;
      accepted_qty: number;
      damaged_qty: number;
      uom_id?: string;
      notes?: string;
    }[] = [];

    for (let i = 0; i < fulfillLines.length; i++) {
      const fl = fulfillLines[i];
      const accepted = Number(fl.accepted_qty);
      const damaged = Number(fl.damaged_qty);

      if (!Number.isInteger(accepted) || accepted < 0) {
        Alert.alert(
          'Invalid Accepted Qty',
          `Enter a valid non-negative whole number for "${fl.label}" accepted quantity.`
        );
        return;
      }

      if (!Number.isInteger(damaged) || damaged < 0) {
        Alert.alert(
          'Invalid Damaged Qty',
          `Enter a valid non-negative whole number for "${fl.label}" damaged quantity.`
        );
        return;
      }

      const entry: {
        request_item_id: string;
        accepted_qty: number;
        damaged_qty: number;
        uom_id?: string;
        notes?: string;
      } = {
        request_item_id: fl.request_item_id,
        accepted_qty: accepted,
        damaged_qty: damaged,
      };

      if (fl.uom_id) {
        entry.uom_id = fl.uom_id;
      }
      if (fl.notes.trim()) {
        entry.notes = fl.notes.trim();
      }

      formattedLines.push(entry);
    }

    try {
      setSubmittingFulfill(true);
      await apiRequest(
        `/workflow/receive/${encodeURIComponent(fulfillTarget.id)}/fulfill`,
        'POST',
        { lines: formattedLines }
      );

      setFulfillTarget(null);
      setFulfillLines([]);
      setOpenFulfillUomIndex(null);
      await fetchReceiveRequests(false);

      Alert.alert(
        'Fulfilled',
        'Stock receipt fulfilled. You can now review and approve it.'
      );
    } catch (err) {
      Alert.alert(
        'Fulfill Failed',
        err instanceof Error
          ? err.message
          : 'Could not fulfill stock receipt.'
      );
    } finally {
      setSubmittingFulfill(false);
    }
  };

  // APPROVE STOCK RECEIPT (POST /workflow/receive/{id}/approve)
  const openApproveModal = (req: ReceiveRequestRecord) => {
    setViewingRequest(null);
    setApproveTarget(req);
    setApproveNotes('');
  };

  const handleConfirmApprove = async () => {
    if (!approveTarget) return;

    try {
      setSubmittingApprove(true);
      const body = approveNotes.trim() ? { notes: approveNotes.trim() } : {};
      await apiRequest(
        `/workflow/receive/${encodeURIComponent(approveTarget.id)}/approve`,
        'POST',
        body
      );

      setApproveTarget(null);
      setApproveNotes('');
      await fetchReceiveRequests(false);

      Alert.alert(
        'Approved',
        'Stock receipt approved and stock batches created.'
      );
    } catch (err) {
      Alert.alert(
        'Approval Failed',
        err instanceof Error
          ? err.message
          : 'Could not approve stock receipt.'
      );
    } finally {
      setSubmittingApprove(false);
    }
  };

  const totalCount = requests.length;
  const pendingCount = useMemo(
    () =>
      requests.filter((r) => r.status?.toUpperCase() === 'PENDING').length,
    [requests]
  );
  const disputeCount = useMemo(
    () =>
      requests.filter((r) => r.status?.toUpperCase() === 'DISPUTE').length,
    [requests]
  );

  const formatDate = (isoString?: string) => {
    if (!isoString) return 'N/A';
    const d = new Date(isoString);
    if (Number.isNaN(d.getTime())) return isoString;
    return `${d.getMonth() + 1}/${d.getDate()}/${d.getFullYear()}`;
  };

  const getBadgeStyle = (status: ApiRequestStatus) => {
    const key = (status || '').toUpperCase();
    return (
      STATUS_STYLES[key] || {
        bg: '#E2E8F0',
        border: '#CBD5E1',
        text: '#334155',
        label: status || 'Unknown',
      }
    );
  };

  const getLocationName = (locId: string) =>
    locations.find((l) => l.id === locId)?.name || 'Select destination location';

  const getSupplierName = (supId: string) =>
    suppliers.find((s) => s.id === supId)?.name || 'Select supplier (optional)';

  const getVariantLabel = (varId: string) => {
    const v = variants.find((item) => item.id === varId);
    if (!v) return 'Select variant';
    return v.sku ? `${v.name} (${v.sku})` : v.name;
  };

  const getUomLabel = (uomId: string) => {
    if (!uomId) return 'Piece (Base)';
    const u = uoms.find((item) => item.id === uomId);
    if (!u) return 'Piece (Base)';
    return u.abbreviation ? `${u.name} (${u.abbreviation})` : u.name;
  };

  const isSubmitting = submittingMode !== null;

  const canFulfillRequest = (status?: string) => {
    const s = (status || '').toUpperCase();
    return s === 'PENDING' || s === 'PARTIAL';
  };

  const canApproveRequest = (status?: string) => {
    const s = (status || '').toUpperCase();
    return s === 'FULFILLED' || s === 'DISPUTE';
  };

  const isDraftRequest = (status?: string) =>
    (status || '').toUpperCase() === 'DRAFT';

  return (
    <SafeAreaView style={styles.container}>
      <SectionHeader title="Inventory Pro" />

      <SectionHeading
        title="Receive requests"
        subtitle="Review and manage stock receipt requests."
      />

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.scrollContent}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => fetchReceiveRequests(true)}
            tintColor="#2563EB"
          />
        }
      >
        {/* 3-Card KPI Strip */}
        <View style={styles.kpiRow}>
          <View style={styles.kpiCard}>
            <Text style={styles.kpiValue}>{totalCount}</Text>
            <Text style={styles.kpiLabel}>Total</Text>
          </View>

          <View style={styles.kpiCard}>
            <Text style={styles.kpiValue}>{pendingCount}</Text>
            <Text style={styles.kpiLabel}>Pending</Text>
          </View>

          <View style={styles.kpiCard}>
            <Text style={styles.kpiValue}>{disputeCount}</Text>
            <Text style={styles.kpiLabel}>Dispute</Text>
          </View>
        </View>

        {/* Status Dropdown Selector */}
        <View style={styles.filterSection}>
          <Pressable
            style={styles.dropdownTrigger}
            onPress={() => setDropdownOpen(true)}
          >
            <Text style={styles.dropdownTriggerText}>{selectedStatus}</Text>
            <Ionicons name="chevron-down" size={16} color="#0F172A" />
          </Pressable>
        </View>

        {/* Request Cards List */}
        <View style={styles.listSection}>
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
                onPress={() => fetchReceiveRequests()}
              >
                <Text style={styles.retryBtnText}>Retry</Text>
              </Pressable>
            </View>
          ) : requests.length === 0 ? (
            <Text style={styles.emptyText}>
              No receive requests found for "{selectedStatus}".
            </Text>
          ) : (
            requests.map((item) => {
              const badge = getBadgeStyle(item.status);
              const lineItems = Array.isArray(item.items) ? item.items : [];
              const firstLine = lineItems[0];
              const extraCount = lineItems.length - 1;

              const primaryTitle = firstLine?.variant?.name
                ? firstLine.variant.name.trim()
                : 'Stock Receipt';

              const variantSubtitle =
                extraCount > 0
                  ? `${firstLine?.variant?.sku || 'Line 1'} · +${extraCount} more`
                  : firstLine?.variant?.sku || `${lineItems.length} item(s)`;

              return (
                <View key={item.id} style={styles.requestCard}>
                  {/* Top Row: Short Request ID + Status Pill */}
                  <View style={styles.cardTopRow}>
                    <Text style={styles.requestCode}>
                      {item.id.slice(0, 8)}...
                    </Text>

                    <View
                      style={[
                        styles.statusBadge,
                        {
                          backgroundColor: badge.bg,
                          borderColor: badge.border,
                        },
                      ]}
                    >
                      <Text
                        style={[styles.statusBadgeText, { color: badge.text }]}
                      >
                        {badge.label}
                      </Text>
                    </View>
                  </View>

                  {/* Primary Variant & SKU / Line Count */}
                  <View style={styles.productRow}>
                    <Text style={styles.productName} numberOfLines={1}>
                      {primaryTitle}
                    </Text>
                    <Text style={styles.variantText} numberOfLines={1}>
                      ({variantSubtitle})
                    </Text>
                  </View>

                  {/* Location & Supplier */}
                  <Text style={styles.locationMeta} numberOfLines={1}>
                    To {item.to_location_name || 'N/A'}
                    {item.supplier_name ? ` · From ${item.supplier_name}` : ''}
                  </Text>

                  {/* Created By & Date */}
                  <Text style={styles.metaText} numberOfLines={1}>
                    Created by {item.creator?.name || 'Unknown'} on{' '}
                    {formatDate(item.created_at)}
                  </Text>

                  {/* Card Actions */}
                  <View style={styles.cardActionsRow}>
                    <Pressable
                      style={({ pressed }) => [
                        styles.viewButton,
                        { flex: 1 },
                        pressed && { opacity: 0.75 },
                      ]}
                      onPress={() => setViewingRequest(item)}
                    >
                      <Text style={styles.viewButtonText}>View</Text>
                    </Pressable>

                    {isDraftRequest(item.status) && (
                      <Pressable
                        style={({ pressed }) => [
                          styles.secondaryActionBtn,
                          pressed && { opacity: 0.75 },
                        ]}
                        onPress={() => openEditDraftModal(item)}
                      >
                        <Text style={styles.secondaryActionText}>Edit</Text>
                      </Pressable>
                    )}

                    {canFulfillRequest(item.status) && (
                      <Pressable
                        style={({ pressed }) => [
                          styles.primaryActionBtn,
                          pressed && { opacity: 0.75 },
                        ]}
                        onPress={() => openFulfillModal(item)}
                      >
                        <Ionicons
                          name="clipboard-outline"
                          size={15}
                          color="#FFFFFF"
                        />
                        <Text style={styles.primaryActionText}>Fulfill</Text>
                      </Pressable>
                    )}

                    {canApproveRequest(item.status) && (
                      <Pressable
                        style={({ pressed }) => [
                          styles.approveActionBtn,
                          pressed && { opacity: 0.75 },
                        ]}
                        onPress={() => openApproveModal(item)}
                      >
                        <Ionicons
                          name="checkmark-circle-outline"
                          size={15}
                          color="#FFFFFF"
                        />
                        <Text style={styles.primaryActionText}>Approve</Text>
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
      <FloatingCreateButton title="Create New" onPress={openCreateModal} />

      {/* Status Filter Modal */}
      <Modal
        visible={dropdownOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setDropdownOpen(false)}
      >
        <Pressable
          style={styles.modalBackdrop}
          onPress={() => setDropdownOpen(false)}
        >
          <View style={styles.modalSheet}>
            <Text style={styles.modalTitle}>Filter by Status</Text>

            {STATUS_OPTIONS.map((status) => {
              const isSelected = selectedStatus === status;

              return (
                <Pressable
                  key={status}
                  style={[
                    styles.modalOption,
                    isSelected && styles.modalOptionSelected,
                  ]}
                  onPress={() => {
                    setSelectedStatus(status);
                    setDropdownOpen(false);
                  }}
                >
                  <Text
                    style={[
                      styles.modalOptionText,
                      isSelected && styles.modalOptionTextSelected,
                    ]}
                  >
                    {status}
                  </Text>
                  {isSelected && (
                    <Ionicons name="checkmark" size={18} color="#2563EB" />
                  )}
                </Pressable>
              );
            })}
          </View>
        </Pressable>
      </Modal>

      {/* Request Detail Modal */}
      <Modal
        visible={viewingRequest !== null}
        transparent
        animationType="slide"
        onRequestClose={() => setViewingRequest(null)}
      >
        <View style={styles.detailBackdrop}>
          <View style={styles.detailSheet}>
            <View style={styles.detailHeader}>
              <View style={{ flex: 1 }}>
                <Text style={styles.detailTitle}>Receive Request Detail</Text>
                <Text style={styles.detailSubId} numberOfLines={1}>
                  ID: {viewingRequest?.id}
                </Text>
              </View>
              <Pressable
                style={styles.closeIconBtn}
                onPress={() => setViewingRequest(null)}
              >
                <Ionicons name="close" size={20} color="#0F172A" />
              </Pressable>
            </View>

            {viewingRequest && (
              <ScrollView
                showsVerticalScrollIndicator={false}
                contentContainerStyle={{ gap: 10, paddingBottom: 12 }}
              >
                <View style={styles.detailMetaCard}>
                  <Text style={styles.detailMetaRow}>
                    <Text style={styles.detailMetaLabel}>Status: </Text>
                    {viewingRequest.status}
                  </Text>
                  <Text style={styles.detailMetaRow}>
                    <Text style={styles.detailMetaLabel}>Location: </Text>
                    {viewingRequest.to_location_name || 'N/A'}
                  </Text>
                  <Text style={styles.detailMetaRow}>
                    <Text style={styles.detailMetaLabel}>Supplier: </Text>
                    {viewingRequest.supplier_name || 'N/A'}
                  </Text>
                  <Text style={styles.detailMetaRow}>
                    <Text style={styles.detailMetaLabel}>Payment: </Text>
                    {viewingRequest.payment_status || 'N/A'}
                  </Text>
                  <Text style={styles.detailMetaRow}>
                    <Text style={styles.detailMetaLabel}>Ethiopian Date: </Text>
                    {viewingRequest.ethiopian_date || 'N/A'}
                  </Text>
                  {viewingRequest.notes ? (
                    <Text style={styles.detailMetaRow}>
                      <Text style={styles.detailMetaLabel}>Notes: </Text>
                      {viewingRequest.notes}
                    </Text>
                  ) : null}
                </View>

                <Text style={styles.detailSectionHeading}>
                  Line Items ({viewingRequest.items?.length ?? 0})
                </Text>

                {(viewingRequest.items || []).map((line) => (
                  <View key={line.id} style={styles.lineItemCard}>
                    <View style={styles.lineItemTop}>
                      <Text style={styles.lineItemName}>
                        {line.variant?.name?.trim() || 'Variant'}
                      </Text>
                      <Text style={styles.lineItemCost}>
                        ETB {line.unit_cost.toLocaleString()}
                      </Text>
                    </View>
                    <Text style={styles.lineItemSku}>
                      SKU: {line.variant?.sku || 'N/A'}
                    </Text>
                    <Text style={styles.lineItemQty}>
                      Declared: {line.declared_qty} · Accepted:{' '}
                      {line.accepted_qty} · Damaged: {line.damaged_qty}
                    </Text>
                  </View>
                ))}

                {isDraftRequest(viewingRequest.status) && (
                  <Pressable
                    style={styles.detailSecondaryBtn}
                    onPress={() => openEditDraftModal(viewingRequest)}
                  >
                    <Text style={styles.secondaryActionText}>Edit Draft</Text>
                  </Pressable>
                )}

                {canFulfillRequest(viewingRequest.status) && (
                  <Pressable
                    style={styles.detailPrimaryBtn}
                    onPress={() => openFulfillModal(viewingRequest)}
                  >
                    <Text style={styles.primaryActionText}>Fulfill</Text>
                  </Pressable>
                )}

                {canApproveRequest(viewingRequest.status) && (
                  <Pressable
                    style={styles.detailApproveBtn}
                    onPress={() => openApproveModal(viewingRequest)}
                  >
                    <Text style={styles.primaryActionText}>Approve</Text>
                  </Pressable>
                )}
              </ScrollView>
            )}
          </View>
        </View>
      </Modal>

      {/* FULFILL STOCK RECEIPT MODAL (POST /workflow/receive/{id}/fulfill) */}
      <Modal
        visible={fulfillTarget !== null}
        transparent
        animationType="fade"
        onRequestClose={() => {
          if (!submittingFulfill) {
            setFulfillTarget(null);
            setOpenFulfillUomIndex(null);
          }
        }}
      >
        <KeyboardAvoidingView
          style={styles.dialogBackdrop}
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        >
          <View style={styles.dialogBox}>
            {/* Header */}
            <View style={styles.dialogHeader}>
              <Text style={styles.dialogTitle}>Fulfill stock receipt</Text>
              <Pressable
                hitSlop={10}
                onPress={() => {
                  if (!submittingFulfill) {
                    setFulfillTarget(null);
                    setOpenFulfillUomIndex(null);
                  }
                }}
              >
                <Ionicons name="close" size={20} color="#475569" />
              </Pressable>
            </View>

            <ScrollView
              showsVerticalScrollIndicator={false}
              keyboardShouldPersistTaps="handled"
              nestedScrollEnabled
              contentContainerStyle={{ gap: 12, paddingBottom: 6 }}
            >
              {/* Meta Summary Strip */}
              <View style={styles.metaStripCard}>
                <View style={styles.metaStripCell}>
                  <Text style={styles.metaStripLabel}>LOCATION</Text>
                  <Text style={styles.metaStripValue} numberOfLines={1}>
                    {fulfillTarget?.to_location_name || 'N/A'}
                  </Text>
                </View>
                <View style={styles.metaStripCell}>
                  <Text style={styles.metaStripLabel}>SUPPLIER</Text>
                  <Text style={styles.metaStripValue} numberOfLines={1}>
                    {fulfillTarget?.supplier_name || '—'}
                  </Text>
                </View>
                <View style={styles.metaStripCell}>
                  <Text style={styles.metaStripLabel}>ETHIOPIAN DATE</Text>
                  <Text style={styles.metaStripValue} numberOfLines={1}>
                    {fulfillTarget?.ethiopian_date || '—'}
                  </Text>
                </View>
                <View style={styles.metaStripCell}>
                  <Text style={styles.metaStripLabel}>PAYMENT</Text>
                  <Text style={styles.metaStripValue} numberOfLines={1}>
                    {fulfillTarget?.payment_status || 'PAID'}
                  </Text>
                </View>
              </View>

              <Text style={styles.dialogHelperText}>
                Record the actual quantities received for each item below.
              </Text>

              {fulfillLines.map((fl, idx) => {
                const uomOpen = openFulfillUomIndex === idx;
                return (
                  <View key={fl.request_item_id} style={styles.dialogItemCard}>
                    <View style={styles.productRow}>
                      <Text style={styles.dialogItemTitle}>{fl.label}</Text>
                      {fl.sku ? (
                        <Text style={styles.dialogItemSku}>({fl.sku})</Text>
                      ) : null}
                    </View>
                    <Text style={styles.dialogDeclaredText}>
                      Declared: {fl.declared_qty}
                    </Text>

                    <View style={[styles.twoColRow, { marginTop: 10 }]}>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.dialogFieldLabel}>
                          Accepted qty
                        </Text>
                        <TextInput
                          style={styles.dialogInput}
                          keyboardType="number-pad"
                          value={fl.accepted_qty}
                          onChangeText={(val) =>
                            updateFulfillLine(idx, 'accepted_qty', val)
                          }
                          editable={!submittingFulfill}
                        />
                      </View>

                      <View style={{ flex: 1 }}>
                        <Text style={styles.dialogFieldLabel}>Damaged qty</Text>
                        <TextInput
                          style={styles.dialogInput}
                          keyboardType="number-pad"
                          value={fl.damaged_qty}
                          onChangeText={(val) =>
                            updateFulfillLine(idx, 'damaged_qty', val)
                          }
                          editable={!submittingFulfill}
                        />
                      </View>
                    </View>

                    <Text style={styles.dialogFieldLabel}>
                      Unit of Measure
                    </Text>
                    <Pressable
                      style={styles.dialogUomSelect}
                      onPress={() =>
                        setOpenFulfillUomIndex(uomOpen ? null : idx)
                      }
                      disabled={submittingFulfill}
                    >
                      <Text style={styles.dialogUomText} numberOfLines={1}>
                        {getUomLabel(fl.uom_id)}
                      </Text>
                      <Ionicons
                        name={uomOpen ? 'chevron-up' : 'chevron-down'}
                        size={16}
                        color="#475569"
                      />
                    </Pressable>

                    {uomOpen && (
                      <ScrollView
                        style={styles.inlineDropdown}
                        nestedScrollEnabled
                        showsVerticalScrollIndicator={false}
                      >
                        <Pressable
                          style={styles.inlineOption}
                          onPress={() => {
                            updateFulfillLine(idx, 'uom_id', '');
                            setOpenFulfillUomIndex(null);
                          }}
                        >
                          <Text style={styles.inlineOptionText}>
                            Piece (Base)
                          </Text>
                        </Pressable>
                        {uoms.map((u) => (
                          <Pressable
                            key={u.id}
                            style={[
                              styles.inlineOption,
                              fl.uom_id === u.id && styles.inlineOptionSelected,
                            ]}
                            onPress={() => {
                              updateFulfillLine(idx, 'uom_id', u.id);
                              setOpenFulfillUomIndex(null);
                            }}
                          >
                            <Text style={styles.inlineOptionText}>
                              {u.abbreviation
                                ? `${u.name} (${u.abbreviation})`
                                : u.name}
                            </Text>
                            {fl.uom_id === u.id && (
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

                    <Text style={styles.dialogFieldLabel}>Notes</Text>
                    <TextInput
                      style={[styles.dialogInput, { marginBottom: 2 }]}
                      placeholder="Optional"
                      placeholderTextColor="#94A3B8"
                      value={fl.notes}
                      onChangeText={(val) => updateFulfillLine(idx, 'notes', val)}
                      editable={!submittingFulfill}
                    />
                  </View>
                );
              })}
            </ScrollView>

            {/* Footer: Cancel + Fulfill */}
            <View style={styles.dialogFooterRow}>
              <Pressable
                style={[
                  styles.dialogCancelBtn,
                  submittingFulfill && { opacity: 0.6 },
                ]}
                onPress={() => {
                  setFulfillTarget(null);
                  setOpenFulfillUomIndex(null);
                }}
                disabled={submittingFulfill}
              >
                <Text style={styles.dialogCancelText}>Cancel</Text>
              </Pressable>

              <Pressable
                style={[
                  styles.dialogConfirmDarkBtn,
                  submittingFulfill && { opacity: 0.6 },
                ]}
                onPress={handleSubmitFulfill}
                disabled={submittingFulfill}
              >
                {submittingFulfill ? (
                  <ActivityIndicator color="#FFFFFF" size="small" />
                ) : (
                  <Text style={styles.dialogConfirmText}>Fulfill</Text>
                )}
              </Pressable>
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      {/* APPROVE STOCK RECEIPT MODAL (POST /workflow/receive/{id}/approve) */}
      <Modal
        visible={approveTarget !== null}
        transparent
        animationType="fade"
        onRequestClose={() => {
          if (!submittingApprove) {
            setApproveTarget(null);
          }
        }}
      >
        <KeyboardAvoidingView
          style={styles.dialogBackdrop}
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        >
          <View style={styles.dialogBox}>
            <View style={styles.dialogHeader}>
              <Text style={styles.dialogTitle}>Approve stock receipt</Text>
              <Pressable
                hitSlop={10}
                onPress={() => {
                  if (!submittingApprove) {
                    setApproveTarget(null);
                  }
                }}
              >
                <Ionicons name="close" size={20} color="#475569" />
              </Pressable>
            </View>

            <ScrollView
              showsVerticalScrollIndicator={false}
              keyboardShouldPersistTaps="handled"
              contentContainerStyle={{ gap: 12, paddingBottom: 6 }}
            >
              {/* Meta Summary Strip */}
              <View style={styles.metaStripCard}>
                <View style={styles.metaStripCell}>
                  <Text style={styles.metaStripLabel}>LOCATION</Text>
                  <Text style={styles.metaStripValue} numberOfLines={1}>
                    {approveTarget?.to_location_name || 'N/A'}
                  </Text>
                </View>
                <View style={styles.metaStripCell}>
                  <Text style={styles.metaStripLabel}>SUPPLIER</Text>
                  <Text style={styles.metaStripValue} numberOfLines={1}>
                    {approveTarget?.supplier_name || '—'}
                  </Text>
                </View>
                <View style={styles.metaStripCell}>
                  <Text style={styles.metaStripLabel}>ETHIOPIAN DATE</Text>
                  <Text style={styles.metaStripValue} numberOfLines={1}>
                    {approveTarget?.ethiopian_date || '—'}
                  </Text>
                </View>
                <View style={styles.metaStripCell}>
                  <Text style={styles.metaStripLabel}>PAYMENT</Text>
                  <Text style={styles.metaStripValue} numberOfLines={1}>
                    {approveTarget?.payment_status || 'PAID'}
                  </Text>
                </View>
              </View>

              <Text style={styles.dialogHelperText}>
                Review the recorded quantities before approving.
              </Text>

              {(approveTarget?.items || []).map((line) => (
                <View key={line.id} style={styles.dialogItemCard}>
                  <View style={styles.productRow}>
                    <Text style={styles.dialogItemTitle}>
                      {line.variant?.name?.trim() || 'Variant'}
                    </Text>
                    {line.variant?.sku ? (
                      <Text style={styles.dialogItemSku}>
                        ({line.variant.sku})
                      </Text>
                    ) : null}
                  </View>
                  <Text style={styles.dialogDeclaredText}>
                    Declared: {line.declared_qty} · Accepted:{' '}
                    {line.accepted_qty} · Damaged: {line.damaged_qty}
                  </Text>
                </View>
              ))}

              <View>
                <Text style={styles.dialogFieldLabel}>Notes</Text>
                <TextInput
                  style={[styles.dialogInput, { marginBottom: 0 }]}
                  placeholder="Optional approval notes"
                  placeholderTextColor="#94A3B8"
                  value={approveNotes}
                  onChangeText={setApproveNotes}
                  editable={!submittingApprove}
                />
              </View>
            </ScrollView>

            {/* Footer: Cancel + Approve */}
            <View style={styles.dialogFooterRow}>
              <Pressable
                style={[
                  styles.dialogCancelBtn,
                  submittingApprove && { opacity: 0.6 },
                ]}
                onPress={() => setApproveTarget(null)}
                disabled={submittingApprove}
              >
                <Text style={styles.dialogCancelText}>Cancel</Text>
              </Pressable>

              <Pressable
                style={[
                  styles.dialogConfirmDarkBtn,
                  submittingApprove && { opacity: 0.6 },
                ]}
                onPress={handleConfirmApprove}
                disabled={submittingApprove}
              >
                {submittingApprove ? (
                  <ActivityIndicator color="#FFFFFF" size="small" />
                ) : (
                  <Text style={styles.dialogConfirmText}>Approve</Text>
                )}
              </Pressable>
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      {/* FULL-SCREEN CREATE / EDIT DRAFT STOCK RECEIPT MODAL */}
      <Modal
        visible={createVisible}
        animationType="slide"
        presentationStyle="fullScreen"
        onRequestClose={closeCreateModal}
      >
        <View style={styles.createScreen}>
          <KeyboardAvoidingView
            style={{ flex: 1 }}
            behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          >
            {/* Top Bar */}
            <View
              style={[
                styles.createTopBar,
                { paddingTop: Math.max(insets.top, 20) + 12 },
              ]}
            >
              <Pressable
                style={styles.backButton}
                onPress={closeCreateModal}
                disabled={isSubmitting}
              >
                <Text style={styles.backButtonText}>‹</Text>
              </Pressable>

              <View style={{ flex: 1, marginLeft: 14 }}>
                <Text style={styles.createScreenTitle}>
                  {editingDraftId ? 'Edit Draft Receipt' : 'New Receive Request'}
                </Text>
                <Text style={styles.createScreenSubtitle}>
                  {editingDraftId
                    ? 'Update draft details or submit to initiate'
                    : 'Save as draft or submit incoming stock receipt'}
                </Text>
              </View>

              <View style={{ width: 42 }} />
            </View>

            {/* Scrollable Form */}
            <ScrollView
              style={{ flex: 1 }}
              contentContainerStyle={styles.createFormContent}
              keyboardShouldPersistTaps="handled"
              showsVerticalScrollIndicator={false}
            >
              {/* Destination Location */}
              <Text style={styles.formLabel}>
                Destination Location (Required to submit)
              </Text>
              <Pressable
                style={styles.selectBox}
                onPress={() =>
                  setActivePicker(
                    activePicker?.type === 'location'
                      ? null
                      : { type: 'location' }
                  )
                }
              >
                <Text
                  style={[
                    styles.selectBoxText,
                    !locationId && { color: '#94A3B8' },
                  ]}
                >
                  {getLocationName(locationId)}
                </Text>
                <Ionicons
                  name={
                    activePicker?.type === 'location'
                      ? 'chevron-up'
                      : 'chevron-down'
                  }
                  size={18}
                  color="#64748B"
                />
              </Pressable>

              {activePicker?.type === 'location' && (
                <ScrollView
                  style={styles.inlineDropdown}
                  nestedScrollEnabled
                  showsVerticalScrollIndicator={false}
                >
                  {loadingOptions ? (
                    <ActivityIndicator
                      color="#2563EB"
                      style={{ padding: 14 }}
                    />
                  ) : locations.length === 0 ? (
                    <Text style={styles.emptyDropdownText}>
                      No storage locations found.
                    </Text>
                  ) : (
                    locations.map((loc) => (
                      <Pressable
                        key={loc.id}
                        style={[
                          styles.inlineOption,
                          locationId === loc.id && styles.inlineOptionSelected,
                        ]}
                        onPress={() => {
                          setLocationId(loc.id);
                          setActivePicker(null);
                        }}
                      >
                        <Text style={styles.inlineOptionText}>{loc.name}</Text>
                        {locationId === loc.id && (
                          <Ionicons
                            name="checkmark"
                            size={16}
                            color="#2563EB"
                          />
                        )}
                      </Pressable>
                    ))
                  )}
                </ScrollView>
              )}

              {/* Payment Status Toggle */}
              <Text style={styles.formLabel}>Payment Status</Text>
              <View style={styles.segmentRow}>
                {(['PAID', 'CREDIT'] as const).map((status) => {
                  const active = paymentStatus === status;
                  return (
                    <Pressable
                      key={status}
                      style={[
                        styles.segmentBtn,
                        active && styles.segmentBtnActive,
                      ]}
                      onPress={() => setPaymentStatus(status)}
                    >
                      <Text
                        style={[
                          styles.segmentText,
                          active && styles.segmentTextActive,
                        ]}
                      >
                        {status}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>

              {/* Supplier */}
              <Text style={styles.formLabel}>
                Supplier{' '}
                {paymentStatus === 'CREDIT'
                  ? '(Required for CREDIT)'
                  : '(Optional)'}
              </Text>
              <Pressable
                style={styles.selectBox}
                onPress={() =>
                  setActivePicker(
                    activePicker?.type === 'supplier'
                      ? null
                      : { type: 'supplier' }
                  )
                }
              >
                <Text
                  style={[
                    styles.selectBoxText,
                    !supplierId && { color: '#94A3B8' },
                  ]}
                >
                  {getSupplierName(supplierId)}
                </Text>
                <Ionicons
                  name={
                    activePicker?.type === 'supplier'
                      ? 'chevron-up'
                      : 'chevron-down'
                  }
                  size={18}
                  color="#64748B"
                />
              </Pressable>

              {activePicker?.type === 'supplier' && (
                <ScrollView
                  style={styles.inlineDropdown}
                  nestedScrollEnabled
                  showsVerticalScrollIndicator={false}
                >
                  {supplierId ? (
                    <Pressable
                      style={styles.inlineOption}
                      onPress={() => {
                        setSupplierId('');
                        setActivePicker(null);
                      }}
                    >
                      <Text
                        style={[styles.inlineOptionText, { color: '#DC2626' }]}
                      >
                        Clear selection
                      </Text>
                    </Pressable>
                  ) : null}

                  {suppliers.length === 0 ? (
                    <Text style={styles.emptyDropdownText}>
                      No suppliers available.
                    </Text>
                  ) : (
                    suppliers.map((sup) => (
                      <Pressable
                        key={sup.id}
                        style={[
                          styles.inlineOption,
                          supplierId === sup.id && styles.inlineOptionSelected,
                        ]}
                        onPress={() => {
                          setSupplierId(sup.id);
                          setActivePicker(null);
                        }}
                      >
                        <Text style={styles.inlineOptionText}>{sup.name}</Text>
                        {supplierId === sup.id && (
                          <Ionicons
                            name="checkmark"
                            size={16}
                            color="#2563EB"
                          />
                        )}
                      </Pressable>
                    ))
                  )}
                </ScrollView>
              )}

              {/* Ethiopian Date Picker */}
              <EthiopianDatePicker
                value={ethiopianDate}
                onChange={setEthiopianDate}
              />

              {/* General Notes */}
              <Text style={styles.formLabel}>Request Notes</Text>
              <TextInput
                style={styles.formInput}
                placeholder="e.g. Shipment from supplier"
                placeholderTextColor="#94A3B8"
                value={requestNotes}
                onChangeText={setRequestNotes}
              />

              <View style={styles.formDivider} />

              {/* Line Items Section */}
              <View style={styles.linesHeader}>
                <View>
                  <Text style={styles.linesTitle}>Receive Line Items *</Text>
                  <Text style={styles.linesSubtitle}>
                    Add one or more product variants to receive
                  </Text>
                </View>

                <Pressable style={styles.addLineBtn} onPress={addLine}>
                  <Text style={styles.addLineBtnText}>+ Add Line</Text>
                </Pressable>
              </View>

              {lines.map((line, index) => {
                const isVariantOpen =
                  activePicker?.type === 'variant' &&
                  activePicker.lineIndex === index;
                const isUomOpen =
                  activePicker?.type === 'uom' &&
                  activePicker.lineIndex === index;

                return (
                  <View key={index} style={styles.lineFormCard}>
                    <View style={styles.lineFormHeader}>
                      <Text style={styles.lineFormBadge}>
                        Line #{index + 1}
                      </Text>
                      {lines.length > 1 && (
                        <Pressable onPress={() => removeLine(index)}>
                          <Text style={styles.removeLineText}>Remove</Text>
                        </Pressable>
                      )}
                    </View>

                    {/* Variant Picker */}
                    <Text style={styles.formLabel}>Product Variant *</Text>
                    <Pressable
                      style={styles.selectBox}
                      onPress={() =>
                        setActivePicker(
                          isVariantOpen
                            ? null
                            : { type: 'variant', lineIndex: index }
                        )
                      }
                    >
                      <Text
                        style={[
                          styles.selectBoxText,
                          !line.variant_id && { color: '#94A3B8' },
                        ]}
                      >
                        {getVariantLabel(line.variant_id)}
                      </Text>
                      <Ionicons
                        name={isVariantOpen ? 'chevron-up' : 'chevron-down'}
                        size={18}
                        color="#64748B"
                      />
                    </Pressable>

                    {isVariantOpen && (
                      <ScrollView
                        style={styles.inlineDropdown}
                        nestedScrollEnabled
                        showsVerticalScrollIndicator={false}
                      >
                        {loadingOptions ? (
                          <ActivityIndicator
                            color="#2563EB"
                            style={{ padding: 14 }}
                          />
                        ) : variants.length === 0 ? (
                          <Text style={styles.emptyDropdownText}>
                            No variants available.
                          </Text>
                        ) : (
                          variants.map((v) => (
                            <Pressable
                              key={v.id}
                              style={[
                                styles.inlineOption,
                                line.variant_id === v.id &&
                                  styles.inlineOptionSelected,
                              ]}
                              onPress={() => {
                                updateLine(index, 'variant_id', v.id);
                                if (v.base_unit_id && !line.uom_id) {
                                  updateLine(index, 'uom_id', v.base_unit_id);
                                }
                                setActivePicker(null);
                              }}
                            >
                              <Text style={styles.inlineOptionText}>
                                {v.sku ? `${v.name} (${v.sku})` : v.name}
                              </Text>
                              {line.variant_id === v.id && (
                                <Ionicons
                                  name="checkmark"
                                  size={16}
                                  color="#2563EB"
                                />
                              )}
                            </Pressable>
                          ))
                        )}
                      </ScrollView>
                    )}

                    {/* Unit of Measurement Picker */}
                    <Text style={styles.formLabel}>Unit of Measurement</Text>
                    <Pressable
                      style={styles.selectBox}
                      onPress={() =>
                        setActivePicker(
                          isUomOpen ? null : { type: 'uom', lineIndex: index }
                        )
                      }
                    >
                      <Text style={styles.selectBoxText}>
                        {getUomLabel(line.uom_id)}
                      </Text>
                      <Ionicons
                        name={isUomOpen ? 'chevron-up' : 'chevron-down'}
                        size={18}
                        color="#64748B"
                      />
                    </Pressable>

                    {isUomOpen && (
                      <ScrollView
                        style={styles.inlineDropdown}
                        nestedScrollEnabled
                        showsVerticalScrollIndicator={false}
                      >
                        {uoms.map((u) => (
                          <Pressable
                            key={u.id}
                            style={[
                              styles.inlineOption,
                              line.uom_id === u.id &&
                                styles.inlineOptionSelected,
                            ]}
                            onPress={() => {
                              updateLine(index, 'uom_id', u.id);
                              setActivePicker(null);
                            }}
                          >
                            <Text style={styles.inlineOptionText}>
                              {u.abbreviation
                                ? `${u.name} (${u.abbreviation})`
                                : u.name}
                            </Text>
                            {line.uom_id === u.id && (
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

                    {/* Quantity & Unit Cost Row */}
                    <View style={styles.twoColRow}>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.formLabel}>Quantity *</Text>
                        <TextInput
                          style={styles.formInput}
                          placeholder="e.g. 100"
                          placeholderTextColor="#94A3B8"
                          keyboardType="number-pad"
                          value={line.quantity}
                          onChangeText={(val) =>
                            updateLine(index, 'quantity', val)
                          }
                        />
                      </View>

                      <View style={{ flex: 1 }}>
                        <Text style={styles.formLabel}>Unit Cost *</Text>
                        <TextInput
                          style={styles.formInput}
                          placeholder="e.g. 25.50"
                          placeholderTextColor="#94A3B8"
                          keyboardType="decimal-pad"
                          value={line.unit_cost}
                          onChangeText={(val) =>
                            updateLine(index, 'unit_cost', val)
                          }
                        />
                      </View>
                    </View>

                    {/* Line Note */}
                    <Text style={styles.formLabel}>Line Note (Optional)</Text>
                    <TextInput
                      style={[styles.formInput, { marginBottom: 4 }]}
                      placeholder="Optional note for this item"
                      placeholderTextColor="#94A3B8"
                      value={line.notes}
                      onChangeText={(val) => updateLine(index, 'notes', val)}
                    />
                  </View>
                );
              })}
            </ScrollView>

            {/* Fixed Footer: Cancel + Save Draft / Update Draft + Submit Request */}
            <View
              style={[
                styles.createFooter,
                { paddingBottom: Math.max(insets.bottom, 12) },
              ]}
            >
              <Pressable
                style={[
                  styles.footerCancelBtn,
                  isSubmitting && { opacity: 0.6 },
                ]}
                onPress={closeCreateModal}
                disabled={isSubmitting}
              >
                <Text style={styles.footerCancelText}>Cancel</Text>
              </Pressable>

              <Pressable
                style={[
                  styles.footerDraftBtn,
                  isSubmitting && { opacity: 0.6 },
                ]}
                onPress={() => handleSubmitReceipt('draft')}
                disabled={isSubmitting}
              >
                {submittingMode === 'draft' ? (
                  <ActivityIndicator color="#0F172A" />
                ) : (
                  <Text style={styles.footerDraftText}>
                    {editingDraftId ? 'Update Draft' : 'Save Draft'}
                  </Text>
                )}
              </Pressable>

              <Pressable
                style={[
                  styles.footerSubmitBtn,
                  isSubmitting && { opacity: 0.6 },
                ]}
                onPress={() => handleSubmitReceipt('initiate')}
                disabled={isSubmitting}
              >
                {submittingMode === 'initiate' ? (
                  <ActivityIndicator color="#FFFFFF" />
                ) : (
                  <Text style={styles.footerSubmitText}>Submit</Text>
                )}
              </Pressable>
            </View>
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
  kpiRow: {
    flexDirection: 'row',
    paddingHorizontal: 20,
    marginTop: 8,
    gap: 12,
  },
  kpiCard: {
    flex: 1,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 12,
    paddingVertical: 12,
    paddingHorizontal: 14,
  },
  kpiValue: {
    fontSize: 20,
    fontWeight: '700',
    color: '#0F172A',
  },
  kpiLabel: {
    fontSize: 12,
    color: '#64748B',
    marginTop: 2,
  },
  filterSection: {
    paddingHorizontal: 20,
    marginTop: 12,
  },
  dropdownTrigger: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 10,
    paddingVertical: 8,
    paddingHorizontal: 14,
  },
  dropdownTriggerText: {
    fontSize: 13,
    fontWeight: '500',
    color: '#0F172A',
  },
  listSection: {
    paddingHorizontal: 20,
    marginTop: 12,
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
    marginTop: 24,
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
  requestCard: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 14,
    padding: 14,
  },
  cardTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  requestCode: {
    fontSize: 13,
    fontWeight: '600',
    color: '#2563EB',
  },
  statusBadge: {
    paddingHorizontal: 14,
    paddingVertical: 4,
    borderRadius: 999,
    borderWidth: 1,
  },
  statusBadgeText: {
    fontSize: 11,
    fontWeight: '600',
  },
  productRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    flexWrap: 'wrap',
    gap: 6,
    marginTop: 8,
  },
  productName: {
    fontSize: 15,
    fontWeight: '700',
    color: '#0F172A',
    flexShrink: 1,
  },
  variantText: {
    fontSize: 12,
    color: '#64748B',
  },
  locationMeta: {
    fontSize: 12,
    color: '#334155',
    marginTop: 4,
    fontWeight: '500',
  },
  metaText: {
    fontSize: 11,
    color: '#64748B',
    marginTop: 2,
  },
  cardActionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 10,
  },
  viewButton: {
    minWidth: 72,
    backgroundColor: '#F1F5F9',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 8,
    paddingVertical: 8,
    paddingHorizontal: 12,
    alignItems: 'center',
  },
  viewButtonText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#0F172A',
  },
  secondaryActionBtn: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 8,
    paddingVertical: 8,
    paddingHorizontal: 12,
    alignItems: 'center',
  },
  secondaryActionText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#0F172A',
  },
  primaryActionBtn: {
    flexDirection: 'row',
    gap: 5,
    backgroundColor: '#2563EB',
    borderRadius: 8,
    paddingVertical: 8,
    paddingHorizontal: 12,
    alignItems: 'center',
  },
  approveActionBtn: {
    flexDirection: 'row',
    gap: 5,
    backgroundColor: '#16A34A',
    borderRadius: 8,
    paddingVertical: 8,
    paddingHorizontal: 12,
    alignItems: 'center',
  },
  primaryActionText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#FFFFFF',
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.4)',
    justifyContent: 'center',
    padding: 24,
  },
  modalSheet: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 18,
    gap: 6,
  },
  modalTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: '#0F172A',
    marginBottom: 8,
  },
  modalOption: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 12,
    paddingHorizontal: 12,
    borderRadius: 10,
  },
  modalOptionSelected: {
    backgroundColor: '#EFF6FF',
  },
  modalOptionText: {
    fontSize: 14,
    color: '#334155',
  },
  modalOptionTextSelected: {
    color: '#2563EB',
    fontWeight: '600',
  },

  // FULFILL & APPROVE DIALOG MODALS
  dialogBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.5)',
    justifyContent: 'center',
    padding: 16,
  },
  dialogBox: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 18,
    maxHeight: '88%',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  dialogHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  dialogTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: '#0F172A',
  },
  metaStripCard: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 12,
    paddingVertical: 10,
    paddingHorizontal: 12,
    backgroundColor: '#FFFFFF',
    rowGap: 8,
  },
  metaStripCell: {
    width: '50%',
    paddingRight: 8,
  },
  metaStripLabel: {
    fontSize: 10,
    fontWeight: '600',
    color: '#64748B',
    letterSpacing: 0.4,
  },
  metaStripValue: {
    fontSize: 13,
    fontWeight: '600',
    color: '#0F172A',
    marginTop: 2,
  },
  dialogHelperText: {
    fontSize: 13,
    color: '#475569',
  },
  dialogItemCard: {
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 12,
    padding: 12,
    backgroundColor: '#FFFFFF',
  },
  dialogItemTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: '#0F172A',
  },
  dialogItemSku: {
    fontSize: 12,
    color: '#64748B',
  },
  dialogDeclaredText: {
    fontSize: 12,
    color: '#475569',
    marginTop: 2,
  },
  dialogFieldLabel: {
    fontSize: 12,
    fontWeight: '600',
    color: '#0F172A',
    marginBottom: 5,
  },
  dialogInput: {
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 9,
    fontSize: 14,
    color: '#0F172A',
    backgroundColor: '#FFFFFF',
    marginBottom: 10,
  },
  dialogUomSelect: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 9,
    backgroundColor: '#FFFFFF',
    marginBottom: 10,
  },
  dialogUomText: {
    fontSize: 13,
    fontWeight: '500',
    color: '#0F172A',
    flex: 1,
    marginRight: 6,
  },
  dialogFooterRow: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 10,
    marginTop: 12,
  },
  dialogCancelBtn: {
    paddingVertical: 10,
    paddingHorizontal: 16,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  dialogCancelText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#0F172A',
  },
  dialogConfirmDarkBtn: {
    paddingVertical: 10,
    paddingHorizontal: 18,
    borderRadius: 8,
    backgroundColor: '#0F172A',
    alignItems: 'center',
    justifyContent: 'center',
  },
  dialogConfirmText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#FFFFFF',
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
    maxHeight: '85%',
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
    gap: 4,
  },
  detailMetaRow: {
    fontSize: 13,
    color: '#0F172A',
  },
  detailMetaLabel: {
    fontWeight: '600',
    color: '#475569',
  },
  detailSectionHeading: {
    fontSize: 14,
    fontWeight: '700',
    color: '#0F172A',
    marginTop: 4,
  },
  lineItemCard: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 10,
    padding: 12,
    gap: 3,
  },
  lineItemTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  lineItemName: {
    fontSize: 14,
    fontWeight: '700',
    color: '#0F172A',
  },
  lineItemCost: {
    fontSize: 13,
    fontWeight: '700',
    color: '#2563EB',
  },
  lineItemSku: {
    fontSize: 12,
    color: '#64748B',
  },
  lineItemQty: {
    fontSize: 12,
    color: '#334155',
    marginTop: 2,
  },
  detailSecondaryBtn: {
    marginTop: 6,
    backgroundColor: '#F1F5F9',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 10,
    paddingVertical: 12,
    alignItems: 'center',
  },
  detailPrimaryBtn: {
    marginTop: 6,
    backgroundColor: '#2563EB',
    borderRadius: 10,
    paddingVertical: 12,
    alignItems: 'center',
  },
  detailApproveBtn: {
    marginTop: 6,
    backgroundColor: '#16A34A',
    borderRadius: 10,
    paddingVertical: 12,
    alignItems: 'center',
  },

  // FULL-SCREEN CREATE / EDIT DRAFT MODAL
  createScreen: {
    flex: 1,
    backgroundColor: '#FFFFFF',
  },
  createTopBar: {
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
  createScreenTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: '#0F172A',
  },
  createScreenSubtitle: {
    fontSize: 12,
    color: '#64748B',
    marginTop: 2,
  },
  createFormContent: {
    paddingHorizontal: 20,
    paddingTop: 20,
    paddingBottom: 36,
  },
  formLabel: {
    fontSize: 13,
    fontWeight: '600',
    color: '#334155',
    marginBottom: 6,
  },
  formInput: {
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 14,
    color: '#0F172A',
    backgroundColor: '#FFFFFF',
    marginBottom: 16,
  },
  selectBox: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 13,
    backgroundColor: '#FFFFFF',
    marginBottom: 14,
  },
  selectBoxText: {
    fontSize: 14,
    color: '#0F172A',
    flex: 1,
  },
  inlineDropdown: {
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 12,
    marginTop: -6,
    marginBottom: 12,
    maxHeight: 180,
    backgroundColor: '#FFFFFF',
    padding: 6,
  },
  inlineOption: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 8,
  },
  inlineOptionSelected: {
    backgroundColor: '#EFF6FF',
  },
  inlineOptionText: {
    fontSize: 14,
    color: '#0F172A',
  },
  emptyDropdownText: {
    padding: 14,
    textAlign: 'center',
    color: '#64748B',
    fontSize: 13,
  },
  segmentRow: {
    flexDirection: 'row',
    gap: 10,
    marginBottom: 16,
  },
  segmentBtn: {
    flex: 1,
    paddingVertical: 11,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
  },
  segmentBtnActive: {
    backgroundColor: '#EFF6FF',
    borderColor: '#2563EB',
  },
  segmentText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#64748B',
  },
  segmentTextActive: {
    color: '#2563EB',
  },
  formDivider: {
    height: 1,
    backgroundColor: '#E2E8F0',
    marginVertical: 14,
  },
  linesHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 14,
  },
  linesTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: '#0F172A',
  },
  linesSubtitle: {
    fontSize: 12,
    color: '#64748B',
    marginTop: 2,
  },
  addLineBtn: {
    backgroundColor: '#EFF6FF',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 8,
  },
  addLineBtnText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#2563EB',
  },
  lineFormCard: {
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 12,
    padding: 14,
    marginBottom: 14,
  },
  lineFormHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  lineFormBadge: {
    fontSize: 13,
    fontWeight: '700',
    color: '#0F172A',
  },
  removeLineText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#DC2626',
  },
  twoColRow: {
    flexDirection: 'row',
    gap: 12,
  },
  createFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 20,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: '#E2E8F0',
    backgroundColor: '#FFFFFF',
  },
  footerCancelBtn: {
    flex: 0.9,
    paddingVertical: 14,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#CBD5E1',
  },
  footerCancelText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#475569',
  },
  footerDraftBtn: {
    flex: 1.1,
    paddingVertical: 14,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#F1F5F9',
    borderWidth: 1,
    borderColor: '#CBD5E1',
  },
  footerDraftText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#0F172A',
  },
  footerSubmitBtn: {
    flex: 1.2,
    paddingVertical: 14,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#2563EB',
  },
  footerSubmitText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#FFFFFF',
  },
});