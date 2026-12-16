import { router, useLocalSearchParams } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';

import { Button, Muted, Screen } from '@/components/ui';
import { colors } from '@/theme';
import { tr } from '@/lib/i18n';

export default function SuccessScreen() {
  const { id, code } = useLocalSearchParams<{ id: string; code: string }>();
  return (
    <Screen brandHeader>
      <View style={s.box}>
        <Text style={s.check}>✓</Text>
        <Text style={s.title}>{tr('Заявка отправлена')}</Text>
        <Muted style={{ textAlign: 'center' }}>
          {tr('Номер {code}. Координатор проверит данные и подготовит ориентировку. Статус можно отслеживать в разделе «Заявки».', { code: String(code) })}
        </Muted>
      </View>
      <Button title={tr('Посмотреть статус')} onPress={() => router.replace({ pathname: '/case/[id]', params: { id } })} />
      <Button title={tr('На главную')} variant="outline" onPress={() => (router.canDismiss() ? router.dismissAll() : router.replace('/'))} style={{ marginTop: 10 }} />
    </Screen>
  );
}

const s = StyleSheet.create({
  box: { alignItems: 'center', gap: 12, paddingVertical: 30 },
  check: { fontSize: 52, color: colors.green },
  title: { fontSize: 28, fontWeight: '800', color: colors.ink },
});
