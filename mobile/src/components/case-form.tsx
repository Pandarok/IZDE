// Подробная анкета из 7 шагов. Два режима:
//   new      — новая заявка (черновик в корне приложения);
//   complete — дополнение своей быстрой заявки (свой черновик, отправка через complete_case).

import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { DuplicateNotice, useDuplicateCheck } from '@/components/duplicate-check';
import { CheckRow, ErrorText, FormField } from '@/components/fields';
import { PhotoPicker, forgetPhoto, usePhotoUpload } from '@/components/photo-picker';
import { useToast } from '@/components/toast';
import { Button, Card, H1, LinkButton, Muted, Photo, Screen, Sub, Summary } from '@/components/ui';
import { config } from '@/config';
import { ALL_FIELDS, DEMO_VALUES, PHOTO_STEP, STEPS, completeCase, submitCase } from '@/lib/cases';
import { useDraft } from '@/lib/draft';
import { fmtDate, todayISO } from '@/lib/format';
import { tr } from '@/lib/i18n';
import { errText } from '@/lib/supabase';
import { PHOTOS_ERROR_KEY, hasErrors, validateStep } from '@/lib/validate';
import { colors } from '@/theme';

const REVIEW = STEPS.length; // после шага 7 — проверка перед отправкой

type Props = { userId: string; mode: 'new' } | { userId: string; mode: 'complete'; caseId: string };

export function CaseForm(props: Props) {
  const { userId, mode } = props;
  const { draft, update, reset, clear } = useDraft();
  const toast = useToast();
  const duplicate = useDuplicateCheck();
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);
  const photos = usePhotoUpload(userId, draft.photoPaths, added => {
    update(d => ({ photoPaths: [...d.photoPaths, ...added].slice(0, 3) }));
    setErrors(e => ({ ...e, [PHOTOS_ERROR_KEY]: '' }));
  });

  const step = draft.step;
  const setValue = (key: string, v: string) => {
    update(d => ({ values: { ...d.values, [key]: v } }));
    if (errors[key]) setErrors(e => ({ ...e, [key]: '' }));
  };
  const goTo = (n: number) => {
    setErrors({});
    update({ step: n });
  };

  const next = async () => {
    const errs = validateStep(step, draft.values, draft.photoPaths.length);
    setErrors(errs);
    if (hasErrors(errs)) return;
    if (step === STEPS.length - 1 && !draft.consent) return setErrors({ consent: tr('Нужно согласие на публикацию') });
    if (mode === 'new' && step === 2 && !await duplicate.check(draft.values, false)) return;
    goTo(step + 1);
  };
  const back = () => (step === 0 ? router.back() : goTo(step - 1));

  const removePhoto = (path: string) => {
    update(d => ({ photoPaths: d.photoPaths.filter(p => p !== path) }));
    forgetPhoto(path);
  };

  const fillDemo = async () => {
    const values: Record<string, string> = { ...draft.values };
    for (const f of STEPS[step].fields) {
      if (mode === 'complete' && values[f.key]) continue; // известное из быстрой заявки не трогаем
      values[f.key] = f.kind === 'date' ? todayISO() : DEMO_VALUES[f.key] ?? '';
    }
    update({ values, ...(step === STEPS.length - 1 ? { consent: true } : {}) });
    setErrors({});
    if (step === PHOTO_STEP && draft.photoPaths.length < 2) await photos.add('demo', 2 - draft.photoPaths.length);
  };

  const submit = async () => {
    setSubmitting(true);
    try {
      if (props.mode === 'complete') {
        await completeCase(props.caseId, draft.values, draft.photoPaths);
        clear();
        toast(tr('Анкета дополнена. Координатор проверит её.'));
        // Назад к странице заявки (она обновится сама), а если её нет в истории — открыть.
        router.dismissTo({ pathname: '/case/[id]', params: { id: props.caseId } });
      } else {
        const created = await submitCase(draft.values, draft.photoPaths);
        reset();
        router.replace({ pathname: '/new/success', params: { id: created.id, code: created.code } });
      }
    } catch (e) {
      toast(errText(e));
      setSubmitting(false);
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
        <Button title={mode === 'complete' ? tr('Отправить анкету') : tr('Отправить на проверку')} loading={submitting} onPress={submit} />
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
        <PhotoPicker
          paths={draft.photoPaths}
          uploading={photos.uploading}
          disabled={submitting}
          onAdd={source => photos.add(source)}
          onRemove={removePhoto}
          error={errors[PHOTOS_ERROR_KEY]}
          hint={tr('Портрет и фото в полный рост. Фото видят только вы и координатор, пока ориентировка не опубликована.')}
        />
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

      {mode === 'new' && step === 2 ? (
        <DuplicateNotice result={duplicate.forDraft(draft.values, false)} onReuse={id => {
          reset();
          router.replace({ pathname: '/case/[id]', params: { id } });
        }} />
      ) : null}
      {hasErrors(errors) ? <Text style={s.summaryError}>{tr('Проверьте отмеченные поля.')}</Text> : null}
      <Button title={mode === 'new' && step === 2 && duplicate.forDraft(draft.values, false)?.matches.length ? tr('Нет, продолжить новую заявку') : step === STEPS.length - 1 ? tr('Проверить заявку') : tr('Продолжить')} loading={duplicate.checking} disabled={photos.uploading || duplicate.checking} onPress={next} style={{ marginTop: 22 }} />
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
  summaryError: { color: colors.red, fontWeight: '600', marginTop: 14 },
});
