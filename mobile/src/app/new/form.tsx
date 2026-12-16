import { Redirect, router } from 'expo-router';
import { useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';

import { CheckRow, ErrorText, FormField } from '@/components/fields';
import { Icon } from '@/components/icon';
import { useToast } from '@/components/toast';
import { Button, Card, H1, LinkButton, Muted, Photo, Screen, Sub, Summary } from '@/components/ui';
import { config } from '@/config';
import { useAuth } from '@/lib/auth';
import { ALL_FIELDS, DEMO_VALUES, PHOTO_STEP, STEPS, submitCase } from '@/lib/cases';
import { useDraft } from '@/lib/draft';
import { fmtDate, todayISO } from '@/lib/format';
import { pickAndUpload, removeDraftPhoto, uploadDemoPhotos } from '@/lib/photos';
import { errText } from '@/lib/supabase';
import { PHOTOS_ERROR_KEY, validateStep } from '@/lib/validate';
import { colors } from '@/theme';
import { tr } from '@/lib/i18n';

const REVIEW = STEPS.length; // шаг 7 — проверка перед отправкой

export default function FormScreen() {
  const { session } = useAuth();
  const { draft, update, reset } = useDraft();
  const toast = useToast();
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState<string | null>(null);

  if (!session) return <Redirect href={{ pathname: '/login', params: { next: '/new/form' } }} />;
  if (!draft.policeConfirmed || !draft.rulesAccepted) return <Redirect href="/new/rules" />;

  const userId = session.user.id;
  const step = draft.step;
  const setValue = (key: string, v: string) => {
    update(d => ({ values: { ...d.values, [key]: v } }));
    if (errors[key]) setErrors(e => ({ ...e, [key]: '' }));
  };
  const goTo = (n: number) => {
    setErrors({});
    update({ step: n });
  };

  const next = () => {
    const errs = validateStep(step, draft.values, draft.photoPaths.length);
    setErrors(errs);
    if (Object.values(errs).some(Boolean)) return;
    if (step === STEPS.length - 1 && !draft.consent) return setErrors({ consent: tr('Нужно согласие на публикацию') });
    goTo(step + 1);
  };
  const back = () => (step === 0 ? router.back() : goTo(step - 1));

  const addPhotos = async (kind: 'camera' | 'library' | 'demo') => {
    setBusy('photos');
    try {
      const limit = 3 - draft.photoPaths.length;
      const paths = kind === 'demo' ? await uploadDemoPhotos(userId, limit) : await pickAndUpload(kind, userId, limit);
      if (paths.length) {
        update(d => ({ photoPaths: [...d.photoPaths, ...paths].slice(0, 3) }));
        setErrors(e => ({ ...e, [PHOTOS_ERROR_KEY]: '' }));
      }
    } catch (e) {
      toast(errText(e));
    }
    setBusy(null);
  };
  const removePhoto = (path: string) => {
    update(d => ({ photoPaths: d.photoPaths.filter(p => p !== path) }));
    removeDraftPhoto(path).catch(() => {});
  };

  const fillDemo = async () => {
    const values: Record<string, string> = { ...draft.values };
    for (const f of STEPS[step].fields) values[f.key] = f.kind === 'date' ? todayISO() : DEMO_VALUES[f.key] ?? '';
    update({ values, ...(step === STEPS.length - 1 ? { consent: true } : {}) });
    setErrors({});
    if (step === PHOTO_STEP && draft.photoPaths.length < 2) await addPhotos('demo');
  };

  const submit = async () => {
    setBusy('submit');
    try {
      const created = await submitCase(draft.values, draft.photoPaths);
      reset();
      router.replace({ pathname: '/new/success', params: { id: created.id, code: created.code } });
    } catch (e) {
      toast(errText(e));
      setBusy(null);
    }
  };

  if (step >= REVIEW) {
    const rows: [string, string][] = ALL_FIELDS.map(f => [f.label, f.kind === 'date' ? fmtDate(draft.values[f.key]) : draft.values[f.key] ?? '']);
    return (
      <Screen key="review">
        <LinkButton title={tr('‹ Назад')} onPress={() => goTo(STEPS.length - 1)} />
        <H1>{tr('Проверьте заявку')}</H1>
        <Sub>{tr('После отправки изменить данные сможет только координатор. Если нужно что-то исправить, вы сможете отправить запрос.')}</Sub>
        <Card>
          <Summary rows={[...rows, [tr('Согласие на публикацию'), draft.consent ? tr('Да') : tr('Нет')]]} />
          <View style={s.grid}>
            {draft.photoPaths.map(p => <Photo key={p} path={p} style={s.photo} />)}
          </View>
        </Card>
        <Button title={tr('Отправить на проверку')} loading={busy === 'submit'} onPress={submit} />
      </Screen>
    );
  }

  const def = STEPS[step];
  return (
    <Screen key={'step' + step}>
      <View style={s.topRow}>
        <LinkButton title={tr('‹ Назад')} onPress={back} />
        <Muted>{tr('Шаг {n} из {total}', { n: step + 1, total: STEPS.length })}</Muted>
      </View>
      <View style={s.progress}>
        {STEPS.map((_, i) => <View key={i} style={[s.bar, i <= step && { backgroundColor: colors.accent }]} />)}
      </View>
      <H1>{tr(def.title)}</H1>
      <Sub>{tr(def.sub)}</Sub>

      {def.fields.map(f => (
        <FormField key={f.key} def={f} value={draft.values[f.key] ?? ''} onChange={v => setValue(f.key, v)} error={errors[f.key]} />
      ))}

      {step === PHOTO_STEP ? (
        <View style={{ marginTop: 16 }}>
          <View style={s.grid}>
            {draft.photoPaths.map((p, i) => (
              <View key={p} style={s.photo}>
                <Photo path={p} style={s.fill} />
                <Pressable accessibilityRole="button" accessibilityLabel={tr('Удалить фото {n}', { n: i + 1 })} onPress={() => removePhoto(p)} style={s.remove}>
                  <Icon name="close" size={16} />
                </Pressable>
              </View>
            ))}
            {Array.from({ length: 3 - draft.photoPaths.length }, (_, i) => (
              <View key={'empty' + i} style={[s.photo, s.emptyPhoto]}>
                <Icon name="image" color={colors.muted} />
              </View>
            ))}
          </View>
          {draft.photoPaths.length < 3 ? (
            <View style={{ gap: 10 }}>
              {Platform.OS !== 'web' ? (
                <Button title={tr('Сделать фото')} icon="camera" variant="outline" disabled={!!busy} onPress={() => addPhotos('camera')} />
              ) : null}
              <Button title={tr('Выбрать из галереи')} icon="image" variant="outline" loading={busy === 'photos'} disabled={!!busy} onPress={() => addPhotos('library')} />
            </View>
          ) : null}
          <ErrorText text={errors[PHOTOS_ERROR_KEY]} />
          <Muted style={{ marginTop: 8 }}>
            {tr('Портрет и фото в полный рост. Фото видят только вы и координатор, пока ориентировка не опубликована.')}
            {config.demoMode ? ' ' + tr('В учебном режиме не загружайте фото реальных людей.') : ''}
          </Muted>
        </View>
      ) : null}

      {step === STEPS.length - 1 ? (
        <>
          <CheckRow
            label={tr('Согласен(на) на все виды публикаций ориентировки. Ознакомлен(а) с правилами SOB.KG.')}
            checked={draft.consent}
            onChange={v => { update({ consent: v }); setErrors(e => ({ ...e, consent: '' })); }}
          />
          <ErrorText text={errors.consent} />
        </>
      ) : null}

      {Object.values(errors).some(Boolean) ? <Text style={s.summaryError}>{tr('Проверьте отмеченные поля.')}</Text> : null}
      <Button title={step === STEPS.length - 1 ? tr('Проверить заявку') : tr('Продолжить')} disabled={!!busy} onPress={next} style={{ marginTop: 22 }} />
      {config.demoMode ? <LinkButton title={tr('Заполнить учебным примером')} onPress={fillDemo} style={{ marginTop: 14 }} /> : null}
    </Screen>
  );
}

const s = StyleSheet.create({
  topRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  progress: { flexDirection: 'row', gap: 4, marginVertical: 16 },
  bar: { flex: 1, height: 5, borderRadius: 4, backgroundColor: '#dfdfda' },
  grid: { flexDirection: 'row', gap: 8, marginBottom: 12 },
  photo: { flex: 1, aspectRatio: 3 / 4, width: undefined, height: undefined, borderRadius: 12, overflow: 'hidden' },
  fill: { position: 'absolute', top: 0, left: 0, width: '100%', height: '100%', borderRadius: 12 },
  emptyPhoto: { backgroundColor: colors.photoBg, alignItems: 'center', justifyContent: 'center' },
  remove: { position: 'absolute', right: 4, top: 4, width: 28, height: 28, borderRadius: 14, backgroundColor: colors.white, alignItems: 'center', justifyContent: 'center' },
  summaryError: { color: colors.red, fontWeight: '600', marginTop: 14 },
});
