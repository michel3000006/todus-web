/** Backoff exponencial con jitter para reintentos de conexión SSE. */
const DEFAULT_INITIAL_MS = 1000;
const DEFAULT_MAX_MS = 30_000;

export class Backoff {
  private currentMs: number;
  private readonly initialMs: number;
  private readonly maxMs: number;

  constructor(initialMs = DEFAULT_INITIAL_MS, maxMs = DEFAULT_MAX_MS) {
    this.initialMs = initialMs;
    this.maxMs = maxMs;
    this.currentMs = initialMs;
  }

  /** Devuelve el siguiente delay y avanza el backoff. */
  next(): number {
    const jitter = Math.random() * 0.3; // hasta 30% de jitter
    const delay = this.currentMs * (1 + jitter);
    this.currentMs = Math.min(this.currentMs * 2, this.maxMs);
    return delay;
  }

  /** Reinicia el backoff al valor inicial. */
  reset(): void {
    this.currentMs = this.initialMs;
  }
}

export function createBackoff(initialMs?: number, maxMs?: number): Backoff {
  return new Backoff(initialMs, maxMs);
}