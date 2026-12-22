"""IQ genérico y endpoints de dominio sobre la sesión XMPP."""
# ruff: noqa: I001  (``cliente.xmpp`` debe importarse después de configurar sys.path)
from __future__ import annotations

import base64
import json
from typing import Annotated, Any

from fastapi import APIRouter, Depends, Query

from ..config import get_settings
from ..deps import session_dep
from ..errors import BadRequestError, GatewayError, IQError, UnavailableError
from ..iq_catalog import IQSpec, build_payload, get_spec, parse_response
from ..sessions import XmppSession
from ..xmpp_models import (
    BlockActionResponse,
    BlockListResponse,
    BlockUserRequest,
    CallStatusRequest,
    CallStatusResponse,
    ChannelCreateRequest,
    ChannelLeaveRequest,
    ChannelListResponse,
    ChannelPublishRequest,
    ChannelSubscribeRequest,
    FollowersResponse,
    FollowInfoResponse,
    FollowingResponse,
    GetUrlRequest,
    GetUrlResponse,
    GroupActionResponse,
    GroupAddMembersRequest,
    GroupAdminRequest,
    GroupConfigRequest,
    GroupCreateRequest,
    GroupExpelRequest,
    GroupInfo,
    GroupInfoByLinkRequest,
    GroupJoinRequest,
    GroupLinkResponse,
    GroupListResponse,
    GroupMembersResponse,
    GroupPrivacy,
    GroupPrivacyResponse,
    GroupPrivacyUpdateRequest,
    GroupSetLinkRequest,
    IQField,
    IQResponse,
    IQSendRequest,
    LastResponse,
    NearHideResponse,
    NearSetRequest,
    NearStatusResponse,
    NearUser,
    OfflineDeleteRequest,
    PeopleNearResponse,
    PresignedUrlResponse,
    PrivacyResponse,
    PrivacySettings,
    PrivacyUpdateRequest,
    PutUrlRequest,
    RosterContact,
    RosterContactsResponse,
    RosterDeleteRequest,
    RosterHashResponse,
    RosterUpdateRequest,
    RosterVersionResponse,
    StatusPublishRequest,
    StatusResponse,
    TurnCredentialsResponse,
    UpdateInfoResponse,
    UpdateToDusIdRequest,
    UsersInfoRequest,
)

from cliente.xmpp import todus as T

# ---------------------------------------------------------------------------
# Utilidades
# ---------------------------------------------------------------------------


def _default_to(spec: IQSpec) -> str | None:
    settings = get_settings()
    if spec.target == "muc":
        return settings.muc_service
    if spec.target == "channel":
        return settings.channel_service
    if spec.target == "room":
        raise BadRequestError(
            "este IQ debe enviarse a la JID de una sala; indica `to`",
            extra={"key": spec.key, "target": spec.target},
        )
    return None


def _send(
    session: XmppSession,
    key: str,
    *,
    fields: list[IQField] | None = None,
    children_xml: str | None = None,
    iq_type: str | None = None,
    to: str | None = None,
    timeout: float | None = None,
) -> IQResponse:
    spec = get_spec(key)
    payload = build_payload(spec, fields=fields, children_xml=children_xml)
    response = session.request_iq(
        payload,
        iq_type=iq_type or spec.iq_type,
        to=to if to is not None else _default_to(spec),
        timeout=timeout,
    )
    data = parse_response(response)
    data["session_id"] = session.session_id
    return IQResponse(**data)


def _field(name: str, value: Any = None, **attrs: Any) -> IQField:
    return IQField(
        name=name,
        value=value,
        attributes={key: str(val) for key, val in attrs.items() if val is not None},
    )


def _ensure_ok(iq: IQResponse) -> IQResponse:
    if iq.type == "error":
        raise IQError(
            "el servidor devolvió un IQ de error",
            extra={"error": iq.error, "raw_xml": iq.raw_xml},
        )
    return iq


def _ensure_available(key: str) -> IQSpec:
    spec = get_spec(key)
    if not spec.available:
        raise UnavailableError(
            f"el IQ {spec.key} no está disponible en producción",
            extra={
                "namespace": spec.namespace,
                "notes": spec.notes,
                "hint": "usa POST /xmpp/sessions/{id}/iq para forzar el envío",
            },
        )
    return spec


def _walk(nodes: list[dict[str, Any]], name: str) -> list[dict[str, Any]]:
    found: list[dict[str, Any]] = []
    for node in nodes:
        if node.get("name") == name:
            found.append(node)
        found.extend(_walk(node.get("children", []), name))
    return found


def _all_nodes(nodes: list[dict[str, Any]]):
    for node in nodes:
        yield node
        yield from _all_nodes(node.get("children", []))


def _nodes(iq: IQResponse, *names: str) -> list[dict[str, Any]]:
    for name in names:
        found = _walk(iq.children, name)
        if found:
            return found
    return []


def _lookup(iq: IQResponse, *names: str) -> str | None:
    for name in names:
        if name in iq.attrs:
            return iq.attrs[name]
        found = _walk(iq.children, name)
        if found:
            node = found[0]
            if node.get("text"):
                return str(node["text"])
            attrs = node.get("attrs") or {}
            for candidate in (name, "value", "val"):
                if candidate in attrs:
                    return str(attrs[candidate])
    return None


def _int(value: str | None) -> int | None:
    if value is None:
        return None
    try:
        return int(value)
    except (TypeError, ValueError):
        return None


def _as_jid(value: str) -> str:
    return value if "@" in value else f"{value}@{get_settings().domain}"


def _room_jid(value: str) -> str:
    return value if "@" in value else f"{value}@{get_settings().muc_service}"


def _b64json(value: str) -> Any:
    raw = value.strip()
    raw += "=" * (-len(raw) % 4)
    try:
        return json.loads(base64.b64decode(raw).decode("utf-8"))
    except ValueError:
        return value


def _bool(value: str | None) -> bool | None:
    if value is None:
        return None
    return value.strip().lower() in {"1", "true", "yes", "si", "sí"}


# ---------------------------------------------------------------------------
# IQ genérico
# ---------------------------------------------------------------------------

generic_router = APIRouter(prefix="/xmpp/sessions", tags=["XMPP · Generic IQ"])


@generic_router.post(
    "/{session_id}/iq",
    response_model=IQResponse,
    summary="Envía un IQ arbitrario",
    description=(
        "Punto de escape para los 78 IQs: indica `key` del catálogo o un "
        "`namespace`+`element` libres. Puedes enviar hijos tipados (`fields`), XML "
        "crudo (`children_xml`), elegir `iq_type` y el destino `to`. Si el IQ es de "
        "error, se devuelve el árbol con `error` (no lanza 502)."
    ),
    responses={400: {"description": "Falta `key`/`namespace` o el destino es inválido."}},
)
def send_iq(
    body: IQSendRequest,
    session: Annotated[XmppSession, Depends(session_dep)],
) -> IQResponse:
    fields = body.fields or None
    if body.key:
        spec = get_spec(body.key)
        payload = build_payload(spec, fields=fields, children_xml=body.children_xml)
        iq_type = body.iq_type or spec.iq_type
        to = body.to if body.to is not None else _default_to(spec)
    elif body.namespace:
        spec = IQSpec(
            key="custom",
            namespace=body.namespace,
            element=body.element,
            iq_type=body.iq_type or "get",
        )
        payload = build_payload(spec, fields=fields, children_xml=body.children_xml)
        iq_type = body.iq_type or "get"
        to = body.to
    else:
        raise BadRequestError("indica `key` o `namespace` para construir el IQ")
    response = session.request_iq(
        payload, iq_type=iq_type, to=to, timeout=body.timeout
    )
    data = parse_response(response)
    data["session_id"] = session.session_id
    return IQResponse(**data)


# ---------------------------------------------------------------------------
# Roster
# ---------------------------------------------------------------------------

roster_router = APIRouter(
    prefix="/xmpp/sessions/{session_id}/roster", tags=["XMPP · Roster"]
)


@roster_router.get(
    "/hash",
    response_model=RosterHashResponse,
    summary="Hash del roster",
    description="`todus:roster:hash`. Permite detectar cambios sin listar contactos.",
)
def roster_hash(session: Annotated[XmppSession, Depends(session_dep)]) -> RosterHashResponse:
    iq = _ensure_ok(_send(session, "roster/RosterGetHashIQ"))
    return RosterHashResponse(
        session_id=session.session_id, hash=_lookup(iq, "hash") or ""
    )


@roster_router.get(
    "",
    response_model=RosterContactsResponse,
    summary="Lista paginada de contactos",
    description="`todus:roster:list:2` con `<limit>`/`<offset>`.",
)
def roster_list(
    session: Annotated[XmppSession, Depends(session_dep)],
    limit: int = Query(default=1000, ge=1, le=5000),
    offset: int = Query(default=0, ge=0),
) -> RosterContactsResponse:
    iq = _ensure_ok(
        _send(
            session,
            "roster/RosterGetListPaginatedIQ",
            fields=[_field("limit", limit), _field("offset", offset)],
        )
    )
    contacts: list[RosterContact] = []
    for node in _nodes(iq, "contact", "item", "user"):
        attrs = node.get("attrs") or {}
        jid = attrs.get("jid") or node.get("text") or ""
        groups = [
            child.get("text") or ""
            for child in node.get("children", [])
            if child.get("name") == "group" and child.get("text")
        ]
        contacts.append(
            RosterContact(
                jid=jid,
                username=attrs.get("username"),
                name=attrs.get("name"),
                subscription=attrs.get("subscription"),
                ask=attrs.get("ask"),
                groups=groups,
                approved=attrs.get("approved"),
                raw=attrs,
            )
        )
    return RosterContactsResponse(
        session_id=session.session_id,
        contacts=contacts,
        total=len(contacts),
        raw=iq.model_dump(),
    )


@roster_router.get(
    "/version",
    response_model=RosterVersionResponse,
    summary="Versión del roster",
    description="`todus:users:getrosterversion` con `<user>` opcional (JID completo).",
)
def roster_version(
    session: Annotated[XmppSession, Depends(session_dep)],
    user: str | None = Query(default=None, description="Usuario o JID completo."),
) -> RosterVersionResponse:
    fields = [_field("user", _as_jid(user))] if user else []
    iq = _ensure_ok(_send(session, "roster/RosterGetVersionIQ", fields=fields))
    return RosterVersionResponse(
        session_id=session.session_id,
        roster_version=_lookup(iq, "roster_version", "rosterVersion") or "",
        user=_lookup(iq, "user"),
    )


@roster_router.put(
    "",
    response_model=IQResponse,
    summary="Crea/actualiza contactos",
    description=(
        "`todus:roster:update` (set). Cada contacto se envía como `<item>` con sus "
        "atributos escalares y `<group>` para las listas."
    ),
)
def roster_update(
    body: RosterUpdateRequest,
    session: Annotated[XmppSession, Depends(session_dep)],
) -> IQResponse:
    parts: list[str] = []
    for contact in body.contacts:
        attrs = " ".join(
            f'{key}="{T.esc(value)}"'
            for key, value in contact.items()
            if key != "groups" and not isinstance(value, (list, dict))
        )
        group_xml = "".join(
            f"<group>{T.esc(group)}</group>"
            for group in contact.get("groups", []) or []
        )
        parts.append(
            f"<item {attrs}>{group_xml}</item>" if group_xml else f"<item {attrs}/>"
        )
    return _send(
        session, "roster/RosterUpdateIQ", children_xml="".join(parts)
    )


@roster_router.delete(
    "",
    response_model=IQResponse,
    summary="Elimina contactos",
    description="`todus:roster:delete` (set) con `<item jid='…'/>` por contacto.",
)
def roster_delete(
    body: RosterDeleteRequest,
    session: Annotated[XmppSession, Depends(session_dep)],
) -> IQResponse:
    children = "".join(
        f'<item jid="{T.esc(_as_jid(contact))}"/>' for contact in body.contacts
    )
    return _send(session, "roster/RosterDeleteIQ", children_xml=children)


@roster_router.get(
    "/todus-id",
    response_model=IQResponse,
    summary="Obtiene el toDusId de un usuario",
    description=(
        "`todus:users:gettodusid` con `<username>`. **Formato no reconstruido**: el "
        "servidor responde `ERR_USER_BAD_REQUEST`; el endpoint devuelve el árbol de "
        "error para que puedas inspeccionarlo."
    ),
)
def roster_todus_id(
    session: Annotated[XmppSession, Depends(session_dep)],
    username: str = Query(description="Usuario a resolver."),
) -> IQResponse:
    return _send(
        session, "roster/RosterGetToDusIdIQ", fields=[_field("username", username)]
    )


@roster_router.put(
    "/todus-id",
    response_model=IQResponse,
    summary="Cambia el toDusId",
    description="`todus:users:updatetodusid` (set) con `<todus_id>`.",
)
def roster_update_todus_id(
    body: UpdateToDusIdRequest,
    session: Annotated[XmppSession, Depends(session_dep)],
) -> IQResponse:
    return _send(
        session, "roster/RosterEditToDusIdIQ", fields=[_field("todus_id", body.todus_id)]
    )


@roster_router.post(
    "/users-info",
    response_model=IQResponse,
    summary="Información de varios usuarios",
    description=(
        "`todus:users:getinfo` con `<number>` repetidos. **Formato no reconstruido**: "
        "el servidor responde `ERR_USER_BAD_REQUEST`; se devuelve el árbol de error."
    ),
)
def roster_users_info(
    body: UsersInfoRequest,
    session: Annotated[XmppSession, Depends(session_dep)],
) -> IQResponse:
    children = "".join(f"<number>{T.esc(number)}</number>" for number in body.numbers)
    return _send(session, "roster/RosterGetUsersInfoIQ", children_xml=children)


@roster_router.put(
    "/version",
    response_model=IQResponse,
    summary="Actualiza la versión del roster",
    description="`todus:users:updaterosterversion` (set) con `<roster_version>`.",
)
def roster_update_version(
    session: Annotated[XmppSession, Depends(session_dep)],
    roster_version: str = Query(description="Nueva versión del roster."),
) -> IQResponse:
    return _send(
        session,
        "roster/RosterUpdateVersionIQ",
        fields=[_field("roster_version", roster_version)],
    )


# ---------------------------------------------------------------------------
# Privacidad
# ---------------------------------------------------------------------------

privacy_router = APIRouter(
    prefix="/xmpp/sessions/{session_id}/privacy", tags=["XMPP · Privacy"]
)


@privacy_router.get(
    "",
    response_model=PrivacyResponse,
    summary="Privacidad del perfil",
    description="`todus:privacy`: visibilidad de `info`, `last` y `profile_photo`.",
)
def privacy_get(
    session: Annotated[XmppSession, Depends(session_dep)],
) -> PrivacyResponse:
    iq = _ensure_ok(_send(session, "privacy/PrivacyGetIQ"))
    return PrivacyResponse(
        session_id=session.session_id,
        settings=PrivacySettings(
            info=_lookup(iq, "info") or "",
            last=_lookup(iq, "last") or "",
            profile_photo=_lookup(iq, "profile_photo", "profilePhoto") or "",
        ),
        raw=iq.model_dump(),
    )


@privacy_router.put(
    "",
    response_model=IQResponse,
    summary="Actualiza la privacidad del perfil",
    description="`todus:privacy` (set). Solo se envían los campos indicados.",
)
def privacy_update(
    body: PrivacyUpdateRequest,
    session: Annotated[XmppSession, Depends(session_dep)],
) -> IQResponse:
    fields = [
        _field(name, value)
        for name, value in (
            ("info", body.info),
            ("last", body.last),
            ("profile_photo", body.profile_photo),
        )
        if value is not None
    ]
    if not fields:
        raise BadRequestError("indica al menos un campo de privacidad")
    return _send(session, "privacy/PrivacyUpdateIQ", fields=fields)


@privacy_router.get(
    "/groups",
    response_model=GroupPrivacyResponse,
    summary="Privacidad para añadir a grupos",
    description="`todus:group:privacy`: `who_can` y `exceptions`.",
)
def group_privacy_get(
    session: Annotated[XmppSession, Depends(session_dep)],
) -> GroupPrivacyResponse:
    iq = _ensure_ok(_send(session, "privacy/PrivacyAddGetIQ"))
    return GroupPrivacyResponse(
        session_id=session.session_id,
        privacy=GroupPrivacy(
            who_can=_lookup(iq, "who_can", "whoCan") or "",
            exceptions=_lookup(iq, "exceptions") or "",
        ),
        raw=iq.model_dump(),
    )


@privacy_router.put(
    "/groups",
    response_model=IQResponse,
    summary="Actualiza la privacidad de grupos",
    description="`todus:group:privacy` (set) con `who_can` y `exceptions`.",
)
def group_privacy_update(
    body: GroupPrivacyUpdateRequest,
    session: Annotated[XmppSession, Depends(session_dep)],
) -> IQResponse:
    fields = [_field("who_can", body.who_can)]
    if body.exceptions is not None:
        fields.append(_field("exceptions", body.exceptions))
    return _send(session, "privacy/PrivacyAddUpdateIQ", fields=fields)


# ---------------------------------------------------------------------------
# Bloqueos
# ---------------------------------------------------------------------------

blocks_router = APIRouter(
    prefix="/xmpp/sessions/{session_id}/blocks", tags=["XMPP · Blocks"]
)


def _blocked_users(iq: IQResponse) -> list[str]:
    values: list[str] = []
    for name in ("block", "user", "item"):
        for node in _walk(iq.children, name):
            attrs = node.get("attrs") or {}
            value = (
                attrs.get("username")
                or attrs.get("user")
                or attrs.get("jid")
                or node.get("text")
            )
            if value and value not in values:
                values.append(value)
    return values


@blocks_router.get(
    "",
    response_model=BlockListResponse,
    summary="Lista de bloqueados",
    description=(
        "Sin paginación usa `todus:block:get:2`; con `limit`/`offset` usa "
        "`todus:block:get:3`."
    ),
)
def blocks_list(
    session: Annotated[XmppSession, Depends(session_dep)],
    limit: int | None = Query(default=None, ge=1, le=5000),
    offset: int | None = Query(default=None, ge=0),
) -> BlockListResponse:
    if limit is None and offset is None:
        iq = _ensure_ok(_send(session, "block/GetBlockListIQ"))
    else:
        iq = _ensure_ok(
            _send(
                session,
                "block/GetBlockListPaginatedIQ",
                fields=[
                    _field("limit", limit if limit is not None else 1000),
                    _field("offset", offset if offset is not None else 0),
                ],
            )
        )
    return BlockListResponse(
        session_id=session.session_id,
        blocked=_blocked_users(iq),
        raw=iq.model_dump(),
    )


@blocks_router.post(
    "",
    response_model=BlockActionResponse,
    summary="Bloquea a un usuario",
    description="`todus:block:set` (set) con `<username>`.",
)
def block_user(
    body: BlockUserRequest,
    session: Annotated[XmppSession, Depends(session_dep)],
) -> BlockActionResponse:
    iq = _send(
        session, "block/BlockUserIQ", fields=[_field("username", body.username)]
    )
    return BlockActionResponse(
        session_id=session.session_id,
        ok=iq.type != "error",
        code=_lookup(iq, "code"),
        raw=iq.model_dump(),
    )


@blocks_router.delete(
    "/{username}",
    response_model=BlockActionResponse,
    summary="Desbloquea a un usuario",
    description="`todus:block:unset:2` (set) con `<username>`.",
)
def unblock_user(
    username: str,
    session: Annotated[XmppSession, Depends(session_dep)],
) -> BlockActionResponse:
    iq = _send(
        session, "block/UnBlockUserIQ", fields=[_field("username", username)]
    )
    return BlockActionResponse(
        session_id=session.session_id,
        ok=iq.type != "error",
        code=_lookup(iq, "code"),
        raw=iq.model_dump(),
    )


# ---------------------------------------------------------------------------
# Grupos Muclight
# ---------------------------------------------------------------------------

groups_router = APIRouter(
    prefix="/xmpp/sessions/{session_id}/groups", tags=["XMPP · Groups"]
)


def _group_info(iq: IQResponse, jid: str) -> GroupInfo:
    for node in _all_nodes(iq.children):
        raw_info = (node.get("attrs") or {}).get("info")
        if not raw_info:
            continue
        info = _b64json(raw_info)
        if not isinstance(info, dict):
            continue
        config = info.get("config") or {}
        return GroupInfo(
            jid=jid,
            room_id=jid.split("@", 1)[0],
            name=config.get("roomname"),
            subject=config.get("subject"),
            admin=info.get("admin"),
            aff_count=_int(str(info.get("aff_count"))) if info.get("aff_count") is not None else None,
            picture=config.get("picture"),
            version=config.get("version") or info.get("version"),
            config=config,
            aff=info.get("aff"),
            raw=info,
        )
    return GroupInfo(jid=jid, room_id=jid.split("@", 1)[0], raw=iq.model_dump())


def _group_info_request(session: XmppSession, jid: str) -> GroupInfo:
    uuid = jid.split("@", 1)[0]
    iq = _ensure_ok(
        _send(
            session,
            "groups/GroupInfoByIdIQ",
            fields=[_field("id", uuid)],
            to=jid,
        )
    )
    return _group_info(iq, jid)


def _members(iq: IQResponse) -> tuple[list[str], list[dict[str, Any]]]:
    users = _walk(iq.children, "user") or _walk(iq.children, "member")
    members = [node["text"] for node in users if node.get("text")]
    affiliations = [
        node.get("attrs") or {}
        for node in _walk(iq.children, "affiliation")
        if node.get("attrs")
    ]
    return members, affiliations


@groups_router.get(
    "",
    response_model=GroupListResponse,
    summary="Lista los grupos del usuario",
    description=(
        "`todus:muclight:my_mucs:2` al host MUC. Los JIDs vienen como texto de "
        "`<muc>`. Con `enrich=true` se consulta info y miembros de cada grupo."
    ),
)
def groups_list(
    session: Annotated[XmppSession, Depends(session_dep)],
    limit: int = Query(default=100, ge=1, le=1000),
    offset: int = Query(default=0, ge=0),
    enrich: bool = Query(default=False, description="Consultar info/miembros de cada grupo."),
) -> GroupListResponse:
    iq = _ensure_ok(
        _send(
            session,
            "groups/GetGroupListPaginatedIQ",
            fields=[_field("limit", limit), _field("offset", offset)],
        )
    )
    jids = [
        node["text"]
        for node in _walk(iq.children, "muc")
        if node.get("text")
    ]
    groups: list[GroupInfo] = []
    if enrich:
        for jid in jids:
            try:
                info = _group_info_request(session, jid)
                try:
                    members, _ = _members(
                        _ensure_ok(
                            _send(session, "groups/GroupMembersIQ", to=jid)
                        )
                    )
                    info.aff_count = len(members)
                except GatewayError:
                    pass
                groups.append(info)
            except GatewayError:
                groups.append(GroupInfo(jid=jid, room_id=jid.split("@", 1)[0]))
    return GroupListResponse(
        session_id=session.session_id,
        group_jids=jids,
        groups=groups,
        limit=limit,
        offset=offset,
    )


@groups_router.get(
    "/info",
    response_model=GroupInfo,
    summary="Información de un grupo por ID",
    description=(
        "`td:g:info_by_id` con `<id>` enviado a la JID de la sala. La respuesta "
        "trae un atributo `info` en base64 con el JSON de configuración."
    ),
)
def group_info_by_id(
    session: Annotated[XmppSession, Depends(session_dep)],
    group_id: str = Query(description="UUID/localpart o JID completo del grupo."),
    jid: str | None = Query(default=None, description="JID de la sala (opcional)."),
) -> GroupInfo:
    room = jid or _room_jid(group_id)
    return _group_info_request(session, room)


@groups_router.post(
    "/info-by-link",
    response_model=IQResponse,
    summary="Información de un grupo por enlace",
    description=(
        "`td:g:info_by_link` (set) al host MUC con `<link>`. Verificado en vivo: el "
        "servidor responde `BAD_REQUEST` con todos los payloads probados."
    ),
)
def group_info_by_link(
    body: GroupInfoByLinkRequest,
    session: Annotated[XmppSession, Depends(session_dep)],
) -> IQResponse:
    return _send(
        session,
        "groups/GroupInfoIQByLink",
        fields=[_field("link", body.link)],
        to=body.jid or get_settings().muc_service,
    )


@groups_router.get(
    "/{jid}/members",
    response_model=GroupMembersResponse,
    summary="Miembros de un grupo",
    description=(
        "`<query xmlns='x11'/>` a la JID de la sala. Los miembros vienen como "
        "`<user>` con el JID en el texto."
    ),
)
def group_members(
    jid: str,
    session: Annotated[XmppSession, Depends(session_dep)],
) -> GroupMembersResponse:
    room = _room_jid(jid)
    iq = _ensure_ok(_send(session, "groups/GroupMembersIQ", to=room))
    members, affiliations = _members(iq)
    return GroupMembersResponse(
        session_id=session.session_id,
        jid=room,
        members=members,
        affiliations=affiliations,
        raw=iq.model_dump(),
    )


@groups_router.post(
    "/join",
    response_model=GroupActionResponse,
    summary="Unirse a un grupo por enlace",
    description=(
        "`td:g:join` (set) al host MUC con `<link>`. Debe usarse type=set; con "
        "type=get el servidor responde `bad-request`."
    ),
)
def group_join(
    body: GroupJoinRequest,
    session: Annotated[XmppSession, Depends(session_dep)],
) -> GroupActionResponse:
    iq = _send(
        session,
        "groups/JoinGroupIQ",
        fields=[_field("link", body.link)],
        to=body.jid or get_settings().muc_service,
    )
    return GroupActionResponse(
        session_id=session.session_id,
        ok=iq.type != "error",
        raw=iq.model_dump(),
    )


@groups_router.post(
    "/{jid}/leave",
    response_model=GroupActionResponse,
    summary="Abandonar un grupo",
    description="`x13` (set) a la JID de la sala.",
)
def group_leave(
    jid: str,
    session: Annotated[XmppSession, Depends(session_dep)],
) -> GroupActionResponse:
    iq = _send(session, "groups/LeaveGroupIQ", to=_room_jid(jid))
    return GroupActionResponse(
        session_id=session.session_id,
        ok=iq.type != "error",
        raw=iq.model_dump(),
    )


@groups_router.post(
    "",
    response_model=IQResponse,
    summary="Crear un grupo",
    description=(
        "`x16` (set) al host MUC. Construye `<roomname>`, `<subject>`, "
        "`<occupant>` por JID y la configuración extra."
    ),
)
def group_create(
    body: GroupCreateRequest,
    session: Annotated[XmppSession, Depends(session_dep)],
) -> IQResponse:
    parts = [f"<roomname>{T.esc(body.name)}</roomname>"]
    if body.subject:
        parts.append(f"<subject>{T.esc(body.subject)}</subject>")
    for occupant in body.occupants:
        parts.append(f"<occupant>{T.esc(occupant)}</occupant>")
    for key, value in body.config.items():
        parts.append(f"<{T.esc(key)}>{T.esc(value)}</{T.esc(key)}>")
    return _send(
        session,
        "groups/CreateGroupIQ",
        children_xml="".join(parts),
        to=get_settings().muc_service,
    )


@groups_router.post(
    "/members",
    response_model=GroupActionResponse,
    summary="Añadir miembros a un grupo",
    description=(
        "`td:g:add_occupant` (set) a la sala con `<jid>` y un `<member>` por JID."
    ),
)
def group_add_members(
    body: GroupAddMembersRequest,
    session: Annotated[XmppSession, Depends(session_dep)],
) -> GroupActionResponse:
    children = f"<jid>{T.esc(body.jid)}</jid>" + "".join(
        f"<member>{T.esc(member)}</member>" for member in body.members
    )
    iq = _send(
        session,
        "groups/AddGroupMembersIQ",
        children_xml=children,
        to=_room_jid(body.jid),
    )
    return GroupActionResponse(
        session_id=session.session_id,
        ok=iq.type != "error",
        raw=iq.model_dump(),
    )


@groups_router.post(
    "/members/expel",
    response_model=IQResponse,
    summary="Expulsar miembros de un grupo",
    description=(
        "`x11` (set) a la sala con `<affiliation jid='…' affiliation='none'/>` por "
        "miembro."
    ),
)
def group_expel(
    body: GroupExpelRequest,
    session: Annotated[XmppSession, Depends(session_dep)],
) -> IQResponse:
    children = "".join(
        f'<affiliation jid="{T.esc(member)}" affiliation="none"/>'
        for member in body.members
    )
    return _send(
        session,
        "groups/ExpelMemberFromGroupIQ",
        children_xml=children,
        to=_room_jid(body.jid),
    )


@groups_router.post(
    "/promote",
    response_model=IQResponse,
    summary="Promover a administrador de grupo",
    description="`td:g:promote` (set) con `<jid>` y `<member>`.",
)
def group_promote(
    body: GroupAdminRequest,
    session: Annotated[XmppSession, Depends(session_dep)],
) -> IQResponse:
    return _send(
        session,
        "groups/PromoteGroupAdminIQ",
        fields=[_field("jid", body.jid), _field("member", body.member)],
        to=_room_jid(body.jid),
    )


@groups_router.post(
    "/demote",
    response_model=IQResponse,
    summary="Degradar a administrador de grupo",
    description="`td:g:demote` (set) con `<jid>` y `<admin>`.",
)
def group_demote(
    body: GroupAdminRequest,
    session: Annotated[XmppSession, Depends(session_dep)],
) -> IQResponse:
    return _send(
        session,
        "groups/DemoteGroupAdminIQ",
        fields=[_field("jid", body.jid), _field("admin", body.member)],
        to=_room_jid(body.jid),
    )


@groups_router.get(
    "/{jid}/link",
    response_model=GroupLinkResponse,
    summary="Enlace de un grupo",
    description="`x14` (get) a la JID de la sala.",
)
def group_link(
    jid: str,
    session: Annotated[XmppSession, Depends(session_dep)],
) -> GroupLinkResponse:
    room = _room_jid(jid)
    iq = _ensure_ok(_send(session, "groups/GroupGetLinkIQ", to=room))
    return GroupLinkResponse(
        session_id=session.session_id,
        jid=room,
        link=_lookup(iq, "link", "url"),
        raw=iq.model_dump(),
    )


@groups_router.put(
    "/{jid}/link",
    response_model=IQResponse,
    summary="Fijar el enlace de un grupo",
    description="`x14` (set) a la sala con `<link>`.",
)
def group_set_link(
    jid: str,
    body: GroupSetLinkRequest,
    session: Annotated[XmppSession, Depends(session_dep)],
) -> IQResponse:
    return _send(
        session,
        "groups/GroupSetLinkIQ",
        fields=[_field("link", body.link)],
        to=_room_jid(jid),
    )


@groups_router.put(
    "/{jid}/config",
    response_model=IQResponse,
    summary="Cambiar la configuración de un grupo",
    description="`x10` (set) a la sala con un elemento por clave de configuración.",
)
def group_config(
    jid: str,
    body: GroupConfigRequest,
    session: Annotated[XmppSession, Depends(session_dep)],
) -> IQResponse:
    children = "".join(
        f"<{T.esc(key)}>{T.esc(value)}</{T.esc(key)}>"
        for key, value in body.config.items()
    )
    return _send(
        session,
        "groups/ChangeGroupConfigsIQ",
        children_xml=children,
        to=_room_jid(jid),
    )


# ---------------------------------------------------------------------------
# Estados
# ---------------------------------------------------------------------------

status_router = APIRouter(
    prefix="/xmpp/sessions/{session_id}/status", tags=["XMPP · Status"]
)


@status_router.post(
    "",
    response_model=IQResponse,
    summary="Publica un estado",
    description="`td:status:publish` (set) con `<content>`.",
)
def status_publish(
    body: StatusPublishRequest,
    session: Annotated[XmppSession, Depends(session_dep)],
) -> IQResponse:
    return _send(
        session, "status/PublishStatusIQ", fields=[_field("content", body.content)]
    )


@status_router.delete(
    "/{status_id}",
    response_model=IQResponse,
    summary="Borra un estado",
    description="`td:status:delete` (set) con `<id>`.",
)
def status_delete(
    status_id: str,
    session: Annotated[XmppSession, Depends(session_dep)],
) -> IQResponse:
    return _send(
        session,
        "status/DeleteStatusIQ",
        children_xml=f"<id>{T.esc(status_id)}</id>",
    )


@status_router.get(
    "/{uid}",
    response_model=StatusResponse,
    summary="Estado de un usuario",
    description=(
        "`td:status:get` con `<uid>` (JID completo). El módulo no está desplegado: "
        "responde 503; usa `/iq` para forzar el envío."
    ),
)
def status_get(
    uid: str,
    session: Annotated[XmppSession, Depends(session_dep)],
) -> StatusResponse:
    _ensure_available("status/GetStatusIQ")
    iq = _ensure_ok(
        _send(session, "status/GetStatusIQ", fields=[_field("uid", _as_jid(uid))])
    )
    return StatusResponse(
        session_id=session.session_id,
        content=_lookup(iq, "jsonStatusContent", "content"),
        raw=iq.model_dump(),
    )


@status_router.get(
    "/followers/{uid}",
    response_model=FollowersResponse,
    summary="Seguidores de un usuario",
    description=(
        "`td:status:followers` con `<uid>`, `<limit>` y `<offset>`. El módulo no "
        "está desplegado: responde 503; usa `/iq` para forzar el envío."
    ),
)
def status_followers(
    uid: str,
    session: Annotated[XmppSession, Depends(session_dep)],
    limit: int = Query(default=100, ge=1, le=1000),
    offset: int = Query(default=0, ge=0),
) -> FollowersResponse:
    _ensure_available("status/GetFollowersIQ")
    iq = _ensure_ok(
        _send(
            session,
            "status/GetFollowersIQ",
            fields=[
                _field("uid", _as_jid(uid)),
                _field("limit", limit),
                _field("offset", offset),
            ],
        )
    )
    followers = [
        node.get("text") or (node.get("attrs") or {}).get("uid")
        for node in _nodes(iq, "follower", "user", "item")
        if node.get("text") or (node.get("attrs") or {}).get("uid")
    ]
    return FollowersResponse(
        session_id=session.session_id,
        uid=uid,
        followers=followers,
        limit=limit,
        offset=offset,
        raw=iq.model_dump(),
    )


@status_router.get(
    "/following/{uid}",
    response_model=FollowingResponse,
    summary="Seguidos de un usuario",
    description=(
        "`td:status:following` con `<uid>`, `<limit>` y `<offset>`. El módulo no "
        "está desplegado: responde 503; usa `/iq` para forzar el envío."
    ),
)
def status_following(
    uid: str,
    session: Annotated[XmppSession, Depends(session_dep)],
    limit: int = Query(default=100, ge=1, le=1000),
    offset: int = Query(default=0, ge=0),
) -> FollowingResponse:
    _ensure_available("status/GetFollowingIQ")
    iq = _ensure_ok(
        _send(
            session,
            "status/GetFollowingIQ",
            fields=[
                _field("uid", _as_jid(uid)),
                _field("limit", limit),
                _field("offset", offset),
            ],
        )
    )
    following = [
        node.get("text") or (node.get("attrs") or {}).get("uid")
        for node in _nodes(iq, "following", "user", "item")
        if node.get("text") or (node.get("attrs") or {}).get("uid")
    ]
    return FollowingResponse(
        session_id=session.session_id,
        uid=uid,
        following=following,
        limit=limit,
        offset=offset,
        raw=iq.model_dump(),
    )


@status_router.get(
    "/follow/{uid}",
    response_model=FollowInfoResponse,
    summary="Información de seguimiento",
    description="`td:status:follower:info` con `<uid>`.",
)
def status_follow_info(
    uid: str,
    session: Annotated[XmppSession, Depends(session_dep)],
) -> FollowInfoResponse:
    iq = _ensure_ok(
        _send(session, "status/GetFollowInfoIQ", fields=[_field("uid", _as_jid(uid))])
    )
    return FollowInfoResponse(
        session_id=session.session_id,
        state=_lookup(iq, "state"),
        follows_count=_int(_lookup(iq, "followsCount", "follows_count")),
        raw=iq.model_dump(),
    )


@status_router.post(
    "/follow/{uid}",
    response_model=IQResponse,
    summary="Seguir a un usuario",
    description="`td:status:follow` (set) con `<uid>`.",
)
def status_follow(
    uid: str,
    session: Annotated[XmppSession, Depends(session_dep)],
) -> IQResponse:
    return _send(session, "status/FollowIQ", fields=[_field("uid", _as_jid(uid))])


@status_router.post(
    "/unfollow/{uid}",
    response_model=IQResponse,
    summary="Dejar de seguir a un usuario",
    description="`td:status:unfollow` (set) con `<uid>`.",
)
def status_unfollow(
    uid: str,
    session: Annotated[XmppSession, Depends(session_dep)],
) -> IQResponse:
    return _send(session, "status/UnFollowIQ", fields=[_field("uid", _as_jid(uid))])


# ---------------------------------------------------------------------------
# Cercanía
# ---------------------------------------------------------------------------

near_router = APIRouter(
    prefix="/xmpp/sessions/{session_id}/near", tags=["XMPP · Near"]
)


@near_router.get(
    "/status",
    response_model=NearStatusResponse,
    summary="Estado de cercanía",
    description="`tnearp:status:get`.",
)
def near_status(
    session: Annotated[XmppSession, Depends(session_dep)],
) -> NearStatusResponse:
    iq = _ensure_ok(_send(session, "near/NearGetStatusIQ"))
    return NearStatusResponse(
        session_id=session.session_id,
        is_show_in=_lookup(iq, "is_show_in", "isShowIn") or "0",
        raw=iq.model_dump(),
    )


@near_router.post(
    "/location",
    response_model=IQResponse,
    summary="Publica la ubicación de cercanía",
    description="`tnearp:loc:set` (set) con `<lat>` y `<lon>`.",
)
def near_set(
    body: NearSetRequest,
    session: Annotated[XmppSession, Depends(session_dep)],
) -> IQResponse:
    return _send(
        session,
        "near/NearSetIQ",
        fields=[_field("lat", body.lat), _field("lon", body.lon)],
    )


@near_router.post(
    "/hide",
    response_model=NearHideResponse,
    summary="Oculta la ubicación de cercanía",
    description="`tnearp:loc:hide` (set).",
)
def near_hide(
    session: Annotated[XmppSession, Depends(session_dep)],
) -> NearHideResponse:
    iq = _send(session, "near/NearHideIQ")
    return NearHideResponse(
        session_id=session.session_id,
        ok=iq.type != "error",
        code=_lookup(iq, "code"),
        raw=iq.model_dump(),
    )


@near_router.get(
    "/people",
    response_model=PeopleNearResponse,
    summary="Personas cercanas",
    description="`tnearp:find` con `<limit>` y `<offset>`.",
)
def near_people(
    session: Annotated[XmppSession, Depends(session_dep)],
    limit: int = Query(default=50, ge=1, le=500),
    offset: int = Query(default=0, ge=0),
) -> PeopleNearResponse:
    iq = _ensure_ok(
        _send(
            session,
            "near/PeopleNearIQ",
            fields=[_field("limit", limit), _field("offset", offset)],
        )
    )
    users: list[NearUser] = []
    for node in _nodes(iq, "user", "item", "person"):
        attrs = node.get("attrs") or {}
        users.append(
            NearUser(
                uid=attrs.get("uid") or attrs.get("username"),
                nickname=attrs.get("nickname") or attrs.get("name"),
                distance=attrs.get("distance"),
                lat=attrs.get("lat"),
                lon=attrs.get("lon"),
                raw=attrs,
            )
        )
    return PeopleNearResponse(
        session_id=session.session_id, users=users, raw=iq.model_dump()
    )


# ---------------------------------------------------------------------------
# Última conexión
# ---------------------------------------------------------------------------

last_router = APIRouter(
    prefix="/xmpp/sessions/{session_id}/last", tags=["XMPP · Last"]
)


@last_router.get(
    "",
    response_model=LastResponse,
    summary="Última conexión",
    description="`todus:last:2` con `<uid>` opcional (JID completo).",
)
def last_get(
    session: Annotated[XmppSession, Depends(session_dep)],
    uid: str | None = Query(default=None, description="Usuario o JID completo."),
) -> LastResponse:
    fields = [_field("uid", _as_jid(uid))] if uid else []
    iq = _ensure_ok(_send(session, "last/LastIQ", fields=fields))
    return LastResponse(
        session_id=session.session_id,
        last=_lookup(iq, "last") or "0",
        raw=iq.model_dump(),
    )


# ---------------------------------------------------------------------------
# Offline
# ---------------------------------------------------------------------------

offline_router = APIRouter(
    prefix="/xmpp/sessions/{session_id}/offline", tags=["XMPP · Offline"]
)


@offline_router.get(
    "",
    response_model=IQResponse,
    summary="Mensajes offline",
    description=(
        "`t:offline`. Puede comportarse como long-poll: sin mensajes no responde "
        "hasta agotar el timeout del IQ (502 IQ_ERROR)."
    ),
)
def offline_get(
    session: Annotated[XmppSession, Depends(session_dep)],
    timeout: float | None = Query(default=None, ge=1, le=120),
) -> IQResponse:
    return _send(session, "offline/GetOfflineIQ", timeout=timeout)


@offline_router.post(
    "/delete",
    response_model=IQResponse,
    summary="Confirma/elimina un mensaje offline",
    description="`t:offline:del` (set) con `<id>`.",
)
def offline_delete(
    body: OfflineDeleteRequest,
    session: Annotated[XmppSession, Depends(session_dep)],
) -> IQResponse:
    return _send(
        session,
        "offline/SendOfflineIdIQ",
        children_xml=f"<id>{T.esc(body.message_id)}</id>",
    )


# ---------------------------------------------------------------------------
# Llamadas
# ---------------------------------------------------------------------------

calls_router = APIRouter(
    prefix="/xmpp/sessions/{session_id}/calls", tags=["XMPP · Calls"]
)


@calls_router.get(
    "/turn",
    response_model=TurnCredentialsResponse,
    summary="Credenciales TURN",
    description="`todus:turn:cred`.",
)
def calls_turn(
    session: Annotated[XmppSession, Depends(session_dep)],
) -> TurnCredentialsResponse:
    iq = _ensure_ok(_send(session, "call/GetCredentialsIQ"))
    credentials = None
    for name in ("turnCredentials", "credentials", "turn"):
        credentials = _lookup(iq, name)
        if credentials:
            break
    return TurnCredentialsResponse(
        session_id=session.session_id,
        credentials=credentials,
        raw=iq.model_dump(),
    )


@calls_router.post(
    "/status",
    response_model=CallStatusResponse,
    summary="Notifica el estado de una llamada",
    description="`todus:call:status` (set) con fromUser/toUser/status/content.",
)
def calls_status(
    body: CallStatusRequest,
    session: Annotated[XmppSession, Depends(session_dep)],
) -> CallStatusResponse:
    iq = _send(
        session,
        "call/CallStatusIQ",
        fields=[
            _field("fromUser", body.from_user),
            _field("toUser", body.to_user),
            _field("status", body.status),
            _field("content", body.content),
        ],
    )
    return CallStatusResponse(
        session_id=session.session_id,
        ok=iq.type != "error",
        raw=iq.model_dump(),
    )


# ---------------------------------------------------------------------------
# S3
# ---------------------------------------------------------------------------

s3_router = APIRouter(prefix="/xmpp/sessions/{session_id}/s3", tags=["XMPP · S3"])


@s3_router.post(
    "/put-url",
    response_model=PresignedUrlResponse,
    summary="Pide una URL prefirmada de subida",
    description=(
        "`todus:purl` (set) con `<du>`, `<url>`, `<size>`, `<room>`, "
        "`<persistent>`, `<server>` y `<type>`."
    ),
)
def s3_put_url(
    body: PutUrlRequest,
    session: Annotated[XmppSession, Depends(session_dep)],
) -> PresignedUrlResponse:
    iq = _ensure_ok(
        _send(
            session,
            "s3/PutUrlIQ",
            fields=[
                _field("du", body.du),
                _field("url", body.url),
                _field("size", body.size),
                _field("room", body.room),
                _field("persistent", "true" if body.persistent else "false"),
                _field("server", body.server),
                _field("type", body.file_type),
            ],
        )
    )
    return PresignedUrlResponse(
        session_id=session.session_id,
        put=_lookup(iq, "put"),
        get=_lookup(iq, "get"),
        raw=iq.model_dump(),
    )


@s3_router.post(
    "/get-url",
    response_model=GetUrlResponse,
    summary="Resuelve una URL de descarga",
    description="`todus:gurl` (set) con `<du>` y `<url>`.",
)
def s3_get_url(
    body: GetUrlRequest,
    session: Annotated[XmppSession, Depends(session_dep)],
) -> GetUrlResponse:
    iq = _ensure_ok(
        _send(
            session,
            "s3/GetUrlIQ",
            fields=[_field("du", body.du), _field("url", body.url)],
        )
    )
    return GetUrlResponse(
        session_id=session.session_id,
        url=_lookup(iq, "url"),
        status=_lookup(iq, "status"),
        raw=iq.model_dump(),
    )


# ---------------------------------------------------------------------------
# Canales (servicio no desplegado)
# ---------------------------------------------------------------------------

channels_router = APIRouter(
    prefix="/xmpp/sessions/{session_id}/channels", tags=["XMPP · Channels"]
)


@channels_router.get(
    "",
    response_model=ChannelListResponse,
    summary="Lista de canales",
    description="`todus:ch:my_channels` o `:2` con paginación. **Servicio no desplegado**.",
)
def channels_list(
    session: Annotated[XmppSession, Depends(session_dep)],
    limit: int | None = Query(default=None, ge=1, le=1000),
    offset: int | None = Query(default=None, ge=0),
) -> ChannelListResponse:
    if limit is None and offset is None:
        _ensure_available("channels/GetChannelListIQ")
        iq = _send(session, "channels/GetChannelListIQ")
    else:
        _ensure_available("channels/GetChannelListPaginatedIQ")
        iq = _send(
            session,
            "channels/GetChannelListPaginatedIQ",
            fields=[
                _field("limit", limit if limit is not None else 100),
                _field("offset", offset if offset is not None else 0),
            ],
        )
    channels: list[str] = []
    for node in _walk(iq.children, "channel"):
        text = node.get("text")
        if text:
            channels.append(text)
            continue
        ch_id = (node.get("attrs") or {}).get("chId")
        if ch_id:
            channels.append(str(ch_id))
    return ChannelListResponse(
        session_id=session.session_id, channels=channels, raw=iq.model_dump()
    )


@channels_router.get(
    "/info",
    response_model=IQResponse,
    summary="Información de un canal",
    description=(
        "`todus:ch:info:id` con `<channel>` o `todus:ch:info:link:v2` con `<link>`. "
        "**Servicio no desplegado**."
    ),
)
def channel_info(
    session: Annotated[XmppSession, Depends(session_dep)],
    channel: str | None = Query(default=None),
    link: str | None = Query(default=None),
) -> IQResponse:
    if channel:
        _ensure_available("channels/ChannelInfoIQById")
        return _send(
            session, "channels/ChannelInfoIQById", fields=[_field("channel", channel)]
        )
    if link:
        _ensure_available("channels/ChannelInfoIQByLink")
        return _send(
            session, "channels/ChannelInfoIQByLink", fields=[_field("link", link)]
        )
    raise BadRequestError("indica `channel` o `link`")


@channels_router.post(
    "",
    response_model=IQResponse,
    summary="Crea un canal",
    description="`todus:ch:create` (set) con `<channel>` y `<config>`. **No desplegado**.",
)
def channel_create(
    body: ChannelCreateRequest,
    session: Annotated[XmppSession, Depends(session_dep)],
) -> IQResponse:
    _ensure_available("channels/CreateChannelIQ")
    children = f"<channel>{T.esc(body.channel)}</channel>"
    if body.config:
        children += f"<config>{T.esc(body.config)}</config>"
    return _send(session, "channels/CreateChannelIQ", children_xml=children)


@channels_router.post(
    "/publish",
    response_model=IQResponse,
    summary="Publica en un canal",
    description="`todus:ch:publish` (set) con `<publ>` y `<link>`. **No desplegado**.",
)
def channel_publish(
    body: ChannelPublishRequest,
    session: Annotated[XmppSession, Depends(session_dep)],
) -> IQResponse:
    _ensure_available("channels/PublishToChannelIQ")
    return _send(
        session,
        "channels/PublishToChannelIQ",
        fields=[_field("publ", body.publ), _field("link", body.link)],
    )


@channels_router.post(
    "/subscribe",
    response_model=IQResponse,
    summary="Se suscribe a un canal",
    description="`todus:ch:subscribe` (set) con `<link>`. **No desplegado**.",
)
def channel_subscribe(
    body: ChannelSubscribeRequest,
    session: Annotated[XmppSession, Depends(session_dep)],
) -> IQResponse:
    _ensure_available("channels/SubscribeToChannelIQ")
    return _send(
        session, "channels/SubscribeToChannelIQ", fields=[_field("link", body.link)]
    )


@channels_router.post(
    "/leave",
    response_model=IQResponse,
    summary="Abandona un canal",
    description="`todus:ch:leave` (set) con `<channel>`. **No desplegado**.",
)
def channel_leave(
    body: ChannelLeaveRequest,
    session: Annotated[XmppSession, Depends(session_dep)],
) -> IQResponse:
    _ensure_available("channels/LeaveChannelIQ")
    return _send(
        session, "channels/LeaveChannelIQ", fields=[_field("channel", body.channel)]
    )


@channels_router.get(
    "/{channel}/admins",
    response_model=IQResponse,
    summary="Administradores de un canal",
    description="`todus:ch:getadmins` con `<channel>`. **No desplegado**.",
)
def channel_admins(
    channel: str,
    session: Annotated[XmppSession, Depends(session_dep)],
) -> IQResponse:
    _ensure_available("channels/GetChannelAdminsIQ")
    return _send(
        session, "channels/GetChannelAdminsIQ", fields=[_field("channel", channel)]
    )


@channels_router.get(
    "/{channel}/subscribers",
    response_model=IQResponse,
    summary="Suscriptores de un canal",
    description="`todus:ch:getsubscribers:2` con channel/limit/offset. **No desplegado**.",
)
def channel_subscribers(
    channel: str,
    session: Annotated[XmppSession, Depends(session_dep)],
    limit: int = Query(default=100, ge=1, le=1000),
    offset: int = Query(default=0, ge=0),
) -> IQResponse:
    _ensure_available("channels/GetChannelSubscribersIQ")
    return _send(
        session,
        "channels/GetChannelSubscribersIQ",
        fields=[
            _field("channel", channel),
            _field("limit", limit),
            _field("offset", offset),
        ],
    )


@channels_router.get(
    "/{channel}/publications",
    response_model=IQResponse,
    summary="Publicaciones de un canal",
    description="`todus:ch:getpub` con channel/last_id/limit. **No desplegado**.",
)
def channel_publications(
    channel: str,
    session: Annotated[XmppSession, Depends(session_dep)],
    last_id: str | None = Query(default=None),
    limit: int = Query(default=50, ge=1, le=500),
) -> IQResponse:
    _ensure_available("channels/GetPublicationsChannelIQ")
    fields = [_field("channel", channel)]
    if last_id:
        fields.append(_field("last_id", last_id))
    fields.append(_field("limit", limit))
    return _send(session, "channels/GetPublicationsChannelIQ", fields=fields)


# ---------------------------------------------------------------------------
# Versión
# ---------------------------------------------------------------------------

version_router = APIRouter(
    prefix="/xmpp/sessions/{session_id}/version", tags=["XMPP · Version"]
)


@version_router.get(
    "",
    response_model=UpdateInfoResponse,
    summary="Información de actualización",
    description="`todus:version:getupdateinfo`.",
)
def version_info(
    session: Annotated[XmppSession, Depends(session_dep)],
) -> UpdateInfoResponse:
    iq = _ensure_ok(_send(session, "version/GetUpdateInfoIQ"))
    return UpdateInfoResponse(
        session_id=session.session_id,
        package_name=_lookup(iq, "packageName", "pn"),
        version_name=_lookup(iq, "versionName", "vn"),
        version_code=_int(_lookup(iq, "versionCode", "vc")),
        min_required_version_code=_int(
            _lookup(iq, "minRequiredVersionCode", "min_required_vc")
        ),
        published_at=_int(_lookup(iq, "publishedAt", "pa")),
        download_url=_lookup(iq, "downloadUrl", "url"),
        raw=iq.model_dump(),
    )


ROUTERS = [
    generic_router,
    roster_router,
    privacy_router,
    blocks_router,
    groups_router,
    status_router,
    near_router,
    last_router,
    offline_router,
    calls_router,
    s3_router,
    channels_router,
    version_router,
]
