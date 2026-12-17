// Проверка полей формы до отправки. Те же правила проверяет и база данных.

import { QUESTIONS, QUICK_FIELDS, type FieldDef } from '@/lib/cases';
import { thisYear, todayISO } from '@/lib/format';
import { tr } from '@/lib/i18n';
import { isPhone } from '@/lib/phone';

export const PHOTOS_ERROR_KEY = '_photos';

export function validateFields(fields: FieldDef[], values: Record<string, string>): Record<string, string> {
  const errors: Record<string, string> = {};
  for (const f of fields) {
    const v = (values[f.key] ?? '').trim();
    if (!v) {
      if (!f.optional) errors[f.key] = f.kind === 'choice' ? tr('Выберите вариант') : tr('Заполните поле');
      continue;
    }
    if (f.key === 'birth_year') {
      const y = Number(v);
      if (!/^\d{4}$/.test(v) || y < 1900 || y > thisYear()) errors[f.key] = tr('Год от 1900 до {year}', { year: thisYear() });
    }
    if (f.key === 'age' && (!/^\d{1,3}$/.test(v) || Number(v) > 120)) errors[f.key] = tr('Возраст числом от 0 до 120');
    if (f.kind === 'date') {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(v) || Number.isNaN(Date.parse(v))) errors[f.key] = tr('Дата в формате ГГГГ-ММ-ДД');
      else if (v > todayISO()) errors[f.key] = tr('Дата не может быть в будущем');
      else if (values.birth_year && Number(v.slice(0, 4)) < Number(values.birth_year)) errors[f.key] = tr('Дата раньше года рождения');
    }
    if (f.kind === 'time' && !/^([01]\d|2[0-3]):[0-5]\d/.test(v)) errors[f.key] = tr('Время в формате ЧЧ:ММ');
    if (f.kind === 'tel' && !isPhone(v)) errors[f.key] = tr('Введите 9 цифр после +996');
  }
  return errors;
}

/** Вопрос анкеты. На экране с фото нужно 2–3 снимка, на последнем — согласие. */
export function validateQuestion(index: number, values: Record<string, string>, photoCount: number, consent: boolean): Record<string, string> {
  const q = QUESTIONS[index];
  const errors = validateFields(q.fields, values);
  if (q.photos && photoCount < 2) errors[PHOTOS_ERROR_KEY] = tr('Добавьте не менее двух фотографий.');
  if (q.consent && !consent) errors.consent = tr('Нужно согласие на публикацию');
  return errors;
}

/** Быстрая заявка: фото по желанию. */
export const validateQuick = (values: Record<string, string>) => validateFields(QUICK_FIELDS, values);

export const hasErrors = (errors: Record<string, string>) => Object.values(errors).some(Boolean);
