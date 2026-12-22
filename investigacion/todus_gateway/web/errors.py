"""Errores estables del BFF y traducción desde los errores del gateway."""
from __future__ import annotations

import uuid
from typing import Any

from fastapi import Request
from fastapi.responses import JSONResponse

from ..errors import GatewayError


def new_request_id() -> str:
    return uuid.uuid4().hex


class BffError(Exception):
    """Error del BFF con código estable, estado HTTP y detalles seguros."""

    status_code = 500
    code = "INTERNAL_ERROR"
    default_message = "Error interno."

    def __init__(
        self,
        message: str | None = None,
        *,
        code: str | None = None,
        status_code: int | None = None,
        details: dict[str, Any] | None = None,
    ) -> None:
        super().__init__(message or self.default_message)
        self.message = message or self.default_message
        if code is not None:
            self.code = code
        if status_code is not None:
            self.status_code = status_code
        self.details = details or {}


class InvalidPhone(BffError):
    status_code = 400
    code = "INVALID_PHONE"
    default_message = "El teléfono debe tener 8 dígitos (o 10 con el prefijo 53)."


class InvalidCredentials(BffError):
    status_code = 401
    code = "INVALID_CREDENTIALS"
    default_message = "Teléfono o contraseña incorrectos."


class AuthRequired(BffError):
    status_code = 401
    code = "AUTH_REQUIRED"
    default_message = "Tu sesión expiró. Vuelve a entrar."


class CsrfFailed(BffError):
    status_code = 403
    code = "CSRF_FAILED"
    default_message = "Token CSRF ausente o incorrecto."


class OriginForbidden(BffError):
    status_code = 403
    code = "ORIGIN_FORBIDDEN"
    default_message = "Origen no permitido."


class RateLimited(BffError):
    status_code = 429
    code = "RATE_LIMITED"
    default_message = "Demasiadas solicitudes. Intenta de nuevo en unos segundos."

    def __init__(self, retry_after: int = 60, *, scope: str = "api") -> None:
        super().__init__(
            "Demasiadas solicitudes. Intenta de nuevo en unos segundos.",
            details={"retry_after": retry_after, "scope": scope},
        )
        self.retry_after = retry_after


class AuthUpstreamFailed(BffError):
    status_code = 502
    code = "AUTH_UPSTREAM_FAILED"
    default_message = "ToDus no aceptó la sesión. Inténtalo de nuevo."


class SessionUnavailable(BffError):
    status_code = 503
    code = "SESSION_UNAVAILABLE"
    default_message = "No se pudo abrir la sesión con ToDus."


class UnavailableFeature(BffError):
    status_code = 503
    code = "UNAVAILABLE"

    def __init__(self, feature: str, message: str | None = None) -> None:
        super().__init__(
            message or "Esta función no está disponible en ToDus.",
            details={"feature": feature},
        )


class ResyncRequired(BffError):
    status_code = 409
    code = "RESYNC_REQUIRED"
    default_message = "El cursor de eventos es demasiado antiguo; se requiere resincronización."


class BadRequestError(BffError):
    status_code = 400
    code = "VALIDATION_ERROR"
    default_message = "La petición no es válida."


class UpstreamError(BffError):
    status_code = 502
    code = "UPSTREAM_ERROR"
    default_message = "El servidor de ToDus no respondió correctamente."


_GATEWAY_MAP: dict[str, tuple[int, str]] = {
    "UNAUTHORIZED": (401, "AUTH_REQUIRED"),
    "SESSION_NOT_FOUND": (401, "AUTH_REQUIRED"),
    "SESSION_CLOSED": (503, "SESSION_UNAVAILABLE"),
    "UNAVAILABLE": (503, "UNAVAILABLE"),
    "UPSTREAM_ERROR": (502, "UPSTREAM_ERROR"),
    "IQ_ERROR": (502, "UPSTREAM_ERROR"),
    "NOT_FOUND": (404, "NOT_FOUND"),
    "BAD_REQUEST": (400, "VALIDATION_ERROR"),
    "FORBIDDEN": (403, "FORBIDDEN"),
    "CONFLICT": (409, "CONFLICT"),
    "UNPROCESSABLE": (422, "VALIDATION_ERROR"),
    "WRITE_DISABLED": (403, "UNAVAILABLE"),
}


def from_gateway_error(exc: GatewayError) -> BffError:
    status, code = _GATEWAY_MAP.get(exc.code, (502, "UPSTREAM_ERROR"))
    details = {k: v for k, v in (exc.extra or {}).items() if k not in {"token", "password"}}
    return BffError(exc.detail, code=code, status_code=status, details=details)


def error_payload(exc: BffError, request_id: str | None) -> dict[str, Any]:
    return {
        "error": {
            "code": exc.code,
            "message": exc.message,
            "details": exc.details,
            "request_id": request_id,
        }
    }


async def bff_error_handler(request: Request, exc: Exception) -> JSONResponse:
    if not isinstance(exc, BffError):
        raise exc
    request_id = getattr(request.state, "request_id", None) or new_request_id()
    headers: dict[str, str] = {}
    if isinstance(exc, RateLimited):
        headers["Retry-After"] = str(exc.retry_after)
    return JSONResponse(
        status_code=exc.status_code,
        content=error_payload(exc, request_id),
        headers=headers,
    )


__all__ = [
    "AuthRequired",
    "AuthUpstreamFailed",
    "BadRequestError",
    "BffError",
    "CsrfFailed",
    "InvalidCredentials",
    "InvalidPhone",
    "OriginForbidden",
    "RateLimited",
    "ResyncRequired",
    "SessionUnavailable",
    "UnavailableFeature",
    "UpstreamError",
    "bff_error_handler",
    "error_payload",
    "from_gateway_error",
    "new_request_id",
]
