import { apiRequest } from './client';

export type DevCatalogResponse = Record<string, unknown>;
export type DevIqRawResponse = Record<string, unknown>;
export type DevHttpAllowlistResponse = Record<string, unknown>;
export type DevLogsResponse = Record<string, unknown>;
export type DevMetricsResponse = Record<string, unknown>;

export const devApi = {
  catalog: (limit = 50, offset = 0): Promise<DevCatalogResponse> =>
    apiRequest<DevCatalogResponse>(`/dev/catalog?limit=${limit}&offset=${offset}`),

  iqRaw: (payload: string): Promise<DevIqRawResponse> =>
    apiRequest<DevIqRawResponse>(`/dev/iq/raw?payload=${encodeURIComponent(payload)}`, {
      method: 'POST',
    }),

  httpAllowlist: (): Promise<DevHttpAllowlistResponse> =>
    apiRequest<DevHttpAllowlistResponse>('/dev/http/allowlist'),

  logs: (lines = 50): Promise<DevLogsResponse> =>
    apiRequest<DevLogsResponse>(`/dev/logs?lines=${lines}`),

  metrics: (): Promise<DevMetricsResponse> =>
    apiRequest<DevMetricsResponse>('/dev/metrics'),
};