import { Check, DownloadCloud, RefreshCw, WifiOff } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardHeader } from '@/components/ui/card';
import { Spinner } from '@/components/ui/spinner';
import { useOfflineInbox } from '@/hooks/use-offline-inbox';
import { formatListTimestamp } from '@/lib/format/date';

export function OfflineInbox() {
  const {
    items,
    loading,
    error,
    online,
    confirmingId,
    confirmingAll,
    refresh,
    confirm,
    confirmAll,
  } = useOfflineInbox();

  if (!online && items.length === 0) {
    return (
      <Card className="mb-4" role="status">
        <p className="flex items-center gap-2 text-[13px] text-[var(--muted)]">
          <WifiOff size={16} aria-hidden="true" />
          Estás sin conexión. Los mensajes que envíes quedarán en cola.
        </p>
      </Card>
    );
  }

  if (!loading && !error && items.length === 0) return null;

  return (
    <Card className="mb-4" aria-label="Mensajes offline">
      <CardHeader
        title={
          <span className="flex items-center gap-2">
            <DownloadCloud size={18} aria-hidden="true" />
            Mensajes offline
            {items.length > 0 ? <Badge tone="primary">{items.length}</Badge> : null}
          </span>
        }
        action={
          <div className="flex items-center gap-2">
            <Button
              variant="ghost"
              size="sm"
              onClick={() => void refresh()}
              loading={loading}
              aria-label="Actualizar bandeja offline"
            >
              <RefreshCw size={15} aria-hidden="true" />
            </Button>
            {items.length > 1 ? (
              <Button
                variant="secondary"
                size="sm"
                onClick={() => void confirmAll()}
                loading={confirmingAll}
              >
                Confirmar todos
              </Button>
            ) : null}
          </div>
        }
      />

      {loading && items.length === 0 ? (
        <div className="flex items-center gap-2 py-2 text-[13px] text-[var(--muted)]">
          <Spinner size={16} label="Cargando mensajes offline" />
          Cargando mensajes offline…
        </div>
      ) : null}

      {error ? (
        <p role="alert" className="mb-2 text-[13px] text-[var(--danger)]">
          {error}
        </p>
      ) : null}

      {items.length > 0 ? (
        <ul className="divide-y divide-[var(--border)]">
          {items.map(item => (
            <li key={item.id} className="flex items-center gap-3 py-2">
              <div className="min-w-0 flex-1">
                <p className="truncate text-[13px] font-medium">
                  {item.sender_username || item.sender_jid || 'Remitente desconocido'}
                </p>
                <p className="truncate text-[13px] text-[var(--muted)]">
                  {item.body || 'Adjunto'}
                </p>
                <p className="text-[11px] text-[var(--muted)]">
                  {formatListTimestamp(item.timestamp)}
                </p>
              </div>
              {online ? (
                <Button
                  variant="primary"
                  size="sm"
                  onClick={() => void confirm(item.id)}
                  loading={confirmingId === item.id}
                  disabled={confirmingAll}
                  icon={<Check size={14} aria-hidden="true" />}
                >
                  Confirmar
                </Button>
              ) : (
                <Badge tone="warning">Sin conexión</Badge>
              )}
            </li>
          ))}
        </ul>
      ) : null}
    </Card>
  );
}
