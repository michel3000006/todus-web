import { useParams } from 'react-router-dom';
import { useState, useEffect, useRef } from 'react';
import { Send, Image, Bell, BellOff } from 'lucide-react';
import { useRealtime } from '@/lib/realtime/use-realtime';
import { useContacts } from '@/hooks/use-contacts';
import { messagesRepo } from '@/lib/db/repositories/messages';
import { outboxRepo } from '@/lib/db/repositories/outbox';
import { dbEvents } from '@/lib/db/events';
import { validateMediaFile } from '@/lib/media/validate';
import { messagesApi } from '@/lib/api/messages';
import { messagesApi as receiptsApi } from '@/lib/api/contacts';
import { initNotifications, isChatMuted, toggleChatMute, setUnreadCount } from '@/lib/notifications';
import { Button } from '@/components/ui/button';
import { Avatar } from '@/components/ui/avatar';
import { PageBody, PageHeader } from '@/components/layout/page-header';
import { logger } from '@/lib/logger';
import type { MessageRecord, Jid } from '@/lib/db/schema';

interface MessageBubbleProps {
  message: MessageRecord;
  isOwn: boolean;
}

function MessageBubble({ message, isOwn }: MessageBubbleProps) {
  const time = new Date(message.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

  const statusIcon: Record<string, string> = {
    queued: '⏳',
    sending: '🔄',
    sent: '✓',
    delivered: '✓✓',
    read: '✓✓',
    failed: '✕',
    cancelled: '⊘',
  };

  const statusColor: Record<string, string> = {
    queued: 'text-[var(--muted)]',
    sending: 'text-[var(--muted)]',
    sent: 'text-[var(--muted)]',
    delivered: 'text-[var(--primary)]',
    read: 'text-[var(--success)]',
    failed: 'text-[var(--danger)]',
    cancelled: 'text-[var(--muted)]',
  };

  return (
    <div className={`flex ${isOwn ? 'justify-end' : 'justify-start'} mb-3`}>
      <div
        className={`max-w-[80%] px-3 py-2 rounded-lg ${
          isOwn ? 'bg-[var(--primary)] text-white' : 'bg-[var(--surface-2)] text-[var(--text)]'
        }`}
      >
        {message.body && (
          <p className="text-[13px] leading-relaxed">{message.body}</p>
        )}
        <div className="flex items-baseline gap-1 mt-1">
          <span className={`text-[10px] ${statusColor[message.state]}`}>
            {statusIcon[message.state] || '✓'}
          </span>
          <span className="text-[10px] text-[var(--muted)]">{time}</span>
        </div>
      </div>
      {!isOwn && message.senderJid && (
        <div className="ml-2 flex items-end gap-1">
          <Avatar url={null} name={message.senderUsername ?? ''} jid={message.senderJid} size={24} />
        </div>
      )}
    </div>
  );
}

export default function ChatPage() {
  const { jid } = useParams<{ jid: string }>();
  const [messages, setMessages] = useState<MessageRecord[]>([]);
  const [draft, setDraft] = useState('');
  const [muted, setMuted] = useState(false);
  const messagesEndRef = useRef<HTMLUListElement>(null);

  const { isConnected } = useRealtime();
  const { data: contactsData } = useContacts(100, 0);

  const contactJid = jid ? (decodeURIComponent(jid) as Jid) : ('' as Jid);

  // Inicializar notificaciones y solicitar permiso
  useEffect(() => {
    void initNotifications();
  }, []);

  // Cargar estado de silencio del chat
  useEffect(() => {
    setMuted(isChatMuted(contactJid));
  }, [contactJid]);

  useEffect(() => {
    if (!contactJid) return;

    const loadMessages = async () => {
      const localMessages = await messagesRepo.getByConversation(contactJid, 50, 0);
      setMessages(localMessages);
      void messagesRepo.markRead(contactJid);
    };
    void loadMessages();

    const unsub = dbEvents.on('messages:new', (detail: unknown) => {
      const evt = detail as { message: MessageRecord } | undefined;
      if (evt?.message.conversationJid === contactJid) {
        setMessages(prev => [...prev, evt.message]);
      }
    });

    const scrollToBottom = () => {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    };
    scrollToBottom();

    return () => {
      unsub();
    };
  }, [contactJid]);

  const sendDeliveryReceipts = async () => {
    const undelivered = messages.filter(
      m => m.direction === 'incoming' && m.state !== 'read',
    );
    if (undelivered.length === 0) return;

    const ids = undelivered.map(m => m.id);
    try {
      await receiptsApi.sendReceipts(ids, 'delivered');
    } catch (error) {
      logger.warn('No se pudieron enviar acuses de entrega', { error: String(error) });
    }
  };

  useEffect(() => {
    void sendDeliveryReceipts();
  }, [messages.length]);

  useEffect(() => {
    const handleFocus = async () => {
      const unread = messages.filter(
        m => m.direction === 'incoming' && m.state !== 'read',
      );
      setUnreadCount(unread.length);
      if (unread.length === 0) return;

      const ids = unread.map(m => m.id);
      try {
        await receiptsApi.sendReceipts(ids, 'read');
        await messagesRepo.markRead(contactJid);
        setMessages(prev =>
          prev.map(m =>
            m.direction === 'incoming' && m.state !== 'read'
              ? { ...m, state: 'read' }
              : m,
          ),
        );
        setUnreadCount(0);
      } catch (error) {
        logger.warn('No se pudieron enviar acuses de lectura', { error: String(error) });
      }
    };

    window.addEventListener('focus', handleFocus);
    handleFocus();
    return () => window.removeEventListener('focus', handleFocus);
  }, [messages, contactJid]);

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!draft.trim() || !contactJid) return;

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
      body: draft,
      timestamp: now,
      receivedAt: now,
      state: isConnected ? 'sending' : 'queued',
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

    await messagesRepo.save(message);
    setMessages(prev => [...prev, message]);

    await outboxRepo.save({
      clientId,
      conversationJid: contactJid,
      payload: { kind: 'text', body: draft },
      state: 'queued',
      attempts: 0,
      nextAttemptAt: now,
      lastError: null,
      createdAt: now,
      updatedAt: now,
    });

    if (!isConnected) {
      return;
    }

    try {
      const response = await messagesApi.send({
        to: contactJid,
        client_id: clientId,
        type: 'text',
        body: draft,
      });
      await messagesRepo.save({ ...message, state: 'sent', stanzaId: response.stanza_ids.split(',')[0] || null });
      setMessages(prev => prev.map(m => (m.id === clientId ? { ...m, state: 'sent', stanzaId: response.stanza_ids.split(',')[0] || null } : m)));
    } catch (error) {
      logger.error('Error enviando mensaje', { error: String(error) });
      await messagesRepo.save({ ...message, state: 'failed' });
      setMessages(prev => prev.map(m => (m.id === clientId ? { ...m, state: 'failed' } : m)));
    }
  };

  const handleFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const validation = validateMediaFile(file);
    if (!validation.valid) {
      logger.warn('Archivo no válido', { error: validation.error });
      return;
    }
    e.target.value = '';
  };

  const contact =
    contactsData?.items?.find(
      (c: { jid: string; name?: string | null; alias?: string | null; username?: string | null }) =>
        c.jid === contactJid,
    ) ?? null;

  return (
    <>
      <PageHeader
        title={
          contact?.name ||
          contact?.username ||
          String(contactJid).split('@')[0] ||
          'Chat'
        }
        description={
          muted
            ? 'Silenciado · ' + (isConnected ? 'Conectado' : 'Desconectado')
            : isConnected ? 'Conectado' : 'Desconectado'
        }
        actions={
          <Button
            type="button"
            size="sm"
            onClick={() => {
              const newMuted = toggleChatMute(contactJid);
              setMuted(newMuted);
            }}
            className="px-2"
          >
            {muted ? <BellOff size={16} /> : <Bell size={16} />}
          </Button>
        }
      />
      <PageBody>
        <div className="flex h-[calc(100vh-200px)] flex-col">
          <ul ref={messagesEndRef} className="flex-1 overflow-y-auto p-4 space-y-3">
            {messages.map(message => {
              const isOwn = message.direction === 'outgoing';
              return (
                <MessageBubble
                  key={message.id}
                  message={message}
                  isOwn={isOwn}
                />
              );
            })}
            <li ref={messagesEndRef as unknown as React.Ref<HTMLLIElement>} />
          </ul>
          <div className="border-t border-[var(--border)] p-3 bg-[var(--surface)]">
            <form onSubmit={handleSend} className="flex items-end gap-2">
              <input
                type="file"
                accept="image/*,audio/*,video/*,application/pdf"
                onChange={handleFileSelect}
                className="hidden"
                id="file-input"
              />
              <label
                htmlFor="file-input"
                className="p-2 rounded hover:bg-[var(--surface-2)] text-[var(--muted)]"
              >
                <Image size={20} />
              </label>
              <input
                type="text"
                placeholder="Escribir un mensaje…"
                value={draft}
                onChange={e => setDraft(e.target.value)}
                className="flex-1 px-3 py-2 rounded-lg border border-[var(--border)] bg-[var(--surface-2)] focus:outline-none focus:ring-2 focus:ring-[var(--primary)] text-[13px]"
              />
              <Button type="submit" disabled={!draft.trim()} className="px-4">
                <Send size={18} />
              </Button>
            </form>
          </div>
        </div>
      </PageBody>
    </>
  );
}