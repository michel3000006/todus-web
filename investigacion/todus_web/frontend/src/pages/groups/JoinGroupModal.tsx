import { useState, type FormEvent } from 'react';
import { Avatar } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Modal } from '@/components/ui/modal';
import {
  isGroupForbiddenError,
  isGroupLinkUnavailableError,
  type GroupDTO,
} from '@/lib/api/groups';
import { messageForError } from '@/lib/api/errors';
import { useGroupInfoByLink, useJoinGroup } from '@/hooks/use-groups';
import { toast } from '@/stores/ui';
import { groupMembersLabel } from './utils';

export interface JoinGroupModalProps {
  onClose: () => void;
  onJoined: (jid: string | null) => void;
}

export default function JoinGroupModal({ onClose, onJoined }: JoinGroupModalProps) {
  const joinMutation = useJoinGroup();
  const infoMutation = useGroupInfoByLink();
  const [link, setLink] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [infoError, setInfoError] = useState<string | null>(null);
  const [infoUnavailable, setInfoUnavailable] = useState(false);
  const [preview, setPreview] = useState<GroupDTO | null>(null);

  const pending = joinMutation.isPending || infoMutation.isPending;

  const handleCheck = async () => {
    const cleanLink = link.trim();
    setError(null);
    setInfoError(null);
    setInfoUnavailable(false);
    setPreview(null);
    if (!cleanLink) {
      setError('Pega un enlace de invitación.');
      return;
    }
    try {
      const result = await infoMutation.mutateAsync(cleanLink);
      if (result.group) {
        setPreview(result.group);
      } else {
        setInfoUnavailable(true);
      }
    } catch (err) {
      if (isGroupLinkUnavailableError(err)) {
        setInfoUnavailable(true);
      } else if (isGroupForbiddenError(err)) {
        setInfoError('No tienes permiso para consultar este enlace.');
      } else {
        setInfoError(messageForError(err));
      }
    }
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const cleanLink = link.trim();
    if (!cleanLink) {
      setError('Pega un enlace de invitación.');
      return;
    }
    setError(null);
    try {
      const result = await joinMutation.mutateAsync(cleanLink);
      toast('success', 'Te uniste al grupo.');
      onJoined(result.jid);
    } catch (err) {
      if (isGroupLinkUnavailableError(err)) {
        setError('No disponible: ToDus rechazó este enlace de invitación.');
      } else if (isGroupForbiddenError(err)) {
        setError('No tienes permiso para unirte con este enlace.');
      } else {
        setError(messageForError(err));
      }
    }
  };

  return (
    <Modal
      open
      onClose={pending ? () => undefined : onClose}
      title="Unirse por enlace"
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={pending}>
            Cancelar
          </Button>
          <Button
            variant="secondary"
            onClick={() => void handleCheck()}
            loading={infoMutation.isPending}
            disabled={joinMutation.isPending}
          >
            Comprobar
          </Button>
          <Button
            type="submit"
            form="join-group-form"
            loading={joinMutation.isPending}
            disabled={infoMutation.isPending}
          >
            Unirse
          </Button>
        </>
      }
    >
      <form id="join-group-form" className="flex flex-col gap-3" onSubmit={handleSubmit}>
        <Input
          label="Enlace de invitación"
          value={link}
          onChange={event => setLink(event.target.value)}
          placeholder="https://todus.cu/g/..."
          hint="Pega el enlace de grupo que te compartieron."
          disabled={pending}
        />
        {infoUnavailable ? (
          <p
            role="status"
            className="rounded-lg border border-[var(--border)] bg-[var(--surface-2)] px-3 py-2 text-[13px] text-[var(--muted)]"
          >
            Información por enlace no disponible.
          </p>
        ) : null}
        {infoError ? (
          <p role="alert" className="text-[13px] text-[var(--danger)]">
            {infoError}
          </p>
        ) : null}
        {preview ? (
          <div className="flex items-center gap-3 rounded-lg border border-[var(--border)] p-3">
            <Avatar
              name={preview.name}
              jid={preview.jid}
              url={preview.picture_url}
              size={40}
            />
            <div className="min-w-0 flex-1">
              <p className="truncate text-[14px] font-medium">{preview.name}</p>
              <p className="truncate text-[12px] text-[var(--muted)]">
                {preview.subject ? `${preview.subject} · ` : ''}
                {groupMembersLabel(preview.member_count)}
              </p>
            </div>
          </div>
        ) : null}
        {error ? (
          <p role="alert" className="text-[13px] text-[var(--danger)]">
            {error}
          </p>
        ) : null}
      </form>
    </Modal>
  );
}
