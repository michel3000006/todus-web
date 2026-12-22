"""Rutas de contactos del BFF: lista, hash, versión, last, todus-id, users-info."""
from __future__ import annotations

import logging
from typing import Annotated, Any, Literal

from fastapi import APIRouter, Depends, Query
from xml.sax.saxutils import quoteattr

from ..config import get_settings
from .dependencies import AccountContext, get_account
from .dto import (
    ContactDeleteRequest,
    ContactDTO,
    ContactsHashResponse,
    ContactUpdateRequest,
    LastSeenResponse,
    PaginatedContacts,
    TodusIdResponse,
    UserInfoDTO,
    UsersInfoRequest,
    UsersInfoResponse,
)
from .errors import UpstreamError
from .profiles import (
    build_todus_id_payload,
    fetch_users_info,
    jid_for_username,
    normalize_username,
    parse_last_seen_iq,
    parse_roster_hash_iq,
    parse_roster_list_iq,
    parse_roster_version_iq,
    parse_todus_id_iq,
    parse_user_attrs,
    presence_for,
)

logger = logging.getLogger(__name__)

router = APIRouter(prefix='/contacts', tags=['Web · Contactos'])

def _contact_presence(runtime: Any, jid: str, fallback_show: Any = None, fallback_text: str | None = None) -> tuple[
    Literal['chat', 'online', 'away', 'xa', 'dnd', 'offline', 'unknown'], str | None
]:
    show, text = presence_for(runtime, jid, fallback_show, fallback_text)
    return show, text  # type: ignore[return-value]


@router.get(
    '',
    response_model=PaginatedContacts,
    summary='Lista paginada de contactos',
    description=(
        'Devuelve los contactos del roster enriquecidos con el perfil ToDus '
        '(alias, biografía, fotos, toDus ID y presencia).'
    ),
)
async def contacts_list(
    account: Annotated[AccountContext, Depends(get_account)],
    limit: int = Query(default=50, ge=1, le=100),
    offset: int = Query(default=0, ge=0),
) -> PaginatedContacts:
    settings = get_settings()
    runtime = account.runtime

    # Formato real del APK: limit/offset como atributos, dirigido al dominio.
    try:
        iq = runtime.session.request_iq(
            f'<query xmlns="todus:roster:list:2" limit="{int(limit)}" offset="{int(offset)}"/>',
            timeout=settings.iq_timeout,
            to=settings.domain,
        )
    except Exception as exc:
        raise UpstreamError(
            'Error consultando la lista de contactos.',
            details={'upstream': type(exc).__name__},
        ) from exc

    roster_entries = parse_roster_list_iq(iq, domain=settings.domain)
    usernames = [entry['username'] for entry in roster_entries]

    profiles_by_username: dict[str, dict[str, Any]] = {}
    if usernames:
        try:
            infos = fetch_users_info(
                runtime.session,
                usernames,
                timeout=settings.iq_timeout,
                domain=settings.domain,
            )
            for info in infos:
                name = normalize_username(info.get('username'))
                if name:
                    profiles_by_username[name] = info
        except Exception as exc:  # noqa: BLE001 - el roster sigue siendo útil sin perfil
            logger.warning('No se pudo enriquecer el roster con perfiles: %s', exc)

    contacts: list[ContactDTO] = []
    for entry in roster_entries:
        username = entry['username']
        jid = entry['jid']
        info = profiles_by_username.get(username) or {}
        alias = info.get('alias') if info else None
        if alias is None:
            alias = entry.get('alias')
        avatar_url = info.get('avatar_url') or entry.get('avatar_url')
        todus_id = info.get('todus_id') or entry.get('todus_id')
        presence, presence_text = _contact_presence(
            runtime,
            jid,
            entry.get('presence'),
            entry.get('presence_text'),
        )
        contacts.append(
            ContactDTO(
                jid=jid,
                username=username,
                todus_id=todus_id,
                name=entry.get('name'),
                alias=alias,
                bio=info.get('bio'),
                avatar_url=avatar_url,
                avatar_thumb_url=info.get('avatar_thumb_url'),
                official=bool(info.get('official', False)),
                exists=bool(info.get('exists', True)),
                roster_version=info.get('roster_version'),
                presence=presence,
                presence_text=presence_text,
                last_seen_at=entry.get('last_seen_at'),
                is_blocked=bool(entry.get('is_blocked', False)),
                updated_at=entry.get('updated_at') or '',
            )
        )

    return PaginatedContacts(
        items=contacts,
        total=None,  # El upstream no da total
        limit=limit,
        offset=offset,
        next_offset=offset + limit if len(contacts) == limit else None,
    )


@router.get(
    '/hash',
    response_model=ContactsHashResponse,
    summary='Hash del roster',
    description='Permite detectar cambios sin listar contactos.',
)
async def contacts_hash(
    account: Annotated[AccountContext, Depends(get_account)],
) -> ContactsHashResponse:
    settings = get_settings()
    runtime = account.runtime

    try:
        iq = runtime.session.request_iq(
            '<query xmlns="todus:roster:hash"/>',
            timeout=settings.iq_timeout,
            to=settings.domain,
        )
    except Exception as exc:
        raise UpstreamError(
            'Error consultando el hash del roster.',
            details={'upstream': type(exc).__name__},
        ) from exc

    hash_value, version = parse_roster_hash_iq(iq)
    return ContactsHashResponse(hash=hash_value or '', version=version)


@router.get(
    '/version',
    summary='Versión del roster',
    description='Parcial: puede devolver 502. La UI debe mostrar "versión no disponible".',
)
async def contacts_version(
    account: Annotated[AccountContext, Depends(get_account)],
    user: str | None = Query(default=None, description='Usuario o JID completo.'),
) -> dict[str, Any]:
    settings = get_settings()
    runtime = account.runtime

    target = normalize_username(user) if user else account.username
    payload = f'<query xmlns="todus:users:getrosterversion" user={quoteattr(target)}/>'

    try:
        iq = runtime.session.request_iq(
            payload,
            timeout=settings.iq_timeout,
            to=settings.domain,
        )
    except Exception as exc:
        raise UpstreamError(
            'Error consultando versión del roster.',
            details={'upstream': type(exc).__name__},
        ) from exc

    user_result, roster_version = parse_roster_version_iq(iq)
    return {
        'session_id': runtime.session_id,
        'roster_version': roster_version or '',
        'user': user_result or jid_for_username(target),
    }


@router.put(
    '',
    summary='Crea/actualiza contactos (parcial)',
    description='Formato de contacto no reconstruido. Si el servidor rechaza, devuelve UPSTREAM_ERROR con details.reason = "ROSTER_UPDATE_UNSUPPORTED".',
    responses={502: {'description': 'UPSTREAM_ERROR'}},
)
async def contacts_update(
    account: Annotated[AccountContext, Depends(get_account)],
    body: ContactUpdateRequest,
) -> dict[str, Any]:
    settings = get_settings()
    runtime = account.runtime

    item_attrs = f'jid={quoteattr(body.jid)}'
    if body.username:
        item_attrs += f' username={quoteattr(body.username)}'
    if body.name:
        item_attrs += f' name={quoteattr(body.name)}'

    try:
        iq = runtime.session.request_iq(
            f'<iq type="set" xmlns="jabber:client">'
            f'<query xmlns="todus:roster:update">'
            f'<item {item_attrs}/>'
            f'</query>'
            f'</iq>',
            timeout=settings.iq_timeout,
        )
    except Exception as exc:
        raise UpstreamError(
            'El servidor rechazó la actualización del roster.',
            details={'reason': 'ROSTER_UPDATE_UNSUPPORTED', 'upstream': type(exc).__name__},
        ) from exc

    return {'session_id': runtime.session_id, 'raw': iq.attrib}


@router.delete(
    '',
    summary='Elimina contactos (parcial)',
    description='Formato no reconstruido. Igual que PUT.',
    responses={502: {'description': 'UPSTREAM_ERROR'}},
)
async def contacts_delete(
    account: Annotated[AccountContext, Depends(get_account)],
    body: ContactDeleteRequest,
) -> dict[str, Any]:
    settings = get_settings()
    runtime = account.runtime

    items_xml = ''.join(f'<item jid={quoteattr(contact)}/>' for contact in body.contacts)

    try:
        iq = runtime.session.request_iq(
            f'<iq type="set" xmlns="jabber:client">'
            f'<query xmlns="todus:roster:delete">'
            f'{items_xml}'
            f'</query>'
            f'</iq>',
            timeout=settings.iq_timeout,
        )
    except Exception as exc:
        raise UpstreamError(
            'El servidor rechazó la eliminación de contactos.',
            details={'reason': 'ROSTER_DELETE_UNSUPPORTED', 'upstream': type(exc).__name__},
        ) from exc

    return {'session_id': runtime.session_id, 'raw': iq.attrib}


@router.get(
    '/todus-id',
    response_model=TodusIdResponse,
    summary='Obtiene el toDusId de un usuario',
    description='Consulta `todus:users:gettodusid` con el atributo `user`.',
)
async def contacts_todus_id(
    account: Annotated[AccountContext, Depends(get_account)],
    username: str = Query(description='Usuario a resolver.'),
) -> TodusIdResponse:
    settings = get_settings()
    runtime = account.runtime
    target = normalize_username(username)

    try:
        iq = runtime.session.request_iq(
            build_todus_id_payload(target),
            timeout=settings.iq_timeout,
        )
    except Exception as exc:
        raise UpstreamError(
            'Error consultando toDusId.',
            details={'upstream': type(exc).__name__},
        ) from exc

    todus_id, version = parse_todus_id_iq(iq)
    if iq.attrib.get('type') == 'error':
        raise UpstreamError(
            'El servidor rechazó la consulta de toDusId.',
            details={'upstream': 'todus_id_error'},
        )

    return TodusIdResponse(
        todus_id=todus_id or '',
        username=target,
        todus_version=version,
        min_version_allowed=version,
    )


@router.put(
    '/todus-id',
    summary='Cambia el toDusId (parcial)',
    description='Formato no reconstruido.',
    responses={502: {'description': 'UPSTREAM_ERROR'}},
)
async def contacts_update_todus_id(
    account: Annotated[AccountContext, Depends(get_account)],
    todus_id: str = Query(description='Nuevo toDusId.'),
) -> dict[str, Any]:
    settings = get_settings()
    runtime = account.runtime

    try:
        iq = runtime.session.request_iq(
            f'<iq type="set" xmlns="jabber:client">'
            f'<query xmlns="todus:users:updatetodusid">'
            f'<todus_id>{todus_id}</todus_id>'
            f'</query>'
            f'</iq>',
            timeout=settings.iq_timeout,
        )
    except Exception as exc:
        raise UpstreamError(
            'El servidor rechazó el cambio de toDusId.',
            details={'reason': 'TODUS_ID_UPDATE_UNSUPPORTED', 'upstream': type(exc).__name__},
        ) from exc

    return {'session_id': runtime.session_id, 'raw': iq.attrib}


@router.post(
    '/users-info',
    response_model=UsersInfoResponse,
    summary='Información de varios usuarios',
    description=(
        'Consulta `todus:users:getinfo` en lotes y devuelve alias, biografía, '
        'foto, toDus ID y si la cuenta existe.'
    ),
)
async def contacts_users_info(
    account: Annotated[AccountContext, Depends(get_account)],
    body: UsersInfoRequest,
) -> UsersInfoResponse:
    settings = get_settings()
    runtime = account.runtime

    requested: list[str] = []
    seen: set[str] = set()
    for number in body.numbers:
        name = normalize_username(number)
        if name and name not in seen:
            seen.add(name)
            requested.append(name)

    if not requested:
        return UsersInfoResponse(items=[], total=0, session_id=runtime.session_id)

    try:
        infos = fetch_users_info(
            runtime.session,
            requested,
            timeout=settings.iq_timeout,
            domain=settings.domain,
        )
    except Exception as exc:
        raise UpstreamError(
            'Error consultando información de usuarios.',
            details={'upstream': type(exc).__name__},
        ) from exc

    by_username: dict[str, dict[str, Any]] = {}
    for info in infos:
        name = normalize_username(info.get('username'))
        if name:
            by_username[name] = info

    items: list[UserInfoDTO] = []
    for name in requested:
        info = by_username.get(name)
        if info is None:
            # El servidor suele devolver un <user exists="0">; si lo omite,
            # sintetizamos la misma forma para que la UI sepa que no existe.
            missing = parse_user_attrs({}, fallback_username=name)
            missing['exists'] = False
            missing['jid'] = jid_for_username(name, settings.domain)
            info = missing
        items.append(UserInfoDTO(**info))

    return UsersInfoResponse(
        items=items,
        total=len(items),
        session_id=runtime.session_id,
    )


@router.get(
    '/{jid}/last',
    response_model=LastSeenResponse,
    summary='Última conexión de un contacto',
    description='`todus:last:2` dirigido al JID del contacto (sin hijos).',
)
async def contacts_last(
    account: Annotated[AccountContext, Depends(get_account)],
    jid: str,
) -> LastSeenResponse:
    settings = get_settings()
    runtime = account.runtime

    if '@' not in jid:
        jid = f'{jid}@{settings.domain}'

    try:
        iq = runtime.session.request_iq(
            '<query xmlns="todus:last:2"/>',
            timeout=settings.iq_timeout,
            to=jid,
        )
    except Exception as exc:
        raise UpstreamError(
            'Error consultando última conexión.',
            details={'upstream': type(exc).__name__},
        ) from exc

    last_seen, raw = parse_last_seen_iq(iq)
    return LastSeenResponse(jid=jid, last_seen_at=last_seen, raw=raw)


__all__ = ['router']
