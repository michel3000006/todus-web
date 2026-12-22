# 21 — Plan de ejecución paso a paso

Este plan lo ejecuta la IA implementadora. Cada paso debe terminar con pruebas y un commit pequeño. Si algo no coincide con la spec: detenerse y preguntar.

## 0. Preparación

### 0.1 Leer y congelar

- Leer `00` a `20` en orden.
- No escribir código hasta entender `17-limitaciones-api.md`.
- Confirmar que no hay secretos en el repo.
- Crear rama `feat/todus-web`.

**Hecho:** notas de dudas resueltas; ninguna decisión pendiente.

### 0.2 Estructura

- Crear `investigacion/todus_web/frontend/`.
- Copiar `reference/package.json` a `frontend/package.json`.
- Ejecutar `npm install` y commitear `package-lock.json`.
- Crear `tsconfig.json`, `vite.config.ts`, `eslint.config.js`, `.prettierrc`, `index.html`.
- Crear `.gitignore` con `node_modules`, `dist`, `coverage`, `.env*`, `playwright-report`, `test-results`.
- Crear `public/` con `_headers`, `_redirects`, `manifest.webmanifest`, `icons/`.

**Hecho:** `npm run typecheck` pasa con un `main.tsx` mínimo.

### 0.3 Tailwind y tokens

- Configurar `@tailwindcss/vite`.
- `src/styles/globals.css` con `@import "tailwindcss";` y variables de `10-ui-ux-diseno.md`.
- Configurar tema claro/oscuro por clase en `<html>`.
- Crear `src/lib/env.ts` con zod para `VITE_API_BASE_URL`, `VITE_APP_NAME`, `VITE_ENABLE_DEV`.

**Hecho:** la página mínima responde al tema y no tiene colores hardcodeados.

### 0.4 Shell, router y providers

- `src/main.tsx`, `src/app/App.tsx`, `router.tsx`, `providers.tsx`.
- QueryClient, ErrorBoundary, AuthGuard.
- Rutas vacías de `10-ui-ux-diseno.md`.
- Layout responsive con rail, lista y contenido.
- Página 404.

**Hecho:** navegación entre rutas vacías; refresh no rompe.

### 0.5 Cliente API

- `src/lib/api/client.ts` con `fetch`, `credentials: 'include'`, CSRF.
- `errors.ts` con `ApiError` y mapa de códigos.
- `logger.ts` sin secretos.
- `src/stores/session.ts` y `ui.ts`.

**Hecho:** tests del cliente con MSW: 200, 204, 401, 403, 429, 500.

## 1. Fase 0 — Backend y login

### 1.1 Settings

- En `todus_gateway/config.py` añadir:
  - `web_password`, `web_secret`, `web_allowed_origins`,
  - `web_cookie_secure`, `web_cookie_samesite`,
  - `web_session_days`, `web_idle_minutes`, `web_max_events`,
  - `web_rate_limit_login`, `web_features`.
- Validar al arrancar: sin password/secret -> error.
- Añadir `itsdangerous==2.2.0` a `requirements.txt`.

**Hecho:** tests de settings; el backend no arranca sin secretos.

### 1.2 Cookies y CSRF

- `web/cookies.py`: firmar/verificar `__Host-td_session`.
- `web/auth.py`: comparar contraseña, `pwv`, generar CSRF.
- `web/rate_limit.py`: ventana deslizante en memoria.
- Tests de firma, expiración, manipulación, `pwv`, rate limit.

**Hecho:** tests verdes; no se loggea la contraseña.

### 1.3 Sesión XMPP

- `web/session_manager.py` con `AccountRuntime`.
- `ensure_session(username)`:
  - token,
  - `create_session`,
  - presencia,
  - lock,
  - reaper.
- `close_session`.
- Tests con gateway mockeado; sin red.

**Hecho:** una sesión por cuenta; cierre limpio.

### 1.4 Rutas de auth

- `web/router_auth.py`: login, me, logout.
- `web/dependencies.py`: `get_account`.
- Montar en `main.py` con prefijo `/api/v1`.
- CORS exacto.
- `web/errors.py` con envelope.
- `web/features.py`.

**Hecho:** login real local; cookie; CSRF; logout; health.

### 1.5 Frontend login

- `pages/login/`.
- Formulario zod, teléfono, contraseña, recordarme.
- `authApi.login`, `me`, `logout`.
- Guardar `account/csrf/features` en Zustand.
- Redirigir a `/chats`.
- Mensajes de error.

**Hecho:** login local end-to-end; refresh mantiene sesión; logout vuelve a login.

### 1.6 IndexedDB base

- `src/lib/db/schema.ts`, `open.ts`, `migrations.ts`, `events.ts`.
- Tiendas de `05-modelo-datos.md`.
- `repositories/app-meta.ts`, `settings.ts`.
- Tests con `fake-indexeddb`.

**Hecho:** abre en versión 1; migración probada; datos persisten.

### 1.7 PWA mínima

- `vite-plugin-pwa` con manifest e iconos.
- Service worker:
  - precache shell,
  - `NetworkOnly` para `/api`,
  - navegación `NetworkFirst`.
- Registro y aviso de actualización.

**Hecho:** instalable; offline shell; API no cacheada.

### 1.8 Despliegue Fase 0

- Copiar `render.yaml` a la raíz.
- Configurar variables.
- Deploy static + web.
- Probar login, cookie, health, refresh profundo.

**Puerta:** login real, cookie segura, sin token en navegador, Render OK.

## 2. Fase 1 — Contactos, chats, SSE, multimedia, grupos

### 2.1 Generar tipos

- `npm run generate:api` contra backend local.
- Revisar `schema.d.ts`.
- No escribir DTOs a mano.

**Hecho:** tipos compilan; OpenAPI estable.

### 2.2 Contactos backend

- `web/router_contacts.py`.
- Listar/paginar, hash, version, last.
- DTOs y errores.
- Tests con gateway mock.

**Hecho:** `/contacts` devuelve lista; versión falla controlada.

### 2.3 Contactos frontend

- `api/contacts.ts`, `repositories/contacts.ts`, `hooks/use-contacts.ts`.
- `pages/contacts/`.
- Búsqueda local, presencia, última conexión.
- Abrir chat.

**Hecho:** lista real; búsqueda < 50 ms con 500 contactos.

### 2.4 Conversaciones

- `repositories/conversations.ts`.
- Lista, orden, no leídos, filtros.
- `pages/chats/`.
- Placeholder de chat.
- Deep link.

**Hecho:** conversaciones desde mensajes locales; filtros funcionan.

### 2.5 Mensajes y outbox

- `repositories/messages.ts`, `outbox.ts`.
- Modelo y claves de `05`.
- Insertar optimista antes de enviar.
- Worker FIFO con backoff.
- Deduplicación.

**Hecho:** mensaje queda `queued`; recarga lo conserva.

### 2.6 Envío de texto backend

- `web/router_messages.py`.
- `POST /messages/text`.
- Idempotencia por `client_id`.
- Llamada al gateway.
- DTO de respuesta.
- Tests éxito/upstream.

**Hecho:** mensaje real enviado; estado `sent`.

### 2.7 SSE backend

- `web/event_bus.py`:
  - `EventPump`,
  - deque,
  - `seq`,
  - `server_instance`,
  - suscriptores,
  - heartbeat,
  - cierre 10 min.
- `GET /events`, `GET /sync`.
- Tests de orden, gap, `Last-Event-ID`.

**Hecho:** SSE entrega `hello` y mensajes; reconecta.

### 2.8 SSE frontend

- `lib/realtime/sse.ts`, `leader.ts`, `event-handler.ts`, `backoff.ts`.
- Web Locks + BroadcastChannel.
- `use-realtime.ts`.
- Transacción por evento; `last_seq`.
- Gap -> sync.

**Hecho:** dos pestañas; una SSE; sin duplicados.

### 2.9 Sync y resync

- `sync.ts` con contactos, grupos, bloques, offline, privacidad.
- `RESYNC_REQUIRED`.
- Cambio de `server_instance`.
- Tests.

**Hecho:** tras reinicio de backend, la app se recupera.

### 2.10 Multimedia

- `lib/media/validate.ts`, `upload.ts`, `download.ts`, `cache.ts`.
- `POST /media/put-url` y `/get-url` backend.
- XHR con progreso.
- Cache Storage y LRU.
- Tests de cancelación/fallo.

**Hecho:** imagen sube directo; progreso; caché.

### 2.11 Tipos de mensaje

- Backend: image, file, audio, voice, video, sticker, location, mention, reaction.
- Frontend: composer y render por tipo.
- Validaciones de tamaño/MIME.
- Tests por tipo.

**Hecho:** todos los tipos de Fase 1 enviados/recibidos.

### 2.12 Chat UI

- `pages/chats/[jid]`.
- Virtualización.
- Burbujas, estados, recibos, reacciones, adjuntos.
- Composer, borrador, Enter/Shift+Enter.
- Info del chat.
- Tests de componentes.

**Hecho:** chat fluido con 10 000 mensajes simulados.

### 2.13 Offline y acuses

- Bandeja offline backend/frontend.
- Ack.
- Marcadores/`tdack` si está validado.
- Tests.

**Hecho:** mensajes offline visibles y confirmables.

### 2.14 Grupos

- Backend `router_groups.py` con todas las operaciones de Fase 1.
- Frontend lista, detalle, miembros, crear, unirse, salir, añadir, expulsar, roles, config.
- Enlace: 403 controlado.
- Info por link: no disponible.
- Tests.

**Hecho:** grupo real creado y mensaje enviado.

### 2.15 Notificaciones y PWA

- Notification API.
- Badge de no leídos.
- Silencio por chat.
- Actualización PWA.
- Tests manuales.

**Hecho:** notificación con pestaña oculta; click abre chat.

### 2.16 Dashboard

- Tarjetas de conexión, latencia, contadores, flags.
- Acciones rápidas.
- Tests.

**Hecho:** dashboard refleja estado real.

### 2.17 Cierre Fase 1

- Ejecutar todas las puertas de `15`.
- Prueba real de 1 h.
- Deploy.
- Actualizar docs.

**Puerta:** texto, imagen, grupo, SSE, outbox, recarga y Render free OK.

## 3. Fase 2 — Módulos restantes

### 3.1 Privacidad

- Backend `router_privacy.py`.
- Frontend Ajustes > Privacidad.
- Tests.

### 3.2 Bloqueos

- Backend `router_blocks.py`.
- Listar; intentar bloquear/desbloquear.
- `ok:false` con `ERR_BLOCK_BAD_REQUEST`.
- UI con aviso y silencio local.
- Tests.

### 3.3 Estados

- Backend `router_status.py`.
- Flags `status_read=false`, `status_publish=false`.
- UI `UnavailableState`.
- No feed falso.
- Tests.

### 3.4 Catálogo

- Backend `router_catalog.py` solo lectura.
- Normalizar `ProductDTO` con `raw`.
- Frontend grid/detalle.
- `catalog_write=false`.
- Tests.

### 3.5 Certified

- Backend `router_certified.py`.
- Corregir host a `chat.todus.cu`.
- Frontend búsqueda/tarjeta/suscripción.
- Probar `unehabana`.
- Tests.

### 3.6 Cercanía

- Backend `router_near.py`.
- Frontend radar/lista, permiso, ocultar.
- Timeout 15 s.
- Tests.

### 3.7 Perfil, reportes, dispositivos, versión

- Backend routers.
- Perfil parcial; dispositivos flag; reportes; versión vacía controlada.
- Frontend Ajustes/Acciones.
- Tests.

### 3.8 Búsqueda

- Global local de contactos/conversaciones.
- En chat.
- Filtros.
- Debounce.
- Tests.

### 3.9 Ajustes y datos

- Cuenta, tema, notificaciones, almacenamiento, conexión, avanzado, acerca de.
- Exportar/importar JSON.
- Borrar datos con confirmación.
- Tests.

### 3.10 Consola dev

- Backend `router_dev.py` con catálogo, IQ, raw, HTTP allowlist, logs, métricas.
- Frontend `pages/dev/`.
- Doble flag.
- Confirmaciones.
- Tests.

### 3.11 Accesibilidad y rendimiento

- axe en todas las rutas.
- Teclado.
- Virtualización final.
- Bundle.
- Lighthouse.
- Tests.

### 3.12 Cierre Fase 2

- Todas las filas de `17` implementadas o no disponibles.
- Sin errores crudos.
- Export/import.
- Deploy.
- Docs.

**Puerta:** Fase 2 completa; `18` cumplido.

## 4. Fase 3 — Opcional

### 4.1 Validar TURN

- Probar `/calls/turn` con cuenta real.
- Si vacío: mantener `calls=false`; no implementar WebRTC.
- Documentar.

### 4.2 Llamadas

- Solo si TURN válido.
- WebRTC audio, luego vídeo.
- Permisos, colgar, estados.
- Registro local.
- Tests manuales.

### 4.3 Canales

- Solo si el servicio se despliega.
- Activar flag; probar.
- Si no, mantener 503.

### 4.4 Packs y dispositivos

- Revalidar hosts S3.
- Activar flags solo con evidencia.
- Si no, no disponible.

### 4.5 Postgres (no v1)

- No implementar sin ADR nuevo.
- Si se pide, diseñar migración de repositorios y API de sync.

## 5. Cierre del proyecto

1. Ejecutar `18-criterios-aceptacion.md`.
2. Completar `20-checklists.md`.
3. Revisar que `README` enlaza todo.
4. Verificar que no hay secretos.
5. Probar backup/export.
6. Probar rollback.
7. Firmar aceptación.
8. No borrar documentación.
9. No tocar `apk/`.

## 6. Reglas de commits

- Un commit por paso lógico.
- Mensajes en español, imperativo, cortos.
- No commitear secretos, `dist`, `node_modules`, `.env`.
- No mezclar refactor con feature.
- Antes de commit: `git diff` revisado.
- No hacer force push.

## 7. Cuándo detenerse

- Un endpoint no coincide con `07`.
- Un protobuf no está reconstruido.
- Un error no está en `17`.
- Hay que añadir dependencia.
- Hay que cambiar una decisión.
- Hay que tocar `apk/`.
- Hay que usar credenciales reales en CI.
- El coste deja de ser free.

Detenerse, documentar la duda y preguntar al propietario. No improvisar.
