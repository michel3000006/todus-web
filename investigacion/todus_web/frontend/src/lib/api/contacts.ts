import { apiRequest } from './client';
import type {
  ContactDTO,
  ContactsHashResponseDTO,
  LastSeenResponseDTO,
  Paginated,
  RosterVersionResponseDTO,
  TodusIdResponseDTO,
  UsersInfoResponseDTO,
} from './types';

export const contactsApi = {
  list: (limit = 50, offset = 0): Promise<Paginated<ContactDTO>> =>
    apiRequest<Paginated<ContactDTO>>(`/contacts?limit=${limit}&offset=${offset}`),

  hash: (): Promise<ContactsHashResponseDTO> =>
    apiRequest<ContactsHashResponseDTO>('/contacts/hash'),

  version: (user?: string): Promise<RosterVersionResponseDTO> => {
    const params = user ? `?user=${encodeURIComponent(user)}` : '';
    return apiRequest<RosterVersionResponseDTO>(`/contacts/version${params}`);
  },

  update: (contact: { jid: string; username?: string; name?: string }): Promise<{ session_id: string; raw: Record<string, string> }> =>
    apiRequest('/contacts', { method: 'PUT', body: contact }),

  delete: (contacts: string[]): Promise<{ session_id: string; raw: Record<string, string> }> =>
    apiRequest('/contacts', { method: 'DELETE', body: { contacts } }),

  todusId: (username: string): Promise<TodusIdResponseDTO> =>
    apiRequest<TodusIdResponseDTO>(`/contacts/todus-id?username=${encodeURIComponent(username)}`),

  usersInfo: (numbers: string[]): Promise<UsersInfoResponseDTO> =>
    apiRequest<UsersInfoResponseDTO>('/contacts/users-info', { method: 'POST', body: { numbers } }),

  last: (jid: string): Promise<LastSeenResponseDTO> =>
    apiRequest<LastSeenResponseDTO>(`/contacts/${encodeURIComponent(jid)}/last`),
};

export const messagesApi = {
  sendReceipts: (
    messageIds: string[],
    receiptType: 'delivered' | 'read' = 'delivered',
    to?: string,
  ): Promise<{ session_id: string; acknowledged: number; receipt_type: string }> =>
    apiRequest('/messages/receipts', {
      method: 'POST',
      body: { message_ids: messageIds, receipt_type: receiptType, to },
    }),
};