import { router, useLocalSearchParams } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';

import { CaseMatch } from '@/components/case-match';
import { Button, Muted, Screen } from '@/components/ui';
import { colors } from '@/theme';
import { tr } from '@/lib/i18n';

export default function SuccessScreen() {
  const { id, code, quick } = useLocalSearchParams<{ id: string; code: string; quick?: string }>();
  return (
    <Screen brandHeader>
      <View style={s.box}>
        <Text style={s.check}>✓</Text>
        <Text style={s.title}>{tr('Заявка отправлена')}</Text>
        <Muted style={{ textAlign: 'center' }}>
          {quick
            ? tr('Номер {code}. Координатор увидит заявку и свяжется с вами. Чтобы опубликовать ориентировку, дополните подробную анкету.', { code: String(code) })
            : tr('Номер {code}. Координатор проверит данные и подготовит ориентировку. Статус можно отслеживать в разделе «Заявки».', { code: String(code) })}
        </Muted>
      </View>
      {id ? <CaseMatch key={id} id={id} autoAssess /> : null}
      {quick ? (
        <Button title={tr('Дополнить анкету сейчас')} onPress={() => router.replace({ pathname: '/complete/[id]', params: { id } })} style={{ marginBottom: 10 }} />
      ) : null}
      <Button
        title={tr('Посмотреть статус')}
        variant={quick ? 'outline' : 'primary'}
        onPress={() => router.replace({ pathname: '/case/[id]', params: { id } })}
      />
      <Button title={tr('На главную')} variant="outline" onPress={() => (router.canDismiss() ? router.dismissAll() : router.replace('/'))} style={{ marginTop: 10 }} />
    </Screen>
  );
}

const s = StyleSheet.create({
  box: { alignItems: 'center', gap: 12, paddingVertical: 30 },
  check: { fontSize: 52, color: colors.green },
  title: { fontSize: 28, fontWeight: '800', color: colors.ink },
});
