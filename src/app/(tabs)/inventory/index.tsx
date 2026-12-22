import DashboardShortcut from '@/components/dashboard-shortcut';
import SectionHeader from '@/components/section-header';
import SectionHeading from '@/components/section-heading';
import { useThemeContext } from '@/context/theme-context';
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

const inventoryActions = [
  {
    title: 'Items',
    description: 'View and manage your products and items.',
    icon: 'cube-outline',
    iconBackground: '#DBEAFE',
    darkIconBackground: 'rgba(37, 99, 235, 0.2)',
    iconColor: '#2563EB',
    darkIconColor: '#60A5FA',
  },
  {
    title: 'Stock Browser',
    description: 'Check stock levels and availability.',
    icon: 'search-outline',
    iconBackground: '#EDE9FE',
    darkIconBackground: 'rgba(124, 58, 237, 0.2)',
    iconColor: '#7C3AED',
    darkIconColor: '#A78BFA',
  },
  {
    title: 'Receive Requests',
    description: 'View and process incoming requests.',
    icon: 'download-outline',
    iconBackground: '#D1FAE5',
    darkIconBackground: 'rgba(5, 150, 105, 0.2)',
    iconColor: '#059669',
    darkIconColor: '#34D399',
  },
  {
    title: 'Transfers',
    description: 'Move stock between locations.',
    icon: 'swap-horizontal-outline',
    iconBackground: '#DBEAFE',
    darkIconBackground: 'rgba(37, 99, 235, 0.2)',
    iconColor: '#2563EB',
    darkIconColor: '#60A5FA',
  },
  {
    title: 'Storage Points',
    description: 'Manage your storage locations.',
    icon: 'location-outline',
    iconBackground: '#FFEDD5',
    darkIconBackground: 'rgba(249, 115, 22, 0.2)',
    iconColor: '#F97316',
    darkIconColor: '#FB923C',
  },
  {
    title: 'Thresholds',
    description: 'Set and monitor stock thresholds.',
    icon: 'warning-outline',
    iconBackground: '#FFE4E6',
    darkIconBackground: 'rgba(220, 38, 38, 0.2)',
    iconColor: '#DC2626',
    darkIconColor: '#F87171',
  },
  {
    title: 'Disputes',
    description: 'View and resolve stock disputes.',
    icon: 'alert-circle-outline',
    iconBackground: '#EDE9FE',
    darkIconBackground: 'rgba(124, 58, 237, 0.2)',
    iconColor: '#7C3AED',
    darkIconColor: '#A78BFA',
  },
];

export default function InventoryScreen() {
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
        title="Inventory"
        subtitle="Manage your stock, requests and more."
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
        {inventoryActions.map((action) => (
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
              if (action.title === 'Items') {
                router.push('/inventory/items');
              } else if (action.title === 'Stock Browser') {
                router.push('/(tabs)/inventory/stock-browser');
              } else if (action.title === 'Receive Requests') {
                router.push('/(tabs)/inventory/receive-requests');
              } else if (action.title === 'Transfers') {
                router.push('/(tabs)/inventory/transfers');
              } else if (action.title === 'Storage Points') {
                router.push('/(tabs)/inventory/storage-points');
              } else if (action.title === 'Thresholds') {
                router.push('/(tabs)/inventory/thresholds');
              } else if (action.title === 'Disputes') {
                router.push('/(tabs)/inventory/disputes');
              }
            }}
            fullWidth={action.title === 'Disputes'}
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