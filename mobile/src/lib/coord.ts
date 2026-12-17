// Работа координатора в приложении: все заявки, проверка, публикация, уточнения,
// сообщения очевидцев и завершение поиска. Права проверяет база (RLS): эти запросы
// работают только под аккаунтом с ролью «координатор».

import { Platform } from 'react-native';

import { config } from '@/config';
import { tx } from '@/lib/i18n';
import { supabase, q } from '@/lib/supabase';
import type { Case, CaseStatus, ClarificationRequest } from '@/lib/cases';

export type Sighting = {
  id: number;
  case_id: string;
  seen_date: string;
  seen_time: string | null;
  place: string;
  note: string;
  contact_phone: string;
  created_at: string;
  handled_at: string | null;
};

export type CloseReason = 'found' | 'stopped' | 'other';

export const CLOSE_REASONS: [CloseReason, string][] = [
  ['found', tx('Человек найден')],
  ['stopped', tx('Поиск прекращён по решению организации')],
  ['other', tx('Другая причина')],
];

/** Что координатор может попросить уточнить (макет «Чего не хватает?»). */
export const INFO_ITEMS = [tx('Последнее место / время'), tx('Актуальная фотография'), tx('Приметы и одежда'), tx('Контактные данные')];

export async function fetchAllCases(): Promise<Case[]> {
  return (await q(supabase.from('cases').select('*').order('created_at', { ascending: false }))) as Case[];
}

export async function fetchCaseForReview(id: string): Promise<Case | null> {
  return (await q(supabase.from('cases').select('*').eq('id', id).maybeSingle())) as Case | null;
}

export async function fetchSightings(caseId?: string): Promise<Sighting[]> {
  let query = supabase.from('sightings').select('*').order('created_at', { ascending: false });
  if (caseId) query = query.eq('case_id', caseId);
  return (await q(query)) as Sighting[];
}

export async function updateCase(id: string, patch: Partial<Case> & Record<string, unknown>) {
  await q(supabase.from('cases').update(patch).eq('id', id).select('id').single());
}

export const setVerified = (id: string, verified: boolean) => updateCase(id, { verified });

/** Публикация: база проверит отметку проверки, согласие, данные ЕРПП и следователя, 2 фото. */
export const publishCase = (id: string) => updateCase(id, { verified: true, status: 'published' as CaseStatus });

export const requestInfo = (id: string, text: string) => updateCase(id, { status: 'needs_info' as CaseStatus, info_request: text });

export const closeCase = (id: string, reason: CloseReason, note: string) =>
  updateCase(id, { status: 'closed' as CaseStatus, close_reason: reason, close_note: note.trim() });

/** Сообщения заявителя координатору по заявке («Запрос на уточнение» на его стороне). */
export async function fetchClarifications(caseId: string): Promise<ClarificationRequest[]> {
  return (await q(
    supabase.from('clarification_requests').select('id,message,created_at,resolved_at').eq('case_id', caseId).order('created_at', { ascending: false }),
  )) as ClarificationRequest[];
}

export async function resolveClarification(id: number) {
  const { data } = await supabase.auth.getSession();
  await q(
    supabase
      .from('clarification_requests')
      .update({ resolved_at: new Date().toISOString(), resolved_by: data.session?.user.id ?? null })
      .eq('id', id)
      .select('id')
      .single(),
  );
}

export async function markSightingHandled(id: number) {
  await q(supabase.from('sightings').update({ handled_at: new Date().toISOString() }).eq('id', id).select('id').single());
}

/** Проверка полноты заявки (макет «Проверка полноты»). */
export function completeness(c: Case): [string, boolean][] {
  const filled = (v: unknown) => String(v ?? '').trim() !== '';
  return [
    [tx('Имя, возраст'), filled(c.full_name) && !!c.birth_year],
    [tx('Последнее место и время'), filled(c.place) && filled(c.missing_date)],
    [tx('Описание внешности'), filled(c.clothes) && (filled(c.height) || filled(c.build))],
    [tx('Фото и контакт заявителя'), c.photo_paths.length >= 2 && filled(c.applicant_phone)],
    [tx('Номер ЕРПП и данные следователя'), filled(c.erpp_number) && filled(c.investigator_name) && filled(c.investigator_phone)],
  ];
}

/**
 * Редактор ориентировки на сайте координатора (картинка по шаблону организации рисуется там).
 * В браузере сайт открыт на том же адресе, поэтому вход координатора общий.
 */
export function posterEditorUrl(caseId: string): string {
  const base = config.coordinatorUrl
    || (Platform.OS === 'web' && typeof window !== 'undefined' ? window.location.origin + '/coordinator/' : '')
    || (config.websiteUrl ? new URL('coordinator/', config.websiteUrl).href : '');
  return base ? base.replace(/\/?$/, '/') + '#/poster/' + encodeURIComponent(caseId) : '';
}

/** Сколько новых заявок ждут координатора (значок на вкладке «Входящие»). */
export async function countNewCases(): Promise<number> {
  const { count, error } = await supabase.from('cases').select('id', { count: 'exact', head: true }).eq('status', 'new');
  if (error) throw error;
  return count ?? 0;
}
