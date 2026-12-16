import { useCallback, useState } from 'react';
import { TextInput } from 'react-native';

import { fieldStyles } from '@/components/fields';
import { CaseCard, Empty, H1, Loading, Screen, Sub } from '@/components/ui';
import { fetchPublished } from '@/lib/cases';
import { resolvePhotos } from '@/lib/photos';
import { useLoader } from '@/lib/use-loader';
import { tr } from '@/lib/i18n';

export default function CatalogScreen() {
  const [query, setQuery] = useState('');
  const load = useCallback(async () => {
    const list = await fetchPublished();
    await resolvePhotos(list.map(c => c.photo_paths[0]));
    return list;
  }, []);
  const { data, loading, refreshing, refresh } = useLoader(load);

  const q = query.trim().toLowerCase();
  const list = (data ?? []).filter(c => !q || `${c.full_name} ${c.code} ${c.place}`.toLowerCase().includes(q));

  return (
    <Screen brandHeader refreshing={refreshing} onRefresh={refresh}>
      <H1>{tr('Ориентировки')}</H1>
      <Sub>{tr('Опубликованные объявления о розыске.')}</Sub>
      <TextInput
        accessibilityLabel={tr('Поиск')}
        value={query}
        onChangeText={setQuery}
        placeholder={tr('Поиск по имени, номеру или месту')}
        placeholderTextColor="#9aa3aa"
        style={[fieldStyles.input, { marginBottom: 8 }]}
        clearButtonMode="while-editing"
      />
      {loading ? <Loading /> : list.length ? list.map(c => <CaseCard key={c.id} c={c} />) : <Empty>{tr('Ничего не найдено')}</Empty>}
    </Screen>
  );
}
