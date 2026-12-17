// Вход: сессия Supabase и профиль пользователя (роль хранится в базе).

import type { Session } from '@supabase/supabase-js';
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';

import { config } from '@/config';
import { q, supabase } from '@/lib/supabase';

export type Profile = { id: string; role: 'applicant' | 'coordinator'; full_name: string | null; phone: string | null };

type AuthState = {
  session: Session | null;
  profile: Profile | null;
  /** true, пока при запуске читаем сохранённую сессию. */
  loading: boolean;
  /** Вход по e-mail (координатор или прежний аккаунт). Анонимный заявитель — не аккаунт. */
  account: boolean;
  /** Анонимный вход для заявителя: без e-mail и пароля. Возвращает id пользователя. */
  ensureSession: () => Promise<string>;
  signIn: (email: string, password: string) => Promise<void>;
  /** Возвращает false, если нужно подтвердить e-mail по письму. Имя и телефон сразу попадают в профиль. */
  signUp: (email: string, password: string, details?: { fullName?: string; phone?: string }) => Promise<boolean>;
  signOut: () => Promise<void>;
  reloadProfile: () => Promise<void>;
};

const AuthContext = createContext<AuthState | null>(null);

async function loadProfile(session: Session | null): Promise<Profile | null> {
  if (!session) return null;
  return (await q(
    supabase.from('profiles').select('id,role,full_name,phone').eq('id', session.user.id).maybeSingle(),
  )) as Profile | null;
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [loading, setLoading] = useState(true);

  const apply = useCallback(async (s: Session | null) => {
    setSession(s);
    try {
      setProfile(await loadProfile(s));
    } catch {
      setProfile(null);
    }
  }, []);

  useEffect(() => {
    supabase.auth
      .getSession()
      .then(({ data }) => apply(data.session))
      .finally(() => setLoading(false));
    const { data } = supabase.auth.onAuthStateChange((event, s) => {
      // Без await внутри обработчика — так рекомендует supabase-js.
      if (event === 'TOKEN_REFRESHED') setSession(s);
      if (event === 'SIGNED_OUT') {
        setSession(null);
        setProfile(null);
      }
    });
    return () => data.subscription.unsubscribe();
  }, [apply]);

  const value: AuthState = {
    session,
    profile,
    loading,
    account: !!session && !session.user.is_anonymous,
    async ensureSession() {
      if (session) return session.user.id;
      // Заявителю не нужна регистрация (пожелание организации): Supabase создаёт
      // анонимного пользователя, и правила доступа к своим заявкам и фото работают как прежде.
      const { data, error } = await supabase.auth.signInAnonymously();
      if (error || !data.session) throw error ?? new Error('anonymous sign-in failed');
      await apply(data.session);
      return data.session.user.id;
    },
    async signIn(email, password) {
      const { data, error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
      if (error) throw error;
      await apply(data.session);
    },
    async signUp(email, password, details) {
      const { data, error } = await supabase.auth.signUp({
        email: email.trim(),
        password,
        options: { emailRedirectTo: config.websiteUrl || undefined },
      });
      if (error) throw error;
      if (!data.session) return false;
      if (details?.fullName || details?.phone) {
        await supabase
          .from('profiles')
          .update({ full_name: details.fullName?.trim() || null, phone: details.phone?.trim() || null })
          .eq('id', data.session.user.id);
      }
      await apply(data.session);
      return true;
    },
    async signOut() {
      await supabase.auth.signOut().catch(() => {});
      setSession(null);
      setProfile(null);
    },
    async reloadProfile() {
      setProfile(await loadProfile(session));
    },
  };
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthState {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth вызван вне AuthProvider');
  return ctx;
}
