"""Modelos Pydantic del plano XMPP: sesiones, mensajes, IQs y dominios."""
from __future__ import annotations

from typing import Any, Literal

from pydantic import Field

from .models import OpenModel, StrictModel

IQType = Literal["get", "set", "result", "error"]
MessageType = Literal["chat", "groupchat", "normal", "headline", "error"]
PresenceType = Literal[
    "available", "unavailable", "subscribe", "subscribed", "unsubscribe", "unsubscribed", "probe"
]
Availability = Literal["chat", "away", "xa", "dnd", "online", "offline"]


# ---------------------------------------------------------------------------
# Sesiones
# ---------------------------------------------------------------------------


class SessionCreateRequest(StrictModel):
    username: str = Field(
        description="Usuario ToDus (teléfono con prefijo 53).",
        examples=["5358732970"],
    )
    password: str = Field(
        default="",
        description="Contraseña; ToDus acepta vacía en el login REST.",
        examples=[""],
    )
    token: str | None = Field(
        default=None,
        description="JWT ya obtenido. Si se indica, no se llama a `auth/token`.",
    )
    resource: str = Field(default="todus", description="Recurso XMPP a enlazar.")
    domain: str | None = Field(default=None, description="Dominio XMPP (por defecto `im.todus.cu`).")
    timeout: float | None = Field(default=None, description="Timeout de conexión/lectura (s).")
    retries: int | None = Field(default=None, description="Reintentos de conexión.")
    open_presence: bool = Field(
        default=True, description="Enviar presencia inicial tras conectar."
    )
    show: Availability = Field(default="chat", description="Valor de `<show>` inicial.")
    status: str | None = Field(default=None, description="Texto de estado inicial.")
    priority: int = Field(default=10, ge=-128, le=127, description="Prioridad de presencia.")


class SessionInfo(OpenModel):
    session_id: str = Field(description="UUID de la sesión.")
    username: str = Field(description="Usuario autenticado.")
    jid: str = Field(description="JID enlazado (`usuario@im.todus.cu/todus`).")
    domain: str = Field(description="Dominio XMPP.")
    resource: str = Field(description="Recurso enlazado.")
    alive: bool = Field(description="Si el socket y el hilo lector siguen vivos.")
    created_at: float = Field(description="Timestamp UNIX de creación.")
    last_used: float = Field(description="Timestamp UNIX del último uso.")
    messages_received: int = Field(description="Mensajes recibidos por esta sesión.")
    iqs_received: int = Field(description="IQs recibidos por esta sesión.")
    presence_sent: bool = Field(description="Si se envió presencia inicial.")
    inbox_cursor: int = Field(description="Último cursor de inbox asignado.")
    pending_iqs: int = Field(description="IQs enviados pendientes de respuesta.")
    last_error: str | None = Field(
        default=None, description="Último error del lector que cerró la sesión."
    )


class SessionListResponse(OpenModel):
    sessions: list[SessionInfo] = Field(description="Sesiones activas.")


class SessionCloseResponse(OpenModel):
    session_id: str = Field(description="Sesión cerrada.")
    closed: bool = Field(description="Si se cerró correctamente.")


class PresenceRequest(StrictModel):
    to: str | None = Field(
        default=None,
        description="JID destino. Si falta, la presencia es global (broadcast).",
    )
    type: PresenceType = Field(default="available", description="Tipo de presencia.")
    show: Availability | None = Field(default=None, description="Disponibilidad (`<show>`).")
    status: str | None = Field(default=None, description="Texto de estado.")
    priority: int | None = Field(default=None, ge=-128, le=127, description="Prioridad.")


class PresenceResponse(OpenModel):
    session_id: str = Field(description="Sesión usada.")
    to: str | None = Field(default=None, description="Destino.")
    type: str = Field(description="Tipo enviado.")
    show: str | None = Field(default=None, description="Disponibilidad enviada.")
    status: str | None = Field(default=None, description="Estado enviado.")
    priority: int | None = Field(default=None, description="Prioridad enviada.")


class PingResponse(OpenModel):
    session_id: str = Field(description="Sesión comprobada.")
    alive: bool = Field(description="Si la sesión responde.")
    latency_ms: float | None = Field(default=None, description="Latencia del ping XMPP.")


# ---------------------------------------------------------------------------
# Mensajes
# ---------------------------------------------------------------------------


class TextMessageRequest(StrictModel):
    to: str = Field(description="JID destino.", examples=["5358548838@im.todus.cu"])
    text: str = Field(description="Texto a enviar (se trocea a 8192 bytes UTF-8).")
    msg_type: MessageType = Field(default="chat", description="Tipo de mensaje.")
    stanza_id: str | None = Field(default=None, description="ID de stanza explícito.")


class ImageMessageRequest(StrictModel):
    to: str = Field(description="JID destino.")
    url: str = Field(description="URL ya subida al S3 de ToDus.")
    name: str = Field(description="Nombre del fichero.")
    size: int = Field(ge=0, description="Tamaño en bytes.")
    hash: str | None = Field(default=None, description="Hash del fichero.")
    width: int | None = Field(default=None, description="Ancho en píxeles.")
    height: int | None = Field(default=None, description="Alto en píxeles.")
    thumbnail: str | None = Field(default=None, description="URL de miniatura.")
    message_id: str | None = Field(default=None, description="ID de mensaje.")
    body: str = Field(default="", description="Texto opcional.")


class FileMessageRequest(StrictModel):
    to: str = Field(description="JID destino.")
    url: str = Field(description="URL del fichero en S3.")
    name: str = Field(description="Nombre del fichero.")
    size: int = Field(ge=0, description="Tamaño en bytes.")
    hash: str | None = Field(default=None, description="Hash del fichero.")
    message_id: str | None = Field(default=None, description="ID de mensaje.")
    body: str = Field(default="", description="Texto opcional.")


class AudioMessageRequest(StrictModel):
    to: str = Field(description="JID destino.")
    url: str = Field(description="URL del audio en S3.")
    name: str = Field(description="Nombre del fichero.")
    size: int = Field(ge=0, description="Tamaño en bytes.")
    duration: int | None = Field(default=None, description="Duración en segundos.")
    hash: str | None = Field(default=None, description="Hash del fichero.")
    message_id: str | None = Field(default=None, description="ID de mensaje.")
    body: str = Field(default="", description="Texto opcional.")


class VoiceMessageRequest(StrictModel):
    to: str = Field(description="JID destino.")
    url: str = Field(description="URL de la nota de voz en S3.")
    name: str = Field(description="Nombre del fichero.")
    size: int = Field(ge=0, description="Tamaño en bytes.")
    duration: int | None = Field(default=None, description="Duración en segundos.")
    hash: str | None = Field(default=None, description="Hash del fichero.")
    wave_sample: str | None = Field(default=None, description="Muestras de onda (`ws`).")
    message_id: str | None = Field(default=None, description="ID de mensaje.")
    body: str = Field(default="", description="Texto opcional.")


class VideoMessageRequest(StrictModel):
    to: str = Field(description="JID destino.")
    url: str = Field(description="URL del vídeo en S3.")
    name: str = Field(description="Nombre del fichero.")
    size: int = Field(ge=0, description="Tamaño en bytes.")
    duration: int | None = Field(default=None, description="Duración en segundos.")
    width: int | None = Field(default=None, description="Ancho en píxeles.")
    height: int | None = Field(default=None, description="Alto en píxeles.")
    hash: str | None = Field(default=None, description="Hash del fichero.")
    thumbnail: str | None = Field(default=None, description="URL de miniatura.")
    message_id: str | None = Field(default=None, description="ID de mensaje.")
    body: str = Field(default="", description="Texto opcional.")


class StickerMessageRequest(StrictModel):
    to: str = Field(description="JID destino.")
    url: str = Field(description="URL del sticker en S3.")
    name: str = Field(description="Nombre del sticker.")
    size: int = Field(ge=0, description="Tamaño en bytes.")
    folder: str | None = Field(default=None, description="Pack/carpeta (`f`).")
    hash: str | None = Field(default=None, description="Hash.")
    json_data: str | None = Field(
        default=None, alias="json", description="Metadatos JSON del sticker (`j`)."
    )
    message_id: str | None = Field(default=None, description="ID de mensaje.")
    body: str = Field(default="", description="Texto opcional.")


class LocationMessageRequest(StrictModel):
    to: str = Field(description="JID destino.")
    lat: float = Field(description="Latitud.", ge=-90, le=90)
    lon: float = Field(description="Longitud.", ge=-180, le=180)
    zoom: float | None = Field(default=None, description="Zoom del mapa.")
    thumbnails: str | None = Field(default=None, description="Miniaturas (`t`).")
    message_id: str | None = Field(default=None, description="ID de mensaje.")
    body: str = Field(default="", description="Texto opcional.")


class MentionMessageRequest(StrictModel):
    to: str = Field(description="JID destino.")
    text: str = Field(description="Texto con la mención.")
    user_id: str = Field(description="UID mencionado (`ui`).")
    offset: int = Field(ge=0, description="Offset en el texto.")
    length: int = Field(ge=0, description="Longitud de la mención.")


class ReactionMessageRequest(StrictModel):
    to: str = Field(description="JID destino.")
    message_id: str = Field(description="ID del mensaje reaccionado (`mi`).")
    content: str = Field(description="Contenido de la reacción (`rc`).")
    entity: str = Field(default="message", description="Entidad (`message`, `group`…).")
    reaction_id: str | None = Field(default=None, description="ID de la reacción.")
    created_at: int | None = Field(default=None, description="Timestamp de creación (`ca`).")
    body: str = Field(default="", description="Texto opcional.")


class ChatMarkerRequest(StrictModel):
    message_id: str = Field(description="ID del mensaje marcado.")
    state: Literal["received", "displayed", "deleted"] = Field(
        default="displayed", description="Estado XEP-0333."
    )
    to: str | None = Field(
        default=None, description="JID del emisor. Si falta, se usa el último remitente."
    )


class MarkerRequest(StrictModel):
    message_id: str = Field(description="ID del mensaje (`mi`).")
    room: str = Field(description="Sala o chat (`room`).")
    marker: str = Field(description="Marcador (`marker`).")


class TdackRequest(StrictModel):
    message_id: str = Field(description="ID del mensaje acusado (`mi`).")
    origin: str = Field(description="Origen (`o`).")


class MessageSendResponse(OpenModel):
    session_id: str = Field(description="Sesión usada.")
    stanza_ids: list[str] = Field(description="IDs de las stanzas enviadas.")


class IncomingMessage(OpenModel):
    seq: int = Field(description="Cursor incremental de la sesión.")
    from_jid: str = Field(description="Remitente.")
    to_jid: str = Field(description="Destinatario.")
    stanza_id: str = Field(description="ID de la stanza.")
    type: str = Field(description="Tipo de mensaje.")
    body: str = Field(default="", description="Cuerpo de texto.")
    extensions: dict[str, dict[str, str]] = Field(
        default_factory=dict, description="Extensiones ToDus normalizadas por namespace."
    )
    received_at: float = Field(description="Timestamp UNIX de recepción.")


class InboxResponse(OpenModel):
    session_id: str = Field(description="Sesión consultada.")
    messages: list[IncomingMessage] = Field(description="Mensajes nuevos.")
    next_cursor: int = Field(description="Cursor a usar en la siguiente consulta.")
    pending: int = Field(description="Mensajes pendientes en el buffer.")


class EventResponse(OpenModel):
    session_id: str = Field(description="Sesión consultada.")
    events: list[dict[str, Any]] = Field(description="Stanzas de presencia/eventos recibidos.")


# ---------------------------------------------------------------------------
# IQ genérico
# ---------------------------------------------------------------------------


class IQField(StrictModel):
    name: str = Field(description="Nombre local del elemento hijo.", examples=["limit"])
    value: str | int | float | bool | None = Field(
        default=None, description="Texto del elemento; `null` produce un elemento vacío."
    )
    attributes: dict[str, str] = Field(
        default_factory=dict, description="Atributos del elemento hijo."
    )


class IQSendRequest(StrictModel):
    key: str | None = Field(
        default=None,
        description=(
            "Clave del catálogo (p. ej. `roster/RosterGetListPaginatedIQ`). Si se "
            "indica, se usan su namespace, elemento y tipo, y `namespace` se ignora."
        ),
        examples=["roster/RosterGetListPaginatedIQ"],
    )
    namespace: str | None = Field(
        default=None,
        description="Namespace del IQ. Si se usa `key`, se ignora.",
        examples=["todus:roster:list:2"],
    )
    element: str = Field(default="query", description="Nombre local del elemento raíz.")
    fields: list[IQField] = Field(
        default_factory=list,
        description="Hijos a construir dentro del elemento raíz.",
        examples=[[{"name": "limit", "value": 50}, {"name": "offset", "value": 0}]],
    )
    children_xml: str | None = Field(
        default=None, description="XML interno crudo (sustituye a `fields`)."
    )
    iq_type: IQType | None = Field(
        default=None, description="Tipo de IQ. Si falta, se usa el del catálogo o `get`."
    )
    to: str | None = Field(
        default=None, description="JID destino. Si falta, se usa el del catálogo o el servidor."
    )
    timeout: float | None = Field(default=None, description="Timeout de espera (s).")


class IQResponse(OpenModel):
    session_id: str = Field(description="Sesión usada.")
    id: str | None = Field(default=None, description="ID del IQ.")
    type: str | None = Field(default=None, description="Tipo de la respuesta.")
    from_jid: str | None = Field(default=None, description="Remitente de la respuesta.")
    to_jid: str | None = Field(default=None, description="Destinatario de la respuesta.")
    raw_xml: str = Field(description="XML completo de la respuesta.")
    attrs: dict[str, str] = Field(default_factory=dict, description="Atributos del raíz.")
    children: list[dict[str, Any]] = Field(
        default_factory=list, description="Árbol del payload serializado."
    )
    error: dict[str, Any] | None = Field(
        default=None, description="Error XMPP/ToDus si `type=error`."
    )


# ---------------------------------------------------------------------------
# Roster
# ---------------------------------------------------------------------------


class RosterContact(OpenModel):
    jid: str = Field(description="JID del contacto.")
    username: str | None = Field(default=None, description="Usuario.")
    name: str | None = Field(default=None, description="Nombre/alias.")
    subscription: str | None = Field(default=None, description="Suscripción de presencia.")
    ask: str | None = Field(default=None, description="Solicitud pendiente.")
    groups: list[str] = Field(default_factory=list, description="Grupos del roster.")
    approved: str | None = Field(default=None, description="Aprobado.")
    raw: dict[str, str] = Field(default_factory=dict, description="Atributos originales.")


class RosterContactsResponse(OpenModel):
    session_id: str = Field(description="Sesión usada.")
    contacts: list[RosterContact] = Field(description="Contactos.")
    total: int = Field(default=0, description="Número de contactos.")
    raw: dict[str, Any] = Field(default_factory=dict, description="Respuesta cruda serializada.")


class RosterHashResponse(OpenModel):
    session_id: str = Field(description="Sesión usada.")
    hash: str = Field(default="", description="Hash del roster.")


class RosterVersionResponse(OpenModel):
    session_id: str = Field(description="Sesión usada.")
    roster_version: str = Field(default="", description="Versión del roster.")
    user: str | None = Field(default=None, description="Usuario asociado.")


class RosterUpdateRequest(StrictModel):
    contacts: list[dict[str, Any]] = Field(
        description="Contactos a crear/actualizar (estructura `todus:roster:update`).",
        examples=[[{"jid": "5358548838@im.todus.cu", "name": "Ana"}]],
    )


class RosterDeleteRequest(StrictModel):
    contacts: list[str] = Field(
        description="JIDs o usuarios a eliminar del roster.",
        examples=[["5358548838@im.todus.cu"]],
    )


class UsersInfoRequest(StrictModel):
    numbers: list[str] = Field(
        description="Números/usuarios a consultar (`repeated string numbers`).",
        examples=[["5358732970"]],
    )


class UserRosterInfo(OpenModel):
    username: str | None = Field(default=None, description="Usuario.")
    todus_id: str | None = Field(default=None, description="toDusId.")
    alias: str | None = Field(default=None, description="Alias.")
    picture: str | None = Field(default=None, description="Foto.")
    description: str | None = Field(default=None, description="Descripción.")
    user_info: dict[str, str] = Field(default_factory=dict, description="Mapa `userInfo`.")


class UsersInfoResponse(OpenModel):
    session_id: str = Field(description="Sesión usada.")
    users: list[UserRosterInfo] = Field(description="Usuarios encontrados.")
    raw: dict[str, Any] = Field(default_factory=dict, description="Respuesta cruda.")


class ToDusIdRequest(StrictModel):
    username: str = Field(description="Usuario a resolver.", examples=["5358732970"])


class ToDusIdResponse(OpenModel):
    session_id: str = Field(description="Sesión usada.")
    username: str | None = Field(default=None, description="Usuario consultado.")
    todus_id: str | None = Field(default=None, description="toDusId asignado.")
    min_version_allowed: str | None = Field(default=None, description="Versión mínima.")
    raw: dict[str, Any] = Field(default_factory=dict, description="Respuesta cruda.")


class UpdateToDusIdRequest(StrictModel):
    todus_id: str = Field(description="Nuevo toDusId.", examples=["mialias"])


# ---------------------------------------------------------------------------
# Privacidad y bloqueos
# ---------------------------------------------------------------------------


class PrivacySettings(OpenModel):
    info: str = Field(description="Quién ve la información.", examples=["all"])
    last: str = Field(description="Quién ve la última conexión.", examples=["all"])
    profile_photo: str = Field(description="Quién ve la foto.", examples=["all"])


class PrivacyResponse(OpenModel):
    session_id: str = Field(description="Sesión usada.")
    settings: PrivacySettings = Field(description="Privacidad actual.")
    raw: dict[str, Any] = Field(default_factory=dict, description="Respuesta cruda.")


class PrivacyUpdateRequest(StrictModel):
    info: str | None = Field(default=None, description="Nuevo valor para `info`.")
    last: str | None = Field(default=None, description="Nuevo valor para `last`.")
    profile_photo: str | None = Field(default=None, description="Nuevo valor para `profile_photo`.")


class GroupPrivacy(OpenModel):
    who_can: str = Field(description="Quién puede añadirte a grupos.", examples=["all"])
    exceptions: str = Field(default="", description="Excepciones.")


class GroupPrivacyResponse(OpenModel):
    session_id: str = Field(description="Sesión usada.")
    privacy: GroupPrivacy = Field(description="Privacidad de grupos.")
    raw: dict[str, Any] = Field(default_factory=dict, description="Respuesta cruda.")


class GroupPrivacyUpdateRequest(StrictModel):
    who_can: str = Field(description="Nuevo valor `who_can`.")
    exceptions: str | None = Field(default=None, description="Excepciones.")


class BlockListResponse(OpenModel):
    session_id: str = Field(description="Sesión usada.")
    blocked: list[str] = Field(description="Usuarios bloqueados.")
    raw: dict[str, Any] = Field(default_factory=dict, description="Respuesta cruda.")


class BlockUserRequest(StrictModel):
    username: str = Field(description="Usuario a bloquear.", examples=["5358548838"])


class UnblockUserRequest(StrictModel):
    username: str = Field(description="Usuario a desbloquear.", examples=["5358548838"])


class BlockActionResponse(OpenModel):
    session_id: str = Field(description="Sesión usada.")
    ok: bool = Field(description="Si el servidor aceptó la operación.")
    code: str | None = Field(default=None, description="Código ToDus devuelto.")
    raw: dict[str, Any] = Field(default_factory=dict, description="Respuesta cruda.")


# ---------------------------------------------------------------------------
# Grupos Muclight
# ---------------------------------------------------------------------------


class GroupInfo(OpenModel):
    jid: str = Field(description="JID del grupo.")
    room_id: str | None = Field(default=None, description="UUID/localpart del grupo.")
    name: str | None = Field(default=None, description="Nombre (`roomname`).")
    subject: str | None = Field(default=None, description="Asunto.")
    admin: str | None = Field(default=None, description="JID del administrador.")
    aff_count: int | None = Field(default=None, description="Número de afiliados.")
    picture: str | None = Field(default=None, description="Foto del grupo.")
    version: str | None = Field(default=None, description="Versión de configuración.")
    config: dict[str, Any] = Field(default_factory=dict, description="Configuración completa.")
    aff: Any = Field(
        default=None, description="Afiliación del usuario (rol o estructura) en el grupo."
    )
    raw: dict[str, Any] = Field(default_factory=dict, description="Respuesta cruda.")


class GroupListResponse(OpenModel):
    session_id: str = Field(description="Sesión usada.")
    group_jids: list[str] = Field(description="JIDs de los grupos del usuario.")
    groups: list[GroupInfo] = Field(
        default_factory=list, description="Info enriquecida si `enrich=true`."
    )
    limit: int = Field(description="Límite solicitado.")
    offset: int = Field(description="Offset solicitado.")


class GroupMembersResponse(OpenModel):
    session_id: str = Field(description="Sesión usada.")
    jid: str = Field(description="Grupo consultado.")
    members: list[str] = Field(description="JIDs de los miembros.")
    affiliations: list[dict[str, Any]] = Field(
        default_factory=list, description="Afiliaciones con su rol."
    )
    raw: dict[str, Any] = Field(default_factory=dict, description="Respuesta cruda.")


class GroupInfoByIdRequest(StrictModel):
    group_id: str = Field(description="UUID o localpart del grupo.", examples=["19d3b7be-..."])
    jid: str | None = Field(default=None, description="JID completo; si falta se construye.")


class GroupInfoByLinkRequest(StrictModel):
    link: str = Field(description="Enlace/compartido del grupo.")
    jid: str | None = Field(default=None, description="JID del host MUC.")


class GroupJoinRequest(StrictModel):
    link: str = Field(description="Enlace de invitación al grupo.")
    jid: str | None = Field(default=None, description="JID destino (host MUC).")


class GroupLeaveRequest(StrictModel):
    jid: str = Field(description="JID del grupo a abandonar.")


class GroupCreateRequest(StrictModel):
    name: str = Field(description="Nombre del grupo.")
    subject: str = Field(default="", description="Asunto.")
    occupants: list[str] = Field(default_factory=list, description="JIDs iniciales.")
    config: dict[str, str] = Field(default_factory=dict, description="Configuración extra.")


class GroupAddMembersRequest(StrictModel):
    jid: str = Field(description="JID del grupo.")
    members: list[str] = Field(description="JIDs a añadir.")


class GroupExpelRequest(StrictModel):
    jid: str = Field(description="JID del grupo.")
    members: list[str] = Field(description="JIDs a expulsar.")


class GroupAdminRequest(StrictModel):
    jid: str = Field(description="JID del grupo.")
    member: str = Field(description="JID del miembro.")


class GroupLinkResponse(OpenModel):
    session_id: str = Field(description="Sesión usada.")
    jid: str = Field(description="Grupo consultado.")
    link: str | None = Field(default=None, description="Enlace del grupo.")
    raw: dict[str, Any] = Field(default_factory=dict, description="Respuesta cruda.")


class GroupSetLinkRequest(StrictModel):
    jid: str = Field(description="JID del grupo.")
    link: str = Field(description="Nuevo enlace.")


class GroupConfigRequest(StrictModel):
    jid: str = Field(description="JID del grupo.")
    config: dict[str, str] = Field(description="Configuración a cambiar.")


class GroupActionResponse(OpenModel):
    session_id: str = Field(description="Sesión usada.")
    ok: bool = Field(description="Si el servidor aceptó la operación.")
    raw: dict[str, Any] = Field(default_factory=dict, description="Respuesta cruda.")


# ---------------------------------------------------------------------------
# Estados
# ---------------------------------------------------------------------------


class StatusPublishRequest(StrictModel):
    content: str = Field(description="Contenido JSON/texto del estado.")


class StatusDeleteRequest(StrictModel):
    status_id: str = Field(description="ID del estado a borrar.")


class StatusResponse(OpenModel):
    session_id: str = Field(description="Sesión usada.")
    content: str | None = Field(default=None, description="Contenido del estado.")
    raw: dict[str, Any] = Field(default_factory=dict, description="Respuesta cruda.")


class FollowRequest(StrictModel):
    uid: str = Field(description="UID a seguir/dejar de seguir.")


class FollowersResponse(OpenModel):
    session_id: str = Field(description="Sesión usada.")
    uid: str | None = Field(default=None, description="UID consultado.")
    followers: list[Any] = Field(default_factory=list, description="Seguidores.")
    limit: int | None = Field(default=None, description="Límite.")
    offset: int | None = Field(default=None, description="Offset.")
    raw: dict[str, Any] = Field(default_factory=dict, description="Respuesta cruda.")


class FollowingResponse(OpenModel):
    session_id: str = Field(description="Sesión usada.")
    uid: str | None = Field(default=None, description="UID consultado.")
    following: list[Any] = Field(default_factory=list, description="Seguidos.")
    limit: int | None = Field(default=None, description="Límite.")
    offset: int | None = Field(default=None, description="Offset.")
    raw: dict[str, Any] = Field(default_factory=dict, description="Respuesta cruda.")


class FollowInfoResponse(OpenModel):
    session_id: str = Field(description="Sesión usada.")
    state: str | None = Field(default=None, description="Estado de seguimiento.")
    follows_count: int | None = Field(default=None, description="Número de seguidores.")
    raw: dict[str, Any] = Field(default_factory=dict, description="Respuesta cruda.")


# ---------------------------------------------------------------------------
# Cercanía, última conexión, offline
# ---------------------------------------------------------------------------


class NearStatusResponse(OpenModel):
    session_id: str = Field(description="Sesión usada.")
    is_show_in: str = Field(description="`0`/`1`: si se muestra en cercanía.")
    raw: dict[str, Any] = Field(default_factory=dict, description="Respuesta cruda.")


class NearSetRequest(StrictModel):
    lat: float = Field(description="Latitud.", ge=-90, le=90)
    lon: float = Field(description="Longitud.", ge=-180, le=180)


class NearHideResponse(OpenModel):
    session_id: str = Field(description="Sesión usada.")
    ok: bool = Field(description="Si se ocultó correctamente.")
    code: str | None = Field(default=None, description="Código devuelto.")
    raw: dict[str, Any] = Field(default_factory=dict, description="Respuesta cruda.")


class PeopleNearRequest(StrictModel):
    limit: int = Field(default=50, ge=1, le=500, description="Límite.")
    offset: int = Field(default=0, ge=0, description="Offset.")


class NearUser(OpenModel):
    uid: str | None = Field(default=None, description="UID del usuario.")
    nickname: str | None = Field(default=None, description="Alias.")
    distance: str | None = Field(default=None, description="Distancia.")
    lat: str | None = Field(default=None, description="Latitud.")
    lon: str | None = Field(default=None, description="Longitud.")
    raw: dict[str, Any] = Field(default_factory=dict, description="Datos originales.")


class PeopleNearResponse(OpenModel):
    session_id: str = Field(description="Sesión usada.")
    users: list[NearUser] = Field(default_factory=list, description="Usuarios cercanos.")
    raw: dict[str, Any] = Field(default_factory=dict, description="Respuesta cruda.")


class LastRequest(StrictModel):
    uid: str | None = Field(default=None, description="UID a consultar; si falta, el propio.")


class LastResponse(OpenModel):
    session_id: str = Field(description="Sesión usada.")
    last: str = Field(description="Valor `last` devuelto (a menudo `0`).")
    raw: dict[str, Any] = Field(default_factory=dict, description="Respuesta cruda.")


class OfflineMessage(OpenModel):
    stamp: str | None = Field(default=None, description="Timestamp (`stamp`).")
    from_jid: str | None = Field(default=None, description="Remitente si se conoce.")
    xml: str | None = Field(default=None, description="Stanza original.")
    raw: dict[str, Any] = Field(default_factory=dict, description="Datos originales.")


class OfflineResponse(OpenModel):
    session_id: str = Field(description="Sesión usada.")
    messages: list[OfflineMessage] = Field(description="Mensajes offline.")
    raw: dict[str, Any] = Field(default_factory=dict, description="Respuesta cruda.")


class OfflineDeleteRequest(StrictModel):
    message_id: str = Field(description="ID del mensaje offline a confirmar.")


# ---------------------------------------------------------------------------
# Llamadas y S3
# ---------------------------------------------------------------------------


class TurnCredentialsResponse(OpenModel):
    session_id: str = Field(description="Sesión usada.")
    credentials: Any | None = Field(default=None, description="Credenciales TURN.")
    raw: dict[str, Any] = Field(default_factory=dict, description="Respuesta cruda.")


class CallStatusRequest(StrictModel):
    from_user: str = Field(description="Usuario origen.")
    to_user: str = Field(description="Usuario destino.")
    status: str = Field(description="Estado de la llamada.")
    content: str = Field(default="", description="Contenido adicional.")


class CallStatusResponse(OpenModel):
    session_id: str = Field(description="Sesión usada.")
    ok: bool = Field(description="Si se envió correctamente.")
    raw: dict[str, Any] = Field(default_factory=dict, description="Respuesta cruda.")


class PutUrlRequest(StrictModel):
    du: str = Field(description="Device/user id (`du`).")
    url: str = Field(description="URL/ruta destino.")
    size: int = Field(ge=0, description="Tamaño en bytes.")
    room: str = Field(description="Sala/chat asociado.")
    persistent: bool = Field(default=True, description="Si la URL es persistente.")
    server: str = Field(default="s3", description="Servidor.")
    file_type: str = Field(default="file", description="Tipo (`file`, `image`, `video`…).")


class PresignedUrlResponse(OpenModel):
    session_id: str = Field(description="Sesión usada.")
    put: str | None = Field(default=None, description="URL de subida.")
    get: str | None = Field(default=None, description="URL de descarga.")
    raw: dict[str, Any] = Field(default_factory=dict, description="Respuesta cruda.")


class GetUrlRequest(StrictModel):
    du: str = Field(description="Device/user id (`du`).")
    url: str = Field(description="URL a resolver.")


class GetUrlResponse(OpenModel):
    session_id: str = Field(description="Sesión usada.")
    url: str | None = Field(default=None, description="URL resuelta.")
    status: str | None = Field(default=None, description="Estado.")
    raw: dict[str, Any] = Field(default_factory=dict, description="Respuesta cruda.")


# ---------------------------------------------------------------------------
# Canales (documentados; servicio no desplegado)
# ---------------------------------------------------------------------------


class ChannelInfo(OpenModel):
    id: str | None = Field(default=None, description="ID del canal (`chId`).")
    link: str | None = Field(default=None, description="Enlace.")
    name: str | None = Field(default=None, description="Nombre.")
    subject: str | None = Field(default=None, description="Asunto.")
    picture: str | None = Field(default=None, description="Foto.")
    picture_thumb: str | None = Field(default=None, description="Miniatura.")
    public: str | None = Field(default=None, description="Visibilidad.")
    creator: str | None = Field(default=None, description="Creador.")
    config: dict[str, Any] = Field(default_factory=dict, description="Configuración.")
    raw: dict[str, Any] = Field(default_factory=dict, description="Respuesta cruda.")


class ChannelListResponse(OpenModel):
    session_id: str = Field(description="Sesión usada.")
    channels: list[str] = Field(description="IDs de canales.")
    raw: dict[str, Any] = Field(default_factory=dict, description="Respuesta cruda.")


class ChannelInfoByIdRequest(StrictModel):
    channel: str = Field(description="ID del canal.")


class ChannelInfoByLinkRequest(StrictModel):
    link: str = Field(description="Enlace del canal.")


class ChannelCreateRequest(StrictModel):
    channel: str = Field(description="Username del canal.")
    config: str | None = Field(default=None, description="Configuración serializada.")


class ChannelPublishRequest(StrictModel):
    publ: str = Field(description="Publicación.")
    link: str = Field(description="Enlace del canal.")


class ChannelSubscribeRequest(StrictModel):
    link: str = Field(description="Enlace del canal.")


class ChannelLeaveRequest(StrictModel):
    channel: str = Field(description="ID del canal.")


class ChannelActionResponse(OpenModel):
    session_id: str = Field(description="Sesión usada.")
    ok: bool = Field(description="Si el servidor aceptó la operación.")
    raw: dict[str, Any] = Field(default_factory=dict, description="Respuesta cruda.")


# ---------------------------------------------------------------------------
# Versión
# ---------------------------------------------------------------------------


class UpdateInfoResponse(OpenModel):
    session_id: str = Field(description="Sesión usada.")
    package_name: str | None = Field(default=None, description="Paquete (`pn`).")
    version_name: str | None = Field(default=None, description="Versión (`vn`).")
    version_code: int | None = Field(default=None, description="Version code (`vc`).")
    min_required_version_code: int | None = Field(
        default=None, description="Version code mínimo (`min_required_vc`)."
    )
    published_at: int | None = Field(default=None, description="Publicación (epoch).")
    download_url: str | None = Field(default=None, description="URL de descarga.")
    raw: dict[str, Any] = Field(default_factory=dict, description="Respuesta cruda.")
