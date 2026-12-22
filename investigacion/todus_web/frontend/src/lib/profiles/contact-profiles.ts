/** Sincronización de perfiles ToDus con IndexedDB.
 *
 * `/api/v1/contacts/users-info` consulta `todus:users:getinfo` en lotes y
 * devuelve alias, biografía, fotos, toDus ID y si la cuenta existe. Aquí se
 * fusiona con el contacto local sin pisar campos manuales (nombre, notas,
 * favorito, bloqueo, presencia reciente…).
 */
import { contactsApi } from '@/lib/api/contacts';
import type { ContactDTO, UserInfoDTO } from '@/lib/api/types';
import type { ContactInput } from '@/lib/db/repositories/contacts';
import { contactsRepo } from '@/lib/db/repositories/contacts';
import type { ContactRecord, ISODate, PresenceShow } from '@/lib/db/schema';
import { logger } from '@/lib/logger';

export const DOMAIN = 'im.todus.cu';
export const PROFILE_TTL_MS = 10 * 60 * 1000;

const VALID_PRESENCE: PresenceShow[] = [
  'chat',
  'online',
  'away',
  'xa',
  'dnd',
  'offline',
  'unknown',
];

function clean(value: unknown): string | null {
  return typeof value === 'string' && value.trim() ? value.trim() : null;
}

export function normalizeMediaUrl(value: unknown): string | null {
  const raw = clean(value);
  if (!raw) return null;
  return raw.replace('s3.todus.cu', 'profile.todus.cu');
}

export function normalizeJid(value: string): string {
  const bare = value.split('/')[0]?.trim().toLowerCase() ?? '';
  if (!bare) return '';
  return bare.includes('@') ? bare : `${bare}@${DOMAIN}`;
}

export function usernameOfJid(value: string): string {
  const raw = value.split('/')[0]?.trim().toLowerCase() ?? '';
  return raw.includes('@') ? (raw.split('@')[0] ?? '') : raw;
}

function isDirectJid(value: string): boolean {
  const jid = normalizeJid(value);
  return Boolean(jid) && !jid.includes('@muclight.') && jid.includes('@');
}

function normalizePresence(value: unknown): PresenceShow | null {
  if (typeof value === 'string' && (VALID_PRESENCE as string[]).includes(value)) {
    return value as PresenceShow;
  }
  return null;
}

export function mergeUserInfoIntoContact(
  profile: UserInfoDTO,
  existing: ContactRecord | undefined,
  options: { jid?: string; now?: ISODate; source?: ContactRecord['source'] } = {},
): ContactInput {
  const now = options.now ?? new Date().toISOString();
  const username =
    usernameOfJid(profile.username || '') ||
    existing?.username ||
    usernameOfJid(options.jid || '') ||
    usernameOfJid(profile.jid || '');
  const jid = normalizeJid(options.jid || profile.jid || existing?.jid || username);
  const exists = profile.exists !== false;

  const alias = exists ? clean(profile.alias) : (existing?.alias ?? null);
  const bio = exists ? clean(profile.bio) : (existing?.bio ?? null);
  const avatarUrl = exists
    ? normalizeMediaUrl(profile.avatar_url) ?? normalizeMediaUrl(profile.avatar_thumb_url)
    : (existing?.avatarUrl ?? null);
  const avatarThumbUrl = exists
    ? normalizeMediaUrl(profile.avatar_thumb_url) ?? normalizeMediaUrl(profile.avatar_url)
    : (existing?.avatarThumbUrl ?? null);
  const todusId = exists
    ? clean(profile.todus_id) ?? existing?.todusId ?? null
    : (existing?.todusId ?? null);
  const official = exists ? Boolean(profile.official) : (existing?.official ?? false);

  return {
    jid,
    username: username || null,
    todusId,
    name: existing?.name ?? null,
    alias,
    bio,
    notes: existing?.notes ?? null,
    avatarUrl,
    avatarThumbUrl,
    official,
    exists,
    presence: existing?.presence ?? 'unknown',
    presenceText: existing?.presenceText ?? null,
    lastSeenAt: existing?.lastSeenAt ?? null,
    isFavorite: existing?.isFavorite ?? false,
    isBlocked: existing?.isBlocked ?? false,
    source: existing?.source ?? options.source ?? 'roster',
    profileFetchedAt: now,
  };
}

export function mergeContactDtoIntoContact(
  dto: ContactDTO,
  existing: ContactRecord | undefined,
  options: { now?: ISODate } = {},
): ContactInput {
  const now = options.now ?? new Date().toISOString();
  const username =
    usernameOfJid(dto.username ?? '') ||
    existing?.username ||
    usernameOfJid(dto.jid ?? '') ||
    null;
  const jid = normalizeJid(dto.jid || existing?.jid || username || '');
  const exists = dto.exists !== false;

  const incomingPresence = normalizePresence(dto.presence);
  const keepLocalPresence = Boolean(
    existing && existing.presence !== 'unknown' && incomingPresence !== null,
  );
  const presence = keepLocalPresence
    ? (existing as ContactRecord).presence
    : (incomingPresence ?? existing?.presence ?? 'unknown');
  const presenceText = keepLocalPresence
    ? ((existing as ContactRecord).presenceText ?? clean(dto.presence_text))
    : (clean(dto.presence_text) ?? existing?.presenceText ?? null);

  return {
    jid,
    username,
    todusId: exists
      ? (clean(dto.todus_id) ?? existing?.todusId ?? null)
      : (existing?.todusId ?? null),
    name: existing?.name ?? clean(dto.name) ?? null,
    alias: exists ? clean(dto.alias) : (existing?.alias ?? null),
    bio: exists ? clean(dto.bio) : (existing?.bio ?? null),
    notes: existing?.notes ?? null,
    avatarUrl: exists
      ? (normalizeMediaUrl(dto.avatar_url) ??
        normalizeMediaUrl(dto.avatar_thumb_url) ??
        existing?.avatarUrl ??
        null)
      : (existing?.avatarUrl ?? null),
    avatarThumbUrl: exists
      ? (normalizeMediaUrl(dto.avatar_thumb_url) ??
        normalizeMediaUrl(dto.avatar_url) ??
        existing?.avatarThumbUrl ??
        null)
      : (existing?.avatarThumbUrl ?? null),
    official: exists ? Boolean(dto.official) : (existing?.official ?? false),
    exists,
    presence,
    presenceText,
    lastSeenAt: clean(dto.last_seen_at) ?? existing?.lastSeenAt ?? null,
    isFavorite: existing?.isFavorite ?? false,
    isBlocked: existing?.isBlocked ?? false,
    source: existing?.source ?? 'roster',
    profileFetchedAt: now,
  };
}

export function profileNeedsRefresh(
  contact: ContactRecord | undefined,
  force = false,
  ttlMs = PROFILE_TTL_MS,
): boolean {
  if (force || !contact || !contact.profileFetchedAt) return true;
  const fetched = Date.parse(contact.profileFetchedAt);
  if (!Number.isFinite(fetched)) return true;
  return Date.now() - fetched > ttlMs;
}

function indexProfiles(items: UserInfoDTO[]): Map<string, UserInfoDTO> {
  const map = new Map<string, UserInfoDTO>();
  for (const item of items) {
    const jid = normalizeJid(item.jid || item.username || '');
    const username = usernameOfJid(item.username || jid);
    if (jid) map.set(jid, item);
    if (username) map.set(username, item);
  }
  return map;
}

function findProfile(
  items: UserInfoDTO[],
  jid: string,
  username: string,
): UserInfoDTO | undefined {
  return items.find(item => {
    const itemJid = normalizeJid(item.jid || item.username || '');
    const itemUsername = usernameOfJid(item.username || itemJid);
    return itemJid === jid || (Boolean(username) && itemUsername === username);
  });
}

const inFlight = new Map<string, Promise<void>>();

export interface SyncProfilesOptions {
  force?: boolean;
  ttlMs?: number;
  source?: ContactRecord['source'];
  throwOnError?: boolean;
}

/**
 * Asegura que los JIDs indicados tengan el perfil ToDus guardado localmente.
 * Solo consulta al BFF los que faltan o han caducado; deduplica peticiones
 * concurrentes del mismo JID.
 */
export async function syncProfilesForJids(
  jids: string[],
  options: SyncProfilesOptions = {},
): Promise<ContactRecord[]> {
  const normalized = [...new Set(jids.map(normalizeJid).filter(jid => isDirectJid(jid)))];
  if (normalized.length === 0) return [];

  const all = await contactsRepo.getAll();
  const localMap = new Map(all.map(contact => [normalizeJid(contact.jid), contact]));
  const ttlMs = options.ttlMs ?? PROFILE_TTL_MS;

  const toFetch: string[] = [];
  const pendingWaits: Promise<void>[] = [];
  const resolvers = new Map<string, () => void>();
  let firstError: unknown = null;

  for (const jid of normalized) {
    if (!profileNeedsRefresh(localMap.get(jid), options.force, ttlMs)) continue;
    const running = inFlight.get(jid);
    if (running) {
      pendingWaits.push(running);
      continue;
    }
    toFetch.push(jid);
    let resolve!: () => void;
    const promise = new Promise<void>(res => {
      resolve = res;
    });
    inFlight.set(jid, promise);
    resolvers.set(jid, resolve);
  }

  if (toFetch.length > 0) {
    try {
      const response = await contactsApi.usersInfo(toFetch.map(usernameOfJid));
      const profiles = indexProfiles(response.items);
      const current = await contactsRepo.getAll();
      const currentMap = new Map(
        current.map(contact => [normalizeJid(contact.jid), contact]),
      );
      const inputs: ContactInput[] = [];
      for (const jid of toFetch) {
        const username = usernameOfJid(jid);
        const profile = profiles.get(jid) ??
          profiles.get(username) ?? { jid, username, exists: false };
        const existing = currentMap.get(jid);
        const exists = profile.exists !== false;
        // No creamos contactos fantasma para números inexistentes.
        if (!existing && !exists) continue;
        inputs.push(
          mergeUserInfoIntoContact(profile, existing, {
            jid,
            source: options.source,
          }),
        );
      }
      if (inputs.length > 0) await contactsRepo.saveMany(inputs);
    } catch (error) {
      firstError = error;
      logger.warn('No se pudieron sincronizar perfiles ToDus', {
        jids: toFetch,
        error: String(error),
      });
    } finally {
      for (const jid of toFetch) {
        inFlight.delete(jid);
        resolvers.get(jid)?.();
      }
    }
  }

  if (pendingWaits.length > 0) await Promise.allSettled(pendingWaits);
  if (firstError && options.throwOnError) throw firstError;

  const fresh = await contactsRepo.getAll();
  const freshMap = new Map(fresh.map(contact => [normalizeJid(contact.jid), contact]));
  return normalized
    .map(jid => freshMap.get(jid))
    .filter((contact): contact is ContactRecord => Boolean(contact));
}

export interface ProfileLookup {
  jid: string;
  username: string;
  contact: ContactRecord | undefined;
  profile: UserInfoDTO | undefined;
  exists: boolean;
}

/**
 * Búsqueda explícita de un número (p. ej. desde «Iniciar chat»), con el
 * resultado real de `exists` aunque la cuenta no exista todavía localmente.
 */
export async function lookupContactProfile(jidInput: string): Promise<ProfileLookup> {
  const jid = normalizeJid(jidInput);
  const username = usernameOfJid(jid);
  const existing = await contactsRepo.get(jid);
  const response = await contactsApi.usersInfo([username]);
  const profile = findProfile(response.items, jid, username);
  if (!profile) {
    return { jid, username, contact: existing, profile: undefined, exists: false };
  }
  const exists = profile.exists !== false;
  if (exists || existing) {
    await contactsRepo.save(
      mergeUserInfoIntoContact(profile, existing, {
        jid,
        source: existing?.source ?? 'manual',
      }),
    );
  }
  const contact = await contactsRepo.get(jid);
  return { jid, username, contact, profile, exists };
}

/** Guarda en IndexedDB los contactos enriquecidos devueltos por `/contacts`. */
export async function saveContactDtos(dtos: ContactDTO[]): Promise<void> {
  if (dtos.length === 0) return;
  const all = await contactsRepo.getAll();
  const existingMap = new Map(all.map(contact => [normalizeJid(contact.jid), contact]));
  const inputs = dtos
    .map(dto => {
      const jid = normalizeJid(dto.jid || dto.username || '');
      if (!jid) return null;
      return mergeContactDtoIntoContact(dto, existingMap.get(jid));
    })
    .filter((input): input is ContactInput => Boolean(input));
  if (inputs.length > 0) await contactsRepo.saveMany(inputs);
}
