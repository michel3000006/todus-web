/** Bandeja offline: normaliza, guarda en IndexedDB y confirma en el BFF. */
import { offlineApi, type OfflineMessageDTO } from '@/lib/api/offline';
import { dbEvents } from '@/lib/db/events';
import { messagesRepo } from '@/lib/db/repositories/messages';
import { logger } from '@/lib/logger';
import { syncProfilesForJids } from '@/lib/profiles/contact-profiles';
import type {
  DeliveryState,
  MessageRecord,
  MessageType,
  MentionRecord,
  ReactionRecord,
} from '@/lib/db/schema';

const VALID_TYPES = new Set<MessageType>([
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

const VALID_STATES = new Set<DeliveryState>([
  'queued',
  'sending',
  'sent',
  'delivered',
  'read',
  'failed',
  'cancelled',
]);

function asType(value: string): MessageType {
  return VALID_TYPES.has(value as MessageType) ? (value as MessageType) : 'unknown';
}

function asState(value: string | undefined): DeliveryState {
  return value && VALID_STATES.has(value as DeliveryState) ? (value as DeliveryState) : 'delivered';
}

/** Convierte un DTO offline del BFF en el registro local de IndexedDB. */
export function offlineDtoToMessage(dto: OfflineMessageDTO): MessageRecord {
  const now = new Date().toISOString();
  const id = dto.id || dto.client_id || dto.stanza_id || `offline-${dto.timestamp}`;
  const clientId = dto.client_id || id;
  const timestamp = dto.timestamp || now;
  const reactions: ReactionRecord[] = (dto.reactions ?? []).map(r => ({
    emoji: r.emoji,
    userJid: r.user_jid,
    createdAt: r.created_at,
  }));
  const mentions: MentionRecord[] = (dto.mentions ?? []).map(m => ({
    userJid: m.user_jid,
    label: m.label,
    offset: m.offset,
    length: m.length,
  }));
  const senderJid = dto.sender_jid ?? null;
  const senderUsername =
    dto.sender_username ?? (senderJid ? senderJid.split('@')[0] ?? null : null);

  return {
    id,
    clientId,
    stanzaId: dto.stanza_id ?? null,
    conversationJid: dto.conversation_jid || senderJid || '',
    senderJid,
    senderUsername,
    direction: dto.direction ?? 'incoming',
    type: asType(dto.type),
    body: dto.body ?? null,
    timestamp,
    receivedAt: dto.received_at ?? timestamp,
    state: asState(dto.state),
    errorCode: dto.error_code ?? null,
    errorMessage: dto.error_message ?? null,
    replyToId: dto.reply_to_id ?? null,
    forwardedFrom: dto.forwarded_from ?? null,
    editedAt: dto.edited_at ?? null,
    deletedAt: dto.deleted_at ?? null,
    reactions,
    mentions,
    metadata: dto.metadata ?? {},
    rawExtension: null,
    createdAt: dto.created_at ?? timestamp,
    updatedAt: dto.updated_at ?? timestamp,
  };
}

export interface OfflineSyncResult {
  items: OfflineMessageDTO[];
  records: MessageRecord[];
  inserted: number;
}

/** Pide la bandeja offline y guarda los mensajes localmente (deduplicados). */
export async function fetchOfflineInbox(): Promise<OfflineSyncResult> {
  const response = await offlineApi.list();
  let inserted = 0;
  const records: MessageRecord[] = [];
  const senderJids: string[] = [];
  for (const dto of response.items ?? []) {
    const local = offlineDtoToMessage(dto);
    const result = await messagesRepo.appendIncoming(local);
    records.push(result.record);
    if (result.inserted) inserted += 1;
    if (local.direction === 'incoming' && local.senderJid) {
      senderJids.push(local.senderJid);
    }
  }
  if (senderJids.length > 0) {
    void syncProfilesForJids(senderJids, { source: 'message' }).catch(error => {
      logger.warn('No se pudieron cargar los perfiles de los remitentes offline', {
        error: String(error),
      });
    });
  }
  return { items: response.items ?? [], records, inserted };
}

/** Confirma un mensaje offline en el servidor tras estar guardado localmente. */
export async function confirmOfflineItem(messageId: string): Promise<void> {
  await offlineApi.ack(messageId);
  dbEvents.emit('offline:changed', { id: messageId, action: 'ack' });
}

export interface ConfirmOfflineResult {
  acked: string[];
  failed: { id: string; error: string }[];
}

/** Confirma varios mensajes offline en orden; los fallos quedan pendientes. */
export async function confirmOfflineItems(ids: string[]): Promise<ConfirmOfflineResult> {
  const acked: string[] = [];
  const failed: { id: string; error: string }[] = [];
  for (const id of ids) {
    try {
      await confirmOfflineItem(id);
      acked.push(id);
    } catch (error) {
      failed.push({ id, error: error instanceof Error ? error.message : String(error) });
    }
  }
  return { acked, failed };
}
