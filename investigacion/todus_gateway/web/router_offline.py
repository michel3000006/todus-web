"""Rutas de mensajes offline del BFF."""
from __future__ import annotations

from typing import Annotated

from fastapi import APIRouter, Depends

from .dependencies import AccountContext, get_account
from .dto import AckResponse, OfflineListResponse
from .errors import BadRequestError, UpstreamError
from .xmpp_ops import acknowledge_offline_message, fetch_offline_messages

router = APIRouter(prefix='/offline', tags=['Web · Offline'])


@router.get(
    '',
    response_model=OfflineListResponse,
    summary='Lista los mensajes offline pendientes',
    responses={502: {'description': 'UPSTREAM_ERROR'}},
)
async def offline_list(
    account: Annotated[AccountContext, Depends(get_account)],
) -> OfflineListResponse:
    try:
        items = fetch_offline_messages(account.runtime.session)
    except Exception as exc:
        raise UpstreamError(
            'No se pudieron obtener los mensajes offline.',
            details={'upstream': type(exc).__name__},
        ) from exc
    return OfflineListResponse(items=items, total=len(items))


@router.post(
    '/{message_id}/ack',
    response_model=AckResponse,
    summary='Confirma un mensaje offline',
    responses={400: {'description': 'VALIDATION_ERROR'}, 502: {'description': 'UPSTREAM_ERROR'}},
)
async def offline_ack(
    message_id: str,
    account: Annotated[AccountContext, Depends(get_account)],
) -> AckResponse:
    clean_id = message_id.strip()
    if not clean_id or len(clean_id) > 256:
        raise BadRequestError('El identificador del mensaje offline no es válido.')
    try:
        acknowledge_offline_message(account.runtime.session, clean_id)
    except Exception as exc:
        raise UpstreamError(
            'No se pudo confirmar el mensaje offline.',
            details={'upstream': type(exc).__name__},
        ) from exc
    return AckResponse(ok=True)


__all__ = ['router']
