import { useCallback, useEffect, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { contactsApi } from '@/lib/api/contacts';
import { contactsRepo } from '@/lib/db/repositories/contacts';
import { dbEvents } from '@/lib/db/events';
import type { ContactRecord } from '@/lib/db/schema';
import { logger } from '@/lib/logger';

const STALE_TIME = 30_000;

export function useContacts(limit = 50, offset = 0) {
  return useQuery({
    queryKey: ['contacts', 'list', limit, offset],
    queryFn: () => contactsApi.list(limit, offset),
    staleTime: STALE_TIME,
  });
}

export function useContactsHash() {
  return useQuery({
    queryKey: ['contacts', 'hash'],
    queryFn: () => contactsApi.hash(),
    staleTime: STALE_TIME,
  });
}

export function useContactSearch(query: string) {
  const [results, setResults] = useState<ContactRecord[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!query.trim()) {
      setResults([]);
      return;
    }
    let alive = true;
    setLoading(true);
    contactsRepo.search(query)
      .then(data => {
        if (alive) setResults(data);
      })
      .catch(err => {
        logger.warn('Contact search failed', { error: String(err) });
        if (alive) setResults([]);
      })
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => { alive = false; };
  }, [query]);

  return { results, loading };
}

export function useContactsSync() {
  const queryClient = useQueryClient();

  useEffect(() => {
    const unsub = dbEvents.on('contacts:changed', () => {
      queryClient.invalidateQueries({ queryKey: ['contacts', 'list'] });
    });
    return () => unsub();
  }, [queryClient]);
}

export function usePrefetchContacts() {
  const queryClient = useQueryClient();
  return useCallback(async () => {
    await queryClient.prefetchQuery({
      queryKey: ['contacts', 'list', 50, 0],
      queryFn: () => contactsApi.list(50, 0),
      staleTime: STALE_TIME,
    });
  }, [queryClient]);
}