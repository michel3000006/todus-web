import { apiRequest } from './client';
import type { components } from './schema';

type PrivacyDTO = components['schemas']['PrivacyDTO'];
type PrivacyUpdateRequest = components['schemas']['todus_gateway__web__dto__PrivacyUpdateRequest'];

export const privacyApi = {
  get: (): Promise<PrivacyDTO> =>
    apiRequest<PrivacyDTO>('/privacy'),

  update: (body: PrivacyUpdateRequest): Promise<PrivacyDTO> =>
    apiRequest<PrivacyDTO>('/privacy', { method: 'PUT', body }),
};