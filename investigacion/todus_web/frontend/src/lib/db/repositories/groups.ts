/** Repositorio local de grupos y miembros (IndexedDB). */
import { getDb } from '../open';
import { dbEvents } from '../events';
import type { GroupRecord, GroupMemberRecord, GroupRole } from '../schema';
import type { GroupDTO, GroupMemberDTO } from '@/lib/api/groups';

export interface GroupWriteOptions {
  /** `false` evita invalidaciones en bucle al guardar la caché de una query. */
  emit?: boolean;
}

export interface GroupEventPayload {
  action?: 'upsert' | 'remove' | 'member' | string;
  group?: GroupDTO;
  member?: GroupMemberDTO;
}

const ROLE_ORDER: Record<GroupRole, number> = {
  owner: 0,
  admin: 1,
  member: 2,
  none: 3,
};

function memberRecordKey(groupJid: string, userJid: string): [string, string] {
  return [groupJid, userJid];
}

export function groupDtoToRecord(dto: GroupDTO, fallbackNow = new Date().toISOString()): GroupRecord {
  return {
    jid: dto.jid,
    name: dto.name,
    subject: dto.subject,
    description: dto.description,
    pictureUrl: dto.picture_url,
    link: dto.link,
    adminJid: dto.admin_jid,
    adminProfile: dto.admin_profile
      ? groupMemberDtoToRecord(dto.jid, dto.admin_profile, dto.updated_at || fallbackNow)
      : null,
    isMember: dto.is_member,
    role: dto.role,
    memberCount: dto.member_count,
    config: dto.config,
    updatedAt: dto.updated_at || fallbackNow,
  };
}

export function groupRecordToDto(record: GroupRecord): GroupDTO {
  return {
    jid: record.jid,
    name: record.name,
    subject: record.subject,
    description: record.description,
    picture_url: record.pictureUrl,
    link: record.link,
    admin_jid: record.adminJid,
    admin_profile: record.adminProfile
      ? groupMemberRecordToDto(record.adminProfile)
      : null,
    is_member: record.isMember,
    role: record.role,
    member_count: record.memberCount,
    config: record.config,
    updated_at: record.updatedAt,
  };
}

export function groupMemberDtoToRecord(
  groupJid: string,
  dto: GroupMemberDTO,
  updatedAt = new Date().toISOString(),
): GroupMemberRecord {
  return {
    groupJid: dto.group_jid || groupJid,
    userJid: dto.user_jid,
    username: dto.username,
    name: dto.name,
    alias: dto.alias,
    bio: dto.bio,
    avatarUrl: dto.avatar_url,
    avatarThumbUrl: dto.avatar_thumb_url,
    todusId: dto.todus_id,
    official: dto.official,
    exists: dto.exists,
    presence: dto.presence,
    presenceText: dto.presence_text,
    role: dto.role,
    affiliation: dto.affiliation,
    updatedAt,
  };
}

export function groupMemberRecordToDto(record: GroupMemberRecord): GroupMemberDTO {
  return {
    group_jid: record.groupJid,
    user_jid: record.userJid,
    username: record.username,
    name: record.name,
    alias: record.alias ?? null,
    bio: record.bio ?? null,
    avatar_url: record.avatarUrl,
    avatar_thumb_url: record.avatarThumbUrl ?? null,
    todus_id: record.todusId ?? null,
    official: record.official ?? false,
    exists: record.exists !== false,
    presence: record.presence ?? 'unknown',
    presence_text: record.presenceText ?? null,
    role: record.role,
    affiliation: record.affiliation,
  };
}

function sortMembers(members: GroupMemberRecord[]): GroupMemberRecord[] {
  return [...members].sort((a, b) => {
    const roleDiff = ROLE_ORDER[a.role] - ROLE_ORDER[b.role];
    if (roleDiff !== 0) return roleDiff;
    const aLabel = a.name ?? a.alias ?? a.username ?? a.userJid;
    const bLabel = b.name ?? b.alias ?? b.username ?? b.userJid;
    return aLabel.localeCompare(bLabel);
  });
}

export const groupsRepo = {
  async getAll(): Promise<GroupRecord[]> {
    const db = await getDb();
    const groups = await db.getAll('groups');
    return groups.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  },

  async get(jid: string): Promise<GroupRecord | undefined> {
    const db = await getDb();
    return db.get('groups', jid);
  },

  async save(dto: GroupDTO, options: GroupWriteOptions = {}): Promise<GroupRecord> {
    const db = await getDb();
    const record = groupDtoToRecord(dto);
    await db.put('groups', record);
    if (options.emit !== false) {
      dbEvents.emit('groups:changed', { action: 'save', jid: dto.jid });
    }
    return record;
  },

  async saveMany(dtos: GroupDTO[], options: GroupWriteOptions = {}): Promise<void> {
    if (dtos.length === 0) return;
    const db = await getDb();
    const tx = db.transaction('groups', 'readwrite');
    const now = new Date().toISOString();
    for (const dto of dtos) {
      await tx.store.put(groupDtoToRecord(dto, now));
    }
    await tx.done;
    if (options.emit !== false) {
      dbEvents.emit('groups:changed', { action: 'saveMany', count: dtos.length });
    }
  },

  async remove(jid: string, options: GroupWriteOptions = {}): Promise<void> {
    const db = await getDb();
    const tx = db.transaction(['groups', 'group_members'], 'readwrite');
    await tx.objectStore('groups').delete(jid);
    const memberKeys = await tx.objectStore('group_members').index('by_group').getAllKeys(jid);
    for (const key of memberKeys) {
      await tx.objectStore('group_members').delete(key);
    }
    await tx.done;
    if (options.emit !== false) {
      dbEvents.emit('groups:changed', { action: 'remove', jid });
    }
  },

  async getMembers(groupJid: string): Promise<GroupMemberRecord[]> {
    const db = await getDb();
    const members = await db.getAllFromIndex('group_members', 'by_group', groupJid);
    return sortMembers(members);
  },

  async saveMembers(
    groupJid: string,
    members: GroupMemberDTO[],
    options: GroupWriteOptions = {},
  ): Promise<void> {
    const db = await getDb();
    const tx = db.transaction(['groups', 'group_members'], 'readwrite');
    const now = new Date().toISOString();
    const keys = await tx.objectStore('group_members').index('by_group').getAllKeys(groupJid);
    for (const key of keys) {
      await tx.objectStore('group_members').delete(key);
    }
    const seen = new Set<string>();
    for (const dto of members) {
      if (seen.has(dto.user_jid)) continue;
      seen.add(dto.user_jid);
      await tx
        .objectStore('group_members')
        .put(groupMemberDtoToRecord(groupJid, dto, now));
    }
    const existing = await tx.objectStore('groups').get(groupJid);
    if (existing) {
      await tx.objectStore('groups').put({
        ...existing,
        memberCount: members.length,
        updatedAt: now,
      });
    }
    await tx.done;
    if (options.emit !== false) {
      dbEvents.emit('groups:changed', {
        action: 'members',
        jid: groupJid,
        count: members.length,
      });
    }
  },

  /** Aplica un evento SSE `group` (`upsert`, `remove` o `member`). */
  async applyEvent(payload: GroupEventPayload): Promise<void> {
    const group = payload.group;
    if (!group?.jid) return;
    if (payload.action === 'remove') {
      await this.remove(group.jid);
      return;
    }
    const db = await getDb();
    const tx = db.transaction(['groups', 'group_members'], 'readwrite');
    const now = new Date().toISOString();
    await tx.objectStore('groups').put(groupDtoToRecord(group, now));
    if (payload.action === 'member' && payload.member) {
      await tx
        .objectStore('group_members')
        .put(groupMemberDtoToRecord(group.jid, payload.member, now));
    }
    await tx.done;
    dbEvents.emit('groups:changed', {
      action: payload.action ?? 'upsert',
      jid: group.jid,
      member: payload.member?.user_jid ?? null,
    });
  },

  async clear(options: GroupWriteOptions = {}): Promise<void> {
    const db = await getDb();
    const tx = db.transaction(['groups', 'group_members'], 'readwrite');
    await tx.objectStore('groups').clear();
    await tx.objectStore('group_members').clear();
    await tx.done;
    if (options.emit !== false) {
      dbEvents.emit('groups:changed', { action: 'clear' });
    }
  },
};

export function groupMemberKey(groupJid: string, userJid: string): [string, string] {
  return memberRecordKey(groupJid, userJid);
}
