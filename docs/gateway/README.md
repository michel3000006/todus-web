# ToDus Gateway API

Gateway **FastAPI** sobre la API de ToDus reconstruida por ingeniería inversa
desde la APK `cu.todus.android` (2.1.2 / 30102). Expone con documentación
tipada:

- **33 operaciones HTTP/protobuf** (`auth`, `client`, `catalogue`, `certified`,
  `linkedDevice`, `report`, `stickers`, `user`) en **32 endpoints**: `token` y
  `tokenNotLive` comparten ruta y protobuf.
- **78 IQs XMPP propios** (roster, privacidad, bloqueos, grupos Muclight,
  estados, cercanía, llamadas, S3, canales, offline, versión).
- **Mensajería XMPP**: texto, imagen, fichero, audio, voz, vídeo, sticker,
  ubicación, menciones, reacciones, marcadores de lectura y `tdack`.

La documentación interactiva queda en **`/docs`** (Swagger UI) y **`/redoc`**;
el esquema OpenAPI en **`/openapi.json`**.

## Requisitos

- Python 3.12+
- Dependencias de `requirements.txt`:

```powershell
python -m pip install -r requirements.txt
```

## Arranque

Desde el directorio `investigacion` (el padre del paquete `todus_gateway`):

```powershell
uvicorn todus_gateway.main:app --reload --port 8000
```

o:

```powershell
python -m todus_gateway
```

Comprueba que arranca y que el esquema se genera:

```powershell
Invoke-RestMethod http://127.0.0.1:8000/health
(Invoke-RestMethod http://127.0.0.1:8000/openapi.json).paths.PSObject.Properties.Name.Count
```

## Variables de entorno

Todas usan el prefijo `TODUS_`.

| Variable | Defecto | Descripción |
|---|---|---|
| `TODUS_ENV` | `PROD` | Entorno de las URLs REST (`PROD`, `TEST`…). |
| `TODUS_DOMAIN` | `im.todus.cu` | Dominio XMPP. |
| `TODUS_MUC_SERVICE` | `muclight.im.todus.cu` | Host de grupos Muclight. |
| `TODUS_CHANNEL_SERVICE` | `ch.im.todus.cu` | Host de canales (no desplegado). |
| `TODUS_STATUS_RECEPTOR` | `status@status.im.todus.cu` | Receptor de marcadores de estado. |
| `TODUS_HTTP_TIMEOUT` | `30` | Timeout del plano HTTP (s). |
| `TODUS_XMPP_TIMEOUT` | `30` | Timeout de conexión/lectura XMPP (s). |
| `TODUS_IQ_TIMEOUT` | `10` | Timeout de espera de un IQ (s). |
| `TODUS_CONNECT_RETRIES` | `3` | Reintentos de conexión XMPP. |
| `TODUS_CONNECT_BACKOFF` | `5` | Espera entre reintentos (s). |
| `TODUS_MAX_SESSIONS` | `32` | Sesiones XMPP simultáneas. |
| `TODUS_SESSION_IDLE_TTL` | `3600` | TTL de inactividad de una sesión (s). |
| `TODUS_INBOX_MAXLEN` | `500` | Buffer de mensajes por sesión. |
| `TODUS_ALLOW_WRITE` | `true` | Habilita las escrituras **HTTP**. |
| `TODUS_RESOURCE` | `todus` | Recurso XMPP por defecto. |
| `TODUS_CORS_ORIGINS` | `*` | Orígenes CORS separados por comas. |
| `TODUS_HOST` / `TODUS_PORT` | `127.0.0.1` / `8000` | Solo para `python -m todus_gateway`. |
| `TODUS_RELOAD` | vacío | `1/true/yes/on` activa autoreload. |

> `TODUS_ALLOW_WRITE` afecta a las rutas HTTP de escritura y al proxy
> `/http/{service}/{method}`. Las operaciones XMPP se autorizan con la sesión
> creada, no con este flag.

## Autenticación

ToDus **no valida la contraseña** en `POST /auth/token`; devuelve un JWT que se
usa como contraseña SASL PLAIN. El gateway lo envía en crudo en
`Authorization` (sin `Bearer`; se acepta `Bearer` por comodidad).

```powershell
$token = (Invoke-RestMethod -Method Post `
  -Uri http://127.0.0.1:8000/auth/token `
  -ContentType 'application/json' `
  -Body '{"username":"5358732970","password":""}').token

Invoke-RestMethod http://127.0.0.1:8000/certified/unehabana `
  -Headers @{ Authorization = $token }
```

El `username` es el teléfono con prefijo país: `53` + 8 dígitos
(`58732970` → `5358732970`).

## Dos planos

### 1. HTTP (sin estado)

Cada petición lleva el token. Las rutas tipadas cubren las operaciones
conocidas y `/http/{service}/{method}` permite invocar cualquiera de los 32
endpoints del catálogo (33 operaciones; `tokenNotLive` comparte ruta y se invoca
como `token`). También cubre las GET; el verbo real lo decide el catálogo.

Catálogo completo:

```powershell
Invoke-RestMethod http://127.0.0.1:8000/catalog/http
```

### 2. XMPP (con estado)

El gateway mantiene sesiones XMPP vivas en memoria. Crea una sesión con
`POST /xmpp/sessions`; el gateway hace el login REST (si no le pasas `token`),
abre el stream, autentica y enlaza el recurso. Un hilo lector demultiplexa IQs,
mensajes y presencias.

```powershell
$session = Invoke-RestMethod -Method Post `
  -Uri http://127.0.0.1:8000/xmpp/sessions `
  -ContentType 'application/json' `
  -Body '{"username":"5358732970","token":"<JWT>"}'

$sid = $session.session_id
```

Enviar un texto:

```powershell
Invoke-RestMethod -Method Post `
  -Uri "http://127.0.0.1:8000/xmpp/sessions/$sid/messages/text" `
  -ContentType 'application/json' `
  -Body '{"to":"5358548838@im.todus.cu","text":"hola"}'
```

Leer la bandeja (cursor incremental):

```powershell
Invoke-RestMethod "http://127.0.0.1:8000/xmpp/sessions/$sid/inbox?after=0"
```

Cerrar la sesión:

```powershell
Invoke-RestMethod -Method Delete `
  -Uri "http://127.0.0.1:8000/xmpp/sessions/$sid"
```

> Si abres varias sesiones con el mismo recurso (`todus`), el servidor puede
> expulsar a la anterior. Usa recursos distintos o una sola sesión.

## IQs

Cada IQ del catálogo tiene su namespace y getters documentados:

```powershell
Invoke-RestMethod http://127.0.0.1:8000/catalog/iq
Invoke-RestMethod http://127.0.0.1:8000/catalog/iq/RosterGetListPaginatedIQ
```

Envío genérico (sirve para los 78):

```powershell
Invoke-RestMethod -Method Post `
  -Uri "http://127.0.0.1:8000/xmpp/sessions/$sid/iq" `
  -ContentType 'application/json' `
  -Body '{
    "key": "roster/RosterGetListPaginatedIQ",
    "fields": [
      {"name": "limit", "value": 50},
      {"name": "offset", "value": 0}
    ]
  }'
```

También puedes mandar un namespace libre, XML interno crudo, `iq_type` y `to`:

```json
{
  "namespace": "x11",
  "element": "query",
  "to": "19d3b7be-...@muclight.im.todus.cu",
  "iq_type": "get"
}
```

### Atajos de dominio

| Prefijo | Operaciones |
|---|---|
| `GET/PUT/DELETE /xmpp/sessions/{sid}/roster` | hash, lista, versión, update, delete, toDusId, users-info |
| `GET/PUT /xmpp/sessions/{sid}/privacy` | privacidad de perfil y de grupos |
| `GET/POST/DELETE /xmpp/sessions/{sid}/blocks` | lista, bloquear, desbloquear |
| `GET/POST/PUT /xmpp/sessions/{sid}/groups` | lista (con `enrich`), info, miembros, join, leave, crear, añadir/expulsar, promote/demote, link, config |
| `GET/POST/DELETE /xmpp/sessions/{sid}/status` | publicar, borrar, ver, seguidores, seguidos, follow/unfollow |
| `GET/POST /xmpp/sessions/{sid}/near` | estado, publicar ubicación, ocultar, personas |
| `GET /xmpp/sessions/{sid}/last` | última conexión |
| `GET/POST /xmpp/sessions/{sid}/offline` | mensajes offline y confirmación |
| `GET/POST /xmpp/sessions/{sid}/calls` | credenciales TURN y estado de llamada |
| `POST /xmpp/sessions/{sid}/s3` | URL prefirmada de subida/descarga |
| `GET/POST /xmpp/sessions/{sid}/channels` | canales (servicio no desplegado) |
| `GET /xmpp/sessions/{sid}/version` | actualización del cliente |

Los grupos Muclight se consultan así:

```powershell
# Lista de JIDs + info/miembros de cada grupo
Invoke-RestMethod "http://127.0.0.1:8000/xmpp/sessions/$sid/groups?enrich=true"

# Info de un grupo (acepta UUID o JID completo)
Invoke-RestMethod "http://127.0.0.1:8000/xmpp/sessions/$sid/groups/info?group_id=19d3b7be-..."

# Miembros
Invoke-RestMethod "http://127.0.0.1:8000/xmpp/sessions/$sid/groups/19d3b7be-...%40muclight.im.todus.cu/members"
```

La info de grupo (`td:g:info_by_id`) llega como un atributo `info` en base64
con el JSON de configuración; el gateway lo decodifica y rellena `name`,
`subject`, `picture`, `admin`, `config`, etc.

## Mensajería

Rutas bajo `/xmpp/sessions/{sid}/messages`:

| Ruta | Extensión |
|---|---|
| `text` | `<body>` + troceo `msg:fragment:n` a 8192 bytes UTF-8 |
| `image` | `image:n` (`i`, `mi`, `url`, `n`, `s`, `h`, `w`, `he`, `tnail`) |
| `file` | `file:n` |
| `audio` | `audio:n` (`d`) |
| `voice` | `voice:n` (`d`, `ws`) |
| `video` | `video:n` |
| `sticker` | `sticker:n` (`f`, `j`) |
| `location` | `location:n` (`lat`, `lon`, `z`, `t`) |
| `mention` | `mention:n` (`o`, `l`, `ui`) |
| `reaction` | `reaction:n` (`mi`, `rc`, `ca`) |
| `chat-marker` | XEP-0333 (`received`, `displayed`, `deleted`) |
| `marker` | `<status mi room marker/>` a `status@status.im.todus.cu` |
| `tdack` | `<tdack mi o/>` |

Las URLs de imagen/fichero/audio/vídeo/sticker deben haberse subido antes al
S3 (usa `/s3/put-url`).

## Estructura

```
todus_gateway/
├── main.py            # app FastAPI, CORS, handlers, lifespan
├── config.py          # Settings (TODUS_*), metadatos OpenAPI
├── errors.py          # errores uniformes (400/401/403/404/410/502/503)
├── models.py          # modelos HTTP/comunes
├── xmpp_models.py     # modelos XMPP
├── http_ops.py        # catálogo y cliente de las 33 operaciones (32 endpoints)
├── iq_catalog.py      # 78 IQs: namespace, campos, getters, builder
├── sessions.py        # XmppSession + SessionManager
├── deps.py            # token, write gate, sesión
├── __main__.py        # python -m todus_gateway
└── routers/
    ├── health.py      # /, /health, /config, /catalog/*
    ├── http_rest.py   # auth, certified, catalogue, client, devices, ...
    ├── xmpp_sessions.py
    ├── xmpp_messages.py
    └── xmpp_iq.py     # IQ genérico + roster/privacy/blocks/groups/...
```

## Límites conocidos

- **Canales** (`todus:ch:*`): `ch.im.todus.cu` no resuelve por DNS. Los
  endpoints responden `503 UNAVAILABLE`; usa `/iq` para forzar el envío.
- **Tarjetas certificadas**: se sirven desde `chat.todus.cu` (verificado en
  vivo: `card/info/unehabana` → 200 con JWT). `client.todus.cu` es un bucket
  S3 y responde `InvalidRequest`; el gateway ya usa el host correcto.
- **Dispositivos vinculados, stickers y releases ToDus**: sus hosts son
  buckets S3 (`client.todus.cu`, `stickers.todus.cu`). `list`,
  `v1/stickers/*` y `todus/release/*` devuelven 400/403/404; el gateway
  reenvía la petición y expone el `status_code` upstream. `lastRelease`
  (APKLIS) sí responde 200.
- **Bloqueos** (`todus:block:set|unset:2`): en una cuenta sin contactos el
  servidor responde `ERR_BLOCK_BAD_REQUEST`; probablemente exige que el usuario
  esté en el roster. El formato de `roster:update`/`roster:delete` no se
  reconstruyó, así que no se pudo preparar un contacto para verificarlo.
- **Estados** (`td:status:get|followers|following`): el módulo no está
  desplegado (`No module is handling this query`). Los GET responden `503`;
  `/iq` sigue disponible para forzar el envío y ver el error del servidor.
- **`roster/version`** (`todus:users:getrosterversion`): el servidor devuelve
  un IQ de error con o sin `<user>`. `roster/hash` y `roster` sí funcionan.
- **`version` y `calls/turn`**: responden `result` pero los campos esperados
  llegan vacíos; el endpoint devuelve `raw` para inspeccionar el XML real.
- **`todus:users:getinfo` y `todus:users:gettodusid`**: el formato de petición
  no se reconstruyó; el servidor responde `ERR_USER_BAD_REQUEST`. Los
  endpoints devuelven el árbol de error para inspeccionarlo.
- **Offline**: `t:offline` puede comportarse como long-poll; sin mensajes no
  responde hasta agotar el timeout (502 `IQ_ERROR`).
- **Rate limiting**: `chat.todus.cu` puede resetear conexiones; el plano HTTP
  no reintenta automáticamente todavía.
- **Alta de cuentas**: requiere OTP por SMS; `reserve` no crea la cuenta.
- **Protobufs no reconstruidos** (`LinkInfoRequest`, `LinkedDeviceLogoutRequest`,
  `ReportMessageRequest`, `AddProductRequest`, `UpdateProductRequest`): esos
  endpoints envían JSON y devuelven la respuesta cruda. Para bytes exactos usa
  `body_base64` en `/http/{service}/{method}`.

## Aviso

Esta API habla con la infraestructura **real** de ToDus. Úsala solo con cuentas
y sistemas para los que tengas autorización expresa.
