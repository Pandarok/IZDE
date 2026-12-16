import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';

import { Segments, useCoordData } from '@/components/coord-ui';
import { TextField } from '@/components/fields';
import { CaseCard, Empty, H1, Loading, Screen, Sub } from '@/components/ui';
import type { CaseStatus } from '@/lib/cases';
import { tr } from '@/lib/i18n';

type Tab = 'new' | 'in_review' | 'needs_info';
const digits = (v: string) => v.replace(/\D/g, '');

/** Входящие заявки: «Новые / Проверка / Уточнить» и поиск по имени, номеру или телефону. */
export default function Inbox() {
  const params = useLocalSearchParams<{ tab?: Tab }>();
  const tab: Tab = params.tab === 'in_review' || params.tab === 'needs_info' ? params.tab : 'new';
  const [query, setQuery] = useState('');
  const { data, loading, refreshing, refresh } = useCoordData();
  const cases = data?.cases ?? [];
  const count = (st: CaseStatus) => cases.filter(c => c.status === st).length;

  const q = query.trim().toLowerCase();
  const list = cases.filter(c => {
    if (c.status !== tab) return false;
    if (!q) return true;
    const phone = digits(q).length >= 3 && digits(c.applicant_phone).includes(digits(q));
    return c.full_name.toLowerCase().includes(q) || c.code.toLowerCase().includes(q) || phone;
  });

  return (
    <Screen brandHeader refreshing={refreshing} onRefresh={refresh}>
      <H1>{tr('Входящие заявки')}</H1>
      <Sub>{tr('Проверьте данные и решите, что дальше: публикация или уточнение.')}</Sub>
      <TextField label={tr('Поиск')} placeholder={tr('Имя, номер заявки или телефон')} value={query} onChange={setQuery} testID="inbox-search" />
      <Segments<Tab>
        items={[
          ['new', tr('Новые'), count('new')],
          ['in_review', tr('Проверка'), count('in_review')],
          ['needs_info', tr('Уточнить'), count('needs_info')],
        ]}
        value={tab}
        onChange={t => router.setParams({ tab: t })}
      />
      {loading ? <Loading /> : list.length ? list.map(c => <CaseCard key={c.id} c={c} review />) : <Empty>{q ? tr('Ничего не найдено') : tr('Здесь пока пусто')}</Empty>}
    </Screen>
  );
}
