// Веб-сборка: нативного выбора даты нет, вводим текстом в формате ГГГГ-ММ-ДД и ЧЧ:ММ.

import { TextField } from '@/components/field-base';
import { tr } from '@/lib/i18n';

type Props = { label: string; mode: 'date' | 'time'; value: string; onChange: (v: string) => void; error?: string };

export function DateField({ label, mode, value, onChange, error }: Props) {
  return (
    <TextField
      testID={'f-' + (mode === 'date' ? 'missing_date' : 'missing_time')}
      label={label}
      value={mode === 'time' ? value.slice(0, 5) : value}
      onChange={onChange}
      placeholder={mode === 'date' ? tr('ГГГГ-ММ-ДД') : tr('ЧЧ:ММ')}
      error={error}
      required
    />
  );
}
