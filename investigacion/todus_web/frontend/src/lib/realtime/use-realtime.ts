/** Hook de tiempo real: SSE + líder + manejo de eventos.
 *
 * La conexión es compartida por toda la aplicación (singleton) para que los
 * mensajes entrantes se guarden en IndexedDB aunque el usuario no esté dentro
 * de la pantalla de un chat.
 */
import { useEffect, useReducer } from 'react';
import { useSessionStore } from '@/stores/session';
import { SseClient } from '@/lib/realtime/sse';
import { getSseEventHandler } from '@/lib/realtime/event-handler';
import { getSseLeader } from '@/lib/realtime/leader';
import { outboxWorker } from '@/lib/outbox/worker';
import { logger } from '@/lib/logger';

interface RealtimeState {
  isConnected: boolean;
  isLeader: boolean;
}

let realtimeState: RealtimeState = { isConnected: false, isLeader: false };
const stateListeners = new Set<() => void>();

function notifyState(): void {
  for (const listener of stateListeners) {
    try {
      listener();
    } catch {
      // ignore
    }
  }
}

function setRealtimeState(patch: Partial<RealtimeState>): void {
  if (
    (patch.isConnected === undefined || patch.isConnected === realtimeState.isConnected) &&
    (patch.isLeader === undefined || patch.isLeader === realtimeState.isLeader)
  ) {
    return;
  }
  realtimeState = { ...realtimeState, ...patch };
  notifyState();
}

let sseClient: SseClient | null = null;
let activeConsumers = 0;
let stopTimer: ReturnType<typeof setTimeout> | null = null;
let started = false;
let generation = 0;
let handlerRegistered = false;

function handleLeaderEvent(event: { type: string; data: unknown; seq?: number }): void {
  getSseEventHandler().handle(event);
}

function ensureHandlerRegistered(): void {
  if (handlerRegistered) return;
  getSseLeader().onEvent(handleLeaderEvent);
  handlerRegistered = true;
}

function handleOnline(): void {
  if (sseClient && !sseClient.isConnected()) {
    logger.info('Conexión recuperada; reiniciando SSE');
    sseClient.restart();
  }
}

function startSse(): void {
  if (sseClient) return;
  ensureHandlerRegistered();
  const leader = getSseLeader();
  const client = new SseClient({
    url: '/api/v1/events',
    lastEventId: leader.getLastSeq() || null,
    onOpen: () => setRealtimeState({ isConnected: true }),
    onEvent: event => {
      setRealtimeState({ isConnected: true });
      getSseLeader().dispatch(event);
    },
    onClose: () => setRealtimeState({ isConnected: false }),
    onError: error => {
      logger.warn('SSE error', { error: String(error) });
      setRealtimeState({ isConnected: false });
    },
  });
  sseClient = client;
  client.connect();
}

async function startRealtime(): Promise<void> {
  if (started) return;
  started = true;
  generation += 1;
  const myGeneration = generation;
  ensureHandlerRegistered();
  outboxWorker.start();

  const leader = getSseLeader();
  const acquired = await leader.tryAcquire();
  if (!started || myGeneration !== generation) {
    if (acquired) leader.release();
    return;
  }

  setRealtimeState({ isLeader: acquired, isConnected: !acquired });
  if (acquired) {
    startSse();
  } else {
    logger.info('SSE en espera; recibiendo eventos de la pestaña líder');
  }
}

function stopRealtimeNow(): void {
  started = false;
  generation += 1;
  sseClient?.stop();
  sseClient = null;
  void getSseLeader().release();
  outboxWorker.stop();
  setRealtimeState({ isConnected: false, isLeader: false });
}

function scheduleStop(): void {
  if (stopTimer) return;
  // Pequeño margen para sobrevivir al doble montaje de React StrictMode.
  stopTimer = setTimeout(() => {
    stopTimer = null;
    if (activeConsumers === 0) stopRealtimeNow();
  }, 50);
}

export function useRealtime(): {
  isConnected: boolean;
  isLeader: boolean;
  reconnect: () => void;
} {
  const account = useSessionStore(state => state.account);
  const initialized = useSessionStore(state => state.initialized);
  const [, forceRender] = useReducer((value: number) => value + 1, 0);

  useEffect(() => {
    const listener = () => forceRender();
    stateListeners.add(listener);
    const unsubscribe = () => {
      stateListeners.delete(listener);
    };

    if (!initialized || !account) return unsubscribe;

    activeConsumers += 1;
    if (stopTimer) {
      clearTimeout(stopTimer);
      stopTimer = null;
    }
    window.addEventListener('online', handleOnline);
    void startRealtime();

    return () => {
      unsubscribe();
      window.removeEventListener('online', handleOnline);
      activeConsumers = Math.max(0, activeConsumers - 1);
      if (activeConsumers === 0) scheduleStop();
    };
  }, [initialized, account]);

  const reconnect = (): void => {
    if (sseClient) {
      sseClient.restart();
    } else {
      stopRealtimeNow();
      void startRealtime();
    }
  };

  return { ...realtimeState, reconnect };
}
