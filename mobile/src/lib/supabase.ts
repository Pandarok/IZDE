import AsyncStorage from '@react-native-async-storage/async-storage';
import { createClient } from '@supabase/supabase-js';
import { AppState, Platform } from 'react-native';

import { config } from '@/config';

export const supabase = createClient(config.supabaseUrl, config.supabaseKey, {
  auth: {
    // Сессия хранится на телефоне: после перезапуска приложения вход сохраняется.
    storage: AsyncStorage,
    autoRefreshToken: true,
    persistSession: true,
    detectSessionInUrl: Platform.OS === 'web',
  },
});

// На телефоне обновляем токен только пока приложение открыто (так советует Supabase).
if (Platform.OS !== 'web') {
  AppState.addEventListener('change', state => {
    if (state === 'active') supabase.auth.startAutoRefresh();
    else supabase.auth.stopAutoRefresh();
  });
}

/** Выполняет запрос и бросает ошибку, если Supabase её вернул. */
export async function q<T>(promise: PromiseLike<{ data: T; error: unknown }>): Promise<T> {
  const { data, error } = await promise;
  if (error) throw error;
  return data;
}

/** Понятные сообщения вместо технических ошибок. */
export function errText(e: unknown): string {
  const m = String((e as { message?: string })?.message ?? e ?? '');
  const known: [RegExp, string][] = [
    [/Invalid login credentials/i, 'Неверный e-mail или пароль.'],
    [/User already registered/i, 'Этот e-mail уже зарегистрирован. Войдите.'],
    [/Email not confirmed/i, 'Подтвердите e-mail по ссылке из письма.'],
    [/Password should be at least/i, 'Пароль должен быть не короче 6 символов.'],
    [/rate limit|too many/i, 'Слишком много попыток. Подождите немного.'],
    [/Network request failed|Failed to fetch|NetworkError|Load failed/i, 'Нет связи с сервером. Проверьте интернет.'],
    [/JWT expired|invalid JWT/i, 'Сессия истекла. Войдите снова.'],
    [/row-level security|permission denied/i, 'Недостаточно прав для этого действия.'],
  ];
  for (const [re, text] of known) if (re.test(m)) return text;
  return m || 'Что-то пошло не так.';
}
