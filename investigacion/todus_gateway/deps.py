"""Dependencias compartidas de FastAPI."""
from __future__ import annotations

from typing import Annotated

from fastapi import Header, Request

from .config import get_settings
from .errors import UnauthorizedError, WriteDisabledError
from .sessions import XmppSession, get_manager


def extract_token(request: Request, authorization: str | None) -> str | None:
    raw = authorization or request.headers.get("x-todus-token")
    if not raw:
        return None
    value = raw.strip()
    if value.lower().startswith("bearer "):
        value = value[7:].strip()
    return value or None


def get_token(
    request: Request,
    authorization: Annotated[str | None, Header(alias="Authorization")] = None,
) -> str | None:
    return extract_token(request, authorization)


def require_token(
    request: Request,
    authorization: Annotated[str | None, Header(alias="Authorization")] = None,
) -> str:
    token = extract_token(request, authorization)
    if not token:
        raise UnauthorizedError(
            "falta el token ToDus",
            extra={"hint": "envía Authorization: <jwt> (token crudo, sin Bearer)"},
        )
    return token


def require_write() -> None:
    if not get_settings().allow_write:
        raise WriteDisabledError(
            "las operaciones de escritura están deshabilitadas",
            extra={"hint": "define TODUS_ALLOW_WRITE=true para habilitarlas"},
        )


def session_dep(session_id: str) -> XmppSession:
    return get_manager().get(session_id)
