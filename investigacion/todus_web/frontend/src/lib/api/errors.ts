export type ApiErrorCode =
  | 'AUTH_REQUIRED'
  | 'INVALID_CREDENTIALS'
  | 'INVALID_PHONE'
  | 'AUTH_UPSTREAM_FAILED'
  | 'CSRF_FAILED'
  | 'ORIGIN_FORBIDDEN'
  | 'RATE_LIMITED'
  | 'VALIDATION_ERROR'
  | 'NOT_FOUND'
  | 'CONFLICT'
  | 'RESYNC_REQUIRED'
  | 'UNAVAILABLE'
  | 'SESSION_UNAVAILABLE'
  | 'UPSTREAM_ERROR'
  | 'GATEWAY_TIMEOUT'
  | 'PAYLOAD_TOO_LARGE'
  | 'UNSUPPORTED_MEDIA_TYPE'
  | 'INTERNAL_ERROR'
  | 'NETWORK_ERROR'
  | 'TIMEOUT'
  | 'UNKNOWN';

export interface ApiErrorPayload {
  code: string;
  message: string;
  details?: Record<string, unknown>;
  request_id?: string;
}

export class ApiError extends Error {
  readonly code: ApiErrorCode;
  readonly status: number;
  readonly details: Record<string, unknown>;
  readonly requestId: string | null;

  constructor(
    code: ApiErrorCode,
    message: string,
    status: number,
    options: { details?: Record<string, unknown>; requestId?: string | null } = {}
  ) {
    super(message);
    this.name = 'ApiError';
    this.code = code;
    this.status = status;
    this.details = options.details ?? {};
    this.requestId = options.requestId ?? null;
  }

  get isAuthError(): boolean {
    return this.status === 401;
  }

  get isRetryable(): boolean {
    return this.status === 429 || this.status >= 500 || this.code === 'NETWORK_ERROR';
  }
}

/** Mensajes en español por código estable del BFF. */
export const ERROR_MESSAGES: Record<ApiErrorCode, string> = {
  AUTH_REQUIRED: 'Tu sesión expiró. Vuelve a entrar.',
  INVALID_CREDENTIALS: 'Teléfono o contraseña incorrectos.',
  INVALID_PHONE: 'El teléfono debe tener 8 dígitos (o 10 con el prefijo 53).',
  AUTH_UPSTREAM_FAILED: 'ToDus no aceptó la sesión. Inténtalo de nuevo.',
  CSRF_FAILED: 'La sesión de seguridad caducó. Recarga la página.',
  ORIGIN_FORBIDDEN: 'Origen no permitido.',
  RATE_LIMITED: 'Demasiados intentos. Espera unos segundos.',
  VALIDATION_ERROR: 'Los datos enviados no son válidos.',
  NOT_FOUND: 'No se encontró el recurso.',
  CONFLICT: 'La operación choca con el estado actual.',
  RESYNC_REQUIRED: 'Se perdió el hilo de eventos; sincronizando de nuevo.',
  UNAVAILABLE: 'Esta función no está disponible en ToDus.',
  SESSION_UNAVAILABLE: 'No se pudo abrir la sesión con ToDus.',
  UPSTREAM_ERROR: 'El servidor de ToDus no respondió correctamente.',
  GATEWAY_TIMEOUT: 'ToDus tardó demasiado en responder.',
  PAYLOAD_TOO_LARGE: 'El contenido supera el tamaño permitido.',
  UNSUPPORTED_MEDIA_TYPE: 'Tipo de archivo no permitido.',
  INTERNAL_ERROR: 'Error interno. Inténtalo más tarde.',
  NETWORK_ERROR: 'No se pudo conectar. Revisa tu red.',
  TIMEOUT: 'La operación tardó demasiado.',
  UNKNOWN: 'Ocurrió un error inesperado.',
};

export function isApiError(value: unknown): value is ApiError {
  return value instanceof ApiError;
}

export function messageForError(error: unknown): string {
  if (isApiError(error)) return error.message || ERROR_MESSAGES[error.code];
  if (error instanceof Error && error.message) return error.message;
  return ERROR_MESSAGES.UNKNOWN;
}
