# 05 — Modelo de datos local

## 1. Principios

- IndexedDB es la fuente de verdad de la UI para contactos, conversaciones, mensajes, adjuntos y ajustes.
- El backend no persiste datos de usuario.
- Toda escritura pasa por un repositorio; ningún componente usa `idb` directamente.
- Las transacciones son cortas y atómicas.
- Los blobs de medios van a Cache Storage; IndexedDB solo guarda metadatos.
- Los datos se pueden exportar/importar en JSON.
- La migración a Postgres futuro sustituirá repositorios, no componentes.

## 2. Base de datos

- Nombre: `todus_web`.
- Versión inicial: `1`.
- Librería: `idb`.
- Cada upgrade debe ser idempotente y probado con una base de la versión anterior.

```ts
interface TodusDB extends DBSchema {
  meta: { key: string; value: MetaRecord };
  accounts: { key: string; value: AccountRecord; indexes: { by_lastLogin: number } };
  contacts: { key: string; value: ContactRecord; indexes: { by_username: string; by_todusId: string; by_updatedAt: number } };
  conversations: { key: string; value: ConversationRecord; indexes: { by_lastMessageAt: number; by_kind: string; by_pinned: number } };
  messages: { key: string; value: MessageRecord; indexes: { by_conversation_time: [string, number]; by_clientId: string; by_stanzaId: string; by_status: string; by_type: string } };
  attachments: { key: string; value: AttachmentRecord; indexes: { by_messageId: string; by_status: string } };
  groups: { key: string; value: GroupRecord; indexes: { by_updatedAt: number; by_name: string } };
  group_members: { key: [string, string]; value: GroupMemberRecord; indexes: { by_group: string; by_user: string; by_role: string } };
  blocked: { key: string; value: BlockedRecord; indexes: { by_blockedAt: number } };
  outbox: { key: string; value: OutboxRecord; indexes: { by_status: string; by_nextAttemptAt: number } };
  drafts: { key: string; value: DraftRecord };
  calls: { key: string; value: CallRecord; indexes: { by_startedAt: number } };
  products: { key: [string, string]; value: ProductRecord; indexes: { by_updatedAt: number; by_tag: string } };
  certified: { key: string; value: CertifiedRecord; indexes: { by_name: string } };
  settings: { key: string; value: SettingRecord };
  logs: { key: string; value: LogRecord; indexes: { by_timestamp: number; by_level: string } };
}
```

## 3. Tipos base

```ts
type ISODate = string; // UTC, ejemplo 2026-12-14T20:31:00.000Z
type Jid = string;     // usuario@im.todus.cu, grupo@muclight.im.todus.cu
type Username = string;
type EntityKind = 'direct' | 'group' | 'channel' | 'certified';
type MessageType =
  | 'text' | 'image' | 'file' | 'audio' | 'voice' | 'video' | 'sticker'
  | 'location' | 'mention' | 'reaction' | 'contact' | 'gif' | 'button'
  | 'event' | 'call' | 'forward' | 'edited' | 'deleted' | 'marker'
  | 'tdack' | 'offline' | 'unknown';
type DeliveryState = 'queued' | 'sending' | 'sent' | 'delivered' | 'read' | 'failed' | 'cancelled';
type PresenceShow = 'chat' | 'online' | 'away' | 'xa' | 'dnd' | 'offline' | 'unknown';
```

## 4. Registros

### 4.1 `meta`

```ts
interface MetaRecord {
  key: 'db' | 'lastEventSeq' | 'phoneHint' | 'lastLoginAt' | 'lastSyncAt' | 'schema';
  value: string | number | null;
}
```

- `lastEventSeq`: último `seq` aplicado de SSE.
- `phoneHint`: teléfono recordado; nunca la contraseña.
- `lastSyncAt`: última sincronización completa.

### 4.2 `accounts`

```ts
interface AccountRecord {
  username: Username;       // 5355555555
  jid: Jid;
  todusId: string | null;
  displayName: string | null;
  avatarUrl: string | null;
  phoneHint: string | null;
  lastLoginAt: ISODate;
  isActive: boolean;        // una sola activa en v1
  createdAt: ISODate;
  updatedAt: ISODate;
}
```

### 4.3 `contacts`

```ts
interface ContactRecord {
  jid: Jid;                 // clave
  username: Username | null;
  todusId: string | null;
  name: string | null;      // nombre del servidor
  alias: string | null;     // alias local
  notes: string | null;
  avatarUrl: string | null;
  presence: PresenceShow;
  presenceText: string | null;
  lastSeenAt: ISODate | null;
  isFavorite: boolean;
  isBlocked: boolean;
  source: 'roster' | 'group' | 'manual' | 'message';
  createdAt: ISODate;
  updatedAt: ISODate;
}
```

### 4.4 `conversations`

```ts
interface ConversationRecord {
  jid: Jid;                 // clave
  kind: 'direct' | 'group' | 'channel';
  title: string;
  subtitle: string | null;
  avatarUrl: string | null;
  lastMessageId: string | null;
  lastMessageAt: ISODate | null;
  lastMessagePreview: string | null;
  unreadCount: number;
  mentionCount: number;
  isPinned: boolean;
  isArchived: boolean;
  isMuted: boolean;
  muteUntil: ISODate | null;
  lastReadAt: ISODate | null;
  draftText: string | null;
  updatedAt: ISODate;
}
```

### 4.5 `messages`

```ts
interface MessageRecord {
  id: string;               // clave: server id/stanza id; si no, clientId
  clientId: string;         // idempotencia local
  stanzaId: string | null;
  conversationJid: Jid;
  senderJid: Jid | null;
  senderUsername: Username | null;
  direction: 'incoming' | 'outgoing' | 'system';
  type: MessageType;
  body: string | null;
  timestamp: ISODate;
  receivedAt: ISODate;
  state: DeliveryState;
  errorCode: string | null;
  errorMessage: string | null;
  replyToId: string | null;
  forwardedFrom: string | null;
  editedAt: ISODate | null;
  deletedAt: ISODate | null;
  reactions: ReactionRecord[];
  mentions: MentionRecord[];
  metadata: MessageMetadata;
  rawExtension: Record<string, unknown> | null; // solo dev; no mostrar en UI normal
  createdAt: ISODate;
  updatedAt: ISODate;
}
```

```ts
interface ReactionRecord {
  emoji: string;
  userJid: Jid;
  createdAt: ISODate;
}

interface MentionRecord {
  userJid: Jid;
  label: string;
  offset: number;
  length: number;
}

interface MessageMetadata {
  // Campos comunes de las extensiones ToDus
  i?: string;
  mi?: string;
  o?: string;
  rc?: string;
  ca?: string;
  url?: string;
  thumb?: string;
  name?: string;
  size?: number;
  mime?: string;
  width?: number;
  height?: number;
  duration?: number;
  lat?: number;
  lon?: number;
  zoom?: number;
  stickerPack?: string;
  stickerId?: string;
  json?: Record<string, unknown>;
}
```

### 4.6 `attachments`

```ts
interface AttachmentRecord {
  id: string;               // clave
  messageId: string;
  kind: 'image' | 'file' | 'audio' | 'voice' | 'video' | 'sticker';
  url: string;
  thumbUrl: string | null;
  name: string | null;
  mime: string | null;
  size: number | null;
  width: number | null;
  height: number | null;
  duration: number | null;
  cacheKey: string | null;  // clave en Cache Storage
  status: 'remote' | 'downloading' | 'cached' | 'failed';
  createdAt: ISODate;
}
```

### 4.7 `groups`

```ts
interface GroupRecord {
  jid: Jid;                 // clave
  name: string;
  subject: string | null;
  description: string | null;
  pictureUrl: string | null;
  link: string | null;
  adminJid: Jid | null;
  isMember: boolean;
  role: 'owner' | 'admin' | 'member' | 'none';
  memberCount: number | null;
  config: Record<string, unknown> | null;
  updatedAt: ISODate;
}
```

### 4.8 `group_members`

```ts
interface GroupMemberRecord {
  groupJid: Jid;
  userJid: Jid;
  username: Username | null;
  name: string | null;
  avatarUrl: string | null;
  role: 'owner' | 'admin' | 'member' | 'none';
  affiliation: string | null;
  updatedAt: ISODate;
}
```

Índice compuesto `[groupJid, userJid]`.

### 4.9 `blocked`

```ts
interface BlockedRecord {
  username: Username;       // clave
  jid: Jid | null;
  displayName: string | null;
  blockedAt: ISODate;
  raw: Record<string, unknown>;
}
```

### 4.10 `outbox`

```ts
interface OutboxRecord {
  clientId: string;         // clave
  conversationJid: Jid;
  payload: OutboxPayload;
  state: 'queued' | 'sending' | 'failed' | 'cancelled';
  attempts: number;
  nextAttemptAt: ISODate;
  lastError: string | null;
  createdAt: ISODate;
  updatedAt: ISODate;
}
```

```ts
type OutboxPayload =
  | { kind: 'text'; body: string; replyToId?: string }
  | { kind: 'image' | 'file' | 'audio' | 'voice' | 'video' | 'sticker'; attachment: AttachmentDraft }
  | { kind: 'location'; lat: number; lon: number; zoom?: number }
  | { kind: 'reaction'; targetId: string; emoji: string }
  | { kind: 'raw'; xml: string };
```

### 4.11 `drafts`

```ts
interface DraftRecord {
  conversationJid: Jid;
  text: string;
  updatedAt: ISODate;
}
```

### 4.12 `calls`

```ts
interface CallRecord {
  id: string;
  peerJid: Jid;
  direction: 'incoming' | 'outgoing';
  media: 'audio' | 'video';
  state: 'ringing' | 'accepted' | 'rejected' | 'ended' | 'missed' | 'failed';
  startedAt: ISODate;
  endedAt: ISODate | null;
  durationSeconds: number | null;
  error: string | null;
}
```

### 4.13 `products` y `certified`

```ts
interface ProductRecord {
  todusId: string;
  id: string;
  title: string;
  description: string | null;
  price: number | null;
  currency: string | null;
  imageUrl: string | null;
  tags: string[];
  ownerJid: Jid | null;
  raw: Record<string, unknown>;
  updatedAt: ISODate;
}
```

Clave compuesta `[todusId, id]`.

```ts
interface CertifiedRecord {
  uid: string;
  name: string;
  description: string | null;
  logoUrl: string | null;
  verified: boolean;
  subscribed: boolean;
  raw: Record<string, unknown>;
  updatedAt: ISODate;
}
```

### 4.14 `settings`, `logs`

```ts
interface SettingRecord {
  key: 'theme' | 'language' | 'fontSize' | 'notifications' | 'autoDownloadMedia'
    | 'mediaCacheLimitMb' | 'sendWithEnter' | 'reduceMotion' | 'lastRoute';
  value: unknown;
  updatedAt: ISODate;
}

interface LogRecord {
  id: string;
  level: 'debug' | 'info' | 'warn' | 'error';
  scope: string;
  message: string;
  context: Record<string, unknown> | null; // sin secretos ni cuerpos completos
  timestamp: ISODate;
}
```

## 5. Invariantes

1. Un mensaje pertenece a una conversación existente.
2. `id` es único global; si no hay ID de servidor, se usa `clientId`.
3. Un `stanzaId` no nulo es único por conversación.
4. No puede haber dos mensajes con el mismo `clientId`.
5. Un adjunto pertenece a un mensaje.
6. Un miembro de grupo tiene clave compuesta `[groupJid, userJid]`.
7. `unreadCount` nunca es negativo.
8. La conversación se actualiza en la misma transacción que el mensaje.
9. `lastEventSeq` solo avanza; nunca retrocede.
10. El outbox no se elimina hasta que el mensaje queda `sent` o `cancelled`.
11. Los blobs no se guardan en IndexedDB.
12. Los logs nunca contienen teléfonos completos, tokens, cookies, contraseñas ni cuerpos de mensajes.

## 6. Repositorios

Interfaces obligatorias en `src/lib/db/repositories/`:

```ts
interface ContactRepository {
  upsertMany(contacts: ContactRecord[]): Promise<void>;
  get(jid: string): Promise<ContactRecord | undefined>;
  list(): Promise<ContactRecord[]>;
  search(query: string): Promise<ContactRecord[]>;
  remove(jid: string): Promise<void>;
  subscribe(listener: () => void): () => void;
}
```

Análogos:

- `ConversationRepository`
- `MessageRepository` con `appendIncoming`, `appendOutgoing`, `updateState`, `listByConversation`, `search`, `markRead`.
- `AttachmentRepository`
- `GroupRepository`
- `BlockedRepository`
- `OutboxRepository`
- `DraftRepository`
- `SettingsRepository`
- `LogRepository`

Reglas:

- Usar transacciones `readwrite` para mensajes + conversación + adjuntos.
- No hacer una transacción por cada elemento; usar `put` en lote.
- Notificar cambios con un `EventTarget` interno para que los hooks usen `useSyncExternalStore`.
- Los repositorios no conocen React ni Zustand.

## 7. Hooks de lectura

- `useContacts()`, `useConversations()`, `useMessages(jid)`, `useGroup(jid)`, `useBlocks()`, `useSetting(key)`.
- Implementados con `useSyncExternalStore` y suscripción al repositorio.
- `useMessages(jid)` devuelve una ventana paginada; la carga de más mensajes se hace con cursor `timestamp`.
- `useVirtualizer` en la lista de mensajes.

## 8. Deduplicación

Al recibir un evento:

1. Si `stanzaId` existe y ya está en `messages.by_stanzaId`, actualizar estado/adjuntos; no insertar.
2. Si `clientId` coincide con un mensaje optimista, actualizar ese registro y borrar el outbox.
3. Si no coincide, insertar.
4. Si el mensaje es una reacción, aplicarla al mensaje objetivo; no crear burbuja.
5. Si es edición/borrado, actualizar el mensaje objetivo; no crear burbuja.
6. Si es un tipo desconocido, guardarlo como `unknown` y mostrar “[tipo no soportado]” con detalles solo en modo dev.

## 9. Outbox y reintentos

- Al enviar, crear mensaje optimista y registro en `outbox` en una transacción.
- `OutboxRunner` procesa uno a uno:
  - `state = sending`;
  - llama al BFF con `clientId`;
  - éxito: actualiza mensaje a `sent`, borra outbox;
  - error de red/5xx: `attempts++`, `nextAttemptAt` con backoff 1, 5, 20, 60, 300 s (máx. 5);
  - 4xx definitivo: `failed`; mostrar reintentar/cancelar.
- Al arrancar, reanudar `queued` y `failed` reintentables.
- Los adjuntos pendientes usan Cache Storage; si el blob no existe, marcar error.

## 10. Búsqueda local

- `searchMessages(query, filters)`:
  - normaliza a minúsculas y sin diacríticos;
  - recorre `messages` por índice `by_conversation_time` o cursor global;
  - limita a 200 resultados;
  - ordena por fecha descendente.
- Para > 10 000 mensajes, añadir en fase 2 un store `message_search` con tokens; no en v1.
- La búsqueda no sale del navegador.

## 11. Cache de medios

- Cache Storage: `td-media-v1`.
- Clave: URL sin query volátil o `sha256(url)`.
- Límite: 300 MB por defecto, configurable en ajustes.
- Política LRU: registrar `lastAccessAt` en `attachments`; limpiar los más antiguos.
- Al cerrar sesión, preguntar si borrar cache.
- Nunca cachear tokens ni respuestas de API.

## 12. Migraciones

```ts
const DB_VERSION = 1;

export async function openDb() {
  return openDB<TodusDB>('todus_web', DB_VERSION, {
    upgrade(db, oldVersion, newVersion) {
      if (oldVersion < 1) {
        // crear stores e índices de la versión 1
      }
    },
  });
}
```

Reglas:

- Nunca borrar un store en una migración sin backup/export.
- Probar migración desde base vacía y desde versión anterior.
- Si la apertura falla por versión, mostrar pantalla de recuperación con exportación y opción de reiniciar datos.

## 13. Exportación/importación

Formato:

```json
{
  "format": "todus-web-backup",
  "version": 1,
  "exportedAt": "2026-12-14T20:31:00.000Z",
  "account": { "username": "5355555555" },
  "contacts": [],
  "conversations": [],
  "messages": [],
  "groups": [],
  "settings": {}
}
```

- No incluir adjuntos binarios; solo URLs y metadatos.
- Importar en una transacción; validar con Zod.
- Si hay conflicto, conservar el más reciente por `updatedAt`.
- Nunca exportar cookies, tokens, contraseñas ni logs con secretos.

## 14. Retención

- Mensajes: indefinido hasta que el usuario borre.
- Logs: máximo 500 registros; rotación automática.
- Cache de medios: límite configurable; LRU.
- Outbox: se borra al completar.
- Eventos SSE: no se persisten; solo `lastEventSeq`.
- Conversaciones borradas localmente: borrar mensajes y adjuntos asociados; preguntar antes.

## 15. Futuro Postgres

- Mantener las interfaces de repositorio.
- Añadir un adaptador remoto que implemente las mismas interfaces.
- Sincronización por `updatedAt` y `lastEventSeq`; resolución de conflictos “servidor gana” para mensajes y “más reciente” para ajustes.
- No cambiar componentes de UI.
- Requiere ADR y diseño de autenticación multiusuario; fuera de v1.
