# 12 — Despliegue en Render (plan free)

## 1. Topología

```text
Render Static Site                     Render Web Service
todus-web.onrender.com        --->     todus-web-api.onrender.com
  React/Vite dist/                       FastAPI + gateway + BFF
  CDN, HTTPS, _headers                   /api/v1, SSE, sesiones XMPP
        |                                         |
        |  cookie HttpOnly Secure SameSite=None  |
        +-----------------------------------------+
                                                  |
                                         HTTPS / XMPP a ToDus
```

- Frontend: sitio estático, sin servidor Node en producción.
- Backend: un solo Web Service, un solo worker.
- Sin Postgres, Redis, disco persistente ni cron jobs.
- Sin proxy de medios: el navegador sube y descarga directo de S3.

## 2. Blueprint de referencia

El archivo `reference/render.yaml` es la plantilla. Para usarlo:

1. Copiarlo a la raíz del repositorio como `render.yaml`.
2. Ajustar nombres, región y URLs si cambian.
3. Crear el Blueprint en Render apuntando al repositorio.
4. Introducir `TODUS_WEB_PASSWORD` en el panel cuando Render lo pida.

Contenido equivalente:

```yaml
services:
  - type: web
    name: todus-web-api
    runtime: python
    plan: free
    region: ohio
    rootDir: investigacion
    buildCommand: python -m pip install --upgrade pip && python -m pip install -r todus_gateway/requirements.txt
    startCommand: uvicorn todus_gateway.main:app --host 0.0.0.0 --port $PORT --workers 1 --proxy-headers --forwarded-allow-ips="*"
    healthCheckPath: /api/v1/health
    autoDeploy: true
    envVars:
      - key: PYTHON_VERSION
        value: 3.12.10
      - key: PYTHONUNBUFFERED
        value: "1"
      - key: TODUS_WEB_PASSWORD
        sync: false
      - key: TODUS_WEB_SECRET
        generateValue: true
      - key: TODUS_WEB_ALLOWED_ORIGINS
        value: https://todus-web.onrender.com
      - key: TODUS_WEB_COOKIE_SECURE
        value: "true"
      - key: TODUS_WEB_COOKIE_SAMESITE
        value: none
      - key: TODUS_WEB_SESSION_DAYS
        value: "30"
      - key: TODUS_WEB_IDLE_MINUTES
        value: "15"
      - key: TODUS_WEB_MAX_EVENTS
        value: "1000"
      - key: TODUS_WEB_RATE_LIMIT_LOGIN
        value: "5"
      - key: TODUS_ALLOW_WRITE
        value: "true"
      - key: TODUS_HTTP_TIMEOUT
        value: "30"
      - key: TODUS_XMPP_TIMEOUT
        value: "30"
      - key: TODUS_IQ_TIMEOUT
        value: "10"
      - key: TODUS_CONNECT_RETRIES
        value: "2"

  - type: web
    name: todus-web
    runtime: static
    plan: free
    rootDir: investigacion/todus_web/frontend
    buildCommand: npm ci && npm run build
    staticPublishPath: dist
    autoDeploy: true
    envVars:
      - key: NODE_VERSION
        value: "22"
      - key: VITE_API_BASE_URL
        value: https://todus-web-api.onrender.com
      - key: VITE_APP_NAME
        value: ToDus Web Personal
      - key: VITE_ENABLE_DEV
        value: "false"
    routes:
      - type: rewrite
        source: /*
        destination: /index.html
```

## 3. Variables del backend

| Variable | Valor en Render | Nota |
|---|---|---|
| `TODUS_WEB_PASSWORD` | secreto introducido a mano | `sync: false`; nunca en YAML |
| `TODUS_WEB_SECRET` | generado por Render | rotarlo cierra sesiones |
| `TODUS_WEB_ALLOWED_ORIGINS` | `https://todus-web.onrender.com` | exacto, sin barra final |
| `TODUS_WEB_COOKIE_SECURE` | `true` | obligatorio en HTTPS |
| `TODUS_WEB_COOKIE_SAMESITE` | `none` | cross-site |
| `TODUS_WEB_COOKIE_NAME` | `__Host-td_session` | en local sin HTTPS usar `td_session` |
| `TODUS_WEB_SESSION_DAYS` | `30` | recordarme |
| `TODUS_WEB_IDLE_MINUTES` | `15` | reaper XMPP |
| `TODUS_WEB_MAX_EVENTS` | `1000` | ring buffer |
| `TODUS_WEB_RATE_LIMIT_LOGIN` | `5` | por minuto/IP |
| `TODUS_ALLOW_WRITE` | `true` | permite enviar |
| `TODUS_HTTP_TIMEOUT` | `30` | gateway |
| `TODUS_XMPP_TIMEOUT` | `30` | gateway |
| `TODUS_IQ_TIMEOUT` | `10` | gateway |
| `TODUS_CONNECT_RETRIES` | `2` | gateway |

Opcional:

| Variable | Valor | Nota |
|---|---|---|
| `TODUS_WEB_FEATURES` | JSON/CSV | si se quiere forzar flags |

## 4. Variables del frontend

| Variable | Valor en Render | Nota |
|---|---|---|
| `NODE_VERSION` | `22` | build |
| `VITE_API_BASE_URL` | `https://todus-web-api.onrender.com` | **sin** `/api/v1` |
| `VITE_APP_NAME` | `ToDus Web Personal` | título |
| `VITE_ENABLE_DEV` | `false` | oculta enlace dev |

- `VITE_*` se incrusta en el build. Cambiarla exige **redesplegar** el static site.
- No poner secretos en `VITE_*`.
- El cliente añade `/api/v1` a las rutas.

## 5. Build del frontend

```powershell
cd investigacion\todus_web\frontend
npm ci
npm run typecheck
npm run lint
npm run test
npm run build
```

- `dist/` contiene `index.html`, assets, `_headers`, `_redirects` y manifest.
- `_headers` y `_redirects` deben estar en `public/` para que Vite los copie.
- No servir `dist/` con un servidor Node en producción.
- No commitear `dist/` ni `node_modules/`.
- Commitear `package-lock.json`.

## 6. Build del backend

```powershell
cd investigacion\todus_gateway
python -m pip install -r requirements.txt
python -m ruff check .
python -m mypy --ignore-missing-imports .
python -m pytest
```

- `requirements.txt` debe incluir `itsdangerous==2.2.0`.
- El comando de Render instala solo producción.
- No se necesita compilar protobuf en Render si los archivos generados están en el repo.
- Si el gateway descarga catálogos al arrancar, verificar que no dependa de escritura en disco; Render free no tiene disco persistente.
- El BFF debe montar `/api/v1/health` antes del primer request.

## 6.5 Desarrollo local

Dos terminales.

Backend:

```powershell
cd investigacion\todus_gateway
$env:TODUS_WEB_PASSWORD = "clave-solo-local"
$env:TODUS_WEB_SECRET = "secreto-solo-local-64-chars"
$env:TODUS_WEB_ALLOWED_ORIGINS = "http://localhost:5173"
$env:TODUS_WEB_COOKIE_SECURE = "false"
$env:TODUS_WEB_COOKIE_SAMESITE = "lax"
$env:TODUS_WEB_COOKIE_NAME = "td_session"
python -m uvicorn todus_gateway.main:app --reload --port 8000
```

Frontend:

```powershell
cd investigacion\todus_web\frontend
# .env.local, NO commitear
# VITE_API_BASE_URL=http://127.0.0.1:8000
# VITE_ENABLE_DEV=true
npm run dev
```

- Abrir `http://localhost:5173`.
- El prefijo `/api/v1` lo añade el cliente.
- No usar `--reload` en Render.
- No copiar `.env.local` al repo.
- Para probar cookies cross-site, usar la URL de Render, no localhost.

## 7. Primer despliegue

1. Subir el repositorio a GitHub/GitLab.
2. En Render: **New > Blueprint**.
3. Seleccionar el repo y la rama.
4. Confirmar los dos servicios.
5. Introducir `TODUS_WEB_PASSWORD` cuando se solicite.
6. Esperar el build del backend y del frontend.
7. Abrir `https://todus-web.onrender.com`.
8. Verificar `https://todus-web-api.onrender.com/api/v1/health`.
9. Iniciar sesión con teléfono + contraseña.
10. Enviar un mensaje de prueba.

Si se prefiere manual:

- Crear **Web Service** Python con los valores del backend.
- Crear **Static Site** con `rootDir=investigacion/todus_web/frontend`, build `npm ci && npm run build`, publish `dist`.
- Configurar variables a mano.
- Añadir rewrite `/* -> /index.html`.

## 8. Dominio y HTTPS

- Render da HTTPS automático en `*.onrender.com`.
- Dominio propio opcional:
  1. Añadir dominio en el static site.
  2. Configurar DNS.
  3. Actualizar `TODUS_WEB_ALLOWED_ORIGINS` al nuevo origen.
  4. Actualizar `VITE_API_BASE_URL` si cambia el API.
  5. Redesplegar el frontend.
- Si frontend y API comparten dominio mediante proxy, se puede usar `SameSite=Lax`; no es la configuración por defecto.
- No usar HTTP.

## 9. Cookies cross-site

En Render, frontend y API son orígenes distintos:

- Cookie `SameSite=None; Secure`.
- CORS con `allow_credentials=True`.
- `Origin` exacto.
- Sin comodines.
- Si el navegador bloquea cookies de terceros, usar dominio propio compartido o proxy; documentar y probar.

Checklist:

- [ ] `Set-Cookie` tiene `Secure`.
- [ ] `Set-Cookie` tiene `SameSite=None`.
- [ ] `Access-Control-Allow-Origin` es el origen exacto.
- [ ] `Access-Control-Allow-Credentials: true`.
- [ ] El preflight OPTIONS responde 204.
- [ ] `fetch` usa `credentials: 'include'`.

## 10. Límites del plan free

| Recurso | Límite | Impacto |
|---|---|---|
| Web Service | 512 MB RAM, 0.1 CPU | una sesión, sin cargas pesadas |
| Suspensión | tras ~15 min sin tráfico | cold start de 30–60 s |
| Horas | 750/mes | suficiente para uso personal |
| Static Site | 100 GB/mes | suficiente |
| Build | 500 min/mes | no abusar de builds |
| Disco | no persistente | nada de archivos locales |
| Base de datos | no incluida | IndexedDB en navegador |
| Logs | retención limitada | no depender de ellos |

- No usar pings para mantener despierto el servicio.
- La UI debe manejar el cold start con “Despertando servidor…” y reintentos.
- SSE puede cortarse por suspensión; el cliente reconecta.

## 11. Health checks

- Backend: `GET /api/v1/health` responde 200 sin tocar ToDus.
- Frontend: `GET /` responde 200 con `index.html`.
- No poner lógica pesada en health.
- No exponer secretos.
- Si health falla, Render reinicia o marca caído.

## 12. SSE en Render

- Usar `StreamingResponse`.
- Cabeceras:
  - `Content-Type: text/event-stream`
  - `Cache-Control: no-cache`
  - `X-Accel-Buffering: no`
  - `Connection: keep-alive`
- Heartbeat cada 15 s.
- Cerrar a los 10 min y dejar que el cliente reconecte.
- No usar compresión en SSE.
- Si un proxy corta, el cliente reintenta con `Last-Event-ID`.

## 13. Logs y diagnóstico

- Render logs: solo metadatos, nunca cuerpos.
- Buscar por `request_id`.
- Errores comunes:
  - `ModuleNotFoundError: itsdangerous` -> falta en requirements.
  - `502` al login -> backend dormido o ToDus caído.
  - `401` en bucle -> cookie no se guarda (SameSite/Secure/CORS).
  - `403 ORIGIN_FORBIDDEN` -> origen mal configurado.
  - `404` al refrescar -> falta rewrite SPA.
  - `413` -> payload grande.
  - `CSP` bloquea API/media -> ajustar `connect-src`/`img-src`.
- No copiar cookies ni tokens en reportes.

## 14. Actualizaciones

- `autoDeploy` en la rama principal.
- Antes de mergear:
  - lint, typecheck, test, build,
  - ruff, mypy, pytest,
  - prueba manual de login y mensaje.
- El frontend se reconstruye; el backend se reinicia.
- Reiniciar el backend invalida sesiones XMPP, no cookies.
- Cambiar `TODUS_WEB_SECRET` invalida cookies.
- Cambiar `TODUS_WEB_PASSWORD` invalida cookies por `pwv`.

## 15. Rollback

1. Render > servicio > **Rollback** o redeploy de un commit anterior.
2. Si el cambio fue de variables, restaurarlas.
3. Si se rotó el secreto, los usuarios vuelven a login.
4. Verificar health y login.
5. No borrar la base local del navegador en un rollback.

## 16. Copias y datos

- No hay datos en el servidor.
- La copia de seguridad es la exportación local desde Ajustes.
- El usuario puede perder datos si borra el navegador; avisar.
- No se hace backup automático.
- IndexedDB no se sincroniza entre dispositivos.

## 17. Coste

- Plan free: $0 dentro de límites.
- Sin tarjeta para free.
- Si se supera, Render puede suspender o pedir upgrade.
- No añadir servicios de pago sin ADR.

## 18. Checklist de despliegue

- [ ] `render.yaml` en la raíz o servicios creados a mano.
- [ ] `TODUS_WEB_PASSWORD` configurada como secreto.
- [ ] `TODUS_WEB_SECRET` generado.
- [ ] `TODUS_WEB_ALLOWED_ORIGINS` exacto.
- [ ] `VITE_API_BASE_URL` sin `/api/v1`.
- [ ] `itsdangerous` en requirements.
- [ ] Un solo worker.
- [ ] `npm ci` y lockfile.
- [ ] `_headers` y `_redirects` en `dist`.
- [ ] Health 200.
- [ ] Login real.
- [ ] Cookie `Secure` y `SameSite=None`.
- [ ] SSE conecta y reconecta.
- [ ] Mensaje de texto enviado y recibido.
- [ ] Refresh de ruta profunda no da 404.
- [ ] Sin secretos en logs.
