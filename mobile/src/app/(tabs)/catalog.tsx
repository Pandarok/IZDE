import { useCallback, useState } from 'react';
import { TextInput } from 'react-native';

import { fieldStyles } from '@/components/fields';
import { CaseCard, Empty, H1, Loading, Screen, Sub } from '@/components/ui';
import { fetchPublished } from '@/lib/cases';
import { resolvePhotos } from '@/lib/photos';
import { useLoader } from '@/lib/use-loader';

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
      <H1>Ориентировки</H1>
      <Sub>Опубликованные объявления о розыске.</Sub>
      <TextInput
        accessibilityLabel="Поиск"
        value={query}
        onChangeText={setQuery}
        placeholder="Поиск по имени, номеру или месту"
        placeholderTextColor="#9aa3aa"
        style={[fieldStyles.input, { marginBottom: 8 }]}
        clearButtonMode="while-editing"
      />
      {loading ? <Loading /> : list.length ? list.map(c => <CaseCard key={c.id} c={c} />) : <Empty>Ничего не найдено</Empty>}
    </Screen>
  );
}
