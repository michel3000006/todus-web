/** Envío de acuses de entrega/lectura y marcadores para mensajes entrantes. */
import { receiptsApi } from '@/lib/api/offline';
import { messagesRepo } from '@/lib/db/repositories/messages';
import { logger } from '@/lib/logger';
import type { MessageRecord } from '@/lib/db/schema';

function receiptMessageIds(messages: MessageRecord[]): string[] {
  const ids = new Set<string>();
  for (const message of messages) {
    if (message.direction !== 'incoming') continue;
    const id = message.stanzaId || message.id;
    if (id) ids.add(id);
  }
  return [...ids];
}

/** Marca en el servidor como leídos los mensajes entrantes de una conversación. */
export async function sendReadReceipts(
  messages: MessageRecord[],
  to?: string,
): Promise<number> {
  const ids = receiptMessageIds(messages);
  if (ids.length === 0) return 0;
  try {
    const response = await receiptsApi.sendReceipts(ids, 'read', to);
    const room = to ?? messages[0]?.senderJid ?? undefined;
    const firstId = ids[0];
    if (room && firstId) {
      try {
        await receiptsApi.sendMarker(firstId, room, 'displayed', room);
      } catch (markerError) {
        logger.debug('Marcador ToDus no disponible', { error: String(markerError) });
      }
    }
    return response.acknowledged;
  } catch (error) {
    logger.warn('No se pudo enviar el acuse de lectura', { error: String(error) });
    return 0;
  }
}

/** Envía un acuse de entrega/marca de chat por un mensaje entrante. */
export async function sendDeliveredReceipt(
  message: MessageRecord,
  to?: string,
): Promise<boolean> {
  if (message.direction !== 'incoming') return false;
  const id = message.stanzaId || message.id;
  if (!id) return false;
  try {
    await receiptsApi.sendChatMarker(
      id,
      'received',
      to ?? message.senderJid ?? undefined,
    );
    return true;
  } catch (error) {
    logger.warn('No se pudo enviar el acuse de entrega', { error: String(error) });
    return false;
  }
}

/** Confirma un recibo localmente sin degradar el estado existente. */
export async function applyIncomingReceipt(messageId: string, state: string): Promise<void> {
  await messagesRepo.applyReceipt(messageId, state);
}

/** Envía un tdack de ToDus (si el servidor lo admite). */
export async function sendTdackReceipt(
  messageId: string,
  origin: string,
  to?: string,
): Promise<boolean> {
  try {
    await receiptsApi.sendTdack(messageId, origin, to);
    return true;
  } catch (error) {
    logger.debug('tdack no disponible', { error: String(error) });
    return false;
  }
}
