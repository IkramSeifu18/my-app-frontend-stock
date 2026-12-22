import { Ionicons } from '@expo/vector-icons';
import { useEffect, useMemo, useState } from 'react';
import {
    Modal,
    Pressable,
    ScrollView,
    StyleSheet,
    Text,
    View,
} from 'react-native';

const ETHIOPIAN_MONTHS = [
  'Meskerem (1)',
  'Tikimt (2)',
  'Hidar (3)',
  'Tahsas (4)',
  'Tir (5)',
  'Yekatit (6)',
  'Megabit (7)',
  'Miazia (8)',
  'Ginbot (9)',
  'Sene (10)',
  'Hamle (11)',
  'Nehase (12)',
  'Pagume (13)',
];

function getMaxDaysInMonth(month: number, year: number): number {
  if (month >= 1 && month <= 12) return 30;
  // Ethiopian leap year occurs when (year + 1) % 4 === 0
  return (year + 1) % 4 === 0 ? 6 : 5;
}

function pad2(n: number): string {
  return n < 10 ? `0${n}` : `${n}`;
}

export function getCurrentEthiopianDate(date: Date = new Date()): string {
  try {
    const parts = new Intl.DateTimeFormat('en-u-ca-ethiopic', {
      year: 'numeric',
      month: 'numeric',
      day: 'numeric',
    }).formatToParts(date);

    const year = Number(parts.find((p) => p.type === 'year')?.value);
    const month = Number(parts.find((p) => p.type === 'month')?.value);
    const day = Number(parts.find((p) => p.type === 'day')?.value);

    if (year && month && day) {
      return `${year}-${pad2(month)}-${pad2(day)}`;
    }
  } catch {
    // Fallback below if Intl ethiopic calendar is unavailable
  }

  const gYear = date.getFullYear();
  const gMonth = date.getMonth() + 1;
  const gDay = date.getDate();
  const isLeap = (y: number) => (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
  const newYearDay = isLeap(gYear) ? 12 : 11;

  const isBeforeNewYear = gMonth < 9 || (gMonth === 9 && gDay < newYearDay);
  const ethYear = isBeforeNewYear ? gYear - 8 : gYear - 7;
  const startGregYear = isBeforeNewYear ? gYear - 1 : gYear;
  const startNewYearDay = isLeap(startGregYear) ? 12 : 11;

  const startOfEthYear = Date.UTC(startGregYear, 8, startNewYearDay);
  const currentUtc = Date.UTC(gYear, gMonth - 1, gDay);
  const diffDays = Math.floor((currentUtc - startOfEthYear) / 86400000);

  const ethMonth = Math.floor(diffDays / 30) + 1;
  const ethDay = (diffDays % 30) + 1;

  return `${ethYear}-${pad2(ethMonth)}-${pad2(ethDay)}`;
}

function parseEthiopianDate(
  value: string,
  fallbackYear: number
): { year: number; month: number; day: number } {
  const clean = value.trim().split('|')[0].trim();
  const match = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(clean);
  if (!match) {
    return { year: fallbackYear, month: 1, day: 1 };
  }
  const year = Number(match[1]) || fallbackYear;
  const month = Math.min(13, Math.max(1, Number(match[2]) || 1));
  const maxDay = getMaxDaysInMonth(month, year);
  const day = Math.min(maxDay, Math.max(1, Number(match[3]) || 1));
  return { year, month, day };
}

type EthiopianDatePickerProps = {
  label?: string;
  placeholder?: string;
  value: string;
  onChange: (formattedDate: string) => void;
  defaultYear?: number;
};

export default function EthiopianDatePicker({
  label = 'Ethiopian Date (Optional)',
  placeholder,
  value,
  onChange,
  defaultYear,
}: EthiopianDatePickerProps) {
  const todayEthiopian = useMemo(() => getCurrentEthiopianDate(), []);
  const resolvedDefaultYear = useMemo(
    () => defaultYear ?? Number(todayEthiopian.split('-')[0]) ?? 2019,
    [defaultYear, todayEthiopian]
  );

  const [modalVisible, setModalVisible] = useState(false);

  const years = useMemo(() => {
    const start = resolvedDefaultYear - 5;
    const end = resolvedDefaultYear + 5;
    const list: number[] = [];
    for (let y = start; y <= end; y++) {
      list.push(y);
    }
    return list;
  }, [resolvedDefaultYear]);

  const initialParts = useMemo(
    () => parseEthiopianDate(value || todayEthiopian, resolvedDefaultYear),
    [value, todayEthiopian, resolvedDefaultYear]
  );

  const [year, setYear] = useState(initialParts.year);
  const [month, setMonth] = useState(initialParts.month);
  const [day, setDay] = useState(initialParts.day);

  const maxDay = useMemo(() => getMaxDaysInMonth(month, year), [month, year]);
  const days = useMemo(
    () => Array.from({ length: maxDay }, (_, i) => i + 1),
    [maxDay]
  );

  useEffect(() => {
    if (day > maxDay) {
      setDay(maxDay);
    }
  }, [day, maxDay]);

  const openPicker = () => {
    const parsed = parseEthiopianDate(
      value || getCurrentEthiopianDate(),
      resolvedDefaultYear
    );
    setYear(parsed.year);
    setMonth(parsed.month);
    setDay(parsed.day);
    setModalVisible(true);
  };

  const handleConfirm = () => {
    const safeDay = Math.min(day, maxDay);
    onChange(`${year}-${pad2(month)}-${pad2(safeDay)}`);
    setModalVisible(false);
  };

  const handleClear = () => {
    onChange('');
    setModalVisible(false);
  };

  return (
    <View style={styles.wrapper}>
      {label ? <Text style={styles.label}>{label}</Text> : null}

      <Pressable style={styles.trigger} onPress={openPicker}>
        <View style={styles.triggerLeft}>
          <Ionicons name="calendar-outline" size={18} color="#64748B" />
          <Text
            style={[
              styles.triggerText,
              !value && { color: '#94A3B8' },
            ]}
          >
            {value || placeholder || `Select Ethiopian date (e.g. ${todayEthiopian})`}
          </Text>
        </View>

        {value ? (
          <Pressable
            onPress={(e) => {
              e.stopPropagation();
              onChange('');
            }}
            hitSlop={8}
          >
            <Ionicons name="close-circle" size={18} color="#94A3B8" />
          </Pressable>
        ) : (
          <Ionicons name="chevron-down" size={18} color="#64748B" />
        )}
      </Pressable>

      <Modal
        visible={modalVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setModalVisible(false)}
      >
        <View style={styles.backdrop}>
          <View style={styles.sheet}>
            <View style={styles.sheetHeader}>
              <Text style={styles.sheetTitle}>Select Ethiopian Date</Text>
              <Text style={styles.previewBadge}>
                {year}-{pad2(month)}-{pad2(Math.min(day, maxDay))}
              </Text>
            </View>

            <View style={styles.columnsRow}>
              {/* Year Column */}
              <View style={styles.colNarrow}>
                <Text style={styles.colLabel}>Year</Text>
                <ScrollView
                  style={styles.colScroll}
                  showsVerticalScrollIndicator={false}
                >
                  {years.map((y) => {
                    const active = y === year;
                    return (
                      <Pressable
                        key={y}
                        style={[
                          styles.optionItem,
                          active && styles.optionItemActive,
                        ]}
                        onPress={() => setYear(y)}
                      >
                        <Text
                          style={[
                            styles.optionText,
                            active && styles.optionTextActive,
                          ]}
                        >
                          {y}
                        </Text>
                      </Pressable>
                    );
                  })}
                </ScrollView>
              </View>

              {/* Month Column */}
              <View style={styles.colWide}>
                <Text style={styles.colLabel}>Month</Text>
                <ScrollView
                  style={styles.colScroll}
                  showsVerticalScrollIndicator={false}
                >
                  {ETHIOPIAN_MONTHS.map((mName, idx) => {
                    const mNum = idx + 1;
                    const active = mNum === month;
                    return (
                      <Pressable
                        key={mName}
                        style={[
                          styles.optionItem,
                          active && styles.optionItemActive,
                        ]}
                        onPress={() => setMonth(mNum)}
                      >
                        <Text
                          style={[
                            styles.optionText,
                            active && styles.optionTextActive,
                          ]}
                          numberOfLines={1}
                        >
                          {mName}
                        </Text>
                      </Pressable>
                    );
                  })}
                </ScrollView>
              </View>

              {/* Day Column */}
              <View style={styles.colNarrow}>
                <Text style={styles.colLabel}>Day</Text>
                <ScrollView
                  style={styles.colScroll}
                  showsVerticalScrollIndicator={false}
                >
                  {days.map((d) => {
                    const active = d === day;
                    return (
                      <Pressable
                        key={d}
                        style={[
                          styles.optionItem,
                          active && styles.optionItemActive,
                        ]}
                        onPress={() => setDay(d)}
                      >
                        <Text
                          style={[
                            styles.optionText,
                            active && styles.optionTextActive,
                          ]}
                        >
                          {d}
                        </Text>
                      </Pressable>
                    );
                  })}
                </ScrollView>
              </View>
            </View>

            <View style={styles.footerRow}>
              <Pressable style={styles.clearBtn} onPress={handleClear}>
                <Text style={styles.clearBtnText}>Clear</Text>
              </Pressable>

              <Pressable
                style={styles.cancelBtn}
                onPress={() => setModalVisible(false)}
              >
                <Text style={styles.cancelBtnText}>Cancel</Text>
              </Pressable>

              <Pressable style={styles.doneBtn} onPress={handleConfirm}>
                <Text style={styles.doneBtnText}>Done</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    marginBottom: 16,
  },
  label: {
    fontSize: 13,
    fontWeight: '600',
    color: '#334155',
    marginBottom: 6,
  },
  trigger: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 13,
    backgroundColor: '#FFFFFF',
  },
  triggerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flex: 1,
  },
  triggerText: {
    fontSize: 14,
    color: '#0F172A',
    flex: 1,
  },
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.45)',
    justifyContent: 'center',
    padding: 20,
  },
  sheet: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 18,
  },
  sheetHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 14,
  },
  sheetTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: '#0F172A',
  },
  previewBadge: {
    fontSize: 12,
    fontWeight: '700',
    color: '#2563EB',
    backgroundColor: '#EFF6FF',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
  },
  columnsRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 16,
  },
  colNarrow: {
    flex: 0.85,
  },
  colWide: {
    flex: 1.5,
  },
  colLabel: {
    fontSize: 11,
    fontWeight: '700',
    color: '#64748B',
    marginBottom: 6,
    textAlign: 'center',
  },
  colScroll: {
    maxHeight: 200,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 10,
    backgroundColor: '#F8FAFC',
    padding: 4,
  },
  optionItem: {
    paddingVertical: 9,
    paddingHorizontal: 8,
    borderRadius: 8,
    alignItems: 'center',
  },
  optionItemActive: {
    backgroundColor: '#2563EB',
  },
  optionText: {
    fontSize: 13,
    fontWeight: '500',
    color: '#0F172A',
  },
  optionTextActive: {
    color: '#FFFFFF',
    fontWeight: '700',
  },
  footerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  clearBtn: {
    paddingVertical: 11,
    paddingHorizontal: 12,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    backgroundColor: '#F8FAFC',
  },
  clearBtnText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#DC2626',
  },
  cancelBtn: {
    flex: 1,
    paddingVertical: 11,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    alignItems: 'center',
  },
  cancelBtnText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#475569',
  },
  doneBtn: {
    flex: 1,
    paddingVertical: 11,
    borderRadius: 10,
    backgroundColor: '#2563EB',
    alignItems: 'center',
  },
  doneBtnText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#FFFFFF',
  },
});