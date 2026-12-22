import { getDb } from '../open';
import { dbEvents } from '../events';
import type { MetaRecord } from '../schema';

export type MetaKey = MetaRecord['key'];
export type MetaValue = MetaRecord['value'];

export const metaRepo = {
  async get(key: MetaKey): Promise<MetaValue> {
    const db = await getDb();
    const record = await db.get('meta', key);
    return record?.value ?? null;
  },

  async set(key: MetaKey, value: MetaValue): Promise<void> {
    const db = await getDb();
    await db.put('meta', { key, value });
    dbEvents.emit('meta:changed', { key, value });
  },

  async remove(key: MetaKey): Promise<void> {
    const db = await getDb();
    await db.delete('meta', key);
    dbEvents.emit('meta:changed', { key });
  },

  async getLastEventSeq(): Promise<number> {
    const value = await metaRepo.get('lastEventSeq');
    return typeof value === 'number' && Number.isFinite(value) ? value : 0;
  },

  /** El cursor solo avanza; nunca retrocede (invariante 9). */
  async setLastEventSeq(seq: number): Promise<void> {
    const db = await getDb();
    const tx = db.transaction('meta', 'readwrite');
    const current = await tx.store.get('lastEventSeq');
    const previous = typeof current?.value === 'number' ? current.value : 0;
    if (seq > previous) {
      await tx.store.put({ key: 'lastEventSeq', value: seq });
    }
    await tx.done;
    if (seq > previous) dbEvents.emit('meta:changed', { key: 'lastEventSeq', value: seq });
  },
};
