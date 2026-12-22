"""DTOs del BFF (Pydantic) con `extra='forbid'` en cuerpos de entrada."""
from __future__ import annotations

from typing import Any, Literal

from pydantic import BaseModel, ConfigDict, Field

from .features import Features

PresenceShow = Literal['chat', 'away', 'xa', 'dnd']


class StrictModel(BaseModel):
    model_config = ConfigDict(extra='forbid')


class AccountDTO(BaseModel):
    username: str
    jid: str
    todus_id: str | None = None
    display_name: str | None = None
    avatar_url: str | None = None


class SessionDTO(BaseModel):
    status: Literal['connected', 'connecting', 'disconnected', 'error']
    username: str | None = None
    jid: str | None = None
    resource: str | None = None
    started_at: str | None = None
    last_ping_ms: float | None = None
    last_error: str | None = None


class LoginRequest(StrictModel):
    phone: str = Field(min_length=1, max_length=32)
    password: str = Field(min_length=1, max_length=256)
    remember: bool = False


class LoginResponse(BaseModel):
    account: AccountDTO
    csrf_token: str
    expires_at: str
    features: Features


class MeResponse(BaseModel):
    account: AccountDTO
    csrf_token: str
    features: Features
    session: SessionDTO


class PresenceRequest(StrictModel):
    show: PresenceShow = 'chat'
    status: str | None = Field(default=None, max_length=200)
    priority: int = Field(default=0, ge=-128, le=127)


class PingResponse(BaseModel):
    ok: bool
    latency_ms: float | None
    at: str


class ReconnectResponse(BaseModel):
    status: str


class HealthResponse(BaseModel):
    status: str
    version: str
    uptime_seconds: float
    features: Features


class ReadyResponse(BaseModel):
    ready: bool


class EventEnvelope(BaseModel):
    seq: int
    type: str
    payload: dict[str, Any]


class SyncResponse(BaseModel):
    events: list[EventEnvelope]
    next: int
    resync_required: bool
    server_instance: str
    server_time: str


# -- Contactos ------------------------------------------------------------


class ContactDTO(BaseModel):
    jid: str
    username: str | None = None
    todus_id: str | None = None
    name: str | None = None
    alias: str | None = None
    bio: str | None = None
    avatar_url: str | None = None
    avatar_thumb_url: str | None = None
    official: bool = False
    exists: bool = True
    roster_version: str | None = None
    presence: Literal['chat', 'online', 'away', 'xa', 'dnd', 'offline', 'unknown']
    presence_text: str | None = None
    last_seen_at: str | None = None
    is_blocked: bool = False
    updated_at: str


class UserInfoDTO(BaseModel):
    jid: str = ''
    username: str = ''
    alias: str | None = None
    bio: str | None = None
    avatar_url: str | None = None
    avatar_thumb_url: str | None = None
    todus_id: str | None = None
    official: bool = False
    exists: bool = True
    roster_version: str | None = None


class UsersInfoResponse(BaseModel):
    items: list[UserInfoDTO]
    total: int
    session_id: str | None = None


class PaginatedContacts(BaseModel):
    items: list[ContactDTO]
    total: int | None = None
    limit: int
    offset: int
    next_offset: int | None = None


class ContactsHashResponse(BaseModel):
    hash: str
    version: str | None = None


class ContactUpdateRequest(StrictModel):
    jid: str
    username: str | None = None
    name: str | None = None


class ContactDeleteRequest(StrictModel):
    contacts: list[str]


class TodusIdResponse(BaseModel):
    todus_id: str
    username: str
    todus_version: str | None = None
    min_version_allowed: str | None = None


class UsersInfoRequest(StrictModel):
    numbers: list[str]


class LastSeenResponse(BaseModel):
    jid: str
    last_seen_at: str | None = None
    raw: dict[str, Any] = {}


# -- Conversaciones --------------------------------------------------------

class ConversationDTO(BaseModel):
    jid: str
    kind: Literal['direct', 'group', 'channel']
    title: str
    subtitle: str | None = None
    avatar_url: str | None = None
    last_message_id: str | None = None
    last_message_at: str | None = None
    last_message_preview: str | None = None
    unread_count: int = 0
    mention_count: int = 0
    is_pinned: bool = False
    is_archived: bool = False
    is_muted: bool = False
    last_read_at: str | None = None
    draft_text: str | None = None
    updated_at: str


class PaginatedConversations(BaseModel):
    items: list[ConversationDTO]
    total: int | None = None
    limit: int
    offset: int
    next_offset: int | None = None


# -- Acuses de recibo (ACK / receipts) --------------------------------------

class MessageReceiptRequest(StrictModel):
    message_ids: list[str]
    receipt_type: Literal['delivered', 'read'] = 'delivered'
    to: str | None = None


class MessageReceiptResponse(BaseModel):
    session_id: str
    acknowledged: int
    receipt_type: str


class OfflineListResponse(BaseModel):
    items: list[dict[str, Any]]
    total: int


class AckResponse(BaseModel):
    ok: bool


class TdackBffRequest(StrictModel):
    to: str | None = None
    mi: str = Field(min_length=1, max_length=256)
    o: str = Field(min_length=1, max_length=256)


class MarkerBffRequest(StrictModel):
    to: str | None = None
    message_id: str = Field(min_length=1, max_length=256)
    marker: str = Field(min_length=1, max_length=64)
    room: str | None = None


class ChatMarkerBffRequest(StrictModel):
    to: str | None = None
    message_id: str = Field(min_length=1, max_length=256)
    state: Literal['received', 'displayed', 'deleted'] = 'displayed'


# -- Grupos ----------------------------------------------------------------

GroupRole = Literal['owner', 'admin', 'member', 'none']


class GroupMemberDTO(BaseModel):
    group_jid: str
    user_jid: str
    username: str | None = None
    name: str | None = None
    alias: str | None = None
    bio: str | None = None
    avatar_url: str | None = None
    avatar_thumb_url: str | None = None
    todus_id: str | None = None
    official: bool = False
    exists: bool = True
    presence: Literal['chat', 'online', 'away', 'xa', 'dnd', 'offline', 'unknown'] = 'unknown'
    presence_text: str | None = None
    role: GroupRole = 'member'
    affiliation: str | None = None


class GroupDTO(BaseModel):
    jid: str
    name: str
    subject: str | None = None
    description: str | None = None
    picture_url: str | None = None
    link: str | None = None
    admin_jid: str | None = None
    admin_profile: GroupMemberDTO | None = None
    is_member: bool = True
    role: GroupRole = 'member'
    member_count: int | None = None
    config: dict[str, Any] | None = None
    updated_at: str


class PaginatedGroups(BaseModel):
    items: list[GroupDTO]
    total: int | None = None
    limit: int
    offset: int
    next_offset: int | None = None


class GroupMembersListResponse(BaseModel):
    items: list[GroupMemberDTO]
    total: int


class GroupInfoByLinkRequest(StrictModel):
    link: str = Field(min_length=1, max_length=1024)


class GroupJoinRequest(StrictModel):
    link: str = Field(min_length=1, max_length=1024)


class GroupCreateRequest(StrictModel):
    name: str = Field(min_length=1, max_length=128)
    subject: str | None = Field(default=None, max_length=256)
    picture_url: str | None = Field(default=None, max_length=1024)
    is_public: bool = False
    members: list[str] = Field(default_factory=list, max_length=100)


class GroupMembersRequest(StrictModel):
    jid: str = Field(min_length=1, max_length=256)
    members: list[str] = Field(min_length=1, max_length=100)


class GroupAdminRequest(StrictModel):
    jid: str = Field(min_length=1, max_length=256)
    member: str = Field(min_length=1, max_length=256)


class GroupLinkSetRequest(StrictModel):
    link: str = Field(min_length=1, max_length=1024)


class GroupConfigRequest(StrictModel):
    name: str | None = Field(default=None, min_length=1, max_length=128)
    subject: str | None = Field(default=None, max_length=256)
    picture_url: str | None = Field(default=None, max_length=1024)
    is_public: bool | None = None


class GroupLinkResponse(BaseModel):
    link: str | None = None


class GroupActionResponse(BaseModel):
    ok: bool = True
    jid: str | None = None


# -- Bloqueos ----------------------------------------------------------------


class BlockedDTO(BaseModel):
    username: str | None = None
    jid: str | None = None
    display_name: str | None = None
    blocked_at: str | None = None


class BlockedListResponse(BaseModel):
    items: list[BlockedDTO]
    total: int


class BlockRequest(StrictModel):
    jid: str = Field(min_length=1, max_length=256)


class UnblockRequest(StrictModel):
    jid: str = Field(min_length=1, max_length=256)


class BlockActionResponse(BaseModel):
    ok: bool = True
    code: str | None = None


class PrivacyDTO(BaseModel):
    read_receipts: bool = True
    last_seen: bool = True
    profile_photo: bool = True
    status: bool = True
    groups: Literal['everyone', 'my_contacts', 'nobody'] = 'my_contacts'
    blocked_count: int = 0


class PrivacyUpdateRequest(StrictModel):
    read_receipts: bool | None = None
    last_seen: bool | None = None
    profile_photo: bool | None = None
    status: bool | None = None
    groups: Literal['everyone', 'my_contacts', 'nobody'] | None = None


# -- Catálogo ----------------------------------------------------------------


class ProductDTO(BaseModel):
    todus_id: str
    id: str
    title: str
    description: str | None = None
    price: float | None = None
    currency: str | None = None
    image_url: str | None = None
    tags: list[str] = []
    owner_jid: str | None = None
    raw: dict[str, Any] = {}


class ProductListResponse(BaseModel):
    items: list[ProductDTO]
    total: int
    limit: int
    offset: int
    next_offset: int | None = None


__all__ = [
    'AccountDTO',
    'AckResponse',
    'BlockActionResponse',
    'BlockRequest',
    'BlockedDTO',
    'BlockedListResponse',
    'ChatMarkerBffRequest',
    'ContactDTO',
    'ContactDeleteRequest',
    'ContactUpdateRequest',
    'ContactsHashResponse',
    'ConversationDTO',
    'DeviceDTO',
    'DeviceListResponse',
    'EventEnvelope',
    'GroupActionResponse',
    'GroupAdminRequest',
    'GroupConfigRequest',
    'GroupCreateRequest',
    'GroupDTO',
    'GroupInfoByLinkRequest',
    'GroupJoinRequest',
    'GroupLinkResponse',
    'GroupLinkSetRequest',
    'GroupMemberDTO',
    'GroupMembersListResponse',
    'GroupMembersRequest',
    'HealthResponse',
    'LastSeenResponse',
    'LoginRequest',
    'LoginResponse',
    'MarkerBffRequest',
    'MeResponse',
    'MessageReceiptRequest',
    'MessageReceiptResponse',
    'MessageSendRequest',
    'NearActionResponse',
    'NearHideRequest',
    'NearListResponse',
    'NearProfileDTO',
    'NearSetRequest',
    'OfflineListResponse',
    'PaginatedContacts',
    'PaginatedConversations',
    'PaginatedGroups',
    'PingResponse',
    'PresenceRequest',
    'PrivacyDTO',
    'PrivacyUpdateRequest',
    'ProductDTO',
    'ProductListResponse',
    'ProfileDTO',
    'ProfileUpdateRequest',
    'ReadyResponse',
    'ReconnectResponse',
    'ReportDTO',
    'ReportListResponse',
    'SessionDTO',
    'StatusDTO',
    'StatusFollowResponse',
    'StatusPublishRequest',
    'StatusPublishResponse',
    'StrictModel',
    'SyncResponse',
    'TdackBffRequest',
    'TextMessageRequest',
    'TodusIdResponse',
    'UnblockRequest',
    'UserInfoDTO',
    'UsersInfoRequest',
    'UsersInfoResponse',
    'VersionDTO',
]


class CertifiedDTO(BaseModel):
    uid: str
    name: str
    description: str | None = None
    logo_url: str | None = None
    verified: bool = False
    subscribed: bool = False
    raw: dict[str, Any] = {}


class CertifiedListResponse(BaseModel):
    items: list[CertifiedDTO]
    total: int
    limit: int
    offset: int
    next_offset: int | None = None


class CertifiedSubscribeRequest(StrictModel):
    uid: str = Field(min_length=1, max_length=256)


class CertifiedUnsubscribeRequest(StrictModel):
    uid: str = Field(min_length=1, max_length=256)


class CertifiedActionResponse(BaseModel):
    ok: bool = True
    uid: str | None = None


class NearProfileDTO(BaseModel):
    username: str | None = None
    jid: str | None = None
    name: str | None = None
    distance_m: int | None = None
    bearing_deg: float | None = None
    last_seen_at: str | None = None
    raw: dict[str, Any] = {}


class NearListResponse(BaseModel):
    items: list[NearProfileDTO]
    total: int
    limit: int
    offset: int
    next_offset: int | None = None


class NearSetRequest(StrictModel):
    lat: float
    lon: float
    zoom: int | None = None


class NearHideRequest(StrictModel):
    pass


class NearActionResponse(BaseModel):
    ok: bool = True


class ProfileDTO(BaseModel):
    username: str
    jid: str
    todus_id: str | None = None
    display_name: str | None = None
    alias: str | None = None
    avatar_url: str | None = None
    avatar_thumb_url: str | None = None
    official: bool = False
    phone: str | None = None
    email: str | None = None
    bio: str | None = None
    updated_at: str


class ProfileUpdateRequest(StrictModel):
    display_name: str | None = Field(default=None, max_length=128)
    avatar_url: str | None = Field(default=None, max_length=1024)
    phone: str | None = Field(default=None, max_length=32)
    email: str | None = Field(default=None, max_length=256)
    bio: str | None = Field(default=None, max_length=512)


class DeviceDTO(BaseModel):
    device_id: str
    name: str | None = None
    model: str | None = None
    platform: str | None = None
    version: str | None = None
    last_seen_at: str | None = None
    is_active: bool = True


class DeviceListResponse(BaseModel):
    items: list[DeviceDTO]
    total: int


class ReportDTO(BaseModel):
    report_id: str
    target_jid: str
    reason: str
    description: str | None = None
    created_at: str
    status: str = 'pending'


class ReportListResponse(BaseModel):
    items: list[ReportDTO]
    total: int


class VersionDTO(BaseModel):
    version: str | None = None
    build: str | None = None
    api_version: str | None = None


class TextMessageRequest(StrictModel):
    to: str
    client_id: str
    body: str
    reply_to_id: str | None = None


class MessageType:
    TEXT = 'text'
    IMAGE = 'image'
    FILE = 'file'
    AUDIO = 'audio'
    VOICE = 'voice'
    VIDEO = 'video'
    STICKER = 'sticker'
    LOCATION = 'location'
    MENTION = 'mention'
    REACTION = 'reaction'


class MessageSendRequest(StrictModel):
    to: str
    client_id: str
    type: str = MessageType.TEXT
    body: str | None = None
    media_du: str | None = None
    media_url: str | None = None
    caption: str | None = None
    latitude: float | None = None
    longitude: float | None = None
    location_name: str | None = None
    mention_jid: str | None = None
    reaction_to_id: str | None = None
    reaction_emoji: str | None = None
    reply_to_id: str | None = None


# -- Estados --------------------------------------------------------------


class StatusDTO(BaseModel):
    uid: str
    status: dict[str, Any]
    raw: dict[str, Any] = {}
    updated_at: str | None = None


class StatusPublishRequest(StrictModel):
    content: str


class StatusPublishResponse(BaseModel):
    ok: bool
    status_id: str | None = None


class StatusFollowResponse(BaseModel):
    uid: str
    state: Literal['following', 'not_following'] = 'not_following'
    follows_count: int = 0