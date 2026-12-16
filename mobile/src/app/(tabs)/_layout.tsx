import { Tabs } from 'expo-router/js-tabs';

import { Icon } from '@/components/icon';
import { tr } from '@/lib/i18n';
import { colors, webBottomGap } from '@/theme';

export default function TabsLayout() {
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: colors.burgundy,
        // Выбранная вкладка — бордовая на светлой подложке (макет Polaris; П-01).
        tabBarActiveBackgroundColor: colors.peach,
        tabBarItemStyle: { borderRadius: 12, marginHorizontal: 4, marginVertical: 4 },
        tabBarInactiveTintColor: colors.muted,
        tabBarStyle: { backgroundColor: colors.white, borderTopColor: colors.line, ...(webBottomGap ? { height: 56 + webBottomGap, paddingBottom: webBottomGap } : {}) },
        tabBarLabelStyle: { fontSize: 11, fontWeight: '600' },
      }}>
      <Tabs.Screen name="index" options={{ title: tr('Главная'), tabBarIcon: ({ color }) => <Icon name="home" color={String(color)} /> }} />
      <Tabs.Screen name="catalog" options={{ title: tr('Поиск'), tabBarIcon: ({ color }) => <Icon name="search" color={String(color)} /> }} />
      <Tabs.Screen name="mine" options={{ title: tr('Заявки'), tabBarIcon: ({ color }) => <Icon name="list" color={String(color)} /> }} />
      <Tabs.Screen name="profile" options={{ title: tr('Профиль'), tabBarIcon: ({ color }) => <Icon name="user" color={String(color)} /> }} />
    </Tabs>
  );
}
