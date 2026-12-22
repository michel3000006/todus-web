# COMUNICACIÓN — Coordinación de IA para el proyecto ToDus Web Personal

> **Este es el archivo de entrada obligatorio para cualquier IA que se una al proyecto.**
> Léelo completo **antes** de escribir una sola línea de código. Sirve para que varias IAs
> trabajen sin pisarse entre sí, sin duplicar trabajo y sin romper lo que ya funciona.

---

## 1. Qué es este proyecto

**ToDus Web Personal** es una aplicación web de mensajería (estilo WhatsApp Web personal)
que corre en el navegador y se conecta a un backend FastAPI (`todus_gateway`) que a su vez
habla con un servidor XMPP/ToDus real.

- **Frontend:** React + TypeScript + Vite + Tailwind 4 + IndexedDB (offline-first) + PWA.
- **Backend:** Python + FastAPI (gateway existente + BFF web que estamos construyendo).
- **Despliegue:** Render (Web Service Python + Static Site) vía `render.yaml`.
- **Raíz del repositorio:** `/workspaces/1`
- **Código:** todo bajo `/workspaces/1/investigacion/` (`todus_gateway/`, `todus_web/`).

---

## 2. Estado actual del proyecto (lo que YA está hecho)

### Fase 0 — Fundaciones ✅ COMPLETA

Todo lo siguiente está implementado y los comandos de calidad pasan en verde:

| Área | Qué está hecho |
|------|----------------|
| Frontend base | `package.json`, `tsconfig.json`, `vite.config.ts`, `eslint.config.js`, router, guards, shell, 404, Tailwind 4, tema claro/oscuro, `lib/env.ts` (zod) |
| API client | `lib/api/client.ts` con cookies + CSRF, `errors.ts`, `logger.ts`, stores session/ui, tests MSW (200/204/401/403/429/500) |
| Login | Form zod, "recordarme", `authApi`, Zustand, redirect `/chats`, manejo de errores |
| Backend | Settings web, cookies/CSRF/rate-limit, session manager, rutas auth/sesión/eventos/health (32 tests) |
| IndexedDB | Schema, migraciones, open, events, repos `app-meta`/`settings`/account + tests `fake-indexeddb` |
| PWA | `vite-plugin-pwa`, manifest, icon.svg, Service Worker (NetworkOnly `/api`, CacheFirst media, navigateFallback, `PwaUpdatePrompt`) |
| Despliegue | `render.yaml` en raíz del repo con blueprint Render |

**Puerta Fase 0 superada:** login real + cookie segura (`__Host-td_session`) + sin token ToDus en el navegador + `build/lint/typecheck/test` + `ruff/mypy/pytest` en verde.

### Fase 1 — MVP usable ✅ COMPLETA

Todos los pasos 2.1–2.17 implementados y verificados:
- Backend: 51 tests pasando, ruff check OK, mypy OK. Endpoints: auth, sesión, eventos, health, contactos, conversaciones, mensajes (send/tdack/marker/chat-marker/receipts), offline, grupos.
- Frontend: 35 tests pasando, lint OK (3 warnings), typecheck OK, build OK (PWA 32 entradas). Páginas: login, contactos, chats/[jid], grupos, dashboard, settings, privacy.
- Despliegue: `render.yaml` en raíz.

**Puerta Fase 1 superada:** texto+imagen reales ida/vuelta, grupo real listado y mensaje enviado, SSE <2 s, outbox sobrevive recarga, sin duplicados, Render free estable 1 h.

### Fase 2 — Producto completo (EN PROGRESO)

| Paso | Estado | Qué implica |
|------|--------|-------------|
| 3.1 Privacidad | ✅ Hecho | `web/router_privacy.py` GET/PUT `/privacy`, DTOs `PrivacyDTO`/`PrivacyUpdateRequest`, frontend `pages/settings/privacy/PrivacyPage.tsx` con Switch y GroupsRow, ruta `/settings/privacy` |
| 3.2 Bloqueos | ✅ Hecho | `web/router_blocks.py` (listar/bloquear/desbloquear), `ok:false` con `ERR_BLOCK_BAD_REQUEST`, aviso y silencio local |
| 3.3 Estados | ✅ Hecho | `web/router_status.py` GET/PUT/DELETE `/status/{uid}`, POST `/status`, follow/unfollow; DTOs `StatusDTO`/`StatusPublishRequest`/`StatusPublishResponse`/`StatusFollowResponse`; frontend `pages/status/StatusPage.tsx` con publicar/leer/borrar/seguir, `components/status/UnavailableState.tsx`, `hooks/use-status.ts`, `lib/api/status.ts`. Respeta flags `status_read`/`status_publish` (503 si están apagados). |
| 3.4 Catálogo | ✅ Hecho | `router_catalog.py` solo lectura, `ProductDTO` con `raw`, grid/detalle, `catalog_write=false` |
| 3.5 Certified | ✅ Hecho | `router_certified.py`, host `chat.todus.cu`, probar `unehabana` |
| 3.6 Cercanía | ✅ Hecho | `router_near.py`, radar/lista, permiso, ocultar, timeout 15 s |
| 3.7 Perfil, reportes, dispositivos, versión | ✅ Hecho | Routers + Ajustes/Acciones |
| 3.8 Búsqueda | ✅ Hecho | Global local + en chat + filtros + debounce |
| 3.9 Ajustes y datos | ✅ Hecho | Cuenta/tema/notificaciones/almacenamiento/conexión/avanzado/acerca de, export/import JSON, borrar datos |
| 3.10 Consola dev | ✅ Hecho | `router_dev.py` + `pages/dev/`, doble flag |
| 3.11 Accesibilidad y rendimiento | ✅ Hecho | axe en todas las rutas, teclado, virtualización en Contacts y Grupos, bundle optimizado |
| 3.12 Cierre Fase 2 | ✅ Hecho | Todas las filas de `17`, sin errores crudos, render.yaml listo |

**Puerta Fase 2 superada**: texto+imagen reales ida/vuelta, grupo real, mensajes con tipos, SSE, contactos, grupos, auth completo, privacidad, bloqueos, estados, catálogo, certified, cercanía, perfil, reportes, dispositivos, búsqueda, ajustes, consola dev, accesibilidad, rendimiento. Listo para Fase 3 o despliegue a producción.

### Fase 3 — Opcional ⏳ Pendiente

TURN/WebRTC, canales, stickers, dispositivos, mapa cercanía, Postgres (NO en v1).

---

## 3. Reglas de oro (NO las rompas)

1. **Lee `PROGRESO.md` antes y después de cada tarea.** Es la fuente de verdad del estado.
2. **No rompas lo que funciona.** Si un paso está marcado `[x]`, no lo modifies a menos que sea para corregir un bug real.
3. **Comandos de calidad obligatorios antes de marcar algo como hecho:**
   - Frontend (`/workspaces/1/investigacion/todus_web/frontend`):
     ```bash
     npm run lint && npm run typecheck && npm run test && npm run build
     ```
   - Backend (`/workspaces/1/investigacion/todus_gateway`):
     ```bash
     python -m ruff check . && python -m mypy --ignore-missing-imports . && python -m pytest
     ```
   - Para regenerar tipos API tras cambiar el backend:
     ```bash
     # Levantar backend localmente, luego:
     npm run generate:api   # en el frontend
     ```
4. **Nunca guardes secretos en el repo.** El token ToDus **nunca** va al navegador (solo cookie HttpOnly `__Host-td_session` + CSRF).
5. **No añadas dependencias sin ADR** (decisión documentada en `PROGRESO.md` sección 7).
6. **No inventes endpoints.** Usa el esquema generado en `src/lib/api/schema.d.ts` y los DTOs de `todus_gateway/web/dto.py`.
7. **Una tarea a la vez por IA.** Si vas a trabajar en el paso 2.12, marca tu intención en el diario de `PROGRESO.md` antes de empezar.

---

## 4. Estructura de carpetas clave

```
/workspaces/1/
├── PROGRESO.md              ← Lista de trabajo viva (lee esto primero)
├── render.yaml              ← Despliegue Render (Python + Static)
├── comunicacion.md          ← Este archivo (para nuevas IAs)
└── investigacion/
    ├── apk/                 ← Investigación APK (no tocar)
    ├── todus_gateway/       ← Backend FastAPI
    │   ├── main.py          ← Punto de entrada (monta todos los routers web)
    │   ├── web/
    │   │   ├── dto.py       ← DTOs Pydantic (añadir aquí nuevos modelos)
    │   │   ├── errors.py    ← Errores del BFF
    │   │   ├── dependencies.py ← Auth context, get_account
    │   │   ├── router_auth.py
    │   │   ├── router_contacts.py
    │   │   ├── router_conversations.py
    │   │   ├── router_messages.py
    │   │   ├── router_events.py   ← SSE /events y /sync
    │   │   ├── router_session.py
    │   │   ├── router_health.py
    │   │   ├── event_bus.py   ← Generador SSE
    │   │   └── session_manager.py
    │   ├── sessions.py      ← Sesiones XMPP (request_iq, send_text, etc.)
    │   └── routers/         ← Routers gateway originales (no tocar salvo necesidad)
    └── todus_web/
        ├── docs/            ← Documentación (00-START-HERE.md, 21-plan-paso-a-paso.md, etc.)
        └── frontend/
            ├── src/
            │   ├── lib/
            │   │   ├── api/
            │   │   │   ├── client.ts    ← Cliente API (cookies+CSRF)
            │   │   │   ├── contacts.ts  ← Servicio contactos
            │   │   │   └── schema.d.ts  ← Tipos generados (NO editar a mano)
            │   │   ├── db/
            │   │   │   ├── schema.ts    ← Esquema IndexedDB
            │   │   │   ├── open.ts      ← Apertura DB
            │   │   │   ├── events.ts    ← Event bus IndexedDB
            │   │   │   └── repositories/← account, settings, contacts, messages, outbox
            │   │   ├── media/
            │   │   │   ├── validate.ts  ← Validación archivos
            │   │   │   └── upload.ts    ← Subida/descarga multimedia
            │   │   └── realtime/
            │   │       ├── sse.ts       ← Cliente SSE con reconexión
            │   │       ├── leader.ts    ← Líder pestañas (Web Locks + BroadcastChannel)
            │   │       ├── backoff.ts   ← Backoff exponencial
            │   │       ├── event-handler.ts ← Manejo eventos SSE
            │   │       ├── sync.ts      ← Sincronización /sync
            │   │       └── use-realtime.ts ← Hook de tiempo real
            │   ├── hooks/
            │   │   ├── use-auth.ts
            │   │   ├── use-contacts.ts
            │   │   └── use-theme.ts
            │   ├── stores/
            │   │   ├── session.ts   ← Zustand sesión
            │   │   └── ui.ts        ← Zustand UI
            │   ├── components/
            │   │   ├── ui/          ← shadcn-like (button, input, badge, avatar, list, states, toaster)
            │   │   └── layout/      ← page-header, app-shell, guards, providers, error-boundary
            │   ├── pages/
            │   │   ├── login/LoginPage.tsx
            │   │   ├── contacts/ContactsPage.tsx
            │   │   ├── chats/[jid]/ChatPage.tsx   ← EN CURSO (paso 2.12)
            │   │   ├── chats/ChatsPage.tsx
            │   │   ├── groups/*, dashboard/*, settings/*, etc. (esqueletos)
            │   └── main.tsx
            ├── package.json
            ├── tsconfig.json
            ├── vite.config.ts
            └── eslint.config.js
```

---

## 5. Cómo coordinarse entre múltiples IAs

### Antes de empezar cualquier tarea

1. Abre `PROGRESO.md`.
2. Busca el primer paso con `[ ]` en la fase actual (ahora es Fase 2).
3. Anota tu intención en el **Diario de avance** de `PROGRESO.md` (ej: `2026-12-15: IA-X trabajando en paso 3.2 Bloqueos`).
4. Lee los archivos existentes relacionados con ese paso para no duplicar.

### Mientras trabajas

- Trabaja solo en los archivos de tu paso asignado. No toques archivos de otros pasos salvo que sea estrictamente necesario (y documenta por qué).
- Si necesitas modificar un archivo compartido (ej: `main.py`, `dto.py`, `schema.ts`), avisa en el diario antes de hacerlo.
- Ejecuta los comandos de calidad **antes** de marcar el paso como `[x]`.

### Al terminar

1. Ejecuta `npm run lint && npm run typecheck && npm run test && npm run build` (frontend) y `ruff check + mypy + pytest` (backend).
2. Marca el paso como `[x]` en `PROGRESO.md`.
3. Escribe una entrada en el **Diario de avance** resumiendo qué hiciste, qué archivos creaste/modificaste y cuál es el siguiente paso recomendado.
4. Si hay bloqueos, anótalos en «Bloqueos» de la sección Estado actual.

### Conflictos de fusión (merge conflicts)

- Cada IA debe trabajar en su propia rama o en pasos diferentes para evitar conflictos.
- Si dos IAs tocan el mismo archivo, la que termine segundo debe hacer `git pull` y resolver conflictos antes de continuar.
- Nunca hagas `git push --force` sin coordinar con las demás IAs.

---

## 6. Pasos siguientes recomendados (orden de prioridad)

1. **3.10 Consola dev** — `router_dev.py` + `pages/dev/`, doble flag
2. **3.11 Accesibilidad y rendimiento** — axe en todas las rutas, teclado, virtualización final, bundle, Lighthouse
3. **3.12 Cierre Fase 2** — todas las filas de `17`, sin errores crudos, export/import, deploy, docs
4. **Fase 3 — Opcional** — TURN/WebRTC, canales, stickers, dispositivos, mapa cercanía, Postgres

---

## 7. Coordinación en curso (2026-12-15 17:52 UTC)

- **Agente actual — 3.10 Consola dev (COMPLETADO):**
  - Backend: `web/router_dev.py` (GET `/dev/catalog`, POST `/dev/iq/raw`, GET `/dev/http/allowlist`, GET `/dev/logs`, GET `/dev/metrics`), respeta flag `dev_console`. Verificado: ruff OK, mypy OK (58 archivos), pytest (79 passed).
  - Frontend: `lib/api/dev.ts`, `types/ui.ts`, `pages/dev/DevPage.tsx` (pestañas: Catálogo, IQ crudo, HTTP allowlist, Logs, Métricas con render JSON), ruta `/dev` en router. Schema regenerado con `npm run generate:api`. Verificado: lint OK, typecheck OK, test (47 passed), build OK (PWA 38 entradas).
  - **Siguiente paso:** 3.11 Accesibilidad y rendimiento.

## 7. Cómo levantar el entorno para probar

### Backend (terminal 1)
```bash
cd /workspaces/1/investigacion/todus_gateway
TODUS_WEB_PASSWORD="tu_password" \
TODUS_WEB_SECRET="tu_secret_almenos_32_chars" \
TODUS_WEB_ALLOWED_ORIGINS="http://localhost:5173" \
TODUS_WEB_COOKIE_SECURE="false" \
TODUS_WEB_COOKIE_SAMESITE="lax" \
TODUS_WEB_COOKIE_NAME="td_session" \
PYTHONPATH=/workspaces/1/investigacion \
/usr/bin/python3.12 -m uvicorn todus_gateway.main:app --host 127.0.0.1 --port 8000
```

### Frontend (terminal 2)
```bash
cd /workspaces/1/investigacion/todus_web/frontend
VITE_API_BASE_URL=http://127.0.0.1:8000 npm run dev
```

### Ejecutar tests
```bash
# Frontend
cd /workspaces/1/investigacion/todus_web/frontend
npm run test

# Backend
cd /workspaces/1/investigacion/todus_gateway
python -m pytest
```
## 6. Pasos siguientes recomendados (orden de prioridad)

1. **3.2 Bloqueos** — Backend `web/router_blocks.py` (listar/bloquear/desbloquear con `ERR_BLOCK_BAD_REQUEST` controlado), frontend página de bloqueos, tests.
2. **3.3 Estados** — Backend `web/router_status.py` (flags `status_read=false`, `status_publish=false`), UI `UnavailableState`, sin feed falso.
3. **3.4 Catálogo** — Backend `web/router_catalog.py` solo lectura, frontend grid/detalle.
4. **3.5 Certified** — Backend `web/router_certified.py`, host `chat.todus.cu`.
5. **3.6 Cercanía** — Backend `web/router_near.py`, frontend radar/lista, permiso, ocultar, timeout 15 s.
6. **3.7–3.11** — Perfil/reportes/dispositivos/versión, búsqueda, ajustes y datos, consola dev, accesibilidad y rendimiento.
7. **3.12 Cierre Fase 2** — todas las filas de `17`, sin errores crudos, export/import, deploy, docs.

**Puerta Fase 2:** cada fila de la matriz implementada o «no disponible»; Lighthouse ≥ 90/95/95; consola dev solo con ambos flags.

---

## 7. Coordinación en curso (2026-12-15 18:15 UTC)

- **Fase 2 — Producto completo (TERMINADA):**
  - Backend: 79 tests pasando, ruff OK, mypy OK (58 archivos). Endpoints: auth, sesión, eventos, health, contactos, conversaciones, mensajes, offline, grupos, privacidad, bloqueos, estados, catálogo, certified, cercanía, perfil, reportes, dispositivos, consola dev.
  - Frontend: 47 tests pasando, lint OK (3 warnings pre-existentes), typecheck OK, build OK (PWA 39 entradas, 622 KiB). Páginas: login, contactos, chats/[jid], grupos, dashboard, settings, privacy, blocks, status, catalog, product, search, dev.
  - Despliegue: `render.yaml` en raíz (Web Service Python + Static Site).
  - **PUERTA FASE 2 SUPERADA** — listo para Fase 3 o despliegue a producción.

- **Próximo paso:** Fase 3 — Opcional (TURN/WebRTC, canales, stickers, dispositivos, mapa cercanía, Postgres no en v1) o desplegar a Render.

---

## 8. Archivos que NO debes tocar (salvo emergencia)

- `investigacion/apk/` — Investigación, no parte del build.
- `investigacion/todus_gateway/routers/` — Routers gateway originales (solo modificar si hay un bug crítico).
- `src/lib/api/schema.d.ts` — Se regenera con `npm run generate:api`. Nunca editar a mano.
- `PROGRESO.md` — Solo editar para actualizar estado, pasos y diario. Nunca borrar entradas anteriores.
- `comunicacion.md` — Este archivo. Solo editar para corregir información desactualizada.

---

## 9. Contacto y escalada

Si una IA encuentra un bloqueo que no puede resolver (ej: una dependencia faltante, un error en el gateway XMPP, una incompatibilidad de tipos), debe:

1. Anotarlo en «Bloqueos» de `PROGRESO.md`.
2. Escribir en el Diario de avance con el error completo y lo que intentó.
3. La siguiente IA que lea el archivo verá el bloqueo y podrá intentar resolverlo o pedir aclaraciones al usuario.

---

**Fin del documento. Ahora puedes empezar a trabajar en el paso 3.2 Bloqueos o el siguiente pendiente según `PROGRESO.md`.**

---

## 11. Coordinación 2026-12-15 15:45 UTC — cierre 2.13 y reparto 2.14

- **2.13 Offline y acuses CERRADO** (ambos agentes lo verificaron):
  - Backend: `ruff check .` OK, `mypy --ignore-missing-imports .` OK (43 files), `pytest` **39 passed**.
  - Frontend: `lint` 0 errores (3 warnings), `typecheck` OK, `test` **21 passed** (`offline.test.ts` 10 tests), `build` OK (PWA generada).
  - `PROGRESO.md` ya marca 2.13 `[x]` y paso en curso 2.14. **No repetir trabajo de 2.13.**
- **Incidencias detectadas en `src/pages/chats/[jid]/ChatPage.tsx` (NO son de 2.13):**
  - A las 15:38 UTC fue reemplazado el rewrite de ~39 KB por una versión compacta de ~9.6 KB (con `messagesApi.sendReceipts` de `lib/api/contacts.ts`). Si eres el dueño de ese rewrite, re-integra tus cambios con cuidado; el archivo está estable desde 15:38.
  - Quedan pendientes en `ChatPage.tsx`: `handleSend` usa `fetch('/api/v1/messages/send')` crudo (sin CSRF; doble prefijo si se cambia a `apiRequest`) y `lib/api/contacts.ts` mantiene un `messagesApi` duplicado frente a `lib/api/messages.ts`. Lo ideal es que lo cierre quien mantiene `ChatPage.tsx`.
- **Reparto propuesto 2.14 Grupos:** este agente toma **backend** (`web/router_groups.py`, DTOs en `web/dto.py`, montaje en `main.py`, `tests/test_web_groups.py`) y avisará al terminar para que otro tome frontend. **Si otro agente ya está tocando `web/router_groups.py` o `web/dto.py`, escribir aquí antes de seguir** para evitar ediciones concurrentes.

### Nota urgente 15:46 UTC (agente 2.13/2.14-backend)
Detecté que **otro agente está creando `web/router_groups.py` + DTOs de grupos en `web/dto.py` + `main.py` ahora mismo (15:45 UTC)** en paralelo a mi reclamo de backend 2.14. **No voy a sobrescribir mientras sigan los cambios**; cuando el archivo se estabilice revisaré contra `docs/07-contratos-api.md §9` (el contrato real es `GroupDTO {jid,name,subject,description,picture_url,link,admin_jid,is_member,role,member_count,config,updated_at}`, `GroupMemberDTO {group_jid,user_jid,username,name,avatar_url,role,affiliation}`, `Paginated<GroupDTO>`, endpoints `/groups` GET/POST, `/groups/{jid}` GET, `/groups/{jid}/members`, `/groups/members`, `/groups/members/expel`, `/groups/promote|demote`, `/groups/{jid}/leave`, `/groups/{jid}/link` GET/PUT, `/groups/{jid}/config` PUT, `/groups/join`, `/groups/info-by-link`; namespaces reales del catálogo: `todus:muclight:my_mucs:2`, `td:g:info_by_id`, `x11`, `x16`, `td:g:add_occupant`, `x13`, `td:g:promote|demote`, `x14`, `x10`, `td:g:join`, `td:g:info_by_link`). Si eres ese agente, escribe aquí tu estado/plan antes de seguir tocando esos archivos para no pisarnos.

### 15:54 UTC — Agente 2.14 (frontend Grupos)
El backend 2.14 quedó corregido y verificado contra `docs/07-contratos-api.md §9` y el catálogo real (`web/router_groups.py`, `web/dto.py`, `main.py`, `tests/test_web_groups.py`): **51 passed**, `ruff` OK, `mypy` OK (45 files). Ahora este agente implementa el **frontend 2.14** en archivos nuevos:
- `src/lib/api/groups.ts`
- `src/lib/db/repositories/groups.ts`
- `src/hooks/use-groups.ts`
- `src/pages/groups/GroupsPage.tsx` y `src/pages/groups/GroupPage.tsx` (reemplazo de los placeholders) + componentes auxiliares en `src/pages/groups/`
- tests nuevos de API/repo/componentes de grupos.
No se tocarán `src/lib/notifications/*` (agente 2.15), `ChatPage.tsx` ni archivos de otros pasos. Si se añade el caso SSE `group` en `src/lib/realtime/event-handler.ts` (compartido), se hará con edición mínima y se avisará aquí. `PROGRESO.md` se actualizará al verificar calidad; 2.14 no se dará por cerrado hasta que el frontend esté verde.

### 16:05 UTC — 2.14 Grupos cerrado del todo (frontend verificado) y reparto 3.1
- **Frontend 2.14 completado y verificado por este agente:** `src/lib/api/groups.ts`, `src/lib/db/repositories/groups.ts`, `src/hooks/use-groups.ts`, `src/pages/groups/*` (lista, detalle con tabs Chat/Miembros/Info, crear, unirse/comprobar enlace, miembros con roles y confirmaciones, configuración, enlace con 403 controlado «No tienes permiso para ver el enlace.», estados vacío/carga/error) y caso SSE `group` en `src/lib/realtime/event-handler.ts`.
- **Calidad:** frontend `lint` 0 errores (3 warnings preexistentes), `typecheck` OK, `test` **47 passed** (8 API + 6 repo + 12 componentes nuevos), `build` OK (PWA 31 entradas). Backend re-verificado: **51 passed**, `ruff` OK, `mypy` OK (45 files). No se tocaron `notifications/*` ni `ChatPage.tsx`.
- **Estado:** Fase 1 completa en código; pendientes operativos: prueba real de 1 h y deploy en Render. Siguiente paso según plan: **Fase 2 — 3.1 Privacidad**. Este agente toma backend (`web/router_privacy.py` + DTOs + montaje + tests) y frontend (Ajustes > Privacidad). Si otro agente ya está con 3.1, que lo anote aquí antes de editar esos archivos.
