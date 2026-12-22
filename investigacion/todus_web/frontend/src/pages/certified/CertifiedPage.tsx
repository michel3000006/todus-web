import { useParams } from 'react-router-dom';
import { PageBody, PageHeader } from '@/components/layout/page-header';
import { EmptyState } from '@/components/ui/states';

export default function CertifiedPage() {
  const { uid } = useParams<{ uid: string }>();
  return (
    <>
      <PageHeader title="Tarjeta certified" description={uid ?? ''} />
      <PageBody>
        <EmptyState
          title="Consulta no disponible todavía"
          description="El buscador de tarjetas certified se implementa en la Fase 2."
        />
      </PageBody>
    </>
  );
}
