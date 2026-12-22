"""Gestor de sesiones XMPP persistentes con lector, inbox e IQs."""
# ruff: noqa: I001  (``from . import config`` debe ejecutarse antes de ``cliente``)
from __future__ import annotations

import threading
import time
import uuid
import xml.etree.ElementTree as ET
from collections import deque
from collections.abc import Iterator
from contextlib import contextmanager
from functools import lru_cache
from typing import Any

from . import config  # noqa: F401  (configura sys.path)
from .config import get_settings
from .errors import (
    IQError,
    SessionClosedError,
    SessionNotFoundError,
    UnavailableError,
    UpstreamError,
)
from .http_ops import login_token

from cliente.xmpp import todus as T
from cliente.xmpp.client import TodusXMPPClient, parse_message
from cliente.xmpp.stream import NS_CLIENT


def _local(tag: Any) -> str:
    if not isinstance(tag, str):
        return ""
    return tag.rsplit("}", 1)[-1]


def _presence_fields(stanza: ET.Element) -> dict[str, Any]:
    """Extrae show/status/priority de una presencia XMPP."""
    show: str | None = None
    status: str | None = None
    priority: int | None = None
    for child in stanza:
        name = _local(child.tag)
        if name == "show":
            value = (child.text or "").strip().lower()
            if value:
                show = value
        elif name == "status":
            status = child.text
        elif name == "priority":
            try:
                priority = int((child.text or "").strip())
            except (TypeError, ValueError):
                priority = None
    return {"show": show, "status": status, "priority": priority}


class XmppSession:
    """Sesión XMPP viva con un único hilo lector y colas seguras."""

    def __init__(
        self,
        *,
        session_id: str,
        username: str,
        token: str,
        client: TodusXMPPClient,
        jid: str,
        domain: str,
        resource: str,
        inbox_maxlen: int = 500,
    ) -> None:
        self.session_id = session_id
        self.username = username
        self.token = token
        self.client = client
        self.jid = jid
        self.domain = domain
        self.resource = resource
        self.created_at = time.time()
        self.last_used = self.created_at
        self.messages_received = 0
        self.iqs_received = 0
        self.presence_sent = False
        self._lock = threading.RLock()
        self._io_lock = threading.Lock()
        self._cond = threading.Condition(self._lock)
        self._pending_iqs: dict[str, ET.Element] = {}
        self._inbox: deque[dict[str, Any]] = deque(maxlen=inbox_maxlen)
        self._events: deque[dict[str, Any]] = deque(maxlen=200)
        self._seq = 0
        self._event_seq = 0
        self._alive = True
        self._last_error: str | None = None
        self._stop = threading.Event()
        self._reader = threading.Thread(
            target=self._read_loop, name=f"xmpp-{session_id[:8]}", daemon=True
        )
        self._reader.start()

    # -- estado -----------------------------------------------------------
    @property
    def alive(self) -> bool:
        return self._alive and self._reader.is_alive()

    def _touch(self) -> None:
        self.last_used = time.time()

    @contextmanager
    def _sending(self) -> Iterator[None]:
        """Serializa escrituras con el lector y evita el timeout de 0.2 s."""
        with self._io_lock:
            sock = self.client.conn.sock
            if sock is not None:
                sock.settimeout(max(5.0, self.client.conn.timeout))
            yield

    def _mark_dead(self, error: str | None = None) -> None:
        self._alive = False
        self._last_error = error
        with self._cond:
            self._cond.notify_all()

    def info(self) -> dict[str, Any]:
        with self._lock:
            return {
                "session_id": self.session_id,
                "username": self.username,
                "jid": self.jid,
                "domain": self.domain,
                "resource": self.resource,
                "alive": self.alive,
                "created_at": self.created_at,
                "last_used": self.last_used,
                "messages_received": self.messages_received,
                "iqs_received": self.iqs_received,
                "presence_sent": self.presence_sent,
                "inbox_cursor": self._seq,
                "pending_iqs": len(self._pending_iqs),
                "last_error": self._last_error,
            }

    # -- lector -----------------------------------------------------------
    def _read_loop(self) -> None:
        try:
            while not self._stop.is_set():
                try:
                    with self._io_lock:
                        stanzas = self.client.conn.stream()
                except Exception as exc:  # noqa: BLE001
                    self._mark_dead(f"{type(exc).__name__}: {exc}")
                    return
                for stanza in stanzas:
                    self._dispatch(stanza)
                if not stanzas:
                    time.sleep(0.05)
        finally:
            self._alive = False
            with self._cond:
                self._cond.notify_all()

    def _dispatch(self, stanza: ET.Element) -> None:
        local = _local(stanza.tag)
        now = time.time()
        if local == "iq":
            iq_id = stanza.get("id", "")
            with self._cond:
                self.iqs_received += 1
                self._pending_iqs[iq_id] = stanza
                self._cond.notify_all()
            return
        if local == "message":
            message = parse_message(stanza)
            with self._cond:
                self._seq += 1
                self._inbox.append(
                    {
                        "seq": self._seq,
                        "from_jid": message.from_jid,
                        "to_jid": message.to_jid,
                        "stanza_id": message.stanza_id,
                        "type": message.msg_type,
                        "body": message.body,
                        "extensions": message.extensions,
                        "received_at": now,
                    }
                )
                self.messages_received += 1
                self._cond.notify_all()
            return
        if local in ("presence", "error"):
            with self._cond:
                self._event_seq += 1
                event: dict[str, Any] = {
                    "seq": self._event_seq,
                    "kind": local,
                    "from_jid": stanza.get("from"),
                    "to_jid": stanza.get("to"),
                    "type": stanza.get("type"),
                    "received_at": now,
                    "raw_xml": ET.tostring(stanza, encoding="unicode"),
                }
                if local == "presence":
                    event.update(_presence_fields(stanza))
                self._events.append(event)
                self._cond.notify_all()

    # -- IQ ---------------------------------------------------------------
    def request_iq(
        self,
        payload: str,
        *,
        iq_type: str = "get",
        to: str | None = None,
        timeout: float | None = None,
    ) -> ET.Element:
        settings = get_settings()
        wait_for = timeout if timeout is not None else settings.iq_timeout
        with self._lock:
            if not self.alive:
                raise SessionClosedError("la sesión XMPP no está viva")
            iq_id = self.client.conn.next_id("iq")
            to_attr = f' to="{T.esc(to)}"' if to else ""
            with self._sending():
                self.client.conn.send(
                    f'<iq xmlns="{NS_CLIENT}" type="{iq_type}" id="{iq_id}"{to_attr}>'
                    f"{payload}</iq>"
                )
            self._touch()
            deadline = time.time() + wait_for
            while iq_id not in self._pending_iqs:
                remaining = deadline - time.time()
                if remaining <= 0:
                    raise IQError(
                        f"tiempo agotado esperando el IQ {iq_id}",
                        extra={"iq_id": iq_id, "to": to, "timeout": wait_for},
                    )
                self._cond.wait(remaining)
            return self._pending_iqs.pop(iq_id)

    # -- presencia --------------------------------------------------------
    def send_presence(
        self,
        *,
        to: str | None = None,
        presence_type: str = "available",
        show: str | None = None,
        status: str | None = None,
        priority: int | None = None,
    ) -> None:
        with self._lock:
            if not self.alive:
                raise SessionClosedError("la sesión XMPP no está viva")
            attrs = [f'xmlns="{NS_CLIENT}"']
            if to:
                attrs.append(f'to="{T.esc(to)}"')
            if presence_type and presence_type != "available":
                attrs.append(f'type="{T.esc(presence_type)}"')
            parts = [f"<presence {' '.join(attrs)}>"]
            if show and show not in ("online", "offline"):
                parts.append(f"<show>{T.esc(show)}</show>")
            if status:
                parts.append(f"<status>{T.esc(status)}</status>")
            if priority is not None:
                parts.append(f"<priority>{int(priority)}</priority>")
            parts.append("</presence>")
            with self._sending():
                self.client.conn.send("".join(parts))
            self.presence_sent = True
            self._touch()

    # -- mensajes ---------------------------------------------------------
    def send_text(self, to: str, text: str, *, msg_type: str = "chat", stanza_id: str | None = None) -> list[str]:
        with self._lock:
            if not self.alive:
                raise SessionClosedError("la sesión XMPP no está viva")
            with self._sending():
                if stanza_id:
                    mid = self.client.conn.send_message(
                        to, text, msg_type=msg_type, stanza_id=stanza_id
                    )
                    ids = [mid]
                else:
                    ids = self.client.send_text(to, text, msg_type=msg_type)
            self._touch()
            return ids

    def send_message(self, to: str, body: str, *, extensions: str = "", msg_type: str = "chat", stanza_id: str | None = None) -> str:
        with self._lock:
            if not self.alive:
                raise SessionClosedError("la sesión XMPP no está viva")
            with self._sending():
                mid = self.client.conn.send_message(
                    to, body, extensions=extensions, msg_type=msg_type, stanza_id=stanza_id
                )
            self._touch()
            return str(mid)

    def send_raw(self, xml: str) -> None:
        with self._lock:
            if not self.alive:
                raise SessionClosedError("la sesión XMPP no está viva")
            with self._sending():
                self.client.conn.send(xml)
            self._touch()

    # -- consultas --------------------------------------------------------
    def poll_inbox(self, after: int = 0, limit: int = 100) -> dict[str, Any]:
        with self._lock:
            nuevos = [m for m in self._inbox if m["seq"] > after]
            items = nuevos[:limit]
            next_cursor = items[-1]["seq"] if items else after
            return {
                "messages": items,
                "next_cursor": next_cursor,
                "pending": max(0, len(nuevos) - len(items)),
            }

    def poll_events(self, after: int = 0, limit: int = 100) -> dict[str, Any]:
        with self._lock:
            nuevos = [e for e in self._events if e["seq"] > after]
            items = nuevos[:limit]
            next_cursor = items[-1]["seq"] if items else after
            return {
                "events": items,
                "next_cursor": next_cursor,
                "pending": max(0, len(nuevos) - len(items)),
            }

    def ping(self, timeout: float = 5.0) -> dict[str, Any]:
        start = time.perf_counter()
        try:
            self.request_iq('<query xmlns="urn:xmpp:ping"/>', timeout=timeout)
            return {
                "alive": True,
                "latency_ms": round((time.perf_counter() - start) * 1000, 1),
            }
        except Exception:  # noqa: BLE001
            return {"alive": False, "latency_ms": None}

    # -- cierre -----------------------------------------------------------
    def close(self) -> None:
        self._stop.set()
        try:
            self.send_presence(presence_type="unavailable")
        except Exception:  # noqa: BLE001, S110
            pass
        try:
            with self._lock, self._sending():
                self.client.conn.send("</stream:stream>")
        except Exception:  # noqa: BLE001, S110
            pass
        try:
            self.client.close()
        except Exception:  # noqa: BLE001, S110
            pass
        self._alive = False
        with self._cond:
            self._cond.notify_all()
        self._reader.join(timeout=3.0)


class SessionManager:
    """Registro thread-safe de sesiones XMPP vivas."""

    def __init__(self) -> None:
        self._sessions: dict[str, XmppSession] = {}
        self._lock = threading.RLock()

    def create(
        self,
        *,
        username: str,
        password: str = "",
        token: str | None = None,
        resource: str | None = None,
        domain: str | None = None,
        timeout: float | None = None,
        retries: int | None = None,
        open_presence: bool = True,
        show: str = "chat",
        status: str | None = None,
        priority: int = 10,
    ) -> XmppSession:
        settings = get_settings()
        with self._lock:
            self._cleanup_locked()
            if len(self._sessions) >= settings.max_sessions:
                raise UnavailableError(
                    "se alcanzó el máximo de sesiones XMPP",
                    extra={"max_sessions": settings.max_sessions},
                )

        token = token or login_token(username, password)
        dom = domain or settings.domain
        res = resource or settings.default_resource
        wait = timeout or settings.xmpp_timeout
        attempts = retries if retries is not None else settings.connect_retries

        last_error: Exception | None = None
        client: TodusXMPPClient | None = None
        jid = ""
        for attempt in range(1, attempts + 1):
            try:
                client = TodusXMPPClient(
                    dom, username, token, resource=res, timeout=wait
                )
                jid = client.connect()
                break
            except Exception as exc:  # noqa: BLE001
                last_error = exc
                try:
                    if client is not None:
                        client.close()
                except Exception:  # noqa: BLE001, S110
                    pass
                if attempt < attempts:
                    time.sleep(settings.connect_backoff)
        if not client or not jid:
            raise UpstreamError(
                f"no se pudo abrir la sesión XMPP: {last_error}",
                extra={"username": username, "domain": dom, "attempts": attempts},
            )

        session_id = uuid.uuid4().hex
        session = XmppSession(
            session_id=session_id,
            username=username,
            token=token,
            client=client,
            jid=jid,
            domain=dom,
            resource=res,
            inbox_maxlen=settings.inbox_maxlen,
        )
        if open_presence:
            try:
                session.send_presence(show=show, status=status, priority=priority)
            except Exception:  # noqa: BLE001, S110
                pass
        with self._lock:
            self._sessions[session_id] = session
        return session

    def get(self, session_id: str) -> XmppSession:
        with self._lock:
            session = self._sessions.get(session_id)
        if session is None:
            raise SessionNotFoundError(
                f"sesión no encontrada: {session_id}",
                extra={"session_id": session_id},
            )
        return session

    def remove(self, session_id: str) -> bool:
        with self._lock:
            session = self._sessions.pop(session_id, None)
        if session is None:
            return False
        session.close()
        return True

    def list(self) -> list[dict[str, Any]]:
        with self._lock:
            self._cleanup_locked()
            sessions = list(self._sessions.values())
        return [session.info() for session in sessions]

    def close_all(self) -> int:
        with self._lock:
            sessions = list(self._sessions.values())
            self._sessions.clear()
        for session in sessions:
            session.close()
        return len(sessions)

    def _cleanup_locked(self) -> None:
        ttl = get_settings().session_idle_ttl
        if ttl <= 0:
            return
        limite = time.time() - ttl
        muertas = [
            sid
            for sid, session in self._sessions.items()
            if not session.alive or session.last_used < limite
        ]
        for sid in muertas:
            session = self._sessions.pop(sid, None)
            if session is not None:
                session.close()


@lru_cache(maxsize=1)
def get_manager() -> SessionManager:
    return SessionManager()
