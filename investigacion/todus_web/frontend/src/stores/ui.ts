import { create } from 'zustand';

export type ThemeMode = 'light' | 'dark' | 'system';
export type ToastKind = 'info' | 'success' | 'error' | 'warning';

export interface Toast {
  id: string;
  kind: ToastKind;
  message: string;
  /** Milisegundos; 0 = no se cierra solo. */
  duration: number;
}

interface UiState {
  theme: ThemeMode;
  mobileNavOpen: boolean;
  toasts: Toast[];
  setTheme: (theme: ThemeMode) => void;
  toggleMobileNav: (open?: boolean) => void;
  pushToast: (toast: Omit<Toast, 'id' | 'duration'> & { duration?: number }) => string;
  dismissToast: (id: string) => void;
}

let counter = 0;

export const useUiStore = create<UiState>((set, get) => ({
  theme: 'system',
  mobileNavOpen: false,
  toasts: [],
  setTheme: theme => set({ theme }),
  toggleMobileNav: open => set(state => ({ mobileNavOpen: open ?? !state.mobileNavOpen })),
  pushToast: toast => {
    const id = `toast-${Date.now()}-${counter++}`;
    const item: Toast = { id, duration: 5000, ...toast };
    set(state => ({ toasts: [...state.toasts, item] }));
    if (item.duration > 0) {
      window.setTimeout(() => get().dismissToast(id), item.duration);
    }
    return id;
  },
  dismissToast: id => set(state => ({ toasts: state.toasts.filter(toast => toast.id !== id) })),
}));

/** Helper para usar fuera de componentes (repositorios, realtime). */
export function toast(kind: ToastKind, message: string, duration?: number): string {
  return useUiStore.getState().pushToast({ kind, message, ...(duration ? { duration } : {}) });
}
