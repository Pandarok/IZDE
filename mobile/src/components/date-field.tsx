// Дата и время на телефоне: системный выбор (Android — диалог, iOS — компактный пикер).

import DateTimePicker, { DateTimePickerAndroid } from '@react-native-community/datetimepicker';
import { Platform, Pressable, Text, View } from 'react-native';

import { ErrorText, Label, fieldStyles } from '@/components/field-base';
import { fmtDate, todayISO } from '@/lib/format';
import { tr } from '@/lib/i18n';

type Props = { label: string; mode: 'date' | 'time'; value: string; onChange: (v: string) => void; error?: string };

const pad = (n: number) => String(n).padStart(2, '0');

function toDate(mode: 'date' | 'time', value: string): Date {
  if (mode === 'date' && /^\d{4}-\d{2}-\d{2}/.test(value)) {
    const [y, m, d] = value.split('-').map(Number);
    return new Date(y, m - 1, d);
  }
  const now = new Date();
  if (mode === 'time' && /^\d{2}:\d{2}/.test(value)) {
    const [h, min] = value.split(':').map(Number);
    now.setHours(h, min, 0, 0);
  }
  return now;
}

function fromDate(mode: 'date' | 'time', d: Date): string {
  return mode === 'date' ? todayISO(d) : pad(d.getHours()) + ':' + pad(d.getMinutes());
}

export function DateField({ label, mode, value, onChange, error }: Props) {
  const current = toDate(mode, value);
  const handle = (_: unknown, d?: Date) => d && onChange(fromDate(mode, d));

  if (Platform.OS === 'ios') {
    return (
      <View>
        <Label text={label} required error={error} />
        <View style={{ alignItems: 'flex-start' }}>
          <DateTimePicker value={current} mode={mode} display="compact" maximumDate={mode === 'date' ? new Date() : undefined} locale="ru-RU" onChange={handle} />
        </View>
        <ErrorText text={error} />
      </View>
    );
  }

  const open = () =>
    DateTimePickerAndroid.open({ value: current, mode, is24Hour: true, maximumDate: mode === 'date' ? new Date() : undefined, onChange: handle });

  return (
    <View>
      <Label text={label} required error={error} />
      <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={open} style={[fieldStyles.picker, error ? { borderColor: '#a93d35' } : null]}>
        <Text style={[fieldStyles.pickerText, !value && { color: '#9aa3aa' }]}>
          {value ? (mode === 'date' ? fmtDate(value) : value.slice(0, 5)) : mode === 'date' ? tr('Выберите дату') : tr('Выберите время')}
        </Text>
      </Pressable>
      <ErrorText text={error} />
    </View>
  );
}
