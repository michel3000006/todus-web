export const APP_NAME = 'ToDus Personal';
export const API_PREFIX = '/api/v1';
export const CSRF_HEADER = 'X-CSRF-Token';
export const REQUEST_ID_HEADER = 'X-Request-ID';

export const DEFAULT_PAGE_SIZE = 50;
export const MAX_PAGE_SIZE = 100;

/** Timeouts del cliente HTTP, en milisegundos. */
export const TIMEOUTS = {
  default: 30_000,
  mediaMetadata: 120_000,
  near: 15_000,
  coldStart: 60_000,
} as const;

export const DB_NAME = 'todus_web';
export const DB_VERSION = 1;
export const MEDIA_CACHE_NAME = 'td-media-v1';
