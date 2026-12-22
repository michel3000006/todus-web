"""Rutas de perfil, dispositivos, reportes y versión del BFF."""
from __future__ import annotations

from datetime import UTC, datetime
from typing import Annotated, Any

from fastapi import APIRouter, Depends

from ..config import get_settings
from .dependencies import AccountContext, get_account
from .dto import (
    DeviceDTO,
    DeviceListResponse,
    ProfileDTO,
    ProfileUpdateRequest,
    ReportDTO,
    ReportListResponse,
    VersionDTO,
)
from .errors import UpstreamError
from .profiles import fetch_user_info, jid_for_username, normalize_username

router = APIRouter(prefix='/perfil', tags=['Web · Perfil'])


def _now_iso() -> str:
    return datetime.now(UTC).isoformat(timespec='milliseconds').replace('+00:00', 'Z')


def _profile_dto(
    *,
    username: str,
    info: dict[str, Any] | None,
    jid: str,
    fallback_todus_id: str | None = None,
) -> ProfileDTO:
    data = info or {}
    alias = data.get('alias')
    return ProfileDTO(
        username=username,
        jid=jid or jid_for_username(username),
        todus_id=data.get('todus_id') or fallback_todus_id,
        display_name=alias or None,
        alias=alias or None,
        avatar_url=data.get('avatar_url'),
        avatar_thumb_url=data.get('avatar_thumb_url'),
        official=bool(data.get('official', False)),
        phone=username,
        email=None,
        bio=data.get('bio'),
        updated_at=_now_iso(),
    )


@router.get(
    '',
    response_model=ProfileDTO,
    summary='Obtener perfil del usuario',
    description='Devuelve el perfil del usuario autenticado consultando `todus:users:getinfo`.',
    responses={502: {'description': 'UPSTREAM_ERROR'}},
)
async def perfil_get(
    account: Annotated[AccountContext, Depends(get_account)],
) -> ProfileDTO:
    settings = get_settings()
    runtime = account.runtime
    username = normalize_username(account.username)
    jid = jid_for_username(username, settings.domain)

    try:
        info = fetch_user_info(
            runtime.session,
            username,
            timeout=settings.iq_timeout,
            domain=settings.domain,
        )
    except Exception as exc:
        raise UpstreamError(
            'No se pudo obtener el perfil.',
            details={'upstream': type(exc).__name__},
        ) from exc

    fallback_todus_id = account.account.get('todus_id')
    return _profile_dto(
        username=username,
        info=info,
        jid=jid,
        fallback_todus_id=fallback_todus_id,
    )


@router.put(
    '',
    response_model=ProfileDTO,
    summary='Actualizar perfil del usuario',
    description='Actualiza el perfil del usuario autenticado.',
    responses={400: {'description': 'VALIDATION_ERROR'}, 502: {'description': 'UPSTREAM_ERROR'}},
)
async def perfil_update(
    body: ProfileUpdateRequest,
    account: Annotated[AccountContext, Depends(get_account)],
) -> ProfileDTO:
    settings = get_settings()
    runtime = account.runtime

    fields: list[str] = []
    if body.display_name is not None:
        fields.append(f'<display_name>{body.display_name}</display_name>')
    if body.avatar_url is not None:
        fields.append(f'<avatar_url>{body.avatar_url}</avatar_url>')
    if body.phone is not None:
        fields.append(f'<phone>{body.phone}</phone>')
    if body.email is not None:
        fields.append(f'<email>{body.email}</email>')
    if body.bio is not None:
        fields.append(f'<bio>{body.bio}</bio>')

    if not fields:
        return await perfil_get(account)

    fields_xml = ''.join(fields)

    try:
        runtime.session.request_iq(  # type: ignore[attr-defined]
            f'<iq type="set" xmlns="jabber:client">'
            f'<query xmlns="todus:perfil:set">'
            f'{fields_xml}'
            f'</query>'
            f'</iq>',
            iq_type="set",
            timeout=settings.iq_timeout,
        )
    except Exception as exc:
        raise UpstreamError(
            'No se pudo actualizar el perfil.',
            details={'upstream': type(exc).__name__},
        ) from exc

    return await perfil_get(account)


@router.get(
    '/dispositivos',
    response_model=DeviceListResponse,
    summary='Lista dispositivos del usuario',
    description='Lista los dispositivos vinculados al usuario.',
    responses={502: {'description': 'UPSTREAM_ERROR'}},
)
async def dispositivos_list(
    account: Annotated[AccountContext, Depends(get_account)],
) -> DeviceListResponse:
    settings = get_settings()
    runtime = account.runtime

    try:
        iq = runtime.session.request_iq(  # type: ignore[attr-defined]
            '<iq type="get" xmlns="jabber:client">'
            '<query xmlns="todus:dispositivos:get"/>'
            '</iq>',
            timeout=settings.iq_timeout,
        )
        if iq.attrib.get('type') == 'error':
            raise UpstreamError(
                'El servidor rechazó la consulta de dispositivos.',
                details={'upstream': 'dispositivos_error'},
            )
    except Exception as exc:
        raise UpstreamError(
            'No se pudo obtener la lista de dispositivos.',
            details={'upstream': type(exc).__name__},
        ) from exc

    items: list[DeviceDTO] = []
    for node in iq.iter():
        tag = node.tag.split('}')[-1] if '}' in node.tag else node.tag
        if tag in ('dispositivo', 'device', 'item'):
            items.append(DeviceDTO(
                device_id=node.attrib.get('device_id') or node.attrib.get('id') or '',
                name=node.attrib.get('name') or None,
                model=node.attrib.get('model') or None,
                platform=node.attrib.get('platform') or None,
                version=node.attrib.get('version') or None,
                last_seen_at=node.attrib.get('last_seen_at') or None,
                is_active=node.attrib.get('is_active') == 'true',
            ))

    return DeviceListResponse(items=items, total=len(items))


@router.get(
    '/reportes',
    response_model=ReportListResponse,
    summary='Lista reportes del usuario',
    description='Lista los reportes enviados por el usuario.',
    responses={502: {'description': 'UPSTREAM_ERROR'}},
)
async def reportes_list(
    account: Annotated[AccountContext, Depends(get_account)],
) -> ReportListResponse:
    settings = get_settings()
    runtime = account.runtime

    try:
        iq = runtime.session.request_iq(  # type: ignore[attr-defined]
            '<iq type="get" xmlns="jabber:client">'
            '<query xmlns="todus:reportes:get"/>'
            '</iq>',
            timeout=settings.iq_timeout,
        )
        if iq.attrib.get('type') == 'error':
            raise UpstreamError(
                'El servidor rechazó la consulta de reportes.',
                details={'upstream': 'reportes_error'},
            )
    except Exception as exc:
        raise UpstreamError(
            'No se pudo obtener la lista de reportes.',
            details={'upstream': type(exc).__name__},
        ) from exc

    items: list[ReportDTO] = []
    for node in iq.iter():
        tag = node.tag.split('}')[-1] if '}' in node.tag else node.tag
        if tag in ('reporte', 'report', 'item'):
            items.append(ReportDTO(
                report_id=node.attrib.get('report_id') or node.attrib.get('id') or '',
                target_jid=node.attrib.get('target_jid') or node.attrib.get('target-jid') or '',
                reason=node.attrib.get('reason') or '',
                description=node.attrib.get('description') or None,
                created_at=node.attrib.get('created_at') or '',
                status=node.attrib.get('status') or 'pending',
            ))

    return ReportListResponse(items=items, total=len(items))


@router.get(
    '/version',
    response_model=VersionDTO,
    summary='Obtener versión de la aplicación',
    description='Devuelve la versión de la aplicación y la API.',
)
async def version_get() -> VersionDTO:
    return VersionDTO(
        version='0.1.0',
        build=None,
        api_version='v1',
    )


__all__ = ['router']
