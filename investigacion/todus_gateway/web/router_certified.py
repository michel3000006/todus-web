"""Rutas de cuentas certificadas del BFF (solo lectura)."""
from __future__ import annotations

from typing import Annotated

from fastapi import APIRouter, Depends, Query

from ..config import get_settings
from .dependencies import AccountContext, get_account
from .dto import (
    CertifiedActionResponse,
    CertifiedDTO,
    CertifiedListResponse,
)
from .errors import UpstreamError

router = APIRouter(prefix='/certified', tags=['Web · Certified'])


@router.get(
    '',
    response_model=CertifiedListResponse,
    summary='Lista cuentas certificadas',
    description='Lista cuentas certificadas de ToDus (solo lectura).',
    responses={502: {'description': 'UPSTREAM_ERROR'}},
)
async def certified_list(
    account: Annotated[AccountContext, Depends(get_account)],
    limit: int = Query(default=50, ge=1, le=100),
    offset: int = Query(default=0, ge=0),
) -> CertifiedListResponse:
    settings = get_settings()
    runtime = account.runtime

    try:
        iq = runtime.session.request_iq(  # type: ignore[attr-defined]
            '<iq type="get" xmlns="jabber:client">'
            '<query xmlns="todus:certified:get">'
            f'<limit>{limit}</limit>'
            f'<offset>{offset}</offset>'
            '</query>'
            '</iq>',
            timeout=settings.iq_timeout,
        )
        if iq.attrib.get('type') == 'error':
            raise UpstreamError(
                'El servidor rechazó el catálogo de certificados.',
                details={'upstream': 'certified_error'},
            )
    except Exception as exc:
        raise UpstreamError(
            'No se pudo obtener el catálogo de certificados.',
            details={'upstream': type(exc).__name__},
        ) from exc

    items: list[CertifiedDTO] = []
    for node in iq.iter():
        tag = node.tag.split('}')[-1] if '}' in node.tag else node.tag
        if tag in ('certified', 'item', 'account'):
            items.append(CertifiedDTO(
                uid=node.attrib.get('uid') or node.attrib.get('jid') or '',
                name=node.attrib.get('name') or '',
                description=node.attrib.get('description') or None,
                logo_url=node.attrib.get('logo_url') or node.attrib.get('logo-url') or None,
                verified=node.attrib.get('verified') == 'true',
                subscribed=node.attrib.get('subscribed') == 'true',
                raw={k: v for k, v in node.attrib.items()},
            ))

    return CertifiedListResponse(
        items=items,
        total=len(items),
        limit=limit,
        offset=offset,
        next_offset=offset + limit if len(items) == limit else None,
    )


@router.post(
    '/subscribe/{uid}',
    response_model=CertifiedActionResponse,
    summary='Suscribirse a una cuenta certificada',
    responses={502: {'description': 'UPSTREAM_ERROR'}},
)
async def certified_subscribe(
    uid: str,
    account: Annotated[AccountContext, Depends(get_account)],
) -> CertifiedActionResponse:
    settings = get_settings()
    runtime = account.runtime

    try:
        runtime.session.request_iq(  # type: ignore[attr-defined]
            f'<iq type="set" xmlns="jabber:client">'
            f'<query xmlns="todus:certified:subscribe">'
            f'<uid>{uid}</uid>'
            f'</query>'
            f'</iq>',
            iq_type="set",
            timeout=settings.iq_timeout,
        )
    except Exception as exc:
        raise UpstreamError(
            'No se pudo suscribir a la cuenta certificada.',
            details={'upstream': type(exc).__name__},
        ) from exc

    return CertifiedActionResponse(ok=True, uid=uid)


@router.post(
    '/unsubscribe/{uid}',
    response_model=CertifiedActionResponse,
    summary='Dejar de seguir una cuenta certificada',
    responses={502: {'description': 'UPSTREAM_ERROR'}},
)
async def certified_unsubscribe(
    uid: str,
    account: Annotated[AccountContext, Depends(get_account)],
) -> CertifiedActionResponse:
    settings = get_settings()
    runtime = account.runtime

    try:
        runtime.session.request_iq(  # type: ignore[attr-defined]
            f'<iq type="set" xmlns="jabber:client">'
            f'<query xmlns="todus:certified:unsubscribe">'
            f'<uid>{uid}</uid>'
            f'</query>'
            f'</iq>',
            iq_type="set",
            timeout=settings.iq_timeout,
        )
    except Exception as exc:
        raise UpstreamError(
            'No se pudo desuscribir de la cuenta certificada.',
            details={'upstream': type(exc).__name__},
        ) from exc

    return CertifiedActionResponse(ok=True, uid=uid)


__all__ = ['router']
