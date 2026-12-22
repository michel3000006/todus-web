# 15 — Pruebas, calidad y CI

## 1. Pirámide

```text
        E2E / manual real
       /                \
  Componentes / SSE / API
 /                        \
Unitarias (funciones, repos, DTOs)
```

- Unitarias: rápidas, sin red.
- Componentes: Testing Library + MSW.
- Integración: BFF con gateway mockeado; frontend con IndexedDB real (`fake-indexeddb`).
- E2E: Playwright contra API mockeada.
- Humo real: manual, con la cuenta del propietario, fuera de CI.
- Nunca usar credenciales reales en CI ni en el repositorio.

## 2. Herramientas

- Frontend: Vitest, jsdom, Testing Library, user-event, MSW, `fake-indexeddb`, Playwright, axe.
- Backend: pytest, pytest-asyncio, httpx, FastAPI `TestClient`.
- Lint/tipos: ESLint 9, Prettier, `tsc --noEmit`, Ruff, mypy.
- Cobertura: `@vitest/coverage-v8`; `pytest-cov` opcional.
- Bundle: `rollup-plugin-visualizer`.
- OpenAPI: `openapi-typescript`.
- Seguridad: `npm audit`, revisión de lockfile, búsqueda de secretos.

## 3. Comandos obligatorios

### Frontend

```powershell
cd investigacion\todus_web\frontend
npm ci
npm run format:check
npm run lint
npm run typecheck
npm run test
npm run test:coverage
npm run build
npm run test:e2e
npm run analyze
```

### Backend

```powershell
cd investigacion\todus_gateway
python -m ruff check .
python -m ruff format --check .
python -m mypy --ignore-missing-imports .
python -m pytest -q
```

### Seguridad

```powershell
npm audit --omit=dev
git grep -n -I -E "(TODUS_WEB_PASSWORD=|TODUS_WEB_SECRET=|Bearer [A-Za-z0-9])" -- .
```

- El comando de búsqueda es una ayuda, no una garantía.
- No ejecutar escaneos que envíen código a terceros.

## 4. Configuración de Vitest

```ts
/// <reference types="vitest" />
// vite.config.ts
export default defineConfig({
  plugins: [react(), tailwindcss(), tsconfigPaths(), VitePWA(pwaOptions)],
  test: {
    environment: 'jsdom',
    setupFiles: ['./src/tests/setup.ts'],
    globals: true,
    css: false,
    restoreMocks: true,
    coverage: {
      provider: 'v8',
      reporter: ['text', 'html'],
      include: ['src/**/*.{ts,tsx}'],
      exclude: ['src/**/*.d.ts', 'src/main.tsx', 'src/tests/**'],
      thresholds: { lines: 75, functions: 70, branches: 65, statements: 75 },
    },
  },
});
```

- `src/tests/setup.ts`:
  - `import 'fake-indexeddb/auto'`
  - `import '@testing-library/jest-dom/vitest'`
  - limpiar IndexedDB entre tests.
  - reiniciar MSW.
  - silenciar `console.error` esperado.
- No usar `jsdom` para probar SSE real; simular el flujo con un `EventSource` falso.

## 5. Pruebas unitarias

### Funciones puras

- Normalización de teléfono.
- Formato de fechas, bytes y teléfonos.
- Validaciones zod.
- Cálculo de no leídos.
- Deduplicación de mensajes.
- Orden de mensajes.
- Parseo de enlaces.
- Selección de avatar/color.
- Reducción de estado de recibos.

### Repositorios

- Crear/leer/actualizar/borrar en cada tienda.
- Paginación por cursor.
- Índices y consultas.
- Migraciones desde versión 0 a 1.
- Transacciones que fallan y no dejan datos parciales.
- Outbox: FIFO, reintentos, `next_attempt_at`.
- Media: estado y LRU.

### Backend

- Contraseña correcta/incorrecta.
- Firma/verificación de cookie; expiración; `pwv`.
- CSRF correcto/ausente/incorrecto.
- Rate limit por IP/teléfono; ventana; limpieza.
- Normalización de teléfono.
- `AccountRuntime.ensure_session` con gateway mockeado.
- Renovación de token una vez.
- Event bus: seq, ring buffer, gap, suscriptor lento.
- DTOs: `extra="forbid"`, límites.
- Errores: mapeo y envelope.
- Feature flags.
- Health.

## 6. Pruebas de componentes

Con Testing Library + MSW:

- Login:
  - validación de teléfono,
  - error de credenciales,
  - rate limit,
  - estado de carga.
- Layout:
  - navegación,
  - responsive (clase/atributo),
  - tema.
- Lista de chats:
  - vacío,
  - no leídos,
  - búsqueda,
  - filtros.
- Chat:
  - burbujas por tipo,
  - estados,
  - reacciones,
  - respuesta,
  - adjuntos.
- Composer:
  - Enter/Shift+Enter,
  - borrador,
  - límite,
  - offline.
- Contactos/grupos:
  - listas,
  - roles,
  - acciones deshabilitadas.
- Estados no disponibles:
  - `UnavailableState` con motivo.
- Ajustes:
  - tema,
  - borrar datos con confirmación.
- Dev:
  - oculto sin flag.
- Accesibilidad:
  - axe por pantalla principal.

## 7. Pruebas de integración frontend

- MSW simula `/api/v1`.
- `fake-indexeddb` real.
- Flujo:
  1. login,
  2. cargar contactos,
  3. abrir chat,
  4. insertar mensaje,
  5. enviar,
  6. recibir SSE,
  7. recargar,
  8. verificar persistencia.
- SSE con un mock que emite eventos y cierra.
- Outbox con fallo 500 y reintento.
- 401 -> login.
- 409 RESYNC_REQUIRED -> resync.
- Multi-pestaña: simular `BroadcastChannel` y lock.

## 8. Pruebas de integración backend

- `TestClient`/`httpx.AsyncClient` con `ASGITransport`.
- Gateway mockeado con `monkeypatch` o dobles.
- Casos:
  - login 200/401/429/502,
  - cookie flags,
  - CSRF,
  - CORS preflight,
  - health,
  - auth/me,
  - logout,
  - SSE: primer `hello`, heartbeat, cierre, `Last-Event-ID`,
  - sync,
  - mensajes: éxito, upstream 502, idempotencia,
  - grupos: forbidden,
  - bloqueo: `ok:false`,
  - feature flag 503,
  - payload 413,
  - error envelope.
- No hacer red real.
- Marcar pruebas reales con `@pytest.mark.live` y excluirlas por defecto:

```ini
[pytest]
addopts = -m "not live"
markers =
    live: requiere credenciales reales y red
```

- Nunca commitear credenciales live.

## 9. Pruebas E2E

Playwright con API mockeada:

```ts
// playwright.config.ts
export default defineConfig({
  testDir: './tests/e2e',
  use: { baseURL: 'http://127.0.0.1:4173', trace: 'retain-on-failure' },
  webServer: { command: 'npm run build && npm run preview', port: 4173, reuseExistingServer: true },
  projects: [
    { name: 'chromium', use: devices['Desktop Chrome'] },
    { name: 'firefox', use: devices['Desktop Firefox'] },
    { name: 'webkit', use: devices['Desktop Safari'] },
    { name: 'mobile', use: devices['Pixel 7'] },
  ],
});
```

Flujos:

1. Login correcto e incorrecto.
2. Navegación principal.
3. Abrir chat y enviar texto.
4. Enviar imagen mockeada.
5. Crear grupo.
6. Cambiar tema.
7. Módulo no disponible.
8. Ajustes y borrar datos.
9. Deep link `/chats/:jid`.
10. Refresh sin 404.
11. axe en cada ruta.
12. Offline (context.setOffline).
13. Cold start (respuesta lenta).

- No usar datos reales.
- Usar `storageState` solo si no contiene secretos.
- Capturas solo en fallo.
- No ejecutar E2E contra Render en cada commit.

## 10. Pruebas manuales reales

Con la cuenta del propietario, en un entorno controlado:

1. Login real.
2. Ver contactos.
3. Abrir chat y enviar texto.
4. Enviar imagen.
5. Recibir mensaje desde otro dispositivo.
6. Crear grupo y enviar.
7. Unirse por enlace (si funciona).
8. Bloquear/desbloquear (esperar error controlado si aplica).
9. Privacidad.
10. Catálogo.
11. Certified `unehabana`.
12. Cercanía.
13. Reiniciar backend y verificar reautenticación.
14. Dejar la app abierta 1 h.
15. Revisar memoria y logs.

Registrar resultados en `20-checklists.md` sin incluir secretos.

## 11. Matriz de pruebas por módulo

| Módulo | Unidad | Componente | Integración | E2E | Manual |
|---|---|---|---|---|---|
| Auth | Sí | Sí | Sí | Sí | Sí |
| Contactos | Sí | Sí | Sí | Sí | Sí |
| Chats | Sí | Sí | Sí | Sí | Sí |
| Mensajes multimedia | Sí | Sí | Sí | Sí | Sí |
| Outbox | Sí | — | Sí | Sí | Sí |
| SSE | Sí | — | Sí | Sí | Sí |
| Grupos | Sí | Sí | Sí | Sí | Sí |
| Privacidad | Sí | Sí | Sí | — | Sí |
| Bloqueos | Sí | Sí | Sí | — | Sí |
| Estados | Sí | Sí | Parcial | — | Parcial |
| Catálogo | Sí | Sí | Parcial | — | Sí |
| Certified | Sí | Sí | Parcial | — | Sí |
| Cercanía | Sí | Sí | Parcial | — | Sí |
| Llamadas | — | — | — | — | Fase 3 |
| Dev | Sí | Sí | Sí | — | Sí |

## 12. Casos límite obligatorios

- Teléfono con espacios, guiones, `+53`, 8 y 10 dígitos.
- Contraseña vacía, muy larga, con Unicode.
- Cookie expirada, manipulada, sin `pwv`.
- CSRF duplicado, ausente, de otra sesión.
- Origen `null`, ausente, con puerto distinto.
- Rate limit justo en el límite y después.
- Upstream 401, 403, 429, 500, timeout.
- SSE desconectado, lento, duplicado, fuera de orden, gap.
- IndexedDB llena o bloqueada.
- Mensaje de 16 000 caracteres y 16 001.
- Archivo de 100 MB y 100.1 MB.
- Imagen corrupta, SVG, MIME falso.
- Grupo sin permisos.
- Bloqueo rechazado.
- TURN vacío.
- Catálogo vacío.
- Cercanía sin permiso y timeout.
- Cambio de tema con reduced motion.
- Navegación con teclado.
- Zoom 200 %.
- Modo offline y reconexión.

## 13. Cobertura

- Global frontend: ≥ 75 % líneas.
- Repositorios y outbox: ≥ 90 %.
- Backend: ≥ 80 %.
- No perseguir cobertura en componentes puramente visuales.
- No aceptar tests que solo ejecutan código sin aserciones.
- No mockear la unidad bajo prueba.

## 14. Calidad de código

- TypeScript estricto, sin `any` explícito.
- Sin `@ts-ignore`; si es inevitable, comentario y issue.
- Sin `console.log`; usar `logger`.
- Sin código muerto.
- Sin dependencias sin uso.
- Sin `eslint-disable` sin justificación.
- Sin `TODO` sin dueño y fecha.
- Prettier y Ruff format.
- Nombres claros; sin abreviaturas crípticas.
- Componentes < 250 líneas; dividir.
- Funciones < 50 líneas; dividir si es posible.
- Sin anidamiento > 4 niveles.

## 15. Puertas de calidad (todas obligatorias)

- [ ] `npm ci` reproducible.
- [ ] `npm run format:check`.
- [ ] `npm run lint`.
- [ ] `npm run typecheck`.
- [ ] `npm run test`.
- [ ] `npm run build`.
- [ ] `npm run test:e2e` (chromium mínimo).
- [ ] `ruff check`.
- [ ] `ruff format --check`.
- [ ] `mypy`.
- [ ] `pytest`.
- [ ] Bundle inicial ≤ 200 KB gzip.
- [ ] Lighthouse ≥ 90/95/95.
- [ ] axe sin violaciones críticas.
- [ ] Sin secretos en repo.
- [ ] Sin token en navegador.
- [ ] OpenAPI genera tipos sin errores.

## 16. CI

No se impone proveedor. Si se usa GitHub Actions:

```yaml
name: quality
on: [push, pull_request]
jobs:
  frontend:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with: { node-version: 22, cache: npm, cache-dependency-path: investigacion/todus_web/frontend/package-lock.json }
      - run: npm ci
        working-directory: investigacion/todus_web/frontend
      - run: npm run format:check
        working-directory: investigacion/todus_web/frontend
      - run: npm run lint
        working-directory: investigacion/todus_web/frontend
      - run: npm run typecheck
        working-directory: investigacion/todus_web/frontend
      - run: npm run test
        working-directory: investigacion/todus_web/frontend
      - run: npm run build
        working-directory: investigacion/todus_web/frontend
  backend:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-python@v5
        with: { python-version: '3.12.10' }
      - run: python -m pip install -r investigacion/todus_gateway/requirements.txt
      - run: python -m pip install pytest pytest-asyncio httpx ruff mypy
      - run: python -m ruff check investigacion/todus_gateway
      - run: python -m mypy --ignore-missing-imports investigacion/todus_gateway
      - run: python -m pytest investigacion/todus_gateway -q
```

- No incluir secretos en CI.
- No ejecutar pruebas live.
- Cachear npm y pip.
- Fijar versiones de acciones.

## 17. Pruebas de regresión

Antes de cerrar una fase, repetir:

1. Login.
2. Contactos.
3. Chat texto.
4. Chat imagen.
5. SSE reconexión.
6. Outbox offline.
7. Grupo.
8. Deep link.
9. Tema.
10. Módulo no disponible.
11. Ajustes.
12. Logout.

Automatizar lo posible; documentar lo manual.

## 18. Reporte de errores

Formato:

```text
ID:
Fecha:
Entorno: local / Render / navegador
Pasos:
Esperado:
Real:
request_id:
Captura (sin secretos):
Severidad: crítica / alta / media / baja
```

- No adjuntar cookies, tokens ni contraseñas.
- Si hay datos personales, redactar.
- Los errores críticos bloquean la fase.
