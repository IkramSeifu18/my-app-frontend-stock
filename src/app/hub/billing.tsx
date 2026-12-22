import { apiRequest } from '@/constants/api';
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import {
    ActivityIndicator,
    Alert,
    Linking,
    Pressable,
    RefreshControl,
    ScrollView,
    StyleSheet,
    Text,
    View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

type SubscriptionStatus = {
  billing_email?: string;
  days_remaining?: number;
  is_lifetime_member?: boolean;
  subscription_ends_at?: string | null;
  subscription_plan?: string;
  subscription_status?: string;
};

type PaymentRecord = {
  id: string;
  title: string;
  date: string;
  amount: string;
  status: string;
};

type RenewPlan = 'MONTHLY' | 'YEARLY';

const formatBillingDate = (raw?: string | null): string => {
  if (!raw) return '—';
  const parsed = new Date(String(raw));
  if (Number.isNaN(parsed.getTime())) return String(raw);
  return parsed.toLocaleDateString('en-US', {
    month: 'short',
    day: '2-digit',
    year: 'numeric',
  });
};

export default function BillingScreen() {
  const [statusData, setStatusData] = useState<SubscriptionStatus | null>(null);
  const [history, setHistory] = useState<PaymentRecord[]>([]);
  const [selectedPlan, setSelectedPlan] = useState<RenewPlan>('MONTHLY');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [renewing, setRenewing] = useState(false);
  const [error, setError] = useState('');

  const loadBilling = useCallback(async (isRefresh = false) => {
    try {
      if (isRefresh) {
        setRefreshing(true);
      } else {
        setLoading(true);
      }
      setError('');

      const [statusRes, historyRes] = await Promise.all([
        apiRequest('/subscription/status', 'GET'),
        apiRequest('/subscription/history?limit=20&offset=0', 'GET').catch(
          () => null
        ),
      ]);

      const subPayload: SubscriptionStatus | null =
        statusRes?.data && typeof statusRes.data === 'object'
          ? statusRes.data
          : null;

      if (subPayload) {
        setStatusData(subPayload);
        if (
          subPayload.subscription_plan === 'MONTHLY' ||
          subPayload.subscription_plan === 'YEARLY'
        ) {
          setSelectedPlan(subPayload.subscription_plan);
        }
      }

      const rawHistory: any[] = Array.isArray(historyRes?.data)
        ? historyRes.data
        : Array.isArray(historyRes?.data?.items)
          ? historyRes.data.items
          : Array.isArray(historyRes?.data?.payments)
            ? historyRes.data.payments
            : [];

      const mappedHistory: PaymentRecord[] = rawHistory.map(
        (item: any, idx: number) => {
          const amountVal = item?.amount ?? item?.total_amount;
          const currency = String(item?.currency || 'ETB').trim();
          return {
            id: String(item?.id || item?.invoice_id || `pay-${idx + 1}`),
            title: String(
              item?.description ||
                item?.plan ||
                item?.reference ||
                `Subscription Payment #${idx + 1}`
            ),
            date: formatBillingDate(
              item?.paid_at || item?.created_at || item?.date
            ),
            amount:
              amountVal != null
                ? `${currency} ${Number(amountVal).toLocaleString('en-US')}`
                : '—',
            status: String(item?.status || 'Completed'),
          };
        }
      );

      setHistory(mappedHistory);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Could not load subscription billing details.'
      );
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void loadBilling(false);
  }, [loadBilling]);

  const handleRenewViaChapa = async () => {
    try {
      setRenewing(true);
      const payload = { plan: selectedPlan };
      const res = await apiRequest('/subscription/renew', 'POST', payload);

      const checkoutUrl = String(
        res?.data?.checkout_url ||
          res?.data?.payment_url ||
          res?.data?.url ||
          res?.checkout_url ||
          res?.payment_url ||
          ''
      ).trim();

      if (checkoutUrl) {
        await Linking.openURL(checkoutUrl);
      } else {
        Alert.alert(
          'Renewal Initiated',
          res?.message ||
            `Subscription renewal (${selectedPlan}) via Chapa has been initiated.`
        );
      }

      await loadBilling(true);
    } catch (err) {
      Alert.alert(
        'Renewal Failed',
        err instanceof Error
          ? err.message
          : 'Unable to initiate subscription renewal via Chapa.'
      );
    } finally {
      setRenewing(false);
    }
  };

  const planName = String(statusData?.subscription_plan || 'MONTHLY').trim();
  const rawStatus = String(statusData?.subscription_status || 'ACTIVE').trim();
  const isLifetime = Boolean(statusData?.is_lifetime_member);
  const statusLabel = isLifetime ? 'Lifetime' : rawStatus;

  return (
    <SafeAreaView style={styles.safeArea}>
      {/* Top Bar: Back Arrow + Centered "Settings" */}
      <View style={styles.topBar}>
        <Pressable
          onPress={() => router.back()}
          style={styles.backBtn}
          hitSlop={10}
          accessibilityLabel="Go back"
        >
          <Ionicons name="arrow-back" size={22} color="#0F172A" />
        </Pressable>

        <Text style={styles.topBarTitle}>Settings</Text>

        <View style={styles.topBarSpacer} />
      </View>

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.scrollContent}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => void loadBilling(true)}
            tintColor="#2563EB"
          />
        }
      >
        <Text style={styles.pageHeading}>Billing & Subscription</Text>
        <Text style={styles.pageSubtext}>
          Manage your organization&apos;s subscription and billing history.
        </Text>

        {loading ? (
          <ActivityIndicator
            size="large"
            color="#2563EB"
            style={{ marginTop: 32 }}
          />
        ) : error && !statusData ? (
          <View style={styles.errorCard}>
            <Text style={styles.errorText}>{error}</Text>
            <Pressable
              style={styles.retryBtn}
              onPress={() => void loadBilling(false)}
            >
              <Text style={styles.retryBtnText}>Retry</Text>
            </Pressable>
          </View>
        ) : (
          <>
            {/* Current Plan Card */}
            <View style={styles.card}>
              <Text style={styles.cardTitle}>Current Plan</Text>
              <Text style={styles.cardDescription}>
                Your organization is on the {planName} plan.
              </Text>

              <View style={styles.statusRow}>
                <Text style={styles.statusMutedLabel}>Status</Text>
                <Text style={styles.statusValueGreen}>{statusLabel}</Text>
              </View>

              {isLifetime ? (
                <View style={styles.lifetimeBanner}>
                  <Text style={styles.lifetimeBannerText}>
                    As an early adopter, your organization enjoys lifetime access
                    to the platform without recurring billing.
                  </Text>
                </View>
              ) : (
                <View style={styles.renewalBox}>
                  <View style={styles.metaLine}>
                    <Text style={styles.metaCaption}>Days Remaining</Text>
                    <Text style={styles.metaStrong}>
                      {Number(statusData?.days_remaining ?? 0)} days
                    </Text>
                  </View>

                  {statusData?.subscription_ends_at ? (
                    <View style={styles.metaLine}>
                      <Text style={styles.metaCaption}>Expires On</Text>
                      <Text style={styles.metaStrong}>
                        {formatBillingDate(statusData.subscription_ends_at)}
                      </Text>
                    </View>
                  ) : null}

                  {statusData?.billing_email ? (
                    <View style={styles.metaLine}>
                      <Text style={styles.metaCaption}>Billing Email</Text>
                      <Text style={styles.metaStrong}>
                        {statusData.billing_email}
                      </Text>
                    </View>
                  ) : null}

                  {/* Plan Selector: MONTHLY or YEARLY */}
                  <Text style={styles.planSelectorLabel}>
                    Select Renewal Plan
                  </Text>
                  <View style={styles.planToggleRow}>
                    {(['MONTHLY', 'YEARLY'] as RenewPlan[]).map((plan) => {
                      const active = selectedPlan === plan;
                      return (
                        <Pressable
                          key={plan}
                          style={[
                            styles.planChip,
                            active && styles.planChipActive,
                          ]}
                          onPress={() => setSelectedPlan(plan)}
                        >
                          <Text
                            style={[
                              styles.planChipText,
                              active && styles.planChipTextActive,
                            ]}
                          >
                            {plan}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>

                  <Pressable
                    style={[
                      styles.renewBtn,
                      renewing && { opacity: 0.65 },
                    ]}
                    onPress={handleRenewViaChapa}
                    disabled={renewing}
                  >
                    {renewing ? (
                      <ActivityIndicator size="small" color="#FFFFFF" />
                    ) : (
                      <>
                        <Ionicons
                          name="card-outline"
                          size={16}
                          color="#FFFFFF"
                        />
                        <Text style={styles.renewBtnText}>
                          Renew via Chapa ({selectedPlan})
                        </Text>
                      </>
                    )}
                  </Pressable>
                </View>
              )}
            </View>

            {/* Payment History Card */}
            <View style={styles.card}>
              <Text style={styles.cardTitle}>Payment History</Text>
              <Text style={styles.cardDescription}>
                Recent invoices and payment statuses.
              </Text>

              {history.length === 0 ? (
                <Text style={styles.emptyHistoryText}>
                  No payment history found.
                </Text>
              ) : (
                <View style={styles.historyList}>
                  {history.map((rec) => (
                    <View key={rec.id} style={styles.historyItem}>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.historyTitle} numberOfLines={1}>
                          {rec.title}
                        </Text>
                        <Text style={styles.historyDate}>{rec.date}</Text>
                      </View>
                      <View style={{ alignItems: 'flex-end' }}>
                        <Text style={styles.historyAmount}>{rec.amount}</Text>
                        <Text style={styles.historyStatus}>{rec.status}</Text>
                      </View>
                    </View>
                  ))}
                </View>
              )}
            </View>
          </>
        )}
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
  backBtn: {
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
  topBarSpacer: {
    width: 34,
  },
  scrollContent: {
    paddingHorizontal: 16,
    paddingTop: 4,
    paddingBottom: 48,
    gap: 14,
  },
  pageHeading: {
    fontSize: 16,
    fontWeight: '700',
    color: '#0F172A',
  },
  pageSubtext: {
    fontSize: 12,
    color: '#64748B',
    marginTop: -10,
    marginBottom: 2,
  },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: 16,
  },
  cardTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: '#0F172A',
  },
  cardDescription: {
    fontSize: 12,
    color: '#64748B',
    marginTop: 4,
  },
  statusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginTop: 14,
    marginBottom: 12,
  },
  statusMutedLabel: {
    fontSize: 12,
    color: '#94A3B8',
    fontWeight: '500',
  },
  statusValueGreen: {
    fontSize: 12,
    color: '#16A34A',
    fontWeight: '700',
  },
  lifetimeBanner: {
    backgroundColor: '#FEF3C7',
    borderRadius: 12,
    padding: 14,
  },
  lifetimeBannerText: {
    fontSize: 12,
    color: '#92400E',
    lineHeight: 18,
    fontWeight: '500',
  },
  renewalBox: {
    marginTop: 4,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
    gap: 10,
  },
  metaLine: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  metaCaption: {
    fontSize: 12,
    color: '#64748B',
  },
  metaStrong: {
    fontSize: 12,
    fontWeight: '600',
    color: '#0F172A',
  },
  planSelectorLabel: {
    fontSize: 12,
    fontWeight: '600',
    color: '#334155',
    marginTop: 4,
  },
  planToggleRow: {
    flexDirection: 'row',
    gap: 10,
  },
  planChip: {
    flex: 1,
    height: 36,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  planChipActive: {
    borderColor: '#2563EB',
    backgroundColor: '#EFF6FF',
  },
  planChipText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#475569',
  },
  planChipTextActive: {
    color: '#2563EB',
  },
  renewBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: '#2563EB',
    height: 42,
    borderRadius: 10,
    marginTop: 4,
  },
  renewBtnText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '600',
  },
  emptyHistoryText: {
    fontSize: 12,
    color: '#94A3B8',
    textAlign: 'center',
    paddingVertical: 26,
  },
  historyList: {
    marginTop: 12,
    gap: 10,
  },
  historyItem: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 10,
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
    gap: 10,
  },
  historyTitle: {
    fontSize: 13,
    fontWeight: '600',
    color: '#0F172A',
  },
  historyDate: {
    fontSize: 11,
    color: '#64748B',
    marginTop: 2,
  },
  historyAmount: {
    fontSize: 13,
    fontWeight: '700',
    color: '#0F172A',
  },
  historyStatus: {
    fontSize: 11,
    color: '#16A34A',
    fontWeight: '600',
    marginTop: 2,
  },
  errorCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#FECACA',
    padding: 20,
    alignItems: 'center',
    gap: 10,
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
});