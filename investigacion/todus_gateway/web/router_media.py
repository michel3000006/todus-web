"""Rutas de multimedia (URLs prefirmadas S3/ToDus) para el BFF."""
from __future__ import annotations

from typing import Annotated, Any
from xml.sax.saxutils import escape

from fastapi import APIRouter, Depends
from pydantic import Field

from ..config import get_settings
from .dependencies import AccountContext, get_account
from .dto import StrictModel
from .errors import BadRequestError, RateLimited, UpstreamError
from .rate_limit import get_rate_limits

router = APIRouter(prefix="/media", tags=["Web · Media"])


class MediaPutUrlRequest(StrictModel):
    du: str = Field(min_length=1, max_length=512)
    url: str = Field(min_length=1, max_length=2048)
    size: int = Field(ge=0)
    room: str = Field(min_length=1, max_length=512)
    persistent: bool = True
    server: str | None = Field(default="s3", max_length=64)
    type: str = Field(default="file", min_length=1, max_length=64)


class MediaGetUrlRequest(StrictModel):
    du: str = Field(min_length=1, max_length=512)
    url: str = Field(min_length=1, max_length=2048)


def _lookup(root: Any, *names: str) -> str | None:
    """Busca un atributo/texto en el árbol IQ (ElementTree) o dict crudo."""
    # dict shape from IQResponse.model_dump() not expected here; we get ET.Element.
    if isinstance(root, dict):
        attrs = root.get("attrs") or {}
        for name in names:
            if attrs.get(name):
                return str(attrs[name])
        for child in root.get("children") or []:
            found = _lookup(child, *names)
            if found:
                return found
        return None

    # xml.etree.ElementTree.Element
    for name in names:
        value = root.attrib.get(name)
        if value:
            return value
    for node in root.iter():
        tag = node.tag.rsplit("}", 1)[-1] if isinstance(node.tag, str) else ""
        if tag in names:
            text = (node.text or "").strip()
            if text:
                return text
            for attr in ("value", "url", "put", "get", "status"):
                value = node.attrib.get(attr)
                if value:
                    return value
        for name in names:
            value = node.attrib.get(name)
            if value:
                return value
    return None


def _is_error(root: Any) -> bool:
    if isinstance(root, dict):
        return root.get("type") == "error"
    return getattr(root, "attrib", {}).get("type") == "error"


@router.post(
    "/put-url",
    summary="Solicita URLs prefirmadas para subir/descargar media",
    responses={400: {"description": "VALIDATION_ERROR"}, 429: {"description": "RATE_LIMITED"}, 502: {"description": "UPSTREAM_ERROR"}},
)
async def media_put_url(
    body: MediaPutUrlRequest,
    account: Annotated[AccountContext, Depends(get_account)],
) -> dict[str, Any]:
    settings = get_settings()
    retry_after = get_rate_limits().check_media(account.username)
    if retry_after:
        raise RateLimited(retry_after, scope="media")

    server = body.server or "s3"
    persistent = "true" if body.persistent else "false"
    payload = (
        '<query xmlns="todus:purl">'
        f"<du>{escape(body.du)}</du>"
        f"<url>{escape(body.url)}</url>"
        f"<size>{int(body.size)}</size>"
        f"<room>{escape(body.room)}</room>"
        f"<persistent>{persistent}</persistent>"
        f"<server>{escape(server)}</server>"
        f"<type>{escape(body.type)}</type>"
        "</query>"
    )
    try:
        iq = account.runtime.session.request_iq(payload, iq_type="set", timeout=settings.iq_timeout)
    except Exception as exc:
        raise UpstreamError(
            "No se pudo solicitar la URL de subida.",
            details={"upstream": type(exc).__name__},
        ) from exc

    if _is_error(iq):
        raise UpstreamError(
            "ToDus rechazó la solicitud de URL de subida.",
            details={"upstream": "iq_error"},
        )

    put_url = _lookup(iq, "put", "putUrl", "upload_url")
    get_url = _lookup(iq, "get", "getUrl", "download_url")
    if not put_url or not get_url:
        raise UpstreamError(
            "La respuesta de ToDus no incluyó URLs de media válidas.",
            details={"upstream": "media_url_missing"},
        )

    # Algunas respuestas pueden incluir headers/caducidad; se exponen si existen.
    headers: dict[str, str] = {}
    expires_at = _lookup(iq, "expires", "expires_at", "exp")
    return {
        "putUrl": put_url,
        "getUrl": get_url,
        "headers": headers,
        "expiresAt": expires_at,
    }


@router.post(
    "/get-url",
    summary="Resuelve URL de descarga de media",
    responses={400: {"description": "VALIDATION_ERROR"}, 429: {"description": "RATE_LIMITED"}, 502: {"description": "UPSTREAM_ERROR"}},
)
async def media_get_url(
    body: MediaGetUrlRequest,
    account: Annotated[AccountContext, Depends(get_account)],
) -> dict[str, Any]:
    settings = get_settings()
    retry_after = get_rate_limits().check_media(account.username)
    if retry_after:
        raise RateLimited(retry_after, scope="media")

    payload = (
        '<query xmlns="todus:gurl">'
        f"<du>{escape(body.du)}</du>"
        f"<url>{escape(body.url)}</url>"
        "</query>"
    )
    try:
        iq = account.runtime.session.request_iq(payload, iq_type="set", timeout=settings.iq_timeout)
    except Exception as exc:
        raise UpstreamError(
            "No se pudo resolver la URL de descarga.",
            details={"upstream": type(exc).__name__},
        ) from exc

    if _is_error(iq):
        raise UpstreamError(
            "ToDus rechazó la solicitud de URL de descarga.",
            details={"upstream": "iq_error"},
        )

    get_url = _lookup(iq, "url", "get", "getUrl", "download_url")
    if not get_url:
        raise UpstreamError(
            "La respuesta de ToDus no incluyó una URL de descarga válida.",
            details={"upstream": "media_url_missing"},
        )
    return {"getUrl": get_url}


__all__ = ["router"]
