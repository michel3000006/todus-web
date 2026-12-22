# 18 — Criterios de aceptación

## 1. Definición de terminado global

La v1 (fases 0–2) se acepta solo si **todo** lo siguiente es verdadero:

- [ ] La app está desplegada en Render free (static + web service).
- [ ] Login real con teléfono + contraseña funciona.
- [ ] El token ToDus nunca llega al navegador.
- [ ] No hay secretos en el repositorio.
- [ ] `npm run format:check`, `lint`, `typecheck`, `test`, `build` pasan.
- [ ] `ruff check`, `ruff format --check`, `mypy`, `pytest` pasan.
- [ ] El flujo login → contacto → chat → texto → imagen → grupo → logout funciona.
- [ ] SSE entrega mensajes y reconecta.
- [ ] Outbox sobrevive a recarga y offline.
- [ ] Cada módulo no disponible muestra su estado, no un error crudo.
- [ ] Lighthouse móvil ≥ 90 rendimiento, ≥ 95 accesibilidad, ≥ 95 buenas prácticas.
- [ ] Sin errores de consola en flujos normales.
- [ ] La checklist de `20-checklists.md` está completa.
- [ ] `19-adr.md` refleja las decisiones reales.
- [ ] `17-limitaciones-api.md` está actualizado.

## 2. Autenticación y cuenta

| Criterio | Evidencia |
|---|---|
| Teléfono de 8 o 10 dígitos aceptado; otro rechazado | Test unitario + manual |
| Contraseña incorrecta devuelve 401 genérico | Test integración |
| Rate limit funciona | Test integración |
| Cookie `HttpOnly`, `Secure`, `SameSite=None` | DevTools |
| CSRF obligatorio en mutaciones | Test integración |
| Logout cierra XMPP y cookie | Manual |
| Reautenticación tras reinicio de backend | Manual |
| `/auth/me` devuelve cuenta, features y sesión | Test |
| No se guarda contraseña ni token | Revisión de storage |

## 3. Shell y navegación

- [ ] Layout de 3 columnas en escritorio y 1 en móvil.
- [ ] Dashboard con estado real de sesión, contadores y flags.
- [ ] Navegación por teclado.
- [ ] Tema claro/oscuro/sistema persistido.
- [ ] Rutas profundas funcionan tras refresh.
- [ ] 404 propio.
- [ ] Cold start muestra “Despertando servidor…” y reintenta.
- [ ] PWA instalable.
- [ ] Estados vacío/carga/error/no disponible en cada pantalla.
- [ ] Sin logos oficiales.

## 4. Contactos

- [ ] Listar y paginar.
- [ ] Buscar localmente.
- [ ] Ver presencia y última conexión cuando exista.
- [ ] Abrir chat.
- [ ] Hash disponible.
- [ ] Versión: si falla, muestra “no disponible”.
- [ ] Añadir/editar/eliminar: si falla, error controlado; no se pierde el contacto local.
- [ ] Bloqueos listados.
- [ ] Bloquear/desbloquear: `ERR_BLOCK_BAD_REQUEST` se muestra como aviso, no crash.

## 5. Chats 1:1

- [ ] Lista con último mensaje, hora y no leídos.
- [ ] Filtros todos/no leídos/favoritos/archivados/silenciados.
- [ ] Enviar y recibir texto.
- [ ] Enviar imagen, archivo, audio, voz, vídeo, sticker, ubicación, mención, reacción.
- [ ] Responder/citar si está habilitado; si falla, mensaje claro.
- [ ] Copiar texto y descargar adjuntos.
- [ ] Borrar para mí.
- [ ] Estados pendiente/enviado/entregado/leído.
- [ ] Acuse de lectura.
- [ ] Outbox con reintentos y cancelación.
- [ ] Deduplicación.
- [ ] Historial local tras recarga.
- [ ] Buscar en el chat.
- [ ] Galería de medios.
- [ ] Reportar mensaje.

## 6. Mensajes offline y SSE

- [ ] Bandeja offline visible y confirmable.
- [ ] SSE `hello`, eventos, heartbeat.
- [ ] Reconexión con `Last-Event-ID`.
- [ ] `server_instance` distinto -> resync.
- [ ] Gap de `seq` -> `/sync`.
- [ ] `409 RESYNC_REQUIRED` manejado.
- [ ] Sin duplicados.
- [ ] Sin pérdida de outbox.
- [ ] Multi-pestaña: una SSE, todas actualizadas.
- [ ] Cierre de sesión no borra outbox sin avisar.

## 7. Grupos

- [ ] Listar y paginar.
- [ ] Ver info y miembros.
- [ ] Crear.
- [ ] Salir.
- [ ] Añadir miembros.
- [ ] Expulsar.
- [ ] Promover/degradar.
- [ ] Cambiar configuración.
- [ ] Enlace: si 403, “sin permiso”; no crash.
- [ ] Unirse por enlace: si `ERR_GROUP_LINK_BAD_REQUEST`, no disponible.
- [ ] Chat grupal con texto y multimedia.
- [ ] Galería y silencio local.

## 8. Multimedia

- [ ] Pedir URL prefirmada.
- [ ] Subir directo a S3 con progreso.
- [ ] Cancelar subida.
- [ ] Descargar y previsualizar.
- [ ] Miniaturas.
- [ ] Grabar voz y capturar foto si el navegador lo permite.
- [ ] Drag & drop y pegar.
- [ ] Cache local con límite.
- [ ] Borrar caché.
- [ ] Fallo de S3 -> error controlado y reintento.

## 9. Privacidad y bloqueos

- [ ] Ver/actualizar privacidad de perfil.
- [ ] Ver/actualizar privacidad de grupos.
- [ ] Listar bloqueados.
- [ ] Intentar bloquear/desbloquear y mostrar resultado.
- [ ] No simular bloqueo local como si fuera del servidor.

## 10. Estados

- [ ] Sección visible con flags.
- [ ] Si `status_read=false`, estado “no disponible” con explicación.
- [ ] Si `status_publish=true`, publicar funciona o muestra error controlado.
- [ ] Seguir/dejar de seguir.
- [ ] Nunca feed vacío engañoso.

## 11. Catálogo, certified y cercanía

### Catálogo

- [ ] Versión si está disponible.
- [ ] Mi tienda/tienda de usuario si responde.
- [ ] Producto y búsqueda por tag.
- [ ] Solicitar/compartir si funciona.
- [ ] Escritura deshabilitada (`catalog_write=false`).
- [ ] Datos incompletos se muestran como tales; no se inventan.

### Certified

- [ ] Buscar `unehabana`.
- [ ] Ver tarjeta.
- [ ] Suscribirse/cancelar.
- [ ] Error de host controlado.

### Cercanía

- [ ] Ver estado.
- [ ] Publicar ubicación con permiso.
- [ ] Ocultar.
- [ ] Listar personas.
- [ ] Timeout manejado.
- [ ] Sin ubicación en segundo plano.

## 12. Perfil, dispositivos, reportes y versión

- [ ] Editar perfil si funciona; si no, no disponible.
- [ ] Dispositivos: si el host no responde, no disponible.
- [ ] Reportar mensaje.
- [ ] Versión/releases: si vacío, mostrar “sin información”.
- [ ] No enlaces inventados.

## 13. Notificaciones y PWA

- [ ] Permiso solo tras acción.
- [ ] Notificación local con pestaña oculta.
- [ ] Click abre chat.
- [ ] Badge de no leídos.
- [ ] Silenciar chat/grupo.
- [ ] No push del servidor.
- [ ] Service worker no cachea API.
- [ ] Actualización de PWA avisa.

## 14. Búsqueda

- [ ] Búsqueda global de contactos/conversaciones.
- [ ] Búsqueda en chat.
- [ ] Filtros por remitente/fecha/tipo si están implementados.
- [ ] Resultados < 50 ms en 500 contactos.
- [ ] Sin resultados muestra vacío claro.

## 15. Ajustes y datos locales

- [ ] Cuenta y sesión.
- [ ] Apariencia.
- [ ] Notificaciones.
- [ ] Privacidad.
- [ ] Almacenamiento y borrado.
- [ ] Conexión y ping.
- [ ] Exportar/importar.
- [ ] Acerca de / aviso no oficial.
- [ ] Borrar datos requiere confirmación fuerte.
- [ ] Cerrar sesión no borra datos sin preguntar.

## 16. Consola de desarrollador

- [ ] Solo con `VITE_ENABLE_DEV=true` y `features.dev_console=true`.
- [ ] Ver catálogo.
- [ ] Enviar IQ.
- [ ] Enviar XML.
- [ ] Proxy HTTP con allowlist.
- [ ] Ver logs y métricas.
- [ ] Confirmación en acciones peligrosas.
- [ ] Nunca muestra token/cookie.

## 17. Seguridad

- [ ] Sin secretos en repo.
- [ ] `.env*` ignorado.
- [ ] Cookie segura.
- [ ] CSRF.
- [ ] CORS exacto.
- [ ] CSP.
- [ ] Sin `dangerouslySetInnerHTML`.
- [ ] Sin `localStorage` sensible.
- [ ] Rate limit.
- [ ] Logs sin secretos.
- [ ] Token solo backend.
- [ ] HTTPS/HSTS.
- [ ] Dependencias revisadas.
- [ ] Aviso de proyecto no oficial.

## 18. Rendimiento

- [ ] JS inicial ≤ 200 KB gzip.
- [ ] LCP ≤ 2.5 s en 4G.
- [ ] 10 000 mensajes con scroll fluido.
- [ ] 20 eventos/s sin pérdida.
- [ ] Memoria backend ≤ 80 MB con 1000 eventos.
- [ ] Cold start manejado.
- [ ] Sin descargas automáticas > 10 MB.
- [ ] Lighthouse ≥ 90/95/95.

## 19. Calidad y pruebas

- [ ] Unitarias frontend ≥ 75 % líneas.
- [ ] Repositorios/outbox ≥ 90 %.
- [ ] Backend ≥ 80 %.
- [ ] E2E chromium en verde.
- [ ] axe sin violaciones críticas.
- [ ] Pruebas de SSE, outbox y reconexión.
- [ ] Pruebas de errores 4xx/5xx.
- [ ] Pruebas de migración IndexedDB.
- [ ] Sin `any` nuevos.
- [ ] Sin `console.log`.
- [ ] Sin tests sin aserciones.

## 20. Operación y despliegue

- [ ] `render.yaml` correcto.
- [ ] Variables configuradas.
- [ ] Un solo worker.
- [ ] Health 200.
- [ ] Static rewrite funciona.
- [ ] `_headers` y `_redirects` en `dist`.
- [ ] Logs sin secretos.
- [ ] Rollback probado.
- [ ] Rotación de contraseña/secreto documentada.
- [ ] Exportación local probada.
- [ ] Cold start probado.

## 21. Documentación

- [ ] `README.md` enlaza todos los documentos.
- [ ] `07-contratos-api.md` coincide con OpenAPI.
- [ ] `17-limitaciones-api.md` actualizado.
- [ ] `19-adr.md` con decisiones reales.
- [ ] `20-checklists.md` completo.
- [ ] `21-plan-paso-a-paso.md` ejecutable.
- [ ] Sin contraseñas ni tokens en docs.

## 22. Criterios de rechazo

Se rechaza la entrega si:

- Hay un token ToDus en el navegador.
- Hay secretos en el repositorio o logs.
- Se simula un módulo no disponible.
- Un error crudo de ToDus llega al usuario.
- Se pierden mensajes locales al recargar.
- El outbox se duplica.
- SSE no reconecta.
- La app no funciona tras cold start.
- El login no funciona en Render.
- Se añadió una dependencia o pantalla no especificada sin ADR.
- Se modificó `apk/` o la infraestructura de ToDus.
- Se rompió la accesibilidad básica.
- El coste deja de ser free.

## 23. Firma de aceptación

```text
Fecha:
Versión:
Commit:
Desplegado en:
Pruebas ejecutadas:
Incidencias abiertas:
Aceptado por:
Notas:
```

- No incluir secretos.
- Adjuntar solo evidencias redactadas.
