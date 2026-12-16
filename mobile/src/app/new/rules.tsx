import { router } from 'expo-router';
import { Linking, View } from 'react-native';

import { CheckRow } from '@/components/fields';
import { Icon } from '@/components/icon';
import { Button, Card, H1, H2, LinkButton, Notice, P, Screen } from '@/components/ui';
import { config } from '@/config';
import { useAuth } from '@/lib/auth';
import { useDraft } from '@/lib/draft';
import { tr } from '@/lib/i18n';

export default function RulesScreen() {
  const { session } = useAuth();
  const { draft, update, reset } = useDraft();
  const started = draft.step > 0 || Object.keys(draft.values).length > 0 || draft.photoPaths.length > 0;
  const ready = draft.policeConfirmed && draft.rulesAccepted;

  const go = (path: '/new/form' | '/new/quick') => {
    if (session) router.push(path);
    else router.push({ pathname: '/login', params: { next: path } });
  };
  const next = () => go('/new/form');

  return (
    <Screen>
      {started ? (
        <Notice title={tr('У вас есть незаполненная подробная анкета')}>
          <LinkButton title={tr('Продолжить заполнение')} onPress={next} />
          <LinkButton title={tr('Начать заново')} onPress={reset} />
        </Notice>
      ) : null}
      <H1>{tr('Перед подачей заявки')}</H1>
      <Notice title={tr('Обязательное условие')} tone="warning" icon="shield">
        {tr('Заявление о розыске должно быть зарегистрировано в милиции. Без номера ЕРПП и данных следователя обращение не принимается.')}
      </Notice>
      <H2>{tr('Подготовьте')}</H2>
      <Card>
        {[tr('Номер регистрации ЕРПП'), tr('Ф.И.О. и телефон следователя'), tr('2–3 фотографии')].map(t => (
          <View key={t} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 5 }}>
            <Icon name="check" />
            <P>{t}</P>
          </View>
        ))}
      </Card>
      <H2>{tr('Правила SOB.KG')}</H2>
      <Card>
        <P>{tr('Право на публикацию ориентировки остаётся за организацией.')}</P>
        <P>{tr('Запрещено обещать вознаграждение, вносить изменения в ориентировку, накладывать её на сторонние тексты или видео и публиковать без согласования.')}</P>
        <P>{tr('При нарушении условий организация может остановить поиск. После завершения поиска ориентировка снимается с публикации в Polaris.')}</P>
      </Card>
      {config.privacyUrl ? (
        <LinkButton title={tr('Как обрабатываются персональные данные')} onPress={() => Linking.openURL(config.privacyUrl)} />
      ) : null}
      <CheckRow label={tr('Заявление зарегистрировано в милиции')} checked={draft.policeConfirmed} onChange={v => update({ policeConfirmed: v })} />
      <CheckRow label={tr('Я ознакомился(ась) с правилами')} checked={draft.rulesAccepted} onChange={v => update({ rulesAccepted: v })} />
      <H2>{tr('Как подать заявку')}</H2>
      <Card>
        <P>{tr('Быстрая заявка — 2 шага: кого ищем, где видели в последний раз и ваш телефон. Координатор сразу увидит её.')}</P>
        <P>{tr('Подробная анкета — 7 шагов. Без неё ориентировку не опубликуют, но её можно дополнить позже.')}</P>
      </Card>
      <Button title={tr('Быстрая заявка · 2 шага')} disabled={!ready} onPress={() => go('/new/quick')} style={{ marginTop: 12 }} />
      <Button title={tr('Подробная анкета · 7 шагов')} variant="outline" disabled={!ready} onPress={() => go('/new/form')} style={{ marginTop: 10 }} />
    </Screen>
  );
}
