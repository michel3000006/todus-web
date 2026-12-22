import type { PresenceShow } from '@/lib/db/schema';

export const PRESENCE_LABELS: Record<PresenceShow, string> = {
  chat: 'En línea',
  online: 'En línea',
  away: 'Ausente',
  xa: 'Ausente prolongado',
  dnd: 'No molestar',
  offline: 'Desconectado',
  unknown: 'Desconocido',
};

const VALID_PRESENCE = new Set<PresenceShow>([
  'chat',
  'online',
  'away',
  'xa',
  'dnd',
  'offline',
  'unknown',
]);

/** Normaliza `show`/`type` de XMPP a los valores de la UI. */
export function normalizePresenceShow(value: unknown, stanzaType?: unknown): PresenceShow {
  const rawShow = typeof value === 'string' ? value.trim().toLowerCase() : '';
  const rawType = typeof stanzaType === 'string' ? stanzaType.trim().toLowerCase() : '';
  if (rawType === 'unavailable' || rawType === 'error' || rawShow === 'unavailable') {
    return 'offline';
  }
  if (rawShow === 'offline') return 'offline';
  if (rawShow === 'chat' || rawShow === 'away' || rawShow === 'xa' || rawShow === 'dnd') {
    return rawShow;
  }
  if (rawShow === '' || rawShow === 'online' || rawShow === 'available') {
    return 'online';
  }
  if (VALID_PRESENCE.has(rawShow as PresenceShow)) return rawShow as PresenceShow;
  return 'unknown';
}

export function presenceLabel(show: PresenceShow, status?: string | null): string {
  const trimmed = status?.trim();
  if (trimmed) return trimmed;
  return PRESENCE_LABELS[show] ?? PRESENCE_LABELS.unknown;
}

export function isOnlinePresence(show: PresenceShow): boolean {
  return show === 'chat' || show === 'online';
}
