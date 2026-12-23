"""Punto de entrada del gateway FastAPI de ToDus."""
from __future__ import annotations

from collections.abc import AsyncIterator
from contextlib import asynccontextmanager
from typing import Any

from fastapi import FastAPI, Request
from fastapi.encoders import jsonable_encoder
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from .config import (
    APP_DESCRIPTION,
    APP_SUMMARY,
    APP_TITLE,
    APP_VERSION,
    CONTACT,
    LICENSE_INFO,
    TAGS_METADATA,
    get_settings,
)
from .errors import GatewayError, gateway_error_handler
from .routers import http_rest, xmpp_iq, xmpp_messages, xmpp_sessions
from .routers.health import router as health_router
from .sessions import get_manager
from .web.errors import BffError, bff_error_handler
from .web.middleware import install_web_middleware
from .web.router_auth import router as web_auth_router
from .web.router_blocks import router as web_blocks_router
from .web.router_catalog import router as web_catalog_router
from .web.router_certified import router as web_certified_router
from .web.router_contacts import router as web_contacts_router
from .web.router_conversations import router as web_conversations_router
from .web.router_dev import router as web_dev_router
from .web.router_events import router as web_events_router
from .web.router_groups import router as web_groups_router
from .web.router_health import router as web_health_router
from .web.router_media import router as web_media_router
from .web.router_messages import router as web_messages_router
from .web.router_near import router as web_near_router
from .web.router_offline import router as web_offline_router
from .web.router_perfil import router as web_perfil_router
from .web.router_privacy import router as web_privacy_router
from .web.router_session import router as web_session_router
from .web.router_status import router as web_status_router
from .web.session_manager import get_runtime_manager


@asynccontextmanager
async def lifespan(_: FastAPI) -> AsyncIterator[None]:
    """Valida secretos, arranca el reaper y cierra todo al apagar el proceso."""
    settings = get_settings()
    settings.validate_web()
    get_runtime_manager().start_reaper()
    try:
        yield
    finally:
        try:
            await get_runtime_manager().close_all()
        finally:
            get_manager().close_all()


app = FastAPI(
    title=APP_TITLE,
    summary=APP_SUMMARY,
    description=APP_DESCRIPTION,
    version=APP_VERSION,
    contact=CONTACT,
    license_info=LICENSE_INFO,
    openapi_tags=TAGS_METADATA,
    docs_url="/docs",
    redoc_url="/redoc",
    openapi_url="/openapi.json",
    lifespan=lifespan,
)

install_web_middleware(app)

_settings = get_settings()
_origins = [origin for origin in _settings.cors_origins if origin != "*"]
for _origin in _settings.web_allowed_origins:
    if _origin not in _origins:
        _origins.append(_origin)
app.add_middleware(
    CORSMiddleware,
    allow_origins=_origins or ["*"],
    allow_credentials=bool(_origins),
    allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allow_headers=["Content-Type", "X-CSRF-Token", "X-Request-ID", "Last-Event-ID"],
    expose_headers=["X-Request-ID"],
    max_age=600,
)

app.add_exception_handler(GatewayError, gateway_error_handler)
app.add_exception_handler(BffError, bff_error_handler)


@app.exception_handler(RequestValidationError)
async def validation_handler(
    request: Request, exc: RequestValidationError
) -> JSONResponse:
    return JSONResponse(
        status_code=422,
        content={
            "error": {
                "code": "VALIDATION_ERROR",
                "message": "la petición no valida contra el esquema",
                "details": jsonable_encoder(exc.errors()),
                "request_id": getattr(request.state, "request_id", None),
            }
        },
    )


@app.exception_handler(Exception)
async def unhandled_handler(request: Request, exc: Exception) -> JSONResponse:
    return JSONResponse(
        status_code=500,
        content={
            "error": {
                "code": "INTERNAL_ERROR",
                "message": str(exc) or exc.__class__.__name__,
                "details": {"type": exc.__class__.__name__},
                "request_id": getattr(request.state, "request_id", None),
            }
        },
    )


app.include_router(health_router)
for router in http_rest.ROUTERS:
    app.include_router(router)
app.include_router(xmpp_sessions.router)
app.include_router(xmpp_messages.router)
for router in xmpp_iq.ROUTERS:
    app.include_router(router)

# BFF web para la SPA (cookie HttpOnly + CSRF; nunca expone el token ToDus).
for _router in (web_health_router, web_auth_router, web_session_router, web_events_router, web_contacts_router, web_conversations_router, web_messages_router, web_media_router, web_offline_router, web_perfil_router, web_groups_router, web_privacy_router, web_status_router, web_blocks_router, web_catalog_router, web_certified_router, web_near_router, web_dev_router):
    app.include_router(_router, prefix="/api/v1")


@app.get("/config", tags=["Health"], summary="Configuración efectiva (sin secretos)")
def config() -> dict[str, Any]:
    settings = get_settings()
    return {
        "environment": settings.environment,
        "domain": settings.domain,
        "muc_service": settings.muc_service,
        "channel_service": settings.channel_service,
        "status_receptor": settings.status_receptor,
        "http_timeout": settings.http_timeout,
        "xmpp_timeout": settings.xmpp_timeout,
        "iq_timeout": settings.iq_timeout,
        "connect_retries": settings.connect_retries,
        "connect_backoff": settings.connect_backoff,
        "max_sessions": settings.max_sessions,
        "session_idle_ttl": settings.session_idle_ttl,
        "inbox_maxlen": settings.inbox_maxlen,
        "allow_write": settings.allow_write,
        "default_resource": settings.default_resource,
        "cors_origins": settings.cors_origins,
        "web_allowed_origins": settings.web_allowed_origins,
        "web_cookie_secure": settings.web_cookie_secure,
        "web_cookie_samesite": settings.web_cookie_samesite,
    }


__all__ = ["app"]
