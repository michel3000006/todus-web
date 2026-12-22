"""Modelos Pydantic del plano HTTP (REST + protobuf) y comunes."""
from __future__ import annotations

from typing import Any, Literal

from pydantic import BaseModel, ConfigDict, Field


class StrictModel(BaseModel):
    """Petición estricta: rechaza campos desconocidos."""

    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)


class OpenModel(BaseModel):
    """Respuesta abierta: conserva campos adicionales del upstream."""

    model_config = ConfigDict(extra="allow", populate_by_name=True)


class ErrorDetail(OpenModel):
    code: str = Field(description="Código estable del error.", examples=["SESSION_NOT_FOUND"])
    message: str = Field(description="Mensaje legible.", examples=["La sesión no existe."])
    details: dict[str, Any] | None = Field(
        default=None, description="Contexto adicional del error."
    )
    path: str | None = Field(default=None, description="Ruta que originó el error.")


class ErrorResponse(OpenModel):
    error: ErrorDetail = Field(description="Detalle del error.")


class HealthResponse(OpenModel):
    status: Literal["ok"] = Field(description="Estado del gateway.", examples=["ok"])
    version: str = Field(description="Versión del gateway.", examples=["1.0.0"])
    environment: str = Field(description="Entorno ToDus configurado.", examples=["PROD"])
    domain: str = Field(description="Dominio XMPP.", examples=["im.todus.cu"])
    sessions: int = Field(description="Sesiones XMPP activas.")
    allow_write: bool = Field(description="Si las operaciones de escritura están habilitadas.")


class RootResponse(OpenModel):
    name: str = Field(description="Nombre del servicio.", examples=["ToDus Gateway API"])
    version: str = Field(description="Versión.", examples=["1.0.0"])
    docs_url: str = Field(description="Documentación Swagger UI.", examples=["/docs"])
    openapi_url: str = Field(description="Esquema OpenAPI.", examples=["/openapi.json"])
    http_operations: int = Field(
        description="Operaciones HTTP cubiertas (33; `token` y `tokenNotLive` comparten ruta).",
        examples=[33],
    )
    http_endpoints: int = Field(
        description="Endpoints REST distintos implementados.", examples=[32]
    )
    xmpp_iqs: int = Field(description="IQs XMPP cubiertos.", examples=[78])


class OperationInfo(OpenModel):
    service: str = Field(description="Servicio REST.", examples=["auth"])
    method: str = Field(description="Nombre del método en la APK.", examples=["token"])
    verb: str = Field(description="Verbo HTTP.", examples=["POST"])
    path: str = Field(description="Ruta relativa o URL absoluta.", examples=["v2/auth/token"])
    body_proto: str | None = Field(default=None, description="Mensaje protobuf de entrada.")
    response_proto: str | None = Field(default=None, description="Mensaje protobuf de salida.")
    base_url: str | None = Field(default=None, description="URL base resuelta para el entorno.")


class OperationCatalog(OpenModel):
    total: int = Field(
        description="Número de operaciones (33; `token` y `tokenNotLive` comparten ruta)."
    )
    endpoints: int = Field(description="Endpoints REST distintos implementados.")
    operations: list[OperationInfo] = Field(description="Catálogo de operaciones.")


class HTTPOperationRequest(StrictModel):
    path_params: dict[str, Any] = Field(
        default_factory=dict,
        description="Parámetros `{placeholder}` de la ruta.",
        examples=[{"uid": "unehabana"}],
    )
    query: dict[str, Any] = Field(
        default_factory=dict, description="Parámetros de query string."
    )
    body: dict[str, Any] | None = Field(
        default=None,
        description="Cuerpo JSON que se mapea al mensaje protobuf de entrada.",
        examples=[{"username": "5358732970", "password": "", "version": "2.1.2"}],
    )
    body_base64: str | None = Field(
        default=None, description="Cuerpo protobuf crudo en base64 (alternativa a `body`)."
    )
    absolute_url: str | None = Field(
        default=None, description="Sustituye la URL construida por una absoluta."
    )
    headers: dict[str, str] = Field(
        default_factory=dict, description="Cabeceras HTTP adicionales."
    )
    token: str | None = Field(
        default=None,
        description="Token ToDus para esta petición. Si falta, se usa `Authorization`.",
    )


class HTTPOperationResult(OpenModel):
    status_code: int = Field(description="Código HTTP del upstream.")
    content_type: str | None = Field(default=None, description="Content-Type devuelto.")
    url: str = Field(description="URL final invocada.")
    text: str | None = Field(default=None, description="Cuerpo como texto (si aplica).")
    json_data: Any | None = Field(
        default=None, alias="json", description="Cuerpo JSON (si aplica)."
    )
    proto: dict[str, Any] | None = Field(
        default=None, description="Cuerpo protobuf decodificado a diccionario."
    )
    body_base64: str | None = Field(
        default=None, description="Cuerpo binario en base64 si no se pudo decodificar."
    )


# ---------------------------------------------------------------------------
# Auth
# ---------------------------------------------------------------------------


class TokenRequest(StrictModel):
    username: str = Field(
        description="Usuario ToDus: teléfono con prefijo 53 (p. ej. `5358732970`).",
        examples=["5358732970"],
    )
    password: str = Field(
        default="",
        description="Contraseña. ToDus no la valida en `v2/auth/token`; puede ir vacía.",
        examples=[""],
    )
    version: str | None = Field(
        default=None,
        description="Versión del cliente enviada en el protobuf (`version`).",
        examples=["2.1.2"],
    )


class TokenResponse(OpenModel):
    username: str = Field(description="Usuario autenticado.", examples=["5358732970"])
    token: str = Field(description="JWT crudo que se usa como contraseña SASL PLAIN.")
    token_type: str = Field(default="raw", description="Tipo de token (`raw`, sin Bearer).")
    length: int = Field(description="Longitud del token en caracteres.", examples=[197])


class AuthCheckRequest(StrictModel):
    username: str = Field(description="Usuario ToDus.", examples=["5358732970"])
    password: str = Field(description="Contraseña a validar.", examples=[""])


class AuthCheckResponse(OpenModel):
    ok: bool = Field(description="Si el upstream aceptó las credenciales.")
    status_code: int = Field(description="Código HTTP del upstream.")
    text: str | None = Field(default=None, description="Respuesta textual del upstream.")


class RegisterRequest(StrictModel):
    username: str = Field(description="Usuario a registrar.", examples=["5363179028"])
    client_token: str = Field(
        description="`clientToken` obtenido en `reserve`.",
        examples=["297f71988bb940878d9a1ee10d829315"],
    )
    code: str = Field(
        description="Código OTP recibido por SMS.",
        examples=["123456"],
    )


class RegisterRoster(OpenModel):
    username: str | None = Field(default=None, description="Usuario.")
    alias: str | None = Field(default=None, description="Alias inicial.")
    picture_url: str | None = Field(default=None, description="Foto de perfil.")
    description: str | None = Field(default=None, description="Descripción.")
    todus_id: str | None = Field(default=None, description="toDusId asignado.")


class RegisterResponse(OpenModel):
    password: str | None = Field(default=None, description="Contraseña generada.")
    roster: RegisterRoster | None = Field(default=None, description="Datos del usuario creado.")


class ReserveRequest(StrictModel):
    username: str = Field(description="Usuario a reservar.", examples=["5363179028"])
    client_token: str = Field(
        description="Token de cliente que acompaña a la reserva.",
        examples=["297f71988bb940878d9a1ee10d829315"],
    )


class ReserveResponse(OpenModel):
    ok: bool = Field(description="Si el upstream aceptó la reserva (HTTP < 400).")
    status_code: int = Field(description="Código HTTP del upstream.")
    text: str | None = Field(default=None, description="Cuerpo devuelto (suele estar vacío).")


class LinkPreviewRequest(StrictModel):
    url: str = Field(description="URL a previsualizar.", examples=["https://example.com"])


class LinkPreviewResponse(OpenModel):
    status_code: int = Field(description="Código HTTP del upstream.")
    json_data: Any | None = Field(
        default=None, alias="json", description="Respuesta JSON si la hay."
    )
    text: str | None = Field(default=None, description="Respuesta textual si no es JSON.")


# ---------------------------------------------------------------------------
# Perfil y tarjetas certificadas
# ---------------------------------------------------------------------------


class ProfileUpdateRequest(StrictModel):
    user_info: dict[str, str] = Field(
        description="Mapa `userInfo` del protobuf (claves como alias, description, picture…).",
        examples=[{"alias": "Mi alias", "description": "Hola"}],
    )


class CertifiedContact(OpenModel):
    mail: str = Field(default="", description="Correo de contacto.")
    phone: str = Field(default="", description="Teléfono de contacto.")
    site: str = Field(default="", description="Sitio web.")


class CertifiedInfoData(OpenModel):
    alias: str = Field(description="Alias visible.", examples=["Empresa Eléctrica de la Habana"])
    name: str = Field(description="Nombre de la entidad.")
    description: str = Field(default="", description="Descripción.")
    message: str = Field(default="", description="Mensaje de bienvenida del canal.")
    contact: CertifiedContact = Field(default_factory=CertifiedContact, description="Contacto.")


class CertifiedInfoResponse(OpenModel):
    uid: str = Field(description="Identificador de la tarjeta.", examples=["unehabana"])
    username: str = Field(description="Username de la entidad.", examples=["unehabana"])
    entity: str = Field(description="Entidad raíz.", examples=["une"])
    is_root: bool = Field(description="Si la tarjeta es la entidad raíz.")
    profile: str = Field(description="URL de la foto de perfil.")
    subscribed: bool = Field(description="Si la cuenta autenticada está suscrita.")
    info: CertifiedInfoData = Field(description="Datos públicos de la entidad.")


class CertifiedActionResponse(OpenModel):
    uid: str = Field(description="Tarjeta afectada.")
    subscribed: bool = Field(description="Estado de suscripción resultante.")
    status_code: int = Field(description="Código HTTP del upstream.")


# ---------------------------------------------------------------------------
# Catálogo, stickers, cliente, dispositivos, reportes
# ---------------------------------------------------------------------------


class ProductRequest(StrictModel):
    data: dict[str, Any] = Field(
        description="Cuerpo protobuf del producto como diccionario (esquema no reconstruido).",
        examples=[{"name": "Producto", "price": "10"}],
    )


class ProductResponse(OpenModel):
    status_code: int = Field(description="Código HTTP del upstream.")
    json_data: Any | None = Field(
        default=None, alias="json", description="JSON devuelto."
    )
    text: str | None = Field(default=None, description="Texto devuelto.")


class StickerPack(OpenModel):
    title: str = Field(description="Título del pack.")
    name: str = Field(description="Nombre interno.")
    thumb: str = Field(default="", description="Miniatura.")


class StickerPacksResponse(OpenModel):
    packs: list[StickerPack] = Field(description="Packs disponibles.")


class ReleaseResponse(OpenModel):
    status_code: int = Field(description="Código HTTP del upstream.")
    text: str | None = Field(default=None, description="Cuerpo textual.")
    json_data: Any | None = Field(
        default=None, alias="json", description="Cuerpo JSON si aplica."
    )


class DownloadLinkRequest(StrictModel):
    data: dict[str, Any] = Field(
        description="Cuerpo `LinkRequest` para `api.apklis.cu/v2/release/get_url/`.",
        examples=[{"packageName": "cu.todus.android", "versionCode": 30102}],
    )


class LinkedDevice(OpenModel):
    name: str | None = Field(default=None, description="Nombre del dispositivo.")
    device_id: str | None = Field(default=None, description="Identificador.")
    last_seen: int | None = Field(default=None, description="Última actividad (epoch).")


class LinkedDevicesResponse(OpenModel):
    devices: list[Any] = Field(description="Lista devuelta por `list` (formato variable).")
    text: str | None = Field(default=None, description="Respuesta textual original.")


class LogoutDeviceRequest(StrictModel):
    data: dict[str, Any] = Field(
        description="Cuerpo `LinkedDeviceLogoutRequest` (esquema no reconstruido).",
        examples=[{"deviceId": "abc"}],
    )


class LinkDeviceRequest(StrictModel):
    url: str = Field(
        description="URL `@Url` a la que se vincula el dispositivo.",
        examples=["https://client.todus.cu/..."],
    )


class ReportMessageRequest(StrictModel):
    data: dict[str, Any] = Field(
        description="Cuerpo `ReportMessageRequest` (esquema no reconstruido).",
        examples=[{"messageId": "msg_1", "reason": "spam"}],
    )
