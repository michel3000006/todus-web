"""Errores uniformes del gateway y traducción desde los clientes ToDus."""
from __future__ import annotations

from typing import Any

from fastapi import Request
from fastapi.responses import JSONResponse


class GatewayError(Exception):
    """Error base con código estable y estado HTTP asociado."""

    status_code = 500
    code = "GATEWAY_ERROR"

    def __init__(
        self,
        detail: str,
        *,
        code: str | None = None,
        status_code: int | None = None,
        extra: dict[str, Any] | None = None,
    ) -> None:
        super().__init__(detail)
        self.detail = detail
        if code is not None:
            self.code = code
        if status_code is not None:
            self.status_code = status_code
        self.extra = extra or {}


class BadRequestError(GatewayError):
    status_code = 400
    code = "BAD_REQUEST"


class UnauthorizedError(GatewayError):
    status_code = 401
    code = "UNAUTHORIZED"


class ForbiddenError(GatewayError):
    status_code = 403
    code = "FORBIDDEN"


class NotFoundError(GatewayError):
    status_code = 404
    code = "NOT_FOUND"


class ConflictError(GatewayError):
    status_code = 409
    code = "CONFLICT"


class UnprocessableError(GatewayError):
    status_code = 422
    code = "UNPROCESSABLE"


class UpstreamError(GatewayError):
    status_code = 502
    code = "UPSTREAM_ERROR"


class UnavailableError(GatewayError):
    status_code = 503
    code = "UNAVAILABLE"


class SessionNotFoundError(NotFoundError):
    code = "SESSION_NOT_FOUND"


class SessionClosedError(GatewayError):
    status_code = 410
    code = "SESSION_CLOSED"


class WriteDisabledError(ForbiddenError):
    code = "WRITE_DISABLED"


class IQError(GatewayError):
    status_code = 502
    code = "IQ_ERROR"


def error_payload(exc: GatewayError, request: Request | None = None) -> dict[str, Any]:
    payload: dict[str, Any] = {
        "error": {
            "code": exc.code,
            "message": exc.detail,
        }
    }
    if exc.extra:
        payload["error"]["details"] = exc.extra
    if request is not None:
        payload["error"]["path"] = request.url.path
    return payload


async def gateway_error_handler(request: Request, exc: Exception) -> JSONResponse:
    if not isinstance(exc, GatewayError):
        raise exc
    return JSONResponse(
        status_code=exc.status_code,
        content=error_payload(exc, request),
    )
