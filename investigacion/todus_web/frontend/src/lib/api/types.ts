export type PresenceShow = 'chat' | 'online' | 'away' | 'xa' | 'dnd' | 'offline' | 'unknown';

export interface AccountDTO {
  username: string;
  jid: string;
  todus_id: string | null;
  display_name: string | null;
  avatar_url: string | null;
}

export interface SessionStatusDTO {
  status: 'connected' | 'connecting' | 'disconnected' | 'error';
  username?: string;
  jid?: string;
  resource?: string;
  started_at?: string | null;
  last_ping_ms?: number | null;
  last_error?: string | null;
}

export interface FeaturesDTO {
  channels: boolean;
  status_read: boolean;
  status_publish: boolean;
  calls: boolean;
  dev_console: boolean;
  catalog: boolean;
  catalog_write: boolean;
  nearby: boolean;
  certified: boolean;
  sticker_packs: boolean;
  linked_devices: boolean;
  raw_messages: boolean;
  roster_write: boolean;
  blocks_write: boolean;
}

export interface LoginResponseDTO {
  account: AccountDTO;
  csrf_token: string;
  expires_at: string;
  features: FeaturesDTO;
}

export interface MeResponseDTO {
  account: AccountDTO;
  csrf_token: string;
  features: FeaturesDTO;
  session: SessionStatusDTO;
}

export interface HealthDTO {
  status: string;
  version: string;
  uptime_seconds: number;
  features: FeaturesDTO;
}

export interface ReconnectResponseDTO {
  status: string;
}

export interface SyncEventDTO {
  seq: number;
  type: string;
  payload: Record<string, unknown>;
}

export interface SyncResponseDTO {
  events: SyncEventDTO[];
  next: number;
  resync_required: boolean;
  server_instance: string;
  server_time: string;
}

export interface Paginated<T> {
  items: T[];
  total: number | null;
  limit: number;
  offset: number;
  next_offset: number | null;
}

export interface ContactDTO {
  jid: string;
  username?: string | null;
  todus_id?: string | null;
  name?: string | null;
  alias?: string | null;
  bio?: string | null;
  avatar_url?: string | null;
  avatar_thumb_url?: string | null;
  official?: boolean;
  exists?: boolean;
  roster_version?: string | null;
  presence: PresenceShow;
  presence_text?: string | null;
  last_seen_at?: string | null;
  is_blocked: boolean;
  updated_at: string;
}

export interface UserInfoDTO {
  jid?: string | null;
  username: string;
  alias?: string | null;
  bio?: string | null;
  avatar_url?: string | null;
  avatar_thumb_url?: string | null;
  todus_id?: string | null;
  official?: boolean;
  exists?: boolean;
  roster_version?: string | null;
}

export interface UsersInfoResponseDTO {
  items: UserInfoDTO[];
  total: number;
  session_id?: string | null;
}

export interface TodusIdResponseDTO {
  todus_id: string;
  username: string;
  todus_version?: string | null;
  min_version_allowed?: string | null;
}

export interface LastSeenResponseDTO {
  jid: string;
  last_seen_at: string | null;
  raw: Record<string, unknown>;
}

export interface ContactsHashResponseDTO {
  hash: string;
  version?: string | null;
}

export interface RosterVersionResponseDTO {
  session_id?: string;
  roster_version?: string;
  user?: string | null;
  [key: string]: unknown;
}
