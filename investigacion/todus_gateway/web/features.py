"""Feature flags del BFF, configurables por entorno (fail closed por defecto)."""
from __future__ import annotations

import json
from typing import Any

from pydantic import BaseModel, ConfigDict

from ..config import get_settings


class Features(BaseModel):
    """Flags que la SPA consulta en `/auth/me` y `/health`."""

    model_config = ConfigDict(extra="allow")

    channels: bool = False
    status_read: bool = False
    status_publish: bool = False
    calls: bool = False
    dev_console: bool = False
    catalog: bool = True
    catalog_write: bool = False
    nearby: bool = True
    certified: bool = True
    sticker_packs: bool = False
    linked_devices: bool = False
    raw_messages: bool = False
    roster_write: bool = False
    blocks_write: bool = True


_TRUE = {"1", "true", "yes", "on", "si", "sí"}


def _coerce(value: Any) -> bool:
    if isinstance(value, bool):
        return value
    return str(value).strip().lower() in _TRUE


def parse_features(raw: str) -> dict[str, bool]:
    """Acepta JSON (`{"calls": true}`) o CSV (`calls=true,channels=false`)."""
    raw = (raw or "").strip()
    if not raw:
        return {}
    parsed: dict[str, bool] = {}
    if raw.startswith("{"):
        try:
            data = json.loads(raw)
        except json.JSONDecodeError:
            return {}
        if isinstance(data, dict):
            parsed = {str(key): _coerce(value) for key, value in data.items()}
        return parsed
    for item in raw.split(","):
        if not item.strip():
            continue
        key, _, value = item.partition("=")
        if key.strip():
            parsed[key.strip()] = _coerce(value or "true")
    return parsed


def get_features() -> Features:
    overrides = parse_features(get_settings().web_features)
    return Features(**{key: value for key, value in overrides.items() if key in Features.model_fields})


def features_dict() -> Features:
    """Flags completos (incluye valores por defecto) listos para un DTO."""
    return get_features()


__all__ = ["Features", "features_dict", "get_features", "parse_features"]
