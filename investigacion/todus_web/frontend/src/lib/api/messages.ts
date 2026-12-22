/** API de envío de mensajes del BFF. */
import { apiRequest } from './client';

export type OutgoingMessageType =
  | 'text'
  | 'image'
  | 'file'
  | 'audio'
  | 'voice'
  | 'video'
  | 'sticker'
  | 'location'
  | 'mention'
  | 'reaction';

export interface MessageSendPayload {
  to: string;
  client_id: string;
  type: OutgoingMessageType;
  body?: string | null;
  media_du?: string | null;
  media_url?: string | null;
  caption?: string | null;
  latitude?: number | null;
  longitude?: number | null;
  location_name?: string | null;
  mention_jid?: string | null;
  reaction_to_id?: string | null;
  reaction_emoji?: string | null;
  reply_to_id?: string | null;
}

export interface MessageSendResponse {
  session_id: string;
  client_id: string;
  stanza_ids: string;
}

export const messagesApi = {
  send(payload: MessageSendPayload): Promise<MessageSendResponse> {
    return apiRequest<MessageSendResponse>('/messages/send', {
      method: 'POST',
      body: payload,
    });
  },
};
