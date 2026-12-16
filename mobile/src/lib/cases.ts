// Заявки: типы, справочники, поля формы и запросы к Supabase.
// Поля совпадают со столбцами таблицы public.cases (см. supabase/migrations).

import { tx } from '@/lib/i18n';
import { supabase, q } from '@/lib/supabase';

export type CaseStatus = 'new' | 'in_review' | 'needs_info' | 'published' | 'closed' | 'rejected';

export const STATUS: Record<CaseStatus, string> = {
  new: tx('Новая заявка'),
  in_review: tx('На проверке'),
  needs_info: tx('Нужны данные'),
  published: tx('В поиске'),
  closed: tx('Поиск завершён'),
  rejected: tx('Отклонена'),
};

/** Общие поля заявки и публичной ориентировки. */
export type CaseBase = {
  id: string;
  code: string;
  status: CaseStatus;
  full_name: string;
  birth_year: number;
  gender: string;
  missing_date: string;
  missing_time: string | null;
  place: string;
  destination: string;
  height: string;
  weight: string;
  build: string;
  marks: string;
  clothes: string;
  /** При себе имел(а) — необязательно. */
  belongings: string;
  photo_paths: string[];
  poster_path?: string | null;
  /** Район Бишкека (пусто — не указан). */
  district: string;
  /** quick — быстрая заявка, ждёт подробной анкеты. В опубликованных всегда full. */
  kind?: CaseKind;
  is_demo: boolean;
};

export type CaseKind = 'quick' | 'full';

/** Полная заявка: видят только автор и координаторы. */
export type Case = CaseBase & {
  kind: CaseKind;
  applicant_id: string | null;
  erpp_number: string;
  investigator_name: string;
  investigator_phone: string;
  investigator_district: string;
  health: string;
  health_note: string;
  legal_capacity: string;
  disability_group: string;
  missing_phones: string;
  social_links: string;
  applicant_name: string;
  applicant_phone: string;
  consent_publication: boolean;
  verified: boolean;
  created_at: string;
  /** Что координатор просит уточнить (видно заявителю при статусе «Нужны данные»). */
  info_request: string;
  close_reason: string;
  close_note: string;
  possible_match: string | null;
  /** Видит только координатор (миграция 009). */
  missing_address: string;
  peculiarities: string;
  extra_info: string;
  health_flags: string[];
};

export type CaseEvent = { id: number; to_status: CaseStatus; created_at: string };
export type ClarificationRequest = { id: number; message: string; created_at: string; resolved_at: string | null };

// --- Анкета: один вопрос — один экран -------------------------------------------
// Пожелание организации: заявитель без регистрации отвечает на вопросы по одному,
// крупно и просто. Поле может быть на экране не одно, если это один вопрос (дата и время).

export type FieldKind = 'text' | 'tel' | 'number' | 'textarea' | 'choice' | 'multi' | 'date' | 'time';
export type FieldDef = {
  key: string;
  label: string;
  kind: FieldKind;
  hint?: string;
  options?: string[];
  optional?: boolean;
  /** Пояснения к вариантам (примеры в скобках): показываются под вариантом. */
  optionHints?: Record<string, string>;
  /** Можно ответить своими словами, если ни один вариант не подходит. */
  other?: boolean;
  /** Подписи вариантов, если в базе хранится ключ (отметки о здоровье). */
  optionLabels?: Record<string, string>;
};
export type QuestionDef = { title: string; hint?: string; fields: FieldDef[]; photos?: boolean; consent?: boolean };

export const DISTRICTS = [tx('Ленинский'), tx('Октябрьский'), tx('Первомайский'), tx('Свердловский'), tx('Другой / неизвестно')];

/** Отметки о здоровье. В ориентировке выделяются красным. */
export const HEALTH_FLAGS: Record<string, string> = {
  mental: tx('Страдает психическим заболеванием'),
  medical: tx('Нуждается в медицинской помощи'),
  disoriented: tx('Дезориентирован(а)'),
};
export const healthFlagsText = (flags: string[] | string | null | undefined) =>
  (Array.isArray(flags) ? flags : String(flags ?? '').split(',')).filter(Boolean).map(f => HEALTH_FLAGS[f] ?? f).join(', ');

const BUILD_HINTS: Record<string, string> = {
  [tx('Худощавое')]: tx('худой, стройный'),
  [tx('Спортивное')]: tx('подтянутый, крепкий'),
  [tx('Среднее')]: tx('обычное'),
  [tx('Плотное')]: tx('коренастый, широкий'),
  [tx('Полное')]: tx('с лишним весом'),
};

export const QUESTIONS: QuestionDef[] = [
  {
    title: tx('Номер заявления в милиции'),
    hint: tx('Самое главное. Регистрационный номер ЕРПП есть в талоне-уведомлении. Без него заявку не примут.'),
    fields: [{ key: 'erpp_number', label: tx('Регистрационный номер ЕРПП'), kind: 'text', hint: tx('Номер из талона-уведомления') }],
  },
  { title: tx('Кто ведёт дело?'), fields: [{ key: 'investigator_name', label: tx('Ф.И.О. следователя'), kind: 'text', hint: tx('Фамилия Имя Отчество') }] },
  { title: tx('Телефон следователя'), fields: [{ key: 'investigator_phone', label: tx('Телефон следователя'), kind: 'tel', hint: '+996 555 000 000' }] },
  { title: tx('Какой район ведёт дело?'), fields: [{ key: 'investigator_district', label: tx('Район следователя'), kind: 'choice', options: DISTRICTS }] },
  { title: tx('Кого ищем?'), fields: [{ key: 'full_name', label: tx('Ф.И.О. пропавшего'), kind: 'text', hint: tx('Фамилия Имя Отчество') }] },
  { title: tx('Год рождения'), fields: [{ key: 'birth_year', label: tx('Год рождения'), kind: 'number', hint: '1980' }] },
  { title: tx('Пол'), fields: [{ key: 'gender', label: tx('Пол'), kind: 'choice', options: [tx('Женский'), tx('Мужской'), tx('Не указано')] }] },
  {
    title: tx('Откуда пропал(а)?'),
    hint: tx('Адрес, откуда человек ушёл. В ориентировку не попадает.'),
    fields: [{ key: 'missing_address', label: tx('Адрес пропажи'), kind: 'text', hint: tx('Улица, дом') }],
  },
  {
    title: tx('Когда видели в последний раз?'),
    fields: [
      { key: 'missing_date', label: tx('Дата исчезновения'), kind: 'date' },
      { key: 'missing_time', label: tx('Время исчезновения'), kind: 'time' },
    ],
  },
  { title: tx('Где видели в последний раз?'), fields: [{ key: 'place', label: tx('Место исчезновения'), kind: 'text', hint: tx('Улица, остановка, ориентир') }] },
  { title: tx('В каком районе?'), fields: [{ key: 'district', label: tx('Район, где видели в последний раз'), kind: 'choice', options: DISTRICTS }] },
  { title: tx('Куда мог(ла) направиться?'), fields: [{ key: 'destination', label: tx('Куда направлялся человек?'), kind: 'textarea', hint: tx('Если неизвестно, укажите это') }] },
  {
    title: tx('Рост и вес'),
    hint: tx('Примерно. Если не знаете — напишите «неизвестно».'),
    fields: [
      { key: 'height', label: tx('Рост (см)'), kind: 'text', hint: tx('165 или неизвестно') },
      { key: 'weight', label: tx('Вес (кг)'), kind: 'text', hint: tx('65 или неизвестно') },
    ],
  },
  {
    title: tx('Телосложение'),
    fields: [{ key: 'build', label: tx('Телосложение'), kind: 'choice', options: [...Object.keys(BUILD_HINTS), tx('Неизвестно')], optionHints: BUILD_HINTS, other: true }],
  },
  {
    title: tx('Во что был(а) одет(а)?'),
    hint: tx('Пишите так: вид одежды и цвет. Например: куртка чёрного цвета, штаны голубого цвета, ботинки коричневого цвета.'),
    fields: [{ key: 'clothes', label: tx('Во что был одет(а)'), kind: 'textarea', hint: tx('Одежда, обувь, аксессуары') }],
  },
  {
    title: tx('Особые приметы'),
    hint: tx('То, по чему можно точно опознать человека: шрамы, татуировки, золотые зубы, родимые пятна. Если нет — напишите «нет».'),
    fields: [{ key: 'marks', label: tx('Особые приметы'), kind: 'textarea', hint: tx('Шрамы, татуировки или нет сведений') }],
  },
  {
    title: tx('Особенности'),
    hint: tx('Хромота, заикание, особенности походки или речи. В ориентировку не попадает — это видит только координатор.'),
    fields: [{ key: 'peculiarities', label: tx('Особенности'), kind: 'textarea', hint: tx('Если нет — оставьте пустым'), optional: true }],
  },
  { title: tx('Что было с собой?'), fields: [{ key: 'belongings', label: tx('При себе имел(а)'), kind: 'textarea', hint: tx('Сумка, телефон, документы — если известно'), optional: true }] },
  {
    title: tx('Здоровье'),
    hint: tx('Отметьте всё, что подходит. Это выделят в ориентировке красным.'),
    fields: [
      { key: 'health_flags', label: tx('Отметки о здоровье'), kind: 'multi', options: Object.keys(HEALTH_FLAGS), optionLabels: HEALTH_FLAGS, optional: true },
      { key: 'health_note', label: tx('Уточнение'), kind: 'textarea', hint: tx('Диагноз, лекарства — если нужно'), optional: true },
    ],
  },
  {
    title: tx('Недееспособность и инвалидность'),
    fields: [
      { key: 'legal_capacity', label: tx('Признан(а) недееспособным(ой)'), kind: 'choice', options: [tx('Да'), tx('Нет'), tx('Неизвестно')] },
      { key: 'disability_group', label: tx('Группа инвалидности'), kind: 'choice', options: [tx('Нет'), 'I', 'II', 'III', tx('Неизвестно')] },
    ],
  },
  {
    title: tx('Телефон и соцсети пропавшего'),
    hint: tx('Если известны. Можно пропустить.'),
    fields: [
      { key: 'missing_phones', label: tx('Номера телефонов пропавшего'), kind: 'text', hint: tx('Нет сведений'), optional: true },
      { key: 'social_links', label: tx('Ссылки на соцсети'), kind: 'textarea', hint: tx('Нет сведений'), optional: true },
    ],
  },
  { title: tx('Фотографии'), fields: [], photos: true },
  {
    title: tx('Дополнительные сведения'),
    hint: tx('Всё, что может помочь: плохое настроение в последние дни, забывчивость, терялся(лась) ли раньше и где нашли.'),
    fields: [{ key: 'extra_info', label: tx('Дополнительные сведения'), kind: 'textarea', hint: tx('Можно пропустить'), optional: true }],
  },
  {
    title: tx('Ваши контакты'),
    hint: tx('Координатор свяжется с вами по этому номеру (WhatsApp).'),
    fields: [
      { key: 'applicant_name', label: tx('Ф.И.О. заявителя'), kind: 'text', hint: tx('Фамилия Имя Отчество') },
      { key: 'applicant_phone', label: tx('Телефон заявителя'), kind: 'tel', hint: '+996 555 000 000' },
    ],
  },
  { title: tx('Согласие на публикацию'), fields: [], consent: true },
];

export const ALL_FIELDS = QUESTIONS.flatMap(q => q.fields);
export const PHOTO_QUESTION = QUESTIONS.findIndex(q => q.photos);
/** Поля, которые видит любой посетитель в опубликованной ориентировке. */
export const PUBLIC_FIELDS = ['missing_date', 'missing_time', 'place', 'district', 'destination', 'height', 'weight', 'build', 'marks', 'clothes', 'belongings'];

/** Значение поля для показа: дата, время, отметки о здоровье. */
export function fieldText(f: FieldDef, v: unknown, fmt: { date: (s: string) => string; time: (s: string) => string }): string {
  if (f.kind === 'multi') return healthFlagsText(v as string[] | string);
  const text = String(v ?? '');
  return f.kind === 'date' ? fmt.date(text) : f.kind === 'time' ? fmt.time(text) : text;
}

/** Учебный пример для кнопки «Заполнить учебным примером». */
export const DEMO_VALUES: Record<string, string> = {
  erpp_number: 'DEMO-0002', investigator_name: 'Учебный следователь', investigator_phone: '+996 000 000 000',
  investigator_district: 'Ленинский', district: 'Октябрьский', full_name: 'Учебный случай Д', birth_year: '1952', gender: 'Не указано',
  missing_time: '10:30', place: 'Учебный адрес, Бишкек', destination: 'Неизвестно', height: '165', weight: '65',
  build: 'Среднее', marks: 'Нет сведений', clothes: 'Куртка, тёмные брюки, обувь', belongings: 'Чёрная сумка, телефон', health: 'Нет', health_note: 'Нет',
  legal_capacity: 'Неизвестно', disability_group: 'Нет', missing_phones: 'Нет сведений', social_links: 'Нет сведений',
  applicant_name: 'Учебный заявитель', applicant_phone: '+996 000 000 000',
  missing_address: 'Учебная улица, 1', peculiarities: 'Немного прихрамывает', health_flags: 'medical',
  extra_info: 'Последние дни был задумчивым',
};

// --- Быстрая заявка ------------------------------------------------------------

/** Поля быстрой заявки: самое нужное, чтобы координатор мог начать работу. */
export const QUICK_FIELDS: FieldDef[] = [
  { key: 'full_name', label: tx('Кого ищем? Ф.И.О.'), kind: 'text', hint: tx('Фамилия Имя Отчество') },
  { key: 'age', label: tx('Возраст, примерно'), kind: 'number', hint: '30' },
  { key: 'missing_date', label: tx('Когда видели в последний раз'), kind: 'date' },
  { key: 'place', label: tx('Где видели в последний раз'), kind: 'text', hint: tx('Город, улица, ориентир') },
  { key: 'district', label: tx('Район'), kind: 'choice', options: DISTRICTS },
  { key: 'applicant_phone', label: tx('Телефон для связи'), kind: 'tel', hint: '+996 555 000 000' },
];

export const QUICK_DEMO: Record<string, string> = {
  full_name: 'Учебный случай Е', age: '34', place: 'Учебный адрес, Бишкек', district: 'Свердловский',
  applicant_phone: '+996 000 000 000',
};

/** Ответы подробной анкеты, уже известные из быстрой заявки. */
export function answersFromCase(c: Case): Record<string, string> {
  const values: Record<string, string> = {};
  for (const f of ALL_FIELDS) {
    const v = (c as unknown as Record<string, unknown>)[f.key];
    if (v === null || v === undefined || v === '') continue;
    values[f.key] = f.kind === 'time' ? String(v).slice(0, 5) : String(v);
  }
  return values;
}

// --- «Я видел(а) этого человека» ---------------------------------------------------

export const SIGHTING_FIELDS: FieldDef[] = [
  { key: 'seen_date', label: tx('Когда видели'), kind: 'date' },
  { key: 'seen_time', label: tx('Примерное время'), kind: 'time', optional: true },
  { key: 'place', label: tx('Где видели'), kind: 'text', hint: tx('Улица, остановка, ориентир') },
  { key: 'note', label: tx('Что заметили'), kind: 'textarea', hint: tx('Во что был одет, куда шёл, с кем был'), optional: true },
  { key: 'contact_phone', label: tx('Ваш телефон для связи'), kind: 'tel', hint: '+996 555 000 000' },
];

/** Сообщение «Я видел(а)». Читают его только автор и координаторы. */
export async function sendSighting(caseId: string, values: Record<string, string>) {
  const v = (k: string) => (values[k] ?? '').trim();
  await q(
    supabase.from('sightings').insert({
      case_id: caseId,
      seen_date: v('seen_date'),
      seen_time: v('seen_time') || null,
      place: v('place'),
      note: v('note'),
      contact_phone: v('contact_phone'),
    }),
  );
}

// --- Запросы ------------------------------------------------------------------

type PublishedRow = Omit<CaseBase, 'id' | 'status'> & { case_id: string };
const fromPublished = (r: PublishedRow): CaseBase => ({ ...r, id: r.case_id, status: 'published' });

export async function fetchPublished(): Promise<CaseBase[]> {
  const rows = await q(supabase.from('published_cases').select('*').order('published_at', { ascending: false }));
  return (rows as PublishedRow[]).map(fromPublished);
}

export async function fetchMyCases(userId: string): Promise<Case[]> {
  return (await q(
    supabase.from('cases').select('*').eq('applicant_id', userId).order('created_at', { ascending: false }),
  )) as Case[];
}

export type CaseDetail =
  | { kind: 'own'; data: Case; events: CaseEvent[]; requests: ClarificationRequest[] }
  | { kind: 'public'; data: CaseBase }
  | null;

/** Своя заявка (со всеми полями) или опубликованная ориентировка (только публичные поля). */
export async function fetchCase(id: string, signedIn: boolean): Promise<CaseDetail> {
  if (signedIn) {
    const own = (await q(supabase.from('cases').select('*').eq('id', id).maybeSingle())) as Case | null;
    if (own) {
      const [events, requests] = await Promise.all([
        q(supabase.from('case_events').select('id,to_status,created_at').eq('case_id', id).order('created_at')),
        q(supabase.from('clarification_requests').select('id,message,created_at,resolved_at').eq('case_id', id).order('created_at', { ascending: false })),
      ]);
      return { kind: 'own', data: own, events: events as CaseEvent[], requests: requests as ClarificationRequest[] };
    }
  }
  const row = (await q(supabase.from('published_cases').select('*').eq('case_id', id).maybeSingle())) as PublishedRow | null;
  return row ? { kind: 'public', data: fromPublished(row) } : null;
}

/** Отправка заявки. Статус, номер и владельца назначает база. */
export async function submitCase(values: Record<string, string>, photoPaths: string[]): Promise<{ id: string; code: string }> {
  const row: Record<string, unknown> = {};
  for (const f of ALL_FIELDS) row[f.key] = (values[f.key] ?? '').trim();
  row.birth_year = Number(row.birth_year);
  const flags = String(row.health_flags).split(',').filter(Boolean);
  row.health_flags = flags;
  // Прежнее поле «Особенности здоровья» (его показывают сайт и старые версии) — из отметок.
  row.health = flags.length ? healthFlagsText(flags) : 'Нет';
  row.missing_time = row.missing_time || null;
  row.photo_paths = photoPaths;
  row.police_report_confirmed = true;
  row.rules_accepted = true;
  row.consent_publication = true;
  return (await q(supabase.from('cases').insert(row).select('id,code').single())) as { id: string; code: string };
}

/** Быстрая заявка. Остальные поля анкеты пока пустые — заявитель дополнит их позже. */
export async function submitQuickCase(values: Record<string, string>, photoPaths: string[]): Promise<{ id: string; code: string }> {
  const missingDate = values.missing_date.trim();
  const row = {
    kind: 'quick',
    full_name: values.full_name.trim(),
    birth_year: Number(missingDate.slice(0, 4)) - Number(values.age),
    missing_date: missingDate,
    place: values.place.trim(),
    district: values.district ?? '',
    applicant_phone: values.applicant_phone.trim(),
    photo_paths: photoPaths,
    erpp_number: '', investigator_name: '', investigator_phone: '', investigator_district: '',
    gender: '', clothes: '', applicant_name: '',
    police_report_confirmed: true,
    rules_accepted: true,
    consent_publication: false,
  };
  return (await q(supabase.from('cases').insert(row).select('id,code').single())) as { id: string; code: string };
}

/** Дополнение своей быстрой заявки до полной анкеты (функция complete_case в базе). */
export async function completeCase(caseId: string, values: Record<string, string>, photoPaths: string[]) {
  const answers: Record<string, unknown> = {};
  for (const f of ALL_FIELDS) answers[f.key] = (values[f.key] ?? '').trim();
  answers.photo_paths = photoPaths;
  answers.consent_publication = true;
  await q(supabase.rpc('complete_case', { p_case: caseId, p_values: answers }));
}

export async function sendClarification(caseId: string, message: string) {
  await q(supabase.from('clarification_requests').insert({ case_id: caseId, message: message.trim() }));
}

/** Ссылка для просмотра, пока ориентировка опубликована. */
export async function resolvePoster(path?: string | null): Promise<string | null> {
  if (!path) return null;
  const { data } = await supabase.storage.from('posters').createSignedUrl(path, 60);
  return data?.signedUrl ?? null;
}
