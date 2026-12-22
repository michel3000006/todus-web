import { Search, Users, ChevronRight } from 'lucide-react';
import { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { useContacts, useContactSearch, usePrefetchContacts } from '@/hooks/use-contacts';
import { Input } from '@/components/ui/input';
import { Avatar } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { PageBody, PageHeader } from '@/components/layout/page-header';
import { EmptyState, LoadingState } from '@/components/ui/states';
import { VirtualList } from '@/components/ui/virtual-list';
import { es } from '@/locales/es';
import { dbEvents } from '@/lib/db/events';
import { contactsRepo } from '@/lib/db/repositories/contacts';
import type { ContactRecord } from '@/lib/db/schema';
import { formatPhone } from '@/lib/format/phone';
import { presenceLabel } from '@/lib/format/presence';
import { logger } from '@/lib/logger';
import { saveContactDtos } from '@/lib/profiles/contact-profiles';

function PresenceIndicator({
  show,
  status,
  isBlocked,
}: {
  show: ContactRecord['presence'];
  status: string | null;
  isBlocked: boolean;
}) {
  if (isBlocked) return <Badge className="text-[11px]">Bloqueado</Badge>;
  const colors: Record<string, string> = {
    chat: 'bg-[var(--success)]',
    online: 'bg-[var(--success)]',
    away: 'bg-[var(--warning)]',
    xa: 'bg-[var(--muted)]',
    dnd: 'bg-[var(--danger)]',
    offline: 'bg-[var(--border)]',
    unknown: 'bg-[var(--border)]',
  };
  return (
    <span className="flex items-center gap-1.5">
      <span
        className={`h-2 w-2 shrink-0 rounded-full ${colors[show] || colors.unknown}`}
        aria-hidden="true"
      />
      <span className="truncate text-[12px] text-[var(--muted)]">
        {presenceLabel(show, status)}
      </span>
    </span>
  );
}

function ContactItem({ contact, onClick }: { contact: ContactRecord; onClick: () => void }) {
  const username = contact.username || contact.jid.split('@')[0] || '';
  const phone = /^53\d{8}$/.test(username) ? formatPhone(username) : username;
  const displayName = contact.name || contact.alias || phone || contact.jid;
  const alias =
    contact.alias && contact.alias !== displayName ? contact.alias : null;
  const avatarUrl = contact.avatarUrl || contact.avatarThumbUrl || null;

  return (
    <button
      onClick={onClick}
      className="flex items-center gap-3 px-3 py-2.5 hover:bg-[var(--surface-2)] cursor-pointer w-full border-b border-[var(--border)] last:border-0"
    >
      <div className="flex-shrink-0">
        <Avatar url={avatarUrl} name={displayName} jid={contact.jid} size={40} />
      </div>
      <div className="flex-1 min-w-0 flex flex-col gap-0.5">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="font-medium truncate">{displayName}</span>
          {alias ? (
            <span className="truncate text-[12px] text-[var(--muted)]">({alias})</span>
          ) : null}
          {contact.official ? (
            <Badge tone="primary" className="text-[10px]">
              Oficial
            </Badge>
          ) : null}
          {contact.todusId ? (
            <Badge className="text-[10px]">toDus: {contact.todusId}</Badge>
          ) : null}
        </div>
        <div className="flex items-center gap-2 text-[12px] text-[var(--muted)]">
          <span className="truncate">{phone}</span>
          {contact.exists === false ? (
            <Badge tone="warning" className="text-[10px]">
              Cuenta no encontrada
            </Badge>
          ) : (
            <PresenceIndicator
              show={contact.presence}
              status={contact.presenceText}
              isBlocked={contact.isBlocked}
            />
          )}
        </div>
        {contact.bio ? (
          <p className="truncate text-[12px] text-[var(--muted)]">{contact.bio}</p>
        ) : null}
      </div>
      <div className="flex-shrink-0 ml-auto">
        <ChevronRight size={16} className="text-[var(--muted)]" />
      </div>
    </button>
  );
}

export default function ContactsPage() {
  const navigate = useNavigate();
  const [searchQuery, setSearchQuery] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const [localContacts, setLocalContacts] = useState<ContactRecord[]>([]);
  const [localLoading, setLocalLoading] = useState(true);
  const savedRosterRef = useRef('');

  usePrefetchContacts();

  const { data, isLoading, error, refetch } = useContacts(50, 0);
  const { results: searchResults, loading: searchLoading } = useContactSearch(debouncedQuery);

  const loadLocalContacts = async () => {
    try {
      const all = await contactsRepo.getAll();
      setLocalContacts(all);
    } catch (err) {
      logger.warn('No se pudieron leer los contactos locales', { error: String(err) });
      setLocalContacts([]);
    } finally {
      setLocalLoading(false);
    }
  };

  useEffect(() => {
    void loadLocalContacts();
    const unsub = dbEvents.on('contacts:changed', () => {
      void loadLocalContacts();
    });
    return () => unsub();
  }, []);

  // El roster enriquecido del BFF se guarda en IndexedDB para chats y cabecera.
  useEffect(() => {
    const items = data?.items ?? [];
    if (items.length === 0) return;
    const signature = JSON.stringify(
      items.map(item => [
        item.jid,
        item.username,
        item.name,
        item.alias,
        item.bio,
        item.avatar_url,
        item.avatar_thumb_url,
        item.todus_id,
        item.official,
        item.exists,
        item.presence,
        item.presence_text,
        item.is_blocked,
      ]),
    );
    if (signature === savedRosterRef.current) return;
    savedRosterRef.current = signature;
    void saveContactDtos(items).catch(err => {
      logger.warn('No se pudieron guardar los contactos del roster', { error: String(err) });
    });
  }, [data]);

  // Debounce search
  useEffect(() => {
    const timer = setTimeout(() => setDebouncedQuery(searchQuery), 300);
    return () => clearTimeout(timer);
  }, [searchQuery]);

  const contacts = debouncedQuery ? searchResults : localContacts;
  const loading = debouncedQuery ? searchLoading : localLoading && isLoading && localContacts.length === 0;
  const showError = Boolean(error) && contacts.length === 0 && !debouncedQuery;

  const handleContactClick = (jid: string) => {
    navigate(`/chats/${encodeURIComponent(jid)}`);
  };

  if (loading) return <LoadingState label={es.app.loading} />;

  if (showError) {
    return (
      <>
        <PageHeader title={es.nav.contacts} description={es.pages.contacts} />
        <PageBody>
          <EmptyState
            icon={Users}
            title="Error cargando contactos"
            description={String(error)}
            action={<button type="button" onClick={() => refetch()}>{es.app.retry}</button>}
          />
        </PageBody>
      </>
    );
  }

  return (
    <>
      <PageHeader
        title={es.nav.contacts}
        description={es.pages.contacts}
        actions={
          <Input
            label="Buscar contactos"
            value={searchQuery}
            onChange={e => setSearchQuery(e.target.value)}
            leading={<Search size={16} className="text-[var(--muted)]" />}
            className="max-w-xs"
          />
        }
      />
      <PageBody>
        <div className="flex-1 min-h-[400px]">
          {contacts.length === 0 ? (
            <EmptyState
              icon={Users}
              title={debouncedQuery ? 'Sin coincidencias' : 'Sin contactos'}
              description={debouncedQuery
                ? 'No se encontraron contactos que coincidan con la búsqueda.'
                : 'El roster está vacío o no se pudo cargar. Los contactos de tus chats aparecerán aquí.'}
              action={!debouncedQuery ? <button type="button" onClick={() => refetch()}>{es.app.retry}</button> : undefined}
            />
          ) : (
            <VirtualList
              items={contacts}
              itemHeight={84}
              containerHeight={500}
              getKey={(c: ContactRecord) => c.jid}
              renderItem={(contact: ContactRecord) => (
                <ContactItem
                  key={contact.jid}
                  contact={contact}
                  onClick={() => handleContactClick(contact.jid)}
                />
              )}
            />
          )}
        </div>
      </PageBody>
    </>
  );
}
