import AsyncStorage from '@react-native-async-storage/async-storage';
import { createClient } from '@supabase/supabase-js';
import { AppState, Platform } from 'react-native';

import { config } from '@/config';
import { tr, tx } from '@/lib/i18n';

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

// Сообщения, которые присылает сама база (триггеры и функции в supabase/migrations).
// Помечены для перевода: на кыргызском errText покажет их перевод.
export const DB_MESSAGES = [
  tx('Нужно подтвердить заявление в милицию, правила и согласие на публикацию'),
  tx('Нужно подтвердить заявление в милицию и правила'),
  tx('Укажите, кого ищем, где видели в последний раз и телефон для связи'),
  tx('Нужно 2–3 фотографии'),
  tx('Не больше 3 фотографий'),
  tx('Фото должны быть загружены из вашего аккаунта'),
  tx('Год рождения не может быть в будущем'),
  tx('Дата исчезновения не может быть в будущем'),
  tx('Дата исчезновения раньше года рождения'),
  tx('Заявка не найдена'),
  tx('Заявка недоступна'),
  tx('Эту заявку нельзя возобновить'),
  tx('Анкета уже заполнена'),
  tx('Эту заявку уже нельзя дополнить'),
  tx('Нужно согласие на публикацию'),
  tx('Заполните все обязательные поля анкеты'),
];

/** Понятные сообщения вместо технических ошибок. */
export function errText(e: unknown): string {
  const m = String((e as { message?: string })?.message ?? e ?? '');
  const known: [RegExp, string][] = [
    [/Invalid login credentials/i, tr('Неверный e-mail или пароль.')],
    [/User already registered/i, tr('Этот e-mail уже зарегистрирован. Войдите.')],
    [/Email not confirmed/i, tr('Подтвердите e-mail по ссылке из письма.')],
    [/Password should be at least/i, tr('Пароль должен быть не короче 6 символов.')],
    [/rate limit|too many/i, tr('Слишком много попыток. Подождите немного.')],
    [/Network request failed|Failed to fetch|NetworkError|Load failed/i, tr('Нет связи с сервером. Проверьте интернет.')],
    [/JWT expired|invalid JWT/i, tr('Сессия истекла. Войдите снова.')],
    [/row-level security|permission denied/i, tr('Недостаточно прав для этого действия.')],
  ];
  for (const [re, text] of known) if (re.test(m)) return text;
  return m ? tr(m) : tr('Что-то пошло не так.');
}
