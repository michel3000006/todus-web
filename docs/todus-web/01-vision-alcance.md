# 01 — Visión, alcance y fases

## 1. Producto

**ToDus Web Personal** es una aplicación web instalable (PWA) para que una sola persona use su cuenta ToDus desde el navegador: chats, grupos, contactos, multimedia, cercanía, catálogo, tarjetas certificadas, privacidad y una consola de la API.

No es una red social nueva ni un servicio para terceros. Es una interfaz personal sobre la API real de ToDus, mediada por el gateway FastAPI existente.

## 2. Usuario

- Una sola persona: el propietario.
- Usa uno o varios números ToDus propios.
- Accede desde computadora y móvil.
- No necesita registro de usuarios, roles, organizaciones ni facturación.
- Acepta que la web se despliegue en la URL gratuita de Render y que pueda tardar en despertar.

## 3. Objetivos

1. Login automático: teléfono + contraseña de acceso; el backend obtiene el token y crea la sesión XMPP.
2. Chat 1:1 y grupal con el máximo de tipos de mensaje que permite la API.
3. Contactos, presencia, última conexión, privacidad y bloqueos.
4. Multimedia subida directamente a S3, sin pasar por Render.
5. Funcionar en Render free con memoria y CPU mínimas.
6. Ser local-first: mensajes y contactos guardados en el navegador, sin base de datos obligatoria.
7. Mostrar con claridad qué funciones de ToDus no están desplegadas.
8. Dejar una arquitectura preparada para añadir Postgres en el futuro sin reescribir la UI.

## 4. No objetivos de la versión 1

- Multiusuario, invitaciones, roles o permisos de equipo.
- SaaS, suscripciones, pagos o monetización.
- Canal público, federación con otros servidores o bots.
- Historial remoto completo de mensajes (MAM) si la API no lo expone.
- Llamadas grupales.
- Aplicación nativa Android/iOS.
- Sincronización entre dispositivos en v1 (se deja preparada).
- Cifrado de extremo a extremo propio.
- Analítica de terceros, publicidad o rastreo.
- Edición de la APK ni modificación de la infraestructura de ToDus.

## 5. Restricciones

- Render free: 512 MB de RAM, 0.1 CPU, un solo worker, sin disco persistente, suspensión por inactividad y arranque en frío.
- El navegador no puede abrir XMPP directamente. Todo pasa por el backend.
- El endpoint de token de ToDus no valida contraseña: la contraseña de acceso de la web es la única barrera.
- El token ToDus no debe llegar al navegador.
- La contraseña de acceso se configura en Render y no se versiona.
- La API real tiene módulos no desplegados y hosts S3 no operativos. La UI debe degradar, no romperse.

## 6. Modelo de acceso

Flujo exacto:

1. La web pide **teléfono** (8 dígitos; se normaliza a `53` + 8) y **contraseña de acceso personal**.
2. El backend compara la contraseña con `TODUS_WEB_PASSWORD` en tiempo constante.
3. Si coincide, obtiene el token ToDus y crea la sesión XMPP.
4. El backend emite una cookie de sesión firmada, `HttpOnly`, `Secure`.
5. La web no recibe ni guarda el token ToDus.
6. Mientras la cookie sea válida, la web puede reautenticarse sola con el teléfono tras un reinicio de Render.
7. Si la cookie caduca o se cierra sesión, se vuelve a pedir teléfono y contraseña.

La contraseña de acceso **no es la contraseña de ToDus** (ToDus no usa contraseña real en este flujo). Es una clave privada del propietario.

## 7. Fases

### Fase 0 — Fundaciones

- Repositorio, lint, tipos, tests, CI local.
- Backend BFF: login, cookie, sesión, health, features.
- Frontend shell, login, layout, design tokens, cliente API.
- IndexedDB vacío con migraciones.
- Render blueprint y despliegue de humo.

**Puerta:** login real, cookie, health y shell desplegados; sin token en el navegador.

### Fase 1 — MVP usable

- Dashboard.
- Contactos y roster (listar, hash, presencia, última conexión).
- Chats 1:1: texto, imagen, archivo, audio, voz, vídeo, sticker, ubicación, mención, reacción.
- Historial local, outbox, reintentos, deduplicación.
- Grupos: listar, info, miembros, crear, unirse, salir, añadir, expulsar, promover, degradar, enlace, configuración.
- SSE + sincronización.
- Notificaciones básicas y PWA.

**Puerta:** conversación real de ida y vuelta con texto y al menos una imagen; grupo real listado y mensaje enviado.

### Fase 2 — Producto completo

- Presencia avanzada, privacidad, bloqueos.
- Mensajes offline, acuses, marcadores, edición/borrado por XML crudo si se decide.
- Búsqueda local.
- Ajustes, perfil, dispositivos, reporte.
- Catálogo, tarjetas certificadas, cercanía.
- Estados con feature flag parcial.
- Consola de desarrollador.

**Puerta:** todas las funciones de la matriz están implementadas o marcadas “no disponible” con su mensaje.

### Fase 3 — Llamadas y extras

- WebRTC audio/vídeo con TURN, si las credenciales funcionan.
- Compartir pantalla.
- Mapa de cercanía.
- Exportación/importación avanzada.
- Migración opcional a Postgres (fuera de v1).

## 8. Matriz de disponibilidad

| Área | Estado real | En la web |
|---|---|---|
| Login, sesión, ping, presencia, cierre | Disponible | Fase 0/1 |
| Contactos: listar, hash, presencia, última conexión | Disponible | Fase 1 |
| Roster update/delete | Formato no reconstruido | Fase 2, mostrar error controlado |
| Bloqueos: listar | Disponible | Fase 2 |
| Bloquear/desbloquear | Error con cuenta sin contactos | Fase 2, estado controlado |
| Chats 1:1 texto y multimedia | Disponible | Fase 1 |
| Reacciones, menciones, marcadores | Disponible | Fase 1/2 |
| Editar/borrar/reenviar/GIF/contacto/botones | XML crudo | Fase 2, consola o endpoints avanzados |
| Grupos principales | Disponible | Fase 1 |
| Grupo por enlace | Error en pruebas | Mostrar no disponible |
| Canales | Servicio no desplegado | UI deshabilitada |
| Estados: publicar/borrar/seguir | Catálogo disponible, sin verificación completa | Fase 2, feature flag |
| Estados: leer/seguidores/seguidos | No desplegado | Deshabilitado |
| Cercanía | Disponible, puede ser long-poll | Fase 2 |
| Llamadas TURN | Credenciales vacías en prueba | Fase 3, validar antes |
| Catálogo y tienda | Parcial | Fase 2/3 |
| Tarjetas certificadas | Disponible (`unehabana`) | Fase 2 |
| Stickers packs | Host S3 no operativo | Fase 2, usar URL propia |
| Dispositivos vinculados | Host S3 no operativo | Fase 2, mostrar no disponible |
| Historial remoto | No expuesto | Solo local |
| Push ToDus | Pensado para móvil | Push web propio en fase 2 |

## 9. Métricas de éxito

- Login completo en menos de 10 s con backend caliente; menos de 60 s en cold start.
- Enviar un mensaje de texto en menos de 1 s percibido (optimista).
- Primer render de la shell en menos de 1.5 s en 4G.
- Bundle inicial ≤ 200 KB gzip.
- Cero tokens ToDus en el navegador.
- Cero secretos en el repositorio.
- Cero errores de consola en flujos normales.
- Un usuario puede operar todo el día sin recargar la página.
- Tras reinicio de Render, la web se recupera sin reescribir la contraseña si la cookie sigue válida.

## 10. Supuestos

- El propietario tiene una cuenta ToDus existente y autoriza el uso.
- El propietario configura las variables secretas en Render.
- El gateway existente sigue siendo la fuente de la lógica ToDus.
- El plan free de Render es aceptable para uso personal.
- La API real puede cambiar sin aviso; la app debe degradar.
