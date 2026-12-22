"""Rutas de consola de desarrollo (solo con flag dev_console)."""
from __future__ import annotations

import logging
from typing import Annotated, Any

from fastapi import APIRouter, Depends, HTTPException, Query, status

from ..config import get_settings
from .dependencies import AccountContext, get_account
from .errors import UpstreamError

router = APIRouter(prefix='/dev', tags=['Web · Dev Console'])


def _require_dev_console(account: Annotated[AccountContext, Depends(get_account)]) -> AccountContext:
    features = account.runtime.features if hasattr(account.runtime, 'features') else {}
    if not features.get('dev_console', False):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail={'code': 'DEV_CONSOLE_DISABLED', 'message': 'Consola de desarrollo no habilitada.'},
        )
    return account


@router.get(
    '/catalog',
    summary='Catálogo (solo lectura, dev)',
    description='Alias de /catalog para la consola de desarrollo.',
)
async def dev_catalog(
    account: Annotated[AccountContext, Depends(_require_dev_console)],
    limit: int = Query(default=50, ge=1, le=100),
    offset: int = Query(default=0, ge=0),
) -> dict[str, Any]:
    from .router_catalog import catalog_list
    result = await catalog_list(account, limit, offset)
    return result.model_dump()


@router.post(
    '/iq/raw',
    summary='Enviar IQ crudo (dev)',
    description='Envía un IQ XMPP crudo directamente al servidor backend.',
)
async def dev_iq_raw(
    account: Annotated[AccountContext, Depends(_require_dev_console)],
    payload: str = Query(..., description='XML del IQ'),
) -> dict[str, Any]:
    settings = get_settings()
    runtime = account.runtime

    try:
        iq = runtime.session.request_iq(  # type: ignore[attr-defined]
            payload,
            timeout=settings.iq_timeout,
        )
        return {
            'ok': True,
            'type': iq.attrib.get('type'),
            'xml': _iq_to_xml(iq),
        }
    except Exception as exc:
        raise UpstreamError(
            'Error ejecutando IQ crudo.',
            details={'upstream': type(exc).__name__},
        ) from exc


@router.get(
    '/http/allowlist',
    summary='HTTP allowlist (dev)',
    description='Devuelve la allowlist de HTTP configurada.',
)
async def dev_http_allowlist(
    account: Annotated[AccountContext, Depends(_require_dev_console)],
) -> dict[str, Any]:
    settings = get_settings()
    return {
        'allowlist': getattr(settings, 'http_allowlist', []),
        'blocked_by_default': getattr(settings, 'http_blocked_by_default', True),
    }


@router.get(
    '/logs',
    summary='Logs del servidor (dev)',
    description='Devuelve las últimas líneas de log del servidor.',
)
async def dev_logs(
    account: Annotated[AccountContext, Depends(_require_dev_console)],
    lines: int = Query(default=50, ge=1, le=500),
) -> dict[str, Any]:

    # Capturar handlers de logging para obtener logs recientes
    log_records: list[dict[str, Any]] = []
    for handler in logging.getLogger().handlers:
        if hasattr(handler, 'stream'):
            try:
                stream = handler.stream
                if hasattr(stream, 'getvalue'):
                    content = stream.getvalue()
                    for line in content.splitlines()[-lines:]:
                        if line.strip():
                            log_records.append({'line': line})
            except (AttributeError, OSError):
                logging.getLogger(__name__).debug('No se pudo leer handler de logs', exc_info=True)

    return {
        'lines': log_records,
        'total': len(log_records),
    }


@router.get(
    '/metrics',
    summary='Métricas del servidor (dev)',
    description='Devuelve métricas básicas del servidor.',
)
async def dev_metrics(
    account: Annotated[AccountContext, Depends(_require_dev_console)],
) -> dict[str, Any]:
    try:
        import os

        import psutil

        process = psutil.Process(os.getpid())
        return {
            'cpu_percent': process.cpu_percent(),
            'memory_mb': process.memory_info().rss / 1024 / 1024,
            'threads': process.num_threads(),
            'connections': len(process.connections()),
        }
    except (ImportError, AttributeError, OSError):
        return {'error': 'psutil no disponible'}


def _iq_to_xml(iq: Any) -> str:
    import xml.etree.ElementTree as ET

    return ET.tostring(iq, encoding='unicode')


__all__ = ['router']
