// FastAPI receives only the fields needed for matching, never contacts or photos.
import { config } from '@/config';
import { supabase } from '@/lib/supabase';
import type { CaseStatus } from '@/lib/cases';

export type DuplicateMatch = {
  id: string;
  code: string;
  status: CaseStatus;
  full_name: string;
  birth_year: number;
  missing_date: string;
  own: boolean;
  score: number;
  assessment: 'strong_match' | 'possible_match';
};

export type Assessment = 'strong_match' | 'possible_match' | 'weak_match';

export async function aiRequest<T>(path: string, body?: object): Promise<T> {
  if (!config.aiApiUrl) throw new Error('ai_unconfigured');
  const { data, error } = await supabase.auth.getSession();
  if (error || !data.session) throw new Error('sign_in_required');
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 15000);
  try {
    const response = await fetch(config.aiApiUrl.replace(/\/+$/, '') + path, {
      method: body ? 'POST' : 'GET',
      headers: { Authorization: `Bearer ${data.session.access_token}`, 'Content-Type': 'application/json' },
      ...(body ? { body: JSON.stringify(body) } : {}),
      signal: controller.signal,
    });
    if (!response.ok) throw new Error(response.status === 429 ? 'analysis_limit' : 'ai_unavailable');
    return await response.json() as T;
  } finally {
    clearTimeout(timer);
  }
}

export function draftForAI(values: Record<string, string>, quick: boolean) {
  return {
    full_name: (values.full_name ?? '').trim(),
    birth_year: quick ? Number(values.missing_date?.slice(0, 4)) - Number(values.age) : Number(values.birth_year),
    approximate: quick,
    missing_date: values.missing_date || null,
    place: (values.place ?? '').trim(),
    district: (values.district ?? '').trim(),
  };
}

export async function findDuplicates(values: Record<string, string>, quick: boolean) {
  const result = await aiRequest<{ matches: DuplicateMatch[] }>('/ai/check-duplicate', draftForAI(values, quick));
  return result.matches;
}
