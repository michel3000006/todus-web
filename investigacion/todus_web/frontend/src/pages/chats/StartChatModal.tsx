import { useState, type FormEvent } from 'react';
import { MessageCircle, Search } from 'lucide-react';
import { Avatar } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Modal } from '@/components/ui/modal';
import type { ContactRecord } from '@/lib/db/schema';
import { formatPhone, normalizePhone } from '@/lib/format/phone';
import { PRESENCE_LABELS } from '@/lib/format/presence';
import { logger } from '@/lib/logger';
import { lookupContactProfile } from '@/lib/profiles/contact-profiles';

const DOMAIN = 'im.todus.cu';

interface ResolvedChatContact {
  jid: string;
  username: string;
  phone: string;
  name: string | null;
  alias: string | null;
  bio: string | null;
  todusId: string | null;
  avatarUrl: string | null;
  official: boolean;
  exists: boolean;
  presence: ContactRecord['presence'];
  presenceText: string | null;
  lastSeenAt: string | null;
  source: 'contact' | 'new';
}

export interface StartChatModalProps {
  onClose: () => void;
  onStart: (jid: string) => void;
}

export default function StartChatModal({ onClose, onStart }: StartChatModalProps) {
  const [phoneInput, setPhoneInput] = useState('');
  const [resolved, setResolved] = useState<ResolvedChatContact | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const resetPreview = () => {
    if (resolved) setResolved(null);
    if (error) setError(null);
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const phone = normalizePhone(phoneInput);
    if (!phone) {
      setResolved(null);
      setError('Escribe un número válido de 8 dígitos (o 10 si incluye el código 53).');
      return;
    }

    const jid = `${phone}@${DOMAIN}`;
    if (resolved?.jid === jid && resolved.exists) {
      onStart(jid);
      return;
    }

    setLoading(true);
    setError(null);
    try {
      const result = await lookupContactProfile(jid);
      const contact = result.contact;
      setResolved({
        jid,
        username: contact?.username || result.username || phone,
        phone,
        name: contact?.name ?? null,
        alias: contact?.alias ?? null,
        bio: contact?.bio ?? null,
        todusId: contact?.todusId ?? null,
        avatarUrl: contact?.avatarUrl || contact?.avatarThumbUrl || null,
        official: contact?.official === true,
        exists: result.exists,
        presence: contact?.presence ?? 'unknown',
        presenceText: contact?.presenceText ?? null,
        lastSeenAt: contact?.lastSeenAt ?? null,
        source: contact ? 'contact' : 'new',
      });
    } catch (err) {
      logger.warn('No se pudieron cargar los datos del contacto', { error: String(err) });
      setError('No se pudieron cargar los datos de este número. Inténtalo de nuevo.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <Modal
      open
      onClose={loading ? () => undefined : onClose}
      title="Iniciar chat"
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={loading}>
            Cancelar
          </Button>
          {resolved && resolved.exists ? (
            <Button
              type="button"
              icon={<MessageCircle size={16} />}
              onClick={() => onStart(resolved.jid)}
            >
              Abrir chat
            </Button>
          ) : (
            <Button
              type="submit"
              form="start-chat-form"
              loading={loading}
              icon={<Search size={16} />}
            >
              {loading ? 'Cargando…' : 'Cargar datos'}
            </Button>
          )}
        </>
      }
    >
      <form id="start-chat-form" className="flex flex-col gap-4" onSubmit={handleSubmit}>
        <Input
          label="Número de teléfono"
          value={phoneInput}
          onChange={event => {
            setPhoneInput(event.target.value);
            resetPreview();
          }}
          placeholder="5358799457"
          hint="Escribe los 8 dígitos o el número completo con el código 53."
          inputMode="tel"
          autoComplete="tel"
          maxLength={32}
          disabled={loading}
          required
        />
        {resolved ? (
          <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-2)] p-3">
            <div className="flex items-start gap-3">
              <Avatar
                url={resolved.avatarUrl}
                name={resolved.name || resolved.alias}
                jid={resolved.jid}
                size={48}
              />
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-1.5">
                  <p className="truncate text-[15px] font-medium">
                    {resolved.name || resolved.alias || 'Contacto de ToDus'}
                  </p>
                  {resolved.official ? (
                    <Badge tone="primary" className="text-[10px]">
                      Oficial
                    </Badge>
                  ) : null}
                </div>
                {resolved.alias &&
                resolved.alias !== (resolved.name || resolved.alias) ? (
                  <p className="mt-0.5 truncate text-[12px] text-[var(--muted)]">
                    Alias: {resolved.alias}
                  </p>
                ) : null}
                <p className="mt-0.5 truncate text-[12px] text-[var(--muted)]">
                  {formatPhone(resolved.phone)}
                </p>
                {resolved.bio ? (
                  <p className="mt-1 line-clamp-3 text-[12px] text-[var(--muted)]">
                    {resolved.bio}
                  </p>
                ) : null}
                <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-2 gap-y-1 text-[12px]">
                  <dt className="text-[var(--muted)]">Usuario</dt>
                  <dd className="truncate">{resolved.username}</dd>
                  <dt className="text-[var(--muted)]">JID</dt>
                  <dd className="truncate">{resolved.jid}</dd>
                  <dt className="text-[var(--muted)]">Presencia</dt>
                  <dd>{resolved.presenceText || PRESENCE_LABELS[resolved.presence]}</dd>
                  {resolved.todusId ? (
                    <>
                      <dt className="text-[var(--muted)]">toDus ID</dt>
                      <dd className="truncate">{resolved.todusId}</dd>
                    </>
                  ) : null}
                </dl>
                {!resolved.exists ? (
                  <p role="status" className="mt-2 text-[12px] text-[var(--warning)]">
                    No existe una cuenta de ToDus con este número.
                  </p>
                ) : null}
              </div>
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
