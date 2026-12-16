// Веб-сборка: нативного выбора даты нет, вводим текстом в формате ГГГГ-ММ-ДД и ЧЧ:ММ.

import { TextField } from '@/components/field-base';
import { tr } from '@/lib/i18n';

type Props = {
  label: string;
  mode: 'date' | 'time';
  value: string;
  onChange: (v: string) => void;
  error?: string;
  required?: boolean;
  testID?: string;
};

export function DateField({ label, mode, value, onChange, error, required = true, testID }: Props) {
  return (
    <TextField
      testID={testID}
      label={label}
      value={mode === 'time' ? value.slice(0, 5) : value}
      onChange={onChange}
      placeholder={mode === 'date' ? tr('ГГГГ-ММ-ДД') : tr('ЧЧ:ММ')}
      error={error}
      required={required}
    />
  );
}
