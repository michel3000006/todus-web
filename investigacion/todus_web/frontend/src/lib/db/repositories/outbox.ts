import { getDb } from '../open';
import { dbEvents } from '../events';
import type { OutboxRecord } from '../schema';

export interface OutboxInput extends Omit<OutboxRecord, 'createdAt' | 'updatedAt' | 'state' | 'attempts' | 'nextAttemptAt' | 'lastError'> {
  state?: OutboxRecord['state'];
  attempts?: number;
  nextAttemptAt?: string;
  lastError?: string | null;
  createdAt?: string;
  updatedAt?: string;
}

export const outboxRepo = {
  async getAll(): Promise<OutboxRecord[]> {
    const db = await getDb();
    return db.getAll('outbox');
  },

  async getPending(): Promise<OutboxRecord[]> {
    const db = await getDb();
    const tx = db.transaction('outbox', 'readonly');
    const index = tx.store.index('by_status');
    const now = new Date().toISOString();
    const items = await index.getAll(IDBKeyRange.only('queued'));
    return items.filter(item => item.nextAttemptAt <= now);
  },

  async get(clientId: string): Promise<OutboxRecord | undefined> {
    const db = await getDb();
    return db.get('outbox', clientId);
  },

  async save(input: OutboxInput): Promise<OutboxRecord> {
    const db = await getDb();
    const now = new Date().toISOString();
    const existing = await db.get('outbox', input.clientId);
    const record: OutboxRecord = {
      ...input,
      state: 'queued',
      attempts: 0,
      nextAttemptAt: now,
      lastError: null,
      createdAt: existing?.createdAt ?? now,
      updatedAt: now,
    };
    await db.put('outbox', record);
    dbEvents.emit('outbox:changed', { clientId: input.clientId, action: 'save' });
    return record;
  },

  async update(clientId: string, updates: Partial<OutboxRecord>): Promise<void> {
    const db = await getDb();
    const tx = db.transaction('outbox', 'readwrite');
    const existing = await tx.store.get(clientId);
    if (!existing) return;
    const now = new Date().toISOString();
    const record: OutboxRecord = { ...existing, ...updates, updatedAt: now };
    await tx.store.put(record);
    await tx.done;
    dbEvents.emit('outbox:changed', { clientId, action: 'update' });
  },

  async delete(clientId: string): Promise<void> {
    const db = await getDb();
    await db.delete('outbox', clientId);
    dbEvents.emit('outbox:changed', { clientId, action: 'delete' });
  },

  async incrementAttempts(clientId: string, error?: string): Promise<OutboxRecord | undefined> {
    const db = await getDb();
    const tx = db.transaction('outbox', 'readwrite');
    const existing = await tx.store.get(clientId);
    if (!existing) return undefined;
    const now = new Date().toISOString();
    const attempts = existing.attempts + 1;
    const backoffMs = Math.min(1000 * Math.pow(2, attempts), 60000);
    const nextAttemptAt = new Date(Date.now() + backoffMs).toISOString();
    const record: OutboxRecord = {
      ...existing,
      state: attempts >= 5 ? 'failed' : 'queued',
      attempts,
      nextAttemptAt,
      lastError: error ?? null,
      updatedAt: now,
    };
    await tx.store.put(record);
    await tx.done;
    dbEvents.emit('outbox:changed', { clientId, action: 'update' });
    return record;
  },

  async clear(): Promise<void> {
    const db = await getDb();
    await db.clear('outbox');
    dbEvents.emit('outbox:changed', { action: 'clear' });
  },
};

export const __all__ = ['outboxRepo'];