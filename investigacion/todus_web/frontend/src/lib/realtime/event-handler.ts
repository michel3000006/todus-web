/** Manejador de eventos SSE: enruta eventos a stores e IndexedDB. */
import { dbEvents } from '@/lib/db/events';
import { contactsRepo } from '@/lib/db/repositories/contacts';
import { messagesRepo, type MessageInput } from '@/lib/db/repositories/messages';
import { groupsRepo, type GroupEventPayload } from '@/lib/db/repositories/groups';
import { sendDeliveredReceipt } from '@/lib/offline/receipts';
import { normalizePresenceShow } from '@/lib/format/presence';
import { logger } from '@/lib/logger';
import { normalizeJid, syncProfilesForJids } from '@/lib/profiles/contact-profiles';
import { useSessionStore } from '@/stores/session';
import { useUiStore } from '@/stores/ui';
import type { MessageType } from '@/lib/db/schema';

interface SseEvent {
  type: string;
  data: unknown;
  seq?: number;
}

const VALID_MESSAGE_TYPES = new Set<MessageType>([
  'text',
  'image',
  'file',
  'audio',
  'voice',
  'video',
  'sticker',
  'location',
  'mention',
  'reaction',
  'contact',
  'gif',
  'button',
  'event',
  'call',
  'forward',
  'edited',
  'deleted',
  'marker',
  'tdack',
  'offline',
  'unknown',
]);

function str(value: unknown): string | undefined {
  return typeof value === 'string' && value.length > 0 ? value : undefined;
}

function bareJid(value: string): string {
  return value.split('/')[0]?.trim().toLowerCase() ?? '';
}

function normalizeMessageJid(value: string): string {
  const bare = bareJid(value);
  if (!bare) return '';
  return bare.includes('@') ? bare : `${bare}@im.todus.cu`;
}

function normalizeTimestamp(value: unknown): string {
  if (typeof value === 'number' || (typeof value === 'string' && value.trim() !== '')) {
    const numeric = typeof value === 'number' ? value : Number(value);
    if (Number.isFinite(numeric)) {
      const millis = numeric > 10_000_000_000 ? numeric : numeric * 1000;
      const date = new Date(millis);
      if (!Number.isNaN(date.getTime())) return date.toISOString();
    }
    if (typeof value === 'string') {
      const date = new Date(value);
      if (!Number.isNaN(date.getTime())) return date.toISOString();
    }
  }
  return new Date().toISOString();
}

/** El backend envuelve el payload en `{seq, type, payload}`. */
function unwrapPayload(data: unknown): unknown {
  if (data && typeof data === 'object' && 'payload' in data) {
    const payload = (data as { payload?: unknown }).payload;
    if (payload && typeof payload === 'object') return payload;
  }
  return data;
}

const MARKER_EXTENSIONS = new Set(['chatmarker', 'status', 'marker', 'tdack']);

function isMarkerOnlyExtension(extensions: Record<string, unknown>): boolean {
  const keys = Object.keys(extensions);
  if (keys.length === 0) return false;
  return keys.every(key => MARKER_EXTENSIONS.has(key));
}

function normalizeIncoming(raw: Record<string, unknown>): MessageInput | null {
  // Cuando el payload ya es un MessageRecord local.
  if (typeof raw.conversationJid === 'string' && typeof raw.direction === 'string') {
    return raw as unknown as MessageInput;
  }

  const fromRaw = str(raw.from_jid) ?? '';
  const toRaw = str(raw.to_jid) ?? '';
  const fromJid = normalizeMessageJid(fromRaw);
  const toJid = normalizeMessageJid(toRaw);
  if (!fromJid && !toJid) return null;

  const accountJid = bareJid(useSessionStore.getState().account?.jid ?? '');
  const isOutgoing = Boolean(accountJid && fromJid === accountJid);
  const conversationJid = isOutgoing ? toJid || accountJid : fromJid;
  if (!conversationJid) return null;

  const stanzaId = str(raw.stanza_id) ?? null;
  const timestamp = normalizeTimestamp(raw.received_at);
  const id = stanzaId ?? `sse-${timestamp}`;
  const rawType = str(raw.type) ?? 'text';
  const mappedType =
    rawType === 'chat' || rawType === 'normal' || rawType === 'groupchat'
      ? 'text'
      : rawType;
  const type = VALID_MESSAGE_TYPES.has(mappedType as MessageType)
    ? (mappedType as MessageType)
    : 'unknown';
  const extensions =
    raw.extensions && typeof raw.extensions === 'object'
      ? (raw.extensions as Record<string, unknown>)
      : {};

  // Las marcas de chat/lectura llegan como <message> sin cuerpo. Si se
  // guardaran como mensajes entrantes, el cliente respondería con otro acuse
  // y el servidor lo reenviaría de vuelta, creando un bucle infinito.
  const body = str(raw.body) ?? null;
  if (!body) {
    const hasContentExtension =
      Object.keys(extensions).length > 0 && !isMarkerOnlyExtension(extensions);
    if (!hasContentExtension) return null;
  }

  return {
    id,
    clientId: str(raw.client_id) ?? stanzaId ?? id,
    stanzaId,
    conversationJid,
    senderJid: fromJid || null,
    senderUsername: fromJid ? fromJid.split('@')[0] ?? null : null,
    direction: isOutgoing ? 'outgoing' : 'incoming',
    type,
    body,
    timestamp,
    receivedAt: timestamp,
    state: 'delivered',
    errorCode: null,
    errorMessage: null,
    replyToId: null,
    forwardedFrom: null,
    editedAt: null,
    deletedAt: null,
    reactions: [],
    mentions: [],
    metadata: { json: extensions },
    rawExtension: null,
  };
}

export class SseEventHandler {
  private lastSeq = 0;

  handle(event: SseEvent): void {
    const { type, data, seq } = event;
    this.lastSeq = seq ?? this.lastSeq;
    const payload = unwrapPayload(data);

    switch (type) {
      case 'hello':
        this.handleHello(payload);
        break;
      case 'message':
        this.handleMessage(payload);
        break;
      case 'presence':
        this.handlePresence(payload);
        break;
      case 'receipt':
        this.handleReceipt(payload);
        break;
      case 'session':
        this.handleSession(payload);
        break;
      case 'error':
        this.handleError(payload);
        break;
      case 'resync':
        this.handleResync(payload);
        break;
      case 'group':
        this.handleGroup(payload);
        break;
      default:
        logger.debug('Evento SSE desconocido', { type });
    }
  }

  private handleHello(data: unknown): void {
    logger.info('SSE hello recibido', { data });
  }

  private handleMessage(data: unknown): void {
    const wrapper = data as { message?: unknown };
    const raw = wrapper?.message ?? data;
    if (!raw || typeof raw !== 'object') return;
    const input = normalizeIncoming(raw as Record<string, unknown>);
    if (!input) return;
    void messagesRepo
      .appendIncoming(input)
      .then(async ({ record, inserted }) => {
        if (inserted && record.direction === 'incoming') {
          if (record.senderJid) {
            void syncProfilesForJids([record.senderJid], { source: 'message' }).catch(error => {
              logger.warn('No se pudo cargar el perfil del remitente', {
                jid: record.senderJid,
                error: String(error),
              });
            });
          }
          await sendDeliveredReceipt(record, record.senderJid ?? undefined);
        }
      })
      .catch(error => {
        logger.warn('No se pudo guardar mensaje SSE', { error: String(error) });
      });
  }

  private handlePresence(data: unknown): void {
    const presence = data as {
      jid?: string;
      from_jid?: string;
      show?: string;
      status?: string;
      type?: string;
    };
    const rawJid = presence?.jid ?? presence?.from_jid;
    if (!rawJid) return;
    const jid = normalizeJid(rawJid);
    if (!jid) return;
    const show = normalizePresenceShow(presence.show, presence.type);
    const status =
      typeof presence.status === 'string' && presence.status.trim()
        ? presence.status.trim()
        : undefined;
    logger.debug('Presencia recibida', { jid, show, status });
    dbEvents.emit('contacts:presence', { jid, show, status });
    void contactsRepo.updatePresence(jid, show, status).catch(error => {
      logger.warn('No se pudo guardar la presencia del contacto', {
        jid,
        error: String(error),
      });
    });
  }

  private handleReceipt(data: unknown): void {
    const receipt = data as { message_id?: string; client_id?: string; id?: string; state?: string };
    const messageId = receipt?.message_id ?? receipt?.client_id ?? receipt?.id;
    if (!messageId || !receipt?.state) return;
    logger.debug('Recibo recibido', { messageId, state: receipt.state });
    void messagesRepo.applyReceipt(messageId, receipt.state).catch(error => {
      logger.warn('No se pudo aplicar el recibo', { error: String(error) });
    });
  }

  private handleSession(data: unknown): void {
    const session = data as { status?: string };
    logger.info('Evento de sesión', { status: session?.status });
    dbEvents.emit('session:changed', session);
  }

  private handleError(data: unknown): void {
    logger.error('Error SSE', { data });
    useUiStore.getState().pushToast({
      kind: 'error',
      message: 'Error de conexión en tiempo real',
      duration: 5000,
    });
  }

  private handleResync(data: unknown): void {
    const resync = data as { oldest_seq?: number; requested_seq?: number };
    logger.warn('Resync requerido', { oldestSeq: resync?.oldest_seq, requestedSeq: resync?.requested_seq });
    dbEvents.emit('session:resync', resync);
  }

  private handleGroup(data: unknown): void {
    const event = (data ?? {}) as Partial<GroupEventPayload>;
    if (!event.group || typeof event.group.jid !== 'string') return;
    void groupsRepo.applyEvent(event as GroupEventPayload).catch(error => {
      logger.warn('No se pudo aplicar el evento de grupo', { error: String(error) });
    });
  }

  getLastSeq(): number {
    return this.lastSeq;
  }
}

let handlerInstance: SseEventHandler | null = null;

export function getSseEventHandler(): SseEventHandler {
  if (!handlerInstance) handlerInstance = new SseEventHandler();
  return handlerInstance;
}
