import { Tabs } from 'expo-router/js-tabs';

import { Icon } from '@/components/icon';
import { colors, webBottomGap } from '@/theme';

export default function TabsLayout() {
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: colors.accentDark,
        tabBarInactiveTintColor: colors.muted,
        tabBarStyle: { backgroundColor: colors.white, borderTopColor: colors.line, ...(webBottomGap ? { height: 56 + webBottomGap, paddingBottom: webBottomGap } : {}) },
        tabBarLabelStyle: { fontSize: 11, fontWeight: '600' },
      }}>
      <Tabs.Screen name="index" options={{ title: 'Главная', tabBarIcon: ({ color }) => <Icon name="home" color={String(color)} /> }} />
      <Tabs.Screen name="catalog" options={{ title: 'Поиск', tabBarIcon: ({ color }) => <Icon name="search" color={String(color)} /> }} />
      <Tabs.Screen name="mine" options={{ title: 'Заявки', tabBarIcon: ({ color }) => <Icon name="list" color={String(color)} /> }} />
      <Tabs.Screen name="profile" options={{ title: 'Профиль', tabBarIcon: ({ color }) => <Icon name="user" color={String(color)} /> }} />
    </Tabs>
  );
}
