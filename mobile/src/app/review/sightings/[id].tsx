import { useLocalSearchParams } from 'expo-router';
import { useCallback, useState } from 'react';
import { Linking, StyleSheet, View } from 'react-native';

import { useToast } from '@/components/toast';
import { Badge, Button, Card, Empty, H1, Loading, Muted, P, Screen, Sub } from '@/components/ui';
import { fetchSightings, markSightingHandled } from '@/lib/coord';
import { fmtDate, fmtDateTime, fmtTime } from '@/lib/format';
import { tr } from '@/lib/i18n';
import { errText } from '@/lib/supabase';
import { useLoader } from '@/lib/use-loader';

/** Сообщения очевидцев по ориентировке. */
export default function SightingsScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const toast = useToast();
  const [busy, setBusy] = useState<number | null>(null);
  const load = useCallback(() => fetchSightings(id), [id]);
  const { data, loading, refreshing, refresh, reload } = useLoader(load);

  const handle = async (sid: number) => {
    setBusy(sid);
    try {
      await markSightingHandled(sid);
      toast(tr('Отмечено как проверенное'));
      reload();
    } catch (e) {
      toast(errText(e));
    }
    setBusy(null);
  };

  return (
    <Screen refreshing={refreshing} onRefresh={refresh}>
      <H1>{tr('Сообщения очевидцев')}</H1>
      <Sub>{tr('Проверьте сведения и при необходимости передайте их следователю.')}</Sub>
      {loading ? (
        <Loading />
      ) : data?.length ? (
        data.map(x => (
          <Card key={x.id}>
            <View style={s.top}>
              <Muted>{fmtDateTime(x.created_at)}</Muted>
              <Badge label={x.handled_at ? tr('Проверено') : tr('Новое')} />
            </View>
            <P>
              {tr('Видели')}: {fmtDate(x.seen_date)}
              {x.seen_time ? ', ' + fmtTime(x.seen_time) : ''} · {x.place}
            </P>
            {x.note ? <P>{x.note}</P> : null}
            {x.contact_phone ? (
              <Button title={x.contact_phone} icon="phone" variant="outline" onPress={() => Linking.openURL('tel:' + x.contact_phone.replace(/\s/g, ''))} style={{ marginTop: 8 }} />
            ) : null}
            {!x.handled_at ? (
              <Button title={tr('Отметить проверенным')} variant="dark" loading={busy === x.id} disabled={busy !== null} onPress={() => handle(x.id)} style={{ marginTop: 8 }} />
            ) : null}
          </Card>
        ))
      ) : (
        <Empty>{tr('Сообщений пока нет')}</Empty>
      )}
    </Screen>
  );
}

const s = StyleSheet.create({ top: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 } });
