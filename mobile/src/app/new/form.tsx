import { Redirect } from 'expo-router';

import { CaseForm } from '@/components/case-form';
import { useAuth } from '@/lib/auth';
import { useDraft } from '@/lib/draft';

/** Анкета новой заявки. Вход (анонимный) делает экран «Перед подачей заявки». */
export default function FormScreen() {
  const { session } = useAuth();
  const { draft } = useDraft();

  if (!session || !draft.policeConfirmed || !draft.rulesAccepted) return <Redirect href="/new/rules" />;
  return <CaseForm userId={session.user.id} mode="new" />;
}
