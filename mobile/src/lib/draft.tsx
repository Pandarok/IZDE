// Черновик заявки. Хранится на телефоне, поэтому не теряется, если приложение закрыли.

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
  update: (patch: Partial<DraftState> | ((d: DraftState) => Partial<DraftState>)) => void;
  reset: () => void;
};

const KEY = 'izde-draft-v1';
const DraftContext = createContext<DraftContextValue | null>(null);

export function DraftProvider({ children }: { children: ReactNode }) {
  const [draft, setDraft] = useState<DraftState>(emptyDraft);
  const loaded = useRef(false);

  useEffect(() => {
    AsyncStorage.getItem(KEY)
      .then(raw => {
        if (raw) setDraft({ ...emptyDraft(), ...JSON.parse(raw) });
      })
      .catch(() => {})
      .finally(() => {
        loaded.current = true;
      });
  }, []);

  useEffect(() => {
    if (loaded.current) AsyncStorage.setItem(KEY, JSON.stringify(draft)).catch(() => {});
  }, [draft]);

  const value: DraftContextValue = {
    draft,
    update: patch => setDraft(d => ({ ...d, ...(typeof patch === 'function' ? patch(d) : patch) })),
    reset: () => setDraft(emptyDraft()),
  };
  return <DraftContext.Provider value={value}>{children}</DraftContext.Provider>;
}

export function useDraft(): DraftContextValue {
  const ctx = useContext(DraftContext);
  if (!ctx) throw new Error('useDraft вызван вне DraftProvider');
  return ctx;
}
