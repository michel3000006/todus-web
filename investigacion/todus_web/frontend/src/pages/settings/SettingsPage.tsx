import { useState, useEffect } from 'react';
import { LogOut, Monitor, Moon, Sun, Shield, Ban, Save, Upload, Wifi, AlertTriangle, User } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { PageBody, PageHeader } from '@/components/layout/page-header';
import { Button } from '@/components/ui/button';
import { Card, CardHeader } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import { useLogout } from '@/hooks/use-auth';
import { sessionApi } from '@/lib/api/auth';
import { messageForError } from '@/lib/api/errors';
import { formatPhone } from '@/lib/format/phone';
import { requestNotificationPermission, areNotificationsEnabled, showNotification } from '@/lib/notifications';
import { deleteDatabase } from '@/lib/db/open';
import { contactsRepo } from '@/lib/db/repositories/contacts';
import { messagesRepo } from '@/lib/db/repositories/messages';
import { groupsRepo } from '@/lib/db/repositories/groups';
import { settingsRepo } from '@/lib/db/repositories/settings';
import { outboxRepo } from '@/lib/db/repositories/outbox';
import type { SettingKey } from '@/lib/db/schema';
import { es } from '@/locales/es';
import { profileApi } from '@/lib/api/profile';
import { useSessionStore } from '@/stores/session';
import { toast, useUiStore, type ThemeMode } from '@/stores/ui';

const THEMES: { mode: ThemeMode; label: string; icon: typeof Sun }[] = [
  { mode: 'light', label: 'Claro', icon: Sun },
  { mode: 'dark', label: 'Oscuro', icon: Moon },
  { mode: 'system', label: 'Sistema', icon: Monitor },
];

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between gap-3 border-b border-[var(--border)] py-2 last:border-0">
      <span className="text-[13px] text-[var(--muted)]">{label}</span>
      <span className="break-all text-right text-[13px] font-medium">{value}</span>
    </div>
  );
}

function useStorageInfo(refreshKey = 0) {
  const [info, setInfo] = useState<{ usage: number; quota: number } | null>(null);

  useEffect(() => {
    const getStorageInfo = async () => {
      if (navigator.storage && navigator.storage.estimate) {
        const estimate = await navigator.storage.estimate();
        setInfo({ usage: estimate.usage || 0, quota: estimate.quota || 0 });
      }
    };
    void getStorageInfo();
  }, [refreshKey]);

  return info;
}

export default function SettingsPage() {
  const account = useSessionStore(state => state.account);
  const features = useSessionStore(state => state.features);
  const theme = useUiStore(state => state.theme);
  const setTheme = useUiStore(state => state.setTheme);
  const logout = useLogout();
  const navigate = useNavigate();

  const [notificationsEnabled, setNotificationsEnabled] = useState<boolean>(areNotificationsEnabled());
  const [autoDownload, setAutoDownload] = useState(true);
  const [storageRefresh, setStorageRefresh] = useState(0);
  const storageInfo = useStorageInfo(storageRefresh);
  const [isExporting, setIsExporting] = useState(false);
  const [isImporting, setIsImporting] = useState(false);
  const [isReconnecting, setIsReconnecting] = useState(false);
  const [isSavingProfile, setIsSavingProfile] = useState(false);
  const [importFile, setImportFile] = useState<File | null>(null);
  const [profileName, setProfileName] = useState(account?.display_name ?? '');

  useEffect(() => {
    void settingsRepo.get('autoDownloadMedia').then(setAutoDownload).catch(() => undefined);
  }, []);

  useEffect(() => {
    if (!account) return;
    setProfileName(account.display_name ?? '');
    void profileApi
      .get()
      .then(profile => {
        if (profile.display_name || profile.alias) {
          setProfileName(profile.display_name ?? profile.alias ?? '');
        }
      })
      .catch(() => {
        // Perfil remoto no disponible: se mantiene dato local de sesión.
      });
  }, [account]);

  const onLogout = async () => {
    await logout();
    navigate('/login', { replace: true });
  };

  const reconnectServer = async () => {
    setIsReconnecting(true);
    try {
      await sessionApi.reconnect();
      toast('success', 'Servidor reconectado.');
    } catch (error) {
      toast('error', messageForError(error));
    } finally {
      setIsReconnecting(false);
    }
  };

  const toggleNotifications = async () => {
    if (notificationsEnabled) {
      setNotificationsEnabled(false);
      return;
    }
    const permission = await requestNotificationPermission();
    setNotificationsEnabled(permission === 'granted');
    if (permission === 'granted') {
      showNotification('Notificaciones activadas', { body: 'Recibirás avisos de nuevos mensajes.' });
    }
  };

  const toggleAutoDownload = async (enabled: boolean) => {
    setAutoDownload(enabled);
    await settingsRepo.set('autoDownloadMedia', enabled);
  };

  const saveProfile = async () => {
    const name = profileName.trim();
    if (!name) {
      toast('error', 'El nombre no puede estar vacío.');
      return;
    }
    setIsSavingProfile(true);
    try {
      const updated = await profileApi.update({ display_name: name });
      const current = useSessionStore.getState();
      if (current.account && current.csrf) {
        useSessionStore.getState().setAuth({
          account: {
            ...current.account,
            display_name: updated.display_name ?? updated.alias ?? name,
          },
          csrf: current.csrf,
          features: current.features,
          session: current.session,
        });
      }
      toast('success', 'Perfil actualizado.');
    } catch (error) {
      toast('error', messageForError(error));
    } finally {
      setIsSavingProfile(false);
    }
  };

  const exportData = async () => {
    setIsExporting(true);
    try {
      const [settings, contacts, messages, groups, outbox] = await Promise.all([
        settingsRepo.getAll(),
        contactsRepo.getAll(),
        messagesRepo.getAll(),
        groupsRepo.getAll(),
        outboxRepo.getAll(),
      ]);
      const data = {
        exportedAt: new Date().toISOString(),
        version: '0.2.0',
        app: 'todus-web-personal',
        settings,
        contacts,
        messages,
        groups,
        outbox,
      };
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `todus-export-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      toast('success', 'Datos exportados.');
    } catch (error) {
      toast('error', `No se pudo exportar: ${messageForError(error)}`);
    } finally {
      setIsExporting(false);
    }
  };

  const importData = async (file: File) => {
    if (!window.confirm('Importar reemplazará/mezclará datos locales según el archivo. ¿Continuar?')) return;
    setIsImporting(true);
    try {
      const text = await file.text();
      const data = JSON.parse(text) as {
        settings?: Record<string, unknown>;
        contacts?: unknown[];
        messages?: unknown[];
        groups?: unknown[];
      };
      if (data.settings && typeof data.settings === 'object') {
        for (const [key, value] of Object.entries(data.settings)) {
          await settingsRepo.set(key as SettingKey, value as never);
        }
      }
      if (Array.isArray(data.contacts)) {
        for (const contact of data.contacts) {
          if (contact && typeof contact === 'object' && 'jid' in contact) {
            await contactsRepo.save(contact as never);
          }
        }
      }
      if (Array.isArray(data.messages)) {
        for (const message of data.messages) {
          if (message && typeof message === 'object' && 'id' in message && 'conversationJid' in message) {
            await messagesRepo.save(message as never);
          }
        }
      }
      if (Array.isArray(data.groups)) {
        for (const group of data.groups) {
          if (group && typeof group === 'object' && 'jid' in group) {
            const g = group as Record<string, unknown>;
            const dto = {
              jid: String(g.jid),
              name: String(g.name ?? ''),
              subject: (g.subject as string | null) ?? null,
              description: (g.description as string | null) ?? null,
              picture_url: (g.picture_url as string | null) ?? (g.pictureUrl as string | null) ?? null,
              link: (g.link as string | null) ?? null,
              admin_jid: (g.admin_jid as string | null) ?? (g.adminJid as string | null) ?? null,
              admin_profile: (g.admin_profile as never) ?? null,
              is_member: (g.is_member as boolean) ?? (g.isMember as boolean) ?? true,
              role: (g.role as never) ?? 'member',
              member_count: (g.member_count as number | null) ?? (g.memberCount as number | null) ?? null,
              config: (g.config as Record<string, unknown> | null) ?? null,
              updated_at: (g.updated_at as string) ?? (g.updatedAt as string) ?? new Date().toISOString(),
            };
            await groupsRepo.save(dto as never);
          }
        }
      }
      toast('success', 'Datos importados. Recargando…');
      window.setTimeout(() => window.location.reload(), 400);
    } catch (error) {
      toast('error', `No se pudo importar: ${messageForError(error)}`);
    } finally {
      setIsImporting(false);
    }
  };

  const clearMediaCache = async () => {
    if (typeof caches === 'undefined') {
      toast('error', 'Cache Storage no está disponible en este navegador.');
      return;
    }
    await caches.delete('td-media-v1');
    setStorageRefresh(v => v + 1);
    toast('success', 'Caché de medios borrada.');
  };

  const clearAllData = async () => {
    if (!window.confirm('¿Estás seguro? Se borrarán todos los datos locales (chats, contactos, ajustes, caché y sesión local).')) return;
    try {
      await Promise.allSettled([
        settingsRepo.reset(),
        messagesRepo.clear(),
        contactsRepo.clear(),
        groupsRepo.clear(),
        outboxRepo.clear(),
      ]);
      if (typeof caches !== 'undefined') {
        const keys = await caches.keys();
        await Promise.all(keys.map(key => caches.delete(key)));
      }
      await deleteDatabase();
      localStorage.clear();
      sessionStorage.clear();
      window.location.replace('/login');
    } catch (error) {
      toast('error', `No se pudieron borrar todos los datos: ${messageForError(error)}`);
    }
  };

  return (
    <>
      <PageHeader title="Ajustes" description="Cuenta, apariencia, notificaciones y datos locales." />
      <PageBody>
        <div className="grid gap-4 md:grid-cols-3">
          <Card className="md:col-span-3 lg:col-span-1">
            <CardHeader title="Cuenta" />
            <Row label="Teléfono" value={account ? formatPhone(account.username) : '—'} />
            <Row label="JID" value={account?.jid ?? '—'} />
            <Row label="ToDus ID" value={account?.todus_id ?? 'No expuesto'} />
            <Row label="Nombre" value={account?.display_name ?? 'Sin nombre'} />
            <div className="mt-3">
              <Button variant="danger" onClick={onLogout} icon={<LogOut size={16} />}>
                {es.session.logout}
              </Button>
              <p className="mt-2 text-[12px] text-[var(--muted)]">
                Cerrar sesión no borra los datos locales por defecto.
              </p>
            </div>
          </Card>

          <Card className="md:col-span-3 lg:col-span-1">
            <CardHeader title="Perfil" />
            <div className="space-y-3">
              <Input
                label="Nombre visible"
                placeholder="Tu nombre"
                value={profileName}
                onChange={e => setProfileName(e.target.value)}
              />
              <Button type="button" onClick={() => void saveProfile()} disabled={isSavingProfile || !account}>
                <User size={14} className="mr-1" />
                {isSavingProfile ? 'Guardando…' : 'Guardar perfil'}
              </Button>
              <p className="text-[12px] text-[var(--muted)]">
                Usa la API real de perfil. Si ToDus no permite un campo, verás el error real.
              </p>
            </div>
          </Card>

          <Card className="md:col-span-3 lg:col-span-1">
            <CardHeader title="Apariencia" />
            <div className="flex flex-wrap gap-2" role="group" aria-label="Tema">
              {THEMES.map(({ mode, label, icon: Icon }) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => setTheme(mode)}
                  aria-pressed={theme === mode}
                  className={`inline-flex items-center gap-2 rounded-lg border px-3 py-2 text-[13px] ${
                    theme === mode
                      ? 'border-[var(--primary)] bg-[var(--surface-2)] text-[var(--primary-strong)]'
                      : 'border-[var(--border)]'
                  }`}
                >
                  <Icon size={15} aria-hidden="true" />
                  {label}
                </button>
              ))}
            </div>
            <p className="mt-3 text-[12px] text-[var(--muted)]">
              El tema se guarda solo como preferencia de interfaz; nunca se guardan datos sensibles.
            </p>
          </Card>

          <Card className="md:col-span-3 lg:col-span-1">
            <CardHeader title="Funciones" />
            <div className="flex flex-wrap gap-1.5">
              {Object.entries(features).map(([key, enabled]) => (
                <span
                  key={key}
                  className="rounded-full bg-[var(--surface-2)] px-2 py-0.5 text-[11px] text-[var(--muted)]"
                >
                  {key}: {enabled ? 'sí' : 'no'}
                </span>
              ))}
            </div>
          </Card>

          <Card className="md:col-span-3 lg:col-span-1">
            <CardHeader title={es.settings.notifications} />
            <div className="flex items-center justify-between gap-3 p-4">
              <div>
                <p className="text-[13px] font-medium">Notificaciones del navegador</p>
                <p className="text-[12px] text-[var(--muted)]">
                  Recibir avisos de nuevos mensajes incluso cuando la pestaña no está activa.
                </p>
              </div>
              <Switch
                checked={notificationsEnabled}
                onCheckedChange={toggleNotifications}
                aria-label="Notificaciones"
              />
            </div>
            <div className="border-t border-[var(--border)] pt-3">
              <div className="flex items-center justify-between gap-3 p-3">
                <div>
                  <p className="text-[13px] font-medium">Descarga automática de medios</p>
                  <p className="text-[12px] text-[var(--muted)]">
                    Guardar preferencia local. La descarga/renderizado automático depende del soporte de media.
                  </p>
                </div>
                <Switch
                  checked={autoDownload}
                  onCheckedChange={toggleAutoDownload}
                  aria-label="Descarga automática"
                />
              </div>
            </div>
          </Card>

          <Card className="md:col-span-3 lg:col-span-1">
            <CardHeader title={es.settings.storage} />
            <div className="p-4 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-[13px]">Uso estimado</span>
                <span className="text-[13px] font-medium">
                  {storageInfo?.usage ? `${(storageInfo.usage / 1024 / 1024).toFixed(1)} MB` : '—'}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-[13px]">Cuota disponible</span>
                <span className="text-[13px] font-medium">
                  {storageInfo?.quota ? `${(storageInfo.quota / 1024 / 1024).toFixed(1)} MB` : '—'}
                </span>
              </div>
              <div className="flex flex-wrap gap-2">
                <Button variant="secondary" size="sm" onClick={() => void clearMediaCache()}>
                  Borrar caché de medios
                </Button>
                <Button variant="danger" size="sm" onClick={() => void clearAllData()}>
                  {es.settings.clearData}
                </Button>
              </div>
            </div>
          </Card>

          <Card className="md:col-span-3 lg:col-span-1">
            <CardHeader title={es.settings.privacy} />
            <p className="text-[12px] text-[var(--muted)] mb-3">
              {es.settings.privacy_desc}
            </p>
            <Button
              variant="secondary"
              onClick={() => navigate('/settings/privacy')}
              icon={<Shield size={16} />}
            >
              Gestionar privacidad
            </Button>
          </Card>

          <Card className="md:col-span-3 lg:col-span-1">
            <CardHeader title={es.settings.blocked} />
            <p className="text-[12px] text-[var(--muted)] mb-3">
              {es.settings.blocked_desc}
            </p>
            <Button
              variant="secondary"
              onClick={() => navigate('/settings/blocks')}
              icon={<Ban size={16} />}
            >
              Gestionar bloqueados
            </Button>
          </Card>

          <Card className="md:col-span-3 lg:col-span-1">
            <CardHeader title={es.settings.connection} />
            <Row label="Estado" value={account ? 'Conectado' : 'Desconectado'} />
            <Row label="Sesión" value={account?.jid ?? 'No iniciada'} />
            <Button
              variant="secondary"
              size="sm"
              className="w-full"
              onClick={() => void reconnectServer()}
              disabled={isReconnecting || !account}
            >
              <Wifi size={14} className="mr-1" />
              {isReconnecting ? 'Reconectando…' : 'Reconectar servidor'}
            </Button>
          </Card>

          <Card className="md:col-span-3 lg:col-span-1">
            <CardHeader title={es.settings.advanced} />
            <div className="p-4 space-y-3">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <p className="text-[13px] font-medium">{es.settings.exportData}</p>
                  <p className="text-[12px] text-[var(--muted)]">
                    Descargar ajustes, contactos, mensajes y grupos en JSON.
                  </p>
                </div>
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={isExporting}
                  onClick={() => void exportData()}
                >
                  {isExporting ? 'Exportando…' : (
                    <span className="flex items-center gap-1">
                      <Save size={14} className="mr-1" />
                      Exportar
                    </span>
                  )}
                </Button>
              </div>
              <div className="flex items-center justify-between gap-3">
                <div>
                  <p className="text-[13px] font-medium">{es.settings.importData}</p>
                  <p className="text-[12px] text-[var(--muted)]">
                    Cargar datos desde un JSON exportado (se pedirá confirmación).
                  </p>
                </div>
                <div className="flex-1">
                  <Input
                    label="Archivo JSON"
                    type="file"
                    accept=".json"
                    onChange={e => {
                      setImportFile(e.target.files?.[0] ?? null);
                    }}
                    hideLabel
                  />
                </div>
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={isImporting || !importFile}
                  onClick={() => importFile && void importData(importFile)}
                >
                  {isImporting ? 'Importando…' : (
                    <span className="flex items-center gap-1">
                      <Upload size={14} className="mr-1" />
                      Importar
                    </span>
                  )}
                </Button>
              </div>
              <div className="rounded-lg border border-[var(--border)] bg-[var(--surface-2)] p-3">
                <p className="text-[12px] text-[var(--muted)] flex items-start gap-2">
                  <AlertTriangle size={14} className="mt-0.5 shrink-0 text-[var(--warning,#b45309)]" />
                  <span>La importación/exportación cubre datos locales disponibles (ajustes, contactos, mensajes, grupos y outbox exportado). No incluye sesión ni token.</span>
                </p>
              </div>
            </div>
          </Card>

          <Card className="md:col-span-3 lg:col-span-1">
            <CardHeader title="Acerca de" />
            <Row label="Aplicación" value={es.app.name} />
            <Row label="Versión" value="0.1.0 (Fase 2)" />
            <p className="mt-3 text-[12px] text-[var(--muted)]">
              Proyecto personal no oficial. No usa logos ni marcas de ToDus/Etecsa. Los datos viven
              en este navegador.
            </p>
          </Card>
        </div>
      </PageBody>
    </>
  );
}
