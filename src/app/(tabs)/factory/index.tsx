import DashboardShortcut from '@/components/dashboard-shortcut';
import SectionHeader from '@/components/section-header';
import SectionHeading from '@/components/section-heading';
import { useThemeContext } from '@/context/theme-context';
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

const factoryActions = [
  {
    title: 'Recipes',
    description: 'Define and manage production recipes.',
    icon: 'cube-outline',
    iconBackground: '#DBEAFE',
    darkIconBackground: 'rgba(37, 99, 235, 0.2)',
    iconColor: '#2563EB',
    darkIconColor: '#60A5FA',
  },
  {
    title: 'Production Runs',
    description: 'Track and manage active runs.',
    icon: 'hammer-outline',
    iconBackground: '#EDE9FE',
    darkIconBackground: 'rgba(124, 58, 237, 0.2)',
    iconColor: '#7C3AED',
    darkIconColor: '#A78BFA',
  },
];

export default function FactoryScreen() {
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
        title="Factory"
        subtitle="Manage recipes and production runs."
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
        {factoryActions.map((action) => (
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
              if (action.title === 'Recipes') {
                router.push('/(tabs)/factory/recipes');
              } else if (action.title === 'Production Runs') {
                router.push('/(tabs)/factory/production-runs');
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