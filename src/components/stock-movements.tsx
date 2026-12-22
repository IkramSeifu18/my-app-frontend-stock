import { apiRequest } from '@/constants/api';
import { useThemeContext } from '@/context/theme-context';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, {
  Defs,
  Line,
  LinearGradient,
  Path,
  Stop,
} from 'react-native-svg';

export type MovementLogEntry = {
  item_name?: string;
  variant_name?: string;
  op_type?: string;
  quantity?: number;
  timestamp?: string;
  user_name?: string;
};

type StockMovementsProps = {
  refreshTrigger?: number;
};

const weeklyFallbackPath =
  'M 0 210 C 100 240 130 260 180 240 C 250 210 280 120 360 95 C 420 70 450 55 500 90 C 570 150 600 210 660 170 C 720 130 740 45 800 65 C 850 75 870 95 900 120';

const monthlyFallbackPath =
  'M 0 230 C 100 180 140 150 200 175 C 270 210 300 100 380 115 C 460 130 480 190 560 150 C 640 110 680 50 750 90 C 820 125 850 160 900 100';

const buildSmoothSvgPath = (values: number[]): string => {
  if (values.length < 2) return weeklyFallbackPath;
  const maxVal = Math.max(...values, 1);
  const stepX = 900 / (values.length - 1);

  const pts = values.map((v, idx) => {
    const x = idx * stepX;
    const ratio = Math.min(1, Math.max(0, v / maxVal));
    const y = 265 - ratio * 210;
    return { x, y };
  });

  let d = `M ${pts[0].x.toFixed(1)} ${pts[0].y.toFixed(1)}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const curr = pts[i];
    const next = pts[i + 1];
    const midX = ((curr.x + next.x) / 2).toFixed(1);
    d += ` C ${midX} ${curr.y.toFixed(1)} ${midX} ${next.y.toFixed(1)} ${next.x.toFixed(1)} ${next.y.toFixed(1)}`;
  }
  return d;
};

export default function StockMovements({
  refreshTrigger = 0,
}: StockMovementsProps) {
  const { theme } = useThemeContext();
  const isDark = theme === 'dark';

  const palette = isDark
    ? {
        card: '#0F172A',
        border: '#1E293B',
        title: '#F8FAFC',
        subtitle: '#94A3B8',
        activeFilterBg: '#1E293B',
        activeFilterBorder: '#334155',
        filterText: '#64748B',
        activeFilterText: '#F8FAFC',
        gridStroke: '#1E293B',
        lineStroke: '#60A5FA',
        label: '#94A3B8',
      }
    : {
        card: '#FFFFFF',
        border: '#E2E8F0',
        title: '#0F172A',
        subtitle: '#64748B',
        activeFilterBg: '#F3F4F6',
        activeFilterBorder: '#E5E7EB',
        filterText: '#94A3B8',
        activeFilterText: '#0F172A',
        gridStroke: '#E5E7EB',
        lineStroke: '#3B82F6',
        label: '#64748B',
      };

  const [period, setPeriod] = useState<'Weekly' | 'Monthly'>('Weekly');
  const [logs, setLogs] = useState<MovementLogEntry[]>([]);
  const [loading, setLoading] = useState(true);

  const loadMovements = useCallback(async () => {
    try {
      setLoading(true);
      const days = period === 'Weekly' ? 7 : 30;
      const res = await apiRequest(
        `/reports/movement-logs?days=${days}&limit=500`,
        'GET'
      );
      const list: MovementLogEntry[] = Array.isArray(res?.data)
        ? res.data
        : Array.isArray(res)
          ? res
          : [];
      setLogs(list);
    } catch {
      setLogs([]);
    } finally {
      setLoading(false);
    }
  }, [period]);

  useEffect(() => {
    void loadMovements();
  }, [loadMovements, refreshTrigger]);

  const labels =
    period === 'Weekly'
      ? ['Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
      : ['Week 1', 'Week 2', 'Week 3', 'Week 4', 'Week 5', 'Week 6'];

  const graphPath = useMemo(() => {
    if (logs.length === 0) {
      return period === 'Weekly' ? weeklyFallbackPath : monthlyFallbackPath;
    }

    const buckets = new Array(labels.length).fill(0);
    const now = Date.now();
    const spanMs = (period === 'Weekly' ? 7 : 30) * 24 * 60 * 60 * 1000;

    logs.forEach((entry) => {
      const qty = Math.abs(Number(entry?.quantity ?? 0));
      const ts = entry?.timestamp ? new Date(entry.timestamp).getTime() : now;
      const elapsed = Math.max(0, Math.min(spanMs - 1, now - ts));
      const ratio = elapsed / spanMs;
      const bucketIdx = Math.min(
        buckets.length - 1,
        Math.max(0, Math.floor((1 - ratio) * buckets.length))
      );
      buckets[bucketIdx] += qty;
    });

    return buildSmoothSvgPath(buckets);
  }, [logs, period, labels.length]);

  const areaPath = `${graphPath} L 900 330 L 0 330 Z`;

  return (
    <View
      style={[
        styles.card,
        { backgroundColor: palette.card, borderColor: palette.border },
      ]}
    >
      {/* Header */}
      <View style={styles.header}>
        <View>
          <Text style={[styles.title, { color: palette.title }]}>
            Stock Movements
          </Text>
          <Text style={[styles.subtitle, { color: palette.subtitle }]}>
            {logs.length > 0
              ? `${logs.length} movement${logs.length === 1 ? '' : 's'} in ${period === 'Weekly' ? 'last 7 days' : 'last 30 days'}`
              : 'Inflow vs Outflow analysis'}
          </Text>
        </View>

        {/* Time filters */}
        <View style={styles.filters}>
          {(['Weekly', 'Monthly'] as const).map((item) => {
            const isActive = period === item;
            return (
              <Pressable
                key={item}
                onPress={() => setPeriod(item)}
                style={[
                  styles.filterButton,
                  isActive && {
                    backgroundColor: palette.activeFilterBg,
                    borderWidth: 1,
                    borderColor: palette.activeFilterBorder,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.filterText,
                    {
                      color: isActive
                        ? palette.activeFilterText
                        : palette.filterText,
                      fontWeight: isActive ? '600' : '400',
                    },
                  ]}
                >
                  {item}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </View>

      {/* Graph */}
      {loading && logs.length === 0 ? (
        <View style={styles.chartLoader}>
          <ActivityIndicator size="small" color={palette.lineStroke} />
        </View>
      ) : (
        <Svg
          width="100%"
          height={250}
          viewBox="0 0 900 330"
          preserveAspectRatio="none"
        >
          <Defs>
            <LinearGradient id="chartFill" x1="0" y1="0" x2="0" y2="1">
              <Stop
                offset="0"
                stopColor={palette.lineStroke}
                stopOpacity={isDark ? '0.28' : '0.16'}
              />
              <Stop offset="1" stopColor={palette.lineStroke} stopOpacity="0" />
            </LinearGradient>
          </Defs>

          {/* Horizontal grid lines */}
          {[30, 110, 190, 270].map((y) => (
            <Line
              key={y}
              x1="0"
              y1={y}
              x2="900"
              y2={y}
              stroke={palette.gridStroke}
              strokeWidth="1"
            />
          ))}

          {/* Shaded area */}
          <Path d={areaPath} fill="url(#chartFill)" />

          {/* Blue graph line */}
          <Path
            d={graphPath}
            fill="none"
            stroke={palette.lineStroke}
            strokeWidth="3"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </Svg>
      )}

      {/* Bottom labels */}
      <View style={styles.labels}>
        {labels.map((label) => (
          <Text key={label} style={[styles.label, { color: palette.label }]}>
            {label}
          </Text>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    marginHorizontal: 16,
    padding: 20,
    backgroundColor: '#FFFFFF',
    borderRadius: 24,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },

  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 35,
  },

  title: {
    fontSize: 18,
    fontWeight: '600',
    color: '#0F172A',
  },

  subtitle: {
    fontSize: 13,
    color: '#64748B',
    marginTop: 6,
  },

  filters: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },

  filterButton: {
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 15,
  },

  filterText: {
    fontSize: 12,
    color: '#94A3B8',
  },

  chartLoader: {
    height: 250,
    alignItems: 'center',
    justifyContent: 'center',
  },

  labels: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingTop: 8,
  },

  label: {
    fontSize: 12,
    color: '#64748B',
  },
});