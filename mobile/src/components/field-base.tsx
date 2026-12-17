// Базовые части полей формы: подпись, ошибка, текстовое поле, стили.

import { StyleSheet, Text, TextInput, View, type KeyboardTypeOptions } from 'react-native';

import { colors, radius } from '@/theme';

export function Label({ text, required, error }: { text: string; required?: boolean; error?: string }) {
  return (
    <Text style={[fieldStyles.label, error ? { color: colors.red } : null]}>
      {text}
      {required ? ' *' : ''}
    </Text>
  );
}

export function ErrorText({ text }: { text?: string }) {
  return text ? <Text style={fieldStyles.error}>{text}</Text> : null;
}

type TextFieldProps = {
  label: string;
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  multiline?: boolean;
  keyboardType?: KeyboardTypeOptions;
  secure?: boolean;
  autoComplete?: 'email' | 'password' | 'new-password' | 'tel' | 'name' | 'off';
  error?: string;
  required?: boolean;
  testID?: string;
  /** Ограничение длины (А-01): имена 150, строки 200, длинный текст 1000. */
  maxLength?: number;
  editable?: boolean;
};

export function TextField(p: TextFieldProps) {
  return (
    <View>
      <Label text={p.label} required={p.required} error={p.error} />
      <TextInput
        testID={p.testID}
        accessibilityLabel={p.label}
        value={p.value}
        onChangeText={p.onChange}
        placeholder={p.placeholder}
        placeholderTextColor="#9aa3aa"
        multiline={p.multiline}
        keyboardType={p.keyboardType}
        secureTextEntry={p.secure}
        maxLength={p.maxLength}
        editable={p.editable}
        autoComplete={p.autoComplete}
        autoCapitalize={p.keyboardType === 'email-address' || p.secure ? 'none' : 'sentences'}
        style={[fieldStyles.input, p.multiline && fieldStyles.textarea, p.editable === false && fieldStyles.readonly, p.error ? { borderColor: colors.red } : null]}
      />
      <ErrorText text={p.error} />
    </View>
  );
}

export const fieldStyles = StyleSheet.create({
  label: { fontWeight: '700', fontSize: 14, color: colors.ink, marginTop: 14, marginBottom: 7 },
  input: {
    borderWidth: 1,
    borderColor: colors.inputBorder,
    borderRadius: 10,
    minHeight: 50,
    paddingHorizontal: 12,
    paddingVertical: 12,
    fontSize: 16,
    color: colors.ink,
    backgroundColor: colors.white,
  },
  textarea: { minHeight: 90, textAlignVertical: 'top' },
  readonly: { backgroundColor: colors.arctic, color: colors.muted },
  error: { color: colors.red, fontSize: 13, fontWeight: '600', marginTop: 5 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { borderWidth: 1, borderColor: colors.inputBorder, backgroundColor: colors.white, borderRadius: 20, paddingVertical: 9, paddingHorizontal: 14 },
  chipOn: { backgroundColor: colors.ink, borderColor: colors.ink },
  chipText: { fontSize: 14, color: colors.ink, fontWeight: '600' },
  checkRow: { flexDirection: 'row', gap: 12, alignItems: 'flex-start', paddingVertical: 10 },
  box: { width: 24, height: 24, borderRadius: 7, borderWidth: 2, borderColor: colors.accentDark, alignItems: 'center', justifyContent: 'center', marginTop: 1 },
  boxOn: { backgroundColor: colors.accentDark },
  checkLabel: { flex: 1, fontSize: 15, lineHeight: 21, color: colors.ink },
  option: { flexDirection: 'row', alignItems: 'center', gap: 12, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.white, borderRadius: 14, paddingVertical: 14, paddingHorizontal: 14 },
  optionOn: { borderColor: colors.burgundy, backgroundColor: '#FCF5F6' },
  optionText: { fontSize: 16, fontWeight: '600', color: colors.ink },
  optionHint: { fontSize: 13, color: colors.muted, marginTop: 2 },
  radio: { width: 22, height: 22, borderRadius: 11, borderWidth: 2, borderColor: colors.silver, alignItems: 'center', justifyContent: 'center' },
  radioOn: { borderColor: colors.burgundy },
  radioDot: { width: 10, height: 10, borderRadius: 5, backgroundColor: colors.burgundy },
  picker: { borderWidth: 1, borderColor: colors.inputBorder, borderRadius: radius.md, minHeight: 52, paddingHorizontal: 12, justifyContent: 'center', backgroundColor: colors.white },
  pickerText: { fontSize: 16, color: colors.ink },
});
