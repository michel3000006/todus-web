# 20 — Checklists

Marcar solo cuando esté verificado. No marcar por intención.

## A. Inicio del proyecto

- [ ] Leer `00-START-HERE.md` completo.
- [ ] Leer `01` a `19` en orden.
- [ ] Confirmar que no hay preguntas sin responder.
- [ ] No hay secretos en el repo.
- [ ] `.gitignore` cubre `.env*`, `node_modules`, `dist`, `coverage`, `playwright-report`, `test-results`.
- [ ] Rama de trabajo creada.
- [ ] No se toca `apk/`.

## B. Estructura

- [ ] `investigacion/todus_web/frontend/` existe.
- [ ] `package.json` copiado de `reference/package.json`.
- [ ] `package-lock.json` commiteado.
- [ ] `render.yaml` en la raíz o servicios manuales.
- [ ] `public/_headers` y `public/_redirects`.
- [ ] `src/app`, `src/pages`, `src/features`, `src/components`, `src/lib`, `src/stores`, `src/hooks`, `src/styles`, `src/locales`, `src/tests`.
- [ ] `tests/e2e`.
- [ ] BFF en `todus_gateway/web/`.
- [ ] `itsdangerous` en `requirements.txt`.

## C. Backend

### Auth

- [ ] `TODUS_WEB_PASSWORD` obligatoria; falla al arrancar si falta.
- [ ] `TODUS_WEB_SECRET` obligatoria.
- [ ] Comparación en tiempo constante.
- [ ] Teléfono normalizado.
- [ ] Rate limit IP/teléfono.
- [ ] Login no revela existencia.
- [ ] Cookie `__Host-td_session`.
- [ ] `HttpOnly`, `Secure`, `SameSite=None`, `Path=/`.
- [ ] `pwv` invalida cookies al cambiar contraseña.
- [ ] CSRF en mutaciones.
- [ ] `Origin` validado.
- [ ] Logout cierra XMPP y cookie.
- [ ] Reautenticación tras reinicio.

### Sesión

- [ ] `AccountRuntime` único por cuenta.
- [ ] `ensure_session` con lock.
- [ ] Renovación de token una vez.
- [ ] Reaper de 15 min.
- [ ] Cierre en `lifespan`.
- [ ] Sin `session_id` al cliente.

### API

- [ ] `/api/v1/health` y `/ready`.
- [ ] Envelope de error uniforme.
- [ ] `request_id`.
- [ ] DTOs `extra="forbid"`.
- [ ] Límites de payload.
- [ ] Timeouts.
- [ ] Rate limit general.
- [ ] OpenAPI generado.
- [ ] CORS exacto.
- [ ] `Cache-Control: no-store`.

### SSE

- [ ] `hello` con `server_instance`.
- [ ] Ring buffer 1000.
- [ ] `seq` monotónico.
- [ ] Heartbeat 15 s.
- [ ] Cierre 10 min.
- [ ] `Last-Event-ID`.
- [ ] `RESYNC_REQUIRED`.
- [ ] Suscriptor lento desconectado.
- [ ] Sin logs por evento.

### Módulos

- [ ] Contactos.
- [ ] Privacidad.
- [ ] Bloqueos con `ok:false`.
- [ ] Mensajes.
- [ ] Offline.
- [ ] Grupos.
- [ ] Estados con flag.
- [ ] Canales con 503.
- [ ] Cercanía.
- [ ] Calls con flag.
- [ ] Media.
- [ ] Catálogo lectura.
- [ ] Certified.
- [ ] Perfil.
- [ ] Dispositivos con flag.
- [ ] Reportes.
- [ ] Versión/releases.
- [ ] Dev.

## D. Frontend

### Base

- [ ] Vite + React + TS estricto.
- [ ] Tailwind 4.
- [ ] Router 7 con lazy.
- [ ] Zustand + Query + repositorios.
- [ ] `fetch` con `credentials: include`.
- [ ] CSRF en mutaciones.
- [ ] 401 -> login.
- [ ] 403 CSRF -> refresh una vez.
- [ ] Errores mapeados a español.
- [ ] `env.ts` valida.
- [ ] Sin `any`.
- [ ] Sin `console.log`.

### UI

- [ ] Login.
- [ ] Layout 3 columnas/1 columna.
- [ ] Navegación.
- [ ] Lista de chats.
- [ ] Chat.
- [ ] Composer.
- [ ] Contactos.
- [ ] Grupos.
- [ ] Estados.
- [ ] Catálogo.
- [ ] Certified.
- [ ] Cercanía.
- [ ] Llamadas (flag).
- [ ] Ajustes.
- [ ] Dev (flag).
- [ ] 404.
- [ ] Onboarding.
- [ ] Tema.
- [ ] Toasts/modales.
- [ ] Estados vacío/carga/error/no disponible.

### Datos

- [ ] IndexedDB abre.
- [ ] Migración 1.
- [ ] Repositorios.
- [ ] Índices.
- [ ] Outbox.
- [ ] Deduplicación.
- [ ] Paginación.
- [ ] Exportar/importar.
- [ ] Borrar datos.
- [ ] Cuota manejada.
- [ ] Multi-pestaña.

### Tiempo real

- [ ] SSE líder.
- [ ] BroadcastChannel.
- [ ] Reconexión.
- [ ] `hello`.
- [ ] `server_instance`.
- [ ] Gap -> sync.
- [ ] `RESYNC_REQUIRED`.
- [ ] Heartbeat.
- [ ] Outbox offline.
- [ ] Sin duplicados.

### Medios

- [ ] Validar tipo/tamaño.
- [ ] URL prefirmada.
- [ ] `PUT` directo.
- [ ] Progreso.
- [ ] Cancelar.
- [ ] Miniaturas.
- [ ] Cache Storage.
- [ ] LRU.
- [ ] Borrar caché.
- [ ] Error controlado.

### PWA

- [ ] Manifest.
- [ ] Iconos.
- [ ] Service worker.
- [ ] `NetworkOnly` API.
- [ ] `CacheFirst` medios.
- [ ] Actualización avisa.
- [ ] Offline shell.
- [ ] Sin secretos en caché.

## E. Seguridad

- [ ] Sin secretos en repo.
- [ ] `.env*` ignorado.
- [ ] Cookie segura.
- [ ] CSRF.
- [ ] CORS exacto.
- [ ] CSP.
- [ ] HSTS.
- [ ] `X-Frame-Options`.
- [ ] `nosniff`.
- [ ] `Referrer-Policy`.
- [ ] `Permissions-Policy`.
- [ ] Sin `dangerouslySetInnerHTML`.
- [ ] Enlaces sanitizados.
- [ ] Sin `localStorage` sensible.
- [ ] Token solo backend.
- [ ] Logs redactados.
- [ ] Rate limit.
- [ ] Dependencias revisadas.
- [ ] Aviso no oficial.

## F. Accesibilidad

- [ ] Teclado en todo.
- [ ] Foco visible.
- [ ] `aria-label` en iconos.
- [ ] Diálogos con foco atrapado.
- [ ] Contraste AA.
- [ ] `prefers-reduced-motion`.
- [ ] Live regions.
- [ ] Formularios con labels.
- [ ] Errores asociados.
- [ ] axe sin críticos.
- [ ] Zoom 200 %.
- [ ] Móvil con una mano.

## G. Rendimiento

- [ ] Bundle ≤ 200 KB gzip.
- [ ] CSS ≤ 30 KB.
- [ ] Rutas lazy.
- [ ] Listas virtualizadas.
- [ ] Imágenes lazy.
- [ ] Índices correctos.
- [ ] Sin polling.
- [ ] SSE por lotes.
- [ ] Medios bajo demanda.
- [ ] Cache LRU.
- [ ] Memoria backend ≤ 80 MB.
- [ ] Lighthouse ≥ 90/95/95.
- [ ] 10 000 mensajes fluidos.
- [ ] Cold start manejado.

## H. Pruebas

- [ ] Unitarias frontend.
- [ ] Repositorios/outbox ≥ 90 %.
- [ ] Componentes.
- [ ] Integración BFF.
- [ ] E2E chromium.
- [ ] E2E móvil.
- [ ] axe.
- [ ] SSE.
- [ ] Reconexión.
- [ ] Outbox.
- [ ] Migración.
- [ ] 401/403/429/5xx.
- [ ] Cold start.
- [ ] Offline.
- [ ] Multi-pestaña.
- [ ] Humo real manual.
- [ ] Sin tests sin aserciones.

## I. API y límites

- [ ] `07` coincide con OpenAPI.
- [ ] `17` actualizado.
- [ ] Canales 503.
- [ ] Status read 503.
- [ ] TURN vacío -> no disponible.
- [ ] Block `ERR_BLOCK_BAD_REQUEST` controlado.
- [ ] Roster write con aviso.
- [ ] Group link 403/ERR controlado.
- [ ] Devices/packs no disponible.
- [ ] Releases vacío controlado.
- [ ] Historial solo local explicado.
- [ ] Flags por defecto correctos.
- [ ] Revalidación antes de activar.

## J. Render

- [ ] `render.yaml`.
- [ ] Backend rootDir.
- [ ] Frontend rootDir.
- [ ] Build commands.
- [ ] Start command un worker.
- [ ] Health path.
- [ ] Variables.
- [ ] `VITE_API_BASE_URL` sin `/api/v1`.
- [ ] `TODUS_WEB_ALLOWED_ORIGINS` exacto.
- [ ] Cookie cross-site.
- [ ] Rewrite SPA.
- [ ] `_headers` en `dist`.
- [ ] HTTPS.
- [ ] Cold start.
- [ ] Rollback probado.

## K. Documentación

- [ ] README índice.
- [ ] `00` reglas.
- [ ] `01` visión.
- [ ] `02` requisitos.
- [ ] `03` arquitectura.
- [ ] `04` stack.
- [ ] `05` datos.
- [ ] `06` BFF.
- [ ] `07` contratos.
- [ ] `08` tiempo real.
- [ ] `09` frontend.
- [ ] `10` UI.
- [ ] `11` seguridad.
- [ ] `12` Render.
- [ ] `13` rendimiento.
- [ ] `14` fases.
- [ ] `15` pruebas.
- [ ] `16` runbook.
- [ ] `17` límites.
- [ ] `18` aceptación.
- [ ] `19` ADR.
- [ ] `20` checklists.
- [ ] `21` plan.
- [ ] Sin secretos.
- [ ] Sin contradicciones.

## L. Puerta Fase 0

- [ ] Login real.
- [ ] Cookie.
- [ ] `/auth/me`.
- [ ] `/health`.
- [ ] Shell.
- [ ] IndexedDB.
- [ ] Render.
- [ ] Sin token.
- [ ] Tests base.

## M. Puerta Fase 1

- [ ] Contactos.
- [ ] Chat texto.
- [ ] Imagen.
- [ ] Grupo.
- [ ] SSE.
- [ ] Outbox.
- [ ] Recarga.
- [ ] Sin duplicados.
- [ ] PWA.
- [ ] 1 h estable.

## N. Puerta Fase 2

- [ ] Privacidad.
- [ ] Bloqueos controlados.
- [ ] Offline/acks.
- [ ] Búsqueda.
- [ ] Ajustes.
- [ ] Perfil.
- [ ] Reportes.
- [ ] Catálogo lectura.
- [ ] Certified.
- [ ] Cercanía.
- [ ] Estados con flag.
- [ ] Dev.
- [ ] Export/import.
- [ ] Notificaciones.
- [ ] Todos los no disponibles explícitos.
- [ ] Lighthouse.
- [ ] axe.
- [ ] Sin errores crudos.
- [ ] Sin secretos.

## O. Puerta Fase 3 (opcional)

- [ ] TURN válido.
- [ ] Llamada audio real.
- [ ] Llamada vídeo.
- [ ] Compartir pantalla.
- [ ] Canales si están desplegados.
- [ ] Packs si el host funciona.
- [ ] Rendimiento sigue OK.
- [ ] Coste free.
- [ ] ADR de Postgres si aplica.

## P. Antes de cada deploy

- [ ] `git status` limpio.
- [ ] Sin secretos.
- [ ] `format:check`.
- [ ] `lint`.
- [ ] `typecheck`.
- [ ] `test`.
- [ ] `build`.
- [ ] `ruff`.
- [ ] `mypy`.
- [ ] `pytest`.
- [ ] Health local.
- [ ] Login local.
- [ ] Mensaje local.
- [ ] Cambios revisados.
- [ ] Rollback identificado.

## Q. Después de cada deploy

- [ ] Health 200.
- [ ] Login.
- [ ] Cookie.
- [ ] SSE.
- [ ] Mensaje.
- [ ] Refresh profundo.
- [ ] No 5xx.
- [ ] Sin secretos en logs.
- [ ] Móvil.
- [ ] Tema.
- [ ] Módulos no disponibles.

## R. Cierre

- [ ] `18-criterios-aceptacion.md` completo.
- [ ] Evidencias redactadas.
- [ ] Sin incidencias críticas.
- [ ] Backup/export probado.
- [ ] Firma de aceptación.
- [ ] Siguiente fase autorizada.
