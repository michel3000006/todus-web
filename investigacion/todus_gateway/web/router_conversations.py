"""Rutas de conversaciones del BFF: lista paginada, filtros, deep link."""
from __future__ import annotations

from typing import Annotated, Literal

from fastapi import APIRouter, Depends, Query

from ..config import get_settings
from .dependencies import AccountContext, get_account
from .dto import ConversationDTO, PaginatedConversations
from .errors import UpstreamError
from .session_manager import AccountRuntime

router = APIRouter(prefix='/conversations', tags=['Web · Conversaciones'])


@router.get(
    '',
    response_model=PaginatedConversations,
    summary='Lista paginada de conversaciones',
    description='Lista chats ordenados por último mensaje, con no leídos y filtros.',
)
async def conversations_list(
    account: Annotated[AccountContext, Depends(get_account)],
    limit: int = Query(default=50, ge=1, le=100),
    offset: int = Query(default=0, ge=0),
    pinned_first: bool = Query(default=True, description='Pineados primero'),
    unread_only: bool = Query(default=False, description='Solo no leídos'),
) -> PaginatedConversations:
    settings = get_settings()
    runtime: AccountRuntime = account.runtime

    # Filtrar por conversaciones activas en el roster/local
    iq = runtime.session.request_iq(
        f'<iq type="get" xmlns="jabber:client">'
        f'<query xmlns="todus:roster:list:2">'
        f'<limit>{limit}</limit>'
        f'<offset>{offset}</offset>'
        f'</query>'
        f'</iq>',
        timeout=settings.iq_timeout,
    )

    conversations: list[ConversationDTO] = []
    for node in iq.iter():
        if node.tag.endswith('}contact') or node.tag.endswith('}item') or node.tag.endswith('}user'):
            attrs = node.attrib
            jid = attrs.get('jid', '')
            if not jid:
                continue
            kind = attrs.get('kind', 'direct')
            if kind not in ('direct', 'group', 'channel'):
                kind = 'direct'
            kind_typed: Literal['direct', 'group', 'channel'] = kind  # type: ignore[assignment]
            conversations.append(ConversationDTO(
                jid=jid,
                kind=kind_typed,
                title=attrs.get('name') or attrs.get('username') or jid.split('@')[0],
                subtitle=attrs.get('status') or attrs.get('presenceText'),
                avatar_url=attrs.get('avatar_url') or attrs.get('avatar-url') or None,
                last_message_id=attrs.get('last_message_id') or attrs.get('last-message-id'),
                last_message_at=attrs.get('last_message_at') or attrs.get('last-message-at'),
                last_message_preview=attrs.get('last_message_preview') or attrs.get('last-message-preview'),
                unread_count=int(attrs.get('unread_count') or attrs.get('unread-count') or 0),
                mention_count=int(attrs.get('mention_count') or attrs.get('mention-count') or 0),
                is_pinned=attrs.get('is_pinned') == 'true' or attrs.get('is-pinned') == 'true',
                is_archived=attrs.get('is_archived') == 'true' or attrs.get('is-archived') == 'true',
                is_muted=attrs.get('is_muted') == 'true' or attrs.get('is-muted') == 'true',
                last_read_at=attrs.get('last_read_at') or attrs.get('last-read-at'),
                draft_text=attrs.get('draft_text') or attrs.get('draft-text'),
                updated_at=attrs.get('updated_at') or attrs.get('updated-at') or '',
            ))

    # Ordenar: pinned first, luego por updated_at descendente
    conversations.sort(key=lambda c: (not c.is_pinned, c.updated_at or ''), reverse=True)

    # Aplicar filtro de no leídos
    if unread_only:
        conversations = [c for c in conversations if c.unread_count > 0]

    return PaginatedConversations(
        items=conversations,
        total=None,
        limit=limit,
        offset=offset,
        next_offset=offset + limit if len(conversations) == limit else None,
    )


@router.get(
    '/{jid}',
    response_model=ConversationDTO,
    summary='Detalle de una conversación',
    description='Devuelve el DTO de una conversación por JID.',
)
async def conversations_get(
    account: Annotated[AccountContext, Depends(get_account)],
    jid: str,
) -> ConversationDTO:
    settings = get_settings()
    runtime: AccountRuntime = account.runtime

    if '@' not in jid:
        jid = f'{jid}@{settings.domain}'

    try:
        iq = runtime.session.request_iq(
            f'<iq type="get" xmlns="jabber:client">'
            f'<query xmlns="todus:roster:get">'
            f'<jid>{jid}</jid>'
            f'</query>'
            f'</iq>',
            timeout=settings.iq_timeout,
        )
    except Exception as exc:
        raise UpstreamError(
            'Error obteniendo la conversación.',
            details={'upstream': type(exc).__name__},
        ) from exc

    attrs = iq.attrib
    kind = attrs.get('kind', 'direct')
    kind_typed: Literal['direct', 'group', 'channel'] = kind  # type: ignore[assignment]
    return ConversationDTO(
        jid=jid,
        kind=kind_typed,
        title=attrs.get('name') or jid.split('@')[0],
        subtitle=attrs.get('status') or None,
        avatar_url=attrs.get('avatar_url') or attrs.get('avatar-url') or None,
        last_message_id=attrs.get('last_message_id') or attrs.get('last-message-id'),
        last_message_at=attrs.get('last_message_at') or attrs.get('last-message-at'),
        last_message_preview=attrs.get('last_message_preview') or attrs.get('last-message-preview'),
        unread_count=int(attrs.get('unread_count') or attrs.get('unread-count') or 0),
        mention_count=int(attrs.get('mention_count') or attrs.get('mention-count') or 0),
        is_pinned=attrs.get('is_pinned') == 'true',
        is_archived=attrs.get('is_archived') == 'true',
        is_muted=attrs.get('is_muted') == 'true',
        last_read_at=attrs.get('last_read_at') or attrs.get('last-read-at'),
        draft_text=attrs.get('draft_text') or attrs.get('draft-text'),
        updated_at=attrs.get('updated_at') or attrs.get('updated-at') or '',
    )


__all__ = ['router']