// Телефон Кыргызстана в формате +996 000 000 000 (баг-репорт П-02).
// Код подставляется сам, дальше ровно 9 цифр; местный формат 0555 123 456 тоже понимается.

export const PHONE_RE = /^\+996 \d{3} \d{3} \d{3}$/;

/** Форматирует ввод «на лету»: «0555123456» → «+996 555 123 456». Пустой ввод остаётся пустым. */
export function formatPhone(input: string): string {
  let d = String(input || '').replace(/\D/g, '');
  if (d.startsWith('996')) d = d.slice(3);
  // Местный формат 0555 123 456: ведущий 0 лишний, только если цифр больше девяти
  // (иначе это обычная цифра номера, например +996 000 000 001 в учебных данных).
  if (d.startsWith('0') && d.length > 9) d = d.slice(1);
  d = d.slice(0, 9);
  if (!d) return '';
  return '+996 ' + [d.slice(0, 3), d.slice(3, 6), d.slice(6, 9)].filter(Boolean).join(' ');
}

export const isPhone = (v: string) => PHONE_RE.test(v.trim());
