import { Redirect } from 'expo-router';
import { useEffect, useState } from 'react';
import { Tabs } from 'expo-router/js-tabs';

import { Icon } from '@/components/icon';
import { tabScreenOptions } from '@/components/tab-options';
import { useAuth } from '@/lib/auth';
import { countNewCases } from '@/lib/coord';
import { tr } from '@/lib/i18n';

/** Раздел координатора (макет Polaris, раздел 04). Доступ дополнительно проверяет база. */
/** Число новых заявок для значка на вкладке «Входящие»; обновляется раз в минуту. */
function useNewCount(enabled: boolean) {
  const [count, setCount] = useState(0);
  useEffect(() => {
    if (!enabled) return;
    let alive = true;
    const tick = () => countNewCases().then(n => alive && setCount(n)).catch(() => {});
    tick();
    const timer = setInterval(tick, 60_000);
    return () => {
      alive = false;
      clearInterval(timer);
    };
  }, [enabled]);
  return count;
}

export default function CoordinatorLayout() {
  const { session, profile } = useAuth();
  const fresh = useNewCount(profile?.role === 'coordinator');
  if (!session) return <Redirect href={{ pathname: '/login', params: { next: '/coord' } }} />;
  if (profile && profile.role !== 'coordinator') return <Redirect href="/" />;
  return (
    <Tabs screenOptions={tabScreenOptions}>
      <Tabs.Screen name="index" options={{ title: tr('Главная'), tabBarIcon: ({ color }) => <Icon name="home" color={String(color)} /> }} />
      <Tabs.Screen name="inbox" options={{ title: tr('Входящие'), tabBarBadge: fresh || undefined, tabBarIcon: ({ color }) => <Icon name="inbox" color={String(color)} /> }} />
      <Tabs.Screen name="searches" options={{ title: tr('Поиски'), tabBarIcon: ({ color }) => <Icon name="pin" color={String(color)} /> }} />
      <Tabs.Screen name="profile" options={{ title: tr('Профиль'), tabBarIcon: ({ color }) => <Icon name="user" color={String(color)} /> }} />
    </Tabs>
  );
}
