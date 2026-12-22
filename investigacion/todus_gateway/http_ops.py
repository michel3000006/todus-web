"""Cliente del plano HTTP/protobuf y catálogo de las 33 operaciones (32 endpoints)."""
# ruff: noqa: I001  (``from . import config`` debe ejecutarse antes de ``cliente``)
from __future__ import annotations

import base64
import json
from typing import Any, cast

import requests
from google.protobuf.descriptor import FieldDescriptor
from google.protobuf.json_format import MessageToDict

from . import config  # noqa: F401  (configura sys.path)
from .config import get_settings
from .errors import BadRequestError, NotFoundError, UpstreamError

from cliente import ApiProto_pb2 as pb
from cliente.todus_api import (
    CONTENT_TYPE_PROTOBUF,
    OPERATIONS,
    SERVICE_URLS,
    USER_AGENT,
    ApiService,
    Environment,
    TodusApiError,
)

# La tabla de la APK tiene 33 operaciones, pero `token` y `tokenNotLive`
# comparten ruta y protobuf: el cliente implementa 32 endpoints distintos.
TOTAL_HTTP_OPERATIONS = 33

_WRITE_VERBS = {"POST", "PUT", "PATCH", "DELETE"}

# `UserService` y `ReportService` no declaran host propio en la APK. Sus rutas
# (`v2/todus/users.me`, `v1/report`) encajan con el host HTTP de chat, así que
# se infiere ese host en lugar de romper el catálogo.
_INFERRED_SERVICE_HOSTS = {
    "user": "chat",
    "report": "chat",
    # Verificado en vivo: `client.todus.cu` es un bucket S3 y responde
    # `InvalidRequest`/`AccessDenied`; `chat.todus.cu/card/info/{uid}` responde 200.
    "certified": "chat",
}


def resolve_environment(value: str | None = None) -> Environment:
    raw = (value or get_settings().environment).upper()
    try:
        return Environment(raw)
    except ValueError as exc:
        raise BadRequestError(
            f"entorno ToDus inválido: {raw!r}",
            extra={"valid": [e.value for e in Environment]},
        ) from exc


def resolve_base(service: str, env: Environment) -> str:
    host_service = _INFERRED_SERVICE_HOSTS.get(service, service)
    try:
        return str(SERVICE_URLS[host_service][env.value])
    except KeyError as exc:
        raise NotFoundError(f"servicio HTTP desconocido: {service!r}") from exc


# `tokenNotLive` no está en `OPERATIONS` porque comparte ruta y protobuf con
# `token`; se acepta como alias para cubrir las 33 operaciones de la tabla.
_OPERATION_ALIASES = {
    ("auth", "tokennotlive"): ("auth", "token"),
}


def find_operation(service: str, method: str) -> ApiService:
    service, method = _OPERATION_ALIASES.get(
        (service.lower(), method.lower()), (service, method)
    )
    for op in OPERATIONS:
        if op.service.lower() == service.lower() and op.method.lower() == method.lower():
            return op
    raise NotFoundError(
        f"operación HTTP desconocida: {service}.{method}",
        extra={"hint": "consulta GET /catalog/http"},
    )


def operation_info(op: ApiService, env: Environment) -> dict[str, Any]:
    absolute = op.path.startswith(("http://", "https://"))
    return {
        "service": op.service,
        "method": op.method,
        "verb": op.verb,
        "path": op.path,
        "body_proto": op.body_proto,
        "response_proto": op.response_proto,
        "base_url": None if absolute else resolve_base(op.service, env),
        "write": op.verb in _WRITE_VERBS,
    }


def catalog(env: Environment | None = None) -> dict[str, Any]:
    environment = env or resolve_environment()
    return {
        "total": TOTAL_HTTP_OPERATIONS,
        "endpoints": len(OPERATIONS),
        "operations": [operation_info(op, environment) for op in OPERATIONS],
    }


def _is_repeated(field) -> bool:
    value = getattr(field, "is_repeated", None)
    if value is not None:
        return bool(value)
    return bool(field.label == FieldDescriptor.LABEL_REPEATED)


def _is_map(field) -> bool:
    if not _is_repeated(field):
        return False
    if field.type != FieldDescriptor.TYPE_MESSAGE:
        return False
    return bool(field.message_type.GetOptions().map_entry)


def has_proto(proto_name: str | None) -> bool:
    return bool(proto_name) and getattr(pb, proto_name or "", None) is not None


def build_proto_message(proto_name: str, data: dict[str, Any]):
    cls = getattr(pb, proto_name, None)
    if cls is None:
        raise BadRequestError(
            f"el mensaje protobuf {proto_name!r} no está reconstruido",
            extra={"hint": "usa body_base64 o el endpoint genérico con bytes"},
        )
    message = cls()
    for key, value in data.items():
        field = message.DESCRIPTOR.fields_by_name.get(key)
        if field is None:
            raise BadRequestError(
                f"campo desconocido {key!r} en {proto_name}",
                extra={"valid_fields": list(message.DESCRIPTOR.fields_by_name)},
            )
        if value is None:
            continue
        if _is_map(field):
            getattr(message, key).update(value)
        elif _is_repeated(field):
            if not isinstance(value, (list, tuple)):
                raise BadRequestError(f"el campo {key!r} debe ser una lista")
            getattr(message, key).extend(value)
        elif field.type == FieldDescriptor.TYPE_MESSAGE:
            sub = getattr(message, key)
            if not isinstance(value, dict):
                raise BadRequestError(f"el campo {key!r} debe ser un objeto")
            for sub_key, sub_value in value.items():
                setattr(sub, sub_key, sub_value)
        else:
            setattr(message, key, value)
    return message


def _decode_proto(proto_name: str, raw: bytes) -> dict[str, Any]:
    cls = getattr(pb, proto_name, None)
    if cls is None:
        raise BadRequestError(f"el mensaje protobuf {proto_name!r} no está reconstruido")
    message = cls()
    try:
        message.ParseFromString(raw)
    except Exception as exc:  # pragma: no cover - bytes inesperados
        raise UpstreamError(f"no se pudo decodificar {proto_name}: {exc}") from exc
    return cast(dict[str, Any], MessageToDict(message, preserving_proto_field_name=True))


def _result(
    *,
    status_code: int,
    content_type: str | None,
    url: str,
    raw: bytes,
    response_proto: str | None,
) -> dict[str, Any]:
    out: dict[str, Any] = {
        "status_code": status_code,
        "content_type": content_type,
        "url": url,
    }
    if not raw:
        return out
    if response_proto and has_proto(response_proto):
        out["proto"] = _decode_proto(response_proto, raw)
        return out
    text = raw.decode("utf-8", "replace")
    out["text"] = text
    if content_type and "json" in content_type.lower():
        try:
            out["json"] = json.loads(text)
        except ValueError:
            pass
    if not content_type or content_type.startswith("application/octet-stream"):
        out["body_base64"] = base64.b64encode(raw).decode("ascii")
    return out


def call_operation(
    service: str,
    method: str,
    *,
    path_params: dict[str, Any] | None = None,
    query: dict[str, Any] | None = None,
    body: dict[str, Any] | None = None,
    body_base64: str | None = None,
    absolute_url: str | None = None,
    headers: dict[str, str] | None = None,
    token: str | None = None,
    environment: str | None = None,
    timeout: float | None = None,
) -> dict[str, Any]:
    """Invoca una operación del catálogo y devuelve una respuesta serializable."""
    settings = get_settings()
    env = resolve_environment(environment)
    op = find_operation(service, method)

    if absolute_url:
        url = absolute_url
    elif op.path.startswith(("http://", "https://")):
        url = op.path
    else:
        url = resolve_base(op.service, env) + op.path
    for key, value in (path_params or {}).items():
        url = url.replace("{" + key + "}", str(value))

    request_headers = {"User-Agent": USER_AGENT, "Accept": "*/*"}
    if token:
        request_headers["Authorization"] = token
    if headers:
        request_headers.update(headers)

    payload: bytes | None = None
    if body_base64 is not None:
        try:
            payload = base64.b64decode(body_base64, validate=True)
        except ValueError as exc:
            raise BadRequestError("body_base64 no es base64 válido") from exc
        request_headers.setdefault("Content-Type", CONTENT_TYPE_PROTOBUF)
    elif body is not None:
        if op.body_proto and has_proto(op.body_proto):
            payload = build_proto_message(op.body_proto, body).SerializeToString()
            request_headers.setdefault("Content-Type", CONTENT_TYPE_PROTOBUF)
        else:
            payload = json.dumps(body).encode("utf-8")
            request_headers.setdefault("Content-Type", "application/json")
    elif op.body_proto and has_proto(op.body_proto):
        payload = build_proto_message(op.body_proto, {}).SerializeToString()
        request_headers.setdefault("Content-Type", CONTENT_TYPE_PROTOBUF)

    try:
        response = requests.request(
            op.verb,
            url,
            data=payload,
            params=query or None,
            headers=request_headers,
            timeout=timeout or settings.http_timeout,
        )
    except requests.RequestException as exc:
        raise UpstreamError(
            f"fallo de transporte contra {url}: {exc}",
            extra={"service": op.service, "method": op.method},
        ) from exc

    return _result(
        status_code=response.status_code,
        content_type=response.headers.get("Content-Type"),
        url=url,
        raw=response.content,
        response_proto=op.response_proto,
    )


def ensure_ok(result: dict[str, Any]) -> dict[str, Any]:
    status = int(result.get("status_code", 0))
    if status >= 400:
        raise UpstreamError(
            f"ToDus devolvió HTTP {status}",
            status_code=502 if status >= 500 else 400,
            extra={k: v for k, v in result.items() if k != "status_code"},
        )
    return result


def login_token(username: str, password: str = "", version: str | None = None) -> str:
    """Atajo para `auth/token` usado por el gestor de sesiones XMPP."""
    result = ensure_ok(
        call_operation(
            "auth",
            "token",
            body={
                "username": username,
                "password": password,
                "version": version or "2.1.2",
            },
        )
    )
    token = (result.get("proto") or {}).get("tokenString")
    if not token:
        raise UpstreamError("auth/token no devolvió tokenString", extra=result)
    return str(token)


__all__ = [
    "OPERATIONS",
    "ApiService",
    "TodusApiError",
    "build_proto_message",
    "call_operation",
    "catalog",
    "ensure_ok",
    "find_operation",
    "login_token",
    "operation_info",
    "resolve_base",
    "resolve_environment",
]
