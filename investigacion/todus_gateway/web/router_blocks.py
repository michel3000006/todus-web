"""Rutas de bloqueo de contactos del BFF."""
from __future__ import annotations

from typing import Annotated

from fastapi import APIRouter, Depends

from ..config import get_settings
from .dependencies import AccountContext, get_account
from .dto import BlockActionResponse, BlockedDTO, BlockedListResponse, BlockRequest
from .errors import BadRequestError, UpstreamError

router = APIRouter(prefix='/blocks', tags=['Web · Bloqueos'])


@router.get(
    '',
    response_model=BlockedListResponse,
    summary='Lista contactos bloqueados',
    description='Devuelve la lista de contactos bloqueados por el usuario.',
    responses={502: {'description': 'UPSTREAM_ERROR'}},
)
async def blocks_list(
    account: Annotated[AccountContext, Depends(get_account)],
) -> BlockedListResponse:
    settings = get_settings()
    runtime = account.runtime

    try:
        iq = runtime.session.request_iq(  # type: ignore[attr-defined]
            '<iq type="get" xmlns="jabber:client">'
            '<query xmlns="todus:blocked:get"/>'
            '</iq>',
            timeout=settings.iq_timeout,
        )
    except Exception as exc:
        raise UpstreamError(
            'No se pudo obtener la lista de bloqueados.',
            details={'upstream': type(exc).__name__},
        ) from exc

    items: list[BlockedDTO] = []
    for node in iq.iter():
        tag = node.tag.split('}')[-1] if '}' in node.tag else node.tag
        if tag in ('item', 'contact', 'blocked', 'user'):
            jid = node.attrib.get('jid') or node.attrib.get('username') or ''
            if not jid:
                continue
            items.append(BlockedDTO(
                jid=jid,
                username=node.attrib.get('username') or jid.split('@')[0],
                display_name=node.attrib.get('name') or node.attrib.get('display_name'),
                blocked_at=node.attrib.get('blocked_at') or node.attrib.get('blocked-at'),
            ))

    return BlockedListResponse(items=items, total=len(items))


@router.post(
    '',
    response_model=BlockActionResponse,
    summary='Bloquear un contacto',
    description='Bloquea a un contacto para evitar interacción.',
    responses={400: {'description': 'ERR_BLOCK_BAD_REQUEST'}, 502: {'description': 'UPSTREAM_ERROR'}},
)
async def block_contact(
    body: BlockRequest,
    account: Annotated[AccountContext, Depends(get_account)],
) -> BlockActionResponse:
    settings = get_settings()
    runtime = account.runtime

    to_jid = body.jid if '@' in body.jid else f'{body.jid}@{settings.domain}'

    try:
        iq = runtime.session.request_iq(  # type: ignore[attr-defined]
            f'<iq type="set" xmlns="jabber:client">'
            f'<query xmlns="todus:blocked:set">'
            f'<jid>{to_jid}</jid>'
            f'</query>'
            f'</iq>',
            iq_type="set",
            timeout=settings.iq_timeout,
        )
        if iq.attrib.get('type') == 'error':
            raise UpstreamError(
                'El servidor rechazó el bloqueo.',
                details={'upstream': 'block_error'},
            )
    except ValueError as exc:
        raise BadRequestError(
            'No se pudo bloquear el contacto.',
            details={'code': 'ERR_BLOCK_BAD_REQUEST', 'upstream': type(exc).__name__},
        ) from exc
    except Exception as exc:
        raise UpstreamError(
            'No se pudo bloquear el contacto.',
            details={'upstream': type(exc).__name__},
        ) from exc

    return BlockActionResponse(ok=True)


@router.delete(
    '/{jid}',
    response_model=BlockActionResponse,
    summary='Desbloquear un contacto',
    description='Elimina a un contacto de la lista de bloqueados.',
    responses={502: {'description': 'UPSTREAM_ERROR'}},
)
async def unblock_contact(
    jid: str,
    account: Annotated[AccountContext, Depends(get_account)],
) -> BlockActionResponse:
    settings = get_settings()
    runtime = account.runtime

    to_jid = jid if '@' in jid else f'{jid}@{settings.domain}'

    try:
        iq = runtime.session.request_iq(  # type: ignore[attr-defined]
            f'<iq type="set" xmlns="jabber:client">'
            f'<query xmlns="todus:blocked:remove">'
            f'<jid>{to_jid}</jid>'
            f'</query>'
            f'</iq>',
            iq_type="set",
            timeout=settings.iq_timeout,
        )
        if iq.attrib.get('type') == 'error':
            raise UpstreamError(
                'El servidor rechazó el desbloqueo.',
                details={'upstream': 'block_error'},
            )
    except Exception as exc:
        raise UpstreamError(
            'No se pudo desbloquear el contacto.',
            details={'upstream': type(exc).__name__},
        ) from exc

    return BlockActionResponse(ok=True)


__all__ = ['router']
