/** Sincronización de eventos desde el endpoint /sync con manejo de RESYNC_REQUIRED. */
import { apiRequest } from '@/lib/api/client';
import type { components } from '@/lib/api/schema';
import { logger } from '@/lib/logger';
import { dbEvents } from '@/lib/db/events';
import { metaRepo } from '@/lib/db/repositories/app-meta';

type SyncResponse = components['schemas']['SyncResponse'];

const SYNC_ENDPOINT = '/sync';

export interface SyncEvent {
  seq: number;
  type: string;
  payload: Record<string, unknown>;
}

export interface SyncResult {
  events: SyncEvent[];
  nextSeq: number;
  resyncRequired: boolean;
  serverInstance: string;
  serverTime: string;
}

/** Obtiene eventos desde el cursor dado. Lanza error si RESYNC_REQUIRED. */
export async function syncSince(since: number): Promise<SyncResult> {
  const response = await apiRequest<SyncResponse>(`${SYNC_ENDPOINT}?since=${since}`);

  const events: SyncEvent[] = response.events.map((e: { seq: number; type: string; payload: Record<string, unknown> }) => ({
    seq: e.seq,
    type: e.type,
    payload: e.payload,
  }));

  const nextSeq = response.next;
  const resyncRequired = response.resync_required;
  const serverInstance = response.server_instance;
  const serverTime = response.server_time;

  // Guardar el cursor de evento si avanzó
  if (nextSeq > 0) {
    await metaRepo.setLastEventSeq(nextSeq);
  }

  logger.debug('Sync recibido', { since, nextSeq, resyncRequired, serverInstance });

  return {
    events,
    nextSeq,
    resyncRequired,
    serverInstance,
    serverTime,
  };
}

/** Obtiene el último seq guardado localmente. */
export async function getLastSyncSeq(): Promise<number> {
  return metaRepo.getLastEventSeq();
}

/** Verifica si el server_instance ha cambiado (indica reinicio del backend). */
export async function checkServerInstance(currentInstance: string | null): Promise<boolean> {
  if (!currentInstance) return false;
  try {
    const result = await syncSince(0);
    if (result.serverInstance !== currentInstance) {
      logger.warn('Server instance cambió', {
        previous: currentInstance,
        current: result.serverInstance,
      });
      return true;
    }
    return false;
  } catch {
    return false;
  }
}

/** Emitir eventos sincronizados al bus de eventos. */
export function emitSyncEvents(events: SyncEvent[]): void {
  for (const event of events) {
    dbEvents.emit('sync:event', event);
  }
}

let lastKnownInstance: string | null = null;

/** Inicializar sincronización: obtener server_instance y guardar como referencia. */
export async function initSync(): Promise<void> {
  try {
    const result = await syncSince(0);
    lastKnownInstance = result.serverInstance;
    emitSyncEvents(result.events);
  } catch (error) {
    logger.warn('Sync inicial falló', { error: String(error) });
  }
}

/** Comprobar si el servidor se reinició (server_instance cambió). */
export async function checkServerChanged(): Promise<boolean> {
  try {
    const changed = await checkServerInstance(lastKnownInstance);
    if (changed) {
      lastKnownInstance = null;
    }
    return changed;
  } catch {
    return false;
  }
}