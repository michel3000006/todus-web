import { useState, useEffect } from 'react';
import { PageBody, PageHeader } from '@/components/layout/page-header';
import { Button } from '@/components/ui/button';
import { Card, CardHeader } from '@/components/ui/card';
import { blocksApi } from '@/lib/api/blocks';
import { logger } from '@/lib/logger';
import { es } from '@/locales/es';

function BlockedRow({
  item,
  onUnblock,
}: {
  item: { username: string | null; jid: string | null; display_name: string | null; blocked_at: string | null };
  onUnblock: (jid: string) => void;
}) {
  const [removing, setRemoving] = useState(false);

  const handleUnblock = async () => {
    if (!item.jid) return;
    setRemoving(true);
    try {
      await blocksApi.unblock(item.jid);
      onUnblock(item.jid);
    } catch (error) {
      logger.error('No se pudo desbloquear', { error: String(error), jid: item.jid });
    } finally {
      setRemoving(false);
    }
  };

  return (
    <div className="flex items-center justify-between gap-3 border-b border-[var(--border)] py-3 last:border-0">
      <div>
        <span className="text-[13px] font-medium block">
          {item.display_name || item.username || item.jid?.split('@')[0] || 'Desconocido'}
        </span>
        <span className="text-[12px] text-[var(--muted)] block">{item.jid}</span>
      </div>
      <Button
        type="button"
        size="sm"
        variant="danger"
        disabled={removing}
        onClick={() => handleUnblock()}
      >
        {removing ? 'Desbloqueando…' : 'Desbloquear'}
      </Button>
    </div>
  );
}

export default function BlocksPage() {
  const [blocked, setBlocked] = useState<{
    items: { username: string | null; jid: string | null; display_name: string | null; blocked_at: string | null }[];
    total: number;
  } | null>(null);
  const [newBlockJid, setNewBlockJid] = useState('');
  const [blocking, setBlocking] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    blocksApi
      .list()
      .then(setBlocked)
      .catch((err) => {
        logger.warn('No se pudo cargar bloqueados', { error: String(err) });
      });
  }, []);

  const handleBlock = async () => {
    const jid = newBlockJid.trim();
    if (!jid) return;
    setBlocking(true);
    try {
      await blocksApi.block({ jid });
      setNewBlockJid('');
      setBlocked((prev) =>
        prev
          ? {
              ...prev,
              items: [
                ...prev.items,
                {
                  username: jid.split('@')[0] ?? null,
                  jid: jid.includes('@') ? jid : `${jid}@im.todus.cu`,
                  display_name: null,
                  blocked_at: null,
                },
              ],
              total: prev.total + 1,
            }
          : prev,
      );
    } catch (error) {
      logger.error('No se pudo bloquear', { error: String(error), jid });
    } finally {
      setBlocking(false);
    }
  };

  const handleUnblock = (jid: string) => {
    setBlocked((prev) =>
      prev
        ? {
            ...prev,
            items: prev.items.filter((i) => i.jid !== jid),
            total: prev.total - 1,
          }
        : prev,
    );
  };

  if (!blocked) {
    return (
      <>
        <PageHeader title={es.settings.blocked} description={es.settings.blocked_desc} />
        <PageBody>
          <div className="flex items-center justify-center py-20">
            <div className="flex flex-col items-center gap-3">
              <div className="h-8 w-8 rounded-full border-2 border-[var(--border)] border-[var(--primary)]" />
              <p className="text-[13px] text-[var(--muted)]">Cargando bloqueados…</p>
            </div>
          </div>
        </PageBody>
      </>
    );
  }

  return (
    <>
      <PageHeader
        title={es.settings.blocked}
        description={es.settings.blocked_desc}
        actions={
          <Button
            type="button"
            onClick={() => setSaving(!saving)}
            className="px-4"
          >
            {saving ? 'Ocultar form' : 'Bloquear contacto'}
          </Button>
        }
      />
      <PageBody>
        <div className="grid gap-4 md:grid-cols-2">
          {saving && (
            <Card>
              <CardHeader title="Bloquear contacto" />
              <div className="flex gap-2">
                <input
                  type="text"
                  autoComplete="off"
                  placeholder="JID o teléfono"
                  value={newBlockJid}
                  onChange={(e) => setNewBlockJid(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') handleBlock();
                  }}
                  className="flex-1 px-3 py-2 rounded-lg border border-[var(--border)] bg-[var(--surface-2)] focus:outline-none focus:ring-2 focus:ring-[var(--primary)] text-[13px]"
                />
                <Button
                  type="button"
                  onClick={handleBlock}
                  disabled={blocking || !newBlockJid.trim()}
                  className="px-4"
                >
                  {blocking ? 'Bloqueando…' : 'Bloquear'}
                </Button>
              </div>
              <p className="mt-2 text-[12px] text-[var(--muted)]">
                Introduce el JID completo o el teléfono (8 dígitos). El contacto bloqueado no podrá enviarte mensajes ni verte en línea.
              </p>
            </Card>
          )}

          <Card>
            <CardHeader title={es.settings.blocked_list} />
            {blocked.items.length === 0 ? (
              <p className="text-[13px] text-[var(--muted)] text-center py-8">
                No hay contactos bloqueados.
              </p>
            ) : (
              blocked.items.map((item) => (
                <BlockedRow key={item.jid} item={item} onUnblock={handleUnblock} />
              ))
            )}
            <p className="mt-3 text-[12px] text-[var(--muted)]">
              Total bloqueados: {blocked.total}
            </p>
          </Card>
        </div>
      </PageBody>
    </>
  );
}
