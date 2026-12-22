import { z } from 'zod';

/**
 * Normaliza el teléfono a `53` + 8 dígitos.
 * Acepta 8 dígitos, o 10 con prefijo 53. Rechaza cualquier otra cosa.
 */
export function normalizePhone(raw: string): string | null {
  const digits = raw.replace(/\D/g, '');
  if (digits.length === 8) return `53${digits}`;
  if (digits.length === 10 && digits.startsWith('53')) return digits;
  return null;
}

export function isValidPhone(raw: string): boolean {
  return normalizePhone(raw) !== null;
}

/** Formato visible: código de país y número local agrupados. */
export function formatPhone(phone: string): string {
  const digits = phone.replace(/\D/g, '');
  const local = digits.startsWith('53') && digits.length === 10 ? digits.slice(2) : digits;
  if (local.length !== 8) return phone;
  return `+53 ${local.slice(0, 4)} ${local.slice(4)}`;
}

export const phoneSchema = z
  .string()
  .min(1, 'Escribe tu teléfono')
  .refine(value => normalizePhone(value) !== null, {
    message: 'Deben ser 8 dígitos (o 10 si incluye el 53)',
  });
