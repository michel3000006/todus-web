import { apiRequest } from './client';

export interface BlockedDTO {
  username: string | null;
  jid: string | null;
  display_name: string | null;
  blocked_at: string | null;
}

export interface BlockedListResponse {
  items: BlockedDTO[];
  total: number;
}

export interface BlockRequest {
  jid: string;
}

export interface BlockActionResponse {
  ok: boolean;
  code: string | null;
}

export const blocksApi = {
  list: (): Promise<BlockedListResponse> =>
    apiRequest<BlockedListResponse>('/blocks'),

  block: (body: BlockRequest): Promise<BlockActionResponse> =>
    apiRequest<BlockActionResponse>('/blocks', { method: 'POST', body }),

  unblock: (jid: string): Promise<BlockActionResponse> =>
    apiRequest<BlockActionResponse>(`/blocks/${encodeURIComponent(jid)}`, { method: 'DELETE' }),
};
