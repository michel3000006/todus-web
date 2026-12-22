/** Elección de líder entre pestañas usando Web Locks + BroadcastChannel.
 * Solo una pestaña mantiene la conexión SSE activa; las demás escuchan por
 * BroadcastChannel. Las pestañas que no son líder dejan su solicitud encolada
 * en Web Locks para tomar el relevo automáticamente si la líder se cierra.
 */
import { logger } from '@/lib/logger';

const LOCK_NAME = 'td_sse_leader';
const BROADCAST_CHANNEL = 'td_sse_events';
const LAST_SEQ_KEY = 'td_sse_last_seq';

type LeaderHandler = (event: { type: string; data: unknown; seq?: number }) => void;

interface BroadcastPayload {
  kind: 'sse_event';
  event: { type: string; data: unknown; seq?: number };
}

function readStoredSeq(): number {
  try {
    if (typeof localStorage === 'undefined') return 0;
    const raw = localStorage.getItem(LAST_SEQ_KEY);
    const parsed = raw ? parseInt(raw, 10) : 0;
    return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
  } catch {
    return 0;
  }
}

function writeStoredSeq(seq: number): void {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(LAST_SEQ_KEY, String(seq));
    }
  } catch {
    // ignore
  }
}

export class SseLeader {
  private channel: BroadcastChannel | null = null;
  private isLeader = false;
  private abort: AbortController | null = null;
  private holdResolve: (() => void) | null = null;
  private acquirePromise: Promise<boolean> | null = null;
  private lastSeq = readStoredSeq();
  private readonly handlers: LeaderHandler[] = [];

  constructor() {
    this.initBroadcastChannel();
  }

  private initBroadcastChannel(): void {
    if (typeof BroadcastChannel === 'undefined') return;
    try {
      this.channel = new BroadcastChannel(BROADCAST_CHANNEL);
      this.channel.onmessage = event => {
        const data = event.data as Partial<BroadcastPayload> | undefined;
        if (data?.kind !== 'sse_event' || !data.event) return;
        if (data.event.type === 'hello') {
          this.resetSeq(data.event.seq);
        } else {
          this.trackSeq(data.event.seq);
        }
        if (!this.isLeader) {
          this.runHandlers(data.event);
        }
      };
    } catch (error) {
      logger.warn('No se pudo crear BroadcastChannel', { error: String(error) });
    }
  }

  private trackSeq(seq: number | undefined): void {
    if (typeof seq !== 'number' || !Number.isFinite(seq) || seq <= this.lastSeq) return;
    this.lastSeq = seq;
    writeStoredSeq(seq);
  }

  /** Adopta el cursor del backend tras un reinicio de sesión/servidor. */
  private resetSeq(seq: number | undefined): void {
    if (typeof seq !== 'number' || !Number.isFinite(seq) || seq < 0) return;
    this.lastSeq = seq;
    writeStoredSeq(seq);
  }

  /** Solicita el liderazgo mediante Web Locks API.
   * Si otra pestaña es líder, la solicitud queda encolada y se resuelve en
   * cuanto esa pestaña libere el lock o se cierre.
   */
  async tryAcquire(): Promise<boolean> {
    if (this.isLeader) return true;
    if (this.acquirePromise) return this.acquirePromise;
    if (typeof navigator === 'undefined' || !('locks' in navigator)) {
      // Sin Web Locks: cada pestaña abre su propio SSE (los eventos son idempotentes).
      this.isLeader = true;
      return true;
    }

    const abort = new AbortController();
    this.abort = abort;
    const request = new Promise<boolean>(resolve => {
      let settled = false;
      const finish = (value: boolean) => {
        if (!settled) {
          settled = true;
          resolve(value);
        }
      };

      let releaseHold: (() => void) | null = null;
      const hold = new Promise<void>(holdResolve => {
        releaseHold = holdResolve;
      });
      this.holdResolve = () => releaseHold?.();

      try {
        void (navigator as unknown as LocksNavigator).locks
          .request(LOCK_NAME, { mode: 'exclusive', signal: abort.signal }, async lock => {
            if (abort.signal.aborted) {
              finish(false);
              return;
            }
            if (!lock) {
              finish(false);
              return;
            }
            this.isLeader = true;
            logger.info('SSE líder adquirido');
            finish(true);
            await hold;
            this.isLeader = false;
          })
          .catch(error => {
            if (abort.signal.aborted) {
              finish(false);
              return;
            }
            // Si Web Locks falla, seguimos como líder único de esta pestaña para
            // no dejar la app sin conexión SSE (la deduplicación es idempotente).
            logger.warn('No se pudo adquirir el liderazgo SSE; conectando igualmente', {
              error: String(error),
            });
            this.isLeader = true;
            finish(true);
          });
      } catch (error) {
        logger.warn('No se pudo solicitar el lock SSE; conectando igualmente', {
          error: String(error),
        });
        this.isLeader = true;
        finish(true);
      }
    });

    this.acquirePromise = request;
    try {
      return await request;
    } finally {
      if (this.acquirePromise === request) this.acquirePromise = null;
      if (this.abort === abort) this.abort = null;
    }
  }

  /** Libera el liderazgo o cancela una solicitud aún encolada. */
  release(): void {
    if (!this.isLeader && this.abort) {
      this.abort.abort();
    }
    this.isLeader = false;
    const resolve = this.holdResolve;
    this.holdResolve = null;
    resolve?.();
    logger.info('SSE líder liberado');
  }

  /** Registra un manejador de eventos SSE. */
  onEvent(handler: LeaderHandler): void {
    if (!this.handlers.includes(handler)) this.handlers.push(handler);
  }

  /** Remueve un manejador. */
  offEvent(handler: LeaderHandler): void {
    const idx = this.handlers.indexOf(handler);
    if (idx >= 0) this.handlers.splice(idx, 1);
  }

  private runHandlers(event: { type: string; data: unknown; seq?: number }): void {
    for (const handler of this.handlers) {
      try {
        handler(event);
      } catch (error) {
        logger.error('Error en manejador SSE', { error: String(error) });
      }
    }
  }

  /** Difunde un evento a todas las pestañas (solo el líder lo hace). */
  dispatch(event: { type: string; data: unknown; seq?: number }): void {
    if (event.type === 'hello') {
      this.resetSeq(event.seq);
    } else {
      this.trackSeq(event.seq);
    }
    this.runHandlers(event);

    if (this.isLeader && this.channel) {
      try {
        const payload: BroadcastPayload = { kind: 'sse_event', event };
        this.channel.postMessage(payload);
      } catch {
        // ignore
      }
    }
  }

  /** Último seq conocido (propio o recibido por BroadcastChannel). */
  getLastSeq(): number {
    return this.lastSeq;
  }

  getIsLeader(): boolean {
    return this.isLeader;
  }

  async destroy(): Promise<void> {
    this.release();
    if (this.channel) {
      this.channel.close();
      this.channel = null;
    }
  }
}

interface Lock {
  name?: string;
}

interface LocksNavigator {
  locks: {
    request: (
      name: string,
      options: { mode?: string; ifAvailable?: boolean; signal?: AbortSignal } | undefined,
      callback: (lock: Lock | null) => Promise<void> | void,
    ) => Promise<unknown>;
  };
}

let leaderInstance: SseLeader | null = null;

export function getSseLeader(): SseLeader {
  if (!leaderInstance) {
    leaderInstance = new SseLeader();
  }
  return leaderInstance;
}
