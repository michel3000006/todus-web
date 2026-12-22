# 08 — Tiempo real, sincronización y consistencia

## 1. Principios

1. El servidor no guarda mensajes; la verdad local es IndexedDB.
2. SSE es una **señal** para actualizar; la UI nunca depende de que el evento llegue.
3. Todo evento es idempotente y ordenable.
4. Si hay duda, se resincroniza desde el gateway, no se inventa estado.
5. El cliente puede estar offline; la app sigue operando en modo local.

## 2. Identidad del stream

El backend mantiene un `server_instance` (UUID generado al arrancar). Cada respuesta SSE y `/sync` lo incluye.

```json
{
  "server_instance": "uuid-del-proceso",
  "seq": 124,
  "type": "hello",
  "payload": { "features": {}, "account": { "username": "..." } }
}
```

- El cliente guarda `server_instance` y `last_seq` en `appMeta`.
- Si `server_instance` cambia, el `seq` se reinicia: el cliente descarta `last_seq`, hace resync completo y vuelve a escuchar.
- Si el backend se reinicia, la sesión XMPP se recrea; los eventos previos no se recuperan.

## 3. Secuencia de arranque

```text
1. Leer cookie: GET /auth/me
2. Si 401 -> pantalla de login
3. Cargar ajustes y cursor de IndexedDB
4. Abrir SSE y esperar `hello`
5. Comparar server_instance
6. Si cambió -> resync completo
7. Si no -> GET /sync?since=last_seq
8. Procesar eventos en orden
9. Pintar conversaciones desde IndexedDB
```

La UI puede pintar desde IndexedDB antes de que termine el paso 8; no bloquear el render.

## 4. SSE en el cliente

### 4.1 Conexión

```ts
const es = new EventSource(`${API}/events`, { withCredentials: true });
```

`EventSource` no permite cabeceras personalizadas; el CSRF no aplica a GET. La cookie va sola.

### 4.2 Reconexión

- `EventSource` reintenta solo; además control manual:
  - 1 s, 2 s, 4 s, 8 s, 16 s, 30 s, 30 s… con jitter de ±20 %.
  - Al volver online, reconectar inmediatamente.
  - Tras 3 fallos consecutivos, `GET /sync` y resync.
- Si el servidor cierra a los 10 min, reconectar con `Last-Event-ID`.
- Si `readyState === CLOSED` y no es por `logout`, recrear `EventSource`.

### 4.3 Latido

- Si no llega ningún evento (incluido `heartbeat`) en 45 s, cerrar y reconectar.
- El latido no se guarda en IndexedDB.

### 4.4 Líder de pestañas

Solo una pestaña mantiene SSE:

```ts
await navigator.locks.request('td-sse-leader', { mode: 'exclusive' }, async () => {
  // abrir SSE aquí hasta que se cierre la pestaña
});
```

- Si Web Locks no existe, usar `localStorage` con heartbeat cada 5 s.
- El líder reenvía eventos por `BroadcastChannel('td-events')`.
- Las demás pestañas no abren SSE; leen del canal.
- Si el líder muere, otra pestaña toma el lock y abre SSE con `Last-Event-ID` del `appMeta` compartido (IndexedDB).
- El outbox es compartido; solo el líder de envío (puede ser el mismo lock `td-outbox-leader`) procesa. Evitar doble envío.

## 5. Formato de eventos

```ts
type RealtimeEvent =
  | { seq: number; type: 'hello'; payload: { server_instance: string; features: FeatureFlags; account: AccountDTO } }
  | { seq: number; type: 'message'; payload: { message: MessageDTO; attachment?: AttachmentDTO } }
  | { seq: number; type: 'receipt'; payload: { message_id: string; state: MessageState } }
  | { seq: number; type: 'presence'; payload: { jid: string; show: Presence; status: string | null } }
  | { seq: number; type: 'contact'; payload: { action: 'upsert' | 'remove'; contact: ContactDTO } }
  | { seq: number; type: 'group'; payload: { action: 'upsert' | 'remove' | 'member'; group: GroupDTO; member?: GroupMemberDTO } }
  | { seq: number; type: 'block'; payload: { action: 'add' | 'remove'; username: string } }
  | { seq: number; type: 'session'; payload: { status: 'connected' | 'reconnecting' | 'offline'; error?: string } }
  | { seq: number; type: 'resync'; payload: { reason: string } }
  | { seq: number; type: 'error'; payload: { code: string; message: string } }
  | { seq: number; type: 'heartbeat'; payload: { at: string } };
```

- `message` incluye el DTO ya normalizado.
- `receipt` actualiza el estado de un mensaje saliente.
- `presence` actualiza contacto; no crea conversación.
- `contact/group/block` actualizan metadatos locales.
- `session` refleja el estado del gateway.
- `error` no rompe la UI; se muestra un toast.
- `resync` obliga a resincronizar.

## 6. Procesamiento de eventos

Cada evento se aplica en una transacción de IndexedDB:

```ts
await db.transaction(['messages', 'conversations', 'contacts', 'appMeta'], 'readwrite', async (tx) => {
  switch (event.type) {
    case 'message': await applyMessage(tx, event.payload.message); break;
    case 'receipt': await applyReceipt(tx, event.payload); break;
    // ...
  }
  await tx.objectStore('appMeta').put({ key: 'last_seq', value: event.seq });
});
```

Reglas:

- Si `event.seq <= last_seq` del mismo `server_instance`, ignorar.
- Si falta un `seq` (gap), no avanzar; pedir `/sync?since=last_seq`.
- Si el evento es de otra cuenta, descartar.
- Nunca escribir `last_seq` fuera de la transacción del evento.
- Si falla la transacción, no avanzar; reintentar 3 veces y luego resync.

## 7. Deduplicación y orden

- Mensaje entrante:
  - clave primaria: `stanza_id` si existe; si no, `id`.
  - clave secundaria: `client_id` para salientes.
  - `dedupe_key = stanza_id || client_id || id`.
  - Si ya existe, actualizar estado/adjuntos; no duplicar.
- Mensaje saliente:
  - se inserta al enviar con `client_id` y estado `sending`;
  - al recibir eco, se actualiza el mismo registro.
- Orden visual:
  - por `timestamp` ascendente;
  - empate: `id` lexicográfico;
  - los pendientes (`sending`) siempre al final.
- No reordenar por `seq`; `seq` es solo control de entrega.

## 8. Presence

- Actualizar el contacto al recibir `<presence>`.
- `show` desconocido -> `unknown`; no borrar el contacto.
- `offline` si el recurso se va; no borrar historial.
- No mostrar “en línea” si el contacto está bloqueado.
- Agrupar actualizaciones con debounce de 500 ms para no repintar en exceso.

## 9. Recibos y estados

```text
outbox local: queued -> sending -> sent
servidor: sent -> delivered -> read
```

- `send_ack` del gateway -> `sent`.
- `displayed`/`read` -> `read`.
- `tdack` -> `delivered` o `read` según `o`.
- Si hay varios destinatarios (grupo), guardar contadores:
  - `delivered_count`, `read_count`, `total_recipients`.
- No degradar un estado: `read` no vuelve a `delivered`.

## 10. Outbox

### Modelo

```ts
interface OutboxItem {
  client_id: string;
  kind: MessageKind;
  to: string;
  payload: Record<string, unknown>;
  state: 'queued' | 'sending' | 'failed';
  attempts: number;
  next_attempt_at: string;
  last_error: string | null;
  created_at: string;
}
```

### Reglas

- Se inserta en IndexedDB **antes** de llamar a la API.
- Un solo worker (líder) procesa en orden FIFO.
- Reintentos: 1 s, 5 s, 20 s, 60 s, 300 s; máximo 5.
- `401`: pausar outbox y pedir login; no borrar.
- `429`: respetar `Retry-After`.
- `4xx` no recuperable: marcar `failed`, mostrar reintento manual.
- `5xx`/red: reintentar.
- Al recuperar conexión, reintentar todo lo que esté en `failed` por red.
- El usuario puede cancelar un mensaje `queued`; borrar de IndexedDB.
- Al cerrar sesión: conservar outbox si el usuario no pide limpiar; advertir.

## 11. Resync completo

Se ejecuta si:

- cambia `server_instance`,
- `409 RESYNC_REQUIRED`,
- faltan eventos,
- el usuario pulsa “Sincronizar”,
- tras 3 reconexiones fallidas.

Pasos:

```text
1. GET /contacts (paginado completo)
2. GET /groups (paginado completo, enriqueciendo si aplica)
3. GET /blocks
4. GET /offline
5. GET /privacy
6. Fusionar por clave; no borrar mensajes locales
7. Mantener outbox
8. Actualizar appMeta.last_sync_at
```

- No borrar conversaciones locales que ya no estén en el servidor; marcar `orphan=true`.
- Si un grupo ya no existe, conservar historial y mostrar “Grupo eliminado”.
- Los mensajes offline se insertan como entrantes con `state='delivered'` y se hace ack.

## 12. Offline y reconexión

- `navigator.onLine === false` -> modo offline; no abrir SSE; outbox espera.
- Al volver online:
  1. ping,
  2. SSE,
  3. sync,
  4. procesar outbox.
- No mostrar modal bloqueante; banner discreto.
- Las acciones de lectura siguen funcionando con IndexedDB.
- Enviar mensajes offline: encolar, mostrar reloj, no error.

## 13. Sincronización de medios

- El mensaje se inserta antes de descargar.
- La descarga ocurre en segundo plano, con concurrencia máxima 2.
- Guardar en Cache Storage; actualizar `attachment.status='cached'`.
- Si falla, `failed`; botón reintentar.
- No descargar automáticamente videos ni archivos > 10 MB; solo miniaturas.
- Respetar `navigator.connection.saveData`.

## 14. Presión y límites

- Cola de eventos del cliente: máximo 500; si se llena, cerrar SSE y resync.
- Escrituras en IndexedDB: una transacción por evento, no una por campo.
- Actualizaciones de UI: agrupar con `requestAnimationFrame` o `startTransition`.
- Lista de mensajes: virtualizar; no renderizar más de 80 nodos.
- No guardar eventos SSE en memoria más de 1 minuto.

## 15. Errores de tiempo real

| Situación | Acción |
|---|---|
| SSE 401 | Ir a login; no reintentar en bucle. |
| SSE 403 | Revisar origen/CORS; mostrar error de configuración. |
| SSE 429 | Esperar `Retry-After`. |
| SSE cierra a los 10 min | Reconectar con `Last-Event-ID`. |
| `hello` con otra instancia | Resync completo. |
| Gap de `seq` | `/sync`; si falla, resync. |
| Evento desconocido | Ignorar y registrar en consola de dev. |
| Evento de otra cuenta | Descartar. |
| IndexedDB bloqueada | Modo lectura y aviso. |
| Sin espacio | Aviso; no borrar automáticamente. |

## 16. Pruebas de tiempo real

1. Dos pestañas: solo una SSE; ambas reciben eventos.
2. Cerrar líder: otra toma el lock y reconecta.
3. Backend reiniciado: `server_instance` cambia y hay resync.
4. Desconectar red 30 s: outbox conserva; al volver envía.
5. Evento duplicado: no duplica mensaje.
6. Gap artificial: se pide sync y no se pierde estado.
7. Receipt fuera de orden: no degrada estado.
8. Grupo con 500 mensajes: la virtualización mantiene 60 fps.
9. SSE 401: no bucle; va a login.
10. `Last-Event-ID` inválido: 409 y resync.
