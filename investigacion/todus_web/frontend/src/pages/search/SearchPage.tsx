import { useState, useEffect, useMemo } from 'react';
import { Link } from 'react-router-dom';
import { PageBody, PageHeader } from '@/components/layout/page-header';
import { Button } from '@/components/ui/button';
import { Card, CardHeader } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Avatar } from '@/components/ui/avatar';
import { Search, User, MessageCircle, Clock, X } from 'lucide-react';
import { contactsRepo } from '@/lib/db/repositories/contacts';
import { messagesRepo } from '@/lib/db/repositories/messages';
import { useDebounce } from '@/lib/hooks/use-debounce';
import type { ContactRecord } from '@/lib/db/schema';
import type { MessageRecord } from '@/lib/db/schema';

interface SearchResult {
  kind: 'contact' | 'message';
  contact?: ContactRecord;
  message?: MessageRecord;
  jid?: string;
  title: string;
  subtitle: string;
  avatar?: string | null;
  timestamp?: string;
}

export default function SearchPage() {
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<'all' | 'contacts' | 'messages'>('all');
  const [results, setResults] = useState<SearchResult[]>([]);
  const [loading, setLoading] = useState(false);
  const debouncedQuery = useDebounce(query, 250);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);

    (async () => {
      if (!debouncedQuery || debouncedQuery.length < 2) {
        if (!cancelled) {
          setResults([]);
          setLoading(false);
        }
        return;
      }

      let contacts: ContactRecord[] = [];
      let messages: MessageRecord[] = [];

      if (filter === 'all' || filter === 'contacts') {
        contacts = await contactsRepo.search(debouncedQuery);
      }

      if (filter === 'all' || filter === 'messages') {
        messages = await messagesRepo.search(debouncedQuery);
      }

      if (cancelled) return;

      const mapped: SearchResult[] = [];

      for (const c of contacts) {
        mapped.push({
          kind: 'contact',
          contact: c,
          title: (c.name ?? c.alias ?? c.username ?? (c.jid ?? '').split('@')[0]) || 'Sin nombre',
          subtitle: [c.alias && c.alias !== c.name ? c.alias : null, c.bio, c.jid]
            .filter(Boolean)
            .join(' · '),
          avatar: c.avatarUrl ?? c.avatarThumbUrl ?? null,
          jid: c.jid,
          timestamp: c.updatedAt,
        });
      }

      for (const m of messages) {
        const contactName = m.senderUsername || m.senderJid?.split('@')[0] || 'Desconocido';
        const directionLabel = m.direction === 'incoming' ? 'Recibido' : 'Enviado';
        mapped.push({
          kind: 'message',
          message: m,
          title: m.body || '[sin texto]',
          subtitle: `${contactName} • ${directionLabel}`,
          jid: m.conversationJid,
          timestamp: m.timestamp,
        });
      }

      mapped.sort((a, b) => {
        const ta = a.timestamp ? new Date(a.timestamp).getTime() : 0;
        const tb = b.timestamp ? new Date(b.timestamp).getTime() : 0;
        return tb - ta;
      });

      if (!cancelled) {
        setResults(mapped);
        setLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [debouncedQuery, filter]);

  const filteredResults = useMemo(() => {
    if (filter === 'all') return results;
    const kind = filter === 'contacts' ? 'contact' : 'message';
    return results.filter(r => r.kind === kind);
  }, [results, filter]);

  return (
    <>
      <PageHeader
        title="Búsqueda"
        description="Busca en contactos y mensajes locales."
        actions={
          <Button type="button" variant="secondary" size="sm" onClick={() => setQuery('')} disabled={!query}>
            <X size={16} /> Limpiar
          </Button>
        }
      />
      <PageBody>
        <div className="grid gap-4 md:grid-cols-12">
          <div className="md:col-span-12 lg:col-span-4">
            <Card>
              <div className="p-4">
                <h3 className="text-[13px] font-semibold mb-3">Buscar</h3>
                <div className="relative">
                  <Search className="absolute left-3 top-3 h-4 w-4 text-[var(--muted)]" />
                  <Input
                    label="Buscar"
                    placeholder="Buscar contactos y mensajes…"
                    value={query}
                    onChange={e => setQuery(e.target.value)}
                    className="pl-10"
                    hideLabel
                  />
                </div>
                <div className="mt-3 flex gap-2">
                  <Button
                    type="button"
                    variant={filter === 'all' ? 'secondary' : 'ghost'}
                    size="sm"
                    onClick={() => setFilter('all')}
                  >
                    <Clock size={14} className="mr-1" /> Todo
                  </Button>
                  <Button
                    type="button"
                    variant={filter === 'contacts' ? 'secondary' : 'ghost'}
                    size="sm"
                    onClick={() => setFilter('contacts')}
                  >
                    <User size={14} className="mr-1" /> Contactos
                  </Button>
                  <Button
                    type="button"
                    variant={filter === 'messages' ? 'secondary' : 'ghost'}
                    size="sm"
                    onClick={() => setFilter('messages')}
                  >
                    <MessageCircle size={14} className="mr-1" /> Mensajes
                  </Button>
                </div>
              </div>
            </Card>

            {loading && (
              <div className="mt-4 flex items-center justify-center py-8">
                <span className="text-[12px] text-[var(--muted)]">Buscando…</span>
              </div>
            )}

            {!loading && query.length > 0 && debouncedQuery && results.length === 0 && (
              <div className="mt-4 text-center py-8">
                <p className="text-[13px] text-[var(--muted)]">No se encontraron resultados.</p>
              </div>
            )}
          </div>

          <div className="md:col-span-12 lg:col-span-8">
            <Card>
              <CardHeader title={filter === 'all' ? 'Resultados' : filter === 'contacts' ? 'Contactos' : 'Mensajes'} />
              <div className="p-4 space-y-2">
                <p className="text-[12px] text-[var(--muted)]">
                  {filteredResults.length} resultado{filteredResults.length !== 1 ? 's' : ''}
                </p>
                <div className="space-y-2">
                  {filteredResults.map(r => {
                    const targetJid = r.jid ?? r.contact?.jid ?? r.message?.conversationJid;
                    const href = targetJid ? `/chats/${encodeURIComponent(targetJid)}` : undefined;
                    const content = (
                      <>
                        {r.kind === 'contact' ? (
                          <Avatar
                            url={r.avatar}
                            name={r.title}
                            jid={r.jid}
                            size={32}
                          />
                        ) : (
                          <div className="h-8 w-8 rounded-full bg-[var(--surface-2)] flex-shrink-0 flex items-center justify-center">
                            <MessageCircle size={20} className="text-[var(--muted)]" />
                          </div>
                        )}
                        <div className="flex-1 min-w-0">
                          <p className="text-[13px] font-medium truncate">{r.title}</p>
                          <p className="text-[11px] text-[var(--muted)] truncate">{r.subtitle}</p>
                          {r.timestamp && (
                            <p className="text-[10px] text-[var(--muted)] mt-0.5">
                              {new Date(r.timestamp).toLocaleDateString('es-ES', {
                                day: 'numeric',
                                month: 'short',
                                hour: '2-digit',
                                minute: '2-digit',
                              })}
                            </p>
                          )}
                        </div>
                      </>
                    );
                    const className =
                      'flex items-start gap-3 p-3 rounded-lg border border-[var(--border)] hover:bg-[var(--surface-2)] transition-colors';
                    return href ? (
                      <Link
                        key={`${r.kind}-${r.jid ?? r.message?.id ?? r.timestamp ?? ''}`}
                        to={href}
                        className={className}
                      >
                        {content}
                      </Link>
                    ) : (
                      <div
                        key={`${r.kind}-${r.jid ?? r.message?.id ?? r.timestamp ?? ''}`}
                        className={className}
                      >
                        {content}
                      </div>
                    );
                  })}
                </div>
              </div>
            </Card>
          </div>
        </div>
      </PageBody>
    </>
  );
}
