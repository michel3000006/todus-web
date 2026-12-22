import { es, type Translation } from '@/locales/es';

/**
 * i18n mínima: un diccionario tipado y un acceso por ruta punteada.
 * Añadir `en.ts` en el futuro no obliga a refactorizar llamadas.
 */
const dictionaries = { es } as const;

export type Locale = keyof typeof dictionaries;

let current: Locale = 'es';

export function setLocale(locale: Locale): void {
  current = locale;
  document.documentElement.lang = locale === 'es' ? 'es-CU' : locale;
}

export function getLocale(): Locale {
  return current;
}

type Leaks<T, Prefix extends string = ''> = {
  [K in keyof T & string]: T[K] extends string
    ? `${Prefix}${K}`
    : Leaks<T[K], `${Prefix}${K}.`>;
}[keyof T & string];

export type TranslationKey = Leaks<Translation>;

export function t(key: TranslationKey): string {
  const parts = key.split('.');
  let value: unknown = dictionaries[current];
  for (const part of parts) {
    if (typeof value !== 'object' || value === null) return key;
    value = (value as Record<string, unknown>)[part];
  }
  return typeof value === 'string' ? value : key;
}
