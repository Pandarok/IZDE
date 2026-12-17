import { Stack, router, useLocalSearchParams } from 'expo-router';
import { useCallback, useState } from 'react';
import { Alert, Linking, Platform, StyleSheet, Text, View } from 'react-native';

import { CheckLine } from '@/components/coord-ui';
import { useToast } from '@/components/toast';
import { Badge, Button, Card, Empty, H2, Loading, Muted, Notice, P, Photo, Screen, Summary } from '@/components/ui';
import { ALL_FIELDS, fieldText, healthFlagsText, STATUS, type CaseStatus } from '@/lib/cases';
import { CLOSE_REASONS, completeness, fetchCaseForReview, fetchClarifications, fetchSightings, posterEditorUrl, resolveClarification, updateCase } from '@/lib/coord';
import { ageText, fmtDate, fmtDateTime, fmtTime } from '@/lib/format';
import { tr } from '@/lib/i18n';
import { resolvePhotos } from '@/lib/photos';
import { errText } from '@/lib/supabase';
import { useLoader } from '@/lib/use-loader';
import { colors } from '@/theme';

/** Сайт координатора: в браузере — в той же вкладке (вход общий), на телефоне — в браузере. */
function openUrl(url: string) {
  if (!url) return;
  if (Platform.OS === 'web') window.location.assign(url);
  else Linking.openURL(url);
}

/** Подтверждение действия: на телефоне — системный диалог, в браузере — confirm. */
function confirm(message: string, action: () => void) {
  if (Platform.OS === 'web') {
    if (window.confirm(message)) action();
    return;
  }
  Alert.alert(tr('Подтвердите'), message, [
    { text: tr('Отмена'), style: 'cancel' },
    { text: tr('Да'), onPress: action },
  ]);
}

/** Проверка заявки координатором (макет Polaris, разделы 04–05). */
export default function ReviewScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const load = useCallback(async () => {
    const c = await fetchCaseForReview(id);
    if (!c) return null;
    const [sightings, requests, match] = await Promise.all([
      fetchSightings(id),
      fetchClarifications(id),
      c.possible_match ? fetchCaseForReview(c.possible_match) : Promise.resolve(null),
    ]);
    await resolvePhotos(c.photo_paths);
    return { c, sightings, requests, match };
  }, [id]);
  const { data, loading, refreshing, refresh, reload } = useLoader(load);

  if (loading) return <Screen><Loading /></Screen>;
  if (!data) return <Screen><Empty>{tr('Заявка не найдена или у вас нет к ней доступа')}</Empty></Screen>;
  const { c, sightings, requests, match } = data;

  const act = async (fn: () => Promise<unknown>, done: string) => {
    setBusy(true);
    try {
      await fn();
      toast(done);
      reload();
    } catch (e) {
      toast(errText(e));
    }
    setBusy(false);
  };
  const setStatus = (status: CaseStatus, done: string) => act(() => updateCase(c.id, { status }), done);

  const checks = completeness(c);
  const okCount = checks.filter(([, ok]) => ok).length;
  const open = c.status === 'new' || c.status === 'in_review' || c.status === 'needs_info';
  const fresh = sightings.filter(x => !x.handled_at).length;
  const pendingRequests = requests.filter(r => !r.resolved_at);
  const go = (pathname: '/review/request/[id]' | '/review/publish/[id]' | '/review/close/[id]' | '/review/sightings/[id]') =>
    router.push({ pathname, params: { id: c.id } });

  return (
    <Screen refreshing={refreshing} onRefresh={refresh}>
      <Stack.Screen options={{ title: c.code }} />
      <View style={s.head}>
        <Photo path={c.photo_paths[0]} style={{ width: 90, height: 104 }} />
        <View style={{ flex: 1, gap: 4, minWidth: 0 }}>
          <Text style={s.overline}>{c.code} · {fmtDateTime(c.created_at)}</Text>
          <Text style={s.name}>{c.full_name}</Text>
          <Muted>{ageText(c)} · {c.district ? tr(c.district) + ' · ' : ''}{fmtDate(c.missing_date)}</Muted>
          <View style={{ flexDirection: 'row', gap: 6, flexWrap: 'wrap' }}>
            <Badge status={c.status} />
            {c.kind === 'quick' ? <Badge label={tr('Быстрая заявка')} /> : null}
            {c.verified ? <Badge label={tr('Данные проверены')} /> : null}
          </View>
        </View>
      </View>

      {match ? (
        <Notice title={tr('Возможный повтор')} tone="warning" icon="alert">
          <Text style={{ color: colors.warningText, fontSize: 15, lineHeight: 21 }}>
            {tr('Похожая заявка уже есть: {code} ({name}, {status}).', { code: match.code, name: match.full_name, status: tr(STATUS[match.status]) })}
          </Text>
          <Button title={tr('Открыть {code}', { code: match.code })} variant="outline" onPress={() => router.push({ pathname: '/review/[id]', params: { id: match.id } })} style={{ marginTop: 10 }} />
        </Notice>
      ) : null}

      {c.health_flags?.length ? (
        <Notice title={healthFlagsText(c.health_flags)} tone="warning" icon="alert">
          {tr('В ориентировке выделить красным.')}
        </Notice>
      ) : null}

      {c.status === 'needs_info' && c.info_request ? (
        <Notice title={tr('Запрошено уточнение')} icon="info">
          {c.info_request}
        </Notice>
      ) : null}

      {pendingRequests.length ? (
        <Card>
          <H2 style={{ marginTop: 0 }}>{tr('Сообщения заявителя')}</H2>
          {pendingRequests.map(r => (
            <View key={r.id} style={s.request}>
              <P>{r.message}</P>
              <Muted>{fmtDateTime(r.created_at)}</Muted>
              <Button title={tr('Отметить решённым')} variant="outline" disabled={busy} onPress={() => act(() => resolveClarification(r.id), tr('Отмечено'))} style={{ marginTop: 8 }} />
            </View>
          ))}
        </Card>
      ) : null}

      {open ? (
        <Card>
          <View style={s.cardHead}>
            <H2 style={{ marginTop: 0 }}>{tr('Проверка полноты')}</H2>
            <Text style={s.score}>{okCount}/{checks.length}</Text>
          </View>
          {checks.map(([label, ok]) => (
            <CheckLine key={label} ok={ok} label={label} />
          ))}
          {c.kind === 'quick' ? <Muted style={{ marginTop: 6 }}>{tr('Быстрая заявка: опубликовать можно после того, как заявитель дополнит анкету.')}</Muted> : null}
        </Card>
      ) : null}

      <Card>
        <H2 style={{ marginTop: 0 }}>{tr('Контакт заявителя')}</H2>
        <P>{c.applicant_name || tr('Имя не указано')}</P>
        <Muted>{c.applicant_phone || tr('Телефон не указан')}</Muted>
        {c.applicant_phone ? (
          <Button title={tr('Позвонить заявителю')} icon="phone" variant="outline" onPress={() => Linking.openURL('tel:' + c.applicant_phone.replace(/\s/g, ''))} style={{ marginTop: 10 }} />
        ) : null}
      </Card>

      {open ? (
        <View style={s.actions}>
          {c.status === 'new' ? <Button title={tr('Взять на проверку')} variant="dark" loading={busy} onPress={() => setStatus('in_review', tr('Заявка взята на проверку'))} /> : null}
          <Button title={tr('Проверить публикацию')} icon="check" disabled={busy} onPress={() => go('/review/publish/[id]')} />
          <Button title={tr('Запросить уточнение')} variant="outline" disabled={busy} onPress={() => go('/review/request/[id]')} />
          {c.status === 'needs_info' ? (
            <Button title={tr('Вернуть на проверку')} variant="outline" disabled={busy} onPress={() => setStatus('in_review', tr('Заявка снова на проверке'))} />
          ) : null}
          <Button
            title={tr('Отклонить заявку')}
            variant="outline"
            disabled={busy}
            onPress={() => confirm(tr('Отклонить заявку {code}? Заявитель увидит статус «Отклонена».', { code: c.code }), () => setStatus('rejected', tr('Заявка отклонена')))}
          />
        </View>
      ) : null}

      {c.status === 'published' ? (
        <View style={s.actions}>
          <Button title={fresh ? tr('Сообщения очевидцев · новых: {n}', { n: fresh }) : tr('Сообщения очевидцев ({n})', { n: sightings.length })} variant="dark" onPress={() => go('/review/sightings/[id]')} />
          <Button title={tr('Открыть ориентировку')} variant="outline" onPress={() => router.push({ pathname: '/case/[id]', params: { id: c.id } })} />
          <Button title={tr('Завершить поиск')} onPress={() => go('/review/close/[id]')} />
          <Button title={tr('Картинка ориентировки (PNG)')} icon="image" variant="outline" onPress={() => openUrl(posterEditorUrl(c.id))} />
        </View>
      ) : null}

      {c.status === 'closed' ? (
        <Card>
          <H2 style={{ marginTop: 0 }}>{tr('Поиск завершён')}</H2>
          <P>{tr(CLOSE_REASONS.find(([k]) => k === c.close_reason)?.[1] ?? 'Причина не указана')}</P>
          {c.close_note ? <Muted>{c.close_note}</Muted> : null}
          {sightings.length ? <Button title={tr('Сообщения очевидцев ({n})', { n: sightings.length })} variant="outline" onPress={() => go('/review/sightings/[id]')} style={{ marginTop: 10 }} /> : null}
        </Card>
      ) : null}

      {c.status === 'rejected' ? (
        <Button title={tr('Вернуть на проверку')} variant="outline" loading={busy} onPress={() => setStatus('in_review', tr('Заявка снова на проверке'))} />
      ) : null}

      <H2>{tr('Данные заявки')}</H2>
      <Card>
        <Summary rows={rows(c)} />
        <View style={s.photos}>
          {c.photo_paths.map(p => (
            <Photo key={p} path={p} style={s.photo} />
          ))}
        </View>
      </Card>
    </Screen>
  );
}

function rows(c: Record<string, unknown>): [string, string][] {
  return ALL_FIELDS.map(f => {
    return [f.label, fieldText(f, c[f.key], { date: fmtDate, time: fmtTime })];
  });
}

const s = StyleSheet.create({
  head: { flexDirection: 'row', gap: 14, alignItems: 'center', marginBottom: 8 },
  overline: { fontSize: 12, letterSpacing: 0.6, fontWeight: '800', color: colors.muted },
  name: { fontSize: 23, fontWeight: '800', color: colors.ink, letterSpacing: -0.5 },
  cardHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 },
  score: { fontSize: 15, fontWeight: '800', color: colors.steel },
  request: { borderBottomWidth: 1, borderBottomColor: colors.line, paddingBottom: 10, marginBottom: 10 },
  actions: { gap: 10, marginTop: 12 },
  photos: { flexDirection: 'row', gap: 8, marginTop: 8 },
  photo: { flex: 1, maxWidth: '32%', height: undefined, aspectRatio: 3 / 4 },
});
