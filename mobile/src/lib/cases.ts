// Заявки: типы, справочники, поля формы и запросы к Supabase.
// Поля совпадают со столбцами таблицы public.cases (см. supabase/migrations).

import { tx } from '@/lib/i18n';
import { supabase, q } from '@/lib/supabase';

export type CaseStatus = 'new' | 'in_review' | 'needs_info' | 'published' | 'closed' | 'rejected';

export const STATUS: Record<CaseStatus, string> = {
  new: tx('Новая'),
  in_review: tx('На проверке'),
  needs_info: tx('Требуется уточнение'),
  published: tx('Опубликована'),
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
  photo_paths: string[];
  poster_path?: string | null;
  is_demo: boolean;
};

/** Полная заявка: видят только автор и координаторы. */
export type Case = CaseBase & {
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
};

export type CaseEvent = { id: number; to_status: CaseStatus; created_at: string };
export type ClarificationRequest = { id: number; message: string; created_at: string; resolved_at: string | null };

// --- Поля формы из 7 шагов ---------------------------------------------------

export type FieldKind = 'text' | 'tel' | 'number' | 'textarea' | 'choice' | 'date' | 'time';
export type FieldDef = { key: string; label: string; kind: FieldKind; hint?: string; options?: string[] };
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
export const PUBLIC_FIELDS = ['missing_date', 'missing_time', 'place', 'destination', 'height', 'weight', 'build', 'marks', 'clothes'];

/** Учебный пример для кнопки «Заполнить учебным примером». */
export const DEMO_VALUES: Record<string, string> = {
  erpp_number: 'DEMO-0002', investigator_name: 'Учебный следователь', investigator_phone: '+996 000 000 000',
  investigator_district: 'Ленинский', full_name: 'Учебный случай Д', birth_year: '1952', gender: 'Не указано',
  missing_time: '10:30', place: 'Учебный адрес, Бишкек', destination: 'Неизвестно', height: '165', weight: '65',
  build: 'Среднее', marks: 'Нет сведений', clothes: 'Куртка, тёмные брюки, обувь', health: 'Нет', health_note: 'Нет',
  legal_capacity: 'Неизвестно', disability_group: 'Нет', missing_phones: 'Нет сведений', social_links: 'Нет сведений',
  applicant_name: 'Учебный заявитель', applicant_phone: '+996 000 000 000',
};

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

export async function sendClarification(caseId: string, message: string) {
  await q(supabase.from('clarification_requests').insert({ case_id: caseId, message: message.trim() }));
}

/** Ссылка для просмотра, пока ориентировка опубликована. */
export async function resolvePoster(path?: string | null): Promise<string | null> {
  if (!path) return null;
  const { data } = await supabase.storage.from('posters').createSignedUrl(path, 60);
  return data?.signedUrl ?? null;
}
