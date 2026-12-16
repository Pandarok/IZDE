// Даты, возраст и склонения (по-русски и по-кыргызски).

import { getLang, tr } from '@/lib/i18n';

const pad = (n: number) => String(n).padStart(2, '0');

/** Сегодняшняя дата в часовом поясе телефона: 2026-12-15. */
export function todayISO(d = new Date()): string {
  return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
}
export const thisYear = () => new Date().getFullYear();

export function yearsWord(n: number): string {
  if (getLang() === 'ky') return 'жаш';
  const a = n % 10;
  const b = n % 100;
  if (a === 1 && b !== 11) return 'год';
  if (a >= 2 && a <= 4 && (b < 12 || b > 14)) return 'года';
  return 'лет';
}

const MONTHS_KY = ['январь', 'февраль', 'март', 'апрель', 'май', 'июнь', 'июль', 'август', 'сентябрь', 'октябрь', 'ноябрь', 'декабрь'];
const MONTHS = ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'];

/** 2026-12-15 → «15 декабря 2026» или «15-декабрь 2026». */
export function fmtDate(iso?: string | null): string {
  if (!iso) return '';
  const [y, m, d] = String(iso).slice(0, 10).split('-');
  if (getLang() === 'ky') return Number(d) + '-' + MONTHS_KY[Number(m) - 1] + ' ' + y;
  return Number(d) + ' ' + MONTHS[Number(m) - 1] + ' ' + y;
}
/** 12:30:00 → 12:30. */
export const fmtTime = (t?: string | null) => (t ? String(t).slice(0, 5) : '');
/** Метка времени → «15 декабря 2026, 07:24» по времени телефона. */
export function fmtDateTime(ts: string): string {
  const d = new Date(ts);
  return fmtDate(todayISO(d)) + ', ' + pad(d.getHours()) + ':' + pad(d.getMinutes());
}

type AgeSource = { birth_year: number | string; missing_date?: string | null };

export function age(c: AgeSource): number {
  const year = Number(String(c.missing_date || todayISO()).slice(0, 4));
  return Math.max(0, year - Number(c.birth_year));
}
export const ageText = (c: AgeSource) => age(c) + ' ' + yearsWord(age(c));
export function category(c: AgeSource): string {
  const a = age(c);
  return a <= 12 ? tr('Дети') : a <= 17 ? tr('Подростки') : a <= 59 ? tr('Взрослые') : tr('Пожилые');
}
