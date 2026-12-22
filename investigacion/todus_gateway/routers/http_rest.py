"""Endpoints REST de ToDus: auth, certified, catálogo, cliente, devices, stickers, user, report."""
from __future__ import annotations

from typing import Annotated, Any

from fastapi import APIRouter, Depends, Query

from ..config import get_settings
from ..deps import get_token, require_token, require_write
from ..errors import UpstreamError, WriteDisabledError
from ..http_ops import call_operation, ensure_ok, find_operation
from ..models import (
    AuthCheckRequest,
    AuthCheckResponse,
    CertifiedActionResponse,
    CertifiedInfoResponse,
    DownloadLinkRequest,
    HTTPOperationRequest,
    HTTPOperationResult,
    LinkDeviceRequest,
    LinkPreviewRequest,
    LinkPreviewResponse,
    LogoutDeviceRequest,
    ProductRequest,
    ProductResponse,
    ProfileUpdateRequest,
    RegisterRequest,
    RegisterResponse,
    RegisterRoster,
    ReleaseResponse,
    ReportMessageRequest,
    ReserveRequest,
    ReserveResponse,
    TokenRequest,
    TokenResponse,
)

auth_router = APIRouter(prefix="/auth", tags=["HTTP · Auth"])
certified_router = APIRouter(prefix="/certified", tags=["HTTP · Certified"])
catalogue_router = APIRouter(prefix="/catalogue", tags=["HTTP · Catalogue"])
client_router = APIRouter(prefix="/client", tags=["HTTP · Client"])
devices_router = APIRouter(prefix="/devices", tags=["HTTP · Devices"])
stickers_router = APIRouter(prefix="/stickers", tags=["HTTP · Stickers"])
users_router = APIRouter(prefix="/users", tags=["HTTP · Users"])
report_router = APIRouter(prefix="/report", tags=["HTTP · Report"])
generic_router = APIRouter(prefix="/http", tags=["HTTP · Generic"])


def _raw(result: dict[str, Any]) -> HTTPOperationResult:
    return HTTPOperationResult(**result)


# ---------------------------------------------------------------------------
# Auth
# ---------------------------------------------------------------------------


@auth_router.post(
    "/token",
    response_model=TokenResponse,
    summary="Obtiene el JWT de sesión",
    description=(
        "`POST v2/auth/token`. ToDus **no valida la contraseña** en este endpoint: "
        "devuelve un JWT (~197 chars) que se usa como contraseña SASL PLAIN en XMPP. "
        "El token debe enviarse después como `Authorization: <jwt>` (sin `Bearer`)."
    ),
    responses={502: {"description": "ToDus no devolvió `tokenString`."}},
)
def auth_token(body: TokenRequest) -> TokenResponse:
    result = ensure_ok(
        call_operation(
            "auth",
            "token",
            body={
                "username": body.username,
                "password": body.password,
                "version": body.version or "2.1.2",
            },
        )
    )
    token = (result.get("proto") or {}).get("tokenString")
    if not token:
        raise UpstreamError("auth/token no devolvió tokenString", extra=result)
    return TokenResponse(username=body.username, token=token, length=len(token))


@auth_router.post(
    "/check",
    response_model=AuthCheckResponse,
    summary="Valida credenciales",
    description=(
        "`POST v2/auth/check`. No abre sesión. Devuelve `ok=false` si el upstream "
        "responde 4xx; no lanza excepción para poder inspeccionar el rechazo."
    ),
)
def auth_check(body: AuthCheckRequest) -> AuthCheckResponse:
    result = call_operation(
        "auth",
        "passCheck",
        body={"username": body.username, "password": body.password},
    )
    return AuthCheckResponse(
        ok=int(result.get("status_code", 0)) < 400,
        status_code=int(result.get("status_code", 0)),
        text=result.get("text"),
    )


@auth_router.post(
    "/register",
    response_model=RegisterResponse,
    summary="Registra una cuenta (requiere OTP)",
    description=(
        "`POST v2/auth/users.register`. Requiere el `clientToken` de `reserve` y el "
        "código OTP recibido por SMS. Sin OTP el alta no se completa."
    ),
    dependencies=[Depends(require_write)],
)
def auth_register(body: RegisterRequest) -> RegisterResponse:
    result = ensure_ok(
        call_operation(
            "auth",
            "register",
            body={
                "username": body.username,
                "clientToken": body.client_token,
                "code": body.code,
            },
        )
    )
    proto = result.get("proto") or {}
    roster = proto.get("protoUserReserve") or {}
    return RegisterResponse(
        password=proto.get("passwd"),
        roster=RegisterRoster(
            username=roster.get("username"),
            alias=roster.get("alias"),
            picture_url=roster.get("pictureUrl"),
            description=roster.get("description"),
            todus_id=roster.get("toDusId"),
        ),
    )


@auth_router.post(
    "/reserve",
    response_model=ReserveResponse,
    summary="Reserva un nombre de usuario",
    description=(
        "`POST v2/auth/users.reserve`. Un HTTP 200 vacío **no crea la cuenta**; solo "
        "reserva el nombre para el posterior `register` con OTP."
    ),
    dependencies=[Depends(require_write)],
)
def auth_reserve(body: ReserveRequest) -> ReserveResponse:
    result = call_operation(
        "auth",
        "reserve",
        body={"username": body.username, "clientToken": body.client_token},
    )
    return ReserveResponse(
        ok=int(result.get("status_code", 0)) < 400,
        status_code=int(result.get("status_code", 0)),
        text=result.get("text"),
    )


@auth_router.post(
    "/preview",
    response_model=LinkPreviewResponse,
    summary="Preview de un enlace",
    description=(
        "`POST v3/preview`. El cuerpo `LinkInfoRequest` no está reconstruido; se envía "
        "como JSON y se devuelve la respuesta cruda."
    ),
)
def auth_preview(body: LinkPreviewRequest) -> LinkPreviewResponse:
    result = call_operation("auth", "linkInfo", body={"url": body.url})
    return LinkPreviewResponse(
        status_code=int(result.get("status_code", 0)),
        json=result.get("json"),
        text=result.get("text"),
    )


# ---------------------------------------------------------------------------
# Certified
# ---------------------------------------------------------------------------


@certified_router.get(
    "/{uid}",
    response_model=CertifiedInfoResponse,
    summary="Tarjeta oficial certificada",
    description=(
        "`GET card/info/{uid}`. Devuelve la ficha pública de una entidad certificada "
        "(por ejemplo `unehabana`), incluido el estado `subscribed` de la cuenta."
    ),
)
def certified_info(
    uid: str,
    token: Annotated[str, Depends(require_token)],
) -> CertifiedInfoResponse:
    result = ensure_ok(
        call_operation("certified", "getInfo", path_params={"uid": uid}, token=token)
    )
    data = result.get("json")
    if not isinstance(data, dict):
        raise UpstreamError("la tarjeta no devolvió JSON", extra=result)
    return CertifiedInfoResponse(**data)


@certified_router.get(
    "/{uid}/raw",
    response_model=HTTPOperationResult,
    summary="Tarjeta oficial (respuesta cruda)",
    description="Igual que `GET /certified/{uid}` pero devuelve la respuesta completa del upstream.",
)
def certified_info_raw(
    uid: str,
    token: Annotated[str, Depends(require_token)],
) -> HTTPOperationResult:
    return _raw(
        call_operation("certified", "getInfo", path_params={"uid": uid}, token=token)
    )


@certified_router.get(
    "/{uid}/info",
    response_model=HTTPOperationResult,
    summary="Tarjeta con error explícito (`info/{uid}`)",
    description=(
        "`GET info/{uid}` (`getInfoOrError`). A diferencia de `card/info`, esta ruta "
        "del cliente está pensada para propagar el error de entidad inexistente."
    ),
)
def certified_info_or_error(
    uid: str,
    token: Annotated[str, Depends(require_token)],
) -> HTTPOperationResult:
    return _raw(
        call_operation(
            "certified", "getInfoOrError", path_params={"uid": uid}, token=token
        )
    )


@certified_router.post(
    "/{uid}/subscribe",
    response_model=CertifiedActionResponse,
    summary="Suscribe a una tarjeta/canal",
    description=(
        "`GET card/subscribe/{uid}` seguido de `card/info` para confirmar el estado. "
        "Es una operación de escritura reversible con `/unsubscribe`."
    ),
    dependencies=[Depends(require_write)],
)
def certified_subscribe(
    uid: str,
    token: Annotated[str, Depends(require_token)],
) -> CertifiedActionResponse:
    result = ensure_ok(
        call_operation("certified", "subscribe", path_params={"uid": uid}, token=token)
    )
    info = ensure_ok(
        call_operation("certified", "getInfo", path_params={"uid": uid}, token=token)
    )
    data = info.get("json") or {}
    return CertifiedActionResponse(
        uid=uid,
        subscribed=bool(data.get("subscribed")),
        status_code=int(result.get("status_code", 0)),
    )


@certified_router.post(
    "/{uid}/unsubscribe",
    response_model=CertifiedActionResponse,
    summary="Cancela la suscripción",
    description="`GET card/unsubscribe/{uid}` seguido de `card/info` para confirmar.",
    dependencies=[Depends(require_write)],
)
def certified_unsubscribe(
    uid: str,
    token: Annotated[str, Depends(require_token)],
) -> CertifiedActionResponse:
    result = ensure_ok(
        call_operation("certified", "unSubscribe", path_params={"uid": uid}, token=token)
    )
    info = ensure_ok(
        call_operation("certified", "getInfo", path_params={"uid": uid}, token=token)
    )
    data = info.get("json") or {}
    return CertifiedActionResponse(
        uid=uid,
        subscribed=bool(data.get("subscribed")),
        status_code=int(result.get("status_code", 0)),
    )


# ---------------------------------------------------------------------------
# Users
# ---------------------------------------------------------------------------


@users_router.post(
    "/me",
    response_model=HTTPOperationResult,
    summary="Actualiza el perfil propio",
    description=(
        "`POST v2/todus/users.me` con un mapa `userInfo` (alias, descripción, foto…). "
        "El esquema exacto del mapa no está reconstruido; se envía tal cual."
    ),
    dependencies=[Depends(require_write)],
)
def users_update_me(
    body: ProfileUpdateRequest,
    token: Annotated[str, Depends(require_token)],
) -> HTTPOperationResult:
    return _raw(
        ensure_ok(
            call_operation(
                "user",
                "updateProfile",
                body={"userInfo": body.user_info},
                token=token,
            )
        )
    )


# ---------------------------------------------------------------------------
# Catalogue
# ---------------------------------------------------------------------------


@catalogue_router.get(
    "/version",
    response_model=HTTPOperationResult,
    summary="Versión del catálogo",
    description="`GET version` del servicio de catálogo.",
)
def catalogue_version(
    token: Annotated[str, Depends(require_token)],
) -> HTTPOperationResult:
    return _raw(call_operation("catalogue", "version", token=token))


@catalogue_router.get(
    "/shop/me",
    response_model=HTTPOperationResult,
    summary="Mi tienda",
    description="`GET shop/{limit}/{offset}` con la tienda del usuario autenticado.",
)
def catalogue_my_shop(
    token: Annotated[str, Depends(require_token)],
    limit: int = Query(default=20, ge=1, le=200),
    offset: int = Query(default=0, ge=0),
) -> HTTPOperationResult:
    return _raw(
        call_operation(
            "catalogue",
            "myShop",
            path_params={"limit": limit, "offset": offset},
            token=token,
        )
    )


@catalogue_router.get(
    "/shop/{todus_id}",
    response_model=HTTPOperationResult,
    summary="Tienda de un usuario",
    description="`GET {todus_id}/{limit}/{offset}`.",
)
def catalogue_shop(
    todus_id: str,
    token: Annotated[str, Depends(require_token)],
    limit: int = Query(default=20, ge=1, le=200),
    offset: int = Query(default=0, ge=0),
) -> HTTPOperationResult:
    return _raw(
        call_operation(
            "catalogue",
            "shop",
            path_params={"todus_id": todus_id, "limit": limit, "offset": offset},
            token=token,
        )
    )


@catalogue_router.get(
    "/product/{product_id}/request",
    response_model=HTTPOperationResult,
    summary="Solicita un producto",
    description="`GET request/product/{id}`.",
)
def catalogue_request_product(
    product_id: str,
    token: Annotated[str, Depends(require_token)],
) -> HTTPOperationResult:
    return _raw(
        call_operation(
            "catalogue", "requestProduct", path_params={"id": product_id}, token=token
        )
    )


@catalogue_router.get(
    "/product/{todus_id}/{product_id}",
    response_model=HTTPOperationResult,
    summary="Producto de un usuario",
    description="`GET product/{todus_id}/{id}`.",
)
def catalogue_product(
    todus_id: str,
    product_id: str,
    token: Annotated[str, Depends(require_token)],
) -> HTTPOperationResult:
    return _raw(
        call_operation(
            "catalogue",
            "getProduct",
            path_params={"todus_id": todus_id, "id": product_id},
            token=token,
        )
    )


@catalogue_router.put(
    "/product",
    response_model=ProductResponse,
    summary="Crea un producto",
    description=(
        "`PUT product`. El esquema `AddProductRequest` no está reconstruido: el cuerpo "
        "se envía como JSON."
    ),
    dependencies=[Depends(require_write)],
)
def catalogue_add_product(
    body: ProductRequest,
    token: Annotated[str, Depends(require_token)],
) -> ProductResponse:
    result = call_operation("catalogue", "addProduct", body=body.data, token=token)
    return ProductResponse(
        status_code=int(result.get("status_code", 0)),
        json=result.get("json"),
        text=result.get("text"),
    )


@catalogue_router.patch(
    "/product/{product_id}",
    response_model=ProductResponse,
    summary="Actualiza un producto",
    description=(
        "`PATCH product/{id}`. El esquema `UpdateProductRequest` no está reconstruido: "
        "el cuerpo se envía como JSON."
    ),
    dependencies=[Depends(require_write)],
)
def catalogue_update_product(
    product_id: str,
    body: ProductRequest,
    token: Annotated[str, Depends(require_token)],
) -> ProductResponse:
    result = call_operation(
        "catalogue", "updateProduct", path_params={"id": product_id}, body=body.data, token=token
    )
    return ProductResponse(
        status_code=int(result.get("status_code", 0)),
        json=result.get("json"),
        text=result.get("text"),
    )


@catalogue_router.delete(
    "/product/{product_id}",
    response_model=HTTPOperationResult,
    summary="Borra un producto",
    description="`DELETE product/{id}`.",
    dependencies=[Depends(require_write)],
)
def catalogue_delete_product(
    product_id: str,
    token: Annotated[str, Depends(require_token)],
) -> HTTPOperationResult:
    return _raw(
        call_operation(
            "catalogue", "deleteProduct", path_params={"id": product_id}, token=token
        )
    )


@catalogue_router.get(
    "/search/products/{todus_id}/{tag}",
    response_model=HTTPOperationResult,
    summary="Busca productos por etiqueta",
    description="`GET search/products/tag/{todus_id}/{tag}/{limit}/{offset}`.",
)
def catalogue_search_products(
    todus_id: str,
    tag: str,
    token: Annotated[str, Depends(require_token)],
    limit: int = Query(default=20, ge=1, le=200),
    offset: int = Query(default=0, ge=0),
) -> HTTPOperationResult:
    return _raw(
        call_operation(
            "catalogue",
            "searchProductsByTag",
            path_params={
                "todus_id": todus_id,
                "tag": tag,
                "limit": limit,
                "offset": offset,
            },
            token=token,
        )
    )


@catalogue_router.get(
    "/search/tags/{todus_id}",
    response_model=HTTPOperationResult,
    summary="Etiquetas de un usuario",
    description="`GET search/tags/{todus_id}`.",
)
def catalogue_search_tags(
    todus_id: str,
    token: Annotated[str, Depends(require_token)],
) -> HTTPOperationResult:
    return _raw(
        call_operation(
            "catalogue", "searchTags", path_params={"todus_id": todus_id}, token=token
        )
    )


@catalogue_router.get(
    "/share/product/{product_id}",
    response_model=HTTPOperationResult,
    summary="Comparte un producto",
    description="`GET share/product/{id}`.",
)
def catalogue_share_product(
    product_id: str,
    token: Annotated[str, Depends(require_token)],
) -> HTTPOperationResult:
    return _raw(
        call_operation(
            "catalogue", "shareProduct", path_params={"id": product_id}, token=token
        )
    )


@catalogue_router.get(
    "/share/catalog/{product_id}",
    response_model=HTTPOperationResult,
    summary="Comparte un catálogo",
    description="`GET share/product/{id}` a través del método `shareCatalog`.",
)
def catalogue_share_catalog(
    product_id: str,
    token: Annotated[str, Depends(require_token)],
) -> HTTPOperationResult:
    return _raw(
        call_operation(
            "catalogue", "shareCatalog", path_params={"id": product_id}, token=token
        )
    )


# ---------------------------------------------------------------------------
# Client
# ---------------------------------------------------------------------------


@client_router.get(
    "/release/latest",
    response_model=ReleaseResponse,
    summary="Última release (APKLIS)",
    description="`GET https://api.apklis.cu/v1/application/338/`.",
)
def client_release_latest() -> ReleaseResponse:
    result = call_operation("client", "lastRelease")
    return ReleaseResponse(
        status_code=int(result.get("status_code", 0)),
        text=result.get("text"),
        json=result.get("json"),
    )


@client_router.get(
    "/release/todus/latest",
    response_model=ReleaseResponse,
    summary="Última release desde ToDus",
    description="`GET todus/release/rel/latest`.",
)
def client_release_todus_latest() -> ReleaseResponse:
    result = call_operation("client", "lastReleaseFromToDus")
    return ReleaseResponse(
        status_code=int(result.get("status_code", 0)),
        text=result.get("text"),
        json=result.get("json"),
    )


@client_router.get(
    "/release/todus/beta",
    response_model=ReleaseResponse,
    summary="Última beta desde ToDus",
    description="`GET todus/release/bet/latest`.",
)
def client_release_todus_beta() -> ReleaseResponse:
    result = call_operation("client", "lastBetaFromToDus")
    return ReleaseResponse(
        status_code=int(result.get("status_code", 0)),
        text=result.get("text"),
        json=result.get("json"),
    )


@client_router.post(
    "/download-link",
    response_model=HTTPOperationResult,
    summary="Enlace de descarga APKLIS",
    description=(
        "`POST https://api.apklis.cu/v2/release/get_url/`. El cuerpo `LinkRequest` no "
        "está reconstruido; se envía como JSON."
    ),
)
def client_download_link(body: DownloadLinkRequest) -> HTTPOperationResult:
    return _raw(call_operation("client", "downloadLink", body=body.data))


# ---------------------------------------------------------------------------
# Devices
# ---------------------------------------------------------------------------


@devices_router.get(
    "",
    response_model=HTTPOperationResult,
    summary="Dispositivos vinculados",
    description="`GET list` del servicio `linkedDevice`.",
)
def devices_list(
    token: Annotated[str, Depends(require_token)],
) -> HTTPOperationResult:
    return _raw(call_operation("linkedDevice", "getLinkedDevices", token=token))


@devices_router.post(
    "/logout",
    response_model=HTTPOperationResult,
    summary="Cierra la sesión de un dispositivo",
    description=(
        "`POST logout`. El cuerpo `LinkedDeviceLogoutRequest` no está reconstruido; se "
        "envía como JSON."
    ),
    dependencies=[Depends(require_write)],
)
def devices_logout(
    body: LogoutDeviceRequest,
    token: Annotated[str, Depends(require_token)],
) -> HTTPOperationResult:
    return _raw(
        call_operation("linkedDevice", "logoutDevice", body=body.data, token=token)
    )


@devices_router.post(
    "/link",
    response_model=HTTPOperationResult,
    summary="Vincula un dispositivo por URL",
    description=(
        "`GET` con `@Url`. El endpoint del cliente pasa la URL absoluta indicada en el "
        "cuerpo y no construye ruta."
    ),
    dependencies=[Depends(require_write)],
)
def devices_link(
    body: LinkDeviceRequest,
    token: Annotated[str, Depends(require_token)],
) -> HTTPOperationResult:
    return _raw(
        call_operation(
            "linkedDevice", "linkDevice", absolute_url=body.url, token=token
        )
    )


# ---------------------------------------------------------------------------
# Stickers
# ---------------------------------------------------------------------------


@stickers_router.get(
    "/packs",
    response_model=HTTPOperationResult,
    summary="Packs de stickers",
    description="`GET v1/stickers/packs/{limit}/{offset}`.",
)
def stickers_packs(
    token: Annotated[str, Depends(require_token)],
    limit: int = Query(default=20, ge=1, le=200),
    offset: int = Query(default=0, ge=0),
) -> HTTPOperationResult:
    return _raw(
        call_operation(
            "stickers",
            "packs",
            path_params={"limit": limit, "offset": offset},
            token=token,
        )
    )


@stickers_router.get(
    "/packs/{pack_name}",
    response_model=HTTPOperationResult,
    summary="Info de un pack de stickers",
    description="`GET v1/stickers/info/{pack_name}`.",
)
def stickers_pack_info(
    pack_name: str,
    token: Annotated[str, Depends(require_token)],
) -> HTTPOperationResult:
    return _raw(
        call_operation(
            "stickers", "packInfo", path_params={"pack_name": pack_name}, token=token
        )
    )


# ---------------------------------------------------------------------------
# Report
# ---------------------------------------------------------------------------


@report_router.post(
    "/message",
    response_model=HTTPOperationResult,
    summary="Denuncia un mensaje",
    description=(
        "`POST v1/report`. El cuerpo `ReportMessageRequest` no está reconstruido; se "
        "envía como JSON."
    ),
    dependencies=[Depends(require_write)],
)
def report_message(
    body: ReportMessageRequest,
    token: Annotated[str, Depends(require_token)],
) -> HTTPOperationResult:
    return _raw(call_operation("report", "reportMessage", body=body.data, token=token))


# ---------------------------------------------------------------------------
# Generic
# ---------------------------------------------------------------------------


@generic_router.post(
    "/{service}/{method}",
    response_model=HTTPOperationResult,
    summary="Proxy genérico (32 endpoints; 33 operaciones)",
    description=(
        "Invoca una operación del catálogo por `service` y `method`. Sirve también "
        "para operaciones GET: el verbo real lo decide el catálogo, no el método HTTP "
        "de esta petición. Si la operación es de escritura y `TODUS_ALLOW_WRITE=false`, "
        "responde 403."
    ),
    responses={
        403: {"description": "Escritura deshabilitada."},
        404: {"description": "Operación desconocida."},
    },
)
def http_generic(
    service: str,
    method: str,
    body: HTTPOperationRequest,
    header_token: Annotated[str | None, Depends(get_token)] = None,
) -> HTTPOperationResult:
    op = find_operation(service, method)
    if op.verb in {"POST", "PUT", "PATCH", "DELETE"} and not get_settings().allow_write:
        raise WriteDisabledError(
            "las operaciones de escritura están deshabilitadas",
            extra={"service": service, "method": method, "verb": op.verb},
        )
    return _raw(
        call_operation(
            service,
            method,
            path_params=body.path_params,
            query=body.query,
            body=body.body,
            body_base64=body.body_base64,
            absolute_url=body.absolute_url,
            headers=body.headers,
            token=body.token or header_token,
        )
    )


ROUTERS = [
    auth_router,
    certified_router,
    users_router,
    catalogue_router,
    client_router,
    devices_router,
    stickers_router,
    report_router,
    generic_router,
]
