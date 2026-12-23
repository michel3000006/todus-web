/** Subida y descarga de multimedia mediante URLs prefirmadas del BFF. */
import { apiRequest } from '@/lib/api/client';
import { logger } from '@/lib/logger';

const MEDIA_ENDPOINT = '/media';

export interface MediaUploadResult {
  putUrl: string;
  getUrl: string;
  headers: Record<string, string>;
  expiresAt: string | null;
}

export interface MediaDownloadResult {
  getUrl: string;
}

/** Obtiene URLs prefirmadas para subir y descargar un archivo. */
export async function getMediaUrls(
  du: string,
  url: string,
  size: number,
  room: string,
  fileType: string,
  persistent = true,
  server: string | null = null,
): Promise<MediaUploadResult> {
  return apiRequest<MediaUploadResult>(`${MEDIA_ENDPOINT}/put-url`, {
    method: 'POST',
    body: { du, url, size, room, persistent, server: server ?? null, type: fileType },
  });
}

/** Resuelve una URL de descarga para un archivo multimedia. */
export async function getMediaDownloadUrl(du: string, url: string): Promise<string> {
  const response = await apiRequest<MediaDownloadResult>(`${MEDIA_ENDPOINT}/get-url`, {
    method: 'POST',
    body: { du, url },
  });
  return response.getUrl;
}

export interface UploadMediaOptions {
  headers?: Record<string, string>;
  signal?: AbortSignal;
  onProgress?: (percent: number) => void;
  timeoutMs?: number;
}

/** Sube un archivo directamente a la URL prefirmada (PUT). */
export async function uploadMediaFile(
  putUrl: string,
  file: File,
  headersOrOptions: Record<string, string> | UploadMediaOptions = {},
): Promise<void> {
  const options: UploadMediaOptions = 'signal' in headersOrOptions || 'onProgress' in headersOrOptions || 'headers' in headersOrOptions || 'timeoutMs' in headersOrOptions
    ? (headersOrOptions as UploadMediaOptions)
    : { headers: headersOrOptions as Record<string, string> };
  const headers = options.headers ?? {};
  const timeoutMs = options.timeoutMs ?? 300_000;

  const xhr = new XMLHttpRequest();
  xhr.open('PUT', putUrl, true);
  // S3 presigned URLs no deben llevar cookies de la app.
  xhr.withCredentials = false;

  for (const [key, value] of Object.entries(headers)) {
    xhr.setRequestHeader(key, value);
  }
  if (file.type) xhr.setRequestHeader('Content-Type', file.type);

  const promise = new Promise<void>((resolve, reject) => {
    xhr.upload.onprogress = (event) => {
      if (!event.lengthComputable || !options.onProgress) return;
      options.onProgress(Math.round((event.loaded / event.total) * 100));
    };
    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        resolve();
      } else {
        reject(new Error(`La subida falló (HTTP ${xhr.status}).`));
      }
    };
    xhr.onerror = () => reject(new Error('Error de red al subir el archivo.'));
    xhr.ontimeout = () => reject(new Error('La subida tardó demasiado.'));
    xhr.onabort = () => reject(new DOMException('Subida cancelada.', 'AbortError'));
  });

  const timeoutId = setTimeout(() => {
    xhr.abort();
  }, timeoutMs);

  const onAbort = () => xhr.abort();
  if (options.signal) {
    if (options.signal.aborted) {
      clearTimeout(timeoutId);
      xhr.abort();
      throw new DOMException('Subida cancelada.', 'AbortError');
    }
    options.signal.addEventListener('abort', onAbort, { once: true });
  }

  try {
    xhr.send(file);
    await promise;
  } finally {
    clearTimeout(timeoutId);
    options.signal?.removeEventListener('abort', onAbort);
  }
}

/** Descarga un archivo desde una URL y lo guarda en Cache Storage. */
export async function downloadAndCacheMedia(
  getUrl: string,
  cacheName = 'td-media-v1',
): Promise<Response> {
  const cache = await caches.open(cacheName);
  const cached = await cache.match(getUrl);
  if (cached) {
    logger.debug('Media en caché', { url: getUrl });
    return cached;
  }

  // URL prefirmada/remota: no enviar cookies de la app.
  const response = await fetch(getUrl, { credentials: 'omit' });
  if (response.ok) {
    await cache.put(getUrl, response.clone());
  }
  return response;
}

/** Obtiene el tamaño del caché multimedia. */
export async function getMediaCacheSize(cacheName = 'td-media-v1'): Promise<number> {
  const cache = await caches.open(cacheName);
  const keys = await cache.keys();
  let total = 0;
  for (const key of keys) {
    const response = await cache.match(key);
    if (response) {
      const contentLength = response.headers.get('content-length');
      if (contentLength) total += parseInt(contentLength, 10);
    }
  }
  return total;
}

/** Limpia el caché multimedia manteniendo solo los N más recientes (LRU simplificado). */
export async function pruneMediaCache(maxEntries = 200, cacheName = 'td-media-v1'): Promise<void> {
  const cache = await caches.open(cacheName);
  const keys = await cache.keys();
  if (keys.length <= maxEntries) return;

  // Ordenar por fecha de acceso (no disponible directamente en Cache API, así que usamos orden de inserción inversa)
  const toDelete = keys.slice(0, keys.length - maxEntries);
  await Promise.all(toDelete.map(key => cache.delete(key)));
}