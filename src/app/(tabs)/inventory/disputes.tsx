import SectionHeader from '@/components/section-header';
import SectionHeading from '@/components/section-heading';
import { apiRequest } from '@/constants/api';
import { Ionicons } from '@expo/vector-icons';
import { useCallback, useEffect, useMemo, useState } from 'react';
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
import { SafeAreaView } from 'react-native-safe-area-context';

type DisputeRecord = {
  id: string;
  type: string;
  status?: string;
  creator_name: string;
  created_at: string;
  location_name: string;
  from_location_name?: string;
  to_location_name?: string;
  notes?: string;
  raw: any;
};

type ResolveAction = 'APPROVE' | 'REJECT';

export default function DisputesScreen() {
  const [disputes, setDisputes] = useState<DisputeRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [searchQuery, setSearchQuery] = useState('');

  // Detail View Modal
  const [viewingDispute, setViewingDispute] = useState<DisputeRecord | null>(
    null
  );

  // Resolve Dispute Modal (POST /workflow/dispute/{id}/resolve)
  const [resolvingDispute, setResolvingDispute] =
    useState<DisputeRecord | null>(null);
  const [action, setAction] = useState<ResolveAction>('APPROVE');
  const [actionDropdownOpen, setActionDropdownOpen] = useState(false);
  const [notes, setNotes] = useState('');
  const [submittingResolve, setSubmittingResolve] = useState(false);

  const normalizeDispute = useCallback((item: any, idx: number): DisputeRecord => {
    const rawType = String(
      item?.type || item?.workflow_type || item?.request_type || 'Transfer'
    ).trim();
    const normalizedType =
      rawType.toLowerCase().includes('receive')
        ? 'Receive'
        : rawType.toLowerCase().includes('sale')
          ? 'Sale'
          : 'Transfer';

    const locName = String(
      item?.to_location_name ||
        item?.location_name ||
        item?.storage_point_name ||
        item?.location?.name ||
        item?.from_location_name ||
        ''
    ).trim();

    return {
      id: String(item?.id ?? item?.request_id ?? item?.dispute_id ?? `disp-${idx}`),
      type: normalizedType,
      status: item?.status ? String(item.status) : 'DISPUTE',
      creator_name: String(
        item?.creator?.name ||
          item?.created_by_name ||
          item?.creator_name ||
          'Unknown'
      ).trim(),
      created_at: String(item?.created_at || ''),
      location_name: locName,
      from_location_name: item?.from_location_name || item?.from_location?.name,
      to_location_name: item?.to_location_name || item?.to_location?.name,
      notes: item?.notes || item?.reason || '',
      raw: item,
    };
  }, []);

  const fetchDisputes = useCallback(
    async (isRefresh = false) => {
      try {
        if (isRefresh) {
          setRefreshing(true);
        } else {
          setLoading(true);
        }
        setError('');

        const response = await apiRequest('/workflow/dispute', 'GET');
        const payload = response?.data;
        const list = Array.isArray(payload?.data)
          ? payload.data
          : Array.isArray(payload)
            ? payload
            : [];

        setDisputes(list.map((item: any, idx: number) => normalizeDispute(item, idx)));
      } catch (err) {
        setError(
          err instanceof Error
            ? err.message
            : 'Could not load dispute requests.'
        );
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [normalizeDispute]
  );

  useEffect(() => {
    fetchDisputes();
  }, [fetchDisputes]);

  const filteredDisputes = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return disputes;

    return disputes.filter(
      (d) =>
        d.id.toLowerCase().includes(q) ||
        d.creator_name.toLowerCase().includes(q) ||
        d.location_name.toLowerCase().includes(q) ||
        d.type.toLowerCase().includes(q)
    );
  }, [disputes, searchQuery]);

  const openResolveModal = (item: DisputeRecord) => {
    setResolvingDispute(item);
    setAction('APPROVE');
    setActionDropdownOpen(false);
    setNotes('');
  };

  const closeResolveModal = () => {
    if (submittingResolve) return;
    setResolvingDispute(null);
    setActionDropdownOpen(false);
    setNotes('');
  };

  const handleResolveSubmit = async () => {
    if (!resolvingDispute || submittingResolve) return;

    const trimmedNotes = notes.trim();
    if (!trimmedNotes) {
      Alert.alert(
        'Notes Required',
        'Please enter resolution notes before submitting.'
      );
      return;
    }

    try {
      setSubmittingResolve(true);
      await apiRequest(
        `/workflow/dispute/${encodeURIComponent(resolvingDispute.id)}/resolve`,
        'POST',
        {
          action,
          notes: trimmedNotes,
        }
      );

      setResolvingDispute(null);
      setNotes('');
      await fetchDisputes(false);

      Alert.alert(
        'Dispute Resolved',
        action === 'APPROVE'
          ? 'Discrepancy accepted and approved.'
          : 'Transfer reverted successfully.'
      );
    } catch (err) {
      Alert.alert(
        'Resolve Failed',
        err instanceof Error ? err.message : 'Could not resolve dispute.'
      );
    } finally {
      setSubmittingResolve(false);
    }
  };

  const formatCreatedDate = (isoString?: string) => {
    if (!isoString) return 'N/A';
    const d = new Date(isoString);
    if (Number.isNaN(d.getTime())) return isoString;
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    const dd = String(d.getDate()).padStart(2, '0');
    const yyyy = d.getFullYear();
    return `${mm}/${dd}/${yyyy}`;
  };

  return (
    <SafeAreaView style={styles.container}>
      <SectionHeader title="Inventory Pro" />

      <SectionHeading
        title="Disputes"
        subtitle="Resolve receive, transfer or sales requests with discrepancies."
      />

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.scrollContent}
        keyboardShouldPersistTaps="handled"
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => fetchDisputes(true)}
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
              placeholder="Search storage location"
              placeholderTextColor="#94A3B8"
              value={searchQuery}
              onChangeText={setSearchQuery}
            />
          </View>
        </View>

        {/* Dispute Cards */}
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
                onPress={() => fetchDisputes()}
              >
                <Text style={styles.retryBtnText}>Retry</Text>
              </Pressable>
            </View>
          ) : filteredDisputes.length === 0 ? (
            <Text style={styles.emptyText}>No disputed requests found.</Text>
          ) : (
            filteredDisputes.map((item) => (
              <View key={item.id} style={styles.disputeCard}>
                {/* Header Row: Warning Icon + ID + Creator | Type Chip */}
                <View style={styles.cardTopRow}>
                  <View style={styles.cardLeftGroup}>
                    <View style={styles.warningIconBox}>
                      <Ionicons
                        name="warning-outline"
                        size={18}
                        color="#2563EB"
                      />
                    </View>

                    <View>
                      <Text style={styles.shortIdText} numberOfLines={1}>
                        {item.id.slice(0, 8)}...
                      </Text>
                      <Text style={styles.creatorText} numberOfLines={1}>
                        by {item.creator_name}
                      </Text>
                    </View>
                  </View>

                  <View style={styles.typeChip}>
                    <Text style={styles.typeChipText}>{item.type}</Text>
                  </View>
                </View>

                {/* Created Date Block */}
                <View style={styles.createdBlock}>
                  <Text style={styles.createdLabel}>Created</Text>
                  <Text style={styles.createdValue}>
                    {formatCreatedDate(item.created_at)}
                  </Text>
                </View>

                {/* Action Buttons: View | Resolve */}
                <View style={styles.cardActionsRow}>
                  <Pressable
                    style={styles.viewBtn}
                    onPress={() => setViewingDispute(item)}
                  >
                    <Text style={styles.viewBtnText}>View</Text>
                  </Pressable>

                  <Pressable
                    style={styles.resolveBtn}
                    onPress={() => openResolveModal(item)}
                  >
                    <Ionicons
                      name="construct-outline"
                      size={15}
                      color="#FFFFFF"
                    />
                    <Text style={styles.resolveBtnText}>Resolve</Text>
                  </Pressable>
                </View>
              </View>
            ))
          )}
        </View>
      </ScrollView>

      {/* Dispute Detail Modal */}
      <Modal
        visible={viewingDispute !== null}
        transparent
        animationType="slide"
        onRequestClose={() => setViewingDispute(null)}
      >
        <View style={styles.detailBackdrop}>
          <View style={styles.detailSheet}>
            <View style={styles.detailHeader}>
              <View style={{ flex: 1 }}>
                <Text style={styles.detailTitle}>Dispute Details</Text>
                <Text style={styles.detailSubId} numberOfLines={1}>
                  ID: {viewingDispute?.id}
                </Text>
              </View>
              <Pressable
                style={styles.closeIconBtn}
                onPress={() => setViewingDispute(null)}
              >
                <Ionicons name="close" size={20} color="#0F172A" />
              </Pressable>
            </View>

            {viewingDispute && (
              <ScrollView
                showsVerticalScrollIndicator={false}
                contentContainerStyle={{ gap: 8, paddingBottom: 12 }}
              >
                <View style={styles.detailMetaCard}>
                  <Text style={styles.detailRow}>
                    <Text style={styles.detailLabel}>Type: </Text>
                    {viewingDispute.type}
                  </Text>
                  <Text style={styles.detailRow}>
                    <Text style={styles.detailLabel}>Created By: </Text>
                    {viewingDispute.creator_name}
                  </Text>
                  <Text style={styles.detailRow}>
                    <Text style={styles.detailLabel}>Created Date: </Text>
                    {formatCreatedDate(viewingDispute.created_at)}
                  </Text>
                  {viewingDispute.location_name ? (
                    <Text style={styles.detailRow}>
                      <Text style={styles.detailLabel}>Location: </Text>
                      {viewingDispute.location_name}
                    </Text>
                  ) : null}
                  {viewingDispute.notes ? (
                    <Text style={styles.detailRow}>
                      <Text style={styles.detailLabel}>Notes: </Text>
                      {viewingDispute.notes}
                    </Text>
                  ) : null}
                </View>
              </ScrollView>
            )}
          </View>
        </View>
      </Modal>

      {/* Resolve Dispute Modal */}
      <Modal
        visible={resolvingDispute !== null}
        transparent
        animationType="fade"
        onRequestClose={closeResolveModal}
      >
        <KeyboardAvoidingView
          style={styles.resolveBackdrop}
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        >
          <View style={styles.resolveCard}>
            <Text style={styles.resolveTitle}>Resolve dispute</Text>

            <Text style={styles.fieldLabel}>Resolution</Text>
            <Pressable
              style={styles.resolutionSelect}
              onPress={() => setActionDropdownOpen((prev) => !prev)}
              disabled={submittingResolve}
            >
              <Text style={styles.resolutionSelectText}>
                {action === 'APPROVE' ? 'Approve' : 'Reject'}
              </Text>
              <Ionicons
                name={actionDropdownOpen ? 'chevron-up' : 'chevron-down'}
                size={16}
                color="#0F172A"
              />
            </Pressable>

            {actionDropdownOpen && (
              <View style={styles.resolutionMenu}>
                {(['APPROVE', 'REJECT'] as const).map((opt) => (
                  <Pressable
                    key={opt}
                    style={[
                      styles.resolutionOption,
                      action === opt && styles.resolutionOptionActive,
                    ]}
                    onPress={() => {
                      setAction(opt);
                      setActionDropdownOpen(false);
                    }}
                  >
                    <Text
                      style={[
                        styles.resolutionOptionText,
                        action === opt && styles.resolutionOptionTextActive,
                      ]}
                    >
                      {opt === 'APPROVE'
                        ? 'Approve (Accept discrepancy)'
                        : 'Reject (Revert transfer)'}
                    </Text>
                  </Pressable>
                ))}
              </View>
            )}

            <Text style={styles.fieldLabel}>Notes</Text>
            <TextInput
              style={styles.notesInput}
              placeholder="Resolution notes (e.g. Approved after investigation)"
              placeholderTextColor="#94A3B8"
              value={notes}
              onChangeText={setNotes}
              multiline
              editable={!submittingResolve}
            />

            <View style={styles.resolveFooterRow}>
              <Pressable
                style={styles.resolveCancelBtn}
                onPress={closeResolveModal}
                disabled={submittingResolve}
              >
                <Text style={styles.resolveCancelText}>Cancel</Text>
              </Pressable>

              <Pressable
                style={[
                  styles.resolveSubmitBtn,
                  submittingResolve && { opacity: 0.6 },
                ]}
                onPress={handleResolveSubmit}
                disabled={submittingResolve}
              >
                {submittingResolve ? (
                  <ActivityIndicator size="small" color="#FFFFFF" />
                ) : (
                  <>
                    <Ionicons name="checkmark" size={16} color="#FFFFFF" />
                    <Text style={styles.resolveSubmitText}>Resolve</Text>
                  </>
                )}
              </Pressable>
            </View>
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
  scrollContent: {
    paddingBottom: 120,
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
    borderColor: '#E2E8F0',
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
  listSection: {
    paddingHorizontal: 20,
    marginTop: 14,
    gap: 14,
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
  disputeCard: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 16,
    padding: 16,
  },
  cardTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  cardLeftGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flex: 1,
  },
  warningIconBox: {
    width: 34,
    height: 34,
    borderRadius: 10,
    backgroundColor: '#EFF6FF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  shortIdText: {
    fontSize: 15,
    fontWeight: '700',
    color: '#0F172A',
  },
  creatorText: {
    fontSize: 12,
    color: '#64748B',
    marginTop: 1,
  },
  typeChip: {
    backgroundColor: '#F1F5F9',
    borderRadius: 999,
    paddingHorizontal: 14,
    paddingVertical: 5,
  },
  typeChipText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#334155',
  },
  createdBlock: {
    marginTop: 14,
    marginBottom: 14,
  },
  createdLabel: {
    fontSize: 12,
    color: '#64748B',
  },
  createdValue: {
    fontSize: 15,
    fontWeight: '700',
    color: '#0F172A',
    marginTop: 2,
  },
  cardActionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  viewBtn: {
    flex: 1,
    height: 38,
    borderRadius: 10,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  viewBtnText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#334155',
  },
  resolveBtn: {
    flex: 1.5,
    height: 38,
    borderRadius: 10,
    backgroundColor: '#2563EB',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  resolveBtnText: {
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
    maxHeight: '75%',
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
  detailRow: {
    fontSize: 13,
    color: '#0F172A',
  },
  detailLabel: {
    fontWeight: '600',
    color: '#475569',
  },
  resolveBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.45)',
    justifyContent: 'center',
    padding: 22,
  },
  resolveCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    padding: 20,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  resolveTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: '#0F172A',
    marginBottom: 14,
  },
  fieldLabel: {
    fontSize: 13,
    fontWeight: '600',
    color: '#0F172A',
    marginBottom: 6,
  },
  resolutionSelect: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    backgroundColor: '#FFFFFF',
    alignSelf: 'flex-start',
    minWidth: 120,
    gap: 8,
    marginBottom: 10,
  },
  resolutionSelectText: {
    fontSize: 13,
    fontWeight: '500',
    color: '#0F172A',
  },
  resolutionMenu: {
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 10,
    backgroundColor: '#F8FAFC',
    padding: 4,
    marginBottom: 12,
  },
  resolutionOption: {
    paddingVertical: 8,
    paddingHorizontal: 10,
    borderRadius: 8,
  },
  resolutionOptionActive: {
    backgroundColor: '#EFF6FF',
  },
  resolutionOptionText: {
    fontSize: 13,
    color: '#334155',
  },
  resolutionOptionTextActive: {
    color: '#2563EB',
    fontWeight: '600',
  },
  notesInput: {
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 13,
    color: '#0F172A',
    minHeight: 68,
    textAlignVertical: 'top',
    marginBottom: 18,
  },
  resolveFooterRow: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    alignItems: 'center',
    gap: 10,
  },
  resolveCancelBtn: {
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 10,
    backgroundColor: '#F1F5F9',
  },
  resolveCancelText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#334155',
  },
  resolveSubmitBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 18,
    paddingVertical: 10,
    borderRadius: 10,
    backgroundColor: '#2563EB',
  },
  resolveSubmitText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#FFFFFF',
  },
});