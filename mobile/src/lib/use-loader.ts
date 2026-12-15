// Загрузка данных экрана: при каждом открытии экрана и по жесту «потянуть вниз».

import { useFocusEffect } from 'expo-router';
import { useCallback, useRef, useState } from 'react';

import { useToast } from '@/components/toast';
import { errText } from '@/lib/supabase';

/** `load` должна быть обёрнута в useCallback: при смене её зависимостей данные перезагрузятся. */
export function useLoader<T>(load: () => Promise<T>) {
  const [data, setData] = useState<T | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const toast = useToast();
  const token = useRef(0);

  const fetchData = useCallback(
    async (pull = false) => {
      const my = ++token.current;
      if (pull) setRefreshing(true);
      try {
        const result = await load();
        if (my === token.current) setData(result);
      } catch (e) {
        if (my === token.current) toast(errText(e));
      } finally {
        if (my === token.current) {
          setLoading(false);
          setRefreshing(false);
        }
      }
    },
    [load, toast],
  );

  useFocusEffect(
    useCallback(() => {
      fetchData();
    }, [fetchData]),
  );

  return { data, loading, refreshing, refresh: () => fetchData(true), reload: () => fetchData() };
}
