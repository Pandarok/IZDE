import { router, useLocalSearchParams } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';

import { Icon } from '@/components/icon';
import { Button, LinkButton, Muted, Screen } from '@/components/ui';
import { tr } from '@/lib/i18n';
import { colors } from '@/theme';

export default function SuccessScreen() {
  const { id, code, quick } = useLocalSearchParams<{ id: string; code: string; quick?: string }>();
  return (
    <Screen brandHeader>
      <View style={s.box}>
        <View style={s.check}>
          <Icon name="check" size={34} color={colors.navy} />
        </View>
        <Text style={s.title}>{tr('Заявка отправлена')}</Text>
        <Text style={s.code}>{tr('Номер заявки: {code}', { code: String(code) })}</Text>
        <Muted style={{ textAlign: 'center' }}>
          {quick
            ? tr('Координатор увидит заявку и свяжется с вами. Чтобы опубликовать ориентировку, дополните подробную анкету.')
            : tr('Координатор проверит информацию. Мы сообщим вам, когда статус изменится.')}
        </Muted>
      </View>
      {quick ? (
        <Button title={tr('Дополнить анкету сейчас')} onPress={() => router.replace({ pathname: '/complete/[id]', params: { id } })} style={{ marginBottom: 10 }} />
      ) : null}
      <Button title={tr('Посмотреть статус')} variant="dark" onPress={() => router.replace({ pathname: '/case/[id]', params: { id } })} />
      <LinkButton title={tr('На главную')} onPress={() => (router.canDismiss() ? router.dismissAll() : router.replace('/'))} style={{ alignSelf: 'center', marginTop: 10 }} />
    </Screen>
  );
}

const s = StyleSheet.create({
  box: { alignItems: 'center', gap: 10, paddingVertical: 36 },
  check: { width: 76, height: 76, borderRadius: 38, backgroundColor: colors.grayBg, alignItems: 'center', justifyContent: 'center', marginBottom: 8 },
  title: { fontSize: 26, fontWeight: '800', color: colors.ink },
  code: { fontSize: 15, fontWeight: '700', color: colors.ink },
});
