import { Redirect, router } from 'expo-router';
import { useCallback, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { Segments } from '@/components/coord-ui';
import { Button, Card, H2, Loading, Muted, Notice, P, Screen } from '@/components/ui';
import { summarize, weeklySpike, type Analytics, type Period } from '@/lib/analytics';
import { useAuth } from '@/lib/auth';
import { fmtDate } from '@/lib/format';
import { tr } from '@/lib/i18n';
import { supabase } from '@/lib/supabase';
import { useLoader } from '@/lib/use-loader';
import { colors } from '@/theme';

export default function AnalyticsScreen() {
  const { profile, loading, session } = useAuth();
  if (loading) return <Screen><Loading /></Screen>;
  if (!session) return <Redirect href={{ pathname: '/login', params: { next: '/analytics' } }} />;
  if (profile?.role !== 'coordinator') return <Redirect href="/" />;
  return <Report key={session.user.id} />;
}

function Metric({ label, value }: { label: string; value: string | number }) {
  return <View style={s.metric}><Text style={s.value}>{value}</Text><Muted>{label}</Muted></View>;
}

const short = (iso: string) => iso.slice(5).split('-').reverse().join('.');

function Report() {
  const [period, setPeriod] = useState<Period>('30');
  const [series, setSeries] = useState<'received' | 'found'>('received');
  const load = useCallback(async (): Promise<Analytics | null> => {
    const { data, error } = await supabase.rpc('coordinator_analytics');
    if (error || !data || data.days?.length !== 730) return null;
    return data;
  }, []);
  const { data, loading, refreshing, refresh } = useLoader(load);
  if (loading) return <Screen><Loading /></Screen>;
  if (!data) return (
    <Screen>
      <Notice tone="warning">{tr('Аналитика недоступна. Проверьте подключение и настройку функции coordinator_analytics в Supabase.')}</Notice>
      <Button title={tr('Обновить данные')} onPress={refresh} loading={refreshing} />
    </Screen>
  );
  const report = summarize(data, period);
  const week = weeklySpike(data);
  const peak = Math.max(1, ...report.buckets.map(b => b[series]));
  const previous = report.previous;
  return (
    <Screen refreshing={refreshing} onRefresh={refresh}>
      <H2>{tr('Сейчас')}</H2>
      <Card style={s.grid}>
        <Metric label={tr('Поступило сегодня')} value={data.receivedToday} />
        <Metric label={tr('Активные поиски')} value={data.active} />
        <Metric label={tr('В работе до публикации')} value={data.pending} />
        <Metric label={tr('Новые без проверки ≥ 24 ч')} value={data.waiting} />
      </Card>
      {data.waiting > 0 ? (
        <Notice title={tr('Проверьте очередь')} tone="warning" icon="alert">
          <P>{tr('Начните с новых заявок, которые ждут больше суток.')}</P>
          <Button title={tr('Открыть входящие')} variant="outline" style={{ marginTop: 8 }}
            onPress={() => router.navigate({ pathname: '/coord/inbox', params: { tab: 'new' } })} />
        </Notice>
      ) : null}

      <H2>{tr('Нагрузка за 7 полных дней')}</H2>
      {!week ? <Muted>{tr('Для проверки всплесков нужно 63 полных дня истории.')}</Muted> : (
        <Notice title={week.spike ? tr('Необычный рост обращений') : tr('Резкого роста нет')} tone={week.spike ? 'warning' : 'peach'}>
          <P>{tr('Поступило {n}. Медиана за 8 предыдущих недель — {usual}. Порог всплеска — {limit}.',
            { n: week.count, usual: week.usual, limit: week.threshold })}</P>
          {week.spike ? <P>{tr('Проверьте очередь и распределите обращения между координаторами.')}</P> : null}
        </Notice>
      )}

      <H2>{tr('Итоги периода')}</H2>
      <Segments<Period> value={period} onChange={setPeriod} items={[
        ['7', tr('7 дней')], ['30', tr('30 дней')], ['365', tr('365 дней')],
      ]} />
      <Muted>{fmtDate(report.start)} — {fmtDate(report.end)} · {tr('Бишкек')}</Muted>
      <Card style={s.grid}>
        <Metric label={tr('Поступило заявок')} value={report.received} />
        <Metric label={tr('Завершено поисков')} value={report.closed} />
        <Metric label={tr('Найдено по заявкам')} value={report.found} />
        <Metric label={tr('Доля среди завершённых')} value={report.success === null ? '—' : report.success + '%'} />
        <Metric label={tr('Среднее время от заявки до закрытия, ч')} value={report.averageHours ?? '—'} />
      </Card>
      <Muted>{tr('Завершения учитываются по дате закрытия. Учебные записи с меткой is_demo исключены.')}</Muted>
      <Card style={{ marginTop: 12 }}>
        {previous === null ? <Muted>{tr('Недостаточно истории для сравнения двух периодов.')}</Muted> : (
          <P>{tr('За предыдущий период поступило {old}, за выбранный — {now}.', { old: previous, now: report.received })}
            {report.change !== null ? ' ' + tr('Изменение за период {change}%.', {
              change: (report.change > 0 ? '+' : '') + report.change,
            }) : null}</P>
        )}
      </Card>
      <H2>{tr('Динамика')}</H2>
      <Segments<'received' | 'found'> value={series} onChange={setSeries}
        items={[['received', tr('Поступило заявок')], ['found', tr('Найдено по заявкам')]]} />
      <Card>
        {report.buckets.map(b => (
          <View key={b.start} style={s.row}>
            <Text style={s.date}>{short(b.start)}{b.start === b.end ? '' : '–' + short(b.end)}</Text>
            <View style={s.track}>
              <View style={{ height: 10, borderRadius: 5, width: `${100 * b[series] / peak}%`,
                backgroundColor: series === 'found' ? colors.green : colors.accent }} />
            </View>
            <Text style={s.count}>{b[series]}</Text>
          </View>
        ))}
      </Card>
      <Button title={tr('Обновить данные')} variant="outline" onPress={refresh} loading={refreshing} style={{ marginTop: 12 }} />
    </Screen>
  );
}

const s = StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 16 },
  metric: { width: '48%', gap: 3 },
  value: { fontSize: 24, fontWeight: '800', color: colors.ink },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 6 },
  date: { color: colors.muted, fontSize: 13, width: 96, fontVariant: ['tabular-nums'] },
  track: { flex: 1, backgroundColor: colors.grayBg, borderRadius: 5 },
  count: { color: colors.ink, fontWeight: '700', minWidth: 24, textAlign: 'right' },
});
