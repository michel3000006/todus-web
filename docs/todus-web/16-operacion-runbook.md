# 16 — Operación y runbook

## 1. Modelo operativo

- Aplicación personal; no hay equipo 24/7.
- El propietario es el único operador.
- Render free puede dormir; no se evita la suspensión.
- No hay datos en servidor; el respaldo es local.
- La prioridad es no perder mensajes y no filtrar secretos.

## 2. Rutina semanal

1. Abrir la app y verificar login.
2. Enviar/recibir un mensaje de prueba.
3. Revisar `Ajustes > Conexión` (ping, sesión, versión).
4. Revisar espacio local y caché.
5. Revisar logs de Render por errores 5xx.
6. Revisar `npm audit` y actualizaciones.
7. Confirmar que el backup local reciente existe, si se usa.

## 3. Rutina mensual

1. Exportar datos locales.
2. Revisar dependencias y lockfile.
3. Rotar `TODUS_WEB_SECRET` si hubo sospecha.
4. Revisar límites de Render (horas, build, bandwidth).
5. Probar cold start.
6. Probar reconexión SSE y outbox offline.
7. Revisar funciones no disponibles por si ToDus cambió.

## 4. Health y diagnóstico

### Endpoints

- `GET /api/v1/health` — proceso vivo, features.
- `GET /api/v1/ready` — listo para atender.
- `GET /api/v1/auth/me` — cookie válida.
- `GET /api/v1/session` — estado XMPP.
- `GET /api/v1/dev/metrics` — solo dev.

### Dónde mirar

1. UI: banner de conexión y toasts.
2. Consola del navegador: errores de red/CSP.
3. Render logs: 5xx, timeouts, `request_id`.
4. `/dev/logs` si está habilitado.
5. IndexedDB: tamaño y estado (Ajustes > Almacenamiento).

## 5. Incidentes comunes

### 5.1 La app no carga

1. Abrir `https://todus-web.onrender.com`.
2. Si 404 al refrescar, revisar rewrite `/* -> /index.html`.
3. Si HTML viejo, revisar `Cache-Control` de `index.html`.
4. Si CSP bloquea, revisar consola y `_headers`.
5. Revisar build del static site.

### 5.2 “Despertando servidor…” eterno

1. Abrir `/api/v1/health` en otra pestaña.
2. Esperar 60 s; Render free tarda.
3. Revisar logs del Web Service.
4. Si sigue, reiniciar el servicio en Render.
5. No hacer pings automáticos.

### 5.3 Login 401

1. Verificar teléfono (8/10 dígitos).
2. Verificar contraseña; no se muestra en logs.
3. Revisar `TODUS_WEB_PASSWORD` en Render (sin copiarla).
4. Revisar que la cookie se guarde:
   - `Secure`,
   - `SameSite=None`,
   - CORS exacto,
   - `credentials: include`.
5. Si el navegador bloquea cookies de terceros, usar dominio compartido.

### 5.4 Login 502/503

1. Revisar `/health`.
2. Revisar logs de ToDus/auth.
3. Revisar `TODUS_HTTP_TIMEOUT`.
4. Reintentar; si persiste, esperar.
5. No cambiar contraseña por un fallo de red.

### 5.5 Sesión XMPP caída

1. `GET /session` debe mostrar `offline`/`reconnecting`.
2. Pulsar “Reconectar” en Ajustes.
3. Si falla, logout y login.
4. Revisar `TODUS_XMPP_TIMEOUT` y `TODUS_CONNECT_RETRIES`.
5. Revisar que no haya dos sesiones con el mismo recurso.

### 5.6 SSE no recibe

1. Revisar `/events` en DevTools (Network).
2. Verificar `hello` inicial.
3. Verificar corazón cada 15 s.
4. Si 401 -> login.
5. Si 409 -> resync.
6. Si el proxy corta, reconectar; revisar `X-Accel-Buffering`.
7. Probar en otra pestaña; solo una es líder.

### 5.7 Mensajes no se envían

1. Ver outbox en Ajustes > Almacenamiento.
2. Si `queued`: esperar red.
3. Si `failed` por 4xx: revisar destinatario/formato.
4. Si `sending`: puede estar esperando ACK; no duplicar.
5. Revisar `TODUS_ALLOW_WRITE=true`.
6. Revisar sesión XMPP.
7. Reintentar manualmente.

### 5.8 Multimedia falla

1. `POST /media/put-url` debe devolver URL.
2. Probar `PUT` directo en DevTools.
3. Revisar CORS del bucket S3.
4. Revisar tamaño/tipo.
5. Si el host S3 no opera, mostrar “multimedia no disponible”; no reintentar en bucle.
6. Revisar CSP `connect-src`.

### 5.9 Bloqueo falla

- Es esperado con cuentas sin roster.
- La UI debe mostrar `ok:false` y `ERR_BLOCK_BAD_REQUEST`.
- No tratarlo como error 500.
- No insistir automáticamente.

### 5.10 Grupo sin permiso

- `forbidden` al ver enlace o configurar.
- Mostrar “No eres administrador”.
- No reintentar.

### 5.11 IndexedDB llena/bloqueada

1. Ajustes > Almacenamiento: ver uso.
2. Borrar caché de medios.
3. Exportar datos.
4. Borrar conversaciones antiguas.
5. Si está bloqueada por otra pestaña, cerrar las demás.
6. Último recurso: borrar datos locales (pierde historial).

### 5.12 Reloj/zonas horarias

- Guardar UTC; mostrar local.
- Si las horas se ven mal, revisar zona del sistema.
- No corregir timestamps del servidor.

### 5.13 CORS/CSP

- `403 ORIGIN_FORBIDDEN`: actualizar `TODUS_WEB_ALLOWED_ORIGINS`.
- `CSP` bloquea API: actualizar `connect-src`.
- `CSP` bloquea imágenes: `img-src`.
- `CSP` bloquea worker: `worker-src blob:`.
- Redesplegar el static site tras cambiar `_headers`.

## 6. Rotación de secretos

### Contraseña de acceso

1. Render > Web Service > Environment.
2. Editar `TODUS_WEB_PASSWORD`.
3. Guardar; Render redepliega.
4. Las cookies viejas se invalidan por `pwv`.
5. Iniciar sesión con la nueva.
6. Verificar que no quedó en el repo.

### Secreto de cookies

1. Render > Environment > `TODUS_WEB_SECRET`.
2. Generar uno nuevo.
3. Guardar; se cierran todas las sesiones web.
4. Volver a login; la sesión XMPP se recrea.
5. No requiere cambiar la contraseña.

### Token ToDus

- No se gestiona a mano.
- Si se sospecha filtración, cerrar sesión y volver a entrar.
- No hay endpoint para revocar; el token se descarta al cerrar.

## 7. Despliegue y rollback

1. Merge a la rama principal.
2. Render auto-deploy.
3. Verificar health.
4. Login y mensaje de prueba.
5. Si falla, rollback al commit anterior.
6. Si el fallo es de variables, restaurarlas.
7. Registrar el incidente sin secretos.

## 8. Cambios en ToDus

Si ToDus cambia y algo deja de funcionar:

1. Reproducir con `request_id`.
2. Revisar `17-limitaciones-api.md`.
3. Probar el endpoint en `/dev` si está activo.
4. Comparar con el catálogo del gateway.
5. Si es un cambio de contrato, detenerse y actualizar la spec/ADR.
6. No parchear con suposiciones.

## 9. Respaldos

- Exportar JSON desde Ajustes.
- Guardar fuera del navegador.
- No incluir secretos.
- Probar importación en un perfil limpio.
- Los medios no se exportan por defecto; documentar.
- No hay backup en servidor.

## 10. Privacidad operativa

- No compartir capturas con teléfonos, mensajes o IDs.
- Redactar logs antes de enviarlos.
- No publicar `TODUS_WEB_SECRET`.
- No usar la cuenta para pruebas destructivas.
- No automatizar spam ni scraping.

## 11. Métricas de operación

- Sesiones activas.
- Errores 5xx por hora.
- Latencia de login.
- Reconexiones SSE.
- Outbox pendiente.
- Uso de IndexedDB.
- Uso de caché de medios.
- Errores de subida.
- Llamadas a ToDus fallidas.

## 12. Severidad

| Nivel | Ejemplo | Acción |
|---|---|---|
| Crítica | token expuesto, pérdida de datos | rotar secretos, parar, investigar |
| Alta | login roto, no se envían mensajes | corregir o rollback |
| Media | SSE inestable, un módulo caído | workaround y fix |
| Baja | texto/estilo, orden visual | backlog |

## 13. Contacto y escalado

- Propietario: único contacto.
- Render status: revisar estado del proveedor.
- ToDus: sin soporte formal para esta app.
- No hay SLA.

## 14. Checklist de operación

- [ ] Health 200.
- [ ] Login real funciona.
- [ ] SSE conecta.
- [ ] Outbox vacío o controlado.
- [ ] Sin 5xx recientes.
- [ ] Sin secretos en logs.
- [ ] Caché local bajo control.
- [ ] Backup reciente.
- [ ] Funciones no disponibles siguen mostrando su estado.
- [ ] Coste en free.
