import { getDb } from '../open';
import { dbEvents } from '../events';
import type { DeliveryState, MessageRecord } from '../schema';
import type { IDBPTransaction } from 'idb';
import type { TodusDB } from '../schema';

export interface MessageInput extends Omit<MessageRecord, 'createdAt' | 'updatedAt'> {
  createdAt?: string;
  updatedAt?: string;
}

export interface ConversationSummary {
  jid: string;
  lastMessage: MessageRecord;
  lastMessageAt: string;
  unreadCount: number;
}

/** Mensajes de marcas (chat-marker/status/tdack) sin contenido que versiones
 * anteriores pudieron guardar por error al confundirlos con mensajes. */
function isNoiseMarker(record: MessageRecord): boolean {
  if (record.type === 'marker' || record.type === 'tdack') return true;
  if (record.type !== 'text' || record.body) return false;
  const extensions = record.metadata?.json;
  if (!extensions || typeof extensions !== 'object') return true;
  const keys = Object.keys(extensions);
  if (keys.length === 0) return true;
  return keys.every(key => ['chatmarker', 'status', 'marker', 'tdack'].includes(key));
}

function timeValue(value: string | null | undefined): number {
  if (!value) return 0;
  const parsed = Date.parse(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

/** Orden cronológico estable: timestamp, luego creación y por último id. */
export function compareMessages(a: MessageRecord, b: MessageRecord): number {
  const byTimestamp = timeValue(a.timestamp) - timeValue(b.timestamp);
  if (byTimestamp !== 0) return byTimestamp;
  const byCreated = timeValue(a.createdAt) - timeValue(b.createdAt);
  if (byCreated !== 0) return byCreated;
  return a.id.localeCompare(b.id);
}

type MessagesTx = IDBPTransaction<TodusDB, ['messages'], 'readwrite'>;

/**
 * Evita que un desfase de reloj entre dispositivos/servidor desordene el chat:
 * un mensaje nuevo nunca recibe una fecha anterior al último de la conversación.
 */
async function clampTimestamp(
  tx: MessagesTx,
  conversationJid: string,
  desired: string,
  excludeId?: string,
): Promise<string> {
  const parsed = timeValue(desired);
  const desiredIso = parsed > 0 ? new Date(parsed).toISOString() : new Date().toISOString();
  const index = tx.store.index('by_conversation_time');
  const range = IDBKeyRange.bound([conversationJid], [conversationJid, []]);
  const all = await index.getAll(range);
  let latest = 0;
  for (const item of all) {
    if (excludeId && item.id === excludeId) continue;
    const value = timeValue(item.timestamp);
    if (value > latest) latest = value;
  }
  if (latest > 0 && parsed <= latest) {
    return new Date(latest + 1).toISOString();
  }
  return desiredIso;
}

function emitConversationChanged(conversationJid: string, detail?: unknown): void {
  dbEvents.emit('conversations:changed', detail ?? { conversationJid });
}

/** Orden de avance (para no degradar `read` a `delivered`, etc.). */
const STATE_RANK: Record<DeliveryState, number> = {
  failed: 0,
  cancelled: 0,
  queued: 1,
  sending: 2,
  sent: 3,
  delivered: 4,
  read: 5,
};

const RECEIPT_STATES = new Set<string>(['sent', 'delivered', 'read', 'failed', 'cancelled']);

export function isDeliveryState(value: string): value is DeliveryState {
  return RECEIPT_STATES.has(value);
}

export const messagesRepo = {
  async getAll(): Promise<MessageRecord[]> {
    const db = await getDb();
    return db.getAll('messages');
  },

  async get(id: string): Promise<MessageRecord | undefined> {
    const db = await getDb();
    return db.get('messages', id);
  },

  async getByConversation(
    conversationJid: string,
    limit = 50,
    offset = 0,
  ): Promise<MessageRecord[]> {
    const db = await getDb();
    const tx = db.transaction('messages', 'readonly');
    const index = tx.store.index('by_conversation_time');
    const range = IDBKeyRange.bound([conversationJid], [conversationJid, []]);
    const all = await index.getAll(range);
    const cleaned = all.filter(message => !isNoiseMarker(message)).sort(compareMessages);
    // `offset` cuenta desde el mensaje más reciente, pero se devuelve en orden
    // ascendente (antiguos arriba, nuevos abajo), como en WhatsApp.
    const end = Math.max(0, cleaned.length - offset);
    const start = Math.max(0, end - limit);
    return cleaned.slice(start, end);
  },

  async save(input: MessageInput): Promise<MessageRecord> {
    const db = await getDb();
    const tx = db.transaction('messages', 'readwrite');
    const existing = await tx.store.get(input.id);
    const now = new Date().toISOString();
    const timestamp = existing
      ? input.timestamp || existing.timestamp
      : await clampTimestamp(tx, input.conversationJid, input.timestamp, input.id);
    const record: MessageRecord = {
      ...input,
      timestamp,
      createdAt: existing?.createdAt ?? input.createdAt ?? now,
      updatedAt: now,
    };
    await tx.store.put(record);
    await tx.done;
    dbEvents.emit(`messages:${record.conversationJid}`, { id: record.id, action: 'save' });
    emitConversationChanged(record.conversationJid, { id: record.id, action: 'save' });
    return record;
  },

  async saveMany(inputs: MessageInput[]): Promise<void> {
    const db = await getDb();
    const tx = db.transaction('messages', 'readwrite');
    const now = new Date().toISOString();
    const saved: MessageRecord[] = [];
    for (const input of inputs) {
      const existing = await tx.store.get(input.id);
      const timestamp = existing
        ? input.timestamp || existing.timestamp
        : await clampTimestamp(tx, input.conversationJid, input.timestamp, input.id);
      const record: MessageRecord = {
        ...input,
        timestamp,
        createdAt: existing?.createdAt ?? input.createdAt ?? now,
        updatedAt: now,
      };
      await tx.store.put(record);
      saved.push(record);
    }
    await tx.done;
    for (const record of saved) {
      dbEvents.emit(`messages:${record.conversationJid}`, { id: record.id, action: 'save' });
      emitConversationChanged(record.conversationJid, { id: record.id, action: 'save' });
    }
  },

  async delete(id: string): Promise<void> {
    const db = await getDb();
    const existing = await db.get('messages', id);
    await db.delete('messages', id);
    dbEvents.emit('messages:deleted', { id });
    if (existing) {
      dbEvents.emit(`messages:${existing.conversationJid}`, { id, action: 'delete' });
      emitConversationChanged(existing.conversationJid, { id, action: 'delete' });
    }
  },

  async markRead(conversationJid: string): Promise<void> {
    const db = await getDb();
    const tx = db.transaction('messages', 'readwrite');
    const index = tx.store.index('by_conversation_time');
    const range = IDBKeyRange.bound([conversationJid], [conversationJid, []]);
    const all = await index.getAll(range);
    const now = new Date().toISOString();
    let changed = false;
    for (const record of all) {
      if (record.direction === 'incoming' && record.state !== 'read') {
        await tx.store.put({ ...record, state: 'read', updatedAt: now });
        changed = true;
      }
    }
    await tx.done;
    if (changed) {
      dbEvents.emit(`messages:${conversationJid}`, { action: 'markRead' });
      emitConversationChanged(conversationJid, { action: 'markRead' });
    }
  },

  async search(query: string, conversationJid?: string): Promise<MessageRecord[]> {
    const db = await getDb();
    const all = await db.getAll('messages');
    const q = query.toLowerCase();
    return all.filter(m => {
      const matchBody = m.body && m.body.toLowerCase().includes(q);
      const matchConv = !conversationJid || m.conversationJid === conversationJid;
      return matchBody && matchConv;
    });
  },

  async findByStanzaId(stanzaId: string): Promise<MessageRecord | undefined> {
    const db = await getDb();
    return db.getFromIndex('messages', 'by_stanzaId', stanzaId);
  },

  async findByClientId(clientId: string): Promise<MessageRecord | undefined> {
    const db = await getDb();
    return db.getFromIndex('messages', 'by_clientId', clientId);
  },

  /**
   * Inserta un mensaje entrante respetando la deduplicación por `id`, `stanzaId`
   * o `clientId`. La comprobación e inserción ocurren en la misma transacción
   * de IndexedDB para que dos pestañas no dupliquen el mismo mensaje.
   */
  async appendIncoming(input: MessageInput): Promise<{ record: MessageRecord; inserted: boolean }> {
    const db = await getDb();
    const tx = db.transaction('messages', 'readwrite');
    let existing = await tx.store.get(input.id);
    if (!existing && input.stanzaId) {
      existing = await tx.store.index('by_stanzaId').get(input.stanzaId);
    }
    if (!existing && input.clientId) {
      existing = await tx.store.index('by_clientId').get(input.clientId);
    }

    const now = new Date().toISOString();
    if (existing) {
      const merged: MessageRecord = {
        ...existing,
        stanzaId: existing.stanzaId ?? input.stanzaId,
        body: input.body ?? existing.body,
        timestamp: existing.timestamp || input.timestamp,
        metadata: { ...existing.metadata, ...input.metadata },
        updatedAt: now,
      };
      await tx.store.put(merged);
      await tx.done;
      dbEvents.emit(`messages:${merged.conversationJid}`, { id: merged.id, action: 'save' });
      dbEvents.emit('messages:new', { message: merged, duplicate: true });
      emitConversationChanged(merged.conversationJid, { id: merged.id, action: 'save' });
      return { record: merged, inserted: false };
    }

    const timestamp = await clampTimestamp(tx, input.conversationJid, input.timestamp, input.id);
    const record: MessageRecord = {
      ...input,
      timestamp,
      createdAt: input.createdAt ?? now,
      updatedAt: now,
    };
    await tx.store.put(record);
    await tx.done;
    dbEvents.emit(`messages:${record.conversationJid}`, { id: record.id, action: 'save' });
    dbEvents.emit('messages:new', { message: record, duplicate: false });
    emitConversationChanged(record.conversationJid, { id: record.id, action: 'save' });
    return { record, inserted: true };
  },

  /**
   * Aplica un recibo sin degradar el estado (p. ej. `read` no vuelve a `delivered`).
   * Busca por `id`, `clientId` o `stanzaId`.
   */
  async applyReceipt(messageId: string, rawState: string): Promise<MessageRecord | null> {
    const mapped =
      rawState === 'displayed' ? 'read' : rawState === 'received' ? 'delivered' : rawState;
    if (!isDeliveryState(mapped)) return null;
    const state = mapped;
    const db = await getDb();
    let existing = await db.get('messages', messageId);
    if (!existing) existing = await db.getFromIndex('messages', 'by_clientId', messageId);
    if (!existing) existing = await db.getFromIndex('messages', 'by_stanzaId', messageId);
    if (!existing) return null;
    if (STATE_RANK[state] <= STATE_RANK[existing.state]) return existing;

    const updated: MessageRecord = {
      ...existing,
      state,
      updatedAt: new Date().toISOString(),
    };
    await db.put('messages', updated);
    dbEvents.emit(`messages:${updated.conversationJid}`, { id: updated.id, action: 'receipt' });
    dbEvents.emit('messages:receipt', { message_id: updated.id, state });
    emitConversationChanged(updated.conversationJid, { id: updated.id, action: 'receipt' });
    return updated;
  },

  async listUnreadIncoming(conversationJid: string): Promise<MessageRecord[]> {
    const db = await getDb();
    const tx = db.transaction('messages', 'readonly');
    const index = tx.store.index('by_conversation_time');
    const range = IDBKeyRange.bound([conversationJid], [conversationJid, []]);
    const all = await index.getAll(range);
    return all.filter(
      m => !isNoiseMarker(m) && m.direction === 'incoming' && m.state !== 'read',
    );
  },

  /** Resumen local de conversaciones ordenado por último mensaje (más reciente primero). */
  async listConversations(): Promise<ConversationSummary[]> {
    const db = await getDb();
    const all = await db.getAll('messages');
    const map = new Map<string, ConversationSummary>();
    for (const message of all) {
      if (!message.conversationJid || isNoiseMarker(message)) continue;
      const current = map.get(message.conversationJid);
      const unread =
        message.direction === 'incoming' && message.state !== 'read' ? 1 : 0;
      if (!current) {
        map.set(message.conversationJid, {
          jid: message.conversationJid,
          lastMessage: message,
          lastMessageAt: message.timestamp,
          unreadCount: unread,
        });
        continue;
      }
      current.unreadCount += unread;
      if (compareMessages(message, current.lastMessage) > 0) {
        current.lastMessage = message;
        current.lastMessageAt = message.timestamp;
      }
    }
    return [...map.values()].sort((a, b) =>
      compareMessages(b.lastMessage, a.lastMessage),
    );
  },

  async clear(): Promise<void> {
    const db = await getDb();
    await db.clear('messages');
    dbEvents.emit('messages:deleted', { action: 'clear' });
  },
};

export const __all__ = ['messagesRepo'];
