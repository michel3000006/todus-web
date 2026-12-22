# 14 — Fases, dependencias y puertas

## 1. Regla general

- No se empieza una fase sin cerrar la puerta de la anterior.
- Cada fase termina con código desplegable, pruebas y documentación actualizada.
- Una función no disponible se implementa como estado explícito, no como error crudo.
- No se cambia el alcance ni el stack sin ADR aprobado.
- Cada fase debe dejar la app usable, aunque sea parcial.

## 2. Fase 0 — Fundaciones

### Objetivo

Tener el esqueleto real desplegado: login, cookie, sesión, shell y base local.

### Entregables

- Repositorio con `frontend/` y BFF en `todus_gateway/web/`.
- Lint, formato, typecheck y tests configurados.
- `requirements.txt` con `itsdangerous`.
- `render.yaml` y variables documentadas.
- Frontend:
  - Vite + React + TS + Tailwind,
  - layout responsive,
  - login,
  - tema claro/oscuro,
  - cliente HTTP,
  - manejo de errores,
  - Zustand session/ui.
- Backend:
  - `/api/v1/health`,
  - `/auth/login`, `/auth/me`, `/auth/logout`,
  - cookie firmada y CSRF,
  - rate limit,
  - `AccountRuntime` mínimo,
  - creación/cierre de sesión XMPP,
  - feature flags.
- IndexedDB:
  - apertura,
  - migración 1,
  - tiendas vacías,
  - `appMeta`.
- PWA mínima:
  - manifest,
  - iconos,
  - service worker sin caché de API.
- Despliegue de humo en Render.

### Puerta

- Login real con teléfono + contraseña.
- Cookie `HttpOnly`, `Secure`, `SameSite=None`.
- `/auth/me` devuelve cuenta y features.
- Logout cierra XMPP y cookie.
- La shell carga en Render Static Site.
- No hay token ToDus en el navegador.
- `npm run build`, `ruff`, `mypy`, `pytest` pasan.
- Health 200.

### Riesgos

- CORS/cookies cross-site mal configurados.
- Cold start confundido con error.
- `itsdangerous` ausente.

## 3. Fase 1 — MVP usable

### Objetivo

Conversar de verdad: contactos, chats 1:1, grupos principales, multimedia y SSE.

### Depende de

Fase 0 cerrada.

### Entregables

- Contactos:
  - listar/paginar,
  - hash,
  - presencia,
  - última conexión,
  - búsqueda local.
- Conversaciones:
  - lista,
  - filtros,
  - no leídos,
  - abrir por JID.
- Chats 1:1:
  - texto,
  - imagen,
  - archivo,
  - audio,
  - voz,
  - vídeo,
  - sticker,
  - ubicación,
  - mención,
  - reacción.
- Mensajes:
  - historial local,
  - outbox,
  - reintentos,
  - deduplicación,
  - estados,
  - acuses,
  - offline.
- Grupos:
  - listar,
  - info,
  - miembros,
  - crear,
  - unirse,
  - salir,
  - añadir,
  - expulsar,
  - promover/degradar,
  - enlace,
  - configuración.
- SSE:
  - event bus,
  - ring buffer,
  - reconexión,
  - sync,
  - líder de pestañas.
- Multimedia:
  - URL prefirmada,
  - subida directa,
  - progreso,
  - caché.
- PWA:
  - instalable,
  - notificaciones básicas,
  - offline shell.
- Dashboard mínimo.

### Puerta

- Conversación real de ida y vuelta con texto.
- Imagen enviada y recibida.
- Grupo real listado y mensaje enviado.
- SSE recibe mensajes en < 2 s.
- Outbox sobrevive a recarga.
- No duplicados tras reconexión.
- No se pierde el historial al cerrar la pestaña.
- Render free estable durante una sesión de 1 h.

### Riesgos

- Formato de mensajes/protobuf.
- S3 con URLs no operativas.
- SSE cortado por proxy.
- Índices de IndexedDB mal diseñados.

## 4. Fase 2 — Producto completo

### Objetivo

Cubrir todos los módulos disponibles y marcar los no disponibles con claridad.

### Depende de

Fase 1 cerrada.

### Entregables

- Privacidad:
  - ver/actualizar perfil,
  - grupos.
- Bloqueos:
  - listar,
  - bloquear/desbloquear con error controlado.
- Offline y acuses avanzados.
- Marcadores y `tdack`.
- Acciones avanzadas:
  - responder/citar,
  - reenviar si es posible,
  - editar/borrar por XML crudo solo en dev o feature flag.
- Búsqueda local global y en chat.
- Ajustes completos.
- Perfil.
- Dispositivos (si el host funciona; si no, no disponible).
- Reportes.
- Catálogo (lectura).
- Tarjetas certificadas.
- Cercanía.
- Estados con flags parciales.
- Consola de desarrollador.
- Exportación/importación.
- Notificaciones de escritorio.
- Multi-pestaña completa.
- PWA pulida.

### Puerta

- Cada fila de la matriz de disponibilidad está implementada o muestra “no disponible”.
- No hay errores crudos de ToDus en la UI.
- La consola dev solo aparece con ambos flags.
- Catálogo y certified funcionan con datos reales.
- Cercanía maneja timeout.
- Bloqueo muestra `ERR_BLOCK_BAD_REQUEST` de forma controlada.
- Exportación/importación conserva mensajes y contactos.
- Lighthouse ≥ 90/95/95.

### Riesgos

- Catálogo/protobuf parcial.
- Estados no desplegados.
- Bloqueos rechazados.
- Consola dev como vector de error.

## 5. Fase 3 — Llamadas y extras

### Objetivo

Añadir lo que depende de servicios no verificados o de mayor complejidad.

### Depende de

Fase 2 cerrada y TURN validado.

### Entregables

- Validación real de `calls/turn`:
  - si credenciales vacías, no implementar WebRTC;
  - mantener pantalla “no disponible”.
- WebRTC audio.
- WebRTC vídeo.
- Compartir pantalla.
- Registro local de llamadas.
- Mapa de cercanía (solo si hay proveedor sin API key).
- Canales (solo si el servicio se despliega).
- Stickers packs (solo si el host funciona).
- Edición/borrado/reenvío/GIF/contacto/botones si se valida.
- Postgres (fuera de v1, ADR nuevo).

### Puerta

- Llamada de prueba audio real entre dos cuentas.
- TURN no vacío y con TTL válido.
- UI oculta llamadas si falla.
- Ninguna función de fase 3 rompe fases anteriores.
- Coste sigue en free.

### Riesgos

- TURN vacío o inaccesible.
- WebRTC bloqueado por red.
- Canales no desplegados.
- Aumento de bundle.

## 6. Dependencias entre módulos

```text
Fase 0
  auth/cookie/sesión
      ↓
  cliente API + IndexedDB
      ↓
Fase 1
  contactos → conversaciones → mensajes → SSE
      ↓                         ↓
  grupos ←──────────────────── multimedia
      ↓
Fase 2
  privacidad/bloqueos, búsqueda, ajustes,
  catálogo, certified, cercanía, estados, dev
      ↓
Fase 3
  llamadas, canales, extras, Postgres
```

- No implementar mensajes antes de auth y sesión.
- No implementar SSE antes de la sesión XMPP.
- No implementar grupos antes de contactos y mensajes.
- No implementar catálogo antes del cliente HTTP y manejo de errores.
- No implementar llamadas antes de validar TURN.
- No implementar Postgres en v1.

## 7. Prioridad dentro de cada fase

1. Lo que desbloquea otras tareas.
2. Lo que evita pérdida de datos.
3. Lo que evita errores crudos.
4. Lo que mejora la experiencia.
5. Lo estético.

## 8. Definición de “fase terminada”

- Código mergeado.
- Tests unitarios y E2E de los flujos nuevos.
- Sin `any` nuevos.
- Sin `console.log`.
- Sin secretos.
- Documentación actualizada.
- Desplegado en Render.
- Probado en Chrome y móvil.
- Sin regresiones en fases anteriores.
- Checklist de `20-checklists.md` actualizada.

## 9. Qué no se hace en ninguna fase

- Multiusuario.
- Pagos.
- Analítica.
- Push del servidor.
- Cifrado propio.
- Modificar la APK.
- Evitar la suspensión de Render con pings.
- Guardar mensajes en el backend.
- Exponer el token al navegador.
- Simular módulos no disponibles.

## 10. Estimación relativa

No se promete tiempo; solo complejidad:

| Fase | Complejidad | Motivo |
|---|---|---|
| 0 | Media | Auth, cookies, CORS, deploy |
| 1 | Alta | Mensajería, SSE, IndexedDB, multimedia |
| 2 | Alta | Muchos módulos y degradación |
| 3 | Muy alta | WebRTC y servicios no verificados |

- La fase 1 es la más crítica; no acelerarla a costa de la consistencia.
- La fase 2 es la más amplia; se puede dividir en 2A (datos/ajustes) y 2B (módulos).
- La fase 3 es condicional; no bloquea la aceptación de v1.

## 11. Criterio de parada

Detenerse y preguntar al propietario si:

- un endpoint real no coincide con `07-contratos-api.md`;
- un protobuf no está reconstruido;
- una operación devuelve un error no documentado;
- hay que añadir una dependencia;
- hay que cambiar una decisión de arquitectura;
- hay que tocar `apk/` o la infraestructura de ToDus.
