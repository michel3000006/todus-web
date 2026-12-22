/** API de bandeja offline y acuses/marcadores. */
import { apiRequest } from '@/lib/api/client';
import type { MessageMetadata, MessageType } from '@/lib/db/schema';

export interface OfflineReactionDTO {
  emoji: string;
  user_jid: string;
  created_at: string;
}

export interface OfflineMentionDTO {
  user_jid: string;
  label: string;
  offset: number;
  length: number;
}

export interface OfflineMessageDTO {
  id: string;
  client_id: string;
  stanza_id: string | null;
  conversation_jid: string;
  sender_jid: string | null;
  sender_username: string | null;
  direction: 'incoming' | 'outgoing' | 'system';
  type: MessageType;
  body: string | null;
  timestamp: string;
  received_at?: string;
  state: 'queued' | 'sending' | 'sent' | 'delivered' | 'read' | 'failed' | 'cancelled';
  error_code?: string | null;
  error_message?: string | null;
  reply_to_id?: string | null;
  forwarded_from?: string | null;
  edited_at?: string | null;
  deleted_at?: string | null;
  reactions?: OfflineReactionDTO[];
  mentions?: OfflineMentionDTO[];
  metadata?: MessageMetadata;
  created_at?: string;
  updated_at?: string;
}

export interface OfflineListResponse {
  items: OfflineMessageDTO[];
  total: number;
}

export interface AckResponse {
  ok: boolean;
}

export const offlineApi = {
  list(): Promise<OfflineListResponse> {
    return apiRequest<OfflineListResponse>('/offline');
  },

  ack(messageId: string): Promise<AckResponse> {
    return apiRequest<AckResponse>(`/offline/${encodeURIComponent(messageId)}/ack`, {
      method: 'POST',
    });
  },
};

export interface ReceiptsResponse {
  session_id: string;
  acknowledged: number;
  receipt_type: string;
}

export const receiptsApi = {
  sendReceipts(
    messageIds: string[],
    receiptType: 'delivered' | 'read' = 'delivered',
    to?: string,
  ): Promise<ReceiptsResponse> {
    return apiRequest<ReceiptsResponse>('/messages/receipts', {
      method: 'POST',
      body: {
        message_ids: messageIds,
        receipt_type: receiptType,
        ...(to ? { to } : {}),
      },
    });
  },

  sendTdack(mi: string, o: string, to?: string): Promise<{ ok: boolean }> {
    return apiRequest<{ ok: boolean }>('/messages/tdack', {
      method: 'POST',
      body: { mi, o, ...(to ? { to } : {}) },
    });
  },

  sendMarker(
    messageId: string,
    to: string,
    marker: string,
    room?: string,
  ): Promise<{ ok: boolean }> {
    return apiRequest<{ ok: boolean }>('/messages/marker', {
      method: 'POST',
      body: { message_id: messageId, to, marker, ...(room ? { room } : {}) },
    });
  },

  sendChatMarker(
    messageId: string,
    state: 'received' | 'displayed' | 'deleted' = 'displayed',
    to?: string,
  ): Promise<{ ok: boolean }> {
    return apiRequest<{ ok: boolean }>('/messages/chat-marker', {
      method: 'POST',
      body: { message_id: messageId, state, ...(to ? { to } : {}) },
    });
  },
};
