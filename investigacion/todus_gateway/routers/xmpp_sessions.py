"""Ciclo de vida de sesiones XMPP, presencia, inbox y eventos."""
from __future__ import annotations

from typing import Annotated, Any

from fastapi import APIRouter, Depends, Query

from ..deps import get_manager, session_dep
from ..errors import SessionNotFoundError
from ..models import OpenModel
from ..sessions import XmppSession
from ..xmpp_models import (
    EventResponse,
    InboxResponse,
    PingResponse,
    PresenceRequest,
    PresenceResponse,
    SessionCloseResponse,
    SessionCreateRequest,
    SessionInfo,
    SessionListResponse,
)

router = APIRouter(prefix="/xmpp/sessions", tags=["XMPP · Sessions"])


class RawStanzaRequest(OpenModel):
    xml: str


@router.post(
    "",
    response_model=SessionInfo,
    summary="Crea una sesión XMPP",
    description=(
        "Hace login REST (si no se pasa `token`), abre el stream XMPP con TLS directo, "
        "autentica con SASL PLAIN usando el JWT y enlaza el recurso. Arranca un hilo "
        "lector que demultiplexa IQs, mensajes y presencias. La sesión queda viva hasta "
        "`DELETE` o hasta superar `TODUS_SESSION_IDLE_TTL`."
    ),
    responses={
        502: {"description": "No se pudo conectar/autenticar contra im.todus.cu."},
        503: {"description": "Máximo de sesiones alcanzado."},
    },
)
def create_session(body: SessionCreateRequest) -> SessionInfo:
    session = get_manager().create(
        username=body.username,
        password=body.password,
        token=body.token,
        resource=body.resource,
        domain=body.domain,
        timeout=body.timeout,
        retries=body.retries,
        open_presence=body.open_presence,
        show=body.show,
        status=body.status,
        priority=body.priority,
    )
    return SessionInfo(**session.info())


@router.get(
    "",
    response_model=SessionListResponse,
    summary="Lista las sesiones activas",
    description="Devuelve el estado de cada sesión: JID, liveness, contadores e inbox.",
)
def list_sessions() -> SessionListResponse:
    return SessionListResponse(sessions=[SessionInfo(**info) for info in get_manager().list()])


@router.get(
    "/{session_id}",
    response_model=SessionInfo,
    summary="Estado de una sesión",
    description="Información detallada de una sesión concreta.",
)
def get_session(session: Annotated[XmppSession, Depends(session_dep)]) -> SessionInfo:
    return SessionInfo(**session.info())


@router.delete(
    "/{session_id}",
    response_model=SessionCloseResponse,
    summary="Cierra una sesión",
    description=(
        "Envía presencia `unavailable`, cierra el stream (`</stream:stream>`), cierra "
        "el socket y detiene el hilo lector."
    ),
)
def close_session(session_id: str) -> SessionCloseResponse:
    closed = get_manager().remove(session_id)
    if not closed:
        raise SessionNotFoundError(f"sesión no encontrada: {session_id}")
    return SessionCloseResponse(session_id=session_id, closed=True)


@router.post(
    "/{session_id}/presence",
    response_model=PresenceResponse,
    summary="Envía presencia",
    description=(
        "Presencia global o dirigida. `type=available` omite el atributo `type`; "
        "`show` acepta `chat`, `away`, `xa`, `dnd`."
    ),
)
def send_presence(
    body: PresenceRequest,
    session: Annotated[XmppSession, Depends(session_dep)],
) -> PresenceResponse:
    session.send_presence(
        to=body.to,
        presence_type=body.type,
        show=body.show,
        status=body.status,
        priority=body.priority,
    )
    return PresenceResponse(
        session_id=session.session_id,
        to=body.to,
        type=body.type,
        show=body.show,
        status=body.status,
        priority=body.priority,
    )


@router.get(
    "/{session_id}/ping",
    response_model=PingResponse,
    summary="Ping XMPP",
    description="Envía `<iq type='get'><query xmlns='urn:xmpp:ping'/></iq>` y mide la latencia.",
)
def ping(session: Annotated[XmppSession, Depends(session_dep)]) -> PingResponse:
    result = session.ping()
    return PingResponse(
        session_id=session.session_id,
        alive=bool(result.get("alive")),
        latency_ms=result.get("latency_ms"),
    )


@router.get(
    "/{session_id}/inbox",
    response_model=InboxResponse,
    summary="Lee mensajes recibidos",
    description=(
        "Devuelve los mensajes con `seq > after` y un `next_cursor`. No bloquea: si no "
        "hay mensajes nuevos, devuelve una lista vacía y el mismo cursor."
    ),
)
def inbox(
    session: Annotated[XmppSession, Depends(session_dep)],
    after: int = Query(default=0, ge=0, description="Último cursor consumido."),
    limit: int = Query(default=100, ge=1, le=500, description="Máximo de mensajes."),
) -> InboxResponse:
    data = session.poll_inbox(after=after, limit=limit)
    return InboxResponse(
        session_id=session.session_id,
        messages=data["messages"],
        next_cursor=data["next_cursor"],
        pending=data["pending"],
    )


@router.get(
    "/{session_id}/events",
    response_model=EventResponse,
    summary="Lee presencias y eventos",
    description="Presencias y errores de stream recibidos, con cursor incremental.",
)
def events(
    session: Annotated[XmppSession, Depends(session_dep)],
    after: int = Query(default=0, ge=0, description="Último cursor consumido."),
    limit: int = Query(default=100, ge=1, le=200, description="Máximo de eventos."),
) -> EventResponse:
    data = session.poll_events(after=after, limit=limit)
    return EventResponse(session_id=session.session_id, events=data["events"])


@router.post(
    "/{session_id}/raw",
    response_model=dict[str, Any],
    summary="Envía XML crudo por el socket",
    description=(
        "Avanza para depuración: escribe exactamente el XML indicado en el stream. "
        "No espera respuesta; usa `inbox`/`events` o el IQ genérico para leerla."
    ),
)
def raw_stanza(
    body: RawStanzaRequest,
    session: Annotated[XmppSession, Depends(session_dep)],
) -> dict[str, Any]:
    session.send_raw(body.xml)
    return {"session_id": session.session_id, "sent": True, "bytes": len(body.xml.encode())}
