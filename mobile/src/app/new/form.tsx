import { Redirect } from 'expo-router';

import { CaseForm } from '@/components/case-form';
import { useAuth } from '@/lib/auth';
import { useDraft } from '@/lib/draft';

/** Подробная анкета из 7 шагов для новой заявки. */
export default function FormScreen() {
  const { session } = useAuth();
  const { draft } = useDraft();

  if (!session) return <Redirect href={{ pathname: '/login', params: { next: '/new/form' } }} />;
  if (!draft.policeConfirmed || !draft.rulesAccepted) return <Redirect href="/new/rules" />;
  return <CaseForm userId={session.user.id} mode="new" />;
}
