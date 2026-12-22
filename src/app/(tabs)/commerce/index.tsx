import DashboardShortcut from '@/components/dashboard-shortcut';
import SectionHeader from '@/components/section-header';
import SectionHeading from '@/components/section-heading';
import { useThemeContext } from '@/context/theme-context';
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

const commerceActions = [
  {
    title: 'Sales',
    description: 'Create and manage sales orders.',
    icon: 'cart-outline',
    iconBackground: '#DBEAFE',
    darkIconBackground: 'rgba(37, 99, 235, 0.2)',
    iconColor: '#2563EB',
    darkIconColor: '#60A5FA',
  },
  {
    title: 'Sales Requests',
    description: 'View and process incoming requests.',
    icon: 'checkbox-outline',
    iconBackground: '#EDE9FE',
    darkIconBackground: 'rgba(124, 58, 237, 0.2)',
    iconColor: '#7C3AED',
    darkIconColor: '#A78BFA',
  },
  {
    title: 'Sales Points',
    description: 'Track performance by location.',
    icon: 'bar-chart-outline',
    iconBackground: '#D1FAE5',
    darkIconBackground: 'rgba(5, 150, 105, 0.2)',
    iconColor: '#059669',
    darkIconColor: '#34D399',
  },
  {
    title: 'Debt Tracking',
    description: 'Monitor outstanding customer debt.',
    icon: 'card-outline',
    iconBackground: '#DBEAFE',
    darkIconBackground: 'rgba(37, 99, 235, 0.2)',
    iconColor: '#2563EB',
    darkIconColor: '#60A5FA',
  },
  {
    title: 'Suppliers',
    description: 'Manage supplier relationships.',
    icon: 'person-add-outline',
    iconBackground: '#FFEDD5',
    darkIconBackground: 'rgba(249, 115, 22, 0.2)',
    iconColor: '#F97316',
    darkIconColor: '#FB923C',
  },
  {
    title: 'Customers',
    description: 'View and manage your customers.',
    icon: 'people-outline',
    iconBackground: '#FFE4E6',
    darkIconBackground: 'rgba(220, 38, 38, 0.2)',
    iconColor: '#DC2626',
    darkIconColor: '#F87171',
  },
];

export default function CommerceScreen() {
  const { theme } = useThemeContext();
  const isDark = theme === 'dark';

  return (
    <SafeAreaView
      edges={['top', 'left', 'right']}
      style={{
        flex: 1,
        backgroundColor: isDark ? '#020617' : '#ffffff',
      }}
    >
      <SectionHeader title="Inventory Pro" />

      <SectionHeading
        title="Commerce"
        subtitle="Manage your sales, customers and more."
      />

      <View
        style={[
          styles.cardsContainer,
          {
            backgroundColor: isDark
              ? 'rgba(15, 23, 42, 0.85)'
              : 'rgba(242, 248, 253, 0.8)',
            borderColor: isDark ? '#1E293B' : '#FFFFFF',
            shadowOpacity: isDark ? 0 : 0.06,
            elevation: isDark ? 0 : 1,
          },
        ]}
      >
        {commerceActions.map((action) => (
          <DashboardShortcut
            key={action.title}
            title={action.title}
            description={action.description}
            icon={action.icon as keyof typeof Ionicons.glyphMap}
            iconBackground={
              isDark ? action.darkIconBackground : action.iconBackground
            }
            iconColor={isDark ? action.darkIconColor : action.iconColor}
            onPress={() => {
              if (action.title === 'Sales') {
                router.push('/(tabs)/commerce/sales');
              } else if (action.title === 'Sales Requests') {
                router.push('/(tabs)/commerce/sales-requests');
              } else if (action.title === 'Sales Points') {
                router.push('/(tabs)/commerce/sales-points');
              } else if (action.title === 'Debt Tracking') {
                router.push('/(tabs)/commerce/debt-tracking');
              } else if (action.title === 'Suppliers') {
                router.push('/(tabs)/commerce/supplier');
              } else if (action.title === 'Customers') {
                router.push('/(tabs)/commerce/customers');
              }
            }}
          />
        ))}
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  cardsContainer: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'flex-start',
    padding: 8,
    columnGap: 8,
    rowGap: 12,
    backgroundColor: 'rgba(242, 248, 253, 0.8)',
    borderRadius: 24,
    borderWidth: 1,
    borderColor: '#FFFFFF',
    marginHorizontal: 16,
    shadowColor: '#64748B',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.06,
    shadowRadius: 8,
    elevation: 1,
  },
});