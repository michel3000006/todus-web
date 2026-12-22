import { RefreshCw } from 'lucide-react';
import { useRegisterSW } from 'virtual:pwa-register/react';
import { Button } from '@/components/ui/button';

/**
 * Mantiene el service worker actualizado y recarga la app cuando hay una
 * versión nueva, para no seguir sirviendo assets antiguos desde la caché PWA.
 */
export function PwaUpdatePrompt() {
  const {
    needRefresh: [needRefresh, setNeedRefresh],
    updateServiceWorker,
  } = useRegisterSW({
    onRegisteredSW(_swUrl, registration) {
      if (!registration) return;
      window.setInterval(() => {
        void registration.update();
      }, 60_000);
    },
    onRegisterError(error) {
      console.error('No se pudo registrar el service worker', error);
    },
  });

  if (!needRefresh) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed inset-x-3 bottom-20 z-50 flex items-center gap-3 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-2 shadow-lg sm:bottom-4 sm:left-auto sm:right-4 sm:w-96 md:bottom-4"
    >
      <RefreshCw size={18} className="shrink-0 text-[var(--primary)]" aria-hidden="true" />
      <p className="flex-1 text-[13px]">Hay una nueva versión disponible.</p>
      <Button size="sm" onClick={() => void updateServiceWorker(true)}>
        Actualizar
      </Button>
      <button
        type="button"
        onClick={() => setNeedRefresh(false)}
        className="rounded px-1.5 py-1 text-[13px] text-[var(--muted)] hover:bg-[var(--surface-2)]"
        aria-label="Recordar más tarde"
      >
        ✕
      </button>
    </div>
  );
}
