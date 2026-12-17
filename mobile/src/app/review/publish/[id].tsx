import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useState } from 'react';
import { Linking, Platform, StyleSheet, Text, View } from 'react-native';

import { CheckLine } from '@/components/coord-ui';
import { CheckRow } from '@/components/fields';
import { useToast } from '@/components/toast';
import { Button, Card, Empty, H1, Loading, Muted, Notice, Photo, Screen, Sub, Summary } from '@/components/ui';
import { ALL_FIELDS, PUBLIC_FIELDS } from '@/lib/cases';
import { completeness, fetchCaseForReview, posterEditorUrl, setVerified } from '@/lib/coord';
import { ageText, category, fmtDate, fmtTime } from '@/lib/format';
import { tr } from '@/lib/i18n';
import { resolvePhotos } from '@/lib/photos';
import { errText } from '@/lib/supabase';
import { useLoader } from '@/lib/use-loader';
import { colors } from '@/theme';

/** Проверка перед публикацией: как ориентировку увидят все (макет Polaris, раздел 04). */
export default function PublishScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const toast = useToast();
  const [agreed, setAgreed] = useState(false);
  const [busy, setBusy] = useState(false);
  const load = useCallback(async () => {
    const c = await fetchCaseForReview(id);
    if (c) await resolvePhotos(c.photo_paths);
    return c;
  }, [id]);
  const { data: c, loading } = useLoader(load);

  if (loading) return <Screen><Loading /></Screen>;
  if (!c) return <Screen><Empty>{tr('Заявка не найдена или у вас нет к ней доступа')}</Empty></Screen>;

  const missing = completeness(c).filter(([, ok]) => !ok);
  const blocked = missing.length > 0 || !c.consent_publication;

  // Публикует сайт координатора: там картинка по шаблону, правка текста и выбор фото.
  // Здесь координатор подтверждает проверку данных и открывает редактор.
  const openEditor = async () => {
    const url = posterEditorUrl(c.id);
    if (!url) return toast(tr('Адрес сайта координатора не настроен.'));
    setBusy(true);
    try {
      if (!c.verified) await setVerified(c.id, true);
      if (Platform.OS === 'web') window.location.assign(url);
      else await Linking.openURL(url);
    } catch (e) {
      toast(errText(e));
    }
    setBusy(false);
  };

  const rows: [string, string][] = ALL_FIELDS.filter(f => PUBLIC_FIELDS.includes(f.key)).map(f => {
    const v = String((c as Record<string, unknown>)[f.key] ?? '');
    return [f.label, f.kind === 'date' ? fmtDate(v) : f.kind === 'time' ? fmtTime(v) : v];
  });

  return (
    <Screen>
      <H1>{tr('Проверка публикации')}</H1>
      <Sub>{tr('Так ориентировку увидят все. Данные заявителя и следователя не публикуются.')}</Sub>

      <View style={s.poster}>
        <Text style={s.posterTitle}>{tr('ВНИМАНИЕ, РОЗЫСК!')}</Text>
        <View style={{ flexDirection: 'row', gap: 14 }}>
          <Photo path={c.photo_paths[0]} style={{ width: 110, height: 130 }} />
          <View style={{ flex: 1, gap: 4, minWidth: 0 }}>
            <Text style={s.posterName}>{c.full_name}</Text>
            <Text style={s.posterMeta}>{tr('{year} г. р.', { year: c.birth_year })} · {category(c)} · {ageText(c)}</Text>
            <Text style={s.posterMeta}>{tr('Пропал(а) {date}', { date: fmtDate(c.missing_date) })}</Text>
          </View>
        </View>
      </View>
      <Card>
        <Summary rows={rows} />
      </Card>

      {blocked ? (
        <Notice title={tr('Публикация пока невозможна')} tone="warning" icon="alert">
          {missing.map(([label]) => (
            <CheckLine key={label} ok={false} label={label} />
          ))}
          {!c.consent_publication ? <CheckLine ok={false} label={tr('Согласие заявителя на публикацию')} /> : null}
          <Muted style={{ marginTop: 6 }}>{tr('Запросите уточнение у заявителя.')}</Muted>
        </Notice>
      ) : (
        <Card>
          <CheckRow label={tr('Данные проверены, публикация согласована')} checked={agreed} onChange={setAgreed} />
        </Card>
      )}

      <Button title={tr('Открыть редактор ориентировки')} icon="edit" loading={busy} disabled={blocked || !agreed} onPress={openEditor} style={{ marginTop: 12 }} />
      <Muted style={{ marginTop: 8 }}>{tr('В редакторе можно поправить текст, выбрать до 3 фото и опубликовать картинку по шаблону организации.')}</Muted>
      {blocked ? (
        <Button title={tr('Запросить уточнение')} variant="outline" onPress={() => router.replace({ pathname: '/review/request/[id]', params: { id: c.id } })} style={{ marginTop: 10 }} />
      ) : null}
    </Screen>
  );
}

const s = StyleSheet.create({
  poster: { backgroundColor: colors.white, borderWidth: 2, borderColor: colors.burgundy, borderRadius: 14, padding: 14, gap: 12, marginVertical: 12 },
  posterTitle: { color: colors.burgundy, fontSize: 18, fontWeight: '900', letterSpacing: 1, textAlign: 'center' },
  posterName: { fontSize: 20, fontWeight: '800', color: colors.ink },
  posterMeta: { fontSize: 14, color: colors.steel },
});
