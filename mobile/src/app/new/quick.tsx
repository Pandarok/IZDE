import { Redirect, router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { DuplicateNotice, useDuplicateCheck } from '@/components/duplicate-check';
import { FormField } from '@/components/fields';
import { PhotoPicker, forgetPhoto, usePhotoUpload } from '@/components/photo-picker';
import { useToast } from '@/components/toast';
import { Button, Card, H1, LinkButton, Muted, Notice, Photo, Screen, Sub, Summary } from '@/components/ui';
import { config } from '@/config';
import { useAuth } from '@/lib/auth';
import { QUICK_DEMO, QUICK_FIELDS, submitQuickCase } from '@/lib/cases';
import { DraftProvider, emptyDraft, useDraft } from '@/lib/draft';
import { fmtDate, todayISO } from '@/lib/format';
import { tr } from '@/lib/i18n';
import { errText } from '@/lib/supabase';
import { hasErrors, validateQuick } from '@/lib/validate';
import { colors } from '@/theme';

/** Быстрая заявка: 2 шага. Подробную анкету заявитель дополнит потом. */
export default function QuickScreen() {
  const { session } = useAuth();
  const { draft } = useDraft(); // основной черновик: там отметки на экране правил

  if (!session) return <Redirect href={{ pathname: '/login', params: { next: '/new/quick' } }} />;
  if (!draft.policeConfirmed || !draft.rulesAccepted) return <Redirect href="/new/rules" />;

  return (
    <DraftProvider storageKey="izde-quick-v1" initial={() => ({ ...emptyDraft(), values: { missing_date: todayISO() } })}>
      <QuickForm userId={session.user.id} />
    </DraftProvider>
  );
}

function QuickForm({ userId }: { userId: string }) {
  const { draft, ready, update, clear } = useDraft();
  const toast = useToast();
  const duplicate = useDuplicateCheck();
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);
  const photos = usePhotoUpload(userId, draft.photoPaths, added => update(d => ({ photoPaths: [...d.photoPaths, ...added].slice(0, 3) })));

  if (!ready) return null;
  const review = draft.step === 1;

  const setValue = (key: string, v: string) => {
    update(d => ({ values: { ...d.values, [key]: v } }));
    if (errors[key]) setErrors(e => ({ ...e, [key]: '' }));
  };
  const next = async () => {
    const errs = validateQuick(draft.values);
    setErrors(errs);
    if (hasErrors(errs)) return;
    if (await duplicate.check(draft.values, true)) update({ step: 1 });
  };
  const fillDemo = async () => {
    update(d => ({ values: { ...d.values, ...QUICK_DEMO, missing_date: todayISO() } }));
    setErrors({});
    if (!draft.photoPaths.length) await photos.add('demo', 1);
  };
  const submit = async () => {
    setSubmitting(true);
    try {
      const created = await submitQuickCase(draft.values, draft.photoPaths);
      clear();
      router.replace({ pathname: '/new/success', params: { id: created.id, code: created.code, quick: '1' } });
    } catch (e) {
      toast(errText(e));
      setSubmitting(false);
    }
  };

  const header = (
    <>
      <View style={s.topRow}>
        <LinkButton title={tr('‹ Назад')} onPress={() => (review ? update({ step: 0 }) : router.back())} />
        <Muted>{tr('Шаг {n} из {total}', { n: review ? 2 : 1, total: 2 })} · {tr('Быстрая заявка')}</Muted>
      </View>
      <View style={s.progress}>
        <View style={[s.bar, { backgroundColor: colors.accent }]} />
        <View style={[s.bar, review && { backgroundColor: colors.accent }]} />
      </View>
    </>
  );

  if (review) {
    const rows: [string, string][] = QUICK_FIELDS.map(f => [f.label, f.kind === 'date' ? fmtDate(draft.values[f.key]) : draft.values[f.key] ?? '']);
    return (
      <Screen key="review">
        {header}
        <H1>{tr('Всё верно?')}</H1>
        <Sub>{tr('Координатор свяжется с вами по этому телефону.')}</Sub>
        <Card>
          <Summary rows={rows} />
          {draft.photoPaths.length ? (
            <View style={s.grid}>
              {draft.photoPaths.map(p => <Photo key={p} path={p} style={s.photo} />)}
            </View>
          ) : null}
        </Card>
        <Notice title={tr('Что дальше')}>
          {tr('Чтобы опубликовать ориентировку, понадобится подробная анкета: данные заявления в милиции, приметы и 2–3 фото. Её можно дополнить в «Заявках».')}
        </Notice>
        <Button title={tr('Отправить заявку')} loading={submitting} onPress={submit} />
      </Screen>
    );
  }

  return (
    <Screen key="quick">
      {header}
      <H1>{tr('Кого ищем?')}</H1>
      <Sub>{tr('Самое главное. Остальное можно дополнить позже.')}</Sub>
      {QUICK_FIELDS.map(f => (
        <FormField key={f.key} def={f} value={draft.values[f.key] ?? ''} onChange={v => setValue(f.key, v)} error={errors[f.key]} />
      ))}
      <PhotoPicker
        paths={draft.photoPaths}
        uploading={photos.uploading}
        onAdd={source => photos.add(source)}
        onRemove={path => {
          update(d => ({ photoPaths: d.photoPaths.filter(p => p !== path) }));
          forgetPhoto(path);
        }}
        hint={tr('Фото необязательно, но очень помогает. Видят только вы и координатор.')}
      />
      <DuplicateNotice result={duplicate.forDraft(draft.values, true)} onReuse={id => {
        clear();
        router.replace({ pathname: '/case/[id]', params: { id } });
      }} />
      {hasErrors(errors) ? <Text style={s.summaryError}>{tr('Проверьте отмеченные поля.')}</Text> : null}
      <Button title={duplicate.forDraft(draft.values, true)?.matches.length ? tr('Нет, продолжить новую заявку') : tr('Проверить данные')} loading={duplicate.checking} disabled={photos.uploading || duplicate.checking} onPress={next} style={{ marginTop: 22 }} />
      {config.demoMode ? <LinkButton title={tr('Заполнить учебным примером')} onPress={fillDemo} style={{ marginTop: 14 }} /> : null}
    </Screen>
  );
}

const s = StyleSheet.create({
  topRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  progress: { flexDirection: 'row', gap: 4, marginVertical: 16 },
  bar: { flex: 1, height: 5, borderRadius: 4, backgroundColor: '#dfdfda' },
  grid: { flexDirection: 'row', gap: 8, marginTop: 12 },
  photo: { flex: 1, maxWidth: '32%', aspectRatio: 3 / 4, width: undefined, height: undefined, borderRadius: 12, overflow: 'hidden' },
  summaryError: { color: colors.red, fontWeight: '600', marginTop: 14 },
});
