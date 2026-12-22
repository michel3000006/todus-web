export type DbEventName =
  | 'contacts:changed'
  | 'conversations:changed'
  | 'groups:changed'
  | 'blocks:changed'
  | 'settings:changed'
  | 'outbox:changed'
  | 'offline:changed'
  | 'meta:changed'
  | `messages:${string}`
  | 'contacts:presence'
  | 'session:changed'
  | 'session:resync'
  | 'sync:event';

type Listener = (detail: unknown) => void;

class DbEventBus {
  private readonly target = new EventTarget();

  emit(name: DbEventName, detail?: unknown): void {
    this.target.dispatchEvent(new CustomEvent(name, { detail }));
  }

  on(name: DbEventName, listener: Listener): () => void {
    const wrapped = (event: Event) => listener((event as CustomEvent<unknown>).detail);
    this.target.addEventListener(name, wrapped);
    return () => this.target.removeEventListener(name, wrapped);
  }
}

/** Emisor tipado para que los hooks relean IndexedDB sin polling. */
export const dbEvents = new DbEventBus();
