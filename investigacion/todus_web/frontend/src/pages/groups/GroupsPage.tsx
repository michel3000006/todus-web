import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ChevronRight as ChevronRightIcon, Link2, Plus, UsersRound } from 'lucide-react';
import { PageBody, PageHeader } from '@/components/layout/page-header';
import { Avatar } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { EmptyState, ErrorState, LoadingState } from '@/components/ui/states';
import { messageForError } from '@/lib/api/errors';
import { VirtualList } from '@/components/ui/virtual-list';
import { useGroupsLiveUpdates, useGroupsList } from '@/hooks/use-groups';
import CreateGroupModal from './CreateGroupModal';
import JoinGroupModal from './JoinGroupModal';
import { groupMembersLabel, groupRoleLabel } from './utils';

export default function GroupsPage() {
  const navigate = useNavigate();
  const [createOpen, setCreateOpen] = useState(false);
  const [joinOpen, setJoinOpen] = useState(false);
  useGroupsLiveUpdates();
  const query = useGroupsList();

  const groups = query.data?.pages.flatMap(page => page.items) ?? [];
  const hasGroups = groups.length > 0;

  const openCreated = (jid: string | null) => {
    setCreateOpen(false);
    if (jid) navigate(`/groups/${encodeURIComponent(jid)}`);
  };

  const openJoined = (jid: string | null) => {
    setJoinOpen(false);
    if (jid) navigate(`/groups/${encodeURIComponent(jid)}`);
  };

  return (
    <>
      <PageHeader
        title="Grupos"
        description="Grupos MUC de ToDus."
        actions={
          <>
            <Button
              variant="secondary"
              size="sm"
              icon={<Link2 size={16} aria-hidden="true" />}
              onClick={() => setJoinOpen(true)}
            >
              Unirse por enlace
            </Button>
            <Button
              size="sm"
              icon={<Plus size={16} aria-hidden="true" />}
              onClick={() => setCreateOpen(true)}
            >
              Crear grupo
            </Button>
          </>
        }
      />
      <PageBody>
        {query.isPending ? (
          <LoadingState label="Cargando grupos…" />
        ) : query.isError && !hasGroups ? (
          <ErrorState
            title="No se pudieron cargar los grupos"
            message={messageForError(query.error)}
            onRetry={() => void query.refetch()}
          />
        ) : !hasGroups ? (
          <EmptyState
            icon={UsersRound}
            title="Sin grupos todavía"
            description="Crea un grupo o únete con un enlace de invitación."
            action={
              <div className="mt-2 flex flex-wrap justify-center gap-2">
                <Button
                  size="sm"
                  variant="secondary"
                  icon={<Link2 size={15} aria-hidden="true" />}
                  onClick={() => setJoinOpen(true)}
                >
                  Unirse por enlace
                </Button>
                <Button
                  size="sm"
                  icon={<Plus size={15} aria-hidden="true" />}
                  onClick={() => setCreateOpen(true)}
                >
                  Crear grupo
                </Button>
              </div>
            }
          />
        ) : (
          <>
            <Card className="overflow-hidden p-0">
              <VirtualList
                items={groups}
                itemHeight={80}
                containerHeight={500}
                getKey={(g) => g.jid}
                renderItem={(group) => (
                  <li key={group.jid}>
                    <Link
                      to={`/groups/${encodeURIComponent(group.jid)}`}
                      className="flex items-center gap-3 px-3 py-3 transition-colors hover:bg-[var(--surface-2)] focus-visible:bg-[var(--surface-2)]"
                    >
                      <Avatar
                        name={group.name}
                        jid={group.jid}
                        url={group.picture_url}
                        size={44}
                      />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <span className="truncate text-[15px] font-medium">{group.name}</span>
                          {group.role === 'owner' || group.role === 'admin' ? (
                            <Badge tone={group.role === 'owner' ? 'primary' : 'neutral'}>
                              {groupRoleLabel(group.role)}
                            </Badge>
                          ) : null}
                        </div>
                        <p className="truncate text-[12px] text-[var(--muted)]">
                          {group.subject ? `${group.subject} · ` : ''}
                          {groupMembersLabel(group.member_count)}
                        </p>
                      </div>
                      {!group.is_member ? <Badge tone="warning">No miembro</Badge> : null}
                      <ChevronRightIcon
                        size={18}
                        className="shrink-0 text-[var(--muted)]"
                        aria-hidden="true"
                      />
                    </Link>
                  </li>
                )}
              />
            </Card>
            {query.hasNextPage ? (
              <div className="mt-4 flex justify-center">
                <Button
                  variant="secondary"
                  loading={query.isFetchingNextPage}
                  onClick={() => void query.fetchNextPage()}
                >
                  Cargar más
                </Button>
              </div>
            ) : null}
          </>
        )}
        {query.isFetching && !query.isPending ? (
          <p role="status" className="mt-3 text-center text-[12px] text-[var(--muted)]">
            Actualizando grupos…
          </p>
        ) : null}
      </PageBody>
      {createOpen ? (
        <CreateGroupModal onClose={() => setCreateOpen(false)} onCreated={openCreated} />
      ) : null}
      {joinOpen ? (
        <JoinGroupModal onClose={() => setJoinOpen(false)} onJoined={openJoined} />
      ) : null}
    </>
  );
}
