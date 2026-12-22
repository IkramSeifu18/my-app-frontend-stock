import { apiRequest } from '@/constants/api';
import { useAuth } from '@/hooks/use-auth';
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
    ActivityIndicator,
    Alert,
    Pressable,
    RefreshControl,
    ScrollView,
    Share,
    StyleSheet,
    Text,
    TextInput,
    View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

type AuditLine = {
  id: string;
  batchId: string;
  delta: number;
  reason: string;
};

type AuditTransaction = {
  id: string;
  opType: string;
  title: string;
  totalDelta: number;
  timestamp: string;
  actor: string;
  variant: string;
  location: string;
  lines: AuditLine[];
};

const shortId = (raw: unknown, fallback = '—'): string => {
  const str = String(raw ?? '').trim();
  if (!str) return fallback;
  if (str.length <= 10) return str;
  return `${str.slice(0, 8)}...`;
};

const formatAuditDate = (raw: unknown): string => {
  if (!raw) return '—';
  const str = String(raw).trim();
  const parsed = new Date(str);
  if (Number.isNaN(parsed.getTime())) return str;
  return parsed.toLocaleString('en-US', {
    month: 'short',
    day: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
};

export default function AuditLogsScreen() {
  const { user } = useAuth();
  const userObj = (user && typeof user === 'object' ? user : {}) as Record<
    string,
    any
  >;

  const orgId = String(
    userObj.organization_id ||
      userObj.org_id ||
      userObj.organizationId ||
      userObj.organization?.id ||
      ''
  ).trim();

  const [logs, setLogs] = useState<AuditTransaction[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>({});
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');

  const fetchAuditLogs = useCallback(
    async (isRefresh = false) => {
      try {
        if (isRefresh) {
          setRefreshing(true);
        } else {
          setLoading(true);
        }
        setError('');

        const endpoint = orgId
          ? `/inventory/audit/${encodeURIComponent(orgId)}`
          : '/inventory/audit';

        const res = await apiRequest(endpoint, 'GET');
        const payload = res?.data ?? res;

        const rawList: any[] = Array.isArray(payload)
          ? payload
          : Array.isArray(payload?.transactions)
            ? payload.transactions
            : Array.isArray(payload?.logs)
              ? payload.logs
              : Array.isArray(payload?.audit_logs)
                ? payload.audit_logs
                : [];

        const mapped: AuditTransaction[] = rawList.map(
          (item: any, idx: number) => {
            const txId = String(
              item?.transaction_id || item?.id || `tx-${idx + 1}`
            ).trim();

            const rawLines: any[] = Array.isArray(item?.lines)
              ? item.lines
              : Array.isArray(item?.transaction_lines)
                ? item.transaction_lines
                : [];

            const parsedLines: AuditLine[] =
              rawLines.length > 0
                ? rawLines.map((ln: any, lIdx: number) => ({
                    id: String(
                      ln?.line_id || ln?.id || `${txId}-ln-${lIdx + 1}`
                    ).trim(),
                    batchId: String(
                      ln?.stock_batch_id || ln?.batch_id || '—'
                    ).trim(),
                    delta: Number(ln?.delta ?? ln?.quantity ?? 0) || 0,
                    reason: String(
                      ln?.reason || ln?.op_type || item?.reason || 'ADJUST'
                    )
                      .trim()
                      .toUpperCase(),
                  }))
                : [
                    {
                      id: String(item?.line_id || txId).trim(),
                      batchId: String(
                        item?.stock_batch_id || item?.batch_id || '—'
                      ).trim(),
                      delta:
                        Number(item?.delta ?? item?.quantity ?? 0) || 0,
                      reason: String(
                        item?.reason || item?.op_type || 'RECEIVE'
                      )
                        .trim()
                        .toUpperCase(),
                    },
                  ];

            const computedDelta = parsedLines.reduce(
              (sum, l) => sum + l.delta,
              0
            );
            const totalDelta =
              item?.delta != null || item?.quantity != null
                ? Number(item?.delta ?? item?.quantity) || computedDelta
                : computedDelta;

            const opType = String(
              item?.op_type ||
                item?.type ||
                parsedLines[0]?.reason ||
                'RECEIVE'
            )
              .trim()
              .toUpperCase();

            return {
              id: txId,
              opType,
              title: String(
                item?.title ||
                  item?.description ||
                  item?.item_name ||
                  'System / Initial Import'
              ).trim(),
              totalDelta,
              timestamp: formatAuditDate(
                item?.created_at || item?.timestamp || item?.date
              ),
              actor: String(
                item?.actor ||
                  item?.user_name ||
                  item?.created_by ||
                  'System'
              ).trim(),
              variant: String(
                item?.variant_name || item?.variant || '—'
              ).trim(),
              location: String(
                item?.location_name || item?.location || '—'
              ).trim(),
              lines: parsedLines,
            };
          }
        );

        setLogs(mapped);

        if (mapped.length > 0) {
          setExpandedIds((prev) =>
            Object.keys(prev).length > 0 ? prev : { [mapped[0].id]: true }
          );
        }
      } catch (err) {
        setError(
          err instanceof Error
            ? err.message
            : 'Could not load inventory audit trail.'
        );
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [orgId]
  );

  useEffect(() => {
    void fetchAuditLogs(false);
  }, [fetchAuditLogs]);

  const filteredLogs = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return logs;
    return logs.filter(
      (tx) =>
        tx.title.toLowerCase().includes(q) ||
        tx.opType.toLowerCase().includes(q) ||
        tx.actor.toLowerCase().includes(q) ||
        tx.variant.toLowerCase().includes(q) ||
        tx.location.toLowerCase().includes(q) ||
        tx.id.toLowerCase().includes(q) ||
        tx.lines.some(
          (l) =>
            l.batchId.toLowerCase().includes(q) ||
            l.reason.toLowerCase().includes(q)
        )
    );
  }, [logs, searchQuery]);

  const toggleExpand = (id: string) => {
    setExpandedIds((prev) => ({
      ...prev,
      [id]: !prev[id],
    }));
  };

  const handleExport = async () => {
    if (filteredLogs.length === 0) {
      Alert.alert('Nothing to Export', 'No audit log entries to export.');
      return;
    }

    const summaryText = filteredLogs
      .slice(0, 25)
      .map(
        (tx) =>
          `[${tx.opType}] ${tx.title} (${tx.totalDelta >= 0 ? `+${tx.totalDelta}` : tx.totalDelta}) · ${tx.variant} @ ${tx.location} (${tx.timestamp})`
      )
      .join('\n');

    try {
      await Share.share({
        title: 'Inventory Audit Trail',
        message: `Inventory Audit Trail\n\n${summaryText}`,
      });
    } catch {
      // User dismissed share sheet
    }
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      {/* Top Bar: Back Arrow + Centered "Intelligence" + Export Icon */}
      <View style={styles.topBar}>
        <Pressable
          onPress={() => router.back()}
          style={styles.iconBtn}
          hitSlop={10}
          accessibilityLabel="Go back"
        >
          <Ionicons name="arrow-back" size={22} color="#0F172A" />
        </Pressable>

        <Text style={styles.topBarTitle}>Intelligence</Text>

        <Pressable
          onPress={handleExport}
          style={styles.iconBtn}
          hitSlop={10}
          accessibilityLabel="Export audit logs"
        >
          <Ionicons name="download-outline" size={21} color="#2563EB" />
        </Pressable>
      </View>

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.scrollContent}
        keyboardShouldPersistTaps="handled"
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => void fetchAuditLogs(true)}
            tintColor="#2563EB"
          />
        }
      >
        <Text style={styles.pageHeading}>Inventory Audit Trail</Text>

        {/* Search Input */}
        <View style={styles.searchBox}>
          <Ionicons name="search" size={16} color="#94A3B8" />
          <TextInput
            style={styles.searchInput}
            placeholder="Search products..."
            placeholderTextColor="#94A3B8"
            value={searchQuery}
            onChangeText={setSearchQuery}
          />
          {searchQuery.length > 0 && (
            <Pressable onPress={() => setSearchQuery('')} hitSlop={8}>
              <Ionicons name="close-circle" size={16} color="#94A3B8" />
            </Pressable>
          )}
        </View>

        {/* Content */}
        {loading ? (
          <ActivityIndicator
            size="large"
            color="#2563EB"
            style={{ marginTop: 36 }}
          />
        ) : error ? (
          <View style={styles.centerBox}>
            <Text style={styles.errorText}>{error}</Text>
            <Pressable
              style={styles.retryBtn}
              onPress={() => void fetchAuditLogs(false)}
            >
              <Text style={styles.retryBtnText}>Retry</Text>
            </Pressable>
          </View>
        ) : filteredLogs.length === 0 ? (
          <View style={styles.centerBox}>
            <Text style={styles.emptyText}>
              No inventory audit records found.
            </Text>
          </View>
        ) : (
          <View style={styles.cardsList}>
            {filteredLogs.map((tx) => {
              const isExpanded = Boolean(expandedIds[tx.id]);
              const isPositive = tx.totalDelta >= 0;

              return (
                <View key={tx.id} style={styles.auditCard}>
                  {/* Card Header */}
                  <Pressable
                    style={styles.cardHeaderRow}
                    onPress={() => toggleExpand(tx.id)}
                  >
                    <View style={{ flex: 1 }}>
                      <View style={styles.titleRow}>
                        <Text style={styles.opCodeText}>{tx.opType}</Text>
                        <Text style={styles.txTitle} numberOfLines={1}>
                          {tx.title}
                        </Text>
                      </View>

                      <View style={styles.subMetaRow}>
                        <Text style={styles.subMetaText}>{tx.variant}</Text>
                        <Text style={styles.subMetaDot}>·</Text>
                        <Text style={styles.subMetaText}>{tx.actor}</Text>
                      </View>
                    </View>

                    <View style={styles.rightHeaderCol}>
                      <View style={styles.deltaRow}>
                        <View
                          style={[
                            styles.deltaPill,
                            isPositive
                              ? styles.deltaPillPositive
                              : styles.deltaPillNegative,
                          ]}
                        >
                          <Text
                            style={[
                              styles.deltaPillText,
                              isPositive
                                ? styles.deltaTextPositive
                                : styles.deltaTextNegative,
                            ]}
                          >
                            {isPositive
                              ? `+${tx.totalDelta}`
                              : `${tx.totalDelta}`}
                          </Text>
                        </View>

                        <Ionicons
                          name={isExpanded ? 'chevron-up' : 'chevron-down'}
                          size={15}
                          color="#64748B"
                        />
                      </View>

                      <Text style={styles.timestampText}>{tx.timestamp}</Text>
                    </View>
                  </Pressable>

                  {/* Expanded Metadata & Lines */}
                  {isExpanded && (
                    <View style={styles.expandedSection}>
                      <View style={styles.divider} />

                      <Text style={styles.subSectionHeading}>
                        Transaction Metadata
                      </Text>

                      <View style={styles.metaGrid}>
                        <View style={styles.metaCell}>
                          <Text style={styles.metaLabel}>Transaction ID</Text>
                          <Text style={styles.metaValue}>
                            {shortId(tx.id)}
                          </Text>
                        </View>

                        <View style={styles.metaCell}>
                          <Text style={styles.metaLabel}>Actor</Text>
                          <Text style={styles.metaValue} numberOfLines={1}>
                            {tx.actor}
                          </Text>
                        </View>

                        <View style={styles.metaCell}>
                          <Text style={styles.metaLabel}>Variant</Text>
                          <Text style={styles.metaValue} numberOfLines={1}>
                            {tx.variant}
                          </Text>
                        </View>

                        <View style={styles.metaCell}>
                          <Text style={styles.metaLabel}>Location</Text>
                          <Text style={styles.metaValue} numberOfLines={1}>
                            {tx.location}
                          </Text>
                        </View>
                      </View>

                      <Text
                        style={[styles.subSectionHeading, { marginTop: 12 }]}
                      >
                        Transaction Lines
                      </Text>

                      {tx.lines.map((line) => {
                        const linePositive = line.delta >= 0;
                        return (
                          <View key={line.id} style={styles.lineGrid}>
                            <View style={styles.metaCell}>
                              <Text style={styles.metaLabel}>Line ID</Text>
                              <Text style={styles.metaValue}>
                                {shortId(line.id)}
                              </Text>
                            </View>

                            <View style={styles.metaCell}>
                              <Text style={styles.metaLabel}>
                                Stock Batch ID
                              </Text>
                              <Text style={styles.metaValue}>
                                {shortId(line.batchId)}
                              </Text>
                            </View>

                            <View style={styles.metaCell}>
                              <Text style={styles.metaLabel}>Delta</Text>
                              <View
                                style={[
                                  styles.deltaPill,
                                  { alignSelf: 'flex-start', marginTop: 2 },
                                  linePositive
                                    ? styles.deltaPillPositive
                                    : styles.deltaPillNegative,
                                ]}
                              >
                                <Text
                                  style={[
                                    styles.deltaPillText,
                                    linePositive
                                      ? styles.deltaTextPositive
                                      : styles.deltaTextNegative,
                                  ]}
                                >
                                  {linePositive
                                    ? `+${line.delta}`
                                    : `${line.delta}`}
                                </Text>
                              </View>
                            </View>

                            <View style={styles.metaCell}>
                              <Text style={styles.metaLabel}>Reason</Text>
                              <Text style={styles.metaValue}>
                                {line.reason}
                              </Text>
                            </View>
                          </View>
                        );
                      })}
                    </View>
                  )}
                </View>
              );
            })}
          </View>
        )}

        <Text style={styles.footerNote}>
          Every stock movement and transaction is logged here.
        </Text>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: '#F8FAFC',
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 18,
    paddingVertical: 12,
    backgroundColor: '#F8FAFC',
  },
  iconBtn: {
    width: 34,
    height: 34,
    alignItems: 'center',
    justifyContent: 'center',
  },
  topBarTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: '#0F172A',
    textAlign: 'center',
  },
  scrollContent: {
    paddingHorizontal: 16,
    paddingTop: 4,
    paddingBottom: 48,
  },
  pageHeading: {
    fontSize: 16,
    fontWeight: '700',
    color: '#0F172A',
    marginBottom: 12,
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
    marginBottom: 14,
  },
  searchInput: {
    flex: 1,
    fontSize: 13,
    color: '#0F172A',
  },
  centerBox: {
    alignItems: 'center',
    marginTop: 32,
    gap: 10,
  },
  emptyText: {
    fontSize: 13,
    color: '#64748B',
    textAlign: 'center',
  },
  errorText: {
    fontSize: 13,
    color: '#DC2626',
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
  cardsList: {
    gap: 12,
  },
  auditCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: 14,
  },
  cardHeaderRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 10,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  opCodeText: {
    fontSize: 11,
    fontWeight: '800',
    color: '#0F172A',
    letterSpacing: 0.3,
  },
  txTitle: {
    fontSize: 12,
    fontWeight: '600',
    color: '#1E293B',
    flexShrink: 1,
  },
  subMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    marginTop: 4,
  },
  subMetaText: {
    fontSize: 11,
    color: '#64748B',
  },
  subMetaDot: {
    fontSize: 11,
    color: '#94A3B8',
  },
  rightHeaderCol: {
    alignItems: 'flex-end',
    gap: 4,
  },
  deltaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  deltaPill: {
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 999,
  },
  deltaPillPositive: {
    backgroundColor: '#DCFCE7',
  },
  deltaPillNegative: {
    backgroundColor: '#FEE2E2',
  },
  deltaPillText: {
    fontSize: 10,
    fontWeight: '700',
  },
  deltaTextPositive: {
    color: '#15803D',
  },
  deltaTextNegative: {
    color: '#DC2626',
  },
  timestampText: {
    fontSize: 10,
    color: '#64748B',
  },
  expandedSection: {
    marginTop: 10,
  },
  divider: {
    height: 1,
    backgroundColor: '#F1F5F9',
    marginBottom: 10,
  },
  subSectionHeading: {
    fontSize: 11,
    fontWeight: '700',
    color: '#0F172A',
    marginBottom: 8,
  },
  metaGrid: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 6,
  },
  lineGrid: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 6,
    paddingTop: 6,
    borderTopWidth: 1,
    borderTopColor: '#F8FAFC',
  },
  metaCell: {
    flex: 1,
  },
  metaLabel: {
    fontSize: 9,
    color: '#94A3B8',
    marginBottom: 2,
  },
  metaValue: {
    fontSize: 10,
    fontWeight: '600',
    color: '#1E293B',
  },
  footerNote: {
    fontSize: 11,
    color: '#94A3B8',
    textAlign: 'center',
    marginTop: 28,
  },
});