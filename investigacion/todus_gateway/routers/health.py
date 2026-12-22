"""Salud, raíz y catálogos de la superficie ToDus."""
from __future__ import annotations

from typing import Any

from fastapi import APIRouter

from ..config import APP_TITLE, APP_VERSION, get_settings
from ..http_ops import OPERATIONS, TOTAL_HTTP_OPERATIONS
from ..http_ops import catalog as http_catalog
from ..iq_catalog import IQ_SPECS, get_spec
from ..iq_catalog import catalog as iq_catalog
from ..models import HealthResponse, OperationCatalog, RootResponse
from ..sessions import get_manager

router = APIRouter(tags=["Health"])


@router.get(
    "/",
    response_model=RootResponse,
    summary="Raíz del gateway",
    description="Metadatos básicos y enlaces a la documentación interactiva.",
)
def root() -> RootResponse:
    return RootResponse(
        name=APP_TITLE,
        version=APP_VERSION,
        docs_url="/docs",
        openapi_url="/openapi.json",
        http_operations=TOTAL_HTTP_OPERATIONS,
        http_endpoints=len(OPERATIONS),
        xmpp_iqs=len(IQ_SPECS),
    )


@router.get(
    "/health",
    response_model=HealthResponse,
    summary="Estado del gateway",
    description=(
        "Devuelve la configuración activa, el número de sesiones XMPP vivas y si "
        "las operaciones de escritura están habilitadas."
    ),
)
def health() -> HealthResponse:
    settings = get_settings()
    return HealthResponse(
        status="ok",
        version=APP_VERSION,
        environment=settings.environment,
        domain=settings.domain,
        sessions=len(get_manager().list()),
        allow_write=settings.allow_write,
    )


@router.get(
    "/catalog/http",
    response_model=OperationCatalog,
    summary="Catálogo HTTP (33 operaciones / 32 endpoints)",
    description=(
        "Lista completa de operaciones REST reconstruidas de la APK: verbo, ruta, "
        "protobuf de entrada/salida y URL base resuelta para el entorno activo."
    ),
)
def catalog_http() -> dict[str, Any]:
    return http_catalog()


@router.get(
    "/catalog/iq",
    summary="Catálogo XMPP (78 IQs)",
    description=(
        "Lista completa de IQs propios de ToDus con namespace, elemento, tipo, "
        "destino por defecto, getters, campos de petición, estado de verificación "
        "y disponibilidad real."
    ),
)
def catalog_iq() -> dict[str, Any]:
    return iq_catalog()


@router.get(
    "/catalog/iq/{key}",
    summary="Detalle de un IQ",
    description="Devuelve la ficha de un IQ por su clave, nombre corto o namespace.",
)
def catalog_iq_one(key: str) -> dict[str, Any]:
    spec = get_spec(key)
    return {
        "key": spec.key,
        "namespace": spec.namespace,
        "element": spec.element,
        "group": spec.group,
        "type": spec.iq_type,
        "target": spec.target,
        "verified": spec.verified,
        "available": spec.available,
        "description": spec.description,
        "getters": list(spec.getters),
        "fields": [
            {
                "name": field.name,
                "type": field.type,
                "required": field.required,
                "description": field.description,
                "example": field.example,
            }
            for field in spec.fields
        ],
        "notes": spec.notes,
    }
