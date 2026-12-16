import { Redirect, useLocalSearchParams } from 'expo-router';
import { useCallback } from 'react';

import { CaseForm } from '@/components/case-form';
import { Empty, Loading, Screen } from '@/components/ui';
import { useAuth } from '@/lib/auth';
import { answersFromCase, fetchCase, type Case } from '@/lib/cases';
import { DraftProvider, emptyDraft, useDraft } from '@/lib/draft';
import { tr } from '@/lib/i18n';
import { resolvePhotos } from '@/lib/photos';
import { useLoader } from '@/lib/use-loader';

const CAN_COMPLETE = ['new', 'in_review', 'needs_info'];

/** Дополнение своей быстрой заявки до подробной анкеты. */
export default function CompleteScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { session } = useAuth();
  const signedIn = !!session;
  const load = useCallback(async () => {
    const detail = await fetchCase(id, signedIn);
    if (detail?.kind !== 'own') return null;
    await resolvePhotos(detail.data.photo_paths);
    return detail.data;
  }, [id, signedIn]);
  const { data: c, loading } = useLoader(load);

  if (!session) return <Redirect href={{ pathname: '/login', params: { next: `/complete/${id}` } }} />;
  if (loading) return <Screen><Loading /></Screen>;
  if (!c) return <Screen><Empty>{tr('Заявка не найдена или у вас нет к ней доступа')}</Empty></Screen>;
  if (c.kind !== 'quick' || !CAN_COMPLETE.includes(c.status)) {
    return <Screen><Empty>{tr('Эту заявку уже не нужно дополнять.')}</Empty></Screen>;
  }

  return (
    <DraftProvider storageKey={`izde-complete-${c.id}`} initial={() => draftFromQuick(c)}>
      <WhenDraftReady>
        <CaseForm userId={session.user.id} mode="complete" caseId={c.id} />
      </WhenDraftReady>
    </DraftProvider>
  );
}

function draftFromQuick(c: Case) {
  return {
    ...emptyDraft(),
    values: answersFromCase(c),
    photoPaths: c.photo_paths,
    policeConfirmed: true,
    rulesAccepted: true,
  };
}

/** Показываем форму, когда сохранённый черновик прочитан: иначе ввод мог бы потеряться. */
function WhenDraftReady({ children }: { children: React.ReactNode }) {
  const { ready } = useDraft();
  return ready ? children : <Screen><Loading /></Screen>;
}
