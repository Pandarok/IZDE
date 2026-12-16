// Поля формы: выбор из вариантов, галочки и поле анкеты по описанию.

import { Pressable, Text, View, type KeyboardTypeOptions } from 'react-native';

import { DateField } from '@/components/date-field';
import { ErrorText, Label, TextField, fieldStyles } from '@/components/field-base';
import { tr } from '@/lib/i18n';
import { formatPhone } from '@/lib/phone';
import { Icon } from '@/components/icon';
import type { FieldDef } from '@/lib/cases';
import { colors } from '@/theme';

export { ErrorText, Label, TextField, fieldStyles };

/** Выбор одного варианта кнопками-«таблетками» — удобнее выпадающего списка на телефоне. */
export function ChoiceField({ label, options, value, onChange, error, required }: {
  label: string; options: string[]; value: string; onChange: (v: string) => void; error?: string; required?: boolean;
}) {
  return (
    <View>
      <Label text={label} required={required} error={error} />
      <View style={fieldStyles.chips} accessibilityRole="radiogroup" accessibilityLabel={label}>
        {options.map(o => {
          const on = o === value;
          return (
            <Pressable
              key={o}
              accessibilityRole="radio"
              aria-checked={on}
              onPress={() => onChange(o)}
              style={[fieldStyles.chip, on && fieldStyles.chipOn]}>
              <Text style={[fieldStyles.chipText, on && { color: colors.white }]}>{tr(o)}</Text>
            </Pressable>
          );
        })}
      </View>
      <ErrorText text={error} />
    </View>
  );
}

export function CheckRow({ label, checked, onChange }: { label: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <Pressable
      accessibilityRole="checkbox"
      aria-checked={checked}
      accessibilityLabel={label}
      onPress={() => onChange(!checked)}
      style={fieldStyles.checkRow}>
      <View style={[fieldStyles.box, checked && fieldStyles.boxOn]}>{checked ? <Icon name="check" size={16} color={colors.white} /> : null}</View>
      <Text style={fieldStyles.checkLabel}>{label}</Text>
    </Pressable>
  );
}

/** Поле анкеты по его описанию из STEPS. */
export function FormField({ def, value, onChange, error }: { def: FieldDef; value: string; onChange: (v: string) => void; error?: string }) {
  // Подписи и варианты переводятся при показе; в базу уходит русское значение варианта.
  const label = tr(def.label);
  if (def.kind === 'choice') return <ChoiceField label={label} options={def.options ?? []} value={value} onChange={onChange} error={error} required={!def.optional} />;
  if (def.kind === 'date' || def.kind === 'time') {
    return <DateField label={label} mode={def.kind} value={value} onChange={onChange} error={error} required={!def.optional} testID={'f-' + def.key} />;
  }
  const keyboard: KeyboardTypeOptions | undefined = def.kind === 'tel' ? 'phone-pad' : def.kind === 'number' ? 'number-pad' : undefined;
  return (
    <TextField
      testID={'f-' + def.key}
      label={label}
      value={value}
      onChange={def.kind === 'tel' ? v => onChange(formatPhone(v)) : onChange}
      placeholder={def.kind === 'tel' ? '+996 000 000 000' : def.hint ? tr(def.hint) : undefined}
      maxLength={def.kind === 'tel' ? 16 : /name$/.test(def.key) ? 150 : def.kind === 'textarea' ? 1000 : 200}
      multiline={def.kind === 'textarea'}
      keyboardType={keyboard}
      autoComplete={def.kind === 'tel' ? 'tel' : 'off'}
      error={error}
      required={!def.optional}
    />
  );
}
