# 07 — Contratos de la API BFF

Base: `VITE_API_BASE_URL` + `/api/v1`.
Todos los endpoints salvo `auth/login` y `health` requieren cookie válida.
Los métodos mutables requieren `X-CSRF-Token`.
JSON en `snake_case`.

## 1. DTOs comunes

### 1.1 Account

```ts
interface AccountDTO {
  username: string;
  jid: string;
  todus_id: string | null;
  display_name: string | null;
  avatar_url: string | null;
}
```

### 1.2 Contact

```ts
interface ContactDTO {
  jid: string;
  username: string | null;
  todus_id: string | null;
  name: string | null;
  alias: string | null;
  avatar_url: string | null;
  presence: 'chat' | 'online' | 'away' | 'xa' | 'dnd' | 'offline' | 'unknown';
  presence_text: string | null;
  last_seen_at: string | null;
  is_blocked: boolean;
  updated_at: string;
}
```

### 1.3 Conversation

```ts
interface ConversationDTO {
  jid: string;
  kind: 'direct' | 'group' | 'channel';
  title: string;
  subtitle: string | null;
  avatar_url: string | null;
  last_message: MessageDTO | null;
  unread_count: number;
  mention_count: number;
  is_pinned: boolean;
  is_archived: boolean;
  is_muted: boolean;
  updated_at: string;
}
```

### 1.4 Message

```ts
interface MessageDTO {
  id: string;
  client_id: string;
  stanza_id: string | null;
  conversation_jid: string;
  sender_jid: string | null;
  sender_username: string | null;
  direction: 'incoming' | 'outgoing' | 'system';
  type: 'text' | 'image' | 'file' | 'audio' | 'voice' | 'video' | 'sticker'
      | 'location' | 'mention' | 'reaction' | 'contact' | 'gif' | 'button'
      | 'event' | 'call' | 'forward' | 'edited' | 'deleted' | 'marker'
      | 'tdack' | 'offline' | 'unknown';
  body: string | null;
  timestamp: string;
  state: 'queued' | 'sending' | 'sent' | 'delivered' | 'read' | 'failed' | 'cancelled';
  error_code: string | null;
  error_message: string | null;
  reply_to_id: string | null;
  forwarded_from: string | null;
  reactions: Array<{ emoji: string; user_jid: string; created_at: string }>;
  mentions: Array<{ user_jid: string; label: string; offset: number; length: number }>;
  metadata: Record<string, unknown>;
  created_at: string;
  updated_at: string;
}
```

### 1.5 Attachment

```ts
interface AttachmentDTO {
  id: string;
  message_id: string;
  kind: 'image' | 'file' | 'audio' | 'voice' | 'video' | 'sticker';
  url: string;
  thumb_url: string | null;
  name: string | null;
  mime: string | null;
  size: number | null;
  width: number | null;
  height: number | null;
  duration: number | null;
  status: 'remote' | 'downloading' | 'cached' | 'failed';
}
```

### 1.6 Group

```ts
interface GroupDTO {
  jid: string;
  name: string;
  subject: string | null;
  description: string | null;
  picture_url: string | null;
  link: string | null;
  admin_jid: string | null;
  is_member: boolean;
  role: 'owner' | 'admin' | 'member' | 'none';
  member_count: number | null;
  config: Record<string, unknown> | null;
  updated_at: string;
}
```

### 1.7 Member

```ts
interface GroupMemberDTO {
  group_jid: string;
  user_jid: string;
  username: string | null;
  name: string | null;
  avatar_url: string | null;
  role: 'owner' | 'admin' | 'member' | 'none';
  affiliation: string | null;
}
```

### 1.8 Paginación

```json
{
  "items": [],
  "total": null,
  "limit": 50,
  "offset": 0,
  "next_offset": null
}
```

Reglas:

- `limit` por defecto 50, máximo 100.
- `offset` por defecto 0.
- Si el upstream no da total, `total` es `null`.
- No usar paginación por página; siempre limit/offset.

### 1.9 Error

```json
{
  "error": {
    "code": "UPSTREAM_ERROR",
    "message": "El servidor de ToDus no respondió correctamente.",
    "details": {},
    "request_id": "01J..."
  }
}
```

## 2. Autenticación

### `POST /auth/login`

Request:

```json
{
  "phone": "55555555",
  "password": "clave-privada",
  "remember": true
}
```

Response 200: `{ account, csrf_token, expires_at, features }`.
Errores: 400 `INVALID_PHONE`, 401 `INVALID_CREDENTIALS`, 429 `RATE_LIMITED`, 502 `AUTH_UPSTREAM_FAILED`, 503 `SESSION_UNAVAILABLE`.

### `GET /auth/me`

Response 200:

```json
{
  "account": { "username": "5355555555", "jid": "5355555555@im.todus.cu", "todus_id": null, "display_name": null, "avatar_url": null },
  "csrf_token": "opaco",
  "features": {},
  "session": { "status": "connected", "started_at": "2026-12-14T20:31:00.000Z", "last_ping_ms": 43 }
}
```

401 `AUTH_REQUIRED` si cookie inválida.

### `POST /auth/logout`

Request: vacío.
Response 204.
Cierra XMPP, borra cookie. Requiere CSRF.

## 3. Sesión

### `GET /session`

```json
{
  "status": "connected",
  "username": "5355555555",
  "jid": "5355555555@im.todus.cu",
  "resource": "todus",
  "started_at": "...",
  "last_ping_ms": 43,
  "last_error": null
}
```

### `POST /session/ping`

Response 200: `{ "ok": true, "latency_ms": 43, "at": "..." }`.
503 `SESSION_UNAVAILABLE` si no hay sesión.

### `POST /session/presence`

```json
{ "show": "chat", "status": "Disponible", "priority": 0 }
```

Response 204.

### `POST /session/reconnect`

Fuerza cierre y recreación de XMPP.
Response 200: `{ "status": "connected" }`.

### `POST /session/close`

Cierra XMPP sin borrar la cookie. La próxima petición autenticada recrea la sesión.
Response 204. Requiere CSRF.

## 4. Eventos

### `GET /events`

SSE. Cabecera `Last-Event-ID` opcional.

Eventos:

```json
{ "seq": 0, "type": "hello", "payload": { "server_instance": "uuid", "features": {}, "account": {} } }
{ "seq": 124, "type": "message", "payload": { "message": { } } }
{ "seq": 125, "type": "presence", "payload": { "jid": "...", "show": "chat", "status": null } }
{ "seq": 126, "type": "receipt", "payload": { "message_id": "...", "state": "read" } }
{ "seq": 127, "type": "session", "payload": { "status": "connected" } }
{ "seq": 128, "type": "error", "payload": { "code": "...", "message": "..." } }
```

`event: resync` si el cursor es inválido.

### `GET /sync?since=123`

```json
{
  "events": [],
  "next": 123,
  "resync_required": false,
  "server_instance": "uuid-del-proceso",
  "server_time": "2026-12-14T20:31:00.000Z"
}
```

409 `RESYNC_REQUIRED` si el cursor es demasiado antiguo.

## 5. Contactos

### `GET /contacts?limit=50&offset=0`

Response: `Paginated<ContactDTO>`.
Llama a roster list. No incluye contactos locales manuales; esos viven solo en IndexedDB.

### `GET /contacts/hash`

```json
{ "hash": "abc", "version": null }
```

### `GET /contacts/version?user=5355555555@im.todus.cu`

Parcial: puede devolver 502. La UI debe mostrar “versión no disponible” y seguir con hash/lista.

### `PUT /contacts`

```json
{
  "contacts": [
    { "jid": "5356666666@im.todus.cu", "username": "5356666666", "name": "Prueba" }
  ]
}
```

Parcial: el formato de contacto no está reconstruido. Si el servidor rechaza, devolver `UPSTREAM_ERROR` con `details.reason = "ROSTER_UPDATE_UNSUPPORTED"` y la UI muestra el aviso.

### `DELETE /contacts`

```json
{ "contacts": ["5356666666@im.todus.cu"] }
```

Parcial, igual que el anterior.

### `GET /contacts/todus-id?username=5356666666`

Parcial. Respuesta `{ "todus_id": "...", "username": "...", "min_version_allowed": null }` o error controlado.

### `PUT /contacts/todus-id`

```json
{ "todus_id": "..." }
```

Parcial.

### `POST /contacts/users-info`

```json
{ "numbers": ["5356666666"] }
```

Parcial: puede devolver `ERR_USER_BAD_REQUEST`. La UI muestra “no disponible”.

### `GET /contacts/{jid}/last`

```json
{ "jid": "...", "last_seen_at": "...", "raw": {} }
```

## 6. Privacidad

### `GET /privacy`

```json
{ "info": "everybody", "last": "contacts", "profile_photo": "everybody" }
```

### `PUT /privacy`

```json
{ "info": "contacts", "last": "nobody", "profile_photo": "everybody" }
```

### `GET /privacy/groups`

```json
{ "who_can": "all", "exceptions": [] }
```

### `PUT /privacy/groups`

```json
{ "who_can": "contacts", "exceptions": ["5356666666"] }
```

## 7. Bloqueos

### `GET /blocks?limit=50&offset=0`

```json
{ "items": [{ "username": "535...", "jid": null, "display_name": null, "blocked_at": "..." }], "total": 1, "limit": 50, "offset": 0, "next_offset": null }
```

### `POST /blocks`

```json
{ "username": "5356666666" }
```

Respuesta:

```json
{ "ok": false, "code": "ERR_BLOCK_BAD_REQUEST", "message": "El servidor rechazó la operación; probablemente el usuario debe estar en el roster." }
```

No lanzar 500 si el IQ es de error; devolver 200 con `ok:false` y mensaje controlado. Si el fallo es de red, 502.

### `DELETE /blocks/{username}`

Igual que `POST`, con `ok` y mensaje.

## 8. Mensajes

Todas las peticiones incluyen `client_id` (UUID) para idempotencia. `to` es JID completo; si no tiene `@`, el BFF añade `@im.todus.cu`.

### `POST /messages/text`

```json
{ "to": "5356666666@im.todus.cu", "client_id": "uuid", "body": "Hola", "reply_to_id": null }
```

### `POST /messages/image`

```json
{ "to": "...", "client_id": "uuid", "url": "https://...", "thumb_url": null, "name": "foto.jpg", "mime": "image/jpeg", "size": 12345, "width": 800, "height": 600 }
```

### `POST /messages/file`

```json
{ "to": "...", "client_id": "uuid", "url": "https://...", "name": "doc.pdf", "mime": "application/pdf", "size": 12345 }
```

### `POST /messages/audio`

```json
{ "to": "...", "client_id": "uuid", "url": "https://...", "name": "audio.m4a", "mime": "audio/mp4", "size": 12345, "duration": 12 }
```

### `POST /messages/voice`

```json
{ "to": "...", "client_id": "uuid", "url": "https://...", "mime": "audio/ogg", "size": 12345, "duration": 8, "waveform": null }
```

### `POST /messages/video`

```json
{ "to": "...", "client_id": "uuid", "url": "https://...", "thumb_url": null, "name": "video.mp4", "mime": "video/mp4", "size": 12345, "duration": 30, "width": 1280, "height": 720 }
```

### `POST /messages/sticker`

```json
{ "to": "...", "client_id": "uuid", "url": "https://...", "pack": null, "sticker_id": null, "mime": "image/webp", "size": 12345 }
```

### `POST /messages/location`

```json
{ "to": "...", "client_id": "uuid", "lat": 23.1136, "lon": -82.3666, "zoom": 15 }
```

### `POST /messages/mention`

```json
{ "to": "...", "client_id": "uuid", "body": "Hola @ana", "mentions": [{ "user_jid": "535...@im.todus.cu", "label": "ana", "offset": 5, "length": 4 }] }
```

### `POST /messages/reaction`

```json
{ "to": "...", "client_id": "uuid", "target_id": "msg-id", "emoji": "👍" }
```

### `POST /messages/marker`

```json
{ "to": "...", "message_id": "msg-id", "marker": "displayed" }
```

### `POST /messages/tdack`

```json
{ "to": "...", "mi": "...", "o": "..." }
```

### `POST /messages/raw`

Solo si `features.raw_messages=true`. Body `{ "to": "...", "xml": "<message ...>" }`. Límite 64 KB. Nunca en UI normal.

Respuesta de envío:

```json
{ "message": { "id": "...", "client_id": "uuid", "state": "sent", "timestamp": "..." } }
```

- Si el upstream no devuelve ID, usar `client_id` como `id` provisional.
- Cualquier error de red deja el mensaje en outbox.

### `GET /offline`

```json
{ "items": [MessageDTO], "total": 2 }
```

### `POST /offline/{message_id}/ack`

```json
{ "ok": true }
```

## 9. Grupos

### `GET /groups?limit=50&offset=0&enrich=true`

`Paginated<GroupDTO>`. `enrich=true` pide info/miembros para cada grupo; limitar a 20 por lote para no saturar.

### `GET /groups/{jid}`

`GroupDTO`.

### `POST /groups/info-by-link`

```json
{ "link": "https://todus.cu/g/..." }
```

Parcial: puede devolver `UPSTREAM_ERROR` con `details.reason="BAD_REQUEST"`. UI muestra no disponible.

### `GET /groups/{jid}/members`

```json
{ "items": [GroupMemberDTO], "total": 10 }
```

### `POST /groups/join`

```json
{ "link": "https://todus.cu/g/..." }
```

### `POST /groups/{jid}/leave`

Sin body. 204.

### `POST /groups`

```json
{ "name": "Amigos", "subject": null, "picture_url": null, "is_public": false, "members": [] }
```

### `POST /groups/members`

```json
{ "jid": "grupo@muclight.im.todus.cu", "members": ["535...@im.todus.cu"] }
```

### `POST /groups/members/expel`

```json
{ "jid": "grupo@...", "members": ["535...@im.todus.cu"] }
```

### `POST /groups/promote`

```json
{ "jid": "grupo@...", "member": "535...@im.todus.cu" }
```

### `POST /groups/demote`

Igual que promote.

### `GET /groups/{jid}/link`

```json
{ "link": "https://todus.cu/g/..." }
```

Puede devolver 403 `forbidden` si no eres admin. UI: “No tienes permiso para ver el enlace”.

### `PUT /groups/{jid}/link`

```json
{ "link": "https://todus.cu/g/..." }
```

### `PUT /groups/{jid}/config`

```json
{ "name": "Nuevo nombre", "subject": "Tema", "picture_url": null, "is_public": false }
```

## 10. Estados

Feature flags: `status_publish`, `status_read`.

### `POST /status`

```json
{ "content": "{\"text\":\"Hola\",\"background\":\"#000\"}" }
```

`content` es JSON serializado; la UI lo construye. Respuesta `{ "ok": true, "status_id": null }`.

### `DELETE /status/{status_id}`

204.

### `GET /status/{uid}`

Si `status_read=false`: 503 `UNAVAILABLE`.
Si está activo: `{ "uid": "...", "status": {...}, "raw": {} }`.

### `GET /status/followers/{uid}` y `GET /status/following/{uid}`

Paginado. Si no está desplegado: 503 `UNAVAILABLE`.

### `GET /status/follow/{uid}`

```json
{ "uid": "...", "state": "following", "follows_count": 3 }
```

### `POST /status/follow/{uid}` y `POST /status/unfollow/{uid}`

204 o error controlado.

## 10.5 Canales

Feature flag `channels=false` por defecto: todos devuelven `503 UNAVAILABLE` con `details.feature="channels"`. Si el gateway los habilita, estos son los contratos.

### `GET /channels?limit=50&offset=0`

`Paginated<ChannelDTO>`:

```ts
interface ChannelDTO {
  id: string;
  name: string;
  description: string | null;
  avatar_url: string | null;
  owner_jid: string | null;
  is_subscribed: boolean;
  subscriber_count: number | null;
  updated_at: string | null;
}
```

### `GET /channels/info?id=...` o `GET /channels/info?link=...`

`ChannelDTO`.

### `POST /channels`

```json
{ "name": "Canal", "description": "Desc", "picture_url": null }
```

### `POST /channels/publish`

```json
{ "channel_id": "...", "content": "Texto", "media_url": null }
```

### `POST /channels/subscribe`

```json
{ "channel_id": "..." }
```

### `POST /channels/leave`

```json
{ "channel_id": "..." }
```

### `GET /channels/{id}/admins`

```json
{ "items": [{ "jid": "...", "role": "owner" }], "total": 1 }
```

### `GET /channels/{id}/subscribers?limit=50&offset=0`

Paginado de `{ jid, name }`.

### `GET /channels/{id}/publications?limit=50&offset=0`

Paginado de publicaciones con `id`, `content`, `media_url`, `created_at`.

## 11. Cercanía

### `GET /near/status`

```json
{ "enabled": true, "visible": false, "updated_at": null }
```

### `POST /near/location`

```json
{ "lat": 23.1136, "lon": -82.3666 }
```

### `POST /near/hide`

Sin body. 204.

### `GET /near/people?timeout=6`

Puede tardar; timeout del BFF 15 s. Respuesta:

```json
{ "items": [{ "jid": "...", "username": "...", "lat": 23.1, "lon": -82.3, "distance_m": 120, "last_seen_at": "..." }], "total": 1, "timed_out": false }
```

Si no hay respuesta en el timeout: 200 con `items: []` y `timed_out: true` para no romper la UI. No usar 504 salvo que el backend decida abortar; documentar la elección.

## 12. Llamadas

### `GET /calls/turn`

```json
{ "available": true, "username": "...", "credential": "...", "urls": ["turn:..."], "ttl": 3600, "raw": {} }
```

Si los campos vienen vacíos: 200 con `available: false` y `reason`. La UI muestra “Llamadas no disponibles”.

### `POST /calls/status`

```json
{ "to": "...", "from_user": "...", "to_user": "...", "status": "ringing", "content": null }
```

204.

## 13. Multimedia

### `POST /media/put-url`

```json
{
  "du": "5355555555",
  "url": "media/2026/12/foto.jpg",
  "size": 12345,
  "room": "5356666666@im.todus.cu",
  "persistent": false,
  "server": null,
  "type": "image/jpeg"
}
```

Respuesta:

```json
{ "put_url": "https://...", "get_url": "https://...", "headers": {}, "expires_at": null }
```

La UI sube con `PUT` directo a `put_url`. Si `headers` viene vacío, no añadir cabeceras.

### `POST /media/get-url`

```json
{ "du": "5355555555", "url": "media/2026/12/foto.jpg" }
```

Respuesta `{ "get_url": "https://..." }`.

## 14. Catálogo

Feature flag `catalog`. En v1 es **solo lectura**; `catalog_write=false`.

### `GET /catalog/version`

`{ "version": "..." }`.

### `GET /catalog/my-shop?limit=50&offset=0`

Paginado de `ProductDTO`:

```ts
interface ProductDTO {
  todus_id: string;
  id: string;
  title: string;
  description: string | null;
  price: number | null;
  currency: string | null;
  image_url: string | null;
  tags: string[];
  owner_jid: string | null;
  raw: Record<string, unknown>;
  updated_at: string;
}
```

### `GET /catalog/shop/{todus_id}?limit=50&offset=0`

### `GET /catalog/product/{todus_id}/{id}`

### `GET /catalog/search/tag?todus_id=...&tag=...&limit=50&offset=0`

### `GET /catalog/tags/{todus_id}`

### `GET /catalog/request/{id}`

### `GET /catalog/share/product/{id}`

### `GET /catalog/share/catalog/{id}`

Las escrituras (`PUT/PATCH/DELETE`) existen pero devuelven 503 `UNAVAILABLE` si `catalog_write=false`.

### `PUT /catalog/product`

Body: JSON de `AddProductRequest` (campos no reconstruidos; el BFF lo reenvía). Requiere `catalog_write=true`; si no, 503 `UNAVAILABLE`.

### `PATCH /catalog/product/{id}`

Body: JSON de `UpdateProductRequest` (campos no reconstruidos; el BFF lo reenvía). Requiere `catalog_write=true`; si no, 503 `UNAVAILABLE`.

### `DELETE /catalog/product/{id}`

Sin body. 204. Requiere `catalog_write=true`; si no, 503 `UNAVAILABLE`.

## 15. Tarjetas certificadas

### `GET /certified/{uid}`

```json
{
  "uid": "unehabana",
  "name": "UNE Habana",
  "description": "...",
  "logo_url": null,
  "verified": true,
  "subscribed": false,
  "raw": {}
}
```

### `GET /certified/{uid}/raw`

Respuesta cruda del gateway.

### `GET /certified/{uid}/error`

Usa `getInfoOrError`; puede devolver 404/502. Documentar.

### `POST /certified/{uid}/subscribe`

204.

### `DELETE /certified/{uid}/subscribe`

204.

## 16. Perfil, dispositivos, reporte, versión, stickers

### `POST /profile`

```json
{ "name": "Nombre", "description": "Desc", "picture_url": null }
```

Parcial; si el protobuf no está reconstruido, 503 `UNAVAILABLE` o 502 controlado.

### `GET /devices`

Feature flag `linked_devices`. Si está apagado: 503. Si el host S3 falla: 502 `UPSTREAM_ERROR`.

### `POST /devices/logout`

```json
{ "device_id": "..." }
```

### `GET /devices/link?url=...`

Parcial.

### `POST /report`

```json
{ "message_id": "...", "reason": "spam", "description": null }
```

### `GET /version`

```json
{ "raw": {}, "download_url": null, "min_required_version_code": null, "package_name": null }
```

### `GET /releases/latest`

### `GET /releases/todus/latest`

### `GET /releases/beta/latest`

### `GET /releases/download?url=...`

El BFF **no descarga** la URL: valida que el host esté en la allowlist de releases/APKLIS y devuelve la URL o un redirect 302. No aceptar `file:`, `http://` ni hosts arbitrarios.

### `GET /stickers/packs?limit=50&offset=0`

### `GET /stickers/packs/{name}`

Feature flag `sticker_packs=false` por defecto.

## 17. Consola de desarrollador

Solo `features.dev_console=true` y `VITE_ENABLE_DEV=true`.

### `GET /dev/catalog`

Devuelve catálogo HTTP/IQ y disponibilidad.

### `POST /dev/iq`

```json
{
  "key": "roster/RosterGetListPaginatedIQ",
  "namespace": null,
  "element": null,
  "iq_type": "get",
  "to": null,
  "fields": [{ "name": "limit", "value": 50 }],
  "children_xml": null,
  "timeout": 10
}
```

Respuesta: IQ normalizado + `raw_xml`.

### `POST /dev/raw`

```json
{ "xml": "<presence><show>chat</show></presence>" }
```

### `POST /dev/http/{service}/{method}`

Body JSON; proxy al gateway HTTP. Respuesta `{ status_code, headers, body_base64, json }`.

### `GET /dev/metrics`

```json
{ "requests": 10, "errors": 0, "sessions": 1, "events": 42, "uptime_seconds": 100 }
```

### `GET /dev/logs?limit=200`

Logs en memoria; sin secretos.

## 18. Códigos de estado por operación

- 200/204: éxito.
- 400: validación de forma.
- 401: cookie/login.
- 403: CSRF/origen.
- 404: recurso.
- 409: conflicto/resync.
- 413/415: payload/tipo.
- 422: validación semántica.
- 429: rate limit.
- 502: upstream.
- 503: módulo no disponible/sesión.
- 504: timeout de upstream.

La UI debe manejar todos; no mostrar HTML de error de Render.

## 19. Idempotencia

- Todos los envíos llevan `client_id`.
- El BFF guarda resultados por `client_id` 10 minutos.
- Repetir el mismo `client_id` devuelve el mismo resultado sin reenviar.
- La UI conserva el `client_id` en outbox.

## 20. Ejemplos de error

```json
{
  "error": {
    "code": "UNAVAILABLE",
    "message": "Los canales de ToDus no están desplegados.",
    "details": { "feature": "channels" },
    "request_id": "01J..."
  }
}
```

```json
{
  "error": {
    "code": "RESYNC_REQUIRED",
    "message": "El cursor de eventos es demasiado antiguo; se requiere resincronización.",
    "details": { "oldest_seq": 500, "requested_seq": 10 },
    "request_id": "01J..."
  }
}
```
