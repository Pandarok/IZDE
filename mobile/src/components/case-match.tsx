import { router } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';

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

export function CaseMatch({ id, autoAssess = false }: { id: string; autoAssess?: boolean }) {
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
      <MatchAssessment key={match.id} caseId={id} targetId={match.id} autoAssess={autoAssess} />
      {match.can_reopen ? (
        <>
          <P>{tr('Если это тот же человек и он снова пропал, попросите координатора возобновить поиск.')}</P>
          <Button title={tr('Запросить возобновление')} loading={sending} onPress={send} />
        </>
      ) : null}
    </Notice>
  );
}

type Assessment = 'strong_match' | 'possible_match' | 'weak_match';

function MatchAssessment({ caseId, targetId, autoAssess }: { caseId: string; targetId: string; autoAssess: boolean }) {
  const [loading, setLoading] = useState(false);
  const [assessment, setAssessment] = useState<Assessment | null>(null);
  const [error, setError] = useState('');
  const started = useRef(false);
  const labels = {
    strong_match: tr('Признаки хорошо совпадают. Личность нужно подтвердить вручную.'),
    possible_match: tr('Совпадение возможно. Сверьте данные обеих заявок.'),
    weak_match: tr('Признаки совпадают слабо. Сверьте данные обеих заявок.'),
  };

  const analyze = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const { data, error } = await supabase.functions.invoke<{ assessment: Assessment }>('case-gemini', {
        body: { kind: 'duplicate', caseId, targetId },
      });
      if (error) {
        const status = error.context?.status;
        setError(status === 429
          ? tr('Достигнут лимит запросов к Gemini. Повторите позже.')
          : tr('Gemini сейчас недоступен. Данные и обычная проверка доступны.'));
      } else if (data?.assessment) {
        setAssessment(data.assessment);
      }
    } catch {
      setError(tr('Gemini сейчас недоступен. Данные и обычная проверка доступны.'));
    } finally {
      setLoading(false);
    }
  }, [caseId, targetId]);

  useEffect(() => {
    if (!autoAssess || started.current) return;
    started.current = true;
    void analyze();
  }, [analyze, autoAssess]);

  return assessment ? <P>Gemini · {labels[assessment]}</P> : (
    <>
      {error ? <P>{error}</P> : null}
      <Button title={tr('Оценить совпадение с Gemini')} variant="outline" loading={loading} onPress={analyze} />
    </>
  );
}
