# 10 — Diseño de interfaz y experiencia

## 1. Principios

1. **Claridad:** una acción principal por pantalla.
2. **Densidad controlada:** mucha información sin ruido.
3. **Rapidez:** teclado en escritorio, una mano en móvil.
4. **Honestidad:** si ToDus no ofrece algo, se dice; no se simula.
5. **Local-first:** la app se siente usable aunque la red falle.
6. **Accesible:** teclado, foco, contraste y lectores de pantalla.
7. **Sin marca ajena:** no usar logos oficiales de ToDus/Etecsa; solo el nombre descriptivo.

## 2. Identidad visual

- Nombre visible: “ToDus Personal”.
- Tono: tranquilo, técnico, cubano; español directo, sin humor forzado.
- Color primario: azul-cian.
- Sin imágenes de stock.
- Avatar por defecto: iniciales sobre color derivado del JID.

### 2.1 Tokens de color

| Token | Claro | Oscuro |
|---|---|---|
| `--bg` | `#f6f8fb` | `#0b1220` |
| `--surface` | `#ffffff` | `#111a2b` |
| `--surface-2` | `#eef3f9` | `#17233a` |
| `--text` | `#0f172a` | `#e8eef7` |
| `--muted` | `#5b6b82` | `#94a3b8` |
| `--border` | `#dbe4ef` | `#22314a` |
| `--primary` | `#0e7490` | `#22d3ee` |
| `--primary-strong` | `#155e75` | `#06b6d4` |
| `--danger` | `#b91c1c` | `#f87171` |
| `--success` | `#15803d` | `#4ade80` |
| `--warning` | `#b45309` | `#fbbf24` |
| `--bubble-in` | `#ffffff` | `#1b2942` |
| `--bubble-out` | `#d9f5fb` | `#0e4f5e` |

Contraste mínimo 4.5:1 en texto normal.

### 2.2 Tipografía

- Fuente: `system-ui, -apple-system, "Segoe UI", Roboto, sans-serif`.
- Tamaños:
  - `xs` 12 px,
  - `sm` 13 px,
  - `base` 15 px,
  - `lg` 17 px,
  - `xl` 20 px,
  - `2xl` 24 px.
- Interlineado 1.45.
- Números tabulares en precios y tiempos.

### 2.3 Espaciado y radios

- Escala 4/8/12/16/24/32.
- Radios: 8 px controles, 12 px tarjetas, 18 px burbujas, 999 px píldoras.
- Sombras suaves solo en elevación (modales, menús).

## 3. Layout

### 3.1 Escritorio ≥ 1024 px

```text
┌──────┬───────────────┬────────────────────────────┐
│ rail │ lista         │ contenido                  │
│ 76px │ 340px         │ flexible                   │
└──────┴───────────────┴────────────────────────────┘
```

- Rail de iconos: Inicio, Chats, Contactos, Grupos, Estados, Catálogo, Cercanía, Ajustes.
- Item activo con fondo `--surface-2` y barra primaria.
- Tooltip a la derecha.
- Lista con búsqueda fija arriba.
- Contenido con header fijo y área scroll.

### 3.2 Tablet 640–1023 px

- Rail 64 px + lista 300 px + contenido.
- El contenido puede superponerse en modo detalle.

### 3.3 Móvil < 640 px

- Una sola columna.
- Barra inferior: Inicio, Chats, Contactos, Grupos, Más.
- “Más” abre una hoja con Estados, Catálogo, Cercanía, Ajustes, Dev.
- Header compacto; botón atrás.
- Composer fijo sobre el teclado (`env(safe-area-inset-bottom)`).

### 3.4 Alturas

- Header 56 px.
- Composer mínimo 56 px, máximo 160 px.
- Barra inferior 64 px + safe area.

## 4. Navegación

| Ruta | Etiqueta | Icono | Visible si |
|---|---|---|---|
| `/` | Inicio | `LayoutDashboard` | siempre |
| `/chats` | Chats | `MessageCircle` | siempre |
| `/contacts` | Contactos | `Users` | siempre |
| `/groups` | Grupos | `UsersRound` | siempre |
| `/status` | Estados | `CircleDot` | siempre (puede estar deshabilitado) |
| `/catalog` | Catálogo | `Store` | siempre |
| `/near` | Cercanía | `Radar` | siempre |
| `/calls` | Llamadas | `Phone` | solo `features.calls` |
| `/settings` | Ajustes | `Settings` | siempre |
| `/dev` | Desarrollo | `Terminal` | `features.dev_console` |

- Módulos no disponibles: se muestran con badge “No disponible” y estado deshabilitado, no se ocultan sin explicación.
- Canales no tienen entrada principal; viven en “Más” si se activan.

## 5. Pantalla de login

### Contenido

- Logo simbólico (burbuja + puntos), no logo oficial.
- Título “ToDus Personal”.
- Texto: “Acceso privado. Solo el propietario puede entrar.”
- Campo Teléfono:
  - prefijo `+53` fijo,
  - 8 dígitos,
  - `inputmode="numeric"`,
  - autocompletar `tel`.
- Campo Contraseña:
  - `type="password"`,
  - botón ojo,
  - autocompletar `current-password`.
- Checkbox “Mantener sesión iniciada”.
- Botón primario “Entrar”.
- Enlace “¿Problemas para entrar?” -> modal con explicación: no hay registro; la contraseña se configura en el servidor.
- Sin “Crear cuenta”, sin “Olvidé mi contraseña” funcional.
- Mensajes de error bajo el formulario, no en alertas.

### Estados

- Enviando: botón con spinner y texto “Entrando…”.
- Error de credenciales: borde rojo y mensaje.
- Error de red: banner “No se pudo conectar. Revisa tu red.”
- Rate limit: “Demasiados intentos. Espera 12 s.”
- ToDus caído: “ToDus no respondió. Intenta más tarde.”

## 5.5 Inicio / Dashboard

- Saludo corto con el nombre o teléfono.
- Tarjetas:
  - estado de conexión (XMPP, SSE, backend),
  - latencia del último ping,
  - contador de contactos,
  - contador de grupos,
  - no leídos,
  - mensajes offline pendientes.
- Acciones rápidas: “Nuevo chat”, “Nuevo grupo”, “Publicar estado” (si flag), “Cercanía”.
- Lista de últimos eventos: mensaje, cambio de sesión, error reciente.
- Botones “Reconectar” y “Ping”.
- Estado de feature flags: chips “Disponible” / “No disponible”.
- Si el backend está despertando, la tarjeta de conexión muestra “Despertando servidor…” y un botón “Reintentar”.
- No mostrar datos inventados si una sección no carga; usar skeletons.

## 6. Lista de chats

### Elementos

- Header “Chats” + botón “Nuevo” (abre selector de contacto).
- Búsqueda por nombre, teléfono, alias o último mensaje.
- Filtros: Todos, No leídos, Grupos.
- Orden: fijados, luego por `updated_at` descendente.
- Item:
  - avatar 44 px,
  - nombre + hora,
  - preview de 1 línea,
  - badge de no leídos,
  - icono de silencio/fijado,
  - estado de envío si es el último saliente.
- Pull-to-refresh en móvil (si es sencillo); si no, botón en menú.
- Empty: “Aún no hay conversaciones. Busca un contacto para empezar.”
- Sin resultados: “No se encontró nada.”

### Interacciones

- Click/tap abre chat.
- Menú contextual (click derecho / long press):
  - Fijar/desfijar,
  - Silenciar,
  - Marcar como leído,
  - Archivar,
  - Vaciar historial local (confirmación).
- No borrar conversación del servidor (no existe esa operación).

## 7. Chat

### 7.1 Header

- Atrás (móvil).
- Avatar, nombre, presencia o “Grupo · 12 miembros”.
- Acciones:
  - Buscar en el chat,
  - Ver info,
  - Llamar (solo si `features.calls`),
  - Menú (silenciar, limpiar, exportar).

### 7.2 Lista de mensajes

- Agrupados por día con separador “Hoy”, “Ayer”, fecha.
- Burbujas:
  - entrantes a la izquierda, salientes a la derecha,
  - máximo 70 % del ancho en escritorio, 82 % en móvil,
  - texto seleccionable,
  - enlaces detectados y clickeables,
  - emojis nativos.
- Metadatos:
  - hora,
  - estado (reloj, check, doble check, doble check azul, error),
  - editado,
  - reenviado.
- Contenido por tipo:
  - imagen: miniatura 220×220, click abre visor;
  - video: miniatura + duración + play;
  - audio/voz: play, barra de progreso, duración;
  - archivo: icono, nombre, tamaño, descargar;
  - sticker: 160×160 sin burbuja;
  - ubicación: mini-mapa estático no disponible; mostrar coordenadas y botón “Abrir en mapas”;
  - reacción: píldora con emoji y contador;
  - sistema: centrado, gris.
- Respuesta: cita arriba de la burbuja; click salta al original.
- Reacciones: barra al hover/long press con 6 emojis; se guardan localmente y se envían.
- Nuevos mensajes: botón flotante “N mensajes nuevos” si el usuario está arriba.
- Carga hacia arriba: 50 por página; spinner solo al llegar al top.
- No autoscroll si el usuario está leyendo arriba.

### 7.3 Composer

- Área de texto autoexpandible, 1–6 líneas.
- Placeholder “Escribe un mensaje”.
- Botones: adjuntar, emoji, enviar.
- Enter envía; Shift+Enter salto de línea; en móvil, botón envía.
- Adjuntar abre menú: Foto, Archivo, Audio, Ubicación.
- Arrastrar y soltar archivos en escritorio.
- Pegar imagen desde el portapapeles.
- Barra de progreso de subida sobre el composer.
- Borrador por conversación en IndexedDB.
- Bloqueo si no hay sesión: “Sin conexión. Se enviará al reconectar.”
- Límite de 16 000 caracteres con contador al acercarse.

### 7.4 Acciones de mensaje

Menú por mensaje:

- Responder.
- Reaccionar.
- Copiar texto.
- Reenviar (si el gateway lo permite; si no, deshabilitado).
- Descargar (adjuntos).
- Marcar como leído (si aplica).
- Eliminar solo local (confirmación).
- Detalles (ID, hora, estado) en dev.

No ofrecer “Eliminar para todos” si el gateway no lo soporta.

### 7.5 Info del chat

- Directo: avatar, nombre, teléfono, ToDus ID, presencia, acciones (bloquear, reportar, silenciar).
- Grupo: nombre, descripción, enlace, miembros, admins, acciones según rol.
- Drawer a la derecha en escritorio; pantalla completa en móvil.

## 8. Contactos

- Búsqueda.
- Secciones: “En ToDus”, “Bloqueados”, “Locales” (si se añaden).
- Item con avatar, nombre, teléfono, presencia.
- Acciones: chatear, llamar (flag), copiar teléfono, bloquear/desbloquear, ver perfil.
- Botón “Añadir contacto” con jid/teléfono.
- Si `roster:update` no funciona: formulario visible pero con aviso “ToDus puede rechazar esta operación”; error claro y opción de reintentar.
- Empty: “Sin contactos. Añade uno o espera a que te agreguen.”

## 9. Grupos

- Lista con avatar, nombre, miembros, último mensaje.
- Botón “Crear grupo”.
- Detalle:
  - header con nombre y acciones,
  - tabs: Chat, Miembros, Info.
- Miembros:
  - avatar, nombre, rol,
  - menú según permisos: promover, degradar, expulsar.
- Admin:
  - editar nombre/tema/foto,
  - enlace de invitación (si funciona),
  - añadir miembros,
  - configuración pública/privada.
- Unirse por enlace: modal con pegar enlace.
- Si una operación no está disponible, deshabilitar con tooltip y explicación.

## 10. Estados

- Tabs: “Mis estados”, “Siguiendo”.
- Composer: texto, fondo, publicar.
- Feed de tarjetas con avatar, nombre, hora, contenido.
- Si `status_read=false`: pantalla “Estados no disponible” con explicación y botón “Reintentar”; no ocultar la sección.
- Si `status_publish=true`: permitir publicar aunque el feed no cargue.
- Visor de estado con progreso y navegación.

## 11. Catálogo

- Grid responsive: 1 col móvil, 2 tablet, 3–4 escritorio.
- Tarjeta: imagen, título, precio, tienda, tags.
- Filtros: búsqueda local, tag.
- Detalle: imagen grande, descripción, precio, botón “Compartir” (si funciona), “Solicitar” (si funciona).
- v1 solo lectura; botones de escritura deshabilitados con “Próximamente”.
- Empty: “Sin productos.”

## 12. Tarjetas certificadas

- Buscador por UID.
- Tarjeta con logo, nombre, descripción, verificado, botón Suscribirse/Dejar de seguir.
- Si la operación falla por host no disponible: banner “No se pudo conectar con el servicio de tarjetas.”
- Historial de búsquedas recientes local.

## 13. Cercanía

- Explicación clara: “Comparte tu ubicación solo mientras esta pantalla está abierta.”
- Botón “Activar cercanía” -> pide permiso de geolocalización.
- Lista de personas cercanas con distancia y última vez.
- Botón “Ocultarme” siempre visible cuando está activo.
- Sin mapa de tiles; visualización radar simple con círculos concéntricos y puntos.
- Si no hay permiso: instrucciones para habilitarlo.
- Si el gateway tarda: skeleton con “Buscando…” y timeout de 15 s.
- No guardar ubicación en IndexedDB salvo último punto propio, con opción de borrar.

## 14. Llamadas

- Si `features.calls=false`: no mostrar entrada; si se navega, pantalla “Llamadas no disponibles” con motivo “TURN no configurado”.
- Si está activo:
  - pantalla de llamada con avatar, nombre, estado, duración.
  - botones silenciar, altavoz, colgar.
  - WebRTC con TURN del BFF.
  - Permisos de micrófono/cámara solo al iniciar.
  - No grabar.
- Audio primero; video en fase posterior.

## 15. Ajustes

Secciones:

1. **Cuenta:** teléfono, JID, ToDus ID, nombre, avatar, cerrar sesión.
2. **Apariencia:** tema, densidad, tamaño de texto.
3. **Notificaciones:** permiso, sonido, vista previa, silenciar todo.
4. **Privacidad:** info, última vez, foto, grupos.
5. **Almacenamiento:** uso de IndexedDB y caché; borrar caché; borrar datos locales (doble confirmación).
6. **Conexión:** estado, ping, reconectar, versión del backend.
7. **Avanzado:** consola dev (si flag), exportar datos, importar datos.
8. **Acerca de:** versión, enlaces, aviso de proyecto personal no oficial.

- Cerrar sesión no borra datos por defecto; ofrecer checkbox “Borrar datos locales”.
- Borrar datos locales requiere escribir “BORRAR”.

## 16. Consola de desarrollo

- Solo `features.dev_console`.
- Tabs: IQ, HTTP, Raw, Eventos, Logs, Métricas.
- Editor de texto monoespaciado; sin resaltado avanzado.
- Botón “Ejecutar” con confirmación si escribe.
- Historial local de 50 comandos.
- Respuesta en panel con copiar y descargar JSON.
- Banner “Las acciones aquí pueden romper la sesión.”
- No mostrar token ni cookie.
- Logs con filtro por nivel y búsqueda.

## 17. Onboarding

Después del primer login:

1. Bienvenida: “Esta app es personal. Los datos viven en este navegador.”
2. Notificaciones: activar o “Ahora no”.
3. Listo: “Tus chats aparecerán aquí.”

- Sin tour largo.
- Se puede omitir.
- Guardar `onboarded` en IndexedDB.

## 18. Estados vacíos, carga y error

### Vacíos

- Ilustración lineal simple (SVG propio).
- Título corto.
- Una frase.
- Acción primaria si existe.

### Carga

- Skeleton con la forma del contenido.
- No spinner de pantalla completa salvo login.
- Nunca dejar el área en blanco.

### Error

- Inline para errores de sección.
- Banner para fallos de conexión.
- Toast para acciones puntuales.
- Pantalla completa solo para 401/500 irrecuperable.

### No disponible

Componente `UnavailableState`:

```text
Icono
Título: “Canales no disponible”
Texto: “ToDus no tiene desplegado este servicio para tu cuenta.”
Botón: “Reintentar”
Enlace: “Ver detalles técnicos” (abre dev si está activo)
```

## 19. Feedback

- Toasts arriba a la derecha en escritorio, abajo en móvil.
- Duración 4 s; errores 8 s; con botón cerrar.
- No usar toasts para errores de formulario.
- Confirmaciones en modal, nunca `confirm()`.
- Sonidos opcionales; apagados por defecto.
- Vibración solo si el usuario la activa.

## 20. Accesibilidad

- Todos los controles con foco visible.
- Icon buttons con `aria-label`.
- Diálogos con `role="dialog"`, `aria-modal`, foco inicial y retorno.
- Lista de mensajes con `aria-live="polite"` solo para el último entrante.
- Atajos:
  - `Ctrl/Cmd+K`: búsqueda global.
  - `Ctrl/Cmd+Enter`: enviar en escritorio (además de Enter).
  - `Esc`: cerrar modal/visor.
  - `Alt+↑/↓`: conversación anterior/siguiente.
- No atrapar Tab.
- Respetar `prefers-reduced-motion`.
- Textos alternativos en imágenes (nombre o “Imagen”).

## 21. Movimiento

- Transiciones 150–200 ms.
- Aparición de mensajes: 120 ms, solo si no hay reduced motion.
- Cambio de ruta: sin animación pesada.
- No animar scroll.
- Skeletons con pulso suave.

## 22. Responsive y safe areas

- `viewport-fit=cover`.
- Padding inferior con `env(safe-area-inset-bottom)`.
- Composer y barra inferior no se solapan con el teclado.
- Modales ocupan 100 % en móvil, máx. 560 px en escritorio.
- Tablas de miembros se convierten en tarjetas en móvil.

## 23. Copy

- Español neutro-cubano, sin regionalismos fuertes.
- Verbos en imperativo: “Enviar”, “Guardar”, “Reintentar”.
- Sin mayúsculas gritadas.
- Errores explican qué pasó y qué hacer.
- No culpar al usuario.
- No prometer funciones que no existen.

## 24. Checklist visual

- [ ] Login claro y sin registro.
- [ ] Layout de 3 columnas en escritorio.
- [ ] Navegación móvil de 4 items + Más.
- [ ] Chat con burbujas, estados y adjuntos.
- [ ] Composer con adjuntos, emoji, borrador y offline.
- [ ] Contactos, grupos, estados, catálogo, certified, cercanía.
- [ ] Pantallas de no disponible para módulos caídos.
- [ ] Ajustes con privacidad y almacenamiento.
- [ ] Tema claro/oscuro/sistema.
- [ ] WCAG AA y teclado.
- [ ] Sin logos oficiales.
