import { API_PREFIX, CSRF_HEADER, REQUEST_ID_HEADER, TIMEOUTS } from '@/lib/constants';
import { env } from '@/lib/env';
import { logger } from '@/lib/logger';
import { ApiError, ERROR_MESSAGES, type ApiErrorCode } from './errors';

/**
 * El token CSRF vive solo en memoria (Zustand lo sincroniza aquí).
 * Nunca se guarda en localStorage, sessionStorage ni en la URL.
 */
let csrfToken: string | null = null;
let unauthorizedHandler: (() => void) | null = null;
let csrfRefreshHandler: (() => Promise<boolean>) | null = null;

export function setCsrfToken(token: string | null): void {
  csrfToken = token;
}

export function getCsrfToken(): string | null {
  return csrfToken;
}

/** Registra una sola vez la reacción global a 401 (cerrar sesión local). */
export function setUnauthorizedHandler(handler: (() => void) | null): void {
  unauthorizedHandler = handler;
}

/**
 * Renueva el CSRF tras un 403 `CSRF_FAILED` (normalmente vía `/auth/me`).
 * Devuelve `true` si el token se actualizó y la petición puede reintentarse.
 */
export function setCsrfRefreshHandler(handler: (() => Promise<boolean>) | null): void {
  csrfRefreshHandler = handler;
}

const MUTATING = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

export interface ApiRequestOptions {
  method?: string;
  body?: unknown;
  headers?: Record<string, string>;
  timeoutMs?: number;
  signal?: AbortSignal;
  /** Permite saltarse el manejador global de 401 (p. ej. en /auth/login). */
  skipAuthHandler?: boolean;
  /** Fuerza el envío de CSRF aunque el método no sea mutante. */
  forceCsrf?: boolean;
  /** Evita bucles si el refresco de CSRF ya se intentó. */
  skipCsrfRetry?: boolean;
}

interface ErrorEnvelope {
  error?: {
    code?: string;
    message?: string;
    details?: Record<string, unknown>;
    request_id?: string;
  };
}

function buildUrl(path: string): string {
  const suffix = path.startsWith('/') ? path : `/${path}`;
  const base =
    env.apiBaseUrl ||
    (typeof window !== 'undefined' && window.location.origin ? window.location.origin : '');
  return `${base}${API_PREFIX}${suffix}`;
}

async function parseError(res: Response, requestId: string | null): Promise<ApiError> {
  let envelope: ErrorEnvelope = {};
  try {
    const text = await res.text();
    if (text) envelope = JSON.parse(text) as ErrorEnvelope;
  } catch {
    // Respuesta no JSON (HTML de Render, proxy, etc.).
  }
  const code = (envelope.error?.code ?? 'UNKNOWN') as ApiErrorCode;
  const fallback = ERROR_MESSAGES[code] ?? ERROR_MESSAGES.UNKNOWN;
  return new ApiError(code, envelope.error?.message ?? fallback, res.status, {
    details: envelope.error?.details,
    requestId: envelope.error?.request_id ?? requestId,
  });
}

export async function apiRequest<T>(path: string, options: ApiRequestOptions = {}): Promise<T> {
  const method = (options.method ?? 'GET').toUpperCase();
  const timeoutMs = options.timeoutMs ?? TIMEOUTS.default;

  const controller = new AbortController();
  const abortFromCaller = () => controller.abort();
  options.signal?.addEventListener('abort', abortFromCaller, { once: true });
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  const headers: Record<string, string> = {
    Accept: 'application/json',
    ...(options.body !== undefined ? { 'Content-Type': 'application/json' } : {}),
    ...options.headers,
  };

  const needsCsrf = options.forceCsrf || MUTATING.has(method);
  if (needsCsrf && csrfToken) headers[CSRF_HEADER] = csrfToken;

  const init: RequestInit = {
    method,
    headers,
    credentials: 'include',
    signal: controller.signal,
  };
  if (options.body !== undefined) init.body = JSON.stringify(options.body);

  let res: Response;
  try {
    res = await fetch(buildUrl(path), init);
  } catch (error) {
    const aborted = error instanceof DOMException && error.name === 'AbortError';
    logger.warn(aborted ? 'Petición cancelada por timeout' : 'Fallo de red', { path, method });
    throw new ApiError(
      aborted ? 'TIMEOUT' : 'NETWORK_ERROR',
      aborted ? ERROR_MESSAGES.TIMEOUT : ERROR_MESSAGES.NETWORK_ERROR,
      0
    );
  } finally {
    clearTimeout(timer);
    options.signal?.removeEventListener('abort', abortFromCaller);
  }

  const requestId = res.headers.get(REQUEST_ID_HEADER);

  if (res.status === 204) return undefined as T;

  if (!res.ok) {
    const error = await parseError(res, requestId);
    if (error.status === 403 && error.code === 'CSRF_FAILED' && !options.skipCsrfRetry) {
      const refreshed = (await csrfRefreshHandler?.()) ?? false;
      if (refreshed) return apiRequest<T>(path, { ...options, skipCsrfRetry: true });
    }
    if (error.status === 401 && !options.skipAuthHandler) unauthorizedHandler?.();
    logger.warn('Respuesta de error del BFF', {
      path,
      method,
      status: error.status,
      code: error.code,
      requestId,
    });
    throw error;
  }

  try {
    return (await res.json()) as T;
  } catch {
    throw new ApiError('INTERNAL_ERROR', 'Respuesta del servidor ilegible.', res.status, {
      requestId,
    });
  }
}
