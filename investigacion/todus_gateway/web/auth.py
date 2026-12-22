"""Contraseña de acceso, cookie firmada, CSRF y normalización de teléfono."""
from __future__ import annotations

import base64
import hashlib
import hmac
import json
import re
import secrets
from dataclasses import dataclass
from datetime import UTC, datetime, timedelta
from typing import Any

from itsdangerous import BadSignature, SignatureExpired, URLSafeTimedSerializer

from ..config import get_settings
from .errors import AuthRequired, InvalidCredentials, InvalidPhone

COOKIE_SALT = "todus-web-session"
PASSWORD_SALT = "todus-web-password"


def normalize_phone(raw: str) -> str:
    """Devuelve `53` + 8 dígitos o lanza `InvalidPhone`."""
    digits = re.sub(r"\D", "", raw or "")
    if len(digits) == 8:
        return f"53{digits}"
    if len(digits) == 10 and digits.startswith("53"):
        return digits
    raise InvalidPhone()


def password_fingerprint() -> str:
    """Huella corta de la contraseña configurada (`pwv`), para invalidar cookies."""
    settings = get_settings()
    digest = hmac.new(
        settings.web_secret.encode("utf-8"),
        f"{PASSWORD_SALT}:{settings.web_password}".encode(),
        hashlib.sha256,
    ).digest()
    return digest.hex()[:12]


def check_password(candidate: str) -> bool:
    settings = get_settings()
    expected = settings.web_password
    if not expected:
        return False
    return secrets.compare_digest(candidate.encode("utf-8"), expected.encode("utf-8"))


def verify_password_or_raise(candidate: str) -> None:
    if not check_password(candidate):
        raise InvalidCredentials()


def new_csrf_token() -> str:
    return secrets.token_urlsafe(32)


def _serializer() -> URLSafeTimedSerializer:
    return URLSafeTimedSerializer(get_settings().web_secret, salt=COOKIE_SALT)


@dataclass(frozen=True)
class SessionCookie:
    username: str
    csrf: str
    pwv: str
    issued_at: int


def create_session_cookie(username: str, csrf: str) -> tuple[str, datetime]:
    """Firma la cookie y devuelve (valor, caducidad absoluta)."""
    settings = get_settings()
    max_age = settings.web_session_days * 86400
    issued = datetime.now(UTC)
    expires = issued + timedelta(seconds=max_age)
    value = _serializer().dumps(
        {
            "sub": username,
            "csrf": csrf,
            "pwv": password_fingerprint(),
            "iat": int(issued.timestamp()),
        }
    )
    return value, expires


def read_session_cookie(value: str | None) -> SessionCookie:
    if not value:
        raise AuthRequired()
    settings = get_settings()
    max_age = settings.web_session_days * 86400
    try:
        data: Any = _serializer().loads(value, max_age=max_age)
    except SignatureExpired as exc:
        raise AuthRequired("La sesión caducó. Vuelve a entrar.") from exc
    except BadSignature as exc:
        raise AuthRequired("Cookie de sesión inválida.") from exc
    if not isinstance(data, dict):
        raise AuthRequired("Cookie de sesión inválida.")
    username = str(data.get("sub") or "")
    csrf = str(data.get("csrf") or "")
    pwv = str(data.get("pwv") or "")
    if not username or not csrf:
        raise AuthRequired("Cookie de sesión incompleta.")
    if not secrets.compare_digest(pwv, password_fingerprint()):
        raise AuthRequired("La contraseña de acceso cambió. Vuelve a entrar.")
    return SessionCookie(
        username=username,
        csrf=csrf,
        pwv=pwv,
        issued_at=int(data.get("iat") or 0),
    )


def decode_jwt_claims(token: str) -> dict[str, Any]:
    """Lee el payload del JWT de ToDus sin validar la firma (solo datos propios)."""
    try:
        payload = token.split(".")[1]
        padded = payload + "=" * (-len(payload) % 4)
        data = json.loads(base64.urlsafe_b64decode(padded))
    except (IndexError, ValueError):
        return {}
    return data if isinstance(data, dict) else {}


def account_from_username(username: str, token: str | None = None) -> dict[str, Any]:
    settings = get_settings()
    claims = decode_jwt_claims(token) if token else {}
    todus_id = claims.get("toDusId")
    return {
        "username": username,
        "jid": f"{username}@{settings.domain}",
        "todus_id": str(todus_id) if todus_id else None,
        "display_name": None,
        "avatar_url": None,
    }


__all__ = [
    "SessionCookie",
    "account_from_username",
    "check_password",
    "create_session_cookie",
    "decode_jwt_claims",
    "new_csrf_token",
    "normalize_phone",
    "password_fingerprint",
    "read_session_cookie",
    "verify_password_or_raise",
]
