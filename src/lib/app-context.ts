import { createContext, useContext } from 'react';
import type { Language, Role } from '@/lib/types';

export interface AppState {
  lang: Language;
  role: Role;
  setLang: (l: Language) => void;
  setRole: (r: Role) => void;
}

export const AppContext = createContext<AppState | null>(null);

export function useApp(): AppState {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used within AppContext.Provider');
  return ctx;
}
