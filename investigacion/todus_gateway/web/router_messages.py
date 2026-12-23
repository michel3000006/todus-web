"""Rutas de envío de mensajes del BFF."""
from __future__ import annotations

from typing import Annotated

from fastapi import APIRouter, Depends

from ..config import get_settings
from .dependencies import AccountContext, get_account
from .dto import (
    ChatMarkerBffRequest,
    MarkerBffRequest,
    MessageReceiptRequest,
    MessageReceiptResponse,
    MessageSendRequest,
    TdackBffRequest,
)
from .errors import BadRequestError, UpstreamError
from .session_manager import AccountRuntime
from .xmpp_ops import send_chat_marker, send_marker, send_tdack

router = APIRouter(prefix='/messages', tags=['Web · Mensajes'])

def _esc(value: object) -> str:
    return (
        str(value)
        .replace('&', '&amp;')
        .replace('<', '&lt;')
        .replace('>', '&gt;')
        .replace('"', '&quot;')
    )


def _reply_extension(reply_to_id: str | None) -> str:
    if not reply_to_id:
        return ''
    # Extensión mínima de respuesta/cita. No hay spec pública confirmada;
    # se envía como metadato para clientes que lo soporten y se conserva localmente.
    rid = _esc(reply_to_id)
    return f'<reply xmlns="todus:reply:n" mi="{rid}" message_id="{rid}"/>'


def _media_extension(kind: str, du: str, url: str, caption: str, stanza_id: str) -> str:
    url_e = _esc(url)
    caption_attr = _esc(caption)
    name = _esc(url.rsplit('/', 1)[-1] or kind)
    sid = _esc(stanza_id)
    if kind == 'image':
        return f'<image xmlns="image:n" i="{sid}" mi="{sid}" url="{url_e}" n="{name}" s="0" c="{caption_attr}"/>'
    if kind == 'video':
        return f'<video xmlns="video:n" i="{sid}" mi="{sid}" url="{url_e}" n="{name}" s="0" c="{caption_attr}"/>'
    if kind in ('audio', 'voice'):
        tag = 'voice' if kind == 'voice' else 'audio'
        return f'<{tag} xmlns="{tag}:n" i="{sid}" mi="{sid}" url="{url_e}" n="{name}" s="0"/>'
    if kind == 'sticker':
        return f'<sticker xmlns="sticker:n" i="{sid}" mi="{sid}" url="{url_e}" n="{name}" s="0"/>'
    return f'<file xmlns="file:n" i="{sid}" mi="{sid}" url="{url_e}" n="{name}" s="0" c="{caption_attr}"/>'


def _send_media_message(session, to_jid: str, kind: str, du: str, url: str, caption: str, *, stanza_id: str, extra_extensions: str = '') -> str:
    ext = extra_extensions + _media_extension(kind, du, url, caption, stanza_id)
    return session.send_message(to_jid, caption or '', extensions=ext, msg_type='chat', stanza_id=stanza_id)


def _send_location_message(session, to_jid: str, lat: float, lon: float, name: str, *, stanza_id: str, extra_extensions: str = '') -> str:
    ext = extra_extensions + f'<location xmlns="location:n" i="{_esc(stanza_id)}" mi="{_esc(stanza_id)}" lat="{lat}" lon="{lon}" n="{_esc(name)}"/>'
    return session.send_message(to_jid, name or '', extensions=ext, msg_type='chat', stanza_id=stanza_id)


def _send_mention_message(session, to_jid: str, body: str, mention_jid: str, *, stanza_id: str, extra_extensions: str = '') -> str:
    mention = _esc(mention_jid)
    ext = extra_extensions + f'<mention xmlns="mention:n" o="0" l="{len(body)}" ui="{mention}"/>'
    return session.send_message(to_jid, body or '', extensions=ext, msg_type='chat', stanza_id=stanza_id)


def _send_reaction_message(session, to_jid: str, reaction_to_id: str, emoji: str, *, stanza_id: str, extra_extensions: str = '') -> str:
    ext = extra_extensions + f'<reaction xmlns="reaction:n" i="{_esc(stanza_id)}" mi="{_esc(reaction_to_id)}" mir="{_esc(reaction_to_id)}" rc="{_esc(emoji)}"/>'
    return session.send_message(to_jid, '', extensions=ext, msg_type='chat', stanza_id=stanza_id)



@router.post(
    '/send',
    summary='Envía un mensaje (cualquier tipo)',
    description='`POST /messages/send` con idempotencia por `client_id`. Soporta texto, imagen, archivo, audio, voz, vídeo, sticker, ubicación, mención y reacción.',
    responses={400: {'description': 'VALIDATION_ERROR'}, 409: {'description': 'CONFLICT'}},
)
async def messages_send(
    body: MessageSendRequest,
    account: Annotated[AccountContext, Depends(get_account)],
) -> dict[str, str]:
    settings = get_settings()
    runtime: AccountRuntime = account.runtime

    to_jid = body.to if '@' in body.to else f'{body.to}@{settings.domain}'

    try:
        reply_ext = _reply_extension(body.reply_to_id) if body.reply_to_id else ""
        if body.type == 'text':
            if reply_ext:
                stanza_id = runtime.session.send_message(
                    to_jid,
                    body.body or '',
                    extensions=reply_ext,
                    msg_type='chat',
                    stanza_id=body.client_id,
                )
                stanza_ids = [stanza_id]
            else:
                stanza_ids = runtime.session.send_text(
                    to_jid,
                    body.body or '',
                    msg_type='chat',
                    stanza_id=body.client_id,
                )
        elif body.type in ('image', 'file', 'audio', 'voice', 'video', 'sticker'):
            if not body.media_du or not body.media_url:
                raise BadRequestError('Faltan datos multimedia (media_du/media_url).')
            stanza_id = _send_media_message(
                runtime.session,
                to_jid,
                body.type,
                body.media_du,
                body.media_url,
                body.caption or body.body or '',
                stanza_id=body.client_id,
                extra_extensions=reply_ext,
            )
            stanza_ids = [stanza_id]
        elif body.type == 'location':
            stanza_id = _send_location_message(
                runtime.session,
                to_jid,
                body.latitude or 0.0,
                body.longitude or 0.0,
                body.location_name or body.body or '',
                stanza_id=body.client_id,
                extra_extensions=reply_ext,
            )
            stanza_ids = [stanza_id]
        elif body.type == 'mention':
            stanza_id = _send_mention_message(
                runtime.session,
                to_jid,
                body.body or '',
                body.mention_jid or '',
                stanza_id=body.client_id,
                extra_extensions=reply_ext,
            )
            stanza_ids = [stanza_id]
        elif body.type == 'reaction':
            stanza_id = _send_reaction_message(
                runtime.session,
                to_jid,
                body.reaction_to_id or '',
                body.reaction_emoji or body.body or '',
                stanza_id=body.client_id,
                extra_extensions=reply_ext,
            )
            stanza_ids = [stanza_id]
        else:
            raise ValueError(f'Tipo de mensaje no soportado: {body.type}')
    except Exception as exc:
        raise UpstreamError(
            'No se pudo enviar el mensaje.',
            details={'upstream': type(exc).__name__, 'type': body.type},
        ) from exc

    return {
        'session_id': runtime.session_id,
        'client_id': body.client_id,
        'stanza_ids': ','.join(stanza_ids),
    }


@router.post(
    '/receipts',
    summary='Envía acuses de recibo (ACK)',
    description='`POST /messages/receipts` marca mensajes como entregados o leídos.',
    responses={400: {'description': 'VALIDATION_ERROR'}, 502: {'description': 'UPSTREAM_ERROR'}},
)
async def messages_receipts(
    body: MessageReceiptRequest,
    account: Annotated[AccountContext, Depends(get_account)],
) -> MessageReceiptResponse:
    runtime: AccountRuntime = account.runtime
    state = 'displayed' if body.receipt_type == 'read' else 'received'
    acknowledged = 0
    try:
        for message_id in body.message_ids:
            send_chat_marker(
                runtime.session,
                message_id=message_id,
                state=state,
                to=body.to,
            )
            acknowledged += 1
    except ValueError as exc:
        raise BadRequestError(str(exc)) from exc
    except Exception as exc:
        raise UpstreamError(
            'No se pudieron enviar los acuses de recibo.',
            details={'upstream': type(exc).__name__, 'receipt_type': body.receipt_type},
        ) from exc

    return MessageReceiptResponse(
        session_id=runtime.session_id,
        acknowledged=acknowledged,
        receipt_type=body.receipt_type,
    )


@router.post(
    '/tdack',
    summary='Envía un acuse de stream ToDus (tdack)',
    description='`POST /messages/tdack` con `{to?, mi, o}`.',
    responses={400: {'description': 'VALIDATION_ERROR'}, 502: {'description': 'UPSTREAM_ERROR'}},
)
async def messages_tdack(
    body: TdackBffRequest,
    account: Annotated[AccountContext, Depends(get_account)],
) -> dict[str, object]:
    runtime: AccountRuntime = account.runtime
    try:
        send_tdack(runtime.session, message_id=body.mi, origin=body.o)
    except Exception as exc:
        raise UpstreamError(
            'No se pudo enviar el acuse tdack.',
            details={'upstream': type(exc).__name__},
        ) from exc
    return {'ok': True, 'session_id': runtime.session_id, 'mi': body.mi}


@router.post(
    '/marker',
    summary='Envía un marcador de lectura propio de ToDus',
    description='`POST /messages/marker` con `{to?, message_id, marker, room?}`.',
    responses={400: {'description': 'VALIDATION_ERROR'}, 502: {'description': 'UPSTREAM_ERROR'}},
)
async def messages_marker(
    body: MarkerBffRequest,
    account: Annotated[AccountContext, Depends(get_account)],
) -> dict[str, object]:
    runtime: AccountRuntime = account.runtime
    room = body.room or body.to
    if not room:
        raise BadRequestError('Falta el chat (`to` o `room`) del marcador.')
    try:
        send_marker(runtime.session, message_id=body.message_id, room=room, marker=body.marker)
    except Exception as exc:
        raise UpstreamError(
            'No se pudo enviar el marcador.',
            details={'upstream': type(exc).__name__},
        ) from exc
    return {'ok': True, 'session_id': runtime.session_id}


@router.post(
    '/chat-marker',
    summary='Envía una marca de chat XEP-0333',
    description='`POST /messages/chat-marker` con `{to?, message_id, state}`.',
    responses={400: {'description': 'VALIDATION_ERROR'}, 502: {'description': 'UPSTREAM_ERROR'}},
)
async def messages_chat_marker(
    body: ChatMarkerBffRequest,
    account: Annotated[AccountContext, Depends(get_account)],
) -> dict[str, object]:
    runtime: AccountRuntime = account.runtime
    try:
        send_chat_marker(
            runtime.session,
            message_id=body.message_id,
            state=body.state,
            to=body.to,
        )
    except ValueError as exc:
        raise BadRequestError(str(exc)) from exc
    except Exception as exc:
        raise UpstreamError(
            'No se pudo enviar la marca de chat.',
            details={'upstream': type(exc).__name__},
        ) from exc
    return {'ok': True, 'session_id': runtime.session_id, 'state': body.state}


__all__ = ['router']