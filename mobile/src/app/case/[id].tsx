import { Stack, router, useLocalSearchParams } from 'expo-router';
import { useCallback, useState } from 'react';
import { Image, Linking, Platform, Share, StyleSheet, Text, View } from 'react-native';

import { CaseMatch } from '@/components/case-match';
import { TextField } from '@/components/fields';
import { useToast } from '@/components/toast';
import { Badge, Button, Card, Empty, H2, Loading, Muted, Notice, P, Photo, Screen, Summary } from '@/components/ui';
import { config } from '@/config';
import { useAuth } from '@/lib/auth';
import {
  ALL_FIELDS,
  PUBLIC_FIELDS,
  STATUS,
  fetchCase,
  resolvePoster,
  sendClarification,
  type CaseBase,
  type CaseEvent,
  type CaseStatus,
} from '@/lib/cases';
import { ageText, category, fmtDate, fmtDateTime, fmtTime } from '@/lib/format';
import { resolvePhotos } from '@/lib/photos';
import { errText } from '@/lib/supabase';
import { useLoader } from '@/lib/use-loader';
import { colors } from '@/theme';
import { tr } from '@/lib/i18n';

export default function CaseScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { session } = useAuth();
  const signedIn = !!session;
  const load = useCallback(async () => {
    const detail = await fetchCase(id, signedIn);
    if (detail) await resolvePhotos(detail.data.photo_paths);
    const poster = detail?.kind === 'public' ? await resolvePoster(detail.data.poster_path) : null;
    return detail ? { ...detail, poster } : null;
  }, [id, signedIn]);
  const { data, loading, refreshing, refresh, reload } = useLoader(load);

  if (loading) return <Screen><Loading /></Screen>;
  if (!data) return <Screen><Empty>{tr('Заявка не найдена или у вас нет к ней доступа')}</Empty></Screen>;
  const c = data.data;

  return (
    <Screen refreshing={refreshing} onRefresh={refresh}>
      <Stack.Screen options={{ title: c.code }} />
      <View style={s.head}>
        <Photo path={c.photo_paths[0]} style={{ width: 90, height: 104 }} />
        <View style={{ flex: 1, gap: 4 }}>
          <Text style={s.overline}>{c.code}</Text>
          <Text style={s.name}>{c.full_name}</Text>
          <Muted>{tr('{year} г. р.', { year: c.birth_year })} · {category(c)} · {ageText(c)}</Muted>
          <Badge status={c.status} />
        </View>
      </View>
      {data.kind === 'own' ? (
        <>
          <CaseMatch key={c.id} id={c.id} />
          <OwnCase c={data.data} events={data.events} requests={data.requests} onChanged={reload} />
        </>
      ) : (
        <PublicCase c={c} poster={data.poster} />
      )}
    </Screen>
  );
}

function rows(c: Record<string, unknown>, keys?: string[]): [string, string][] {
  return ALL_FIELDS.filter(f => !keys || keys.includes(f.key)).map(f => {
    const v = c[f.key];
    const text = f.kind === 'date' ? fmtDate(String(v ?? '')) : f.kind === 'time' ? fmtTime(String(v ?? '')) : String(v ?? '');
    return [f.label, text];
  });
}

function Photos({ paths }: { paths: string[] }) {
  return (
    <View style={s.photos}>
      {paths.map(p => (
        <Photo key={p} path={p} style={s.photo} />
      ))}
    </View>
  );
}

// --- Опубликованная ориентировка (видит любой) ---------------------------------

function PublicCase({ c, poster }: { c: CaseBase; poster: string | null }) {
  const toast = useToast();
  const { session } = useAuth();
  const [correction, setCorrection] = useState('');
  const [sendingCorrection, setSendingCorrection] = useState(false);
  const suggestCorrection = async () => {
    if (!correction.trim() || correction.trim().length > 2000) return;
    setSendingCorrection(true);
    try {
      await sendClarification(c.id, correction);
      setCorrection('');
      toast(tr('Запрос отправлен координатору'));
    } catch (e) {
      toast(errText(e));
    } finally {
      setSendingCorrection(false);
    }
  };
  const [failedPoster, setFailedPoster] = useState<string | null>(null);
  const share = async () => {
    const browser = Platform.OS === 'web';
    const url = config.websiteUrl
      ? new URL(`case/${encodeURIComponent(c.id)}`, config.websiteUrl).href
      : browser ? window.location.origin + window.location.pathname : '';
    const prefix = config.demoMode || c.is_demo ? tr('Учебная ориентировка IZDE') : tr('Ориентировка IZDE');
    try {
      if (!browser && !url) {
        // Адрес сайта не задан: ссылку дать нельзя, поэтому отправляем текст ориентировки.
        const text = tr('Внимание, розыск! {name}, {year} г. р. Пропал(а) {date}, {place}. Видели этого человека? Звоните {hotline}.', {
          name: c.full_name, year: c.birth_year, date: fmtDate(c.missing_date), place: c.place, hotline: config.hotline,
        });
        await Share.share({ message: config.demoMode || c.is_demo ? `${prefix} · ${c.code}\n${text}` : text });
      } else if (!browser) {
        await Share.share({ message: [`${prefix} · ${c.code}`, url].filter(Boolean).join('\n') });
      } else if (navigator.share) {
        await navigator.share({ title: `${prefix} · ${c.code}`, url });
      } else {
        await navigator.clipboard.writeText(url);
        toast(tr('Ссылка скопирована'));
      }
    } catch (e) {
      if ((e as Error)?.name !== 'AbortError') toast(tr('Не удалось поделиться ориентировкой.'));
    }
  };

  return (
    <>
      <Notice title={tr('Видели этого человека?')} icon="phone">
        <Text style={{ color: colors.peachText, fontSize: 15 }}>{tr('Сразу звоните в милицию.')}</Text>
      </Notice>
      <Button title={tr('Позвонить {hotline}', { hotline: config.hotline })} icon="phone" variant="dark" onPress={() => Linking.openURL('tel:' + config.hotline)} />
      <Button
        title={tr('Я видел(а) этого человека')}
        icon="info"
        onPress={() => router.push({ pathname: '/sighting/[id]', params: { id: c.id } })}
        style={{ marginTop: 10 }}
      />
      <Button title={tr('Поделиться ориентировкой')} icon="share" variant="outline" onPress={share} style={{ marginTop: 10 }} />
      {poster && poster !== failedPoster ? (
        <Image source={{ uri: poster }} style={s.poster} resizeMode="contain" onError={() => setFailedPoster(poster)} accessibilityLabel={tr('Ориентировка')} />
      ) : null}
      <H2>{tr('Обстоятельства')}</H2>
      <Card>
        <Summary rows={rows(c, PUBLIC_FIELDS)} />
        <Photos paths={c.photo_paths} />
      </Card>
      {session ? (
        <Card>
          <H2>{tr('Предложить исправление')}</H2>
          <P>{tr('Запрос увидит координатор. Сама ориентировка не изменится.')}</P>
          <TextField label={tr('Что нужно исправить или добавить?')} value={correction} onChange={setCorrection} multiline />
          <Button title={tr('Отправить координатору')} variant="outline" loading={sendingCorrection}
            disabled={!correction.trim() || correction.trim().length > 2000} onPress={suggestCorrection} />
        </Card>
      ) : null}
      {config.demoMode || c.is_demo ? <Muted>{tr('Учебное объявление. Не распространяйте как реальный розыск.')}</Muted> : null}
    </>
  );
}

// --- Своя заявка (видит заявитель) --------------------------------------------

type OwnProps = {
  c: CaseBase & Record<string, unknown>;
  events: CaseEvent[];
  requests: { id: number; message: string; created_at: string; resolved_at: string | null }[];
  onChanged: () => void;
};

function OwnCase({ c, events, requests, onChanged }: OwnProps) {
  const toast = useToast();
  const [message, setMessage] = useState('');
  const [sending, setSending] = useState(false);

  const send = async () => {
    if (!message.trim()) return;
    setSending(true);
    try {
      await sendClarification(c.id, message);
      setMessage('');
      toast(tr('Запрос отправлен координатору'));
      onChanged();
    } catch (e) {
      toast(errText(e));
    }
    setSending(false);
  };

  const quick = c.kind === 'quick';
  const canComplete = quick && ['new', 'in_review', 'needs_info'].includes(c.status);
  // В быстрой заявке большинство полей ещё пустые — показываем только заполненные.
  const answers = quick ? rows(c).filter(([, v]) => v) : rows(c);

  return (
    <>
      {canComplete ? (
        <Notice title={tr('Быстрая заявка')} tone="warning" icon="info">
          <Text style={{ color: colors.warningText, fontSize: 15, lineHeight: 21, marginBottom: 10 }}>
            {tr('Чтобы координатор мог опубликовать ориентировку, дополните подробную анкету: данные заявления в милиции, приметы и 2–3 фото.')}
          </Text>
          <Button title={tr('Дополнить анкету')} onPress={() => router.push({ pathname: '/complete/[id]', params: { id: c.id } })} />
        </Notice>
      ) : null}
      <Timeline status={c.status} />
      {events.length ? (
        <Card>
          {events.map(ev => (
            <P key={ev.id}>{fmtDateTime(ev.created_at)} — {tr(STATUS[ev.to_status])}</P>
          ))}
        </Card>
      ) : null}

      <H2>{tr('Запрос на уточнение')}</H2>
      <TextField label={tr('Что нужно исправить или добавить?')} value={message} onChange={setMessage} multiline testID="clarification" />
      <Button title={tr('Отправить координатору')} variant="outline" loading={sending} disabled={!message.trim()} onPress={send} style={{ marginTop: 12 }} />
      {requests.length ? (
        <Card style={{ marginTop: 12 }}>
          {requests.map(r => (
            <View key={r.id} style={{ marginBottom: 8 }}>
              <P>{r.message}</P>
              <Muted>{fmtDateTime(r.created_at)} · {r.resolved_at ? tr('решено') : tr('ожидает ответа')}</Muted>
            </View>
          ))}
        </Card>
      ) : null}

      <H2>{tr('Ваши данные')}</H2>
      <Card>
        <Summary rows={[...answers, [tr('Согласие на публикацию'), c.consent_publication ? tr('Да') : tr('Нет')]]} />
        <Photos paths={c.photo_paths} />
      </Card>
    </>
  );
}

function Timeline({ status }: { status: CaseStatus }) {
  const order: CaseStatus[] = ['new', 'in_review', 'published', 'closed'];
  const labels = [tr('Заявка получена'), tr('Проверка координатором'), tr('Ориентировка опубликована'), tr('Поиск завершён')];
  const idx = order.indexOf(status);
  return (
    <Card>
      <H2 style={{ marginTop: 0 }}>{tr('Статус обращения')}</H2>
      {labels.map((label, i) => (
        <View key={label} style={s.tlRow}>
          <View style={[s.dot, i < idx && { backgroundColor: colors.green }, i === idx && { backgroundColor: colors.accent }]} />
          <Text style={[s.tlText, i > idx && { color: colors.muted }]}>{label}</Text>
        </View>
      ))}
      {idx < 0 ? <Badge status={status} /> : null}
    </Card>
  );
}

const s = StyleSheet.create({
  head: { flexDirection: 'row', gap: 14, alignItems: 'center', marginBottom: 8 },
  overline: { fontSize: 12, letterSpacing: 1, fontWeight: '800', color: colors.muted },
  name: { fontSize: 23, fontWeight: '800', color: colors.ink, letterSpacing: -0.5 },
  photos: { flexDirection: 'row', gap: 8, marginTop: 8 },
  photo: { flex: 1, maxWidth: '32%', height: undefined, aspectRatio: 3 / 4 },
  poster: { width: '100%', aspectRatio: 900 / 1125, marginTop: 16, borderRadius: 8, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.white },
  tlRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 8 },
  dot: { width: 13, height: 13, borderRadius: 7, backgroundColor: '#bac3c6' },
  tlText: { fontSize: 15, color: colors.ink },
});
