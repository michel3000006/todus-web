import type { GroupMemberDTO, GroupRole } from '@/lib/api/groups';
import type { ContactRecord, PresenceShow } from '@/lib/db/schema';
import { formatPhone } from '@/lib/format/phone';
import { normalizeMediaUrl, normalizeJid, usernameOfJid } from '@/lib/profiles/contact-profiles';

const ROLE_LABELS: Record<GroupRole, string> = {
  owner: 'Propietario',
  admin: 'Administrador',
  member: 'Miembro',
  none: 'Sin rol',
};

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

function asPresence(value: unknown): PresenceShow | null {
  return typeof value === 'string' && (VALID_PRESENCE as string[]).includes(value)
    ? (value as PresenceShow)
    : null;
}

export function groupRoleLabel(role: GroupRole): string {
  return ROLE_LABELS[role] ?? 'Miembro';
}

export interface SelfProfileFallback {
  displayName?: string | null;
  avatarUrl?: string | null;
  todusId?: string | null;
}

export interface MemberDisplayProfile {
  jid: string;
  username: string | null;
  displayName: string;
  alias: string | null;
  phone: string | null;
  avatarUrl: string | null;
  bio: string | null;
  todusId: string | null;
  official: boolean;
  exists: boolean;
  presence: PresenceShow;
  presenceText: string | null;
}

/** Combina el miembro del grupo con su perfil local (foto, alias, bio…). */
export function resolveMemberProfile(
  member: GroupMemberDTO | null | undefined,
  options: {
    jid?: string | null;
    contact?: ContactRecord;
    self?: SelfProfileFallback | null;
  } = {},
): MemberDisplayProfile | null {
  const jid = normalizeJid(member?.user_jid || options.jid || '');
  if (!jid) return null;

  const contact = options.contact;
  const username =
    clean(member?.username) || usernameOfJid(jid) || clean(contact?.username) || null;
  const phone = username && /^53\d{8}$/.test(username) ? formatPhone(username) : null;
  const exists = !(contact?.exists === false || member?.exists === false);
  const name =
    clean(contact?.name) ??
    clean(member?.name) ??
    clean(options.self?.displayName) ??
    null;
  const alias = clean(contact?.alias) ?? clean(member?.alias) ?? null;
  const displayName = name ?? alias ?? phone ?? username ?? jid;
  const avatarCandidate = exists
    ? contact?.avatarUrl ??
      contact?.avatarThumbUrl ??
      member?.avatar_url ??
      member?.avatar_thumb_url ??
      options.self?.avatarUrl ??
      null
    : null;
  const bio = clean(contact?.bio) ?? clean(member?.bio) ?? null;
  const todusId =
    clean(contact?.todusId) ??
    clean(member?.todus_id) ??
    clean(options.self?.todusId) ??
    null;
  const official = Boolean(contact?.official || member?.official);
  const localPresence =
    contact && contact.presence !== 'unknown' ? asPresence(contact.presence) : null;
  const memberPresence = asPresence(member?.presence);
  const presence =
    localPresence ?? memberPresence ?? asPresence(contact?.presence) ?? 'unknown';
  const presenceText =
    clean(contact?.presenceText) ?? clean(member?.presence_text) ?? null;

  return {
    jid,
    username,
    displayName,
    alias: alias && alias !== displayName ? alias : null,
    phone,
    avatarUrl: normalizeMediaUrl(avatarCandidate),
    bio,
    todusId,
    official,
    exists,
    presence,
    presenceText,
  };
}

export function memberDisplayName(
  member: GroupMemberDTO,
  contact?: ContactRecord,
  self?: SelfProfileFallback | null,
): string {
  return (
    resolveMemberProfile(member, { contact, self })?.displayName ??
    member.name?.trim() ??
    member.username?.trim() ??
    member.user_jid
  );
}

export function groupMembersLabel(count: number | null): string {
  if (count === null) return 'Grupo';
  return count === 1 ? '1 miembro' : `${count} miembros`;
}

export function canManageGroup(role: GroupRole): boolean {
  return role === 'owner' || role === 'admin';
}

export function parseMemberList(value: string): string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const token of value.split(/[\s,;]+/)) {
    const cleanToken = token.trim();
    if (!cleanToken || seen.has(cleanToken)) continue;
    seen.add(cleanToken);
    result.push(cleanToken);
  }
  return result;
}

export function decodeRouteParam(value: string | undefined): string {
  if (!value) return '';
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}
