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
};

export type CaseEvent = { id: number; to_status: CaseStatus; created_at: string };
export type ClarificationRequest = { id: number; message: string; created_at: string; resolved_at: string | null };

// --- Поля формы из 7 шагов ---------------------------------------------------

export type FieldKind = 'text' | 'tel' | 'number' | 'textarea' | 'choice' | 'date' | 'time';
export type FieldDef = { key: string; label: string; kind: FieldKind; hint?: string; options?: string[]; optional?: boolean };
export type StepDef = { title: string; sub: string; fields: FieldDef[] };

export const DISTRICTS = [tx('Ленинский'), tx('Октябрьский'), tx('Первомайский'), tx('Свердловский'), tx('Другой / неизвестно')];
export const HEALTH = [tx('Нет'), tx('Неизвестно'), tx('Деменция / нарушения памяти'), tx('Особенности развития'), tx('Психическое заболевание'), tx('Другое')];

export const STEPS: StepDef[] = [
  {
    title: tx('Заявление в милиции'),
    sub: tx('Данные из зарегистрированного заявления.'),
    fields: [
      { key: 'erpp_number', label: tx('Регистрационный номер ЕРПП'), kind: 'text', hint: tx('Номер из талона-уведомления') },
      { key: 'investigator_name', label: tx('Ф.И.О. следователя'), kind: 'text', hint: tx('Фамилия Имя Отчество') },
      { key: 'investigator_phone', label: tx('Телефон следователя'), kind: 'tel', hint: '+996 555 000 000' },
      { key: 'investigator_district', label: tx('Район следователя'), kind: 'choice', options: DISTRICTS },
    ],
  },
  {
    title: tx('Данные пропавшего'),
    sub: tx('Введите информацию о человеке.'),
    fields: [
      { key: 'full_name', label: tx('Ф.И.О. пропавшего'), kind: 'text', hint: tx('Фамилия Имя Отчество') },
      { key: 'birth_year', label: tx('Год рождения'), kind: 'number', hint: '1980' },
      { key: 'gender', label: tx('Пол'), kind: 'choice', options: [tx('Женский'), tx('Мужской'), tx('Не указано')] },
    ],
  },
  {
    title: tx('Обстоятельства исчезновения'),
    sub: tx('Когда и где человека видели в последний раз?'),
    fields: [
      { key: 'missing_date', label: tx('Дата исчезновения'), kind: 'date' },
      { key: 'missing_time', label: tx('Время исчезновения'), kind: 'time' },
      { key: 'place', label: tx('Место исчезновения'), kind: 'text', hint: tx('Город, улица, ориентир') },
      { key: 'district', label: tx('Район, где видели в последний раз'), kind: 'choice', options: DISTRICTS },
      { key: 'destination', label: tx('Куда направлялся человек?'), kind: 'textarea', hint: tx('Если неизвестно, укажите это') },
    ],
  },
  {
    title: tx('Внешность и одежда'),
    sub: tx('Укажите известные приметы.'),
    fields: [
      { key: 'height', label: tx('Рост (см)'), kind: 'text', hint: tx('165 или неизвестно') },
      { key: 'weight', label: tx('Вес (кг)'), kind: 'text', hint: tx('65 или неизвестно') },
      { key: 'build', label: tx('Телосложение'), kind: 'choice', options: [tx('Худощавое'), tx('Среднее'), tx('Плотное'), tx('Неизвестно')] },
      { key: 'marks', label: tx('Особые приметы'), kind: 'textarea', hint: tx('Шрамы, татуировки или нет сведений') },
      { key: 'clothes', label: tx('Во что был одет(а)'), kind: 'textarea', hint: tx('Одежда, обувь, аксессуары') },
      { key: 'belongings', label: tx('При себе имел(а)'), kind: 'textarea', hint: tx('Сумка, телефон, документы — если известно'), optional: true },
    ],
  },
  {
    title: tx('Особенности здоровья'),
    sub: tx('Видят только вы и координатор. В ориентировку не попадает.'),
    fields: [
      { key: 'health', label: tx('Особенности здоровья'), kind: 'choice', options: HEALTH },
      { key: 'health_note', label: tx('Уточнение'), kind: 'textarea', hint: tx('Нет / неизвестно / описание') },
      { key: 'legal_capacity', label: tx('Признан(а) недееспособным(ой)'), kind: 'choice', options: [tx('Да'), tx('Нет'), tx('Неизвестно')] },
      { key: 'disability_group', label: tx('Группа инвалидности'), kind: 'choice', options: [tx('Нет'), 'I', 'II', 'III', tx('Неизвестно')] },
    ],
  },
  {
    title: tx('Фото и контакты'),
    sub: tx('Добавьте 2–3 фотографии: портрет и в полный рост.'),
    fields: [
      { key: 'missing_phones', label: tx('Номера телефонов пропавшего'), kind: 'text', hint: tx('Нет сведений') },
      { key: 'social_links', label: tx('Ссылки на соцсети'), kind: 'textarea', hint: tx('Нет сведений') },
    ],
  },
  {
    title: tx('Заявитель и согласие'),
    sub: tx('Проверьте контактную информацию.'),
    fields: [
      { key: 'applicant_name', label: tx('Ф.И.О. заявителя'), kind: 'text', hint: tx('Фамилия Имя Отчество') },
      { key: 'applicant_phone', label: tx('Телефон заявителя'), kind: 'tel', hint: '+996 555 000 000' },
    ],
  },
];

export const ALL_FIELDS = STEPS.flatMap(s => s.fields);
export const PHOTO_STEP = 5;
/** Поля, которые видит любой посетитель в опубликованной ориентировке. */
export const PUBLIC_FIELDS = ['missing_date', 'missing_time', 'place', 'district', 'destination', 'height', 'weight', 'build', 'marks', 'clothes', 'belongings'];

/** Учебный пример для кнопки «Заполнить учебным примером». */
export const DEMO_VALUES: Record<string, string> = {
  erpp_number: 'DEMO-0002', investigator_name: 'Учебный следователь', investigator_phone: '+996 000 000 000',
  investigator_district: 'Ленинский', district: 'Октябрьский', full_name: 'Учебный случай Д', birth_year: '1952', gender: 'Не указано',
  missing_time: '10:30', place: 'Учебный адрес, Бишкек', destination: 'Неизвестно', height: '165', weight: '65',
  build: 'Среднее', marks: 'Нет сведений', clothes: 'Куртка, тёмные брюки, обувь', belongings: 'Чёрная сумка, телефон', health: 'Нет', health_note: 'Нет',
  legal_capacity: 'Неизвестно', disability_group: 'Нет', missing_phones: 'Нет сведений', social_links: 'Нет сведений',
  applicant_name: 'Учебный заявитель', applicant_phone: '+996 000 000 000',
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
