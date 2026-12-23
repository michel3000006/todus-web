import { apiRequest } from './client';

export interface CertifiedDTO {
  uid: string;
  name: string;
  description?: string | null;
  logo_url?: string | null;
  verified: boolean;
  subscribed: boolean;
  raw?: Record<string, unknown>;
}

export interface CertifiedListResponse {
  items: CertifiedDTO[];
  total: number;
  limit: number;
  offset: number;
  next_offset: number | null;
}

export interface CertifiedActionResponse {
  ok: boolean;
  uid?: string | null;
}

export const certifiedApi = {
  list(limit = 50, offset = 0): Promise<CertifiedListResponse> {
    return apiRequest<CertifiedListResponse>(`/certified?limit=${limit}&offset=${offset}`);
  },

  subscribe(uid: string): Promise<CertifiedActionResponse> {
    return apiRequest<CertifiedActionResponse>(`/certified/subscribe/${encodeURIComponent(uid)}`, {
      method: 'POST',
    });
  },

  unsubscribe(uid: string): Promise<CertifiedActionResponse> {
    return apiRequest<CertifiedActionResponse>(`/certified/unsubscribe/${encodeURIComponent(uid)}`, {
      method: 'POST',
    });
  },
};
