import { router } from 'expo-router';
import { useCallback, useState } from 'react';

import { useToast } from '@/components/toast';
import { Button, Notice, P } from '@/components/ui';
import { STATUS, type CaseStatus } from '@/lib/cases';
import { fmtDate } from '@/lib/format';
import { tr } from '@/lib/i18n';
import { errText, supabase, q } from '@/lib/supabase';
import { useLoader } from '@/lib/use-loader';

type Match = { id: string; code: string; status: CaseStatus; missing_date: string; can_reopen: boolean };
type Request = { state: 'pending' | 'approved' | 'dismissed'; target_case_id: string };

async function fetchCaseMatch(id: string) {
  const [match, request] = await Promise.all([
    q(supabase.rpc('case_match', { p_case: id }).maybeSingle()),
    q(supabase.from('case_reopen_requests').select('state,target_case_id').eq('source_case_id', id).maybeSingle()),
  ]);
  return { match: match as Match | null, request: request as Request | null };
}

export function CaseMatch({ id }: { id: string }) {
  const load = useCallback(() => fetchCaseMatch(id), [id]);
  const { data, reload } = useLoader(load);
  const toast = useToast();
  const [sending, setSending] = useState(false);
  if (!data) return null;
  const { match, request } = data;
  if (request) {
    const text = {
      pending: tr('Координатор получил запрос на возобновление поиска.'),
      approved: tr('Координатор возобновил поиск по предыдущей заявке.'),
      dismissed: tr('Координатор отклонил запрос на возобновление поиска.'),
    }[request.state];
    return (
      <Notice title={tr('Запрос на возобновление')}>
        <P>{text}</P>
        <Button title={tr('Открыть предыдущую заявку')} variant="outline"
          onPress={() => router.push({ pathname: '/case/[id]', params: { id: request.target_case_id } })} />
      </Notice>
    );
  }
  if (!match) return null;

  const send = async () => {
    setSending(true);
    try {
      await q(supabase.rpc('request_case_reopen', { p_case: id, p_target: match.id }));
      await reload();
    } catch (e) {
      toast(errText(e));
    } finally {
      setSending(false);
    }
  };
  return (
    <Notice title={tr('Возможное совпадение')} tone="warning">
      <P>{tr('Похожая заявка {code} · {date}', { code: match.code, date: fmtDate(match.missing_date) })} · {tr(STATUS[match.status])}</P>
      <Button title={tr('Открыть предыдущую заявку')} variant="outline"
        onPress={() => router.push({ pathname: '/case/[id]', params: { id: match.id } })} />
      {match.can_reopen ? (
        <>
          <P>{tr('Если это тот же человек и он снова пропал, попросите координатора возобновить поиск.')}</P>
          <Button title={tr('Запросить возобновление')} loading={sending} onPress={send} />
        </>
      ) : null}
    </Notice>
  );
}
