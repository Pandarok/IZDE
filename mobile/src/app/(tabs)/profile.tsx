import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { AIStatistics } from '@/components/ai-statistics';
import { TextField } from '@/components/fields';
import { useToast } from '@/components/toast';
import { Badge, Button, H1, Muted, Notice, Screen, Sub } from '@/components/ui';
import { config } from '@/config';
import { useAuth, type Profile } from '@/lib/auth';
import { errText, q, supabase } from '@/lib/supabase';
import { colors } from '@/theme';
import { tr } from '@/lib/i18n';

export default function ProfileScreen() {
  const { session, profile } = useAuth();

  if (!session) {
    return (
      <Screen brandHeader>
        <H1>{tr('Профиль')}</H1>
        <Sub>{tr('Войдите, чтобы подавать заявки и следить за их статусом.')}</Sub>
        <Button title={tr('Войти или зарегистрироваться')} onPress={() => router.push('/login')} />
      </Screen>
    );
  }
  // key: форма заново заполняется, когда профиль загрузился или обновился.
  return <ProfileForm key={`${profile?.id}:${profile?.full_name}:${profile?.phone}`} userId={session.user.id} email={session.user.email ?? ''} profile={profile} />;
}

function ProfileForm({ userId, email, profile }: { userId: string; email: string; profile: Profile | null }) {
  const { signOut, reloadProfile } = useAuth();
  const toast = useToast();
  const [name, setName] = useState(profile?.full_name ?? '');
  const [phone, setPhone] = useState(profile?.phone ?? '');
  const [saving, setSaving] = useState(false);

  const save = async () => {
    setSaving(true);
    try {
      await q(supabase.from('profiles').update({ full_name: name.trim() || null, phone: phone.trim() || null }).eq('id', userId));
      await reloadProfile();
      toast(tr('Профиль сохранён'));
    } catch (e) {
      toast(errText(e));
    }
    setSaving(false);
  };

  const coordinator = profile?.role === 'coordinator';
  return (
    <Screen brandHeader>
      <View style={s.box}>
        <H1>{tr('Профиль')}</H1>
        <Text style={s.email}>{email}</Text>
        <Badge label={coordinator ? tr('Координатор') : tr('Заявитель')} status={coordinator ? 'published' : 'in_review'} />
      </View>
      {coordinator ? (
        <Notice title={tr('Панель координатора')}>{tr('Проверка заявок и публикация ориентировок пока доступны в веб-версии IZDE.')}</Notice>
      ) : null}
      {coordinator ? <AIStatistics /> : null}
      <TextField label={tr('Ваше имя')} value={name} onChange={setName} placeholder={tr('Фамилия Имя')} autoComplete="name" />
      <TextField label={tr('Телефон')} value={phone} onChange={setPhone} placeholder="+996 555 000 000" keyboardType="phone-pad" autoComplete="tel" />
      <Button title={tr('Сохранить')} variant="outline" loading={saving} onPress={save} style={{ marginTop: 18 }} />
      <View style={s.divider} />
      <Button title={tr('Выйти')} icon="logout" variant="outline" onPress={signOut} />
      {config.demoMode ? (
        <Muted style={{ marginTop: 18 }}>{tr('Это учебный прототип. Не вводите настоящие сведения о людях, номера телефонов или фотографии.')}</Muted>
      ) : null}
    </Screen>
  );
}

const s = StyleSheet.create({
  box: { alignItems: 'center', gap: 8, paddingVertical: 12 },
  email: { color: colors.muted, fontSize: 15 },
  divider: { height: 1, backgroundColor: colors.line, marginVertical: 18 },
});
