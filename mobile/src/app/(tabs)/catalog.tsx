import { useCallback, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { DistrictMap } from '@/components/district-map';
import { fieldStyles } from '@/components/fields';
import { CaseCard, Empty, H1, Loading, Muted, Screen, Sub } from '@/components/ui';
import { fetchPublished } from '@/lib/cases';
import { tr } from '@/lib/i18n';
import { resolvePhotos } from '@/lib/photos';
import { useLoader } from '@/lib/use-loader';
import { colors } from '@/theme';

export default function CatalogScreen() {
  const [query, setQuery] = useState('');
  const [view, setView] = useState<'list' | 'map'>('list');
  const [district, setDistrict] = useState<string | null>(null);
  const load = useCallback(async () => {
    const list = await fetchPublished();
    await resolvePhotos(list.map(c => c.photo_paths[0]));
    return list;
  }, []);
  const { data, loading, refreshing, refresh } = useLoader(load);

  const all = data ?? [];
  const counts: Record<string, number> = {};
  for (const c of all) if (c.district) counts[c.district] = (counts[c.district] ?? 0) + 1;
  const noDistrict = all.filter(c => !c.district).length;

  const q = query.trim().toLowerCase();
  const list = all
    .filter(c => !district || c.district === district)
    .filter(c => !q || `${c.full_name} ${c.code} ${c.place}`.toLowerCase().includes(q));

  return (
    <Screen brandHeader refreshing={refreshing} onRefresh={refresh}>
      <H1>{tr('Ориентировки')}</H1>
      <Sub>{tr('Опубликованные объявления о розыске.')}</Sub>

      <View style={s.segment} accessibilityRole="tablist">
        {(['list', 'map'] as const).map(v => (
          <Pressable key={v} accessibilityRole="tab" aria-selected={view === v} onPress={() => setView(v)} style={[s.segBtn, view === v && s.segOn]}>
            <Text style={[s.segText, view === v && { color: colors.ink }]}>{v === 'list' ? tr('Список') : tr('Карта')}</Text>
          </Pressable>
        ))}
      </View>

      {view === 'map' ? (
        <>
          <DistrictMap counts={counts} selected={district} onSelect={setDistrict} />
          {noDistrict ? <Muted style={{ marginTop: 4 }}>{tr('Без указания района: {n}', { n: noDistrict })}</Muted> : null}
        </>
      ) : (
        <TextInput
          accessibilityLabel={tr('Поиск')}
          value={query}
          onChangeText={setQuery}
          placeholder={tr('Поиск по имени, номеру или месту')}
          placeholderTextColor="#9aa3aa"
          style={[fieldStyles.input, { marginBottom: 8 }]}
          clearButtonMode="while-editing"
        />
      )}

      {view === 'list' && district ? (
        <Pressable accessibilityRole="button" onPress={() => setDistrict(null)}>
          <Text style={s.filter}>{tr('Район: {name}', { name: tr(district) })} · {tr('сбросить')}</Text>
        </Pressable>
      ) : null}

      {loading ? <Loading /> : list.length ? list.map(c => <CaseCard key={c.id} c={c} />) : <Empty>{tr('Ничего не найдено')}</Empty>}
    </Screen>
  );
}

const s = StyleSheet.create({
  segment: { flexDirection: 'row', backgroundColor: colors.grayBg, borderRadius: 12, padding: 4, marginBottom: 14 },
  segBtn: { flex: 1, paddingVertical: 9, borderRadius: 9, alignItems: 'center' },
  segOn: { backgroundColor: colors.white },
  segText: { fontWeight: '700', color: colors.muted },
  filter: { color: colors.accentDark, fontWeight: '700', marginBottom: 8 },
});
