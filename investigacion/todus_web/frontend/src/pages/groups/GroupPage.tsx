import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { clsx } from 'clsx';
import { PageBody, PageHeader } from '@/components/layout/page-header';
import { Avatar } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { ErrorState, LoadingState } from '@/components/ui/states';
import {
  isGroupForbiddenError,
  type GroupDTO,
} from '@/lib/api/groups';
import { messageForError } from '@/lib/api/errors';
import { logger } from '@/lib/logger';
import { normalizeJid, syncProfilesForJids } from '@/lib/profiles/contact-profiles';
import { useGroup, useGroupMembers, useGroupsLiveUpdates, useLeaveGroup } from '@/hooks/use-groups';
import { useSessionStore } from '@/stores/session';
import { toast } from '@/stores/ui';
import ConfirmModal from './ConfirmModal';
import GroupInfoTab from './GroupInfoTab';
import GroupMembersTab from './GroupMembersTab';
import { canManageGroup, decodeRouteParam, groupMembersLabel } from './utils';

type TabId = 'chat' | 'members' | 'info';

const TABS: readonly { id: TabId; label: string }[] = [
  { id: 'chat', label: 'Chat' },
  { id: 'members', label: 'Miembros' },
  { id: 'info', label: 'Info' },
];

function GroupChatSummary({
  group,
  onOpenChat,
}: {
  group: GroupDTO;
  onOpenChat: () => void;
}) {
  return (
    <Card className="flex flex-col items-start gap-3">
      <div className="flex items-center gap-3">
        <Avatar name={group.name} jid={group.jid} url={group.picture_url} size={48} />
        <div className="min-w-0">
          <p className="truncate text-[16px] font-semibold">{group.name}</p>
          <p className="text-[12px] text-[var(--muted)]">
            {groupMembersLabel(group.member_count)}
          </p>
        </div>
      </div>
      <p className="text-[13px] text-[var(--muted)]">
        Entra al chat del grupo para enviar mensajes de texto y multimedia.
      </p>
      <Button onClick={onOpenChat}>Abrir chat del grupo</Button>
    </Card>
  );
}

export default function GroupPage() {
  const params = useParams<{ jid: string }>();
  const jid = decodeRouteParam(params.jid);
  const navigate = useNavigate();
  const account = useSessionStore(state => state.account);
  const [tab, setTab] = useState<TabId>('info');
  const [leaveOpen, setLeaveOpen] = useState(false);

  useGroupsLiveUpdates();
  const groupQuery = useGroup(jid);
  const membersQuery = useGroupMembers(jid);
  const leaveMutation = useLeaveGroup();

  useEffect(() => {
    if (!account || !groupQuery.data || membersQuery.isPending) return;
    const self = account.jid ? normalizeJid(account.jid) : '';
    const jids = [
      ...(membersQuery.data?.items.map(member => member.user_jid) ?? []),
      groupQuery.data.admin_jid,
    ]
      .filter((value): value is string => Boolean(value))
      .map(normalizeJid)
      .filter(jid => jid && jid !== self && !jid.includes('@muclight.'));
    const unique = [...new Set(jids)];
    if (unique.length === 0) return;
    void syncProfilesForJids(unique, { source: 'group' }).catch(error => {
      logger.warn('No se pudieron cargar los perfiles de los miembros del grupo', {
        jid: groupQuery.data?.jid,
        error: String(error),
      });
    });
  }, [account, groupQuery.data, membersQuery.data?.items, membersQuery.isPending]);

  const group = groupQuery.data;
  const fallbackTitle = jid ? jid.split('@')[0] ?? 'Grupo' : 'Grupo';

  const handleLeave = async () => {
    if (!group) return;
    try {
      await leaveMutation.mutateAsync(group.jid);
      toast('success', 'Saliste del grupo.');
      setLeaveOpen(false);
      navigate('/groups');
    } catch (err) {
      setLeaveOpen(false);
      toast(
        'error',
        isGroupForbiddenError(err)
          ? 'No tienes permiso para salir de este grupo.'
          : messageForError(err),
      );
    }
  };

  if (!jid) {
    return (
      <>
        <PageHeader title="Grupo" description="Detalle del grupo" />
        <PageBody>
          <ErrorState title="Grupo no válido" message="Falta el identificador del grupo." />
        </PageBody>
      </>
    );
  }

  if (groupQuery.isPending && !group) {
    return (
      <>
        <PageHeader title={fallbackTitle} description="Cargando grupo…" />
        <PageBody>
          <LoadingState label="Cargando grupo…" />
        </PageBody>
      </>
    );
  }

  if (groupQuery.isError && !group) {
    return (
      <>
        <PageHeader
          title={fallbackTitle}
          description="Detalle del grupo"
          actions={
            <Button variant="ghost" size="sm" onClick={() => navigate('/groups')}>
              Volver
            </Button>
          }
        />
        <PageBody>
          <ErrorState
            title={
              isGroupForbiddenError(groupQuery.error)
                ? 'No tienes permiso para ver este grupo'
                : 'No se pudo cargar el grupo'
            }
            message={messageForError(groupQuery.error)}
            onRetry={() => void groupQuery.refetch()}
          />
        </PageBody>
      </>
    );
  }

  if (!group) {
    return (
      <>
        <PageHeader title={fallbackTitle} description="Detalle del grupo" />
        <PageBody>
          <ErrorState title="Grupo no encontrado" message="No hay información de este grupo." />
        </PageBody>
      </>
    );
  }

  const description =
    group.subject?.trim() || group.description?.trim() || 'Detalle del grupo';
  const canManage = canManageGroup(group.role);
  const selfProfile = account
    ? {
        displayName: account.display_name,
        avatarUrl: account.avatar_url,
        todusId: account.todus_id,
      }
    : null;
  const adminJid = group.admin_jid ? normalizeJid(group.admin_jid) : '';
  const adminMember = adminJid
    ? membersQuery.data?.items.find(member => normalizeJid(member.user_jid) === adminJid) ?? null
    : null;

  return (
    <>
      <PageHeader
        title={group.name}
        description={description}
        actions={
          <>
            <Button variant="ghost" size="sm" onClick={() => navigate('/groups')}>
              Volver
            </Button>
            <Button variant="danger" size="sm" onClick={() => setLeaveOpen(true)}>
              Salir
            </Button>
          </>
        }
      />
      <PageBody>
        <div
          role="tablist"
          aria-label="Secciones del grupo"
          className="mb-4 flex gap-1 border-b border-[var(--border)]"
        >
          {TABS.map(item => (
            <button
              key={item.id}
              type="button"
              role="tab"
              id={`group-tab-${item.id}`}
              aria-selected={tab === item.id}
              aria-controls={`group-panel-${item.id}`}
              tabIndex={tab === item.id ? 0 : -1}
              onClick={() => setTab(item.id)}
              className={clsx(
                'px-3 py-2 text-[14px] font-medium transition-colors',
                tab === item.id
                  ? 'border-b-2 border-[var(--primary)] text-[var(--primary-strong)]'
                  : 'text-[var(--muted)] hover:text-[var(--text)]',
              )}
            >
              {item.label}
            </button>
          ))}
        </div>

        <div
          role="tabpanel"
          id={`group-panel-${tab}`}
          aria-labelledby={`group-tab-${tab}`}
          tabIndex={0}
        >
          {tab === 'chat' ? (
            <GroupChatSummary
              group={group}
              onOpenChat={() => navigate(`/chats/${encodeURIComponent(group.jid)}`)}
            />
          ) : tab === 'members' ? (
            <GroupMembersTab
              group={group}
              members={membersQuery.data?.items ?? []}
              loading={membersQuery.isPending}
              error={membersQuery.error}
              onRetry={() => void membersQuery.refetch()}
              currentUserJid={account?.jid ?? null}
              selfProfile={selfProfile}
            />
          ) : (
            <GroupInfoTab
              group={group}
              canManage={canManage}
              adminMember={adminMember}
              currentUserJid={account?.jid ?? null}
              selfProfile={selfProfile}
            />
          )}
        </div>
      </PageBody>

      {leaveOpen ? (
        <ConfirmModal
          title="Salir del grupo"
          message={`¿Salir del grupo «${group.name}»? Dejarás de recibir sus mensajes.`}
          confirmLabel="Salir del grupo"
          danger
          loading={leaveMutation.isPending}
          onConfirm={() => void handleLeave()}
          onClose={() => setLeaveOpen(false)}
        />
      ) : null}
    </>
  );
}
