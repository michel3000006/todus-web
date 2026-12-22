"""SSE y sincronización puntual de respaldo."""
from __future__ import annotations

from typing import Annotated

from fastapi import APIRouter, Depends, Header, Query
from fastapi.responses import StreamingResponse

from .dependencies import AccountContext, get_account
from .dto import SyncResponse
from .errors import ResyncRequired
from .event_bus import stream_events, sync_payload
from .features import features_dict
from .session_manager import SERVER_INSTANCE

router = APIRouter(tags=['Web · Events'])

SSE_HEADERS = {
    'Cache-Control': 'no-cache, no-transform',
    'Connection': 'keep-alive',
    'X-Accel-Buffering': 'no',
}


@router.get('/events', summary='Stream SSE de eventos de la cuenta')
async def events(
    account: Annotated[AccountContext, Depends(get_account)],
    last_event_id_header: Annotated[str | None, Header(alias='Last-Event-ID')] = None,
    last_event_id: Annotated[str | None, Query()] = None,
) -> StreamingResponse:
    raw_cursor = last_event_id_header if last_event_id_header is not None else last_event_id
    cursor: int | None = None
    if raw_cursor is not None:
        try:
            cursor = int(raw_cursor)
        except ValueError:
            cursor = None

    generator = stream_events(
        account.runtime,
        last_event_id=cursor,
        features=features_dict().model_dump(),
        account=account.account,
        server_instance=SERVER_INSTANCE,
    )
    return StreamingResponse(generator, media_type='text/event-stream', headers=SSE_HEADERS)


@router.get('/sync', response_model=SyncResponse, summary='Eventos desde un cursor')
async def sync(
    account: Annotated[AccountContext, Depends(get_account)],
    since: Annotated[int, Query(ge=0)] = 0,
) -> SyncResponse:
    payload = sync_payload(account.runtime, since=since, server_instance=SERVER_INSTANCE)
    if payload['resync_required']:
        raise ResyncRequired()
    return SyncResponse(**payload)


__all__ = ['router']
