import type { LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';

export function EmptyState({
  icon: Icon,
  title,
  description,
  action,
}: {
  icon?: LucideIcon;
  title: string;
  description?: string;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center gap-3 px-6 py-12 text-center">
      {Icon ? (
        <span className="flex h-12 w-12 items-center justify-center rounded-full bg-[var(--surface-2)] text-[var(--muted)]">
          <Icon size={22} aria-hidden="true" />
        </span>
      ) : null}
      <p className="text-[15px] font-medium">{title}</p>
      {description ? <p className="max-w-sm text-[13px] text-[var(--muted)]">{description}</p> : null}
      {action}
    </div>
  );
}

export function LoadingState({ label = 'Cargando…' }: { label?: string }) {
  return (
    <div role="status" aria-live="polite" className="flex items-center justify-center gap-2 py-10">
      <span className="h-4 w-4 animate-spin rounded-full border-2 border-[var(--border)] border-t-[var(--primary)]" />
      <span className="text-[13px] text-[var(--muted)]">{label}</span>
    </div>
  );
}

export function ErrorState({
  title = 'No se pudo cargar',
  message,
  onRetry,
}: {
  title?: string;
  message?: string;
  onRetry?: () => void;
}) {
  return (
    <div role="alert" className="flex flex-col items-center gap-2 px-6 py-10 text-center">
      <p className="text-[15px] font-medium text-[var(--danger)]">{title}</p>
      {message ? <p className="text-[13px] text-[var(--muted)]">{message}</p> : null}
      {onRetry ? (
        <button
          type="button"
          onClick={onRetry}
          className="mt-1 rounded-lg border border-[var(--border)] px-3 py-1.5 text-[13px] hover:bg-[var(--surface-2)]"
        >
          Reintentar
        </button>
      ) : null}
    </div>
  );
}

export function UnavailableState({
  title = 'Función no disponible',
  description,
  feature,
}: {
  title?: string;
  description?: string;
  feature?: string;
}) {
  return (
    <div className="flex flex-col items-center gap-2 px-6 py-10 text-center">
      <p className="text-[15px] font-medium">{title}</p>
      <p className="max-w-md text-[13px] text-[var(--muted)]">
        {description ?? 'ToDus no expone esta función en la API pública.'}
      </p>
      {feature ? (
        <code className="rounded bg-[var(--surface-2)] px-2 py-0.5 text-[12px] text-[var(--muted)]">
          {feature}
        </code>
      ) : null}
    </div>
  );
}
