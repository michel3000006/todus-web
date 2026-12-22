"""Rutas de estado de la sesión XMPP: ping, presencia, reconexión y cierre."""
from __future__ import annotations

from datetime import UTC, datetime
from typing import Annotated

from fastapi import APIRouter, Depends, Response
from starlette.concurrency import run_in_threadpool

from .dependencies import AccountContext, get_account
from .dto import PingResponse, PresenceRequest, ReconnectResponse, SessionDTO
from .errors import SessionUnavailable
from .session_manager import get_runtime_manager

router = APIRouter(prefix='/session', tags=['Web · Session'])


@router.get('', response_model=SessionDTO, summary='Estado de la sesión XMPP')
async def session_info(account: Annotated[AccountContext, Depends(get_account)]) -> SessionDTO:
    info = account.runtime.info()
    return SessionDTO(
        status=info['status'],
        username=info['username'],
        jid=info['jid'],
        resource=info['resource'],
        started_at=info['started_at'],
        last_ping_ms=info['last_ping_ms'],
        last_error=info['last_error'],
    )


@router.post('/ping', response_model=PingResponse, summary='Ping XMPP')
async def ping(account: Annotated[AccountContext, Depends(get_account)]) -> PingResponse:
    runtime = account.runtime
    result = await run_in_threadpool(runtime.session.ping)
    runtime.last_ping_ms = result.get('latency_ms')
    if not result.get('alive'):
        runtime.last_error = 'ping sin respuesta'
        raise SessionUnavailable('La sesión XMPP no responde.')
    return PingResponse(
        ok=True,
        latency_ms=result.get('latency_ms'),
        at=datetime.now(UTC).isoformat(timespec='milliseconds').replace('+00:00', 'Z'),
    )


@router.post('/presence', status_code=204, summary='Envía presencia')
async def presence(
    body: PresenceRequest,
    account: Annotated[AccountContext, Depends(get_account)],
) -> Response:
    runtime = account.runtime
    await run_in_threadpool(
        runtime.session.send_presence,
        show=body.show,
        status=body.status,
        priority=body.priority,
    )
    return Response(status_code=204)


@router.post('/reconnect', response_model=ReconnectResponse, summary='Recrea la sesión XMPP')
async def reconnect(
    account: Annotated[AccountContext, Depends(get_account)],
) -> ReconnectResponse:
    runtime = await get_runtime_manager().reconnect(account.username)
    return ReconnectResponse(status=runtime.info()['status'])


@router.post('/close', status_code=204, summary='Cierra la XMPP sin borrar la cookie')
async def close(account: Annotated[AccountContext, Depends(get_account)]) -> Response:
    await get_runtime_manager().close(account.username)
    return Response(status_code=204)


__all__ = ['router']
