import { router, useLocalSearchParams } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';

import { Icon } from '@/components/icon';
import { Button, Card, Muted, P, Screen } from '@/components/ui';
import { tr } from '@/lib/i18n';
import { colors } from '@/theme';

/** Заявка подана — на этом работа заявителя закончена (статусы он не отслеживает). */
export default function SuccessScreen() {
  const { code } = useLocalSearchParams<{ code: string }>();
  return (
    <Screen brandHeader>
      <View style={s.box}>
        <View style={s.check}>
          <Icon name="check" size={34} color={colors.navy} />
        </View>
        <Text style={s.title}>{tr('Заявка принята')}</Text>
        <Text style={s.code}>{tr('Номер заявки: {code}', { code: String(code ?? '') })}</Text>
        <Muted style={{ textAlign: 'center' }}>{tr('Сохраните номер. Координатор проверит заявку и свяжется с вами по указанному телефону.')}</Muted>
      </View>
      <Card>
        <P>{tr('Когда ориентировку опубликуют, её отправят вам и разместят на странице SOB.KG в Instagram.')}</P>
        <P>{tr('Если заявку не смогут принять (например, нет номера заявления), координатор сообщит причину.')}</P>
      </Card>
      <Button title={tr('На главную')} variant="dark" onPress={() => (router.canDismiss() ? router.dismissAll() : router.replace('/'))} style={{ marginTop: 12 }} />
    </Screen>
  );
}

const s = StyleSheet.create({
  box: { alignItems: 'center', gap: 10, paddingVertical: 30 },
  check: { width: 76, height: 76, borderRadius: 38, backgroundColor: colors.grayBg, alignItems: 'center', justifyContent: 'center', marginBottom: 8 },
  title: { fontSize: 26, fontWeight: '800', color: colors.ink },
  code: { fontSize: 15, fontWeight: '700', color: colors.ink },
});
