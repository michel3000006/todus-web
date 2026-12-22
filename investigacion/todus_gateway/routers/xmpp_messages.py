"""Envío de mensajes y extensiones ToDus."""
# ruff: noqa: I001  (``cliente.xmpp`` debe importarse después de configurar sys.path)
from __future__ import annotations

import time
from typing import Annotated

from fastapi import APIRouter, Depends

from ..deps import session_dep
from ..errors import BadRequestError
from ..sessions import XmppSession
from ..xmpp_models import (
    AudioMessageRequest,
    ChatMarkerRequest,
    FileMessageRequest,
    ImageMessageRequest,
    LocationMessageRequest,
    MarkerRequest,
    MentionMessageRequest,
    MessageSendResponse,
    ReactionMessageRequest,
    StickerMessageRequest,
    TdackRequest,
    TextMessageRequest,
    VideoMessageRequest,
    VoiceMessageRequest,
)

from cliente.xmpp import todus as T
from cliente.xmpp.stream import NS_CLIENT

router = APIRouter(prefix="/xmpp/sessions", tags=["XMPP · Messages"])


def _now_id(prefix: str) -> str:
    return f"{prefix}-{int(time.time() * 1000)}"


@router.post(
    "/{session_id}/messages/text",
    response_model=MessageSendResponse,
    summary="Envía un mensaje de texto",
    description=(
        "Envía `<body>` y trocea automáticamente a 8192 bytes UTF-8 con la extensión "
        "`msg:fragment:n` (`msgId`, `index`, `total`) cuando hace falta."
    ),
)
def send_text(
    body: TextMessageRequest,
    session: Annotated[XmppSession, Depends(session_dep)],
) -> MessageSendResponse:
    ids = session.send_text(
        body.to, body.text, msg_type=body.msg_type, stanza_id=body.stanza_id
    )
    return MessageSendResponse(session_id=session.session_id, stanza_ids=ids)


@router.post(
    "/{session_id}/messages/image",
    response_model=MessageSendResponse,
    summary="Envía una imagen",
    description="Extensión `image:n` con `i`, `mi`, `url`, `n`, `s`, `h`, `w`, `he`, `tnail`.",
)
def send_image(
    body: ImageMessageRequest,
    session: Annotated[XmppSession, Depends(session_dep)],
) -> MessageSendResponse:
    mid = body.message_id or _now_id("img")
    ext = T.ext_image(
        id=mid,
        message_id=mid,
        url=body.url,
        name=body.name,
        size=body.size,
        hash=body.hash,
        width=body.width,
        height=body.height,
        thumbnail=body.thumbnail,
    )
    stanza = session.send_message(body.to, body.body, extensions=ext, stanza_id=mid)
    return MessageSendResponse(session_id=session.session_id, stanza_ids=[stanza])


@router.post(
    "/{session_id}/messages/file",
    response_model=MessageSendResponse,
    summary="Envía un fichero",
    description="Extensión `file:n` con `i`, `mi`, `url`, `n`, `s`, `h`.",
)
def send_file(
    body: FileMessageRequest,
    session: Annotated[XmppSession, Depends(session_dep)],
) -> MessageSendResponse:
    mid = body.message_id or _now_id("file")
    ext = T.ext_file(
        id=mid,
        message_id=mid,
        url=body.url,
        name=body.name,
        size=body.size,
        hash=body.hash,
    )
    stanza = session.send_message(body.to, body.body, extensions=ext, stanza_id=mid)
    return MessageSendResponse(session_id=session.session_id, stanza_ids=[stanza])


@router.post(
    "/{session_id}/messages/audio",
    response_model=MessageSendResponse,
    summary="Envía un audio",
    description="Extensión `audio:n` con `i`, `mi`, `url`, `n`, `s`, `d`, `h`.",
)
def send_audio(
    body: AudioMessageRequest,
    session: Annotated[XmppSession, Depends(session_dep)],
) -> MessageSendResponse:
    mid = body.message_id or _now_id("audio")
    ext = T.ext_audio(
        id=mid,
        message_id=mid,
        url=body.url,
        name=body.name,
        size=body.size,
        duration=body.duration,
        hash=body.hash,
    )
    stanza = session.send_message(body.to, body.body, extensions=ext, stanza_id=mid)
    return MessageSendResponse(session_id=session.session_id, stanza_ids=[stanza])


@router.post(
    "/{session_id}/messages/voice",
    response_model=MessageSendResponse,
    summary="Envía una nota de voz",
    description="Extensión `voice:n` con `i`, `mi`, `url`, `n`, `s`, `d`, `h`, `ws`.",
)
def send_voice(
    body: VoiceMessageRequest,
    session: Annotated[XmppSession, Depends(session_dep)],
) -> MessageSendResponse:
    mid = body.message_id or _now_id("voice")
    ext = T.ext_voice(
        id=mid,
        message_id=mid,
        url=body.url,
        name=body.name,
        size=body.size,
        duration=body.duration,
        hash=body.hash,
        wave_sample=body.wave_sample,
    )
    stanza = session.send_message(body.to, body.body, extensions=ext, stanza_id=mid)
    return MessageSendResponse(session_id=session.session_id, stanza_ids=[stanza])


@router.post(
    "/{session_id}/messages/video",
    response_model=MessageSendResponse,
    summary="Envía un vídeo",
    description="Extensión `video:n` con `i`, `mi`, `url`, `n`, `s`, `d`, `w`, `he`, `h`, `tnail`.",
)
def send_video(
    body: VideoMessageRequest,
    session: Annotated[XmppSession, Depends(session_dep)],
) -> MessageSendResponse:
    mid = body.message_id or _now_id("video")
    ext = T.ext_video(
        id=mid,
        message_id=mid,
        url=body.url,
        name=body.name,
        size=body.size,
        duration=body.duration,
        width=body.width,
        height=body.height,
        hash=body.hash,
        thumbnail=body.thumbnail,
    )
    stanza = session.send_message(body.to, body.body, extensions=ext, stanza_id=mid)
    return MessageSendResponse(session_id=session.session_id, stanza_ids=[stanza])


@router.post(
    "/{session_id}/messages/sticker",
    response_model=MessageSendResponse,
    summary="Envía un sticker",
    description="Extensión `sticker:n` con `i`, `mi`, `url`, `n`, `s`, `f`, `h`, `j`.",
)
def send_sticker(
    body: StickerMessageRequest,
    session: Annotated[XmppSession, Depends(session_dep)],
) -> MessageSendResponse:
    mid = body.message_id or _now_id("sticker")
    ext = T.ext_sticker(
        id=mid,
        message_id=mid,
        url=body.url,
        name=body.name,
        size=body.size,
        folder=body.folder,
        hash=body.hash,
        json=body.json_data,
    )
    stanza = session.send_message(body.to, body.body, extensions=ext, stanza_id=mid)
    return MessageSendResponse(session_id=session.session_id, stanza_ids=[stanza])


@router.post(
    "/{session_id}/messages/location",
    response_model=MessageSendResponse,
    summary="Envía una ubicación",
    description="Extensión `location:n` con `i`, `mi`, `lat`, `lon`, `z`, `t`.",
)
def send_location(
    body: LocationMessageRequest,
    session: Annotated[XmppSession, Depends(session_dep)],
) -> MessageSendResponse:
    mid = body.message_id or _now_id("loc")
    ext = T.ext_location(
        id=mid,
        message_id=mid,
        lat=body.lat,
        lon=body.lon,
        zoom=body.zoom,
        thumbnails=body.thumbnails,
    )
    stanza = session.send_message(body.to, body.body, extensions=ext, stanza_id=mid)
    return MessageSendResponse(session_id=session.session_id, stanza_ids=[stanza])


@router.post(
    "/{session_id}/messages/mention",
    response_model=MessageSendResponse,
    summary="Envía un texto con mención",
    description="Añade `mention:n` (`o`, `l`, `ui`) al texto.",
)
def send_mention(
    body: MentionMessageRequest,
    session: Annotated[XmppSession, Depends(session_dep)],
) -> MessageSendResponse:
    ext = T.ext_mention(
        user_id=body.user_id, offset=body.offset, length=body.length
    )
    stanza = session.send_message(body.to, body.text, extensions=ext)
    return MessageSendResponse(session_id=session.session_id, stanza_ids=[stanza])


@router.post(
    "/{session_id}/messages/reaction",
    response_model=MessageSendResponse,
    summary="Envía una reacción",
    description="Extensión `reaction:n` con `i`, `mi`, `mir`, `rc`, `ca`.",
)
def send_reaction(
    body: ReactionMessageRequest,
    session: Annotated[XmppSession, Depends(session_dep)],
) -> MessageSendResponse:
    rid = body.reaction_id or _now_id("react")
    ext = T.ext_reaction(
        id=rid,
        message_id=body.message_id,
        entity=body.entity,
        content=body.content,
        created_at=body.created_at,
    )
    stanza = session.send_message(
        body.to, body.body, extensions=ext, stanza_id=rid
    )
    return MessageSendResponse(session_id=session.session_id, stanza_ids=[stanza])


@router.post(
    "/{session_id}/messages/chat-marker",
    response_model=MessageSendResponse,
    summary="Marca de lectura XEP-0333",
    description=(
        "Envía `<displayed/>`, `<received/>` o `<deleted/>` con namespace "
        "`urn:xmpp:chat-markers:0` para que el emisor vea el tick azul. Si no se "
        "indica `to`, se usa el remitente del último mensaje recibido."
    ),
)
def send_chat_marker(
    body: ChatMarkerRequest,
    session: Annotated[XmppSession, Depends(session_dep)],
) -> MessageSendResponse:
    to = body.to or session.client._last_from
    if not to:
        raise BadRequestError(
            "no se sabe a quién enviar la marca: indica `to` o recibe antes un mensaje"
        )
    mid = session.client.conn.next_id("mark")
    cuerpo = T.chat_marker(body.message_id, body.state)
    session.send_raw(
        f'<message xmlns="{NS_CLIENT}" type="chat" to="{T.esc(to)}" id="{mid}">'
        f"{cuerpo}</message>"
    )
    return MessageSendResponse(session_id=session.session_id, stanza_ids=[mid])


@router.post(
    "/{session_id}/messages/marker",
    response_model=MessageSendResponse,
    summary="Marcador propio de ToDus",
    description=(
        "Envía `<status xmlns='status' mi room marker/>` al receptor "
        "`status@status.im.todus.cu`."
    ),
)
def send_marker(
    body: MarkerRequest,
    session: Annotated[XmppSession, Depends(session_dep)],
) -> MessageSendResponse:
    ext = T.marker(message_id=body.message_id, room=body.room, marker=body.marker)
    stanza = session.send_message(T.STATUS_RECEPTOR, "", extensions=ext)
    return MessageSendResponse(session_id=session.session_id, stanza_ids=[stanza])


@router.post(
    "/{session_id}/messages/tdack",
    response_model=MessageSendResponse,
    summary="Acuse de stream ToDus",
    description="Envía `<tdack mi='...' o='...'/>` (plugin `toDusSM`).",
)
def send_tdack(
    body: TdackRequest,
    session: Annotated[XmppSession, Depends(session_dep)],
) -> MessageSendResponse:
    session.send_raw(T.tdack(msg_id=body.message_id, origin=body.origin))
    return MessageSendResponse(
        session_id=session.session_id, stanza_ids=[f"tdack:{body.message_id}"]
    )
