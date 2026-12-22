import { z } from 'zod';

/**
 * Variables de entorno del frontend.
 *
 * `VITE_API_BASE_URL` puede quedar vacío en desarrollo: el proxy de Vite
 * reenvía `/api` a `http://127.0.0.1:8000`. En Render debe ser la URL exacta
 * del Web Service (sin barra final).
 */
const envSchema = z.object({
  VITE_API_BASE_URL: z
    .string()
    .trim()
    .refine(value => value === '' || /^https?:\/\/[^/\s]+$/.test(value), {
      message: 'VITE_API_BASE_URL debe ser una URL absoluta sin barra final o vacío',
    })
    .default(''),
  VITE_APP_NAME: z.string().trim().min(1).default('ToDus Personal'),
  VITE_ENABLE_DEV: z
    .enum(['true', 'false'])
    .default('false')
    .transform(value => value === 'true'),
});

const parsed = envSchema.safeParse({
  VITE_API_BASE_URL: import.meta.env.VITE_API_BASE_URL ?? '',
  VITE_APP_NAME: import.meta.env.VITE_APP_NAME ?? 'ToDus Personal',
  VITE_ENABLE_DEV: import.meta.env.VITE_ENABLE_DEV ?? 'false',
});

if (!parsed.success) {
  const detalle = parsed.error.issues
    .map(issue => `${issue.path.join('.') || '(env)'}: ${issue.message}`)
    .join('; ');
  throw new Error(`Configuración de entorno inválida → ${detalle}`);
}

export const env = {
  apiBaseUrl: parsed.data.VITE_API_BASE_URL.replace(/\/+$/, ''),
  appName: parsed.data.VITE_APP_NAME,
  enableDev: parsed.data.VITE_ENABLE_DEV,
  isDev: import.meta.env.DEV,
} as const;
