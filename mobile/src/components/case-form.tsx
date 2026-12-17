// Анкета заявителя: один вопрос — один экран (пожелание организации). Два режима:
//   new      — новая заявка (черновик в корне приложения);
//   complete — дополнение своей быстрой заявки (свой черновик, отправка через complete_case).

import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { CheckRow, ErrorText, FormField } from '@/components/fields';
import { PhotoPicker, forgetPhoto, usePhotoUpload } from '@/components/photo-picker';
import { useToast } from '@/components/toast';
import { Button, Card, H1, LinkButton, Muted, Notice, Photo, Screen, Sub, Summary } from '@/components/ui';
import { config } from '@/config';
import { ALL_FIELDS, DEMO_VALUES, QUESTIONS, completeCase, fieldText, submitCase } from '@/lib/cases';
import { useDraft } from '@/lib/draft';
import { fmtDate, fmtTime, todayISO } from '@/lib/format';
import { tr } from '@/lib/i18n';
import { errText } from '@/lib/supabase';
import { PHOTOS_ERROR_KEY, hasErrors, validateQuestion } from '@/lib/validate';
import { colors } from '@/theme';

const REVIEW = QUESTIONS.length; // после последнего вопроса — проверка перед отправкой

type Props = { userId: string; mode: 'new' } | { userId: string; mode: 'complete'; caseId: string };

export function CaseForm(props: Props) {
  const { userId, mode } = props;
  const { draft, update, reset, clear } = useDraft();
  const toast = useToast();
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);
  const photos = usePhotoUpload(userId, draft.photoPaths, added => {
    update(d => ({ photoPaths: [...d.photoPaths, ...added].slice(0, 3) }));
    setErrors(e => ({ ...e, [PHOTOS_ERROR_KEY]: '' }));
  });

  const step = Math.min(draft.step, REVIEW);
  const setValue = (key: string, v: string) => {
    update(d => ({ values: { ...d.values, [key]: v } }));
    if (errors[key]) setErrors(e => ({ ...e, [key]: '' }));
  };
  const goTo = (n: number) => {
    setErrors({});
    update({ step: n });
  };

  const next = () => {
    const errs = validateQuestion(step, draft.values, draft.photoPaths.length, draft.consent);
    setErrors(errs);
    if (hasErrors(errs)) return;
    goTo(step + 1);
  };
  const back = () => (step === 0 ? router.back() : goTo(step - 1));

  const removePhoto = (path: string) => {
    update(d => ({ photoPaths: d.photoPaths.filter(p => p !== path) }));
    forgetPhoto(path);
  };

  const fillDemo = async () => {
    const values: Record<string, string> = { ...draft.values };
    for (const f of QUESTIONS[step].fields) {
      if (mode === 'complete' && values[f.key]) continue; // известное из быстрой заявки не трогаем
      values[f.key] = f.kind === 'date' ? todayISO() : DEMO_VALUES[f.key] ?? '';
    }
    update({ values, ...(QUESTIONS[step].consent ? { consent: true } : {}) });
    setErrors({});
    if (QUESTIONS[step].photos && draft.photoPaths.length < 2) await photos.add('demo', 2 - draft.photoPaths.length);
  };

  const submit = async () => {
    setSubmitting(true);
    try {
      if (props.mode === 'complete') {
        await completeCase(props.caseId, draft.values, draft.photoPaths);
        clear();
        toast(tr('Анкета дополнена. Координатор проверит её.'));
        router.dismissTo({ pathname: '/case/[id]', params: { id: props.caseId } });
      } else {
        const created = await submitCase(draft.values, draft.photoPaths);
        reset();
        router.replace({ pathname: '/new/success', params: { code: created.code } });
      }
    } catch (e) {
      toast(errText(e));
      setSubmitting(false);
    }
  };

  if (step >= REVIEW) {
    const rows: [string, string][] = ALL_FIELDS.map(f => [f.label, fieldText(f, draft.values[f.key], { date: fmtDate, time: fmtTime })]);
    return (
      <Screen key="review">
        <LinkButton title={tr('‹ Назад')} onPress={() => goTo(REVIEW - 1)} />
        <H1>{tr('Проверьте заявку')}</H1>
        <Sub>{tr('Если всё верно, нажмите «Подать заявку». Исправить ответ можно кнопкой «Назад».')}</Sub>
        <Card>
          <Summary rows={[...rows, [tr('Согласие на публикацию'), draft.consent ? tr('Да') : tr('Нет')]]} />
          <View style={s.grid}>
            {draft.photoPaths.map(p => <Photo key={p} path={p} style={s.photo} />)}
          </View>
        </Card>
        <Button title={mode === 'complete' ? tr('Отправить анкету') : tr('Подать заявку')} loading={submitting} onPress={submit} />
      </Screen>
    );
  }

  const q = QUESTIONS[step];
  const optionalOnly = q.fields.length > 0 && q.fields.every(f => f.optional);
  return (
    <Screen key={'q' + step}>
      <View style={s.topRow}>
        <LinkButton title={tr('‹ Назад')} onPress={back} />
        <Muted>{tr('Вопрос {n} из {total}', { n: step + 1, total: QUESTIONS.length })}</Muted>
      </View>
      <View style={s.progress}>
        <View style={[s.progressFill, { width: `${((step + 1) / QUESTIONS.length) * 100}%` }]} />
      </View>
      <H1>{tr(q.title)}</H1>
      {q.hint ? <Sub>{tr(q.hint)}</Sub> : null}

      <View style={{ gap: 4 }}>
        {q.fields.map(f => (
          <FormField key={f.key} def={f} value={draft.values[f.key] ?? ''} onChange={v => setValue(f.key, v)} error={errors[f.key]} big />
        ))}
      </View>

      {q.photos ? (
        <>
          <Notice title={tr('Какие фото нужны')} icon="image">
            {tr('2–3 фотографии, лучше разные и свежие. Без фильтров и масок, лицо видно прямо (не сбоку), фото не мелкое и не размытое. Хорошо, если есть фото в полный рост.')}
          </Notice>
          <PhotoPicker
            paths={draft.photoPaths}
            uploading={photos.uploading}
            disabled={submitting}
            onAdd={source => photos.add(source)}
            onRemove={removePhoto}
            error={errors[PHOTOS_ERROR_KEY]}
            hint={tr('Фото видят только координаторы, пока ориентировка не опубликована.')}
          />
        </>
      ) : null}

      {q.consent ? (
        <>
          <CheckRow
            label={tr('Согласен(на) на все виды публикаций ориентировки. Ознакомлен(а) с правилами SOB.KG.')}
            checked={draft.consent}
            onChange={v => { update({ consent: v }); setErrors(e => ({ ...e, consent: '' })); }}
          />
          <ErrorText text={errors.consent} />
        </>
      ) : null}

      {hasErrors(errors) ? <Text style={s.summaryError}>{tr('Проверьте отмеченные поля.')}</Text> : null}
      <Button
        title={step === QUESTIONS.length - 1 ? tr('Проверить заявку') : optionalOnly && q.fields.every(f => !(draft.values[f.key] ?? '').trim()) ? tr('Пропустить') : tr('Далее')}
        disabled={photos.uploading}
        onPress={next}
        style={{ marginTop: 22 }}
      />
      {config.demoMode ? <LinkButton title={tr('Заполнить учебным примером')} onPress={fillDemo} style={{ marginTop: 14 }} /> : null}
    </Screen>
  );
}

const s = StyleSheet.create({
  topRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  progress: { height: 6, borderRadius: 4, backgroundColor: colors.grayBg, marginVertical: 16, overflow: 'hidden' },
  progressFill: { height: 6, borderRadius: 4, backgroundColor: colors.burgundy },
  grid: { flexDirection: 'row', gap: 8, marginBottom: 12 },
  photo: { flex: 1, aspectRatio: 3 / 4, width: undefined, height: undefined, borderRadius: 12, overflow: 'hidden' },
  summaryError: { color: colors.red, fontWeight: '600', marginTop: 14 },
});
