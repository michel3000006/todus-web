# 04 — Stack, dependencias y estructura

## 1. Stack cerrado

### Frontend

- **React 19** + **TypeScript 5.8+**.
- **Vite 7** como bundler y servidor de desarrollo.
- **Tailwind CSS 4** con `@tailwindcss/vite`.
- **React Router 7** en modo SPA (`BrowserRouter`).
- **Zustand 5** para estado de UI y auth.
- **TanStack Query 5** para estado de servidor (listas y mutaciones).
- **TanStack Virtual 3** para listas largas.
- **idb 8** para IndexedDB. Sin Dexie.
- **Zod 3** para validación de formularios y respuestas.
- **Headless UI 2** para dialog, menu, listbox, switch y popover.
- **lucide-react** para iconos, importados individualmente.
- **clsx** para clases condicionales.
- **vite-plugin-pwa** + **Workbox** para PWA.
- **OpenAPI TypeScript** para generar tipos del BFF.

Sin librerías de componentes completas, sin MUI, sin Ant Design, sin Bootstrap, sin Chakra, sin Next.js, sin Redux, sin Axios, sin moment, sin date-fns, sin emoji-picker pesado, sin editor de texto enriquecido.

### Backend

- Python 3.12.
- FastAPI 0.115.x y Pydantic 2.10.x existentes.
- uvicorn 0.34.x, **un solo worker**.
- `itsdangerous` 2.2.x para firmar cookies.
- `asyncio` y `Starlette StreamingResponse` para SSE.
- Sin Redis, sin Celery, sin Postgres, sin SQLAlchemy, sin base de datos.
- Sin `sse-starlette`; implementación propia pequeña.
- Sin ORM.
- Reutilizar `investigacion/todus_gateway`.

### Pruebas

- Frontend: Vitest, Testing Library, jsdom, MSW, Playwright, axe-core.
- Backend: pytest, pytest-asyncio, httpx.
- Lint: ESLint 9 + Prettier; Ruff.
- Tipos: TypeScript estricto; mypy.

## 2. Versiones de referencia

El archivo `reference/package.json` es la fuente exacta de dependencias y scripts. La IA implementadora debe copiarlo a `frontend/package.json`, ejecutar `npm install` y **commitear `package-lock.json`**.

Reglas:

- Node 22 LTS.
- Usar `npm ci` en Render.
- No usar `latest` en dependencias.
- No añadir paquetes fuera de la lista sin ADR.
- Las versiones menores/patch se resuelven en el lockfile.

## 3. Estructura del repositorio

```text
investigacion/
  apk/                              # NO TOCAR (API reconstruida y docs)
  todus_gateway/                    # backend existente
    main.py                         # montar /api/v1
    config.py                       # settings web
    requirements.txt                # añadir itsdangerous
    web/                            # NUEVO BFF
      __init__.py
      auth.py
      cookies.py
      rate_limit.py
      session_manager.py
      event_bus.py
      dependencies.py
      dto.py
      errors.py
      features.py
      router_auth.py
      router_account.py
      router_contacts.py
      router_messages.py
      router_groups.py
      router_privacy.py
      router_blocks.py
      router_status.py
      router_near.py
      router_calls.py
      router_media.py
      router_catalog.py
      router_certified.py
      router_devices.py
      router_report.py
      router_version.py
      router_dev.py
  todus_web/                        # NUEVO
    README.md
    docs/
    reference/
    frontend/
      package.json
      package-lock.json
      index.html
      vite.config.ts
      tsconfig.json
      eslint.config.js
      .prettierrc
      public/
        icons/
        manifest.webmanifest
        _headers
        _redirects
      src/
        main.tsx
        app/
        pages/
        features/
        components/
        lib/
        stores/
        hooks/
        styles/
        locales/
        tests/
      tests/
        e2e/
    render.yaml
```

## 4. Dependencias frontend

Ver `reference/package.json`. Núcleo:

| Paquete | Uso |
|---|---|
| `react`, `react-dom` | UI |
| `react-router-dom` | rutas SPA |
| `zustand` | auth, UI, composer, notificaciones |
| `@tanstack/react-query` | fetch, mutaciones, caché de servidor |
| `@tanstack/react-virtual` | mensajes y listas |
| `idb` | IndexedDB |
| `zod` | validación |
| `@headlessui/react` | primitivas accesibles |
| `lucide-react` | iconos |
| `clsx` | clases |
| `vite-plugin-pwa`, `workbox-window` | PWA |

Dev:

| Paquete | Uso |
|---|---|
| `vite`, `@vitejs/plugin-react` | build |
| `typescript` | tipos |
| `tailwindcss`, `@tailwindcss/vite` | estilos |
| `eslint`, `typescript-eslint`, plugins | lint |
| `prettier` | formato |
| `vitest`, `jsdom`, Testing Library, MSW, `fake-indexeddb` | pruebas |
| `@playwright/test`, `@axe-core/playwright` | E2E y accesibilidad |
| `openapi-typescript` | tipos del BFF |
| `rollup-plugin-visualizer` | análisis de bundle |
| `vite-tsconfig-paths` | alias `@/` |

## 5. Dependencias backend

Añadir a `investigacion/todus_gateway/requirements.txt`:

```text
itsdangerous==2.2.0
```

Opcional para desarrollo, en `requirements-dev.txt`:

```text
pytest==8.3.4
pytest-asyncio==0.25.3
httpx==0.28.1
ruff==0.9.7
mypy==1.15.0
```

No añadir `python-jose`, `passlib`, `bcrypt`, `redis`, `sqlalchemy` ni `sse-starlette`. La autenticación es una contraseña compartida y una cookie firmada; no hay usuarios.

## 6. Configuración TypeScript

Obligatorio:

```json
{
  "strict": true,
  "noUncheckedIndexedAccess": true,
  "noImplicitOverride": true,
  "exactOptionalPropertyTypes": false,
  "noFallthroughCasesInSwitch": true,
  "noUnusedLocals": true,
  "noUnusedParameters": true
}
```

- Alias `@/*` → `src/*`.
- Un solo `tsconfig.json`; no project references.
- `tsc --noEmit` en `typecheck` y antes de `vite build`.

## 7. Configuración de lint y formato

- ESLint 9 flat config.
- Reglas:
  - `@typescript-eslint/no-explicit-any: error`.
  - `@typescript-eslint/consistent-type-imports: error`.
  - `react-hooks/exhaustive-deps: error`.
  - `no-console: error` (excepto logger central).
  - `no-restricted-imports` para impedir importar `lib/db` desde componentes de UI directamente (usar hooks/repositorios).
- Prettier: 2 espacios, comillas simples, punto y coma, ancho 100.
- Ruff para Python; mypy con `--ignore-missing-imports`.

## 8. Scripts npm obligatorios

```json
{
  "dev": "vite",
  "build": "tsc --noEmit && vite build",
  "preview": "vite preview",
  "lint": "eslint .",
  "format": "prettier --write .",
  "format:check": "prettier --check .",
  "typecheck": "tsc --noEmit",
  "test": "vitest run",
  "test:watch": "vitest",
  "test:e2e": "playwright test",
  "generate:api": "openapi-typescript http://127.0.0.1:8000/openapi.json -o src/lib/api/schema.d.ts",
  "analyze": "vite build --mode analyze"
}
```

## 9. Convenciones de código

- Componentes en PascalCase; hooks `useX`; stores `useXStore`.
- Un componente por archivo; archivos `index.ts` solo para exports públicos, no barrel imports internos.
- Tipos de API generados, no escritos a mano.
- DTOs del BFF en `web/dto.py`; no devolver modelos internos del gateway.
- Fechas en ISO 8601 UTC en API; la UI las formatea con `Intl`.
- IDs de cliente con `crypto.randomUUID()`.
- No usar `dangerouslySetInnerHTML`.
- No usar `localStorage` para secretos, tokens ni mensajes.
- `localStorage` solo para: tema, idioma, tamaño de fuente y preferencia de notificaciones.
- El teléfono recordado (FR-A17) se guarda como `accounts.phoneHint` en IndexedDB, nunca en `localStorage`.

## 10. Instalación

```powershell
# Frontend
cd investigacion\todus_web\frontend
npm ci
npm run typecheck
npm run lint
npm run test
npm run build

# Backend
cd investigacion\todus_gateway
python -m pip install -r requirements.txt
python -m ruff check .
python -m mypy --ignore-missing-imports .
python -m pytest
```

En Render no se ejecuta `npm run dev` ni `uvicorn --reload`.

## 11. Navegadores

- Chrome/Edge 120+.
- Firefox 120+.
- Safari 17+.
- Android Chrome 120+.
- iOS Safari 17+.

No se soportan navegadores antiguos ni IE. No se requiere polyfill de `EventSource`, `IndexedDB`, `BroadcastChannel` ni `Web Locks`; si falta Web Locks, la app funciona con una sola pestaña y aviso.
