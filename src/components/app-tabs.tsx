import { NativeTabs } from 'expo-router/native-tabs';

import { Colors } from '@/constants/theme';
import { useThemeContext } from '@/context/theme-context';

export default function AppTabs() {
  const { theme } = useThemeContext();
  const colors = Colors[theme];

  return (
    <NativeTabs
      backgroundColor={colors.background}
      indicatorColor={colors.backgroundElement}
      labelStyle={{ selected: { color: colors.text } }}
    >
      <NativeTabs.Trigger name="index">
        <NativeTabs.Trigger.Label>Dashboard</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon sf="house" md="home" />
      </NativeTabs.Trigger>

      <NativeTabs.Trigger name="inventory">
        <NativeTabs.Trigger.Label>Inventory</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon sf="cube.box" md="inventory_2" />
      </NativeTabs.Trigger>

      <NativeTabs.Trigger name="commerce">
        <NativeTabs.Trigger.Label>Commerce</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon sf="cart" md="shopping_cart" />
      </NativeTabs.Trigger>

      <NativeTabs.Trigger name="factory">
        <NativeTabs.Trigger.Label>Factory</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon sf="gearshape.2" md="factory" />
      </NativeTabs.Trigger>
    </NativeTabs>
  );
}