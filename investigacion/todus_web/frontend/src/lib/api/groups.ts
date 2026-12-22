/** API de grupos Muclight del BFF (`docs/07-contratos-api.md §9`). */
import { apiRequest } from './client';
import { isApiError } from './errors';
import type { Paginated, PresenceShow } from './types';

export type GroupRole = 'owner' | 'admin' | 'member' | 'none';

export interface GroupDTO {
  jid: string;
  name: string;
  subject: string | null;
  description: string | null;
  picture_url: string | null;
  link: string | null;
  admin_jid: string | null;
  admin_profile: GroupMemberDTO | null;
  is_member: boolean;
  role: GroupRole;
  member_count: number | null;
  config: Record<string, unknown> | null;
  updated_at: string;
}

export interface GroupMemberDTO {
  group_jid: string;
  user_jid: string;
  username: string | null;
  name: string | null;
  alias: string | null;
  bio: string | null;
  avatar_url: string | null;
  avatar_thumb_url: string | null;
  todus_id: string | null;
  official: boolean;
  exists: boolean;
  presence: PresenceShow;
  presence_text: string | null;
  role: GroupRole;
  affiliation: string | null;
}

export interface GroupMembersListResponse {
  items: GroupMemberDTO[];
  total: number;
}

export interface GroupActionResponse {
  ok: boolean;
  jid: string | null;
}

export interface GroupInfoByLinkResponse {
  ok: boolean;
  group: GroupDTO | null;
}

export interface GroupLinkResponse {
  link: string | null;
}

export interface GroupCreatePayload {
  name: string;
  subject?: string | null;
  picture_url?: string | null;
  is_public?: boolean;
  members?: string[];
}

export interface GroupConfigUpdate {
  name?: string;
  subject?: string | null;
  picture_url?: string | null;
  is_public?: boolean;
}

export interface GroupListParams {
  limit?: number;
  offset?: number;
  enrich?: boolean;
}

function groupPath(jid: string): string {
  return `/groups/${encodeURIComponent(jid)}`;
}

export const groupsApi = {
  list({ limit = 50, offset = 0, enrich = true }: GroupListParams = {}): Promise<
    Paginated<GroupDTO>
  > {
    return apiRequest<Paginated<GroupDTO>>(
      `/groups?limit=${limit}&offset=${offset}&enrich=${enrich ? 'true' : 'false'}`
    );
  },

  get(jid: string): Promise<GroupDTO> {
    return apiRequest<GroupDTO>(groupPath(jid));
  },

  members(jid: string): Promise<GroupMembersListResponse> {
    return apiRequest<GroupMembersListResponse>(`${groupPath(jid)}/members`);
  },

  infoByLink(link: string): Promise<GroupInfoByLinkResponse> {
    return apiRequest<GroupInfoByLinkResponse>('/groups/info-by-link', {
      method: 'POST',
      body: { link },
    });
  },

  join(link: string): Promise<GroupActionResponse> {
    return apiRequest<GroupActionResponse>('/groups/join', {
      method: 'POST',
      body: { link },
    });
  },

  create(payload: GroupCreatePayload): Promise<GroupActionResponse> {
    return apiRequest<GroupActionResponse>('/groups', {
      method: 'POST',
      body: payload,
    });
  },

  leave(jid: string): Promise<void> {
    return apiRequest<void>(`${groupPath(jid)}/leave`, {
      method: 'POST',
    });
  },

  addMembers(jid: string, members: string[]): Promise<GroupActionResponse> {
    return apiRequest<GroupActionResponse>('/groups/members', {
      method: 'POST',
      body: { jid, members },
    });
  },

  expelMembers(jid: string, members: string[]): Promise<GroupActionResponse> {
    return apiRequest<GroupActionResponse>('/groups/members/expel', {
      method: 'POST',
      body: { jid, members },
    });
  },

  promote(jid: string, member: string): Promise<GroupActionResponse> {
    return apiRequest<GroupActionResponse>('/groups/promote', {
      method: 'POST',
      body: { jid, member },
    });
  },

  demote(jid: string, member: string): Promise<GroupActionResponse> {
    return apiRequest<GroupActionResponse>('/groups/demote', {
      method: 'POST',
      body: { jid, member },
    });
  },

  getLink(jid: string): Promise<GroupLinkResponse> {
    return apiRequest<GroupLinkResponse>(`${groupPath(jid)}/link`);
  },

  setLink(jid: string, link: string): Promise<GroupActionResponse> {
    return apiRequest<GroupActionResponse>(`${groupPath(jid)}/link`, {
      method: 'PUT',
      body: { link },
    });
  },

  updateConfig(jid: string, payload: GroupConfigUpdate): Promise<GroupActionResponse> {
    return apiRequest<GroupActionResponse>(`${groupPath(jid)}/config`, {
      method: 'PUT',
      body: payload,
    });
  },
};

/** 403 del servidor (p. ej. enlace de invitación sin permiso). */
export function isGroupForbiddenError(error: unknown): boolean {
  return isApiError(error) && error.status === 403;
}

/**
 * `UPSTREAM_ERROR` con `details.reason="BAD_REQUEST"`: ToDus rechaza enlaces
 * de grupo (info por link / unirse). La UI debe mostrar «No disponible».
 */
export function isGroupLinkUnavailableError(error: unknown): boolean {
  return (
    isApiError(error) &&
    error.code === 'UPSTREAM_ERROR' &&
    error.details?.reason === 'BAD_REQUEST'
  );
}
