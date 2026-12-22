/** Procesa los mensajes pendientes del outbox y los envía al backend. */
import { outboxRepo } from '@/lib/db/repositories/outbox';
import { messagesRepo } from '@/lib/db/repositories/messages';
import { messagesApi } from '@/lib/api/messages';
import { dbEvents } from '@/lib/db/events';
import { logger } from '@/lib/logger';
import type { OutboxRecord } from '@/lib/db/schema';

const PROCESSING_INTERVAL_MS = 3000;

let timer: ReturnType<typeof setTimeout> | null = null;
let running = false;

export class OutboxWorker {
  private active = false;

  start(): void {
    if (this.active) return;
    this.active = true;
    void this.processLoop();
  }

  stop(): void {
    this.active = false;
    if (timer) {
      clearTimeout(timer);
      timer = null;
    }
  }

  private async processLoop(): Promise<void> {
    while (this.active) {
      if (running) {
        await new Promise(resolve => setTimeout(resolve, PROCESSING_INTERVAL_MS));
        continue;
      }
      try {
        await this.processPending();
      } catch (error) {
        logger.warn('Outbox worker cycle failed', { error: String(error) });
      }
      await new Promise(resolve => setTimeout(resolve, PROCESSING_INTERVAL_MS));
    }
  }

  private async processPending(): Promise<void> {
    running = true;
    try {
      const pending = await outboxRepo.getPending();
      if (pending.length === 0) return;

      for (const item of pending) {
        if (!this.active) break;
        await this.processItem(item);
      }
    } finally {
      running = false;
    }
  }

  private async processItem(item: OutboxRecord): Promise<void> {
    const payload = item.payload as { kind: string; body?: string };
    if (payload.kind !== 'text') {
      await outboxRepo.update(item.clientId, { state: 'failed', lastError: 'tipo no soportado por el worker' });
      return;
    }

    try {
      const response = await messagesApi.send({
        to: item.conversationJid,
        client_id: item.clientId,
        type: 'text',
        body: payload.body ?? '',
      });

      await outboxRepo.delete(item.clientId);
      const now = new Date().toISOString();

      await messagesRepo.save({
        id: item.clientId,
        clientId: item.clientId,
        stanzaId: response.stanza_ids.split(',')[0] || null,
        conversationJid: item.conversationJid,
        senderJid: null,
        senderUsername: null,
        direction: 'outgoing',
        type: 'text',
        body: payload.body ?? '',
        timestamp: item.createdAt,
        receivedAt: item.createdAt,
        state: 'sent',
        errorCode: null,
        errorMessage: null,
        replyToId: null,
        forwardedFrom: null,
        editedAt: null,
        deletedAt: null,
        reactions: [],
        mentions: [],
        metadata: {},
        rawExtension: null,
        createdAt: item.createdAt,
        updatedAt: now,
      });

      dbEvents.emit('messages:new', { message: { id: item.clientId, conversationJid: item.conversationJid } as unknown, duplicate: false });
      logger.info('Mensaje del outbox enviado', { clientId: item.clientId });
    } catch (error) {
      await outboxRepo.incrementAttempts(item.clientId, String(error));
      logger.warn('Fallo enviando mensaje del outbox', { clientId: item.clientId, error: String(error) });
    }
  }
}

export const outboxWorker = new OutboxWorker();
