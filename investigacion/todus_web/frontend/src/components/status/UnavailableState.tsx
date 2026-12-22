import { CircleOff } from 'lucide-react';
import { Badge } from '@/components/ui/badge';

interface UnavailableStateProps {
  title?: string;
  description?: string;
  feature?: string;
}

export function UnavailableState({
  title = 'Estados no disponible',
  description = 'ToDus no expone esta funcionalidad para esta cuenta.',
  feature,
}: UnavailableStateProps) {
  return (
    <div className="flex flex-col items-center justify-center py-20 text-center">
      <CircleOff className="h-12 w-12 text-[var(--muted)]" aria-hidden="true" />
      <h3 className="mt-4 text-[15px] font-medium">{title}</h3>
      <p className="mt-2 text-[13px] text-[var(--muted)]">{description}</p>
      {feature && (
        <Badge key="feature" tone="neutral" className="mt-4 text-[11px]">
          {feature}
        </Badge>
      )}
    </div>
  );
}