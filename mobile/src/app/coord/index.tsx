import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { Hint, StatTile, useCoordData } from '@/components/coord-ui';
import { Button, CaseCard, Empty, H1, H2, Loading, Notice, Screen, Sub } from '@/components/ui';
import { useAuth } from '@/lib/auth';
import type { CaseStatus } from '@/lib/cases';
import { tr } from '@/lib/i18n';

/** Рабочая панель координатора (макет Polaris, раздел 04). */
export default function CoordinatorHome() {
  const { profile } = useAuth();
  const { data, loading, refreshing, refresh } = useCoordData();
  const cases = data?.cases ?? [];
  const count = (s: CaseStatus) => cases.filter(c => c.status === s).length;
  const fresh = cases.filter(c => ['new', 'in_review', 'needs_info'].includes(c.status));
  const unhandled = (data?.sightings ?? []).filter(x => !x.handled_at).length;
  const inbox = (tab: string) => router.navigate({ pathname: '/coord/inbox', params: { tab } });

  return (
    <Screen brandHeader refreshing={refreshing} onRefresh={refresh}>
      <H1>{profile?.full_name ? tr('Рабочая панель · {name}', { name: profile.full_name }) : tr('Рабочая панель')}</H1>
      <Sub>{tr('Обращения и поиски, требующие внимания.')}</Sub>
      {loading ? (
        <Loading />
      ) : (
        <>
          <View style={s.grid}>
            <StatTile value={count('new')} label={tr('Новые заявки')} hot={count('new') > 0} onPress={() => inbox('new')} />
            <StatTile value={count('in_review')} label={tr('На проверке')} onPress={() => inbox('in_review')} />
            <StatTile value={count('published')} label={tr('Активные поиски')} onPress={() => router.navigate('/coord/searches')} />
            <StatTile value={count('needs_info')} label={tr('Нужны уточнения')} hot={count('needs_info') > 0} onPress={() => inbox('needs_info')} />
          </View>
          {profile?.role === 'coordinator' ? (
            <Button title={tr('Умная аналитика')} variant="outline" onPress={() => router.push('/analytics')} />
          ) : null}
          {unhandled ? (
            <Notice title={tr('Новые сообщения очевидцев: {n}', { n: unhandled })} icon="alert">
              <Button title={tr('Открыть поиски')} variant="dark" onPress={() => router.navigate('/coord/searches')} style={{ marginTop: 8 }} />
            </Notice>
          ) : null}
          <H2>{tr('Новые обращения')}</H2>
          {fresh.length ? fresh.slice(0, 4).map(c => <CaseCard key={c.id} c={c} review />) : <Empty>{tr('Новых обращений нет')}</Empty>}
          <Button title={tr('Открыть входящие')} onPress={() => inbox('new')} style={{ marginTop: 12 }} />
        </>
      )}
      <Hint>{tr('Координатор · рабочий доступ. Данные заявителей видите только вы и другие координаторы.')}</Hint>
    </Screen>
  );
}

const s = StyleSheet.create({ grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginVertical: 12 } });
