# Módulos pendientes — ToDus Web

> Documento de trabajo para la IA implementadora.
> Propósito: listar **todo lo que falta** para considerar la aplicación completa, con un checklist por módulo y por punto, y con instrucciones detalladas de implementación, pruebas y aceptación.
>
> **Regla principal:** cada vez que se termine y verifique un punto, marcarlo con `[x]`. Cuando **todos** los puntos de un módulo estén en `[x]`, marcar también el módulo con `[x]`. No marcar por intención: solo cuando esté implementado, probado y comprobado.

## Estado del documento

- Fecha de creación: 2026-12-23
- Repositorio local de trabajo: `C:\Users\pc_4\Documents\todus-web-deploy`
- Repositorio GitHub: `https://github.com/michel3000006/todus-web`
- Frontend: `investigacion/todus_web/frontend`
- Backend/BFF: `investigacion/todus_gateway`
- Documentación de referencia: `docs/todus-web/`, `docs/proyecto/PROGRESO.md`, `docs/kkk/limitaciones.md`
- URL frontend Render: `https://todus-web-kz3o.onrender.com`
- URL API Render: `https://todus-web-api.onrender.com`
- Estado general: **la aplicación NO está completa**. La documentación marca la Fase 2 como cerrada, pero el código real todavía tiene placeholders, módulos sin conectar y funciones críticas sin implementar.

## REGLAS OBLIGATORIAS PARA LA IA IMPLEMENTADORA

### 1. Prohibido subir cambios a GitHub sin autorización

- **NO ejecutar `git push`**, ni `git push --force`, ni abrir Pull Requests, ni crear tags, ni hacer merge, ni disparar despliegues en Render, salvo que el usuario lo autorice de forma explícita.
- Publicar en `main` en este proyecto puede activar el **auto-deploy de Render**; por tanto, un push también cuenta como despliegue y requiere autorización.
- Si se necesita autorización, pedirla antes de hacer nada remoto. No interpretar silencios como permiso.
- Está permitido trabajar localmente, editar archivos y ejecutar pruebas sin autorización.
- Los commits locales solo se hacen si el usuario los pide o autoriza expresamente. Si se crean commits locales, **no hacer push**.
- Nunca guardar tokens, contraseñas, cookies ni secretos en el repositorio, en capturas, en logs ni en este documento.

### 2. Obligación de actualizar este checklist

- Al terminar cada punto, cambiar su casilla de `[ ]` a `[x]`.
- Al terminar el último punto pendiente de un módulo, cambiar también la casilla del módulo a `[x]`.
- Si un punto no se pudo completar o quedó bloqueado, dejarlo en `[ ]` y anotar el motivo en la sección **Notas de la IA implementadora**.
- No marcar un punto solo porque el código fue escrito: marcarlo cuando compile, pase lint/typecheck/tests y se haya verificado funcionalmente según los criterios de aceptación.
- Al final de cada sesión de trabajo, revisar este documento y actualizar los checkboxes correspondientes.
- Mantener las casillas de los módulos sincronizadas: un módulo no puede estar `[x]` si tiene algún subpunto `[ ]`.

### 3. Reglas técnicas del proyecto

- **No simular funciones no disponibles de ToDus.** Si una API externa no responde o no está reconstruida, mostrar un estado explícito de “no disponible”, no datos falsos ni botones que no hacen nada.
- El token de ToDus **nunca** llega al navegador; todo pasa por el BFF con cookie `HttpOnly` + CSRF.
- No exponer errores crudos de ToDus en la UI: mapear a mensajes en español.
- Respetar los feature flags (`TODUS_WEB_FEATURES` y `web/features.py`). Si una función no está validada, mantener su flag apagado.
- No añadir dependencias nuevas sin justificarlo y sin revisar si ya existe una utilidad en el proyecto.
- No tocar `investigacion/apk/` salvo que el usuario lo pida explícitamente.
- Mantener el estilo existente: React + TypeScript estricto + Vite + Tailwind 4 + Zustand + TanStack Query + IndexedDB; backend FastAPI + Pydantic + tests pytest.
- Seguir el diseño existente de componentes UI, repositorios, API clients y manejo de errores.
- Cuidar accesibilidad: botones con `aria-label` cuando corresponda, foco visible, navegación por teclado, estados de carga/error/vacío.
- Cuidar rendimiento: virtualización donde ya se usa, no recargar listas completas innecesariamente, no bloquear la UI.

## Protocolo de trabajo recomendado

1. Leer este módulo y las secciones de documentación enlazadas.
2. Inspeccionar los archivos actuales antes de editar.
3. Implementar por pasos pequeños, backend primero cuando aplique, luego frontend.
4. Ejecutar las comprobaciones indicadas en cada módulo.
5. Verificar manualmente el flujo en navegador cuando sea posible.
6. Marcar los puntos completados en este documento.
7. Anotar decisiones, bloqueos y evidencia en **Notas de la IA implementadora**.
8. Si el usuario autorizó publicar, hacerlo solo con las credenciales que él indique, sin mostrarlas ni guardarlas en el repo.

## Comandos de verificación del proyecto

Frontend (desde `investigacion/todus_web/frontend`):

```bash
npm run lint
npm run typecheck
npm test
npm run build
```

Backend (desde `investigacion`):

```bash
python -m ruff check todus_gateway
python -m mypy --ignore-missing-imports todus_gateway
python -m pytest todus_gateway/tests
```

> Nota: verificar qué tests existen realmente en el repo antes de asumir cobertura. Si faltan, el Módulo 19 se encarga de crearlos/restaurarlos.

## Convención de checkboxes

```markdown
- [ ] **MÓDULO N — Nombre del módulo**
  - [ ] N.1 Punto concreto y verificable
  - [ ] N.2 Otro punto concreto y verificable
```

- `[ ]` = pendiente.
- `[x]` = completado y verificado.
- El checkbox del módulo solo se marca `[x]` cuando todos sus subpuntos están `[x]`.

---

## MÓDULOS PENDIENTES

### Módulo 1 — Multimedia de extremo a extremo

- [ ] **MÓDULO 1 — Multimedia (subida, descarga, vista previa y envío)**
  - [ ] 1.1 Crear router backend `/api/v1/media` con `POST /put-url` y `POST /get-url`, autenticado, con CSRF y usando las operaciones reales de S3/ToDus ya investigadas.
  - [ ] 1.2 Definir DTOs estrictos y respuestas normalizadas para URLs prefirmadas, cabeceras y expiración.
  - [ ] 1.3 Implementar cliente frontend de media alineado con el backend real y con manejo de errores mapeados.
  - [ ] 1.4 Implementar validación de tipo/tamaño y límites por categoría (imagen, audio, voz, vídeo, archivo, sticker).
  - [ ] 1.5 Implementar subida directa a S3 con progreso, cancelación, timeout y reintento controlado.
  - [ ] 1.6 Integrar composer multimedia en el chat: seleccionar archivo, drag & drop, pegar, cámara y grabación de voz si el navegador lo permite.
  - [ ] 1.7 Enviar mensajes multimedia por `POST /api/v1/messages/send` con `media_du`, `media_url`, `type` y `caption` correctos.
  - [ ] 1.8 Renderizar imágenes con vista previa y lightbox global; audio/vídeo con reproductor; archivos/PDF con descarga controlada.
  - [ ] 1.9 Implementar descarga y caché local de medios con límite LRU y botón para borrar caché.
  - [ ] 1.10 Usar la preferencia `autoDownloadMedia` en la descarga/renderizado de medios.
  - [ ] 1.11 Soportar multimedia en grupos con el mismo composer y validar el comportamiento real de MUC.
  - [ ] 1.12 Añadir estados de carga, error y reintento visibles en la UI para cada fase (obtener URL, subir, enviar, descargar).
  - [ ] 1.13 Añadir tests backend con operaciones S3 mockeadas y tests frontend de validación/upload/renderizado.
  - [ ] 1.14 Verificar el flujo real con una cuenta ToDus: subir imagen, enviarla, recibirla y descargarla; documentar resultado.

**Situación actual y evidencia**

- `src/lib/media/upload.ts` llama a `/api/v1/media/put-url` y `/api/v1/media/get-url`.
- **No existe** `router_media.py` ni ningún router de media registrado en `main.py`.
- `src/lib/media/validate.ts` y parte de la lógica de subida existen, pero el `ChatPage` enrutado solo envía texto.
- Hay una página duplicada sin usar en `src/pages/chats/[jid]/ChatPage.tsx` con una validación parcial de archivos; no está conectada al router.

**Cómo debe hacerse**

1. Investigar en `investigacion/todus_gateway/iq_catalog.py`, `http_ops.py`, `xmpp_models.py` y `config.py` cómo se obtienen URLs prefirmadas reales de ToDus/S3. No inventar endpoints ni formatos XML.
2. Crear `web/router_media.py` con prefijo `/media`, dependencias de cuenta, rate limit (`rate_limit.check_media` si aplica) y DTOs en `web/dto.py`.
3. Registrar el router en `main.py` dentro de los routers web con prefijo `/api/v1`.
4. Mantener el flujo seguro: el navegador recibe solo la URL prefirmada necesaria; el token ToDus nunca sale del backend.
5. En frontend, revisar que las rutas y campos coincidan exactamente con el DTO del backend; añadir tests de contrato.
6. Ampliar el composer del chat actual (no el archivo duplicado sin usar). Valorar eliminar o redirigir el duplicado al terminar.
7. Guardar en `MessageRecord.metadata` la información necesaria para renderizar (tipo, DU, URL, tamaño, nombre, duración, miniatura si existe) y persistir en IndexedDB.
8. Si S3 falla o una operación no está reconstruida, mostrar `ErrorState`/toast con opción de reintentar; no dejar un mensaje “enviado” falso.

**Criterios de aceptación**

- Se puede adjuntar y enviar al menos una imagen y un archivo desde el chat 1:1.
- La imagen enviada se muestra en el chat y se puede ampliar con el lightbox existente.
- La descarga funciona y respeta el límite de caché.
- Un fallo de S3 no rompe la app y muestra un error en español.
- Los tests nuevos y los existentes pasan.
- La funcionalidad depende de servicios reales; si algún tipo no se puede verificar, queda con estado explícito y documentado.

---

### Módulo 2 — Chat 1:1 completo

- [ ] **MÓDULO 2 — Chat directo completo (outbox, acciones de mensaje, historial y filtros)**
  - [ ] 2.1 Conectar el `ChatPage` enrutado con el outbox real para texto y multimedia.
  - [ ] 2.2 Ampliar `outboxWorker` para soportar todos los tipos de mensaje implementados o rechazarlos explícitamente sin perder el mensaje.
  - [ ] 2.3 Implementar reintento manual/automático y cancelación de mensajes pendientes/fallidos desde la UI.
  - [ ] 2.4 Implementar paginación de historial hacia atrás (más de 100 mensajes) sin duplicados ni saltos.
  - [ ] 2.5 Implementar responder/citar mensaje en frontend y backend (`reply_to_id` real en el envío).
  - [ ] 2.6 Implementar reacciones con emoji si la API real lo permite, con actualización optimista y rollback en error.
  - [ ] 2.7 Implementar menciones y ubicación compartida si están validadas por la API.
  - [ ] 2.8 Implementar copiar texto, borrar para mí y reportar mensaje; editar/borrar para todos solo con flag/desarrollo si se valida.
  - [ ] 2.9 Mostrar remitente, avatar y estado correcto en mensajes entrantes/salientes; estados pendiente/enviado/entregado/leído/fallido.
  - [ ] 2.10 Añadir búsqueda dentro del chat.
  - [ ] 2.11 Añadir galería de medios del chat.
  - [ ] 2.12 Añadir filtros y acciones en la lista de chats: todos, no leídos, favoritos, archivados, silenciados; marcar favorito/archivar/eliminar local.
  - [ ] 2.13 Revisar y corregir acuses de lectura/entrega y su persistencia local.
  - [ ] 2.14 Añadir tests de outbox, paginación, búsqueda, filtros y acciones de mensaje.

**Situación actual y evidencia**

- `src/pages/chats/ChatPage.tsx` actual: texto entrante/saliente, acuses básicos, mute local, historial de 100 mensajes. No usa outbox ni adjuntos.
- `src/pages/chats/[jid]/ChatPage.tsx` es una versión antigua/duplicada no enrutada.
- `src/lib/outbox/worker.ts` existe y se inicia en `App.tsx`, pero el chat enrutado no guarda en outbox.
- `MessageRecord` ya tiene campos para `replyToId`, `forwardedFrom`, `editedAt`, `deletedAt`, `reactions`, `mentions`, `metadata`; parte está sin usar.
- El backend `POST /messages/send` acepta varios tipos y `reply_to_id`, pero el router actual no aplica `reply_to_id` en todos los casos: revisar y corregir.

**Cómo debe hacerse**

1. Unificar en una sola implementación de chat; eliminar la página duplicada o convertirla en wrapper.
2. Guardar primero el mensaje local y el outbox en una transacción lógica; si no hay conexión, dejar `queued`; si hay conexión, `sending` y dejar que el worker/acciones actualicen el estado.
3. El worker debe usar idempotencia (`client_id`), reintentos con backoff, respeto de sesión/conexión y limpieza del outbox solo tras éxito confirmado.
4. Extender el payload del outbox para incluir tipo, cuerpo, metadatos de media, reply y demás campos necesarios.
5. Para historial paginado, usar cursor/offset en `messagesRepo`; al hacer scroll hacia arriba cargar página anterior y conservar el orden.
6. Para `reply_to_id`, primero confirmar el formato real que acepta ToDus; si el BFF no lo usa, implementarlo en backend y agregar test.
7. Para reacciones, comprobar que el mensaje de reacción de ToDus funciona con dos cuentas reales antes de activar la UI; si no funciona, dejar deshabilitado con explicación.
8. Los filtros y acciones de la lista de chats deben persistirse en IndexedDB/localStorage con migración si hace falta.
9. La búsqueda dentro del chat debe consultar el repositorio local filtrando por conversación, con debounce y resaltado opcional.
10. La galería debe listar mensajes con media de esa conversación y reutilizar el lightbox/reproductores del Módulo 1.

**Criterios de aceptación**

- Enviar un mensaje sin conexión lo deja en cola; al volver la conexión se envía sin duplicarse.
- Se puede reintentar y cancelar un mensaje fallido.
- Se puede responder a un mensaje y se ve la cita en la UI.
- El historial de más de 100 mensajes se pagina correctamente.
- Los filtros de la lista de chats funcionan y persisten tras recargar.
- Las acciones no disponibles muestran un mensaje claro y no rompen la UI.
- Tests y typecheck pasan.

---

### Módulo 3 — Chat grupal completo

- [ ] **MÓDULO 3 — Chat grupal**
  - [ ] 3.1 Crear una vista/contexto de chat grupal que no trate el JID del grupo como contacto directo.
  - [ ] 3.2 Mostrar nombre y avatar del grupo y de cada remitente en mensajes entrantes.
  - [ ] 3.3 Integrar el composer completo de texto y multimedia en el chat del grupo.
  - [ ] 3.4 Integrar responder/citar, reacciones, menciones y búsqueda dentro del chat grupal según disponibilidad real.
  - [ ] 3.5 Mostrar en la lista de chats los grupos con nombre, último mensaje, hora, no leídos y silencio local.
  - [ ] 3.6 Implementar galería de medios del grupo.
  - [ ] 3.7 Verificar y manejar acuses/marcadores en grupos; si ToDus no los soporta, mostrar comportamiento controlado.
  - [ ] 3.8 Añadir tests del chat grupal y del renderizado de remitentes.

**Situación actual y evidencia**

- `GroupPage` enlaza a `/chats/{jid}` del grupo; el `ChatPage` actual solo texto, no identifica grupo y no muestra remitentes en los mensajes entrantes.
- Las operaciones de administración de grupos sí existen en `src/pages/groups/*` y `src/hooks/use-groups.ts`.
- El backend soporta grupos (`router_groups.py`), pero hay que validar el envío/recepción de mensajes MUC y multimedia real.

**Cómo debe hacerse**

1. En `ChatPage`, detectar si `contactJid` incluye `@muclight.` o el servicio de grupos para cargar datos con `useGroup`/API de grupos en vez de perfil de contacto.
2. Obtener miembros del grupo y cachear perfiles para resolver `senderJid` a nombre/avatar.
3. Extender `MessageRecord`/render para incluir remitente en mensajes entrantes de grupo.
4. Reutilizar el composer y las acciones del Módulo 1 y 2, con feature flags/errores controlados si algo falla en MUC.
5. En `ChatsPage`, usar el nombre del grupo y avatar correctos; revisar `ConversationSummary` y datos locales.
6. Probar con un grupo real: listar, abrir, enviar texto, enviar imagen (si Módulo 1 está listo), recibir desde otra cuenta y ver remitente.

**Criterios de aceptación**

- Abrir un grupo desde `/groups/:jid` lleva a un chat que muestra el nombre del grupo y los remitentes.
- Se envían y reciben mensajes de texto en el grupo.
- La multimedia funciona si el Módulo 1 está completo; si no, el botón debe mostrar estado no disponible, no fallar en silencio.
- La lista de chats muestra correctamente los grupos.
- Tests pasan y el flujo real está documentado.

---

### Módulo 4 — Enlaces de invitación y unirse a grupos

- [ ] **MÓDULO 4 — Enlaces de grupo (info, unirse y estados no disponibles)**
  - [ ] 4.1 Revalidar el comportamiento real de enlace de invitación y “unirse por enlace” con cuenta autorizada.
  - [ ] 4.2 Implementar o corregir el backend necesario si la API de ToDus permite resolver/crear enlaces.
  - [ ] 4.3 Si no está disponible, deshabilitar claramente el flujo de “Unirse por enlace” con estado explícito y sin errores crudos.
  - [ ] 4.4 Corregir la UI de `GroupInfoTab` para mostrar “sin permiso” cuando corresponda (403) y no ofrecer guardar enlaces falsos.
  - [ ] 4.5 Añadir tests para 403, `ERR_GROUP_LINK_BAD_REQUEST`, timeout y éxito si aplica.
  - [ ] 4.6 Actualizar la matriz de limitaciones con el resultado real.

**Situación actual y evidencia**

- La documentación reporta `forbidden` (403) en enlaces de invitación y `ERR_GROUP_LINK_BAD_REQUEST` al consultar por enlace.
- Existen modales `JoinGroupModal` y lógica en `GroupInfoTab`, pero pueden estar mostrando flujos que la API real no soporta.

**Cómo debe hacerse**

1. Probar con la cuenta real y logs del BFF las operaciones de enlace.
2. Si el servicio devuelve 403/`ERR_GROUP_LINK_BAD_REQUEST`, traducirlo a un mensaje en español y ocultar/deshabilitar la acción correspondiente.
3. No inventar enlaces locales ni simular un grupo local como si fuera unido por enlace.
4. Si en el futuro la API funciona, implementar parsing del enlace, preview de grupo e invitación real con tests.

**Criterios de aceptación**

- Ningún clic en “Unirse por enlace” produce error crudo ni pantalla rota.
- La UI distingue “no tienes permiso” de “no disponible”.
- La matriz de limitaciones refleja el comportamiento real.

---

### Módulo 5 — Contactos

- [ ] **MÓDULO 5 — Contactos (alta, edición local, bloqueo y estados no disponibles)**
  - [ ] 5.1 Implementar edición local de contacto: alias, nombre/notas y favorito, persistida en IndexedDB.
  - [ ] 5.2 Implementar alta/edición/eliminación remota si `roster_write=true` y la API está reconstruida; si no, mostrar estado controlado.
  - [ ] 5.3 No eliminar un contacto local si el servidor falla; mantener consistencia y avisar.
  - [ ] 5.4 Añadir acción de bloquear/desbloquear desde el contacto, respetando `blocks_write` y mostrando el error de ToDus de forma comprensible.
  - [ ] 5.5 Mostrar presencia y última conexión cuando existan; si no llegan, no inventar datos.
  - [ ] 5.6 Manejar versión de roster 502/hash no disponible con estado explícito.
  - [ ] 5.7 Añadir tests de repositorio local, API/errores y UI de contacto.

**Situación actual y evidencia**

- `ContactsPage.tsx` solo lista, busca y abre chat; no permite añadir, editar, eliminar ni marcar favoritos.
- Existe `contactsRepo` local y endpoints backend de contactos, pero `roster_write=false` por defecto y las altas/ediciones remotas no están reconstruidas.
- La pantalla de bloqueos existe en Ajustes (`BlocksPage.tsx`).

**Cómo debe hacerse**

1. Extender el modelo local (`ContactRecord`/schema) con los campos que falten y crear migración de IndexedDB si es necesario.
2. Añadir un modal/pantalla de detalle de contacto con formulario de alias/notas/favorito.
3. Para operaciones remotas, comprobar flag `features.roster_write`; si está apagado, guardar solo local y mostrar aviso de que no se sincroniza con ToDus.
4. Si el backend devuelve error de formato `<item>`, mostrar mensaje controlado y no borrar datos locales.
5. Reutilizar `blocksApi` y `BlocksPage` para la acción de bloqueo desde el contacto.
6. Añadir tests con fake-indexeddb y mocks de API.

**Criterios de aceptación**

- Se puede editar alias/notas/favorito de un contacto y persiste tras recargar.
- Si el servidor rechaza una operación, la UI lo explica y conserva el contacto local.
- Bloquear/desbloquear muestra resultado real o error controlado.
- No hay crashes por roster 502 o campos ausentes.
- Tests pasan.

---

### Módulo 6 — Perfil

- [ ] **MÓDULO 6 — Perfil de usuario**
  - [ ] 6.1 Crear cliente API frontend para `/api/v1/perfil` (GET y PUT).
  - [ ] 6.2 Crear pantalla/sección de perfil con visualización y edición de nombre, bio, alias y foto/avatar.
  - [ ] 6.3 Integrar la actualización con la sesión/Store y refrescar perfiles locales tras guardar.
  - [ ] 6.4 Manejar actualizaciones parciales y errores de ToDus con mensajes claros y sin perder cambios locales.
  - [ ] 6.5 Integrar subida de avatar con el Módulo 1 si la API lo requiere.
  - [ ] 6.6 Añadir tests del cliente API, validación del formulario y flujo de guardado.

**Situación actual y evidencia**

- Existe backend `router_perfil.py` con `GET /perfil`, `PUT /perfil`, dispositivos, reportes y versión.
- No existe `src/lib/api/perfil.ts` ni pantalla de edición de perfil en el frontend.
- `SettingsPage` solo muestra datos de cuenta, sin editar.

**Cómo debe hacerse**

1. Revisar `router_perfil.py` y `dto.py` para conocer los campos exactos permitidos por el backend.
2. Crear `src/lib/api/perfil.ts` tipado y usar `apiRequest` con CSRF automático.
3. Añadir una tarjeta o página de perfil accesible desde Ajustes/cabecera.
4. Precargar valores actuales desde la sesión; validar longitudes y campos; deshabilitar guardar si no hay cambios.
5. Al guardar, actualizar el store de sesión y sincronizar contactos/perfiles donde corresponda.
6. Si el backend devuelve error controlado, mantener los valores anteriores y mostrar toast/error.
7. Implementar avatar según lo que acepte el backend (URL o subida); no inventar un formato no soportado.

**Criterios de aceptación**

- Se puede ver y editar el perfil y los cambios persisten tras recargar.
- Un error del servidor no deja la UI en estado inconsistente.
- La foto/avatar se actualiza en la UI si el backend lo permite.
- Tests pasan.

---

### Módulo 7 — Reportes

- [ ] **MÓDULO 7 — Reportes de mensajes/contactos**
  - [ ] 7.1 Verificar en ToDus/BFF si existe una operación real para reportar mensajes o contactos; documentarla.
  - [ ] 7.2 Implementar endpoint backend `POST` de reporte si la operación está disponible; si no, devolver estado controlado de no disponible.
  - [ ] 7.3 Crear cliente API frontend de reportes.
  - [ ] 7.4 Añadir acción “Reportar” en mensajes/contactos con selección de motivo, descripción opcional y confirmación.
  - [ ] 7.5 Mostrar estado de éxito/error sin exponer errores crudos.
  - [ ] 7.6 Añadir tests backend y frontend.

**Situación actual y evidencia**

- El backend solo parece exponer lectura de reportes en `router_perfil.py` (`GET` de lista de reportes); no hay endpoint de creación visible ni UI.
- La documentación de aceptación pide “Reportar mensaje”.

**Cómo debe hacerse**

1. Buscar en `iq_catalog.py`, `xmpp_models.py` y el APK/documentación si existe la operación de reporte y sus campos.
2. Si existe, agregar DTO, endpoint `POST`, CSRF, tests y manejo de respuestas.
3. Si no existe o no está reconstruida, no inventar un endpoint falso; mostrar “Reportar no disponible” en la UI y documentarlo.
4. Añadir la acción en el menú contextual del mensaje/contacto solo si está disponible.

**Criterios de aceptación**

- La UI no muestra una acción que no funciona sin explicación.
- Si se implementa, el reporte se envía y se confirma al usuario.
- Tests y documentación actualizados.

---

### Módulo 8 — Cercanía

- [ ] **MÓDULO 8 — Cercanía (nearby)**
  - [ ] 8.1 Crear cliente API frontend para `/api/v1/near` (estado, listar, publicar, ocultar).
  - [ ] 8.2 Reemplazar el placeholder de `NearPage` por la pantalla real de radar/lista.
  - [ ] 8.3 Solicitar permiso de ubicación solo tras acción del usuario y explicar el uso.
  - [ ] 8.4 Publicar ubicación solo mientras la pantalla está abierta; ocultar/borrar al salir o perder visibilidad.
  - [ ] 8.5 Implementar manejo de timeout de 15 s, errores y estados vacío/carga/no disponible.
  - [ ] 8.6 Respetar el flag `features.nearby`; si está apagado mostrar estado explícito.
  - [ ] 8.7 Añadir tests de API/UI y prueba manual con permisos concedidos/denegados.

**Situación actual y evidencia**

- `NearPage.tsx` es un placeholder que dice “Cercanía aún no activada”.
- El backend `router_near.py` tiene listar, publicar y ocultar; el flag `nearby` por defecto es `true`.
- No existe `src/lib/api/near.ts`.

**Cómo debe hacerse**

1. Revisar `router_near.py` y DTOs para los endpoints/campos exactos.
2. Implementar el cliente API y hooks con TanStack Query.
3. En la pantalla, botón explícito para activar ubicación; no pedir permiso al cargar.
4. Usar `navigator.geolocation.getCurrentPosition`/watch solo mientras la pantalla esté visible; limpiar `watchPosition` al desmontar.
5. Mostrar lista/radar con los perfiles que devuelva la API sin inventar distancias si no vienen.
6. Controlar timeout y errores de permisos con mensajes en español.

**Criterios de aceptación**

- Con permiso concedido, se publica y se listan perfiles cercanos reales según API.
- Al salir de la pantalla se deja de compartir ubicación.
- Si se deniega el permiso o hay timeout, se muestra estado controlado.
- Tests pasan.

---

### Módulo 9 — Certified

- [ ] **MÓDULO 9 — Tarjetas certified**
  - [ ] 9.1 Crear cliente API frontend para `/api/v1/certified` (listar, detalle/info, suscribirse, cancelar).
  - [ ] 9.2 Reemplazar el placeholder de `CertifiedPage` por búsqueda/listado y tarjeta de cuenta certificada.
  - [ ] 9.3 Conectar la tarjeta con la ruta `/certified/:uid`, mostrando datos reales y estados de error.
  - [ ] 9.4 Implementar suscribirse/cancelar si la API lo soporta, con actualización optimista y rollback.
  - [ ] 9.5 Manejar host caído/timeout y flag `features.certified` con estado explícito.
  - [ ] 9.6 Añadir tests de API/UI y prueba con `unehabana` o cuenta válida.

**Situación actual y evidencia**

- `CertifiedPage.tsx` es placeholder (“Consulta no disponible todavía”).
- Backend `router_certified.py` tiene listado, búsqueda/info y acciones de suscripción; docs indican que funciona para `unehabana`.
- No existe cliente API frontend de certified.

**Cómo debe hacerse**

1. Revisar `router_certified.py`, DTOs y códigos de error.
2. Implementar `src/lib/api/certified.ts` y hooks.
3. Crear UI con búsqueda por uid/nombre y vista de tarjeta (avatar, nombre, verificación, descripción, estado de suscripción).
4. Añadir botón suscribirse/cancelar con loading y manejo de errores; refrescar tras éxito.
5. Si el host no responde, mostrar estado de error controlado y no cachear resultados vacíos como válidos.

**Criterios de aceptación**

- Se puede buscar/abrir una tarjeta certified real y ver sus datos.
- Suscribirse/cancelar funciona o muestra error controlado según API.
- Si el flag está apagado o el host falla, no hay pantalla rota.
- Tests pasan.

---

### Módulo 10 — Catálogo

- [ ] **MÓDULO 10 — Catálogo (lectura completa y estados reales)**
  - [ ] 10.1 Corregir la carga del detalle de producto para consultar el producto exacto y no buscar solo dentro de los primeros 50.
  - [ ] 10.2 Implementar búsqueda y filtros por tags si la API los soporta.
  - [ ] 10.3 Implementar paginación/carga incremental del catálogo.
  - [ ] 10.4 Revisar y mostrar versión, “mi tienda” y tienda de usuario si los endpoints responden; si no, estados controlados.
  - [ ] 10.5 Quitar o implementar “Añadir al carrito”; no dejar botones sin acción.
  - [ ] 10.6 Implementar solicitar/compartir producto solo si existe operación real en la API.
  - [ ] 10.7 Normalizar campos incompletos (precio, moneda, imagen, owner) sin inventar valores.
  - [ ] 10.8 Mantener `catalog_write=false` y no ofrecer CRUD hasta reconstruir la escritura.
  - [ ] 10.9 Añadir tests de catálogo/detalle/errores.

**Situación actual y evidencia**

- `CatalogPage.tsx` lista 50 productos y tiene estados de carga/error.
- `ProductPage.tsx` llama a `catalogApi.list(50, 0)` y busca el producto por `id` o `todus_id`; es incorrecto y puede no encontrarlo.
- “Añadir al carrito” tiene un `onClick` vacío con comentario.
- Backend `router_catalog.py` es solo lectura básica y `catalog_write=false`.

**Cómo debe hacerse**

1. Revisar `router_catalog.py` y el contrato real para añadir endpoint de detalle por id/todus_id si falta.
2. En frontend, cargar el producto directamente por identificador de ruta; manejar 404/error.
3. Añadir búsqueda local/remota según lo que ofrezca el backend; no asumir filtros inexistentes.
4. Implementar estados “sin versión”, “tienda no disponible”, “precio no indicado” de forma explícita.
5. Eliminar el botón de carrito si no hay backend; si se mantiene como informativo, que no parezca funcional.
6. Añadir tests del detalle y de datos incompletos.

**Criterios de aceptación**

- Abrir `/catalog/:todusId/:productId` muestra el producto correcto o un estado “no encontrado” claro.
- No hay botones que no hagan nada.
- Los datos incompletos no se inventan.
- Tests pasan.

---

### Módulo 11 — Estados

- [ ] **MÓDULO 11 — Estados (lectura, publicación y seguimiento)**
  - [ ] 11.1 Validar con cuenta real el comportamiento de los endpoints de estados y si `status_read`/`status_publish` pueden activarse.
  - [ ] 11.2 Corregir la UI para que cada tarjeta respete su flag y no llame a la API cuando la función está apagada.
  - [ ] 11.3 Corregir “Seguir contactos” para operar sobre un contacto/uid real, no sobre `'me'`.
  - [ ] 11.4 Implementar feed/lectura de estados si la API responde; si no, mantener estado “no disponible” claro.
  - [ ] 11.5 Implementar publicar/borrar estado y seguimiento con errores controlados si se valida.
  - [ ] 11.6 Mostrar datos reales formateados, nunca `JSON.stringify` crudo.
  - [ ] 11.7 Añadir tests de flags, errores y acciones.
  - [ ] 11.8 Configurar flags en Render solo si la funcionalidad está validada y el usuario lo autoriza.

**Situación actual y evidencia**

- `StatusPage.tsx` existe, pero `status_read=false` y `status_publish=false` por defecto.
- La tarjeta “Seguir contactos” no está condicionada por flags y usa `followGet('me')`.
- Backend `router_status.py` tiene endpoints, pero la lectura devuelve 503 según documentación.
- La UI muestra `JSON.stringify(status.status)` en “Mi estado”.

**Cómo debe hacerse**

1. Revisar `router_status.py` y probar con cuenta real todos los endpoints.
2. Gatear cada sección con su flag; si está apagada, mostrar `UnavailableState`.
3. Corregir el flujo de seguimiento para elegir un contacto/uid real; si la API no lo permite, deshabilitarlo.
4. Formatear el estado en tarjeta legible y usar `updated_at` correctamente.
5. No activar flags en producción sin evidencia de que funciona; actualizar `render.yaml` solo si se decide habilitar.

**Criterios de aceptación**

- Con flags apagados, no hay llamadas innecesarias ni errores.
- Con flags validados, publicar/leer/seguir funciona o muestra error controlado.
- No se muestra JSON crudo al usuario.
- Tests pasan.

---

### Módulo 12 — Búsqueda global y en chat

- [ ] **MÓDULO 12 — Búsqueda**
  - [ ] 12.1 Hacer clicables los resultados de `SearchPage` para abrir el chat correspondiente (y resaltar mensaje si aplica).
  - [ ] 12.2 Implementar búsqueda dentro del chat con filtros por remitente, fecha y tipo si es viable.
  - [ ] 12.3 Mejorar búsqueda global local de contactos/conversaciones/mensajes con debounce y paginación/rendimiento.
  - [ ] 12.4 Mostrar vacío claro y estados de carga/error.
  - [ ] 12.5 Añadir tests de búsqueda y navegación de resultados.

**Situación actual y evidencia**

- `SearchPage.tsx` busca contactos/mensajes locales, pero los resultados son `<div>` sin `onClick`; no navegan.
- No hay búsqueda dentro del chat.
- Existe búsqueda local en repositorios (`contactsRepo.search`, `messagesRepo.search`).

**Cómo debe hacerse**

1. Convertir cada resultado en `Link`/botón accesible que navegue a `/chats/{jid}`; si es mensaje, pasar parámetro/hash de mensaje para resaltarlo.
2. Añadir barra de búsqueda dentro de `ChatPage` con filtro sobre mensajes de esa conversación.
3. Si hay filtros por fecha/remitente/tipo, aplicarlos en el repositorio local y documentar limitaciones.
4. Mantener debounce y no bloquear la UI en búsquedas grandes.

**Criterios de aceptación**

- Hacer clic en un contacto o mensaje de la búsqueda abre el chat correcto.
- La búsqueda dentro del chat filtra y limpia correctamente.
- Funciona con teclado y muestra estados vacíos.
- Tests pasan.

---

### Módulo 13 — Ajustes y gestión de datos

- [ ] **MÓDULO 13 — Ajustes y datos locales**
  - [ ] 13.1 Conectar “Reconectar servidor” de `SettingsPage` con `sessionApi.reconnect`, con loading, éxito y error.
  - [ ] 13.2 Implementar exportación completa de datos locales: ajustes, contactos, conversaciones/mensajes, grupos y preferencias relevantes.
  - [ ] 13.3 Implementar importación con validación de versión/esquema, confirmación y opción de reemplazar/mergear.
  - [ ] 13.4 Cargar `autoDownloadMedia` al iniciar y usarlo de verdad en el renderizado de medios.
  - [ ] 13.5 Añadir botón para borrar caché de medios y mostrar uso de almacenamiento actualizado.
  - [ ] 13.6 Corregir “Borrar todos los datos” para borrar IndexedDB completo, cachés y preferencias locales con confirmación fuerte.
  - [ ] 13.7 Revisar el aviso de logout: no borrar datos locales sin preguntar.
  - [ ] 13.8 Añadir tests de export/import/borrado y ajustes.

**Situación actual y evidencia**

- `SettingsPage.tsx`: botón “Reconectar servidor” sin `onClick`.
- Export/import actual solo incluye `settings`, no mensajes ni contactos.
- `autoDownloadMedia` se guarda en DB pero no se carga al montar ni se usa en el chat.
- “Borrar todos los datos” llama a `settingsRepo.reset()` y recarga; revisar si realmente borra todo IndexedDB.
- Existe `getMediaCacheSize`/`pruneMediaCache` sin UI.

**Cómo debe hacerse**

1. Importar `sessionApi` en `SettingsPage` y añadir mutación con estado de carga y toast.
2. Definir formato JSON versionado de exportación con secciones `settings`, `contacts`, `messages`, `groups`, `meta`.
3. Implementar lectura de repositorios IndexedDB para exportar y escritura validada con zod para importar; no importar datos corruptos.
4. Decidir y documentar si importar reemplaza o fusiona; pedir confirmación explícita.
5. Cargar `autoDownloadMedia` en un efecto al montar y compartir la preferencia con el render de medios.
6. Implementar borrado real con `indexedDB.deleteDatabase`/servicio de DB, `caches.delete` y limpieza de localStorage relevante, manteniendo o cerrando sesión de forma clara.

**Criterios de aceptación**

- Reconectar funciona desde Ajustes igual que desde Dashboard.
- Exportar e importar conserva mensajes y contactos.
- El toggle de auto-descarga afecta el comportamiento real.
- Borrar todo deja la app limpia de datos locales.
- Tests pasan.

---

### Módulo 14 — Notificaciones, PWA y offline

- [ ] **MÓDULO 14 — Notificaciones, PWA y offline**
  - [ ] 14.1 Hacer que al pulsar una notificación se abra el chat correspondiente (service worker `notificationclick` o manejo equivalente).
  - [ ] 14.2 Verificar permiso de notificaciones solo tras acción del usuario y persistencia correcta.
  - [ ] 14.3 Implementar push del servidor (VAPID + suscripción web push) si se requiere recibir avisos con la app cerrada; si no se implementa, documentar limitación.
  - [ ] 14.4 Probar PWA offline real: shell, navegación, IndexedDB y outbox tras recarga sin red.
  - [ ] 14.5 Verificar que el service worker no cachea `/api`, que la actualización PWA funciona y que no queda caché obsoleta.
  - [ ] 14.6 Probar multi-pestaña: SSE líder, sincronización de eventos y ausencia de duplicados.
  - [ ] 14.7 Probar badge de no leídos y silencio por chat/grupo.
  - [ ] 14.8 Añadir tests/E2E de estos flujos.

**Situación actual y evidencia**

- Notificaciones locales con `new Notification` mientras la PWA está activa; no hay backend de push.
- PWA con `autoUpdate`, `skipWaiting` y `clientsClaim` configurada y desplegada.
- Outbox existe pero el chat enrutado no lo usa (ver Módulo 2).
- Multi-pestaña/SSE tiene lógica existente en `src/lib/realtime/`; falta verificación end-to-end.

**Cómo debe hacerse**

1. Revisar `src/lib/notifications/index.ts` y el handler del service worker generado por `vite-plugin-pwa`.
2. Añadir `notificationclick` en el custom service worker o usar `injectManifest` si hace falta, con URL de chat en `data`.
3. Para push real, crear endpoint de suscripción en backend, claves VAPID por variables de entorno, almacenamiento de suscripciones (o documentar que no hay persistencia) y manejo de permisos. No hardcodear claves.
4. Probar compilación y funcionamiento offline con Playwright/DevTools.
5. Documentar claramente que sin push del servidor no hay avisos con app cerrada.

**Criterios de aceptación**

- Notificación local abre el chat correcto.
- La app sobrevive offline y reenvía outbox al reconectar sin duplicados.
- El service worker no cachea respuestas API sensibles.
- Multi-pestaña no duplica mensajes.
- Si no hay push, está documentado como limitación.

---

### Módulo 15 — Llamadas (condicional)

- [ ] **MÓDULO 15 — Llamadas de audio/vídeo (solo si TURN es válido)**
  - [ ] 15.1 Validar `/calls/turn` con una cuenta real y confirmar si devuelve credenciales TURN/STUN no vacías y TTL válido.
  - [ ] 15.2 Si TURN está vacío, mantener `calls=false` y `CallsPage` en estado “no disponible” claro; no implementar WebRTC.
  - [ ] 15.3 Si TURN es válido, implementar señalización real necesaria y WebRTC de audio.
  - [ ] 15.4 Implementar vídeo y compartir pantalla solo si el audio está validado.
  - [ ] 15.5 Implementar historial local de llamadas y UI de llamada entrante/saliente/colgada.
  - [ ] 15.6 Añadir tests y prueba real entre dos cuentas.
  - [ ] 15.7 No mostrar botones de llamada cuando el flag está apagado.

**Situación actual y evidencia**

- `CallsPage.tsx` es placeholder.
- Documentación y configuración indican TURN vacío y `calls=false`.
- No hay implementación WebRTC en frontend ni señalización de llamadas en backend.

**Cómo debe hacerse**

1. Primero investigar la operación real de credenciales TURN en el gateway/APK y probar con cuenta real.
2. Si no hay credenciales, cerrar el módulo como “no disponible” con evidencia y no escribir código WebRTC.
3. Si hay credenciales, diseñar señalización (XMPP/IQ o lo que indique ToDus), flujo de permisos de micrófono/cámara y manejo de ICE/TURN.
4. Añadir botón de llamada solo si `features.calls` está activo y el backend confirma TURN.
5. Probar con dos cuentas reales y documentar latencia/calidad/limitaciones.

**Criterios de aceptación**

- No se engaña al usuario con llamadas simuladas.
- Si TURN falla, la pantalla y el botón muestran no disponible.
- Si se implementa, una llamada real de audio funciona entre dos cuentas.
- Tests pasan.

---

### Módulo 16 — Canales (condicional)

- [ ] **MÓDULO 16 — Canales**
  - [ ] 16.1 Confirmar con cuenta real que el servicio de canales responde 503 (“no desplegado”).
  - [ ] 16.2 Mantener `channels=false` y añadir navegación/pantalla de “Canales no disponible” sin simular con grupos.
  - [ ] 16.3 Si el servicio se despliega en el futuro, implementar backend (listar/leer/publicar según API) y frontend completo.
  - [ ] 16.4 Añadir tests y actualizar documentación de limitaciones.

**Situación actual y evidencia**

- `features.py` tiene `channels=false`.
- No hay módulo ni ruta de canales en frontend.
- Documentación dice que el servicio devuelve 503 “no desplegado”.

**Cómo debe hacerse**

1. Verificar endpoint/servicio con logs reales.
2. Mientras no exista, no crear UI funcional falsa; si se desea, mostrar estado informativo en Ajustes/Dashboard.
3. Solo implementar cuando el servicio esté disponible y documentado.

**Criterios de aceptación**

- La app no muestra canales falsos ni errores crudos.
- La limitación está documentada y el flag permanece apagado.

---

### Módulo 17 — Stickers

- [ ] **MÓDULO 17 — Stickers (envío y packs)**
  - [ ] 17.1 Revalidar si el host de packs de stickers responde actualmente.
  - [ ] 17.2 Mantener `sticker_packs=false` y mostrar estado explícito si sigue caído.
  - [ ] 17.3 Implementar envío de stickers por URL si la API de mensajes lo soporta y se valida con cuenta real.
  - [ ] 17.4 Implementar picker de stickers/packs recientes si el host funciona.
  - [ ] 17.5 Añadir tests y documentar limitaciones.

**Situación actual y evidencia**

- Backend `POST /messages/send` acepta `type='sticker'` con `media_du`/`media_url`.
- No hay UI de stickers en el chat.
- Docs indican que `stickers.todus.cu` devuelve `NoSuchKey` y `sticker_packs=false`.

**Cómo debe hacerse**

1. Probar descarga de packs con cuenta real y documentar resultado.
2. Si los packs no funcionan, no construir catálogo; como máximo permitir enviar un sticker por URL si el flujo se valida y se decide exponer.
3. Si funciona, crear API client, caché y picker integrado al composer.
4. Añadir tests de envío y renderizado.

**Criterios de aceptación**

- No hay catálogo vacío engañoso ni errores crudos.
- Si se implementa envío, el sticker se ve en el chat y se envía con el tipo correcto.
- Flag y documentación coherentes.

---

### Módulo 18 — Dispositivos vinculados, versión y releases

- [ ] **MÓDULO 18 — Dispositivos, versión y releases**
  - [ ] 18.1 Revalidar el host/servicio de dispositivos vinculados.
  - [ ] 18.2 Implementar UI de dispositivos (listar/cerrar/vincular) solo si la API responde; si no, mostrar “no disponible” y mantener `linked_devices=false`.
  - [ ] 18.3 Implementar UI de versión/releases usando los endpoints reales existentes, con estado vacío controlado.
  - [ ] 18.4 No inventar enlaces de descarga ni versiones.
  - [ ] 18.5 Añadir tests y actualizar matriz de limitaciones.

**Situación actual y evidencia**

- Backend `router_perfil.py` tiene GET de dispositivos y GET de versión.
- No hay pantalla ni API client frontend para dispositivos/versión.
- Docs indican host S3 de dispositivos sin respuesta y respuestas de versión vacías.

**Cómo debe hacerse**

1. Probar endpoints reales con cuenta real.
2. Crear cliente API y secciones en Ajustes si hay datos reales.
3. Para dispositivos, implementar acciones solo si existen endpoints backend suficientes; si solo hay lectura, no prometer cerrar/vincular.
4. Mostrar “Sin información de versión” cuando corresponda, sin enlaces inventados.

**Criterios de aceptación**

- Ningún dato de dispositivo/versión se inventa.
- Si no está disponible, se explica claramente.
- Si se implementa, los datos mostrados coinciden con la API real.
- Tests pasan.

---

### Módulo 19 — Calidad: tests, CI, E2E, accesibilidad y rendimiento

- [ ] **MÓDULO 19 — Calidad y automatización**
  - [ ] 19.1 Restaurar/crear tests unitarios frontend para módulos críticos (auth, chats, outbox, búsqueda, ajustes, grupos, media).
  - [ ] 19.2 Restaurar/crear tests backend pytest para todos los routers web y casos de error.
  - [ ] 19.3 Añadir workflow de GitHub Actions con lint, typecheck, test y build de frontend; ruff, mypy y pytest de backend; sin secretos ni deploy.
  - [ ] 19.4 Crear pruebas E2E Playwright de flujos clave (login local, chat texto, imagen si Módulo 1, grupo, logout) sin credenciales reales en CI.
  - [ ] 19.5 Ejecutar axe/Lighthouse en rutas principales y corregir problemas de accesibilidad/rendimiento.
  - [ ] 19.6 Verificar que no hay errores de consola en flujos normales y que no hay secretos en el repo.
  - [ ] 19.7 Revisar headers de seguridad (CSP/HSTS/X-Frame-Options según despliegue), cookies, CSRF y CORS.
  - [ ] 19.8 Documentar resultados de pruebas y comandos.

**Situación actual y evidencia**

- El repo desplegado (`todus-web-deploy`) no contiene tests de frontend/backend ni workflows de CI; solo hay tests heredados dentro de `docs/apk`.
- `package.json` define scripts de lint/typecheck/test/build/e2e/coverage.
- Backend tiene estructura de tests en la copia original de desarrollo, pero hay que confirmar qué está realmente en este repo antes de trabajar.

**Cómo debe hacerse**

1. Confirmar con `git ls-files` qué tests existen realmente; recuperar los que falten desde la copia de desarrollo si el usuario lo autoriza, sin copiar secretos ni artefactos.
2. Ejecutar la suite actual y corregir fallos antes de añadir nuevos módulos.
3. Crear tests por módulo a medida que se implementan; no dejar todos para el final.
4. Configurar Actions con caché de npm/pip, versiones fijadas y sin pasos de despliegue.
5. Para Playwright en Windows local, usar el canal/navegador disponible; en CI instalar navegador estándar.
6. Ejecutar Lighthouse móvil y documentar métricas antes/después.

**Criterios de aceptación**

- CI en verde en un PR/push controlado (sin deploy automático no autorizado).
- Cobertura razonable de módulos críticos y casos de error.
- E2E principal pasa localmente/CI.
- Accesibilidad y rendimiento medidos y sin regresiones graves.
- Sin secretos en el repo.

---

### Módulo 20 — Documentación y sincronización con la realidad

- [ ] **MÓDULO 20 — Documentación**
  - [ ] 20.1 Crear un README raíz con descripción, arquitectura, requisitos, instalación local, variables de entorno, comandos y despliegue.
  - [ ] 20.2 Actualizar `PROGRESO.md` para reflejar el estado real (no marcar Fase 2 completa si hay placeholders).
  - [ ] 20.3 Actualizar `17-limitaciones-api.md` y la matriz de disponibilidad con resultados reales.
  - [ ] 20.4 Actualizar `18-criterios-aceptacion.md` y `20-checklists.md` marcando solo lo verificado.
  - [ ] 20.5 Documentar flags de features y su estado en Render.
  - [ ] 20.6 Eliminar o documentar el `ChatPage` duplicado sin usar.
  - [ ] 20.7 Mantener este archivo actualizado y sin secretos.

**Situación actual y evidencia**

- No hay README en la raíz del repo desplegado.
- `PROGRESO.md` marca Fase 2 como terminada aunque `NearPage`, `CertifiedPage`, `CallsPage`, perfil, media y chat completo no cumplen lo esperado.
- Las checklists de aceptación están mayoritariamente sin marcar.
- Existe `src/pages/chats/[jid]/ChatPage.tsx` duplicado y no enrutado.

**Cómo debe hacerse**

1. Escribir el README con base en la estructura real y los comandos que funcionan.
2. Revisar cada afirmación de la documentación contra código y pruebas; corregir exageraciones.
3. Documentar limitaciones externas (TURN, canales, stickers, dispositivos, MAM, enlaces de grupo) sin prometer soporte.
4. Enlazar este archivo desde el README y desde `PROGRESO.md`.

**Criterios de aceptación**

- Un desarrollador nuevo puede levantar el proyecto siguiendo el README.
- La documentación no afirma funciones que no existen sin aclarar su estado.
- No hay secretos en documentación.

---

### Módulo 21 — Despliegue, configuración y validación real

- [ ] **MÓDULO 21 — Despliegue y aceptación final**
  - [ ] 21.1 Definir explícitamente `TODUS_WEB_FEATURES` en Render según lo validado (no dejar flags por defecto ambiguos).
  - [ ] 21.2 Verificar en Render que solo se habilitan módulos realmente implementados y probados.
  - [ ] 21.3 Probar login real con cuenta ToDus usando la contraseña que proporcione el usuario, sin guardarla en el repo.
  - [ ] 21.4 Probar flujo completo: login, sesión, contacto, chat texto, imagen/media, grupo, búsqueda, ajustes, logout y reconexión.
  - [ ] 21.5 Verificar el hash del bundle desplegado y que la PWA se actualiza correctamente.
  - [ ] 21.6 Verificar export/import/borrado y plan de rollback.
  - [ ] 21.7 Documentar limitaciones operativas de Render free (suspensión, sesiones en memoria, un worker).
  - [ ] 21.8 Recorrer `18-criterios-aceptacion.md` completo y marcar solo evidencia real.
  - [ ] 21.9 Pedir autorización explícita al usuario antes de hacer push/despliegue final.

**Situación actual y evidencia**

- `render.yaml` no define `TODUS_WEB_FEATURES`; se usan defaults.
- No se pudo probar el flujo autenticado contra Render porque no se conoce la contraseña real de producción.
- Auto-deploy de Render está activo: cualquier push a `main` despliega.
- Deploy actual verificado en commit `4565a64`, bundle `index-DmYY56lr.js` (estado de ese momento; actualizar al validar).

**Cómo debe hacerse**

1. Hacer una matriz de flags vs módulos implementados/pruebas; configurar `TODUS_WEB_FEATURES` solo con valores validados.
2. Pedir al usuario la contraseña de producción por un medio seguro o que él mismo realice la prueba; nunca pedirla en el repo ni en logs.
3. Ejecutar pruebas reales con dos cuentas si es posible para mensajes/grupos/media.
4. Revisar `/api/v1/health`, logs de Render y Network/DevTools durante las pruebas.
5. Actualizar checklists y documentación con evidencia (fecha, commit, resultado), no suposiciones.
6. Si se autoriza publicar, hacerlo solo después de la aprobación explícita y verificar el despliegue.

**Criterios de aceptación**

- Hay evidencia de flujo real funcionando en producción o de limitaciones documentadas.
- Los flags de producción coinciden con funcionalidades verificadas.
- Todos los checklists reflejan la realidad.
- No se publicó nada sin autorización.

---

## Notas de la IA implementadora

> Dejar aquí decisiones, hallazgos, bloqueos, evidencia de pruebas y autorizaciones.
> **No escribir contraseñas, tokens, cookies ni secretos.**

### Plantilla de nota

- **Fecha:**
- **Módulo/punto:**
- **Qué se hizo:**
- **Archivos modificados:**
- **Pruebas ejecutadas y resultado:**
- **Bloqueos/limitaciones detectadas:**
- **Autorización de push:** no solicitada / solicitada / autorizada por el usuario (indicar fecha y alcance)

### Registro de notas

- _(Añadir nuevas notas debajo de esta línea.)_
- **Fecha:** 2026-12-23
- **Módulo/punto:** 12.1 (parcial), 13.1/13.2/13.3/13.4/13.5/13.6 (parciales), 10.1/10.5 (parciales)
- **Qué se hizo:** Búsqueda global: resultados ahora navegan al chat (`/chats/:jid`) como enlaces accesibles. Ajustes: botón "Reconectar servidor" conectado a `sessionApi.reconnect()` con loading/toast; se carga `autoDownloadMedia` al montar; exportación incluye settings/contactos/mensajes/grupos/outbox (JSON versionado); importación con confirmación e import de settings/contactos/mensajes/grupos (mapeo básico de grupos); botón para borrar caché de medios; borrado total limpia stores IndexedDB, borra DB, borra Cache Storage y limpia local/sessionStorage antes de redirigir a login. Catálogo: detalle de producto ahora busca paginando (hasta 10 páginas, límite 100) en vez de solo los primeros 50; se eliminó el botón falso "Añadir al carrito" y se muestra estado explícito de "no disponible". Se añadió `messagesRepo.getAll()`/`clear()`.
- **Archivos modificados:** `investigacion/todus_web/frontend/src/pages/search/SearchPage.tsx`, `investigacion/todus_web/frontend/src/pages/settings/SettingsPage.tsx`, `investigacion/todus_web/frontend/src/lib/db/repositories/messages.ts`, `investigacion/todus_web/frontend/src/pages/catalog/ProductPage.tsx`, `modulos-pendientes.md`.
- **Pruebas ejecutadas y resultado:** `npm ci` OK. `npx tsc --noEmit` OK. `npm run build` OK (Vite build exitoso). `npm run lint` FALLA por configuración faltante (`eslint.config.*` no existe en este repo; ESLint v9). `npx vitest run` sin archivos de test (estado actual del repo). No se ejecutaron pruebas backend porque la instalación de dependencias falló al compilar `pydantic-core` en Python 3.14 del entorno.
- **Bloqueos/limitaciones detectadas:** No hay config ESLint ni tests en el repo desplegado; faltan muchos módulos backend/frontend (p.ej. router `/media` no existe). No se marcaron checkboxes como completados porque faltan pruebas/validación funcional completa según el propio checklist.
- **Autorización de push:** no solicitada (no se hizo push ni commit).

- **Fecha:** 2026-12-23 (continuación)
- **Módulo/punto:** 1.1 (parcial backend), 10.1/10.5 (parciales), 11.1/11.2/11.3 (parciales), 12.1 (parcial), 13.1-13.6 (parciales), 14.1 (parcial), 15.1/15.2 (parciales), 16.2 (parcial), 17.1 (parcial)
- **Qué se hizo:** Backend: agregado `web/router_media.py` con `POST /api/v1/media/put-url` y `POST /api/v1/media/get-url` (IQ `todus:purl`/`todus:gurl` sobre sesión XMPP, rate limit media, errores BFF); registrado en `main.py`. Frontend: `lib/media/upload.ts` alineado al BFF (`/media/...`, sin cookies en PUT/fetch presignado). Estados: `StatusPage` ahora maneja errores reales con toast, usa UID de cuenta por defecto y muestra contenido/seguimiento de forma más útil; `useStatus` deja propagar errores para UI. Cercanía: `NearPage` implementa compartir ubicación (`geolocation`), `set/hide/list` real contra API y estados de carga/error/sin datos (sin simulación). Certified: `CertifiedPage` lista/busca cuentas y permite suscribir/desuscribir con feedback real (sin endpoint de detalle, se filtra sobre listado paginado). Ajustes: añadida edición básica de perfil (nombre visible) vía `/perfil` y refresco de estado local de sesión. Catálogo: limpieza de UI (enlace real, mensajes de error con `messageForError`). Notificaciones: click en notificación enfoca y navega al chat (`/chats/:jid`) cuando hay tag JID.
- **Archivos modificados:** `investigacion/todus_gateway/web/router_media.py`, `investigacion/todus_gateway/main.py`, `investigacion/todus_web/frontend/src/lib/media/upload.ts`, `investigacion/todus_web/frontend/src/hooks/use-status.ts`, `investigacion/todus_web/frontend/src/pages/status/StatusPage.tsx`, `investigacion/todus_web/frontend/src/pages/near/NearPage.tsx`, `investigacion/todus_web/frontend/src/pages/certified/CertifiedPage.tsx`, `investigacion/todus_web/frontend/src/pages/settings/SettingsPage.tsx`, `investigacion/todus_web/frontend/src/pages/catalog/CatalogPage.tsx`, `investigacion/todus_web/frontend/src/lib/notifications/index.ts`, `investigacion/todus_web/frontend/src/lib/api/near.ts`, `investigacion/todus_web/frontend/src/lib/api/certified.ts`, `investigacion/todus_web/frontend/src/lib/api/profile.ts`, `modulos-pendientes.md`.
- **Pruebas ejecutadas y resultado:** `python -m py_compile` OK en routers backend modificados (`router_media`, `router_near`, `router_certified`, `router_status`, `router_perfil`, `main.py`). Frontend: `npx tsc --noEmit` OK. `npm run build` OK. `npm run lint` sigue fallando por ausencia de `eslint.config.*` (deuda del repo). `npx vitest run` sigue sin tests. No se probaron endpoints nuevos contra ToDus real.
- **Bloqueos/limitaciones detectadas:** No se puede validar funcionalidad real de media/estados/cercanía/certified/perfil sin sesión/servicios ToDus activos. Falta integrar media en el chat (composer/preview/envío con outbox) y soporte de renderizado/descarga de adjuntos; por eso no se marcan checkboxes. Backend deps no instalables en este entorno (Python 3.14 / pydantic-core).
- **Autorización de push:** no solicitada (no se hizo push ni commit).

- **Fecha:** 2026-12-23 (continuación 2)
- **Módulo/punto:** 1.2/1.3/1.4/1.5 (parciales, implementación frontend), 2.2 (parcial por soporte de envío de media en chat enrutado)
- **Qué se hizo:** En `ChatPage` (ruta real `/chats/:jid`) se añadió adjuntar archivo (input + preview para imagen, nombre/tamaño), validación previa (`validateMediaFile`), flujo real de subida multimedia: `getMediaUrls` (BFF) -> `uploadMediaFile` (PUT presignado) -> `messagesApi.send` con `type/media_du/media_url/caption`; se guarda mensaje local con metadata de media y estados `sending/sent/failed`; se añadió render básico de mensajes multimedia y acción para resolver URL de descarga (`/media/get-url`) y abrir archivo. Se extendió `MessageMetadata` local (`media_du/media_url/resolved_get_url`) para persistir referencias.
- **Archivos modificados:** `investigacion/todus_web/frontend/src/pages/chats/ChatPage.tsx`, `investigacion/todus_web/frontend/src/lib/db/schema.ts`, `modulos-pendientes.md`.
- **Pruebas ejecutadas y resultado:** `npx tsc --noEmit` OK. `npm run build` OK (PWA generada). Sin lint config y sin tests en repo; no se probó subida/descarga real contra ToDus/S3.
- **Bloqueos/limitaciones detectadas:** No validado en vivo (requiere cuenta ToDus y backend/S3 funcional). Falta: descarga automática según setting, preview inline segura para audio/video/imagen desde URL resuelta con caché, progreso de subida, integración con outbox/reintentos, paginación y acciones de mensaje (módulo 2), y soporte completo de tipos/edge-cases de ToDus.
- **Autorización de push:** no solicitada (no se hizo push ni commit).

- **Fecha:** 2026-12-23 (continuación 3)
- **Módulo/punto:** 1.2/1.3/1.4/2.2/2.3/2.5/2.6/2.8 (parciales), 19.1 (parcial)
- **Qué se hizo:** Integré el chat enrutado (`/chats/:jid`) con `outbox` para texto y para media (la media se sube por URL prefirmada y luego se encola el envío real por `/messages/send`). Se añadió `outboxWorker` con arranque/parada desde `use-realtime` y botón `kick()` para disparo inmediato. En UI de chat: borradores, paginación local “Cargar mensajes anteriores”, respuesta (reply) con preview, copiar texto, reintentar mensajes fallidos (texto), quitar mensaje local, y mejor render de media (imagen/audio/video al resolver URL; respeta `autoDownloadMedia` para auto-resolver previews). Se eliminó la página duplicada no usada `pages/chats/[jid]/ChatPage.tsx` para evitar confusión con la ruta real.
- **Archivos modificados:** `investigacion/todus_web/frontend/src/pages/chats/ChatPage.tsx`, `investigacion/todus_web/frontend/src/lib/outbox/worker.ts`, `investigacion/todus_web/frontend/src/lib/realtime/use-realtime.ts`, `investigacion/todus_web/frontend/src/lib/db/repositories/outbox.ts`, `investigacion/todus_web/frontend/src/lib/db/schema.ts`, `investigacion/todus_web/frontend/src/lib/media/upload.ts`, `investigacion/todus_web/frontend/src/lib/notifications/index.ts`, `investigacion/todus_gateway/web/router_media.py`, `investigacion/todus_gateway/main.py`, `investigacion/todus_web/frontend/eslint.config.js`, `modulos-pendientes.md` (y otros parciales de módulos 10/11/12/13/15/16 ya presentes en el árbol).
- **Pruebas ejecutadas y resultado:** `npx tsc --noEmit` OK. `npm run lint` OK. `npm run build` OK (PWA). `python -m py_compile` OK en routers backend modificados. Sin tests automatizados en repo (`vitest` no encuentra archivos).
- **Bloqueos/limitaciones detectadas:** No validado funcionalmente contra ToDus/S3 real (requiere sesión y servicios activos). Outbox de media reintenta el envío del mensaje pero no re-sube el archivo si expiró la URL/precondición; falta progreso/cancelación de subida, reintento de upload y manejo de expiración. Faltan acciones completas (reenviar a otro chat, eliminar remoto, reacciones, editar), estados/recibos más detallados en UI, soporte completo de media entrante/render seguro y pruebas reales.
- **Autorización de push:** no solicitada (no se hizo push ni commit).

- **Fecha:** 2026-12-23 (continuación 4)
- **Módulo/punto:** 1.1 (parcial), 2.5 (parcial backend)
- **Qué se hizo:** Corregido `todus_gateway/web/router_messages.py`: ya no llama métodos inexistentes (`send_media/send_location/send_mention/send_reaction`) en `XmppSession`; construye extensiones XMPP mínimas y envía por `send_message`/`send_text`. Se aplica `reply_to_id` (extensión `todus:reply:n`) también en texto/media/ubicación/mención/reacción. Se valida que media incluya `media_du` y `media_url`. Limpieza lint en `router_media.py`.
- **Archivos modificados:** `investigacion/todus_gateway/web/router_messages.py`, `investigacion/todus_gateway/web/router_media.py`, `modulos-pendientes.md`.
- **Pruebas ejecutadas y resultado:** `python -m py_compile investigacion/todus_gateway/web/router_messages.py investigacion/todus_gateway/web/router_media.py investigacion/todus_gateway/main.py` OK. `python -m ruff check todus_gateway/web/router_messages.py todus_gateway/web/router_media.py` OK. Frontend: `npm run lint` OK, `npx tsc --noEmit` OK. No pruebas contra ToDus/S3 real; no tests automatizados.
- **Bloqueos/limitaciones detectadas:** Falta validar formato real de extensiones media/reply en ToDus; sin cuenta/servicio real no se puede confirmar entrega. No se marcaron checkboxes.
- **Autorización de push:** no solicitada (no se hizo push ni commit).
