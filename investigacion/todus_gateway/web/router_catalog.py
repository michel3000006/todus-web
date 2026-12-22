"""Rutas de catálogo del BFF (solo lectura)."""
from __future__ import annotations

from typing import Annotated

from fastapi import APIRouter, Depends, Query

from ..config import get_settings
from .dependencies import AccountContext, get_account
from .dto import ProductDTO, ProductListResponse
from .errors import UpstreamError

router = APIRouter(prefix='/catalog', tags=['Web · Catálogo'])


@router.get(
    '',
    response_model=ProductListResponse,
    summary='Lista de productos del catálogo',
    description='Lista productos del catálogo de ToDus (solo lectura).',
    responses={502: {'description': 'UPSTREAM_ERROR'}},
)
async def catalog_list(
    account: Annotated[AccountContext, Depends(get_account)],
    limit: int = Query(default=50, ge=1, le=100),
    offset: int = Query(default=0, ge=0),
) -> ProductListResponse:
    settings = get_settings()
    runtime = account.runtime

    try:
        iq = runtime.session.request_iq(  # type: ignore[attr-defined]
            '<iq type="get" xmlns="jabber:client">'
            '<query xmlns="todus:catalog:get">'
            f'<limit>{limit}</limit>'
            f'<offset>{offset}</offset>'
            '</query>'
            '</iq>',
            timeout=settings.iq_timeout,
        )
        if iq.attrib.get('type') == 'error':
            raise UpstreamError(
                'El servidor rechazó el catálogo.',
                details={'upstream': 'catalog_error'},
            )
    except Exception as exc:
        raise UpstreamError(
            'No se pudo obtener el catálogo.',
            details={'upstream': type(exc).__name__},
        ) from exc

    items: list[ProductDTO] = []
    for node in iq.iter():
        tag = node.tag.split('}')[-1] if '}' in node.tag else node.tag
        if tag in ('product', 'item'):
            items.append(ProductDTO(
                todus_id=node.attrib.get('todus_id') or node.attrib.get('id') or '',
                id=node.attrib.get('id') or '',
                title=node.attrib.get('title') or node.attrib.get('name') or '',
                description=node.attrib.get('description') or None,
                price=float(node.attrib.get('price') or 0) if node.attrib.get('price') else None,
                currency=node.attrib.get('currency') or None,
                image_url=node.attrib.get('image_url') or node.attrib.get('image-url') or None,
                tags=[t.strip() for t in (node.attrib.get('tags') or '').split(',') if t.strip()] or [],
                owner_jid=node.attrib.get('owner_jid') or node.attrib.get('owner-jid') or None,
                raw={k: v for k, v in node.attrib.items()},
            ))

    return ProductListResponse(
        items=items,
        total=len(items),
        limit=limit,
        offset=offset,
        next_offset=offset + limit if len(items) == limit else None,
    )


__all__ = ['router']
