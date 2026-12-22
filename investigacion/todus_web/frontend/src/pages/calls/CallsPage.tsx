import { Phone } from 'lucide-react';
import { PageBody, PageHeader } from '@/components/layout/page-header';
import { EmptyState } from '@/components/ui/states';
import { useSessionStore } from '@/stores/session';

export default function CallsPage() {
  const features = useSessionStore(state => state.features);
  return (
    <>
      <PageHeader title="Llamadas" description="Llamadas de audio y vídeo." />
      <PageBody>
        {features.calls ? (
          <EmptyState
            icon={Phone}
            title="Sin llamadas"
            description="El historial local aparecerá aquí cuando se habilite WebRTC."
          />
        ) : (
          <EmptyState
            icon={Phone}
            title="Llamadas no disponible"
            description="El servidor TURN no está configurado para esta cuenta (flag calls=false)."
          />
        )}
      </PageBody>
    </>
  );
}
