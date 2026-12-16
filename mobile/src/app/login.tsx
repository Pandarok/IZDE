import { router, useLocalSearchParams, type Href } from 'expo-router';
import { useState } from 'react';
import { KeyboardAvoidingView, Platform, StyleSheet, Text, View } from 'react-native';

import { ErrorText, TextField } from '@/components/fields';
import { Button, LinkButton, Muted, Screen } from '@/components/ui';
import { useAuth } from '@/lib/auth';
import { errText } from '@/lib/supabase';
import { colors } from '@/theme';
import { tr } from '@/lib/i18n';

export default function LoginScreen() {
  const { next } = useLocalSearchParams<{ next?: string }>();
  const { signIn, signUp } = useAuth();
  const [mode, setMode] = useState<'signin' | 'signup'>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [checkMail, setCheckMail] = useState(false);
  const signup = mode === 'signup';

  const submit = async () => {
    setError('');
    if (!/^\S+@\S+\.\S+$/.test(email.trim())) return setError(tr('Введите e-mail.'));
    if (password.length < 6) return setError(tr('Пароль должен быть не короче 6 символов.'));
    setBusy(true);
    try {
      if (signup) {
        const signedIn = await signUp(email, password);
        if (!signedIn) {
          setCheckMail(true);
          setBusy(false);
          return;
        }
      } else {
        await signIn(email, password);
      }
      // Возвращаемся туда, откуда пришли (например, к форме заявки).
      if (next) router.replace(next as Href);
      else if (router.canGoBack()) router.back();
      else router.replace('/');
    } catch (e) {
      setError(errText(e));
      setBusy(false);
    }
  };

  if (checkMail) {
    return (
      <Screen>
        <View style={s.box}>
          <Text style={s.title}>{tr('Проверьте почту')}</Text>
          <Muted>{tr('Мы отправили письмо на {email}. Откройте ссылку из письма, затем войдите.', { email: email.trim() })}</Muted>
        </View>
        <Button title={tr('Войти')} onPress={() => { setCheckMail(false); setMode('signin'); }} />
      </Screen>
    );
  }

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <Screen>
        <View style={s.box}>
          <Text style={s.brand}>
            izde<Text style={{ color: colors.accent }}>.</Text>
          </Text>
          <Text style={s.title}>{signup ? tr('Регистрация') : tr('Вход')}</Text>
          <Muted style={{ textAlign: 'center' }}>
            {next ? tr('Чтобы подать заявку и следить за её статусом, войдите в аккаунт.') : tr('Войдите, чтобы подавать заявки и следить за их статусом.')}
          </Muted>
        </View>
        <TextField testID="email" label="E-mail" value={email} onChange={setEmail} keyboardType="email-address" autoComplete="email" />
        <TextField testID="password" label={tr('Пароль')} value={password} onChange={setPassword} secure autoComplete={signup ? 'new-password' : 'password'} />
        {signup ? <Muted style={{ marginTop: 6 }}>{tr('Не меньше 6 символов.')}</Muted> : null}
        <ErrorText text={error} />
        <Button title={signup ? tr('Зарегистрироваться') : tr('Войти')} loading={busy} onPress={submit} style={{ marginTop: 20 }} />
        <LinkButton
          title={signup ? tr('Уже есть аккаунт? Войти') : tr('Нет аккаунта? Зарегистрироваться')}
          onPress={() => { setMode(signup ? 'signin' : 'signup'); setError(''); }}
          style={{ marginTop: 14, alignSelf: 'center' }}
        />
      </Screen>
    </KeyboardAvoidingView>
  );
}

const s = StyleSheet.create({
  box: { alignItems: 'center', gap: 10, paddingVertical: 16 },
  brand: { fontSize: 57, fontWeight: '900', letterSpacing: -4, color: colors.ink },
  title: { fontSize: 28, fontWeight: '800', color: colors.ink, letterSpacing: -0.8 },
});
