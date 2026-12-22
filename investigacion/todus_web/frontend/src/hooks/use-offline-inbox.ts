import { useCallback, useEffect, useState } from 'react';
import type { OfflineMessageDTO } from '@/lib/api/offline';
import { useOnline } from '@/hooks/use-online';
import { confirmOfflineItem, confirmOfflineItems, fetchOfflineInbox } from '@/lib/offline/inbox';

export interface UseOfflineInboxState {
  items: OfflineMessageDTO[];
  loading: boolean;
  error: string | null;
  online: boolean;
  confirmingId: string | null;
  confirmingAll: boolean;
  refresh: () => Promise<void>;
  confirm: (id: string) => Promise<boolean>;
  confirmAll: () => Promise<void>;
}

export function useOfflineInbox(): UseOfflineInboxState {
  const online = useOnline();
  const [items, setItems] = useState<OfflineMessageDTO[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmingId, setConfirmingId] = useState<string | null>(null);
  const [confirmingAll, setConfirmingAll] = useState(false);

  const refresh = useCallback(async () => {
    if (!navigator.onLine) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const result = await fetchOfflineInbox();
      setItems(result.items);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo leer la bandeja offline.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh, online]);

  const confirm = useCallback(async (id: string): Promise<boolean> => {
    setConfirmingId(id);
    setError(null);
    try {
      await confirmOfflineItem(id);
      setItems(prev => prev.filter(item => item.id !== id));
      return true;
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo confirmar el mensaje offline.');
      return false;
    } finally {
      setConfirmingId(null);
    }
  }, []);

  const confirmAll = useCallback(async (): Promise<void> => {
    if (items.length === 0) return;
    setConfirmingAll(true);
    setError(null);
    try {
      const result = await confirmOfflineItems(items.map(item => item.id));
      const acked = new Set(result.acked);
      setItems(prev => prev.filter(item => !acked.has(item.id)));
      if (result.failed.length > 0) {
        setError(`No se pudieron confirmar ${result.failed.length} mensaje(s).`);
      }
    } finally {
      setConfirmingAll(false);
    }
  }, [items]);

  return {
    items,
    loading,
    error,
    online,
    confirmingId,
    confirmingAll,
    refresh,
    confirm,
    confirmAll,
  };
}
