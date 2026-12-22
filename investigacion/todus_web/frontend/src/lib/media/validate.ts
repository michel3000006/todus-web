/** Validación de archivos multimedia antes de subir. */
export const MAX_FILE_SIZE = 100 * 1024 * 1024; // 100 MB
export const MAX_IMAGE_SIZE = 20 * 1024 * 1024; // 20 MB
export const MAX_AUDIO_SIZE = 16 * 1024 * 1024; // 16 MB
export const MAX_VIDEO_SIZE = 50 * 1024 * 1024; // 50 MB

const ALLOWED_IMAGE_MIME = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];
const ALLOWED_AUDIO_MIME = ['audio/ogg', 'audio/mp4', 'audio/m4a', 'audio/wav', 'audio/opus'];
const ALLOWED_VIDEO_MIME = ['video/mp4', 'video/webm', 'video/quicktime'];
const ALLOWED_FILE_MIME = [
  'application/pdf',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.ms-excel',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.shell',
  'application/vnd.ms-powerpoint',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  'text/plain',
  'application/zip',
];

export type MediaKind = 'image' | 'file' | 'audio' | 'voice' | 'video' | 'sticker';

export interface MediaValidationResult {
  valid: boolean;
  kind: MediaKind | null;
  error: string | null;
  size: number;
  mime: string | null;
}

export function validateMediaFile(file: File): MediaValidationResult {
  const { size, type: mime } = file;

  if (size === 0) {
    return { valid: false, kind: null, error: 'Archivo vacío', size, mime };
  }

  if (size > MAX_FILE_SIZE) {
    return { valid: false, kind: null, error: 'Archivo demasiado grande (máx. 100 MB)', size, mime };
  }

  // Determinar tipo por MIME
  if (ALLOWED_IMAGE_MIME.includes(mime)) {
    if (size > MAX_IMAGE_SIZE) {
      return { valid: false, kind: 'image', error: 'Imagen demasiado grande (máx. 20 MB)', size, mime };
    }
    return { valid: true, kind: 'image', error: null, size, mime };
  }

  if (ALLOWED_AUDIO_MIME.includes(mime)) {
    if (size > MAX_AUDIO_SIZE) {
      return { valid: false, kind: 'audio', error: 'Audio demasiado grande (máx. 16 MB)', size, mime };
    }
    return { valid: true, kind: mime.includes('ogg') || mime.includes('opus') ? 'voice' : 'audio', error: null, size, mime };
  }

  if (ALLOWED_VIDEO_MIME.includes(mime)) {
    if (size > MAX_VIDEO_SIZE) {
      return { valid: false, kind: 'video', error: 'Vídeo demasiado grande (máx. 50 MB)', size, mime };
    }
    return { valid: true, kind: 'video', error: null, size, mime };
  }

  if (ALLOWED_FILE_MIME.includes(mime)) {
    return { valid: true, kind: 'file', error: null, size, mime };
  }

  // Stickers son WebP
  if (mime === 'image/webp' && size <= MAX_IMAGE_SIZE) {
    return { valid: true, kind: 'sticker', error: null, size, mime };
  }

  return { valid: false, kind: null, error: 'Tipo de archivo no permitido', size, mime };
}

export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function isImageKind(kind: MediaKind): boolean {
  return kind === 'image' || kind === 'sticker';
}

export function isAudioKind(kind: MediaKind): boolean {
  return kind === 'audio' || kind === 'voice';
}