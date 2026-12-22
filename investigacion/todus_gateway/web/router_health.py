"""Health y readiness del BFF (sin autenticación y sin tocar ToDus)."""
from __future__ import annotations

import time

from fastapi import APIRouter

from ..config import APP_VERSION
from .dto import HealthResponse, ReadyResponse
from .features import features_dict

router = APIRouter(tags=['Web · Health'])

_STARTED_AT = time.monotonic()


@router.get('/health', response_model=HealthResponse, summary='Estado del BFF')
def health() -> HealthResponse:
    return HealthResponse(
        status='ok',
        version=APP_VERSION,
        uptime_seconds=round(time.monotonic() - _STARTED_AT, 1),
        features=features_dict(),
    )


@router.get('/ready', response_model=ReadyResponse, summary='Readiness del proceso')
def ready() -> ReadyResponse:
    return ReadyResponse(ready=True)


__all__ = ['router']
