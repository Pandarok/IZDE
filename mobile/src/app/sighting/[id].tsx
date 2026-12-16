import { Redirect, Stack, router, useLocalSearchParams } from 'expo-router';
import { useCallback, useState } from 'react';
import { Linking, StyleSheet, Text, View } from 'react-native';

import { FormField } from '@/components/fields';
import { useToast } from '@/components/toast';
import { Button, Empty, H1, Loading, Muted, Notice, Photo, Screen, Sub } from '@/components/ui';
import { config } from '@/config';
import { useAuth } from '@/lib/auth';
import { SIGHTING_FIELDS, fetchCase, sendSighting } from '@/lib/cases';
import { todayISO } from '@/lib/format';
import { tr } from '@/lib/i18n';
import { resolvePhotos } from '@/lib/photos';
import { errText } from '@/lib/supabase';
import { useLoader } from '@/lib/use-loader';
import { hasErrors, validateFields } from '@/lib/validate';
import { colors } from '@/theme';

/** «Я видел(а) этого человека»: сообщение координатору по опубликованной ориентировке. */
export default function SightingScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { session, profile } = useAuth();
  const toast = useToast();
  const load = useCallback(async () => {
    const detail = await fetchCase(id, false); // только публичная ориентировка
    if (detail) await resolvePhotos(detail.data.photo_paths.slice(0, 1));
    return detail?.data ?? null;
  }, [id]);
  const { data: c, loading } = useLoader(load);
  const [values, setValues] = useState<Record<string, string>>(() => ({ seen_date: todayISO(), contact_phone: profile?.phone ?? '' }));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [sending, setSending] = useState(false);

  if (!session) return <Redirect href={{ pathname: '/login', params: { next: `/sighting/${id}` } }} />;
  if (loading) return <Screen><Loading /></Screen>;
  if (!c) return <Screen><Empty>{tr('Ориентировка не найдена или уже снята с публикации')}</Empty></Screen>;

  const setValue = (key: string, v: string) => {
    setValues(old => ({ ...old, [key]: v }));
    if (errors[key]) setErrors(e => ({ ...e, [key]: '' }));
  };
  const send = async () => {
    const errs = validateFields(SIGHTING_FIELDS, values);
    setErrors(errs);
    if (hasErrors(errs)) return;
    setSending(true);
    try {
      await sendSighting(c.id, values);
      toast(tr('Спасибо! Сообщение передано координатору.'));
      router.back();
    } catch (e) {
      toast(errText(e));
      setSending(false);
    }
  };

  return (
    <Screen>
      <Stack.Screen options={{ title: c.code }} />
      <View style={s.head}>
        <Photo path={c.photo_paths[0]} style={{ width: 64, height: 76 }} />
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={s.name}>{c.full_name}</Text>
          <Muted>{c.code}</Muted>
        </View>
      </View>
      <H1>{tr('Я видел(а) этого человека')}</H1>
      <Sub>{tr('Сообщение увидят только координаторы. Они свяжутся с вами и передадут сведения следствию.')}</Sub>
      <Notice title={tr('Человек рядом прямо сейчас?')} icon="phone">
        <Text style={{ color: colors.peachText, fontSize: 15, lineHeight: 21, marginBottom: 10 }}>
          {tr('Не ждите ответа в приложении — сразу звоните в милицию.')}
        </Text>
        <Button title={tr('Позвонить {hotline}', { hotline: config.hotline })} icon="phone" variant="dark" onPress={() => Linking.openURL('tel:' + config.hotline)} />
      </Notice>
      {SIGHTING_FIELDS.map(f => (
        <FormField key={f.key} def={f} value={values[f.key] ?? ''} onChange={v => setValue(f.key, v)} error={errors[f.key]} />
      ))}
      {hasErrors(errors) ? <Text style={s.error}>{tr('Проверьте отмеченные поля.')}</Text> : null}
      <Button title={tr('Отправить координатору')} loading={sending} onPress={send} style={{ marginTop: 22 }} />
      {config.demoMode ? <Muted style={{ marginTop: 12 }}>{tr('Учебный режим: используйте только вымышленные сведения.')}</Muted> : null}
    </Screen>
  );
}

const s = StyleSheet.create({
  head: { flexDirection: 'row', gap: 12, alignItems: 'center', marginBottom: 4 },
  name: { fontSize: 18, fontWeight: '800', color: colors.ink },
  error: { color: colors.red, fontWeight: '600', marginTop: 14 },
});
