# 03 — Arquitectura del sistema

## 1. Contexto

```text
+----------------------+        HTTPS/JSON + SSE        +-----------------------------+
|  Navegador           |  ---------------------------->  |  Render Web Service         |
|  React SPA (estática)|  <----------------------------  |  FastAPI + BFF + gateway    |
|  IndexedDB + Cache   |        cookie HttpOnly          |  sesiones XMPP en memoria   |
+----------+-----------+                                 +--------------+--------------+
           |                                                            |
           | HTTPS directo a S3 (PUT/GET prefirmados)                    | XMPP TLS 5222
           v                                                            v
+----------------------+                                 +-----------------------------+
|  S3 de ToDus         |                                 |  Infraestructura ToDus      |
|  (multimedia)        |                                 |  auth / im / muc / status   |
+----------------------+                                 +-----------------------------+
```

El navegador **nunca** abre XMPP ni conoce el token ToDus. El backend es el único que habla con ToDus. El frontend es estático y se sirve desde Render Static Site; el backend es un Web Service de Render.

## 2. Principios

1. **Backend sin estado persistente.** No hay Postgres, Redis ni disco. Las sesiones XMPP viven en memoria y se recrean.
2. **Local-first.** IndexedDB es la fuente de verdad de la UI para contactos, chats y mensajes. El servidor solo entrega eventos y acepta comandos.
3. **Seguridad por defecto.** Cookie `HttpOnly`, CSRF, CORS estricto, token fuera del navegador, secretos en Render.
4. **Degradación explícita.** Toda función no disponible se muestra como tal; no se simula.
5. **Una sola instancia.** Un worker de uvicorn, un proceso, memoria acotada.
6. **Reutilización.** El BFF es una fachada sobre `investigacion/todus_gateway`; no reimplementa XMPP ni protobuf.
7. **Rendimiento móvil.** Bundle pequeño, rutas lazy, listas virtualizadas, medios directos a S3.
8. **Evolución a Postgres.** Los repositorios locales están aislados para poder sustituirlos por una API de sincronización en el futuro.

## 3. Componentes

### 3.1 Frontend (React SPA)

Responsabilidades:

- Renderizar UI y estados.
- Autenticación web (formulario; no maneja token).
- Cliente HTTP con cookies y CSRF.
- SSE y sincronización puntual de respaldo (sin polling continuo).
- IndexedDB: contactos, conversaciones, mensajes, adjuntos, outbox, ajustes.
- Subida directa a S3.
- Service worker y caché de assets.
- Notificaciones locales y de navegador.
- Multi-pestaña con BroadcastChannel y Web Locks.
- Telemetría local de errores (sin secretos).

No hace:

- XMPP.
- Lógica ToDus.
- Firma de cookies.
- Almacenamiento del token.
- Subida de medios a través del backend.

### 3.2 Backend BFF (FastAPI)

Responsabilidades:

- Validar contraseña de acceso.
- Firmar y verificar cookie de sesión.
- Obtener/renovar token ToDus.
- Crear, mantener y cerrar sesiones XMPP.
- Exponer una API REST limpia `/api/v1`.
- Inyectar credenciales en las llamadas al gateway.
- Traducir errores a códigos estables.
- Mantener un event log en memoria y SSE.
- Rate limiting y CSRF.
- Feature flags.
- Servir OpenAPI del BFF.
- No persistir mensajes ni contactos en servidor.

### 3.3 Gateway existente

`investigacion/todus_gateway` sigue siendo el motor:

- HTTP/protobuf de ToDus.
- Catálogo de IQs.
- Sesiones XMPP.
- Envío de mensajes y extensiones.
- Grupos, roster, privacidad, S3, cercanía, etc.

El BFF importa sus funciones o routers. Si se llama por HTTP interno, se evita; preferir importación directa para no duplicar red ni latencia.

### 3.4 ToDus

Servicios reales:

- `auth.todus.cu` — token, check, registro.
- `chat.todus.cu` — HTTP de chat, catálogo, certificados, usuarios, reportes.
- `im.todus.cu` — XMPP.
- `muclight.im.todus.cu` — grupos.
- `status@status.im.todus.cu` — marcadores de estado.
- S3 de ToDus — multimedia.
- APKLIS — releases.

## 4. Topología de despliegue

```text
Render Static Site (frontend)          Render Web Service (backend)
https://td-web.onrender.com    --->    https://td-web-api.onrender.com/api/v1
        |                                        |
        |  cookie HttpOnly Secure SameSite=None  |
        +----------------------------------------+
                                                 |
                                        XMPP / HTTPS ToDus
```

- El frontend se sirve desde CDN de Render; no pasa por el backend.
- El backend se despierta con la primera llamada; puede tardar.
- La cookie se comparte entre sitios; `SameSite=None; Secure` y CORS con credenciales.
- Si se usa un dominio propio para ambos, se puede cambiar a `SameSite=Lax`; no es requisito de v1.

## 5. Flujo de login

```text
Usuario                Frontend                    BFF                         ToDus
  |  telefono+clave       |                          |                            |
  |---------------------->|  POST /auth/login        |                            |
  |                       |------------------------->|  valida clave (env)        |
  |                       |                          |  normaliza telefono        |
  |                       |                          |  POST /auth/token -------->|
  |                       |                          |  <--------------- JWT      |
  |                       |                          |  crea sesion XMPP -------->|
  |                       |                          |  <--------------- OK       |
  |                       |                          |  cookie firmada            |
  |                       |<-------------------------|  {account, csrf, flags}    |
  |                       |  guarda telefono hint    |                            |
  |                       |  IndexedDB, no token     |                            |
```

Detalles:

- La contraseña se compara con `secrets.compare_digest`.
- `TODUS_WEB_PASSWORD` debe existir; si falta, el backend falla al arrancar.
- La cookie contiene `sub` (username), `csrf`, `pwv` (huella corta de la clave) y `exp`.
- La cookie se firma con `TODUS_WEB_SECRET`; no se cifra (no lleva token).
- Si la cookie es válida pero la sesión XMPP no existe (reinicio), el BFF reautentica con el teléfono y recrea la sesión.
- Si el token expira, el BFF lo renueva una vez y reintenta la operación.

## 6. Flujo de envío de mensaje

```text
UI optimista -> IndexedDB (outbox) -> POST /api/v1/messages/text
   -> BFF valida cookie/CSRF -> gateway -> XMPP -> ToDus
   -> respuesta -> BFF normaliza -> UI actualiza estado
```

- La UI crea un `client_id` UUID y un mensaje optimista.
- El BFF recibe `client_id`; mantiene una caché de idempotencia de 10 minutos.
- Si la red falla, el outbox reintenta con el mismo `client_id`.
- El mensaje servidor se deduplica por `stanza_id`/`id` al llegar por SSE.
- El estado pasa de `pending` a `sent`; `delivered`/`read` llegan por eventos.

## 7. Flujo de recepción y SSE

```text
XMPP -> sesión gateway -> cola de inbox/eventos
   -> EventPump del BFF (una tarea por cuenta)
   -> event log en memoria (deque, seq)
   -> SSE a pestañas conectadas
   -> IndexedDB (transacción) -> UI
```

- El `EventPump` es el único consumidor de la cola de la sesión.
- Cada evento recibe un `seq` monotónico.
- La UI guarda `lastEventSeq` en IndexedDB.
- Al reconectar, `EventSource` envía `Last-Event-ID`; el BFF reproduce el ring buffer.
- Si el cursor es más antiguo que el buffer, el BFF responde `resync` y la UI refresca contactos/grupos; los mensajes perdidos se marcan como no recuperables.
- Sin SSE, la UI puede hacer una sincronización puntual a `/sync?since=seq`; no hay polling continuo.

## 8. Flujo de multimedia

```text
UI -> POST /api/v1/media/put-url -> BFF -> gateway -> S3 URL prefirmada
UI -> PUT directo a S3 (XHR con progreso)
UI -> POST /api/v1/messages/image {url, thumb, size, ...}
```

- El backend no transporta bytes de medios.
- Las URL de S3 se guardan en IndexedDB y se cachean en Cache Storage.
- Si la subida falla, el outbox conserva el archivo en Cache Storage y reintenta.
- La UI valida tipo/tamaño antes de subir.

## 9. Sesiones XMPP y memoria

`AccountRuntime` por cuenta:

```text
username
token
session (XmppSession)
session_id
event_log (deque máx. 1000)
subscribers (conjunto de colas SSE)
last_used
pump_task
lock
```

- Una sola cuenta activa por navegador en v1; el backend soporta varias cuentas si se añade UI.
- `last_used` se actualiza con cada request/SSE.
- Un reaper cierra sesiones inactivas a los 15 minutos.
- Al cerrar una sesión, el event log se descarta.
- Memoria objetivo: < 80 MB con una sesión y 1000 eventos; nunca guardar adjuntos en memoria.

## 10. Multi-pestaña

- `BroadcastChannel("td-events")` para:
  - logout,
  - cambio de tema,
  - nuevos eventos ya persistidos,
  - apertura de chat.
- `navigator.locks.request("td-sse-leader")` para que solo una pestaña mantenga SSE.
- La pestaña líder escribe en IndexedDB; las demás leen y reciben notificaciones.
- Si la líder se cierra, otra toma el lock y abre SSE con el último `seq`.

## 11. Cold start y caídas

- Render suspende el Web Service por inactividad.
- La shell estática carga siempre; si `/health` tarda, mostrar “Despertando servidor…”.
- Reintentos: 1 s, 2 s, 4 s, 8 s, 15 s; máximo 60 s; botón “Reintentar”.
- Si el backend se reinicia, la cookie sigue siendo válida (si el secreto no cambió). La UI llama a `/auth/me`; el BFF recrea token y sesión.
- Si el secreto cambió, la cookie es inválida: volver al login.
- No usar pings artificiales para mantener Render despierto. Es un uso personal y no debe evadir la suspensión.

## 12. Límites y fallos esperados

| Fallo | Detección | Respuesta UI |
|---|---|---|
| Backend dormido | timeout / 502 / 503 | pantalla “Despertando…” + reintento |
| Cookie expirada | 401 | volver a login, conservar teléfono |
| Token ToDus inválido | 401 upstream | BFF renueva una vez; si falla, login |
| XMPP caído | session.error | banner “Reconectando”, backoff |
| SSE cortado | onerror | reconectar con Last-Event-ID; sync puntual de respaldo |
| Evento perdido | gap de seq | `resync` + refresco de contactos/grupos |
| Módulo no desplegado | 503 `UNAVAILABLE` | tarjeta “No disponible” |
| S3 caído | error de subida | reintento y mensaje fallido |
| Rate limit | 429 | toast con espera y reintento |
| Grupo sin permiso | 403 `forbidden` | mensaje “No eres administrador” |
| Bloqueo rechazado | error de IQ | mensaje controlado, no crash |

## 13. Evolución a Postgres

No se implementa en v1, pero se deja preparado:

- Repositorios de frontend con interfaz (`ContactRepository`, `MessageRepository`, etc.).
- Un adaptador futuro puede sincronizar IndexedDB con `/api/v1/sync` y Postgres.
- No se acopla la UI a IndexedDB directamente; usa hooks/repositorios.
- El backend actual no conoce datos de usuario; si se añade Postgres, será un módulo opcional `persistence/`.
- Cualquier migración requiere ADR nuevo.

## 14. Fronteras de responsabilidad

| Capa | Sí | No |
|---|---|---|
| Frontend | UI, IndexedDB, SSE cliente, S3 upload, estado | XMPP, token, firma, lógica ToDus |
| BFF | Auth web, cookie, sesión, SSE, DTOs, rate limit | UI, almacenamiento de mensajes, media proxy |
| Gateway | Lógica ToDus, XML, protobuf, sesiones | Auth web, cookies, UI |
| ToDus | Servicios reales | Nada del proyecto |

## 15. Diagrama de módulos del backend

```text
todus_gateway/
  main.py                  # monta /api/v1 (web)
  config.py                # settings web + gateway
  web/
    __init__.py
    auth.py                # password, cookie, CSRF, rate limit
    session_manager.py     # AccountRuntime, reautenticación, reaper
    event_bus.py           # EventPump, ring buffer, SSE
    dependencies.py        # get_account, get_runtime
    router_auth.py
    router_account.py
    router_contacts.py
    router_messages.py
    router_groups.py
    router_status.py
    router_near.py
    router_calls.py
    router_media.py
    router_catalog.py
    router_certified.py
    router_privacy.py
    router_blocks.py
    router_devices.py
    router_report.py
    router_version.py
    router_dev.py
    dto.py                 # modelos Pydantic del BFF
    errors.py              # códigos y handler
    features.py            # feature flags
```

## 16. Diagrama de módulos del frontend

```text
frontend/src/
  app/            # providers, router, App
  pages/          # una carpeta por pantalla
  features/       # auth, chat, contacts, groups, media, near, catalog, dev
  components/ui/  # Button, Input, Dialog, Toast, ...
  components/layout/
  components/chat/
  lib/api/        # fetch, endpoints, tipos generados, errores
  lib/db/         # schema, migraciones, repositorios
  lib/realtime/   # SSE, sync, leader election
  lib/media/      # subida S3, cache, compresión
  lib/i18n/
  stores/         # Zustand: auth, ui, composer, notifications
  hooks/
  styles/
  locales/
  sw/             # service worker config
  tests/
```

## 17. Decisiones clave

- Frontend estático separado del backend.
- Cookie firmada en lugar de token en JS.
- SSE con ring buffer en lugar de WebSocket.
- IndexedDB en lugar de Postgres.
- Un solo worker.
- Sin media proxy.
- Feature flags para lo no disponible.
- Reutilización del gateway existente.

Los detalles y alternativas están en `19-adr.md`.
