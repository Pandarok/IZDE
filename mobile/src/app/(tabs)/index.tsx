import { useCallback } from 'react';
import { router } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Icon, type IconName } from '@/components/icon';
import { Button, CaseCard, Empty, H2, Loading, Notice, Screen } from '@/components/ui';
import { config } from '@/config';
import { fetchPublished } from '@/lib/cases';
import { resolvePhotos } from '@/lib/photos';
import { useLoader } from '@/lib/use-loader';
import { colors } from '@/theme';
import { tr } from '@/lib/i18n';

export default function HomeScreen() {
  const load = useCallback(async () => {
    const list = await fetchPublished();
    await resolvePhotos(list.map(c => c.photo_paths[0]));
    return list;
  }, []);
  const { data, loading, refreshing, refresh } = useLoader(load);

  return (
    <Screen brandHeader refreshing={refreshing} onRefresh={refresh}>
      <View style={s.hero}>
        <View style={s.heroRing} />
        <Text style={s.overline}>{tr('БИШКЕК · ПОМОЩЬ БЛИЗКИМ')}</Text>
        <Text style={s.heroTitle}>{tr('Вместе найдём близких')}</Text>
        <Text style={s.heroText}>{tr('Подайте заявку и помогите координаторам быстрее подготовить ориентировку.')}</Text>
        <Button title={tr('Подать заявку')} icon="plus" onPress={() => router.push('/new/rules')} />
      </View>

      <View style={s.two}>
        <Quick icon="search" title={tr('Ориентировки')} sub={tr('Активные поиски')} onPress={() => router.navigate('/catalog')} />
        <Quick icon="list" title={tr('Мои заявки')} sub={tr('Проверка статуса')} onPress={() => router.navigate('/mine')} />
      </View>

      <View style={s.sectionTitle}>
        <H2>{tr('Активные поиски')}</H2>
        <Pressable accessibilityRole="button" onPress={() => router.navigate('/catalog')}>
          <Text style={s.all}>{tr('Все')}</Text>
        </Pressable>
      </View>
      {loading ? <Loading /> : data?.length ? data.slice(0, 5).map(c => <CaseCard key={c.id} c={c} />) : <Empty>{tr('Сейчас нет опубликованных ориентировок')}</Empty>}

      <Notice title={tr('Сначала — заявление в милицию')} icon="shield">
        {tr('Без зарегистрированного заявления SOB.KG не принимает обращение на розыск. Экстренный номер милиции — {hotline}.', { hotline: config.hotline })}
      </Notice>
    </Screen>
  );
}

function Quick({ icon, title, sub, onPress }: { icon: IconName; title: string; sub: string; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={({ pressed }) => [s.quick, pressed && { opacity: 0.8 }]}>
      <Icon name={icon} color="#ad5c24" />
      <Text style={s.quickTitle}>{title}</Text>
      <Text style={s.quickSub}>{sub}</Text>
    </Pressable>
  );
}

const s = StyleSheet.create({
  hero: { backgroundColor: colors.ink, borderRadius: 24, padding: 22, paddingTop: 24, marginTop: 4, marginBottom: 20, overflow: 'hidden' },
  heroRing: { position: 'absolute', width: 170, height: 170, borderRadius: 85, borderWidth: 28, borderColor: '#eb873b55', right: -80, top: -75 },
  overline: { color: '#f2b78b', fontSize: 12, letterSpacing: 1, fontWeight: '800' },
  heroTitle: { color: colors.white, fontSize: 28, lineHeight: 32, fontWeight: '800', letterSpacing: -0.8, marginTop: 10, maxWidth: 285 },
  heroText: { color: '#dce2e4', fontSize: 15, lineHeight: 21, marginTop: 8, marginBottom: 22, maxWidth: 265 },
  two: { flexDirection: 'row', gap: 11 },
  quick: { flex: 1, backgroundColor: colors.white, borderWidth: 1, borderColor: colors.line, borderRadius: 16, padding: 15, minHeight: 115, gap: 6 },
  quickTitle: { fontWeight: '700', fontSize: 16, color: colors.ink },
  quickSub: { fontSize: 12, color: colors.muted },
  sectionTitle: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  all: { color: colors.accentDark, fontWeight: '700', fontSize: 14, marginTop: 8 },
});
