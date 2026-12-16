import { useState } from 'react';

import { Button, Card, H2, P, Summary } from '@/components/ui';
import { aiRequest } from '@/lib/ai';
import { STATUS, type CaseStatus } from '@/lib/cases';
import { tr } from '@/lib/i18n';

type Stats = {
  total: number;
  recoveries: number;
  median_days: number | null;
  statuses: Partial<Record<CaseStatus, number>>;
  months: { month: string; total: number }[];
  districts: { district: string; total: number }[];
};

type Response = { statistics: Stats; trend: { month: string; previous_month: string; delta: number } | null };

export function AIStatistics() {
  const [result, setResult] = useState<Response | null>(null);
  const [demo, setDemo] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(false);
  const load = async (isDemo: boolean) => {
    setDemo(isDemo);
    setLoading(true);
    setError(false);
    setResult(null);
    try {
      setResult(await aiRequest<Response>('/ai/statistics?demo=' + isDemo));
    } catch {
      setError(true);
    } finally {
      setLoading(false);
    }
  };

  const stats = result?.statistics;
  return (
    <Card>
      <H2>{tr('Статистика заявок')}</H2>
      <Button title={tr('Обычные заявки')} variant={demo ? 'outline' : 'primary'} disabled={loading} onPress={() => load(false)} />
      <Button title={tr('Учебные заявки')} variant={demo ? 'primary' : 'outline'} disabled={loading} onPress={() => load(true)} />
      {loading ? <P>{tr('Загрузка статистики…')}</P> : null}
      {error ? <P>{tr('AI-проверка недоступна')}</P> : null}
      {stats ? (
        <>
          <Summary rows={[
            [tr('Всего заявок'), String(stats.total)],
            [tr('Подтверждённые обнаружения'), String(stats.recoveries)],
            [tr('Медианное время поиска (дни)'), stats.median_days == null ? '—' : String(stats.median_days)],
            ...Object.entries(STATUS).map(([key, label]): [string, string] => [tr(label), String(stats.statuses[key as CaseStatus] ?? 0)]),
          ]} />
          <H2>{tr('По месяцам')}</H2>
          <Summary rows={stats.months.map((m): [string, string] => [m.month, String(m.total)])} />
          {result?.trend ? <P>{tr('Изменение за {month} относительно {previous}: {delta}', {
            month: result.trend.month, previous: result.trend.previous_month, delta: result.trend.delta,
          })}</P> : null}
          <H2>{tr('По районам')}</H2>
          <Summary rows={stats.districts.map((d): [string, string] => [tr(d.district) || '—', String(d.total)])} />
        </>
      ) : null}
    </Card>
  );
}
