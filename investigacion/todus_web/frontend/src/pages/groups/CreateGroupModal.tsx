import { useState, type FormEvent } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Modal } from '@/components/ui/modal';
import { isGroupForbiddenError } from '@/lib/api/groups';
import { messageForError } from '@/lib/api/errors';
import { useCreateGroup } from '@/hooks/use-groups';
import { toast } from '@/stores/ui';
import { parseMemberList } from './utils';

export interface CreateGroupModalProps {
  onClose: () => void;
  onCreated: (jid: string | null) => void;
}

export default function CreateGroupModal({ onClose, onCreated }: CreateGroupModalProps) {
  const mutation = useCreateGroup();
  const [name, setName] = useState('');
  const [subject, setSubject] = useState('');
  const [pictureUrl, setPictureUrl] = useState('');
  const [isPublic, setIsPublic] = useState(false);
  const [membersRaw, setMembersRaw] = useState('');
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const cleanName = name.trim();
    if (!cleanName) {
      setError('Escribe un nombre para el grupo.');
      return;
    }
    const members = parseMemberList(membersRaw);
    if (members.length > 100) {
      setError('Puedes añadir como máximo 100 miembros al crear el grupo.');
      return;
    }
    setError(null);
    try {
      const response = await mutation.mutateAsync({
        name: cleanName,
        subject: subject.trim() || null,
        picture_url: pictureUrl.trim() || null,
        is_public: isPublic,
        members,
      });
      toast('success', 'Grupo creado.');
      onCreated(response.jid);
    } catch (err) {
      setError(
        isGroupForbiddenError(err)
          ? 'No tienes permiso para crear este grupo.'
          : messageForError(err),
      );
    }
  };

  return (
    <Modal
      open
      onClose={mutation.isPending ? () => undefined : onClose}
      title="Crear grupo"
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={mutation.isPending}>
            Cancelar
          </Button>
          <Button
            type="submit"
            form="create-group-form"
            loading={mutation.isPending}
          >
            Crear grupo
          </Button>
        </>
      }
    >
      <form id="create-group-form" className="flex flex-col gap-3" onSubmit={handleSubmit}>
        <Input
          label="Nombre"
          value={name}
          onChange={event => setName(event.target.value)}
          maxLength={128}
          required
          disabled={mutation.isPending}
          placeholder="Amigos"
        />
        <Input
          label="Tema (opcional)"
          value={subject}
          onChange={event => setSubject(event.target.value)}
          maxLength={256}
          disabled={mutation.isPending}
          placeholder="Tema del grupo"
        />
        <Input
          label="URL de la foto (opcional)"
          value={pictureUrl}
          onChange={event => setPictureUrl(event.target.value)}
          maxLength={1024}
          disabled={mutation.isPending}
          placeholder="https://..."
        />
        <div className="flex flex-col gap-1.5">
          <label
            htmlFor="create-group-members"
            className="text-[13px] font-medium text-[var(--text)]"
          >
            Miembros iniciales (opcional)
          </label>
          <textarea
            id="create-group-members"
            className="td-input min-h-20 resize-y"
            value={membersRaw}
            onChange={event => setMembersRaw(event.target.value)}
            disabled={mutation.isPending}
            placeholder="5356666666, 5357777777@im.todus.cu"
          />
          <p className="text-[12px] text-[var(--muted)]">
            Teléfonos o JIDs separados por comas o líneas.
          </p>
        </div>
        <label className="flex items-center gap-2 text-[14px]">
          <input
            type="checkbox"
            checked={isPublic}
            onChange={event => setIsPublic(event.target.checked)}
            disabled={mutation.isPending}
            className="h-4 w-4 rounded border-[var(--border)]"
          />
          Grupo público
        </label>
        {error ? (
          <p role="alert" className="text-[13px] text-[var(--danger)]">
            {error}
          </p>
        ) : null}
      </form>
    </Modal>
  );
}
