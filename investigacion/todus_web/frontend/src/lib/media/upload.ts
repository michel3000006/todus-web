/** Subida y descarga de multimedia mediante URLs prefirmadas del BFF. */
import { apiRequest } from '@/lib/api/client';
import { logger } from '@/lib/logger';
import { MAX_FILE_SIZE } from './validate';

const MEDIA_ENDPOINT = '/api/v1/media';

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
  const response = await apiRequest<MediaUploadResult>(`${MEDIA_ENDPOINT}/put-url`, {
    method: 'POST',
    body: { du, url, size, room, persistent, server: server ?? null, type: fileType },
  });
  return response;
}

/** Resuelve una URL de descarga para un archivo multimedia. */
export async function getMediaDownloadUrl(du: string, url: string): Promise<string> {
  const response = await apiRequest<MediaDownloadResult>(`${MEDIA_ENDPOINT}/get-url`, {
    method: 'POST',
    body: { du, url },
  });
  return response.getUrl;
}

/** Sube un archivo directamente a la URL prefirmada (PUT). */
export async function uploadMediaFile(
  putUrl: string,
  file: File,
  headers: Record<string, string> = {},
): Promise<void> {
  const controller = new AbortController();
  const timeoutMs = MAX_FILE_SIZE > 0 ? 300_000 : 60_000; // 5 min max

  const xhr = new XMLHttpRequest();
  xhr.open('PUT', putUrl, true);
  xhr.withCredentials = true;

  // Aplicar cabeceras personalizadas
  for (const [key, value] of Object.entries(headers)) {
    xhr.setRequestHeader(key, value);
  }
  xhr.setRequestHeader('Content-Type', file.type);
  xhr.setRequestHeader('Content-Length', String(file.size));

  const promise = new Promise<void>((resolve, reject) => {
    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        resolve();
      } else {
        reject(new Error(`Upload falló con status ${xhr.status}`));
      }
    };
    xhr.onerror = () => {
      reject(new Error('Error de red al subir archivo'));
    };
    xhr.ontimeout = () => {
      reject(new Error('Timeout al subir archivo'));
    };
  });

  const timeoutId = setTimeout(() => {
    xhr.abort();
    controller.abort();
  }, timeoutMs);

  try {
    xhr.send(file);
    await promise;
  } finally {
    clearTimeout(timeoutId);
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

  const response = await fetch(getUrl, { credentials: 'include' });
  if (response.ok) {
    // Clonar para guardar en caché y devolver original
    const responseClone = response.clone();
    await cache.put(getUrl, responseClone);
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