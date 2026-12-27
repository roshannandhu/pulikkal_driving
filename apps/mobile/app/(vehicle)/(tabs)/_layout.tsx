import { colors } from '@pulikkal/shared/tokens';
import { Tabs } from 'expo-router';
import { HeaderMeta } from '../../../src/ui/HeaderMeta';
import { TabIcon } from '../../../src/ui/TabIcon';

// docs/10 §5 (D-109): the Vehicle In-charge's only tabs are Vehicle log and More.
export default function VehicleTabsLayout() {
  return (
    <Tabs
      backBehavior="history"
      screenOptions={{
        headerStyle: { backgroundColor: colors.black },
        headerTintColor: colors.white,
        headerTitleStyle: { fontWeight: '700' },
        headerRight: () => <HeaderMeta />,
        tabBarActiveTintColor: colors.red,
        tabBarInactiveTintColor: colors.textMuted,
        tabBarStyle: {
          height: 64,
          paddingTop: 6,
          paddingBottom: 8,
          backgroundColor: colors.surface,
          borderTopColor: colors.border,
        },
        tabBarLabelStyle: {
          fontSize: 11,
          fontWeight: '500',
        },
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: 'Vehicle log',
          tabBarIcon: ({ color }) => <TabIcon name="car" color={color} />,
        }}
      />
      <Tabs.Screen
        name="more"
        options={{
          title: 'More',
          tabBarIcon: ({ color }) => <TabIcon name="more" color={color} />,
        }}
      />
    </Tabs>
  );
}
