// Проверка шага формы до отправки. Те же правила проверяет и база данных.

import { STEPS, PHOTO_STEP } from '@/lib/cases';
import { thisYear, todayISO } from '@/lib/format';
import { tr } from '@/lib/i18n';

export const PHOTOS_ERROR_KEY = '_photos';

export function validateStep(step: number, values: Record<string, string>, photoCount: number): Record<string, string> {
  const errors: Record<string, string> = {};
  for (const f of STEPS[step].fields) {
    const v = (values[f.key] ?? '').trim();
    if (!v) {
      errors[f.key] = f.kind === 'choice' ? tr('Выберите вариант') : tr('Заполните поле');
      continue;
    }
    if (f.key === 'birth_year') {
      const y = Number(v);
      if (!/^\d{4}$/.test(v) || y < 1900 || y > thisYear()) errors[f.key] = tr('Год от 1900 до {year}', { year: thisYear() });
    }
    if (f.kind === 'date') {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(v) || Number.isNaN(Date.parse(v))) errors[f.key] = tr('Дата в формате ГГГГ-ММ-ДД');
      else if (v > todayISO()) errors[f.key] = tr('Дата не может быть в будущем');
      else if (Number(v.slice(0, 4)) < Number(values.birth_year)) errors[f.key] = tr('Дата раньше года рождения');
    }
    if (f.kind === 'time' && !/^([01]\d|2[0-3]):[0-5]\d/.test(v)) errors[f.key] = tr('Время в формате ЧЧ:ММ');
    if (f.kind === 'tel' && !/^[0-9+() -]{7,20}$/.test(v)) errors[f.key] = tr('Номер телефона, например +996 555 000 000');
  }
  if (step === PHOTO_STEP && photoCount < 2) errors[PHOTOS_ERROR_KEY] = tr('Добавьте не менее двух фотографий.');
  return errors;
}
