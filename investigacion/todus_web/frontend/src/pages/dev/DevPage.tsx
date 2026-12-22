import { useState, useEffect, useCallback } from 'react';
import { Terminal, Monitor, Activity, FileText, BarChart3 } from 'lucide-react';
import { PageBody, PageHeader } from '@/components/layout/page-header';
import { devApi } from '@/lib/api/dev';
import { logger } from '@/lib/logger';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useSessionStore } from '@/stores/session';

type TabKey = 'catalog' | 'iq' | 'http' | 'logs' | 'metrics';

const TABS: { key: TabKey; label: string; icon: React.ComponentType<{ size?: number; className?: string }> }[] = [
  { key: 'catalog', label: 'Catálogo', icon: Monitor },
  { key: 'iq', label: 'IQ crudo', icon: Activity },
  { key: 'http', label: 'HTTP allowlist', icon: FileText },
  { key: 'logs', label: 'Logs', icon: FileText },
  { key: 'metrics', label: 'Métricas', icon: BarChart3 },
];

// eslint-disable-next-line @typescript-eslint/consistent-indexed-object-style
interface JsonData {
  [key: string]: unknown;
}

export default function DevPage() {
  const features = useSessionStore(state => state.features);
  const [activeTab, setActiveTab] = useState<TabKey>('catalog');
  const [data, setData] = useState<JsonData | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [iqPayload, setIqPayload] = useState('');

  const fetchData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      switch (activeTab) {
        case 'catalog':
          setData(await devApi.catalog());
          break;
        case 'http':
          setData(await devApi.httpAllowlist());
          break;
        case 'logs':
          setData(await devApi.logs());
          break;
        case 'metrics':
          setData(await devApi.metrics());
          break;
        default:
          break;
      }
    } catch (err) {
      logger.error('Error en consola dev', { tab: activeTab, error: String(err) });
      setError(String(err));
    } finally {
      setLoading(false);
    }
  }, [activeTab]);

  useEffect(() => {
    void fetchData();
  }, [fetchData]);

  const handleIqRaw = async () => {
    if (!iqPayload.trim()) return;
    setLoading(true);
    setError(null);
    try {
      setData(await devApi.iqRaw(iqPayload));
    } catch (err) {
      logger.error('Error en IQ crudo', { error: String(err) });
      setError(String(err));
    } finally {
      setLoading(false);
    }
  };

  const renderJson = (value: unknown): React.ReactNode => {
    if (value === null || value === undefined) return <span>null</span>;
    if (typeof value !== 'object') return <span>{String(value)}</span>;
    if (Array.isArray(value)) {
      return (
        <ul className="list-disc list-inside text-[12px] text-[var(--muted)]">
          {value.map((v, i) => (
            <li key={i}>{renderJson(v)}</li>
          ))}
        </ul>
      );
    }
    const obj = value as Record<string, unknown>;
    return (
      <div className="space-y-1 text-[12px] text-[var(--muted)]">
        {Object.entries(obj).map(([k, v]) => (
          <div key={k} className="flex gap-1">
            <span className="font-mono text-[var(--primary-strong)]">{k}:</span>
            <span>{renderJson(v)}</span>
          </div>
        ))}
      </div>
    );
  };

  if (!features.dev_console) {
    return (
      <>
        <PageHeader title="Desarrollo" />
        <PageBody>
          <div className="flex flex-col items-center justify-center py-20 text-center">
            <Terminal className="h-12 w-12 text-[var(--muted)]" aria-hidden="true" />
            <h3 className="mt-4 text-[15px] font-medium">Consola no disponible</h3>
            <p className="mt-2 text-[13px] text-[var(--muted)]">
              Requiere el flag `dev_console` y `VITE_ENABLE_DEV`. No se expone en producción por defecto.
            </p>
          </div>
        </PageBody>
      </>
    );
  }

  return (
    <>
      <PageHeader title="Desarrollo" description="Consola de diagnóstico (solo desarrollo)." />
      <PageBody>
        <div className="flex flex-col lg:flex-row gap-4">
          {/* Sidebar de pestañas */}
          <div className="w-full lg:w-64 flex-shrink-0">
            <div className="flex flex-col gap-1">
              {TABS.map((tab: { key: TabKey; label: string; icon: React.ComponentType<{ size?: number; className?: string }> }) => (
                <Button
                  key={tab.key}
                  type="button"
                  variant={activeTab === tab.key ? 'primary' : 'ghost'}
                  size="sm"
                  onClick={() => {
                    setActiveTab(tab.key);
                    void fetchData();
                  }}
                  className="w-full text-left"
                >
                  <tab.icon size={14} className="mr-2" />
                  {tab.label}
                </Button>
              ))}
            </div>
          </div>

          {/* Contenido principal */}
          <div className="flex-1">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-[15px] font-medium text-[var(--text)]">
                {TABS.find(t => t.key === activeTab)?.label ?? activeTab}
              </h2>
              {activeTab === 'iq' && (
                <div className="flex items-center gap-2">
                  <Input
                    label="IQ XML"
                    value={iqPayload}
                    onChange={e => setIqPayload(e.target.value)}
                    placeholder="<iq type='get' .../>"
                    className="w-[300px]"
                  />
                  <Button type="button" onClick={handleIqRaw} disabled={loading} className="px-4">
                    Enviar
                  </Button>
                </div>
              )}
            </div>

            {loading ? (
              <div className="flex flex-col items-center justify-center py-20">
                <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-[var(--primary)]" />
                <p className="mt-2 text-[13px] text-[var(--muted)]">Cargando…</p>
              </div>
            ) : error ? (
              <div className="flex flex-col items-center justify-center py-20 text-center">
                <Terminal className="h-12 w-12 text-[var(--danger)]" aria-hidden="true" />
                <h3 className="mt-4 text-[15px] font-medium">Error</h3>
                <p className="mt-2 text-[13px] text-[var(--muted)]">{error}</p>
                <Button type="button" onClick={() => void fetchData()} className="mt-4">
                  Reintentar
                </Button>
              </div>
            ) : (
              <div className="p-4 rounded-lg border border-[var(--border)] bg-[var(--surface-2)] max-h-[600px] overflow-y-auto font-mono text-[11px]">
                {data ? renderJson(data) : <span className="text-[var(--muted)]">Sin datos</span>}
              </div>
            )}
          </div>
        </div>
      </PageBody>
    </>
  );
}