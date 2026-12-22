"""Rutas de cercanía del BFF."""
from __future__ import annotations

from typing import Annotated

from fastapi import APIRouter, Depends, Query

from ..config import get_settings
from .dependencies import AccountContext, get_account
from .dto import (
    NearActionResponse,
    NearHideRequest,
    NearListResponse,
    NearProfileDTO,
    NearSetRequest,
)
from .errors import UpstreamError

router = APIRouter(prefix='/near', tags=['Web · Cercanía'])


@router.get(
    '',
    response_model=NearListResponse,
    summary='Lista de perfiles cercanos',
    description='Lista perfiles de usuarios cercanos (radar).',
    responses={502: {'description': 'UPSTREAM_ERROR'}},
)
async def near_list(
    account: Annotated[AccountContext, Depends(get_account)],
    limit: int = Query(default=50, ge=1, le=100),
    offset: int = Query(default=0, ge=0),
) -> NearListResponse:
    settings = get_settings()
    runtime = account.runtime

    try:
        iq = runtime.session.request_iq(  # type: ignore[attr-defined]
            '<iq type="get" xmlns="jabber:client">'
            '<query xmlns="todus:near:get">'
            f'<limit>{limit}</limit>'
            f'<offset>{offset}</offset>'
            '</query>'
            '</iq>',
            timeout=settings.iq_timeout,
        )
        if iq.attrib.get('type') == 'error':
            raise UpstreamError(
                'El servidor rechazó la consulta de cercanía.',
                details={'upstream': 'near_error'},
            )
    except Exception as exc:
        raise UpstreamError(
            'No se pudo obtener perfiles cercanos.',
            details={'upstream': type(exc).__name__},
        ) from exc

    items: list[NearProfileDTO] = []
    for node in iq.iter():
        tag = node.tag.split('}')[-1] if '}' in node.tag else node.tag
        if tag in ('near', 'item', 'profile', 'user'):
            items.append(NearProfileDTO(
                username=node.attrib.get('username') or node.attrib.get('jid', '').split('@')[0] or None,
                jid=node.attrib.get('jid') or None,
                name=node.attrib.get('name') or None,
                distance_m=int(node.attrib.get('distance_m') or 0) if node.attrib.get('distance_m') else None,
                bearing_deg=float(node.attrib.get('bearing_deg') or 0) if node.attrib.get('bearing_deg') else None,
                last_seen_at=node.attrib.get('last_seen_at') or None,
                raw={k: v for k, v in node.attrib.items()},
            ))

    return NearListResponse(
        items=items,
        total=len(items),
        limit=limit,
        offset=offset,
        next_offset=offset + limit if len(items) == limit else None,
    )


@router.post(
    '/set',
    response_model=NearActionResponse,
    summary='Establecer ubicación para cercanía',
    description='Publica la ubicación del usuario para el radar de cercanía.',
    responses={400: {'description': 'VALIDATION_ERROR'}, 502: {'description': 'UPSTREAM_ERROR'}},
)
async def near_set(
    body: NearSetRequest,
    account: Annotated[AccountContext, Depends(get_account)],
) -> NearActionResponse:
    settings = get_settings()
    runtime = account.runtime

    if abs(body.lat) > 90 or abs(body.lon) > 180:
        from .errors import BadRequestError
        raise BadRequestError('Coordenadas inválidas.')

    try:
        runtime.session.request_iq(  # type: ignore[attr-defined]
            f'<iq type="set" xmlns="jabber:client">'
            f'<query xmlns="todus:near:set">'
            f'<lat>{body.lat}</lat>'
            f'<lon>{body.lon}</lon>'
            f'<zoom>{body.zoom or 0}</zoom>'
            f'</query>'
            f'</iq>',
            iq_type="set",
            timeout=settings.iq_timeout,
        )
    except Exception as exc:
        raise UpstreamError(
            'No se pudo establecer la ubicación.',
            details={'upstream': type(exc).__name__},
        ) from exc

    return NearActionResponse(ok=True)


@router.post(
    '/hide',
    response_model=NearActionResponse,
    summary='Ocultar ubicación',
    description='Desactiva la publicación de ubicación para cercanía.',
    responses={502: {'description': 'UPSTREAM_ERROR'}},
)
async def near_hide(
    body: NearHideRequest,
    account: Annotated[AccountContext, Depends(get_account)],
) -> NearActionResponse:
    settings = get_settings()
    runtime = account.runtime

    try:
        runtime.session.request_iq(  # type: ignore[attr-defined]
            '<iq type="set" xmlns="jabber:client">'
            '<query xmlns="todus:near:hide"/>'
            '</iq>',
            iq_type="set",
            timeout=settings.iq_timeout,
        )
    except Exception as exc:
        raise UpstreamError(
            'No se pudo ocultar la ubicación.',
            details={'upstream': type(exc).__name__},
        ) from exc

    return NearActionResponse(ok=True)


__all__ = ['router']
