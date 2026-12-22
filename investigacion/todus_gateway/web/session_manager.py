"""Runtime por cuenta: token ToDus, sesión XMPP, event log y bomba de eventos."""
from __future__ import annotations

import asyncio
import logging
import time
import uuid
import xml.etree.ElementTree as ET
from collections import deque
from dataclasses import dataclass, field
from typing import Any

from starlette.concurrency import run_in_threadpool

from ..config import get_settings
from ..errors import GatewayError
from ..http_ops import login_token
from ..sessions import XmppSession, get_manager
from .errors import AuthUpstreamFailed, SessionUnavailable

logger = logging.getLogger(__name__)

# Identifica esta instancia del proceso; cambia con cada reinicio de Render.
SERVER_INSTANCE = uuid.uuid4().hex

SUBSCRIBER_QUEUE_SIZE = 200


@dataclass
class Event:
    seq: int
    type: str
    payload: dict[str, Any]

    def as_dict(self) -> dict[str, Any]:
        return {"seq": self.seq, "type": self.type, "payload": self.payload}


@dataclass
class AccountRuntime:
    username: str
    token: str
    session: XmppSession
    event_log: deque[Event] = field(default_factory=lambda: deque(maxlen=get_settings().web_max_events))
    subscribers: set[asyncio.Queue[Event | None]] = field(default_factory=set)
    # `next_seq` es "uno más que el último seq emitido"; el primer evento es 1
    # para que el cursor 0 signifique "todavía no he visto nada".
    next_seq: int = 1
    last_used: float = field(default_factory=time.time)
    pump_task: asyncio.Task[None] | None = None
    lock: asyncio.Lock = field(default_factory=asyncio.Lock)
    started_at: float = field(default_factory=time.time)
    last_ping_ms: float | None = None
    last_error: str | None = None
    presence: dict[str, dict[str, Any]] = field(default_factory=dict)

    @property
    def session_id(self) -> str:
        return self.session.session_id

    def touch(self) -> None:
        self.last_used = time.time()

    def info(self) -> dict[str, Any]:
        session_info = self.session.info()
        alive = bool(session_info.get("alive")) and self.session.alive
        return {
            "status": "connected" if alive else "disconnected",
            "username": self.username,
            "jid": self.session.jid,
            "resource": self.session.resource,
            "started_at": _iso(self.started_at),
            "last_ping_ms": self.last_ping_ms,
            "last_error": self.last_error or session_info.get("last_error"),
        }


def _bare_jid(value: Any) -> str:
    if not isinstance(value, str):
        return ""
    return value.split("/", 1)[0].strip().lower()


def _local(tag: Any) -> str:
    if not isinstance(tag, str):
        return ""
    return tag.rsplit("}", 1)[-1]


def _presence_from_xml(raw_xml: str) -> dict[str, Any]:
    try:
        stanza = ET.fromstring(raw_xml)
    except Exception:  # noqa: BLE001 - XML inválido del upstream no debe romper el pump
        return {}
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


def _normalize_presence_event(item: dict[str, Any]) -> dict[str, Any]:
    show = item.get("show")
    status = item.get("status")
    priority = item.get("priority")
    if show is None and status is None and priority is None and item.get("raw_xml"):
        parsed = _presence_from_xml(str(item.get("raw_xml")))
        show = parsed.get("show")
        status = parsed.get("status")
        priority = parsed.get("priority")

    raw_show = str(show).strip().lower() if show else ""
    stanza_type = str(item.get("type") or "").strip().lower()
    if stanza_type in ("unavailable", "error") or raw_show == "offline":
        normalized = "offline"
    elif raw_show in ("chat", "away", "xa", "dnd"):
        normalized = raw_show
    elif raw_show in ("", "online"):
        normalized = "online"
    else:
        normalized = "unknown"
    return {
        "show": normalized,
        "raw_show": raw_show or None,
        "status": status if isinstance(status, str) and status.strip() else None,
        "priority": priority,
    }


def _iso(timestamp: float) -> str:
    from datetime import UTC, datetime

    return datetime.fromtimestamp(timestamp, UTC).isoformat(timespec="milliseconds").replace("+00:00", "Z")


def _normalize_message(raw: dict[str, Any]) -> dict[str, Any]:
    return {
        "seq": raw.get("seq"),
        "from_jid": raw.get("from_jid"),
        "to_jid": raw.get("to_jid"),
        "stanza_id": raw.get("stanza_id"),
        "type": raw.get("type"),
        "body": raw.get("body"),
        "extensions": raw.get("extensions") or {},
        "received_at": raw.get("received_at"),
    }


# Extensiones que solo transportan marcas de control (recibos, tdack, status).
# No son mensajes visibles y no deben publicarse por SSE ni llenar el event log.
_CONTROL_EXTENSIONS = frozenset({"chatmarker", "status", "marker", "tdack"})


def _is_control_only_message(item: dict[str, Any]) -> bool:
    body = item.get("body")
    if isinstance(body, str) and body.strip():
        return False
    extensions = item.get("extensions")
    if not isinstance(extensions, dict) or not extensions:
        return True
    return all(str(key) in _CONTROL_EXTENSIONS for key in extensions)


def _close_subscribers(runtime: AccountRuntime) -> None:
    """Termina los streams SSE activos para que el cliente reconecte."""
    for queue in list(runtime.subscribers):
        _offer(queue, None)
    runtime.subscribers.clear()


class RuntimeManager:
    """Una cuenta = un runtime. Serializable con asyncio.Lock."""

    def __init__(self) -> None:
        self._runtimes: dict[str, AccountRuntime] = {}
        self._lock = asyncio.Lock()
        self._reaper: asyncio.Task[None] | None = None
        self._closing = False

    # -- API pública ------------------------------------------------------
    async def get(self, username: str) -> AccountRuntime:
        """Devuelve el runtime vivo de la cuenta, creándolo si hace falta."""
        async with self._lock:
            runtime = self._runtimes.get(username)
            if runtime is not None and runtime.session.alive:
                runtime.touch()
                return runtime
            if runtime is not None:
                await self._teardown(runtime)
            runtime = await self._create(username)
            self._runtimes[username] = runtime
            return runtime

    async def reconnect(self, username: str) -> AccountRuntime:
        async with self._lock:
            runtime = self._runtimes.pop(username, None)
            if runtime is not None:
                await self._teardown(runtime)
            runtime = await self._create(username)
            self._runtimes[username] = runtime
            return runtime

    async def close(self, username: str) -> bool:
        async with self._lock:
            runtime = self._runtimes.pop(username, None)
            if runtime is None:
                return False
            await self._teardown(runtime)
            return True

    def peek(self, username: str) -> AccountRuntime | None:
        return self._runtimes.get(username)

    def active_count(self) -> int:
        return len(self._runtimes)

    async def close_all(self) -> None:
        self._closing = True
        if self._reaper is not None:
            self._reaper.cancel()
            try:
                await self._reaper
            except asyncio.CancelledError:
                pass
            self._reaper = None
        async with self._lock:
            runtimes = list(self._runtimes.values())
            self._runtimes.clear()
            for runtime in runtimes:
                await self._teardown(runtime)

    def start_reaper(self) -> None:
        if self._reaper is None or self._reaper.done():
            self._reaper = asyncio.create_task(self._reap_loop())

    # -- creación y cierre ------------------------------------------------
    async def _create(self, username: str) -> AccountRuntime:
        settings = get_settings()
        try:
            token = await run_in_threadpool(login_token, username)
        except GatewayError as exc:
            raise AuthUpstreamFailed(
                "ToDus no emitió un token para este teléfono.",
                details={"upstream": exc.code},
            ) from exc
        except Exception as exc:
            raise AuthUpstreamFailed("No se pudo contactar con ToDus.") from exc

        try:
            session = await run_in_threadpool(
                get_manager().create,
                username=username,
                token=token,
                resource=settings.default_resource,
            )
        except GatewayError as exc:
            raise SessionUnavailable(
                "No se pudo abrir la sesión XMPP con ToDus.",
                details={"upstream": exc.code},
            ) from exc
        except Exception as exc:
            raise SessionUnavailable("No se pudo abrir la sesión XMPP con ToDus.") from exc

        runtime = AccountRuntime(username=username, token=token, session=session)
        runtime.pump_task = asyncio.create_task(self._pump(runtime), name=f"pump-{username}")
        return runtime

    async def _teardown(self, runtime: AccountRuntime) -> None:
        if runtime.pump_task is not None:
            runtime.pump_task.cancel()
            try:
                await runtime.pump_task
            except asyncio.CancelledError:
                pass
            except Exception:
                logger.debug("La bomba de eventos falló al cerrar", exc_info=True)
            runtime.pump_task = None
        _close_subscribers(runtime)
        runtime.event_log.clear()
        try:
            await run_in_threadpool(get_manager().remove, runtime.session_id)
        except Exception:  # noqa: BLE001, S110 - el cierre no debe romper el apagado
            pass

    # -- bomba de eventos -------------------------------------------------
    def emit(self, runtime: AccountRuntime, event_type: str, payload: dict[str, Any]) -> Event:
        seq = runtime.next_seq
        runtime.next_seq += 1
        event = Event(seq=seq, type=event_type, payload=payload)
        runtime.event_log.append(event)
        for queue in list(runtime.subscribers):
            if not _offer(queue, event):
                runtime.subscribers.discard(queue)
                _offer(queue, None)
        return event

    async def _pump(self, runtime: AccountRuntime) -> None:
        inbox_cursor = 0
        event_cursor = 0
        try:
            while True:
                session = runtime.session
                if not session.alive:
                    runtime.last_error = session.info().get("last_error") or "sesión caída"
                    self.emit(
                        runtime,
                        "session",
                        {"status": "disconnected", "error": runtime.last_error},
                    )
                    _close_subscribers(runtime)
                    return

                inbox = await run_in_threadpool(session.poll_inbox, inbox_cursor, 100)
                for item in inbox.get("messages", []):
                    inbox_cursor = int(item.get("seq") or inbox_cursor)
                    if _is_control_only_message(item):
                        continue
                    self.emit(runtime, "message", {"message": _normalize_message(item)})

                events = await run_in_threadpool(session.poll_events, event_cursor, 100)
                for item in events.get("events", []):
                    event_cursor = int(item.get("seq") or event_cursor)
                    kind = "presence" if item.get("kind") == "presence" else "error"
                    payload: dict[str, Any] = {
                        "kind": item.get("kind"),
                        "from_jid": item.get("from_jid"),
                        "to_jid": item.get("to_jid"),
                        "type": item.get("type"),
                        "received_at": item.get("received_at"),
                    }
                    if kind == "presence":
                        presence = _normalize_presence_event(item)
                        payload.update(presence)
                        bare = _bare_jid(item.get("from_jid"))
                        if bare and bare != runtime.username.lower():
                            runtime.presence[bare] = {
                                "show": presence["show"],
                                "status": presence["status"],
                                "updated_at": item.get("received_at") or time.time(),
                            }
                    self.emit(runtime, kind, payload)
                await asyncio.sleep(0.4)
        except asyncio.CancelledError:
            raise
        except Exception as exc:  # noqa: BLE001
            runtime.last_error = f"{type(exc).__name__}: {exc}"
            self.emit(runtime, "error", {"code": "EVENT_PUMP", "message": runtime.last_error})
            _close_subscribers(runtime)

    # -- reaper -----------------------------------------------------------
    async def _reap_loop(self) -> None:
        while not self._closing:
            await asyncio.sleep(60)
            await self.reap_idle()

    async def reap_idle(self) -> int:
        idle_seconds = get_settings().web_idle_minutes * 60
        if idle_seconds <= 0:
            return 0
        limite = time.time() - idle_seconds
        to_close: list[str] = []
        async with self._lock:
            for username, runtime in self._runtimes.items():
                if runtime.last_used < limite and not runtime.subscribers:
                    to_close.append(username)
            for username in to_close:
                runtime = self._runtimes.pop(username)
                await self._teardown(runtime)
        return len(to_close)

    # -- suscripción ------------------------------------------------------
    def subscribe(self, runtime: AccountRuntime) -> asyncio.Queue[Event | None]:
        queue: asyncio.Queue[Event | None] = asyncio.Queue(maxsize=SUBSCRIBER_QUEUE_SIZE)
        runtime.subscribers.add(queue)
        return queue

    def unsubscribe(self, runtime: AccountRuntime, queue: asyncio.Queue[Event | None]) -> None:
        runtime.subscribers.discard(queue)

    def events_since(self, runtime: AccountRuntime, since: int | None) -> tuple[list[Event], bool, int]:
        """Reconstruye (eventos, resync_requerido, seq_más_antiguo)."""
        log = list(runtime.event_log)
        oldest = log[0].seq if log else max(runtime.next_seq - 1, 0)
        latest = log[-1].seq if log else 0
        if since is None:
            return [], False, oldest
        if since > latest:
            # Cursor de una instancia/sesión anterior con secuencia reiniciada:
            # reenviamos todo el log actual; el cliente deduplica por stanza/id.
            return log, False, oldest
        if since < oldest - 1:
            return [], True, oldest
        return [event for event in log if event.seq > since], False, oldest


def _offer(queue: asyncio.Queue[Event | None], item: Event | None) -> bool:
    try:
        queue.put_nowait(item)
        return True
    except asyncio.QueueFull:
        return False


_manager = RuntimeManager()


def get_runtime_manager() -> RuntimeManager:
    return _manager


__all__ = [
    "SERVER_INSTANCE",
    "AccountRuntime",
    "Event",
    "RuntimeManager",
    "get_runtime_manager",
]
