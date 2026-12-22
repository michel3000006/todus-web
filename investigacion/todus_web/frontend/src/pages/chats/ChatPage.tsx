import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  AlertCircle,
  ArrowLeft,
  Bell,
  BellOff,
  Check,
  CheckCheck,
  Clock,
  MessageCircle,
  Send,
  XCircle,
} from 'lucide-react';
import { PageBody, PageHeader } from '@/components/layout/page-header';
import { Avatar } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { LoadingState } from '@/components/ui/states';
import { messageForError } from '@/lib/api/errors';
import { messagesApi as receiptsApi } from '@/lib/api/contacts';
import { messagesApi } from '@/lib/api/messages';
import { dbEvents } from '@/lib/db/events';
import { contactsRepo } from '@/lib/db/repositories/contacts';
import { messagesRepo } from '@/lib/db/repositories/messages';
import type { ContactRecord, MessageRecord } from '@/lib/db/schema';
import { formatPhone } from '@/lib/format/phone';
import { PRESENCE_LABELS } from '@/lib/format/presence';
import { syncProfilesForJids } from '@/lib/profiles/contact-profiles';
import { logger } from '@/lib/logger';
import {
  initNotifications,
  isChatMuted,
  setUnreadCount,
  toggleChatMute,
} from '@/lib/notifications';
import { useRealtime } from '@/lib/realtime/use-realtime';
import { toast } from '@/stores/ui';

const BACK_PATH = '/chats';

function decodeParam(value: string | undefined): string {
  if (!value) return '';
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

function bareJid(value: string): string {
  return value.split('/')[0]?.trim().toLowerCase() ?? '';
}

function DeliveryIcon({ state }: { state: MessageRecord['state'] }) {
  if (state === 'queued' || state === 'sending') {
    return <Clock size={12} aria-label="Enviando" />;
  }
  if (state === 'failed') {
    return <AlertCircle size={12} aria-label="Error al enviar" />;
  }
  if (state === 'cancelled') {
    return <XCircle size={12} aria-label="Cancelado" />;
  }
  if (state === 'read') {
    return <CheckCheck size={12} aria-label="Leído" />;
  }
  if (state === 'delivered') {
    return <CheckCheck size={12} aria-label="Entregado" />;
  }
  return <Check size={12} aria-label="Enviado" />;
}

function MessageBubble({ message, isOwn }: { message: MessageRecord; isOwn: boolean }) {
  const date = new Date(message.timestamp);
  const time = Number.isNaN(date.getTime())
    ? ''
    : date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

  return (
    <div className={`flex ${isOwn ? 'justify-end' : 'justify-start'}`}>
      <div
        className={`max-w-[82%] rounded-2xl px-3 py-2 ${
          isOwn
            ? 'rounded-br-md bg-[var(--primary)] text-white'
            : 'rounded-bl-md bg-[var(--surface-2)] text-[var(--text)]'
        }`}
      >
        {message.body ? (
          <p className="whitespace-pre-wrap break-words text-[13px] leading-relaxed">
            {message.body}
          </p>
        ) : (
          <p className={`text-[13px] italic ${isOwn ? 'text-white/75' : 'text-[var(--muted)]'}`}>
            Mensaje {message.type}
          </p>
        )}
        {message.errorMessage ? (
          <p className="mt-1 text-[11px] text-[var(--danger)]">{message.errorMessage}</p>
        ) : null}
        <div
          className={`mt-1 flex items-center justify-end gap-1 text-[10px] ${
            isOwn ? 'text-white/75' : 'text-[var(--muted)]'
          }`}
        >
          <span>{time}</span>
          {isOwn ? <DeliveryIcon state={message.state} /> : null}
        </div>
      </div>
    </div>
  );
}

export default function ChatPage() {
  const { jid: jidParam } = useParams<{ jid: string }>();
  const navigate = useNavigate();
  const contactJid = useMemo(() => bareJid(decodeParam(jidParam)), [jidParam]);
  const username = contactJid.split('@')[0] ?? '';

  const { isConnected } = useRealtime();
  const [localContact, setLocalContact] = useState<ContactRecord | null>(null);
  const [messages, setMessages] = useState<MessageRecord[]>([]);
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [loadingMessages, setLoadingMessages] = useState(true);
  const [muted, setMuted] = useState(false);
  const bottomRef = useRef<HTMLDivElement>(null);
  const acknowledgedRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    void initNotifications();
  }, []);

  useEffect(() => {
    if (!contactJid) return;
    let alive = true;
    const loadLocal = async () => {
      try {
        const contact = await contactsRepo.get(contactJid);
        if (alive) setLocalContact(contact ?? null);
      } catch (error) {
        logger.warn('No se pudo leer el contacto local', {
          jid: contactJid,
          error: String(error),
        });
      }
    };
    void loadLocal();
    const unsub = dbEvents.on('contacts:changed', () => {
      void loadLocal();
    });
    return () => {
      alive = false;
      unsub();
    };
  }, [contactJid]);

  useEffect(() => {
    if (!contactJid) return;
    void syncProfilesForJids([contactJid]).catch(error => {
      logger.warn('No se pudo cargar el perfil del contacto', {
        jid: contactJid,
        error: String(error),
      });
    });
  }, [contactJid]);

  useEffect(() => {
    if (contactJid) setMuted(isChatMuted(contactJid));
  }, [contactJid]);

  useEffect(() => {
    acknowledgedRef.current = new Set();
  }, [contactJid]);

  useEffect(() => {
    if (!contactJid) {
      setMessages([]);
      setLoadingMessages(false);
      return;
    }

    let alive = true;
    setLoadingMessages(true);
    const loadMessages = async () => {
      try {
        const items = await messagesRepo.getByConversation(contactJid, 100, 0);
        if (alive) setMessages(items);
      } catch (error) {
        logger.warn('No se pudo cargar el historial del chat', {
          jid: contactJid,
          error: String(error),
        });
        if (alive) setMessages([]);
      } finally {
        if (alive) setLoadingMessages(false);
      }
    };

    void loadMessages();
    const unsub = dbEvents.on(`messages:${contactJid}`, () => {
      void loadMessages();
    });
    return () => {
      alive = false;
      unsub();
    };
  }, [contactJid]);

  useEffect(() => {
    if (!contactJid) return;
    setUnreadCount(0);
    const unread = messages.filter(message => {
      if (
        message.conversationJid !== contactJid ||
        message.direction !== 'incoming' ||
        message.state === 'read'
      ) {
        return false;
      }
      const id = message.stanzaId || message.id;
      return !acknowledgedRef.current.has(id);
    });
    if (unread.length === 0) return;

    const ids = unread.map(message => message.stanzaId || message.id);
    for (const id of ids) acknowledgedRef.current.add(id);

    const acknowledge = async () => {
      try {
        await receiptsApi.sendReceipts(ids, 'read', contactJid);
        await messagesRepo.markRead(contactJid);
      } catch (error) {
        for (const id of ids) acknowledgedRef.current.delete(id);
        logger.warn('No se pudieron enviar los acuses de lectura', {
          jid: contactJid,
          error: String(error),
        });
      }
    };
    void acknowledge();
  }, [contactJid, messages]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ block: 'end' });
  }, [messages.length]);

  const phone = /^53\d{8}$/.test(username) ? formatPhone(username) : null;
  const displayName = localContact?.name || localContact?.alias || phone || username || 'Chat';
  const alias = localContact?.alias || null;
  const avatarUrl = localContact?.avatarUrl || localContact?.avatarThumbUrl || null;
  const todusId = localContact?.todusId || null;
  const presence = localContact?.presence ?? 'unknown';
  const presenceText = localContact?.presenceText ?? null;
  const bio = localContact?.bio || null;
  const official = localContact?.official === true;
  const exists = localContact?.exists !== false;
  const infoLine = [
    username ? `@${username}` : null,
    contactJid || null,
    phone,
  ]
    .filter(Boolean)
    .join(' · ');

  const handleSend = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const body = draft.trim();
    if (!body || !contactJid || sending) return;

    const clientId = crypto.randomUUID();
    const now = new Date().toISOString();
    const message: MessageRecord = {
      id: clientId,
      clientId,
      stanzaId: null,
      conversationJid: contactJid,
      senderJid: null,
      senderUsername: null,
      direction: 'outgoing',
      type: 'text',
      body,
      timestamp: now,
      receivedAt: now,
      state: 'sending',
      errorCode: null,
      errorMessage: null,
      replyToId: null,
      forwardedFrom: null,
      editedAt: null,
      deletedAt: null,
      reactions: [],
      mentions: [],
      metadata: {},
      rawExtension: null,
      createdAt: now,
      updatedAt: now,
    };

    setDraft('');
    setSending(true);
    try {
      await messagesRepo.save(message);
      const response = await messagesApi.send({
        to: contactJid,
        client_id: clientId,
        type: 'text',
        body,
      });
      const stanzaId =
        response.stanza_ids
          .split(',')
          .map(value => value.trim())
          .find(Boolean) ?? null;
      await messagesRepo.save({ ...message, stanzaId, state: 'sent' });
    } catch (error) {
      logger.error('Error enviando mensaje', { error: String(error) });
      const errorText = messageForError(error);
      try {
        await messagesRepo.save({
          ...message,
          state: 'failed',
          errorCode: 'SEND_FAILED',
          errorMessage: errorText,
        });
      } catch (saveError) {
        logger.warn('No se pudo guardar el mensaje fallido', {
          error: String(saveError),
        });
      }
      toast('error', `No se pudo enviar el mensaje: ${errorText}`);
    } finally {
      setSending(false);
    }
  };

  const handleToggleMute = () => {
    if (!contactJid) return;
    setMuted(toggleChatMute(contactJid));
  };

  return (
    <>
      <PageHeader
        title={displayName}
        description={`Chat directo · ${isConnected ? 'Conectado' : 'Desconectado'}`}
        actions={
          <>
            <Button
              variant="secondary"
              size="sm"
              icon={<ArrowLeft size={16} />}
              onClick={() => navigate(BACK_PATH)}
            >
              Volver
            </Button>
            <Button
              variant="ghost"
              size="sm"
              type="button"
              aria-label={muted ? 'Activar notificaciones del chat' : 'Silenciar chat'}
              title={muted ? 'Activar notificaciones del chat' : 'Silenciar chat'}
              onClick={handleToggleMute}
              className="px-2"
            >
              {muted ? <BellOff size={16} /> : <Bell size={16} />}
            </Button>
          </>
        }
      />
      <PageBody>
        <div className="flex h-[calc(100vh-220px)] min-h-[420px] flex-col overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--surface)]">
          <div className="flex items-start gap-3 border-b border-[var(--border)] p-3">
            <Avatar url={avatarUrl} name={displayName} jid={contactJid} size={44} />
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                <p className="truncate text-[14px] font-medium">{displayName}</p>
                {alias && alias !== displayName ? (
                  <span className="text-[12px] text-[var(--muted)]">({alias})</span>
                ) : null}
                {official ? <Badge tone="primary" className="text-[10px]">Oficial</Badge> : null}
              </div>
              <p className="truncate text-[12px] text-[var(--muted)]">{infoLine}</p>
              <p className="truncate text-[12px] text-[var(--muted)]">
                {presenceText || PRESENCE_LABELS[presence]}
                {todusId ? ` · toDus ID: ${todusId}` : ''}
              </p>
              {!exists ? (
                <p className="mt-0.5 text-[12px] text-[var(--warning)]">
                  Esta cuenta no existe en ToDus.
                </p>
              ) : bio ? (
                <p className="mt-0.5 line-clamp-2 text-[12px] text-[var(--muted)]">{bio}</p>
              ) : null}
            </div>
          </div>

          <div className="flex-1 overflow-y-auto p-4">
            {loadingMessages ? (
              <LoadingState label="Cargando mensajes…" />
            ) : messages.length === 0 ? (
              <div className="flex h-full flex-col items-center justify-center gap-2 text-center">
                <MessageCircle size={26} className="text-[var(--muted)]" />
                <p className="text-[14px] font-medium">Aún no hay mensajes</p>
                <p className="text-[13px] text-[var(--muted)]">
                  Escribe abajo para iniciar la conversación con {displayName}.
                </p>
              </div>
            ) : (
              <div className="flex flex-col gap-2">
                {messages.map(message => (
                  <MessageBubble
                    key={message.id}
                    message={message}
                    isOwn={message.direction === 'outgoing'}
                  />
                ))}
                <div ref={bottomRef} />
              </div>
            )}
          </div>

          <div className="border-t border-[var(--border)] bg-[var(--surface)] p-3">
            <form onSubmit={handleSend} className="flex items-end gap-2">
              <div className="min-w-0 flex-1">
                <Input
                  label="Mensaje"
                  hideLabel
                  value={draft}
                  onChange={event => setDraft(event.target.value)}
                  placeholder="Escribe un mensaje…"
                  autoComplete="off"
                  maxLength={4096}
                  disabled={sending}
                />
              </div>
              <Button
                type="submit"
                disabled={!draft.trim() || !contactJid || sending}
                loading={sending}
                icon={<Send size={18} />}
                aria-label="Enviar mensaje"
              >
                Enviar
              </Button>
            </form>
          </div>
        </div>
      </PageBody>
    </>
  );
}
