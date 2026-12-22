import { Navigate, Outlet, useLocation, useSearchParams } from 'react-router-dom';
import { Spinner } from '@/components/ui/spinner';
import { es } from '@/locales/es';
import { useSessionStore } from '@/stores/session';

export function Splash({ label = es.app.loading }: { label?: string }) {
  return (
    <div className="flex min-h-dvh flex-col items-center justify-center gap-3 bg-[var(--bg)]">
      <Spinner size={28} label={label} />
    </div>
  );
}

function safeNext(raw: string | null): string {
  if (!raw || !raw.startsWith('/') || raw.startsWith('//')) return '/';
  return raw;
}

/** Bloquea rutas privadas hasta restaurar la cookie y exige cuenta. */
export function AuthGuard() {
  const initialized = useSessionStore(state => state.initialized);
  const account = useSessionStore(state => state.account);
  const location = useLocation();

  if (!initialized) return <Splash />;
  if (!account) {
    const next = encodeURIComponent(`${location.pathname}${location.search}`);
    return <Navigate to={`/login?next=${next}`} replace />;
  }
  return <Outlet />;
}

/** Si ya hay sesión, /login redirige al destino pedido. */
export function GuestGuard() {
  const initialized = useSessionStore(state => state.initialized);
  const account = useSessionStore(state => state.account);
  const [params] = useSearchParams();

  if (!initialized) return <Splash />;
  if (account) return <Navigate to={safeNext(params.get('next'))} replace />;
  return <Outlet />;
}
