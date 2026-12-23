/** Procesa los mensajes pendientes del outbox y los envía al backend. */
import { outboxRepo } from '@/lib/db/repositories/outbox';
import { messagesRepo } from '@/lib/db/repositories/messages';
import { messagesApi } from '@/lib/api/messages';
import { logger } from '@/lib/logger';
import { messageForError } from '@/lib/api/errors';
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

  async kick(): Promise<void> {
    if (!this.active) return;
    await this.processPending();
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
    const payload = item.payload as any;
    const kind = payload?.kind as string | undefined;

    if (kind !== 'text' && !['image','file','audio','voice','video','sticker'].includes(kind ?? '')) {
      await outboxRepo.update(item.clientId, { state: 'failed', lastError: 'tipo no soportado por el worker' });
      return;
    }

    try {
      await outboxRepo.update(item.clientId, { state: 'sending', lastError: null });
      const existing = await messagesRepo.get(item.clientId);
      if (existing && existing.state !== 'sent') {
        await messagesRepo.save({ ...existing, state: 'sending', errorCode: null, errorMessage: null });
      }

      const response = kind === 'text'
        ? await messagesApi.send({
            to: item.conversationJid,
            client_id: item.clientId,
            type: 'text',
            body: payload.body ?? '',
            reply_to_id: payload.replyToId ?? null,
          })
        : await messagesApi.send({
            to: item.conversationJid,
            client_id: item.clientId,
            type: kind as any,
            body: payload.body ?? null,
            media_du: payload.mediaDu ?? null,
            media_url: payload.mediaUrl ?? null,
            caption: payload.caption ?? payload.body ?? null,
            reply_to_id: payload.replyToId ?? null,
          });

      const stanzaId = response.stanza_ids.split(',').map((v: string) => v.trim()).find(Boolean) ?? null;
      const now = new Date().toISOString();
      const current = existing ?? (await messagesRepo.get(item.clientId));
      if (current) {
        await messagesRepo.save({
          ...current,
          stanzaId,
          state: 'sent',
          errorCode: null,
          errorMessage: null,
          updatedAt: now,
        });
      }

      await outboxRepo.delete(item.clientId);
      logger.info('Mensaje del outbox enviado', { clientId: item.clientId, kind });
    } catch (error) {
      const msg = messageForError(error);
      const updated = await outboxRepo.incrementAttempts(item.clientId, msg);
      const existing = await messagesRepo.get(item.clientId);
      if (existing) {
        await messagesRepo.save({
          ...existing,
          state: updated?.state === 'failed' ? 'failed' : 'queued',
          errorCode: 'SEND_FAILED',
          errorMessage: msg,
        });
      }
      logger.warn('Fallo enviando mensaje del outbox', { clientId: item.clientId, error: String(error) });
    }
  }
}

export const outboxWorker = new OutboxWorker();
