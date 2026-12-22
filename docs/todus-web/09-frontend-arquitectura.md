# 09 — Arquitectura del frontend

## 1. Stack exacto

- React `19.1.0` + React DOM `19.1.0`.
- Vite `7.x` + `@vitejs/plugin-react`.
- TypeScript `5.8.x`, `strict: true`.
- Tailwind CSS `4.1.x` con `@tailwindcss/vite`.
- React Router DOM `7.6.x` (`createBrowserRouter`).
- Zustand `5.x`.
- TanStack Query `5.x`.
- TanStack Virtual `3.x`.
- `idb` `8.x`.
- `zod` `3.25.x`.
- Headless UI `2.x`.
- `lucide-react`.
- `clsx`.
- `vite-plugin-pwa` + `workbox-window`.
- Tests: Vitest, Testing Library, MSW, `fake-indexeddb`, Playwright, axe.
- No agregar librerías de UI, estado, fechas, formularios o HTTP sin justificarlo en un ADR.

## 2. Estructura de carpetas

```text
todus_web/
  frontend/
    index.html
    package.json
    package-lock.json
    vite.config.ts
    tsconfig.json
    eslint.config.js
    .prettierrc
    .env.example
    public/
      _headers
      _redirects
      manifest.webmanifest
      icons/
    src/
      main.tsx
      app/
        App.tsx
        router.tsx
        providers.tsx
        guards.tsx
        error-boundary.tsx
        pwa.ts
      pages/
        login/
        dashboard/
        chats/
        contacts/
        groups/
        status/
        catalog/
        certified/
        near/
        calls/
        settings/
        dev/
        not-found/
      features/
        auth/
        conversations/
        messages/
        contacts/
        groups/
        status/
        catalog/
        certified/
        near/
        calls/
        media/
        notifications/
        search/
        settings/
        dev/
      components/
        ui/
        layout/
        feedback/
        chat/
      lib/
        api/
          client.ts
          schema.d.ts
          errors.ts
          auth.ts
          contacts.ts
          messages.ts
          groups.ts
          status.ts
          catalog.ts
          certified.ts
          near.ts
          calls.ts
          media.ts
          dev.ts
        db/
          schema.ts
          open.ts
          migrations.ts
          events.ts
          repositories/
            account.ts
            contacts.ts
            conversations.ts
            messages.ts
            groups.ts
            blocks.ts
            settings.ts
            media.ts
            outbox.ts
            app-meta.ts
        realtime/
          sse.ts
          leader.ts
          event-handler.ts
          backoff.ts
        media/
          upload.ts
          download.ts
          cache.ts
          validate.ts
        i18n/
          format.ts
          index.ts
        format/
          date.ts
          bytes.ts
          phone.ts
        env.ts
        constants.ts
        logger.ts
      stores/
        session.ts
        ui.ts
        composer.ts
        call.ts
      hooks/
        use-auth.ts
        use-conversations.ts
        use-messages.ts
        use-contacts.ts
        use-realtime.ts
        use-media.ts
        use-online.ts
        use-theme.ts
      styles/
        globals.css
      locales/
        es.ts
      tests/
        setup.ts
        mocks/
    tests/
      e2e/
```

## 3. Capas y dependencias

```text
pages/components
      ↓
features/hooks/stores
      ↓
repositories ←→ lib/api
      ↓
IndexedDB

lib/realtime → event-handler → repositories
```

Reglas:

- Un componente no llama `fetch` ni `indexedDB` directamente.
- Un repositorio no usa hooks ni Zustand.
- Un hook no conoce `fetch`; usa repositorios o `lib/api`.
- `lib/api` no conoce React.
- `lib/db` no conoce React.
- `features` puede importar `components`, `lib/db`, `lib`, `stores`; no al revés.
- Sin imports circulares; ESLint `import/no-cycle` si se añade.

## 4. Estado

### 4.1 Qué va en IndexedDB

- Mensajes, adjuntos, conversaciones, contactos, grupos, miembros, bloqueos, outbox, ajustes, appMeta, catálogo de desarrollador.
- Es la fuente de verdad de datos persistentes.

### 4.2 Qué va en TanStack Query

- Respuestas del BFF que no son historial persistente:
  - catálogo,
  - status,
  - certified,
  - near,
  - version/releases,
  - dev console,
  - `/auth/me`.
- También se usa para mutaciones con reintento controlado.
- `staleTime` 30 s para catálogo; 10 s para near; 5 min para versiones; 0 para dev.
- No cachear `/auth/*` en disco.

### 4.3 Qué va en Zustand

- `session`: account, csrf, features, estado de conexión.
- `ui`: tema, sidebar, modal, toasts.
- `composer`: borradores por JID (persistidos en IndexedDB, no localStorage).
- `call`: estado de llamada (si se habilita).
- No guardar en Zustand listas grandes de mensajes.

### 4.4 Qué va en localStorage

Solo preferencias no sensibles:

- tema,
- orden de conversaciones,
- flags de UI,
- último JID abierto.
Nunca cookie, CSRF, token, teléfono completo, mensajes.

## 5. IndexedDB y hooks

- `lib/db/open.ts` abre la base con `idb`.
- `lib/db/migrations.ts` aplica versiones.
- `lib/db/events.ts` es un emisor tipado (`dbEvents.emit('messages:changed', jid)`).
- Los repositorios emiten eventos después de escribir.
- Los hooks usan `useSyncExternalStore` o `useEffect` + suscripción para releer.
- Nunca hacer `getAll()` de todos los mensajes; siempre por conversación y rango.
- Paginación local por cursor `(timestamp, id)`.

Ejemplo de hook:

```ts
import { dbEvents } from '@/lib/db/events';
import { messagesRepo } from '@/lib/db/repositories/messages';

export function useMessages(jid: string) {
  const [messages, setMessages] = useState<MessageRecord[]>([]);
  useEffect(() => {
    let alive = true;
    const load = async () => {
      const page = await messagesRepo.list(jid, { limit: 50 });
      if (alive) setMessages(page.items);
    };
    load();
    return dbEvents.on(`messages:${jid}`, load);
  }, [jid]);
  return messages;
}
```

## 6. Routing

```text
/login
/                  dashboard
/chats
/chats/:jid
/contacts
/groups
/groups/:jid
/status
/catalog
/catalog/:todusId/:productId
/certified/:uid
/near
/calls
/settings
/dev               (solo feature flag)
*                  -> 404
```

- `createBrowserRouter` + `RouterProvider`.
- Rutas con `lazy()`; `/dev` en chunk separado.
- `AuthGuard` envuelve las rutas privadas.
- `FeatureGuard` muestra “No disponible” para status/calls/catalog según flags; no oculta secciones sin explicación.
- `ErrorBoundary` por ruta con botón “Reintentar” y “Recargar”.
- Scroll restoration en chats.
- Deep link `/chats/:jid` debe abrir la conversación aunque no esté en la lista todavía; crear placeholder y resolver.
- `_redirects` en Render: `/* /index.html 200`.

## 7. Autenticación en el cliente

- `authApi.login()` -> guarda `account`, `csrf`, `features` en Zustand (memoria).
- `csrf` nunca en localStorage ni en URL.
- `apiClient` añade `X-CSRF-Token` en métodos mutables.
- `credentials: 'include'`.
- Si `401`: limpiar sesión, cancelar queries, ir a `/login?next=...`.
- Si `403 CSRF_FAILED`: pedir `/auth/me`, actualizar token y reintentar **una vez**; si falla, login.
- Logout: `POST /auth/logout`, limpiar Zustand y Query, conservar IndexedDB salvo que el usuario pida borrar datos.

## 8. Cliente HTTP

```ts
async function request<T>(path: string, init: RequestInit & { csrf?: string } = {}): Promise<T> {
  const res = await fetch(`${env.apiBaseUrl}/api/v1${path}`, {
    ...init,
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
      ...(init.csrf ? { 'X-CSRF-Token': init.csrf } : {}),
      ...init.headers,
    },
  });
  if (!res.ok) throw await toApiError(res);
  if (res.status === 204) return undefined as T;
  return res.json();
}
```

- Timeout con `AbortController` (30 s; 120 s para subidas de metadatos; 15 s para near).
- Parsear errores del envelope.
- No reintentar automáticamente mutaciones no idempotentes fuera del outbox.
- Para GET, TanStack Query maneja reintentos (2, backoff).
- `X-Request-ID` se registra en consola si hay error.

## 9. Tiempo real en el árbol React

- `useRealtime()` se monta una vez en `App`.
- Si no hay sesión, no conecta.
- El líder de pestañas se gestiona en `lib/realtime/leader.ts`.
- `event-handler.ts` aplica a IndexedDB y emite eventos de datos; no llama `setState` por cada mensaje.
- Los hooks de datos se suscriben a `dbEvents`.
- Los toasts/errores de sesión van a Zustand `ui`.

## 10. Medios

### Subida

```text
archivo -> validate (tipo/tamaño)
        -> POST /media/put-url
        -> PUT directo a S3 con XHR (progreso)
        -> POST /messages/{kind}
        -> guardar adjunto y mensaje
```

- Validar MIME y extensión; máximo 100 MB.
- Concurrencia 2.
- Cancelar con `xhr.abort()`.
- Si falla la subida, el mensaje no se crea; se muestra error y reintento.
- Si falla el envío tras subir, el adjunto queda huérfano local; permitir reintento.
- No pasar archivos por el BFF.

### Descarga

- `GET /media/get-url` o URL del mensaje.
- Cache Storage `td-media-v1`.
- Miniaturas primero; original bajo demanda.
- Límite de caché 300 MB; LRU con `caches.delete` y metadatos en IndexedDB.
- No cachear contenido NSFW/denunciado.

## 11. Notificaciones

- Permiso solo tras acción del usuario en Ajustes.
- Notificación local al recibir mensaje si la pestaña no está visible y la conversación no está silenciada.
- Título: remitente; cuerpo: texto o “Archivo”.
- Click: abrir `/chats/:jid`.
- No usar push del servidor (no hay).
- Badge en el título con no leídos.

## 12. PWA y service worker

- `registerType: 'prompt'`; mostrar “Nueva versión disponible”.
- Precache del app shell y assets.
- No precachear `index.html` de forma que impida actualizar; usar `autoUpdate` solo si se prueba.
- Runtime:
  - `/api/*`: `NetworkOnly`.
  - navegación: `NetworkFirst` con timeout 3 s y fallback a `index.html`.
  - medios `https://*.todus.cu` y S3: `CacheFirst` con expiración 30 días y máximo 200 entradas.
  - fuentes/iconos locales: `CacheFirst`.
- No cachear respuestas con `Set-Cookie` ni `Authorization`.
- `skipWaiting` solo tras confirmación del usuario.
- En modo offline, la app abre y muestra datos de IndexedDB.

## 13. Tema y diseño

- Variables CSS en `globals.css`:
  - `--bg`, `--surface`, `--text`, `--muted`, `--border`, `--primary`, `--danger`, `--success`, `--warning`.
- Modo claro/oscuro/sistema.
- Tailwind con `dark:` basado en clase `dark` en `<html>`.
- Sin colores hardcodeados en componentes.
- Tipografía del sistema; sin fuentes externas.
- Radios 12 px, sombras suaves.

## 14. Formularios y validación

- `zod` para esquemas compartidos.
- Formularios controlados simples; no añadir react-hook-form.
- Errores junto al campo y resumen accesible.
- Deshabilitar submit mientras envía.
- Confirmaciones para acciones destructivas.
- No usar `alert()`/`confirm()` nativos.

## 15. Fechas, números y teléfonos

- `Intl.DateTimeFormat('es-CU')` y `Intl.RelativeTimeFormat('es')`.
- Zona horaria del navegador.
- Bytes con unidades binarias (KB, MB).
- Teléfono: mostrar `+53 5555 5555`; guardar dígitos.
- No usar moment/dayjs.

## 16. Accesibilidad

- Objetivo WCAG 2.1 AA.
- Foco visible.
- Navegación completa por teclado.
- `aria-label` en iconos.
- Contraste ≥ 4.5:1.
- `prefers-reduced-motion`.
- Live regions para mensajes nuevos y errores.
- No depender solo del color.
- Probado con axe en Playwright.

## 17. i18n

- Español de Cuba por defecto.
- Todas las cadenas en `src/locales/es.ts`; helpers en `src/lib/i18n/`.
- Sin concatenar cadenas para traducir.
- Fechas y números con `Intl`.
- Preparado para añadir `en.ts` sin refactor.

## 18. Rendimiento de UI

- Virtualizar mensajes y listas de contactos > 50.
- `React.memo` en burbujas; comparar por `id` y `updated_at`.
- `startTransition` al cambiar de conversación.
- Imágenes con `loading="lazy"` y `decoding="async"`.
- Evitar re-render de toda la lista al escribir.
- Code splitting por ruta y por feature.
- Presupuesto: JS inicial < 200 KB gzip; LCP < 2.5 s en 4G.

## 19. Manejo de errores

- `ApiError` con `code`, `message`, `details`, `requestId`.
- Mapa de código -> mensaje en español.
- Toast para errores recuperables; pantalla completa solo para fallos de sesión.
- No mostrar stack traces.
- `console.error` solo en dev; en prod, logger a memoria para `/dev/logs`.
- `ErrorBoundary` captura render errors y ofrece recargar.

## 20. Variables de entorno

| Variable | Obligatoria | Ejemplo |
|---|---|---|
| `VITE_API_BASE_URL` | Sí | `https://todus-web-api.onrender.com` |
| `VITE_APP_NAME` | No | `ToDus Web Personal` |
| `VITE_ENABLE_DEV` | No | `false` |

- `env.ts` valida con zod al arrancar y falla con mensaje claro.
- No poner secretos en `VITE_*`.
- `.env.local` no se commitea.

## 21. Build y despliegue

- `npm ci`.
- `npm run typecheck`.
- `npm run lint`.
- `npm run test`.
- `npm run build` -> `dist/`.
- `dist/` se publica en Render Static Site.
- `_redirects` y `_headers` se copian a `dist/`.
- Sin SSR.

## 22. Reglas para la IA implementadora

1. No cambiar el stack sin ADR.
2. No añadir `axios`; usar `fetch`.
3. No añadir Dexie; usar `idb`.
4. No añadir Redux; usar Zustand.
5. No usar `localStorage` para datos sensibles.
6. No llamar ToDus desde el navegador.
7. No duplicar la lógica de eventos en varios componentes.
8. No crear un `useEffect` por mensaje.
9. No hacer polling de mensajes si SSE funciona.
10. No cachear `/api` en el service worker.
