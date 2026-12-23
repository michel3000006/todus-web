/** Notificaciones: permissiones, badge de pestaña y silencios por chat. */
import { logger } from '@/lib/logger';
import { dbEvents } from '@/lib/db/events';
import type { DbEventName } from '@/lib/db/events';

export const NOTIFICATION_PERMISSION_GRANTED = 'granted';
export const NOTIFICATION_PERMISSION_DENIED = 'denied';
export const NOTIFICATION_PERMISSION_DEFAULT = 'default';

const MUTED_CHATS_KEY = 'td_muted_chats';

/** Solicita permiso para mostrar notificaciones del navegador. */
export async function requestNotificationPermission(): Promise<NotificationPermission> {
  if (typeof Notification === 'undefined') {
    logger.warn('Notification API no disponible en este navegador');
    return NOTIFICATION_PERMISSION_DENIED;
  }

  const current = Notification.permission;
  if (current === NOTIFICATION_PERMISSION_GRANTED) {
    return current;
  }

  try {
    const permission = await Notification.requestPermission();
    logger.info('Permiso de notificaciones', { permission });
    return permission;
  } catch (error) {
    logger.error('Error solicitando permiso de notificaciones', { error: String(error) });
    return NOTIFICATION_PERMISSION_DENIED;
  }
}

/** Comprueba si las notificaciones están habilitadas. */
export function areNotificationsEnabled(): boolean {
  if (typeof Notification === 'undefined') return false;
  return Notification.permission === NOTIFICATION_PERMISSION_GRANTED;
}

/** Muestra una notificación nativa del navegador. */
export function showNotification(
  title: string,
  options?: NotificationOptions,
): Notification | null {
  if (!areNotificationsEnabled()) {
    logger.debug('Notificaciones no habilitadas');
    return null;
  }

  try {
    const notification = new Notification(title, {
      icon: '/icons/icon.svg',
      badge: '/icons/icon.svg',
      ...options,
    });
    notification.onclick = () => {
      try {
        window.focus();
        const tag = notification.tag;
        if (tag && tag.includes('@')) {
          window.location.assign(`/chats/${encodeURIComponent(tag)}`);
        }
      } catch {
        // ignore
      }
      notification.close();
    };
    return notification;
  } catch (error) {
    logger.error('Error mostrando notificación', { error: String(error) });
    return null;
  }
}

/** Establece el badge de la pestaña (número de no leídos). */
export async function setBadge(count: number): Promise<void> {
  if (count <= 0) {
    await clearBadge();
    return;
  }

  try {
    const setBadgeFn = (navigator as unknown as AppBadge).setAppBadge;
    if (setBadgeFn) {
      await setBadgeFn(count);
    }
  } catch (error) {
    logger.debug('No se pudo establecer badge', { error: String(error) });
  }
}

/** Limpia el badge de la pestaña. */
export async function clearBadge(): Promise<void> {
  try {
    const clearBadgeFn = (navigator as unknown as AppBadge).clearAppBadge;
    if (clearBadgeFn) {
      await clearBadgeFn();
    }
  } catch (error) {
    logger.debug('No se pudo limpiar badge', { error: String(error) });
  }
}

/** Obtiene los JIDs de chats silenciados desde localStorage. */
function getMutedChats(): Set<string> {
  if (typeof localStorage === 'undefined') return new Set();
  try {
    const raw = localStorage.getItem(MUTED_CHATS_KEY);
    if (!raw) return new Set();
    return new Set(JSON.parse(raw));
  } catch {
    return new Set();
  }
}

/** Guarda los JIDs de chats silenciados en localStorage. */
function saveMutedChats(muted: Set<string>): void {
  if (typeof localStorage === 'undefined') return;
  try {
    localStorage.setItem(MUTED_CHATS_KEY, JSON.stringify([...muted]));
  } catch {
    // ignore
  }
}

/** Comprueba si un chat está silenciado. */
export function isChatMuted(jid: string): boolean {
  return getMutedChats().has(jid);
}

/** Activa o desactiva el silencio de un chat. */
export function toggleChatMute(jid: string): boolean {
  const muted = getMutedChats();
  const newMuted = !muted.has(jid);

  if (newMuted) {
    muted.add(jid);
  } else {
    muted.delete(jid);
  }

  saveMutedChats(muted);

  if (newMuted) {
    logger.info('Chat silenciado', { jid });
  } else {
    logger.info('Chat desilenciado', { jid });
  }

  return newMuted;
}

function messagePreview(message: {
  body?: string | null;
  type?: string;
}): string {
  if (message.body?.trim()) return message.body.trim();
  return message.type && message.type !== 'text' ? `[${message.type}]` : 'Nuevo mensaje';
}

function isViewingConversation(jid: string): boolean {
  if (typeof window === 'undefined' || typeof document === 'undefined') return false;
  if (document.visibilityState !== 'visible') return false;
  try {
    const path = decodeURIComponent(window.location.pathname).toLowerCase();
    return path === `/chats/${jid.split('/')[0]?.toLowerCase() ?? ''}`;
  } catch {
    return false;
  }
}

let notificationsInitialized = false;
let notificationListenerAttached = false;

/** Inicializa el sistema de notificaciones (idempotente entre montajes). */
export async function initNotifications(): Promise<void> {
  if (!notificationListenerAttached) {
    notificationListenerAttached = true;
    // Escuchar eventos de nuevos mensajes para mostrar notificaciones
    dbEvents.on('messages:new' as DbEventName, (detail: unknown) => {
      const evt = detail as
        | {
            duplicate?: boolean;
            message?: {
              jid?: string;
              conversationJid?: string;
              body?: string | null;
              type?: string;
              senderName?: string;
              senderUsername?: string | null;
              direction?: string;
            };
          }
        | undefined;
      const message = evt?.message;
      if (!message || evt?.duplicate || message.direction !== 'incoming') return;

      const jid = message.conversationJid || message.jid || '';
      if (jid && isChatMuted(jid)) {
        logger.debug('Notificación silenciada por mute de chat', { jid });
        return;
      }
      if (jid && isViewingConversation(jid)) return;

      const sender = message.senderName || message.senderUsername || jid.split('@')[0] || 'Nuevo mensaje';
      showNotification(sender, {
        body: messagePreview(message),
        tag: jid || sender,
      });
    });
  }

  if (notificationsInitialized) return;
  notificationsInitialized = true;

  const permission = await requestNotificationPermission();

  if (permission === NOTIFICATION_PERMISSION_GRANTED) {
    logger.info('Notificaciones habilitadas');
  } else {
    logger.debug('Notificaciones no habilitadas', { permission });
  }
}

let badgeCount = 0;

/** Actualiza el badge de no leídos y lo refleja en la pestaña. */
export function setUnreadCount(count: number): void {
  badgeCount = count;
  void setBadge(count);

  if (typeof document !== 'undefined') {
    if (count === 0) {
      document.title = 'ToDus Web';
    } else {
      document.title = `(${count}) ToDus Web`;
    }
  }
}

export function getUnreadCount(): number {
  return badgeCount;
}

interface AppBadge {
  setAppBadge?: (count: number) => Promise<void>;
  clearAppBadge?: () => Promise<void>;
}