import { useEffect, useState } from 'react';
import { dbEvents } from '@/lib/db/events';
import { contactsRepo } from '@/lib/db/repositories/contacts';
import type { ContactRecord } from '@/lib/db/schema';
import { logger } from '@/lib/logger';
import { normalizeJid } from '@/lib/profiles/contact-profiles';

/** Contactos locales (perfil ToDus + presencia) para los JIDs indicados. */
export function useLocalContacts(
  jids: (string | null | undefined)[],
): Record<string, ContactRecord> {
  const key = [...new Set(jids.map(jid => (jid ? normalizeJid(jid) : '')).filter(Boolean))]
    .sort()
    .join('|');
  const [contacts, setContacts] = useState<Record<string, ContactRecord>>({});

  useEffect(() => {
    let alive = true;
    const keys = key ? key.split('|') : [];

    const load = async () => {
      try {
        const entries = await Promise.all(
          keys.map(async jid => [jid, await contactsRepo.get(jid)] as const),
        );
        if (!alive) return;
        const next: Record<string, ContactRecord> = {};
        for (const [jid, record] of entries) {
          if (record) next[jid] = record;
        }
        setContacts(next);
      } catch (error) {
        logger.warn('No se pudieron leer los contactos locales del grupo', {
          error: String(error),
        });
      }
    };

    void load();
    const unsubscribe = dbEvents.on('contacts:changed', () => {
      void load();
    });
    return () => {
      alive = false;
      unsubscribe();
    };
  }, [key]);

  return contacts;
}
