import { apiRequest } from './client';

export interface NearProfileDTO {
  username?: string | null;
  jid?: string | null;
  name?: string | null;
  distance_m?: number | null;
  bearing_deg?: number | null;
  last_seen_at?: string | null;
  raw?: Record<string, unknown>;
}

export interface NearListResponse {
  items: NearProfileDTO[];
  total: number;
  limit: number;
  offset: number;
  next_offset: number | null;
}

export interface NearActionResponse {
  ok: boolean;
}

export const nearApi = {
  list(limit = 50, offset = 0): Promise<NearListResponse> {
    return apiRequest<NearListResponse>(`/near?limit=${limit}&offset=${offset}`, {
      timeoutMs: 15_000,
    });
  },

  set(lat: number, lon: number, zoom?: number): Promise<NearActionResponse> {
    return apiRequest<NearActionResponse>('/near/set', {
      method: 'POST',
      body: { lat, lon, zoom: zoom ?? 0 },
      timeoutMs: 15_000,
    });
  },

  hide(): Promise<NearActionResponse> {
    return apiRequest<NearActionResponse>('/near/hide', {
      method: 'POST',
      body: {},
      timeoutMs: 15_000,
    });
  },
};
