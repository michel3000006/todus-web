import { useEffect, useMemo, useState } from 'react';
import { useParams } from 'react-router-dom';
import { BadgeCheck, RefreshCw } from 'lucide-react';
import { PageBody, PageHeader } from '@/components/layout/page-header';
import { EmptyState } from '@/components/ui/states';
import { Button } from '@/components/ui/button';
import { Card, CardHeader } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { certifiedApi, type CertifiedDTO } from '@/lib/api/certified';
import { messageForError } from '@/lib/api/errors';
import { useSessionStore } from '@/stores/session';
import { toast } from '@/stores/ui';

export default function CertifiedPage() {
  const { uid } = useParams<{ uid: string }>();
  const features = useSessionStore(state => state.features);
  const [items, setItems] = useState<CertifiedDTO[]>([]);
  const [loading, setLoading] = useState(false);
  const [acting, setActing] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState(uid ?? '');

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      // No endpoint de detalle: se lista y filtra localmente (paginado simple).
      const limit = 100;
      let offset = 0;
      const all: CertifiedDTO[] = [];
      for (let page = 0; page < 10; page += 1) {
        const res = await certifiedApi.list(limit, offset);
        all.push(...(res.items ?? []));
        if (res.next_offset == null || res.items.length === 0) break;
        offset = res.next_offset;
      }
      setItems(all);
    } catch (err) {
      setError(messageForError(err));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (features.certified) void load();
  }, [features.certified]);

  useEffect(() => {
    if (uid) setQuery(uid);
  }, [uid]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return items;
    return items.filter(item =>
      [item.uid, item.name, item.description ?? ''].some(v => v.toLowerCase().includes(q)),
    );
  }, [items, query]);

  const selected = useMemo(() => {
    if (!uid) return null;
    return items.find(i => i.uid === uid) ?? null;
  }, [items, uid]);

  const toggleSubscription = async (item: CertifiedDTO) => {
    setActing(item.uid);
    try {
      if (item.subscribed) {
        await certifiedApi.unsubscribe(item.uid);
        toast('success', 'Suscripción cancelada.');
      } else {
        await certifiedApi.subscribe(item.uid);
        toast('success', 'Suscripción activada.');
      }
      setItems(prev => prev.map(p => (p.uid === item.uid ? { ...p, subscribed: !p.subscribed } : p)));
    } catch (err) {
      toast('error', messageForError(err));
    } finally {
      setActing(null);
    }
  };

  return (
    <>
      <PageHeader title="Cuentas certificadas" description={uid ? `Detalle/consulta: ${uid}` : 'Directorio de cuentas certificadas.'} />
      <PageBody>
        {!features.certified ? (
          <EmptyState
            icon={BadgeCheck}
            title="Cuentas certificadas no disponibles"
            description="La cuenta no tiene habilitada la función de cuentas certificadas (flag certified=false)."
          />
        ) : (
          <div className="space-y-4">
            {uid && !loading && !error && !selected ? (
              <Card>
                <div className="p-4">
                  <p className="text-[13px] font-medium">Cuenta no encontrada en el listado cargado</p>
                  <p className="mt-1 text-[12px] text-[var(--muted)]">
                    No existe endpoint de detalle por UID. Se buscó en las primeras páginas del directorio.
                  </p>
                </div>
              </Card>
            ) : null}

            <Card>
              <CardHeader title="Buscar" />
              <div className="space-y-3">
                <Input
                  label="Nombre o UID"
                  placeholder="Buscar cuenta certificada…"
                  value={query}
                  onChange={e => setQuery(e.target.value)}
                />
                <div className="flex gap-2">
                  <Button type="button" variant="secondary" onClick={() => void load()} disabled={loading}>
                    <RefreshCw size={14} className="mr-1" />
                    {loading ? 'Cargando…' : 'Recargar'}
                  </Button>
                </div>
              </div>
            </Card>

            <Card>
              <CardHeader title="Resultados" />
              {loading ? (
                <p className="text-[13px] text-[var(--muted)]">Cargando cuentas certificadas…</p>
              ) : error ? (
                <p className="text-[13px] text-[var(--danger)]">{error}</p>
              ) : filtered.length === 0 ? (
                <EmptyState
                  icon={BadgeCheck}
                  title="Sin resultados"
                  description="No se encontraron cuentas certificadas con ese filtro."
                />
              ) : (
                <ul className="divide-y divide-[var(--border)]">
                  {filtered.map(item => (
                    <li key={item.uid} className="py-3 flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <p className="text-[13px] font-medium truncate">{item.name || item.uid}</p>
                          {item.verified ? <span className="text-[11px] text-[var(--accent)]">Verificada</span> : null}
                        </div>
                        <p className="text-[12px] text-[var(--muted)] truncate">{item.uid}</p>
                        {item.description ? (
                          <p className="mt-1 text-[12px] text-[var(--muted)]">{item.description}</p>
                        ) : null}
                      </div>
                      <Button
                        type="button"
                        size="sm"
                        variant={item.subscribed ? 'secondary' : 'primary'}
                        disabled={acting === item.uid}
                        onClick={() => void toggleSubscription(item)}
                      >
                        {acting === item.uid ? '...' : item.subscribed ? 'Suscrito' : 'Suscribirse'}
                      </Button>
                    </li>
                  ))}
                </ul>
              )}
            </Card>
          </div>
        )}
      </PageBody>
    </>
  );
}
