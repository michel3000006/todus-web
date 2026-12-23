import { useEffect, useState } from 'react';
import { Radar, MapPin, EyeOff, RefreshCw } from 'lucide-react';
import { PageBody, PageHeader } from '@/components/layout/page-header';
import { EmptyState } from '@/components/ui/states';
import { Button } from '@/components/ui/button';
import { Card, CardHeader } from '@/components/ui/card';
import { useSessionStore } from '@/stores/session';
import { nearApi, type NearProfileDTO } from '@/lib/api/near';
import { messageForError } from '@/lib/api/errors';
import { toast } from '@/stores/ui';

export default function NearPage() {
  const features = useSessionStore(state => state.features);
  const [items, setItems] = useState<NearProfileDTO[]>([]);
  const [loading, setLoading] = useState(false);
  const [sharing, setSharing] = useState(false);
  const [locationActive, setLocationActive] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await nearApi.list(50, 0);
      setItems(res.items ?? []);
    } catch (err) {
      const msg = messageForError(err);
      setError(msg);
      // No toast spam on mount/load; show inline state.
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (features.nearby) {
      void load();
    }
  }, [features.nearby]);

  const shareLocation = async () => {
    if (!('geolocation' in navigator)) {
      toast('error', 'Este navegador no soporta geolocalización.');
      return;
    }
    setSharing(true);
    try {
      const pos = await new Promise<GeolocationPosition>((resolve, reject) => {
        navigator.geolocation.getCurrentPosition(resolve, reject, {
          enableHighAccuracy: false,
          timeout: 15000,
          maximumAge: 60000,
        });
      });
      await nearApi.set(pos.coords.latitude, pos.coords.longitude, 0);
      setLocationActive(true);
      toast('success', 'Ubicación compartida. Se listarán perfiles cercanos disponibles.');
      await load();
    } catch (err) {
      const msg =
        err instanceof GeolocationPositionError
          ? err.code === err.PERMISSION_DENIED
            ? 'Permiso de ubicación denegado.'
            : err.code === err.TIMEOUT
              ? 'La ubicación tardó demasiado.'
              : 'No se pudo obtener la ubicación.'
          : messageForError(err);
      toast('error', msg);
    } finally {
      setSharing(false);
    }
  };

  const hide = async () => {
    setSharing(true);
    try {
      await nearApi.hide();
      setLocationActive(false);
      toast('success', 'Dejaste de compartir tu ubicación.');
    } catch (err) {
      toast('error', messageForError(err));
    } finally {
      setSharing(false);
    }
  };

  return (
    <>
      <PageHeader title="Cercanía" description="Personas de ToDus cerca de ti." />
      <PageBody>
        {!features.nearby ? (
          <EmptyState
            icon={Radar}
            title="Cercanía no disponible"
            description="La cuenta no tiene el servicio de cercanía habilitado (flag nearby=false)."
          />
        ) : (
          <div className="space-y-4">
            <Card>
              <CardHeader title="Tu ubicación" />
              <div className="space-y-3">
                <p className="text-[13px] text-[var(--muted)]">
                  La ubicación solo se comparte cuando lo solicitas. Puedes dejar de compartirla en cualquier momento.
                </p>
                <div className="flex flex-wrap gap-2">
                  <Button type="button" onClick={() => void shareLocation()} disabled={sharing}>
                    <MapPin size={14} className="mr-1" />
                    {sharing ? 'Procesando…' : locationActive ? 'Actualizar ubicación' : 'Compartir ubicación'}
                  </Button>
                  <Button type="button" variant="secondary" onClick={() => void hide()} disabled={sharing || !locationActive}>
                    <EyeOff size={14} className="mr-1" />
                    Dejar de compartir
                  </Button>
                  <Button type="button" variant="ghost" onClick={() => void load()} disabled={loading}>
                    <RefreshCw size={14} className="mr-1" />
                    Actualizar lista
                  </Button>
                </div>
                <p className="text-[12px] text-[var(--muted)]">
                  Estado: {locationActive ? 'ubicación compartida en esta sesión' : 'ubicación no compartida'}.
                </p>
              </div>
            </Card>

            <Card>
              <CardHeader title="Perfiles cercanos" />
              {loading ? (
                <p className="text-[13px] text-[var(--muted)]">Cargando perfiles cercanos…</p>
              ) : error ? (
                <div className="space-y-2">
                  <p className="text-[13px] text-[var(--danger)]">{error}</p>
                  <p className="text-[12px] text-[var(--muted)]">
                    Si ToDus no soporta esta función para la cuenta o el servicio no responde, se mostrará aquí sin simular datos.
                  </p>
                </div>
              ) : items.length === 0 ? (
                <EmptyState
                  icon={Radar}
                  title="Sin perfiles cercanos"
                  description="No hay perfiles para mostrar ahora. Comparte tu ubicación o actualiza más tarde."
                />
              ) : (
                <ul className="divide-y divide-[var(--border)]">
                  {items.map((item, idx) => {
                    const title = item.name || item.username || item.jid || `Usuario ${idx + 1}`;
                    const subtitle = [item.username ? `@${item.username}` : null, item.jid ?? null]
                      .filter(Boolean)
                      .join(' · ');
                    const distance =
                      typeof item.distance_m === 'number' ? `${Math.round(item.distance_m)} m` : null;
                    return (
                      <li key={`${item.jid ?? item.username ?? idx}`} className="py-3 flex items-center justify-between gap-3">
                        <div className="min-w-0">
                          <p className="text-[13px] font-medium truncate">{title}</p>
                          <p className="text-[12px] text-[var(--muted)] truncate">{subtitle || 'Sin detalles disponibles'}</p>
                        </div>
                        {distance ? <span className="text-[12px] text-[var(--muted)]">{distance}</span> : null}
                      </li>
                    );
                  })}
                </ul>
              )}
            </Card>
          </div>
        )}
      </PageBody>
    </>
  );
}
