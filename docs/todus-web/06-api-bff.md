# 06 — Backend BFF: autenticación, sesiones y API

## 1. Objetivo

El BFF (Backend For Frontend) convierte el gateway ToDus en una API segura para una SPA:

- Oculta el token ToDus.
- Autentica con teléfono + contraseña de acceso.
- Mantiene sesiones XMPP en memoria.
- Expone `/api/v1` estable y tipado.
- Entrega eventos por SSE.
- Traduce errores.
- Aplica rate limit, CSRF y CORS.

No reimplementa XMPP, protobuf ni lógica ToDus.

## 2. Prefijo y convenciones

- Prefijo: `/api/v1`.
- JSON en `snake_case` (igual que el gateway) para no mapear campos dos veces.
- Fechas ISO 8601 UTC.
- IDs como strings.
- `Content-Type: application/json`.
- Respuestas de error uniformes.
- Sin `Cache-Control` público; usar `no-store` en respuestas autenticadas.
- `Vary: Origin`.
- `X-Request-ID` en todas las respuestas.

## 3. Variables de entorno

| Variable | Obligatoria | Default | Descripción |
|---|---|---|---|
| `TODUS_WEB_PASSWORD` | Sí | — | Contraseña de acceso personal. Nunca en el repo. |
| `TODUS_WEB_SECRET` | Sí | — | Secreto de firma de cookies. Largo y aleatorio. |
| `TODUS_WEB_ALLOWED_ORIGINS` | Sí | — | Orígenes exactos separados por coma. |
| `TODUS_WEB_COOKIE_SECURE` | Sí | `true` | `true` en Render. |
| `TODUS_WEB_COOKIE_SAMESITE` | Sí | `none` | `none` en Render; `lax` en local. |
| `TODUS_WEB_COOKIE_NAME` | No | `__Host-td_session` | En local usar `td_session` si `Secure=false`. |
| `TODUS_WEB_SESSION_DAYS` | No | `30` | Duración máxima de cookie “recordarme”. |
| `TODUS_WEB_IDLE_MINUTES` | No | `15` | Cierre de sesión XMPP inactiva. |
| `TODUS_WEB_MAX_EVENTS` | No | `1000` | Tamaño del ring buffer SSE. |
| `TODUS_WEB_RATE_LIMIT_LOGIN` | No | `5` | Intentos de login por minuto/IP. |
| `TODUS_WEB_FEATURES` | No | ver `17` | JSON o CSV de feature flags. |
| `TODUS_ALLOW_WRITE` | Sí | `true` | Debe ser `true` para enviar mensajes. |

Las variables del gateway existente (`TODUS_HTTP_TIMEOUT`, `TODUS_XMPP_TIMEOUT`, `TODUS_IQ_TIMEOUT`, `TODUS_CONNECT_RETRIES`) se mantienen; ver `12-render-despliegue.md`.

Si falta `TODUS_WEB_PASSWORD` o `TODUS_WEB_SECRET`, el backend **no arranca** (fail closed).

## 4. Login

### 4.1 Request

```http
POST /api/v1/auth/login
Content-Type: application/json

{
  "phone": "55555555",
  "password": "la-clave-del-propietario",
  "remember": true
}
```

- `phone`: 8 u 10 dígitos; se normaliza.
- `password`: contraseña de acceso, no ToDus.
- `remember`: cookie persistente 30 días; si es `false`, cookie de sesión.

### 4.2 Validación

1. Sanitizar `phone` a dígitos.
2. Normalizar a `53` + 8 dígitos.
3. Rate limit por IP y por teléfono.
4. Comparar contraseña con `secrets.compare_digest`.
5. Obtener token ToDus y crear sesión XMPP.
6. Si falla ToDus, devolver `AUTH_UPSTREAM_FAILED` 502; no crear cookie.
7. Emitir cookie y CSRF.

### 4.3 Respuesta

```json
{
  "account": {
    "username": "5355555555",
    "jid": "5355555555@im.todus.cu",
    "todus_id": "3e5ac46efbedb74ceae22d7894985942",
    "display_name": null,
    "avatar_url": null
  },
  "csrf_token": "opaco-aleatorio",
  "expires_at": "2027-01-13T20:31:00.000Z",
  "features": { "channels": false, "calls": false, "dev_console": false }
}
```

La respuesta **nunca** incluye el token ToDus, la cookie ni el `session_id` interno.

### 4.4 Errores

| HTTP | Código | Cuándo |
|---|---|---|
| 400 | `INVALID_PHONE` | Teléfono mal formado. |
| 401 | `INVALID_CREDENTIALS` | Contraseña incorrecta. |
| 429 | `RATE_LIMITED` | Demasiados intentos. |
| 502 | `AUTH_UPSTREAM_FAILED` | ToDus rechazó token o sesión. |
| 503 | `SESSION_UNAVAILABLE` | No se pudo crear XMPP. |

No revelar si el teléfono existe o no en ToDus; usar el mismo mensaje para credenciales inválidas.

## 5. Cookie de sesión

- Nombre: `settings.web_cookie_name`.
  - Producción: `__Host-td_session`.
  - Local sin HTTPS: `td_session` (el prefijo `__Host-` exige `Secure`).
- Flags:
  - `HttpOnly`
  - `Secure` (Render)
  - `SameSite=None` (cross-site) o `Lax` (local)
  - `Path=/`
  - sin `Domain`
  - `Max-Age` solo si `remember`
- Contenido firmado con `itsdangerous.URLSafeTimedSerializer`:
  - `sub`: username.
  - `csrf`: token CSRF.
  - `pwv`: huella corta de la contraseña para invalidar cookies al cambiarla.
  - `iat`: timestamp.
- Firma: `TODUS_WEB_SECRET`.
- No contiene el token ToDus.
- No se cifra; no poner datos sensibles adicionales.
- Si la firma o `pwv` no coinciden, borrar cookie y devolver 401.

## 6. CSRF

- El token CSRF va dentro de la cookie firmada y se devuelve en login y `/auth/me`.
- La SPA lo guarda **en memoria** (no en localStorage).
- En cada `POST`, `PUT`, `PATCH`, `DELETE`:
  - Leer `X-CSRF-Token`.
  - Comparar en tiempo constante con el del payload de cookie.
  - Si falta o no coincide: `403 CSRF_FAILED`.
- Excepción: `POST /auth/login` (no hay cookie todavía).
- SSE y GET no requieren CSRF.
- Además validar `Origin`/`Referer` contra `TODUS_WEB_ALLOWED_ORIGINS` en métodos mutables. Si el origen no coincide: `403 ORIGIN_FORBIDDEN`.

## 7. CORS

Configuración exacta:

```python
CORSMiddleware(
    app,
    allow_origins=settings.web_allowed_origins,
    allow_credentials=True,
    allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allow_headers=["Content-Type", "X-CSRF-Token", "X-Request-ID"],
    expose_headers=["X-Request-ID"],
    max_age=600,
)
```

- No usar `allow_origins=["*"]` con credenciales.
- En local, permitir `http://localhost:5173` y `http://127.0.0.1:5173`.
- Si se usa el dominio de Render, permitir exactamente `https://<static>.onrender.com`.

## 8. Dependencia de autenticación

```text
get_current_account(request) -> AccountContext
  1. leer cookie
  2. verificar firma y expiración
  3. verificar pwv
  4. obtener/crear AccountRuntime
  5. asegurar sesión XMPP
  6. devolver {username, runtime, csrf}
```

- Ningún endpoint de negocio acepta `session_id`, `username` ni token desde el cliente.
- El `username` sale siempre de la cookie firmada.
- Un `session_id` nunca se expone a la SPA.

## 9. AccountRuntime

```python
@dataclass
class AccountRuntime:
    username: str
    token: str
    session: XmppSession
    session_id: str
    event_log: deque[Event]
    subscribers: set[asyncio.Queue[Event]]
    next_seq: int
    last_used: float
    pump_task: asyncio.Task | None
    lock: asyncio.Lock
```

### Reglas

- Una sesión XMPP por cuenta.
- `ensure_session()` crea token y sesión si no existen.
- Si el gateway responde 401, renovar token una vez y reintentar.
- Si el XMPP está muerto, recrear sesión.
- Actualizar `last_used` en cada request y SSE.
- Reaper cada 60 s: cerrar sesiones con `last_used` > 15 min y sin SSE activo.
- Al cerrar: cancelar pump, cerrar XMPP, descartar event log.
- Al reiniciar Render: el event log se pierde; la cookie sigue válida; la sesión se recrea. Los mensajes no leídos quedan en offline.

## 10. Event bus y SSE

### EventPump

- Una tarea por runtime.
- Lee de la cola de mensajes/eventos de la sesión gateway.
- Asigna `seq` incremental.
- Añade al `deque(maxlen=TODUS_WEB_MAX_EVENTS)`.
- Publica a suscriptores.
- Si el deque desborda, marca `gap=True`; los clientes que pidan un `seq` perdido reciben `RESYNC_REQUIRED`.

### SSE

```http
GET /api/v1/events
Accept: text/event-stream
Cookie: __Host-td_session=...
Last-Event-ID: 123
```

Formato:

```text
retry: 3000
id: 0
event: hello
data: {"server_instance":"uuid","seq":0,"type":"hello","payload":{"features":{},"account":{}}}

id: 124
event: message
data: {"server_instance":"uuid","seq":124,"type":"message","payload":{...}}

: heartbeat

```

- Eventos: `hello`, `message`, `presence`, `receipt`, `contact`, `group`, `block`, `session`, `error`, `resync`, `heartbeat`.
- `hello` es siempre el primero; contiene `server_instance` y `features`.
- Heartbeat cada 15 s.
- El servidor cierra la conexión cada 10 min para evitar conexiones infinitas; el cliente reconecta con `Last-Event-ID`.
- Cola de suscriptor máxima: 200 eventos. Si se llena, cerrar y forzar reconexión.
- No comprimir SSE.
- Cabeceras: `Cache-Control: no-cache`, `X-Accel-Buffering: no`, `Connection: keep-alive`.

### Sync

```http
GET /api/v1/sync?since=123
```

Respuesta:

```json
{
  "events": [],
  "next": 123,
  "resync_required": false,
  "server_instance": "uuid-del-proceso",
  "server_time": "2026-12-14T20:31:00.000Z"
}
```

- Si `since` es más antiguo que el buffer: `409 RESYNC_REQUIRED`.
- La SPA entonces refresca contactos, grupos y bloqueos; los mensajes perdidos no se recuperan por SSE.

## 11. Rate limiting

En memoria, sin Redis:

| Ámbito | Límite |
|---|---|
| Login por IP | 5/min, 20/hora |
| Login por teléfono | 5/min, 20/hora |
| API autenticada | 120/min |
| Envío de mensajes | 30/min |
| Subida de medios (petición de URL) | 30/min |
| SSE | 1 conexión por cuenta |

Respuesta 429:

```json
{
  "error": {
    "code": "RATE_LIMITED",
    "message": "Demasiadas solicitudes. Intenta de nuevo en unos segundos.",
    "details": { "retry_after": 12 },
    "request_id": "..."
  }
}
```

Cabecera `Retry-After`.

## 12. Límites de payload

- Texto de mensaje: 16 000 caracteres.
- JSON de API: 256 KB.
- Adjuntos: hasta 100 MB, validados antes de subir; el backend no los transporta.
- Campos desconocidos: rechazar con 422 (Pydantic `extra="forbid"` en DTOs del BFF).
- Nombres de archivo: sanitizar; no usarlos como rutas.
- XML crudo (dev): máximo 64 KB; solo dev.

## 13. Formato de error

```json
{
  "error": {
    "code": "UPSTREAM_ERROR",
    "message": "El servidor de ToDus no respondió correctamente.",
    "details": { "upstream_status": 502 },
    "request_id": "01J..."
  }
}
```

Códigos estables:

| Código | HTTP | Significado |
|---|---|---|
| `AUTH_REQUIRED` | 401 | Sin cookie o inválida. |
| `INVALID_CREDENTIALS` | 401 | Login incorrecto. |
| `INVALID_PHONE` | 400 | Teléfono mal formado. |
| `AUTH_UPSTREAM_FAILED` | 502 | ToDus rechazó token o sesión. |
| `CSRF_FAILED` | 403 | Token CSRF ausente/incorrecto. |
| `ORIGIN_FORBIDDEN` | 403 | Origen no permitido. |
| `RATE_LIMITED` | 429 | Límite excedido. |
| `VALIDATION_ERROR` | 422 | Payload inválido. |
| `NOT_FOUND` | 404 | Recurso no encontrado. |
| `CONFLICT` | 409 | Conflicto de estado. |
| `RESYNC_REQUIRED` | 409 | Cursor SSE perdido. |
| `UNAVAILABLE` | 503 | Módulo ToDus no desplegado. |
| `SESSION_UNAVAILABLE` | 503 | No se pudo crear sesión. |
| `UPSTREAM_ERROR` | 502 | ToDus falló. |
| `GATEWAY_TIMEOUT` | 504 | ToDus no respondió a tiempo. |
| `PAYLOAD_TOO_LARGE` | 413 | Payload excedido. |
| `UNSUPPORTED_MEDIA_TYPE` | 415 | Tipo no permitido. |
| `INTERNAL_ERROR` | 500 | Error inesperado. |

El backend no devuelve stack traces ni XML crudo salvo en `/dev`.

## 14. Mapa de rutas BFF → gateway

El BFF importa funciones del gateway; las rutas indicadas son la referencia lógica. No llamar por HTTP al propio gateway.

| BFF | Gateway / lógica |
|---|---|
| `POST /auth/login` | `auth/token` + `POST /xmpp/sessions` |
| `GET /auth/me` | cookie + runtime |
| `POST /auth/logout` | cerrar sesión |
| `GET /session` | estado de `XmppSession` |
| `POST /session/ping` | `ping` |
| `POST /session/presence` | `send_presence` |
| `POST /session/reconnect` | cerrar y recrear XMPP |
| `POST /session/close` | cerrar XMPP sin borrar cookie |
| `GET /events` | event bus |
| `GET /sync` | event bus |
| `GET /contacts` | `roster` list |
| `GET /contacts/hash` | `roster/RosterGetHashIQ` |
| `GET /contacts/version` | `roster/RosterGetVersionIQ` |
| `PUT /contacts` | `roster/RosterUpdateIQ` |
| `DELETE /contacts` | `roster/RosterDeleteIQ` |
| `GET /contacts/todus-id` | `roster/RosterGetToDusIdIQ` |
| `PUT /contacts/todus-id` | `roster/RosterEditToDusIdIQ` |
| `POST /contacts/users-info` | `roster/RosterGetUsersInfoIQ` |
| `GET /contacts/{jid}/last` | `last/LastIQ` |
| `GET /privacy` | `privacy/PrivacyGetIQ` |
| `PUT /privacy` | `privacy/PrivacyUpdateIQ` |
| `GET /privacy/groups` | `privacy/PrivacyAddGetIQ` |
| `PUT /privacy/groups` | `privacy/PrivacyAddUpdateIQ` |
| `GET /blocks` | `block/GetBlockListIQ` / paginado |
| `POST /blocks` | `block/BlockUserIQ` |
| `DELETE /blocks/{username}` | `block/UnBlockUserIQ` |
| `POST /messages/text` | `send_text` |
| `POST /messages/image` | `send_image` |
| `POST /messages/file` | `send_file` |
| `POST /messages/audio` | `send_audio` |
| `POST /messages/voice` | `send_voice` |
| `POST /messages/video` | `send_video` |
| `POST /messages/sticker` | `send_sticker` |
| `POST /messages/location` | `send_location` |
| `POST /messages/mention` | `send_mention` |
| `POST /messages/reaction` | `send_reaction` |
| `POST /messages/marker` | `send_chat_marker` + `send_marker` |
| `POST /messages/tdack` | `send_tdack` |
| `POST /messages/raw` | solo dev; `send_raw` |
| `GET /offline` | `offline/GetOfflineIQ` |
| `POST /offline/{id}/ack` | `offline/SendOfflineIdIQ` |
| `GET /groups` | `groups/GetGroupListPaginatedIQ` |
| `GET /groups/{jid}` | `groups/GroupInfoByIdIQ` |
| `POST /groups/info-by-link` | `groups/GroupInfoIQByLink` |
| `GET /groups/{jid}/members` | `groups/GroupMembersIQ` |
| `POST /groups/join` | `groups/JoinGroupIQ` |
| `POST /groups/{jid}/leave` | `groups/LeaveGroupIQ` |
| `POST /groups` | `groups/CreateGroupIQ` |
| `POST /groups/members` | `groups/AddGroupMembersIQ` |
| `POST /groups/members/expel` | `groups/ExpelMemberFromGroupIQ` |
| `POST /groups/promote` | `groups/PromoteGroupAdminIQ` |
| `POST /groups/demote` | `groups/DemoteGroupAdminIQ` |
| `GET /groups/{jid}/link` | `groups/GroupGetLinkIQ` |
| `PUT /groups/{jid}/link` | `groups/GroupSetLinkIQ` |
| `PUT /groups/{jid}/config` | `groups/ChangeGroupConfigsIQ` |
| `POST /status` | `status/PublishStatusIQ` |
| `DELETE /status/{id}` | `status/DeleteStatusIQ` |
| `GET /status/{uid}` | `status/GetStatusIQ` |
| `GET /status/followers/{uid}` | `status/GetFollowersIQ` |
| `GET /status/following/{uid}` | `status/GetFollowingIQ` |
| `GET /status/follow/{uid}` | `status/GetFollowInfoIQ` |
| `POST /status/follow/{uid}` | `status/FollowIQ` |
| `POST /status/unfollow/{uid}` | `status/UnFollowIQ` |
| `GET /near/status` | `near/NearGetStatusIQ` |
| `POST /near/location` | `near/NearSetIQ` |
| `POST /near/hide` | `near/NearHideIQ` |
| `GET /near/people` | `near/PeopleNearIQ` |
| `GET /calls/turn` | `call/GetCredentialsIQ` |
| `POST /calls/status` | `call/CallStatusIQ` |
| `POST /media/put-url` | `s3/PutUrlIQ` |
| `POST /media/get-url` | `s3/GetUrlIQ` |
| `GET /channels` | `channels/GetChannelListIQ` |
| `GET /channels/info` | `channels/ChannelInfoIQById` / `ByLink` |
| `POST /channels` | `channels/CreateChannelIQ` |
| `POST /channels/publish` | `channels/PublishToChannelIQ` |
| `POST /channels/subscribe` | `channels/SubscribeToChannelIQ` |
| `POST /channels/leave` | `channels/LeaveChannelIQ` |
| `GET /channels/{id}/admins` | `channels/GetChannelAdminsIQ` |
| `GET /channels/{id}/subscribers` | `channels/GetChannelSubscribersIQ` |
| `GET /channels/{id}/publications` | `channels/GetPublicationsChannelIQ` |
| `GET /catalog/version` | HTTP `catalogue.version` |
| `GET /catalog/my-shop` | HTTP `catalogue.myShop` |
| `GET /catalog/shop/{todus_id}` | HTTP `catalogue.shop` |
| `GET /catalog/product/{todus_id}/{id}` | HTTP `catalogue.getProduct` |
| `PUT /catalog/product` | HTTP `catalogue.addProduct` |
| `PATCH /catalog/product/{id}` | HTTP `catalogue.updateProduct` |
| `DELETE /catalog/product/{id}` | HTTP `catalogue.deleteProduct` |
| `GET /catalog/search/tag` | HTTP `catalogue.searchProductsByTag` |
| `GET /catalog/tags/{todus_id}` | HTTP `catalogue.searchTags` |
| `GET /catalog/request/{id}` | HTTP `catalogue.requestProduct` |
| `GET /catalog/share/product/{id}` | HTTP `catalogue.shareProduct` |
| `GET /catalog/share/catalog/{id}` | HTTP `catalogue.shareCatalog` |
| `GET /certified/{uid}` | HTTP `certified.getInfo` |
| `GET /certified/{uid}/raw` | HTTP `certified.getInfo` crudo |
| `GET /certified/{uid}/error` | HTTP `certified.getInfoOrError` |
| `POST /certified/{uid}/subscribe` | HTTP `certified.subscribe` |
| `DELETE /certified/{uid}/subscribe` | HTTP `certified.unSubscribe` |
| `POST /profile` | HTTP `user.updateProfile` |
| `GET /devices` | HTTP `linkedDevice.getLinkedDevices` |
| `POST /devices/logout` | HTTP `linkedDevice.logoutDevice` |
| `GET /devices/link` | HTTP `linkedDevice.linkDevice` |
| `POST /report` | HTTP `report.reportMessage` |
| `GET /version` | IQ `version/GetUpdateInfoIQ` |
| `GET /releases/latest` | HTTP `client.lastRelease` |
| `GET /releases/todus/latest` | HTTP `client.lastReleaseFromToDus` |
| `GET /releases/beta/latest` | HTTP `client.lastBetaFromToDus` |
| `GET /releases/download` | HTTP `client.downloadLink` |
| `GET /stickers/packs` | HTTP `sticker.packs` |
| `GET /stickers/packs/{name}` | HTTP `sticker.packInfo` |
| `GET /dev/catalog` | catálogos del gateway |
| `POST /dev/iq` | `IQSendRequest` |
| `POST /dev/raw` | XML crudo de sesión |
| `POST /dev/http/{service}/{method}` | proxy HTTP existente |
| `GET /dev/metrics` | métricas en memoria |
| `GET /dev/logs` | logs en memoria (sin secretos) |

## 15. Feature flags

El backend expone un objeto `features` en `/auth/me` y `/health` (sin secretos). Flags mínimos:

```json
{
  "channels": false,
  "status_read": false,
  "status_publish": false,
  "calls": false,
  "dev_console": false,
  "catalog": true,
  "catalog_write": false,
  "nearby": true,
  "certified": true,
  "sticker_packs": false,
  "linked_devices": false,
  "raw_messages": false,
  "roster_write": false,
  "blocks_write": true
}
```

- `channels=false`: ocultar sección o mostrar “no disponible”.
- `status_read=false`: ocultar feed/seguidores; permitir publicar si `status_publish`.
- `calls=false`: ocultar botón de llamada y pantalla de llamadas.
- `dev_console=false`: no montar `/dev` ni mostrar enlace.
- `raw_messages=false`: no mostrar editor de XML en UI normal.
- La SPA no decide sola: usa el flag del backend.

## 16. Logs y observabilidad

- Log estructurado en una línea JSON:
  - `ts`, `level`, `request_id`, `method`, `path`, `status`, `duration_ms`, `user_hash`, `event`.
- No loggear:
  - cookies,
  - token,
  - contraseña,
  - query con teléfono,
  - cuerpo de mensajes,
  - XML completo (excepto dev y con redacción).
- `user_hash` = SHA-256(username + secreto)[:12].
- Métricas en memoria:
  - requests, errores, latencia p50/p95,
  - sesiones activas,
  - eventos emitidos,
  - reconexiones SSE,
  - subidas fallidas.
- No usar servicios externos.

## 17. Health

```http
GET /api/v1/health
```

```json
{
  "status": "ok",
  "version": "1.0.0",
  "uptime_seconds": 123,
  "features": { "...": true }
}
```

- No comprobar ToDus en health para no bloquear Render.
- `GET /api/v1/ready` comprueba que el proceso puede atender (siempre 200 si arrancó).
- No exponer memoria exacta ni rutas internas.

## 18. Cierre y apagado

- `lifespan` cierra sesiones XMPP y cancela tareas al apagar.
- No bloquear el apagado más de 5 s.
- Si Render mata el proceso, la cookie sigue válida y la sesión se recrea.

## 19. Reglas de implementación

1. El BFF no acepta `session_id` del cliente.
2. El BFF no devuelve token ni cookie en JSON.
3. El BFF no usa `localStorage`; es backend.
4. El BFF no escribe en disco.
5. El BFF no reimplementa XML; llama al gateway.
6. El BFF no llama a ToDus desde el navegador.
7. El BFF no usa hilos nuevos por request; usa asyncio y `run_in_threadpool` solo para I/O bloqueante del gateway si es necesario.
8. El BFF no mantiene más de una sesión por cuenta.
9. El BFF no cachea mensajes en servidor.
10. El BFF no confía en el `Origin` ausente en producción; si falta, rechazar métodos mutables.
