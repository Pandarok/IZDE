import { router } from 'expo-router';
import { Linking, View } from 'react-native';

import { CheckRow } from '@/components/fields';
import { Icon } from '@/components/icon';
import { Button, Card, H1, H2, LinkButton, Notice, P, Screen } from '@/components/ui';
import { config } from '@/config';
import { useAuth } from '@/lib/auth';
import { useDraft } from '@/lib/draft';

export default function RulesScreen() {
  const { session } = useAuth();
  const { draft, update, reset } = useDraft();
  const started = draft.step > 0 || Object.keys(draft.values).length > 0 || draft.photoPaths.length > 0;
  const ready = draft.policeConfirmed && draft.rulesAccepted;

  const next = () => {
    if (session) router.push('/new/form');
    else router.push({ pathname: '/login', params: { next: '/new/form' } });
  };

  return (
    <Screen>
      {started ? (
        <Notice title="У вас есть незаполненная заявка">
          <LinkButton title="Продолжить заполнение" onPress={next} />
          <LinkButton title="Начать заново" onPress={reset} />
        </Notice>
      ) : null}
      <H1>Перед подачей заявки</H1>
      <Notice title="Обязательное условие" tone="warning" icon="shield">
        Заявление о розыске должно быть зарегистрировано в милиции. Без номера ЕРПП и данных следователя обращение не принимается.
      </Notice>
      <H2>Подготовьте</H2>
      <Card>
        {['Номер регистрации ЕРПП', 'Ф.И.О. и телефон следователя', '2–3 фотографии'].map(t => (
          <View key={t} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 5 }}>
            <Icon name="check" />
            <P>{t}</P>
          </View>
        ))}
      </Card>
      <H2>Правила SOB.KG</H2>
      <Card>
        <P>Право на публикацию ориентировки остаётся за организацией.</P>
        <P>Запрещено обещать вознаграждение, вносить изменения в ориентировку, накладывать её на сторонние тексты или видео и публиковать без согласования.</P>
        <P>При нарушении условий организация может остановить поиск. После завершения поиска ориентировка снимается с публикации в IZDE.</P>
      </Card>
      {config.privacyUrl ? (
        <LinkButton title="Как обрабатываются персональные данные" onPress={() => Linking.openURL(config.privacyUrl)} />
      ) : null}
      <CheckRow label="Заявление зарегистрировано в милиции" checked={draft.policeConfirmed} onChange={v => update({ policeConfirmed: v })} />
      <CheckRow label="Я ознакомился(ась) с правилами" checked={draft.rulesAccepted} onChange={v => update({ rulesAccepted: v })} />
      <Button title="Продолжить" disabled={!ready} onPress={next} style={{ marginTop: 12 }} />
    </Screen>
  );
}
