// Черновик заявки. Хранится на телефоне, поэтому не теряется, если приложение закрыли.
// Основной черновик (подробная анкета) живёт в корне приложения; быстрая заявка и
// дополнение анкеты оборачивают свой экран отдельным DraftProvider со своим ключом.

import AsyncStorage from '@react-native-async-storage/async-storage';
import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react';

export type DraftState = {
  values: Record<string, string>;
  photoPaths: string[];
  step: number;
  policeConfirmed: boolean;
  rulesAccepted: boolean;
  consent: boolean;
};

export const emptyDraft = (): DraftState => ({
  values: {},
  photoPaths: [],
  step: 0,
  policeConfirmed: false,
  rulesAccepted: false,
  consent: false,
});

type DraftContextValue = {
  draft: DraftState;
  /** Сохранённый черновик прочитан из памяти телефона. */
  ready: boolean;
  /** Удалить черновик после отправки (экран затем закрывается). */
  clear: () => void;
  update: (patch: Partial<DraftState> | ((d: DraftState) => Partial<DraftState>)) => void;
  reset: () => void;
};

// v2: анкета «по одному вопросу» — номера шагов прежнего черновика не подходят.
const DEFAULT_KEY = 'polaris-draft-v2';
const DraftContext = createContext<DraftContextValue | null>(null);

type ProviderProps = {
  children: ReactNode;
  /** Ключ в памяти телефона. */
  storageKey?: string;
  /** Начальный черновик, если сохранённого нет (и после reset). */
  initial?: () => DraftState;
};

export function DraftProvider({ children, storageKey = DEFAULT_KEY, initial = emptyDraft }: ProviderProps) {
  const [draft, setDraft] = useState<DraftState>(initial);
  const [ready, setReady] = useState(false);
  const loaded = useRef(false);

  useEffect(() => {
    AsyncStorage.getItem(storageKey)
      .then(raw => {
        if (raw) setDraft({ ...emptyDraft(), ...JSON.parse(raw) });
      })
      .catch(() => {})
      .finally(() => {
        loaded.current = true;
        setReady(true);
      });
  }, [storageKey]);

  useEffect(() => {
    if (loaded.current) AsyncStorage.setItem(storageKey, JSON.stringify(draft)).catch(() => {});
  }, [draft, storageKey]);

  const value: DraftContextValue = {
    draft,
    ready,
    update: patch => setDraft(d => ({ ...d, ...(typeof patch === 'function' ? patch(d) : patch) })),
    reset: () => setDraft(initial()),
    clear: () => {
      loaded.current = false; // не записывать черновик заново после отправки
      AsyncStorage.removeItem(storageKey).catch(() => {});
    },
  };
  return <DraftContext.Provider value={value}>{children}</DraftContext.Provider>;
}

export function useDraft(): DraftContextValue {
  const ctx = useContext(DraftContext);
  if (!ctx) throw new Error('useDraft вызван вне DraftProvider');
  return ctx;
}
