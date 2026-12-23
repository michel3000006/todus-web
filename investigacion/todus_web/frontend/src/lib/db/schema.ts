import type { DBSchema } from 'idb';

export type ISODate = string;
export type Jid = string;
export type Username = string;
export type EntityKind = 'direct' | 'group' | 'channel' | 'certified';
export type MessageType =
  | 'text'
  | 'image'
  | 'file'
  | 'audio'
  | 'voice'
  | 'video'
  | 'sticker'
  | 'location'
  | 'mention'
  | 'reaction'
  | 'contact'
  | 'gif'
  | 'button'
  | 'event'
  | 'call'
  | 'forward'
  | 'edited'
  | 'deleted'
  | 'marker'
  | 'tdack'
  | 'offline'
  | 'unknown';
export type DeliveryState =
  | 'queued'
  | 'sending'
  | 'sent'
  | 'delivered'
  | 'read'
  | 'failed'
  | 'cancelled';
export type PresenceShow = 'chat' | 'online' | 'away' | 'xa' | 'dnd' | 'offline' | 'unknown';

export interface MetaRecord {
  key: 'db' | 'lastEventSeq' | 'phoneHint' | 'lastLoginAt' | 'lastSyncAt' | 'schema' | 'onboarded';
  value: string | number | boolean | null;
}

export interface AccountRecord {
  username: Username;
  jid: Jid;
  todusId: string | null;
  displayName: string | null;
  avatarUrl: string | null;
  phoneHint: string | null;
  lastLoginAt: ISODate;
  isActive: boolean;
  createdAt: ISODate;
  updatedAt: ISODate;
}

export interface ContactRecord {
  jid: Jid;
  username: Username | null;
  todusId: string | null;
  name: string | null;
  alias: string | null;
  bio: string | null;
  notes: string | null;
  avatarUrl: string | null;
  avatarThumbUrl: string | null;
  official: boolean;
  exists: boolean;
  presence: PresenceShow;
  presenceText: string | null;
  lastSeenAt: ISODate | null;
  isFavorite: boolean;
  isBlocked: boolean;
  source: 'roster' | 'group' | 'manual' | 'message';
  profileFetchedAt: ISODate | null;
  createdAt: ISODate;
  updatedAt: ISODate;
}

export interface ConversationRecord {
  jid: Jid;
  kind: 'direct' | 'group' | 'channel';
  title: string;
  subtitle: string | null;
  avatarUrl: string | null;
  lastMessageId: string | null;
  lastMessageAt: ISODate | null;
  lastMessagePreview: string | null;
  unreadCount: number;
  mentionCount: number;
  isPinned: boolean;
  isArchived: boolean;
  isMuted: boolean;
  muteUntil: ISODate | null;
  lastReadAt: ISODate | null;
  draftText: string | null;
  updatedAt: ISODate;
}

export interface ReactionRecord {
  emoji: string;
  userJid: Jid;
  createdAt: ISODate;
}

export interface MentionRecord {
  userJid: Jid;
  label: string;
  offset: number;
  length: number;
}

export interface MessageMetadata {
  i?: string;
  mi?: string;
  o?: string;
  rc?: string;
  ca?: string;
  url?: string;
  thumb?: string;
  name?: string;
  size?: number;
  mime?: string;
  width?: number;
  height?: number;
  duration?: number;
  lat?: number;
  lon?: number;
  zoom?: number;
  stickerPack?: string;
  stickerId?: string;
  media_du?: string;
  media_url?: string;
  resolved_get_url?: string | null;
  json?: Record<string, unknown>;
}

export interface MessageRecord {
  id: string;
  clientId: string;
  stanzaId: string | null;
  conversationJid: Jid;
  senderJid: Jid | null;
  senderUsername: Username | null;
  direction: 'incoming' | 'outgoing' | 'system';
  type: MessageType;
  body: string | null;
  timestamp: ISODate;
  receivedAt: ISODate;
  state: DeliveryState;
  errorCode: string | null;
  errorMessage: string | null;
  replyToId: string | null;
  forwardedFrom: string | null;
  editedAt: ISODate | null;
  deletedAt: ISODate | null;
  reactions: ReactionRecord[];
  mentions: MentionRecord[];
  metadata: MessageMetadata;
  rawExtension: Record<string, unknown> | null;
  createdAt: ISODate;
  updatedAt: ISODate;
}

export interface AttachmentRecord {
  id: string;
  messageId: string;
  kind: 'image' | 'file' | 'audio' | 'voice' | 'video' | 'sticker';
  url: string;
  thumbUrl: string | null;
  name: string | null;
  mime: string | null;
  size: number | null;
  width: number | null;
  height: number | null;
  duration: number | null;
  cacheKey: string | null;
  status: 'remote' | 'downloading' | 'cached' | 'failed';
  createdAt: ISODate;
}

export interface GroupRecord {
  jid: Jid;
  name: string;
  subject: string | null;
  description: string | null;
  pictureUrl: string | null;
  link: string | null;
  adminJid: Jid | null;
  adminProfile: GroupMemberRecord | null;
  isMember: boolean;
  role: GroupRole;
  memberCount: number | null;
  config: Record<string, unknown> | null;
  updatedAt: ISODate;
}

export interface GroupMemberRecord {
  groupJid: Jid;
  userJid: Jid;
  username: Username | null;
  name: string | null;
  alias: string | null;
  bio: string | null;
  avatarUrl: string | null;
  avatarThumbUrl: string | null;
  todusId: string | null;
  official: boolean;
  exists: boolean;
  presence: PresenceShow;
  presenceText: string | null;
  role: GroupRole;
  affiliation: string | null;
  updatedAt: ISODate;
}

export type GroupRole = 'owner' | 'admin' | 'member' | 'none';

export interface BlockedRecord {
  username: Username;
  jid: Jid | null;
  displayName: string | null;
  blockedAt: ISODate;
  raw: Record<string, unknown>;
}

export type OutboxPayload =
  | { kind: 'text'; body: string; replyToId?: string }
  | {
      kind: 'image' | 'file' | 'audio' | 'voice' | 'video' | 'sticker';
      body?: string | null;
      mediaDu: string;
      mediaUrl: string;
      caption?: string | null;
      replyToId?: string;
    }
  | { kind: 'location'; lat: number; lon: number; zoom?: number }
  | { kind: 'reaction'; targetId: string; emoji: string }
  | { kind: 'raw'; xml: string };

export interface OutboxRecord {
  clientId: string;
  conversationJid: Jid;
  payload: OutboxPayload;
  state: 'queued' | 'sending' | 'failed' | 'cancelled';
  attempts: number;
  nextAttemptAt: ISODate;
  lastError: string | null;
  createdAt: ISODate;
  updatedAt: ISODate;
}

export interface DraftRecord {
  conversationJid: Jid;
  text: string;
  updatedAt: ISODate;
}

export interface CallRecord {
  id: string;
  peerJid: Jid;
  direction: 'incoming' | 'outgoing';
  media: 'audio' | 'video';
  state: 'ringing' | 'accepted' | 'rejected' | 'ended' | 'missed' | 'failed';
  startedAt: ISODate;
  endedAt: ISODate | null;
  durationSeconds: number | null;
  error: string | null;
}

export interface ProductRecord {
  todusId: string;
  id: string;
  title: string;
  description: string | null;
  price: number | null;
  currency: string | null;
  imageUrl: string | null;
  tags: string[];
  ownerJid: Jid | null;
  raw: Record<string, unknown>;
  updatedAt: ISODate;
}

export interface CertifiedRecord {
  uid: string;
  name: string;
  description: string | null;
  logoUrl: string | null;
  verified: boolean;
  subscribed: boolean;
  raw: Record<string, unknown>;
  updatedAt: ISODate;
}

export type SettingKey =
  | 'theme'
  | 'language'
  | 'fontSize'
  | 'notifications'
  | 'autoDownloadMedia'
  | 'mediaCacheLimitMb'
  | 'sendWithEnter'
  | 'reduceMotion'
  | 'lastRoute';

export interface SettingRecord {
  key: SettingKey;
  value: unknown;
  updatedAt: ISODate;
}

export interface LogRecord {
  id: string;
  level: 'debug' | 'info' | 'warn' | 'error';
  scope: string;
  message: string;
  context: Record<string, unknown> | null;
  timestamp: ISODate;
}

export interface TodusDB extends DBSchema {
  meta: { key: MetaRecord['key']; value: MetaRecord };
  accounts: { key: string; value: AccountRecord; indexes: { by_lastLogin: number } };
  contacts: {
    key: string;
    value: ContactRecord;
    indexes: { by_username: string; by_todusId: string; by_updatedAt: number };
  };
  conversations: {
    key: string;
    value: ConversationRecord;
    indexes: { by_lastMessageAt: number; by_kind: string; by_pinned: number };
  };
  messages: {
    key: string;
    value: MessageRecord;
    indexes: {
      by_conversation_time: [string, number];
      by_clientId: string;
      by_stanzaId: string;
      by_status: string;
      by_type: string;
    };
  };
  attachments: {
    key: string;
    value: AttachmentRecord;
    indexes: { by_messageId: string; by_status: string };
  };
  groups: { key: string; value: GroupRecord; indexes: { by_updatedAt: number; by_name: string } };
  group_members: {
    key: [string, string];
    value: GroupMemberRecord;
    indexes: { by_group: string; by_user: string; by_role: string };
  };
  blocked: { key: string; value: BlockedRecord; indexes: { by_blockedAt: number } };
  outbox: {
    key: string;
    value: OutboxRecord;
    indexes: { by_status: string; by_nextAttemptAt: number };
  };
  drafts: { key: string; value: DraftRecord };
  calls: { key: string; value: CallRecord; indexes: { by_startedAt: number } };
  products: {
    key: [string, string];
    value: ProductRecord;
    indexes: { by_updatedAt: number; by_tag: string };
  };
  certified: { key: string; value: CertifiedRecord; indexes: { by_name: string } };
  settings: { key: string; value: SettingRecord };
  logs: { key: string; value: LogRecord; indexes: { by_timestamp: number; by_level: string } };
}
