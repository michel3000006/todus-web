"""Rutas de Estados del BFF."""
from __future__ import annotations

from typing import Annotated, Any, Literal, cast

from fastapi import APIRouter, Depends

from ..config import get_settings
from .dependencies import AccountContext, get_account
from .dto import StatusDTO, StatusFollowResponse, StatusPublishRequest, StatusPublishResponse
from .errors import UpstreamError
from .features import get_features
from .session_manager import AccountRuntime

router = APIRouter(prefix='/status', tags=['Web · Estados'])


@router.get(
    '/{uid}',
    response_model=StatusDTO,
    summary='Leer estado de un usuario',
    description='Si `status_read=false` devuelve 503 UNAVAILABLE.',
    responses={503: {'description': 'UNAVAILABLE - Estados no desplegados'}},
)
async def status_get(
    uid: str,
    account: Annotated[AccountContext, Depends(get_account)],
) -> StatusDTO:
    features = get_features()
    if not features.status_read:
        from fastapi import HTTPException
        raise HTTPException(
            status_code=503,
            detail={'code': 'UNAVAILABLE', 'message': 'Estados no desplegados', 'feature': 'status_read'},
        )

    settings = get_settings()
    runtime: AccountRuntime = account.runtime

    if '@' not in uid:
        uid = f'{uid}@{settings.domain}'

    try:
        iq = runtime.session.request_iq(  # type: ignore[attr-defined]
            f'<iq type="get" xmlns="jabber:client">'
            f'<query xmlns="todus:status:get">'
            f'<uid>{uid}</uid>'
            f'</query>'
            f'</iq>',
            timeout=settings.iq_timeout,
        )
    except Exception as exc:
        raise UpstreamError(
            'Error consultando estado.',
            details={'upstream': type(exc).__name__},
        ) from exc

    status_payload: dict[str, Any] = {}
    raw: dict[str, Any] = {}
    updated_at: str | None = None

    # Leer nodos de estado
    for node in iq.iter():
        tag = node.tag.split('}')[-1]
        if tag == 'status':
            status_payload = dict(node.attrib)
            if node.text:
                status_payload['text'] = node.text
        elif tag == 'updated_at':
            updated_at = node.text
        elif node.text:
            raw[tag] = node.text

    return StatusDTO(uid=uid, status=status_payload, raw=raw, updated_at=updated_at)


@router.post(
    '',
    response_model=StatusPublishResponse,
    summary='Publicar un estado',
    description='`POST /status` con `content` JSON serializado. Si `status_publish=false` devuelve 503.',
    responses={400: {'description': 'VALIDATION_ERROR'}, 503: {'description': 'UNAVAILABLE - Estados no desplegados'}},
)
async def status_publish(
    body: StatusPublishRequest,
    account: Annotated[AccountContext, Depends(get_account)],
) -> StatusPublishResponse:
    features = get_features()
    if not features.status_publish:
        from fastapi import HTTPException
        raise HTTPException(
            status_code=503,
            detail={'code': 'UNAVAILABLE', 'message': 'Publicar estados no desplegado', 'feature': 'status_publish'},
        )

    settings = get_settings()
    runtime: AccountRuntime = account.runtime

    try:
        iq = runtime.session.request_iq(  # type: ignore[attr-defined]
            f'<iq type="set" xmlns="jabber:client">'
            f'<query xmlns="todus:status:put">'
            f'<content>{body.content}</content>'
            f'</query>'
            f'</iq>',
            timeout=settings.iq_timeout,
        )
    except Exception as exc:
        raise UpstreamError(
            'El servidor rechazó la publicación del estado.',
            details={'upstream': type(exc).__name__},
        ) from exc

    status_id = iq.attrib.get('status_id') or iq.attrib.get('id') or None
    return StatusPublishResponse(ok=True, status_id=status_id)


@router.delete(
    '/{status_id}',
    summary='Borrar un estado',
    description='`DELETE /status/{status_id}` devuelve 204.',
    responses={400: {'description': 'VALIDATION_ERROR'}, 503: {'description': 'UNAVAILABLE - Estados no desplegados'}},
)
async def status_delete(
    status_id: str,
    account: Annotated[AccountContext, Depends(get_account)],
) -> None:
    features = get_features()
    if not features.status_publish:
        from fastapi import HTTPException
        raise HTTPException(
            status_code=503,
            detail={'code': 'UNAVAILABLE', 'message': 'Publicar estados no desplegado', 'feature': 'status_publish'},
        )

    settings = get_settings()
    runtime: AccountRuntime = account.runtime

    try:
        runtime.session.request_iq(  # type: ignore[attr-defined]
            f'<iq type="set" xmlns="jabber:client">'
            f'<query xmlns="todus:status:delete">'
            f'<status_id>{status_id}</status_id>'
            f'</query>'
            f'</iq>',
            timeout=settings.iq_timeout,
        )
    except Exception as exc:
        raise UpstreamError(
            'El servidor rechazó el borrado del estado.',
            details={'upstream': type(exc).__name__},
        ) from exc


@router.get(
    '/follow/{uid}',
    response_model=StatusFollowResponse,
    summary='Estado de seguimiento de un usuario',
    description='Devuelve si sigues a un usuario y cuántos sigues.',
)
async def status_follow_get(
    uid: str,
    account: Annotated[AccountContext, Depends(get_account)],
) -> StatusFollowResponse:
    settings = get_settings()
    runtime: AccountRuntime = account.runtime

    if '@' not in uid:
        uid = f'{uid}@{settings.domain}'

    try:
        iq = runtime.session.request_iq(  # type: ignore[attr-defined]
            f'<iq type="get" xmlns="jabber:client">'
            f'<query xmlns="todus:status:follow">'
            f'<uid>{uid}</uid>'
            f'</query>'
            f'</iq>',
            timeout=settings.iq_timeout,
        )
    except Exception as exc:
        raise UpstreamError(
            'Error consultando seguimiento.',
            details={'upstream': type(exc).__name__},
        ) from exc

    state = iq.attrib.get('state') or iq.findtext('.//state') or 'not_following'
    follows_count_raw = iq.attrib.get('follows_count') or iq.findtext('.//follows_count') or '0'
    try:
        follows_count = int(follows_count_raw)
    except ValueError:
        follows_count = 0

    state_typed = cast(Literal['following', 'not_following'], state if state in ('following', 'not_following') else 'not_following')

    return StatusFollowResponse(uid=uid, state=state_typed, follows_count=follows_count)


@router.post(
    '/follow/{uid}',
    summary='Seguir a un usuario',
    description='`POST /status/follow/{uid}` devuelve 204.',
    responses={400: {'description': 'VALIDATION_ERROR'}, 503: {'description': 'UNAVAILABLE - Estados no desplegados'}},
)
async def status_follow(
    uid: str,
    account: Annotated[AccountContext, Depends(get_account)],
) -> None:
    settings = get_settings()
    runtime: AccountRuntime = account.runtime

    if '@' not in uid:
        uid = f'{uid}@{settings.domain}'

    try:
        runtime.session.request_iq(  # type: ignore[attr-defined]
            f'<iq type="set" xmlns="jabber:client">'
            f'<query xmlns="todus:status:follow">'
            f'<uid>{uid}</uid>'
            f'<action>follow</action>'
            f'</query>'
            f'</iq>',
            timeout=settings.iq_timeout,
        )
    except Exception as exc:
        raise UpstreamError(
            'El servidor rechazó el seguimiento.',
            details={'upstream': type(exc).__name__},
        ) from exc


@router.post(
    '/unfollow/{uid}',
    summary='Dejar de seguir a un usuario',
    description='`POST /status/unfollow/{uid}` devuelve 204.',
    responses={400: {'description': 'VALIDATION_ERROR'}, 503: {'description': 'UNAVAILABLE - Estados no desplegados'}},
)
async def status_unfollow(
    uid: str,
    account: Annotated[AccountContext, Depends(get_account)],
) -> None:
    settings = get_settings()
    runtime: AccountRuntime = account.runtime

    if '@' not in uid:
        uid = f'{uid}@{settings.domain}'

    try:
        runtime.session.request_iq(  # type: ignore[attr-defined]
            f'<iq type="set" xmlns="jabber:client">'
            f'<query xmlns="todus:status:follow">'
            f'<uid>{uid}</uid>'
            f'<action>unfollow</action>'
            f'</query>'
            f'</iq>',
            timeout=settings.iq_timeout,
        )
    except Exception as exc:
        raise UpstreamError(
            'El servidor rechazó el dejar de seguir.',
            details={'upstream': type(exc).__name__},
        ) from exc


__all__ = ['router']