import { useState, useEffect } from 'react';
import { LogOut, Monitor, Moon, Sun, Shield, Ban, Save, Upload, Wifi, AlertTriangle } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { PageBody, PageHeader } from '@/components/layout/page-header';
import { Button } from '@/components/ui/button';
import { Card, CardHeader } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import { useLogout } from '@/hooks/use-auth';
import { formatPhone } from '@/lib/format/phone';
import { requestNotificationPermission, areNotificationsEnabled, showNotification } from '@/lib/notifications';
import type { SettingKey } from '@/lib/db/schema';
import { settingsRepo } from '@/lib/db/repositories/settings';
import { es } from '@/locales/es';
import { useSessionStore } from '@/stores/session';
import { useUiStore, type ThemeMode } from '@/stores/ui';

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

function useStorageInfo() {
  const [info, setInfo] = useState<{ usage: number; quota: number } | null>(null);

  const getStorageInfo = async () => {
    if (navigator.storage && navigator.storage.estimate) {
      const estimate = await navigator.storage.estimate();
      setInfo({ usage: estimate.usage || 0, quota: estimate.quota || 0 });
    }
  };

  useEffect(() => {
    getStorageInfo();
  }, []);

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
  const storageInfo = useStorageInfo();
  const [isExporting, setIsExporting] = useState(false);
  const [isImporting, setIsImporting] = useState(false);
  const [importFile, setImportFile] = useState<File | null>(null);

  const onLogout = async () => {
    await logout();
    navigate('/login', { replace: true });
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

  const exportData = async () => {
    setIsExporting(true);
    try {
      const settings = await settingsRepo.getAll();
      const data = {
        exportedAt: new Date().toISOString(),
        version: '0.1.0',
        settings,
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
    } finally {
      setIsExporting(false);
    }
  };

  const importData = async (file: File) => {
    setIsImporting(true);
    try {
      const text = await file.text();
      const data = JSON.parse(text);
      if (data.settings) {
        for (const [key, value] of Object.entries(data.settings)) {
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          await settingsRepo.set(key as SettingKey, value as any);
        }
      }
      window.location.reload();
    } finally {
      setIsImporting(false);
    }
  };

  const clearAllData = async () => {
    if (!window.confirm('¿Estás seguro? Se borrarán todos los datos locales (chats, contactos, ajustes).')) return;
    await settingsRepo.reset();
    window.location.reload();
  };

  return (
    <>
      <PageHeader title="Ajustes" description="Cuenta, apariencia, notificaciones y datos locales." />
      <PageBody>
        <div className="grid gap-4 md:grid-cols-3">
          {/* Cuenta */}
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

          {/* Apariencia */}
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

          {/* Funciones */}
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

          {/* Notificaciones */}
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
                    Descargar imágenes, archivos y audio automáticamente.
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

          {/* Almacenamiento */}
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
              <Button variant="danger" size="sm" onClick={clearAllData}>
                {es.settings.clearData}
              </Button>
            </div>
          </Card>

          {/* Privacidad */}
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

          {/* Bloqueados */}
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

          {/* Conexión */}
          <Card className="md:col-span-3 lg:col-span-1">
            <CardHeader title={es.settings.connection} />
            <Row label="Estado" value={account ? 'Conectado' : 'Desconectado'} />
            <Row label="Sesión" value={account?.jid ?? 'No iniciada'} />
            <Button variant="secondary" size="sm" className="w-full">
              <Wifi size={14} className="mr-1" /> Reconectar servidor
            </Button>
          </Card>

          {/* Avanzado */}
          <Card className="md:col-span-3 lg:col-span-1">
            <CardHeader title={es.settings.advanced} />
            <div className="p-4 space-y-3">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <p className="text-[13px] font-medium">{es.settings.exportData}</p>
                  <p className="text-[12px] text-[var(--muted)]">
                    Descargar ajustes y configuración en JSON.
                  </p>
                </div>
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={isExporting}
                  onClick={exportData}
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
                    Cargar ajustes desde un archivo JSON exportado.
                  </p>
                </div>
                <Input
                  label="Archivo JSON"
                  type="file"
                  accept=".json"
                  onChange={e => {
                    if (e.target.files?.[0]) setImportFile(e.target.files[0]);
                  }}
                  className="flex-1"
                  hideLabel
                />
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={isImporting || !importFile}
                  onClick={() => importData(importFile!)}
                >
                  {isImporting ? 'Importando…' : (
                    <span className="flex items-center gap-1">
                      <Upload size={14} className="mr-1" />
                      Importar
                    </span>
                  )}
                </Button>
              </div>
              <div className="border-t border-[var(--border)] pt-3">
                <AlertTriangle size={14} className="mr-1 text-[var(--danger)]" />
                <Button
                  variant="danger"
                  size="sm"
                  onClick={clearAllData}
                  className="w-full text-left"
                >
                  {es.settings.clearData}
                </Button>
              </div>
            </div>
          </Card>

          {/* Acerca de */}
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
