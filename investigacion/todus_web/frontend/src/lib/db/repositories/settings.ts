import { getDb } from '../open';
import { dbEvents } from '../events';
import type { SettingKey } from '../schema';

export interface SettingsMap {
  theme: 'light' | 'dark' | 'system';
  language: 'es';
  fontSize: 'sm' | 'base' | 'lg';
  notifications: boolean;
  autoDownloadMedia: boolean;
  mediaCacheLimitMb: number;
  sendWithEnter: boolean;
  reduceMotion: boolean;
  lastRoute: string;
}

export const DEFAULT_SETTINGS: SettingsMap = {
  theme: 'system',
  language: 'es',
  fontSize: 'base',
  notifications: false,
  autoDownloadMedia: true,
  mediaCacheLimitMb: 300,
  sendWithEnter: true,
  reduceMotion: false,
  lastRoute: '/',
};

export const settingsRepo = {
  async get<K extends SettingKey>(key: K): Promise<SettingsMap[K]> {
    const db = await getDb();
    const record = await db.get('settings', key);
    return (record?.value as SettingsMap[K] | undefined) ?? DEFAULT_SETTINGS[key];
  },

  async getAll(): Promise<SettingsMap> {
    const db = await getDb();
    const records = await db.getAll('settings');
    const values = { ...DEFAULT_SETTINGS };
    for (const record of records) {
      (values as Record<string, unknown>)[record.key] = record.value;
    }
    return values;
  },

  async set<K extends SettingKey>(key: K, value: SettingsMap[K]): Promise<void> {
    const db = await getDb();
    await db.put('settings', {
      key,
      value,
      updatedAt: new Date().toISOString(),
    });
    dbEvents.emit('settings:changed', { key, value });
  },

  async reset(): Promise<void> {
    const db = await getDb();
    await db.clear('settings');
    dbEvents.emit('settings:changed', null);
  },
};
