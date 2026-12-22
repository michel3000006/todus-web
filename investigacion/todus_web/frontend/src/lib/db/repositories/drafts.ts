import { getDb } from '../open';
import type { DraftRecord } from '../schema';

export interface DraftInput extends Omit<DraftRecord, 'updatedAt'> {
  updatedAt?: string;
}

export const draftsRepo = {
  async get(conversationJid: string): Promise<DraftRecord | undefined> {
    const db = await getDb();
    return db.get('drafts', conversationJid);
  },

  async save(input: DraftInput): Promise<DraftRecord> {
    const db = await getDb();
    const now = new Date().toISOString();
    const record: DraftRecord = {
      ...input,
      updatedAt: now,
    };
    await db.put('drafts', record);
    return record;
  },

  async delete(conversationJid: string): Promise<void> {
    const db = await getDb();
    await db.delete('drafts', conversationJid);
  },

  async clear(): Promise<void> {
    const db = await getDb();
    await db.clear('drafts');
  },
};

export const __all__ = ['draftsRepo'];