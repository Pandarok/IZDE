import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';

import { ToastProvider } from '@/components/toast';
import { AuthProvider, useAuth } from '@/lib/auth';
import { DraftProvider } from '@/lib/draft';
import { colors } from '@/theme';

SplashScreen.preventAutoHideAsync();

export default function RootLayout() {
  return (
    <AuthProvider>
      <DraftProvider>
        <ToastProvider>
          <RootStack />
        </ToastProvider>
      </DraftProvider>
    </AuthProvider>
  );
}

function RootStack() {
  const { loading } = useAuth();
  useEffect(() => {
    if (!loading) SplashScreen.hideAsync();
  }, [loading]);
  if (loading) return null; // заставка видна, пока читаем сохранённый вход

  return (
    <>
      <StatusBar style="dark" />
      <Stack
        screenOptions={{
          headerTintColor: colors.ink,
          headerStyle: { backgroundColor: colors.bg },
          headerShadowVisible: false,
          headerBackTitle: 'Назад',
          contentStyle: { backgroundColor: colors.bg },
        }}>
        <Stack.Screen name="(tabs)" options={{ headerShown: false, title: 'IZDE' }} />
        <Stack.Screen name="case/[id]" options={{ title: 'Ориентировка' }} />
        <Stack.Screen name="login" options={{ title: 'Вход' }} />
        <Stack.Screen name="new/rules" options={{ title: 'Новая заявка' }} />
        <Stack.Screen name="new/form" options={{ title: 'Новая заявка' }} />
        <Stack.Screen name="new/success" options={{ headerShown: false, gestureEnabled: false }} />
      </Stack>
    </>
  );
}
