import { useCallback } from 'react';
import { router } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Icon, type IconName } from '@/components/icon';
import { Button, CaseCard, Empty, H1, H2, LinkButton, Loading, Notice, Screen, Sub } from '@/components/ui';
import { useAuth } from '@/lib/auth';
import { useDraft } from '@/lib/draft';
import { config } from '@/config';
import { fetchPublished } from '@/lib/cases';
import { resolvePhotos } from '@/lib/photos';
import { useLoader } from '@/lib/use-loader';
import { colors } from '@/theme';
import { tr } from '@/lib/i18n';

export default function HomeScreen() {
  const { account } = useAuth();
  const { draft } = useDraft();
  const started = draft.step > 0 || Object.keys(draft.values).length > 0 || draft.photoPaths.length > 0;
  const load = useCallback(async () => {
    const list = await fetchPublished();
    await resolvePhotos(list.map(c => c.photo_paths[0]));
    return list;
  }, []);
  const { data, loading, refreshing, refresh } = useLoader(load);

  return (
    <Screen brandHeader refreshing={refreshing} onRefresh={refresh}>
      <H1>{tr('Найти человека')}</H1>
      <Sub>{tr('Подайте заявку или помогите в текущих поисках.')}</Sub>

      <View style={s.hero}>
        <View style={s.heroTitleRow}>
          <Icon name="plus" color={colors.white} />
          <Text style={s.heroTitle}>{tr('Пропал человек?')}</Text>
        </View>
        <Text style={s.heroText}>{tr('Без регистрации: ответьте на вопросы по одному. Координатор проверит заявку и свяжется с вами.')}</Text>
        <Button title={tr('Подать заявку')} onPress={() => router.push('/new/rules')} />
      </View>

      {started ? <RowLink icon="doc" title={tr('Продолжить заполнение заявки')} onPress={() => router.push('/new/rules')} /> : null}
      <RowLink icon="pin" title={tr('Активные поиски')} onPress={() => router.navigate('/catalog')} />

      <View style={s.sectionTitle}>
        <H2>{tr('Недавние ориентировки')}</H2>
        <Pressable accessibilityRole="button" onPress={() => router.navigate('/catalog')}>
          <Text style={s.all}>{tr('Все')}</Text>
        </Pressable>
      </View>
      {loading ? <Loading /> : data?.length ? data.slice(0, 5).map(c => <CaseCard key={c.id} c={c} />) : <Empty>{tr('Сейчас нет опубликованных ориентировок')}</Empty>}

      <Notice title={tr('Сначала — заявление в милицию')} icon="shield">
        {tr('Без зарегистрированного заявления SOB.KG не принимает обращение на розыск. Экстренный номер милиции — {hotline}.', { hotline: config.hotline })}
      </Notice>
      {!account ? <LinkButton title={tr('Вход для координаторов')} onPress={() => router.push('/login')} style={{ alignSelf: 'center', marginTop: 8 }} /> : null}
    </Screen>
  );
}

function RowLink({ icon, title, onPress }: { icon: IconName; title: string; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={({ pressed }) => [s.rowLink, pressed && { opacity: 0.8 }]}>
      <Icon name={icon} color={colors.burgundy} />
      <Text style={s.rowText}>{title}</Text>
      <Icon name="next" color={colors.muted} />
    </Pressable>
  );
}

const s = StyleSheet.create({
  hero: { backgroundColor: colors.navy, borderRadius: 16, padding: 20, marginBottom: 14 },
  heroTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  heroTitle: { color: colors.white, fontSize: 20, fontWeight: '800' },
  heroText: { color: '#C9D3DE', fontSize: 15, lineHeight: 21, marginTop: 8, marginBottom: 16 },
  rowLink: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: colors.white, borderWidth: 1, borderColor: colors.line, borderRadius: 12, padding: 14, marginBottom: 10 },
  rowText: { flex: 1, fontSize: 15, fontWeight: '700', color: colors.ink },
  sectionTitle: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  all: { color: colors.burgundy, fontWeight: '700', fontSize: 14, marginTop: 8 },
});
