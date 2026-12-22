import { useUiStore, type ToastKind } from '@/stores/ui';

const STYLES: Record<ToastKind, string> = {
  info: 'border-[var(--border)]',
  success: 'border-[var(--success)]',
  warning: 'border-[var(--warning)]',
  error: 'border-[var(--danger)]',
};

/** Región viva con los toasts de la aplicación. */
export function Toaster() {
  const toasts = useUiStore(state => state.toasts);
  const dismiss = useUiStore(state => state.dismissToast);

  return (
    <div
      aria-live="polite"
      aria-atomic="false"
      className="pointer-events-none fixed inset-x-0 bottom-16 z-50 flex flex-col items-center gap-2 px-4 sm:bottom-4 sm:items-end"
    >
      {toasts.map(item => (
        <div
          key={item.id}
          role={item.kind === 'error' ? 'alert' : 'status'}
          className={`pointer-events-auto flex w-full max-w-sm items-start gap-3 rounded-xl border-l-4 bg-[var(--surface)] px-3 py-2 shadow-lg ${STYLES[item.kind]}`}
        >
          <p className="flex-1 text-[13px]">{item.message}</p>
          <button
            type="button"
            onClick={() => dismiss(item.id)}
            aria-label="Cerrar notificación"
            className="rounded p-1 text-[var(--muted)] hover:bg-[var(--surface-2)]"
          >
            ✕
          </button>
        </div>
      ))}
    </div>
  );
}
