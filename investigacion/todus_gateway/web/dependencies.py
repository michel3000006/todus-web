"""Dependencias del BFF: cuenta desde cookie y runtime asociado."""
from __future__ import annotations

from dataclasses import dataclass
from typing import Any

from fastapi import Request

from ..config import get_settings
from .auth import SessionCookie, read_session_cookie
from .errors import RateLimited
from .rate_limit import get_rate_limits
from .session_manager import AccountRuntime, get_runtime_manager


@dataclass
class AccountContext:
    username: str
    csrf: str
    cookie: SessionCookie
    runtime: AccountRuntime

    @property
    def account(self) -> dict[str, Any]:
        from .auth import account_from_username

        return account_from_username(self.username, self.runtime.token)


async def get_cookie(request: Request) -> SessionCookie:
    """Valida la cookie firmada sin tocar la sesión XMPP."""
    settings = get_settings()
    raw = request.cookies.get(settings.web_cookie_name)
    return read_session_cookie(raw)


async def get_account(request: Request) -> AccountContext:
    """Cookie válida + runtime vivo (recrea la sesión si hace falta)."""
    cookie = await get_cookie(request)
    retry_after = get_rate_limits().check_api(cookie.username)
    if retry_after:
        raise RateLimited(retry_after, scope='api')
    runtime = await get_runtime_manager().get(cookie.username)
    runtime.touch()
    return AccountContext(
        username=cookie.username,
        csrf=cookie.csrf,
        cookie=cookie,
        runtime=runtime,
    )


__all__ = ['AccountContext', 'get_account', 'get_cookie']
