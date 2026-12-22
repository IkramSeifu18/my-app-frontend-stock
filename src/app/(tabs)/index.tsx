import DashboardHeader from '@/components/dashboard-header';
import DashboardList, {
  type DashboardListItem,
} from '@/components/dashboard-list';
import {
  mapLowStockAlerts,
  mapRecentActivity,
} from '@/components/dashboard-list-data';
import DashboardShortcuts from '@/components/dashboard-shortcuts';
import DashboardSummary, {
  type DashboardSummaryData,
} from '@/components/dashboard-summary';
import DashboardWelcome from '@/components/dashboard-welcome';
import QuickActions from '@/components/quick-actions';
import StockMovements from '@/components/stock-movements';
import { apiRequest } from '@/constants/api';
import { useThemeContext } from '@/context/theme-context';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { RefreshControl, ScrollView, Text } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

export default function HomeScreen() {
  const { theme } = useThemeContext();
  const isDark = theme === 'dark';

  const [summary, setSummary] = useState<DashboardSummaryData | null>(null);
  const [lowStock, setLowStock] = useState<DashboardListItem[]>([]);
  const [recentActivity, setRecentActivity] = useState<DashboardListItem[]>([]);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [refreshTrigger, setRefreshTrigger] = useState(0);

  const loadDashboard = useCallback(async (isRefresh = false) => {
    try {
      setErrorMsg(null);
      if (isRefresh) {
        setRefreshing(true);
      } else {
        setLoading(true);
      }

      const res = await apiRequest('/dashboard', 'GET');
      const data = res?.data;

      if (data?.summary && typeof data.summary === 'object') {
        setSummary(data.summary);
      }
      setLowStock(mapLowStockAlerts(data?.low_stock_alerts ?? []));
      setRecentActivity(
        mapRecentActivity(
          data?.recent_sales ?? [],
          data?.recent_transfers ?? []
        )
      );
      setRefreshTrigger((prev) => prev + 1);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Failed to load dashboard'
      );
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      void loadDashboard(false);
    }, [loadDashboard])
  );

  return (
    <SafeAreaView
      edges={['top', 'left', 'right']}
      style={{
        flex: 1,
        backgroundColor: isDark ? '#020617' : '#FFFFFF',
      }}
    >
      <DashboardHeader />

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ gap: 24, paddingBottom: 100 }}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => void loadDashboard(true)}
            tintColor="#2563EB"
            colors={['#2563EB']}
            progressBackgroundColor={isDark ? '#0F172A' : '#FFFFFF'}
          />
        }
      >
        {errorMsg ? (
          <Text
            style={{
              color: isDark ? '#F87171' : '#DC2626',
              fontSize: 12,
              paddingHorizontal: 16,
              marginTop: 8,
            }}
          >
            Dashboard API error: {errorMsg}
          </Text>
        ) : null}

        <DashboardWelcome />
        <DashboardSummary summary={summary} loading={loading} />
        <QuickActions />
        <DashboardShortcuts />
        <StockMovements refreshTrigger={refreshTrigger} />
        <DashboardList
          heading="Low Stock Alerts"
          items={lowStock}
          onViewAll={() => router.push('/(tabs)/inventory/thresholds')}
        />
        <DashboardList
          heading="Recent Activity"
          items={recentActivity}
          onViewAll={() => router.push('/(tabs)/commerce/sales')}
        />
      </ScrollView>
    </SafeAreaView>
  );
}