import { LogOut, Wifi, WifiOff } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { Avatar } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { useLogout } from '@/hooks/use-auth';
import { useOnline } from '@/hooks/use-online';
import { env } from '@/lib/env';
import { formatPhone } from '@/lib/format/phone';
import { useRealtime } from '@/lib/realtime/use-realtime';
import { es } from '@/locales/es';
import { useSessionStore } from '@/stores/session';

export function AppHeader() {
  const account = useSessionStore(state => state.account);
  const session = useSessionStore(state => state.session);
  const logout = useLogout();
  const navigate = useNavigate();
  const online = useOnline();
  const { isConnected } = useRealtime();

  const sessionStatus = session?.status ?? 'connecting';
  const status =
    sessionStatus === 'error'
      ? 'error'
      : isConnected || sessionStatus === 'connected'
        ? 'connected'
        : sessionStatus === 'disconnected'
          ? 'disconnected'
          : 'connecting';
  const statusTone =
    status === 'connected'
      ? 'success'
      : status === 'error'
        ? 'danger'
        : status === 'disconnected'
          ? 'neutral'
          : 'warning';

  const onLogout = async () => {
    await logout();
    navigate('/login', { replace: true });
  };

  return (
    <header className="flex h-14 shrink-0 items-center justify-between gap-3 border-b border-[var(--border)] bg-[var(--surface)] px-3 sm:px-5">
      <div className="flex min-w-0 items-center gap-2">
        <span className="text-[15px] font-semibold md:hidden">{es.app.name}</span>
        <Badge tone={statusTone} className="hidden sm:inline-flex">
          <span
            aria-hidden="true"
            className={`h-1.5 w-1.5 rounded-full ${
              status === 'connected'
                ? 'bg-[var(--success)]'
                : status === 'error' || status === 'disconnected'
                  ? 'bg-[var(--danger)]'
                  : 'bg-[var(--warning)]'
            }`}
          />
          {status === 'connected'
            ? es.session.connected
            : status === 'error'
              ? es.session.error
              : status === 'disconnected'
                ? es.session.disconnected
                : es.session.connecting}
        </Badge>
        <Badge tone={online ? 'neutral' : 'warning'}>
          {online ? <Wifi size={12} aria-hidden="true" /> : <WifiOff size={12} aria-hidden="true" />}
          {online ? es.session.online : es.session.offline}
        </Badge>
      </div>

      <div className="flex items-center gap-2">
        {account ? (
          <div className="hidden text-right sm:block">
            <p className="text-[13px] font-medium leading-tight">
              {account.display_name ?? formatPhone(account.username)}
            </p>
            <p className="text-[11px] text-[var(--muted)]">{account.jid}</p>
          </div>
        ) : null}
        <Avatar
          name={account?.display_name ?? account?.username ?? '?'}
          jid={account?.jid}
          url={account?.avatar_url}
          size={34}
        />
        <button
          type="button"
          onClick={onLogout}
          aria-label={es.session.logout}
          title={es.session.logout}
          className="rounded-lg p-2 text-[var(--muted)] hover:bg-[var(--surface-2)] hover:text-[var(--danger)]"
        >
          <LogOut size={18} aria-hidden="true" />
        </button>
      </div>
    </header>
  );
}

export const DEV_ENABLED = env.enableDev;
