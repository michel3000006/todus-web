# 02 — Requisitos funcionales

Convenciones:

- **MUST**: obligatorio para la fase indicada.
- **SHOULD**: esperado; si se omite, documentar por qué.
- **COULD**: opcional, no bloquea.
- Fase: 0, 1, 2 o 3.
- Disponibilidad: D = disponible en la API real; P = parcial; N = no disponible.

## A. Autenticación y cuenta

| ID | Requisito | Prioridad | Fase | Disp. |
|---|---|---|---|---|
| FR-A01 | Formulario de login con teléfono de 8 dígitos y contraseña de acceso. | MUST | 0 | D |
| FR-A02 | Normalizar el teléfono: si empieza por `53` y tiene 10 dígitos, usarlo; si tiene 8, prefijar `53`; si no, error de validación. | MUST | 0 | D |
| FR-A03 | Comparar la contraseña con `TODUS_WEB_PASSWORD` en tiempo constante. | MUST | 0 | D |
| FR-A04 | Rate limit de login por IP y por teléfono. | MUST | 0 | D |
| FR-A05 | Obtener token ToDus y crear sesión XMPP en el backend. | MUST | 0 | D |
| FR-A06 | Emitir cookie `HttpOnly`, `Secure`, firmada; nunca devolver el token. | MUST | 0 | D |
| FR-A07 | Recordar sesión web 30 días si el usuario marca “Recordarme”. | MUST | 0 | D |
| FR-A08 | Reautenticar automáticamente tras reinicio de Render si la cookie es válida. | MUST | 0 | D |
| FR-A09 | Cerrar sesión web y XMPP; limpiar cookie. | MUST | 0 | D |
| FR-A10 | Mostrar el estado de la sesión activa (XMPP, ping, recurso, último error). | SHOULD | 1 | D |
| FR-A11 | Ping XMPP manual y automático. | MUST | 1 | D |
| FR-A12 | Reconexión automática con backoff y estado visible. | MUST | 1 | D |
| FR-A13 | Enviar presencia: online, ausente, no molestar, oculto. | MUST | 1 | D |
| FR-A14 | Ver JID, toDusId y datos de la cuenta. | MUST | 0 | D |
| FR-A15 | Cerrar sesión XMPP sin cerrar la web. | SHOULD | 1 | D |
| FR-A16 | Registrar/reservar cuenta nueva con OTP. | COULD | 3 | P |
| FR-A17 | Recordar solo el teléfono (nunca la contraseña) para comodidad. | SHOULD | 1 | D |
| FR-A18 | Bloqueo local de la web con PIN/WebAuthn. | COULD | 2 | N/A |

## B. Shell, navegación y experiencia

| ID | Requisito | Prioridad | Fase | Disp. |
|---|---|---|---|---|
| FR-B01 | SPA responsive con layout de 3 columnas en escritorio y 1 en móvil. | MUST | 0 | N/A |
| FR-B02 | Navegación: Inicio, Chats, Contactos, Grupos, Cercanía, Catálogo, Ajustes; Consola solo dev. | MUST | 0 | N/A |
| FR-B03 | Tema oscuro y claro; preferencia persistida localmente. | MUST | 0 | N/A |
| FR-B04 | PWA instalable con manifest, iconos y service worker. | MUST | 1 | N/A |
| FR-B05 | Mostrar estado offline/online y cold start del backend. | MUST | 0 | N/A |
| FR-B06 | Atajos de teclado y command palette. | SHOULD | 2 | N/A |
| FR-B07 | Internacionalización con español por defecto. | MUST | 1 | N/A |
| FR-B08 | Accesibilidad WCAG 2.2 AA en flujos principales. | MUST | 1 | N/A |
| FR-B09 | Estados vacíos, carga, error, sin permisos y no disponible en cada pantalla. | MUST | 1 | N/A |
| FR-B10 | Toasts y diálogos de confirmación. | MUST | 0 | N/A |
| FR-B11 | Copia de seguridad/exportación local e importación. | SHOULD | 2 | N/A |
| FR-B12 | Limpiar caché y datos locales. | MUST | 1 | N/A |

## C. Dashboard

| ID | Requisito | Prioridad | Fase | Disp. |
|---|---|---|---|---|
| FR-C01 | Tarjetas de estado: conexión, latencia, sesión, versión. | MUST | 1 | D |
| FR-C02 | Contadores: contactos, grupos, no leídos, mensajes offline. | MUST | 1 | D |
| FR-C03 | Últimos eventos y último error. | SHOULD | 1 | D |
| FR-C04 | Acciones rápidas: nuevo chat, nuevo grupo, publicar estado, cercanía. | SHOULD | 1 | D |
| FR-C05 | Estado de feature flags y módulos no disponibles. | MUST | 1 | N/A |
| FR-C06 | Botón de reconectar y de ping. | MUST | 1 | D |

## D. Contactos y roster

| ID | Requisito | Prioridad | Fase | Disp. |
|---|---|---|---|---|
| FR-D01 | Listar contactos con paginación. | MUST | 1 | D |
| FR-D02 | Ver hash y versión del roster. | MUST | 1 | P |
| FR-D03 | Buscar contactos localmente. | MUST | 1 | N/A |
| FR-D04 | Ver presencia y última conexión. | MUST | 1 | D |
| FR-D05 | Abrir chat o llamada desde un contacto. | MUST | 1 | D |
| FR-D06 | Favoritos, alias y notas locales. | SHOULD | 1 | N/A |
| FR-D07 | Añadir/editar contacto del roster. | SHOULD | 2 | P |
| FR-D08 | Eliminar contacto del roster. | SHOULD | 2 | P |
| FR-D09 | Resolver toDusId por usuario. | SHOULD | 2 | P |
| FR-D10 | Consultar información de varios usuarios. | COULD | 2 | P |
| FR-D11 | Importar/exportar contactos localmente. | COULD | 2 | N/A |
| FR-D12 | Sincronizar el roster al iniciar sesión. | MUST | 1 | D |

## E. Chats individuales

| ID | Requisito | Prioridad | Fase | Disp. |
|---|---|---|---|---|
| FR-E01 | Lista de conversaciones con último mensaje, hora y no leídos. | MUST | 1 | N/A |
| FR-E02 | Filtros: todos, no leídos, favoritos, archivados, silenciados. | MUST | 1 | N/A |
| FR-E03 | Abrir chat por JID, usuario o toDusId. | MUST | 1 | D |
| FR-E04 | Cabecera con presencia, última conexión, toDusId, bloquear, reportar, llamar. | MUST | 1 | D |
| FR-E05 | Enviar texto multilínea. | MUST | 1 | D |
| FR-E06 | Enviar imagen. | MUST | 1 | D |
| FR-E07 | Enviar archivo. | MUST | 1 | D |
| FR-E08 | Enviar audio. | MUST | 1 | D |
| FR-E09 | Enviar nota de voz. | MUST | 1 | D |
| FR-E10 | Enviar vídeo. | MUST | 1 | D |
| FR-E11 | Enviar sticker. | MUST | 1 | D |
| FR-E12 | Enviar ubicación. | MUST | 1 | D |
| FR-E13 | Enviar mención. | MUST | 1 | D |
| FR-E14 | Enviar reacción. | MUST | 1 | D |
| FR-E15 | Enviar respuesta/cita. | SHOULD | 2 | P |
| FR-E16 | Reenviar mensaje. | SHOULD | 2 | P |
| FR-E17 | Editar mensaje. | COULD | 2 | P |
| FR-E18 | Borrar para mí. | MUST | 1 | N/A |
| FR-E19 | Borrar para todos / propietario. | COULD | 2 | P |
| FR-E20 | Enviar contacto, GIF, botones y eventos. | COULD | 2 | P |
| FR-E21 | Estado de envío: pendiente, enviado, entregado, leído. | MUST | 1 | D |
| FR-E22 | Acuse de lectura XEP-0333. | MUST | 1 | D |
| FR-E23 | Marcadores ToDus y `tdack`. | SHOULD | 2 | D |
| FR-E24 | Cola offline y reintentos. | MUST | 1 | N/A |
| FR-E25 | Deduplicar mensajes por ID. | MUST | 1 | N/A |
| FR-E26 | Historial local completo. | MUST | 1 | N/A |
| FR-E27 | Buscar dentro del chat. | MUST | 1 | N/A |
| FR-E28 | Galería de medios del chat. | MUST | 1 | N/A |
| FR-E29 | Descargar, guardar y copiar adjuntos/texto. | MUST | 1 | N/A |
| FR-E30 | Reportar mensaje. | SHOULD | 2 | D |
| FR-E31 | Mensajes offline visibles y confirmables. | MUST | 1 | D |
| FR-E32 | Indentificador de mensaje propio y mapeo al servidor. | MUST | 1 | N/A |
| FR-E33 | Historial remoto/MAM. | COULD | 3 | N |

## F. Acciones de mensaje

| ID | Requisito | Prioridad | Fase | Disp. |
|---|---|---|---|---|
| FR-F01 | Copiar texto. | MUST | 1 | N/A |
| FR-F02 | Reintentar envío fallido. | MUST | 1 | N/A |
| FR-F03 | Cancelar envío pendiente. | SHOULD | 1 | N/A |
| FR-F04 | Responder/citar. | SHOULD | 2 | P |
| FR-F05 | Reenviar a otro chat/grupo. | SHOULD | 2 | P |
| FR-F06 | Reaccionar con emoji. | MUST | 1 | D |
| FR-F07 | Mostrar reacciones y resumen. | MUST | 1 | D |
| FR-F08 | Editar/borrar. | COULD | 2 | P |
| FR-F09 | Marcar leído/no leído localmente. | SHOULD | 1 | N/A |
| FR-F10 | Fijar mensaje localmente. | COULD | 2 | N/A |
| FR-F11 | Reportar. | SHOULD | 2 | D |

## G. Grupos

| ID | Requisito | Prioridad | Fase | Disp. |
|---|---|---|---|---|
| FR-G01 | Listar grupos paginados y enriquecidos. | MUST | 1 | D |
| FR-G02 | Ver información por JID. | MUST | 1 | D |
| FR-G03 | Ver información por enlace. | SHOULD | 1 | P |
| FR-G04 | Ver miembros y roles. | MUST | 1 | D |
| FR-G05 | Crear grupo. | MUST | 1 | D |
| FR-G06 | Unirse por enlace. | MUST | 1 | D |
| FR-G07 | Salir del grupo. | MUST | 1 | D |
| FR-G08 | Añadir miembros. | MUST | 1 | D |
| FR-G09 | Expulsar miembros. | MUST | 1 | D |
| FR-G10 | Promover/degradar administradores. | MUST | 1 | D |
| FR-G11 | Ver/fijar enlace. | MUST | 1 | P |
| FR-G12 | Cambiar configuración (nombre, materia, foto, visibilidad). | MUST | 1 | D |
| FR-G13 | Chat grupal con todos los tipos de mensaje. | MUST | 1 | D |
| FR-G14 | Galería, búsqueda y silencio local. | SHOULD | 1 | N/A |
| FR-G15 | QR del enlace de invitación. | SHOULD | 1 | N/A |
| FR-G16 | Ver eventos de entrada/salida/cambios. | SHOULD | 2 | P |

## H. Canales

| ID | Requisito | Prioridad | Fase | Disp. |
|---|---|---|---|---|
| FR-H01 | Mostrar sección Canales solo si feature flag activo. | SHOULD | 3 | N |
| FR-H02 | Listar mis canales y paginado. | COULD | 3 | N |
| FR-H03 | Info por ID/enlace. | COULD | 3 | N |
| FR-H04 | Crear, publicar, suscribirse, salir. | COULD | 3 | N |
| FR-H05 | Administradores, suscriptores, publicaciones. | COULD | 3 | N |
| FR-H06 | Operaciones de administración. | COULD | 3 | N |
| FR-H07 | Si el flag está apagado, mostrar estado “servicio no desplegado”. | MUST | 1 | N |

## I. Estados / Stories

| ID | Requisito | Prioridad | Fase | Disp. |
|---|---|---|---|---|
| FR-I01 | Publicar estado. | SHOULD | 2 | P |
| FR-I02 | Borrar estado. | SHOULD | 2 | P |
| FR-I03 | Seguir/dejar de seguir. | SHOULD | 2 | P |
| FR-I04 | Info de seguimiento. | COULD | 2 | P |
| FR-I05 | Ver estado, seguidores y seguidos. | COULD | 3 | N |
| FR-I06 | Feed/visor de stories. | COULD | 3 | N |
| FR-I07 | Mostrar no disponible sin romper la UI. | MUST | 1 | N |

## J. Cercanía

| ID | Requisito | Prioridad | Fase | Disp. |
|---|---|---|---|---|
| FR-J01 | Ver estado de cercanía. | MUST | 2 | D |
| FR-J02 | Publicar ubicación lat/lon. | MUST | 2 | D |
| FR-J03 | Ocultar ubicación. | MUST | 2 | D |
| FR-J04 | Listar personas cercanas. | MUST | 2 | D |
| FR-J05 | Manejar long-poll, timeout y reintento. | MUST | 2 | D |
| FR-J06 | Mapa con marcadores. | SHOULD | 3 | N/A |
| FR-J07 | Abrir chat/llamada desde cercanía. | SHOULD | 2 | D |

## K. Llamadas

| ID | Requisito | Prioridad | Fase | Disp. |
|---|---|---|---|---|
| FR-K01 | Obtener credenciales TURN. | MUST | 3 | P |
| FR-K02 | Notificar estado de llamada. | MUST | 3 | P |
| FR-K03 | WebRTC audio. | COULD | 3 | P |
| FR-K04 | WebRTC vídeo. | COULD | 3 | P |
| FR-K05 | Compartir pantalla. | COULD | 3 | N/A |
| FR-K06 | Registro local de llamadas. | SHOULD | 3 | N/A |
| FR-K07 | Si TURN viene vacío, mostrar “llamadas no disponibles”. | MUST | 3 | P |

## L. Multimedia y S3

| ID | Requisito | Prioridad | Fase | Disp. |
|---|---|---|---|---|
| FR-L01 | Pedir URL prefirmada de subida. | MUST | 1 | D |
| FR-L02 | Pedir URL de descarga. | MUST | 1 | D |
| FR-L03 | Subir directo a S3 con progreso. | MUST | 1 | D |
| FR-L04 | Descargar y previsualizar. | MUST | 1 | D |
| FR-L05 | Miniaturas y dimensiones. | MUST | 1 | N/A |
| FR-L06 | Grabar voz y capturar foto. | SHOULD | 1 | N/A |
| FR-L07 | Drag & drop y pegar. | MUST | 1 | N/A |
| FR-L08 | Comprimir imágenes. | SHOULD | 1 | N/A |
| FR-L09 | Persistente/temporal y sala. | MUST | 1 | D |
| FR-L10 | Cache local y limpieza. | MUST | 1 | N/A |
| FR-L11 | Chunks para archivos grandes. | COULD | 3 | P |
| FR-L12 | Packs de stickers. | SHOULD | 2 | P |
| FR-L13 | Subir sticker propio. | COULD | 2 | P |

## M. Catálogo y tienda

| ID | Requisito | Prioridad | Fase | Disp. |
|---|---|---|---|---|
| FR-M01 | Ver versión del catálogo. | SHOULD | 2 | D |
| FR-M02 | Mi tienda y tienda de usuario. | SHOULD | 2 | D |
| FR-M03 | Ver producto. | SHOULD | 2 | D |
| FR-M04 | Buscar por etiqueta y ver etiquetas. | SHOULD | 2 | D |
| FR-M05 | Solicitar producto. | SHOULD | 2 | D |
| FR-M06 | Crear/actualizar/borrar producto. | COULD | 3 | P |
| FR-M07 | Compartir producto/catálogo. | SHOULD | 2 | D |
| FR-M08 | Panel de vendedor local. | COULD | 3 | N/A |
| FR-M09 | Buscar packs de stickers. | SHOULD | 2 | P |

## N. Tarjetas certificadas

| ID | Requisito | Prioridad | Fase | Disp. |
|---|---|---|---|---|
| FR-N01 | Ver tarjeta por UID. | MUST | 2 | D |
| FR-N02 | Ver respuesta cruda y error explícito. | SHOULD | 2 | D |
| FR-N03 | Suscribirse/cancelar suscripción. | MUST | 2 | D |
| FR-N04 | Directorio local de tarjetas. | SHOULD | 2 | N/A |

## O. Privacidad y bloqueos

| ID | Requisito | Prioridad | Fase | Disp. |
|---|---|---|---|---|
| FR-O01 | Ver privacidad del perfil. | MUST | 2 | D |
| FR-O02 | Actualizar privacidad del perfil. | MUST | 2 | D |
| FR-O03 | Ver privacidad para grupos. | MUST | 2 | D |
| FR-O04 | Actualizar privacidad para grupos. | MUST | 2 | D |
| FR-O05 | Listar bloqueados. | MUST | 2 | D |
| FR-O06 | Bloquear/desbloquear. | MUST | 2 | P |
| FR-O07 | Mostrar error controlado si el servidor rechaza. | MUST | 2 | P |

## P. Perfil, dispositivos, reportes y versión

| ID | Requisito | Prioridad | Fase | Disp. |
|---|---|---|---|---|
| FR-P01 | Actualizar perfil propio. | SHOULD | 2 | P |
| FR-P02 | Cambiar toDusId. | COULD | 3 | P |
| FR-P03 | Ver dispositivos vinculados. | SHOULD | 2 | N |
| FR-P04 | Cerrar sesión de dispositivo. | COULD | 3 | N |
| FR-P05 | Vincular dispositivo. | COULD | 3 | N |
| FR-P06 | Reportar mensaje. | SHOULD | 2 | D |
| FR-P07 | Ver información de actualización. | SHOULD | 2 | P |
| FR-P08 | Ver releases y enlace APKLIS. | SHOULD | 2 | D |

## Q. Notificaciones

| ID | Requisito | Prioridad | Fase | Disp. |
|---|---|---|---|---|
| FR-Q01 | Centro de notificaciones. | MUST | 1 | N/A |
| FR-Q02 | Badge de no leídos. | MUST | 1 | N/A |
| FR-Q03 | Notificaciones de escritorio. | SHOULD | 2 | N/A |
| FR-Q04 | Silenciar chat/grupo. | MUST | 1 | N/A |
| FR-Q05 | Solo menciones. | SHOULD | 2 | N/A |
| FR-Q06 | Web Push. | COULD | 3 | N/A |
| FR-Q07 | Registrar token de push ToDus. | COULD | 3 | D |
| FR-Q08 | Horario no molestar. | SHOULD | 2 | N/A |
| FR-Q09 | Marcar todo leído. | MUST | 1 | N/A |

## R. Búsqueda

| ID | Requisito | Prioridad | Fase | Disp. |
|---|---|---|---|---|
| FR-R01 | Búsqueda global local. | MUST | 2 | N/A |
| FR-R02 | Búsqueda en chat. | MUST | 1 | N/A |
| FR-R03 | Filtros por remitente/fecha/tipo. | SHOULD | 2 | N/A |
| FR-R04 | Búsqueda de productos/etiquetas. | SHOULD | 2 | D |
| FR-R05 | Búsqueda de packs. | SHOULD | 2 | P |
| FR-R06 | Búsqueda remota de mensajes. | COULD | 3 | N |

## S. Consola de desarrollador

| ID | Requisito | Prioridad | Fase | Disp. |
|---|---|---|---|---|
| FR-S01 | Ver OpenAPI del BFF. | MUST | 2 | N/A |
| FR-S02 | Ver catálogo HTTP e IQ. | SHOULD | 2 | D |
| FR-S03 | Enviar IQ arbitrario. | SHOULD | 2 | D |
| FR-S04 | Enviar XML crudo. | SHOULD | 2 | D |
| FR-S05 | Proxy HTTP genérico. | SHOULD | 2 | D |
| FR-S06 | Ver logs y errores. | SHOULD | 2 | N/A |
| FR-S07 | Ver salud, versión y feature flags. | MUST | 1 | N/A |
| FR-S08 | Consola solo visible con `VITE_ENABLE_DEV=true` y feature flag backend. | MUST | 2 | N/A |

## T. Datos locales y operación

| ID | Requisito | Prioridad | Fase | Disp. |
|---|---|---|---|---|
| FR-T01 | IndexedDB con migraciones. | MUST | 0 | N/A |
| FR-T02 | Exportar/importar datos. | SHOULD | 2 | N/A |
| FR-T03 | Limpiar datos y caché. | MUST | 1 | N/A |
| FR-T04 | Multi-pestaña sin duplicar eventos. | MUST | 1 | N/A |
| FR-T05 | Recuperación tras cold start. | MUST | 0 | N/A |
| FR-T06 | No perder mensajes al cerrar/abrir pestaña. | MUST | 1 | N/A |
| FR-T07 | Indicar fecha/hora local y zona horaria. | MUST | 0 | N/A |
| FR-T08 | Registro local de errores (sin secretos). | SHOULD | 2 | N/A |
