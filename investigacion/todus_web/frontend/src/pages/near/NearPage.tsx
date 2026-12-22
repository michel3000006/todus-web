import { Radar } from 'lucide-react';
import { PageBody, PageHeader } from '@/components/layout/page-header';
import { EmptyState } from '@/components/ui/states';
import { useSessionStore } from '@/stores/session';

export default function NearPage() {
  const features = useSessionStore(state => state.features);
  return (
    <>
      <PageHeader title="Cercanía" description="Personas de ToDus cerca de ti." />
      <PageBody>
        {features.nearby ? (
          <EmptyState
            icon={Radar}
            title="Cercanía aún no activada"
            description="La ubicación solo se comparte mientras esta pantalla está abierta. Se implementa en la Fase 2."
          />
        ) : (
          <EmptyState
            icon={Radar}
            title="Cercanía no disponible"
            description="La cuenta no tiene el servicio de cercanía habilitado (flag nearby=false)."
          />
        )}
      </PageBody>
    </>
  );
}
