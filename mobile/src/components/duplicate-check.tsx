import { useRef, useState } from 'react';

import { Button, Notice, P } from '@/components/ui';
import { config } from '@/config';
import { draftForAI, findDuplicates, type DuplicateMatch } from '@/lib/ai';
import { fmtDate } from '@/lib/format';
import { tr } from '@/lib/i18n';
import { STATUS } from '@/lib/cases';

type Result = { key: string; matches: DuplicateMatch[]; unavailable?: boolean };

/** One explicit check per set of form inputs. A failed AI call never blocks a report. */
export function useDuplicateCheck() {
  const [result, setResult] = useState<Result | null>(null);
  const [checking, setChecking] = useState(false);
  const busy = useRef(false);
  const fingerprint = (values: Record<string, string>, quick: boolean) => JSON.stringify(draftForAI(values, quick));

  const check = async (values: Record<string, string>, quick: boolean) => {
    const key = fingerprint(values, quick);
    if (busy.current) return false;
    if (result?.key === key) return true;
    if (!config.aiApiUrl) {
      setResult({ key, matches: [], unavailable: true });
      return false;
    }
    busy.current = true;
    setChecking(true);
    try {
      const matches = await findDuplicates(values, quick);
      setResult({ key, matches });
      return false;
    } catch {
      setResult({ key, matches: [], unavailable: true });
      return false;
    } finally {
      busy.current = false;
      setChecking(false);
    }
  };

  const forDraft = (values: Record<string, string>, quick: boolean) =>
    result?.key === fingerprint(values, quick) ? result : null;

  return { check, checking, forDraft };
}

export function DuplicateNotice({ result, onReuse }: { result: Result | null; onReuse: (id: string) => void }) {
  if (!result) return null;
  if (result.unavailable) return (
    <Notice title={tr('AI-проверка недоступна')}>
      <P>{tr('Можно продолжить без AI-проверки. Координатор проверит заявку.')}</P>
    </Notice>
  );
  if (!result.matches.length) return <Notice title={tr('Похожие заявки не найдены')}>{tr('Можно продолжить заполнение.')}</Notice>;
  return (
    <Notice title={tr('Возможное совпадение')} tone="warning">
      <P>{tr('Если это тот же случай исчезновения, используйте существующую заявку. Создайте новую только при другом случае или человеке.')}</P>
      {result.matches.map(match => (
        <Notice key={match.id} title={match.full_name}>
          <P>{match.code} · {match.birth_year} · {fmtDate(match.missing_date)} · {tr(STATUS[match.status])}</P>
          <P>{tr('Оценка сходства: {score}%', { score: Math.round(match.score * 100) })}. {tr('Личность нужно подтвердить вручную.')}</P>
          {match.own ? <P>{tr('В своей заявке можно дополнить анкету или отправить запрос на уточнение.')}</P> : null}
          <Button title={tr('Использовать существующую заявку')} variant="outline" onPress={() => onReuse(match.id)} />
        </Notice>
      ))}
    </Notice>
  );
}
