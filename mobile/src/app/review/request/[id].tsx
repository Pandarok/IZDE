import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';

import { CheckRow, TextField } from '@/components/fields';
import { useToast } from '@/components/toast';
import { Button, Card, H1, Screen, Sub } from '@/components/ui';
import { INFO_ITEMS, requestInfo } from '@/lib/coord';
import { tr } from '@/lib/i18n';
import { errText } from '@/lib/supabase';

/** «Чего не хватает?» — запрос уточнения у заявителя (макет Polaris, раздел 05). */
export default function RequestInfoScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const toast = useToast();
  const [picked, setPicked] = useState<string[]>([]);
  const [comment, setComment] = useState('');
  const [busy, setBusy] = useState(false);
  const text = [...picked.map(i => '• ' + i), comment.trim()].filter(Boolean).join('\n');

  const send = async () => {
    setBusy(true);
    try {
      await requestInfo(id, text);
      toast(tr('Запрос сохранён'));
      router.back();
    } catch (e) {
      toast(errText(e));
      setBusy(false);
    }
  };

  return (
    <Screen>
      <H1>{tr('Чего не хватает?')}</H1>
      <Sub>{tr('Статус сменится на «Нужны данные». Свяжитесь с заявителем по телефону или WhatsApp — запрос сохранится в заявке для других координаторов.')}</Sub>
      <Card>
        {INFO_ITEMS.map(item => (
          <CheckRow
            key={item}
            label={tr(item)}
            checked={picked.includes(tr(item))}
            onChange={on => setPicked(on ? [...picked, tr(item)] : picked.filter(x => x !== tr(item)))}
          />
        ))}
      </Card>
      <TextField label={tr('Комментарий заявителю')} value={comment} onChange={setComment} multiline maxLength={1000} testID="info-comment" />
      <Button title={tr('Отправить запрос')} loading={busy} disabled={!text} onPress={send} style={{ marginTop: 16 }} />
    </Screen>
  );
}
