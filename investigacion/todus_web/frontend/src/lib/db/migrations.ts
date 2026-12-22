import type { IDBPDatabase } from 'idb';
import type { TodusDB } from './schema';

export const DB_VERSION = 1;

/**
 * Crea los stores e índices de la versión 1.
 * Cada bloque `if (oldVersion < N)` debe ser idempotente y no borrar datos.
 */
export function migrate(db: IDBPDatabase<TodusDB>, oldVersion: number): void {
  if (oldVersion < 1) {
    db.createObjectStore('meta', { keyPath: 'key' });

    const accounts = db.createObjectStore('accounts', { keyPath: 'username' });
    accounts.createIndex('by_lastLogin', 'lastLoginAt');

    const contacts = db.createObjectStore('contacts', { keyPath: 'jid' });
    contacts.createIndex('by_username', 'username');
    contacts.createIndex('by_todusId', 'todusId');
    contacts.createIndex('by_updatedAt', 'updatedAt');

    const conversations = db.createObjectStore('conversations', { keyPath: 'jid' });
    conversations.createIndex('by_lastMessageAt', 'lastMessageAt');
    conversations.createIndex('by_kind', 'kind');
    conversations.createIndex('by_pinned', 'isPinned');

    const messages = db.createObjectStore('messages', { keyPath: 'id' });
    messages.createIndex('by_conversation_time', ['conversationJid', 'timestamp']);
    messages.createIndex('by_clientId', 'clientId');
    messages.createIndex('by_stanzaId', 'stanzaId');
    messages.createIndex('by_status', 'state');
    messages.createIndex('by_type', 'type');

    const attachments = db.createObjectStore('attachments', { keyPath: 'id' });
    attachments.createIndex('by_messageId', 'messageId');
    attachments.createIndex('by_status', 'status');

    const groups = db.createObjectStore('groups', { keyPath: 'jid' });
    groups.createIndex('by_updatedAt', 'updatedAt');
    groups.createIndex('by_name', 'name');

    const members = db.createObjectStore('group_members', { keyPath: ['groupJid', 'userJid'] });
    members.createIndex('by_group', 'groupJid');
    members.createIndex('by_user', 'userJid');
    members.createIndex('by_role', 'role');

    const blocked = db.createObjectStore('blocked', { keyPath: 'username' });
    blocked.createIndex('by_blockedAt', 'blockedAt');

    const outbox = db.createObjectStore('outbox', { keyPath: 'clientId' });
    outbox.createIndex('by_status', 'state');
    outbox.createIndex('by_nextAttemptAt', 'nextAttemptAt');

    db.createObjectStore('drafts', { keyPath: 'conversationJid' });

    const calls = db.createObjectStore('calls', { keyPath: 'id' });
    calls.createIndex('by_startedAt', 'startedAt');

    const products = db.createObjectStore('products', { keyPath: ['todusId', 'id'] });
    products.createIndex('by_updatedAt', 'updatedAt');
    products.createIndex('by_tag', 'tags', { multiEntry: true });

    const certified = db.createObjectStore('certified', { keyPath: 'uid' });
    certified.createIndex('by_name', 'name');

    db.createObjectStore('settings', { keyPath: 'key' });

    const logs = db.createObjectStore('logs', { keyPath: 'id' });
    logs.createIndex('by_timestamp', 'timestamp');
    logs.createIndex('by_level', 'level');
  }
}
