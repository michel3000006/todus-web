import { getDb } from '../open';
import { dbEvents } from '../events';
import type { AccountRecord } from '../schema';

export type AccountInput = Omit<AccountRecord, 'isActive' | 'createdAt' | 'updatedAt'> & {
  isActive?: boolean;
};

export const accountsRepo = {
  async getActive(): Promise<AccountRecord | undefined> {
    const db = await getDb();
    const accounts = await db.getAll('accounts');
    return accounts.find(account => account.isActive);
  },

  async save(input: AccountInput): Promise<AccountRecord> {
    const db = await getDb();
    const now = new Date().toISOString();
    const existing = await db.get('accounts', input.username);
    const record: AccountRecord = {
      ...input,
      isActive: input.isActive ?? true,
      createdAt: existing?.createdAt ?? now,
      updatedAt: now,
    };

    const tx = db.transaction('accounts', 'readwrite');
    if (record.isActive) {
      const all = await tx.store.getAll();
      await Promise.all(
        all
          .filter(account => account.username !== record.username && account.isActive)
          .map(account => tx.store.put({ ...account, isActive: false, updatedAt: now }))
      );
    }
    await tx.store.put(record);
    await tx.done;
    dbEvents.emit('meta:changed', { key: 'account' });
    return record;
  },

  async clearActive(): Promise<void> {
    const db = await getDb();
    const tx = db.transaction('accounts', 'readwrite');
    const all = await tx.store.getAll();
    const now = new Date().toISOString();
    await Promise.all(
      all
        .filter(account => account.isActive)
        .map(account => tx.store.put({ ...account, isActive: false, updatedAt: now }))
    );
    await tx.done;
  },
};
