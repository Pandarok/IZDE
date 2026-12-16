// Язык интерфейса: русский или кыргызский.
//
// Ключ перевода — сам русский текст: tr('Подать заявку'). Кыргызские варианты лежат
// в src/i18n/ky.ts. Нет перевода — показывается русский текст; `npm run i18n:check`
// находит такие фразы. Подстановки: tr('Шаг {n} из {total}', { n: 1, total: 7 }).
//
// Значения, которые сохраняются в базу (пол, телосложение, район…), остаются
// русскими: переводится только то, что видно на экране.

import AsyncStorage from '@react-native-async-storage/async-storage';
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';

import { KY } from '@/i18n/ky';

export type Lang = 'ru' | 'ky';
type Vars = Record<string, string | number>;

const STORAGE_KEY = 'izde-lang';
let current: Lang = 'ru';

/** Текущий язык для кода вне компонентов (форматирование дат, тексты ошибок). */
export const getLang = () => current;

/**
 * Помечает фразу для перевода, не переводя её: для справочников и подписей,
 * которые объявлены заранее (поля анкеты, статусы). Переводит их tr() при показе.
 */
export const tx = (ru: string) => ru;

/** Перевод фразы на текущий язык. */
export function tr(ru: string, vars?: Vars): string {
  const text = current === 'ky' ? (KY[ru] ?? ru) : ru;
  return vars ? text.replace(/\{(\w+)\}/g, (m, k: string) => (k in vars ? String(vars[k]) : m)) : text;
}

type LangState = { lang: Lang; ready: boolean; setLang: (lang: Lang) => void };
const LangContext = createContext<LangState>({ lang: 'ru', ready: true, setLang: () => {} });

export function LangProvider({ children }: { children: ReactNode }) {
  const [lang, setState] = useState<Lang>('ru');
  const [ready, setReady] = useState(false);

  useEffect(() => {
    AsyncStorage.getItem(STORAGE_KEY)
      .then(saved => {
        if (saved === 'ky') {
          current = 'ky';
          setState('ky');
        }
      })
      .catch(() => {})
      .finally(() => setReady(true));
  }, []);

  const setLang = (next: Lang) => {
    current = next;
    setState(next);
    AsyncStorage.setItem(STORAGE_KEY, next).catch(() => {});
  };

  return <LangContext.Provider value={{ lang, ready, setLang }}>{children}</LangContext.Provider>;
}

/**
 * Язык и его переключение. Экраны перерисовываются целиком: навигатор получает
 * key={lang} в _layout.tsx, поэтому tr() в любом месте берёт новый язык.
 */
export const useLang = () => useContext(LangContext);
