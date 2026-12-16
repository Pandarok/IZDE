import { useState } from 'react';

import { Segments, useCoordData } from '@/components/coord-ui';
import { CaseCard, Empty, H1, Loading, Screen, Sub } from '@/components/ui';
import { tr } from '@/lib/i18n';

type Tab = 'active' | 'done';

/** Поиски: опубликованные ориентировки и завершённые случаи. */
export default function Searches() {
  const [tab, setTab] = useState<Tab>('active');
  const { data, loading, refreshing, refresh } = useCoordData();
  const cases = data?.cases ?? [];
  const sightings = data?.sightings ?? [];
  const active = cases.filter(c => c.status === 'published');
  const done = cases.filter(c => c.status === 'closed' || c.status === 'rejected');
  const list = tab === 'active' ? active : done;

  return (
    <Screen brandHeader refreshing={refreshing} onRefresh={refresh}>
      <H1>{tr('Поиски')}</H1>
      <Sub>{tr('Опубликованные ориентировки, сообщения очевидцев и завершённые случаи.')}</Sub>
      <Segments<Tab>
        items={[
          ['active', tr('Активные'), active.length],
          ['done', tr('Завершённые'), done.length],
        ]}
        value={tab}
        onChange={setTab}
      />
      {loading ? (
        <Loading />
      ) : list.length ? (
        list.map(c => {
          const fresh = sightings.filter(x => x.case_id === c.id && !x.handled_at).length;
          return <CaseCard key={c.id} c={c} review extra={fresh ? tr('новых сообщений: {n}', { n: fresh }) : undefined} />;
        })
      ) : (
        <Empty>{tab === 'active' ? tr('Активных поисков нет') : tr('Завершённых поисков пока нет')}</Empty>
      )}
    </Screen>
  );
}
