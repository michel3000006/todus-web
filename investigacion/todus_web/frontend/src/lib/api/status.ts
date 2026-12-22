import { apiRequest } from './client';
import type { components } from './schema';

type StatusDTO = components['schemas']['StatusDTO'];
type StatusPublishResponse = components['schemas']['StatusPublishResponse'];
type StatusFollowResponse = components['schemas']['StatusFollowResponse'];

export const statusApi = {
  get: (uid: string): Promise<StatusDTO> =>
    apiRequest<StatusDTO>(`/status/${encodeURIComponent(uid)}`),

  publish: (content: string): Promise<StatusPublishResponse> =>
    apiRequest<StatusPublishResponse>('/status', {
      method: 'POST',
      body: { content },
    }),

  delete: (statusId: string): Promise<void> =>
    apiRequest<void>(`/status/${encodeURIComponent(statusId)}`, { method: 'DELETE' }),

  followGet: (uid: string): Promise<StatusFollowResponse> =>
    apiRequest<StatusFollowResponse>(`/status/follow/${encodeURIComponent(uid)}`),

  follow: (uid: string): Promise<void> =>
    apiRequest<void>(`/status/follow/${encodeURIComponent(uid)}`, { method: 'POST' }),

  unfollow: (uid: string): Promise<void> =>
    apiRequest<void>(`/status/unfollow/${encodeURIComponent(uid)}`, { method: 'POST' }),
};