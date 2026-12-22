# 19 — Decisiones de arquitectura (ADR)

Formato: contexto → decisión → consecuencias. Estado: aceptado salvo indicación.

## ADR-001 — SPA estática + BFF FastAPI

**Contexto:** el navegador no puede hablar XMPP; el gateway ya existe en Python.

**Decisión:** frontend React estático en Render Static Site; backend FastAPI/BFF en Render Web Service; el BFF importa el gateway.

**Consecuencias:** dos servicios, CORS y cookies cross-site; despliegues separados; no hay SSR.

**Alternativas:** Next.js con API routes (más peso y cold start); proxy en el mismo origen (más configuración).

## ADR-002 — Login con teléfono + contraseña de acceso propia

**Contexto:** el endpoint de token de ToDus no valida contraseña real; se necesita una barrera privada.

**Decisión:** el propietario configura `TODUS_WEB_PASSWORD` en Render; el backend compara en tiempo constante; el teléfono identifica la cuenta ToDus.

**Consecuencias:** no hay registro ni recuperación automática; cambiar la contraseña invalida cookies; es una sola cuenta.

**Alternativas:** OTP por SMS (no disponible), OAuth (no existe), contraseña ToDus (no aplica).

## ADR-003 — Cookie firmada en lugar de token en el navegador

**Contexto:** el token ToDus da acceso total; no debe llegar a JavaScript.

**Decisión:** cookie `HttpOnly`, `Secure`, firmada con `itsdangerous`; contiene `sub`, `csrf`, `pwv`, `iat`; el token vive en memoria del backend.

**Consecuencias:** CSRF obligatorio; CORS con credenciales; reinicio del backend no invalida cookie.

**Alternativas:** JWT en localStorage (XSS), token en memoria y refresh (más complejo).

## ADR-004 — CSRF de doble envío con token en cookie firmada

**Contexto:** cookie cross-site y `SameSite=None`.

**Decisión:** token CSRF dentro de la cookie firmada, devuelto en `/auth/me`, enviado en `X-CSRF-Token`, comparado en tiempo constante; validación de `Origin`.

**Consecuencias:** el frontend debe mantener el token en memoria; logout y mutaciones lo requieren.

**Alternativas:** solo `SameSite` (insuficiente cross-site), doble cookie no firmada.

## ADR-005 — SSE en lugar de WebSocket

**Contexto:** Render free, un solo worker, eventos de solo lectura del servidor al cliente.

**Decisión:** SSE con ring buffer en memoria, `Last-Event-ID`, heartbeat, cierre cada 10 min y reconexión.

**Consecuencias:** una conexión por cuenta; no hay canal bidireccional; los comandos van por HTTP.

**Alternativas:** WebSocket (más complejo, reconexión manual), long polling (menos eficiente), push (no disponible).

## ADR-006 — IndexedDB como fuente de verdad local

**Contexto:** no hay Postgres en v1; el historial debe sobrevivir recargas.

**Decisión:** IndexedDB con `idb`, repositorios aislados, migraciones, índices por conversación y cursor.

**Consecuencias:** datos por navegador; sin sincronización entre dispositivos; hay que gestionar cuota y borrado.

**Alternativas:** localStorage (límite y bloqueo), SQLite WASM (peso), Postgres (coste).

## ADR-007 — Sin base de datos en servidor v1

**Contexto:** Render free no incluye Postgres; el uso es personal.

**Decisión:** backend sin estado persistente; sesiones XMPP en memoria; el servidor no guarda mensajes.

**Consecuencias:** al reiniciar se pierden eventos y sesiones; el historial depende del navegador; la migración futura requiere ADR.

**Alternativas:** Postgres gratuito externo (latencia, coste, complejidad), Redis (no free).

## ADR-008 — Un solo worker

**Contexto:** las sesiones XMPP y el event log viven en memoria; varias instancias las duplicarían.

**Decisión:** `uvicorn --workers 1`; estado en proceso; sin balanceo.

**Consecuencias:** no escala horizontal; Render free ya limita; el cold start afecta.

**Alternativas:** estado compartido en Redis (no free), sesiones sticky (complejo).

## ADR-009 — Subida directa a S3

**Contexto:** Render free tiene poco ancho de banda y CPU; los medios son grandes.

**Decisión:** el BFF pide URL prefirmada; el navegador sube con `PUT` directo; el backend no transporta bytes.

**Consecuencias:** CORS del bucket; CSP `connect-src`; progreso con XHR; URLs temporales.

**Alternativas:** proxy por backend (costoso), base64 en JSON (peor).

## ADR-010 — React + Vite + TypeScript + Tailwind

**Contexto:** se necesita una SPA ligera, tipada y con control visual.

**Decisión:** React 19, Vite 7, TS estricto, Tailwind 4, Headless UI, componentes propios.

**Consecuencias:** sin framework pesado; más código propio; ecosistema amplio.

**Alternativas:** Next.js (SSR innecesario), Svelte (menos familiar), Angular (pesado).

## ADR-011 — Zustand + TanStack Query + repositorios

**Contexto:** separar estado de UI, estado de servidor y datos persistentes.

**Decisión:** Zustand para sesión/UI, TanStack Query para lecturas efímeras del BFF, repositorios para IndexedDB, hooks como fachada.

**Consecuencias:** tres capas; reglas claras para no duplicar; sin Redux.

**Alternativas:** solo Zustand (caché manual), Redux (pesado), Context (re-renders).

## ADR-012 — `idb` en lugar de Dexie

**Contexto:** se necesita control de transacciones e índices sin dependencia grande.

**Decisión:** `idb` 8 con esquema y migraciones propias.

**Consecuencias:** más código de repositorio; menos magia; control total.

**Alternativas:** Dexie (más features, más peso), localStorage (insuficiente).

## ADR-013 — Feature flags en el backend

**Contexto:** hay módulos no desplegados y cambios de ToDus.

**Decisión:** flags devueltos en `/auth/me` y `/health`; la UI los respeta; por defecto los no disponibles están apagados.

**Consecuencias:** se puede activar sin recompilar; hay que reiniciar el backend al cambiar env; no se simula.

**Alternativas:** flags solo en build (rígido), detección por error (frágil).

## ADR-014 — Degradación explícita, no simulación

**Contexto:** canales, estados de lectura, llamadas y dispositivos no funcionan.

**Decisión:** estado `UnavailableState` con motivo; nunca datos falsos; nunca ocultar sin explicación.

**Consecuencias:** la app parece incompleta en esas áreas, pero es honesta y depurable.

**Alternativas:** ocultar módulos (confuso), simular (peligroso).

## ADR-015 — Bloqueo con error controlado

**Contexto:** `BlockUserIQ` devuelve `ERR_BLOCK_BAD_REQUEST`.

**Decisión:** intentar la operación; si el IQ falla, 200 con `ok:false` y mensaje; no reintentar; ofrecer silencio local.

**Consecuencias:** no se garantiza el bloqueo del servidor; el usuario ve la verdad.

**Alternativas:** deshabilitar bloqueo (pierde función), reintentar (bucle).

## ADR-016 — Roster write detrás de flag

**Contexto:** el formato `<item>` no está reconstruido.

**Decisión:** endpoints existen pero `roster_write=false` por defecto; si se activa, aviso y error controlado; contactos locales sí funcionan.

**Consecuencias:** no se añaden contactos al servidor; se evita XML inventado.

**Alternativas:** generar XML a ciegas (riesgo), no implementar endpoints (menos futuro).

## ADR-017 — PWA con service worker selectivo

**Contexto:** se quiere instalar y abrir offline, sin cachear datos privados de API.

**Decisión:** precache de shell; `NetworkOnly` para `/api`; `CacheFirst` para medios; actualización con aviso.

**Consecuencias:** app abre offline; los datos vienen de IndexedDB; hay que limpiar cachés viejas.

**Alternativas:** sin PWA (peor UX), cachear API (riesgo y datos viejos).

## ADR-018 — Multi-pestaña con líder

**Contexto:** una sola SSE por cuenta y evitar doble outbox.

**Decisión:** Web Locks `td-sse-leader` y `td-outbox-leader`; BroadcastChannel para eventos; fallback localStorage.

**Consecuencias:** si el líder muere, otra pestaña toma; hay que sincronizar `last_seq` en IndexedDB.

**Alternativas:** SSE por pestaña (duplica), sin multi-pestaña (limitante).

## ADR-019 — Notificaciones locales, sin push del servidor

**Contexto:** no hay servicio push y Render free no lo justifica.

**Decisión:** Notification API tras permiso; solo con pestaña oculta; sin servidor.

**Consecuencias:** no hay notificaciones con la app cerrada; es aceptable para uso personal.

**Alternativas:** Web Push con VAPID (más infraestructura), push ToDus (móvil).

## ADR-020 — Historial solo local

**Contexto:** no hay MAM/historial remoto expuesto.

**Decisión:** IndexedDB; exportación/importación; no prometer sincronización.

**Consecuencias:** borrar el navegador pierde historial; hay que avisar y permitir exportar.

**Alternativas:** scraping (frágil), Postgres (no resuelve el origen).

## ADR-021 — Catálogo de solo lectura en v1

**Contexto:** escritura de catálogo no reconstruida y con errores.

**Decisión:** `catalog=true`, `catalog_write=false`; lecturas best-effort con `raw`; sin inventar campos.

**Consecuencias:** no se puede vender desde la web en v1; se puede consultar.

**Alternativas:** CRUD a ciegas (riesgo), ocultar catálogo (pierde lectura).

## ADR-022 — Llamadas apagadas hasta validar TURN

**Contexto:** credenciales TURN vacías.

**Decisión:** `calls=false`; sin WebRTC; estado no disponible; no usar STUN público como sustituto.

**Consecuencias:** no hay llamadas en v1; se evita una experiencia rota.

**Alternativas:** STUN público (no confiable), llamadas simuladas (inaceptable).

## ADR-023 — OpenAPI como contrato

**Contexto:** el frontend necesita tipos estables y la IA implementadora necesita claridad.

**Decisión:** FastAPI genera OpenAPI; `openapi-typescript` genera `schema.d.ts`; los DTOs se validan con Pydantic.

**Consecuencias:** hay que regenerar tipos al cambiar el BFF; no se escriben tipos a mano.

**Alternativas:** tipos manuales (deriva), GraphQL (innecesario).

## ADR-024 — Español de Cuba, sin i18n pesada

**Contexto:** un solo usuario; se quiere claridad.

**Decisión:** cadenas en `src/locales/es.ts`; `Intl` para fechas/números; sin librería i18n.

**Consecuencias:** añadir inglés requiere extraer claves; no hay carga extra.

**Alternativas:** i18next (peso), textos inline (desorden).

## ADR-025 — Sin logos ni marca oficial

**Contexto:** proyecto personal no oficial.

**Decisión:** nombre descriptivo, iconografía propia, aviso de no afiliación.

**Consecuencias:** no se confunde con la app oficial; no se usan assets de terceros.

**Alternativas:** usar logo oficial (riesgo legal).

## ADR-026 — Postgres futuro, no ahora

**Contexto:** la UI puede crecer a multi-dispositivo.

**Decisión:** repositorios con interfaz; el backend no conoce datos de usuario; migración futura con ADR.

**Consecuencias:** no hay sincronización en v1; la arquitectura no se cierra.

**Alternativas:** Postgres ahora (coste/complejidad), nunca (limita).

## ADR-027 — Dependencias fijas y lockfile

**Contexto:** supply chain y reproducibilidad.

**Decisión:** versiones exactas en `package.json`/`requirements.txt`; commitear `package-lock.json`; `npm ci`.

**Consecuencias:** actualizaciones manuales; builds reproducibles.

**Alternativas:** rangos amplios (riesgo), sin lockfile (no reproducible).

## ADR-028 — Pruebas con API mockeada y humo real manual

**Contexto:** no se pueden usar credenciales reales en CI.

**Decisión:** unitarias/componentes/integración con MSW y gateway mock; E2E con API mock; humo real manual.

**Consecuencias:** CI rápido y seguro; el humo real depende del propietario.

**Alternativas:** credenciales en CI (inaceptable), solo manual (poco fiable).

## ADR-029 — `VITE_API_BASE_URL` es un origen, no una ruta

**Contexto:** evitar duplicar `/api/v1`.

**Decisión:** `VITE_API_BASE_URL=https://host` y el cliente añade `/api/v1`.

**Consecuencias:** cambiar el prefijo es una sola constante; el build se rebakea al desplegar.

**Alternativas:** incluir `/api/v1` (confusión), proxy (más configuración).

## ADR-030 — Un solo recurso XMPP y reautenticación transparente

**Contexto:** el token puede expirar o el backend reiniciarse.

**Decisión:** `AccountRuntime` recrea token/sesión; reintenta una vez en 401; el `session_id` no sale del backend.

**Consecuencias:** el usuario no reescribe la contraseña si la cookie sigue válida; hay que evitar bucles.

**Alternativas:** pedir login en cada reinicio (molesto), token en cliente (inseguro).
