import { useState, useEffect } from 'react';
import { PageBody, PageHeader } from '@/components/layout/page-header';
import { Button } from '@/components/ui/button';
import { Card, CardHeader } from '@/components/ui/card';
import { Switch } from '@/components/ui/switch';
import { privacyApi } from '@/lib/api/privacy';
import { logger } from '@/lib/logger';

type GroupsValue = 'everyone' | 'my_contacts' | 'nobody';

function ToggleRow({
  label,
  description,
  value,
  onChange,
}: {
  label: string;
  description: string;
  value: boolean;
  onChange: (checked: boolean) => void;
}) {
  return (
    <div className="flex items-center justify-between gap-3 border-b border-[var(--border)] py-3 last:border-0">
      <div>
        <span className="text-[13px] font-medium block">{label}</span>
        <span className="text-[12px] text-[var(--muted)] block">{description}</span>
      </div>
      <Switch checked={value} onCheckedChange={onChange} aria-label={label} />
    </div>
  );
}

function GroupsRow({
  value,
  onChange,
}: {
  value: GroupsValue;
  onChange: (value: GroupsValue) => void;
}) {
  const labels: Record<string, string> = {
    everyone: 'Todos',
    my_contacts: 'Solo contactos',
    nobody: 'Nadie',
  };

  const order: GroupsValue[] = ['everyone', 'my_contacts', 'nobody'];

  return (
    <div className="flex items-center justify-between gap-3 border-b border-[var(--border)] py-3 last:border-0">
      <div>
        <span className="text-[13px] font-medium block">¿Quién puede añadirte a grupos?</span>
        <span className="text-[12px] text-[var(--muted)] block">
          Controla quién puede incluirte en grupos sin invitación directa.
        </span>
      </div>
      <Button
        type="button"
        size="sm"
        onClick={() => {
          const idx = order.indexOf(value);
          const next = order[(idx + 1) % order.length] ?? 'my_contacts';
          onChange(next);
        }}
        className="text-left w-full px-3 py-2"
      >
        {labels[value]}
      </Button>
    </div>
  );
}

export default function PrivacyPage() {
  const [privacy, setPrivacy] = useState<{
    read_receipts: boolean;
    last_seen: boolean;
    profile_photo: boolean;
    status: boolean;
    groups: GroupsValue;
    blocked_count: number;
  } | null>(null);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    privacyApi.get().then(setPrivacy).catch(err => {
      logger.warn('No se pudo cargar privacidad', { error: String(err) });
    });
  }, []);

  const handleSave = async () => {
    if (!privacy) return;
    setSaving(true);
    try {
      const updates: Record<string, unknown> = {};
      updates.read_receipts = privacy.read_receipts;
      updates.last_seen = privacy.last_seen;
      updates.profile_photo = privacy.profile_photo;
      updates.status = privacy.status;
      updates.groups = privacy.groups;

      await privacyApi.update(updates as never);
      setSaved(true);
      setTimeout(() => setSaved(false), 2000);
    } catch (error) {
      logger.error('No se pudo guardar privacidad', { error: String(error) });
    } finally {
      setSaving(false);
    }
  };

  if (!privacy) {
    return (
      <>
        <PageHeader title="Privacidad" description="Controla quién ve tu información y cómo interactúan contigo." />
        <PageBody>
          <div className="flex items-center justify-center py-20">
            <div className="flex flex-col items-center gap-3">
              <div className="h-8 w-8 rounded-full border-2 border-[var(--border)] border-[var(--primary)]" />
              <p className="text-[13px] text-[var(--muted)]">Cargando privacidad…</p>
            </div>
          </div>
        </PageBody>
      </>
    );
  }

  return (
    <>
      <PageHeader
        title="Privacidad"
        description="Controla quién ve tu información y cómo interactúan contigo."
        actions={
          <Button
            type="button"
            onClick={handleSave}
            disabled={saving}
            className="px-4"
          >
            {saving ? 'Guardando…' : 'Guardar cambios'}
          </Button>
        }
      />
      <PageBody>
        <div className="grid gap-4 md:grid-cols-2">
          <Card>
            <CardHeader title="Confirmar lectura" />
            <ToggleRow
              label="Enviar acuse de lectura"
              description="Los contactos saben cuándo lees sus mensajes."
              value={privacy.read_receipts}
              onChange={v => setPrivacy({ ...privacy, read_receipts: v })}
            />
          </Card>

          <Card>
            <CardHeader title="Última conexión" />
            <ToggleRow
              label="Mostrar última conexión"
              description="Los contactos pueden ver cuándo te conectaste por última vez."
              value={privacy.last_seen}
              onChange={v => setPrivacy({ ...privacy, last_seen: v })}
            />
          </Card>

          <Card>
            <CardHeader title="Foto de perfil" />
            <ToggleRow
              label="Mostrar foto de perfil"
              description="Los contactos pueden ver tu foto de perfil."
              value={privacy.profile_photo}
              onChange={v => setPrivacy({ ...privacy, profile_photo: v })}
            />
          </Card>

          <Card>
            <CardHeader title="Estado" />
            <ToggleRow
              label="Mostrar estado"
              description="Los contactos pueden ver tu estado actual."
              value={privacy.status}
              onChange={v => setPrivacy({ ...privacy, status: v })}
            />
          </Card>

          <Card>
            <CardHeader title="Grupos" />
            <GroupsRow value={privacy.groups} onChange={v => setPrivacy({ ...privacy, groups: v })} />
            <p className="mt-3 text-[12px] text-[var(--muted)]">
              Bloqueados: {privacy.blocked_count}
            </p>
          </Card>
        </div>

        {saved && (
          <div className="mt-4 flex items-center gap-2 rounded-lg bg-[var(--success)]/10 px-3 py-2 text-[12px] text-[var(--success)]">
            <span>✓</span>
            <span>Cambios guardados.</span>
          </div>
        )}
      </PageBody>
    </>
  );
}