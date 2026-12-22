import { useState, type FormEvent } from 'react';
import { Avatar } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { ErrorState, LoadingState } from '@/components/ui/states';
import {
  isGroupForbiddenError,
  type GroupDTO,
  type GroupMemberDTO,
} from '@/lib/api/groups';
import { messageForError } from '@/lib/api/errors';
import { presenceLabel } from '@/lib/format/presence';
import { normalizeJid } from '@/lib/profiles/contact-profiles';
import {
  useGroupLink,
  useSetGroupLink,
  useUpdateGroupConfig,
} from '@/hooks/use-groups';
import { useLocalContacts } from '@/hooks/use-contact-profiles';
import { toast } from '@/stores/ui';
import {
  groupMembersLabel,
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

export interface GroupInfoTabProps {
  group: GroupDTO;
  canManage: boolean;
  adminMember?: GroupMemberDTO | null;
  currentUserJid?: string | null;
  selfProfile?: SelfProfileFallback | null;
}

export default function GroupInfoTab({
  group,
  canManage,
  adminMember,
  currentUserJid,
  selfProfile,
}: GroupInfoTabProps) {
  const linkQuery = useGroupLink(group.jid);
  const setLinkMutation = useSetGroupLink();
  const configMutation = useUpdateGroupConfig();
  const adminSource = adminMember ?? group.admin_profile ?? null;
  const adminJid = adminSource?.user_jid ?? group.admin_jid;
  const localContacts = useLocalContacts([adminJid]);
  const adminIsSelf = Boolean(
    currentUserJid && adminJid && normalizeJid(currentUserJid) === normalizeJid(adminJid),
  );
  const adminProfile = resolveMemberProfile(adminSource, {
    jid: adminJid,
    contact: adminJid ? localContacts[normalizeJid(adminJid)] : undefined,
    self: adminIsSelf ? selfProfile : null,
  });

  const [linkInput, setLinkInput] = useState('');
  const [linkError, setLinkError] = useState<string | null>(null);
  const [name, setName] = useState(group.name);
  const [subject, setSubject] = useState(group.subject ?? '');
  const [pictureUrl, setPictureUrl] = useState(group.picture_url ?? '');
  const [isPublic, setIsPublic] = useState(group.config?.is_public === true);
  const [configError, setConfigError] = useState<string | null>(null);

  const visibility =
    typeof group.config?.is_public === 'boolean'
      ? group.config.is_public
        ? 'Público'
        : 'Privado'
      : 'No especificada';

  const handleSaveLink = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const cleanLink = linkInput.trim();
    if (!cleanLink) {
      setLinkError('Escribe un enlace de invitación.');
      return;
    }
    setLinkError(null);
    try {
      await setLinkMutation.mutateAsync({ jid: group.jid, link: cleanLink });
      toast('success', 'Enlace actualizado.');
      setLinkInput('');
    } catch (err) {
      setLinkError(
        isGroupForbiddenError(err)
          ? 'No tienes permiso para cambiar el enlace.'
          : messageForError(err),
      );
    }
  };

  const handleSaveConfig = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const cleanName = name.trim();
    if (!cleanName) {
      setConfigError('El nombre del grupo no puede estar vacío.');
      return;
    }
    setConfigError(null);
    try {
      await configMutation.mutateAsync({
        jid: group.jid,
        payload: {
          name: cleanName,
          subject: subject.trim(),
          picture_url: pictureUrl.trim(),
          is_public: isPublic,
        },
      });
      toast('success', 'Configuración guardada.');
    } catch (err) {
      setConfigError(
        isGroupForbiddenError(err)
          ? 'No tienes permiso para cambiar la configuración.'
          : messageForError(err),
      );
    }
  };

  return (
    <div className="flex flex-col gap-4">
      <Card>
        <div className="flex items-start gap-3">
          <Avatar name={group.name} jid={group.jid} url={group.picture_url} size={52} />
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="truncate text-[17px] font-semibold">{group.name}</h2>
              {!group.is_member ? <Badge tone="warning">No miembro</Badge> : null}
              <Badge>{visibility}</Badge>
            </div>
            <p className="mt-1 text-[13px] text-[var(--muted)]">
              {group.description || group.subject || 'Sin descripción.'}
            </p>
          </div>
        </div>
        <dl className="mt-4 grid grid-cols-1 gap-x-4 gap-y-2 text-[13px] sm:grid-cols-2">
          <div>
            <dt className="text-[var(--muted)]">JID</dt>
            <dd className="break-all">{group.jid}</dd>
          </div>
          <div>
            <dt className="text-[var(--muted)]">Administrador</dt>
            <dd className="break-all">
              {adminProfile ? (
                <div className="flex items-start gap-2">
                  <Avatar
                    name={adminProfile.displayName}
                    jid={adminProfile.jid}
                    url={adminProfile.avatarUrl}
                    size={32}
                  />
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="font-medium">{adminProfile.displayName}</span>
                      {adminIsSelf ? (
                        <span className="text-[12px] text-[var(--muted)]">(tú)</span>
                      ) : null}
                      {adminProfile.alias ? (
                        <span className="text-[12px] text-[var(--muted)]">
                          ({adminProfile.alias})
                        </span>
                      ) : null}
                      {adminProfile.official ? (
                        <Badge tone="primary" className="text-[10px]">
                          Oficial
                        </Badge>
                      ) : null}
                      {adminProfile.todusId ? (
                        <Badge className="text-[10px]">toDus: {adminProfile.todusId}</Badge>
                      ) : null}
                    </div>
                    <p className="break-all text-[12px] text-[var(--muted)]">
                      {adminProfile.phone ?? adminProfile.username ?? adminProfile.jid}
                    </p>
                    <p className="break-all text-[12px] text-[var(--muted)]">
                      {adminProfile.jid}
                    </p>
                    {adminProfile.exists === false ? (
                      <Badge tone="warning" className="mt-1 text-[10px]">
                        Cuenta no encontrada
                      </Badge>
                    ) : (
                      <span className="mt-1 flex items-center gap-1.5 text-[12px] text-[var(--muted)]">
                        <span
                          className={`h-2 w-2 shrink-0 rounded-full ${
                            PRESENCE_COLORS[adminProfile.presence] ||
                            PRESENCE_COLORS.unknown
                          }`}
                          aria-hidden="true"
                        />
                        <span>{presenceLabel(adminProfile.presence, adminProfile.presenceText)}</span>
                      </span>
                    )}
                    {adminProfile.bio ? (
                      <p className="mt-1 text-[12px] text-[var(--muted)]">
                        {adminProfile.bio}
                      </p>
                    ) : null}
                  </div>
                </div>
              ) : (
                group.admin_jid || 'No indicado'
              )}
            </dd>
          </div>
          <div>
            <dt className="text-[var(--muted)]">Miembros</dt>
            <dd>{groupMembersLabel(group.member_count)}</dd>
          </div>
          <div>
            <dt className="text-[var(--muted)]">Tema</dt>
            <dd>{group.subject || 'Sin tema'}</dd>
          </div>
        </dl>
      </Card>

      <section className="td-card p-4" aria-labelledby="group-link-heading">
        <h2 id="group-link-heading" className="text-[15px] font-semibold">
          Enlace de invitación
        </h2>
        <div className="mt-3 flex flex-col gap-3">
          {linkQuery.isPending ? (
            <LoadingState label="Cargando enlace…" />
          ) : linkQuery.isError ? (
            isGroupForbiddenError(linkQuery.error) ? (
              <p role="alert" className="text-[13px] text-[var(--warning)]">
                No tienes permiso para ver el enlace.
              </p>
            ) : (
              <ErrorState
                title="No se pudo obtener el enlace"
                message={messageForError(linkQuery.error)}
                onRetry={() => void linkQuery.refetch()}
              />
            )
          ) : linkQuery.data?.link ? (
            <Input label="Enlace actual" value={linkQuery.data.link} readOnly />
          ) : (
            <p className="text-[13px] text-[var(--muted)]">
              Este grupo no tiene enlace de invitación.
            </p>
          )}

          {canManage ? (
            <form
              className="flex flex-col gap-2 sm:flex-row sm:items-end"
              onSubmit={handleSaveLink}
            >
              <div className="flex-1">
                <Input
                  label="Nuevo enlace"
                  value={linkInput}
                  onChange={event => setLinkInput(event.target.value)}
                  placeholder="https://todus.cu/g/..."
                  disabled={setLinkMutation.isPending}
                />
              </div>
              <Button
                type="submit"
                variant="secondary"
                loading={setLinkMutation.isPending}
                className="sm:mb-0"
              >
                Guardar enlace
              </Button>
            </form>
          ) : null}
          {linkError ? (
            <p role="alert" className="text-[13px] text-[var(--danger)]">
              {linkError}
            </p>
          ) : null}
        </div>
      </section>

      <section className="td-card p-4" aria-labelledby="group-config-heading">
        <h2 id="group-config-heading" className="text-[15px] font-semibold">
          Configuración
        </h2>
        {canManage ? (
          <form className="mt-3 flex flex-col gap-3" onSubmit={handleSaveConfig}>
            <Input
              label="Nombre"
              value={name}
              onChange={event => setName(event.target.value)}
              maxLength={128}
              disabled={configMutation.isPending}
              required
            />
            <Input
              label="Tema"
              value={subject}
              onChange={event => setSubject(event.target.value)}
              maxLength={256}
              disabled={configMutation.isPending}
            />
            <Input
              label="URL de la foto"
              value={pictureUrl}
              onChange={event => setPictureUrl(event.target.value)}
              maxLength={1024}
              disabled={configMutation.isPending}
              placeholder="https://..."
            />
            <label className="flex items-center gap-2 text-[14px]">
              <input
                type="checkbox"
                checked={isPublic}
                onChange={event => setIsPublic(event.target.checked)}
                disabled={configMutation.isPending}
                className="h-4 w-4 rounded border-[var(--border)]"
              />
              Grupo público
            </label>
            {configError ? (
              <p role="alert" className="text-[13px] text-[var(--danger)]">
                {configError}
              </p>
            ) : null}
            <div className="flex justify-end">
              <Button type="submit" loading={configMutation.isPending}>
                Guardar cambios
              </Button>
            </div>
          </form>
        ) : (
          <p className="mt-2 text-[13px] text-[var(--muted)]">
            Solo propietarios y administradores pueden cambiar la configuración.
          </p>
        )}
      </section>
    </div>
  );
}
