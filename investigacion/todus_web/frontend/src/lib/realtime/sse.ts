/** Conexión SSE con reconexión automática y backoff exponencial. */
import { env } from '@/lib/env';
import { logger } from '@/lib/logger';

export type SseEventHandler = (event: { type: string; data: unknown; seq?: number }) => void;

interface SseConfig {
  url: string;
  lastEventId: number | null;
  onEvent: SseEventHandler;
  onOpen?: () => void;
  onClose?: () => void;
  onError?: (error: unknown) => void;
}

let backoff = 1000;
const MAX_BACKOFF = 30_000;

const EVENT_TYPES = [
  'hello',
  'message',
  'presence',
  'receipt',
  'session',
  'group',
  'error',
  'resync',
];

function resetBackoff(): void {
  backoff = 1000;
}

function nextBackoff(): number {
  const delay = backoff;
  backoff = Math.min(backoff * 2, MAX_BACKOFF);
  return delay;
}

export class SseClient {
  private eventSource: EventSource | null = null;
  private readonly config: SseConfig;
  private closed = false;
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private lastSeq: number | null;

  constructor(config: SseConfig) {
    this.config = config;
    this.lastSeq = config.lastEventId ?? 0;
  }

  private buildUrl(): string {
    const base = env.apiBaseUrl || (typeof window !== 'undefined' ? window.location.origin : '');
    const separator = this.config.url.includes('?') ? '&' : '?';
    const lastEventId = this.lastSeq ?? 0;
    return `${base}${this.config.url}${separator}last_event_id=${lastEventId}`;
  }

  connect(): void {
    if (this.closed) return;

    const url = this.buildUrl();
    logger.debug('Conectando SSE', { url });

    try {
      // La cookie HttpOnly de sesión debe viajar también cuando el BFF está en
      // otro origen (Render static site + Web Service separados).
      this.eventSource = new EventSource(url, { withCredentials: true });

      this.eventSource.onopen = () => {
        logger.info('SSE conectado');
        resetBackoff();
        this.config.onOpen?.();
      };

      const dispatch = (type: string) => (event: MessageEvent) => {
        try {
          const data = event.data ? JSON.parse(event.data) : {};
          const seq = event.lastEventId ? parseInt(event.lastEventId, 10) : undefined;
          const validSeq = typeof seq === 'number' && Number.isFinite(seq) ? seq : undefined;
          if (validSeq !== undefined) {
            // Un `hello` con seq menor indica que el backend/sesión reinició su
            // contador: debemos adoptar el nuevo cursor en lugar de conservar el
            // antiguo (que haría replay/reset en cada reconexión).
            if (type === 'hello') {
              this.lastSeq = validSeq;
            } else {
              this.lastSeq = Math.max(this.lastSeq ?? 0, validSeq);
            }
          }
          this.config.onEvent({ type, data, seq: validSeq });
        } catch (error) {
          logger.warn('SSE mensaje inválido', { error: String(error) });
        }
      };

      for (const type of EVENT_TYPES) {
        this.eventSource.addEventListener(type, dispatch(type) as EventListener);
      }

      this.eventSource.onerror = error => {
        logger.warn('SSE error', { error: String(error) });
        this.eventSource?.close();
        this.eventSource = null;
        this.config.onError?.(error);
        this.scheduleReconnect();
      };
    } catch (error) {
      logger.error('SSE falló al conectar', { error: String(error) });
      this.scheduleReconnect();
    }
  }

  private scheduleReconnect(): void {
    if (this.closed || this.reconnectTimer) return;
    const delay = nextBackoff();
    logger.info('Reconectando SSE', { delayMs: delay });
    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = null;
      this.connect();
    }, delay);
  }

  /** Reinicia la conexión SSE (útil tras cambio de sesión o resync). */
  restart(): void {
    this.stop();
    this.closed = false;
    resetBackoff();
    this.connect();
  }

  stop(): void {
    this.closed = true;
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    this.eventSource?.close();
    this.eventSource = null;
    this.config.onClose?.();
  }

  isConnected(): boolean {
    return this.eventSource?.readyState === EventSource.OPEN;
  }
}

export function createSseClient(config: SseConfig): SseClient {
  return new SseClient(config);
}
