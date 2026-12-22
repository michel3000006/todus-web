"""Rutas de grupos Muclight del BFF."""
from __future__ import annotations

import base64
import binascii
import json
import logging
import xml.etree.ElementTree as ET
from datetime import UTC, datetime
from typing import Annotated, Any, Literal
from xml.sax.saxutils import escape

from fastapi import APIRouter, Depends, Query, Response

from ..config import get_settings
from .dependencies import AccountContext, get_account
from .dto import (
    GroupActionResponse,
    GroupAdminRequest,
    GroupConfigRequest,
    GroupCreateRequest,
    GroupDTO,
    GroupInfoByLinkRequest,
    GroupJoinRequest,
    GroupLinkResponse,
    GroupLinkSetRequest,
    GroupMemberDTO,
    GroupMembersListResponse,
    GroupMembersRequest,
    PaginatedGroups,
)
from .errors import BadRequestError, BffError, UpstreamError
from .profiles import fetch_users_info, normalize_username, presence_for
from .session_manager import AccountRuntime

logger = logging.getLogger(__name__)

router = APIRouter(prefix='/groups', tags=['Web · Grupos'])

GroupRole = Literal['owner', 'admin', 'member', 'none']

ENRICH_BATCH_SIZE = 20


def _now() -> str:
    return datetime.now(UTC).isoformat(timespec='milliseconds').replace('+00:00', 'Z')


def _local(tag: Any) -> str:
    return tag.rsplit('}', 1)[-1] if isinstance(tag, str) else ''


def _room_jid(value: str) -> str:
    clean = value.strip()
    if not clean:
        raise BadRequestError('El JID del grupo no es válido.')
    if '@' in clean:
        return clean
    return f'{clean}@{get_settings().muc_service}'


def _user_jid(value: str) -> str:
    clean = value.strip()
    if not clean:
        raise BadRequestError('El JID del usuario no es válido.')
    if '@' in clean:
        return clean
    return f'{clean}@{get_settings().domain}'


def _text(root: ET.Element, *names: str) -> str | None:
    for node in root.iter():
        if _local(node.tag) not in names:
            continue
        text = (node.text or '').strip()
        if text:
            return text
        for attr in ('jid', 'room', 'id', 'value', 'link', 'url'):
            value = node.get(attr)
            if value:
                return value.strip()
    return None


def _attr(root: ET.Element, *names: str) -> str | None:
    for name in names:
        value = root.get(name)
        if value and value.strip():
            return value.strip()
    return None


def _error_info(root: ET.Element) -> dict[str, str] | None:
    if root.get('type') != 'error' and not any(
        _local(node.tag) == 'error' for node in root.iter()
    ):
        return None
    condition: str | None = None
    code: str | None = None
    text: str | None = None
    for error in (node for node in root.iter() if _local(node.tag) == 'error'):
        for child in error:
            local = _local(child.tag)
            if local == 'text':
                if child.text and not text:
                    text = child.text.strip()
                continue
            if local == 'code':
                if child.text and not code:
                    code = child.text.strip()
                continue
            if condition is None and local:
                condition = local
                if child.get('code'):
                    code = child.get('code')
        if error.get('code') and not code:
            code = error.get('code')
    for node in root.iter():
        if node.get('code') and not code:
            code = node.get('code')
        local = _local(node.tag)
        if local in ('text',) and node.text and not text:
            text = node.text.strip()
    if condition is None:
        for child in root:
            local = _local(child.tag)
            if local and local not in ('error', 'query'):
                condition = local
                break
    info: dict[str, str] = {}
    if condition:
        info['condition'] = condition
    if code:
        info['code'] = code
    if text:
        info['text'] = text
    return info


def _raise_group_error(root: ET.Element) -> None:
    info = _error_info(root)
    if info is None:
        return
    raw_reason = ' '.join(info.values()).lower().replace('_', '-')
    if 'forbidden' in raw_reason or info.get('code') == '403':
        raise BffError(
            'No tienes permiso para realizar esta acción en el grupo.',
            code='FORBIDDEN',
            status_code=403,
            details={'reason': 'forbidden'},
        )
    if 'bad-request' in raw_reason or 'bad request' in raw_reason:
        reason = 'BAD_REQUEST'
    elif 'not-found' in raw_reason or 'item-not-found' in raw_reason:
        reason = 'NOT_FOUND'
    elif 'not-allowed' in raw_reason:
        reason = 'NOT_ALLOWED'
    elif 'service-unavailable' in raw_reason or 'feature-not-implemented' in raw_reason:
        reason = 'UNAVAILABLE'
    else:
        reason = (info.get('condition') or info.get('code') or 'UPSTREAM_ERROR').upper()
    raise UpstreamError(
        'El servidor de ToDus rechazó la operación del grupo.',
        details={'reason': reason, 'upstream': info},
    )


def _request(
    session: Any,
    payload: str,
    *,
    iq_type: str,
    to: str,
    action: str,
) -> ET.Element:
    settings = get_settings()
    try:
        root = session.request_iq(
            payload,
            iq_type=iq_type,
            to=to,
            timeout=settings.iq_timeout,
        )
    except Exception as exc:
        raise UpstreamError(
            f'No se pudo {action}.',
            details={'upstream': type(exc).__name__},
        ) from exc
    if not isinstance(root, ET.Element):
        raise UpstreamError(
            f'No se pudo {action}.',
            details={'reason': 'INVALID_RESPONSE'},
        )
    _raise_group_error(root)
    return root


def _b64json(raw: str) -> Any:
    value = raw.strip()
    value += '=' * (-len(value) % 4)
    try:
        return json.loads(base64.b64decode(value).decode('utf-8'))
    except (ValueError, UnicodeDecodeError, binascii.Error):
        return None


def _role_from_affiliation(value: str | None) -> GroupRole:
    clean = (value or '').strip().lower()
    if clean == 'owner':
        return 'owner'
    if clean in ('admin', 'moderator'):
        return 'admin'
    if clean in ('member', 'participant', 'occupant'):
        return 'member'
    return 'none'


def _extract_group_jids(root: ET.Element) -> list[str]:
    seen: set[str] = set()
    jids: list[str] = []
    for node in root.iter():
        if _local(node.tag) not in ('muc', 'room', 'group'):
            continue
        jid = (
            (node.text or '').strip()
            or (node.get('jid') or '').strip()
            or (node.get('room') or '').strip()
        )
        if not jid:
            continue
        if '@' not in jid:
            jid = f'{jid}@{get_settings().muc_service}'
        if jid not in seen:
            seen.add(jid)
            jids.append(jid)
    return jids


def _basic_group(jid: str) -> GroupDTO:
    return GroupDTO(
        jid=jid,
        name=jid.split('@', 1)[0],
        is_member=True,
        role='member',
        updated_at=_now(),
    )


def _group_from_info(jid: str, root: ET.Element) -> GroupDTO:
    decoded: dict[str, Any] = {}
    for node in root.iter():
        raw_info = node.get('info')
        if not raw_info:
            continue
        candidate = _b64json(raw_info)
        if isinstance(candidate, dict):
            decoded = candidate
            break
    raw_config = decoded.get('config')
    config: dict[str, Any] | None = raw_config if isinstance(raw_config, dict) else None
    raw_aff = decoded.get('aff')
    affiliation: str | None = None
    if isinstance(raw_aff, str):
        affiliation = raw_aff
    elif isinstance(raw_aff, dict):
        value = raw_aff.get('affiliation') or raw_aff.get('role')
        if isinstance(value, str):
            affiliation = value
    if affiliation is None:
        affiliation = _attr(root, 'affiliation', 'role')
    if affiliation is not None:
        role: GroupRole = _role_from_affiliation(affiliation)
    elif decoded:
        role = 'member'
    else:
        role = 'member'
    is_member = role != 'none'

    def _str_value(*values: Any) -> str | None:
        for value in values:
            if isinstance(value, str) and value.strip():
                return value.strip()
        return None

    name = _str_value(
        config.get('roomname') if config else None,
        decoded.get('name'),
        _attr(root, 'name', 'roomname'),
        _text(root, 'roomname', 'name'),
    ) or jid.split('@', 1)[0]
    subject = _str_value(
        config.get('subject') if config else None,
        decoded.get('subject'),
        _attr(root, 'subject'),
        _text(root, 'subject'),
    )
    description = _str_value(
        config.get('description') if config else None,
        decoded.get('description'),
        _attr(root, 'description'),
        _text(root, 'description'),
    )
    picture = _str_value(
        config.get('picture') if config else None,
        decoded.get('picture'),
        _attr(root, 'picture_url', 'picture-url', 'picture'),
        _text(root, 'picture'),
    )
    link = _str_value(decoded.get('link'), _attr(root, 'link'), _text(root, 'link'))
    admin = _str_value(decoded.get('admin'), _attr(root, 'admin_jid', 'admin-jid', 'admin'))
    raw_count = decoded.get('aff_count', _attr(root, 'member_count', 'member-count', 'aff_count'))
    member_count: int | None = None
    if isinstance(raw_count, int):
        member_count = raw_count
    elif isinstance(raw_count, str):
        try:
            member_count = int(raw_count)
        except ValueError:
            member_count = None
    return GroupDTO(
        jid=jid,
        name=name,
        subject=subject,
        description=description,
        picture_url=picture,
        link=link,
        admin_jid=admin,
        is_member=is_member,
        role=role,
        member_count=member_count,
        config=config,
        updated_at=_now(),
    )


def _extract_members(root: ET.Element, room: str) -> list[GroupMemberDTO]:
    affiliations: dict[str, str] = {}
    for node in root.iter():
        if _local(node.tag) != 'affiliation':
            continue
        jid = (node.get('jid') or (node.text or '').strip()).strip()
        value = (node.get('affiliation') or node.get('role') or '').strip()
        if jid and value:
            affiliations[jid] = value
    seen: set[str] = set()
    members: list[GroupMemberDTO] = []
    for node in root.iter():
        if _local(node.tag) not in ('user', 'member', 'occupant'):
            continue
        user_jid = (
            (node.text or '').strip()
            or (node.get('jid') or '').strip()
        )
        if not user_jid or user_jid in seen:
            continue
        seen.add(user_jid)
        affiliation = (
            affiliations.get(user_jid)
            or node.get('affiliation')
            or node.get('role')
            or ''
        ).strip()
        role = _role_from_affiliation(affiliation) if affiliation else 'member'
        members.append(
            GroupMemberDTO(
                group_jid=room,
                user_jid=user_jid,
                username=user_jid.split('@', 1)[0],
                name=(node.get('name') or '').strip() or None,
                avatar_url=(node.get('avatar_url') or node.get('avatar-url') or '').strip()
                or None,
                role=role if affiliation else 'member',
                affiliation=affiliation or None,
            )
        )
    return members


def _extract_jid(root: ET.Element) -> str | None:
    value = _attr(root, 'jid', 'room', 'id') or _text(root, 'jid', 'room', 'id')
    if not value:
        return None
    return value if '@' in value else f'{value}@{get_settings().muc_service}'


def _fetch_group_info(session: Any, room: str) -> GroupDTO:
    local_id = room.split('@', 1)[0]
    payload = f'<query xmlns="td:g:info_by_id"><id>{escape(local_id)}</id></query>'
    root = _request(session, payload, iq_type='get', to=room, action='obtener el grupo')
    return _group_from_info(room, root)


def _fetch_members(session: Any, room: str) -> list[GroupMemberDTO]:
    root = _request(session, '<query xmlns="x11"/>', iq_type='get', to=room, action='listar miembros')
    return _extract_members(root, room)


def _enrich_members(
    runtime: AccountRuntime,
    members: list[GroupMemberDTO],
) -> list[GroupMemberDTO]:
    """Completa cada miembro con su perfil ToDus y presencia reciente."""
    if not members:
        return members

    usernames = [
        name
        for name in (normalize_username(member.username or member.user_jid) for member in members)
        if name
    ]
    profiles: dict[str, dict[str, Any]] = {}
    if usernames:
        try:
            settings = get_settings()
            infos = fetch_users_info(
                runtime.session,
                usernames,
                timeout=settings.iq_timeout,
                domain=settings.domain,
            )
            for info in infos:
                name = normalize_username(info.get('username'))
                if name:
                    profiles[name] = info
        except Exception as exc:  # noqa: BLE001 - la lista de miembros sigue siendo útil
            logger.warning('No se pudieron enriquecer los miembros del grupo: %s', exc)

    enriched: list[GroupMemberDTO] = []
    for member in members:
        username = normalize_username(member.username or member.user_jid)
        info = profiles.get(username)
        presence, presence_text = presence_for(runtime, member.user_jid)
        update: dict[str, Any] = {
            'username': username or member.username,
            'presence': presence,
            'presence_text': presence_text,
        }
        if info is not None:
            exists = bool(info.get('exists', True))
            update['exists'] = exists
            if exists:
                update.update(
                    {
                        'alias': info.get('alias'),
                        'bio': info.get('bio'),
                        'avatar_url': info.get('avatar_url') or member.avatar_url,
                        'avatar_thumb_url': info.get('avatar_thumb_url'),
                        'todus_id': info.get('todus_id'),
                        'official': bool(info.get('official', False)),
                    }
                )
        enriched.append(member.model_copy(update=update))
    return enriched


def _enrich_group_admin(runtime: AccountRuntime, group: GroupDTO) -> GroupDTO:
    if not group.admin_jid:
        return group
    try:
        admin_jid = _user_jid(group.admin_jid)
    except BadRequestError:
        return group
    base = GroupMemberDTO(
        group_jid=group.jid,
        user_jid=admin_jid,
        username=admin_jid.split('@', 1)[0],
        role='admin',
        affiliation='admin',
    )
    enriched = _enrich_members(runtime, [base])
    return group.model_copy(
        update={
            'admin_jid': admin_jid,
            'admin_profile': enriched[0] if enriched else None,
        }
    )


@router.get(
    '',
    response_model=PaginatedGroups,
    summary='Lista paginada de grupos',
    description=(
        '`todus:muclight:my_mucs:2` al host MUC. Con `enrich=true` consulta '
        'info/miembros de hasta 20 grupos por lote.'
    ),
    responses={502: {'description': 'UPSTREAM_ERROR'}},
)
async def groups_list(
    account: Annotated[AccountContext, Depends(get_account)],
    limit: int = Query(default=50, ge=1, le=100),
    offset: int = Query(default=0, ge=0),
    enrich: bool = Query(default=False, description='Consultar info/miembros de cada grupo.'),
) -> PaginatedGroups:
    settings = get_settings()
    runtime: AccountRuntime = account.runtime
    payload = (
        '<query xmlns="todus:muclight:my_mucs:2">'
        f'<limit>{limit}</limit>'
        f'<offset>{offset}</offset>'
        '</query>'
    )
    root = _request(
        runtime.session,
        payload,
        iq_type='get',
        to=settings.muc_service,
        action='listar los grupos',
    )
    jids = _extract_group_jids(root)
    items = [_basic_group(jid) for jid in jids]
    if enrich:
        for index, jid in enumerate(jids[:ENRICH_BATCH_SIZE]):
            try:
                info = _fetch_group_info(runtime.session, jid)
                try:
                    members = _fetch_members(runtime.session, jid)
                    if info.member_count is None:
                        info = info.model_copy(update={'member_count': len(members)})
                except BffError:
                    pass
                items[index] = info
            except BffError:
                pass
    next_offset = offset + limit if len(items) == limit else None
    return PaginatedGroups(
        items=items,
        total=None,
        limit=limit,
        offset=offset,
        next_offset=next_offset,
    )


@router.get(
    '/{jid}',
    response_model=GroupDTO,
    summary='Información de un grupo por JID',
    description='`td:g:info_by_id` enviado a la JID de la sala.',
    responses={502: {'description': 'UPSTREAM_ERROR'}},
)
async def groups_get(
    jid: str,
    account: Annotated[AccountContext, Depends(get_account)],
) -> GroupDTO:
    runtime: AccountRuntime = account.runtime
    room = _room_jid(jid)
    group = _fetch_group_info(runtime.session, room)
    return _enrich_group_admin(runtime, group)


@router.get(
    '/{jid}/members',
    response_model=GroupMembersListResponse,
    summary='Miembros y roles de un grupo',
    description='`x11` a la JID de la sala; devuelve miembros con su afiliación.',
    responses={502: {'description': 'UPSTREAM_ERROR'}},
)
async def groups_members(
    jid: str,
    account: Annotated[AccountContext, Depends(get_account)],
) -> GroupMembersListResponse:
    runtime: AccountRuntime = account.runtime
    room = _room_jid(jid)
    items = _enrich_members(runtime, _fetch_members(runtime.session, room))
    return GroupMembersListResponse(items=items, total=len(items))


@router.post(
    '/info-by-link',
    summary='Información de un grupo por enlace (parcial)',
    description=(
        '`td:g:info_by_link` al host MUC. ToDus suele rechazarlo con '
        '`UPSTREAM_ERROR` y `details.reason="BAD_REQUEST"`; la UI muestra no disponible.'
    ),
    responses={403: {'description': 'FORBIDDEN'}, 502: {'description': 'UPSTREAM_ERROR'}},
)
async def groups_info_by_link(
    body: GroupInfoByLinkRequest,
    account: Annotated[AccountContext, Depends(get_account)],
) -> dict[str, Any]:
    settings = get_settings()
    runtime: AccountRuntime = account.runtime
    payload = (
        '<query xmlns="td:g:info_by_link">'
        f'<link>{escape(body.link.strip())}</link>'
        '</query>'
    )
    root = _request(
        runtime.session,
        payload,
        iq_type='set',
        to=settings.muc_service,
        action='consultar el grupo por enlace',
    )
    jid = _extract_jid(root) or ''
    if jid:
        group = _group_from_info(jid, root)
        return {'ok': True, 'group': group.model_dump()}
    return {'ok': True, 'group': None}


@router.post(
    '/join',
    response_model=GroupActionResponse,
    summary='Unirse a un grupo por enlace',
    description=(
        '`td:g:join` (set) al host MUC. Si ToDus responde BAD_REQUEST, se devuelve '
        '502 UPSTREAM_ERROR con `details.reason="BAD_REQUEST"` (no disponible).'
    ),
    responses={403: {'description': 'FORBIDDEN'}, 502: {'description': 'UPSTREAM_ERROR'}},
)
async def groups_join(
    body: GroupJoinRequest,
    account: Annotated[AccountContext, Depends(get_account)],
) -> GroupActionResponse:
    settings = get_settings()
    runtime: AccountRuntime = account.runtime
    payload = (
        '<query xmlns="td:g:join">'
        f'<link>{escape(body.link.strip())}</link>'
        '</query>'
    )
    root = _request(
        runtime.session,
        payload,
        iq_type='set',
        to=settings.muc_service,
        action='unirse al grupo',
    )
    return GroupActionResponse(ok=True, jid=_extract_jid(root))


@router.post(
    '',
    response_model=GroupActionResponse,
    summary='Crear un grupo',
    description='`x16` (set) al host MUC con roomname, subject, ocupantes y config.',
    responses={400: {'description': 'VALIDATION_ERROR'}, 502: {'description': 'UPSTREAM_ERROR'}},
)
async def groups_create(
    body: GroupCreateRequest,
    account: Annotated[AccountContext, Depends(get_account)],
) -> GroupActionResponse:
    settings = get_settings()
    runtime: AccountRuntime = account.runtime
    parts = [f'<roomname>{escape(body.name.strip())}</roomname>']
    if body.subject is not None:
        parts.append(f'<subject>{escape(body.subject.strip())}</subject>')
    for member in body.members:
        parts.append(f'<occupant>{escape(_user_jid(member))}</occupant>')
    if body.picture_url is not None:
        parts.append(f'<picture>{escape(body.picture_url.strip())}</picture>')
    parts.append(f'<public>{"true" if body.is_public else "false"}</public>')
    payload = f'<query xmlns="x16">{"".join(parts)}</query>'
    root = _request(
        runtime.session,
        payload,
        iq_type='set',
        to=settings.muc_service,
        action='crear el grupo',
    )
    return GroupActionResponse(ok=True, jid=_extract_jid(root))


@router.post(
    '/members',
    response_model=GroupActionResponse,
    summary='Añadir miembros a un grupo',
    description='`td:g:add_occupant` (set) a la sala con `<jid>` y `<member>`.',
    responses={400: {'description': 'VALIDATION_ERROR'}, 403: {'description': 'FORBIDDEN'}, 502: {'description': 'UPSTREAM_ERROR'}},
)
async def groups_add_members(
    body: GroupMembersRequest,
    account: Annotated[AccountContext, Depends(get_account)],
) -> GroupActionResponse:
    runtime: AccountRuntime = account.runtime
    room = _room_jid(body.jid)
    children = f'<jid>{escape(room)}</jid>' + ''.join(
        f'<member>{escape(_user_jid(member))}</member>' for member in body.members
    )
    payload = f'<query xmlns="td:g:add_occupant">{children}</query>'
    _request(
        runtime.session,
        payload,
        iq_type='set',
        to=room,
        action='añadir miembros al grupo',
    )
    return GroupActionResponse(ok=True, jid=room)


@router.post(
    '/members/expel',
    response_model=GroupActionResponse,
    summary='Expulsar miembros de un grupo',
    description='`x11` (set) a la sala con `<affiliation jid="…" affiliation="none"/>`.',
    responses={400: {'description': 'VALIDATION_ERROR'}, 403: {'description': 'FORBIDDEN'}, 502: {'description': 'UPSTREAM_ERROR'}},
)
async def groups_expel_members(
    body: GroupMembersRequest,
    account: Annotated[AccountContext, Depends(get_account)],
) -> GroupActionResponse:
    runtime: AccountRuntime = account.runtime
    room = _room_jid(body.jid)
    children = ''.join(
        f'<affiliation jid="{escape(_user_jid(member))}" affiliation="none"/>'
        for member in body.members
    )
    payload = f'<query xmlns="x11">{children}</query>'
    _request(
        runtime.session,
        payload,
        iq_type='set',
        to=room,
        action='expulsar miembros del grupo',
    )
    return GroupActionResponse(ok=True, jid=room)


@router.post(
    '/promote',
    response_model=GroupActionResponse,
    summary='Promover a administrador del grupo',
    description='`td:g:promote` (set) con `<jid>` y `<member>`.',
    responses={400: {'description': 'VALIDATION_ERROR'}, 403: {'description': 'FORBIDDEN'}, 502: {'description': 'UPSTREAM_ERROR'}},
)
async def groups_promote(
    body: GroupAdminRequest,
    account: Annotated[AccountContext, Depends(get_account)],
) -> GroupActionResponse:
    runtime: AccountRuntime = account.runtime
    room = _room_jid(body.jid)
    member = _user_jid(body.member)
    payload = (
        '<query xmlns="td:g:promote">'
        f'<jid>{escape(room)}</jid>'
        f'<member>{escape(member)}</member>'
        '</query>'
    )
    _request(
        runtime.session,
        payload,
        iq_type='set',
        to=room,
        action='promover al administrador',
    )
    return GroupActionResponse(ok=True, jid=room)


@router.post(
    '/demote',
    response_model=GroupActionResponse,
    summary='Degradar a administrador del grupo',
    description='`td:g:demote` (set) con `<jid>` y `<admin>`.',
    responses={400: {'description': 'VALIDATION_ERROR'}, 403: {'description': 'FORBIDDEN'}, 502: {'description': 'UPSTREAM_ERROR'}},
)
async def groups_demote(
    body: GroupAdminRequest,
    account: Annotated[AccountContext, Depends(get_account)],
) -> GroupActionResponse:
    runtime: AccountRuntime = account.runtime
    room = _room_jid(body.jid)
    member = _user_jid(body.member)
    payload = (
        '<query xmlns="td:g:demote">'
        f'<jid>{escape(room)}</jid>'
        f'<admin>{escape(member)}</admin>'
        '</query>'
    )
    _request(
        runtime.session,
        payload,
        iq_type='set',
        to=room,
        action='degradar al administrador',
    )
    return GroupActionResponse(ok=True, jid=room)


@router.get(
    '/{jid}/link',
    response_model=GroupLinkResponse,
    summary='Enlace de un grupo',
    description='`x14` (get) a la sala. Si el servidor responde forbidden → 403 FORBIDDEN.',
    responses={403: {'description': 'FORBIDDEN'}, 502: {'description': 'UPSTREAM_ERROR'}},
)
async def groups_get_link(
    jid: str,
    account: Annotated[AccountContext, Depends(get_account)],
) -> GroupLinkResponse:
    runtime: AccountRuntime = account.runtime
    room = _room_jid(jid)
    root = _request(
        runtime.session,
        '<query xmlns="x14"/>',
        iq_type='get',
        to=room,
        action='obtener el enlace del grupo',
    )
    link = _attr(root, 'link', 'url') or _text(root, 'link', 'url')
    return GroupLinkResponse(link=link)


@router.put(
    '/{jid}/link',
    response_model=GroupActionResponse,
    summary='Fijar el enlace de un grupo',
    description='`x14` (set) a la sala con `<link>`.',
    responses={400: {'description': 'VALIDATION_ERROR'}, 403: {'description': 'FORBIDDEN'}, 502: {'description': 'UPSTREAM_ERROR'}},
)
async def groups_set_link(
    jid: str,
    body: GroupLinkSetRequest,
    account: Annotated[AccountContext, Depends(get_account)],
) -> GroupActionResponse:
    runtime: AccountRuntime = account.runtime
    room = _room_jid(jid)
    payload = f'<query xmlns="x14"><link>{escape(body.link.strip())}</link></query>'
    _request(
        runtime.session,
        payload,
        iq_type='set',
        to=room,
        action='fijar el enlace del grupo',
    )
    return GroupActionResponse(ok=True, jid=room)


@router.put(
    '/{jid}/config',
    response_model=GroupActionResponse,
    summary='Cambiar la configuración de un grupo',
    description='`x10` (set) a la sala con un elemento por campo de configuración.',
    responses={400: {'description': 'VALIDATION_ERROR'}, 403: {'description': 'FORBIDDEN'}, 502: {'description': 'UPSTREAM_ERROR'}},
)
async def groups_config(
    jid: str,
    body: GroupConfigRequest,
    account: Annotated[AccountContext, Depends(get_account)],
) -> GroupActionResponse:
    runtime: AccountRuntime = account.runtime
    room = _room_jid(jid)
    fields = body.model_fields_set
    parts: list[str] = []
    if 'name' in fields and body.name is not None:
        parts.append(f'<roomname>{escape(body.name.strip())}</roomname>')
    if 'subject' in fields:
        parts.append(f'<subject>{escape((body.subject or "").strip())}</subject>')
    if 'picture_url' in fields:
        parts.append(f'<picture>{escape((body.picture_url or "").strip())}</picture>')
    if 'is_public' in fields and body.is_public is not None:
        parts.append(f'<public>{"true" if body.is_public else "false"}</public>')
    if not parts:
        raise BadRequestError('Indica al menos un campo de configuración para cambiar.')
    payload = f'<query xmlns="x10">{"".join(parts)}</query>'
    _request(
        runtime.session,
        payload,
        iq_type='set',
        to=room,
        action='cambiar la configuración del grupo',
    )
    return GroupActionResponse(ok=True, jid=room)


@router.post(
    '/{jid}/leave',
    status_code=204,
    response_class=Response,
    summary='Salir de un grupo',
    description='`x13` (set) a la sala. Devuelve 204 sin cuerpo.',
    responses={403: {'description': 'FORBIDDEN'}, 502: {'description': 'UPSTREAM_ERROR'}},
)
async def groups_leave(
    jid: str,
    account: Annotated[AccountContext, Depends(get_account)],
) -> Response:
    runtime: AccountRuntime = account.runtime
    room = _room_jid(jid)
    _request(
        runtime.session,
        '<query xmlns="x13"/>',
        iq_type='set',
        to=room,
        action='salir del grupo',
    )
    return Response(status_code=204)


__all__ = ['router']
