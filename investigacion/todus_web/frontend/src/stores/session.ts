import { create } from 'zustand';
import { setCsrfToken } from '@/lib/api/client';
import type { AccountDTO, FeaturesDTO, SessionStatusDTO } from '@/lib/api/types';

/** Flags por defecto mientras no habla con el BFF (fail closed en lo no verificado). */
export const DEFAULT_FEATURES: FeaturesDTO = {
  channels: false,
  status_read: false,
  status_publish: false,
  calls: false,
  dev_console: false,
  catalog: true,
  catalog_write: false,
  nearby: true,
  certified: true,
  sticker_packs: false,
  linked_devices: false,
  raw_messages: false,
  roster_write: false,
  blocks_write: true,
};

interface SessionState {
  account: AccountDTO | null;
  csrf: string | null;
  features: FeaturesDTO;
  session: SessionStatusDTO | null;
  /** `true` cuando ya se intentó restaurar la sesión (cookie) al arrancar. */
  initialized: boolean;
  setAuth: (payload: {
    account: AccountDTO;
    csrf: string;
    features: FeaturesDTO;
    session?: SessionStatusDTO | null;
  }) => void;
  setSession: (session: SessionStatusDTO | null) => void;
  clear: () => void;
  markInitialized: () => void;
}

export const useSessionStore = create<SessionState>(set => ({
  account: null,
  csrf: null,
  features: DEFAULT_FEATURES,
  session: null,
  initialized: false,
  setAuth: ({ account, csrf, features, session }) => {
    setCsrfToken(csrf);
    set({
      account,
      csrf,
      features: { ...DEFAULT_FEATURES, ...features },
      session: session ?? null,
    });
  },
  setSession: session => set({ session }),
  clear: () => {
    setCsrfToken(null);
    set({ account: null, csrf: null, session: null, features: DEFAULT_FEATURES });
  },
  markInitialized: () => set({ initialized: true }),
}));

export const selectIsAuthenticated = (state: SessionState): boolean => state.account !== null;
