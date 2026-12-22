"""Configuración central del gateway FastAPI de ToDus."""
from __future__ import annotations

import os
import sys
from functools import lru_cache
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent
PROJECT_DIR = BASE_DIR.parent
REPO_DIR = PROJECT_DIR.parent
CLIENT_API_DIR = PROJECT_DIR / "apk" / "api"

if str(CLIENT_API_DIR) not in sys.path:
    sys.path.insert(0, str(CLIENT_API_DIR))

APP_TITLE = "ToDus Gateway API"
APP_VERSION = "1.0.0"
APP_SUMMARY = (
    "Gateway HTTP + XMPP sobre la API de ToDus reconstruida por ingeniería inversa."
)

APP_DESCRIPTION = """
## Qué es esto

Gateway FastAPI que expone, con documentación tipada, **toda la superficie de
control de ToDus** reconstruida desde la APK `cu.todus.android` (2.1.2 / 30102):

* **33 operaciones HTTP/protobuf** (`auth`, `client`, `catalogue`, `certified`,
  `linkedDevice`, `report`, `stickers`, `user`) en **32 endpoints** (`token` y
  `tokenNotLive` comparten ruta y protobuf).
* **78 IQs XMPP propios** (roster, privacidad, bloqueos, grupos Muclight,
  estados, cercanía, llamadas, S3, canales, offline, versión…).
* **Mensajería XMPP**: texto, imagen, fichero, audio, voz, vídeo, sticker,
  ubicación, menciones, reacciones, marcadores de lectura y `tdack`.

## Dos planos, dos modelos de uso

### 1. Plano HTTP (sin estado)

Cada petición lleva el token de ToDus en la cabecera `Authorization` (token
crudo, **sin** el prefijo `Bearer`). Los endpoints `/http/*` son un proxy
tipado y el endpoint `/http/{service}/{method}` cubre los 32 endpoints distintos
(33 operaciones; `tokenNotLive` comparte ruta y se invoca como `token`).

### 2. Plano XMPP (con estado)

El gateway mantiene **sesiones XMPP vivas** en memoria. Crea una sesión con
`POST /xmpp/sessions` usando `username` (y opcionalmente `password`; si no se
indica, se autentica con contraseña vacía, que es lo que acepta ToDus). El
gateway hace el login REST, obtiene el JWT y lo usa como contraseña SASL PLAIN.

Todas las rutas `/xmpp/sessions/{session_id}/...` operan sobre esa sesión. Un
hilo lector propio demultiplexa IQs, mensajes y presencias para que puedas
hacer peticiones concurrentes sin perder stanzas.

## Cobertura y honestidad

* Los endpoints marcados **verified** se probaron en vivo contra
  `im.todus.cu`.
* `todus:ch:*` (canales) se documenta completo, pero el servicio
  `ch.im.todus.cu` **no resuelve por DNS** en producción: los endpoints
  devolverán `remote-server-not-found`.
* El formato de petición de `todus:users:getinfo` y `todus:users:gettodusid`
  no se pudo reconstruir (el servidor responde `ERR_USER_BAD_REQUEST`); se
  incluye el endpoint genérico para que puedas probar variantes.
* El alta de cuentas exige OTP por SMS; `reserve` no crea la cuenta.

## Aviso

Esta API habla con la infraestructura real de ToDus. Úsala solo con cuentas y
sistemas para los que tengas autorización expresa.
"""

CONTACT = {
    "name": "ToDus Gateway",
    "url": "https://github.com/anomalyco/opencode",
}

LICENSE_INFO = {"name": "Uso educativo / autorizado"}

TAGS_METADATA = [
    {"name": "Health", "description": "Estado del gateway y metadatos."},
    {
        "name": "Catalog",
        "description": (
            "Catálogo de las 33 operaciones HTTP (32 endpoints) y los 78 IQs XMPP."
        ),
    },
    {"name": "HTTP · Auth", "description": "Autenticación, reserva, registro y preview de enlaces."},
    {"name": "HTTP · Certified", "description": "Tarjetas y entidades oficiales certificadas."},
    {"name": "HTTP · Catalogue", "description": "Catálogo de productos y tiendas."},
    {"name": "HTTP · Client", "description": "Versiones y descargas del cliente ToDus."},
    {"name": "HTTP · Devices", "description": "Dispositivos vinculados."},
    {"name": "HTTP · Stickers", "description": "Packs de stickers."},
    {"name": "HTTP · Users", "description": "Perfil del usuario."},
    {"name": "HTTP · Report", "description": "Denuncia de mensajes."},
    {"name": "HTTP · Generic", "description": "Proxy genérico para cualquier operación del catálogo."},
    {"name": "XMPP · Sessions", "description": "Ciclo de vida de sesiones XMPP autenticadas."},
    {"name": "XMPP · Messages", "description": "Envío/recepción de mensajes y extensiones."},
    {"name": "XMPP · Roster", "description": "Contactos, versiones y toDusId."},
    {"name": "XMPP · Privacy", "description": "Privacidad de perfil y de grupos."},
    {"name": "XMPP · Blocks", "description": "Lista de bloqueados."},
    {"name": "XMPP · Groups", "description": "Grupos Muclight: info, miembros, unirse, administrar."},
    {"name": "XMPP · Status", "description": "Estados publicados, seguidores y seguidos."},
    {"name": "XMPP · Near", "description": "Cercanía y geolocalización."},
    {"name": "XMPP · Calls", "description": "Credenciales TURN y estado de llamadas."},
    {"name": "XMPP · S3", "description": "URLs prefirmadas de subida/descarga."},
    {"name": "XMPP · Offline", "description": "Mensajes offline."},
    {"name": "XMPP · Channels", "description": "Canales ToDus (servicio no desplegado en producción)."},
    {"name": "XMPP · Version", "description": "Información de actualización del cliente."},
    {"name": "XMPP · Generic IQ", "description": "Envío de cualquier IQ del catálogo o XML crudo."},
]


def _env(name: str, default: str) -> str:
    return os.getenv(name, default)


def _env_int(name: str, default: int) -> int:
    try:
        return int(os.getenv(name, str(default)))
    except ValueError:
        return default


def _env_float(name: str, default: float) -> float:
    try:
        return float(os.getenv(name, str(default)))
    except ValueError:
        return default


def _env_bool(name: str, default: bool) -> bool:
    raw = os.getenv(name)
    if raw is None:
        return default
    return raw.strip().lower() in {"1", "true", "yes", "on", "si", "sí"}


def _env_list(name: str, default: list[str]) -> list[str]:
    raw = os.getenv(name)
    if not raw:
        return default
    return [item.strip() for item in raw.split(",") if item.strip()]


class Settings:
    """Configuración leída de variables de entorno con prefijo ``TODUS_``."""

    def __init__(self) -> None:
        self.environment = _env("TODUS_ENV", "PROD").upper()
        self.domain = _env("TODUS_DOMAIN", "im.todus.cu")
        self.muc_service = _env("TODUS_MUC_SERVICE", "muclight.im.todus.cu")
        self.channel_service = _env("TODUS_CHANNEL_SERVICE", "ch.im.todus.cu")
        self.status_receptor = _env("TODUS_STATUS_RECEPTOR", "status@status.im.todus.cu")
        self.http_timeout = _env_float("TODUS_HTTP_TIMEOUT", 30.0)
        self.xmpp_timeout = _env_float("TODUS_XMPP_TIMEOUT", 30.0)
        self.iq_timeout = _env_float("TODUS_IQ_TIMEOUT", 10.0)
        self.connect_retries = _env_int("TODUS_CONNECT_RETRIES", 3)
        self.connect_backoff = _env_float("TODUS_CONNECT_BACKOFF", 5.0)
        self.max_sessions = _env_int("TODUS_MAX_SESSIONS", 32)
        self.session_idle_ttl = _env_int("TODUS_SESSION_IDLE_TTL", 3600)
        self.inbox_maxlen = _env_int("TODUS_INBOX_MAXLEN", 500)
        self.allow_write = _env_bool("TODUS_ALLOW_WRITE", True)
        self.default_resource = _env("TODUS_RESOURCE", "todus")
        self.cors_origins = _env_list("TODUS_CORS_ORIGINS", ["*"])

        # --- BFF web (/api/v1) -------------------------------------------
        # Sin TODUS_WEB_PASSWORD ni TODUS_WEB_SECRET el backend no arranca.
        self.web_password = _env("TODUS_WEB_PASSWORD", "")
        self.web_secret = _env("TODUS_WEB_SECRET", "")
        self.web_allowed_origins = _env_list(
            "TODUS_WEB_ALLOWED_ORIGINS",
            ["http://localhost:5173", "http://127.0.0.1:5173"],
        )
        self.web_cookie_secure = _env_bool("TODUS_WEB_COOKIE_SECURE", True)
        self.web_cookie_samesite = _env("TODUS_WEB_COOKIE_SAMESITE", "none").strip().lower()
        self.web_cookie_name = _env(
            "TODUS_WEB_COOKIE_NAME",
            "__Host-td_session" if self.web_cookie_secure else "td_session",
        )
        self.web_session_days = _env_int("TODUS_WEB_SESSION_DAYS", 30)
        self.web_idle_minutes = _env_int("TODUS_WEB_IDLE_MINUTES", 15)
        self.web_max_events = _env_int("TODUS_WEB_MAX_EVENTS", 1000)
        self.web_rate_limit_login = _env_int("TODUS_WEB_RATE_LIMIT_LOGIN", 5)
        self.web_features = _env("TODUS_WEB_FEATURES", "")
        self.web_api_base_url = _env("TODUS_WEB_API_BASE_URL", "")

    @property
    def web_configured(self) -> bool:
        return bool(self.web_password and self.web_secret)

    def validate_web(self) -> None:
        """Falla al arrancar si faltan secretos o la configuración es incoherente."""
        missing = []
        if not self.web_password:
            missing.append("TODUS_WEB_PASSWORD")
        if not self.web_secret:
            missing.append("TODUS_WEB_SECRET")
        if missing:
            raise RuntimeError(
                "El BFF web no puede arrancar sin secretos: " + ", ".join(missing)
            )
        if len(self.web_secret) < 32:
            raise RuntimeError("TODUS_WEB_SECRET debe tener al menos 32 caracteres")
        if self.web_cookie_samesite not in {"none", "lax", "strict"}:
            raise RuntimeError("TODUS_WEB_COOKIE_SAMESITE debe ser none, lax o strict")
        if self.web_cookie_samesite == "none" and not self.web_cookie_secure:
            raise RuntimeError(
                "SameSite=None exige TODUS_WEB_COOKIE_SECURE=true (los navegadores lo rechazan si no)"
            )


@lru_cache(maxsize=1)
def get_settings() -> Settings:
    return Settings()
