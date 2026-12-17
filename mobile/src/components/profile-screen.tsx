import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { TextField } from '@/components/fields';
import { Icon } from '@/components/icon';
import { useToast } from '@/components/toast';
import { Badge, Button, Card, H1, H2, Muted, Screen, Sub, Summary } from '@/components/ui';
import { config } from '@/config';
import { useAuth, type Profile } from '@/lib/auth';
import { tr } from '@/lib/i18n';
import { formatPhone, isPhone } from '@/lib/phone';
import { errText, q, supabase } from '@/lib/supabase';
import { colors } from '@/theme';

export default function ProfileScreen() {
  const { session, profile, account } = useAuth();

  if (!session || !account) {
    return (
      <Screen brandHeader>
        <H1>{tr('Профиль')}</H1>
        <Sub>{tr('Профиль нужен только координаторам. Заявку можно подать без регистрации.')}</Sub>
        <Button title={tr('Вход для координаторов')} variant="dark" onPress={() => router.push('/login')} />
      </Screen>
    );
  }
  // key: после сохранения профиль перечитывается, и экран снова открывается в режиме просмотра.
  return <ProfileView key={`${profile?.id}:${profile?.full_name}:${profile?.phone}`} userId={session.user.id} email={session.user.email ?? ''} profile={profile} />;
}

function ProfileView({ userId, email, profile }: { userId: string; email: string; profile: Profile | null }) {
  const { signOut, reloadProfile } = useAuth();
  const toast = useToast();
  // Баг-репорт Д-02, Д-04: сначала просмотр; «Редактировать» открывает поля.
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(profile?.full_name ?? '');
  const [phone, setPhone] = useState(profile?.phone ?? '');
  const [phoneError, setPhoneError] = useState('');
  const [saving, setSaving] = useState(false);
  const coordinator = profile?.role === 'coordinator';

  const save = async () => {
    // П-02: только полный номер +996 и 9 цифр (или пустое поле).
    if (phone.trim() && !isPhone(phone)) return setPhoneError(tr('Введите 9 цифр после +996'));
    setSaving(true);
    try {
      await q(supabase.from('profiles').update({ full_name: name.trim() || null, phone: phone.trim() || null }).eq('id', userId));
      toast(tr('Профиль сохранён'));
      await reloadProfile(); // экран пересоздаётся в режиме просмотра
    } catch (e) {
      toast(errText(e));
      setSaving(false);
    }
  };
  const cancel = () => {
    setName(profile?.full_name ?? '');
    setPhone(profile?.phone ?? '');
    setPhoneError('');
    setEditing(false);
  };

  return (
    <Screen brandHeader>
      <H1>{tr('Профиль')}</H1>
      <Card style={s.head}>
        <View style={s.avatar}>
          <Icon name="user" size={30} color={colors.navy} />
        </View>
        <View style={{ flex: 1, gap: 3, minWidth: 0 }}>
          <Text style={s.name}>{profile?.full_name || (coordinator ? tr('Координатор') : tr('Без имени'))}</Text>
          <Muted>{profile?.phone || email}</Muted>
          <Badge label={coordinator ? tr('Координатор · рабочий доступ') : tr('Пользователь')} status={coordinator ? undefined : 'closed'} />
        </View>
      </Card>

      {coordinator ? (
        <View style={s.hint}>
          <Icon name="lock" size={18} color={colors.steel} />
          <Text style={s.hintText}>{tr('Координатор · рабочий доступ. Заявки — во «Входящих», опубликованные ориентировки и сообщения очевидцев — в «Поисках». Картинку ориентировки по шаблону делает сайт координатора.')}</Text>
        </View>
      ) : null}

      <H2>{tr('Личные данные')}</H2>
      {editing ? (
        <Card>
          <TextField label={tr('Имя и фамилия')} value={name} onChange={setName} placeholder={tr('Фамилия Имя')} autoComplete="name" maxLength={100} testID="p-name" />
          <TextField
            label={tr('Телефон')}
            value={phone}
            onChange={v => {
              setPhone(formatPhone(v));
              setPhoneError('');
            }}
            placeholder="+996 000 000 000"
            keyboardType="phone-pad"
            autoComplete="tel"
            maxLength={16}
            error={phoneError}
            testID="p-phone"
          />
          <View style={s.row}>
            <Button title={tr('Отмена')} variant="outline" onPress={cancel} style={{ flex: 1 }} />
            <Button title={tr('Сохранить')} variant="dark" loading={saving} onPress={save} style={{ flex: 1 }} />
          </View>
        </Card>
      ) : (
        <Card>
          <Summary
            rows={[
              [tr('Имя и фамилия'), profile?.full_name ?? ''],
              [tr('Телефон'), profile?.phone ?? ''],
              ['E-mail', email],
            ]}
          />
          <Button title={tr('Редактировать')} icon="edit" variant="outline" onPress={() => setEditing(true)} style={{ marginTop: 8 }} />
        </Card>
      )}

      <Button title={tr('Выйти из аккаунта')} icon="logout" variant="outline" onPress={signOut} style={{ marginTop: 12 }} />
      {config.demoMode ? (
        <Muted style={{ marginTop: 18 }}>{tr('Это учебный прототип. Не вводите настоящие сведения о людях, номера телефонов или фотографии.')}</Muted>
      ) : null}
    </Screen>
  );
}

const s = StyleSheet.create({
  head: { flexDirection: 'row', gap: 14, alignItems: 'center', marginTop: 16 },
  avatar: { width: 62, height: 62, borderRadius: 31, backgroundColor: colors.grayBg, alignItems: 'center', justifyContent: 'center' },
  name: { fontSize: 20, fontWeight: '800', color: colors.ink },
  hint: { flexDirection: 'row', gap: 8, alignItems: 'flex-start', backgroundColor: colors.demoBg, borderRadius: 10, padding: 12 },
  hintText: { flex: 1, color: colors.steel, fontSize: 13, lineHeight: 18 },
  row: { flexDirection: 'row', gap: 10, marginTop: 16 },
});
