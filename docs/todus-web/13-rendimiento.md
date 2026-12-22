# 13 — Rendimiento y presupuestos

## 1. Objetivos

- App usable en Android de gama media y 4G.
- Shell estática rápida; el backend puede despertar lento.
- Chats fluidos con miles de mensajes.
- Memoria acotada en Render free (512 MB).
- Sin bloqueos de UI por IndexedDB o descargas.

## 2. Presupuestos frontend

| Métrica | Presupuesto |
|---|---|
| JS inicial (gzip) | ≤ 200 KB |
| CSS inicial (gzip) | ≤ 30 KB |
| Chunk de ruta | ≤ 80 KB |
| LCP móvil 4G | ≤ 2.5 s |
| INP | ≤ 200 ms |
| CLS | ≤ 0.1 |
| Lighthouse rendimiento (shell) | ≥ 90 |
| Lighthouse accesibilidad | ≥ 95 |
| Lighthouse buenas prácticas | ≥ 95 |
| Tiempo a interactivo en desktop | ≤ 1.5 s |
| Primera pintura de IndexedDB | ≤ 300 ms |

- Medir con `vite build --mode analyze` y Lighthouse móvil.
- No aceptar regresiones > 10 % sin justificación.

## 3. Presupuestos backend

| Métrica | Presupuesto |
|---|---|
| Memoria con 1 cuenta y 1000 eventos | ≤ 80 MB |
| Memoria pico al subir metadatos | ≤ 120 MB |
| Latencia BFF local (sin ToDus) | ≤ 20 ms p95 |
| Latencia login (sin cold start) | ≤ 3 s p95 |
| Cold start Render free | 30–60 s (informativo) |
| Eventos SSE | ≤ 20/s sostenidos |
| Conexiones SSE | 1 por cuenta |
| Payload JSON | ≤ 256 KB |

- Un solo worker; no multiproceso.
- No cargar adjuntos en memoria.
- Logs en memoria máx. 500 entradas.
- Ring buffer máximo 1000 eventos.

## 4. Arranque del frontend

- `index.html` mínimo; sin scripts inline grandes.
- Precargar solo fuente del sistema (no hay fuentes externas).
- `modulepreload` para el chunk de la ruta inicial solo si es pequeño.
- Lazy loading de:
  - dev console,
  - catálogo,
  - llamadas,
  - estados,
  - ajustes avanzados.
- El login no debe cargar el chat ni IndexedDB pesado; cargar tras autenticar.
- Evitar importar `lucide-react` completo; importar iconos individuales.
- No usar barrel files internos que arrastren todo.
- Tailwind purga clases no usadas.
- Sin polyfills innecesarios.

## 5. Renderizado de listas

- Virtualizar mensajes con `@tanstack/react-virtual`.
- Tamaño estimado inicial 72 px; medir dinámicamente.
- Renderizar 20–30 nodos visibles + overscan 5.
- Contactos: virtualizar si > 100.
- Conversaciones: virtualizar si > 80.
- Miembros de grupo: paginar/virtualizar > 100.
- Imágenes: `loading="lazy"`, `decoding="async"`, dimensiones explícitas.
- Burbujas: `React.memo` por `id`, `updated_at`, `state`.
- No crear handlers nuevos por render en listas; usar delegación.
- No animar entrada de más de 50 mensajes.

## 6. IndexedDB

### Índices obligatorios

- `messages`: `conversation_jid + timestamp`, `client_id`, `stanza_id`.
- `conversations`: `updated_at`, `pinned`.
- `contacts`: `name`, `username`, `jid`.
- `groups`: `updated_at`.
- `outbox`: `next_attempt_at`.
- `media`: `status`, `last_accessed_at`.

### Reglas

- Leer por conversación, nunca `getAll()` global.
- Paginar 50 mensajes.
- Una transacción por evento SSE.
- Batch de escritura al importar/exportar (máx. 200 por transacción).
- No guardar blobs en la misma tienda que mensajes; blobs en Cache Storage.
- Mantener `messages` < 100 000 por cuenta; archivar/exportar si crece.
- Compactar índices al borrar conversación.
- Evitar `put` de objetos grandes; guardar solo metadatos.

### Rendimiento esperado

- 10 000 mensajes en una conversación: abrir últimos 50 < 100 ms.
- 500 contactos: búsqueda < 50 ms.
- 1 000 conversaciones: lista inicial < 150 ms.

## 7. Eventos SSE

- Aplicar eventos en lote si llegan > 10 en 100 ms.
- Agrupar notificaciones de UI con `requestAnimationFrame`.
- No re-renderizar la lista completa; actualizar solo la conversación afectada.
- Debounce de presence 500 ms.
- Limitar cola de eventos del cliente a 500.
- Descartar `heartbeat` para IndexedDB.
- Si el evento es para una conversación no abierta, actualizar solo metadatos y contador.

## 8. Medios

- Subida directa a S3; no proxy.
- Compresión de imágenes en cliente antes de subir:
  - máx. 2048 px lado mayor,
  - calidad 0.82,
  - conservar original si el usuario lo pide.
- Miniaturas 320 px para lista.
- Vídeos: no transcodificar en cliente; subir tal cual.
- Descarga bajo demanda; concurrencia 2.
- Cache Storage máximo 300 MB; LRU.
- No descargar archivos > 10 MB automáticamente.
- Usar `Range` para audio/vídeo si el servidor lo permite.
- `createImageBitmap` para miniaturas locales, con fallback.

## 9. Búsqueda

- Búsqueda de contactos/conversaciones: índice en memoria cargado una vez; actualizar incremental.
- Búsqueda en chat: sobre mensajes cargados (últimos 500) en v1.
- No recorrer toda la base en cada tecla.
- Debounce 200 ms.
- Normalizar acentos con `String.prototype.normalize('NFD')`.
- Sin motor de búsqueda externo.
- Si se necesita historial completo, fase futura con índice local; no en v1.

## 10. Backend

- `asyncio` sin bloquear el event loop.
- I/O bloqueante del gateway en `run_in_threadpool` solo si es inevitable.
- Reutilizar conexiones HTTP del gateway.
- No crear una sesión XMPP por request.
- No mantener más de un event log por cuenta.
- Serializar operaciones XMPP con el lock existente; evitar contención.
- DTOs ligeros; no devolver XML salvo dev.
- Paginar en origen; no cargar todo el roster si el gateway permite límite.
- Cachear en memoria:
  - catálogo de IQs (estático),
  - features,
  - último `/auth/me` por 5 s si no cambia.
- No cachear mensajes.
- Evitar logs por evento SSE.

## 11. Cold start

- Render free suspende el Web Service.
- La shell estática debe cargar y mostrar “Despertando servidor…” en ≤ 1 s.
- Reintentar `/health` con backoff 1, 2, 4, 8, 15 s; máximo 60 s.
- No bloquear el login con un spinner infinito; permitir cancelar.
- No hacer pings automáticos para evitar la suspensión.
- El primer login tras cold start puede tardar; mostrar progreso.

## 12. Caché

- Assets con hash: `immutable`, 1 año.
- `index.html`: `no-cache`.
- `sw.js`: `no-cache`.
- API: `no-store`.
- Medios: Cache Storage, 30 días, LRU 300 MB.
- No cachear respuestas autenticadas en el service worker.
- No usar `localStorage` para caché de datos.

## 13. Service worker

- Precache mínimo: shell, manifest, iconos.
- No precachear rutas de features pesadas.
- `NetworkFirst` para navegación con timeout 3 s.
- `NetworkOnly` para `/api`.
- `CacheFirst` para medios.
- Actualización: preguntar al usuario; no recargar en medio de un mensaje.
- `skipWaiting` tras confirmación.
- Limpiar cachés viejas al activar.

## 14. Imágenes y CSS

- SVG propios para ilustraciones; no imágenes grandes.
- Iconos lucide como SVG inline.
- Evitar sombras/filtros costosos en listas.
- `content-visibility: auto` en secciones largas si no rompe scroll.
- No usar `backdrop-filter` en móvil.
- Tailwind sin clases dinámicas no detectables.
- CSS crítico mínimo; el resto en el bundle.

## 15. Memoria del navegador

- Cerrar visores de medios al salir.
- Revocar `ObjectURL` después de usar.
- Limitar caché en memoria de mensajes a 2 conversaciones.
- No guardar todos los eventos SSE.
- Cancelar descargas al cambiar de chat.
- Liberar `ArrayBuffer` de archivos tras subir.
- En móvil, pausar animaciones al ocultar la pestaña.

## 16. Perfilado

- Lighthouse móvil en cada release.
- Chrome Performance para scroll de 5 000 mensajes.
- Memory snapshot tras 1 h de uso; sin crecimiento continuo.
- `vite --mode analyze` para bundle.
- Medir IndexedDB con `performance.mark`.
- Backend: `time.perf_counter` en rutas y logs de duración.
- `/dev/metrics` para latencias y errores.

## 17. Pruebas de carga

| Escenario | Objetivo |
|---|---|
| 10 000 mensajes en un chat | scroll 60 fps |
| 1 000 conversaciones | lista < 150 ms |
| 500 contactos | búsqueda < 50 ms |
| 20 eventos/s durante 1 min | sin pérdida ni bloqueo |
| Subida de 50 MB | progreso y cancelación |
| 5 pestañas | solo 1 SSE; sin duplicados |
| Backend 1 h activo | memoria estable |
| Cold start | UI informa y reintenta |

## 18. Anti-patrones prohibidos

- Renderizar todos los mensajes sin virtualizar.
- Un `useEffect` por mensaje.
- `JSON.parse(JSON.stringify(...))` en listas grandes.
- Guardar blobs en IndexedDB.
- Polling cada segundo con SSE disponible.
- Descargar todos los medios al abrir.
- Cargar todo el roster en cada render.
- Re-renderizar toda la app por un mensaje.
- Logs por evento.
- Dependencias grandes para una función pequeña.
- `moment`, `lodash` completo, `axios`, `dexie`.
- CSS-in-JS pesado.
- Fuentes externas.

## 19. Criterios de aceptación de rendimiento

- [ ] Bundle inicial ≤ 200 KB gzip.
- [ ] Lighthouse móvil ≥ 90/95/95.
- [ ] 10 000 mensajes con scroll fluido.
- [ ] SSE 20/s sin pérdida.
- [ ] Memoria backend ≤ 80 MB con 1000 eventos.
- [ ] Cold start manejado con UI.
- [ ] Sin descargas automáticas > 10 MB.
- [ ] Service worker no cachea API.
- [ ] Sin secretos en caché.
