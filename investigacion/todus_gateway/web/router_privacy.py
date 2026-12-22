"""Rutas de privacidad del BFF: ver y actualizar configuración de privacidad."""
from __future__ import annotations

from typing import Annotated, Literal

from fastapi import APIRouter, Depends

from ..config import get_settings
from .dependencies import AccountContext, get_account
from .dto import PrivacyDTO, PrivacyUpdateRequest
from .errors import UpstreamError

router = APIRouter(prefix='/privacy', tags=['Web · Privacidad'])


@router.get(
    '',
    response_model=PrivacyDTO,
    summary='Configuración de privacidad',
    description='Devuelve los ajustes de privacidad actuales de la cuenta.',
)
async def privacy_get(
    account: Annotated[AccountContext, Depends(get_account)],
) -> PrivacyDTO:
    settings = get_settings()
    runtime = account.runtime

    try:
        iq = runtime.session.request_iq(  # type: ignore[attr-defined]
            '<iq type="get" xmlns="jabber:client">'
            '<query xmlns="todus:privacy:get"/>'
            '</iq>',
            timeout=settings.iq_timeout,
        )
    except Exception as exc:
        raise UpstreamError(
            'Error consultando privacidad.',
            details={'upstream': type(exc).__name__},
        ) from exc

    # Leer valores del XML; si falta un campo, usar valor por defecto
    def _bool(node_text: str | None, default: bool = True) -> bool:
        if node_text is None:
            return default
        return node_text.strip().lower() in ('1', 'true', 'yes', 'on')

    read_receipts = _bool(
        iq.findtext('.//{todus:privacy:get}read_receipts')
        or iq.findtext('.//read_receipts'),
        True,
    )
    last_seen = _bool(
        iq.findtext('.//{todus:privacy:get}last_seen')
        or iq.findtext('.//last_seen'),
        True,
    )
    profile_photo = _bool(
        iq.findtext('.//{todus:privacy:get}profile_photo')
        or iq.findtext('.//profile_photo'),
        True,
    )
    status_ = _bool(
        iq.findtext('.//{todus:privacy:get}status')
        or iq.findtext('.//status'),
        True,
    )
    groups = iq.findtext('.//{todus:privacy:get}groups') or iq.findtext('.//groups') or 'my_contacts'
    if groups not in ('everyone', 'my_contacts', 'nobody'):
        groups = 'my_contacts'
    groups_typed: Literal['everyone', 'my_contacts', 'nobody'] = groups  # type: ignore[assignment]

    # Contar bloqueados desde la respuesta si viene
    blocked_count = 0
    blocked_raw = iq.findtext('.//{todus:privacy:get}blocked_count') or iq.findtext('.//blocked_count')
    if blocked_raw:
        try:
            blocked_count = int(blocked_raw)
        except ValueError:
            blocked_count = 0

    return PrivacyDTO(
        read_receipts=read_receipts,
        last_seen=last_seen,
        profile_photo=profile_photo,
        status=status_,
        groups=groups_typed,
        blocked_count=blocked_count,
    )


@router.put(
    '',
    summary='Actualizar privacidad',
    description='`PUT /privacy` actualiza los ajustes de privacidad de la cuenta.',
    responses={400: {'description': 'VALIDATION_ERROR'}, 502: {'description': 'UPSTREAM_ERROR'}},
)
async def privacy_update(
    body: PrivacyUpdateRequest,
    account: Annotated[AccountContext, Depends(get_account)],
) -> PrivacyDTO:
    settings = get_settings()
    runtime = account.runtime

    # Construir XML con solo los campos que se quieren cambiar
    fields: list[str] = []
    if body.read_receipts is not None:
        fields.append(f'<read_receipts>{"1" if body.read_receipts else "0"}</read_receipts>')
    if body.last_seen is not None:
        fields.append(f'<last_seen>{"1" if body.last_seen else "0"}</last_seen>')
    if body.profile_photo is not None:
        fields.append(f'<profile_photo>{"1" if body.profile_photo else "0"}</profile_photo>')
    if body.status is not None:
        fields.append(f'<status>{"1" if body.status else "0"}</status>')
    if body.groups is not None:
        fields.append(f'<groups>{body.groups}</groups>')

    if not fields:
        # Nada que cambiar: devolver el estado actual
        return await privacy_get(account)

    fields_xml = ''.join(fields)

    try:
        iq = runtime.session.request_iq(  # type: ignore[attr-defined]
            f'<iq type="set" xmlns="jabber:client">'
            f'<query xmlns="todus:privacy:set">'
            f'{fields_xml}'
            f'</query>'
            f'</iq>',
            timeout=settings.iq_timeout,
        )
    except Exception as exc:
        raise UpstreamError(
            'El servidor rechazó la actualización de privacidad.',
            details={'upstream': type(exc).__name__},
        ) from exc

    # Devolver el estado actualizado (leer de nuevo o construir desde la respuesta)
    def _bool(node_text: str | None, default: bool = True) -> bool:
        if node_text is None:
            return default
        return node_text.strip().lower() in ('1', 'true', 'yes', 'on')

    read_receipts = body.read_receipts if body.read_receipts is not None else _bool(
        iq.findtext('.//{todus:privacy:set}read_receipts')
        or iq.findtext('.//read_receipts'),
        True,
    )
    last_seen = body.last_seen if body.last_seen is not None else _bool(
        iq.findtext('.//{todus:privacy:set}last_seen')
        or iq.findtext('.//last_seen'),
        True,
    )
    profile_photo = body.profile_photo if body.profile_photo is not None else _bool(
        iq.findtext('.//{todus:privacy:set}profile_photo')
        or iq.findtext('.//profile_photo'),
        True,
    )
    status_ = body.status if body.status is not None else _bool(
        iq.findtext('.//{todus:privacy:set}status')
        or iq.findtext('.//status'),
        True,
    )
    groups = body.groups if body.groups is not None else (
        iq.findtext('.//{todus:privacy:set}groups')
        or iq.findtext('.//groups')
        or 'my_contacts'
    )
    if groups not in ('everyone', 'my_contacts', 'nobody'):
        groups = 'my_contacts'
    groups_typed_put: Literal['everyone', 'my_contacts', 'nobody'] = groups  # type: ignore[assignment]

    blocked_raw = iq.findtext('.//{todus:privacy:set}blocked_count') or iq.findtext('.//blocked_count')
    blocked_count = 0
    if blocked_raw:
        try:
            blocked_count = int(blocked_raw)
        except ValueError:
            blocked_count = 0

    return PrivacyDTO(
        read_receipts=read_receipts,
        last_seen=last_seen,
        profile_photo=profile_photo,
        status=status_,
        groups=groups_typed_put,
        blocked_count=blocked_count,
    )


__all__ = ['router']