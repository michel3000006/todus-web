import { deleteDB, openDB, type IDBPDatabase } from 'idb';
import { DB_NAME } from '@/lib/constants';
import { logger } from '@/lib/logger';
import { DB_VERSION, migrate } from './migrations';
import type { TodusDB } from './schema';

let dbPromise: Promise<IDBPDatabase<TodusDB>> | null = null;

/** Abre (una sola vez por pestaña) la base local. */
export function getDb(): Promise<IDBPDatabase<TodusDB>> {
  if (!dbPromise) {
    dbPromise = openDB<TodusDB>(DB_NAME, DB_VERSION, {
      upgrade(db, oldVersion) {
        migrate(db, oldVersion);
      },
      blocked() {
        logger.warn('IndexedDB bloqueada por otra pestaña con una versión anterior.');
      },
      blocking() {
        logger.warn('Otra pestaña necesita actualizar IndexedDB; cerrando esta conexión.');
        void closeDb();
      },
    }).catch(error => {
      dbPromise = null;
      throw error;
    });
  }
  return dbPromise;
}

export async function closeDb(): Promise<void> {
  if (!dbPromise) return;
  const db = await dbPromise.catch(() => null);
  db?.close();
  dbPromise = null;
}

/** Solo para pruebas y para la pantalla de recuperación de datos. */
export async function deleteDatabase(): Promise<void> {
  await closeDb();
  await deleteDB(DB_NAME);
}
