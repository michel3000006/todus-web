"""Middlewares del BFF: X-Request-ID, Origin y CSRF."""
from __future__ import annotations

import logging
import secrets
from fnmatch import fnmatchcase
from collections.abc import Awaitable, Callable

from fastapi import FastAPI, Request, Response
from fastapi.responses import JSONResponse

from ..config import get_settings
from .auth import read_session_cookie
from .errors import BffError, CsrfFailed, OriginForbidden, error_payload, new_request_id

logger = logging.getLogger(__name__)

API_PREFIX = '/api/v1'
CSRF_EXEMPT = {
    f'{API_PREFIX}/auth/login',
    f'{API_PREFIX}/health',
    f'{API_PREFIX}/ready',
}

MUTATING_METHODS = {'POST', 'PUT', 'PATCH', 'DELETE'}

Handler = Callable[[Request], Awaitable[Response]]


def _error_response(exc: BffError, request_id: str | None) -> JSONResponse:
    headers: dict[str, str] = {}
    if request_id:
        headers['X-Request-ID'] = request_id
    return JSONResponse(
        status_code=exc.status_code,
        content=error_payload(exc, request_id),
        headers=headers,
    )


def _origin_allowed(origin: str, allowed: list[str]) -> bool:
    return any(entry == origin or fnmatchcase(origin, entry) for entry in allowed)


def _check_origin(request: Request) -> None:
    settings = get_settings()
    origin = request.headers.get('origin')
    if origin:
        if not _origin_allowed(origin, settings.web_allowed_origins):
            logger.warning(
                'Origen rechazado por el BFF: %r (permitidos: %r)',
                origin,
                settings.web_allowed_origins,
            )
            raise OriginForbidden()
        return
    # Sin Origin solo se acepta en desarrollo local (cookie no Secure).
    if settings.web_cookie_secure:
        raise OriginForbidden('Falta la cabecera Origin en una petición mutable.')


def _check_csrf(request: Request) -> None:
    settings = get_settings()
    raw = request.cookies.get(settings.web_cookie_name)
    if not raw:
        # Sin cookie, la dependencia de auth devolverá 401. No es un fallo CSRF.
        return
    try:
        cookie = read_session_cookie(raw)
    except BffError:
        return
    header = request.headers.get('x-csrf-token') or ''
    if not header or not secrets.compare_digest(header, cookie.csrf):
        raise CsrfFailed()


async def _csrf_middleware(request: Request, call_next: Handler) -> Response:
    path = request.url.path
    if request.method in MUTATING_METHODS and path.startswith(API_PREFIX) and path not in CSRF_EXEMPT:
        try:
            _check_origin(request)
            _check_csrf(request)
        except BffError as exc:
            return _error_response(exc, getattr(request.state, 'request_id', None))
    return await call_next(request)


async def _request_id_middleware(request: Request, call_next: Handler) -> Response:
    request_id = request.headers.get('x-request-id') or new_request_id()
    request.state.request_id = request_id
    response = await call_next(request)
    response.headers.setdefault('X-Request-ID', request_id)
    if request.url.path.startswith(API_PREFIX):
        response.headers.setdefault('Cache-Control', 'no-store')
    response.headers.setdefault('Vary', 'Origin')
    return response


def install_web_middleware(app: FastAPI) -> None:
    """Instala CSRF (interno), request-id y deja que CORS se añada después."""
    app.middleware('http')(_csrf_middleware)
    app.middleware('http')(_request_id_middleware)


__all__ = ['install_web_middleware']
