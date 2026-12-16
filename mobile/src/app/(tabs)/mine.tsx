import { useCallback } from 'react';
import { router } from 'expo-router';

import { Button, Card, CaseCard, Empty, H1, Loading, Muted, Screen, Sub } from '@/components/ui';
import { useAuth } from '@/lib/auth';
import { fetchMyCases } from '@/lib/cases';
import { resolvePhotos } from '@/lib/photos';
import { useLoader } from '@/lib/use-loader';
import { tr } from '@/lib/i18n';

export default function MineScreen() {
  const { session } = useAuth();
  const userId = session?.user.id ?? null;
  const load = useCallback(async () => {
    if (!userId) return [];
    const list = await fetchMyCases(userId);
    await resolvePhotos(list.map(c => c.photo_paths[0]));
    return list;
  }, [userId]);
  const { data, loading, refreshing, refresh } = useLoader(load);

  if (!session) {
    return (
      <Screen brandHeader>
        <H1>{tr('Мои заявки')}</H1>
        <Sub>{tr('Войдите, чтобы подавать заявки и следить за их статусом.')}</Sub>
        <Button title={tr('Войти')} onPress={() => router.push({ pathname: '/login', params: { next: '/mine' } })} />
      </Screen>
    );
  }

  return (
    <Screen brandHeader refreshing={refreshing} onRefresh={refresh}>
      <H1>{tr('Мои заявки')}</H1>
      <Sub>{tr('Следите за результатами проверки.')}</Sub>
      {loading ? <Loading /> : data?.length ? data.map(c => <CaseCard key={c.id} c={c} />) : <Empty>{tr('У вас пока нет заявок')}</Empty>}
      <Button title={tr('Подать заявку')} icon="plus" onPress={() => router.push('/new/rules')} style={{ marginTop: 12 }} />
      {data?.length ? (
        <Card style={{ marginTop: 16 }}>
          <Muted>{tr('Потяните список вниз, чтобы обновить статусы.')}</Muted>
        </Card>
      ) : null}
    </Screen>
  );
}
