import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Activity, MessageCircle, RefreshCw, UsersRound, WifiOff } from 'lucide-react';
import { Link } from 'react-router-dom';
import { PageBody, PageHeader } from '@/components/layout/page-header';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardHeader } from '@/components/ui/card';
import { ErrorState } from '@/components/ui/states';
import { authApi, sessionApi } from '@/lib/api/auth';
import { messageForError } from '@/lib/api/errors';
import type { SessionStatusDTO } from '@/lib/api/types';
import { formatPhone } from '@/lib/format/phone';
import { es } from '@/locales/es';
import { useSessionStore } from '@/stores/session';
import { toast } from '@/stores/ui';

const FEATURE_LABELS: Record<string, string> = {
  channels: 'Canales',
  status_read: 'Leer estados',
  status_publish: 'Publicar estados',
  calls: 'Llamadas',
  dev_console: 'Consola dev',
  catalog: 'Catálogo',
  catalog_write: 'Escribir catálogo',
  nearby: 'Cercanía',
  certified: 'Tarjetas certified',
  sticker_packs: 'Stickers',
  linked_devices: 'Dispositivos',
  raw_messages: 'Mensajes raw',
  roster_write: 'Editar contactos',
  blocks_write: 'Gestionar bloqueos',
};

function StatusRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between gap-3 border-b border-[var(--border)] py-2 last:border-0">
      <span className="text-[13px] text-[var(--muted)]">{label}</span>
      <span className="text-[13px] font-medium">{value}</span>
    </div>
  );
}

export default function DashboardPage() {
  const account = useSessionStore(state => state.account);
  const features = useSessionStore(state => state.features);
  const session = useSessionStore(state => state.session);
  const setSession = useSessionStore(state => state.setSession);
  const queryClient = useQueryClient();

  const health = useQuery({
    queryKey: ['health'],
    queryFn: authApi.health,
    staleTime: 30_000,
    retry: 2,
  });

  const sessionQuery = useQuery({
    queryKey: ['session'],
    queryFn: sessionApi.info,
    staleTime: 10_000,
    retry: 1,
  });

  const ping = useMutation({
    mutationFn: sessionApi.ping,
    onSuccess: result => {
      const current = useSessionStore.getState().session;
      if (current) setSession({ ...current, last_ping_ms: result.latency_ms });
      toast('success', `Ping: ${result.latency_ms ?? '—'} ms`);
      void queryClient.invalidateQueries({ queryKey: ['session'] });
    },
    onError: error => toast('error', messageForError(error)),
  });

  const reconnect = useMutation({
    mutationFn: sessionApi.reconnect,
    onSuccess: result => {
      setSession({ ...(useSessionStore.getState().session ?? {}), status: result.status } as SessionStatusDTO);
      toast('success', 'Sesión XMPP recreada.');
      void queryClient.invalidateQueries({ queryKey: ['session'] });
    },
    onError: error => toast('error', messageForError(error)),
  });

  const current = sessionQuery.data ?? session;
  const connected = current?.status === 'connected';

  return (
    <>
      <PageHeader
        title={`Hola${account?.display_name ? `, ${account.display_name}` : ''}`}
        description={
          account ? `${formatPhone(account.username)} · ${account.jid}` : 'Sesión sin cuenta'
        }
        actions={
          <>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => ping.mutate()}
              loading={ping.isPending}
            >
              {es.session.ping}
            </Button>
            <Button
              size="sm"
              onClick={() => reconnect.mutate()}
              loading={reconnect.isPending}
              icon={<RefreshCw size={15} aria-hidden="true" />}
            >
              {es.session.reconnect}
            </Button>
          </>
        }
      />

      <PageBody>
        {health.isError ? (
          <Card className="mb-4 border-[var(--warning)]">
            <div className="flex items-start gap-3">
              <WifiOff className="mt-0.5 text-[var(--warning)]" size={20} aria-hidden="true" />
              <div className="min-w-0 flex-1">
                <p className="text-[14px] font-medium">Despertando servidor…</p>
                <p className="mt-0.5 text-[13px] text-[var(--muted)]">
                  {messageForError(health.error)} Render puede tardar en arrancar.
                </p>
              </div>
              <Button variant="secondary" size="sm" onClick={() => void health.refetch()}>
                {es.app.retry}
              </Button>
            </div>
          </Card>
        ) : null}

        <div className="grid gap-4 md:grid-cols-2">
          <Card>
            <CardHeader
              title="Conexión"
              action={
                <Badge tone={connected ? 'success' : current?.status === 'error' ? 'danger' : 'warning'}>
                  {connected ? es.session.connected : (current?.status ?? es.session.connecting)}
                </Badge>
              }
            />
            <StatusRow label="Backend" value={health.data ? `OK · v${health.data.version}` : 'Comprobando…'} />
            <StatusRow
              label={es.session.lastPing}
              value={
                current?.last_ping_ms != null ? `${Math.round(current.last_ping_ms)} ms` : 'Sin datos'
              }
            />
            <StatusRow label="Recurso XMPP" value={current?.resource ?? '—'} />
            {current?.last_error ? (
              <p className="mt-2 text-[12px] text-[var(--danger)]">{current.last_error}</p>
            ) : null}
            {sessionQuery.isError ? (
              <ErrorState
                title="No se pudo leer el estado"
                message={messageForError(sessionQuery.error)}
                onRetry={() => void sessionQuery.refetch()}
              />
            ) : null}
          </Card>

          <Card>
            <CardHeader
              title="Funciones de ToDus"
              action={<Activity size={16} className="text-[var(--muted)]" aria-hidden="true" />}
            />
            <ul className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
              {Object.entries(features).map(([key, enabled]) => (
                <li key={key} className="flex items-center justify-between gap-2 text-[12px]">
                  <span className="text-[var(--muted)]">{FEATURE_LABELS[key] ?? key}</span>
                  <Badge tone={enabled ? 'success' : 'neutral'}>
                    {enabled ? 'Disponible' : 'No disponible'}
                  </Badge>
                </li>
              ))}
            </ul>
          </Card>
        </div>

        <Card className="mt-4">
          <CardHeader title="Acciones rápidas" />
          <div className="flex flex-wrap gap-2">
            <Link
              to="/chats"
              className="inline-flex items-center gap-2 rounded-lg border border-[var(--border)] px-3 py-2 text-[13px] hover:bg-[var(--surface-2)]"
            >
              <MessageCircle size={16} aria-hidden="true" /> Nuevo chat
            </Link>
            <Link
              to="/groups"
              className="inline-flex items-center gap-2 rounded-lg border border-[var(--border)] px-3 py-2 text-[13px] hover:bg-[var(--surface-2)]"
            >
              <UsersRound size={16} aria-hidden="true" /> Nuevo grupo
            </Link>
            {features.status_publish ? (
              <Link
                to="/status"
                className="inline-flex items-center gap-2 rounded-lg border border-[var(--border)] px-3 py-2 text-[13px] hover:bg-[var(--surface-2)]"
              >
                Publicar estado
              </Link>
            ) : null}
            {features.nearby ? (
              <Link
                to="/near"
                className="inline-flex items-center gap-2 rounded-lg border border-[var(--border)] px-3 py-2 text-[13px] hover:bg-[var(--surface-2)]"
              >
                Cercanía
              </Link>
            ) : null}
          </div>
        </Card>
      </PageBody>
    </>
  );
}
