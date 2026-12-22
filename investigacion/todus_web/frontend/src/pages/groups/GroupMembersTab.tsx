import { useState, type FormEvent } from 'react';
import { UserPlus, UsersRound } from 'lucide-react';
import { Avatar } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Modal } from '@/components/ui/modal';
import { EmptyState, ErrorState, LoadingState } from '@/components/ui/states';
import {
  isGroupForbiddenError,
  type GroupDTO,
  type GroupMemberDTO,
  type GroupRole,
} from '@/lib/api/groups';
import { messageForError } from '@/lib/api/errors';
import { isOnlinePresence, presenceLabel } from '@/lib/format/presence';
import { normalizeJid } from '@/lib/profiles/contact-profiles';
import { useAddGroupMembers, useDemoteGroupMember, useExpelGroupMembers, usePromoteGroupMember } from '@/hooks/use-groups';
import { useLocalContacts } from '@/hooks/use-contact-profiles';
import { toast } from '@/stores/ui';
import ConfirmModal from './ConfirmModal';
import {
  canManageGroup,
  groupRoleLabel,
  memberDisplayName,
  parseMemberList,
  resolveMemberProfile,
  type SelfProfileFallback,
} from './utils';

const PRESENCE_COLORS: Record<string, string> = {
  chat: 'bg-[var(--success)]',
  online: 'bg-[var(--success)]',
  away: 'bg-[var(--warning)]',
  xa: 'bg-[var(--muted)]',
  dnd: 'bg-[var(--danger)]',
  offline: 'bg-[var(--border)]',
  unknown: 'bg-[var(--border)]',
};

function roleTone(role: GroupRole): 'primary' | 'warning' | 'neutral' {
  if (role === 'owner') return 'primary';
  if (role === 'admin') return 'warning';
  return 'neutral';
}

function AddMembersModal({
  groupJid,
  onClose,
}: {
  groupJid: string;
  onClose: () => void;
}) {
  const mutation = useAddGroupMembers();
  const [raw, setRaw] = useState('');
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const members = parseMemberList(raw);
    if (members.length === 0) {
      setError('Escribe al menos un teléfono o JID.');
      return;
    }
    if (members.length > 100) {
      setError('Puedes añadir como máximo 100 miembros a la vez.');
      return;
    }
    setError(null);
    try {
      await mutation.mutateAsync({ jid: groupJid, members });
      toast('success', 'Miembros añadidos.');
      onClose();
    } catch (err) {
      setError(
        isGroupForbiddenError(err)
          ? 'No tienes permiso para añadir miembros.'
          : messageForError(err),
      );
    }
  };

  return (
    <Modal
      open
      onClose={mutation.isPending ? () => undefined : onClose}
      title="Añadir miembros"
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={mutation.isPending}>
            Cancelar
          </Button>
          <Button
            type="submit"
            form="add-group-members-form"
            loading={mutation.isPending}
          >
            Añadir
          </Button>
        </>
      }
    >
      <form
        id="add-group-members-form"
        className="flex flex-col gap-3"
        onSubmit={handleSubmit}
      >
        <div className="flex flex-col gap-1.5">
          <label
            htmlFor="add-members-list"
            className="text-[13px] font-medium text-[var(--text)]"
          >
            Personas
          </label>
          <textarea
            id="add-members-list"
            className="td-input min-h-24 resize-y"
            value={raw}
            onChange={event => setRaw(event.target.value)}
            disabled={mutation.isPending}
            placeholder="5356666666, 5357777777@im.todus.cu"
          />
          <p className="text-[12px] text-[var(--muted)]">
            Teléfonos o JIDs separados por comas o líneas.
          </p>
        </div>
        {error ? (
          <p role="alert" className="text-[13px] text-[var(--danger)]">
            {error}
          </p>
        ) : null}
      </form>
    </Modal>
  );
}

export interface GroupMembersTabProps {
  group: GroupDTO;
  members: GroupMemberDTO[];
  loading: boolean;
  error: unknown;
  onRetry: () => void;
  currentUserJid: string | null;
  selfProfile?: SelfProfileFallback | null;
}

export default function GroupMembersTab({
  group,
  members,
  loading,
  error,
  onRetry,
  currentUserJid,
  selfProfile,
}: GroupMembersTabProps) {
  const localContacts = useLocalContacts(members.map(member => member.user_jid));
  const promote = usePromoteGroupMember();
  const demote = useDemoteGroupMember();
  const expel = useExpelGroupMembers();
  const [addOpen, setAddOpen] = useState(false);
  const [expelTarget, setExpelTarget] = useState<GroupMemberDTO | null>(null);

  const canManage = canManageGroup(group.role);
  const canChangeRoles = group.role === 'owner';

  const displayNameFor = (member: GroupMemberDTO) => {
    const isSelf = Boolean(currentUserJid && member.user_jid === currentUserJid);
    return memberDisplayName(
      member,
      localContacts[normalizeJid(member.user_jid)],
      isSelf ? selfProfile : null,
    );
  };

  const handlePromote = async (member: GroupMemberDTO) => {
    try {
      await promote.mutateAsync({ jid: group.jid, member: member.user_jid });
      toast('success', `${displayNameFor(member)} ahora es administrador.`);
    } catch (err) {
      toast(
        'error',
        isGroupForbiddenError(err)
          ? 'No tienes permiso para promover miembros.'
          : messageForError(err),
      );
    }
  };

  const handleDemote = async (member: GroupMemberDTO) => {
    try {
      await demote.mutateAsync({ jid: group.jid, member: member.user_jid });
      toast('success', `${displayNameFor(member)} ahora es miembro.`);
    } catch (err) {
      toast(
        'error',
        isGroupForbiddenError(err)
          ? 'No tienes permiso para degradar administradores.'
          : messageForError(err),
      );
    }
  };

  const handleExpel = async () => {
    if (!expelTarget) return;
    try {
      await expel.mutateAsync({
        jid: group.jid,
        members: [expelTarget.user_jid],
      });
      toast('success', 'Miembro expulsado.');
      setExpelTarget(null);
    } catch (err) {
      setExpelTarget(null);
      toast(
        'error',
        isGroupForbiddenError(err)
          ? 'No tienes permiso para expulsar miembros.'
          : messageForError(err),
      );
    }
  };

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-[13px] text-[var(--muted)]">
          {members.length === 1 ? '1 miembro' : `${members.length} miembros`}
        </p>
        {canManage ? (
          <Button
            size="sm"
            icon={<UserPlus size={15} aria-hidden="true" />}
            onClick={() => setAddOpen(true)}
          >
            Añadir miembros
          </Button>
        ) : null}
      </div>

      {loading && members.length === 0 ? (
        <LoadingState label="Cargando miembros…" />
      ) : error && members.length === 0 ? (
        <ErrorState
          title="No se pudieron cargar los miembros"
          message={messageForError(error)}
          onRetry={onRetry}
        />
      ) : members.length === 0 ? (
        <EmptyState
          icon={UsersRound}
          title="Sin miembros visibles"
          description="No se recibió la lista de miembros del grupo."
        />
      ) : (
        <Card className="overflow-hidden p-0">
          <ul className="divide-y divide-[var(--border)]">
            {members.map(member => {
              const isSelf = Boolean(currentUserJid && member.user_jid === currentUserJid);
              const contact = localContacts[normalizeJid(member.user_jid)];
              const profile = resolveMemberProfile(member, {
                contact,
                self: isSelf ? selfProfile : null,
              });
              const displayName = profile?.displayName ?? displayNameFor(member);
              const canExpelMember =
                !isSelf &&
                member.role !== 'owner' &&
                (group.role === 'owner' ||
                  (group.role === 'admin' && member.role === 'member'));
              const promoting =
                promote.isPending && promote.variables?.member === member.user_jid;
              const demoting =
                demote.isPending && demote.variables?.member === member.user_jid;
              const presenceValue = profile?.presence ?? 'unknown';
              const usernameLabel =
                profile?.phone ?? profile?.username ?? member.username ?? member.user_jid;
              return (
                <li
                  key={member.user_jid}
                  className="flex flex-wrap items-center gap-3 px-3 py-2.5"
                >
                  <div className="relative shrink-0">
                    <Avatar
                      name={displayName}
                      jid={member.user_jid}
                      url={profile?.avatarUrl ?? member.avatar_url}
                      size={38}
                    />
                    {profile?.exists !== false && isOnlinePresence(presenceValue) ? (
                      <span
                        aria-label="En línea"
                        className="absolute bottom-0 right-0 h-2.5 w-2.5 rounded-full border-2 border-[var(--surface)] bg-[var(--success)]"
                      />
                    ) : null}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <p className="truncate text-[14px] font-medium">
                        {displayName}
                        {isSelf ? (
                          <span className="ml-1 text-[12px] text-[var(--muted)]">(tú)</span>
                        ) : null}
                      </p>
                      {profile?.alias ? (
                        <span className="truncate text-[12px] text-[var(--muted)]">
                          ({profile.alias})
                        </span>
                      ) : null}
                      {profile?.official ? (
                        <Badge tone="primary" className="text-[10px]">
                          Oficial
                        </Badge>
                      ) : null}
                      {profile?.todusId ? (
                        <Badge className="text-[10px]">toDus: {profile.todusId}</Badge>
                      ) : null}
                    </div>
                    <div className="flex flex-wrap items-center gap-2 text-[12px] text-[var(--muted)]">
                      <span className="truncate">{usernameLabel}</span>
                      {profile?.exists === false ? (
                        <Badge tone="warning" className="text-[10px]">
                          Cuenta no encontrada
                        </Badge>
                      ) : (
                        <span className="flex items-center gap-1.5">
                          <span
                            className={`h-2 w-2 shrink-0 rounded-full ${
                              PRESENCE_COLORS[presenceValue] || PRESENCE_COLORS.unknown
                            }`}
                            aria-hidden="true"
                          />
                          <span className="truncate">
                            {presenceLabel(presenceValue, profile?.presenceText)}
                          </span>
                        </span>
                      )}
                    </div>
                    {profile?.bio ? (
                      <p className="truncate text-[12px] text-[var(--muted)]">
                        {profile.bio}
                      </p>
                    ) : null}
                  </div>
                  <Badge tone={roleTone(member.role)}>{groupRoleLabel(member.role)}</Badge>
                  <div className="flex shrink-0 items-center gap-1">
                    {canChangeRoles && member.role === 'member' && !isSelf ? (
                      <Button
                        size="sm"
                        variant="ghost"
                        loading={promoting}
                        aria-label={`Promover a ${displayName}`}
                        onClick={() => void handlePromote(member)}
                      >
                        Promover
                      </Button>
                    ) : null}
                    {canChangeRoles && member.role === 'admin' && !isSelf ? (
                      <Button
                        size="sm"
                        variant="ghost"
                        loading={demoting}
                        aria-label={`Degradar a ${displayName}`}
                        onClick={() => void handleDemote(member)}
                      >
                        Degradar
                      </Button>
                    ) : null}
                    {canExpelMember ? (
                      <Button
                        size="sm"
                        variant="ghost"
                        className="text-[var(--danger)]"
                        aria-label={`Expulsar a ${displayName}`}
                        onClick={() => setExpelTarget(member)}
                      >
                        Expulsar
                      </Button>
                    ) : null}
                  </div>
                </li>
              );
            })}
          </ul>
        </Card>
      )}

      {!canManage ? (
        <p className="text-[12px] text-[var(--muted)]">
          Solo propietarios y administradores pueden añadir o expulsar miembros.
        </p>
      ) : null}

      {addOpen ? (
        <AddMembersModal groupJid={group.jid} onClose={() => setAddOpen(false)} />
      ) : null}

      {expelTarget ? (
        <ConfirmModal
          title="Expulsar miembro"
          message={`¿Expulsar a ${displayNameFor(expelTarget)} del grupo?`}
          confirmLabel="Expulsar"
          danger
          loading={expel.isPending}
          onConfirm={() => void handleExpel()}
          onClose={() => setExpelTarget(null)}
        />
      ) : null}
    </div>
  );
}
