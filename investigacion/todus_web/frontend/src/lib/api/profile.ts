import { apiRequest } from './client';

export interface ProfileDTO {
  username: string;
  jid: string;
  todus_id?: string | null;
  display_name?: string | null;
  alias?: string | null;
  avatar_url?: string | null;
  avatar_thumb_url?: string | null;
  official?: boolean;
  phone?: string | null;
  email?: string | null;
  bio?: string | null;
  updated_at: string;
}

export interface ProfileUpdateRequest {
  display_name?: string | null;
  avatar_url?: string | null;
  phone?: string | null;
  email?: string | null;
  bio?: string | null;
}

export const profileApi = {
  get(): Promise<ProfileDTO> {
    return apiRequest<ProfileDTO>('/perfil');
  },

  update(body: ProfileUpdateRequest): Promise<ProfileDTO> {
    return apiRequest<ProfileDTO>('/perfil', {
      method: 'PUT',
      body,
    });
  },
};
