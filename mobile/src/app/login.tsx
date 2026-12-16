import { router, useLocalSearchParams, type Href } from 'expo-router';
import { useState } from 'react';
import { KeyboardAvoidingView, Platform, StyleSheet, Text, View } from 'react-native';

import { CheckRow, ErrorText, TextField } from '@/components/fields';
import { Icon } from '@/components/icon';
import { Logo } from '@/components/logo';
import { Button, LinkButton, Muted, Screen } from '@/components/ui';
import { useAuth } from '@/lib/auth';
import { tr } from '@/lib/i18n';
import { formatPhone, isPhone } from '@/lib/phone';
import { errText } from '@/lib/supabase';
import { colors } from '@/theme';

export default function LoginScreen() {
  const { next } = useLocalSearchParams<{ next?: string }>();
  const { signIn, signUp } = useAuth();
  const [mode, setMode] = useState<'signin' | 'signup'>('signin');
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [agree, setAgree] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [checkMail, setCheckMail] = useState(false);
  const signup = mode === 'signup';

  const submit = async () => {
    setError('');
    if (signup && !name.trim()) return setError(tr('Введите имя и фамилию.'));
    if (signup && !isPhone(phone)) return setError(tr('Введите 9 цифр после +996'));
    if (!/^\S+@\S+\.\S+$/.test(email.trim())) return setError(tr('Введите e-mail.'));
    if (password.length < 6) return setError(tr('Пароль должен быть не короче 6 символов.'));
    if (signup && !agree) return setError(tr('Нужно согласие с условиями использования и обработкой данных.'));
    setBusy(true);
    try {
      if (signup) {
        const signedIn = await signUp(email, password, { fullName: name, phone });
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
        <Button title={tr('Войти')} variant="dark" onPress={() => { setCheckMail(false); setMode('signin'); }} />
      </Screen>
    );
  }

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <Screen>
        <View style={s.box}>
          <Logo size={38} />
          <Text style={s.title}>{signup ? tr('Регистрация') : tr('С возвращением')}</Text>
          <Muted>{signup ? tr('Создайте аккаунт, чтобы подать заявку.') : tr('Войдите, чтобы отправлять заявки и следить за поисками.')}</Muted>
        </View>
        {signup ? (
          <>
            <TextField testID="name" label={tr('Имя и фамилия')} value={name} onChange={setName} placeholder={tr('Введите имя и фамилию')} autoComplete="name" maxLength={100} />
            <TextField
              testID="phone"
              label={tr('Номер телефона')}
              value={phone}
              onChange={v => setPhone(formatPhone(v))}
              placeholder="+996 000 000 000"
              keyboardType="phone-pad"
              autoComplete="tel"
              maxLength={16}
            />
          </>
        ) : null}
        <TextField testID="email" label="E-mail" value={email} onChange={setEmail} placeholder="name@example.com" keyboardType="email-address" autoComplete="email" maxLength={120} />
        <TextField
          testID="password"
          label={tr('Пароль')}
          value={password}
          onChange={setPassword}
          placeholder={signup ? tr('Не менее 6 символов') : tr('Введите пароль')}
          secure
          autoComplete={signup ? 'new-password' : 'password'}
        />
        {signup ? <CheckRow label={tr('Согласен(на) с условиями использования и обработкой данных')} checked={agree} onChange={setAgree} /> : null}
        <ErrorText text={error} />
        <Button title={signup ? tr('Зарегистрироваться') : tr('Войти')} variant={signup ? 'primary' : 'dark'} loading={busy} onPress={submit} style={{ marginTop: 20 }} />
        <LinkButton
          title={signup ? tr('Уже есть аккаунт? Войти') : tr('Нет аккаунта? Зарегистрироваться')}
          onPress={() => { setMode(signup ? 'signin' : 'signup'); setError(''); }}
          style={{ marginTop: 14, alignSelf: 'center' }}
        />
        {!signup ? (
          <View style={s.hint}>
            <Icon name="lock" size={18} color={colors.steel} />
            <Text style={s.hintText}>{tr('Координаторы входят в выданный им аккаунт.')}</Text>
          </View>
        ) : null}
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
