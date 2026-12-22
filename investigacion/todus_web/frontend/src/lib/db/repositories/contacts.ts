import { getDb } from '../open';
import { dbEvents } from '../events';
import type { ContactRecord, PresenceShow } from '../schema';

export interface ContactInput extends Omit<ContactRecord, 'createdAt' | 'updatedAt'> {
  createdAt?: string;
  updatedAt?: string;
}

export const contactsRepo = {
  async getAll(): Promise<ContactRecord[]> {
    const db = await getDb();
    return db.getAll('contacts');
  },

  async get(jid: string): Promise<ContactRecord | undefined> {
    const db = await getDb();
    return db.get('contacts', jid);
  },

  async save(input: ContactInput): Promise<ContactRecord> {
    const db = await getDb();
    const now = new Date().toISOString();
    const existing = await db.get('contacts', input.jid);
    const record: ContactRecord = {
      ...input,
      createdAt: existing?.createdAt ?? now,
      updatedAt: now,
    };
    await db.put('contacts', record);
    dbEvents.emit('contacts:changed', { jid: input.jid, action: 'save' });
    return record;
  },

  async saveMany(inputs: ContactInput[]): Promise<void> {
    const db = await getDb();
    const tx = db.transaction('contacts', 'readwrite');
    const now = new Date().toISOString();
    for (const input of inputs) {
      const existing = await tx.store.get(input.jid);
      const record: ContactRecord = {
        ...input,
        createdAt: existing?.createdAt ?? now,
        updatedAt: now,
      };
      await tx.store.put(record);
    }
    await tx.done;
    dbEvents.emit('contacts:changed', { action: 'saveMany', count: inputs.length });
  },

  async updatePresence(
    jid: string,
    show: PresenceShow,
    status?: string | null,
  ): Promise<ContactRecord | undefined> {
    const db = await getDb();
    const existing = await db.get('contacts', jid);
    if (!existing) return undefined;
    const now = new Date().toISOString();
    const record: ContactRecord = {
      ...existing,
      presence: show,
      presenceText: status?.trim() ? status.trim() : existing.presenceText,
      updatedAt: now,
    };
    await db.put('contacts', record);
    dbEvents.emit('contacts:changed', { jid, action: 'presence' });
    return record;
  },

  async delete(jid: string): Promise<void> {
    const db = await getDb();
    await db.delete('contacts', jid);
    dbEvents.emit('contacts:changed', { jid, action: 'delete' });
  },

  async search(query: string): Promise<ContactRecord[]> {
    const db = await getDb();
    const all = await db.getAll('contacts');
    const q = query.toLowerCase();
    return all.filter(c =>
      c.jid.toLowerCase().includes(q) ||
      (c.username && c.username.toLowerCase().includes(q)) ||
      (c.name && c.name.toLowerCase().includes(q)) ||
      (c.alias && c.alias.toLowerCase().includes(q)) ||
      (c.todusId && c.todusId.toLowerCase().includes(q)) ||
      (c.bio && c.bio.toLowerCase().includes(q))
    );
  },

  async clear(): Promise<void> {
    const db = await getDb();
    await db.clear('contacts');
    dbEvents.emit('contacts:changed', { action: 'clear' });
  },
};