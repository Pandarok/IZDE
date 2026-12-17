import { useCallback } from 'react';
import { Redirect, router } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Icon } from '@/components/icon';
import { Badge, Button, CaseCard, H1, Loading, Muted, Screen, Sub } from '@/components/ui';
import { useAuth } from '@/lib/auth';
import { QUESTIONS, fetchMyCases } from '@/lib/cases';
import { useDraft } from '@/lib/draft';
import { tr } from '@/lib/i18n';
import { resolvePhotos } from '@/lib/photos';
import { useLoader } from '@/lib/use-loader';
import { colors } from '@/theme';

export default function MineScreen() {
  const { session, account } = useAuth();
  const { draft } = useDraft();
  const userId = session?.user.id ?? null;
  const load = useCallback(async () => {
    if (!userId) return [];
    const list = await fetchMyCases(userId);
    await resolvePhotos(list.map(c => c.photo_paths[0]));
    return list;
  }, [userId]);
  const { data, loading, refreshing, refresh } = useLoader(load);

  // Заявитель статусы не отслеживает (пожелание организации): экран только для прежних аккаунтов.
  if (!account) return <Redirect href="/" />;
  if (!session) {
    return (
      <Screen brandHeader>
        <H1>{tr('Мои заявки')}</H1>
        <Sub>{tr('Войдите, чтобы подавать заявки и следить за их статусом.')}</Sub>
        <Button title={tr('Войти')} variant="dark" onPress={() => router.push({ pathname: '/login', params: { next: '/mine' } })} />
      </Screen>
    );
  }

  // Незаконченная подробная анкета на этом телефоне — показываем её как черновик.
  const hasDraft = draft.step > 0 || Object.keys(draft.values).length > 0 || draft.photoPaths.length > 0;
  const empty = !loading && !data?.length && !hasDraft;

  return (
    <Screen brandHeader refreshing={refreshing} onRefresh={refresh}>
      <H1>{tr('Мои заявки')}</H1>
      <Sub>{tr('Следите за статусом ваших обращений.')}</Sub>

      {hasDraft ? (
        <Pressable
          accessibilityRole="button"
          onPress={() => router.push(draft.policeConfirmed && draft.rulesAccepted ? '/new/form' : '/new/rules')}
          style={({ pressed }) => [s.draft, pressed && { opacity: 0.8 }]}>
          <View style={s.draftIcon}>
            <Icon name="doc" color={colors.steel} />
          </View>
          <View style={{ flex: 1, gap: 4, minWidth: 0 }}>
            <Text style={s.draftTitle}>{draft.values.full_name?.trim() || tr('Новая заявка')}</Text>
            <Muted>{tr('Черновик · заполнено {n} из {total} вопросов', { n: Math.min(draft.step, QUESTIONS.length), total: QUESTIONS.length })}</Muted>
            <Badge label={tr('Черновик')} />
          </View>
          <Icon name="next" color={colors.muted} />
        </Pressable>
      ) : null}

      {loading ? <Loading /> : data?.map(c => <CaseCard key={c.id} c={c} />)}

      {empty ? (
        <View style={s.empty}>
          <View style={s.emptyIcon}>
            <Icon name="doc" size={30} color={colors.navy} />
          </View>
          <Text style={s.emptyTitle}>{tr('Пока нет заявок')}</Text>
          <Muted style={{ textAlign: 'center' }}>{tr('Когда вы подадите первую заявку, здесь появится её статус.')}</Muted>
          <Button title={tr('Подать первую заявку')} onPress={() => router.push('/new/rules')} style={{ alignSelf: 'stretch', marginTop: 16 }} />
        </View>
      ) : (
        <>
          <Button title={tr('Подать новую заявку')} onPress={() => router.push('/new/rules')} style={{ marginTop: 12 }} />
          <View style={s.hint}>
            <Icon name="lock" size={18} color={colors.steel} />
            <Text style={s.hintText}>{tr('Черновики доступны только вам. Опубликованные ориентировки видны всем. Потяните список вниз, чтобы обновить статусы.')}</Text>
          </View>
        </>
      )}
    </Screen>
  );
}

const s = StyleSheet.create({
  draft: { flexDirection: 'row', gap: 12, alignItems: 'center', backgroundColor: colors.white, borderWidth: 1, borderColor: colors.line, borderRadius: 14, padding: 12, marginVertical: 5 },
  draftIcon: { width: 68, height: 80, borderRadius: 10, backgroundColor: colors.grayBg, alignItems: 'center', justifyContent: 'center' },
  draftTitle: { fontSize: 16, fontWeight: '700', color: colors.ink },
  empty: { alignItems: 'center', paddingVertical: 36, gap: 8 },
  emptyIcon: { width: 72, height: 72, borderRadius: 36, backgroundColor: colors.grayBg, alignItems: 'center', justifyContent: 'center', marginBottom: 8 },
  emptyTitle: { fontSize: 20, fontWeight: '800', color: colors.ink },
  hint: { flexDirection: 'row', gap: 8, alignItems: 'flex-start', backgroundColor: colors.demoBg, borderRadius: 10, padding: 12, marginTop: 14 },
  hintText: { flex: 1, color: colors.steel, fontSize: 13, lineHeight: 18 },
});
