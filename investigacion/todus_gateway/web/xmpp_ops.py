"""Operaciones XMPP concretas usadas por el BFF (offline, acuses y marcadores)."""
from __future__ import annotations

import time
import xml.etree.ElementTree as ET
from datetime import UTC, datetime
from typing import Any
from xml.sax.saxutils import escape

STATUS_RECEPTOR = "status@status.im.todus.cu"
CHAT_MARKERS_NS = "urn:xmpp:chat-markers:0"
OFFLINE_NS = "todus:offline:get"
OFFLINE_DEL_NS = "todus:offline:del"

ELIGIBLE_MESSAGE_TYPES = {
    "text",
    "image",
    "file",
    "audio",
    "voice",
    "video",
    "sticker",
    "location",
    "mention",
    "reaction",
    "contact",
    "gif",
    "button",
    "event",
    "call",
    "forward",
    "edited",
    "deleted",
    "marker",
    "tdack",
    "offline",
    "unknown",
}


def _local(tag: Any) -> str:
    if not isinstance(tag, str):
        return ""
    return tag.rsplit("}", 1)[-1]


def _attr(element: ET.Element, *names: str) -> str | None:
    for name in names:
        value = element.get(name)
        if value:
            return value
    return None


def _child_text(element: ET.Element, *names: str) -> str | None:
    for child in element:
        if _local(child.tag) in names:
            text = (child.text or "").strip()
            if text:
                return text
    return None


def _iso_stamp(raw: str | None) -> str:
    if raw:
        value = raw.strip()
        try:
            number = float(value)
        except ValueError:
            return value
        if number > 10_000_000_000:  # milisegundos
            number /= 1000.0
        return datetime.fromtimestamp(number, UTC).isoformat(timespec="milliseconds").replace("+00:00", "Z")
    return datetime.now(UTC).isoformat(timespec="milliseconds").replace("+00:00", "Z")


def offline_get_payload() -> str:
    """IQ de consulta de mensajes offline (`todus:offline:get`)."""
    return f'<query xmlns="{OFFLINE_NS}"/>'


def offline_ack_payload(message_id: str) -> str:
    """IQ que confirma/elimina un mensaje offline (`todus:offline:del`)."""
    return f'<query xmlns="{OFFLINE_DEL_NS}"><id>{escape(message_id)}</id></query>'


def fetch_offline_messages(session: Any, *, timeout: float = 10.0) -> list[dict[str, Any]]:
    """Obtiene y normaliza los mensajes offline de la sesión."""
    response = session.request_iq(offline_get_payload(), iq_type="get", timeout=timeout)
    return normalize_offline_response(response)


def acknowledge_offline_message(session: Any, message_id: str, *, timeout: float = 10.0) -> None:
    """Confirma un mensaje offline en el servidor."""
    response = session.request_iq(offline_ack_payload(message_id), iq_type="set", timeout=timeout)
    if response.get("type") == "error":
        raise RuntimeError("offline ack rejected")


def send_tdack(session: Any, *, message_id: str, origin: str) -> None:
    """Envía `<tdack mi='...' o='...'/>` (acuse de stream de ToDus)."""
    session.send_raw(f'<tdack mi="{escape(message_id)}" o="{escape(origin)}"/>')


def send_marker(session: Any, *, message_id: str, room: str, marker: str) -> None:
    """Envía el marcador propio de ToDus (`<status mi room marker/>`)."""
    extension = (
        f'<status xmlns="status" mi="{escape(message_id)}" '
        f'room="{escape(room)}" marker="{escape(marker)}"/>'
    )
    session.send_message(STATUS_RECEPTOR, "", extensions=extension)


def send_chat_marker(
    session: Any,
    *,
    message_id: str,
    state: str = "displayed",
    to: str | None = None,
) -> None:
    """Envía una marca XEP-0333 (`<displayed/>`) al remitente del mensaje."""
    if state not in {"received", "displayed", "deleted"}:
        raise ValueError(f"estado de marca inválido: {state!r}")
    client = getattr(session, "client", None)
    origin = to or getattr(client, "_last_from", None)
    if not origin:
        raise ValueError("falta el JID del destinatario de la marca")
    mid = f"mark-{int(time.time() * 1000)}"
    stanza = (
        f'<message xmlns="jabber:client" type="chat" to="{escape(origin)}" id="{mid}">'
        f'<{state} xmlns="{CHAT_MARKERS_NS}" id="{escape(message_id)}"/>'
        "</message>"
    )
    session.send_raw(stanza)


def _message_nodes(root: ET.Element) -> list[ET.Element]:
    """Devuelve los elementos que representan mensajes offline dentro del IQ."""
    candidates: list[ET.Element] = []

    def walk(node: ET.Element) -> None:
        children = [child for child in node if _local(child.tag) in {"todus_offline", "message", "m"}]
        if _local(node.tag) in {"todus_offline", "message", "m"} and not children:
            candidates.append(node)
            return
        for child in node:
            walk(child)

    walk(root)
    return candidates


def normalize_offline_response(element: ET.Element) -> list[dict[str, Any]]:
    """Convierte la respuesta IQ de offline en DTOs de mensaje entrante."""
    items: list[dict[str, Any]] = []
    seen: set[str] = set()
    for index, node in enumerate(_message_nodes(element)):
        from_jid = _attr(node, "from", "from_jid") or _child_text(node, "from", "from_jid")
        if not from_jid:
            continue
        raw_id = _attr(node, "id", "stanza_id", "mi") or _child_text(node, "id", "stanza_id")
        stamp = _attr(node, "stamp", "ts", "received_at") or _child_text(node, "stamp", "ts")
        timestamp = _iso_stamp(stamp)
        message_id = raw_id or f"offline-{index}-{int(time.time() * 1000)}"
        if message_id in seen:
            continue
        seen.add(message_id)
        raw_type = _attr(node, "type") or "text"
        msg_type = raw_type if raw_type in ELIGIBLE_MESSAGE_TYPES else "unknown"
        body = _child_text(node, "body", "b")
        if body is None:
            body = (node.text or "").strip() or None
        items.append(
            {
                "id": message_id,
                "client_id": message_id,
                "stanza_id": raw_id or message_id,
                "conversation_jid": from_jid,
                "sender_jid": from_jid,
                "sender_username": from_jid.split("@", 1)[0] if "@" in from_jid else from_jid,
                "direction": "incoming",
                "type": msg_type,
                "body": body,
                "timestamp": timestamp,
                "received_at": timestamp,
                "state": "delivered",
                "error_code": None,
                "error_message": None,
                "reply_to_id": None,
                "forwarded_from": None,
                "edited_at": None,
                "deleted_at": None,
                "reactions": [],
                "mentions": [],
                "metadata": {},
                "created_at": timestamp,
                "updated_at": timestamp,
            }
        )
    return items


def message_type_valid(value: str) -> bool:
    return value in ELIGIBLE_MESSAGE_TYPES


__all__ = [
    "acknowledge_offline_message",
    "fetch_offline_messages",
    "normalize_offline_response",
    "offline_ack_payload",
    "offline_get_payload",
    "send_chat_marker",
    "send_marker",
    "send_tdack",
]
