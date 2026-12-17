import { router, useLocalSearchParams, type Href } from 'expo-router';
import { useState } from 'react';
import { KeyboardAvoidingView, Platform, StyleSheet, Text, View } from 'react-native';

import { ErrorText, TextField } from '@/components/fields';
import { Icon } from '@/components/icon';
import { Logo } from '@/components/logo';
import { Button, LinkButton, Muted, Screen } from '@/components/ui';
import { useAuth } from '@/lib/auth';
import { tr } from '@/lib/i18n';
import { errText } from '@/lib/supabase';
import { colors } from '@/theme';

/** Вход для координаторов. Заявителям вход не нужен: заявка подаётся без регистрации. */
export default function LoginScreen() {
  const { next } = useLocalSearchParams<{ next?: string }>();
  const { signIn } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    setError('');
    if (!/^\S+@\S+\.\S+$/.test(email.trim())) return setError(tr('Введите e-mail.'));
    if (password.length < 6) return setError(tr('Пароль должен быть не короче 6 символов.'));
    setBusy(true);
    try {
      await signIn(email, password);
      if (next) router.replace(next as Href);
      else router.replace('/');
    } catch (e) {
      setError(errText(e));
      setBusy(false);
    }
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <Screen>
        <View style={s.box}>
          <Logo size={38} />
          <Text style={s.title}>{tr('Вход для координаторов')}</Text>
          <Muted>{tr('Войдите в выданный вам рабочий аккаунт.')}</Muted>
        </View>
        <TextField testID="email" label="E-mail" value={email} onChange={setEmail} placeholder="name@example.com" keyboardType="email-address" autoComplete="email" maxLength={120} />
        <TextField testID="password" label={tr('Пароль')} value={password} onChange={setPassword} placeholder={tr('Введите пароль')} secure autoComplete="password" />
        <ErrorText text={error} />
        <Button title={tr('Войти')} variant="dark" loading={busy} onPress={submit} style={{ marginTop: 20 }} />
        <View style={s.hint}>
          <Icon name="info" size={18} color={colors.steel} />
          <Text style={s.hintText}>{tr('Пропал человек? Вход не нужен — подайте заявку без регистрации.')}</Text>
        </View>
        <LinkButton title={tr('Подать заявку')} onPress={() => router.replace('/new/rules')} style={{ alignSelf: 'center', marginTop: 6 }} />
      </Screen>
    </KeyboardAvoidingView>
  );
}

const s = StyleSheet.create({
  box: { gap: 10, paddingVertical: 12 },
  title: { fontSize: 27, fontWeight: '800', color: colors.ink, letterSpacing: -0.6, marginTop: 14 },
  hint: { flexDirection: 'row', gap: 8, alignItems: 'flex-start', backgroundColor: colors.demoBg, borderRadius: 10, padding: 12, marginTop: 16 },
  hintText: { flex: 1, color: colors.steel, fontSize: 13, lineHeight: 18 },
});
