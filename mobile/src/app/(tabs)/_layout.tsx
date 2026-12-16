import { Redirect } from 'expo-router';
import { Tabs } from 'expo-router/js-tabs';

import { Icon } from '@/components/icon';
import { tabScreenOptions } from '@/components/tab-options';
import { useAuth } from '@/lib/auth';
import { tr } from '@/lib/i18n';

export default function TabsLayout() {
  const { profile } = useAuth();
  // Координатор работает в своём разделе: рабочая панель, входящие, поиски.
  if (profile?.role === 'coordinator') return <Redirect href="/coord" />;
  return (
    <Tabs screenOptions={tabScreenOptions}>
      <Tabs.Screen name="index" options={{ title: tr('Главная'), tabBarIcon: ({ color }) => <Icon name="home" color={String(color)} /> }} />
      <Tabs.Screen name="catalog" options={{ title: tr('Поиск'), tabBarIcon: ({ color }) => <Icon name="search" color={String(color)} /> }} />
      <Tabs.Screen name="mine" options={{ title: tr('Заявки'), tabBarIcon: ({ color }) => <Icon name="list" color={String(color)} /> }} />
      <Tabs.Screen name="profile" options={{ title: tr('Профиль'), tabBarIcon: ({ color }) => <Icon name="user" color={String(color)} /> }} />
    </Tabs>
  );
}
