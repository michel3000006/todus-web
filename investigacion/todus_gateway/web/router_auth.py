"""Rutas de autenticación web: login, me y logout."""
from __future__ import annotations

from datetime import UTC, datetime, timedelta
from typing import Annotated

from fastapi import APIRouter, Depends, Request, Response

from ..config import get_settings
from .auth import (
    account_from_username,
    create_session_cookie,
    new_csrf_token,
    normalize_phone,
    verify_password_or_raise,
)
from .dependencies import AccountContext, get_account, get_cookie
from .dto import AccountDTO, LoginRequest, LoginResponse, MeResponse, SessionDTO
from .errors import RateLimited
from .features import features_dict
from .profiles import fetch_user_info
from .rate_limit import get_rate_limits
from .session_manager import get_runtime_manager

router = APIRouter(prefix='/auth', tags=['Web · Auth'])


def _account_dto(
    username: str,
    token: str | None = None,
    session: object | None = None,
) -> AccountDTO:
    """Datos de cuenta con el perfil real de ToDus si se puede consultar."""
    data = account_from_username(username, token)
    if session is not None and hasattr(session, 'request_iq'):
        try:
            info = fetch_user_info(session, username, timeout=get_settings().iq_timeout)
        except Exception:  # noqa: BLE001 - el login no debe fallar por el perfil
            info = None
        if info:
            alias = info.get('alias')
            if alias:
                data['display_name'] = alias
            if info.get('avatar_url'):
                data['avatar_url'] = info['avatar_url']
            if info.get('todus_id'):
                data['todus_id'] = info['todus_id']
    return AccountDTO(**data)


def _client_ip(request: Request) -> str:
    forwarded = request.headers.get('x-forwarded-for')
    if forwarded:
        return forwarded.split(',')[0].strip()
    return request.client.host if request.client else 'desconocido'


def _expires_iso(days: int) -> str:
    moment = datetime.now(UTC) + timedelta(days=days)
    return moment.isoformat(timespec='milliseconds').replace('+00:00', 'Z')


@router.post(
    '/login',
    response_model=LoginResponse,
    summary='Login con teléfono y contraseña de acceso',
    responses={
        400: {'description': 'INVALID_PHONE'},
        401: {'description': 'INVALID_CREDENTIALS'},
        429: {'description': 'RATE_LIMITED'},
        502: {'description': 'AUTH_UPSTREAM_FAILED'},
        503: {'description': 'SESSION_UNAVAILABLE'},
    },
)
async def login(
    body: LoginRequest,
    request: Request,
    response: Response,
) -> LoginResponse:
    settings = get_settings()
    phone = normalize_phone(body.phone)
    limits = get_rate_limits()

    retry_after = limits.check_login_ip(_client_ip(request))
    if retry_after:
        raise RateLimited(retry_after, scope='login_ip')
    retry_after = limits.check_login_phone(phone)
    if retry_after:
        raise RateLimited(retry_after, scope='login_phone')

    verify_password_or_raise(body.password)

    runtime = await get_runtime_manager().get(phone)
    csrf = new_csrf_token()
    cookie_value, _ = create_session_cookie(phone, csrf)
    max_age = settings.web_session_days * 86400

    response.set_cookie(
        key=settings.web_cookie_name,
        value=cookie_value,
        max_age=max_age if body.remember else None,
        httponly=True,
        secure=settings.web_cookie_secure,
        samesite=settings.web_cookie_samesite,  # type: ignore[arg-type]
        path='/',
    )

    return LoginResponse(
        account=_account_dto(phone, runtime.token, runtime.session),
        csrf_token=csrf,
        expires_at=_expires_iso(settings.web_session_days),
        features=features_dict(),
    )


@router.get(
    '/me',
    response_model=MeResponse,
    summary='Cuenta, CSRF, flags y estado de la sesión',
    responses={401: {'description': 'AUTH_REQUIRED'}},
)
async def me(account: Annotated[AccountContext, Depends(get_account)]) -> MeResponse:
    info = account.runtime.info()
    return MeResponse(
        account=_account_dto(account.username, account.runtime.token, account.runtime.session),
        csrf_token=account.csrf,
        features=features_dict(),
        session=SessionDTO(
            status=info['status'],
            username=info['username'],
            jid=info['jid'],
            resource=info['resource'],
            started_at=info['started_at'],
            last_ping_ms=info['last_ping_ms'],
            last_error=info['last_error'],
        ),
    )


@router.post(
    '/logout',
    status_code=204,
    summary='Cierra la sesión web y la XMPP',
    responses={401: {'description': 'AUTH_REQUIRED'}, 403: {'description': 'CSRF_FAILED'}},
)
async def logout(
    response: Response,
    cookie: Annotated[object, Depends(get_cookie)],
) -> Response:
    settings = get_settings()
    username = getattr(cookie, 'username', None)
    if username:
        await get_runtime_manager().close(str(username))
    response.delete_cookie(
        key=settings.web_cookie_name,
        path='/',
        secure=settings.web_cookie_secure,
        httponly=True,
        samesite=settings.web_cookie_samesite,  # type: ignore[arg-type]
    )
    response.status_code = 204
    return response


__all__ = ['router']
