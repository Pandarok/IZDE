import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { TextField } from '@/components/fields';
import { useToast } from '@/components/toast';
import { Button, Card, H1, Notice, Screen, Sub } from '@/components/ui';
import { CLOSE_REASONS, closeCase, type CloseReason } from '@/lib/coord';
import { tr } from '@/lib/i18n';
import { errText } from '@/lib/supabase';
import { colors } from '@/theme';

/** Завершение поиска: причина и комментарий для истории (макет Polaris, раздел 05). */
export default function CloseScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const toast = useToast();
  const [reason, setReason] = useState<CloseReason | null>(null);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);

  const close = async () => {
    if (!reason) return;
    setBusy(true);
    try {
      await closeCase(id, reason, note);
      toast(tr('Поиск завершён'));
      router.back();
    } catch (e) {
      toast(errText(e));
      setBusy(false);
    }
  };

  return (
    <Screen>
      <H1>{tr('Завершить поиск')}</H1>
      <Sub>{tr('Укажите причину. Комментарий видят только координаторы.')}</Sub>
      <Card>
        <View accessibilityRole="radiogroup" accessibilityLabel={tr('Причина')}>
          {CLOSE_REASONS.map(([key, label]) => {
            const on = key === reason;
            return (
              <Pressable key={key} accessibilityRole="radio" aria-checked={on} onPress={() => setReason(key)} style={s.row}>
                <View style={[s.radio, on && s.radioOn]}>{on ? <View style={s.radioDot} /> : null}</View>
                <Text style={s.label}>{tr(label)}</Text>
              </Pressable>
            );
          })}
        </View>
      </Card>
      <TextField label={tr('Комментарий')} value={note} onChange={setNote} multiline maxLength={1000} testID="close-note" />
      <Notice icon="info" title={tr('Ориентировка будет снята с публикации')}>
        {tr('Она исчезнет из общего каталога. Заявитель увидит статус «Поиск завершён».')}
      </Notice>
      <Button title={tr('Завершить поиск')} loading={busy} disabled={!reason} onPress={close} style={{ marginTop: 12 }} />
    </Screen>
  );
}

const s = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10 },
  radio: { width: 22, height: 22, borderRadius: 11, borderWidth: 2, borderColor: colors.silver, alignItems: 'center', justifyContent: 'center' },
  radioOn: { borderColor: colors.burgundy },
  radioDot: { width: 10, height: 10, borderRadius: 5, backgroundColor: colors.burgundy },
  label: { flex: 1, fontSize: 15, color: colors.ink },
});
