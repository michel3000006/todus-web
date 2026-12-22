const dateTime = new Intl.DateTimeFormat('es-CU', {
  dateStyle: 'medium',
  timeStyle: 'short',
});

const timeOnly = new Intl.DateTimeFormat('es-CU', { timeStyle: 'short' });

const dayOnly = new Intl.DateTimeFormat('es-CU', { dateStyle: 'medium' });

const relative = new Intl.RelativeTimeFormat('es', { numeric: 'auto' });

function toDate(value: string | number | Date): Date {
  return value instanceof Date ? value : new Date(value);
}

export function formatDateTime(value: string | number | Date): string {
  return dateTime.format(toDate(value));
}

export function formatTime(value: string | number | Date): string {
  return timeOnly.format(toDate(value));
}

export function formatDate(value: string | number | Date): string {
  return dayOnly.format(toDate(value));
}

const UNITS: [Intl.RelativeTimeFormatUnit, number][] = [
  ['year', 365 * 24 * 3600],
  ['month', 30 * 24 * 3600],
  ['day', 24 * 3600],
  ['hour', 3600],
  ['minute', 60],
  ['second', 1],
];

export function formatRelative(value: string | number | Date, now: Date = new Date()): string {
  const seconds = Math.round((toDate(value).getTime() - now.getTime()) / 1000);
  const abs = Math.abs(seconds);
  for (const [unit, size] of UNITS) {
    if (abs >= size || unit === 'second') {
      return relative.format(Math.round(seconds / size), unit);
    }
  }
  return relative.format(seconds, 'second');
}

/** Hora si es hoy; fecha corta si es de otro día. */
export function formatListTimestamp(value: string | number | Date, now: Date = new Date()): string {
  const date = toDate(value);
  const sameDay =
    date.getFullYear() === now.getFullYear() &&
    date.getMonth() === now.getMonth() &&
    date.getDate() === now.getDate();
  return sameDay ? formatTime(date) : formatDate(date);
}
