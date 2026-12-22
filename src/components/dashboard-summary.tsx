import { useThemeContext } from '@/context/theme-context';
import { ScrollView, StyleSheet } from 'react-native';
import SummaryCard from './summary-card';

export type DashboardSummaryData = {
  total_items?: number;
  total_locations?: number;
  inventory_value?: number;
  total_profit?: number;
  exclusive_inventory_value?: number;
  exclusive_total_profit?: number;
};

type DashboardSummaryProps = {
  summary?: DashboardSummaryData | null;
  loading?: boolean;
};

const formatCount = (val?: number, loading?: boolean) => {
  if (loading && val == null) return '—';
  return Number(val ?? 0).toLocaleString('en-US');
};

const formatEtb = (val?: number, loading?: boolean) => {
  if (loading && val == null) return '—';
  return `ETB ${Number(val ?? 0).toLocaleString('en-US')}`;
};

export default function DashboardSummary({
  summary,
  loading = false,
}: DashboardSummaryProps) {
  const { theme } = useThemeContext();
  const isDark = theme === 'dark';

  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={styles.container}
    >
      <SummaryCard
        title="Total Stock Items"
        value={formatCount(summary?.total_items, loading)}
        icon="cube-outline"
        iconBackground={isDark ? 'rgba(37, 99, 235, 0.2)' : '#E0ECFF'}
        iconColor={isDark ? '#60A5FA' : '#2563EB'}
      />
      <SummaryCard
        title="Total Locations"
        value={formatCount(summary?.total_locations, loading)}
        icon="location-outline"
        iconBackground={isDark ? 'rgba(234, 88, 12, 0.2)' : '#FFEDD5'}
        iconColor={isDark ? '#FB923C' : '#EA580C'}
      />
      <SummaryCard
        title="Inclusive Inventory Value"
        value={formatEtb(summary?.inventory_value, loading)}
        icon="logo-usd"
        iconBackground={isDark ? 'rgba(22, 163, 74, 0.2)' : '#D9F7ED'}
        iconColor={isDark ? '#4ADE80' : '#16A34A'}
      />
      <SummaryCard
        title="Exclusive Inventory Value"
        value={formatEtb(summary?.exclusive_inventory_value, loading)}
        icon="logo-usd"
        iconBackground={isDark ? 'rgba(22, 163, 74, 0.2)' : '#D9F7ED'}
        iconColor={isDark ? '#4ADE80' : '#16A34A'}
      />
      <SummaryCard
        title="Total Profit"
        value={formatEtb(summary?.total_profit, loading)}
        icon="trending-up-outline"
        iconBackground={isDark ? 'rgba(22, 163, 74, 0.2)' : '#D9F7ED'}
        iconColor={isDark ? '#4ADE80' : '#16A34A'}
      />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    paddingHorizontal: 16,
    gap: 15,
  },
});