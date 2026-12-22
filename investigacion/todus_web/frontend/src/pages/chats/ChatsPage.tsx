import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { MessageCircle, MessageCirclePlus } from 'lucide-react';
import { PageBody, PageHeader } from '@/components/layout/page-header';
import { OfflineInbox } from '@/components/offline/offline-inbox';
import { Avatar } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { EmptyState, LoadingState } from '@/components/ui/states';
import { dbEvents } from '@/lib/db/events';
import { contactsRepo } from '@/lib/db/repositories/contacts';
import {
  messagesRepo,
  type ConversationSummary,
} from '@/lib/db/repositories/messages';
import type { ContactRecord, MessageRecord } from '@/lib/db/schema';
import { formatListTimestamp } from '@/lib/format/date';
import { formatPhone } from '@/lib/format/phone';
import { isOnlinePresence } from '@/lib/format/presence';
import { logger } from '@/lib/logger';
import { normalizeJid, syncProfilesForJids } from '@/lib/profiles/contact-profiles';
import StartChatModal from './StartChatModal';

interface ConversationRow extends ConversationSummary {
  title: string;
  avatarUrl: string | null;
  online: boolean;
}

function bareJid(value: string): string {
  return value.split('/')[0]?.trim().toLowerCase() ?? '';
}

function messagePreview(message: MessageRecord): string {
  const body = message.body?.trim();
  const text = body || `[${message.type}]`;
  return message.direction === 'outgoing' ? `Tú: ${text}` : text;
}

export default function ChatsPage() {
  const navigate = useNavigate();
  const [startChatOpen, setStartChatOpen] = useState(false);
  const [rows, setRows] = useState<ConversationRow[]>([]);
  const [loading, setLoading] = useState(true);

  const loadConversations = useCallback(async () => {
    try {
      const [summaries, localContacts] = await Promise.all([
        messagesRepo.listConversations(),
        contactsRepo.getAll(),
      ]);
      const localMap = new Map<string, ContactRecord>(
        localContacts.map(contact => [bareJid(contact.jid), contact]),
      );
      const nextRows: ConversationRow[] = summaries.map(summary => {
        const jid = bareJid(summary.jid) || summary.jid;
        const username = jid.split('@')[0] ?? jid;
        const local = localMap.get(jid);
        const phone = /^53\d{8}$/.test(username) ? formatPhone(username) : null;
        const title = local?.name || local?.alias || phone || username;
        return {
          ...summary,
          jid,
          title,
          avatarUrl: local?.avatarUrl || local?.avatarThumbUrl || null,
          online: isOnlinePresence(local?.presence ?? 'unknown'),
        };
      });
      setRows(nextRows);

      // Cargar alias, foto, bio y toDus ID de todos los chats directos.
      const directJids = nextRows
        .map(row => normalizeJid(row.jid))
        .filter(jid => jid && !jid.includes('@muclight.'));
      if (directJids.length > 0) {
        void syncProfilesForJids(directJids).catch(error => {
          logger.warn('No se pudieron actualizar los perfiles de los chats', {
            error: String(error),
          });
        });
      }
    } catch (error) {
      logger.warn('No se pudieron cargar las conversaciones', { error: String(error) });
      setRows([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    setLoading(true);
    void loadConversations();
  }, [loadConversations]);

  useEffect(() => {
    const refresh = () => {
      void loadConversations();
    };
    const unsubConversations = dbEvents.on('conversations:changed', refresh);
    const unsubContacts = dbEvents.on('contacts:changed', refresh);
    return () => {
      unsubConversations();
      unsubContacts();
    };
  }, [loadConversations]);

  const handleStart = (jid: string) => {
    setStartChatOpen(false);
    navigate(`/chats/${encodeURIComponent(jid)}`);
  };

  return (
    <>
      <PageHeader
        title="Chats"
        description="Conversaciones directas y grupos."
        actions={
          <Button
            size="sm"
            icon={<MessageCirclePlus size={16} />}
            onClick={() => setStartChatOpen(true)}
          >
            Iniciar chat
          </Button>
        }
      />
      <PageBody>
        <OfflineInbox />
        {loading && rows.length === 0 ? (
          <LoadingState label="Cargando conversaciones…" />
        ) : rows.length === 0 ? (
          <EmptyState
            icon={MessageCircle}
            title="Aún no hay conversaciones"
            description="Pulsa «Iniciar chat» y escribe un número de teléfono para abrir una conversación. Los mensajes nuevos de cualquier número aparecerán aquí automáticamente."
          />
        ) : (
          <ul
            aria-label="Lista de conversaciones"
            className="overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--surface)] divide-y divide-[var(--border)]"
          >
            {rows.map(row => (
              <li key={row.jid}>
                <Link
                  to={`/chats/${encodeURIComponent(row.jid)}`}
                  data-jid={row.jid}
                  className="flex items-center gap-3 px-3 py-3 transition-colors hover:bg-[var(--surface-2)] focus:bg-[var(--surface-2)] focus:outline-none"
                >
                  <div className="relative shrink-0">
                    <Avatar
                      url={row.avatarUrl}
                      name={row.title}
                      jid={row.jid}
                      size={44}
                    />
                    {row.online ? (
                      <span
                        aria-label="En línea"
                        className="absolute bottom-0 right-0 h-3 w-3 rounded-full border-2 border-[var(--surface)] bg-[var(--success)]"
                      />
                    ) : null}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <p
                        className={`truncate text-[14px] ${
                          row.unreadCount > 0
                            ? 'font-semibold text-[var(--text)]'
                            : 'font-medium'
                        }`}
                      >
                        {row.title}
                      </p>
                      <span className="shrink-0 text-[11px] text-[var(--muted)]">
                        {formatListTimestamp(row.lastMessageAt)}
                      </span>
                    </div>
                    <div className="mt-0.5 flex items-center justify-between gap-2">
                      <p className="truncate text-[13px] text-[var(--muted)]">
                        {messagePreview(row.lastMessage)}
                      </p>
                      {row.unreadCount > 0 ? (
                        <span
                          aria-label={`${row.unreadCount} mensajes sin leer`}
                          className="inline-flex min-w-5 shrink-0 items-center justify-center rounded-full bg-[var(--primary)] px-1.5 py-0.5 text-[11px] font-semibold leading-none text-white"
                        >
                          {row.unreadCount > 99 ? '99+' : row.unreadCount}
                        </span>
                      ) : null}
                    </div>
                  </div>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </PageBody>
      {startChatOpen ? (
        <StartChatModal onClose={() => setStartChatOpen(false)} onStart={handleStart} />
      ) : null}
    </>
  );
}
