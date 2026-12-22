"""SSE: formato de eventos y streaming desde el runtime de la cuenta."""
from __future__ import annotations

import asyncio
import json
from collections.abc import AsyncGenerator
from datetime import UTC, datetime
from typing import Any

from .session_manager import AccountRuntime, Event, get_runtime_manager

HEARTBEAT_SECONDS = 15.0
MAX_CONNECTION_SECONDS = 600.0


def _now_iso() -> str:
    return datetime.now(UTC).isoformat(timespec="milliseconds").replace("+00:00", "Z")


def sse_frame(event: str, data: dict[str, Any], *, seq: int | None = None, retry: int | None = None) -> str:
    lines: list[str] = []
    if retry is not None:
        lines.append(f"retry: {retry}")
    if seq is not None:
        lines.append(f"id: {seq}")
    lines.append(f"event: {event}")
    lines.append(f"data: {json.dumps(data, ensure_ascii=False, separators=(',', ':'))}")
    lines.append("")
    lines.append("")
    return "\n".join(lines)


def hello_frame(runtime: AccountRuntime, features: dict[str, bool], account: dict[str, Any], server_instance: str) -> str:
    seq = max(runtime.next_seq - 1, 0)
    return sse_frame(
        "hello",
        {
            "server_instance": server_instance,
            "seq": seq,
            "type": "hello",
            "payload": {"features": features, "account": account},
        },
        seq=seq,
        retry=3000,
    )


def resync_frame(oldest_seq: int, requested_seq: int | None) -> str:
    return sse_frame(
        "resync",
        {
            "type": "resync",
            "payload": {"oldest_seq": oldest_seq, "requested_seq": requested_seq},
        },
    )


async def stream_events(
    runtime: AccountRuntime,
    *,
    last_event_id: int | None,
    features: dict[str, bool],
    account: dict[str, Any],
    server_instance: str,
    heartbeat_seconds: float = HEARTBEAT_SECONDS,
    max_seconds: float = MAX_CONNECTION_SECONDS,
) -> AsyncGenerator[str, None]:
    """Generador SSE: hello, replay, eventos en vivo y latido periódico."""
    manager = get_runtime_manager()
    queue = manager.subscribe(runtime)
    loop = asyncio.get_running_loop()
    started = loop.time()
    try:
        runtime.touch()
        yield hello_frame(runtime, features, account, server_instance)

        replay, needs_resync, oldest = _events(runtime, last_event_id)
        if needs_resync:
            yield resync_frame(oldest, last_event_id)
        for event in replay:
            yield _event_frame(event)

        while True:
            remaining = max_seconds - (loop.time() - started)
            if remaining <= 0:
                return
            try:
                item = await asyncio.wait_for(queue.get(), timeout=min(heartbeat_seconds, remaining))
            except TimeoutError:
                yield ": heartbeat\n\n"
                continue
            if item is None:
                # El suscriptor se quedó atrás: forzamos reconexión.
                return
            runtime.touch()
            yield _event_frame(item)
    finally:
        manager.unsubscribe(runtime, queue)


def _events(runtime: AccountRuntime, last_event_id: int | None) -> tuple[list[Event], bool, int]:
    return get_runtime_manager().events_since(runtime, last_event_id)


def _event_frame(event: Event) -> str:
    return sse_frame(
        event.type,
        {"seq": event.seq, "type": event.type, "payload": event.payload},
        seq=event.seq,
    )


def sync_payload(
    runtime: AccountRuntime,
    *,
    since: int,
    server_instance: str,
) -> dict[str, Any]:
    events, needs_resync, _ = _events(runtime, since)
    return {
        "events": [
            {"seq": event.seq, "type": event.type, "payload": event.payload} for event in events
        ],
        "next": events[-1].seq if events else since,
        "resync_required": needs_resync,
        "server_instance": server_instance,
        "server_time": _now_iso(),
    }


__all__ = ["hello_frame", "sse_frame", "stream_events", "sync_payload"]
