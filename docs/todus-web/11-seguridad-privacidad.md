# 11 — Seguridad y privacidad

## 1. Modelo de amenaza

Activos:

- Token y sesión ToDus del propietario.
- Mensajes, contactos, grupos, medios y ubicación.
- Contraseña de acceso.
- Secreto de firma de cookies.

Atacantes posibles:

1. Persona con acceso físico al navegador.
2. Sitio malicioso que intente CSRF o robar la cookie.
3. Red insegura o proxy.
4. Atacante que adivine la contraseña.
5. Dependencia npm comprometida.
6. Alguien que lea el repositorio o los logs.
7. Tercero que intercepte medios si las URLs se filtran.

Fuera de alcance:

- Comprometer el servidor de ToDus.
- Comprometer Render.
- Malware en el sistema operativo.
- Ingeniería social avanzada.
- Fuerza bruta masiva distribuida (se mitiga, no se elimina).

## 2. Secretos

| Secreto | Dónde vive | Nunca |
|---|---|---|
| `TODUS_WEB_PASSWORD` | Variable de entorno Render | repo, docs, bundle, logs, capturas |
| `TODUS_WEB_SECRET` | Variable de entorno Render | repo, docs, bundle |
| Token ToDus | Memoria del backend | frontend, IndexedDB, cookie, logs |
| Cookie de sesión | Navegador (`HttpOnly`) | JavaScript, localStorage |
| CSRF | Memoria del frontend | localStorage, URL |
| Credenciales TURN | Respuesta autenticada | logs, IndexedDB |

Reglas:

- `.env` y `.env.local` en `.gitignore`.
- `env.example` solo con placeholders.
- El blueprint de Render usa `sync: false` para secretos.
- No imprimir variables de entorno al arrancar.
- No incluir secretos en mensajes de error.
- Rotar `TODUS_WEB_SECRET` cierra todas las sesiones.
- Cambiar `TODUS_WEB_PASSWORD` invalida cookies por `pwv`.

## 3. Autenticación

- Única cuenta: el propietario.
- Sin registro, sin recuperación automática, sin OAuth.
- Teléfono normalizado; contraseña comparada con `secrets.compare_digest`.
- Mismo error para teléfono inexistente y contraseña incorrecta (`INVALID_CREDENTIALS`).
- Rate limit por IP y por teléfono.
- Retardo progresivo tras fallos: 0, 0, 1 s, 2 s, 5 s.
- Tras 20 fallos/hora por IP: bloquear 15 min.
- No revelar en la respuesta si el teléfono está registrado en ToDus.
- La cookie se emite solo después de crear la sesión XMPP.
- La sesión XMPP se crea con el token; si falla, no hay cookie.

## 4. Sesión y cookie

- Cookie `__Host-td_session` en producción; `td_session` en local sin HTTPS.
- `HttpOnly`, `Secure`, `SameSite=None` en Render, `Path=/`, sin `Domain`.
- El prefijo `__Host-` exige `Secure`; por eso no se usa en local con `COOKIE_SECURE=false`.
- Contenido firmado, no cifrado; solo `sub`, `csrf`, `pwv`, `iat`.
- Expiración:
  - `remember=true`: 30 días.
  - `remember=false`: sesión del navegador; el servidor acepta máximo 12 h.
- Renovación deslizante: si quedan menos de 7 días, reemitir en `/auth/me`.
- Logout borra cookie con `Max-Age=0` y cierra XMPP.
- Cambio de contraseña: `pwv` distinto invalida cookies.
- No usar `SameSite=Lax` en producción cross-site; solo en local.
- Si el frontend y API comparten dominio (proxy), usar `SameSite=Lax` y `Secure`.

## 5. CSRF

- Token aleatorio de 32 bytes, base64url.
- Guardado en cookie firmada y devuelto en login/me.
- El frontend lo mantiene en memoria.
- Obligatorio en POST/PUT/PATCH/DELETE.
- Comparación en tiempo constante.
- Validar `Origin` y `Referer` en métodos mutables.
- Si `Origin` falta en producción: rechazar (`403 ORIGIN_FORBIDDEN`).
- `GET` no muta estado.
- SSE es GET y no requiere CSRF; la cookie `SameSite` y CORS protegen.

## 6. CORS

- Lista exacta de orígenes, sin comodines.
- `allow_credentials=True`.
- `allow_methods` limitados.
- `allow_headers` limitados.
- `max_age=600`.
- No reflejar `Origin` arbitrario.
- Rechazar `null` origin.
- En local, solo `http://localhost:5173` y `http://127.0.0.1:5173`.

## 7. XSS

- React escapa por defecto.
- Prohibido `dangerouslySetInnerHTML` salvo contenido propio, estático y revisado.
- Enlaces:
  - sanitizar esquemas: solo `http:`, `https:`, `mailto:`, `tel:`.
  - `rel="noopener noreferrer"` y `target="_blank"`.
- No renderizar Markdown/HTML de mensajes en v1; texto plano con detección de enlaces.
- Nombres de archivo: mostrar como texto, no como HTML.
- XML crudo: mostrar en `<pre>` con `textContent`; nunca interpretar.
- No usar `eval`, `new Function`, `innerHTML`.
- CSP como segunda capa.

## 8. CSP y cabeceras

En `_headers` de Render Static Site:

```text
/*
  Content-Security-Policy: default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob: https:; media-src 'self' blob: https:; connect-src 'self' https://TU-API.onrender.com https://*.todus.cu https://*.amazonaws.com https://*.digitaloceanspaces.com; font-src 'self'; worker-src 'self' blob:; frame-ancestors 'none'; base-uri 'none'; form-action 'self'; object-src 'none'; upgrade-insecure-requests
  Strict-Transport-Security: max-age=31536000; includeSubDomains
  X-Content-Type-Options: nosniff
  X-Frame-Options: DENY
  Referrer-Policy: no-referrer
  Permissions-Policy: camera=(self), microphone=(self), geolocation=(self), payment=(), usb=(), serial=(), bluetooth=(), accelerometer=(), gyroscope=()
  Cross-Origin-Opener-Policy: same-origin
  Cross-Origin-Resource-Policy: same-origin
```

- Ajustar `connect-src` al host real de la API y S3.
- No usar `unsafe-eval`.
- `unsafe-inline` en `style-src` solo por estilos de React/Tailwind; evaluar nonce si se migra a SSR (no aplica).
- No cargar scripts de terceros.
- No usar Google Fonts ni CDNs.

### Caché

```text
/assets/*
  Cache-Control: public, max-age=31536000, immutable

/index.html
  Cache-Control: no-cache

/sw.js
  Cache-Control: no-cache
```

## 9. Protección de datos locales

IndexedDB no está cifrado por el navegador. Mitigaciones:

- La app no se instala en equipos compartidos sin advertencia.
- Cerrar sesión no borra datos por defecto; ofrecer “Borrar datos locales”.
- Borrar datos requiere confirmación fuerte.
- No guardar la contraseña.
- No guardar el token.
- No guardar el CSRF en disco.
- Los borradores se guardan en IndexedDB; se pueden borrar.
- Exportar datos solo en JSON, con advertencia.
- El usuario debe usar cifrado de disco y bloqueo de pantalla del sistema.
- En modo incógnito, IndexedDB se borra al cerrar; avisar.

## 10. Medios y URLs

- Las URLs de S3 pueden ser firmadas y temporales.
- No loggear URLs completas.
- No incluir URLs en analíticas (no hay analíticas).
- Cache Storage guarda medios; borrar caché desde Ajustes.
- No cachear medios de conversaciones bloqueadas.
- No descargar automáticamente archivos peligrosos; preguntar.
- Validar MIME por extensión y cabecera; no confiar solo en el nombre.
- No ejecutar archivos descargados.
- Para imágenes, usar `<img>`; para SVG de usuario, no renderizar inline (riesgo XSS); mostrar como descarga.

## 11. Privacidad de ubicación

- Solo se activa al abrir Cercanía.
- Permiso del navegador en el momento.
- No se envía en segundo plano.
- Se oculta al salir de la pantalla.
- No se guarda historial de ubicaciones.
- Último punto propio se puede borrar.
- Aviso claro de que ToDus/terceros pueden ver la ubicación mientras está activa.

## 12. Notificaciones

- Permiso solo tras acción del usuario.
- Sin vista previa de mensajes por defecto en pantallas bloqueadas.
- El usuario puede desactivar sonido/vibración.
- No se usan servicios de push externos.
- Si la pestaña está visible, no notificar.

## 13. Logs

No loggear:

- contraseña,
- cookie,
- CSRF,
- token,
- `session_id`,
- cuerpo de mensajes,
- números completos,
- URLs de medios,
- XML completo (fuera de dev, y en dev redactar).

Sí loggear:

- `request_id`,
- método y ruta,
- estado,
- duración,
- hash de usuario,
- código de error.

Retención: solo memoria del proceso; se pierde al reiniciar. `/dev/logs` máximo 500 entradas.

## 14. Dependencias

- Versiones fijas en `package-lock.json` y `requirements.txt`.
- `npm ci`, no `npm install` en CI.
- Ejecutar `npm audit --omit=dev` y `pip-audit` si está disponible.
- Revisar dependencias nuevas; una por una.
- No añadir paquetes abandonados.
- No usar CDNs.
- No usar PostCSS plugins no confiables.
- Bloquear scripts de instalación si es viable (`npm ci --ignore-scripts`), excepto los necesarios; documentar.
- Revisar cambios de lockfile en cada actualización.

## 15. Backend

- FastAPI con validación Pydantic `extra="forbid"` en DTOs del BFF.
- Límite de payload.
- Timeouts a ToDus.
- No SSRF:
  - no aceptar URLs arbitrarias para descargar,
  - `/dev/http` solo con allowlist de servicios del gateway,
  - `/dev/raw` solo dev.
- No ejecutar XML externo.
- Escapar logs.
- Errores genéricos al cliente; detalle en logs con `request_id`.
- Un solo worker para no duplicar sesiones.
- No usar `pickle`, `eval` ni `subprocess` con entrada de usuario.
- Dependencias del gateway ya auditadas.

## 16. Render

- Variables de entorno marcadas como secretas.
- No poner secretos en `render.yaml`.
- `autoDeploy` solo desde la rama principal.
- HTTPS obligatorio.
- No exponer `/metrics` públicamente fuera de `/api/v1/dev`.
- El health check no revela configuración.
- Si se usa dominio propio, forzar HTTPS y HSTS.
- Revisar logs de Render: no contienen cuerpos, pero pueden contener IP; no compartirlos.

## 17. Privacidad del producto

- Sin analíticas, sin telemetría, sin cookies de terceros.
- Sin publicidad.
- Sin venta de datos.
- Sin acceso a contactos del sistema.
- Sin acceso a cámara/micrófono salvo acción explícita.
- Sin ubicación en segundo plano.
- Sin envío de datos a servidores distintos de ToDus, S3 y Render.
- Aviso: “Proyecto personal no oficial; no afiliado a ToDus/Etecsa.”
- Los datos de ToDus se rigen por sus términos.

## 18. Respuesta a incidentes

1. Cambiar `TODUS_WEB_PASSWORD`.
2. Cambiar `TODUS_WEB_SECRET` (invalida cookies).
3. Cerrar sesiones ToDus desde la app o el dispositivo.
4. Revisar logs de Render por `request_id` y accesos raros.
5. Revisar dependencias y lockfile.
6. Redesplegar.
7. Si se filtró un medio, borrar caché local y rotar URLs si es posible.
8. Documentar el incidente sin incluir secretos.

## 19. Checklist de seguridad

- [ ] Sin secretos en el repo.
- [ ] `.env*` ignorados.
- [ ] Cookie `HttpOnly`, `Secure`, `SameSite`.
- [ ] CSRF en mutaciones.
- [ ] CORS exacto.
- [ ] CSP activa.
- [ ] Sin `dangerouslySetInnerHTML`.
- [ ] Sin `localStorage` sensible.
- [ ] Rate limit de login.
- [ ] Token solo en backend.
- [ ] Logs sin secretos.
- [ ] `npm audit` revisado.
- [ ] HTTPS y HSTS.
- [ ] Datos locales borrables.
- [ ] Ubicación solo bajo demanda.
- [ ] Aviso de proyecto no oficial.
