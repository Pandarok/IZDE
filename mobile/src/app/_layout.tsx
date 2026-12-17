import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';

import { ToastProvider } from '@/components/toast';
import { AuthProvider, useAuth } from '@/lib/auth';
import { DraftProvider } from '@/lib/draft';
import { LangProvider, tr, useLang } from '@/lib/i18n';
import { colors } from '@/theme';

SplashScreen.preventAutoHideAsync();

export default function RootLayout() {
  return (
    <LangProvider>
      <AuthProvider>
        <DraftProvider>
          <ToastProvider>
            <RootStack />
          </ToastProvider>
        </DraftProvider>
      </AuthProvider>
    </LangProvider>
  );
}

function RootStack() {
  const { loading } = useAuth();
  const { lang, ready } = useLang();
  useEffect(() => {
    if (!loading && ready) SplashScreen.hideAsync();
  }, [loading, ready]);
  if (loading || !ready) return null; // заставка видна, пока читаем сохранённый вход и язык

  return (
    <>
      <StatusBar style="dark" />
      {/* key: при смене языка экраны создаются заново и берут новые тексты. */}
      <Stack
        key={lang}
        screenOptions={{
          headerTintColor: colors.ink,
          headerStyle: { backgroundColor: colors.bg },
          headerShadowVisible: false,
          headerBackTitle: tr('Назад'),
          contentStyle: { backgroundColor: colors.bg },
        }}>
        <Stack.Screen name="(tabs)" options={{ headerShown: false, title: 'Polaris' }} />
        <Stack.Screen name="case/[id]" options={{ title: tr('Ориентировка') }} />
        <Stack.Screen name="login" options={{ title: tr('Вход') }} />
        <Stack.Screen name="new/rules" options={{ title: tr('Новая заявка') }} />
        <Stack.Screen name="new/form" options={{ title: tr('Новая заявка') }} />
        <Stack.Screen name="new/quick" options={{ title: tr('Быстрая заявка') }} />
        <Stack.Screen name="complete/[id]" options={{ title: tr('Дополнить анкету') }} />
        <Stack.Screen name="sighting/[id]" options={{ title: tr('Сообщить информацию') }} />
        <Stack.Screen name="new/success" options={{ headerShown: false, gestureEnabled: false }} />
        {/* Раздел координатора (вкладки) и экраны проверки заявки. */}
        <Stack.Screen name="coord" options={{ headerShown: false, title: 'Polaris' }} />
        <Stack.Screen name="analytics" options={{ title: tr('Умная аналитика') }} />
        <Stack.Screen name="review/[id]" options={{ title: tr('Проверка заявки') }} />
        <Stack.Screen name="review/request/[id]" options={{ title: tr('Запрос уточнения') }} />
        <Stack.Screen name="review/publish/[id]" options={{ title: tr('Публикация') }} />
        <Stack.Screen name="review/close/[id]" options={{ title: tr('Завершение поиска') }} />
        <Stack.Screen name="review/sightings/[id]" options={{ title: tr('Сообщения очевидцев') }} />
      </Stack>
    </>
  );
}
