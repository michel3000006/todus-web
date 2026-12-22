import { env } from '@/lib/env';

type LogLevel = 'debug' | 'info' | 'warn' | 'error';

interface LogEntry {
  ts: string;
  level: LogLevel;
  message: string;
  context?: Record<string, unknown>;
}

const MAX_ENTRIES = 200;
const buffer: LogEntry[] = [];

/** Claves cuya presencia se considera sensible y nunca se registra. */
const SENSITIVE_KEYS = /token|password|csrf|cookie|authorization/i;

function sanitize(context?: Record<string, unknown>): Record<string, unknown> | undefined {
  if (!context) return undefined;
  const clean: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(context)) {
    clean[key] = SENSITIVE_KEYS.test(key) ? '[redactado]' : value;
  }
  return clean;
}

function record(level: LogLevel, message: string, context?: Record<string, unknown>): void {
  const entry: LogEntry = {
    ts: new Date().toISOString(),
    level,
    message,
    context: sanitize(context),
  };
  buffer.push(entry);
  if (buffer.length > MAX_ENTRIES) buffer.shift();

  if (env.isDev) {
    if (level === 'error') console.error(message, entry.context ?? '');
    else if (level === 'warn') console.warn(message, entry.context ?? '');
  }
}

export const logger = {
  debug: (message: string, context?: Record<string, unknown>) => record('debug', message, context),
  info: (message: string, context?: Record<string, unknown>) => record('info', message, context),
  warn: (message: string, context?: Record<string, unknown>) => record('warn', message, context),
  error: (message: string, context?: Record<string, unknown>) => record('error', message, context),
  /** Copia de los últimos registros, para la consola de desarrollo. */
  entries: (): readonly LogEntry[] => [...buffer],
};
