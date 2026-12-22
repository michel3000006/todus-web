# 17 — Limitaciones reales de la API ToDus

Este documento manda sobre cualquier suposición. Si la API cambia, se actualiza aquí y en `19-adr.md`.

## 1. Regla de oro

- Lo que no está desplegado **no se simula**.
- Lo que devuelve error se muestra como estado controlado.
- Lo que no se ha reconstruido no se inventa.
- La UI debe seguir siendo usable aunque un módulo falle.
- Los límites se implementan con feature flags, no con código muerto.

## 2. Matriz de capacidad

| Área | Operación | Estado observado | Impacto | Comportamiento web | Flag | Fase |
|---|---|---|---|---|---|---|
| Auth | Token por teléfono | Funciona | — | Login | — | 0 |
| Auth | Validación de contraseña ToDus | No aplica | La web usa clave propia | — | — | 0 |
| Auth | Check de usuario | Funciona | — | — | — | 0 |
| Sesión | Crear/cerrar/ping/presencia | Funciona | — | — | — | 0/1 |
| Contactos | Listar/hash/presencia | Funciona | — | Lista | — | 1 |
| Contactos | Versión de roster | 502 en pruebas | Sin versión | Mostrar “no disponible” | — | 1 |
| Contactos | Añadir/editar | Formato `<item>` no reconstruido; rechazo | Sin alta | Aviso y error controlado | `roster_write=false` | 2 |
| Contactos | Eliminar | No reconstruido | Sin baja | Aviso | `roster_write=false` | 2 |
| Contactos | toDusId por usuario | `ERR_USER_BAD_REQUEST` | Sin resolver | No disponible | — | 2 |
| Contactos | Info de varios usuarios | `ERR_USER_BAD_REQUEST` | Sin enriquecer | No disponible | — | 2 |
| Contactos | Última conexión | Parcial; depende de IQ | Puede faltar | Mostrar solo si llega | — | 1 |
| Bloqueos | Listar | Funciona | — | Lista | — | 2 |
| Bloqueos | Bloquear/desbloquear | `ERR_BLOCK_BAD_REQUEST` con todas las variantes probadas | No bloquea | `ok:false` + explicación | `blocks_write=true` | 2 |
| Privacidad | Ver/actualizar | Funciona en lo probado | — | Ajustes | — | 2 |
| Mensajes 1:1 | Texto, media, ubicación, mención, reacción | Funciona | — | Composer | — | 1 |
| Mensajes | Responder/citar | Parcial | Puede fallar | Mostrar si el envío falla | — | 2 |
| Mensajes | Reenviar | Parcial | — | Solo si funciona | — | 2 |
| Mensajes | Editar/borrar para todos | XML crudo | No estable | Solo dev o deshabilitado | `raw_messages` | 2 |
| Mensajes | Contacto/GIF/botones/eventos | XML crudo | No estable | Solo dev | `raw_messages` | 2 |
| Mensajes | Historial remoto/MAM | No expuesto | Solo local | No ofrecer remoto | — | — |
| Offline | Listar/ack | Funciona | — | Bandeja offline | — | 1 |
| Grupos | Listar/info/miembros/crear/salir/añadir/expulsar/roles/config | Funciona en lo probado | — | UI de grupos | — | 1 |
| Grupos | Enlace de invitación | `forbidden` (403) en pruebas | Sin enlace | “No eres administrador” o no disponible | — | 1 |
| Grupos | Info por enlace | `ERR_GROUP_LINK_BAD_REQUEST` | Sin unirse por link | No disponible | — | 1 |
| Grupos | Añadir admin | `forbidden` en pruebas | Sin permiso | Mostrar error | — | 2 |
| Canales | Todo | 503 “no desplegado” | Sin canales | Estado no disponible | `channels=false` | 3 |
| Estados | Publicar/borrar/seguir | Catálogo existe; no verificado completo | Parcial | Feature flag | `status_publish` | 2 |
| Estados | Leer/seguidores/seguidos | 503 | Sin feed | Estado no disponible | `status_read=false` | 2 |
| Cercanía | Estado/publicar/ocultar/listar | Funciona; puede ser long-poll | Timeout | Lista/radar | `nearby=true` | 2 |
| Llamadas | TURN | Campos vacíos; `services` vacío | Sin WebRTC | “No disponible” | `calls=false` | 3 |
| Llamadas | Estado | Parcial | — | Solo si TURN válido | `calls=false` | 3 |
| Catálogo | Versión | Error en pruebas | Sin versión | Ocultar | `catalog` | 2 |
| Catálogo | Mi tienda | Falló en pruebas | Sin tienda | Vacío controlado | `catalog` | 2 |
| Catálogo | Producto/búsqueda/tags | Parcial | Datos incompletos | Normalizar o no disponible | `catalog` | 2 |
| Catálogo | Escritura | No reconstruida | Sin CRUD | Solo lectura | `catalog_write=false` | 3 |
| Certified | Info/suscripción | Funciona para `unehabana` | — | Tarjeta | `certified` | 2 |
| Stickers | Enviar con URL | Funciona | — | Sticker | — | 1 |
| Stickers | Packs | Host S3 no responde | Sin catálogo | No disponible | `sticker_packs=false` | 2 |
| Dispositivos | Listar/cerrar/vincular | Host S3 no responde | Sin dispositivos | No disponible | `linked_devices=false` | 2 |
| Releases | Última versión/enlaces | Respuestas vacías | Sin versiones | Mostrar vacío controlado | — | 2 |
| Versión | IQ de actualización | Respuesta vacía | Sin datos | Mostrar “no disponible” | — | 2 |
| Perfil | Actualizar | Parcial | Puede fallar | Aviso | — | 2 |
| Reportes | Reportar mensaje | Funciona | — | Acción | — | 2 |
| Raw | IQ/XML/HTTP | Funciona | Riesgo | Solo dev | `dev_console` | 2 |

“Funciona en lo probado” no equivale a garantía; se revalida antes de cada fase.

## 3. Bloqueos

### Observación

`BlockUserIQ` devuelve `ERR_BLOCK_BAD_REQUEST` con:

- `username`,
- `user`,
- `uid`,
- `todus_id`,
- `todusId`,
- `jid`,
- con y sin `to` distinto.

El roster de la cuenta de prueba no tenía contactos. Es probable que ToDus exija que el usuario esté en el roster, pero no está confirmado.

### Decisión

- Listar bloqueos funciona.
- Bloquear/desbloquear se intenta; si el IQ trae error, el BFF responde 200 con:

```json
{ "ok": false, "code": "ERR_BLOCK_BAD_REQUEST", "message": "ToDus rechazó la operación. Puede que el contacto no esté en tu roster." }
```

- La UI muestra un aviso, no un crash.
- No reintentar automáticamente.
- No crear un endpoint falso de bloqueo local.
- Se puede ofrecer “silenciar localmente” como alternativa, claramente etiquetada como local.

## 4. Roster update/delete

### Observación

- El formato exacto del `<item>` de actualización/borrado no está reconstruido.
- Añadir contacto con `<item>` falló.
- No se debe generar XML a ciegas.

### Decisión

- `PUT/DELETE /contacts` existen pero pueden fallar.
- Devolver `UPSTREAM_ERROR` con `details.reason="ROSTER_UPDATE_UNSUPPORTED"` o el error real.
- La UI muestra “ToDus no aceptó el cambio” y permite reintentar.
- Los contactos locales (alias, notas, favoritos) sí se guardan en IndexedDB.
- No eliminar el contacto de la lista si el servidor falla.

## 5. Estados

- Publicar/borrar/seguir usan el catálogo `status/*`; no hay verificación completa de todos los campos.
- Leer estado, seguidores y seguidos devuelve 503.
- Flags:
  - `status_read=false` por defecto.
  - `status_publish=false` hasta validar.
- La sección existe, pero muestra “Estados no disponible” si el flag está apagado.
- Nunca mostrar un feed vacío como si no hubiera estados; debe decir “no disponible”.

## 6. Canales

- Servicio no desplegado: 503.
- `channels=false` por defecto.
- Endpoints existen para el futuro, pero devuelven 503 con `details.feature="channels"`.
- No crear UI de canales funcional en v1.
- No simular canales con grupos.

## 7. Llamadas

- `GetCredentialsIQ` devolvió campos vacíos y `services` vacío.
- Sin TURN válido no hay WebRTC.
- `calls=false` por defecto.
- Si el flag está apagado, no mostrar botón de llamada.
- Si se navega a `/calls`, mostrar “Llamadas no disponibles: ToDus no entregó credenciales TURN”.
- No implementar llamadas con STUN público como sustituto silencioso; sería engañoso e inseguro.

## 8. Catálogo

- La versión y “mi tienda” fallaron en pruebas.
- Algunas lecturas pueden funcionar; los campos no están todos reconstruidos.
- v1: solo lectura, con normalización best-effort y `raw`.
- `catalog_write=false`; los botones de escritura se muestran deshabilitados.
- Si una lectura falla, mostrar estado vacío controlado, no 500.
- No inventar precios, monedas ni stock.

## 9. Stickers y dispositivos

- Enviar sticker con URL propia funciona.
- Packs y dispositivos dependen de hosts S3 que no respondieron.
- Flags `sticker_packs=false`, `linked_devices=false`.
- Mostrar “no disponible” con explicación.
- No cachear respuestas vacías como si fueran válidas.

## 10. Releases y versión

- `client.lastRelease`, `lastReleaseFromToDus`, `lastBetaFromToDus`, `downloadLink` devolvieron vacío.
- `version/GetUpdateInfoIQ` devolvió vacío.
- La UI muestra “Sin información de versión” y no bloquea.
- No usar enlaces inventados a APKLIS.

## 11. Grupos por enlace

- `GroupGetLinkIQ` devolvió 403 `forbidden`.
- `GroupInfoIQByLink` devolvió `ERR_GROUP_LINK_BAD_REQUEST`.
- Unirse por enlace no es fiable.
- Mostrar “Enlace no disponible” o “No tienes permiso”.
- Añadir miembros por JID sí funciona en lo probado.
- No generar enlaces locales falsos.

## 12. Historial remoto

- No hay MAM expuesto.
- El historial es solo local.
- Al reinstalar/borrar navegador se pierde.
- No prometer “sincronización entre dispositivos”.
- La UI debe explicar “Historial guardado en este navegador”.

## 13. Mensajes avanzados

Solo por XML crudo y sin garantía:

- editar,
- borrar para todos,
- reenviar,
- GIF,
- contacto,
- botones,
- eventos,
- algunas variantes de reply.

Reglas:

- `raw_messages=false` por defecto.
- Solo dev console o ajuste avanzado con confirmación.
- Nunca en la UI principal sin validación.
- Si se envía, el mensaje puede no renderizarse igual en el cliente oficial.

## 14. Errores exactos observados

| Error | Contexto | Tratamiento |
|---|---|---|
| `ERR_BLOCK_BAD_REQUEST` | Bloquear | `ok:false`, aviso |
| `ERR_GROUP_LINK_BAD_REQUEST` | Unirse/info por link | No disponible |
| `ERR_USER_BAD_REQUEST` | toDusId, users-info | No disponible |
| `forbidden` | Enlace de grupo, admin | “Sin permiso” |
| 502 | Roster version | “No disponible” |
| 503 | Status/channels | “No desplegado” |
| Respuesta vacía | TURN, versión, releases | “Sin datos” |
| Timeout | Cercanía, S3 | Reintento controlado |

No mostrar estos strings crudos al usuario final; mapearlos a mensajes en español.

## 15. Cómo revalidar

Antes de habilitar un flag:

1. Ejecutar la prueba live con una cuenta de prueba.
2. Confirmar request y response.
3. Verificar que el cliente oficial muestra el mismo resultado.
4. Documentar fecha y resultado.
5. Actualizar este archivo y `19-adr.md`.
6. Cambiar el flag solo si hay evidencia.

Formato de evidencia:

```text
Fecha:
Endpoint:
Cuenta: A/B (sin teléfono)
Resultado:
Error:
¿Cliente oficial coincide?:
Decisión:
```

## 16. Lo que la IA implementadora no debe hacer

- Inventar campos de protobuf.
- Añadir `<item>` “a ver si funciona”.
- Simular canales, estados o llamadas.
- Ocultar un módulo sin explicación.
- Convertir un error de IQ en 500.
- Reintentar en bucle un error 4xx.
- Parsear HTML de errores de Render.
- Guardar respuestas vacías como datos válidos.
- Prometer historial remoto.
- Usar STUN público para llamadas.
- Cambiar flags en producción sin revalidar.

## 17. Feature flags recomendados

```json
{
  "channels": false,
  "status_read": false,
  "status_publish": false,
  "calls": false,
  "dev_console": false,
  "catalog": true,
  "catalog_write": false,
  "nearby": true,
  "certified": true,
  "sticker_packs": false,
  "linked_devices": false,
  "raw_messages": false,
  "roster_write": false,
  "blocks_write": true
}
```

- `blocks_write=true` permite intentar y mostrar el error controlado.
- `roster_write=false` evita un formulario que casi siempre falla; si se activa, mostrar aviso.
- `catalog=true` solo lectura.
- `status_*` apagados hasta validar.

## 18. Impacto en la aceptación

No se considera fallo de la app:

- Que canales/estados/llamadas/dispositivos/packs no funcionen si la UI lo dice.
- Que el bloqueo devuelva `ERR_BLOCK_BAD_REQUEST` si se muestra claro.
- Que no haya historial remoto si se explica.

Sí se considera fallo:

- Mostrar un error crudo.
- Simular que funcionó.
- Romper la navegación.
- Perder mensajes locales.
- Reintentar indefinidamente.
