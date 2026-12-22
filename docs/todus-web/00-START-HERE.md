# 00 — Instrucciones para la IA implementadora

## Tu papel

Eres el **implementador**. El diseño, la arquitectura, las decisiones de producto y los contratos ya están tomados en esta carpeta. No eres el diseñador ni el arquitecto. Tu trabajo es ejecutar exactamente lo especificado, en el orden indicado, con pruebas.

## Reglas absolutas

1. **No improvises.** Si falta un dato, busca en los documentos. Si sigue faltando, detente y pregunta al propietario. No inventes endpoints, campos, pantallas, dependencias ni comportamientos.
2. **No cambies la arquitectura.** Cualquier cambio requiere un ADR nuevo en `19-adr.md`, aprobado explícitamente por el propietario.
3. **No añadas dependencias** fuera de `04-stack-dependencias.md` y `reference/package.json`. Si necesitas una, justifica y pide aprobación.
4. **No escribas secretos** en el repositorio, en `.env` versionado, en el bundle, en logs ni en documentación. La contraseña de acceso y el secreto de cookies se configuran en Render.
5. **No expongas el token ToDus al navegador.** Nunca en localStorage, sessionStorage, cookies legibles por JS, URLs, logs o estado global serializado.
6. **No simules funciones no disponibles** como si funcionaran. Usa feature flags y el estado “No disponible” documentado.
7. **No borres ni reescribas** la API reconstruida de `investigacion/apk/api` ni el gateway existente sin necesidad. Si un bug del gateway bloquea, corrígelo con prueba de regresión y documenta el cambio.
8. **No uses datos reales de otras personas** en pruebas automatizadas. Usa mocks o una cuenta de prueba autorizada por el propietario.
9. **No hagas commits con secretos** ni con artefactos generados (`dist/`, `node_modules/`, `__pycache__`, `.env`).
10. **No entregues una fase** si no pasa su puerta de aceptación.

## Fuente de verdad

El orden de prioridad es:

1. Esta carpeta `investigacion/todus_web/docs/`.
2. `reference/` para manifiestos y plantillas.
3. OpenAPI que genere el backend.
4. Código existente de `investigacion/todus_gateway/`.
5. Documentación de la API en `investigacion/apk/`.

Si el código existente contradice esta especificación, **manda la especificación**; adapta el código.

## Alcance del repositorio

Implementarás:

- `investigacion/todus_web/frontend/` — SPA React + Vite + TypeScript + Tailwind.
- `investigacion/todus_gateway/web/` — capa BFF, autenticación web, SSE, sesiones.
- Cambios mínimos en `investigacion/todus_gateway/main.py`, `config.py` y `requirements.txt` para montar el BFF.
- `investigacion/todus_web/reference/render.yaml` como plantilla; copiarlo a la raíz del repositorio (o al lugar que Render indique) para el despliegue.

No crearás un backend nuevo desde cero. Reutilizarás la lógica del gateway existente.

## Entorno

- Windows 11, PowerShell 5.1, Python 3.12, Node 22 LTS.
- Backend existente: FastAPI 0.115.x, Pydantic 2.10.x, uvicorn 0.34.x.
- Frontend: React 19, Vite 7, TypeScript 5.8+, Tailwind CSS 4.1+.
- Navegadores objetivo: Chrome/Edge/Firefox/Safari en sus dos últimas versiones; móvil Android/iOS.

## Cómo trabajar

1. Lee todos los documentos en el orden del `README.md`.
2. Abre `21-plan-paso-a-paso.md` y ejecuta **un paso a la vez**.
3. Antes de tocar código, escribe o actualiza la prueba del paso.
4. Implementa lo mínimo para que la prueba pase.
5. Ejecuta los comandos de calidad del paso.
6. Marca el paso como completado solo si la puerta de aceptación pasa.
7. No avances al siguiente paso con deuda de pruebas o errores de tipos.
8. Al final de cada fase, ejecuta la puerta de fase de `14-fases-plan.md`.

## Comandos de calidad obligatorios

Frontend:

```powershell
npm run lint
npm run typecheck
npm run test
npm run build
```

Backend:

```powershell
python -m ruff check .
python -m mypy --ignore-missing-imports .
python -m pytest
```

No se acepta “funciona en mi máquina” sin estos comandos.

## Qué hacer si algo falla

- Error de API real: implementa el estado de error documentado; no ocultes el fallo.
- Timeout o cold start: aplica la estrategia de reintentos de `08-tiempo-real-sincronizacion.md` y `13-rendimiento.md`.
- Función no disponible: respeta el feature flag y muestra el mensaje exacto de `17-limitaciones-api.md`.
- Contradicción entre documentos: detente y pregunta; no elijas por tu cuenta.
- Bug del gateway: añade prueba de regresión, corrige lo mínimo, documenta en el ADR y en el runbook.

## Definition of Done global

- Código tipado, sin `any` injustificado.
- Sin secretos ni tokens expuestos.
- Sin dependencias nuevas no aprobadas.
- Pruebas unitarias de la lógica y de los estados críticos.
- Pruebas de integración del BFF.
- E2E de los flujos principales.
- Accesibilidad y rendimiento dentro de presupuesto.
- Documentación de operación actualizada.
- Checklist de `20-checklists.md` completa.

## Entregable final

Un repositorio que se despliega en Render free con dos servicios:

1. **Static Site** del frontend.
2. **Web Service** del backend FastAPI + BFF.

El propietario solo debe configurar las variables secretas en Render y abrir la URL. El login pedirá teléfono y contraseña de acceso, y a partir de ahí la aplicación funcionará de forma automática.
