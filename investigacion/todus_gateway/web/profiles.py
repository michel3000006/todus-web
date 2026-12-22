"""Consulta y normalización de perfiles de usuario ToDus.

El APK usa el IQ ``todus:users:getinfo`` con los números separados por comas
en el atributo ``users``. La respuesta trae un ``<user>`` por número (mismo
orden) con alias, descripción, fotos, toDus ID y versión de roster. Las URLs
de fotos se sirven desde ``profile.todus.cu`` (el servidor devuelve a veces
``s3.todus.cu`` y el APK las reescribe).
"""
from __future__ import annotations

import base64
import binascii
import logging
import xml.etree.ElementTree as ET
from typing import Any
from xml.sax.saxutils import quoteattr

from ..config import get_settings

logger = logging.getLogger(__name__)

USER_INFO_NAMESPACE = 'todus:users:getinfo'
USER_INFO_BATCH_SIZE = 40

PROFILE_HOST = 'profile.todus.cu'
LEGACY_MEDIA_HOST = 's3.todus.cu'


def _local(tag: Any) -> str:
    if not isinstance(tag, str):
        return ''
    return tag.rsplit('}', 1)[-1]



PRESENCE_VALUES = {'chat', 'online', 'away', 'xa', 'dnd', 'offline', 'unknown'}


def presence_for(
    runtime: Any,
    jid: str,
    fallback_show: Any = None,
    fallback_text: str | None = None,
) -> tuple[str, str | None]:
    """Presencia más reciente del runtime o la que venga en el roster."""
    entry = None
    presence_map = getattr(runtime, 'presence', None)
    if isinstance(presence_map, dict):
        entry = presence_map.get(normalize_username(jid).lower())
    if entry:
        show = str(entry.get('show') or 'unknown')
        if show not in PRESENCE_VALUES:
            show = 'unknown'
        text = entry.get('status')
        return show, text.strip() if isinstance(text, str) and text.strip() else None

    raw = str(fallback_show or '').strip().lower()
    if raw in ('chat', 'online', 'away', 'xa', 'dnd', 'offline'):
        show = raw
    elif not raw:
        show = 'offline'
    else:
        show = 'unknown'
    text = fallback_text if isinstance(fallback_text, str) and fallback_text.strip() else None
    return show, text.strip() if text else None

def normalize_username(value: str | None) -> str:
    """Convierte ``5358799457@im.todus.cu/res`` en ``5358799457``."""
    raw = (value or '').strip()
    if not raw:
        return ''
    raw = raw.split('/', 1)[0]
    if '@' in raw:
        raw = raw.split('@', 1)[0]
    return raw.strip()


def jid_for_username(username: str, domain: str | None = None) -> str:
    name = normalize_username(username)
    if not name:
        return ''
    if '@' in name:
        return name
    dom = domain or get_settings().domain
    return f'{name}@{dom}'


def normalize_media_url(value: str | None) -> str | None:
    raw = (value or '').strip()
    if not raw:
        return None
    return raw.replace(LEGACY_MEDIA_HOST, PROFILE_HOST)


def _as_bool(value: Any, default: bool = False) -> bool:
    if value is None:
        return default
    if isinstance(value, bool):
        return value
    return str(value).strip().lower() in {'1', 'true', 'yes', 'si', 'sí'}


def _as_optional_str(value: Any) -> str | None:
    raw = (str(value) if value is not None else '').strip()
    return raw or None


def _parse_int(value: Any, default: int = 0) -> int:
    try:
        return int(str(value).strip())
    except (TypeError, ValueError):
        return default


def parse_user_attrs(attrs: dict[str, str], *, fallback_username: str = '') -> dict[str, Any]:
    username = normalize_username(attrs.get('username')) or normalize_username(fallback_username)
    exists_raw = attrs.get('exists')
    exists = _as_bool(exists_raw, default=True) if exists_raw is not None else bool(username)
    return {
        'jid': jid_for_username(username) if username else '',
        'username': username,
        'alias': _as_optional_str(attrs.get('alias')),
        'bio': _as_optional_str(attrs.get('description')),
        'avatar_url': normalize_media_url(attrs.get('pic_url')),
        'avatar_thumb_url': normalize_media_url(attrs.get('pic_thumb_url')),
        'todus_id': _as_optional_str(attrs.get('todus_id')),
        'official': _as_bool(attrs.get('official'), default=False),
        'exists': exists,
        'roster_version': _as_optional_str(attrs.get('roster_version')),
    }


def parse_users_info_iq(
    iq: ET.Element,
    requested: list[str] | tuple[str, ...] | None = None,
    *,
    domain: str | None = None,
) -> list[dict[str, Any]]:
    """Extrae la lista de perfiles de una respuesta ``todus:users:getinfo``."""
    requested_names = [normalize_username(item) for item in (requested or [])]
    items: list[dict[str, Any]] = []
    index = 0
    for node in iq.iter():
        if _local(node.tag) != 'user':
            continue
        fallback = requested_names[index] if index < len(requested_names) else ''
        info = parse_user_attrs(node.attrib, fallback_username=fallback)
        index += 1
        if domain:
            username = info.get('username')
            if username:
                info['jid'] = f"{username}@{domain}"
        if not info.get('username'):
            continue
        items.append(info)
    return items


def fetch_users_info(
    session: Any,
    identifiers: list[str] | tuple[str, ...],
    *,
    timeout: float | None = None,
    domain: str | None = None,
) -> list[dict[str, Any]]:
    """Consulta perfiles en lotes, preservando el orden de los solicitados."""
    usernames: list[str] = []
    seen: set[str] = set()
    for identifier in identifiers:
        name = normalize_username(identifier)
        if name and name not in seen:
            seen.add(name)
            usernames.append(name)
    if not usernames:
        return []

    settings = get_settings()
    wait = timeout if timeout is not None else settings.iq_timeout
    dom = domain or settings.domain
    results: list[dict[str, Any]] = []

    for start in range(0, len(usernames), USER_INFO_BATCH_SIZE):
        chunk = usernames[start : start + USER_INFO_BATCH_SIZE]
        payload = (
            f'<query xmlns="{USER_INFO_NAMESPACE}" '
            f'users={quoteattr(",".join(chunk))}/>'
        )
        iq = session.request_iq(payload, timeout=wait)
        if iq.attrib.get('type') == 'error':
            raise RuntimeError('getinfo devolvió un IQ de error')
        results.extend(parse_users_info_iq(iq, chunk, domain=dom))
    return results


def fetch_user_info(
    session: Any,
    identifier: str,
    *,
    timeout: float | None = None,
    domain: str | None = None,
) -> dict[str, Any] | None:
    username = normalize_username(identifier)
    if not username:
        return None
    items = fetch_users_info(session, [username], timeout=timeout, domain=domain)
    for item in items:
        if normalize_username(item.get('username')) == username:
            return item
    return items[0] if items else None


def decode_roster_alias(raw: str | None) -> str | None:
    """El roster envía el alias en base64 (o vacío)."""
    value = (raw or '').strip()
    if not value or value.startswith('{'):
        return None
    padded = value + '=' * (-len(value) % 4)
    for decoder in (base64.b64decode, base64.urlsafe_b64decode):
        try:
            decoded = decoder(padded)
            text = decoded.decode('utf-8').strip()
            if text:
                return text
        except (binascii.Error, UnicodeDecodeError, ValueError):
            continue
    return None


def parse_roster_list_iq(
    iq: ET.Element,
    *,
    domain: str | None = None,
) -> list[dict[str, Any]]:
    """Parsea ``todus:roster:list:2``: cada hijo trae ``phone`` y ``alias``."""
    dom = domain or get_settings().domain
    entries: list[dict[str, Any]] = []
    seen: set[str] = set()
    for node in iq.iter():
        if _local(node.tag) == 'query':
            continue
        attrs = node.attrib
        if not attrs:
            continue
        raw_username = (
            attrs.get('phone')
            or attrs.get('username')
            or attrs.get('user')
            or attrs.get('jid')
            or ''
        )
        username = normalize_username(raw_username)
        if not username or username in seen:
            continue
        if attrs.get('phone') is None and attrs.get('username') is None:
            # Solo aceptamos elementos que parezcan entradas de roster.
            if _local(node.tag) not in {'contact', 'item', 'user', 'entry'}:
                continue
        seen.add(username)
        entries.append(
            {
                'jid': f'{username}@{dom}',
                'username': username,
                'alias': decode_roster_alias(attrs.get('alias')),
                'name': _as_optional_str(attrs.get('name')),
                'todus_id': _as_optional_str(attrs.get('todus_id')),
                'avatar_url': normalize_media_url(attrs.get('avatar_url')),
                'presence': attrs.get('show'),
                'presence_text': _as_optional_str(attrs.get('status')),
                'last_seen_at': _as_optional_str(attrs.get('last_seen_at')),
                'is_blocked': _as_bool(attrs.get('blocked'), default=False),
                'updated_at': _as_optional_str(attrs.get('updated_at')) or '',
            }
        )
    return entries


def parse_roster_hash_iq(iq: ET.Element) -> tuple[str, str | None]:
    for node in iq.iter():
        if _local(node.tag) == 'query':
            # La respuesta real trae ``hash`` como atributo del <query>.
            hash_attr = node.attrib.get('hash')
            if hash_attr is not None:
                return hash_attr, node.attrib.get('version')
    hash_value = iq.findtext('.//{todus:roster:hash}hash') or iq.findtext('.//hash') or ''
    version = iq.findtext('.//{todus:roster:hash}version') or iq.findtext('.//version')
    return hash_value, version


def parse_roster_version_iq(iq: ET.Element) -> tuple[str, str | None]:
    for node in iq.iter():
        if _local(node.tag) == 'query':
            user_attr = node.attrib.get('user')
            version_attr = node.attrib.get('roster_version')
            if user_attr is not None or version_attr is not None:
                return user_attr or '', version_attr
    roster_version = (
        iq.findtext('.//{todus:users:getrosterversion}roster_version')
        or iq.findtext('.//roster_version')
        or iq.findtext('.//rosterVersion')
        or ''
    )
    user_result = (
        iq.findtext('.//{todus:users:getrosterversion}user')
        or iq.findtext('.//user')
        or ''
    )
    return user_result, roster_version


def parse_last_seen_iq(iq: ET.Element) -> tuple[str | None, dict[str, Any]]:
    last_value: str | None = None
    for node in iq.iter():
        if _local(node.tag) == 'query' and node.attrib.get('last') is not None:
            last_value = node.attrib.get('last')
            break
    if last_value is None:
        last_value = iq.findtext('.//{todus:last:2}last') or iq.findtext('.//last')
    raw: dict[str, Any] = {}
    for node in iq.iter():
        for key, value in node.attrib.items():
            raw[key] = value
        if node.text and node.text.strip():
            raw[_local(node.tag)] = node.text.strip()
    if last_value in (None, '', '0', '-1'):
        last_seen = None
    else:
        last_seen = last_value
    return last_seen, raw


def build_todus_id_payload(username: str) -> str:
    return f'<query xmlns="todus:users:gettodusid" user={quoteattr(normalize_username(username))}/>'


def parse_todus_id_iq(iq: ET.Element) -> tuple[str, str | None]:
    for node in iq.iter():
        if _local(node.tag) == 'query':
            todus_id = node.attrib.get('todus_id')
            version = node.attrib.get('todus_version') or node.attrib.get('version')
            if todus_id is not None or version is not None:
                return todus_id or '', version
    todus_id = (
        iq.findtext('.//{todus:users:gettodusid}todus_id')
        or iq.findtext('.//todus_id')
        or iq.findtext('.//todus-id')
        or ''
    )
    version = (
        iq.findtext('.//{todus:users:gettodusid}todus_version')
        or iq.findtext('.//{todus:users:gettodusid}min_version_allowed')
        or iq.findtext('.//todus_version')
    )
    return todus_id, version


__all__ = [
    'PROFILE_HOST',
    'USER_INFO_NAMESPACE',
    'build_todus_id_payload',
    'decode_roster_alias',
    'fetch_user_info',
    'fetch_users_info',
    'jid_for_username',
    'normalize_media_url',
    'normalize_username',
    'parse_last_seen_iq',
    'parse_roster_hash_iq',
    'parse_roster_list_iq',
    'parse_roster_version_iq',
    'parse_todus_id_iq',
    'parse_user_attrs',
    'parse_users_info_iq',
    'presence_for',
]
