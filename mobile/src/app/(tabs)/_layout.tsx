import { Redirect } from 'expo-router';
import { Tabs } from 'expo-router/js-tabs';

import { Icon } from '@/components/icon';
import { tabScreenOptions } from '@/components/tab-options';
import { useAuth } from '@/lib/auth';
import { tr } from '@/lib/i18n';

export default function TabsLayout() {
  const { profile, account } = useAuth();
  // Координатор работает в своём разделе: рабочая панель, входящие, поиски.
  if (profile?.role === 'coordinator') return <Redirect href="/coord" />;
  return (
    <Tabs screenOptions={tabScreenOptions}>
      <Tabs.Screen name="index" options={{ title: tr('Главная'), tabBarIcon: ({ color }) => <Icon name="home" color={String(color)} /> }} />
      <Tabs.Screen name="catalog" options={{ title: tr('Ориентировки'), tabBarIcon: ({ color }) => <Icon name="search" color={String(color)} /> }} />
      {/* Заявитель не отслеживает статусы (пожелание организации): «Мои заявки» скрыты. */}
      <Tabs.Screen name="mine" options={{ href: null }} />
      {/* Профиль — только для входа по e-mail; анонимному заявителю он не нужен. */}
      <Tabs.Screen name="profile" options={account ? { title: tr('Профиль'), tabBarIcon: ({ color }) => <Icon name="user" color={String(color)} /> } : { href: null }} />
    </Tabs>
  );
}
